import {
  formatCount,
  formatEurCompact,
  formatEurFull,
  formatEurSignedCompact,
  formatSignedPct,
  formatSignedPtsPib,
  parseFlexibleDecimal
} from './formatters';

// toLocaleString('fr-FR') uses U+202F (narrow nbsp) and U+00A0; normalise for readable assertions.
const norm = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

describe('formatEurCompact', () => {
  it('formats each magnitude', () => {
    expect(norm(formatEurCompact(0))).toBe('0 €');
    expect(norm(formatEurCompact(742))).toBe('742 €');
    expect(norm(formatEurCompact(1_500))).toBe('1,5 k€');
    expect(norm(formatEurCompact(2_500_000))).toBe('2,5 M€');
    expect(norm(formatEurCompact(12_340_000_000))).toBe('12,34 Md€');
    expect(norm(formatEurCompact(450_000_000_000))).toBe('450,0 Md€');
    expect(norm(formatEurCompact(-3_000_000))).toBe('-3,0 M€');
  });

  it('promotes to the next unit when rounding would reach 1000', () => {
    expect(norm(formatEurCompact(999.6))).toBe('1 k€');
    expect(norm(formatEurCompact(999_960))).toBe('1,0 M€');
    expect(norm(formatEurCompact(999_960_000))).toBe('1,00 Md€');
  });

  it('does not print a negative zero', () => {
    expect(norm(formatEurCompact(-0.2))).toBe('0 €');
    expect(norm(formatEurSignedCompact(-0.2))).toBe('0 €');
  });
});

describe('negative zero', () => {
  it('never shows "-0" in the other formatters', () => {
    expect(norm(formatEurFull(-0.2))).toBe('0 €');
    expect(formatCount(-0.2)).toBe('0');
    expect(norm(formatSignedPct(-0.001))).toBe('0,00 %');
    expect(norm(formatSignedPtsPib(-0.001))).toBe('0,00 pt de PIB');
  });

  it('keeps real signs', () => {
    expect(norm(formatEurSignedCompact(2_000_000))).toBe('+2,0 M€');
    expect(norm(formatSignedPct(0.5))).toBe('+0,50 %');
    expect(norm(formatSignedPct(-0.5))).toBe('-0,50 %');
  });
});

describe('parseFlexibleDecimal', () => {
  it('parses plain, French and spaced numbers', () => {
    expect(parseFlexibleDecimal('12')).toBe(12);
    expect(parseFlexibleDecimal(' 3,5 ')).toBe(3.5);
    expect(parseFlexibleDecimal('2 973,4')).toBe(2973.4);
    expect(parseFlexibleDecimal('2\u202f973,4')).toBe(2973.4);
    expect(parseFlexibleDecimal('-1,5')).toBe(-1.5);
    expect(parseFlexibleDecimal('2973.4')).toBe(2973.4);
  });

  it('understands thousands separators when a decimal separator is also present', () => {
    expect(parseFlexibleDecimal('1.234,56')).toBe(1234.56);
    expect(parseFlexibleDecimal('1,234.56')).toBe(1234.56);
  });

  it('understands repeated thousands separators', () => {
    expect(parseFlexibleDecimal('1.234.567')).toBe(1234567);
    expect(parseFlexibleDecimal('1,234,567')).toBe(1234567);
  });

  it('rejects non-numbers', () => {
    for (const bad of ['', '-', '+', '.', ',', 'abc', '1,2,3x', '1..2', '--1']) {
      expect(parseFlexibleDecimal(bad), bad).toBeNull();
    }
  });
});
