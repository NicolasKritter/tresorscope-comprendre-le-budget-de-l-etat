/**
 * App dataset plumbing — app-related types, not budget-domain types.
 *
 * File provenance (`bundled` vs user-uploaded), the persisted per-year
 * dataset shape (IndexedDB) and the CSV parser's result DTO. This layer
 * depends on the app-agnostic domain rows; they never depend on this file.
 */
import type { ExpenseRow } from './expenses';
import type { ReceiptRow } from './receipts';
import type { SocialFinancingRow, SocialProtectionRow } from './social-protection';

/** Where a dataset came from: shipped with the app, or uploaded by the user. */
export type DataSource = 'bundled' | 'uploaded';

export interface YearBudgetDataset {
  year: number;
  sourceType: DataSource;
  pibEur?: number;
  recettesFileName?: string;
  depensesFileName?: string;
  protectionSocialeFileName?: string;
  recettesUpdatedAt?: string;
  depensesUpdatedAt?: string;
  protectionSocialeUpdatedAt?: string;
  socialFinancingFileName?: string;
  socialFinancingUpdatedAt?: string;
  recettes: ReceiptRow[];
  depenses: ExpenseRow[];
  protectionSociale?: SocialProtectionRow[];
  socialFinancing?: SocialFinancingRow[];
}

export interface SocialFinancingDatasetEntry {
  year: number;
  sourceType: DataSource;
  fileName: string;
  updatedAt?: string;
  rows: SocialFinancingRow[];
}

export interface ParsedCsvResult {
  kind: 'recettes' | 'depenses' | 'protection_sociale' | 'financement_ps';
  detectedYears: number[];
  rowCount: number;
  totalAmount: number;
  totalAe?: number;
  recettes?: ReceiptRow[];
  depenses?: ExpenseRow[];
  protectionSociale?: SocialProtectionRow[];
  /** Rows carry `year: 0` until the user supplies the year (the file has no year column). */
  socialFinancing?: SocialFinancingRow[];
  errors: string[];
  warnings: string[];
}
