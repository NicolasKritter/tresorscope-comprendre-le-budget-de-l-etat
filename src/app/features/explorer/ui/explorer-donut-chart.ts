/** Explorer donut buckets: every DonutBucket producer plus the layout attachment. */

import {TITRE_CATALOG} from '../../../shared/domain/models/expenses';
import type {ExpenseRow} from '../../../shared/domain/models/expenses';
import type {ReceiptCategoryType, ReceiptRow} from '../../../shared/domain/models/receipts';
import type {Metric} from '../../../shared/domain/budget-summaries/expenses';
import type {ReceiptCategorySummary} from '../../../shared/domain/budget-summaries/receipts';
import type {SocialSectorSummary} from '../../../shared/domain/budget-summaries/social-protection';
import {layoutDonut} from '../../../shared/ui/chart-geometry/donut';
import {metricOf, type MissionNode} from './explorer-expense-tree';
import {receiptLineKey} from './explorer-receipt-search';
import {ETAT_SECTOR_CODE, type SocialRiskTreeNode} from './explorer-social-tree';

const OTHER_COLOR = '#94A3B8';
const DONUT_TOP_COUNT = 8;
const DONUT_PALETTE = [
  '#1D4ED8',
  '#0284C7',
  '#059669',
  '#D97706',
  '#DC2626',
  '#334155',
  '#0D9488',
  '#B45309'
];

export interface DonutBucket {
  key: string;
  shortCode: string;
  label: string;
  amount: number;
  color: string;
  isClickable: boolean;
  isDeduction?: boolean;
  category?: ReceiptCategoryType;
}

export interface ExplorerDonutArc extends DonutBucket {
  pct: number;
  dashArray: string;
  dashOffset: number;
}

/** Top missions by metric, the tail collapsed into one non-clickable "Autres" bucket. */
export function missionDonutBuckets(missions: readonly MissionNode[], metric: Metric): DonutBucket[] {
  const sorted = [...missions].sort((a, b) => metricOf(b, metric) - metricOf(a, metric));
  const top = sorted.slice(0, DONUT_TOP_COUNT);
  const rest = sorted.slice(DONUT_TOP_COUNT);

  const buckets: DonutBucket[] = top
    .map((m, idx) => ({
      key: m.code,
      shortCode: m.code,
      label: m.label,
      amount: Math.max(0, metricOf(m, metric)),
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      isClickable: true
    }))
    .filter((b) => b.amount > 0);

  if (rest.length > 0) {
    const restAmount = rest.reduce((acc, m) => acc + Math.max(0, metricOf(m, metric)), 0);
    if (restAmount > 0) {
      buckets.push({
        key: 'OTHER',
        shortCode: 'OTHER',
        label: `Autres (${rest.length} missions)`,
        amount: restAmount,
        color: OTHER_COLOR,
        isClickable: false
      });
    }
  }
  return buckets;
}

export function titreDonutBuckets(rows: readonly ExpenseRow[], metric: Metric): DonutBucket[] {
  const titreMap = new Map<number, number>();
  for (const r of rows) {
    titreMap.set(r.titre, (titreMap.get(r.titre) ?? 0) + Math.max(0, metricOf(r, metric)));
  }

  return Array.from(titreMap.entries())
    .map(([titre, amount]) => {
      const meta = TITRE_CATALOG[titre];
      return {
        key: String(titre),
        shortCode: `T${titre}`,
        label: meta ? meta.shortLabel : `Titre ${titre}`,
        amount,
        color: meta?.color ?? '#64748B',
        isClickable: true
      };
    })
    .filter((b) => b.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

export function receiptCategoryBuckets(
  rows: readonly ReceiptRow[],
  categories: readonly ReceiptCategorySummary[]
): DonutBucket[] {
  const totals: Record<ReceiptCategoryType, number> = {fiscal: 0, non_fiscal: 0, psr_ct: 0, psr_ue: 0};
  for (const r of rows) totals[r.category] += Math.max(0, r.amount);

  return categories
    .map((c) => ({
      key: c.category,
      shortCode: c.category.toUpperCase(),
      label: c.shortLabel,
      amount: totals[c.category],
      color: c.color,
      isClickable: true,
      isDeduction: c.isDeduction,
      category: c.category
    }))
    .filter((b) => b.amount > 0);
}

export function receiptLineBuckets(lines: readonly ReceiptRow[]): DonutBucket[] {
  const positive = lines.filter((r) => r.amount > 0);
  const top = positive.slice(0, DONUT_TOP_COUNT);
  const rest = positive.slice(DONUT_TOP_COUNT);

  const buckets: DonutBucket[] = top.map((r, idx) => ({
    key: receiptLineKey(r),
    shortCode: r.code,
    label: r.label,
    amount: Math.max(0, r.amount),
    color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
    isClickable: true
  }));

  if (rest.length > 0) {
    const restAmount = rest.reduce((acc, r) => acc + Math.max(0, r.amount), 0);
    if (restAmount > 0) {
      buckets.push({
        key: 'OTHER',
        shortCode: 'OTHER',
        label: `Autres (${rest.length} lignes)`,
        amount: restAmount,
        color: OTHER_COLOR,
        isClickable: false
      });
    }
  }
  return buckets;
}

export function socialRiskBuckets(tree: readonly SocialRiskTreeNode[]): DonutBucket[] {
  return tree.map((r) => ({
    key: r.psCode,
    shortCode: r.psCode,
    label: r.shortLabel,
    amount: r.amount,
    color: r.color,
    isClickable: true
  }));
}

export function socialSectorBuckets(
  sectors: readonly SocialSectorSummary[],
  excludeEtat: boolean
): DonutBucket[] {
  return sectors
    .filter((s) => !(excludeEtat && s.code === ETAT_SECTOR_CODE))
    .map((s) => ({
      key: s.code,
      shortCode: s.code,
      label: s.shortLabel,
      amount: s.amount,
      color: s.color,
      isClickable: true
    }));
}

/** Attach dash geometry to buckets. A lone bucket fills the circle. */
export function toDonutArcs(buckets: readonly DonutBucket[]): ExplorerDonutArc[] {
  const slices = layoutDonut(
    buckets.map((b) => b.amount),
    {radius: 74, gap: 2, minVisible: 1, fullWhenSingle: true}
  );
  return slices.length === 0 ? [] : buckets.map((b, i) => ({...b, ...slices[i]}));
}
