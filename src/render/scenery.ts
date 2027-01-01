import { BENCHES, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import { bumps, creaseSize, edge, ICE_ROWS, Mesh, RISE, Stuff, tint } from './arena';
import type { ArenaMeshes, Color, Step, V } from './arena';
import { rgb } from './figure';
import { pipe } from './net';
import { drawText, makeCanvas, textWidth } from './text';

/** Things to build places outside from: ice, snow, trees, houses and skies. */

export type Rnd = () => number;
export type Pair = readonly [string, string];
export const NONE = [0, 0, 0, 0] as const;
export const WHITE: Color = [1, 1, 1, 1];
export const TOP = RINK.height;
export const SIDE = RINK.width;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;


/** Coloured dots on a sheet of ice, in rink units. */
export class Sheet {
  private readonly img: ImageData;
  private readonly px: Uint32Array;
  private readonly g: CanvasRenderingContext2D;
  readonly canvas: HTMLCanvasElement;

  constructor() {
    [this.canvas, this.g] = makeCanvas(RINK.width, ICE_ROWS);
    this.img = this.g.createImageData(RINK.width, ICE_ROWS);
    this.px = new Uint32Array(this.img.data.buffer);
  }

  static pack(hex: string): number {
    const [r, g, b] = rgb(hex) as [number, number, number];
    return (255 << 24) | (b << 16) | (g << 8) | r;
  }

  /** Every dot in turn. `gap` is how far it is from the boards. */
  *each(color: (x: number, y: number, gap: number, odd: boolean) => number): Generator<void> {
    const r = RINK.cornerRadius;
    for (let j = 0; j < ICE_ROWS; j++) {
      // A breath every so often, so that nothing on screen stops for it.
      if (j % 8 === 7) yield;
      const y = (j + 0.5) / RISE;
      const ey = Math.max(r + RINK.boards - y, y - (RINK.height - RINK.boards - r), 0);
      for (let x = 0; x < RINK.width; x++) {
        const ex = Math.max(r + RINK.boards - x, x - (RINK.width - RINK.boards - r), 0);
        this.px[j * RINK.width + x] = color(x, y, r - (ex && ey ? Math.hypot(ex, ey) : Math.max(ex, ey)), (x + j) % 2 === 1);
      }
    }
  }

  dot(x: number, y: number, color: number): void {
    const [i, j] = [Math.floor(x), Math.floor(y * RISE)];
    if (i >= 0 && i < RINK.width && j >= 0 && j < ICE_ROWS) this.px[j * RINK.width + i] = color;
  }

  /** A box, coloured wherever `test` holds, in two shades checkered together. */
  fill(x0: number, y0: number, x1: number, y1: number, pair: Pair, test: (x: number, y: number) => boolean): void {
    const [a, b] = pair.map(Sheet.pack) as [number, number];
    for (let j = Math.floor(y0 * RISE); j <= y1 * RISE; j++) {
      const y = (j + 0.5) / RISE;
      for (let x = Math.floor(x0); x <= x1; x++) if (test(x + 0.5, y)) this.dot(x, y, (x + j) % 2 ? a : b);
    }
  }

  /** A crack or a scratch: a wandering line that sometimes splits in two. */
  crack(rnd: Rnd, x: number, y: number, way: number, long: number, light: number, dark: number): void {
    for (let i = 0; i < long; i++) {
      way += (rnd() - 0.5) * 0.5;
      x += Math.cos(way);
      y += Math.sin(way);
      this.dot(x, y, light);
      if (i % 3) this.dot(x + 1, y + 1.2, dark);
      if (long - i > 24 && rnd() < 0.014) this.crack(rnd, x, y, way + (rnd() < 0.5 ? 0.8 : -0.8), (long - i) * 0.55, light, dark);
    }
  }

  done(): HTMLCanvasElement {
    this.g.putImageData(this.img, 0, 0);
    return this.canvas;
  }

  /** Words on the ice, as faint as asked. */
  words(text: string, y: number, color: string, size: number, strength: number): void {
    const [word, w] = makeCanvas(textWidth(text, size), size * 7);
    drawText(w, text, 0, 0, color, { size });
    this.g.globalAlpha = strength;
    this.g.imageSmoothingEnabled = false;
    this.g.drawImage(word, Math.round(CENTER_X - word.width / 2), Math.round((y - word.height / 2) * RISE), word.width, Math.round(word.height * RISE));
    this.g.globalAlpha = 1;
  }
}

/** Goal lines and creases, done by hand with a brush, so they wander. */
export function brushed(sheet: Sheet, red: Pair, crease: Pair, wander: (x: number, y: number) => number): void {
  for (const side of [0, 1] as const) {
    const line = goalLineY(side);
    const out = outward(side);
    const [size, far] = [creaseSize(), creaseSize() + 11];
    sheet.fill(CENTER_X - far, line - far, CENTER_X + far, line + far, crease, (x, y) => (y - line) * out > 0 && Math.hypot(x - CENTER_X, y - line) < size - 1 + wander(x, y) * 3 && wander(x * 3, y * 3) > 0.32);
    sheet.fill(CENTER_X - far, line - far, CENTER_X + far, line + far, red, (x, y) => (y - line) * out > 0 && Math.abs(Math.hypot(x - CENTER_X, y - line) - size - wander(x, y) * 3) < 1.5);
    sheet.fill(0, line - 5, SIDE, line + 5, red, (x, y) => Math.abs(y - line - (wander(x, line) - 0.5) * 3) < 1.6 && wander(x * 4, y) > 0.2);
  }
}


export const out = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;

/** The ice, cut to its rounded shape as a fan from the middle. */
export function layIce(ice: Mesh): void {
  const rim = edge(RINK.boards - 1, 60);
  for (let i = 0; i + 1 < rim.length; i++) {
    for (const s of [{ x: CENTER_X, y: CENTER_Y }, rim[i]!, rim[i + 1]!]) ice.data.push(s.x, s.y, 0, s.x / RINK.width, (s.y * RISE) / ICE_ROWS, ...WHITE);
  }
}


/** A ring far away: the sky, or a line of hills. `at` gives the height round the circle. */
export function horizon(m: Mesh, away: number, steps: number, low: (a: number) => number, high: (a: number) => number, from: Color, to: Color): void {
  const at = (i: number, z: (a: number) => number): V => {
    const a = (i / steps) * Math.PI * 2;
    return [CENTER_X + Math.cos(a) * away, CENTER_Y + Math.sin(a) * away, z(a)];
  };
  for (let i = 0; i < steps; i++) m.quad(at(i, low), at(i + 1, low), at(i + 1, high), at(i, high), NONE, from, to);
}

export const ridge = (seed: number, base: number, rough: number) => {
  const [big, small] = [bumps(seed, 1), bumps(seed + 9, 0.14)];
  return (a: number) => base + (big(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9) - 0.3) * base * 1.3 + small(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9) * rough;
};


/** A sign on two posts. `row` is which one, from the picture they are painted on. */
export function sign(all: ArenaMeshes, x: number, y: number, z: number, w: number, h: number, row: number): void {
  for (const dx of [-w * 0.36, w * 0.36]) all.solid.box(x + dx - 1.2, y - 2.4, 0, x + dx + 1.2, y - 0.6, z + h + 2, '#6c5040');
  all.solid.box(x - w / 2 - 0.8, y - 0.8, z - 0.8, x + w / 2 + 0.8, y - 0.2, z + h + 0.8, '#4c3428');
  all.flags.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y, z + h], [x - w / 2, y, z + h], [0, row / 4, 1, (row + 1) / 4], WHITE);
}

