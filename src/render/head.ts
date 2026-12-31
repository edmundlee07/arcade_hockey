import { drawText, makeCanvas } from './text';
import { rgb } from './palette';
import type { P3 } from './mold';

/**
 * Heads and helmets as real triangle meshes. A head is sculpted once from soft
 * shapes (skull, brow, cheekbones, nose, lips, jaw, ears), and each player is
 * the same sculpture with their own measurements. Rays going in from outside
 * find its surface, so every head has the same grid of corners, and the grid is
 * also what the skin is painted on: a colour is chosen by where it is on the
 * face, so paint and shape always agree.
 *
 * Directions are ahead, right and up from the middle of the head, which is
 * about nine units tall.
 */

/** A face's own measurements. 0 is the usual one, about -1 to 1 either way. */
export interface Face {
  jaw?: number; chin?: number; nose?: number; nostrils?: number; bridge?: number; brow?: number; cheeks?: number; lips?: number; wide?: number; eyes?: number;
}
export interface Skin {
  skin: string; hair: string; eyes: string;
  beard: '' | 'stubble' | 'full' | 'goatee' | 'moustache';
  mark?: 'scar' | 'freckles' | 'plaster' | 'black';
  face?: Face;
  /** How short the hair is cropped, from 0 (shaved) to 1. */
  hairy?: number;
}
export type Wears = 'helmet' | 'hair' | 'hat' | 'mask';

/** Corner numbers, three to a triangle, shared by every mesh on the same grid. */
export interface Grid { across: number; down: number; uv: Float32Array; corners: Uint16Array }
/** Six numbers to a corner: where it is, and which way it faces. */
export type Surface = Float32Array;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Joins two shapes, with a soft fillet `k` wide. */
const join = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const carve = (a: number, b: number, k: number): number => -join(-a, b, k);
const egg = (x: number, y: number, z: number, a: number, b: number, c: number): number => {
  const p = x / a;
  const q = y / b;
  const s = z / c;
  const n = Math.sqrt(p * p + q * q + s * s);
  if (n < 1e-6) return -Math.min(a, b, c);
  const x2 = p / a;
  const y2 = q / b;
  const z2 = s / c;
  return (n * (n - 1)) / Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
};
const dist = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
/** A bar with round ends, `ra` thick at one and `rb` at the other. */
const bar = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
  const x2 = x - ax - dx * t;
  const y2 = y - ay - dy * t;
  const z2 = z - az - dz * t;
  return Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2) - ra - (rb - ra) * t;
};

/** What each mood does: the jaw drops, lips part, brows move and eyes narrow. */
const MOODS = [
  { drop: 0, part: 0, wide: 0, brow: 0, knit: 0, lid: 0.23, under: 0.19 },
  { drop: 1, part: 0.62, wide: -0.04, brow: 0.12, knit: 0.1, lid: 0.27, under: 0.2 },
  { drop: 0.12, part: 0.24, wide: 0.22, brow: -0.18, knit: 0.24, lid: 0.15, under: 0.15 },
  { drop: 0.2, part: 0.24, wide: 0.2, brow: -0.1, knit: 0.1, lid: 0.03, under: 0.03 },
] as const;
type Mood = (typeof MOODS)[number];

/** The middle of an eye, and of the ball behind it. */
const EYE = { f: 2.42, r: 1.27, u: -0.24, size: 0.74 } as const;
const MOUTH = -2.98;
/** Half the height of the gap between the lids, `x` out from the middle of the eye. A little higher towards the nose. */
const slit = (x: number, most: number): number => most * Math.sqrt(Math.max(0, 1 - (x / 0.62) ** 2));

