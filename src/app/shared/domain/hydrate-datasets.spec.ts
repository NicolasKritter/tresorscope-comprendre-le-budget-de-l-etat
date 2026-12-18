import type { RawBundledSources } from './budget-source';
import {
  BUNDLED_SOCIAL_FINANCING_YEAR,
  DEFAULT_PIB_2025_EUR,
  hydrateBudgetState
} from './hydrate-datasets';
import type { YearBudgetDataset } from './models/dataset';

// Node typings are not installed; Node >= 22 exposes fs through process.getBuiltinModule.
declare const process: { getBuiltinModule(id: 'node:fs'): { readFileSync(path: string, enc: 'utf8'): string } };
const fs = process.getBuiltinModule('node:fs');
const read = (f: string) => fs.readFileSync('public/assets/aistudio/' + f, 'utf8');

const RAW: RawBundledSources = {
  recettes: read('plf25-recettes-du-budget-general_576d7932.csv'),
  depenses: read('plf25-depenses-2025-selon-destination_4c2b21fe.csv'),
  protectionSociale: read('comptes-protection-sociale_d0d2b1f1.csv'),
  socialFinancing: read('recette-asso-2024.csv'),
  recettes2024: read('plf-2024-recettes-du-budget-general.csv'),
  depenses2024: read('plf-2024-depenses-2024-selon-nomenclatures-destination-et-nature.csv')
};

const upload = (over: Partial<YearBudgetDataset> & { year: number }): YearBudgetDataset => ({
  sourceType: 'uploaded',
  recettes: [],
  depenses: [],
  ...over
});

describe('hydrateBudgetState', () => {
  it('builds the bundled 2025 dataset, social protection and financing from raw text', () => {
    const s = hydrateBudgetState(RAW, [], {});
    const d = s.datasets.get(2025)!;
    expect(d.sourceType).toBe('bundled');
    expect(d.recettes.length).toBeGreaterThan(0);
    expect(d.depenses.length).toBeGreaterThan(0);
    expect(s.socialProtectionByYear.size).toBeGreaterThan(0);
    expect(s.socialFinancingByYear.get(BUNDLED_SOCIAL_FINANCING_YEAR)?.sourceType).toBe('bundled');
    expect(s.bundledSocialFinancing).toBe(s.socialFinancingByYear.get(BUNDLED_SOCIAL_FINANCING_YEAR));
    expect(s.pibByYear).toEqual({ 2024: 2_921_400_000_000, 2025: DEFAULT_PIB_2025_EUR });
  });

  it('tolerates missing optional files', () => {
    const s = hydrateBudgetState({ ...RAW, protectionSociale: '', socialFinancing: '' }, [], {});
    expect(s.datasets.has(2025)).toBe(true);
    expect(s.socialProtectionByYear.size).toBe(0);
    expect(s.socialFinancingByYear.size).toBe(0);
    expect(s.bundledSocialFinancing).toBeNull();
  });

  it('adds an uploaded year and takes its PIB when none is stored', () => {
    const s = hydrateBudgetState(RAW, [upload({ year: 2026, pibEur: 3e12, depenses: [{} as never] })], {});
    expect(s.datasets.get(2026)?.sourceType).toBe('uploaded');
    expect(s.pibByYear[2026]).toBe(3e12);
  });

  it('prefers the stored PIB over the uploaded one, and stored over the 2025 default', () => {
    const s = hydrateBudgetState(
      RAW,
      [upload({ year: 2026, pibEur: 3e12, depenses: [{} as never] })],
      { 2025: 1, 2026: 2 }
    );
    expect(s.pibByYear).toEqual({ 2024: 2_921_400_000_000, 2025: 1, 2026: 2 });
  });

  it('merges an upload over the bundled year, keeping bundled rows for empty kinds', () => {
    const bundled = hydrateBudgetState(RAW, [], {}).datasets.get(2025)!;
    const s = hydrateBudgetState(RAW, [upload({ year: 2025, recettes: [{ code: 'x' } as never] })], {});
    const d = s.datasets.get(2025)!;
    expect(d.recettes).toHaveLength(1);
    expect(d.depenses).toEqual(bundled.depenses);
  });

  it('registers uploaded social protection and financing with fallback file names', () => {
    const s = hydrateBudgetState(
      RAW,
      [upload({ year: 2030, protectionSociale: [{} as never], socialFinancing: [{} as never] })],
      {}
    );
    expect(s.socialProtectionByYear.get(2030)?.fileName).toBe('protection-sociale-2030.csv');
    expect(s.socialFinancingByYear.get(2030)?.fileName).toBe('financement-ps-2030.csv');
    expect(s.datasets.has(2030)).toBe(false);
  });

  it('ignores malformed stored records without throwing', () => {
    const bad = [null, 'x', { year: 'nope' }, { year: 2031, recettes: 'oops', depenses: null }] as never[];
    const s = hydrateBudgetState(RAW, bad, {});
    expect([...s.datasets.keys()]).toEqual([2025, 2024]);
  });

  it('bundles a full 2024 year (recettes + dépenses)', () => {
    const d = hydrateBudgetState(RAW, [], {}).datasets.get(2024);
    expect(d?.sourceType).toBe('bundled');
    expect(d?.recettes.length).toBeGreaterThan(100);
    expect(d?.depenses.length).toBeGreaterThan(2000);
    expect(d?.depenses.every((r) => r.year === 2024)).toBe(true);
  });
});
