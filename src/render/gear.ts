import { add, along, cross, M, mix, sub, unit } from './mold';
import type { P3 } from './mold';
import { gearPicture, paintGear } from './fabric';
import { bent, Gear, read, Shirt, square, Weave } from './weave';
import type { Area, Body, Ring } from './weave';

/**
 * A hockey player's equipment, as meshes. Soft things (sweater, sleeves, shorts,
 * socks) are stretched over the bones of each pose, and fold where they bend.
 * Hard things (boots, gloves, blades) are sculpted once and put in place.
 */

const ORIGIN: P3 = [0, 0, 0];
const [X, Z]: readonly [P3, P3] = [[1, 0, 0], [0, 0, 1]];
export const less = (v: P3): P3 => [-v[0], -v[1], -v[2]];
const once = <T>(make: () => T): (() => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};
/** Something made once for each fineness of mesh it goes into. */
export const solid = (draw: (w: Weave) => void): ((into: Weave) => Body) => {
  const made = new Map<number, Body>();
  return ({ coarse }) => {
    let body = made.get(coarse);
    if (!body) {
      const w = new Weave(coarse);
      draw(w);
      made.set(coarse, (body = w.done([])));
    }
    return body;
  };
};
export const hump = (x: number, at: number, wide: number): number => Math.exp(-(((x - at) / wide) ** 2));

// ---- Clothes ----

/** A hoop of the sweater: its middle, which way is across, half its width and depth, and how square it is. */
export interface Hoop { at: P3; across: P3; wide: number; deep: number; power?: number; v: number; up?: P3 }

/** The body of a sweater, from the neck down to a hem that hangs open. */
export function weaveSweater(w: Weave, hoops: readonly Hoop[], pads: number, cloth: { front: Area; back: Area; m: M } = { front: Shirt.front, back: Shirt.back, m: M.Sweater }): void {
  // Curves through all the hoops, so that there are no corners between them.
  const rows = w.rows(30);
  const rings: Ring[] = [];
  const last = hoops.length - 1;
  const pick = (i: number): Hoop => hoops[Math.max(0, Math.min(last, i))]!;
  for (let y = 0; y <= rows; y++) {
    const s = (y / rows) * last;
    const i = Math.min(last - 1, Math.floor(s));
    const t = s - i;
    const [p, a, b, q] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    const curve = (f: (h: Hoop) => number): number => {
      const [k, l, m, n] = [f(p), f(a), f(b), f(q)];
      return l + 0.5 * t * (m - k + t * (2 * k - 5 * l + 4 * m - n + t * (3 * (l - m) + n - k)));
    };
    const at: P3 = [curve((h) => h.at[0]), curve((h) => h.at[1]), curve((h) => h.at[2])];
    const across = unit(mix(a.across, b.across, t));
    rings.push({ at, front: across, a: curve((h) => h.wide), b: curve((h) => h.deep), power: 2.5, v: a.v + (b.v - a.v) * t });
  }
  for (const [y, ring] of rings.entries()) {
    const up = unit(sub(rings[Math.max(0, y - 1)]!.at, rings[Math.min(rows, y + 1)]!.at));
    // Hoops say which way is across, and rings want what is in front.
    ring.up = y < rows * 0.3 ? unit(mix(up, hoops[0]!.up ?? up, 1 - y / (rows * 0.3))) : y > rows * 0.6 ? unit(mix(up, hoops[last]!.up ?? up, (y / rows - 0.6) / 0.4)) : up;
    ring.front = cross(ring.front, ring.up);
  }
  w.loft(rings, {
    around: 56, m: cloth.m, area: cloth.front, behind: cloth.m === M.Sweater ? cloth.back : undefined,
    bump: (x, y) => {
      const v = y / rows;
      const a = (x - 0.5) * Math.PI * 2;
      // Loose at the bottom, with folds running down and round from under the arms.
      const loose = Math.max(0, v - 0.28) * 1.5;
      const side = Math.abs(Math.sin(a));
      return pads * loose * (0.17 * Math.sin(a * 5 + v * 7) * (0.4 + 0.6 * v) + 0.11 * Math.sin(a * 3 - v * 11 + 1) + 0.1 * side * Math.sin(v * 24 + Math.abs(a) * 3));
    },
  });
  const hem = rings[rows]!;
  w.lining(hem, hem.up!, Gear.plain);
}