/** How far a point is outside the head, or below 0 inside it. */
function sculpt(f: number, r: number, u: number, b: Required<Face>, m: Mood): number {
  r = Math.abs(r);
  const jaw = b.jaw * 0.2;
  const fall = m.drop * 0.8;
  const back = m.drop * 0.28;
  // Skull, then the narrower block of the face hung under the front of it.
  let d = egg(f + 0.42, r, u - 1.1, 3.75, 3.02, 3.35);
  d = join(d, egg(f - 0.75, r, u + 1.2, 2.45, 2.42 + jaw * 0.4, 2.9), 0.9);
  // Jaw: back corners under the ears, and along to the chin.
  d = join(d, bar(f, r, u, -0.05, 2.08 + jaw, -2.45, 2.2 - back, 0.85 + jaw * 0.6, -4 - fall, 0.62, 0.68), 0.8);
  d = join(d, egg(f - 2.62 + back - b.chin * 0.15, r, u + 4.12 + fall, 0.82, 1.02 + jaw * 0.5, 0.74), 0.5);
  // The roots of the teeth push the mouth forward.
  d = join(d, egg(f - 2.05, r, u + 2.8 + fall * 0.4, 1.32, 1.42, 1.15 + fall * 0.3), 0.6);
  // Cheekbones run back to the ears, with a hollow below.
  d = join(d, bar(f, r, u, 2.3, 1.62, -1.1, 0.6, 2.42, -0.8, 0.48 + b.cheeks * 0.1, 0.36), 1.1);
  d = carve(d, egg(f - 1.95, r - 2.85, u + 2.6, 0.9, 0.42 + b.cheeks * 0.12, 1), 1);
  // Brow, and the sockets under it.
  const lift = m.brow - m.knit * 0.5 * (1 - smooth(0.3, 1.5, r));
  d = join(d, bar(f, r, u, 3.06 + b.brow * 0.1, 0.45, 0.42 + lift, 2.38, 1.95, 0.52 + m.brow * 0.7, 0.34 + b.brow * 0.05, 0.36), 0.35);
  d = carve(d, egg(f - 3.42, r - 1.22, u + 0.2, 0.62, 0.8, 0.5), 0.4);
  // Eyes, and the lids over them.
  const [ex, ez] = [r - EYE.r - b.eyes * 0.06, u - EYE.u];
  const ball = dist(f - EYE.f, ex, ez);
  const gap = Math.max(ez - slit(ex, m.lid), -ez - slit(ex, m.under));
  d = join(d, Math.max(ball - EYE.size - 0.1, -gap - 0.02), 0.08);
  d = Math.min(d, ball - EYE.size);
  // Nose: a bridge, a tip, and a wing either side.
  const long = b.nose * 0.2;
  d = join(d, bar(f, r, u, 3.0 + b.bridge * 0.14, 0, 0.12, 3.72 + long * 0.8 + b.bridge * 0.04, 0, -1.58 - long * 0.5, 0.27, 0.38 + b.nostrils * 0.04), 0.3);
  d = join(d, egg(f - 3.42, r - 0.5 - b.nostrils * 0.09, u + 1.78 + long * 0.5, 0.44, 0.3 + b.nostrils * 0.05, 0.31), 0.16);
  // Lips, meeting in a line unless they are parted.
  const full = b.lips * 0.05;
  const corner = 0.98 + m.wide;
  const arc = Math.min(1, r / corner);
  const curve = 3.42 - arc * arc * 0.55;
  const top = MOUTH + 0.17 + m.part * 0.5 - arc * arc * (0.13 + m.part * 0.45);
  const low = MOUTH - 0.2 - full - m.part * 0.55 - m.drop * 0.52 + arc * arc * (0.17 + m.part * 0.55 + m.drop * 0.5);
  const past = Math.max(0, r - corner);
  d = join(d, dist(f - curve, u - top, past) - 0.19 - full * 0.7 + arc * 0.08, 0.12);
  d = join(d, dist(f - curve + 0.06 + back * 0.5, u - low, past) - 0.24 - full + arc * 0.1, 0.12);
  if (m.part) d = carve(d, Math.max(u - top + 0.08, low + 0.1 - u, r - corner + 0.06, 2.95 - f), 0.08);
  else d = carve(d, dist(f - curve - 0.24, u - MOUTH - arc * 0.03, past) - 0.09, 0.08);
  // Ears, dished in the middle.
  d = join(d, egg(f + 0.42 + (u + 0.8) * 0.22, r - 2.9 - (f + 0.4) * -0.18, u + 0.78, 0.62, 0.34, 1.02), 0.14);
  d = carve(d, egg(f + 0.3 + (u + 0.8) * 0.22, r - 3.3, u + 0.7, 0.32, 0.3, 0.55), 0.12);
  // A stub of neck to stand on.
  return join(d, bar(f, r, u, -0.9, 0, -1.5, -0.9, 0, -7, 2, 2), 0.45);
}

const AROUND = 34;
/** Which way each column looks, from straight ahead round to the back. Closest together over the face. */
const TURN = Array.from({ length: AROUND + 1 }, (_, i) => (i <= 21 ? (i / 21) * 1.2 : i <= 30 ? 1.2 + ((i - 21) / 9) * 0.9 : 2.1 + ((i - 30) / 4) * (Math.PI - 2.1)));
const MIDDLE = -0.35;
const CROWN = 1.9;
/** Every row is a level, or an angle up over the crown. Closest together from the brows to the chin. */
const ROWS: readonly (readonly [level: number, tilt: number])[] = [
  ...Array.from({ length: 7 }, (_, i) => [CROWN, (Math.PI / 2) * (1 - i / 7) - (i ? 0 : 1e-3)] as const),
  ...[1.9, 1.5, 1.15, 0.85].map((u) => [u, 0] as const),
  ...Array.from({ length: 30 }, (_, i) => [0.65 - i * 0.18, 0] as const),
  ...[-4.85, -5.15, -5.6].map((u) => [u, 0] as const),
];
const WIDE = AROUND * 2 + 1;
const TALL = ROWS.length;

function gridOf(across: number, down: number): Grid {
  const uv = new Float32Array(across * down * 2);
  const corners: number[] = [];
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    const i = y * across + x;
    uv.set([x / (across - 1), y / (down - 1)], i * 2);
    if (x + 1 < across && y + 1 < down) corners.push(i, i + 1, i + across, i + 1, i + across + 1, i + across);
  }
  return { across, down, uv, corners: new Uint16Array(corners) };
}
export const HEAD = gridOf(WIDE, TALL);

