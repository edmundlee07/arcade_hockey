import { NET, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { rgb } from './figure';
import { CROWD } from './palette';
import { logo } from './logo';
import { drawText, makeCanvas, textWidth } from './text';

/** Heights above the ice. */
const BOARD = 24;
export const NET_HEIGHT = 25;
/** How far the boards lean out, so all of them show their faces from above. */
const LEAN = 20;
/** The stands start this far outside the rink, leaving room for the benches. */
const STANDS = 44;
const ROW_DEEP = 15;
const ROW_RISE = 11;
const ROWS = 20;

/** How high the seats are this far past the end of the rink. */
export const seatsAt = (past: number): number => (past < STANDS ? 0 : 35 + (Math.min(past, STANDS + ROWS * ROW_DEEP) - STANDS) * (ROW_RISE / ROW_DEEP));

/** Same picture every time. */
function scatter(seed: number) {
  let n = seed;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
}

// ------------------------------------------------------------------ pictures

/** Two shades, checkered together. This is how 16-bit games mixed colours. */
type Pair = readonly [string, string];
const RED: Pair = ['#d07088', '#d86078'];
const PINK: Pair = ['#d87890', '#e8c0d4'];
const BLUE: Pair = ['#90a0f8', '#8088e8'];
const DOTTED: Pair = ['#8898f0', '#c8d8f8'];

/** The ice is seen at a slant, so its picture needs fewer rows than columns. */
const RISE = 0.866;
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
  const both = (p: Pair) => p.map(pack) as unknown as readonly [number, number];
  const [red, blue] = [both(RED), both(BLUE)];
  const [pink, dotted] = [both(PINK), both(DOTTED)];
  const crease = both(['#90a0f0', '#90a0f0']);
  const white = both(['#e8f4fc', '#d0ecfc']);
  /** Colours every dot in a box where `test` holds. Distances are rink units. */
  const fill = (x0: number, y0: number, x1: number, y1: number, color: readonly [number, number], test: (x: number, y: number) => boolean) => {
    for (let j = Math.floor(y0 * RISE); j <= y1 * RISE; j++) {
      for (let x = Math.floor(x0); x <= x1; x++) if (test(x + 0.5, (j + 0.5) / RISE)) paint(x, j, color);
    }
  };
  const row = (y: number, half: number, color: readonly [number, number]) => fill(0, y - half, W, y + half, color, (_, v) => Math.abs(v - y) < half);
  const ring = (cx: number, cy: number, r: number, color: readonly [number, number], thick = 1.3) =>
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
  for (const side of [0, 1] as Side[]) {
    const line = goalLineY(side);
    const out = outward(side);
    fill(CENTER_X - 40, line - 40, CENTER_X + 40, line + 40, crease, (x, y) => (y - line) * out > 0 && Math.hypot(x - CENTER_X, y - line) < 37);
    fill(CENTER_X - 42, line - 42, CENTER_X + 42, line + 42, red, (x, y) => (y - line) * out > 0 && Math.abs(Math.hypot(x - CENTER_X, y - line) - 37) < 1.3);
    row(line, 1.5, red);
    for (const x of [CENTER_X - SPOT_X, CENTER_X + SPOT_X]) {
      const y = line + out * SPOT_Y;
      ring(x, y, RING, red);
      spot(x, y);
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
  g.putImageData(img, 0, 0);
  return canvas;
}

/** The home team's badge and city, painted under the ice. */
export function paintHome(ice: HTMLCanvasElement, home: Kit): HTMLCanvasElement {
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
  return canvas;
}

const BOARD_WIDE = 256;
/** Thick boards: a red rail, a wide scuffed panel, and a gold strip near the ice. */
export function paintBoards(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(BOARD_WIDE, 32);
  const rnd = scatter(31);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const W = BOARD_WIDE;
  box(0, 0, W, 1, '#e06070');
  box(0, 1, W, 2, '#c03848');
  box(0, 3, W, 2, '#f4f4f8');
  box(0, 5, W, 15, '#c8ccd4');
  box(0, 5, W, 2, '#d8dce4');
  box(0, 17, W, 3, '#a8acb8');
  // Slanted scuffs, as if light catches each panel.
  for (let x = 6; x < W; x += 16) for (let i = 0; i < 9; i++) box(x + (i >> 1), 16 - i, 2, 1, i % 3 ? '#a4a8b4' : '#9094a0');
  // Black smudges where pucks have hit, and scrapes from skates and sticks.
  for (let i = 0; i < 26; i++) box(Math.floor(rnd() * W), 7 + Math.floor(rnd() * 9), 2 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 2), rnd() < 0.5 ? '#787c88' : '#989ca8');
  for (let i = 0; i < 14; i++) box(Math.floor(rnd() * W), 8 + Math.floor(rnd() * 9), 6 + Math.floor(rnd() * 12), 1, '#e4e8f0');
  box(0, 20, W, 1, '#585c64');
  box(0, 21, W, 1, '#f8c850');
  box(0, 22, W, 3, '#e8a828');
  box(0, 25, W, 1, '#b87820');
  box(0, 26, W, 1, '#686c74');
  box(0, 27, W, 5, '#e4e8f0');
  // Scuffed paint low down, with snow banked against it.
  for (let i = 0; i < 40; i++) box(Math.floor(rnd() * W), 22 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 4), 1, rnd() < 0.6 ? '#c88c20' : '#f8d880');
  for (let x = 0; x < W; x += 2) box(x, 30 - Math.floor(rnd() * 3), 2, 4, '#f8fcff');
  // Seams between panels, each bolted down both sides.
  for (let x = 0; x < W; x += 64) {
    box(x, 5, 1, 15, '#707480');
    box(x + 1, 5, 1, 15, '#e8ecf4');
    for (const y of [7, 16]) for (const dx of [-3, 4]) box((x + dx + W) % W, y, 1, 1, '#606470');
  }
  // One panel in four is a gate, with a handle.
  box(140, 4, 1, 16, '#50545c');
  box(180, 4, 1, 16, '#50545c');
  box(172, 9, 5, 2, '#50545c');
  box(172, 9, 5, 1, '#f8f8f8');
  return canvas;
}

