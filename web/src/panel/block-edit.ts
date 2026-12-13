/**
 * 块内编辑的纯函数（T-0031）：取块源码、替换块、工具条格式。
 *
 * 行的位置都是 1 起、闭区间；编辑器选区与返回的 selection 都是源码字符串里的 UTF-16 偏移（左闭右开）。
 * 原文约定只有 `\n`（不处理 CRLF）。
 *
 * - blockSource：取 lineStart..lineEnd 的原文，不含最后一行之后的换行。
 * - replaceBlock：把这几行换成 source 后拼回原文；其它行与全文末尾换行保持不变。
 * - applyFormat：行内格式（bold / italic / code / link）包裹或去掉包裹；行级格式
 *   （heading / bullet / ordered / quote）作用于选区覆盖的整行，若所选行都已有该格式则去掉。
 *   空选区的行内格式插入一对标记，光标放中间；link 始终插入 `[选区](url)` 并选中 `url`。
 *   image / codeblock / table / divider 是插入；setHeading 设段落样式；formatStateAt 读当前格式。
 */
export const INLINE_FORMATS = ['bold', 'italic', 'strike', 'code', 'link'] as const
export type InlineFormat = (typeof INLINE_FORMATS)[number]

export const BLOCK_FORMATS = ['heading', 'bullet', 'ordered', 'task', 'quote'] as const
export type BlockFormat = (typeof BLOCK_FORMATS)[number]

/** 插入一段新结构（不切换、不去除）。 */
export const INSERT_FORMATS = ['image', 'codeblock', 'table', 'divider'] as const
export type InsertFormat = (typeof INSERT_FORMATS)[number]

export type MarkdownFormat = InlineFormat | BlockFormat | InsertFormat
export const MARKDOWN_FORMATS = [...INLINE_FORMATS, ...BLOCK_FORMATS, ...INSERT_FORMATS] as const

export interface EditorSelection {
  readonly from: number
  readonly to: number
}

export interface FormatResult {
  readonly source: string
  readonly selection: EditorSelection
}

const INLINE_MARKERS: Readonly<Record<Exclude<InlineFormat, 'link'>, string>> = {
  bold: '**',
  italic: '*',
  strike: '~~',
  code: '`',
}

const BLOCK_PREFIX: Readonly<Record<BlockFormat, string>> = {
  heading: '## ',
  bullet: '- ',
  ordered: '1. ',
  task: '- [ ] ',
  quote: '> ',
}

const BLOCK_PATTERNS: Readonly<Record<BlockFormat, RegExp>> = {
  heading: /^\s*#{1,6}\s+/,
  bullet: /^\s*[-*+]\s+(?!\[[ xX]\]\s)/,
  ordered: /^\s*\d{1,9}[.)]\s+/,
  task: /^\s*[-*+]\s+\[[ xX]\]\s+/,
  quote: /^\s*>\s?/,
}

/** 全文的内容行数；末尾换行不额外算一行。 */
function contentLineCount(text: string): number {
  if (text === '') return 0
  let newlines = 0
  for (const char of text) if (char === '\n') newlines++
  return text.endsWith('\n') ? newlines : newlines + 1
}

function assertLineRange(text: string, lineStart: number, lineEnd: number): void {
  const total = contentLineCount(text)
  if (
    !Number.isInteger(lineStart)
    || !Number.isInteger(lineEnd)
    || lineStart < 1
    || lineEnd < lineStart
    || lineEnd > total
  ) {
    throw new RangeError(`行范围非法：${lineStart}..${lineEnd}（全文 ${total} 行）`)
  }
}

/** 第 lineStart..lineEnd 行的原文，不含最后一行之后的换行。 */
export function blockSource(text: string, lineStart: number, lineEnd: number): string {
  assertLineRange(text, lineStart, lineEnd)
  return text.split('\n').slice(lineStart - 1, lineEnd).join('\n')
}

/** 把第 lineStart..lineEnd 行替换成 source；其余字节与全文末尾换行不变。 */
export function replaceBlock(text: string, lineStart: number, lineEnd: number, source: string): string {
  assertLineRange(text, lineStart, lineEnd)
  const lines = text.split('\n')
  return [
    ...lines.slice(0, lineStart - 1),
    ...source.split('\n'),
    ...lines.slice(lineEnd),
  ].join('\n')
}

function assertSelection(source: string, selection: EditorSelection): void {
  const { from, to } = selection
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to > source.length) {
    throw new RangeError(`选区非法：${from}..${to}（原文 ${source.length} 码元）`)
  }
}

/** 偏移所在的 0 基行号（偏移指向换行符时仍算前一行）。 */
function lineIndexAt(source: string, offset: number): number {
  let line = 0
  for (let index = 0; index < offset; index++) {
    if (source[index] === '\n') line++
  }
  return line
}

/** 换行后的行起始偏移（按行数组算，避免多次切分原文）。 */
function lineStarts(lines: readonly string[]): number[] {
  const starts: number[] = []
  let offset = 0
  for (const line of lines) {
    starts.push(offset)
    offset += line.length + 1
  }
  return starts
}

