/** Expense simulation: atomic BG buckets, mission/titre trees and bucket mutations. */

import {TITRE_CATALOG} from '../../../shared/domain/models/expenses';
import type {ExpenseRow} from '../../../shared/domain/models/expenses';
import type {ExpenseBucket, ModifiedMission, NatureMeta, SimMissionNode, SimNatureInProgNode, SimProgrammeNode, SimTitreNode} from '../../../shared/domain/models/simulation';
import {pctChange, setOrClear} from './simulation-overrides';

const simOf = (b: ExpenseBucket, overrides: Record<string, number>): number => overrides[b.key] ?? b.baseCp;
export const sumBase = (bs: readonly ExpenseBucket[]): number => bs.reduce((s, b) => s + b.baseCp, 0);
export const sumSim = (bs: readonly ExpenseBucket[], o: Record<string, number>): number =>
  bs.reduce((s, b) => s + simOf(b, o), 0);

export const NATURE_FILTER_OPTIONS: readonly NatureMeta[] = [
  {
    code: '2-ACT',
    label: 'Titre 2 — Salaires en activité',
    shortLabel: 'Salaires (T2)',
    description: 'Rémunérations d’activité, primes et indemnités des agents de l’État (cat. 21 & 23).',
    color: '#1D4ED8'
  },
  {
    code: '2-RET',
    label: 'Titre 2 — Retraites & cotisations',
    shortLabel: 'Retraites (T2)',
    description: 'Cotisations employeur pour les retraites des fonctionnaires (cat. 22).',
    color: '#0F766E'
  },
  ...Object.values(TITRE_CATALOG)
    .filter((t) => t.titre !== 2)
    .map((t) => ({
      code: String(t.titre),
      label: t.label,
      shortLabel: t.shortLabel,
      description: t.description,
      color: t.color
    }))
];

export function classifyBucketNature(titre: number, categorie: string, missionCode: string): NatureMeta {
  if (titre === 2) {
    if (categorie === '22' || missionCode === 'YD') {
      return {
        code: '2-RET',
        label: 'Titre 2 — Retraites & cotisations fonctionnaires',
        shortLabel: 'Retraites (T2)',
        description: 'Cotisations employeur pour les retraites des fonctionnaires (cat. 22).',
        color: '#0F766E'
      };
    }
    return {
      code: '2-ACT',
      label: 'Titre 2 — Personnel en activité (salaires)',
      shortLabel: 'Salaires (T2)',
      description: 'Rémunérations d’activité, primes et indemnités des agents de l’État (cat. 21 & 23).',
      color: '#1D4ED8'
    };
  }

  const meta = TITRE_CATALOG[titre];
  return {
    code: String(titre),
    label: meta?.label ?? `Titre ${titre}`,
    shortLabel: meta?.shortLabel ?? `Titre ${titre}`,
    description: meta?.description ?? '',
    color: meta?.color ?? '#64748B'
  };
}

/** Atomic Budget Général buckets: (mission, programme, nature), T2 split into salaires / retraites. */
export function buildExpenseBuckets(depenses: readonly ExpenseRow[], excludeRd: boolean): ExpenseBucket[] {
  const map = new Map<string, ExpenseBucket>();

  for (const r of depenses) {
    if (r.typeBudget !== 'BG') continue;
    if (excludeRd && r.missionCode === 'RD') continue;

    const mCode = r.missionCode || '—';
    const pCode = r.programmeCode || '000';
    const nature = classifyBucketNature(r.titre, r.categorie, mCode);
    const key = `${mCode}::${pCode}::${nature.code}`;
    const existing = map.get(key);
    if (existing) {
      existing.baseAe += r.ae;
      existing.baseCp += r.cp;
    } else {
      map.set(key, {
        key,
        missionCode: mCode,
        missionLabel: r.missionLabel,
        ministereLabel: r.ministereLabel,
        programmeCode: pCode,
        programmeLabel: r.programmeLabel || `Programme ${pCode}`,
        titre: r.titre,
        natureCode: nature.code,
        natureLabel: nature.label,
        natureShortLabel: nature.shortLabel,
        natureDescription: nature.description,
        natureColor: nature.color,
        baseAe: r.ae,
        baseCp: r.cp
      });
    }
  }

  return Array.from(map.values());
}

