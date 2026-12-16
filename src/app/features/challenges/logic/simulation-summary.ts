/** Global simulated totals (balance, consolidated budget, per-capita and PIB shares). */

import type {ExpenseBucket, SimFinancingLine, SimReceiptLine, SimSocialNode} from '../../../shared/domain/models/simulation';
import {POPULATION_FRANCE} from '../../../shared/domain/budget-summaries/comparison';
import type {SocialProtectionSummary} from '../../../shared/domain/budget-summaries/social-protection';
import {sumBase, sumSim} from './simulated-expenses';

export interface SimSummaryInput {
  receiptLines: readonly SimReceiptLine[];
  /** All Budget Général buckets, NOT narrowed by any UI filter. */
  allBuckets: readonly ExpenseBucket[];
  expenseOverrides: Record<string, number>;
  rdCp: number;
  excludeRd: boolean;
  social: SocialProtectionSummary;
  socialRiskNodes: readonly SimSocialNode[];
  financingLines?: readonly SimFinancingLine[];
  pibEur: number | null;
}

/** Global simulated totals, coherent with `computeBudgetBalance` and `consolidateBudget`. */
export function computeSimSummary(input: SimSummaryInput) {
  const { receiptLines, allBuckets, expenseOverrides, rdCp, excludeRd, social: sp, socialRiskNodes: riskNodes, pibEur } =
    input;

  let baseFiscal = 0;
  let baseNonFiscal = 0;
  let basePsr = 0;
  let simFiscal = 0;
  let simNonFiscal = 0;
  let simPsr = 0;

  for (const l of receiptLines) {
    if (l.row.category === 'fiscal') {
      baseFiscal += l.baseAmount;
      simFiscal += l.simAmount;
    } else if (l.row.category === 'non_fiscal') {
      baseNonFiscal += l.baseAmount;
      simNonFiscal += l.simAmount;
    } else {
      basePsr += l.baseAmount;
      simPsr += l.simAmount;
    }
  }

  const baseGross = baseFiscal + baseNonFiscal;
  const grossReceipts = simFiscal + simNonFiscal;
  const rdDeduction = excludeRd ? rdCp : 0;

  const baseNetReceipts = baseGross - basePsr - rdDeduction;
  const netReceipts = grossReceipts - simPsr - rdDeduction;
  const receiptsDelta = netReceipts - baseNetReceipts;
  const receiptsDeltaPct = baseNetReceipts > 0 ? (receiptsDelta / baseNetReceipts) * 100 : 0;

  const baseExpenses = sumBase(allBuckets);
  const expenses = sumSim(allBuckets, expenseOverrides);
  const expensesDelta = expenses - baseExpenses;
  const expensesDeltaPct = baseExpenses > 0 ? (expensesDelta / baseExpenses) * 100 : 0;

  const baseBalance = baseNetReceipts - baseExpenses;
  const balance = netReceipts - expenses;
  const balanceImprovement = balance - baseBalance;

  const baseCoveragePct = baseExpenses > 0 ? (baseNetReceipts / baseExpenses) * 100 : 100;
  const coveragePct = expenses > 0 ? (netReceipts / expenses) * 100 : 100;

  // Social protection & consolidated total
  const hasSocialData = sp.hasData && riskNodes.length > 0;
  const baseSocialTotal = sp.totalAllRegimes;
  const simSocialTotal = hasSocialData ? riskNodes.reduce((s, r) => s + r.simAmount, 0) : 0;
  const socialDelta = simSocialTotal - baseSocialTotal;
  const baseEtatOverlap = sp.etatShareTotal;
  const simEtatOverlap = hasSocialData ? riskNodes.reduce((s, r) => s + r.simEtatAmount, 0) : 0;
  const baseSocialNetExclEtat = Math.max(0, baseSocialTotal - baseEtatOverlap);
  const simSocialNetExclEtat = Math.max(0, simSocialTotal - simEtatOverlap);
  const baseConsolidatedTotal = baseExpenses + baseSocialNetExclEtat;
  const simConsolidatedTotal = expenses + simSocialNetExclEtat;
  const consolidatedDelta = simConsolidatedTotal - baseConsolidatedTotal;

  // Social financing & consolidated resources / balance (State-funded transfers neutralised)
  const finLines = input.financingLines ?? [];
  const hasFinancing = finLines.length > 0;
  const baseFinancingTotal = finLines.reduce((s, l) => s + l.baseAmount, 0);
  const simFinancingTotal = finLines.reduce((s, l) => s + l.simAmount, 0);
  const baseFinancingNet = finLines.filter((l) => !l.includesEtat).reduce((s, l) => s + l.baseAmount, 0);
  const simFinancingNet = finLines.filter((l) => !l.includesEtat).reduce((s, l) => s + l.simAmount, 0);
  const financingDelta = simFinancingTotal - baseFinancingTotal;
  const baseConsolidatedReceipts = baseNetReceipts + baseFinancingNet;
  const simConsolidatedReceipts = netReceipts + simFinancingNet;
  const baseConsolidatedBalance = baseConsolidatedReceipts - baseConsolidatedTotal;
  const simConsolidatedBalance = simConsolidatedReceipts - simConsolidatedTotal;
  const consolidatedBalanceDelta = simConsolidatedBalance - baseConsolidatedBalance;
  const simConsolidatedBalancePctPib = pibEur ? (simConsolidatedBalance / pibEur) * 100 : null;

  const baseReceiptsPctPib = pibEur ? (baseNetReceipts / pibEur) * 100 : null;
  const receiptsPctPib = pibEur ? (netReceipts / pibEur) * 100 : null;
  const baseExpensesPctPib = pibEur ? (baseExpenses / pibEur) * 100 : null;
  const expensesPctPib = pibEur ? (expenses / pibEur) * 100 : null;
  const baseBalancePctPib = pibEur ? (baseBalance / pibEur) * 100 : null;
  const balancePctPib = pibEur ? (balance / pibEur) * 100 : null;
  const balancePctPibDelta =
    balancePctPib !== null && baseBalancePctPib !== null ? balancePctPib - baseBalancePctPib : null;
  const consolidatedPctPib = pibEur ? (simConsolidatedTotal / pibEur) * 100 : null;

  return {
    fiscal: simFiscal,
    nonFiscal: simNonFiscal,
    grossReceipts,
    totalPsr: simPsr,
    baseNetReceipts,
    netReceipts,
    receiptsDelta,
    receiptsDeltaPct,
    baseExpenses,
    expenses,
    expensesDelta,
    expensesDeltaPct,
    baseBalance,
    balance,
    balanceImprovement,
    baseCoveragePct,
    coveragePct,
    baseGaugePct: Math.min(100, Math.max(2, baseCoveragePct)),
    gaugePct: Math.min(100, Math.max(2, coveragePct)),
    balancePerCapita: balance / POPULATION_FRANCE,
    pibEur,
    baseReceiptsPctPib,
    receiptsPctPib,
    baseExpensesPctPib,
    expensesPctPib,
    baseBalancePctPib,
    balancePctPib,
    balancePctPibDelta,
    hasSocialData,
    socialYear: sp.referenceYear,
    baseSocialTotal,
    simSocialTotal,
    socialDelta,
    baseEtatOverlap,
    simEtatOverlap,
    baseSocialNetExclEtat,
    simSocialNetExclEtat,
    baseConsolidatedTotal,
    simConsolidatedTotal,
    consolidatedDelta,
    consolidatedPctPib,
    hasFinancing,
    baseFinancingTotal,
    simFinancingTotal,
    financingDelta,
    baseFinancingNet,
    simFinancingNet,
    baseConsolidatedReceipts,
    simConsolidatedReceipts,
    baseConsolidatedBalance,
    simConsolidatedBalance,
    consolidatedBalanceDelta,
    simConsolidatedBalancePctPib
  };
}

export type SimSummary = ReturnType<typeof computeSimSummary>;

export function computeComparisonBars(s: SimSummary) {
  const maxVal = Math.max(s.baseNetReceipts, s.netReceipts, s.baseExpenses, s.expenses, 1);
  const maxDefPib = Math.max(Math.abs(s.baseBalancePctPib ?? 0), Math.abs(s.balancePctPib ?? 0), 6);
  return {
    baseRecPct: Math.min(100, (s.baseNetReceipts / maxVal) * 100),
    simRecPct: Math.min(100, (s.netReceipts / maxVal) * 100),
    baseExpPct: Math.min(100, (s.baseExpenses / maxVal) * 100),
    simExpPct: Math.min(100, (s.expenses / maxVal) * 100),
    baseDefPibBarPct:
      s.baseBalancePctPib !== null ? Math.min(100, (Math.abs(s.baseBalancePctPib) / maxDefPib) * 100) : 0,
    simDefPibBarPct:
      s.balancePctPib !== null
        ? Math.min(100, Math.max(2, (Math.abs(s.balancePctPib) / maxDefPib) * 100))
        : 0
  };
}
