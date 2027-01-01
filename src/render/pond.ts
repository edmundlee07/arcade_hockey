import { BENCHES, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import { BOARD_FINE, BOARD_PARTS, BOARD_WIDE, blankMeshes, bumps, edge, layPanels, LEAN, markRink, paintPanel, scatter, Stuff, tint } from './arena';
import type { ArenaMeshes, Mesh, Step, V } from './arena';
import { buildNet, pipe } from './net';
import { cleared, horizon, layIce, NONE, out, Props, ridge, Sheet, SIDE, sign, TOP, WHITE } from './scenery';
import type { Daylight } from './scenery';
import { drawText, makeCanvas, textWidth } from './text';

/** A rink in the middle of a frozen lake, late on a clear afternoon, with the sun going down between the mountains. */

/** Where the fire is, the cabin's chimney, and the ice fisher's stove. */
export const FIRE = [-84, 330] as const;
export const CHIMNEY = [452, -372, 150] as const;
export const STOVE = [-20, -196, 64] as const;
/** Which way the sun is, round the horizon. */
const SUN = -Math.PI / 2 - 0.42;
/** Which way the cabin is, on its point. */
const POINT = Math.atan2(-820, 180);

const DAY: Daylight = {
  from: [-0.62, -0.42, 0.55], lit: [1.1, 1.01, 0.9], dim: [0.62, 0.7, 0.92],
  snow: '#fcfaf8', shadow: '#b4c4e4',
};

/** A rink flooded on top of the lake: pale, clean ice, with the dark of the water showing through, proper lines, and cracks right across them. */
export function* paintLake(): Generator<void, HTMLCanvasElement> {
  const sheet = new Sheet();
  const rnd = scatter(1207);
  const { pack } = Sheet;
  const shades = ['#8cc2dc', '#9acce2', '#a8d6e8', '#b6deee', '#c4e6f2', '#d2edf6'].map(pack);
  const [snow, soft, thin] = ['#fafcff', '#e6f0f8', '#d8eef6'].map(pack) as [number, number, number];
  const [deep, fine, drift, wide] = [bumps(3, 120), bumps(8, 15), bumps(5, 46), bumps(14, 230)];
  yield* sheet.each((x, y, gap, odd) => {
    // A little snow blown in along the boards.
    const rim = gap - drift(x, y) * 9;
    if (rim < 0 || (rim < 3 && odd)) return snow;
    if (rim < 7 && odd) return soft;
    const v = deep(x, y) * 0.5 + wide(x, y) * 0.34 + fine(x, y) * 0.16 + (rnd() - 0.5) * 0.1;
    // The last flood went on up and down the ice, and left its laps in it.
    const lap = Math.abs(((x + (drift(3, y * 0.5) - 0.5) * 10) % 48) - 24);
    if (lap < 0.7 && fine(x * 1.5, y * 0.4) > 0.5 && odd) return thin;
    return shades[Math.floor(clamp((v - 0.24) / 0.5, 0, 0.999) * shades.length)]!;
  });
  const [light, dark, bright] = ['#eaf8fc', '#6c9cbc', '#ffffff'].map(pack) as [number, number, number];
  // Old marks, from skates.
  for (let i = 0; i < 130; i++) {
    const [cx, cy, r, from] = [rnd() * SIDE, rnd() * TOP, 26 + rnd() * 110, rnd() * 7];
    for (let k = 0; k < r * 0.7; k++) if (rnd() < 0.55) sheet.dot(cx + Math.cos(from + k / r) * r, cy + Math.sin(from + k / r) * r, i % 4 ? light : thin);
  }
  yield;
  // Painted, then flooded over again, like any other rink.
  markRink((...box) => sheet.fill(...box), {
    red: ['#cc3c54', '#d64c62'], blue: ['#2c5cb4', '#386ac0'], pink: ['#e08c9c', '#e89cac'],
    dotted: ['#4c80cc', '#5c8ed4'], crease: ['#64a0e4', '#74ace8'], white: ['#f8fcff', '#e8f4fc'],
  });
  yield;
  // The lake moves underneath, so a few long cracks run through everything: a bright edge, and a pale wall going down.
  for (const [x0, y0, way0, long] of [[18, 236, 0.3, 250], [470, 330, 2.5, 300], [60, 640, -0.5, 330], [420, 742, 3.5, 220], [150, 40, 1.2, 150], [330, 930, -1.9, 170]] as const) {
    let [x, y, way] = [x0 as number, y0 as number, way0 as number];
    const [px, py] = [Math.cos(way + 1.57), Math.sin(way + 1.57)];
    for (let k = 0; k < long; k++) {
      way += (rnd() - 0.5) * 0.26;
      x += Math.cos(way);
      y += Math.sin(way);
      const wall = 2 + fine(x, y) * 4;
      for (let d = 1; d < wall; d++) if (rnd() < 0.66 - d / wall * 0.6) sheet.dot(x + px * d, y + py * d, light);
      sheet.dot(x, y, bright);
      sheet.dot(x - px * 1.4, y - py * 1.4, dark);
      if (rnd() < 0.018) sheet.crack(rnd, x, y, way + (rnd() < 0.5 ? 0.9 : -0.9), 16 + rnd() * 46, light, dark);
    }
  }
  yield;
  for (let i = 0; i < 9; i++) sheet.crack(rnd, rnd() * SIDE, rnd() * TOP, rnd() * 7, 30 + rnd() * 70, light, dark);
  sheet.done();
  sheet.crest(CENTER_X, CENTER_Y);
  sheet.words('LOON LAKE', CENTER_Y - 82, '#2c5cb4', 4, 0.34);
  sheet.words('ELEV. 5,280 FT', CENTER_Y + 82, '#cc3c54', 2, 0.42);
  return sheet.canvas;
}

/** White planks with a green rail. Everybody in town with something to sell has paid for a board. */
export function paintShore(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_PARTS * BOARD_FINE);
  g.scale(BOARD_FINE, BOARD_FINE);
  g.imageSmoothingEnabled = false;
  const rnd = scatter(88);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const W = BOARD_WIDE;
  box(0, 0, W, 64, '#eceef2');
  box(0, 0, W, 4, '#2c6c58');
  box(0, 0, W, 1, '#4c9078');
  box(0, 4, W, 1, '#1c4c40');
  for (let row = 0; row < 3; row++) {
    const y = 5 + row * 5.5;
    box(0, y + 5, W, 0.5, '#a8b0c0');
    for (let x = rnd() * 40; x < W; x += 50 + rnd() * 70) {
      box(x, y, 0.5, 5, '#98a0b4');
      for (const dx of [-2, 2]) box(x + dx, y + 2, 1, 1, '#808898');
    }
    for (let i = 0; i < 150; i++) box(rnd() * W, y + rnd() * 5, 3 + rnd() * 9, 0.5, rnd() < 0.6 ? '#d4d8e0' : '#ffffff');
  }
  const ad = (x: number, text: string, ink: string, ground: string) => {
    const w = textWidth(text) * 1.3 + 10;
    box(x, 5, w, 16, ground);
    const [word, c] = makeCanvas(textWidth(text) + 1, 8);
    drawText(c, text, 0, 0, ink);
    g.drawImage(word, x + 5, 7.5, word.width * 1.3, 11);
  };
  // Kept clear of the panels by the benches.
  ad(6, 'BAIT & TACKLE', '#ffffff', '#28587c');
  ad(122, 'PINE LODGE', '#f8e8c0', '#2c6c58');
  ad(700, 'CHILI $4', '#ffffff', '#b83040');
  ad(774, 'GUS FIXES SLEDS', '#20242f', '#f0c048');
  ad(908, 'ICE IS THICK', '#b83040', '#ffffff');
  for (let i = 0; i < 110; i++) box(rnd() * W, 7 + rnd() * 13, 1 + rnd() * 2.5, 0.5 + rnd() * 0.5, '#787c8c');
  box(0, 21.5, W, 5, '#e0a030');
  box(0, 21.5, W, 1, '#f4c058');
  box(0, 26.5, W, 1, '#a87020');
  for (let x = 0; x < W; x++) box(x, 29.5 - rnd() * 3, 1, 6, '#f8fcff');
  box(0, 32, W, 32, '#eceef2');
  paintPanel(g, 0, 'HOME BENCH', '#28588c', '#f0c048');
  paintPanel(g, 1, 'AWAY BENCH', '#b03844', '#f0c048');
  paintPanel(g, 2, 'PENALTY BOX', '#20242f', '#f0c048', undefined, ['#b03844', '#28588c']);
  return canvas;
}

