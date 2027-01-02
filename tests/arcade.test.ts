import { describe, expect, it } from 'vitest';
import { PLACE_IDS } from '../src/data/places';
import { bulk, FLOOD, GOLDEN, MATCH, QUIRKS, RINK, SHOT, SKATER, STEP } from '../src/data/tuning';
import { ALL_WEARS, kitsFor, TEAM_IDS, WEARS, wearsFor } from '../src/data/teams';
import { closet, SECRET, win } from '../src/prizes';
import type { Prizes } from '../src/prizes';
import { createFlood, stepFlood, swept } from '../src/sim/flood';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { settle } from '../src/sim/quirks';
import { CENTER_X, CENTER_Y, goalLineY } from '../src/sim/rink';
import { startDuel } from '../src/sim/shootout';
import type { GameEvent, Input } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false });
const steps = (m: Match, n: number, input = still()): GameEvent[] => {
  const seen: GameEvent[] = [];
  for (let i = 0; i < n; i++) {
    stepMatch(m, [input, still()]);
    seen.push(...m.world.events);
  }
  return seen;
};
/** A match under way, with nobody near the puck. */
const playing = (seed = 3): Match => {
  const m = createMatch([false, false], 'normal', seed, 'normal', ['owls', 'motors']);
  m.world.phase = 'play';
  m.world.puck.z = 0;
  return m;
};
const inBreak = (m: Match): boolean => m.world.phase === 'break';
/** Somebody scores into the top net, or the bottom one. */
const scoreBy = (m: Match, who: number): GameEvent[] => {
  const w = m.world;
  const side = w.skaters[who]!.side;
  const line = goalLineY(side === 0 ? 1 : 0);
  w.phase = 'play';
  for (const s of w.skaters) Object.assign(s, { x: 60, y: CENTER_Y });
  for (const g of w.goalies) g.x = 100;
  w.last = [side === 0 ? who : 0, side === 1 ? who : 3];
  w.chain = [who];
  Object.assign(w.puck, { owner: -1, heldBy: -1, passTo: -1, x: CENTER_X, y: line + (side === 0 ? 12 : -12), z: 0, vx: 0, vy: side === 0 ? -400 : 400 });
  return steps(m, 6);
};

describe('on fire', () => {
  it('takes two goals running by the same player, and lasts until the other team scores', () => {
    const m = playing();
    const w = m.world;
    expect(scoreBy(m, 1).some((e) => e.type === 'hot')).toBe(false);
    scoreBy(m, 0);
    expect(w.hot).toBe(-1);
    expect(scoreBy(m, 0).filter((e) => e.type === 'hot')).toHaveLength(1);
    expect(w.hot).toBe(0);
    expect(w.goal.lit).toBe(true);
    // A teammate scoring doesn't put it out, and it isn't announced again.
    scoreBy(m, 1);
    expect(w.hot).toBe(0);
    expect(scoreBy(m, 0).some((e) => e.type === 'hot')).toBe(false);
    scoreBy(m, 4);
    expect(w.hot).toBe(-1);
    // The other team has a run of its own to start.
    scoreBy(m, 4);
    expect(w.hot).toBe(4);
  });

  it('makes them faster, and their shots harder', () => {
    const race = (hot: number) => {
      const m = createMatch([true, false], 'normal', 5);
      const w = m.world;
      w.phase = 'play';
      w.hot = hot;
      m.control[0] = 0;
      w.skaters.forEach((s, i) => Object.assign(s, i ? { x: 60, y: 60 + i * 20 } : { x: 380, y: 800 }));
      w.puck.owner = 0;
      let top = 0;
      for (let i = 0; i < 60; i++) {
        stepMatch(m, [{ ...still(), y: -1 }, still()]);
        top = Math.max(top, Math.hypot(w.skaters[0]!.vx, w.skaters[0]!.vy));
      }
      for (let i = 0; i < 3; i++) stepMatch(m, [{ ...still(), b2: i < 2 }, still()]);
      return [top, Math.hypot(w.puck.vx, w.puck.vy)] as const;
    };
    const [usual, hot] = [race(-1), race(0)];
    expect(hot[0] / usual[0]).toBeGreaterThan(1.05);
    expect(hot[1] / usual[1]).toBeGreaterThan(1.05);
    expect(hot[1]).toBeLessThan(SHOT.slapSpeed);
  });

  it('is left out of a shootout', () => {
    const m = startDuel(createMatch([true, false], 'easy', 1));
    settle(m.world, 'arena');
    expect(m.world.arcade).toBe(false);
    expect(m.world.quirk).toBeNull();
  });
});