/** Missions -> programmes -> natures, with simulated amounts from `overrides`. */
export function buildMissionNodes(
  buckets: readonly ExpenseBucket[],
  overrides: Record<string, number>
): SimMissionNode[] {
  const missionMap = new Map<
    string,
    {
      code: string;
      label: string;
      ministere: string;
      buckets: ExpenseBucket[];
      progMap: Map<string, { code: string; label: string; buckets: ExpenseBucket[] }>;
    }
  >();

  for (const b of buckets) {
    let m = missionMap.get(b.missionCode);
    if (!m) {
      m = {
        code: b.missionCode,
        label: b.missionLabel,
        ministere: b.ministereLabel,
        buckets: [],
        progMap: new Map()
      };
      missionMap.set(b.missionCode, m);
    }
    m.buckets.push(b);

    const pKey = `${b.missionCode}::${b.programmeCode}`;
    let p = m.progMap.get(pKey);
    if (!p) {
      p = { code: b.programmeCode, label: b.programmeLabel, buckets: [] };
      m.progMap.set(pKey, p);
    }
    p.buckets.push(b);
  }

  const totalSimAll =
    Array.from(missionMap.values()).reduce((sum, m) => sum + sumSim(m.buckets, overrides), 0) || 1;

  return Array.from(missionMap.values())
    .map((m) => {
      const programmes: SimProgrammeNode[] = Array.from(m.progMap.values())
        .map((p) => {
          let baseCp = 0;
          let simCp = 0;
          let salairesBaseCp = 0;
          let salairesSimCp = 0;
          let retraitesBaseCp = 0;
          let retraitesSimCp = 0;
          let isModified = false;
          for (const b of p.buckets) {
            const bSim = simOf(b, overrides);
            baseCp += b.baseCp;
            simCp += bSim;
            const modified = b.key in overrides;
            if (modified) isModified = true;
            if (b.natureCode === '2-ACT') {
              salairesBaseCp += b.baseCp;
              salairesSimCp += bSim;
            } else if (b.natureCode === '2-RET') {
              retraitesBaseCp += b.baseCp;
              retraitesSimCp += bSim;
            }
          }

          const deltaEur = simCp - baseCp;

          p.buckets.sort((a, b) => b.baseCp - a.baseCp);

          const natureRows: SimNatureInProgNode[] = p.buckets.map((bucket) => {
            const nSim = simOf(bucket, overrides);
            const nDeltaEur = nSim - bucket.baseCp;
            return {
              bucket,
              baseCp: bucket.baseCp,
              simCp: nSim,
              deltaEur: nDeltaEur,
              deltaPct: pctChange(bucket.baseCp, nDeltaEur),
              shareInProgPct: simCp > 0 ? (nSim / simCp) * 100 : 0,
              isModified: bucket.key in overrides
            };
          });

          const titreParts: string[] = [];
          for (const b of p.buckets) {
            if (titreParts.length >= 3) break;
            if (b.baseCp <= 0) continue;
            const tag =
              b.natureCode === '2-ACT' ? 'T2 Sal.' : b.natureCode === '2-RET' ? 'T2 Ret.' : `T${b.titre}`;
            titreParts.push(`${tag} ${Math.round((b.baseCp / (baseCp || 1)) * 100)}%`);
          }

          return {
            key: `${m.code}::${p.code}`,
            missionCode: m.code,
            code: p.code,
            label: p.label,
            baseCp,
            simCp,
            salairesBaseCp,
            salairesSimCp,
            retraitesBaseCp,
            retraitesSimCp,
            deltaEur,
            deltaPct: pctChange(baseCp, deltaEur),
            isModified,
            titreSummary: titreParts.join(' · ') || 'Dotation',
            natureRows,
            buckets: p.buckets
          };
        })
        .sort((a, b) => b.baseCp - a.baseCp);

      let baseCp = 0;
      let simCp = 0;
      let salairesBaseCp = 0;
      let salairesSimCp = 0;
      let retraitesBaseCp = 0;
      let retraitesSimCp = 0;
      let isModified = false;
      for (const p of programmes) {
        baseCp += p.baseCp;
        simCp += p.simCp;
        salairesBaseCp += p.salairesBaseCp;
        salairesSimCp += p.salairesSimCp;
        retraitesBaseCp += p.retraitesBaseCp;
        retraitesSimCp += p.retraitesSimCp;
        if (p.isModified) isModified = true;
      }
      const deltaEur = simCp - baseCp;

      return {
        code: m.code,
        label: m.label,
        ministere: m.ministere,
        baseCp,
        simCp,
        salairesBaseCp,
        salairesSimCp,
        retraitesBaseCp,
        retraitesSimCp,
        deltaEur,
        deltaPct: pctChange(baseCp, deltaEur),
        sharePct: (simCp / totalSimAll) * 100,
        isModified,
        isDebtMission: m.code === 'EB',
        isRdMission: m.code === 'RD',
        programmes,
        buckets: m.buckets
      };
    })
    .sort((a, b) => b.baseCp - a.baseCp);
}

