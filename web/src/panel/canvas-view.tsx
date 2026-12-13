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
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react'
import type { AnnotationThread, CanvasElement, WorkItemAuthor, WorkItemView } from '../../../src/protocol/index.ts'
import { canvasElementLabel, parseCanvasScene, WorkItemError, type CanvasScene } from '../../../src/core/index.ts'
import { Button } from '../shared/ui/button.tsx'
import { AttachmentList, AttachmentTray, useAttachments } from './comment-attachments.tsx'
import { Chip } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Input } from '../shared/ui/field.tsx'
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

export function CanvasView({
  view,
  actions,
  task = null,
  utcOffsetMinutes,
  openThreads: openThreadCount,
  confirmed = false,
  confirming = false,
  confirmError = null,
  onConfirm = null,
  onBack = null,
}: CanvasViewProps): ReactElement {
  const { item } = view
  const [darkTheme, setDarkTheme] = useState(readDarkTheme)
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [sideTab, setSideTab] = useState<'annotations' | 'library'>('annotations')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const modeRef = useRef(mode)
  modeRef.current = mode
  const [sceneText, setSceneText] = useState(item.text)
  const [sceneRevision, setSceneRevision] = useState(item.revision)
  const [mountKey, setMountKey] = useState(0)
  const [module, setModule] = useState<ExcalidrawModule | null>(null)
  const moduleRef = useRef<ExcalidrawModule | null>(null)
  const [ready, setReady] = useState(false)
  const [viewport, setViewport] = useState<CanvasViewport>(DEFAULT_VIEWPORT)
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const [elements, setElements] = useState<readonly CanvasElement[]>(
    () => parseCanvasScene(item.text)?.elements ?? [],
  )
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([])
  const [activeTool, setActiveTool] = useState<CanvasTool>('selection')
  const [conflicts, setConflicts] = useState<readonly string[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [hoveredSuggestionId, setHoveredSuggestionId] = useState<string | null>(null)
  const [busySuggestionId, setBusySuggestionId] = useState<string | null>(null)
  const [pickedElementId, setPickedElementId] = useState<string | null>(null)
  const [openElementId, setOpenElementId] = useState<string | null>(null)
  const [annotationElement, setAnnotationElement] = useState<CanvasElement | null>(null)
  const [annotationBody, setAnnotationBody] = useState('')
  const annotationAtt = useAttachments()
  const [annotationBusy, setAnnotationBusy] = useState(false)
  const [annotationError, setAnnotationError] = useState<string | null>(null)
  const [wide, setWide] = useState(false)

  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const sectionRef = useRef<HTMLElement | null>(null)
  const interactedRef = useRef(false)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const savingRef = useRef(saving)
  savingRef.current = saving
  const sceneRevisionRef = useRef(sceneRevision)
  sceneRevisionRef.current = sceneRevision
  const baseRevisionRef = useRef(item.revision)
  const selfSavedRevisionRef = useRef<number | null>(null)
  const mergeReloadRef = useRef<CanvasViewport | null>(null)
  const mountViewportRef = useRef<CanvasViewport>(DEFAULT_VIEWPORT)
  const lastSignatureRef = useRef<string | null>(null)
  const pendingTextRef = useRef<string | null>(null)
  const timerRef = useRef<number | null>(null)
  const queuedRef = useRef(false)
  const viewRevisionRef = useRef(item.revision)
  viewRevisionRef.current = item.revision
  const viewTextRef = useRef(item.text)
  viewTextRef.current = item.text
  const sceneTextRef = useRef(sceneText)
  sceneTextRef.current = sceneText
  const elementsRef = useRef(elements)
  elementsRef.current = elements
  const pointerStartRef = useRef<{ readonly x: number; readonly y: number; readonly button: number } | null>(null)

  const parsed = useMemo(() => parseCanvasScene(sceneText), [sceneText])
  const thumbnail = useMemo(() => (parsed === null ? null : thumbnailModel(parsed)), [parsed])
  const elementsById = useMemo(() => {
    const map = new Map<string, CanvasElement>()
    for (const element of elements) map.set(element.id, element)
    return map
  }, [elements])
  const initialData = useMemo(
    () => (parsed === null ? null : initialDataFor(parsed, mountViewportRef.current)),
    [parsed, mountKey],
  )

  const threadGroups = useMemo(() => {
    const grouped = new Map<string, AnnotationThread[]>()
    for (const thread of view.threads) {
      const elementId = thread.element?.elementId
      if (elementId === undefined || thread.anchorStatus === 'stale') continue
      const list = grouped.get(elementId)
      if (list === undefined) grouped.set(elementId, [thread])
      else list.push(thread)
    }
    return grouped
  }, [view.threads])

  const openSuggestions = view.elementSuggestions.filter((suggestion) => suggestion.status === 'open')
  const staleSuggestions = view.elementSuggestions.filter((suggestion) => suggestion.status === 'stale')
  const activeThreads = view.threads.filter((thread) => (
    thread.element !== null
    && thread.anchorStatus !== 'stale'
    && elementsById.has(thread.element.elementId)
  ))
  const staleThreads = view.threads.filter((thread) => (
    thread.element !== null
    && (thread.anchorStatus === 'stale' || !elementsById.has(thread.element.elementId))
  ))
  const threadCount = openThreadCount ?? view.threads.filter((thread) => !thread.resolved).length
  const firstUnresolvedThreadId = activeThreads.find((thread) => !thread.resolved)?.threadId ?? null
  const pickedElement = pickedElementId === null ? null : elementsById.get(pickedElementId) ?? null
  const selectedElement = mode === 'view'
    ? pickedElement
    : selectedIds.length === 1
      ? elementsById.get(selectedIds[0] ?? '') ?? null
      : null
  const openThreads = openElementId === null ? [] : threadGroups.get(openElementId) ?? []
  const hoveredSuggestion = hoveredSuggestionId === null
    ? null
    : view.elementSuggestions.find((suggestion) => suggestion.suggestionId === hoveredSuggestionId) ?? null

  useLayoutEffect(() => {
    const section = sectionRef.current
    if (section === null) return undefined
    const measure = (): void => setWide(section.clientWidth >= SIDE_BY_SIDE_MIN_WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return undefined
    const observer = new MutationObserver(() => setDarkTheme(readDarkTheme()))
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
        moduleRef.current = loaded
        const wait = Math.max(0, THUMBNAIL_MIN_MS - (Date.now() - started))
        window.setTimeout(() => {
          if (alive) setModule(loaded)
        }, wait)
      },
      (reason: unknown) => {
        if (alive) setLoadError(reason instanceof Error ? reason.message : String(reason))
      },
    )
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
  }, [])

  useEffect(() => {
    if (pickedElementId !== null && !elementsById.has(pickedElementId)) setPickedElementId(null)
  }, [elementsById, pickedElementId])

  // 首挂载后按舞台实际尺寸把场景缩放到可见范围；之后的重挂载沿用保存的视口。
  useEffect(() => {
    if (!ready || fitAppliedRef.current) return
    const api = apiRef.current
    const stage = stageRef.current
    const scene = parseCanvasScene(sceneTextRef.current)
    if (api === null || stage === null || scene === null) return
    fitAppliedRef.current = true
    const fit = fitViewport(scene, stage.clientWidth, stage.clientHeight)
    setViewport(fit)
    api.updateScene({
      appState: {
        scrollX: fit.scrollX,
        scrollY: fit.scrollY,
        zoom: { value: fit.zoom as NormalizedZoomValue },
      },
    })
  }, [ready])

  const applyViewRevision = (revision: number, text: string, reloadViewport: CanvasViewport | null): void => {
    sceneRevisionRef.current = revision
    setSceneRevision(revision)
    baseRevisionRef.current = revision
    setSceneText(text)
    setElements(parseCanvasScene(text)?.elements ?? [])
    if (reloadViewport !== null) {
      mountViewportRef.current = reloadViewport
      // 重挂载后的第一次 onChange 不算用户编辑。
      interactedRef.current = false
      lastSignatureRef.current = null
      setMountKey((key) => key + 1)
    }
  }

  // 外部改版（接受建议、主题修改）或自己的保存落库后同步场景；本地有未保存改动时不动。
  useEffect(() => {
    if (item.revision === sceneRevisionRef.current) return
    if (item.revision === selfSavedRevisionRef.current) {
      const mergeViewport = mergeReloadRef.current
      mergeReloadRef.current = null
      if (mergeViewport !== null) {
        applyViewRevision(item.revision, item.text, mergeViewport)
      } else {
        sceneRevisionRef.current = item.revision
        setSceneRevision(item.revision)
        baseRevisionRef.current = item.revision
        setSceneText(item.text)
      }
      return
    }
    if (dirtyRef.current) return
    applyViewRevision(item.revision, item.text, viewportRef.current)
  }, [item.revision, item.text])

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
      // SSE 可能先于响应到达：这里直接补一次同步。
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

  const scheduleSave = (text: string): void => {
    pendingTextRef.current = text
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void saveNow()
    }, SAVE_DEBOUNCE_MS)
  }

  const scheduleSaveRef = useRef(scheduleSave)
  scheduleSaveRef.current = scheduleSave

  const handleSceneChange = useCallback((
    next: readonly ExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ): void => {
    const nextViewport = viewportOf(appState, stageRef.current)
    setViewport((previous) => (sameViewport(previous, nextViewport) ? previous : nextViewport))
    const selected = Object.keys(appState.selectedElementIds ?? {})
    setSelectedIds((previous) => (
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
      setActiveTool((previous) => (previous === toolType ? previous : toolType))
    }

    const signature = JSON.stringify(next)
    const changed = signature !== lastSignatureRef.current
    if (changed) {
      lastSignatureRef.current = signature
      setElements(next.map(toCanvasElement))
    }
    if (!changed) return
    if (modeRef.current !== 'edit' || !interactedRef.current) return
    const loaded = moduleRef.current
    if (loaded === null) return
    dirtyRef.current = true
    setDirty(true)
    setSaveError(null)
    scheduleSaveRef.current(loaded.serializeAsJSON(next, appState, files, 'local'))
  }, [])

  const initialSelectionAppliedRef = useRef(false)
  useEffect(() => {
    if (mode !== 'edit' || !ready || initialSelectionAppliedRef.current) return
    const api = apiRef.current
    const savedSelected = parsed?.appState['selectedElementIds']
    if (api === null || typeof savedSelected !== 'object' || savedSelected === null || Array.isArray(savedSelected)) return
    const map: Record<string, true> = {}
    for (const [key, val] of Object.entries(savedSelected)) {
      if (val === true) map[key] = true
    }
    if (Object.keys(map).length === 0) return
    initialSelectionAppliedRef.current = true
    api.updateScene({ appState: { selectedElementIds: map } })
  }, [mode, ready, parsed])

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
    const current = viewportRef.current
    const sceneX = (event.clientX - rect.left - current.offsetLeft) / current.zoom - current.scrollX
    const sceneY = (event.clientY - rect.top - current.offsetTop) / current.zoom - current.scrollY
    const hit = hitTestCanvasElement(elementsRef.current, sceneX, sceneY)
    setPickedElementId(hit?.id ?? null)
    if (hit !== null) setOpenElementId(null)
  }

  const handleScroll = useCallback((scrollX: number, scrollY: number, zoom: { readonly value: number }): void => {
    setViewport((previous) => (
      previous.scrollX === scrollX && previous.scrollY === scrollY && previous.zoom === zoom.value
        ? previous
        : { ...previous, scrollX, scrollY, zoom: zoom.value }
    ))
  }, [])

  const lastApiRef = useRef<ExcalidrawImperativeAPI | null>(null)
  const fitAppliedRef = useRef(false)
  const handleApi = useCallback((api: ExcalidrawImperativeAPI): void => {
    if (lastApiRef.current === api) return
    lastApiRef.current = api
    apiRef.current = api
    setReady(true)
    const mount = mountViewportRef.current
    api.updateScene({
      appState: {
        scrollX: mount.scrollX,
        scrollY: mount.scrollY,
        zoom: { value: mount.zoom as NormalizedZoomValue },
      },
    })
  }, [])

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

  const ExcalidrawComponent = module?.Excalidraw ?? null
  const pickedBox = selectedElement === null ? null : screenBox(selectedElement, viewport)
  const highlightBoxes = hoveredSuggestion === null
    ? []
    : hoveredSuggestion.changes.flatMap((change) => {
        const element = elementsById.get(change.elementId)
        return element === undefined ? [] : [{ elementId: change.elementId, box: screenBox(element, viewport) }]
      })

  return (
    <section
      className="cwl-canvas"
      data-testid="canvas-view"
      data-mode={mode}
      data-theme={darkTheme ? 'dark' : 'light'}
      data-ready={ready ? 'true' : 'false'}
      data-scene-hash={sceneHash(sceneText)}
      data-viewport={JSON.stringify(viewport)}
      ref={sectionRef}
      aria-label="画布查看器"
    >
      <header className="cwl-canvas-head">
        <button
          type="button"
          className="cwl-canvas-back"
          aria-label="返回工作项列表"
          disabled={onBack === null}
          title={onBack === null ? '无返回目标' : '返回工作项列表'}
          onClick={() => onBack?.()}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <h1 className="cwl-canvas-title">{item.title}</h1>
        <span className="cwl-canvas-path" data-testid="work-item-path">{item.path}</span>
        <span className="cwl-canvas-head-tools">
          <span className="cwl-canvas-mode-seg" role="tablist" aria-label="模式">
            <Button
              role="tab"
              variant="ghost"
              className="cwl-canvas-mode-btn"
              testId="canvas-mode-view"
              ariaSelected={mode === 'view'}
              onClick={() => chooseMode('view')}
            >
              查看
            </Button>
            <Button
              role="tab"
              variant="ghost"
              className="cwl-canvas-mode-btn"
              testId="canvas-mode-edit"
              ariaSelected={mode === 'edit'}
              onClick={() => chooseMode('edit')}
            >
              编辑
            </Button>
          </span>
          <Button
            variant="secondary"
            className="cwl-canvas-head-btn cwl-canvas-confirm-btn"
            testId="work-item-confirm"
            disabled={actions === null || confirmed || confirming || onConfirm === null}
            onClick={() => onConfirm?.()}
          >
            {confirmed ? '已确认' : '确认'}
          </Button>
          <span className="cwl-canvas-export-wrap">
            <Button
              variant="secondary"
              className="cwl-canvas-head-btn cwl-canvas-export-btn"
              testId="canvas-export"
              disabled={!ready || module === null || exportBusy}
              title={!ready || module === null ? '画布加载中' : '导出 PNG 或 SVG'}
              onClick={() => setExportOpen((open) => !open)}
            >
              导出 ▾
            </Button>
            {exportOpen ? (
              <div className="cwl-canvas-export-menu" role="menu" data-testid="canvas-export-menu">
                <button type="button" role="menuitem" className="cwl-canvas-export-item" onClick={() => void exportImage('png')}>
                  导出 PNG
                </button>
                <button type="button" role="menuitem" className="cwl-canvas-export-item" onClick={() => void exportImage('svg')}>
                  导出 SVG
                </button>
              </div>
            ) : null}
          </span>
        </span>
      </header>
      {confirmError === null ? null : (
        <p className="cwl-work-item-error" role="alert" data-testid="work-item-error">{confirmError}</p>
      )}

      <div className="cwl-canvas-body">
        {conflicts.length > 0 ? (
          <div className="cwl-canvas-banner" data-testid="canvas-conflicts" role="status">
            {conflicts.length} 个元素两边都改了，用了你的版本
          </div>
        ) : null}
        {saveError === null ? null : (
          <div className="cwl-canvas-banner" data-tone="danger" data-testid="canvas-save-error" role="alert">
            {saveError}
          </div>
        )}

        {parsed === null ? (
          <div className="cwl-canvas-error" data-testid="canvas-error" role="alert">
            <div className="cwl-canvas-error-title">画布无法打开</div>
            <div className="cwl-canvas-error-message">场景 JSON 不能解析成 Excalidraw 画布。</div>
            <div className="cwl-canvas-hint">损坏的文件不会被覆盖，除非你主动修改并保存。</div>
          </div>
        ) : (
          <div className="cwl-canvas-layout" data-layout={wide ? 'right' : 'bottom'}>
            <div
              className="cwl-canvas-stage"
              data-testid="canvas-stage"
              ref={stageRef}
              onPointerDownCapture={handleStagePointerDown}
              onPointerUpCapture={handleStagePointerUp}
              onKeyDownCapture={() => { interactedRef.current = true }}
            >
              {ExcalidrawComponent === null ? (
                thumbnail === null ? null : <CanvasThumbnail model={thumbnail} />
              ) : (
                <ExcalidrawComponent
                  key={mountKey}
                  initialData={initialData}
                  viewModeEnabled={mode === 'view'}
                  theme={darkTheme ? 'dark' : 'light'}
                  validateEmbeddable={false}
                  excalidrawAPI={handleApi}
                  onChange={handleSceneChange}
                  onScrollChange={handleScroll}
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
              {ready && ExcalidrawComponent !== null && mode === 'edit' ? (
                <div className="cwl-canvas-fl cwl-canvas-toolbar" role="toolbar" aria-label="绘图工具" data-testid="canvas-toolbar">
                  <button
                    type="button"
                    className="cwl-canvas-tl"
                    aria-label="选择"
                    aria-pressed={activeTool === 'selection'}
                    onClick={() => selectTool('selection')}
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
                    onClick={() => selectTool('rectangle')}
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
                    onClick={() => selectTool('diamond')}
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
                    onClick={() => selectTool('ellipse')}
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
                    onClick={() => selectTool('arrow')}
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
                    onClick={() => selectTool('freedraw')}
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
                    onClick={() => selectTool('text')}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    className="cwl-canvas-tl"
                    aria-label="图片"
                    aria-pressed={activeTool === 'image'}
                    onClick={() => selectTool('image')}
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
                    onClick={() => selectTool('eraser')}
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
              ) : null}

              {ready && ExcalidrawComponent !== null && mode === 'edit' && selectedElement !== null ? (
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
                            onClick={() => updateSelectedStyle({ strokeColor: swatch.value })}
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
                            onClick={() => updateSelectedStyle({ backgroundColor: swatch.value })}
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
                        onClick={() => updateSelectedStyle({ strokeWidth: 2 })}
                      >
                        细
                      </button>
                      <button
                        type="button"
                        className="cwl-canvas-pill"
                        aria-pressed={(numberField(selectedElement, 'strokeWidth') ?? 2) > 2}
                        onClick={() => updateSelectedStyle({ strokeWidth: 4 })}
                      >
                        中
                      </button>
                      <button
                        type="button"
                        className="cwl-canvas-pill"
                        aria-pressed={selectedElement['type'] !== 'text' && (numberField(selectedElement, 'roughness') ?? 0) >= 1}
                        onClick={() => updateSelectedStyle({ roughness: 1 })}
                      >
                        手绘
                      </button>
                      <button
                        type="button"
                        className="cwl-canvas-pill"
                        aria-pressed={selectedElement['type'] !== 'text' && (numberField(selectedElement, 'roughness') ?? 0) === 0}
                        onClick={() => updateSelectedStyle({ roughness: 0 })}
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
                        onClick={() => updateSelectedStyle({ fontFamily: 1 })}
                      >
                        手写
                      </button>
                      <button
                        type="button"
                        className="cwl-canvas-pill"
                        aria-pressed={(selectedElement['fontFamily'] ?? 2) === 2}
                        onClick={() => updateSelectedStyle({ fontFamily: 2 })}
                      >
                        常规
                      </button>
                      <button
                        type="button"
                        className="cwl-canvas-pill"
                        aria-pressed={selectedElement['fontFamily'] === 3}
                        onClick={() => updateSelectedStyle({ fontFamily: 3 })}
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
                      onClick={() => {
                        setAnnotationElement(selectedElement)
                        setAnnotationBody('')
                        setAnnotationError(null)
                        setOpenElementId(null)
                      }}
                    >
                      批注
                    </button>
                  </div>
                </div>
              ) : null}

              {ready && ExcalidrawComponent !== null ? (
                <div className="cwl-canvas-fl cwl-canvas-zoombar" data-testid="canvas-zoombar" aria-label="缩放与撤销">
                  <button
                    type="button"
                    className="cwl-canvas-tl"
                    aria-label="缩小"
                    onClick={() => adjustZoom(viewport.zoom - 0.1)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="cwl-canvas-zoom-val"
                    aria-label="重置缩放"
                    onClick={() => adjustZoom(1)}
                  >
                    {Math.round(viewport.zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    className="cwl-canvas-tl"
                    aria-label="放大"
                    onClick={() => adjustZoom(viewport.zoom + 0.1)}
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
                    onClick={() => runHistory('undo')}
                  >
                    ↶
                  </button>
                  <button
                    type="button"
                    className="cwl-canvas-tl"
                    aria-label="重做"
                    disabled={mode !== 'edit'}
                    title={mode !== 'edit' ? '进入编辑模式后可重做' : '重做'}
                    onClick={() => runHistory('redo')}
                  >
                    ↷
                  </button>
                </div>
              ) : null}

              {ready && ExcalidrawComponent !== null ? (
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
              ) : null}
              {ready && ExcalidrawComponent !== null ? (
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
                          onClick={() => setOpenElementId(openElementId === elementId ? null : elementId)}
                        >
                          {threads.length}
                        </Button>
                      </span>
                    )
                  })}
                </div>
              ) : null}

              {mode === 'view' && selectedElement !== null ? (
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
                    onClick={() => {
                      setAnnotationElement(selectedElement)
                      setAnnotationBody('')
                      setAnnotationError(null)
                      setOpenElementId(null)
                    }}
                  >
                    批注
                  </Button>
                </div>
              ) : null}

              {annotationElement === null ? null : (
                <div className="cwl-canvas-compose" data-testid="canvas-compose">
                  <p className="cwl-canvas-compose-title">
                    在元素 {annotationElement.id}
                    {canvasElementLabel(annotationElement) === '' ? '' : `「${canvasElementLabel(annotationElement)}」`}
                    上写批注
                  </p>
                  <div className="cwl-att-compose" onPaste={annotationAtt.onPaste}>
                  <Input
                    label="批注内容"
                    className="cwl-input"
                    testId="canvas-annotation-input"
                    placeholder="写下批注…"
                    value={annotationBody}
                    disabled={annotationBusy}
                    onValue={setAnnotationBody}
                    onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                      if (event.key === 'Enter' && !event.nativeEvent.isComposing) submitAnnotation()
                    }}
                  />
                  <AttachmentTray pending={annotationAtt} disabled={annotationBusy} testId="canvas-annotation" />
                  </div>
                  <div className="cwl-canvas-compose-actions">
                    <Button
                      variant="primary"
                      className="cwl-btn"
                      testId="canvas-annotation-save"
                      disabled={annotationBusy || annotationAtt.reading || (annotationBody.trim() === '' && annotationAtt.list.length === 0)}
                      onClick={submitAnnotation}
                    >
                      提交批注
                    </Button>
                    <Button
                      variant="ghost"
                      className="cwl-btn"
                      testId="canvas-annotation-cancel"
                      disabled={annotationBusy}
                      onClick={() => {
                        setAnnotationElement(null)
                        setAnnotationBody('')
                        setAnnotationError(null)
                      }}
                    >
                      取消
                    </Button>
                  </div>
                  {annotationError === null ? null : (
                    <p className="cwl-canvas-error-text" role="alert">{annotationError}</p>
                  )}
                </div>
              )}

              {openElementId === null ? null : (
                <div className="cwl-canvas-threads" data-testid="canvas-threads">
                  <header className="cwl-canvas-threads-h">
                    <span className="cwl-canvas-threads-title">元素 {openElementId} 的批注</span>
                    <Button
                      variant="ghost"
                      className="cwl-btn cwl-canvas-threads-close"
                      testId="canvas-threads-close"
                      onClick={() => setOpenElementId(null)}
                    >
                      关闭
                    </Button>
                  </header>
                  {openThreads.map((thread) => (
                    <CanvasThread
                      key={thread.threadId}
                      thread={thread}
                      actions={actions}
                      utcOffsetMinutes={utcOffsetMinutes}
                    />
                  ))}
                </div>
              )}

              {loadError === null ? null : (
                <div className="cwl-canvas-error" data-testid="canvas-load-error" role="alert">
                  <div className="cwl-canvas-error-title">画布组件加载失败</div>
                  <div className="cwl-canvas-error-message">{loadError}</div>
                </div>
              )}
            </div>

            <aside className="cwl-canvas-side" data-testid="canvas-suggestions" aria-label="侧栏">
              <div className="cwl-canvas-side-tabs" role="tablist" aria-label="侧栏">
                <Button
                  role="tab"
                  variant="ghost"
                  className="cwl-canvas-side-tab"
                  testId="work-item-thread-count"
                  ariaSelected={sideTab === 'annotations'}
                  onClick={() => setSideTab('annotations')}
                >
                  批注 {threadCount}
                </Button>
                <Button
                  role="tab"
                  variant="ghost"
                  className="cwl-canvas-side-tab"
                  testId="canvas-side-library"
                  ariaSelected={sideTab === 'library'}
                  onClick={() => setSideTab('library')}
                >
                  素材库
                </Button>
              </div>

              {sideTab === 'library' ? (
                <div className="cwl-canvas-side-list">
                  <div className="cwl-canvas-card">
                    <p className="cwl-canvas-card-body">使用 Excalidraw 内置素材库管理可复用图形。</p>
                    <div className="cwl-canvas-card-links">
                      <button
                        type="button"
                        className="cwl-canvas-link-btn"
                        disabled={!ready}
                        title={ready ? '打开 Excalidraw 素材库' : '画布加载中'}
                        onClick={() => { void apiRef.current?.toggleSidebar({ name: 'library' }) }}
                      >
                        打开画布素材库
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cwl-canvas-side-list">
                  {activeThreads.length === 0 && openSuggestions.length === 0 && staleSuggestions.length === 0 && staleThreads.length === 0 ? (
                    <EmptyState className="cwl-empty" testId="canvas-suggestions-empty" role="status">
                      没有待处理的批注或建议。
                    </EmptyState>
                  ) : null}

                  {activeThreads.map((thread) => {
                    const isActive = openElementId !== null
                      ? thread.element?.elementId === openElementId
                      : thread.threadId === firstUnresolvedThreadId
                    return (
                      <SidebarThreadCard
                        key={thread.threadId}
                        thread={thread}
                        active={isActive}
                        actions={actions}
                        onSelect={() => {
                          const elId = thread.element?.elementId
                          if (elId !== undefined) locateElements([elId])
                        }}
                      />
                    )
                  })}

                  {[...openSuggestions, ...staleSuggestions].map((suggestion) => {
                    const stale = suggestion.status === 'stale'
                    const changeIds = suggestion.changes.map((change) => change.elementId)
                    return (
                      <article
                        key={suggestion.suggestionId}
                        className="cwl-canvas-card"
                        data-testid={`canvas-suggestion-${suggestion.suggestionId}`}
                        data-hover={hoveredSuggestionId === suggestion.suggestionId ? 'true' : undefined}
                        onMouseEnter={() => setHoveredSuggestionId(suggestion.suggestionId)}
                        onMouseLeave={() => setHoveredSuggestionId(null)}
                      >
                        <div className="cwl-canvas-card-head">
                          <span className="cwl-canvas-av" data-author={suggestion.author}>
                            {AUTHOR_AVATAR[suggestion.author]}
                          </span>
                          <span className="cwl-canvas-card-author">
                            {task?.title ?? `${AUTHOR_LABEL[suggestion.author]}的建议`}
                          </span>
                          <span className="cwl-canvas-card-meta">
                            {formatClock(suggestion.createdAt, utcOffsetMinutes)} · 改 {suggestion.changes.length} 处
                          </span>
                        </div>
                        {suggestion.rationale === '' ? null : (
                          <p className="cwl-canvas-card-body">{suggestion.rationale}</p>
                        )}
                        {stale ? (
                          <Chip className="cwl-chip cwl-canvas-sugg-stale" tone="warn" testId={`canvas-suggestion-stale-${suggestion.suggestionId}`}>
                            已失效
                          </Chip>
                        ) : (
                          <div className="cwl-canvas-card-links">
                            <button
                              type="button"
                              className="cwl-canvas-link-btn"
                              disabled={!ready || changeIds.length === 0}
                              onClick={() => locateElements(changeIds)}
                            >
                              定位
                            </button>
                            <button
                              type="button"
                              className="cwl-canvas-link-btn"
                              data-testid={`canvas-accept-${suggestion.suggestionId}`}
                              disabled={actions === null || busySuggestionId !== null || dirty || saving}
                              onClick={() => resolveElementSuggestion(suggestion.suggestionId, true)}
                            >
                              接受
                            </button>
                            <button
                              type="button"
                              className="cwl-canvas-link-btn cwl-canvas-link-muted"
                              data-testid={`canvas-reject-${suggestion.suggestionId}`}
                              disabled={actions === null || busySuggestionId !== null || dirty || saving}
                              onClick={() => resolveElementSuggestion(suggestion.suggestionId, false)}
                            >
                              拒绝
                            </button>
                          </div>
                        )}
                      </article>
                    )
                  })}

                  {staleThreads.length === 0 ? null : (
                    <section className="cwl-canvas-stale-group" data-testid="canvas-stale-threads">
                      <h3 className="cwl-canvas-suggestions-h">元素已删除</h3>
                      {staleThreads.map((thread) => (
                        <CanvasThread
                          key={thread.threadId}
                          thread={thread}
                          actions={actions}
                          utcOffsetMinutes={utcOffsetMinutes}
                        />
                      ))}
                    </section>
                  )}
                </div>
              )}

              <footer className="cwl-canvas-side-foot">
                <span>
                  {saving ? '保存中…' : dirty ? '未保存' : '已保存'} · <span data-testid="work-item-revision">r{item.revision}</span> · 实时
                </span>
                <span>导出的 PNG / SVG 进 Artifact 工作室</span>
              </footer>
            </aside>
          </div>
        )}
      </div>
    </section>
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
          <Input
            label="回复批注"
            className="cwl-input"
            testId={`canvas-reply-${thread.threadId}`}
            placeholder="回复…"
            value={reply}
            disabled={busy}
            onValue={setReply}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendReply()
            }}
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
  const canReply = !att.reading && (reply.trim() !== '' || att.list.length > 0)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const first = thread.comments[0]
  const author = first?.author ?? 'user'
  const label = thread.element?.label || thread.element?.elementId || ''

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
      {thread.comments.map((comment) => (
        <div key={comment.commentId}>
          <p className="cwl-canvas-card-body">{comment.body}</p>
          <AttachmentList items={comment.attachments} />
        </div>
      ))}
      {thread.resolved ? (
        <div className="cwl-canvas-thread-tags">
          <Chip className="cwl-chip" tone="ok">已解决</Chip>
        </div>
      ) : actions === null ? null : (
        <div className="cwl-canvas-card-reply" onClick={(event) => event.stopPropagation()}>
          <div className="cwl-att-compose" onPaste={att.onPaste}>
          <input
            type="text"
            className="cwl-canvas-reply-input"
            aria-label="回复批注"
            placeholder="让主题修改，或回复…"
            value={reply}
            disabled={busy}
            onFocus={() => setExpanded(true)}
            onChange={(event) => setReply(event.target.value)}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) sendReply()
            }}
          />
          {expanded || att.list.length > 0 ? <AttachmentTray pending={att} disabled={busy} testId={`canvas-side-reply-${thread.threadId}`} /> : null}
          </div>
          {expanded || reply.trim() !== '' || att.list.length > 0 ? (
            <div className="cwl-canvas-card-links">
              <button
                type="button"
                className="cwl-canvas-link-btn"
                disabled={busy || !canReply}
                onClick={sendReply}
              >
                回复
              </button>
              <button
                type="button"
                className="cwl-canvas-link-btn"
                disabled={busy}
                onClick={() => run(() => actions.askTopic(thread.threadId))}
              >
                让主题修改
              </button>
              <button
                type="button"
                className="cwl-canvas-link-btn cwl-canvas-link-muted"
                disabled={busy}
                onClick={() => run(() => actions.resolveThread(thread.threadId, true))}
              >
                解决
              </button>
            </div>
          ) : null}
        </div>
      )}
      {error === null ? null : <p className="cwl-canvas-error-text" role="alert">{error}</p>}
    </article>
  )
}
