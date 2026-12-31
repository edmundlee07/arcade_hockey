import { add, along, cross, frame, joint, M, mix, Mold, sub, unit } from './mold';
import type { Band, P3 } from './mold';

/**
 * One hockey player, from the bones out. `skeleton` works out where everything
 * goes from the hips, how far the back is tipped and which way it is turned,
 * and the rest of this file dresses those bones. Skaters, goalies, fighters and
 * champions are all this one player, in the poses of body.ts.
 *
 * The measurements are those of a man of 1.86 m in full gear. One unit is about
 * four and a half centimetres.
 */
export interface Build {
  /** Hip to knee, knee to ankle, and hips to the line of the shoulders. */
  thigh: number; shin: number; back: number;
  /** Shoulder to elbow, and elbow to the middle of a fist. */
  upper: number; fore: number;
  /** From the middle out to each hip joint and each shoulder joint. */
  hips: number; shoulders: number;
  /** From the shoulder line up to the bottom of the neck, and from there to the middle of the head. */
  nape: number; neck: number;
  /** Size of the head. */
  head: number;
  /** How thick the gear is on the body, and on the arms. */
  pads: number; sleeves: number;
}
export const SKATER: Build = {
  thigh: 9.5, shin: 9.5, back: 10.4, upper: 7.2, fore: 7.2, hips: 2.15, shoulders: 4.35, nape: 1.5, neck: 3.85, head: 0.67, pads: 1, sleeves: 1,
};
/** The same player in a chest protector. */
export const GOALIE: Build = { ...SKATER, shoulders: 5.1, neck: 4.4, head: 0.82, pads: 1.24, sleeves: 1.22 };
export const { thigh: THIGH, shin: SHIN } = SKATER;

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
export const BODY = 1.1;

/** How a body is held. Angles are in radians, and turns are to the left. */
export interface Hold {
  /** The middle of the hips. */
  hip: P3;
  /** How far the back is tipped forward. */
  lean: number;
  /** Which way the hips and the shoulders are turned. */
  square?: number; twist?: number;
  /** Which way it tips, if not halfway between the two. */
  way?: number;
  /** How far the right shoulder drops below the left. */
  dip?: number;
  /** How much of the lean the neck follows. The rest is lifting the chin to look ahead. */
  crane?: number;
}
/** Where the joints are. `up`, `side` and `ahead` belong to the chest. */
export interface Skeleton { hold: Hold; build: Build; way: number; chest: P3; up: P3; side: P3; ahead: P3; hips: P3; nape: P3; head: P3; shoulders: readonly [left: P3, right: P3] }

export function skeleton(hold: Hold, build: Build = SKATER): Skeleton {
  const { hip, lean, square = 0, twist = 0, way = (square + twist) / 2, dip = 0, crane = 0.6 } = hold;
  const tipped = (by: number): P3 => [Math.sin(by) * Math.cos(way), -Math.sin(by) * Math.sin(way), Math.cos(by)];
  const up = tipped(lean);
  const across: P3 = [Math.sin(twist), Math.cos(twist), 0];
  const side = unit(along(across, [up, -(across[0] * up[0] + across[1] * up[1])]));
  const ahead = cross(side, up);
  const chest = along(hip, [up, build.back]);
  const nape = along(chest, [up, build.nape]);
  // The head looks straight on, whichever way the shoulders are.
  const head = add(along(nape, [tipped(lean * crane), build.neck]), 0.35, 0, 0);
  // Holding a stick brings the shoulders forward.
  const shoulder = (s: number): P3 => along(chest, [side, s * build.shoulders], [ahead, 0.45], [up, -s * dip]);
  return { hold, build, way, chest, up, side, ahead, hips: [Math.sin(square), Math.cos(square), 0], nape, head, shoulders: [shoulder(-1), shoulder(1)] };
}

/** Stripes round an arm or a sock. */
export const stripes = (s: Mold, from: number, to: number): Band[] => {
  if (!s.fine) return [[from, to, M.Trim]];
  const edge = (to - from) * 0.24;
  return [[from, from + edge, M.Third], [to - edge, to, M.Third], [from, to, M.Trim]];
};

/** One rigid stick. `tall` is up the blade, and `face` is out of its front. */
export interface Stick { butt: P3; heel: P3; toe: P3; dir: P3; blade: P3; tall: P3; face: P3 }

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
export function stickOnIce(turn: number, puck: P3): Stick {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const heel: P3 = [puck[0] - n * 3.4 - c * 3.2, puck[1] + c * 3.4 - n * 3.2, 0.95];
  const dir: P3 = [c * Math.cos(LIE), n * Math.cos(LIE), -Math.sin(LIE)];
  return stickAt(along(heel, [dir, -SHAFT]), dir);
}

