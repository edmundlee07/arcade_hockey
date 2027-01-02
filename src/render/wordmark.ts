import { LETTERS, span } from './lettering';
import { makeCanvas } from './text';

/**
 * The name of the game, drawn rather than typed: chrome letters on two bars from
 * a broadcast, with a puck on its way across. Everything is laid out in units
 * and drawn in whole dots, so it is sharp at any size.
 */
const [INK, NAVY, SIDE, RED, GOLD, WHITE] = ['#0b0d1c', '#141c58', '#080c24', '#e02840', '#f8b020', '#ffffff'];
const LEAN = 0.3;

type Mask = Uint8Array;
/** One colour, or bands of them: each lasts to that part of the way down, and `tall` is counted from `y`. */
type Paint = string | { y: number; tall: number; bands: readonly (readonly [number, string])[] };
const GILT = [[0.3, '#ffe070'], [0.54, '#f8b020'], [0.6, '#d87010'], [0.8, '#ffe070'], [1, '#f8b020']] as const;
/** Sky above, a hard horizon, and the ground it reflects. */
const CHROME = [[0.12, '#e8f8ff'], [0.24, '#a8dcff'], [0.36, '#58a8f8'], [0.47, '#2c5cd0'], [0.52, '#f8fcff'], [0.57, '#3c1c10'], [0.68, '#a04c14'], [0.8, '#f09028'], [0.92, '#ffd858'], [1, '#fff4b0']] as const;
/** The same for letters too small to hold so many. */
const FOIL = [[0.2, '#f4fcff'], [0.36, '#a8dcff'], [0.5, '#58a8f8'], [0.6, '#a04c14'], [0.8, '#f8a830'], [1, '#ffe890']] as const;
const BLUES = [[0.45, '#28389c'], [0.92, NAVY], [1, '#0c1240']] as const;

