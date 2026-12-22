import { Link, useRouterState } from '@tanstack/react-router'
import { Bell, Search, Download, CalendarDays } from 'lucide-react'
import type { ReactNode } from 'react'
import { CATEGORIES, CHANNELS, CITIES, CURRENT_USER, GENDERS, MONTHS, SIZE_OPTIONS, STATES, STORES, USD_TO_INR } from '../data/fixtures'
import { PERIODS, type PeriodKey } from '../lib/analytics'
import { useFilters } from '../lib/filters'
import { ActiveChips, FilterMenu, cx } from './ui'

const NAV = [
  { to: '/app', label: 'Overview' },
  { to: '/app/sales', label: 'Sales' },
  { to: '/app/inventory', label: 'Inventory' },
  { to: '/app/assortment', label: 'Assortment' },
  { to: '/app/forecast', label: 'Forecast' },
  { to: '/app/otb', label: 'Open-to-buy' },
  { to: '/app/reports', label: 'Reports' },
] as const
const STORE_FORMATS = [...new Set(STORES.map((store) => store.format))]
const SEASON_OPTIONS = [
  { value: 'SS', label: 'Spring / Summer' },
  { value: 'AW', label: 'Autumn / Winter' },
]

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link to="/" className={cx('focus-ring flex items-center gap-2 rounded-md', className)}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle cx="13" cy="13" r="12" fill="#1c1a17" />
        <path d="M6 15.5c3-5 5.5 2.5 8.5-2.5s4.5 1.5 5.5 0" stroke="#f6e6de" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="19.6" cy="12.6" r="1.6" fill="#b9532f" />
      </svg>
      <span className="font-display text-[19px] font-semibold tracking-[-0.03em]">
        thread<span className="font-serif text-[21px] font-normal italic text-clay">line</span>
      </span>
    </Link>
  )
}