function addPrefix(line: string, prefix: string): string {
  const indent = /^\s*/.exec(line)?.[0] ?? ''
  return indent + prefix + line.slice(indent.length)
}

/** 去掉行首已有的块级标记（可叠多层，如 `> - x`）。 */
function stripBlockPrefix(line: string): string {
  let current = line
  for (;;) {
    const next = current
      .replace(/^(\s*)#{1,6}\s+/, '$1')
      .replace(/^(\s*)[-*+]\s+\[[ xX]\]\s+/, '$1')
      .replace(/^(\s*)[-*+]\s+/, '$1')
      .replace(/^(\s*)\d{1,9}[.)]\s+/, '$1')
      .replace(/^(\s*)>\s?/, '$1')
    if (next === current) return current
    current = next
  }
}

function removeBlockPrefix(line: string, format: BlockFormat): string {
  return line.replace(BLOCK_PATTERNS[format], (match) => /^\s*/.exec(match)?.[0] ?? '')
}

function applyInline(source: string, selection: EditorSelection, format: Exclude<InlineFormat, 'link'>): FormatResult {
  const { from, to } = selection
  const marker = INLINE_MARKERS[format]
  const selected = source.slice(from, to)
  // 星号要按连续个数看：`**粗**` 不算斜体（偶数个），`***粗斜***` 才算。
  const stars = (text: string): number => /^\**/.exec(text)?.[0].length ?? 0
  const italicRun = (count: number): boolean => format !== 'italic' || count % 2 === 1
  const innerRun = stars(selected)
  const outerRun = stars([...source.slice(0, from)].reverse().join(''))
  // 选区本身带着标记：去掉内侧一对。
  if (selected.length >= marker.length * 2 && selected.startsWith(marker) && selected.endsWith(marker) && italicRun(innerRun)) {
    return {
      source: source.slice(0, from) + selected.slice(marker.length, selected.length - marker.length) + source.slice(to),
      selection: { from, to: to - marker.length * 2 },
    }
  }
  // 选区是内侧文字、外侧已有标记：去掉外侧一对。
  if (source.slice(from - marker.length, from) === marker && source.slice(to, to + marker.length) === marker && italicRun(outerRun)) {
    return {
      source: source.slice(0, from - marker.length) + selected + source.slice(to + marker.length),
      selection: { from: from - marker.length, to: to - marker.length },
    }
  }
  return {
    source: source.slice(0, from) + marker + selected + marker + source.slice(to),
    selection: { from: from + marker.length, to: to + marker.length },
  }
}

function applyLink(source: string, selection: EditorSelection): FormatResult {
  const { from, to } = selection
  const label = source.slice(from, to)
  const urlFrom = from + 1 + label.length + 2
  return {
    source: source.slice(0, from) + `[${label}](url)` + source.slice(to),
    selection: { from: urlFrom, to: urlFrom + 'url'.length },
  }
}

function applyBlock(source: string, selection: EditorSelection, format: BlockFormat): FormatResult {
  const { from, to } = selection
  const lines = source.split('\n')
  const fromLine = lineIndexAt(source, from)
  const toLine = lineIndexAt(source, to > from ? to - 1 : from)
  const starts = lineStarts(lines)
  const fromColumn = from - starts[fromLine]
  const toColumn = to - starts[toLine]

  const selectedIndexes: number[] = []
  for (let index = fromLine; index <= toLine; index++) {
    if ((lines[index] ?? '').trim() !== '') selectedIndexes.push(index)
  }
  if (selectedIndexes.length === 0) return { source, selection }

  const allFormatted = selectedIndexes.every((index) => BLOCK_PATTERNS[format].test(lines[index] ?? ''))
  const nextLines = [...lines]
  if (allFormatted) {
    for (const index of selectedIndexes) {
      nextLines[index] = removeBlockPrefix(lines[index] ?? '', format)
    }
  } else {
    let orderedNumber = 1
    for (const index of selectedIndexes) {
      const stripped = stripBlockPrefix(lines[index] ?? '')
      const prefix = format === 'ordered' ? `${orderedNumber++}. ` : BLOCK_PREFIX[format]
      nextLines[index] = addPrefix(stripped, prefix)
    }
  }

  const nextStarts = lineStarts(nextLines)
  const adjust = (index: number, column: number): number => {
    const oldLine = lines[index] ?? ''
    const newLine = nextLines[index] ?? ''
    const delta = newLine.length - oldLine.length
    if (delta === 0) return Math.min(column, newLine.length)
    const indent = /^\s*/.exec(oldLine)?.[0].length ?? 0
    if (delta > 0) return Math.min(column + (column >= indent ? delta : 0), newLine.length)
    return Math.min(column <= indent ? column : Math.max(indent, column + delta), newLine.length)
  }
  return {
    source: nextLines.join('\n'),
    selection: {
      from: nextStarts[fromLine] + adjust(fromLine, fromColumn),
      to: nextStarts[toLine] + adjust(toLine, toColumn),
    },
  }
}