/** What textured pieces are made of. These follow 1, which means plain. */
export const Stuff = { Rubber: 2, Concrete: 3, Riser: 4, Wood: 5, Panel: 6, Stairs: 7 } as const;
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
export const FAN_ROWS = 4;
const FAN_TALL = 30;
const FAN_WIDE = 13;
const FANS = 64;
const FLAG_WIDE = 128;
const FLAG_TALL = 30;
const CROWD_WIDE = FAN_WIDE * FANS;
const CROWD_TALL = FAN_TALL * FAN_ROWS * 4 + FLAG_TALL;
/** How far down the picture the cheering fans are. */
export const CHEER_SHIFT = (FAN_TALL * FAN_ROWS) / CROWD_TALL;
export function paintCrowd(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(CROWD_WIDE, CROWD_TALL);
  const shirts = [...CROWD, ...CROWD, plate(kits[0]), plate(kits[0]), plate(kits[1])];
  for (const block of [0, 1, 2, 3]) {
    const up = block % 2;
    const behind = block > 1;
    const rnd = scatter(99);
    for (let row = 0; row < FAN_ROWS; row++) {
      const base = (block * FAN_ROWS + row + 1) * FAN_TALL;
      for (let i = 0; i < FANS; i++) {
        const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
        const shirt = pick(shirts);
        const skin = pick(['#d89870', '#a86c48', '#784830', '#e8b088']);
        const hair = pick(['#281810', '#58301c', '#b88438', '#181820', '#702c18', '#a8a8a8']);
        const team = kits[rnd() < 0.65 ? 0 : 1]!;
        const keen = rnd() < 0.75;
        const x = i * FAN_WIDE + Math.floor(rnd() * 2);
        let lift = 0;
        const box = (dx: number, dy: number, w: number, h: number, color: string) => {
          g.fillStyle = color;
          g.fillRect(x + dx, base - dy - lift, w, h);
        };
        // A folding seat, seen wherever nobody sits.
        const [wears, holds] = [rnd(), rnd()];
        const away = rnd() < 0.09;
        const seat = Math.floor(rnd() * 3);
        box(0, 13, 12, 13, '#1c2438');
        box(1, 13, 10, 1, '#4c5c88');
        box(1, 12, 10, 7, '#303c60');
        if (away) {
          box(1, 5, 10, 2, '#4c5c88');
          continue;
        }
        lift = (up && keen ? 3 : 0) + seat;
        // Shoulders, a darker side, then a face and hair.
        box(2, 15, 8, 1, shirt);
        box(1, 14, 10, 14 + lift, shirt);
        if (wears < 0.2) {
          // Hooped sweaters.
          box(1, 9, 10, 2, team.trim);
          box(1, 5, 10, 1, team.trim);
        } else if (wears < 0.42 && !behind) {
          // An open jacket.
          box(5, 14, 2, 14 + lift, '#e8e8f0');
        }
        box(8, 14, 3, 14 + lift, 'rgba(0, 0, 0, 0.4)');
        box(4, 17, 4, 3, skin);
        box(3, 22, 6, 6, behind ? hair : skin);
        box(3, 24, 6, 3, hair);
        box(2, 23, 1, 3, hair);
        if (!behind) {
          box(4, 20, 1, 1, '#201418');
          box(7, 20, 1, 1, '#201418');
          if (up && keen) box(5, 18, 2, 1, '#601818');
        }
        if (wears > 0.55 && wears < 0.72) {
          // Woolly hats with a bobble, or caps.
          box(3, 25, 6, 4, plate(team));
          box(3, 22, 6, 1, team.trim);
          box(5, 27, 2, 2, team.trim);
        } else if (wears > 0.84) {
          box(3, 25, 6, 3, plate(team));
          box(behind ? 4 : 2, 22, behind ? 4 : 8, 1, '#181820');
        }
        // A team scarf.
        if (holds < 0.2) {
          box(3, 16, 6, 2, plate(team));
          box(4, 14, 2, 6, plate(team));
          box(4, 12, 2, 1, team.trim);
        }
        box(8, 21, 1, 4, 'rgba(0, 0, 0, 0.35)');
        if (up && keen) {
          box(0, 23, 2, 9, skin);
          box(10, 23, 2, 9, skin);
          // Foam hands, and scarves held high.
          if (holds > 0.86) box(-1, 28, 4, 6, team.trim);
          else if (holds < 0.12) box(0, 25, 12, 3, plate(team));
        } else if (holds > 0.7 && holds < 0.82 && !behind) {
          // A paper cup.
          box(2, 9, 3, 4, '#f0f0f0');
          box(2, 9, 3, 1, '#c83040');
        }
      }
    }
  }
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
    if (i % 2) for (const at of [16, FLAG_WIDE - 18]) if (text.length < 5) g.drawImage(logo(kit, 18), x + at - 10, top + 5);
    // Folds in the cloth.
    g.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (const fold of [14, 45, 78, 110]) g.fillRect(x + fold, top + 3, 2, 24);
  });
  return canvas;
}

