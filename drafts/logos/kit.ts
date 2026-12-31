/** Small tools for drawing logos in whole dots: shapes as masks, then colour. */
import { GAP, LETTERS } from '../../src/render/lettering';

export const [W, H] = [340, 214];
export type Mask = Uint8Array;
export type Paint = string | ((x: number, y: number) => string);
export type Pt = readonly [number, number];

export const INK = '#0b0d1c';
export const mask = (): Mask => new Uint8Array(W * H);

/** Fills outlines, where one inside another is a hole. */
export function fill(m: Mask, lines: readonly (readonly Pt[])[]): Mask {
  for (let y = 0; y < H; y++) {
    const cuts: number[] = [];
    for (const l of lines) {
      l.forEach(([x0, y0], i) => {
        const [x1, y1] = l[(i + 1) % l.length]!;
        if (y0 > y + 0.5 !== y1 > y + 0.5) cuts.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
      });
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      for (let x = Math.max(0, Math.ceil(cuts[i]! - 0.5)); x < W && x + 0.5 < cuts[i + 1]!; x++) m[y * W + x] = 1;
    }
  }
  return m;
}
export const poly = (...p: number[]): Mask => fill(mask(), [pairs(p)]);
const pairs = (p: readonly number[]): Pt[] => p.flatMap((v, i) => (i % 2 ? [] : [[v, p[i + 1]!] as Pt]));
export const box = (x: number, y: number, w: number, h: number): Mask => poly(x, y, x + w, y, x + w, y + h, x, y + h);
export function where(test: (x: number, y: number) => boolean): Mask {
  const m = mask();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (test(x + 0.5, y + 0.5)) m[y * W + x] = 1;
  return m;
}
export const disc = (cx: number, cy: number, rx: number, ry = rx): Mask => where((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
/** A box with round ends. */
export const pill = (x: number, y: number, w: number, h: number, r: number): Mask => where((a, b) => {
  const dx = Math.max(x + r - a, a - (x + w - r), 0);
  const dy = Math.max(y + r - b, b - (y + h - r), 0);
  return dx * dx + dy * dy <= r * r;
});
export const both = (...ms: Mask[]): Mask => ms[0]!.map((_, i) => (ms.some((m) => m[i]) ? 1 : 0));
export const inside = (a: Mask, b: Mask): Mask => a.map((v, i) => (v && b[i] ? 1 : 0));
export const minus = (a: Mask, b: Mask): Mask => a.map((v, i) => (v && !b[i] ? 1 : 0));
export function grow(m: Mask, by: number): Mask {
  const out = m.slice();
  const near: Pt[] = [];
  for (let j = -by; j <= by; j++) for (let i = -by; i <= by; i++) if (i * i + j * j <= by * by + 1) near.push([i, j]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x]) continue;
    for (const [i, j] of near) if (x + i >= 0 && y + j >= 0 && x + i < W && y + j < H) out[(y + j) * W + x + i] = 1;
  }
  return out;
}
export const shrink = (m: Mask, by: number): Mask => grow(m.map((v) => (v ? 0 : 1)), by).map((v) => (v ? 0 : 1));
export const ring = (m: Mask, by: number): Mask => minus(m, shrink(m, by));
export const move = (m: Mask, dx: number, dy: number): Mask => {
  const out = mask();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x] && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) out[(y + dy) * W + x + dx] = 1;
  return out;
};
/** The side it would have if it were `by` thick, going down and right. */
export function deep(m: Mask, by: number, dx = 1): Mask {
  let out = m;
  for (let i = 1; i <= by; i++) out = both(out, move(m, i * dx, i));
  return out;
}
/** Closes holes the outside can't reach. */
export function solid(m: Mask): Mask {
  const open = mask();
  const next = [0];
  open[0] = 1;
  while (next.length) {
    const at = next.pop()!;
    for (const to of [at % W ? at - 1 : -1, (at + 1) % W ? at + 1 : -1, at - W, at + W]) if (to >= 0 && to < m.length && !open[to] && !m[to]) open[to] = 1, next.push(to);
  }
  return open.map((v) => (v ? 0 : 1));
}

export const wide = (text: string, tall: number): number => ([...text].reduce((s, c) => s + (LETTERS[c]?.wide ?? 4) + GAP, -GAP) * tall) / 12;
/** Words with their top left at x, y, or bent by `warp`. */
export function words(text: string, x: number, y: number, tall: number, o: { lean?: number; align?: number; warp?: (x: number, y: number) => Pt; gap?: number } = {}): Mask {
  const { lean = 0, align = 0.5, warp = (a, b) => [a, b] as const, gap = 0 } = o;
  const u = tall / 12;
  const m = mask();
  let at = x - (wide(text, tall) + (text.length - 1) * gap * u) * align;
  for (const c of text) {
    const l = LETTERS[c];
    if (l) {
      fill(m, l.lines.map((line) => pairs(line).flatMap(([px, py], i, all) => {
        const [qx, qy] = all[(i + 1) % all.length]!;
        return [0, 1, 2, 3, 4, 5].map((k) => {
          const [a, b] = [px + ((qx - px) * k) / 6, py + ((qy - py) * k) / 6];
          return warp(at + (a + (12 - b) * lean) * u, y + b * u);
        });
      })));
    }
    at += ((l?.wide ?? 4) + GAP + gap) * u;
  }
  return m;
}

