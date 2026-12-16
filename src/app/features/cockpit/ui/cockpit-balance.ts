import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { withDonutSlices } from '../../../shared/ui/chart-geometry/donut';
import { buildWaterfallSteps, waterfallGridTicks, waterfallMaxBn } from '../../../shared/ui/chart-geometry/waterfall';
import {
  formatEurCompact,
  formatEurFull,
  formatPct,
  formatSignedPct
} from '../../../shared/ui/formatters';
import type { ReceiptCategoryType } from '../../../shared/domain/models/receipts';
import { BudgetStore } from '../../../shared/domain/budget.store';
import { GamificationStore } from '../../challenges/gamification.store';
import { DonutArc } from './donut-arc';

@Component({
  selector: 'section[app-cockpit-balance]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-balance.html'
})
export class CockpitBalance {
  readonly budget = inject(BudgetStore);
  private readonly gamification = inject(GamificationStore);

  readonly hoveredWaterfallId = signal<string | null>(null);

  readonly topReceiptLines = computed(() => this.budget.filteredReceiptLines().slice(0, 6));

  readonly receiptLineDenominator = computed(() => {
    const cat = this.budget.selectedReceiptCategory();
    const sum = this.budget.receiptsSummary();
    if (cat === 'ALL') return sum.totalGross > 0 ? sum.totalGross : 1;
    const found = sum.categories.find((c) => c.category === cat);
    return found && found.amount > 0 ? found.amount : 1;
  });

  readonly receiptDonutArcs = computed<DonutArc[]>(() =>
    withDonutSlices(
      this.budget.receiptsSummary().categories.map((c) => ({
        category: c.category,
        label: c.label,
        shortLabel: c.shortLabel,
        amount: c.amount,
        color: c.color
      })),
      { radius: 64, gap: 2 }
    )
  );

  readonly waterfallMaxBn = computed(() =>
    waterfallMaxBn(this.budget.receiptsSummary().totalGross, this.budget.budgetTypeTotals().BG.cp)
  );

  readonly waterfallGridTicks = computed(() => waterfallGridTicks(this.waterfallMaxBn()));

  readonly waterfallSteps = computed(() =>
    buildWaterfallSteps(this.budget.receiptsSummary(), this.budget.budgetBalance(), this.waterfallMaxBn())
  );

  readonly hoveredWaterfallStep = computed(() => {
    const id = this.hoveredWaterfallId();
    if (!id) return null;
    return this.waterfallSteps().find((s) => s.id === id) ?? null;
  });

  toggleReceiptCat(cat: ReceiptCategoryType): void {
    if (this.budget.selectedReceiptCategory() === cat) {
      this.budget.selectedReceiptCategory.set('ALL');
    } else {
      this.budget.selectedReceiptCategory.set(cat);
      this.gamification.recordChartDrill();
    }
  }

  receiptLineSharePct(amount: number): number {
    return (amount / this.receiptLineDenominator()) * 100;
  }

  deficitGaugePct(balancePctPib: number): number {
    const absPct = Math.abs(balancePctPib);
    return Math.min(100, Math.max(2, (absPct / 8) * 100));
  }

  fmtCompact = formatEurCompact;
  fmtFull = formatEurFull;
  fmtPct = formatPct;
  fmtSignedPct = formatSignedPct;
}
