import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  formatCount,
  formatEurCompact,
  formatEurFull,
  formatEurSignedCompact,
  formatPct,
  formatSignedPct as formatSignedPctDecimals,
  formatSignedPtsPib,
  normalizeText,
  parseFlexibleDecimal,
  cachedNormalizedText
} from '../../../shared/ui/formatters';
import { parsePibDraft, pibToDraft } from '../../../shared/domain/pib-input';
import {
  NATURE_FILTER_OPTIONS,
  applyPctToBuckets,
  applyTargetToBuckets,
  buildExpenseBuckets,
  buildMissionNodes,
  buildTitreNodes,
  listModifiedMissions
} from '../logic/simulated-expenses';
import {
  applyPctToFinancingLines,
  buildFinancingLines,
  setFinancingAmount
} from '../logic/simulated-financing';
import { clearKeys } from '../logic/simulation-overrides';
import {
  applyPctToReceiptLines,
  buildReceiptCategories,
  buildReceiptLines,
  setReceiptAmount
} from '../logic/simulated-receipts';
import {
  buildSocialRiskNodes,
  scaleSocialLeaves
} from '../logic/simulated-social-protection';
import {
  computeComparisonBars,
  computeSimSummary
} from '../logic/simulation-summary';
import type { ReceiptCategoryType } from '../../../shared/domain/models/receipts';
import type {
  ExpenseBucket,
  SimFinancingLine,
  SimMissionNode,
  SimProgrammeNode,
  SimReceiptCategoryNode,
  SimReceiptLine,
  SimSocialNode,
  SimTitreNode,
  YearOverrides
} from '../../../shared/domain/models/simulation';
import { EMPTY_OVERRIDES } from '../../../shared/domain/models/simulation';
import { BudgetStore } from '../../../shared/domain/budget.store';
import { GamificationStore } from '../gamification.store';

@Component({
  selector: 'app-budget-simulator',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './budget-simulator.html'
})
export class BudgetSimulator {
  readonly budget = inject(BudgetStore);
  readonly gamification = inject(GamificationStore);

  // Workbench & filter UI state
  readonly activeWorkbenchTab = signal<'depenses' | 'recettes' | 'protection_sociale' | 'changes'>('depenses');
  readonly expenseAxis = signal<'mission' | 'titre'>('mission');
  readonly inputUnit = signal<'md' | 'm'>('md');
  readonly searchQuery = signal('');
  readonly selectedTitreFilter = signal<'ALL' | string>('ALL');
  readonly selectedReceiptCategory = signal<ReceiptCategoryType | 'ALL'>('ALL');
  readonly onlyModifiedFilter = signal(false);
  readonly showZeroReceipts = signal(false);
  readonly expandedMissions = signal<Set<string>>(new Set());
  readonly expandedProgrammes = signal<Set<string>>(new Set());
  readonly expandedSocial = signal<Set<string>>(new Set());

  // Per-year simulation overrides
  private readonly overridesByYear = signal<Record<number, YearOverrides>>({});

  // Active inline text editing state to prevent cursor jumps during live typing
  private readonly editingCell = signal<{ key: string; raw: string } | null>(null);
  private readonly simPibDraft = signal<string | null>(null);

  readonly bulkSteps = [-20, -10, -5, 5, 10, 20];
  readonly natureOptions = NATURE_FILTER_OPTIONS;
  readonly receiptFilterTabs: { id: ReceiptCategoryType | 'ALL'; label: string }[] = [
    { id: 'ALL', label: 'Toutes' },
    { id: 'fiscal', label: 'Recettes fiscales' },
    { id: 'non_fiscal', label: 'Non fiscales' },
    { id: 'psr_ct', label: 'PSR Collectivités' },
    { id: 'psr_ue', label: 'PSR Union européenne' }
  ];

  private readonly normalizedQuery = computed(() => normalizeText(this.searchQuery()));

  readonly activeOverrides = computed<YearOverrides>(() => {
    const yr = this.budget.selectedYear();
    return this.overridesByYear()[yr] ?? EMPTY_OVERRIDES;
  });

