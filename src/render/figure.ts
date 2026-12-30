import { STICK } from '../data/tuning';
import type { Kit } from '../data/teams';
import { ATLAS, CELL, CLOTH, FACE, lookOf, paintOutfits, STAFF } from './outfit';
import { rgb } from './palette';
import { makeCanvas } from './text';

export { rgb };

/**
 * Hockey players as 3D figures built from balls, in the proportions of 16-bit
 * console sprites. The rink draws them in real 3D (see stage.ts), with flat
 * tones and dark outlines, and wraps painted sweaters and faces round them (see
 * outfit.ts). The team cards use a small software version.
 *
 * Every pose is built twice: plainly for the high playing view, and with
 * fingers, laces, ears and noses for close-ups.
 */
export const Pose = { Stride: 0, Glide: 6, Windup: 7, Shoot: 8, Follow: 9, Burst: 10, Cheer: 11, Tumble: 12, Flat: 13, Kneel: 14 } as const;
/** Close-up fighters: bare-headed and bare-handed. */
export const Brawl = { Guard: 0, Left: 1, Right: 2, Hurt: 3, Beaten: 4, Win: 5 } as const;
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5 } as const;

/** `Sweater` and `Face` are painted from a picture. The rest are plain colours. */
export enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape, Hair, Sweater, Face, Third, White }
export const MATERIALS = 17;

type P3 = readonly [f: number, r: number, up: number];
type Band = readonly [from: number, to: number, M];

/** Where the chest or head is, which way is up for it, and how big it is. */
export interface Frame { at: P3; up: readonly [f: number, up: number]; size: number }
const frame = (at: P3, up: P3 = [0, 0, 1], size = 1): Frame => {
  const n = Math.hypot(up[0], up[2]);
  return { at, up: [up[0] / n, up[2] / n], size };
};

/** Collects the balls of one pose: forward, right, up, radius and material. */
class Mold {
  readonly balls: number[] = [];
  /** Gap between the balls of a limb. Smaller is smoother, for close-ups. */
  step = 0.45;
  /** Whether to add the parts only seen up close. */
  fine = false;
  chest: Frame = frame([0, 0, 25]);
  head: Frame = frame([0, 0, 34]);

  ball(at: P3, size: number, m: M): void {
    this.balls.push(at[0], at[1], at[2], size, m);
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, ...bands: readonly Band[]): void {
    // Fat limbs look smooth with fewer balls than thin ones.
    const gap = Math.max(this.step * 1.55, Math.min(ra, rb) * this.step);
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const stripe = bands.find(([from, to]) => t >= from && t <= to);
      this.ball(mix(a, b, t), ra + (rb - ra) * t + (stripe ? 0.15 : 0), stripe ? stripe[2] : m);
    }
  }
}

const mix = (a: P3, b: P3, t: number): P3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: P3, f: number, r: number, up: number): P3 => [a[0] + f, a[1] + r, a[2] + up];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: P3): P3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** From a point, so far along each of some directions. */
const along = (at: P3, ...steps: readonly (readonly [P3, number])[]): P3 =>
  steps.reduce<P3>((p, [d, n]) => add(p, d[0] * n, d[1] * n, d[2] * n), at);

/** Stripes round an arm or a sock. */
const stripes = (s: Mold, from: number, to: number): Band[] => {
  if (!s.fine) return [[from, to, M.Trim]];
  const edge = (to - from) * 0.24;
  return [[from, from + edge, M.Third], [to - edge, to, M.Third], [from, to, M.Trim]];
};

/** Four fingers and a thumb, closed round something. `m` is a glove or bare skin. */
function fist(s: Mold, hand: P3, elbow: P3, size: number, m: M): void {
  const out = unit(sub(hand, elbow));
  const side = unit(cross(out, [0.2, 0, 1]));
  const over = cross(side, out);
  s.ball(hand, size * 0.9, m);
  for (let i = 0; i < 4; i++) {
    const across = (i - 1.5) * size * 0.43;
    s.ball(along(hand, [out, size * 0.55], [side, across], [over, size * 0.3]), size * 0.42, m);
    s.ball(along(hand, [out, size * 0.72], [side, across], [over, -size * 0.25]), size * 0.38, m);
  }
  s.ball(along(hand, [side, -Math.sign(hand[1] || 1) * size * 0.75], [over, size * 0.35]), size * 0.42, m);
}

function arm(s: Mold, shoulder: P3, hand: P3): void {
  const mid = mix(shoulder, hand, 0.5);
  const elbow = add(mid, -1.5, Math.sign(shoulder[1]) * 2.4, -1.5);
  s.limb(shoulder, elbow, 2.7, 2.3, M.Jersey);
  s.limb(elbow, hand, 2.2, 1.9, M.Jersey, ...stripes(s, 0.12, 0.52));
  if (!s.fine) {
    s.ball(hand, 2.4, M.Glove);
    return;
  }
  // A long padded cuff, open at the wrist.
  s.limb(mix(elbow, hand, 0.6), mix(elbow, hand, 0.66), 2.45, 2.5, M.Third);
  s.limb(mix(elbow, hand, 0.68), mix(elbow, hand, 0.9), 2.5, 2.2, M.Glove);
  fist(s, hand, elbow, 2.5, M.Glove);
}

