import type { ExpenseRow } from '../models/expenses';
import type { ReceiptRow } from '../models/receipts';
import { compareYears } from './comparison';
import {
  computeBudgetBalance,
  groupExpenses,
  scopeExpenses,
  sumByBudgetType,
  sumRd
} from './expenses';
import { summarizeReceipts } from './receipts';
import { summarizeSocialProtection } from './social-protection';

function expense(p: Partial<ExpenseRow>): ExpenseRow {
  return {
    year: 2025, loi: '', typeBudget: 'BG', rawTypeBudget: 'BG',
    ministereCode: 'M1', ministereLabel: 'Min 1',
    missionCode: 'A', missionLabel: 'Mission A',
    programmeCode: '', programmeLabel: '', actionCode: '', actionLabel: '',
    sousActionCode: '', sousActionLabel: '', categorie: '21', titre: 3, ae: 0, cp: 0,
    ...p
  };
}

function receipt(category: ReceiptRow['category'], amount: number): ReceiptRow {
  return { year: 2025, rawType: '', category, code: '', label: '', amount };
}

describe('budget-summaries', () => {
  const receipts = [receipt('fiscal', 300), receipt('non_fiscal', 100), receipt('psr_ct', 40), receipt('psr_ue', 20)];
  const expenses = [
    expense({ missionCode: 'A', cp: 200, ae: 210 }),
    expense({ missionCode: 'B', missionLabel: 'Mission B', cp: 100 }),
    expense({ missionCode: 'RD', cp: 50 }),
    expense({ typeBudget: 'CAS', missionCode: 'YD', cp: 10 })
  ];

  it('summarizes receipts into gross, PSR and net', () => {
    const s = summarizeReceipts(receipts);
    expect(s.totalGross).toBe(400);
    expect(s.totalPsr).toBe(60);
    expect(s.netGeneralBeforeRd).toBe(340);
    expect(s.categories.map((c) => c.count)).toEqual([1, 1, 1, 1]);
  });

  it('is safe on empty input', () => {
    const s = summarizeReceipts([]);
    expect(s.netGeneralBeforeRd).toBe(0);
    expect(s.categories.every((c) => c.shareOfGrossPct === 0)).toBe(true);
  });

  it('scopes expenses by budget type and RD exclusion', () => {
    expect(scopeExpenses(expenses, 'BG', true).length).toBe(2);
    expect(scopeExpenses(expenses, 'BG', false).length).toBe(3);
    expect(scopeExpenses(expenses, 'ALL', true).length).toBe(3);
    expect(sumByBudgetType(expenses).CAS.cp).toBe(10);
    expect(sumRd(expenses)).toEqual({ ae: 0, cp: 50 });
  });

  it('computes balance with and without RD', () => {
    const rec = summarizeReceipts(receipts);
    const rd = sumRd(expenses);
    const bgGrossCp = sumByBudgetType(expenses).BG.cp; // 350
    const excl = computeBudgetBalance({ receipts: rec, rd, bgGrossCp, excludeRd: true, pibEur: 1000 });
    expect(excl.comparableReceipts).toBe(290);
    expect(excl.comparableBgExpenses).toBe(300);
    expect(excl.balance).toBe(-10);
    expect(excl.balancePctPib).toBeCloseTo(-1);
    const incl = computeBudgetBalance({ receipts: rec, rd, bgGrossCp, excludeRd: false, pibEur: null });
    expect(incl.balance).toBe(-10);
    expect(incl.balancePctPib).toBeNull();
  });

  it('groups by mission, sorted by metric with shares summing to 100', () => {
    const groups = groupExpenses(scopeExpenses(expenses, 'BG', true), 'mission', 'cp');
    expect(groups.map((g) => g.code)).toEqual(['A', 'B']);
    expect(groups.reduce((a, g) => a + g.sharePct, 0)).toBeCloseTo(100);
  });

  it('compares years using stored PIB over dataset PIB', () => {
    const [row] = compareYears(
      [{ year: 2025, sourceType: 'bundled', recettes: receipts, depenses: expenses, pibEur: 500 } as never],
      { 2025: 1000 }
    );
    expect(row.pibEur).toBe(1000);
    expect(row.deficit).toBe(340 - 350);
    expect(row.topMissions[0].code).toBe('A');
  });

  it('returns an empty social summary without data', () => {
    const s = summarizeSocialProtection(null, 2025);
    expect(s.hasData).toBe(false);
    expect(s.referenceYear).toBe(2025);
  });
});