/** How far out the surface is along every ray, for one half. The other half is the same. */
function cast(b: Required<Face>, m: Mood): Float32Array {
  const out = new Float32Array(TALL * (AROUND + 1));
  for (let y = 0; y < TALL; y++) {
    const [level, tilt] = ROWS[y]!;
    const [flat, rise] = [Math.cos(tilt), Math.sin(tilt)];
    let near = 6;
    for (let x = 0; x <= AROUND; x++) {
      const [c, s] = [Math.cos(TURN[x]!) * flat, Math.sin(TURN[x]!) * flat];
      // Neighbours are close to each other, so start a little further out than the last one.
      let t = Math.min(6, near + 1.3);
      for (let i = 0; i < 26; i++) {
        const d = sculpt(MIDDLE + c * t, s * t, level + rise * t, b, m);
        t -= d * 0.92;
        if (d < 0.012) break;
      }
      near = out[y * (AROUND + 1) + x] = Math.max(0.2, t);
    }
  }
  return out;
}

const PLAIN: Required<Face> = { jaw: 0, chin: 0, nose: 0, nostrils: 0, bridge: 0, brow: 0, cheeks: 0, lips: 0, wide: 0, eyes: 0 };
/** Where hair grows, from 0 to 1: over the top, down in front of the ears, and to the back of the neck. */
function scalp(f: number, r: number, u: number): number {
  const side = Math.abs(r);
  const line = f > 0.9 ? 2.3 - side * 0.05 + smooth(0.7, 1.7, side) * smooth(2.75, 2, side) * 0.55 - smooth(2.1, 2.9, side) * 0.75 : f > -0.05 ? 1.65 - smooth(0.9, 0.25, f) * 2.7 : -0.9 - smooth(-0.3, -1.8, f) * 1.6;
  return smooth(line - 0.12, line + 0.2, u);
}

const heads = new Map<string, Surface>();
/** One player's head in one mood. `wears` a helmet presses the hair flat. */
export function headOf(skin: Skin, mood: number, wears: Wears): Surface {
  const bare = wears === 'hair';
  const key = `${JSON.stringify(skin.face ?? {})}${skin.hairy ?? 0.6}/${mood}${bare}`;
  let made = heads.get(key);
  if (made) return made;
  const out = cast({ ...PLAIN, ...skin.face }, MOODS[mood]!);
  const wide = 1 + (skin.face?.wide ?? 0) * 0.045;
  const hairy = skin.hairy ?? 0.6;
  made = new Float32Array(WIDE * TALL * 6);
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) {
    const col = Math.abs(x - AROUND);
    const way = x < AROUND ? -1 : 1;
    const [level, tilt] = ROWS[y]!;
    const [c, s, rise] = [Math.cos(TURN[col]!) * Math.cos(tilt), Math.sin(TURN[col]!) * Math.cos(tilt) * way, Math.sin(tilt)];
    const i = y * (AROUND + 1) + col;
    let t = out[i]!;
    const grown = scalp(MIDDLE + c * t, s * t, level + rise * t);
    // Tufts pushed about by the helmet that was on them.
    const tuft = 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(y * 1.3) * 2) * Math.cos(y * 0.9 + x * 0.35);
    t += grown * (bare ? hairy * (0.12 + rise * 0.42 + tuft * (0.08 + rise * 0.34)) : hairy * 0.1);
    made.set([MIDDLE + c * t, s * t * wide, level + rise * t], (y * WIDE + x) * 6);
  }
  face(made, WIDE, TALL);
  heads.set(key, made);
  return made;
}

/** Works out which way each corner of a grid faces, from its neighbours. The two ends of a row meet at the back. */
function face(s: Surface, across: number, down: number): void {
  const at = (x: number, y: number, k: number): number => {
    x = x < 0 ? x + across - 1 : x >= across ? x - across + 1 : x;
    return s[(Math.max(0, Math.min(down - 1, y)) * across + x) * 6 + k]!;
  };
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
    const step = (dx: number, dy: number): P3 => [at(x + dx, y + dy, 0) - at(x - dx, y - dy, 0), at(x + dx, y + dy, 1) - at(x - dx, y - dy, 1), at(x + dx, y + dy, 2) - at(x - dx, y - dy, 2)];
    const [a, b] = [step(1, 0), step(0, 1)];
    const n: P3 = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
    const size = Math.hypot(...n);
    // The very top is one point.
    s.set(size > 1e-6 && y ? n.map((v) => v / size) : [0, 0, 1], (y * across + x) * 6 + 3);
  }
}

/** Dots across and down one painted head. */
export const PAINT = { wide: 128, tall: 64 } as const;
/** A fourth number of 0 leaves a hole. */
type Dot = (at: P3, n: P3, hollow: number) => readonly number[];

