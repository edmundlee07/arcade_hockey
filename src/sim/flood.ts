import { FLOOD, RINK, STEP } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp, collideNetBox } from './rink';
import type { Input, World } from './types';
import { angleBetween, emit, random } from './world';

/** Cleaning the ice between periods: a slow machine, and patches of snow to drive over. */
export interface Flood {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  /** Seconds left to do it in. */
  time: number;
  patches: { x: number; y: number; done: boolean }[];
  /** Whether it is over, and so how it went is showing. */
  done: boolean;
  /** Set to give up. */
  skip: boolean;
  held: Pick<Input, 'b1' | 'b2'>;
}

/** Radius of the machine against the boards and the nets. */
const WIDE = 15;

export function createFlood(w: World): Flood {
  // Round in a wobbly loop, so that there is always another one in sight.
  const way = random(w) < 0.5 ? -1 : 1;
  const patches = Array.from({ length: FLOOD.patches }, (_, i) => {
    const a = ((i + 0.7) / (FLOOD.patches + 0.4)) * Math.PI * 2 * way + Math.PI / 2;
    const far = 0.78 + random(w) * 0.3;
    return { x: CENTER_X + Math.cos(a) * 138 * far, y: CENTER_Y + Math.sin(a) * 235 * far, done: false };
  });
  return { x: CENTER_X, y: CENTER_Y + 225, vx: 0, vy: 0, facing: way < 0 ? 0 : Math.PI, time: FLOOD.time, patches, done: false, skip: false, held: { b1: true, b2: true } };
}

/** How much of it is done, from 0 to 1. */
export const swept = (f: Flood): number => f.patches.filter((p) => p.done).length / f.patches.length;

/** Moves it on by one step. Button 1 gives up, and button 2 sounds the horn. */
export function stepFlood(w: World, f: Flood, input: Input): void {
  if (f.done) return;
  f.time -= STEP;
  const [b1, b2] = [input.b1 && !f.held.b1, input.b2 && !f.held.b2];
  f.held = { b1: input.b1, b2: input.b2 };
  // Nobody means to skip what they have only just seen.
  if (b1 && f.time < FLOOD.time - 0.5) f.skip = true;
  if (b2) emit(w, 'honk', f.x, f.y, 1);
  const steering = Math.hypot(input.x, input.y) > 0.15;
  if (steering) f.facing += clamp(angleBetween(f.facing, Math.atan2(input.y, input.x)), -FLOOD.turn * STEP, FLOOD.turn * STEP);
  const pace = steering ? FLOOD.speed : FLOOD.idle;
  const ease = Math.min(1, STEP * 4);
  f.vx += (Math.cos(f.facing) * pace - f.vx) * ease;
  f.vy += (Math.sin(f.facing) * pace - f.vy) * ease;
  f.x += f.vx * STEP;
  f.y += f.vy * STEP;
  // Along the boards rather than off them.
  const { boards, width, height, cornerRadius: r } = RINK;
  const [cx, cy] = [clamp(f.x, boards + r, width - boards - r), clamp(f.y, boards + r, height - boards - r)];
  const d = Math.hypot(f.x - cx, f.y - cy);
  if (d > r - WIDE) {
    f.x = cx + ((f.x - cx) / d) * (r - WIDE);
    f.y = cy + ((f.y - cy) / d) * (r - WIDE);
  }
  for (const side of [0, 1] as const) collideNetBox(f, WIDE, side);
  for (const p of f.patches) {
    if (p.done || Math.hypot(p.x - f.x, p.y - f.y) > FLOOD.patch + FLOOD.sweep) continue;
    p.done = true;
    emit(w, 'swept', p.x, p.y, swept(f));
  }
  if (f.skip || f.time <= 0 || swept(f) === 1) f.done = true;
}
