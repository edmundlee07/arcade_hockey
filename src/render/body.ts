import { bulk, STICK } from '../data/tuning';

/**
 * The bodies of everybody in the arena, built from balls: how they stand,
 * skate, shoot, fall and fight, and everything they wear and hold.
 *
 * Bones and sticks keep their length and shape in every pose. Hands go to the
 * stick, never the other way round, so a shaft is always one straight line.
 */
export const Pose = { Stride: 0, Glide: 6, Windup: 7, Shoot: 8, Follow: 9, Burst: 10, Cheer: 11, Tumble: 12, Flat: 13, Kneel: 14, Stop: 15, Draw: 16, Pass: 17, Poke: 18, Rest: 19, Slump: 20, Fist: 21, Hug: 22, Stand: 23 } as const;
/** Ways of skating. `Free` has one hand on the stick, and `Left` and `Right` cross one skate over the other to turn. */
export const Gait = { Both: 0, Free: 1, Left: 2, Right: 3, Back: 4 } as const;
/** Close-up fighters: bare-headed and bare-handed. */
export const Brawl = { Guard: 0, Left: 1, Right: 2, Hurt: 3, Beaten: 4, Win: 5 } as const;
/** Winners with empty hands: at ease, holding the cup in front, holding it up, or with both arms in the air. */
export const Glory = { Easy: 0, Hold: 1, Lift: 2, Joy: 3 } as const;
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5, Tall: 6, Beaten: 7, Raise: 8, Slam: 9 } as const;

/** `Sweater` and `Face` are painted from a picture, and `Visor` is see-through. The rest are plain colours. */
export enum M { None, Jersey, Trim, Pants, Helmet, Skin, Glove, Wood, Skate, Steel, Pad, Tape, Hair, Sweater, Face, Third, White, Visor, Silver, Gold }
export const MATERIALS = 20;

export type P3 = readonly [f: number, r: number, up: number];
type Band = readonly [from: number, to: number, M];

/** Where the chest or head is, which way is up for it, how big it is, and how far it is turned to its left. */
export interface Frame { at: P3; up: readonly [f: number, up: number]; size: number; turn: number }
const frame = (at: P3, up: P3 = [0, 0, 1], size = 1, turn = 0): Frame => {
  const n = Math.hypot(up[0], up[2]);
  return { at, up: [up[0] / n, up[2] / n], size, turn };
};

/** Collects the balls of one pose: forward, right, up, radius and material. */
export class Mold {
  readonly balls: number[] = [];
  /** Gap between the balls of a limb. Smaller is smoother, for close-ups. */
  step = 0.45;
  /** Whether to add the parts only seen up close. */
  fine = false;
  chest: Frame = frame([0, 0, 25]);
  head: Frame = frame([0, 0, 34]);

  ball(at: P3, size: number, m: M): void {
    this.balls.push(at[0], at[1], at[2], size, m);
  }

  /** A row of balls from a to b. `bands` paints parts of it another material. */
  limb(a: P3, b: P3, ra: number, rb: number, m: M, ...bands: readonly Band[]): void {
    // Fat limbs look smooth with fewer balls than thin ones.
    const gap = Math.max(this.step * 1.55, Math.min(ra, rb) * this.step);
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / gap));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const stripe = bands.find(([from, to]) => t >= from && t <= to);
      this.ball(mix(a, b, t), ra + (rb - ra) * t + (stripe ? 0.15 : 0), stripe ? stripe[2] : m);
    }
  }
}

const mix = (a: P3, b: P3, t: number): P3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: P3, f: number, r: number, up: number): P3 => [a[0] + f, a[1] + r, a[2] + up];

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: P3): P3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** From a point, so far along each of some directions. */
const along = (at: P3, ...steps: readonly (readonly [P3, number])[]): P3 =>
  steps.reduce<P3>((p, [d, n]) => add(p, d[0] * n, d[1] * n, d[2] * n), at);

/** Stripes round an arm or a sock. */
const stripes = (s: Mold, from: number, to: number): Band[] => {
  if (!s.fine) return [[from, to, M.Trim]];
  const edge = (to - from) * 0.24;
  return [[from, from + edge, M.Third], [to - edge, to, M.Third], [from, to, M.Trim]];
};

/** Lengths of real bones and gear, in rink units. One is about five centimetres. */
export const THIGH = 8.2;
export const SHIN = 8.2;
const ARM = 8;
/** From the butt end of a stick to its heel, and from the heel to the toe. */
export const SHAFT = 25;
export const BLADE = 6.2;
/** The shaft meets the ice at 56 degrees with the blade flat, and never bends. */
export const LIE = 0.98;
/**
 * Players carry the puck on the side they shoot from, this far across from the
 * middle of the body. The body is what moves over: the puck stays straight ahead.
 */
export const CARRY = 5.5;
/** Size of skaters against the rink. */
export const BODY = 1.05;

/** Where a knee or an elbow is, between two ends, bending towards `pole`. Bones only stretch if they must. */
export function joint(a: P3, b: P3, la: number, lb: number, pole: P3): P3 {
  const way = sub(b, a);
  const d = Math.hypot(...way);
  if (d >= la + lb) return mix(a, b, la / (la + lb));
  const x = (d * d + la * la - lb * lb) / (2 * d);
  const to = unit(way);
  const off = pole[0] * to[0] + pole[1] * to[1] + pole[2] * to[2];
  return along(a, [to, x], [unit(along(pole, [to, -off])), Math.sqrt(Math.max(0, la * la - x * x))]);
}

/** One rigid stick. `tall` is up the blade, and `face` is out of its front. */
interface Stick { butt: P3; heel: P3; toe: P3; dir: P3; blade: P3; tall: P3; face: P3 }

/** A stick from its butt end, the way the shaft points, and roughly which way is up for the blade. */
export function stickAt(butt: P3, way: P3, over: P3 = [0, 0, 1]): Stick {
  const dir = unit(way);
  const off = over[0] * dir[0] + over[1] * dir[1] + over[2] * dir[2];
  const up = unit(along(over, [dir, -off]));
  const blade = along([0, 0, 0], [dir, Math.cos(LIE)], [up, Math.sin(LIE)]);
  const tall = along([0, 0, 0], [dir, -Math.sin(LIE)], [up, Math.cos(LIE)]);
  const heel = along(butt, [dir, SHAFT]);
  return { butt, heel, toe: along(heel, [blade, BLADE]), dir, blade, tall, face: cross(blade, tall) };
}

/** A stick with its blade flat on the ice behind the puck. `turn` is which way it points, from straight ahead to the right. */
function stickOnIce(turn: number, puck: P3): Stick {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const heel: P3 = [puck[0] - n * 3.4 - c * 3.2, puck[1] + c * 3.4 - n * 3.2, 0.95];
  const dir: P3 = [c * Math.cos(LIE), n * Math.cos(LIE), -Math.sin(LIE)];
  return stickAt(along(heel, [dir, -SHAFT]), dir);
}

/** A straight shaft, taped at the top, and a thin blade with a slight curve. */
function drawStick(s: Mold, k: Stick): void {
  const curve = (t: number, up: number): P3 => along(k.heel, [k.blade, BLADE * t], [k.tall, up], [k.face, t * t * 0.9]);
  if (!s.fine) {
    s.limb(k.butt, k.heel, 0.72, 0.72, M.Wood);
    s.limb(curve(0, 0), curve(1, 0), 0.95, 0.95, M.Tape);
    return;
  }
  // White tape with a knob, a maker's band, and black tape on most of the blade.
  s.ball(k.butt, 1, M.White);
  s.limb(k.butt, k.heel, 0.62, 0.62, M.Wood, [0, 0.26, M.White], [0.5, 0.515, M.Tape], [0.515, 0.66, M.Trim], [0.66, 0.675, M.Tape]);
  for (let t = 0; t <= 1.001; t += 0.055) {
    // Rounded off at the toe.
    const high = t > 0.93 ? 0.35 : 0.75;
    for (const up of [-0.5, 0.1, high]) s.ball(curve(t, up), 0.46, t < 0.14 || t > 0.9 ? M.Wood : M.Tape);
  }
}

/** Four fingers and a thumb, closed into a fist. `m` is a glove or bare skin. */
function fist(s: Mold, hand: P3, elbow: P3, size: number, m: M): void {
  const out = unit(sub(hand, elbow));
  const side = unit(cross(out, [0.2, 0, 1]));
  const over = cross(side, out);
  s.ball(hand, size * 0.9, m);
  for (let i = 0; i < 4; i++) {
    const across = (i - 1.5) * size * 0.43;
    s.ball(along(hand, [out, size * 0.55], [side, across], [over, size * 0.3]), size * 0.42, m);
    s.ball(along(hand, [out, size * 0.72], [side, across], [over, -size * 0.25]), size * 0.38, m);
  }
  s.ball(along(hand, [side, -Math.sign(hand[1] || 1) * size * 0.75], [over, size * 0.35]), size * 0.42, m);
}