/** 在光标处插入图片模板，或在当前行之后插入代码块、表格、分隔线；返回的选区落在要改写的占位上。 */
function applyInsert(source: string, selection: EditorSelection, format: InsertFormat): FormatResult {
  const { from, to } = selection
  const selected = source.slice(from, to)
  if (format === 'image') {
    const urlFrom = from + 2 + selected.length + 2
    return {
      source: source.slice(0, from) + `![${selected}](url)` + source.slice(to),
      selection: { from: urlFrom, to: urlFrom + 'url'.length },
    }
  }
  const lineEndAt = source.indexOf('\n', to)
  const at = format === 'codeblock' && selected !== '' ? from : lineEndAt === -1 ? source.length : lineEndAt
  const after = format === 'codeblock' && selected !== '' ? to : at
  const lead = at === 0 ? '' : source.slice(0, at).endsWith('\n\n') ? '' : source.slice(0, at).endsWith('\n') ? '\n' : '\n\n'
  const body = format === 'codeblock'
    ? `\`\`\`\n${selected}\n\`\`\``
    : format === 'table' ? '| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |' : '---'
  const placeholder = format === 'codeblock' ? { offset: 4, length: selected.length }
    : format === 'table' ? { offset: 2, length: 3 }
    : { offset: 3, length: 0 }
  const start = at + lead.length + placeholder.offset
  return {
    source: source.slice(0, at) + lead + body + source.slice(after),
    selection: { from: start, to: start + placeholder.length },
  }
}

/** 段落样式下拉：level 0 是正文，1–3 是标题级别；作用于选区覆盖的行。 */
export function setHeading(source: string, selection: EditorSelection, level: number): FormatResult {
  assertSelection(source, selection)
  const lines = source.split('\n')
  const fromLine = lineIndexAt(source, selection.from)
  const toLine = lineIndexAt(source, selection.to > selection.from ? selection.to - 1 : selection.from)
  const next = lines.map((line, index) => {
    if (index < fromLine || index > toLine) return line
    const stripped = stripBlockPrefix(line)
    return level === 0 || (line.trim() === '' && fromLine !== toLine) ? stripped : addPrefix(stripped, `${'#'.repeat(level)} `)
  })
  const starts = lineStarts(next)
  const end = (starts[toLine] ?? 0) + (next[toLine] ?? '').length
  const shift = (next[fromLine] ?? '').length - (lines[fromLine] ?? '').length
  const from = Math.max(starts[fromLine] ?? 0, Math.min(end, selection.from + shift))
  return { source: next.join('\n'), selection: { from, to: selection.to > selection.from ? end : from } }
}

export interface FormatState {
  /** 0 是正文。 */
  readonly heading: number
  readonly active: ReadonlySet<MarkdownFormat>
}

const INLINE_SPANS: ReadonlyArray<readonly [InlineFormat, RegExp]> = [
  ['code', /`[^`\n]+`/g],
  ['bold', /\*\*(?!\s)[^\n]+?\*\*/g],
  ['italic', /(?<!\*)\*(?![*\s])[^*\n]+\*(?!\*)|\*\*\*[^*\n]+\*\*\*/g],
  ['strike', /~~[^~\n]+~~/g],
  ['link', /(?<!!)\[[^\]\n]*\]\([^)\n]*\)/g],
]

/** 选区所在位置已经是什么格式：工具条据此亮起按钮、显示段落样式。 */
export function formatStateAt(source: string, selection: EditorSelection): FormatState {
  assertSelection(source, selection)
  const lineStart = source.lastIndexOf('\n', selection.from - 1) + 1
  const lineEndAt = source.indexOf('\n', selection.from)
  const line = source.slice(selection.from === 0 ? 0 : lineStart, lineEndAt === -1 ? source.length : lineEndAt)
  const active = new Set<MarkdownFormat>()
  for (const format of ['bullet', 'ordered', 'task', 'quote'] as const) {
    if (BLOCK_PATTERNS[format].test(line)) active.add(format)
  }
  const column = selection.from - (selection.from === 0 ? 0 : lineStart)
  const width = selection.to - selection.from
  for (const [format, pattern] of INLINE_SPANS) {
    for (const match of line.matchAll(pattern)) {
      if (match.index < column + (width === 0 ? 0 : 1) && column + width < match.index + match[0].length + (width === 0 ? 0 : 1)) {
        active.add(format)
      }
    }
  }
  return { heading: /^\s*(#{1,6})\s/.exec(line)?.[1]?.length ?? 0, active }
}

export function applyFormat(source: string, selection: EditorSelection, format: MarkdownFormat): FormatResult {
  assertSelection(source, selection)
  if (format === 'link') return applyLink(source, selection)
  if (format === 'bold' || format === 'italic' || format === 'strike' || format === 'code') {
    return applyInline(source, selection, format)
  }
  if (format === 'image' || format === 'codeblock' || format === 'table' || format === 'divider') {
    return applyInsert(source, selection, format)
  }
  return applyBlock(source, selection, format)
}
