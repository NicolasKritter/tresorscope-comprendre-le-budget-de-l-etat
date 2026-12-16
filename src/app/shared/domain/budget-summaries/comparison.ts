/** Pure budget computations (rows in, summaries out) — no Angular, DOM or hidden state.
 * `BudgetStore` wraps these in computed() signals; tests pass plain arrays. */

import type {DataSource, YearBudgetDataset} from '../models/dataset';
import type {BudgetScope} from '../models/expenses';
import type {SocialFinancingSummary} from '../social-financing';
import type {SocialProtectionSummary} from './social-protection';

export const POPULATION_FRANCE = 68_400_000;

export interface YearComparisonRow {
  year: number;
  sourceType: DataSource;
  hasRecettes: boolean;
  hasDepenses: boolean;
  pibEur: number | null;
  netReceipts: number;
  grossReceipts: number;
  totalPsr: number;
  bgCpGross: number;
  bgCpExclRd: number;
  rdAmount: number;
  deficit: number;
  deficitPctPib: number | null;
  netReceiptsPctPib: number | null;
  bgCpGrossPctPib: number | null;
  bgCpExclRdPctPib: number | null;
  topMissions: {code: string; label: string; cp: number}[];
}

export interface ConsolidatedBudgetSummary {
  plfYear: number;
  socialYear: number;
  isSameYear: boolean;
  plfScopeCode: BudgetScope;
  plfExpenses: number;
  plfReceiptsNet: number;
  plfNonSocialShare: number;
  socialTotal: number;
  etatOverlapS13111: number;
  socialNetExclEtat: number;
  consolidatedTotal: number;
  grossCombinedTotal: number;
  plfSharePct: number;
  socialNetSharePct: number;
  plfNonSocialSharePct: number;
  etatOverlapSharePct: number;
  consolidatedPctPib: number | null;
  plfPctPib: number | null;
  socialTotalPctPib: number | null;
  socialNetPctPib: number | null;
  consolidatedPerCapita: number;
  /** Resources side: PLF net receipts + social financing (State-origin transfers neutralised). */
  hasFinancing: boolean;
  financingYear: number;
  financingTotal: number;
  financingEtatNeutralized: number;
  financingNet: number;
  consolidatedReceipts: number;
  consolidatedBalance: number;
  consolidatedBalancePctPib: number | null;
}

export function compareYears(
  datasets: readonly YearBudgetDataset[],
  pibByYear: Readonly<Record<number, number>>
): YearComparisonRow[] {
  return datasets.map((ds) => {
    let fiscalGross = 0;
    let nonFiscal = 0;
    let totalPsr = 0;
    for (const r of ds.recettes) {
      if (r.category === 'fiscal') fiscalGross += r.amount;
      else if (r.category === 'non_fiscal') nonFiscal += r.amount;
      else totalPsr += r.amount;
    }
    const grossReceipts = fiscalGross + nonFiscal;
    const netReceipts = grossReceipts - totalPsr;

    let bgCpGross = 0;
    let rdAmount = 0;
    const missionMap = new Map<string, {code: string; label: string; cp: number}>();

    for (const d of ds.depenses) {
      if (d.typeBudget !== 'BG') continue;
      bgCpGross += d.cp;
      if (d.missionCode === 'RD') {
        rdAmount += d.cp;
      } else {
        const ex = missionMap.get(d.missionCode);
        if (ex) ex.cp += d.cp;
        else missionMap.set(d.missionCode, {code: d.missionCode, label: d.missionLabel, cp: d.cp});
      }
    }

    const bgCpExclRd = bgCpGross - rdAmount;
    const deficit = netReceipts - bgCpGross;
    const storedPib = pibByYear[ds.year] ?? ds.pibEur;
    const pibEur = typeof storedPib === 'number' && storedPib > 0 ? storedPib : null;
    const hasRecettes = ds.recettes.length > 0;
    const hasDepenses = ds.depenses.length > 0;
    const topMissions = Array.from(missionMap.values())
      .sort((a, b) => b.cp - a.cp)
      .slice(0, 5);

    return {
      year: ds.year,
      sourceType: ds.sourceType,
      hasRecettes,
      hasDepenses,
      pibEur,
      netReceipts,
      grossReceipts,
      totalPsr,
      bgCpGross,
      bgCpExclRd,
      rdAmount,
      deficit,
      deficitPctPib: pibEur && hasRecettes && hasDepenses ? (deficit / pibEur) * 100 : null,
      netReceiptsPctPib: pibEur && hasRecettes ? (netReceipts / pibEur) * 100 : null,
      bgCpGrossPctPib: pibEur && hasDepenses ? (bgCpGross / pibEur) * 100 : null,
      bgCpExclRdPctPib: pibEur && hasDepenses ? (bgCpExclRd / pibEur) * 100 : null,
      topMissions
    };
  });
}

