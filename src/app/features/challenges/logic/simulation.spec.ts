import type { ExpenseBucket, SimSocialNode } from '../../../shared/domain/models/simulation';
import type { SocialProtectionSummary } from '../../../shared/domain/budget-summaries/social-protection';
import {
  applyPctToBuckets,
  applyTargetToBuckets,
  buildMissionNodes,
  buildTitreNodes,
  listModifiedMissions
} from './simulated-expenses';
import { clearKeys } from './simulation-overrides';
import { setReceiptAmount } from './simulated-receipts';
import { scaleSocialLeaves } from './simulated-social-protection';
import { computeSimSummary } from './simulation-summary';

function bucket(key: string, baseCp: number, over: Partial<ExpenseBucket> = {}): ExpenseBucket {
  const [missionCode, programmeCode, natureCode] = key.split('::');
  return {
    key, missionCode, missionLabel: missionCode, ministereLabel: 'M', programmeCode, programmeLabel: programmeCode,
    titre: 3, natureCode, natureLabel: natureCode, natureShortLabel: natureCode, natureDescription: '',
    natureColor: '#000', baseAe: baseCp, baseCp, ...over
  };
}

describe('simulation overrides', () => {
  const b1 = bucket('A::p1::3', 100);
  const b2 = bucket('A::p1::2-ACT', 300);

  it('applies a percentage and does not mutate its input', () => {
    const input = {};
    const out = applyPctToBuckets(input, [b1], 10);
    expect(out[b1.key]).toBeCloseTo(110);
    expect(Object.keys(out)).toEqual([b1.key]);
    expect(input).toEqual({});
  });

  it('drops an override that returns to its base value', () => {
    const out = applyPctToBuckets({ [b1.key]: 110 }, [b1], 0);
    expect(out).toEqual({});
  });

  it('never goes below zero', () => {
    expect(applyPctToBuckets({}, [b1], -250)[b1.key]).toBe(0);
  });

  it('rescales a group to a target while keeping relative weights', () => {
    const out = applyTargetToBuckets({}, [b1, b2], 800);
    expect(out[b1.key]).toBeCloseTo(200);
    expect(out[b2.key]).toBeCloseTo(600);
  });

  it('distributes evenly when the whole group has a zero base and zero current', () => {
    const z1 = bucket('Z::p::3', 0);
    const z2 = bucket('Z::q::3', 0);
    const out = applyTargetToBuckets({}, [z1, z2], 500);
    expect(out).toEqual({ [z1.key]: 250, [z2.key]: 250 });
  });

  it('revives a group that was overridden to zero, using base weights', () => {
    const out = applyTargetToBuckets({ [b1.key]: 0, [b2.key]: 0 }, [b1, b2], 200);
    expect(out[b1.key]).toBeCloseTo(50);
    expect(out[b2.key]).toBeCloseTo(150);
    // a target equal to the base total means "no override at all"
    expect(applyTargetToBuckets({ [b1.key]: 0, [b2.key]: 0 }, [b1, b2], 400)).toEqual({});
  });

  it('sets and clears a receipt amount', () => {
    expect(setReceiptAmount({}, 'k', 100, 150)).toEqual({ k: 150 });
    expect(setReceiptAmount({ k: 150 }, 'k', 100, 100.4)).toEqual({});
    expect(clearKeys({ a: 1, b: 2 }, ['a'])).toEqual({ b: 2 });
  });

  it('scales social leaves from their base amount', () => {
    const node = { leaves: [{ code: 'L1', base: 100 }, { code: 'L2', base: 50 }] } as SimSocialNode;
    expect(scaleSocialLeaves({}, [node], 1.5)).toEqual({ L1: 150, L2: 75 });
    expect(scaleSocialLeaves({ L1: 150 }, [node], 1)).toEqual({});
  });
});

describe('simulation trees', () => {
  const buckets = [bucket('A::p1::3', 100), bucket('A::p1::2-ACT', 300), bucket('B::p2::3', 600)];

  it('aggregates missions with simulated amounts and shares', () => {
    const nodes = buildMissionNodes(buckets, { 'B::p2::3': 300 });
    expect(nodes.map((m) => m.code)).toEqual(['B', 'A']); // sorted by base
    const b = nodes[0];
    expect(b.simCp).toBe(300);
    expect(b.deltaPct).toBeCloseTo(-50);
    expect(b.isModified).toBe(true);
    expect(nodes.reduce((s, m) => s + m.sharePct, 0)).toBeCloseTo(100);
    expect(nodes[1].salairesBaseCp).toBe(300);
  });

  it('groups by nature and lists only modified missions', () => {
    expect(buildTitreNodes(buckets, {}).map((t) => t.natureCode).sort()).toEqual(['2-ACT', '3']);
    const mods = listModifiedMissions(buckets, { 'A::p1::3': 200 });
    expect(mods.map((m) => m.code)).toEqual(['A']);
    expect(mods[0].deltaEur).toBe(100);
  });
});

describe('computeSimSummary', () => {
  const emptySocial = { hasData: false, totalAllRegimes: 0, etatShareTotal: 0, referenceYear: 2025 } as SocialProtectionSummary;
  const base = {
    receiptLines: [], allBuckets: [bucket('A::p::3', 100)], expenseOverrides: {}, rdCp: 0, excludeRd: false,
    social: emptySocial, socialRiskNodes: [], pibEur: null as number | null
  };

  it('has no change without overrides', () => {
    const s = computeSimSummary(base);
    expect(s.expensesDelta).toBe(0);
    expect(s.balanceImprovement).toBe(0);
    expect(s.balancePctPib).toBeNull();
  });

  it('never lets net social go negative when State overlap exceeds the total', () => {
    const social = { hasData: true, totalAllRegimes: 100, etatShareTotal: 150, referenceYear: 2025 } as SocialProtectionSummary;
    const node = { simAmount: 100, simEtatAmount: 150 } as SimSocialNode;
    const s = computeSimSummary({ ...base, social, socialRiskNodes: [node] });
    expect(s.simSocialNetExclEtat).toBe(0);
    expect(s.baseSocialNetExclEtat).toBe(0);
  });

  it('expresses the balance in points of PIB when a PIB is known', () => {
    const s = computeSimSummary({ ...base, pibEur: 1000 });
    expect(s.balancePctPib).toBeCloseTo(-10);
  });
});
