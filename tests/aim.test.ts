import { describe, expect, it } from 'vitest';
import { PASS, STEP } from '../src/data/tuning';
import { aimed } from '../src/sim/aim';
import { createMatch, passComing, stepMatch } from '../src/sim/match';
import { CENTER_X, CENTER_Y, goalLineY } from '../src/sim/rink';
import { createWorld, step } from '../src/sim/world';
import type { World } from '../src/sim/types';
import { input } from './helpers';

/** You with the puck in the middle, one teammate somewhere, and nobody else. */
function pair(x: number, y: number, mate: readonly [number, number] | null = null): World {
  const w = createWorld(mate ? [0, 0] : [0]);
  const me = w.skaters[0]!;
  me.eager = true;
  Object.assign(me, { x, y });
  if (mate) Object.assign(w.skaters[1]!, { x: mate[0], y: mate[1] });
  w.puck.owner = 0;
  w.puck.z = 0;
  step(w, [input()]);
  return w;
}
const held = (w: World, seconds: number, x = 0, y = 0) => {
  for (let t = 0; t < seconds; t += STEP) step(w, [input(x, y, true)]);
};
const toNet = -Math.PI / 2;

describe('passing', () => {
  it('goes to a teammate at once on a tap, wherever they are', () => {
    const w = pair(CENTER_X, CENTER_Y, [CENTER_X + 130, CENTER_Y - 60]);
    for (let i = 0; i < 5; i++) step(w, [input(1, 0, true)]);
    expect(w.puck.owner).toBe(0);
    step(w, [input(1, 0)]);
    expect(w.puck.owner).toBe(-1);
    expect(w.puck.passTo).toBe(1);
    expect(w.puck.led).toBe(0);
  });

  it('can be aimed anywhere between the eight ways that keys point', () => {
    const w = pair(CENTER_X, CENTER_Y);
    held(w, 0.3, 0, -1);
    const before = w.skaters[0]!.aimAt;
    expect(before).toBeCloseTo(toNet, 1);
    held(w, 0.1, 1, 0);
    const after = w.skaters[0]!.aimAt;
    expect(after - before).toBeGreaterThan(0.2);
    expect(after - before).toBeLessThan(0.5);
    // And stays there.
    held(w, 0.3);
    expect(w.skaters[0]!.aimAt).toBe(after);
    expect(w.puck.owner).toBe(0);
  });

  it('follows the line that was shown, off the boards and all', () => {
    for (const turn of [0.2, 0.9, 2.2, 3.4, 4.1, 5.5]) {
      const w = pair(CENTER_X + 60, CENTER_Y + 150);
      held(w, 0.3);
      w.skaters[0]!.aimAt = turn;
      const shown = aimed(w, 0);
      step(w, [input()]);
      expect(w.skaters[0]!.aimAt).toBe(turn);
      let worst = 0;
      for (let n = 1; n < shown.spots.length && w.puck.owner < 0 && shown.net < 0; n++) {
        worst = Math.max(worst, Math.hypot(w.puck.x - shown.spots[n]!.x, w.puck.y - shown.spots[n]!.y));
        step(w, [input()]);
      }
      expect(worst, `aimed at ${turn}`).toBeLessThan(6.01);
    }
  });

  it('finds a teammate off the boards, who goes to meet it', () => {
    const out: string[] = [];
    let [caught, banked] = [0, 0];
    for (let seed = 1; seed <= 40; seed++) {
      const m = createMatch([true, false], 'easy', seed, 'easy', ['owls', 'motors']);
      const w = m.world;
      w.phase = 'play';
      // Nobody in the way.
      w.skaters.forEach((s, i) => { if (s.side === 1) Object.assign(s, { x: 60 + i * 20, y: 860 }); });
      Object.assign(w.skaters[0]!, { x: 330, y: 560, vx: 0, vy: 0 });
      Object.assign(w.skaters[1]!, { x: 380, y: 160 + (seed % 9) * 8, vx: 0, vy: 0 });
      Object.assign(w.skaters[2]!, { x: 110, y: 700, vx: 0, vy: 0 });
      Object.assign(w.puck, { owner: 0, z: 0 });
      stepMatch(m, [input(), input()]);
      for (let t = 0; t < 0.25; t += STEP) stepMatch(m, [input(1, -1, true), input()]);
      expect(w.skaters[0]!.aim).toBeGreaterThan(PASS.tap);
      // Up and into the boards on the right.
      w.skaters[0]!.aimAt = -1.05;
      const plan = aimed(w, 0);
      if (plan.mate !== 1 || !plan.banks.some((n) => n < plan.meet)) continue;
      banked++;
      stepMatch(m, [input(), input()]);
      expect(w.puck.passTo).toBe(1);
      expect(passComing(w, 0)).toBe(true);
      for (let t = 0; t < 2 && w.puck.owner < 0; t += STEP) stepMatch(m, [input(), input()]);
      if (w.puck.owner === 1) caught++;
      else out.push(`${seed}: ${w.puck.owner}`);
    }
    expect(banked).toBeGreaterThan(12);
    expect(caught / banked, out.join(', ')).toBeGreaterThan(0.85);
  });

  it('is a shot when it is aimed at their net, and can be faked into a real one', () => {
    const w = pair(CENTER_X, goalLineY(1) + 200);
    held(w, 0.3, 0, -1);
    w.skaters[0]!.aimAt = Math.atan2(goalLineY(1) - w.puck.y, CENTER_X - w.puck.x);
    expect(aimed(w, 0).net).toBe(1);
    step(w, [input()]);
    expect(w.puck.shot).toBe(true);

    const f = pair(CENTER_X, CENTER_Y);
    held(f, 0.3, 0, -1);
    step(f, [input(0, 0, true, true)]);
    expect([f.skaters[0]!.aim, f.skaters[0]!.charge]).toEqual([-1, 0]);
    step(f, [input(0, 0, false, true)]);
    expect(f.puck.owner).toBe(0);
  });

  it('is given up when the puck is lost', () => {
    const w = pair(CENTER_X, CENTER_Y);
    held(w, 0.3);
    w.puck.owner = -1;
    w.puck.vx = 300;
    step(w, [input(0, 0, true)]);
    expect(w.skaters[0]!.aim).toBe(-1);
  });
});
