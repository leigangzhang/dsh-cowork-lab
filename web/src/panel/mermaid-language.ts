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
import type { StringStream } from '@codemirror/language'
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
const ARROW_RE = /^(?:<-->|-->>|->>|-->|---|-\.->|==>|===|--x|--o|\.\.>|-\.-|->|--\)|-x|--)/

interface MermaidState {
  closeBracket: string | null
}

const CLOSE_FOR: Readonly<Record<string, string>> = {
  '[': ']',
  '(': ')',
  '{': '}',
  '|': '|',
}

/** token 结果；undefined 表示这个分支没有消费输入，交给下一个分支。 */
type TokenMatch = string | null | undefined

/** 括号内的标签：闭括号本身走 bracket，其余到闭括号前都走 string。 */
function bracketLabelToken(stream: StringStream, state: MermaidState): TokenMatch {
  if (state.closeBracket === null) return undefined
  if (stream.peek() === state.closeBracket) {
    stream.next()
    state.closeBracket = null
    return 'bracket'
  }
  const close = state.closeBracket
  while (!stream.eol() && stream.peek() !== close) stream.next()
  return 'string'
}

/** %% 注释到行尾。 */
function commentToken(stream: StringStream): TokenMatch {
  if (!stream.match('%%')) return undefined
  stream.skipToEnd()
  return 'comment'
}

/** 引号字符串。 */
function quotedStringToken(stream: StringStream): TokenMatch {
  return stream.match(/^"[^"\n]*"/) ? 'string' : undefined
}

/** 方括号 / 圆括号 / 花括号 / 竖线：括号本身走 bracket，里面的标签走 string。 */
function openBracketToken(stream: StringStream, state: MermaidState): TokenMatch {
  const ch = stream.peek()
  if (ch === undefined || !(ch in CLOSE_FOR)) return undefined
  stream.next()
  state.closeBracket = CLOSE_FOR[ch] ?? null
  return 'bracket'
}

/** 箭头 / 关键字 / 方向；方向只消费不着色。 */
function controlToken(stream: StringStream): TokenMatch {
  if (stream.match(ARROW_RE)) return 'operator'
  if (stream.match(KEYWORD_RE)) return 'keyword'
  if (stream.match(DIRECTION_RE)) return null
  return undefined
}

/** 节点 id（含 subgraph id、participant 别名）、数字、剩余括号与兜底。 */
function identifierToken(stream: StringStream): string | null {
  if (stream.match(/^[A-Za-z_][A-Za-z0-9_-]*/)) return 'variableName'
  if (stream.match(/^\d+(?:\.\d+)?/)) return 'number'
  if (stream.match(/^[\](){};:]/)) return 'bracket'
  // 兜底必须前进，否则 StreamLanguage 会报「parser failed to advance」。
  stream.next()
  return null
}

const mermaidLanguage = StreamLanguage.define<MermaidState>({
  name: 'mermaid',
  startState: () => ({ closeBracket: null }),
  copyState: (state) => ({ closeBracket: state.closeBracket }),
  languageData: { commentTokens: { line: '%%' } },
  token(stream, state) {
    const bracketLabel = bracketLabelToken(stream, state)
    if (bracketLabel !== undefined) return bracketLabel

    if (stream.eatSpace()) return null

    const comment = commentToken(stream)
    if (comment !== undefined) return comment

    const quoted = quotedStringToken(stream)
    if (quoted !== undefined) return quoted

    const openBracket = openBracketToken(stream, state)
    if (openBracket !== undefined) return openBracket

    const control = controlToken(stream)
    if (control !== undefined) return control

    return identifierToken(stream)
  },
})

const mermaidHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--cwl-model)' },
  { tag: tags.operator, color: 'var(--cwk-soft)' },
  { tag: tags.string, color: 'var(--cwk-success)' },
  { tag: tags.variableName, color: 'var(--cwl-selected-ink)' },
  { tag: tags.number, color: 'var(--cwl-model)' },
  { tag: tags.bracket, color: 'var(--cwk-ink)' },
  { tag: tags.comment, color: 'var(--cwk-soft)', fontStyle: 'italic' },
])

/** 图表源码的 Mermaid 语言与高亮；加到 CodeMirror 的 extensions 里。 */
export const mermaid: Extension = [mermaidLanguage, syntaxHighlighting(mermaidHighlight)]