const rgb = (hex: string): readonly [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A sheet of dots, `k` of them to a unit. */
export class Art {
  readonly w: number;
  readonly h: number;
  private readonly dots: Uint8ClampedArray<ArrayBuffer>;
  /** Where the top left of what was cut out is on the sheet. */
  from: [number, number] = [0, 0];
  constructor(wide: number, tall: number, readonly k: number) {
    this.w = Math.ceil(wide * k);
    this.h = Math.ceil(tall * k);
    this.dots = new Uint8ClampedArray(this.w * this.h * 4);
  }
  /** How many dots a line this thick takes: at least one. */
  line(units: number): number {
    return Math.max(1, Math.round(units * this.k));
  }
  /** Adds outlines, in units, where one inside another is a hole. */
  fill(lines: readonly (readonly number[])[], m: Mask = new Uint8Array(this.w * this.h)): Mask {
    const { w, h, k } = this;
    for (let y = 0; y < h; y++) {
      const at = (y + 0.5) / k;
      const cuts: number[] = [];
      for (const l of lines) {
        for (let i = 0; i < l.length; i += 2) {
          const [x0, y0, x1, y1] = [l[i]!, l[i + 1]!, l[(i + 2) % l.length]!, l[(i + 3) % l.length]!];
          if (y0 > at !== y1 > at) cuts.push((x0 + ((at - y0) / (y1 - y0)) * (x1 - x0)) * k);
        }
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) {
        for (let x = Math.max(0, Math.ceil(cuts[i]! - 0.5)); x < w && x + 0.5 < cuts[i + 1]!; x++) m[y * w + x] = 1;
      }
    }
    return m;
  }
  poly(...points: number[]): Mask {
    return this.fill([points]);
  }
  bar(x: number, y: number, w: number, h: number): Mask {
    return this.poly(x + h * LEAN, y, x + w + h * LEAN, y, x + w, y + h, x, y + h);
  }
  oval(cx: number, cy: number, rx: number, ry: number): Mask {
    return this.poly(...Array.from({ length: 96 }, (_, i) => (i % 2 ? cy + Math.sin(((i - 1) / 48) * Math.PI) * ry : cx + Math.cos((i / 48) * Math.PI) * rx)));
  }
  /** Words with their top left at x, y. */
  words(text: string, x: number, y: number, tall: number): Mask {
    const u = tall / 12;
    const m = this.fill([]);
    for (const c of text) {
      const l = LETTERS[c];
      if (l) this.fill(l.lines.map((line) => line.map((v, i) => (i % 2 ? y + v * u : x + (v + (12 - line[i + 1]!) * LEAN) * u))), m);
      x += (span(c) + 1.15) * u;
    }
    return m;
  }
  grow(m: Mask, by: number): Mask {
    const { w, h } = this;
    const out = m.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const at = y * w + x;
        // Only the edge can reach anything new.
        if (!m[at] || (x > 0 && x < w - 1 && y > 0 && y < h - 1 && m[at - 1] && m[at + 1] && m[at - w] && m[at + w])) continue;
        for (let j = Math.max(-by, -y); j <= by && y + j < h; j++) {
          for (let i = Math.max(-by, -x); i <= by && x + i < w; i++) if (i * i + j * j <= by * by + 1) out[(y + j) * w + x + i] = 1;
        }
      }
    }
    return out;
  }
  /** Gives it a side, going down and to the right. */
  deep(m: Mask, by: number, across = 1): Mask {
    const { w, h } = this;
    const out = m.slice();
    for (let y = 1; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (m[y * w + x]) continue;
        for (let i = 1; i <= by && i <= y && i * across <= x; i++) if (m[(y - i) * w + x - i * across]) { out[y * w + x] = 1; break; }
      }
    }
    return out;
  }
  put(m: Mask, paint: Paint): this {
    const plain = typeof paint === 'string' ? rgb(paint) : null;
    const bands = typeof paint === 'string' ? [] : paint.bands.map(([to, color]) => [to, rgb(color)] as const);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const at = y * this.w + x;
        if (!m[at]) continue;
        let color = plain;
        if (!color) {
          const { y: top, tall } = paint as Exclude<Paint, string>;
          const part = ((y + 0.5) / this.k - top) / tall + ((x + y) % 2 ? 0.03 : -0.03);
          color = (bands.find(([to]) => part < to) ?? bands.at(-1)!)[1];
        }
        this.dots.set(color, at * 4);
        this.dots[at * 4 + 3] = 255;
      }
    }
    return this;
  }
  /** Puts a line around it, then paints it. */
  lined(m: Mask, by: number, paint: Paint): this {
    return this.put(this.grow(m, by), INK).put(m, paint);
  }
  /** Letters in metal, with a bright edge along their tops and sides. */
  metal(m: Mask, y: number, tall: number): this {
    const { w } = this;
    const small = tall * this.k < 34;
    this.lined(m, this.line(3), { y, tall, bands: small ? FOIL : CHROME });
    if (small) return this.put(m.map((v, i) => (v && !m[i - w] ? 1 : 0)), WHITE);
    const rim = m.map((v, i) => (v && !(m[i - 1] && m[i + 1] && m[i - w] && m[i + w]) ? 1 : 0));
    return this.put(rim, '#dcecff').put(m.map((v, i) => (v && !m[i - w] ? 1 : 0)), WHITE);
  }
  /** One of the broadcast's bars, with a coloured tab. */
  plate(x: number, y: number, w: number, h: number, tab: string): this {
    const m = this.bar(x, y, w, h);
    const side = this.deep(m, this.line(6));
    return this.put(this.grow(side, this.line(2)), INK).put(side, SIDE).put(m, { y, tall: h, bands: BLUES })
      .put(this.bar(x, y, h * 0.2, h), tab).put(this.bar(x + h * 0.245, y, Math.max(h * 0.045, 1 / this.k), h), WHITE).put(this.bar(x + w - h * 0.075, y, Math.max(h * 0.045, 1 / this.k), h), tab);
  }
  burst(cx: number, cy: number, rx: number, ry: number, tall: number): this {
    const star = (by: number) => this.poly(...Array.from({ length: 52 }, (_, i) => {
      const n = i >> 1;
      const [r, t] = [(n % 2 ? 0.76 : 1) * by, (n / 13) * Math.PI];
      return i % 2 ? cy + Math.sin(t) * ry * r : cx + Math.cos(t) * rx * r;
    }));
    return this.lined(star(1), this.line(3), '#ff3838').put(star(0.86), '#c81c34')
      .lined(this.words('TO', cx + 1 - ((span('TO') / 12 + LEAN) * tall) / 2, cy - tall / 2, tall), this.line(2), { y: cy - tall / 2, tall, bands: GILT });
  }
  puck(x: number, y: number, r: number): this {
    const top = this.oval(x, y, r, r * 0.42);
    return this.lined(this.deep(top, this.line(r * 0.5), 0), this.line(3), '#20242e').put(top, '#4a5264').put(this.oval(x, y, r * 0.62, r * 0.24), '#5e6880');
  }
  glint(x: number, y: number, r: number): this {
    return this.put(this.poly(x - r, y, x - 2, y - 2, x, y - r, x + 2, y - 2, x + r, y, x + 2, y + 2, x, y + r, x - 2, y + 2), WHITE);
  }
  /** What has been drawn, and nothing around it. */
  cut(): HTMLCanvasElement {
    const { w, h, dots } = this;
    let [left, top, right, foot] = [w, h, 0, 0];
    for (let i = 3; i < dots.length; i += 4) {
      if (!dots[i]) continue;
      const [x, y] = [(i >> 2) % w, Math.floor((i >> 2) / w)];
      [left, top, right, foot] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(foot, y + 1)];
    }
    const [canvas, g] = makeCanvas(right - left, foot - top);
    g.putImageData(new ImageData(dots, w, h), -left, -top);
    this.from = [left, top];
    return canvas;
  }
}

