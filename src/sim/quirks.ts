import { PLACES } from '../data/places';
import type { Place } from '../data/places';
import { bulk, PUCK, QUIRKS, RINK, SKATER, STEP } from '../data/tuning';
import { CENTER_X, clamp, collideBoards, isOpen } from './rink';
import type { Dog, Octopus, World } from './types';
import { active, emit, random } from './world';

/** Where the dog gets through the boards, and where it waits. */
export const KENNEL = { x: -30, y: 618 };
export const NO_DOG: Readonly<Dog> = { ...KENNEL, vx: 0, vy: 0, facing: 0, way: 'home', wait: 0, time: 0, tx: CENTER_X, ty: KENNEL.y };
export const NO_OCTOPUS: Readonly<Octopus> = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, turn: 0, rest: 0 };

/** Between the nets, so that nothing here ever ends up in one. */
const FIELD = { x0: 46, x1: RINK.width - 46, y0: 170, y1: RINK.height - 170 };
const inField = (x: number, y: number): [number, number] => [clamp(x, FIELD.x0, FIELD.x1), clamp(y, FIELD.y0, FIELD.y1)];

/** A match is played here from now on, with whatever goes on here. */
export function settle(w: World, place: Place): void {
  w.boards = PLACES[place].boards;
  if (!w.arcade) return;
  w.quirk = place;
  freshIce(w);
}

/** The start of a period: cracks have frozen over, there is new glass, and nothing has happened yet. */
export function freshIce(w: World): void {
  const { quirk } = w;
  if (!quirk) return;
  w.cracks.length = w.panes.length = 0;
  const { dog, squall, octopus } = QUIRKS;
  if (quirk === 'backyard') w.dog.wait = dog.first + random(w) * dog.spread;
  if (quirk === 'classic') Object.assign(w.squall, { wait: squall.first + random(w) * squall.spread, left: 0, thick: 0 });
  if (quirk === 'arena') w.thrown = octopus.first + random(w) * octopus.spread;
}

/** Before a face-off, everything that doesn't belong on the ice is cleared off it. */
export function shoo(w: World): void {
  const { wait } = w.dog;
  // It has had its fun for now if it was out.
  Object.assign(w.dog, NO_DOG, { wait: w.dog.way === 'home' ? wait : QUIRKS.dog.again });
  for (const o of w.octopi) o.on = false;
  w.flying = null;
  w.over = -1;
}

/** How much sooner the puck slows down than on a clear night. */
export const drag = (w: World): number => QUIRKS.squall.drag * w.squall.thick;

/** One step of whatever goes on at this place. Comes after everybody has moved. */
export function stepQuirks(w: World): void {
  switch (w.quirk) {
    case 'pond': return cracking(w);
    case 'backyard': return dogging(w);
    case 'classic':
      squalling(w);
      return shatter(w);
    case 'arena':
      throwing(w);
      return shatter(w);
  }
}

function cracking(w: World): void {
  const { power, size, most, hop, keep } = QUIRKS.crack;
  for (const e of w.events) {
    if (e.type !== 'hit' || e.on === undefined || e.power < power) continue;
    w.cracks.push({ x: e.x, y: e.y, size: size * (0.55 + e.power * 0.6), turn: random(w) * 7 });
    if (w.cracks.length > most) {
      w.cracks.shift();
      w.over--;
    }
    emit(w, 'crack', e.x, e.y, e.power);
    // The puck was already there, so it doesn't hop.
    w.over = w.cracks.length - 1;
  }
  const p = w.puck;
  if (p.owner >= 0 || p.heldBy >= 0 || w.phase !== 'play') return;
  const over = p.z < 3 ? w.cracks.findIndex((c) => Math.hypot(c.x - p.x, c.y - p.y) < c.size) : -1;
  const speed = Math.hypot(p.vx, p.vy);
  if (over >= 0 && over !== w.over && speed > 90) {
    const angle = Math.atan2(p.vy, p.vx) + (random(w) * 2 - 1) * hop;
    p.vx = Math.cos(angle) * speed * keep;
    p.vy = Math.sin(angle) * speed * keep;
    p.vz = 34;
    emit(w, 'crack', p.x, p.y, 0.2);
  }
  w.over = over;
}