/** Whether the edge of the rink is cleared away here, for the benches or the penalty boxes. */
export const cleared = (s: Step): boolean =>
  (s.nx === -1 && Math.abs(s.y - CENTER_Y) < BENCHES.across + BENCHES.half + 6) || (s.nx === 1 && Math.abs(s.y - CENTER_Y) < BENCHES.box + BENCHES.boxHalf + 8);

export function paintSigns(lines: readonly (readonly [string, string, string])[]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(128, 128);
  lines.forEach(([text, ink, ground], i) => {
    g.fillStyle = ground;
    g.fillRect(0, i * 32, 128, 32);
    g.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (const y of [10, 21]) g.fillRect(0, i * 32 + y, 128, 1);
    const long = textWidth(text, 2);
    const size = long <= 150 ? 2 : 1;
    drawText(g, text, 64, i * 32 + 16 - size * 3.5, ink, { size, align: 0.5, wide: size === 2 ? Math.min(1, 120 / long) : 1 });
  });
  return canvas;
}

/** The colours a string of bulbs comes in. */
export const BULB_HUES = ['#ffd070', '#ff7060', '#70e090', '#70a8ff', '#ffb050'] as const;

/** Where the light comes from, what it does to whatever faces it, and what the shade does to the rest. */
export interface Daylight { from: V; lit: V; dim: V; snow: string; shadow: string }

