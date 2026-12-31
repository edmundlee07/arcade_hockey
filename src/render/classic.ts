import { RINK } from '../data/tuning';
import { plate } from '../data/teams';
import type { Kit } from '../data/teams';
import { CENTER_X, CENTER_Y } from '../sim/rink';
import { blankMeshes, buildBenches, bumps, edge, layRink, RIBBON_WIDE, scatter, seatFans, Stuff, tint } from './arena';
import type { ArenaMeshes, Color, Mesh, Step, V } from './arena';
import { SCREEN } from './bigscreen';
import { logo } from './logo';
import { pipe } from './net';
import { BULB_HUES, horizon, NONE, out, Props, SIDE, TOP, WHITE } from './scenery';
import type { Daylight } from './scenery';
import { drawText, makeCanvas, textWidth } from './text';

/**
 * The Outdoor Classic: one night a year the boards go up in the middle of a
 * football field. Three sides of the ground are full to the top row. The far
 * end is open, with the big screen in it and the city behind.
 */

const DAY: Daylight = {
  from: [-0.3, 0.35, 0.85], lit: [1.02, 1.04, 1.1], dim: [0.55, 0.62, 0.86],
  snow: '#eef4ff', shadow: '#3c6858',
};
/** From the boards to the front row, and how the seats climb. */
const FRONT = 232;
const ROWS = 17;
const UPPER = 13;
const rowDeep = (k: number): number => FRONT + k * 17 + (k >= ROWS ? 14 : 0);
const rowHigh = (k: number): number => (k < ROWS ? 20 + k * 11 : 20 + ROWS * 11 + 66 + (k - ROWS) * 15);
/** How high the seats are this far past the end of the rink. */
export const classicSeatsAt = (past: number): number => {
  const k = Math.floor((past - FRONT) / 17);
  return k < 0 ? 0 : rowHigh(Math.min(k, ROWS + UPPER - 1)) + 30;
};
/** Lights on towers: where, and which way they look. */
export const TOWERS: readonly V[] = [[-300, -330, 396], [SIDE + 300, -330, 396], [-640, 300, 620], [SIDE + 640, 300, 620], [-560, 1010, 620], [SIDE + 560, 1010, 620]];
/** Fires to stand beside. */
export const PITS: readonly V[] = [[-86, 196, 11], [SIDE + 86, 196, 11], [-86, 706, 11], [SIDE + 86, 706, 11]];

/** Somewhere in the stands for a camera to go off. */
export function classicSeat(): [number, number, number] {
  const k = Math.floor(Math.random() * ROWS);
  const [d, z] = [rowDeep(k) + 4, rowHigh(k) + 18];
  const end = Math.random();
  if (end < 0.5) return [Math.random() * 560 - 40, -d, z];
  return [end < 0.75 ? -d : SIDE + d, Math.random() * TOP, z];
}

/** Paint for the field, the signs and the flags, in the colours of both teams. */
export function paintClassic(kits: readonly [Kit, Kit], season: string): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(320, 256);
  g.imageSmoothingEnabled = false;
  // Numbers for the field, on nothing.
  ['10', '20', '30', '40', '50'].forEach((n, i) => drawText(g, n, i * 64 + 32, 2, '#e8f4ec', { size: 4, align: 0.5 }));
  // The name of the night, twice as wide as anything else.
  const navy = '#14285c';
  g.fillStyle = navy;
  g.fillRect(0, 34, 320, 30);
  g.fillStyle = '#c83040';
  g.fillRect(0, 34, 320, 2);
  g.fillRect(0, 62, 320, 2);
  drawText(g, 'OUTDOOR CLASSIC', 160, 41, '#ffffff', { size: 2, align: 0.5 });
  for (const x of [26, 294]) flake(g, x, 49, 10, '#a8d0ff');
  // Boards round the field.
  ([['HOT COCOA CO', '#6c3820', '#f4e4c8'], ['WOOLLY SOCKS', '#ffffff', '#b83040'], ['NORTH FREIGHT', '#ffffff', '#285898'], [season || 'PIXEL PIZZA', '#30343f', '#f8d050']] as const).forEach(([text, ink, ground], i) => {
    const [x, y] = [(i % 2) * 160, 66 + (i >> 1) * 30];
    g.fillStyle = ground;
    g.fillRect(x, y, 160, 30);
    const size = textWidth(text, 2) < 154 ? 2 : 1;
    drawText(g, text, x + 80, y + 15 - size * 3.5, ink, { size, align: 0.5 });
  });
  // Flags: one for each team, one for the night, and one that is only cold.
  const cloth: readonly (readonly [string, string])[] = [[plate(kits[0]), kits[0].trim], [plate(kits[1]), kits[1].trim], [navy, '#c83040'], ['#eef4ff', '#5088d8']];
  cloth.forEach(([ground, trim], i) => {
    const x = i * 80;
    g.fillStyle = ground;
    g.fillRect(x, 130, 80, 60);
    g.fillStyle = trim;
    g.fillRect(x, 130, 80, 5);
    g.fillRect(x, 185, 80, 5);
    if (i < 2) {
      const mark = logo(kits[i as 0 | 1], 42, '#ffffff');
      g.drawImage(mark, Math.round(x + 40 - mark.width / 2), Math.round(160 - mark.height / 2));
    } else flake(g, x + 40, 160, 19, i === 2 ? '#ffffff' : '#5088d8');
    g.fillStyle = 'rgba(0, 0, 16, 0.14)';
    for (const f of [18, 46, 68]) g.fillRect(x + f, 130, 5, 60);
  });
  // The carpet out to the rink, with both badges on it.
  g.fillStyle = '#a82438';
  g.fillRect(0, 192, 320, 64);
  g.fillStyle = '#f0f4ff';
  g.fillRect(0, 194, 320, 3);
  g.fillRect(0, 251, 320, 3);
  for (let i = 0; i < 5; i++) {
    if (i % 2) flake(g, i * 64 + 32, 224, 15, '#f0c8d0');
    else g.drawImage(logo(kits[i === 2 ? 1 : 0], 38, '#ffffff'), i * 64 + 13, 205);
  }
  return canvas;
}