function stick(s: Mold, top: P3, low: P3, blade: P3, sweep: number): void {
  const tip = add(blade, 1.5, sweep, 0.3);
  if (!s.fine) {
    s.limb(top, low, 0.8, 0.8, M.Wood);
    s.limb(low, blade, 0.8, 0.8, M.Wood);
    s.limb(blade, tip, 1.05, 1.05, M.Tape);
    return;
  }
  // White tape and a knob at the top, a maker's band, and black tape on the blade.
  s.ball(along(top, [unit(sub(top, low)), 1.6]), 1.1, M.White);
  s.limb(along(top, [unit(sub(top, low)), 1.4]), low, 0.72, 0.72, M.Wood, [0, 0.32, M.White]);
  s.limb(low, blade, 0.72, 0.72, M.Wood, [0.3, 0.36, M.Trim], [0.36, 0.52, M.Tape], [0.52, 0.58, M.Trim]);
  for (const up of [-0.35, 0.5]) s.limb(add(blade, 0, 0, up), add(tip, 0, 0, up), 0.62, 0.55, M.Tape, [0, 0.16, M.Wood]);
}

/** A boot with laces and a tongue, on a white holder and a steel blade. */
function boot(s: Mold, foot: P3): void {
  s.limb(add(foot, -2.6, 0, 0), add(foot, 3.2, 0, -0.4), 2, 1.7, M.Skate);
  if (!s.fine) {
    s.limb(add(foot, -3.4, 0, -2), add(foot, 4.2, 0, -2), 0.6, 0.6, M.Steel);
    return;
  }
  s.limb(add(foot, -2.4, 0, 0.4), add(foot, -1.4, 0, 2.6), 1.9, 1.9, M.Skate);
  s.limb(add(foot, 1.2, 0, 1), add(foot, 0.4, 0, 3), 1.05, 1, M.Third);
  for (let i = 0; i < 4; i++) s.limb(add(foot, 2.6 - i * 0.6, -0.8, 1.35 + i * 0.35), add(foot, 2.6 - i * 0.6, 0.8, 1.35 + i * 0.35), 0.32, 0.32, M.White);
  s.ball(add(foot, 3.6, 0, -0.4), 1.6, M.Skate);
  s.limb(add(foot, -3, 0, -1.6), add(foot, 3.4, 0, -1.6), 0.7, 0.7, M.White);
  s.limb(add(foot, -3.5, 0, -2.1), add(foot, 4.4, 0, -2.1), 0.42, 0.42, M.Steel);
}

/** Padded shorts, with a stripe down the outside. */
function thigh(s: Mold, socket: P3, knee: P3, ra: number, rb: number, side: number): void {
  s.limb(socket, knee, ra, rb, M.Pants);
  if (s.fine) s.limb(add(socket, 0, side * (ra - 0.9), 0), add(knee, 0, side * (rb - 0.9), 0), 1.15, 1.1, M.Trim);
}

/** The body inside the sweater. The picture on it is lined up with `chest`. */
function trunk(s: Mold, low: P3, chest: P3, w0: number, w1: number, r0: number, r1: number, size = 1): void {
  s.chest = frame(chest, sub(chest, low), size);
  const [rows, gap] = s.fine ? [0.07, 0.95] : [0.1, 1.2];
  for (let t = 0; t <= 1.001; t += rows) {
    const c = mix(low, chest, t);
    const half = w0 + (w1 - w0) * t;
    for (let r = -half; r <= half + 0.01; r += gap) s.ball(add(c, 0, r, 0), r0 + (r1 - r0) * t, M.Sweater);
    s.ball(add(c, 0, half, 0), r0 + (r1 - r0) * t, M.Sweater);
  }
}

