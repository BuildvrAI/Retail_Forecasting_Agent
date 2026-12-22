# Threadline technical architecture

```mermaid
flowchart LR
  subgraph Sources["Data layer · source files"]
    Sales["sales-facts.csv<br/>monthly actuals by store, category, gender, size"]
    Inventory["inventory.csv<br/>SKU/size stock and sales snapshot"]
    Coverage["coverage.csv<br/>size × store × category coverage"]
    StoreMaster["stores.csv<br/>India state, city, store, channel"]
    Allocated["store-sku-sales.csv<br/>estimated store/SKU actuals"]
    StoreStock["store-sku-inventory.csv<br/>estimated store/SKU stock"]
    Generator["generate_store_sku_data.py<br/>reproducible allocation"]
    Sales --> Generator
    Inventory --> Generator
    Coverage --> Generator
    StoreMaster --> Generator
    Generator --> Allocated
    Generator --> StoreStock
  end

  subgraph Hosting["Runtime and delivery · Netlify"]
    Netlify["Netlify hosting + CDN"]
    SSR["TanStack Start SSR entry<br/>Netlify server function"]
    Assets["Built app + CSV assets"]
    User((Planner))
    Netlify --> SSR
    Netlify --> Assets
    User --> Netlify
  end

  subgraph Client["Presentation layer · browser"]
    Router["React 19 + TanStack Router"]
    Screens["Overview · Sales · Inventory<br/>Assortment · Forecast · OTB · Reports"]
    Filters["Global filters<br/>state · city · store · category · size · period"]
    Charts["Charts · tables · dashboards"]
    Export["Client-side CSV downloads"]
    Router --> Screens
    Screens --> Filters
    Screens --> Charts
    Screens --> Export
  end

  subgraph DataRuntime["Data loading and in-memory model"]
    Provider["RetailDataProvider<br/>fetches CSV assets; loading/error/retry"]
    Fixtures["fixtures.ts<br/>CSV parsing, validation, dimensions"]
    Weekly["Weekly actual allocation<br/>from monthly source data"]
    Memory["In-memory typed datasets<br/>actuals · inventory · stores · sizes"]
    Provider --> Fixtures --> Weekly --> Memory
  end

  subgraph Logic["Business logic layer · src/lib"]
    Analytics["analytics.ts<br/>filtering · aggregation · retail metrics"]
    OTB["otb-plan.ts<br/>forecast-first OTB and inventory join"]
    Currency["INR display conversion<br/>illustrative fixed rate"]
  end

  subgraph Forecast["Forecasting layer · browser-side statistics"]
    Models["forecast.ts<br/>Holt-Winters · simplified SARIMA<br/>Trend × Season · seasonal moving average<br/>seasonal naive · Ensemble"]
    Backtest["Backtesting<br/>WAPE · MAPE · bias · RMSE"]
    Drivers["Commercial drivers<br/>promo · price · new doors · weather"]
    Bands["Heuristic 80% / 95% intervals"]
    Sparse["Sparse-history guard<br/>seasonal-index stabilization + fallback"]
    Models --> Backtest
    Models --> Drivers --> Bands
    Models --> Sparse
  end

  Assets -->|"CSV URL assets"| Provider
  SSR --> Router
  Assets --> Router
  StoreMaster -->|"bundled dimension metadata"| Fixtures
  Filters --> Analytics
  Filters --> Models
  Memory --> Analytics
  Memory --> OTB
  Memory --> Models
  Analytics --> Charts
  Models --> Charts
  OTB --> Charts
  Models --> OTB
  Analytics --> Currency
  OTB --> Currency
  Currency --> Charts
  Analytics --> Export
  Models --> Export
  OTB --> Export
  Export -->|"forecast / OTB CSV download"| User

  subgraph Planned["Planned · not implemented"]
    API["Server functions / API"]
    DB["Netlify Database<br/>sales · inventory · stores · forecasts"]
    Persist["Persisted forecast versions,<br/>overrides and user accounts"]
    Heavy["Server-side advanced model service<br/>e.g. Prophet / gradient boosting"]
    API --> DB
    API --> Persist
    API --> Heavy
  end

  Client -. "future authenticated data/API calls" .-> API
  Forecast -. "future heavy-model requests" .-> Heavy

  classDef future stroke-dasharray: 6 4,fill:#fbf8f2,stroke:#a79b88,color:#6e6252
  class API,DB,Persist,Heavy future
```

## Current request and data flow

1. Netlify serves the TanStack Start application and its static CSV assets. The SSR function renders the app shell; it is not currently a retail-data API.
2. In the browser, `RetailDataProvider` fetches the five runtime CSV assets in parallel. `fixtures.ts` parses and validates rows, derives weekly buckets, and exposes typed in-memory data. Store metadata is bundled from `stores.csv`.
3. Screens pass global filters into `analytics.ts` for reports, KPI calculations, and charts.
4. `forecast.ts` runs deterministic statistical models in the browser, including backtests, driver adjustments, and planning intervals. It does not call an ML server.
5. OTB generation forecasts each store/SKU history, joins the matching store/SKU inventory row, and calculates planned receipts and BOM/EOM. Forecast and OTB downloads are generated in the browser.
6. Store/SKU sales and inventory inputs are estimated allocations from the base CSVs and are marked as estimated in the data and UI.

## Backend boundary and roadmap

The current app has no persistent application database, user-authenticated API, or server-side forecast service. Forecast publication is a UI workflow rather than persisted storage. The dashed backend components are roadmap items described in [PLAN.md](./PLAN.md), not dependencies required by the current app.

## Implementation references

- [RetailDataProvider.tsx](./src/lib/RetailDataProvider.tsx) — browser CSV load lifecycle.
- [fixtures.ts](./src/data/fixtures.ts) — source dimensions, types, and parsers.
- [analytics.ts](./src/lib/analytics.ts) — filters and reporting calculations.
- [forecast.ts](./src/lib/forecast.ts) — statistical models, backtests, drivers, and intervals.
- [otb-plan.ts](./src/lib/otb-plan.ts) — store/SKU forecast-to-inventory OTB calculation.
- [generate_store_sku_data.py](./scripts/generate_store_sku_data.py) — estimated store/SKU source generation.