/** A straight shaft, taped at the top, and a thin blade with a slight curve. */
export function drawStick(s: Mold, k: Stick): void {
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
export function fist(s: Mold, hand: P3, elbow: P3, size: number, m: M): void {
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

/** Radius of a sleeve at the shoulder, the elbow and the wrist. Elbow pads fill it out. */
export const SLEEVE = [2.3, 1.95, 1.55] as const;

/** Shoulder to hand, with the elbow bending towards `pole`. Holds a stick if `shaft` says which way it runs. */
export function arm(s: Mold, shoulder: P3, hand: P3, pole: P3, shaft?: P3): void {
  const elbow = joint(shoulder, hand, SKATER.upper, SKATER.fore, pole);
  s.limb(shoulder, elbow, SLEEVE[0], SLEEVE[1], M.Jersey);
  s.ball(add(elbow, 0, 0, -0.15), SLEEVE[1] + 0.12, M.Jersey);
  s.limb(elbow, mix(elbow, hand, 0.64), SLEEVE[1], SLEEVE[2], M.Jersey, ...stripes(s, 0.12, 0.62));
  if (!s.fine) {
    s.ball(mix(elbow, hand, 0.96), 2.05, M.Glove);
    return;
  }
  // The cuff of the glove, in two padded rolls with an edge.
  s.limb(mix(elbow, hand, 0.58), mix(elbow, hand, 0.61), 1.9, 1.9, M.Third);
  s.limb(mix(elbow, hand, 0.64), mix(elbow, hand, 0.76), 1.95, 1.75, M.Glove);
  s.limb(mix(elbow, hand, 0.8), mix(elbow, hand, 0.92), 1.55, 1.65, M.Glove);
  if (shaft) grip(s, hand, elbow, shaft);
  else fist(s, hand, elbow, 1.95, M.Glove);
}

/** A boot, holder and blade. `foot` is the middle of the boot, `toe` the way it points, and `up` towards the shin. */
export function boot(s: Mold, foot: P3, toe: P3, up: P3): void {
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
export interface Foot { at: P3; turn?: number; tip?: number }

/** Radius of the padded shorts at the hip and the hem, and of the leg at the knee, calf and ankle. */
export const SHORTS = [2.95, 2.7] as const;
const LEG = [1.95, 1.62, 1] as const;

/** Both legs, from the hips to where each skate is. */
export function legs(s: Mold, k: Skeleton, feet: readonly [left: Foot, right: Foot]): void {
  for (const side of [-1, 0, 1]) s.ball(along(k.hold.hip, [k.hips, side * k.build.hips * 0.8], [k.up, 0.2]), SHORTS[0], M.Pants);
  for (const i of [0, 1] as const) leg(s, along(k.hold.hip, [k.hips, (i * 2 - 1) * k.build.hips]), feet[i], i * 2 - 1);
}

/** Hip to skate: padded shorts, a knee cup, a shin pad under a striped sock, and a skate. */
export function leg(s: Mold, socket: P3, { at: foot, turn = 0, tip = 0 }: Foot, side: number): void {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const toe: P3 = [c * Math.cos(tip), n * Math.cos(tip), -Math.sin(tip)];
  const up: P3 = [c * Math.sin(tip), n * Math.sin(tip), Math.cos(tip)];
  const ankle = along(foot, [up, 2], [toe, -1.4]);
  const knee = joint(socket, ankle, THIGH, SHIN, [Math.cos(turn * 0.6), Math.sin(turn * 0.6), 0.2]);
  shorts(s, socket, knee, side);
  shin(s, knee, ankle, toe);
  boot(s, foot, toe, up);
}

/** Padded shorts that stop just above the knee, with a stripe down the outside. */
export function shorts(s: Mold, socket: P3, knee: P3, side: number): void {
  const hem = mix(socket, knee, 0.72);
  s.limb(socket, hem, SHORTS[0], SHORTS[1], M.Pants);
  if (s.fine) {
    s.limb(add(socket, 0, side * 2.15, 0), add(hem, 0, side * 1.8, 0), 0.95, 0.95, M.Trim);
    s.limb(mix(socket, knee, 0.74), mix(socket, knee, 0.77), 2.5, 2.45, M.Third);
  }
  s.limb(hem, knee, LEG[0], LEG[0], M.Jersey);
}

/** The bands of a limb that fall on one part of it. */
const halves = (bands: readonly Band[], from: number, to: number): Band[] =>
  bands.map(([a, b, m]) => [(a - from) / (to - from), (b - from) / (to - from), m]);

/** A hard knee cup and a flat shin guard, both under the sock, over a narrower calf. `toe` is the way they face. */
export function shin(s: Mold, knee: P3, ankle: P3, toe: P3): void {
  const down = unit(sub(ankle, knee));
  const off = toe[0] * down[0] + toe[1] * down[1] + toe[2] * down[2];
  const front = unit(along(toe, [down, -off]));
  const bands = stripes(s, 0.32, 0.68);
  s.limb(knee, ankle, LEG[0] - 0.1, 1.3, M.Jersey, ...bands);
  if (!s.fine) {
    s.ball(along(knee, [front, 0.6]), LEG[0], M.Jersey);
    return;
  }
  s.limb(along(knee, [front, 0.6], [down, -0.3]), along(knee, [front, 0.75], [down, 1.1]), LEG[0] - 0.1, LEG[0] - 0.15, M.Jersey);
  const across = cross(front, down);
  for (const r of [-0.7, 0.7]) {
    // Widest at the calf, then in to the ankle.
    const calf = along(mix(knee, ankle, 0.4), [front, 0.35], [across, r]);
    s.limb(along(knee, [front, 0.55], [across, r * 0.9]), calf, LEG[1] - 0.05, LEG[1], M.Jersey, ...halves(bands, 0, 0.4));
    s.limb(calf, along(ankle, [front, 0.35], [across, r * 0.55], [down, -0.7]), LEG[1], LEG[2], M.Jersey, ...halves(bands, 0.4, 1));
  }
  // Tape round the top of the pad, to keep it in place.
  s.limb(along(mix(knee, ankle, 0.2), [front, 0.35]), along(mix(knee, ankle, 0.23), [front, 0.35]), 2, 1.98, M.White);
}

/**
 * The sweater: narrow at the waist, wide at the ribs, and hanging loose over the
 * top of the shorts. It is lined up with the picture painted on it.
 */
export function sweater(s: Mold, k: Skeleton): void {
  const { hold: { hip, lean, twist = 0 }, build: { back, pads }, way, up, chest } = k;
  const [cos, sin] = [Math.cos(twist), Math.sin(twist)];
  s.chest = frame(chest, [up[0] * cos - up[1] * sin, 0, up[2]], 1.01 * pads, twist);
  // The bottom of it hangs straighter than the back does.
  const hang = lean * 0.5;
  const low: P3 = [Math.sin(hang) * Math.cos(way), -Math.sin(hang) * Math.sin(way), Math.cos(hang)];
  /** Where each hoop is, how far its middle reaches out to the sides, how thick it is, and how much it has turned with the shoulders. */
  const hoops: readonly (readonly [P3, number, number, number])[] = [
    [along(hip, [low, 1]), 2.3, 3.05, 0],
    [along(hip, [up, 4.2]), 1.98, 2.82, 0.35],
    [along(hip, [up, back * 0.66]), 2.75, 3, 0.75],
    [along(hip, [up, back]), 2.7, 2.6, 1],
  ];
  const [rise, gap] = s.fine ? [0.85, 0.9] : [1.25, 1.2];
  for (let i = 1; i < hoops.length; i++) {
    const [a, b] = [hoops[i - 1]!, hoops[i]!];
    const n = Math.ceil(Math.hypot(...sub(b[0], a[0])) / rise);
    for (let j = i > 1 ? 1 : 0; j <= n; j++) {
      const t = j / n;
      const [wide, thick, turned] = [1, 2, 3].map((v) => (a[v] as number) + ((b[v] as number) - (a[v] as number)) * t) as [number, number, number];
      const across = unit(mix(k.hips, k.side, turned));
      const row = (x: number) => s.ball(along(mix(a[0], b[0], t), [across, x * pads]), thick * pads, M.Sweater);
      for (let x = -wide; x < wide; x += gap) row(x);
      row(wide);
    }
  }
  // Shoulder pads under it, sloping down from the neck.
  for (const [i, shoulder] of k.shoulders.entries()) {
    const size = SLEEVE[0] * k.build.sleeves + 0.1;
    s.limb(shoulder, along(chest, [k.side, (i * 2 - 1) * 1.5 * pads], [up, 0.9]), size, size * 0.82, M.Sweater);
  }
}

/** A ribbed collar, a short neck, and a head looking where they are going. */
export function top(s: Mold, k: Skeleton, helmet: boolean, face: P3 = [0, 0, 1], size = k.build.head): void {
  const { nape, up, side, ahead, head } = k;
  if (s.fine) {
    for (let a = 0; a < Math.PI * 2; a += 0.15) {
      // Lower in front.
      s.ball(along(nape, [ahead, 0.25 + Math.cos(a) * 1.75], [side, Math.sin(a) * 1.95], [up, 0.75 - Math.cos(a) * 0.5]), 0.5, M.Trim);
    }
  } else for (const r of [-1.1, 0, 1.1]) s.ball(along(nape, [side, r], [up, 0.1]), 1.7, M.Trim);
  const [from, to] = [along(nape, [up, -0.6]), along(head, [[1, 0, 0], -0.5], [[0, 0, 1], -1])];
  const n = s.fine ? 10 : 3;
  // Wider at the bottom. Close together, so it has no ridges.
  for (let i = 0; i <= n; i++) s.ball(mix(from, to, i / n), 1.6 - (i / n) * 0.15, M.Skin);
  noggin(s, head, helmet, face, size);
}

/** A head, `up` being the way it points. The picture of the face is lined up with it. */
export function noggin(s: Mold, head: P3, helmet: boolean, up: P3 = [0, 0, 1], k = 1): void {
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
