/**
 * 画布工作项（P6，T-0040）：Excalidraw 查看 / 编辑、缩略图秒开、按元素建议、元素批注。
 *
 * - 查看 / 编辑两态：查看用 viewModeEnabled；编辑时用户改动经 800ms 防抖调用
 *   reviseCanvas({ baseRevision: 打开时的版本, text: serializeAsJSON(...) })，只有真的动过元素才保存。
 * - 缩略图：Excalidraw 懒加载，加载完成前先用 canvas-thumbnail.tsx 画轻量 SVG（P7 与工作室共用一份）；`?canvasThumbnail=1`
 *   停在缩略图态，供截图基线使用。
 * - 按元素建议：列出 open / stale 的 ElementSuggestion；悬停用覆盖层框出涉及元素；接受 / 拒绝走
 *   resolveSuggestion。stale 显示「已失效」且不可操作。
 * - 元素批注：选中元素后「批注」→ addElementAnnotation；圆点画在元素右上角，随平移缩放更新。
 *   元素已删除的批注收在「元素已删除」分组。
 * - 字体：EXCALIDRAW_ASSET_PATH 指向本地 /excalidraw-assets/（scripts/build.mjs 从包里复制字体），
 *   e2e 拦截并断言没有外网请求。
 */
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  NormalizedZoomValue,
} from '@excalidraw/excalidraw/types'
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'
// Excalidraw 的 CSS 没有类型声明；esbuild 以 text 载入，运行时挂一次 <style>。
import excalidrawCssText from '@excalidraw/excalidraw/index.css'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type RefObject,
} from 'react'
import type { AnnotationThread, CanvasElement, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { canvasElementLabel, parseCanvasScene, WorkItemError, type CanvasScene } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList, AttachmentTray, useAttachments } from './comment-attachments.tsx'
import { CommentInput } from './comment-input.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { formatClock } from './plan-view-data.ts'
import { CanvasMiniature, thumbnailModel, type ThumbnailModel } from './canvas-thumbnail.tsx'
import { hitTestCanvasElement, numberField } from './canvas-geometry.ts'
import { workItemErrorText, type WorkItemActions } from './work-item-actions.ts'

type ExcalidrawModule = typeof import('@excalidraw/excalidraw')

const ASSET_PATH = typeof window === 'undefined'
  ? '/excalidraw-assets/'
  : new URL('excalidraw-assets/', window.location.href).toString()
const THUMBNAIL_MIN_MS = 450
const SAVE_DEBOUNCE_MS = 800
const SIDE_BY_SIDE_MIN_WIDTH = 900
const STYLE_SELECTOR = 'style[data-cwl-css="excalidraw"]'

const AUTHOR_LABEL: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '主题', master: '主控' }
const AUTHOR_AVATAR: Readonly<Record<WorkItemAuthor, string>> = { user: '你', topic: '题', master: '主' }

interface CanvasViewport {
  readonly scrollX: number
  readonly scrollY: number
  readonly zoom: number
  readonly offsetLeft: number
  readonly offsetTop: number
}

const DEFAULT_VIEWPORT: CanvasViewport = { scrollX: 24, scrollY: 24, zoom: 1, offsetLeft: 0, offsetTop: 0 }

function thumbnailOnly(): boolean {
  return typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('canvasThumbnail') === '1'
}

/** 把 Excalidraw 的字体请求固定到本地；esm.sh 兜底地址在 e2e 里会被拦截。 */
function ensureExcalidrawAssets(): void {
  if (typeof window === 'undefined') return
  const target = window as Window & { EXCALIDRAW_ASSET_PATH?: string }
  target.EXCALIDRAW_ASSET_PATH = ASSET_PATH
}

function readDarkTheme(): boolean {
  return typeof document !== 'undefined' && document.body.hasAttribute('data-ds-dark-theme')
}

function ensureExcalidrawStyles(): void {
  if (typeof document === 'undefined') return
  if (document.head.querySelector(STYLE_SELECTOR) !== null) return
  const tag = document.createElement('style')
  tag.dataset.cwlCss = 'excalidraw'
  // CSS 里的 @font-face 是相对 index.css 的 ./fonts/；样式内联后必须改成本地绝对路径。
  tag.textContent = excalidrawCssText.replaceAll('./fonts/', '/excalidraw-assets/fonts/')
  document.head.appendChild(tag)
}

ensureExcalidrawAssets()

function viewportOf(state: AppState, stage: HTMLElement | null): CanvasViewport {
  const rect = stage?.getBoundingClientRect()
  return {
    scrollX: state.scrollX,
    scrollY: state.scrollY,
    zoom: state.zoom.value,
    // appState.offsetLeft/Top 是页面坐标；覆盖层相对舞台，减掉舞台原点。
    offsetLeft: state.offsetLeft - (rect?.left ?? 0),
    offsetTop: state.offsetTop - (rect?.top ?? 0),
  }
}

/** 首挂载时按舞台尺寸把场景缩放到可见范围（只缩不放）；场景自带 scrollX / scrollY 时尊重保存的视口。 */
function fitViewport(scene: CanvasScene, width: number, height: number): CanvasViewport {
  const savedX = typeof scene.appState['scrollX'] === 'number' ? scene.appState['scrollX'] : null
  const savedY = typeof scene.appState['scrollY'] === 'number' ? scene.appState['scrollY'] : null
  if (savedX !== null && savedY !== null) {
    return { scrollX: savedX, scrollY: savedY, zoom: 1, offsetLeft: 0, offsetTop: 0 }
  }
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const element of scene.elements) {
    const x = numberField(element, 'x')
    const y = numberField(element, 'y')
    const elementWidth = numberField(element, 'width')
    const elementHeight = numberField(element, 'height')
    if (x === null || y === null || elementWidth === null || elementHeight === null) continue
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + Math.abs(elementWidth))
    maxY = Math.max(maxY, y + Math.abs(elementHeight))
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return DEFAULT_VIEWPORT
  const padding = 24
  const contentWidth = Math.max(1, maxX - minX)
  const contentHeight = Math.max(1, maxY - minY)
  const zoom = Math.min(1, (width - padding * 2) / contentWidth, (height - padding * 2) / contentHeight)
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  return {
    scrollX: (width / safeZoom - contentWidth) / 2 - minX,
    scrollY: (height / safeZoom - contentHeight) / 2 - minY,
    zoom: safeZoom,
    offsetLeft: 0,
    offsetTop: 0,
  }
}

function sameViewport(left: CanvasViewport, right: CanvasViewport): boolean {
  return left.scrollX === right.scrollX
    && left.scrollY === right.scrollY
    && left.zoom === right.zoom
    && left.offsetLeft === right.offsetLeft
    && left.offsetTop === right.offsetTop
}

/** 场景坐标 → 舞台内像素坐标；平移缩放变化时圆点与高亮都靠它重算。 */
function screenBox(element: CanvasElement, viewport: CanvasViewport): {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
} {
  const x = typeof element['x'] === 'number' ? element['x'] : 0
  const y = typeof element['y'] === 'number' ? element['y'] : 0
  const width = typeof element['width'] === 'number' ? element['width'] : 0
  const height = typeof element['height'] === 'number' ? element['height'] : 0
  return {
    left: (x + viewport.scrollX) * viewport.zoom + viewport.offsetLeft,
    top: (y + viewport.scrollY) * viewport.zoom + viewport.offsetTop,
    width: width * viewport.zoom,
    height: height * viewport.zoom,
  }
}

function CanvasThumbnail({ model }: { readonly model: ThumbnailModel }): ReactElement {
  return (
    <div className="cwl-canvas-thumb" data-testid="canvas-thumbnail">
      <CanvasMiniature model={model} />
      {model.shapes.length === 0 && model.labels.length === 0
        ? <span className="cwl-canvas-thumb-empty">空白画布</span>
        : null}
    </div>
  )
}

function sceneHash(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16)
}

type CanvasTool = 'selection' | 'rectangle' | 'diamond' | 'ellipse' | 'arrow' | 'freedraw' | 'text' | 'image' | 'eraser'

const STROKE_SWATCHES: ReadonlyArray<{ readonly value: string; readonly label: string; readonly cssVar: string }> = [
  { value: '#1f1f1f', label: '黑色', cssVar: 'var(--cwk-ink)' },
  { value: '#d93025', label: '红色', cssVar: 'var(--cwl-dot-danger)' },
  { value: '#1e8e3e', label: '绿色', cssVar: 'var(--cwl-dot-ok)' },
  { value: '#175cd3', label: '蓝色', cssVar: 'var(--cwk-accent)' },
  { value: '#f9ab00', label: '琥珀', cssVar: 'var(--cwl-dot-warn)' },
]

const BG_SWATCHES: ReadonlyArray<{ readonly value: string; readonly label: string; readonly cssVar: string; readonly bordered?: boolean }> = [
  { value: '#ffffff', label: '白色', cssVar: 'var(--cwk-surface)', bordered: true },
  { value: '#fce8e6', label: '浅红', cssVar: 'var(--cwk-dangerSoft)' },
  { value: '#e6f4ea', label: '浅绿', cssVar: 'var(--cwk-successSoft)' },
  { value: '#e8f0fe', label: '浅蓝', cssVar: 'var(--cwk-accentSoft)' },
  { value: '#fef7e0', label: '浅黄', cssVar: 'var(--cwk-warnSoft)' },
]

function toCanvasElement(element: ExcalidrawElement): CanvasElement {
  const base: Record<string, unknown> = {
    id: element.id,
    version: element.version,
    type: element.type,
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    angle: element.angle,
    strokeColor: element.strokeColor,
    backgroundColor: element.backgroundColor,
    strokeWidth: element.strokeWidth,
    roughness: element.roughness,
  }
  if ('text' in element && typeof element.text === 'string') base['text'] = element.text
  if ('fontFamily' in element && typeof element.fontFamily === 'number') base['fontFamily'] = element.fontFamily
  return base as unknown as CanvasElement
}

function initialDataFor(scene: CanvasScene, viewport: CanvasViewport): ExcalidrawInitialDataState {
  const savedX = typeof scene.appState['scrollX'] === 'number' ? scene.appState['scrollX'] : viewport.scrollX
  const savedY = typeof scene.appState['scrollY'] === 'number' ? scene.appState['scrollY'] : viewport.scrollY
  return {
    // 协议只约束 id / version，其余字段保持原样；Excalidraw 的 restore 会补齐缺省字段。
    elements: scene.elements as unknown as ExcalidrawInitialDataState['elements'],
    appState: {
      scrollX: savedX,
      scrollY: savedY,
      zoom: { value: viewport.zoom as NormalizedZoomValue },
      viewBackgroundColor: 'transparent',
    },
    files: scene.files as unknown as BinaryFiles,
  }
}

export interface CanvasViewProps {
  readonly view: WorkItemView
  readonly actions: WorkItemActions | null
  readonly task?: { readonly taskId: string; readonly title: string } | null
  readonly utcOffsetMinutes: number
  readonly openThreads?: number
  readonly confirmed?: boolean
  readonly confirming?: boolean
  readonly confirmError?: string | null
  readonly onConfirm?: (() => void) | null
  readonly onBack?: (() => void) | null
}

type CanvasSuggestion = WorkItemView['elementSuggestions'][number]

function useCanvasShellState(text: string, revision: number) {
  const [darkTheme, setDarkTheme] = useState(readDarkTheme)
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [sideTab, setSideTab] = useState<'annotations' | 'library'>('annotations')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const modeRef = useRef(mode)
  modeRef.current = mode
  const [sceneText, setSceneText] = useState(text)
  const [sceneRevision, setSceneRevision] = useState(revision)
  return {
    darkTheme,
    setDarkTheme,
    mode,
    setMode,
    sideTab,
    setSideTab,
    exportOpen,
    setExportOpen,
    exportBusy,
    setExportBusy,
    modeRef,
    sceneText,
    setSceneText,
    sceneRevision,
    setSceneRevision,
  }
}