/** Long legs, a baggy jersey and a small head, bent forward over a long stick. */
function drawSkater(s: Mold, pose: number): void {
  if (pose >= Pose.Tumble) return drawFallen(s, pose, true);
  const striding = pose < 6;
  const phase = striding ? (pose / 6) * Math.PI * 2 : 0;
  const push = striding ? Math.sin(phase) : pose === Pose.Burst ? 1.15 : 0;
  const low = pose === Pose.Burst ? 3 : pose === Pose.Cheer ? -2.5 : striding ? 1 : 0;
  const lean = pose === Pose.Burst ? 5 : pose === Pose.Cheer ? -5 : pose === Pose.Windup ? -1.5 : striding ? 1.5 : 0;
  const sway = push * 1.3;

  const hip: P3 = [-3.5, sway * 0.5, 18.5 - low];
  const chest: P3 = [2.5 + lean, sway, 27 - low * 1.3];
  const head: P3 = [6.5 + lean * 1.2, sway, 34 - low * 1.6];

  for (const side of [-1, 1]) {
    // One leg drives back and out while the other glides under the body.
    const drive = Math.max(0, push * side);
    const planted = pose === Pose.Shoot || pose === Pose.Follow || pose === Pose.Windup;
    const foot: P3 = planted
      ? [side > 0 ? -9 : 7, side * 6, 2.2]
      : [3 - drive * 14, side * (4.2 + drive * 7), 2.2 + drive * 2];
    const socket = add(hip, 0, side * 3, -1);
    const knee: P3 = [
      (socket[0] + foot[0]) / 2 + 4.6 - drive * 2, (socket[1] + foot[1]) / 2 + side * 0.8, 11 - low * 0.5,
    ];
    thigh(s, socket, mix(socket, knee, 0.8), 3.7, 3, side);
    s.limb(knee, add(foot, -0.5, 0, 1.6), 2.5, 2, M.Jersey, ...stripes(s, 0.25, 0.7));
    boot(s, foot);
  }

  // Breezers, then a jersey that widens to the shoulder pads.
  for (let r = -2.6; r <= 2.6; r += 1.3) s.ball(add(hip, 0, r, 0), 3.8, M.Pants);
  trunk(s, add(hip, 0.4, 0, 3), chest, 2.6, 4.8, 3.8, 3.9);
  const left = add(chest, 0, -6.2, 1);
  const right = add(chest, 0, 6.2, 1);
  s.ball(left, 3.1, M.Sweater);
  s.ball(right, 3.1, M.Sweater);

  // The blade rests exactly where the game puts the puck.
  const reach = (STICK.reach + 2.5) / BODY;
  let top: P3 = [6.5 + lean, -5 + sway, 21.5 - low];
  let grip: P3 = [10.5 + lean, 0.5 + sway, 13.5 - low];
  let blade: P3 = [reach, 0.5, 0.9];
  let sweep = -4.6;
  if (pose === Pose.Windup) {
    top = [6, 1.5, 24];
    grip = [0.5, 9.5, 22];
    blade = [-13, 15, 32];
    sweep = -1;
  } else if (pose === Pose.Shoot) {
    top = [8, -4, 21];
    grip = [11.5, 1, 14];
    blade = [17, 1.5, 1];
  } else if (pose === Pose.Follow) {
    top = [8, -4, 23];
    grip = [13, -6, 23];
    blade = [22, -13, 25];
    sweep = -3;
  } else if (pose === Pose.Cheer) {
    top = [2, 9.5, 43];
    grip = [2, 8, 36];
  }
  if (pose === Pose.Cheer) {
    arm(s, right, top);
    arm(s, left, [2, -10, 43]);
    stick(s, grip, top, [2, 12, 58], 4);
  } else {
    stick(s, top, grip, blade, sweep);
    arm(s, left, top);
    arm(s, right, grip);
  }

  // A collar in the second colour keeps the helmet clear of the sweater.
  for (let r = -4; r <= 4; r += s.fine ? 0.8 : 1.3) s.ball(add(chest, 0.6, r, s.fine ? 1.5 : 2.6), 2.3, s.fine ? M.Sweater : M.Trim);
  if (s.fine) s.limb(add(chest, 1, -2.4, 3.4), add(chest, 1, 2.4, 3.4), 1.3, 1.3, M.Trim);
  s.limb(chest, head, 2.3, 2.3, M.Skin);
  noggin(s, head, true);
}

/** Knocked backwards, flat out, then up on one knee. */
function drawFallen(s: Mold, pose: number, dressed: boolean): void {
  const air = pose === Pose.Tumble;
  if (pose === Pose.Kneel) {
    const hip: P3 = [-3, 0, 9];
    const chest: P3 = [1, 0, 17];
    thigh(s, add(hip, 0, -3, 0), [4, -4.5, 8], 3.9, 3.4, -1);
    s.limb([4, -4.5, 8], [3, -4.5, 3], 2.9, 2.4, M.Jersey, ...stripes(s, 0.25, 0.7));
    boot(s, [3.5, -4.5, 2.2]);
    thigh(s, add(hip, 0, 3, 0), [2, 4.5, 3], 3.9, 3.3, 1);
    s.limb([2, 4.5, 3], [-7, 5, 2.4], 2.8, 2.3, M.Jersey, ...stripes(s, 0.25, 0.7));
    torso(s, hip, chest);
    arm(s, add(chest, 0, -6.8, 1.2), [8, -6, 5]);
    arm(s, add(chest, 0, 6.8, 1.2), [8, 6, 5]);
    noggin(s, add(chest, 3.5, 0, 7), dressed);
    return;
  }
  // On the back, head away from the direction they were facing.
  const hip: P3 = air ? [-2, 0, 13] : [0, 0, 4.4];
  const chest: P3 = air ? [-9.5, 0, 17] : [-9.5, 0, 4.8];
  for (const side of [-1, 1]) {
    const knee: P3 = air ? [6, side * 4.5, 17 + side * 2] : [7, side * 4.8, side > 0 ? 8.5 : 4.5];
    const foot: P3 = air ? [13, side * 6, 14 + side * 4] : [side > 0 ? 11 : 15, side * 6.5, 3];
    thigh(s, add(hip, 0, side * 3, 0), mix(hip, knee, 0.85), 3.9, 3.5, side);
    s.limb(knee, foot, 2.9, 2.3, M.Jersey, ...stripes(s, 0.25, 0.7));
    s.limb(foot, add(foot, 1.5, 0, 3.5), 2.1, 1.9, M.Skate);
    if (s.fine) s.limb(add(foot, 2.6, 0, -1), add(foot, 4, 0, 4.6), 0.5, 0.5, M.Steel);
  }
  torso(s, hip, chest);
  arm(s, add(chest, 0, -6.4, 0), air ? [-9, -15, 22] : [-13, -15, 2.8]);
  arm(s, add(chest, 0, 6.4, 0), air ? [-5, 14, 25] : [-6, 16, 2.8]);
  noggin(s, add(chest, -7, 0, air ? 3.5 : 0.4), dressed, air ? [-0.9, 0, 0.45] : [-1, 0, 0.12]);
}