  // Per-domain override slices keep an edit in one area from invalidating unrelated trees.
  private readonly expenseOverrides = computed(() => this.activeOverrides().expenseBuckets);
  private readonly receiptOverrides = computed(() => this.activeOverrides().receipts);
  private readonly socialOverrides = computed(() => this.activeOverrides().socialRisks);
  private readonly financingOverrides = computed(() => this.activeOverrides().socialFinancing);

  // 1. Atomic BG expense buckets: (mission, programme, nature), T2 split into salaires / retraites
  readonly allExpenseBuckets = computed<ExpenseBucket[]>(() =>
    buildExpenseBuckets(this.budget.activeDataset()?.depenses ?? [], this.budget.excludeRemboursements())
  );


  readonly filteredBucketsByTitre = computed<ExpenseBucket[]>(() => {
    const tFilter = this.selectedTitreFilter();
    const all = this.allExpenseBuckets();
    if (tFilter === 'ALL') return all;
    return all.filter((b) => b.natureCode === tFilter);
  });

  // 2. Missions -> programmes -> natures, from atomic buckets + overrides
  readonly missionNodes = computed<SimMissionNode[]>(() =>
    buildMissionNodes(this.filteredBucketsByTitre(), this.expenseOverrides())
  );


  readonly totalProgrammesCount = computed(() =>
    this.missionNodes().reduce((acc, m) => acc + m.programmes.length, 0)
  );

  readonly displayedMissions = computed<SimMissionNode[]>(() => {
    const q = this.normalizedQuery();
    const onlyMod = this.onlyModifiedFilter();

    return this.missionNodes().filter((m) => {
      if (onlyMod && !m.isModified) return false;
      if (!q) return true;
      const missionHit = cachedNormalizedText(m, () => `${m.code} ${m.label} ${m.ministere}`).includes(q);
      if (missionHit) return true;
      return m.programmes.some((p) =>
        cachedNormalizedText(p, () => `${p.code} ${p.label}`).includes(q)
      );
    });
  });

  // 3. Titre & nature breakdown (T2 split into salaires vs retraites)
  readonly titreNodes = computed<SimTitreNode[]>(() =>
    buildTitreNodes(this.allExpenseBuckets(), this.expenseOverrides())
  );


  readonly displayedTitres = computed<SimTitreNode[]>(() => {
    const q = this.normalizedQuery();
    const onlyMod = this.onlyModifiedFilter();
    return this.titreNodes().filter((t) => {
      if (onlyMod && !t.isModified) return false;
      if (!q) return true;
      return cachedNormalizedText(t, () => `${t.natureCode} ${t.label} ${t.description}`).includes(q);
    });
  });

  // 4. Receipt lines & categories
  readonly receiptLines = computed<SimReceiptLine[]>(() =>
    buildReceiptLines(this.budget.activeDataset()?.recettes ?? [], this.receiptOverrides())
  );

  readonly receiptCategories = computed<SimReceiptCategoryNode[]>(() =>
    buildReceiptCategories(this.receiptLines(), this.budget.receiptsSummary().categories)
  );


  readonly displayedReceipts = computed<SimReceiptLine[]>(() => {
    const cat = this.selectedReceiptCategory();
    const q = this.normalizedQuery();
    const onlyMod = this.onlyModifiedFilter();
    const showZero = this.showZeroReceipts();

    return this.receiptLines().filter((item) => {
      if (cat !== 'ALL' && item.row.category !== cat) return false;
      if (onlyMod && !item.isModified) return false;
      if (!showZero && !item.isModified && Math.abs(item.baseAmount) < 1) return false;
      if (!q) return true;
      return cachedNormalizedText(item.row, () => `${item.row.code} ${item.row.label} ${item.row.rawType}`).includes(q);
    });
  });

  // 4b. Social protection risks (DREES)
  readonly socialRiskNodes = computed<SimSocialNode[]>(() =>
    buildSocialRiskNodes(this.budget.socialProtectionSummary(), this.socialOverrides(), normalizeText)
  );


  // 4c. Social protection financing sources (resources side)
  readonly financingLines = computed<SimFinancingLine[]>(() =>
    buildFinancingLines(this.budget.socialFinancingSummary(), this.financingOverrides())
  );
  readonly modifiedFinancingLines = computed(() => this.financingLines().filter((l) => l.isModified));

