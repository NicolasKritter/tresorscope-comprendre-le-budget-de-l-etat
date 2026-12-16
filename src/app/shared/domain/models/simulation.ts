import type { ReceiptCategoryType, ReceiptRow } from './receipts';

export interface NatureMeta {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
}

export interface ExpenseBucket {
  key: string;
  missionCode: string;
  missionLabel: string;
  ministereLabel: string;
  programmeCode: string;
  programmeLabel: string;
  titre: number;
  natureCode: string;
  natureLabel: string;
  natureShortLabel: string;
  natureDescription: string;
  natureColor: string;
  baseAe: number;
  baseCp: number;
}

export interface SimNatureInProgNode {
  bucket: ExpenseBucket;
  baseCp: number;
  simCp: number;
  deltaEur: number;
  deltaPct: number;
  shareInProgPct: number;
  isModified: boolean;
}

export interface SimProgrammeNode {
  key: string;
  missionCode: string;
  code: string;
  label: string;
  baseCp: number;
  simCp: number;
  salairesBaseCp: number;
  salairesSimCp: number;
  retraitesBaseCp: number;
  retraitesSimCp: number;
  deltaEur: number;
  deltaPct: number;
  isModified: boolean;
  titreSummary: string;
  natureRows: SimNatureInProgNode[];
  buckets: ExpenseBucket[];
}

export interface SimMissionNode {
  code: string;
  label: string;
  ministere: string;
  baseCp: number;
  simCp: number;
  salairesBaseCp: number;
  salairesSimCp: number;
  retraitesBaseCp: number;
  retraitesSimCp: number;
  deltaEur: number;
  deltaPct: number;
  sharePct: number;
  isModified: boolean;
  isDebtMission: boolean;
  isRdMission: boolean;
  programmes: SimProgrammeNode[];
  buckets: ExpenseBucket[];
}

export interface SimTitreNode {
  natureCode: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  baseCp: number;
  simCp: number;
  deltaEur: number;
  deltaPct: number;
  sharePct: number;
  isModified: boolean;
  buckets: ExpenseBucket[];
}

export interface SimReceiptLine {
  key: string;
  row: ReceiptRow;
  baseAmount: number;
  simAmount: number;
  deltaEur: number;
  deltaPct: number;
  isModified: boolean;
  isDeduction: boolean;
}

export interface SimReceiptCategoryNode {
  category: ReceiptCategoryType;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  isDeduction: boolean;
  baseAmount: number;
  simAmount: number;
  deltaEur: number;
  deltaPct: number;
  isModified: boolean;
  lines: SimReceiptLine[];
}

export interface SimSocialLeaf {
  code: string;
  base: number;
}

/**
 * Node of the DREES social-protection tree.
 * depth 0 = grand risque, 1 = sous-risque, 2 = fonction, 3 = prestation détaillée.
 * Overrides are stored on leaves; every parent aggregates / scales its leaves.
 */
export interface SimSocialNode {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  depth: number;
  baseAmount: number;
  simAmount: number;
  baseEtatAmount: number;
  simEtatAmount: number;
  horsEtatSimAmount: number;
  deltaEur: number;
  deltaPct: number;
  sharePct: number;
  isModified: boolean;
  children: SimSocialNode[];
  leaves: SimSocialLeaf[];
  selfText: string;
  searchText: string;
}

export interface YearOverrides {
  expenseBuckets: Record<string, number>;
  receipts: Record<string, number>;
  socialRisks: Record<string, number>;
  /** Social-protection financing sources, keyed by source label. */
  socialFinancing: Record<string, number>;
}

export const EMPTY_OVERRIDES: YearOverrides = {
  expenseBuckets: {},
  receipts: {},
  socialRisks: {},
  socialFinancing: {}
};

export interface SimFinancingLine {
  key: string;
  label: string;
  includesEtat: boolean;
  baseAmount: number;
  simAmount: number;
  deltaEur: number;
  deltaPct: number;
  isModified: boolean;
}

export interface ModifiedMission {
  code: string;
  label: string;
  baseCp: number;
  simCp: number;
  buckets: ExpenseBucket[];
  deltaEur: number;
  deltaPct: number;
}