function torso(s: Mold, hip: P3, chest: P3): void {
  for (let r = -3; r <= 3; r += 1.5) s.ball(add(hip, 0, r, 0), 4.1, M.Pants);
  trunk(s, add(mix(hip, chest, 0.15), 0, 0, 0.4), add(chest, 0, 0, 0.4), 3.2, 5.2, 4, 4.3);
  s.ball(add(chest, 0, -6.6, 0.6), 3.5, M.Sweater);
  s.ball(add(chest, 0, 6.6, 0.6), 3.5, M.Sweater);
}

/** A head, `up` being the way it points. The picture of the face is lined up with it. */
function noggin(s: Mold, head: P3, helmet: boolean, up: P3 = [0, 0, 1], k = 1): void {
  s.head = frame(head, up, k);
  const [uf, uu] = s.head.up;
  const at = (f: number, r: number, u: number): P3 => add(head, (f * uu + u * uf) * k, r * k, (u * uu - f * uf) * k);
  const ball = (f: number, r: number, u: number, size: number, m: M) => s.ball(at(f, r, u), size * k, m);
  if (!s.fine) {
    ball(1.5, 0, -1.4, 2.8, M.Face);
    ball(0, 0, 0.7, 3.4, helmet ? M.Helmet : M.Hair);
    ball(-1.3, 0, -0.2, 3.2, helmet ? M.Helmet : M.Hair);
    return;
  }
  // Skull, cheeks, jaw and chin, then a nose and ears.
  ball(0, 0, 0.3, 3.45, M.Face);
  ball(0.7, 0, -1.2, 3, M.Face);
  for (const side of [-1, 1]) {
    ball(1.5, side * 1.15, -1.5, 1.75, M.Face);
    ball(0.9, side * 1, -2.9, 1.75, M.Face);
    ball(-0.1, side * 3.35, -0.7, 0.8, M.Skin);
    ball(0.1, side * 3.3, -1.3, 0.62, M.Skin);
  }
  ball(1.7, 0, -3.3, 1.5, M.Face);
  s.limb(at(3.3, 0, -0.2), at(3.75, 0, -1.3), 0.42 * k, 0.72 * k, M.Face);
  if (!helmet) {
    // A thick head of hair, untidy from the scrap.
    ball(-0.6, 0, 1.7, 3.45, M.Hair);
    ball(-1.5, 0, -0.2, 3.3, M.Hair);
    ball(-1.4, 0, -2, 2.4, M.Hair);
    for (const [f, r, u, size] of [[1.9, -1.5, 3.1, 1.3], [2.2, 0.3, 3.3, 1.3], [1.7, 1.8, 3, 1.2], [0, -2.4, 3.2, 1.5], [-0.6, 2, 3.6, 1.6], [-0.4, 0, 4.3, 1.5], [-3, 1, 1.8, 1.6], [-3, -1.2, 2.2, 1.6], [-3, 0, -2.8, 1.5]] as const) ball(f, r, u, size, M.Hair);
    return;
  }
  // The shell comes down to the eyebrows, and over the ears.
  ball(-0.35, 0, 1.75, 3.85, M.Helmet);
  ball(-1.5, 0, 0.3, 3.55, M.Helmet);
  ball(-1.5, 0, -1.1, 2.9, M.Helmet);
  for (const side of [-1, 1]) {
    ball(-0.6, side * 2.1, 0.9, 2.05, M.Helmet);
    ball(-1.2, side * 2.6, -0.5, 1.35, M.Helmet);
    // Air holes along the top.
    for (const f of [0.9, -0.7, -2.3]) ball(f, side * 1.35, 5 - Math.abs(f + 0.4) * 0.42, 0.42, M.Tape);
    // Straps down to the chin.
    s.limb(at(0.5, side * 3.2, -1), at(1.4, side * 1.5, -4), 0.28 * k, 0.28 * k, M.Tape);
  }
  // A raised stripe over the middle, and a brim.
  for (let a = 0.35; a < 2.7; a += 0.1) ball(-0.35 + Math.cos(a) * 3.4, 0, 1.75 + Math.sin(a) * 3.4, 0.6, M.Third);
  for (let a = -1; a <= 1; a += 0.2) ball(0.1 + Math.cos(a) * 3.35, Math.sin(a) * 3.35, 0.75, 0.42, M.Helmet);
}

