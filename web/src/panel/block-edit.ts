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
 */
export const INLINE_FORMATS = ['bold', 'italic', 'code', 'link'] as const
export type InlineFormat = (typeof INLINE_FORMATS)[number]

export const BLOCK_FORMATS = ['heading', 'bullet', 'ordered', 'quote'] as const
export type BlockFormat = (typeof BLOCK_FORMATS)[number]

export type MarkdownFormat = InlineFormat | BlockFormat
export const MARKDOWN_FORMATS = [...INLINE_FORMATS, ...BLOCK_FORMATS] as const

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
  code: '`',
}

const BLOCK_PREFIX: Readonly<Record<BlockFormat, string>> = {
  heading: '## ',
  bullet: '- ',
  ordered: '1. ',
  quote: '> ',
}

const BLOCK_PATTERNS: Readonly<Record<BlockFormat, RegExp>> = {
  heading: /^\s*#{1,6}\s+/,
  bullet: /^\s*[-*+]\s+/,
  ordered: /^\s*\d{1,9}[.)]\s+/,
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
  // 选区本身带着标记：去掉内侧一对。
  if (selected.length >= marker.length * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    return {
      source: source.slice(0, from) + selected.slice(marker.length, selected.length - marker.length) + source.slice(to),
      selection: { from, to: to - marker.length * 2 },
    }
  }
  // 选区是内侧文字、外侧已有标记：去掉外侧一对。
  if (source.slice(from - marker.length, from) === marker && source.slice(to, to + marker.length) === marker) {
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

export function applyFormat(source: string, selection: EditorSelection, format: MarkdownFormat): FormatResult {
  assertSelection(source, selection)
  if (format === 'link') return applyLink(source, selection)
  if (format === 'bold' || format === 'italic' || format === 'code') {
    return applyInline(source, selection, format)
  }
  return applyBlock(source, selection, format)
}
