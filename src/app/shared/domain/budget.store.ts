import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { BudgetSource } from './budget-source';
import {
  compareYears,
  consolidateBudget
} from './budget-summaries/comparison';
import {
  breakdownByNature,
  computeBudgetBalance,
  filterByDimensionCode,
  groupExpenses,
  scopeExpenses,
  sumByBudgetType,
  sumExpenses,
  sumRd,
  summarizePensions,
  type GroupDimension,
  type GroupedExpenseItem,
  type Metric
} from './budget-summaries/expenses';
import {
  filterReceiptLines,
  summarizeReceipts
} from './budget-summaries/receipts';
import {
  pickSocialProtectionEntry,
  summarizeSocialProtection,
  type SocialProtectionDatasetEntry
} from './budget-summaries/social-protection';
import type { ParsedCsvResult, SocialFinancingDatasetEntry, YearBudgetDataset } from './models/dataset';
import type { BudgetScope, ExpenseRow } from './models/expenses';
import type { ReceiptCategoryType, ReceiptRow } from './models/receipts';
import { DEFAULT_PIB_2024_EUR, DEFAULT_PIB_2025_EUR, hydrateBudgetState } from './hydrate-datasets';
import { pickSocialFinancingEntry, summarizeSocialFinancing } from './social-financing';




export { DEFAULT_PIB_2024_EUR, DEFAULT_PIB_2025_EUR };

