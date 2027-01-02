import { bulk, STICK } from '../data/tuning';
import { add, along, cross, frame, fromCarried, joint, M, mix, Mold, sub, unit } from './mold';
import type { P3 } from './mold';
import { arm, BODY, boot, CARRY, drawStick, fist, GOALIE, leg, legs, masked, noggin, shin, SHAFT, shorts, SHIN, skeleton, SKATER, sleeve, stickAt, stickOnIce, stripes, sweater, THIGH, top } from './player';
import { weaveCollar, weaveCuff, weaveNeck, weaveShoe, weaveShorts, weaveSleeve, weaveSock, weaveSweater } from './gear';
import { weaveBigStick, weaveBlocker, weaveMitt, weavePad } from './goalie';
import { weaveCage } from './mask';
import type { Hoop } from './gear';
import { bent, Gear, square, Weave } from './weave';
import type { Ring } from './weave';
import type { Foot, Hold, Skeleton } from './player';

export { joint, M, MATERIALS, Mold } from './mold';
export type { Frame, P3 } from './mold';
export { BLADE, BODY, CARRY, LIE, SHAFT, SHIN, SKATER, skeleton, stickAt, THIGH } from './player';

/**
 * How everybody in the arena stands, skates, shoots, falls and fights. The
 * player in all of these poses is the one in player.ts.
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
export const Save = { Ready: 0, Shuffle: 1, Butterfly: 2, Left: 3, Right: 4, Hold: 5, Tall: 6, Beaten: 7, Raise: 8, Slam: 9, Drink: 10 } as const;

const smooth = (t: number): number => t * t * (3 - 2 * t);
/**
 * One leg of a stride, `t` going from 0 to 1. The skate pushes out to the side,
 * more than back, until the leg is straight. It comes in behind the body just
 * over the ice, then glides under the hips while the other leg pushes.
 */
export function stride(t: number, side: number): Foot {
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
export function carve(t: number, side: number): Foot {
  t -= Math.floor(t);
  const out = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) : 0;
  const swing = t < 0.6 ? Math.sin((t / 0.6) * Math.PI * 2) : 0;
  return { at: [1 + swing * 2.6, side * (4.2 + out * 5.4), 3], turn: side * -swing * 0.45 };
}

/** How a player holds themselves, and where their skates are. */
interface Stance extends Hold { feet: readonly [left: Foot, right: Foot] }

/**
 * Taken from photographs of professionals. The back is flat and never tips much
 * past 45 degrees, even for a face-off: they get low by bending their knees and
 * sitting back, with the head up and the chin near the collar.
 */
const STANCES: Record<number, Stance> = {
  [Pose.Glide]: { hip: [-2.4, 0, 20.4], lean: 0.6, twist: 0.26, way: 0, dip: 0.5, feet: [{ at: [2.2, -4.3, 3], turn: -0.1 }, { at: [0.4, 4.3, 3], turn: 0.12 }] },
  [Pose.Burst]: { hip: [-1.6, -1.5, 19], lean: 0.84, twist: 0.26, dip: 0.5, feet: [{ at: [2.8, -2.8, 3] }, { at: [-6.4, 10.6, 3.4], turn: 0.72, tip: 0.18 }] },
  // Side on, front shoulder to the net, with the weight on the back foot.
  [Pose.Windup]: { hip: [-2, -1.2, 20], lean: 0.44, square: -0.7, twist: -0.95, feet: [{ at: [7, -4.2, 3], turn: 0.5 }, { at: [-6.6, 2, 3], turn: 0.9 }] },
  // Stepping into it: the weight is on the front foot and the stick bites the ice.
  [Pose.Shoot]: { hip: [-0.6, -1.4, 19.2], lean: 0.74, square: -0.3, twist: -0.05, dip: 1, feet: [{ at: [5.2, -4, 3], turn: 0.2 }, { at: [-7, 4.6, 3.2], turn: 0.6, tip: 0.24 }] },
  // Everything has gone through, and the back leg swings up.
  [Pose.Follow]: { hip: [0.4, -1.8, 20.6], lean: 0.5, square: 0.25, twist: 0.62, feet: [{ at: [3, -3.2, 3] }, { at: [-9.4, 4.4, 7.2], turn: 0.45, tip: 0.8 }] },
  [Pose.Cheer]: { hip: [-0.8, 0, 23], lean: 0.02, feet: [{ at: [0.8, -4, 3], turn: -0.2 }, { at: [0, 4, 3], turn: 0.2 }] },
  // Hips and both skates side on to the slide, shoulders still square, throwing up snow.
  [Pose.Stop]: { hip: [-2.6, 0, 19], lean: 0.5, square: -0.85, twist: -0.1, dip: 0.4, feet: [{ at: [4.8, -2.6, 3], turn: 1.1 }, { at: [-4.4, 1.6, 3], turn: 1.1 }] },
  // Low for a face-off, sitting back, with the feet well outside the shoulders.
  [Pose.Draw]: { hip: [-5, 0, 18.4], lean: 0.86, twist: 0.3, way: 0.05, dip: 0.9, feet: [{ at: [1, -7.8, 3], turn: -0.32 }, { at: [-0.4, 7.8, 3], turn: 0.32 }] },
  // A sweep along the ice, with the weight going to the front foot.
  [Pose.Pass]: { hip: [-0.8, -1.4, 19.6], lean: 0.66, square: -0.1, twist: 0.32, dip: 0.6, feet: [{ at: [4.6, -3.8, 3], turn: 0.1 }, { at: [-5.8, 4.6, 3.1], turn: 0.5, tip: 0.18 }] },
  // A lunge, reaching as far as one arm and the stick will go.
  [Pose.Poke]: { hip: [-0.4, -0.8, 17.8], lean: 0.88, twist: -0.42, way: 0, feet: [{ at: [6.6, -3.4, 3] }, { at: [-7.4, 4.6, 3.2], turn: 0.5, tip: 0.24 }] },
  [Pose.Rest]: { hip: [-1, 0, 22.4], lean: 0.17, twist: 0.1, feet: [{ at: [0.9, -3.9, 3], turn: -0.2 }, { at: [-0.4, 3.9, 3], turn: 0.25 }] },
  [Pose.Hug]: { hip: [-1, 0, 22.4], lean: 0.2, feet: [{ at: [0.8, -3.8, 3], turn: -0.2 }, { at: [-0.4, 3.8, 3], turn: 0.25 }] },
  // Straight-backed and square, as in a team photo.
  [Pose.Stand]: { hip: [-0.5, 0, 23.2], lean: 0.03, feet: [{ at: [0.4, -3.9, 3], turn: -0.3 }, { at: [0.4, 3.9, 3], turn: 0.3 }] },
  // Bent over with the stick across the knees, looking at the ice.
  [Pose.Slump]: { hip: [-5, 0, 21], lean: 0.92, crane: 1.25, feet: [{ at: [0.2, -4.8, 3], turn: -0.2 }, { at: [0, 4.8, 3], turn: 0.2 }] },
};