function flake(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  for (let a = 0; a < 6; a++) {
    const [dx, dy] = [Math.cos((a * Math.PI) / 3 + 0.52), Math.sin((a * Math.PI) / 3 + 0.52)];
    for (let k = 0; k < r; k += 0.5) {
      g.fillRect(Math.round(x + dx * k), Math.round(y + dy * k), 2, 2);
      if (Math.abs(k - r * 0.62) < 0.3) for (const s of [-1, 1]) for (let j = 1; j < r * 0.34; j += 0.7) {
        const b = (a * Math.PI) / 3 + 0.52 + s * 0.9;
        g.fillRect(Math.round(x + dx * k + Math.cos(b) * j), Math.round(y + dy * k + Math.sin(b) * j), 2, 2);
      }
    }
  }
}

/** Places on that paint. */
const ART = {
  number: (i: number) => [(i * 64) / 320, 0, (i * 64 + 64) / 320, 32 / 256] as const,
  name: [0, 34 / 256, 1, 64 / 256] as const,
  board: (i: number) => [(i % 2) / 2, (66 + (i >> 1) * 30) / 256, (i % 2) / 2 + 0.5, (96 + (i >> 1) * 30) / 256] as const,
  flag: (i: number, k: number, n: number) => [(i * 80 + (k * 80) / n) / 320, 130 / 256, (i * 80 + ((k + 1) * 80) / n) / 320, 190 / 256] as const,
};

/** Fresh snow blown over a rink that was clean an hour ago. */
export function* dustIce(ice: HTMLCanvasElement): Generator<void, void> {
  const g = ice.getContext('2d')!;
  const rnd = scatter(1901);
  const [drift, fine] = [bumps(41, 58), bumps(42, 11)];
  g.fillStyle = 'rgba(250, 253, 255, 0.75)';
  for (let y = 0; y < ice.height; y += 1) {
    if (y % 40 === 39) yield;
    for (let x = (y % 2); x < ice.width; x += 2) {
      const v = drift(x, y * 1.15) + fine(x, y) * 0.35;
      if (v > 1.12 || (v > 0.98 && rnd() < 0.3)) g.fillRect(x, y, 1, 1);
    }
  }
}

