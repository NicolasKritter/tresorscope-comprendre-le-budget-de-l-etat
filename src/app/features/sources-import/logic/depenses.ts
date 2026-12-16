/** Parser for the official PLF "Dépenses" CSV (`;`-separated, by destination). Pure — see `core-csv-parser.ts`. */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import type {BudgetTypeCode, ExpenseRow} from '../../../shared/domain/models/expenses';
import {
  csvFailure,
  findColumnIndex,
  isValidCsvYear,
  parseCsvNumeric,
  sortedDetectedYears,
  type CsvFileParser,
  type CsvParseContext
} from './core-csv-parser';

export function isDepensesHeader(header: readonly string[]): boolean {
  return (
    header.some((h) => h === 'exercice' || h.includes('typebudget')) &&
    header.some((h) => h.includes('credit de paiement'))
  );
}

export function parseDepensesCsv({rows, header}: CsvParseContext): ParsedCsvResult {
  const colYear = findColumnIndex(header, ['exercice', 'annee']);
  const colLoi = findColumnIndex(header, ['loi']);
  const colTypeBudget = findColumnIndex(header, ['typebudget']);
  const colMinCode = findColumnIndex(header, ['ministere']);
  const colMinLabel = findColumnIndex(header, ['libelle ministere']);
  const colMisCode = findColumnIndex(header, ['mission']);
  const colMisLabel = findColumnIndex(header, ['libelle mission']);
  const colProgCode = findColumnIndex(header, ['programme']);
  const colProgLabel = findColumnIndex(header, ['libelle programme']);
  const colActCode = findColumnIndex(header, ['action']);
  const colActLabel = findColumnIndex(header, ['libelle action']);
  const colSousActCode = findColumnIndex(header, ['sous-action', 'sous action']);
  const colSousActLabel = findColumnIndex(header, ['libelle sous action', 'libelle sous-action']);
  const colCat = findColumnIndex(header, ['categorie']);
  const colTitre = findColumnIndex(header, ['titre']);
  const colAe = findColumnIndex(header, ['autorisation engagement']);
  const colCp = findColumnIndex(header, ['credit de paiement']);

  if (colYear < 0 || colTypeBudget < 0 || colMisLabel < 0 || colCp < 0) {
    return csvFailure('depenses', [
      'Colonnes manquantes pour le CSV Dépenses. Attendu : exercice;loi;typeBudget;ministere;libelle ministere;mission;libelle mission;...;autorisation engagement;credit de paiement'
    ]);
  }

  const depenses: ExpenseRow[] = [];
  const warnings: string[] = [];
  const yearsSet = new Set<number>();
  let totalCp = 0;
  let totalAe = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 10 || r.every((cell) => cell.trim() === '')) continue;

    const year = Math.round(parseCsvNumeric(r[colYear]));
    if (!isValidCsvYear(year)) {
      warnings.push(`Ligne ${i + 1} ignorée : exercice invalide.`);
      continue;
    }

    const rawTypeBudget = (r[colTypeBudget] ?? '').trim().toUpperCase();
    const typeBudget = normalizeBudgetType(rawTypeBudget);
    const ae = colAe >= 0 ? parseCsvNumeric(r[colAe]) : 0;
    const cp = parseCsvNumeric(r[colCp]);
    const titre = colTitre >= 0 ? Math.round(parseCsvNumeric(r[colTitre])) : 0;

    yearsSet.add(year);
    totalCp += cp;
    totalAe += ae;

    depenses.push({
      year,
      loi: colLoi >= 0 ? (r[colLoi] ?? 'PLF').trim() : 'PLF',
      typeBudget,
      rawTypeBudget,
      ministereCode: colMinCode >= 0 ? (r[colMinCode] ?? '').trim() : '',
      ministereLabel: colMinLabel >= 0 ? (r[colMinLabel] ?? 'Non précisé').trim() : 'Non précisé',
      missionCode: colMisCode >= 0 ? (r[colMisCode] ?? '').trim() : '',
      missionLabel: (r[colMisLabel] ?? 'Mission sans libellé').trim(),
      programmeCode: colProgCode >= 0 ? (r[colProgCode] ?? '').trim() : '',
      programmeLabel: colProgLabel >= 0 ? (r[colProgLabel] ?? '').trim() : '',
      actionCode: colActCode >= 0 ? (r[colActCode] ?? '').trim() : '',
      actionLabel: colActLabel >= 0 ? (r[colActLabel] ?? '').trim() : '',
      sousActionCode: colSousActCode >= 0 ? (r[colSousActCode] ?? '').trim() : '',
      sousActionLabel: colSousActLabel >= 0 ? (r[colSousActLabel] ?? '').trim() : '',
      categorie: colCat >= 0 ? (r[colCat] ?? '').trim() : '',
      titre: Number.isFinite(titre) && titre >= 1 && titre <= 7 ? titre : 0,
      ae,
      cp
    });
  }

  if (depenses.length === 0) {
    return csvFailure(
      'depenses',
      ['Aucune ligne de dépense valide n’a pu être extraite du fichier.'],
      warnings
    );
  }

  return {
    kind: 'depenses',
    detectedYears: sortedDetectedYears(yearsSet),
    rowCount: depenses.length,
    totalAmount: totalCp,
    totalAe,
    depenses,
    errors: [],
    warnings
  };
}

export const depensesParser: CsvFileParser = {
  kind: 'depenses',
  matches: isDepensesHeader,
  parse: parseDepensesCsv
};

function normalizeBudgetType(raw: string): BudgetTypeCode {
  if (raw === 'BG' || raw === 'BA' || raw === 'CAS' || raw === 'CCF') {
    return raw;
  }
  return 'OTHER';
}