/** One moment of a stride, `t` going from 0 to 1. */
function skating(t: number, gait: number): Stance {
  // Weight goes over the leg that isn't pushing, and stays low.
  const over = Math.sin(t * Math.PI * 2);
  if (gait === Gait.Left || gait === Gait.Right) {
    // Low, with the shoulders leading into the turn.
    const side = gait === Gait.Left ? -1 : 1;
    return { hip: [-2.2, side, 19], lean: 0.7, twist: 0.24 - side * 0.2, way: 0, dip: 0.4, feet: crossover(t, side) };
  }
  // Sitting back with the chest up, watching the play.
  if (gait === Gait.Back) return { hip: [-3.6, over, 18.6], lean: 0.44, twist: -0.12, way: 0, feet: [carve(t + 0.5, -1), carve(t, 1)] };
  return { hip: [-2, -1.6 * over, 19.6], lean: 0.7, twist: 0.24 + 0.1 * over, way: 0, dip: gait === Gait.Free ? 0 : 0.5, feet: [stride(t + 0.5, -1), stride(t, 1)] };
}

/** A skater, `pose` being one of `Pose` or, below 6, a point in the stride. */
export function drawSkater(s: Mold, pose: number, gait: number = Gait.Both): void {
  if (pose === Pose.Tumble || pose === Pose.Flat || pose === Pose.Kneel || pose === Pose.Fist) return drawFallen(s, pose, true);
  const striding = pose < 6;
  const t = pose / 6;
  const stance = striding ? skating(t, gait) : STANCES[pose]!;
  const k = skeleton(stance);
  const right = k.shoulders[1];
  legs(s, k, stance.feet);
  sweater(s, k);

  /** One hand on the stick. */
  const loose = striding && (gait === Gait.Free || gait === Gait.Back);
  const reach = STICK.reach / BODY / bulk;
  const puck: P3 = [reach, CARRY, 0];
  /** How far down the shaft the lower hand is. */
  let lower = pose === Pose.Draw ? 0.6 : 0.46;
  /** And how far down it the top hand is, in units. Lower when they are lower. */
  const grip = pose === Pose.Draw ? 6 : pose === Pose.Burst || (striding && !loose) ? 3 : 1.8;
  let stick = stickOnIce(pose === Pose.Stop ? 0.7 : pose === Pose.Draw ? 0.8 : 0.95, puck);
  /** Arms swing against the legs. */
  const swing = Math.cos((t - 0.46) * Math.PI * 2);
  const high = pose === Pose.Cheer || pose === Pose.Hug;
  if (pose === Pose.Windup) {
    stick = stickAt([4.4, 7.4, 23.4], [-0.5, 0.35, 0.79], [-0.4, 0, 1]);
    lower = 0.5;
  } else if (pose === Pose.Follow) {
    stick = stickAt([8, -1, 21.6], [0.86, -0.34, 0.16]);
    lower = 0.46;
  } else if (pose === Pose.Cheer) {
    const up: P3 = unit([0.12, 0.3, 1]);
    stick = stickAt(along([1.8, 9.2, 42], [up, -5]), up, [1, 0, 0]);
  } else if (pose === Pose.Pass) {
    stick = stickAt([9, -4.2, 17.6], [0.74, 0.2, -0.642]);
    lower = 0.46;
  } else if (pose === Pose.Poke) {
    stick = stickAt([14.6, -3.2, 12], [0.88, 0.13, -0.457]);
  } else if (pose === Pose.Rest) {
    // Across the front of the legs.
    stick = stickAt([5.8, -5.6, 24], [0.12, 0.88, -0.46]);
    lower = 0.4;
  } else if (pose === Pose.Stand) {
    // Held low in front, with the blade resting on the ice.
    stick = stickAt([4.6, -4.8, 25.7], [0.2, 0.55, -0.81]);
    lower = 0.4;
  } else if (pose === Pose.Slump) {
    stick = stickAt([6.6, -9.4, 16.4], [0, 1, 0.01], [1, 0, 0]);
    lower = 0.62;
  } else if (pose === Pose.Hug) {
    const up: P3 = unit([-0.15, 0.4, 1]);
    stick = stickAt(along([9.6, 5.6, 32], [up, -5]), up, [1, 0, 0]);
  } else if (striding && gait === Gait.Back) {
    // One hand, pushed out in front to keep the puck carrier wide.
    stick = stickAt([9, -3.4, 18.1], [0.7, 0.2, -0.686]);
  } else if (loose) {
    const hand: P3 = [6.4 - swing * 2.4, -5.6, 21.2];
    stick = stickAt(hand, [0.56, 0.3, -Math.sqrt(1 - 0.56 ** 2 - 0.3 ** 2)]);
    // Just clear of the ice.
    stick = stickAt(add(hand, 0, 0, 1.7 - stick.heel[2]), stick.dir);
  }
  // The lower hand slides up the shaft until the arm can reach it.
  while (lower > 0.14 && Math.hypot(...sub(along(stick.butt, [stick.dir, SHAFT * lower]), right)) > (SKATER.upper + SKATER.fore) * 0.97) lower -= 0.01;
  drawStick(s, stick);
  if (high) {
    arm(s, k, 1, along(stick.butt, [stick.dir, 5]), [0, 1, -0.2], stick.dir);
    arm(s, k, 0, pose === Pose.Hug ? [9.8, -5.6, 32] : [1.8, -9.2, 42], [0, -1, -0.2]);
  } else {
    // The top hand is out in front of the hips, with the elbow away from the ribs.
    arm(s, k, 0, along(stick.butt, [stick.dir, grip]), [-1, -0.75, -0.25], stick.dir);
    // The arm that isn't holding on is out for balance.
    if (pose === Pose.Poke) arm(s, k, 1, add(right, -6.4, 7, -6.4), [-0.6, 0.4, 0.6]);
    else if (striding && gait === Gait.Back) arm(s, k, 1, add(right, 4.6 + swing * 1.4, 5, -8.6), [-1, 0.8, -0.2]);
    else if (loose) arm(s, k, 1, add(right, 1.4 + swing * 6.2, 2.4 - Math.max(0, swing) * 4, -8.8 + Math.abs(swing) * 1.8), [-1, 0.7, -0.3]);
    else arm(s, k, 1, along(stick.butt, [stick.dir, SHAFT * lower]), pose === Pose.Windup ? [-1, 0.6, 0.5] : [-0.6, 1, -0.2], stick.dir);
  }
  top(s, k, true, pose === Pose.Slump ? [0.45, 0, 0.9] : [0, 0, 1]);
}

