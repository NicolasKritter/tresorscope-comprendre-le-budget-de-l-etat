import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import {
  formatEurCompact
} from '../../../shared/ui/formatters';
import { parsePibDraft, pibToDraft } from '../../../shared/domain/pib-input';
import { BUDGET_TYPE_INFO } from '../../../shared/domain/models/expenses';
import { BudgetStore } from '../../../shared/domain/budget.store';

@Component({
  selector: 'section[app-cockpit-filter-bar]',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-filter-bar.html'
})
export class CockpitFilterBar {
  readonly budget = inject(BudgetStore);

  readonly isMethodologyExpanded = signal(false);

  private readonly cockpitPibDraft = signal<string | null>(null);

  readonly budgetTypes: ('BG' | 'CAS' | 'BA' | 'CCF' | 'ALL')[] = ['BG', 'CAS', 'BA', 'CCF', 'ALL'];
  readonly budgetTypeInfo = BUDGET_TYPE_INFO;

  toggleRd(): void {
    this.budget.excludeRemboursements.update((v) => !v);
  }

  openSocialExplorer(): void {
    this.budget.preferredExplorerTab.set('protection_sociale');
  }

  cockpitPibInputValue(): string {
    return this.cockpitPibDraft() ?? pibToDraft(this.budget.activePibEur());
  }

  startEditCockpitPib(): void {
    this.cockpitPibDraft.set(pibToDraft(this.budget.activePibEur()));
  }

  onCockpitPibInput(event: Event): void {
    this.cockpitPibDraft.set((event.target as HTMLInputElement).value);
  }

  commitCockpitPib(): void {
    const raw = this.cockpitPibDraft();
    if (raw === null) return;
    const edit = parsePibDraft(raw);
    const yr = this.budget.selectedYear();
    if (edit.kind === 'clear') void this.budget.setYearPib(yr, null);
    else if (edit.kind === 'set') void this.budget.setYearPib(yr, edit.eur);
    this.cockpitPibDraft.set(null);
  }

  fmtCompact = formatEurCompact;
}
