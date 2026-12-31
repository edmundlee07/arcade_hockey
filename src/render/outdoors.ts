import { RINK } from '../data/tuning';
import type { Place } from '../data/places';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import { BOARD_FINE, BOARD_WIDE, buildNet, creaseSize, edge, ICE_ROWS, LEAN, Mesh, RISE, scatter, Stuff, tint } from './arena';
import type { ArenaMeshes, Color, Step, V } from './arena';
import { rgb } from './figure';
import { drawText, makeCanvas, textWidth } from './text';

/**
 * Two places to play outside, built the same way as the arena: a frozen lake in
 * the daytime, and somebody's back yard at night. The rink itself never changes.
 */
export type Outdoors = Exclude<Place, 'arena'>;

type Rnd = () => number;
type Pair = readonly [string, string];
const NONE = [0, 0, 0, 0] as const;
const WHITE: Color = [1, 1, 1, 1];
const TOP = RINK.height;
const SIDE = RINK.width;

// ------------------------------------------------------------------ pictures

/** Smooth bumps between 0 and 1, `size` units across. The same every time. */
function bumps(seed: number, size: number): (x: number, y: number) => number {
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

/** Coloured dots on a sheet of ice, in rink units. */
class Sheet {
  private readonly img: ImageData;
  private readonly px: Uint32Array;
  private readonly g: CanvasRenderingContext2D;
  readonly canvas: HTMLCanvasElement;

  constructor() {
    [this.canvas, this.g] = makeCanvas(RINK.width, ICE_ROWS);
    this.img = this.g.createImageData(RINK.width, ICE_ROWS);
    this.px = new Uint32Array(this.img.data.buffer);
  }

  static pack(hex: string): number {
    const [r, g, b] = rgb(hex) as [number, number, number];
    return (255 << 24) | (b << 16) | (g << 8) | r;
  }

  /** Every dot in turn. `gap` is how far it is from the boards. */
  *each(color: (x: number, y: number, gap: number, odd: boolean) => number): Generator<void> {
    const r = RINK.cornerRadius;
    for (let j = 0; j < ICE_ROWS; j++) {
      // A breath every so often, so that nothing on screen stops for it.
      if (j % 48 === 47) yield;
      const y = (j + 0.5) / RISE;
      const ey = Math.max(r + RINK.boards - y, y - (RINK.height - RINK.boards - r), 0);
      for (let x = 0; x < RINK.width; x++) {
        const ex = Math.max(r + RINK.boards - x, x - (RINK.width - RINK.boards - r), 0);
        this.px[j * RINK.width + x] = color(x, y, r - (ex && ey ? Math.hypot(ex, ey) : Math.max(ex, ey)), (x + j) % 2 === 1);
      }
    }
  }

  dot(x: number, y: number, color: number): void {
    const [i, j] = [Math.floor(x), Math.floor(y * RISE)];
    if (i >= 0 && i < RINK.width && j >= 0 && j < ICE_ROWS) this.px[j * RINK.width + i] = color;
  }

  /** A box, coloured wherever `test` holds, in two shades checkered together. */
  fill(x0: number, y0: number, x1: number, y1: number, pair: Pair, test: (x: number, y: number) => boolean): void {
    const [a, b] = pair.map(Sheet.pack) as [number, number];
    for (let j = Math.floor(y0 * RISE); j <= y1 * RISE; j++) {
      const y = (j + 0.5) / RISE;
      for (let x = Math.floor(x0); x <= x1; x++) if (test(x + 0.5, y)) this.dot(x, y, (x + j) % 2 ? a : b);
    }
  }

  /** A crack or a scratch: a wandering line that sometimes splits in two. */
  crack(rnd: Rnd, x: number, y: number, way: number, long: number, light: number, dark: number): void {
    for (let i = 0; i < long; i++) {
      way += (rnd() - 0.5) * 0.5;
      x += Math.cos(way);
      y += Math.sin(way);
      this.dot(x, y, light);
      if (i % 3) this.dot(x + 1, y + 1.2, dark);
      if (long - i > 24 && rnd() < 0.014) this.crack(rnd, x, y, way + (rnd() < 0.5 ? 0.8 : -0.8), (long - i) * 0.55, light, dark);
    }
  }

  done(): HTMLCanvasElement {
    this.g.putImageData(this.img, 0, 0);
    return this.canvas;
  }

  /** Words on the ice, as faint as asked. */
  words(text: string, y: number, color: string, size: number, strength: number): void {
    const [word, w] = makeCanvas(textWidth(text, size), size * 7);
    drawText(w, text, 0, 0, color, { size });
    this.g.globalAlpha = strength;
    this.g.imageSmoothingEnabled = false;
    this.g.drawImage(word, Math.round(CENTER_X - word.width / 2), Math.round((y - word.height / 2) * RISE), word.width, Math.round(word.height * RISE));
    this.g.globalAlpha = 1;
  }
}

/** Goal lines and creases, done by hand with a brush, so they wander. */
function brushed(sheet: Sheet, red: Pair, crease: Pair, wander: (x: number, y: number) => number): void {
  for (const side of [0, 1] as const) {
    const line = goalLineY(side);
    const out = outward(side);
    const [size, far] = [creaseSize(), creaseSize() + 11];
    sheet.fill(CENTER_X - far, line - far, CENTER_X + far, line + far, crease, (x, y) => (y - line) * out > 0 && Math.hypot(x - CENTER_X, y - line) < size - 1 + wander(x, y) * 3 && wander(x * 3, y * 3) > 0.32);
    sheet.fill(CENTER_X - far, line - far, CENTER_X + far, line + far, red, (x, y) => (y - line) * out > 0 && Math.abs(Math.hypot(x - CENTER_X, y - line) - size - wander(x, y) * 3) < 1.5);
    sheet.fill(0, line - 5, SIDE, line + 5, red, (x, y) => Math.abs(y - line - (wander(x, line) - 0.5) * 3) < 1.6 && wander(x * 4, y) > 0.2);
  }
}

/** A lake that froze slowly: deep and dark in places, with cracks, bubbles and blown snow. */
function* paintLake(): Generator<void, HTMLCanvasElement> {
  const sheet = new Sheet();
  const rnd = scatter(1207);
  const { pack } = Sheet;
  const shades = ['#84b4d0', '#90bed6', '#9cc8dc', '#a8d0e2', '#b2d8e8', '#bce0ee'].map(pack);
  const [snow, soft] = ['#f4faff', '#dcecf6'].map(pack) as [number, number];
  const [deep, fine, drift] = [bumps(3, 96), bumps(8, 17), bumps(5, 52)];
  yield* sheet.each((x, y, gap, odd) => {
    // Swept into the banks, but never quite all of it.
    const edge = gap - drift(x, y) * 15;
    if (edge < 1 || (edge < 6 && odd)) return snow;
    if (edge < 12 && odd) return soft;
    const blown = drift(x * 0.7 + 300, y) + fine(x, y) * 0.3;
    if (blown > 1.04) return odd ? snow : soft;
    if (blown > 0.98 && odd) return soft;
    const v = deep(x, y) * 0.72 + fine(x, y) * 0.28 + (rnd() - 0.5) * 0.16;
    return shades[Math.floor(clamp((v - 0.2) / 0.6, 0, 0.999) * shades.length)]!;
  });
  const [light, dark] = ['#ecf8ff', '#6c9cba'].map(pack) as [number, number];
  for (let i = 0; i < 24; i++) sheet.crack(rnd, rnd() * SIDE, rnd() * TOP, rnd() * 7, 70 + rnd() * 190, light, dark);
  // Bubbles caught on their way up.
  for (let i = 0; i < 34; i++) {
    const [x, y] = [rnd() * SIDE, rnd() * TOP];
    for (let k = 0; k < 9; k++) sheet.dot(x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 16, light);
  }
  yield;
  brushed(sheet, ['#c86074', '#d07084'], ['#80b4dc', '#8cbce0'], bumps(11, 9));
  // Somebody marked the middle too.
  sheet.fill(CENTER_X - 8, CENTER_Y - 8, CENTER_X + 8, CENTER_Y + 8, ['#c04c64', '#d06478'], (x, y) => Math.hypot(x - CENTER_X, y - CENTER_Y) < 5.5);
  return sheet.done();
}

/** Flooded with a garden hose, one cold night after another, and lit by whatever was in the garage. */
function* paintYardIce(): Generator<void, HTMLCanvasElement> {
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
    // Ripples where the hose ran, one flood over the last.
    const v = deep(x, y) * 0.55 + fine(x, y) * 0.25 + (Math.sin(y * 0.11 + deep(x, y) * 7) * 0.5 + 0.5) * 0.2 + (rnd() - 0.5) * 0.14;
    const shade = Math.floor(clamp((v - 0.15) / 0.65, 0, 0.999) * 5);
    // Light fades out in checkered steps.
    return glow * 1.15 + (rnd() - 0.5) * 0.2 > (odd ? 0.82 : 0.5) ? warm[shade]! : cold[shade]!;
  });
  const [light, dark] = ['#e4ecff', '#7888c0'].map(pack) as [number, number];
  for (let i = 0; i < 9; i++) sheet.crack(rnd, rnd() * SIDE, rnd() * TOP, rnd() * 7, 40 + rnd() * 90, light, dark);
  // Old marks, cut the night before.
  for (let i = 0; i < 90; i++) {
    const [cx, cy, r, from] = [rnd() * SIDE, rnd() * TOP, 24 + rnd() * 90, rnd() * 7];
    for (let k = 0; k < r * 0.8; k++) if (rnd() < 0.5) sheet.dot(cx + Math.cos(from + k / r) * r, cy + Math.sin(from + k / r) * r, i % 3 ? light : dark);
  }
  yield;
  // Leftover paint from the shed, and not quite a straight line among them.
  const wander = bumps(9, 30);
  const red: Pair = ['#b84860', '#c45c70'];
  sheet.fill(0, CENTER_Y - 14, SIDE, CENTER_Y + 14, red, (x, y) => Math.abs(y - CENTER_Y - (wander(x, 1) - 0.5) * 9) < 3.4 && fine(x * 2, y * 2) > 0.18);
  for (const y0 of [CENTER_Y - 116, CENTER_Y + 116]) {
    sheet.fill(0, y0 - 14, SIDE, y0 + 14, ['#5068b8', '#5c74c4'], (x, y) => Math.abs(y - y0 - (wander(x, y0) - 0.5) * 9) < 3 && fine(x * 2, y * 2) > 0.18);
  }
  sheet.fill(CENTER_X - 62, CENTER_Y - 62, CENTER_X + 62, CENTER_Y + 62, red, (x, y) => Math.abs(Math.hypot(x - CENTER_X, y - CENTER_Y) - 49 - wander(x, y) * 7) < 1.8);
  brushed(sheet, red, ['#7c90e0', '#8898e4'], bumps(2, 9));
  sheet.done();
  sheet.words('HOME ICE', CENTER_Y + 82, '#b84860', 4, 0.34);
  sheet.words('NO SLAPSHOTS', CENTER_Y - 190, '#5068b8', 2, 0.4);
  sheet.words('NEAR THE WINDOWS', CENTER_Y - 172, '#5068b8', 2, 0.4);
  return sheet.canvas;
}

