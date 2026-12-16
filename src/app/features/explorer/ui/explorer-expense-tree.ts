/** Explorer expense shaping: accent-insensitive search, filters and the mission tree. */

import type { Metric } from '../../../shared/domain/budget-summaries/expenses';
import type { ExpenseRow } from '../../../shared/domain/models/expenses';
import { cachedNormalizedText, normalizeText } from '../../../shared/ui/formatters';

export interface ProgrammeNode {
  code: string;
  label: string;
  ae: number;
  cp: number;
  rows: ExpenseRow[];
}

export interface MissionNode {
  code: string;
  label: string;
  ministere: string;
  typeBudget: string;
  ae: number;
  cp: number;
  sharePct: number;
  programmes: ProgrammeNode[];
}

export const metricOf = (r: { ae: number; cp: number }, metric: Metric): number => (metric === 'cp' ? r.cp : r.ae);

/** Normalized searchable text for a row, computed once per immutable row object. */
function expenseSearchText(r: ExpenseRow): string {
  return cachedNormalizedText(
    r,
    () =>
      `${r.missionCode} ${r.missionLabel} ${r.ministereLabel} ${r.programmeCode} ${r.programmeLabel} ${r.actionLabel} ${r.sousActionLabel}`
  );
}

/** Rows whose mission / programme / action text contains the (accent-insensitive) query. */
export function searchExpenseRows(rows: readonly ExpenseRow[], query: string): readonly ExpenseRow[] {
  const q = normalizeText(query);
  if (!q) return rows;
  return rows.filter((r) => expenseSearchText(r).includes(q));
}

export function filterRowsByTitre(rows: readonly ExpenseRow[], titreFilter: string): readonly ExpenseRow[] {
  return titreFilter === 'ALL' ? rows : rows.filter((r) => String(r.titre) === titreFilter);
}

export function rowsOfMission(rows: readonly ExpenseRow[], missionCode: string | null): readonly ExpenseRow[] {
  return missionCode ? rows.filter((r) => (r.missionCode || '—') === missionCode) : rows;
}

export function sumMetric(rows: readonly ExpenseRow[], metric: Metric): number {
  return rows.reduce((acc, r) => acc + Math.max(0, metricOf(r, metric)), 0);
}

export function buildMissionTree(rows: readonly ExpenseRow[]): MissionNode[] {
  const totalCp = rows.reduce((acc, r) => acc + r.cp, 0) || 1;
  const missionMap = new Map<
    string,
    {
      code: string;
      label: string;
      ministere: string;
      typeBudget: string;
      ae: number;
      cp: number;
      progMap: Map<string, ProgrammeNode>;
    }
  >();

  for (const r of rows) {
    const mKey = r.missionCode || r.missionLabel;
    let mNode = missionMap.get(mKey);
    if (!mNode) {
      mNode = {
        code: r.missionCode || '—',
        label: r.missionLabel,
        ministere: r.ministereLabel,
        typeBudget: r.typeBudget,
        ae: 0,
        cp: 0,
        progMap: new Map()
      };
      missionMap.set(mKey, mNode);
    }
    mNode.ae += r.ae;
    mNode.cp += r.cp;

    const pKey = r.programmeCode || '000';
    let pNode = mNode.progMap.get(pKey);
    if (!pNode) {
      pNode = { code: pKey, label: r.programmeLabel || `Programme ${pKey}`, ae: 0, cp: 0, rows: [] };
      mNode.progMap.set(pKey, pNode);
    }
    pNode.ae += r.ae;
    pNode.cp += r.cp;
    pNode.rows.push(r);
  }

  return Array.from(missionMap.values())
    .map((m) => ({
      code: m.code,
      label: m.label,
      ministere: m.ministere,
      typeBudget: m.typeBudget,
      ae: m.ae,
      cp: m.cp,
      sharePct: (m.cp / totalCp) * 100,
      programmes: Array.from(m.progMap.values())
        .map((p) => {
          p.rows.sort((a, b) => b.cp - a.cp);
          return p;
        })
        .sort((a, b) => b.cp - a.cp)
    }))
    .sort((a, b) => b.cp - a.cp);
}
