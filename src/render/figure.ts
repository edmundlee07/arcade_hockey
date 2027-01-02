import { plate } from '../data/teams';
import type { Kit } from '../data/teams';
import { BODY, drawBench, drawBottle, drawChampion, drawCup, drawDog, drawFighter, drawFolk, drawGoalie, drawGreeter, drawHalf, drawOctopus, drawPuck, drawSkater, drawStaff, drawTable, drawThrown, drawThrownGlove, Gait, Glory, M, MATERIALS, Mold, Pose, Save, SEAT } from './body';
import type { Frame } from './body';
import type { Bones } from './limbs';
import type { Carried } from './mold';
import { HEAD, headOf, headPaint, HELMET, helmetMesh, helmetPaint, PAINT } from './head';
import type { Grid, Surface } from './head';
import { drawReferee, DUTIES, Duty } from './official';
import { lookOf, REFEREE, STAFF, worn } from './outfit';
import { shirting } from './fabric';
import { atOnce } from './slowly';
import { gearing, goalieColours } from './goalie';
import { paintEverything } from './gear';
import { withoutHidden } from './hidden';
import { MASK, MASK_CELLS, maskMesh, maskPaint } from './mask';
import { rgb } from './palette';
import { makeCanvas } from './text';
import { GEAR, PER, SHIRT, Weave } from './weave';
import type { Body } from './weave';

export { BODY, M, MATERIALS, Pose, rgb, SEAT };
export { Brawl, CARRY, Gait, Glory, Save } from './body';
export type { Frame };

/**
 * Hockey players as 3D figures built from balls (see body.ts), in the
 * proportions of 16-bit console sprites. The rink draws them in real 3D (see
 * stage.ts), with flat tones and dark outlines, and wraps painted sweaters and
 * faces round them (see outfit.ts). The team cards use a small software version.
 *
 * Every pose is built twice: in balls for the high playing view, and as a mesh
 * with folds, fingers, laces and stitching for close-ups (see gear.ts). A mesh
 * is only made when somebody first has to look at it.
 */

/** Steps in one full stride. */
const STRIDES = 12;
/** And in a crossover, or going backwards. */
const TURNS = 8;
/** Which part of the ball list a pose is, where its sweater and face go, and how to make its mesh for close-ups. */
export interface Shape { first: number; count: number; chest: Frame; head: Frame; arms: readonly Bones[]; carried: Carried | null; body: (() => Generator<void, Body>) | null }

