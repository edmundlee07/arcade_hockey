import { BENCHES, bulk, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, isOpen, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { rgb } from './figure';
import { CROWD } from './palette';
import { logo } from './logo';
import { buildNet, pipe } from './net';
import { SCREEN } from './bigscreen';
import { blend } from './outfit';
import { drawText, makeCanvas, textWidth } from './text';

/** Heights above the ice. */
const BOARD = 24;
/** How far the crease reaches from the middle of the net. */
export const creaseSize = (): number => 37 * bulk;
/** How far the boards lean out, so all of them show their faces from above. */
export const LEAN = 20;
/** The stands start this far outside the rink, leaving room for the benches. */
const STANDS = 44;
const ROW_DEEP = 15;
const ROW_RISE = 11;
const ROWS = 22;
/** Rows from here up are a second deck, over a ring of moving lights. */
const UPPER = 9;
const DECK_RISE = 26;
const DECK_DEEP = 6;
const rowDeep = (k: number): number => STANDS + k * ROW_DEEP + (k >= UPPER ? DECK_DEEP : 0);
const rowHigh = (k: number): number => 7 + k * ROW_RISE + (k >= UPPER ? DECK_RISE : 0);

/** How high the seats are this far past the end of the rink. */
export const seatsAt = (past: number): number =>
  past < STANDS ? 0 : 35 + (Math.min(past, STANDS + ROWS * ROW_DEEP) - STANDS) * (ROW_RISE / ROW_DEEP) + (past > STANDS + UPPER * ROW_DEEP - 20 ? DECK_RISE : 0);

/** Same picture every time. */
export function scatter(seed: number) {
  let n = seed;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
}

/** Smooth bumps between 0 and 1, `size` units across. The same every time. */
export function bumps(seed: number, size: number): (x: number, y: number) => number {
  const at = (i: number, j: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [u, v] = [x / size, y / size];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [ease(u - i), ease(v - j)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

// ------------------------------------------------------------------ pictures

/** Two shades, checkered together. This is how 16-bit games mixed colours. */
type Pair = readonly [string, string];
const RED: Pair = ['#d07088', '#d86078'];
const PINK: Pair = ['#d87890', '#e8c0d4'];
const BLUE: Pair = ['#90a0f8', '#8088e8'];
const DOTTED: Pair = ['#8898f0', '#c8d8f8'];

/** The ice is seen at a slant, so its picture needs fewer rows than columns. */
export const RISE = 0.866;
export const ICE_ROWS = Math.ceil(RINK.height * RISE);
/** Spots and circles, shared by both ends. */
const SPOT_X = 118;
const SPOT_Y = 100;
const RING = 52;

/** The ice and its markings. */
export function paintIce(): HTMLCanvasElement {
  const W = RINK.width;
  const [canvas, g] = makeCanvas(W, ICE_ROWS);
  const img = g.createImageData(W, ICE_ROWS);
  const px = new Uint32Array(img.data.buffer);
  const pack = (hex: string) => {
    const [r, gr, b] = rgb(hex) as [number, number, number];
    return (255 << 24) | (b << 16) | (gr << 8) | r;
  };
  const rnd = scatter(77);
  const pick = ['#d0d8f8', '#c8d8f8', '#c8d0f0', '#d0e0f8', '#c0d0f0', '#d4d4f4', '#c0d8f8'].map(pack);
  const frost = pack('#f0f4fc');

  // Mottled ice: little blotches of nearly the same pale blue, some of them lilac.
  const cells = Math.ceil(W / 3);
  let blotch: number[] = [];
  for (let j = 0; j < ICE_ROWS; j++) {
    if (j % 2 === 0) blotch = Array.from({ length: cells + 1 }, () => Math.floor(rnd() * rnd() * 7));
    const y = (j + 0.5) / RISE;
    for (let x = 0; x < W; x++) {
      const at = rnd() < 0.35 ? Math.floor(rnd() * 7) : blotch[Math.floor((x + (j >> 1) * 5) / 3) % cells]!;
      // White scrapings along the boards.
      const r = RINK.cornerRadius;
      const [ex, ey] = [Math.max(r + RINK.boards - x, x - (W - RINK.boards - r), 0), Math.max(r + RINK.boards - y, y - (RINK.height - RINK.boards - r), 0)];
      const gap = r - (ex && ey ? Math.hypot(ex, ey) : Math.max(ex, ey));
      px[j * W + x] = gap < 3 || (gap < 9 && (x + j) % 2) || (gap < 14 && x % 2 && j % 2) ? frost : pick[at]!;
    }
  }

  // Old skate marks: long shallow curves, some cut pale and some worn darker.
  const groove = pack('#b4c4ec');
  for (let i = 0; i < 150; i++) {
    const [cx, cy, r] = [rnd() * W, rnd() * RINK.height, 24 + rnd() * 110];
    const from = rnd() * 7;
    const steps = r * (0.3 + rnd() * 0.9);
    const color = rnd() < 0.6 ? frost : groove;
    for (let k = 0; k < steps; k++) {
      const a = from + k / r;
      const [x, j] = [Math.floor(cx + Math.cos(a) * r), Math.floor((cy + Math.sin(a) * r) * RISE)];
      if (rnd() < 0.55 && x >= 0 && x < W && j >= 0 && j < ICE_ROWS) px[j * W + x] = color;
    }
  }

  const paint = (x: number, j: number, [a, b]: readonly [number, number]) => {
    if (x >= 0 && x < W && j >= 0 && j < ICE_ROWS) px[j * W + x] = (x + j) % 2 ? a : b;
  };
  markRink((x0, y0, x1, y1, pair, test) => {
    const color = pair.map(pack) as [number, number];
    for (let j = Math.floor(y0 * RISE); j <= y1 * RISE; j++) {
      for (let x = Math.floor(x0); x <= x1; x++) if (test(x + 0.5, (j + 0.5) / RISE)) paint(x, j, color);
    }
  }, { red: RED, blue: BLUE, pink: PINK, dotted: DOTTED, crease: ['#90a0f0', '#90a0f0'], white: ['#e8f4fc', '#d0ecfc'] });
  g.putImageData(img, 0, 0);
  return canvas;
}

/** Colours every dot in a box where `test` holds. Distances are rink units. */
type Fill = (x0: number, y0: number, x1: number, y1: number, color: Pair, test: (x: number, y: number) => boolean) => void;

/** Everything painted on a proper rink: lines, circles, spots and creases. */
export function markRink(fill: Fill, inks: Record<'red' | 'blue' | 'pink' | 'dotted' | 'crease' | 'white', Pair>): void {
  const W = RINK.width;
  const { red, blue, pink, dotted, crease, white } = inks;
  const row = (y: number, half: number, color: Pair) => fill(0, y - half, W, y + half, color, (_, v) => Math.abs(v - y) < half);
  const ring = (cx: number, cy: number, r: number, color: Pair, thick = 1.3) =>
    fill(cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3, color, (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) < thick);
  const spot = (cx: number, cy: number) => {
    fill(cx - 8, cy - 8, cx + 8, cy + 8, red, (x, y) => Math.hypot(x - cx, y - cy) < 6.5);
    fill(cx - 5, cy - 2, cx + 5, cy + 2, white, (x, y) => Math.abs(x - cx) < 4.5 && Math.abs(y - cy) < 1);
  };

  // The centre line is slanted stripes.
  row(CENTER_Y, 4.5, pink);
  fill(0, CENTER_Y - 6, W, CENTER_Y + 6, red, (x, y) => Math.abs(y - CENTER_Y) < 4.5 && (x + y) % 11 < 6);
  for (const y of [CENTER_Y - 116, CENTER_Y + 116]) {
    row(y, 4.6, dotted);
    row(y, 3.2, blue);
  }
  ring(CENTER_X, CENTER_Y, RING, dotted);
  // The referee's own patch, in front of the timekeeper.
  fill(W - RINK.boards - 34, CENTER_Y - 34, W, CENTER_Y + 34, red, (x, y) => Math.abs(Math.hypot(x - (W - RINK.boards), y - CENTER_Y) - 30) < 1.2);
  for (const side of [0, 1] as Side[]) {
    const line = goalLineY(side);
    const out = outward(side);
    const [size, far] = [creaseSize(), creaseSize() + 5];
    fill(CENTER_X - far, line - far, CENTER_X + far, line + far, crease, (x, y) => (y - line) * out > 0 && Math.hypot(x - CENTER_X, y - line) < size);
    fill(CENTER_X - far, line - far, CENTER_X + far, line + far, red, (x, y) => (y - line) * out > 0 && Math.abs(Math.hypot(x - CENTER_X, y - line) - size) < 1.3);
    row(line, 1.5, red);
    // Marks inside the crease, and where a goalie may play the puck behind the net.
    for (const dir of [-1, 1]) {
      const at = CENTER_X + dir * size * 0.62;
      fill(at - 1.2, Math.min(line, line + out * size * 0.79), at + 1.2, Math.max(line, line + out * size * 0.79), red, (_, y) => (y - line) * out > size * 0.68);
      const back = line - out * 60;
      fill(CENTER_X - 100, Math.min(line, back), CENTER_X + 100, Math.max(line, back), red, (x, y) => Math.abs(x - CENTER_X - dir * (38 * bulk + (Math.abs(y - line) / 60) * 34)) < 1.2);
    }
    for (const x of [CENTER_X - SPOT_X, CENTER_X + SPOT_X]) {
      const y = line + out * SPOT_Y;
      ring(x, y, RING, red);
      spot(x, y);
      // Two corners either side of the spot, for sticks and skates.
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        fill(x + Math.min(dx * 9, dx * 20), y + dy * 5 - 2, x + Math.max(dx * 9, dx * 20), y + dy * 5 + 2, red, (_, v) => Math.abs(v - y - dy * 5) < 1);
        fill(x + dx * 9 - 2, y + Math.min(dy * 5, dy * 15), x + dx * 9 + 2, y + Math.max(dy * 5, dy * 15), red, (u) => Math.abs(u - x - dx * 9) < 1);
      }
      spot(x, CENTER_Y + (side === 0 ? 1 : -1) * 92);
      // The short marks where wingers line up.
      for (const dir of [-1, 1]) {
        for (const dy of [-7, 7]) {
          const from = x + dir * (RING + 1);
          fill(Math.min(from, from + dir * 13), y + dy - 2, Math.max(from, from + dir * 13), y + dy + 2, red, (_, v) => Math.abs(v - y - dy) < 1.16);
        }
      }
    }
  }
}

/** The home team's badge and city, painted under the ice. */
export function paintHome(ice: HTMLCanvasElement, home: Kit, season = '', classic = false): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(ice.width, ice.height);
  g.drawImage(ice, 0, 0);
  const stamp = (from: HTMLCanvasElement, y: number, strength: number) => {
    g.globalAlpha = strength;
    g.drawImage(from, Math.round(CENTER_X - from.width / 2), Math.round((y - from.height / 2) * RISE), from.width, Math.round(from.height * RISE));
  };
  // Pale enough that the puck and the players still stand out.
  stamp(logo(home, 78, ''), CENTER_Y, 0.42);
  for (const [text, y] of [[home.city, CENTER_Y - 84], [home.name, CENTER_Y + 84]] as const) {
    const [word, w] = makeCanvas(textWidth(text, 3), 21);
    drawText(w, text, 0, 0, home.tone === 'black' ? '#a87404' : home.jersey, { size: 3 });
    stamp(word, y, 0.2);
  }
  if (season || classic) {
    // The big game has its own markings at both ends.
    for (const y of [CENTER_Y - 205, CENTER_Y + 205]) {
      if (!classic) stamp(logo('CUP', 64, ''), y, 0.6);
      for (const [text, up] of !classic ? [['CUP FINAL', 48], [season, 74]] as const : [['OUTDOOR', -14], ['CLASSIC', 12], [season, 38]] as const) {
        const [word, w] = makeCanvas(textWidth(text, 2), 14);
        drawText(w, text, 0, 0, classic ? '#2c50b0' : '#a87404', { size: 2 });
        stamp(word, y + up, 0.42);
      }
    }
  }
  return canvas;
}

export const BOARD_WIDE = 1024;
/** Dots of the picture to each rink unit. */
export const BOARD_FINE = 2;
/** Everything on the boards is made up. */
const ADS: readonly (readonly [text: string, ink: string, ground: string])[] = [
  ['ICE COLA', '#ffffff', '#b83040'], ['PIXEL PIZZA', '#b84818', ''], ['NORTH FREIGHT', '#285898', ''], ['FROST TIRES', '#f8c848', '#30343f'],
  ['HOME', '', ''], ['BIG AL\'S SKATES', '#20704c', ''], ['16 BIT BANK', '#ffffff', '#285898'], ['MITTENS & CO', '#803068', ''],
];

const CLASSIC_ADS: typeof ADS = [
  ['OUTDOOR CLASSIC', '#ffffff', '#1c3470'], ['HOT COCOA CO', '#6c3820', '#f4e4c8'], ['HOME', '', ''], ['WOOLLY SOCKS', '#ffffff', '#b83040'],
  ['OUTDOOR CLASSIC', '#ffffff', '#1c3470'], ['NORTH FREIGHT', '#285898', ''], ['HOME', '', ''], ['FROST TIRES', '#f8c848', '#30343f'],
];

/** The picture of the boards has the long strip that goes round and round on top, and panels for one spot each below it. */
export const BOARD_PARTS = 2;

/** The panels in front of each team's bench, and a long one for both penalty boxes: which side, where, how long, and where they are on the picture. */
const PANELS = ([[-1, BENCHES.across, BENCHES.half], [-1, -BENCHES.across, BENCHES.half], [1, 0, BENCHES.box + BENCHES.boxHalf]] as const)
  .map(([side, y, half], i) => ({ side, y: CENTER_Y + y, half, u: [4, 132, 260][i]! }));

/** Panels laid on the slope of the boards. */
export function layPanels(m: Mesh, lean = LEAN, high = BOARD): void {
  const [u, v] = [(x: number) => x / BOARD_WIDE, (row: number) => (1 + row / 32) / BOARD_PARTS];
  for (const p of PANELS) {
    const at = (y: number, row: number): V => {
      const t = 1 - row / 32;
      const d = RINK.boards - t * lean - 0.35;
      return [p.side < 0 ? d + 0.7 : RINK.width - d - 0.7, y, t * high + 0.3];
    };
    const [from, to] = [p.y - p.side * p.half, p.y + p.side * p.half];
    m.quad(at(from, 21), at(to, 21), at(to, 4), at(from, 4), [u(p.u), v(4), u(p.u + p.half * 2), v(21)], [1, 1, 1, 1]);
  }
}

/** What is written on one of them. */
export function paintPanel(g: CanvasRenderingContext2D, i: number, text: string, ground: string, trim: string, mark?: HTMLCanvasElement, ends: readonly string[] = []): void {
  const { u, half } = PANELS[i]!;
  const [wide, y] = [half * 2, 32];
  const box = (x: number, top: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(u + x, y + top, w, h);
  };
  box(-2, 2, wide + 4, 21, '#282c38');
  box(0, 4, wide, 17, ground);
  box(0, 4, wide, 1.5, trim);
  box(0, 19.5, wide, 1.5, trim);
  // A door at each end of the penalty boxes, in the colours of whoever goes through it.
  for (const [k, color] of ends.entries()) {
    const x = k ? wide - 22 : 0;
    box(x, 4, 22, 17, color);
    box(x + (k ? 0 : 21), 4, 1, 17, '#f8f8f8');
    box(x + (k ? 3 : 15), 11, 4, 2, '#f8f8f8');
  }
  // The door of a bench is at the end nearest the middle, with hinges and a latch.
  const inner = i % 2 ? 0 : wide - 15;
  const room = mark ? wide - 38 : wide - 6 - ends.length * 22;
  const squeeze = Math.min(1.5, room / textWidth(text));
  const [word, w] = makeCanvas(textWidth(text) + 1, 9);
  drawText(w, text, 0, 1, '#ffffff');
  const across = word.width * squeeze;
  const mid = u + wide / 2 + (mark ? (i % 2 ? 15.5 : 0.5) : 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(word, mid - across / 2, y + 6, across, 13);
  if (mark) {
    g.drawImage(mark, u + (i % 2 ? 16.5 : 1), y + 5, 15, 15);
    box(inner, 4, 15, 17, 'rgba(0, 0, 0, 0.28)');
    for (const top of [7, 15]) box(inner + (i % 2 ? 0 : 11), top, 4, 1.5, '#d8dce8');
    box(inner + (i % 2 ? 9 : 2), 11, 4, 2, '#f8f8f8');
  }
}

/** Thick boards: a red rail, a wide scuffed panel with signs, and a gold strip near the ice. */
export function paintBoards([home, away]: readonly [Kit, Kit], classic = false): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_PARTS * BOARD_FINE);
  g.scale(BOARD_FINE, BOARD_FINE);
  const rnd = scatter(31);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const W = BOARD_WIDE;
  const spot = () => Math.floor(rnd() * W * 2) / 2;
  const rail = classic ? ['#6888d0', '#24448c', '#90b0f0'] as const : ['#e06070', '#c03848', '#f0909c'] as const;
  box(0, 0, W, 1, rail[0]);
  box(0, 1, W, 2, rail[1]);
  box(0, 1, W, 0.5, rail[2]);
  box(0, 3, W, 2, '#f4f4f8');
  box(0, 5, W, 15, '#ccd0d8');
  box(0, 5, W, 2, '#dce0e8');
  box(0, 17, W, 3, '#a8acb8');
  // One sign to every other panel, between gates and bare boards.
  (classic ? CLASSIC_ADS : ADS).forEach(([text, ink, ground], i) => {
    // Two of them make room for the penalty boxes.
    const mid = i * 128 + 32 + (i === 4 ? -28 : i === 5 ? 56 : 0);
    const own = text === 'HOME';
    const words = own ? home.name : text;
    const wide = textWidth(words) * 1.3;
    if (ground || own) box(mid - 31, 5, 62.5, 15, own ? plate(home) : ground);
    const squeeze = Math.min(1.3, (own ? 42 : 58) / textWidth(words));
    const [word, w] = makeCanvas(textWidth(words) + 1, 9);
    drawText(w, words, 0, 1, own ? '#ffffff' : ink);
    g.imageSmoothingEnabled = false;
    const across = Math.min(wide, textWidth(words) * squeeze);
    g.drawImage(word, mid - across / 2 + (own ? 8 : 0), 6, word.width * squeeze, 12.6);
    if (own) g.drawImage(logo(home, 28, '#ffffff'), mid - 29, 5, 15, 15);
  });
  // Slanted scuffs, as if light catches each panel.
  for (let x = 70; x < W; x += 16) if (x % 128 > 66) for (let i = 0; i < 9; i++) box(x + (i >> 1), 16 - i, 2, 1, i % 3 ? '#a8acb8' : '#9498a4');
  // Black smudges where pucks have hit, and scrapes from skates and sticks.
  for (let i = 0; i < 150; i++) box(spot(), 7 + rnd() * 9, 1 + rnd() * 2.5, 0.5 + rnd(), rnd() < 0.5 ? '#787c88' : '#989ca8');
  for (let i = 0; i < 90; i++) box(spot(), 8 + rnd() * 9, 4 + rnd() * 12, 0.5, '#e8ecf4');
  box(0, 20, W, 1, '#585c64');
  box(0, 21, W, 1, '#f8c850');
  box(0, 22, W, 3, '#e8a828');
  box(0, 25, W, 1, '#b87820');
  box(0, 26, W, 1, '#686c74');
  box(0, 27, W, 5, '#e4e8f0');
  // Scuffed paint low down, with snow banked against it.
  for (let i = 0; i < 260; i++) box(spot(), 21.5 + rnd() * 3.5, 1 + rnd() * 4, 0.5, rnd() < 0.6 ? '#c88c20' : '#f8d880');
  for (let x = 0; x < W; x += 1) box(x, 30 - rnd() * 3, 1, 5, '#f8fcff');
  // Seams between panels, each bolted down both sides.
  for (let x = 0; x < W; x += 64) {
    box(x, 5, 1, 15, '#707480');
    box(x + 1, 5, 0.5, 15, '#f0f4fc');
    for (const y of [6.5, 12, 17.5]) for (const dx of [-2.5, 3]) {
      box((x + dx + W) % W, y, 1, 1, '#606470');
      box((x + dx + W) % W, y, 0.5, 0.5, '#f0f4fc');
    }
  }
  // A gate now and then, with hinges and a handle.
  for (let x = 76; x < W; x += 256) {
    box(x, 4, 1, 16, '#50545c');
    box(x + 40, 4, 1, 16, '#50545c');
    for (const y of [7, 15]) box(x - 1, y, 4, 1.5, '#70747c');
    box(x + 32, 9, 5, 2, '#50545c');
    box(x + 32, 9, 5, 0.5, '#f8f8f8');
  }
  box(0, 32, W, 32, '#e4e8f0');
  for (const [i, kit] of [home, away].entries()) {
    paintPanel(g, i, kit.name, plate(kit), '#ffffff', logo(kit, 28, '#ffffff'));
  }
  paintPanel(g, 2, 'PENALTY BOX', '#20242f', '#f8c850', undefined, [plate(away), plate(home)]);
  return canvas;
}

/** What textured pieces are made of. These follow 1, which means plain. */
export const Stuff = { Rubber: 2, Concrete: 3, Riser: 4, Wood: 5, Panel: 6, Stairs: 7, Snow: 8, Siding: 9, Logs: 10, Lake: 11 } as const;
const STUFF = 2;
/** Rink units covered before the pattern repeats. */
const STUFF_SIZE = 64;

/** One pale square picture for each kind of stuff, coloured later. */
export function paintStuff(): HTMLCanvasElement[] {
  const S = STUFF_SIZE;
  const rnd = scatter(404);
  return Object.values(Stuff).map((kind) => {
    const [canvas, g] = makeCanvas(S, S);
    const box = (x: number, y: number, w: number, h: number, light: number) => {
      const v = Math.round(light * 255);
      g.fillStyle = `rgb(${v}, ${v}, ${v})`;
      g.fillRect(x, y, w, h);
    };
    const specks = (count: number, light: number, spread: number, size = 2) => {
      for (let i = 0; i < count; i++) box(Math.floor(rnd() * S), Math.floor(rnd() * S), 1 + Math.floor(rnd() * size), 1 + Math.floor(rnd() * size), light + (rnd() - 0.5) * spread);
    };
    box(0, 0, S, S, 0.86);
    if (kind === Stuff.Rubber) {
      // Interlocking mats with raised studs.
      for (let y = 2; y < S; y += 8) for (let x = 2 + (y % 16 === 2 ? 4 : 0); x < S; x += 8) {
        box(x, y, 3, 3, 0.7);
        box(x, y, 2, 2, 1);
      }
      specks(50, 0.78, 0.25);
      for (const at of [0, 32]) {
        box(at, 0, 1, S, 0.5);
        box(0, at, S, 1, 0.5);
      }
    } else if (kind === Stuff.Concrete || kind === Stuff.Stairs) {
      specks(260, 0.84, 0.34, 3);
      // Cracks wander across it.
      for (let i = 0; i < 3; i++) {
        let [x, y] = [rnd() * S, rnd() * S];
        for (let k = 0; k < 22; k++) {
          box(Math.floor(x) & 63, Math.floor(y) & 63, 1, 1, 0.52);
          x += 1;
          y += Math.floor(rnd() * 3) - 1;
        }
      }
    } else if (kind === Stuff.Riser) {
      for (let x = 0; x < S; x += 16) box(x, 0, 1, S, 0.62);
      specks(120, 0.8, 0.3);
    } else if (kind === Stuff.Wood) {
      for (let y = 0; y < S; y++) box(0, y, S, 1, 0.84 + ((y * 7) % 5) * 0.035);
      for (let i = 0; i < 60; i++) box(Math.floor(rnd() * S), Math.floor(rnd() * S), 1, 4 + Math.floor(rnd() * 9), 0.66 + rnd() * 0.2);
      for (let x = 0; x < S; x += 4) box(x, 0, 1, S, 0.5);
    } else if (kind === Stuff.Snow) {
      box(0, 0, S, S, 0.95);
      // Soft drifts, and a sparkle here and there.
      for (let i = 0; i < 26; i++) {
        const [x, y, w] = [Math.floor(rnd() * S), Math.floor(rnd() * S), 5 + Math.floor(rnd() * 14)];
        box(x, y, w, 1, 0.88);
        box(x + 2, y + 1, w, 1, 0.91);
        box(x + 1, y - 1, w, 1, 1);
      }
      specks(60, 0.98, 0.1);
    } else if (kind === Stuff.Lake) {
      // Glassy, with cloudy patches and a few fine scratches.
      for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
        // Waves that meet up at the edges, so that no seam or spot shows where the picture repeats.
        const [u, v] = [(x / S) * Math.PI * 2, (y / S) * Math.PI * 2];
        const cloud = Math.sin(u + Math.sin(v * 2) * 1.2) + Math.sin(v * 2 - Math.sin(u) * 1.6) * 0.7 + Math.sin(u * 3 + v) * 0.5;
        box(x, y, 2, 2, 0.9 + Math.round(cloud * 1.4) * 0.011);
      }
      for (let i = 0; i < 9; i++) {
        const [x, y, n] = [rnd() * S, rnd() * S, 4 + rnd() * 12];
        for (let k = 0; k < n; k++) box(Math.floor(x + k) & 63, Math.floor(y + k * (i % 2 ? 0.4 : -0.7)) & 63, 1, 1, 1);
      }
    } else if (kind === Stuff.Siding) {
      for (let y = 0; y < S; y += 8) {
        box(0, y, S, 1, 0.55);
        box(0, y + 1, S, 1, 1);
      }
      specks(60, 0.86, 0.16, 3);
    } else if (kind === Stuff.Logs) {
      for (let y = 0; y < S; y += 8) for (let k = 0; k < 8; k++) box(0, y + k, S, 1, [0.4, 0.7, 0.92, 1, 0.95, 0.84, 0.7, 0.55][k]!);
      specks(110, 0.75, 0.3, 4);
    } else {
      // Steel sheets with bolts.
      specks(80, 0.84, 0.2, 3);
      for (let x = 0; x < S; x += 32) {
        box(x, 0, 1, S, 0.5);
        for (let y = 4; y < S; y += 16) box(x + 3, y, 2, 2, 1);
      }
    }
    return canvas;
  });
}

