import { PASS, PUCK, SKATER, STEP } from '../data/tuning';
import { drag } from './quirks';
import { clamp, collideBoards, collideNet, crossesGoal } from './rink';
import type { Side, World } from './types';

/** The puck moves in smaller steps so a hard shot can't skip past a post. */
export const PUCK_SUBSTEPS = 6;

export interface Spot { x: number; y: number }
/** Where the puck would go, one spot for each step of the game, and what it would meet on the way. */
export interface Trace {
  spots: Spot[];
  /** Which of those are where it comes off the boards. */
  banks: number[];
  /** The net it would end up in, or -1. */
  net: Side | -1;
  /** The teammate who would get to it first, or -1, and at which spot. */
  mate: number;
  meet: number;
}

/** Follows the puck from where it is now as if nobody were in the way, just as `slide` moves it. */
export function trace(w: World, vx: number, vy: number): Trace {
  const p = { x: w.puck.x, y: w.puck.y, vx, vy };
  const out: Trace = { spots: [{ x: p.x, y: p.y }], banks: [], net: -1, mate: -1, meet: -1 };
  const keep = Math.exp(-(PUCK.drag + drag(w)) * STEP);
  const dt = STEP / PUCK_SUBSTEPS;
  for (let n = 1; n <= PASS.sight / STEP && out.net < 0; n++) {
    p.vx *= keep;
    p.vy *= keep;
    for (let i = 0; i < PUCK_SUBSTEPS && out.net < 0; i++) {
      const [x0, y0] = [p.x, p.y];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (collideBoards(p, PUCK.radius, w.boards.bounce) > 40 && out.banks.at(-1) !== n) out.banks.push(n);
      for (const side of [0, 1] as const) {
        collideNet(p, PUCK.radius, side, PUCK.postBounce, PUCK.netBounce);
        if (crossesGoal(x0, y0, p.x, p.y, side)) out.net = side;
      }
    }
    out.spots.push({ x: p.x, y: p.y });
  }
  return out;
}

/** What letting go of an aimed pass right now would do. */
export function aimed(w: World, index: number): Trace {
  const me = w.skaters[index]!;
  const out = trace(w, Math.cos(me.aimAt) * PASS.speed, Math.sin(me.aimAt) * PASS.speed);
  const top = (SKATER.accel / SKATER.drag) * PASS.run;
  for (let n = Math.round(PASS.soonest / STEP); n < out.spots.length && out.mate < 0; n++) {
    const { x, y } = out.spots[n]!;
    const t = n * STEP;
    let nearest = Infinity;
    w.skaters.forEach((mate, i) => {
      if (i === index || mate.side !== me.side || mate.out > 0 || mate.down > 0) return;
      // Carrying on as they are, and then however far they can get.
      const on = Math.min(t, 0.4);
      const far = Math.hypot(mate.x + mate.vx * on - x, mate.y + mate.vy * on - y) - clamp(t - PASS.react, 0, PASS.chase) * top;
      if (far < PASS.reach && far < nearest) {
        nearest = far;
        out.mate = i;
        out.meet = n;
      }
    });
  }
  return out;
}
