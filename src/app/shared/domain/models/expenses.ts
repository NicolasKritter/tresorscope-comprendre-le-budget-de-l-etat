/**
 * State-budget expenditures (dépenses) — app-agnostic domain types and catalogs.
 *
 * Plain rows in euros plus the official budget-type / titre vocabulary.
 * No Angular, storage or UI concern; derived aggregates (grouped chart
 * items) live with their producer in `shared/domain/budget-summaries/`.
 */

export type BudgetTypeCode = 'BG' | 'BA' | 'CAS' | 'CCF' | 'OTHER';

/** 'ALL' is the consolidated sum of every budget type, not a type of its own. */
export type BudgetScope = Exclude<BudgetTypeCode, 'OTHER'> | 'ALL';

export interface ExpenseRow {
  year: number;
  loi: string;
  typeBudget: BudgetTypeCode;
  rawTypeBudget: string;
  ministereCode: string;
  ministereLabel: string;
  missionCode: string;
  missionLabel: string;
  programmeCode: string;
  programmeLabel: string;
  actionCode: string;
  actionLabel: string;
  sousActionCode: string;
  sousActionLabel: string;
  categorie: string;
  titre: number;
  ae: number;
  cp: number;
}

export interface TitreMeta {
  titre: number;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
}

export const TITRE_CATALOG: Record<number, TitreMeta> = {
  1: {
    titre: 1,
    label: 'Titre 1 — Dotations des pouvoirs publics',
    shortLabel: 'Pouvoirs publics',
    description: 'Présidence, Assemblée nationale, Sénat, Conseil constitutionnel.',
    color: '#64748B'
  },
  2: {
    titre: 2,
    label: 'Titre 2 — Dépenses de personnel',
    shortLabel: 'Personnel (salaires & pensions)',
    description: 'Rémunérations des agents de l’État, cotisations et charges sociales.',
    color: '#1D4ED8'
  },
  3: {
    titre: 3,
    label: 'Titre 3 — Dépenses de fonctionnement',
    shortLabel: 'Fonctionnement',
    description: 'Achats courants, loyers, énergie, subventions pour charges de service public.',
    color: '#0284C7'
  },
  4: {
    titre: 4,
    label: 'Titre 4 — Charges de la dette de l’État',
    shortLabel: 'Charge de la dette',
    description: 'Intérêts versés sur la dette publique négociable et non négociable.',
    color: '#DC2626'
  },
  5: {
    titre: 5,
    label: "Titre 5 — Dépenses d'investissement",
    shortLabel: 'Investissement',
    description: 'Équipements militaires, infrastructures, bâtiments, recherche.',
    color: '#059669'
  },
  6: {
    titre: 6,
    label: "Titre 6 — Dépenses d'intervention",
    shortLabel: 'Interventions & aides',
    description: 'Transferts aux ménages, entreprises, collectivités et dégrèvements.',
    color: '#D97706'
  },
  7: {
    titre: 7,
    label: "Titre 7 — Opérations financières",
    shortLabel: 'Opérations financières',
    description: 'Prêts, avances et dotations en capital.',
    color: '#475569'
  }
};

export interface BudgetTypeInfo {
  code: BudgetScope;
  label: string;
  shortLabel: string;
  description: string;
}

export const BUDGET_TYPE_INFO: Record<BudgetScope, BudgetTypeInfo> = {
  BG: {
    code: 'BG',
    label: 'Budget Général (BG)',
    shortLabel: 'Budget Général',
    description: 'Cœur du budget de l’État : ministères, politiques publiques et charge de la dette.'
  },
  CAS: {
    code: 'CAS',
    label: 'Comptes d’Affectation Spéciale (CAS)',
    shortLabel: 'Comptes spéciaux',
    description: 'Dépenses financées par des recettes dédiées (pensions, transition, audiovisuel...).'
  },
  BA: {
    code: 'BA',
    label: 'Budgets Annexes (BA)',
    shortLabel: 'Budgets annexes',
    description: 'Services de l’État à activité commerciale (contrôle aérien, publications officielles).'
  },
  CCF: {
    code: 'CCF',
    label: 'Comptes de Concours Financiers (CCF)',
    shortLabel: 'Concours financiers',
    description: 'Avances et prêts remboursables (avances de fiscalité aux collectivités, prêts aux États).'
  },
  ALL: {
    code: 'ALL',
    label: 'Périmètre consolidé (Tous budgets)',
    shortLabel: 'Tous budgets',
    description: 'Somme brute de tous les budgets (BG + CAS + BA + CCF), incluant les flux de trésorerie.'
  }
};
