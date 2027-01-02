import { HORNS, lengthOf } from '../src/audio/horns';
import { make, rateOf, SAMPLE_NAMES } from '../src/audio/samples';
import { GOALS, notesOf, LOSE, REST, RIFFS, THEME, WIN } from '../src/audio/music';
import { addSwap, canUse, changeKey, FIXED, isPassing, keyAt, keyLabel, MUTE, PLAYER_KEYS, resetKeys, squareOf } from '../src/input/keyboard';
import { Touch } from '../src/input/touch';
import { kitOf, kitsFor, numberOf, plate, TEAM_IDS, TEAMS, WEARS, contrast, wearsFor } from '../src/data/teams';
import { lookOf } from '../src/render/outfit';
import { HEAD, headOf, helmetMesh } from '../src/render/head';
import { maskPaint } from '../src/render/mask';
import { textWidth } from '../src/render/text';
import { STYLES } from '../src/data/styles';
import { layoutFor } from '../src/render/layout';
import { describe, expect, it } from 'vitest';
import { bodyOf } from '../src/render/figure';
import { PER, SHIRT } from '../src/render/weave';
import { withoutHidden } from '../src/render/hidden';
import { BLADE, Brawl, drawBench, drawChampion, drawDog, drawFighter, drawFolk, drawGoalie, drawSkater, drawStaff, Gait, Glory, joint, LIE, M, Mold, Pose, Save, SHAFT, SHIN, SKATER, stickAt, THIGH } from '../src/render/body';
import { SHORTS, SLEEVE } from '../src/render/player';
import type { P3 } from '../src/render/body';
import { DUEL, GOAL_PAUSE, HAT_PAUSE, LEVEL_NAMES, LEVELS, MATCH, NET, PUCK, RINK, STEP } from '../src/data/tuning';
import { CENTER_X, CENTER_Y, crossesGoal, goalLineY } from '../src/sim/rink';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { Replay, WIPE } from '../src/replay';
import { createWorld, step, touch } from '../src/sim/world';
import { NO_INPUT } from '../src/sim/types';
import type { World } from '../src/sim/types';
import { dekeRate, input, run, scoringRate, withPuck } from './helpers';

const speedOf = (b: { vx: number; vy: number }) => Math.hypot(b.vx, b.vy);

describe('skating', () => {
  it('gets close to top speed within a second, then glides to a stop', () => {
    const w = createWorld([0]);
    const s = w.skaters[0]!;
    s.x = 60;
    run(w, 1, () => input(0, 1));
    const top = speedOf(s);
    expect(top).toBeGreaterThan(130);
    run(w, 0.3, () => input());
    expect(speedOf(s)).toBeGreaterThan(top * 0.4);
    run(w, 3, () => input());
    expect(speedOf(s)).toBeLessThan(3);
  });

  it('is no faster on diagonals', () => {
    const speed = (x: number, y: number) => {
      const w = createWorld([0]);
      w.skaters[0]!.x = 80;
      run(w, 0.8, () => input(x, y));
      return speedOf(w.skaters[0]!);
    };
    expect(speed(1, 1)).toBeCloseTo(speed(0, 1), 3);
  });

  it('bursts when button 2 is pressed without the puck', () => {
    const w = createWorld([0]);
    const s = w.skaters[0]!;
    s.x = 60;
    run(w, 0.5, () => input(0, 1));
    const before = speedOf(s);
    run(w, 0.25, () => input(0, 1, false, true));
    expect(speedOf(s)).toBeGreaterThan(before * 1.25);
  });
});

describe('the puck', () => {
  it('is picked up by skating over it', () => {
    const w = createWorld([0]);
    const seen = run(w, 1, () => input(0, -1));
    expect(seen.has('pickup')).toBe(true);
    expect(w.puck.owner).toBe(0);
  });

  it('can be passed off the boards and collected again', () => {
    const w = withPuck(RINK.width - 60, CENTER_Y);
    w.skaters[0]!.facing = 0;
    step(w, [input()]);
    step(w, [input(0, 0, true)]);
    expect(w.puck.owner).toBe(-1);
    const seen = run(w, 1.5, () => input());
    expect(seen.has('board')).toBe(true);
    expect(w.puck.owner).toBe(0);
  });

  it('counts a goal, celebrates, then drops the puck again', () => {
    const w = createWorld([0]);
    w.skaters[0]!.x = 40;
    w.goalies[1].x = CENTER_X - 200;
    Object.assign(w.puck, { x: CENTER_X, y: goalLineY(1) + 40, vx: 0, vy: -500, z: 0 });
    // Move the goalie right out of the way for this one.
    w.goalies[1].y = -500;
    run(w, 0.3, () => input());
    expect(w.score).toEqual([1, 0]);
    expect(w.phase).toBe('goal');
    run(w, GOAL_PAUSE, () => input());
    expect(w.phase).toBe('play');
    expect(w.score).toEqual([1, 0]);
  });

  it('only counts goals from the front', () => {
    const line = goalLineY(1);
    expect(crossesGoal(CENTER_X, line + 5, CENTER_X, line - 5, 1)).toBe(true);
    expect(crossesGoal(CENTER_X, line - 5, CENTER_X, line + 5, 1)).toBe(false);
    expect(crossesGoal(CENTER_X + NET.halfWidth + 5, line + 5, CENTER_X + NET.halfWidth + 5, line - 5, 1)).toBe(false);
  });

  it('cannot be pushed through the back of the net', () => {
    const line = goalLineY(1);
    const w = withPuck(CENTER_X, line - NET.depth - 25);
    run(w, 2, () => input(0, 1));
    expect(w.score).toEqual([0, 0]);
  });
});

describe('ten minutes of random button mashing', () => {
  it('never loses the puck or a player', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = createWorld([0, 1], seed);
      let n = seed * 1000;
      const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
      let held = [input(), input()];
      for (let i = 0; i < 100 / STEP; i++) {
        if (i % 11 === 0) {
          held = held.map(() =>
            input(Math.round(rnd() * 2 - 1), Math.round(rnd() * 2 - 1), rnd() < 0.2, rnd() < 0.4));
        }
        step(w, held);
        for (const b of [w.puck, ...w.skaters]) {
          if (!(b.x > 0 && b.x < RINK.width && b.y > 0 && b.y < RINK.height)) {
            throw new Error(`lost at step ${i}, seed ${seed}: ${b.x}, ${b.y}`);
          }
        }
      }
    }
  });

  it('plays out the same way every time from the same start', () => {
    const play = () => {
      const w = createWorld([0], 42);
      let i = 0;
      run(w, 20, () => input(Math.sign(Math.sin(i / 40)), Math.sign(Math.cos(i++ / 90)), false, i % 70 < 25));
      return JSON.stringify(w);
    };
    expect(play()).toBe(play());
  });
});

describe('the goalie is fair', () => {
  const from = (distance: number, aim: number, power: number) =>
    scoringRate(CENTER_X, goalLineY(1) + distance, aim, power, 60);

  it('stops most unaimed shots and most shots from far out', () => {
    expect(from(110, 0, 0)).toBeLessThan(0.3);
    expect(from(170, 1, 1)).toBeLessThan(0.2);
    expect(from(240, 0, 1)).toBeLessThan(0.25);
  });

  it('can be beaten in the corners from close in', () => {
    expect(from(60, 1, 0)).toBeGreaterThan(0.3);
  });

  it('is beaten by skating across the net', () => {
    expect(dekeRate(45, CENTER_X - 80, 1, 60)).toBeGreaterThan(0.6);
  });
});

