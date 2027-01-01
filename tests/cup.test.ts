import { describe, expect, it } from 'vitest';
import { seasonOf } from '../src/data/cup';
import { drawChampion, drawCup, Glory, M, Mold } from '../src/render/body';
import { HONOURS, LASTS, LIFTED, OPENING, THEIRS } from '../src/render/ceremony';

describe('the Cup Final', () => {
  it('names the season from the date', () => {
    expect(seasonOf(new Date(2026, 11, 31))).toBe('2026-27');
    expect(seasonOf(new Date(2027, 5, 15))).toBe('2026-27');
    expect(seasonOf(new Date(2027, 8, 1))).toBe('2027-28');
    expect(seasonOf(new Date(2099, 9, 1))).toBe('2099-00');
  });

  it('is short enough to sit through', () => {
    const total = (list: readonly (keyof typeof LASTS)[]) => list.reduce((sum, kind) => sum + LASTS[kind], 0);
    expect(total(OPENING)).toBeLessThan(9);
    expect(total(HONOURS)).toBeLessThan(23);
    // A handshake, and then somebody else's cup.
    expect(total(THEIRS)).toBeLessThan(9);
    expect(LASTS.lift).toBeGreaterThan(LIFTED + 2);
  });

  it('is held up over the head, in both hands', () => {
    for (const stride of [-1, 0, 0.25, 0.5, 0.75]) {
      const s = new Mold();
      drawChampion(s, Glory.Lift, stride);
      const gloves: number[][] = [];
      for (let i = 0; i < s.balls.length; i += 5) if (s.balls[i + 4] === M.Glove) gloves.push(s.balls.slice(i, i + 3));
      const top = (side: number) => Math.max(...gloves.filter((b) => b[1]! * side > 0).map((b) => b[2]!));
      for (const side of [-1, 1]) expect(top(side)).toBeGreaterThan(s.head.at[2]);
    }
  });

  it('stands on the table without sinking in', () => {
    const s = new Mold();
    s.step = 0.12;
    drawCup(s);
    let low = 99;
    for (let i = 0; i < s.balls.length; i += 5) low = Math.min(low, s.balls[i + 2]! - s.balls[i + 3]!);
    expect(low).toBeGreaterThan(-0.2);
  });
});
