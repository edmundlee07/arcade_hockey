import { describe, expect, it } from 'vitest';
import { DUEL, STEP } from '../src/data/tuning';
import type { Level } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { CENTER_X, goalLineY } from '../src/sim/rink';
import { duelWinner, startDuel } from '../src/sim/shootout';
import type { Duel } from '../src/sim/shootout';
import type { Input } from '../src/sim/types';
import { input } from './helpers';

const begin = (seed: number, people: [boolean, boolean] = [true, false], level: Level = 'easy'): Match =>
  startDuel(createMatch(people, level, seed * 7919, level, ['beavers', 'owls']));

/** Skates straight in and shoots at a corner. */
const attack = (m: Match): Input => {
  const s = m.world.skaters[m.duel!.shooter]!;
  const depth = s.y - goalLineY(1);
  return depth < 95 ? input(0.6, -1, false, depth > 85) : input(0, -1);
};
/** Follows the puck across, and dives at a shot. */
const defend = (m: Match): Input => {
  const { puck, goalies } = m.world;
  const off = CENTER_X + (puck.x - CENTER_X) * 0.3 - goalies[0].x;
  if (puck.owner >= 0) return input(Math.abs(off) > 3 ? Math.sign(off) : 0);
  const miss = puck.x + (puck.vx * (goalies[0].y - puck.y)) / puck.vy - goalies[0].x;
  return input(Math.abs(miss) > 3 ? Math.sign(miss) : 0, 0, false, Math.abs(miss) > 9);
};

/** Plays one out. Returns how many seconds it took. */
function playOut(m: Match, guard: (m: Match) => Input = defend): number {
  let steps = 0;
  while (m.world.phase !== 'over' && steps < 600 / STEP) {
    const own = m.duel!.side === 0;
    stepMatch(m, [own ? attack(m) : guard(m), input()]);
    steps++;
  }
  expect(m.world.phase).toBe('over');
  return steps * STEP;
}

const tally = (d: Duel): number[] => d.shots.map((list) => list.filter(Boolean).length);
const duel = (a: string, b: string): Duel => ({ shots: [[...a].map((c) => c === 'x'), [...b].map((c) => c === 'x')] }) as unknown as Duel;

describe('shootout', () => {
  it('stops as soon as one side cannot catch up', () => {
    expect(duelWinner(duel('xx', '--'))).toBe(0);
    expect(duelWinner(duel('xx', '-'))).toBe(-1);
    expect(duelWinner(duel('x--', '--'))).toBe(-1);
    expect(duelWinner(duel('---', '--x'))).toBe(1);
  });

  it('goes one more each until somebody is ahead', () => {
    expect(duelWinner(duel('x--', 'x--'))).toBe(-1);
    expect(duelWinner(duel('x--x', 'x--'))).toBe(-1);
    expect(duelWinner(duel('x--x', 'x--x'))).toBe(-1);
    expect(duelWinner(duel('x--x', 'x---'))).toBe(0);
  });

  it('takes turns, with a different skater each time', () => {
    const m = begin(3);
    const seen: number[] = [];
    while (m.world.phase !== 'over') {
      const d = m.duel!;
      if (m.world.phase === 'play' && seen.length < d.shots[0].length + d.shots[1].length + 1) seen.push(d.shooter);
      stepMatch(m, [d.side === 0 ? attack(m) : defend(m), input()]);
    }
    seen.forEach((who, i) => expect(who).toBe((i % 2) * 3 + (Math.floor(i / 2) % 3)));
  });

  it('always ends with a winner, in about a minute, and the score agrees with the shots', () => {
    let seconds = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const m = begin(seed);
      seconds += playOut(m);
      expect(tally(m.duel!)).toEqual([...m.world.score]);
      expect(m.world.score[0]).not.toBe(m.world.score[1]);
    }
    expect(seconds / 40).toBeGreaterThan(20);
    expect(seconds / 40).toBeLessThan(70);
  });

  it('gives a newcomer on easy a goal in most first tries', () => {
    let scored = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = begin(seed);
      playOut(m);
      if (m.world.score[0] > 0) scored++;
    }
    expect(scored / 60).toBeGreaterThan(0.7);
  });

  it('rewards steering the goalie', () => {
    const against = (guard: (m: Match) => Input) => {
      let [goals, shots] = [0, 0];
      for (let seed = 1; seed <= 60; seed++) {
        const m = begin(seed, [true, false], 'normal');
        playOut(m, guard);
        goals += m.world.score[1];
        shots += m.duel!.shots[1].length;
      }
      return goals / shots;
    };
    expect(against(defend)).toBeLessThan(against(() => input()) - 0.1);
  });

  it('runs out of time for anyone who only stands there', () => {
    const m = begin(5);
    for (let t = 0; t < DUEL.opening + DUEL.time + 0.5; t += STEP) stepMatch(m, [input(), input()]);
    expect(m.duel!.shots[0]).toEqual([false]);
    expect(m.duel!.how).toBe('late');
  });

  it('is over for anyone who skates backwards with the puck', () => {
    const m = begin(5);
    const run = (seconds: number, hands: Input) => {
      for (let t = 0; t < seconds; t += STEP) stepMatch(m, [hands, input()]);
    };
    run(DUEL.opening + 0.9, input(0, -1));
    expect(m.world.phase).toBe('play');
    // Slowing down, stopping and going from side to side are all fine.
    run(0.12, input(0, 1));
    run(0.5, input());
    run(0.3, input(1, 0));
    run(0.3, input(-1, 0));
    expect(m.duel!.shots[0]).toEqual([]);
    run(0.7, input(0, 1));
    expect(m.duel!.shots[0]).toEqual([false]);
    expect(m.duel!.how).toBe('back');
    expect(m.world.score[0]).toBe(0);
  });

  it('never catches anyone who keeps coming', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const m = begin(seed, [seed % 2 === 0, false], (['easy', 'normal', 'hard', 'fame'] as const)[seed % 4]);
      while (m.world.phase !== 'over') {
        stepMatch(m, [m.duel!.side === 0 ? attack(m) : defend(m), input()]);
        expect(m.duel!.how).not.toBe('back');
      }
    }
  });

  it('can be played by two computers, for the opening highlights', () => {
    const m = begin(9, [false, false], 'normal');
    playOut(m);
  });
});
