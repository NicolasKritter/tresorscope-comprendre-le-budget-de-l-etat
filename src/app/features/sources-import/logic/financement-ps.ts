/** Parser for the "financement de la protection sociale" summary CSV (`nom;valeur;`, amounts in Md€).
 * Pure — see `core-csv-parser.ts`. Row parsing itself lives in `shared/domain/social-financing.ts`
 * (it is also used for the bundled file); this parser only wraps it as a `ParsedCsvResult`.
 *
 * Its header (`nom`/`valeur`) is deliberately loose: it relies on the registry order in
 * `csv-parser.ts`, where it is tried last — after recettes and dépenses have been ruled out.
 */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import {parseSocialFinancingCsv} from '../../../shared/domain/social-financing';
import type {CsvFileParser, CsvParseContext} from './core-csv-parser';

export function isFinancementPsHeader(header: readonly string[]): boolean {
  return header.includes('nom') && header.includes('valeur');
}

export function parseFinancementPsCsv({text}: CsvParseContext): ParsedCsvResult {
  // No year column: rows are tagged with year 0 and the user supplies the year at import.
  const socialFinancing = parseSocialFinancingCsv(text, 0);
  return {
    kind: 'financement_ps',
    detectedYears: [],
    rowCount: socialFinancing.length,
    totalAmount: socialFinancing.reduce((acc, r) => acc + r.amount, 0),
    socialFinancing,
    errors:
      socialFinancing.length === 0
        ? ['Aucune ligne de financement valide (attendu : nom;valeur, en Md€).']
        : [],
    warnings: []
  };
}

export const financementPsParser: CsvFileParser = {
  kind: 'financement_ps',
  matches: isFinancementPsHeader,
  parse: parseFinancementPsCsv
};