@Injectable({
  providedIn: 'root'
})
export class BudgetStore {
  private readonly source = inject(BudgetSource);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly datasets = signal<Map<number, YearBudgetDataset>>(new Map());
  readonly socialProtectionByYear = signal<Map<number, SocialProtectionDatasetEntry>>(new Map());
  readonly socialFinancingByYear = signal<Map<number, SocialFinancingDatasetEntry>>(new Map());
  private bundledSocialFinancing: SocialFinancingDatasetEntry | null = null;
  readonly pibByYear = signal<Record<number, number>>({
    2024: DEFAULT_PIB_2024_EUR,
    2025: DEFAULT_PIB_2025_EUR
  });
  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);

  // Global Cockpit Filters
  readonly selectedYear = signal<number>(2025);
  readonly selectedBudgetType = signal<BudgetScope>('BG');
  readonly excludeRemboursements = signal<boolean>(true);
  readonly activeMetric = signal<Metric>('cp');
  readonly groupByDimension = signal<GroupDimension>('mission');

  // Interactive Drill-down Cross-Filters
  readonly selectedFilterCode = signal<string | null>(null);
  readonly selectedReceiptCategory = signal<ReceiptCategoryType | 'ALL'>('ALL');
  readonly preferredExplorerTab = signal<'depenses' | 'recettes' | 'protection_sociale'>('depenses');

  readonly activePibEur = computed<number | null>(() => {
    const val = this.pibByYear()[this.selectedYear()];
    return typeof val === 'number' && val > 0 ? val : null;
  });

  readonly availableYears = computed<number[]>(() =>
    Array.from(this.datasets().keys()).sort((a, b) => a - b)
  );

  readonly datasetList = computed<YearBudgetDataset[]>(() =>
    this.availableYears()
      .map((y) => this.datasets().get(y))
      .filter((d): d is YearBudgetDataset => Boolean(d))
  );

  readonly activeDataset = computed<YearBudgetDataset | null>(() => {
    const map = this.datasets();
    const yr = this.selectedYear();
    return map.get(yr) ?? this.datasetList()[0] ?? null;
  });

  readonly receiptsSummary = computed(() => summarizeReceipts(this.activeDataset()?.recettes ?? []));

  readonly filteredReceiptLines = computed<ReceiptRow[]>(() =>
    filterReceiptLines(this.activeDataset()?.recettes ?? [], this.selectedReceiptCategory())
  );

  readonly budgetTypeTotals = computed(() => sumByBudgetType(this.activeDataset()?.depenses ?? []));

  readonly rdTotals = computed(() => sumRd(this.activeDataset()?.depenses ?? []));

  readonly scopedExpenses = computed<ExpenseRow[]>(() =>
    scopeExpenses(
      this.activeDataset()?.depenses ?? [],
      this.selectedBudgetType(),
      this.excludeRemboursements()
    )
  );

  readonly activeFilteredExpenses = computed<ExpenseRow[]>(() => {
    const rows = this.scopedExpenses();
    return filterByDimensionCode(rows, this.groupByDimension(), this.selectedFilterCode()) as ExpenseRow[];
  });

  readonly expenseTotals = computed(() => sumExpenses(this.scopedExpenses()));

  /** Scoped expense total for the active metric (CP or AE). */
  readonly activeTotalExpense = computed(() =>
    this.activeMetric() === 'cp' ? this.expenseTotals().cp : this.expenseTotals().ae
  );

  // Coherent Budget Général balance: Recettes Nettes (adjusted for RD if RD excluded) - Dépenses BG
  readonly budgetBalance = computed(() =>
    computeBudgetBalance({
      receipts: this.receiptsSummary(),
      rd: this.rdTotals(),
      bgGrossCp: this.budgetTypeTotals().BG.cp,
      excludeRd: this.excludeRemboursements(),
      pibEur: this.activePibEur()
    })
  );

  readonly pensionSummary = computed(() => summarizePensions(this.activeDataset()?.depenses ?? []));

  readonly groupedExpenses = computed<GroupedExpenseItem[]>(() =>
    groupExpenses(this.scopedExpenses(), this.groupByDimension(), this.activeMetric())
  );

  readonly titreBreakdown = computed<GroupedExpenseItem[]>(() =>
    breakdownByNature(this.activeFilteredExpenses(), this.activeMetric())
  );

  readonly yearComparisons = computed(() => compareYears(this.datasetList(), this.pibByYear()));

  readonly activeSocialProtectionEntry = computed<SocialProtectionDatasetEntry | null>(() =>
    pickSocialProtectionEntry(this.socialProtectionByYear(), this.selectedYear())
  );

  readonly socialProtectionYears = computed<number[]>(() =>
    Array.from(this.socialProtectionByYear().keys()).sort((a, b) => a - b)
  );

  readonly socialProtectionSummary = computed(() =>
    summarizeSocialProtection(this.activeSocialProtectionEntry(), this.selectedYear())
  );

  readonly activeSocialFinancingEntry = computed<SocialFinancingDatasetEntry | null>(() =>
    pickSocialFinancingEntry(this.socialFinancingByYear(), this.selectedYear())
  );

  readonly socialFinancingSummary = computed(() =>
    summarizeSocialFinancing(this.activeSocialFinancingEntry(), this.selectedYear())
  );

  /** Financing resources minus benefits paid (both all-regimes), when both are loaded. */
  readonly socialFinancingBalance = computed(() => {
    const fin = this.socialFinancingSummary();
    const sp = this.socialProtectionSummary();
    if (!fin.hasData || !sp.hasData) return null;
    return {
      resources: fin.total,
      benefits: sp.totalAllRegimes,
      gap: fin.total - sp.totalAllRegimes,
      coveragePct: sp.totalAllRegimes > 0 ? (fin.total / sp.totalAllRegimes) * 100 : 0,
      isYearAligned: fin.year === sp.referenceYear
    };
  });

  readonly consolidatedBudgetSummary = computed(() =>
    consolidateBudget({
      social: this.socialProtectionSummary(),
      plfYear: this.selectedYear(),
      scope: this.selectedBudgetType(),
      plfExpenses: this.expenseTotals().cp,
      plfReceiptsNet: this.budgetBalance().comparableReceipts,
      pibEur: this.activePibEur(),
      financing: this.socialFinancingSummary()
    })
  );


  constructor() {
    if (this.isBrowser) {
      void this.initialize();
    }
  }

  async initialize(): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);

    try {
      const [raw, uploaded] = await Promise.all([
        this.source.fetchBundled(),
        this.source.loadUploadedDatasets()
      ]);
      const state = hydrateBudgetState(raw, uploaded, this.source.loadPibMap());

      this.bundledSocialFinancing = state.bundledSocialFinancing;
      this.pibByYear.set(state.pibByYear);
      this.socialProtectionByYear.set(state.socialProtectionByYear);
      this.socialFinancingByYear.set(state.socialFinancingByYear);
      this.datasets.set(state.datasets);
      if (!state.datasets.has(this.selectedYear())) {
        this.selectedYear.set(2025);
      }
    } catch (err) {
      this.loadError.set(
        err instanceof Error ? err.message : 'Erreur lors du chargement des données budgétaires.'
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  async importParsedCsv(
    parsed: ParsedCsvResult,
    fileName: string,
    pibByYearInput?: Record<number, number | null>
  ): Promise<number[]> {
    const nowIso = new Date().toISOString();
    const map = new Map(this.datasets());
    const spMap = new Map(this.socialProtectionByYear());
    const sfMap = new Map(this.socialFinancingByYear());
    const nextPibMap = { ...this.pibByYear() };
    const affectedYears: number[] = [];

    for (const year of parsed.detectedYears) {
      affectedYears.push(year);
      const existing = map.get(year);

      const suppliedPib = pibByYearInput?.[year];
      let resolvedPib: number | undefined = existing?.pibEur ?? nextPibMap[year];
      if (suppliedPib !== undefined) {
        if (suppliedPib !== null && suppliedPib > 0) {
          resolvedPib = suppliedPib;
          nextPibMap[year] = suppliedPib;
        } else if (suppliedPib === null && !(year in nextPibMap)) {
          resolvedPib = undefined;
        }
      }

      if (parsed.kind === 'financement_ps') {
        const rows = (parsed.socialFinancing ?? []).filter((r) => r.year === year);
        const entry: SocialFinancingDatasetEntry = {
          year,
          sourceType: 'uploaded',
          fileName,
          updatedAt: nowIso,
          rows
        };
        sfMap.set(year, entry);
        // Keep the stored dataset lean: never copy the bundled CSV rows into IndexedDB.
        const keep = existing?.sourceType === 'uploaded' ? existing : undefined;
        const prior = keep ?? (await this.source.loadUploadedDatasets()).find((d) => d.year === year);
        await this.source.saveDataset({
          ...(prior ?? { year, sourceType: 'uploaded' as const, recettes: [], depenses: [] }),
          pibEur: resolvedPib ?? prior?.pibEur,
          ...this.financingFields(entry)
        });
        continue;
      }

      if (parsed.kind === 'protection_sociale') {
        const spRows = (parsed.protectionSociale ?? []).filter((r) => r.year === year);
        spMap.set(year, {
          year,
          sourceType: 'uploaded',
          fileName,
          updatedAt: nowIso,
          rows: spRows
        });
        const nextDataset: YearBudgetDataset = {
          year,
          sourceType: existing?.sourceType === 'bundled' && year === 2025 ? 'bundled' : 'uploaded',
          pibEur: resolvedPib,
          recettesFileName: existing?.recettesFileName,
          depensesFileName: existing?.depensesFileName,
          protectionSocialeFileName: fileName,
          recettesUpdatedAt: existing?.recettesUpdatedAt,
          depensesUpdatedAt: existing?.depensesUpdatedAt,
          protectionSocialeUpdatedAt: nowIso,
          recettes: existing?.recettes ?? [],
          depenses: existing?.depenses ?? [],
          protectionSociale: spRows,
          ...this.financingFields(sfMap.get(year))
        };
        if (existing) {
          map.set(year, nextDataset);
        }
        await this.source.saveDataset(nextDataset);
        continue;
      }

      const nextRecettes =
        parsed.kind === 'recettes'
          ? (parsed.recettes ?? []).filter((r) => r.year === year)
          : (existing?.recettes ?? []);
      const nextDepenses =
        parsed.kind === 'depenses'
          ? (parsed.depenses ?? []).filter((d) => d.year === year)
          : (existing?.depenses ?? []);

      const nextDataset: YearBudgetDataset = {
        year,
        sourceType: existing?.sourceType === 'bundled' && year === 2025 ? 'bundled' : 'uploaded',
        pibEur: resolvedPib,
        recettesFileName:
          parsed.kind === 'recettes' ? fileName : existing?.recettesFileName,
        depensesFileName:
          parsed.kind === 'depenses' ? fileName : existing?.depensesFileName,
        protectionSocialeFileName: existing?.protectionSocialeFileName,
        recettesUpdatedAt:
          parsed.kind === 'recettes' ? nowIso : existing?.recettesUpdatedAt,
        depensesUpdatedAt:
          parsed.kind === 'depenses' ? nowIso : existing?.depensesUpdatedAt,
        protectionSocialeUpdatedAt: existing?.protectionSocialeUpdatedAt,
        recettes: nextRecettes,
        depenses: nextDepenses,
        protectionSociale: existing?.protectionSociale,
        ...this.financingFields(sfMap.get(year))
      };

      map.set(year, nextDataset);
      await this.source.saveDataset(nextDataset);
    }

    this.pibByYear.set(nextPibMap);
    this.source.savePibMap(nextPibMap);
    this.socialProtectionByYear.set(spMap);
    this.socialFinancingByYear.set(sfMap);
    this.datasets.set(map);
    if (affectedYears.length > 0 && parsed.kind !== 'protection_sociale' && parsed.kind !== 'financement_ps') {
      this.selectedYear.set(affectedYears[affectedYears.length - 1]);
      this.selectedFilterCode.set(null);
    }
    return affectedYears;
  }

  async setYearPib(year: number, pibEur: number | null): Promise<void> {
    const nextPibMap = { ...this.pibByYear() };
    if (pibEur !== null && pibEur > 0) {
      nextPibMap[year] = pibEur;
    } else {
      delete nextPibMap[year];
    }
    this.pibByYear.set(nextPibMap);
    this.source.savePibMap(nextPibMap);

    const existing = this.datasets().get(year);
    if (existing) {
      const updated: YearBudgetDataset = {
        ...existing,
        pibEur: pibEur !== null && pibEur > 0 ? pibEur : undefined
      };
      const nextDatasets = new Map(this.datasets());
      nextDatasets.set(year, updated);
      this.datasets.set(nextDatasets);
      if (existing.sourceType === 'uploaded') {
        await this.source.saveDataset(updated);
      }
    }
  }

  pctOfPib(amountEur: number, year?: number): number | null {
    const targetYear = year ?? this.selectedYear();
    const pib = this.pibByYear()[targetYear];
    if (!pib || pib <= 0) return null;
    return (amountEur / pib) * 100;
  }

  private financingFields(
    entry: SocialFinancingDatasetEntry | undefined
  ): Pick<YearBudgetDataset, 'socialFinancing' | 'socialFinancingFileName' | 'socialFinancingUpdatedAt'> {
    if (!entry || entry.sourceType !== 'uploaded') return {};
    return {
      socialFinancing: entry.rows,
      socialFinancingFileName: entry.fileName,
      socialFinancingUpdatedAt: entry.updatedAt
    };
  }

  async removeSocialFinancing(year: number): Promise<void> {
    const entry = this.socialFinancingByYear().get(year);
    if (!entry || entry.sourceType === 'bundled') return;

    const next = new Map(this.socialFinancingByYear());
    next.delete(year);
    if (this.bundledSocialFinancing?.year === year) next.set(year, this.bundledSocialFinancing);
    this.socialFinancingByYear.set(next);

    const stored = (await this.source.loadUploadedDatasets()).find((d) => d.year === year);
    if (!stored) return;
    const { socialFinancing, socialFinancingFileName, socialFinancingUpdatedAt, ...rest } = stored;
    void socialFinancing;
    void socialFinancingFileName;
    void socialFinancingUpdatedAt;
    const isEmpty = rest.recettes.length === 0 && rest.depenses.length === 0 && !rest.protectionSociale?.length;
    if (isEmpty) await this.source.deleteDataset(year);
    else await this.source.saveDataset(rest);
  }

  async removeUploadedYear(year: number): Promise<void> {
    const current = this.datasets().get(year);
    if (!current || current.sourceType === 'bundled') return;

    await this.source.deleteDataset(year);
    const map = new Map(this.datasets());
    map.delete(year);
    this.datasets.set(map);

    if (this.socialFinancingByYear().get(year)?.sourceType === 'uploaded') {
      const sfMap = new Map(this.socialFinancingByYear());
      sfMap.delete(year);
      if (this.bundledSocialFinancing?.year === year) sfMap.set(year, this.bundledSocialFinancing);
      this.socialFinancingByYear.set(sfMap);
    }

    const nextPibMap = { ...this.pibByYear() };
    delete nextPibMap[year];
    this.pibByYear.set(nextPibMap);
    this.source.savePibMap(nextPibMap);

    if (this.selectedYear() === year) {
      const years = this.availableYears();
      this.selectedYear.set(years[0] ?? 2025);
      this.selectedFilterCode.set(null);
    }
  }

  setYear(year: number): void {
    this.selectedYear.set(year);
    this.selectedFilterCode.set(null);
  }

  setBudgetType(tb: 'ALL' | 'BG' | 'CAS' | 'BA' | 'CCF'): void {
    this.selectedBudgetType.set(tb);
    this.selectedFilterCode.set(null);
  }

  setGroupByDimension(dim: 'mission' | 'ministere' | 'titre'): void {
    this.groupByDimension.set(dim);
    this.selectedFilterCode.set(null);
  }

  toggleFilterCode(code: string | null): void {
    if (this.selectedFilterCode() === code) {
      this.selectedFilterCode.set(null);
    } else {
      this.selectedFilterCode.set(code);
    }
  }

  buildSampleCsv(kind: 'recettes' | 'depenses', targetYear: number): string {
    const base = this.datasets().get(2025);
    if (kind === 'recettes') {
      const header = 'Année;Type de recettes;Code Ligne Recettes;Libellé;Montant Recettes PLF';
      const sourceRows = base?.recettes ?? [];
      const lines = sourceRows.map((r) => {
        const factor = 1.032;
        const val = (r.amount * factor).toFixed(1);
        return [
          targetYear,
          this.escapeCsvField(r.rawType),
          this.escapeCsvField(`${r.code}.0`),
          this.escapeCsvField(r.label),
          val
        ].join(';');
      });
      return '\uFEFF' + [header, ...lines].join('\r\n');
    }

    const header =
      'exercice;loi;typeBudget;ministere;libelle ministere;mission;libelle mission;programme;libelle programme;action;libelle action;sous-action;libelle sous action;categorie;titre;autorisation engagement;credit de paiement';
    const sourceRows = base?.depenses ?? [];
    const lines = sourceRows.map((d) => {
      const factor = 1.028;
      const ae = (d.ae * factor).toFixed(1);
      const cp = (d.cp * factor).toFixed(1);
      return [
        targetYear,
        this.escapeCsvField(d.loi),
        this.escapeCsvField(d.rawTypeBudget || d.typeBudget),
        this.escapeCsvField(d.ministereCode),
        this.escapeCsvField(d.ministereLabel),
        this.escapeCsvField(d.missionCode),
        this.escapeCsvField(d.missionLabel),
        this.escapeCsvField(d.programmeCode),
        this.escapeCsvField(d.programmeLabel),
        this.escapeCsvField(d.actionCode),
        this.escapeCsvField(d.actionLabel),
        this.escapeCsvField(d.sousActionCode),
        this.escapeCsvField(d.sousActionLabel),
        this.escapeCsvField(d.categorie),
        d.titre,
        ae,
        cp
      ].join(';');
    });
    return '\uFEFF' + [header, ...lines].join('\r\n');
  }

  private escapeCsvField(val: string): string {
    // Neutralise spreadsheet formula injection (leading =, +, -, @, tab or CR).
    const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
    if (/[;"\r\n]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  }
}
