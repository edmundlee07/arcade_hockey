import { describe, expect, it } from 'vitest';
import { REFEREE, RINK, STEP } from '../src/data/tuning';
import { Replay } from '../src/replay';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { Call } from '../src/sim/referee';
import { CENTER_X, CENTER_Y, collideBoards, goalLineY } from '../src/sim/rink';
import { startDuel } from '../src/sim/shootout';
import type { Input } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });
const game = (seed: number): Match => createMatch([false, false], 'normal', seed, 'normal', ['owls', 'motors']);
const step = (m: Match): void => stepMatch(m, [still(), still()]);
const until = (m: Match, phase: string): void => {
  for (let i = 0; i < 60 / STEP && m.world.phase !== phase; i++) step(m);
};

/** The first match with a goal in its opening period. */
const scoring = (() => {
  for (let seed = 1; ; seed++) {
    const m = game(seed);
    while (m.world.phase !== 'goal' && m.world.phase !== 'break') step(m);
    if (m.world.phase === 'goal' && m.clock < 55) return seed;
  }
})();

describe('the referee', () => {
  it('never changes how a match goes', () => {
    for (const seed of [3, 41]) {
      const [a, b] = [game(seed), game(seed)];
      b.world.ref.on = false;
      for (let i = 0; i < 70 / STEP; i++) {
        step(a);
        step(b);
      }
      const { ref: _a, ...one } = a.world;
      const { ref: _b, ...two } = b.world;
      expect(one).toEqual(two);
    }
  });

  it('stays on the ice, out of the nets, and never jumps about while play is on', () => {
    for (const seed of [5, 6, 7]) {
      const m = game(seed);
      const { ref } = m.world;
      let was = { x: ref.x, y: ref.y };
      let live = false;
      for (let i = 0; i < 60 / STEP; i++) {
        step(m);
        const at = { x: ref.x, y: ref.y, vx: 0, vy: 0 };
        expect(collideBoards(at, REFEREE.radius - 0.5, 0)).toBe(0);
        expect(Math.hypot(at.x - ref.x, at.y - ref.y)).toBeLessThan(0.01);
        for (const v of [ref.x, ref.y, ref.z, ref.vx, ref.vy, ref.facing]) expect(Number.isFinite(v)).toBe(true);
        if (live && m.world.phase === 'play') expect(Math.hypot(ref.x - was.x, ref.y - was.y)).toBeLessThan(12);
        live = m.world.phase === 'play';
        was = { x: ref.x, y: ref.y };
      }
    }
  });

  it('keeps up with the play, but gives the puck room', () => {
    let [steps, near, lost] = [0, 0, 0];
    for (const seed of [11, 12, 13, 14]) {
      const m = game(seed);
      for (let i = 0; i < 55 / STEP; i++) {
        step(m);
        const { ref, puck, phase } = m.world;
        if (phase !== 'play') continue;
        const d = Math.hypot(ref.x - puck.x, ref.y - puck.y);
        steps++;
        if (d < 24) near++;
        if (Math.abs(ref.y - puck.y) > 330) lost++;
      }
    }
    expect(near / steps).toBeLessThan(0.06);
    expect(lost / steps).toBeLessThan(0.08);
  });

  it('drops the puck at centre ice, then points at the net after a goal', () => {
    const m = game(scoring);
    const { ref, puck } = m.world;
    expect(ref.on).toBe(true);
    expect(ref.call).toBe(Call.Drop);
    expect(Math.hypot(ref.x - CENTER_X, ref.y - CENTER_Y)).toBeLessThan(20);
    until(m, 'play');
    for (let i = 0; i < 1 / STEP; i++) step(m);
    expect(ref.call).not.toBe(Call.Drop);
    until(m, 'goal');
    expect(m.world.phase).toBe('goal');
    for (let i = 0; i < 1.3 / STEP; i++) step(m);
    expect(ref.call).toBe(Call.Goal);
    // Close enough to see it, and facing it.
    const net = goalLineY(puck.y < CENTER_Y ? 1 : 0);
    const far = Math.hypot(CENTER_X - ref.x, net - ref.y);
    expect(far).toBeLessThan(260);
    expect((Math.cos(ref.facing) * (CENTER_X - ref.x) + Math.sin(ref.facing) * (net - ref.y)) / far).toBeGreaterThan(0.8);
  });

  it('stands by the net in a shootout, and is in the replay', () => {
    const m = game(4);
    startDuel(m);
    step(m);
    expect(Math.abs(m.world.ref.y - goalLineY(m.duel!.side === 0 ? 1 : 0))).toBeLessThan(12);

    const g = game(scoring);
    const film = new Replay();
    until(g, 'play');
    let at = 0;
    while (g.world.phase === 'play') {
      step(g);
      film.record(g.world);
      at = g.world.ref.x;
    }
    for (let i = 0; i < 0.7 / STEP; i++) {
      step(g);
      film.record(g.world);
    }
    film.play(g.world);
    while (!film.scored) film.step();
    film.show(0);
    expect(Math.abs(film.world.ref.x - at)).toBeLessThan(6);
    expect(film.world.ref.x).toBeLessThan(RINK.width);
  });
});
