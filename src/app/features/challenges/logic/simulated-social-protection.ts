/** Social-protection simulation: DREES risk tree with leaf-level overrides. */

import type {SimSocialLeaf, SimSocialNode} from '../../../shared/domain/models/simulation';
import type {SocialProtectionSummary} from '../../../shared/domain/budget-summaries/social-protection';
import {setOrClear} from './simulation-overrides';

/** Lowercase, accent-free text used for search; kept here so the builders have no UI dependency. */
export type Normalizer = (value: string) => string;

interface RawSocialNode {
  code: string;
  label: string;
  level: number;
  amount: number;
}

interface PreparedSocialNode {
  code: string;
  label: string;
  description: string;
  color: string;
  depth: number;
  baseAmount: number;
  leaves: SimSocialLeaf[];
  children: PreparedSocialNode[];
  selfText: string;
  searchText: string;
}

interface PreparedSocialRisk {
  shortLabel: string;
  etatAmount: number;
  root: PreparedSocialNode;
}

interface PreparedSocialTree {
  normalize: Normalizer;
  risks: PreparedSocialRisk[];
}

const preparedTreeCache = new WeakMap<SocialProtectionSummary, PreparedSocialTree>();

/** E11-11.1.01 -> E11-11.1 -> E11-11 -> E11-1 */
function socialParentCode(code: string, level: number): string {
  return level >= 3 ? code.slice(0, Math.max(0, code.lastIndexOf('.'))) : code.slice(0, -1);
}

function prepareSocialTree(sp: SocialProtectionSummary, normalize: Normalizer): PreparedSocialTree {
  const cached = preparedTreeCache.get(sp);
  if (cached && cached.normalize === normalize) return cached;

  // Static tree: levels 2-4 of the DREES file ("Total tous régimes" rows), grouped by parent code.
  const childrenByParent = new Map<string, RawSocialNode[]>();
  for (const r of sp.rows) {
    if (r.siLevel !== 0 || r.psLevel < 2 || r.psLevel > 4) continue;
    const parent = socialParentCode(r.psCode, r.psLevel);
    const list = childrenByParent.get(parent) ?? [];
    list.push({ code: r.psCode, label: r.psLabel || r.risque || r.psCode, level: r.psLevel, amount: r.amount });
    childrenByParent.set(parent, list);
  }
  for (const list of childrenByParent.values()) {
    list.sort((x, y) => x.code.localeCompare(y.code, undefined, { numeric: true }));
  }

  const prepareNode = (
    code: string,
    label: string,
    baseAmount: number,
    depth: number,
    color: string,
    description: string
  ): PreparedSocialNode => {
    const children = (childrenByParent.get(code) ?? []).map((k) =>
      prepareNode(k.code, k.label, k.amount, depth + 1, color, '')
    );
    const leaves: SimSocialLeaf[] =
      children.length > 0 ? children.flatMap((c) => c.leaves) : [{ code, base: baseAmount }];
    const selfText = normalize(`${code} ${label}`);
    return {
      code,
      label,
      description,
      color,
      depth,
      baseAmount,
      leaves,
      children,
      selfText,
      searchText: [selfText, ...children.map((c) => c.searchText)].join(' ')
    };
  };

  const risks = sp.risks.map((r) => {
    const root = prepareNode(r.code, r.label, r.amount, 0, r.color, r.description);
    return {
      shortLabel: r.shortLabel,
      etatAmount: r.etatAmount,
      root
    };
  });

  const prepared: PreparedSocialTree = { normalize, risks };
  preparedTreeCache.set(sp, prepared);
  return prepared;
}

export function buildSocialRiskNodes(
  sp: SocialProtectionSummary,
  overrides: Record<string, number>,
  normalize: Normalizer
): SimSocialNode[] {
  if (!sp.hasData) return [];

  const prepared = prepareSocialTree(sp, normalize);

  const buildLiveNode = (p: PreparedSocialNode): SimSocialNode => {
    const children = p.children.map((c) => buildLiveNode(c));
    const leaves = p.leaves;
    let deltaFromLeaves = 0;
    let isModified = false;
    for (const leaf of leaves) {
      if (leaf.code in overrides) {
        isModified = true;
        deltaFromLeaves += overrides[leaf.code] - leaf.base;
      }
    }
    const simAmount = Math.max(0, p.baseAmount + deltaFromLeaves);
    for (const c of children) {
      c.sharePct = simAmount > 0 ? (c.simAmount / simAmount) * 100 : 0;
    }
    return {
      code: p.code,
      label: p.label,
      shortLabel: p.label,
      description: p.description,
      color: p.color,
      depth: p.depth,
      baseAmount: p.baseAmount,
      simAmount,
      baseEtatAmount: 0,
      simEtatAmount: 0,
      horsEtatSimAmount: 0,
      deltaEur: simAmount - p.baseAmount,
      deltaPct: p.baseAmount > 0 ? ((simAmount - p.baseAmount) / p.baseAmount) * 100 : 0,
      sharePct: 0,
      isModified,
      children,
      leaves,
      selfText: p.selfText,
      searchText: p.searchText
    };
  };

  const prelim = prepared.risks.map((risk) => {
    const node = buildLiveNode(risk.root);
    node.shortLabel = risk.shortLabel;
    const ratio = risk.root.baseAmount > 0 ? node.simAmount / risk.root.baseAmount : 1;
    node.baseEtatAmount = risk.etatAmount;
    node.simEtatAmount = risk.etatAmount * ratio;
    node.horsEtatSimAmount = Math.max(0, node.simAmount - node.simEtatAmount);
    return node;
  });

  const totalSim = prelim.reduce((s, r) => s + r.simAmount, 0) || 1;
  for (const r of prelim) r.sharePct = (r.simAmount / totalSim) * 100;
  return prelim;
}

/** Scale every leaf of the nodes from its base amount (proportional distribution to descendants). */
export function scaleSocialLeaves(
  current: Record<string, number>,
  nodes: readonly SimSocialNode[],
  factor: number
): Record<string, number> {
  const next = { ...current };
  for (const n of nodes) {
    for (const leaf of n.leaves) setOrClear(next, leaf.code, Math.max(0, leaf.base * factor), leaf.base);
  }
  return next;
}
