/** Parser for the official PLF "Recettes" CSV (`;`-separated). Pure — see `core-csv-parser.ts`. */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import type {ReceiptCategoryType, ReceiptRow} from '../../../shared/domain/models/receipts';
import {normalizeText} from '../../../shared/ui/formatters';
import {
  csvFailure,
  findColumnIndex,
  isValidCsvYear,
  parseCsvNumeric,
  sortedDetectedYears,
  type CsvFileParser,
  type CsvParseContext
} from './core-csv-parser';

export function isRecettesHeader(header: readonly string[]): boolean {
  return (
    header.some((h) => h.includes('type de recettes')) ||
    header.some((h) => h.includes('montant recettes'))
  );
}

export function parseRecettesCsv({rows, header}: CsvParseContext): ParsedCsvResult {
  const colYear = findColumnIndex(header, ['annee', 'exercice']);
  const colType = findColumnIndex(header, ['type de recettes', 'type']);
  const colCode = findColumnIndex(header, ['code ligne recettes', 'code']);
  const colLabel = findColumnIndex(header, ['libelle']);
  const colAmount = findColumnIndex(header, ['montant recettes plf', 'montant']);

  if (colYear < 0 || colType < 0 || colLabel < 0 || colAmount < 0) {
    return csvFailure('recettes', [
      'Colonnes manquantes pour le CSV Recettes. Attendu : Année;Type de recettes;Code Ligne Recettes;Libellé;Montant Recettes PLF'
    ]);
  }

  const recettes: ReceiptRow[] = [];
  const warnings: string[] = [];
  const yearsSet = new Set<number>();
  let totalAmount = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length < 4 || r.every((cell) => cell.trim() === '')) continue;

    const year = Math.round(parseCsvNumeric(r[colYear]));
    if (!isValidCsvYear(year)) {
      warnings.push(`Ligne ${i + 1} ignorée : année invalide ("${r[colYear] ?? ''}").`);
      continue;
    }

    const rawType = (r[colType] ?? '').trim();
    const code = colCode >= 0 ? (r[colCode] ?? '').trim().replace(/\.0$/, '') : '';
    const label = (r[colLabel] ?? '').trim() || `Ligne ${code || i}`;
    const amount = parseCsvNumeric(r[colAmount]);

    yearsSet.add(year);
    totalAmount += amount;
    recettes.push({
      year,
      rawType,
      category: classifyReceiptType(rawType),
      code,
      label,
      amount
    });
  }

  if (recettes.length === 0) {
    return csvFailure(
      'recettes',
      ['Aucune ligne de recette valide n’a pu être extraite du fichier.'],
      warnings
    );
  }

  return {
    kind: 'recettes',
    detectedYears: sortedDetectedYears(yearsSet),
    rowCount: recettes.length,
    totalAmount,
    recettes,
    errors: [],
    warnings
  };
}

export const recettesParser: CsvFileParser = {
  kind: 'recettes',
  matches: isRecettesHeader,
  parse: parseRecettesCsv
};

function classifyReceiptType(rawType: string): ReceiptCategoryType {
  const n = normalizeText(rawType);
  if (n.includes('union europeenne') || n.includes('europeen')) return 'psr_ue';
  if (n.includes('collectivites territoriales') || n.includes('collectivite')) return 'psr_ct';
  if (n.includes('non fiscale')) return 'non_fiscal';
  return 'fiscal';
}
