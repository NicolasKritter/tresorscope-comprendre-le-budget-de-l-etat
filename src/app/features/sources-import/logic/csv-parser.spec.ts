import { parseCsv } from './csv-parser';
import {
  detectDelimiter,
  findColumnIndex,
  parseCsvNumeric,
  parseDelimitedCsv
} from './core-csv-parser';
import { isDepensesHeader } from './depenses';
import { isFinancementPsHeader } from './financement-ps';
import { isProtectionSocialeHeader } from './protection-sociale';
import { isRecettesHeader } from './recettes';

const RECETTES = [
  'Année;Type de recettes;Code Ligne Recettes;Libellé;Montant Recettes PLF',
  '2025;Fiscal;1.0;TVA;100,5',
  '2024;Recette non fiscale;2;Droits;50',
  '1800;Fiscal;3;Trop vieux;10',
  ''
].join('\n');

const DEPENSES = [
  'exercice;loi;typeBudget;ministere;libelle ministere;mission;libelle mission;programme;libelle programme;action;autorisation engagement;credit de paiement;titre',
  '2025;PLF;BG;M1;Min 1;M01;Mission 1;P1;Prog 1;A1;200;150;3',
  '2024;PLF;XX;M2;Min 2;M02;Mission 2;P2;Prog 2;A2;80;60;9',
  ''
].join('\n');

const PROTECTION_SOCIALE = [
  'annee,ps_niveau,ps_code,ps_lib,risque,nom_regime,si_niveau,si_code,si_nom,val',
  '2025,0,TOTAL,Total,,,0,TOTAL,Total,1000',
  '2025,1,PS1,Sante,maladie,Regime A,0,SI1,Sante SI,600',
  '2024,1,PS1,Sante,maladie,Regime A,0,SI1,Sante SI,500',
  '1800,1,PS1,Sante,maladie,Regime A,0,SI1,Sante SI,1',
  ''
].join('\n');

describe('csv-parser dispatch', () => {
  it('rejects empty and single-line files', () => {
    expect(parseCsv('')).toEqual({
      kind: 'recettes',
      detectedYears: [],
      rowCount: 0,
      totalAmount: 0,
      errors: ['Le fichier CSV est vide.'],
      warnings: []
    });
    expect(parseCsv('a;b').errors).toEqual([
      'Le fichier ne contient pas assez de lignes (en-tête + données requis).'
    ]);
  });

  it('rejects unrecognised formats', () => {
    const parsed = parseCsv('foo;bar\n1;2');
    expect(parsed.rowCount).toBe(0);
    expect(parsed.errors[0]).toContain('Format CSV non reconnu');
  });

  it('parses recettes, classifying types and skipping invalid years with a warning', () => {
    const parsed = parseCsv('\uFEFF' + RECETTES);
    expect(parsed.kind).toBe('recettes');
    expect(parsed.errors).toEqual([]);
    expect(parsed.detectedYears).toEqual([2024, 2025]);
    expect(parsed.rowCount).toBe(2);
    expect(parsed.totalAmount).toBeCloseTo(150.5);
    expect(parsed.recettes?.map((r) => r.category)).toEqual(['fiscal', 'non_fiscal']);
    expect(parsed.recettes?.[0].code).toBe('1');
    expect(parsed.warnings).toEqual(['Ligne 4 ignorée : année invalide ("1800").']);
  });

  it('parses dépenses with AE/CP totals, budget-type normalisation and out-of-range titre', () => {
    const parsed = parseCsv(DEPENSES);
    expect(parsed.kind).toBe('depenses');
    expect(parsed.errors).toEqual([]);
    expect(parsed.detectedYears).toEqual([2024, 2025]);
    expect(parsed.totalAmount).toBe(210);
    expect(parsed.totalAe).toBe(280);
    expect(parsed.depenses?.map((d) => d.typeBudget)).toEqual(['BG', 'OTHER']);
    expect(parsed.depenses?.map((d) => d.titre)).toEqual([3, 0]);
  });

  it('reports missing dépenses columns after header detection', () => {
    const parsed = parseCsv('exercice;credit de paiement\n2025;10');
    expect(parsed.kind).toBe('depenses');
    expect(parsed.errors[0]).toContain('Colonnes manquantes pour le CSV Dépenses');
  });

  it('parses protection sociale (comma-separated, amounts in M€) and totals root rows per year', () => {
    const parsed = parseCsv(PROTECTION_SOCIALE);
    expect(parsed.kind).toBe('protection_sociale');
    expect(parsed.errors).toEqual([]);
    expect(parsed.detectedYears).toEqual([2024, 2025]);
    expect(parsed.rowCount).toBe(3);
    // 2025: root row 1000 M€; 2024: no root, psLevel=1 rows sum to 500 M€.
    expect(parsed.totalAmount).toBe(1_500_000_000);
    expect(parsed.warnings).toEqual(['Ligne 5 ignorée : année invalide.']);
  });

  it('parses financement PS with year pending (0)', () => {
    const parsed = parseCsv('nom;valeur;\nImpôts;718;\nAutres;28,7;\n');
    expect(parsed.kind).toBe('financement_ps');
    expect(parsed.errors).toEqual([]);
    expect(parsed.detectedYears).toEqual([]);
    expect(parsed.rowCount).toBe(2);
    expect(parsed.totalAmount).toBeCloseTo(746.7e9);
    expect(parsed.socialFinancing?.every((r) => r.year === 0)).toBe(true);
  });

  it('keeps recettes ahead of the loose financement-ps matcher in the registry', () => {
    const parsed = parseCsv('nom;valeur;type de recettes;montant recettes\nA;1;Fiscal;2\n');
    expect(parsed.kind).toBe('recettes');
  });
});

