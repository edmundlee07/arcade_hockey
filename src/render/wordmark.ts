import { makeCanvas } from './text';

/**
 * The name of the game, drawn rather than typed: slanted sweater lettering
 * with a stick behind it, blade flat on the ice, and a puck off the toe.
 *
 * Letters are outlines, 12 units tall. An outline inside another is a hole.
 */
const LETTERS: Record<string, { wide: number; lines: readonly (readonly number[])[] }> = {
  A: { wide: 10.4, lines: [[0, 12, 0, 3.1, 2.7, 0, 7.8, 0, 10.4, 2.9, 10.4, 12, 7, 12, 7, 8.7, 3.4, 8.7, 3.4, 12], [3.4, 3.8, 4.3, 2.8, 6.2, 2.8, 7, 3.7, 7, 6, 3.4, 6]] },
  R: { wide: 10.6, lines: [[0, 0, 7.9, 0, 10.2, 2.2, 10.2, 5.9, 8.6, 7.5, 10.6, 12, 7, 12, 5.3, 8.2, 3.4, 8.2, 3.4, 12, 0, 12], [3.4, 2.7, 6.2, 2.7, 6.9, 3.4, 6.9, 4.9, 6.2, 5.6, 3.4, 5.6]] },
  C: { wide: 10, lines: [[2.6, 0, 7.6, 0, 10, 2.4, 10, 4.6, 6.7, 4.6, 6.7, 3.5, 6, 2.8, 4.2, 2.8, 3.4, 3.6, 3.4, 8.4, 4.2, 9.2, 6, 9.2, 6.7, 8.5, 6.7, 7.4, 10, 7.4, 10, 9.6, 7.6, 12, 2.6, 12, 0, 9.5, 0, 2.5]] },
  D: { wide: 10.2, lines: [[0, 0, 7.4, 0, 10.2, 2.8, 10.2, 9.2, 7.4, 12, 0, 12], [3.4, 2.8, 6, 2.8, 6.8, 3.7, 6.8, 8.3, 6, 9.2, 3.4, 9.2]] },
  E: { wide: 9, lines: [[0, 0, 9, 0, 8.4, 2.8, 3.4, 2.8, 3.4, 4.7, 7.8, 4.7, 7.8, 7.3, 3.4, 7.3, 3.4, 9.2, 9, 9.2, 9, 12, 0, 12]] },
  H: { wide: 10.6, lines: [[0, 0, 3.5, 0, 3.5, 4.5, 7.1, 4.5, 7.1, 0, 10.6, 0, 10.6, 12, 7.1, 12, 7.1, 7.4, 3.5, 7.4, 3.5, 12, 0, 12]] },
  O: { wide: 10.6, lines: [[2.8, 0, 7.8, 0, 10.6, 2.8, 10.6, 9.2, 7.8, 12, 2.8, 12, 0, 9.2, 0, 2.8], [4.3, 2.8, 6.3, 2.8, 7.2, 3.7, 7.2, 8.3, 6.3, 9.2, 4.3, 9.2, 3.4, 8.3, 3.4, 3.7]] },
  K: { wide: 11, lines: [[0, 0, 3.5, 0, 3.5, 4.2, 6.9, 0, 11, 0, 6.6, 5.4, 11, 12, 7, 12, 4.4, 8, 3.5, 9, 3.5, 12, 0, 12]] },
  Y: { wide: 11, lines: [[0, 0, 3.9, 0, 5.5, 4, 7.1, 0, 11, 0, 7.2, 7.8, 7.2, 12, 3.8, 12, 3.8, 7.8]] },
};
/** How far the tops of letters lean ahead of their feet. */
const LEAN = 0.24;
const GAP = 1.15;

const INK = 1;
const RED = 2;
const DARK = 3;
const PAPER = 4;
const COLORS = ['', '#0b0d1c', '#c81c34', '#6c0c24', '#ffffff', '#f8fcff', '#c4d8f4', '#8cacdc', '#ffe070', '#f8b020', '#d87010', '#e0a860', '#a86c30', '#f4f0e4', '#30343c'];

