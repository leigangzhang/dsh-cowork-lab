/**
 * 控件与 token 展示页（?view=gallery）：每个共享控件的每种状态 + 全部颜色角色与圆角。
 * 截图基线覆盖亮 / 暗 × 宽 / 窄；任何控件或 token 的改动都会在这里先显出来。
 */
import { useState, type ReactElement, type ReactNode } from 'react'
import { Button } from '../shared/ui/button.tsx'
import { Card } from '../shared/ui/card.tsx'
import { Chip, type ChipTone } from '../shared/ui/chip.tsx'
import { EmptyState } from '../shared/ui/empty-state.tsx'
import { Field, Input } from '../shared/ui/field.tsx'
import { IconButton } from '../shared/ui/icon-button.tsx'
import { Menu, MenuItem } from '../shared/ui/menu.tsx'
import { Skeleton } from '../shared/ui/skeleton.tsx'
import { Tooltip } from '../shared/ui/tooltip.tsx'
import { COWORK_ALIASES, type CoworkColorRole } from '../shared/theme.ts'

const RADII = ['xs', 'sm', 'md', 'lg', 'xl', 'panel'] as const
const TONES: readonly ChipTone[] = ['neutral', 'accent', 'ok', 'warn', 'danger', 'model']

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="cwl-gallery-section" aria-label={title}>
      <h2 className="cwl-gallery-h2">{title}</h2>
      <div className="cwl-gallery-row">{children}</div>
    </section>
  )
}

export function Gallery(): ReactElement {
  const [text, setText] = useState('')
  const [menuOpen, setMenuOpen] = useState(true)
  return (
    <main className="cwk-root cwl-gallery" data-testid="gallery">
      <h1 className="cwl-gallery-h1">控件与 token</h1>

      <Section title="颜色角色">
        {(Object.keys(COWORK_ALIASES) as CoworkColorRole[]).map((role) => (
          <div key={role} className="cwl-swatch" data-testid={`swatch-${role}`}>
            <span className="cwl-swatch-chip" style={{ background: `var(--cwk-${role})` }} />
            <span>{role}</span>
          </div>
        ))}
      </Section>

      <Section title="圆角">
        {RADII.map((r) => (
          <div key={r} className="cwl-radius" style={{ borderRadius: `var(--cwk-radius-${r})` }}>
            {r}
          </div>
        ))}
      </Section>

      <Section title="按钮">
        <Button className="cwl-btn" variant="primary">主操作</Button>
        <Button className="cwl-btn" variant="secondary">次操作</Button>
        <Button className="cwl-btn" variant="ghost">文字按钮</Button>
        <Button className="cwl-btn" variant="primary" disabled>不可用</Button>
        <IconButton className="cwl-icon-btn" label="更多">⋯</IconButton>
        <Tooltip label="提示文字">
          <IconButton className="cwl-icon-btn" label="帮助">?</IconButton>
        </Tooltip>
      </Section>

      <Section title="标记">
        {TONES.map((tone) => (
          <Chip key={tone} className="cwl-chip" tone={tone}>
            {tone}
          </Chip>
        ))}
      </Section>

      <Section title="卡片">
        <div className="cwl-gallery-cards">
          <Card className="cwl-card" as="article">
            <div className="cwl-card-title">T-0001 实现调度器</div>
            <div className="cwl-card-meta">已验收 · P0</div>
          </Card>
          <Card className="cwl-card" as="button" onClick={() => undefined}>
            <div className="cwl-card-title">可点击的卡片</div>
            <div className="cwl-card-meta">悬停变底色</div>
          </Card>
        </div>
      </Section>

      <Section title="输入">
        <Field className="cwl-field" as="label" label="搜索">
          搜索
          <Input className="cwl-input" label="搜索" value={text} onValue={setText} placeholder="输入关键词" />
        </Field>
        <Field className="cwl-field" as="label" label="不可用">
          不可用
          <Input className="cwl-input" label="不可用" value="只读内容" onValue={() => undefined} disabled />
        </Field>
      </Section>

      <Section title="菜单">
        <div className="cwl-menu-anchor">
          <Button className="cwl-btn" ariaHaspopup="menu" ariaExpanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            打开菜单
          </Button>
          <Menu open={menuOpen} label="示例菜单" onClose={() => setMenuOpen(false)} style={{ top: 32, left: 0 }}>
            <MenuItem onSelect={() => setMenuOpen(false)} checked>
              按时间
            </MenuItem>
            <MenuItem onSelect={() => setMenuOpen(false)}>按优先级</MenuItem>
            <MenuItem onSelect={() => undefined} disabled>
              不可用
            </MenuItem>
          </Menu>
        </div>
      </Section>

      <Section title="加载与空状态">
        <div className="cwl-gallery-block">
          <Skeleton count={2} rowClassName="cwl-skeleton-row" titleClassName="cwl-skeleton-title" lineClassName="cwl-skeleton-line" />
        </div>
        <div className="cwl-gallery-block">
          <EmptyState className="cwl-empty" role="status" actionLabel="导入计划" actionClassName="cwl-btn">
            还没有计划。
          </EmptyState>
        </div>
      </Section>
    </main>
  )
}
