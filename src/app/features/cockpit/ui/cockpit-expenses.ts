import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { topProgrammes, type GroupedExpenseItem } from '../../../shared/domain/budget-summaries/expenses';
import { withDonutSlices } from '../../../shared/ui/chart-geometry/donut';
import {
  formatEurCompact,
  formatPct
} from '../../../shared/ui/formatters';
import { BudgetStore } from '../../../shared/domain/budget.store';
import { GamificationStore } from '../../challenges/gamification.store';
import { GenericDonutArc } from './donut-arc';

@Component({
  selector: 'section[app-cockpit-expenses]',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-expenses.html'
})
export class CockpitExpenses {
  readonly budget = inject(BudgetStore);
  private readonly gamification = inject(GamificationStore);

  readonly showAllBars = signal(false);
  readonly expenseChartMode = signal<'bars' | 'donut'>('bars');
  readonly titreChartMode = signal<'bars' | 'donut'>('bars');
  readonly hoveredExpenseArcCode = signal<string | null>(null);
  readonly hoveredTitreArcCode = signal<string | null>(null);

  readonly activeTotalExpense = this.budget.activeTotalExpense;

  readonly visibleGroupedItems = computed(() => {
    const all = this.budget.groupedExpenses();
    return this.showAllBars() ? all : all.slice(0, 10);
  });

  readonly selectedFilterLabel = computed(() => {
    const code = this.budget.selectedFilterCode();
    if (!code) return null;
    const found = this.budget.groupedExpenses().find((g) => g.code === code);
    return found ? `${found.code} — ${found.label}` : code;
  });

  readonly topProgrammes = computed(() =>
    topProgrammes(this.budget.activeFilteredExpenses(), this.budget.activeMetric(), 6).map((item) => ({
      ...item,
      sharePct: 0,
      color: '#1D4ED8'
    }))
  );

  readonly expenseDonutArcs = computed<GenericDonutArc[]>(() => {
    const items = this.budget.groupedExpenses();
    const metric = this.budget.activeMetric();
    const amountOf = (item: GroupedExpenseItem) => Math.max(0, metric === 'cp' ? item.cp : item.ae);
    const rest = items.slice(8);

    const buckets = items.slice(0, 8).map((item) => ({
      code: item.code,
      label: item.label,
      amount: amountOf(item),
      color: item.color,
      isClickable: true
    }));

    const restAmount = rest.reduce((acc, item) => acc + amountOf(item), 0);
    if (restAmount > 0) {
      buckets.push({
        code: 'OTHER',
        label: `Autres (${rest.length} postes)`,
        amount: restAmount,
        color: '#94A3B8',
        isClickable: false
      });
    }

    return withDonutSlices(buckets, { radius: 74, gap: 2 });
  });

  readonly hoveredExpenseArc = computed(() => {
    const code = this.hoveredExpenseArcCode();
    if (!code) return null;
    return this.expenseDonutArcs().find((a) => a.code === code) ?? null;
  });

  readonly titreFilteredTotal = computed(() => {
    const metric = this.budget.activeMetric();
    return this.budget
      .titreBreakdown()
      .reduce((acc, t) => acc + Math.max(0, metric === 'cp' ? t.cp : t.ae), 0);
  });

  readonly titreDonutArcs = computed<GenericDonutArc[]>(() => {
    const metric = this.budget.activeMetric();
    return withDonutSlices(
      this.budget.titreBreakdown().map((t) => ({
        code: t.code,
        label: t.label,
        amount: Math.max(0, metric === 'cp' ? t.cp : t.ae),
        color: t.color,
        isClickable: false
      })),
      { radius: 64, gap: 1.5 }
    );
  });

  readonly hoveredTitreArc = computed(() => {
    const code = this.hoveredTitreArcCode();
    if (!code) return null;
    return this.titreDonutArcs().find((a) => a.code === code) ?? null;
  });

  selectDimension(dim: 'mission' | 'ministere' | 'titre'): void {
    this.budget.setGroupByDimension(dim);
    if (dim === 'titre') {
      this.gamification.recordTitreInspection();
    }
  }

  onBarClick(item: GroupedExpenseItem): void {
    this.budget.toggleFilterCode(item.code);
    this.gamification.recordChartDrill();
  }

  onExpenseArcClick(arc: GenericDonutArc): void {
    if (!arc.isClickable) return;
    this.budget.toggleFilterCode(arc.code);
    this.gamification.recordChartDrill();
  }

  titreCenterLabel(code: string): string {
    if (code === '2-ACT') return 'T2 Activité';
    if (code === '2-RET') return 'T2 Retraites';
    return `Titre ${code}`;
  }

  metricVal(item: GroupedExpenseItem): number {
    return this.budget.activeMetric() === 'cp' ? item.cp : item.ae;
  }

  barRelativeWidth(item: GroupedExpenseItem): number {
    const first = this.budget.groupedExpenses()[0];
    if (!first) return 0;
    const maxVal = this.metricVal(first);
    if (maxVal <= 0) return 0;
    return Math.max(2, (this.metricVal(item) / maxVal) * 100);
  }

  fmtCompact = formatEurCompact;
  fmtPct = formatPct;
}
