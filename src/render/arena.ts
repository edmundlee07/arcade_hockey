import { NET, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { rgb } from './figure';
import { C, CROWD } from './palette';
import { drawText, makeCanvas, textWidth } from './text';

/** Heights above the ice. */
const BOARD = 19;
const GLASS = 44;
export const NET_HEIGHT = 25;
/** The stands start this far outside the rink, leaving room for the benches. */
const STANDS = 34;
const ROW_DEEP = 15;
const ROW_RISE = 11;
const ROWS = 22;

/** How high the seats are this far past the end of the rink. */
export const seatsAt = (past: number): number => (past < STANDS ? 0 : 35 + (Math.min(past, STANDS + ROWS * ROW_DEEP) - STANDS) * (ROW_RISE / ROW_DEEP));

/** Same picture every time. */
function scatter(seed: number) {
  let n = seed;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
}

// ------------------------------------------------------------------ pictures

/** The ice from straight above, at two pixels per unit. */
export function paintIce(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(RINK.width * 2, RINK.height * 2);
  const rnd = scatter(77);
  g.scale(2, 2);
  g.fillStyle = C.ice;
  g.fillRect(0, 0, RINK.width, RINK.height);
  g.strokeStyle = C.scratch;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * RINK.width;
    const y = rnd() * RINK.height;
    const a = rnd() * 7;
    g.lineWidth = 0.5 + rnd() * 0.7;
    g.beginPath();
    g.arc(x, y, 14 + rnd() * 60, a, a + 0.25 + rnd() * 0.5);
    g.stroke();
  }
  const row = (y: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(0, y - h / 2, RINK.width, h);
  };
  const ring = (x: number, y: number, r: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.stroke();
  };
  const dot = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  row(CENTER_Y, 7, C.red);
  g.fillStyle = C.ice;
  for (let x = 6; x < RINK.width; x += 20) g.fillRect(x, CENTER_Y - 1.5, 8, 3);
  row(CENTER_Y - 88, 7, C.blue);
  row(CENTER_Y + 88, 7, C.blue);
  ring(CENTER_X, CENTER_Y, 42, C.blue);
  dot(CENTER_X, CENTER_Y, 4, C.blue);
  for (const side of [0, 1] as Side[]) {
    const line = goalLineY(side);
    const out = outward(side);
    row(line, 2.5, C.red);
    for (const x of [CENTER_X - 92, CENTER_X + 92]) {
      ring(x, line + out * 78, 36, C.red);
      dot(x, line + out * 78, 4.5, C.red);
      dot(x, CENTER_Y + (side === 0 ? 1 : -1) * 66, 4.5, C.red);
    }
    g.fillStyle = C.crease;
    g.beginPath();
    g.arc(CENTER_X, line, 32, side === 0 ? Math.PI : 0, side === 0 ? 0 : Math.PI);
    g.fill();
    g.strokeStyle = C.red;
    g.lineWidth = 2;
    g.stroke();
  }
  return canvas;
}

/** Boards with made-up adverts, at two pixels per unit. Repeats sideways. */
export function paintBoards(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const ads: [string, string, string][] = [
    ['ARCADE HOCKEY', C.red, C.white], ['FROSTY FIZZ', '#1479b8', C.white], [kits[0].name, plate(kits[0]), C.white],
    ['PIXEL PIZZA', C.gold, C.ink], ['MOOSE TIRES', '#2c3b40', C.gold], [kits[1].name, plate(kits[1]), C.white],
    ['SLAP SHACK', '#1f8a4c', C.white],
  ];
  const each = 176;
  const [canvas, g] = makeCanvas(each * ads.length, BOARD * 2);
  g.fillStyle = '#f4f9fb';
  g.fillRect(0, 0, canvas.width, canvas.height);
  ads.forEach(([text, back, front], i) => {
    const w = textWidth(text, 2) + 16;
    const x = i * each + (each - w) / 2;
    g.fillStyle = back;
    g.fillRect(x, 8, w, 20);
    drawText(g, text, x + w / 2, 11, front, { size: 2, align: 0.5 });
  });
  g.fillStyle = C.blue;
  g.fillRect(0, 0, canvas.width, 4);
  g.fillStyle = C.gold;
  g.fillRect(0, canvas.height - 6, canvas.width, 6);
  return canvas;
}

