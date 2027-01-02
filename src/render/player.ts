import { add, along, cross, frame, joint, M, mix, Mold, sub, unit } from './mold';
import type { Band, P3 } from './mold';
import { weaveBoot, weaveCollar, weaveFist, weaveGrip, weaveCuff, weaveNeck, weaveShorts, weaveSleeve, weaveSock, weaveStick, weaveSweater } from './gear';
import type { Hoop } from './gear';
import { weaveCage } from './mask';
import { Gear } from './weave';

/**
 * One hockey player, from the bones out. `skeleton` works out where everything
 * goes from the hips, how far the back is tipped and which way it is turned,
 * and the rest of this file dresses those bones: in balls for the high playing
 * view, and in the meshes of gear.ts for close-ups. Skaters, goalies, fighters and
 * champions are all this one player, in the poses of body.ts.
 *
 * The measurements are those of a man of 1.86 m in full gear. One unit is about
 * four and a half centimetres.
 */
interface Build {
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
export const GOALIE: Build = { ...SKATER, shoulders: 5.3, neck: 4.4, head: 0.82, pads: 1.3, sleeves: 1.28 };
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
  /** How far the front of the sweater is pushed out and up by the thighs, for somebody in a crouch. */
  lap?: number;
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
export const stripes = (from: number, to: number): Band[] => [[from, to, M.Trim]];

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
  if (s.weave) return weaveStick(s.weave, k.butt, k.heel, k.dir, k.blade, k.tall, k.face, BLADE);
  s.limb(k.butt, k.heel, 0.72, 0.72, M.Wood);
  s.limb(k.heel, along(k.heel, [k.blade, BLADE], [k.face, 0.9]), 0.95, 0.95, M.Tape);
}

/** Four fingers and a thumb, closed into a fist. `m` is a glove or bare skin. */
export function fist(s: Mold, hand: P3, elbow: P3, size: number, m: M): void {
  if (s.weave) return weaveFist(s.weave, hand, elbow, size, m);
  const out = unit(sub(hand, elbow));
  const side = unit(cross(out, [0.2, 0, 1]));
  const over = cross(side, out);
  s.ball(hand, size * 0.86, m);
  for (let i = 0; i < 4; i++) {
    const across = (i - 1.5) * size * 0.43;
    s.ball(along(hand, [out, size * 0.55], [side, across], [over, size * 0.3]), size * 0.42, m);
    s.ball(along(hand, [out, size * 0.72], [side, across], [over, -size * 0.25]), size * 0.38, m);
  }
  s.ball(along(hand, [side, -Math.sign(hand[1] || 1) * size * 0.75], [over, size * 0.35]), size * 0.42, m);
}

/** Radius of a sleeve at the shoulder, the elbow and the wrist. Elbow pads fill it out. */
export const SLEEVE = [2.3, 1.95, 1.55] as const;

/** Shoulder to hand, with the elbow bending towards `pole`. Holds a stick if `shaft` says which way it runs. */
export function arm(s: Mold, k: Skeleton, i: 0 | 1, hand: P3, pole: P3, shaft?: P3): void {
  const elbow = joint(k.shoulders[i], hand, SKATER.upper, SKATER.fore, pole);
  sleeve(s, k, i, elbow, mix(elbow, hand, 0.66));
  if (!s.weave) return s.ball(mix(elbow, hand, 0.96), 1.9, M.Glove);
  if (shaft) return weaveGrip(s.weave, hand, elbow, shaft);
  fist(s, hand, elbow, 1.75, M.Glove);
  weaveCuff(s.weave, elbow, hand, [0, i ? 1 : -1, 0.4]);
}

/** A sleeve from the shoulder to where it stops on the forearm, with stripes below the elbow. */
export function sleeve(s: Mold, k: Skeleton, i: 0 | 1, elbow: P3, end: P3): void {
  const shoulder = k.shoulders[i];
  const size = k.build.sleeves;
  if (s.weave) {
    const root = along(k.chest, [k.side, (i * 2 - 1) * 1.9 * k.build.pads], [k.up, 0.62], [k.ahead, 0.1]);
    return weaveSleeve(s.weave, root, shoulder, elbow, end, size, !!i);
  }
  s.limb(shoulder, elbow, SLEEVE[0] * size, SLEEVE[1] * size, M.Jersey);
  s.ball(add(elbow, 0, 0, -0.15), SLEEVE[1] * size + 0.12, M.Jersey);
  s.limb(elbow, end, SLEEVE[1] * size, SLEEVE[2] * size, M.Jersey, ...stripes(0.16, 0.66));
}

