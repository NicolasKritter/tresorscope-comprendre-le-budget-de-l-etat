interface CompactTier {
  divisor: number;
  suffix: string;
  minDigits: number;
  maxDigits: number;
}

const COMPACT_TIERS: readonly CompactTier[] = [
  {divisor: 1, suffix: ' €', minDigits: 0, maxDigits: 0},
  {divisor: 1_000, suffix: ' k€', minDigits: 0, maxDigits: 1},
  {divisor: 1_000_000, suffix: ' M€', minDigits: 1, maxDigits: 1},
  {divisor: 1_000_000_000, suffix: ' Md€', minDigits: 2, maxDigits: 2}
];

/** Md€ keeps one decimal from 100 Md€ upward. */
function digitsFor(tier: CompactTier, abs: number): {min: number; max: number} {
  if (tier.divisor === 1_000_000_000 && abs >= 100_000_000_000) return {min: 1, max: 1};
  return {min: tier.minDigits, max: tier.maxDigits};
}

function roundTo(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

const NUMBER_FORMATTERS = new Map<string, Intl.NumberFormat>();
const FORMAT_CACHE_LIMIT = 4096;
const compactEurCache = new Map<number, string>();
const fullEurCache = new Map<number, string>();
const pctCaches = new Map<number, Map<number, string>>();

function cacheResult<K>(cache: Map<K, string>, key: K, compute: () => string): string {
  let result = cache.get(key);
  if (result === undefined) {
    result = compute();
    if (cache.size >= FORMAT_CACHE_LIMIT) cache.clear();
    cache.set(key, result);
  }
  return result;
}

function formatFrNumber(value: number, min: number, max = min): string {
  const key = `${min}-${max}`;
  let fmt = NUMBER_FORMATTERS.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: min,
      maximumFractionDigits: max
    });
    NUMBER_FORMATTERS.set(key, fmt);
  }
  return fmt.format(value);
}

/** "1,5 k€", "2,5 M€", "12,34 Md€". Rounds first, then picks the unit, so 999 960 € is "1,0 M€", not "1 000,0 k€". */
export function formatEurCompact(value: number): string {
  return cacheResult(compactEurCache, value, () => {
    const abs = Math.abs(value);
    let i = 0;
    while (i < COMPACT_TIERS.length - 1 && abs >= COMPACT_TIERS[i + 1].divisor) i++;
    if (i < COMPACT_TIERS.length - 1) {
      const {max} = digitsFor(COMPACT_TIERS[i], abs);
      if (roundTo(abs / COMPACT_TIERS[i].divisor, max) >= 1_000) i++;
    }

    const tier = COMPACT_TIERS[i];
    const {min, max} = digitsFor(tier, abs);
    const scaled = abs / tier.divisor;
    const isZero = roundTo(scaled, max) === 0;
    const sign = value < 0 && !isZero ? '-' : '';
    return `${sign}${formatFrNumber(scaled, min, max)}${tier.suffix}`;
  });
}

export function formatEurSignedCompact(value: number): string {
  const prefix = value > 0 && Math.round(value) > 0 ? '+' : '';
  return `${prefix}${formatEurCompact(value)}`;
}

export function formatEurFull(value: number): string {
  const rounded = Math.round(value) || 0;
  return cacheResult(fullEurCache, rounded, () => `${formatFrNumber(rounded, 0)} €`);
}

export function formatPct(value: number, decimals = 1): string {
  let cache = pctCaches.get(decimals);
  if (!cache) {
    cache = new Map<number, string>();
    pctCaches.set(decimals, cache);
  }
  return cacheResult(cache, value, () => `${formatFrNumber(value, decimals)} %`);
}

export function formatSignedPct(value: number, decimals = 2): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor || 0;
  const prefix = rounded > 0 ? '+' : '';
  return `${prefix}${formatPct(rounded, decimals)}`;
}

export function formatSignedPtsPib(value: number, decimals = 2): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor || 0;
  const prefix = rounded > 0 ? '+' : '';
  return `${prefix}${formatFrNumber(rounded, decimals)} pt de PIB`;
}

const countOf = (text: string, ch: string): number => text.split(ch).length - 1;
const THOUSANDS_COMMA_RE = /^[+-]?\d{1,3}(,\d{3})*$/;
const THOUSANDS_DOT_RE = /^[+-]?\d{1,3}(\.\d{3})*$/;

/** Drops `sep` used as a thousands separator; null unless every group is exactly 3 digits. */
function stripThousands(intPart: string, sep: ',' | '.'): string | null {
  const pattern = sep === ',' ? THOUSANDS_COMMA_RE : THOUSANDS_DOT_RE;
  return pattern.test(intPart) ? intPart.split(sep).join('') : null;
}

/**
 * Parses a number typed or pasted in French or English style.
 * "2 973,4", "2973.4", "1.234,56", "1,234.56" and "1.234.567" are accepted.
 * With one separator kind and one occurrence it is the decimal mark ("1,234" is 1.234);
 * repeated separators are thousands marks and must group by three digits.
 */
export function parseFlexibleDecimal(raw: string): number | null {
  const text = raw.trim().replace(/\s+/g, '');
  const commas = countOf(text, ',');
  const dots = countOf(text, '.');

  let normalized: string | null;
  if (commas > 0 && dots > 0) {
    const decimalSep = text.lastIndexOf(',') > text.lastIndexOf('.') ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    const at = text.lastIndexOf(decimalSep);
    const intPart = stripThousands(text.slice(0, at), thousandsSep);
    normalized = intPart === null ? null : `${intPart}.${text.slice(at + 1)}`;
  } else if (commas > 1 || dots > 1) {
    normalized = stripThousands(text, commas > 1 ? ',' : '.');
  } else {
    normalized = text.replace(',', '.');
  }

  if (normalized === null || normalized === '' || normalized === '-' || normalized === '+' || normalized === '.') {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatCount(value: number): string {
  return formatFrNumber(Math.round(value) || 0, 0);
}

const normalizedTextCache = new WeakMap<object, string>();

/** Normalized search text memoized per (immutable) object; `build` runs once per key. */
export function cachedNormalizedText(key: object, build: () => string): string {
  let text = normalizedTextCache.get(key);
  if (text === undefined) {
    text = normalizeText(build());
    normalizedTextCache.set(key, text);
  }
  return text;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
