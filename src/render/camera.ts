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
  /** How much fits in the picture, as a share of the close-up lens. */
  lens: number;
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * The usual playing view, like a television camera high up behind the net: a
 * long lens from far away, so the rink hardly narrows towards the other end.
 */
const PITCH = rad(60);
const LENS = 0.155;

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

  private readonly now: Shot = { x: CENTER_X, y: CENTER_Y, z: 0, far: 1, pitch: PITCH, yaw: 0, lens: 1 };
  private ready = false;
  private base = 400;
  private shape = 1;
  private wideY = 0.36;

  /** Call when the window changes shape. */
  fit(width: number, height: number): void {
    this.shape = width / height;
    const upright = this.shape < 1;
    this.wideY = upright ? 0.5 : 0.36;
    // Tall screens are fitted to the width of the ice, wide ones to its length.
    this.base = upright ? Math.min(600, 142 / (this.wideY * this.shape)) : 395;
    this.ready = false;
  }

  /** Jump straight to the next shot instead of gliding there. */
  cut(): void {
    this.ready = false;
  }

  /**
   * The view during play, always straight up the ice. `zoom` is the share of the
   * usual area shown.
   */
  playing(x: number, y: number, zoom = 1): Shot {
    const upright = this.shape < 1;
    // Half the height of the picture, in rink units, where the camera points.
    const tall = Math.max(142, (upright ? 120 : 165) / this.shape) * zoom;
    const wide = tall * this.shape;
    // How far up and down the ice the picture reaches from there.
    const high = (tall / LENS) * Math.sin(PITCH);
    const reach = (angle: number) => high / Math.tan(angle);
    const up = reach(PITCH - Math.atan(LENS)) - reach(PITCH);
    const down = reach(PITCH) - reach(PITCH + Math.atan(LENS));
    return {
      // Less fits across the bottom of the picture, so allow for that.
      x: CENTER_X + ((x - CENTER_X) / CENTER_X) * Math.max(20, CENTER_X + 14 - wide * 0.82),
      // Stop with a little of the crowd showing past either end.
      y: clamp(y, Math.min(CENTER_Y, up - 70), Math.max(CENTER_Y, RINK.height + 34 - down)),
      z: 0,
      far: tall / (LENS * this.base),
      pitch: PITCH,
      yaw: 0,
      lens: LENS / this.wideY,
    };
  }

  follow(want: Shot, speed: number, dt: number): void {
    const ease = this.ready ? 1 - Math.exp(-speed * dt) : 1;
    this.ready = true;
    const s = this.now;
    for (const key of ['x', 'y', 'z', 'far', 'pitch', 'yaw', 'lens'] as const) s[key] += (want[key] - s[key]) * ease;
    this.aim(0, 0);
  }

  /** Works out the directions. The offset is for shaking. */
  aim(dx: number, dz: number): void {
    const { x, y, z, far, pitch, yaw, lens } = this.now;
    this.spreadY = this.wideY * lens;
    this.spreadX = this.spreadY * this.shape;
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