/** Snow thrown up out of the way with shovels, over many mornings. */
function* paintBank(): Generator<void, HTMLCanvasElement> {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_FINE);
  const rnd = scatter(88);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const [W, H] = [canvas.width, canvas.height];
  const [lump, small] = [bumps(6, 34), bumps(7, 9)];
  const shades = ['#94b4d8', '#a8c4e4', '#bcd4ec', '#d0e2f4', '#e4f0fa', '#f4faff'];
  for (let x = 0; x < W; x += 2) {
    if (x % 256 === 254) yield;
    // The picture meets itself at the ends.
    const join = Math.min(1, Math.min(x, W - x) / 60);
    for (let y = 0; y < H; y += 2) {
      const v = 1.05 - (y / H) * 0.62 + ((lump(x, y * 1.4) - 0.5) * 0.55 + (small(x, y) - 0.5) * 0.3) * join;
      box(x, y, 2, 2, shades[Math.floor(clamp(v, 0, 0.999) * 6)]!);
    }
  }
  // Flat cuts from the blade of a shovel.
  for (let i = 0; i < 90; i++) {
    const [x, y, w] = [rnd() * (W - 60), 8 + rnd() * 36, 14 + rnd() * 26];
    for (let k = 0; k < 7; k++) box(Math.floor(x + k), Math.floor(y + k), Math.floor(w), 1, k ? 'rgba(255, 255, 255, 0.4)' : '#98b8dc');
    box(Math.floor(x + 7), Math.floor(y + 7), Math.floor(w), 1, '#88a8d0');
  }
  // Pucks that went in and never came out, and a few twigs.
  for (let i = 0; i < 16; i++) box(Math.floor(rnd() * W), 26 + Math.floor(rnd() * 22), 5, 3, '#303848');
  for (let i = 0; i < 26; i++) box(Math.floor(rnd() * W), 10 + Math.floor(rnd() * 34), 1, 5, '#786050');
  box(0, H - 5, W, 2, '#7c9cc4');
  box(0, H - 3, W, 3, '#f8fcff');
  return canvas;
}

