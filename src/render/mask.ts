import { atOnce } from './slowly';
import { bar, castShell, egg, gridOf, has, join, kept, mix, PAINT, smooth, wrapping } from './head';
import type { Surface } from './head';
import { MAKER, words } from './fabric';
import { along, cross, M, sub, unit } from './mold';
import type { P3 } from './mold';
import { rgb } from './palette';
import { Gear } from './weave';
import type { Weave } from './weave';

/**
 * A goalie's mask: one hard shell from the crown to a long chin, the wire cage
 * over its opening, the clips and straps that hold the two together, and what
 * each goalie had painted on it.
 */

/** Corners of the shell, and dots of its paint: as big as three heads each way. */
const SHELL = { across: 81, down: 37 } as const;
export const MASK = gridOf(SHELL.across, SHELL.down);
export const MASK_CELLS = 3;
const [WIDE, TALL] = [PAINT.wide * MASK_CELLS, PAINT.tall * MASK_CELLS] as const;

/** Round over the crown, widest at the ears, and drawn in to a narrow chin. */
function hood(f: number, r: number, u: number): number {
  r = Math.abs(r);
  let d = egg(f + 0.4, r, u - 0.95, 4.35, 3.62, 3.78);
  // The jaw, and a chin that hangs down over the collar.
  d = join(d, egg(f - 1.3, r, u + 2.3, 2.75, 2.62, 2.9), 1.1);
  d = join(d, bar(f, r, u, 2.75, 0, -3.6, 2.95, 0, -5.4, 1.75, 1.28), 1.2);
  // Flat over the forehead, with a brow standing over the opening.
  d = join(d, bar(f, r, u, 3.45, 0, 1.95, 2.35, 2.2, 1.7, 0.62, 0.5), 0.7);
  // A raised ridge from the brow to the back, and two more beside it.
  d = join(d, bar(f, r, u, 2.9, 0, 3.45, -1, 0, 4.42, 0.3, 0.3), 0.5);
  d = join(d, bar(f, r, u, 2.5, 1.6, 2.95, -1.4, 1.9, 3.85, 0.22, 0.22), 0.5);
  // Out over the ears.
  return join(d, egg(f + 0.3, r - 3, u + 0.5, 1.7, 0.92, 1.9), 0.7);
}
let shell: Surface | null = null;
/** Down to a point under the chin in front, and up over the back of the neck. */
export const maskMesh = (): Surface => (shell ??= castShell(hood, (a) => -6.75 + smooth(0.25, 1.25, a) * 3 + smooth(1.25, 2.1, a) * 0.95 + smooth(2.2, 2.9, a) * 0.6, SHELL));

/** How far a place is outside the opening, which is wide at the eyes and narrow at the mouth. Less than 0 is in it. */
const opening = (f: number, r: number, u: number): number => {
  const [x, y] = [Math.abs(r) - 1.72 + Math.max(0, 0.2 - u) * 0.2 + Math.max(0, u - 0.6) * 0.5, Math.abs(u + 1.05) - 1.62];
  return f < 0.4 ? 9 : Math.hypot(Math.max(0, x), Math.max(0, y)) + Math.min(0, Math.max(x, y)) - 0.78;
};

