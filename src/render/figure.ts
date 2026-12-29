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

export const SKATER_POSES = 12;
export const Pose = { Stride: 0, Glide: 6, Windup: 7, Shoot: 8, Follow: 9, Burst: 10, Cheer: 11 } as const;
export const GOALIE_POSES = 6;
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5 } as const;

enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape }
const MATERIALS = 12;
/** Tones: shadow, plain, lit, outline. */
const TONES = 4;

type P3 = readonly [f: number, r: number, up: number];

const SIN = 0.6;
const COS = 0.8;
const LIGHT = [-0.42, -0.62, 0.66] as const;

class Sculptor {
  readonly tone = new Uint8Array(CELL * CELL);
  private readonly depth = new Float32Array(CELL * CELL);
  private cos = 1;
  private sin = 0;

  begin(angle: number): void {
    this.tone.fill(0);
    this.depth.fill(-1e9);
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
  }

  ball([f, r, up]: P3, radius: number, m: M): void {
    const x = f * this.cos - r * this.sin;
    const y = f * this.sin + r * this.cos;
    const sx = FOOT_X + x;
    const sy = FOOT_Y + y * SIN - up * COS;
    const near = y * COS + up * SIN;
    const x0 = Math.max(1, Math.ceil(sx - radius - 0.5));
    const x1 = Math.min(CELL - 2, Math.floor(sx + radius - 0.5));
    const y0 = Math.max(1, Math.ceil(sy - radius - 0.5));
    const y1 = Math.min(CELL - 2, Math.floor(sy + radius - 0.5));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px + 0.5 - sx;
        const dy = py + 0.5 - sy;
        const h2 = radius * radius - dx * dx - dy * dy;
        if (h2 < 0) continue;
        const h = Math.sqrt(h2);
        const i = py * CELL + px;
        if (near + h <= this.depth[i]!) continue;
        this.depth[i] = near + h;
        const lit = (dx * LIGHT[0] + dy * LIGHT[1] + h * LIGHT[2]) / radius;
        this.tone[i] = m * TONES + (lit > 0.72 ? 2 : lit > 0.18 ? 1 : 0);
      }
    }
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, band?: readonly [number, number, M]): void {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.8));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const stripe = band && t >= band[0] && t <= band[1];
      this.ball(mix(a, b, t), ra + (rb - ra) * t + (stripe ? 0.15 : 0), stripe ? band[2] : m);
    }
  }

  /** Darkens where one part passes behind another, then adds the outline. */
  finish(): void {
    const { tone, depth } = this;
    const edge: number[] = [];
    for (let y = 1; y < CELL - 1; y++) {
      for (let x = 1; x < CELL - 1; x++) {
        const i = y * CELL + x;
        const around = [i - 1, i + 1, i - CELL, i + CELL];
        if (tone[i]) {
          if (around.some((j) => tone[j] && depth[j]! > depth[i]! + 4.2)) edge.push(i, (tone[i]! & ~3) | 3);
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
    [M.Steel]: '#b9c6d2', [M.Pad]: '#efe7d2', [M.Tape]: '#20242e',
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