/** Every pose in one list, five numbers per ball, ready for the graphics card. */
export class Figures {
  data: Float32Array;
  /** Only there once `honour` has been called. */
  glory!: { cup: Shape; table: Shape; sticks: Shape[]; gloves: Shape[]; people: Shape[][]; /** In the handshake line: three ways to stand, and the goalie. Their arms move by themselves. */ greeters: Shape[] };
  /** At rest, and the two beats of banging on the boards. */
  readonly benches: readonly Shape[];
  /** Whoever is in the penalty box. */
  readonly sulking: Shape;
  /** A goalie's bottle, standing up and lying down. */
  readonly bottle: Shape;
  readonly spilt: Shape;
  /** The top and bottom of a broken stick: on the ice, and turning in the air. */
  readonly halves: readonly Shape[][];
  readonly puck: Shape;
  readonly octopus: Shape;
  readonly standing: Shape;
  readonly seated: Shape;
  /** People watching outside, and their dog. */
  readonly folk: Record<'stand' | 'sit' | 'cheer' | 'bang' | 'dog' | 'leap', Shape>;
  /** The referee: at work, skating, and going backwards. */
  readonly referee: { duties: Shape[]; ahead: Shape[]; back: Shape[] };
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
    const add = (draw: (s: Mold) => void, trim = false): Shape => once(draw, 0.45, trim, true);
    for (const gait of Object.values(Gait)) {
      const n = gait === Gait.Both || gait === Gait.Free ? STRIDES : TURNS;
      this.gaits[gait] = Array.from({ length: n }, (_, i) => add((s) => drawSkater(s, (i / n) * 6, gait), true));
    }
    for (let pose = Pose.Glide; pose <= Pose.Hug; pose++) this.skaters[pose] = add((s) => drawSkater(s, pose), true);
    for (let pose = 0; pose <= Save.Drink; pose++) this.goalies.push(add((s) => drawGoalie(s, pose), true));
    for (let pose = 0; pose < 6; pose++) this.fighters.push(add((s) => drawFighter(s, pose), true));
    this.sulking = add((s) => drawBench(s, 0, true));
    this.benches = [0, 1, 2].map((beat) => add((s) => drawBench(s, beat)));
    [this.bottle, this.spilt] = [false, true].map((flat) => once((s) => drawBottle(s, flat), 0.4)) as [Shape, Shape];
    this.halves = [false, true].map((blade) => [0, 1, 2].map((step) => once((s) => drawHalf(s, blade, step), 0.45)));
    this.puck = once((s) => drawPuck(s), 0.45);
    this.octopus = once((s) => drawOctopus(s), 0.4);
    this.standing = add((s) => drawStaff(s, false));
    this.seated = add((s) => drawStaff(s, true));
    this.referee = {
      duties: Array.from({ length: DUTIES }, (_, i) => add((s) => drawReferee(s, i), true)),
      ahead: Array.from({ length: STRIDES }, (_, i) => add((s) => drawReferee(s, -1, i / STRIDES), true)),
      back: Array.from({ length: TURNS }, (_, i) => add((s) => drawReferee(s, -1, i / TURNS, true), true)),
    };
    this.folk = {
      stand: add((s) => drawFolk(s, 'stand')), sit: add((s) => drawFolk(s, 'sit')), cheer: add((s) => drawFolk(s, 'cheer')), bang: add((s) => drawFolk(s, 'bang')),
      dog: add((s) => drawDog(s, false)), leap: add((s) => drawDog(s, true)),
    };
    this.data = new Float32Array(all);
  }

  /** Makes shapes and puts their balls on the end of `all`, which starts `from` balls into the list. */
  private press(s: Mold, all: number[], from: number) {
    return (draw: (s: Mold) => void, step: number, trim = false, close = false): Shape => {
      s.balls.length = s.arms.length = 0;
      s.carried = null;
      s.step = step;
      draw(s);
      const first = all.length / 5;
      for (const v of s.balls) all.push(v);
      const shape: Shape = { first: from + first, count: all.length / 5 - first, chest: s.chest, head: s.head, arms: [...s.arms], carried: s.carried, body: close ? () => weaving(draw, FINE) : null };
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
      cup: once((s) => drawCup(s), 0.12),
      table: once((s) => drawTable(s), 0.3),
      sticks: [0, 1, 2, 3].map((i) => once((s) => drawThrown(s, i), 0.45, false, true)),
      gloves: [0, 1, 2, 3].map((i) => once((s) => drawThrownGlove(s, i), 0.45, false, true)),
      // Nobody skates while they hold it in front.
      people: Object.values(Glory).map((way) => Array.from({ length: way === Glory.Hold ? 1 : 1 + TURNS }, (_, i) =>
        once((s) => drawChampion(s, way, i ? (i - 1) / TURNS : -1), 0.45, true, true))),
      // What is hidden by an arm may not be once it moves, so nothing is taken out.
      greeters: [0, 1, 2, 3].map((who) => once((s) => (who < 3 ? drawGreeter(s, who) : drawGoalie(s, Save.Tall, true)), 0.45, false, true)),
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

  /** What a replay is most likely to show, most likely first. */
  get usual(): Shape[] {
    return [...this.gaits[Gait.Both]!, ...this.goalies, ...Object.values(this.skaters), ...this.gaits.slice(1).flat(), ...Object.values(this.referee).flat()];
  }

  /** What everybody does from the first line-up until the puck drops. */
  get opening(): Shape[] {
    const { skaters, goalies, referee: { duties } } = this;
    return [this.benches[0]!, skaters[Pose.Draw]!, skaters[Pose.Glide]!, goalies[Save.Ready]!, duties[Duty.Watch]!, duties[Duty.Drop]!, duties[Duty.Open]!, skaters[Pose.Rest]!, goalies[Save.Tall]!];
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
  const { glove, pad } = who === 3 ? goalieColours(kit) : { glove: kit.gloves, pad: SHARED[M.Pad]! };
  return {
    ...SHARED,
    [M.Jersey]: kit.jersey, [M.Trim]: kit.trim, [M.Pants]: kit.pants, [M.Helmet]: kit.helmet, [M.Third]: kit.third,
    [M.Skin]: skin, [M.Glove]: glove, [M.Pad]: pad, [M.Hair]: hair, [M.Sweater]: kit.jersey, [M.Face]: skin,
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

const refereeColours = (): Float32Array[] => {
  const { colours: { shirt, stripe, band, trousers }, look } = REFEREE;
  return [packed({
    ...SHARED, [M.Jersey]: shirt, [M.Sweater]: shirt, [M.Trim]: stripe, [M.Third]: trousers, [M.Pants]: trousers, [M.Helmet]: stripe,
    // They have no gloves, so that colour is for the bands on their arms.
    [M.Glove]: band, [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair,
  })];
};

/** For each side, one palette per player. */
export const palettesOf = (kits: readonly [Kit, Kit]): Float32Array[][] => [
  ...kits.map((kit) => [0, 1, 2, 3].map((who) => packed(colorsOf(kit, who)))),
  STAFF.map(({ suit, trousers, look }, who) => packed({
    ...SHARED, [M.Jersey]: suit, [M.Trim]: suit, [M.Third]: plate(kits[who % 2]!), [M.Pants]: trousers, [M.Sweater]: suit, [M.Helmet]: suit, [M.Glove]: suit,
    [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair,
  })).concat(refereeColours()),
  [...FOLK.map(([coat, scarf, hat, trousers], who) => {
    const { look } = STAFF[who % STAFF.length]!;
    return packed({ ...SHARED, [M.Jersey]: coat, [M.Trim]: scarf, [M.Pants]: trousers, [M.Helmet]: hat, [M.Glove]: scarf, [M.Skin]: look.skin, [M.Face]: look.skin, [M.Hair]: look.hair });
  }), packed({ ...SHARED, [M.Jersey]: '#d84868', [M.Trim]: '#f08898' })],
];

/** Things that are nobody, after the people outside. */
export const FOLK_EXTRAS = { octopus: FOLK.length };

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

/** How fine the meshes of players on the rink are, next to those on the cards. */
const FINE = 0.5;
/** The mesh of any figure at all. */
export const bodyOf = (draw: (s: Mold) => void, coarse = 1): Body => atOnce(weaving(draw, coarse));
/** The same, a sheet at a time. */
function* weaving(draw: (s: Mold) => void, coarse: number): Generator<void, Body> {
  const mold = new Mold();
  const weave = (mold.weave = new Weave(coarse));
  draw(mold);
  while (weave.next()) yield;
  return weave.done([...mold.heads]);
}
const standing = new Map<number, Body>();
function bodyFor(pose: number): Body {
  let made = standing.get(pose);
  if (!made) standing.set(pose, (made = bodyOf((s) => drawSkater(s, pose))));
  return made;
}

/** A skater on a team card, drawn without the graphics card. `fine` is how many dots there are to each rink unit. */
export function portrait(kit: Kit, pose: number, angle: number, fine = 2): HTMLCanvasElement {
  return atOnce(portraying(kit, pose, angle, fine));
}
/** The same, a little at a time. */
export function* portraying(kit: Kit, pose: number, angle: number, fine: number): Generator<void, HTMLCanvasElement> {
  const body = bodyFor(pose);
  yield;
  return yield* picture(kit, body, angle, fine);
}
/** Triangles to fill in before stopping for breath. */
const BREATH = 2500;

const shirtDots = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
/** What each corner of a mesh is carrying: how near it is, how it faces the light, and its place on a picture. */
const CARRIED = 6;

function* picture(kit: Kit, { data, corners, heads }: Body, angle: number, fine: number, who = 0): Generator<void, HTMLCanvasElement> {
  // Only a goalie wears the half of it that is painted for each team.
  const gear = who === 3 ? yield* gearing(kit) : paintEverything();
  const shirt = yield* shirting(kit, who);
  yield;
  let sewn = shirtDots.get(shirt);
  if (!sewn) shirtDots.set(shirt, (sewn = shirt.getContext('2d')!.getImageData(0, 0, SHIRT.wide, SHIRT.tall).data));
  const cloth = sewn;
  const side = cardSize(fine);
  const foot = cardFoot(fine);
  const base = colorsOf(kit, who);
  const plain = Array.from({ length: MATERIALS }, (_, m) => rgb(base[m] ?? '#000000'));
  const mat = new Uint8Array(side * side);
  const light = new Float32Array(side * side);
  const depth = new Float32Array(side * side).fill(-1e9);
  const ink = new Uint8ClampedArray(side * side * 3);
  const [cos, sin, S] = [Math.cos(angle), Math.sin(angle), fine];
  /** Where a corner is on the card, and which way it faces, from six numbers of the figure's own. */
  const see = (seen: Float32Array, i: number, f: number, r: number, up: number, nf: number, nr: number, nu: number, u: number, v: number): void => {
    const [y, ny] = [f * sin + r * cos, nf * sin + nr * cos];
    seen.set([side / 2 + (f * cos - r * sin) * S, foot + (y * SIN - up * COS) * S, y * COS + up * SIN,
      (nf * cos - nr * sin) * LIGHT[0] + (ny * SIN - nu * COS) * LIGHT[1] + (ny * COS + nu * SIN) * LIGHT[2], u, v], i * CARRIED);
  };
  /** Fills in the triangles of a mesh, nearest in front. `dye` colours a dot, or says that there is a hole. */
  const drape = function* (seen: Float32Array, tris: Uint16Array, dye: (i: number, u: number, v: number, corner: number) => boolean): Generator<void, void> {
    for (let t = 0; t < tris.length; t += 3) {
      if (t % (BREATH * 3) === 0) yield;
      const [a, b, c] = [tris[t]! * CARRIED, tris[t + 1]! * CARRIED, tris[t + 2]! * CARRIED];
      const [ax, ay, bx, by, cx, cy] = [seen[a]!, seen[a + 1]!, seen[b]!, seen[b + 1]!, seen[c]!, seen[c + 1]!];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-6) continue;
      const [x0, x1] = [Math.max(1, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(side - 2, Math.max(ax, bx, cx) - 0.5)];
      for (let py = Math.max(1, Math.ceil(Math.min(ay, by, cy) - 0.5)); py <= Math.min(side - 2, Math.max(ay, by, cy) - 0.5); py++) {
        for (let px = x0; px <= x1; px++) {
          const v = ((px + 0.5 - ax) * (cy - ay) - (py + 0.5 - ay) * (cx - ax)) / area;
          const w = ((bx - ax) * (py + 0.5 - ay) - (by - ay) * (px + 0.5 - ax)) / area;
          const o = 1 - v - w;
          if (v < 0 || w < 0 || o < 0) continue;
          const i = py * side + px;
          const near = seen[a + 2]! * o + seen[b + 2]! * v + seen[c + 2]! * w;
          if (near <= depth[i]! || !dye(i, seen[a + 4]! * o + seen[b + 4]! * v + seen[c + 4]! * w, seen[a + 5]! * o + seen[b + 5]! * v + seen[c + 5]! * w, tris[t]!)) continue;
          depth[i] = near;
          light[i] = seen[a + 3]! * o + seen[b + 3]! * v + seen[c + 3]! * w;
        }
      }
    }
  };
  const count = data.length / PER;
  const seen = new Float32Array(count * CARRIED);
  for (let i = 0, k = 0; i < count; i++, k += PER) see(seen, i, data[k]!, data[k + 1]!, data[k + 2]!, data[k + 3]!, data[k + 4]!, data[k + 5]!, data[k + 6]!, data[k + 7]!);
  yield* drape(seen, corners, (i, u, v, corner) => {
    const m = data[corner * PER + 8]!;
    if (m === M.Sweater) {
      const dot = (Math.floor(v * SHIRT.tall) * SHIRT.wide + Math.floor(u * SHIRT.wide)) * 4;
      for (let c = 0; c < 3; c++) ink[i * 3 + c] = cloth[dot + c]!;
      mat[i] = m;
      return true;
    }
    const dot = (Math.floor(v * GEAR.tall) * GEAR.wide + Math.floor(u * GEAR.wide)) * 2;
    const own = gear[dot] || m;
    const shade = gear[dot + 1]! / 128;
    for (let c = 0; c < 3; c++) ink[i * 3 + c] = plain[own]![c]! * shade;
    mat[i] = own;
    return true;
  });
  /** A head or something over it, which has a picture of its own. */
  const put = function* ({ at, up: [uf, uu], size: k }: Frame, mesh: Surface, { corners: tris, uv }: Grid, paint: Uint8ClampedArray, m: M, wide: number = PAINT.wide): Generator<void, void> {
    const tall = paint.length / 4 / wide;
    const n = mesh.length / 6;
    const there = new Float32Array(n * CARRIED);
    for (let i = 0; i < n; i++) {
      const [a, r, b, na, nr, nb] = mesh.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number];
      see(there, i, at[0] + (a * uu + b * uf) * k, at[1] + r * k, at[2] + (b * uu - a * uf) * k, na * uu + nb * uf, nr, nb * uu - na * uf, uv[i * 2]! * (wide - 1), uv[i * 2 + 1]! * (tall - 1));
    }
    yield* drape(there, tris, (i, u, v) => {
      const dot = (Math.round(v) * wide + Math.round(u)) * 4;
      if (paint[dot + 3]! < 128) return false;
      for (let c = 0; c < 3; c++) ink[i * 3 + c] = paint[dot + c]!;
      mat[i] = m;
      return true;
    });
  };
  const look = lookOf(kit, who);
  for (const { at, wears } of heads) {
    yield* put(at, headOf(look, 0, wears), HEAD, headPaint(look, 0), M.Face);
    yield;
    if (wears === 'helmet') yield* put(at, helmetMesh(), HELMET, helmetPaint(kit.helmet, markOn(kit), worn(kit, who)), M.Helmet);
    if (wears === 'mask') yield* put(at, maskMesh(), MASK, maskPaint(...maskOf(kit)), M.Helmet, PAINT.wide * MASK_CELLS);
  }
  yield;
  const [canvas, g] = makeCanvas(side, side);
  const img = g.createImageData(side, side);
  const covers = (j: number, i: number): boolean => mat[j] !== 0 && (!mat[i] || depth[j]! > depth[i]! + 2.6);
  for (let y = 1; y < side - 1; y++) {
    for (let x = 1; x < side - 1; x++) {
      const i = y * side + x;
      const cover = covers(i - 1, i) ? i - 1 : covers(i + 1, i) ? i + 1 : covers(i - side, i) ? i - side : covers(i + side, i) ? i + side : -1;
      if (cover < 0 && !mat[i]) continue;
      const from = mat[i] ? i : cover;
      const lit = light[i]!;
      const skin = mat[i] === M.Face || mat[i] === M.Skin;
      // Outlines, then four flat tones. Faces are kept light.
      const [toward, much] = cover >= 0 ? [INK, 0.8] : lit > 0.84 ? [WHITE, 0.16] : lit > (skin ? 0 : 0.36) ? [INK, 0] : [skin ? BLUSH : INK, skin || lit < 0.06 ? 0.36 : 0.19];
      for (let c = 0; c < 3; c++) {
        const v = ink[from * 3 + c]!;
        img.data[i * 4 + c] = v + (toward[c]! - v) * much;
      }
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

/** The colours of a goalie's mask (the shell and two for the artwork), whose artwork it is, and the number on the chin. */
export const maskOf = (kit: Kit): readonly [string, string, string, string, string] => [kit.helmet, kit.trim === kit.helmet ? kit.third : kit.trim, kit.trim === kit.helmet ? kit.jersey : kit.third, kit.name, worn(kit, 3)];
/** The colour of the number on a helmet: whichever shows up. */
export const markOn = (kit: Kit): string => [kit.trim, kit.third, '#f4f4f0', '#101014'].find((c) => apart(c, kit.helmet) > 200)!;
const apart = (a: string, b: string): number => rgb(a).reduce((n, v, i) => n + Math.abs(v - rgb(b)[i]!), 0);
