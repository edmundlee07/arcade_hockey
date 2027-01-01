import { atOnce } from './slowly';
import type { Kit } from '../data/teams';
import { grain, line, MAKER, smooth, words } from './fabric';
import { hump, less, paintEverything, solid, weaveGrip } from './gear';
import { along, cross, M, mix, sub, unit } from './mold';
import type { P3 } from './mold';
import { rgb } from './palette';
import { Gear, GEAR, square } from './weave';
import type { Area, Ring, Weave } from './weave';

/**
 * What a goalie wears that nobody else does: leg pads, a blocker, a catching
 * glove and a wide stick. The shapes are the same for everybody. The paint is
 * not: every team has had its own set made, in the bottom half of its gear
 * picture (see fabric.ts for the top half).
 */

// ---- Leg pads and the blocker ----

/** How much of the picture, either side of the middle, is the flat front. The rest goes round the edges. */
const FRONT = 0.4;
/** Places from the middle of the front (0) to its edge (1), closest together at the edge, where it turns. */
const STEPS = [0, 0.16, 0.32, 0.47, 0.6, 0.71, 0.8, 0.88, 0.94, 0.975, 1] as const;

/** A flat board with crisp edges: a leg pad or a blocker. `o` is -1 to 1 across its front and `t` 0 to 1 down it. */
interface Panel {
  top: P3; toe: P3; face: P3; rows: number; area: Area;
  half: (t: number) => number;
  deep: number;
  /** How far forward the middle of it is. */
  out: (t: number) => number;
  /** How much the corners are rounded off, at the top and at the bottom. */
  round: readonly [number, number];
  /** Rolls, breaks and seams on the front. `o` grows towards the right side of the picture. */
  relief: (o: number, t: number) => number;
}
function panel(w: Weave, { top, toe, face, rows, area, half, deep, out, round, relief }: Panel): void {
  const up = unit(sub(top, toe));
  const front = square(face, up);
  const side = cross(front, up);
  const long = Math.hypot(...sub(top, toe));
  // Round the back from one side to the other: across the front, down the wall, and in behind.
  const steps = w.coarse < 1 ? STEPS.filter((_, i) => !(i % 2)) : STEPS;
  const half1 = [...steps.map((e) => [e * FRONT, e, 0] as const), [0.42, 1.015, 0.34], [0.445, 1.015, 0.7], [0.47, 0.985, 1], [0.485, 0.8, 1.04], [0.5, 0, 1.04]] as const;
  const cols = [...[...half1].reverse().slice(0, -1).map(([u, a, d]) => [0.5 - u, -a, d] as const), ...half1.map(([u, a, d]) => [0.5 + u, a, d] as const)];
  const corner = 0.42;
  const spot = (x: number, y: number): P3 => {
    const [, o, back] = cols[x]!;
    const t = Math.max(0, Math.min(1, (y - 2) / rows));
    // Two rows at each end close it off.
    const shut = y === 0 || y === rows + 4 ? 0 : y === 1 || y === rows + 3 ? 0.86 : 1;
    const e = Math.max(0, (Math.abs(o) - 0.9) / 0.1);
    const turn = back ? corner : corner * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, e) ** 2)));
    const ends = 0.35 * (Math.max(0, 1 - t / 0.03) ** 2 + Math.max(0, 1 - (1 - t) / 0.03) ** 2);
    const d = -turn - back * (deep - corner) + (back ? 0 : relief(o, t) * (1 - e)) - (back ? 0 : ends);
    const cut = Math.abs(o) ** 5 * (round[0] * Math.max(0, 1 - t / 0.12) ** 2 - round[1] * Math.max(0, 1 - (1 - t) / 0.12) ** 2);
    const middle = shut < 1 ? -0.55 * deep : 0;
    return along(mix(top, toe, t), [front, out(t) + (shut < 1 ? middle + (d - middle) * shut : d)], [side, o * half(t) * shut], [up, -cut + (y < 2 ? 0.12 * (1 - shut) : y > rows + 2 ? -0.12 * (1 - shut) : 0) * long * 0.05]);
  };
  w.grid(cols.length, rows + 5, spot, M.Pad, (x, y) => [area, cols[x]![0], Math.max(0, Math.min(1, (y - 2) / rows))], true);
}

