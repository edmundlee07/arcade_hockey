import { GOAL_PAUSE, GOALIE, NET, PUCK, SHOT, SKATER, STEP, STICK } from '../data/tuning';
import {
  CENTER_X, CENTER_Y, clamp, collideBoards, collideNet, collideNetBox, crossesGoal, goalLineY,
  outward, touchesMesh,
} from './rink';
import { NO_INPUT } from './types';
import type { EventType, Goalie, Input, Side, Skater, World } from './types';

const SIDES: readonly Side[] = [0, 1];
const TRAIL_LENGTH = Math.round(GOALIE.reaction / STEP);
/** The puck moves in smaller steps so a hard shot can't skip past a post. */
const PUCK_SUBSTEPS = 6;

const other = (s: Side): Side => (s === 0 ? 1 : 0);

function makeSkater(side: Side): Skater {
  return {
    side, x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, facing: side === 0 ? -Math.PI / 2 : Math.PI / 2,
    burst: 0, burstWait: 0, charge: -1, poke: 0, lock: 0, swing: 0, prevB1: false, prevB2: false,
  };
}

function makeGoalie(side: Side): Goalie {
  return { side, x: CENTER_X, y: goalLineY(side) + outward(side) * GOALIE.out, vx: 0, holding: 0, hesitate: 0, misread: 0, sway: 0, swayTo: 0, saving: 0 };
}

/** `sides` lists which side each skater plays for. */
export function createWorld(sides: readonly Side[], seed = 1): World {
  const w: World = {
    time: 0, phase: 'play', phaseTime: 0, score: [0, 0], shots: [0, 0],
    skaters: sides.map(makeSkater),
    goalies: [makeGoalie(0), makeGoalie(1)],
    puck: { x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, z: 0, vz: 0, owner: -1, heldBy: -1, shot: false },
    trail: [], seed: seed >>> 0, events: [],
  };
  faceoff(w);
  return w;
}

/** Everyone back to centre ice. */
export function faceoff(w: World): void {
  w.phase = 'play';
  w.phaseTime = 0;
  for (const s of w.skaters) {
    const held = { prevB1: s.prevB1, prevB2: s.prevB2 };
    Object.assign(s, makeSkater(s.side), held);
    s.y = CENTER_Y + (s.side === 0 ? 34 : -34);
  }
  for (const g of w.goalies) Object.assign(g, makeGoalie(g.side));
  Object.assign(w.puck, { x: CENTER_X, y: CENTER_Y, vx: 0, vy: 0, z: 14, vz: 0, owner: -1, heldBy: -1, shot: false });
  w.trail = Array.from({ length: TRAIL_LENGTH }, () => ({ x: CENTER_X, y: CENTER_Y }));
  emit(w, 'faceoff', CENTER_X, CENTER_Y, 0);
}

