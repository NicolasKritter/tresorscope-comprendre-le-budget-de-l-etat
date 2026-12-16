/** CSV entry point: cleans the text, tokenises it, then dispatches to the first
 * registered format parser whose header matches. Pure — see `core-csv-parser.ts`.
 *
 * Adding a file type: create its parser in this folder, implement `CsvFileParser`
 * (see `core-csv-parser.ts`), and add it to `CSV_FILE_PARSERS` below. Order matters —
 * the first matching parser wins, so keep loose matchers (financement-ps) last.
 */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import {
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  cleanCsvText,
  csvFailure,
  detectDelimiter,
  normalizeHeaderRow,
  parseDelimitedCsv,
  type CsvFileParser
} from './core-csv-parser';
import {depensesParser} from './depenses';
import {financementPsParser} from './financement-ps';
import {protectionSocialeParser} from './protection-sociale';
import {recettesParser} from './recettes';

/** Registered format parsers, in detection priority order. */
export const CSV_FILE_PARSERS: readonly CsvFileParser[] = [
  protectionSocialeParser,
  recettesParser,
  depensesParser,
  financementPsParser
];

export function parseCsv(text: string): ParsedCsvResult {
  if (text.length > MAX_CSV_BYTES) {
    return csvFailure('recettes', [
      'Le fichier CSV dépasse la taille maximale autorisée (10 Mo).'
    ]);
  }

  const cleaned = cleanCsvText(text);
  if (!cleaned) {
    return csvFailure('recettes', ['Le fichier CSV est vide.']);
  }

  const delimiter = detectDelimiter(cleaned);
  const rows = parseDelimitedCsv(cleaned, delimiter);
  if (rows.length > MAX_CSV_ROWS) {
    return csvFailure('recettes', [
      'Le fichier CSV contient trop de lignes (100 000 maximum).'
    ]);
  }
  if (rows.length < 2) {
    return csvFailure('recettes', [
      'Le fichier ne contient pas assez de lignes (en-tête + données requis).'
    ]);
  }

  const header = normalizeHeaderRow(rows[0]);
  const parser = CSV_FILE_PARSERS.find((p) => p.matches(header));
  if (parser) {
    return parser.parse({text: cleaned, rows, header});
  }

  return csvFailure('recettes', [
    'Format CSV non reconnu. Utilisez les fichiers officiels PLF (Recettes ou Dépenses séparés par ";") les Comptes de la protection sociale DREES (séparés par ",") ou le financement de la protection sociale (nom;valeur en Md€).'
  ]);
}