/** Colours a mesh dot by dot, by asking `dot` about the place on it. */
function wrap(s: Surface, { across, down }: Grid, tall: number, dot: Dot): Uint8ClampedArray {
  const out = new Uint8ClampedArray(PAINT.wide * tall * 4);
  const [at, n]: [[number, number, number], [number, number, number]] = [[0, 0, 0], [0, 0, 0]];
  for (let py = 0; py < tall; py++) for (let px = 0; px < PAINT.wide; px++) {
    const gx = (px / (PAINT.wide - 1)) * (across - 1);
    const gy = (py / (tall - 1)) * (down - 1);
    const [x, y] = [Math.min(across - 2, Math.floor(gx)), Math.min(down - 2, Math.floor(gy))];
    const [tx, ty] = [gx - x, gy - y];
    const i = (y * across + x) * 6;
    const j = i + across * 6;
    for (let k = 0; k < 3; k++) {
      at[k] = (s[i + k]! * (1 - tx) + s[i + 6 + k]! * tx) * (1 - ty) + (s[j + k]! * (1 - tx) + s[j + 6 + k]! * tx) * ty;
      n[k] = (s[i + 3 + k]! * (1 - tx) + s[i + 9 + k]! * tx) * (1 - ty) + (s[j + 3 + k]! * (1 - tx) + s[j + 9 + k]! * tx) * ty;
    }
    // Faces turning towards each other make a hollow, which light doesn't reach.
    const cup = (s[i + 9]! - s[i + 3]!) * (s[i + 6]! - s[i]!) + (s[i + 10]! - s[i + 4]!) * (s[i + 7]! - s[i + 1]!) + (s[i + 11]! - s[i + 5]!) * (s[i + 8]! - s[i + 2]!)
      + (s[j + 3]! - s[i + 3]!) * (s[j]! - s[i]!) + (s[j + 4]! - s[i + 4]!) * (s[j + 1]! - s[i + 1]!) + (s[j + 5]! - s[i + 5]!) * (s[j + 2]! - s[i + 2]!);
    const [red, green, blue, solid = 255] = dot(at, n, Math.max(0, -cup)) as [number, number, number, number?];
    out.set([red, green, blue, solid], (py * PAINT.wide + px) * 4);
  }
  return out;
}

const mix = (a: readonly number[], b: readonly number[], t: number): readonly number[] => (t <= 0 ? a : t >= 1 ? b : [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t]);

const painted = new Map<string, Uint8ClampedArray>();
/** Pictures are only painted once. */
function kept(key: string, paint: () => Uint8ClampedArray): Uint8ClampedArray {
  let made = painted.get(key);
  if (!made) painted.set(key, (made = paint()));
  return made;
}
export const headPaint = (skin: Skin, mood: number): Uint8ClampedArray => kept(JSON.stringify([skin, mood]), () => paintHead(skin, mood));
export const helmetPaint = (color: string, trim: string, number: string): Uint8ClampedArray => kept(color + trim + number, () => paintHelmet(color, trim, number));

