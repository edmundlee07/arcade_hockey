import { STICK } from '../data/tuning';
import type { Kit } from '../data/teams';
import { makeCanvas } from './text';

/**
 * Hockey players as rough 3D figures built from balls, in the proportions of
 * 16-bit console sprites. The rink draws them in real 3D (see stage.ts), with
 * flat tones and dark outlines. The team cards use a small software version.
 */
export const Pose = { Stride: 0, Glide: 6, Windup: 7, Shoot: 8, Follow: 9, Burst: 10, Cheer: 11, Tumble: 12, Flat: 13, Kneel: 14 } as const;
/** Close-up fighters: bare-headed and bare-handed. */
export const Brawl = { Guard: 0, Left: 1, Right: 2, Hurt: 3, Beaten: 4, Win: 5 } as const;
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5 } as const;

enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape, Hair }
export const MATERIALS = 13;

type P3 = readonly [f: number, r: number, up: number];

/** Collects the balls of one pose: forward, right, up, radius and material. */
class Mold {
  readonly balls: number[] = [];
  /** Gap between the balls of a limb. Smaller is smoother, for close-ups. */
  step = 0.45;

  ball(at: P3, size: number, m: M): void {
    this.balls.push(at[0], at[1], at[2], size, m);
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, band?: readonly [number, number, M]): void {
    // Fat limbs look smooth with fewer balls than thin ones.
    const gap = Math.max(this.step * 1.55, Math.min(ra, rb) * this.step);
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const stripe = band && t >= band[0] && t <= band[1];
      this.ball(mix(a, b, t), ra + (rb - ra) * t + (stripe ? 0.15 : 0), stripe ? band[2] : m);
    }
  }
}

const mix = (a: P3, b: P3, t: number): P3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: P3, f: number, r: number, up: number): P3 => [a[0] + f, a[1] + r, a[2] + up];

function arm(s: Mold, shoulder: P3, hand: P3): void {
  const mid = mix(shoulder, hand, 0.5);
  const elbow = add(mid, -1.5, Math.sign(shoulder[1]) * 2.4, -1.5);
  s.limb(shoulder, elbow, 2.7, 2.3, M.Jersey);
  s.limb(elbow, hand, 2.2, 1.9, M.Jersey, [0.25, 0.6, M.Trim]);
  s.ball(hand, 2.4, M.Glove);
}

function stick(s: Mold, top: P3, low: P3, blade: P3, sweep: number): void {
  s.limb(top, low, 0.8, 0.8, M.Wood);
  s.limb(low, blade, 0.8, 0.8, M.Wood);
  s.limb(blade, add(blade, 1.5, sweep, 0.3), 1.05, 1.05, M.Tape);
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
    s.limb(socket, mix(socket, knee, 0.8), 3.7, 3, M.Pants);
    s.limb(knee, add(foot, -0.5, 0, 1.6), 2.5, 2, M.Jersey, [0.35, 0.7, M.Trim]);
    s.limb(add(foot, -2.6, 0, 0), add(foot, 3.2, 0, -0.4), 2, 1.7, M.Skate);
    s.limb(add(foot, -3.4, 0, -2), add(foot, 4.2, 0, -2), 0.6, 0.6, M.Steel);
  }

  // Breezers, then a jersey that widens to the shoulder pads.
  for (let r = -2.6; r <= 2.6; r += 1.3) s.ball(add(hip, 0, r, 0), 3.8, M.Pants);
  for (let t = 0; t <= 1.001; t += 0.1) {
    const c = mix(add(hip, 0.4, 0, 3), chest, t);
    const half = 2.6 + t * 2.2;
    const m = t > 0.05 && t < 0.3 ? M.Trim : M.Jersey;
    for (let r = -half; r <= half; r += 1.2) s.ball(add(c, 0, r, 0), 3.8 + t * 0.1, m);
  }
  const left = add(chest, 0, -6.2, 1);
  const right = add(chest, 0, 6.2, 1);
  s.ball(left, 3.1, M.Jersey);
  s.ball(right, 3.1, M.Jersey);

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
  for (let r = -4; r <= 4; r += 1.3) s.ball(add(chest, 0.6, r, 2.6), 2.3, M.Trim);
  s.limb(chest, head, 2.3, 2.3, M.Skin);
  noggin(s, head, true);
}