/** A glove wrapped round a shaft: padded back, four rolled fingers side by side along it, and a thumb. */
function grip(s: Mold, hand: P3, elbow: P3, shaft: P3): void {
  const back = sub(elbow, hand);
  const off = back[0] * shaft[0] + back[1] * shaft[1] + back[2] * shaft[2];
  const wrist = unit(along(back, [shaft, -off]));
  const side = cross(shaft, wrist);
  s.ball(along(hand, [wrist, 0.9]), 1.9, M.Glove);
  for (let i = 0; i < 4; i++) {
    const at = along(hand, [shaft, (i - 1.5) * 1.05]);
    // Over the knuckles, down the front of the shaft and round underneath.
    const [knuckle, middle, tip] = [along(at, [wrist, 1], [side, 1]), along(at, [wrist, -0.5], [side, 1.2]), along(at, [wrist, -1.35], [side, 0.2])];
    s.limb(knuckle, middle, 0.95, 0.9, M.Glove);
    s.limb(middle, tip, 0.9, 0.8, M.Glove);
  }
  s.limb(along(hand, [wrist, 0.6], [side, -1.4], [shaft, -0.4]), along(hand, [wrist, -0.9], [side, -1.05], [shaft, 1]), 0.85, 0.75, M.Glove);
}

/** Shoulder to hand, with the elbow bending towards `pole`. Holds a stick if `shaft` says which way it runs. */
function arm(s: Mold, shoulder: P3, hand: P3, pole: P3, shaft?: P3): void {
  const elbow = joint(shoulder, hand, ARM, ARM, pole);
  // A loose sleeve over shoulder and elbow pads.
  s.limb(shoulder, elbow, 2.7, 2.3, M.Jersey);
  // Loose cloth hangs below the elbow.
  s.ball(add(elbow, 0, 0, -0.25), 2.45, M.Jersey);
  s.limb(elbow, mix(elbow, hand, 0.68), 2.3, 1.8, M.Jersey, ...stripes(s, 0.14, 0.62));
  if (!s.fine) {
    s.ball(hand, 2.35, M.Glove);
    return;
  }
  // The cuff of the glove, in two padded rolls with an edge.
  s.limb(mix(elbow, hand, 0.6), mix(elbow, hand, 0.63), 2.25, 2.25, M.Third);
  s.limb(mix(elbow, hand, 0.66), mix(elbow, hand, 0.78), 2.3, 2, M.Glove);
  s.limb(mix(elbow, hand, 0.8), mix(elbow, hand, 0.92), 1.75, 1.85, M.Glove);
  if (shaft) grip(s, hand, elbow, shaft);
  else fist(s, hand, elbow, 2.4, M.Glove);
}

/** A boot, holder and blade. `foot` is the middle of the boot, `toe` the way it points, and `up` towards the shin. */
function boot(s: Mold, foot: P3, toe: P3, up: P3): void {
  const at = (t: number, u: number, r = 0): P3 => along(foot, [toe, t], [up, u], [cross(up, toe), r]);
  s.limb(at(-1.9, 0), at(2.5, -0.3), 1.45, 1.15, M.Skate);
  s.limb(at(-1.5, 0.7), at(-1.25, 2.9), 1.6, 1.45, M.Skate);
  if (!s.fine) {
    s.limb(at(-3.1, -2.2), at(3.7, -2.2), 0.6, 0.6, M.Steel);
    return;
  }
  // A hard toe cap, a guard up the back of the ankle, and a felt tongue.
  s.ball(at(2.75, -0.35), 1.2, M.Skate);
  s.limb(at(-2.5, 1.4), at(-2.65, 3.9), 0.72, 0.55, M.Skate);
  s.limb(at(0.15, 1.3), at(-0.1, 3.5), 0.85, 0.75, M.White);
  for (let i = 0; i < 5; i++) s.limb(at(1.85 - i * 0.42, 0.95 + i * 0.48, -0.75), at(1.85 - i * 0.42, 0.95 + i * 0.48, 0.75), 0.25, 0.25, M.White);
  // The white holder stands on two posts, with the steel set into it.
  for (const t of [-1.9, 2.2]) s.limb(at(t, -1.1), at(t * 1.1, -1.8), 0.85, 0.65, M.White);
  s.limb(at(-3, -2), at(3.3, -2), 0.45, 0.45, M.White);
  s.limb(at(-3.2, -2.55), at(3.7, -2.55), 0.36, 0.36, M.Steel);
  s.ball(at(4, -2.3), 0.34, M.Steel);
}

/** Where a foot is, and how far it is turned out and tipped onto its toe. */
interface Foot { at: P3; turn?: number; tip?: number }

/** Hip to skate: padded shorts, a knee cup, a shin pad under a striped sock, and a skate. */
function leg(s: Mold, socket: P3, { at: foot, turn = 0, tip = 0 }: Foot, side: number): void {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const toe: P3 = [c * Math.cos(tip), n * Math.cos(tip), -Math.sin(tip)];
  const up: P3 = [c * Math.sin(tip), n * Math.sin(tip), Math.cos(tip)];
  const ankle = along(foot, [up, 2], [toe, -1.4]);
  const knee = joint(socket, ankle, THIGH, SHIN, [Math.cos(turn * 0.6), Math.sin(turn * 0.6), 0.2]);
  shorts(s, socket, knee, side);
  shin(s, knee, ankle, toe);
  boot(s, foot, toe, up);
}

/** Padded shorts that stop above the knee, with a stripe down the outside. */
function shorts(s: Mold, socket: P3, knee: P3, side: number): void {
  const hem = mix(socket, knee, 0.74);
  s.limb(socket, hem, 3.7, 3.4, M.Pants);
  if (s.fine) {
    s.limb(add(socket, 0, side * 2.8, 0), add(hem, 0, side * 2.3, 0), 1.15, 1.1, M.Trim);
    s.limb(mix(socket, knee, 0.76), mix(socket, knee, 0.8), 3.15, 3.1, M.Third);
  }
  s.limb(hem, knee, 2.4, 2.4, M.Jersey);
}

/** The bands of a limb that fall on one part of it. */
const halves = (bands: readonly Band[], from: number, to: number): Band[] =>
  bands.map(([a, b, m]) => [(a - from) / (to - from), (b - from) / (to - from), m]);

/** A hard knee cup and a flat shin guard, both under the sock, over a narrower calf. `toe` is the way they face. */
function shin(s: Mold, knee: P3, ankle: P3, toe: P3): void {
  const down = unit(sub(ankle, knee));
  const off = toe[0] * down[0] + toe[1] * down[1] + toe[2] * down[2];
  const front = unit(along(toe, [down, -off]));
  const bands = stripes(s, 0.3, 0.7);
  s.limb(knee, ankle, 2.15, 1.45, M.Jersey, ...bands);
  if (!s.fine) {
    s.ball(along(knee, [front, 0.8]), 2.4, M.Jersey);
    return;
  }
  s.ball(along(knee, [front, 0.75], [down, -0.2]), 2.1, M.Jersey);
  s.ball(along(knee, [front, 0.95], [down, 1.1]), 2.05, M.Jersey);
  const across = cross(front, down);
  for (const r of [-0.85, 0.85]) {
    // Widest at the calf, then in to the ankle.
    const calf = along(mix(knee, ankle, 0.42), [front, 0.6], [across, r]);
    s.limb(along(knee, [front, 0.8], [across, r]), calf, 1.7, 1.75, M.Jersey, ...halves(bands, 0, 0.42));
    s.limb(calf, along(ankle, [front, 0.45], [across, r * 0.6], [down, -0.8]), 1.75, 1.05, M.Jersey, ...halves(bands, 0.42, 1));
  }
  // Tape round the top of the pad, to keep it in place.
  for (const t of [0.2]) s.limb(along(mix(knee, ankle, t), [front, 0.45]), along(mix(knee, ankle, t + 0.03), [front, 0.45]), 2.4 - t * 0.55, 2.4 - t * 0.55, M.White);
}