/**
 * Four different rows of fans, painted four times: sitting, cheering, and both
 * again from behind.
 */
export const FAN_ROWS = 4;
const FAN_TALL = 30;
export function paintCrowd(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const each = 13;
  const [canvas, g] = makeCanvas(each * 42, FAN_TALL * FAN_ROWS * 4);
  const shirts = [...CROWD, ...CROWD, plate(kits[0]), plate(kits[0]), plate(kits[0]), plate(kits[1])];
  for (const block of [0, 1, 2, 3]) {
    const up = block % 2;
    const behind = block > 1;
    const rnd = scatter(99);
    for (let row = 0; row < FAN_ROWS; row++) {
      const base = (block * FAN_ROWS + row + 1) * FAN_TALL;
      for (let i = 0; i < 42; i++) {
        const shirt = shirts[Math.floor(rnd() * shirts.length)]!;
        const skin = ['#d9a87c', '#a87449', '#7a4e33', '#e8bd95'][Math.floor(rnd() * 4)]!;
        const hair = ['#2a1c14', '#5b3a21', '#c9a24a', '#1a1a1f', plate(kits[0])][Math.floor(rnd() * 5)]!;
        const keen = rnd() < 0.75;
        const x = i * each + Math.floor(rnd() * 2);
        const lift = (up && keen ? 4 : 0) + Math.floor(rnd() * 2);
        if (rnd() < 0.05) continue;
        const box = (dx: number, dy: number, w: number, h: number, color: string) => {
          g.fillStyle = color;
          g.fillRect(x + dx, base - dy - lift, w, h);
        };
        box(0, 11, 12, 11 + lift, shirt);
        box(0, 11, 2, 11 + lift, 'rgba(0, 0, 0, 0.25)');
        box(3, 18, 6, 7, skin);
        box(2, behind ? 17 : 20, 8, behind ? 8 : 4, hair);
        if (up && keen) {
          box(0, 20, 2, 10, skin);
          box(10, 20, 2, 10, skin);
        }
      }
    }
  }
  return canvas;
}

/** White netting, one square per eight pixels. */
export function paintMesh(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(32, 32);
  g.fillStyle = 'rgba(255, 255, 255, 0.16)';
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 32; i += 8) {
    g.fillRect(i, 0, 2, 32);
    g.fillRect(0, i, 32, 2);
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
  /** A pale sheet far below, which the ice reflects where nothing else is. */
  under: Mesh;
  /** Plain coloured pieces: rails, posts, benches, steps. */
  solid: Mesh;
  boards: Mesh;
  fans: Mesh;
  mesh: Mesh;
  /** See-through pieces, drawn last. */
  glass: Mesh;
  nearBoards: Mesh;
  /** The seats below the camera, left out when it comes down low. */
  nearSteps: Mesh;
  nearFans: Mesh;
}

