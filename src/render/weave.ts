import { add, along, cross, M, mix, sub, unit } from './mold';
import type { Band, P3, Spot } from './mold';

/**
 * Bodies, clothes and equipment as triangle meshes. Everything is a grid of
 * corners pulled into shape: a sleeve is a row of rings along a bent line, a
 * boot is rays sent out from inside a sculpture. Each corner also knows its
 * place on a picture, either the gear everybody shares or a player's own
 * sweater (see fabric.ts).
 */

/** Numbers to a corner: where it is, which way it faces, its place on the picture, its material, its seat, and where to turn lettering over. */
export const PER = 11;
export interface Body {
  data: Float32Array; corners: Uint16Array; heads: readonly Spot[];
  /** Which corners belong to arms that move: the first, the one after the last, which arm, and whether it is something in the hand. */
  loose: readonly (readonly [from: number, to: number, arm: number, stiff: boolean])[];
}

/** Part of a picture, in dots. Lettering is turned the right way round again on left-handed players. */
export interface Area { x: number; y: number; w: number; h: number; text?: true }
/** Size of the gear picture, and of one player's sweater. The bottom half of the gear picture belongs to one team's goalie. */
export const GEAR = { wide: 512, tall: 1024 } as const;
export const SHIRT = { wide: 128, tall: 368 } as const;

/** Where everything is on the two pictures. */
const area = (x: number, y: number, w: number, h: number, text?: true): Area => (text ? { x, y, w, h, text } : { x, y, w, h });
export const Gear = {
  plain: area(0, 0, 64, 64), skin: area(64, 0, 64, 64), sock: area(0, 64, 128, 160),
  suit: area(128, 0, 128, 128), suitBack: area(256, 0, 128, 128), coat: area(384, 0, 128, 128), quilt: area(386, 0, 58, 76),
  shortsRight: area(128, 128, 96, 96, true), shortsLeft: area(224, 128, 96, 96, true),
  cuff: area(320, 128, 128, 40, true), collar: area(320, 168, 128, 16), roll: area(448, 128, 32, 32), back: area(480, 128, 32, 32),
  boot: area(128, 224, 128, 96), blade: area(256, 224, 96, 40), holder: area(256, 264, 96, 16), shaft: area(480, 224, 32, 256, true),
  padRight: area(0, 512, 160, 304), padLeft: area(160, 512, 160, 304), board: area(320, 512, 112, 176), paddle: area(432, 512, 80, 304),
  bigBlade: area(320, 688, 112, 48), cage: area(320, 736, 32, 32), mitt: area(0, 816, 208, 208), mittBack: area(208, 816, 96, 96),
  mittCuff: area(208, 912, 160, 112), bigShaft: area(448, 816, 32, 208),
} as const;
export const Shirt = { front: area(0, 0, 128, 128), back: area(0, 128, 128, 128), sleeve: area(0, 256, 128, 112) } as const;

/** One ring of a tube. `front` is roughly where the middle of the picture goes, `a` is half its width and `b` half its depth. */
export interface Ring {
  at: P3; front: P3; a: number; b: number;
  /** 2 is an oval, and more is squarer. */
  power?: number;
  /** How far down the picture it is, from 0 to 1. */
  v?: number;
  /** Which way is up the tube, if not towards the ring before. */
  up?: P3;
}
interface Loft {
  around: number; m: M; area: Area;
  /** The back half has a picture of its own. */
  behind?: Area;
  /** Pushes the surface in or out: `x` is 0 to 1 round it from the back, and `y` counts rings. */
  bump?: (x: number, y: number) => number;
  /** Where on the picture a place round it is, if not in proportion. */
  spread?: (x: number) => number;
}

const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `way`, made square to `up`. */
export const square = (way: P3, up: P3): P3 => unit(along(way, [up, -dot(way, up)]));

