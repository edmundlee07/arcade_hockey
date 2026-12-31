import type { Kit } from '../data/teams';
import { BODY, drawBench, drawChampion, drawCup, drawDog, drawFighter, drawFolk, drawGoalie, drawPuck, drawSkater, drawStaff, drawTable, drawThrown, Gait, Glory, M, MATERIALS, Mold, Pose, Save, SEAT } from './body';
import type { Frame, P3 } from './body';
import { cross, NOWHERE, unit } from './mold';
import type { Patch, Spot } from './mold';
import { HEAD, headOf, headPaint, HELMET, helmetMesh, helmetPaint, PAINT } from './head';
import type { Grid, Surface } from './head';
import { ATLAS, CELL, CLOTH, FACE, lookOf, paintOutfits, STAFF, worn } from './outfit';
import { withoutHidden } from './hidden';
import { rgb } from './palette';
import { makeCanvas } from './text';

export { BODY, M, MATERIALS, Pose, rgb, SEAT };
export { Brawl, CARRY, Gait, Glory, Save } from './body';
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
export interface Shape { first: number; count: number; chest: Frame; head: Frame; arms: readonly Patch[]; heads: readonly Spot[]; fine: Shape | null }

/** Every pose in one list, five numbers per ball, ready for the graphics card. */
export class Figures {
  data: Float32Array;
  /** Only there once `honour` has been called. */
  glory!: { cup: Shape; table: Shape; sticks: Shape[]; people: Shape[][] };
  readonly bench: Shape;
  readonly puck: Shape;
  readonly standing: Shape;
  readonly seated: Shape;
  /** People watching outside, and their dog. */
  readonly folk: Record<'stand' | 'sit' | 'cheer' | 'dog' | 'leap', Shape>;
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
    const once = this.press(s, all, 0);
    const add = (draw: () => void, trim = false): Shape => Object.assign(once(draw, false, 0.45, trim), { fine: once(draw, true, 0.27, trim) });
    for (const gait of Object.values(Gait)) {
      const n = gait === Gait.Both || gait === Gait.Free ? STRIDES : TURNS;
      this.gaits[gait] = Array.from({ length: n }, (_, i) => add(() => drawSkater(s, (i / n) * 6, gait), true));
    }
    for (let pose = Pose.Glide; pose <= Pose.Hug; pose++) this.skaters[pose] = add(() => drawSkater(s, pose), true);
    for (let pose = 0; pose <= Save.Slam; pose++) this.goalies.push(add(() => drawGoalie(s, pose), true));
    // Fights are only ever seen up close.
    for (let pose = 0; pose < 6; pose++) this.fighters.push(once(() => drawFighter(s, pose), true, 0.2, true));
    this.bench = add(() => drawBench(s));
    this.puck = once(() => drawPuck(s), false, 0.45);
    this.standing = add(() => drawStaff(s, false));
    this.seated = add(() => drawStaff(s, true));
    this.folk = {
      stand: add(() => drawFolk(s, 'stand')), sit: add(() => drawFolk(s, 'sit')), cheer: add(() => drawFolk(s, 'cheer')),
      dog: add(() => drawDog(s, false)), leap: add(() => drawDog(s, true)),
    };
    this.data = new Float32Array(all);
  }

  /** Makes shapes and puts their balls on the end of `all`, which starts `from` balls into the list. */
  private press(s: Mold, all: number[], from: number) {
    return (draw: () => void, fine: boolean, step: number, trim = false): Shape => {
      s.balls.length = 0;
      s.arms = [NOWHERE, NOWHERE];
      s.heads.length = 0;
      s.fine = fine;
      s.step = step;
      draw();
      const first = all.length / 5;
      for (const v of s.balls) all.push(v);
      const shape = { first: from + first, count: all.length / 5 - first, chest: s.chest, head: s.head, arms: s.arms, heads: [...s.heads], fine: null };
      if (trim) this.untidy.push(shape);
      return shape;
    };
  }

  /** Makes the cup and its winners, which only a Cup Final needs. True if there is something new for the graphics card. */
  honour(): boolean {
    if (this.glory) return false;
    const s = new Mold();
    const all: number[] = [];
    const once = this.press(s, all, this.data.length / 5);
    this.glory = {
      cup: once(() => drawCup(s), true, 0.12),
      table: once(() => drawTable(s), true, 0.3),
      sticks: [0, 1, 2, 3].map((i) => once(() => drawThrown(s, i), false, 0.45)),
      // Nobody skates while they hold it in front.
      people: Object.values(Glory).map((way) => Array.from({ length: way === Glory.Hold ? 1 : 1 + TURNS }, (_, i) =>
        once(() => drawChampion(s, way, i ? (i - 1) / TURNS : -1), true, 0.27, true))),
    };
    const more = new Float32Array(this.data.length + all.length);
    more.set(this.data);
    more.set(all, this.data.length);
    this.data = more;
    return true;
  }

  /** Someone from `Glory`. `stride` counts strides, or is below 0 to stand still. */
  champion(way: number, stride: number): Shape {
    const list = this.glory.people[way]!;
    return list[stride < 0 || list.length === 1 ? 0 : 1 + (Math.floor(stride * TURNS) % TURNS)]!;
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
const WHITE = [255, 255, 255];
/** Shadows on skin are warm. */
const BLUSH = [96, 32, 28];

type Colors = Record<number, string>;
const SHARED: Colors = {
  [M.Wood]: '#30343f', [M.Skate]: '#20222c', [M.Steel]: '#b9c6d2', [M.Pad]: '#f0f0ec', [M.Tape]: '#181820', [M.White]: '#f4f4f0',
  [M.Silver]: '#d4dce8', [M.Gold]: '#f0b428',
};

function colorsOf(kit: Kit, who: number): Colors {
  const { skin, hair } = lookOf(kit, who);
  return {
    ...SHARED,
    [M.Jersey]: kit.jersey, [M.Trim]: kit.trim, [M.Pants]: kit.pants, [M.Helmet]: kit.helmet, [M.Third]: kit.third,
    [M.Skin]: skin, [M.Glove]: kit.gloves, [M.Hair]: hair, [M.Sweater]: kit.jersey, [M.Sleeve]: kit.jersey, [M.Face]: skin,
  };
}

/** One colour per material, 0 to 1, for the graphics card. */
function packed(colors: Colors): Float32Array {
  const out = new Float32Array(MATERIALS * 3);
  for (const [m, hex] of Object.entries(colors)) out.set(rgb(hex).map((v) => v / 255), Number(m) * 3);
  return out;
}

/** Coats, scarves and hats for people outside. The last one is the dog. Their faces are the staff's. */
const FOLK: readonly (readonly [coat: string, scarf: string, hat: string, trousers: string])[] = [
  ['#a83c40', '#f0e8d0', '#30486c', '#383c4c'], ['#2c6878', '#f0a838', '#c84848', '#30343f'], ['#c88830', '#38586c', '#38586c', '#4c4038'], ['#4c5088', '#e05848', '#e8e4d8', '#30343f'],
  ['#d85898', '#f8e070', '#6858a8', '#404870'], ['#40704c', '#d84840', '#d84840', '#383c4c'], ['#e07830', '#4880c0', '#4880c0', '#38405c'], ['#707888', '#c83848', '#282c38', '#30343f'],
  ['#d09858', '#c83848', '#d09858', '#a06c38'], ['#e8dcc4', '#4078c0', '#e8dcc4', '#8c6440'],
];

/** For each side, one palette per player. */
export const palettesOf = (kits: readonly [Kit, Kit]): Float32Array[][] => [
  ...kits.map((kit) => [0, 1, 2, 3].map((who) => packed(colorsOf(kit, who)))),
  STAFF.map(({ suit, trousers, look }) => packed({
    ...SHARED, [M.Jersey]: suit, [M.Trim]: suit, [M.Third]: suit, [M.Pants]: trousers, [M.Sweater]: suit, [M.Helmet]: suit, [M.Glove]: suit,
    [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair,
  })),
  FOLK.map(([coat, scarf, hat, trousers], who) => {
    const { look } = STAFF[who % STAFF.length]!;
    return packed({ ...SHARED, [M.Jersey]: coat, [M.Trim]: scarf, [M.Pants]: trousers, [M.Helmet]: hat, [M.Glove]: scarf, [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair });
  }),
];

/** Size of a team card picture in dots, and where the feet are in it. */
export const cardSize = (fine: number): number => fine * 64;
export const cardFoot = (fine: number): number => fine * 50;
/** Seen from just above eye level, so that helmets don't hide faces. */
const SIN = 0.17;
const COS = 0.985;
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

/** The number on a sleeve is the one from the back, this wide and tall in rink units. */
export const DIGITS = { wide: 3.6, tall: 2.95 } as const;
/** Which part of the picture of the back that is: left, top, width and height. */
export const NUMBER = [14, 20, 36, 24] as const;

/** Where a point on an arm falls on the picture of the back, if it is on the number. `n` points out of the arm. */
function onSleeve(arms: readonly Patch[], q: P3, n: P3): readonly [number, number] | null {
  for (const [at, up, out] of arms) {
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] <= 0) continue;
    const d: P3 = [q[0] - at[0], q[1] - at[1], q[2] - at[2]];
    const across = unit(cross(out, up));
    const x = 0.5 + (d[0] * across[0] + d[1] * across[1] + d[2] * across[2]) / DIGITS.wide;
    const y = 0.5 - (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / DIGITS.tall;
    if (x > 0 && x < 1 && y > 0 && y < 1) return [Math.floor(NUMBER[0] + x * NUMBER[2]), Math.floor(NUMBER[1] + y * NUMBER[3])];
  }
  return null;
}

const wardrobes = new Map<string, ImageData>();

/** Each pose is only built once. */
interface Cast { balls: Float32Array; chest: Frame; head: Frame; arms: readonly Patch[]; heads: readonly Spot[] }
const molds = new Map<number, Cast>();

/** Any figure at all, with the hidden parts taken out. */
export function castOf(draw: (s: Mold) => void): Cast {
  const mold = new Mold();
  mold.fine = true;
  mold.step = 0.3;
  draw(mold);
  return { balls: new Float32Array(withoutHidden(mold.balls)), chest: mold.chest, head: mold.head, arms: mold.arms, heads: mold.heads };
}

function moldOf(pose: number): Cast {
  let made = molds.get(pose);
  if (!made) molds.set(pose, (made = castOf((s) => drawSkater(s, pose))));
  return made;
}

/** A skater on a team card, drawn without the graphics card. `fine` is how many dots there are to each rink unit. */
export const portrait = (kit: Kit, pose: number, angle: number, fine = 2): HTMLCanvasElement => picture(kit, moldOf(pose), angle, fine);

export function picture(kit: Kit, { balls, chest, head, arms, heads }: Cast, angle: number, fine: number): HTMLCanvasElement {
  const key = kit.name + kit.jersey;
  let wardrobe = wardrobes.get(key);
  if (!wardrobe) wardrobes.set(key, (wardrobe = paintOutfits([kit, kit]).getContext('2d')!.getImageData(0, 0, ATLAS, CELL * 3)));
  const { data: cloth } = wardrobe;
  const side = cardSize(fine);
  const foot = cardFoot(fine);
  const mat = new Uint8Array(side * side);
  const light = new Float32Array(side * side);
  const depth = new Float32Array(side * side).fill(-1e9);
  /** The painted colour, and whether there is one. */
  const ink = new Uint8ClampedArray(side * side * 4);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const S = fine;
  for (let b = 0; b < balls.length; b += 5) {
    const [f, r, up, radius, m] = [balls[b]!, balls[b + 1]!, balls[b + 2]!, balls[b + 3]!, balls[b + 4]!];
    const y = f * sin + r * cos;
    const sx = side / 2 + (f * cos - r * sin) * S;
    const sy = foot + (y * SIN - up * COS) * S;
    const near = y * COS + up * SIN;
    const size = radius * S;
    for (let py = Math.max(1, Math.ceil(sy - size - 0.5)); py <= Math.min(side - 2, sy + size - 0.5); py++) {
      for (let px = Math.max(1, Math.ceil(sx - size - 0.5)); px <= Math.min(side - 2, sx + size - 0.5); px++) {
        const dx = (px + 0.5 - sx) / S;
        const dy = (py + 0.5 - sy) / S;
        const h = Math.sqrt(Math.max(0, radius * radius - dx * dx - dy * dy));
        const i = py * side + px;
        if (h === 0 || near + h <= depth[i]!) continue;
        let painted = m === M.Sweater || m === M.Face;
        if (painted || m === M.Sleeve) {
          // The same place on the figure itself, and so on its picture.
          const [wx, wy, wz] = [dx, dy * SIN + h * COS, h * SIN - dy * COS];
          const spot: P3 = [f + wx * cos + wy * sin, r - wx * sin + wy * cos, up + wz];
          const [right, high, ahead] = within(m === M.Sweater ? chest : head, spot);
          if (m === M.Sleeve) {
            const at = onSleeve(arms, spot, [wx * cos + wy * sin, -wx * sin + wy * cos, wz]);
            if (at) for (let c = 0; c < 3; c++) ink[i * 4 + c] = cloth[(at[1] * ATLAS + at[0] + CELL * 4) * 4 + c]!;
            painted = !!at;
          }
          if (painted && m !== M.Sleeve) {
            const face = m === M.Face;
            const behind = !face && ahead < 0;
            const wide = face ? FACE : CLOTH;
            const cell = face ? CELL / 2 : CELL;
            const u = Math.floor(clamp(0.5 + ((behind ? 1 : -1) * right) / wide) * cell) + (behind ? CELL * 4 : 0);
            const v = Math.floor(clamp(((face ? FACE_TOP : CLOTH_TOP) - high) / wide) * cell) + (face ? CELL * 2 : 0);
            const at = (v * ATLAS + u) * 4;
            // Faces are only a few dots across here, so each dot is an average.
            const [next, below] = face ? [u % 32 < 31 ? at + 4 : at, v % 32 < 31 ? at + ATLAS * 4 : at] : [at, at];
            for (let c = 0; c < 3; c++) ink[i * 4 + c] = (cloth[at + c]! * 2 + cloth[next + c]! + cloth[below + c]!) / 4;
          }
        }
        ink[i * 4 + 3] = painted ? 255 : 0;
        depth[i] = near + h;
        mat[i] = m;
        light[i] = (dx * LIGHT[0] + dy * LIGHT[1] + h * LIGHT[2]) / radius;
      }
    }
  }
  /** Fills in the triangles of a mesh, nearest in front. */
  const drape = ({ at, up: [uf, uu], size: k }: Frame, mesh: Surface, { corners, uv }: Grid, paint: Uint8ClampedArray, m: M): void => {
    const tall = paint.length / 4 / PAINT.wide;
    const n = mesh.length / 6;
    // Across and down the card, how near, how it faces the light, and its place on the picture.
    const seen = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const [a, r, b, na, nr, nb] = mesh.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number];
      const [f, y0, up] = [at[0] + (a * uu + b * uf) * k, at[1] + r * k, at[2] + (b * uu - a * uf) * k];
      const [nf, nu] = [na * uu + nb * uf, nb * uu - na * uf];
      const [y, ny] = [f * sin + y0 * cos, nf * sin + nr * cos];
      seen.set([side / 2 + (f * cos - y0 * sin) * S, foot + (y * SIN - up * COS) * S, y * COS + up * SIN,
        (nf * cos - nr * sin) * LIGHT[0] + (ny * SIN - nu * COS) * LIGHT[1] + (ny * COS + nu * SIN) * LIGHT[2], uv[i * 2]! * (PAINT.wide - 1), uv[i * 2 + 1]! * (tall - 1)], i * 6);
    }
    for (let t = 0; t < corners.length; t += 3) {
      const [a, b, c] = [corners[t]! * 6, corners[t + 1]! * 6, corners[t + 2]! * 6];
      const [ax, ay, bx, by, cx, cy] = [seen[a]!, seen[a + 1]!, seen[b]!, seen[b + 1]!, seen[c]!, seen[c + 1]!];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      for (let py = Math.max(1, Math.ceil(Math.min(ay, by, cy) - 0.5)); py <= Math.min(side - 2, Math.max(ay, by, cy) - 0.5); py++) {
        for (let px = Math.max(1, Math.ceil(Math.min(ax, bx, cx) - 0.5)); px <= Math.min(side - 2, Math.max(ax, bx, cx) - 0.5); px++) {
          const v = ((px + 0.5 - ax) * (cy - ay) - (py + 0.5 - ay) * (cx - ax)) / area;
          const w = ((bx - ax) * (py + 0.5 - ay) - (by - ay) * (px + 0.5 - ax)) / area;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const of = (q: number): number => seen[a + q]! * (1 - v - w) + seen[b + q]! * v + seen[c + q]! * w;
          const i = py * side + px;
          const near = of(2);
          if (near <= depth[i]!) continue;
          depth[i] = near;
          mat[i] = m;
          light[i] = of(3);
          const dot = (Math.round(of(5)) * PAINT.wide + Math.round(of(4))) * 4;
          for (let q = 0; q < 4; q++) ink[i * 4 + q] = paint[dot + q]!;
        }
      }
    }
  };
  for (const { at, wears } of heads) {
    drape(at, headOf(lookOf(kit, 0), 0, wears), HEAD, headPaint(lookOf(kit, 0), 0), M.Face);
    if (wears === 'helmet') drape(at, helmetMesh(), HELMET, helmetPaint(kit.helmet, markOn(kit), worn(kit, 0)), M.Helmet);
  }
  const base = colorsOf(kit, 0);
  const plain = Array.from({ length: MATERIALS }, (_, m) => rgb(base[m] ?? '#000000'));
  const [canvas, g] = makeCanvas(side, side);
  const img = g.createImageData(side, side);
  const covers = (j: number, i: number): boolean => mat[j] !== 0 && (!mat[i] || depth[j]! > depth[i]! + 4.2);
  for (let y = 1; y < side - 1; y++) {
    for (let x = 1; x < side - 1; x++) {
      const i = y * side + x;
      const cover = covers(i - 1, i) ? i - 1 : covers(i + 1, i) ? i + 1 : covers(i - side, i) ? i - side : covers(i + side, i) ? i + side : -1;
      if (cover < 0 && !mat[i]) continue;
      const own = plain[mat[mat[i] ? i : cover]!]!;
      const lit = light[i]!;
      const skin = mat[i] === M.Face || mat[i] === M.Skin;
      // Outlines, then three flat tones. Faces are kept light.
      const [toward, much] = cover >= 0 ? [INK, 0.8] : lit > 0.78 ? [WHITE, 0.2] : lit > (skin ? 0 : 0.18) ? [INK, 0] : [skin ? BLUSH : INK, 0.36];
      for (let c = 0; c < 3; c++) {
        const v = cover < 0 && ink[i * 4 + 3] ? ink[i * 4 + c]! : own[c]!;
        img.data[i * 4 + c] = v + (toward[c]! - v) * much;
      }
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

/** The colour of the number on a helmet: whichever shows up. */
export const markOn = (kit: Kit): string => [kit.trim, kit.third, '#f4f4f0', '#101014'].find((c) => apart(c, kit.helmet) > 200)!;
const apart = (a: string, b: string): number => rgb(a).reduce((n, v, i) => n + Math.abs(v - rgb(b)[i]!), 0);

const clamp = (v: number): number => Math.max(0, Math.min(0.999, v));
