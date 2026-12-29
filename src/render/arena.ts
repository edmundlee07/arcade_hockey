import { NET, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { RISE } from './camera';
import { rgb } from './figure';
import { CROWD } from './palette';
import { makeCanvas } from './text';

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

/** How many rows of dots the ice is, seen from the playing view. */
export const ICE_ROWS = Math.ceil(RINK.height * RISE);
/** Spots and circles, shared by both ends. */
const SPOT_X = 118;
const SPOT_Y = 100;
const RING = 52;

/** The ice exactly as the playing view shows it, dot for dot. */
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
  // The rink's own badge: two crossed sticks and a puck in a circle.
  const slate = both(['#686c80', '#585c70']);
  const stick = both(['#d04058', '#c03048']);
  fill(CENTER_X - 24, CENTER_Y - 24, CENTER_X + 24, CENTER_Y + 24, both(['#c0ccf0', '#d4dcf8']), (x, y) => Math.hypot(x - CENTER_X, y - CENTER_Y) < 20);
  ring(CENTER_X, CENTER_Y, 21, slate, 1.8);
  fill(CENTER_X - 6, CENTER_Y + 10, CENTER_X + 6, CENTER_Y + 18, slate, (x, y) => Math.hypot(x - CENTER_X, (y - CENTER_Y - 13.5) * 1.7) < 5);
  for (const dir of [-1, 1]) {
    fill(CENTER_X - 26, CENTER_Y - 26, CENTER_X + 26, CENTER_Y + 26, stick, (x, y) => {
      const [u, v] = [(x - CENTER_X) * dir, y - CENTER_Y];
      return (Math.abs(u - v * 0.62) < 1.7 && v > -17 && v < 12) || (Math.abs(v - 11 + (u - 7) * 0.3) < 2 && u > 6 && u < 16);
    });
  }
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

/** Thick boards: a red rail, a wide scuffed panel, and a gold strip near the ice. */
export function paintBoards(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(64, 32);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  box(0, 0, 64, 3, '#c84050');
  box(0, 3, 64, 2, '#f0f0f4');
  box(0, 5, 64, 15, '#c8ccd4');
  box(0, 18, 64, 2, '#a8acb8');
  // Slanted scuffs, as if light catches each panel.
  for (const x of [6, 22, 38, 54]) for (let i = 0; i < 9; i++) box(x + (i >> 1), 16 - i, 2, 1, i % 3 ? '#a0a4b0' : '#8c909c');
  box(0, 20, 64, 1, '#585c64');
  box(0, 21, 64, 4, '#e8a828');
  box(0, 25, 64, 1, '#b87820');
  box(0, 26, 64, 1, '#686c74');
  box(0, 27, 64, 5, '#e4e8f0');
  // A seam between panels.
  box(0, 5, 1, 15, '#787c88');
  return canvas;
}

/**
 * Four different rows of fans, painted four times: sitting, cheering, and both
 * again from behind.
 */
export const FAN_ROWS = 4;
const FAN_TALL = 30;
const FAN_WIDE = 13;
const FANS = 42;
export function paintCrowd(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(FAN_WIDE * FANS, FAN_TALL * FAN_ROWS * 4);
  const shirts = [...CROWD, ...CROWD, plate(kits[0]), plate(kits[0]), plate(kits[1])];
  for (const block of [0, 1, 2, 3]) {
    const up = block % 2;
    const behind = block > 1;
    const rnd = scatter(99);
    for (let row = 0; row < FAN_ROWS; row++) {
      const base = (block * FAN_ROWS + row + 1) * FAN_TALL;
      for (let i = 0; i < FANS; i++) {
        const shirt = shirts[Math.floor(rnd() * shirts.length)]!;
        const skin = ['#d89870', '#a86c48', '#784830', '#e8b088'][Math.floor(rnd() * 4)]!;
        const hair = ['#281810', '#58301c', '#b88438', '#181820', '#702c18'][Math.floor(rnd() * 5)]!;
        const keen = rnd() < 0.75;
        const x = i * FAN_WIDE + Math.floor(rnd() * 2);
        const lift = (up && keen ? 3 : 0) + Math.floor(rnd() * 3);
        if (rnd() < 0.06) continue;
        const box = (dx: number, dy: number, w: number, h: number, color: string) => {
          g.fillStyle = color;
          g.fillRect(x + dx, base - dy - lift, w, h);
        };
        // Shoulders, a darker side, then a face and hair.
        box(2, 15, 8, 1, shirt);
        box(1, 14, 10, 14 + lift, shirt);
        box(8, 14, 3, 14 + lift, 'rgba(0, 0, 0, 0.4)');
        box(4, 17, 4, 3, skin);
        box(3, 22, 6, 6, behind ? hair : skin);
        box(3, 24, 6, 3, hair);
        box(2, 23, 1, 3, hair);
        box(8, 21, 1, 4, 'rgba(0, 0, 0, 0.35)');
        if (up && keen) {
          box(0, 23, 2, 9, skin);
          box(10, 23, 2, 9, skin);
        }
      }
    }
  }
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
    const put = (p: V, u: number, v: number, k: Color) => this.data.push(...p, u, v, ...k);
    put(a, u0, v1, color);
    put(b, u1, v1, color);
    put(c, u1, v0, far);
    put(a, u0, v1, color);
    put(c, u1, v0, far);
    put(d, u0, v0, far);
  }

  /** A box with a lighter top, for posts, benches and rails. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string): void {
    const c = tint(hex, 1);
    const side = tint(hex, 0.75);
    const front = tint(hex, 0.88);
    const none = [0, 0, 0, 0] as const;
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], none, c);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], none, front);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1], none, front);
    this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], none, side);
    this.quad([x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], none, side);
  }
}

const tint = (hex: string, light: number, alpha = 1): Color => {
  const [r, g, b] = rgb(hex) as [number, number, number];
  return [(r / 255) * light, (g / 255) * light, (b / 255) * light, alpha];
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
  /** The seats below the camera, left out when it comes down low. */
  nearSteps: Mesh;
  nearFans: Mesh;
}

