import { buildFinancingLines, setFinancingAmount } from '../../features/challenges/logic/simulated-financing';
import { computeSimSummary } from '../../features/challenges/logic/simulation-summary';
import { parseCsv } from '../../features/sources-import/logic/csv-parser';
import { parseSocialFinancingCsv, pickSocialFinancingEntry, summarizeSocialFinancing } from './social-financing';

const CSV = 'nom;valeur;\nImpôts et cotisations sociales;718;\nRecette de production;26.6;\nAutres transferts (dont concours financiers de l’État);28.7;\n\n';

describe('social financing', () => {
  it('parses Md€ rows into EUR and ignores blanks', () => {
    const rows = parseSocialFinancingCsv(CSV, 2024);
    expect(rows.length).toBe(3);
    expect(rows[0]).toEqual({ year: 2024, label: 'Impôts et cotisations sociales', amount: 718e9 });
    expect(rows[1].amount).toBeCloseTo(26.6e9);
  });

  it('summarizes totals, shares and State-funded lines', () => {
    const entry = { year: 2024, sourceType: 'bundled' as const, fileName: 'f.csv', rows: parseSocialFinancingCsv(CSV, 2024) };
    const s = summarizeSocialFinancing(entry, 2024);
    expect(s.hasData).toBe(true);
    expect(s.total).toBeCloseTo(773.3e9);
    expect(s.sources[0].sharePct).toBeCloseTo(92.84, 1);
    expect(s.sources.map((x) => x.includesEtat)).toEqual([false, false, true]);
  });

  it('handles empty input', () => {
    expect(summarizeSocialFinancing(null, 2024).hasData).toBe(false);
  });

  it('falls back to the latest year and flags misalignment', () => {
    const mk = (year: number) => ({ year, sourceType: 'uploaded' as const, fileName: 'f', rows: parseSocialFinancingCsv(CSV, year) });
    const map = new Map([[2023, mk(2023)], [2024, mk(2024)]]);
    const picked = pickSocialFinancingEntry(map, 2025);
    expect(picked?.year).toBe(2024);
    expect(summarizeSocialFinancing(picked, 2025).isYearAligned).toBe(false);
    expect(pickSocialFinancingEntry(map, 2023)?.year).toBe(2023);
  });

  it('is auto-detected by the CSV parser with year pending (0)', () => {
    const parsed = parseCsv('\uFEFF' + CSV);
    expect(parsed.kind).toBe('financement_ps');
    expect(parsed.errors).toEqual([]);
    expect(parsed.detectedYears).toEqual([]);
    expect(parsed.socialFinancing?.every((r) => r.year === 0)).toBe(true);
    expect(parsed.rowCount).toBe(3);
  });

  it('feeds simulator lines and the consolidated resources balance', () => {
    const entry = { year: 2024, sourceType: 'bundled' as const, fileName: 'f', rows: parseSocialFinancingCsv(CSV, 2024) };
    const fin = summarizeSocialFinancing(entry, 2024);
    const key = fin.sources[0].label;
    const overrides = setFinancingAmount({}, key, fin.sources[0].amount, 800e9);
    const lines = buildFinancingLines(fin, overrides);
    expect(lines[0].isModified).toBe(true);
    expect(lines[0].deltaEur).toBeCloseTo(82e9);
    const sum = computeSimSummary({
      receiptLines: [], allBuckets: [], expenseOverrides: {}, rdCp: 0, excludeRd: false,
      social: { hasData: false, totalAllRegimes: 0, etatShareTotal: 0, referenceYear: 2024 } as never, socialRiskNodes: [], financingLines: lines, pibEur: null
    });
    expect(sum.financingDelta).toBeCloseTo(82e9);
    // State-funded "Autres transferts" is neutralised: net = 800 + 26.6
    expect(sum.simFinancingNet).toBeCloseTo(826.6e9);
    expect(sum.consolidatedBalanceDelta).toBeCloseTo(82e9);
  });
});