/** Knocked backwards, flat out, then up on one knee. */
function drawFallen(s: Mold, pose: number, dressed: boolean): void {
  const air = pose === Pose.Tumble;
  if (pose === Pose.Kneel) {
    const hip: P3 = [-3, 0, 9];
    const chest: P3 = [1, 0, 17];
    s.limb(add(hip, 0, -3, 0), [4, -4.5, 8], 3.9, 3.4, M.Pants);
    s.limb([4, -4.5, 8], [3, -4.5, 3], 2.9, 2.4, M.Jersey, [0.35, 0.7, M.Trim]);
    s.limb([1, -4.5, 2], [6, -4.5, 1.6], 2.1, 1.9, M.Skate);
    s.limb(add(hip, 0, 3, 0), [2, 4.5, 3], 3.9, 3.3, M.Pants);
    s.limb([2, 4.5, 3], [-7, 5, 2.4], 2.8, 2.3, M.Jersey, [0.35, 0.7, M.Trim]);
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
    s.limb(add(hip, 0, side * 3, 0), mix(hip, knee, 0.85), 3.9, 3.5, M.Pants);
    s.limb(knee, foot, 2.9, 2.3, M.Jersey, [0.35, 0.7, M.Trim]);
    s.limb(foot, add(foot, 1.5, 0, 3.5), 2.1, 1.9, M.Skate);
  }
  torso(s, hip, chest);
  arm(s, add(chest, 0, -6.4, 0), air ? [-9, -15, 22] : [-13, -15, 2.8]);
  arm(s, add(chest, 0, 6.4, 0), air ? [-5, 14, 25] : [-6, 16, 2.8]);
  noggin(s, add(chest, -7, 0, air ? 3.5 : 0.4), dressed);
}

function torso(s: Mold, hip: P3, chest: P3): void {
  for (let r = -3; r <= 3; r += 1.5) s.ball(add(hip, 0, r, 0), 4.1, M.Pants);
  for (let t = 0.15; t <= 1.001; t += 0.1) {
    const half = 2.8 + t * 2.4;
    for (let r = -half; r <= half; r += 1.2) {
      s.ball(add(mix(hip, chest, t), 0, r, 0.4), 4 + t * 0.3, t < 0.32 ? M.Trim : M.Jersey);
    }
  }
  s.ball(add(chest, 0, -6.6, 0.6), 3.5, M.Jersey);
  s.ball(add(chest, 0, 6.6, 0.6), 3.5, M.Jersey);
}

