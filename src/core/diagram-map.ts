/**
 * 图表源码映射（P6）：Mermaid 源码行 ↔ Pele SVG 元素 id 的双向定位。纯函数，不依赖 Pele。
 * 规则以 tests/rules/diagram-map.test.ts（模块 diagram-map）为准。
 *
 * 探针（2026-12-06，pele 1.13.0，dsh-cowork 同版本）：Pele 的 SVG 不带行号，只带 data-id：
 * - 流程图节点 `<g class="pele-node …" data-id="<节点 id>">`，分组 `pele-cluster` data-id = subgraph id；
 * - 连线 `pele-edge` data-id = `L_<起点>_<终点>_<序号>`；同一对节点的序号不连续（实测 0、2、3），不能当「第几条」；
 * - 时序图参与者 data-id = 参与者 id（不是别名）；消息 data-id = `i<语句序号>`（注释、loop 也占号），不映射。
 * 所以行号映射由本模块从源码算；连线按「起点 → 终点」整对映射。
 *
 * 记号：ID = 一个或多个 Unicode 字母、数字或下划线（正则 /[\p{L}\p{N}_]+/u）。行号从 1 开始。
 *
 * 一、diagramSourceMap(source) → DiagramSourceMap
 *  1. 按 '\n' 切行，每行去掉行尾 '\r'。去首尾空白后为空、或以 '%%' 开头的行跳过。
 *     第一条不跳过的行是头：以 'flowchart' 或 'graph' 开头（后接空白、';' 或行尾）→ type 'flowchart'；
 *     是 'sequenceDiagram' → 'sequence'；其他（或全是空行）→ { type: 'unsupported', elements: [] }。
 *  2. flowchart：头行里第一个 ';' 之后的部分和后面各行都是语句来源。每行按 ';' 切成语句（不在 [] () {} 或双引号里的 ';'），
 *     去首尾空白，空的跳过。语句按下列规则处理，不认识或解析不完的整条语句跳过（不产生、也不更新任何元素）：
 *     a. 以 classDef / class / style / linkStyle / click / direction / accTitle / accDescr 开头且其后是空白、':' 或行尾 → 跳过。
 *     b. 'end' → 关闭最近一个未关闭的 subgraph，把本行记为它的结束行；没有未关闭的就忽略。
 *     c. 'subgraph <ID>'、'subgraph <ID>[<标签>]'、'subgraph <ID> [<标签>]' → 分组（cluster）；标签规则同节点；
 *        subgraph 后面不是这三种形式（例如带空格的标题）→ 跳过，但仍压栈（让后面的 'end' 配对）。
 *     d. 其他是一条链：节点组 (连线 节点组)+，或者单独一个节点组。
 *        - 节点引用 = ID，后面紧跟（中间不能有空白）可选的形状：按顺序试下列定界符，第一组左右都对上的生效：
 *          '(((' ')))'、'((' '))'、'([' '])'、'[[' ']]'、'[(' ')]'、'{{' '}}'、'[/' '/]'、'[\' '\]'、'[/' '\]'、'[\' '/]'、
 *          '[' ']'、'(' ')'、'{' '}'、'>' ']'。标签 = 定界符之间的文字去首尾空白；整段被一对双引号包住时去掉引号、再去首尾空白。
 *          形状后可再跟 ':::<类名>'，忽略。
 *        - 节点组 = 节点引用用 '&' 连起来（'&' 两侧可有空白）。
 *        - 连线（两侧可有空白）是下列之一，先试带文字的形式、再试箭头：
 *          · 箭头 /<?(?:-{2,}>?|={2,}>?|-\.+->?)/（'-->'、'---'、'-.->'、'-.-'、'==>'、'==='、'<-->' 和更长的变体），
 *            后面可跟 '|<文字>|' 作为连线文字（去首尾空白）；
 *          · 带文字的 '-- <文字> -->'、'== <文字> ==>'、'-. <文字> .->'（文字两侧至少一个空白，文字去首尾空白）。
 *          'x'、'o' 结尾的箭头（'--x'、'--o'）不支持，按解析不完处理。
 *        - 一条连线连接左右两个节点组的每一对（左 × 右），每一对是一条从左到右的边。
 *  3. 元素（DiagramElement）：
 *     - node：每个出现过的节点 id 一个。lines = 出现过它的全部行（升序、去重）。defineLine = 第一次带形状出现的行，
 *       从没带形状就取第一次出现的行。label = defineLine 上那次带形状的标签，没有就等于 id。
 *     - cluster：每个 subgraph id 一个。defineLine = subgraph 那行；lines = subgraph 行、配对的 end 行、
 *       以及这个 id 在链里当节点出现的行（升序、去重）。label = subgraph 的标签，没有就等于 id。
 *       同一个 id 既是 subgraph 又在链里当节点 → 只出一个 cluster 元素，不另出 node。
 *     - edge：每个有序的（起点, 终点）一对一个，elementId = `L_<起点>_<终点>`（与 Pele 去掉末尾 `_<序号>` 后相同）。
 *       defineLine = 第一次出现的行；lines = 这一对出现过的全部行；label = 第一条带文字的连线的文字，没有为空串。
 *     - elements 顺序：按第一次被遇到的先后（逐行、行内从左到右；一条链里先左节点组、再右节点组、再这条边）。
 *       cluster 的位置是 subgraph 语句或它第一次当节点出现时，取更早者。
 *  4. sequence：每行一条语句（不切 ';'），去首尾空白：
 *     - 'participant <ID>'、'actor <ID>'，可接 ' as <别名>'，可带前缀 'create ' → participant；label = 别名（去首尾空白），没有为 id。
 *     - 消息 '<ID><箭头>[+|-]<ID>:<文字>'，箭头之一：'<<-->>'、'<<->>'、'-->>'、'->>'、'-->'、'->'、'--x'、'-x'、'--)'、'-)'
 *       （箭头两侧可有空白）。两端参与者各把本行加进 lines；没声明过的参与者在第一次出现时隐式创建（label = id）。
 *     - 其他语句（Note、loop、alt、else、end、activate、autonumber……）跳过。
 *     participant：defineLine = 声明行（隐式创建的取第一次出现的行；后面再声明不改 defineLine 和顺序，但会把别名设为 label、
 *     把声明行加进 lines）；lines 升序去重。顺序按第一次遇到。
 *
 * 二、elementsAtLine(map, line) → string[]：lines 包含该行的元素 id，按 map.elements 的顺序。
 *
 * 三、resolveDiagramElement(map, svgId) → DiagramElement | null：先找 elementId 完全相等的元素；
 *    没有且 svgId 匹配 /^(L_.+)_\d+$/ → 找 elementId 等于捕获组的 edge 元素；都没有为 null。
 *
 * 四、elementDefinitionRange(source, map, elementId) → { start, end } | null：元素 defineLine 那一行去掉首尾空白后的
 *    范围（UTF-16 下标，end 不含；行尾 '\r' 不算）。元素不存在为 null。工作项用它给图上点出的批注生成文字锚点。
 */
