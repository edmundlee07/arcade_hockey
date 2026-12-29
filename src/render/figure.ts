import { STICK } from '../data/tuning';
import type { Kit } from '../data/teams';
import { makeCanvas } from './text';

/**
 * Draws hockey players as small sprites in the style of 16-bit consoles.
 *
 * Each pose is a rough 3D figure built from balls, seen from a high camera and
 * shaded in three flat tones. That is done once, storing which material each
 * pixel is. A team's sprites are then just that picture with colours filled in.
 */
export const DIRECTIONS = 16;
export const CELL = 60;
/** Where the feet are inside a cell. */
export const FOOT_X = 30;
export const FOOT_Y = 43;

export const SKATER_POSES = 15;
export const Pose = { Stride: 0, Glide: 6, Windup: 7, Shoot: 8, Follow: 9, Burst: 10, Cheer: 11, Tumble: 12, Flat: 13, Kneel: 14 } as const;
export const GOALIE_POSES = 6;
/** Close-up fighters: three times the size, bare-headed and bare-handed. */
export const BIG = 168;
export const Brawl = { Guard: 0, Left: 1, Right: 2, Hurt: 3, Beaten: 4, Win: 5 } as const;
const BRAWL_POSES = 6;
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5 } as const;

enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape, Hair }
const MATERIALS = 13;
/** Tones: shadow, plain, lit, outline. */
const TONES = 4;

type P3 = readonly [f: number, r: number, up: number];

const SIN = 0.6;
const COS = 0.8;
const LIGHT = [-0.42, -0.62, 0.66] as const;

class Sculptor {
  readonly tone: Uint8Array;
  private readonly depth: Float32Array;
  private cos = 1;
  private sin = 0;

  constructor(
    private readonly cell = CELL, private readonly footX = FOOT_X, private readonly footY = FOOT_Y,
    private readonly scale = 1,
  ) {
    this.tone = new Uint8Array(cell * cell);
    this.depth = new Float32Array(cell * cell);
  }

  begin(angle: number): void {
    this.tone.fill(0);
    this.depth.fill(-1e9);
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
  }

  ball(at: P3, size: number, m: M): void {
    const k = this.scale;
    const [f, r, up] = [at[0] * k, at[1] * k, at[2] * k];
    const radius = size * k;
    const cell = this.cell;
    const x = f * this.cos - r * this.sin;
    const y = f * this.sin + r * this.cos;
    const sx = this.footX + x;
    const sy = this.footY + y * SIN - up * COS;
    const near = y * COS + up * SIN;
    const x0 = Math.max(1, Math.ceil(sx - radius - 0.5));
    const x1 = Math.min(cell - 2, Math.floor(sx + radius - 0.5));
    const y0 = Math.max(1, Math.ceil(sy - radius - 0.5));
    const y1 = Math.min(cell - 2, Math.floor(sy + radius - 0.5));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px + 0.5 - sx;
        const dy = py + 0.5 - sy;
        const h2 = radius * radius - dx * dx - dy * dy;
        if (h2 < 0) continue;
        const h = Math.sqrt(h2);
        const i = py * cell + px;
        if (near + h <= this.depth[i]!) continue;
        this.depth[i] = near + h;
        const lit = (dx * LIGHT[0] + dy * LIGHT[1] + h * LIGHT[2]) / radius;
        this.tone[i] = m * TONES + (lit > 0.72 ? 2 : lit > 0.18 ? 1 : 0);
      }
    }
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, band?: readonly [number, number, M]): void {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.8 * Math.min(1.6, this.scale)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const stripe = band && t >= band[0] && t <= band[1];
      this.ball(mix(a, b, t), ra + (rb - ra) * t + (stripe ? 0.15 : 0), stripe ? band[2] : m);
    }
  }

  /** Darkens where one part passes behind another, then adds the outline. */
  finish(): void {
    const { tone, depth, cell } = this;
    const gap = 4.2 * this.scale;
    const edge: number[] = [];
    for (let y = 1; y < cell - 1; y++) {
      for (let x = 1; x < cell - 1; x++) {
        const i = y * cell + x;
        const around = [i - 1, i + 1, i - cell, i + cell];
        if (tone[i]) {
          if (around.some((j) => tone[j] && depth[j]! > depth[i]! + gap)) edge.push(i, (tone[i]! & ~3) | 3);
        } else {
          const j = around.find((k) => tone[k]);
          if (j !== undefined) edge.push(i, (tone[j]! & ~3) | 3);
        }
      }
    }
    for (let k = 0; k < edge.length; k += 2) tone[edge[k]!] = edge[k + 1]!;
  }
}

