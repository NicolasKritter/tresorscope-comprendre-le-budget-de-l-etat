/** Pure budget computations (rows in, summaries out) — no Angular, DOM or hidden state.
 * `BudgetStore` wraps these in computed() signals; tests pass plain arrays. */

import type {ReceiptCategoryType, ReceiptRow} from '../models/receipts';

export interface ReceiptCategorySummary {
  category: ReceiptCategoryType;
  label: string;
  shortLabel: string;
  amount: number;
  shareOfGrossPct: number;
  count: number;
  color: string;
  isDeduction: boolean;
  description: string;
}

export interface ReceiptsSummary {
  fiscalGross: number;
  nonFiscal: number;
  totalGross: number;
  psrCollectivites: number;
  psrEurope: number;
  totalPsr: number;
  netGeneralBeforeRd: number;
  categories: ReceiptCategorySummary[];
}

export function summarizeReceipts(rows: readonly ReceiptRow[]): ReceiptsSummary {
  let fiscalGross = 0;
  let nonFiscal = 0;
  let psrCollectivites = 0;
  let psrEurope = 0;
  let countFiscal = 0;
  let countNonFiscal = 0;
  let countPsrCt = 0;
  let countPsrUe = 0;

  for (const r of rows) {
    if (r.category === 'fiscal') {
      fiscalGross += r.amount;
      countFiscal++;
    } else if (r.category === 'non_fiscal') {
      nonFiscal += r.amount;
      countNonFiscal++;
    } else if (r.category === 'psr_ct') {
      psrCollectivites += r.amount;
      countPsrCt++;
    } else if (r.category === 'psr_ue') {
      psrEurope += r.amount;
      countPsrUe++;
    }
  }

  const totalGross = fiscalGross + nonFiscal;
  const totalPsr = psrCollectivites + psrEurope;
  const netGeneralBeforeRd = totalGross - totalPsr;
  const safeGross = totalGross > 0 ? totalGross : 1;

  const categories: ReceiptCategorySummary[] = [
    {
      category: 'fiscal',
      label: 'Recettes fiscales brutes',
      shortLabel: 'Fiscales brutes',
      amount: fiscalGross,
      shareOfGrossPct: (fiscalGross / safeGross) * 100,
      count: countFiscal,
      color: '#1D4ED8',
      isDeduction: false,
      description: 'TVA, Impôt sur le revenu, Impôt sur les sociétés, TICPE...'
    },
    {
      category: 'non_fiscal',
      label: 'Recettes non fiscales',
      shortLabel: 'Non fiscales',
      amount: nonFiscal,
      shareOfGrossPct: (nonFiscal / safeGross) * 100,
      count: countNonFiscal,
      color: '#0284C7',
      isDeduction: false,
      description: 'Dividendes des entreprises publiques, redevances, amendes.'
    },
    {
      category: 'psr_ct',
      label: 'Prélèvements — Collectivités territoriales',
      shortLabel: 'PSR Collectivités',
      amount: psrCollectivites,
      shareOfGrossPct: (psrCollectivites / safeGross) * 100,
      count: countPsrCt,
      color: '#D97706',
      isDeduction: true,
      description: 'Dotations reversées directement aux communes, départements et régions.'
    },
    {
      category: 'psr_ue',
      label: 'Prélèvements — Union européenne',
      shortLabel: 'PSR Union européenne',
      amount: psrEurope,
      shareOfGrossPct: (psrEurope / safeGross) * 100,
      count: countPsrUe,
      color: '#F59E0B',
      isDeduction: true,
      description: 'Contribution française au budget de l’Union européenne.'
    }
  ];

  return {
    fiscalGross,
    nonFiscal,
    totalGross,
    psrCollectivites,
    psrEurope,
    totalPsr,
    netGeneralBeforeRd,
    categories
  };
}

export function filterReceiptLines(
  rows: readonly ReceiptRow[],
  category: ReceiptRow['category'] | 'ALL'
): ReceiptRow[] {
  const filtered = category === 'ALL' ? rows : rows.filter((r) => r.category === category);
  return [...filtered].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}