/** Odd planks, whatever paint was left over, and a few things nailed on. */
function paintPlanks(): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(BOARD_WIDE * BOARD_FINE, 32 * BOARD_FINE);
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
  sign(60, 'GO TEAM', '#b83040', '#e8e0c8');
  sign(196, 'LEMONADE 25C', '#285898', '#f0d868');
  sign(352, 'KEEP OFF GRASS', '#ffffff', '#40805c');
  sign(540, 'LOST: 40 PUCKS', '#30343f', '#d8d8e0');
  sign(716, 'MOM SAYS 8 PM', '#b83040', '#e8e0c8');
  sign(888, 'HOME', '#ffffff', '#4878a8');
  for (let i = 0; i < 90; i++) box(rnd() * W, 6 + rnd() * 18, 1 + rnd() * 2, 0.5 + rnd(), '#30242c');
  // Snow has blown in along the bottom.
  for (let x = 0; x < W; x++) box(x, 29 - rnd() * 3, 1, 6, '#dce4f8');
  return canvas;
}

// -------------------------------------------------------------------- shapes

const blankMeshes = (): ArenaMeshes => ({
  ice: new Mesh(), solid: new Mesh(), boards: new Mesh(), fans: new Mesh(), screens: new Mesh(), flags: new Mesh(), ribbon: new Mesh(), roof: new Mesh(), pennants: new Mesh(), nearSteps: new Mesh(), nearFans: new Mesh(),
});

const out = (s: Step, d: number) => [s.x + s.nx * d, s.y + s.ny * d] as const;

/** The ice, cut to its rounded shape as a fan from the middle. */
function layIce(ice: Mesh): void {
  const rim = edge(RINK.boards - 1, 60);
  for (let i = 0; i + 1 < rim.length; i++) {
    for (const s of [{ x: CENTER_X, y: CENTER_Y }, rim[i]!, rim[i + 1]!]) ice.data.push(s.x, s.y, 0, s.x / RINK.width, (s.y * RISE) / ICE_ROWS, ...WHITE);
  }
}

/** Snow, all the way to the horizon. */
function layGround(solid: Mesh, near: string, far: string): void {
  const ring = (from: number, to: number, a: Color, b: Color) => {
    const path = edge(from, 60);
    for (let i = 0; i + 1 < path.length; i++) {
      const [p, q] = [path[i]!, path[i + 1]!];
      solid.quad([p.x, p.y, -0.5], [q.x, q.y, -0.5], [...out(q, from - to), -0.5], [...out(p, from - to), -0.5], NONE, a, b);
    }
  };
  ring(RINK.boards - 1, -160, tint(near, 1, Stuff.Snow), tint(near, 1, Stuff.Snow));
  ring(-160, -1500, tint(near, 1, Stuff.Snow), tint(far, 1, Stuff.Snow));
}

/** Something round and pointed, from `sides` flat faces, lit from the left. */
function cone(m: Mesh, x: number, y: number, z0: number, r0: number, z1: number, r1: number, hex: string, sides = 7, turn = 0, stuff = 1): void {
  for (let i = 0; i < sides; i++) {
    const [a, b] = [turn + (i / sides) * Math.PI * 2, turn + ((i + 1) / sides) * Math.PI * 2];
    const mid = (a + b) / 2;
    const light = 0.84 - Math.cos(mid) * 0.2 + Math.sin(mid) * 0.08;
    const at = (t: number, r: number, z: number): V => [x + Math.cos(t) * r, y + Math.sin(t) * r, z];
    m.quad(at(a, r0, z0), at(b, r0, z0), at(b, r1, z1), at(a, r1, z1), NONE, tint(hex, light, stuff));
  }
}

/** A pine with snow on its branches. */
function pine(m: Mesh, rnd: Rnd, x: number, y: number, tall: number, green: string, snow: string): void {
  const wide = tall * (0.27 + rnd() * 0.06);
  const turn = rnd() * 3;
  cone(m, x, y, -1, tall * 0.045, tall * 0.2, tall * 0.04, '#5c4438', 5, turn);
  for (let k = 0; k < 4; k++) {
    const [low, high] = [tall * (0.13 + k * 0.2), tall * (0.45 + k * 0.185)];
    const r = wide * (1 - k * 0.22);
    const cut = 0.42 + rnd() * 0.16;
    cone(m, x, y, low, r, low + (high - low) * cut, r * (1 - cut) * 1.06, green, 7, turn + k);
    cone(m, x, y, low + (high - low) * cut, r * (1 - cut) * 1.12, high, 0, snow, 7, turn + k);
  }
}

/** A tree that has lost its leaves. */
function bare(m: Mesh, rnd: Rnd, x: number, y: number, tall: number, bark: string): void {
  const branch = (px: number, py: number, pz: number, dx: number, dy: number, long: number, thick: number, left: number) => {
    const [qx, qy, qz] = [px + dx * long, py + dy * long, pz + long * (0.95 - Math.hypot(dx, dy) * 0.4)];
    m.quad([px - thick, py, pz], [px + thick, py, pz], [qx + thick * 0.7, qy, qz], [qx - thick * 0.7, qy, qz], NONE, tint(bark, 0.9 + rnd() * 0.2));
    m.quad([px, py - thick, pz], [px, py + thick, pz], [qx, qy + thick * 0.7, qz], [qx, qy - thick * 0.7, qz], NONE, tint(bark, 0.7));
    if (left > 0) for (let i = 0; i < 3; i++) branch(qx, qy, qz, dx + (rnd() - 0.5) * 1.5, dy + (rnd() - 0.5) * 1.5, long * (0.55 + rnd() * 0.2), thick * 0.62, left - 1);
  };
  branch(x, y, 0, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2, tall * 0.36, tall * 0.03, 3);
}

