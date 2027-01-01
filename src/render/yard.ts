import { BENCHES, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import { BOARD_FINE, BOARD_PARTS, BOARD_WIDE, blankMeshes, bumps, edge, layPanels, LEAN, markRink, paintPanel, scatter, Stuff, tint } from './arena';
import type { ArenaMeshes, Color, Mesh, Step, V } from './arena';
import { rgb } from './figure';
import { buildNet, pipe } from './net';
import { BULB_HUES, cleared, horizon, layIce, NONE, out, Props, Sheet, SIDE, sign, TOP, WHITE } from './scenery';
import type { Daylight } from './scenery';
import { drawText, makeCanvas, textWidth } from './text';

/** Somebody's back yard after supper, with every light they own plugged in. */

const DAY: Daylight = {
  from: [0.45, 0.35, 0.8], lit: [0.98, 1.0, 1.1], dim: [0.5, 0.52, 0.8],
  snow: '#dce6fc', shadow: '#46548c',
};
/** What a lit window or a bulb looks like: brighter than white paper. */
const GLOW: Color = [1.25, 1.0, 0.58, 1];
const DUSKY: Color = [1.12, 0.7, 0.34, 1];
/** Lamps clamped to stands at the corners, and where the house smokes. */
export const WORK_LAMPS: readonly V[] = [[-26, 100, 74], [SIDE + 26, 100, 74], [-26, 760, 74], [SIDE + 26, 760, 74]];
export const YARD_SMOKE = [372, -214, 262] as const;

/** Flooded with a garden hose, one cold night after another, and lit by whatever was in the garage. */
export function* paintYardIce(): Generator<void, HTMLCanvasElement> {
  const sheet = new Sheet();
  const rnd = scatter(77);
  const { pack } = Sheet;
  const cold = ['#8898d0', '#94a4d8', '#a0b0e0', '#aebce8', '#bccaf0'].map(pack);
  const warm = ['#b8a8c4', '#ccb8c0', '#dcc8b8', '#ead6b8', '#f4e2c0'].map(pack);
  const [snow, soft] = ['#dce4f8', '#b8c4e4'].map(pack) as [number, number];
  const [deep, fine] = [bumps(21, 70), bumps(4, 13)];
  /** The lamps on the four corner posts, and the bulbs along the sides. */
  const lamps = [[70, 150], [SIDE - 70, 150], [70, TOP - 150], [SIDE - 70, TOP - 150], [CENTER_X, CENTER_Y]] as const;
  yield* sheet.each((x, y, gap, odd) => {
    if (gap < 3 || (gap < 8 && odd)) return snow;
    if (gap < 13 && odd && fine(x, y) > 0.4) return soft;
    let glow = 0;
    for (const [lx, ly] of lamps) glow = Math.max(glow, 1 - Math.hypot(x - lx, (y - ly) * 0.8) / 175);
    glow += Math.max(0, 1 - gap / 70) * 0.35;
    const v = deep(x, y) * 0.55 + fine(x, y) * 0.25 + 0.1 + (rnd() - 0.5) * 0.14;
    const shade = Math.floor(clamp((v - 0.15) / 0.65, 0, 0.999) * 5);
    // Light fades out in checkered steps.
    return glow * 1.15 + (rnd() - 0.5) * 0.2 > (odd ? 0.82 : 0.5) ? warm[shade]! : cold[shade]!;
  });
  const [light, dark] = ['#e4ecff', '#7888c0'].map(pack) as [number, number];
  // Old marks, cut the night before.
  for (let i = 0; i < 90; i++) {
    const [cx, cy, r, from] = [rnd() * SIDE, rnd() * TOP, 24 + rnd() * 90, rnd() * 7];
    for (let k = 0; k < r * 0.8; k++) if (rnd() < 0.5) sheet.dot(cx + Math.cos(from + k / r) * r, cy + Math.sin(from + k / r) * r, i % 3 ? light : dark);
  }
  yield;
  // Marked out properly, with paint from the shed.
  markRink((...box) => sheet.fill(...box), {
    red: ['#b84860', '#c45c70'], blue: ['#5068b8', '#5c74c4'], pink: ['#c88ca0', '#d098a8'],
    dotted: ['#7888d0', '#8494d8'], crease: ['#7c90e0', '#8898e4'], white: ['#dce4f8', '#ccd8f4'],
  });
  sheet.done();
  sheet.words('HOME ICE', CENTER_Y + 82, '#b84860', 4, 0.34);
  sheet.words('NO SLAPSHOTS', CENTER_Y - 190, '#5068b8', 2, 0.4);
  sheet.words('NEAR THE WINDOWS', CENTER_Y - 172, '#5068b8', 2, 0.4);
  return sheet.canvas;
}

/** Odd planks, whatever paint was left over, and a few things nailed on. */
export function paintPlanks(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_PARTS * BOARD_FINE);
  g.scale(BOARD_FINE, BOARD_FINE);
  g.imageSmoothingEnabled = false;
  const rnd = scatter(52);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const W = BOARD_WIDE;
  const wood = ['#a87848', '#9c6c40', '#b48450', '#8c6038', '#a07040'];
  const paint = ['#4878a8', '#b04848', '#489068', '#d8c8a0'];
  for (const [y, h] of [[0, 10], [10, 10], [20, 12]] as const) {
    let x = 0;
    while (x < W) {
      const long = Math.min(W - x, 44 + Math.floor(rnd() * 56));
      const color = rnd() < 0.2 ? paint[Math.floor(rnd() * 4)]! : wood[Math.floor(rnd() * 5)]!;
      box(x, y, long, h, color);
      box(x, y, long, 0.5, 'rgba(255, 240, 200, 0.45)');
      box(x, y + h - 1, long, 1, 'rgba(30, 14, 10, 0.5)');
      box(x, y, 0.5, h, 'rgba(30, 14, 10, 0.6)');
      for (let i = 0; i < long / 5; i++) box(x + rnd() * long, y + 1 + rnd() * (h - 2), 3 + rnd() * 9, 0.5, rnd() < 0.6 ? 'rgba(40, 20, 12, 0.3)' : 'rgba(255, 230, 190, 0.22)');
      if (rnd() < 0.5) box(x + long * rnd(), y + h * 0.4, 2, 1.5, 'rgba(50, 26, 14, 0.7)');
      for (const at of [2, long - 3]) for (const dy of [2, h - 4]) box(x + at, y + dy, 1, 1, '#d8d8e0');
      x += long;
    }
  }
  const sign = (x: number, text: string, ink: string, ground: string) => {
    const w = textWidth(text) * 1.3 + 10;
    box(x - 0.5, 4.5, w + 1, 15, '#38241c');
    box(x, 5, w, 14, ground);
    const [word, c] = makeCanvas(textWidth(text) + 1, 8);
    drawText(c, text, 0, 0, ink);
    g.drawImage(word, x + 5, 7, word.width * 1.3, 10.4);
  };
  // Kept clear of the panels by the benches.
  sign(946, 'GO TEAM', '#b83040', '#e8e0c8');
  sign(6, 'LEMONADE 25C', '#285898', '#f0d868');
  sign(700, 'KEEP OFF GRASS', '#ffffff', '#40805c');
  sign(824, 'LOST: 40 PUCKS', '#30343f', '#d8d8e0');
  sign(114, 'MOM SAYS 8 PM', '#b83040', '#e8e0c8');
  sign(490, 'HOME', '#ffffff', '#4878a8');
  for (let i = 0; i < 90; i++) box(rnd() * W, 6 + rnd() * 18, 1 + rnd() * 2, 0.5 + rnd(), '#30242c');
  // Snow has blown in along the bottom.
  for (let x = 0; x < W; x++) box(x, 29 - rnd() * 3, 1, 3, '#dce4f8');
  box(0, 32, W, 32, '#a07040');
  for (const [i, [text, ground]] of ([['HOME BENCH', '#3c6ca8'], ['AWAY BENCH', '#b84040']] as const).entries()) paintPanel(g, i, text, ground, '#e8e0c8');
  paintPanel(g, 2, 'PENALTY BOX', '#30343f', '#e8e0c8', undefined, ['#b84040', '#3c6ca8']);
  return canvas;
}