describe('a match', () => {
  const none = input();
  const until = (m: Match, done: () => boolean, p1 = () => none, p2 = () => none) => {
    for (let i = 0; i < 60 * 1200; i++) {
      if (done()) return;
      stepMatch(m, [p1(), p2()]);
    }
    throw new Error('took too long');
  };

  it('runs three periods and always ends with a winner', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const m = createMatch([false, false], 'normal', seed * 97);
      until(m, () => m.world.phase === 'over');
      expect(m.period).toBeGreaterThanOrEqual(MATCH.periods);
      expect(m.world.score[0]).not.toBe(m.world.score[1]);
      if (m.period > MATCH.periods) expect(Math.abs(m.world.score[0] - m.world.score[1])).toBe(1);
    }
  }, 20000);

  it('gives the face-off to whoever presses first after the drop', () => {
    for (const first of [0, 1] as const) {
      const m = createMatch([true, true], 'normal', 3);
      until(m, () => m.world.phase === 'drop');
      const press = input(0, 0, true);
      stepMatch(m, first === 0 ? [press, none] : [none, press]);
      expect(m.world.phase).toBe('play');
      expect(m.world.skaters[m.world.puck.passTo]!.side).toBe(first);
    }
  });

  it('puts you in control of the puck carrier, and of a teammate only once they have the pass', () => {
    const m = createMatch([true, true], 'normal', 5);
    until(m, () => m.world.phase === 'drop');
    stepMatch(m, [input(-1, 0, true), none]);
    until(m, () => m.world.puck.owner >= 0);
    stepMatch(m, [none, none]);
    const carrier = m.control[0];
    expect(m.world.puck.owner).toBe(carrier);
    stepMatch(m, [input(1, 0, true), none]);
    stepMatch(m, [input(1, 0), none]);
    expect(m.world.puck.owner).toBe(-1);
    const to = m.world.puck.passTo;
    expect(m.control[0]).toBe(carrier);
    // Tapping pass again doesn't jump ahead of the puck either.
    for (let i = 0; m.world.puck.owner < 0; i++) {
      expect(m.control[0]).toBe(carrier);
      stepMatch(m, [input(1, 0, i % 4 === 0), none]);
      expect(i).toBeLessThan(120);
    }
    expect(m.world.puck.owner).toBe(to);
    stepMatch(m, [none, none]);
    expect(m.control[0]).toBe(to);
  });

  it('lets you call for a one-timer while still steering the passer', () => {
    /** Presses shoot while the pass is coming, holds it from before the pass, or leaves it alone. */
    const play = (shoot: 'press' | 'held' | 'never') => {
      const m = createMatch([true, false], 'easy', 9);
      const w = m.world;
      w.phase = 'play';
      const y = goalLineY(1);
      [[CENTER_X - 60, y + 70], [CENTER_X + 60, y + 65], [60, 800], [60, 700], [100, 760], [380, 760]].forEach(([x, at], i) => Object.assign(w.skaters[i]!, { x, y: at, vx: 0, vy: 0, facing: 0 }));
      Object.assign(w.puck, { x: CENTER_X - 50, y: y + 70, z: 0, owner: 0, passTo: -1 });
      stepMatch(m, [input(0, 0, false, shoot === 'held'), none]);
      stepMatch(m, [input(1, 0, true, shoot === 'held'), none]);
      stepMatch(m, [input(1, 0, false, shoot === 'held'), none]);
      expect(w.puck.passTo).toBe(1);
      let bursts = 0;
      for (let i = 0; i < 40; i++) {
        stepMatch(m, [input(0, 0, false, shoot === 'held' || (shoot === 'press' && i > 3)), none]);
        bursts += w.events.filter((e) => e.type === 'burst').length;
      }
      return [m.oneTimers[0], bursts];
    };
    expect(play('press')).toEqual([1, 0]);
    expect(play('held')).toEqual([0, 0]);
    expect(play('never')).toEqual([0, 0]);
  });

  it('only switches players when asked, and never to one in the penalty box', () => {
    const m = createMatch([true, false], 'easy', 3);
    const w = m.world;
    const none = input();
    w.phase = 'play';
    /** You at one end, a teammate right by a puck the other team has. */
    const setUp = () => {
      m.control[0] = 0;
      [[100, 800], [240, 300], [300, 700], [240, 240], [100, 200], [380, 200]].forEach(([x, y], i) => Object.assign(w.skaters[i]!, { x, y, vx: 0, vy: 0, down: 0 }));
      Object.assign(w.puck, { x: 240, y: 226, vx: 0, vy: 0, owner: 3, passTo: -1 });
      w.skaters[3]!.safe = 99;
    };
    for (let i = 0; i < 60; i++) {
      setUp();
      m.control[0] = 0;
      stepMatch(m, [none, none]);
      expect(m.control[0]).toBe(0);
    }
    setUp();
    stepMatch(m, [input(0, 0, false, false, true), none]);
    expect(m.control[0]).toBe(1);
    // Holding the button doesn't keep switching.
    stepMatch(m, [input(0, 0, false, false, true), none]);
    expect(m.control[0]).toBe(1);
    // With the nearest one sitting out, it goes to the next.
    setUp();
    stepMatch(m, [none, none]);
    w.skaters[1]!.out = 5;
    stepMatch(m, [input(0, 0, false, false, true), none]);
    expect(m.control[0]).toBe(2);
  });

  it('pokes with one button and switches with another, however close the puck is', () => {
    for (const [near, which] of [[true, 'poke'], [false, 'poke'], [true, 'swap'], [false, 'swap']] as const) {
      const m = createMatch([true, false], 'easy', 3);
      const w = m.world;
      w.phase = 'play';
      m.control[0] = 0;
      [[240, near ? 250 : 600], [330, 260], [300, 700], [240, 240], [100, 200], [380, 200]].forEach(([x, y], i) => Object.assign(w.skaters[i]!, { x, y, vx: 0, vy: 0, down: 0 }));
      Object.assign(w.puck, { x: 240, y: 226, vx: 0, vy: 0, owner: 3, passTo: -1 });
      w.skaters[3]!.safe = 99;
      stepMatch(m, [input(0, 0, which === 'poke', false, which === 'swap'), input()]);
      expect(m.control[0], `${which} ${near}`).toBe(which === 'swap' ? 1 : 0);
      expect(w.skaters[0]!.poke > 0).toBe(which === 'poke');
    }
  });

  it('does nothing with the swap button while you have the puck', () => {
    const m = createMatch([true, false], 'easy', 3);
    const w = m.world;
    w.phase = 'play';
    Object.assign(w.skaters[1]!, { x: 240, y: 600 });
    Object.assign(w.puck, { owner: 1, z: 0 });
    stepMatch(m, [input(), input()]);
    for (let i = 0; i < 6; i++) stepMatch(m, [input(0, 0, false, false, i % 2 === 0), input()]);
    expect([m.control[0], w.puck.owner]).toEqual([1, 1]);
  });

  it('shoots a one-timer when shoot is pressed while a pass is coming', () => {
    const w = createWorld([0, 0, 1], 9);
    const [a, b, foe] = w.skaters as [typeof w.skaters[0], typeof w.skaters[0], typeof w.skaters[0]];
    Object.assign(a, { x: CENTER_X - 60, y: goalLineY(1) + 70, facing: 0 });
    Object.assign(b, { x: CENTER_X + 50, y: goalLineY(1) + 60, facing: Math.PI });
    Object.assign(foe, { x: 40, y: 650 });
    Object.assign(w.puck, { owner: 0, z: 0 });
    step(w, [none, none, none]);
    step(w, [input(1, 0, true), none, none]);
    expect(w.puck.passTo).toBe(1);
    let shot = false;
    for (let i = 0; i < 60 && !shot; i++) {
      step(w, [none, input(0, 0, false, i > 3), none]);
      shot = w.events.some((e) => e.type === 'shot' && e.power === 1);
    }
    expect(shot).toBe(true);
  });

  it('keeps everyone on the ice while two people mash buttons', () => {
    const m = createMatch([true, true], 'normal', 11);
    let n = 5;
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const mash = () => input(Math.round(rnd() * 2 - 1), Math.round(rnd() * 2 - 1), rnd() < 0.2, rnd() < 0.3);
    until(m, () => {
      for (const b of [m.world.puck, ...m.world.skaters.filter((s) => s.out <= 0)]) {
        if (!(b.x > 0 && b.x < RINK.width && b.y > 0 && b.y < RINK.height)) throw new Error('lost');
      }
      return m.world.phase === 'over';
    }, mash, mash);
  });

  it('flattens the puck carrier with a check, and the puck comes loose', () => {
    const w = createWorld([0, 1], 4);
    const [a, b] = w.skaters as [typeof w.skaters[0], typeof w.skaters[0]];
    Object.assign(a, { x: 180, y: 420, vx: 0, vy: -140, facing: -Math.PI / 2 });
    Object.assign(b, { x: 180, y: 380, facing: -Math.PI / 2 });
    Object.assign(w.puck, { owner: 1, z: 0 });
    let hit = false;
    for (let i = 0; i < 40 && !hit; i++) {
      step(w, [input(0, -1, false, true), none]);
      hit = w.events.some((e) => e.type === 'hit' && e.by === 0 && e.on === 1);
    }
    expect(hit).toBe(true);
    expect(b.down).toBeGreaterThan(0.5);
    expect(w.puck.owner).toBe(-1);
    for (let i = 0; i < 120; i++) step(w, [none, none]);
    expect(b.down).toBe(0);
  });

  it('sits the loser of a fight out for ten seconds, then lets them back', () => {
    const m = createMatch([true, true], 'normal', 21);
    until(m, () => m.world.phase === 'play');
    m.fight = {
      who: [1, 4], bar: 0, stage: 'go', time: 5, punch: [0, 0], arm: [0, 0], next: [0, 0],
      held: [false, false], winner: 0,
    };
    m.world.phase = 'fight';
    const clock = m.clock;
    let n = 0;
    // Player 1 mashes, player 2 just holds the button down.
    until(m, () => m.world.phase === 'lineup', () => input(0, 0, false, n++ % 8 < 4), () => input(0, 0, true));
    expect(m.clock).toBe(clock);
    const loser = m.world.skaters[4]!;
    expect(loser.out).toBeGreaterThan(9.9);
    expect(m.world.skaters[1]!.out).toBe(0);
    let lost = clock;
    until(m, () => {
      if (loser.out > 0) lost = m.clock;
      return loser.out <= 0;
    });
    expect(clock - lost).toBeCloseTo(10, 0);
    expect(loser.x).toBeLessThan(RINK.width);
  });
});