const mix = (a: P3, b: P3, t: number): P3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: P3, f: number, r: number, up: number): P3 => [a[0] + f, a[1] + r, a[2] + up];

function arm(s: Sculptor, shoulder: P3, hand: P3): void {
  const mid = mix(shoulder, hand, 0.5);
  const elbow = add(mid, -1.5, Math.sign(shoulder[1]) * 2.2, -1.5);
  s.limb(shoulder, elbow, 3, 2.6, M.Jersey);
  s.limb(elbow, hand, 2.5, 2.2, M.Jersey, [0.25, 0.6, M.Trim]);
  s.ball(hand, 2.7, M.Glove);
}

function stick(s: Sculptor, top: P3, low: P3, blade: P3, sweep: number): void {
  s.limb(top, low, 0.8, 0.8, M.Wood);
  s.limb(low, blade, 0.8, 0.8, M.Wood);
  s.limb(blade, add(blade, 1.5, sweep, 0.3), 1, 1, M.Tape);
}

function drawSkater(s: Sculptor, pose: number, angle: number): void {
  if (pose >= Pose.Tumble) return drawFallen(s, pose, true);
  const striding = pose < 6;
  const phase = striding ? (pose / 6) * Math.PI * 2 : 0;
  const push = striding ? Math.sin(phase) : pose === Pose.Burst ? 1.15 : 0;
  const low = pose === Pose.Burst ? 2.5 : pose === Pose.Cheer ? -3 : 0;
  const lean = pose === Pose.Burst ? 4 : pose === Pose.Cheer ? -4 : pose === Pose.Windup ? -1 : 0;
  const sway = push * 1.1;

  const hip: P3 = [-2.5, sway * 0.5, 16 - low];
  const chest: P3 = [2 + lean, sway, 24 - low * 1.3];
  const head: P3 = [5 + lean * 1.15, sway, 31.6 - low * 1.6];

  for (const side of [-1, 1]) {
    // One leg drives back and out while the other glides under the body.
    const drive = Math.max(0, push * side);
    const planted = pose === Pose.Shoot || pose === Pose.Follow || pose === Pose.Windup;
    const foot: P3 = planted
      ? [side > 0 ? -7 : 6, side * 5.5, 2.2]
      : [2 - drive * 11, side * (4 + drive * 5), 2.2 + drive * 1.6];
    const socket = add(hip, 0, side * 3.4, -1);
    const knee: P3 = [
      (socket[0] + foot[0]) / 2 + 4.2 - drive * 2, (socket[1] + foot[1]) / 2 + side * 0.8, 9.6 - low * 0.5,
    ];
    s.limb(socket, mix(socket, knee, 0.75), 3.9, 3.5, M.Pants);
    s.limb(knee, add(foot, -0.5, 0, 1.6), 2.9, 2.3, M.Jersey, [0.35, 0.7, M.Trim]);
    s.limb(add(foot, -2.4, 0, 0), add(foot, 2.8, 0, -0.4), 2.2, 1.9, M.Skate);
    s.limb(add(foot, -3.2, 0, -2), add(foot, 3.8, 0, -2), 0.7, 0.7, M.Steel);
  }

  // Breezers, then a jersey that widens to the shoulder pads.
  for (let r = -3; r <= 3; r += 1.5) s.ball(add(hip, 0, r, 0), 4.1, M.Pants);
  for (let t = 0; t <= 1.001; t += 0.1) {
    const c = mix(add(hip, 0.4, 0, 3.2), chest, t);
    const half = 2.8 + t * 2.4;
    const m = t > 0.05 && t < 0.25 ? M.Trim : M.Jersey;
    for (let r = -half; r <= half; r += 1.2) s.ball(add(c, 0, r, 0), 4 + t * 0.3, m);
  }
  const left = add(chest, 0, -6.8, 1.2);
  const right = add(chest, 0, 6.8, 1.2);
  s.ball(left, 3.5, M.Jersey);
  s.ball(right, 3.5, M.Jersey);

  // The blade rests exactly where the game puts the puck.
  const reach = STICK.reach - 1;
  let top: P3 = [6 + lean, -4.5 + sway, 19 - low];
  let grip: P3 = [9.5 + lean, 0.5 + sway, 12.5 - low];
  let blade: P3 = flat(reach, 0.5, 0.8, angle);
  let sweep = -3.6;
  if (pose === Pose.Windup) {
    top = [6, 1.5, 21];
    grip = [0.5, 9.5, 19];
    blade = [-11, 14, 27];
    sweep = -1;
  } else if (pose === Pose.Shoot) {
    top = [7.5, -4, 19];
    grip = [10, 1, 13];
    blade = flat(14, 1.5, 1, angle);
  } else if (pose === Pose.Follow) {
    top = [8, -4, 20];
    grip = [12.5, -5.5, 20];
    blade = [19, -11, 21];
    sweep = -3;
  } else if (pose === Pose.Cheer) {
    top = [2, 10.5, 40];
    grip = [2, 8.5, 34];
    blade = [2, 13, 54];
    sweep = 3;
  }
  if (pose === Pose.Cheer) {
    arm(s, right, top);
    arm(s, left, [2, -11, 40]);
    stick(s, grip, top, [2, 12, 47], sweep);
  } else {
    stick(s, top, grip, blade, sweep);
    arm(s, left, top);
    arm(s, right, grip);
  }

  s.limb(chest, head, 2.6, 2.6, M.Skin);
  s.ball(add(head, 1.6, 0, -1.8), 3.3, M.Skin);
  s.ball(add(head, 0, 0, 0.6), 4, M.Helmet);
  s.ball(add(head, -1.5, 0, -0.2), 3.8, M.Helmet);
}

