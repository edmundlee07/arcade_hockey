import { describe, expect, it } from 'vitest';
import { seasonOf } from '../src/data/cup';
import { BODY, CLASP, drawChampion, drawCup, drawGoalie, drawGreeter, Glory, GREETS, M, Mold, Save } from '../src/render/body';
import { HONOURS, inLine, LASTS, LIFTED, OPENING, SHAKES, THEIRS } from '../src/render/ceremony';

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
    expect(total(HONOURS)).toBeLessThan(27);
    // A handshake, and then somebody else's cup.
    expect(total(THEIRS)).toBeLessThan(13);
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

  it('has everybody shake the hand of everybody on the other team', () => {
    const met = new Set<string>();
    for (let age = 0; age < LASTS.shake; age += 1 / 60) {
      const [ours, theirs] = [true, false].map((winner) => [0, 1, 2, 3].map((who) => inLine(winner, who, age)));
      for (const [i, a] of ours!.entries()) {
        for (const b of theirs!) expect(Math.hypot(a.x - b.x, a.y - b.y), `at ${age}`).toBeGreaterThan(17);
        if (a.met < 0) continue;
        const b = theirs![a.met]!;
        expect(b.met).toBe(i);
        // The same step, so that both hands go up and down together, and the two palms in one place.
        expect(b.step).toBe(a.step);
        expect(GREETS[a.step]![0]).toBe(1);
        const [p, q] = [a, b].map(({ x, y, angle }) => [x + (CLASP[0] * Math.cos(angle) - CLASP[1] * Math.sin(angle)) * BODY, y + (CLASP[0] * Math.sin(angle) + CLASP[1] * Math.cos(angle)) * BODY]);
        expect(p![0]).toBeCloseTo(q![0]!, 3);
        expect(p![1]).toBeCloseTo(q![1]!, 3);
        met.add(`${i} ${a.met}`);
      }
    }
    expect(met.size).toBe(16);
    expect(LASTS.shake).toBeGreaterThan(SHAKES.at(-1)! + 0.75);
  });

  it('shakes with a bare right hand that gets all the way there', () => {
    for (const draw of [drawGreeter, (s: Mold, i: number) => drawGoalie(s, Save.Tall, i)]) for (const [step, [reach, lift]] of GREETS.entries()) {
      if (reach < 1) continue;
      const s = new Mold();
      draw(s, step);
      let near = 99;
      for (let i = 0; i < s.balls.length; i += 5) {
        const [x, y, z, r, m] = s.balls.slice(i, i + 5) as [number, number, number, number, number];
        if (m === M.Skin) near = Math.min(near, Math.hypot(x - CLASP[0], y - CLASP[1], z - CLASP[2] - lift) - r);
        expect(m).not.toBe(M.Wood);
      }
      expect(near).toBeLessThan(0.3);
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
