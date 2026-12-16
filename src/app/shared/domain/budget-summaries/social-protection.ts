/** Pure budget computations (rows in, summaries out) — no Angular, DOM or hidden state.
 * `BudgetStore` wraps these in computed() signals; tests pass plain arrays. */

import type {DataSource} from '../models/dataset';
import type {SocialProtectionRow, SocialSphere} from '../models/social-protection';
import {SOCIAL_RISK_CATALOG, SOCIAL_SECTOR_CATALOG} from '../models/social-protection';

export interface SocialProtectionDatasetEntry {
  year: number;
  sourceType: DataSource;
  fileName: string;
  updatedAt?: string;
  rows: SocialProtectionRow[];
}

export interface SocialRiskSummary {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  amount: number;
  etatAmount: number;
  horsEtatAmount: number;
  sharePct: number;
}

export interface SocialSectorSummary {
  code: string;
  label: string;
  shortLabel: string;
  sphere: SocialSphere;
  description: string;
  color: string;
  amount: number;
  sharePct: number;
}

export interface SocialRegimeSummary {
  siCode: string;
  siLabel: string;
  nomRegime: string;
  sphere: SocialSphere;
  color: string;
  amount: number;
  sharePct: number;
}

export interface SocialProtectionSummary {
  hasData: boolean;
  referenceYear: number;
  isYearAligned: boolean;
  fileName: string;
  sourceType: DataSource;
  rowCount: number;
  totalAllRegimes: number;
  etatShareTotal: number;
  netExclEtatTotal: number;
  secuAndPublicExclEtatTotal: number;
  privateAndAssoTotal: number;
  etatPensionsAgents: number;
  etatInterventionSociale: number;
  etatCreditsImpot: number;
  risks: SocialRiskSummary[];
  sectors: SocialSectorSummary[];
  regimes: SocialRegimeSummary[];
  rows: SocialProtectionRow[];
}

/** Entry for `selectedYear`, else the most recent non-empty one. */
export function pickSocialProtectionEntry(
  byYear: ReadonlyMap<number, SocialProtectionDatasetEntry>,
  selectedYear: number
): SocialProtectionDatasetEntry | null {
  const exact = byYear.get(selectedYear);
  if (exact && exact.rows.length > 0) return exact;
  const sortedYears = Array.from(byYear.keys()).sort((a, b) => b - a);
  for (const yr of sortedYears) {
    const entry = byYear.get(yr);
    if (entry && entry.rows.length > 0) return entry;
  }
  return null;
}

