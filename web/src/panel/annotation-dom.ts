/**
 * 批注层的 DOM 端（P4，Claude）：在宿主渲染好的 Markdown 上，把选区换成源码偏移、把源码区间换回 DOM Range。
 * 对齐规则见 annotation-map.ts。只读 DOM，不改宿主渲染出来的节点（高亮走 CSS Custom Highlight）。
 */
import { alignRendered, blockRange, renderedToSource, sourceToRendered } from './annotation-map.ts'

interface TextEntry {
  readonly node: Text
  /** 在块渲染文字里的起点。 */
  readonly from: number
}

/** 最内层的带行号块（段落、标题、列表项里的段落、表格行、代码块）。 */
export interface LeafBlock {
  readonly el: HTMLElement
  /** 块在源码里的 [start, end)。 */
  readonly start: number
  readonly end: number
  readonly map: readonly number[]
  readonly texts: readonly TextEntry[]
  readonly length: number
}

const LINE_ATTR = 'data-source-line-start'

export function collectBlocks(root: HTMLElement, text: string): readonly LeafBlock[] {
  const blocks: LeafBlock[] = []
  for (const el of root.querySelectorAll<HTMLElement>(`[${LINE_ATTR}]`)) {
    if (el.querySelector(`[${LINE_ATTR}]`) !== null) continue
    const lineStart = Number(el.getAttribute(LINE_ATTR))
    const lineEnd = Number(el.getAttribute('data-source-line-end') ?? lineStart)
    if (!Number.isFinite(lineStart) || !Number.isFinite(lineEnd)) continue
    const range = blockRange(text, lineStart, lineEnd)
    const texts: TextEntry[] = []
    let rendered = ''
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const value = node.nodeValue ?? ''
      if (value === '') continue
      // 建议预览是批注层插进去的，不属于原文；对齐时跳过。
      if (node.parentElement?.closest('.cwl-anno-ins-inline') != null) continue
      texts.push({ node: node as Text, from: rendered.length })
      rendered += value
    }
    blocks.push({
      el,
      start: range.start,
      end: range.end,
      map: alignRendered(rendered, text.slice(range.start, range.end)),
      texts,
      length: rendered.length,
    })
  }
  return blocks
}

/** 边界点在块渲染文字里的位置；不在块内为 null。 */
function renderedOffset(block: LeafBlock, node: Node, offset: number): number | null {
  if (!block.el.contains(node)) return null
  if (node.nodeType === Node.TEXT_NODE) {
    const entry = block.texts.find((text) => text.node === node)
    return entry === undefined ? null : entry.from + offset
  }
  const boundary = node.ownerDocument?.createRange()
  if (boundary === undefined) return null
  boundary.setStart(node, offset)
  for (const entry of block.texts) {
    // 文本节点开头在边界之后：边界就在它前面。
    if (boundary.comparePoint(entry.node, 0) === 1) return entry.from
  }
  return block.length
}

function blockIndexOf(blocks: readonly LeafBlock[], node: Node): number {
  return blocks.findIndex((block) => block.el.contains(node))
}

const trimRange = (text: string, start: number, end: number): { start: number; end: number } | null => {
  let s = start
  let e = end
  while (s < e && /\s/.test(text[s] ?? '')) s += 1
  while (e > s && /\s/.test(text[e - 1] ?? '')) e -= 1
  return s < e ? { start: s, end: e } : null
}

/**
 * 选区 → 源码 [start, end)（去掉首尾空白）。选区两端都要在带行号的块里；落在块之间时，起点取下一块开头、终点取上一块结尾。
 */
