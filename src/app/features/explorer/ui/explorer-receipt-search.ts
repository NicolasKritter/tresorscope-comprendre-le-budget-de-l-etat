/** Explorer receipt shaping: accent-insensitive search over receipt lines. */

import type {ReceiptRow} from '../../../shared/domain/models/receipts';
import {cachedNormalizedText, normalizeText} from '../../../shared/ui/formatters';

function receiptSearchText(r: ReceiptRow): string {
  return cachedNormalizedText(r, () => `${r.code} ${r.label} ${r.rawType}`);
}

/** All receipt lines matching the query, largest absolute amount first. */
export function searchAllReceipts(rows: readonly ReceiptRow[], query: string): ReceiptRow[] {
  const q = normalizeText(query);
  const filtered = q ? rows.filter((r) => receiptSearchText(r).includes(q)) : rows;
  return [...filtered].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

export function searchReceipts(rows: readonly ReceiptRow[], query: string): readonly ReceiptRow[] {
  const q = normalizeText(query);
  return q ? rows.filter((r) => receiptSearchText(r).includes(q)) : rows;
}

export function receiptLineKey(r: ReceiptRow): string {
  return `${r.code}::${r.label}`;
}
