# Threadline — agent notes

Read PLAN.md first for what is done and what remains.

## Architecture
- `src/routes/app.tsx` — layout: `FilterProvider` + `AppShell` (top nav, global filter bar). `/` redirects to `/app`.
- `src/routes/app/*.tsx` — screens: index (overview), sales, inventory, forecast, assortment. Nav also links `/app/otb` and `/app/reports`, which are not built yet.
- `src/data/fixtures.ts` — deterministic seeded stub dataset (35 months of sales facts, styles, coverage, OTB plan, saved reports). Will be replaced by Netlify Database queries with the same shapes.
- `src/lib/analytics.ts` — filtering, TY/LY breakdowns, matrices, formatters. `src/lib/forecast.ts` — real in-browser models (Holt-Winters, SARIMA-lite, decomposition, SMA, seasonal naive, ensemble), backtests, drivers, intervals.
- `src/components/charts.tsx` — SVG LineChart/BarChart/Donut/Sparkline (no chart library). `src/components/ui.tsx` — design primitives; `cdn()` serves `public/img/*` via Netlify Image CDN.

## Conventions
- White background; ink `#1c1a17`, clay accent `#b9532f`; fonts Bricolage Grotesque / Instrument Serif / Manrope (theme tokens in `src/styles.css`).
- Keep RNG seeded so SSR and client match. Browser APIs only in effects.
- Data storage must use Netlify Database; server logic via TanStack server functions.