/** Where a sleeve starts, inside the body of the sweater, and how thick it is on the way down. */
const SLEEVE_KEYS = [[0, 1.75], [2.3, 2.42], [5, 2.3], [8, 2.2], [9.6, 2.32], [11.6, 2.12], [13.4, 1.98], [14.4, 2.06]] as const;

/** A baggy sleeve with an elbow pad in it, from the shoulder to the cuff of the glove. */
export function weaveSleeve(w: Weave, root: P3, shoulder: P3, elbow: P3, wrist: P3, size: number, right: boolean, m: M = M.Sweater, area: Area = Shirt.sleeve): void {
  const line = bent([root, shoulder, elbow, wrist], 1.7);
  const rows = w.rows(26);
  const crook = line.bends[1]!;
  const [upper, fore] = [unit(sub(elbow, shoulder)), unit(sub(wrist, elbow))];
  /** How sharply the elbow is bent, and which way the inside of it faces. */
  const tight = Math.max(0, 1 - (upper[0] * fore[0] + upper[1] * fore[1] + upper[2] * fore[2])) * 0.5;
  const inside = unit(sub(fore, upper));
  const outside: P3 = [0, right ? 1 : -1, 0.3];
  const rings: Ring[] = [];
  let front = square(outside, upper);
  for (let y = 0; y <= rows; y++) {
    const d = (y / rows) * line.long;
    const [at, way] = line.at(d);
    // The picture stays on the outside of the upper arm, and follows the arm round from there.
    front = d < crook - 1.7 ? square(outside, way) : square(front, way);
    // Distance on an ordinary arm, whatever this one measures.
    const usual = d < crook ? (d / crook) * 9.4 : 9.4 + ((d - crook) / (line.long - crook)) * 5;
    const r = read(SLEEVE_KEYS, usual) * size;
    const sag = 0.3 * size * (hump(usual, 5.4, 2) + hump(usual, 11.8, 1.4));
    rings.push({ at: add(at, 0, 0, -sag), front, up: less(way), a: r, b: r * 0.95, power: 2.2, v: usual / 14.4 });
  }
  w.loft(rings, {
    around: 28, m, area,
    bump: (x, y) => {
      const { front: f, up, v } = rings[y]!;
      const a = (x - 0.5) * Math.PI * 2;
      const usual = v! * 14.4;
      const s = cross(f, up!);
      const [c, n] = [Math.cos(a), Math.sin(a)];
      const facing = (f[0] * c + s[0] * n) * inside[0] + (f[1] * c + s[1] * n) * inside[1] + (f[2] * c + s[2] * n) * inside[2];
      // Bunched up inside the elbow, and above the glove.
      const bunch = tight * Math.max(0, facing + 0.3) * hump(usual, 9.4, 2.2) * (0.34 * Math.cos((usual - 9.4) * 3.6) - 0.3);
      const cuff = 0.1 * hump(usual, 13, 1.1) * Math.sin(usual * 4.6 + n * 1.5);
      return size * (bunch + cuff + 0.09 * hump(usual, 5.4, 3) * Math.sin(a * 3 + usual * 0.9) + 0.07 * Math.sin(a * 2 - usual * 1.3));
    },
  });
  w.lining(rings[rows]!, rings[rows]!.up!, Gear.plain);
}

