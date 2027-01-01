import { DUEL, LEVELS, SHOT, STEP } from '../data/tuning';
import { lineUp } from './match';
import type { Match } from './match';
import { CENTER_X, CENTER_Y, goalLineY, outward } from './rink';
import { NO_INPUT } from './types';
import type { Input, Side, World } from './types';
import { emit, random, resetPositions, step, touch } from './world';

/** One skater against the goalie, taking turns. The rest of a match works the same. */
export interface Duel {
  /** Whose shot it is, and which of their skaters takes it. */
  side: Side;
  shooter: number;
  /** How each side's shots have gone so far. */
  shots: [boolean[], boolean[]];
  /** How the last one ended. */
  how: 'goal' | 'save' | 'miss' | 'late' | 'back' | '';
  /** Whether the shot has been taken, and how long ago. */
  loose: number;
  /** The nearest to the net that the shooter has been. */
  near: number;
  /** What a computer shooter has in mind: how far out to let go, which way to go first, and whether to fake. */
  plan: { from: number; way: -1 | 1; fake: boolean };
  /** Seconds since a person last steered their goalie, and until they can dive again. */
  idle: number;
  rest: number;
  /** How quick each goalie is for this, and the rest of the time. */
  quick: [number, number];
  usual: [number, number];
  /** Buttons held last step, for the goalie. */
  held: boolean;
  /** For a single penalty shot: what to go back to. */
  award: { clock: number; arcade: boolean } | null;
}

const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** Turns a new match into a shootout. Side 0 shoots first. */
export function startDuel(m: Match): Match {
  m.duel = {
    side: 1, shooter: 0, shots: [[], []], how: '', loose: 0, near: Infinity, plan: { from: 80, way: 1, fake: false }, idle: 9, rest: 0, quick: [1, 1], usual: [1, 1], held: true, award: null,
  };
  m.world.arcade = false;
  ready(m);
  next(m, DUEL.opening);
  return m;
}

/** One free shot for somebody who was brought down, and then on with the match. */
export function penaltyShot(m: Match, shooter: number): void {
  const w = m.world;
  m.duel = {
    side: w.skaters[shooter]!.side, shooter, shots: [[], []], how: '', loose: 0, near: Infinity, plan: { from: 80, way: 1, fake: false }, idle: 9, rest: 0, quick: [1, 1], usual: [1, 1], held: true,
    award: { clock: m.clock, arcade: w.arcade },
  };
  w.arcade = false;
  ready(m);
  place(m, DUEL.opening);
}

function resume(m: Match): void {
  const w = m.world;
  const d = m.duel!;
  m.clock = d.award!.clock;
  w.arcade = d.award!.arcade;
  for (const g of w.goalies) Object.assign(g, { quick: d.usual[g.side], steer: null, dive: 0 });
  for (const s of w.skaters) s.out = 0;
  m.duel = null;
  lineUp(m);
}

/** Everyone can see one of these coming, so goalies are quicker than usual, unless somebody has to move them. */
function ready(m: Match): void {
  const d = m.duel!;
  for (const g of m.world.goalies) {
    d.usual[g.side] = g.quick;
    d.quick[g.side] = m.people[g.side] ? DUEL.idle : g.quick * DUEL.keen;
  }
}

/** Whether the first three shots each are over, and it is one more each until somebody wins. */
export const isSudden = (d: Duel): boolean => d.shots[0].length >= DUEL.shots && d.shots[1].length >= DUEL.shots;

/** Who has won, or -1 while it can still go either way. */
export function duelWinner(d: Duel): Side | -1 {
  const goals = d.shots.map((list) => list.filter(Boolean).length) as [number, number];
  const taken = d.shots.map((list) => list.length) as [number, number];
  // As in the real thing, it stops as soon as one side can't catch up.
  const last = Math.max(DUEL.shots, ...taken);
  for (const side of [0, 1] as const) {
    const foe = other(side);
    if (goals[side] > goals[foe] + last - taken[foe]) return side;
  }
  return -1;
}

/** Whoever is next. */
function next(m: Match, wait: number): void {
  const d = m.duel!;
  d.side = other(d.side);
  d.shooter = d.side * 3 + (d.shots[d.side].length % 3);
  place(m, wait);
}