/** The body inside the sweater, `twist` turning the shoulders. The picture on it is lined up with `chest`. */
function trunk(s: Mold, low: P3, chest: P3, w0: number, w1: number, r0: number, r1: number, size = 1, twist = 0): void {
  // Leaning is measured in the direction the shoulders face.
  const [cos, sin] = [Math.cos(twist), Math.sin(twist)];
  const way = sub(chest, low);
  s.chest = frame(chest, [way[0] * cos - way[1] * sin, 0, way[2]], size, twist);
  const [rows, gap] = s.fine ? [0.07, 0.95] : [0.1, 1.2];
  for (let t = 0; t <= 1.001; t += rows) {
    const c = mix(low, chest, t);
    const half = w0 + (w1 - w0) * t;
    const [f, r] = [Math.sin(twist * t), Math.cos(twist * t)];
    const row = (x: number) => s.ball(add(c, x * f, x * r, 0), r0 + (r1 - r0) * t, M.Sweater);
    for (let x = -half; x < half; x += gap) row(x);
    row(half);
  }
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
/**
 * One leg of a stride, `t` going from 0 to 1. The skate pushes out to the side,
 * more than back, until the leg is straight. It comes in behind the body just
 * over the ice, then glides under the hips while the other leg pushes.
 */
function stride(t: number, side: number): Foot {
  t -= Math.floor(t);
  if (t < 0.46) {
    const out = smooth(t / 0.46);
    return { at: [2 - out * 7.6, side * (3 + out * 9), 3 + out * 0.4], turn: side * (0.08 + out * 0.62), tip: out * 0.16 };
  }
  if (t > 0.84) return { at: [2, side * 3, 3], turn: side * 0.08 };
  const back = (t - 0.46) / 0.38;
  const behind = 1 - smooth(back);
  const wide = 1 - smooth(Math.min(1, back * 1.3));
  return { at: [2 - behind * 7.6, side * (3 + wide * 9), 3 + Math.sin(back * Math.PI) * 1.7], turn: side * (0.08 + behind * 0.62), tip: 0.16 + Math.sin(back * Math.PI) * 0.3 - back * 0.16 };
}

/**
 * A crossover, turning to `way` (-1 left, 1 right). The outside skate steps over
 * in front of the inside one and pushes, while the inside one pushes away
 * underneath and comes round behind to start again.
 */
function crossover(t: number, way: number): readonly [left: Foot, right: Foot] {
  t -= Math.floor(t);
  const slide = (from: P3, to: P3, k: number, lift: number): Foot => ({
    at: add(mix(from, to, smooth(k)), 0, 0, Math.sin(k * Math.PI) * lift), turn: way * 0.2, tip: lift ? Math.sin(k * Math.PI) * 0.25 : 0,
  });
  const [wide, over]: [P3, P3] = [[-2.6, -way * 8, 3.2], [5.4, way * 3.4, 3]];
  const outside = t < 0.36 ? slide(wide, over, t / 0.36, 2.6) : slide(over, wide, (t - 0.36) / 0.64, 0);
  const [near, under]: [P3, P3] = [[2.2, way * 6.6, 3], [-6, -way * 2.6, 3.2]];
  const u = (t + 0.9) % 1;
  const inside = u < 0.45 ? slide(near, under, u / 0.45, 0) : slide(under, near, (u - 0.45) / 0.55, 1.6);
  return way < 0 ? [inside, outside] : [outside, inside];
}

/** One leg going backwards: it carves a C out to the side and back in, and the skate never leaves the ice. */
function carve(t: number, side: number): Foot {
  t -= Math.floor(t);
  const out = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) : 0;
  const swing = t < 0.6 ? Math.sin((t / 0.6) * Math.PI * 2) : 0;
  return { at: [1 + swing * 2.6, side * (4.2 + out * 5.4), 3], turn: side * -swing * 0.45 };
}

/** How long the back is, from the hips to between the shoulders. */
const BACK = 12;
/** A grown-up is a little over six heads tall in skates and a helmet. */
const HEAD = 0.69;
/** Without a helmet, in a fight. */
const BARE = 0.82;

/**
 * A skater. The basic stance is the one coaches teach: skates under the
 * shoulders, knees bent until they are over the toes, back straight and tipped
 * about 45 degrees, and the head up.
 */
