import { RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';

/** What the camera should be looking at. Angles are radians. */
export interface Shot {
  x: number;
  y: number;
  z: number;
  /** Distance to the subject, as a share of the normal playing distance. */
  far: number;
  /** How steeply it looks down, and how far it has swung round. */
  pitch: number;
  yaw: number;
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** The usual playing view: low enough to feel close, high enough to read the play. */
const PITCH = rad(28);

/** Camera direction, in rink coordinates with z up. */
export class Camera {
  /** Position, then the three directions it is lined up with. */
  readonly at = [0, 0, 0] as [number, number, number];
  readonly right = [1, 0, 0] as [number, number, number];
  readonly up = [0, 0, 1] as [number, number, number];
  readonly ahead = [0, -1, 0] as [number, number, number];
  /** How much of the world fits across half the picture at distance 1. */
  spreadX = 1;
  spreadY = 1;

  private readonly now: Shot = { x: CENTER_X, y: CENTER_Y, z: 0, far: 1, pitch: PITCH, yaw: 0 };
  private ready = false;
  private base = 400;
  private upright = false;

  /** Call when the window changes shape. */
  fit(width: number, height: number): void {
    const shape = width / height;
    this.upright = shape < 1;
    this.spreadY = this.upright ? 0.5 : 0.36;
    this.spreadX = this.spreadY * shape;
    // Tall screens are fitted to the width of the ice, wide ones to its length.
    this.base = this.upright ? Math.min(600, 142 / this.spreadX) : 395;
    this.ready = false;
  }

  /** Jump straight to the next shot instead of gliding there. */
  cut(): void {
    this.ready = false;
  }

  /** The view during play. `ahead` leads the puck a little. */
  playing(x: number, y: number, wide: boolean): Shot {
    // Closer and lower the nearer the play gets to the far net.
    const deep = wide ? 0 : clamp((CENTER_Y - y) / 260, 0, 1);
    const side = (x - CENTER_X) / CENTER_X;
    const stop = clamp(y, this.upright ? 150 : 120, RINK.height - (this.upright ? this.base * 0.52 : 165));
    // Low in the picture less of the ice fits across it, so slide over further.
    const low = Math.max(0, y - stop) * (this.upright ? 0.32 : 0);
    return {
      x: CENTER_X + side * ((this.upright ? 72 : 80) + low),
      y: stop,
      z: 8,
      far: (wide ? 1.12 : 1) - deep * 0.14,
      pitch: PITCH + (wide ? rad(4) : 0) - deep * rad(4),
      yaw: side * rad(7),
    };
  }

  follow(want: Shot, speed: number, dt: number): void {
    const ease = this.ready ? 1 - Math.exp(-speed * dt) : 1;
    this.ready = true;
    const s = this.now;
    for (const key of ['x', 'y', 'z', 'far', 'pitch', 'yaw'] as const) s[key] += (want[key] - s[key]) * ease;
    this.aim(0, 0);
  }

  /** Works out the directions. The offset is for shaking. */
  aim(dx: number, dz: number): void {
    const { x, y, z, far, pitch, yaw } = this.now;
    const [cp, sp, cy, sy] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
    set(this.right, cy, sy, 0);
    set(this.ahead, sy * cp, -cy * cp, -sp);
    set(this.up, sy * sp, -cy * sp, cp);
    const d = this.base * far;
    set(this.at, x - this.ahead[0] * d + dx, y - this.ahead[1] * d, z - this.ahead[2] * d + dz);
  }

  /** Where a point shows up: -1 to 1 across and up the picture, plus its distance. */
  project(x: number, y: number, z: number, out: [number, number, number]): void {
    const dx = x - this.at[0];
    const dy = y - this.at[1];
    const dz = z - this.at[2];
    const dot = (v: readonly number[]) => dx * v[0]! + dy * v[1]! + dz * v[2]!;
    const d = Math.max(1, dot(this.ahead));
    set(out, dot(this.right) / (d * this.spreadX), dot(this.up) / (d * this.spreadY), d);
  }
}

const set = (v: [number, number, number], a: number, b: number, c: number): void => {
  v[0] = a;
  v[1] = b;
  v[2] = c;
};
