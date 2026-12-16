import {parsePibDraft, pibToDraft} from './pib-input';

describe('pib-input', () => {
  it('shows PIB in Md€ with one decimal, or nothing', () => {
    expect(pibToDraft(2_973_000_000_000)).toBe('2973');
    expect(pibToDraft(2_973_400_000_000)).toBe('2973.4');
    expect(pibToDraft(null)).toBe('');
    expect(pibToDraft(0)).toBe('');
  });

  it('clears on empty, sets on a positive number, ignores everything else', () => {
    expect(parsePibDraft('  ')).toEqual({kind: 'clear'});
    expect(parsePibDraft('2 900,5')).toEqual({kind: 'set', eur: 2_900_500_000_000});
    for (const bad of ['abc', '0', '-3', '-']) expect(parsePibDraft(bad)).toEqual({kind: 'ignore'});
  });
});