function useCanvasDocumentState(text: string) {
  const [mountKey, setMountKey] = useState(0)
  const [module, setModule] = useState<ExcalidrawModule | null>(null)
  const moduleRef = useRef<ExcalidrawModule | null>(null)
  const [ready, setReady] = useState(false)
  const [viewport, setViewport] = useState<CanvasViewport>(DEFAULT_VIEWPORT)
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const [elements, setElements] = useState<readonly CanvasElement[]>(
    () => parseCanvasScene(text)?.elements ?? [],
  )
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([])
  return {
    mountKey,
    setMountKey,
    module,
    setModule,
    moduleRef,
    ready,
    setReady,
    viewport,
    setViewport,
    viewportRef,
    elements,
    setElements,
    selectedIds,
    setSelectedIds,
  }
}

function useCanvasInteractionState() {
  const [activeTool, setActiveTool] = useState<CanvasTool>('selection')
  const [conflicts, setConflicts] = useState<readonly string[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [hoveredSuggestionId, setHoveredSuggestionId] = useState<string | null>(null)
  const [busySuggestionId, setBusySuggestionId] = useState<string | null>(null)
  return {
    activeTool,
    setActiveTool,
    conflicts,
    setConflicts,
    saveError,
    setSaveError,
    loadError,
    setLoadError,
    dirty,
    setDirty,
    saving,
    setSaving,
    hoveredSuggestionId,
    setHoveredSuggestionId,
    busySuggestionId,
    setBusySuggestionId,
  }
}

function useCanvasAnnotationState() {
  const [pickedElementId, setPickedElementId] = useState<string | null>(null)
  const [openElementId, setOpenElementId] = useState<string | null>(null)
  const [annotationElement, setAnnotationElement] = useState<CanvasElement | null>(null)
  const [annotationBody, setAnnotationBody] = useState('')
  const annotationAtt = useAttachments()
  const [annotationBusy, setAnnotationBusy] = useState(false)
  const [annotationError, setAnnotationError] = useState<string | null>(null)
  const [wide, setWide] = useState(false)
  return {
    pickedElementId,
    setPickedElementId,
    openElementId,
    setOpenElementId,
    annotationElement,
    setAnnotationElement,
    annotationBody,
    setAnnotationBody,
    annotationAtt,
    annotationBusy,
    setAnnotationBusy,
    annotationError,
    setAnnotationError,
    wide,
    setWide,
  }
}

function useCanvasCoreRefs(input: {
  readonly revision: number
  readonly dirty: boolean
  readonly saving: boolean
  readonly sceneRevision: number
}) {
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const sectionRef = useRef<HTMLElement | null>(null)
  const interactedRef = useRef(false)
  const dirtyRef = useRef(input.dirty)
  dirtyRef.current = input.dirty
  const savingRef = useRef(input.saving)
  savingRef.current = input.saving
  const sceneRevisionRef = useRef(input.sceneRevision)
  sceneRevisionRef.current = input.sceneRevision
  const baseRevisionRef = useRef(input.revision)
  return {
    apiRef,
    stageRef,
    sectionRef,
    interactedRef,
    dirtyRef,
    savingRef,
    sceneRevisionRef,
    baseRevisionRef,
  }
}

function useCanvasPersistenceRefs(input: { readonly revision: number }) {
  const selfSavedRevisionRef = useRef<number | null>(null)
  const mergeReloadRef = useRef<CanvasViewport | null>(null)
  const mountViewportRef = useRef<CanvasViewport>(DEFAULT_VIEWPORT)
  const lastSignatureRef = useRef<string | null>(null)
  const pendingTextRef = useRef<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const queuedRef = useRef(false)
  const viewRevisionRef = useRef(input.revision)
  viewRevisionRef.current = input.revision
  return {
    selfSavedRevisionRef,
    mergeReloadRef,
    mountViewportRef,
    lastSignatureRef,
    pendingTextRef,
    timerRef,
    queuedRef,
    viewRevisionRef,
  }
}

function useCanvasViewRefs(input: {
  readonly text: string
  readonly sceneText: string
  readonly elements: readonly CanvasElement[]
}) {
  const viewTextRef = useRef(input.text)
  viewTextRef.current = input.text
  const sceneTextRef = useRef(input.sceneText)
  sceneTextRef.current = input.sceneText
  const elementsRef = useRef(input.elements)
  elementsRef.current = input.elements
  const pointerStartRef = useRef<{ readonly x: number; readonly y: number; readonly button: number } | null>(null)
  const initialSelectionAppliedRef = useRef(false)
  const lastApiRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const fitAppliedRef = useRef(false)
  return {
    viewTextRef,
    sceneTextRef,
    elementsRef,
    pointerStartRef,
    initialSelectionAppliedRef,
    lastApiRef,
    fitAppliedRef,
  }
}

function useCanvasDerivedState(input: {
  readonly sceneText: string
  readonly elements: readonly CanvasElement[]
  readonly mountKey: number
  readonly mountViewportRef: MutableRefObject<CanvasViewport>
  readonly threads: readonly AnnotationThread[]
}) {
  const parsed = useMemo(() => parseCanvasScene(input.sceneText), [input.sceneText])
  const thumbnail = useMemo(() => (parsed === null ? null : thumbnailModel(parsed)), [parsed])
  const elementsById = useMemo(() => {
    const map = new Map<string, CanvasElement>()
    for (const element of input.elements) map.set(element.id, element)
    return map
  }, [input.elements])
  const initialData = useMemo(
    () => (parsed === null ? null : initialDataFor(parsed, input.mountViewportRef.current)),
    [parsed, input.mountKey],
  )
  const threadGroups = useMemo(() => {
    const grouped = new Map<string, AnnotationThread[]>()
    for (const thread of input.threads) {
      const elementId = thread.element?.elementId
      if (elementId === undefined || thread.anchorStatus === 'stale') continue
      const list = grouped.get(elementId)
      if (list === undefined) grouped.set(elementId, [thread])
      else list.push(thread)
    }
    return grouped
  }, [input.threads])
  return { parsed, thumbnail, elementsById, initialData, threadGroups }
}

function useCanvasEnvironmentEffects(input: {
  readonly sectionRef: MutableRefObject<HTMLElement | null>
  readonly setWide: (wide: boolean) => void
  readonly setDarkTheme: (dark: boolean) => void
  readonly setModule: (module: ExcalidrawModule | null) => void
  readonly setLoadError: (error: string | null) => void
  readonly moduleRef: MutableRefObject<ExcalidrawModule | null>
  readonly timerRef: MutableRefObject<number | null>
}) {
  useLayoutEffect(() => {
    const section = input.sectionRef.current
    if (section === null) return undefined
    const measure = (): void => input.setWide(section.clientWidth >= SIDE_BY_SIDE_MIN_WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return undefined
    const observer = new MutationObserver(() => input.setDarkTheme(readDarkTheme()))
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (thumbnailOnly()) return undefined
    let alive = true
    const started = Date.now()
    ensureExcalidrawAssets()
    void import('@excalidraw/excalidraw').then(
      (loaded) => {
        if (!alive) return
        ensureExcalidrawStyles()
        input.moduleRef.current = loaded
        const wait = Math.max(0, THUMBNAIL_MIN_MS - (Date.now() - started))
        window.setTimeout(() => {
          if (alive) input.setModule(loaded)
        }, wait)
      },
      (reason: unknown) => {
        if (alive) input.setLoadError(reason instanceof Error ? reason.message : String(reason))
      },
    )
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => () => {
    if (input.timerRef.current !== null) window.clearTimeout(input.timerRef.current)
  }, [])
}

function useCanvasSceneEffects(input: {
  readonly revision: number
  readonly text: string
  readonly setSceneRevision: (revision: number) => void
  readonly setSceneText: (text: string) => void
  readonly setMountKey: (updater: (key: number) => number) => void
  readonly setElements: (elements: readonly CanvasElement[]) => void
  readonly setPickedElementId: (elementId: string | null) => void
  readonly elementsById: ReadonlyMap<string, CanvasElement>
  readonly pickedElementId: string | null
  readonly setViewport: (viewport: CanvasViewport) => void
  readonly ready: boolean
  readonly apiRef: MutableRefObject<ExcalidrawImperativeAPI | null>
  readonly stageRef: MutableRefObject<HTMLDivElement | null>
  readonly sceneTextRef: MutableRefObject<string>
  readonly fitAppliedRef: MutableRefObject<boolean>
  readonly baseRevisionRef: MutableRefObject<number>
  readonly interactedRef: MutableRefObject<boolean>
  readonly lastSignatureRef: MutableRefObject<string | null>
  readonly mergeReloadRef: MutableRefObject<CanvasViewport | null>
  readonly mountViewportRef: MutableRefObject<CanvasViewport>
  readonly selfSavedRevisionRef: MutableRefObject<number | null>
  readonly sceneRevisionRef: MutableRefObject<number>
  readonly dirtyRef: MutableRefObject<boolean>
  readonly viewportRef: MutableRefObject<CanvasViewport>
}) {
  const applyViewRevision = (revision: number, text: string, reloadViewport: CanvasViewport | null): void => {
    input.sceneRevisionRef.current = revision
    input.setSceneRevision(revision)
    input.baseRevisionRef.current = revision
    input.setSceneText(text)
    input.setElements(parseCanvasScene(text)?.elements ?? [])
    if (reloadViewport !== null) {
      input.mountViewportRef.current = reloadViewport
      input.interactedRef.current = false
      input.lastSignatureRef.current = null
      input.setMountKey((key) => key + 1)
    }
  }

  useEffect(() => {
    if (input.pickedElementId !== null && !input.elementsById.has(input.pickedElementId)) {
      input.setPickedElementId(null)
    }
  }, [input.elementsById, input.pickedElementId])

  useEffect(() => {
    if (!input.ready || input.fitAppliedRef.current) return
    const api = input.apiRef.current
    const stage = input.stageRef.current
    const scene = parseCanvasScene(input.sceneTextRef.current)
    if (api === null || stage === null || scene === null) return
    input.fitAppliedRef.current = true
    const fit = fitViewport(scene, stage.clientWidth, stage.clientHeight)
    input.setViewport(fit)
    api.updateScene({
      appState: {
        scrollX: fit.scrollX,
        scrollY: fit.scrollY,
        zoom: { value: fit.zoom as NormalizedZoomValue },
      },
    })
  }, [input.ready])

  useEffect(() => {
    if (input.revision === input.sceneRevisionRef.current) return
    if (input.revision === input.selfSavedRevisionRef.current) {
      const mergeViewport = input.mergeReloadRef.current
      input.mergeReloadRef.current = null
      if (mergeViewport !== null) {
        applyViewRevision(input.revision, input.text, mergeViewport)
      } else {
        input.sceneRevisionRef.current = input.revision
        input.setSceneRevision(input.revision)
        input.baseRevisionRef.current = input.revision
        input.setSceneText(input.text)
      }
      return
    }
    if (input.dirtyRef.current) return
    applyViewRevision(input.revision, input.text, input.viewportRef.current)
  }, [input.revision, input.text])

  return applyViewRevision
}

function useCanvasCallbacks(input: {
  readonly saveNow: () => Promise<void>
  readonly modeRef: MutableRefObject<'view' | 'edit'>
  readonly stageRef: MutableRefObject<HTMLDivElement | null>
  readonly setViewport: (value: CanvasViewport | ((previous: CanvasViewport) => CanvasViewport)) => void
  readonly setSelectedIds: (value: readonly string[] | ((previous: readonly string[]) => readonly string[])) => void
  readonly setActiveTool: (value: CanvasTool | ((previous: CanvasTool) => CanvasTool)) => void
  readonly lastSignatureRef: MutableRefObject<string | null>
  readonly setElements: (elements: readonly CanvasElement[]) => void
  readonly interactedRef: MutableRefObject<boolean>
  readonly moduleRef: MutableRefObject<ExcalidrawModule | null>
  readonly dirtyRef: MutableRefObject<boolean>
  readonly setDirty: (dirty: boolean) => void
  readonly setSaveError: (error: string | null) => void
  readonly mode: 'view' | 'edit'
  readonly ready: boolean
  readonly parsed: CanvasScene | null
  readonly apiRef: MutableRefObject<ExcalidrawImperativeAPI | null>
  readonly initialSelectionAppliedRef: MutableRefObject<boolean>
  readonly lastApiRef: MutableRefObject<ExcalidrawImperativeAPI | null>
  readonly setReady: (ready: boolean) => void
  readonly mountViewportRef: MutableRefObject<CanvasViewport>
  readonly pendingTextRef: MutableRefObject<string | null>
  readonly timerRef: MutableRefObject<number | null>
}) {
  const scheduleSave = (text: string): void => {
    input.pendingTextRef.current = text
    if (input.timerRef.current !== null) window.clearTimeout(input.timerRef.current)
    input.timerRef.current = window.setTimeout(() => {
      input.timerRef.current = null
      void input.saveNow()
    }, SAVE_DEBOUNCE_MS)
  }

  const scheduleSaveRef = useRef(scheduleSave)
  scheduleSaveRef.current = scheduleSave

  const handleSceneChange = useCallback((
    next: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ): void => {
    const nextViewport = viewportOf(appState, input.stageRef.current)
    input.setViewport((previous) => (sameViewport(previous, nextViewport) ? previous : nextViewport))
    const selected = Object.keys(appState.selectedElementIds ?? {})
    input.setSelectedIds((previous) => (
      previous.length === selected.length && previous.every((id, index) => id === selected[index])
        ? previous
        : selected
    ))
    const toolType = appState.activeTool?.type
    if (
      toolType === 'selection' || toolType === 'rectangle' || toolType === 'diamond'
      || toolType === 'ellipse' || toolType === 'arrow' || toolType === 'freedraw'
      || toolType === 'text' || toolType === 'image' || toolType === 'eraser'
    ) {
      input.setActiveTool((previous) => (previous === toolType ? previous : toolType))
    }

    const signature = JSON.stringify(next)
    const changed = signature !== input.lastSignatureRef.current
    if (changed) {
      input.lastSignatureRef.current = signature
      input.setElements(next.map(toCanvasElement))
    }
    if (!changed) return
    if (input.modeRef.current !== 'edit' || !input.interactedRef.current) return
    const loaded = input.moduleRef.current
    if (loaded === null) return
    input.dirtyRef.current = true
    input.setDirty(true)
    input.setSaveError(null)
    scheduleSaveRef.current(loaded.serializeAsJSON(next, appState, files, 'local'))
  }, [])

  useEffect(() => {
    if (input.mode !== 'edit' || !input.ready || input.initialSelectionAppliedRef.current) return
    const api = input.apiRef.current
    const savedSelected = input.parsed?.appState['selectedElementIds']
    if (api === null || typeof savedSelected !== 'object' || savedSelected === null || Array.isArray(savedSelected)) return
    const map: Record<string, true> = {}
    for (const [key, val] of Object.entries(savedSelected)) {
      if (val === true) map[key] = true
    }
    if (Object.keys(map).length === 0) return
    input.initialSelectionAppliedRef.current = true
    api.updateScene({ appState: { selectedElementIds: map } })
  }, [input.mode, input.ready, input.parsed])

  const handleScroll = useCallback((scrollX: number, scrollY: number, zoom: { readonly value: number }): void => {
    input.setViewport((previous) => (
      previous.scrollX === scrollX && previous.scrollY === scrollY && previous.zoom === zoom.value
        ? previous
        : { ...previous, scrollX, scrollY, zoom: zoom.value }
    ))
  }, [])

  const handleApi = useCallback((api: ExcalidrawImperativeAPI): void => {
    if (input.lastApiRef.current === api) return
    input.lastApiRef.current = api
    input.apiRef.current = api
    input.setReady(true)
    const mount = input.mountViewportRef.current
    api.updateScene({
      appState: {
        scrollX: mount.scrollX,
        scrollY: mount.scrollY,
        zoom: { value: mount.zoom as NormalizedZoomValue },
      },
    })
  }, [])

  return { scheduleSaveRef, handleSceneChange, handleScroll, handleApi }
}

function deriveCanvasSelection(input: {
  readonly threads: readonly AnnotationThread[]
  readonly suggestions: WorkItemView['elementSuggestions']
  readonly elementsById: ReadonlyMap<string, CanvasElement>
  readonly threadGroups: ReadonlyMap<string, AnnotationThread[]>
  readonly openThreadCount?: number
  readonly pickedElementId: string | null
  readonly mode: 'view' | 'edit'
  readonly selectedIds: readonly string[]
  readonly openElementId: string | null
  readonly hoveredSuggestionId: string | null
}) {
  const openSuggestions = input.suggestions.filter((suggestion) => suggestion.status === 'open')
  const staleSuggestions = input.suggestions.filter((suggestion) => suggestion.status === 'stale')
  const activeThreads = input.threads.filter((thread) => (
    thread.element !== null
    && thread.anchorStatus !== 'stale'
    && input.elementsById.has(thread.element.elementId)
  ))
  const staleThreads = input.threads.filter((thread) => (
    thread.element !== null
    && (thread.anchorStatus === 'stale' || !input.elementsById.has(thread.element.elementId))
  ))
  const threadCount = input.openThreadCount ?? input.threads.filter((thread) => !thread.resolved).length
  const firstUnresolvedThreadId = activeThreads.find((thread) => !thread.resolved)?.threadId ?? null
  const pickedElement = input.pickedElementId === null ? null : input.elementsById.get(input.pickedElementId) ?? null
  const selectedElement = input.mode === 'view'
    ? pickedElement
    : input.selectedIds.length === 1
      ? input.elementsById.get(input.selectedIds[0] ?? '') ?? null
      : null
  const openThreads = input.openElementId === null ? [] : input.threadGroups.get(input.openElementId) ?? []
  const hoveredSuggestion = input.hoveredSuggestionId === null
    ? null
    : input.suggestions.find((suggestion) => suggestion.suggestionId === input.hoveredSuggestionId) ?? null
  return {
    openSuggestions,
    staleSuggestions,
    activeThreads,
    staleThreads,
    threadCount,
    firstUnresolvedThreadId,
    pickedElement,
    selectedElement,
    openThreads,
    hoveredSuggestion,
  }
}

function deriveCanvasOverlay(input: {
  readonly module: ExcalidrawModule | null
  readonly selectedElement: CanvasElement | null
  readonly viewport: CanvasViewport
  readonly hoveredSuggestion: CanvasSuggestion | null
  readonly elementsById: ReadonlyMap<string, CanvasElement>
}) {
  const ExcalidrawComponent = input.module?.Excalidraw ?? null
  const pickedBox = input.selectedElement === null ? null : screenBox(input.selectedElement, input.viewport)
  const highlightBoxes = input.hoveredSuggestion === null
    ? []
    : input.hoveredSuggestion.changes.flatMap((change) => {
        const element = input.elementsById.get(change.elementId)
        return element === undefined ? [] : [{ elementId: change.elementId, box: screenBox(element, input.viewport) }]
      })
  return { ExcalidrawComponent, pickedBox, highlightBoxes }
}

function normalizeCanvasProps(props: CanvasViewProps) {
  return {
    task: props.task ?? null,
    confirmed: props.confirmed ?? false,
    confirming: props.confirming ?? false,
    confirmError: props.confirmError ?? null,
    onConfirm: props.onConfirm ?? null,
    onBack: props.onBack ?? null,
  }
}

function useCanvasController(props: CanvasViewProps) {
  const view = props.view
  const item = view.item
  const actions = props.actions
  const shell = useCanvasShellState(item.text, item.revision)
  const documentState = useCanvasDocumentState(item.text)
  const interaction = useCanvasInteractionState()
  const annotation = useCanvasAnnotationState()
  const refs = useCanvasCoreRefs({
    revision: item.revision,
    dirty: interaction.dirty,
    saving: interaction.saving,
    sceneRevision: shell.sceneRevision,
  })
  const persistence = useCanvasPersistenceRefs({ revision: item.revision })
  const viewRefs = useCanvasViewRefs({
    text: item.text,
    sceneText: shell.sceneText,
    elements: documentState.elements,
  })
  const derived = useCanvasDerivedState({
    sceneText: shell.sceneText,
    elements: documentState.elements,
    mountKey: documentState.mountKey,
    mountViewportRef: persistence.mountViewportRef,
    threads: view.threads,
  })
  useCanvasEnvironmentEffects({
    sectionRef: refs.sectionRef,
    setWide: annotation.setWide,
    setDarkTheme: shell.setDarkTheme,
    setModule: documentState.setModule,
    setLoadError: interaction.setLoadError,
    moduleRef: documentState.moduleRef,
    timerRef: persistence.timerRef,
  })
  const applyViewRevision = useCanvasSceneEffects({
    revision: item.revision,
    text: item.text,
    setSceneRevision: shell.setSceneRevision,
    setSceneText: shell.setSceneText,
    setMountKey: documentState.setMountKey,
    setElements: documentState.setElements,
    setPickedElementId: annotation.setPickedElementId,
    elementsById: derived.elementsById,
    pickedElementId: annotation.pickedElementId,
    setViewport: documentState.setViewport,
    ready: documentState.ready,
    apiRef: refs.apiRef,
    stageRef: refs.stageRef,
    sceneTextRef: viewRefs.sceneTextRef,
    fitAppliedRef: viewRefs.fitAppliedRef,
    baseRevisionRef: refs.baseRevisionRef,
    interactedRef: refs.interactedRef,
    lastSignatureRef: persistence.lastSignatureRef,
    mergeReloadRef: persistence.mergeReloadRef,
    mountViewportRef: persistence.mountViewportRef,
    selfSavedRevisionRef: persistence.selfSavedRevisionRef,
    sceneRevisionRef: refs.sceneRevisionRef,
    dirtyRef: refs.dirtyRef,
    viewportRef: documentState.viewportRef,
  })

  const {
    darkTheme,
    mode,
    setMode,
    sideTab,
    setSideTab,
    exportOpen,
    setExportOpen,
    exportBusy,
    setExportBusy,
    modeRef,
    sceneText,
    setSceneText,
    sceneRevision,
    setSceneRevision,
  } = shell
  const {
    mountKey,
    module,
    moduleRef,
    ready,
    setReady,
    viewport,
    setViewport,
    viewportRef,
    setElements,
    selectedIds,
    setSelectedIds,
  } = documentState
  const {
    activeTool,
    setActiveTool,
    conflicts,
    setConflicts,
    saveError,
    setSaveError,
    loadError,
    dirty,
    setDirty,
    saving,
    setSaving,
    hoveredSuggestionId,
    setHoveredSuggestionId,
    busySuggestionId,
    setBusySuggestionId,
  } = interaction
  const {
    pickedElementId,
    setPickedElementId,
    openElementId,
    setOpenElementId,
    annotationElement,
    setAnnotationElement,
    annotationBody,
    setAnnotationBody,
    annotationAtt,
    annotationBusy,
    setAnnotationBusy,
    annotationError,
    setAnnotationError,
    wide,
  } = annotation
  const {
    apiRef,
    stageRef,
    sectionRef,
    interactedRef,
    dirtyRef,
    savingRef,
    sceneRevisionRef,
    baseRevisionRef,
  } = refs
  const {
    selfSavedRevisionRef,
    mergeReloadRef,
    mountViewportRef,
    lastSignatureRef,
    pendingTextRef,
    timerRef,
    queuedRef,
    viewRevisionRef,
  } = persistence
  const { viewTextRef, elementsRef, pointerStartRef, initialSelectionAppliedRef, lastApiRef } = viewRefs
  const { parsed, thumbnail, elementsById, initialData, threadGroups } = derived

  async function saveNow(): Promise<void> {
    if (actions === null) return
    if (savingRef.current) {
      queuedRef.current = true
      return
    }
    const text = pendingTextRef.current
    if (text === null) return
    pendingTextRef.current = null
    savingRef.current = true
    setSaving(true)
    setSaveError(null)
    try {
      const result = await actions.reviseCanvas(baseRevisionRef.current, text)
      selfSavedRevisionRef.current = result.revision
      baseRevisionRef.current = result.revision
      dirtyRef.current = false
      setDirty(false)
      setConflicts(result.conflicts)
      if (result.mergedFrom !== null) mergeReloadRef.current = viewportRef.current
      if (viewRevisionRef.current === result.revision) {
        const mergeViewport = mergeReloadRef.current
        mergeReloadRef.current = null
        if (mergeViewport !== null) applyViewRevision(result.revision, viewTextRef.current, mergeViewport)
        else {
          sceneRevisionRef.current = result.revision
          setSceneRevision(result.revision)
          setSceneText(viewTextRef.current)
        }
      }
    } catch (reason) {
      if (reason instanceof WorkItemError && reason.code === 'no_change') {
        dirtyRef.current = false
        setDirty(false)
      } else {
        setSaveError(workItemErrorText(reason))
      }
    } finally {
      savingRef.current = false
      setSaving(false)
      if (queuedRef.current) {
        queuedRef.current = false
        await saveNow()
      }
    }
  }

  const callbacks = useCanvasCallbacks({
    saveNow,
    modeRef,
    stageRef,
    setViewport,
    setSelectedIds,
    setActiveTool,
    lastSignatureRef,
    setElements,
    interactedRef,
    moduleRef,
    dirtyRef,
    setDirty,
    setSaveError,
    mode,
    ready,
    parsed,
    apiRef,
    initialSelectionAppliedRef,
    lastApiRef,
    setReady,
    mountViewportRef,
    pendingTextRef,
    timerRef,
  })
  const { handleSceneChange, handleScroll, handleApi } = callbacks

  const selectTool = (tool: CanvasTool): void => {
    const api = apiRef.current
    if (api === null) return
    setActiveTool(tool)
    api.setActiveTool({ type: tool })
  }

  const updateSelectedStyle = (patch: Record<string, unknown>): void => {
    const api = apiRef.current
    if (api === null || selectedIds.length === 0) return
    const idSet = new Set(selectedIds)
    interactedRef.current = true
    const current = api.getSceneElements()
    const next = current.map((el) => (
      idSet.has(el.id)
        ? { ...el, ...patch, version: el.version + 1, versionNonce: (el.versionNonce + 1) >>> 0 }
        : el
    )) as unknown as ExcalidrawElement[]
    api.updateScene({ elements: next })
  }

  const adjustZoom = (nextZoom: number): void => {
    const api = apiRef.current
    if (api === null) return
    const clamped = Math.min(3, Math.max(0.1, Math.round(nextZoom * 100) / 100))
    api.updateScene({ appState: { zoom: { value: clamped as NormalizedZoomValue } } })
  }

  const runHistory = (kind: 'undo' | 'redo'): void => {
    const stage = stageRef.current
    if (stage === null) return
    const selector = kind === 'undo'
      ? '.undo-redo-buttons button[aria-label="Undo"], .undo-redo-buttons button:first-of-type'
      : '.undo-redo-buttons button[aria-label="Redo"], .undo-redo-buttons button:last-of-type'
    const btn = stage.querySelector<HTMLButtonElement>(selector)
    if (btn !== null) {
      interactedRef.current = true
      btn.click()
    }
  }

  const chooseMode = (next: 'view' | 'edit'): void => {
    interactedRef.current = false
    setPickedElementId(null)
    setMode(next)
  }

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    interactedRef.current = true
    pointerStartRef.current = { x: event.clientX, y: event.clientY, button: event.button }
  }

  const handleStagePointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const start = pointerStartRef.current
    pointerStartRef.current = null
    if (modeRef.current !== 'view' || start === null || start.button !== 0 || event.button !== 0) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) return
    if (!(event.target instanceof HTMLCanvasElement)) return
    const stage = stageRef.current
    if (stage === null) return
    const rect = stage.getBoundingClientRect()
    const current = documentState.viewportRef.current
    const sceneX = (event.clientX - rect.left - current.offsetLeft) / current.zoom - current.scrollX
    const sceneY = (event.clientY - rect.top - current.offsetTop) / current.zoom - current.scrollY
    const hit = hitTestCanvasElement(elementsRef.current, sceneX, sceneY)
    setPickedElementId(hit?.id ?? null)
    if (hit !== null) setOpenElementId(null)
  }

  const markInteracted = (): void => {
    interactedRef.current = true
  }

  const submitAnnotation = (): void => {
    if (annotationElement === null || actions === null) return
    const body = annotationBody.trim()
    if (annotationAtt.reading || (body === '' && annotationAtt.list.length === 0)) return
    setAnnotationBusy(true)
    setAnnotationError(null)
    actions.addElementAnnotation(
      {
        elementId: annotationElement.id,
        label: canvasElementLabel(annotationElement),
        revision: sceneRevision,
      },
      body,
      annotationAtt.list,
    ).then(
      () => {
        setAnnotationBusy(false)
        setAnnotationElement(null)
        setAnnotationBody('')
        annotationAtt.clear()
      },
      (reason: unknown) => {
        setAnnotationBusy(false)
        setAnnotationError(workItemErrorText(reason))
      },
    )
  }

  const resolveElementSuggestion = (suggestionId: string, accept: boolean): void => {
    if (actions === null) return
    setBusySuggestionId(suggestionId)
    setSaveError(null)
    actions.resolveSuggestion(suggestionId, accept).then(
      () => {
        setBusySuggestionId(null)
        setHoveredSuggestionId(null)
      },
      (reason: unknown) => {
        setBusySuggestionId(null)
        setSaveError(workItemErrorText(reason))
      },
    )
  }

  const exportImage = async (kind: 'png' | 'svg'): Promise<void> => {
    const loaded = moduleRef.current
    const api = apiRef.current
    if (loaded === null || api === null) return
    setExportBusy(true)
    setExportOpen(false)
    try {
      const sceneElements = api.getSceneElements()
      const appState = api.getAppState()
      const files = api.getFiles()
      const baseName = item.path.replace(/^.*\//, '').replace(/\.excalidraw$/i, '') || item.workItemId
      if (kind === 'png') {
        const blob = await loaded.exportToBlob({
          elements: sceneElements,
          appState: { ...appState, exportBackground: true, viewBackgroundColor: '#ffffff' },
          files,
        })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `${baseName}.png`
        link.click()
        URL.revokeObjectURL(url)
      } else {
        const svg = await loaded.exportToSvg({
          elements: sceneElements,
          appState: { ...appState, exportBackground: true, viewBackgroundColor: '#ffffff' },
          files,
        })
        const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `${baseName}.svg`
        link.click()
        URL.revokeObjectURL(url)
      }
    } catch (reason: unknown) {
      setSaveError(workItemErrorText(reason))
    } finally {
      setExportBusy(false)
    }
  }

  const locateElements = (elementIds: readonly string[]): void => {
    const api = apiRef.current
    if (api === null || elementIds.length === 0) return
    const idSet = new Set(elementIds)
    const targets = api.getSceneElements().filter((el) => idSet.has(el.id))
    if (targets.length > 0) {
      api.scrollToContent(targets, { fitToContent: false, animate: true })
    }
  }

  const openLibrary = (): void => {
    void apiRef.current?.toggleSidebar({ name: 'library' })
  }

  const toggleExport = (): void => {
    setExportOpen((open) => !open)
  }

  const selection = deriveCanvasSelection({
    threads: view.threads,
    suggestions: view.elementSuggestions,
    elementsById,
    threadGroups,
    openThreadCount: props.openThreads,
    pickedElementId,
    mode,
    selectedIds,
    openElementId,
    hoveredSuggestionId,
  })
  const overlay = deriveCanvasOverlay({
    module,
    selectedElement: selection.selectedElement,
    viewport,
    hoveredSuggestion: selection.hoveredSuggestion,
    elementsById,
  })
  const options = normalizeCanvasProps(props)

  const annotateSelected = (): void => {
    if (selection.selectedElement === null) return
    setAnnotationElement(selection.selectedElement)
    setAnnotationBody('')
    setAnnotationError(null)
    setOpenElementId(null)
  }

  const cancelAnnotation = (): void => {
    setAnnotationElement(null)
    setAnnotationBody('')
    setAnnotationError(null)
  }

  return {
    item,
    actions,
    ...options,
    taskTitle: options.task?.title ?? null,
    utcOffsetMinutes: props.utcOffsetMinutes,
    darkTheme,
    mode,
    sideTab,
    setSideTab,
    exportOpen,
    exportBusy,
    sceneText,
    mountKey,
    initialData,
    thumbnail,
    ready,
    viewport,
    activeTool,
    conflicts,
    saveError,
    loadError,
    dirty,
    saving,
    hoveredSuggestionId,
    busySuggestionId,
    openElementId,
    annotationElement,
    annotationBody,
    annotationAtt,
    annotationBusy,
    annotationError,
    wide,
    stageRef,
    sectionRef,
    parsed,
    elementsById,
    threadGroups,
    ...selection,
    ...overlay,
    onChooseMode: chooseMode,
    onToggleExport: toggleExport,
    onExport: exportImage,
    onOpenLibrary: openLibrary,
    onPointerDown: handleStagePointerDown,
    onPointerUp: handleStagePointerUp,
    onInteract: markInteracted,
    onApi: handleApi,
    onSceneChange: handleSceneChange,
    onScroll: handleScroll,
    onSelectTool: selectTool,
    onUpdateStyle: updateSelectedStyle,
    onAnnotate: annotateSelected,
    onOpenElementChange: setOpenElementId,
    onAnnotationBody: setAnnotationBody,
    onSubmitAnnotation: submitAnnotation,
    onCancelAnnotation: cancelAnnotation,
    onAdjustZoom: adjustZoom,
    onRunHistory: runHistory,
    onResolveSuggestion: resolveElementSuggestion,
    onLocateElements: locateElements,
    onHoverSuggestion: setHoveredSuggestionId,
  }
}

export function CanvasView(props: CanvasViewProps): ReactElement {
  const canvas = useCanvasController(props)
  return (
    <section
      className="cwl-canvas"
      data-testid="canvas-view"
      data-mode={canvas.mode}
      data-theme={canvas.darkTheme ? 'dark' : 'light'}
      data-ready={canvas.ready ? 'true' : 'false'}
      data-scene-hash={sceneHash(canvas.sceneText)}
      data-viewport={JSON.stringify(canvas.viewport)}
      ref={canvas.sectionRef}
      aria-label="画布查看器"
    >
      <CanvasHeader
        item={canvas.item}
        mode={canvas.mode}
        ready={canvas.ready}
        loaded={canvas.ExcalidrawComponent !== null}
        exportOpen={canvas.exportOpen}
        exportBusy={canvas.exportBusy}
        confirmed={canvas.confirmed}
        confirming={canvas.confirming}
        confirmError={canvas.confirmError}
        actions={canvas.actions}
        onBack={canvas.onBack}
        onConfirm={canvas.onConfirm}
        onChooseMode={canvas.onChooseMode}
        onToggleExport={canvas.onToggleExport}
        onExport={canvas.onExport}
      />

      <div className="cwl-canvas-body">
        {canvas.conflicts.length > 0 ? (
          <div className="cwl-canvas-banner" data-testid="canvas-conflicts" role="status">
            {canvas.conflicts.length} 个元素两边都改了，用了你的版本
          </div>
        ) : null}
        {canvas.saveError === null ? null : (
          <div className="cwl-canvas-banner" data-tone="danger" data-testid="canvas-save-error" role="alert">
            {canvas.saveError}
          </div>
        )}

        {canvas.parsed === null ? (
          <div className="cwl-canvas-error" data-testid="canvas-error" role="alert">
            <div className="cwl-canvas-error-title">画布无法打开</div>
            <div className="cwl-canvas-error-message">场景 JSON 不能解析成 Excalidraw 画布。</div>
            <div className="cwl-canvas-hint">损坏的文件不会被覆盖，除非你主动修改并保存。</div>
          </div>
        ) : (
          <div className="cwl-canvas-layout" data-layout={canvas.wide ? 'right' : 'bottom'}>
            <CanvasStage
              ExcalidrawComponent={canvas.ExcalidrawComponent}
              mountKey={canvas.mountKey}
              initialData={canvas.initialData}
              thumbnail={canvas.thumbnail}
              stageRef={canvas.stageRef}
              darkTheme={canvas.darkTheme}
              mode={canvas.mode}
              ready={canvas.ready}
              onPointerDown={canvas.onPointerDown}
              onPointerUp={canvas.onPointerUp}
              onInteract={canvas.onInteract}
              onApi={canvas.onApi}
              onSceneChange={canvas.onSceneChange}
              onScroll={canvas.onScroll}
              activeTool={canvas.activeTool}
              onSelectTool={canvas.onSelectTool}
              selectedElement={canvas.selectedElement}
              actions={canvas.actions}
              onUpdateStyle={canvas.onUpdateStyle}
              onAnnotate={canvas.onAnnotate}
              viewport={canvas.viewport}
              onAdjustZoom={canvas.onAdjustZoom}
              onRunHistory={canvas.onRunHistory}
              highlightBoxes={canvas.highlightBoxes}
              pickedBox={canvas.pickedBox}
              threadGroups={canvas.threadGroups}
              elementsById={canvas.elementsById}
              openElementId={canvas.openElementId}
              onOpenElementChange={canvas.onOpenElementChange}
              annotationElement={canvas.annotationElement}
              annotationBody={canvas.annotationBody}
              annotationAttachments={canvas.annotationAtt}
              annotationBusy={canvas.annotationBusy}
              annotationError={canvas.annotationError}
              onAnnotationBody={canvas.onAnnotationBody}
              onSubmitAnnotation={canvas.onSubmitAnnotation}
              onCancelAnnotation={canvas.onCancelAnnotation}
              openThreads={canvas.openThreads}
              utcOffsetMinutes={canvas.utcOffsetMinutes}
              loadError={canvas.loadError}
            />

            <CanvasSidebar
              sideTab={canvas.sideTab}
              threadCount={canvas.threadCount}
              ready={canvas.ready}
              activeThreads={canvas.activeThreads}
              openSuggestions={canvas.openSuggestions}
              staleSuggestions={canvas.staleSuggestions}
              staleThreads={canvas.staleThreads}
              openElementId={canvas.openElementId}
              firstUnresolvedThreadId={canvas.firstUnresolvedThreadId}
              actions={canvas.actions}
              taskTitle={canvas.taskTitle}
              utcOffsetMinutes={canvas.utcOffsetMinutes}
              hoveredSuggestionId={canvas.hoveredSuggestionId}
              busySuggestionId={canvas.busySuggestionId}
              dirty={canvas.dirty}
              saving={canvas.saving}
              revision={canvas.item.revision}
              onSelectTab={canvas.setSideTab}
              onOpenLibrary={canvas.onOpenLibrary}
              onLocateElements={canvas.onLocateElements}
              onHoverSuggestion={canvas.onHoverSuggestion}
              onResolveSuggestion={canvas.onResolveSuggestion}
            />
          </div>
        )}
      </div>
    </section>
  )
}


type CanvasBox = ReturnType<typeof screenBox>

interface CanvasHighlightBox {
  readonly elementId: string
  readonly box: CanvasBox
}

interface CanvasModeSwitchProps {
  readonly mode: 'view' | 'edit'
  readonly onChooseMode: (next: 'view' | 'edit') => void
}

function CanvasModeSwitch({ mode, onChooseMode }: CanvasModeSwitchProps): ReactElement {
  return (
    <span className="cwl-canvas-mode-seg" role="tablist" aria-label="模式">
      <Button
        role="tab"
        variant="ghost"
        className="cwl-canvas-mode-btn"
        testId="canvas-mode-view"
        ariaSelected={mode === 'view'}
        onClick={() => onChooseMode('view')}
      >
        查看
      </Button>
      <Button
        role="tab"
        variant="ghost"
        className="cwl-canvas-mode-btn"
        testId="canvas-mode-edit"
        ariaSelected={mode === 'edit'}
        onClick={() => onChooseMode('edit')}
      >
        编辑
      </Button>
    </span>
  )
}

interface CanvasExportControlProps {
  readonly ready: boolean
  readonly loaded: boolean
  readonly busy: boolean
  readonly open: boolean
  readonly onToggle: () => void
  readonly onExport: (kind: 'png' | 'svg') => void
}

function CanvasExportControl({
  ready,
  loaded,
  busy,
  open,
  onToggle,
  onExport,
}: CanvasExportControlProps): ReactElement {
  const unavailable = !ready || !loaded
  return (
    <span className="cwl-canvas-export-wrap">
      <Button
        variant="secondary"
        className="cwl-canvas-head-btn cwl-canvas-export-btn"
        testId="canvas-export"
        disabled={unavailable || busy}
        title={unavailable ? '画布加载中' : '导出 PNG 或 SVG'}
        onClick={onToggle}
      >
        导出 ▾
      </Button>
      {open ? (
        <div className="cwl-canvas-export-menu" role="menu" data-testid="canvas-export-menu">
          <button type="button" role="menuitem" className="cwl-canvas-export-item" onClick={() => void onExport('png')}>
            导出 PNG
          </button>
          <button type="button" role="menuitem" className="cwl-canvas-export-item" onClick={() => void onExport('svg')}>
            导出 SVG
          </button>
        </div>
      ) : null}
    </span>
  )
}

interface CanvasHeaderProps {
  readonly item: WorkItemView['item']
  readonly mode: 'view' | 'edit'
  readonly ready: boolean
  readonly loaded: boolean
  readonly exportOpen: boolean
  readonly exportBusy: boolean
  readonly confirmed: boolean
  readonly confirming: boolean
  readonly confirmError: string | null
  readonly actions: WorkItemActions | null
  readonly onBack: (() => void) | null
  readonly onConfirm: (() => void) | null
  readonly onChooseMode: (next: 'view' | 'edit') => void
  readonly onToggleExport: () => void
  readonly onExport: (kind: 'png' | 'svg') => void
}

function CanvasHeader(props: CanvasHeaderProps): ReactElement {
  return (
    <>
      <header className="cwl-canvas-head">
        <button
          type="button"
          className="cwl-canvas-back"
          aria-label="返回工作项列表"
          disabled={props.onBack === null}
          title={props.onBack === null ? '无返回目标' : '返回工作项列表'}
          onClick={() => props.onBack?.()}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <h1 className="cwl-canvas-title">{props.item.title}</h1>
        <span className="cwl-canvas-path" data-testid="work-item-path">{props.item.path}</span>
        <span className="cwl-canvas-head-tools">
          <CanvasModeSwitch mode={props.mode} onChooseMode={props.onChooseMode} />
          <Button
            variant="secondary"
            className="cwl-canvas-head-btn cwl-canvas-confirm-btn"
            testId="work-item-confirm"
            disabled={props.actions === null || props.confirmed || props.confirming || props.onConfirm === null}
            onClick={() => props.onConfirm?.()}
          >
            {props.confirmed ? '已确认' : '确认'}
          </Button>
          <CanvasExportControl
            ready={props.ready}
            loaded={props.loaded}
            busy={props.exportBusy}
            open={props.exportOpen}
            onToggle={props.onToggleExport}
            onExport={props.onExport}
          />
        </span>
      </header>
      {props.confirmError === null ? null : (
        <p className="cwl-work-item-error" role="alert" data-testid="work-item-error">{props.confirmError}</p>
      )}
    </>
  )
}

interface CanvasDrawingToolbarProps {
  readonly activeTool: CanvasTool
  readonly onSelectTool: (tool: CanvasTool) => void
}

function CanvasDrawingToolbar({ activeTool, onSelectTool }: CanvasDrawingToolbarProps): ReactElement {
  return (
    <div className="cwl-canvas-fl cwl-canvas-toolbar" role="toolbar" aria-label="绘图工具" data-testid="canvas-toolbar">
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="选择"
        aria-pressed={activeTool === 'selection'}
        onClick={() => onSelectTool('selection')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <path d="M6 3l12 9-5.5 1L15 20l-2.5 1-2.5-7L6 17z" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="矩形"
        aria-pressed={activeTool === 'rectangle'}
        onClick={() => onSelectTool('rectangle')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="5" width="16" height="14" rx="2" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="菱形"
        aria-pressed={activeTool === 'diamond'}
        onClick={() => onSelectTool('diamond')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3l9 9-9 9-9-9z" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="椭圆"
        aria-pressed={activeTool === 'ellipse'}
        onClick={() => onSelectTool('ellipse')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <ellipse cx="12" cy="12" rx="9" ry="7" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="箭头"
        aria-pressed={activeTool === 'arrow'}
        onClick={() => onSelectTool('arrow')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 20L20 4M11 4h9v9" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="画笔"
        aria-pressed={activeTool === 'freedraw'}
        onClick={() => onSelectTool('freedraw')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 20l4-1 11-11-3-3L5 16z" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl cwl-canvas-tl-text"
        aria-label="文字"
        aria-pressed={activeTool === 'text'}
        onClick={() => onSelectTool('text')}
      >
        A
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="图片"
        aria-pressed={activeTool === 'image'}
        onClick={() => onSelectTool('image')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 16l5-5 4 4 3-3 6 6" />
        </svg>
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="橡皮擦"
        aria-pressed={activeTool === 'eraser'}
        onClick={() => onSelectTool('eraser')}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 20h12M5 15l9-9 5 5-8 8H8z" />
        </svg>
      </button>
      <span className="cwl-canvas-tool-sep" aria-hidden="true" />
      <button
        type="button"
        className="cwl-canvas-mermaid-btn"
        disabled
        title="请从图表工作项点击「转为画布」生成"
      >
        从 Mermaid 生成
      </button>
    </div>
  )
}

interface CanvasStylePanelProps {
  readonly selectedElement: CanvasElement
  readonly actions: WorkItemActions | null
  readonly onUpdateStyle: (patch: Record<string, unknown>) => void
  readonly onAnnotate: () => void
}

function CanvasStylePanel({
  selectedElement,
  actions,
  onUpdateStyle,
  onAnnotate,
}: CanvasStylePanelProps): ReactElement {
  return (
    <div className="cwl-canvas-fl cwl-canvas-props" data-testid="canvas-props" aria-label="样式属性">
      <div>
        <div className="cwl-canvas-props-label">描边</div>
        <div className="cwl-canvas-swatch-row">
          {STROKE_SWATCHES.map((swatch) => {
            const active = (selectedElement['strokeColor'] ?? '#1f1f1f') === swatch.value
            return (
              <button
                key={swatch.value}
                type="button"
                className="cwl-canvas-sw"
                aria-label={`描边 ${swatch.label}`}
                aria-pressed={active}
                style={{ background: swatch.cssVar }}
                onClick={() => onUpdateStyle({ strokeColor: swatch.value })}
              />
            )
          })}
        </div>
      </div>
      <div>
        <div className="cwl-canvas-props-label">背景</div>
        <div className="cwl-canvas-swatch-row">
          {BG_SWATCHES.map((swatch) => {
            const bg = selectedElement['backgroundColor']
            const active = bg === swatch.value
            return (
              <button
                key={swatch.value}
                type="button"
                className="cwl-canvas-sw"
                data-bordered={swatch.bordered ? 'true' : undefined}
                aria-label={`背景 ${swatch.label}`}
                aria-pressed={active}
                style={{ background: swatch.cssVar }}
                onClick={() => onUpdateStyle({ backgroundColor: swatch.value })}
              />
            )
          })}
        </div>
      </div>
      <div>
        <div className="cwl-canvas-props-label">线宽 · 风格</div>
        <div className="cwl-canvas-pill-row">
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={(numberField(selectedElement, 'strokeWidth') ?? 2) <= 2}
            onClick={() => onUpdateStyle({ strokeWidth: 2 })}
          >
            细
          </button>
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={(numberField(selectedElement, 'strokeWidth') ?? 2) > 2}
            onClick={() => onUpdateStyle({ strokeWidth: 4 })}
          >
            中
          </button>
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={selectedElement['type'] !== 'text' && (numberField(selectedElement, 'roughness') ?? 0) >= 1}
            onClick={() => onUpdateStyle({ roughness: 1 })}
          >
            手绘
          </button>
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={selectedElement['type'] !== 'text' && (numberField(selectedElement, 'roughness') ?? 0) === 0}
            onClick={() => onUpdateStyle({ roughness: 0 })}
          >
            规整
          </button>
        </div>
      </div>
      <div>
        <div className="cwl-canvas-props-label">字体</div>
        <div className="cwl-canvas-pill-row">
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={selectedElement['fontFamily'] === 1}
            onClick={() => onUpdateStyle({ fontFamily: 1 })}
          >
            手写
          </button>
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={(selectedElement['fontFamily'] ?? 2) === 2}
            onClick={() => onUpdateStyle({ fontFamily: 2 })}
          >
            常规
          </button>
          <button
            type="button"
            className="cwl-canvas-pill"
            aria-pressed={selectedElement['fontFamily'] === 3}
            onClick={() => onUpdateStyle({ fontFamily: 3 })}
          >
            等宽
          </button>
        </div>
      </div>
      <div className="cwl-canvas-props-note">中文回退：思源黑体</div>
      <div className="cwl-canvas-props-detail" data-testid="canvas-detail" data-element={selectedElement.id}>
        <span className="cwl-canvas-props-detail-meta" title={selectedElement.id}>
          <span className="cwl-canvas-detail-id">{selectedElement.id}</span>
          <span className="cwl-canvas-detail-label">
            {canvasElementLabel(selectedElement) === '' ? '（无文字）' : canvasElementLabel(selectedElement)}
          </span>
        </span>
        <button
          type="button"
          className="cwl-canvas-link-btn"
          data-testid="canvas-annotate"
          disabled={actions === null}
          onClick={onAnnotate}
        >
          批注
        </button>
      </div>
    </div>
  )
}

interface CanvasZoomBarProps {
  readonly viewport: CanvasViewport
  readonly mode: 'view' | 'edit'
  readonly onAdjustZoom: (nextZoom: number) => void
  readonly onRunHistory: (kind: 'undo' | 'redo') => void
}

function CanvasZoomBar({ viewport, mode, onAdjustZoom, onRunHistory }: CanvasZoomBarProps): ReactElement {
  return (
    <div className="cwl-canvas-fl cwl-canvas-zoombar" data-testid="canvas-zoombar" aria-label="缩放与撤销">
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="缩小"
        onClick={() => onAdjustZoom(viewport.zoom - 0.1)}
      >
        −
      </button>
      <button
        type="button"
        className="cwl-canvas-zoom-val"
        aria-label="重置缩放"
        onClick={() => onAdjustZoom(1)}
      >
        {Math.round(viewport.zoom * 100)}%
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="放大"
        onClick={() => onAdjustZoom(viewport.zoom + 0.1)}
      >
        +
      </button>
      <span className="cwl-canvas-zoom-sep" aria-hidden="true" />
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="撤销"
        disabled={mode !== 'edit'}
        title={mode !== 'edit' ? '进入编辑模式后可撤销' : '撤销'}
        onClick={() => onRunHistory('undo')}
      >
        ↶
      </button>
      <button
        type="button"
        className="cwl-canvas-tl"
        aria-label="重做"
        disabled={mode !== 'edit'}
        title={mode !== 'edit' ? '进入编辑模式后可重做' : '重做'}
        onClick={() => onRunHistory('redo')}
      >
        ↷
      </button>
    </div>
  )
}

interface CanvasHighlightsProps {
  readonly mode: 'view' | 'edit'
  readonly highlightBoxes: readonly CanvasHighlightBox[]
  readonly pickedBox: CanvasBox | null
}

function CanvasHighlights({ mode, highlightBoxes, pickedBox }: CanvasHighlightsProps): ReactElement {
  return (
    <div className="cwl-canvas-highlights" aria-hidden="true">
      {highlightBoxes.map(({ elementId, box }) => (
        <div
          key={elementId}
          className="cwl-canvas-highlight"
          data-testid={`canvas-highlight-${elementId}`}
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        />
      ))}
      {mode === 'view' && pickedBox !== null ? (
        <div
          className="cwl-canvas-highlight cwl-canvas-picked"
          data-testid="canvas-picked"
          style={{ left: pickedBox.left, top: pickedBox.top, width: pickedBox.width, height: pickedBox.height }}
        />
      ) : null}
    </div>
  )
}

interface CanvasThreadDotsProps {
  readonly threadGroups: ReadonlyMap<string, AnnotationThread[]>
  readonly elementsById: ReadonlyMap<string, CanvasElement>
  readonly viewport: CanvasViewport
  readonly openElementId: string | null
  readonly onOpenElementChange: (elementId: string | null) => void
}

function CanvasThreadDots({
  threadGroups,
  elementsById,
  viewport,
  openElementId,
  onOpenElementChange,
}: CanvasThreadDotsProps): ReactElement {
  return (
    <div className="cwl-canvas-dots">
      {[...threadGroups.entries()].map(([elementId, threads]) => {
        const element = elementsById.get(elementId)
        if (element === undefined) return null
        const box = screenBox(element, viewport)
        const unresolved = threads.some((thread) => !thread.resolved)
        return (
          <span
            key={elementId}
            className="cwl-canvas-dot-slot"
            style={{ left: box.left + box.width, top: box.top }}
          >
            <Button
              variant="ghost"
              className="cwl-canvas-dot"
              testId={`canvas-dot-${elementId}`}
              ariaLabel={`元素 ${elementId} 的 ${threads.length} 条批注`}
              ariaPressed={openElementId === elementId}
              data={{ 'data-element': elementId, 'data-resolved': unresolved ? undefined : 'true' }}
              onClick={() => onOpenElementChange(openElementId === elementId ? null : elementId)}
            >
              {threads.length}
            </Button>
          </span>
        )
      })}
    </div>
  )
}

interface CanvasElementDetailProps {
  readonly selectedElement: CanvasElement
  readonly actions: WorkItemActions | null
  readonly onAnnotate: () => void
}

function CanvasElementDetail({ selectedElement, actions, onAnnotate }: CanvasElementDetailProps): ReactElement {
  return (
    <div className="cwl-canvas-detail" data-testid="canvas-detail" data-element={selectedElement.id}>
      <span className="cwl-canvas-detail-id">{selectedElement.id}</span>
      <span className="cwl-canvas-detail-label">
        {canvasElementLabel(selectedElement) === '' ? '（无文字）' : canvasElementLabel(selectedElement)}
      </span>
      <Button
        variant="primary"
        className="cwl-btn"
        testId="canvas-annotate"
        disabled={actions === null}
        onClick={onAnnotate}
      >
        批注
      </Button>
    </div>
  )
}

interface CanvasAnnotationComposeProps {
  readonly element: CanvasElement
  readonly body: string
  readonly attachments: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly error: string | null
  readonly onBody: (value: string) => void
  readonly onSubmit: () => void
  readonly onCancel: () => void
}

function CanvasAnnotationCompose({
  element,
  body,
  attachments,
  busy,
  error,
  onBody,
  onSubmit,
  onCancel,
}: CanvasAnnotationComposeProps): ReactElement {
  return (
    <div className="cwl-canvas-compose" data-testid="canvas-compose">
      <p className="cwl-canvas-compose-title">
        在元素 {element.id}
        {canvasElementLabel(element) === '' ? '' : `「${canvasElementLabel(element)}」`}
        上写批注
      </p>
      <div className="cwl-att-compose" onPaste={attachments.onPaste}>
        <CommentInput
          label="批注内容"
          className="cwl-input"
          testId="canvas-annotation-input"
          placeholder="写下批注…"
          value={body}
          disabled={busy}
          onValue={onBody}
          onSubmit={onSubmit}
        />
        <AttachmentTray pending={attachments} disabled={busy} testId="canvas-annotation" />
      </div>
      <div className="cwl-canvas-compose-actions">
        <Button
          variant="primary"
          className="cwl-btn"
          testId="canvas-annotation-save"
          disabled={busy || attachments.reading || (body.trim() === '' && attachments.list.length === 0)}
          onClick={onSubmit}
        >
          提交批注
        </Button>
        <Button
          variant="ghost"
          className="cwl-btn"
          testId="canvas-annotation-cancel"
          disabled={busy}
          onClick={onCancel}
        >
          取消
        </Button>
      </div>
      {error === null ? null : (
        <p className="cwl-canvas-error-text" role="alert">{error}</p>
      )}
    </div>
  )
}

interface CanvasThreadsPanelProps {
  readonly elementId: string
  readonly threads: readonly AnnotationThread[]
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
  readonly onClose: () => void
}

function CanvasThreadsPanel({
  elementId,
  threads,
  actions,
  utcOffsetMinutes,
  onClose,
}: CanvasThreadsPanelProps): ReactElement {
  return (
    <div className="cwl-canvas-threads" data-testid="canvas-threads">
      <header className="cwl-canvas-threads-h">
        <span className="cwl-canvas-threads-title">元素 {elementId} 的批注</span>
        <Button
          variant="ghost"
          className="cwl-btn cwl-canvas-threads-close"
          testId="canvas-threads-close"
          onClick={onClose}
        >
          关闭
        </Button>
      </header>
      {threads.map((thread) => (
        <CanvasThread
          key={thread.threadId}
          thread={thread}
          actions={actions}
          utcOffsetMinutes={utcOffsetMinutes}
        />
      ))}
    </div>
  )
}

function CanvasThumbnailSlot(props: { readonly model: ThumbnailModel | null }): ReactElement | null {
  return props.model === null ? null : <CanvasThumbnail model={props.model} />
}

function CanvasLoadError(props: { readonly error: string | null }): ReactElement | null {
  return props.error === null ? null : (
    <div className="cwl-canvas-error" data-testid="canvas-load-error" role="alert">
      <div className="cwl-canvas-error-title">画布组件加载失败</div>
      <div className="cwl-canvas-error-message">{props.error}</div>
    </div>
  )
}

interface CanvasStageProps {
  readonly ExcalidrawComponent: ExcalidrawModule['Excalidraw'] | null
  readonly mountKey: number
  readonly initialData: ExcalidrawInitialDataState | null
  readonly thumbnail: ThumbnailModel | null
  readonly stageRef: RefObject<HTMLDivElement>
  readonly darkTheme: boolean
  readonly mode: 'view' | 'edit'
  readonly ready: boolean
  readonly onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  readonly onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void
  readonly onInteract: () => void
  readonly onApi: (api: ExcalidrawImperativeAPI) => void
  readonly onSceneChange: (
    next: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => void
  readonly onScroll: (scrollX: number, scrollY: number, zoom: { readonly value: number }) => void
  readonly activeTool: CanvasTool
  readonly onSelectTool: (tool: CanvasTool) => void
  readonly selectedElement: CanvasElement | null
  readonly actions: WorkItemActions | null
  readonly onUpdateStyle: (patch: Record<string, unknown>) => void
  readonly onAnnotate: () => void
  readonly viewport: CanvasViewport
  readonly onAdjustZoom: (nextZoom: number) => void
  readonly onRunHistory: (kind: 'undo' | 'redo') => void
  readonly highlightBoxes: readonly CanvasHighlightBox[]
  readonly pickedBox: CanvasBox | null
  readonly threadGroups: ReadonlyMap<string, AnnotationThread[]>
  readonly elementsById: ReadonlyMap<string, CanvasElement>
  readonly openElementId: string | null
  readonly onOpenElementChange: (elementId: string | null) => void
  readonly annotationElement: CanvasElement | null
  readonly annotationBody: string
  readonly annotationAttachments: ReturnType<typeof useAttachments>
  readonly annotationBusy: boolean
  readonly annotationError: string | null
  readonly onAnnotationBody: (value: string) => void
  readonly onSubmitAnnotation: () => void
  readonly onCancelAnnotation: () => void
  readonly openThreads: readonly AnnotationThread[]
  readonly utcOffsetMinutes: number
  readonly loadError: string | null
}

function CanvasStage(props: CanvasStageProps): ReactElement {
  const ExcalidrawComponent = props.ExcalidrawComponent
  const loaded = props.ready && ExcalidrawComponent !== null
  const editing = loaded && props.mode === 'edit'
  return (
    <div
      className="cwl-canvas-stage"
      data-testid="canvas-stage"
      ref={props.stageRef}
      onPointerDownCapture={props.onPointerDown}
      onPointerUpCapture={props.onPointerUp}
      onKeyDownCapture={props.onInteract}
    >
      {ExcalidrawComponent === null ? (
        <CanvasThumbnailSlot model={props.thumbnail} />
      ) : (
        <ExcalidrawComponent
          key={props.mountKey}
          initialData={props.initialData}
          viewModeEnabled={props.mode === 'view'}
          theme={props.darkTheme ? 'dark' : 'light'}
          validateEmbeddable={false}
          excalidrawAPI={props.onApi}
          onChange={props.onSceneChange}
          onScrollChange={props.onScroll}
          UIOptions={{
            canvasActions: {
              loadScene: false,
              saveToActiveFile: false,
              export: false,
              saveAsImage: false,
              clearCanvas: false,
              changeViewBackgroundColor: false,
              toggleTheme: false,
            },
            tools: { image: false },
          }}
        />
      )}
      {editing ? (
        <CanvasDrawingToolbar activeTool={props.activeTool} onSelectTool={props.onSelectTool} />
      ) : null}

      {editing && props.selectedElement !== null ? (
        <CanvasStylePanel
          selectedElement={props.selectedElement}
          actions={props.actions}
          onUpdateStyle={props.onUpdateStyle}
          onAnnotate={props.onAnnotate}
        />
      ) : null}

      {loaded ? (
        <CanvasZoomBar
          viewport={props.viewport}
          mode={props.mode}
          onAdjustZoom={props.onAdjustZoom}
          onRunHistory={props.onRunHistory}
        />
      ) : null}

      {loaded ? (
        <CanvasHighlights mode={props.mode} highlightBoxes={props.highlightBoxes} pickedBox={props.pickedBox} />
      ) : null}
      {loaded ? (
        <CanvasThreadDots
          threadGroups={props.threadGroups}
          elementsById={props.elementsById}
          viewport={props.viewport}
          openElementId={props.openElementId}
          onOpenElementChange={props.onOpenElementChange}
        />
      ) : null}

      {props.mode === 'view' && props.selectedElement !== null ? (
        <CanvasElementDetail selectedElement={props.selectedElement} actions={props.actions} onAnnotate={props.onAnnotate} />
      ) : null}

      {props.annotationElement === null ? null : (
        <CanvasAnnotationCompose
          element={props.annotationElement}
          body={props.annotationBody}
          attachments={props.annotationAttachments}
          busy={props.annotationBusy}
          error={props.annotationError}
          onBody={props.onAnnotationBody}
          onSubmit={props.onSubmitAnnotation}
          onCancel={props.onCancelAnnotation}
        />
      )}

      {props.openElementId === null ? null : (
        <CanvasThreadsPanel
          elementId={props.openElementId}
          threads={props.openThreads}
          actions={props.actions}
          utcOffsetMinutes={props.utcOffsetMinutes}
          onClose={() => props.onOpenElementChange(null)}
        />
      )}

      <CanvasLoadError error={props.loadError} />
    </div>
  )
}

interface CanvasSidebarProps {
  readonly sideTab: 'annotations' | 'library'
  readonly threadCount: number
  readonly ready: boolean
  readonly activeThreads: readonly AnnotationThread[]
  readonly openSuggestions: WorkItemView['elementSuggestions']
  readonly staleSuggestions: WorkItemView['elementSuggestions']
  readonly staleThreads: readonly AnnotationThread[]
  readonly openElementId: string | null
  readonly firstUnresolvedThreadId: string | null
  readonly actions: WorkItemActions | null
  readonly taskTitle: string | null
  readonly utcOffsetMinutes: number
  readonly hoveredSuggestionId: string | null
  readonly busySuggestionId: string | null
  readonly dirty: boolean
  readonly saving: boolean
  readonly revision: number
  readonly onSelectTab: (tab: 'annotations' | 'library') => void
  readonly onOpenLibrary: () => void
  readonly onLocateElements: (elementIds: readonly string[]) => void
  readonly onHoverSuggestion: (suggestionId: string | null) => void
  readonly onResolveSuggestion: (suggestionId: string, accept: boolean) => void
}

function CanvasSidebarTabs(props: {
  readonly sideTab: 'annotations' | 'library'
  readonly threadCount: number
  readonly onSelectTab: (tab: 'annotations' | 'library') => void
}): ReactElement {
  return (
    <div className="cwl-canvas-side-tabs" role="tablist" aria-label="侧栏">
      <Button
        role="tab"
        variant="ghost"
        className="cwl-canvas-side-tab"
        testId="work-item-thread-count"
        ariaSelected={props.sideTab === 'annotations'}
        onClick={() => props.onSelectTab('annotations')}
      >
        批注 {props.threadCount}
      </Button>
      <Button
        role="tab"
        variant="ghost"
        className="cwl-canvas-side-tab"
        testId="canvas-side-library"
        ariaSelected={props.sideTab === 'library'}
        onClick={() => props.onSelectTab('library')}
      >
        素材库
      </Button>
    </div>
  )
}

function CanvasLibraryBlock(props: {
  readonly ready: boolean
  readonly onOpen: () => void
}): ReactElement {
  return (
    <div className="cwl-canvas-side-list">
      <div className="cwl-canvas-card">
        <p className="cwl-canvas-card-body">使用 Excalidraw 内置素材库管理可复用图形。</p>
        <div className="cwl-canvas-card-links">
          <button
            type="button"
            className="cwl-canvas-link-btn"
            disabled={!props.ready}
            title={props.ready ? '打开 Excalidraw 素材库' : '画布加载中'}
            onClick={props.onOpen}
          >
            打开画布素材库
          </button>
        </div>
      </div>
    </div>
  )
}

function CanvasActiveThreads(props: {
  readonly activeThreads: readonly AnnotationThread[]
  readonly openElementId: string | null
  readonly firstUnresolvedThreadId: string | null
  readonly actions: WorkItemActions | null
  readonly onLocateElements: (elementIds: readonly string[]) => void
}): ReactElement {
  return (
    <>
      {props.activeThreads.map((thread) => {
        const isActive = props.openElementId !== null
          ? thread.element?.elementId === props.openElementId
          : thread.threadId === props.firstUnresolvedThreadId
        return (
          <SidebarThreadCard
            key={thread.threadId}
            thread={thread}
            active={isActive}
            actions={props.actions}
            onSelect={() => {
              const elId = thread.element?.elementId
              if (elId !== undefined) props.onLocateElements([elId])
            }}
          />
        )
      })}
    </>
  )
}

function CanvasSuggestionCard(props: {
  readonly suggestion: CanvasSuggestion
  readonly taskTitle: string | null
  readonly utcOffsetMinutes: number
  readonly hovered: boolean
  readonly ready: boolean
  readonly actions: WorkItemActions | null
  readonly busy: boolean
  readonly dirty: boolean
  readonly saving: boolean
  readonly onHover: (suggestionId: string | null) => void
  readonly onLocate: (elementIds: readonly string[]) => void
  readonly onResolve: (suggestionId: string, accept: boolean) => void
}): ReactElement {
  const stale = props.suggestion.status === 'stale'
  const changeIds = props.suggestion.changes.map((change) => change.elementId)
  return (
    <article
      className="cwl-canvas-card"
      data-testid={`canvas-suggestion-${props.suggestion.suggestionId}`}
      data-hover={props.hovered ? 'true' : undefined}
      onMouseEnter={() => props.onHover(props.suggestion.suggestionId)}
      onMouseLeave={() => props.onHover(null)}
    >
      <div className="cwl-canvas-card-head">
        <span className="cwl-canvas-av" data-author={props.suggestion.author}>
          {AUTHOR_AVATAR[props.suggestion.author]}
        </span>
        <span className="cwl-canvas-card-author">
          {props.taskTitle ?? `${AUTHOR_LABEL[props.suggestion.author]}的建议`}
        </span>
        <span className="cwl-canvas-card-meta">
          {formatClock(props.suggestion.createdAt, props.utcOffsetMinutes)} · 改 {props.suggestion.changes.length} 处
        </span>
      </div>
      {props.suggestion.rationale === '' ? null : (
        <p className="cwl-canvas-card-body">{props.suggestion.rationale}</p>
      )}
      {stale ? (
        <Chip className="cwl-chip cwl-canvas-sugg-stale" tone="warn" testId={`canvas-suggestion-stale-${props.suggestion.suggestionId}`}>
          已失效
        </Chip>
      ) : (
        <div className="cwl-canvas-card-links">
          <button
            type="button"
            className="cwl-canvas-link-btn"
            disabled={!props.ready || changeIds.length === 0}
            onClick={() => props.onLocate(changeIds)}
          >
            定位
          </button>
          <button
            type="button"
            className="cwl-canvas-link-btn"
            data-testid={`canvas-accept-${props.suggestion.suggestionId}`}
            disabled={props.actions === null || props.busy || props.dirty || props.saving}
            onClick={() => props.onResolve(props.suggestion.suggestionId, true)}
          >
            接受
          </button>
          <button
            type="button"
            className="cwl-canvas-link-btn cwl-canvas-link-muted"
            data-testid={`canvas-reject-${props.suggestion.suggestionId}`}
            disabled={props.actions === null || props.busy || props.dirty || props.saving}
            onClick={() => props.onResolve(props.suggestion.suggestionId, false)}
          >
            拒绝
          </button>
        </div>
      )}
    </article>
  )
}

function CanvasSuggestionList(props: {
  readonly openSuggestions: WorkItemView['elementSuggestions']
  readonly staleSuggestions: WorkItemView['elementSuggestions']
  readonly taskTitle: string | null
  readonly utcOffsetMinutes: number
  readonly hoveredSuggestionId: string | null
  readonly ready: boolean
  readonly actions: WorkItemActions | null
  readonly busySuggestionId: string | null
  readonly dirty: boolean
  readonly saving: boolean
  readonly onHoverSuggestion: (suggestionId: string | null) => void
  readonly onLocateElements: (elementIds: readonly string[]) => void
  readonly onResolveSuggestion: (suggestionId: string, accept: boolean) => void
}): ReactElement {
  return (
    <>
      {[...props.openSuggestions, ...props.staleSuggestions].map((suggestion) => (
        <CanvasSuggestionCard
          key={suggestion.suggestionId}
          suggestion={suggestion}
          taskTitle={props.taskTitle}
          utcOffsetMinutes={props.utcOffsetMinutes}
          hovered={props.hoveredSuggestionId === suggestion.suggestionId}
          ready={props.ready}
          actions={props.actions}
          busy={props.busySuggestionId !== null}
          dirty={props.dirty}
          saving={props.saving}
          onHover={props.onHoverSuggestion}
          onLocate={props.onLocateElements}
          onResolve={props.onResolveSuggestion}
        />
      ))}
    </>
  )
}

function CanvasStaleThreads(props: {
  readonly staleThreads: readonly AnnotationThread[]
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  return (
    <section className="cwl-canvas-stale-group" data-testid="canvas-stale-threads">
      <h3 className="cwl-canvas-suggestions-h">元素已删除</h3>
      {props.staleThreads.map((thread) => (
        <CanvasThread
          key={thread.threadId}
          thread={thread}
          actions={props.actions}
          utcOffsetMinutes={props.utcOffsetMinutes}
        />
      ))}
    </section>
  )
}

function CanvasAnnotationsPanel(props: {
  readonly activeThreads: readonly AnnotationThread[]
  readonly openSuggestions: WorkItemView['elementSuggestions']
  readonly staleSuggestions: WorkItemView['elementSuggestions']
  readonly staleThreads: readonly AnnotationThread[]
  readonly openElementId: string | null
  readonly firstUnresolvedThreadId: string | null
  readonly actions: WorkItemActions | null
  readonly taskTitle: string | null
  readonly utcOffsetMinutes: number
  readonly hoveredSuggestionId: string | null
  readonly busySuggestionId: string | null
  readonly dirty: boolean
  readonly saving: boolean
  readonly ready: boolean
  readonly onLocateElements: (elementIds: readonly string[]) => void
  readonly onHoverSuggestion: (suggestionId: string | null) => void
  readonly onResolveSuggestion: (suggestionId: string, accept: boolean) => void
}): ReactElement {
  const empty = props.activeThreads.length === 0
    && props.openSuggestions.length === 0
    && props.staleSuggestions.length === 0
    && props.staleThreads.length === 0
  return (
    <div className="cwl-canvas-side-list">
      {empty ? (
        <EmptyState className="cwl-empty" testId="canvas-suggestions-empty" role="status">
          没有待处理的批注或建议。
        </EmptyState>
      ) : null}

      <CanvasActiveThreads
        activeThreads={props.activeThreads}
        openElementId={props.openElementId}
        firstUnresolvedThreadId={props.firstUnresolvedThreadId}
        actions={props.actions}
        onLocateElements={props.onLocateElements}
      />

      <CanvasSuggestionList
        openSuggestions={props.openSuggestions}
        staleSuggestions={props.staleSuggestions}
        taskTitle={props.taskTitle}
        utcOffsetMinutes={props.utcOffsetMinutes}
        hoveredSuggestionId={props.hoveredSuggestionId}
        ready={props.ready}
        actions={props.actions}
        busySuggestionId={props.busySuggestionId}
        dirty={props.dirty}
        saving={props.saving}
        onHoverSuggestion={props.onHoverSuggestion}
        onLocateElements={props.onLocateElements}
        onResolveSuggestion={props.onResolveSuggestion}
      />

      {props.staleThreads.length === 0 ? null : (
        <CanvasStaleThreads
          staleThreads={props.staleThreads}
          actions={props.actions}
          utcOffsetMinutes={props.utcOffsetMinutes}
        />
      )}
    </div>
  )
}

function CanvasSidebarFooter(props: {
  readonly saving: boolean
  readonly dirty: boolean
  readonly revision: number
}): ReactElement {
  return (
    <footer className="cwl-canvas-side-foot">
      <span>
        {props.saving ? '保存中…' : props.dirty ? '未保存' : '已保存'} · <span data-testid="work-item-revision">r{props.revision}</span> · 实时
      </span>
      <span>导出的 PNG / SVG 进 Artifact 工作室</span>
    </footer>
  )
}

function CanvasSidebar(props: CanvasSidebarProps): ReactElement {
  return (
    <aside className="cwl-canvas-side" data-testid="canvas-suggestions" aria-label="侧栏">
      <CanvasSidebarTabs
        sideTab={props.sideTab}
        threadCount={props.threadCount}
        onSelectTab={props.onSelectTab}
      />

      {props.sideTab === 'library' ? (
        <CanvasLibraryBlock ready={props.ready} onOpen={props.onOpenLibrary} />
      ) : (
        <CanvasAnnotationsPanel
          activeThreads={props.activeThreads}
          openSuggestions={props.openSuggestions}
          staleSuggestions={props.staleSuggestions}
          staleThreads={props.staleThreads}
          openElementId={props.openElementId}
          firstUnresolvedThreadId={props.firstUnresolvedThreadId}
          actions={props.actions}
          taskTitle={props.taskTitle}
          utcOffsetMinutes={props.utcOffsetMinutes}
          hoveredSuggestionId={props.hoveredSuggestionId}
          busySuggestionId={props.busySuggestionId}
          dirty={props.dirty}
          saving={props.saving}
          ready={props.ready}
          onLocateElements={props.onLocateElements}
          onHoverSuggestion={props.onHoverSuggestion}
          onResolveSuggestion={props.onResolveSuggestion}
        />
      )}

      <CanvasSidebarFooter saving={props.saving} dirty={props.dirty} revision={props.revision} />
    </aside>
  )
}

function CanvasThread({
  thread,
  actions,
  utcOffsetMinutes,
}: {
  readonly thread: AnnotationThread
  readonly actions: WorkItemActions | null
  readonly utcOffsetMinutes: number
}): ReactElement {
  const [reply, setReply] = useState('')
  const att = useAttachments()
  const canReply = !att.reading && (reply.trim() !== '' || att.list.length > 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = (task: () => Promise<unknown>): void => {
    setBusy(true)
    setError(null)
    task().then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  const sendReply = (): void => {
    if (!canReply || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, reply.trim(), att.list)
      att.clear()
      setReply('')
    })
  }

  return (
    <article className="cwl-canvas-thread" data-testid={`canvas-thread-${thread.threadId}`}>
      {thread.comments.map((comment) => (
        <div className="cwl-anno-comment" key={comment.commentId}>
          <p className="cwl-anno-comment-head">
            <span className="cwl-anno-author" data-author={comment.author}>{AUTHOR_LABEL[comment.author]}</span>
            <span className="cwl-anno-time">{formatClock(comment.createdAt, utcOffsetMinutes)}</span>
          </p>
          <p className="cwl-anno-body">{comment.body}</p>
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
      <div className="cwl-canvas-thread-tags">
        {thread.resolved ? <Chip className="cwl-chip" tone="ok">已解决</Chip> : null}
        {thread.anchorStatus === 'stale' ? <Chip className="cwl-chip" tone="warn">元素已改动</Chip> : null}
      </div>
      {actions === null || thread.resolved ? null : (
        <div className="cwl-anno-compose">
          <div className="cwl-att-compose" onPaste={att.onPaste}>
          <CommentInput
            label="回复批注"
            className="cwl-input"
            testId={`canvas-reply-${thread.threadId}`}
            placeholder="回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onSubmit={sendReply}
          />
          <AttachmentTray pending={att} disabled={busy} testId={`canvas-reply-${thread.threadId}`} />
          </div>
          <div className="cwl-anno-actions">
            <Button
              variant="primary"
              className="cwl-btn"
              testId={`canvas-reply-send-${thread.threadId}`}
              disabled={busy || !canReply}
              onClick={sendReply}
            >
              回复
            </Button>
            <Button
              variant="secondary"
              className="cwl-btn"
              testId={`canvas-ask-${thread.threadId}`}
              disabled={busy}
              onClick={() => run(() => actions.askTopic(thread.threadId))}
            >
              让主题修改
            </Button>
            <Button
              variant="ghost"
              className="cwl-btn"
              testId={`canvas-resolve-${thread.threadId}`}
              disabled={busy}
              onClick={() => run(() => actions.resolveThread(thread.threadId, true))}
            >
              解决
            </Button>
          </div>
        </div>
      )}
      {error === null ? null : <p className="cwl-canvas-error-text" role="alert">{error}</p>}
    </article>
  )
}

function hasReplyContent(reply: string, attachments: ReturnType<typeof useAttachments>): boolean {
  return !attachments.reading && (reply.trim() !== '' || attachments.list.length > 0)
}

function sidebarThreadAuthor(thread: AnnotationThread): WorkItemAuthor {
  return thread.comments[0]?.author ?? 'user'
}

function sidebarThreadLabel(thread: AnnotationThread): string {
  return thread.element?.label || thread.element?.elementId || ''
}

function SidebarThreadComments(props: {
  readonly comments: AnnotationThread['comments']
}): ReactElement {
  return (
    <>
      {props.comments.map((comment) => (
        <div key={comment.commentId}>
          <p className="cwl-canvas-card-body">{comment.body}</p>
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
    </>
  )
}

function SidebarThreadActions(props: {
  readonly busy: boolean
  readonly canReply: boolean
  readonly onReply: () => void
  readonly onAsk: () => void
  readonly onResolve: () => void
}): ReactElement {
  return (
    <div className="cwl-canvas-card-links">
      <button
        type="button"
        className="cwl-canvas-link-btn"
        disabled={props.busy || !props.canReply}
        onClick={props.onReply}
      >
        回复
      </button>
      <button
        type="button"
        className="cwl-canvas-link-btn"
        disabled={props.busy}
        onClick={props.onAsk}
      >
        让主题修改
      </button>
      <button
        type="button"
        className="cwl-canvas-link-btn cwl-canvas-link-muted"
        disabled={props.busy}
        onClick={props.onResolve}
      >
        解决
      </button>
    </div>
  )
}

function SidebarThreadReply(props: {
  readonly threadId: string
  readonly reply: string
  readonly attachments: ReturnType<typeof useAttachments>
  readonly busy: boolean
  readonly expanded: boolean
  readonly canReply: boolean
  readonly onFocus: () => void
  readonly onReply: (value: string) => void
  readonly onSubmit: () => void
  readonly onAsk: () => void
  readonly onResolve: () => void
}): ReactElement {
  return (
    <div className="cwl-canvas-card-reply" onClick={(event) => event.stopPropagation()}>
      <div className="cwl-att-compose" onPaste={props.attachments.onPaste}>
        <CommentInput
          label="回复批注"
          className="cwl-canvas-reply-input"
          placeholder="让主题修改，或回复…"
          value={props.reply}
          disabled={props.busy}
          onFocus={props.onFocus}
          onValue={props.onReply}
          onSubmit={props.onSubmit}
        />
        {props.expanded || props.attachments.list.length > 0 ? <AttachmentTray pending={props.attachments} disabled={props.busy} testId={`canvas-side-reply-${props.threadId}`} /> : null}
      </div>
      {props.expanded || props.reply.trim() !== '' || props.attachments.list.length > 0 ? (
        <SidebarThreadActions
          busy={props.busy}
          canReply={props.canReply}
          onReply={props.onSubmit}
          onAsk={props.onAsk}
          onResolve={props.onResolve}
        />
      ) : null}
    </div>
  )
}

function SidebarThreadCard({
  thread,
  active,
  actions,
  onSelect,
}: {
  readonly thread: AnnotationThread
  readonly active: boolean
  readonly actions: WorkItemActions | null
  readonly onSelect: () => void
}): ReactElement {
  const [reply, setReply] = useState('')
  const att = useAttachments()
  const canReply = hasReplyContent(reply, att)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const author = sidebarThreadAuthor(thread)
  const label = sidebarThreadLabel(thread)

  const run = (task: () => Promise<unknown>): void => {
    setBusy(true)
    setError(null)
    task().then(
      () => setBusy(false),
      (reason: unknown) => {
        setBusy(false)
        setError(workItemErrorText(reason))
      },
    )
  }

  const sendReply = (): void => {
    if (!canReply || actions === null) return
    run(async () => {
      await actions.reply(thread.threadId, reply.trim(), att.list)
      att.clear()
      setReply('')
      setExpanded(false)
    })
  }

  return (
    <article
      className="cwl-canvas-card"
      data-active={active ? 'true' : undefined}
      data-testid={`canvas-side-thread-${thread.threadId}`}
      onClick={onSelect}
    >
      <div className="cwl-canvas-card-head">
        <span className="cwl-canvas-av" data-author={author}>{AUTHOR_AVATAR[author]}</span>
        <span className="cwl-canvas-card-author">{AUTHOR_LABEL[author]}</span>
        {label === '' ? null : <span className="cwl-canvas-card-meta">{label}</span>}
      </div>
      <SidebarThreadComments comments={thread.comments} />
      {thread.resolved ? (
        <div className="cwl-canvas-thread-tags">
          <Chip className="cwl-chip" tone="ok">已解决</Chip>
        </div>
      ) : actions === null ? null : (
        <SidebarThreadReply
          threadId={thread.threadId}
          reply={reply}
          attachments={att}
          busy={busy}
          expanded={expanded}
          canReply={canReply}
          onFocus={() => setExpanded(true)}
          onReply={setReply}
          onSubmit={sendReply}
          onAsk={() => run(() => actions.askTopic(thread.threadId))}
          onResolve={() => run(() => actions.resolveThread(thread.threadId, true))}
        />
      )}
      {error === null ? null : <p className="cwl-canvas-error-text" role="alert">{error}</p>}
    </article>
  )
}