describe('teams', () => {
  it('gives every team the same 12 points, 1 to 5 each', () => {
    for (const t of Object.values(TEAMS)) {
      const points = [t.speed, t.shot, t.hits, t.goalie];
      expect(points.reduce((a, b) => a + b)).toBe(12);
      expect(Math.min(...points)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...points)).toBeLessThanOrEqual(5);
    }
    expect(new Set(Object.values(TEAMS).map((t) => t.short)).size).toBe(6);
  });
});

describe('music', () => {
  it('keeps the parts of each tune the same length', () => {
    for (const tune of [THEME, REST, WIN, LOSE, ...RIFFS, ...GOALS]) {
      const lengths = [tune.lead, tune.chords, tune.bass].filter((p) => p !== undefined).map((p) => p.split(' ').length);
      expect(new Set(lengths).size, tune.lead).toBe(1);
      const { notes } = notesOf(tune);
      expect(notes.every((n) => n.drum || (n.hertz > 50 && n.hertz < 2000))).toBe(true);
    }
  });
});

describe('rink sounds', () => {
  const run = (name: (typeof SAMPLE_NAMES)[number], copy = 0) => {
    const making = make(name, copy);
    for (;;) {
      const { done, value } = making.next();
      if (done) return value;
    }
  };

  it('makes every sound loud enough, without crackling or a click at the end', () => {
    for (const name of SAMPLE_NAMES) {
      const data = run(name);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      expect(peak, name).toBeCloseTo(0.9, 3);
      // Loops have no end.
      if (name !== 'murmur' && name !== 'glide') expect(Math.abs(data.at(-1)!), name).toBeLessThan(0.03);
      expect(data.length / rateOf(name), name).toBeLessThan(8);
    }
  });

  it('gives every team a horn of its own, all over before the replay ends', () => {
    const horns = Object.values(HORNS);
    expect(horns).toHaveLength(6);
    expect(new Set(horns.map((h) => h.pipes[0]![0])).size).toBe(6);
    expect(new Set(horns.map((h) => JSON.stringify(h.blasts))).size).toBe(6);
    horns.forEach((h, i) => {
      expect(lengthOf(h.blasts)).toBeGreaterThan(2);
      expect(lengthOf(h.blasts)).toBeLessThan(3);
      expect(run('horn', i).length / rateOf('horn')).toBeCloseTo(lengthOf(h.blasts) + 0.25, 1);
    });
  });
});

describe('difficulty', () => {
  it('gives the computer more of an edge at every step up', () => {
    const steps = ['easy', 'normal', 'hard', 'fame'] as const;
    expect(Object.keys(LEVEL_NAMES)).toEqual([...steps]);
    steps.slice(1).forEach((id, i) => {
      const [now, was] = [LEVELS[id], LEVELS[steps[i]!]];
      for (const key of ['speed', 'pokeRate', 'shootRate', 'passRate', 'oneTimer', 'aim', 'goalie', 'punch'] as const) expect(now[key], `${id} ${key}`).toBeGreaterThan(was[key]);
      for (const key of ['drop', 'notice', 'fumble', 'wild', 'yourGoalie'] as const) expect(now[key], `${id} ${key}`).toBeLessThan(was[key]);
      expect(DUEL.reads[id]).toBeGreaterThan(DUEL.reads[steps[i]!]);
    });
  });
});