/** A ring far away: the sky, or a line of hills. `at` gives the height round the circle. */
function horizon(m: Mesh, away: number, steps: number, low: (a: number) => number, high: (a: number) => number, from: Color, to: Color): void {
  const at = (i: number, z: (a: number) => number): V => {
    const a = (i / steps) * Math.PI * 2;
    return [CENTER_X + Math.cos(a) * away, CENTER_Y + Math.sin(a) * away, z(a)];
  };
  for (let i = 0; i < steps; i++) m.quad(at(i, low), at(i + 1, low), at(i + 1, high), at(i, high), NONE, from, to);
}

const ridge = (seed: number, base: number, rough: number) => {
  const [big, small] = [bumps(seed, 1), bumps(seed + 9, 0.14)];
  return (a: number) => base + (big(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9) - 0.3) * base * 1.3 + small(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9) * rough;
};

/** Nets that have been left out all winter are the same nets. */
const nets = (all: ArenaMeshes): void => {
  buildNet(all, 0);
  buildNet(all, 1);
};

/** A sign on two posts. `row` is which one, from the picture they are painted on. */
function sign(all: ArenaMeshes, x: number, y: number, z: number, w: number, h: number, row: number): void {
  for (const dx of [-w * 0.36, w * 0.36]) all.solid.box(x + dx - 1.2, y - 2.4, 0, x + dx + 1.2, y - 0.6, z + h + 2, '#6c5040');
  all.solid.box(x - w / 2 - 0.8, y - 0.8, z - 0.8, x + w / 2 + 0.8, y - 0.2, z + h + 0.8, '#4c3428');
  all.flags.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y, z + h], [x - w / 2, y, z + h], [0, row / 4, 1, (row + 1) / 4], WHITE);
}

function paintSigns(lines: readonly (readonly [string, string, string])[]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(128, 128);
  lines.forEach(([text, ink, ground], i) => {
    g.fillStyle = ground;
    g.fillRect(0, i * 32, 128, 32);
    g.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (const y of [10, 21]) g.fillRect(0, i * 32 + y, 128, 1);
    const size = textWidth(text, 2) <= 122 ? 2 : 1;
    drawText(g, text, 64, i * 32 + 16 - size * 3.5, ink, { size, align: 0.5 });
  });
  return canvas;
}