/** Paints skin, eyes, lips, brows, beard and hair onto a head. */
function paintHead(skin: Skin, mood: number): Uint8ClampedArray {
  const m = MOODS[mood]!;
  const b = { ...PLAIN, ...skin.face };
  const [base, hair, iris] = [rgb(skin.skin), rgb(skin.hair), rgb(skin.eyes)];
  const [black, white] = [[12, 10, 14], [236, 230, 224]];
  const warm = mix(base, [200, 60, 44], 0.2);
  const shade = mix(base, [92, 34, 30], 0.42);
  const deep = mix(base, [44, 14, 16], 0.68);
  const lip = mix(base, [164, 52, 60], 0.42);
  const brow = mix(mix(hair, black, 0.3), base, 0.12);
  const lash = mix(black, base, 0.12);
  const fuzz = skin.beard === 'stubble' ? mix(base, hair, 0.34) : mix(hair, base, 0.12);
  const wide = 1 + b.wide * 0.045;
  const corner = 0.98 + m.wide;
  return wrap(headOf(skin, mood, 'helmet'), HEAD, PAINT.tall, ([f, side, u], [, , nu], hollow) => {
    const right = side / wide;
    const r = Math.abs(right);
    const noise = Math.abs(Math.sin(right * 91.7 + u * 57.3) * 43758.5) % 1;
    // The nose, cheeks and ears are redder than the rest: it is cold out there.
    let c = mix(base, warm, Math.max(smooth(1.1, 0.2, Math.hypot(r - 1.75, u + 1.5)) * 0.7, f > 3.3 ? smooth(-0.6, -1.6, u) * smooth(-2.5, -2, u) * 0.8 : 0, r > 2.75 && f < 0.3 ? 0.9 : 0));
    c = mix(c, shade, Math.min(0.55, hollow * 1.1));
    const [ex, ez] = [r - EYE.r - b.eyes * 0.06, u - EYE.u];
    const ahead = f > 1.4;
    if (ahead && Math.abs(ex) < 0.95 && Math.abs(ez) < 0.8) c = mix(c, shade, smooth(0.95, 0.45, Math.hypot(ex * 0.85, ez * 1.25)) * 0.5);

    // Beards follow the bone. Each hair catches the light differently.
    if (skin.beard && f > -0.1 && u < -1.2) {
      const [jaw, chin] = [m.drop * 0.8, m.drop * 0.6];
      const over = u < -2.18 && u > MOUTH + m.part * 0.5 && r < 1.2 && r > 0.09;
      const under = u < MOUTH - 0.6 - m.part * 0.6 - m.drop * 0.52 && r < 1.15;
      const down = r > 0.98 + m.wide && r < 1.35 && u < -2.4;
      const cheek = u < -2.05 - smooth(2.4, 1, r) * 0.7 && r > 1;
      const low = u < -3.75 - chin;
      const on = skin.beard === 'moustache' ? over : skin.beard === 'goatee' ? over || (down && u > -4.6 - jaw) || (under && r < 1.2) : over || under || down || cheek || low;
      const neck = u < -4.75 - jaw && nu < 0.2 && f < 2;
      if (on && !neck && (skin.beard !== 'stubble' || noise > 0.3)) c = mix(fuzz, noise > 0.6 ? white : black, skin.beard === 'stubble' ? 0 : noise > 0.6 ? 0.09 : 0.14 * noise);
    }

    // Lips, and what is between them.
    const arc = Math.min(1, r / corner);
    if (f > 2.2 && r < corner + 0.08) {
      const top = MOUTH + 0.17 + m.part * 0.5 - arc * arc * (0.13 + m.part * 0.45);
      const low = MOUTH - 0.2 - b.lips * 0.05 - m.part * 0.55 - m.drop * 0.52 + arc * arc * (0.17 + m.part * 0.55 + m.drop * 0.5);
      const over = top + (0.2 + b.lips * 0.05) * (1 - arc * 0.7) - (r < 0.14 ? 0.05 : 0);
      const under = low - (0.23 + b.lips * 0.06) * (1 - arc * 0.75);
      if (u < over && u > under) c = mix(lip, shade, u > top ? 0.35 : 0);
      if (m.part ? u < top - 0.06 && u > low + 0.08 && r < corner - 0.04 : Math.abs(u - MOUTH - arc * 0.03) < 0.07 - arc * 0.02) {
        const teeth = m.drop > 0.5 ? u > top - 0.42 && r < 0.75 : m.part > 0 && r < corner - 0.16;
        // Every hockey team has a gap or two.
        const lost = teeth && m.drop > 0.5 && right > 0.1 && right < 0.4 && skin.hair !== '#b07c38';
        c = teeth && !lost ? mix(white, deep, (Math.abs((r * 4) % 1 - 0.5) > 0.4 ? 0.3 : 0) + arc * 0.25) : m.part && u < low + 0.35 && r < 0.6 && m.drop > 0.5 ? [150, 56, 62] : m.part ? [58, 14, 20] : deep;
      }
    }
    // Nostrils, seen from in front and below.
    if (f > 3 && nu < -0.45 && Math.abs(r - 0.38 - b.nostrils * 0.05) < 0.14 && u < -1.85 && u > -2.2) c = deep;

    // Eyes: in the shade of the lid, with a glint from the roof lights.
    if (ahead && Math.abs(ex) < 0.66) {
      const [over, under] = [slit(ex, m.lid), slit(ex, m.under)];
      if (ez < over && ez > -under && m.lid > 0.1) {
        const gaze = Math.hypot(ex + 0.02, (ez - 0.02) * 0.95);
        c = gaze < 0.13 ? black : gaze < 0.29 ? mix(iris, black, gaze > 0.24 ? 0.5 : ez > 0.08 ? 0.3 : 0.05) : mix(white, shade, ez > over - 0.12 ? 0.5 : 0.12);
        if (Math.hypot(right - Math.sign(right) * (EYE.r + b.eyes * 0.06) + 0.09, ez - 0.1) < 0.07) c = [255, 255, 255];
      } else if (ez >= over && ez < over + 0.11) c = lash;
      else if (ez <= -under && ez > -under - 0.09) c = m.lid > 0.1 ? mix(c, deep, 0.45) : lash;
      else if (ez > over + 0.2 && ez < over + 0.28) c = mix(c, deep, 0.35);
      if (mood === 3 && right > 0 && ez < 0 && ez > -0.6) c = mix(c, [110, 48, 104], 0.4);
    }
    // Brows, thickest near the nose.
    if (ahead && r > 0.36 && r < 2.1) {
      const line = 0.4 + b.brow * -0.04 + m.brow - m.knit * 0.9 * (1 - smooth(0.3, 1.5, r)) + smooth(0.4, 1.4, r) * 0.16 - smooth(1.5, 2.1, r) * 0.26;
      const thick = (0.17 + b.brow * 0.03) * (1 - smooth(1.3, 2.15, r) * 0.65);
      if (Math.abs(u - line) < thick) c = mix(brow, base, noise > 0.8 ? 0.25 : 0);
    }
    if (mood === 2 && ahead && r > 0.13 && r < 0.24 && u > 0 && u < 0.6) c = mix(c, deep, 0.4);
    // Folds from the nose to the corners of the mouth.
    if (mood && f > 2 && u < -2 && u > MOUTH - 0.3 && Math.abs(r - 0.85 - (-2 - u) * 0.5) < 0.09) c = mix(c, deep, 0.35);

    if (skin.mark === 'scar' && right > 0 && f > 1 && Math.abs(r - 2.05 + (u + 1.4) * 0.35) < 0.08 && u < -0.7 && u > -2) c = mix(base, [255, 224, 206], 0.6);
    if (skin.mark === 'freckles' && f > 1.6 && u < -0.7 && u > -1.75 && noise > 0.83) c = mix(c, [150, 62, 20], 0.4);
    if (skin.mark === 'plaster' && f > 2.8 && r < 0.62 && u < -0.55 && u > -0.98) c = r < 0.2 ? [214, 180, 138] : [238, 212, 176];
    if (skin.mark === 'black' && ahead && r > 0.75 && r < 1.85 && Math.abs(u + 0.92 + (r - 1.3) * 0.1) < 0.13) c = [40, 32, 34];

    const grown = scalp(f, right, u);
    const thin = skin.hairy ?? 0.6;
    if (grown > 0.35 + noise * 0.3) c = mix(mix(hair, base, thin < 0.25 ? 0.45 : 0), noise > 0.5 ? white : black, noise > 0.5 ? 0.08 : 0.16);
    return c;
  });
}