export function drawSkater(s: Mold, pose: number, gait: number = Gait.Both): void {
  const free = gait === Gait.Free;
  if (pose === Pose.Tumble || pose === Pose.Flat || pose === Pose.Kneel || pose === Pose.Fist) return drawFallen(s, pose, true);
  const striding = pose < 6;
  const t = pose / 6;
  /** Which way the hips and the shoulders are turned (to the left), and how far the back is tipped. */
  let [square, twist, bend] = [0, 0.3, 0.78];
  let hip: P3 = [-1.7, 0, 20.2];
  let feet: readonly [left: Foot, right: Foot] = [{ at: [2.3, -4.6, 3], turn: -0.08 }, { at: [0.6, 4.6, 3], turn: 0.08 }];
  if (striding) {
    // Weight goes over the leg that isn't pushing, and stays low.
    const over = Math.sin(t * Math.PI * 2);
    hip = [-1.4, -1.9 * over, 19.1];
    [twist, bend] = [0.26 + 0.1 * over, 0.9];
    feet = [stride(t + 0.5, -1), stride(t, 1)];
    if (gait === Gait.Left || gait === Gait.Right) {
      // Low, with the shoulders leading into the turn.
      const way = gait === Gait.Left ? -1 : 1;
      hip = [-1.8, way * 1, 18.4];
      [twist, bend] = [0.26 - way * 0.2, 0.92];
      feet = crossover(t, way);
    } else if (gait === Gait.Back) {
      // Sitting back with the chest up, watching the play.
      hip = [-3, 1.2 * over, 18];
      [twist, bend] = [-0.12, 0.56];
      feet = [carve(t + 0.5, -1), carve(t, 1)];
    }
  } else if (pose === Pose.Burst) {
    hip = [-0.8, -1.8, 18.2];
    [twist, bend] = [0.3, 1];
    feet = [{ at: [2.6, -3, 3] }, stride(0.44, 1)];
  } else if (pose === Pose.Windup) {
    // Side on, front shoulder to the net, with the weight on the back foot.
    hip = [-1.6, -1.6, 18.8];
    [square, twist, bend] = [-0.7, -1, 0.6];
    feet = [{ at: [8, -4.4, 3], turn: 0.6 }, { at: [-7.4, 2, 3], turn: 0.95 }];
  } else if (pose === Pose.Shoot) {
    // Stepping into it: the weight is on the front foot and the stick bites the ice.
    hip = [0.6, -1.6, 18.4];
    [square, twist, bend] = [-0.3, -0.1, 0.92];
    feet = [{ at: [5.4, -4.4, 3], turn: 0.25 }, { at: [-6.6, 4.8, 3.2], turn: 0.65, tip: 0.22 }];
  } else if (pose === Pose.Follow) {
    // Everything has gone through, and the back leg swings up.
    hip = [1, -2, 19.6];
    [square, twist, bend] = [0.25, 0.7, 0.68];
    feet = [{ at: [3, -3.4, 3] }, { at: [-9.6, 4.6, 7.6], turn: 0.45, tip: 0.85 }];
  } else if (pose === Pose.Cheer) {
    hip = [-1, 0, 20.9];
    [twist, bend] = [0, 0.03];
    feet = [{ at: [0.8, -4, 3], turn: -0.2 }, { at: [0, 4, 3], turn: 0.2 }];
  } else if (pose === Pose.Stop) {
    // Hips and both skates side on to the slide, shoulders still square, throwing up snow.
    hip = [-1.6, 0, 18.4];
    [square, twist, bend] = [-0.95, -0.1, 0.66];
    feet = [{ at: [5.6, -2.4, 3], turn: 1.15 }, { at: [-4.6, 1.8, 3], turn: 1.15 }];
  } else if (pose === Pose.Draw) {
    // Low for a face-off, feet well outside the shoulders.
    hip = [-4.6, 0, 18.8];
    [twist, bend] = [0.36, 1.24];
    feet = [{ at: [1.4, -9.2, 3], turn: -0.3 }, { at: [0.2, 9.2, 3], turn: 0.3 }];
  } else if (pose === Pose.Pass) {
    // A sweep along the ice, with the weight going to the front foot.
    hip = [0, -1.6, 18.8];
    [square, twist, bend] = [-0.1, 0.35, 0.86];
    feet = [{ at: [4.6, -4, 3], turn: 0.1 }, { at: [-5.6, 4.8, 3.1], turn: 0.5, tip: 0.15 }];
  } else if (pose === Pose.Poke) {
    // A lunge, reaching as far as one arm and the stick will go.
    hip = [0, -1, 17.6];
    [twist, bend] = [0.5, 1.12];
    feet = [{ at: [7, -3.6, 3] }, { at: [-7, 4.6, 3.2], turn: 0.5, tip: 0.2 }];
  } else if (pose === Pose.Rest || pose === Pose.Hug) {
    hip = [-0.9, 0, 20.5];
    [twist, bend] = [pose === Pose.Hug ? 0 : 0.12, 0.24];
    feet = [{ at: [0.8, -3.8, 3], turn: -0.2 }, { at: [-0.4, 3.8, 3], turn: 0.25 }];
  } else if (pose === Pose.Stand) {
    // Straight-backed and square, as in a team photo.
    hip = [-0.6, 0, 20.9];
    [twist, bend] = [0, 0.04];
    feet = [{ at: [0.4, -4.4, 3], turn: -0.3 }, { at: [0.4, 4.4, 3], turn: 0.3 }];
  } else if (pose === Pose.Slump) {
    // Bent over with the stick across the knees.
    hip = [-4.2, 0, 19.6];
    [twist, bend] = [0, 1.02];
    feet = [{ at: [0.4, -5.4, 3], turn: -0.2 }, { at: [0.2, 5.4, 3], turn: 0.2 }];
  }
  // The back tips the way the body faces, between hips and shoulders.
  const way = (square + (striding || pose === Pose.Glide ? 0 : twist)) / 2;
  const chest = add(hip, Math.sin(bend) * BACK * Math.cos(way), -Math.sin(bend) * BACK * Math.sin(way), Math.cos(bend) * BACK);
  const sad = pose === Pose.Slump;
  const head: P3 = add(chest, (sad ? 3 : 1.5) + 2.4 * Math.sin(bend), 0, (sad ? 5 : 7.3) - 1.1 * Math.sin(bend));
  const across = (r: number): P3 => add(hip, r * Math.sin(square), r * Math.cos(square), 0);
  leg(s, add(across(-2.8), 0, 0, -1), feet[0], -1);
  leg(s, add(across(2.8), 0, 0, -1), feet[1], 1);

  // The seat of the shorts, then a sweater that widens to the shoulder pads.
  for (let r = -2.6; r <= 2.6; r += 1.3) s.ball(across(r), 3.7, M.Pants);
  // It hangs loose, to below the hips.
  trunk(s, add(mix(hip, chest, 0.06), 0, 0, 0.5), chest, 2.95, 3.7, 3.7, 3.6, 1, twist);
  const reach = STICK.reach / BODY / bulk;
  const puck: P3 = [reach, CARRY, 0];
  /** How far down the shaft the lower hand is. */
  let lower = 0.46;
  let stick = stickOnIce(pose === Pose.Stop ? 0.7 : 0.95, puck);
  /** Arms swing against the legs. */
  const swing = Math.cos((t - 0.46) * Math.PI * 2);
  if (pose === Pose.Windup) {
    stick = stickAt([5, 8.6, 23], [-0.5, 0.35, 0.79], [-0.4, 0, 1]);
    lower = 0.56;
  } else if (pose === Pose.Shoot) {
    stick = stickOnIce(0.95, add(puck, 0.6, 0, 0));
    lower = 0.45;
  } else if (pose === Pose.Follow) {
    stick = stickAt([8.6, -1, 20], [0.86, -0.34, 0.16]);
    lower = 0.5;
  } else if (pose === Pose.Cheer) {
    const up: P3 = unit([0.12, 0.3, 1]);
    stick = stickAt(along([2, 10.5, 41], [up, -5]), up, [1, 0, 0]);
  } else if (pose === Pose.Draw) {
    stick = stickOnIce(0.8, puck);
    lower = 0.58;
  } else if (pose === Pose.Pass) {
    stick = stickAt([9, -4.4, 17.6], [0.74, 0.2, -0.642]);
    lower = 0.5;
  } else if (pose === Pose.Poke) {
    stick = stickAt([12.6, -3.2, 12], [0.88, 0.13, -0.457]);
  } else if (pose === Pose.Rest) {
    // Across the front of the legs.
    stick = stickAt([7, -6, 23], [0.1, 0.9, -0.42]);
    lower = 0.42;
  } else if (pose === Pose.Stand) {
    // Held low in front, with the blade resting on the ice.
    stick = stickAt([5.3, -5.1, 25.7], [0.2, 0.55, -0.81]);
    lower = 0.42;
  } else if (pose === Pose.Slump) {
    stick = stickAt([7.6, -9.2, 14.4], [0, 1, 0.01], [1, 0, 0]);
    lower = 0.6;
  } else if (pose === Pose.Hug) {
    const up: P3 = unit([-0.15, 0.4, 1]);
    stick = stickAt(along([10.5, 6, 32], [up, -5]), up, [1, 0, 0]);
  } else if (gait === Gait.Back && striding) {
    // One hand, pushed out in front to keep the puck carrier wide.
    stick = stickAt([11, -3, 17.9], [0.7, 0.2, -0.686]);
  } else if (free) {
    const hand: P3 = [7 - swing * 2.4, -6.4, 21.2];
    stick = stickAt(hand, [0.56, 0.3, -Math.sqrt(1 - 0.56 ** 2 - 0.3 ** 2)]);
    // Just clear of the ice.
    stick = stickAt(add(hand, 0, 0, 1.7 - stick.heel[2]), stick.dir);
  }
  const loose = (free || gait === Gait.Back) && striding;
  const high = pose === Pose.Cheer || pose === Pose.Hug;
  // The shoulder over the lower hand drops with it.
  const dip = high || sad || pose === Pose.Windup || pose === Pose.Rest || pose === Pose.Stand || loose ? 0 : 0.8;
  const shoulder = (side: number): P3 => add(chest, side * Math.sin(twist) * 5.5, side * Math.cos(twist) * 5.5, 0.2 - side * dip);
  const [left, right] = [shoulder(-1), shoulder(1)];
  slopes(s, chest, left, right, 2.85);
  // The lower hand slides up the shaft until the arm can reach it.
  while (lower > 0.2 && Math.hypot(...sub(along(stick.butt, [stick.dir, SHAFT * lower]), right)) > ARM * 1.96) lower -= 0.01;
  drawStick(s, stick);
  if (high) {
    arm(s, right, along(stick.butt, [stick.dir, 5]), [0, 1, -0.2], stick.dir);
    arm(s, left, pose === Pose.Hug ? [11, -6, 32] : [2, -10.5, 41], [0, -1, -0.2]);
  } else {
    arm(s, left, along(stick.butt, [stick.dir, 1.8]), [-0.7, -1, 0.35], stick.dir);
    // The arm that isn't holding on is out for balance.
    if (pose === Pose.Poke) arm(s, right, add(right, -7, 7.4, -7), [-0.6, 0.4, 0.6]);
    else if (gait === Gait.Back && striding) arm(s, right, add(right, 5 + swing * 1.4, 5.4, -9.4), [-1, 0.8, -0.2]);
    else if (loose) arm(s, right, add(right, 1.5 + swing * 7, 2.6 - Math.max(0, swing) * 4.4, -9.4 + Math.abs(swing) * 2), [-1, 0.7, -0.3]);
    else arm(s, right, along(stick.butt, [stick.dir, SHAFT * lower]), pose === Pose.Windup ? [-1, 0.6, 0.5] : [-0.5, 1, -0.2], stick.dir);
  }

  // A collar, then the neck.
  if (s.fine) collar(s, chest, twist);
  else for (let r = -2.6; r <= 2.6; r += 1.3) s.ball(add(chest, 0.4 + r * Math.sin(twist), r * Math.cos(twist), 2.4), 2.1, M.Trim);
  neck(s, chest, head, 1.75);
  noggin(s, head, true, sad ? [0.45, 0, 0.9] : [0, 0, 1], HEAD);
}

/** A champion, without a stick. `t` is how far through a stride, from 0 to 1, or below 0 to stand. */
export function drawChampion(s: Mold, way: number, t: number): void {
  const over = t < 0 ? 0 : Math.sin(t * Math.PI * 2);
  const hip: P3 = t < 0 ? [-0.8, 0, 20.9] : [-1.2, -1.5 * over, 19.9];
  const bend = t < 0 ? 0.04 : way === Glory.Easy ? 0.6 : 0.24;
  const feet: readonly [Foot, Foot] = t < 0 ? [{ at: [0.6, -4.3, 3], turn: -0.25 }, { at: [0, 4.3, 3], turn: 0.25 }] : [stride(t + 0.5, -1), stride(t, 1)];
  const chest = add(hip, Math.sin(bend) * BACK, 0, Math.cos(bend) * BACK);
  // Chin up, to look at the cup.
  const head = add(chest, 1.3 + 2.2 * Math.sin(bend), 0, 7.4 - Math.sin(bend));
  for (const [i, side] of [[0, -1], [1, 1]] as const) leg(s, add(hip, 0, side * 2.8, -1), feet[i], side);
  for (let r = -2.6; r <= 2.6; r += 1.3) s.ball(add(hip, 0, r, 0), 3.7, M.Pants);
  trunk(s, add(mix(hip, chest, 0.06), 0, 0, 0.5), chest, 2.95, 3.7, 3.7, 3.6, 1, 0);
  const shoulder = (side: number): P3 => add(chest, 0, side * 5.5, 0.2);
  slopes(s, chest, shoulder(-1), shoulder(1), 2.85);
  for (const side of [-1, 1]) {
    const swing = t < 0 ? 0 : side * over * 5;
    const hand: P3 = way === Glory.Easy ? add(chest, 1.5 + swing, side * 7.6, -13)
      : way === Glory.Hold ? [9.4, side * 4.6, 24.4]
        : way === Glory.Lift ? add(chest, 2.4 - Math.sin(bend) * 2, side * 4.7, 12.4) : add(chest, 1.6, side * 10.4, 11.4);
    arm(s, shoulder(side), hand, way === Glory.Easy ? [-1, side * 0.6, 0] : way === Glory.Hold ? [-0.4, side, -0.8] : [0.2, side, -0.1]);
  }
  collar(s, chest, 0);
  neck(s, chest, head, 1.75);
  noggin(s, head, true, way === Glory.Lift || way === Glory.Joy ? [-0.12, 0, 1] : [0, 0, 1], HEAD);
}