/**
 * Four different rows of fans, painted four times: sitting, cheering, and both
 * again from behind. Banners for each team are painted underneath.
 */
const FAN_ROWS = 4;
const FAN_TALL = 30;
const FAN_WIDE = 13;
const FANS = 64;
const FLAG_WIDE = 128;
const FLAG_TALL = 30;
const CROWD_WIDE = FAN_WIDE * FANS;
const CROWD_TALL = FAN_TALL * FAN_ROWS * 4 + FLAG_TALL;
/** How far down the picture the cheering fans are. */
export const CHEER_SHIFT = (FAN_TALL * FAN_ROWS) / CROWD_TALL;
const SKINS = ['#e8b088', '#f0c09c', '#d89870', '#b87c50', '#8c5834', '#684028'];
const HAIRS = ['#281810', '#181820', '#58301c', '#7c4820', '#b88438', '#d8b060', '#a04018', '#a8a8a8', '#e0e0e0'];

/**
 * One fan and their seat, `base` being the floor. The same numbers are drawn
 * from `rnd` whatever they are doing, so they look the same sitting and
 * cheering, from in front and behind.
 */
function paintFan(g: CanvasRenderingContext2D, left: number, base: number, rnd: () => number, kits: readonly [Kit, Kit], up: boolean, behind: boolean): void {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const team = kits[rnd() < 0.68 ? 0 : 1]!;
  const [skin, hair, cut] = [pick(SKINS), pick(HAIRS), rnd()];
  const [plain, wears, hat, holds, face, extra] = [pick(CROWD), rnd(), rnd(), rnd(), rnd(), rnd()];
  const [keen, away, child] = [rnd() < 0.75, rnd() < 0.07, rnd() < 0.12];
  const [seat, nudge] = [Math.floor(rnd() * 3), Math.floor(rnd() * 3) / 2];
  // A little dull, so that the crowd stays behind the game.
  const [main, trim] = [plate(team), team.trim === plate(team) ? team.third : team.trim].map((c) => blend(c, '#181c30', 0.24)) as [string, string];
  const x = left + nudge;
  let lift = 0;
  const box = (dx: number, dy: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x + dx, base - dy - lift, w, h);
  };

  // A folding seat, seen wherever nobody sits.
  box(0, 13.5, 12, 13.5, '#1c2438');
  box(1, 13, 10, 7, '#34446c');
  box(1, 13, 10, 0.5, '#6478ac');
  box(1.5, 12, 9, 0.5, '#4c5c88');
  box(5, 10.5, 2, 1.5, '#c8ccd8');
  if (away) {
    box(1, 5, 10, 2, '#4c5c88');
    box(1, 3, 10, 0.5, '#141828');
    // Somebody's coat, kept warm.
    if (extra < 0.4) box(1.5, 12, 5, 7, plain);
    return;
  }
  const standing = up && keen;
  lift = (standing ? 3 : 0) + (child ? -3 : seat);
  const sweater = wears < 0.4;
  const shirt = sweater ? main : wears < 0.46 ? '#e8e8f0' : plain;
  const dark = 'rgba(0, 0, 0, 0.3)';

  // Body: a team sweater, an open jacket, a zipped coat or a woolly jumper.
  box(2, 15, 8, 1, shirt);
  box(1, 14.5, 10, 0.5, shirt);
  box(0.5, 14, 11, 14 + lift, shirt);
  if (sweater) {
    box(0.5, 6, 11, 0.5, team.third);
    box(0.5, 5.5, 11, 2, trim);
    box(0.5, 3.5, 11, 0.5, team.third);
    box(0.5, 9, 2.5, 1.5, trim);
    box(9, 9, 2.5, 1.5, trim);
    if (behind) drawText(g, String(2 + Math.floor(extra * 7)), x + 3.5, base - 13.5 - lift, '#ffffff');
    else {
      box(4, 12.5, 4, 4, trim);
      box(4.5, 12, 3, 3, team.third);
      box(5, 11.5, 2, 1.5, main);
    }
  } else if (wears < 0.76 && !behind) {
    box(4, 14.5, 4, 14 + lift, face < 0.5 ? '#e8e8f0' : '#a8b0c0');
    box(3.5, 14, 0.5, 13, dark);
    box(8, 14, 0.5, 13, dark);
    box(5.5, 14, 1, 9, extra < 0.5 ? main : '#802838');
  } else if (wears < 0.88) {
    if (!behind) box(5.5, 14, 0.5, 14, '#d8d8e0');
    box(1, 9, 10, 0.5, dark);
    box(1, 5, 10, 0.5, dark);
  } else {
    for (const y of [12, 9, 6]) for (let k = 0; k < 5; k++) box(1 + k * 2 + (y % 2), y, 1, 1, '#d8d0c0');
  }
  // Arms, with creases, darker down one side.
  box(2.5, 12, 0.5, 9, dark);
  box(9, 12, 0.5, 9, dark);
  box(8.5, 14, 3, 14 + lift, 'rgba(0, 0, 0, 0.26)');
  if (!standing) {
    box(2, 4.5, 2.5, 1.5, skin);
    box(7.5, 4.5, 2.5, 1.5, skin);
  }

  // Neck and head.
  const shade = 'rgba(80, 24, 24, 0.36)';
  box(4.5, 16.5, 3, 2.5, skin);
  box(4.5, 16, 3, 0.5, shade);
  if (behind) {
    box(3, 23, 6, 6, hair);
    box(3.5, 23.5, 5, 0.5, hair);
    box(4, 17.5, 4, 1, cut < 0.35 ? hair : skin);
    box(4, 22, 1.5, 0.5, 'rgba(255, 255, 255, 0.22)');
  } else {
    box(3, 22.5, 6, 5, skin);
    box(3.5, 17.5, 5, 0.5, skin);
    box(8, 22, 1, 4.5, shade);
    // Ears.
    box(2.5, 20.5, 0.5, 1.5, skin);
    box(9, 20.5, 0.5, 1.5, skin);
    // Eyes with whites, eyebrows, a nose, cheeks and a mouth.
    const wide = standing || face > 0.7;
    for (const e of [4, 6.5]) {
      box(e, 20.5, 1.5, 1, '#f8f8f8');
      box(e + (seat ? 0.5 : 1), 20.5, 0.5, 1, '#181018');
      box(e, wide ? 21.5 : 21, 1.5, 0.5, hair === '#e0e0e0' ? '#909090' : '#2c1810');
    }
    box(5.5, 20, 0.5, 1, 'rgba(255, 240, 220, 0.6)');
    box(5.5, 19, 1, 0.5, shade);
    if (standing) {
      box(4.5, 18.5, 3, 1, '#501018');
      box(5, 18.5, 2, 0.5, '#ffffff');
    } else box(4.5 + (face < 0.4 ? 0.5 : 0), 18.5, face < 0.4 ? 2 : 3, 0.5, '#883038');
    if (face < 0.2 && !child) {
      // Beards, moustaches, glasses and painted cheeks.
      box(3, 19.5, 1, 2, hair);
      box(8, 19.5, 1, 2, hair);
      box(3.5, 18, 5, 0.5, hair);
      box(4, 17.5, 4, 0.5, hair);
      box(4.5, 19, 3, 0.5, hair);
    } else if (face < 0.28 && !child) box(4.5, 19, 3, 0.5, hair);
    else if (face > 0.86) {
      box(3.5, 21, 2, 0.5, '#101018');
      box(6, 21, 2.5, 0.5, '#101018');
      box(3.5, 19.5, 5, 0.5, 'rgba(16, 16, 24, 0.5)');
    } else if (face > 0.76 && sweater) {
      box(3, 20, 1.5, 1.5, main);
      box(7.5, 20, 1.5, 1.5, trim);
    }
    // Hair: long, short, curly, or hardly any.
    if (cut < 0.35) {
      box(3, 24, 6, 2, hair);
      box(2, 23.5, 1, 7.5, hair);
      box(9, 23.5, 1, 7.5, hair);
      box(3, 22, 1, 1, hair);
    } else if (cut < 0.8) {
      box(3, 24, 6, 1.5, hair);
      box(2.5, 23.5, 0.5, 2.5, hair);
      box(9, 23.5, 0.5, 2.5, hair);
      box(cut < 0.55 ? 3 : 6, 22.5, 3, 0.5, hair);
    } else if (cut < 0.9) {
      for (const [a, b] of [[2, 23], [3, 25], [5, 25.5], [7, 25], [8.5, 23]] as const) box(a, b, 2, 2, hair);
    } else {
      box(2.5, 21.5, 0.5, 1.5, hair);
      box(9, 21.5, 0.5, 1.5, hair);
    }
    if (cut < 0.8) box(4, 23.5, 2, 0.5, 'rgba(255, 255, 255, 0.25)');
  }

  if (hat < 0.2) {
    // Woolly hats with a bobble.
    box(2.5, 25, 7, 3, main);
    box(3.5, 25.5, 5, 0.5, main);
    box(2.5, 23, 7, 1.5, trim);
    for (const k of [3, 5, 7, 9]) box(k - 0.5, 23, 0.5, 1.5, dark);
    box(5, 27, 2, 2, trim);
  } else if (hat < 0.34) {
    // Caps, some of them worn backwards.
    box(3, 25, 6, 2.5, main);
    box(3.5, 25.5, 5, 0.5, main);
    if (behind !== extra < 0.3) box(4, 23, 4, 0.5, '#181820');
    else {
      box(2, 23, 8, 0.5, trim);
      box(5, 24.5, 2, 1, trim);
    }
  } else if (hat < 0.37) {
    // A cardboard crown, or horns.
    for (const k of [3, 5, 7.5]) box(k, 26.5, 1.5, 1.5, '#f8c828');
    box(3, 25, 6, 1.5, '#f8c828');
  }
  if (holds < 0.2) {
    // A team scarf.
    box(3, 16.5, 6, 2, main);
    box(4.5, 14.5, 2, 6.5, main);
    for (const k of [16.5, 13, 10.5]) box(4.5, k, 2, 0.5, trim);
    box(7, 16.5, 1, 2, trim);
    box(4.5, 8, 2, 0.5, trim);
  }

  if (standing) {
    // Sleeves up, hands in the air.
    for (const a of [-0.5, 10]) {
      box(a, 22, 2.5, 7, shirt);
      box(a, 23, 2.5, 1, sweater ? trim : dark);
      box(a, 26, 2, 3, skin);
      box(a, 26.5, 0.5, 0.5, skin);
      box(a + 1, 27, 0.5, 1, skin);
    }
    if (holds > 0.9) {
      // A giant foam hand.
      box(-1.5, 27, 4.5, 5, trim);
      box(-0.5, 30, 1.5, 3, trim);
      box(-1, 26, 3, 0.5, main);
    } else if (holds < 0.12) {
      // A scarf held high.
      box(-0.5, 28, 13, 3, main);
      for (const k of [1, 5, 9]) box(k, 28, 1.5, 3, trim);
    } else if (holds > 0.8) {
      // A home-made sign.
      box(-0.5, 30, 13, 6, '#f4f0e4');
      box(-0.5, 24.5, 13, 0.5, '#b0a890');
      if (!behind) {
        box(1, 28.5, 10, 1, main);
        box(1.5, 26.5, 7, 1, trim === '#ffffff' ? '#404048' : trim);
      }
    }
  } else if (!behind) {
    if (holds > 0.86) {
      // Popcorn in a striped box.
      box(4, 7.5, 4, 5, '#f0f0f0');
      box(5, 7.5, 1, 5, '#d02838');
      box(7, 7.5, 1, 5, '#d02838');
      for (const k of [3.5, 5, 6.5]) box(k, 8.5, 1.5, 1, '#f8e8a0');
    } else if (holds > 0.72) {
      // A drink with a straw.
      box(2, 9, 2.5, 4, '#f0f0f0');
      box(2, 8, 2.5, 1.5, main);
      box(3, 11, 0.5, 2, '#d02838');
    } else if (holds > 0.66) {
      // Taking a picture.
      box(4, 13, 4.5, 3, '#181820');
      box(5.5, 12.5, 1.5, 1.5, '#7090b8');
      box(3, 12.5, 1, 2, skin);
      box(8.5, 12.5, 1, 2, skin);
    }
  }
}

