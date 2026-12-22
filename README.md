# Threadline — merchandise planning & demand forecasting

A web tool for fashion merchandisers and demand planners: sales reports by every retail cut, inventory risk (stockout, depleting, excess, aged), and a guided forecast studio with multiple models. White, editorial, gallery-style interface.

**Stack:** TanStack Start (React 19), Tailwind CSS 4, custom SVG charts, Netlify Image CDN, deployed on Netlify.

**Run locally:** `pnpm install` then `netlify dev --port 8889` (or `pnpm dev`). Open `/app`.

**Data sources:** The app loads `sales-facts.csv`, `inventory.csv`, `coverage.csv`, the India store master (`stores.csv`), and the generated `store-sku-sales.csv` / `store-sku-inventory.csv` sources from `src/data/`. The store-SKU sources are reproducible estimates allocated from the original category/store/size sales and SKU inventory data; rows are marked estimated. To keep opening and ending inventory sensible, base SKU on-hand in `inventory.csv` is capped at 1.5 months (six weeks) of recent demand (`on_hand ≤ 1.5 × sold_4w`); weeks of cover, sell-through, and status are recalculated from that adjusted balance. Fifteen category/gender/size combinations without a matching source SKU receive synthetic `EST` SKUs so the source totals reconcile. Open-to-buy rows are generated in the app from the store-SKU files; there is no separate OTB input file.

**Store-SKU forecasts and OTB:** Forecast Studio outputs store-SKU-size forecasts at weekly or monthly grain, with a graph to compare forecast cuts. The six-month OTB forecasts each store-SKU sales and unit series first, then joins to the matching store-SKU inventory snapshot. Historical markdown rate is applied to projected net sales. Planned receipts replenish stock to the inventory weeks-of-cover target; BOM/EOM and receipt values use inventory retail prices. The OTB chart can group receipts by size, category, gender, state, city, or store. Opening stock is the first-month BOM; ending stock is the final-month EOM. Sparse series that make the selected model non-finite use the seasonal moving-average baseline, identified in the output.

**Size-level analysis and filters:** Sales facts, inventory variants, Reports, Open-to-buy, and Forecast support product size. India state, city, and store filters are available across applicable screens. Forecast Studio includes store-SKU-size-by-period output with downloadable CSV, including the actual model used, measure, driver-adjusted forecasts, prediction intervals, and estimated-data flag.

**Weekly view:** Monthly CSV sales are allocated to calendar weeks in proportion to the number of days in each month-week overlap. Integer units are allocated so weekly units reconcile exactly to monthly units; monetary amounts use the same day-share allocation. These are estimated weekly buckets, not transaction-level weekly actuals.

**Currency:** Source monetary fields are USD. The interface converts displayed monetary values, including AUR, to INR at the fixed illustrative rate of ₹84 per USD. Compact INR amounts use K, L (lakh), and Cr (crore); unit counts retain K/M abbreviations. This rate is a display assumption, not a live exchange rate.

**Forecast guide:** [Forecasting models and data definitions](./FORECASTING_MODELS_AND_DATA_DEFINITIONS.docx) distinguishes raw inputs, precomputed CSV fields, and runtime calculations; it documents formulas for sell-through, inventory, OTB, sales metrics, weekly allocation, forecast models, backtests, store-SKU estimates, and currency handling.

**Technical architecture:** [Application architecture diagram](./ARCHITECTURE.md) shows the data pipeline, browser UI, business logic, forecasting models, Netlify runtime, and planned backend services.

**Roadmap:** see PLAN.md — next up are a Netlify Database backend and persisted forecasts.
