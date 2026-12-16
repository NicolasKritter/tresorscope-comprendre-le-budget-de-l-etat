/**
 * State-budget receipts (recettes) — app-agnostic domain types.
 *
 * Plain rows in euros, with no Angular, storage or UI concern. Derived
 * aggregates (chart-ready category summaries) live with their producer in
 * `shared/domain/budget-summaries/`, not here.
 */

export type ReceiptCategoryType = 'fiscal' | 'non_fiscal' | 'psr_ct' | 'psr_ue';

export interface ReceiptRow {
  year: number;
  rawType: string;
  category: ReceiptCategoryType;
  code: string;
  label: string;
  amount: number;
}