function buildPond(): ArenaMeshes {
  const all = blankMeshes();
  const { solid, roof } = all;
  const rnd = scatter(3301);
  layIce(all.ice);
  layGround(solid, '#eef6ff', '#dcebfa');

  // Snowbanks: a cut face towards the ice, a round top, and a long slope down behind.
  const inner = edge(RINK.boards, 13);
  const lump = bumps(12, 1);
  const low = (s: Step) => { const n = clamp(s.ny * 1.4, 0, 1); return n * n * (3 - 2 * n); };
  const last = inner.length - 1;
  const heights = inner.map((s, i) => {
    const n = lump((i % last) * 0.42, 3) * 0.75 + lump((i % last) * 1.3, 8) * 0.35;
    return (15 + n * 13) * (1 - low(s) * 0.82);
  });
  const lean = inner.map((_, i) => LEAN - 3 + lump((i % last) * 0.6, 20) * 7);
  const snow = tint('#f8fcff', 1, Stuff.Snow);
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [ha, hb, la, lb] = [heights[i]!, heights[i + 1]!, lean[i]!, lean[i + 1]!];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, lb), hb], [...out(a, la), ha], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1], WHITE);
    solid.quad([...out(a, la), ha], [...out(b, lb), hb], [...out(b, lb + 13), hb + 2], [...out(a, la + 13), ha + 2], NONE, snow);
    solid.quad([...out(a, la + 13), ha + 2], [...out(b, lb + 13), hb + 2], [...out(b, lb + 42), -0.4], [...out(a, la + 42), -0.4], NONE, tint('#dce8f6', 1, Stuff.Snow), tint('#e8f2fc', 1, Stuff.Snow));
  });
  nets(all);

  // Pines all round, thinning out by the ice. Those in front are low, to see over.
  const [green, snowy] = [['#2c5c4c', '#34685a', '#28544c'], '#f0f8ff'] as const;
  const plant = (x: number, y: number, tall: number) => pine(y > TOP ? all.nearSteps : solid, rnd, x, y, tall, green[Math.floor(rnd() * 3)]!, snowy);
  const free = (x: number, y: number) => !(x > 40 && x < 200 && y < 0) && !(y > 210 && y < 400 && x < 0) && !(x > SIDE && y > 380 && y < 560);
  for (let i = 0; i < 150; i++) {
    const [a, r] = [rnd() * Math.PI * 2, rnd()];
    const [x, y] = [CENTER_X + Math.cos(a) * (430 + r * 520), CENTER_Y + Math.sin(a) * (690 + r * 460)];
    if (free(x, y)) plant(x, y, 90 + rnd() * 90);
  }
  // The ones that can be seen from above, just past the banks.
  for (let y = -30; y < TOP; y += 62) for (const side of [-1, 1]) {
    const at = y + (rnd() - 0.5) * 40;
    const x = side < 0 ? -96 - rnd() * 60 : SIDE + 96 + rnd() * 60;
    if (free(x, at)) plant(x, at, 66 + rnd() * 50);
  }
  // And a few small ones right behind the snow.
  for (const [x, y, tall] of [[-64, 40, 44], [-72, 92, 58], [-66, 196, 40], [-70, 588, 52], [-64, 734, 44], [-74, 806, 60], [SIDE + 66, 64, 56], [SIDE + 70, 150, 44], [SIDE + 64, 214, 50], [SIDE + 72, 410, 42], [SIDE + 66, 540, 54], [SIDE + 74, 812, 46], [SIDE + 68, 880, 58]] as const) pine(solid, rnd, x, y, tall, green[1]!, snowy);
  for (let x = -40; x < SIDE + 60; x += 58) if (free(x, -10)) plant(x + rnd() * 22, -112 - rnd() * 46, 76 + rnd() * 60);

  // A dock, frozen in for the winter, with a rowing boat upside down beside it.
  solid.box(92, -190, 0, 126, -44, 7, '#a88460', Stuff.Wood);
  for (const y of [-46, -96, -146]) for (const x of [91, 125]) solid.box(x - 2, y - 2, 0, x + 2, y + 2, 14, '#6c5040');
  solid.box(94, -188, 7, 124, -120, 8, '#f4faff', Stuff.Snow);
  for (let k = 0; k < 5; k++) solid.box(158 - 13 + k * 2.4, -112 + k * 2, k * 2.6, 158 + 13 - k * 2.4, -52 - k * 2, k * 2.6 + 2.6, k % 2 ? '#c04040' : '#d85048');
  solid.box(156, -108, 13, 160, -56, 15, '#f4faff');

  // A fire, with logs to sit on.
  const [fx, fy] = FIRE;
  for (let i = 0; i < 9; i++) cone(solid, fx + Math.cos(i * 0.7) * 11, fy + Math.sin(i * 0.7) * 11, 0, 3.4, 4, 2, i % 2 ? '#8c94a0' : '#707884', 5, i);
  for (let i = 0; i < 4; i++) solid.box(fx - 7 + i * 3, fy - 5, 1, fx - 4.5 + i * 3, fy + 5, 4 + (i % 2) * 2, i % 2 ? '#54382c' : '#442c24');
  for (const [x, y, dx, dy] of [[fx - 4, fy - 34, 24, 5], [fx - 34, fy, 5, 22]] as const) {
    solid.box(x - dx, y - dy, 0, x + dx, y + dy, 9, '#7c5c44', Stuff.Logs);
    solid.box(x - dx, y - dy, 9, x + dx, y + dy, 10, '#d8c0a0');
  }
  // Where anyone sent off has to sit.
  for (const dy of [-37, 37]) solid.box(SIDE + 29, CENTER_Y + dy - 13, 0, SIDE + 39, CENTER_Y + dy + 13, 8, '#7c5c44', Stuff.Logs);
  // A snowman with a stick, a sledge, bags and a shovel.
  const [mx, my] = [SIDE + 62, 300];
  for (const [z, r] of [[0, 11], [17, 8.5], [30, 6.4]] as const) {
    cone(solid, mx, my, z, r * 0.7, z + r * 0.8, r, '#f8fcff', 9);
    cone(solid, mx, my, z + r * 0.8, r, z + r * 1.6, r * 0.62, '#ffffff', 9);
  }
  cone(solid, mx, my, 40, 5, 48, 4.4, '#282c38', 8);
  cone(solid, mx, my, 39.4, 7.4, 40.6, 7.4, '#282c38', 8);
  solid.box(mx - 8, my + 4, 26, mx + 8, my + 8, 28.6, '#c83040');
  solid.box(mx - 0.8, my + 5, 33.5, mx + 0.8, my + 10, 35, '#f08030');
  for (const dx of [-2.4, 2.4]) solid.box(mx + dx - 0.8, my + 5.4, 36, mx + dx + 0.8, my + 6.6, 37.6, '#181820');
  solid.box(mx + 13, my, 0, mx + 14.4, my + 1.4, 46, '#c89448');
  solid.box(mx + 13, my, 0, mx + 21, my + 1.4, 3, '#202028');
  solid.box(-78, 512, 3, -56, 556, 5.5, '#c84040', Stuff.Wood);
  for (const x of [-78, -58]) solid.box(x, 508, 0, x + 2, 562, 3, '#a0a8b8');
  for (const [x, y, c] of [[-62, 420, '#285898'], [-60, 440, '#303848'], [SIDE + 60, 610, '#a03038']] as const) {
    solid.box(x - 9, y - 5, 0, x + 9, y + 5, 8, c);
    solid.box(x - 6, y - 1, 8, x + 6, y + 1, 9.4, '#181820');
  }
  solid.box(SIDE + 50, 640, 0, SIDE + 52, 642, 40, '#c89448');
  solid.box(SIDE + 45, 640, 0, SIDE + 57, 643, 11, '#3868b0');
  sign(all, 330, -66, 12, 62, 15, 0);
  sign(all, SIDE + 72, 760, 12, 50, 12.5, 1);
  // Somebody's way down to the lake.
  for (let i = 0; i < 26; i++) solid.box(210 + Math.sin(i * 0.4) * 9 + (i % 2) * 7, -56 - i * 9, -0.4, 214 + Math.sin(i * 0.4) * 9 + (i % 2) * 7, -50 - i * 9, -0.1, '#b8cce4');

  // Down on the ice there is a sky, and hills, and a cabin with its stove lit.
  horizon(roof, 1420, 40, () => -20, () => 330, tint('#e4f0fa', 1), tint('#b0d4f4', 1));
  horizon(roof, 1420, 40, () => 330, () => 1300, tint('#b0d4f4', 1), tint('#5c9ce0', 1));
  horizon(roof, 1340, 120, () => -20, ridge(4, 250, 40), tint('#c8dcee', 1), tint('#a8c0dc', 1));
  horizon(roof, 1200, 170, () => -20, ridge(15, 120, 60), tint('#8cacbc', 1), tint('#64889c', 1));
  horizon(roof, 1080, 220, () => -20, ridge(31, 50, 60), tint('#4c7474', 1), tint('#40646c', 1));
  const [cx, cy] = [400, -520];
  solid.box(cx - 60, cy - 40, 0, cx + 60, cy + 40, 54, '#8c6448', Stuff.Logs);
  for (const dir of [-1, 1]) solid.quad([cx - 70, cy + dir * 50, 48], [cx + 70, cy + dir * 50, 48], [cx + 70, cy, 96], [cx - 70, cy, 96], NONE, tint(dir > 0 ? '#ffffff' : '#d0e0f0', 1, Stuff.Snow));
  for (const x of [cx - 60, cx + 60]) solid.quad([x, cy - 40, 54], [x, cy + 40, 54], [x, cy, 94], [x, cy, 94], NONE, tint('#74503c', 1, Stuff.Logs));
  solid.box(cx + 26, cy - 8, 70, cx + 40, cy + 8, 112, '#8c8078', Stuff.Concrete);
  for (const x of [cx - 38, cx + 22]) {
    solid.box(x, cy + 40, 18, x + 22, cy + 41, 38, '#f0f0f0');
    solid.box(x + 2, cy + 41, 20, x + 20, cy + 41.6, 36, '#ffd880');
    solid.box(x + 10, cy + 41.6, 20, x + 12, cy + 42, 36, '#f0f0f0');
  }
  solid.box(cx - 9, cy + 40, 0, cx + 9, cy + 41, 36, '#a83c34');
  return all;
}

