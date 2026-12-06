/**
 * Mermaid 的 CodeMirror 语法高亮（T-0050）：只做源码里的常见结构，不解析语义。
 *
 * 用 `StreamLanguage` 写一个简单的行内模式：关键字、方向、箭头、节点 id、括号 / 花括号里的标签、
 * `%%` 注释。token 名用 `@lezer/highlight` 的标准 tag（keyword / operator / string / variableName /
 * number / bracket / comment），颜色由下面的 HighlightStyle 接到 `--cwk-*`。
 *
 * 为什么不用 Mermaid 的完整解析器：图表渲染由核心 `diagramSourceMap` / Pele 负责，这里只负责编辑时的着色；
 * 完整解析器会与核心的映射逻辑重复，也会把错误行变成另一种高亮来源。
 */
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import type { Extension } from '@codemirror/state'

/** 图表类型与流程关键字；顺序无关，正则按最长匹配优先。 */
const KEYWORDS = [
  'flowchart',
  'graph',
  'sequenceDiagram',
  'classDiagram',
  'stateDiagram-v2',
  'stateDiagram',
  'erDiagram',
  'journey',
  'gantt',
  'pie',
  'gitGraph',
  'mindmap',
  'timeline',
  'quadrantChart',
  'requirementDiagram',
  'C4Context',
  'subgraph',
  'end',
  'participant',
  'actor',
  'note',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'rect',
  'activate',
  'deactivate',
  'autonumber',
  'title',
] as const

const KEYWORD_RE = new RegExp(`^(?:${KEYWORDS.join('|')})\\b`, 'i')
/** flowchart / graph 的方向。 */
const DIRECTION_RE = /^(?:TB|TD|BT|RL|LR)\b/i
/** 常见箭头；长的写在前面，避免 `-->` 被 `---` 或 `->` 抢先。 */
const ARROW_RE = /^(?:<-->|-->>|->>|-->|---|-\.->|==>|===|--x|--o|\.\.>|-\.-|->|--\)|-x)/

const mermaidLanguage = StreamLanguage.define<null>({
  name: 'mermaid',
  startState: () => null,
  languageData: { commentTokens: { line: '%%' } },
  token(stream) {
    if (stream.eatSpace()) return null

    // %% 注释到行尾。
    if (stream.match('%%')) {
      stream.skipToEnd()
      return 'comment'
    }

    // 引号字符串；方括号 / 圆括号 / 花括号 / 竖线里的标签整体算一个 string。
    if (stream.match(/^"[^"\n]*"/)) return 'string'
    if (stream.match(/^\[[^\]\n]*\]/)) return 'string'
    if (stream.match(/^\([^)\n]*\)/)) return 'string'
    if (stream.match(/^\{[^}\n]*\}/)) return 'string'
    if (stream.match(/^\|[^|\n]*\|/)) return 'string'

    if (stream.match(ARROW_RE)) return 'operator'
    if (stream.match(KEYWORD_RE)) return 'keyword'
    if (stream.match(DIRECTION_RE)) return 'keyword'

    // 节点 id（含 subgraph id、participant 别名）。
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_-]*/)) return 'variableName'
    if (stream.match(/^\d+(?:\.\d+)?/)) return 'number'

    if (stream.match(/^[\[\](){}|;:]/)) return 'bracket'

    // 兜底必须前进，否则 StreamLanguage 会报「parser failed to advance」。
    stream.next()
    return null
  },
})

const mermaidHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--cwk-accent)', fontWeight: '500' },
  { tag: tags.operator, color: 'var(--cwk-warn)' },
  { tag: tags.string, color: 'var(--cwk-success)' },
  { tag: tags.variableName, color: 'var(--cwk-ink)' },
  { tag: tags.number, color: 'var(--cwk-model)' },
  { tag: tags.bracket, color: 'var(--cwk-muted)' },
  { tag: tags.comment, color: 'var(--cwk-soft)', fontStyle: 'italic' },
])

/** 图表源码的 Mermaid 语言与高亮；加到 CodeMirror 的 extensions 里。 */
export const mermaid: Extension = [mermaidLanguage, syntaxHighlighting(mermaidHighlight)]