/** Puts the shooter at centre ice, and everybody else on the bench. */
function place(m: Match, wait: number): void {
  const w = m.world;
  const d = m.duel!;
  d.loose = d.rest = 0;
  d.near = Infinity;
  d.idle = 9;
  d.held = true;
  for (const s of w.skaters) s.out = 0;
  resetPositions(w);
  for (const g of w.goalies) {
    g.quick = d.quick[g.side];
    g.steer = null;
    g.dive = 0;
  }
  const level = LEVELS[m.levels[d.side]];
  d.plan = { from: 62 + random(w) * 62, way: random(w) < 0.5 ? -1 : 1, fake: random(w) < 0.25 + level.aim * 0.7 };
  w.skaters.forEach((s, i) => {
    if (i === d.shooter) return;
    // Sitting out for as long as it takes.
    s.out = Infinity;
    s.x = -60;
    s.y = CENTER_Y + (s.side === 0 ? 67 : -67);
  });
  const me = w.skaters[d.shooter]!;
  me.x = CENTER_X;
  me.y = CENTER_Y + outward(other(d.side)) * 12;
  me.eager = false;
  me.lane = me.hold = 0;
  me.prevB1 = me.prevB2 = true;
  w.puck.x = CENTER_X;
  w.puck.y = CENTER_Y;
  w.puck.z = 0;
  w.puck.owner = d.shooter;
  touch(w, d.shooter);
  m.control = [-1, -1];
  if (m.people[d.side]) m.control[d.side] = d.shooter;
  m.clock = DUEL.time;
  w.phase = 'lineup';
  w.phaseTime = wait;
  w.events.length = 0;
}

export function stepDuel(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  const d = m.duel!;
  if (w.phase === 'over') {
    w.events.length = 0;
    return;
  }
  const me = w.skaters[d.shooter]!;
  if (w.phase === 'lineup') {
    w.events.length = 0;
    w.time += STEP;
    w.phaseTime -= STEP;
    // Held buttons don't count as a shot.
    const hands = players[d.side];
    [me.prevB1, me.prevB2] = [hands.b1 || hands.b2, hands.b1 || hands.b2];
    if (w.phaseTime > 0) return;
    w.phase = 'play';
    emit(w, 'drop', w.puck.x, w.puck.y, 1);
    return;
  }

  for (const input of m.inputs) Object.assign(input, NO_INPUT);
  const input = m.inputs[d.shooter]!;
  if (w.phase === 'play' && w.puck.owner === d.shooter) {
    if (m.people[d.side]) {
      Object.assign(input, players[d.side]);
      // There is nobody to pass to, so either button shoots.
      input.b2 ||= input.b1;
      input.b1 = false;
    } else rush(w, d, LEVELS[m.levels[d.side]].aim, input);
  } else if (m.people[d.side]) {
    input.x = players[d.side].x;
    input.y = players[d.side].y;
  }
  steer(m, players);
  const live = w.phase === 'play';
  step(w, m.inputs);
  // One go at it: no picking up a rebound.
  if (w.puck.owner < 0) me.lock = 1;
  guess(m);
  if (live) {
    m.clock = Math.max(0, m.clock - STEP);
    verdict(m);
    return;
  }
  if (w.phase === 'dead') w.phaseTime -= STEP;
  if (w.phaseTime > 0) return;
  if (d.award) return resume(m);
  if (duelWinner(d) < 0) return next(m, DUEL.wait);
  w.phase = 'over';
  w.phaseTime = 0;
}

/** Now and then the computer's goalie sees right through a shooter, and dives the way the puck is going. */
function guess(m: Match): void {
  const w = m.world;
  const net = other(m.duel!.side);
  const level = m.levels[net];
  if (m.people[net] || level === 'mate' || !w.events.some((e) => e.type === 'shot') || random(w) > DUEL.reads[level]) return;
  const p = w.puck;
  const g = w.goalies[net];
  const off = p.x + p.vx * Math.max(0, (g.y - p.y) / (p.vy || 1)) - g.x;
  g.hesitate = g.misread = 0;
  if (Math.abs(off) < 7) return;
  g.steer = 0;
  g.dive = Math.sign(off) * Math.min(DUEL.dive, Math.abs(off) / DUEL.leap);
}

