/**
 * 画布场景（P6）：Excalidraw 场景 JSON 的解析、规范化输出、按元素应用修改、按元素三方合并。纯函数。
 * 规则以 tests/rules/canvas-scene.test.ts（模块 canvas-scene）为准。
 *
 * 「整文件锁」取消后，模型的修改是一组 ElementChange（按元素的建议），用户保存时按元素三方合并：
 * 只有同一个元素两边都改了（且改得不一样）才算冲突。
 *
 * 一、parseCanvasScene(text) → CanvasScene | null
 *  - JSON.parse 失败、顶层不是对象、type !== 'excalidraw'、elements 不是数组 → null。
 *  - 每个元素必须是对象（不是数组），id 是非空字符串，version 是 ≥ 1 的整数；否则 null。id 重复 → null。
 *  - isDeleted === true 的元素丢掉（Excalidraw 的软删除；规范化后删除 = 不在数组里），其余按原顺序、原样保留。
 *  - appState、files：缺省为 {}；存在但不是对象（或是数组）→ null。顶层其他字段丢掉。
 *
 * 二、serializeCanvasScene(scene) → string：
 *    JSON.stringify({ type: 'excalidraw', version: 2, source: 'dsh-cowork', elements, appState, files }, null, 2) + '\n'。
 *    工作项 canvas 的 text 一律是这个输出，所以「文本相同」= 场景相同。
 *
 * 三、canvasElementLabel(element) → string：element.text 是字符串时为它，否则空串。
 *
 * 四、checkElementChanges(scene, changes) → { ok: true } | { ok: false, error, elementId }：
 *    按 changes 顺序逐条检查，第一条不过的返回：
 *    1. elementId 在前面的修改里出现过 → duplicate_element；
 *    2. element 非 null 且 element.id !== elementId，或 element 与 baseVersion 都为 null → invalid_element；
 *    3. baseVersion 为 null（新增）：场景里已有这个 id → stale_element；
 *       baseVersion 非 null：场景里没有这个 id，或它的 version !== baseVersion → stale_element。
 *
 * 五、applyElementChanges(scene, changes) → { ok: true, scene } | { ok: false, error, elementId }：
 *    先 checkElementChanges，不过原样返回它的结果。然后按 changes 顺序：
 *    - 删除（element 为 null）：从数组里去掉；
 *    - 修改（baseVersion 非 null）：在原位置换成 { ...element, id: elementId, version: 当前 version + 1 }；
 *    - 新增（baseVersion 为 null）：追加到末尾，{ ...element, id: elementId, version: 1 }。
 *    appState、files 不变。不修改输入。
 *
 * 六、mergeCanvasScenes(base, ours, theirs) → { scene, conflicts }：ours = 用户这次保存，theirs = 当前版本，base = 用户开始编辑时的版本。
 *    「一边改过元素 X」= 这一边和 base 相比：X 一边有一边没有，或两边都有但 version 不同。
 *    对 base、ours、theirs 里出现过的每个 id：
 *    - ours 没改 → 取 theirs（theirs 没有就没有）；
 *    - ours 改了、theirs 没改 → 取 ours（ours 没有就没有）；
 *    - 两边都改了：两边都没有，或两边都有且结构相等（对象键顺序无关）→ 取 ours，不算冲突；
 *      否则冲突，取 ours：两边都有时 version 改为 max(ours.version, theirs.version) + 1，其余情况取 ours 原样（ours 没有就没有）。
 *    结果顺序：先按 theirs 的顺序列出结果里有的元素，再按 ours 的顺序列出其余结果里有的元素。
 *    conflicts：冲突元素 id，按字符串升序。appState 取 ours；files = { ...theirs.files, ...ours.files }。
 */
import type { CanvasElement, ElementChange, JsonValue } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export interface CanvasScene {
  readonly elements: readonly CanvasElement[]
  readonly appState: { readonly [key: string]: JsonValue }
  readonly files: { readonly [key: string]: JsonValue }
}

export const ELEMENT_CHANGE_ERRORS = ['duplicate_element', 'invalid_element', 'stale_element'] as const
export type ElementChangeError = (typeof ELEMENT_CHANGE_ERRORS)[number]

export type ElementChangeCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: ElementChangeError; readonly elementId: string }

export type ElementChangeApply =
  | { readonly ok: true; readonly scene: CanvasScene }
  | { readonly ok: false; readonly error: ElementChangeError; readonly elementId: string }

export interface CanvasMerge {
  readonly scene: CanvasScene
  readonly conflicts: readonly string[]
}

export function parseCanvasScene(_text: string): CanvasScene | null {
  throw new NotImplementedError('parseCanvasScene（P6）')
}

export function serializeCanvasScene(_scene: CanvasScene): string {
  throw new NotImplementedError('serializeCanvasScene（P6）')
}

export function canvasElementLabel(_element: CanvasElement): string {
  throw new NotImplementedError('canvasElementLabel（P6）')
}

export function checkElementChanges(_scene: CanvasScene, _changes: readonly ElementChange[]): ElementChangeCheck {
  throw new NotImplementedError('checkElementChanges（P6）')
}

export function applyElementChanges(_scene: CanvasScene, _changes: readonly ElementChange[]): ElementChangeApply {
  throw new NotImplementedError('applyElementChanges（P6）')
}

export function mergeCanvasScenes(_base: CanvasScene, _ours: CanvasScene, _theirs: CanvasScene): CanvasMerge {
  throw new NotImplementedError('mergeCanvasScenes（P6）')
}