  readonly visibleSocialRows = computed<SimSocialNode[]>(() => {
    const q = this.normalizedQuery();
    const expanded = this.expandedSocial();
    const out: SimSocialNode[] = [];
    const walk = (n: SimSocialNode): void => {
      out.push(n);
      if (n.children.length === 0 || !(q || expanded.has(n.code))) return;
      const selfMatch = !q || n.selfText.includes(q);
      for (const c of n.children) {
        if (q && !selfMatch && !c.searchText.includes(q)) continue;
        walk(c);
      }
    };
    for (const r of this.displayedSocialRisks()) walk(r);
    return out;
  });

  readonly displayedSocialRisks = computed<SimSocialNode[]>(() => {
    const q = this.normalizedQuery();
    const onlyMod = this.onlyModifiedFilter();
    return this.socialRiskNodes().filter((r) => {
      if (onlyMod && !r.isModified) return false;
      if (!q) return true;
      return cachedNormalizedText(r, () => `${r.description} ${r.searchText}`).includes(q);
    });
  });

  // 5. Global simulation totals (coherent with BudgetStore.budgetBalance + consolidated budget)
  readonly simSummary = computed(() =>
    computeSimSummary({
      receiptLines: this.receiptLines(),
      // ALL BG buckets, not narrowed by the Titre UI filter
      allBuckets: this.allExpenseBuckets(),
      expenseOverrides: this.expenseOverrides(),
      rdCp: this.budget.rdTotals().cp,
      excludeRd: this.budget.excludeRemboursements(),
      social: this.budget.socialProtectionSummary(),
      socialRiskNodes: this.socialRiskNodes(),
      financingLines: this.financingLines(),
      pibEur: this.budget.activePibEur()
    })
  );

  readonly comparisonBars = computed(() => computeComparisonBars(this.simSummary()));


  readonly modifiedReceiptLines = computed(() =>
    this.receiptLines().filter((l) => l.isModified)
  );

  // Across ALL BG buckets, ignoring the Titre UI filter, for an accurate change summary
  readonly modifiedMissionsList = computed(() =>
    listModifiedMissions(this.allExpenseBuckets(), this.expenseOverrides())
  );


  readonly modifiedSocialRisksList = computed(() =>
    this.socialRiskNodes().filter((r) => r.isModified)
  );

  readonly modifiedMissionsCount = computed(() => this.modifiedMissionsList().length);
  readonly modifiedReceiptsCount = computed(() => this.modifiedReceiptLines().length);
  readonly modifiedSocialRisksCount = computed(() => this.modifiedSocialRisksList().length);
  readonly modifiedFinancingCount = computed(() => this.modifiedFinancingLines().length);
  readonly totalModifiedCount = computed(
    () =>
      this.modifiedMissionsCount() +
      this.modifiedReceiptsCount() +
      this.modifiedSocialRisksCount() +
      this.modifiedFinancingCount()
  );