const ovals = new Map<string, readonly number[]>();
/** Angles that split an oval into equal lengths, starting and ending at the back. Slow to work out, so near enough will do. */
function evenly(n: number, a: number, b: number, power: number): readonly number[] {
  const shape = Math.round((b / a) * 25) / 25;
  const key = `${n}/${shape}/${power}`;
  let made = ovals.get(key);
  if (!made) ovals.set(key, (made = split(n, 1, shape, power)));
  return made;
}
function split(n: number, a: number, b: number, power: number): number[] {
  const fine = 240;
  const long = [0];
  const at = (i: number): [number, number] => {
    const t = (i / fine) * Math.PI * 2 - Math.PI;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const k = (Math.abs(c) ** power + Math.abs(s) ** power) ** (-1 / power);
    return [c * k * b, s * k * a];
  };
  for (let i = 1; i <= fine; i++) {
    const [p, q] = [at(i - 1), at(i)];
    long.push(long[i - 1]! + Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  let i = 0;
  return Array.from({ length: n + 1 }, (_, k) => {
    const want = (k / n) * long[fine]!;
    while (i < fine - 1 && long[i + 1]! < want) i++;
    return ((i + (want - long[i]!) / (long[i + 1]! - long[i]! || 1)) / fine) * Math.PI * 2 - Math.PI;
  });
}

export class Weave {
  private readonly out: number[] = [];
  private readonly tris: number[] = [];
  /** Which player along a bench this is. */
  seat = 0;
  /** Which moving arm is being made, or -1. */
  arm = -1;
  /** Whether it is something in that hand. */
  stiff = false;
  private readonly loose: [number, number, number, boolean][] = [];

  /** `coarse` below 1 makes fewer corners: a player in the game is only about a hundred dots tall. */
  constructor(public coarse = 1) {}

  /** How many rows to use, out of what the finest mesh has. */
  rows(finest: number): number {
    return Math.max(3, Math.round(finest * this.coarse));
  }

  done(heads: readonly Spot[]): Body {
    while (this.next());
    return { data: new Float32Array(this.out), corners: new Uint16Array(this.tris), heads, loose: this.loose };
  }

  /** Sheets still to be made. Together they take a slow phone several frames. */
  private readonly sheets: (() => void)[] = [];
  /** Makes one more of the sheets. False once there are none. */
  next(): boolean {
    const sheet = this.sheets.shift();
    sheet?.();
    return !!sheet;
  }

  /** A sheet of corners. `closed` sheets meet themselves at the ends of each row. */
  grid(...sheet: Parameters<Weave['sheet']>): void {
    this.later(() => this.sheet(...sheet));
  }
  private later(make: () => void): void {
    const { seat, arm, stiff } = this;
    this.sheets.push(() => {
      this.seat = seat;
      const first = this.out.length / PER;
      make();
      if (arm >= 0) this.loose.push([first, this.out.length / PER, arm, stiff]);
    });
  }
  private sheet(across: number, down: number, at: (x: number, y: number) => P3, m: M, place: (x: number, y: number) => readonly [Area, number, number], closed: boolean, facing?: P3): void {
    const p = new Float64Array(across * down * 3);
    for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) p.set(at(x, y), (y * across + x) * 3);
    const n = new Float64Array(p.length);
    let outward = 0;
    for (let y = 0; y < down; y++) {
      const mid = [0, 0, 0];
      const wide = closed ? across - 1 : across;
      for (let x = 0; x < wide; x++) for (let k = 0; k < 3; k++) mid[k]! += p[(y * across + x) * 3 + k]! / wide;
      const [above, below] = [Math.max(0, y - 1), Math.min(down - 1, y + 1)];
      for (let x = 0; x < across; x++) {
        const left = x ? x - 1 : closed ? across - 2 : 0;
        const right = x < across - 1 ? x + 1 : closed ? 1 : x;
        const [l, r, u, d] = [(y * across + left) * 3, (y * across + right) * 3, (above * across + x) * 3, (below * across + x) * 3];
        const [ax, ay, az] = [p[r]! - p[l]!, p[r + 1]! - p[l + 1]!, p[r + 2]! - p[l + 2]!];
        const [bx, by, bz] = [p[d]! - p[u]!, p[d + 1]! - p[u + 1]!, p[d + 2]! - p[u + 2]!];
        const i = (y * across + x) * 3;
        const [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        n.set([nx, ny, nz], i);
        outward += facing ? nx * facing[0] + ny * facing[1] + nz * facing[2] : nx * (p[i]! - mid[0]!) + ny * (p[i + 1]! - mid[1]!) + nz * (p[i + 2]! - mid[2]!);
      }
    }
    const way = outward < 0 ? -1 : 1;
    // A row pulled in to one point has no direction of its own: it faces away from the next one.
    for (const [y, next] of [[0, 1], [down - 1, down - 2]] as const) {
      const i = y * across * 3;
      const j = i + (across >> 1) * 3;
      if (down < 3 || Math.hypot(p[i]! - p[j]!, p[i + 1]! - p[j + 1]!, p[i + 2]! - p[j + 2]!) > 1e-4) continue;
      const mid = [0, 0, 0];
      for (let x = 0; x < across - 1; x++) for (let k = 0; k < 3; k++) mid[k]! += p[(next * across + x) * 3 + k]! / (across - 1);
      for (let x = 0; x < across; x++) n.set([0, 1, 2].map((k) => (p[i + k]! - mid[k]!) * way), i + x * 3);
    }
    const first = this.out.length / PER;
    const size = m === M.Sweater ? [SHIRT.wide, SHIRT.tall] as const : [GEAR.wide, GEAR.tall] as const;
    for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) {
      const i = (y * across + x) * 3;
      const long = (Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1) * way;
      const [area, u, v] = place(x, y);
      this.out.push(p[i]!, p[i + 1]!, p[i + 2]!, n[i]! / long, n[i + 1]! / long, n[i + 2]! / long,
        (area.x + 0.5 + u * (area.w - 1)) / size[0], (area.y + 0.5 + v * (area.h - 1)) / size[1], m, this.seat, area.text ? (area.x * 2 + area.w) / size[0] : 0);
      if (x + 1 < across && y + 1 < down) {
        const c = first + y * across + x;
        this.tris.push(c, c + 1, c + across, c + 1, c + across + 1, c + across);
      }
    }
  }

  /** A skin stretched over some rings, from the top of the picture to the bottom. */
  loft(rings: readonly Ring[], { around, m, area, behind, bump, spread = (x) => x }: Loft): void {
    // A picture in two halves needs a corner exactly at each side.
    const n = Math.max(6, Math.round((around * this.coarse) / 4) * 4);
    const usual = rings[rings.length >> 1]!;
    const turn = evenly(n, usual.a, usual.b, usual.power ?? 2);
    const spots: P3[][] = rings.map((ring, y) => {
      const [before, after] = [rings[Math.max(0, y - 1)]!, rings[Math.min(rings.length - 1, y + 1)]!];
      const up = ring.up ?? unit(sub(before.at, after.at));
      const front = square(ring.front, up);
      const side = cross(front, up);
      const power = ring.power ?? 2;
      return turn.map((t, x) => {
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const k = (Math.abs(c) ** power + Math.abs(s) ** power) ** (-1 / power);
        const more = bump ? bump(x / n, y) : 0;
        return along(ring.at, [front, c * (k * ring.b + more)], [side, s * (k * ring.a + more)]);
      });
    });
    const down = (y: number): number => rings[y]!.v ?? y / (rings.length - 1);
    if (!behind) {
      this.grid(n + 1, rings.length, (x, y) => spots[y]![x]!, m, (x, y) => [area, spread(x / n), down(y)], true);
      return;
    }
    // One whole tube, so that its light is smooth across the sides, with a picture for each half.
    const [q, h] = [n / 4, n / 2];
    this.later(() => this.halves(spots, n, m, (x, y) => (x >= q && x <= q + h ? [area, (x - q) / h, down(y)] : [behind, ((x + n - q - h) % n) / h, down(y)]), q, h));
  }

  /** The same grid twice over, keeping only the quads that belong to each half. */
  private halves(spots: P3[][], n: number, m: M, place: (x: number, y: number) => readonly [Area, number, number], q: number, h: number): void {
    const first = this.out.length / PER;
    const keep = this.tris.length;
    const rows = spots.length;
    this.sheet(n + 1, rows, (x, y) => spots[y]![x]!, m, place, true);
    this.tris.length = keep;
    const again = (x: number, y: number, u: number): number => {
      const from = (first + y * (n + 1) + x) * PER;
      const [area, , v] = place(x === q || x === q + h ? 0 : x, y);
      const at = this.out.length / PER;
      const row = this.out.slice(from, from + PER);
      row[6] = (area.x + 0.5 + u * (area.w - 1)) / SHIRT.wide;
      row[7] = (area.y + 0.5 + v * (area.h - 1)) / SHIRT.tall;
      this.out.push(...row);
      return at;
    };
    // The two edges of the back half share their place with the front.
    const [left, right] = [Array.from({ length: rows }, (_, y) => again(q, y, 1)), Array.from({ length: rows }, (_, y) => again(q + h, y, 0))];
    for (let y = 0; y + 1 < rows; y++) for (let x = 0; x < n; x++) {
      const at = (i: number, j: number): number => (x < q && i === q ? left[j]! : x >= q + h && i === q + h ? right[j]! : first + j * (n + 1) + i);
      this.tris.push(at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1));
    }
  }

  /** The dark inside of an open end. `up` is back into the tube. */
  lining(end: Ring, up: P3, area: Area, m: M = M.Tape): void {
    this.loft([end, { ...end, at: along(end.at, [up, 1.1]), a: end.a * 0.82, b: end.b * 0.82 }, { ...end, at: along(end.at, [up, 1.6]), a: 0.01, b: 0.01 }].map((r) => ({ ...r, up })), { around: 16, m, area });
  }

  /** A bar with round ends. */
  bar(a: P3, b: P3, ra: number, rb: number, m: M, area: Area, { front = [0.31, 0.2, 0.93], flat = 1, power = 2, around = 10 }: { front?: P3; flat?: number; power?: number; around?: number } = {}): void {
    const way = unit(sub(b, a));
    const up: P3 = [-way[0], -way[1], -way[2]];
    if (Math.abs(dot(front, up)) > 0.95) front = [1, 0, 0];
    const caps = this.coarse < 1 ? [0, 0.62] : [0, 0.5, 0.85];
    const ring = (at: P3, r: number, t: number, sign: number, v: number): Ring => ({
      at: along(at, [up, sign * r * Math.cos((t * Math.PI) / 2)]), front, up, power, a: Math.max(1e-6, r * Math.sin((t * Math.PI) / 2)), b: Math.max(1e-6, r * flat * Math.sin((t * Math.PI) / 2)), v,
    });
    this.loft([...caps.map((t) => ring(a, ra, t, 1, t * 0.15)), ring(a, ra, 1, 1, 0.15), ring(b, rb, 1, 1, 0.85), ...[...caps].reverse().map((t) => ring(b, rb, t, -1, 1 - t * 0.15))], { around, m, area });
  }

  ball(at: P3, r: number, m: M): void {
    this.bar(add(at, 0, 0, 1e-3), at, r, r, m, m === M.Skin ? Gear.skin : Gear.plain, { front: [1, 0, 0], around: 12 });
  }

  /** A flat shape cut out of a sheet `half` thick either side: its height above and below `at`, at places along it. */
  slab(at: P3, long: P3, up: P3, half: number, m: M, area: Area, line: readonly (readonly [t: number, low: number, high: number])[], bow: (t: number) => number = () => 0): void {
    const side = cross(long, up);
    const spot = (i: number, high: boolean, out: number): P3 => {
      const [t, a, b] = line[i]!;
      return along(at, [long, t], [up, high ? b : a], [side, out * half + bow(t)]);
    };
    const [from, to] = [line[0]![0], line[line.length - 1]![0]];
    const u = (i: number): number => (line[i]![0] - from) / (to - from);
    for (const out of [-1, 1]) {
      this.grid(line.length, 2, (i, y) => spot(i, !y, out), m, (i, y) => [area, u(i), y], false, along([0, 0, 0], [side, out]));
    }
    // Its edges, all the way round.
    const n = line.length;
    this.grid(n, 2, (i, y) => spot(i, true, y * 2 - 1), m, (i) => [area, u(i), 0], false, up);
    this.grid(n, 2, (i, y) => spot(i, false, y * 2 - 1), m, (i) => [area, u(i), 1], false, [-up[0], -up[1], -up[2]]);
    this.grid(2, 2, (i, y) => spot(0, !!i, y * 2 - 1), m, (i) => [area, 0, 1 - i], false, [-long[0], -long[1], -long[2]]);
    this.grid(2, 2, (i, y) => spot(n - 1, !!i, y * 2 - 1), m, (i) => [area, 1, 1 - i], false, long);
  }

  /** Something solid made earlier, put in place. `other` swaps one material for another. */
  stamp(...made: Parameters<Weave['copy']>): void {
    this.later(() => this.copy(...made));
  }
  private copy({ data, corners }: Body, at: P3, x: P3, y: P3, z: P3, size = 1, other?: readonly [from: M, to: M]): void {
    const first = this.out.length / PER;
    for (let i = 0; i < data.length; i += PER) {
      const [a, b, c, d, e, f] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!, data[i + 4]!, data[i + 5]!];
      const m = data[i + 8]!;
      this.out.push(
        at[0] + (x[0] * a + y[0] * b + z[0] * c) * size, at[1] + (x[1] * a + y[1] * b + z[1] * c) * size, at[2] + (x[2] * a + y[2] * b + z[2] * c) * size,
        x[0] * d + y[0] * e + z[0] * f, x[1] * d + y[1] * e + z[1] * f, x[2] * d + y[2] * e + z[2] * f,
        data[i + 6]!, data[i + 7]!, other && m === other[0] ? other[1] : m, this.seat, data[i + 10]!,
      );
    }
    for (const c of corners) this.tris.push(first + c);
  }

  /** A plain limb, for the parts of people that have no picture. Bands stand a little proud. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, bands: readonly Band[]): void {
    const area = m === M.Skin ? Gear.skin : Gear.plain;
    this.bar(a, b, ra, rb, m, area, { around: 14 });
    for (const [from, to, other] of bands) {
      const r = (t: number): number => ra + (rb - ra) * t + 0.12;
      const ring = (t: number): Ring => ({ at: mix(a, b, t), front: Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? [0, 0, 1] : [1, 0, 0], a: r(t), b: r(t), up: unit(sub(a, b)) });
      this.loft([ring(from), ring(to)], { around: 14, m: other, area });
    }
  }
}

/** A line through some points, rounded at each bend. Gives the place and direction at a distance along it. */
export function bent(points: readonly P3[], round: number): { long: number; bends: number[]; at: (d: number) => readonly [P3, P3] } {
  const legs = points.slice(1).map((p, i) => ({ from: points[i]!, to: p, way: unit(sub(p, points[i]!)), long: Math.hypot(...sub(p, points[i]!)) }));
  const bends: number[] = [];
  let long = 0;
  for (const leg of legs) bends.push((long += leg.long));
  bends.pop();
  const straight = (d: number): readonly [P3, P3] => {
    let i = 0;
    while (i < bends.length && d > bends[i]!) i++;
    const leg = legs[i]!;
    return [along(leg.from, [leg.way, d - (i ? bends[i - 1]! : 0)]), leg.way];
  };
  return {
    long, bends,
    at: (d) => {
      const i = bends.findIndex((b, k) => Math.abs(d - b) < Math.min(round, legs[k]!.long * 0.48, legs[k + 1]!.long * 0.48));
      if (i < 0) return straight(d);
      const r = Math.min(round, legs[i]!.long * 0.48, legs[i + 1]!.long * 0.48);
      const t = (d - bends[i]! + r) / (2 * r);
      const [p, q, s] = [along(points[i + 1]!, [legs[i]!.way, -r]), points[i + 1]!, along(points[i + 1]!, [legs[i + 1]!.way, r])];
      return [mix(mix(p, q, t), mix(q, s, t), t), unit(mix(legs[i]!.way, legs[i + 1]!.way, t))];
    },
  };
}

/** Reads a value off a list of places and values, smoothly. */
export function read(keys: readonly (readonly [at: number, value: number])[], at: number): number {
  if (at <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [[a, p], [b, q]] = [keys[i - 1]!, keys[i]!];
    if (at > b) continue;
    const t = (at - a) / (b - a);
    return p + (q - p) * t * t * (3 - 2 * t);
  }
  return keys[keys.length - 1]![1];
}
