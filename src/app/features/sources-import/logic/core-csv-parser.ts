/** Shared CSV plumbing for the per-format parsers in this folder — pure, no Angular or DOM.
 *
 * One file per supported file type (`recettes.ts`, `depenses.ts`,
 * `protection-sociale.ts`, `financement-ps.ts`) implements `CsvFileParser`;
 * `csv-parser.ts` holds the registry that dispatches to them. To support a
 * new file type: add its parser file, then register it in `csv-parser.ts`.
 * Everything file-format-agnostic (delimiter detection, quoted-field
 * tokenising, header normalisation, column lookup, number parsing) lives
 * here so the format parsers never duplicate it.
 */

import type {ParsedCsvResult} from '../../../shared/domain/models/dataset';
import {normalizeText} from '../../../shared/ui/formatters';

export type CsvDelimiter = ';' | ',';

/** Upload limits so a hostile or accidental huge CSV cannot exhaust browser memory/CPU. */
export const MAX_CSV_BYTES = 10 * 1024 * 1024;
export const MAX_CSV_ROWS = 100_000;

/** Everything a format parser needs, already tokenised by the dispatcher. */
export interface CsvParseContext {
  /** BOM-stripped, trimmed source text (parsers that re-read raw lines use it). */
  text: string;
  rows: string[][];
  /** Normalised header row (see `normalizeHeaderRow`). */
  header: string[];
  /** Exercice to use when the file itself has no year column (from the file name or the caller). */
  yearHint?: number;
}

/** One supported CSV file type: how to recognise it, and how to parse it. */
export interface CsvFileParser {
  readonly kind: ParsedCsvResult['kind'];
  matches: (header: readonly string[]) => boolean;
  parse: (context: CsvParseContext) => ParsedCsvResult;
}

/** Removes any leading BOM and surrounding whitespace. */
export function cleanCsvText(text: string): string {
  return text.replace(/^\uFEFF+/, '').trim();
}

/** Empty `ParsedCsvResult` carrying only errors/warnings — the parsers' failure shape. */
export function csvFailure(
  kind: ParsedCsvResult['kind'],
  errors: string[],
  warnings: string[] = []
): ParsedCsvResult {
  return {kind, detectedYears: [], rowCount: 0, totalAmount: 0, errors, warnings};
}

export function detectDelimiter(text: string): CsvDelimiter {
  const firstLineEnd = text.search(/\r?\n/);
  const headerLine = firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text;
  let semicolons = 0;
  let commas = 0;
  let inQuotes = false;
  for (const ch of headerLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ';') semicolons++;
      else if (ch === ',') commas++;
    }
  }
  return commas > semicolons ? ',' : ';';
}

/** Splits delimited text into rows, honouring quoted fields (`""` is an escaped quote). */
export function parseDelimitedCsv(text: string, delimiter: CsvDelimiter): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r') {
        if (i + 1 < text.length && text[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else if (ch === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

/** Normalises a raw header row for the parsers' exact/`includes` column matching. */
export function normalizeHeaderRow(row: readonly string[]): string[] {
  return row.map((h) => normalizeText(h.replace(/^\uFEFF+/, '')));
}

/** Exact column match first (in candidate order), then substring match. -1 when absent. */
export function findColumnIndex(headers: readonly string[], candidates: readonly string[]): number {
  for (const candidate of candidates) {
    const exact = headers.findIndex((h) => h === candidate);
    if (exact >= 0) return exact;
  }
  for (const candidate of candidates) {
    const partial = headers.findIndex((h) => h.includes(candidate));
    if (partial >= 0) return partial;
  }
  return -1;
}

/** Parses a French/English formatted number cell; 0 when empty or unparseable. */
export function parseCsvNumeric(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!trimmed) return 0;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function isValidCsvYear(year: number): boolean {
  return Number.isFinite(year) && year >= 1990 && year <= 2100;
}

export function sortedDetectedYears(years: ReadonlySet<number>): number[] {
  return Array.from(years).sort((a, b) => a - b);
}
