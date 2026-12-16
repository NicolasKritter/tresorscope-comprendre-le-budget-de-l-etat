import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import {
  formatCount,
  formatEurCompact,
  formatEurFull,
  formatPct
} from '../../shared/ui/formatters';
import { TITRE_CATALOG } from '../../shared/domain/models/expenses';
import type { ReceiptCategoryType } from '../../shared/domain/models/receipts';
import { BudgetStore } from '../../shared/domain/budget.store';
import {
  ExplorerDonutArc,
  missionDonutBuckets,
  receiptCategoryBuckets,
  receiptLineBuckets,
  socialRiskBuckets,
  socialSectorBuckets,
  titreDonutBuckets,
  toDonutArcs
} from './ui/explorer-donut-chart';
import {
  buildMissionTree,
  filterRowsByTitre,
  rowsOfMission,
  searchExpenseRows,
  sumMetric,
  type MissionNode
} from './ui/explorer-expense-tree';
import {
  receiptLineKey,
  searchAllReceipts,
  searchReceipts
} from './ui/explorer-receipt-search';
import {
  buildSocialTree,
  filterSocialRegimes,
  type SocialRiskTreeNode
} from './ui/explorer-social-tree';


import { SocialFinancingPanel } from '../../shared/ui/social-financing-panel';