/** The cup, about as tall as a player's leg: a lidded silver bowl with two gold handles, on a dark wooden foot. */
export function drawCup(s: Mold): void {
  const ring = (r: number, up: number, size: number, m: M) => {
    const n = Math.ceil((r * 6.3) / (size * 0.6));
    for (let i = 0; i < n; i++) s.ball([Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, up], size, m);
  };
  for (const up of [0.6, 1.3, 2, 2.6]) ring(3.5, up, 0.62, up === 1.3 ? M.Gold : M.Tape);
  for (const r of [0.6, 1.6, 2.6]) ring(r, 2.7, 0.75, M.Tape);
  ring(2.3, 3.5, 0.5, M.Gold);
  s.limb([0, 0, 3.4], [0, 0, 4.6], 2, 0.95, M.Silver);
  s.limb([0, 0, 4.6], [0, 0, 7.6], 0.85, 0.95, M.Silver);
  ring(0.8, 5.9, 0.62, M.Gold);
  s.limb([0, 0, 8.6], [0, 0, 11.5], 2.1, 4.1, M.Silver);
  // A rim, then the lid with a knob on top.
  ring(4.1, 12.3, 0.45, M.Gold);
  s.limb([0, 0, 12.6], [0, 0, 13.9], 3.7, 2.3, M.Silver);
  s.limb([0, 0, 16], [0, 0, 16.9], 0.8, 0.5, M.Silver);
  s.ball([0, 0, 17.8], 1.05, M.Gold);
  for (const side of [-1, 1]) {
    const line: P3[] = [[0, side * 3.9, 11.9], [0, side * 5.6, 13.2], [0, side * 7.2, 12.4], [0, side * 7.1, 10.4], [0, side * 5.4, 8.8], [0, side * 3.2, 9]];
    for (let i = 1; i < line.length; i++) s.limb(line[i - 1]!, line[i]!, 0.5, 0.5, M.Gold);
  }
}

/** A small round table with a pleated cloth down to the ice. */
export function drawTable(s: Mold): void {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = i % 2 ? 8.3 : 7.7;
    s.limb([Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 1], [Math.cos(a) * r, Math.sin(a) * r, 15.4], 1.15, 1, M.White, [0, 0.08, M.Gold]);
  }
  for (const r of [0, 2, 4, 6, 7.4]) for (let i = 0; i < Math.max(1, r * 5); i++) s.ball([Math.cos(i / r / 0.8) * r || 0, Math.sin(i / r / 0.8) * r || 0, 15.4], 1.4, M.White);
}

/** A stick that has been thrown in the air, at one of four angles. */
export function drawThrown(s: Mold, step: number): void {
  const a = step * 0.7;
  const way: P3 = [Math.cos(a), 0, Math.sin(a)];
  drawStick(s, stickAt(along([0, 0, step ? 0 : 1], [way, -14]), way, [0, 1, 0]));
}

/** Knocked backwards, flat out, then up on one knee. */
function drawFallen(s: Mold, pose: number, dressed: boolean): void {
  const air = pose === Pose.Tumble;
  if (pose === Pose.Kneel || pose === Pose.Fist) {
    // Getting up, or sliding on one knee after scoring.
    const proud = pose === Pose.Fist;
    const hip: P3 = [-2.8, 0, 9.7];
    const chest: P3 = proud ? [0, 0, 19.2] : [2.4, 0, 18.4];
    // One skate already under them, the other knee still down.
    leg(s, add(hip, 0, -3, 0), { at: [4, -4.5, 3] }, -1);
    const knee: P3 = [1.5, 4.2, 3];
    shorts(s, add(hip, 0, 3, 0), knee, 1);
    shin(s, knee, [-6, 5, 3.8], [0, 0, -1]);
    boot(s, [-7.6, 5, 4.1], [-0.35, 0, -0.94], [0.94, 0, -0.35]);
    torso(s, hip, chest);
    const up: P3 = unit([0.1, 0.62, 0.78]);
    const stick = proud ? stickAt(along([2.6, 15.5, 27], [up, -5]), up, [1, 0, 0]) : stickAt([3, 9, 11], [0.9, -0.12, -0.41]);
    if (dressed) drawStick(s, stick);
    arm(s, add(chest, 0, -6.6, 1), proud ? [7.4, -8, 26.4] : [8, -6.5, 10], proud ? [0.4, -0.5, -1] : [-0.3, -1, -0.3]);
    arm(s, add(chest, 0, 6.6, 1), along(stick.butt, [stick.dir, proud ? 5 : 3]), [-0.3, 1, proud ? -0.4 : 0], stick.dir);
    noggin(s, add(chest, proud ? 1.8 : 3.4, 0, proud ? 7.2 : 6.6), dressed, [0, 0, 1], HEAD);
    return;
  }
  // On the back, head away from the direction they were facing.
  const hip: P3 = air ? [-2, 0, 13] : [0, 0, 4.4];
  const chest: P3 = air ? [-10.5, 0, 17] : [-11, 0, 4.8];
  for (const side of [-1, 1]) {
    const foot: P3 = air ? [11, side * 6, 15 + side * 4] : [side > 0 ? 10.5 : 15, side * 5.5, 4.8];
    const socket = add(hip, 0, side * 3, 0);
    const knee = joint(socket, foot, THIGH, SHIN, [0, side * 0.35, 1]);
    const toe = unit([0.35, side * 0.3, 0.9]);
    const down = unit(sub(foot, knee));
    const off = toe[0] * down[0] + toe[1] * down[1] + toe[2] * down[2];
    const point = unit(along(toe, [down, -off]));
    shorts(s, socket, knee, side);
    shin(s, knee, foot, point);
    boot(s, along(foot, [down, 1.8], [point, 1.4]), point, [-down[0], -down[1], -down[2]]);
  }
  torso(s, hip, chest);
  const stick = air ? stickAt([-9, 13, 29], [0.75, 0.35, 0.3]) : stickAt([-13, 14, 2.6], [1, 0.1, -0.068], [0, 1, 0]);
  if (dressed) drawStick(s, stick);
  arm(s, add(chest, 0, -6.4, 0), air ? [-9, -18, 24] : [-14, -18, 2.6], [0.4, -1, 0]);
  if (dressed) arm(s, add(chest, 0, 6.4, 0), along(stick.butt, [stick.dir, 4]), [0.6, 1, 0], stick.dir);
  else arm(s, add(chest, 0, 6.4, 0), [-6, 18, 2.6], [0.4, 1, 0]);
  noggin(s, add(chest, -6.6, 0, air ? 3.2 : 0.2), dressed, air ? [-0.9, 0, 0.45] : [-1, 0, 0.12], dressed ? HEAD : BARE);
}

/** Shoulder pads under the sweater, sloping down from the neck. */
function slopes(s: Mold, chest: P3, left: P3, right: P3, size: number): void {
  for (const shoulder of [left, right]) {
    s.ball(shoulder, size, M.Sweater);
    s.limb(shoulder, mix(shoulder, add(chest, 0, 0, 2.6), 0.72), size, size * 0.72, M.Sweater);
  }
}

/** A ribbed collar, lying round the base of the neck and lower in front. */
function collar(s: Mold, chest: P3, twist: number): void {
  for (let a = 0; a < Math.PI * 2; a += 0.15) {
    const [f, r] = [Math.cos(a) * 1.95, Math.sin(a) * 2.25];
    s.ball(add(chest, 0.3 + f * Math.cos(twist) + r * Math.sin(twist), r * Math.cos(twist) - f * Math.sin(twist), 3.45 - Math.cos(a) * 0.7), 0.52, M.Trim);
  }
}

/** Up into the back of the jaw, wider at the bottom. Close together, so it has no ridges. */
function neck(s: Mold, chest: P3, head: P3, size: number): void {
  const [from, to] = [add(chest, 0.3, 0, 1.6), add(head, -0.7, 0, -1.4)];
  const n = s.fine ? 14 : 4;
  for (let i = 0; i <= n; i++) s.ball(mix(from, to, i / n), size * (1.08 - (i / n) * 0.12), M.Skin);
}

function torso(s: Mold, hip: P3, chest: P3): void {
  for (let r = -3; r <= 3; r += 1.5) s.ball(add(hip, 0, r, 0), 4.1, M.Pants);
  trunk(s, add(mix(hip, chest, 0.06), 0, 0, 0.4), add(chest, 0, 0, 0.4), 3.1, 3.9, 3.9, 3.8);
  slopes(s, chest, add(chest, 0, -5.8, 0.3), add(chest, 0, 5.8, 0.3), 2.95);
}

