import type { Kit } from '../data/teams';
import { BODY, drawBench, drawFighter, drawGoalie, drawPuck, drawSkater, drawStaff, Gait, M, MATERIALS, Mold, Pose, Save, SEAT } from './body';
import type { Frame, P3 } from './body';
import { ATLAS, CELL, CLOTH, FACE, lookOf, paintOutfits, STAFF } from './outfit';
import { withoutHidden } from './hidden';
import { rgb } from './palette';
import { makeCanvas } from './text';

export { BODY, M, MATERIALS, Pose, rgb, SEAT };
export { Brawl, CARRY, Gait, Save } from './body';
export type { Frame };

/**
 * Hockey players as 3D figures built from balls (see body.ts), in the
 * proportions of 16-bit console sprites. The rink draws them in real 3D (see
 * stage.ts), with flat tones and dark outlines, and wraps painted sweaters and
 * faces round them (see outfit.ts). The team cards use a small software version.
 *
 * Every pose is built twice: plainly for the high playing view, and with
 * fingers, laces, ears and noses for close-ups.
 */

/** Steps in one full stride. */
const STRIDES = 12;
/** And in a crossover, or going backwards. */
const TURNS = 8;
/** Which part of the ball list a pose is, and where its sweater and face go. */
export interface Shape { first: number; count: number; chest: Frame; head: Frame; fine: Shape | null }

/** Every pose in one list, five numbers per ball, ready for the graphics card. */
export class Figures {
  readonly data: Float32Array;
  readonly bench: Shape;
  readonly puck: Shape;
  readonly standing: Shape;
  readonly seated: Shape;
  /** The strides of each way of skating. */
  private readonly gaits: Shape[][] = [];
  private readonly skaters: Shape[] = [];
  private readonly goalies: Shape[] = [];
  private readonly fighters: Shape[] = [];
  /** Poses that still have parts nobody can see. */
  private readonly untidy: Shape[] = [];
  private readonly tidied: [Shape, number[]][] = [];

  constructor() {
    const s = new Mold();
    const all: number[] = [];
    const once = (draw: () => void, fine: boolean, step: number, trim = false): Shape => {
      s.balls.length = 0;
      s.fine = fine;
      s.step = step;
      draw();
      const first = all.length / 5;
      for (const v of s.balls) all.push(v);
      const shape = { first, count: all.length / 5 - first, chest: s.chest, head: s.head, fine: null };
      if (trim) this.untidy.push(shape);
      return shape;
    };
    const add = (draw: () => void, trim = false): Shape => Object.assign(once(draw, false, 0.45, trim), { fine: once(draw, true, 0.27, trim) });
    for (const gait of Object.values(Gait)) {
      const n = gait === Gait.Both || gait === Gait.Free ? STRIDES : TURNS;
      this.gaits[gait] = Array.from({ length: n }, (_, i) => add(() => drawSkater(s, (i / n) * 6, gait), true));
    }
    for (let pose = Pose.Glide; pose <= Pose.Hug; pose++) this.skaters[pose] = add(() => drawSkater(s, pose), true);
    for (let pose = 0; pose <= Save.Beaten; pose++) this.goalies.push(add(() => drawGoalie(s, pose), true));
    // Fights are only ever seen up close.
    for (let pose = 0; pose < 6; pose++) this.fighters.push(once(() => drawFighter(s, pose), true, 0.2, true));
    this.bench = add(() => drawBench(s));
    this.puck = once(() => drawPuck(s), false, 0.45);
    this.standing = add(() => drawStaff(s, false));
    this.seated = add(() => drawStaff(s, true));
    this.data = new Float32Array(all);
  }

  /** Whether every pose has been tidied. */
  get tidy(): boolean {
    return !this.untidy.length;
  }

  /**
   * Takes the hidden parts out of one more pose. It is spread over the first
   * seconds, because doing them all at once would hold up the start. True once
   * they are all done and `data` has to go to the graphics card again: sending
   * each on its own makes the card copy everything every time.
   */
  tidyOne(): boolean {
    const shape = this.untidy.shift();
    if (!shape) return false;
    const from = shape.first * 5;
    this.tidied.push([shape, withoutHidden(this.data.subarray(from, from + shape.count * 5))]);
    if (this.untidy.length) return false;
    for (const [s, kept] of this.tidied) {
      this.data.set(kept, s.first * 5);
      s.count = kept.length / 5;
    }
    this.tidied.length = 0;
    return true;
  }

  /** Below 6 is a point in the stride, and can be a fraction. */
  skater(pose: number, gait: number = Gait.Both): Shape {
    if (pose >= 6) return this.skaters[pose]!;
    const strides = this.gaits[gait]!;
    return strides[Math.floor((pose / 6) * strides.length) % strides.length]!;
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
  [M.Wood]: '#c89448', [M.Skate]: '#20222c', [M.Steel]: '#b9c6d2', [M.Pad]: '#f0f0ec', [M.Tape]: '#181820', [M.White]: '#f4f4f0',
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
  const [x, y, u] = [q[0] - f.at[0], q[1] - f.at[1], q[2] - f.at[2]];
  const [cos, sin] = [Math.cos(f.turn), Math.sin(f.turn)];
  const [a, r] = [x * cos - y * sin, x * sin + y * cos];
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
