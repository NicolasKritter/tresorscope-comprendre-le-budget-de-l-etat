# Glossary — French CSV terms ↔ English TypeScript models

TrésorScope reads official French open-data CSVs (PLF — *projet de loi de finances*,
and DREES social-protection accounts) and exposes them through English-named
TypeScript domain models. This glossary is the map between the two vocabularies:
every bundled CSV column, what the parser (`src/app/domains/sources-import/logic/`)
does with it, and the model field it lands in (`src/app/shared/domain/models/`).

## Conventions (apply to every file below)

| Rule | Detail |
|---|---|
| Header matching | Headers are normalised with `normalizeText` (`src/app/shared/ui/formatters.ts`): accents stripped (NFD), lower-cased, trimmed — so `Libellé` matches the candidate `libelle`. Columns are then found exact-then-substring (`findColumnIndex` in `core-csv-parser.ts`). |
| Delimiter | Auto-detected from the header line (`;` by default, `,` if commas win); quoted fields are honoured. A leading BOM is stripped. |
| Numbers | CSV cells go through `parseCsvNumeric`: spaces removed, `,` → `.`, `parseFloat`, `0` when unparseable. User-typed numbers (PIB, financing file) use the stricter `parseFlexibleDecimal` (accepts `2 973,4`, `2.973,4`, `2,973.4`…; `null` when invalid). |
| Years | Rounded, then validated (`1990 ≤ year ≤ 2100`); invalid-year rows are skipped with a warning, not an error. |
| Money storage | All model amounts are **plain euros** (`number`). Files that are not in euros are converted at parse time (see each section). |
| Kept in French on purpose | A few field names/opt values stay French because they *are* the source vocabulary: `ExpenseRow.loi`, `ministereCode/Label`, `categorie`, `titre`, `SocialProtectionRow.risque`, `nomRegime`, and the `ParsedCsvResult.kind` tags (`'recettes'`, `'depenses'`, `'protection_sociale'`, `'financement_ps'`) plus `YearBudgetDataset.recettes / depenses / protectionSociale`. |

## The four source files at a glance

| Bundled file (`public/assets/aistudio/`) | Parser | `ParsedCsvResult.kind` | Model rows | `YearBudgetDataset` field |
|---|---|---|---|---|
| `plf25-recettes-du-budget-general_*.csv` | `recettes.ts` | `'recettes'` | `ReceiptRow[]` | `recettes` |
| `plf25-depenses-2025-selon-destination_*.csv` | `depenses.ts` | `'depenses'` | `ExpenseRow[]` | `depenses` |
| `comptes-protection-sociale_*.csv` | `protection-sociale.ts` | `'protection_sociale'` | `SocialProtectionRow[]` | `protectionSociale` (stored separately as `SocialProtectionDatasetEntry.rows`) |
| `recette-asso-2024.csv` (financing of social protection) | `financement-ps.ts` → `parseSocialFinancingCsv` (`shared/domain/social-financing.ts`) | `'financement_ps'` | `SocialFinancingRow[]` | `socialFinancing` (stored separately as `SocialFinancingDatasetEntry.rows`) |

`ParsedCsvResult.totalAmount` is the file total in the model's native metric:
receipts = sum of amounts, dépenses = **CP** total (with `totalAe` alongside),
protection sociale = consolidated root-row total, financement PS = sum of rows.

---

## 1. Recettes → `ReceiptRow` (`shared/domain/models/receipts.ts`)

Official PLF “Recettes du budget général” file (`;`-separated, amounts already in euros).

| CSV column (normalised candidates) | TypeScript field | Notes |
|---|---|---|
| `Année` (`annee`, `exercice`) | `year: number` | Rounded; invalid years skipped. |
| `Type de recettes` (`type de recettes`, `type`) | `rawType: string` **and** derived `category` | `rawType` keeps the verbatim French label. `category` is classified by `classifyReceiptType` (table below). |
| `Code Ligne Recettes` (`code ligne recettes`, `code`) | `code: string` | Trailing `.0` stripped (`"1303.0"` → `"1303"`). |
| `Libellé` (`libelle`) | `label: string` | Falls back to `` `Ligne ${code}` `` when empty. **Required** column. |
| `Montant Recettes PLF` (`montant recettes plf`, `montant`) | `amount: number` | Euros, as-is. **Required** column. |

