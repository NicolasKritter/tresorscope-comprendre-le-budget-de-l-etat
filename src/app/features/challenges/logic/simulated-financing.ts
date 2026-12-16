/** Social-financing simulation: per-source overrides (State-funded transfers flagged). */

import type {SimFinancingLine} from '../../../shared/domain/models/simulation';
import type {SocialFinancingSummary} from '../../../shared/domain/social-financing';
import {pctChange, setOrClear} from './simulation-overrides';

export function buildFinancingLines(
  fin: SocialFinancingSummary,
  overrides: Record<string, number>
): SimFinancingLine[] {
  return fin.sources.map((s) => {
    const isModified = s.label in overrides;
    const simAmount = isModified ? overrides[s.label] : s.amount;
    const deltaEur = simAmount - s.amount;
    return {
      key: s.label,
      label: s.label,
      includesEtat: s.includesEtat,
      baseAmount: s.amount,
      simAmount,
      deltaEur,
      deltaPct: pctChange(s.amount, deltaEur),
      isModified
    };
  });
}

export function setFinancingAmount(
  current: Record<string, number>,
  key: string,
  baseAmount: number,
  targetEur: number
): Record<string, number> {
  const next = { ...current };
  setOrClear(next, key, Math.max(0, targetEur), baseAmount);
  return next;
}

export function applyPctToFinancingLines(
  current: Record<string, number>,
  lines: readonly SimFinancingLine[],
  pct: number
): Record<string, number> {
  const next = { ...current };
  for (const l of lines) setOrClear(next, l.key, Math.max(0, l.baseAmount * (1 + pct / 100)), l.baseAmount);
  return next;
}