/** Floodlights on timber poles, with a wire between them. */
function lamps(props: Props): void {
  const { solid } = props.all;
  for (const s of [-1, 1]) {
    const x = s < 0 ? -58 : SIDE + 58;
    const tops: V[] = [];
    for (const y of [60, 262, 664, 838]) {
      pipe(solid, [[x, y, -1], [x, y, 112]], 2.4, '#7c5c44', 6);
      pipe(solid, [[x, y - 11, 107], [x, y + 11, 107]], 1.3, '#6c4c38', 5);
      for (const dy of [-9, 0, 9]) {
        solid.box(x - s * 2 - 2.6, y + dy - 3, 101, x - s * 2 + 2.6, y + dy + 3, 106, '#30343f');
        solid.quad([x - s * 4.8, y + dy - 2.6, 101.4], [x - s * 4.8, y + dy + 2.6, 101.4], [x - s * 4.8, y + dy + 2.6, 105.6], [x - s * 4.8, y + dy - 2.6, 105.6], NONE, [1.25, 1.18, 0.96, 1]);
      }
      props.heap(x, y, 9, 8, 6);
      props.shade(x, y, 120, 2.2);
      tops.push([x, y, 110]);
    }
    for (let i = 0; i + 1 < tops.length; i++) {
      const [p, q] = [tops[i]!, tops[i + 1]!];
      for (let k = 0; k < 8; k++) {
        const at = (t: number): V => [x, p[1] + (q[1] - p[1]) * t, 110 - Math.sin(t * Math.PI) * 9];
        pipe(solid, [at(k / 8), at((k + 1) / 8)], 0.4, '#40384c', 3);
      }
    }
  }
}

/** Where the stands are on the right, from one end to the other, and how far out and up each row is. */
export const STANDS = [[116, 236], [690, 806]] as const;
export const ROWS = [[46, 5], [56, 11], [66, 17]] as const;
function stands(props: Props): void {
  const { solid } = props.all;
  for (const [y0, y1] of STANDS) {
    for (const [dx, z] of ROWS) {
      solid.box(SIDE + dx - 4, y0, z + 1.4, SIDE + dx + 4, y1, z + 3, '#c49868', Stuff.Wood);
      solid.box(SIDE + dx + 4, y0, z - 4, SIDE + dx + 6, y1, z - 2.6, '#a88060', Stuff.Wood);
      for (let y = y0; y <= y1; y += (y1 - y0) / 4) solid.box(SIDE + dx - 1.4, y - 1.2, -0.5, SIDE + dx + 1.4, y + 1.2, z + 1.4, '#7c5c44');
      props.heap(SIDE + dx, y0 + 10, 3.6, 9, 2, DAY.snow, solid, 1, z + 3);
    }
    for (const y of [y0 - 1, y1 + 1]) pipe(solid, [[SIDE + 42, y, 2], [SIDE + 70, y, 30]], 1.2, '#7c5c44', 5);
    pipe(solid, [[SIDE + 70, y0 - 1, 30], [SIDE + 70, y1 + 1, 30]], 1.2, '#7c5c44', 5);
  }
}

/** How far it is from the middle of the ice to the shore. The cabin has a point of land to itself. */
function shore(a: number): number {
  const oval = 1 / Math.hypot(Math.cos(a) / 660, Math.sin(a) / 900);
  const off = Math.atan2(Math.sin(a - POINT), Math.cos(a - POINT));
  return oval * (1 + Math.sin(a * 3 + 1) * 0.06 + Math.sin(a * 7 + 2) * 0.03 + Math.sin(a * 13) * 0.015) * (1 - 0.2 * Math.exp(-((off / 0.3) ** 2)));
}
const round = (a: number, r: number, z: number): V => [CENTER_X + Math.cos(a) * r, CENTER_Y + Math.sin(a) * r, z];