function noggin(s: Mold, head: P3, helmet: boolean): void {
  s.ball(add(head, 1.5, 0, -1.4), 2.8, M.Skin);
  s.ball(add(head, 0, 0, 0.7), 3.4, helmet ? M.Helmet : M.Hair);
  s.ball(add(head, -1.3, 0, -0.2), 3.2, helmet ? M.Helmet : M.Hair);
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
    s.limb(add(hip, 0, side * 3.2, -1), mix(add(hip, 0, side * 3.2, -1), knee, 0.8), 3.9, 3.5, M.Pants);
    s.limb(knee, add(foot, -0.5, 0, 1.6), 2.9, 2.3, M.Jersey, [0.35, 0.7, M.Trim]);
    s.limb(add(foot, -2.4, 0, 0), add(foot, 2.8, 0, -0.4), 2.2, 1.9, M.Skate);
    s.limb(add(foot, -3.2, 0, -2), add(foot, 3.8, 0, -2), 0.6, 0.6, M.Steel);
  }
  torso(s, hip, chest);
  const fists: readonly [P3, P3] = pose === Brawl.Left ? [[18, -2, 32], [6, 6, 27]]
    : pose === Brawl.Right ? [[7, -6, 27], [18, 2, 32]]
      : pose === Brawl.Hurt ? [[3, -11, 22], [2, 11, 24]]
        : pose === Brawl.Win ? [[1, -9, 45], [1, 9, 45]] : [[9, -5, 30], [7, 5, 28]];
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    const shoulder = add(chest, 0, side * 6.8, 0.8);
    const fist = fists[i];
    const elbow = add(mix(shoulder, fist, 0.5), -1, side * 2.4, pose === Brawl.Win ? 0 : -2.4);
    s.limb(shoulder, elbow, 3.1, 2.7, M.Jersey);
    s.limb(elbow, mix(elbow, fist, 0.45), 2.7, 2.6, M.Trim);
    s.limb(mix(elbow, fist, 0.45), fist, 1.9, 1.8, M.Skin);
    s.ball(fist, 2.6, M.Skin);
  }
  s.limb(chest, head, 2.2, 2.2, M.Skin);
  s.ball(head, 3.9, M.Skin);
  s.ball(add(head, 3.7, 0, -0.6), 1.1, M.Skin);
  s.ball(add(head, 0.4, -4, 0), 1.2, M.Skin);
  s.ball(add(head, 0.4, 4, 0), 1.2, M.Skin);
  s.ball(add(head, 2.9, -1.7, 0.6), 0.8, M.Tape);
  s.ball(add(head, 2.9, 1.7, 0.6), 0.8, M.Tape);
  if (pose === Brawl.Hurt) s.ball(add(head, 3, 0, -2.4), 1, M.Tape);
  s.ball(add(head, -0.9, 0, 2), 3.7, M.Hair);
  s.ball(add(head, -2, 0, 0), 3.4, M.Hair);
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
    s.limb(add(hip, 0, side * 3.4, 0), knee, 4.6, 4, M.Pants);
    // Pads are wide and flat, so two rows side by side.
    const across = pose === Save.Butterfly || pose === Save.Hold || reach === side;
    for (const o of [-1.7, 0, 1.7]) {
      const shiftPad = across ? [0, 0, o] as const : [0, o, 0] as const;
      s.limb(add(knee, 1, shiftPad[1], shiftPad[2] + 1), add(foot, 1, shiftPad[1], shiftPad[2]), 3, 2.9, M.Pad, [0.42, 0.55, M.Trim]);
    }
    s.limb(add(foot, -1, 0, -1.4), add(foot, 3, side, -1.6), 1.6, 1.4, M.Skate);
  }

  for (let r = -3.6; r <= 3.6; r += 1.2) s.ball(add(hip, 0, r, 0), 4.4, M.Pants);
  for (let t = 0; t <= 1.001; t += 0.1) {
    const c = mix(add(hip, 0.4, 0, 3), chest, t);
    const half = 3.6 + t * 2.4;
    for (let r = -half; r <= half; r += 1.2) s.ball(add(c, 0, r, 0), 4.6, t > 0.05 && t < 0.25 ? M.Trim : M.Jersey);
  }
  const left = add(chest, 0, -8.2, 1.5);
  const right = add(chest, 0, 8.2, 1.5);
  s.ball(left, 4.2, M.Jersey);
  s.ball(right, 4.2, M.Jersey);

  // Catching glove on one hand, blocker and stick on the other.
  const mitt: P3 = pose === Save.Left ? [6, -17, 19] : pose === Save.Hold ? [9, -1, 14] : [8, -11.5, 17 - down * 0.4];
  const block: P3 = pose === Save.Right ? [6, 16, 17] : pose === Save.Hold ? [8, 6, 13] : [8, 11, 15 - down * 0.4];
  arm(s, left, mitt);
  arm(s, right, block);
  s.ball(mitt, 4.1, M.Glove);
  s.ball(add(mitt, 1.6, 0.6, 0.4), 3, M.Trim);
  for (const u of [-3, -1, 1, 3]) s.ball(add(block, 1.4, 0, u), 2.9, M.Pad);
  if (pose !== Save.Hold) {
    const heel: P3 = [12, block[1] * 0.35, 1.2];
    s.limb(add(block, 1, 0, 0), heel, 1, 1.5, M.Wood);
    s.limb(heel, add(heel, 0.5, -8, 0), 1.5, 1.3, M.Wood);
  }

  s.limb(chest, head, 2.8, 2.8, M.Skin);
  s.ball(head, 3.8, M.Helmet);
  s.ball(add(head, 1.6, 0, -1), 3.4, M.Pad);
  // Bars of the mask.
  s.limb(add(head, 4.4, -1.6, -1), add(head, 4.4, 1.6, -1), 0.9, 0.9, M.Tape);
}

