import { bulk, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';

/** What a close-up looks at. Angles are radians. */
interface Shot {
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
/**
 * The playing view is like a television camera high up behind the net: a long
 * lens from far away, so the rink narrows only gently towards the other end.
 */
const LONG_LENS = 0.155;
/** The same for close-ups: half the height of the picture, one step away. */
export const LENS = 0.36;
/** How far up the rink a close-up can be seen from. The far boards are at 0. */
const BEHIND = -190;
/** In the backyard the house is in the way sooner. */
const PORCH = -100;

type V = [number, number, number];

/** Either follows the play from high behind the net, or moves in for a close-up. */
export class Camera {
  readonly at: V = [0, 0, 0];
  readonly right: V = [1, 0, 0];
  readonly up: V = [0, 0, 1];
  readonly ahead: V = [0, -1, 0];
  /** True for the playing view, false for a close-up. */
  playing = true;
  /** Whether there is a house behind the far end. */
  house = false;
  /** How far to jump in on the play, as a share of the picture. */
  zoom = 0;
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

  fit(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.ready = false;
  }

  /** Jump straight to the next view instead of gliding there. */
  cut(): void {
    this.ready = false;
  }

  /**
   * How far up the ice from where the playing view points something `z` tall
   * shows up at `v`, from -1 at the bottom of the picture to 1 at the top.
   */
  reach(v: number, z = 0, zoom = 0): number {
    const d = (tallFor(this.width / this.height) / LONG_LENS) * (1 - zoom);
    const slope = v * LONG_LENS;
    return (slope * (d - z * Math.sin(TILT)) - z * Math.cos(TILT)) / (Math.sin(TILT) - slope * Math.cos(TILT));
  }

  /**
   * Where the playing view can point with one thing below `top` and another,
   * further down the ice, above `low`. From low to high, unless they don't fit.
   */
  between(far: number, tall: number, top: number, near: number, low: number, zoom = 0): [number, number] {
    return [near + this.reach(low, 0, zoom), far + this.reach(top, tall, zoom)];
  }

  /** How far to zoom, out if it has to be, for both of them to fit. */
  fitting(far: number, tall: number, top: number, near: number, low: number): number {
    const gap = (zoom: number) => {
      const [from, to] = this.between(far, tall, top, near, low, zoom);
      return to - from;
    };
    // What fits grows evenly with the distance.
    return gap(0) / (gap(0) - gap(1));
  }

  /** Follows the play, stopping near the ends unless it is told where to point. The offset is for shaking. */
  track(x: number, y: number, speed: number, dt: number, dx = 0, dy = 0, free = false): void {
    const shape = this.width / this.height;
    const tall = tallFor(shape);
    // Slide across only as far as it takes to see the boards. Less fits across
    // the bottom of the picture, so allow for that.
    const slide = Math.max(0, CENTER_X + 30 - tall * shape * 0.86);
    const tx = CENTER_X + ((x - CENTER_X) / CENTER_X) * slide;
    const ty = free ? y : this.within(y);
    const ease = this.ready ? 1 - Math.exp(-speed * dt) : 1;
    this.ready = true;
    this.x += (tx - this.x) * ease;
    this.y += (ty - this.y) * ease;
    this.playing = true;
    this.spreadY = LONG_LENS;
    this.spreadX = LONG_LENS * shape;
    this.aim(TILT, 0, this.x + dx, this.y + dy, 0, (tall / LONG_LENS) * (1 - this.zoom));
    this.project(CENTER_X, CENTER_Y, 0, this.middle);
    this.grid[0] = -Math.round(((this.middle[0] + 1) / 2) * this.width) & 3;
    this.grid[1] = Math.round(((this.middle[1] + 1) / 2) * this.height) & 3;
  }
  private readonly middle: [number, number] = [0, 0];

  /** What to follow across the ice for both of these to be seen, or as much as fits with the first of them still in the picture. */
  across(keep: number, also: number, zoom: number): number {
    const shape = this.width / this.height;
    const tall = tallFor(shape);
    const slide = CENTER_X + 30 - tall * shape * 0.86;
    if (slide <= 0) return keep;
    const half = tall * shape * 0.82 * (1 - zoom) - 24;
    const mid = clamp((keep + also) / 2, keep - half, keep + half);
    return clamp(CENTER_X + ((mid - CENTER_X) / slide) * CENTER_X, 0, CENTER_X * 2);
  }

  /** Stops with a little of the crowd showing past either end. */
  within(y: number, zoom = 0): number {
    return clamp(y, Math.min(CENTER_Y, this.reach(1, 0, zoom) - 118), Math.max(CENTER_Y, RINK.height + 56 + this.reach(-1, 0, zoom)));
  }

  /** A close-up of the play itself, from further back when everybody is bigger. */
  near(s: Shot, dx = 0, dz = 0): void {
    const tall = s.tall * bulk;
    // Past the far end there are banners and an upper deck to back into, so it stops short of those, and sees wider to make up for it.
    const back = Math.cos(s.pitch) * -Math.cos(s.yaw) * tall;
    this.closeup({ ...s, z: s.z * bulk, tall }, dx, dz, Math.max(LENS, back / (s.y - (this.house ? PORCH : BEHIND))));
  }

  closeup(s: Shot, dx = 0, dz = 0, lens = LENS): void {
    this.playing = false;
    this.ready = false;
    this.spreadY = lens;
    this.spreadX = (lens * this.width) / this.height;
    this.grid[0] = this.grid[1] = 0;
    this.aim(s.pitch, s.yaw, s.x + dx, s.y, s.z + dz, s.tall / lens);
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
    const d = Math.max(1, dot(this.ahead));
    out[0] = dot(this.right) / (d * this.spreadX);
    out[1] = dot(this.up) / (d * this.spreadY);
  }
}

/**
 * Half the height of the playing view, in rink units. The full width of the rink
 * fits, boards and all, except on upright phones, where players would be tiny.
 */
const tallFor = (shape: number): number => {
  const whole = Math.max(168, 290 / shape);
  return PHONE + (whole - PHONE) * clamp((shape - 0.62) / 0.18, 0, 1);
};
const PHONE = 232;

/**
 * How many screen pixels make one dot, and how many dots fill a view that size.
 * `usual` is the height to choose the dots for, if part of the view is covered.
 */
export function dotsFor(width: number, height: number, usual = height): { size: number; width: number; height: number } {
  const size = Math.max(1, Math.round(usual / (tallFor(width / usual) * 1.85)));
  const even = (v: number) => 2 * Math.ceil(v / size / 2);
  return { size, width: even(width), height: even(height) };
}

const set = (v: V, a: number, b: number, c: number): void => {
  v[0] = a;
  v[1] = b;
  v[2] = c;
};
