import { makeCanvas } from './text';
import { nothing, spare } from './slowly';

/**
 * The slanted sweater lettering that the logo, the menus and the big titles
 * share. Letters are outlines, 12 units tall. An outline inside another is a hole.
 */
export const LETTERS: Record<string, { wide: number; lines: readonly (readonly number[])[] }> = {
  A: { wide: 10.4, lines: [[0, 12, 0, 3.1, 2.7, 0, 7.8, 0, 10.4, 2.9, 10.4, 12, 7, 12, 7, 8.7, 3.4, 8.7, 3.4, 12], [3.4, 3.8, 4.3, 2.8, 6.2, 2.8, 7, 3.7, 7, 6, 3.4, 6]] },
  B: { wide: 10.2, lines: [[0, 0, 7.6, 0, 9.8, 2, 9.8, 4.6, 8.6, 5.9, 10.2, 7.3, 10.2, 10, 8, 12, 0, 12], [3.4, 2.6, 6, 2.6, 6.5, 3.1, 6.5, 4.2, 6, 4.7, 3.4, 4.7], [3.4, 7.2, 6.2, 7.2, 6.8, 7.7, 6.8, 8.8, 6.2, 9.4, 3.4, 9.4]] },
  C: { wide: 10, lines: [[2.6, 0, 7.6, 0, 10, 2.4, 10, 4.6, 6.7, 4.6, 6.7, 3.5, 6, 2.8, 4.2, 2.8, 3.4, 3.6, 3.4, 8.4, 4.2, 9.2, 6, 9.2, 6.7, 8.5, 6.7, 7.4, 10, 7.4, 10, 9.6, 7.6, 12, 2.6, 12, 0, 9.5, 0, 2.5]] },
  D: { wide: 10.2, lines: [[0, 0, 7.4, 0, 10.2, 2.8, 10.2, 9.2, 7.4, 12, 0, 12], [3.4, 2.8, 6, 2.8, 6.8, 3.7, 6.8, 8.3, 6, 9.2, 3.4, 9.2]] },
  E: { wide: 9, lines: [[0, 0, 9, 0, 8.4, 2.8, 3.4, 2.8, 3.4, 4.7, 7.8, 4.7, 7.8, 7.3, 3.4, 7.3, 3.4, 9.2, 9, 9.2, 9, 12, 0, 12]] },
  F: { wide: 8.8, lines: [[0, 0, 8.8, 0, 8.8, 2.8, 3.4, 2.8, 3.4, 5, 7.8, 5, 7.8, 7.6, 3.4, 7.6, 3.4, 12, 0, 12]] },
  G: { wide: 10.2, lines: [[2.6, 0, 7.6, 0, 10, 2.4, 10, 4.2, 6.7, 4.2, 6.7, 3.5, 6, 2.8, 4.2, 2.8, 3.4, 3.6, 3.4, 8.4, 4.2, 9.2, 6.8, 9.2, 6.8, 7.8, 5.2, 7.8, 5.2, 5.4, 10.2, 5.4, 10.2, 12, 2.6, 12, 0, 9.5, 0, 2.5]] },
  H: { wide: 10.6, lines: [[0, 0, 3.5, 0, 3.5, 4.5, 7.1, 4.5, 7.1, 0, 10.6, 0, 10.6, 12, 7.1, 12, 7.1, 7.4, 3.5, 7.4, 3.5, 12, 0, 12]] },
  I: { wide: 3.6, lines: [[0, 0, 3.6, 0, 3.6, 12, 0, 12]] },
  J: { wide: 9, lines: [[5.5, 0, 9, 0, 9, 9.4, 6.4, 12, 2.6, 12, 0, 9.4, 0, 7.6, 3.3, 7.6, 3.3, 8.6, 3.9, 9.2, 5, 9.2, 5.5, 8.6]] },
  K: { wide: 11, lines: [[0, 0, 3.5, 0, 3.5, 4.2, 6.9, 0, 11, 0, 6.6, 5.4, 11, 12, 7, 12, 4.4, 8, 3.5, 9, 3.5, 12, 0, 12]] },
  L: { wide: 8.6, lines: [[0, 0, 3.5, 0, 3.5, 9.2, 8.6, 9.2, 8.6, 12, 0, 12]] },
  M: { wide: 13, lines: [[0, 12, 0, 0, 4, 0, 6.5, 4.6, 9, 0, 13, 0, 13, 12, 9.6, 12, 9.6, 5.4, 7.4, 9, 5.6, 9, 3.4, 5.4, 3.4, 12]] },
  N: { wide: 10.8, lines: [[0, 12, 0, 0, 3.7, 0, 7.4, 6, 7.4, 0, 10.8, 0, 10.8, 12, 7.2, 12, 3.4, 5.8, 3.4, 12]] },
  O: { wide: 10.6, lines: [[2.8, 0, 7.8, 0, 10.6, 2.8, 10.6, 9.2, 7.8, 12, 2.8, 12, 0, 9.2, 0, 2.8], [4.3, 2.8, 6.3, 2.8, 7.2, 3.7, 7.2, 8.3, 6.3, 9.2, 4.3, 9.2, 3.4, 8.3, 3.4, 3.7]] },
  P: { wide: 10.2, lines: [[0, 0, 7.8, 0, 10.2, 2.3, 10.2, 6.2, 7.8, 8.5, 3.4, 8.5, 3.4, 12, 0, 12], [3.4, 2.7, 6.1, 2.7, 6.8, 3.4, 6.8, 5.1, 6.1, 5.8, 3.4, 5.8]] },
  Q: { wide: 10.8, lines: [[2.8, 0, 7.8, 0, 10.6, 2.8, 10.6, 8.4, 9.8, 9.6, 10.8, 10.8, 9.2, 12.6, 7.7, 11.6, 7, 12, 2.8, 12, 0, 9.2, 0, 2.8], [4.3, 2.8, 6.3, 2.8, 7.2, 3.7, 7.2, 7.4, 6.4, 6.6, 5, 8.2, 6, 9.2, 4.3, 9.2, 3.4, 8.3, 3.4, 3.7]] },
  R: { wide: 10.6, lines: [[0, 0, 7.9, 0, 10.2, 2.2, 10.2, 5.9, 8.6, 7.5, 10.6, 12, 7, 12, 5.3, 8.2, 3.4, 8.2, 3.4, 12, 0, 12], [3.4, 2.7, 6.2, 2.7, 6.9, 3.4, 6.9, 4.9, 6.2, 5.6, 3.4, 5.6]] },
  S: { wide: 9.8, lines: [[2.4, 0, 7.4, 0, 9.6, 2.2, 9.6, 3.8, 6.4, 3.8, 6.4, 3.2, 6, 2.7, 3.9, 2.7, 3.3, 3.2, 3.3, 4.1, 3.9, 4.6, 7.6, 4.6, 9.8, 6.8, 9.8, 9.8, 7.6, 12, 2.2, 12, 0, 9.8, 0, 8.2, 3.2, 8.2, 3.2, 8.8, 3.7, 9.3, 6, 9.3, 6.5, 8.8, 6.5, 7.8, 6, 7.2, 2.2, 7.2, 0, 5, 0, 2.4]] },
  T: { wide: 9.8, lines: [[0, 0, 9.8, 0, 9.8, 2.9, 6.6, 2.9, 6.6, 12, 3.2, 12, 3.2, 2.9, 0, 2.9]] },
  U: { wide: 10.6, lines: [[0, 0, 3.4, 0, 3.4, 8.3, 4.3, 9.2, 6.3, 9.2, 7.2, 8.3, 7.2, 0, 10.6, 0, 10.6, 9.2, 7.8, 12, 2.8, 12, 0, 9.2]] },
  V: { wide: 11, lines: [[0, 0, 3.7, 0, 5.5, 7.6, 7.3, 0, 11, 0, 7.6, 12, 3.4, 12]] },
  W: { wide: 14.6, lines: [[0, 0, 3.6, 0, 4.6, 6.8, 6, 1.6, 8.6, 1.6, 10, 6.8, 11, 0, 14.6, 0, 12.4, 12, 8.9, 12, 7.3, 6.6, 5.7, 12, 2.2, 12]] },
  X: { wide: 11, lines: [[0, 0, 4, 0, 5.5, 3.2, 7, 0, 11, 0, 7.6, 6, 11, 12, 7, 12, 5.5, 8.8, 4, 12, 0, 12, 3.4, 6]] },
  Y: { wide: 11, lines: [[0, 0, 3.9, 0, 5.5, 4, 7.1, 0, 11, 0, 7.2, 7.8, 7.2, 12, 3.8, 12, 3.8, 7.8]] },
  Z: { wide: 9.6, lines: [[0, 0, 9.6, 0, 9.6, 3.2, 4.4, 9.1, 9.6, 9.1, 9.6, 12, 0, 12, 0, 8.8, 5.2, 2.9, 0, 2.9]] },
  '0': { wide: 10, lines: [[2.6, 0, 7.4, 0, 10, 2.6, 10, 9.4, 7.4, 12, 2.6, 12, 0, 9.4, 0, 2.6], [4.1, 2.7, 5.9, 2.7, 6.7, 3.5, 6.7, 8.5, 5.9, 9.3, 4.1, 9.3, 3.3, 8.5, 3.3, 3.5]] },
  '1': { wide: 6, lines: [[0, 2.4, 2.8, 0, 6, 0, 6, 12, 2.6, 12, 2.6, 3.6, 0, 4.4]] },
  '2': { wide: 9.8, lines: [[2.4, 0, 7.4, 0, 9.8, 2.3, 9.8, 5, 4.6, 9.2, 9.8, 9.2, 9.8, 12, 0, 12, 0, 8.8, 6.4, 4, 6.4, 3.3, 5.8, 2.7, 4, 2.7, 3.3, 3.3, 3.3, 4.2, 0, 4.2, 0, 2.3]] },
  '3': { wide: 9.8, lines: [[2.4, 0, 7.4, 0, 9.6, 2.1, 9.6, 4.6, 8.4, 5.9, 9.8, 7.3, 9.8, 9.8, 7.5, 12, 2.3, 12, 0, 9.8, 0, 8, 3.2, 8, 3.2, 8.7, 3.8, 9.3, 5.9, 9.3, 6.5, 8.7, 6.5, 7.8, 5.9, 7.2, 3.4, 7.2, 3.4, 4.7, 5.8, 4.7, 6.3, 4.2, 6.3, 3.2, 5.8, 2.7, 3.9, 2.7, 3.3, 3.2, 3.3, 3.9, 0, 3.9, 0, 2.2]] },
  '4': { wide: 10.4, lines: [[5, 0, 8.8, 0, 8.8, 6.6, 10.4, 6.6, 10.4, 9.2, 8.8, 9.2, 8.8, 12, 5.5, 12, 5.5, 9.2, 0, 9.2, 0, 6.8], [5.5, 3.6, 3.2, 6.6, 5.5, 6.6]] },
  '5': { wide: 9.8, lines: [[0, 0, 9.2, 0, 9.2, 2.8, 3.3, 2.8, 3.3, 4.4, 7.4, 4.4, 9.8, 6.7, 9.8, 9.7, 7.4, 12, 2.3, 12, 0, 9.8, 0, 8.2, 3.2, 8.2, 3.2, 8.7, 3.8, 9.3, 5.8, 9.3, 6.4, 8.7, 6.4, 7.6, 5.8, 7, 0, 7]] },
  '7': { wide: 9.6, lines: [[0, 0, 9.6, 0, 9.6, 3, 5.4, 12, 1.6, 12, 5.8, 2.9, 0, 2.9]] },
  '6': { wide: 10, lines: [[2.6, 0, 7.4, 0, 9.6, 2.1, 9.6, 3.6, 6.4, 3.6, 6.4, 3.2, 5.8, 2.7, 4.1, 2.7, 3.3, 3.5, 3.3, 4.6, 7.6, 4.6, 10, 6.9, 10, 9.7, 7.6, 12, 2.6, 12, 0, 9.4, 0, 2.6], [3.3, 7.2, 5.9, 7.2, 6.7, 7.9, 6.7, 8.6, 5.9, 9.4, 4.1, 9.4, 3.3, 8.6]] },
  ':': { wide: 3.4, lines: [[0, 2.4, 3.4, 2.4, 3.4, 5.4, 0, 5.4], [0, 7.6, 3.4, 7.6, 3.4, 10.6, 0, 10.6]] },
  '!': { wide: 3.6, lines: [[0, 0, 3.6, 0, 3, 7.8, 0.6, 7.8], [0.3, 9.2, 3.3, 9.2, 3.3, 12, 0.3, 12]] },
  '.': { wide: 3.2, lines: [[0, 9, 3.2, 9, 3.2, 12, 0, 12]] },
  '-': { wide: 5, lines: [[0, 4.8, 5, 4.8, 5, 7.4, 0, 7.4]] },
  "'": { wide: 3, lines: [[0, 0, 3, 0, 2.4, 4, 0.6, 4]] },
  '<': { wide: 7, lines: [[5, 1.4, 7, 3, 4.2, 6, 7, 9, 5, 10.6, 0, 6]] },
  '>': { wide: 7, lines: [[2, 1.4, 0, 3, 2.8, 6, 0, 9, 2, 10.6, 7, 6]] },
  '9': { wide: 10, lines: [[7.4, 12, 2.6, 12, 0.4, 9.9, 0.4, 8.4, 3.6, 8.4, 3.6, 8.8, 4.2, 9.3, 5.9, 9.3, 6.7, 8.5, 6.7, 7.4, 2.4, 7.4, 0, 5.1, 0, 2.3, 2.4, 0, 7.4, 0, 10, 2.6, 10, 9.4], [6.7, 4.8, 4.1, 4.8, 3.3, 4.1, 3.3, 3.4, 4.1, 2.6, 5.9, 2.6, 6.7, 3.4]] },
  '8': { wide: 10, lines: [[2.6, 0, 7.4, 0, 9.6, 2.1, 9.6, 4.6, 8.5, 5.9, 10, 7.3, 10, 9.7, 7.6, 12, 2.4, 12, 0, 9.7, 0, 7.3, 1.5, 5.9, 0.4, 4.6, 0.4, 2.1], [4.2, 2.6, 5.8, 2.6, 6.4, 3.2, 6.4, 4.1, 5.8, 4.7, 4.2, 4.7, 3.6, 4.1, 3.6, 3.2], [4.1, 7.2, 5.9, 7.2, 6.7, 7.9, 6.7, 8.7, 5.9, 9.4, 4.1, 9.4, 3.3, 8.7, 3.3, 7.9]] },
  '/': { wide: 7, lines: [[4, 0, 7, 0, 3, 12, 0, 12]] },
  ',': { wide: 3.4, lines: [[0.6, 9, 3.4, 9, 3.4, 11.6, 1.8, 14, 0, 14, 0.9, 11.8]] },
};
/** How far the tops of letters lean ahead of their feet. */
export const LEAN = 0.24;
export const GAP = 1.15;
const SPACE = 4;

