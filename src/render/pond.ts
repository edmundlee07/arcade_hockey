import { BENCHES, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import { BOARD_FINE, BOARD_WIDE, blankMeshes, bumps, edge, LEAN, scatter, Stuff, tint } from './arena';
import type { ArenaMeshes, Step, V } from './arena';
import { buildNet, pipe } from './net';
import { brushed, cleared, horizon, layIce, NONE, out, Props, ridge, Sheet, SIDE, sign, TOP, WHITE } from './scenery';
import type { Daylight } from './scenery';
import { makeCanvas } from './text';

/** A frozen lake, late on a clear afternoon, with the sun going down behind the hills. */

/** Where the fire is, the cabin's chimney, and the ice fisher's stove. */
export const FIRE = [-84, 330] as const;
export const CHIMNEY = [452, -372, 150] as const;
export const STOVE = [-20, -196, 64] as const;
/** Which way the sun is, round the horizon. */
const SUN = -Math.PI / 2 - 0.42;

const DAY: Daylight = {
  from: [-0.62, -0.42, 0.55], lit: [1.1, 1.01, 0.9], dim: [0.62, 0.7, 0.92],
  snow: '#fcfaf8', shadow: '#b4c4e4',
};

/** Ice that froze slowly: dark where it is deep, with cracks, bubbles, and lanes where somebody has shovelled. */
export function* paintLake(): Generator<void, HTMLCanvasElement> {
  const sheet = new Sheet();
  const rnd = scatter(1207);
  const { pack } = Sheet;
  const shades = ['#6ca0c0', '#7cb0cc', '#8cbed6', '#9ccade', '#acd6e6', '#bce0ec'].map(pack);
  const [snow, soft, thin] = ['#f8faff', '#e0ecf6', '#c8e0ee'].map(pack) as [number, number, number];
  const [deep, fine, drift, wide] = [bumps(3, 96), bumps(8, 17), bumps(5, 52), bumps(14, 210)];
  yield* sheet.each((x, y, gap, odd) => {
    // Swept into the banks, but never quite all of it.
    const rim = gap - drift(x, y) * 15;
    if (rim < 1 || (rim < 6 && odd)) return snow;
    if (rim < 12 && odd) return soft;
    // Each pass of the shovel leaves a line of crumbs down one side.
    const lane = x + (drift(3, y * 0.7) - 0.5) * 44 + y * 0.12;
    const edge = Math.abs((lane % 61) - 30.5);
    const crumbs = fine(x * 1.6, y * 0.7);
    if (edge < 0.8 && crumbs > 0.6) return odd ? snow : soft;
    if (edge < 2.4 && crumbs > 0.5 && odd) return thin;
    // Powder the wind has laid over the top.
    const blown = drift(x * 0.7 + 300, y) + fine(x, y) * 0.3;
    if (blown > 1.08) return odd ? snow : soft;
    if (blown > 1.01 && odd) return soft;
    const v = deep(x, y) * 0.5 + wide(x, y) * 0.3 + fine(x, y) * 0.2 + (rnd() - 0.5) * 0.12;
    // Paler down the middle of a lane, where the blade scraped it.
    if (edge < 20 && (x * 3 + Math.floor(y * 0.5)) % 23 === 0 && rnd() < 0.5) return thin;
    return shades[Math.floor(clamp((v - 0.2) / 0.58, 0, 0.999) * shades.length)]!;
  });
  const [light, dark, bright] = ['#d8eef8', '#5488a8', '#ffffff'].map(pack) as [number, number, number];
  // Deep cracks: a bright edge, a pale wall going down into the dark, and hair lines off them.
  for (let i = 0; i < 9; i++) {
    if (i % 3 === 2) yield;
    let [x, y, way] = [rnd() * SIDE, rnd() * TOP, rnd() * 7];
    const long = 180 + rnd() * 260;
    const [px, py] = [Math.cos(way + 1.57), Math.sin(way + 1.57)];
    for (let k = 0; k < long; k++) {
      way += (rnd() - 0.5) * 0.24;
      x += Math.cos(way);
      y += Math.sin(way);
      const wall = 3 + fine(x, y) * 6;
      for (let d = 1; d < wall; d++) if (rnd() < 0.75 - d / wall * 0.6) sheet.dot(x + px * d, y + py * d, light);
      sheet.dot(x, y, bright);
      sheet.dot(x + 1, y, bright);
      sheet.dot(x - px * 1.4, y - py * 1.4, dark);
      if (rnd() < 0.02) sheet.crack(rnd, x, y, way + (rnd() < 0.5 ? 1 : -1), 20 + rnd() * 60, light, dark);
    }
  }
  yield;
  for (let i = 0; i < 16; i++) sheet.crack(rnd, rnd() * SIDE, rnd() * TOP, rnd() * 7, 60 + rnd() * 150, light, dark);
  // Bubbles caught on their way up, in stacks.
  for (let i = 0; i < 46; i++) {
    const [x, y] = [rnd() * SIDE, rnd() * TOP];
    for (let k = 0; k < 7; k++) {
      const [bx, by, r] = [x + (rnd() - 0.5) * 22, y + (rnd() - 0.5) * 22, 0.6 + rnd() * 2.2];
      for (let a = 0; a < 8; a++) sheet.dot(bx + Math.cos(a) * r, by + Math.sin(a) * r, a % 3 ? light : bright);
    }
  }
  yield;
  brushed(sheet, ['#c05068', '#cc6478'], ['#78a8dc', '#84b2e0'], bumps(11, 9));
  // Somebody marked the middle too, and wrote their names.
  sheet.fill(CENTER_X - 8, CENTER_Y - 8, CENTER_X + 8, CENTER_Y + 8, ['#c04c64', '#d06478'], (x, y) => Math.hypot(x - CENTER_X, y - CENTER_Y) < 5.5);
  sheet.done();
  sheet.words('SAM + JO', CENTER_Y + 150, '#f8fcff', 2, 0.6);
  return sheet.canvas;
}

/** Snow thrown up out of the way with shovels, over many mornings. */
export function* paintBank(): Generator<void, HTMLCanvasElement> {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_FINE);
  const rnd = scatter(88);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  };
  const [W, H] = [canvas.width, canvas.height];
  const [lump, small] = [bumps(6, 34), bumps(7, 9)];
  const shades = ['#8ca4d0', '#a0b8dc', '#b8cce8', '#d0dff0', '#e8f0f8', '#fcfaf6', '#fff4e4'];
  for (let x = 0; x < W; x += 2) {
    if (x % 256 === 254) yield;
    // The picture meets itself at the ends.
    const join = Math.min(1, Math.min(x, W - x) / 60);
    for (let y = 0; y < H; y += 2) {
      // Lumps catch the light on their upper left, and hold blue shade below.
      const at = (u: number, v: number) => lump(u, v * 1.4) * 0.8 + small(u, v) * 0.35;
      const slope = (at(x + 3, y + 4) - at(x - 3, y - 4)) * join;
      const v = 0.94 - (y / H) * 0.5 - slope * 1.3 + (small(x * 2, y * 2) - 0.5) * 0.1 * join;
      box(x, y, 2, 2, shades[Math.floor(clamp(v, 0, 0.999) * 7)]!);
    }
  }
  // Flat cuts from the blade of a shovel.
  for (let i = 0; i < 80; i++) {
    const [x, y, w] = [rnd() * (W - 60), 8 + rnd() * 34, 14 + rnd() * 24];
    for (let k = 0; k < 8; k++) box(x + k, y + k, w, 1, k ? 'rgba(255, 252, 246, 0.42)' : '#98b0d8');
    box(x + 8, y + 8, w, 1, '#8098c8');
    box(x + w, y, 1, 8, '#a8bce0');
  }
  // Pucks that went in and never came out, twigs, and one lost mitten.
  for (let i = 0; i < 18; i++) {
    const [x, y] = [rnd() * W, 24 + rnd() * 24];
    box(x, y, 5, 3, '#242a38');
    box(x, y, 5, 1, '#505a70');
  }
  for (let i = 0; i < 40; i++) box(rnd() * W, 6 + rnd() * 38, 1, 3 + rnd() * 5, '#786050');
  for (const [x, c] of [[420, '#c83040'], [1530, '#3878b8']] as const) {
    box(x, 18, 8, 9, c);
    box(x + 8, 21, 3, 4, c);
    box(x, 27, 8, 3, '#f0f0f0');
  }
  box(0, H - 5, W, 2, '#7894c4');
  box(0, H - 3, W, 3, '#f8fcff');
  return canvas;
}