/** A ribbed collar round the neck, lower in front, with a black undershirt inside it. `size` makes room for a chest protector. */
export function weaveCollar(w: Weave, nape: P3, up: P3, side: P3, ahead: P3, m: M, size = 1): void {
  const n = w.rows(28);
  const spot = (x: number, out: number, high: number): P3 => {
    const a = (x / n) * Math.PI * 2;
    const c = Math.cos(a);
    // Pulled down to a point in front.
    const dip = 0.5 * c + 0.45 * Math.max(0, c) ** 8;
    return along(nape, [ahead, 0.15 + c * (1.85 * size + out)], [side, Math.sin(a) * (2.02 * size + out)], [up, 0.72 - dip * size + high]);
  };
  const rows = [[0.32, -0.55], [0.36, -0.2], [0.3, 0.2], [0.08, 0.45], [-0.16, 0.42], [-0.22, 0.05]] as const;
  w.grid(n + 1, rows.length, (x, y) => spot(x, rows[y]![0], rows[y]![1]), m, (x, y) => [Gear.collar, x / n, 1 - y / (rows.length - 1)], true);
  w.grid(n + 1, 3, (x, y) => spot(x, [-0.3, -0.42, -0.55][y]!, [0.1, 0.42, 0.25][y]!), M.Tape, (x, y) => [Gear.plain, x / n, y / 2], true);
}

/** A neck, wider at the bottom, with the two cords that show when somebody turns their head. */
export function weaveNeck(w: Weave, from: P3, to: P3, size = 1, m: M = M.Skin): void {
  const up = unit(sub(to, from));
  const rings = [0, 0.25, 0.5, 0.75, 1].map((t): Ring => ({ at: mix(to, from, t), front: X, up, a: (1.5 + t * t * 0.35) * size, b: (1.52 + t * 0.15) * size }));
  w.loft(rings, { around: 18, m, area: Gear.skin, bump: (x) => 0.13 * size * (hump(x, 0.42, 0.035) + hump(x, 0.58, 0.035)) });
}

/** How much wider shorts get on the way down. They are tucked in at the waist. */
const FULL = [[0.05, 0], [0.45, 0.6], [1, 0.72]] as const;

/** One leg of a pair of padded shorts: square at the hem, wider than the leg, and open. */
export function weaveShorts(w: Weave, socket: P3, knee: P3, side: number, size = 1): void {
  const down = unit(sub(knee, socket));
  const front = square(Math.abs(down[2]) > 0.6 ? [1, 0, 0.3] : [0.3, 0, 1], less(down));
  const up = less(down);
  const long = Math.hypot(...sub(knee, socket));
  const rows = w.rows(12);
  // Thicker ones start lower, so that they stay inside the sweater.
  const from = size > 1 ? 1.4 : -0.9;
  const rings = Array.from({ length: rows + 1 }, (_, y): Ring => {
    const t = y / rows;
    const wide = 1 + (size - 1) * smooth(0.05, 0.45, t);
    return { at: along(socket, [down, from + t * (long * 0.86 - from)], [front, 0.1]), front, up, a: (2.35 + read(FULL, t)) * wide, b: (2.25 + read(FULL, t) * 1.05) * wide, power: 2.2 + t * 1.1 };
  });
  w.loft(rings, {
    around: 28, m: M.Pants, area: side > 0 ? Gear.shortsRight : Gear.shortsLeft,
    bump: (x, y) => {
      const t = y / rows;
      const a = (x - 0.5) * Math.PI * 2;
      // Thigh pads stand out in front, and the cloth ripples behind and between the legs.
      return 0.16 * hump(a, 0, 0.8) * hump(t, 0.62, 0.3) + (0.09 + 0.08 * Math.abs(Math.sin(a))) * Math.sin(a * 6 + t * 5 + side) * (1 - 0.5 * t);
    },
  });
  w.lining(rings[rows]!, up, Gear.plain, size > 1 ? M.Pants : M.Tape);
}