/** A head, `up` being the way it points. The picture of the face is lined up with it. */
function noggin(s: Mold, head: P3, helmet: boolean, up: P3 = [0, 0, 1], k = 1): void {
  s.head = frame(head, up, k);
  const [uf, uu] = s.head.up;
  const at = (f: number, r: number, u: number): P3 => add(head, (f * uu + u * uf) * k, r * k, (u * uu - f * uf) * k);
  const ball = (f: number, r: number, u: number, size: number, m: M) => s.ball(at(f, r, u), size * k, m);
  if (!s.fine) {
    ball(1.3, 0, -1.7, 2.75, M.Face);
    ball(0, 0, 0.9, 3.4, helmet ? M.Helmet : M.Hair);
    ball(-1.3, 0, 0, 3.2, helmet ? M.Helmet : M.Hair);
    return;
  }
  // A long oval: skull, brow, cheekbones, and a jaw that comes in to the chin.
  ball(-0.4, 0, 0.9, 3, M.Face);
  ball(0.45, 0, -0.9, 2.62, M.Face);
  ball(0.85, 0, -2.55, 2.05, M.Face);
  s.limb(at(2.2, -1.2, 0.3), at(2.2, 1.2, 0.3), 0.8 * k, 0.8 * k, M.Face);
  for (const side of [-1, 1]) {
    ball(1.25, side * 1.35, -1.05, 1.36, M.Face);
    s.limb(at(-0.2, side * 1.62, -2.1), at(1.75, side * 0.5, -3.95), 1.02 * k, 0.92 * k, M.Face);
    // Ears lie close to the head.
    s.limb(at(-0.55, side * 2.85, -0.1), at(-0.25, side * 2.65, -1.55), 0.5 * k, 0.34 * k, M.Skin);
  }
  ball(1.9, 0, -2.95, 1.3, M.Face);
  ball(2.05, 0, -4, 0.92, M.Face);
  // A straight nose, with the nostrils tucked in under the tip.
  s.limb(at(2.75, 0, 0.1), at(3.4, 0, -1.7), 0.36 * k, 0.45 * k, M.Face);
  for (const side of [-1, 1]) ball(3.05, side * 0.42, -1.9, 0.35, M.Face);
  if (!helmet) {
    // Short hair with some height to it, untidy from the scrap.
    ball(-0.7, 0, 1.75, 3.12, M.Hair);
    ball(-1.3, 0, 0.3, 2.95, M.Hair);
    ball(-1.3, 0, -1.4, 2.35, M.Hair);
    for (const [f, r, u, size] of [[1.3, -1.4, 2.95, 0.85], [1.6, 0.1, 3.15, 0.85], [1.3, 1.4, 2.9, 0.8], [0.1, -1.5, 3.6, 0.95], [0, 1.1, 3.85, 0.95], [-1.4, -0.4, 3.8, 1.1]] as const) ball(f, r, u, size, M.Hair);
    return;
  }
  // Hair at the back of the neck, below the shell.
  ball(-1.5, 0, -1.9, 1.95, M.Hair);
  // The shell: longer than it is wide, flat on top, and deeper at the back.
  ball(-0.35, 0, 2, 3.4, M.Helmet);
  ball(-1.25, 0, 1.5, 3.4, M.Helmet);
  ball(-1.6, 0, 0.1, 2.95, M.Helmet);
  for (const side of [-1, 1]) {
    // Sides that come down over the temples and round behind the ears.
    ball(-0.4, side * 1.5, 1.5, 2.15, M.Helmet);
    s.limb(at(0.75, side * 2.65, 1.1), at(0.35, side * 2.85, -0.35), 0.72 * k, 0.5 * k, M.Helmet);
    s.limb(at(0.35, side * 2.85, -0.35), at(-1.5, side * 2.5, -0.9), 0.42 * k, 0.6 * k, M.Helmet);
    // A raised rib along the top, and two long air holes beside it.
    s.limb(at(1.6, side * 0.95, 4.35), at(-2.6, side * 1.05, 4.2), 0.55 * k, 0.6 * k, M.Helmet);
    for (const [f, u] of [[1.7, 3.75], [1.35, 3.98], [1, 4.15], [-0.9, 4.42], [-1.25, 4.4], [-1.6, 4.32]] as const) ball(f, side * 1.85, u - 0.18, 0.34, M.Tape);
    // One strap in front of the ear, to a cup under the chin.
    s.limb(at(0.35, side * 2.8, -0.5), at(0.95, side * 1.75, -3.6), 0.22 * k, 0.22 * k, M.Tape);
    s.limb(at(0.95, side * 1.75, -3.6), at(1.7, 0, -4.85), 0.24 * k, 0.24 * k, M.Tape);
  }
  // A firm edge across the forehead, and a clear visor hanging from it.
  for (let a = -1.3; a <= 1.3; a += 0.12) ball(-0.25 + Math.cos(a) * 3.22, Math.sin(a) * 3.2, 1.35, 0.4, M.Helmet);
  ball(0.25, 0, -0.1, 3.95, M.Visor);
}

/** Gloves off, sleeves up. */
export function drawFighter(s: Mold, pose: number): void {
  if (pose === Brawl.Beaten) return drawFallen(s, Pose.Flat, false);
  const back = pose === Brawl.Hurt ? -4 : pose === Brawl.Left || pose === Brawl.Right ? 2.5 : 0;
  const hip: P3 = [-1.5, 0, 18.8];
  const chest: P3 = [0.5 + back, 0, 29.6];
  const head: P3 = [1.5 + back * 1.5, 0, 37.2];
  for (const side of [-1, 1]) leg(s, add(hip, 0, side * 3.1, -1), { at: [side * 5, side * 4.8, 3], turn: side * 0.3 }, side);
  torso(s, hip, chest);
  const fists: readonly [P3, P3] = pose === Brawl.Left ? [[17.5, -2, 35], [6, 6, 30]]
    : pose === Brawl.Right ? [[7, -6, 30], [17.5, 2, 35]]
      : pose === Brawl.Hurt ? [[3, -11, 25], [2, 11, 27]]
        : pose === Brawl.Win ? [[1, -9, 44], [1, 9, 44]] : [[9, -5, 33], [7, 5, 31]];
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    const shoulder = add(chest, 0, side * 5.9, 0.4);
    const hand = fists[i];
    const elbow = joint(shoulder, hand, ARM, ARM, [-0.3, side, pose === Brawl.Win ? 0 : -1]);
    s.limb(shoulder, elbow, 2.8, 2.45, M.Jersey);
    s.limb(elbow, mix(elbow, hand, 0.45), 2.45, 2.2, M.Jersey, ...stripes(s, 0.2, 1));
    // A forearm that narrows to the wrist.
    s.limb(mix(elbow, hand, 0.4), mix(elbow, hand, 0.9), 1.6, 1.12, M.Skin);
    fist(s, hand, elbow, 1.9, M.Skin);
  }
  collar(s, chest, 0);
  neck(s, chest, head, 2);
  // Rocked back by a punch.
  noggin(s, head, false, pose === Brawl.Hurt ? [-0.35, 0, 1] : pose === Brawl.Win ? [-0.15, 0, 1] : [0.08, 0, 1], BARE);
}

/** A tall, flat leg pad from `top` to `toe`, always facing forward: a flat front between two rolls, over a round back. */
function legPad(s: Mold, from: P3, to: P3): void {
  // A pad on its side rests on its edge, not halfway into the ice.
  const edge = 4.5 * Math.abs(unit(cross(unit(sub(to, from)), [1, 0, 0]))[2]);
  const [top, toe] = [from, to].map((p): P3 => [p[0], p[1], Math.max(p[2], edge)]) as [P3, P3];
  const down = unit(sub(toe, top));
  const across = unit(cross(down, [1, 0, 0]));
  const face = cross(across, down);
  const long = Math.hypot(...sub(toe, top));
  const bands: Band[] = s.fine
    ? [[0.1, 0.13, M.Third], [0.13, 0.24, M.Trim], [0.24, 0.27, M.Third], [0.74, 0.77, M.Third], [0.77, 0.86, M.Trim], [0.86, 0.89, M.Third]]
    : [[0.1, 0.26, M.Trim], [0.74, 0.88, M.Trim]];
  const row = (r: number, f: number, size: number, ...marks: Band[]) =>
    s.limb(along(top, [across, r], [face, f]), along(toe, [across, r], [face, f + 0.7]), size, size, M.Pad, ...marks);
  if (!s.fine) {
    for (const r of [-1.7, 0, 1.7]) row(r, 0.8, 2.3, ...bands);
    return;
  }
  for (let r = -2.1; r <= 2.11; r += 0.6) row(r, 0.4, 2.1, ...bands);
  for (const r of [-3.3, 3.3]) row(r, 1.3, 1.15, [0.13, 0.24, M.Trim]);
  // Knee rolls across the front.
  for (const t of [0.34, 0.42, 0.5]) {
    const c = along(top, [down, long * t], [face, 2.3]);
    s.limb(along(c, [across, -2.4]), along(c, [across, 2.4]), 0.55, 0.55, M.White);
  }
}

