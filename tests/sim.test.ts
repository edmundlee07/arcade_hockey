import { describe, expect, it } from 'vitest';
import { GOAL_PAUSE, NET, RINK, STEP } from '../src/data/tuning';
import { CENTER_X, CENTER_Y, crossesGoal, goalLineY } from '../src/sim/rink';
import { createWorld, step } from '../src/sim/world';
import { demoInput } from '../src/ai/demo';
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
    const w = withPuck(300, CENTER_Y);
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

  it('stops shots straight at the pads and most shots from far out', () => {
    expect(from(70, 0, 0)).toBeLessThan(0.15);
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

it('the title screen demo keeps scoring and never gets stuck', () => {
  const w = createWorld([0], 5);
  const keys = input();
  run(w, 180, () => (demoInput(w, keys), keys));
  expect(w.score[0]).toBeGreaterThan(8);
  expect(w.shots[0]).toBeGreaterThan(w.score[0]);
});