/** Where the fire is on the pond. */
export const FIRE = [-84, 330] as const;
/** Bulbs hung round the yard. */
export interface Bulb { x: number; y: number; z: number; color: readonly number[] }
export const BULBS: readonly Bulb[] = (() => {
  const hues = ['#ffd070', '#ff7060', '#70e090', '#70a8ff', '#ffb050'].map((c) => rgb(c).map((v) => v / 255));
  const list: Bulb[] = [];
  const string = (x0: number, y0: number, x1: number, y1: number, z: number, n: number) => {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      list.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z - Math.sin(t * Math.PI) * 11, color: hues[list.length % hues.length]! });
    }
  };
  for (const x of [-34, SIDE + 34]) for (let k = 0; k < 5; k++) string(x, -8 + k * 186, x, 178 + k * 186, 62, 7);
  for (let k = 0; k < 3; k++) string(-34 + k * (548 / 3), -40, -34 + (k + 1) * (548 / 3), -40, 62, 7);
  return list;
})();

/** How high the lights over the ice are: out of the way of every camera. */
export const HANG = 185;

function buildYard(): ArenaMeshes {
  const all = blankMeshes();
  const { solid, roof, nearSteps } = all;
  const rnd = scatter(912);
  layIce(all.ice);
  layGround(solid, '#5868a4', '#30386a');

  // Low boards of odd planks, held up from behind with stakes.
  const inner = edge(RINK.boards, 24);
  const low = (s: Step) => { const n = clamp(s.ny * 1.4, 0, 1); return n * n * (3 - 2 * n); };
  const high = (s: Step) => 18 + (2 - 18) * low(s);
  inner.slice(1).forEach((b, i) => {
    const a = inner[i]!;
    const [ra, rb] = [high(a), high(b)];
    all.boards.quad([a.x, a.y, 0], [b.x, b.y, 0], [...out(b, LEAN - 3), rb], [...out(a, LEAN - 3), ra], [a.along / BOARD_WIDE, 0, b.along / BOARD_WIDE, 1], WHITE);
    solid.quad([...out(a, LEAN - 3), ra], [...out(b, LEAN - 3), rb], [...out(b, LEAN + 2), rb], [...out(a, LEAN + 2), ra], NONE, tint(i % 4 ? '#c89860' : '#b88850', 1));
    solid.quad([...out(a, LEAN + 2), 0], [...out(b, LEAN + 2), 0], [...out(b, LEAN + 2), rb], [...out(a, LEAN + 2), ra], NONE, tint('#5c4034', 1, Stuff.Wood));
    if (i % 2) return;
    const [x, y] = out(a, LEAN + 5);
    solid.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, ra + 2, '#7c5840');
  });
  nets(all);

  // A tall fence with snow along the top.
  const fence = (m: Mesh, x0: number, y0: number, x1: number, y1: number) => {
    m.box(Math.min(x0, x1) - 1.5, Math.min(y0, y1) - 1.5, 0, Math.max(x0, x1) + 1.5, Math.max(y0, y1) + 1.5, 44, '#6c4c44', Stuff.Wood);
    m.box(Math.min(x0, x1) - 2.4, Math.min(y0, y1) - 2.4, 44, Math.max(x0, x1) + 2.4, Math.max(y0, y1) + 2.4, 47, '#c8d4f4');
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 60);
    for (let i = 0; i <= n; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
      m.box(x - 3, y - 3, 0, x + 3, y + 3, 50, '#543830');
      m.box(x - 3.6, y - 3.6, 50, x + 3.6, y + 3.6, 53, '#dce6fc');
    }
  };
  for (const x of [-128, SIDE + 128]) fence(solid, x, -170, x, TOP + 70);
  fence(solid, -128, -170, 20, -170);
  fence(solid, SIDE - 10, -170, SIDE + 128, -170);
  fence(nearSteps, -128, TOP + 74, SIDE + 128, TOP + 74);

  // The back of the house: siding, warm windows, a deck, and a roof full of snow.
  const [l, r, wall] = [36, SIDE - 36, -128];
  const face = (x0: number, x1: number, z0: number, z1: number, hex: string, d = 0, stuff = 1) => solid.quad([x0, wall + d, z0], [x1, wall + d, z0], [x1, wall + d, z1], [x0, wall + d, z1], NONE, tint(hex, 1, stuff));
  solid.box(l, wall - 150, 0, r, wall, 128, '#7c84b0', Stuff.Siding);
  const glass = (x: number, z: number, w: number, h: number) => {
    face(x - 3, x + w + 3, z - 3, z + h + 3, '#e4e8f8', 0.5);
    solid.quad([x, wall + 1, z], [x + w, wall + 1, z], [x + w, wall + 1, z + h], [x, wall + 1, z + h], NONE, [1.15, 0.72, 0.34, 1], [1.25, 1.02, 0.6, 1]);
    // Curtains, somebody's lamp, and bars across.
    face(x, x + w * 0.16, z, z + h, '#c86850', 1.2);
    face(x + w * 0.84, x + w, z, z + h, '#c86850', 1.2);
    face(x + w / 2 - 0.8, x + w / 2 + 0.8, z, z + h, '#e4e8f8', 1.4);
    face(x, x + w, z + h * 0.52, z + h * 0.52 + 1.4, '#e4e8f8', 1.4);
    face(x - 5, x + w + 5, z - 6, z - 3, '#dce6fc', 3);
  };
  glass(l + 24, 40, 62, 34);
  glass(r - 92, 40, 66, 34);
  for (const x of [l + 34, CENTER_X - 22, r - 82]) glass(x, 94, 44, 24);
  // Glass doors on to the deck, with everyone's boots beside them.
  glass(CENTER_X - 32, 13, 64, 60);
  const deck = -62;
  solid.box(l + 6, wall, 0, r - 6, deck, 10, '#8c6458', Stuff.Wood);
  solid.box(CENTER_X - 26, deck, 0, CENTER_X + 26, deck + 9, 6, '#7c584c', Stuff.Wood);
  for (const [x0, x1] of [[l + 6, CENTER_X - 28], [CENTER_X + 28, r - 6]] as const) {
    solid.box(x0, deck - 2, 24, x1, deck, 26, '#e4e8f8');
    for (let x = x0; x <= x1; x += 9) solid.box(x, deck - 1.6, 10, x + 1.6, deck - 0.4, 24, '#c8d0ec');
  }
  for (let i = 0; i < 5; i++) solid.box(CENTER_X + 42 + i * 6, wall + 3, 10, CENTER_X + 45.4 + i * 6, wall + 9, 14 + (i % 2) * 2, ['#c83040', '#3060a8', '#e0a030', '#30343f', '#489068'][i]!);
  // Something for the barbecue, left out under a cap of snow.
  solid.box(l + 26, wall + 14, 10, l + 48, wall + 30, 28, '#30343f');
  solid.box(l + 25, wall + 13, 28, l + 49, wall + 31, 32, '#dce6fc');
  for (const dir of [-1, 1]) {
    const y = wall - 75 + dir * 96;
    solid.quad([l - 14, y, 122], [r + 14, y, 122], [r + 14, wall - 75, 206], [l - 14, wall - 75, 206], NONE, tint(dir > 0 ? '#c4d0f4' : '#8490c0', 1, Stuff.Snow));
  }
  solid.box(l - 14, wall + 19, 119, r + 14, wall + 21, 123, '#e4e8f8');
  for (let x = l; x < r; x += 7) if (rnd() < 0.7) solid.box(x, wall + 20, 119 - 3 - rnd() * 8, x + 1.4, wall + 21, 119, '#d0e4ff');
  for (const x of [l, r]) solid.quad([x, wall - 150, 126], [x, wall, 126], [x, wall - 75, 204], [x, wall - 75, 204], NONE, tint('#6c74a0', 1, Stuff.Siding));
  solid.box(r - 86, wall - 96, 150, r - 60, wall - 70, 236, '#885048', Stuff.Concrete);
  solid.box(r - 88, wall - 98, 236, r - 58, wall - 68, 240, '#dce6fc');

  // A shed, a dog house, logs for the stove, and a sledge against the fence.
  const house = (x: number, y: number, w: number, d: number, h: number, hex: string) => {
    solid.box(x - w, y - d, 0, x + w, y + d, h, hex, Stuff.Wood);
    for (const dir of [-1, 1]) solid.quad([x + dir * (w + 4), y - d - 4, h - 2], [x + dir * (w + 4), y + d + 4, h - 2], [x, y + d + 4, h + w * 0.8], [x, y - d - 4, h + w * 0.8], NONE, tint(dir < 0 ? '#dce6fc' : '#a8b4dc', 1, Stuff.Snow));
    solid.quad([x - w, y + d + 0.2, h - 1], [x + w, y + d + 0.2, h - 1], [x, y + d + 0.2, h + w * 0.72], [x, y + d + 0.2, h + w * 0.72], NONE, tint(hex, 0.85, Stuff.Wood));
  };
  house(SIDE + 92, 130, 26, 34, 40, '#8c4c48');
  solid.box(SIDE + 82, 164.4, 0, SIDE + 102, 165, 32, '#4c2c2c');
  house(-92, 560, 13, 13, 15, '#b05048');
  solid.box(-98, 573.4, 0, -86, 574, 11, '#201820');
  for (let k = 0; k < 4; k++) for (let i = 0; i < 9 - k; i++) solid.box(-118, 180 + i * 8 + k * 4, k * 6, -96, 187 + i * 8 + k * 4, k * 6 + 5.6, i % 2 ? '#8c6450' : '#a07860');
  solid.box(-120, 178, 24, -94, 256, 26, '#dce6fc');
  solid.box(SIDE + 120, 420, 4, SIDE + 124, 462, 26, '#c84040', Stuff.Wood);
  // Garden chairs for anyone sent off, and one for whoever is keeping score.
  for (const dy of [-37, 37]) {
    const y = CENTER_Y + dy;
    solid.box(SIDE + 28, y - 9, 6, SIDE + 42, y + 9, 8, '#d8e0f4');
    solid.box(SIDE + 41, y - 9, 8, SIDE + 43, y + 9, 24, dy < 0 ? '#c84848' : '#4878c0');
    for (const x of [29, 40]) for (const d of [-8, 7]) solid.box(SIDE + x, y + d, 0, SIDE + x + 1.4, y + d + 1.4, 6, '#a0a8c0');
  }
  solid.box(SIDE + 30, CENTER_Y - 13, 0, SIDE + 48, CENTER_Y + 13, 10, '#8c6458', Stuff.Wood);
  for (const [dy, c] of [[-7, '#c83040'], [0, '#f0f0f0'], [6, '#489068']] as const) solid.box(SIDE + 34, CENTER_Y + dy, 10, SIDE + 37.4, CENTER_Y + dy + 3.4, 14, c);
  // Things that get left on lawns.
  solid.box(-66, 700, 0, -46, 712, 9, '#a03038');
  solid.box(-64, 716, 0, -48, 726, 8, '#30343f');
  solid.box(SIDE + 48, 700, 0, SIDE + 50, 702, 42, '#c89448');
  solid.box(SIDE + 43, 700, 0, SIDE + 55, 703, 11, '#e0a030');
  sign(all, SIDE + 74, 640, 14, 56, 14, 0);
  sign(all, -78, 330, 14, 50, 12.5, 1);

  // Posts for the lights, the wire between them, and the bulbs themselves.
  const posts = [...[-34, SIDE + 34].flatMap((x) => Array.from({ length: 6 }, (_, k) => [x, -8 + k * 186] as const)), ...Array.from({ length: 4 }, (_, k) => [-34 + k * (548 / 3), -40] as const)];
  for (const [x, y] of posts) {
    solid.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, 63, '#6c5048');
    solid.box(x - 2.2, y - 2.2, 63, x + 2.2, y + 2.2, 65, '#dce6fc');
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
  // More overhead, crossing the ice. The high camera is above them, and leaves them out.
  for (const y of [150, 330, 510, 690]) {
    for (const x of [-34, SIDE + 34]) roof.box(x - 2, y - 2, 0, x + 2, y + 2, HANG + 16, '#6c5048');
    const at = (t: number): V => [-34 + t * 548, y, HANG + 14 - Math.sin(t * Math.PI) * 14];
    for (let i = 0; i < 22; i++) {
      const [a, b] = [at(i / 22), at((i + 1) / 22)];
      roof.quad(a, b, [b[0], b[1], b[2] + 0.7], [a[0], a[1], a[2] + 0.7], NONE, wire);
      if (i) bulb(roof, { x: a[0], y: a[1], z: a[2], color: BULBS[i % 5]!.color });
    }
  }

  // Beyond the fence: bare trees, pines, and the neighbours.
  for (let i = 0; i < 34; i++) {
    const [a, d] = [rnd() * Math.PI * 2, rnd()];
    const [x, y] = [CENTER_X + Math.cos(a) * (460 + d * 420), CENTER_Y + Math.sin(a) * (730 + d * 360)];
    if (x > l - 50 && x < r + 50 && y < 0) continue;
    const m = y > TOP ? nearSteps : solid;
    if (rnd() < 0.5) bare(m, rnd, x, y, 130 + rnd() * 80, '#3c3448');
    else pine(m, rnd, x, y, 110 + rnd() * 80, '#243c50', '#8c9ccc');
  }
  for (const [x, y] of [[-88, 60], [-90, 800], [SIDE + 88, 800], [SIDE + 92, 300]] as const) pine(solid, rnd, x, y, 44 + rnd() * 18, '#2c4c5c', '#a4b4e0');
  const dark = (z: number, top: number, from: string, to: string) => horizon(roof, 1420, 40, () => z, () => top, tint(from, 1), tint(to, 1));
  dark(-20, 260, '#4c4c84', '#30386c');
  dark(260, 1300, '#30386c', '#0c1030');
  // Rooftops with somebody still up.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.1;
    const [x, y, w, h] = [CENTER_X + Math.cos(a) * 900, CENTER_Y + Math.sin(a) * 1050, 60 + rnd() * 40, 60 + rnd() * 40];
    roof.box(x - w, y - w, 0, x + w, y + w, h, '#282c54');
    for (const dir of [-1, 1]) roof.quad([x - w - 8, y + dir * (w + 8), h], [x + w + 8, y + dir * (w + 8), h], [x + w + 8, y, h + 50], [x - w - 8, y, h + 50], NONE, tint('#7480b8', 1));
    for (const dx of [-0.6, 0.15]) if (rnd() < 0.75) for (const dir of [-1, 1]) roof.box(x + w * dx, y + dir * w - 1, h * 0.4, x + w * (dx + 0.4), y + dir * w + 1, h * 0.75, '#ffc868');
  }
  // Stars, and the moon.
  const inSky = (a: number, z: number, size: number, c: Color) => {
    const [x, y] = [CENTER_X + Math.cos(a) * 1400, CENTER_Y + Math.sin(a) * 1400];
    const [ox, oy] = [-Math.sin(a) * size, Math.cos(a) * size];
    roof.quad([x - ox, y - oy, z - size], [x + ox, y + oy, z - size], [x + ox, y + oy, z + size], [x - ox, y - oy, z + size], NONE, c);
  };
  for (let i = 0; i < 190; i++) inSky(rnd() * Math.PI * 2, 170 + rnd() ** 1.5 * 900, 1.4 + rnd() * 2.4, rnd() < 0.7 ? [1, 1, 1, 1] : [1, 0.88, 0.66, 1]);
  for (let k = -5; k <= 5; k++) {
    const half = Math.sqrt(36 - k * k) * 5;
    const [a, z] = [-Math.PI / 2 + 0.42, 430 + k * 5];
    const [x, y] = [CENTER_X + Math.cos(a) * 1390, CENTER_Y + Math.sin(a) * 1390];
    roof.quad([x - half * 0.92, y - half * 0.38, z - 2.6], [x + half * 0.92, y + half * 0.38, z - 2.6], [x + half * 0.92, y + half * 0.38, z + 2.6], [x - half * 0.92, y - half * 0.38, z + 2.6], NONE, k % 4 === 0 ? [0.92, 0.9, 0.8, 1] : [1, 0.98, 0.88, 1]);
  }
  return all;
}