/** Gloves off, sleeves up. */
function drawFighter(s: Mold, pose: number): void {
  if (pose === Brawl.Beaten) return drawFallen(s, Pose.Flat, false);
  const back = pose === Brawl.Hurt ? -4 : pose === Brawl.Left || pose === Brawl.Right ? 2.5 : 0;
  const hip: P3 = [-1, 0, 16.5];
  const chest: P3 = [0.5 + back, 0, 26];
  const head: P3 = [1.5 + back * 1.7, 0, 34.5];
  for (const side of [-1, 1]) {
    const foot: P3 = [side * 5, side * 4.5, 2.2];
    const knee: P3 = [side * 3 + 2.5, side * 4.2, 9.6];
    thigh(s, add(hip, 0, side * 3.2, -1), mix(add(hip, 0, side * 3.2, -1), knee, 0.8), 3.9, 3.5, side);
    s.limb(knee, add(foot, -0.5, 0, 1.6), 2.9, 2.3, M.Jersey, ...stripes(s, 0.25, 0.7));
    boot(s, foot);
  }
  torso(s, hip, chest);
  const fists: readonly [P3, P3] = pose === Brawl.Left ? [[18, -2, 32], [6, 6, 27]]
    : pose === Brawl.Right ? [[7, -6, 27], [18, 2, 32]]
      : pose === Brawl.Hurt ? [[3, -11, 22], [2, 11, 24]]
        : pose === Brawl.Win ? [[1, -9, 45], [1, 9, 45]] : [[9, -5, 30], [7, 5, 28]];
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    const shoulder = add(chest, 0, side * 6.8, 0.8);
    const hand = fists[i];
    const elbow = add(mix(shoulder, hand, 0.5), -1, side * 2.4, pose === Brawl.Win ? 0 : -2.4);
    s.limb(shoulder, elbow, 3.1, 2.7, M.Jersey);
    s.limb(elbow, mix(elbow, hand, 0.45), 2.7, 2.6, M.Jersey, ...stripes(s, 0.2, 1));
    s.limb(mix(elbow, hand, 0.45), hand, 1.9, 1.7, M.Skin);
    fist(s, hand, elbow, 2.5, M.Skin);
  }
  s.limb(add(chest, 0.6, -2.6, 4), add(chest, 0.6, 2.6, 4), 1.4, 1.4, M.Trim);
  s.limb(chest, head, 2.2, 2.2, M.Skin);
  // Rocked back by a punch.
  noggin(s, head, false, pose === Brawl.Hurt ? [-0.35, 0, 1] : pose === Brawl.Win ? [-0.15, 0, 1] : [0.08, 0, 1], 1.12);
}

function drawGoalie(s: Mold, pose: number): void {
  const down = pose === Save.Butterfly ? 6 : pose === Save.Left || pose === Save.Right ? 4 : pose === Save.Hold ? 5 : 0;
  const reach = pose === Save.Left ? -1 : pose === Save.Right ? 1 : 0;
  const step = pose === Save.Shuffle ? 1.5 : 0;
  const shift = reach * 3;
  const hip: P3 = [-3, shift * 0.5, 16.5 - down];
  const chest: P3 = [1.5, shift, 25.5 - down];
  const head: P3 = [4.5, shift * 1.1, 33 - down];

  for (const side of [-1, 1]) {
    let knee: P3 = [3, side * (4.8 + step), 12 - down * 0.4];
    let foot: P3 = [3.5, side * (6.6 + step * 1.6), 2.6];
    if (pose === Save.Butterfly || pose === Save.Hold) {
      knee = [4, side * 3.4, 6];
      foot = [3, side * (pose === Save.Hold ? 9 : 13), 3.4];
    } else if (reach === side) {
      knee = [4, side * 7, 6];
      foot = [3, side * 18, 3.2];
    } else if (reach) {
      knee = [4, side * 2.5, 6];
      foot = [2, side * 6.5, 3];
    }
    thigh(s, add(hip, 0, side * 3.4, 0), knee, 4.6, 4, side);
    // Pads are wide and flat, so two rows side by side.
    const across = pose === Save.Butterfly || pose === Save.Hold || reach === side;
    for (const o of [-1.7, 0, 1.7]) {
      const shiftPad = across ? [0, 0, o] as const : [0, o, 0] as const;
      s.limb(add(knee, 1, shiftPad[1], shiftPad[2] + 1), add(foot, 1, shiftPad[1], shiftPad[2]), 3, 2.9, M.Pad,
        ...(s.fine ? [[0.1, 0.16, M.Third], [0.16, 0.4, M.Trim], [0.4, 0.46, M.Third], [0.8, 0.86, M.Trim]] as Band[] : [[0.42, 0.55, M.Trim]] as Band[]));
    }
    if (s.fine) {
      // A stitched roll down each edge, and three across the knee.
      const edge = (o: number): P3 => (across ? [0.9, 0, o] : [0.9, o, 0]);
      for (const o of [-3.6, 3.6]) s.limb(add(knee, ...edge(o)), add(foot, ...edge(o)), 1.35, 1.35, M.Pad, [0.2, 0.36, M.Trim]);
      for (const t of [0.02, 0.5, 0.62]) {
        const c = mix(knee, foot, t);
        s.limb(add(c, 3.4, across ? 0 : -1.9, across ? -1.9 : 0), add(c, 3.4, across ? 0 : 1.9, across ? 1.9 : 0), 0.8, 0.8, M.White);
      }
    }
    s.limb(add(foot, -1, 0, -1.4), add(foot, 3, side, -1.6), 1.6, 1.4, M.Skate);
  }

  for (let r = -3.6; r <= 3.6; r += 1.2) s.ball(add(hip, 0, r, 0), 4.4, M.Pants);
  trunk(s, add(hip, 0.4, 0, 3), chest, 3.6, 6, 4.6, 4.6, 1.2);
  const left = add(chest, 0, -8.2, 1.5);
  const right = add(chest, 0, 8.2, 1.5);
  s.ball(left, 4.2, M.Sweater);
  s.ball(right, 4.2, M.Sweater);

  // Catching glove on one hand, blocker and stick on the other.
  const mitt: P3 = pose === Save.Left ? [6, -17, 19] : pose === Save.Hold ? [9, -1, 14] : [8, -11.5, 17 - down * 0.4];
  const block: P3 = pose === Save.Right ? [6, 16, 17] : pose === Save.Hold ? [8, 6, 13] : [8, 11, 15 - down * 0.4];
  arm(s, left, mitt);
  arm(s, right, block);
  if (s.fine) {
    // A deep pocket with a laced edge, and a flat board on the other hand.
    s.ball(add(mitt, -0.6, 0, 0), 3.6, M.Glove);
    for (let a = 0; a < 6.2; a += 0.16) s.ball(add(mitt, 1.4, Math.cos(a) * 3.4, Math.sin(a) * 3.6), 1.3, a > 0.8 && a < 2.4 ? M.White : M.Glove);
    s.ball(add(mitt, 0.9, 0, 0), 2.7, M.Trim);
    s.limb(add(mitt, -1, 0, -4), add(mitt, -0.4, 0, -5.4), 2.6, 2.7, M.Third);
    for (let u = -4; u <= 4; u += 0.9) for (const o of [-1.7, 0, 1.7]) s.ball(add(block, 1.4, o, u), 1.9, Math.abs(u) > 3.4 ? M.Trim : Math.abs(u) < 1 ? M.Third : M.Pad);
  } else {
    s.ball(mitt, 4.1, M.Glove);
    s.ball(add(mitt, 1.6, 0.6, 0.4), 3, M.Trim);
    for (const u of [-3, -1, 1, 3]) s.ball(add(block, 1.4, 0, u), 2.9, M.Pad);
  }
  if (pose !== Save.Hold) {
    const heel: P3 = [12, block[1] * 0.35, 1.2];
    s.limb(add(block, 1, 0, 0), heel, 1, 1.5, M.Wood);
    s.limb(heel, add(heel, 0.5, -8, 0), 1.5, 1.3, M.Wood);
  }

  s.limb(chest, head, 2.8, 2.8, M.Skin);
  s.head = frame(head, [0, 0, 1], 1.12);
  if (!s.fine) {
    s.ball(head, 3.8, M.Helmet);
    s.ball(add(head, 1.6, 0, -1), 3.4, M.Face);
    return;
  }
  // The mask: painted in front, with a plate behind and a guard below the chin.
  s.ball(add(head, 0.3, 0, 0.4), 4, M.Face);
  s.ball(add(head, 1.4, 0, -1.6), 3.3, M.Face);
  s.ball(add(head, 2, 0, -3.4), 1.9, M.Face);
  s.ball(add(head, -1.2, 0, 0.3), 3.8, M.Helmet);
  s.ball(add(head, -3.4, 0, 0.2), 2.2, M.Third);
  s.limb(add(head, 3.4, -1.6, -5), add(head, 3.4, 1.6, -5), 0.7, 0.7, M.White);
}

