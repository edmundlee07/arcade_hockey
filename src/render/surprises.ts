import { bulk, RINK, STEP } from '../data/tuning';
import type { Flood } from '../sim/flood';
import type { World } from '../sim/types';
import { Mesh } from './arena';
import { FOLK_EXTRAS } from './figure';
import type { Stage } from './stage';

/** Everything odd that turns up on the ice: cracks, a loose dog, octopuses, and the machine that cleans it. */

const NIGHT = [0.13, 0.2, 0.36];
const FROST = [0.97, 0.99, 1];
const SCUFF = [0.62, 0.72, 0.86];
const WET = [0.55, 0.76, 0.96];
const GOLD = [0.97, 0.75, 0.16];
const EMBER = [0.96, 0.46, 0.1];
const PINK = [0.85, 0.28, 0.41];
const DARK = [0.24, 0.32, 0.52];

/** The machine for clean ice, facing along x. Out on the pond and in the yard, a garden tractor pulls a barrel of hot water. */
export function buildMachine(tractor: boolean): Mesh {
  const m = new Mesh();
  const wheels = (x: number, wide: number, r: number) => {
    for (const side of [-1, 1]) {
      const y = side * wide;
      m.box(x - r, y - 2.5, 0, x + r, y + 2.5, r * 1.7, '#202028');
      m.box(x - r * 0.4, y - 3, r * 0.5, x + r * 0.4, y + 3, r * 1.2, '#b8c0cc');
    }
  };
  if (!tractor) {
    wheels(-13, 12, 5);
    wheels(13, 12, 5);
    m.box(-22, -12, 4, 22, 12, 16, '#e8ecf4');
    m.box(-22, -12.4, 7, 22, 12.4, 10, '#d83040');
    // The snow goes in the front, and the driver sits at the back.
    m.box(-2, -11, 16, 21, 11, 27, '#3868d0');
    m.box(8, -11.3, 16, 12, 11.3, 27.4, '#f4f4f8');
    m.box(-12, -6, 16, -4, 6, 20, '#303038');
    m.box(-16, -7, 16, -13, 7, 29, '#303038');
    for (const y of [-9, 9]) m.box(22, y - 2, 9, 23.4, y + 2, 13, '#ffe890');
    // What it all rests on: a blade, and a wet cloth behind.
    m.box(-30, -15, 0.5, -22, 15, 5, '#50586c');
    m.box(-34, -14, 0.4, -30, 14, 1.6, '#8cc0f0');
    return m;
  }
  wheels(-3, 9, 7);
  wheels(16, 7, 4);
  m.box(-8, -6, 5, 20, 6, 10, '#28783c');
  m.box(4, -5.5, 10, 20, 5.5, 17, '#38a050');
  m.box(20, -4, 7, 21, 4, 16, '#f0d860');
  m.box(9, 2, 17, 11, 4, 24, '#303038');
  m.box(-8, -5, 10, -1, 5, 14, '#f0d860');
  // The barrel, on its own two wheels, and an old towel dragging behind it.
  m.box(-13, -1, 5, -8, 1, 7, '#505868');
  wheels(-20, 9, 4);
  m.box(-28, -8, 6, -13, 8, 19, '#2f6cb4');
  for (const x of [-26, -16]) m.box(x, -8.4, 5.6, x + 1.6, 8.4, 19.4, '#d8dce8');
  m.box(-35, -12, 0.4, -29, 12, 1.6, '#e8c8a0');
  return m;
}

/** Where the machine has been lately, so that the ice behind it shines. */
let trail: { x: number; y: number; turn: number }[] = [];

export function drawFlood(stage: Stage, f: Flood, blend: number, clock: number, calm: boolean): void {
  const { marks, bits, figures } = stage;
  const back = STEP * (1 - blend) * (f.done ? 0 : 1);
  const [x, y] = [f.x - f.vx * back, f.y - f.vy * back];
  const last = trail.at(-1);
  if (last && Math.hypot(last.x - x, last.y - y) > 60) trail = [];
  if (!last || Math.hypot(last.x - x, last.y - y) > 7) trail.push({ x, y, turn: f.facing });
  if (trail.length > 150) trail.shift();
  for (const t of trail) marks.tile(t.x, t.y, 6, 13 * bulk, t.turn, WET, 0.5);
  f.patches.forEach((p, i) => {
    if (p.done) return;
    // Scraped up snow, marked out in gold.
    marks.disc(p.x, p.y, 19, SCUFF, 0.75);
    for (let k = 0; k < 7; k++) {
      const a = i * 1.7 + k * 0.9;
      marks.tile(p.x + Math.cos(a) * (4 + (k % 3) * 5), p.y + Math.sin(a) * (4 + (k % 3) * 5), 6, 0.8, a * 2.3, FROST, 1);
      bits.dot(p.x + Math.cos(a * 2) * (3 + (k % 4) * 4), p.y + Math.sin(a * 2) * (3 + (k % 4) * 4), 1.5, 2.2 + (k % 3) * 0.6, FROST, 1);
    }
    marks.ring(p.x, p.y, 25 + (calm ? 0 : Math.sin(clock * 5 + i) * 2), GOLD, 1);
  });
  marks.tile(x + 4, y - 2, 25 * bulk, 14 * bulk, f.facing, DARK, 0.6);
  stage.machine = { x, y, facing: f.facing };
  const seat = stage.outdoors ? -4 : -8;
  stage.add(figures.folk.sit, 3, 3, x + Math.cos(f.facing) * seat * bulk, y + Math.sin(f.facing) * seat * bulk, (stage.outdoors ? 7 : 12) * bulk, f.facing, { size: 0.95 * bulk, onIce: false });
}

