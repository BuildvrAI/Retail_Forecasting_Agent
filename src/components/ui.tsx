import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, X, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import type { InventoryStatus } from '../data/fixtures'
import { Sparkline } from './charts'

/** Serve images through Netlify Image CDN, never the full-size originals. */
export const cdn = (file: string, w: number, h?: number) =>
  `/.netlify/images?url=/img/${file}&w=${w}${h ? `&h=${h}&fit=cover` : ''}&fm=webp&q=78`

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------------
export function PageHeader({
  eyebrow,
  title,
  accent,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  accent?: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-6 pb-8 pt-10 md:flex-row md:items-end md:justify-between animate-rise">
      <div className="max-w-2xl">
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.03em] text-ink md:text-[52px]">
          {title}
          {accent && <span className="font-serif font-normal italic text-clay"> {accent}</span>}
        </h1>
        {description && <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

// ---------------------------------------------------------------------------
export function Button({
  children,
  variant = 'primary',
  onClick,
  type = 'button',
  disabled,
  className,
  size = 'md',
}: {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'clay'
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'focus-ring inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-8 px-3.5 text-[12.5px]' : 'h-10 px-5 text-[13.5px]',
        variant === 'primary' && 'bg-ink text-white hover:bg-ink-2',
        variant === 'clay' && 'bg-clay text-white hover:brightness-110',
        variant === 'secondary' && 'border border-line bg-white text-ink hover:border-ink/30',
        variant === 'ghost' && 'text-ink-2 hover:bg-line-2',
        className,
      )}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
  size = 'md',
}: {
  tabs: { key: T; label: string; count?: number }[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  return (
    <div role="tablist" className="scrollbar-none flex gap-1.5 overflow-x-auto">
      {tabs.map((t) => {
        const active = t.key === value
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cx(
              'focus-ring shrink-0 whitespace-nowrap rounded-full font-semibold transition',
              size === 'sm' ? 'px-3 py-1.5 text-[12.5px]' : 'px-4 py-2 text-[13.5px]',
              active ? 'bg-ink text-white' : 'bg-line-2 text-ink-2 hover:bg-line',
            )}
          >
            {t.label}
            {t.count != null && (
              <span className={cx('ml-1.5 num text-[11px]', active ? 'text-white/60' : 'text-faint')}>{t.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div role="tablist" className="scrollbar-none flex gap-6 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={t.key === value}
          onClick={() => onChange(t.key)}
          className={cx(
            'focus-ring -mb-px shrink-0 border-b-2 pb-3 text-[14px] font-semibold transition',
            t.key === value ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-full border border-line bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          aria-pressed={o.key === value}
          className={cx(
            'focus-ring rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition',
            o.key === value ? 'bg-sand text-ink' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
export function FilterMenu({
  label,
  options,
  selected,
  onChange,
  single = false,
}: {
  label: string
  options: { value: string; label: string; hint?: string }[]
  selected: string[]
  onChange: (v: string[]) => void
  single?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const active = selected.length > 0
  const summary = single
    ? options.find((o) => o.value === selected[0])?.label ?? label
    : active
      ? selected.length === 1
        ? options.find((o) => o.value === selected[0])?.label
        : `${selected.length} selected`
      : 'All'

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cx(
          'focus-ring flex h-9 items-center gap-2 rounded-full border pl-3.5 pr-2.5 text-[13px] transition',
          active && !single ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink/30',
        )}
      >
        {!single && <span className={cx('font-medium', active ? 'text-white/65' : 'text-muted')}>{label}</span>}
        <span className="font-semibold">{summary}</span>
        <ChevronDown size={14} className={cx('transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute left-0 top-11 z-40 w-64 rounded-2xl border border-line bg-white p-1.5 shadow-[0_24px_48px_-20px_rgba(28,26,23,0.3)] animate-fade">
          {!single && (
            <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1">
              <span className="eyebrow">{label}</span>
              {active && (
                <button onClick={() => onChange([])} className="text-[12px] font-semibold text-clay hover:underline">
                  Clear
                </button>
              )}
            </div>
          )}
          <div className="max-h-72 overflow-y-auto">
            {options.map((o) => {
              const on = selected.includes(o.value)
              return (
                <button
                  key={o.value}
                  onClick={() => {
                    if (single) {
                      onChange([o.value])
                      setOpen(false)
                    } else onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value])
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] hover:bg-line-2"
                >
                  <span
                    className={cx(
                      'flex h-4.5 w-4.5 shrink-0 items-center justify-center border transition',
                      single ? 'rounded-full' : 'rounded-md',
                      on ? 'border-ink bg-ink text-white' : 'border-line',
                    )}
                  >
                    {on && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium text-ink">{o.label}</span>
                    {o.hint && <span className="block text-[11.5px] text-muted">{o.hint}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export function ActiveChips({ chips, onClear }: { chips: { label: string; onRemove: () => void }[]; onClear: () => void }) {
  if (!chips.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 animate-fade">
      {chips.map((c) => (
        <span key={c.label} className="inline-flex items-center gap-1 rounded-full bg-clay-soft py-1 pl-2.5 pr-1 text-[12px] font-semibold text-clay">
          {c.label}
          <button onClick={c.onRemove} aria-label={`Remove ${c.label}`} className="rounded-full p-0.5 hover:bg-clay/15">
            <X size={12} />
          </button>
        </span>
      ))}
      <button onClick={onClear} className="ml-1 text-[12px] font-semibold text-muted hover:text-ink">
        Reset all
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
export function Delta({ value, inverse = false, suffix = 'vs LY' }: { value: number; inverse?: boolean; suffix?: string }) {
  const good = inverse ? value < 0 : value >= 0
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-[12px] font-semibold num', good ? 'text-good' : 'text-risk')}>
      <Icon size={13} strokeWidth={2.5} />
      {value >= 0 ? '+' : ''}
      {(value * 100).toFixed(1)}%{suffix && <span className="ml-1 font-medium text-faint">{suffix}</span>}
    </span>
  )
}

export function KpiCard({
  label,
  value,
  delta,
  deltaSuffix,
  inverse,
  spark,
  sparkColor,
  foot,
  delay = 0,
}: {
  label: string
  value: string
  delta?: number
  deltaSuffix?: string
  inverse?: boolean
  spark?: number[]
  sparkColor?: string
  foot?: string
  delay?: number
}) {
  return (
    <div className="card group flex flex-col justify-between gap-5 p-5 transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(28,26,23,0.35)] animate-rise" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {spark && <Sparkline values={spark} color={sparkColor} width={84} height={28} />}
      </div>
      <div>
        <p className="font-display text-[30px] font-semibold leading-none tracking-[-0.02em] num">{value}</p>
        <div className="mt-2.5 flex items-center gap-2">
          {delta != null && <Delta value={delta} inverse={inverse} suffix={deltaSuffix} />}
          {foot && <span className="text-[12px] text-faint">{foot}</span>}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
export const STATUS_META: Record<InventoryStatus, { label: string; fg: string; bg: string; dot: string; desc: string }> = {
  stockout: { label: 'Stockout risk', fg: 'text-risk', bg: 'bg-risk-soft', dot: '#b83a2e', desc: 'Under ~2 weeks of cover with little on order' },
  depleting: { label: 'Depleting', fg: 'text-warn', bg: 'bg-warn-soft', dot: '#c98a1f', desc: 'Cover shrinking as demand accelerates' },
  healthy: { label: 'Healthy', fg: 'text-good', bg: 'bg-good-soft', dot: '#4d7a4f', desc: 'Cover within target range' },
  excess: { label: 'Excess', fg: 'text-excess', bg: 'bg-excess-soft', dot: '#56607f', desc: 'More than 15 weeks of cover' },
  aged: { label: 'Aged', fg: 'text-plum', bg: 'bg-[#f1e6e9]', dot: '#6b3a4a', desc: 'Over 22 weeks old with weak sell-through' },
}

export function StatusBadge({ status }: { status: InventoryStatus }) {
  const m = STATUS_META[status]
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold', m.bg, m.fg)}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.dot }} />
      {m.label}
    </span>
  )
}

export function Card({ children, className, title, subtitle, action }: { children: ReactNode; className?: string; title?: string; subtitle?: string; action?: ReactNode }) {
  return (
    <section className={cx('card min-w-0 p-6 animate-rise', className)}>
      {(title || action) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-[19px] font-semibold tracking-[-0.01em]">{title}</h2>}
            {subtitle && <p className="mt-1 text-[13px] text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Meter({ value, color = '#1c1a17', track = '#f4f1ec' }: { value: number; color?: string; track?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: track }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <div className="mb-4 h-10 w-10 rounded-full border-2 border-dashed border-faint" />
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
