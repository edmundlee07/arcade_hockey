/** Three mixes of the chrome logo and the broadcast one. */
import { bands, box, deep, gold, grow, INK, inside, minus, move, Page, poly, puck, ring, shrink, where, words, type Mask, type Paint } from './kit';

const [RED, WHITE, NAVY] = ['#e02840', '#ffffff', '#141c48'];
const LEAN = 0.3;
const bar = (x: number, y: number, w: number, h: number): Mask => poly(x + h * LEAN, y, x + w + h * LEAN, y, x + w, y + h, x, y + h);
const metal = (y: number, h: number): Paint => bands(y, h, [[0.12, '#e8f8ff'], [0.24, '#a8dcff'], [0.36, '#58a8f8'], [0.47, '#2c5cd0'], [0.52, '#f8fcff'], [0.57, '#3c1c10'], [0.68, '#a04c14'], [0.8, '#f09028'], [0.92, '#ffd858'], [2, '#fff4b0']]);

function plate(p: Page, x: number, y: number, w: number, h: number, face: readonly [string, string, string], tab: string, trim: string, thick = 6): void {
  const m = bar(x, y, w, h);
  p.put(grow(deep(m, thick), 2), INK).put(deep(m, thick), '#080c24');
  p.put(m, (_, b) => ((b - y) / h < 0.45 ? face[0] : (b - y) / h < 0.92 ? face[1] : face[2]));
  p.put(inside(m, where((a, b) => (a + (b - y) * LEAN - x) % 9 < 1 && b > y + h * 0.5)), 'rgba(120, 150, 240, 0.16)');
  p.put(bar(x, y, 13, h), tab).put(bar(x + 16, y, 3, h), trim).put(bar(x + w - 5, y, 3, h), tab);
}
const BLUES = ['#28389c', '#141c58', '#0c1240'] as const;
const WHITES = [WHITE, '#e4ecfc', '#b8c8ec'] as const;

/** Metal letters with a blue edge. */
function metalWords(p: Page, m: Mask, y: number, tall: number, thick: number, edge = '#4c5cf0'): void {
  const all = grow(m, 5);
  p.put(grow(deep(all, thick), 2), INK).put(deep(all, thick), '#101058').put(all, edge).put(grow(m, 3), INK).put(m, metal(y, tall)).put(ring(m, 1), '#f4f8ff', 0.7);
}
function glint(p: Page, x: number, y: number, r: number): void {
  p.put(poly(x - r, y, x - 2, y - 2, x, y - r, x + 2, y - 2, x + r, y, x + 2, y + 2, x, y + r, x - 2, y + 2), WHITE);
}
function streaks(p: Page, y: number, to: number): void {
  for (let i = 0; i < 5; i++) {
    const m = poly(30, y - 1 + i * 2, to - i * 14, y - 11 + i * 7, to - i * 14, y - 7 + i * 7);
    p.put(grow(m, 1), INK).put(m, ['#2c5cd0', '#58a0f0', WHITE, '#58a0f0', '#2c5cd0'][i]!);
  }
}
function live(p: Page, x: number, y: number): void {
  const m = bar(x, y, 48, 16);
  p.put(grow(m, 2), INK).put(m, RED).put(box(x + 11, y + 6, 4, 4), WHITE).put(words('LIVE', x + 32, y + 4, 8.5), WHITE);
}
function boom(p: Page, cx: number, cy: number, rx: number, ry: number, tall: number): void {
  const at: number[] = [];
  for (let i = 0; i < 26; i++) {
    const [r, t] = [i % 2 ? 0.76 : 1, (i / 26) * Math.PI * 2];
    at.push(cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r);
  }
  const m = poly(...at);
  p.put(grow(m, 3), INK).put(m, '#ff3838').put(shrink(m, 3), '#c81c34').type(words('TO', cx + 1, cy - tall / 2, tall, { lean: 0.24 }), gold(cy - tall / 2, tall), 2);
}

/** A. Chrome letters bursting out of the two bars. */
function onBars(): Page {
  const p = new Page('A. Chrome on the bars');
  streaks(p, 106, 326);
  plate(p, 6, 31, 272, 46, WHITES, RED, NAVY);
  plate(p, 42, 130, 276, 46, BLUES, '#f8b020', WHITE);
  metalWords(p, words('COAST', 152, 27, 50, { lean: LEAN }), 27, 50, 5);
  metalWords(p, words('COAST', 189, 125, 50, { lean: LEAN }), 125, 50, 5);
  const mid = bar(132, 88, 72, 33);
  p.put(grow(deep(mid, 4), 3), INK).put(mid, gold(88, 33)).put(words('TO', 173, 94, 21, { lean: LEAN }), NAVY);
  puck(p, 34, 104, 17, 3);
  glint(p, 78, 35, 12);
  glint(p, 279, 135, 14);
  live(p, 284, 18);
  return p;
}

/** B. Big chrome letters, with one TV bar running between them. */
function between(): Page {
  const p = new Page('B. One bar between');
  metalWords(p, words('COAST', 150, 24, 58, { lean: LEAN }), 24, 58, 6);
  metalWords(p, words('COAST', 176, 121, 58, { lean: LEAN }), 121, 58, 6);
  plate(p, 26, 87, 270, 29, BLUES, RED, WHITE, 5);
  // The puck goes the length of it.
  const lane = bar(48, 89, 240, 25);
  for (let i = 0; i < 4; i++) p.put(inside(poly(56 + i * 9, 95 + i * 4, 252, 93 + i * 5, 252, 95 + i * 5), lane), ['#2c5cd0', '#58a0f0', '#a8dcff', '#58a0f0'][i]!);
  const mid = bar(134, 82, 66, 38);
  p.put(grow(deep(mid, 4), 3), INK).put(mid, gold(82, 38)).put(words('TO', 172, 90, 23, { lean: LEAN }), NAVY);
  puck(p, 262, 98, 14, 3);
  glint(p, 66, 33, 13);
  glint(p, 278, 131, 15);
  return p;
}

/** C. TV bars, with chrome only for the big words, and the red burst. */
function burst(): Page {
  const p = new Page('C. Bars and burst');
  streaks(p, 104, 330);
  plate(p, 10, 22, 264, 66, BLUES, RED, WHITE, 6);
  plate(p, 40, 118, 268, 66, BLUES, '#f8b020', WHITE, 6);
  const [a, b] = [words('COAST', 154, 30, 50, { lean: LEAN }), words('COAST', 186, 126, 50, { lean: LEAN })];
  for (const [m, y] of [[a, 30], [b, 126]] as const) p.put(move(grow(m, 2), 3, 4), '#080c24').put(grow(m, 3), INK).put(m, metal(y, 50)).put(ring(m, 1), '#f4f8ff', 0.7).put(minus(m, move(m, 0, 1)), WHITE);
  boom(p, 164, 103, 45, 23, 19);
  puck(p, 26, 102, 16, 3);
  glint(p, 71, 37, 12);
  glint(p, 271, 134, 13);
  live(p, 282, 14);
  return p;
}

export const MIXES = [onBars, between, burst];