class Sheet {
  readonly dots: Uint8Array;
  constructor(readonly w: number, readonly h: number) {
    this.dots = new Uint8Array(w * h);
  }
  /** Fills an outline, a row of dots at a time. */
  fill(lines: readonly (readonly number[])[], color: number): void {
    for (let y = 0; y < this.h; y++) {
      const cuts: number[] = [];
      for (const line of lines) {
        for (let i = 0; i < line.length; i += 2) {
          const [x0, y0] = [line[i]!, line[i + 1]!];
          const [x1, y1] = [line[(i + 2) % line.length]!, line[(i + 3) % line.length]!];
          if (y0 > y + 0.5 !== y1 > y + 0.5) cuts.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
        }
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) {
        for (let x = Math.max(0, Math.ceil(cuts[i]! - 0.5)); x < this.w && x + 0.5 < cuts[i + 1]!; x++) this.dots[y * this.w + x] = color;
      }
    }
  }
  /** Puts `color` on every empty dot within `reach` of a filled one. */
  edge(reach: number, color: number): void {
    const was = this.dots.slice();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (was[y * this.w + x]) continue;
        search: for (let j = -reach; j <= reach; j++) {
          for (let i = -reach; i <= reach; i++) {
            if (i * i + j * j > reach * reach + 1) continue;
            const [a, b] = [x + i, y + j];
            if (a >= 0 && b >= 0 && a < this.w && b < this.h && was[b * this.w + a]) {
              this.dots[y * this.w + x] = color;
              break search;
            }
          }
        }
      }
    }
  }
  /** Closes any gap that the outside cannot reach. */
  close(color: number): void {
    const open = new Uint8Array(this.dots.length);
    const next = [0];
    open[0] = 1;
    while (next.length) {
      const at = next.pop()!;
      for (const to of [at % this.w ? at - 1 : -1, (at + 1) % this.w ? at + 1 : -1, at - this.w, at + this.w]) {
        if (to < 0 || to >= open.length || open[to] || this.dots[to]) continue;
        open[to] = 1;
        next.push(to);
      }
    }
    this.dots.forEach((dot, i) => {
      if (!dot && !open[i]) this.dots[i] = color;
    });
  }
  /** Gives the whole thing a side, going down and to the right. */
  deepen(by: number, color: number): void {
    for (let k = 0; k < by; k++) {
      for (let y = this.h - 1; y > 0; y--) {
        for (let x = this.w - 1; x > 0; x--) {
          if (!this.dots[y * this.w + x] && this.dots[(y - 1) * this.w + x - 1]) this.dots[y * this.w + x] = color;
        }
      }
    }
  }
}

const done = new Map<string, HTMLCanvasElement>();
const span = (word: string): number => [...word].reduce((sum, c) => sum + LETTERS[c]!.wide + GAP, -GAP);

/** Where the heel of the stick is, and how high the butt end reaches above it. */
interface Stick { x: number; up: number }
/** A shaft meets its blade at about 135 degrees, so it rises as fast as it goes along. */
const LIE = 1;

interface Row { text: string; x: number; y: number; size: number; tag: number }
const [WHITE, GOLD, WOOD, TAPE, PUCK] = [100, 101, 102, 103, 104];

/**
 * `tall` is the height of the big word's letters. `one` puts both words on a
 * line, for a corner. The picture is as big as it needs to be.
 */
export function wordmark(tall: number, one = false): HTMLCanvasElement {
  tall = Math.round(tall);
  const key = `${tall}${one}`;
  let canvas = done.get(key);
  if (!canvas) {
    const next = span('ARCADE') + 5;
    canvas = one
      ? compose([{ text: 'ARCADE', x: 0, y: 0, size: 1, tag: WHITE }, { text: 'HOCKEY', x: next, y: 0, size: 1, tag: GOLD }], tall, null)
      : compose([{ text: 'ARCADE', x: 0.4, y: 0, size: 0.7, tag: WHITE }, { text: 'HOCKEY', x: 0, y: 9.8, size: 1, tag: GOLD }], tall, { x: 26, up: 34.5 });
    done.set(key, canvas);
  }
  return canvas;
}

/** Just the initials, for the app's icon. */
export const initials = (tall: number): HTMLCanvasElement =>
  compose([{ text: 'A', x: 0, y: 0, size: 1, tag: WHITE }, { text: 'H', x: span('A') + GAP, y: 0, size: 1, tag: GOLD }], tall, { x: 7.5, up: 20.5 });

