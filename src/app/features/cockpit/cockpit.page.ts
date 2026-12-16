import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BudgetStore } from '../../shared/domain/budget.store';
import { CockpitBalance } from './ui/cockpit-balance';
import { CockpitConsolidated } from './ui/cockpit-consolidated';
import { CockpitExpenses } from './ui/cockpit-expenses';
import { CockpitFilterBar } from './ui/cockpit-filter-bar';
import { CockpitKpis } from './ui/cockpit-kpis';
import { CockpitMultiYear } from './ui/cockpit-multi-year';

/** Cockpit page: lays out the sections and routes their navigation events. Each section owns its own state. */
@Component({
  selector: 'app-cockpit-page',
  imports: [
    CockpitFilterBar,
    CockpitKpis,
    CockpitConsolidated,
    CockpitBalance,
    CockpitExpenses,
    CockpitMultiYear
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit.page.html'
})
export class CockpitPage {
  readonly budget = inject(BudgetStore);
}