function dogging(w: World): void {
  const d = w.dog;
  const p = w.puck;
  const q = QUIRKS.dog;
  if (d.way === 'home') {
    if (w.phase !== 'play') return;
    d.wait -= STEP;
    if (d.wait > 0) return;
    Object.assign(d, NO_DOG, { way: 'chase' });
    emit(w, 'dog', d.x, d.y, 1);
  }
  d.time += STEP;
  if (w.phase !== 'play' && d.way !== 'leave') Object.assign(d, { way: 'leave', time: 0 });
  let [tx, ty, pace] = [KENNEL.x, KENNEL.y, 230];
  if (d.way === 'chase') {
    [tx, ty] = inField(p.x + p.vx * 0.12, p.y + p.vy * 0.12);
    pace = q.chase;
    const near = Math.hypot(p.x - d.x, p.y - d.y) < q.reach + 3 * bulk;
    // Not out of the air, off a goalie, or on its way to the net.
    if (near && d.x > RINK.boards + 8 && p.heldBy < 0 && p.z < 10 && !p.shot && p.y > FIELD.y0 - 20 && p.y < FIELD.y1 + 20) {
      const from = w.skaters[p.owner];
      if (from) Object.assign(from, { charge: -1, lock: 0.35 });
      Object.assign(p, { owner: -1, passTo: -1, shot: false, z: 0, vz: 0 });
      Object.assign(d, { way: 'carry', time: 0 });
      somewhereElse(w, d);
      emit(w, 'dog', d.x, d.y, 0.8);
    } else if (d.time > q.gives) Object.assign(d, { way: 'leave', time: 0 });
  } else if (d.way === 'carry') {
    if (Math.hypot(d.tx - d.x, d.ty - d.y) < 30) somewhereElse(w, d);
    [tx, ty] = [d.tx, d.ty];
    // Quick to get away, and then slow enough to be caught.
    pace = d.time < q.dash ? q.chase : q.carry;
  }
  const away = Math.hypot(tx - d.x, ty - d.y) || 1;
  const ease = Math.min(1, STEP * 7);
  d.vx += (((tx - d.x) / away) * pace - d.vx) * ease;
  d.vy += (((ty - d.y) / away) * pace - d.vy) * ease;
  d.x += d.vx * STEP;
  d.y += d.vy * STEP;
  if (Math.hypot(d.vx, d.vy) > 20) d.facing = Math.atan2(d.vy, d.vx);
  if (d.way === 'leave' && d.x < KENNEL.x + 6) Object.assign(d, NO_DOG, { wait: q.again + random(w) * q.spread });
  if (d.way !== 'carry') return;
  const nose = 9 * bulk;
  Object.assign(p, { x: d.x + Math.cos(d.facing) * nose, y: d.y + Math.sin(d.facing) * nose, vx: d.vx, vy: d.vy });
  collideBoards(p, PUCK.radius, 0);
  const caught = d.time > q.dash && w.skaters.some((s) => active(s) && Math.hypot(s.x - d.x, s.y - d.y) < SKATER.radius + 9 * bulk);
  if (!caught && d.time < q.keeps) return;
  Object.assign(d, { way: 'leave', time: 0 });
  p.vx = d.vx * 0.5 + (random(w) - 0.5) * 90;
  p.vy = d.vy * 0.5 + (random(w) - 0.5) * 90;
  emit(w, 'dog', d.x, d.y, 0.5);
}

/** Of a few places to run to, the one furthest from anybody. */
function somewhereElse(w: World, d: Dog): void {
  let best = -1;
  for (let i = 0; i < 5; i++) {
    const [x, y] = [FIELD.x0 + random(w) * (FIELD.x1 - FIELD.x0), clamp(d.y + (random(w) * 2 - 1) * 260, FIELD.y0, FIELD.y1)];
    const room = Math.min(...w.skaters.filter(active).map((s) => Math.hypot(s.x - x, s.y - y)), Math.hypot(d.x - x, d.y - y));
    if (room > best) [best, d.tx, d.ty] = [room, x, y];
  }
}

function squalling(w: World): void {
  const s = w.squall;
  const q = QUIRKS.squall;
  if (w.phase !== 'play') return;
  if (s.left <= 0) {
    s.thick = 0;
    s.wait -= STEP;
    if (s.wait > 0) return;
    Object.assign(s, { left: q.lasts, wait: q.again + random(w) * q.spread, way: random(w) < 0.5 ? -1 : 1 });
    emit(w, 'squall', CENTER_X, w.puck.y, 1);
  }
  s.left -= STEP;
  s.thick = clamp(Math.min(q.lasts - s.left, s.left), 0, 1);
  const p = w.puck;
  if (p.owner < 0 && p.heldBy < 0) p.vx += s.way * q.push * s.thick * STEP;
}

