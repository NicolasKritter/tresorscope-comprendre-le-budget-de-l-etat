/** Pure budget computations (rows in, summaries out) — no Angular, DOM or hidden state.
 * `BudgetStore` wraps these in computed() signals; tests pass plain arrays. */

import type {BudgetScope, ExpenseRow} from '../models/expenses';
import {TITRE_CATALOG} from '../models/expenses';
import type {ReceiptsSummary} from './receipts';

export type GroupDimension = 'mission' | 'ministere' | 'titre';
export type Metric = 'cp' | 'ae';

const CHART_PALETTE = [
  '#1D4ED8',
  '#0284C7',
  '#059669',
  '#D97706',
  '#DC2626',
  '#334155',
  '#0D9488',
  '#B45309',
  '#2563EB',
  '#475569',
  '#047857',
  '#E11D48'
];

export interface BudgetTypeTotals {
  ae: number;
  cp: number;
  count: number;
}

export interface BudgetBalance {
  comparableReceipts: number;
  comparableBgExpenses: number;
  balance: number;
  coveragePct: number;
  rdExcluded: boolean;
  rdCp: number;
  pibEur: number | null;
  balancePctPib: number | null;
  receiptsPctPib: number | null;
  expensesPctPib: number | null;
}

/** One ranked expense bucket, ready for a bar/donut chart (`groupExpenses`, `breakdownByNature`). */
export interface GroupedExpenseItem {
  code: string;
  label: string;
  ae: number;
  cp: number;
  sharePct: number;
  count: number;
  color: string;
  subtitle?: string;
}

export interface PensionSummary {
  bgCat22Ae: number;
  bgCat22Cp: number;
  casPensionsAe: number;
  casPensionsCp: number;
  bgRegimesAe: number;
  bgRegimesCp: number;
  bgActivePersonnelAe: number;
  bgActivePersonnelCp: number;
}

export function sumByBudgetType(
  rows: readonly ExpenseRow[]
): Record<'BG' | 'CAS' | 'BA' | 'CCF', BudgetTypeTotals> {
  const totals = {
    BG: {ae: 0, cp: 0, count: 0},
    CAS: {ae: 0, cp: 0, count: 0},
    BA: {ae: 0, cp: 0, count: 0},
    CCF: {ae: 0, cp: 0, count: 0}
  };
  for (const r of rows) {
    if (r.typeBudget === 'BG' || r.typeBudget === 'CAS' || r.typeBudget === 'BA' || r.typeBudget === 'CCF') {
      totals[r.typeBudget].ae += r.ae;
      totals[r.typeBudget].cp += r.cp;
      totals[r.typeBudget].count++;
    }
  }
  return totals;
}

/** Remboursements et dégrèvements (mission RD) of the Budget Général. */
export function sumRd(rows: readonly ExpenseRow[]): {ae: number; cp: number} {
  let ae = 0;
  let cp = 0;
  for (const r of rows) {
    if (r.typeBudget === 'BG' && r.missionCode === 'RD') {
      ae += r.ae;
      cp += r.cp;
    }
  }
  return {ae, cp};
}

export function scopeExpenses(
  rows: readonly ExpenseRow[],
  scope: BudgetScope,
  excludeRd: boolean
): ExpenseRow[] {
  return rows.filter((r) => {
    if (scope !== 'ALL' && r.typeBudget !== scope) return false;
    if (excludeRd && r.missionCode === 'RD') return false;
    return true;
  });
}

export function filterByDimensionCode(
  rows: readonly ExpenseRow[],
  dim: GroupDimension,
  code: string | null
): readonly ExpenseRow[] {
  if (!code) return rows;
  return rows.filter((r) => {
    if (dim === 'mission') return r.missionCode === code;
    if (dim === 'ministere') return r.ministereCode === code;
    return classifyExpenseNature(r).code === code;
  });
}

export function sumExpenses(rows: readonly ExpenseRow[]): {ae: number; cp: number; count: number} {
  let ae = 0;
  let cp = 0;
  for (const r of rows) {
    ae += r.ae;
    cp += r.cp;
  }
  return {ae, cp, count: rows.length};
}

/** Budget Général balance: net receipts (adjusted for RD if excluded) minus BG expenses. */
export function computeBudgetBalance(input: {
  receipts: ReceiptsSummary;
  rd: {cp: number};
  bgGrossCp: number;
  excludeRd: boolean;
  pibEur: number | null;
}): BudgetBalance {
  const {receipts, rd, bgGrossCp, excludeRd, pibEur} = input;
  const comparableReceipts = excludeRd ? receipts.netGeneralBeforeRd - rd.cp : receipts.netGeneralBeforeRd;
  const comparableBgExpenses = excludeRd ? bgGrossCp - rd.cp : bgGrossCp;
  const balance = comparableReceipts - comparableBgExpenses;

  return {
    comparableReceipts,
    comparableBgExpenses,
    balance,
    coveragePct: comparableBgExpenses > 0 ? (comparableReceipts / comparableBgExpenses) * 100 : 0,
    rdExcluded: excludeRd,
    rdCp: rd.cp,
    pibEur,
    balancePctPib: pibEur ? (balance / pibEur) * 100 : null,
    receiptsPctPib: pibEur ? (comparableReceipts / pibEur) * 100 : null,
    expensesPctPib: pibEur ? (comparableBgExpenses / pibEur) * 100 : null
  };
}