/** Lays out rows of letters, over a stick if there is one. */
function compose(rows: readonly Row[], tall: number, stick: Stick | null): HTMLCanvasElement {
  const unit = tall / 12;
  const line = Math.max(1, Math.round(tall / 16));
  const rim = stick ? Math.max(1, Math.round(tall / 15)) : 0;
  const deep = stick ? Math.max(2, Math.round(tall / 9)) : line;
  const pad = line * 2 + rim + 2;
  const base = Math.max(...rows.map((r) => r.y + 12 * r.size));
  const wide = Math.max(...rows.map((r) => r.x + span(r.text) * r.size));
  // The blade sits just below the letters. The butt end can stick out above them, and the toe in front.
  const ice = base + 6.4;
  const over = stick ? Math.max(0, stick.up - ice) : 0;
  const ahead = stick ? Math.max(0, 19 - stick.x) : 0;
  const right = Math.max(wide + base * LEAN, stick ? stick.x + stick.up * LIE + 1 : 0);
  const sheet = new Sheet(Math.ceil((right + ahead) * unit + pad * 2 + deep), Math.ceil(((stick ? ice : base) + over) * unit + pad * 2 + deep));
  if (stick) {
    const at = (...p: number[]) => [p.map((v, i) => pad + (i % 2 ? over + ice - v : ahead + stick.x + v) * unit)];
    // Along the shaft, `n` up from the ice, on both its edges.
    const shaft = (from: number, to: number, color: number) => sheet.fill(at(from * LIE - 1.5, from, to * LIE - 1.5, to, to * LIE + 1.5, to - 0.4, from * LIE + 1.5, from - 0.4), color);
    shaft(1.6, stick.up, WOOD);
    shaft(stick.up - 4.6, stick.up, TAPE);
    // Heel, flat bottom, rounded toe, and a top edge that dips a little.
    sheet.fill(at(1.6, 0.7, 0.6, 0, -9.4, 0, -11.6, 0.7, -12.4, 2, -12, 3.4, -10.6, 3.9, -6, 3.5, -1.4, 3.7, 0.6, 5, 3.4, 2.9), TAPE);
    sheet.fill(at(-18.6, 0, -14, 0, -14, 2.3, -18.6, 2.3), PUCK);
  }

  // Where a point of the drawing lands, slanted.
  const outline = (points: readonly number[], x: number, y: number, size: number): number[] => points.map((v, i) => {
    const down = y + (i % 2 ? v : points[i + 1]!) * size;
    return pad + (i % 2 ? down + over : x + v * size + (base - down) * LEAN + ahead) * unit;
  });
  for (const { text, x, y, size, tag } of rows) {
    let at = x;
    for (const c of text) {
      sheet.fill(LETTERS[c]!.lines.map((l) => outline(l, at, y, size)), tag);
      at += (LETTERS[c]!.wide + GAP) * size;
    }
  }
  // A line around the letters where the stick goes behind them.
  if (stick) {
    const behind = sheet.dots.slice();
    const { w, h } = sheet;
    behind.forEach((tag, i) => {
      if (tag !== WOOD && tag !== TAPE) return;
      const [x, y] = [i % w, Math.floor(i / w)];
      for (let j = -line; j <= line; j++) {
        for (let k = -line; k <= line; k++) {
          if (x + k < 0 || x + k >= w || y + j < 0 || y + j >= h) continue;
          const near = behind[(y + j) * w + x + k];
          if (near === WHITE || near === GOLD) sheet.dots[i] = 0;
        }
      }
    });
  }

  // Colour the letters: light at the top, a hard line across, then light again.
  const { dots, w, h } = sheet;
  const letters = dots.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tag = dots[y * w + x]!;
      if (tag < 100) continue;
      const mix = (x + y) % 2 ? 0.035 : -0.035;
      if (tag === WHITE || tag === GOLD) {
        const row = rows.find((r) => r.tag === tag)!;
        const part = ((y + 0.5 - pad) / unit - over - row.y) / (12 * row.size) + mix;
        const band = part < 0.3 ? 0 : part < 0.54 ? 1 : part < 0.6 ? 2 : part < 0.8 ? 0 : 1;
        const lit = y > 0 && !letters[(y - 1) * w + x];
        dots[y * w + x] = lit ? PAPER : (tag === WHITE ? 5 : 8) + band;
      } else {
        const low = letters[(y + 1) * w + x] !== tag;
        const wrap = tag === TAPE && Math.floor((x + y) / Math.max(2, Math.round(unit))) % 3 === 0;
        dots[y * w + x] = tag === WOOD ? (low ? 12 : 11) : tag === TAPE ? (wrap ? 7 : 13) : letters[(y - 1) * w + x] !== tag ? 7 : 14;
      }
    }
  }
  sheet.edge(line, INK);
  if (rim) {
    sheet.edge(rim, RED);
    sheet.close(RED);
  }
  sheet.deepen(deep, stick ? DARK : INK);
  if (stick) sheet.edge(1, INK);

  const [canvas, g] = makeCanvas(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w;) {
      const color = dots[y * w + x]!;
      let to = x + 1;
      while (to < w && dots[y * w + to] === color) to++;
      if (color) {
        g.fillStyle = COLORS[color]!;
        g.fillRect(x, y, to - x, 1);
      }
      x = to;
    }
  }
  return canvas;
}
