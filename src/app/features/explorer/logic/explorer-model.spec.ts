import type { ExpenseRow } from '../../../shared/domain/models/expenses';
import type { ReceiptRow } from '../../../shared/domain/models/receipts';
import type { SocialProtectionSummary } from '../../../shared/domain/budget-summaries/social-protection';
import {
  missionDonutBuckets,
  receiptLineBuckets,
  toDonutArcs
} from '../ui/explorer-donut-chart';
import {
  buildMissionTree,
  searchExpenseRows
} from '../ui/explorer-expense-tree';
import { buildSocialTree } from '../ui/explorer-social-tree';

function exp(p: Partial<ExpenseRow>): ExpenseRow {
  return {
    year: 2025, loi: '', typeBudget: 'BG', rawTypeBudget: 'BG', ministereCode: 'M', ministereLabel: 'Min',
    missionCode: 'A', missionLabel: 'Mission A', programmeCode: 'p1', programmeLabel: 'Prog 1',
    actionCode: '', actionLabel: '', sousActionCode: '', sousActionLabel: '', categorie: '21', titre: 3, ae: 0, cp: 0, ...p
  };
}

describe('mission tree', () => {
  const rows = [
    exp({ cp: 100, ae: 120 }),
    exp({ programmeCode: 'p2', programmeLabel: 'Prog 2', cp: 300 }),
    exp({ missionCode: 'B', missionLabel: 'Mission B', cp: 600 })
  ];

  it('groups mission -> programme and sorts by cp', () => {
    const tree = buildMissionTree(rows);
    expect(tree.map((m) => m.code)).toEqual(['B', 'A']);
    expect(tree[1].programmes.map((p) => p.code)).toEqual(['p2', 'p1']);
    expect(tree.reduce((s, m) => s + m.sharePct, 0)).toBeCloseTo(100);
    expect(tree[1].cp).toBe(400);
  });

  it('searches accent-insensitively', () => {
    expect(searchExpenseRows([exp({ missionLabel: 'Défense' })], 'DEFENSE').length).toBe(1);
    expect(searchExpenseRows(rows, 'zzz').length).toBe(0);
  });
});

describe('donut buckets', () => {
  it('collapses the tail into one non-clickable bucket', () => {
    const missions = buildMissionTree(
      Array.from({ length: 10 }, (_, i) => exp({ missionCode: `M${i}`, missionLabel: `M${i}`, cp: 100 - i }))
    );
    const buckets = missionDonutBuckets(missions, 'cp');
    expect(buckets.length).toBe(9);
    const other = buckets[8];
    expect(other).toMatchObject({ key: 'OTHER', isClickable: false });
    expect(other.amount).toBe(100 - 8 + (100 - 9));
  });

  it('keeps only positive receipt lines', () => {
    const lines = [{ code: 'a', label: 'A', amount: 5 }, { code: 'b', label: 'B', amount: -5 }] as ReceiptRow[];
    expect(receiptLineBuckets(lines).map((b) => b.shortCode)).toEqual(['a']);
  });

  it('gives a lone bucket the full circle and none for an empty list', () => {
    const [arc] = toDonutArcs([{ key: 'k', shortCode: 'k', label: 'k', amount: 9, color: '#000', isClickable: true }]);
    expect(arc.pct).toBe(100);
    const c = 2 * Math.PI * 74;
    expect(arc.dashArray).toBe(`${c} ${c}`);
    expect(toDonutArcs([])).toEqual([]);
  });
});

describe('social tree', () => {
  const row = (p: object) => ({ year: 2025, psLabel: '', siLabel: '', nomRegime: '', risque: '', ...p });
  const sp = {
    hasData: true,
    rows: [
      row({ psCode: 'E1', psLevel: 1, siLevel: 0, siCode: 'S0', amount: 100, psLabel: 'Risque 1' }),
      row({ psCode: 'E1', psLevel: 1, siLevel: 1, siCode: 'S13111', amount: 40 }),
      row({ psCode: 'E1', psLevel: 1, siLevel: 1, siCode: 'S1', amount: 60 }),
      row({ psCode: 'E1-1', psLevel: 2, siLevel: 0, siCode: 'S0', amount: 100, psLabel: 'Sous-risque' }),
      row({ psCode: 'E1-1', psLevel: 2, siLevel: 1, siCode: 'S13111', amount: 40 })
    ]
  } as unknown as SocialProtectionSummary;

  it('uses the all-sectors total by default', () => {
    const [r] = buildSocialTree(sp, { sector: 'ALL', excludeEtat: false, query: '' });
    expect(r.amount).toBe(100);
    expect(r.etatAmount).toBe(40);
    expect(r.subRisks[0].sharePct).toBe(100);
  });

  it('removes the State share when excluded, except when the State sector itself is selected', () => {
    expect(buildSocialTree(sp, { sector: 'ALL', excludeEtat: true, query: '' })[0].amount).toBe(60);
    expect(buildSocialTree(sp, { sector: 'S13111', excludeEtat: true, query: '' })[0].amount).toBe(40);
  });

  it('clamps at zero when the State share exceeds a risk, so it cannot skew other shares', () => {
    const odd = {
      ...sp,
      rows: [
        ...sp.rows,
        row({ psCode: 'E1', psLevel: 1, siLevel: 1, siCode: 'S13111', amount: 500 }),
        row({ psCode: 'E2', psLevel: 1, siLevel: 0, siCode: 'S0', amount: 50, psLabel: 'Risque 2' })
      ]
    } as unknown as SocialProtectionSummary;
    const tree = buildSocialTree(odd, { sector: 'ALL', excludeEtat: true, query: '' });
    expect(tree.map((r) => r.psCode)).toEqual(['E2']);
    expect(tree[0].sharePct).toBe(100);
  });

  it('filters by search and returns nothing without data', () => {
    expect(buildSocialTree(sp, { sector: 'ALL', excludeEtat: false, query: 'zzz' })).toEqual([]);
    expect(buildSocialTree({ ...sp, hasData: false } as SocialProtectionSummary, { sector: 'ALL', excludeEtat: false, query: '' })).toEqual([]);
  });
});