### `Type de recettes` → `ReceiptCategoryType`

Matching is done on the accent-stripped, lower-cased label, **in this order**:

| French `rawType` in the bundled file | `category` | Meaning |
|---|---|---|
| `Recettes fiscales` | `'fiscal'` | Tax revenue (default/fallback for anything unrecognised). |
| `Recettes non fiscales` | `'non_fiscal'` | Non-tax revenue (contains `non fiscale`). |
| `Prélèvements sur les recettes de l'État au profit des collectivités territoriales` | `'psr_ct'` | Levies on State revenue transferred to local authorities (contains `collectivite`). |
| `Prélèvement sur les recettes de l'État au profit de l'Union européenne` | `'psr_ue'` | Levies on State revenue transferred to the EU (contains `union europeenne` / `europeen`; checked first). |

### Derived summary (`ReceiptsSummary`, `shared/domain/budget-summaries/receipts.ts`)

| Field | French concept |
|---|---|
| `fiscalGross` / `nonFiscal` | Recettes fiscales brutes / non fiscales |
| `totalGross` | `fiscalGross + nonFiscal` |
| `psrCollectivites`, `psrEurope`, `totalPsr` | PSR (*prélèvements sur recettes*) — deductions, so `isDeduction: true` in `ReceiptCategorySummary` |
| `netGeneralBeforeRd` | `totalGross − totalPsr` (“before RD”, see §2) |

---

## 2. Dépenses → `ExpenseRow` (`shared/domain/models/expenses.ts`)

Official PLF “Dépenses 2025 selon destination” file (`;`-separated, euros).
The hierarchy is **mission → programme → action → sous-action** (the French
programme-budgeting breakdown, grouped by `ministère`).

| CSV column (normalised candidates) | TypeScript field | Notes |
|---|---|---|
| `exercice` (`exercice`, `annee`) | `year: number` | **Required.** Invalid years skipped. |
| `loi` | `loi: string` | Kept in French; defaults to `'PLF'` when the column/cell is absent. |
| `typeBudget` | `rawTypeBudget: string` **and** `typeBudget: BudgetTypeCode` | Raw value upper-cased into `rawTypeBudget`; normalised to `BG \| BA \| CAS \| CCF`, anything else → `'OTHER'`. **Required.** |
| `ministere` | `ministereCode: string` | Field name stays French. |
| `libelle ministere` | `ministereLabel: string` | Defaults to `'Non précisé'`. |
| `mission` | `missionCode: string` | |
| `libelle mission` | `missionLabel: string` | **Required** (row identity depends on it). |
| `programme` | `programmeCode: string` | |
| `libelle programme` | `programmeLabel: string` | |
| `action` | `actionCode: string` | Exact column match wins over `libelle action`. |
| `libelle action` | `actionLabel: string` | |
| `sous-action` / `sous action` | `sousActionCode: string` | |
| `libelle sous action` | `sousActionLabel: string` | |
| `categorie` | `categorie: string` | Kept as a **string** (e.g. `"22"`, `"62"`); never converted to a number. |
| `titre` | `titre: number` | Rounded; kept only if `1 ≤ titre ≤ 7`, otherwise `0` (“hors catalogue” sentinel — `0` is not a real titre). |
| `autorisation engagement` | `ae: number` | *Autorisations d'engagement* — commitment authorisations. Optional column (0 if absent). |
| `credit de paiement` | `cp: number` | *Crédits de paiement* — payment appropriations. **Required**; `ParsedCsvResult.totalAmount` = Σ `cp`, `totalAe` = Σ `ae`. |

### Budget-type codes (`typeBudget` → `BudgetTypeInfo` labels)

| Code | French | English reading |
|---|---|---|
| `BG` | Budget Général | General budget (core State budget) |
| `CAS` | Comptes d'Affectation Spéciale | Special assignment accounts (earmarked revenue) |
| `BA` | Budgets Annexes | Ancillary budgets |
| `CCF` | Comptes de Concours Financiers | Financial-assistance accounts (loans/advances) |
| `OTHER` | *(any other raw value)* | Unrecognised budget type — excluded from typed totals |
| `ALL` (`BudgetScope` only) | Périmètre consolidé | Consolidated scope: `BG + CAS + BA + CCF`. A filter value, never a CSV value. |

### Titres (`titre` → `TITRE_CATALOG`)