/** Everything needed to draw one of these places. */
export interface Scenery {
  meshes: ArenaMeshes;
  ice: HTMLCanvasElement;
  boards: HTMLCanvasElement;
  signs: HTMLCanvasElement;
}

/** Makes a place a piece at a time, so that it can be spread over a few frames. */
export function* makeScenery(place: Outdoors): Generator<void, Scenery> {
  const pond = place === 'pond';
  const meshes = pond ? buildPond() : buildYard();
  yield;
  const ice = yield* pond ? paintLake() : paintYardIce();
  yield;
  const boards = pond ? yield* paintBank() : paintPlanks();
  const signs = paintSigns(pond
    ? [['LOON LAKE', '#ffffff', '#40745c'], ['ICE IS THICK', '#b83040', '#e8e0c8']]
    : [['BEDTIME 9 PM', '#b83040', '#e8e0c8'], ['BEWARE OF DOG', '#30343f', '#f0d868']]);
  return { meshes, ice, boards, signs };
}

/** How each place is lit: what every colour is multiplied by, and the colour past the end of everything. */
export const LIGHTING: Record<Place, { tone: V; far: V }> = {
  arena: { tone: [1, 1, 1], far: [0.03, 0.03, 0.05] },
  pond: { tone: [1, 1, 1], far: [0.89, 0.94, 0.98] },
  backyard: { tone: [0.9, 0.9, 1], far: [0.16, 0.18, 0.36] },
};
