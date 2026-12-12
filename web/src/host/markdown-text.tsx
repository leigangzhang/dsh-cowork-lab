/**
 * 宿主 MarkdownText 模拟（T-0030）：对应 DSH 宿主的 MarkdownText 组件。
 *
 * 用 markdown-it 15.0.3 解析（与 dsh-cowork 同版本），token 直接渲染成 React 元素：
 * 不生成 HTML 字符串，不用 dangerouslySetInnerHTML，`html: false`。
 * 每个有 token.map 的块级元素带 `data-source-line-start` / `data-source-line-end`
 * （1 起、闭区间），给批注层按行定位。标记为 1 的块是 heading、paragraph、blockquote、
 * 列表与列表项、代码块、引用和表格行。
 *
 * 原型专用，可以丢弃；迁回时换成宿主的 MarkdownText。
 */
import MarkdownIt, { type Token } from 'markdown-it'
import {
  createElement,
  useMemo,
  type AllHTMLAttributes,
  type ClassAttributes,
  type ReactElement,
  type ReactNode,
} from 'react'

const MARKDOWN = new MarkdownIt({ html: false, linkify: false, typographer: false })

/** 动态标签的属性：允许 data-* 与所有 HTML 标签属性，避免为每种标签各写一个分支。 */
type ElementAttrs = ClassAttributes<HTMLElement> & AllHTMLAttributes<HTMLElement> & {
  readonly [key: `data-${string}`]: string | number | undefined
}

/** 块级 token 的源码行范围；没有 map 的 token（表格单元格等）不带行号。 */
function sourceAttrs(token: Token): ElementAttrs {
  if (token.map === null) return {}
  return {
    'data-source-line-start': token.map[0] + 1,
    'data-source-line-end': token.map[1],
  }
}

const ABSOLUTE_HREF = /^[a-z][a-z0-9+.-]*:/i
/** 指向工作区图稿（Mermaid 源码 / Excalidraw 场景）的链接：渲染成带缩略图的卡片。 */
const ARTIFACT_HREF = /\.(mmd|excalidraw)$/i

/** token 属性可能是 string / number；链接和标题一律按文本处理。 */
function attrText(token: Token, name: string): string | null {
  const value = token.attrGet(name)
  return value === null ? null : String(value)
}

/** 只留 http/https/mailto 与相对地址；markdown-it 默认也拦 javascript:，这里再兜一层。 */
function safeHref(raw: string | null): string | null {
  if (raw === null || raw === '') return null
  if (!ABSOLUTE_HREF.test(raw)) return raw
  try {
    const protocol = new URL(raw).protocol
    return protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:' ? raw : null
  } catch {
    return null
  }
}

/** markdown-it 给对齐表格的 th/td 写入 `style="text-align:…"`，只接受这三个值。 */
function tableAlign(raw: string | null): 'left' | 'center' | 'right' | null {
  const match = /^text-align:\s*(left|center|right)\s*;?$/.exec(raw ?? '')
  if (match === null) return null
  return match[1] === 'center' ? 'center' : match[1] === 'right' ? 'right' : 'left'
}

/** 开/闭 token 对应的 HTML 标签；链接不安全时退化成 span。 */
function tagOf(token: Token): string {
  switch (token.type) {
    case 'paragraph_open':
      return 'p'
    case 'blockquote_open':
      return 'blockquote'
    case 'bullet_list_open':
      return 'ul'
    case 'ordered_list_open':
      return 'ol'
    case 'list_item_open':
      return 'li'
    case 'table_open':
      return 'table'
    case 'thead_open':
      return 'thead'
    case 'tbody_open':
      return 'tbody'
    case 'tr_open':
      return 'tr'
    case 'th_open':
      return 'th'
    case 'td_open':
      return 'td'
    case 'strong_open':
      return 'strong'
    case 'em_open':
      return 'em'
    case 's_open':
      return 's'
    case 'link_open':
      return safeHref(attrText(token, 'href')) === null ? 'span' : 'a'
    default:
      // 标题的 h1–h6 由 token.tag 给出。
      return token.tag
  }
}