export function buildArena(): ArenaMeshes {
  const all: ArenaMeshes = {
    ice: new Mesh(), under: new Mesh(), solid: new Mesh(), boards: new Mesh(), fans: new Mesh(), mesh: new Mesh(), glass: new Mesh(), nearBoards: new Mesh(),
    nearSteps: new Mesh(), nearFans: new Mesh(),
  };
  const none = [0, 0, 0, 0] as const;
  const white: Color = [1, 1, 1, 1];

  // The ice, cut to its rounded shape as a fan from the middle.
  const rim = edge(RINK.boards - 1, 60);
  const uv = (s: { x: number; y: number }) => [s.x / RINK.width, s.y / RINK.height] as const;
  for (let i = 0; i + 1 < rim.length; i++) {
    for (const s of [{ x: CENTER_X, y: CENTER_Y }, rim[i]!, rim[i + 1]!]) all.ice.data.push(s.x, s.y, 0, ...uv(s), ...white);
  }

  // Boards, their top edge, and the glass.
  const inner = edge(RINK.boards);
  const outer = edge(3);
  const span = 1232 / 2;
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [oa, ob] = [outer[i]!, outer[i + 1]!];
    const near = isNear(a) && isNear(b);
    const light = 0.86 + 0.14 * Math.max(0, -b.ny);
    const c: Color = [light, light, light, near ? 0.3 : 1];
    const target = near ? all.nearBoards : all.boards;
    target.quad([a.x, a.y, 0], [b.x, b.y, 0], [b.x, b.y, BOARD], [a.x, a.y, BOARD], near ? [-a.along / span, 0, -b.along / span, 1] : [a.along / span, 0, b.along / span, 1], c);
    // Near ones can be seen through, so the puck never disappears behind them.
    (near ? all.glass : all.solid).quad([a.x, a.y, BOARD], [b.x, b.y, BOARD], [ob.x, ob.y, BOARD], [oa.x, oa.y, BOARD], none, tint(C.red, 1, near ? 0.6 : 1));
    // The outside of the boards, which only shows at the near end.
    if (near) all.glass.quad([oa.x, oa.y, 0], [ob.x, ob.y, 0], [ob.x, ob.y, BOARD], [oa.x, oa.y, BOARD], none, tint('#51626a', 1, 0.5));
    const pane = tint('#cfeaf5', 1, near ? 0.05 : 0.13);
    all.glass.quad([oa.x, oa.y, BOARD], [ob.x, ob.y, BOARD], [ob.x, ob.y, GLASS], [oa.x, oa.y, GLASS], none, pane, tint('#ffffff', 1, near ? 0.08 : 0.22));
    all.glass.quad([oa.x, oa.y, GLASS], [ob.x, ob.y, GLASS], [ob.x, ob.y, GLASS + 1.4], [oa.x, oa.y, GLASS + 1.4], none, tint('#ffffff', 1, near ? 0.2 : 0.55));
    if (i % 2 === 0) {
      all.solid.box(oa.x - 0.7, oa.y - 0.7, BOARD, oa.x + 0.7, oa.y + 0.7, GLASS, '#a9c0c9');
    }
  });

  // The floor outside, then row after row of fans going up.
  all.under.quad([-2000, 3000, -80], [2400, 3000, -80], [2400, -2600, -80], [-2000, -2600, -80], none, tint('#dcecf3', 1));
  // Starts right at the ice, so no reflection peeks out past the boards.
  const floor = edge(RINK.boards - 1);
  floor.slice(1).forEach((b, i) => {
    const a = floor[i]!;
    all.solid.quad([a.x, a.y, 0], [b.x, b.y, 0], [b.x + b.nx * 1500, b.y + b.ny * 1500, 0], [a.x + a.nx * 1500, a.y + a.ny * 1500, 0], none, tint('#0d272d', 1));
  });
  // Two extra rows fill the space where the benches aren't, at the near end.
  for (let k = -2; k < ROWS; k++) {
    const deep = STANDS + k * ROW_DEEP;
    const z = k < 0 ? k * 5 : 7 + k * ROW_RISE;
    const path = edge(-deep, 40);
    // Fans lean back towards the high camera, or it would only see their hair.
    // The front row has less room.
    const lean = Math.min(19, deep);
    const top = z + 21;
    // Bright by the glass, fading into the dark at the top.
    const light = 0.66 * (1 - Math.max(0, k) / ROWS) ** 1.3 + 0.1;
    const shade: Color = [light, light, light * 1.05, 1];
    const slide = ((k + 2) * 0.37) % 1;
    const v0 = ((k + 4) % FAN_ROWS) / (FAN_ROWS * 4);
    const v1 = v0 + 1 / (FAN_ROWS * 4);
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i]!, path[i + 1]!];
      const near = isNear(a) || isNear(b);
      if (k < 0 && !near) continue;
      const steps = near ? all.nearSteps : all.solid;
      const fans = near ? all.nearFans : all.fans;
      const turned = near ? 0.5 : 0;
      const back = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;
      const step = tint(k % 2 ? '#1a444c' : '#1f4d56', light);
      steps.quad([a.x, a.y, z - ROW_RISE], [b.x, b.y, z - ROW_RISE], [b.x, b.y, z], [a.x, a.y, z], none, step);
      steps.quad([a.x, a.y, z], [b.x, b.y, z], [...back(b, ROW_DEEP + 1), z], [...back(a, ROW_DEEP + 1), z], none, tint('#0f2c33', light));
      if (Math.abs(a.nx) > 0.6 && Math.abs(b.nx) > 0.6) {
        // Along the sides a flat row would be seen edge-on, so each fan gets
        // their own picture, turned to the camera.
        const n = Math.max(1, Math.round((b.along - a.along) / 14));
        for (let j = 0; j < n; j++) {
          const [px, py] = [a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n];
          const mid = px + a.nx * 7;
          const u0 = (((i * 5 + j * 11 + k * 7 + 14) % 42) * 13) / 546;
          fans.quad([mid - 6.5, py, z], [mid + 6.5, py, z], [mid + 6.5, py - lean, top], [mid - 6.5, py - lean, top], [u0, v0 + turned, u0 + 13 / 546, v1 + turned], shade);
        }
        continue;
      }
      const [fa, fb] = [back(a, 5), back(b, 5)];
      const u = (s: Step) => s.along / 546 + slide;
      fans.quad([...fa, z], [...fb, z], [fb[0], fb[1] - lean, top], [fa[0], fa[1] - lean, top], [u(a), v0 + turned, u(b), v1 + turned], shade);
    }
  }

  // Team benches on the left, penalty boxes on the right.
  for (const team of [0, 1]) {
    const y = team === 0 ? CENTER_Y + 8 : CENTER_Y - 126;
    all.solid.box(-31, y, 0, -4, y + 118, 2, '#5d6f75');
    all.solid.box(-27, y + 2, 2, -17, y + 116, 7, '#8a5a34');
    const box = team === 0 ? CENTER_Y + 8 : CENTER_Y - 66;
    all.solid.box(RINK.width + 4, box, 0, RINK.width + 31, box + 58, 2, '#5d6f75');
    all.solid.box(RINK.width + 20, box + 2, 2, RINK.width + 28, box + 56, 7, '#8a5a34');
  }

  for (const side of [0, 1] as const) buildNet(all, side);
  return all;
}

