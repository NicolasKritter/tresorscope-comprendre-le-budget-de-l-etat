/** Generic donut-slice geometry (SVG dash layout). App-agnostic: amounts in, slices out. */



export interface DonutSlice {
  /** Share of the total, in percent. */
  pct: number;
  /** SVG `stroke-dasharray` for a circle of the given radius. */
  dashArray: string;
  /** SVG `stroke-dashoffset`: negative cumulative length of the previous slices. */
  dashOffset: number;
}

export interface DonutOptions {
  radius: number;
  /** Visual gap trimmed from every slice. */
  gap: number;
  /** Smallest visible slice length (0 lets tiny slices vanish). */
  minVisible?: number;
  /** A lone slice fills the circle instead of being trimmed by the gap. */
  fullWhenSingle?: boolean;
}

/**
 * Lays out donut slices for `amounts` (negatives count as zero).
 * Returns [] when there is nothing to draw.
 */
export function layoutDonut(amounts: readonly number[], opts: DonutOptions): DonutSlice[] {
  const clamped = amounts.map((a) => Math.max(0, a));
  const total = clamped.reduce((s, a) => s + a, 0);
  if (total <= 0) return [];

  const circumference = 2 * Math.PI * opts.radius;
  const minVisible = opts.minVisible ?? 0;
  const lone = !!opts.fullWhenSingle && clamped.length === 1;
  let cumulative = 0;

  return clamped.map((amount) => {
    const pct = (amount / total) * 100;
    const segLen = (pct / 100) * circumference;
    const visibleLen = lone ? segLen : Math.max(minVisible, segLen - opts.gap);
    const slice: DonutSlice = {
      pct,
      dashArray: `${visibleLen} ${circumference}`,
      dashOffset: -cumulative
    };
    cumulative += segLen;
    return slice;
  });
}

/** Pairs each item with its donut slice; empty when there is nothing to draw. */
export function withDonutSlices<T extends {amount: number}>(
  items: readonly T[],
  opts: DonutOptions
): (T & DonutSlice)[] {
  const slices = layoutDonut(
    items.map((i) => i.amount),
    opts
  );
  return slices.length === 0 ? [] : items.map((it, i) => ({...it, ...slices[i]}));
}
