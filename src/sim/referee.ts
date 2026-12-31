import { bulk, REFEREE, RINK, STEP } from '../data/tuning';
import type { Match } from './match';
import { CENTER_X, CENTER_Y, clamp, collideBoards, collideNetBox, goalLineY, outward } from './rink';
import type { Referee, Side, World } from './types';
import { angleBetween } from './world';

/**
 * The referee drops the puck, follows the play from beside the boards, and
 * signals what has happened. They only ever watch: nobody can bump into them and
 * no puck comes off them, so a match goes the same way with or without one.
 */

/** What the referee is signalling. `Safe` is both arms swept out wide: no goal, or a fair hit. `Arm` is a hand in the air, for trouble on the way. */
export const Call = { None: 0, Drop: 1, Goal: 2, Safe: 3, Arm: 4 } as const;

export const NO_REFEREE: Readonly<Referee> = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: 0, call: Call.None, time: 0, wall: 1 };

const other = (s: Side): Side => (s === 0 ? 1 : 0);

function signal(r: Referee, call: number): void {
  if (r.call === call) return;
  r.call = call;
  r.time = 0;
}

/** Puts them somewhere, standing still. */
function stand(r: Referee, x: number, y: number, facing: number): void {
  Object.assign(r, { x, y, facing, vx: 0, vy: 0, z: 0, vz: 0 });
}

/** Moves the referee on by one step, after everything else has moved. */
export function stepReferee(m: Match): void {
  const w = m.world;
  const { ref: r, puck: p } = w;
  if (!r.on) return;
  r.time += STEP;
  if (m.duel) {
    // Beside the net being shot at, on the line.
    const net = other(m.duel.side);
    const [x, y] = [CENTER_X + REFEREE.beside * bulk, goalLineY(net) + outward(net) * 5];
    if (w.phase === 'lineup') {
      stand(r, x, y, Math.PI);
      return signal(r, Call.None);
    }
    signal(r, w.phase === 'goal' ? Call.Goal : w.phase === 'dead' && m.duel.how !== 'goal' ? Call.Safe : w.phase === 'over' ? r.call : Call.None);
    return skateTo(w, x, y, w.phase === 'goal' ? CENTER_X : p.x, w.phase === 'goal' ? y : p.y);
  }
  switch (w.phase) {
    case 'lineup':
      // Bent over the dot, with the puck in one hand. This side faces the close-up camera, and isn't behind the score box.
      r.wall = 1;
      stand(r, CENTER_X + r.wall * REFEREE.reach * bulk, CENTER_Y, r.wall < 0 ? 0 : Math.PI);
      return signal(r, Call.Drop);
    case 'drop':
      return;
    case 'goal': {
      const net: Side = p.y < CENTER_Y ? 1 : 0;
      const side = r.x < CENTER_X ? -1 : 1;
      signal(r, Call.Goal);
      const y = goalLineY(net) + outward(net) * 20;
      return skateTo(w, CENTER_X + side * (REFEREE.beside + 6) * bulk, y, CENTER_X, goalLineY(net));
    }
    case 'play':
      follow(m);
      return;
    case 'fight':
      // Shown next to the fighters. See `addFight`.
      return signal(r, Call.None);
    default:
      signal(r, Call.None);
      skateTo(w, RINK.width - REFEREE.room, CENTER_Y, CENTER_X, CENTER_Y);
  }
}

/** Behind the play and out by the boards, changing sides only when there is nobody to cut across. */
function follow(m: Match): void {
  const w = m.world;
  const { ref: r, puck: p } = w;
  for (const e of w.events) {
    if (e.type === 'post' || (e.type === 'hit' && e.power > REFEREE.big)) signal(r, Call.Safe);
  }
  if (m.brewing) signal(r, Call.Arm);
  else if (r.call !== Call.None && r.time > (r.call === Call.Safe ? REFEREE.safe : REFEREE.after)) signal(r, Call.None);

  if ((p.x - CENTER_X) * r.wall > 110 && Math.abs(p.y - r.y) > 190) r.wall = -r.wall as 1 | -1;
  const off = CENTER_Y - p.y;
  const y = p.y + Math.sign(off) * REFEREE.behind * Math.min(1, Math.abs(off) / 150);
  const x = r.wall < 0 ? REFEREE.room : RINK.width - REFEREE.room;
  // Not off the dot itself: they have only just let go of it.
  if (r.call !== Call.None || r.time > 1) hop(w);
  skateTo(w, x, clamp(y, REFEREE.end, RINK.height - REFEREE.end), p.x, p.y);
}