// ---- Helmets ----

const LIP = 18;
const SHELL = { across: 53, down: LIP + 3 } as const;
export const HELMET = gridOf(SHELL.across, SHELL.down);
const SHELL_TALL = 64;
/** How far down the shell comes: straight across the brow, over the ears, and to the back of the head. */
const edgeAt = (a: number): number => 0.98 - smooth(0.85, 1.5, a) * 0.72 - smooth(1.75, 2.35, a) * 1.55 - smooth(2.4, 3.1, a) * 0.25;

/** Smooth on top with two raised rails, a step round the sides, and a flat brow. */
function shell(f: number, r: number, u: number): number {
  r = Math.abs(r);
  let d = egg(f + 0.5, r, u - 1.15, 4.3, 3.62, 3.72);
  d = join(d, egg(f - 0.9, r, u - 1.5, 2.95, 2.9, 2.2), 0.5);
  d = join(d, bar(f, r, u, 2.35, 1.3, 3.35, -0.6, 1.62, 4.32, 0.3, 0.42), 0.4);
  d = join(d, bar(f, r, u, -0.6, 1.62, 4.32, -3.4, 1.35, 3, 0.42, 0.3), 0.4);
  // A band round the bottom half stands a little proud.
  const band = Math.max(egg(f + 0.5, r, u - 1.15, 4.44, 3.8, 3.86), u - 1.95 - smooth(1, -3, f) * 0.5);
  return join(d, band, 0.1);
}

/** Rays out from the middle of the head find a shell that stops at `edge` all the way round. */
function castShell(shape: (f: number, r: number, u: number) => number, edgeOf: (a: number) => number): Surface {
  const { across, down } = SHELL;
  const made = new Float32Array(across * down * 6);
  for (let x = 0; x < across; x++) {
    const turn = (x / (across - 1)) * 2 - 1;
    // Packed closer in front, like the face.
    const a = Math.sign(turn) * Math.PI * (Math.abs(turn) * 0.7 + Math.abs(turn) ** 3 * 0.3);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const lowest = Math.atan2(edgeOf(Math.abs(a)) - 1.2, 3.75);
    let last: P3 = [0, 0, 0];
    for (let y = 0; y < down; y++) {
      const i = (y * across + x) * 6;
      if (y > LIP) {
        // Turned in under the rim, where it is dark.
        const [k, up] = y === LIP + 1 ? [0.93, -0.04] : [0.82, 0.7];
        made.set([-0.4 + (last[0] + 0.4) * k, last[1] * k, last[2] + up], i);
        continue;
      }
      const tilt = Math.PI / 2 + (lowest - Math.PI / 2) * (y / LIP) - (y ? 0 : 1e-3);
      let t = 7;
      for (let n = 0; n < 24; n++) {
        const d = shape(-0.4 + c * Math.cos(tilt) * t, s * Math.cos(tilt) * t, 1.2 + Math.sin(tilt) * t);
        t -= d * 0.92;
        if (d < 0.01) break;
      }
      last = [-0.4 + c * Math.cos(tilt) * t, s * Math.cos(tilt) * t, 1.2 + Math.sin(tilt) * t];
      made.set(last, i);
    }
  }
  face(made, across, down);
  return made;
}

let helmet: Surface | null = null;
export const helmetMesh = (): Surface => (helmet ??= castShell(shell, edgeAt));