/** Half the width and depth of a stocking, and how far forward it sits, `t` of the way from knee to ankle. */
const SOCK = {
  wide: [[-0.4, 2.1], [-0.12, 2.02], [0.04, 2.06], [0.16, 1.88], [0.42, 1.98], [0.72, 1.62], [0.86, 1.36], [0.94, 1.08], [1.08, 0.9]],
  deep: [[-0.4, 2.1], [-0.12, 2.1], [0.03, 2.2], [0.17, 1.92], [0.42, 1.98], [0.72, 1.58], [0.86, 1.36], [0.94, 1.1], [1.08, 0.9]],
  fore: [[-0.4, 0], [-0.1, 0.32], [0.05, 0.5], [0.2, 0.36], [0.42, 0.12], [0.72, 0.14], [1, 0]],
} as const;

/** A thick knitted sock over a knee cup and a shin pad, from under the shorts down into the skate. */
export function weaveSock(w: Weave, thigh: P3, knee: P3, ankle: P3, toe: P3, sock: M = M.Jersey): void {
  const line = bent([thigh, knee, ankle], 1.5);
  const crook = line.bends[0]!;
  const shin = line.long - crook;
  const rows = w.rows(28);
  const [first, second] = [unit(sub(knee, thigh)), unit(sub(ankle, knee))];
  /** In front of the knee, whichever way it is bent. */
  const bend = Math.hypot(...sub(second, first));
  const ahead = square(toe, less(second));
  const cap = bend > 0.15 ? unit(sub(first, second)) : ahead;
  const rings: Ring[] = [];
  for (let y = 0; y <= rows; y++) {
    const d = -0.2 + (y / rows) * (line.long + 0.8);
    const [at, way] = line.at(Math.min(line.long - 1e-3, Math.max(0, d)));
    const t = (d - crook) / shin;
    const front = square(mix(cap, ahead, Math.max(0, Math.min(1, t * 3 + 0.3))), less(way));
    const over = d > line.long ? d - line.long : d < 0 ? d : 0;
    rings.push({ at: along(at, [front, read(SOCK.fore, t)], [way, over]), front, up: less(way), a: read(SOCK.wide, t), b: read(SOCK.deep, t), power: 2.25, v: Math.max(0, Math.min(1, (t + 0.4) / 1.45)) });
  }
  w.loft(rings, {
    around: 26, m: sock, area: Gear.sock,
    bump: (x, y) => {
      const t = rings[y]!.v! * 1.45 - 0.4;
      const a = (x - 0.5) * Math.PI * 2;
      // The hard edges of the shin pad show either side, and the sock bunches at the ankle and behind the knee.
      return 0.13 * (hump(a, 0.85, 0.25) + hump(a, -0.85, 0.25)) * hump(t, 0.45, 0.3) + 0.1 * hump(t, 0.93, 0.08) * Math.sin(t * 75 + a) + 0.14 * bend * hump(Math.abs(a), Math.PI, 0.9) * hump(t, 0, 0.1) * Math.cos(t * 60);
    },
  });
}

// ---- Skates ----

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const join = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const egg = (p: P3, at: P3, size: P3): number => {
  const [x, y, z] = [(p[0] - at[0]) / size[0], (p[1] - at[1]) / size[1], (p[2] - at[2]) / size[2]];
  const n = Math.hypot(x, y, z);
  return n < 1e-6 ? -Math.min(...size) : (n * (n - 1)) / Math.hypot(x / size[0], y / size[1], z / size[2]);
};
const rod = (p: P3, a: P3, b: P3, ra: number, rb: number): number => {
  const way = sub(b, a);
  const off = sub(p, a);
  const t = Math.max(0, Math.min(1, (off[0] * way[0] + off[1] * way[1] + off[2] * way[2]) / (way[0] ** 2 + way[1] ** 2 + way[2] ** 2)));
  return Math.hypot(off[0] - way[0] * t, off[1] - way[1] * t, off[2] - way[2] * t) - ra - (rb - ra) * t;
};

