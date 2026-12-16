/** Budget-balance waterfall steps: receipts -> PSR -> net -> BG expenses -> balance. */

import type {BudgetBalance} from '../../domain/budget-summaries/expenses';
import type {ReceiptsSummary} from '../../domain/budget-summaries/receipts';
import {formatEurCompact, formatEurSignedCompact} from '../formatters';

const WATERFALL_TOP_Y = 24;
const WATERFALL_BOTTOM_Y = 200;
const WATERFALL_STEP_EUR = 100_000_000_000;

/** Upper bound of the chart axis, in billions, rounded up to a whole 100 Md€. */
export function waterfallMaxBn(grossReceipts: number, bgGrossCp: number): number {
  const maxVal = Math.max(grossReceipts, bgGrossCp, WATERFALL_STEP_EUR);
  return Math.ceil(maxVal / WATERFALL_STEP_EUR) * 100;
}

export function waterfallGridTicks(maxBn: number): {y: number; label: string}[] {
  const span = WATERFALL_BOTTOM_Y - WATERFALL_TOP_Y;
  const steps = 4;
  const ticks: {y: number; label: string}[] = [];
  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    ticks.push({y: WATERFALL_TOP_Y + span * ratio, label: `${Math.round(maxBn * (1 - ratio))}`});
  }
  return ticks;
}

export function buildWaterfallSteps(rec: ReceiptsSummary, bal: BudgetBalance, maxBn: number) {
  const maxVal = maxBn * 1_000_000_000;
  const plotH = WATERFALL_BOTTOM_Y - WATERFALL_TOP_Y;
  const toY = (v: number) => WATERFALL_BOTTOM_Y - (Math.max(0, v) / maxVal) * plotH;

  const grossVal = rec.totalGross;
  const psrVal = rec.totalPsr;
  const netBeforeRd = rec.netGeneralBeforeRd;
  const expVal = bal.comparableBgExpenses;
  const defVal = Math.abs(bal.balance);

  // bar 1 = Brutes (0 -> totalGross), bar 2 = PSR (netBeforeRd -> totalGross),
  // bar 3 = Nettes (0 -> comparableReceipts), bar 4 = Dépenses BG (0 -> expVal), bar 5 = Solde (0 -> |balance|)
  const bars = [
    {
      id: 'gross',
      shortLabel: 'Rec. Brutes',
      fullLabel: 'Recettes brutes (Fiscales + Non fiscales)',
      explanation: 'Total des impôts et recettes non fiscales encaissés avant reversements.',
      rawValue: grossVal,
      valueLabel: formatEurCompact(grossVal),
      y: toY(grossVal),
      height: Math.max(4, WATERFALL_BOTTOM_Y - toY(grossVal)),
      color: '#0D9488'
    },
    {
      id: 'psr',
      shortLabel: '− PSR',
      fullLabel: 'Prélèvements sur recettes (Collectivités & UE)',
      explanation: 'Part des recettes directement transférée aux collectivités locales et à l’UE.',
      rawValue: psrVal,
      valueLabel: `−${formatEurCompact(psrVal)}`,
      y: toY(grossVal),
      height: Math.max(6, toY(netBeforeRd) - toY(grossVal)),
      color: '#D4D4D8'
    },
    {
      id: 'net',
      shortLabel: 'Rec. Nettes',
      fullLabel: bal.rdExcluded
        ? 'Recettes nettes comparables (après PSR et RD)'
        : 'Recettes nettes du Budget Général (après PSR)',
      explanation: bal.rdExcluded
        ? 'Recettes disponibles pour financer les missions après déduction des PSR et des remboursements d’impôts.'
        : 'Recettes nettes disponibles avant déduction des remboursements fiscaux (RD).',
      rawValue: bal.comparableReceipts,
      valueLabel: formatEurCompact(bal.comparableReceipts),
      y: toY(bal.comparableReceipts),
      height: Math.max(4, WATERFALL_BOTTOM_Y - toY(bal.comparableReceipts)),
      color: '#0D9488'
    },
    {
      id: 'exp',
      shortLabel: 'Dépenses BG',
      fullLabel: bal.rdExcluded ? 'Dépenses Budget Général (hors RD)' : 'Dépenses Budget Général (brut)',
      explanation: 'Crédits de paiement inscrits sur les missions ministérielles du Budget Général.',
      rawValue: expVal,
      valueLabel: formatEurCompact(expVal),
      y: toY(expVal),
      height: Math.max(4, WATERFALL_BOTTOM_Y - toY(expVal)),
      color: '#0055A4'
    },
    {
      id: 'bal',
      shortLabel: bal.balance < 0 ? 'Déficit BG' : 'Excédent BG',
      fullLabel: bal.balance < 0 ? 'Déficit du Budget Général' : 'Excédent du Budget Général',
      explanation: 'Écart mathématique entre les recettes nettes et les dépenses du Budget Général.',
      rawValue: bal.balance,
      valueLabel: formatEurSignedCompact(bal.balance),
      y: toY(defVal),
      height: Math.max(4, WATERFALL_BOTTOM_Y - toY(defVal)),
      color: bal.balance < 0 ? '#DC2626' : '#0055A4'
    }
  ];

  const colWidth = 74;
  const startX = 64;
  const gap = 46;
  return bars.map((b, idx) => ({...b, x: startX + idx * (colWidth + gap), width: colWidth}));
}