/** Dots of the picture to each rink unit, for faces and lettering up close. */
const SIGN_WIDE = 53;
const SIGNS: readonly (readonly [string, string, string, string])[] = [
  ['HI MOM', 'IM ON TV', '#f8f4e8', '#c83040'], ['SHOOT', 'IT', '#f8e058', '#282c38'], ['MY FIRST', 'GAME', '#f8f8f8', '#2858b0'],
  ['HONK', 'IF OFFSIDE', '#ffb0c0', '#582848'], ['FREE', 'PUCKS', '#a8e8b8', '#1c4830'], ['ROW 9', 'SAYS HI', '#f8f8f8', '#282c38'],
];
const CROWD_FINE = 2;
/** Painting everybody takes a while, so this stops for breath several times and can be spread over a few frames. */
export function* paintCrowd(kits: readonly [Kit, Kit]): Generator<void, HTMLCanvasElement> {
  const [canvas, g] = makeCanvas(CROWD_WIDE * CROWD_FINE, CROWD_TALL * CROWD_FINE);
  g.imageSmoothingEnabled = false;
  g.scale(CROWD_FINE, CROWD_FINE);
  for (const block of [0, 1, 2, 3]) {
    const rnd = scatter(99);
    for (let row = 0; row < FAN_ROWS; row++) {
      for (let i = 0; i < FANS; i++) paintFan(g, i * FAN_WIDE, (block * FAN_ROWS + row + 1) * FAN_TALL, rnd, kits, block % 2 === 1, block > 1);
      yield;
    }
  }
  // Cardboard signs, in marker pen.
  SIGNS.forEach(([a, b, ground, ink], i) => {
    const x = FLAG_WIDE * 4 + 2 + i * SIGN_WIDE;
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.fillRect(x + 1, CROWD_TALL - 26, SIGN_WIDE - 4, 24);
    g.fillStyle = ground;
    g.fillRect(x, CROWD_TALL - 27, SIGN_WIDE - 4, 24);
    drawText(g, a, x + SIGN_WIDE / 2 - 2, CROWD_TALL - 24, ink, { align: 0.5 });
    drawText(g, b, x + SIGN_WIDE / 2 - 2, CROWD_TALL - 14, ink, { align: 0.5 });
  });
  // Bed-sheet banners.
  const top = CROWD_TALL - FLAG_TALL;
  [kits[0].name, `GO ${kits[0].short}!`, kits[1].name, `${kits[1].short}!`].forEach((text, i) => {
    const kit = kits[i < 2 ? 0 : 1]!;
    const x = i * FLAG_WIDE;
    const [cloth, edge] = i % 2 ? ['#f0f0f4', plate(kit)] : [plate(kit), kit.trim];
    g.fillStyle = edge;
    g.fillRect(x, top + 3, FLAG_WIDE - 2, 24);
    g.fillStyle = cloth;
    g.fillRect(x + 2, top + 5, FLAG_WIDE - 6, 20);
    drawText(g, text, x + FLAG_WIDE / 2 - 1, top + 8, i % 2 ? plate(kit) : '#ffffff', { size: 2, align: 0.5, shadow: i % 2 ? '' : '#101018' });
    if (i % 2) for (const at of [16, FLAG_WIDE - 18]) if (text.length < 5) {
      const mark = logo(kit, 38, '#ffffff');
      g.drawImage(mark, x + at - 10, top + 5, 20, 20);
    }
    // Folds in the cloth.
    g.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (const fold of [14, 45, 78, 110]) g.fillRect(x + fold, top + 3, 2, 24);
  });
  return canvas;
}