/** Bands of colour from `y` over `tall`, with a mixed row or two between them. */
export const bands = (y: number, tall: number, stops: readonly (readonly [number, string])[]): Paint => (px, py) => {
  const part = (py + 0.5 - y) / tall + ((px + py) % 2 ? 0.03 : -0.03);
  return (stops.find(([to]) => part < to) ?? stops.at(-1)!)[1];
};
export const gold = (y: number, tall: number): Paint => bands(y, tall, [[0.3, '#ffe070'], [0.54, '#f8b020'], [0.6, '#d87010'], [0.8, '#ffe070'], [2, '#f8b020']]);
export const ice = (y: number, tall: number): Paint => bands(y, tall, [[0.3, '#f8fcff'], [0.54, '#c4d8f4'], [0.6, '#8cacdc'], [0.8, '#f8fcff'], [2, '#c4d8f4']]);

export class Page {
  readonly canvas = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  constructor(name: string) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.canvas.title = name;
    this.g = this.canvas.getContext('2d')!;
  }
  put(m: Mask, paint: Paint, alpha = 1): this {
    this.g.globalAlpha = alpha;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue;
      this.g.fillStyle = typeof paint === 'string' ? paint : paint(x, y);
      this.g.fillRect(x, y, 1, 1);
    }
    this.g.globalAlpha = 1;
    return this;
  }
  /** Letters with a line around them and light along their tops. */
  type(m: Mask, paint: Paint, line = 3, ink = INK, lit = '#ffffff'): this {
    this.put(grow(m, line), ink).put(m, paint);
    if (lit) this.put(minus(m, move(m, 0, 1)), lit);
    return this;
  }
  /** A backing in one or more colours, from the outside in, with a side. */
  back(m: Mask, rings: readonly (readonly [number, string])[], thick = 0, side = '#6c0c24'): this {
    const all = grow(m, rings[0]![0]);
    if (thick) this.put(grow(deep(all, thick), 1), INK).put(deep(all, thick), side);
    for (const [by, color] of rings) this.put(by ? grow(m, by) : m, color);
    return this;
  }
}

/** The logo's stick, with its heel at x, y. `way` is 1 for a blade pointing left. */
export function stick(x: number, y: number, u: number, up: number, way = 1): { wood: Mask; tape: Mask; all: Mask } {
  const at = (...p: number[]) => poly(...p.map((v, i) => (i % 2 ? y - v * u : x + way * v * u)));
  const shaft = (from: number, to: number) => at(from - 1.5, from, to - 1.5, to, to + 1.5, to - 0.4, from + 1.5, from - 0.4);
  const wood = shaft(1.6, up);
  const tape = both(shaft(up - 4.6, up), at(1.6, 0.7, 0.6, 0, -9.4, 0, -11.6, 0.7, -12.4, 2, -12, 3.4, -10.6, 3.9, -6, 3.5, -1.4, 3.7, 0.6, 5, 3.4, 2.9));
  return { wood: minus(wood, tape), tape, all: both(wood, tape) };
}
export function drawStick(p: Page, s: ReturnType<typeof stick>, line = 3): void {
  p.put(grow(s.all, line), INK).put(s.wood, '#e0a860').put(minus(s.wood, move(s.wood, 0, -2)), '#a86c30');
  p.put(s.tape, (x, y) => (Math.floor((x + y) / 4) % 3 ? '#f4f0e4' : '#8cacdc'));
}
/** A puck seen a little from above. */
export function puck(p: Page, x: number, y: number, r: number, line = 2): void {
  const top = disc(x, y, r, r * 0.42);
  const all = both(top, move(top, 0, Math.round(r * 0.5)), box(x - r, y, r * 2, Math.round(r * 0.5)));
  p.put(grow(all, line), INK).put(all, '#20242e').put(top, '#4a5264').put(disc(x, y, r * 0.62, r * 0.24), '#5e6880');
}
/** A goal light with its base's middle at x, y. */
export function lamp(p: Page, x: number, y: number, s: number, rays = true): void {
  const glass = both(disc(x, y - s * 0.75, s * 0.5, s * 0.5), box(x - s * 0.5, y - s * 0.75, s, s * 0.6));
  const base = box(x - s * 0.64, y - s * 0.2, s * 1.28, s * 0.28);
  if (rays) {
    for (const a of [-2.75, -2.2, -0.94, -0.39]) {
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const [mx, my] = [x, y - s * 0.6];
      const ray = poly(mx + c * s * 0.85 - d * 1.2, my + d * s * 0.85 + c * 1.2, mx + c * s * 1.45 - d * 2.4, my + d * s * 1.45 + c * 2.4, mx + c * s * 1.45 + d * 2.4, my + d * s * 1.45 - c * 2.4, mx + c * s * 0.85 + d * 1.2, my + d * s * 0.85 - c * 1.2);
      p.put(grow(ray, 2), INK).put(ray, '#ffe070');
    }
  }
  p.put(grow(both(glass, base), 2), INK);
  p.put(glass, (a, b) => {
    const hot = Math.hypot(a - x, b - (y - s * 0.65)) / s + ((a + b) % 2 ? 0.03 : -0.03);
    return hot < 0.2 ? '#fff4c0' : hot < 0.32 ? '#ff8a5c' : a > x + s * 0.34 ? '#b01028' : '#ff3838';
  });
  p.put(base, (_, b) => (b < y - s * 0.06 ? '#f4f8ff' : '#8494a8'));
}
export function star(cx: number, cy: number, r: number): Mask {
  const p: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    p.push(cx + Math.cos(a) * (i % 2 ? r * 0.42 : r), cy + Math.sin(a) * (i % 2 ? r * 0.42 : r));
  }
  return poly(...p);
}