| `titre` | Label (short) |
|---|---|
| 1 | Dotations des pouvoirs publics (public powers) |
| 2 | Dépenses de personnel (staff costs) |
| 3 | Dépenses de fonctionnement (operating) |
| 4 | Charges de la dette de l'État (debt interest) |
| 5 | Dépenses d'investissement (investment) |
| 6 | Dépenses d'intervention (interventions & transfers) |
| 7 | Opérations financières (financial operations) |

### Derived vocabulary

| TypeScript | French |
|---|---|
| `Metric = 'ae' \| 'cp'` | The AE/CP switch (`activeMetric` in `BudgetStore`) |
| `GroupDimension = 'mission' \| 'ministere' \| 'titre'` | Grouping axis for expense charts |
| `rdCp`, `excludeRd`, mission code `'RD'` | **RD** = *remboursements et dégrèvements* (refunds & reliefs). `sumRd` totals BG rows whose `missionCode === 'RD'`; balances can exclude them so receipts and expenses stay comparable. |
| `BudgetBalance.balance` | **Solde** = net receipts − BG expenses (negative = *déficit*) |
| `coveragePct` | Receipts as % of expenses |

---

## 3. Protection sociale → `SocialProtectionRow` (`shared/domain/models/social-protection.ts`)

DREES “Comptes de la protection sociale” file (`,`-separated;
amounts in **millions of euros** in the CSV, × 1 000 000 at parse time).

| CSV column | TypeScript field | Notes |
|---|---|---|
| `annee` (`annee`, `exercice`) | `year: number` | |
| `ps_niveau` | `psLevel: number` | Benefit (PS) tree level: `0` = aggregate, `1` = risk/detail. **Required.** |
| `ps_code` | `psCode: string` | e.g. `E11-1`, `E11-2` (see risk table). **Required.** |
| `ps_lib` | `psLabel: string` | Benefit label. |
| `risque` | `risque: string` | Kept **verbatim in French** (`SANTÉ`, `VIEILLESSE-SURVIE`, …); used only as a fallback label. The coded risk key is `psCode`. |
| `nom_regime` | `nomRegime: string` | Scheme/regime name; the État breakdown keys off substrings of it (`agent…`, `imp…`, else social intervention). |
| `si_niveau` | `siLevel: number` | Institutional-sector (SI) tree level. **Required.** |
| `si_code` | `siCode: string` | e.g. `S13111` (État), `S13141` (Sécurité sociale). **Required.** |
| `si_nom` | `siLabel: string` | Sector label. |
| `val` | `amount: number` | **M€ × 1 000 000 → euros.** **Required.** |

Row levels drive every total (root = `psLevel 0, siLevel 0`; risks =
`psLevel 1, siLevel 0`; sectors = `psLevel 0, siLevel 1`; regimes = `psLevel 0, siLevel 2`).

### Risks (`psCode` → `SOCIAL_RISK_CATALOG`)

| `psCode` | `risque` (CSV) | Label (short) |
|---|---|---|
| `E11-1` | `SANTÉ` | Santé & Invalidité (health) |
| `E11-2` | `VIEILLESSE-SURVIE` | Vieillesse & Retraites (old age / pensions) |
| `E11-3` | `FAMILLE` | Famille (family) |
| `E11-4` | `EMPLOI` | Emploi & Chômage (employment) |
| `E11-5` | `LOGEMENT` | Logement — APL (housing) |
| `E11-6` | `PAUVRETÉ-EXCLUSION SOCIALE` | Pauvreté & Exclusion (poverty) |

### Sectors (`siCode` → `SOCIAL_SECTOR_CATALOG`, `SocialSphere`)

| `siCode` | `si_nom` (CSV) | `sphere` | Reading |
|---|---|---|---|
| `S13111` | État | `'etat'` | The State — the overlap with the PLF budget, neutralised in consolidation (`etatShareTotal`, `netExclEtatTotal`, `etatOverlapS13111`) |
| `S13141` | Régime général de la Sécurité sociale | `'secu_public'` | Social security (general + supplementary regimes) |
| `S13142`, `S1313`, `S13112` | Autres organismes…, Administrations publiques locales, ODAC | `'secu_public'` | Other public sector |
| `S12_OA`, `S15`, `S11_S12A`, `S12_FP` | Organismes d'assurance, ISBLSM, … | `'prive_asso'` | Private / non-profit sector |