/** A goalie's mask: one hard shell from the crown to below the chin, with a brow over the opening. */
function hood(f: number, r: number, u: number): number {
  r = Math.abs(r);
  let d = egg(f + 0.4, r, u - 0.85, 4.35, 3.7, 3.7);
  d = join(d, egg(f - 1.55, r, u + 2.6, 2.75, 2.5, 2.9), 1.3);
  d = join(d, bar(f, r, u, 3.75, 0, 1.75, 2.6, 2.4, 1.5, 0.42, 0.42), 0.6);
  // A ridge over the top, and flares over the ears.
  d = join(d, bar(f, r, u, 3.1, 0, 3.4, -0.4, 0, 4.24, 0.24, 0.24), 0.6);
  return join(d, egg(f + 0.2, r - 3.1, u + 0.7, 1.5, 0.85, 1.7), 0.7);
}
let mask: Surface | null = null;
export const maskMesh = (): Surface => (mask ??= castShell(hood, (a) => -5.35 + smooth(0.5, 1.5, a) * 1.9 + smooth(1.7, 2.6, a) * 1.1));
/** Whether a place on the mask is the opening, or how far outside it: rounded, and narrower at the chin. */
const opening = (f: number, r: number, u: number): number => {
  const [x, y] = [Math.abs(r) - 1.45 + Math.max(0, -u - 1.4) * 0.3, Math.abs(u + 0.85) - 1.55];
  return f < 1 ? 9 : Math.hypot(Math.max(0, x), Math.max(0, y)) + Math.min(0, Math.max(x, y)) - 0.75;
};
/** A place on a mask: ahead, out to either side, to the right, up, and how far it is outside the opening. */
interface Place { f: number; side: number; r: number; u: number; rim: number }
/** What a goalie had painted: the shell's own colour, the second, the third, or one of their own. */
type Art = (at: Place, c: { base: readonly number[]; other: readonly number[]; thin: readonly number[] }) => readonly number[];
const INKY = [18, 18, 24] as const;
const BONE = [240, 236, 220] as const;
const wave = (x: number): number => Math.abs((((x % 1) + 1) % 1) - 0.5) * 2;
/** How far along the top of the head, from the brow to the back. */
const over = (f: number, u: number): number => Math.atan2(u - 1, f + 0.4) * 4.2;
/** Flames licking back from the jaw, and a stripe over the top. */
const flames: Art = ({ f, side, u }, { base, other, thin }) => {
  const lick = 0.4 - f * 0.55 + wave(f * 0.75) * 1.3;
  if (side < 0.62 && u > 1.6) return side < 0.42 ? other : thin;
  return u < lick ? other : u < lick + 0.28 ? thin : base;
};
const ART: Record<string, Art> = {
  // A bandana knotted over the brow, and a skull's grin along the jaw.
  PRIVATEERS: ({ f, side, r, u }, { base, other, thin }) => {
    const cloth = 2.35 + side * 0.1 + (f < 0 ? f * 0.28 : 0);
    if (u > cloth) return u < cloth + 0.28 ? thin : Math.hypot(((r + 20.75) % 1.5) - 0.75, ((over(f, u) + 20) % 1.5) - 0.75) < 0.36 ? thin : other;
    if (u < -3 && f > 0.2) return Math.abs(u + 4.05) < 0.1 || wave(side * 1.45 + 0.5) < 0.2 ? INKY : BONE;
    return base;
  },
  // The goalie looks out of the dog's mouth.
  HOUNDS: ({ f, side, r, u, rim }, { base, other, thin }) => {
    const tooth = wave((Math.atan2(r, u + 0.85) / (Math.PI * 2)) * 18);
    if (f > 1 && rim < 0.2 + tooth * 0.85) return BONE;
    if (f > 1 && rim < 1.3) return [168, 20, 40];
    // Ears laid back, and two hot eyes over the brow.
    if (f > 0.6 && Math.hypot(side - 1.5, (u - 2.9) * 1.9 - (side - 1.5) * 0.9) < 0.62) return Math.hypot(side - 1.35, u - 2.85) < 0.2 ? INKY : [248, 184, 24];
    const ear = Math.hypot((f + 0.7) / 1.5, (u - 0.9) / 2.3);
    return side > 2 && ear < 1 ? (ear > 0.84 ? thin : other) : base;
  },
  // Hot-rod flames from the grille, and a chequered flag over the top.
  MOTORS: (at, c) => (at.side < 1.05 && at.u > 1.75 ? (at.side > 0.9 ? c.thin : (Math.floor(at.r / 0.6 + 40) + Math.floor(over(at.f, at.u) / 0.62 + 40)) & 1 ? INKY : BONE) : at.side < 1.2 && at.u > 1.6 ? c.base : flames(at, c)),
  // A second pair of eyes, wide open, over a coat of feathers.
  OWLS: ({ f, side, u }, { base, other, thin }) => {
    const eye = Math.hypot(side - 1.2, (u - 2.75) * 0.95);
    if (f > 0.3 && eye < 1.12) return eye < 0.42 ? INKY : eye < 0.8 ? [248, 184, 24] : thin;
    if (f > 1 && side < 0.5 - (2.5 - u) * 0.42 && u < 2.7) return [240, 140, 32];
    const row = (u + 12) / 1.3;
    const curve = row - wave((f + side * 0.4) * 0.62 + (Math.floor(row) & 1) * 0.5) * 0.42;
    if (u > 1.5 || f > 2.7 - Math.abs(curve - Math.floor(curve) - 0.6) * 2.4) return base;
    return curve - Math.floor(curve) < 0.24 ? thin : Math.floor(curve) & 1 ? other : base;
  },
  // Wings folded back along both sides, and the shimmer of a pigeon's neck under the chin.
  PIGEONS: ({ f, side, u }, { base, other, thin }) => {
    if (side < 0.5 && u > 1.6) return side < 0.32 ? other : thin;
    if (u < -3.3) return u > -3.62 ? thin : u > -4.15 ? [120, 72, 168] : [44, 156, 124];
    const along = 2.1 - f;
    const feather = (u + 2.7 + along * 0.32) / 0.92;
    const long = 5.6 - Math.floor(feather) * 0.35;
    if (feather < 0 || feather > 5 || along < Math.abs(feather - 2.5) * 0.3 || along > long) return base;
    const at = feather - Math.floor(feather);
    return at < 0.2 || along > long - 0.35 ? thin : Math.floor(feather) & 1 ? other : [232, 236, 244];
  },
  // Two front teeth under the bars, and a tail laid over the top.
  BEAVERS: ({ f, side, u }, { base, other, thin }) => {
    if (f > 1 && side < 1 && u < -3.05 && u > -4.6) return side < 0.09 || side > 0.9 || u < -4.48 ? INKY : BONE;
    const tail = side - 1.75 - Math.min(0.5, (u - 1.7) * 0.4);
    if (u > 1.65 && tail < 0) return tail > -0.22 ? thin : Math.abs(((f + side + 20) % 0.95) - 0.47) < 0.12 || Math.abs(((f - side + 20) % 0.95) - 0.47) < 0.12 ? [84, 48, 28] : [140, 88, 48];
    const tuft = -0.4 + wave(f * 0.62) * 1.5 - f * 0.4;
    return u < tuft && side > 1.6 ? (u > tuft - 0.3 ? thin : other) : base;
  },
};
export const maskPaint = (color: string, trim: string, third: string, team: string): Uint8ClampedArray => kept(`mask${color}${trim}${third}${team}`, () => {
  const [base, other, thin] = [rgb(color), rgb(trim), rgb(third)];
  const lip = (LIP / (SHELL.down - 1)) * (SHELL_TALL - 1);
  const art = ART[team] ?? flames;
  let i = 0;
  return wrap(maskMesh(), HELMET, SHELL_TALL, ([f, r, u], _n, hollow) => {
    const row = Math.floor(i++ / PAINT.wide);
    if (row > lip + 0.6) return INKY;
    const rim = opening(f, r, u);
    if (rim < 0) return [16, 16, 22, 0];
    // A dark rubber edge, with the cage screwed on over it.
    if (rim < 0.16) return INKY;
    return mix(art({ f, side: Math.abs(r), r, u, rim }, { base, other, thin }), INKY, Math.min(0.35, hollow * 0.6));
  });
});