describe('the golden puck', () => {
  const late = () => {
    const m = playing();
    m.period = MATCH.periods;
    m.clock = GOLDEN.from + STEP / 2;
    return m;
  };

  it('turns up once, late in the last period, and counts double', () => {
    const m = late();
    const w = m.world;
    expect(steps(m, 2).filter((e) => e.type === 'golden')).toHaveLength(1);
    expect(w.golden).toBe(true);
    scoreBy(m, 0);
    expect(w.score).toEqual([2, 0]);
    expect(w.goal.worth).toBe(2);
    expect(w.tally[0]).toBe(1);
    expect(w.golden).toBe(false);
    scoreBy(m, 3);
    expect(w.score).toEqual([2, 1]);
    expect(steps(m, 200).some((e) => e.type === 'golden')).toBe(false);
  });

  it('never turns up early, and is gone by overtime', () => {
    const early = playing();
    early.clock = 1;
    expect(steps(early, 30).some((e) => e.type === 'golden')).toBe(false);
    const m = late();
    steps(m, 2);
    m.clock = STEP / 2;
    Object.assign(m.world.puck, { owner: -1, x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0 });
    steps(m, 1);
    expect(m.world.phase).toBe('break');
    expect(m.world.golden).toBe(false);
  });
});

describe('what goes on at each place', () => {
  const at = (place: (typeof PLACE_IDS)[number], seed = 3) => {
    const m = playing(seed);
    settle(m.world, place);
    return m;
  };
  /** Sends one player into another, right next to the boards. */
  const bigHit = (m: Match, x = 60) => {
    const w = m.world;
    w.skaters.forEach((s, i) => Object.assign(s, { x: 300, y: 300 + i * 60, vx: 0, vy: 0, down: 0, guard: 0 }));
    Object.assign(w.skaters[0]!, { x: x + SKATER.radius * 2 + 2, y: 470, vx: -330, burst: 0.3, facing: Math.PI, might: 1.3 });
    Object.assign(w.skaters[3]!, { x, y: 470, vx: 0, vy: 0 });
    return steps(m, 40);
  };

  it('the pond cracks under big hits, the puck hops over them, and they are gone next period', () => {
    const m = at('pond');
    const w = m.world;
    expect(bigHit(m).some((e) => e.type === 'crack')).toBe(true);
    expect(w.cracks).toHaveLength(1);
    const [c] = w.cracks;
    for (const s of w.skaters) Object.assign(s, { x: 400, y: 800, down: 9 });
    Object.assign(w.puck, { owner: -1, heldBy: -1, x: c!.x + 60, y: c!.y, z: 0, vx: -300, vy: 0 });
    w.over = -1;
    expect(steps(m, 20).filter((e) => e.type === 'crack')).toHaveLength(1);
    expect(Math.abs(w.puck.vy)).toBeGreaterThan(1);
    w.phase = 'break';
    w.phaseTime = STEP / 2;
    steps(m, 1);
    expect(w.cracks).toHaveLength(0);
  });

  it('the dog steals the puck, keeps it from the nets, and can be caught', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const m = at('backyard', seed);
      const w = m.world;
      w.dog.wait = 0;
      m.fightsLeft = 0;
      let [had, freed] = [0, false];
      for (let i = 0; i < 60 * 14 && !freed && w.phase === 'play'; i++) {
        steps(m, 1);
        if (w.dog.way === 'carry') {
          had++;
          expect(w.puck.owner).toBe(-1);
          expect(w.puck.y).toBeGreaterThan(130);
          expect(w.puck.y).toBeLessThan(RINK.height - 130);
        } else if (had) freed = true;
      }
      expect(had * STEP).toBeLessThan(QUIRKS.dog.keeps + 0.1);
      if (had) expect(freed || w.phase !== 'play').toBe(true);
    }
  });

  it('squalls slow the puck and blow it off line', () => {
    const slide = (thick: number) => {
      const m = at('classic');
      const w = m.world;
      for (const s of w.skaters) Object.assign(s, { x: 60, y: 60, down: 9 });
      Object.assign(w.squall, { wait: 99, left: thick ? 5 : 0, way: 1 });
      Object.assign(w.puck, { owner: -1, x: 200, y: 700, vx: 0, vy: -300, z: 0 });
      steps(m, 60);
      return w.puck;
    };
    const [calm, blown] = [slide(0), slide(1)];
    expect(Math.abs(blown.vy)).toBeLessThan(Math.abs(calm.vy) * 0.75);
    expect(blown.x).toBeGreaterThan(calm.x + 8);
  });

  it('an octopus lands, stops a puck, and is cleared off before a face-off', () => {
    const m = at('arena');
    const w = m.world;
    w.thrown = STEP / 2;
    for (const s of w.skaters) Object.assign(s, { x: 60, y: 60, down: 9 });
    expect(steps(m, 60 * 2).filter((e) => e.type === 'splat')).toHaveLength(1);
    const o = w.octopi.find((o) => o.on)!;
    expect(o.z).toBe(0);
    Object.assign(w.puck, { owner: -1, heldBy: -1, x: o.x, y: o.y + 50, vx: 0, vy: -250, z: 0 });
    steps(m, 30);
    expect(w.puck.y).toBeGreaterThan(o.y + QUIRKS.octopus.radius * bulk);
    Object.assign(w, { phase: 'goal', phaseTime: STEP / 2 });
    steps(m, 1);
    expect(w.phase).toBe('lineup');
    expect(w.octopi.some((o) => o.on)).toBe(false);
  });

  it('a huge hit by the boards breaks one pane, but only where there is glass', () => {
    const m = at('arena');
    expect(bigHit(m, 34).filter((e) => e.type === 'glass')).toHaveLength(1);
    expect(m.world.panes[0]!.x).toBeCloseTo(RINK.boards, 0);
    expect(bigHit(at('arena'), 240).some((e) => e.type === 'glass')).toBe(false);
    expect(bigHit(at('pond'), 34).some((e) => e.type === 'glass')).toBe(false);
  });

  it('always goes the same way for the same match, wherever it is picked up from', () => {
    for (const place of PLACE_IDS) {
      const m = at(place, 11);
      steps(m, 60 * 40);
      const copy = structuredClone(m);
      steps(m, 60 * 40);
      steps(copy, 60 * 40);
      expect(copy).toEqual(m);
    }
  });
});

