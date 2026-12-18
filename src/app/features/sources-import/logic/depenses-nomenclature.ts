/**
 * Parser for the PLF "Dépenses selon nomenclatures destination et nature" CSV (`;`-separated,
 * header `Type Mission;Mission;Code Mission;Programme;…;AE  PLF;CP PLF;…;Ministère`).
 * Unlike the by-destination layout it has no year column: the year comes from the file name
 * (`CsvParseContext.yearHint`). Pure — see `core-csv-parser.ts`.
 */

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

export function isDepensesNomenclatureHeader(header: readonly string[]): boolean {
  return header.includes('type mission') && header.some((h) => h.startsWith('cp plf'));
}

/** `"224.0"` → `"224"`; other values are just trimmed. */
function code(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\.0+$/, '');
}

export function parseDepensesNomenclatureCsv({rows, header: rawHeader, yearHint}: CsvParseContext): ParsedCsvResult {
  const header = rawHeader.map((h) => h.replace(/\s+/g, ' ').trim());
  const colType = findColumnIndex(header, ['type mission']);
  const colMisLabel = findColumnIndex(header, ['mission']);
  const colMisCode = findColumnIndex(header, ['code mission']);
  const colProg = findColumnIndex(header, ['programme']);
  const colProgLabel = findColumnIndex(header, ['libelle programme']);
  const colAct = findColumnIndex(header, ['action']);
  const colActLabel = findColumnIndex(header, ['libelle action']);
  const colSous = findColumnIndex(header, ['sous action']);
  const colSousLabel = findColumnIndex(header, ['libelle sousaction', 'libelle sous action']);
  const colCat = findColumnIndex(header, ['categorie']);
  const colTitre = findColumnIndex(header, ['code titre', 'titre']);
  const colAe = findColumnIndex(header, ['ae plf']);
  const colCp = findColumnIndex(header, ['cp plf']);
  const colMinistere = findColumnIndex(header, ['ministere']);

  if (colType < 0 || colMisLabel < 0 || colCp < 0) {
    return csvFailure('depenses', ['Colonnes manquantes pour le CSV Dépenses (nomenclature destination et nature).']);
  }
  if (yearHint === undefined || !isValidCsvYear(yearHint)) {
    return csvFailure('depenses', [
      'Ce fichier Dépenses ne contient pas de colonne année : incluez l’exercice dans le nom du fichier (ex. « plf-2024-depenses.csv »).'
    ]);
  }
  const year = yearHint;

  const depenses: ExpenseRow[] = [];
  const warnings: string[] = [];
  let totalCp = 0;
  let totalAe = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 10 || r.every((cell) => cell.trim() === '')) continue;

    const rawTypeBudget = (r[colType] ?? '').trim().toUpperCase();
    const typeBudget: BudgetTypeCode =
      rawTypeBudget === 'BG' || rawTypeBudget === 'BA' || rawTypeBudget === 'CAS' || rawTypeBudget === 'CCF'
        ? rawTypeBudget
        : 'OTHER';
    const ae = colAe >= 0 ? parseCsvNumeric(r[colAe]) : 0;
    const cp = parseCsvNumeric(r[colCp]);
    const titre = colTitre >= 0 ? Math.round(parseCsvNumeric(r[colTitre])) : 0;
    totalCp += cp;
    totalAe += ae;

    // Rebuild the hierarchical codes used by the by-destination layout (103 → 103-01 → 103-01-02).
    const prog = colProg >= 0 ? code(r[colProg]) : '';
    const act = colAct >= 0 ? code(r[colAct]) : '';
    const sous = colSous >= 0 ? code(r[colSous]) : '';
    const actionCode = act ? `${prog}-${act}` : '';
    const ministere = colMinistere >= 0 ? (r[colMinistere] ?? '').trim() : '';

    depenses.push({
      year,
      loi: 'PLF',
      typeBudget,
      rawTypeBudget,
      ministereCode: ministere,
      ministereLabel: ministere || 'Non précisé',
      missionCode: colMisCode >= 0 ? (r[colMisCode] ?? '').trim() : '',
      missionLabel: (r[colMisLabel] ?? '').trim() || 'Mission sans libellé',
      programmeCode: prog,
      programmeLabel: colProgLabel >= 0 ? (r[colProgLabel] ?? '').trim() : '',
      actionCode,
      actionLabel: colActLabel >= 0 ? (r[colActLabel] ?? '').trim() : '',
      sousActionCode: sous && actionCode ? `${actionCode}-${sous}` : '',
      sousActionLabel: colSousLabel >= 0 ? (r[colSousLabel] ?? '').trim() : '',
      categorie: colCat >= 0 ? code(r[colCat]) : '',
      titre: Number.isFinite(titre) && titre >= 1 && titre <= 7 ? titre : 0,
      ae,
      cp
    });
  }

  if (depenses.length === 0) {
    return csvFailure('depenses', ['Aucune ligne de dépense valide n’a pu être extraite du fichier.'], warnings);
  }

  return {
    kind: 'depenses',
    detectedYears: sortedDetectedYears(new Set([year])),
    rowCount: depenses.length,
    totalAmount: totalCp,
    totalAe,
    depenses,
    errors: [],
    warnings
  };
}

export const depensesNomenclatureParser: CsvFileParser = {
  kind: 'depenses',
  matches: isDepensesNomenclatureHeader,
  parse: parseDepensesNomenclatureCsv
};
