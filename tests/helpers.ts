import { SHOT, STEP } from '../src/data/tuning';
import { CENTER_X, goalLineY } from '../src/sim/rink';
import { createWorld, step } from '../src/sim/world';
import type { EventType, Input, World } from '../src/sim/types';

export const input = (x = 0, y = 0, b1 = false, b2 = false, b3 = false): Input => ({ x, y, b1, b2, b3 });

/** A world with one skater attacking the top net, carrying the puck. */
export function withPuck(x: number, y: number, seed = 1): World {
  const w = createWorld([0], seed);
  const s = w.skaters[0]!;
  s.x = x;
  s.y = y;
  w.puck.z = 0;
  w.puck.owner = 0;
  // Let the goalies settle facing the puck.
  for (let i = 0; i < 60; i++) {
    s.vx = s.vy = 0;
    s.x = x;
    s.y = y;
    step(w, [input()]);
  }
  return w;
}

export function run(w: World, seconds: number, next: () => Input): Set<EventType> {
  const seen = new Set<EventType>();
  for (let t = 0; t < seconds; t += STEP) {
    step(w, [next()]);
    for (const e of w.events) seen.add(e.type);
  }
  return seen;
}

/** Shoots with the stick held at `aim` and `power` from 0 to 1. True if it scores. */
export function shotScores(w: World, aim: number, power: number): boolean {
  const hold = power === 0 ? STEP : SHOT.tapTime + power * (SHOT.chargeTime - SHOT.tapTime);
  const s = w.skaters[0]!;
  const { x, y } = s;
  const still = Math.hypot(s.vx, s.vy) < 20;
  for (let t = 0; t < hold; t += STEP) {
    step(w, [input(0, 0, false, true)]);
    if (still) {
      s.x = x;
      s.y = y;
    }
  }
  for (let t = 0; t < 1.2; t += STEP) {
    step(w, [input(t === 0 ? aim : 0, 0)]);
    if (w.phase === 'goal') return w.score[0] === 1;
    if (w.puck.owner >= 0 || w.puck.heldBy >= 0) return false;
  }
  return false;
}

export function scoringRate(x: number, y: number, aim: number, power: number, shots = 200): number {
  let goals = 0;
  for (let seed = 1; seed <= shots; seed++) {
    if (shotScores(withPuck(x, y, seed * 7919), aim, power)) goals++;
  }
  return goals / shots;
}

/** Skates across the front of the net, then shoots with the stick at `aim`. */
export function dekeRate(distance: number, startX: number, aim: number, shots = 200): number {
  let goals = 0;
  for (let seed = 1; seed <= shots; seed++) {
    const w = withPuck(startX, goalLineY(1) + distance, seed * 104729);
    const s = w.skaters[0]!;
    s.facing = -Math.PI / 4;
    const dir = Math.sign(CENTER_X - startX);
    // Skate across and slightly in, shooting around the middle of the net.
    while ((s.x - CENTER_X) * dir < 0 && w.puck.owner === 0) step(w, [input(dir, -0.15)]);
    if (w.puck.owner !== 0) continue;
    if (shotScores(w, aim, 0)) goals++;
  }
  return goals / shots;
}