Unknown `siCode`s fall back to `sphere: 'secu_public'` with the CSV label.

---

## 4. Financement de la protection sociale → `SocialFinancingRow`

Summary file (`nom;valeur;`, amounts in **billions of euros / Md€**, × 1 000 000 000
at parse time). It has **no year column**: rows are parsed with `year: 0` and the
year is supplied by the user at import (the bundled file is tagged 2024).

| CSV column | TypeScript field | Notes |
|---|---|---|
| `nom` | `label: string` | Verbatim French source name (e.g. `Impôts et cotisations sociales`, `Recette de production`, `Revenus de la propriété`, `Autres transferts (dont concours financiers de l'État)`). |
| `valeur` | `amount: number` | **Md€ × 1e9 → euros.** |

Derived: `SocialFinancingSummary.sources[].includesEtat` is true when the
accent-stripped label contains `etat` — such rows are neutralised in the
consolidated resources total so State money is not double-counted.

---

## 5. PIB → `pibEur` (not a CSV term — user-supplied GDP)

**PIB** = *produit intérieur brut* = **GDP** (gross domestic product).
PIB appears in **no CSV file**; it is entered by the user (or defaulted) purely
as the denominator for “% of GDP” ratios.

| French / UI term | TypeScript | Notes |
|---|---|---|
| PIB nominal (for year Y) | `pibEur: number`, stored per year in `BudgetStore.pibByYear: Record<year, number>` (euros) and `YearBudgetDataset.pibEur?` | Persisted to localStorage key `tresorscope_pib_by_year_v1`. |
| PIB (en Md€) — the input boxes | `PibEdit` in `shared/domain/pib-input.ts` | Users type **billions (Md€)**; `parsePibDraft` → `{kind:'set', eur: Md€ × 1e9}` / `{kind:'clear'}` (empty) / `{kind:'ignore'}` (invalid). `pibToDraft(pibEur)` renders Md€ with one decimal, `''` when unset. |
| PIB 2025 par défaut | `DEFAULT_PIB_2025_EUR = 2_973_000_000_000` (2 973 Md€) | Seeded for 2025 only; other years start unset (`null`). |
| PIB non renseigné | `pibEur: null` / `activePibEur() === null` | All `*PctPib` ratios are then `null` and the UI shows the “not provided” hint instead of a %. |
| X % du PIB / Solde / PIB | `*PctPib = (amountEur / pibEur) × 100` | Computed in `budget-summaries/` (`balancePctPib`, `receiptsPctPib`, `expensesPctPib`, `deficitPctPib`, `netReceiptsPctPib`, `bgCpGrossPctPib`, `bgCpExclRdPctPib`, `consolidatedPctPib`, `plfPctPib`, `socialTotalPctPib`, `socialNetPctPib`, `consolidatedBalancePctPib`) and via `BudgetStore.pctOfPib(amount, year?)`. Signed variants display as `pt de PIB` (points of GDP, `formatSignedPtsPib`). |

Precedence when several PIB values exist for a year (most recent write wins):
user-entered `pibByYear` for the year → dataset's own `pibEur` → (2025 only)
`DEFAULT_PIB_2025_EUR`.

---

## 6. Quick reverse index (English → French)

| English (TypeScript) | French (CSV / UI) |
|---|---|
| `ReceiptRow` / receipts | Recettes |
| `ExpenseRow` / expenses | Dépenses |
| `ae` / `cp` | Autorisations d'engagement / Crédits de paiement |
| `balance` | Solde |
| deficit (`deficit`, `deficitPctPib`) | Déficit |
| `pibEur`, `*PctPib` | PIB (produit intérieur brut), % du PIB |
| `year` | Année / Exercice |
| `label` | Libellé |
| `amount` | Montant / Valeur (`val` for protection sociale) |
| `code` (receipt line) | Code Ligne Recettes |
| `category: 'fiscal' \| 'non_fiscal'` | Recettes fiscales / non fiscales |
| `titre`, `categorie`, `loi`, `ministere*` | *(kept in French)* |
| `SocialProtectionRow.risque` | Risque *(kept in French)* |
| `etat` (sphere / `S13111`) | État |
| `Md€` in UI inputs | Milliards d'euros (billions) |
| `M€` in the DREES CSV | Millions d'euros |