/** A tall leg pad: flat in front, broken at the knee and over the skate, with a block and a wing behind it. */
export function weavePad(w: Weave, top: P3, toe: P3, face: P3, side: number): void {
  const up = unit(sub(top, toe));
  const front = square(face, up);
  const out = (t: number): number => 0.75 + 1.75 * smooth(0.76, 1, t) + 0.8 * smooth(0.3, 0, t) - 0.2 * hump(t, 0.55, 0.2);
  panel(w, {
    top, toe, face, rows: 40, area: side > 0 ? Gear.padRight : Gear.padLeft, deep: 2, out, round: [0.85, 0.7],
    half: (t) => 3.32 - 0.22 * smooth(0.2, 0, t) - 0.14 * hump(t, 0.7, 0.12) + 0.1 * smooth(0.82, 0.95, t),
    relief: (x, t) => {
      const o = -side * x;
      // Breaks above and below the knee, one over the skate, and a stiff roll down the outside.
      const breaks = -0.34 * (hump(t, 0.27, 0.011) + hump(t, 0.38, 0.011) + hump(t, 0.8, 0.012));
      const knee = 0.2 * hump(t, 0.325, 0.045) + 0.1 * hump(t, 0.2, 0.08);
      return breaks + knee + 0.2 * smooth(0.6, 0.68, o) - 0.12 * hump(o, 0.6, 0.03) + 0.12 * hump(x, 0, 0.6) * (1 - smooth(0.76, 0.84, t));
    },
  });
  // Behind it: a stack that the knee lands on, a wing round the calf, and straps with buckles.
  const outside = along([0, 0, 0], [cross(front, up), -side]);
  const block = (t: number, long: number, off: number, back: number, a: number, b: number, m: M): void => {
    const at = along(mix(top, toe, t), [front, -back], [outside, off]);
    const ring = (h: number, k: number): Ring => ({ at: along(at, [up, h * long]), front, up, a: a * k, b: b * k, power: 4 });
    w.loft([ring(0.5, 1e-3), ring(0.5, 0.8), ring(0.42, 1), ring(-0.42, 1), ring(-0.5, 0.8), ring(-0.5, 1e-3)], { around: 16, m, area: Gear.plain });
  };
  block(0.36, 2.9, -2.3, 2, 0.85, 1.25, M.Glove);
  block(0.36, 0.5, -2.3, 2, 0.88, 1.3, M.White);
  block(0.6, 5.2, 2.75, 1.9, 0.32, 1.5, M.Pad);
  block(0.6, 5.2, -2.75, 1.7, 0.28, 1.2, M.Pad);
  for (const t of [0.46, 0.6, 0.74]) {
    const at = along(mix(top, toe, t), [front, -1.7]);
    w.loft([0.2, -0.2].map((h): Ring => ({ at: along(at, [up, h]), front, up, a: 2.65, b: 1.9, power: 2.4 })), { around: 16, m: M.Tape, area: Gear.plain });
    w.bar(along(at, [outside, 2.6], [up, 0.3], [front, -0.5]), along(at, [outside, 2.6], [up, -0.3], [front, -0.5]), 0.3, 0.3, M.Steel, Gear.plain, { around: 8 });
  }
}

/** A board strapped to the back of the stick hand, bent forward at the top, with a guard over the fingers. */
export function weaveBlocker(w: Weave, hand: P3, elbow: P3, shaft: P3): void {
  const face = unit([1, 0.12, 0.1]);
  // Tipped a little, the way the arm hangs.
  const over = square([0, 0, 1], face);
  const up = unit(along(over, [cross(over, face), -0.1]));
  const side = cross(face, up);
  const [top, toe] = [along(hand, [up, 5.3]), along(hand, [up, -5])];
  panel(w, {
    top, toe, face, rows: 22, area: Gear.board, deep: 1.15, round: [0.8, 0.65],
    out: (t) => 2.05 + 1 * smooth(0.38, 0, t) + 0.2 * smooth(0.75, 1, t),
    half: (t) => 2.9 - 0.12 * smooth(0.12, 0, t) - 0.12 * smooth(0.6, 1, t),
    relief: (x, t) => -0.2 * hump(t, 0.32, 0.018) + 0.16 * smooth(0.58, 0.68, -x) - 0.1 * hump(-x, 0.58, 0.03) + 0.1 * hump(x, 0, 0.7),
  });
  // A roll down the inside covers the thumb, and another the first finger.
  const inside = along(hand, [face, 1.05], [side, 2.35]);
  w.bar(along(inside, [up, 2.2]), along(inside, [up, -1.4]), 0.8, 0.72, M.Pad, Gear.plain, { front: face, around: 14, power: 3 });
  w.bar(along(inside, [up, -1.9]), along(inside, [up, -3.6], [side, -0.4]), 0.72, 0.6, M.Glove, Gear.plain, { front: face, around: 14, power: 3 });
  weaveGrip(w, hand, elbow, shaft);
}

// ---- The catching glove ----