export function* buildClassic(): Generator<void, ArenaMeshes> {
  const all = blankMeshes();
  const { solid, roof, flags, pennants, ribbon, board } = all;
  const rnd = scatter(2027);
  const props = new Props(all, rnd, DAY);
  layRink(all, true);
  buildBenches(all);

  const ring = (from: number, to: number, z: number, hex: string, stuff: number, near = hex) => {
    const path = edge(-from, 60);
    for (let i = 0; i + 1 < path.length; i++) {
      const [p, q] = [path[i]!, path[i + 1]!];
      solid.quad([p.x, p.y, z], [q.x, q.y, z], [...out(q, to - from), z], [...out(p, to - from), z], NONE, tint(near, 1, stuff), tint(hex, 1, stuff));
    }
  };
  yield;
  // Matting by the boards, a deck laid over the grass, then the field itself, white with old snow at the edges.
  ring(-RINK.boards + 1, 44, -0.5, '#6c7080', Stuff.Rubber);
  ring(44, 58, -0.45, '#c8d4e8', Stuff.Wood);
  ring(58, 62, 0.6, '#e4ecf8', Stuff.Snow);
  ring(62, 176, -0.5, '#3c8458', Stuff.Snow, '#48945c');
  ring(176, FRONT, -0.5, '#dce8f8', Stuff.Snow, '#c4d8e4');
  ring(FRONT, 900, -0.6, '#28304c', Stuff.Concrete);

  yield;
  // Yard lines, still there under the snow, with their numbers.
  const line = (x0: number, x1: number, y: number, half: number) => solid.quad([x0, y + half, -0.36], [x1, y + half, -0.36], [x1, y - half, -0.36], [x0, y - half, -0.36], NONE, tint('#e0f0e8', 1, Stuff.Snow));
  for (const s of [-1, 1]) {
    const X = (d: number) => (s < 0 ? -d : SIDE + d);
    for (let i = 0; i <= 14; i++) {
      const y = CENTER_Y + (i - 7) * 62;
      line(Math.min(X(64), X(174)), Math.max(X(64), X(174)), y, 1.4);
      for (let k = 1; k < 5; k++) line(Math.min(X(64), X(70)), Math.max(X(64), X(70)), y + k * 12.4, 0.7);
      if (i % 2 || i === 0 || i === 14) continue;
      const n = 4 - Math.abs(i - 7) / 2 + 0.5;
      const [cx, w, h] = [X(118), 26, 26];
      flags.quad([cx - w, y + h / 2, -0.3], [cx + w, y + h / 2, -0.3], [cx + w, y - h / 2, -0.3], [cx - w, y - h / 2, -0.3], ART.number(Math.max(0, Math.min(4, Math.floor(n)))), WHITE);
    }
  }
  yield;
  // Snow pushed into heaps, and patches the ploughs have missed.
  for (let i = 0; i < 70; i++) {
    const s = i % 2 ? 1 : -1;
    const d = 72 + rnd() * 110;
    props.heap(s < 0 ? -d : SIDE + d, -60 + rnd() * (TOP + 120), 9 + rnd() * 20, 7 + rnd() * 15, 0.6 + rnd() * 2.4, '#e0ecfa');
  }
  for (let i = 0; i < 34; i++) props.heap(-160 + rnd() * (SIDE + 320), -66 - rnd() * 110, 14 + rnd() * 24, 8 + rnd() * 14, 0.8 + rnd() * 3, '#e0ecfa');

  yield;
  // Boards round the edge of the field, one for everybody who paid.
  const wall = edge(-FRONT + 6, 72);
  wall.slice(1).forEach((b, i) => {
    const a = wall[i]!;
    const mid = (a.ny + b.ny) / 2;
    solid.quad([...out(a, 1), 0], [...out(b, 1), 0], [...out(b, 1), 19], [...out(a, 1), 19], NONE, tint('#24304c', 1));
    if (Math.hypot(b.x - a.x, b.y - a.y) > 40 && Math.abs(mid) !== 0.5) flags.quad([a.x, a.y, 1], [b.x, b.y, 1], [b.x, b.y, 18], [a.x, a.y, 18], ART.board(i % 4), [0.92, 0.95, 1.05, 1]);
  });

  yield;
  // The stands. The far end stops at the lower deck, and gives way to the city.
  const open = (s: Step) => s.ny < -0.35;
  yield;
  // What is behind the cameras is kept apart, so that it never gets in their way.
  const steps = (s: Step): Mesh => (s.ny > 0.35 ? all.nearSteps : roof);
  for (let k = 0; k < ROWS + UPPER; k++) {
    const [deep, z] = [rowDeep(k), rowHigh(k)];
    const rise = k < ROWS ? 11 : 15;
    const path = edge(-deep, 64);
    const light = k < ROWS ? 0.98 - k * 0.022 : 0.8 - (k - ROWS) * 0.026;
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      if (k >= ROWS && (open(a) || open(b))) continue;
      const m = steps(a);
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const shade = tint('#50586c', light, Stuff.Concrete);
      m.quad([a.x, a.y, z - rise], [b.x, b.y, z - rise], [b.x, b.y, z], [a.x, a.y, z], NONE, shade);
      m.quad([a.x, a.y, z], [b.x, b.y, z], [...out(b, 18), z], [...out(a, 18), z], NONE, tint('#3c4458', light, Stuff.Concrete));
      // A gap for the stairs every so often, in line all the way up.
      const stairs = Math.abs(a.nx) > 0.99 ? Math.abs(((a.y - CENTER_Y) / 190) % 1) < 0.17 : Math.abs(a.ny) > 0.99 ? Math.abs(((a.x - CENTER_X) / 170) % 1) < 0.18 : false;
      const tone: Color = [light * 0.94, light * 0.97, light * 1.08, 1];
      const cut = stairs && long > 30 ? 0.24 : 0;
      const at = (t: number): V => [a.x + (b.x - a.x) * t + a.nx * 6, a.y + (b.y - a.y) * t + a.ny * 6, z];
      const lean: V = [((a.nx + b.nx) / 2) * 3, ((a.ny + b.ny) / 2) * 3, 24];
      // Seen from in front, whichever side they are on.
      seatFans(m === roof ? all.fans : all.nearFans, at(cut), at(1), lean, [a.along + long * cut, b.along], k * 3 + 1, tone, m !== roof);
      if (cut) {
        const [p, q] = [at(0.02), at(cut - 0.02)];
        m.quad([p[0], p[1], z + 0.4], [q[0], q[1], z + 0.4], [q[0] + a.nx * 9, q[1] + a.ny * 9, z + rise * 0.7], [p[0] + a.nx * 9, p[1] + a.ny * 9, z + rise * 0.7], NONE, tint('#b0b8cc', light, Stuff.Stairs));
      }
    }
  }
  yield;
  // Between the decks: boxes with their lights on, a ring of moving lights, and the rail above it.
  const deck = edge(-(rowDeep(ROWS) - 4), 64);
  const [low, high] = [rowHigh(ROWS - 1) + 10, rowHigh(ROWS) - 15];
  deck.slice(1).forEach((b, i) => {
    const a = deck[i]!;
    if (open(a) || open(b)) return;
    const m = steps(a);
    const face = (z0: number, z1: number, c: Color, far = c, d = 0) => m.quad([...out(a, d), z0], [...out(b, d), z0], [...out(b, d), z1], [...out(a, d), z1], NONE, c, far);
    face(low - 14, low + 8, tint('#2c3450', 1, Stuff.Panel));
    face(low + 8, low + 27, [1.05, 0.72, 0.38, 1], [1.2, 0.98, 0.6, 1]);
    for (const t of [0, 0.25, 0.5, 0.75]) {
      const [x, y] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
      m.box(x - 1.2, y - 1.2, low + 8, x + 1.2, y + 1.2, low + 27, '#2c3450');
      if (rnd() < 0.7) m.box(x + a.ny * 7 - 3, y - a.nx * 7 - 3, low + 8, x + a.ny * 7 + 3, y - a.nx * 7 + 3, low + 19, '#40303c');
    }
    face(low + 27, high - 14, tint('#2c3450', 1, Stuff.Panel));
    if (m === roof) ribbon.quad([...out(a, -1), high - 14], [...out(b, -1), high - 14], [...out(b, -1), high], [...out(a, -1), high], [a.along / RIBBON_WIDE, 0, b.along / RIBBON_WIDE, 13 / 32], WHITE);
    face(high, high + 3, tint('#c0cce4', 1), undefined, -1);
  });
  yield;
  // The wall behind the last row, flags all along it, and snow on the top.
  const last = rowDeep(ROWS + UPPER - 1) + 20;
  const crest = rowHigh(ROWS + UPPER - 1);
  const rim = edge(-last, 96);
  rim.slice(1).forEach((b, i) => {
    const a = rim[i]!;
    // The camera has nothing to see at the near end.
    if (open(a) || open(b) || steps(a) !== roof) return;
    roof.quad([a.x, a.y, crest - 14], [b.x, b.y, crest - 14], [b.x, b.y, crest + 34], [a.x, a.y, crest + 34], NONE, tint('#343c5c', 1, Stuff.Panel));
    roof.quad([...out(a, -1), crest + 34], [...out(b, -1), crest + 34], [...out(b, -1), crest + 38], [...out(a, -1), crest + 38], NONE, tint(DAY.snow, 0.95));
    fly(roof, pennants, a.x, a.y, crest + 34, 46, i % 4, 40);
  });
  const far = edge(-(rowDeep(ROWS - 1) + 19), 96);
  far.slice(1).forEach((b, i) => {
    const a = far[i]!;
    if (!open(a) && !open(b)) return;
    const z = rowHigh(ROWS - 1);
    roof.quad([a.x, a.y, z - 14], [b.x, b.y, z - 14], [b.x, b.y, z + 26], [a.x, a.y, z + 26], NONE, tint('#343c5c', 1, Stuff.Panel));
    roof.quad([...out(a, -1), z + 26], [...out(b, -1), z + 26], [...out(b, -1), z + 30], [...out(a, -1), z + 30], NONE, tint(DAY.snow, 0.95));
    if (Math.abs(a.x - CENTER_X) > 170) fly(roof, pennants, a.x, a.y, z + 26, 40, i % 4, 34);
  });

  yield;
  // The big screen in the open end, on legs, with the name of the night above it.
  const [sy, sz] = [-FRONT - 306, 262];
  for (const x of [CENTER_X - 104, CENTER_X + 104]) {
    roof.box(x - 7, sy - 16, 0, x + 7, sy - 4, sz + 130, '#3c4668', Stuff.Panel);
    for (let z = 60; z < sz; z += 40) pipe(roof, [[x - 7, sy - 4, z], [x + 7, sy - 4, z + 40]], 1, '#5c688c', 4);
  }
  roof.box(CENTER_X - 136, sy - 10, sz - 8, CENTER_X + 136, sy, sz + 134, '#1c2440', Stuff.Panel);
  board.quad([CENTER_X - 130, sy + 0.8, sz], [CENTER_X + 130, sy + 0.8, sz], [CENTER_X + 130, sy + 0.8, sz + 126], [CENTER_X - 130, sy + 0.8, sz + 126], SCREEN.score, WHITE);
  roof.box(CENTER_X - 148, sy - 8, sz + 136, CENTER_X + 148, sy + 1, sz + 168, '#24304c', Stuff.Panel);
  flags.quad([CENTER_X - 144, sy + 2, sz + 138], [CENTER_X + 144, sy + 2, sz + 138], [CENTER_X + 144, sy + 2, sz + 166], [CENTER_X - 144, sy + 2, sz + 166], ART.name, [1.15, 1.15, 1.15, 1]);
  props.heap(CENTER_X, sy - 4, 150, 7, 7, DAY.snow, roof, 1, sz + 168);
  for (const [s, i] of [[-1, 0], [1, 1]] as const) {
    const x = CENTER_X + s * 186;
    roof.box(x - 42, sy - 8, sz + 10, x + 42, sy - 1, sz + 78, '#1c2440', Stuff.Panel);
    flags.quad([x - 40, sy, sz + 12], [x + 40, sy, sz + 12], [x + 40, sy, sz + 76], [x - 40, sy, sz + 76], [(i * 80) / 320, 130 / 256, (i * 80 + 80) / 320, 190 / 256], [1.1, 1.1, 1.1, 1]);
  }

  yield;
  // Lights, on towers taller than anything else for a mile.
  for (const [x, y, z] of TOWERS) {
    const [dx, dy] = [CENTER_X - x, CENTER_Y - y];
    const long = Math.hypot(dx, dy);
    const [fx, fy, ux, uy] = [dx / long, dy / long, -dy / long, dx / long];
    for (const s of [-1, 1]) pipe(roof, [[x + ux * 16 * s, y + uy * 16 * s, 0], [x + ux * 8 * s, y + uy * 8 * s, z - 30]], 3.4, '#5c6888', 6);
    for (let h = 30; h < z - 60; h += 52) for (const s of [-1, 1]) {
      const w = 16 - (h / z) * 8;
      pipe(roof, [[x + ux * w * s, y + uy * w * s, h], [x - ux * w * s, y - uy * w * s, h + 52]], 1.3, '#4c5878', 4);
    }
    const at = (s: number, h: number, near: number): V => [x + ux * s + fx * near, y + uy * s + fy * near, z + h];
    for (const h of [-27, -9, 9, 27]) roof.quad(at(-44, h - 1.6, 1), at(44, h - 1.6, 1), at(44, h + 1.6, 1), at(-44, h + 1.6, 1), NONE, tint('#3c4460', 1));
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const [s, h] = [(i - 2.5) * 14.6, (j - 1.5) * 18];
      roof.quad(at(s - 6, h - 7, 2), at(s + 6, h - 7, 2), at(s + 6, h + 7, 2), at(s - 6, h + 7, 2), NONE, tint('#5c6480', 1));
      roof.quad(at(s - 4.6, h - 5.4, 3), at(s + 4.6, h - 5.4, 3), at(s + 4.6, h + 5.4, 3), at(s - 4.6, h + 5.4, 3), NONE, [1.5, 1.5, 1.42, 1]);
    }
  }

  yield;
  // The way in: a carpet from the stands, flags and small trees with lights beside it, and two sticks crossed over it.
  const gate = CENTER_X + 150;
  for (let k = 0; k < 4; k++) {
    const [y0, y1] = [-46 - k * 45, -91 - k * 45];
    // Read from the stands down to the ice.
    const [u0, u1] = [1 - k / 4, 1 - (k + 1) / 4];
    const put = (x: number, y: number, u: number, v: number) => flags.data.push(x, y, 0.3, u, v, 1, 1, 1, 1);
    const [v0, v1] = [192 / 256, 1];
    for (const [x, y, u, v] of [[gate - 17, y0, u0, v0], [gate + 17, y0, u0, v1], [gate + 17, y1, u1, v1], [gate - 17, y0, u0, v0], [gate + 17, y1, u1, v1], [gate - 17, y1, u1, v0]] as const) put(x, y, u, v);
  }
  solid.box(gate - 19, -230, 0, gate + 19, -228, 34, '#10141f');
  for (const s of [-1, 1]) {
    solid.box(gate + s * 21 - 3, -231, 0, gate + s * 21 + 3, -225, 40, '#c0cce4', Stuff.Panel);
    const y = -118;
    pipe(solid, [[gate + s * 40, y, 0], [gate + s * 36, y, 5], [gate - s * 34, y, 112]], 2.6, (i, k) => (i === 2 ? '#30343f' : k % 4 < 2 ? '#d8a850' : '#c89440'), 6);
    pipe(solid, [[gate + s * 38, y, 3], [gate + s * 50, y, 2.6], [gate + s * 62, y, 7]], 4.4, '#282c38', 6);
    pipe(solid, [[gate - s * 28, y, 103], [gate - s * 34, y, 112]], 3.4, '#f0f4ff', 6);
    for (let k = 0; k < 4; k++) {
      const [tx, ty] = [gate + s * 32, -62 - k * 40];
      if (Math.abs(ty - y) < 14) continue;
      props.spruce(solid, tx, ty, 32 + rnd() * 8, '#2c6c50', 5);
      for (let i = 0; i < 11; i++) {
        const t = i / 11;
        const c = BULB_HUES[i % 5]!;
        const [bx, by, bz] = [tx + Math.cos(i * 2.2) * 8 * (1 - t), ty + Math.sin(i * 2.2) * 8 * (1 - t), 7 + t * 26];
        solid.box(bx - 0.9, by - 0.9, bz, bx + 0.9, by + 0.9, bz + 1.8, c);
      }
    }
  }
  solid.box(gate - 13, -119.4, 60, gate + 13, -116.6, 77, '#14285c');
  flags.quad([gate - 12, -116, 61], [gate + 12, -116, 61], [gate + 12, -116, 76], [gate - 12, -116, 76], [160 / 320, 130 / 256, 240 / 320, 190 / 256], WHITE);

  yield;
  // A small rink of their own, for the children who skated out with the teams.
  const [cx, cy] = [-196, 470];
  for (let i = 0; i < 24; i++) {
    const at = (n: number, r: number, z: number): V => [cx + Math.cos((n / 24) * Math.PI * 2) * 74 * r, cy + Math.sin((n / 24) * Math.PI * 2) * 108 * r, z];
    solid.quad(at(i, 0, -0.24), at(i, 0, -0.24), at(i + 1, 1, -0.24), at(i, 1, -0.24), NONE, tint(i % 2 ? '#b8d8f0' : '#b0d0ec', 1));
    props.face(solid, at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, 1.05, 8), at(i, 1.05, 8), '#f0f6ff', 1, true);
    props.face(solid, at(i, 1.05, 8), at(i + 1, 1.05, 8), at(i + 1, 1.16, 0), at(i, 1.16, 0), DAY.snow, Stuff.Snow, true);
  }
  yield;
  // Tents in both corners, trucks behind them, and a stage for whoever sings at the intermission.
  const tent = (x: number, y: number, a: string, b: string) => {
    for (const dx of [-20, 20]) for (const dy of [-16, 16]) pipe(solid, [[x + dx, y + dy, 0], [x + dx, y + dy, 28]], 0.9, '#c8d0e4', 4);
    for (let i = 0; i < 4; i++) {
      const [p, q] = [[[-22, -18], [22, -18], [22, 18], [-22, 18]][i]!, [[22, -18], [22, 18], [-22, 18], [-22, -18]][i]!];
      props.face(solid, [x + p[0]!, y + p[1]!, 28], [x + q[0]!, y + q[1]!, 28], [x, y, 44], [x, y, 44], i % 2 ? a : b, 1, true);
      solid.quad([x + p[0]!, y + p[1]!, 23], [x + q[0]!, y + q[1]!, 23], [x + q[0]!, y + q[1]!, 28], [x + p[0]!, y + p[1]!, 28], NONE, tint(i % 2 ? b : a, 0.95));
    }
    solid.box(x - 15, y - 3, 9, x + 15, y + 5, 11, '#b08860', Stuff.Wood);
    solid.box(x - 13, y - 1, 11, x - 5, y + 3, 17, '#c8d0e4');
  };
  tent(-104, 70, '#24448c', '#f0f4ff');
  tent(SIDE + 104, 70, '#c83040', '#f0f4ff');
  tent(-104, 826, '#c83040', '#f0f4ff');
  tent(SIDE + 104, 826, '#24448c', '#f0f4ff');
  const [px, py] = [SIDE + 196, 450];
  solid.box(px - 46, py - 74, 0, px + 40, py + 74, 14, '#24304c', Stuff.Panel);
  for (const y of [py - 72, py + 72]) for (const x of [px - 40, px + 36]) pipe(solid, [[x, y, 14], [x, y, 84]], 1.6, '#7c88a8', 4);
  for (const y of [py - 72, py + 72]) pipe(solid, [[px - 40, y, 84], [px + 36, y, 84]], 1.6, '#7c88a8', 4);
  for (const x of [px - 40, px + 36]) pipe(solid, [[x, py - 72, 84], [x, py + 72, 84]], 1.6, '#7c88a8', 4);
  for (let i = 0; i < 9; i++) solid.box(px - 43, py - 62 + i * 15, 76, px - 38, py - 55 + i * 15, 82, i % 2 ? '#ffd070' : '#70b0ff');
  for (const y of [py - 58, py + 58]) solid.box(px - 36, y - 10, 14, px - 18, y + 10, 54, '#181c2c');
  props.cone(solid, px + 6, py, 14, 13, 30, 13, '#c83040', { sides: 10 });
  props.cone(solid, px + 6, py, 30, 13, 30.6, 0, '#f0f4ff', { sides: 10 });

  yield;
  // Along the boards: heaters, fires, cables, cameras on cranes, and somebody always shovelling.
  for (const [x, y] of PITS) {
    props.cone(solid, x, y, 0, 8, 7, 9.5, '#6c7488', { sides: 9 });
    props.cone(solid, x, y, 7, 9.5, 7.4, 6, '#30343f', { sides: 9 });
    props.heap(x, y, 6, 6, 3, '#f87830', solid, 1, 6);
  }
  for (const [x, y] of [[-60, 130], [-62, 640], [SIDE + 60, 240], [SIDE + 60, 640], [120, -58], [240, -60]] as const) {
    props.cone(solid, x, y, 0, 6, 4, 5, '#a0a8bc', { sides: 8 });
    pipe(solid, [[x, y, 4], [x, y, 38]], 1.1, '#c0c8dc', 5);
    props.cone(solid, x, y, 36, 3, 42, 3, '#f89048', { sides: 8 });
    props.cone(solid, x, y, 42, 11, 45, 2, '#c0c8dc', { sides: 10 });
  }
  for (const [x, y, dir] of [[-74, 330, 1], [SIDE + 74, 540, -1]] as const) {
    solid.box(x - 9, y - 9, 0, x + 9, y + 9, 10, '#30343f');
    pipe(solid, [[x, y, 10], [x, y, 42]], 2, '#48506c', 6);
    pipe(solid, [[x - dir * 26, y, 34], [x, y, 44], [x + dir * 46, y - 14, 64]], 1.6, '#c0c8dc', 5);
    solid.box(x + dir * 46 - 5, y - 20, 55, x + dir * 46 + 5, y - 8, 64, '#181c2c');
    solid.box(x + dir * 46 - 1.4, y - 22, 57, x + dir * 46 + 1.4, y - 20, 62, '#88a8d8');
    solid.box(x + dir * 46 + 2, y - 9, 64, x + dir * 46 + 4, y - 7, 65.4, '#f83030');
    solid.box(x - dir * 26 - 5, y - 5, 28, x - dir * 26 + 5, y + 5, 40, '#48506c');
  }
  for (const [y0, y1, s] of [[20, 420, -1], [480, 880, 1], [40, 380, 1]] as const) {
    const path = Array.from({ length: 13 }, (_, i) => [s < 0 ? -50 - Math.sin(i * 1.3) * 4 : SIDE + 50 + Math.sin(i * 1.3) * 4, y0 + ((y1 - y0) * i) / 12, 0.4] as V);
    pipe(solid, path, 0.9, '#282c38', 4);
  }
  for (const [x, y] of [[-70, 562], [SIDE + 68, 320], [40, -52]] as const) props.shovel(x, y, '#c83040');
  props.bag(-66, 250, '#24448c');
  props.bag(SIDE + 66, 730, '#c83040');
  yield;
  // Two bottles of something at each end, twelve feet tall.
  for (const [x, y, c] of [[-150, -96, '#c83040'], [60, -120, '#24448c']] as const) {
    props.cone(solid, x, y, 0, 13, 44, 12.4, c, { sides: 12 });
    props.cone(solid, x, y, 13, 13.4, 32, 13, '#f0f4ff', { sides: 12 });
    props.cone(solid, x, y, 44, 12.4, 58, 5, c, { sides: 12 });
    props.cone(solid, x, y, 58, 5.4, 66, 5.4, '#f0f4ff', { sides: 9 });
    props.heap(x, y, 6, 6, 3, DAY.snow, solid, 1, 66);
  }

  yield;
  // Early evening, with snow in the air, and the city with its lamps on.
  const sky: readonly (readonly [number, string])[] = [[-20, '#f8c890'], [110, '#f0a890'], [230, '#b888a8'], [380, '#6c78b4'], [600, '#38509c'], [900, '#203478'], [1300, '#101c4c']];
  for (let i = 0; i + 1 < sky.length; i++) horizon(roof, 1460, 40, () => sky[i]![0], () => sky[i + 1]![0], tint(sky[i]![1], 1), tint(sky[i + 1]![1], 1));
  for (const [a, z, w] of [[-2.2, 420, 200], [-1.1, 350, 220], [-0.4, 480, 180], [-2.8, 500, 190], [0.9, 420, 200], [2.2, 460, 210]] as const) props.cloud(a, z, w, '#8484b8', '#e09c9c', 1440);
  for (const layer of [0, 1]) for (let i = 0; i < 46; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / 46 - 0.5) * 2.5 + layer * 0.02;
    const away = layer ? 1180 : 1330;
    const [x, y] = [CENTER_X + Math.cos(a) * away, CENTER_Y + Math.sin(a) * away];
    const middle = 1 - Math.min(1, Math.abs(a + Math.PI / 2) / 1.25);
    const h = (layer ? 90 : 170) + rnd() * (layer ? 110 : 190) * (0.4 + middle);
    const w = 16 + rnd() * 20;
    const hex = layer ? ['#34406c', '#3c4878', '#2c3862'][i % 3]! : ['#5c6494', '#54609c', '#6c6c9c'][i % 3]!;
    roof.box(x - w, y - 14, 0, x + w, y + 14, h, hex);
    if (i % 4 === 0) roof.box(x - w * 0.6, y - 9, h, x + w * 0.6, y + 9, h + 22, hex);
    if (i % 7 === 0) {
      roof.box(x - 1.4, y - 1.4, h, x + 1.4, y + 1.4, h + 64, hex);
      roof.box(x - 2.4, y - 2.4, h + 64, x + 2.4, y + 2.4, h + 68, '#ff5048');
    }
    // Whoever is working late.
    for (let r = 14; r < h - 8; r += 13) for (let c = -w + 4; c < w - 5; c += 8) if (rnd() < (layer ? 0.42 : 0.3)) roof.quad([x + c, y + 14.6, r], [x + c + 4.4, y + 14.6, r], [x + c + 4.4, y + 14.6, r + 6], [x + c, y + 14.6, r + 6], NONE, tint(rnd() < 0.8 ? '#ffd080' : '#a8d0ff', layer ? 1.05 : 0.9));
  }
  return all;
}

/** A flag on a pole. It ripples. */
function fly(poles: Mesh, cloth: Mesh, x: number, y: number, z: number, tall: number, which: number, wide: number): void {
  pipe(poles, [[x, y, z], [x, y, z + tall]], 1.1, '#c0cce4', 4);
  for (let k = 0; k < 4; k++) cloth.quad([x + (k * wide) / 4, y, z + tall - wide * 0.72], [x + ((k + 1) * wide) / 4, y, z + tall - wide * 0.72], [x + ((k + 1) * wide) / 4, y, z + tall], [x + (k * wide) / 4, y, z + tall], ART.flag(which, k, 4), WHITE);
}