/** Over a loose puck that is coming at their skates. */
function hop(w: World): void {
  const { ref: r, puck: p } = w;
  if (r.z > 0 || p.owner >= 0 || p.heldBy >= 0) return;
  const [dx, dy, speed] = [r.x - p.x, r.y - p.y, Math.hypot(p.vx, p.vy)];
  const d = Math.hypot(dx, dy);
  if (speed < 90 || d > speed * 0.3 || d > 70 * bulk || p.vx * dx + p.vy * dy < 0.6 * speed * d) return;
  r.vz = REFEREE.jump;
}

/** Skates towards a place while watching another, and gives way to everybody. */
function skateTo(w: World, x: number, y: number, seeX: number, seeY: number): void {
  const r = w.ref;
  const [dx, dy] = [x - r.x, y - r.y];
  const far = Math.hypot(dx, dy);
  const pace = far < 10 ? 0 : Math.min(REFEREE.speed, far * 2.2) / far;
  let [vx, vy] = [dx * pace, dy * pace];
  const avoid = (bx: number, by: number, room: number) => {
    const [ax, ay] = [r.x - bx, r.y - by];
    const d = Math.hypot(ax, ay) || 1;
    if (d >= room) return;
    vx += (ax / d) * (room - d) * 6;
    vy += (ay / d) * (room - d) * 6;
  };
  avoid(w.puck.x, w.puck.y, REFEREE.clear * bulk);
  for (const s of w.skaters) if (s.out <= 0) avoid(s.x + s.vx * 0.15, s.y + s.vy * 0.15, REFEREE.clear * 0.8 * bulk);
  const over = Math.max(1, Math.hypot(vx, vy) / (REFEREE.speed * 1.25));
  const ease = 1 - Math.exp(-REFEREE.push * STEP);
  r.vx += (vx / over - r.vx) * ease;
  r.vy += (vy / over - r.vy) * ease;
  r.x += r.vx * STEP;
  r.y += r.vy * STEP;
  // Whoever gets here anyway goes first.
  for (const s of w.skaters) if (s.out <= 0) giveWay(r, s.x, s.y);
  for (const g of w.goalies) if (!g.gone) giveWay(r, g.x, g.y);
  collideBoards(r, REFEREE.radius, 0);
  for (const side of [0, 1] as const) collideNetBox(r, REFEREE.radius, side);

  r.vz -= REFEREE.gravity * STEP;
  r.z = Math.max(0, r.z + r.vz * STEP);
  if (r.z === 0) r.vz = 0;

  // Eyes on the play, going backwards if need be, unless there is a long way to go. An arm is
  // always pointing right at the net.
  const speed = Math.hypot(r.vx, r.vy);
  const see = Math.atan2(seeY - r.y, seeX - r.x);
  const way = Math.atan2(r.vy, r.vx);
  const ahead = speed > 70 && r.call !== Call.Goal && Math.abs(angleBetween(see, way)) < (Math.abs(angleBetween(r.facing, way)) < 0.6 ? 2 : 1.6);
  const turn = angleBetween(r.facing, ahead ? way : see);
  r.facing += clamp(turn, -REFEREE.turn * STEP, REFEREE.turn * STEP);
}

function giveWay(r: Referee, x: number, y: number): void {
  const [dx, dy] = [r.x - x, r.y - y];
  const d = Math.hypot(dx, dy) || 1;
  const room = REFEREE.radius * 2 * bulk;
  if (d >= room) return;
  r.x += (dx / d) * (room - d);
  r.y += (dy / d) * (room - d);
}
