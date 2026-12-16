/** Sparse-override contract shared by every simulation submodule.
 * An override key is absent when the simulated value equals the base value
 * (within 1 EUR), so "modified" is exactly "key present". Builders read the
 * map; mutations return a new map and never mutate their input. */



/** A simulated amount closer than this to its base value is stored as "unchanged". */
const UNCHANGED_EPSILON_EUR = 1;

export const pctChange = (base: number, delta: number): number => (base > 0 ? (delta / base) * 100 : 0);

/** Store `value` for `key`, or drop the key when it is within epsilon of `base`. */
export function setOrClear(target: Record<string, number>, key: string, value: number, base: number): void {
  if (Math.abs(value - base) < UNCHANGED_EPSILON_EUR) delete target[key];
  else target[key] = value;
}

/** Remove the override of each given key. */
export function clearKeys(current: Record<string, number>, keys: Iterable<string>): Record<string, number> {
  const next = { ...current };
  for (const k of keys) delete next[k];
  return next;
}