/** `film` leaves out whatever had moved on by the time the goal went in. */
export function drawSurprises(stage: Stage, w: World, clock: number, calm: boolean, film: boolean): void {
  const { marks, bits, figures } = stage;
  trail = [];
  for (const c of w.cracks) {
    // Rays that change their minds halfway, joined by broken rings.
    const rays = 7;
    const line = (x0: number, y0: number, x1: number, y1: number, wide: number) => {
      const [mx, my, long, turn] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2, Math.atan2(y1 - y0, x1 - x0)];
      marks.tile(mx + 0.9, my + 0.9, long, wide + 0.5, turn, FROST, 1);
      marks.tile(mx, my, long, wide, turn, NIGHT, 1);
    };
    const at = (i: number, r: number): [number, number] => {
      const a = c.turn + ((i + 0.34 * Math.sin(i * 5.1 + r)) / rays) * Math.PI * 2;
      return [c.x + Math.cos(a) * r * c.size, c.y + Math.sin(a) * r * c.size];
    };
    for (let i = 0; i < rays; i++) {
      const long = 0.95 + (i % 3) * 0.22;
      line(c.x, c.y, ...at(i, 0.5), 0.9);
      line(...at(i, 0.5), ...at(i + 0.18, long), 0.6);
      if (i % 3) line(...at(i, 0.5), ...at(i + 1, 0.5), 0.6);
    }
  }
  const { dog } = w;
  if (dog.way !== 'home' && !film) {
    // Over the boards in one bound.
    const over = Math.max(0, Math.min(1, (dog.x + 30) / 70));
    const running = Math.hypot(dog.vx, dog.vy) > 40;
    stage.add(running && (over < 1 || Math.floor(clock * 9) % 2) ? figures.folk.leap : figures.folk.dog, 3, 9, dog.x, dog.y, Math.sin(over * Math.PI) * 30, dog.facing, { size: 1.1 * bulk, onIce: over >= 1 });
  }
  for (const o of w.octopi) {
    if (!o.on) continue;
    if (o.z > 0) {
      const near = 1 - o.z / 160;
      marks.disc(o.x, o.y, (4 + near * 9) * bulk, DARK, 0.35 + near * 0.4);
      marks.ring(o.x, o.y, (10 + (1 - near) * 20) * bulk, PINK, 1);
    }
    stage.add(figures.octopus, 3, FOLK_EXTRAS.octopus, o.x, o.y, o.z, o.turn, { size: 1.2 * bulk, onIce: o.z <= 0 });
  }
  const hot = w.skaters[w.hot];
  if (hot && hot.out <= 0 && w.phase !== 'over') {
    marks.ring(hot.x, hot.y, 22 * bulk, EMBER, 1);
    if (calm) for (let i = 0; i < 8; i++) bits.dot(hot.x + Math.cos(i * 0.785) * 15 * bulk, hot.y + Math.sin(i * 0.785) * 10 * bulk, 3 + (i % 2) * 3, 1.8, i % 2 ? GOLD : EMBER, 1);
  }
}

/** The puck while the next goal counts double. */
export function glow(stage: Stage, x: number, y: number, z: number, clock: number, calm: boolean): void {
  const { marks, bits } = stage;
  const beat = calm ? 0.5 : (clock * 1.3) % 1;
  marks.disc(x, y, 9 * bulk, GOLD, 0.6);
  marks.ring(x, y, (11 + beat * 12) * bulk, GOLD, 1 - beat * 0.6);
  for (let i = 0; i < 5; i++) {
    const t = calm ? i / 5 : (clock * 1.1 + i * 0.37) % 1;
    const a = i * 2.4 + Math.floor(clock * 1.1 + i * 0.37) * 1.9;
    const size = 1.7 * (1 - Math.abs(t * 2 - 1)) + 0.3;
    bits.dot(x + Math.cos(a) * 9 * bulk, y + Math.sin(a) * 7 * bulk, z + 2 + t * 13, size * bulk, i % 2 ? FROST : GOLD, 1);
  }
}

/** How far outside the ice the glass stands, for finding a broken pane. */
const GLASS = 21;
/** Where the holes in the glass are: x, y and how wide, or nothing wide if there isn't one. */
export function holes(panes: readonly { x: number; y: number }[], into: Float32Array): void {
  into.fill(0);
  const { boards, width, height, cornerRadius: r } = RINK;
  panes.forEach((p, i) => {
    const [cx, cy] = [Math.max(boards + r, Math.min(width - boards - r, p.x)), Math.max(boards + r, Math.min(height - boards - r, p.y))];
    const d = Math.hypot(p.x - cx, p.y - cy) || 1;
    into.set([p.x + ((p.x - cx) / d) * GLASS, p.y + ((p.y - cy) / d) * GLASS, 19], i * 3);
  });
}