// -------------------------------------------------------------------- shapes

/** Somebody different in every seat, and the same ones each time. */
const rowSeat = (n: number): number => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

/** A row of fans along a line, facing whoever is in front of it, or seen from `behind`. `along` is how far round each end is. */
export function seatFans(m: Mesh, a: V, b: V, tall: V, along: readonly [number, number], row: number, light: Color, behind = false): void {
  const v = ((row % FAN_ROWS) * FAN_TALL) / CROWD_TALL + (behind ? CHEER_SHIFT * 2 : 0);
  const slide = (row * 0.37) % 1;
  if (Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) * 1.7) {
    // Along the sides each one turns to face the camera.
    const n = Math.max(1, Math.round(Math.abs(b[1] - a[1]) / 13));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const u = (Math.floor(rowSeat(row * 131 + along[0] + i * 7) * FANS)) / FANS;
      const corner = (k: number) => m.data.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2], u + (k % 2) / FANS, k > 1 ? v : v + FAN_TALL / CROWD_TALL, light[0], light[1], light[2], -1 - k);
      for (const k of [0, 1, 3, 0, 3, 2]) corner(k);
    }
    return;
  }
  m.quad(a, b, [b[0] + tall[0], b[1] + tall[1], b[2] + tall[2]], [a[0] + tall[0], a[1] + tall[1], a[2] + tall[2]], [along[0] / CROWD_WIDE + slide, v, along[1] / CROWD_WIDE + slide, v + FAN_TALL / CROWD_TALL], light);
}