/** A boot, holder and blade. `foot` is the middle of the boot, `toe` the way it points, and `up` towards the shin. */
export function boot(s: Mold, foot: P3, toe: P3, up: P3): void {
  if (s.weave) return weaveBoot(s.weave, foot, toe, up);
  const at = (t: number, u: number): P3 => along(foot, [toe, t], [up, u]);
  s.limb(at(-1.9, 0), at(2.5, -0.3), 1.45, 1.15, M.Skate);
  s.limb(at(-1.5, 0.7), at(-1.25, 2.9), 1.6, 1.45, M.Skate);
  s.limb(at(-3.1, -2.2), at(3.7, -2.2), 0.6, 0.6, M.Steel);
}

/** Where a foot is, and how far it is turned out and tipped onto its toe. */
export interface Foot { at: P3; turn?: number; tip?: number }

/** Radius of the padded shorts at the hip and the hem, and of the leg at the knee. */
export const SHORTS = [2.9, 2.85] as const;
const LEG = [1.95] as const;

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
  shin(s, knee, ankle, toe, socket);
  boot(s, foot, toe, up);
}

/** Padded shorts, square at the hem and wider there than the leg, with a stripe down the outside. */
export function shorts(s: Mold, socket: P3, knee: P3, side: number): void {
  if (s.weave) return weaveShorts(s.weave, socket, knee, side);
  const hem = mix(socket, knee, 0.72);
  s.limb(socket, hem, SHORTS[0], SHORTS[1], M.Pants);
  s.limb(hem, knee, LEG[0], LEG[0], M.Jersey);
}

