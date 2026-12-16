/** Explorer social-protection shaping: risk tree and regime filtering. */

import {SOCIAL_RISK_CATALOG} from '../../../shared/domain/models/social-protection';
import type {SocialProtectionRow} from '../../../shared/domain/models/social-protection';
import type {SocialProtectionSummary, SocialRegimeSummary} from '../../../shared/domain/budget-summaries/social-protection';
import {cachedNormalizedText, normalizeText} from '../../../shared/ui/formatters';

export const ETAT_SECTOR_CODE = 'S13111';

export interface SocialDetailRow {
  psCode: string;
  psLevel: number;
  psLabel: string;
  amount: number;
  etatAmount: number;
  sharePct: number;
}

export interface SocialSubRiskNode {
  psCode: string;
  label: string;
  amount: number;
  etatAmount: number;
  sharePct: number;
  details: SocialDetailRow[];
}

export interface SocialRiskTreeNode {
  psCode: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  amount: number;
  etatAmount: number;
  sharePct: number;
  subRisks: SocialSubRiskNode[];
}

export interface SocialTreeFilters {
  /** 'ALL' or a sector code (siCode). */
  sector: string;
  excludeEtat: boolean;
  query: string;
}

export interface SocialTreeIndex {
  level1: SocialProtectionRow[];
  subRisksByRisk: Map<string, SocialProtectionRow[]>;
  detailsBySub: Map<string, SocialProtectionRow[]>;
  riskSearchText: Map<string, string>;
  subSearchText: Map<string, string>;
  detailSearchText: Map<string, string>;
}

const treeIndexCache = new WeakMap<readonly SocialProtectionRow[], SocialTreeIndex>();

/** Static DREES hierarchy + normalized search strings, built once per rows array. */
function buildTreeIndex(rows: readonly SocialProtectionRow[]): SocialTreeIndex {
  const cached = treeIndexCache.get(rows);
  if (cached) return cached;

  // Deduplicate metadata by psCode across rows
  const psMetaMap = new Map<string, SocialProtectionRow>();
  for (const r of rows) {
    if (!psMetaMap.has(r.psCode)) psMetaMap.set(r.psCode, r);
  }
  const allMeta = Array.from(psMetaMap.values());
  const level1 = allMeta.filter((r) => r.psLevel === 1);
  const level2 = allMeta.filter((r) => r.psLevel === 2);
  const level34 = allMeta
    .filter((r) => r.psLevel === 3 || r.psLevel === 4)
    .sort((a, b) => a.psCode.localeCompare(b.psCode));

  const subRisksByRisk = new Map<string, SocialProtectionRow[]>();
  for (const r1 of level1) {
    subRisksByRisk.set(
      r1.psCode,
      level2.filter((r2) => r2.psCode.startsWith(r1.psCode))
    );
  }

  // Index level 3/4 details by every level-2 prefix they belong to (`startsWith(sub + '.')`).
  const level2Codes = new Set(level2.map((r) => r.psCode));
  const detailsBySub = new Map<string, SocialProtectionRow[]>();
  for (const r34 of level34) {
    let end = r34.psCode.lastIndexOf('.');
    while (end > 0) {
      const prefix = r34.psCode.slice(0, end);
      if (level2Codes.has(prefix)) {
        const list = detailsBySub.get(prefix);
        if (list) list.push(r34);
        else detailsBySub.set(prefix, [r34]);
      }
      end = prefix.lastIndexOf('.');
    }
  }

  const riskSearchText = new Map<string, string>();
  for (const r1 of level1) {
    const meta = SOCIAL_RISK_CATALOG[r1.psCode];
    riskSearchText.set(
      r1.psCode,
      normalizeText(`${r1.psCode} ${r1.psLabel} ${meta?.label ?? ''}`)
    );
  }
  const subSearchText = new Map<string, string>();
  for (const r2 of level2) {
    subSearchText.set(r2.psCode, normalizeText(`${r2.psCode} ${r2.psLabel}`));
  }
  const detailSearchText = new Map<string, string>();
  for (const r34 of level34) {
    detailSearchText.set(r34.psCode, normalizeText(`${r34.psCode} ${r34.psLabel}`));
  }

  const index: SocialTreeIndex = {
    level1,
    subRisksByRisk,
    detailsBySub,
    riskSearchText,
    subSearchText,
    detailSearchText
  };
  treeIndexCache.set(rows, index);
  return index;
}