/** Random number from 0 to 1 (mulberry32), kept in the world for replays. */
function random(w: World): number {
  w.seed = (w.seed + 0x6d2b79f5) >>> 0;
  let t = w.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function emit(w: World, type: EventType, x: number, y: number, power: number, side?: Side): void {
  w.events.push({ type, x, y, power: clamp(power, 0, 1), side });
}

const angleBetween = (a: number, b: number): number => {
  const d = (b - a) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

/** Advances the game by one step of 1/60 second. */
export function step(w: World, inputs: readonly Input[]): void {
  w.events.length = 0;
  w.time += STEP;

  for (let i = 0; i < w.skaters.length; i++) stepSkater(w, i, inputs[i] ?? NO_INPUT);

  // Reuse the oldest entry so nothing is allocated during play.
  const seen = w.trail.shift()!;
  for (const g of w.goalies) stepGoalie(w, g, seen);
  seen.x = w.puck.x;
  seen.y = w.puck.y;
  w.trail.push(seen);

  stepPuck(w);

  if (w.phase === 'goal') {
    w.phaseTime -= STEP;
    if (w.phaseTime <= 0) faceoff(w);
  }
}

function stepSkater(w: World, index: number, input: Input): void {
  const s = w.skaters[index]!;
  const puck = w.puck;
  const has = puck.owner === index;
  const press1 = input.b1 && !s.prevB1;
  const press2 = input.b2 && !s.prevB2;
  s.prevB1 = input.b1;
  s.prevB2 = input.b2;

  s.burst = Math.max(0, s.burst - STEP);
  s.burstWait = Math.max(0, s.burstWait - STEP);
  s.poke = Math.max(0, s.poke - STEP);
  s.lock = Math.max(0, s.lock - STEP);
  s.swing = Math.max(0, s.swing - STEP);

  const len = Math.hypot(input.x, input.y);
  const moving = len > 0.15;
  // Diagonals are no faster than straight lines.
  const dx = moving ? input.x / Math.max(1, len) : 0;
  const dy = moving ? input.y / Math.max(1, len) : 0;

  if (has) {
    if (press2) s.charge = 0;
    else if (s.charge >= 0 && input.b2) s.charge = Math.min(SHOT.chargeTime, s.charge + STEP);
    if (s.charge >= 0 && !input.b2) shoot(w, s, input);
    else if (press1) pass(w, s);
  } else {
    s.charge = -1;
    if (press1) s.poke = STICK.pokeTime;
    if (press2 && s.burstWait === 0) {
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

  let push = SKATER.accel;
  if (puck.owner === index) push *= SKATER.withPuck;
  if (s.charge > SHOT.tapTime) push *= SKATER.charging;
  if (s.burst > 0) push *= SKATER.burstSpeed;
  if (moving) {
    if (s.vx * dx + s.vy * dy < 0) push *= SKATER.brakeBoost;
    s.vx += dx * push * STEP;
    s.vy += dy * push * STEP;
    const want = Math.atan2(dy, dx);
    const turn = angleBetween(s.facing, want);
    s.facing += clamp(turn, -SKATER.turnRate * STEP, SKATER.turnRate * STEP);
  }
  const keep = Math.exp(-(moving ? SKATER.drag : SKATER.glideDrag) * STEP);
  s.vx *= keep;
  s.vy *= keep;
  s.x += s.vx * STEP;
  s.y += s.vy * STEP;

  collideBoards(s, SKATER.radius, SKATER.boardBounce);
  for (const side of SIDES) collideNetBox(s, SKATER.radius, side);
  for (const g of w.goalies) {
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
  p.vx = Math.cos(angle) * speed + s.vx * SHOT.carry;
  p.vy = Math.sin(angle) * speed + s.vy * SHOT.carry;
  s.lock = STICK.releaseLock;
  s.swing = 0.22;
}

function pass(w: World, s: Skater): void {
  release(w, s, s.facing, SHOT.passSpeed);
  s.charge = -1;
  emit(w, 'pass', w.puck.x, w.puck.y, 0.4);
}

function shoot(w: World, s: Skater, input: Input): void {
  const p = w.puck;
  const power = clamp((s.charge - SHOT.tapTime) / (SHOT.chargeTime - SHOT.tapTime), 0, 1);
  const speed = SHOT.quickSpeed + (SHOT.slapSpeed - SHOT.quickSpeed) * power;
  s.charge = -1;

  let angle = s.facing;
  const target = other(s.side);
  const line = goalLineY(target);
  const inFront = (p.y - line) * outward(target) > 4;
  const toNet = Math.atan2(line - p.y, CENTER_X - p.x);
  if (inFront && Math.abs(angleBetween(s.facing, toNet)) < SHOT.assistAngle) {
    // Left or right picks the corner. Nothing held aims at the middle.
    const aim = clamp(input.x * 1.5, -1, 1) * (NET.halfWidth - NET.postRadius - PUCK.radius - 1.5);
    angle = Math.atan2(line - p.y, CENTER_X + aim - p.x);
    w.shots[s.side]++;
    // Skating sideways shouldn't drag an aimed shot off target.
    const carryX = s.vx * SHOT.carry;
    const carryY = s.vy * SHOT.carry;
    const side = -Math.sin(angle) * carryX + Math.cos(angle) * carryY;
    angle -= Math.asin(clamp(side / speed, -1, 1));
  }
  const spread = SHOT.quickSpread + (SHOT.slapSpread - SHOT.quickSpread) * power;
  angle += (random(w) + random(w) - 1) * spread;
  release(w, s, angle, speed);
  p.shot = true;
  for (const g of w.goalies) {
    g.hesitate = random(w) * GOALIE.hesitation;
    g.misread = (random(w) + random(w) - 1) * GOALIE.misread;
  }
  p.vz = 22 + power * 30;
  emit(w, 'shot', p.x, p.y, 0.35 + power * 0.65);
}

function stepGoalie(w: World, g: Goalie, seen: { x: number; y: number }): void {
  const p = w.puck;
  const line = goalLineY(g.side);
  const out = outward(g.side);
  g.saving = Math.max(0, g.saving - STEP);
  g.hesitate = Math.max(0, g.hesitate - STEP);
  if (random(w) < STEP * 2.5) g.swayTo = (random(w) * 2 - 1) * GOALIE.sway;
  g.sway += (g.swayTo - g.sway) * STEP * 5;

  if (g.holding > 0) {
    g.holding -= STEP;
    g.vx = 0;
    p.x = g.x;
    p.y = g.y + out * 4;
    p.vx = p.vy = 0;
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
  const move = clamp(want - g.x, -speed * STEP, speed * STEP);
  g.x += move;
  g.vx = move / STEP;
}

function stepPuck(w: World): void {
  const p = w.puck;
  if (p.heldBy >= 0) return;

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
    if (hitGoalie(g) && Math.hypot(s.vx, s.vy) > 20) {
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
  const keep = Math.exp(-PUCK.drag * STEP);
  p.vx *= keep;
  p.vy *= keep;
  const dt = STEP / PUCK_SUBSTEPS;

  for (let i = 0; i < PUCK_SUBSTEPS; i++) {
    const x0 = p.x;
    const y0 = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (w.phase === 'play') {
      for (const g of w.goalies) {
        if (blockPuck(w, g)) return;
      }
    }
    const board = collideBoards(p, PUCK.radius, PUCK.boardBounce);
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
  if (Math.hypot(p.vx, p.vy) < 60) p.shot = false;
}

/** Puck against a goalie's pads. Returns true if the goalie now holds it. */
function blockPuck(w: World, g: Goalie): boolean {
  const p = w.puck;
  const nx = clamp(p.x, g.x - GOALIE.halfWidth + GOALIE.radius, g.x + GOALIE.halfWidth - GOALIE.radius);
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
  emit(w, 'save', p.x, p.y, speed / 600);
  if (fromFront && speed < GOALIE.catchSpeed) {
    p.heldBy = g.side;
    p.owner = -1;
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
    if (s.lock > 0) continue;
    const sx = s.x + Math.cos(s.facing) * STICK.reach * 0.7;
    const sy = s.y + Math.sin(s.facing) * STICK.reach * 0.7;
    const reach = STICK.pickup + (s.poke > 0 ? STICK.pokeBonus : 0);
    const d = Math.min(Math.hypot(p.x - sx, p.y - sy), Math.hypot(p.x - s.x, p.y - s.y) + 2);
    if (d < reach && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  if (best < 0 || speed > STICK.maxCatchSpeed) return;
  p.owner = best;
  p.shot = false;
  p.z = 0;
  p.vz = 0;
  emit(w, 'pickup', p.x, p.y, speed / 400);
}

/** The puck went into the net that `net` defends. */
function score(w: World, net: Side): void {
  const by = other(net);
  w.score[by]++;
  w.phase = 'goal';
  w.phaseTime = GOAL_PAUSE;
  w.puck.shot = false;
  // Let the mesh catch it.
  w.puck.vx *= 0.35;
  w.puck.vy *= 0.35;
  emit(w, 'goal', w.puck.x, w.puck.y, 1, by);
}

