import { bulk, NET, PENALTY, RINK, SKATER, STEP } from '../data/tuning';
import type { Match } from './match';
import { lineUp, isOvertime } from './match';
import { clamp, goalLineY, outward } from './rink';
import { penaltyShot } from './shootout';
import { NO_INPUT } from './types';
import type { FoulKind, Side, World } from './types';
import { active, emit, random, step } from './world';

/**
 * Penalties. They come from the two buttons everybody already has: hitting
 * somebody who doesn't have the puck, hitting somebody from behind into the
 * boards, or poking at a puck carrier's skates. They are only ever called in
 * proper rinks, and never more than one a side each period.
 */

/** One that has been seen. Play goes on until whoever did it has the puck. */
export interface Foul {
  kind: FoulKind;
  by: number;
  on: number;
  /** Seconds since. */
  age: number;
  /** Whether it stopped somebody who was in alone, and is worth a free shot. */
  alone: boolean;
}

const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** What is wrong with a hit, if anything. `nx, ny` is which way it goes. Has to be asked before anybody falls over. */
export function wrongWith(w: World, on: number, nx: number, ny: number): FoulKind | undefined {
  const s = w.skaters[on]!;
  const p = w.puck;
  const behind = Math.cos(s.facing) * nx + Math.sin(s.facing) * ny > Math.cos(PENALTY.behind);
  if (behind && nearBoards(s.x + nx * PENALTY.boards * bulk, s.y + ny * PENALTY.boards * bulk)) return 'boarding';
  // Anybody who has just let go of it, is about to get it, or is right beside it, is fair game.
  const near = p.owner === on || p.passTo === on || s.since < PENALTY.since || Math.hypot(p.x - s.x, p.y - s.y) < PENALTY.away * bulk;
  return near ? undefined : 'interference';
}

/** Whether a point is past the boards. */
function nearBoards(x: number, y: number): boolean {
  const { boards, width, height, cornerRadius: r } = RINK;
  return Math.hypot(x - clamp(x, boards + r, width - boards - r), y - clamp(y, boards + r, height - boards - r)) > r;
}

/** Sets how strict they are with each side. 0 lets a trip go, so nobody falls over one. 1 is a warning, and 2 a penalty. */
function mind(m: Match): void {
  const w = m.world;
  const open = m.strict && !m.foul && !m.brewing && m.empty < 0 && !isOvertime(m) && m.clock > PENALTY.until
    && w.phase === 'play' && w.skaters.every((s) => s.out <= 0);
  for (const side of [0, 1] as const) {
    w.strict[side] = !open || m.calls[side] >= PENALTY.perPeriod ? 0 : m.warned[side] ? 2 : 1;
  }
}

/** Looks at what has just happened. Comes after everything else in a step of play. */
export function judge(m: Match): void {
  const w = m.world;
  if (!m.strict) return;
  if (m.serving >= 0 && w.skaters[m.serving]!.out <= 0) m.serving = -1;
  const goal = w.events.find((e) => e.type === 'goal');
  if (goal) return scored(m, goal.side!);
  if (w.phase !== 'play') return;
  for (const e of w.events) {
    if ((e.type === 'hit' || e.type === 'trip') && e.foul && e.by !== undefined && e.on !== undefined) see(m, e.foul, e.by, e.on, e.type === 'trip' && e.alone === true);
  }
  mind(m);
  const { foul: f } = m;
  if (!f) return;
  f.age += STEP;
  const { side } = w.skaters[f.by]!;
  const { owner, heldBy } = w.puck;
  const theirs = heldBy === side || w.skaters[owner]?.side === side;
  if ((theirs && f.age > PENALTY.least) || f.age > PENALTY.most) blow(m);
}

/** The referee has seen it. Whether anything comes of it is another matter. */
function see(m: Match, kind: FoulKind, by: number, on: number, alone: boolean): void {
  const w = m.world;
  const { side } = w.skaters[by]!;
  const strict = w.strict[side];
  // It is never your teammates' fault: only what you do yourself counts.
  if (!strict || m.foul || m.brewing || (m.people[side] && m.control[side] !== by)) return;
  if (kind !== 'tripping' && random(w) > PENALTY.sees) return;
  const s = w.skaters[by]!;
  if (strict === 1) {
    m.warned[side] = true;
    return emit(w, 'warning', s.x, s.y, 1, side, by, on, kind);
  }
  m.foul = { kind, by, on, age: 0, alone };
  m.calls[side]++;
  emit(w, 'delayed', s.x, s.y, 1, side, by, on, kind);
}

/** A goal is worth more than a penalty, and lets out anybody already serving one. */
function scored(m: Match, by: Side): void {
  const w = m.world;
  m.foul = null;
  w.strict[0] = w.strict[1] = 0;
  const sent = w.skaters[m.serving];
  if (!sent || sent.side === by) return;
  sent.out = STEP;
  m.serving = -1;
}

/** Play stops. */
function blow(m: Match): void {
  const w = m.world;
  const f = m.foul!;
  w.strict[0] = w.strict[1] = 0;
  w.phase = 'whistle';
  w.phaseTime = PENALTY.stop;
  Object.assign(w.puck, { owner: -1, heldBy: -1, passTo: -1, shot: false });
  w.puck.vx *= 0.3;
  w.puck.vy *= 0.3;
  for (const g of w.goalies) g.holding = 0;
  const s = w.skaters[f.by]!;
  emit(w, 'penalty', s.x, s.y, 1, s.side, f.by, f.on, f.kind);
  w.events.at(-1)!.alone = f.alone;
}

/** Everybody glides to a stop while it is explained, and then somebody goes to the box. */
export function stepWhistle(m: Match): void {
  const w = m.world;
  for (const input of m.inputs) Object.assign(input, NO_INPUT);
  step(w, m.inputs);
  w.phaseTime -= STEP;
  if (w.phaseTime <= 0) serve(m);
}

function serve(m: Match): void {
  const f = m.foul!;
  m.foul = null;
  if (f.alone) return penaltyShot(m, f.on);
  sit(m, f.by);
  lineUp(m);
}

function sit(m: Match, who: number): void {
  m.world.skaters[who]!.out = PENALTY.time;
  m.serving = who;
}

/** The horn went first: it is served at the start of the next period. */
export function carryOver(m: Match): void {
  if (m.foul) sit(m, m.foul.by);
  m.foul = null;
  m.calls = [0, 0];
}

/** Whether somebody has nobody but the goalie in front of them. */
export function isAlone(w: World, index: number): boolean {
  const me = w.skaters[index]!;
  const net = other(me.side);
  const [line, out] = [goalLineY(net), outward(net)];
  const depth = (me.y - line) * out;
  if (depth < 20 || depth > PENALTY.alone || w.goalies[net].gone) return false;
  return w.skaters.every((s) => s.side === me.side || !active(s) || (s.y - line) * out > depth - SKATER.radius || Math.abs(s.x - me.x) > NET.halfWidth * 5);
}