export type V = readonly [number, number, number];
export type Color = readonly [number, number, number, number];

/** Numbers per corner: position, place in the picture, colour. */
export const CORNER = 9;

/** Flat four-sided pieces, collected into one list. */
export class Mesh {
  readonly data: number[] = [];

  quad(a: V, b: V, c: V, d: V, uv: readonly [number, number, number, number], color: Color, far: Color = color): void {
    const [u0, v0, u1, v1] = uv;
    // Textured pieces are wrapped by where they are, so the pattern joins up.
    const wrap = color[3] >= STUFF;
    const [p, q] = [b.map((v, i) => v - a[i]!), d.map((v, i) => v - a[i]!)] as unknown as [V, V];
    const face = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]].map(Math.abs) as unknown as V;
    const [s, t] = face[2] >= Math.max(face[0], face[1]) ? [0, 1] : face[0] > face[1] ? [1, 2] : [0, 2];
    const put = (at: V, u: number, v: number, k: Color) =>
      wrap ? this.data.push(...at, at[s!]! / STUFF_SIZE, -at[t!]! / STUFF_SIZE, ...k) : this.data.push(...at, u, v, ...k);
    put(a, u0, v1, color);
    put(b, u1, v1, color);
    put(c, u1, v0, far);
    put(a, u0, v1, color);
    put(c, u1, v0, far);
    put(d, u0, v0, far);
  }

  /** A box with a lighter top, for posts, benches and rails. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string, stuff = 1): void {
    const c = tint(hex, 1, stuff);
    const side = tint(hex, 0.75, stuff);
    const front = tint(hex, 0.88, stuff);
    const none = [0, 0, 0, 0] as const;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], none, c);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], none, front);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1], none, front);
    this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], none, side);
    this.quad([x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], none, side);
  }
}

/** Colour for a corner. `stuff` is 1 for plain, or one of `Stuff`. */
export const tint = (hex: string, light: number, stuff = 1): Color => {
  const [r, g, b] = rgb(hex) as [number, number, number];
  return [(r / 255) * light, (g / 255) * light, (b / 255) * light, stuff];
};

/** One step along the rounded edge of the rink: where, how far round, and facing. */
export interface Step { x: number; y: number; along: number; nx: number; ny: number }

/**
 * Walks round the rink clockwise from the bottom left, `inset` units in from
 * the outside of the boards. Negative goes outwards.
 */
export function edge(inset: number, gap = 24): Step[] {
  const r = RINK.cornerRadius + RINK.boards - inset;
  const [x0, y0, x1, y1] = [inset, inset, RINK.width - inset, RINK.height - inset];
  const out: Step[] = [];
  let along = 0;
  const add = (x: number, y: number, nx: number, ny: number) => {
    const last = out.at(-1);
    if (last) along += Math.hypot(x - last.x, y - last.y);
    out.push({ x, y, along, nx, ny });
  };
  const line = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / gap);
    for (let i = 0; i <= n; i++) add(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, nx, ny);
  };
  const turn = (cx: number, cy: number, from: number) => {
    for (let i = 1; i < 10; i++) {
      const a = from + (i / 10) * (Math.PI / 2);
      add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
  };
  line(x0, y1 - r, x0, y0 + r, -1, 0);
  turn(x0 + r, y0 + r, Math.PI);
  line(x0 + r, y0, x1 - r, y0, 0, -1);
  turn(x1 - r, y0 + r, -Math.PI / 2);
  line(x1, y0 + r, x1, y1 - r, 1, 0);
  turn(x1 - r, y1 - r, 0);
  line(x1 - r, y1, x0 + r, y1, 0, 1);
  turn(x0 + r, y1 - r, Math.PI / 2);
  out.push({ ...out[0]!, along: along + Math.hypot(out[0]!.x - out.at(-1)!.x, out[0]!.y - out.at(-1)!.y) });
  return out;
}

/** The end of the rink closest to the camera, which has to be seen through. */
export const isNear = (s: Step): boolean => s.ny > 0.12;

export interface ArenaMeshes {
  ice: Mesh;
  /** Plain coloured pieces: rails, posts, benches, steps. */
  solid: Mesh;
  boards: Mesh;
  fans: Mesh;
  /** Drawn as a checkered pattern, so it can be seen through. */
  screens: Mesh;
  /** Netting, drawn strand by strand. Told where each corner is on the sheet, in rink units. */
  nets: Mesh;
  /** Banners hung over the seats. */
  flags: Mesh;
  /** A ring of moving lights along the front of the upper deck. */
  ribbon: Mesh;
  /** Big screens, showing the score. */
  board: Mesh;
  /** Rafters, lights and pennants, only there for low cameras. */
  roof: Mesh;
  pennants: Mesh;
  /** The seats below the camera, left out when it comes down low. */
  nearSteps: Mesh;
  nearFans: Mesh;
}

export const blankMeshes = (): ArenaMeshes => ({
  ice: new Mesh(), solid: new Mesh(), boards: new Mesh(), fans: new Mesh(), screens: new Mesh(), nets: new Mesh(), flags: new Mesh(), ribbon: new Mesh(), board: new Mesh(), roof: new Mesh(), pennants: new Mesh(), nearSteps: new Mesh(), nearFans: new Mesh(),
});

/** The ice, thick boards with glass on them, and the lines between the panes. */
export function layRink(all: ArenaMeshes, classic = false): void {
  const none = [0, 0, 0, 0] as const;
  const white: Color = [1, 1, 1, 1];
  // The ice, cut to its rounded shape as a fan from the middle.
  const rim = edge(RINK.boards - 1, 60);
  const uv = (s: { x: number; y: number }) => [s.x / RINK.width, (s.y * RISE) / ICE_ROWS] as const;
  for (let i = 0; i + 1 < rim.length; i++) {
    for (const s of [{ x: CENTER_X, y: CENTER_Y }, rim[i]!, rim[i + 1]!]) all.ice.data.push(s.x, s.y, 0, ...uv(s), ...white);
  }

  // Thick boards all the way round. They lean out, and at the near end lie
  // almost flat, so they never hide the ice. The glass stands on their rail.
  const inner = edge(RINK.boards);
  const low = (s: Step) => { const n = Math.max(0, Math.min(1, s.ny * 1.4)); return n * n * (3 - 2 * n); };
  const railAt = (s: Step) => BOARD + (2 - BOARD) * low(s);
  const glassAt = (s: Step) => railAt(s) + 26 + 16 * low(s);
  const out = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const near = isNear(a) && isNear(b);
    const [ra, rb] = [railAt(a), railAt(b)];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN), rb], [...out(a, LEAN), ra], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1 / BOARD_PARTS], white);
    all.solid.quad([...out(a, LEAN), ra], [...out(b, LEAN), rb], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint(classic ? '#1c3468' : '#883040', 1));
    // The back of the boards, down to the floor.
    all.solid.quad([...out(a, LEAN + 3), -8], [...out(b, LEAN + 3), -8], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint('#50505c', 1, Stuff.Panel));
    // No glass in front of the benches and the penalty boxes, so that players can hop over.
    if (isOpen(a.x, (a.y + b.y) / 2)) return;
    const [ga, gb] = [glassAt(a), glassAt(b)];
    const [pa, pb] = [out(a, LEAN + 1), out(b, LEAN + 1)];
    all.screens.quad([...pa, ra], [...pb, rb], [...pb, gb], [...pa, ga], none, near ? tint('#e0e4f0', 1) : tint('#a8b4bc', 0.7));
    all.solid.quad([...pa, ga], [...pb, gb], [...pb, gb + 1.8], [...pa, ga + 1.8], none, tint(near ? '#a0a4b4' : '#686c78', 1));
    if (i % 2 === 0) all.solid.box(pa[0] - 0.9, pa[1] - 0.9, ra, pa[0] + 0.9, pa[1] + 0.9, ga, near ? '#40444c' : '#787c88');
  });
  layPanels(all.boards);
}