/** The outside of a boot: along the foot, across it, and up. */
function last(p: P3): number {
  let d = join(egg(p, [-1.55, 0, -0.05], [1.32, 1.18, 1.5]), rod(p, [-1.4, 0, -0.3], [2.2, 0, -0.45], 1.12, 1), 0.7);
  d = join(d, egg(p, [2.65, 0, -0.42], [1.4, 1.2, 0.98]), 0.3);
  d = join(d, rod(p, [1.35, 0, 0.1], [-0.35, 0, 2.2], 0.92, 1.05), 0.9);
  d = join(d, rod(p, [-1.05, 0, 0.6], [-0.95, 0, 3.7], 1.2, 1.42), 0.8);
  // Padded either side of the ankle, and a guard up the back.
  d = join(d, egg(p, [-0.95, 0, 2.55], [1.25, 1.62, 0.95]), 0.6);
  d = join(d, rod(p, [-2, 0, 2.2], [-2.5, 0, 4.7], 0.62, 0.36), 0.7);
  return Math.max(d, -1.28 - p[2]);
}

const BOOT = { around: 32, down: 26 } as const;
/** Rays from a line that runs down the leg and turns along the foot. */
const boot = once(() => {
  const { around, down } = BOOT;
  const spots: P3[][] = [];
  for (let y = 0; y <= down; y++) {
    const t = y / down;
    // Down the ankle, round the heel, along the foot, and over the toe.
    const [a, b, c] = [Math.min(1, t / 0.3), smooth(0.24, 0.62, t), Math.max(0, (t - 0.55) / 0.25)];
    const middle: P3 = c > 0 ? [Math.min(2.7, 0.35 + c * 2.35), 0, -0.3] : mix(mix([-0.95, 0, 4.1], [-0.9, 0, 1.2], a), [0.35, 0, -0.3], b);
    const turn = (b * Math.PI) / 2;
    const over = Math.max(0, (t - 0.8) / 0.2) * (Math.PI / 2) * 0.999;
    spots.push(Array.from({ length: around + 1 }, (_, x) => {
      const q = (x / around) * Math.PI * 2 - Math.PI;
      const flat = Math.cos(over);
      const [front, side] = [Math.cos(q) * flat, -Math.sin(q) * flat];
      const ray: P3 = [Math.cos(turn) * front + Math.sin(turn) * Math.sin(over), side, Math.sin(turn) * front - Math.cos(turn) * Math.sin(over)];
      let far = 0.2;
      for (let i = 0; i < 40; i++) {
        const d = last(along(middle, [ray, far]));
        far -= d * 0.8;
        if (Math.abs(d) < 0.004) break;
      }
      return along(middle, [ray, far]);
    }));
  }
  paintBoot(spots);
  return spots;
});

/** Laces over a tongue, a hard toe cap, eyelets, and the maker's name on the side. */
function paintBoot(spots: P3[][]): void {
  const { around, down } = BOOT;
  paintGear(Gear.boot, (u, v) => {
    const [gx, gy] = [u * around, v * down];
    const [x, y] = [Math.min(around - 1, Math.floor(gx)), Math.min(down - 1, Math.floor(gy))];
    const [t, r, h] = mix(mix(spots[y]![x]!, spots[y]![x + 1]!, gx - x), mix(spots[y + 1]![x]!, spots[y + 1]![x + 1]!, gx - x), gy - y);
    const side = Math.abs(r);
    if (h < -1.12) return [M.White, 0.9];
    // Up the front, from the toe cap to the top.
    const throat = u > 0.3 && u < 0.7 && t > -0.6 && t < 1.95 && h > 0.15;
    if (throat && side < 0.78) {
      const up = (h - 0.4) * 1.55 + (1.9 - t) * 0.5;
      const at = up - Math.floor(up);
      const cross = Math.min(Math.abs(at - (r / 0.78 + 1) / 2), Math.abs(at - (1 - r / 0.78) / 2));
      if (h < 3.5 && cross < 0.17) return [M.White, 1 - cross];
      return side > 0.66 ? [0, 0.55] : [M.Tape, h > 3.3 ? 2 : 1.5];
    }
    if (throat && side < 0.98) return Math.abs((h * 1.55 + (1.9 - t) * 0.5) % 1 - 0.5) < 0.2 ? [M.Steel, 1] : [0, 1.25];
    // The toe cap is a separate shiny piece.
    if (t > 2.05) return [M.Tape, t < 2.2 ? 0.5 : 1.35];
    if (h > 3.55) return [M.Third, 0.92];
    if (t < -2.1 && h > 1.4) return [0, h > 2 && h < 2.2 ? 0.6 : 1.35];
    // Panels, a stripe along the side, and a heel cup.
    const stripe = side > 0.7 && h > -0.62 && h < -0.3 && t > -0.6;
    const flash = side > 0.6 && Math.abs(h - 0.4 - (t + 1.6) * 0.75) < 0.2 && t > -1.9 && t < 0.2;
    if (flash) return [M.White, 0.95];
    if (stripe) return [M.Steel, 0.8];
    const seam = Math.min(Math.abs(t + 0.35 - h * 0.28), Math.abs(h - 1.35 + t * 0.1), Math.abs(h + 0.9));
    return [0, (seam < 0.07 ? 0.55 : 1.1) + (t < -1.5 ? 0.25 : 0)];
  });
}

