import { follows, held } from './limbs';
import type { Bones } from './limbs';
import type { Weave } from './weave';

/**
 * What every figure is made of: balls of plain or painted material, and the
 * sums for placing them.
 */

/** `Sweater` and `Face` are painted from a picture. The rest are plain colours. */
export enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape, Hair, Sweater, Face, Third, White, Silver, Gold }
export const MATERIALS = 19;

export type P3 = readonly [f: number, r: number, up: number];
export type Band = readonly [from: number, to: number, M];

/** Where the chest or head is, which way is up for it, how big it is, and how far it is turned to its left. */
export interface Frame { at: P3; up: readonly [f: number, up: number]; size: number; turn: number }
export const frame = (at: P3, up: P3 = [0, 0, 1], size = 1, turn = 0): Frame => {
  const n = Math.hypot(up[0], up[2]);
  return { at, up: [up[0] / n, up[2] / n], size, turn };
};

/** A head to go on top, and what is on it: see head.ts. */
export interface Spot { at: Frame; wears: 'helmet' | 'hair' | 'hat' | 'mask' }

/** A helmet or a mask in somebody's left hand: the middle of it, which way is up for it, its size, and how far it is turned from straight ahead. */
export interface Carried { at: P3; up: readonly [f: number, up: number]; size: number; turn: number; wears: 'helmet' | 'mask' }
/** From inside it to the figure that carries it. */
export const fromCarried = ({ at, up: [uf, uu], size, turn }: Carried, [f, r, u]: P3): P3 => {
  const [x, z, c, s] = [(f * uu + u * uf) * size, (u * uu - f * uf) * size, Math.cos(turn), Math.sin(turn)];
  return [at[0] + x * c - r * size * s, at[1] + x * s + r * size * c, at[2] + z];
};

/**
 * Collects the balls of one pose: forward, right, up, radius and material. With
 * something to `weave` on, everything becomes part of one mesh instead.
 */
export class Mold {
  readonly balls: number[] = [];
  /** Gap between the balls of a limb. Smaller is smoother, for close-ups. */
  step = 0.45;
  /** Where the mesh for close-ups goes, if this is one. */
  weave: Weave | null = null;
  chest: Frame = frame([0, 0, 25]);
  head: Frame = frame([0, 0, 34]);
  /** Heads seen up close are not made of balls. */
  readonly heads: Spot[] = [];
  /** Arms that can move by themselves, left and then right (see limbs.ts). */
  readonly arms: Bones[] = [];
  /** Which of them is being made, or -1. */
  private moving = -1;
  /** Whether it is something in the hand, which doesn't bend. */
  private stiff = false;
  carried: Carried | null = null;

  /** Everything that `make` adds belongs to an arm that moves. */
  arm(bones: Bones, make: () => void): void {
    this.arms.push(bones);
    this.move(this.arms.length - 1, false, make);
  }
  /** Everything that `make` adds is held in the hand of an arm that is there already. */
  hold(arm: number, make: () => void): void {
    this.move(arm, true, make);
  }
  private move(arm: number, stiff: boolean, make: () => void): void {
    [this.moving, this.stiff] = [arm, stiff];
    if (this.weave) [this.weave.arm, this.weave.stiff] = [arm, stiff];
    make();
    this.moving = -1;
    if (this.weave) this.weave.arm = -1;
  }

  ball(at: P3, size: number, m: M): void {
    if (this.weave) return this.weave.ball(at, size, m);
    // How it moves goes on top of its material.
    this.balls.push(at[0], at[1], at[2], size, m + (this.moving < 0 ? 0 : (this.stiff ? held(this.moving) : follows(this.moving, this.arms[this.moving]!, at)) * 32));
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, ...bands: readonly Band[]): void {
    if (this.weave) return this.weave.limb(a, b, ra, rb, m, bands);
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

export const mix = (a: P3, b: P3, t: number): P3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add = (a: P3, f: number, r: number, up: number): P3 => [a[0] + f, a[1] + r, a[2] + up];

export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const unit = (a: P3): P3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** From a point, so far along each of some directions. */
export const along = (at: P3, ...steps: readonly (readonly [P3, number])[]): P3 =>
  steps.reduce<P3>((p, [d, n]) => add(p, d[0] * n, d[1] * n, d[2] * n), at);

/** Where a knee or an elbow is, between two ends, bending towards `pole`. Bones only stretch if they must. */
export function joint(a: P3, b: P3, la: number, lb: number, pole: P3): P3 {
  const way = sub(b, a);
  const d = Math.hypot(...way);
  if (d >= la + lb) return mix(a, b, la / (la + lb));
  const x = (d * d + la * la - lb * lb) / (2 * d);
  const to = unit(way);
  const off = pole[0] * to[0] + pole[1] * to[1] + pole[2] * to[2];
  return along(a, [to, x], [unit(along(pole, [to, -off])), Math.sqrt(Math.max(0, la * la - x * x))]);
}
