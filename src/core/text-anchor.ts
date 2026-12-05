/**
 * 文字锚点与建议（P4）：纯函数。规则以 tests/rules/text-anchor.test.ts（模块 text-anchor）为准。
 * 位置一律是 UTF-16 码元下标（JS 字符串下标），区间左闭右开 [start, end)。行号从 1 开始。
 *
 * 一、anchorFromRange(text, start, end, revision)
 *  - 要求 0 ≤ start < end ≤ text.length，否则抛 RangeError。
 *  - quote = text[start, end)；prefix = text[max(0, start − ANCHOR_CONTEXT_CHARS), start)；
 *    suffix = text[end, min(len, end + ANCHOR_CONTEXT_CHARS))。
 *  - startLine = 1 + text[0, start) 里的换行数；endLine = 1 + text[0, end − 1) 里的换行数（原文最后一个字符所在行）。
 *
 * 二、relocateAnchor(text, revision, anchor) → { status, anchor, start, end }
 *  1. 候选 = text 里所有等于 anchor.quote 的位置 i（可以重叠，按 i 升序）。没有候选 →
 *     { status: 'stale', anchor: 原锚点不变, start: null, end: null }。
 *  2. 每个候选打分：前文分 = anchor.prefix 与 text[i − |prefix|, i)（不足时取到开头）的最长公共后缀长度；
 *     后文分 = anchor.suffix 与 text[i + |quote|, …) 的最长公共前缀长度（最多比 |suffix| 个）；总分 = 两者之和。
 *  3. 取总分最高的；同分取 |候选的 startLine − anchor.startLine| 最小的；再同取 i 最小的。
 *  4. 新锚点 = anchorFromRange(text, i, i + |quote|, revision)。status：新锚点的 prefix、suffix、startLine
 *     都与原锚点相同 → 'exact'，否则 'moved'。start = i，end = i + |quote|。
 *
 * 三、applySuggestion(text, revision, suggestion) → { ok: true, text, start, end } | { ok: false, reason: 'stale' }
 *    r = relocateAnchor(text, revision, suggestion.anchor)；stale → { ok: false }；
 *    否则 text[0, r.start) + replacement + text[r.end, …)，start = r.start，end = r.start + |replacement|。
 *
 * 四、suggestionSegments(text, revision, suggestions) → { segments, conflicts, stale }
 *    把待处理建议叠在原文上给建议模式渲染。
 *  1. 只看 status = 'open' 的建议。逐个 relocateAnchor：找不到的 suggestionId 进 stale（按输入顺序）。
 *  2. 其余按 (start 升序, createdAt 升序, 输入顺序) 排序后依次放置：start < 已放置建议的最大 end 的（重叠）
 *     进 conflicts（按放置顺序），不放。
 *  3. segments 按原文顺序：未被建议覆盖的原文为 { kind: 'text', text }；每个放置的建议依次给
 *     { kind: 'delete', text: quote, suggestionId }，replacement 非空时再给 { kind: 'insert', text: replacement, suggestionId }。
 *     相邻的 text 段合并，空的 text 段不输出。text 为空串且没有建议时 segments 为 []。
 */
import type { Suggestion, TextAnchor } from '../protocol/index.ts'
import { NotImplementedError } from './errors.ts'

export function anchorFromRange(text: string, start: number, end: number, revision: number): TextAnchor {
  void text
  void start
  void end
  void revision
  throw new NotImplementedError('anchorFromRange')
}

export type RelocateResult =
  | { readonly status: 'exact' | 'moved'; readonly anchor: TextAnchor; readonly start: number; readonly end: number }
  | { readonly status: 'stale'; readonly anchor: TextAnchor; readonly start: null; readonly end: null }

export function relocateAnchor(text: string, revision: number, anchor: TextAnchor): RelocateResult {
  void text
  void revision
  void anchor
  throw new NotImplementedError('relocateAnchor')
}

export type ApplySuggestionResult =
  | { readonly ok: true; readonly text: string; readonly start: number; readonly end: number }
  | { readonly ok: false; readonly reason: 'stale' }

export function applySuggestion(
  text: string,
  revision: number,
  suggestion: Pick<Suggestion, 'anchor' | 'replacement'>,
): ApplySuggestionResult {
  void text
  void revision
  void suggestion
  throw new NotImplementedError('applySuggestion')
}

export type SuggestionSegment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'delete' | 'insert'; readonly text: string; readonly suggestionId: string }

export interface SuggestionLayout {
  readonly segments: readonly SuggestionSegment[]
  readonly conflicts: readonly string[]
  readonly stale: readonly string[]
}

export function suggestionSegments(text: string, revision: number, suggestions: readonly Suggestion[]): SuggestionLayout {
  void text
  void revision
  void suggestions
  throw new NotImplementedError('suggestionSegments')
}