/** Mountains all the way round: rows of ragged faces climbing to a crest, rock below and snow above, lower where the sun goes down. */
function range(props: Props, roof: Mesh): void {
  const [steps, rows] = [168, 7];
  const [big, mid, small] = [bumps(41, 1), bumps(52, 0.34), bumps(63, 0.12)];
  const on = (f: (x: number, y: number) => number, a: number) => f(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9);
  const crest = (i: number) => {
    const a = (i / steps) * Math.PI * 2;
    const gap = Math.abs(Math.atan2(Math.sin(a - SUN), Math.cos(a - SUN)));
    // Sharp on top: the noise is folded over.
    const sharp = 1 - Math.abs(on(mid, a) * 2 - 1);
    return (150 + on(big, a) * 210 + sharp * 150 + on(small, a) * 70) * (0.42 + 0.58 * clamp((gap - 0.1) / 0.5, 0, 1));
  };
  const at = (i: number, k: number): V => {
    const n = i % steps;
    const t = k / rows;
    const wob = k && k < rows ? on(small, (n / steps) * 6.28 + k * 1.7) - 0.5 : 0;
    const a = ((i + wob * 0.9) / steps) * Math.PI * 2;
    return round(a, 1130 + t * 220 + wob * 26, -12 + crest(n) * (t ** 1.25 + wob * 0.16));
  };
  for (let i = 0; i < steps; i++) for (let k = 0; k < rows; k++) {
    const [p, q, r, s] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
    const high = (p[2] + r[2]) / 2 + (((i * 7 + k * 3) % 5) - 2) * 15;
    // Bare rock wherever it is too steep for the snow to hold, in gullies that run down from the crest.
    const gully = Math.sin(i * 1.9 + k * 0.5) + Math.sin(i * 0.83 - k * 0.3);
    const stone = high > 215 ? '#a0a4c0' : high > 120 ? '#888eae' : '#747ea2';
    const hex = high > 130 || gully > 0.7 ? '#fdf0ec' : high > 84 ? '#c0c2d8' : '#7888a8';
    props.face(roof, p, q, r, r, high > 60 && gully < -0.35 ? stone : hex, 1, true);
    props.face(roof, p, r, s, s, high > 60 && gully < 0.15 && k < rows - 1 ? stone : hex, 1, true);
  }
}

/** The ice of the lake itself: dark and wind-blown, with snow lying across it, cracks, and a way swept round for anybody who only wants to skate. */
function* lake(props: Props, rnd: () => number): Generator<void> {
  const { solid } = props.all;
  const flat = (a: V, b: V, c: V, d: V, hex: string, stuff: number = 1) => solid.quad(a, b, c, d, NONE, tint(hex, 1, stuff));
  const rim = edge(RINK.boards - 1, 60);
  for (let i = 0; i + 1 < rim.length; i++) {
    const [p, q] = [rim[i]!, rim[i + 1]!];
    let from = 0;
    for (const [to, near, far] of [[150, '#a4d0e4', '#98c8e0'], [520, '#98c8e0', '#88b8d8'], [1000, '#88b8d8', '#a0bcd8']] as const) {
      solid.quad([...out(p, from), -0.5], [...out(q, from), -0.5], [...out(q, to), -0.5], [...out(p, to), -0.5], NONE, tint(near, 1, Stuff.Lake), tint(far, 1, Stuff.Lake));
      from = to;
    }
  }
  yield;
  // Swept clear, wide enough for two holding hands.
  const loop = edge(-190, 40);
  for (let i = 0; i + 1 < loop.length; i++) {
    const [p, q] = [loop[i]!, loop[i + 1]!];
    const w = (s: Step) => 15 + Math.sin(s.along * 0.021) * 3;
    flat([...out(p, -w(p)), -0.4], [...out(q, -w(q)), -0.4], [...out(q, w(q)), -0.4], [...out(p, w(p)), -0.4], '#c8e6f2', Stuff.Lake);
    for (const s of [-1, 1]) {
      const [n, m] = [(k: Step) => s * w(k), (k: Step) => s * (w(k) + 5 + Math.sin(k.along * 0.13 + s) * 2)];
      props.face(solid, [...out(p, n(p)), -0.4], [...out(q, n(q)), -0.4], [...out(q, (n(q) + m(q)) / 2), 2], [...out(p, (n(p) + m(p)) / 2), 2], DAY.snow, Stuff.Snow, true);
      props.face(solid, [...out(p, (n(p) + m(p)) / 2), 2], [...out(q, (n(q) + m(q)) / 2), 2], [...out(q, m(q)), -0.4], [...out(p, m(p)), -0.4], DAY.snow, Stuff.Snow, true);
    }
  }
  yield;
  const away = (x: number, y: number) => Math.max(-x, x - SIDE, -y, y - TOP);
  // Snow in long low drifts, all lying the way the wind blows.
  for (let i = 0; i < 90; i++) {
    const [a, r] = [rnd() * Math.PI * 2, 0.34 + rnd() * 0.62];
    const [x, y] = round(a, shore(a) * r, 0);
    const size = 16 + rnd() * 50;
    if (away(x, y) < size + 42 || Math.abs(away(x, y) - 190) < size * 0.34 + 24) continue;
    props.heap(x, y, size, size * 0.34, 1.6 + rnd() * 3, '#f4f4fa');
  }
  for (const [x, y, rx, ry] of [[-56, 200, 20, 9], [SIDE + 60, 384, 18, 8], [-62, 770, 24, 9], [SIDE + 58, 560, 19, 7], [-58, 60, 22, 8], [SIDE + 62, 40, 24, 9], [130, -58, 30, 9], [350, -62, 34, 10]] as const) props.heap(x, y, rx, ry, 2.4, '#f4f4fa');
  yield;
  // Cracks, wandering off for miles.
  const crack = (x: number, y: number, way: number, long: number, wide: number) => {
    for (let k = 0; k < long; k++) {
      const turn = way + (rnd() - 0.5) * 0.7;
      const [nx, ny] = [x + Math.cos(turn) * 15, y + Math.sin(turn) * 15];
      if (Math.max(away(x, y), away(nx, ny)) > 2) {
        const [ox, oy] = [-Math.sin(turn) * wide, Math.cos(turn) * wide];
        flat([x - ox, y - oy, -0.36], [nx - ox, ny - oy, -0.36], [nx, ny, -0.36], [x, y, -0.36], '#f0fafc');
        flat([x, y, -0.36], [nx, ny, -0.36], [nx + ox, ny + oy, -0.36], [x + ox, y + oy, -0.36], '#78a8c8');
      }
      if (wide > 0.6 && rnd() < 0.1) crack(nx, ny, way + (rnd() < 0.5 ? 0.9 : -0.9), long * 0.3, wide * 0.6);
      [x, y] = [nx, ny];
      way += (rnd() - 0.5) * 0.3;
    }
  };
  for (const [x, y, way] of [[-28, 300, 2.9], [SIDE + 26, 640, 0.3], [-30, 700, 3.4], [SIDE + 28, 180, -0.4], [200, -30, -1.2], [90, TOP + 20, 1.9], [-40, 130, 3.9], [SIDE + 30, 850, 0.7]] as const) crack(x, y, way, 34, 1);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const [x, y] = round(a, shore(a) * (0.5 + rnd() * 0.4), 0);
    crack(x, y, rnd() * 7, 14 + rnd() * 20, 0.9);
  }
  yield;
  // Where two sheets have pushed against each other, blocks of blue ice stand on end.
  for (const [x0, y0, x1, y1] of [[-540, 180, -210, 30], [SIDE + 220, 860, SIDE + 560, 610], [-330, -330, 20, -400]] as const) for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const [x, y] = [x0 + (x1 - x0) * t + Math.sin(i * 1.9) * 9, y0 + (y1 - y0) * t + Math.cos(i * 1.3) * 9];
    props.cone(solid, x, y, -1, 9 + rnd() * 7, 7 + rnd() * 13, 1 + rnd() * 3, i % 3 ? '#a4dcec' : '#e4f4fa', { sides: 4, turn: rnd() * 3 });
  }
}

