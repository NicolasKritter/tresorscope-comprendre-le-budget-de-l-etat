import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { formatEurCompact, formatEurSignedCompact, formatPct } from './formatters';
import { BudgetStore } from '../domain/budget.store';

/** Financing of social protection vs. benefits paid, for the selected year. */
@Component({
  selector: 'section[app-social-financing-panel]',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './social-financing-panel.html'
})
export class SocialFinancingPanel {
  readonly budget = inject(BudgetStore);

  fmtCompact = formatEurCompact;
  fmtSigned = formatEurSignedCompact;
  fmtPct = formatPct;

  readonly palette = ['#0F766E', '#0369A1', '#7C3AED', '#B45309', '#BE123C'];
}
