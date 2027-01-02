import { BENCHES, bulk, DUEL, GOAL_PAUSE, GOALIE, GOLDEN, HAT_PAUSE, HOT, NET, PASS, PENALTY, PUCK, RINK, SHOT, SKATER, STEP, STICK } from '../data/tuning';
import { aimed, PUCK_SUBSTEPS } from './aim';
import {
  CENTER_X, CENTER_Y, clamp, collideBoards, collideNet, collideNetBox, crossesGoal, goalLineY,
  outward, touchesMesh,
} from './rink';
import { drag, NO_DOG, NO_OCTOPUS } from './quirks';
import { isAlone, wrongWith } from './penalties';
import { NO_REFEREE } from './referee';
import { NO_INPUT } from './types';
import type { EventType, FoulKind, Goalie, Input, Side, Skater, World } from './types';

const SIDES: readonly Side[] = [0, 1];
const TRAIL_LENGTH = Math.round(GOALIE.reaction / STEP);

/** On the ice and on their feet. */
export const active = (s: Skater): boolean => s.out <= 0 && s.down <= 0;

const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** Where the benches are: the gate in the boards, the seats behind it, and how fast a goalie gets there. */
const BENCH = { door: RINK.boards + 14, x: -20, pace: 215 };
export const benchY = (side: Side): number => CENTER_Y + (side === 0 ? BENCHES.across : -BENCHES.across);
/** A goal from further out than this is one the goalie would like back. */
const SOFT = 78;

export function makeSkater(side: Side): Skater {
  return {
    side, x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, facing: side === 0 ? -Math.PI / 2 : Math.PI / 2,
    burst: 0, burstWait: 0, charge: -1, aim: -1, aimAt: 0, poke: 0, lock: 0, swing: 0, safe: 0, ready: 0, down: 0, guard: 0, out: 0, speed: 1, eager: false, shot: 1, might: 1, lane: 0, hold: 0,
    fumble: 0, wild: 0, saw: -1, late: 0, lost: 0, mad: 0, foe: -1, since: 9, won: 0, prevB1: false, prevB2: false, prevB3: false,
  };
}

function makeGoalie(side: Side): Goalie {
  return { side, x: CENTER_X, y: goalLineY(side) + outward(side) * GOALIE.out, vx: 0, holding: 0, hesitate: 0, misread: 0, quick: 1, sway: 0, swayTo: 0, saving: 0, steer: null, dive: 0, gone: false };
}

/** `sides` lists which side each skater plays for. */
export function createWorld(sides: readonly Side[], seed = 1): World {
  const w: World = {
    time: 0, phase: 'play', phaseTime: 0, score: [0, 0], shots: [0, 0],
    chain: [], last: [-1, -1], goal: { by: -1, assists: [], soft: false, empty: false, worth: 1, lit: false }, tally: sides.map(() => 0), helps: sides.map(() => 0),
    skaters: sides.map(makeSkater),
    goalies: [makeGoalie(0), makeGoalie(1)],
    puck: { x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, z: 0, vz: 0, owner: -1, heldBy: -1, passTo: -1, led: 0, meetX: 0, meetY: 0, shot: false, stopped: false, far: 0 },
    trail: [], seed: seed >>> 0, boards: { bounce: PUCK.boardBounce, rough: 0 }, events: [],
    goals: [0, 0], arcade: false, strict: [0, 0], hot: -1, streak: { by: -1, count: 0 }, golden: false,
    quirk: null, cracks: [], over: -1, dog: { ...NO_DOG }, ref: { ...NO_REFEREE }, squall: { wait: 0, left: 0, thick: 0, way: 1 },
    octopi: [0, 1, 2].map(() => ({ ...NO_OCTOPUS })), thrown: 0, panes: [], flying: null,
  };
  resetPositions(w);
  return w;
}

/** Everyone back to centre ice, with a loose puck on the dot. */
export function resetPositions(w: World): void {
  w.phase = 'play';
  w.phaseTime = 0;
  for (const s of w.skaters) {
    const held = { prevB1: s.prevB1, prevB2: s.prevB2, prevB3: s.prevB3, speed: s.speed, eager: s.eager, lane: s.lane, out: s.out, shot: s.shot, might: s.might, fumble: s.fumble, wild: s.wild, mad: s.mad, foe: s.foe };
    Object.assign(s, makeSkater(s.side), held);
    s.y = CENTER_Y + (s.side === 0 ? 34 : -34);
  }
  for (const g of w.goalies) Object.assign(g, makeGoalie(g.side), { quick: g.quick });
  Object.assign(w.puck, { x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, z: 14, vz: 0, owner: -1, heldBy: -1, passTo: -1, led: 0, meetX: 0, meetY: 0, shot: false, stopped: false, far: 0 });
  w.chain = [];
  w.last = [-1, -1];
  w.trail = Array.from({ length: TRAIL_LENGTH }, () => ({ x: CENTER_X, y: CENTER_Y }));
  emit(w, 'faceoff', CENTER_X, CENTER_Y, 0);
}