const done = new Map<string, HTMLCanvasElement>();
/** Draws it if that hasn't been done, or the rest of it if it has been started. */
function once(key: string, draw: () => Drawing): HTMLCanvasElement {
  let canvas = done.get(key);
  if (!canvas) {
    const work = begun?.key === key ? begun.work : draw();
    let step = work.next();
    while (!step.done) step = work.next();
    canvas = keep(key, step.value);
  }
  return canvas;
}

/** A logo takes a phone longer than one frame, so it can be drawn a part at a time. */
type Drawing = Generator<void, HTMLCanvasElement>;
let begun: { key: string; work: Drawing } | null = null;
function keep(key: string, canvas: HTMLCanvasElement): HTMLCanvasElement {
  if (begun?.key === key) begun = null;
  if (done.size > 12) done.clear();
  done.set(key, canvas);
  return canvas;
}

/** Draws another part of the logo in a size that will be wanted soon. False if it is ready. */
export function prepareMark(wide: number): boolean {
  const key = `${Math.round(wide)}`;
  if (done.has(key)) return false;
  if (begun?.key !== key) begun = { key, work: drawMark(Math.round(wide)) };
  const step = begun.work.next();
  if (step.done) keep(key, step.value);
  return true;
}

/** How wide the logo is in units, and how tall it is for its width. */
const WIDE = 327;
export const SHAPE = 0.55;

/** The logo, as near to `wide` dots across as it goes. */
export const wordmark = (wide: number): HTMLCanvasElement => once(`${Math.round(wide)}`, () => drawMark(Math.round(wide)));

function* drawMark(wide: number): Drawing {
  const a = new Art(342, 206, wide / WIDE);
  // The trail of the puck, behind it all.
  for (const [i, color] of ['#2c5cd0', '#58a0f0', WHITE, '#58a0f0', '#2c5cd0'].entries()) {
    a.lined(a.poly(30, 103 + i * 2, 330 - i * 14, 93 + i * 7, 330 - i * 14, 97 + i * 7), 1, color);
    yield;
  }
  a.plate(10, 22, 264, 66, RED);
  yield;
  a.plate(40, 118, 268, 66, GOLD);
  yield;
  for (const [x, y] of [[37, 30], [69, 126]] as const) {
    const m = a.words('COAST', x, y, 50);
    yield;
    a.put(a.grow(a.deep(m, a.line(4)), a.line(2)), SIDE);
    yield;
    a.metal(m, y, 50);
    yield;
  }
  a.burst(164, 103, 45, 23, 19);
  yield;
  a.puck(26, 102, 16);
  if (a.k > 0.6) a.glint(76, 37, 12).glint(274, 134, 13);
  yield;
  return a.cut();
}

/** The name on one line, for a corner. `tall` is the height of its letters. */
export function nameline(tall: number): HTMLCanvasElement {
  return once(`line${tall}`, function* () {
    const u = 50 / 12;
    const a = new Art(760, 90, tall / 50);
    const [first, to, last] = [40, 40 + (span('COAST') + 5) * u, 40 + (span('COAST TO') + 6.5) * u];
    a.plate(4, 8, last + span('COAST') * u + 12, 66, RED);
    a.metal(a.words('COAST', first, 16, 50), 16, 50).lined(a.words('TO', to, 16, 50), a.line(3), GOLD).metal(a.words('COAST', last, 16, 50), 16, 50);
    return a.cut();
  });
}

/** From C to C, for the app's icon: `size` dots each way. Kept to the middle, as some phones cut icons into a circle. */
export function emblem(size: number): HTMLCanvasElement {
  const a = new Art(100, 100, size / 100);
  a.put(a.poly(0, 0, 100, 0, 100, 100, 0, 100), { y: 0, tall: 100, bands: [[0.35, '#3c50c0'], [0.7, '#28389c'], [1, NAVY]] });
  a.put(a.poly(0, 45, 100, 37, 100, 44, 0, 50), '#58a0f0').put(a.poly(0, 50, 100, 46, 100, 53, 0, 53), WHITE).put(a.poly(0, 53, 100, 55, 100, 62, 0, 57), '#58a0f0');
  for (const [x, y] of [[15, 15], [42, 49]] as const) {
    // Heavier than usual, to be clear when it is small.
    const m = a.grow(a.words('C', x, y, 34), a.line(1.6));
    a.put(a.grow(a.deep(m, a.line(4)), a.line(3)), INK).metal(m, y - 1, 36);
  }
  a.puck(74, 34, 11);
  return a.cut();
}