/** A boot on its white holder and steel runner. The middle of the foot is at the origin. */
const skate = solid((w) => {
  const spots = boot();
  const by = w.coarse < 1 ? 2 : 1;
  w.grid(BOOT.around / by + 1, BOOT.down / by + 1, (x, y) => spots[y * by]![x * by]!, M.Skate, (x, y) => [Gear.boot, (x * by) / BOOT.around, (y * by) / BOOT.down], true);
  // The tongue, folded forward over the laces, and the inside of the top.
  w.grid(7, 5, (x, y) => {
    const a = (x / 6 - 0.5) * 1.9;
    const [out, high] = [[1.02, 3.4], [1.12, 3.95], [1.25, 4.4], [1.5, 4.55], [1.72, 4.2]][y] as [number, number];
    return [-0.95 + Math.cos(a) * out, Math.sin(a) * (1.02 + y * 0.03), high - a * a * 0.14];
  }, M.Third, (x, y) => [Gear.plain, x / 6, y / 4], false, [1, 0, 1]);
  const top: Ring = { at: [-0.95, 0, 4], front: X, up: Z, a: 1.32, b: 1.34 };
  w.lining(top, less(Z), Gear.plain);
  const holder: [number, number, number][] = [[-2.75, -1.75, -1.2], [-2.6, -2.32, -1.15], [-1.9, -2.4, -1.15], [-1.35, -2.4, -1.25], [-0.95, -2.38, -1.8], [0.9, -2.38, -1.82], [1.4, -2.4, -1.3], [2.3, -2.4, -1.15], [3, -2.3, -1.2], [3.3, -1.85, -1.35]];
  w.slab(ORIGIN, X, Z, 0.36, M.White, Gear.holder, holder);
  const steel: [number, number, number][] = [[-3.25, -2.35, -2.2], [-3, -2.72, -2.2], [-2.2, -2.9, -2.2], [0, -2.95, -2.2], [2.4, -2.92, -2.2], [3.4, -2.75, -2.2], [3.95, -2.35, -2]];
  w.slab(ORIGIN, X, Z, 0.17, M.Steel, Gear.plain, steel);
});
export const weaveBoot = (w: Weave, foot: P3, toe: P3, up: P3): void => w.stamp(skate(w), foot, toe, cross(up, toe), up);

/** A plain leather shoe, for people who are not skating. */
const shoe = solid((w) => {
  w.bar([-1.1, 0, 0.1], [2.2, 0, -0.3], 1.35, 1.05, M.Skate, Gear.plain, { front: Z, flat: 0.95, around: 14 });
  w.slab([0, 0, -1.2], X, Z, 1.15, M.Tape, Gear.plain, [[-2.2, 0, 0.35], [-1, 0, 0.4], [-0.9, 0.12, 0.4], [0.2, 0.05, 0.4], [3, 0, 0.35]]);
});
export const weaveShoe = (w: Weave, foot: P3, toe: P3): void => w.stamp(shoe(w), foot, toe, cross(Z, toe), Z);