/** Knocked backwards, flat out, then up on one knee. */
function drawFallen(s: Sculptor, pose: number, dressed: boolean): void {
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

function torso(s: Sculptor, hip: P3, chest: P3): void {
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

function noggin(s: Sculptor, head: P3, helmet: boolean): void {
  s.ball(add(head, 1.6, 0, -1.4), 3.3, M.Skin);
  s.ball(add(head, 0, 0, 0.6), 4, helmet ? M.Helmet : M.Hair);
  s.ball(add(head, -1.5, 0, -0.2), 3.8, helmet ? M.Helmet : M.Hair);
}

/** Gloves off, sleeves up. */
function drawFighter(s: Sculptor, pose: number): void {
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

/** A point on the ice that lands on the same pixel the game would draw it. */
function flat(f: number, r: number, up: number, angle: number): P3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = f * cos - r * sin;
  const y = (f * sin + r * cos) / SIN;
  return [x * cos + y * sin, y * cos - x * sin, up];
}

function drawGoalie(s: Sculptor, pose: number): void {
  const down = pose === Save.Butterfly ? 6 : pose === Save.Left || pose === Save.Right ? 4 : pose === Save.Hold ? 5 : 0;
  const reach = pose === Save.Left ? -1 : pose === Save.Right ? 1 : 0;
  const step = pose === Save.Shuffle ? 1.5 : 0;
  const shift = reach * 3;
  const hip: P3 = [-3, shift * 0.5, 15 - down];
  const chest: P3 = [1, shift, 23.5 - down];
  const head: P3 = [3.5, shift * 1.1, 31.6 - down];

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
  s.ball(head, 4.4, M.Helmet);
  s.ball(add(head, 1.8, 0, -1.4), 3.8, M.Pad);
  // Bars of the mask.
  s.limb(add(head, 5.2, -1.8, -1.2), add(head, 5.2, 1.8, -1.2), 1.1, 1.1, M.Tape);
}

export interface Sheet { tones: Uint8Array; width: number; height: number }

/** One row of close-ups: every pose facing right, then facing left. */
export function sculptFighters(): Sheet {
  const width = BIG * BRAWL_POSES;
  const tones = new Uint8Array(width * 2 * BIG);
  const s = new Sculptor(BIG, BIG / 2, BIG - 26, 3);
  for (const row of [0, 1]) {
    for (let pose = 0; pose < BRAWL_POSES; pose++) {
      s.begin(row === 0 ? 0.35 : Math.PI - 0.35);
      drawFighter(s, pose);
      s.finish();
      for (let y = 0; y < BIG; y++) {
        tones.set(s.tone.subarray(y * BIG, (y + 1) * BIG), (row * BIG + y) * width + pose * BIG);
      }
    }
  }
  return { tones, width, height: BIG * 2 };
}

function sculpt(poses: number, draw: (s: Sculptor, pose: number, angle: number) => void): Sheet {
  const width = DIRECTIONS * CELL;
  const tones = new Uint8Array(width * poses * CELL);
  const s = new Sculptor();
  for (let pose = 0; pose < poses; pose++) {
    for (let d = 0; d < DIRECTIONS; d++) {
      const angle = (d / DIRECTIONS) * Math.PI * 2;
      s.begin(angle);
      draw(s, pose, angle);
      s.finish();
      for (let y = 0; y < CELL; y++) {
        tones.set(s.tone.subarray(y * CELL, (y + 1) * CELL), (pose * CELL + y) * width + d * CELL);
      }
    }
  }
  return { tones, width, height: poses * CELL };
}

export const sculptSkaters = (): Sheet => sculpt(SKATER_POSES, drawSkater);
export const sculptGoalies = (): Sheet => sculpt(GOALIE_POSES, drawGoalie);

const INK = [14, 20, 38];
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a: number[], b: number[], t: number): number[] => a.map((v, i) => Math.round(v + (b[i]! - v) * t));

/** Fills a sheet with one team's colours. */
export function colorSheet(sheet: Sheet, kit: Kit): HTMLCanvasElement {
  const base: Record<number, string> = {
    [M.Jersey]: kit.jersey, [M.Trim]: kit.trim, [M.Pants]: kit.pants, [M.Helmet]: kit.helmet,
    [M.Skin]: '#eab083', [M.Glove]: kit.gloves, [M.Wood]: '#b87a3d', [M.Skate]: '#20242e',
    [M.Steel]: '#b9c6d2', [M.Pad]: '#efe7d2', [M.Tape]: '#20242e', [M.Hair]: '#6b3f22',
  };
  const lut = new Uint32Array(MATERIALS * TONES);
  for (let m = 1; m < MATERIALS; m++) {
    const c = rgb(base[m]!);
    const tones = [blend(c, INK, 0.38), c, blend(c, [255, 255, 255], 0.28), blend(c, INK, 0.8)];
    tones.forEach((t, i) => (lut[m * TONES + i] = (255 << 24) | (t[2]! << 16) | (t[1]! << 8) | t[0]!));
  }
  const [canvas, g] = makeCanvas(sheet.width, sheet.height);
  const img = g.createImageData(sheet.width, sheet.height);
  const out = new Uint32Array(img.data.buffer);
  for (let i = 0; i < out.length; i++) out[i] = lut[sheet.tones[i]!]!;
  g.putImageData(img, 0, 0);
  return canvas;
}