/** How far apart players sit on the bench. */
export const SEAT = 16;
/** Seven players waiting for a shift, facing forward along the bench. */
function drawBench(s: Mold): void {
  for (let i = 0; i < 7; i++) {
    const r = (i - 3) * SEAT;
    const lean = [0, 1.5, 0.5, 2, 0, 1, 2][i]!;
    trunk(s, [0, r, 10], [lean, r, 18], 1.6, 2.6, 3.8, 4);
    for (const side of [-1, 1]) {
      s.ball([lean, r + side * 5, 19], 3.2, M.Jersey);
      thigh(s, [1, r + side * 3, 8], [8, r + side * 3, 8], 3.4, 3, side);
      s.limb([8.4, r + side * 3, 7], [8.4, r + side * 3, 3], 2.4, 2, M.Jersey, ...stripes(s, 0.2, 0.8));
      s.limb([lean, r + side * 6, 17], [8, r + side * 3, 11], 2.6, 2.4, M.Jersey, ...stripes(s, 0.35, 0.7));
      s.ball([8.5, r + side * 2.5, 11], 2.7, M.Glove);
    }
    noggin(s, [lean + 1.5, r, 26], true);
    // Everybody holds a stick upright between their knees.
    s.limb([9.6, r, 8], [9.2, r + 1, 24], 0.7, 0.7, M.Wood, [0.75, 1, M.White]);
  }
  s.chest = frame([1, 0, 18], [0.1, 0, 1]);
  s.head = frame([2.3, 0, 26]);
}