/** The posts on the left stand behind the benches. */
const BACK = -48;
const ACROSS = (SIDE + 34 - BACK) / 3;
/** Bulbs hung round the yard. */
export interface Bulb { x: number; y: number; z: number; color: readonly number[] }
export const BULBS: readonly Bulb[] = (() => {
  const hues = BULB_HUES.map((c) => rgb(c).map((v) => v / 255));
  const list: Bulb[] = [];
  const string = (x0: number, y0: number, x1: number, y1: number, z: number, n: number) => {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      list.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z - Math.sin(t * Math.PI) * 11, color: hues[list.length % hues.length]! });
    }
  };
  for (const x of [BACK, SIDE + 34]) for (let k = 0; k < 5; k++) string(x, -8 + k * 186, x, 178 + k * 186, 62, 7);
  for (let k = 0; k < 3; k++) string(BACK + k * ACROSS, -40, BACK + (k + 1) * ACROSS, -40, 62, 7);
  return list;
})();

/** How high the lights over the ice are: out of the way of every camera. */
export const HANG = 185;

export function* buildYard(): Generator<void, ArenaMeshes> {
  const all = blankMeshes();
  const { solid, roof, nearSteps } = all;
  const rnd = scatter(912);
  const props = new Props(all, rnd, DAY);
  layIce(all.ice);
  props.ground('#5c6cac', '#343e74');

  yield;
  // Low boards of odd planks, held up from behind with stakes and braces.
  const inner = edge(RINK.boards, 24);
  const low = (s: Step) => { const n = clamp(s.ny * 1.4, 0, 1); return n * n * (3 - 2 * n); };
  const high = (s: Step) => 18 + (2 - 18) * low(s);
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [ra, rb] = [high(a), high(b)];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN - 3), rb], [...out(a, LEAN - 3), ra], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1 / BOARD_PARTS], WHITE);
    solid.quad([...out(a, LEAN - 3), ra], [...out(b, LEAN - 3), rb], [...out(b, LEAN + 2), rb], [...out(a, LEAN + 2), ra], NONE, tint(i % 4 ? '#d0a068' : '#bc8c54', 1));
    solid.quad([...out(a, LEAN + 2), 0], [...out(b, LEAN + 2), 0], [...out(b, LEAN + 2), rb], [...out(a, LEAN + 2), ra], NONE, tint('#7c5840', 1, Stuff.Wood));
    if (cleared(a) && cleared(b)) return;
    // Snow shovelled over the side, all the way round but for the benches.
    props.face(solid, [...out(a, LEAN + 3), ra * 0.42], [...out(b, LEAN + 3), rb * 0.42], [...out(b, LEAN + 15), -0.4], [...out(a, LEAN + 15), -0.4], '#c4d0f0', Stuff.Snow, true);
    if (i % 2) return;
    const [x, y] = out(a, LEAN + 4);
    const [fx, fy] = out(a, LEAN + 13);
    solid.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, ra + 2, '#8c6444');
    if (ra > 8) pipe(solid, [[x, y, ra * 0.85], [fx, fy, 0]], 1.1, '#a07850', 4);
  });
  yield;
  layPanels(all.boards, LEAN - 3, 18);
  for (const side of [0, 1] as const) buildNet(all, side, 'garage');

  yield;
  // A tall fence, board by board, with snow along the top.
  const fence = (m: Mesh, x0: number, y0: number, x1: number, y1: number) => {
    const [ax, ay] = x0 === x1 ? [1.5, 0] : [0, 1.5];
    const long = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.round(long / 15);
    const [ux, uy] = [(x1 - x0) / n, (y1 - y0) / n];
    for (let i = 0; i < n; i++) {
      const [x, y] = [x0 + ux * i, y0 + uy * i];
      const top = 44 + ((i * 7) % 5) * 0.5;
      m.box(Math.min(x, x + ux) - ax, Math.min(y, y + uy) - ay, 0, Math.max(x, x + ux) + ax, Math.max(y, y + uy) + ay, top, ['#70504a', '#7c5a50', '#684842'][(i * 5) % 3]!, Stuff.Wood);
      m.box(Math.min(x, x + ux) - ax * 1.6, Math.min(y, y + uy) - ay * 1.6, top, Math.max(x, x + ux) + ax * 1.6, Math.max(y, y + uy) + ay * 1.6, top + 1.6 + ((i * 3) % 4) * 0.6, DAY.snow);
      if (i % 4) continue;
      m.box(x - 3, y - 3, 0, x + 3, y + 3, 50, '#584038');
      props.heap(x, y, 4.4, 4.4, 4, DAY.snow, m, 1, 50);
    }
  };
  for (const x of [-128, SIDE + 128]) {
    fence(solid, x, -170, x, TOP + 70);
    yield;
  }
  fence(solid, -128, -170, 20, -170);
  fence(nearSteps, -128, TOP + 74, SIDE + 128, TOP + 74);

  yield;
  // The back of the house: siding, warm windows, a deck, and a roof full of snow.
  const [l, r, wall] = [36, SIDE - 86, -128];
  const face = (x0: number, x1: number, z0: number, z1: number, hex: string, d = 0, stuff = 1, y = wall) => solid.quad([x0, y + d, z0], [x1, y + d, z0], [x1, y + d, z1], [x0, y + d, z1], NONE, tint(hex, 1, stuff));
  solid.box(l, wall - 150, 0, r, wall, 128, '#8890bc', Stuff.Siding);
  face(l, r, 0, 12, '#606880', 0.4, Stuff.Concrete);
  for (const x of [l, r]) solid.box(x - 3, wall - 4, 0, x + 3, wall + 1.4, 126, '#d4dcf4');
  /** A window with a frame, curtains, something on the sill, and maybe somebody looking out. */
  const glass = (x: number, z: number, w: number, h: number, { y = wall, curtain = '#c86850', who = '' } = {}) => {
    face(x - 3.4, x + w + 3.4, z - 3.4, z + h + 3.4, '#eef2ff', 0.5, 1, y);
    solid.quad([x, y + 1, z], [x + w, y + 1, z], [x + w, y + 1, z + h], [x, y + 1, z + h], NONE, DUSKY, GLOW);
    face(x + w * 0.62, x + w * 0.74, z + h * 0.18, z + h * 0.5, '#fff4d0', 1.1, 1, y);
    if (who) {
      face(x + w * 0.24, x + w * 0.5, z, z + h * 0.36, who, 1.15, 1, y);
      face(x + w * 0.3, x + w * 0.44, z + h * 0.36, z + h * 0.64, '#b07850', 1.15, 1, y);
      face(x + w * 0.29, x + w * 0.45, z + h * 0.58, z + h * 0.7, '#4c3024', 1.2, 1, y);
    }
    for (let k = 0; k < 4; k++) for (const s of [0, 1]) {
      const inset = w * 0.055 * k;
      face(s ? x + w - inset - w * 0.055 : x + inset, s ? x + w - inset : x + inset + w * 0.055, z + (k > 1 ? h * 0.1 * (k - 1) : 0), z + h, k % 2 ? curtain : '#a85444', 1.3, 1, y);
    }
    face(x + w / 2 - 0.9, x + w / 2 + 0.9, z, z + h, '#eef2ff', 1.5, 1, y);
    face(x, x + w, z + h * 0.52, z + h * 0.52 + 1.6, '#eef2ff', 1.5, 1, y);
    solid.box(x - 5, y, z - 6.4, x + w + 5, y + 4.4, z - 3.4, '#e4e8f8');
    props.heap(x + w / 2, y + 2.6, w / 2 + 4, 2.6, 2.6, DAY.snow, solid, 1, z - 3.6);
    // The light it throws on the snow outside.
  };
  glass(l + 22, 40, 56, 36, { who: '#3c70b0' });
  glass(r - 82, 40, 56, 36);
  for (const [x, who] of [[l + 28, ''], [CENTER_X - 47, '#c84868'], [r - 76, '']] as const) glass(x, 92, 44, 25, { who, curtain: '#7888c8' });
  yield;
  // Shutters upstairs, and glass doors on to the deck.
  for (const x of [l + 28, CENTER_X - 47, r - 76]) for (const s of [-12, 47.4]) face(x + s, x + s + 8.6, 89, 120, '#3c5078', 0.8, Stuff.Siding);
  const door = CENTER_X - 57;
  glass(door, 13, 64, 58, { curtain: '#d8b088' });
  face(door + 29, door + 31, 36, 44, '#30343f', 2);
  props.cone(solid, door + 15, wall + 3, 46, 6, 48, 6, '#2c7050', { sides: 10 });
  solid.box(door + 13.4, wall + 2, 39, door + 16.6, wall + 4, 42, '#d83848');
  yield;
  // A porch light either side.
  for (const x of [door - 9, door + 73]) {
    solid.box(x - 1.6, wall, 52, x + 1.6, wall + 4, 60, '#282c3c');
    solid.quad([x - 1.2, wall + 4.2, 53], [x + 1.2, wall + 4.2, 53], [x + 1.2, wall + 4.2, 58], [x - 1.2, wall + 4.2, 58], NONE, GLOW);
  }
  const deck = -62;
  solid.box(l + 6, wall, 5, r - 6, deck, 10, '#a07868', Stuff.Wood);
  for (let x = l + 10; x < r - 4; x += 34) solid.box(x - 2.4, deck - 5, 0, x + 2.4, deck - 0.6, 6, '#6c5048');
  for (let i = 0; i < 3; i++) solid.box(door + 6, deck + i * 6, 0, door + 58, deck + 6 + i * 6, 8 - i * 2.6, '#8c6858', Stuff.Wood);
  for (const [x0, x1] of [[l + 6, door + 4], [door + 60, r - 6]] as const) {
    solid.box(x0, deck - 2, 25, x1, deck, 27, '#eef2ff');
    solid.box(x0, deck - 2.4, 27, x1, deck + 0.4, 28.4, DAY.snow);
    for (let x = x0; x <= x1; x += 6) solid.box(x, deck - 1.6, 10, x + 1.4, deck - 0.4, 25, '#c8d0ec');
    for (const x of [x0, x1]) solid.box(x - 1.8, deck - 2.8, 8, x + 1.8, deck + 0.8, 31, '#eef2ff');
  }
  for (let i = 0; i < 6; i++) for (const d of [0, 3.4]) solid.box(door + 78 + i * 8 + d, wall + 3, 10, door + 80.6 + i * 8 + d, wall + 9, 13 + (i % 2) * 3, ['#c83040', '#3060a8', '#e0a030', '#30343f', '#489068', '#8c5c9c'][i]!);
  yield;
  // Something for the barbecue, left out under a cap of snow, and a table with a flask on it.
  const grill = l + 40;
  for (const dx of [-8, 8]) for (const dy of [-5, 5]) solid.box(grill + dx - 0.8, wall + 22 + dy - 0.8, 10, grill + dx + 0.8, wall + 22 + dy + 0.8, 22, '#282c38');
  solid.box(grill - 13, wall + 14, 22, grill + 13, wall + 30, 27, '#30343f');
  props.heap(grill, wall + 22, 13, 8, 8, '#c03840', solid, 1, 27);
  props.heap(grill, wall + 22, 11, 7, 3.6, DAY.snow, solid, 1, 33);
  solid.box(r - 74, wall + 22, 22, r - 34, wall + 44, 24, '#b08860', Stuff.Wood);
  for (const dx of [-72, -38]) solid.box(r + dx, wall + 26, 10, r + dx + 3, wall + 40, 22, '#8c6848');
  for (let i = 0; i < 5; i++) props.cone(solid, r - 68 + i * 6, wall + 32 + (i % 2) * 5, 24, 1.8, 27.4, 1.8, i % 2 ? '#e8ecf8' : '#d85058', { sides: 6 });
  props.cone(solid, r - 40, wall + 33, 24, 3, 35, 2.6, '#3c7058', { sides: 8 });

  yield;
  // The roof, with a dormer, a gutter full of ice, a dish, and a chimney that is in use.
  props.roof(solid, l, wall - 150, r, wall, 128, 214, 'x', DAY.snow, '#8890bc', { over: 14, thick: 5 });
  solid.box(CENTER_X - 45, wall - 52, 128, CENTER_X + 3, wall - 3, 164, '#8890bc', Stuff.Siding);
  props.roof(solid, CENTER_X - 45, wall - 52, CENTER_X + 3, wall - 3, 164, 186, 'y', DAY.snow, '#8890bc', { over: 6 });
  glass(CENTER_X - 33, 137, 24, 20, { y: wall - 3, curtain: '#589c80' });
  solid.box(l - 14, wall + 15, 119, r + 14, wall + 18, 122, '#e4e8f8');
  for (let x = l - 12; x < r + 12; x += 3.4) if (rnd() < 0.8) {
    const h = 2 + rnd() * 10;
    solid.quad([x, wall + 16.6, 119], [x + 1.7, wall + 16.6, 119], [x + 0.9, wall + 16.6, 119 - h], [x + 0.8, wall + 16.6, 119 - h], NONE, tint('#d8e8ff', 1));
  }
  pipe(solid, [[r - 6, wall + 15, 119], [r - 6, wall + 2, 112], [r - 6, wall + 2, 3], [r - 6, wall + 8, 1]], 1.6, '#d4dcf4', 5);
  solid.box(YARD_SMOKE[0] - 15, YARD_SMOKE[1] - 12, 120, YARD_SMOKE[0] + 15, YARD_SMOKE[1] + 12, 240, '#9c6058', Stuff.Riser);
  solid.box(YARD_SMOKE[0] - 18, YARD_SMOKE[1] - 15, 240, YARD_SMOKE[0] + 18, YARD_SMOKE[1] + 15, 246, '#b4bcd8');
  for (const dx of [-7, 7]) props.cone(solid, YARD_SMOKE[0] + dx, YARD_SMOKE[1], 246, 4.4, 256, 3.6, '#b86850', { sides: 7 });
  pipe(solid, [[l + 34, wall - 20, 146], [l + 34, wall - 16, 160]], 1, '#c8d0e8', 4);
  props.cone(solid, l + 34, wall - 13, 160, 7, 163, 2, '#e4e8f8', { sides: 9 });

  yield;
  // The garage, its door never quite shut, and a hoop nobody has taken down for the winter.
  const [gl, gr, gw] = [r + 4, SIDE + 58, -146];
  solid.box(gl, gw - 110, 0, gr, gw, 66, '#7c84b0', Stuff.Siding);
  props.roof(solid, gl, gw - 110, gr, gw, 66, 104, 'y', DAY.snow, '#7c84b0', { over: 9, thick: 4 });
  face(gl + 16, gr - 16, 0, 52, '#e4e8f8', 0.6, 1, gw);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
    const w = (gr - gl - 36) / 4;
    face(gl + 19 + i * w, gl + 15 + (i + 1) * w, 11 + k * 10.4, 18.6 + k * 10.4, k === 3 ? '#ffc868' : '#c8d0ec', 1, 1, gw);
  }
  face(gl + 17, gr - 17, 0, 8, '#ffb850', 0.9, 1, gw);
  const hoop = (gl + gr) / 2;
  solid.box(hoop - 14, gw + 2, 60, hoop + 14, gw + 4, 80, '#eef2ff');
  solid.box(hoop - 6, gw + 4, 64, hoop + 6, gw + 4.6, 72, '#d84848');
  pipe(solid, Array.from({ length: 9 }, (_, i) => [hoop + Math.cos((i / 8) * Math.PI * 2) * 5.4, gw + 10 + Math.sin((i / 8) * Math.PI * 2) * 5.4, 63] as V), 0.6, '#e86838', 4);
  for (let i = 0; i < 8; i++) pipe(solid, [[hoop + Math.cos(i * 0.785) * 5.2, gw + 10 + Math.sin(i * 0.785) * 5.2, 62.6], [hoop + Math.cos(i * 0.785 + 0.4) * 3.4, gw + 10 + Math.sin(i * 0.785 + 0.4) * 3.4, 54]], 0.25, '#eef2ff', 3);
  for (let i = 0; i < 5; i++) pipe(solid, [[gl + 5 + i * 2.4, gw + 2, 38], [gl + 4 + i * 2.6, gw + 7, 0]], 0.8, i % 2 ? '#d8a850' : '#282c3c', 4);
  yield;
  // Bins, and the bicycle under a sheet of snow.
  for (const [i, c] of ['#3c6c58', '#40588c'].entries()) {
    props.cone(solid, gr + 14 + i * 20, gw - 6, 0, 7, 24, 8.4, c, { sides: 9 });
    props.heap(gr + 14 + i * 20, gw - 6, 9, 9, 5, DAY.snow, solid, 1, 24);
  }

  yield;
  // A shed, a dog house, logs for the stove, and a sledge against the fence.
  const [sx, sy] = [SIDE + 92, 130];
  solid.box(sx - 26, sy - 34, 0, sx + 26, sy + 34, 40, '#a05450', Stuff.Wood);
  props.roof(solid, sx - 26, sy - 34, sx + 26, sy + 34, 40, 62, 'y', DAY.snow, '#a05450', { over: 5, siding: Stuff.Wood });
  solid.box(sx - 12, sy + 34, 0, sx + 10, sy + 35, 33, '#7c3c40', Stuff.Wood);
  for (const [z0, z1] of [[0, 2], [15, 17], [31, 33]] as const) solid.box(sx - 12, sy + 35, z0, sx + 10, sy + 35.6, z1, '#eef2ff');
  solid.box(sx + 14, sy + 34, 18, sx + 23, sy + 35, 28, '#ffc060');
  const [px, py] = [-92, 560];
  solid.box(px - 13, py - 13, 0, px + 13, py + 13, 15, '#c05850', Stuff.Wood);
  props.roof(solid, px - 13, py - 13, px + 13, py + 13, 15, 27, 'y', DAY.snow, '#c05850', { over: 3, siding: Stuff.Wood, thick: 2 });
  props.cone(solid, px, py + 13.4, 0, 6, 11, 6, '#201820', { sides: 8 });
  solid.box(px - 6, py + 13.6, 13.4, px + 6, py + 14.6, 17, '#eef2ff');
  props.cone(solid, px + 22, py + 20, 0, 5, 3, 4, '#d84848', { sides: 8 });
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9 - k; i++) pipe(solid, [[-118, 184 + i * 8 + k * 4, 3.6 + k * 6.4], [-97, 184 + i * 8 + k * 4, 3.6 + k * 6.4]], 3.7, (_, n) => (n % 3 ? '#a07860' : '#8c6450'), 6);
  for (let i = 0; i < 6; i++) props.heap(-108, 196 + i * 8, 11, 5, 3.4, DAY.snow, solid, 1, 25);
  solid.box(SIDE + 120, 420, 4, SIDE + 124, 462, 28, '#d84848', Stuff.Wood);

  yield;
  // Swings, with a cushion of snow on each seat, and a trampoline nobody can use until spring.
  const [wx, wy] = [SIDE + 88, 372];
  for (const dy of [-34, 34]) for (const s of [-1, 1]) pipe(solid, [[wx + s * 17, wy + dy, 0], [wx, wy + dy, 54]], 1.6, '#4c88c8', 5);
  pipe(solid, [[wx, wy - 36, 54], [wx, wy + 36, 54]], 1.9, '#4c88c8', 6);
  for (const dy of [-17, 14]) {
    for (const s of [-5, 5]) pipe(solid, [[wx, wy + dy + s, 53], [wx + 4, wy + dy + s, 14]], 0.4, '#a0a8c0', 3);
    solid.box(wx + 1, wy + dy - 6, 12.4, wx + 7, wy + dy + 6, 14, '#d84848');
    solid.box(wx + 1, wy + dy - 6, 14, wx + 7, wy + dy + 6, 16.4, DAY.snow);
  }
  const [ax, ay] = [-92, 660];
  for (let i = 0; i < 8; i++) pipe(solid, [[ax + Math.cos(i * 0.785) * 25, ay + Math.sin(i * 0.785) * 25, 0], [ax + Math.cos(i * 0.785) * 25, ay + Math.sin(i * 0.785) * 25, 15]], 1, '#a0a8c0', 4);
  props.cone(solid, ax, ay, 13, 27, 16, 27, '#3868b0', { sides: 16 });
  props.heap(ax, ay, 26, 26, 8, DAY.snow, solid, Stuff.Snow, 15);

  yield;
  // A snow fort with a flag, a pile of ammunition, and its enemy across the way.
  const fort = (x: number, y: number, dir: number, flag: string) => {
    for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - k; i++) {
      const a = (i + k * 0.5 - 2.5) * 0.36 + (dir > 0 ? 0 : Math.PI);
      const [bx, by] = [x + Math.cos(a) * 24, y + Math.sin(a) * 24];
      solid.box(bx - 4.6, by - 5, k * 7, bx + 4.6, by + 5, k * 7 + 6.6, k % 2 ? '#c4d0f4' : DAY.snow);
    }
    for (let i = 0; i < 7; i++) props.heap(x + dir * 4 + (i % 3) * 4, y + 12 + Math.floor(i / 3) * 4, 2.4, 2.4, 3.6, DAY.snow, solid, 1);
    pipe(solid, [[x + dir * 14, y - 16, 0], [x + dir * 14, y - 16, 40]], 0.8, '#c89448', 4);
    solid.quad([x + dir * 14, y - 16, 28], [x + dir * 14 + 17, y - 16, 29], [x + dir * 14 + 17, y - 16, 39], [x + dir * 14, y - 16, 40], NONE, tint(flag, 1));
  };
  fort(-94, 440, 1, '#d84848');
  fort(SIDE + 98, 560, -1, '#4c88c8');

  yield;
  // The big maple: a ladder up to a tree house with its lamp on, and a tyre on a rope.
  const [bx, by] = [-96, 60];
  props.bare(solid, bx, by, 250, '#5c4850');
  solid.box(bx - 26, by - 24, 74, bx + 26, by + 26, 78, '#a07858', Stuff.Wood);
  solid.box(bx - 20, by - 20, 78, bx + 18, by + 12, 104, '#b0805c', Stuff.Wood);
  props.roof(solid, bx - 20, by - 20, bx + 18, by + 12, 104, 122, 'x', DAY.snow, '#b0805c', { over: 5, siding: Stuff.Wood, thick: 2 });
  solid.box(bx - 12, by + 12, 86, bx - 1, by + 12.8, 97, '#ffc868');
  solid.box(bx + 4, by + 12, 78, bx + 14, by + 12.8, 98, '#48303c');
  for (const dx of [5, 14]) pipe(solid, [[bx + dx, by + 32, 0], [bx + dx, by + 26, 78]], 0.8, '#c89448', 4);
  for (let z = 7; z < 78; z += 8) pipe(solid, [[bx + 5, by + 32 - z * 0.075, z], [bx + 14, by + 32 - z * 0.075, z]], 0.7, '#c89448', 4);
  pipe(solid, [[bx + 34, by + 4, 92], [bx + 34, by + 4, 24]], 0.5, '#d8c8a0', 3);
  pipe(solid, Array.from({ length: 11 }, (_, i) => [bx + 34 + Math.cos((i / 10) * Math.PI * 2) * 7, by + 4, 16 + Math.sin((i / 10) * Math.PI * 2) * 7] as V), 2.4, '#282c3c', 6);

  yield;
  // A bench for each team, knocked together in the garage, with sticks leaning on a rail behind it.
  for (const s of [-1, 1]) {
    const y = CENTER_Y + s * BENCHES.across;
    const c = s < 0 ? '#c85050' : '#5084c0';
    props.bench(-32, y, 114, c, false);
    for (const t of [-56, 0, 56]) solid.box(-43, y + t - 1, 0, -41, y + t + 1, 17, '#7c5c50');
    solid.box(-43.6, y - 57, 14, -42, y + 57, 17, c, Stuff.Wood);
    for (let i = 0; i < 5; i++) pipe(solid, [[-46, y + s * 20 + i * 6, 0], [-43, y + s * 20 + i * 6, 24], [-40, y + s * 20 + i * 6 + 1, 29]], 0.8, (k) => (k ? '#282c38' : '#d8a850'), 4);
    props.cone(solid, -21, y - s * 52, 0, 4, 7, 4.6, '#e8ecf8', { sides: 9 });
  }
  // A white picket pen for each side's penalty box.
  for (const s of [-1, 1]) {
    const [y0, y1] = [CENTER_Y + s * 15, CENTER_Y + s * 72];
    const picket = (x: number, y: number, alongX: boolean) => {
      const [a, b] = alongX ? [1.5, 0.5] : [0.5, 1.5];
      solid.box(x - a, y - b, 0, x + a, y + b, 13, '#eef2ff');
      props.cone(solid, x, y, 13, 1.6, 15, 0.2, '#eef2ff', { sides: 4, turn: Math.PI / 4 });
    };
    for (const y of [y0, y1]) {
      for (let x = SIDE + 17; x <= SIDE + 46; x += 4.8) picket(x, y, true);
      for (const z of [4, 9]) solid.box(SIDE + 15, y - 0.4, z, SIDE + 47, y + 0.4, z + 1.4, '#c8d0e8');
    }
    for (let k = 1; k < 12; k++) picket(SIDE + 46, y0 + ((y1 - y0) * k) / 12, false);
    for (const z of [4, 9]) solid.box(SIDE + 45.6, Math.min(y0, y1), z, SIDE + 46.4, Math.max(y0, y1), z + 1.4, '#c8d0e8');
  }
  // Garden chairs for anyone sent off, and one for whoever is keeping score.
  for (const dy of [-37, 37]) {
    const y = CENTER_Y + dy;
    const c = dy < 0 ? '#d84848' : '#4c88c8';
    solid.box(SIDE + 28, y - 9, 6, SIDE + 42, y + 9, 7.6, '#e4e8f8');
    for (let i = 0; i < 4; i++) solid.box(SIDE + 29 + i * 3.4, y - 9, 7.6, SIDE + 31 + i * 3.4, y + 9, 8.4, c);
    for (const d of [-9, 8]) solid.box(SIDE + 41, y + d, 6, SIDE + 42.4, y + d + 1.4, 25, '#c8d0e8');
    for (let i = 0; i < 4; i++) solid.box(SIDE + 41, y - 8, 11 + i * 3.6, SIDE + 42.6, y + 8, 13.2 + i * 3.6, c);
    for (const x of [29, 40]) for (const d of [-8, 7]) solid.box(SIDE + x, y + d, 0, SIDE + x + 1.4, y + d + 1.4, 6, '#c8d0e8');
  }
  solid.box(SIDE + 30, CENTER_Y - 13, 9, SIDE + 48, CENTER_Y + 13, 11, '#a07868', Stuff.Wood);
  for (const dy of [-11, 9]) solid.box(SIDE + 32, CENTER_Y + dy, 0, SIDE + 46, CENTER_Y + dy + 2, 9, '#7c5c50');
  for (const [dy, c] of [[-8, '#d84848'], [-1, '#eef2ff'], [6, '#489068']] as const) props.cone(solid, SIDE + 36, CENTER_Y + dy, 11, 1.9, 15, 2.1, c, { sides: 7 });
  yield;
  // Things that get left on lawns.
  props.bag(-62, 756, '#a03038');
  props.bag(-60, 778, '#30343f', false);
  props.bag(SIDE + 60, 700, '#3c5c9c');
  props.shovel(SIDE + 50, 746, '#e0a030');
  props.shovel(-52, 372, '#d84848');
  props.steps(CENTER_X - 26, -40, 0, 30, 4, '#3c4880');
  props.steps(-58, 300, 0, 60, 26, '#3c4880');
  props.steps(SIDE + 62, 200, 0, 60, 30, '#3c4880');
  yield;
  // The hose that made all this, on its reel.
  props.cone(solid, l + 2, wall + 8, 10, 8, 14, 8, '#3c8060', { sides: 11 });
  pipe(solid, [[l + 2, wall + 14, 6], [l - 12, wall + 40, 1], [l - 6, wall + 74, 1], [l + 24, wall + 92, 1], [l + 30, -14, 1]], 1, '#48a070', 5);
  sign(all, SIDE + 74, 640, 14, 56, 14, 0);
  sign(all, -78, 330, 14, 50, 12.5, 1);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    props.heap(side < 0 ? -78 - rnd() * 40 : SIDE + 78 + rnd() * 40, rnd() * TOP, 14 + rnd() * 18, 10 + rnd() * 16, 3 + rnd() * 5, '#7484c0');
  }

  yield;
  // Posts for the lights, the wire between them, and the bulbs themselves.
  const posts = [...[BACK, SIDE + 34].flatMap((x) => Array.from({ length: 6 }, (_, k) => [x, -8 + k * 186] as const)), ...Array.from({ length: 4 }, (_, k) => [BACK + k * ACROSS, -40] as const)];
  for (const [x, y] of posts) {
    solid.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, 63, '#7c5c50');
    props.heap(x, y, 2.8, 2.8, 3, DAY.snow, solid, 1, 63);
  }
  const wire = tint('#201c30', 1);
  const bulb = (m: Mesh, b: Bulb) => {
    const c: Color = [b.color[0]! * 1.2, b.color[1]! * 1.2, b.color[2]! * 1.2, 1];
    for (const [dx, dy] of [[1.5, 0], [0, 1.5]] as const) m.quad([b.x - dx, b.y - dy, b.z - 4], [b.x + dx, b.y + dy, b.z - 4], [b.x + dx, b.y + dy, b.z], [b.x - dx, b.y - dy, b.z], NONE, c);
  };
  BULBS.forEach((b, i) => {
    bulb(solid, b);
    const next = BULBS[i + 1];
    if (next && Math.hypot(next.x - b.x, next.y - b.y) < 60) solid.quad([b.x, b.y, b.z], [next.x, next.y, next.z], [next.x, next.y, next.z + 0.8], [b.x, b.y, b.z + 0.8], NONE, wire);
  });
  yield;
  // More along every edge of the roof.
  const [eave, peak] = [wall + 17, [wall - 75, 216]] as const;
  for (let i = 0; i <= 44; i++) bulb(solid, { x: l - 13 + ((r - l + 26) * i) / 44, y: eave, z: 124, color: BULBS[i % 5]!.color });
  for (let i = 0; i <= 16; i++) for (const x of [l - 15, r + 15]) bulb(solid, { x, y: eave + (peak[0] - eave) * (i / 16), z: 124 + (peak[1] - 124) * (i / 16), color: BULBS[i % 5]!.color });
  for (let i = 0; i <= 14; i++) for (const s of [0, 1]) bulb(solid, { x: s ? gr + 8 - ((gr - gl) / 2 + 8) * (i / 14) : gl - 8 + ((gr - gl) / 2 + 8) * (i / 14), y: gw + 10, z: 62 + 43 * (i / 14), color: BULBS[(i + s) % 5]!.color });
  yield;
  // Work lamps on stands, borrowed for the winter.
  for (const [x, y, z] of WORK_LAMPS) {
    const dir = x < 0 ? 1 : -1;
    for (const [dx, dy] of [[-9, 0], [6, 8], [6, -8]] as const) pipe(solid, [[x + dx, y + dy, 0], [x, y, 20]], 0.8, '#e8b830', 4);
    pipe(solid, [[x, y, 18], [x, y, z - 5]], 0.9, '#a0a8c0', 5);
    solid.box(x - 1.4, y - 13, z - 6, x + 1.4, y + 13, z - 4, '#e8b830');
    for (const dy of [-8, 8]) {
      solid.box(x - 2, y + dy - 5, z - 4, x + 2, y + dy + 5, z + 4, '#282c3c');
      solid.quad([x + dir * 2.3, y + dy - 4, z - 3], [x + dir * 2.3, y + dy + 4, z - 3], [x + dir * 2.3, y + dy + 4, z + 3], [x + dir * 2.3, y + dy - 4, z + 3], NONE, [1.4, 1.3, 1, 1]);
    }
  }
  yield;
  // More overhead, crossing the ice. The high camera is above them, and leaves them out.
  for (const y of [150, 330, 510, 690]) {
    for (const x of [-34, SIDE + 34]) roof.box(x - 2, y - 2, 0, x + 2, y + 2, HANG + 16, '#7c5c50');
    const at = (t: number): V => [-34 + t * 548, y, HANG + 14 - Math.sin(t * Math.PI) * 14];
    for (let i = 0; i < 22; i++) {
      const [a, b] = [at(i / 22), at((i + 1) / 22)];
      roof.quad(a, b, [b[0], b[1], b[2] + 0.7], [a[0], a[1], a[2] + 0.7], NONE, wire);
      if (i) bulb(roof, { x: a[0], y: a[1], z: a[2], color: BULBS[i % 5]!.color });
    }
  }

  yield;
  // Beyond the fence: bare trees, spruces, and the neighbours.
  for (let i = 0; i < 40; i++) {
    if (i % 8 === 7) yield;
    const [a, d] = [rnd() * Math.PI * 2, rnd()];
    const [x, y] = [CENTER_X + Math.cos(a) * (450 + d * 380), CENTER_Y + Math.sin(a) * (730 + d * 330)];
    if (x > l - 60 && x < gr + 60 && y < 0) continue;
    const m = y > TOP ? nearSteps : solid;
    if (rnd() < 0.4) props.bare(m, x, y, 130 + rnd() * 90, '#4c4058');
    else props.spruce(m, x, y, 100 + rnd() * 90, '#2c5058', 5);
  }
  for (const [x, y] of [[-86, 836], [SIDE + 88, 830], [SIDE + 96, 262], [-90, 268]] as const) props.spruce(solid, x, y, 48 + rnd() * 20, '#34605c', 5);
  yield;
  // One of them is decorated.
  const [ex, ey] = [SIDE + 104, 22];
  props.spruce(solid, ex, ey, 96, '#2c6450', 6, 0.1);
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const [a, d] = [i * 2.1, 21 * (1 - t) ** 0.85];
    bulb(solid, { x: ex + Math.cos(a) * d, y: ey + Math.sin(a) * d, z: 14 + t * 80, color: BULBS[i % 5]!.color });
  }
  solid.box(ex - 2.4, ey - 0.6, 95, ex + 2.4, ey + 0.6, 101, '#fff0a0');

  const dark = (z: number, top: number, from: string, to: string) => horizon(roof, 1420, 40, () => z, () => top, tint(from, 1), tint(to, 1));
  dark(-20, 120, '#8068a0', '#5c5494');
  dark(120, 330, '#5c5494', '#343c78');
  dark(330, 700, '#343c78', '#181e4c');
  dark(700, 1300, '#181e4c', '#0a0e2c');
  yield;
  // Houses all down the street, most of them still up.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rnd() * 0.1;
    const [x, y, w, d, h] = [CENTER_X + Math.cos(a) * 880, CENTER_Y + Math.sin(a) * 1040, 52 + rnd() * 34, 44 + rnd() * 26, 60 + rnd() * 36];
    const hex = ['#3c4478', '#4c4070', '#34507c', '#54486c'][i % 4]!;
    roof.box(x - w, y - d, 0, x + w, y + d, h, hex, Stuff.Siding);
    props.roof(roof, x - w, y - d, x + w, y + d, h, h + 36 + rnd() * 20, i % 2 ? 'x' : 'y', '#a8b4e0', hex, { over: 7 });
    roof.box(x + w * 0.4, y - 7, h, x + w * 0.4 + 12, y + 7, h + 62, '#5c4458');
    const lit = (at: number, z: number, hexed: string) => {
      for (const dir of [-1, 1]) {
        roof.box(x + w * at, y + dir * d - 1, z, x + w * (at + 0.3), y + dir * d + 1, z + 15, hexed);
        roof.box(x + dir * w - 1, y + d * at, z, x + dir * w + 1, y + d * (at + 0.3), z + 15, hexed);
      }
    };
    for (const at of [-0.76, -0.16, 0.44]) for (const z of h > 78 ? [14, 48] : [18]) if (rnd() < 0.72) lit(at, z, ['#ffc868', '#ffd890', '#ffb050', '#90b8f0'][Math.floor(rnd() * 4)]!);
    // And some have lights up too.
    if (i % 3 === 0) for (let k = 0; k <= 12; k++) for (const dir of [-1, 1]) roof.box(x - w + (w * 2 * k) / 12 - 1.4, y + dir * (d + 7) - 1.4, h - 4, x - w + (w * 2 * k) / 12 + 1.4, y + dir * (d + 7) + 1.4, h - 1, ['#ffd070', '#ff7060', '#70e090', '#70a8ff'][k % 4]!);
  }
  yield;
  // Power lines along the lane, on poles that have been there since before anybody.
  for (const [x, dir] of [[-250, -1], [SIDE + 250, 1]] as const) {
    let last: V[] | null = null;
    for (let y = -480; y <= TOP + 380; y += 210) {
      pipe(roof, [[x, y, 0], [x + dir * 2, y, 190]], 3, '#3c3040', 6);
      roof.box(x - 24, y - 1.6, 168, x + 24, y + 1.6, 172, '#3c3040');
      const now = [-20, 0, 20].map((dx) => [x + dx, y, 174] as V);
      if (last) now.forEach((p, k) => pipe(roof, [0, 0.25, 0.5, 0.75, 1].map((t) => [p[0], y - 210 + 210 * t, 174 - Math.sin(t * Math.PI) * 15] as V), 0.5, '#241c30', 3, 1 - k * 0.001));
      last = now;
    }
    // A street lamp, with its circle on the snow.
    roof.box(x + dir * 40 - 2, 300, 0, x + dir * 40 + 2, 304, 130, '#282c3c');
    roof.box(x + dir * 40 - 8, 298, 128, x + dir * 40 + 8, 306, 134, '#fff0c0');
    props.cone(roof, x + dir * 40, 302, -0.25, 66, -0.2, 0, '#8c80a8', { sides: 16 });
  }
  yield;
  // Stars, a scrap of cloud, and the moon.
  const inSky = (a: number, z: number, size: number, c: Color) => {
    const [x, y] = [CENTER_X + Math.cos(a) * 1400, CENTER_Y + Math.sin(a) * 1400];
    const [ox, oy] = [-Math.sin(a) * size, Math.cos(a) * size];
    roof.quad([x - ox, y - oy, z - size], [x + ox, y + oy, z - size], [x + ox, y + oy, z + size], [x - ox, y - oy, z + size], NONE, c);
  };
  for (let i = 0; i < 260; i++) inSky(rnd() * Math.PI * 2, 230 + rnd() ** 1.4 * 860, 1.2 + rnd() ** 3 * 3.4, rnd() < 0.7 ? [1, 1, 1, 1] : rnd() < 0.5 ? [1, 0.88, 0.66, 1] : [0.72, 0.84, 1, 1]);
  const moon = -Math.PI / 2 + 0.42;
  const disc = (size: number, near: number, color: (s: number, z: number) => Color) => {
    const [cx, cy] = [CENTER_X + Math.cos(moon) * (1390 - near), CENTER_Y + Math.sin(moon) * (1390 - near)];
    const [ox, oy] = [-Math.sin(moon), Math.cos(moon)];
    const n = 9;
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
      const [s, z] = [(i + 0.5) / n, (j + 0.5) / n];
      if (s * s + z * z > 1) continue;
      const at = (u: number, v: number): V => [cx + ox * u * size, cy + oy * u * size, 440 + v * size];
      roof.quad(at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n), NONE, color(s, z));
    }
  };
  disc(66, 0, () => [0.2, 0.23, 0.46, 1]);
  disc(50, 3, () => [0.29, 0.32, 0.56, 1]);
  const seas = bumps(5, 0.42);
  disc(35, 6, (s, z) => (seas(s + 3, z + 3) > 0.62 ? [0.86, 0.85, 0.8, 1] : s + z < -0.85 ? [0.9, 0.88, 0.82, 1] : [1, 0.99, 0.92, 1]));
  for (const [a, z, w] of [[-2.5, 360, 150], [-0.5, 300, 170], [0.7, 420, 160], [1.9, 330, 180], [3, 400, 150]] as const) props.cloud(a, z, w, '#5c5c9c', '#7868a4', 1380);
  return all;
}