export function* buildPond(): Generator<void, ArenaMeshes> {
  const all = blankMeshes();
  const { solid, roof } = all;
  const rnd = scatter(3301);
  const props = new Props(all, rnd, DAY);
  layIce(all.ice);
  props.ground('#f0f0f8', '#e4dce8');

  yield;
  // Snowbanks: a cut face towards the ice, a round top, and a long slope down behind.
  const inner = edge(RINK.boards, 13);
  const lump = bumps(12, 1);
  const low = (s: Step) => { const n = clamp(s.ny * 1.4, 0, 1); return n * n * (3 - 2 * n); };
  const last = inner.length - 1;
  const heights = inner.map((s, i) => {
    const n = lump((i % last) * 0.42, 3) * 0.75 + lump((i % last) * 1.3, 8) * 0.35;
    // Dug out for the benches, but for a lip that stops the puck.
    return cleared(s) ? 8 + n * 2 : (15 + n * 13) * (1 - low(s) * 0.82);
  });
  const lean = inner.map((s, i) => cleared(s) ? LEAN - 5 : LEAN - 3 + lump((i % last) * 0.6, 20) * 7);
  const wide = inner.map((s, i) => cleared(s) ? 7 : 34 + lump((i % last) * 0.5, 40) * 26);
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [ha, hb, la, lb, wa, wb] = [heights[i]!, heights[i + 1]!, lean[i]!, lean[i + 1]!, wide[i]!, wide[i + 1]!];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, lb), hb], [...out(a, la), ha], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1], WHITE);
    const strip = (d0: number, u0: number, d1: number, u1: number) => props.face(solid,
      [...out(a, la + wa * d0), ha * u0], [...out(b, lb + wb * d0), hb * u0], [...out(b, lb + wb * d1), hb * u1 - (u1 ? 0 : 0.4)], [...out(a, la + wa * d1), ha * u1 - (u1 ? 0 : 0.4)], DAY.snow, Stuff.Snow, true);
    strip(0, 1, 0.18, 1.12);
    strip(0.18, 1.12, 0.45, 0.8);
    strip(0.45, 0.8, 0.75, 0.3);
    strip(0.75, 0.3, 1, 0);
  });
  yield;
  for (const side of [0, 1] as const) buildNet(all, side, 'old');

  yield;
  // Trees all round, thinning out by the ice. Those in front are low, to see over.
  const greens = ['#2c6450', '#347058', '#28584c', '#3c7458'];
  const plant = (x: number, y: number, tall: number, tiers = 6) => {
    props.spruce(y > TOP ? all.nearSteps : solid, x, y, tall, greens[Math.floor(rnd() * 4)]!, tiers);
    if (y < TOP) props.shade(x, y, tall * 1.25, tall * 0.13);
  };
  const free = (x: number, y: number) => !(x > -70 && x < 210 && y < 0) && !(x > 330 && x < 520 && y < 0 && y > -470) && !(y > 210 && y < 420 && x < 0) && !(x > SIDE && y > 380 && y < 560) && !(x < -90 && y > 600 && y < 760);
  for (let i = 0; i < 66; i++) {
    if (i % 12 === 11) yield;
    const [a, r] = [rnd() * Math.PI * 2, rnd()];
    const [x, y] = [CENTER_X + Math.cos(a) * (400 + r * 330), CENTER_Y + Math.sin(a) * (670 + r * 300)];
    if (free(x, y)) plant(x, y, 100 + rnd() * 110, 5);
  }
  yield;
  // Thick forest behind them, on ground that climbs.
  for (let i = 0; i < 620; i++) {
    if (i % 120 === 119) yield;
    const [a, r] = [(i / 620) * Math.PI * 2 + rnd() * 0.02, rnd()];
    const [x, y] = [CENTER_X + Math.cos(a) * (760 + r * 200), CENTER_Y + Math.sin(a) * (960 + r * 80)];
    props.distant(roof, x, y, 90 + rnd() * 80 + r * 50, r > 0.55 ? '#4c7078' : r > 0.25 ? '#406864' : '#346054');
  }
  yield;
  // The ones that can be seen from above, just past the banks.
  for (let y = -30; y < TOP; y += 66) for (const side of [-1, 1]) {
    const at = y + (rnd() - 0.5) * 40;
    const x = side < 0 ? -104 - rnd() * 60 : SIDE + 104 + rnd() * 60;
    if (free(x, at)) plant(x, at, 66 + rnd() * 56, 5);
  }
  yield;
  // Young ones right behind the snow, birches, and boulders.
  for (const [x, y, tall] of [[-72, 40, 44], [-78, 98, 58], [-70, 196, 38], [-76, 588, 50], [SIDE + 74, 64, 56], [SIDE + 78, 150, 42], [SIDE + 72, 214, 50], [SIDE + 78, 410, 42], [SIDE + 82, 812, 46], [SIDE + 76, 880, 58], [-80, 830, 52]] as const) plant(x, y, tall, 5);
  for (const [x, y, tall] of [[-120, 10, 170], [-138, 34, 140], [SIDE + 128, 250, 180], [SIDE + 146, 272, 150], [SIDE + 118, 640, 170], [-132, 468, 160], [232, -150, 170], [252, -164, 140], [-30, -110, 150]] as const) {
    props.bare(solid, x, y, tall, '#e8e4dc', true);
    props.shade(x, y, tall, 2.6);
    yield;
  }
  yield;
  for (const [x, y, size] of [[-58, 150, 12], [-70, 164, 8], [SIDE + 66, 480, 13], [SIDE + 80, 494, 8], [SIDE + 60, 20, 11], [40, -72, 12], [22, -80, 8], [310, -80, 12], [330, -72, 7], [-62, 720, 10]] as const) props.rock(x, y, size);
  yield;
  for (const [x, y, n] of [[-52, 120, 16], [SIDE + 54, 190, 18], [210, -62, 22], [232, -58, 14], [SIDE + 62, 528, 14], [-60, 606, 16], [30, -52, 14], [440, -58, 16], [SIDE + 52, 740, 16], [-50, 860, 16]] as const) props.reeds(x, y, n);
  for (let i = 0; i < 40; i++) {
    const [a, r] = [rnd() * Math.PI * 2, 1 + rnd() * 0.5];
    props.heap(CENTER_X + Math.cos(a) * 390 * r, CENTER_Y + Math.sin(a) * 620 * r, 40 + rnd() * 50, 26 + rnd() * 30, 4 + rnd() * 9);
  }

  yield;
  // A dock, frozen in for the winter, with a canoe upside down beside it.
  solid.box(92, -190, 6, 126, -44, 9, '#a88460', Stuff.Wood);
  for (const y of [-46, -96, -146, -186]) for (const x of [91, 127]) {
    pipe(solid, [[x, y, -1], [x, y, 18]], 2.2, '#6c5040', 6);
    props.cone(solid, x, y, 18, 2.6, 20.5, 0.6, DAY.snow, { sides: 6 });
  }
  solid.box(95, -188, 9, 123, -112, 10.4, '#fcfaf8', Stuff.Snow);
  pipe(solid, [[91, -46, 14], [91, -71, 11], [91, -96, 14], [91, -121, 11], [91, -146, 14]], 0.8, '#d8c8a0', 4);
  const [kx, ky] = [156, -84];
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
  props.shovel(204, -46, '#e0a030');
  for (let i = 0; i < 5; i++) for (const d of [0, 4]) {
    const [bx, by] = [SIDE + 46 + (i % 2) * 2, 560 + i * 9 + d - 12];
    solid.box(bx - 3, by - 1.4, 0, bx + 3, by + 1.4, 3, ['#6c4428', '#282c38', '#a86c38', '#c83040', '#3c5c40'][i]!);
    solid.box(bx + 0.6, by - 1.4, 3, bx + 3, by + 1.4, 8, ['#8c5c38', '#3c4050', '#c08850', '#d85058', '#50785c'][i]!);
  }
  solid.box(-60, 770, 0, -44, 784, 8, '#b08850', Stuff.Wood);
  for (let i = 0; i < 9; i++) props.cone(solid, -57 + (i % 3) * 5, 773 + Math.floor(i / 3) * 4, 8, 2.4, 9.6, 2.4, '#20222c', { sides: 7 });
  sign(all, 330, -66, 12, 62, 15, 0);
  sign(all, SIDE + 72, 760, 12, 50, 12.5, 1);
  yield;
  // Ways down to the ice.
  props.steps(400, -290, -160, 225, 28, '#c4cce4');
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
  for (let i = 0; i < 19; i++) {
    const a = (i / 19) * Math.PI * 2 + rnd() * 0.12;
    // A gap for the sun to go down in.
    const gap = Math.abs(Math.atan2(Math.sin(a - SUN), Math.cos(a - SUN)));
    props.peak(CENTER_X + Math.cos(a) * 1250, CENTER_Y + Math.sin(a) * 1250, 190 + rnd() * 90, (170 + rnd() * 170) * (gap < 0.35 ? 0.55 : 1), '#8c98b8', '#fcece8');
  }
  horizon(roof, 1130, 200, () => -20, ridge(15, 92, 40), tint('#90a0b8', 1), tint('#6c88a0', 1));
  horizon(roof, 1050, 220, () => -20, ridge(31, 56, 42), tint('#5c808c', 1), tint('#4c747c', 1));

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

