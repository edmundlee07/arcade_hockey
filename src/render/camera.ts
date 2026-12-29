import { RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';

/** What a close-up looks at. Angles are radians. */
export interface Shot {
  x: number;
  y: number;
  z: number;
  /** Half the height of the picture, in rink units, at the subject. */
  tall: number;
  /** How steeply it looks down, and how far it has swung round. */
  pitch: number;
  yaw: number;
}

/** How steeply the playing view looks down. */
const TILT = Math.PI / 3;
/** Rows of pixels per unit up the ice, seen at that angle. */
export const RISE = Math.sin(TILT);
/** The flat view has no real distance, so this only keeps everything in front. */
export const FLAT_BACK = 1000;
const LENS = 0.36;

type V = [number, number, number];

/**
 * Two kinds of view. The playing view is flat, like a 16-bit game: one unit is
 * exactly one dot, nothing shrinks with distance, and it only moves by whole
 * dots, so patterns on the ice never shimmer. Close-ups are true perspective.
 */
export class Camera {
  readonly at: V = [0, 0, 0];
  readonly right: V = [1, 0, 0];
  readonly up: V = [0, 0, 1];
  readonly ahead: V = [0, -1, 0];
  flat = true;
  /** Size of the picture in dots. */
  width = 2;
  height = 2;
  spreadX = 1;
  spreadY = 1;
  /** Lines checkered patterns up with the ice. */
  readonly grid: [number, number] = [0, 0];

  private x = CENTER_X;
  private y = CENTER_Y;
  private ready = false;

  /** Sizes must be even, so the middle falls between two dots. */
  fit(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.ready = false;
  }

  /** Jump straight to the next view instead of gliding there. */
  cut(): void {
    this.ready = false;
  }

  /** Follows the play. The offset is for shaking. */
  track(x: number, y: number, speed: number, dt: number, dx = 0, dy = 0): void {
    const half = this.width / 2;
    const long = this.height / 2 / RISE;
    // Stop with a little of the boards and crowd showing on every side.
    const within = (v: number, reach: number, size: number, before: number, after: number) => {
      const [lo, hi] = [reach - before, size - reach + after];
      return lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi);
    };
    const tx = within(x, half, RINK.width, 44, 44);
    const ty = within(y, long, RINK.height, 66, 52);
    const ease = this.ready ? 1 - Math.exp(-speed * dt) : 1;
    this.ready = true;
    this.x += (tx - this.x) * ease;
    this.y += (ty - this.y) * ease;
    const cx = Math.round(this.x + dx);
    const row = Math.round((this.y + dy) * RISE);
    this.flat = true;
    this.spreadX = half;
    this.spreadY = this.height / 2;
    this.grid[0] = (cx - half) & 3;
    this.grid[1] = (row + this.height / 2) & 3;
    this.aim(TILT, 0, cx, row / RISE, 0, FLAT_BACK);
  }

  closeup(s: Shot, dx = 0, dz = 0): void {
    this.flat = false;
    this.ready = false;
    this.spreadY = LENS;
    this.spreadX = (LENS * this.width) / this.height;
    this.grid[0] = this.grid[1] = 0;
    this.aim(s.pitch, s.yaw, s.x + dx, s.y, s.z + dz, s.tall / LENS);
  }

  private aim(pitch: number, yaw: number, x: number, y: number, z: number, d: number): void {
    const [cp, sp, cy, sy] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
    set(this.right, cy, sy, 0);
    set(this.ahead, sy * cp, -cy * cp, -sp);
    set(this.up, sy * sp, -cy * sp, cp);
    set(this.at, x - this.ahead[0] * d, y - this.ahead[1] * d, z - this.ahead[2] * d);
  }

  /** Where a point shows up: -1 to 1 across and up the picture. */
  project(x: number, y: number, z: number, out: [number, number]): void {
    const [dx, dy, dz] = [x - this.at[0], y - this.at[1], z - this.at[2]];
    const dot = (v: V) => dx * v[0] + dy * v[1] + dz * v[2];
    const d = this.flat ? 1 : Math.max(1, dot(this.ahead));
    out[0] = dot(this.right) / (d * this.spreadX);
    out[1] = dot(this.up) / (d * this.spreadY);
  }
}

/** How many screen pixels make one dot, and how many dots fill a view that size. */
export function dotsFor(width: number, height: number): { size: number; width: number; height: number } {
  const size = Math.max(1, Math.round(Math.min(height / 285, width / 300)));
  const even = (v: number) => 2 * Math.ceil(v / size / 2);
  return { size, width: even(width), height: even(height) };
}

const set = (v: V, a: number, b: number, c: number): void => {
  v[0] = a;
  v[1] = b;
  v[2] = c;
};
