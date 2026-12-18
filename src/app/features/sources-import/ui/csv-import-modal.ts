import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { parseCsv } from '../logic/csv-parser';
import { MAX_CSV_BYTES, csvFailure } from '../logic/core-csv-parser';
import { formatCount, formatEurCompact, formatPct, parseFlexibleDecimal } from '../../../shared/ui/formatters';
import type { ParsedCsvResult } from '../../../shared/domain/models/dataset';
import { BudgetStore, DEFAULT_PIB_2024_EUR, DEFAULT_PIB_2025_EUR } from '../../../shared/domain/budget.store';
import { GamificationStore } from '../../challenges/gamification.store';

@Component({
  selector: 'app-csv-import-modal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './csv-import-modal.html'
})
export class CsvImportModal {
  private readonly budget = inject(BudgetStore);
  private readonly gamification = inject(GamificationStore);

  readonly closed = output<void>();

  readonly isDragging = signal(false);
  readonly selectedFileName = signal('');
  readonly parsedPreview = signal<ParsedCsvResult | null>(null);
  readonly pibDrafts = signal<Record<number, string | undefined>>({});
  readonly isImporting = signal(false);
  readonly importDoneMessage = signal<string | null>(null);

  readonly hasInvalidPib = computed(() => {
    const preview = this.parsedPreview();
    if (!preview) return false;
    const drafts = this.pibDrafts();
    for (const yr of preview.detectedYears) {
      const raw = (drafts[yr] ?? '').trim();
      if (!raw) continue;
      const num = parseFlexibleDecimal(raw);
      if (num === null || num <= 0) return true;
    }
    return false;
  });

  /** The financing CSV has no year column: the user types it. */
  readonly financingYearDraft = signal('');
  readonly financingYear = computed<number | null>(() => {
    const raw = this.financingYearDraft().trim();
    if (!/^\d{4}$/.test(raw)) return null;
    const year = Number(raw);
    return year >= 1990 && year <= 2100 ? year : null;
  });

  readonly canConfirmImport = computed(() => {
    const p = this.parsedPreview();
    if (!p || p.errors.length > 0) return false;
    if (p.kind === 'financement_ps') return this.financingYear() !== null;
    return p.detectedYears.length > 0 && !this.hasInvalidPib();
  });

  readonly pibPreviewByYear = computed<Record<number, { error: string | null; share: string | null }>>(() => {
    const preview = this.parsedPreview();
    if (!preview) return {};
    const drafts = this.pibDrafts();
    const result: Record<number, { error: string | null; share: string | null }> = {};

    for (const year of preview.detectedYears) {
      const raw = (drafts[year] ?? '').trim();
      if (!raw) {
        result[year] = { error: null, share: null };
        continue;
      }
      const pibMd = parseFlexibleDecimal(raw);
      if (pibMd === null || pibMd <= 0) {
        result[year] = {
          error: `Veuillez entrer un montant de PIB positif en Md€ pour ${year}.`,
          share: null
        };
        continue;
      }

      if (preview.errors.length > 0) {
        result[year] = { error: null, share: null };
        continue;
      }

      const pibEur = pibMd * 1_000_000_000;
      const yearAmount = this.computeYearAmount(preview, year);
      result[year] = {
        error: null,
        share: yearAmount > 0 ? formatPct((yearAmount / pibEur) * 100, 1) : null
      };
    }

    return result;
  });

  onFinancingYearInput(event: Event): void {
    this.financingYearDraft.set((event.target as HTMLInputElement).value);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.readFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void this.readFile(file);
    }
  }

  onPibInput(year: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.pibDrafts.update((prev) => ({ ...prev, [year]: raw }));
  }

  private computeYearAmount(preview: ParsedCsvResult, year: number): number {
    if (preview.kind === 'recettes' && preview.recettes) {
      return preview.recettes
        .filter((r) => r.year === year && (r.category === 'fiscal' || r.category === 'non_fiscal'))
        .reduce((acc, r) => acc + r.amount, 0);
    }
    if (preview.kind === 'depenses' && preview.depenses) {
      return preview.depenses
        .filter((d) => d.year === year && d.typeBudget === 'BG')
        .reduce((acc, d) => acc + d.cp, 0);
    }
    if (preview.kind === 'protection_sociale' && preview.protectionSociale) {
      const root = preview.protectionSociale.find(
        (r) => r.year === year && r.psLevel === 0 && r.siLevel === 0
      );
      return (
        root?.amount ??
        preview.protectionSociale
          .filter((r) => r.year === year && r.psLevel === 1 && r.siLevel === 0)
          .reduce((acc, r) => acc + r.amount, 0)
      );
    }
    return 0;
  }

  private readSequence = 0;

  private async readFile(file: File): Promise<void> {
    const sequence = ++this.readSequence;
    this.importDoneMessage.set(null);
    this.selectedFileName.set(file.name);
    this.pibDrafts.set({});
    this.financingYearDraft.set('');

    if (file.size > MAX_CSV_BYTES) {
      this.parsedPreview.set(
        csvFailure('recettes', ['Le fichier dépasse la taille maximale autorisée (10 Mo).'])
      );
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      if (sequence === this.readSequence) {
        this.parsedPreview.set(csvFailure('recettes', ['Impossible de lire le fichier sélectionné.']));
      }
      return;
    }
    // Ignore a stale read if another file was selected while this one was loading.
    if (sequence !== this.readSequence) return;

    const parsed = parseCsv(text, { fileName: file.name });
    this.parsedPreview.set(parsed);

    if (parsed.errors.length === 0 && parsed.kind !== 'financement_ps') {
      const existingPibMap = this.budget.pibByYear();
      const nextDrafts: Record<number, string> = {};
      for (const yr of parsed.detectedYears) {
        const known = existingPibMap[yr] ?? (yr === 2025 ? DEFAULT_PIB_2025_EUR : yr === 2024 ? DEFAULT_PIB_2024_EUR : undefined);
        nextDrafts[yr] = known && known > 0 ? String(Math.round((known / 1_000_000_000) * 10) / 10) : '';
      }
      this.pibDrafts.set(nextDrafts);
    }
  }

  async confirmImport(): Promise<void> {
    let parsed = this.parsedPreview();
    if (!parsed || parsed.errors.length > 0 || !this.canConfirmImport()) return;

    if (parsed.kind === 'financement_ps') {
      const year = this.financingYear();
      if (year === null) return;
      parsed = {
        ...parsed,
        detectedYears: [year],
        socialFinancing: (parsed.socialFinancing ?? []).map((r) => ({ ...r, year }))
      };
    }

    const pibByYearInput: Record<number, number | null> = {};
    const drafts = this.pibDrafts();
    for (const yr of parsed.kind === 'financement_ps' ? [] : parsed.detectedYears) {
      const raw = (drafts[yr] ?? '').trim();
      if (raw) {
        const valMd = parseFlexibleDecimal(raw);
        pibByYearInput[yr] = valMd !== null && valMd > 0 ? valMd * 1_000_000_000 : null;
      } else {
        pibByYearInput[yr] = null;
      }
    }

    this.isImporting.set(true);
    try {
      const years = await this.budget.importParsedCsv(parsed, this.selectedFileName(), pibByYearInput);
      this.gamification.recordCsvImport();
      this.importDoneMessage.set(
        `Exercice(s) ${years.join(', ')} importé(s) et sauvegardé(s) localement.`
      );
      setTimeout(() => {
        this.closed.emit();
      }, 900);
    } finally {
      this.isImporting.set(false);
    }
  }

  fmtCompact = formatEurCompact;
  formatCount = formatCount;
}
