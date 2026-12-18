/** CSV entry point: cleans the text, tokenises it, then dispatches to the first
 * registered format parser whose header matches. Pure — see `core-csv-parser.ts`.
 *
 * Adding a file type: create its parser in this folder, implement `CsvFileParser`
 * (see `core-csv-parser.ts`), and add it to `CSV_FILE_PARSERS` below. Order matters —
 * the first matching parser wins, so keep loose matchers (financement-ps) last.
 */

import type { ParsedCsvResult } from '../../../shared/domain/models/dataset';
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
import { depensesParser } from './depenses';
import { depensesNomenclatureParser } from './depenses-nomenclature';
import { financementPsParser } from './financement-ps';
import { protectionSocialeParser } from './protection-sociale';
import { recettesParser } from './recettes';

/** Registered format parsers, in detection priority order. */
export const CSV_FILE_PARSERS: readonly CsvFileParser[] = [
  protectionSocialeParser,
  recettesParser,
  depensesParser,
  depensesNomenclatureParser,
  financementPsParser
];

/** Extra context for files that do not carry their own year. */
export interface ParseCsvOptions {
  /** Year to assume when the file has no year column. */
  yearHint?: number;
  /** Original file name; a 4-digit year in it (e.g. `plf-2024-…`) is used as the year hint. */
  fileName?: string;
}

function yearFromFileName(fileName: string | undefined): number | undefined {
  const m = fileName?.match(/(?:^|[^0-9])((?:19|20)\d{2})(?:[^0-9]|$)/);
  return m ? Number(m[1]) : undefined;
}

export function parseCsv(text: string, options: ParseCsvOptions = {}): ParsedCsvResult {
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
    return parser.parse({
      text: cleaned,
      rows,
      header,
      yearHint: options.yearHint ?? yearFromFileName(options.fileName)
    });
  }

  return csvFailure('recettes', [
    'Format CSV non reconnu. Utilisez les fichiers officiels PLF (Recettes ou Dépenses séparés par ";") les Comptes de la protection sociale DREES (séparés par ",") ou le financement de la protection sociale (nom;valeur en Md€).'
  ]);
}
