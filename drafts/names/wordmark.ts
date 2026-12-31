import { GAP, LEAN, LETTERS, Sheet, span } from '../../src/render/lettering';
import { makeCanvas } from '../../src/render/text';

/**
 * Drafts of other names in the logo's style. The game itself uses
 * `src/render/wordmark.ts`. This one adds a goal light.
 *
 * The name of the game, drawn rather than typed: slanted sweater lettering
 * with a stick behind it, blade flat on the ice, and a puck off the toe.
 */
const INK = 1;
const RED = 2;
const DARK = 3;
const PAPER = 4;
const COLORS = ['', '#0b0d1c', '#c81c34', '#6c0c24', '#ffffff', '#f8fcff', '#c4d8f4', '#8cacdc', '#ffe070', '#f8b020', '#d87010', '#e0a860', '#a86c30', '#f4f0e4', '#30343c',
  // The goal light: glass from bright to dark, then its base.
  '#fff4c0', '#ff8a5c', '#ff3838', '#b01028', '#e4ecf4', '#8494a8'];

const done = new Map<string, HTMLCanvasElement>();

/** Where the heel of the stick is, and how high the butt end reaches above it. */
interface Stick { x: number; up: number }
/** A shaft meets its blade at about 135 degrees, so it rises as fast as it goes along. */
const LIE = 1;

interface Row { text: string; x: number; y: number; size: number; tag: number }
const [WHITE, GOLD, WOOD, TAPE, PUCK, GLASS, BASE, RAY] = [100, 101, 102, 103, 104, 105, 106, 107];

interface Name { rows: readonly Row[]; stick: Stick; light?: Spot; lines?: Spot }
interface Spot { x: number; y: number }
export const NAMES: Record<string, Name> = {
  light: { rows: [{ text: 'LIGHT THE', x: 0.4, y: 0, size: 0.7, tag: WHITE }, { text: 'LAMP', x: 0, y: 9.8, size: 1, tag: GOLD }], stick: { x: 15.8, up: 34.5 }, light: { x: 47.6, y: 9.8 } },
  coast: { rows: [{ text: 'COAST TO', x: 0.4, y: 0, size: 0.8, tag: WHITE }, { text: 'COAST', x: 0, y: 11, size: 1, tag: GOLD }], stick: { x: 25.4, up: 36 }, light: { x: 57.2, y: 11 } },
  rush: { rows: [{ text: 'COAST TO', x: 0.4, y: 0, size: 0.8, tag: WHITE }, { text: 'COAST', x: 0, y: 11, size: 1, tag: GOLD }], stick: { x: 25.4, up: 36 }, lines: { x: 57, y: 11 } },
  sin: { rows: [{ text: 'SIN', x: 1, y: 0, size: 1, tag: WHITE }, { text: 'BIN', x: 0, y: 13.4, size: 1, tag: GOLD }], stick: { x: 9.5, up: 36 } },
};

/** `tall` is the height of the big word's letters. The picture is as big as it needs to be. */
export function draft(id: string, tall: number): HTMLCanvasElement {
  tall = Math.round(tall);
  const key = `${tall}${id}`;
  let canvas = done.get(key);
  if (!canvas) done.set(key, canvas = compose(NAMES[id]!.rows, tall, NAMES[id]!.stick, NAMES[id]!.light, NAMES[id]!.lines));
  return canvas;
}

/** Lays out rows of letters, over a stick if there is one. */
function compose(rows: readonly Row[], tall: number, stick: Stick | null, light?: Spot, lines?: Spot): HTMLCanvasElement {
  const unit = tall / 12;
  const line = Math.max(1, Math.round(tall / 16));
  const rim = stick ? Math.max(1, Math.round(tall / 15)) : 0;
  const deep = stick ? Math.max(2, Math.round(tall / 9)) : line;
  const pad = line * 2 + rim + 2;
  const base = Math.max(...rows.map((r) => r.y + 12 * r.size));
  const wide = Math.max(light ? light.x + 16 : lines ? lines.x + 17 : 0, ...rows.map((r) => r.x + span(r.text) * r.size));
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
      const letter = LETTERS[c];
      if (letter) sheet.fill(letter.lines.map((l) => outline(l, at, y, size)), tag);
      at += ((letter?.wide ?? 4) + GAP) * size;
    }
  }
  if (lines) {
    // Streaks behind a skater going the way the blade points.
    const put = (...p: number[]) => sheet.fill([outline(p, lines.x, lines.y, 1)], RAY);
    put(0, 1, 15.5, 2, 0, 3.4);
    put(0, 5, 10.5, 5.9, 0, 7.3);
    put(0, 8.9, 13.5, 9.9, 0, 11.3);
  }
  if (light) {
    const put = (tag: number, ...p: number[]) => sheet.fill([outline(p, light.x, light.y, 1)], tag);
    put(GLASS, 1, 9, 1, 4.2, 1.7, 2.1, 3.4, 0.6, 6.8, 0.6, 8.5, 2.1, 9.2, 4.2, 9.2, 9);
    put(BASE, 0, 9, 10.2, 9, 10.2, 12, 0, 12);
    put(RAY, 11, 3, 14.4, 1.2, 14.9, 2.6, 11.5, 4.2);
    put(RAY, 11.4, 5.6, 15.4, 5.4, 15.4, 6.9, 11.4, 6.9);
    put(RAY, 11.5, 8.4, 14.9, 9.8, 14.3, 11.2, 11, 9.7);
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
          if (near === WHITE || near === GOLD || near === GLASS || near === BASE) sheet.dots[i] = 0;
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
      const spot = light ?? lines;
      if (tag >= GLASS && spot) {
        const down = (y + 0.5 - pad) / unit - over - spot.y;
        const along = (x + 0.5 - pad) / unit - ahead - spot.x - (base - spot.y - down) * LEAN;
        const odd = (x + y) % 2 ? 0.25 : -0.25;
        if (tag === RAY) dots[y * w + x] = down < 5 + odd * 3 ? 8 : 9;
        else if (tag === BASE) dots[y * w + x] = down < 10 ? 19 : down < 11.2 ? 5 : 20;
        else {
          const hot = Math.hypot((along - 5.1) * 1.05, down - 5.6) + odd;
          dots[y * w + x] = hot < 1.7 ? 15 : hot < 2.8 ? 16 : along > 8 + odd || down > 8.2 ? 18 : along > 1.8 && along < 2.7 && down < 6 && down > 2.6 ? 16 : 17;
        }
        continue;
      }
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