/** Half the height of the picture of the open glove, and where its pocket is. The thumb is towards +y and the fingers up. */
const OPEN = 5;
const POCKET = { y: 0.55, z: 1.15 } as const;
/** How far out the rim is, all the way round from the top towards the thumb. */
const RIM = [4.5, 4.15, 4.6, 3.75, 2.95, 3.05, 3.75, 4.5, 4.3, 3.95, 4.4, 4.95] as const;
const rimAt = (a: number): number => {
  const at = ((a / (Math.PI * 2) + 1) % 1) * RIM.length;
  const i = Math.floor(at);
  const [p, q, r, s] = [-1, 0, 1, 2].map((k) => RIM[(i + k + RIM.length) % RIM.length]!) as [number, number, number, number];
  const t = at - i;
  return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
};
/** From the middle of the palm out to the rim: how far out, and how far forward. */
const BOWL = [[0, -1.35], [0.2, -1.3], [0.38, -1.1], [0.54, -0.72], [0.67, -0.15], [0.77, 0.5], [0.84, 1.02], [0.89, 1.32], [0.94, 1.4], [0.985, 1.2], [1.01, 0.75], [1, 0.2]] as const;
const BEHIND = [[1, 0.2], [0.99, -0.5], [0.95, -1.3], [0.84, -2.1], [0.62, -2.6], [0.3, -2.85], [0, -2.9]] as const;

/** The glove itself, cupped as if to catch: the picture is laid flat over the front, and another over the back. */
const mitt = solid((w) => {
  const around = w.coarse < 1 ? 32 : 48;
  const spot = (x: number, [k, f]: readonly [number, number], back: boolean): P3 => {
    const a = (x / around) * Math.PI * 2;
    const far = rimAt(a) * k;
    const [y, z] = [Math.sin(a) * far, Math.cos(a) * far];
    // Folded up the middle, so that the fingers and the thumb come forward, and deepest under the web.
    const fold = 0.095 * (y - 0.35) ** 2 * (y > 0.35 ? 1.3 : 1);
    const deep = back ? 0 : -0.9 * Math.exp(-(((y - POCKET.y) / 1.7) ** 2 + ((z - POCKET.z) / 2) ** 2));
    // The web dips between the thumb and the fingers, and the heel is flatter.
    const web = -1.15 * hump(a > Math.PI ? a - Math.PI * 2 : a, 0.35, 0.4) * smooth(0.6, 1, k);
    const heel = -0.55 * smooth(-2, -3.6, z) * smooth(0.6, 1, k);
    // Every finger is a roll of its own.
    const rolls = y < -0.6 && !back ? 0.09 * Math.cos((z + 0.4) * 4.1) * smooth(0.55, 0.8, k) * smooth(1.02, 0.95, k) : 0;
    return [f + fold + deep + web + heel + rolls, y, z];
  };
  const flat = (a: Area, across: number) => (p: P3): readonly [Area, number, number] => [a, 0.5 - p[1] / across, 0.5 - p[2] / across];
  const [front, rear] = [flat(Gear.mitt, OPEN * 2), flat(Gear.mittBack, OPEN * 2)];
  w.grid(around + 1, BOWL.length, (x, y) => spot(x, y ? BOWL[y]! : [1e-3, BOWL[0][1]], false), M.Pad, (x, y) => front(spot(x, BOWL[y]!, false)), true, [1, 0, 0]);
  w.grid(around + 1, BEHIND.length, (x, y) => spot(x, y < BEHIND.length - 1 ? BEHIND[y]! : [1e-3, -2.9], true), M.Pad, (x, y) => rear(spot(x, BEHIND[y]!, true)), true, [-1, 0, 0]);
  // A strap across the back of the hand.
  w.bar([-3, -2.6, 0.2], [-3, 1.2, -0.1], 0.62, 0.62, M.Glove, Gear.plain, { front: [1, 0, 0], flat: 0.7, power: 3, around: 12 });
});
export function weaveMitt(w: Weave, hand: P3, elbow: P3): void {
  const arm = unit(sub(elbow, hand));
  // It opens towards the play, with the thumb up a little, as if to shake hands.
  const face = unit([1, -hand[1] * 0.012, 0.1]);
  const over = square([0, 0, 1], face);
  const up = unit(along(over, [cross(over, face), -0.3]));
  const side = cross(up, face);
  w.stamp(mitt(w), hand, face, side, up);
  // The cuff is one stiff panel, flat to the front, from under the thumb to halfway up the forearm.
  // An arm straight behind it must not come through into the pocket.
  const behind = Math.max(0, -(arm[0] * face[0] + arm[1] * face[1] + arm[2] * face[2]));
  const heel = along(hand, [up, -2.4], [side, 1.9], [face, -1.75 - behind * 1.9]);
  const far = along(hand, [arm, 7.4], [face, 0.2]);
  const way = unit(sub(heel, far));
  const long = Math.hypot(...sub(heel, far));
  const front = square(face, way);
  const ring = (d: number, a: number, b: number, v: number): Ring => ({ at: along(heel, [way, -d]), front, up: less(way), a, b, power: 5, v });
  const rings = [ring(long, 3.05, 1.95, 0), ring(long - 0.35, 3.15, 2, 0.05), ring(long * 0.7, 2.95, 1.75, 0.36), ring(long * 0.36, 2.75, 1.45, 0.68), ring(0, 2.4, 0.95, 0.94), ring(-0.6, 1.7, 0.6, 1)];
  w.loft(rings, { around: 32, m: M.Pad, area: Gear.mittCuff, spread: faced(0.17, 0.36) });
  w.lining({ ...rings[0]!, b: 1.8 }, way, Gear.plain);
}
/** Gives the front of a flat thing more of the picture: `half` is how much of the way round it the front is, either side of the middle. */
const faced = (half: number, share: number) => (x: number): number => {
  const d = Math.abs(x - 0.5);
  return 0.5 + Math.sign(x - 0.5) * (d < half ? (d / half) * share : share + ((d - half) / (0.5 - half)) * (0.5 - share));
};

