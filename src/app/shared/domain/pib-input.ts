import { parseFlexibleDecimal } from '../ui/formatters';

const BILLION = 1_000_000_000;

/** Text shown in a PIB input: Md€ with one decimal, or '' when there is no PIB. */
export function pibToDraft(pibEur: number | null): string {
  return pibEur && pibEur > 0 ? String(Math.round((pibEur / BILLION) * 10) / 10) : '';
}

export type PibEdit = { kind: 'clear' } | { kind: 'set'; eur: number } | { kind: 'ignore' };

/** Interprets what the user typed (in Md€): empty clears, a positive number sets, anything else is ignored. */
export function parsePibDraft(raw: string): PibEdit {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'clear' };
  const md = parseFlexibleDecimal(trimmed);
  return md !== null && md > 0 ? { kind: 'set', eur: md * BILLION } : { kind: 'ignore' };
}