/** A catching glove: a wide cuff, a deep pocket, and a laced web between thumb and fingers. */
function trapper(s: Mold, hand: P3, elbow: P3): void {
  const out = unit(sub(elbow, hand));
  if (!s.fine) {
    s.ball(hand, 3.7, M.Glove);
    s.ball(add(hand, 1.7, 0.2, 0.4), 2.6, M.Trim);
    return;
  }
  // The cuff follows the arm.
  s.limb(along(hand, [out, 3]), along(hand, [out, 5.4]), 2.5, 2.7, M.Trim, [0, 0.25, M.Third], [0.8, 1, M.Third]);
  // Broad padded fingers and a thumb, round a dark pocket set up towards the thumb.
  for (let r = -3; r <= 2.81; r += 0.5) for (let u = -3.5; u <= 3.51; u += 0.5) {
    if ((r / 3.1) ** 2 + (u / 3.7) ** 2 > 1.05) continue;
    const pocket = ((r - 0.75) / 1.75) ** 2 + ((u - 1) / 2.5) ** 2 < 1;
    s.ball(add(hand, pocket ? -0.5 : 0.35, r, u), 1.25, pocket ? M.Tape : M.Glove);
  }
  // Seams between the fingers.
  for (const [r0, u0, r1, u1] of [[-1.3, 0.6, -4, 1.6], [-1.3, -0.4, -4, -0.7], [-0.9, -1.6, -2.8, -3.6], [0.4, -2, -0.2, -4.6]] as const) {
    s.limb(add(hand, 1.45, r0, u0), add(hand, 1.15, r1 * 0.82, u1 * 0.82), 0.24, 0.24, M.Third);
  }
  // The web: a bar across the top, laced down into the pocket.
  s.limb(add(hand, 0.9, -0.6, 4), add(hand, 0.9, 2.3, 3.5), 0.6, 0.6, M.Glove);
  for (let i = 0; i < 3; i++) s.limb(add(hand, 1.2, -0.2 + i * 0.95, 3.4), add(hand, 0.9, 0.1 + i * 0.6, 1.1), 0.26, 0.26, M.White);
  s.limb(add(hand, 1.1, -0.5, 2.3), add(hand, 1.1, 2, 2.2), 0.26, 0.26, M.White);
}

/** A flat board on the back of the stick hand. */
function blocker(s: Mold, hand: P3): void {
  if (!s.fine) {
    for (const u of [-3, -1, 1, 3]) s.ball(add(hand, 1.6, 0, u), 2.5, M.Pad);
    return;
  }
  for (let u = -4; u <= 4.01; u += 0.4) for (let r = -2; r <= 2.01; r += 0.4) {
    const edge = Math.abs(u) > 3.3 || Math.abs(r) > 1.5;
    s.ball(add(hand, edge ? 1.9 : 1.55, r, u), edge ? 0.85 : 1.35, edge ? M.Trim : M.Pad);
  }
}

export function drawGoalie(s: Mold, pose: number): void {
  const down = pose === Save.Butterfly ? 6 : pose === Save.Left || pose === Save.Right ? 4 : pose === Save.Hold || pose === Save.Beaten ? 5 : 0;
  const [raised, slam] = [pose === Save.Raise, pose === Save.Slam];
  const [tall, sad] = [pose === Save.Tall || raised, pose === Save.Beaten];
  const reach = pose === Save.Left ? -1 : pose === Save.Right ? 1 : 0;
  const step = pose === Save.Shuffle ? 1.5 : 0;
  const shift = reach * 3;
  // Out of the crouch while the puck is far away, and head down after a goal.
  const hip: P3 = tall ? [-2.4, 0, 18.4] : [-3.6, shift * 0.5, 16.8 - down];
  const chest: P3 = tall ? [2.4, 0, 27.4] : sad ? [4.6, 0, 19.4] : slam ? [5.4, 0, 24] : [3.4, shift, 25.4 - down];
  const head: P3 = tall ? [4.8, 0, 35] : sad ? [10, 0, 24.6] : slam ? [10.4, 0, 29.6] : [7, shift * 1.1, 32.4 - down];

  for (const side of [-1, 1]) {
    // Crouched with the knees in, or down with the pads flat along the ice.
    let knee: P3 = [4.2, side * (5 + step), 12.2 - down * 0.4];
    let foot: P3 = [2.2, side * (8.2 + step * 1.6), 3];
    let turn = side * 0.25;
    const kneeling = pose === Save.Butterfly || pose === Save.Hold || sad;
    const flat = kneeling || reach === side;
    if (kneeling) {
      knee = [4, side * 3.2, 4.6];
      foot = [1.5, side * (pose === Save.Butterfly ? 15 : 12), 3.4];
      turn = side * 1.3;
    } else if (reach === side) {
      knee = [4, side * 7, 5.5];
      foot = [2.4, side * 19, 3.2];
      turn = side * 1.2;
    } else if (reach) {
      knee = [4, side * 1.8, 5];
      foot = [0.5, side * 6.5, 3];
    }
    const socket = add(hip, 0, side * 3.4, 0);
    s.limb(socket, knee, 4.3, 3.3, M.Pants);
    const toe: P3 = [Math.cos(turn), Math.sin(turn), 0];
    boot(s, foot, toe, [0, 0, 1]);
    const way = unit(sub(foot, knee));
    // Pads stand well clear of the knee, and stop just above the ice.
    if (flat) legPad(s, along(add(knee, 1.4, 0, 0), [way, -2.5]), add(foot, 1.6, side * 1.2, 0.4));
    else legPad(s, along(add(knee, 1.4, 0, 0), [way, -4.2]), add(foot, 1.9, 0, 0));
  }

  for (let r = -3.6; r <= 3.6; r += 1.2) s.ball(add(hip, 0, r, 0), 4.3, M.Pants);
  trunk(s, add(hip, 0.6, 0, 2.4), chest, 3.7, 4.9, 4.4, 4.4, 1.1);
  const left = add(chest, 0, -7.4, 0.6);
  const right = add(chest, 0, 7.4, 0.6);
  slopes(s, chest, left, right, 3.6);

  // Catching glove on one hand, blocker and stick on the other. The hand that
  // holds the stick stays at one height, so the blade is always flat on the ice.
  const mitt: P3 = pose === Save.Left ? [7, -18, 17] : pose === Save.Hold ? [10, -1.5, 13] : sad ? [10, -10.5, 8] : tall ? [7.6, -12, 17] : [9, -12.5, 18 - down * 0.45];
  // Over the shoulder, and then flat out onto the ice.
  const block: P3 = raised ? [3, 11.5, 37] : slam ? [13.5, 6, 11] : pose === Save.Right ? [7, 16.5, 16] : pose === Save.Hold ? [8.5, 8.5, 14] : tall ? [7, 11, 14] : [9, 11.5, 14];
  const dir = raised ? unit([-0.75, 0.25, 0.7]) : slam ? unit([0.8, -0.3, -0.62]) : unit([0.22, -0.5, -0.95]);
  const heel = along(block, [dir, 15]);
  const catching = joint(left, mitt, ARM, ARM, [-0.4, -1, -0.5]);
  const blocking = joint(right, block, ARM, ARM, [-0.6, 1, -0.4]);
  for (const [shoulder, elbow, hand] of [[left, catching, mitt], [right, blocking, block]] as const) {
    s.limb(shoulder, elbow, 3.2, 2.85, M.Jersey);
    s.limb(elbow, mix(elbow, hand, 0.6), 2.8, 2.5, M.Jersey, ...stripes(s, 0.25, 0.85));
  }
  trapper(s, mitt, catching);
  s.ball(block, 2.2, M.Glove);
  blocker(s, block);
  goalieStick(s, along(block, [dir, -9]), block, heel, dir);

  neck(s, chest, head, 2.2);
  const k = 0.88;
  s.head = frame(head, sad ? [0.5, 0, 0.87] : [0, 0, 1], k);
  if (!s.fine) {
    s.ball(head, 3.6, M.Helmet);
    s.ball(add(head, 1.5, 0, -1), 3.2, M.Face);
    return;
  }
  // The mask: painted in front, with a plate behind and a guard below the chin.
  const at = (f: number, r: number, u: number): P3 => add(head, f * k, r * k, u * k);
  s.ball(at(0.3, 0, 0.7), 3.7 * k, M.Face);
  s.ball(at(1.3, 0, -1.4), 3.05 * k, M.Face);
  s.ball(at(2.1, 0, -3.5), 1.75 * k, M.Face);
  s.ball(at(-1.2, 0, 0.6), 3.6 * k, M.Helmet);
  s.ball(at(-3.2, 0, 0.2), 2.1 * k, M.Third);
  s.limb(at(3.4, -1.5, -5.1), at(3.4, 1.5, -5.1), 0.6 * k, 0.6 * k, M.White);
}

