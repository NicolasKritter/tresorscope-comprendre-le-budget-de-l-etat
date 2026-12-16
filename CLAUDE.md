# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

TrésorScope — an interactive, gamified "cockpit" to explore France's State budget (receipts, expenditures, social-protection accounts) from official open-data CSVs (data.gouv.fr), with a simulator where users tweak the budget and see the deficit impact. UI text is in French. Scaffolded from Google AI Studio (hence `.aistudio/`, `metadata.json`, `GEMINI_API_KEY` in `.env.example`; no Gemini calls exist in the code yet).

## Design

UI rules (tokens, radius scale, borders, copy, page structure) are in `DESIGN.md`; follow it for any template change. Tokens live in `src/styles.css`.

## Commands

Package manager is pnpm (`pnpm-lock.yaml`, also set in `angular.json`).

- `pnpm dev` — dev server on port 3000, host 0.0.0.0 (set `DISABLE_HMR=1` to disable live reload)
- `pnpm start` / `pnpm ng serve` — default Angular dev server
- `pnpm build` — production build (SSR, `outputMode: server`); `pnpm serve:ssr:app` runs `dist/app/server/server.mjs`
- `pnpm lint` — angular-eslint (selectors must use the `app` prefix)
- `pnpm test` — Vitest via `@angular/build:unit-test`; single file: `pnpm test --include src/app/app.spec.ts`. Specs sit next to the module they cover (plus `app.spec.ts` and `views.smoke.spec.ts`). In tests, `process.getBuiltinModule('node:fs')` reads the bundled CSVs (no Node typings).

## Architecture

Angular 21, standalone components, signals, `OnPush` everywhere, Tailwind 4 + Angular Material (icons). Components use external `templateUrl` HTML files next to the `.ts`. Routing uses Angular Router with lazy `loadComponent` routes (`src/app/app.routes.ts`): `''` redirects to `cockpit`, and each feature page (`cockpit`, `explorer`, `challenges`, `sources`) is a top-level route rendered by `<router-outlet>` in `App` (`src/app/app.ts`). `TopBar` navigates with `routerLink`/`routerLinkActive` (`AppView` in `core/layout/top-bar.ts`); `App` records visited views from `NavigationEnd` events. The app-level CSV import modal is opened through `ImportModalStore` (`core/layout/import-modal.store.ts`).

Code is organised in four top-level areas under `src/app/`:

- `core/` — app-wide infrastructure only: `layout/top-bar` (the global app shell) and `storage/` (`idb-storage.ts`, `local-json-storage.ts`, `storage-notices.ts`).
- `shared/domain/` — cross-domain entities and math: `models/` (domain types split by area — app-agnostic budget domain `receipts.ts`, `expenses.ts`, `social-protection.ts` with static catalogs `TITRE_CATALOG`, `SOCIAL_RISK_CATALOG`, `SOCIAL_SECTOR_CATALOG`, `BUDGET_TYPE_INFO`; app-related `dataset.ts`, `simulation.ts`, `gamification.ts`), the central `budget.store.ts`, pure `budget-summaries/` (split by domain: `receipts.ts`, `expenses.ts` incl. balance/pensions/grouping, `social-protection.ts`, `comparison.ts` — plain data in, results out, no Angular/signals/DOM; types e.g. `ReceiptsSummary`, `YearComparisonRow`, `SocialProtectionSummary`, `ConsolidatedBudgetSummary`), plus `pib-input.ts` and `social-financing.ts`. Put new shared calculations there, not in components.
- `shared/ui/` — reusable UI primitives: `chart-geometry/` (generic `donut.ts` layout vs budget-specific `waterfall.ts`), `formatters.ts` (EUR/percent formatting and `normalizeText` / `parseFlexibleDecimal` for French and English number formats — reuse rather than ad-hoc formatting) and `social-financing-panel`.
- `domains/` — vertical slices, each with a `*.page.ts` entry component, `ui/` components and pure `logic/`:
  - `cockpit/` — `cockpit.page.ts` plus six child components in `ui/` (`CockpitFilterBar`, `CockpitKpis`, `CockpitConsolidated`, `CockpitBalance`, `CockpitExpenses`, `CockpitMultiYear`, and the `donut-arc.ts` types).
  - `explorer/` — `explorer.page.ts`; shaping helpers in `ui/` (`explorer-expense-tree.ts`, `explorer-receipt-search.ts`, `explorer-social-tree.ts`, `explorer-donut-chart.ts` — all `DonutBucket` producers), spec in `logic/explorer-model.spec.ts`.
  - `challenges/` — `challenges.page.ts`, `gamification.store.ts`, `ui/budget-simulator`, and `logic/` (simulator tree builders by domain — `simulated-expenses.ts`, `simulated-receipts.ts`, `simulated-social-protection.ts`, `simulated-financing.ts` — plus `simulation-overrides.ts` sparse `key → amount` contract, absent = unchanged, and `simulation-summary.ts` global totals).
  - `sources-import/` — `sources-import.page.ts`, `ui/csv-import-modal`, and `logic/` CSV parsing split by file type: one `CsvFileParser` per format (`recettes.ts`, `depenses.ts`, `protection-sociale.ts`, `financement-ps.ts`), shared plumbing (BOM/delimiter/quoted tokenising, header normalisation, column lookup, number parsing, `CsvParseContext`) in `core-csv-parser.ts`, and the `CSV_FILE_PARSERS` registry + `parseCsv` dispatcher in `csv-parser.ts` (auto-detects file kind from normalized headers, handles BOM, returns `ParsedCsvResult`). To add a format: add its parser file and register it (first match wins, so loose matchers go last).

**Stateful stores** (root-provided) wrap the pure modules in `computed()` and own I/O:

- `BudgetStore` (`shared/domain/budget.store.ts`) — loads the bundled CSVs from `public/assets/aistudio/` (PLF25 receipts, PLF25 expenses by destination, protection-sociale accounts, social financing) plus user-uploaded datasets per year (via `parseCsv`); holds the cockpit filter signals (`selectedYear`, `selectedBudgetType`, `activeMetric`, …) and PIB per year (default `DEFAULT_PIB_2025_EUR`). Its computeds are one-line calls into `budget-summaries/`.
- `GamificationStore` (`domains/challenges/gamification.store.ts`) — ranks, badges, quiz progress; hooks such as `recordViewVisit` are called from the UI. Note `TopBar` (core/layout) and a few cockpit/sources-import components also inject it, so it is not challenged-only in practice.

Persistence is browser-only and every access is guarded with `isPlatformBrowser` because the app is server-rendered:
- Uploaded year datasets → IndexedDB (`core/storage/idb-storage.ts`, db `tresorscope_budget_db`, store `year_datasets` keyed by `year`)
- PIB per year → localStorage `tresorscope_pib_by_year_v1`; gamification → `tresorscope_gamification_v1` via `LocalJsonStorage` (bump the version suffix if you change the stored shape)
- Both are best-effort: failures never throw; they are reported through `StorageNotices` and shown as a banner in `App`.

Cockpit child components each own the UI state and computeds only they use, and they share only `BudgetStore`. Children use **attribute selectors on an existing element** (`<section app-cockpit-kpis class="…">`, selector `section[app-cockpit-kpis]`) so extraction adds no wrapper node and cannot change layout; `eslint.config.js` allows attribute-style component selectors for this. `explorer.page.html` and `budget-simulator.html` are still single templates: their blocks share UI state, so splitting them needs a state service first (and their panels have several root nodes, which attribute selectors can't host). The simulator (`<app-budget-simulator>`) is rendered inside `challenges.page.ts`, not as its own page. `views.smoke.spec.ts` renders every page against the real CSVs in several states; templates are type-checked in the test build, so a renamed member fails the build. Server entry is `src/server.ts` (Express), with `app.routes.server.ts` for SSR route rendering.