  // Mission / Programme Expand Controls
  toggleMission(code: string): void {
    this.expandedMissions.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isMissionExpanded(code: string): boolean {
    return this.expandedMissions().has(code);
  }

  expandAllVisibleMissions(): void {
    this.expandedMissions.set(new Set(this.displayedMissions().map((m) => m.code)));
  }

  collapseAllMissions(): void {
    this.expandedMissions.set(new Set());
    this.expandedProgrammes.set(new Set());
  }

  toggleProgramme(key: string): void {
    this.expandedProgrammes.update((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  isProgrammeExpanded(key: string): boolean {
    return this.expandedProgrammes().has(key);
  }

  // Expense Handlers (Mission, Programme, Bucket, Titre)
  onMissionSlider(m: SimMissionNode, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToBuckets(m.buckets, pct);
  }

  onMissionPctInput(m: SimMissionNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('m-pct:' + m.code, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToBuckets(m.buckets, Math.max(-100, Math.min(500, pct)));
    }
  }

  onMissionAmountInput(m: SimMissionNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('m-amt:' + m.code, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.applyTargetAmountToBuckets(m.buckets, this.unitToEur(val));
    }
  }

  resetMission(m: { buckets: ExpenseBucket[] }): void {
    this.clearBuckets(m.buckets);
  }

  onProgrammeSlider(p: SimProgrammeNode, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToBuckets(p.buckets, pct);
  }

  onProgrammePctInput(p: SimProgrammeNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('p-pct:' + p.key, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToBuckets(p.buckets, Math.max(-100, Math.min(500, pct)));
    }
  }

  onProgrammeAmountInput(p: SimProgrammeNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('p-amt:' + p.key, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.applyTargetAmountToBuckets(p.buckets, this.unitToEur(val));
    }
  }

  resetProgramme(p: SimProgrammeNode): void {
    this.clearBuckets(p.buckets);
  }

  onBucketSlider(bucket: ExpenseBucket, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToBuckets([bucket], pct);
  }

  onBucketPctInput(bucket: ExpenseBucket, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('b-pct:' + bucket.key, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToBuckets([bucket], Math.max(-100, Math.min(500, pct)));
    }
  }

  onBucketAmountInput(bucket: ExpenseBucket, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('b-amt:' + bucket.key, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.applyTargetAmountToBuckets([bucket], this.unitToEur(val));
    }
  }

  resetBucket(bucket: ExpenseBucket): void {
    this.clearBuckets([bucket]);
  }

  onTitreSlider(t: SimTitreNode, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToBuckets(t.buckets, pct);
  }

  onTitrePctInput(t: SimTitreNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('t-pct:' + t.natureCode, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToBuckets(t.buckets, Math.max(-100, Math.min(500, pct)));
    }
  }

  onTitreAmountInput(t: SimTitreNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('t-amt:' + t.natureCode, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.applyTargetAmountToBuckets(t.buckets, this.unitToEur(val));
    }
  }

  resetTitre(t: SimTitreNode): void {
    this.clearBuckets(t.buckets);
  }

  applyBulkToVisibleExpenses(deltaPct: number): void {
    const buckets =
      this.expenseAxis() === 'mission'
        ? this.displayedMissions().flatMap((m) => m.buckets)
        : this.displayedTitres().flatMap((t) => t.buckets);
    this.applyPctToBuckets(buckets, deltaPct);
  }

  resetVisibleExpenses(): void {
    const buckets =
      this.expenseAxis() === 'mission'
        ? this.displayedMissions().flatMap((m) => m.buckets)
        : this.displayedTitres().flatMap((t) => t.buckets);
    this.clearBuckets(buckets);
  }

  // Receipt Handlers (Category & Line)
  onReceiptCategorySlider(cat: SimReceiptCategoryNode, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToReceiptLines(cat.lines, pct);
  }

  resetReceiptCategory(cat: SimReceiptCategoryNode): void {
    this.clearReceiptLines(cat.lines);
  }

  onReceiptSlider(item: SimReceiptLine, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToReceiptLines([item], pct);
  }

  onReceiptPctInput(item: SimReceiptLine, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('r-pct:' + item.key, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToReceiptLines([item], Math.max(-100, Math.min(500, pct)));
    }
  }

  onReceiptAmountInput(item: SimReceiptLine, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('r-amt:' + item.key, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.setReceiptAmount(item.key, item.baseAmount, this.unitToEur(val));
    }
  }

  resetReceiptLine(item: SimReceiptLine): void {
    this.clearReceiptLines([item]);
  }

  applyBulkToVisibleReceipts(deltaPct: number): void {
    this.applyPctToReceiptLines(this.displayedReceipts(), deltaPct);
  }

  resetVisibleReceipts(): void {
    this.clearReceiptLines(this.displayedReceipts());
  }

  // Social financing handlers
  onFinancingAmountInput(line: SimFinancingLine, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('f-amt:' + line.key, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.updateOverrides((cur) => ({
        socialFinancing: setFinancingAmount(cur.socialFinancing ?? {}, line.key, line.baseAmount, this.unitToEur(val))
      }));
    }
  }

  applyBulkToFinancing(deltaPct: number): void {
    this.updateOverrides((cur) => ({
      socialFinancing: applyPctToFinancingLines(cur.socialFinancing ?? {}, this.financingLines(), deltaPct)
    }));
  }

  resetFinancingLine(line: SimFinancingLine): void {
    this.updateOverrides((cur) => ({ socialFinancing: clearKeys(cur.socialFinancing ?? {}, [line.key]) }));
  }

  resetAllFinancing(): void {
    this.updateOverrides(() => ({ socialFinancing: {} }));
  }

  // Social Protection Handlers
  onSocialRiskSlider(risk: SimSocialNode, event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    this.applyPctToSocialRisks([risk], pct);
  }

  onSocialRiskPctInput(risk: SimSocialNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('sp-pct:' + risk.code, raw);
    const pct = parseFlexibleDecimal(raw);
    if (pct !== null) {
      this.applyPctToSocialRisks([risk], Math.max(-100, Math.min(500, pct)));
    }
  }

  onSocialRiskAmountInput(risk: SimSocialNode, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.updateEditingRaw('sp-amt:' + risk.code, raw);
    const val = parseFlexibleDecimal(raw);
    if (val !== null && val >= 0) {
      this.setSocialRiskAmount(risk, this.unitToEur(val));
    }
  }

  resetSocialRisk(risk: SimSocialNode): void {
    this.clearSocialRisks([risk]);
  }

  applyBulkToVisibleSocialRisks(deltaPct: number): void {
    this.applyPctToSocialRisks(this.displayedSocialRisks(), deltaPct);
  }

  resetVisibleSocialRisks(): void {
    this.clearSocialRisks(this.displayedSocialRisks());
  }

  private applyPctToSocialRisks(nodes: SimSocialNode[], pct: number): void {
    if (nodes.length === 0) return;
    this.updateOverrides((cur) => ({
      socialRisks: scaleSocialLeaves(cur.socialRisks ?? {}, nodes, 1 + pct / 100)
    }));
  }

  private setSocialRiskAmount(node: SimSocialNode, targetEur: number): void {
    if (node.baseAmount <= 0) return;
    const factor = Math.max(0, targetEur) / node.baseAmount;
    this.updateOverrides((cur) => ({ socialRisks: scaleSocialLeaves(cur.socialRisks ?? {}, [node], factor) }));
  }

  private clearSocialRisks(nodes: SimSocialNode[]): void {
    const codes = nodes.flatMap((n) => n.leaves.map((l) => l.code));
    this.updateOverrides((cur) => ({ socialRisks: clearKeys(cur.socialRisks ?? {}, codes) }));
  }


  // Social protection expand controls
  toggleSocial(code: string): void {
    this.expandedSocial.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isSocialExpanded(code: string): boolean {
    return this.expandedSocial().has(code);
  }

  expandAllSocial(): void {
    const codes = new Set<string>();
    const walk = (n: SimSocialNode): void => {
      if (n.children.length === 0) return;
      codes.add(n.code);
      n.children.forEach(walk);
    };
    this.displayedSocialRisks().forEach(walk);
    this.expandedSocial.set(codes);
  }

  collapseAllSocial(): void {
    this.expandedSocial.set(new Set());
  }

  resetAll(): void {
    const yr = this.budget.selectedYear();
    this.overridesByYear.update((prev) => {
      const next = { ...prev };
      delete next[yr];
      return next;
    });
    this.editingCell.set(null);
  }

  // Filter Input Handlers
  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  onTitreSelect(event: Event): void {
    this.selectedTitreFilter.set((event.target as HTMLSelectElement).value);
  }

  // Override mutations (the arithmetic lives in core/simulation.ts)
  private updateOverrides(change: (current: YearOverrides) => Partial<YearOverrides>): void {
    const yr = this.budget.selectedYear();
    this.overridesByYear.update((prev) => {
      const current = prev[yr] ?? EMPTY_OVERRIDES;
      return { ...prev, [yr]: { ...current, ...change(current) } };
    });
  }

  private applyPctToBuckets(buckets: ExpenseBucket[], pct: number): void {
    if (buckets.length === 0) return;
    this.updateOverrides((cur) => ({ expenseBuckets: applyPctToBuckets(cur.expenseBuckets, buckets, pct) }));
    this.checkBalancedAchievement();
  }

  private applyTargetAmountToBuckets(buckets: ExpenseBucket[], targetCp: number): void {
    if (buckets.length === 0) return;
    this.updateOverrides((cur) => ({
      expenseBuckets: applyTargetToBuckets(cur.expenseBuckets, buckets, targetCp)
    }));
    this.checkBalancedAchievement();
  }

  private clearBuckets(buckets: ExpenseBucket[]): void {
    this.updateOverrides((cur) => ({
      expenseBuckets: clearKeys(cur.expenseBuckets, buckets.map((b) => b.key))
    }));
  }

  private applyPctToReceiptLines(lines: SimReceiptLine[], pct: number): void {
    if (lines.length === 0) return;
    this.updateOverrides((cur) => ({ receipts: applyPctToReceiptLines(cur.receipts, lines, pct) }));
    this.checkBalancedAchievement();
  }

  private setReceiptAmount(key: string, baseAmount: number, targetEur: number): void {
    this.updateOverrides((cur) => ({ receipts: setReceiptAmount(cur.receipts, key, baseAmount, targetEur) }));
    this.checkBalancedAchievement();
  }

  private clearReceiptLines(lines: SimReceiptLine[]): void {
    this.updateOverrides((cur) => ({ receipts: clearKeys(cur.receipts, lines.map((l) => l.key)) }));
  }


  private checkBalancedAchievement(): void {
    const s = this.simSummary();
    if (s.balance >= 0 && s.baseNetReceipts > 0) {
      this.gamification.recordSimulatorBalanced();
    }
  }

  // Inline Input Editing Helpers
  startEdit(key: string, initialRaw: string): void {
    this.editingCell.set({ key, raw: initialRaw });
  }

  private updateEditingRaw(key: string, raw: string): void {
    this.editingCell.set({ key, raw });
  }

  endEdit(key: string): void {
    if (this.editingCell()?.key === key) {
      this.editingCell.set(null);
    }
  }

  getPctDisplayValue(key: string, pct: number): string {
    const ed = this.editingCell();
    if (ed && ed.key === key) return ed.raw;
    return this.formatEditablePct(pct);
  }

  getAmountDisplayValue(key: string, eurAmount: number): string {
    const ed = this.editingCell();
    if (ed && ed.key === key) return ed.raw;
    return this.formatEditableAmount(eurAmount);
  }

  formatEditablePct(pct: number): string {
    const rounded = Math.round(pct * 10) / 10;
    return String(rounded);
  }

  formatEditableAmount(eurAmount: number): string {
    if (this.inputUnit() === 'md') {
      const md = eurAmount / 1_000_000_000;
      const decimals = md > 0 && md < 1 ? 3 : 2;
      return Number(md.toFixed(decimals)).toString();
    }
    const m = eurAmount / 1_000_000;
    const decimals = m > 0 && m < 10 ? 1 : 0;
    return Number(m.toFixed(decimals)).toString();
  }

  private unitToEur(val: number): number {
    return this.inputUnit() === 'md' ? val * 1_000_000_000 : val * 1_000_000;
  }

  unitLabel(): string {
    return this.inputUnit() === 'md' ? 'Md€' : 'M€';
  }

  clampPct(pct: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Math.round(pct)));
  }

  hasSignificantDelta(deltaEur: number): boolean {
    return Math.abs(deltaEur) >= 1_000;
  }

  fmtSignedPct(pct: number): string {
    const rounded = Math.round(pct * 10) / 10;
    const prefix = rounded > 0 ? '+' : '';
    return `${prefix}${formatPct(rounded)}`;
  }

  fmtSignedFull(value: number): string {
    const prefix = value > 0 ? '+' : '';
    return `${prefix}${formatEurFull(value)}`;
  }

  simPibInputValue(): string {
    return this.simPibDraft() ?? pibToDraft(this.budget.activePibEur());
  }

  startEditSimPib(): void {
    this.simPibDraft.set(pibToDraft(this.budget.activePibEur()));
  }

  onSimPibInput(event: Event): void {
    this.simPibDraft.set((event.target as HTMLInputElement).value);
  }

  commitSimPib(): void {
    const raw = this.simPibDraft();
    if (raw === null) return;
    const edit = parsePibDraft(raw);
    const yr = this.budget.selectedYear();
    if (edit.kind === 'clear') void this.budget.setYearPib(yr, null);
    else if (edit.kind === 'set') void this.budget.setYearPib(yr, edit.eur);
    this.simPibDraft.set(null);
  }

  toggleBool = (v: boolean) => !v;
  fmtCompact = formatEurCompact;
  fmtSigned = formatEurSignedCompact;
  fmtPct = formatPct;
  fmtSignedPct2 = formatSignedPctDecimals;
  fmtSignedPts = formatSignedPtsPib;
  fmtCount = formatCount;
}