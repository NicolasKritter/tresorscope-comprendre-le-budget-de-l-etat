import { layoutDonut } from './donut';
import { waterfallGridTicks, waterfallMaxBn } from './waterfall';

describe('layoutDonut', () => {
  const C = 2 * Math.PI * 50;

  it('returns nothing when there is nothing to draw', () => {
    expect(layoutDonut([], { radius: 50, gap: 2 })).toEqual([]);
    expect(layoutDonut([0, -5], { radius: 50, gap: 2 })).toEqual([]);
  });

  it('computes shares, trims the gap and offsets by cumulative length', () => {
    const [a, b] = layoutDonut([75, 25], { radius: 50, gap: 2 });
    expect(a.pct).toBeCloseTo(75);
    expect(b.pct).toBeCloseTo(25);
    expect(a.dashOffset === 0).toBe(true);
    expect(b.dashOffset).toBeCloseTo(-0.75 * C);
    expect(a.dashArray).toBe(`${0.75 * C - 2} ${C}`);
  });

  it('treats negative amounts as zero', () => {
    const [a, b] = layoutDonut([10, -10], { radius: 50, gap: 0 });
    expect(a.pct).toBe(100);
    expect(b.pct).toBe(0);
  });

  it('keeps tiny slices visible only when minVisible is set', () => {
    const tiny = [1_000_000, 1];
    expect(layoutDonut(tiny, { radius: 50, gap: 2 })[1].dashArray.startsWith('0 ')).toBe(true);
    expect(layoutDonut(tiny, { radius: 50, gap: 2, minVisible: 1 })[1].dashArray.startsWith('1 ')).toBe(true);
  });

  it('fills the circle for a lone slice when asked', () => {
    expect(layoutDonut([5], { radius: 50, gap: 2, fullWhenSingle: true })[0].dashArray).toBe(`${C} ${C}`);
    expect(layoutDonut([5], { radius: 50, gap: 2 })[0].dashArray).toBe(`${C - 2} ${C}`);
  });
});

describe('waterfall axis', () => {
  it('rounds the maximum up to whole 100 Md€ with a floor of 100', () => {
    expect(waterfallMaxBn(0, 0)).toBe(100);
    expect(waterfallMaxBn(450e9, 300e9)).toBe(500);
    expect(waterfallMaxBn(500e9, 0)).toBe(500);
  });

  it('draws five evenly spaced ticks from top to bottom', () => {
    const ticks = waterfallGridTicks(400);
    expect(ticks.map((t) => t.label)).toEqual(['400', '300', '200', '100', '0']);
    expect(ticks[0].y).toBe(24);
    expect(ticks[4].y).toBe(200);
  });
});