/** A coach in a suit, or an official: standing with folded arms, or seated at a table. */
function drawStaff(s: Mold, seated: boolean): void {
  const z = seated ? -9 : 0;
  for (const side of [-1, 1]) {
    const socket: P3 = [-0.5, side * 2.4, 17 + z];
    const knee: P3 = seated ? [7, side * 2.8, 17 + z] : [0.8, side * 2.8, 10];
    const foot: P3 = seated ? [7.5, side * 2.8, 2] : [0, side * 3, 2];
    s.limb(socket, knee, 2.9, 2.4, M.Pants);
    s.limb(knee, foot, 2.3, 1.8, M.Pants);
    s.limb(add(foot, -0.8, 0, -0.6), add(foot, 2.6, 0, -0.8), 1.4, 1.2, M.Skate);
    // Arms folded, or resting on the table.
    const elbow: P3 = seated ? [2.4, side * 6, 21 + z] : [2, side * 6.2, 21.5];
    const hand: P3 = seated ? [8, side * 3.4, 20 + z] : [5.2, -side * 2, 23.2 + side * 0.8];
    s.limb([0, side * 5, 27 + z], elbow, 2.5, 2.1, M.Jersey);
    s.limb(elbow, hand, 2.1, 1.8, M.Jersey, [0.9, 1, M.White]);
    s.ball(hand, 1.7, M.Skin);
  }
  trunk(s, [0, 0, 19 + z], [0.4, 0, 27 + z], 2.4, 3.6, 3, 3.2, 0.82);
  s.limb([0.5, 0, 28 + z], [1, 0, 33 + z], 1.9, 1.9, M.Skin);
  noggin(s, [1.2, 0, 35.5 + z], false);
}

function drawPuck(s: Mold): void {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.ball([Math.cos(a) * 1.9, Math.sin(a) * 1.9, 1.2], 1.25, M.Tape);
  }
  s.ball([0, 0, 1.2], 1.4, M.Tape);
}

/** Steps in one full stride. */
const STRIDES = 12;
/** Size of skaters against the rink. */
export const BODY = 1.05;

/** Which part of the ball list a pose is, and where its sweater and face go. */
export interface Shape { first: number; count: number; chest: Frame; head: Frame; fine: Shape | null }

/** Every pose in one list, five numbers per ball, ready for the graphics card. */
export class Figures {
  readonly data: Float32Array;
  readonly bench: Shape;
  readonly puck: Shape;
  readonly standing: Shape;
  readonly seated: Shape;
  private readonly strides: Shape[] = [];
  private readonly skaters: Shape[] = [];
  private readonly goalies: Shape[] = [];
  private readonly fighters: Shape[] = [];

  constructor() {
    const s = new Mold();
    const once = (draw: () => void, fine: boolean, step: number): Shape => {
      s.fine = fine;
      s.step = step;
      const first = s.balls.length / 5;
      draw();
      return { first, count: s.balls.length / 5 - first, chest: s.chest, head: s.head, fine: null };
    };
    const add = (draw: () => void): Shape => ({ ...once(draw, false, 0.45), fine: once(draw, true, 0.27) });
    for (let i = 0; i < STRIDES; i++) this.strides.push(add(() => drawSkater(s, (i / STRIDES) * 6)));
    for (let pose = Pose.Glide; pose <= Pose.Kneel; pose++) this.skaters[pose] = add(() => drawSkater(s, pose));
    for (let pose = 0; pose < 6; pose++) this.goalies.push(add(() => drawGoalie(s, pose)));
    // Fights are only ever seen up close.
    for (let pose = 0; pose < 6; pose++) this.fighters.push(once(() => drawFighter(s, pose), true, 0.2));
    this.bench = add(() => drawBench(s));
    this.puck = once(() => drawPuck(s), false, 0.45);
    this.standing = add(() => drawStaff(s, false));
    this.seated = add(() => drawStaff(s, true));
    this.data = new Float32Array(s.balls);
  }

  /** Below 6 is a point in the stride, and can be a fraction. */
  skater(pose: number): Shape {
    return pose < 6 ? this.strides[Math.floor((pose / 6) * STRIDES) % STRIDES]! : this.skaters[pose]!;
  }

  goalie(pose: number): Shape {
    return this.goalies[pose]!;
  }

  fighter(pose: number): Shape {
    return this.fighters[pose]!;
  }
}

const INK = [14, 20, 38];
const mix3 = (a: number[], b: number[], t: number): number[] => a.map((v, i) => Math.round(v + (b[i]! - v) * t));

type Colors = Record<number, string>;
const SHARED: Colors = {
  [M.Wood]: '#d8a018', [M.Skate]: '#20222c', [M.Steel]: '#b9c6d2', [M.Pad]: '#f0f0ec', [M.Tape]: '#181820', [M.White]: '#f4f4f0',
};

function colorsOf(kit: Kit, who: number): Colors {
  const { skin, hair } = lookOf(kit, who);
  return {
    ...SHARED,
    [M.Jersey]: kit.jersey, [M.Trim]: kit.trim, [M.Pants]: kit.pants, [M.Helmet]: kit.helmet, [M.Third]: kit.third,
    [M.Skin]: skin, [M.Glove]: kit.gloves, [M.Hair]: hair, [M.Sweater]: kit.jersey, [M.Face]: skin,
  };
}

/** One colour per material, 0 to 1, for the graphics card. */
function packed(colors: Colors): Float32Array {
  const out = new Float32Array(MATERIALS * 3);
  for (const [m, hex] of Object.entries(colors)) out.set(rgb(hex).map((v) => v / 255), Number(m) * 3);
  return out;
}