/** Somebody without a stick. `t` is how far through a stride, from 0 to 1, or below 0 to stand. */
export function drawChampion(s: Mold, way: number, t: number): void {
  const over = t < 0 ? 0 : Math.sin(t * Math.PI * 2);
  const k = skeleton(t < 0 ? { hip: [-0.7, 0, 23], lean: 0.03 } : { hip: [-1.6, -1.4 * over, 20.8], lean: way === Glory.Easy ? 0.52 : 0.22 });
  legs(s, k, t < 0 ? [{ at: [0.6, -4, 3], turn: -0.25 }, { at: [0, 4, 3], turn: 0.25 }] : [stride(t + 0.5, -1), stride(t, 1)]);
  sweater(s, k);
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const swing = t < 0 ? 0 : side * over * 4.6;
    const hand: P3 = way === Glory.Easy ? add(k.chest, 1.8 + swing, side * 6.4, -11.6)
      : way === Glory.Hold ? [8.6, side * 4.6, 25]
        : way === Glory.Lift ? add(k.chest, 2.2 - k.up[0] * 2, side * 4.7, 12.4) : add(k.chest, 1.6, side * 9, 10.2);
    arm(s, k, i, hand, way === Glory.Easy ? [-1, side * 0.6, 0] : way === Glory.Hold ? [-0.4, side, -0.8] : [0.2, side, -0.1]);
  }
  // Chin up, to look at the cup.
  top(s, k, true, way === Glory.Lift || way === Glory.Joy ? [-0.12, 0, 1] : [0, 0, 1]);
}

/** An open right hand with the thumb on top, ready to close round somebody else's. `hand` is the middle of the palm. */
function palm(s: Mold, hand: P3, elbow: P3): void {
  const out = unit(sub(hand, elbow));
  const inward = unit(cross(out, [0, 0, 1]));
  const over = cross(inward, out);
  const curl = 0.8;
  const at = (o: number, u: number, n: number): P3 => along(hand, [out, o], [over, u], [inward, n]);
  for (const u of [-0.55, 0.5]) s.limb(at(-1.3, u * 0.8, 0), at(1, u, 0), 0.72, 0.72, M.Skin);
  for (const [i, u] of [0.9, 0.32, -0.26, -0.8].entries()) {
    const long = [1, 1.1, 1.04, 0.86][i]!;
    s.limb(at(0.9, u, 0), at(1.5 + long * 0.5, u * 0.95, 0.35 * curl), 0.36, 0.34, M.Skin);
    s.limb(at(1.5 + long * 0.5, u * 0.95, 0.35 * curl), at(1.9 + long * (1 - curl * 0.7), u * 0.9, 1.5 * curl), 0.34, 0.3, M.Skin);
  }
  s.limb(at(-0.8, 0.9, 0.1), at(0.7, 1.5, 0.4 * curl), 0.42, 0.36, M.Skin);
  s.limb(at(0.7, 1.5, 0.4 * curl), at(1.3, 1.25, 1.25 * curl), 0.36, 0.3, M.Skin);
}

/** Both arms of somebody in the handshake line, with their gloves off. They are made half bent, and move by themselves. `full` is where the left hand is, with everything they carry. */
function greeting(s: Mold, k: Skeleton, full: P3): void {
  const { build: { upper, fore, shoulders }, chest } = k;
  for (const i of [0, 1] as const) {
    const side = i * 2 - 1;
    const hand = i ? add(chest, 7.6, shoulders + 1.6, -9) : full;
    const elbow = joint(k.shoulders[i], hand, upper, fore, [-1, side * 0.75, -0.5]);
    s.arm({ shoulder: k.shoulders[i], elbow, hand }, () => {
      sleeve(s, k, i, elbow, mix(elbow, hand, 0.68));
      s.limb(mix(elbow, hand, 0.6), mix(elbow, hand, 0.86), 1.1, 0.92, M.Skin);
      if (i) palm(s, hand, elbow);
      else fist(s, hand, elbow, 1.55, M.Skin);
    });
  }
}

/** A helmet hanging from the left hand, with the open side against the leg. */
function carry(s: Mold, hand: P3, tip: number): void {
  const at = (s.carried = { at: add(hand, -0.5, -2.5, -3.3), up: [Math.sin(tip), Math.cos(tip)], size: SKATER.head, turn: -1.45, wears: 'helmet' });
  // Up close it is a mesh of its own, like one on a head.
  if (!s.weave) for (const [f, size] of [[0.7, 3.1], [-1.2, 3]] as const) s.ball(fromCarried(at, [f, 0, 1]), size * at.size, M.Helmet);
}