function buildNet(all: ArenaMeshes, side: Side): void {
  const line = goalLineY(side);
  const out = outward(side);
  const back = line - out * NET.depth;
  const shelf = line - out * 6;
  const [l, r] = [CENTER_X - NET.halfWidth, CENTER_X + NET.halfWidth];
  const top = NET_HEIGHT;
  const t = 1.3;
  for (const x of [l, r]) all.solid.box(x - t, line - t, 0, x + t, line + t, top + t, C.red);
  all.solid.box(l - t, line - t, top - t, r + t, line + t, top + t, C.red);
  // Base and shelf of the frame.
  all.solid.box(l - 0.7, Math.min(back, back + 1.4), 0, r + 0.7, Math.max(back, back + 1.4), 1.6, '#e8eef0');
  for (const x of [l, r]) all.solid.box(x - 0.7, Math.min(line, back), 0, x + 0.7, Math.max(line, back), 1.6, '#e8eef0');

  const w: Color = [1, 1, 1, 0.8];
  const m = all.mesh;
  const wide = NET.halfWidth / 6;
  m.quad([l, line, top], [r, line, top], [r, shelf, top], [l, shelf, top], [0, 0, wide, 0.5], w);
  m.quad([l, back, 0], [r, back, 0], [r, shelf, top], [l, shelf, top], [0, 0, wide, 2.2], w);
  for (const x of [l, r]) m.quad([x, line, 0], [x, back, 0], [x, shelf, top], [x, line, top], [0, 0, 1.4, 2.1], w);
}