// ---- Hands ----

/** A leather pillow from one point to another, `half` wide across `side`. */
function pillow(w: Weave, a: P3, b: P3, half: number, thick: number, out: P3, m: M = M.Glove, area: Area = Gear.roll): void {
  const way = unit(sub(b, a));
  const front = square(out, less(way));
  const ring = (t: number, k: number): Ring => ({ at: mix(a, b, t), front, up: less(way), a: Math.max(1e-6, half * k), b: Math.max(1e-6, thick * k), power: 2.7, v: t });
  w.loft([ring(0, 0), ring(0.03, 0.72), ring(0.2, 1), ring(0.8, 1), ring(0.97, 0.72), ring(1, 0)], { around: 8, m, area });
}

/**
 * A glove closed round a shaft that runs along y: x is back towards the wrist,
 * and z out of the back of the hand. Two rows of pads cover the back of the
 * hand, and each finger is three rolls curling round to the palm.
 */
const grip = solid((w) => {
  w.bar([2.1, 0, 0.1], [0.2, 0, 0.15], 1.35, 1.5, M.Glove, Gear.back, { front: Z, flat: 0.8, power: 3, around: 12 });
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.93;
    // The outside fingers are a little shorter.
    const short = i === 0 || i === 3 ? 0.12 : 0;
    const line: P3[] = [[2.55, y * 0.86, 1.02], [1.62, y * 0.92, 1.42], [0.68, y, 1.5], [-0.28 + short, y, 1.32], [-1.02 + short, y, 0.62], [-1.08 + short, y * 0.97, -0.35]];
    const thick = [0.5, 0.54, 0.56, 0.54, 0.5];
    for (let j = 0; j < 5; j++) pillow(w, line[j]!, line[j + 1]!, 0.5, thick[j]!, [j > 3 ? -1 : j > 2 ? -0.7 : 0.1, 0, j > 3 ? 0 : 1]);
  }
  // The thumb, stiff and padded, along the shaft on the other side.
  pillow(w, [1.7, -1.35, -0.55], [0.65, -0.55, -1.12], 0.6, 0.58, [0, 0, -1]);
  pillow(w, [0.75, -0.6, -1.08], [-0.55, 0.55, -1.06], 0.56, 0.52, [-0.2, 0, -1]);
});
/** A closed hand with nothing in it: x is out from the wrist, z up out of the back, and the thumb is towards -y. */
const closed = solid((w) => {
  w.bar([-0.75, 0, 0], [0.35, 0, 0], 0.8, 0.95, M.Skin, Gear.skin, { front: Z, flat: 0.86, power: 2.8, around: 14 });
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.46;
    const reach = [0.98, 1.06, 1.02, 0.9][i]!;
    pillow(w, [0.3, y, 0.42], [reach, y, 0.36], 0.26, 0.27, Z, M.Skin, Gear.skin);
    pillow(w, [reach + 0.02, y, 0.46], [reach - 0.02, y, -0.42], 0.25, 0.26, X, M.Skin, Gear.skin);
    pillow(w, [reach, y, -0.42], [0.35, y, -0.46], 0.24, 0.24, less(Z), M.Skin, Gear.skin);
  }
  pillow(w, [-0.35, -0.72, -0.05], [0.55, -0.82, -0.3], 0.28, 0.3, [0, -1, 0], M.Skin, Gear.skin);
  pillow(w, [0.5, -0.8, -0.3], [1.12, -0.1, -0.5], 0.25, 0.26, [0.7, -0.7, 0], M.Skin, Gear.skin);
});