describe('cleaning the ice', () => {
  /** Heads for the next patch. */
  const drive = (f: ReturnType<typeof createFlood>): Input => {
    const next = f.patches.find((p) => !p.done);
    if (!next) return still();
    const d = Math.hypot(next.x - f.x, next.y - f.y);
    return { ...still(), x: (next.x - f.x) / d, y: (next.y - f.y) / d };
  };

  it('can be done in time, from either way round, without leaving the rink', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const { world } = createMatch([true, false], 'easy', seed);
      const f = createFlood(world);
      while (!f.done) {
        stepFlood(world, f, drive(f));
        expect(f.x > RINK.boards && f.x < RINK.width - RINK.boards && f.y > RINK.boards && f.y < RINK.height - RINK.boards).toBe(true);
      }
      expect(swept(f), `seed ${seed}`).toBe(1);
      expect(f.time).toBeGreaterThan(1);
    }
  });

  const toBreak = () => {
    const m = createMatch([true, false], 'easy', 4);
    m.chores = true;
    m.world.phase = 'break';
    m.world.phaseTime = STEP / 2;
    steps(m, 1);
    return m;
  };

  it('gives fresh legs for one period', () => {
    const m = toBreak();
    const usual = m.world.skaters.map((s) => s.speed);
    while (inBreak(m)) stepMatch(m, [drive(m.flood!), still()]);
    expect(m.period).toBe(2);
    expect(m.fresh).toBeCloseTo(FLOOD.boost);
    m.world.skaters.forEach((s, i) => expect(s.speed / usual[i]!).toBeCloseTo(i < 3 ? 1 + FLOOD.boost : 1));
    Object.assign(m.world, { phase: 'break', phaseTime: STEP / 2 });
    steps(m, 1);
    m.flood!.skip = true;
    m.flood!.patches.forEach((p) => (p.done = false));
    while (inBreak(m)) steps(m, 1);
    m.world.skaters.forEach((s, i) => expect(s.speed / usual[i]!).toBeCloseTo(1, 1));
  });

  it('can be skipped, but not by whoever was still mashing at the horn', () => {
    const m = toBreak();
    steps(m, 20, { ...still(), b1: true });
    expect(m.flood!.done).toBe(false);
    steps(m, 30);
    let waited = 0;
    for (; inBreak(m); waited++) steps(m, 1, { ...still(), b1: true });
    expect(waited * STEP).toBeLessThan(0.5);
  });

  it('never holds up a match between computer players, or overtime', () => {
    const demo = createMatch([false, false], 'normal', 2);
    Object.assign(demo.world, { phase: 'break', phaseTime: STEP / 2 });
    steps(demo, 1);
    expect(demo.world.phase).toBe('lineup');
    const m = createMatch([true, false], 'easy', 4);
    m.chores = true;
    m.period = MATCH.periods;
    Object.assign(m.world, { phase: 'break', phaseTime: STEP / 2 });
    steps(m, 1);
    expect(m.period).toBe(MATCH.periods + 1);
    expect(m.world.phase).toBe('lineup');
  });
});