describe('the scouting report', () => {
  it('says what each team really is best at', () => {
    const best = { privateers: 'hits', hounds: 'speed', owls: 'goalie', pigeons: 'shot' } as const;
    for (const [id, key] of Object.entries(best) as [keyof typeof best, 'hits' | 'speed' | 'goalie' | 'shot'][]) {
      for (const other of TEAM_IDS) if (other !== id) expect(TEAMS[id][key]).toBeGreaterThan(TEAMS[other][key]);
    }
    const { speed, shot, hits, goalie } = TEAMS.beavers;
    expect(Math.min(speed, shot, hits, goalie)).toBeGreaterThanOrEqual(3);
    for (const id of TEAM_IDS) for (const line of STYLES[id].scout) expect(textWidth(line)).toBeLessThan(200);
  });
});

describe('a hat trick', () => {
  it('stops play for longer, while the hats come down', () => {
    const pause = (already: number): number => {
      const m = createMatch([false, false], 'normal', 4);
      const w = m.world;
      while (w.phase !== 'play') stepMatch(m, [NO_INPUT, NO_INPUT]);
      w.tally[0] = already;
      w.goalies[1].gone = true;
      for (const s of w.skaters) s.lock = 9;
      touch(w, 0);
      Object.assign(w.puck, { owner: -1, passTo: -1, x: CENTER_X, y: goalLineY(1) + 12, vx: 0, vy: -400, z: 0 });
      while (w.phase === 'play') stepMatch(m, [NO_INPUT, NO_INPUT]);
      expect(w.tally[0]).toBe(already + 1);
      let steps = 0;
      for (; w.phase === 'goal'; steps++) stepMatch(m, [NO_INPUT, NO_INPUT]);
      return steps * STEP;
    };
    expect(pause(1)).toBeCloseTo(GOAL_PAUSE, 1);
    expect(pause(2)).toBeCloseTo(GOAL_PAUSE + HAT_PAUSE, 1);
  });
});

describe('a check that comes a moment too late', () => {
  /** A person's skater next to a carrier, who loses the puck to them. `wait` is how long after that they press shoot. */
  const late = (wait: number): { shot: boolean; w: World } => {
    const w = createWorld([0, 1], 3);
    const [me, foe] = [w.skaters[0]!, w.skaters[1]!];
    Object.assign(me, { x: CENTER_X, y: CENTER_Y, facing: -Math.PI / 2, eager: true });
    Object.assign(foe, { x: CENTER_X + 60, y: CENTER_Y, lock: 9 });
    w.puck.z = 0;
    w.puck.owner = 1;
    step(w, [input(), input()]);
    Object.assign(w.puck, { owner: -1, x: me.x, y: me.y - 8, vx: 0, vy: 0 });
    w.chain = [1];
    for (let t = 0; t < 1 && w.puck.owner !== 0; t += STEP) step(w, [input(), input()]);
    expect(w.puck.owner).toBe(0);
    for (let t = 0; t < wait; t += STEP) step(w, [input(), input()]);
    let shot = false;
    for (let t = 0; t < 0.4; t += STEP) {
      step(w, [input(0, 0, false, t < 0.08), input()]);
      shot ||= w.events.some((e) => e.type === 'shot');
    }
    return { shot, w };
  };

  it('does not turn into a shot', () => {
    for (const wait of [0, 0.05, 0.1, 0.2]) expect(late(wait).shot).toBe(false);
  });

  it('still shoots for anyone who presses once they have it', () => {
    expect(late(0.35).shot).toBe(true);
  });
});

