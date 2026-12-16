import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { POPULATION_FRANCE } from '../../../shared/domain/budget-summaries/comparison';
import {
  formatCount,
  formatEurCompact,
  formatEurFull,
  formatEurSignedCompact,
  formatPct,
  formatSignedPct
} from '../../../shared/ui/formatters';
import { BudgetStore } from '../../../shared/domain/budget.store';

@Component({
  selector: 'section[app-cockpit-kpis]',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-kpis.html'
})
export class CockpitKpis {
  readonly budget = inject(BudgetStore);

  readonly activeTotalExpense = this.budget.activeTotalExpense;
  readonly activeExpensePctPib = computed(() => this.budget.pctOfPib(this.activeTotalExpense()));
  readonly perCapitaExpense = computed(() => this.activeTotalExpense() / POPULATION_FRANCE);

  fmtCompact = formatEurCompact;
  fmtFull = formatEurFull;
  fmtPct = formatPct;
  fmtSigned = formatEurSignedCompact;
  fmtSignedPct = formatSignedPct;
  formatCount = formatCount;
}