// ---- The stick ----

/** A shaft, a wide paddle with sloping shoulders, and a tall curved blade, all in one plane. */
export function weaveBigStick(w: Weave, butt: P3, top: P3, heel: P3, dir: P3, flat: P3, face: P3): void {
  const up = less(dir);
  const ring = (at: P3, a: number, b: number, v: number): Ring => ({ at, front: face, up, a, b, power: 6, v });
  w.loft([0, 0.25, 0.5, 0.75, 1].map((t) => ring(mix(butt, top, t), 0.6, 0.44, t)), { around: 12, m: M.White, area: Gear.bigShaft });
  // A knob of tape on the end.
  w.bar(along(butt, [dir, -0.75]), along(butt, [dir, -0.1]), 0.86, 0.8, M.White, Gear.plain, { front: face, around: 14 });
  const [from, to] = [along(top, [dir, -1.2]), along(heel, [dir, 0.5])];
  const wide = (t: number): number => 0.6 + 0.62 * smooth(0.03, 0.17, t) + 0.12 * smooth(0.85, 1, t);
  w.loft([0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.35, 0.6, 0.8, 0.9, 1].map((t) => ring(mix(from, to, t), wide(t), 0.42 - t * 0.06, t)), { around: 20, m: M.White, area: Gear.paddle });
  // The blade: rounded at the heel and the toe, and curved to clear the puck.
  const blade = [[-1.3, 0.6, 1.5], [-1.15, 0, 2.05], [-0.8, -0.55, 2.35], [-0.2, -0.85, 2.4], [1, -0.9, 2.25], [2.4, -0.9, 2.1], [3.8, -0.9, 2], [5.2, -0.88, 1.92], [6.4, -0.8, 1.82], [7.2, -0.6, 1.62], [7.7, -0.3, 1.28], [7.95, 0.15, 0.8]] as const;
  w.slab(heel, flat, [0, 0, 1], 0.27, M.White, Gear.bigBlade, blade, (t) => -0.03 * Math.max(0, t - 0.6) ** 2);
}

/** Bars, clips and screws take their colour from the goalie's own picture. */
export const CAGE = Gear.cage;

// ---- Paint ----

/** What each colour of a set is: the main one, a darker or brighter one beside it, and what the rest is made of. */
interface Set3 { main: M; other: M; base: M | 0 }
/** Where the paint goes: -1 to 1 from the inside of the leg to the outside, and 0 to 1 down. A blocker is painted to match. */
type Design = (o: number, v: number, c: Set3, board: boolean) => M | 0;
interface Style { paint: Design; /** Something other than white. */ hide?: string; cage?: M; /** Where the maker's name goes: across, down, which way it runs, and its colour. */ name: readonly [o: number, v: number, turn: number, m: M | 'main']; ribs?: true }