/** Where the shell is, straight in from in front. */
function frontAt(r: number, u: number): number {
  let f = 7;
  for (let i = 0; i < 40; i++) {
    const d = hood(f, r, u);
    f -= d * 0.8;
    if (d < 0.01) break;
  }
  return f;
}
interface Wire { line: readonly P3[]; thick: number }
/** The cage: a frame lying on the shell, a bar down the middle, and curves that cross either side of each eye. */
const wires = ((): (() => Wire[]) => {
  let made: Wire[] | undefined;
  return () => {
    if (made) return made;
    /** Well clear of the face in the middle, and down onto the frame at the sides. */
    const on = (r: number, u: number): P3 => [Math.max(frontAt(r, u) + 0.24, 5.05 - r * r * 0.2 - (u + 0.9) ** 2 * 0.055), r, u];
    const lying = (r: number, u: number): P3 => [frontAt(r, u) + 0.2, r, u];
    /** A smooth line through some places. */
    const curve = (points: readonly (readonly [number, number])[], n: number, place = on): P3[] => {
      const at = (i: number): readonly [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
      return Array.from({ length: n + 1 }, (_, k) => {
        const s = (k / n) * (points.length - 1);
        const i = Math.min(points.length - 2, Math.floor(s));
        const t = s - i;
        const [p, q, a, b] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const [r, u] = [0, 1].map((j) => q[j]! + 0.5 * t * (a[j]! - p[j]! + t * (2 * p[j]! - 5 * q[j]! + 4 * a[j]! - b[j]! + t * (3 * (q[j]! - a[j]!) + b[j]! - p[j]!)))) as [number, number];
        return place(r, u);
      });
    };
    /** From the far left to the far right, given from the middle to the right. */
    const across = (points: readonly (readonly [number, number])[]): (readonly [number, number])[] => [...points.slice(1).reverse().map(([r, u]) => [-r, u] as const), ...points];
    made = [
      { line: curve(across([[0, 1.72], [1.3, 1.66], [2.3, 1.3], [2.78, 0.45], [2.72, -0.8], [2.42, -2.1], [1.98, -3.2], [1.15, -3.88], [0, -4.02]]), 40, lying), thick: 0.16 },
      { line: curve([[0, 1.72], [0, 0.8], [0, -0.6], [0, -2], [0, -3.2], [0, -4.02]], 12), thick: 0.13 },
      // Over the brow, under the eyes, up over the mouth, and across below it.
      { line: curve(across([[0, 0.72], [1.2, 0.86], [2.3, 1.3]]), 12), thick: 0.12 },
      { line: curve(across([[0, -1.62], [1.15, -1.36], [2.1, -0.55], [2.78, 0.45]]), 18), thick: 0.12 },
      { line: curve(across([[0, -1.2], [1, -1.5], [1.85, -2.25], [2.2, -2.75]]), 16), thick: 0.12 },
      { line: curve(across([[0, -3.05], [1.1, -2.8], [2, -1.95], [2.72, -0.8]]), 18), thick: 0.12 },
      ...[-1, 1].map((s): Wire => ({ line: curve([[0.95 * s, -1.42], [1.02 * s, -2.8], [0.95 * s, -3.95]], 6), thick: 0.11 })),
    ];
    return made;
  };
})();

/** Puts the cage and its fittings on a mask whose middle is at `at`, in the directions given by `place`. */
export function weaveCage(w: Weave, place: (p: P3) => P3, size: number): void {
  for (const { line, thick } of wires()) {
    // A tube along the whole of a wire, so that there are no joints.
    const n = w.coarse < 1 ? 4 : 6;
    const spots = line.map(place);
    const middle = place([0.5, 0, -1]);
    w.grid(n + 1, spots.length, (x, y) => {
      const way = unit(sub(spots[Math.min(spots.length - 1, y + 1)]!, spots[Math.max(0, y - 1)]!));
      const out = sub(spots[y]!, middle);
      const side = unit(cross(way, out));
      const front = cross(side, way);
      const a = (x / n) * Math.PI * 2;
      return along(spots[y]!, [side, Math.cos(a) * thick * size], [front, Math.sin(a) * thick * size]);
    }, M.White, (x, y) => [Gear.cage, x / n, y / (spots.length - 1)], true);
  }
  // Clips at the temples and the jaw, each under a strap that goes round the back.
  for (const side of [-1, 1]) {
    for (const [r, u, back, drop] of [[2.62, 1.15, 1.7, 0.25], [2.36, -2.35, 1.5, 0.5]] as const) {
      const f = frontAt(r, u);
      const [from, to] = [[f + 0.24, r * side, u], [f - back * 0.62, (r + 0.72) * side, u + drop]] as [P3, P3];
      w.bar(place(from), place(to), 0.3 * size, 0.28 * size, M.White, Gear.plain, { front: [0, side, 0], flat: 0.55, power: 4, around: 10 });
    }
  }
  // A snap on the crown, where the strap over the top ends.
  w.bar(place([-0.1, 0, 4.72]), place([-1.5, 0, 4.5]), 0.42 * size, 0.42 * size, M.White, Gear.plain, { front: [0, 0, 1], flat: 0.6, power: 3, around: 10 });
}

// ---- Artwork ----

type Colour = readonly number[];
/** A place on a mask: ahead, out to either side, to the right, up, and how far it is outside the opening. */
interface Place { f: number; side: number; r: number; u: number; rim: number }
/** What a goalie had painted, over the shell's own colour, in the second and the third. */
type Art = (at: Place, c: { base: Colour; other: Colour; thin: Colour }) => Colour;
const INKY = [18, 18, 24] as const;
const BONE = [240, 236, 220] as const;
const AMBER = [248, 184, 24] as const;
/** From 0 to 1 and back again, once for every 1. */
const wave = (x: number): number => Math.abs((((x % 1) + 1) % 1) - 0.5) * 2;
const part = (x: number): number => ((x % 1) + 1) % 1;
/** How far along the top of the head, from the brow to the back. */
const over = (f: number, u: number): number => Math.atan2(u - 1, f + 0.4) * 4.2;
/** A colour inside, a thin edge, and nothing past that. */
const ringed = (d: number, inside: Colour, edge: Colour, wide: number): Colour | null => (d < 0 ? inside : d < wide ? edge : null);

/** Hot-rod flames, licking back from the jaw in two layers. */
const flames: Art = ({ f, side, u }, { base, other, thin }) => {
  const lick = (shift: number, tall: number): number => -0.35 - f * 0.62 + shift + (wave(f * 0.55 + shift * 0.4) ** 1.6) * tall - Math.max(0, 1.6 - side) * 1.2;
  const [far, near] = [lick(0.35, 2.3), lick(-0.75, 1.9)];
  if (u < near) return mix(AMBER, [255, 244, 190], Math.max(0, Math.min(1, near - u - 0.8)));
  if (u < near + 0.13) return INKY;
  if (u < far) return mix(other, [255, 120, 20], Math.max(0, Math.min(0.7, far - u - 0.3)));
  return u < far + 0.15 ? thin : base;
};
const ART: Record<string, Art> = {
  // A bandana knotted over the brow, and a skull underneath with its teeth along the jaw.
  PRIVATEERS: ({ f, side, r, u }, { base, other, thin }) => {
    const cloth = 2.25 + side * 0.12 + (f < 0 ? f * 0.3 : 0) + Math.sin(side * 2.2) * 0.1;
    if (u > cloth) {
      if (u < cloth + 0.16) return INKY;
      if (u < cloth + 0.42) return thin;
      // Folds in the cloth, and spots in rows.
      const [a, b] = [part(r / 1.1 + (Math.floor(over(f, u) / 0.95 + 20) & 1) * 0.5) - 0.5, part(over(f, u) / 0.95 + 20) - 0.5];
      if (Math.hypot(a * 1.1, b * 0.95) < 0.2) return thin;
      return Math.abs(Math.sin(over(f, u) * 0.7 + side * 1.3)) < 0.12 ? mix(other, INKY, 0.3) : other;
    }
    // The hollow of a cheek, cracks, and two rows of teeth.
    const teeth = u + 2.55 + (f - 1) * 0.42;
    if (f > -0.9 && f < 3 && side > 1.5 && Math.abs(teeth) < 0.62) return Math.abs(teeth) < 0.07 || wave(f * 1.75 + 0.5) < 0.17 ? INKY : mix(BONE, [214, 190, 140], Math.abs(teeth) * 0.8);
    if (f > -0.9 && f < 3 && side > 1.5 && Math.abs(teeth) < 0.76) return INKY;
    const hollow = Math.hypot((f - 0.6) / 1.15, (u + 0.55 + f * 0.2) / 0.72);
    if (side > 2 && hollow < 1) return mix(INKY, base, Math.max(0, hollow - 0.6) * 1.2);
    if (side > 1.8 && Math.abs(u - 1.1 + f * 0.5 + Math.sin(f * 5) * 0.16) < 0.06 && f > -2.4 && f < 0.6) return INKY;
    return f < -2.2 ? base : mix(BONE, [206, 190, 156], smooth(0.6, -2.4, f) * 0.6);
  },
  // The goalie looks out of the dog's mouth, under its nose and a pair of hot eyes.
  HOUNDS: ({ f, side, r, u, rim }, { base, thin }) => {
    const turn = Math.atan2(r, u + 1.05) / (Math.PI * 2);
    const tooth = wave(turn * 20) ** 0.8 * (u > 0.4 || u < -2.6 ? 1 : 0.55);
    if (f > 0.6 && rim < 0.18 + tooth * 0.95) return rim > tooth * 0.95 + 0.05 ? INKY : mix(BONE, [220, 200, 160], Math.max(0, 0.5 - rim) * 0.8);
    if (f > 0.6 && rim < 1.05) return mix([150, 14, 32], [214, 52, 70], wave(turn * 10));
    if (f > 0.6 && rim < 1.2) return INKY;
    if (f > 2.2 && Math.hypot(side / 0.8, (u - 2.95) / 0.42) < 1) return side > 0.22 && side < 0.5 && u < 3 ? [70, 70, 84] : INKY;
    // Eyes, narrowed.
    const [ex, ey] = [side - 1.62, (u - 3.05 - (side - 1.62) * 0.55) * 1.9];
    if (f > 0.4 && Math.hypot(ex, ey) < 0.62) return Math.hypot(ex + 0.1, ey) < 0.2 ? INKY : AMBER;
    if (f > 0.4 && Math.hypot(ex, ey) < 0.78) return INKY;
    const ear = Math.hypot((f + 0.9 + u * 0.12) / 1.35, (u - 0.5) / 2.75) - 1;
    const laid = side > 1.9 ? ringed(ear, f + 0.9 + u * 0.12 > -0.35 && ear < -0.28 ? mix(thin, [236, 120, 120], 0.3) : mix(thin, INKY, 0.25), INKY, 0.09) : null;
    if (laid) return laid;
    // Short fur, lighter down the muzzle.
    const fur = part(u * 1.7 + wave(side * 1.6 + f * 1.3) * 0.7);
    return fur < 0.13 ? mix(base, thin, 0.4) : side < 0.55 && u > 1.6 ? mix(base, thin, 0.22) : base;
  },
  // A chequered flag over the top, a grille on the jaw, and flames down both sides.
  MOTORS: (at, c) => {
    const { f, side, r, u } = at;
    if (side < 1.12 && u > 1.7) return side > 1 ? INKY : side > 0.88 ? c.thin : (Math.floor(r / 0.44 + 40) + Math.floor(over(f, u) / 0.46 + 40)) & 1 ? INKY : BONE;
    if (side < 1.3 && u > 1.7) return c.base;
    if (f > 1.6 && u < -3.2 && u > -4.35 && side > 0.8) return wave(side * 2.4) < 0.3 ? INKY : [196, 208, 220];
    return flames(at, c);
  },
  // A second pair of eyes, wide open, over a coat of feathers.
  OWLS: ({ f, side, u }, { base, other, thin }) => {
    const [ex, ey] = [side - 1.28, u - 2.98];
    const eye = Math.hypot(ex, ey * 0.95);
    // Tufts swept up over the eyes, and a beak between them.
    if (f > 1.4 && side < 0.42 - (2.7 - u) * 0.34 && u < 2.85 && u > 1.5) return side < 0.1 ? [255, 190, 90] : [236, 128, 24];
    if (f > 0 && eye < 1.12) {
      if (ey > 0.62 - ex * 0.3) return other;
      return eye < 0.4 ? (Math.hypot(ex + 0.16, ey - 0.16) < 0.12 ? BONE : INKY) : eye < 0.76 ? (part(Math.atan2(ey, ex) * 2.6) < 0.16 ? [208, 128, 10] : AMBER) : eye < 0.84 ? INKY : thin;
    }
    if (f > 0 && eye < 1.24) return INKY;
    // Each feather has a spine and a darker tip.
    const row = (u + f * 0.35 + 14) / 0.78;
    const along = f * 0.95 + side * 0.5 + (Math.floor(row) & 1) * 0.5;
    const tip = part(row) - wave(along) * 0.42;
    if (tip < 0.1 && tip > -0.04) return INKY;
    const feather = Math.floor(row - (tip < 0 ? 1 : 0));
    if (Math.abs(part(along + 0.5) - 0.5) < 0.035) return mix(thin, base, 0.4);
    return feather % 3 === 0 ? thin : feather % 3 === 1 ? other : mix(base, thin, 0.12);
  },
  // Wings folded back along both sides, a skyline on the jaw, and the shimmer of a pigeon's neck under the chin.
  PIGEONS: ({ f, side, u }, { base, other, thin }) => {
    if (side < 0.62 && u > 1.7) return side < 0.36 ? other : side < 0.48 ? base : thin;
    const block = Math.floor((f + 12) / 0.52);
    const roof = -3.15 + ((block * 7) % 5) * 0.27 - Math.max(0, f - 1.8) * 0.5;
    if (u < roof && side > 0.9) {
      const window = part((f + 12) / 0.26) > 0.45 && part(u / 0.3) > 0.5 && (block * 13 + Math.floor(u / 0.3) * 5 + 90) % 3;
      return u > roof - 0.08 ? thin : window ? [252, 220, 120] : [26, 30, 52];
    }
    if (u < -4) return mix([120, 72, 168], [44, 156, 124], wave(u * 0.8 + side * 0.5));
    // Long feathers, each over the next.
    const along = 2.05 - f;
    const feather = (u + 1.95 + along * 0.38) / 0.72;
    const long = 5.7 - Math.floor(feather) * 0.42;
    if (feather < 0 || feather > 6 || along < Math.abs(feather - 3) * 0.3 || along > long - (part(feather) - 0.5) ** 2 * 2) return base;
    const at = part(feather);
    if (at < 0.14 || along > long - 0.3 - (at - 0.5) ** 2 * 2) return INKY;
    return Math.abs(at - 0.55) < 0.05 ? mix(thin, INKY, 0.2) : Math.floor(feather) & 1 ? other : at > 0.75 ? BONE : [214, 220, 232];
  },
  // Two front teeth under the bars, fur on the cheeks, and a tail laid over the top.
  BEAVERS: ({ f, side, u }, { base, other, thin }) => {
    if (f > 1.6 && side < 0.95 && u < -3.98 && u > -5.35) return side < 0.06 || side > 0.86 || u < -5.25 ? INKY : mix(BONE, [255, 255, 255], wave(side * 1.2));
    const tail = side - 1.95 - Math.min(0.45, (u - 1.9) * 0.3);
    if (u > 1.95 && tail < 0) {
      if (tail > -0.12) return INKY;
      const [a, b] = [part((over(f, u) + side) / 0.62), part((over(f, u) - side) / 0.62)];
      return a < 0.15 || b < 0.15 ? [78, 44, 26] : mix([152, 98, 54], [112, 66, 36], smooth(0.2, 1.8, side));
    }
    // Fur in tufts, dark over light.
    const tuft = (shift: number): number => -0.55 + shift + wave(f * 0.9 + shift) * 1.1 - f * 0.45;
    if (side > 1.4 || u < -4) for (const [shift, c] of [[-1.7, [84, 50, 30]], [-0.8, [122, 74, 42]], [0.1, [160, 106, 62]]] as const) if (u < tuft(shift)) return u > tuft(shift) - 0.14 ? INKY : c;
    return u < tuft(0.5) && side > 1.4 ? thin : side > 2.2 && Math.abs(u - 1.2) < 0.16 ? other : base;
  },
};

/** Air holes: on the crown, at the temples, over the ears, and along the jaw. */
const VENTS = [[1.7, 1.25, 4, 0.2], [-0.4, 1.35, 4.3, 0.22], [0.9, 2.95, 2.45, 0.24], [-0.6, 3.5, 1.6, 0.24], [-0.2, 3.8, -0.3, 0.25], [-0.1, 3.6, -1.5, 0.22], [1.7, 2.05, -4, 0.22]] as const;

type Look = [color: string, trim: string, third: string, team: string, number: string];
export const maskPaint = (...look: Look): Uint8ClampedArray => atOnce(maskPainting(...look));
/** The same, a little at a time. */
export function* maskPainting(...look: Look): Generator<void, Uint8ClampedArray> {
  const key = `mask${look.join()}`;
  const paint = has(key) ? null : yield* painting(...look);
  return kept(key, () => paint!);
}
function* painting(...[color, trim, third, team, number]: Look): Generator<void, Uint8ClampedArray> {
  const [base, other, thin] = [rgb(color), rgb(trim), rgb(third)];
  const lip = ((SHELL.down - 3) / (SHELL.down - 1)) * (TALL - 1);
  const art = ART[team] ?? flames;
  const sheet = (text: string, tall: number, squeeze: number, edge: number) => {
    const s = words(text, tall, squeeze, edge);
    /** What is at a place, with the middle of the words at 0: 0 nothing, 1 a letter, 2 the edge. */
    return (x: number, y: number): number => {
      const [a, b] = [Math.floor(x + s.w / 2), Math.floor(y + s.h / 2)];
      return a < 0 || b < 0 || a >= s.w || b >= s.h ? 0 : s.dots[b * s.w + a]!;
    };
  };
  // The maker over the brow, and the goalie's number on the chin, unless there are teeth there.
  const [made, digits] = [sheet(MAKER, 12, 1.25, 1), sheet(number, 22, 0.95, 3)];
  const chin = team === 'BEAVERS' ? 0 : -5.02;
  let i = 0;
  yield;
  return yield* wrapping(maskMesh(), MASK, TALL, ([f, r, u], _n, hollow) => {
    const row = Math.floor(i++ / WIDE);
    if (row > lip + 0.6) return INKY;
    const rim = opening(f, r, u);
    if (rim < 0) return [16, 16, 22, 0];
    // Pale foam shows inside the edge, and then a bead of rubber.
    if (rim < 0.07) return [222, 214, 196];
    if (rim < 0.17) return INKY;
    const side = Math.abs(r);
    for (const [vf, vr, vu, size] of VENTS) if (Math.abs(f - vf) + Math.abs(side - vr) * 0.8 + Math.abs(u - vu) < size * 1.7) return INKY;
    // Two slots over the brow keep it from steaming up.
    if (f > 2 && Math.abs(u - 1.86) < 0.055 && side > 0.3 && side < 1.05) return INKY;
    if (team !== 'OWLS' && team !== 'HOUNDS' && f > 2 && u > 1.9 && u < 2.7) {
      const mark = made(-r * 16, (2.28 - u) * 24);
      if (mark) return mark === 1 ? INKY : BONE;
    }
    if (chin && f > 1.5 && u < -4.1) {
      const mark = digits(-r * 15, (chin - u) * 15);
      if (mark) return mark === 1 ? BONE : INKY;
    }
    // The back is a plate of its own, held by two straps.
    if (f < -2.05 && f > -2.2 && u < 3.6) return INKY;
    if (f < -2.2) {
      const strap = Math.min(Math.abs(u - 1.7), Math.abs(u + 0.5));
      if (strap < 0.24) return strap > 0.17 ? INKY : [44, 44, 54];
    }
    return mix(art({ f, side, r, u, rim }, { base, other, thin }), INKY, Math.min(0.32, hollow * 1.2));
  }, WIDE);
}
