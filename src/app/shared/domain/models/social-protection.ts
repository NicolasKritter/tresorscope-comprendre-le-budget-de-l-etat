/**
 * Social protection (protection sociale) — app-agnostic domain types and catalogs.
 *
 * Plain rows in euros plus the official risque / secteur vocabulary.
 * No Angular, storage or UI concern; dataset provenance for these rows
 * lives in `dataset.ts` and derived summaries in `core/`.
 */

export interface SocialProtectionRow {
  year: number;
  psLevel: number;
  psCode: string;
  psLabel: string;
  risque: string;
  nomRegime: string;
  siLevel: number;
  siCode: string;
  siLabel: string;
  amount: number; // Stored in EUR (CSV M€ * 1_000_000)
}

/** One financing source of social protection (cotisations, recettes de production, …). */
export interface SocialFinancingRow {
  year: number;
  label: string;
  amount: number; // Stored in EUR (CSV Md€ * 1_000_000_000)
}

/** Institutional sphere producing a social-protection flow. */
export type SocialSphere = 'etat' | 'secu_public' | 'prive_asso';

export interface SocialRiskMeta {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
}

export interface SocialSectorMeta {
  code: string;
  label: string;
  shortLabel: string;
  sphere: SocialSphere;
  description: string;
  color: string;
}

export const SOCIAL_RISK_CATALOG: Record<string, SocialRiskMeta> = {
  'E11-2': {
    code: 'E11-2',
    label: 'Vieillesse et Survie (Retraites)',
    shortLabel: 'Vieillesse & Retraites',
    description: 'Pensions de droit direct (base et complémentaires), réversion, minimum vieillesse et dépendance.',
    color: '#0F766E'
  },
  'E11-1': {
    code: 'E11-1',
    label: 'Santé (Maladie, Invalidité, AT-MP)',
    shortLabel: 'Santé & Invalidité',
    description: 'Soins hospitaliers et de ville, médicaments, indemnités journalières, handicap (AAH, PCH) et AT-MP.',
    color: '#0284C7'
  },
  'E11-3': {
    code: 'E11-3',
    label: 'Famille & Enfance',
    shortLabel: 'Famille',
    description: 'Allocations familiales, accueil du jeune enfant (PAJE), aides maternité et protection de l’enfance.',
    color: '#D97706'
  },
  'E11-4': {
    code: 'E11-4',
    label: 'Emploi & Chômage',
    shortLabel: 'Emploi & Chômage',
    description: 'Indemnisation du chômage (UNEDIC), préretraites et aides à l’insertion professionnelle.',
    color: '#2563EB'
  },
  'E11-6': {
    code: 'E11-6',
    label: 'Pauvreté & Exclusion sociale',
    shortLabel: 'Pauvreté & Exclusion',
    description: 'RSA, Prime d’activité, hébergement d’urgence et aides sociales de lutte contre la pauvreté.',
    color: '#DC2626'
  },
  'E11-5': {
    code: 'E11-5',
    label: 'Logement',
    shortLabel: 'Logement (APL)',
    description: 'Aides personnelles au logement (APL, ALF, ALS) et accompagnement social lié au logement.',
    color: '#059669'
  }
};

export const SOCIAL_SECTOR_CATALOG: Record<string, SocialSectorMeta> = {
  S13141: {
    code: 'S13141',
    label: 'Régime général & régimes de Sécurité sociale',
    shortLabel: 'Sécurité sociale (RG & compl.)',
    sphere: 'secu_public',
    description: 'CNAM, CNAV, CNAF, Agirc-Arrco, UNEDIC, CNSA, régimes spéciaux et agricoles.',
    color: '#0284C7'
  },
  S13111: {
    code: 'S13111',
    label: 'État (Pensions agents & interventions sociales)',
    shortLabel: 'État (part incluse au PLF)',
    sphere: 'etat',
    description: 'Pensions des fonctionnaires de l’État, aides sociales financées par le budget de l’État (AAH, APL, Prime d’activité) et crédits d’impôt.',
    color: '#1D4ED8'
  },
  S13142: {
    code: 'S13142',
    label: 'Hôpitaux publics & autres ODASS',
    shortLabel: 'Hôpitaux publics & ODASS',
    sphere: 'secu_public',
    description: 'Prestations directes des établissements publics de santé, France Travail et organismes associés.',
    color: '#0D9488'
  },
  S1313: {
    code: 'S1313',
    label: 'Collectivités locales (Départements, Communes, Régions)',
    shortLabel: 'Collectivités locales',
    sphere: 'secu_public',
    description: 'RSA, APA, PCH et action sociale gérés par les départements, communes (CCAS) et régions.',
    color: '#D97706'
  },
  S12_OA: {
    code: 'S12_OA',
    label: 'Organismes d’assurance (Mutuelles, Prévoyance, Assureurs)',
    shortLabel: 'Mutuelles & Assurances',
    sphere: 'prive_asso',
    description: 'Contrats collectifs de complémentaire santé, prévoyance et rentes.',
    color: '#059669'
  },
  S15: {
    code: 'S15',
    label: 'ISBLSM (Associations & secteur non lucratif)',
    shortLabel: 'Associations (ISBLSM)',
    sphere: 'prive_asso',
    description: 'Institutions sans but lucratif au service des ménages (action sociale, médico-social, santé).',
    color: '#64748B'
  },
  S11_S12A: {
    code: 'S11_S12A',
    label: 'Entreprises & autres régimes privés d’employeurs',
    shortLabel: 'Employeurs privés',
    sphere: 'prive_asso',
    description: 'Maintien de salaire, indemnités légales et prestations extra-légales versées directement par les employeurs.',
    color: '#475569'
  },
  S12_FP: {
    code: 'S12_FP',
    label: 'Fonds de pension & retraite supplémentaire (RAFP, ORPS)',
    shortLabel: 'Fonds de pension',
    sphere: 'prive_asso',
    description: 'Retraite additionnelle de la fonction publique (RAFP) et organismes de retraite professionnelle supplémentaire.',
    color: '#B45309'
  },
  S13112: {
    code: 'S13112',
    label: 'ODAC (Organismes divers d’administration centrale)',
    shortLabel: 'ODAC',
    sphere: 'secu_public',
    description: 'Opérateurs nationaux intervenant dans le champ social et médico-social.',
    color: '#334155'
  }
};
