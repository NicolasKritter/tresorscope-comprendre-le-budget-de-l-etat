import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ImportModalStore } from '../../../core/layout/import-modal.store';
import {
  formatEurCompact,
  formatEurSignedCompact,
  formatPct,
  formatSignedPct
} from '../../../shared/ui/formatters';
import { BUDGET_TYPE_INFO } from '../../../shared/domain/models/expenses';
import { BudgetStore } from '../../../shared/domain/budget.store';

@Component({
  selector: 'section[app-cockpit-multi-year]',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-multi-year.html'
})
export class CockpitMultiYear {
  readonly budget = inject(BudgetStore);
  readonly importModal = inject(ImportModalStore);

  readonly perimeterList: ('BG' | 'CAS' | 'BA' | 'CCF')[] = ['BG', 'CAS', 'BA', 'CCF'];
  readonly budgetTypeInfo = BUDGET_TYPE_INFO;

  readonly multiYearMax = computed(() => {
    let max = 1;
    for (const r of this.budget.yearComparisons()) {
      if (r.netReceipts > max) max = r.netReceipts;
      if (r.bgCpGross > max) max = r.bgCpGross;
    }
    return max;
  });

  multiYearBarPct(value: number): number {
    return value > 0 ? Math.max(3, (value / this.multiYearMax()) * 100) : 0;
  }

  fmtCompact = formatEurCompact;
  fmtPct = formatPct;
  fmtSigned = formatEurSignedCompact;
  fmtSignedPct = formatSignedPct;
}