/** Any hand: bare, or gloved when `m` is `M.Glove`. */
export function weaveFist(w: Weave, hand: P3, elbow: P3, size: number, m: M): void {
  const out = unit(sub(hand, elbow));
  const inward = -Math.sign(hand[1] || 1);
  const over = square(Math.abs(out[2]) > 0.8 ? [-0.4, -inward, 0.2] : [0.1, -inward * 0.45, 1], out);
  // The thumb goes on the inside.
  const side = cross(over, out);
  const way = side[1] * inward > 0 ? less(side) : side;
  w.stamp(closed(w), hand, out, way, over, size, [M.Skin, m]);
}

/** A glove's flared cuff, with the maker's name on it, from part of the way down the forearm. */
export function weaveCuff(w: Weave, elbow: P3, hand: P3, back: P3): void {
  const up = unit(sub(elbow, hand));
  const front = square(back, up);
  const keys = [[0.6, 2.32], [0.64, 2.4], [0.78, 2.12], [0.86, 1.82], [0.93, 1.66], [0.98, 1.4]] as const;
  const rings = keys.map(([t, r], i): Ring => ({ at: mix(elbow, hand, t), front, up, a: r, b: r * 0.86, power: 3, v: i / (keys.length - 1) }));
  w.loft(rings, { around: 24, m: M.Glove, area: Gear.cuff, bump: (x, y) => (y < 4 ? 0.07 * Math.abs(Math.sin(x * Math.PI * 4)) : 0) });
  w.lining(rings[0]!, less(up), Gear.plain);
}

/** A glove holding a stick. */
export function weaveGrip(w: Weave, hand: P3, elbow: P3, shaft: P3): void {
  const wrist = square(sub(elbow, hand), shaft);
  const side = cross(shaft, wrist);
  w.stamp(grip(w), hand, wrist, shaft, side);
  weaveCuff(w, elbow, hand, side);
}

// ---- Sticks ----

/** Along the shaft from the butt, up the blade, and out of its front. `butt` is where the shaft starts. */
export function weaveStick(w: Weave, butt: P3, heel: P3, dir: P3, blade: P3, tall: P3, face: P3, long: number): void {
  const up = less(dir);
  const reach = Math.hypot(...sub(heel, butt));
  const shaft = (t: number, v: number): Ring => ({ at: along(butt, [dir, t]), front: face, up, a: 0.56, b: 0.4, power: 5, v });
  w.loft([shaft(-0.2, 0), ...[0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => shaft(reach * t, t)), shaft(reach - 1.5, 1)], { around: 12, m: M.Wood, area: Gear.shaft });
  // A knob of tape on the end.
  w.bar(along(butt, [dir, -0.75]), along(butt, [dir, -0.1]), 0.74, 0.7, M.White, Gear.plain, { front: face, around: 12 });
  // The hosel bends into the blade, which curves a little towards the front and is rounded at the toe.
  const curve = (t: number): number => t * t * 0.95;
  const low = -0.5;
  const line = [0, 0.06, 0.14, 0.24, 0.36, 0.48, 0.6, 0.72, 0.82, 0.9, 0.95, 0.985, 1.01].map((t) => {
    const end = Math.max(0, t - 0.8) / 0.21;
    const high = 0.95 + 0.42 * Math.max(0, 1 - t / 0.16) ** 2 + 0.12 * t - 0.95 * end ** 3;
    return [t * long, low + 0.55 * end ** 3, high] as const;
  });
  w.slab(along(heel, [blade, -0.35]), blade, tall, 0.2, M.Wood, Gear.blade, line, (t) => curve(t / long));
  const [from, to] = [along(butt, [dir, reach - 1.6]), along(heel, [blade, 0.15], [tall, 0.3])];
  w.loft([0, 0.35, 0.7, 1].map((t): Ring => ({ at: mix(from, to, t), front: face, up: unit(mix(less(dir), sub(from, to), t)), a: 0.56 + t * 0.3, b: 0.4 - t * 0.18, power: 4 })), { around: 12, m: M.Wood, area: Gear.plain });
}

/** Makes sure that sculpted things have painted their part of the gear picture. */
export function paintEverything(): Uint8Array {
  boot();
  return gearPicture();
}