export function consolidateBudget(input: {
  social: SocialProtectionSummary;
  plfYear: number;
  scope: BudgetScope;
  plfExpenses: number;
  plfReceiptsNet: number;
  pibEur: number | null;
  financing?: SocialFinancingSummary;
}): ConsolidatedBudgetSummary {
  const {social: sp, plfYear, scope, plfExpenses, plfReceiptsNet, pibEur, financing} = input;

  const socialTotal = sp.totalAllRegimes;
  const etatOverlapS13111 = sp.etatShareTotal;
  const socialNetExclEtat = sp.netExclEtatTotal;
  const plfNonSocialShare = Math.max(0, plfExpenses - etatOverlapS13111);
  const consolidatedTotal = plfExpenses + socialNetExclEtat;
  const grossCombinedTotal = plfExpenses + socialTotal;
  const safeCons = consolidatedTotal > 0 ? consolidatedTotal : 1;

  // Transfers flagged as State-funded are already counted on the PLF side: neutralise them.
  const hasFinancing = Boolean(financing?.hasData);
  const financingTotal = hasFinancing ? financing!.total : 0;
  const financingEtatNeutralized = hasFinancing
    ? financing!.sources.filter((s) => s.includesEtat).reduce((acc, s) => acc + s.amount, 0)
    : 0;
  const financingNet = financingTotal - financingEtatNeutralized;
  const consolidatedReceipts = plfReceiptsNet + financingNet;
  const consolidatedBalance = consolidatedReceipts - consolidatedTotal;

  return {
    plfYear,
    socialYear: sp.referenceYear,
    isSameYear: sp.isYearAligned,
    plfScopeCode: scope,
    plfExpenses,
    plfReceiptsNet,
    plfNonSocialShare,
    socialTotal,
    etatOverlapS13111,
    socialNetExclEtat,
    consolidatedTotal,
    grossCombinedTotal,
    plfSharePct: (plfExpenses / safeCons) * 100,
    socialNetSharePct: (socialNetExclEtat / safeCons) * 100,
    plfNonSocialSharePct: (plfNonSocialShare / safeCons) * 100,
    etatOverlapSharePct: (etatOverlapS13111 / safeCons) * 100,
    consolidatedPctPib: pibEur ? (consolidatedTotal / pibEur) * 100 : null,
    plfPctPib: pibEur ? (plfExpenses / pibEur) * 100 : null,
    socialTotalPctPib: pibEur ? (socialTotal / pibEur) * 100 : null,
    socialNetPctPib: pibEur ? (socialNetExclEtat / pibEur) * 100 : null,
    consolidatedPerCapita: consolidatedTotal / POPULATION_FRANCE,
    hasFinancing,
    financingYear: financing?.year ?? sp.referenceYear,
    financingTotal,
    financingEtatNeutralized,
    financingNet,
    consolidatedReceipts,
    consolidatedBalance,
    consolidatedBalancePctPib: pibEur ? (consolidatedBalance / pibEur) * 100 : null
  };
}