// -------------------------------------------------------------------- shapes

type V = readonly [number, number, number];
type Color = readonly [number, number, number, number];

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
const tint = (hex: string, light: number, stuff = 1): Color => {
  const [r, g, b] = rgb(hex) as [number, number, number];
  return [(r / 255) * light, (g / 255) * light, (b / 255) * light, stuff];
};

/** One step along the rounded edge of the rink: where, how far round, and facing. */
interface Step { x: number; y: number; along: number; nx: number; ny: number }

/**
 * Walks round the rink clockwise from the bottom left, `inset` units in from
 * the outside of the boards. Negative goes outwards.
 */
function edge(inset: number, gap = 24): Step[] {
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
const isNear = (s: Step): boolean => s.ny > 0.12;

export interface ArenaMeshes {
  ice: Mesh;
  /** Plain coloured pieces: rails, posts, benches, steps. */
  solid: Mesh;
  boards: Mesh;
  fans: Mesh;
  /** Drawn as a checkered pattern, so it can be seen through. */
  screens: Mesh;
  /** Banners hung over the seats. */
  flags: Mesh;
  /** The seats below the camera, left out when it comes down low. */
  nearSteps: Mesh;
  nearFans: Mesh;
}

export function buildArena(): ArenaMeshes {
  const all: ArenaMeshes = {
    ice: new Mesh(), solid: new Mesh(), boards: new Mesh(), fans: new Mesh(), screens: new Mesh(), flags: new Mesh(), nearSteps: new Mesh(), nearFans: new Mesh(),
  };
  const none = [0, 0, 0, 0] as const;
  const white: Color = [1, 1, 1, 1];
  /** A ring of flat floor between two distances from the outside of the boards. */
  const floor = (from: number, to: number, z: number, hex: string, stuff = 1) => {
    const path = edge(from);
    const far = (s: Step) => [s.x + s.nx * (from - to), s.y + s.ny * (from - to), z] as const;
    path.slice(1).forEach((b, i) => {
      const a = path[i]!;
      all.solid.quad([a.x, a.y, z], [b.x, b.y, z], far(b), far(a), none, tint(hex, 1, stuff));
    });
  };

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
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN), rb], [...out(a, LEAN), ra], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1], white);
    all.solid.quad([...out(a, LEAN), ra], [...out(b, LEAN), rb], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint('#883040', 1));
    // The back of the boards, down to the floor.
    all.solid.quad([...out(a, LEAN + 3), -8], [...out(b, LEAN + 3), -8], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint('#50505c', 1, Stuff.Panel));
    const [ga, gb] = [glassAt(a), glassAt(b)];
    const [pa, pb] = [out(a, LEAN + 1), out(b, LEAN + 1)];
    all.screens.quad([...pa, ra], [...pb, rb], [...pb, gb], [...pa, ga], none, near ? tint('#e0e4f0', 1) : tint('#a8b4bc', 0.7));
    all.solid.quad([...pa, ga], [...pb, gb], [...pb, gb + 1.8], [...pa, ga + 1.8], none, tint(near ? '#a0a4b4' : '#686c78', 1));
    if (i % 2 === 0) all.solid.box(pa[0] - 0.9, pa[1] - 0.9, ra, pa[0] + 0.9, pa[1] + 0.9, ga, near ? '#40444c' : '#787c88');
  });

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
    const deep = STANDS + k * ROW_DEEP;
    const z = k < 0 ? -5 : 7 + k * ROW_RISE;
    // Fans lean back towards the high camera, or it would only see their hair.
    const lean = 19;
    const top = z + 21;
    // Brighter by the glass, fading into the dark at the top.
    const light = 0.95 * (1 - Math.max(0, k) / ROWS) ** 1.1 + 0.08;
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
          fans.quad([mx - 6.5, py, z], [mx + 6.5, py, z], [mx + 6.5, py - lean, top], [mx - 6.5, py - lean, top], [u0, v0 + turned, u0 + 1 / FANS, v1 + turned], shade);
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
    const [y, z] = [-(STANDS + k! * ROW_DEEP) - 2, 7 + k! * ROW_RISE];
    const x = CENTER_X + dx!;
    const v = (CROWD_TALL - FLAG_TALL) / CROWD_TALL;
    const light = 1 - k! * 0.035;
    all.flags.quad([x - 63, y + 6, z], [x + 63, y + 6, z], [x + 63, y - 14, z + 22], [x - 63, y - 14, z + 22],
      [(n! * FLAG_WIDE) / CROWD_WIDE, v, ((n! + 1) * FLAG_WIDE - 2) / CROWD_WIDE, 1], [light, light, light, 1]);
  });
  buildTunnel(all);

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
  // Television cameras in the corners.
  for (const [x, y] of [[4, 34], [RINK.width - 4, 34]] as const) {
    solid.box(x - 1, y - 1, 0, x + 1, y + 1, 18, '#30303a');
    solid.box(x - 4, y - 6, 18, x + 4, y + 5, 26, '#484854');
    solid.box(x - 2, y + 5, 20, x + 2, y + 9, 24, '#181820');
    solid.box(x - 4, y - 6, 26, x - 2, y - 4, 27.5, '#f83030');
  }

  for (const side of [0, 1] as const) {
    buildNet(all, side);
    // The goal lamp.
    const y = lampY(side);
    all.solid.box(CENTER_X - 1.5, y - 1, 0, CENTER_X + 1.5, y + 1, LAMP - 5, '#34343c');
    all.solid.box(CENTER_X - 7, y - 1.5, LAMP - 7, CENTER_X + 7, y + 1.5, LAMP - 5, '#50505c');
    all.solid.box(CENTER_X - 5, y - 3, LAMP - 5, CENTER_X + 5, y + 3, LAMP + 5, '#903038');
  }
  return all;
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
  const deep = STANDS + k * ROW_DEEP + 8;
  const z = 28 + k * ROW_RISE;
  const y = Math.random() * RINK.height;
  const end = Math.random();
  if (end < 0.4) return [Math.random() * RINK.width, -deep, z];
  return [end < 0.7 ? -deep : RINK.width + deep, y, z];
}