@Component({
  selector: 'app-explorer-page',
  imports: [MatIconModule, SocialFinancingPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explorer.page.html'
})
export class ExplorerPage {
  readonly budget = inject(BudgetStore);

  readonly activeTab = signal<'depenses' | 'recettes' | 'protection_sociale'>(
    this.budget.preferredExplorerTab()
  );
  readonly searchQuery = signal('');
  readonly selectedTitreFilter = signal<'ALL' | string>('ALL');
  readonly expandedMissions = signal<Set<string>>(new Set());
  readonly expandedProgrammes = signal<Set<string>>(new Set());

  // Social Protection UI State
  readonly socialViewMode = signal<'prestations' | 'regimes'>('prestations');
  readonly socialDonutDimension = signal<'risk' | 'sector'>('risk');
  readonly selectedSocialSector = signal<'ALL' | string>('ALL');
  readonly selectedSocialRiskCode = signal<string | null>(null);
  readonly excludeSocialEtat = signal<boolean>(false);
  readonly hoveredSocialArcKey = signal<string | null>(null);
  readonly expandedSocialRisks = signal<Set<string>>(new Set());
  readonly expandedSocialSubRisks = signal<Set<string>>(new Set());

  // Donut Chart State
  readonly expenseDonutDimension = signal<'mission' | 'titre'>('mission');
  readonly selectedMissionCode = signal<string | null>(null);
  readonly hoveredExpenseArcKey = signal<string | null>(null);

  readonly receiptDonutMode = signal<'category' | 'lines'>('category');
  readonly selectedReceiptLineKey = signal<string | null>(null);
  readonly hoveredReceiptArcKey = signal<string | null>(null);

  readonly budgetTypes: ('BG' | 'CAS' | 'BA' | 'CCF' | 'ALL')[] = ['BG', 'CAS', 'BA', 'CCF', 'ALL'];
  readonly titreOptions = Object.values(TITRE_CATALOG);
  readonly receiptFilterTabs: { id: ReceiptCategoryType | 'ALL'; label: string }[] = [
    { id: 'ALL', label: 'Toutes' },
    { id: 'fiscal', label: 'Recettes fiscales' },
    { id: 'non_fiscal', label: 'Non fiscales' },
    { id: 'psr_ct', label: 'PSR Collectivités' },
    { id: 'psr_ue', label: 'PSR Union européenne' }
  ];

  // Expenses searched without Titre filter (used for Titre donut so all titres stay visible)
  readonly searchedExpenseRows = computed(() =>
    searchExpenseRows(this.budget.activeFilteredExpenses(), this.searchQuery())
  );

  readonly filteredExpenseRows = computed(() =>
    filterRowsByTitre(this.searchedExpenseRows(), this.selectedTitreFilter())
  );

  readonly missionTree = computed<MissionNode[]>(() => buildMissionTree(this.filteredExpenseRows()));


  readonly activeSelectedMissionCode = computed(() => {
    const code = this.selectedMissionCode();
    if (!code) return null;
    return this.missionTree().some((m) => m.code === code) ? code : null;
  });

  readonly displayedMissionTree = computed<MissionNode[]>(() => {
    const tree = this.missionTree();
    const sel = this.activeSelectedMissionCode();
    if (!sel) return tree;
    return tree.filter((m) => m.code === sel);
  });

  readonly treeTotalCp = computed(() =>
    this.displayedMissionTree().reduce((acc, m) => acc + m.cp, 0)
  );
  readonly treeTotalAe = computed(() =>
    this.displayedMissionTree().reduce((acc, m) => acc + m.ae, 0)
  );

  // Expense Donut Computed Properties
  readonly expenseDonutRawTotal = computed(() => {
    const metric = this.budget.activeMetric();
    if (this.expenseDonutDimension() === 'mission') {
      return this.missionTree().reduce(
        (acc, m) => acc + Math.max(0, metric === 'cp' ? m.cp : m.ae),
        0
      );
    }
    return sumMetric(rowsOfMission(this.searchedExpenseRows(), this.activeSelectedMissionCode()), metric);
  });

  readonly expenseDonutArcs = computed<ExplorerDonutArc[]>(() => {
    const metric = this.budget.activeMetric();
    return toDonutArcs(
      this.expenseDonutDimension() === 'mission'
        ? missionDonutBuckets(this.missionTree(), metric)
        : titreDonutBuckets(
          rowsOfMission(this.searchedExpenseRows(), this.activeSelectedMissionCode()),
          metric
        )
    );
  });


  private readonly expenseArcsByKey = computed(
    () => new Map(this.expenseDonutArcs().map((a) => [a.key, a]))
  );

  readonly hoveredExpenseArc = computed(() => {
    const k = this.hoveredExpenseArcKey();
    return k ? (this.expenseArcsByKey().get(k) ?? null) : null;
  });

  readonly selectedExpenseArc = computed(() => {
    const arcs = this.expenseArcsByKey();
    if (this.expenseDonutDimension() === 'mission') {
      const sel = this.activeSelectedMissionCode();
      return sel ? (arcs.get(sel) ?? null) : null;
    }
    const selTitre = this.selectedTitreFilter();
    return selTitre !== 'ALL' ? (arcs.get(selTitre) ?? null) : null;
  });

  readonly expenseDonutCenterArc = computed(
    () => this.hoveredExpenseArc() ?? this.selectedExpenseArc()
  );

  // Receipts Computed Properties
  readonly searchedAllReceipts = computed(() =>
    searchAllReceipts(this.budget.activeDataset()?.recettes ?? [], this.searchQuery())
  );

  readonly filteredReceipts = computed(() =>
    searchReceipts(this.budget.filteredReceiptLines(), this.searchQuery())
  );



  readonly effectiveReceiptDonutMode = computed<'category' | 'lines'>(() =>
    this.budget.selectedReceiptCategory() === 'ALL' ? this.receiptDonutMode() : 'lines'
  );

  readonly receiptDonutArcs = computed<ExplorerDonutArc[]>(() =>
    toDonutArcs(
      this.effectiveReceiptDonutMode() === 'category'
        ? receiptCategoryBuckets(this.searchedAllReceipts(), this.budget.receiptsSummary().categories)
        : receiptLineBuckets(this.filteredReceipts())
    )
  );


  readonly activeSelectedReceiptLineKey = computed(() => {
    if (this.effectiveReceiptDonutMode() !== 'lines') return null;
    const key = this.selectedReceiptLineKey();
    if (!key) return null;
    return this.filteredReceipts().some((r) => receiptLineKey(r) === key) ? key : null;
  });

  readonly displayedReceipts = computed(() => {
    const base = this.filteredReceipts();
    const key = this.activeSelectedReceiptLineKey();
    if (!key) return base;
    return base.filter((r) => receiptLineKey(r) === key);
  });

  readonly displayedReceiptsSum = computed(() =>
    this.displayedReceipts().reduce((acc, r) => acc + r.amount, 0)
  );

  private readonly receiptArcsByKey = computed(
    () => new Map(this.receiptDonutArcs().map((a) => [a.key, a]))
  );

  readonly hoveredReceiptArc = computed(() => {
    const k = this.hoveredReceiptArcKey();
    return k ? (this.receiptArcsByKey().get(k) ?? null) : null;
  });

  readonly selectedReceiptArc = computed(() => {
    const arcs = this.receiptArcsByKey();
    if (this.effectiveReceiptDonutMode() === 'category') {
      const cat = this.budget.selectedReceiptCategory();
      return cat !== 'ALL' ? (arcs.get(cat) ?? null) : null;
    }
    const lineKey = this.activeSelectedReceiptLineKey();
    return lineKey ? (arcs.get(lineKey) ?? null) : null;
  });

  readonly receiptDonutCenterArc = computed(
    () => this.hoveredReceiptArc() ?? this.selectedReceiptArc()
  );

  readonly receiptDonutTotal = computed(() =>
    this.receiptDonutArcs().reduce((acc, a) => acc + a.amount, 0)
  );

  // Donut Center & Highlight Helpers (avoid complex expressions in templates)
  expenseDonutCenterTop(): string {
    const arc = this.expenseDonutCenterArc();
    if (arc) {
      return arc.shortCode === 'OTHER' ? 'Autres' : this.truncateLabel(arc.shortCode, 14);
    }
    return `Total ${this.budget.activeMetric().toUpperCase()}`;
  }

  expenseDonutCenterAmount(): number {
    const arc = this.expenseDonutCenterArc();
    return arc ? arc.amount : this.expenseDonutRawTotal();
  }

  expenseDonutCenterBottom(): string {
    const arc = this.expenseDonutCenterArc();
    if (arc) return this.fmtPct(arc.pct);
    return this.expenseDonutDimension() === 'mission'
      ? `${this.missionTree().length} missions`
      : 'Titres 1 à 7';
  }

  isExpenseArcSelected(key: string): boolean {
    if (this.expenseDonutDimension() === 'mission') {
      return this.activeSelectedMissionCode() === key;
    }
    return this.selectedTitreFilter() === key;
  }

  isExpenseArcHighlighted(key: string): boolean {
    return this.hoveredExpenseArcKey() === key || this.isExpenseArcSelected(key);
  }

  isExpenseArcDimmed(key: string): boolean {
    const hovered = this.hoveredExpenseArcKey();
    if (hovered !== null) return hovered !== key;
    if (this.expenseDonutDimension() === 'mission') {
      const sel = this.activeSelectedMissionCode();
      return sel !== null && sel !== key;
    }
    const selTitre = this.selectedTitreFilter();
    return selTitre !== 'ALL' && selTitre !== key;
  }

  onExpenseArcClick(arc: ExplorerDonutArc): void {
    if (!arc.isClickable) return;
    if (this.expenseDonutDimension() === 'mission') {
      if (this.selectedMissionCode() === arc.key) {
        this.selectedMissionCode.set(null);
      } else {
        this.selectedMissionCode.set(arc.key);
        this.expandedMissions.update((prev) => {
          const next = new Set(prev);
          next.add(arc.key);
          return next;
        });
      }
    } else {
      this.selectedTitreFilter.set(
        this.selectedTitreFilter() === arc.key ? 'ALL' : arc.key
      );
    }
  }

  receiptDonutCenterTop(): string {
    const arc = this.receiptDonutCenterArc();
    if (arc) {
      if (arc.shortCode === 'OTHER') return 'Autres';
      return this.effectiveReceiptDonutMode() === 'category'
        ? this.truncateLabel(arc.label, 16)
        : `Ligne ${arc.shortCode}`;
    }
    return this.effectiveReceiptDonutMode() === 'category' ? 'Total flux' : 'Total filtré';
  }

  receiptDonutCenterAmount(): number {
    const arc = this.receiptDonutCenterArc();
    return arc ? arc.amount : this.receiptDonutTotal();
  }

  receiptDonutCenterBottom(): string {
    const arc = this.receiptDonutCenterArc();
    if (arc) return this.fmtPct(arc.pct);
    return `${this.filteredReceipts().length} lignes`;
  }

  isReceiptArcSelected(key: string): boolean {
    if (this.effectiveReceiptDonutMode() === 'category') {
      return this.budget.selectedReceiptCategory() === key;
    }
    return this.activeSelectedReceiptLineKey() === key;
  }

  isReceiptArcHighlighted(key: string): boolean {
    return this.hoveredReceiptArcKey() === key || this.isReceiptArcSelected(key);
  }

  isReceiptArcDimmed(key: string): boolean {
    const hovered = this.hoveredReceiptArcKey();
    if (hovered !== null) return hovered !== key;
    if (this.effectiveReceiptDonutMode() === 'category') {
      const cat = this.budget.selectedReceiptCategory();
      return cat !== 'ALL' && cat !== key;
    }
    const selLine = this.activeSelectedReceiptLineKey();
    return selLine !== null && selLine !== key;
  }

  onReceiptArcClick(arc: ExplorerDonutArc): void {
    if (!arc.isClickable) return;
    if (this.effectiveReceiptDonutMode() === 'category' && arc.category) {
      this.onReceiptCategoryTab(
        this.budget.selectedReceiptCategory() === arc.category ? 'ALL' : arc.category
      );
    } else {
      this.selectedReceiptLineKey.set(
        this.selectedReceiptLineKey() === arc.key ? null : arc.key
      );
    }
  }

  private truncateLabel(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  // Social Protection Computeds & Controls
  readonly socialTree = computed<SocialRiskTreeNode[]>(() =>
    buildSocialTree(this.budget.socialProtectionSummary(), {
      sector: this.selectedSocialSector(),
      excludeEtat: this.excludeSocialEtat(),
      query: this.searchQuery()
    })
  );



  readonly displayedSocialTree = computed<SocialRiskTreeNode[]>(() => {
    const sel = this.selectedSocialRiskCode();
    const base = this.socialTree();
    if (!sel) return base;
    return base.filter((r) => r.psCode === sel);
  });

  readonly socialTreeTotal = computed(() =>
    this.displayedSocialTree().reduce((acc, r) => acc + r.amount, 0)
  );

  readonly filteredSocialRegimes = computed(() =>
    filterSocialRegimes(this.budget.socialProtectionSummary().regimes, {
      sector: this.selectedSocialSector(),
      excludeEtat: this.excludeSocialEtat(),
      query: this.searchQuery()
    })
  );



  readonly filteredSocialRegimesSum = computed(() =>
    this.filteredSocialRegimes().reduce((acc, r) => acc + r.amount, 0)
  );

  readonly socialDonutArcs = computed<ExplorerDonutArc[]>(() => {
    const sp = this.budget.socialProtectionSummary();
    if (!sp.hasData) return [];
    return toDonutArcs(
      this.socialDonutDimension() === 'risk'
        ? socialRiskBuckets(this.socialTree())
        : socialSectorBuckets(sp.sectors, this.excludeSocialEtat())
    );
  });



  readonly socialDonutTotal = computed(() =>
    this.socialDonutArcs().reduce((acc, a) => acc + a.amount, 0)
  );

  private readonly socialArcsByKey = computed(
    () => new Map(this.socialDonutArcs().map((a) => [a.key, a]))
  );

  readonly hoveredSocialArc = computed(() => {
    const k = this.hoveredSocialArcKey();
    return k ? (this.socialArcsByKey().get(k) ?? null) : null;
  });

  readonly selectedSocialArc = computed(() => {
    const arcs = this.socialArcsByKey();
    if (this.socialDonutDimension() === 'risk') {
      const sel = this.selectedSocialRiskCode();
      return sel ? (arcs.get(sel) ?? null) : null;
    }
    const sec = this.selectedSocialSector();
    return sec !== 'ALL' ? (arcs.get(sec) ?? null) : null;
  });

  readonly socialDonutCenterArc = computed(
    () => this.hoveredSocialArc() ?? this.selectedSocialArc()
  );

  socialDonutCenterTop(): string {
    const arc = this.socialDonutCenterArc();
    if (arc) return this.truncateLabel(arc.label, 16);
    return this.socialDonutDimension() === 'risk' ? 'Protection sociale' : 'Par secteur';
  }

  socialDonutCenterAmount(): number {
    const arc = this.socialDonutCenterArc();
    return arc ? arc.amount : this.socialDonutTotal();
  }

  socialDonutCenterBottom(): string {
    const arc = this.socialDonutCenterArc();
    if (arc) return this.fmtPct(arc.pct);
    return this.socialDonutDimension() === 'risk'
      ? `${this.socialTree().length} risques`
      : `${this.socialDonutArcs().length} secteurs`;
  }

  isSocialArcSelected(key: string): boolean {
    return this.socialDonutDimension() === 'risk'
      ? this.selectedSocialRiskCode() === key
      : this.selectedSocialSector() === key;
  }

  isSocialArcHighlighted(key: string): boolean {
    return this.hoveredSocialArcKey() === key || this.isSocialArcSelected(key);
  }

  isSocialArcDimmed(key: string): boolean {
    const hovered = this.hoveredSocialArcKey();
    if (hovered !== null) return hovered !== key;
    if (this.socialDonutDimension() === 'risk') {
      const sel = this.selectedSocialRiskCode();
      return sel !== null && sel !== key;
    }
    const sec = this.selectedSocialSector();
    return sec !== 'ALL' && sec !== key;
  }

  onSocialArcClick(arc: ExplorerDonutArc): void {
    if (this.socialDonutDimension() === 'risk') {
      if (this.selectedSocialRiskCode() === arc.key) {
        this.selectedSocialRiskCode.set(null);
      } else {
        this.selectedSocialRiskCode.set(arc.key);
        this.expandedSocialRisks.update((prev) => {
          const next = new Set(prev);
          next.add(arc.key);
          return next;
        });
      }
    } else {
      this.selectedSocialSector.set(
        this.selectedSocialSector() === arc.key ? 'ALL' : arc.key
      );
    }
  }

  onSocialSectorSelect(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedSocialSector.set(target.value);
  }

  toggleSocialRisk(code: string): void {
    this.expandedSocialRisks.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isSocialRiskExpanded(code: string): boolean {
    return (
      this.expandedSocialRisks().has(code) ||
      this.selectedSocialRiskCode() === code ||
      this.searchQuery().trim().length > 0
    );
  }

  toggleSocialSubRisk(code: string): void {
    this.expandedSocialSubRisks.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isSocialSubRiskExpanded(code: string): boolean {
    return (
      this.expandedSocialSubRisks().has(code) ||
      this.searchQuery().trim().length > 0
    );
  }

  setActiveTab(tab: 'depenses' | 'recettes' | 'protection_sociale'): void {
    this.activeTab.set(tab);
    this.budget.preferredExplorerTab.set(tab);
    this.hoveredExpenseArcKey.set(null);
    this.hoveredReceiptArcKey.set(null);
    this.hoveredSocialArcKey.set(null);
  }

  setReceiptDonutMode(mode: 'category' | 'lines'): void {
    this.receiptDonutMode.set(mode);
    this.selectedReceiptLineKey.set(null);
    this.hoveredReceiptArcKey.set(null);
  }

  onYearChange(year: number): void {
    this.budget.setYear(year);
    this.selectedMissionCode.set(null);
    this.selectedReceiptLineKey.set(null);
  }

  onBudgetTypeChange(tb: 'BG' | 'CAS' | 'BA' | 'CCF' | 'ALL'): void {
    this.budget.setBudgetType(tb);
    this.selectedMissionCode.set(null);
  }

  onReceiptCategoryTab(cat: ReceiptCategoryType | 'ALL'): void {
    this.budget.selectedReceiptCategory.set(cat);
    this.selectedReceiptLineKey.set(null);
    this.hoveredReceiptArcKey.set(null);
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  onTitreSelect(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedTitreFilter.set(target.value);
  }

  toggleMission(code: string): void {
    this.expandedMissions.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isMissionExpanded(code: string): boolean {
    return (
      this.expandedMissions().has(code) ||
      this.budget.selectedFilterCode() === code ||
      this.activeSelectedMissionCode() === code
    );
  }

  toggleProgramme(code: string): void {
    this.expandedProgrammes.update((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  isProgrammeExpanded(code: string): boolean {
    return this.expandedProgrammes().has(code);
  }

  titreShort(titre: number): string {
    return TITRE_CATALOG[titre]?.shortLabel ?? 'Autre';
  }

  toggleBool = (v: boolean) => !v;

  fmtCompact = formatEurCompact;
  fmtFull = formatEurFull;
  fmtPct = formatPct;
  formatCount = formatCount;
}