export function summarizePensions(rows: readonly ExpenseRow[]): PensionSummary {
  const s: PensionSummary = {
    bgCat22Ae: 0,
    bgCat22Cp: 0,
    casPensionsAe: 0,
    casPensionsCp: 0,
    bgRegimesAe: 0,
    bgRegimesCp: 0,
    bgActivePersonnelAe: 0,
    bgActivePersonnelCp: 0
  };

  for (const r of rows) {
    if (r.typeBudget === 'BG' && r.titre === 2) {
      if (r.categorie === '22') {
        s.bgCat22Ae += r.ae;
        s.bgCat22Cp += r.cp;
      } else {
        s.bgActivePersonnelAe += r.ae;
        s.bgActivePersonnelCp += r.cp;
      }
    }
    if (r.typeBudget === 'CAS' && r.missionCode === 'YD') {
      s.casPensionsAe += r.ae;
      s.casPensionsCp += r.cp;
    }
    if (r.typeBudget === 'BG' && r.missionCode === 'RB') {
      s.bgRegimesAe += r.ae;
      s.bgRegimesCp += r.cp;
    }
  }
  return s;
}

export function classifyExpenseNature(r: ExpenseRow): {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
} {
  if (r.titre === 2) {
    if (r.categorie === '22' || r.missionCode === 'YD') {
      return {
        code: '2-RET',
        label: 'Titre 2 — Retraites & cotisations fonctionnaires',
        shortLabel: 'Retraites & cotisations (T2)',
        description:
          'Cotisations employeur pour les retraites des fonctionnaires (cat. 22) et pensions versées via le CAS Pensions (YD).',
        color: '#0F766E'
      };
    }
    return {
      code: '2-ACT',
      label: 'Titre 2 — Personnel en activité (salaires)',
      shortLabel: 'Salaires en activité (T2)',
      description:
        'Rémunérations d’activité, primes et indemnités des agents de l’État (cat. 21 & 23 hors pensions).',
      color: '#1D4ED8'
    };
  }

  const meta = TITRE_CATALOG[r.titre];
  return {
    code: String(r.titre),
    label: meta ? meta.label : `Titre ${r.titre}`,
    shortLabel: meta ? meta.shortLabel : `Titre ${r.titre}`,
    description: meta?.description ?? '',
    color: meta?.color ?? '#64748B'
  };
}

interface ExpenseBucket {
  code: string;
  label: string;
  ae: number;
  cp: number;
  count: number;
  subtitle?: string;
  color?: string;
}

function addToBucket(buckets: Map<string, ExpenseBucket>, key: string, r: ExpenseRow, init: () => ExpenseBucket) {
  const existing = buckets.get(key);
  if (existing) {
    existing.ae += r.ae;
    existing.cp += r.cp;
    existing.count++;
  } else {
    buckets.set(key, init());
  }
}

/** Sort buckets by metric (desc) and attach each one's share of the total. */
function rankBuckets(
  buckets: Map<string, ExpenseBucket>,
  metric: Metric,
  colorFallback: (idx: number) => string | undefined
): GroupedExpenseItem[] {
  const items = Array.from(buckets.values());
  const totalMetric = items.reduce((acc, item) => acc + item[metric], 0);
  const safeTotal = totalMetric > 0 ? totalMetric : 1;

  return items
    .sort((a, b) => b[metric] - a[metric])
    .map((item, idx) => ({
      code: item.code,
      label: item.label,
      ae: item.ae,
      cp: item.cp,
      count: item.count,
      subtitle: item.subtitle,
      sharePct: (item[metric] / safeTotal) * 100,
      color: (item.color ?? colorFallback(idx)) as string
    }));
}

export function groupExpenses(
  rows: readonly ExpenseRow[],
  dim: GroupDimension,
  metric: Metric
): GroupedExpenseItem[] {
  const buckets = new Map<string, ExpenseBucket>();

  for (const r of rows) {
    let key: string;
    let label: string;
    let subtitle: string | undefined;
    let color: string | undefined;

    if (dim === 'mission') {
      key = r.missionCode || r.missionLabel;
      label = r.missionLabel;
      subtitle = `Code ${r.missionCode} · ${r.typeBudget}`;
    } else if (dim === 'ministere') {
      key = r.ministereCode || r.ministereLabel;
      label = r.ministereLabel;
      subtitle = `Ministère ${r.ministereCode}`;
    } else {
      const nature = classifyExpenseNature(r);
      key = nature.code;
      label = nature.shortLabel;
      subtitle = nature.description;
      color = nature.color;
    }

    addToBucket(buckets, key, r, () => ({code: key, label, ae: r.ae, cp: r.cp, count: 1, subtitle, color}));
  }

  return rankBuckets(buckets, metric, (idx) => CHART_PALETTE[idx % CHART_PALETTE.length]);
}

export function breakdownByNature(rows: readonly ExpenseRow[], metric: Metric): GroupedExpenseItem[] {
  const buckets = new Map<string, ExpenseBucket>();

  for (const r of rows) {
    const nature = classifyExpenseNature(r);
    addToBucket(buckets, nature.code, r, () => ({
      code: nature.code,
      label: nature.label,
      subtitle: nature.description,
      color: nature.color,
      ae: r.ae,
      cp: r.cp,
      count: 1
    }));
  }

  // Natures always carry their own color.
  return rankBuckets(buckets, metric, () => undefined);
}

export interface TopProgramme {
  code: string;
  label: string;
  ae: number;
  cp: number;
  count: number;
}

/** Programmes ranked by metric, largest first. */
export function topProgrammes(rows: readonly ExpenseRow[], metric: Metric, limit: number): TopProgramme[] {
  const map = new Map<string, TopProgramme>();
  for (const r of rows) {
    const code = r.programmeCode || 'N/A';
    const ex = map.get(code);
    if (ex) {
      ex.ae += r.ae;
      ex.cp += r.cp;
      ex.count++;
    } else {
      map.set(code, {code, label: r.programmeLabel || `Programme ${code}`, ae: r.ae, cp: r.cp, count: 1});
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b[metric] - a[metric])
    .slice(0, limit);
}


