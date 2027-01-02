import { describe, expect, it } from 'vitest';
import { BENCHES, RINK } from '../src/data/tuning';
import { drawBench, Mold } from '../src/render/body';
import { ONLOOKERS } from '../src/render/onlookers';
import { KENNEL } from '../src/sim/quirks';
import { CENTER_Y, isOpen } from '../src/sim/rink';
import { benchY } from '../src/sim/world';

describe('the benches and the penalty boxes', () => {
  it('have no glass in front of them, and everywhere else does', () => {
    for (const side of [0, 1] as const) expect(isOpen(0, benchY(side))).toBe(true);
    for (const dy of [-37, 0, 37]) expect(isOpen(RINK.width, CENTER_Y + dy)).toBe(true);
    for (const x of [0, RINK.width]) for (const y of [120, 300, 640, 820]) expect(isOpen(x, y)).toBe(false);
  });

  it('are kept clear by everybody watching, and by the dog', () => {
    const ends = BENCHES.across + BENCHES.half;
    expect(Math.abs(KENNEL.y - CENTER_Y)).toBeGreaterThan(ends + 8);
    for (const place of ['pond', 'backyard', 'classic'] as const) for (const p of ONLOOKERS[place]) {
      const off = Math.abs(p.y - CENTER_Y);
      const onBench = p.x > -41 && p.x < 0 && Math.abs(off - BENCHES.across) < BENCHES.half;
      const inBox = p.x > RINK.width && p.x < RINK.width + 46 && off > 14 && off < BENCHES.box + BENCHES.boxHalf;
      expect(onBench || inBox, `${place} ${p.x} ${p.y}`).toBe(false);
    }
  });

  it('leave room for a crowd on both sides of the outdoor rinks, in different coats', () => {
    for (const place of ['pond', 'backyard'] as const) for (const left of [true, false]) {
      const near = ONLOOKERS[place].filter((p) => p.way === 'stand' && p.y > 100 && p.y < 840 && (left ? p.x < 0 && p.x > -50 : p.x > RINK.width && p.x < RINK.width + 50));
      expect(near.length, place).toBeGreaterThan(8);
      near.sort((a, b) => a.y - b.y).forEach((p, i) => { if (i) expect(p.who === near[i - 1]!.who && p.y - near[i - 1]!.y < 20, `${place} ${p.y}`).toBe(false); });
      for (const p of near) expect(Math.min(Math.abs(p.x), Math.abs(p.x - RINK.width))).toBeGreaterThan(RINK.boards);
    }
  });

  it('seat seven, or one alone in the box', () => {
    const wide = (alone: boolean) => {
      const s = new Mold();
      drawBench(s, 0, alone);
      const ys = s.balls.filter((_, i) => i % 5 === 1);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(wide(false)).toBeGreaterThan(95);
    expect(wide(false)).toBeLessThan(BENCHES.half * 2);
    expect(wide(true)).toBeLessThan(30);
  });
});