function attrsOf(token: Token, onOpenPath?: (path: string) => void): ElementAttrs {
  const attrs = sourceAttrs(token)
  if (token.type === 'link_open') {
    const href = safeHref(attrText(token, 'href'))
    if (href !== null) {
      attrs.href = href
      if (ARTIFACT_HREF.test(href)) {
        ;(attrs as Record<string, unknown>).className = 'cwl-md-artifact-link'
        ;(attrs as Record<string, unknown>)['data-artifact'] = href.endsWith('.excalidraw') ? 'canvas' : 'diagram'
        if (onOpenPath !== undefined) {
          attrs.onClick = (event) => {
            event.preventDefault()
            onOpenPath(href)
          }
        }
      } else {
        attrs.target = '_blank'
        attrs.rel = 'noopener noreferrer'
      }
    }
    const title = attrText(token, 'title')
    if (title !== null && title !== '') attrs.title = title
  }
  if (token.type === 'th_open' || token.type === 'td_open') {
    const align = tableAlign(attrText(token, 'style'))
    if (align !== null) attrs.style = { textAlign: align }
  }
  return attrs
}

function element(tag: string, attrs: ElementAttrs, children: readonly ReactNode[]): ReactElement {
  return createElement(tag, attrs, ...children)
}

export interface MarkdownHighlight {
  readonly text: string
  readonly className: string
  readonly replacement?: string
  readonly replacementClassName?: string
}

function renderHighlightedText(
  content: string,
  key: string,
  highlights: readonly MarkdownHighlight[],
): ReactNode {
  if (highlights.length === 0 || content === '') return content
  for (let i = 0; i < highlights.length; i++) {
    const hl = highlights[i]
    if (hl === undefined || hl.text === '') continue
    const at = content.indexOf(hl.text)
    if (at < 0) continue
    const before = content.slice(0, at)
    const after = content.slice(at + hl.text.length)
    const rest = highlights.filter((_, idx) => idx !== i)
    const parts: ReactNode[] = []
    if (before !== '') parts.push(renderHighlightedText(before, `${key}-b`, rest))
    parts.push(createElement('span', { key: `${key}-m`, className: hl.className }, hl.text))
    if (hl.replacement !== undefined && hl.replacement !== '') {
      parts.push(createElement('span', { key: `${key}-r`, className: hl.replacementClassName }, hl.replacement))
    }
    if (after !== '') parts.push(renderHighlightedText(after, `${key}-a`, rest))
    return createElement('span', { key }, ...parts)
  }
  return content
}

/** 没有子 token 的元素：文本、行内代码、换行、代码块、分割线、图片（原型只显示替代文字）。 */
function leafOf(token: Token, key: string, highlights: readonly MarkdownHighlight[]): ReactNode {
  switch (token.type) {
    case 'text':
      return renderHighlightedText(token.content, key, highlights)
    case 'code_inline':
      return createElement('code', { key }, token.content)
    case 'softbreak':
      return ' '
    case 'hardbreak':
      return createElement('br', { key })
    case 'hr':
      return createElement('hr', { key, ...sourceAttrs(token) })
    case 'fence':
    case 'code_block': {
      const language = token.info.trim().split(/\s+/)[0] ?? ''
      const code = createElement(
        'code',
        language === '' ? undefined : { className: `language-${language}` },
        token.content,
      )
      return createElement('pre', { key, ...sourceAttrs(token) }, code)
    }
    case 'image': {
      const alt = token.content
      return createElement(
        'span',
        { key, className: 'cwl-md-image-alt' },
        alt === '' ? '（图片）' : `（图片：${alt}）`,
      )
    }
    case 'html_block':
    case 'html_inline':
      // html: false 时一般不会出现；真出现也按文本渲染，不注入 HTML。
      return token.content
    default:
      return token.content === '' ? null : token.content
  }
}

interface Frame {
  readonly token: Token
  readonly index: number
  readonly children: ReactNode[]
}

const TASK_PREFIX = /^\[([ xX])\]\s+/

function extractTaskItem(children: readonly ReactNode[]): { readonly checked: boolean; readonly rest: readonly ReactNode[] } | null {
  if (children.length === 0) return null
  const first = children[0]
  if (typeof first === 'string') {
    const match = TASK_PREFIX.exec(first)
    if (match === null) return null
    return {
      checked: match[1] !== ' ',
      rest: [first.slice(match[0].length), ...children.slice(1)],
    }
  }
  if (first !== null && typeof first === 'object' && 'type' in first && (first as ReactElement).type === 'p') {
    const pEl = first as ReactElement<{ readonly children?: ReactNode }>
    const pChildren = Array.isArray(pEl.props.children)
      ? (pEl.props.children as readonly ReactNode[])
      : pEl.props.children === undefined ? [] : [pEl.props.children]
    const head = pChildren[0]
    if (typeof head !== 'string') return null
    const match = TASK_PREFIX.exec(head)
    if (match === null) return null
    return {
      checked: match[1] !== ' ',
      rest: [head.slice(match[0].length), ...pChildren.slice(1), ...children.slice(1)],
    }
  }
  return null
}

