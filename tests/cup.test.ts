import { describe, expect, it } from 'vitest';
import { seasonOf } from '../src/data/cup';
import { drawChampion, drawCup, drawGoalie, drawGreeter, Glory, M, Mold, Save } from '../src/render/body';
import { HONOURS, LASTS, LIFTED, OPENING, THEIRS } from '../src/render/ceremony';
import { greeterAt, HANDSHAKES, palmAt } from '../src/render/handshakes';
import type { Greeter } from '../src/render/handshakes';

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
    expect(total(HONOURS)).toBeLessThan(28);
    // A handshake, and then somebody else's cup.
    expect(total(THEIRS)).toBeLessThan(14);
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

  describe('has a handshake line', () => {
    const greeters = [0, 1, 2, 3].map((who) => {
      const s = new Mold();
      if (who < 3) drawGreeter(s, who);
      else drawGoalie(s, Save.Tall, true);
      return s;
    });
    const bones = greeters.map((s) => s.arms);

    it('with sticks and helmets in their left hands, and nothing on their heads', () => {
      for (const [who, s] of greeters.entries()) {
        const [left] = s.arms;
        expect(s.carried?.wears).toBe(who < 3 ? 'helmet' : 'mask');
        expect(s.carried!.at[1]).toBeLessThan(0);
        const held: number[][] = [];
        for (let i = 0; i < s.balls.length; i += 5) {
          const [f, r, u, , m] = s.balls.slice(i, i + 5) as [number, number, number, number, number];
          // Hats and helmets are in the hand, not up on the head.
          if ((m & 31) === M.Helmet) expect(u).toBeLessThan(s.head.at[2] - 8);
          if (m >> 5 === 126) held.push([f, r, u]);
        }
        expect(held.length).toBeGreaterThan(8);
        // It goes through the hand, and not through the ice.
        expect(Math.min(...held.map((p) => Math.hypot(p[0]! - left!.hand[0], p[1]! - left!.hand[1], p[2]! - left!.hand[2])))).toBeLessThan(1.5);
        expect(Math.min(...held.map((p) => p[2]!))).toBeGreaterThan(0);
      }
    });
    const line = (age: number) => ([0, 1] as const).map((team) => bones.map((b, who) => greeterAt(team, who, age, b)));

    it('where everybody takes the hand of everybody on the other team', () => {
      const met = new Set<string>();
      for (let age = 0; age < LASTS.shake; age += 1 / 60) {
        const [ours, theirs] = line(age) as [Greeter[], Greeter[]];
        for (const [i, a] of ours.entries()) {
          for (const b of theirs) expect(Math.hypot(a.x - b.x, a.y - b.y), `at ${age}`).toBeGreaterThan(17.5);
          expect(a.holding.length).toBeLessThan(2);
          for (const j of a.holding) {
            expect(theirs[j]!.holding).toEqual([i]);
            const [p, q] = [palmAt(a), palmAt(theirs[j]!)];
            expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${i} and ${j} at ${age}`).toBeLessThan(0.8);
            met.add(`${i} ${j}`);
          }
        }
      }
      expect(met.size).toBe(16);
      expect(LASTS.shake).toBeGreaterThan(HANDSHAKES.at(-1)!.off + 0.4);
    });

    it('with nobody in step', () => {
      for (let i = 1; i < HANDSHAKES.length; i++) expect(HANDSHAKES[i]!.on - HANDSHAKES[i - 1]!.on).toBeGreaterThan(0.06);
      for (const { on, off } of HANDSHAKES) expect(off - on).toBeGreaterThan(0.4);
      expect(new Set(HANDSHAKES.map(({ on, off }) => (off - on).toFixed(2))).size).toBeGreaterThan(8);
      expect(new Set(HANDSHAKES.map(({ pumps }) => pumps)).size).toBeGreaterThan(2);
    });

    it('that never jumps', () => {
      let before = line(0);
      for (let age = 1 / 60; age < LASTS.shake; age += 1 / 60) {
        const now = line(age);
        for (const team of [0, 1]) for (let who = 0; who < 4; who++) {
          const [a, b] = [before[team]![who]!, now[team]![who]!];
          expect(Math.abs(b.angle - a.angle)).toBeLessThan(0.06);
          expect(Math.abs(b.gaze - a.gaze)).toBeLessThan(0.12);
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(0.35);
          for (const arm of [0, 1] as const) {
            const [p, q] = [a.bent[arm].hand, b.bent[arm].hand];
            expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), `${team} ${who} at ${age}`).toBeLessThan(1.5);
          }
        }
        before = now;
      }
    });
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