/** A knee cup and a shin guard under a striped sock. `toe` is the way they face, and `socket` the hip above. */
export function shin(s: Mold, knee: P3, ankle: P3, toe: P3, socket: P3): void {
  if (s.weave) return weaveSock(s.weave, mix(socket, knee, 0.7), knee, ankle, toe);
  const down = unit(sub(ankle, knee));
  const off = toe[0] * down[0] + toe[1] * down[1] + toe[2] * down[2];
  const front = unit(along(toe, [down, -off]));
  s.limb(knee, ankle, LEG[0] - 0.1, 1.3, M.Jersey, ...stripes(0.34, 0.72));
  s.ball(along(knee, [front, 0.6]), LEG[0], M.Jersey);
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
  if (s.weave) {
    weaveSweater(s.weave, hoopsOf(k, low), pads);
    return;
  }
  /** Where each hoop is, how far its middle reaches out to the sides, how thick it is, and how much it has turned with the shoulders. */
  const hoops: readonly (readonly [P3, number, number, number])[] = [
    [along(hip, [low, 1]), 2.3, 3.05, 0],
    [along(hip, [up, 4.2]), 1.98, 2.82, 0.35],
    [along(hip, [up, back * 0.66]), 2.75, 3, 0.75],
    [along(hip, [up, back]), 2.7, 2.6, 1],
  ];
  const [rise, gap] = [1.25, 1.2];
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

/** The same sweater as a tube of cloth: over the slope of the shoulders, down the ribs, and out over the shorts. */
function hoopsOf(k: Skeleton, low: P3): Hoop[] {
  const { hold: { hip, dip = 0 }, build: { back, pads, nape }, chest, up, side, ahead, hips } = k;
  /** On the spine, `u` above the shoulders. The hoops there tip with a dropped shoulder. */
  const tilt = unit(along(side, [up, -dip / 4.35]));
  const over = (u: number, wide: number, deep: number, v: number, f = 0): Hoop => ({ at: along(chest, [up, u], [ahead, f]), across: tilt, wide: wide * pads, deep: deep * pads, v, up });
  const { lap = 0 } = k.hold;
  // A chest protector is squarer at the shoulders, and thicker, but the hem stays close behind.
  const bulk = pads > 1.2 ? 1 : 0;
  // Pulled up in front by the thighs of somebody in a crouch.
  const hem = lap ? unit(add(low, -lap * 0.55, 0, 0)) : undefined;
  const lift = nape - 1.5;
  const down = (t: number, wide: number, deep: number, turned: number, v: number, f = 0): Hoop =>
    ({ at: along(hip, [up, back * t], [ahead, f]), across: unit(mix(hips, side, turned)), wide: wide * pads, deep: deep * pads, v });
  return [
    over(2.42 + lift, 1.95, 1.8, 0, 0.1), over(2.02 + lift, 2.9 + bulk * 0.35, 2.1, 0.05, 0.1), over(1.45 + lift * 0.5 + bulk * 0.15, 4.3 + bulk * 0.5, 2.42, 0.11, 0.05), over(0.5, 5.35 + bulk * 0.25, 2.72 + bulk * 0.12, 0.18),
    down(0.86, 5.6 + bulk * 0.1, 3.02 + bulk * 0.12, 0.95, 0.27, 0.08), down(0.66, 5.45, 3.12 + bulk * 0.1, 0.75, 0.4, 0.05), down(0.42, 5.05, 3.02, 0.4, 0.57), down(0.2, 5.02, 3.08, 0.12, 0.72),
    { at: add(along(hip, [low, 0.4]), lap * 1.7 + bulk * 0.5, 0, 0), across: hips, wide: 5.35 * pads, deep: 3.55 * pads + lap * 1.7 - bulk * 0.5, v: 0.86, up: hem },
    { at: add(along(hip, [low, -1.9]), lap * 3.6 + bulk * 0.8, 0, 0), across: hips, wide: 5.5 * pads, deep: 3.95 * pads + lap * 3.4 - bulk * 0.9, v: 1, up: hem },
  ];
}

/** A ribbed collar, a short neck, and a head looking where they are going. */
export function top(s: Mold, k: Skeleton, helmet: boolean, face: P3 = [0, 0, 1], size = k.build.head): void {
  const { nape, up, side, ahead, head } = k;
  const [from, to] = [along(nape, [up, -0.6]), along(head, [[1, 0, 0], -0.5], [[0, 0, 1], -1])];
  if (s.weave) {
    weaveCollar(s.weave, nape, up, side, ahead, M.Trim);
    weaveNeck(s.weave, from, to);
  } else {
    for (const r of [-1.1, 0, 1.1]) s.ball(along(nape, [side, r], [up, 0.1]), 1.7, M.Trim);
    for (let i = 0; i <= 3; i++) s.ball(mix(from, to, i / 3), 1.6 - i * 0.05, M.Skin);
  }
  noggin(s, head, helmet, face, size);
}

/**
 * A head, `up` being the way it points. Up close it is a mesh of its own (see
 * head.ts), and from far away three balls with the face painted on.
 */
export function noggin(s: Mold, head: P3, helmet: boolean, up: P3 = [0, 0, 1], k = 1, hat = false): void {
  s.head = frame(head, up, k);
  const [uf, uu] = s.head.up;
  const at = (f: number, r: number, u: number): P3 => add(head, (f * uu + u * uf) * k, r * k, (u * uu - f * uf) * k);
  const ball = (f: number, r: number, u: number, size: number, m: M) => s.ball(at(f, r, u), size * k, m);
  if (!s.weave) {
    ball(1.3, 0, -1.7, 2.75, M.Face);
    ball(0, 0, 0.9, 3.4, helmet ? M.Helmet : M.Hair);
    ball(-1.3, 0, 0, 3.2, helmet ? M.Helmet : M.Hair);
    return;
  }
  s.heads.push({ at: s.head, wears: helmet ? 'helmet' : hat ? 'hat' : 'hair' });
  if (!helmet) return;
  // Straps from the temples, along the jaw, to a cup under the chin.
  for (const side of [-1, 1]) {
    const path = [[0.45, 2.95, 0.3], [0.62, 2.78, -1.4], [0.85, 2.45, -3.1], [1.35, 1.5, -4.35], [1.9, 0, -5]] as const;
    for (let i = 0; i < 4; i++) s.weave.bar(at(path[i]![0], path[i]![1] * side, path[i]![2]), at(path[i + 1]![0], path[i + 1]![1] * side, path[i + 1]![2]), 0.19 * k, 0.19 * k, M.Tape, Gear.plain, { around: 6 });
  }
}

/** A goalie's head inside a mask with bars across the front. */
export function masked(s: Mold, head: P3, up: P3, k: number): void {
  s.head = frame(head, up, k);
  const [uf, uu] = s.head.up;
  s.heads.push({ at: s.head, wears: 'mask' });
  weaveCage(s.weave!, ([f, r, u]) => add(head, (f * uu + u * uf) * k, r * k, (u * uu - f * uf) * k), k);
}
