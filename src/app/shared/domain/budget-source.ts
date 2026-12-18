import { Injectable, inject } from '@angular/core';
import { BudgetStorage } from '../../core/storage/idb-storage';
import { LocalJsonStorage } from '../../core/storage/local-json-storage';
import type { YearBudgetDataset } from './models/dataset';

const BUNDLED_RECETTES_URL = 'assets/aistudio/plf25-recettes-du-budget-general_576d7932.csv';
const BUNDLED_DEPENSES_URL = 'assets/aistudio/plf25-depenses-2025-selon-destination_4c2b21fe.csv';
const BUNDLED_RECETTES_2024_URL = 'assets/aistudio/plf-2024-recettes-du-budget-general.csv';
const BUNDLED_DEPENSES_2024_URL =
  'assets/aistudio/plf-2024-depenses-2024-selon-nomenclatures-destination-et-nature.csv';
const BUNDLED_PROTECTION_SOCIALE_URL = 'assets/aistudio/comptes-protection-sociale_d0d2b1f1.csv';
const BUNDLED_SOCIAL_FINANCING_URL = 'assets/aistudio/recette-asso-2024.csv';
const PIB_STORAGE_KEY = 'tresorscope_pib_by_year_v1';

/** Unparsed content of the CSV files shipped with the app. Empty string = optional file unavailable. */
export interface RawBundledSources {
  recettes: string;
  depenses: string;
  protectionSociale: string;
  socialFinancing: string;
  /** Optional bundled PLF 2024 files; empty string = unavailable. */
  recettes2024: string;
  depenses2024: string;
}

/**
 * All I/O of the budget domain: where the data comes from (bundled CSV URLs)
 * and where user data is persisted (IndexedDB datasets, localStorage PIB).
 * It never parses or interprets CSV content; see `hydrate-datasets.ts` for that.
 * To change a source (other URLs, an API, a cache), only this class changes.
 */
@Injectable({ providedIn: 'root' })
export class BudgetSource {
  private readonly storage = inject(BudgetStorage);
  private readonly localStorage = inject(LocalJsonStorage);

  /** Fetches the bundled files in parallel. Receipts and expenses are required; the others are optional. */
  async fetchBundled(): Promise<RawBundledSources> {
    const [rec, dep, sp, sf, rec24, dep24] = await Promise.all([
      fetch(BUNDLED_RECETTES_URL),
      fetch(BUNDLED_DEPENSES_URL),
      fetch(BUNDLED_PROTECTION_SOCIALE_URL),
      fetch(BUNDLED_SOCIAL_FINANCING_URL),
      fetch(BUNDLED_RECETTES_2024_URL).catch(() => null),
      fetch(BUNDLED_DEPENSES_2024_URL).catch(() => null)
    ]);

    if (!rec.ok || !dep.ok) {
      throw new Error('Impossible de charger les fichiers CSV officiels PLF 2025.');
    }

    const [recettes, depenses, protectionSociale, socialFinancing, recettes2024, depenses2024] = await Promise.all([
      rec.text(),
      dep.text(),
      sp.ok ? sp.text() : Promise.resolve(''),
      sf.ok ? sf.text() : Promise.resolve(''),
      rec24?.ok ? rec24.text() : Promise.resolve(''),
      dep24?.ok ? dep24.text() : Promise.resolve('')
    ]);
    return { recettes, depenses, protectionSociale, socialFinancing, recettes2024, depenses2024 };
  }

  loadUploadedDatasets(): Promise<YearBudgetDataset[]> {
    return this.storage.loadUploadedDatasets();
  }

  saveDataset(dataset: YearBudgetDataset): Promise<void> {
    return this.storage.saveDataset(dataset);
  }

  deleteDataset(year: number): Promise<void> {
    return this.storage.deleteDataset(year);
  }

  loadPibMap(): Record<number, number> {
    return this.localStorage.read(
      PIB_STORAGE_KEY,
      (raw) => {
        const result: Record<number, number> = {};
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return result;
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          const yr = Number(k);
          if (
            Number.isInteger(yr) &&
            yr >= 1990 &&
            yr <= 2100 &&
            typeof v === 'number' &&
            Number.isFinite(v) &&
            v > 0
          ) {
            result[yr] = v;
          }
        }
        return result;
      },
      () => ({})
    );
  }

  savePibMap(map: Record<number, number>): void {
    this.localStorage.write(PIB_STORAGE_KEY, map);
  }
}
