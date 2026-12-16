# TrésorScope — cockpit du budget de l'État

Interactive cockpit to explore France's State budget (receipts, expenditures, social-protection accounts) from official open data (data.gouv.fr), with a simulator: change the budget and see the effect on the deficit. The UI is in French.

## Run it

Requires Node and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev          # dev server on http://localhost:3000 (DISABLE_HMR=1 disables live reload)
pnpm test         # Vitest; one file: pnpm test --include src/app/shared/ui/formatters.spec.ts
pnpm lint
pnpm build        # production build (SSR)
pnpm serve:ssr:app
```

`GEMINI_API_KEY` in `.env.example` comes from the AI Studio scaffold; nothing in the code calls Gemini yet.

## How the code is organised

Angular 21, standalone components, signals, `OnPush`, Tailwind 4. Angular Router serves four lazy-loaded routes: cockpit, explorer, challenges (which hosts the simulator) and sources.

| Layer | Where | Rule |
|---|---|---|
| Infrastructure | `src/app/core/` — `layout/top-bar`, `storage/` (`idb-storage`, `local-json-storage`, `storage-notices`) | Global app shell and browser persistence only. |
| Shared domain | `src/app/shared/domain/` — `models/`, `budget.store`, `budget-summaries/`, `pib-input`, `social-financing` | Cross-domain entities and pure math. No Angular, signals or DOM in the summaries. Plain arrays in, results out. Unit-tested. |
| Shared UI | `src/app/shared/ui/` — `chart-geometry/`, `formatters`, `social-financing-panel` | Reusable UI primitives, SVG/canvas geometry and number formatting. |
| Vertical slices | `src/app/domains/` — `cockpit/`, `explorer/`, `challenges/` (incl. `gamification.store`, simulator `logic/`), `sources-import/` (incl. CSV `logic/`) | One `*.page.ts` per slice with `ui/` components and pure `logic/`; templates, UI state (selection, hover, expansion) and thin handlers. |

Data: three bundled CSVs in `public/assets/aistudio/` (PLF25 receipts, PLF25 expenses by destination, social-protection accounts). Users can import more years from the UI.

## Persistence

Everything is browser-only and guarded for SSR.

- Imported year datasets: IndexedDB (`tresorscope_budget_db`).
- GDP (PIB) per year: localStorage `tresorscope_pib_by_year_v1`. Gamification: `tresorscope_gamification_v1`. Bump the version suffix when the stored shape changes.
- Storage is best-effort: when a write fails (quota, private mode) the app keeps working in memory and shows a warning banner.

## Number formats

Use `src/app/shared/ui/formatters.ts` for all display and parsing of amounts and percentages. `parseFlexibleDecimal` accepts `2973.4`, `2 973,4`, `1.234,56` and `1,234.56`.