/** Seven players waiting for a shift, facing forward along the bench. */
function drawBench(s: Mold): void {
  for (let i = 0; i < 7; i++) {
    const r = (i - 3) * 16;
    const lean = [0, 1.5, 0.5, 2, 0, 1, 2][i]!;
    s.limb([0, r, 9], [lean, r, 18], 4.4, 4.8, M.Jersey, [0, 0.25, M.Trim]);
    for (const side of [-1, 1]) {
      s.ball([lean, r + side * 5, 19], 3.4, M.Jersey);
      s.limb([1, r + side * 3, 8], [8, r + side * 3, 8], 3.4, 3, M.Pants);
      s.limb([lean, r + side * 6, 17], [8, r + side * 3, 11], 2.6, 2.4, M.Jersey);
      s.ball([8.5, r + side * 2.5, 11], 2.7, M.Glove);
    }
    noggin(s, [lean + 1.5, r, 26], true);
  }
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
/** Skaters are drawn a little under full size, which leaves more open ice. */
export const BODY = 0.9;

/** Which part of the ball list a pose is. */
export interface Shape { first: number; count: number }

/** Every pose in one list, five numbers per ball, ready for the graphics card. */
export class Figures {
  readonly data: Float32Array;
  readonly bench: Shape;
  readonly puck: Shape;
  private readonly strides: Shape[] = [];
  private readonly skaters: Shape[] = [];
  private readonly goalies: Shape[] = [];
  private readonly fighters: Shape[] = [];

  constructor() {
    const s = new Mold();
    const add = (draw: () => void): Shape => {
      const first = s.balls.length / 5;
      draw();
      return { first, count: s.balls.length / 5 - first };
    };
    for (let i = 0; i < STRIDES; i++) this.strides.push(add(() => drawSkater(s, (i / STRIDES) * 6)));
    for (let pose = Pose.Glide; pose <= Pose.Kneel; pose++) this.skaters[pose] = add(() => drawSkater(s, pose));
    for (let pose = 0; pose < 6; pose++) this.goalies.push(add(() => drawGoalie(s, pose)));
    s.step = 0.2;
    for (let pose = 0; pose < 6; pose++) this.fighters.push(add(() => drawFighter(s, pose)));
    s.step = 0.45;
    this.bench = add(() => drawBench(s));
    this.puck = add(() => drawPuck(s));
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
export const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a: number[], b: number[], t: number): number[] => a.map((v, i) => Math.round(v + (b[i]! - v) * t));

function colorsOf(kit: Kit): Record<number, string> {
  return {
    [M.Jersey]: kit.jersey, [M.Trim]: kit.trim, [M.Pants]: kit.pants, [M.Helmet]: kit.helmet,
    [M.Skin]: '#e8a880', [M.Glove]: kit.gloves, [M.Wood]: '#d8a018', [M.Skate]: '#20222c',
    [M.Steel]: '#b9c6d2', [M.Pad]: '#f0f0ec', [M.Tape]: '#181820', [M.Hair]: '#6b3f22',
  };
}

/** One colour per material, 0 to 1, for the graphics card. */
export function paletteOf(kit: Kit): Float32Array {
  const out = new Float32Array(MATERIALS * 3);
  for (const [m, hex] of Object.entries(colorsOf(kit))) out.set(rgb(hex).map((v) => v / 255), Number(m) * 3);
  return out;
}

/** Size of a team card picture in dots, and where the feet are in it. */
export const CARD = 64;
export const CARD_FOOT = 50;
const SIN = 0.42;
const COS = 0.907;
const LIGHT = [-0.42, -0.62, 0.66] as const;

/** A skater on a team card, drawn without the graphics card. */
export function portrait(kit: Kit, pose: number, angle: number): HTMLCanvasElement {
  const mold = new Mold();
  drawSkater(mold, pose);
  const mat = new Uint8Array(CARD * CARD);
  const tone = new Uint8Array(CARD * CARD);
  const depth = new Float32Array(CARD * CARD).fill(-1e9);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let b = 0; b < mold.balls.length; b += 5) {
    const [f, r, up, size, m] = mold.balls.slice(b, b + 5) as [number, number, number, number, number];
    const y = f * sin + r * cos;
    const sx = CARD / 2 + f * cos - r * sin;
    const sy = CARD_FOOT + y * SIN - up * COS;
    const near = y * COS + up * SIN;
    const radius = size;
    for (let py = Math.max(1, Math.ceil(sy - radius - 0.5)); py <= Math.min(CARD - 2, sy + radius - 0.5); py++) {
      for (let px = Math.max(1, Math.ceil(sx - radius - 0.5)); px <= Math.min(CARD - 2, sx + radius - 0.5); px++) {
        const dx = px + 0.5 - sx;
        const dy = py + 0.5 - sy;
        const h = Math.sqrt(Math.max(0, radius * radius - dx * dx - dy * dy));
        const i = py * CARD + px;
        if (h === 0 || near + h <= depth[i]!) continue;
        depth[i] = near + h;
        mat[i] = m;
        const lit = (dx * LIGHT[0] + dy * LIGHT[1] + h * LIGHT[2]) / radius;
        tone[i] = lit > 0.72 ? 2 : lit > 0.18 ? 1 : 0;
      }
    }
  }
  const base = colorsOf(kit);
  const lut: number[][][] = [];
  for (let m = 1; m < MATERIALS; m++) {
    const c = rgb(base[m]!);
    lut[m] = [blend(c, INK, 0.38), c, blend(c, [255, 255, 255], 0.28), blend(c, INK, 0.8)];
  }
  const [canvas, g] = makeCanvas(CARD, CARD);
  const img = g.createImageData(CARD, CARD);
  for (let y = 1; y < CARD - 1; y++) {
    for (let x = 1; x < CARD - 1; x++) {
      const i = y * CARD + x;
      const cover = [i - 1, i + 1, i - CARD, i + CARD].find((j) => mat[j] && (!mat[i] || depth[j]! > depth[i]! + 4.2));
      const color = cover !== undefined ? lut[mat[mat[i] ? i : cover]!]![3]! : mat[i] ? lut[mat[i]!]![tone[i]!]! : null;
      if (color) img.data.set([...color, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}