/** For each side, one palette per player. */
export const palettesOf = (kits: readonly [Kit, Kit]): Float32Array[][] => [
  ...kits.map((kit) => [0, 1, 2, 3].map((who) => packed(colorsOf(kit, who)))),
  STAFF.map(({ suit, trousers, look }) => packed({
    ...SHARED, [M.Jersey]: suit, [M.Trim]: suit, [M.Third]: suit, [M.Pants]: trousers, [M.Sweater]: suit, [M.Helmet]: suit, [M.Glove]: suit,
    [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair,
  })),
];

/** Size of a team card picture in dots, and where the feet are in it. */
export const CARD = 128;
export const CARD_FOOT = 100;
/** Dots of the picture to each rink unit. */
const CARD_FINE = 2;
const SIN = 0.42;
const COS = 0.907;
const LIGHT = [-0.42, -0.62, 0.66] as const;

/** Where the top of each picture is, measured up from the middle of the chest or head. */
export const CLOTH_TOP = 5.5;
export const FACE_TOP = 3.2;

/** Finds a figure's own directions at a point on it: right, up and ahead, from the middle of `f`. */
function within(f: Frame, q: P3): P3 {
  const [a, r, u] = sub(q, f.at);
  return [r / f.size, (a * f.up[0] + u * f.up[1]) / f.size, (a * f.up[1] - u * f.up[0]) / f.size];
}

const wardrobes = new Map<string, ImageData>();

/** A skater on a team card, drawn without the graphics card. */
export function portrait(kit: Kit, pose: number, angle: number): HTMLCanvasElement {
  const key = kit.name + kit.jersey;
  let wardrobe = wardrobes.get(key);
  if (!wardrobe) wardrobes.set(key, (wardrobe = paintOutfits([kit, kit]).getContext('2d')!.getImageData(0, 0, ATLAS, CELL * 3)));
  const mold = new Mold();
  mold.fine = true;
  mold.step = 0.3;
  drawSkater(mold, pose);
  const mat = new Uint8Array(CARD * CARD);
  const light = new Float32Array(CARD * CARD);
  const depth = new Float32Array(CARD * CARD).fill(-1e9);
  /** The painted colour, where there is one. */
  const ink: (number[] | undefined)[] = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const S = CARD_FINE;
  for (let b = 0; b < mold.balls.length; b += 5) {
    const [f, r, up, radius, m] = mold.balls.slice(b, b + 5) as [number, number, number, number, number];
    const y = f * sin + r * cos;
    const sx = CARD / 2 + (f * cos - r * sin) * S;
    const sy = CARD_FOOT + (y * SIN - up * COS) * S;
    const near = y * COS + up * SIN;
    const size = radius * S;
    for (let py = Math.max(1, Math.ceil(sy - size - 0.5)); py <= Math.min(CARD - 2, sy + size - 0.5); py++) {
      for (let px = Math.max(1, Math.ceil(sx - size - 0.5)); px <= Math.min(CARD - 2, sx + size - 0.5); px++) {
        const dx = (px + 0.5 - sx) / S;
        const dy = (py + 0.5 - sy) / S;
        const h = Math.sqrt(Math.max(0, radius * radius - dx * dx - dy * dy));
        const i = py * CARD + px;
        if (h === 0 || near + h <= depth[i]!) continue;
        depth[i] = near + h;
        mat[i] = m;
        light[i] = (dx * LIGHT[0] + dy * LIGHT[1] + h * LIGHT[2]) / radius;
        ink[i] = undefined;
        if (m !== M.Sweater && m !== M.Face) continue;
        // The same place on the figure itself, and so on its picture.
        const [wx, wy, wz] = [dx, dy * SIN + h * COS, h * SIN - dy * COS];
        const face = m === M.Face;
        const [right, high, ahead] = within(face ? mold.head : mold.chest, [f + wx * cos + wy * sin, r - wx * sin + wy * cos, up + wz]);
        const behind = !face && ahead < 0;
        const wide = face ? FACE : CLOTH;
        const cell = face ? CELL / 2 : CELL;
        const u = Math.floor(clamp(0.5 + ((behind ? 1 : -1) * right) / wide) * cell) + (behind ? CELL * 4 : 0);
        const v = Math.floor(clamp(((face ? FACE_TOP : CLOTH_TOP) - high) / wide) * cell) + (face ? CELL * 2 : 0);
        const at = (v * ATLAS + u) * 4;
        ink[i] = [...wardrobe.data.slice(at, at + 3)];
      }
    }
  }
  const base = colorsOf(kit, 0);
  const plain = Array.from({ length: MATERIALS }, (_, m) => rgb(base[m] ?? '#000000'));
  const [canvas, g] = makeCanvas(CARD, CARD);
  const img = g.createImageData(CARD, CARD);
  for (let y = 1; y < CARD - 1; y++) {
    for (let x = 1; x < CARD - 1; x++) {
      const i = y * CARD + x;
      const cover = [i - 1, i + 1, i - CARD, i + CARD].find((j) => mat[j] && (!mat[i] || depth[j]! > depth[i]! + 4.2));
      let color: number[] | null = null;
      if (cover !== undefined) color = mix3(plain[mat[mat[i] ? i : cover]!]!, INK, 0.8);
      else if (mat[i]) {
        const c = ink[i] ?? plain[mat[i]!]!;
        const lit = light[i]!;
        color = lit > 0.78 ? mix3(c, [255, 255, 255], 0.2) : lit > 0.18 ? c : mix3(c, INK, 0.36);
      }
      if (color) img.data.set([...color, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

const clamp = (v: number): number => Math.max(0, Math.min(0.999, v));