/** Puts scenery up in one kind of light. */
export class Props {
  constructor(readonly all: ArenaMeshes, readonly rnd: Rnd, readonly day: Daylight) {}

  /** A colour, as it looks on something facing this way. */
  on(hex: string, n: V, stuff = 1): Color {
    const { from, lit, dim } = this.day;
    const long = Math.hypot(...n) || 1;
    const t = clamp(((n[0] * from[0] + n[1] * from[1] + n[2] * from[2]) / long) * 0.62 + 0.42, 0, 1);
    const [r, g, b] = tint(hex, 1);
    return [r * mix(dim[0], lit[0], t), g * mix(dim[1], lit[1], t), b * mix(dim[2], lit[2], t), stuff];
  }

  /** A flat piece, lit by the way it faces. */
  face(m: Mesh, a: V, b: V, c: V, d: V, hex: string, stuff = 1, up = false): void {
    const [p, q] = [[c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]]] as const;
    const n: V = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
    m.quad(a, b, c, d, NONE, this.on(hex, up && n[2] < 0 ? [-n[0], -n[1], -n[2]] : n, stuff));
  }

  /** Something round that narrows, from flat faces. `ragged` pulls every other corner in and up, like branches. */
  cone(m: Mesh, x: number, y: number, z0: number, r0: number, z1: number, r1: number, hex: string, { sides = 8, turn = 0, stuff = 1, ragged = 0, low = '' } = {}): void {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [turn + (i / sides) * Math.PI * 2, turn + ((i + 1) / sides) * Math.PI * 2];
      const at = (t: number, r: number, z: number, in_: boolean): V => [x + Math.cos(t) * r * (in_ ? 1 - ragged : 1), y + Math.sin(t) * r * (in_ ? 1 - ragged : 1), z + (in_ ? r * ragged * 0.35 : 0)];
      const mid = (a + b) / 2;
      const n: V = [Math.cos(mid), Math.sin(mid), (r0 - r1) / Math.max(1, z1 - z0)];
      const odd = ragged > 0 && i % 2 === 1;
      m.quad(at(a, r0, z0, odd), at(b, r0, z0, ragged > 0 && !odd), at(b, r1, z1, false), at(a, r1, z1, false), NONE, this.on(low || hex, n, stuff), this.on(hex, n, stuff));
    }
  }

  /** The long shadow of something standing on the snow. */
  shade(x: number, y: number, long: number, wide: number, tip = 0): void {
    const { from, shadow } = this.day;
    const far = Math.hypot(from[0], from[1]) || 1;
    const [dx, dy] = [-from[0] / far, -from[1] / far];
    const [px, py] = [-dy, dx];
    const at = (d: number, s: number): V => [x + dx * d + px * s, y + dy * d + py * s, -0.32];
    this.all.solid.quad(at(0, -wide), at(0, wide), at(long, wide * tip), at(long, -wide * tip), NONE, tint(shadow, 1, Stuff.Snow));
  }

  /** A spruce: skirts of ragged branches, each with its own load of snow. */
  spruce(m: Mesh, x: number, y: number, tall: number, green: string, tiers = 6, snowy = 0.55): void {
    const { rnd, day } = this;
    const wide = tall * (0.21 + rnd() * 0.07);
    const turn = rnd() * 3;
    this.cone(m, x, y, -1, tall * 0.035, tall * 0.16, tall * 0.03, '#5c4438', { sides: 5, turn });
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers;
      const low = tall * (0.1 + t * 0.78);
      const high = Math.min(tall, low + (tall / tiers) * (1.75 - t * 0.35));
      const r = wide * (1 - t) ** 0.85 * (0.92 + rnd() * 0.16);
      const spin = turn + k * 1.1;
      this.cone(m, x, y, low, r, high, k === tiers - 1 ? 0 : r * 0.12, green, { sides: 10, turn: spin, ragged: 0.24, low: '#1c4038' });
      // Snow sits on the branches, not under them.
      if (rnd() < snowy + 0.4) this.cone(m, x, y, mix(low, high, 0.3), r * 0.8, high + 0.6, 0, day.snow, { sides: 10, turn: spin, ragged: 0.42 });
    }
  }

  /** A far-off tree, for filling a hillside. */
  distant(m: Mesh, x: number, y: number, tall: number, green: string): void {
    const turn = this.rnd() * 3;
    this.cone(m, x, y, tall * 0.04, tall * 0.22, tall * 0.62, tall * 0.05, green, { sides: 5, turn });
    this.cone(m, x, y, tall * 0.5, tall * 0.125, tall, 0, this.rnd() < 0.3 ? '#b8ccd4' : green, { sides: 5, turn: turn + 0.6 });
  }

  /** A tree that has lost its leaves. Birches are white, with black scars. */
  bare(m: Mesh, x: number, y: number, tall: number, bark: string, birch = false): void {
    const { rnd } = this;
    const limb = (p: V, dx: number, dy: number, long: number, thick: number, left: number) => {
      const q: V = [p[0] + dx * long, p[1] + dy * long, p[2] + long * Math.max(0.35, 1 - Math.hypot(dx, dy) * 0.45)];
      const mid: V = [mix(p[0], q[0], 0.5) + (rnd() - 0.5) * thick * 2, mix(p[1], q[1], 0.5) + (rnd() - 0.5) * thick * 2, mix(p[2], q[2], 0.5)];
      const path = birch && left > 1 ? [p, [mix(p[0], mid[0], 0.45), mix(p[1], mid[1], 0.45), mix(p[2], mid[2], 0.45)] as V, [mix(p[0], mid[0], 0.55), mix(p[1], mid[1], 0.55), mix(p[2], mid[2], 0.55)] as V, mid, [mix(mid[0], q[0], 0.4), mix(mid[1], q[1], 0.4), mix(mid[2], q[2], 0.4)] as V, [mix(mid[0], q[0], 0.5), mix(mid[1], q[1], 0.5), mix(mid[2], q[2], 0.5)] as V, q] : [p, mid, q];
      pipe(m, path, thick, (i) => (birch && left > 1 && (i === 1 || i === 4) ? '#30343f' : left < 2 && birch ? '#6c5048' : bark), left > 1 ? 5 : 3, 0.95);
      if (left > 0) for (let i = 0; i < 3; i++) limb(q, dx * 0.7 + (rnd() - 0.5) * 1.5, dy * 0.7 + (rnd() - 0.5) * 1.5, long * (0.5 + rnd() * 0.22), thick * 0.58, left - 1);
    };
    limb([x, y, -1], (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16, tall * 0.4, tall * 0.022, 3);
  }

  /** A low heap of snow, or anything else round-topped. */
  heap(x: number, y: number, rx: number, ry: number, tall: number, hex = this.day.snow, m = this.all.solid, stuff: number = Stuff.Snow, z = -0.4): void {
    const sides = 10;
    const wob = Array.from({ length: sides }, () => 0.85 + this.rnd() * 0.3);
    const at = (i: number, k: number): V => {
      const a = (i / sides) * Math.PI * 2;
      const [r, h] = [[1, 0], [0.8, 0.55], [0.45, 0.9], [0, 1]][k] as [number, number];
      const w = wob[i % sides]!;
      return [x + Math.cos(a) * rx * r * w, y + Math.sin(a) * ry * r * w, z + tall * h];
    };
    for (let i = 0; i < sides; i++) for (let k = 0; k < 3; k++) this.face(m, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), hex, stuff, true);
  }

  /** A boulder with snow on its head. */
  rock(x: number, y: number, size: number, hex = '#7c8490'): void {
    this.heap(x, y, size, size * 0.8, size * 0.8, hex, this.all.solid, Stuff.Concrete);
    this.heap(x, y, size * 0.72, size * 0.58, size * 0.42, this.day.snow, this.all.solid, 1, size * 0.5);
  }

  /** Dead reeds standing in the snow. */
  reeds(x: number, y: number, many: number, spread = 9): void {
    const { rnd, all: { solid } } = this;
    for (let i = 0; i < many; i++) {
      const [px, py, h] = [x + (rnd() - 0.5) * spread * 2, y + (rnd() - 0.5) * spread * 2, 9 + rnd() * 10];
      const lean = (rnd() - 0.5) * 6;
      solid.quad([px - 0.35, py, -1], [px + 0.35, py, -1], [px + lean + 0.35, py, h], [px + lean - 0.35, py, h], NONE, tint('#a88850', 0.9), tint('#c8a868', 1));
      if (rnd() < 0.5) solid.box(px + lean - 0.9, py - 0.9, h - 1, px + lean + 0.9, py + 0.9, h + 4, '#6c4428');
    }
  }

  /** A pitched roof, over a box from (x0, y0) to (x1, y1). `along` is the way the ridge runs. */
  roof(m: Mesh, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, along: 'x' | 'y', hex: string, wall: string, { over = 8, stuff = Stuff.Snow as number, siding = Stuff.Siding as number, thick = 3 } = {}): void {
    const drop = (over * (z1 - z0)) / (along === 'x' ? (y1 - y0) / 2 : (x1 - x0) / 2);
    const at = (l: number, s: number, z: number): V => (along === 'x' ? [l, s, z] : [s, l, z]);
    const [l0, l1, s0, s1] = along === 'x' ? [x0 - over, x1 + over, y0, y1] : [y0 - over, y1 + over, x0, x1];
    const mid = (s0 + s1) / 2;
    for (const [s, dir] of [[s0, -1], [s1, 1]] as const) {
      const eave = s + dir * over;
      this.face(m, at(l0, eave, z0 - drop), at(l1, eave, z0 - drop), at(l1, mid, z1), at(l0, mid, z1), hex, stuff, true);
      // The edge of the snow lying on it, seen from below.
      m.quad(at(l0, eave, z0 - drop - thick), at(l1, eave, z0 - drop - thick), at(l1, eave, z0 - drop), at(l0, eave, z0 - drop), NONE, tint(this.day.snow, 0.9));
      for (const l of [l0, l1]) m.quad(at(l, eave, z0 - drop - thick), at(l, mid, z1 - thick), at(l, mid, z1), at(l, eave, z0 - drop), NONE, tint(this.day.snow, 0.94));
    }
    for (const l of [l0 + over, l1 - over]) this.face(m, at(l, s0, z0 - 1), at(l, s1, z0 - 1), at(l, mid, z1 - thick), at(l, mid, z1 - thick), wall, siding);
  }

  /** Snow all the way to the horizon, with a few heaps in it. */
  ground(near: string, far: string): void {
    const ring = (from: number, to: number, a: Color, b: Color) => {
      const path = edge(from, 60);
      for (let i = 0; i + 1 < path.length; i++) {
        const [p, q] = [path[i]!, path[i + 1]!];
        this.all.solid.quad([p.x, p.y, -0.5], [q.x, q.y, -0.5], [...out(q, from - to), -0.5], [...out(p, from - to), -0.5], NONE, a, b);
      }
    };
    const n = tint(near, 1, Stuff.Snow);
    ring(RINK.boards - 1, -160, n, n);
    ring(-160, -1500, n, tint(far, 1, Stuff.Snow));
  }

  /** Boots have been this way. */
  steps(x: number, y: number, dx: number, dy: number, many: number, hex: string): void {
    const long = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / long, dy / long];
    for (let i = 0; i < many; i++) {
      const side = i % 2 ? 3 : -3;
      const wind = Math.sin(i * 0.5) * 4;
      const [px, py] = [x + ux * i * 9 - uy * (side + wind), y + uy * i * 9 + ux * (side + wind)];
      this.all.solid.quad([px - 2, py + 3, -0.3], [px + 2, py + 3, -0.3], [px + 2, py - 3, -0.3], [px - 2, py - 3, -0.3], NONE, tint(hex, 1));
    }
  }

  /** A hockey bag, zipped up, with somebody's sticks across it. */
  /** Two planks on stumps or trestles, along the side of the rink. */
  bench(x: number, y: number, long: number, hex: string, stumps: boolean): void {
    const { solid } = this.all;
    for (const dx of [-5, 0.3]) solid.box(x + dx, y - long / 2, 5.6, x + dx + 4.7, y + long / 2, 7, hex, Stuff.Wood);
    for (const t of [-0.42, 0, 0.42]) {
      if (stumps) this.cone(solid, x, y + long * t, 0, 4.6, 5.6, 4.2, '#7c5c44', { sides: 8 });
      else for (const dx of [-4, 3]) solid.box(x + dx, y + long * t - 1, 0, x + dx + 1.6, y + long * t + 1, 5.6, '#7c5c50');
    }
  }

  bag(x: number, y: number, hex: string, sticks = true): void {
    const { solid } = this.all;
    this.heap(x, y, 11, 6, 8, hex, solid, 1);
    solid.box(x - 8, y - 0.6, 7.2, x + 8, y + 0.6, 8, '#181820');
    for (const dx of [-5, 5]) solid.box(x + dx - 0.7, y - 5, 4, x + dx + 0.7, y + 5, 8.4, '#e8ecf4');
    if (sticks) for (const s of [-1, 1]) pipe(solid, [[x - 20, y + s * 2, 9], [x + 18, y + s * 4, 9.4], [x + 24, y + s * 8, 9]], 0.7, (i) => (i ? '#202028' : '#d8a850'), 4);
  }

  /** A shovel stuck upright in the snow. */
  shovel(x: number, y: number, hex: string): void {
    const { solid } = this.all;
    pipe(solid, [[x, y, 6], [x + 2, y - 1, 36]], 0.9, '#c89448', 5);
    pipe(solid, [[x - 1.6, y - 1, 37], [x + 5.6, y - 1, 36]], 0.9, '#282c38', 5);
    this.face(solid, [x - 6, y + 1, -1], [x + 6, y + 1, -1], [x + 5, y, 10], [x - 5, y, 10], hex);
  }

  /** Clouds: banks of flat puffs far away, light on top or, late in the day, underneath. */
  cloud(angle: number, z: number, wide: number, top: string, under: string, away = 1390): void {
    const { rnd, all: { roof } } = this;
    const [ox, oy] = [-Math.sin(angle), Math.cos(angle)];
    const [cx, cy] = [CENTER_X + Math.cos(angle) * away, CENTER_Y + Math.sin(angle) * away];
    const strip = (s: number, w: number, z0: number, z1: number, hex: string, near: number) => {
      const at = (d: number, h: number): V => [cx + ox * d - Math.cos(angle) * near, cy + oy * d - Math.sin(angle) * near, h];
      roof.quad(at(s - w, z0), at(s + w, z0), at(s + w, z1), at(s - w, z1), NONE, tint(hex, 1));
    };
    const puffs = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < puffs; i++) {
      const s = ((i + 0.5) / puffs - 0.5) * wide * 1.5;
      const r = wide * (0.16 + rnd() * 0.1) * (1 - Math.abs(s) / wide);
      // Stepped edges, like everything else here.
      for (let k = 0; k < 5; k++) strip(s, r * (1.5 - k * 0.24), z + k * r * 0.26, z + (k + 1) * r * 0.26 + 0.5, k < 1 ? under : top, k + i * 0.5);
    }
    strip(0, wide * 0.86, z - 7, z + 2, under, 6);
  }

  /** A mountain: ragged faces, light on one side and blue on the other, white above a crooked line. */
  peak(x: number, y: number, wide: number, tall: number, stone: string, snow: string): void {
    const { rnd, all: { roof } } = this;
    const sides = 11;
    const spin = rnd() * 3;
    const rough = Array.from({ length: sides }, () => 0.75 + rnd() * 0.5);
    const line = Array.from({ length: sides }, () => 0.42 + rnd() * 0.26);
    const at = (i: number, t: number): V => {
      const a = spin + ((i % sides) / sides) * Math.PI * 2;
      const r = wide * (1 - t) ** 1.12 * (t < 0.05 ? 1 : rough[i % sides]! * 0.5 + 0.5);
      return [x + Math.cos(a) * r, y + Math.sin(a) * r, tall * t - 10];
    };
    for (let i = 0; i < sides; i++) {
      const [p, q] = [line[i]!, line[(i + 1) % sides]!];
      this.face(roof, at(i, 0), at(i + 1, 0), at(i + 1, q), at(i, p), stone, 1, true);
      this.face(roof, at(i, p), at(i + 1, q), at(i + 1, 1), at(i, 1), snow, 1, true);
    }
  }
}