describe('keys', () => {
  const all = () => Array.from({ length: MUTE + 1 }, (_, i) => keyAt(i));
  const [shoot, pass, theirs] = [squareOf('Space'), squareOf('KeyN'), squareOf('KeyK')];

  it('shoots with space, passes with N and mutes with M', () => {
    expect(PLAYER_KEYS[0]).toMatchObject({ up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', b2: 'Space', b1: 'KeyN', b3: 'KeyB' });
    expect(keyAt(MUTE)).toBe('KeyM');
    expect(all().every((code, i) => canUse(code, i))).toBe(true);
  });

  it('never lets one key do two things', () => {
    expect(changeKey(pass, 'KeyH')).toBeNull();
    expect(PLAYER_KEYS[0].b1).toBe('KeyH');
    // One that is taken is turned down, and it says by what.
    const before = all();
    expect(changeKey(pass, 'KeyK')).toBe(theirs);
    expect(changeKey(shoot, 'KeyM')).toBe(MUTE);
    expect(changeKey(MUTE, 'KeyH')).toBe(pass);
    expect(all()).toEqual(before);
    // The one it has already is fine.
    expect(changeKey(pass, 'KeyH')).toBeNull();
    // A key that has been given up is free again.
    expect(changeKey(MUTE, 'KeyN')).toBeNull();
    expect(changeKey(shoot, 'KeyM')).toBeNull();
    expect(new Set(all()).size).toBe(15);
    resetKeys();
    expect(keyAt(MUTE)).toBe('KeyM');
    expect([PLAYER_KEYS[0].b1, PLAYER_KEYS[0].b2, PLAYER_KEYS[1].b1]).toEqual(['KeyN', 'Space', 'KeyK']);
  });

  it('finds a key for swapping players for people who chose theirs before it had one', () => {
    const old = [
      { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', b1: 'KeyB', b2: 'Space' },
      { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b1: 'KeyK', b2: 'KeyL' },
    ] as unknown as Parameters<typeof addSwap>[0];
    addSwap(old, 'KeyJ');
    const every = ['KeyJ', ...old.flatMap((k) => Object.values(k))];
    expect(every.every((c) => typeof c === 'string' && canUse(c))).toBe(true);
    expect(new Set(every).size).toBe(15);
    expect(old[0]!.b1).toBe('KeyB');
  });

  it('leaves the menu keys alone, and fits every label in a square when asked', () => {
    expect(Object.keys(FIXED)).toEqual(['KeyP', 'KeyI']);
    for (const code of ['KeyW', 'ArrowUp', 'Space']) expect([canUse(code), canUse(code, MUTE)]).toEqual([true, false]);
    for (const code of ['KeyP', 'KeyI', 'Enter', 'Escape', 'Tab']) expect(canUse(code)).toBe(false);
    for (const code of ['Space', 'ShiftLeft', 'Comma', 'Numpad4', 'Digit1', 'ArrowUp']) expect(keyLabel(code, true).length).toBeLessThan(3);
  });
});

describe('thumb controls', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  const sizes = [[390, 844, 3], [375, 667, 2], [360, 640, 3], [412, 915, 2.6], [844, 390, 3], [667, 375, 2], [768, 1024, 2], [320, 568, 2]] as const;

  it('fits big, separate buttons on every phone', () => {
    for (const [w, h, ratio] of sizes) {
      const l = layoutFor(w, h, ratio, true, { top: 47, right: 0, bottom: 34, left: 0 });
      const { b1, b2, b3, stick, pause } = l.pads!;
      const name = `${w}x${h}`;
      for (const c of [b1, b2, stick]) {
        expect(c.x - c.r, name).toBeGreaterThanOrEqual(0);
        expect(c.x + c.r, name).toBeLessThanOrEqual(l.width);
        expect(c.y + c.r, name).toBeLessThanOrEqual(l.height);
        expect((c.r * 2) / l.unit, name).toBeGreaterThan(70);
      }
      expect((b3.r * 2) / l.unit, name).toBeGreaterThan(48);
      for (const [a, b] of [[b1, b2], [b1, b3], [b2, b3], [stick, b3]] as const) expect(Math.hypot(a.x - b.x, a.y - b.y), name).toBeGreaterThan(a.r + b.r);
      expect(stick.x + stick.r, name).toBeLessThan(b1.x - b1.r);
      expect(pause.w / l.unit, name).toBeGreaterThan(43);
    }
  });

  it('keeps the smallest letters readable on phones, either way up', () => {
    for (const [w, h, ratio] of [...sizes, [750, 342, 3], [667, 325, 2], [640, 290, 2], [863, 360, 2.625]] as const) {
      // They are nine dots tall.
      expect(9 / layoutFor(w, h, ratio, true, none).unit, `${w}x${h}`).toBeGreaterThanOrEqual(h === 568 ? 7.4 : 8.3);
    }
  });

  it('keeps small letters readable in a small frame on a computer', () => {
    for (const [w, h] of [[640, 360], [800, 450], [960, 540], [1024, 576]] as const) for (const ratio of [1, 2]) {
      // They are drawn nine dots tall instead of seven when seven would be too small.
      const dots = 7 / layoutFor(w, h, ratio, false, none).unit;
      expect(dots < 10 ? (dots * 9) / 7 : dots, `${w}x${h} at ${ratio}`).toBeGreaterThanOrEqual(8.9);
    }
  });

  it('does not start a game for keys that only pass through', () => {
    for (const code of ['Tab', 'ShiftLeft', 'CapsLock', 'F5', 'AudioVolumeUp', 'MetaRight']) expect(isPassing(code), code).toBe(true);
    for (const code of ['KeyF', 'Space', 'Enter', 'Escape', 'ArrowUp', 'Digit5']) expect(isPassing(code), code).toBe(false);
  });

  it('steers, shoots and passes at the same time', () => {
    const l = layoutFor(390, 844, 3, true, none);
    const pads = l.pads!;
    const t = new Touch();
    const out = { x: 0, y: 0, b1: false, b2: false, b3: false };
    t.down(1, 80, 700, pads, l.width / 2);
    t.move(1, 80, 600, pads);
    t.down(2, pads.b2.x, pads.b2.y, pads, l.width / 2);
    t.read(out);
    expect(out.y).toBeCloseTo(-1);
    expect(out.b2).toBe(true);
    expect(out.b1).toBe(false);
    // A tap shorter than one step still counts once.
    t.endStep();
    t.up(2);
    t.down(3, pads.b1.x, pads.b1.y, pads, l.width / 2);
    t.up(3);
    Object.assign(out, { b1: false, b2: false, b3: false });
    t.read(out);
    expect([out.b1, out.b2]).toEqual([true, false]);
    t.endStep();
    expect(t.holding(1)).toBe(false);
    // The place above the pass button swaps players, when there is anybody to swap with.
    for (const swaps of [false, true]) {
      t.swaps = swaps;
      t.down(4, pads.b3.x, pads.b3.y, pads, l.width / 2);
      t.up(4);
      expect([t.holding(1), t.holding(3)]).toEqual([!swaps, swaps]);
      t.endStep();
    }
    // Turning right round needs only a short move, because the stick follows.
    t.move(1, 80, 670, pads);
    t.read(out);
    expect(out.y).toBeCloseTo(1);
  });
});

describe('players', () => {
  it('all have a face, a number of their own, and a name that fits on their back', () => {
    for (const id of TEAM_IDS) {
      const kit = TEAMS[id];
      kit.players.forEach((name, who) => {
        expect(lookOf(kit, who).skin).toMatch(/^#/);
        expect(textWidth(name)).toBeLessThanOrEqual(42);
      });
      expect(new Set([0, 1, 2, 3].map((who) => numberOf(kit, who))).size).toBe(4);
    }
  });
});

describe('after a goal', () => {
  it('brings computer teammates to the scorer, and stops everyone else playing', () => {
    const m = createMatch([false, false], 'normal', 5);
    const w = m.world;
    while (w.phase !== 'play') stepMatch(m, [NO_INPUT, NO_INPUT]);
    w.skaters.forEach((s, i) => Object.assign(s, { x: 120 + i * 45, y: 300 + (i % 2) * 90, vx: 0, vy: 0 }));
    w.goal = { by: 1, assists: [], soft: false, empty: false, worth: 1, lit: false };
    w.phase = 'goal';
    w.phaseTime = 2;
    w.puck.owner = -1;
    const gap = (i: number) => Math.hypot(w.skaters[i]!.x - w.skaters[1]!.x, w.skaters[i]!.y - w.skaters[1]!.y);
    const before = w.skaters.map((s) => [s.x, s.y]);
    for (let i = 0; i < 90; i++) stepMatch(m, [NO_INPUT, NO_INPUT]);
    expect(w.phase).toBe('goal');
    for (const mate of [0, 2]) expect(gap(mate)).toBeLessThan(32);
    for (const i of [3, 4, 5]) expect(Math.hypot(w.skaters[i]!.x - before[i]![0]!, w.skaters[i]!.y - before[i]![1]!)).toBeLessThan(20);
  });
});

describe('sticks and bones', () => {
  const far = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const poses = [...Array.from({ length: 12 }, (_, i) => i / 2), ...Object.values(Pose).filter((p) => p >= Pose.Glide)];

  it('keeps every shaft one straight line of the same length, from knob to heel', () => {
    for (const pose of poses) {
      const mold = new Mold();
      drawSkater(mold, pose);
      const shaft: P3[] = [];
      for (let i = 0; i < mold.balls.length; i += 5) {
        if (mold.balls[i + 4] === M.Wood) shaft.push([mold.balls[i]!, mold.balls[i + 1]!, mold.balls[i + 2]!]);
      }
      const [top, heel] = [shaft[0]!, shaft.at(-1)!];
      expect(far(top, heel)).toBeCloseTo(SHAFT, 4);
      // Going by way of any point in between is no further.
      for (const p of shaft) expect(far(top, p) + far(p, heel)).toBeCloseTo(SHAFT, 4);
    }
  });

  it('sets the blade at the same angle however the stick is held', () => {
    for (const way of [[1, 0, -1.7], [0.7, -0.5, 0.5], [-0.5, 0.6, 0.6], [0, 0.3, 1]] as P3[]) {
      const k = stickAt([0, 0, 0], way);
      expect(k.dir[0] * k.blade[0] + k.dir[1] * k.blade[1] + k.dir[2] * k.blade[2]).toBeCloseTo(Math.cos(LIE), 5);
      expect(far(k.heel, k.toe)).toBeCloseTo(BLADE, 5);
    }
  });

  it('bends knees and elbows without stretching the bones', () => {
    const [a, b] = [[0, 0, 16], [4, 3, 5]] as [P3, P3];
    const knee = joint(a, b, THIGH, SHIN, [1, 0, 0]);
    expect(far(a, knee)).toBeCloseTo(THIGH, 5);
    expect(far(knee, b)).toBeCloseTo(SHIN, 5);
    expect(knee[0]).toBeGreaterThan(4);
  });
});

describe('skating stance', () => {
  /** The longest upper arm and thigh drawn, and how far the back is tipped, in degrees. */
  const measure = (pose: number, gait: number = Gait.Both) => {
    let [arm, thigh] = [0, 0];
    class Ruler extends Mold {
      override limb(a: P3, b: P3, ra: number, rb: number, m: M, ...bands: [number, number, M][]): void {
        const long = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (m === M.Jersey && ra === SLEEVE[0] && rb === SLEEVE[1]) arm = Math.max(arm, long);
        if (m === M.Pants && ra === SHORTS[0]) thigh = Math.max(thigh, long / 0.72);
        super.limb(a, b, ra, rb, m, ...bands);
      }
    }
    const mold = new Ruler();
    drawSkater(mold, pose, gait);
    return { arm, thigh, lean: (Math.atan2(mold.chest.up[0], mold.chest.up[1]) * 180) / Math.PI };
  };

  it('keeps the back flat and never bends it much past 45 degrees', () => {
    expect(measure(Pose.Glide).lean).toBeGreaterThan(28);
    expect(measure(Pose.Glide).lean).toBeLessThan(40);
    for (let i = 0; i < 12; i++) {
      expect(measure(i / 2).lean).toBeGreaterThan(35);
      expect(measure(i / 2).lean).toBeLessThan(46);
    }
    // Even for a face-off, where it is the knees that get them low.
    expect(measure(Pose.Draw).lean).toBeGreaterThan(44);
    expect(measure(Pose.Draw).lean).toBeLessThan(55);
  });

  it('keeps the chin near the collar in every pose, with no long neck', () => {
    const upright = Object.values(Pose).filter((p) => p >= Pose.Glide && ![Pose.Tumble, Pose.Flat].includes(p as 12));
    for (const [pose, gait] of [...upright.map((p) => [p, Gait.Both]), ...Object.values(Gait).flatMap((g) => [0, 2, 4].map((p) => [p, g]))] as [number, number][]) {
      const mold = new Mold();
      drawSkater(mold, pose, gait);
      const [a, b] = [mold.chest.at, mold.head.at];
      // From the shoulders to the middle of the head: under one head.
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(5.9);
    }
  });

  it('leaves the face open: no visor, cage or strap in front of it', () => {
    for (const pose of [Pose.Stand, Pose.Glide, Pose.Draw]) {
      const { data, heads } = bodyOf((s) => drawSkater(s, pose));
      const { at, up: [uf, uu], size } = heads[0]!.at;
      const over = [];
      for (let i = 0; i < data.length; i += PER) {
        const [x, y, z] = data.subarray(i, i + 3) as unknown as [number, number, number];
        const m = data[i + 8]!;
        const [dx, dz] = [x - at[0], z - at[2]];
        const [ahead, high] = [(dx * uu - dz * uf) / size, (dx * uf + dz * uu) / size];
        if (m !== M.Skin && ahead > 1.6 && ahead < 5 && high > -4 && high < 0.7 && Math.abs(y - at[1]) / size < 2.2) over.push(m);
      }
      expect(over).toEqual([]);
    }
  });

  it('sews crests, names and numbers on the right way round', () => {
    for (const pose of [Pose.Stand, Pose.Glide]) {
      const { data, corners } = bodyOf((s) => drawSkater(s, pose));
      const seen = new Set<string>();
      for (let t = 0; t < corners.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => data.subarray(corners[t + k]! * PER, corners[t + k]! * PER + PER)) as [Float32Array, Float32Array, Float32Array];
        if (a[8] !== M.Sweater) continue;
        const v = a[7]! * SHIRT.tall;
        const part = v < 128 ? 'front' : v < 256 ? 'back' : 'sleeve';
        // Only the middle of each picture, where the lettering is.
        if (Math.abs(a[6]! - 0.5) > 0.2 || (part === 'sleeve' ? v < 290 || v > 310 : Math.abs((v % 128) - 60) > 25)) continue;
        // Which way along the player the picture runs, across and down.
        const [p, q] = [[0, 1, 2].map((k) => b[k]! - a[k]!), [0, 1, 2].map((k) => c[k]! - a[k]!)] as unknown as [P3, P3];
        const [pu, pv, qu, qv] = [b[6]! - a[6]!, b[7]! - a[7]!, c[6]! - a[6]!, c[7]! - a[7]!];
        const area = pu * qv - pv * qu;
        if (Math.abs(area) < 1e-9) continue;
        const across = p.map((x, k) => (x * qv - q[k]! * pv) / area) as unknown as P3;
        const down = p.map((x, k) => (q[k]! * pu - x * qu) / area) as unknown as P3;
        const out = [a[3]!, a[4]!, a[5]!] as const;
        expect(down[2]).toBeLessThan(0);
        // Which way is right for somebody reading it. (These directions are left-handed.)
        const right = [out[2] * down[1] - out[1] * down[2], out[0] * down[2] - out[2] * down[0], out[1] * down[0] - out[0] * down[1]];
        expect(right[0]! * across[0] + right[1]! * across[1] + right[2]! * across[2]).toBeGreaterThan(0);
        if (part === 'front') expect(out[0]).toBeGreaterThan(-0.3);
        if (part === 'back') expect(out[0]).toBeLessThan(0.75);
        seen.add(part === 'sleeve' ? part + Math.sign(a[1]!) : part);
      }
      expect([...seen].sort()).toEqual(['back', 'front', 'sleeve-1', 'sleeve1']);
    }
  });

  it('makes sound meshes of everybody', { timeout: 60000 }, () => {
    const all: [string, (s: Mold) => void][] = [
      ...Object.values(Gait).flatMap((gait) => [0, 1.5, 3, 4.5].map((t) => [`gait ${gait} at ${t}`, (s: Mold) => drawSkater(s, t, gait)] as [string, (s: Mold) => void])),
      ...Object.values(Pose).filter((p) => p >= Pose.Glide).map((p) => [`pose ${p}`, (s: Mold) => drawSkater(s, p)] as [string, (s: Mold) => void]),
      ...Object.values(Save).map((p) => [`save ${p}`, (s: Mold) => drawGoalie(s, p)] as [string, (s: Mold) => void]),
      ...Object.values(Brawl).map((p) => [`fight ${p}`, (s: Mold) => drawFighter(s, p)] as [string, (s: Mold) => void]),
      ...Object.values(Glory).map((p) => [`glory ${p}`, (s: Mold) => drawChampion(s, p, -1)] as [string, (s: Mold) => void]),
      ['bench', drawBench], ['alone in the box', (s) => drawBench(s, 0, true)], ['coach', (s) => drawStaff(s, false)], ['timekeeper', (s) => drawStaff(s, true)],
      ['onlooker', (s) => drawFolk(s, 'cheer')], ['dog', (s) => drawDog(s, true)],
    ];
    for (const [name, draw] of all) {
      const { data, corners } = bodyOf(draw);
      const count = data.length / PER;
      expect(count, name).toBeLessThan(65536);
      let [bad, crooked, off, long, low] = [0, 0, 0, 0, 9];
      for (let i = 0; i < data.length; i += PER) {
        for (let k = 0; k < PER; k++) if (!Number.isFinite(data[i + k]!)) bad++;
        if (Math.abs(Math.hypot(data[i + 3]!, data[i + 4]!, data[i + 5]!) - 1) > 0.02) crooked++;
        if (data[i + 6]! < 0 || data[i + 6]! > 1 || data[i + 7]! < 0 || data[i + 7]! > 1) off++;
        low = Math.min(low, data[i + 2]!);
      }
      for (let t = 0; t < corners.length; t += 3) {
        const [a, b] = [corners[t]! * PER, corners[t + 1]! * PER];
        long = Math.max(long, Math.hypot(data[a]! - data[b]!, data[a + 1]! - data[b + 1]!, data[a + 2]! - data[b + 2]!));
      }
      expect([name, bad, off]).toEqual([name, 0, 0]);
      expect(crooked / count, name).toBeLessThan(0.02);
      expect(long, name).toBeLessThan(name === 'dog' ? 12 : 8);
      expect(low, name).toBeGreaterThan(name === 'timekeeper' ? -10 : -1.2);
    }
  });

  it('sculpts a head with a face on it, the same on both sides', () => {
    const across = HEAD.across;
    const middle = (across - 1) / 2;
    for (const mood of [0, 1, 2, 3]) {
      const mesh = headOf(lookOf(kitOf('owls'), 1), mood, 'helmet');
      expect(mesh.every(Number.isFinite)).toBe(true);
      const profile = Array.from({ length: HEAD.down }, (_, y) => mesh.subarray((y * across + middle) * 6, (y * across + middle) * 6 + 3));
      /** How far forward the middle of the face is, at a level. */
      const at = (u: number) => profile.reduce((a, b) => (Math.abs(b[2]! - u) < Math.abs(a[2]! - u) ? b : a))[0]!;
      // The nose stands out from the brow and the lip, and the brow over the bridge.
      expect(at(-1.55)).toBeGreaterThan(at(0.5) + 0.4);
      expect(at(-1.55)).toBeGreaterThan(at(-2.4) + 0.4);
      for (let y = 0; y < HEAD.down; y++) for (let x = 0; x < middle; x += 5) {
        const [a, b] = [(y * across + x) * 6, (y * across + across - 1 - x) * 6];
        expect(mesh[a]).toBeCloseTo(mesh[b]!, 4);
        expect(mesh[a + 1]).toBeCloseTo(-mesh[b + 1]!, 4);
      }
    }
  });

  it('paints every goalie a mask of their own, with a clear view out', () => {
    // The same colours for everybody, so that only the artwork can differ.
    const masks = TEAM_IDS.map((id) => maskPaint('#203040', '#f8b818', '#f4f4f0', kitOf(id).name, '31'));
    expect(new Set(masks.map((m) => m.join())).size).toBe(TEAM_IDS.length);
    for (const mask of masks) {
      let open = 0;
      for (let i = 3; i < mask.length; i += 4) if (mask[i] === 0) open++;
      expect(open / (mask.length / 4)).toBeGreaterThan(0.05);
    }
  });

  it('gives every player in the league a face of their own', () => {
    const faces = TEAM_IDS.flatMap((id) => [0, 1, 2, 3].map((who) => JSON.stringify(lookOf(kitOf(id), who).face)));
    expect(new Set(faces).size).toBe(faces.length);
  });

  it('stands up straight on the team cards', () => {
    expect(Math.abs(measure(Pose.Stand).lean)).toBeLessThan(5);
  });

  it('gives everyone the build of a grown-up in hockey gear', () => {
    const mold = new Mold();
    drawSkater(mold, Pose.Stand);
    const parts = Array.from({ length: mold.balls.length / 5 }, (_, i) => mold.balls.slice(i * 5, i * 5 + 5) as [number, number, number, number, number]);
    const span = (axis: 1 | 2, ...of: M[]) => {
      const some = parts.filter((p) => of.includes(p[4]));
      return Math.max(...some.map((p) => p[axis] + p[3])) - Math.min(...some.map((p) => p[axis] - p[3]));
    };
    /** How far a mesh goes along one direction, on this player. */
    const reach = (mesh: Float32Array, axis: 0 | 1 | 2) => {
      const all = Array.from({ length: mesh.length / 6 }, (_, i) => mesh[i * 6 + axis]!);
      return [Math.min(...all) * mold.head.size, Math.max(...all) * mold.head.size] as const;
    };
    const wide = (mesh: Float32Array) => reach(mesh, 1)[1] - reach(mesh, 1)[0];
    const face = headOf(lookOf(kitOf('privateers'), 3), 0, 'helmet');
    const chin = 4.9 * mold.head.size;
    const tall = mold.head.at[2] + reach(helmetMesh(), 2)[1];
    const head = reach(helmetMesh(), 2)[1] + chin;
    // Legs make up half of anybody.
    expect((THIGH + SHIN + 5) / tall).toBeGreaterThan(0.5);
    // Six to seven heads tall, shoulders over two heads wide, and a face longer than it is broad.
    expect(tall / head).toBeGreaterThan(6);
    expect(tall / head).toBeLessThan(7);
    expect(span(1, M.Sweater) / wide(helmetMesh())).toBeGreaterThan(2);
    expect(span(1, M.Sweater) / wide(helmetMesh())).toBeLessThan(3.4);
    expect((chin + 4.45 * mold.head.size) / wide(face)).toBeGreaterThan(1.3);
  });

  it('never stretches an arm or a leg to reach the stick or the ice', () => {
    const upright = Object.values(Pose).filter((p) => p >= Pose.Glide && ![Pose.Tumble, Pose.Flat, Pose.Kneel, Pose.Fist].includes(p as 12));
    const all = [...upright.map((p) => measure(p)), ...Object.values(Gait).flatMap((gait) => Array.from({ length: 12 }, (_, i) => measure(i / 2, gait)))];
    for (const { arm, thigh } of all) {
      expect(arm).toBeGreaterThan(SKATER.upper * 0.99);
      expect(arm).toBeLessThan(SKATER.upper * 1.01);
      expect(thigh).toBeLessThan(THIGH * 1.02);
    }
  });
});

describe('leaving out what nobody can see', () => {
  it('drops only balls covered on every side', () => {
    const big = [0, 0, 0, 3, M.Jersey];
    const inside = [0.5, 0, 0, 1, M.Skin];
    const poking = [2.5, 0, 0, 1, M.Skin];
    expect(withoutHidden([...inside, ...big, ...poking])).toEqual([...big, ...poking]);
  });

  it('keeps every part of a skater that shows', () => {
    const mold = new Mold();
    drawSkater(mold, 0);
    const kept = withoutHidden(mold.balls);
    expect(kept.length).toBeLessThan(mold.balls.length * 0.95);
    // Wherever a ball was taken out, others still cover it, to within a dot.
    for (let i = 0; i < mold.balls.length; i += 5) {
      const [x, y, z, size] = mold.balls.slice(i, i + 4) as [number, number, number, number];
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const at: P3 = [x + dx * size, y + dy * size, z + dz * size];
        let gap = Infinity;
        for (let j = 0; j < kept.length; j += 5) gap = Math.min(gap, Math.hypot(kept[j]! - at[0], kept[j + 1]! - at[1], kept[j + 2]! - at[2]) - kept[j + 3]!);
        expect(gap).toBeLessThan(0.4);
      }
    }
  });
});

describe('scoring', () => {
  const line = goalLineY(1);

  it('needs the whole puck over the line', () => {
    expect(crossesGoal(CENTER_X, line + 5, CENTER_X, line - PUCK.radius + 0.1, 1)).toBe(false);
    expect(crossesGoal(CENTER_X, line + 5, CENTER_X, line - PUCK.radius - 0.1, 1)).toBe(true);
  });

  it('gives assists to the last two teammates, and none after the other side had it', () => {
    const goal = (...touches: number[]) => {
      const w = createWorld([0, 0, 0, 1, 1, 1]);
      w.skaters.forEach((s, i) => Object.assign(s, { x: 40, y: 200 + i * 60 }));
      for (const i of touches) touch(w, i);
      Object.assign(w.goalies[1], { x: CENTER_X - 200, y: -500 });
      Object.assign(w.puck, { x: CENTER_X, y: line + 20, vx: 0, vy: -400, z: 0 });
      for (let i = 0; i < 12; i++) step(w, []);
      expect(w.score).toEqual([1, 0]);
      expect(w.shots).toEqual([1, 0]);
      return w.goal;
    };
    expect(goal(4, 0, 1, 2)).toMatchObject({ by: 2, assists: [1, 0] });
    expect(goal(0, 1, 0)).toMatchObject({ by: 0, assists: [1] });
    expect(goal(1, 4, 2)).toMatchObject({ by: 2, assists: [] });
    // Put in their own net: it goes to the last attacker, unassisted.
    expect(goal(1, 2, 4)).toMatchObject({ by: 2, assists: [] });
  });

  it('counts a shot only when the goalie stops it or it goes in', () => {
    const shot = (x: number) => {
      const w = createWorld([0]);
      w.skaters[0]!.x = 40;
      Object.assign(w.puck, { x, y: line + 60, vx: 0, vy: -500, z: 0, shot: true });
      for (let i = 0; i < 15; i++) step(w, []);
      return [w.shots[0], w.score[0]];
    };
    expect(shot(CENTER_X)).toEqual([1, 0]);
    expect(shot(CENTER_X + NET.halfWidth + 12)).toEqual([0, 0]);
  });

  it('never has more goals than shots', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const m = createMatch([false, false], 'normal', seed * 31);
      while (m.world.phase !== 'over') stepMatch(m, [input(), input()]);
      const { shots, goals, score, tally } = m.world;
      expect(shots[0]).toBeGreaterThanOrEqual(goals[0]);
      expect(shots[1]).toBeGreaterThanOrEqual(goals[1]);
      expect(tally.reduce((a, b) => a + b, 0)).toBe(goals[0] + goals[1]);
      // Only one goal a match can count double.
      expect(score[0] + score[1] - goals[0] - goals[1]).toBeLessThanOrEqual(1);
    }
  });
});

