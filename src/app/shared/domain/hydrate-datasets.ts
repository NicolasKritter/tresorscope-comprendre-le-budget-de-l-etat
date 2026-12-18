import { parseCsv } from '../../features/sources-import/logic/csv-parser';
import type { RawBundledSources } from './budget-source';
import type { SocialProtectionDatasetEntry } from './budget-summaries/social-protection';
import type { SocialFinancingDatasetEntry, YearBudgetDataset } from './models/dataset';
import { parseSocialFinancingCsv } from './social-financing';

export const DEFAULT_PIB_2025_EUR = 2_973_000_000_000;
export const DEFAULT_PIB_2024_EUR = 2_921_400_000_000;
export const BUNDLED_SOCIAL_FINANCING_YEAR = 2024;

export interface HydratedBudgetState {
  datasets: Map<number, YearBudgetDataset>;
  socialProtectionByYear: Map<number, SocialProtectionDatasetEntry>;
  socialFinancingByYear: Map<number, SocialFinancingDatasetEntry>;
  bundledSocialFinancing: SocialFinancingDatasetEntry | null;
  pibByYear: Record<number, number>;
}

/**
 * Pure: turns raw bundled CSV text + records read from storage into the
 * in-memory state of the app. No I/O, no Angular.
 */
export function hydrateBudgetState(
  raw: RawBundledSources,
  uploaded: readonly YearBudgetDataset[],
  storedPib: Record<number, number>
): HydratedBudgetState {
  const parsedRec = parseCsv(raw.recettes);
  const parsedDep = parseCsv(raw.depenses);
  const parsedSp = raw.protectionSociale ? parseCsv(raw.protectionSociale) : null;

  const sfMap = new Map<number, SocialFinancingDatasetEntry>();
  const bundledRows = parseSocialFinancingCsv(raw.socialFinancing, BUNDLED_SOCIAL_FINANCING_YEAR);
  const bundledSocialFinancing: SocialFinancingDatasetEntry | null =
    bundledRows.length > 0
      ? {
        year: BUNDLED_SOCIAL_FINANCING_YEAR,
        sourceType: 'bundled',
        fileName: 'recette-asso-2024.csv',
        rows: bundledRows
      }
      : null;
  if (bundledSocialFinancing) sfMap.set(BUNDLED_SOCIAL_FINANCING_YEAR, bundledSocialFinancing);

  const map = new Map<number, YearBudgetDataset>();
  map.set(2025, {
    year: 2025,
    sourceType: 'bundled',
    recettesFileName: 'plf25-recettes-du-budget-general.csv',
    depensesFileName: 'plf25-depenses-2025-selon-destination.csv',
    recettes: parsedRec.recettes ?? [],
    depenses: parsedDep.depenses ?? []
  });

  if (raw.recettes2024 && raw.depenses2024) {
    const rec24 = parseCsv(raw.recettes2024);
    const dep24 = parseCsv(raw.depenses2024, { yearHint: 2024 });
    if (rec24.errors.length === 0 && dep24.errors.length === 0) {
      map.set(2024, {
        year: 2024,
        sourceType: 'bundled',
        recettesFileName: 'plf-2024-recettes-du-budget-general.csv',
        depensesFileName: 'plf-2024-depenses-2024-selon-nomenclatures-destination-et-nature.csv',
        recettes: rec24.recettes ?? [],
        depenses: dep24.depenses ?? []
      });
    }
  }

  const spMap = new Map<number, SocialProtectionDatasetEntry>();
  if (parsedSp && parsedSp.errors.length === 0 && parsedSp.protectionSociale?.length) {
    for (const yr of parsedSp.detectedYears) {
      const rowsForYear = parsedSp.protectionSociale.filter((r) => r.year === yr);
      if (rowsForYear.length > 0) {
        spMap.set(yr, {
          year: yr,
          sourceType: 'bundled',
          fileName: 'comptes-protection-sociale.csv',
          rows: rowsForYear
        });
      }
    }
  }

  const pibByYear: Record<number, number> = {
    2024: DEFAULT_PIB_2024_EUR,
    2025: DEFAULT_PIB_2025_EUR,
    ...storedPib
  };

  for (const up of uploaded) {
    // Stored records may be malformed or tampered with: ignore anything that
    // does not have the minimum expected shape instead of breaking loading.
    if (!up || typeof up !== 'object' || !Number.isInteger(up.year)) continue;
    const recettes = Array.isArray(up.recettes) ? up.recettes : [];
    const depenses = Array.isArray(up.depenses) ? up.depenses : [];
    const protectionSociale = Array.isArray(up.protectionSociale) ? up.protectionSociale : [];
    const socialFinancing = Array.isArray(up.socialFinancing) ? up.socialFinancing : [];

    if (typeof up.pibEur === 'number' && Number.isFinite(up.pibEur) && up.pibEur > 0 && !(up.year in pibByYear)) {
      pibByYear[up.year] = up.pibEur;
    }
    if (protectionSociale.length > 0) {
      spMap.set(up.year, {
        year: up.year,
        sourceType: 'uploaded',
        fileName: up.protectionSocialeFileName || `protection-sociale-${up.year}.csv`,
        updatedAt: up.protectionSocialeUpdatedAt,
        rows: protectionSociale
      });
    }
    if (socialFinancing.length > 0) {
      sfMap.set(up.year, {
        year: up.year,
        sourceType: 'uploaded',
        fileName: up.socialFinancingFileName || `financement-ps-${up.year}.csv`,
        updatedAt: up.socialFinancingUpdatedAt,
        rows: socialFinancing
      });
    }
    if (recettes.length > 0 || depenses.length > 0) {
      const existing = map.get(up.year);
      if (existing && existing.sourceType === 'bundled') {
        map.set(up.year, {
          ...existing,
          ...up,
          // An explicit `undefined` in a stored record must not erase the bundled file name.
          recettesFileName:
            recettes.length > 0
              ? up.recettesFileName || `recettes-${up.year}.csv`
              : existing.recettesFileName,
          depensesFileName:
            depenses.length > 0
              ? up.depensesFileName || `depenses-${up.year}.csv`
              : existing.depensesFileName,
          recettes: recettes.length > 0 ? recettes : existing.recettes,
          depenses: depenses.length > 0 ? depenses : existing.depenses
        });
      } else {
        map.set(up.year, { ...up, recettes, depenses });
      }
    }
  }

  return {
    datasets: map,
    socialProtectionByYear: spMap,
    socialFinancingByYear: sfMap,
    bundledSocialFinancing,
    pibByYear
  };
}
