import { isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ImportModalStore } from '../../core/layout/import-modal.store';
import {
  formatCount,
  formatEurCompact,
  formatEurSignedCompact,
  formatSignedPct
} from '../../shared/ui/formatters';
import { parsePibDraft, pibToDraft } from '../../shared/domain/pib-input';
import { BudgetStore, DEFAULT_PIB_2025_EUR } from '../../shared/domain/budget.store';

@Component({
  selector: 'app-sources-import-page',
  imports: [MatIconModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sources-import.page.html'
})
export class SourcesImportPage {
  readonly budget = inject(BudgetStore);
  readonly importModal = inject(ImportModalStore);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly defaultPib2025 = DEFAULT_PIB_2025_EUR;

  private readonly pibDrafts = signal<Record<number, string>>({});

  selectYear(year: number): void {
    this.budget.setYear(year);
  }

  getPibInputValue(year: number, pibEur: number | null): string {
    const drafts = this.pibDrafts();
    if (year in drafts) return drafts[year];
    return pibToDraft(pibEur);
  }

  startEditPib(year: number, pibEur: number | null): void {
    if (year in this.pibDrafts()) return;
    this.pibDrafts.update((prev) => ({ ...prev, [year]: pibToDraft(pibEur) }));
  }

  onPibDraftInput(year: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.pibDrafts.update((prev) => ({ ...prev, [year]: raw }));
  }

  async savePib(year: number): Promise<void> {
    const raw = this.pibDrafts()[year];
    if (raw === undefined) return;
    const edit = parsePibDraft(raw);
    if (edit.kind === 'clear') {
      await this.budget.setYearPib(year, null);
    } else if (edit.kind === 'set') {
      await this.budget.setYearPib(year, edit.eur);
    }
    this.pibDrafts.update((prev) => {
      const next = { ...prev };
      delete next[year];
      return next;
    });
  }

  async resetDefault2025(): Promise<void> {
    this.pibDrafts.update((prev) => {
      const next = { ...prev };
      delete next[2025];
      return next;
    });
    await this.budget.setYearPib(2025, DEFAULT_PIB_2025_EUR);
  }

  downloadSample(kind: 'recettes' | 'depenses', targetYear: number): void {
    if (!this.isBrowser) return;
    const csvContent = this.budget.buildSampleCsv(kind, targetYear);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plf${targetYear}-${kind}-modele.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  fmtCompact = formatEurCompact;
  fmtSigned = formatEurSignedCompact;
  fmtSignedPct = formatSignedPct;
  formatCount = formatCount;
}