function throwing(w: World): void {
  const q = QUIRKS.octopus;
  const p = w.puck;
  if (w.phase === 'play') w.thrown -= STEP;
  if (w.thrown <= 0) {
    w.thrown = q.again + random(w) * q.spread;
    const o = w.octopi.find((o) => !o.on);
    // Somewhere near the play, but never right on top of it.
    const [x, y] = inField(p.x + (random(w) < 0.5 ? -1 : 1) * (50 + random(w) * 90), p.y + (random(w) * 2 - 1) * 150);
    if (o) Object.assign(o, NO_OCTOPUS, { on: true, x, y, z: q.from, vx: (random(w) - 0.5) * 60, vy: (random(w) - 0.5) * 60, turn: random(w) * 6 });
  }
  const r = q.radius * bulk;
  for (const o of w.octopi) {
    if (!o.on) continue;
    o.rest = Math.max(0, o.rest - STEP);
    o.x += o.vx * STEP;
    o.y += o.vy * STEP;
    if (o.z > 0) {
      o.turn += STEP * 5;
      // Faster and faster, as they do.
      o.z -= (40 + (q.from - o.z) * 2.2) * STEP;
      if (o.z > 0) continue;
      o.z = 0;
      emit(w, 'splat', o.x, o.y, 1);
    }
    const keep = Math.exp(-2.2 * STEP);
    o.vx *= keep;
    o.vy *= keep;
    o.turn += o.vx * STEP * 0.02;
    collideBoards(o, r, 0.4);
    if (o.y < FIELD.y0 || o.y > FIELD.y1) {
      o.y = clamp(o.y, FIELD.y0, FIELD.y1);
      o.vy *= -0.4;
    }
    for (const s of w.skaters) {
      const [dx, dy] = [o.x - s.x, o.y - s.y];
      const d = Math.hypot(dx, dy) || 0.01;
      if (s.out > 0 || d > SKATER.radius + r) continue;
      // It goes along with whoever has just stepped on it.
      o.x = s.x + (dx / d) * (SKATER.radius + r);
      o.y = s.y + (dy / d) * (SKATER.radius + r);
      if (o.rest > 0 || Math.hypot(s.vx, s.vy) < 60) continue;
      o.rest = 0.6;
      o.vx = s.vx * 1.1 + (dx / d) * 40;
      o.vy = s.vy * 1.1 + (dy / d) * 40;
      s.vx *= q.trip;
      s.vy *= q.trip;
      emit(w, 'splat', o.x, o.y, 0.5);
    }
    if (p.owner >= 0 || p.heldBy >= 0 || p.z > 9) continue;
    const [dx, dy] = [p.x - o.x, p.y - o.y];
    const d = Math.hypot(dx, dy) || 0.01;
    if (d >= r + PUCK.radius) continue;
    const [nx, ny] = [dx / d, dy / d];
    p.x = o.x + nx * (r + PUCK.radius);
    p.y = o.y + ny * (r + PUCK.radius);
    const into = p.vx * nx + p.vy * ny;
    if (into >= 0) continue;
    p.vx -= (1 + q.bounce) * into * nx;
    p.vy -= (1 + q.bounce) * into * ny;
    o.vx += into * nx * 0.3;
    o.vy += into * ny * 0.3;
    p.shot = false;
    if (into < -60) emit(w, 'splat', o.x, o.y, 0.3);
  }
}

/** Somebody hit hard enough goes into the glass, and it doesn't always hold. */
function shatter(w: World): void {
  const { power, time, most } = QUIRKS.glass;
  for (const e of w.events) if (e.type === 'hit' && e.on !== undefined && e.power >= power) w.flying = { who: e.on, time };
  if (!w.flying) return;
  const s = w.skaters[w.flying.who]!;
  w.flying.time -= STEP;
  const { boards, width, height, cornerRadius: r } = RINK;
  const [cx, cy] = [clamp(s.x, boards + r, width - boards - r), clamp(s.y, boards + r, height - boards - r)];
  const d = Math.hypot(s.x - cx, s.y - cy);
  if (d > r - SKATER.radius - 3) {
    const [x, y] = [cx + ((s.x - cx) / d) * r, cy + ((s.y - cy) / d) * r];
    w.flying = null;
    // There is no glass in front of the benches and the penalty boxes.
    if (isOpen(x, y)) return;
    if (w.panes.length >= most || w.panes.some((p) => Math.hypot(p.x - x, p.y - y) < 60)) return;
    w.panes.push({ x, y });
    emit(w, 'glass', x, y, 1);
  } else if (w.flying.time <= 0) w.flying = null;
}
