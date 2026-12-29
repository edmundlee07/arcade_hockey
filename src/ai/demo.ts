import { CENTER_X, goalLineY } from '../sim/rink';
import type { Input, World } from '../sim/types';

/**
 * Plays the practice rink by itself behind the title screen: fetch the puck,
 * cut across the net, shoot. Also a way to see the game run on a phone.
 */
export function demoInput(w: World, out: Input): void {
  const s = w.skaters[0]!;
  const p = w.puck;
  out.x = out.y = 0;
  out.b1 = out.b2 = false;
  if (w.phase !== 'play') return;

  if (p.owner !== 0) {
    if (p.heldBy >= 0) return;
    steer(p.x + p.vx * 0.2, p.y + p.vy * 0.2);
    return;
  }
  const depth = s.y - goalLineY(1);
  const side = Math.floor(w.time / 9) % 2 === 0 ? 1 : -1;
  if (depth > 105) {
    steer(CENTER_X + side * 75, goalLineY(1) + 95);
    return;
  }
  // Cut across, and let go once past the middle.
  out.x = -side;
  out.y = depth > 60 ? -0.4 : depth < 40 ? 0.5 : 0;
  const crossed = (s.x - CENTER_X) * side < 14;
  out.b2 = !crossed;

  function steer(x: number, y: number): void {
    const dx = x - s.x;
    const dy = y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    out.x = dx / d;
    out.y = dy / d;
  }
}