describe('team colours', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]!));

  it('never look alike', () => {
    for (const home of TEAM_IDS) {
      for (const away of TEAM_IDS) {
        if (home === away) continue;
        for (const mine of WEARS) {
          expect(wearsFor([home, away], mine).length, `${home} ${mine} ${away}`).toBeGreaterThan(0);
          for (const theirs of WEARS) {
            const [a, b] = kitsFor([home, away], [mine, theirs]);
            expect(apart(a.jersey, b.jersey), `${home} ${mine} ${away} ${theirs} sweaters`).toBeGreaterThan(110);
            expect(contrast(a.jersey, b.jersey), `${home} ${mine} ${away} ${theirs} to anybody colour-blind`).toBeGreaterThanOrEqual(0.1);
            expect(apart(plate(a), plate(b)), `${home} ${away} score box`).toBeGreaterThan(90);
          }
        }
      }
    }
  });

  it('never puts green against red, which some people see as the same', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(1);
    expect(wearsFor(['owls', 'beavers'], 'home')).not.toContain('alternate');
    expect(wearsFor(['beavers', 'motors'], 'alternate')).not.toContain('home');
    expect(wearsFor(['hounds', 'pigeons'], 'home')).toContain('home');
  });

  it('gives every team three different sweaters, and always wears the one you picked', () => {
    for (const id of TEAM_IDS) {
      const other = TEAM_IDS.find((t) => t !== id)!;
      const kits = WEARS.map((wear) => kitsFor([id, other], [wear, 'home'])[0]);
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) expect(apart(kits[i]!.jersey, kits[j]!.jersey), id).toBeGreaterThan(100);
      expect(kits[0]!.jersey).toBe(TEAMS[id].jersey);
      expect(new Set(kits.map((k) => k.name)).size).toBe(1);
    }
  });
});

