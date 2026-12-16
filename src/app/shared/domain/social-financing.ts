import type {DataSource, SocialFinancingDatasetEntry} from './models/dataset';
import type {SocialFinancingRow} from './models/social-protection';
import {normalizeText, parseFlexibleDecimal} from '../ui/formatters';

export interface SocialFinancingSummary {
  hasData: boolean;
  year: number;
  isYearAligned: boolean;
  sourceType: DataSource;
  fileName: string;
  total: number;
  sources: {label: string; amount: number; sharePct: number; includesEtat: boolean}[];
}

const BILLION = 1_000_000_000;

/**
 * Parses the "financement de la protection sociale" summary CSV (`nom;valeur;`).
 * The file carries no year column and amounts are in Md€; the caller supplies the year.
 */
export function parseSocialFinancingCsv(text: string, year: number): SocialFinancingRow[] {
  const lines = text.replace(/^\uFEFF+/, '').split(/\r?\n/);
  const rows: SocialFinancingRow[] = [];
  for (const line of lines.slice(1)) {
    const [rawLabel, rawValue] = line.split(';');
    const label = (rawLabel ?? '').trim();
    const value = parseFlexibleDecimal(rawValue ?? '');
    if (!label || value === null) continue;
    rows.push({year, label, amount: value * BILLION});
  }
  return rows;
}

/** Entry for `selectedYear`, else the most recent non-empty one. */
export function pickSocialFinancingEntry(
  byYear: ReadonlyMap<number, SocialFinancingDatasetEntry>,
  selectedYear: number
): SocialFinancingDatasetEntry | null {
  const exact = byYear.get(selectedYear);
  if (exact && exact.rows.length > 0) return exact;
  for (const yr of Array.from(byYear.keys()).sort((a, b) => b - a)) {
    const entry = byYear.get(yr);
    if (entry && entry.rows.length > 0) return entry;
  }
  return null;
}

export function summarizeSocialFinancing(
  entry: SocialFinancingDatasetEntry | null,
  selectedYear: number
): SocialFinancingSummary {
  const rows = entry?.rows ?? [];
  const total = rows.reduce((acc, r) => acc + r.amount, 0);
  const sources = rows.map((r) => ({
    label: r.label,
    amount: r.amount,
    sharePct: total > 0 ? (r.amount / total) * 100 : 0,
    // "Autres transferts (dont concours financiers de l’État)" contains State money.
    includesEtat: normalizeText(r.label).includes('etat')
  }));
  return {
    hasData: rows.length > 0,
    year: entry?.year ?? selectedYear,
    isYearAligned: !entry || entry.year === selectedYear,
    sourceType: entry?.sourceType ?? 'bundled',
    fileName: entry?.fileName ?? '',
    total,
    sources
  };
}