/** Random number from 0 to 1 (mulberry32), kept in the world for replays. */
export function random(w: World): number {
  w.seed = (w.seed + 0x6d2b79f5) >>> 0;
  let t = w.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function emit(
  w: World, type: EventType, x: number, y: number, power: number, side?: Side, by?: number, on?: number, foul?: FoulKind,
): void {
  w.events.push({ type, x, y, power: clamp(power, 0, 1), side, by, on, foul });
}

export const angleBetween = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

/** Advances the game by one step of 1/60 second. */
export function step(w: World, inputs: readonly Input[]): void {
  w.events.length = 0;
  w.time += STEP;

  for (let i = 0; i < w.skaters.length; i++) stepSkater(w, i, inputs[i] ?? NO_INPUT);
  bumpSkaters(w);

  // Reuse the oldest entry so nothing is allocated during play.
  const seen = w.trail.shift()!;
  for (const g of w.goalies) stepGoalie(w, g, seen);
  seen.x = w.puck.x;
  seen.y = w.puck.y;
  w.trail.push(seen);

  stepPuck(w);

  if (w.phase === 'goal') {
    w.phaseTime -= STEP;
    // On the practice rink the puck simply comes back. A match decides for itself.
    if (w.phaseTime <= 0 && w.skaters.length === 1) resetPositions(w);
  }
}

function stepSkater(w: World, index: number, input: Input): void {
  const s = w.skaters[index]!;
  if (s.out > 0) {
    s.out -= STEP;
    if (s.out > 0) return;
    // Out of the penalty box and straight back into play.
    s.out = 0;
    s.x = RINK.width - RINK.boards - SKATER.radius - 2;
    s.y = CENTER_Y + (s.side === 0 ? 37 : -37);
    s.vx = s.vy = 0;
    s.facing = Math.PI;
    emit(w, 'return', s.x, s.y, 0.5, s.side);
  }
  s.guard = Math.max(0, s.guard - STEP);
  if (s.down > 0) {
    s.down -= STEP;
    if (s.down <= 0) {
      s.down = 0;
      s.guard = SKATER.upGuard;
    }
    input = NO_INPUT;
  }
  const puck = w.puck;
  const has = puck.owner === index;
  s.since = has ? 0 : s.since + STEP;
  const press1 = input.b1 && !s.prevB1;
  const press2 = input.b2 && !s.prevB2;
  s.prevB1 = input.b1;
  s.prevB2 = input.b2;

  s.burst = Math.max(0, s.burst - STEP);
  s.burstWait = Math.max(0, s.burstWait - STEP);
  s.poke = Math.max(0, s.poke - STEP);
  s.lock = Math.max(0, s.lock - STEP);
  s.swing = Math.max(0, s.swing - STEP);
  s.safe = Math.max(0, s.safe - STEP);
  s.ready = Math.max(0, s.ready - STEP);
  s.won = Math.max(0, s.won - STEP);
  if (!has || w.phase !== 'play') s.aim = -1;
  const receiving = puck.passTo === index && puck.owner < 0;
  if (!receiving && !has) s.ready = 0;

  const len = Math.hypot(input.x, input.y);
  const moving = len > 0.15;
  // Diagonals are no faster than straight lines.
  const dx = moving ? input.x / Math.max(1, len) : 0;
  const dy = moving ? input.y / Math.max(1, len) : 0;

  if (has && s.ready > 0) {
    // The pass has arrived with the stick already coming down.
    s.ready = 0;
    s.charge = -1;
    shoot(w, s, input, true);
  } else if (has) {
    // A check that lands a moment too late isn't a shot.
    if (press2 && !(s.eager && s.won > 0)) {
      s.charge = 0;
      s.aim = -1;
    }
    else if (s.charge >= 0 && input.b2) s.charge = Math.min(SHOT.chargeTime, s.charge + STEP);
    if (s.charge >= 0 && !input.b2) shoot(w, s, input, false);
    else if (press1 && !s.eager) pass(w, index, moving ? Math.atan2(dy, dx) : s.facing);
    else if (press1) {
      // A person's pass waits to see whether it is a tap or is being aimed.
      s.charge = -1;
      s.aim = 0;
      s.aimAt = moving ? Math.atan2(dy, dx) : s.facing;
    } else if (s.aim >= 0) takeAim(w, index, input.b1, moving ? Math.atan2(dy, dx) : null);
  } else {
    s.charge = -1;
    if (press1) {
      s.poke = STICK.pokeTime;
      if (!poke(w, s, STICK.pokeChance)) catchSkates(w, index);
    }
    if (s.eager) poke(w, s, STICK.stealRate * STEP);
    if (press2 && receiving) s.ready = SHOT.oneTimerWindow;
    else if (press2 && s.burstWait === 0) {
      s.burst = SKATER.burstTime;
      s.burstWait = SKATER.burstTime + SKATER.burstCooldown;
      if (moving) {
        // Burst goes where you point, not where you were drifting.
        const speed = Math.max(Math.hypot(s.vx, s.vy), (SKATER.accel / SKATER.drag) * 0.9);
        s.vx = dx * speed;
        s.vy = dy * speed;
      }
      emit(w, 'burst', s.x, s.y, 1);
    }
  }

  let push = SKATER.accel * s.speed;
  if (w.hot === index) push *= HOT.speed;
  if (s.down > 0) push = 0;
  if (puck.owner === index) push *= SKATER.withPuck;
  if (s.charge > SHOT.tapTime || s.ready > 0) push *= SKATER.charging;
  if (s.burst > 0) push *= SKATER.burstSpeed;
  const aiming = s.aim > PASS.tap && puck.owner === index;
  if (aiming) s.facing += clamp(angleBetween(s.facing, s.aimAt), -SKATER.turnRate * 0.5 * STEP, SKATER.turnRate * 0.5 * STEP);
  else if (moving) {
    if (s.vx * dx + s.vy * dy < 0) push *= SKATER.brakeBoost;
    s.vx += dx * push * STEP;
    s.vy += dy * push * STEP;
    const want = Math.atan2(dy, dx);
    const turn = angleBetween(s.facing, want);
    s.facing += clamp(turn, -SKATER.turnRate * STEP, SKATER.turnRate * STEP);
  }
  const keep = Math.exp(-(aiming ? PASS.glide : moving ? SKATER.drag : SKATER.glideDrag) * STEP);
  s.vx *= keep;
  s.vy *= keep;
  s.x += s.vx * STEP;
  s.y += s.vy * STEP;

  collideBoards(s, SKATER.radius, SKATER.boardBounce);
  for (const side of SIDES) collideNetBox(s, SKATER.radius, side);
  for (const g of w.goalies) {
    if (g.gone) continue;
    const gx = s.x - clamp(s.x, g.x - GOALIE.halfWidth + GOALIE.radius, g.x + GOALIE.halfWidth - GOALIE.radius);
    const gy = s.y - g.y;
    const d = Math.hypot(gx, gy);
    const min = SKATER.radius + GOALIE.radius;
    if (d < min && d > 0) {
      s.x += (gx / d) * (min - d);
      s.y += (gy / d) * (min - d);
    }
  }
}

function release(w: World, s: Skater, angle: number, speed: number): void {
  const p = w.puck;
  p.owner = -1;
  p.passTo = -1;
  p.led = 0;
  p.vx = Math.cos(angle) * speed + s.vx * SHOT.carry;
  p.vy = Math.sin(angle) * speed + s.vy * SHOT.carry;
  s.lock = STICK.releaseLock;
  s.swing = 0.22;
}

/** The pass button is being held, or has just been let go. `want` is the direction held, if any. */
function takeAim(w: World, index: number, held: boolean, want: number | null): void {
  const s = w.skaters[index]!;
  const tap = s.aim < PASS.tap;
  if (want !== null) {
    // Straight there at first, and after that it swings round, so that it can stop anywhere in between.
    const turn = angleBetween(s.aimAt, want);
    s.aimAt += tap ? turn : clamp(turn * PASS.ease, -PASS.turn, PASS.turn) * STEP;
  }
  if (held) {
    s.aim += STEP;
    return;
  }
  if (tap) return pass(w, index, s.aimAt);
  const { spots, net, mate, meet } = aimed(w, index);
  const { vx, vy } = s;
  // Exactly along the line that was shown.
  s.vx = s.vy = 0;
  release(w, s, s.aimAt, PASS.speed);
  [s.vx, s.vy] = [vx, vy];
  s.aim = -1;
  const p = w.puck;
  if (mate >= 0) {
    p.passTo = mate;
    p.led = meet * STEP;
    ({ x: p.meetX, y: p.meetY } = spots[meet]!);
  } else if (net === other(s.side)) {
    // Straight at the net is a shot, whatever anybody calls it.
    p.shot = true;
    p.stopped = false;
    p.far = Math.hypot(p.x - CENTER_X, p.y - goalLineY(net));
    unsettle(w, 0);
  }
  emit(w, 'pass', p.x, p.y, 0.6);
}

/** How badly each goalie reads the shot that has just been taken. */
function unsettle(w: World, more: number): void {
  for (const g of w.goalies) {
    g.hesitate = random(w) * GOALIE.hesitation + more;
    g.misread = (random(w) + random(w) - 1) * GOALIE.misread;
  }
}

/** Passes to the teammate nearest the direction held, leading their run. */
function pass(w: World, index: number, direction: number): void {
  const s = w.skaters[index]!;
  const p = w.puck;
  let best = -1;
  let bestCost = Infinity;
  w.skaters.forEach((mate, i) => {
    if (i === index || mate.side !== s.side || !active(mate)) return;
    const off = Math.abs(angleBetween(direction, Math.atan2(mate.y - s.y, mate.x - s.x)));
    const cost = off + Math.hypot(mate.x - s.x, mate.y - s.y) / 500;
    if (cost < bestCost) {
      best = i;
      bestCost = cost;
    }
  });
  s.charge = s.aim = -1;
  if (best < 0) {
    release(w, s, s.facing, SHOT.passSpeed);
  } else {
    const mate = w.skaters[best]!;
    const d = Math.hypot(mate.x - p.x, mate.y - p.y);
    const speed = clamp(SHOT.passSpeed + d * 0.45, SHOT.passSpeed, SHOT.passMax);
    const t = (d / speed) * 0.85;
    const margin = RINK.boards + 12;
    const tx = clamp(mate.x + mate.vx * t, margin, RINK.width - margin);
    const ty = clamp(mate.y + mate.vy * t, margin, RINK.height - margin);
    const { vx, vy } = s;
    s.vx = s.vy = 0;
    const off = s.wild ? (random(w) + random(w) - 1) * s.wild : 0;
    release(w, s, Math.atan2(ty - p.y, tx - p.x) + off, speed);
    s.vx = vx;
    s.vy = vy;
    p.passTo = best;
  }
  emit(w, 'pass', w.puck.x, w.puck.y, 0.4);
}

/** Tries to knock the puck off an opponent's stick. True if it works. */
function poke(w: World, s: Skater, chance: number): boolean {
  const p = w.puck;
  if (p.owner < 0) return false;
  const carrier = w.skaters[p.owner]!;
  if (carrier.side === s.side || carrier.safe > 0 || w.phase !== 'play') return false;
  const sx = s.x + Math.cos(s.facing) * STICK.reach * 0.7;
  const sy = s.y + Math.sin(s.facing) * STICK.reach * 0.7;
  const d = Math.min(Math.hypot(p.x - sx, p.y - sy), Math.hypot(p.x - s.x, p.y - s.y));
  if (d > STICK.pickup + STICK.pokeBonus * 0.5 || random(w) > chance) return false;
  knockLoose(w, carrier, Math.atan2(p.y - s.y, p.x - s.x) + (random(w) - 0.5), 110);
  emit(w, 'steal', p.x, p.y, 0.5);
  return true;
}

/** Reaching for the puck from behind may find a pair of skates instead. */
function catchSkates(w: World, index: number): void {
  const s = w.skaters[index]!;
  const on = w.puck.owner;
  const strict = w.strict[s.side];
  if (!strict || on < 0) return;
  const carrier = w.skaters[on]!;
  if (carrier.side === s.side) return;
  const [dx, dy] = [carrier.x - s.x, carrier.y - s.y];
  const d = Math.hypot(dx, dy) || 1;
  if (d > PENALTY.reach * bulk || (Math.cos(carrier.facing) * dx + Math.sin(carrier.facing) * dy) / d < Math.cos(PENALTY.skates)) return;
  if (random(w) > PENALTY.catches) return;
  const alone = isAlone(w, on);
  emit(w, 'trip', carrier.x, carrier.y, strict > 1 ? 1 : 0.4, s.side, index, on, 'tripping');
  w.events.at(-1)!.alone = alone;
  if (strict > 1) {
    knockLoose(w, carrier, carrier.facing + (random(w) - 0.5), 90);
    carrier.down = PENALTY.trip;
    carrier.burst = carrier.ready = carrier.hold = 0;
  } else {
    // They keep their feet, just.
    carrier.vx *= 0.85;
    carrier.vy *= 0.85;
  }
}

function knockLoose(w: World, carrier: Skater, angle: number, speed: number): void {
  const p = w.puck;
  p.owner = -1;
  p.passTo = -1;
  p.vx = Math.cos(angle) * speed + carrier.vx * 0.3;
  p.vy = Math.sin(angle) * speed + carrier.vy * 0.3;
  carrier.lock = 0.35;
  carrier.charge = -1;
}

/** Skaters push off each other. A burst into the puck carrier frees the puck. */
function bumpSkaters(w: World): void {
  const n = w.skaters.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = w.skaters[i]!;
      const b = w.skaters[j]!;
      if (!active(a) || !active(b)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const depth = SKATER.radius * 2 - d;
      if (depth <= 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= (nx * depth) / 2;
      a.y -= (ny * depth) / 2;
      b.x += (nx * depth) / 2;
      b.y += (ny * depth) / 2;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const push = (closing * (1 + SKATER.bumpBounce)) / 2;
      a.vx -= nx * push;
      a.vy -= ny * push;
      b.vx += nx * push;
      b.vy += ny * push;
      if (a.side === b.side || w.phase !== 'play') continue;
      // Whoever is bursting throws the check. If both are, the faster one does.
      const aHits = a.burst > 0 && (b.burst <= 0 || Math.hypot(a.vx, a.vy) >= Math.hypot(b.vx, b.vy));
      const by = aHits ? i : b.burst > 0 ? j : -1;
      if (by >= 0) {
        const on = by === i ? j : i;
        const hitter = w.skaters[by]!;
        const victim = w.skaters[on]!;
        const force = (closing * hitter.might) / victim.might;
        if (force > SKATER.checkSpeed && victim.guard <= 0) {
          flatten(w, by, on, by === i ? nx : -nx, by === i ? ny : -ny, force);
          continue;
        }
      }
      if (closing > 60) emit(w, 'bump', (a.x + b.x) / 2, (a.y + b.y) / 2, closing / 260);
    }
  }
}

/** A big hit: the victim slides off on their back and the puck comes free. */
function flatten(w: World, by: number, on: number, nx: number, ny: number, force: number): void {
  const hitter = w.skaters[by]!;
  const victim = w.skaters[on]!;
  const foul = wrongWith(w, on, nx, ny);
  if (w.puck.owner === on) {
    knockLoose(w, victim, Math.atan2(ny, nx) + (random(w) - 0.5) * 1.8, 130);
  }
  victim.down = SKATER.downTime * clamp(force / 170, 0.8, 1.3);
  victim.burst = 0;
  victim.ready = 0;
  victim.charge = -1;
  victim.hold = 0;
  victim.vx += nx * force * 0.75;
  victim.vy += ny * force * 0.75;
  hitter.burst = 0;
  hitter.vx *= 0.45;
  hitter.vy *= 0.45;
  emit(w, 'hit', (hitter.x + victim.x) / 2, (hitter.y + victim.y) / 2, force / 260, hitter.side, by, on, foul);
}

function shoot(w: World, s: Skater, input: Input, oneTimer: boolean): void {
  const p = w.puck;
  const power = clamp((s.charge - SHOT.tapTime) / (SHOT.chargeTime - SHOT.tapTime), 0, 1);
  const speed = s.shot * (w.skaters[w.hot] === s ? HOT.shot : 1) * (oneTimer ? SHOT.oneTimerSpeed : SHOT.quickSpeed + (SHOT.slapSpeed - SHOT.quickSpeed) * power);
  s.charge = -1;

  let angle = s.facing;
  const target = other(s.side);
  const line = goalLineY(target);
  const inFront = (p.y - line) * outward(target) > 4;
  const toNet = Math.atan2(line - p.y, CENTER_X - p.x);
  if (inFront && Math.abs(angleBetween(s.facing, toNet)) < SHOT.assistAngle) {
    // Left or right picks the corner. Nothing held picks a spot at random.
    const pick = Math.abs(input.x) > 0.1 ? clamp(input.x * 2.2, -1, 1) : random(w) * 2 - 1;
    const aim = pick * (NET.halfWidth - NET.postRadius - PUCK.radius - 1.5);
    angle = Math.atan2(line - p.y, CENTER_X + aim - p.x);
    // Skating sideways shouldn't drag an aimed shot off target.
    const carryX = s.vx * SHOT.carry;
    const carryY = s.vy * SHOT.carry;
    const side = -Math.sin(angle) * carryX + Math.cos(angle) * carryY;
    angle -= Math.asin(clamp(side / speed, -1, 1));
  }
  // Better shooters are more accurate as well as harder.
  const spread = (SHOT.quickSpread + (SHOT.slapSpread - SHOT.quickSpread) * power) / s.shot ** 2;
  angle += (random(w) + random(w) - 1) * spread;
  release(w, s, angle, speed);
  p.shot = true;
  p.stopped = false;
  p.far = Math.hypot(p.x - CENTER_X, p.y - line);
  unsettle(w, oneTimer ? GOALIE.oneTimerDelay : 0);
  p.vz = 22 + power * 30;
  emit(w, 'shot', p.x, p.y, oneTimer ? 1 : 0.35 + power * 0.65);
}

/** Sends a held puck to whichever teammate has the most room. */
function clearToMate(w: World, g: Goalie): boolean {
  const p = w.puck;
  let best = -1;
  let bestRoom = 0;
  w.skaters.forEach((mate, i) => {
    if (mate.side !== g.side || !active(mate)) return;
    const d = Math.hypot(mate.x - g.x, mate.y - g.y);
    if (d < 30 || d > 430) return;
    let room = 90;
    for (const foe of w.skaters) {
      if (foe.side === g.side || !active(foe)) continue;
      room = Math.min(room, Math.hypot(foe.x - mate.x, foe.y - mate.y),
        laneGap(g.x, g.y, mate.x, mate.y, foe.x, foe.y) * 2);
    }
    if (room > bestRoom) {
      best = i;
      bestRoom = room;
    }
  });
  if (best < 0) return false;
  const mate = w.skaters[best]!;
  const angle = Math.atan2(mate.y - g.y, mate.x - g.x);
  const speed = GOALIE.clearSpeed + Math.hypot(mate.x - g.x, mate.y - g.y) * 0.3;
  g.holding = 0;
  p.heldBy = -1;
  p.passTo = best;
  p.x = g.x + Math.cos(angle) * (GOALIE.halfWidth + GOALIE.radius);
  p.y = g.y + Math.sin(angle) * (GOALIE.radius + PUCK.radius + 1);
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  emit(w, 'pass', p.x, p.y, 0.3);
  return true;
}

/** How far a point is from the straight path between two others. */
export function laneGap(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

function stepGoalie(w: World, g: Goalie, seen: { x: number; y: number }): void {
  const p = w.puck;
  const line = goalLineY(g.side);
  const out = outward(g.side);
  if (g.gone) return toBench(g);
  g.saving = Math.max(0, g.saving - STEP);
  g.hesitate = Math.max(0, g.hesitate - STEP);
  if (random(w) < STEP * 2.5) g.swayTo = (random(w) * 2 - 1) * GOALIE.sway;
  g.sway += (g.swayTo - g.sway) * STEP * 5;

  if (g.holding > 0) {
    g.holding -= STEP;
    g.vx = 0;
    p.x = g.x;
    p.y = g.y + out * 4 * bulk;
    p.vx = p.vy = 0;
    if (g.holding <= 0 && clearToMate(w, g)) return;
    if (g.holding <= 0) {
      // Clear it to the emptier side of the ice.
      let load = 0;
      for (const s of w.skaters) load += s.x - CENTER_X;
      const dir = load === 0 ? (random(w) < 0.5 ? -1 : 1) : -Math.sign(load);
      const angle = Math.atan2(out * 0.75, dir);
      g.holding = 0;
      p.heldBy = -1;
      p.x += dir * (GOALIE.halfWidth + 3);
      p.vx = Math.cos(angle) * GOALIE.clearSpeed;
      p.vy = Math.sin(angle) * GOALIE.clearSpeed;
      emit(w, 'pass', p.x, p.y, 0.3);
    }
    return;
  }

  if (g.steer !== null) {
    const diving = g.dive !== 0;
    const pace = diving ? Math.sign(g.dive) * DUEL.leap : g.steer * DUEL.shuffle;
    const to = clamp(g.x + pace * STEP, CENTER_X - GOALIE.range - 2, CENTER_X + GOALIE.range + 2);
    // Stretched out for the whole dive, even against the post.
    g.vx = diving ? pace : (to - g.x) / STEP;
    g.x = to;
    g.dive = Math.sign(g.dive) * Math.max(0, Math.abs(g.dive) - STEP);
    if (Math.abs(g.dive) < 1e-6) g.dive = 0;
    return;
  }
  g.dive = 0;

  // Stand on the line between the puck, as last seen, and the middle of the net.
  const dx = seen.x - CENTER_X;
  const dy = Math.max(6, (seen.y - line) * out);
  let want = CENTER_X + (dx / Math.hypot(dx, dy)) * GOALIE.range + g.sway;
  let speed = GOALIE.speed;

  // Once a shot has been in view long enough, lunge to where it will arrive.
  if (p.shot && g.hesitate === 0 && p.owner < 0 && p.vy * out < 0 && (p.y - g.y) * out > 0) {
    const first = w.trail[0]!;
    const next = w.trail[1]!;
    const svx = (next.x - first.x) / STEP;
    const svy = (next.y - first.y) / STEP;
    if (svy * out < -150) {
      const t = (g.y - first.y) / svy;
      want = first.x + svx * t + g.misread;
      speed = GOALIE.lunge;
    }
  }
  want = clamp(want, CENTER_X - GOALIE.range, CENTER_X + GOALIE.range);
  speed *= g.quick;
  const move = clamp(want - g.x, -speed * STEP, speed * STEP);
  g.x += move;
  g.vx = move / STEP;
}

/** Straight to the bench, and then behind the boards. */
function toBench(g: Goalie): void {
  const [dx, dy] = [BENCH.door - g.x, benchY(g.side) - g.y];
  const d = Math.hypot(dx, dy);
  if (g.x < 0) return;
  if (d < 8) {
    g.x = BENCH.x;
    g.vx = 0;
    return;
  }
  g.vx = (dx / d) * BENCH.pace;
  g.x += g.vx * STEP;
  g.y += (dy / d) * BENCH.pace * STEP;
}

function stepPuck(w: World): void {
  const p = w.puck;
  // Nobody gets a puck off a dog until it lets go.
  if (p.heldBy >= 0 || w.dog.way === 'carry') return;

  p.vz -= PUCK.gravity * STEP;
  p.z = Math.max(0, p.z + p.vz * STEP);
  if (p.z === 0) p.vz = 0;

  if (p.owner >= 0) carry(w, w.skaters[p.owner]!);
  else slide(w);

  if (w.phase === 'play' && p.owner < 0 && p.heldBy < 0) pickup(w);
}

/** Moves the puck with its carrier's stick. */
function carry(w: World, s: Skater): void {
  const p = w.puck;
  p.z = 0;
  const cos = Math.cos(s.facing);
  const sin = Math.sin(s.facing);
  let reach = 0;
  // Slide out along the stick and stop at the first thing in the way.
  for (let r = 1; r <= STICK.reach; r++) {
    const x = s.x + cos * r;
    const y = s.y + sin * r;
    if (SIDES.some((side) => touchesMesh(x, y, PUCK.radius, side))) break;
    reach = r;
  }
  const probe = { x: s.x + cos * reach, y: s.y + sin * reach, vx: 0, vy: 0 };
  collideBoards(probe, PUCK.radius, 0);
  p.x = probe.x;
  p.y = probe.y;
  p.vx = s.vx;
  p.vy = s.vy;

  for (const side of SIDES) {
    if (w.phase === 'play' && crossesGoal(s.x, s.y, p.x, p.y, side)) {
      p.owner = -1;
      score(w, side);
      return;
    }
  }
  // Skating the puck into the goalie knocks it loose.
  for (const g of w.goalies) {
    if (!g.gone && hitGoalie(g) && Math.hypot(s.vx, s.vy) > 20) {
      p.owner = -1;
      s.lock = STICK.releaseLock;
      s.charge = -1;
      blockPuck(w, g);
      return;
    }
  }

  function hitGoalie(g: Goalie): boolean {
    const nx = clamp(p.x, g.x - GOALIE.halfWidth + GOALIE.radius, g.x + GOALIE.halfWidth - GOALIE.radius);
    return Math.hypot(p.x - nx, p.y - g.y) < GOALIE.radius + PUCK.radius;
  }
}

function slide(w: World): void {
  const p = w.puck;
  p.led = Math.max(0, p.led - STEP);
  const keep = Math.exp(-(PUCK.drag + drag(w)) * STEP);
  p.vx *= keep;
  p.vy *= keep;
  const dt = STEP / PUCK_SUBSTEPS;

  for (let i = 0; i < PUCK_SUBSTEPS; i++) {
    const x0 = p.x;
    const y0 = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (w.phase === 'play' || w.phase === 'dead' || w.phase === 'whistle') {
      for (const g of w.goalies) {
        if (!g.gone && blockPuck(w, g)) return;
      }
    }
    const board = collideBoards(p, PUCK.radius, w.boards.bounce);
    if (board > 60 && w.boards.rough) {
      // Snow on the boards sends it off a little crooked.
      const turn = (random(w) - 0.5) * w.boards.rough;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      [p.vx, p.vy] = [p.vx * cos - p.vy * sin, p.vx * sin + p.vy * cos];
    }
    if (board > 40) emit(w, 'board', p.x, p.y, board / 500);
    if (board > 0) p.shot = false;

    for (const side of SIDES) {
      const hit = collideNet(p, PUCK.radius, side, PUCK.postBounce, PUCK.netBounce);
      if (hit.post > 60) {
        emit(w, 'post', p.x, p.y, hit.post / 400);
        p.shot = false;
      }
      if (w.phase === 'play' && crossesGoal(x0, y0, p.x, p.y, side)) score(w, side);
    }
  }
  if (Math.hypot(p.vx, p.vy) < 60) {
    p.shot = false;
    p.passTo = -1;
  }
}

/** Puck against a goalie's pads. Returns true if the goalie now holds it. */
function blockPuck(w: World, g: Goalie): boolean {
  const p = w.puck;
  const wide = GOALIE.halfWidth - GOALIE.radius + (g.dive ? DUEL.stretch : g.steer !== null ? DUEL.pads : 0);
  const nx = clamp(p.x, g.x - wide, g.x + wide);
  const dx = p.x - nx;
  const dy = p.y - g.y;
  const d = Math.hypot(dx, dy);
  const min = GOALIE.radius + PUCK.radius;
  if (d >= min) return false;

  const out = outward(g.side);
  // From behind, the puck just bumps off.
  const nX = d > 0 ? dx / d : 0;
  const nY = d > 0 ? dy / d : out;
  p.x = nx + nX * min;
  p.y = g.y + nY * min;
  const speed = Math.hypot(p.vx, p.vy);
  const into = p.vx * nX + p.vy * nY;
  if (into >= 0) return false;

  g.saving = 0.3;
  const fromFront = nY * out > 0;
  if (p.shot && fromFront) {
    // Off target or off the post doesn't count as a shot. Making the goalie stop it does.
    w.shots[other(g.side)]++;
    p.stopped = true;
  }
  emit(w, 'save', p.x, p.y, speed / 600);
  if (fromFront && speed < GOALIE.catchSpeed) {
    p.heldBy = g.side;
    p.owner = -1;
    p.passTo = -1;
    p.shot = false;
    p.vx = p.vy = 0;
    p.z = 0;
    g.holding = GOALIE.holdTime;
    emit(w, 'hold', p.x, p.y, 0.3);
    return true;
  }
  p.vx -= (1 + GOALIE.reboundBounce) * into * nX;
  p.vy -= (1 + GOALIE.reboundBounce) * into * nY;
  // Rebounds kick sideways off the pads, so there's a second chance to chase.
  p.vx += (random(w) - 0.5) * speed * 0.7;
  p.shot = false;
  return false;
}

function pickup(w: World): void {
  const p = w.puck;
  if (p.z > 12) return;
  const speed = Math.hypot(p.vx, p.vy);
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < w.skaters.length; i++) {
    const s = w.skaters[i]!;
    if (s.lock > 0 || !active(s)) continue;
    const sx = s.x + Math.cos(s.facing) * STICK.reach * 0.7;
    const sy = s.y + Math.sin(s.facing) * STICK.reach * 0.7;
    const meant = p.passTo === i;
    const fast = p.passTo >= 0 && speed > 200 && s.side !== w.skaters[p.passTo]!.side;
    const blocking = p.shot && speed > 200;
    const reach = (blocking ? STICK.blockReach : fast ? STICK.interceptReach : STICK.pickup)
      + (s.poke > 0 ? STICK.pokeBonus : 0) + (meant ? STICK.receiveBonus : 0);
    const d = Math.min(Math.hypot(p.x - sx, p.y - sy), Math.hypot(p.x - s.x, p.y - s.y) + 2);
    if (d < reach && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  if (best < 0 || speed > STICK.maxCatchSpeed) return;
  const s = w.skaters[best]!;
  if (s.fumble && speed > 150 && random(w) < s.fumble) {
    // Off the heel of the stick, and away.
    const angle = Math.atan2(p.vy, p.vx) + (random(w) - 0.5) * 2.4;
    p.vx = Math.cos(angle) * speed * 0.38;
    p.vy = Math.sin(angle) * speed * 0.38;
    p.passTo = -1;
    p.shot = false;
    s.lock = 0.4;
    emit(w, 'fumble', p.x, p.y, 0.5, s.side);
    return;
  }
  const from = w.skaters[w.chain[0] ?? best]!;
  s.won = from.side !== s.side && from.since < STICK.fresh ? STICK.settle : 0;
  p.owner = best;
  p.passTo = -1;
  p.shot = false;
  p.stopped = false;
  p.far = 0;
  s.safe = STICK.safeTime;
  touch(w, best);
  p.z = 0;
  p.vz = 0;
  emit(w, 'pickup', p.x, p.y, speed / 400);
}

/** Remembers who has had the puck, to know who scored and who set it up. */
export function touch(w: World, index: number): void {
  const { side } = w.skaters[index]!;
  const same = w.chain.length > 0 && w.skaters[w.chain[0]!]!.side === side;
  w.chain = [index, ...(same ? w.chain.filter((i) => i !== index) : [])].slice(0, 3);
  w.last[side] = index;
}

/** The puck went into the net that `net` defends. */
function score(w: World, net: Side): void {
  const by = other(net);
  const worth = w.golden ? GOLDEN.worth : 1;
  w.score[by] += worth;
  w.goals[by]++;
  w.golden = false;
  // Every goal is a shot on goal, unless it trickled in off a save already counted.
  if (!w.puck.stopped) w.shots[by]++;
  w.puck.stopped = false;
  // Knocked in by the other side, it goes to whoever touched it last for these.
  const scorer = w.last[by];
  const clean = w.chain[0] === scorer;
  const keeper = w.goalies[net];
  const soft = !keeper.gone && w.puck.shot && w.puck.far > SOFT;
  w.goal = { by: scorer, assists: clean ? w.chain.slice(1) : [], soft, empty: keeper.gone, worth, lit: false };
  if (scorer >= 0) w.tally[scorer]!++;
  for (const i of w.goal.assists) w.helps[i]!++;
  w.phase = 'goal';
  w.phaseTime = GOAL_PAUSE + (w.arcade && w.tally[scorer] === 3 ? HAT_PAUSE : 0);
  w.puck.shot = false;
  w.puck.passTo = -1;
  // Let the mesh catch it.
  w.puck.vx *= 0.35;
  w.puck.vy *= 0.35;
  emit(w, 'goal', w.puck.x, w.puck.y, 1, by);
  heatUp(w, by, scorer);
}

/** The same player twice running is on fire. The other team scoring puts it out. */
function heatUp(w: World, by: Side, scorer: number): void {
  if (!w.arcade) return;
  if (w.skaters[w.hot]?.side !== by) w.hot = -1;
  const { streak } = w;
  if (streak.by === scorer) streak.count++;
  else Object.assign(streak, { by: scorer, count: 1 });
  // An extra skater is back on the bench by the next face-off.
  if (scorer < 0 || scorer > 5 || scorer === w.hot || streak.count < HOT.goals) return;
  w.hot = scorer;
  w.goal.lit = true;
  const s = w.skaters[scorer]!;
  emit(w, 'hot', s.x, s.y, 1, by, scorer);
}