/** A long blade of colour, sharp at both ends, from one place to another. */
const blade = (o: number, v: number, [ao, av]: readonly [number, number], [bo, bv]: readonly [number, number], wide: number): boolean => {
  const t = (v - av) / (bv - av);
  return t > 0 && t < 1 && Math.abs(o - ao - (bo - ao) * t) < wide * Math.min(1, t * 2.4, (1 - t) * 1.5);
};
const STYLES: Record<string, Style> = {
  // Brown leather and deer hair, as it was done sixty years ago.
  PRIVATEERS: {
    hide: '#a8642c', cage: M.Gold, ribs: true, name: [0.36, 0.9, 0, M.White],
    paint: (o, v, { main, base }) => (Math.abs(o) > 0.93 ? M.Tape : Math.abs(v - 0.66) < 0.016 || Math.abs(v - 0.71) < 0.016 ? main : base),
  },
  // Two hard slabs of colour, one down each side of a black edge.
  HOUNDS: {
    name: [0.79, 0.6, 1, M.Tape],
    paint: (o, v, { main, other, base }, board) => {
      const edge = board ? 0.45 - v * 0.9 : v < 0.31 ? -0.45 + v * 2.4 : 0.3 - (v - 0.31) * 0.75;
      return v > 0.955 && !board ? main : o < edge ? main : o < edge + 0.24 ? other : o > 0.955 ? main : base;
    },
  },
  // A long slab with racing edges, and another over the skate.
  MOTORS: {
    name: [0.73, 0.71, 1, M.Tape],
    paint: (o, v, { main, other, base }, board) => {
      const [from, to] = board ? [0.05, 0.93] : [0.045, 0.74];
      const at = (v - from) / (to - from);
      const [mid, wide] = [0.18 + at * 0.12, 0.3 - Math.max(0, at - 0.62) * 0.75];
      if (at > 0 && at < 1 && Math.abs(o - mid) < wide) return Math.abs(o - mid) > wide - 0.09 ? other : main;
      if (!board && v > 0.86 && v < 0.97 && Math.abs(o - 0.05 - (v - 0.9) * 2) < 0.6) return v < 0.876 ? other : main;
      return base;
    },
  },
  // Clean and white, with a few sharp feathers.
  OWLS: {
    name: [0.79, 0.44, 1, M.Tape],
    paint: (o, v, { main, other, base }, board) => {
      const near = board ? [0.62, 0.02, -0.72, 0.97] as const : [0.55, 0.02, -0.55, 0.6] as const;
      if (blade(o, v, [near[0], near[1]], [near[2], near[3]], 0.17)) return main;
      if (blade(o, v, [near[0] + 0.27, near[1] + 0.06], [near[2] + 0.4, near[3] - 0.03], 0.05)) return other;
      if (board) return o < -0.62 && v > 0.12 && v < 0.6 && o < -0.98 + v * 0.9 ? main : base;
      if (blade(o, v, [-0.9, 0.98], [0.5, 0.52], 0.34)) return main;
      if (blade(o, v, [-0.45, 0.97], [0.62, 0.56], 0.05)) return other;
      return v > 0.95 && o > -0.2 ? main : base;
    },
  },
  // Thin stripes swept back from the inside, the old Broadway way.
  PIGEONS: {
    name: [0.02, 0.2, 0, 'main'],
    paint: (o, v, { main, other, base }, board) => {
      const n = board ? 7 : 12;
      const at = (v + o * (board ? 0.1 : 0.045)) * n;
      const [row, part] = [Math.floor(at), at - Math.floor(at)];
      if (row < (board ? 3 : 3) || (!board && row === 9)) return Math.abs(o) > 0.965 ? main : base;
      if (o > 0.5 && part < 0.56) return row & 1 ? other : main;
      return part > 0.18 && part < 0.38 ? (row & 1 ? other : main) : base;
    },
  },
  // One broad band down the outside, and a cap over the top.
  BEAVERS: {
    name: [0.79, 0.48, 1, M.White],
    paint: (o, v, { main, other, base }, board) => (o > 0.61 ? main : o > 0.52 ? other : v < (board ? 0.1 : 0.05) - o * 0.02 || (!board && v > 0.945) ? main : !board && Math.abs(v - 0.86 - o * 0.03) < 0.012 ? other : base),
  },
};
const styleOf = (kit: Kit): Style => STYLES[kit.name] ?? STYLES.OWLS!;

const apart = (a: string, b: string): number => rgb(a).reduce((n, v, i) => n + Math.abs(v - rgb(b)[i]!), 0);
/** What a goalie's gloves and pads are made of: the strongest colour the team has, and white, or old leather. */
export function goalieColours(kit: Kit): { glove: string; pad: string } {
  const strong = (hex: string): number => Math.max(...rgb(hex)) - Math.min(...rgb(hex));
  // What everybody else has on their hands, unless there is something much brighter.
  const glove = [kit.gloves, kit.trim, kit.jersey, kit.third, kit.pants].reduce((best, one) => (strong(one) > strong(best) + 40 ? one : best));
  return { glove, pad: styleOf(kit).hide ?? '#f0f0ec' };
}
/** And one to go beside it, that shows up on white as well. */
function setFor(kit: Kit): Set3 {
  const { glove } = goalieColours(kit);
  const other = ([[M.Trim, kit.trim], [M.Jersey, kit.jersey], [M.Third, kit.third], [M.Pants, kit.pants]] as const).find(([, hex]) => apart(hex, glove) > 150 && apart(hex, '#f0f0ec') > 170);
  return { main: M.Glove, other: other?.[0] ?? M.Tape, base: 0 };
}