/** Everything that stands right beside the boards. */
export function buildBenches(all: ArenaMeshes): void {
  // Team benches on the left, penalty boxes on the right.
  const { solid } = all;
  for (const team of [0, 1]) {
    const y = team === 0 ? CENTER_Y + 8 : CENTER_Y - 126;
    solid.box(-41, y, 0, -14, y + 118, 2, '#686874', Stuff.Rubber);
    solid.box(-37, y + 2, 2, -27, y + 116, 7, '#b07040', Stuff.Wood);
    // A low wall behind, spare sticks leaning on it, and bottles on the ledge.
    solid.box(-43, y, 0, -41, y + 118, 13, '#7c8090', Stuff.Panel);
    for (let i = 0; i < 6; i++) solid.box(-41, y + 6 + i * 3, 13, -40, y + 7 + i * 3, 22, i % 2 ? '#d8a018' : '#202028');
    for (let i = 0; i < 9; i++) solid.box(-17, y + 12 + i * 11, 2, -15, y + 14 + i * 11, 6, i % 3 ? '#e8f0f0' : '#38a060');
    solid.box(-22, y + 100, 2, -16, y + 110, 7, '#3860b0');
    const box = team === 0 ? CENTER_Y + 14 : CENTER_Y - 72;
    const R = RINK.width;
    solid.box(R + 14, box, 0, R + 41, box + 58, 2, '#686874', Stuff.Rubber);
    solid.box(R + 30, box + 2, 2, R + 38, box + 56, 7, '#b07040', Stuff.Wood);
    solid.box(R + 41, box, 0, R + 43, box + 58, 13, '#7c8090', Stuff.Panel);
    for (const end of [box, box + 57]) solid.box(R + 14, end, 0, R + 41, end + 1, 13, '#a83848');
    solid.box(R + 18, box + 8, 2, R + 20, box + 10, 6, '#e8f0f0');
  }
  // The timekeeper's table sits between the penalty boxes.
  solid.box(RINK.width + 16, CENTER_Y - 12, 0, RINK.width + 26, CENTER_Y + 12, 9, '#c08850', Stuff.Wood);
  solid.box(RINK.width + 18, CENTER_Y - 8, 9, RINK.width + 22, CENTER_Y - 2, 13, '#202028');
  solid.box(RINK.width + 18, CENTER_Y + 3, 9, RINK.width + 23, CENTER_Y + 8, 10, '#f0f0f0');
  // Buckets of pucks, spare gloves, towels and a first-aid box by the benches.
  for (const y of [CENTER_Y + 4, CENTER_Y - 4]) solid.box(-24, y - 2.5, 0, -18, y + 2.5, 6, '#e8e8f0');
  for (const team of [0, 1]) {
    const y = team === 0 ? CENTER_Y + 8 : CENTER_Y - 126;
    solid.box(-26, y + 113, 2, -20, y + 118, 6, '#e8ecf4');
    solid.box(-24.5, y + 115, 6, -21.5, y + 116, 6.3, '#d83040');
    for (let i = 0; i < 5; i++) solid.box(-41.5, y + 40 + i * 14, 11, -39.8, y + 46 + i * 14, 13.6, i % 2 ? '#f0f0f4' : '#6890c8');
  }
  // Photographers and stewards sit against the glass at the far end.
  for (const [i, dx] of [-150, -116, -40, 30, 62].entries()) {
    const x = CENTER_X + dx;
    const vest = i % 2 ? '#e8c020' : '#383c4c';
    solid.box(x - 5, -40, 0, x + 5, -33, 11, vest);
    if (i % 2) solid.box(x - 5, -32.8, 4, x + 5, -32.6, 6, '#f0f4f8');
    solid.box(x - 2.8, -38, 11, x + 2.8, -33, 17, i === 2 ? '#8c5834' : '#e0a880');
    solid.box(x - 3.2, -39, 15.5, x + 3.2, -34, 18.5, i % 2 ? '#202028' : '#58301c');
    solid.box(x - 6, -33, 0, x + 6, -27, 5, '#282c38');
    if (i % 2 === 0) {
      solid.box(x - 2.5, -32, 11, x + 2.5, -28, 14.5, '#181820');
      solid.box(x - 1.4, -28, 11.6, x + 1.4, -24.5, 14, '#404450');
    }
  }
  // Television cameras in the corners.
  for (const [x, y] of [[4, 34], [RINK.width - 4, 34]] as const) {
    solid.box(x - 1, y - 1, 0, x + 1, y + 1, 18, '#30303a');
    solid.box(x - 4, y - 6, 18, x + 4, y + 5, 26, '#484854');
    solid.box(x - 2, y + 5, 20, x + 2, y + 9, 24, '#181820');
    solid.box(x - 4, y - 6, 26, x - 2, y - 4, 27.5, '#f83030');
  }

  buildLamps(all);
}

/** The nets, and the lamps behind them. */
function buildLamps(all: ArenaMeshes): void {
  for (const side of [0, 1] as const) {
    buildNet(all, side);
    // The goal lamp.
    const y = lampY(side);
    all.solid.box(CENTER_X - 1.5, y - 1, 0, CENTER_X + 1.5, y + 1, LAMP - 5, '#34343c');
    all.solid.box(CENTER_X - 7, y - 1.5, LAMP - 7, CENTER_X + 7, y + 1.5, LAMP - 5, '#50505c');
    all.solid.box(CENTER_X - 5, y - 3, LAMP - 5, CENTER_X + 5, y + 3, LAMP + 5, '#903038');
  }
}

export function buildArena(): ArenaMeshes {
  const all = blankMeshes();
  const none = [0, 0, 0, 0] as const;
  /** A ring of flat floor between two distances from the outside of the boards. */
  const floor = (from: number, to: number, z: number, hex: string, stuff = 1) => {
    const path = edge(from);
    const far = (s: Step) => [s.x + s.nx * (from - to), s.y + s.ny * (from - to), z] as const;
    path.slice(1).forEach((b, i) => {
      const a = path[i]!;
      all.solid.quad([a.x, a.y, z], [b.x, b.y, z], far(b), far(a), none, tint(hex, 1, stuff));
    });
  };

  layRink(all);

  // Outside: concrete, then the dark.
  floor(RINK.boards - 1, -36, -0.5, '#74747e', Stuff.Rubber);
  floor(-36, -40, -0.5, '#c0982c', Stuff.Concrete);
  floor(-40, -1500, -0.5, '#0a0a0e');

  // Stairs run up between blocks of seats, and a tunnel opens at the far end.
  const inTunnel = (x: number, y: number) => y < 0 && x > TUNNEL_X - TUNNEL_HALF && x < TUNNEL_X + TUNNEL_HALF;
  const stairsAt = (s: { x: number; y: number }, side: boolean) => {
    const from = side ? Math.abs(s.y - CENTER_Y) : Math.abs(s.x - CENTER_X);
    return Math.abs(from - (side ? (from > 240 ? 312 : 156) : 64)) < 8;
  };
  const mixed = (a: Step, b: Step, t: number): Step => {
    const m = (p: number, q: number) => p + (q - p) * t;
    return { x: m(a.x, b.x), y: m(a.y, b.y), along: m(a.along, b.along), nx: m(a.nx, b.nx), ny: m(a.ny, b.ny) };
  };
  const back = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;
  for (let k = -1; k < ROWS; k++) {
    const deep = rowDeep(k);
    const z = k < 0 ? -5 : rowHigh(k);
    // Fans lean back towards the high camera, or it would only see their hair.
    const lean = 19;
    const top = z + 21;
    // Brighter by the glass, fading into the dark at the top.
    const light = 0.95 * (1 - Math.max(0, k) / ROWS) ** 1.1 + 0.1 + (k >= UPPER && k < UPPER + 3 ? 0.12 : 0);
    const slide = ((k + 1) * 0.37) % 1;
    const v0 = (((k + 4) % FAN_ROWS) * FAN_TALL) / CROWD_TALL;
    const v1 = v0 + FAN_TALL / CROWD_TALL;
    // Straight ends are cut finely, to leave gaps for stairs and the tunnel.
    const rough = edge(-deep, 40);
    const path: Step[] = [];
    rough.forEach((b, i) => {
      const a = rough[i - 1];
      if (a && Math.abs(a.ny) > 0.99 && Math.abs(b.ny) > 0.99) for (let n = 1; n < 10; n++) path.push(mixed(a, b, n / 10));
      path.push(b);
    });
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const mid = mixed(a, b, 0.5);
      const near = isNear(a) || isNear(b);
      if ((k < 0 && !near) || (k < TUNNEL_ROWS && inTunnel(mid.x, mid.y))) continue;
      const steps = near ? all.nearSteps : all.solid;
      const fans = near ? all.nearFans : all.fans;
      const turned = near ? CHEER_SHIFT * 2 : 0;
      const shade: Color = near ? [light * 0.7, light * 0.7, light * 0.75, 1] : [light, light, light, 1];
      steps.quad([a.x, a.y, z - ROW_RISE], [b.x, b.y, z - ROW_RISE], [b.x, b.y, z], [a.x, a.y, z], none, tint(k === 0 ? '#5c6078' : '#3c3c48', light, k === 0 ? Stuff.Panel : Stuff.Riser));
      steps.quad([a.x, a.y, z], [b.x, b.y, z], [...back(b, ROW_DEEP + 1), z], [...back(a, ROW_DEEP + 1), z], none, tint('#34343c', light, Stuff.Concrete));
      if (Math.abs(a.nx) > 0.6 && Math.abs(b.nx) > 0.6) {
        // Along the sides a flat row would be seen edge-on, so each fan gets
        // their own picture, turned to the camera.
        const n = Math.max(1, Math.round((b.along - a.along) / 14));
        for (let j = 0; j < n; j++) {
          const [px, py] = [a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n];
          if (Math.abs(a.nx) > 0.99 && stairsAt({ x: px, y: py }, true)) continue;
          const mx = px + a.nx * 7;
          const u0 = ((i * 5 + j * 11 + k * 7 + 14) % FANS) / FANS;
          // The middle of their feet, with the corner told by the last number.
          const corner = (n: number) => fans.data.push(mx, py, z, u0 + (n % 2) / FANS, n > 1 ? v0 + turned : v1 + turned, shade[0], shade[1], shade[2], -1 - n);
          for (const n of [0, 1, 3, 0, 3, 2]) corner(n);
        }
        continue;
      }
      if (Math.abs(mid.ny) > 0.99 && stairsAt(mid, false)) continue;
      const [fa, fb] = [back(a, 5), back(b, 5)];
      const u = (s: Step) => s.along / CROWD_WIDE + slide;
      fans.quad([...fa, z], [...fb, z], [fb[0], fb[1] - lean, top], [fa[0], fa[1] - lean, top], [u(a), v0 + turned, u(b), v1 + turned], shade);
    }
    if (k < 0) continue;
    // Two treads to each row of seats, edged in yellow, with a handrail.
    const flight = (x: number, y: number, nx: number, ny: number) => {
      const mesh = ny > 0 ? all.nearSteps : all.solid;
      const [ax, ay] = [Math.abs(ny) * 7, Math.abs(nx) * 7];
      for (const [n, h] of [[0, 0.3], [1, 0.3 + ROW_RISE / 2]] as const) {
        const at = (d: number, side: number, up: number): V => [x + nx * d + ax * side, y + ny * d + ay * side, z + h + up];
        const [d0, d1] = [n * (ROW_DEEP / 2), (n + 1) * (ROW_DEEP / 2)];
        mesh.quad(at(d0, -1, 0), at(d0, 1, 0), at(d1, 1, 0), at(d1, -1, 0), none, tint('#8c8c98', light, Stuff.Stairs));
        mesh.quad(at(d0, -1, 0.2), at(d0, 1, 0.2), at(d0 + 1.6, 1, 0.2), at(d0 + 1.6, -1, 0.2), none, tint('#e8b028', light));
        mesh.quad(at(d0, -1, -ROW_RISE / 2), at(d0, 1, -ROW_RISE / 2), at(d0, 1, 0), at(d0, -1, 0), none, tint('#4c4c58', light));
      }
      if (k % 2 === 0) mesh.box(x - 0.8, y - 0.8, z, x + 0.8, y + 0.8, z + 14, '#a0a4b0');
    };
    for (const from of [-312, -156, 156, 312]) {
      flight(-deep, CENTER_Y + from, -1, 0);
      flight(RINK.width + deep, CENTER_Y + from, 1, 0);
    }
    for (const from of [-64, 64]) {
      flight(CENTER_X + from, -deep, 0, -1);
      flight(CENTER_X + from, RINK.height + deep, 0, 1);
    }
  }

  // Banners held up in the far end.
  [[0, 1, 1], [-128, 3, 0], [0, 7, 2], [112, 9, 3]].forEach(([dx, k, n]) => {
    const [y, z] = [-rowDeep(k!) - 2, rowHigh(k!)];
    const x = CENTER_X + dx!;
    const v = (CROWD_TALL - FLAG_TALL) / CROWD_TALL;
    const light = 1 - k! * 0.035;
    // In strips, so that they can ripple.
    for (let i = 0; i < 9; i++) {
      const [a, b] = [x - 63 + i * 14, x - 49 + i * 14];
      all.flags.quad([a, y + 6, z], [b, y + 6, z], [b, y - 14, z + 22], [a, y - 14, z + 22],
        [(n! * FLAG_WIDE + i * 14) / CROWD_WIDE, v, (n! * FLAG_WIDE + (i + 1) * 14) / CROWD_WIDE, 1], [light, light, light, 1]);
    }
  });
  // Cardboard signs, here and there.
  for (const [i, [dx, k]] of ([[-190, 2], [52, 3], [176, 4], [-84, 5], [-226, 6], [214, 1], [70, 11], [-40, 10], [160, 12]] as const).entries()) {
    const [x, y, z] = [CENTER_X + dx, -rowDeep(k) - 3, rowHigh(k) + 7];
    const u = (FLAG_WIDE * 4 + 2 + (i % SIGNS.length) * SIGN_WIDE) / CROWD_WIDE;
    const light = 1.05 - k * 0.03;
    const tip = (i % 3) - 1;
    all.flags.quad([x - 21, y + 4, z - tip], [x + 21, y + 4, z + tip], [x + 21, y - 8, z + 19 + tip], [x - 21, y - 8, z + 19 - tip], [u, (CROWD_TALL - 27) / CROWD_TALL, u + (SIGN_WIDE - 4) / CROWD_WIDE, (CROWD_TALL - 3) / CROWD_TALL], [light, light, light, 1]);
  }
  buildDeck(all);
  buildTunnel(all);

  buildBenches(all);
  return all;
}