describe('replays', () => {
  /** Computer players until somebody scores, recording as it goes. */
  const untilGoal = (seed: number) => {
    const m = createMatch([false, false], 'hard', seed);
    const film = new Replay();
    const none = [input(), input()] as const;
    const pucks: { x: number; y: number }[] = [];
    while (m.world.phase !== 'goal') {
      stepMatch(m, none);
      film.record(m.world);
      pucks.push({ x: m.world.puck.x, y: m.world.puck.y });
      if (m.world.phase === 'over') return null;
    }
    const at = pucks.at(-1)!;
    while (m.world.phase === 'goal' && m.world.phaseTime > STEP) {
      stepMatch(m, none);
      film.record(m.world);
    }
    return { m, film, at, pucks };
  };
  const goals = [1, 2, 3, 4, 5, 6, 7, 8].map(untilGoal).filter((g) => g !== null);

  it('shows the same goal again, without touching the match', () => {
    expect(goals.length).toBeGreaterThan(4);
    for (const { m, film, at, pucks } of goals) {
      const before = JSON.stringify(m);
      expect(film.ready).toBe(true);
      film.play(m.world);
      const start = film.world.puck;
      expect(pucks.some((p) => Math.hypot(p.x - start.x, p.y - start.y) < 0.01)).toBe(true);
      let near = Infinity;
      let steps = 0;
      while (film.playing) {
        film.step();
        film.show(0);
        near = Math.min(near, Math.hypot(film.world.puck.x - at.x, film.world.puck.y - at.y));
        steps++;
      }
      expect(near).toBeLessThan(6);
      // Short enough to sit through.
      expect(steps * STEP).toBeGreaterThan(1.8);
      expect(steps * STEP).toBeLessThan(4.2);
      expect(film.world.skaters[film.scorer]!.side).toBe(film.side);
      expect(m.world.score[film.side]).toBe(1);
      expect(JSON.stringify(m)).toBe(before);
      expect(film.ready).toBe(false);
    }
  });

  it('can be skipped, and is forgotten at the next face-off', () => {
    const { m, film } = goals[0]!;
    film.forget();
    expect(film.ready).toBe(false);
    const again = untilGoal(1) ?? goals[1]!;
    again.film.play(again.m.world);
    again.film.skip();
    let steps = 0;
    while (again.film.playing) {
      again.film.step();
      steps++;
    }
    expect(steps * STEP).toBeLessThan(WIPE + 0.05);
    for (let i = 0; i < 5; i++) stepMatch(again.m, [input(), input()]);
    expect(again.m.world.phase).not.toBe('goal');
    again.film.record(again.m.world);
    expect(again.film.ready).toBe(false);
    expect(m.world.phase).toBe('goal');
  });
});
