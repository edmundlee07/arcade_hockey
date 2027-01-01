import { BENCHES, NET, PUCK, RINK } from '../data/tuning';
import type { Side } from './types';

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export const CENTER_X = RINK.width / 2;
export const CENTER_Y = RINK.height / 2;

/** The y of the goal line that `side` defends. */
export const goalLineY = (side: Side): number =>
  side === 0 ? RINK.height - RINK.goalLine : RINK.goalLine;

/** Direction from a goal line out towards centre ice. */
export const outward = (side: Side): 1 | -1 => (side === 0 ? -1 : 1);

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Pushes a body out along a normal and bounces it. Returns impact speed. */
function bounce(b: Body, nx: number, ny: number, depth: number, restitution: number): number {
  b.x += nx * depth;
  b.y += ny * depth;
  const into = b.vx * nx + b.vy * ny;
  if (into >= 0) return 0;
  b.vx -= (1 + restitution) * into * nx;
  b.vy -= (1 + restitution) * into * ny;
  return -into;
}

/** Keeps a circle inside the rounded boards. Returns impact speed. */
export function collideBoards(b: Body, radius: number, restitution: number): number {
  const { boards, width, height, cornerRadius: r } = RINK;
  // Nearest point of the rectangle joining the four corner centres.
  const cx = clamp(b.x, boards + r, width - boards - r);
  const cy = clamp(b.y, boards + r, height - boards - r);
  const dx = b.x - cx;
  const dy = b.y - cy;
  const d = Math.hypot(dx, dy);
  const depth = d - (r - radius);
  if (depth <= 0) return 0;
  return bounce(b, -dx / d, -dy / d, depth, restitution);
}

function collideCircle(b: Body, radius: number, cx: number, cy: number, r: number, e: number): number {
  const dx = b.x - cx;
  const dy = b.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= radius + r || d === 0) return 0;
  return bounce(b, dx / d, dy / d, radius + r - d, e);
}

/** Circle against a thin wall from (ax, ay) to (bx, by). */
function collideWall(
  b: Body, radius: number, ax: number, ay: number, bx: number, by: number, e: number,
): number {
  const wx = bx - ax;
  const wy = by - ay;
  const t = clamp(((b.x - ax) * wx + (b.y - ay) * wy) / (wx * wx + wy * wy), 0, 1);
  return collideCircle(b, radius, ax + wx * t, ay + wy * t, 0.75, e);
}

/** The puck against a net: two posts, two side walls and the back. */
export function collideNet(b: Body, radius: number, side: Side, postE: number, netE: number) {
  const line = goalLineY(side);
  const back = line - outward(side) * NET.depth;
  const left = CENTER_X - NET.halfWidth;
  const right = CENTER_X + NET.halfWidth;
  let post = 0;
  post = Math.max(post, collideCircle(b, radius, left, line, NET.postRadius, postE));
  post = Math.max(post, collideCircle(b, radius, right, line, NET.postRadius, postE));
  let mesh = 0;
  mesh = Math.max(mesh, collideWall(b, radius, left, line, left, back, netE));
  mesh = Math.max(mesh, collideWall(b, radius, right, line, right, back, netE));
  mesh = Math.max(mesh, collideWall(b, radius, left, back, right, back, netE));
  return { post, mesh };
}

/** Skaters treat the whole net as a solid box. */
export function collideNetBox(b: Body, radius: number, side: Side): void {
  const line = goalLineY(side);
  const back = line - outward(side) * NET.depth;
  const x0 = CENTER_X - NET.halfWidth;
  const x1 = CENTER_X + NET.halfWidth;
  const y0 = Math.min(line, back);
  const y1 = Math.max(line, back);
  const px = clamp(b.x, x0, x1);
  const py = clamp(b.y, y0, y1);
  const dx = b.x - px;
  const dy = b.y - py;
  const d = Math.hypot(dx, dy);
  if (d >= radius) return;
  if (d > 0) {
    bounce(b, dx / d, dy / d, radius - d, 0);
    return;
  }
  // Centre is inside the box: leave by the nearest edge.
  const l = b.x - x0;
  const r = x1 - b.x;
  const t = b.y - y0;
  const u = y1 - b.y;
  const m = Math.min(l, r, t, u);
  if (m === l) bounce(b, -1, 0, l + radius, 0);
  else if (m === r) bounce(b, 1, 0, r + radius, 0);
  else if (m === t) bounce(b, 0, -1, t + radius, 0);
  else bounce(b, 0, 1, u + radius, 0);
}

/** True if moving from (x0,y0) to (x1,y1) takes the whole puck over the goal line, from the front. */
export function crossesGoal(x0: number, y0: number, x1: number, y1: number, side: Side): boolean {
  const out = outward(side);
  const line = goalLineY(side) - out * PUCK.radius;
  const before = (y0 - line) * out;
  const after = (y1 - line) * out;
  if (before < 0 || after >= 0) return false;
  const t = before / (before - after);
  const x = x0 + (x1 - x0) * t;
  return Math.abs(x - CENTER_X) < NET.halfWidth - NET.postRadius;
}

/** True if a point touches the sides or back of a net. */
export function touchesMesh(x: number, y: number, radius: number, side: Side): boolean {
  const probe = { x, y, vx: 0, vy: 0 };
  collideNet(probe, radius, side, 0, 0);
  return probe.x !== x || probe.y !== y;
}

/** Whether the boards here are low enough to step over, with no glass: by the benches on the left and the penalty boxes on the right. */
export const isOpen = (x: number, y: number): boolean => {
  const off = Math.abs(y - CENTER_Y);
  return x < CENTER_X ? Math.abs(off - BENCHES.across) < BENCHES.half : off < BENCHES.box + BENCHES.boxHalf;
};