/** Size of the picture with the moving lights, in lamps. */
export const RIBBON_WIDE = 1024;
const RIBBON_TALL = 13;

/** Words for the ring of lights: one row for play, and one for a goal. */
export function paintRibbon(kits: readonly [Kit, Kit], season = ''): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(RIBBON_WIDE, 32);
  const [home, away] = kits;
  const row = (y: number, words: readonly (readonly [string, string])[], ground: string) => {
    g.fillStyle = ground;
    g.fillRect(0, y, RIBBON_WIDE, 16);
    const spare = RIBBON_WIDE - words.reduce((sum, [text]) => sum + textWidth(text), 0);
    let x = Math.floor(spare / words.length / 2);
    for (const [text, color] of words) {
      drawText(g, text, x, y + 5, color);
      const next = x + textWidth(text) + spare / words.length;
      // A small badge between each.
      const mark = logo(words.indexOf(words.find((w) => w[0] === text)!) % 2 ? away : home, 13, '');
      g.drawImage(mark, Math.round((x + textWidth(text) + next) / 2 - mark.width / 2), y);
      x = Math.round(next);
    }
  };
  const glow = (kit: Kit) => (kit.tone === 'black' ? kit.trim : kit.tone === 'red' ? '#ff5060' : '#70a0ff');
  row(0, [[`${home.city} ${home.name}`, glow(home)], ['MAKE SOME NOISE!', '#ffffff'], [home.rink, '#f8c848'], [`VISITORS: ${away.city} ${away.name}`, glow(away)], [season ? 'THE CUP FINAL' : 'HOT PIES AT GATE 6', season ? '#f8c848' : '#60e0a0'], [season ? `${season} CHAMPIONS CUP` : 'PLAY FAIR, SKATE HARD', '#ffffff']], '#0c0e18');
  row(16, Array.from({ length: 12 }, (_, i) => ['GOAL!', i % 2 ? '#ffffff' : '#f8c848'] as const), '#301018');
  return canvas;
}

const PENNANT = 64;
/** Long cloths for the rafters: past glories, all made up, and the league's shield. */
export function paintPennants(home: Kit): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(PENNANT * 4, 96);
  const names = [['LEAGUE', 'CHAMPIONS'], ['CITY CUP', 'WINNERS'], ['NORTH', 'CHAMPIONS'], ['ARCADE', 'LEAGUE']] as const;
  names.forEach(([a, b], i) => {
    const x = i * PENNANT;
    const [cloth, edge] = i % 2 ? ['#f0f0f4', plate(home)] : [plate(home), home.trim === plate(home) ? '#ffffff' : home.trim];
    for (let y = 0; y < 96; y++) {
      const cut = y > 82 ? (y - 82) * 2 : 0;
      g.fillStyle = edge;
      g.fillRect(x + 3 + cut, y, PENNANT - 6 - cut * 2, 1);
      g.fillStyle = cloth;
      if (y > 2 && y < 91) g.fillRect(x + 6 + cut, y, PENNANT - 12 - cut * 2, 1);
    }
    const ink = i % 2 ? plate(home) : '#ffffff';
    drawText(g, a, x + PENNANT / 2, 8, ink, { align: 0.5 });
    const mark = logo(i === 3 ? null : home, 36, '#ffffff');
    g.drawImage(mark, x + PENNANT / 2 - mark.width / 2, 20);
    drawText(g, b, x + PENNANT / 2, 63, ink, { align: 0.5 });
    drawText(g, ['1958', '1971', '1984', '1996'][i]!, x + PENNANT / 2, 74, ink, { align: 0.5 });
    g.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (const fold of [14, 30, 47]) g.fillRect(x + fold, 0, 3, 90 - Math.abs(fold - 30) / 2);
  });
  return canvas;
}