describe('csv-parser header detection', () => {
  it('matches each normalised header shape', () => {
    expect(isRecettesHeader(['annee', 'type de recettes'])).toBe(true);
    expect(isDepensesHeader(['exercice', 'credit de paiement'])).toBe(true);
    expect(isProtectionSocialeHeader(['ps_code', 'si_code', 'val'])).toBe(true);
    expect(isFinancementPsHeader(['nom', 'valeur'])).toBe(true);
    expect(isRecettesHeader(['foo'])).toBe(false);
    expect(isFinancementPsHeader(['nom'])).toBe(false);
  });
});

describe('core-csv-parser helpers', () => {
  it('detects the delimiter outside quotes', () => {
    expect(detectDelimiter('a;b;c')).toBe(';');
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('"a;b",c')).toBe(',');
  });

  it('tokenises quoted fields and escaped quotes', () => {
    expect(parseDelimitedCsv('a;"b;c";"d""e"', ';')).toEqual([['a', 'b;c', 'd"e']]);
    expect(parseDelimitedCsv('a;b\r\n1;2', ';')).toEqual([
      ['a', 'b'],
      ['1', '2']
    ]);
  });

  it('prefers exact column matches over substring ones', () => {
    expect(findColumnIndex(['type de recettes', 'type'], ['type'])).toBe(1);
    expect(findColumnIndex(['montant recettes plf'], ['montant'])).toBe(0);
    expect(findColumnIndex(['a'], ['b'])).toBe(-1);
  });

  it('parses French-formatted numbers', () => {
    expect(parseCsvNumeric('1 234,5')).toBe(1234.5);
    expect(parseCsvNumeric('')).toBe(0);
    expect(parseCsvNumeric(undefined)).toBe(0);
    expect(parseCsvNumeric('abc')).toBe(0);
  });
});

describe('parseCsv — dépenses nomenclature destination et nature (no year column)', () => {
  const CSV = [
    'Type Mission;Mission;Code Mission;Programme;Libellé Programme;Action;Libellé Action;Sous Action;Libellé SousAction;Catégorie;Code Titre;AE  PLF;CP PLF;AE Prev FDC/ADP;CP Prev FDC/ADP;Ministère',
    'BG;Culture;CB;224.0;Soutien;07;Fonctions de soutien;;;31.0;3;76099174.0;74172725.0;0.0;1000000.0;Culture',
    ''
  ].join('\n');

  it('parses using the year from the file name', () => {
    const r = parseCsv(CSV, { fileName: 'plf-2024-depenses.csv' });
    expect(r.errors).toEqual([]);
    expect(r.detectedYears).toEqual([2024]);
    expect(r.depenses?.[0]).toMatchObject({
      year: 2024, typeBudget: 'BG', missionCode: 'CB', programmeCode: '224',
      actionCode: '224-07', titre: 3, categorie: '31', ae: 76099174, cp: 74172725, ministereLabel: 'Culture'
    });
  });

  it('fails clearly when no year is available', () => {
    expect(parseCsv(CSV).errors.length).toBe(1);
  });
});