export function rangeToSource(
  blocks: readonly LeafBlock[],
  range: Range,
  text: string,
): { readonly start: number; readonly end: number } | null {
  let first = blockIndexOf(blocks, range.startContainer)
  let last = blockIndexOf(blocks, range.endContainer)
  if (first < 0) first = blocks.findIndex((block) => range.comparePoint(block.el, 0) >= 0)
  if (last < 0) {
    for (let i = blocks.length - 1; i >= 0; i -= 1) {
      const block = blocks[i] as LeafBlock
      if (range.comparePoint(block.el, block.el.childNodes.length) <= 0) {
        last = i
        break
      }
    }
  }
  if (first < 0 || last < 0 || last < first) return null

  const startBlock = blocks[first] as LeafBlock
  const from = blockIndexOf(blocks, range.startContainer) === first
    ? renderedOffset(startBlock, range.startContainer, range.startOffset) ?? 0
    : 0
  let start: number | null = null
  for (let i = first; i <= last && start === null; i += 1) {
    const block = blocks[i] as LeafBlock
    const hit = renderedToSource(block.map, i === first ? from : 0, block.length)
    if (hit !== null) start = block.start + hit.start
  }

  let end: number | null = null
  for (let i = last; i >= first && end === null; i -= 1) {
    const block = blocks[i] as LeafBlock
    const to = i === last && blockIndexOf(blocks, range.endContainer) === last
      ? renderedOffset(block, range.endContainer, range.endOffset) ?? block.length
      : block.length
    const hit = renderedToSource(block.map, 0, to)
    if (hit !== null) end = block.start + hit.end
  }
  if (start === null || end === null || end <= start) return null
  return trimRange(text, start, end)
}

function domPoint(block: LeafBlock, index: number, preferEnd: boolean): { node: Text; offset: number } | null {
  for (let i = 0; i < block.texts.length; i += 1) {
    const entry = block.texts[i] as TextEntry
    const length = entry.node.length
    const inside = preferEnd ? index > entry.from && index <= entry.from + length : index >= entry.from && index < entry.from + length
    if (inside) return { node: entry.node, offset: index - entry.from }
  }
  return null
}

/** 源码区间 → 每个相交块里的一段 DOM Range（按文档顺序）。 */
export function sourceToRanges(blocks: readonly LeafBlock[], start: number, end: number): readonly Range[] {
  const ranges: Range[] = []
  for (const block of blocks) {
    if (block.end <= start || block.start >= end) continue
    const hit = sourceToRendered(block.map, Math.max(0, start - block.start), end - block.start)
    if (hit === null) continue
    const from = domPoint(block, hit.from, false)
    const to = domPoint(block, hit.to, true)
    if (from === null || to === null) continue
    const range = block.el.ownerDocument.createRange()
    range.setStart(from.node, from.offset)
    range.setEnd(to.node, to.offset)
    ranges.push(range)
  }
  return ranges
}

/** 点击位置 → 源码偏移；不在带行号的块里为 null。 */
export function pointToSource(blocks: readonly LeafBlock[], x: number, y: number): number | null {
  const doc = blocks[0]?.el.ownerDocument
  if (doc === undefined) return null
  let node: Node | null = null
  let offset = 0
  if (typeof doc.caretPositionFromPoint === 'function') {
    const position = doc.caretPositionFromPoint(x, y)
    if (position !== null) {
      node = position.offsetNode
      offset = position.offset
    }
  } else if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(x, y)
    if (range !== null) {
      node = range.startContainer
      offset = range.startOffset
    }
  }
  if (node === null) return null
  const index = blockIndexOf(blocks, node)
  if (index < 0) return null
  const block = blocks[index] as LeafBlock
  const at = renderedOffset(block, node, offset)
  if (at === null) return null
  // 取光标后面那个字符；在块尾时取前一个。
  const hit = renderedToSource(block.map, at, block.length) ?? renderedToSource(block.map, 0, at)
  return hit === null ? null : block.start + hit.start
}

/** CSS Custom Highlight 可用时登记一组高亮；不可用时静默跳过（只少了底色，批注卡照常）。 */
export function setHighlight(name: string, ranges: readonly Range[]): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight === 'undefined') return
  if (ranges.length === 0) CSS.highlights.delete(name)
  else CSS.highlights.set(name, new Highlight(...ranges))
}