import { NotImplementedError } from './errors.ts'

export const DIAGRAM_TYPES = ['flowchart', 'sequence', 'unsupported'] as const
export type DiagramType = (typeof DIAGRAM_TYPES)[number]

export const DIAGRAM_ELEMENT_KINDS = ['node', 'cluster', 'edge', 'participant'] as const
export type DiagramElementKind = (typeof DIAGRAM_ELEMENT_KINDS)[number]

export interface DiagramElement {
  readonly elementId: string
  readonly kind: DiagramElementKind
  readonly label: string
  readonly defineLine: number
  /** 升序、去重；包含 defineLine。 */
  readonly lines: readonly number[]
}

export interface DiagramSourceMap {
  readonly type: DiagramType
  readonly elements: readonly DiagramElement[]
}

export function diagramSourceMap(_source: string): DiagramSourceMap {
  throw new NotImplementedError('diagramSourceMap（P6）')
}

export function elementsAtLine(_map: DiagramSourceMap, _line: number): string[] {
  throw new NotImplementedError('elementsAtLine（P6）')
}

export function resolveDiagramElement(_map: DiagramSourceMap, _svgId: string): DiagramElement | null {
  throw new NotImplementedError('resolveDiagramElement（P6）')
}

export function elementDefinitionRange(
  _source: string,
  _map: DiagramSourceMap,
  _elementId: string,
): { readonly start: number; readonly end: number } | null {
  throw new NotImplementedError('elementDefinitionRange（P6）')
}