/**
 * 把 token 流折成 React 元素。nesting 为 1 / -1 的 token 用栈配对，
 * 因此列表、引用、表格（thead/tr/th/td）都不用为每种嵌套写一遍递归。
 */
/** 图稿链接卡左侧的缩略图：三格流程示意，纯装饰，不参与无障碍树。 */
function artifactPreview(): ReactElement {
  return createElement(
    'span',
    { className: 'cwl-md-artifact-preview', 'aria-hidden': 'true' },
    createElement('span', { key: 'a', className: 'cwl-md-artifact-box' }),
    '→',
    createElement('span', { key: 'b', className: 'cwl-md-artifact-box' }),
    '→',
    createElement('span', { key: 'c', className: 'cwl-md-artifact-box' }),
  )
}

function renderTokens(
  tokens: readonly Token[],
  prefix: string,
  highlights: readonly MarkdownHighlight[],
  onOpenPath?: (path: string) => void,
): ReactNode[] {
  const root: ReactNode[] = []
  const stack: Frame[] = []
  const append = (node: ReactNode): void => {
    const frame = stack[stack.length - 1]
    if (frame === undefined) root.push(node)
    else frame.children.push(node)
  }

  tokens.forEach((token, index) => {
    if (token.type === 'inline') {
      for (const child of renderTokens(token.children ?? [], `${prefix}-${index}`, highlights, onOpenPath)) append(child)
      return
    }
    if (token.nesting === 1) {
      stack.push({ token, index, children: [] })
      return
    }
    if (token.nesting === -1) {
      const frame = stack.pop()
      if (frame === undefined) return
      const tag = tagOf(frame.token)
      const attrs = { key: `${prefix}-${frame.index}`, ...attrsOf(frame.token, onOpenPath) }
      if (tag === 'li') {
        const task = extractTaskItem(frame.children)
        if (task !== null) {
          const check = createElement('input', {
            key: 'check',
            type: 'checkbox',
            checked: task.checked,
            readOnly: true,
            className: 'cwl-md-check',
            tabIndex: -1,
          })
          const text = createElement(
            'span',
            { key: 'text', className: task.checked ? 'cwl-md-check-done' : undefined },
            ...task.rest,
          )
          const label = createElement('label', { key: 'label', className: 'cwl-md-task' }, check, text)
          append(element('li', { ...attrs, className: 'cwl-md-task-item' }, [label]))
          return
        }
      }
      if (tag === 'ul' && frame.children.some((child) => (
        child !== null && typeof child === 'object' && 'props' in child
        && (child as ReactElement<{ readonly className?: string }>).props.className === 'cwl-md-task-item'
      ))) {
        append(element('ul', { ...attrs, className: 'cwl-md-task-list' }, frame.children))
        return
      }
      const href = frame.token.type === 'link_open' ? safeHref(attrText(frame.token, 'href')) : null
      const children = href !== null && ARTIFACT_HREF.test(href) ? [artifactPreview(), ...frame.children] : frame.children
      append(element(tag, attrs, children))
      return
    }
    const node = leafOf(token, `${prefix}-${index}`, highlights)
    if (node !== null) append(node)
  })

  return root
}

export interface MarkdownTextProps {
  readonly text: string
  readonly className?: string
  readonly highlights?: readonly MarkdownHighlight[]
  /** 图稿链接的宿主打开方式；不给时按普通链接跳转。 */
  readonly onOpenPath?: (path: string) => void
}

const NO_HIGHLIGHTS: readonly MarkdownHighlight[] = []

/** 阅读态正文；块级元素带源码行范围，批注层用 [data-source-line-start] 定位。 */
export function MarkdownText({ text, className, highlights = NO_HIGHLIGHTS, onOpenPath }: MarkdownTextProps): ReactElement {
  const nodes = useMemo(() => renderTokens(MARKDOWN.parse(text, {}), 'md', highlights, onOpenPath), [text, highlights, onOpenPath])
  return <div className={className === undefined ? 'cwl-md' : `cwl-md ${className}`}>{nodes}</div>
}