describe('prizes', () => {
  const none = { retro: [], secret: [], tries: {} };
  const [lucky, unlucky] = [0, 0.99];

  it('gives a team its old jersey for winning the cup, once', () => {
    const first = win(none, 'owls', unlucky);
    expect(first.fresh).toEqual([{ kind: 'retro', team: 'owls' }]);
    expect(first.prizes).toMatchObject({ retro: ['owls'], secret: [] });
    expect(win(first.prizes, 'owls', unlucky).fresh).toEqual([]);
    expect(win(first.prizes, 'hounds', unlucky).prizes.retro).toEqual(['hounds', 'owls']);
  });

  it('turns up the secret jersey by luck, once, for the team that won', () => {
    const { prizes, fresh } = win(none, 'motors', lucky);
    expect(fresh).toEqual([{ kind: 'retro', team: 'motors' }, { kind: 'secret', team: 'motors' }]);
    expect(closet(prizes, 'motors')).toEqual(ALL_WEARS);
    expect(closet(prizes, 'owls')).toEqual(WEARS);
    expect(win(prizes, 'motors', lucky).fresh).toEqual([]);
  });

  it('never keeps the secret jersey back for more than a few cups', () => {
    let had: Prizes = none;
    for (let n = 1; n <= SECRET.sure; n++) {
      const won = win(had, 'pigeons', unlucky);
      expect(won.fresh.some((f) => f.kind === 'secret')).toBe(n === SECRET.sure);
      had = won.prizes;
      // Cups won with somebody else don't count.
      had = win(had, 'beavers', unlucky).prizes;
    }
  });

  it('makes every jersey that is won its own, and always finds the visitors something to wear against it', () => {
    const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
    for (const id of TEAM_IDS) {
      for (const other of TEAM_IDS.filter((t) => t !== id)) {
        for (const mine of ['retro', 'secret'] as const) {
          const free = wearsFor([id, other], mine);
          expect(free.length, `${id} ${mine} ${other}`).toBeGreaterThan(0);
          // The visitors never turn up in something they haven't won.
          expect(WEARS).toEqual(expect.arrayContaining(free));
        }
      }
      const looks = ALL_WEARS.map((w) => kitsFor([id, id === 'owls' ? 'motors' : 'owls'], [w, 'home'])[0].jersey);
      for (const won of [3, 4]) for (const j of looks.slice(0, won)) expect(Math.hypot(...[1, 3, 5].map((i) => part(j, i) - part(looks[won]!, i))), id).toBeGreaterThan(60);
    }
  });
});
