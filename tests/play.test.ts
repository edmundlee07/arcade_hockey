import { describe, expect, it } from 'vitest';
import { STYLES } from '../src/data/styles';
import { kitOf, numberOf, shirtOf, TEAM_IDS } from '../src/data/teams';
import type { TeamId } from '../src/data/teams';
import { PULL } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import type { GameEvent, Input, Side } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });
const game = (seed: number, teams: [TeamId, TeamId] = ['owls', 'motors'], people: [boolean, boolean] = [false, false]): Match =>
  createMatch(people, 'normal', seed, 'normal', teams);
const go = (m: Match, seconds: number, each: (e: GameEvent) => void = () => {}): void => {
  for (let i = 0; i < seconds * 60 && m.world.phase !== 'over'; i++) {
    stepMatch(m, [still(), still()]);
    m.world.events.forEach(each);
  }
};
/** Straight into play, with nobody lined up. */
const live = (m: Match): Match => {
  m.world.phase = 'play';
  return m;
};

/** What a team does over a few matches against everybody else. */
const habits = (id: TeamId) => {
  const seen = { passes: 0, shots: 0, far: 0, hits: 0 };
  for (let i = 0; i < 10; i++) {
    const foe = TEAM_IDS.filter((t) => t !== id)[i % 5]!;
    const m = game(i * 7919 + 3, [id, foe]);
    go(m, 600, (e) => {
      const { puck, chain, skaters } = m.world;
      if (e.type === 'hit' && e.side === 0 && e.by !== undefined) seen.hits++;
      if (skaters[chain[0]!]?.side !== 0) return;
      if (e.type === 'pass' && puck.passTo >= 0) seen.passes++;
      if (e.type === 'shot') {
        seen.shots++;
        if (puck.far > 120) seen.far++;
      }
    });
  }
  return seen;
};

describe('team styles', () => {
  const [boston, chicago, newYork, toronto] = (['privateers', 'hounds', 'pigeons', 'beavers'] as const).map(habits);

  it('shows on the ice', () => {
    expect(Object.keys(STYLES).sort()).toEqual([...TEAM_IDS].sort());
    expect(boston!.hits).toBeGreaterThan(toronto!.hits * 1.5);
    expect(toronto!.passes).toBeGreaterThan(newYork!.passes * 1.3);
    expect(newYork!.far / newYork!.shots).toBeGreaterThan((chicago!.far / chicago!.shots) * 1.4);
  });
});

describe('numbers', () => {
  it('gives everybody on a team their own, even whoever comes on for the goalie', () => {
    for (const id of TEAM_IDS) {
      const kit = kitOf(id);
      const all = [...[0, 1, 2, 3].map((slot) => numberOf(kit, slot)), shirtOf(kit, 6)];
      for (const n of all) expect(n).toMatch(/^\d\d$/);
      expect(new Set(all).size, `${kit.name} ${all}`).toBe(5);
    }
  });
});

describe('going for a goal late on', () => {
  const late = (seed: number, score: [number, number], people: [boolean, boolean] = [false, false]): Match => {
    const m = live(game(seed, ['owls', 'motors'], people));
    m.period = 3;
    m.clock = PULL.from - 0.5;
    m.world.score = score;
    // Side 1 has it, well up the ice.
    Object.assign(m.world.skaters[3]!, { x: 240, y: 560 });
    m.world.puck.owner = 3;
    return m;
  };

  it('takes the goalie off for another skater', () => {
    const m = late(4, [2, 1]);
    go(m, 0.1);
    expect(m.empty).toBe(1);
    expect(m.world.goalies[1].gone).toBe(true);
    let most = 0;
    for (let i = 0; i < 180 && m.world.phase === 'play'; i++) {
      go(m, 1 / 60);
      most = Math.max(most, m.world.skaters.length);
    }
    expect(most).toBe(7);
    expect(m.inputs.length).toBe(m.world.skaters.length);
  });

  it('puts everybody back for the next face-off', () => {
    const m = late(4, [2, 1]);
    go(m, 3);
    m.world.phase = 'goal';
    m.world.phaseTime = 0.02;
    m.clock = 5;
    go(m, 0.2);
    expect(m.world.phase).toBe('lineup');
    expect(m.empty).toBe(-1);
    expect(m.world.skaters.length).toBe(6);
    expect(m.world.goalies[1].gone).toBe(false);
  });

  it('never does it in a tie, too far behind, or for a person', () => {
    for (const [score, people] of [[[1, 1], [false, false]], [[4, 1], [false, false]], [[2, 1], [true, true]]] as const) {
      const m = late(4, [...score], [...people]);
      go(m, 1);
      expect(m.empty).toBe(-1);
    }
  });
});

describe('people, not machines', () => {
  it('fumbles and misplaces passes, but never for your own team', () => {
    const m = game(1, ['owls', 'motors'], [true, false]);
    for (const s of m.world.skaters) {
      expect(s.fumble > 0).toBe(s.side === 1);
      expect(s.wild > 0).toBe(s.side === 1);
    }
  });

  it('remembers a hit, and gets even', () => {
    let [mad, even] = [0, 0];
    for (let seed = 1; seed <= 6; seed++) {
      const m = game(seed, ['privateers', 'motors']);
      go(m, 600, (e) => {
        if (e.type !== 'hit' || e.by === undefined) return;
        if (e.payback) even++;
        if (m.world.skaters.some((s) => s.mad > 0)) mad++;
      });
    }
    expect(mad).toBeGreaterThan(0);
    expect(even).toBeGreaterThan(0);
  });

  it('goes round the net for a puck that has died behind it', () => {
    for (const [side, x] of [[0, 206], [0, 240], [1, 206], [1, 270]] as const) {
      const m = live(game(3));
      const top = side as Side;
      const at = (y: number) => (top === 1 ? y : 940 - y);
      m.world.skaters.forEach((s, i) => Object.assign(s, { x: 215 + i * 9, y: at(102 + (i % 2) * 30) }));
      Object.assign(m.world.puck, { x, y: at(22), vx: 0, vy: 0, z: 0, owner: -1 });
      let got = false;
      go(m, 5, (e) => (got ||= e.type === 'pickup'));
      expect(got, `side ${side}, ${x}`).toBe(true);
    }
  });
});