/** One straight line from butt to heel, with a wide paddle below the hand and a tall blade. */
function goalieStick(s: Mold, butt: P3, hand: P3, heel: P3, dir: P3): void {
  const flat = unit([dir[0], dir[1], 0]);
  const wide = unit(cross(cross(dir, flat), dir));
  const toe = along(heel, [flat, 7.4]);
  const top = mix(hand, heel, 0.22);
  s.limb(butt, top, 0.7, 0.7, M.Wood, [0, 0.3, M.White]);
  if (!s.fine) {
    s.limb(top, heel, 1.2, 1.2, M.Wood);
    s.limb(heel, toe, 1.35, 1.25, M.Tape);
    return;
  }
  s.ball(butt, 1.1, M.White);
  for (const w of [-0.9, -0.3, 0.3, 0.9]) s.limb(along(top, [wide, w]), along(heel, [wide, w]), 0.55, 0.55, M.Wood, [0.3, 0.6, M.Trim]);
  for (const up of [-0.4, 0.25, 0.9, 1.45]) s.limb(add(heel, 0, 0, up), add(toe, 0, 0, up - (up > 1 ? 0.3 : 0)), 0.5, 0.45, M.Wood, [0.12, 0.92, M.Tape]);
}

/** How far apart players sit on the bench. */
export const SEAT = 16;
/** Seven players waiting for a shift, facing forward along the bench. */
export function drawBench(s: Mold): void {
  for (let i = 0; i < 7; i++) {
    const r = (i - 3) * SEAT;
    const lean = [0, 1.5, 0.5, 2, 0, 1, 2][i]!;
    trunk(s, [0, r, 10], [lean, r, 18], 1.6, 2.6, 3.8, 4);
    for (const side of [-1, 1]) {
      s.ball([lean, r + side * 5, 19], 3.2, M.Jersey);
      shorts(s, [1, r + side * 3, 8], [8, r + side * 3, 8], side);
      s.limb([8.4, r + side * 3, 7], [8.4, r + side * 3, 4], 2.4, 2, M.Jersey, ...stripes(s, 0.2, 0.8));
      boot(s, [9.6, r + side * 3, 3], [1, 0, 0], [0, 0, 1]);
      s.limb([lean, r + side * 6, 17], [8, r + side * 3, 11], 2.6, 2.4, M.Jersey, ...stripes(s, 0.35, 0.7));
      s.ball([8.5, r + side * 2.5, 11], 2.7, M.Glove);
    }
    noggin(s, [lean + 1.5, r, 26], true);
    // Everybody holds a stick upright between their knees, blade at the top.
    drawStick(s, stickAt([10.4, r - 0.4, 1], [-0.02, 0.05, 1], [1, 0, 0]));
  }
  s.chest = frame([1, 0, 18], [0.1, 0, 1]);
  s.head = frame([2.3, 0, 26]);
}

/** A coach in a suit, or an official: standing with folded arms, or seated at a table. */
export function drawStaff(s: Mold, seated: boolean): void {
  const z = seated ? -9 : 0;
  for (const side of [-1, 1]) {
    const socket: P3 = [-0.5, side * 2.4, 17 + z];
    const knee: P3 = seated ? [7, side * 2.8, 17 + z] : [0.8, side * 2.8, 10];
    const foot: P3 = seated ? [7.5, side * 2.8, 2] : [0, side * 3, 2];
    s.limb(socket, knee, 2.9, 2.4, M.Pants);
    s.limb(knee, foot, 2.3, 1.8, M.Pants);
    s.limb(add(foot, -0.8, 0, -0.6), add(foot, 2.6, 0, -0.8), 1.4, 1.2, M.Skate);
    // Arms folded, or resting on the table.
    const elbow: P3 = seated ? [2.4, side * 6, 21 + z] : [2, side * 6.2, 21.5];
    const hand: P3 = seated ? [8, side * 3.4, 20 + z] : [5.2, -side * 2, 23.2 + side * 0.8];
    s.limb([0, side * 5, 27 + z], elbow, 2.5, 2.1, M.Jersey);
    s.limb(elbow, hand, 2.1, 1.8, M.Jersey, [0.9, 1, M.White]);
    s.ball(hand, 1.7, M.Skin);
  }
  trunk(s, [0, 0, 19 + z], [0.4, 0, 27 + z], 2.4, 3.6, 3, 3.2, 0.82);
  s.limb([0.5, 0, 28 + z], [1, 0, 33 + z], 1.9, 1.9, M.Skin);
  noggin(s, [1.2, 0, 35.5 + z], false);
}

/** Somebody wrapped up warm: a long coat, a scarf and a woolly hat with a bobble. */
export function drawFolk(s: Mold, way: 'stand' | 'sit' | 'cheer'): void {
  const sit = way === 'sit';
  const z = sit ? -9 : 0;
  for (const side of [-1, 1]) {
    const socket: P3 = [-0.4, side * 2.4, 16 + z];
    const knee: P3 = sit ? [7, side * 2.9, 16.4 + z] : [0.6, side * 2.7, 9.6];
    const foot: P3 = sit ? [7.6, side * 2.9, 2 + z] : [0, side * 3, 2];
    s.limb(socket, knee, 2.9, 2.5, M.Pants);
    s.limb(knee, foot, 2.4, 2, M.Pants);
    s.limb(add(foot, -0.8, 0, -0.2), add(foot, 2.6, 0, -0.6), 1.9, 1.6, M.Skate);
    // Hands in pockets, round a hot mug, or in the air.
    const shoulder: P3 = [0, side * 4.6, 27 + z];
    const elbow: P3 = way === 'cheer' ? [1.6, side * 8, 31] : sit ? [2.6, side * 6, 21 + z] : [-0.6, side * 7, 21.4];
    const hand: P3 = way === 'cheer' ? [2.4, side * 7, 38.6] : sit ? [7, side * 1.6, 22.6 + z] : [2.4, side * 5.4, 17.4];
    s.limb(shoulder, elbow, 2.7, 2.4, M.Jersey);
    s.limb(elbow, hand, 2.3, 2.1, M.Jersey);
    s.ball(hand, 1.9, M.Glove);
  }
  if (sit) s.limb([8.6, 0, 21.8 + z], [8.6, 0, 24.4 + z], 1.4, 1.4, M.White);
  // The coat, longer than any jacket.
  for (const r of [-2, 0, 2]) s.limb([0, r, 14 + z], [0.3, r * 1.2, 27 + z], 3.7, 3.3, M.Jersey);
  s.limb([0.8, 0, 29.6 + z], [0.8, 0, 30.4 + z], 3, 2.8, M.Trim);
  s.limb([3.3, 1.4, 29 + z], [3.9, 1.8, 23.4 + z], 1.1, 1.2, M.Trim);
  const head: P3 = [1.2, 0, 35 + z];
  noggin(s, head, false);
  s.ball(add(head, -0.5, 0, 1.7), 3.55, M.Helmet);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.ball(add(head, -0.4 + Math.cos(a) * 2.9, Math.sin(a) * 2.9, 1.5), 0.95, M.Trim);
  }
  s.ball(add(head, -0.9, 0, 5.4), 1.5, M.Trim);
}

/** A good dog, standing up or bouncing. It wears a scarf too. */
export function drawDog(s: Mold, leap: boolean): void {
  const lift = leap ? 3 : 0;
  s.limb([-6, 0, 10 + lift * 0.3], [4.4, 0, 11 + lift], 3.4, 3.8, M.Jersey);
  for (const side of [-1, 1]) {
    s.limb([-6, side * 2, 9], leap ? [-9, side * 2.2, 1.2] : [-6.4, side * 2.2, 1.2], 1.8, 1.2, M.Jersey);
    s.limb([4, side * 2, 9 + lift], leap ? [8, side * 2.2, 6] : [4.4, side * 2.2, 1.2], 1.7, 1.2, M.Jersey);
    s.limb([7.6, side * 2.4, 19.6 + lift], [7, side * 3.4, 15.8 + lift], 1.3, 1.5, M.Pants);
  }
  s.limb([4.6, 0, 13 + lift], [7, 0, 16 + lift], 2.8, 2.6, M.Jersey);
  s.limb([5.4, -1.4, 13.6 + lift], [5.4, 1.4, 13.6 + lift], 2.6, 2.6, M.Trim);
  s.ball([8.2, 0, 17.8 + lift], 3, M.Jersey);
  s.limb([10, 0, 16.8 + lift], [12.4, 0, 16.4 + lift], 1.8, 1.5, M.Jersey);
  s.ball([13.6, 0, 17 + lift], 0.9, M.Tape);
  for (const side of [-1, 1]) s.ball([10.6, side * 1.3, 18.8 + lift], 0.55, M.Tape);
  s.limb([-9, 0, 12], [-12.4, leap ? 2 : 0, 17.6], 1.3, 1, M.Jersey);
}

export function drawPuck(s: Mold): void {
  // Flat on top with a round edge: a ring of balls, filled in level with them.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    s.ball([Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.85], 0.8, M.Tape);
  }
  for (const [ring, n] of [[1.5, 14], [0.8, 8], [0, 1]] as const) {
    for (let i = 0; i < n; i++) s.ball([Math.cos((i / n) * Math.PI * 2) * ring, Math.sin((i / n) * Math.PI * 2) * ring, 0.75], 0.88, M.Tape);
  }
}
