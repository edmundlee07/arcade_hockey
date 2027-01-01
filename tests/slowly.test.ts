import { describe, expect, it } from 'vitest';
import { Figures } from '../src/render/figure';
import { atOnce, spare, sparing } from '../src/render/slowly';

describe('getting pictures ready early', () => {
  /** Draws three pictures, keeping those there was time for. */
  const scene = (kept: Set<number>) => () => {
    for (const i of [1, 2, 3]) if (!kept.has(i) && spare()) kept.add(i);
  };

  it('always has time outside of that', () => {
    expect([spare(), spare(), spare()]).toEqual([true, true, true]);
  });

  it('makes one each time when there is no time left, until none are missing', () => {
    const kept = new Set<number>();
    const draw = scene(kept);
    expect([sparing(0, draw), kept.size]).toEqual([false, 1]);
    expect([sparing(0, draw), kept.size]).toEqual([false, 2]);
    expect([sparing(0, draw), kept.size]).toEqual([true, 3]);
  });

  it('makes them all when there is plenty', () => {
    const kept = new Set<number>();
    expect(sparing(performance.now() + 1e6, scene(kept))).toBe(true);
    expect(kept.size).toBe(3);
  });

  it('goes back to normal after something goes wrong', () => {
    expect(() => sparing(0, () => { throw new Error('no'); })).toThrow('no');
    expect([spare(), spare()]).toEqual([true, true]);
  });
});

it('makes the poses of a face-off a piece at a time, all of them from the usual ones', () => {
  const figures = new Figures();
  const { opening, usual, benches } = figures;
  expect(opening).toHaveLength(9);
  for (const shape of opening) {
    expect(shape === benches[0] || usual.includes(shape)).toBe(true);
    const work = shape.body!();
    expect(work.next().done).toBe(false);
    const { data, corners } = atOnce(work);
    expect(Math.max(...corners)).toBeLessThan(data.length);
  }
});