export function* buildPond(): Generator<void, ArenaMeshes> {
  const all = blankMeshes();
  const { solid, roof } = all;
  const rnd = scatter(3301);
  const props = new Props(all, rnd, DAY);
  layIce(all.ice);

  yield;
  // Low boards with no glass, propped up from behind, with what came off the ice piled against them.
  const inner = edge(RINK.boards, 13);
  const lump = bumps(12, 1);
  const low = (s: Step) => { const n = clamp(s.ny * 1.4, 0, 1); return n * n * (3 - 2 * n); };
  const last = inner.length - 1;
  const high = (s: Step) => 20 + (2 - 20) * low(s);
  const heights = inner.map((s, i) => (7 + lump((i % last) * 0.42, 3) * 8 + lump((i % last) * 1.3, 8) * 3) * (1 - low(s) * 0.86));
  const wide = inner.map((_, i) => 17 + lump((i % last) * 0.5, 40) * 15);
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [ra, rb] = [high(a), high(b)];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN - 3), rb], [...out(a, LEAN - 3), ra], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1 / BOARD_PARTS], WHITE);
    solid.quad([...out(a, LEAN - 3), ra], [...out(b, LEAN - 3), rb], [...out(b, LEAN + 1), rb], [...out(a, LEAN + 1), ra], NONE, tint(i % 8 ? '#3c8068' : '#34745c', 1));
    solid.quad([...out(a, LEAN + 1), -0.5], [...out(b, LEAN + 1), -0.5], [...out(b, LEAN + 1), rb], [...out(a, LEAN + 1), ra], NONE, tint('#a88460', 1, Stuff.Wood));
    if (i % 4 === 0 && ra > 8) {
      const [x, y] = out(a, LEAN + 2.4);
      solid.box(x - 1.4, y - 1.4, -0.5, x + 1.4, y + 1.4, ra, '#7c5c44');
    }
    if (cleared(a) && cleared(b)) return;
    const [ha, hb, wa, wb] = [heights[i]!, heights[i + 1]!, wide[i]!, wide[i + 1]!];
    const strip = (d0: number, u0: number, d1: number, u1: number) => props.face(solid,
      [...out(a, LEAN + 2 + wa * d0), ha * u0], [...out(b, LEAN + 2 + wb * d0), hb * u0], [...out(b, LEAN + 2 + wb * d1), u1 ? hb * u1 : -0.5], [...out(a, LEAN + 2 + wa * d1), u1 ? ha * u1 : -0.5], DAY.snow, Stuff.Snow, true);
    strip(0, 0.9, 0.3, 1);
    strip(0.3, 1, 0.62, 0.6);
    strip(0.62, 0.6, 1, 0);
  });
  layPanels(all.boards, LEAN - 3, 20);
  yield;
  for (const side of [0, 1] as const) buildNet(all, side, 'old');

  yield;
  yield* lake(props, rnd);
  // The shore: snow climbing out of the ice, woods standing on it, and mountains behind the woods.
  for (let i = 0; i < 120; i++) {
    const [a, b] = [(i / 120) * Math.PI * 2, ((i + 1) / 120) * Math.PI * 2];
    for (const [t0, z0, t1, z1] of [[1, -0.6, 1.03, 5], [1.03, 5, 1.2, 13], [1.2, 13, 2.1, 30]] as const) {
      props.face(solid, round(a, shore(a) * t0, z0), round(b, shore(b) * t0, z0), round(b, Math.min(1300, shore(b) * t1), z1), round(a, Math.min(1300, shore(a) * t1), z1), '#f4f2f8', Stuff.Snow, true);
    }
  }
  yield;
  const greens = ['#2c6450', '#347058', '#28584c', '#3c7458'];
  const plant = (x: number, y: number, tall: number, tiers = 5) => {
    props.spruce(y > TOP ? all.nearSteps : solid, x, y, tall, greens[Math.floor(rnd() * 4)]!, tiers);
    if (y < TOP) props.shade(x, y, tall * 1.1, tall * 0.13);
  };
  const yard = (x: number, y: number) => x > 318 && x < 540 && y > -450 && y < -200;
  for (let i = 0; i < 84; i++) {
    if (i % 12 === 11) yield;
    const a = rnd() * Math.PI * 2;
    const [x, y] = round(a, shore(a) * (1.05 + rnd() * 0.16), 0);
    if (!yard(x, y)) plant(x, y, 90 + rnd() * 90);
  }
  yield;
  for (let i = 0; i < 560; i++) {
    if (i % 120 === 119) yield;
    const a = (i / 560) * Math.PI * 2 + rnd() * 0.02;
    const r = rnd();
    const [x, y] = round(a, Math.min(1110, shore(a) * (1.16 + r * 0.3)), 0);
    if (!yard(x, y)) props.distant(roof, x, y, 80 + rnd() * 70 + r * 50, r > 0.55 ? '#4c7078' : r > 0.25 ? '#406864' : '#346054');
  }
  yield;
  // Two islands, with a few trees holding on to each.
  for (const [ix, iy, size] of [[-330, 250, 74], [SIDE + 350, 560, 88]] as const) {
    props.heap(ix, iy, size, size * 0.66, 12);
    for (const [dx, dy, tall] of [[-26, -8, 104], [2, 8, 132], [30, -4, 88], [14, -24, 112], [-42, 12, 64]] as const) plant(ix + dx, iy + dy, tall);
    props.rock(ix - size * 0.7, iy + size * 0.5, 14);
    props.rock(ix + size * 0.8, iy + size * 0.24, 10);
    props.bare(solid, ix + 50, iy + 14, 120, '#e8e4dc', true);
    yield;
  }
  for (const [x, y, tall] of [[318, -296, 170], [536, -300, 180], [556, -276, 140], [300, -330, 150]] as const) {
    props.bare(solid, x, y, tall, '#e8e4dc', true);
    props.shade(x, y, tall, 2.6);
  }
  // Young spruces stuck in the ice, to show the way after dark.
  for (const [x, y] of [[-76, -20], [-74, 210], [-78, 600], [SIDE + 78, 560], [SIDE + 76, 330], [SIDE + 78, 20], [90, -84], [396, -84], [352, -150], [-72, 860], [SIDE + 74, 880]] as const) plant(x, y, 30 + rnd() * 10, 4);
  for (const [x, y, n] of [[300, -236, 22], [560, -232, 18], [-270, 290, 16], [SIDE + 270, 600, 18]] as const) props.reeds(x, y, n);
  yield;
  lamps(props);
  stands(props);

  yield;
  // A dock, frozen in for the winter, with a canoe upside down beside it.
  const DX = 404;
  solid.box(DX, -290, 6, DX + 34, -150, 9, '#a88460', Stuff.Wood);
  for (const y of [-152, -196, -242, -286]) for (const x of [DX - 1, DX + 35]) {
    pipe(solid, [[x, y, -1], [x, y, 18]], 2.2, '#6c5040', 6);
    props.cone(solid, x, y, 18, 2.6, 20.5, 0.6, DAY.snow, { sides: 6 });
  }
  solid.box(DX + 3, -288, 9, DX + 31, -212, 10.4, '#fcfaf8', Stuff.Snow);
  pipe(solid, [[DX - 1, -152, 14], [DX - 1, -174, 11], [DX - 1, -196, 14], [DX - 1, -219, 11], [DX - 1, -242, 14]], 0.8, '#d8c8a0', 4);
  const [kx, ky] = [DX + 62, -196];
  for (let k = 0; k < 9; k++) {
    const half = (t: number) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) ** 0.6;
    const [t0, t1] = [k / 9, (k + 1) / 9];
    const at = (t: number, s: number): V => [kx + Math.cos(s) * 11 * half(t), ky - 36 + t * 72, 3 + Math.sin(s) * 11 * (0.4 + half(t) * 0.6)];
    for (let j = 0; j < 6; j++) {
      const [a, b] = [(j / 6) * Math.PI, ((j + 1) / 6) * Math.PI];
      props.face(solid, at(t0, a), at(t1, a), at(t1, b), at(t0, b), j === 2 || j === 3 ? '#fcfaf8' : k === 4 ? '#e8d0a0' : '#c84038', 1, true);
    }
  }
  props.shade(kx, ky, 26, 34, 0.7);

  yield;
  // A fire, with logs to sit on, a kettle, and wood to keep it going.
  const [fx, fy] = FIRE;
  props.heap(fx, fy, 19, 16, 1.2, '#8c8478', solid, 1);
  for (let i = 0; i < 11; i++) props.heap(fx + Math.cos(i * 0.571) * 12, fy + Math.sin(i * 0.571) * 11, 3.4, 3, 4.6, i % 2 ? '#8c94a0' : '#707884', solid, 1, -0.2);
  for (let i = 0; i < 6; i++) pipe(solid, [[fx + Math.cos(i * 1.05) * 8, fy + Math.sin(i * 1.05) * 7, 1.4], [fx - Math.cos(i * 1.05) * 1.4, fy - Math.sin(i * 1.05) * 1.4, 8 + (i % 2) * 2]], 1.5, (k) => (k ? '#20181c' : '#54382c'), 5);
  for (const dx of [-14, 14]) pipe(solid, [[fx + dx, fy, 0], [fx + dx * 0.1, fy, 26]], 0.7, '#5c4438', 4);
  pipe(solid, [[fx, fy, 25], [fx, fy, 20]], 0.3, '#30343f', 3);
  props.cone(solid, fx, fy, 14, 3.4, 19, 2.8, '#383c4c', { sides: 8 });
  const log = (x0: number, y0: number, x1: number, y1: number, r: number, z = r) => {
    pipe(solid, [[x0, y0, z], [x1, y1, z]], r, '#7c5c44', 8);
    for (const [x, y, d] of [[x0, y0, -1], [x1, y1, 1]] as const) {
      const [ux, uy] = x0 === x1 ? [0, d] : [d, 0];
      pipe(solid, [[x, y, z], [x + ux * 0.2, y + uy * 0.2, z]], r * 0.99, '#d8b888', 8);
      props.cone(solid, x + ux * 0.4, y + uy * 0.4, z - r * 0.5, 0, z, r * 0.5, '#d8b888', { sides: 5 });
    }
  };
  log(fx - 28, fy - 34, fx + 20, fy - 34, 4.8);
  log(fx - 34, fy - 22, fx - 34, fy + 22, 4.8);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - k; i++) log(fx - 54, fy + 26 + i * 5 + k * 2.5, fx - 38, fy + 26 + i * 5 + k * 2.5, 2.4, 2.4 + k * 4.4);
  yield;
  // A bench for each team, on snow trodden flat, with a rug over one end and something hot to drink.
  const trodden = (x0: number, x1: number, y0: number, y1: number) => solid.quad([x0, y1, 0.1], [x1, y1, 0.1], [x1, y0, 0.1], [x0, y0, 0.1], NONE, tint('#d0d8ea', 1, Stuff.Snow));
  trodden(-46, -10, CENTER_Y - 130, CENTER_Y + 130);
  for (const s of [-1, 1]) {
    const y = CENTER_Y + s * BENCHES.across;
    props.bench(-32, y, 114, '#b88c60', true);
    solid.box(-37.6, y + s * 50, 7, -26.4, y + s * 57, 7.8, s < 0 ? '#c83840' : '#3868b0');
    solid.box(-37.8, y + s * 50, 2.4, -37, y + s * 57, 7.8, s < 0 ? '#a82c38' : '#2c5490');
    props.cone(solid, -44, y + s * 46, 0, 3, 9, 2.6, '#3c7058', { sides: 8 });
    props.cone(solid, -44, y + s * 46, 9, 2, 11, 2, '#e8ecf4', { sides: 8 });
    // Spare sticks, pushed into the snow.
    for (let i = 0; i < 4; i++) pipe(solid, [[-45, y - 26 + i * 7, 0], [-47 - (i % 2), y - 25 + i * 7, 30], [-44, y - 24 + i * 7, 36]], 0.8, (k) => (k ? '#282c38' : '#d8a850'), 4);
  }
  // Where anyone sent off has to sit: a pen of branches each, and a lantern between them.
  trodden(SIDE + 10, SIDE + 48, CENTER_Y - 76, CENTER_Y + 76);
  for (const s of [-1, 1]) {
    const [y0, y1] = [CENTER_Y + s * 14, CENTER_Y + s * 72];
    log(SIDE + 33, CENTER_Y + s * 37 - 17, SIDE + 33, CENTER_Y + s * 37 + 17, 3.7);
    for (const z of [6, 12]) pipe(solid, [[SIDE + 16, y0, z], [SIDE + 46, y0, z + 1], [SIDE + 46, y1, z], [SIDE + 16, y1, z + 1]], 1.1, '#8c6444', 5);
    for (const [x, y] of [[SIDE + 16, y0], [SIDE + 46, y0], [SIDE + 46, (y0 + y1) / 2], [SIDE + 46, y1], [SIDE + 16, y1]] as const) {
      pipe(solid, [[x, y, -1], [x, y, 16]], 1.7, '#6c4c38', 6);
      props.cone(solid, x, y, 16, 2.1, 18, 0.5, DAY.snow, { sides: 6 });
    }
  }
  props.cone(solid, SIDE + 32, CENTER_Y, 0, 5.4, 7, 5, '#7c5c44', { sides: 9 });
  solid.box(SIDE + 30, CENTER_Y - 2, 7, SIDE + 34, CENTER_Y + 2, 12, '#ffd070');
  props.cone(solid, SIDE + 32, CENTER_Y, 12, 3.2, 14.6, 0.8, '#404450', { sides: 6 });
  sign(all, SIDE + 33, CENTER_Y - 80, 16, 64, 17, 2);

  yield;
  // A snowman, a hockey player like everybody else.
  const [mx, my] = [SIDE + 62, 300];
  for (const [z, r] of [[8, 11], [23, 8.4], [35, 6.4]] as const) {
    props.cone(solid, mx, my, z - r * 0.8, r * 0.62, z, r, '#fcfaf8', { sides: 11 });
    props.cone(solid, mx, my, z, r, z + r * 0.86, r * 0.42, '#fcfaf8', { sides: 11 });
  }
  props.shade(mx, my, 56, 9, 0.6);
  props.cone(solid, mx, my, 39, 6.8, 43, 6, '#c83038', { sides: 10 });
  props.cone(solid, mx, my, 43, 6, 47, 2, '#c83038', { sides: 10 });
  props.cone(solid, mx, my, 46.4, 2.2, 49.6, 1.4, '#ffffff', { sides: 6 });
  solid.box(mx - 9, my - 7, 28, mx + 9, my + 7, 31, '#285898');
  solid.box(mx + 3, my + 6.4, 14, mx + 7, my + 8, 28, '#285898');
  pipe(solid, [[mx, my + 5, 35.4], [mx, my + 12, 34.4]], 1.1, (_, k) => (k % 2 ? '#f08030' : '#e06c20'), 5);
  for (const dx of [-2.4, 2.4]) solid.box(mx + dx - 0.9, my + 5.4, 36.6, mx + dx + 0.9, my + 6.6, 38.4, '#181820');
  for (const z of [18, 22, 26]) solid.box(mx - 0.9, my + 7.6, z, mx + 0.9, my + 9, z + 1.6, '#181820');
  pipe(solid, [[mx - 8, my, 25], [mx - 19, my + 3, 33], [mx - 23, my + 4, 39]], 0.7, '#5c4438', 4);
  pipe(solid, [[mx + 8, my, 25], [mx + 15, my + 4, 24]], 0.7, '#5c4438', 4);
  pipe(solid, [[mx + 15, my + 4, 48], [mx + 14, my + 4, 3], [mx + 25, my + 6, 0.8]], 1, (i) => (i ? '#202028' : '#d8a850'), 5);

  yield;
  // A sledge, bags, shovels, boots in a row, and a crate of pucks.
  for (const x of [-79, -58]) pipe(solid, [[x, 560, 1], [x, 512, 1], [x, 504, 6]], 0.9, '#a0a8b8', 4);
  for (let i = 0; i < 5; i++) solid.box(-79 + i * 4.6, 510, 4, -75 + i * 4.6, 556, 5.4, i % 2 ? '#c84040' : '#d85850', Stuff.Wood);
  pipe(solid, [[-79, 508, 5], [-68, 488, 1], [-58, 508, 5]], 0.4, '#e8d8a0', 3);
  props.bag(-64, 420, '#285898');
  props.bag(-60, 442, '#303848', false);
  props.bag(SIDE + 62, 606, '#a03038');
  props.bag(SIDE + 64, 112, '#2c6450', false);
  props.shovel(SIDE + 54, 640, '#3868b0');
  props.shovel(-50, 690, '#c83040');
  props.shovel(204, -40, '#e0a030');
  for (let i = 0; i < 5; i++) for (const d of [0, 4]) {
    const [bx, by] = [SIDE + 46 + (i % 2) * 2, 560 + i * 9 + d - 12];
    solid.box(bx - 3, by - 1.4, 0, bx + 3, by + 1.4, 3, ['#6c4428', '#282c38', '#a86c38', '#c83040', '#3c5c40'][i]!);
    solid.box(bx + 0.6, by - 1.4, 3, bx + 3, by + 1.4, 8, ['#8c5c38', '#3c4050', '#c08850', '#d85058', '#50785c'][i]!);
  }
  solid.box(-60, 770, 0, -44, 784, 8, '#b08850', Stuff.Wood);
  for (let i = 0; i < 9; i++) props.cone(solid, -57 + (i % 3) * 5, 773 + Math.floor(i / 3) * 4, 8, 2.4, 9.6, 2.4, '#20222c', { sides: 7 });
  sign(all, 330, -50, 12, 62, 15, 0);
  yield;
  // Ways down to the ice.
  props.steps(380, -270, -110, 190, 22, '#c4cce4');
  props.steps(-120, 690, 70, -40, 9, '#c4cce4');
  props.steps(10, -170, 60, 110, 13, '#c4cce4');

  yield;
  // A fisherman's hut, out on the far ice, with a stovepipe and a flag on the line.
  const [hx, hy] = [-46, -210];
  solid.box(hx - 34, hy - 28, 3, hx + 34, hy + 28, 40, '#b84440', Stuff.Wood);
  props.roof(solid, hx - 34, hy - 28, hx + 34, hy + 28, 40, 58, 'y', DAY.snow, '#b84440', { over: 6, siding: Stuff.Wood });
  for (const x of [hx - 28, hx + 28]) solid.box(x - 3, hy - 32, 0, x + 3, hy + 38, 3, '#7c5c44');
  solid.box(hx - 22, hy + 28, 4, hx - 4, hy + 29, 34, '#f0e8d8', Stuff.Wood);
  solid.box(hx - 7, hy + 29, 17, hx - 5.4, hy + 30.4, 20, '#30343f');
  solid.box(hx + 6, hy + 28, 16, hx + 24, hy + 29, 31, '#f4f0e8');
  solid.box(hx + 8, hy + 29, 18, hx + 22, hy + 29.6, 29, '#ffcc70');
  solid.box(hx + 14.4, hy + 29.6, 18, hx + 15.6, hy + 30, 29, '#f4f0e8');
  pipe(solid, [[STOVE[0], STOVE[1], 44], [STOVE[0], STOVE[1], 62]], 2.2, '#404450', 6);
  props.shade(hx, hy, 70, 38, 0.9);
  props.cone(solid, hx + 58, hy + 34, -0.38, 6, -0.3, 6, '#28485c', { sides: 9 });
  props.cone(solid, hx + 58, hy + 34, -0.36, 6, -0.28, 0, '#28485c', { sides: 9 });
  pipe(solid, [[hx + 66, hy + 36, 0], [hx + 60, hy + 34, 15]], 0.5, '#c89448', 4);
  solid.box(hx + 56, hy + 33.6, 12, hx + 60, hy + 34.4, 15, '#f06030');
  solid.box(hx + 70, hy + 26, 0, hx + 80, hy + 34, 9, '#e8e8f0');

  yield;
  // Somebody drove. The truck still has its lights on.
  const [tx, ty] = [-134, 660];
  solid.box(tx - 17, ty - 44, 8, tx + 17, ty + 42, 21, '#3c7888');
  solid.box(tx - 15.5, ty - 16, 21, tx + 15.5, ty + 10, 36, '#3c7888');
  solid.box(tx - 14, ty + 9.6, 23, tx + 14, ty + 10.6, 34, '#a8d4e8');
  for (const s of [-1, 1]) solid.box(tx + s * 15.6 - 0.4, ty - 12, 24, tx + s * 15.6 + 0.4, ty + 6, 34, '#90bcd4');
  solid.box(tx - 16, ty - 17, 36, tx + 16, ty + 11, 39, DAY.snow);
  solid.box(tx - 17.2, ty + 14, 21, tx + 17.2, ty + 41, 22.6, DAY.snow);
  for (const [x0, x1] of [[-17, -14.4], [14.4, 17]] as const) solid.box(tx + x0, ty - 44, 21, tx + x1, ty - 16, 25, '#447f90');
  solid.box(tx - 18, ty + 42, 8, tx + 18, ty + 45, 12.5, '#c8ccd8');
  for (const s of [-1, 1]) {
    solid.box(tx + s * 12 - 3, ty + 42, 14, tx + s * 12 + 3, ty + 43, 18.6, '#fff4c0');
    for (const y of [ty - 30, ty + 28]) {
      pipe(solid, [[tx + s * 13, y, 7.4], [tx + s * 18.4, y, 7.4]], 7.4, '#20222c', 10);
      pipe(solid, [[tx + s * 18.4, y, 7.4], [tx + s * 18.9, y, 7.4]], 4, '#c8ccd8', 8);
    }
  }
  solid.box(tx - 10, ty - 42, 21, tx + 6, ty - 22, 28, '#a86c38');
  for (let i = 0; i < 4; i++) pipe(solid, [[tx - 8 + i * 5, ty - 40, 24], [tx - 6 + i * 5, ty - 14, 40]], 0.8, '#d8a850', 4);
  props.shade(tx, ty, 58, 30, 0.8);

  yield;
  // Down on the ice there is a sky with the sun low in it, mountains, and hills covered in trees.
  const bands: readonly (readonly [number, string])[] = [[-20, '#ffe4b0'], [90, '#ffd8a8'], [210, '#fcc4a4'], [350, '#ecb8b8'], [520, '#b8b4d8'], [780, '#80a4dc'], [1300, '#4c80c8']];
  for (let i = 0; i + 1 < bands.length; i++) horizon(roof, 1440, 40, () => bands[i]![0], () => bands[i + 1]![0], tint(bands[i]![1], 1), tint(bands[i + 1]![1], 1));
  const disc = (r: number, hex: string, near: number) => {
    const [ox, oy] = [-Math.sin(SUN), Math.cos(SUN)];
    const [cx, cy] = [CENTER_X + Math.cos(SUN) * (1430 - near), CENTER_Y + Math.sin(SUN) * (1430 - near)];
    for (let k = -8; k < 8; k++) {
      const half = Math.sqrt(Math.max(0, 1 - ((k + 0.5) / 8) ** 2)) * r;
      const [z0, z1] = [262 + (k / 8) * r, 262 + ((k + 1) / 8) * r + 0.4];
      roof.quad([cx - ox * half, cy - oy * half, z0], [cx + ox * half, cy + oy * half, z0], [cx + ox * half, cy + oy * half, z1], [cx - ox * half, cy - oy * half, z1], NONE, tint(hex, 1));
    }
  };
  disc(104, '#ffdcac', 0);
  disc(66, '#ffe8bc', 4);
  disc(36, '#fffae4', 8);
  for (const [a, z, w] of [[SUN - 0.5, 330, 150], [SUN + 0.36, 390, 190], [SUN + 0.82, 300, 160], [SUN + 1.4, 430, 200], [SUN - 1.1, 440, 170], [SUN + 2.2, 340, 200], [SUN + 3.1, 420, 180], [SUN + 4, 330, 190]] as const) props.cloud(a, z, w, '#fce8dc', '#f0a890');
  range(props, roof);
  yield;
  horizon(roof, 1118, 220, () => -20, ridge(31, 40, 30), tint('#5c808c', 1), tint('#4c747c', 1));

  yield;
  // The cabin on the shore: logs, a porch, a lamp in the window, and somebody's supper on.
  const [cx, cy] = [420, -350];
  solid.box(cx - 62, cy - 42, 0, cx + 62, cy + 30, 56, '#94684a', Stuff.Logs);
  props.roof(solid, cx - 62, cy - 42, cx + 62, cy + 62, 58, 104, 'x', DAY.snow, '#84583c', { over: 9, siding: Stuff.Logs, thick: 5 });
  for (const x of [cx - 62, cx + 62]) for (const y of [cy - 42, cy + 30]) solid.box(x - 4, y - 4, 0, x + 4, y + 4, 56, '#7c5438', Stuff.Logs);
  solid.box(cx - 66, cy + 30, 0, cx + 66, cy + 64, 8, '#a88460', Stuff.Wood);
  for (const x of [cx - 62, cx - 20, cx + 20, cx + 62]) pipe(solid, [[x, cy + 60, 8], [x, cy + 60, 56]], 2.4, '#7c5438', 6);
  for (const [x0, x1] of [[cx - 62, cx - 20], [cx + 20, cx + 62]] as const) {
    for (const z of [16, 25]) pipe(solid, [[x0, cy + 60, z], [x1, cy + 60, z]], 1.3, '#94684a', 5);
    solid.box(x0, cy + 58.6, 26, x1, cy + 61.4, 27.6, DAY.snow);
  }
  for (let i = 0; i < 3; i++) solid.box(cx - 15, cy + 64 + i * 5, 0, cx + 15, cy + 69 + i * 5, 7 - i * 2.2, '#a88460', Stuff.Wood);
  for (const x of [cx - 50, cx + 20]) {
    solid.box(x, cy + 30, 20, x + 30, cy + 31.4, 44, '#f4f0e8');
    solid.box(x + 2.4, cy + 31.4, 22.4, x + 27.6, cy + 32, 41.6, '#ffc868');
    solid.box(x + 2.4, cy + 32, 22.4, x + 8, cy + 32.4, 41.6, '#c84848');
    solid.box(x + 22, cy + 32, 22.4, x + 27.6, cy + 32.4, 41.6, '#c84848');
    solid.box(x + 14.2, cy + 32, 22.4, x + 15.8, cy + 32.6, 41.6, '#f4f0e8');
    solid.box(x + 2.4, cy + 32, 31.4, x + 27.6, cy + 32.6, 33, '#f4f0e8');
  }
  solid.box(cx - 10, cy + 30, 8, cx + 10, cy + 31.6, 44, '#3c7060', Stuff.Wood);
  solid.box(cx + 5, cy + 31.6, 24, cx + 7, cy + 33, 26.4, '#e8c050');
  props.cone(solid, cx, cy + 33, 32, 5.4, 35, 5.4, '#2c6450', { sides: 9 });
  yield;
  // Snowshoes by the door and wood under the eaves.
  for (const s of [-1, 1]) pipe(solid, [[cx + 15 + s * 1.5, cy + 33, 22], [cx + 13 + s * 3, cy + 33, 32], [cx + 16 + s * 2, cy + 33, 41]], 0.8, '#c89448', 4);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 8 - k; i++) pipe(solid, [[cx + 72, cy - 30 + i * 6 + k * 3, 3 + k * 5.2], [cx + 88, cy - 30 + i * 6 + k * 3, 3 + k * 5.2]], 2.9, (_, n) => (n % 3 ? '#a07850' : '#8c6448'), 6);
  solid.box(CHIMNEY[0] - 9, CHIMNEY[1] - 9, 0, CHIMNEY[0] + 9, CHIMNEY[1] + 9, 126, '#948c88', Stuff.Concrete);
  solid.box(CHIMNEY[0] - 11, CHIMNEY[1] - 11, 126, CHIMNEY[0] + 11, CHIMNEY[1] + 11, 131, '#7c7470', Stuff.Concrete);
  props.shade(cx, cy, 130, 66, 0.9);
  yield;
  // Geese, going the right way.
  for (let i = -4; i <= 4; i++) {
    const [gx, gy, gz] = [260 + i * 15, -900 - Math.abs(i) * 16, 392 - Math.abs(i) * 5];
    for (const s of [-1, 1]) roof.quad([gx, gy, gz], [gx, gy, gz + 2.2], [gx + s * 8, gy, gz + 5.4 + (i % 2)], [gx + s * 8, gy, gz + 4.4 + (i % 2)], NONE, tint('#40384c', 1));
  }
  return all;
}