export class Sheet {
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

/** How wide some words are, in units. */
export const span = (text: string): number => [...text].reduce((sum, c) => sum + (LETTERS[c]?.wide ?? SPACE) + GAP, -GAP);
/** How wide they are when drawn `tall` high, slant included. */
export const wideAt = (text: string, tall: number): number => Math.ceil((span(text) / 12 + LEAN) * tall);
/** The biggest these words can be, up to `most`, and still fit in `room`. */
export const fitting = (text: string, most: number, room: number): number => Math.max(7, Math.min(most, Math.floor(room / (span(text) / 12 + LEAN))));

/** How letters are painted: light above and darker below, with an edge and a side if asked for. */
export interface Ink { top: string; low?: string; edge?: string; thick?: number; side?: string; deep?: number }

const done = new Map<string, HTMLCanvasElement>();
const [FACE, EDGE, SIDE] = [1, 2, 3];

function picture(text: string, tall: number, ink: Ink): HTMLCanvasElement {
  const { top, low = top, edge = '', thick = 1, side = '', deep = 0 } = ink;
  const key = [text, tall, top, low, edge, thick, side, deep].join();
  const found = done.get(key);
  if (found) return found;
  if (!spare()) return nothing();
  if (done.size > 400) done.clear();
  const unit = tall / 12;
  const pad = edge ? thick : 0;
  const sheet = new Sheet(wideAt(text, tall) + pad * 2 + deep + 2, Math.ceil(tall * 1.2) + pad * 2 + deep + 1);
  let at = 0;
  for (const c of text) {
    const letter = LETTERS[c];
    if (letter) sheet.fill(letter.lines.map((line) => line.map((v, i) => pad + (i % 2 ? v : at + v + (12 - line[i + 1]!) * LEAN) * unit)), FACE);
    at += (letter?.wide ?? SPACE) + GAP;
  }
  if (edge) sheet.edge(thick, EDGE);
  if (deep) sheet.deepen(deep, SIDE);
  const [canvas, g] = makeCanvas(sheet.w, sheet.h);
  for (let y = 0; y < sheet.h; y++) {
    const color = (x: number): string => {
      const dot = sheet.dots[y * sheet.w + x];
      return !dot ? '' : dot === EDGE ? edge : dot === SIDE ? side : (y - pad) / tall + ((x + y) % 2 ? 0.05 : -0.05) < 0.52 ? top : low;
    };
    // Dots of one colour next to each other are one stroke.
    for (let x = 0, from = 0; x < sheet.w; from = x) {
      const ink = color(x);
      while (++x < sheet.w && color(x) === ink);
      if (!ink) continue;
      g.fillStyle = ink;
      g.fillRect(from, y, x - from, 1);
    }
  }
  done.set(key, canvas);
  return canvas;
}

/** Draws words with the top left of their letters at `x`, `y`. */
export function letter(g: CanvasRenderingContext2D, text: string, x: number, y: number, tall: number, ink: Ink, align: 0 | 0.5 | 1 = 0): void {
  tall = Math.round(tall);
  const pad = ink.edge ? ink.thick ?? 1 : 0;
  g.drawImage(picture(text, tall, ink), Math.round(x - wideAt(text, tall) * align) - pad, Math.round(y) - pad);
}
