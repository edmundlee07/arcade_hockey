import { add, along, cross, joint, sub, unit } from './mold';
import type { P3 } from './mold';

/**
 * Arms that really move. Most poses are whole figures, one for each step. Where
 * two people touch, that looks stiff, so a figure can also be made with arms
 * that bend at the shoulder and the elbow to put a hand anywhere.
 */

/** Where the joints of an arm are in the figure as it was made. */
export interface Bones { shoulder: P3; elbow: P3; hand: P3 }

const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (from: number, to: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * How a spot on an arm moves, in one byte. `i` is 0 for the left arm and 1 for
 * the right. From 0 to 63 it follows the upper arm more and the chest less, and
 * from there to 126 it follows the forearm more and the upper arm less.
 */
export function follows(i: number, { shoulder, elbow, hand }: Bones, p: P3): number {
  const [upper, fore] = [unit(sub(elbow, shoulder)), unit(sub(hand, elbow))];
  const t = smooth(-1, 2.6, dot(sub(p, shoulder), upper)) + smooth(-1.9, 1.9, dot(sub(p, elbow), unit(add(upper, ...fore))));
  return i * 128 + Math.round(t * 63);
}

/** The same for anything in a hand, which goes wherever the forearm does. */
export const held = (i: number): number => i * 128 + 126;

/** Along the forearm, out of the thumb side, and out of the palm of a right hand. */
function grip(out: P3): readonly [P3, P3, P3] {
  // Thumbs are up when the arm is out in front, and ahead when it hangs down.
  const over: P3 = [0.35, 0, 1];
  const thumb = unit(along(over, [out, -dot(over, out)]));
  return [out, thumb, cross(out, thumb)];
}

/** From the middle of the palm to where somebody else's touches it: along the forearm, and out of the palm. */
const TOUCH = [0.5, 0.72] as const;

/** An arm, bent. */
export interface Bent { elbow: P3; hand: P3; upper: readonly number[]; fore: readonly number[] }

/** Bends an arm so that the hand gets to `to`, or as near as it can. With `touch`, it is the palm of a right hand that gets there. */
export function bend({ shoulder, elbow, hand }: Bones, to: P3, i: number, touch = 0): Bent {
  const [long, fore] = [Math.hypot(...sub(elbow, shoulder)), Math.hypot(...sub(hand, elbow))];
  const side = i * 2 - 1;
  let [at, crook]: [P3, P3] = [to, elbow];
  for (let n = touch ? 4 : 1; n > 0; n--) {
    const way = sub(at, shoulder);
    const far = Math.hypot(...way);
    if (far > (long + fore) * 0.985) at = along(shoulder, [way, ((long + fore) * 0.985) / far]);
    crook = joint(shoulder, at, long, fore, [-1, side * 0.75, -0.5]);
    if (n === 1) break;
    const [out, , palm] = grip(unit(sub(at, crook)));
    at = along(to, [out, -TOUCH[0] * touch], [palm, -TOUCH[1] * touch]);
  }
  return {
    elbow: crook, hand: at,
    upper: swing(unit(sub(elbow, shoulder)), unit(sub(crook, shoulder))),
    fore: between(grip(unit(sub(hand, elbow))), grip(unit(sub(at, crook)))),
  };
}

/** Where the palm of a bent right arm is touched. */
export const palmOf = ({ elbow, hand }: Bent): P3 => {
  const [out, , palm] = grip(unit(sub(hand, elbow)));
  return along(hand, [out, TOUCH[0]], [palm, TOUCH[1]]);
};

/** The turn from one set of three directions to another, a column at a time. */
function between(from: readonly [P3, P3, P3], to: readonly [P3, P3, P3]): number[] {
  const m: number[] = [];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m.push(from[0][c]! * to[0][r]! + from[1][c]! * to[1][r]! + from[2][c]! * to[2][r]!);
  return m;
}
/** The shortest turn from one direction to another. */
function swing(a: P3, b: P3): number[] {
  const v = cross(a, b);
  const k = 1 / Math.max(1e-3, 1 + dot(a, b));
  const c = dot(a, b);
  return [
    c + v[0] * v[0] * k, v[2] + v[0] * v[1] * k, -v[1] + v[0] * v[2] * k,
    -v[2] + v[1] * v[0] * k, c + v[1] * v[1] * k, v[0] + v[1] * v[2] * k,
    v[1] + v[2] * v[0] * k, -v[0] + v[2] * v[1] * k, c + v[2] * v[2] * k,
  ];
}

/** What the graphics card needs to know about two bent arms. */
export interface Arms { upper: Float32Array; fore: Float32Array; joints: Float32Array }
export function armsOf(bones: readonly Bones[], bent: readonly Bent[]): Arms {
  return {
    upper: new Float32Array(bent.flatMap((b) => [...b.upper])),
    fore: new Float32Array(bent.flatMap((b) => [...b.fore])),
    joints: new Float32Array(bones.flatMap((b, i) => [...b.shoulder, ...b.elbow, ...bent[i]!.elbow])),
  };
}

/** The same on the graphics card. `n` is which way it faces there. */
export const BEND = `
uniform mat3 uUpper[2];
uniform mat3 uFore[2];
/** Each shoulder, and each elbow before and after. */
uniform vec3 uJoint[6];
vec3 bend(vec3 p, int follows, inout vec3 n) {
  if (follows == 0) return p;
  int i = follows >> 7;
  float t = float(follows & 127) / 63.0;
  vec3 s = uJoint[i * 3];
  vec3 a = uUpper[i] * (p - s) + s;
  vec3 b = uFore[i] * (p - uJoint[i * 3 + 1]) + uJoint[i * 3 + 2];
  float more = max(t - 1.0, 0.0);
  float some = min(t, 1.0);
  n = normalize(mix(n, mix(uUpper[i] * n, uFore[i] * n, more), some));
  return mix(p, mix(a, b, more), some);
}`;
