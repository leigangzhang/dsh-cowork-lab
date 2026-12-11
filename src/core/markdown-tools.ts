/**
 * Markdown 编辑增强的纯文本工具（P8，协议 1.9.0，模块 markdown-tools）。规则以 tests/rules/markdown-tools.test.ts 为准。
 * 编辑器的块手柄、/ 菜单、表格网格、复选框、目录、正文内嵌图由前端画；凡是改正文的，都先用这里的函数算出新全文，
 * 再走工作项 revise（带 baseRevision），不另开写入口。行号从 1 起；换行按 '\n' 切；下面每条对一行的判断都先去掉行尾的 '\r'
 * （'\r' 本身原样保留在返回的全文里）。
 *
 * 「围栏代码块」：一行去掉至多 3 个前导空格后以 ``` 或 ~~~ 开头即开围栏，记下该字符与连续个数 n；之后第一行去掉至多 3 个前导空格
 * 后以至少 n 个同一字符开头、其后只有空白的行收尾。开围栏、收尾行和中间的行都算在块内；文末仍未收尾则到文末都算。
 *
 * 一、markdownOutline(text) → OutlineEntry[]：块外的 ATX 标题行，即匹配 /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/ 的行。
 *  level = # 的个数；text = 第二组去掉结尾的「空白 + 连续 #」（/[ \t]+#+$/）后去首尾空白，没有为空串；
 *  空串的标题跳过。line = 行号。slug：text 转小写，去掉不是字母、数字（Unicode \p{L}\p{N}）、空格、'-'、'_' 的字符，
 *  空格换成 '-'；为空用 'section'；同一个 slug 第 k 次（k ≥ 2）出现加 `-<k-1>`。按出现顺序。
 *
 * 二、toggleTaskItem(text, line) → string | null：第 line 行（不存在 → null）在块外，且匹配
 *  /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/（去掉 '\r' 后）→ 把方括号里的字符换掉（' ' → 'x'，'x' / 'X' → ' '），
 *  行尾原有的 '\r' 接回去，返回新全文；否则 null。
 *  其他行一个字符都不动。
 *
 * 三、markdownTable(rows, align?) → string：GFM 表格。rows[0] 是表头，列数 = 所有行里最长的（至少 1）；短行用空串补齐。
 *  单元格：先把每个反斜杠变成两个，再把 '|' 前面加一个反斜杠，换行（\r\n、\r、\n）换成 '<br>'，再去首尾空白。
 *  每行 `| a | b |`（单元格之间 ' | '，两头 '| ' 与 ' |'）。分隔行每列按 align[i]（缺省 'none'）：none `---`、left `:--`、
 *  center `:-:`、right `--:`，同样用 '| ' ' | ' ' |' 连接。rows 为空时表头当一个空单元格。行之间 '\n'，结尾没有换行。
 *
 * 四、imageMarkdown(title, location) → string：`![<alt>](<url>)`。alt = title 去首尾空白、换行换成空格后，
 *  先把每个反斜杠变成两个，再在 '[' 和 ']' 前面各加一个反斜杠；url = location 去首尾空白，含空格、'(' 或 ')' 时写成 `<url>`（尖括号包住，
 *  其中的 '<' '>' 换成 '%3C' '%3E'），否则原样。
 */
import type { OutlineEntry } from '../protocol/index.ts'

export function markdownOutline(_text: string): readonly OutlineEntry[] {
  throw new Error('markdownOutline 尚未实现（tests/rules/markdown-tools.pending）')
}

export function toggleTaskItem(_text: string, _line: number): string | null {
  throw new Error('toggleTaskItem 尚未实现（tests/rules/markdown-tools.pending）')
}

export const TABLE_ALIGNS = ['none', 'left', 'center', 'right'] as const
export type TableAlign = (typeof TABLE_ALIGNS)[number]

export function markdownTable(_rows: readonly (readonly string[])[], _align?: readonly TableAlign[]): string {
  throw new Error('markdownTable 尚未实现（tests/rules/markdown-tools.pending）')
}

export function imageMarkdown(_title: string, _location: string): string {
  throw new Error('imageMarkdown 尚未实现（tests/rules/markdown-tools.pending）')
}