function GlobalFilters() {
  const { filters, update, reset } = useFilters()
  const chips = [
    ...filters.states.map((v) => ({ label: v, onRemove: () => update({ states: filters.states.filter((x) => x !== v) }) })),
    ...filters.cities.map((v) => ({ label: v, onRemove: () => update({ cities: filters.cities.filter((x) => x !== v) }) })),
    ...filters.channels.map((v) => ({ label: v, onRemove: () => update({ channels: filters.channels.filter((x) => x !== v) }) })),
    ...filters.genders.map((v) => ({ label: v, onRemove: () => update({ genders: filters.genders.filter((x) => x !== v) }) })),
    ...filters.categories.map((v) => ({
      label: CATEGORIES.find((c) => c.id === v)?.name ?? v,
      onRemove: () => update({ categories: filters.categories.filter((x) => x !== v) }),
    })),
    ...filters.stores.map((v) => ({
      label: STORES.find((s) => s.id === v)?.city ?? v,
      onRemove: () => update({ stores: filters.stores.filter((x) => x !== v) }),
    })),
    ...filters.sizes.map((v) => ({
      label: `Size ${v}`,
      onRemove: () => update({ sizes: filters.sizes.filter((x) => x !== v) }),
    })),
    ...filters.months.map((v) => ({
      label: MONTHS[Number(v)]?.label ?? v,
      onRemove: () => update({ months: filters.months.filter((x) => x !== v) }),
    })),
    ...filters.storeFormats.map((v) => ({
      label: `Format ${v}`,
      onRemove: () => update({ storeFormats: filters.storeFormats.filter((x) => x !== v) }),
    })),
    ...filters.seasons.map((v) => ({
      label: SEASON_OPTIONS.find((season) => season.value === v)?.label ?? v,
      onRemove: () => update({ seasons: filters.seasons.filter((x) => x !== v) }),
    })),
  ]
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 rounded-full bg-sand px-3 py-1.5 text-[12px] font-semibold text-ink">Country · India</span>
        <span className="mr-1 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <CalendarDays size={14} /> Period
        </span>
        <FilterMenu
          single
          label="Period"
          options={PERIODS.map((p) => ({ value: p.key, label: p.label, hint: p.hint }))}
          selected={[filters.period]}
          onChange={(v) => update({ period: v[0] as PeriodKey })}
        />
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <FilterMenu label="State" options={STATES.map((state) => ({ value: state, label: state }))} selected={filters.states} onChange={(v) => update({ states: v })} />
        <FilterMenu label="City" options={CITIES.map((city) => ({ value: city, label: city }))} selected={filters.cities} onChange={(v) => update({ cities: v })} />
        <FilterMenu label="Channel" options={CHANNELS.map((r) => ({ value: r, label: r }))} selected={filters.channels} onChange={(v) => update({ channels: v })} />
        <FilterMenu label="Gender" options={GENDERS.map((r) => ({ value: r, label: r }))} selected={filters.genders} onChange={(v) => update({ genders: v })} />
        <FilterMenu
          label="Category"
          options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))}
          selected={filters.categories}
          onChange={(v) => update({ categories: v })}
        />
        <FilterMenu label="Month" options={MONTHS.map((m) => ({ value: String(m.index), label: m.label }))} selected={filters.months} onChange={(v) => update({ months: v })} />
        <FilterMenu
          label="Store"
          options={STORES.map((s) => ({ value: s.id, label: `${s.city} · ${s.name}`, hint: `${s.state} · ${s.format}` }))}
          selected={filters.stores}
          onChange={(v) => update({ stores: v })}
        />
        <FilterMenu label="Store format" options={STORE_FORMATS.map((format) => ({ value: format, label: format }))} selected={filters.storeFormats} onChange={(v) => update({ storeFormats: v })} />
        <FilterMenu label="Season" options={SEASON_OPTIONS} selected={filters.seasons} onChange={(v) => update({ seasons: v })} />
        <FilterMenu label="Size" options={SIZE_OPTIONS.map((size) => ({ value: size, label: size }))} selected={filters.sizes} onChange={(v) => update({ sizes: v })} />
      </div>
      <ActiveChips chips={chips} onClear={reset} />
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname })
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-5 md:px-10">
          <Wordmark />
          <nav aria-label="Primary" className="scrollbar-none hidden flex-1 items-center gap-1 overflow-x-auto lg:flex">
            {NAV.map((n) => {
              const active = n.to === '/app' ? path === '/app' || path === '/app/' : path.startsWith(n.to)
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={cx(
                    'focus-ring whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-semibold transition',
                    active ? 'bg-ink text-white' : 'text-ink-2 hover:bg-line-2',
                  )}
                >
                  {n.label}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <label className="hidden h-9 items-center gap-2 rounded-full bg-line-2 px-3.5 text-[13px] text-muted xl:flex">
              <Search size={14} />
              <input placeholder="Search styles, stores, reports" className="w-52 bg-transparent text-ink placeholder:text-faint focus:outline-none" />
              <kbd className="rounded border border-line bg-white px-1.5 font-mono text-[10px] text-faint">⌘K</kbd>
            </label>
            <button aria-label="Export" className="focus-ring hidden h-9 w-9 items-center justify-center rounded-full border border-line hover:border-ink/30 sm:flex">
              <Download size={15} />
            </button>
            <button aria-label="Notifications" className="focus-ring relative flex h-9 w-9 items-center justify-center rounded-full border border-line hover:border-ink/30">
              <Bell size={15} />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-clay" />
            </button>
            <div className="flex items-center gap-2.5 pl-1">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-clay-soft text-[12px] font-bold text-clay">{CURRENT_USER.initials}</span>
              <span className="hidden leading-tight 2xl:block">
                <span className="block text-[13px] font-semibold">{CURRENT_USER.name}</span>
                <span className="block text-[11.5px] text-muted">{CURRENT_USER.role}</span>
              </span>
            </div>
          </div>
        </div>
        <nav aria-label="Primary mobile" className="scrollbar-none flex gap-1 overflow-x-auto px-5 pb-3 lg:hidden">
          {NAV.map((n) => {
            const active = n.to === '/app' ? path === '/app' || path === '/app/' : path.startsWith(n.to)
            return (
              <Link key={n.to} to={n.to} className={cx('whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold', active ? 'bg-ink text-white' : 'bg-line-2 text-ink-2')}>
                {n.label}
              </Link>
            )
          })}
        </nav>
      </header>
      <div className="border-b border-line bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-3 md:px-10">
          <GlobalFilters />
        </div>
      </div>
      <main className="mx-auto max-w-[1440px] px-5 pb-24 md:px-10">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-[12px] text-faint md:px-10">
          <span>India · Actuals closed through 30 Nov 2026 · Illustrative data · INR at ₹{USD_TO_INR}/USD</span>
          <span>Threadline · Merchandise planning for fashion</span>
        </div>
      </footer>
    </div>
  )
}
