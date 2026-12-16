/** Receipt simulation: per-line overrides and category aggregation. */

import type {ReceiptCategoryType, ReceiptRow} from '../../../shared/domain/models/receipts';
import type {SimReceiptCategoryNode, SimReceiptLine} from '../../../shared/domain/models/simulation';
import type {ReceiptCategorySummary} from '../../../shared/domain/budget-summaries/receipts';
import {pctChange, setOrClear} from './simulation-overrides';

export function buildReceiptLines(
  rows: readonly ReceiptRow[],
  overrides: Record<string, number>
): SimReceiptLine[] {
  return rows
    .map((row, idx) => {
      const key = `${row.code}::${row.label}::${idx}`;
      const baseAmount = row.amount;
      const isModified = key in overrides;
      const simAmount = isModified ? overrides[key] : baseAmount;
      const deltaEur = simAmount - baseAmount;
      return {
        key,
        row,
        baseAmount,
        simAmount,
        deltaEur,
        deltaPct: pctChange(baseAmount, deltaEur),
        isModified,
        isDeduction: row.category === 'psr_ct' || row.category === 'psr_ue'
      };
    })
    .sort((a, b) => Math.abs(b.baseAmount) - Math.abs(a.baseAmount));
}

export function buildReceiptCategories(
  lines: readonly SimReceiptLine[],
  summaries: readonly ReceiptCategorySummary[]
): SimReceiptCategoryNode[] {
  const grouped = new Map<
    ReceiptCategoryType,
    { lines: SimReceiptLine[]; baseAmount: number; simAmount: number; isModified: boolean }
  >();
  for (const l of lines) {
    const cat = l.row.category;
    let bucket = grouped.get(cat);
    if (!bucket) {
      bucket = { lines: [], baseAmount: 0, simAmount: 0, isModified: false };
      grouped.set(cat, bucket);
    }
    bucket.lines.push(l);
    bucket.baseAmount += l.baseAmount;
    bucket.simAmount += l.simAmount;
    if (l.isModified) bucket.isModified = true;
  }

  return summaries.map((cat) => {
    const bucket = grouped.get(cat.category);
    const catLines = bucket?.lines ?? [];
    const baseAmount = bucket?.baseAmount ?? 0;
    const simAmount = bucket?.simAmount ?? 0;
    const deltaEur = simAmount - baseAmount;
    return {
      category: cat.category,
      label: cat.label,
      shortLabel: cat.shortLabel,
      description: cat.description,
      color: cat.color,
      isDeduction: cat.isDeduction,
      baseAmount,
      simAmount,
      deltaEur,
      deltaPct: pctChange(baseAmount, deltaEur),
      isModified: bucket?.isModified ?? false,
      lines: catLines
    };
  });
}

export function applyPctToReceiptLines(
  current: Record<string, number>,
  lines: readonly SimReceiptLine[],
  pct: number
): Record<string, number> {
  const next = { ...current };
  const factor = 1 + pct / 100;
  for (const l of lines) {
    if (l.baseAmount <= 0) continue;
    setOrClear(next, l.key, Math.max(0, l.baseAmount * factor), l.baseAmount);
  }
  return next;
}

export function setReceiptAmount(
  current: Record<string, number>,
  key: string,
  baseAmount: number,
  targetEur: number
): Record<string, number> {
  const next = { ...current };
  setOrClear(next, key, Math.max(0, targetEur), baseAmount);
  return next;
}
