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

type V = [number, number, number];

/** Either follows the play from high behind the net, or moves in for a close-up. */
export class Camera {
  readonly at: V = [0, 0, 0];
  readonly right: V = [1, 0, 0];
  readonly up: V = [0, 0, 1];
  readonly ahead: V = [0, -1, 0];
  /** True for the playing view, false for a close-up. */
  playing = true;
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

  /** Follows the play. The offset is for shaking. */
  track(x: number, y: number, speed: number, dt: number, dx = 0, dy = 0): void {
    const shape = this.width / this.height;
    const tall = tallFor(shape);
    // How far up and down the ice the picture reaches from where it points.
    const high = (tall / LONG_LENS) * Math.sin(TILT);
    const reach = (angle: number) => high / Math.tan(angle);
    const up = reach(TILT - Math.atan(LONG_LENS)) - reach(TILT);
    const down = reach(TILT) - reach(TILT + Math.atan(LONG_LENS));
    // Slide across only as far as it takes to see the boards. Less fits across
    // the bottom of the picture, so allow for that.
    const slide = Math.max(0, CENTER_X + 30 - tall * shape * 0.86);
    const tx = CENTER_X + ((x - CENTER_X) / CENTER_X) * slide;
    // Stop with a little of the crowd showing past either end.
    const ty = clamp(y, Math.min(CENTER_Y, up - 118), Math.max(CENTER_Y, RINK.height + 56 - down));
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

  /** A close-up of the play itself, from further back when everybody is bigger. */
  near(s: Shot, dx = 0, dz = 0): void {
    this.closeup({ ...s, z: s.z * bulk, tall: s.tall * bulk }, dx, dz);
  }

  closeup(s: Shot, dx = 0, dz = 0): void {
    this.playing = false;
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