/** The team's colour, the air holes, and the player's number above the brow. */
function paintHelmet(color: string, trim: string, number: string): Uint8ClampedArray {
  const [base, mark, dark] = [rgb(color), rgb(trim), [16, 16, 22]];
  const [, g] = makeCanvas(12, 7);
  drawText(g, number, 0, 0, '#ffffff');
  const digits = g.getImageData(0, 0, 12, 7).data;
  /** Whether a point is in a slot between two others, seen from in front. */
  const slot = (x: number, y: number, ax: number, ay: number, bx: number, by: number, size: number): boolean => bar(x, y, 0, ax, ay, 0, bx, by, 0, size, size * 0.7) < 0;
  const rim = (LIP / (SHELL.down - 1)) * (SHELL_TALL - 1);
  let i = 0;
  return wrap(helmetMesh(), HELMET, SHELL_TALL, ([f, r, u], _n, hollow) => {
    const row = Math.floor(i++ / PAINT.wide);
    if (row > rim + 0.6) return dark;
    const side = Math.abs(r);
    let c: readonly number[] = mix(base, dark, Math.min(0.4, hollow * 0.8));
    if (f > 1.5) {
      // One slot over the brow, and a pair at each temple.
      if (slot(side, u, 0, 2.72, 0.5, 2.72, 0.1) || slot(side, u, 1.5, 2.2, 2.15, 2.4, 0.16) || slot(side, u, 1.75, 1.62, 2.45, 1.75, 0.13)) return dark;
      const [x, y] = [Math.floor((0.72 - r) / 0.12), Math.floor((3.95 - u) / 0.125)];
      if (x >= 0 && x < 12 && y >= 0 && y < 7 && digits[(y * 12 + x) * 4 + 3]! > 100) c = mark;
    } else if (slot(f, u, 0.9, 2.55, -0.3, 2.75, 0.15) || slot(f, u, -1.1, 2.6, -2.3, 2.35, 0.15) || (u > 3.6 && slot(f, side, 0.8, 0.75, -0.6, 0.8, 0.14)) || (u > 3.4 && slot(f, side, -1.5, 0.75, -2.6, 0.7, 0.14))) return dark;
    return c;
  });
}