export function buildArena(): ArenaMeshes {
  const all: ArenaMeshes = {
    ice: new Mesh(), solid: new Mesh(), boards: new Mesh(), fans: new Mesh(), screens: new Mesh(), nearSteps: new Mesh(), nearFans: new Mesh(),
  };
  const none = [0, 0, 0, 0] as const;
  const white: Color = [1, 1, 1, 1];
  /** A ring of flat floor between two distances from the outside of the boards. */
  const floor = (from: number, to: number, z: number, hex: string, only: (s: Step) => boolean = () => true) => {
    const path = edge(from);
    const far = (s: Step) => [s.x + s.nx * (from - to), s.y + s.ny * (from - to), z] as const;
    path.slice(1).forEach((b, i) => {
      const a = path[i]!;
      if (only(a) && only(b)) all.solid.quad([a.x, a.y, z], [b.x, b.y, z], far(b), far(a), none, tint(hex, 1));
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
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN), rb], [...out(a, LEAN), ra], [a.along / 64, 0, b.along / 64, 1], white);
    all.solid.quad([...out(a, LEAN), ra], [...out(b, LEAN), rb], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint('#883040', 1));
    // The back of the boards, down to the floor.
    all.solid.quad([...out(a, LEAN + 3), -8], [...out(b, LEAN + 3), -8], [...out(b, LEAN + 3), rb], [...out(a, LEAN + 3), ra], none, tint('#303038', 1));
    const [ga, gb] = [glassAt(a), glassAt(b)];
    const [pa, pb] = [out(a, LEAN + 1), out(b, LEAN + 1)];
    all.screens.quad([...pa, ra], [...pb, rb], [...pb, gb], [...pa, ga], none, near ? tint('#e0e4f0', 1) : tint('#a8b4bc', 0.7));
    all.solid.quad([...pa, ga], [...pb, gb], [...pb, gb + 1.8], [...pa, ga + 1.8], none, tint(near ? '#a0a4b4' : '#686c78', 1));
    if (i % 2 === 0) all.solid.box(pa[0] - 0.9, pa[1] - 0.9, ra, pa[0] + 0.9, pa[1] + 0.9, ga, near ? '#40444c' : '#787c88');
  });

  // Outside: concrete, then the dark.
  floor(RINK.boards - 1, -36, -0.5, '#585860');
  floor(-36, -40, -0.5, '#38383f');
  floor(-40, -1500, -0.5, '#0a0a0e');

  for (let k = -1; k < ROWS; k++) {
    const deep = STANDS + k * ROW_DEEP;
    const z = k < 0 ? -5 : 7 + k * ROW_RISE;
    const path = edge(-deep, 40);
    // Fans lean back towards the high camera, or it would only see their hair.
    const lean = 19;
    const top = z + 21;
    // Brighter by the glass, fading into the dark at the top.
    const light = 0.95 * (1 - Math.max(0, k) / ROWS) ** 1.1 + 0.08;
    const slide = ((k + 1) * 0.37) % 1;
    const v0 = ((k + 4) % FAN_ROWS) / (FAN_ROWS * 4);
    const v1 = v0 + 1 / (FAN_ROWS * 4);
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const near = isNear(a) || isNear(b);
      if (k < 0 && !near) continue;
      const steps = near ? all.nearSteps : all.solid;
      const fans = near ? all.nearFans : all.fans;
      const turned = near ? 0.5 : 0;
      const shade: Color = near ? [light * 0.7, light * 0.7, light * 0.75, 1] : [light, light, light, 1];
      const back = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;
      steps.quad([a.x, a.y, z - ROW_RISE], [b.x, b.y, z - ROW_RISE], [b.x, b.y, z], [a.x, a.y, z], none, tint('#24242c', light));
      steps.quad([a.x, a.y, z], [b.x, b.y, z], [...back(b, ROW_DEEP + 1), z], [...back(a, ROW_DEEP + 1), z], none, tint('#141418', light));
      if (Math.abs(a.nx) > 0.6 && Math.abs(b.nx) > 0.6) {
        // Along the sides a flat row would be seen edge-on, so each fan gets
        // their own picture, turned to the camera.
        const n = Math.max(1, Math.round((b.along - a.along) / 14));
        for (let j = 0; j < n; j++) {
          const [px, py] = [a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n];
          const mid = px + a.nx * 7;
          const u0 = ((i * 5 + j * 11 + k * 7 + 14) % FANS) / FANS;
          fans.quad([mid - 6.5, py, z], [mid + 6.5, py, z], [mid + 6.5, py - lean, top], [mid - 6.5, py - lean, top], [u0, v0 + turned, u0 + 1 / FANS, v1 + turned], shade);
        }
        continue;
      }
      const [fa, fb] = [back(a, 5), back(b, 5)];
      const u = (s: Step) => s.along / (FANS * FAN_WIDE) + slide;
      fans.quad([...fa, z], [...fb, z], [fb[0], fb[1] - lean, top], [fa[0], fa[1] - lean, top], [u(a), v0 + turned, u(b), v1 + turned], shade);
    }
  }

  // Team benches on the left, penalty boxes on the right.
  for (const team of [0, 1]) {
    const y = team === 0 ? CENTER_Y + 8 : CENTER_Y - 126;
    all.solid.box(-41, y, 0, -14, y + 118, 2, '#50505c');
    all.solid.box(-37, y + 2, 2, -27, y + 116, 7, '#7c5030');
    const box = team === 0 ? CENTER_Y + 8 : CENTER_Y - 66;
    all.solid.box(RINK.width + 14, box, 0, RINK.width + 41, box + 58, 2, '#50505c');
    all.solid.box(RINK.width + 30, box + 2, 2, RINK.width + 38, box + 56, 7, '#7c5030');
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
  const w: Color = [0.94, 0.97, 1, 1];
  const none = [0, 0, 0, 0] as const;
  const m = all.screens;
  m.quad([l, line, top], [r, line, top], [r, shelf, top], [l, shelf, top], none, w);
  m.quad([l, back, 0], [r, back, 0], [r, shelf, top], [l, shelf, top], none, w);
  for (const x of [l, r]) m.quad([x, line, 0], [x, back, 0], [x, shelf, top], [x, line, top], none, w);
}