export function summarizeSocialProtection(
  entry: SocialProtectionDatasetEntry | null,
  selectedYear: number
): SocialProtectionSummary {
  if (!entry || entry.rows.length === 0) {
    return {
      hasData: false,
      referenceYear: selectedYear,
      isYearAligned: false,
      fileName: '',
      sourceType: 'bundled',
      rowCount: 0,
      totalAllRegimes: 0,
      etatShareTotal: 0,
      netExclEtatTotal: 0,
      secuAndPublicExclEtatTotal: 0,
      privateAndAssoTotal: 0,
      etatPensionsAgents: 0,
      etatInterventionSociale: 0,
      etatCreditsImpot: 0,
      risks: [],
      sectors: [],
      regimes: [],
      rows: []
    };
  }

  const rows = entry.rows;
  const rootRow = rows.find((r) => r.psLevel === 0 && r.siLevel === 0);
  const totalAllRegimes =
    rootRow?.amount ??
    rows.filter((r) => r.psLevel === 1 && r.siLevel === 0).reduce((acc, r) => acc + r.amount, 0);
  const safeTotal = totalAllRegimes > 0 ? totalAllRegimes : 1;

  // Sector totals (psLevel = 0, siLevel = 1)
  const sectors: SocialSectorSummary[] = rows
    .filter((r) => r.psLevel === 0 && r.siLevel === 1)
    .map((r) => {
      const meta = SOCIAL_SECTOR_CATALOG[r.siCode];
      return {
        code: r.siCode,
        label: meta?.label ?? (r.siLabel || r.siCode),
        shortLabel: meta?.shortLabel ?? (r.siLabel || r.siCode),
        sphere: meta?.sphere ?? 'secu_public',
        description: meta?.description ?? r.siLabel,
        color: meta?.color ?? '#64748B',
        amount: r.amount,
        sharePct: (r.amount / safeTotal) * 100
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const etatShareTotal = sectors.find((s) => s.code === 'S13111')?.amount ?? 0;
  const netExclEtatTotal = Math.max(0, totalAllRegimes - etatShareTotal);
  const secuAndPublicExclEtatTotal = sectors
    .filter((s) => s.sphere === 'secu_public')
    .reduce((acc, s) => acc + s.amount, 0);
  const privateAndAssoTotal = sectors
    .filter((s) => s.sphere === 'prive_asso')
    .reduce((acc, s) => acc + s.amount, 0);

  // State (S13111) breakdown by regime (psLevel=0, siLevel=2, siCode=S13111)
  let etatPensionsAgents = 0;
  let etatInterventionSociale = 0;
  let etatCreditsImpot = 0;
  for (const r of rows) {
    if (r.psLevel !== 0 || r.siLevel !== 2 || r.siCode !== 'S13111') continue;
    const lower = r.nomRegime.toLowerCase();
    if (lower.includes('agent')) etatPensionsAgents += r.amount;
    else if (lower.includes('imp')) etatCreditsImpot += r.amount;
    else etatInterventionSociale += r.amount;
  }

  // State share per risk (psLevel = 1, siLevel = 1, siCode = S13111)
  const etatByRisk = new Map<string, number>();
  for (const r of rows) {
    if (r.psLevel === 1 && r.siLevel === 1 && r.siCode === 'S13111') {
      etatByRisk.set(r.psCode, (etatByRisk.get(r.psCode) ?? 0) + r.amount);
    }
  }

  // Risks (psLevel = 1, siLevel = 0)
  const risks: SocialRiskSummary[] = rows
    .filter((r) => r.psLevel === 1 && r.siLevel === 0)
    .map((r) => {
      const meta = SOCIAL_RISK_CATALOG[r.psCode];
      const etatAmount = etatByRisk.get(r.psCode) ?? 0;
      return {
        code: r.psCode,
        label: meta?.label ?? (r.psLabel || r.risque),
        shortLabel: meta?.shortLabel ?? (r.psLabel || r.risque),
        description: meta?.description ?? r.psLabel,
        color: meta?.color ?? '#0284C7',
        amount: r.amount,
        etatAmount,
        horsEtatAmount: Math.max(0, r.amount - etatAmount),
        sharePct: (r.amount / safeTotal) * 100
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Regimes (psLevel = 0, siLevel = 2)
  const regimes: SocialRegimeSummary[] = rows
    .filter((r) => r.psLevel === 0 && r.siLevel === 2)
    .map((r) => {
      const meta = SOCIAL_SECTOR_CATALOG[r.siCode];
      return {
        siCode: r.siCode,
        siLabel: meta?.shortLabel ?? r.siLabel,
        nomRegime: r.nomRegime || r.siLabel,
        sphere: meta?.sphere ?? 'secu_public',
        color: meta?.color ?? '#64748B',
        amount: r.amount,
        sharePct: (r.amount / safeTotal) * 100
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    hasData: true,
    referenceYear: entry.year,
    isYearAligned: entry.year === selectedYear,
    fileName: entry.fileName,
    sourceType: entry.sourceType,
    rowCount: rows.length,
    totalAllRegimes,
    etatShareTotal,
    netExclEtatTotal,
    secuAndPublicExclEtatTotal,
    privateAndAssoTotal,
    etatPensionsAgents,
    etatInterventionSociale,
    etatCreditsImpot,
    risks,
    sectors,
    regimes,
    rows
  };
}