/** Risk -> sub-risk -> detailed benefit tree for the selected sector, honouring State exclusion and search. */
export function buildSocialTree(sp: SocialProtectionSummary, filters: SocialTreeFilters): SocialRiskTreeNode[] {
  if (!sp.hasData) return [];

  const sectorFilter = filters.sector;
  const excludeEtat = filters.excludeEtat && sectorFilter !== ETAT_SECTOR_CODE;
  const q = normalizeText(filters.query);

  const rows = sp.rows;
  const sectorMap = new Map<string, number>();
  const etatMap = new Map<string, number>();
  for (const r of rows) {
    if (r.siLevel === 1 && r.siCode === ETAT_SECTOR_CODE) {
      etatMap.set(r.psCode, (etatMap.get(r.psCode) ?? 0) + r.amount);
    }
    if (sectorFilter === 'ALL') {
      if (r.siLevel === 0) sectorMap.set(r.psCode, r.amount);
    } else if (r.siLevel === 1 && r.siCode === sectorFilter) {
      sectorMap.set(r.psCode, (sectorMap.get(r.psCode) ?? 0) + r.amount);
    }
  }

  const effectiveAmount = (psCode: string): number => {
    const raw = sectorMap.get(psCode) ?? 0;
    if (!excludeEtat) return raw;
    return Math.max(0, raw - (etatMap.get(psCode) ?? 0));
  };

  const index = buildTreeIndex(rows);
  const { level1, subRisksByRisk, detailsBySub, riskSearchText, subSearchText, detailSearchText } = index;

  const totalScope = level1.reduce((acc, r) => acc + effectiveAmount(r.psCode), 0) || 1;

  return level1
    .map((r1) => {
      const meta = SOCIAL_RISK_CATALOG[r1.psCode];
      const riskAmount = effectiveAmount(r1.psCode);
      const riskEtat = etatMap.get(r1.psCode) ?? 0;

      const subRisks: SocialSubRiskNode[] = (subRisksByRisk.get(r1.psCode) ?? [])
        .map((r2) => {
          const subAmount = effectiveAmount(r2.psCode);
          const dets: SocialDetailRow[] = (detailsBySub.get(r2.psCode) ?? [])
            .map((r34) => {
              const amt = effectiveAmount(r34.psCode);
              return {
                psCode: r34.psCode,
                psLevel: r34.psLevel,
                psLabel: r34.psLabel,
                amount: amt,
                etatAmount: etatMap.get(r34.psCode) ?? 0,
                sharePct: riskAmount > 0 ? (amt / riskAmount) * 100 : 0
              };
            })
            .filter((d) => d.amount > 0);

          let details = dets;
          let matches = true;
          if (q) {
            const subHit = (subSearchText.get(r2.psCode) ?? '').includes(q);
            if (!subHit) {
              details = dets.filter((d) => (detailSearchText.get(d.psCode) ?? '').includes(q));
              matches = details.length > 0;
            }
          }
          return {
            node: {
              psCode: r2.psCode,
              label: r2.psLabel,
              amount: subAmount,
              etatAmount: etatMap.get(r2.psCode) ?? 0,
              sharePct: riskAmount > 0 ? (subAmount / riskAmount) * 100 : 0,
              details
            } as SocialSubRiskNode,
            matches
          };
        })
        .filter((s) => s.node.amount > 0 && s.matches)
        .map((s) => s.node)
        .sort((a, b) => b.amount - a.amount);

      const riskHit = !q || (riskSearchText.get(r1.psCode) ?? '').includes(q);
      return {
        node: {
          psCode: r1.psCode,
          label: meta?.label ?? r1.psLabel,
          shortLabel: meta?.shortLabel ?? r1.psLabel,
          description: meta?.description ?? r1.psLabel,
          color: meta?.color ?? '#0284C7',
          amount: riskAmount,
          etatAmount: riskEtat,
          sharePct: (riskAmount / totalScope) * 100,
          subRisks
        } as SocialRiskTreeNode,
        matches: riskHit || subRisks.length > 0
      };
    })
    .filter((r) => r.node.amount > 0 && r.matches)
    .map((r) => r.node)
    .sort((a, b) => b.amount - a.amount);
}

export function filterSocialRegimes(
  regimes: readonly SocialRegimeSummary[],
  filters: SocialTreeFilters
): SocialRegimeSummary[] {
  const excludeEtat = filters.excludeEtat && filters.sector !== ETAT_SECTOR_CODE;
  const q = normalizeText(filters.query);

  return regimes.filter((r) => {
    if (filters.sector !== 'ALL' && r.siCode !== filters.sector) return false;
    if (excludeEtat && r.siCode === ETAT_SECTOR_CODE) return false;
    if (!q) return true;
    return cachedNormalizedText(r, () => `${r.siCode} ${r.siLabel} ${r.nomRegime}`).includes(q);
  });
}