/** Ways to stand in the handshake line: one foot ahead, the other, or both together. Then where the left hand is, which way the stick in it points, and how the helmet hangs. */
const WAITS: readonly (Stance & { full: P3; stick: P3; tip: number })[] = [
  { hip: [-0.9, 0, 22.5], lean: 0.1, twist: 0.06, feet: [{ at: [2.4, -3.9, 3], turn: -0.16 }, { at: [-1.8, 3.9, 3], turn: 0.24 }], full: [6.4, -6.9, 23.6], stick: [-0.36, -0.1, 0.93], tip: 1.2 },
  { hip: [-1.3, 0.3, 22], lean: 0.15, twist: -0.05, feet: [{ at: [-1.6, -3.8, 3], turn: -0.26 }, { at: [2.2, 4.1, 3], turn: 0.1 }], full: [7.6, -6.2, 24.4], stick: [-0.5, -0.06, 0.86], tip: 1.5 },
  { hip: [-0.6, -0.2, 23], lean: 0.05, feet: [{ at: [0.8, -4.5, 3], turn: -0.2 }, { at: [0.2, 4.3, 3], turn: 0.16 }], full: [5.2, -7.5, 22.8], stick: [-0.22, -0.14, 0.96], tip: 0.95 },
];
/** A skater in the handshake line, `way` being which of those. */
export function drawGreeter(s: Mold, way: number): void {
  const { full, stick, tip, ...stance } = WAITS[way]!;
  const k = skeleton(stance);
  legs(s, k, stance.feet);
  sweater(s, k);
  greeting(s, k, full);
  s.hold(0, () => {
    // Held near the middle, with the blade up and turned away.
    const up = unit(stick);
    drawStick(s, stickAt(along(full, [up, -SHAFT * 0.53]), up, [-1, -0.3, 0]));
    carry(s, full, tip);
  });
  top(s, k, false, [0.04, 0, 1], BARE);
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

/** A glove in the air after the final whistle, or lying on the ice for step 0. */
export function drawThrownGlove(s: Mold, step: number): void {
  const a = step * 1.57 + 0.12;
  const hand: P3 = [0, 0, step ? 0 : 1.2];
  const elbow = along(hand, [[Math.cos(a), 0, Math.sin(a)], -7.2]);
  fist(s, hand, elbow, 1.75, M.Glove);
  if (s.weave) weaveCuff(s.weave, elbow, hand, [0, 1, 0.4]);
}

/** A bare head is drawn a little larger, for the faces in a fight. */
const BARE = 0.76;
/** Knocked backwards, flat out, then up on one knee. */
function drawFallen(s: Mold, pose: number, dressed: boolean): void {
  const air = pose === Pose.Tumble;
  if (pose === Pose.Kneel || pose === Pose.Fist) {
    // Getting up, or sliding on one knee after scoring.
    const proud = pose === Pose.Fist;
    const k = skeleton({ hip: [-2.6, 0, 11], lean: proud ? 0.16 : 0.46 });
    // One skate already under them, the other knee still down.
    leg(s, along(k.hold.hip, [k.side, -2.15]), { at: [4.6, -4.4, 3] }, -1);
    const knee: P3 = [1.6, 3.6, 2.7];
    s.ball(k.hold.hip, 2.95, M.Pants);
    shorts(s, along(k.hold.hip, [k.side, 2.15]), knee, 1);
    shin(s, knee, [-7, 4.4, 3.6], [0, 0, -1], along(k.hold.hip, [k.side, 2.15]));
    boot(s, [-8.6, 4.4, 3.9], [-0.35, 0, -0.94], [0.94, 0, -0.35]);
    sweater(s, k);
    const [left, right] = k.shoulders;
    const up: P3 = unit([0.1, 0.62, 0.78]);
    const stick = proud ? stickAt(along(add(right, 1.4, 7.4, 7), [up, -5]), up, [1, 0, 0]) : stickAt([3, 8.4, 11.6], [0.9, -0.12, -0.41]);
    if (dressed) drawStick(s, stick);
    arm(s, k, 0, proud ? add(left, 6.6, -2.4, 7) : [7.6, -5.6, 12.4], proud ? [0.4, -0.5, -1] : [-0.3, -1, -0.3]);
    arm(s, k, 1, along(stick.butt, [stick.dir, proud ? 5 : 3]), [-0.3, 1, proud ? -0.4 : 0], stick.dir);
    top(s, k, dressed);
    return;
  }
  // On the back, head away from the direction they were facing.
  const hip: P3 = air ? [-2, 0, 13] : [0, 0, 3.6];
  const k = skeleton({ hip, lean: air ? -1.12 : -1.53, crane: air ? 0.9 : 0.98 });
  for (const side of [-1, 1]) {
    const foot: P3 = air ? [12, side * 5.6, 15 + side * 4] : [side > 0 ? 11.5 : 17, side * 5, 4.8];
    const socket = add(hip, 0, side * 2.15, 0);
    const knee = joint(socket, foot, THIGH, SHIN, [0, side * 0.35, 1]);
    const toe = unit([0.35, side * 0.3, 0.9]);
    const down = unit(sub(foot, knee));
    const off = toe[0] * down[0] + toe[1] * down[1] + toe[2] * down[2];
    const point = unit(along(toe, [down, -off]));
    shorts(s, socket, knee, side);
    shin(s, knee, foot, point, socket);
    boot(s, along(foot, [down, 1.8], [point, 1.4]), point, [-down[0], -down[1], -down[2]]);
  }
  s.ball(hip, 2.95, M.Pants);
  sweater(s, k);
  const stick = air ? stickAt([-9.6, 10.4, 26], [0.75, 0.35, 0.3]) : stickAt([-12, 12, 2.6], [1, 0.1, -0.068], [0, 1, 0]);
  if (dressed) drawStick(s, stick);
  arm(s, k, 0, air ? [-9, -15, 24] : [-13, -15.4, 2.6], [0.4, -1, 0]);
  if (dressed) arm(s, k, 1, along(stick.butt, [stick.dir, 4]), [0.6, 1, 0], stick.dir);
  else arm(s, k, 1, [-6, 15.4, 2.6], [0.4, 1, 0]);
  top(s, k, dressed, air ? [-0.9, 0, 0.45] : [-1, 0, 0.12], dressed ? SKATER.head : BARE);
}

/** Gloves off, sleeves up. */
export function drawFighter(s: Mold, pose: number): void {
  if (pose === Brawl.Beaten) return drawFallen(s, Pose.Flat, false);
  const punching = pose === Brawl.Left || pose === Brawl.Right;
  const lean = pose === Brawl.Hurt ? -0.2 : punching ? 0.4 : pose === Brawl.Win ? 0 : 0.2;
  // The shoulder goes in behind the punch.
  const k = skeleton({ hip: [-1.5, 0, 21], lean, twist: pose === Brawl.Left ? -0.45 : pose === Brawl.Right ? 0.45 : 0, way: 0, crane: pose === Brawl.Hurt ? 1.6 : 0.7 });
  legs(s, k, [{ at: [-5, -4.8, 3], turn: -0.3 }, { at: [5, 4.8, 3], turn: 0.3 }]);
  sweater(s, k);
  const fists: readonly [P3, P3] = pose === Brawl.Left ? [[16.5, -1.6, 36], [6.4, 5.4, 32]]
    : pose === Brawl.Right ? [[6.4, -5.4, 32], [16.5, 1.6, 36]]
      : pose === Brawl.Hurt ? [[3, -9, 26], [2, 9, 28]]
        : pose === Brawl.Win ? [[1, -7.6, 45], [1, 7.6, 45]] : [[8.6, -4.4, 35], [6.8, 4.4, 33.4]];
  for (const i of [0, 1] as const) {
    const side = i === 0 ? -1 : 1;
    const [shoulder, hand] = [k.shoulders[i], fists[i]];
    const elbow = joint(shoulder, hand, SKATER.upper, SKATER.fore, [-0.3, side, pose === Brawl.Win ? 0 : -1]);
    // Pushed up to the elbow.
    sleeve(s, k, i, elbow, mix(elbow, hand, 0.46));
    // A forearm that narrows to the wrist.
    s.limb(mix(elbow, hand, 0.38), mix(elbow, hand, 0.9), 1.35, 0.95, M.Skin);
    fist(s, hand, elbow, 1.65, M.Skin);
  }
  // Rocked back by a punch.
  top(s, k, false, pose === Brawl.Hurt ? [-0.35, 0, 1] : pose === Brawl.Win ? [-0.15, 0, 1] : [0.08, 0, 1], BARE);
}

/** A tall, flat leg pad from `top` to `toe`, always facing forward. */
function legPad(s: Mold, from: P3, to: P3, side: number): void {
  // A pad on its side rests on its edge, not halfway into the ice.
  const edge = (s.weave ? 3.5 : 4.5) * Math.abs(unit(cross(unit(sub(to, from)), [1, 0, 0]))[2]);
  const [top, toe] = [from, to].map((p): P3 => [p[0], p[1], Math.max(p[2], edge)]) as [P3, P3];
  const across = unit(cross(unit(sub(toe, top)), [1, 0, 0]));
  const face = cross(across, unit(sub(toe, top)));
  if (s.weave) return weavePad(s.weave, top, toe, face, side);
  for (const r of [-1.7, 0, 1.7]) s.limb(along(top, [across, r], [face, 0.8]), along(toe, [across, r], [face, 1.5]), 2.3, 2.3, M.Pad, [0.08, 0.2, M.Glove], [0.66, 0.76, M.Glove], [0.86, 0.96, M.Glove]);
}

/** A catching glove: a wide cuff, a deep pocket, and a laced web between thumb and fingers. */
function trapper(s: Mold, hand: P3, elbow: P3): void {
  if (s.weave) return weaveMitt(s.weave, hand, elbow);
  s.ball(hand, 3.7, M.Pad);
  s.ball(add(hand, 1.7, 0.2, 0.4), 2.6, M.Glove);
}

/** A flat board on the back of the stick hand. */
function blocker(s: Mold, hand: P3, elbow: P3, shaft: P3): void {
  if (s.weave) return weaveBlocker(s.weave, hand, elbow, shaft);
  s.ball(hand, 2.2, M.Glove);
  for (const u of [-3, -1, 1, 3]) s.ball(add(hand, 1.6, 0, u), 2.5, M.Pad);
}

/** Long enough for the reach in every save. */
const ARM = [7.8, 7.8] as const;

/** `shaking` is for the handshake line, where the stick and the mask are in the left hand. */
export function drawGoalie(s: Mold, pose: number, shaking = false): void {
  const [raised, slam, drink] = [pose === Save.Raise, pose === Save.Slam, pose === Save.Drink];
  const [tall, sad] = [pose === Save.Tall || raised || drink, pose === Save.Beaten];
  const reach = pose === Save.Left ? -1 : pose === Save.Right ? 1 : 0;
  const kneeling = pose === Save.Butterfly || pose === Save.Hold || sad;
  const down = kneeling ? 5.6 : reach ? 5 : 0;
  const step = pose === Save.Shuffle ? 1.6 : 0;
  // Out of the crouch while the puck is far away, and head down after a goal.
  const hip: P3 = tall ? [-1.4, 0, 20.4] : [-3.8, reach * 2.6, 17.2 - down - step * 0.3];
  const k = skeleton({
    hip, lean: tall ? 0.24 : sad ? 0.8 : slam ? 0.9 : kneeling ? 0.42 : 0.54, way: reach * -0.75, dip: reach * 0.7, crane: sad ? 1.15 : 0.5, lap: tall ? 0.15 : 0.6,
  }, GOALIE);

  for (const side of [-1, 1]) {
    // Crouched with the knees in, or down with the pads flat along the ice.
    let knee: P3 = tall ? [2.8, side * 4.6, 12.4] : [4.2, side * (5.8 + step), 11.6];
    let foot: P3 = tall ? [0.4, side * 5.9, 3] : [2, side * (10.6 + step * 1.6), 3];
    const turn = side * 0.3;
    const flat = kneeling || !!reach;
    if (reach === side) {
      knee = [4, side * 9, 5.6];
      foot = [2.6, side * 20.5, 3.3];
    } else if (flat) {
      knee = [4, side * 4.8, 4.9];
      foot = [reach ? -0.6 : 1.5, side * (pose === Save.Butterfly ? 16 : 14.6), 3.4];
    }
    const socket = add(hip, 0, side * 3.4, 0);
    if (s.weave) {
      weaveShorts(s.weave, socket, knee, side, 1.24);
      weaveSock(s.weave, mix(socket, knee, 0.75), knee, flat ? along(foot, [unit(sub(knee, foot)), 2.4]) : add(foot, -1.2, 0, 1.4), [1, 0, 0]);
    } else s.limb(socket, knee, 3.7, 3, M.Pants);
    const way = unit(sub(foot, knee));
    // A leg along the ice has its skate on its side, toes ahead.
    if (flat) boot(s, foot, square([1, 0, -0.1], way), [-way[0], -way[1], -way[2]]);
    else boot(s, foot, [Math.cos(turn), Math.sin(turn), 0], [0, 0, 1]);
    // Pads come up over the knee to cover the thigh, and stop just above the ice. Down on the ice they meet in the middle.
    if (flat) legPad(s, along(add(knee, 1.8, 0, 0), [way, reach === side ? -6.4 : -4.3]), add(foot, 2, side * 1.2, 0.4), side);
    else legPad(s, along(add(knee, tall ? 2.6 : 2, 0, 0), [way, -6]), add(foot, 2.2, side * 0.2, -1), side);
  }

  for (let r = -2.8; r <= 2.8; r += 1.4) s.weave ? s.ball(add(hip, 0.8, r * 0.8, -1.8), 2.9, M.Pants) : s.ball(add(hip, 0, r, 0), 3.7, M.Pants);
  sweater(s, k);
  if (shaking) {
    const full: P3 = [5.4, -9.6, 18.4];
    greeting(s, k, full);
    s.hold(0, () => {
      const dir = unit([-0.3, -0.14, -0.95]);
      goalieStick(s, along(full, [dir, -9]), full, along(full, [dir, 15.4]), dir);
      // The mask is under the arm, looking out.
      const at = (s.carried = { at: add(full, -3.6, -2.4, 3.4), up: [0.2, 0.98], size: GOALIE.head * 0.86, turn: -1.25, wears: 'mask' });
      if (s.weave) weaveCage(s.weave, (p) => fromCarried(at, p), at.size);
      else for (const f of [0.6, -1]) s.ball(fromCarried(at, [f, 0, 0]), 3.3 * at.size, M.Helmet);
    });
  }
  else {
    const [left, right] = k.shoulders;
    // Catching glove on one hand, blocker and stick on the other. The hand that
    // holds the stick stays at one height, so the blade is always flat on the ice.
    const mitt: P3 = drink ? [8.6, -8.2, 39.4] : pose === Save.Left ? [6.4, -18.6, 19.5] : pose === Save.Hold ? [10.4, -1.5, 13.4] : sad ? [9.6, -8.4, 10.4] : reach ? [9, -9.5, 15.5] : tall ? [7.4, -10.6, 18] : [9, -13, 18.6 - down * 0.4];
    // Over the shoulder, and then flat out onto the ice.
    const block: P3 = raised ? [3, 11.5, 37] : slam ? [13.5, 6, 11] : pose === Save.Right ? [7, 17.4, 15] : pose === Save.Hold ? [8.5, 8.5, 14] : tall ? [6.6, 10.4, 14] : [9, 11.5, 14];
    const dir = raised ? unit([-0.75, 0.25, 0.7]) : slam ? unit([0.8, -0.3, -0.62]) : unit([0.22, -0.5, -0.95]);
    const heel = along(block, [dir, 15]);
    const catching = joint(left, mitt, ...ARM, [-0.4, -1, -0.5]);
    const blocking = joint(right, block, ...ARM, [-0.6, 1, -0.4]);
    for (const [i, elbow, hand] of [[0, catching, mitt], [1, blocking, block]] as const) sleeve(s, k, i, elbow, mix(elbow, hand, i || !s.weave ? 0.6 : 0.33));
    trapper(s, mitt, catching);
    blocker(s, block, blocking, dir);
    goalieStick(s, along(block, [dir, -9]), block, heel, dir);
    // Tipped up over the mask, with the last of it on the way down.
    if (drink) {
      squirter(s, [7.8, -5.4, 43.4], unit([-0.5, 0.62, -0.5]));
      s.limb([5, -1.6, 39.6], [4, -0.2, 37.8], 0.4, 0.3, M.White);
    }
  }

  if (shaking) return top(s, k, false, [0.04, 0, 1], BARE);
  const { head, nape, build: { head: size } } = k;
  const way: P3 = sad ? [0.5, 0, 0.87] : drink ? [-0.5, 0, 0.87] : [0, 0, 1];
  if (s.weave) {
    weaveCollar(s.weave, nape, k.up, k.side, k.ahead, M.Trim, 1.3);
    // The chin of the mask hangs over a padded bib.
    weaveNeck(s.weave, along(nape, [k.up, -0.4]), add(head, -0.7, 0, -1.1), 1.2, M.Tape);
    return masked(s, head, way, size * 0.9);
  }
  s.limb(along(nape, [k.up, -0.6]), add(head, -0.5, 0, -1), 2, 1.9, M.Skin);
  s.head = frame(head, way, size);
  s.ball(head, 3.6, M.Helmet);
  s.ball(add(head, 1.5, 0, -1), 3.2, M.Face);
}

/** A water bottle with a long spout. `to` is where the spout points. */
function squirter(s: Mold, foot: P3, to: P3): void {
  s.limb(foot, along(foot, [to, 3.6]), 1.35, 1.35, M.White);
  s.limb(along(foot, [to, 1.2]), along(foot, [to, 2.2]), 1.48, 1.48, M.Jersey);
  s.limb(along(foot, [to, 4.1]), along(foot, [to, 4.7]), 1.3, 0.9, M.Trim);
  s.limb(along(foot, [to, 5.2]), along(foot, [to, 6.6]), 0.42, 0.36, M.Trim);
}

/** The bottle on top of every net, or on its side on the ice. */
export function drawBottle(s: Mold, spilt: boolean): void {
  if (spilt) squirter(s, [-3, 0, 1.5], [1, 0, 0]);
  else squirter(s, [0, 0, 1.2], [0, 0, 1]);
}

/** Half a broken stick, lying on the ice for step 0. */
export function drawHalf(s: Mold, blade: boolean, step: number): void {
  const a = step * 0.9;
  const way: P3 = [Math.cos(a), 0, Math.sin(a)];
  const butt: P3 = along([0, 0, step ? 0 : 1], [way, blade ? -SHAFT + 5 : -7]);
  const stick = stickAt(butt, way, [0, 1, 0]);
  const cut = blade ? 0.56 : 0.5;
  if (!blade) s.limb(stick.butt, mix(stick.butt, stick.heel, cut), 0.72, 0.72, M.Wood);
  else {
    s.limb(mix(stick.butt, stick.heel, cut), stick.heel, 0.72, 0.72, M.Wood);
    s.limb(stick.heel, stick.toe, 0.95, 0.95, M.Tape);
  }
}

/** One straight line from butt to heel, with a wide paddle below the hand and a tall blade. */
function goalieStick(s: Mold, butt: P3, hand: P3, heel: P3, dir: P3): void {
  const flat = unit([dir[0], dir[1], 0]);
  const toe = along(heel, [flat, 7.4]);
  const top = mix(hand, heel, 0.14);
  if (s.weave) return weaveBigStick(s.weave, butt, top, heel, dir, flat, unit(cross(flat, [0, 0, 1])));
  s.limb(butt, top, 0.7, 0.7, M.White, [0, 0.3, M.Tape]);
  s.limb(top, mix(top, heel, 0.62), 1.15, 1.15, M.White);
  s.limb(mix(top, heel, 0.64), mix(top, heel, 0.86), 1.25, 1.25, M.Glove);
  s.limb(mix(top, heel, 0.88), heel, 1.2, 1.25, M.White);
  s.limb(heel, toe, 1.35, 1.25, M.White);
}

/** How far apart players sit on the bench. */
export const SEAT = 16;
/** Seven players waiting for a shift, facing forward along the bench. */
/** Sitting with sticks upright, or leaning out to bang them on the boards, every other one at a time. */
/** `alone` is somebody by themselves in the penalty box, head down. */
export function drawBench(s: Mold, beat = 0, alone = false): void {
  for (let i = alone ? 3 : 0; i < (alone ? 4 : 7); i++) {
    if (s.weave && !alone) Object.assign(s.weave, { seat: i % 3, coarse: s.weave.coarse * 0.7 });
    const r = (i - 3) * SEAT;
    const lean = [0, 1.5, 0.5, 2, 0, 1, 2][i]!;
    const up = beat > 0 && i % 2 === beat - 1;
    const k = skeleton({ hip: [0, r, 10.6], lean: beat || alone ? 0.34 : lean * 0.1 });
    sweater(s, k);
    for (const side of [-1, 1]) {
      const [socket, knee]: P3[] = [[0.6, r + side * 2.4, 9], [9, r + side * 3, 8.4]];
      shorts(s, socket!, knee!, side);
      if (s.weave) weaveSock(s.weave, mix(socket!, knee!, 0.7), knee!, [8.4, r + side * 3, 4.6], [1, 0, 0]);
      else s.limb([8.4, r + side * 3, 7], [8.4, r + side * 3, 4], 2.4, 2, M.Jersey, ...stripes(0.2, 0.8));
      // The boards hide their skates.
      if (!s.weave) boot(s, [9.6, r + side * 3, 3], [1, 0, 0], [0, 0, 1]);
      arm(s, k, side < 0 ? 0 : 1, beat ? [8.8 + side * 2, r + side * 0.9, up ? 20 : 18.4] : [8.8, r + side * 2.2, 13], [-0.4, side, -0.4]);
    }
    top(s, k, true);
    // Everybody holds a stick upright between their knees, blade at the top.
    if (beat) drawStick(s, stickAt([4.6, r, up ? 17.4 : 17.2], up ? [0.74, 0, 0.67] : [0.95, 0, 0.3], [0, 0, -1]));
    else drawStick(s, stickAt([10.4, r - 0.4, 1], [-0.02, 0.05, 1], [1, 0, 0]));
  }
  // Close enough for all of them.
  const middle = skeleton({ hip: [0, 0, 10.6], lean: alone ? 0.34 : 0.1 });
  s.chest = frame(middle.chest, middle.up);
  s.head = frame(middle.head, [0, 0, 1], SKATER.head);
}

/** Rows of a jacket or coat: height, half the width and depth, and how far down its picture. */
const coat = (rows: readonly (readonly [up: number, wide: number, deep: number, v: number])[], z: number, f = 0.3): Hoop[] =>
  rows.map(([up, wide, deep, v]) => ({ at: [f, 0, up + z], across: [0, 1, 0], wide, deep, v, up: [0, 0, 1] }));

/** A trouser leg, with a crease down the front, breaking over the shoe. */
export function trouser(w: Weave, socket: P3, knee: P3, foot: P3, size: number): void {
  const line = bent([socket, knee, foot], 2);
  const rows = 18;
  w.loft(Array.from({ length: rows + 1 }, (_, y): Ring => {
    const t = y / rows;
    const [at, way] = line.at(t * line.long);
    const r = (2.85 - Math.min(t, 0.5) * 1.7 - Math.max(0, t - 0.5) * 0.35 - Math.max(0, 0.12 - t) * 6) * size;
    return { at, front: Math.abs(way[2]) > 0.7 ? [1, 0, 0] : [0, 0, 1], up: [-way[0], -way[1], -way[2]], a: r, b: r, v: t };
  }), {
    around: 20, m: M.Pants, area: Gear.plain,
    bump: (x, y) => 0.22 * Math.exp(-(((x - 0.5) / 0.03) ** 2)) + 0.12 * Math.sin(y * 2.1 + x * 9) * (y > 13 ? 1 : 0.4),
  });
}

/** A coach in a suit, or an official: standing with folded arms, or seated at a table. */
export function drawStaff(s: Mold, seated: boolean): void {
  const z = seated ? -9 : 0;
  const w = s.weave;
  for (const side of [-1, 1]) {
    const socket: P3 = [-0.5, side * 2.4, 17 + z];
    const knee: P3 = seated ? [7, side * 2.8, 17 + z] : [0.8, side * 2.8, 10];
    const foot: P3 = seated ? [7.5, side * 2.8, 2] : [0, side * 3, 2];
    if (w) {
      trouser(w, socket, knee, foot, 1);
      weaveShoe(w, add(foot, 0.4, 0, -0.75), [1, 0, 0]);
    } else {
      s.limb(socket, knee, 2.9, 2.4, M.Pants);
      s.limb(knee, foot, 2.3, 1.8, M.Pants);
      s.limb(add(foot, -0.8, 0, -0.6), add(foot, 2.6, 0, -0.8), 1.4, 1.2, M.Skate);
    }
    // Arms folded, or resting on the table.
    const elbow: P3 = seated ? [2.4, side * 6, 21 + z] : [2, side * 6.2, 21.5];
    const hand: P3 = seated ? [8, side * 3.4, 20 + z] : [5.2, -side * 2, 23.2 + side * 0.8];
    if (w) {
      weaveSleeve(w, [0.3, side * 2, 27.6 + z], [0.1, side * 4.2, 26.9 + z], elbow, mix(elbow, hand, 0.8), 0.86, side > 0, M.Jersey, Gear.plain);
      // A shirt cuff, and a hand.
      s.limb(mix(elbow, hand, 0.7), mix(elbow, hand, 0.86), 1.5, 1.4, M.White);
      fist(s, hand, elbow, 1.5, M.Skin);
      continue;
    }
    s.limb([0, side * 5, 27 + z], elbow, 2.5, 2.1, M.Jersey);
    s.limb(elbow, hand, 2.1, 1.8, M.Jersey, [0.9, 1, M.White]);
    s.ball(hand, 1.7, M.Skin);
  }
  s.chest = frame([0.4, 0, 27 + z], [0.05, 0, 1], 0.82);
  if (w) {
    s.limb([0, -1.8, 17.6 + z], [0, 1.8, 17.6 + z], 2.7, 2.7, M.Pants);
    weaveSweater(w, coat([[29.6, 1.7, 1.65, 0], [29.1, 2.7, 1.95, 0.05], [28.4, 4.1, 2.3, 0.12], [27.2, 5.05, 2.65, 0.22], [24.5, 5.1, 2.9, 0.42], [21.4, 4.75, 2.8, 0.65], [18.8, 4.95, 3, 0.84], [16.4, 5.35, 3.25, 1]], z), 0.6, { front: Gear.suit, back: Gear.suitBack, m: M.Jersey });
    weaveNeck(w, [0.5, 0, 28.6 + z], [0.9, 0, 32 + z]);
    const shirt = 29.5 + z;
    w.loft([[0.9, 1.75], [0.2, 1.95], [-0.7, 2.1]].map(([h, r]): Ring => ({ at: [0.5, 0, shirt + h!], front: [1, 0, 0], a: r!, b: r!, up: [0, 0, 1] })), { around: 20, m: M.White, area: Gear.plain });
  } else {
    for (let t = 0; t <= 1.01; t += 0.1) for (const r of [-1, -0.35, 0.35, 1]) s.ball([0.4 * t, r * (2.2 + t * 1.1), 19 + t * 8 + z], 2.9, M.Sweater);
    s.limb([0.5, 0, 28 + z], [1, 0, 31.6 + z], 1.7, 1.6, M.Skin);
  }
  noggin(s, [1.2, 0, 33.6 + z], false, [0, 0, 1], 0.78);
}

/** Somebody wrapped up warm: a long coat, a scarf and a woolly hat with a bobble. */
export function drawFolk(s: Mold, way: 'stand' | 'sit' | 'cheer' | 'bang'): void {
  const sit = way === 'sit';
  const z = sit ? -9 : 0;
  const w = s.weave;
  for (const side of [-1, 1]) {
    const socket: P3 = [-0.4, side * 2.4, 16 + z];
    const knee: P3 = sit ? [7, side * 2.9, 16.4 + z] : [0.6, side * 2.7, 9.6];
    const foot: P3 = sit ? [7.6, side * 2.9, 2 + z] : [0, side * 3, 2];
    if (w) {
      trouser(w, socket, knee, foot, 1.04);
      s.limb(add(foot, -0.8, 0, -0.2), add(foot, 2.6, 0, -0.6), 1.7, 1.5, M.Skate);
      s.limb(add(foot, -0.6, 0, 0.4), add(foot, -0.7, 0, 2.4), 1.8, 2, M.Skate);
    } else {
      s.limb(socket, knee, 2.9, 2.5, M.Pants);
      s.limb(knee, foot, 2.4, 2, M.Pants);
      s.limb(add(foot, -0.8, 0, -0.2), add(foot, 2.6, 0, -0.6), 1.9, 1.6, M.Skate);
    }
    // Hands in pockets, round a hot mug, in the air, or on the glass.
    const shoulder: P3 = [0, side * 4.6, 27 + z];
    const elbow: P3 = way === 'bang' ? [4.4, side * 7.2, 27] : way === 'cheer' ? [1.6, side * 8, 31] : sit ? [2.6, side * 6, 21 + z] : [-0.6, side * 7, 21.4];
    const hand: P3 = way === 'bang' ? [8.6, side * 4.6, 33] : way === 'cheer' ? [2.4, side * 7, 38.6] : sit ? [7, side * 1.6, 22.6 + z] : [2.4, side * 5.4, 17.4];
    if (w) weaveSleeve(w, [0.3, side * 2, 28 + z], shoulder, elbow, mix(elbow, hand, 0.85), 1.02, side > 0, M.Jersey, Gear.quilt);
    else {
      s.limb(shoulder, elbow, 2.7, 2.4, M.Jersey);
      s.limb(elbow, hand, 2.3, 2.1, M.Jersey);
    }
    s.ball(hand, 1.9, M.Glove);
  }
  if (sit) s.limb([8.6, 0, 21.8 + z], [8.6, 0, 24.4 + z], 1.4, 1.4, M.White);
  // The coat, longer than any jacket.
  if (w) {
    weaveSweater(w, coat([[30, 1.9, 1.8, 0], [29.4, 3, 2.2, 0.05], [28.4, 4.6, 2.7, 0.13], [26.6, 5.5, 3.1, 0.26], [22.5, 5.6, 3.5, 0.5], [18, 5.6, 3.6, 0.76], [sit ? 15 : 11.6, 6, 4, 1]], z), 0.8, { front: Gear.coat, back: Gear.coat, m: M.Jersey });
  } else for (const r of [-2, 0, 2]) s.limb([0, r, 14 + z], [0.3, r * 1.2, 27 + z], 3.7, 3.3, M.Jersey);
  s.limb([0.8, 0, 29.6 + z], [0.8, 0, 30.4 + z], 3, 2.8, M.Trim);
  s.limb([3.3, 1.4, 29 + z], [3.9, 1.8, 23.4 + z], 1.1, 1.2, M.Trim);
  const head: P3 = [1.2, 0, 35 + z];
  noggin(s, head, false, [0, 0, 1], 1, true);
  s.ball(add(head, -0.4, 0, 1.75), 3.75, M.Helmet);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    s.ball(add(head, -0.4 + Math.cos(a) * 3.1, Math.sin(a) * 3, 1.5), 0.95, M.Trim);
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

/** Somebody brought it in under their coat. */
export function drawOctopus(s: Mold): void {
  s.limb([-1.5, 0, 4.4], [1.6, 0, 5.4], 3.9, 3.3, M.Jersey);
  for (const side of [-1, 1]) {
    s.ball([4.3, side * 1.6, 5.9], 1.2, M.White);
    s.ball([5.3, side * 1.6, 5.9], 0.6, M.Tape);
  }
  for (let i = 0; i < 8; i++) {
    // Every arm lies in a curl of its own.
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const bend = i % 2 ? 0.42 : -0.38;
    const at = (r: number, k: number): P3 => [Math.cos(a + bend * k) * r, Math.sin(a + bend * k) * r, 1.3];
    s.limb(at(3, 0), at(6.4, 0.5), 1.7, 1.35, M.Jersey);
    s.limb(at(6.4, 0.5), at(9.2 + (i % 3) * 0.7, 1.7), 1.3, 0.75, i % 2 ? M.Jersey : M.Trim);
  }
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