export const LAMP = 40;
export const lampY = (side: Side): number => (side === 0 ? RINK.height + 15 : -15);

function buildNet(all: ArenaMeshes, side: Side): void {
  const line = goalLineY(side);
  const out = outward(side);
  const back = line - out * (NET.depth + 3);
  const shelf = line - out * 8;
  const [l, r] = [CENTER_X - NET.halfWidth, CENTER_X + NET.halfWidth];
  const top = NET_HEIGHT;
  const t = 1.2;
  const red = '#d04048';
  const grey = '#8890a0';
  const lo = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
  for (const x of [l, r]) all.solid.box(x - t, line - t, 0, x + t, line + t, top + t, red);
  all.solid.box(l - t, line - t, top - t, r + t, line + t, top + t, red);
  // The post down the middle of the back, and the top shelf.
  all.solid.box(CENTER_X - 0.7, shelf - 0.5, top - 1, CENTER_X + 0.7, shelf + 0.5, top, red);
  all.solid.quad([CENTER_X - 0.7, back, 0.5], [CENTER_X + 0.7, back, 0.5], [CENTER_X + 0.7, shelf, top], [CENTER_X - 0.7, shelf, top], [0, 0, 0, 0], tint(red, 0.95));
  // A thick grey base with cut-off corners.
  const [b0, b1] = lo(back, back + out * 2);
  all.solid.box(l + 4, b0, 0, r - 4, b1, 2.4, grey);
  for (const [x, dir] of [[l, 1], [r, -1]] as const) {
    const [s0, s1] = lo(line, back + out * 5);
    all.solid.box(x - 1, s0, 0, x + 1, s1, 2.4, grey);
    const [c0, c1] = lo(back + out * 1, back + out * 6);
    all.solid.box(Math.min(x, x + dir * 5), c0, 0, Math.max(x, x + dir * 5), c1, 2, grey);
  }
  // A water bottle on top.
  all.solid.box(CENTER_X + 6, shelf - 1.2, top, CENTER_X + 8.4, shelf + 1.2, top + 5, '#38a060');
  all.solid.box(CENTER_X + 6.6, shelf - 0.6, top + 5, CENTER_X + 7.8, shelf + 0.6, top + 6.4, '#ffffff');
  const w: Color = [0.94, 0.97, 1, 1];
  const none = [0, 0, 0, 0] as const;
  const m = all.screens;
  m.quad([l, line, top], [r, line, top], [r, shelf, top], [l, shelf, top], none, w);
  m.quad([l, back, 0], [r, back, 0], [r, shelf, top], [l, shelf, top], none, w);
  for (const x of [l, r]) m.quad([x, line, 0], [x, back, 0], [x, shelf, top], [x, line, top], none, w);
}