/** Buckets grouped by nature (T2 split into salaires vs retraites). */
export function buildTitreNodes(
  buckets: readonly ExpenseBucket[],
  overrides: Record<string, number>
): SimTitreNode[] {
  const map = new Map<string, ExpenseBucket[]>();
  for (const b of buckets) {
    const list = map.get(b.natureCode) ?? [];
    list.push(b);
    map.set(b.natureCode, list);
  }

  const totalSimAll = sumSim(buckets, overrides) || 1;

  return Array.from(map.entries())
    .map(([natureCode, list]) => {
      const sample = list[0];
      const baseCp = sumBase(list);
      const simCp = sumSim(list, overrides);
      const deltaEur = simCp - baseCp;
      return {
        natureCode,
        label: sample.natureLabel,
        shortLabel: sample.natureShortLabel,
        description: sample.natureDescription,
        color: sample.natureColor,
        baseCp,
        simCp,
        deltaEur,
        deltaPct: pctChange(baseCp, deltaEur),
        sharePct: (simCp / totalSimAll) * 100,
        isModified: list.some((b) => b.key in overrides),
        buckets: list
      };
    })
    .sort((a, b) => b.baseCp - a.baseCp);
}

/** Missions with at least one overridden bucket, largest absolute change first. */
export function listModifiedMissions(
  buckets: readonly ExpenseBucket[],
  overrides: Record<string, number>
): ModifiedMission[] {
  const modifiedMissionCodes = new Set<string>();
  for (const b of buckets) {
    if (b.key in overrides) modifiedMissionCodes.add(b.missionCode);
  }
  if (modifiedMissionCodes.size === 0) return [];

  const mMap = new Map<string, Omit<ModifiedMission, 'deltaEur' | 'deltaPct'>>();

  for (const b of buckets) {
    if (!modifiedMissionCodes.has(b.missionCode)) continue;
    let m = mMap.get(b.missionCode);
    if (!m) {
      m = { code: b.missionCode, label: b.missionLabel, baseCp: 0, simCp: 0, buckets: [] };
      mMap.set(b.missionCode, m);
    }
    m.baseCp += b.baseCp;
    m.simCp += simOf(b, overrides);
    m.buckets.push(b);
  }

  return Array.from(mMap.values())
    .map((m) => {
      const deltaEur = m.simCp - m.baseCp;
      return { ...m, deltaEur, deltaPct: pctChange(m.baseCp, deltaEur) };
    })
    .sort((a, b) => Math.abs(b.deltaEur) - Math.abs(a.deltaEur));
}

/** Scale each bucket's base amount by (1 + pct/100). */
export function applyPctToBuckets(
  current: Record<string, number>,
  buckets: readonly ExpenseBucket[],
  pct: number
): Record<string, number> {
  const next = { ...current };
  const factor = 1 + pct / 100;
  for (const b of buckets) setOrClear(next, b.key, Math.max(0, b.baseCp * factor), b.baseCp);
  return next;
}

/** Rescale the buckets so their simulated total becomes `targetCp`, keeping their relative weights. */
export function applyTargetToBuckets(
  current: Record<string, number>,
  buckets: readonly ExpenseBucket[],
  targetCp: number
): Record<string, number> {
  const next = { ...current };
  const safeTarget = Math.max(0, targetCp);
  const currentSimSum = buckets.reduce((s, b) => s + (next[b.key] ?? b.baseCp), 0);
  const baseSum = sumBase(buckets);

  if (currentSimSum > 0) {
    const ratio = safeTarget / currentSimSum;
    for (const b of buckets) {
      setOrClear(next, b.key, Math.max(0, (next[b.key] ?? b.baseCp) * ratio), b.baseCp);
    }
  } else if (baseSum > 0) {
    const ratio = safeTarget / baseSum;
    for (const b of buckets) setOrClear(next, b.key, Math.max(0, b.baseCp * ratio), b.baseCp);
  } else {
    const share = safeTarget / buckets.length;
    for (const b of buckets) setOrClear(next, b.key, share, b.baseCp);
  }
  return next;
}