/** The front of the upper deck, the wall and boxes above it, and the rafters. */
function buildDeck(all: ArenaMeshes): void {
  const none = [0, 0, 0, 0] as const;
  const white: Color = [1, 1, 1, 1];
  const front = rowDeep(UPPER) - 2;
  const high = rowHigh(UPPER);
  const ring = (deep: number, each: (a: Step, b: Step) => void) => {
    const path = edge(-deep, 40);
    for (let i = 0; i + 1 < path.length; i++) if (!isNear(path[i]!) && !isNear(path[i + 1]!)) each(path[i]!, path[i + 1]!);
  };
  ring(front, (a, b) => {
    const face = (z0: number, z1: number, color: Color) => all.solid.quad([a.x, a.y, z0], [b.x, b.y, z0], [b.x, b.y, z1], [a.x, a.y, z1], none, color);
    face(high - 26, high - 17, tint('#20222c', 1, Stuff.Panel));
    face(high - 4, high + 3, tint('#585c6c', 1, Stuff.Panel));
    face(high + 3, high + 4.4, tint('#c0c4d0', 1));
    all.ribbon.quad([a.x, a.y, high - 17], [b.x, b.y, high - 17], [b.x, b.y, high - 4], [a.x, a.y, high - 4],
      [a.along / RIBBON_WIDE, 0, b.along / RIBBON_WIDE, RIBBON_TALL / 32], white);
  });
  // Glass-fronted boxes behind the last row, warm light inside, and a dark wall.
  const top = rowHigh(ROWS - 1) + 10;
  ring(rowDeep(ROWS - 1) + ROW_DEEP + 4, (a, b) => {
    const face = (z0: number, z1: number, color: Color, far = color) => all.roof.quad([a.x, a.y, z0], [b.x, b.y, z0], [b.x, b.y, z1], [a.x, a.y, z1], none, color, far);
    face(top - 40, top + 22, tint('#282a34', 1, Stuff.Panel));
    face(top + 22, top + 44, tint('#806038', 1), tint('#d8a858', 1));
    face(top + 44, top + 52, tint('#3c4050', 1, Stuff.Panel));
    face(top + 52, top + 170, tint('#1c1e28', 1, Stuff.Panel), tint('#08080c', 1, Stuff.Panel));
  });
  ring(rowDeep(ROWS - 1) + ROW_DEEP + 3, (a, b) => {
    // Window posts, and people looking out.
    all.roof.box(a.x - 1, a.y - 1, top + 22, a.x + 1, a.y + 1, top + 44, '#30343f');
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    all.roof.box(x - 4, y - 0.5, top + 22, x + 4, y + 0.5, top + 32, '#30242c');
    all.roof.box(x - 2.4, y - 0.5, top + 32, x + 2.4, y + 0.5, top + 38, '#583828');
  });
  // Steel trusses with rows of lights, over the far half.
  const roof = top + 120;
  for (const y of [-60, 120, 300, 480]) {
    for (const z of [roof, roof + 26]) all.roof.box(-260, y - 2, z, RINK.width + 260, y + 2, z + 3, '#484c5c');
    for (let x = -250; x < RINK.width + 240; x += 26) {
      all.roof.quad([x, y, roof], [x + 2.5, y, roof], [x + 15.5, y, roof + 27], [x + 13, y, roof + 27], none, tint('#3c404e', 1));
      all.roof.quad([x + 24, y, roof], [x + 26.5, y, roof], [x + 15.5, y, roof + 27], [x + 13, y, roof + 27], none, tint('#3c404e', 1));
    }
    for (let x = 8; x < RINK.width; x += 86) {
      all.roof.box(x - 13, y - 3, roof - 9, x + 13, y + 3, roof - 1, '#30343f');
      all.roof.quad([x - 11, y + 3.2, roof - 8], [x + 11, y + 3.2, roof - 8], [x + 11, y + 3.2, roof - 2], [x - 11, y + 3.2, roof - 2], none, [1.2, 1.2, 1.1, 1]);
    }
  }
  // The big screen over centre ice, and one in each far corner for the seats behind the net.
  const panel = (a: V, b: V, z0: number, z1: number) => {
    all.board.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], SCREEN.score, white);
  };
  const [bx, by, bz] = [CENTER_X, CENTER_Y - 30, 330];
  all.roof.box(bx - 66, by - 50, bz - 8, bx + 66, by + 50, bz + 76, '#1c1e28', Stuff.Panel);
  all.roof.box(bx - 72, by - 56, bz + 76, bx + 72, by + 56, bz + 84, '#585c6c', Stuff.Panel);
  all.roof.box(bx - 50, by - 38, bz - 26, bx + 50, by + 38, bz - 8, '#30343f', Stuff.Panel);
  panel([bx - 64, by + 50.6, 0], [bx + 64, by + 50.6, 0], bz, bz + 70);
  panel([bx + 64, by - 50.6, 0], [bx - 64, by - 50.6, 0], bz, bz + 70);
  panel([bx - 66.6, by - 48, 0], [bx - 66.6, by + 48, 0], bz, bz + 70);
  panel([bx + 66.6, by + 48, 0], [bx + 66.6, by - 48, 0], bz, bz + 70);
  for (const dx of [-48, 48]) for (const dy of [-34, 34]) pipe(all.roof, [[bx + dx, by + dy, bz + 84], [bx + dx, by + dy, roof]], 1, '#6c7080', 4);
  for (const s of [-1, 1]) {
    const [ax, ay, cx, cy] = [CENTER_X + s * 178, -232, CENTER_X + s * 282, -196];
    const [l, r] = (s < 0 ? [[cx, cy], [ax, ay]] : [[ax, ay], [cx, cy]]) as [[number, number], [number, number]];
    const [z0, z1] = [high + 34, high + 92];
    all.roof.quad([l[0] - 3, l[1] - 1, z0 - 4], [r[0] + 3, r[1] - 1, z0 - 4], [r[0] + 3, r[1] - 1, z1 + 4], [l[0] - 3, l[1] - 1, z1 + 4], none, tint('#282a34', 1, Stuff.Panel));
    panel([l[0], l[1], 0], [r[0], r[1], 0], z0, z1);
    for (const q of [l, r]) pipe(all.roof, [[q[0], q[1], z1], [q[0], q[1], roof]], 0.8, '#6c7080', 4);
  }
  // Ways out, with a lit sign over each.
  for (const [x, y, nx] of [[-1, CENTER_Y - 156, -1], [-1, CENTER_Y - 312, -1], [1, CENTER_Y - 156, 1], [1, CENTER_Y - 312, 1], [CENTER_X - 64, 0, 0], [CENTER_X + 64, 0, 0]] as const) {
    const d = rowDeep(UPPER + 3);
    const z = rowHigh(UPPER + 3);
    const [px, py] = nx ? [nx < 0 ? -d : RINK.width + d, y] : [x, -d];
    const [wx, wy] = nx ? [18, 13] : [13, 18];
    all.solid.box(px - wx, py - wy, z - 12, px + wx, py + wy, z + 24, '#4c5060', Stuff.Concrete);
    const f = nx ? [px - nx * 18.4, py] as const : [px, py + 18.4] as const;
    const slab = (half: number, z0: number, z1: number, color: Color, out: number) => {
      const [ox, oy] = nx ? [-nx * out, 0] : [0, out];
      const [ux, uy] = nx ? [0, half] : [half, 0];
      all.solid.quad([f[0] + ox - ux, f[1] + oy - uy, z0], [f[0] + ox + ux, f[1] + oy + uy, z0], [f[0] + ox + ux, f[1] + oy + uy, z1], [f[0] + ox - ux, f[1] + oy - uy, z1], none, color);
    };
    slab(9, z - 8, z + 14, tint('#e8b468', 0.7), 0);
    slab(9, z - 8, z + 2, tint('#c08848', 0.6), 0.3);
    slab(6, z + 16, z + 21, [0.35, 1.05, 0.55, 1], 0.4);
  }
  // Catwalks between the trusses, speakers hung in long curves, and hoods with a light in each.
  for (const x of [-70, RINK.width + 70]) {
    all.roof.box(x - 6, -140, roof + 4, x + 6, CENTER_Y + 60, roof + 6, '#30343f', Stuff.Panel);
    for (const dx of [-6, 6]) pipe(all.roof, [[x + dx, -140, roof + 16], [x + dx, CENTER_Y + 60, roof + 16]], 0.7, '#787c8c', 4);
  }
  for (const [x, y] of [[CENTER_X - 130, 170], [CENTER_X + 130, 170], [CENTER_X - 150, -40], [CENTER_X + 150, -40]] as const) {
    for (let i = 0; i < 6; i++) all.roof.box(x - 8, y - 5 + i * i * 0.5, roof - 22 - i * 9, x + 8, y + 5 + i * i * 0.5, roof - 14 - i * 9, i % 2 ? '#181a24' : '#282c38');
  }
  // Pennants, hung in front of the far seats.
  for (let i = 0; i < 6; i++) {
    const x = CENTER_X + (i - 2.5) * 92;
    const u = (i % 4) / 4;
    for (let k = 0; k < 4; k++) {
      const [a, b] = [x - 24 + k * 12, x - 12 + k * 12];
      all.pennants.quad([a, -230, top - 34], [b, -230, top - 34], [b, -230, top + 38], [a, -230, top + 38], [u + k / 16, 0, u + (k + 1) / 16, 1], white);
    }
  }
  // And a row down each side.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const [x, y, u] = [CENTER_X + s * 330, -90 + i * 84, ((i + 1) % 4) / 4];
    const [y0, y1] = s < 0 ? [y - 24, y + 24] : [y + 24, y - 24];
    all.pennants.quad([x, y0, top - 20], [x, y1, top - 20], [x, y1, top + 52], [x, y0, top + 52], [u, 0, u + 0.25, 1], white);
  }
}

/** Where the ice resurfacer waits, behind the far boards. */
const TUNNEL_X = CENTER_X + 122;
const TUNNEL_HALF = 27;
const TUNNEL_ROWS = 5;

/** A dark way in under the seats, with the ice resurfacer parked in it. */
function buildTunnel(all: ArenaMeshes): void {
  const { solid } = all;
  const [l, r] = [TUNNEL_X - TUNNEL_HALF, TUNNEL_X + TUNNEL_HALF];
  const [front, end] = [-STANDS, -STANDS - TUNNEL_ROWS * ROW_DEEP];
  const none = [0, 0, 0, 0] as const;
  solid.quad([l, front, 0], [r, front, 0], [r, end, 0], [l, end, 0], none, tint('#70707c', 1, Stuff.Rubber), tint('#18181e', 1, Stuff.Rubber));
  const high = 7 + TUNNEL_ROWS * ROW_RISE;
  for (const x of [l, r]) solid.quad([x, front, 0], [x, end, 0], [x, end, high], [x, front, 7], none, tint('#686c80', 1, Stuff.Panel), tint('#30303c', 1, Stuff.Panel));
  // Rails along the top of the walls.
  for (const x of [l, r]) solid.quad([x - 1.5, front, 9], [x + 1.5, front, 9], [x + 1.5, end, high + 2], [x - 1.5, end, high + 2], none, tint('#e8b028', 1));
  solid.quad([l, end, 0], [r, end, 0], [r, end, high], [l, end, high], none, tint('#08080c', 1));
  // The machine: white body, blue tank, a driver's seat and a wheel at each corner.
  const [x, y] = [TUNNEL_X, front - 34];
  for (const [dx, dy] of [[-15, -14], [15, -14], [-15, 14], [15, 14]] as const) solid.box(x + dx - 2.5, y + dy - 6, 0, x + dx + 2.5, y + dy + 6, 10, '#202028');
  solid.box(x - 14, y - 24, 4, x + 14, y + 26, 16, '#e8ecf4', Stuff.Panel);
  solid.box(x - 12, y - 4, 16, x + 12, y + 24, 26, '#3868d0');
  solid.box(x - 12, y + 10, 26, x + 12, y + 14, 26.6, '#f0f0f8');
  solid.box(x - 6, y - 18, 16, x + 6, y - 8, 22, '#303038');
  solid.box(x - 14.5, y + 26, 5, x + 14.5, y + 28, 8, '#d83040');
  for (const dx of [-10, 10]) solid.box(x + dx - 2, y + 26, 10, x + dx + 2, y + 27.5, 14, '#ffe890');
}

/** A seat in the stands to set off a camera flash from. */
export function anySeat(): [x: number, y: number, z: number] {
  const k = Math.floor(Math.random() * 14);
  const deep = rowDeep(k) + 8;
  const z = 28 + rowHigh(k) - 7;
  const y = Math.random() * RINK.height;
  const end = Math.random();
  if (end < 0.4) return [Math.random() * RINK.width, -deep, z];
  return [end < 0.7 ? -deep : RINK.width + deep, y, z];
}

export const LAMP = 40;
export const lampY = (side: Side): number => (side === 0 ? RINK.height + 15 : -15);
