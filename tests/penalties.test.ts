import { describe, expect, it } from 'vitest';
import { PENALTY, RINK, STEP } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { isAlone, wrongWith } from '../src/sim/penalties';
import { CENTER_Y } from '../src/sim/rink';
import type { Input } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });
const step = (m: Match, me: Input = still()): void => stepMatch(m, [me, still()]);

/** A strict match in the middle of play, with everybody well out of the way. */
function live(seed = 3, people: [boolean, boolean] = [true, true]): Match {
  const m = createMatch(people, 'normal', seed, 'normal', ['owls', 'motors']);
  m.strict = true;
  m.fightsLeft = 0;
  while (m.world.phase !== 'play') step(m);
  const w = m.world;
  w.skaters.forEach((s, i) => Object.assign(s, { x: 90 + i * 20, y: 760, vx: 0, vy: 0, lock: 0, since: 9 }));
  Object.assign(w.puck, { owner: -1, heldBy: -1, passTo: -1, x: 380, y: 700, vx: 0, vy: 0, z: 0 });
  m.control = [0, 3];
  return m;
}

/** Player 0 runs into player 3, who doesn't have the puck. */
function shove(m: Match): void {
  const [a, b] = [m.world.skaters[0]!, m.world.skaters[3]!];
  Object.assign(a, { x: 200, y: 400, vx: 0, vy: -10, facing: -Math.PI / 2, burstWait: 0, prevB2: false });
  Object.assign(b, { x: 200, y: 372, vx: 0, vy: 0, facing: Math.PI / 2, down: 0, guard: 0, out: 0 });
  for (let i = 0; i < 20; i++) step(m, { ...still(), y: -1, b2: i < 3 });
}

/** Tries again until the referee is looking. */
function shoveUntil(m: Match, done: () => boolean): void {
  for (let i = 0; i < 40 && !done(); i++) shove(m);
}

describe('penalties', () => {
  it('knows a fair hit from a foul', () => {
    const m = live();
    const w = m.world;
    const s = w.skaters[3]!;
    Object.assign(s, { x: 240, y: 400, facing: 0 });
    expect(wrongWith(w, 3, -1, 0)).toBe('interference');
    w.puck.owner = 3;
    expect(wrongWith(w, 3, -1, 0)).toBeUndefined();
    // In the middle of the ice even from behind is fair, but not with the boards right there.
    expect(wrongWith(w, 3, 1, 0)).toBeUndefined();
    s.x = RINK.width - RINK.boards - 24;
    expect(wrongWith(w, 3, 1, 0)).toBe('boarding');
    expect(wrongWith(w, 3, -1, 0)).toBeUndefined();
    // Nor is it a foul on somebody who has only just let go of it.
    w.puck.owner = -1;
    Object.assign(s, { x: 240, since: 0.3 });
    expect(wrongWith(w, 3, 0, 1)).toBeUndefined();
  });

  it('warns first, then waits for the puck, and sends them to the box for ten seconds', () => {
    const m = live();
    const w = m.world;
    shoveUntil(m, () => m.warned[0]);
    expect(m.warned).toEqual([true, false]);
    expect(m.foul).toBeNull();
    shoveUntil(m, () => m.foul !== null);
    expect(m.foul).toMatchObject({ kind: 'interference', by: 0, on: 3 });
    expect(w.phase).toBe('play');
    // The other team having it changes nothing.
    w.puck.owner = 4;
    for (let i = 0; i < 1 / STEP; i++) step(m);
    expect(w.phase).toBe('play');
    w.puck.owner = 1;
    step(m);
    expect(w.phase).toBe('whistle');
    const { clock } = m;
    while (w.phase === 'whistle') step(m);
    expect(w.phase).toBe('lineup');
    expect(m.clock).toBe(clock);
    expect(w.skaters.map((s) => s.out > 0)).toEqual([true, false, false, false, false, false]);
    expect(w.skaters[0]!.out).toBeCloseTo(PENALTY.time);
    expect(w.skaters[0]!.x).toBeGreaterThan(RINK.width);
    while (w.skaters[0]!.out > 0) step(m);
    expect(clock - m.clock).toBeCloseTo(PENALTY.time, 0);
    // That was the one for this period.
    shove(m);
    shoveUntil(m, () => m.foul !== null);
    expect(m.foul).toBeNull();
  });

  it('ends with a goal, before it starts or after', () => {
    const score = (m: Match): void => {
      m.world.skaters.forEach((s) => (s.y = 760));
      Object.assign(m.world.goalies[0], { x: 100 });
      Object.assign(m.world.puck, { owner: -1, x: 240, y: RINK.height - RINK.goalLine - 12, vx: 0, vy: 400, passTo: -1 });
      m.world.skaters.forEach((s) => (s.x = 60));
      for (let i = 0; i < 12 && m.world.phase === 'play'; i++) step(m);
      expect(m.world.phase).toBe('goal');
    };
    const early = live();
    early.warned[0] = true;
    shoveUntil(early, () => early.foul !== null);
    score(early);
    expect(early.foul).toBeNull();
    const late = live();
    late.world.skaters[0]!.out = 8;
    late.serving = 0;
    score(late);
    step(late);
    expect(late.world.skaters[0]!.out).toBe(0);
  });

  it('gives a penalty shot for tripping somebody who was in alone', () => {
    const m = live(5);
    const w = m.world;
    m.warned = [true, true];
    for (let tries = 0; tries < 60 && !m.foul; tries++) {
      Object.assign(w.skaters[3]!, { x: 240, y: 700, vx: 0, vy: 0, facing: Math.PI / 2, safe: 9, down: 0 });
      Object.assign(w.skaters[0]!, { x: 240, y: 683, vx: 0, vy: 0, facing: Math.PI / 2, prevB1: false });
      for (const i of [1, 2, 4, 5]) Object.assign(w.skaters[i]!, { x: 60 + i * 20, y: 200 });
      w.puck.owner = 3;
      step(m);
      step(m, { ...still(), b1: true });
    }
    expect(m.foul).toMatchObject({ kind: 'tripping', alone: true });
    w.puck.owner = 1;
    while (w.phase !== 'whistle') step(m);
    const { clock } = m;
    const quick = w.goalies.map((g) => g.quick);
    while (!m.duel) step(m);
    expect(m.duel).toMatchObject({ side: 1, shooter: 3 });
    while (m.duel) step(m);
    expect(w.phase).toBe('lineup');
    expect(m.clock).toBe(clock);
    expect(w.goalies.map((g) => g.quick)).toEqual(quick);
    expect(w.skaters.every((s) => s.out === 0)).toBe(true);
    expect(isAlone(w, 3)).toBe(false);
  });

  it('serves one called at the horn at the start of the next period', () => {
    const m = live();
    m.warned[0] = true;
    shoveUntil(m, () => m.foul !== null);
    m.clock = STEP / 2;
    step(m);
    expect(m.world.phase).toBe('break');
    while (m.world.phase === 'break') step(m);
    expect(m.world.skaters[0]!.out).toBeGreaterThan(9);
    expect(Math.abs(m.world.skaters[0]!.y - CENTER_Y)).toBeLessThan(60);
  });

  it('only ever blames what a person does themselves', () => {
    for (let seed = 1; seed < 9; seed++) {
      const m = createMatch([true, false], 'normal', seed * 31, 'normal', ['privateers', 'motors']);
      m.strict = true;
      for (let i = 0; i < 200 / STEP && m.world.phase !== 'over'; i++) {
        step(m);
        for (const e of m.world.events) if (e.type === 'penalty' || e.type === 'warning') expect(e.side).toBe(1);
      }
    }
  });
});