const sets = new Map<string, Uint8Array>();
/** The gear picture with a team's goalie equipment painted on the bottom half. */
export const gearFor = (kit: Kit): Uint8Array => atOnce(gearing(kit));
export function* gearing(kit: Kit): Generator<void, Uint8Array> {
  const key = [kit.name, kit.jersey].join();
  let made = sets.get(key);
  // The last ones used stay at the end of the list.
  if (made) {
    sets.delete(key);
    sets.set(key, made);
  } else {
    if (sets.size > 8) sets.delete(sets.keys().next().value!);
    made = paintEverything().slice();
    yield* outfit(made, kit);
    sets.set(key, made);
  }
  return made;
}

function* outfit(out: Uint8Array, kit: Kit): Generator<void, void> {
  const [style, set] = [styleOf(kit), setFor(kit)];
  const { main, other, base } = set;
  /** Colours first, then light. Where two colours meet there is a seam. */
  const paint = function* ({ x: left, y: top, w, h }: Area, role: (x: number, y: number) => M | 0, light: (x: number, y: number, m: M | 0) => number, seam = 0.74): Generator<void, void> {
    const roles = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      if (y % 16 === 0) yield;
      for (let x = 0; x < w; x++) roles[y * w + x] = role(x, y);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x === 0 && y % 10 === 0) yield;
      const m = roles[y * w + x]!;
      const edge = (x + 1 < w && roles[y * w + x + 1] !== m) || (y + 1 < h && roles[(y + 1) * w + x] !== m);
      const to = ((top + y) * GEAR.wide + left + x) * 2;
      out[to] = m;
      out[to + 1] = Math.max(0, Math.min(255, light(x, y, m) * (edge ? seam : 1) * 128));
    }
  };
  /** Letters with their middle at a place, turned by so many quarters. */
  const sew = ({ x: left, y: top, w, h }: Area, text: string, x: number, y: number, tall: number, squeeze: number, m: M, turn = 0): void => {
    const sheet = words(text, tall, squeeze);
    sheet.dots.forEach((on, i) => {
      if (!on) return;
      const [a, b] = [(i % sheet.w) - sheet.w / 2, Math.floor(i / sheet.w) - sheet.h / 2];
      const [px, py] = turn === 1 ? [x - b, y + a] : turn === -1 ? [x + b, y - a] : [x + a, y + b];
      if (px < 0 || py < 0 || px >= w || py >= h) return;
      out.set([m, 128], ((top + Math.floor(py)) * GEAR.wide + left + Math.floor(px)) * 2);
    });
  };
  const named = style.name[3] === 'main' ? main : style.name[3];
  /** Marks left by pucks: short dark streaks, never in the same place twice. */
  const scuffs = (seed: number, n: number, w: number, h: number): ((x: number, y: number) => number) => {
    const all = Array.from({ length: n }, (_, i) => {
      const r = (k: number): number => grain(seed + i * 3.7, k * 1.3 + seed);
      return { x: r(1) * w, y: r(2) * h, way: r(3) * 1.6 - 0.8, long: 3 + r(4) * 9, much: 0.1 + r(5) * 0.16 };
    });
    return (x, y) => {
      let k = 1;
      for (const s of all) {
        const [dx, dy] = [x - s.x, y - s.y];
        if (Math.abs(dx) < s.long && Math.abs(dy - dx * s.way) < 0.8) k *= 1 - s.much;
      }
      return k;
    };
  };

  for (const [a, side] of [[Gear.padRight, 1], [Gear.padLeft, -1]] as const) {
    const at = (x: number, y: number): readonly [number, number] => [(-side * (x / (a.w - 1) - 0.5)) / FRONT, y / (a.h - 1)];
    const worn = scuffs(side * 5 + 11, 20, a.w, a.h);
    yield* paint(a, (x, y) => {
      const [o, v] = at(x, y);
      // Round the edges the outermost colour carries on.
      return Math.abs(o) > 1.17 ? base : style.paint(Math.max(-0.99, Math.min(0.99, o)), v, set, false);
    }, (x, y) => {
      const [o, v] = at(x, y);
      if (Math.abs(o) > 1) return 0.93;
      const breaks = line(v, 0.27, 0.008, 0.5) * line(v, 0.38, 0.008, 0.5) * line(v, 0.8, 0.008, 0.5);
      // The knee is quilted, and stitched above and below every break.
      const quilt = v > 0.285 && v < 0.37 ? 1 - 0.13 * smooth(0.86, 1, Math.abs((((v - 0.285) / 0.0425) % 1) * 2 - 1)) : 1;
      const stitch = [0.258, 0.392, 0.788, 0.812].some((s) => Math.abs(v - s) < 0.0022) && x % 4 < 2 ? 0.74 : 1;
      const ribs = style.ribs && v > 0.03 && v < 0.97 ? 0.8 + 0.26 * Math.sqrt(Math.abs(Math.sin((o + 1) * Math.PI * 3.5))) : 1;
      const seams = style.ribs ? 1 : line(o, 0.6, 0.02, 0.3) * (v > 0.4 && v < 0.78 ? line(Math.abs(o + 0.2), 0.42, 0.016, 0.16) : 1);
      return breaks * quilt * stitch * ribs * seams * worn(x, y) * (1 - 0.05 * smooth(0.6, 1, v)) * (1 - grain(x, y) * 0.03);
    });
    const [o, v, turn] = style.name;
    sew(a, MAKER, a.w * (0.5 - side * o * FRONT), a.h * v, turn ? 15 : 16, turn ? 1.15 : 1.1, named, turn ? -side : 0);
  }

  // The blocker, from the same maker.
  const B = Gear.board;
  const boardAt = (x: number, y: number): readonly [number, number] => [-(x / (B.w - 1) - 0.5) / FRONT, y / (B.h - 1)];
  const worn = scuffs(31, 9, B.w, B.h);
  yield* paint(B, (x, y) => {
    const [o, v] = boardAt(x, y);
    return Math.abs(o) > 1.17 ? base : style.paint(Math.max(-0.99, Math.min(0.99, o)), v, set, true);
  }, (x, y) => {
    const [o, v] = boardAt(x, y);
    if (Math.abs(o) > 1) return 0.93;
    const edge = Math.min(1 - Math.abs(o), Math.min(v, 1 - v) * 3.6);
    const ribs = style.ribs ? 0.82 + 0.24 * Math.sqrt(Math.abs(Math.sin((o + 1) * Math.PI * 2.5))) : 1;
    return ribs * line(v, 0.32, 0.011, 0.4) * line(o, 0.58, 0.022, 0.25) * (Math.abs(edge - 0.07) < 0.012 && (x + y) % 4 < 2 ? 0.76 : 1) * worn(x, y) * (1 - grain(x, y) * 0.03);
  });
  if (style.name[2]) sew(B, MAKER, B.w * (0.5 - 0.79 * FRONT), B.h * 0.55, 13, 1.1, named, -1);
  else sew(B, MAKER, B.w * 0.5, B.h * 0.17, 15, 1.05, named);

  // The stick: a maker's name as long as the paddle on both sides, and a block of colour at the bottom.
  const P = Gear.paddle;
  const dark = kit.name === 'OWLS' || kit.name === 'BEAVERS' || kit.name === 'PIGEONS';
  yield* paint(P, (_, y) => {
    const v = y / P.h;
    const low = v > 0.9;
    return dark ? (v < 0.1 || v > 0.86 ? M.White : v < 0.125 || v > 0.835 ? other : main) : low || v < 0.13 ? main : v < 0.15 || v > 0.88 ? other : M.White;
  }, (x, y) => (1 - 0.03 * (x & 1)) * (y < 6 ? 0.92 : 1));
  // The picture starts at the back, so the two flat sides are at the quarters.
  const lettering = dark ? M.White : main;
  sew(P, MAKER, 40, P.h * 0.5, 17, 1.95, lettering, 1);
  for (const x of [-0.5, P.w - 0.5]) sew(P, MAKER, x, P.h * 0.5, 17, 1.95, lettering, 1);
  yield* paint(Gear.bigShaft, (_, y) => {
    const v = y / Gear.bigShaft.h;
    return v < 0.24 ? M.White : v < 0.27 ? M.Tape : v < 0.6 ? main : v < 0.63 ? other : M.White;
  }, (x, y, m) => (y / Gear.bigShaft.h < 0.24 ? ((y + (x >> 2)) % 7 < 1 ? 0.74 : 1) : m === main ? 1 + 0.1 * (((x + y * 2) >> 2) & 1) : 1));
  // A pale blade, scraped and marked by pucks, with white tape in the middle.
  const L = Gear.bigBlade;
  yield* paint(L, () => M.White, (x, y) => {
    const u = x / L.w;
    const tape = u > 0.34 && u < 0.93;
    const turn = (x + y * 0.24) % 8;
    const mark = grain(x >> 2, (y >> 1) + 7);
    return (tape ? (turn < 1 ? 0.76 : 0.97) : 0.9) * (tape && mark > 0.88 ? 0.55 + mark * 0.2 : mark > 0.95 ? 0.7 : 1) * (y > L.h * 0.8 ? 0.86 : 1);
  }, 1);
  yield* paint(Gear.cage, () => style.cage ?? M.White, () => 1, 1);

  // Inside the catching glove. Looking into it, the thumb is on the left.
  const G = Gear.mitt;
  const trap = (x: number, y: number): readonly [y: number, z: number, k: number, a: number] => {
    const [across, high] = [(0.5 - x / (G.w - 1)) * OPEN * 2, (0.5 - y / (G.h - 1)) * OPEN * 2];
    const a = Math.atan2(across, high);
    return [across, high, Math.hypot(across, high) / rimAt(a), a];
  };
  // The web: a T of leather with laces wound between its sides, from the rim down into the pocket.
  const web = (y: number, z: number): 'no' | 'edge' | 'bar' | 'lace' | 'hole' => {
    const lean = 0.3;
    const [s, t] = [(y - POCKET.y) * Math.cos(lean) - (z - 0.6) * Math.sin(lean), (y - POCKET.y) * Math.sin(lean) + (z - 0.6) * Math.cos(lean)];
    const wide = 1.15 + t * 0.2;
    if (t < 0 || t > 3.1 || Math.abs(s) > wide) return 'no';
    if (Math.abs(s) > wide - 0.17 || t < 0.17) return 'edge';
    if (Math.abs(s) < 0.2 || Math.abs(t - 2.15) < 0.24) return 'bar';
    const [p, q] = [((s * 2.6 + t * 2.6) % 1 + 1) % 1, ((s * 2.6 - t * 2.6) % 1 + 1) % 1];
    return p < 0.26 || q < 0.26 ? 'lace' : 'hole';
  };
  const stained = scuffs(47, 26, G.w, G.h);
  yield* paint(G, (x, y) => {
    const [across, high, k] = trap(x, y);
    if (k > 0.86) return k < 0.9 ? main : base;
    const w = web(across, high);
    if (w !== 'no') return w === 'hole' ? M.Tape : w === 'lace' ? (style.hide ? M.White : M.Steel) : w === 'bar' ? main : base;
    // A panel of colour behind the fingers.
    if (across < -1.9 && k > 0.62 && high > -2.6 && high < 2.8) return (across < -2.35 && Math.abs(high) < 2.2 ? main : base);
    return base;
  }, (x, y, m) => {
    const [across, high, k, a] = trap(x, y);
    // Laced all the way round the binding.
    if (k > 0.86) return k < 0.9 ? 1 : k < 0.955 && Math.abs(Math.sin(a * 24)) > 0.86 ? 0.55 : line(k, 0.955, 0.012, 0.3);
    if (m === M.Tape || web(across, high) !== 'no') return m === M.Tape ? 0.9 : 0.95;
    // Darker towards the bottom of the pocket, creased where it folds, and seams between the fingers.
    const deep = 0.7 + 0.3 * smooth(0.25, 0.8, k);
    const crease = line(across - 0.35 + Math.sin(high * 1.3) * 0.18, 0, 0.12, high < 1 ? 0.4 : 0) * line(high + across * 0.5 + 1.1, 0, 0.09, across < 0 ? 0.3 : 0) * line(high - across * 0.55 + 1.7, 0, 0.09, across > 0 ? 0.28 : 0);
    const fingers = across < -0.8 && k > 0.5 ? line(((high + 6.4) % 1.53) - 0.765, 0, 0.1, 0.3) : 1;
    return deep * crease * fingers * stained(x, y) * (1 - grain(x, y) * 0.05);
  });
  yield* paint(Gear.mittBack, (x, y) => (Math.hypot(x - 48, y - 48) < 24 ? main : base), (x, y) => (0.92 - grain(x, y) * 0.05) * line(Math.hypot(x - 48, y - 48), 36, 1.4, 0.3) * line((x + 200) % 14, 7, 1, 0.12));

  // Its cuff: a wedge of colour, a binding at the open end, and the name.
  const C = Gear.mittCuff;
  yield* paint(C, (x, y) => {
    const [o, v] = [(x / (C.w - 1) - 0.5) / 0.36, y / (C.h - 1)];
    if (v < 0.07) return main;
    if (v < 0.1) return other;
    if (Math.abs(o) > 1.05) return main;
    const cut = o * 0.62 + v - 0.92;
    return cut > 0 ? main : cut > -0.075 ? other : base;
  }, (x, y) => (Math.abs(y - 16) < 1 && x % 4 < 2 ? 0.78 : 1) * (1 - grain(x, y) * 0.03));
  sew(C, MAKER, C.w * 0.45, C.h * 0.36, 17, 1.1, style.hide ? M.White : M.Tape);
}