/** Whether the shot is over, one way or the other. */
function verdict(m: Match): void {
  const w = m.world;
  const d = m.duel!;
  if (w.phase === 'goal') {
    d.shots[d.side].push(true);
    d.how = 'goal';
    return;
  }
  const p = w.puck;
  const net = other(d.side);
  const out = outward(net);
  const depth = (p.y - goalLineY(net)) * out;
  if (p.owner < 0) d.loose += STEP;
  const saved = p.heldBy >= 0 || w.events.some((e) => e.type === 'save');
  const gone = p.owner < 0 && d.loose > 0.05 && (p.vy * out > 0 || Math.hypot(p.vx, p.vy) < 45);
  // The shooter has to keep coming. A wobble while stopping or faking is fine.
  const s = w.skaters[d.shooter]!;
  const from = (s.y - goalLineY(net)) * out;
  d.near = Math.min(d.near, from);
  const back = p.owner === d.shooter && from > d.near + DUEL.slack;
  if (!saved && !gone && !back && depth > -3 && m.clock > 0) return;
  d.shots[d.side].push(false);
  d.how = saved ? 'save' : m.clock <= 0 ? 'late' : back ? 'back' : 'miss';
  s.charge = -1;
  if (p.owner >= 0) {
    p.owner = -1;
    if (m.clock <= 0) emit(w, 'horn', CENTER_X, CENTER_Y, 0.4);
    else if (back) emit(w, 'hold', s.x, s.y, 0.5);
  }
  p.passTo = -1;
  w.phase = 'dead';
  w.phaseTime = DUEL.after;
}

/** A person moves their goalie from side to side, and either button dives. Left alone, the goalie shuffles along with the puck. */
function steer(m: Match, players: readonly [Input, Input]): void {
  const d = m.duel!;
  const net = other(d.side);
  const g = m.world.goalies[net];
  if (!m.people[net]) return;
  const hands = players[net];
  const down = hands.b1 || hands.b2;
  d.rest = Math.max(0, d.rest - STEP);
  d.idle = Math.abs(hands.x) > 0.15 || down ? 0 : d.idle + STEP;
  if (down && !d.held && d.rest <= 0 && Math.abs(hands.x) > 0.15) {
    g.dive = Math.sign(hands.x) * DUEL.dive;
    d.rest = DUEL.dive + DUEL.getUp;
  }
  d.held = down;
  g.steer = d.idle > 0.6 ? null : d.rest > 0 && g.dive === 0 ? hands.x * 0.3 : hands.x;
}

/** The computer comes in on a curve, maybe fakes one way, and lets go. */
function rush(w: World, d: Duel, aim: number, input: Input): void {
  const me = w.skaters[d.shooter]!;
  const net = other(d.side);
  const line = goalLineY(net);
  const out = outward(net);
  const depth = (me.y - line) * out;
  const goalie = w.goalies[net];
  const { plan } = d;
  if (me.hold > 0) {
    me.hold -= STEP;
    input.x = me.lane;
    input.y = -out * 0.4;
    input.b2 = me.hold > 0;
    return;
  }
  // Out to one side first, then back across the front of the net.
  const wide = plan.way * (depth > 170 ? 74 : plan.fake ? -30 : 26);
  const [dx, dy] = [CENTER_X + wide - me.x, line + out * Math.max(20, plan.from - 45) - me.y];
  const far = Math.hypot(dx, dy) || 1;
  // Not flat out, so there is time to see it coming.
  input.x = (dx / far) * DUEL.pace;
  input.y = (dy / far) * DUEL.pace;
  if (depth > plan.from + 10) return;
  me.hold = SHOT.tapTime * 0.5 + random(w) * 0.22;
  const open = goalie.x > CENTER_X + 1 ? -1 : goalie.x < CENTER_X - 1 ? 1 : plan.way;
  me.lane = random(w) < 0.25 + aim ? open * (0.5 + random(w) * 0.5) : random(w) * 2 - 1;
  input.b2 = true;
}

