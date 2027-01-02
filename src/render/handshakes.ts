import { clamp } from '../sim/rink';
import { bend, palmOf } from './limbs';
import type { Bent, Bones } from './limbs';
import type { P3 } from './mold';
import { BODY } from './player';

/**
 * The handshake line after a Cup Final. Two teams drift past each other, and
 * everybody shakes everybody's hand on the way. Nobody is in step: each of them
 * has their own pace, and each handshake its own grip. Hands only meet because
 * both arms reach for the same spot, halfway between the two.
 */

const TAU = Math.PI * 2;
/** How fast each line goes, and when the first two hands meet. */
const [PACE, FIRST] = [13.4, 0.45];
/** How far each of the four is behind the first. One line is tighter than the other, so that no two pairs meet at once. */
const BEHIND = [[0, 34, 68, 99], [0, 24, 47, 74]] as const;
/** Half the distance between two people, along the line, when they take hold, and half the width between the lines. */
const [NEAR, ASIDE] = [9.9, 9.8];

/** The same number every time for each person or pair, from 0 to 1. */
const luck = (n: number): number => {
  const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return v - Math.floor(v);
};
const ease = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

type Line = 0 | 1;
/** How far along somebody has come, in their own direction. They speed up and slow down a little. */
const gone = (line: Line, who: number, age: number): number => {
  const n = line * 4 + who;
  return PACE * (age - FIRST) - NEAR - BEHIND[line][who]! + Math.sin(age * (1.3 + luck(n) * 0.8) + luck(n + 20) * TAU) * (0.8 + luck(n + 40) * 0.8);
};
const aside = (line: Line, who: number, age: number): number => ASIDE + Math.sin(age * (0.9 + luck(line * 4 + who + 60) * 0.7) + who * 2) * 0.55;
/** Half the distance still between two people. Below 0 once they have passed. */
const apart = (i: number, j: number, age: number): number => -(gone(0, i, age) + gone(1, j, age)) / 2;
const when = (i: number, j: number, far: number): number => {
  let [a, b] = [-2, 12];
  for (let n = 0; n < 30; n++) apart(i, j, (a + b) / 2) > far ? (a = (a + b) / 2) : (b = (a + b) / 2);
  return b;
};

/** One handshake: who from each line, when they take hold and let go, and how they do it. */
export interface Shake { readonly pair: readonly [number, number]; readonly on: number; readonly off: number; readonly pumps: number; readonly firm: number; readonly high: number; readonly nod: number }
/** All sixteen, in order. */
export const HANDSHAKES: readonly Shake[] = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j): Shake => {
  const n = i * 4 + j + 100;
  const last = i + j === 6;
  // Everybody lets go in time for the next one.
  const next = Math.min(i < 3 ? when(i + 1, j, NEAR) : 99, j < 3 ? when(i, j + 1, NEAR) : 99);
  return {
    pair: [i, j], on: when(i, j, NEAR), off: Math.min(next - 0.27, when(i, j, last ? 2 : 2.2 + luck(n) * 1.6)),
    pumps: last ? 2.5 : [1, 1.5, 2, 2][Math.floor(luck(n + 20) * 4)]!, firm: 0.8 + luck(n + 40) * 0.9, high: 25.4 + luck(n + 60) * 1.9, nod: last ? 0.2 : Math.max(0, luck(n + 80) - 0.35) * 0.3,
  };
})).sort((a, b) => a.on - b.on);
/** Each person's four, in order. */
const MINE = ([0, 1] as const).map((line) => [0, 1, 2, 3].map((who) => HANDSHAKES.filter(({ pair }) => pair[line] === who)));

/** Where somebody is, which way they face, and how they lean, which is so far for each unit up. */
export interface Place { x: number; y: number; angle: number; leanX: number; leanY: number }

/** How much of somebody's attention each of their handshakes has: it comes over `lead` seconds before, and goes over `tail` after. */
const minding = (line: Line, who: number, age: number, lead: number, tail: number): number[] => {
  const all = MINE[line]![who]!.map(({ on, off }) => ease((age - on + lead) / lead) * (1 - ease((age - off) / tail)));
  const sum = all.reduce((a, b) => a + b, 0);
  return sum > 1 ? all.map((v) => v / sum) : all;
};
/** How far round from straight ahead the other one is. */
const towards = ({ pair }: Shake, age: number): number => Math.atan2(ASIDE, apart(...pair, age));

export function placeOf(line: Line, who: number, age: number): Place {
  const n = line * 4 + who;
  const way = line ? -1 : 1;
  const mine = MINE[line]![who]!;
  let [turn, forward] = [0.03 * Math.sin(age * 1.1 + n), 0.015 + luck(n + 300) * 0.03];
  for (const [k, much] of minding(line, who, age, 0.42 + luck(n + 320) * 0.2, 0.45).entries()) {
    turn += much * clamp(towards(mine[k]!, age) * 0.44, 0, 0.62);
    forward += much * 0.05;
  }
  const angle = (line ? Math.PI : 0) + turn;
  // Weight goes slowly from one foot to the other.
  const sway = Math.sin(age * (1.5 + luck(n + 340)) + n * 1.7) * 0.022;
  return {
    x: way * gone(line, who, age), y: -way * aside(line, who, age), angle,
    leanX: Math.cos(angle) * forward - Math.sin(angle) * sway, leanY: Math.sin(angle) * forward + Math.cos(angle) * sway,
  };
}

/** The spot where two hands meet: halfway between the two, going up and down. */
export function meeting(s: Shake, age: number): P3 {
  const [a, b] = [placeOf(0, s.pair[0], age), placeOf(1, s.pair[1], age)];
  const t = clamp((age - s.on) / (s.off - s.on), 0, 1);
  return [(a.x + b.x) / 2, (a.y + b.y) / 2, s.high - Math.sin(t * s.pumps * TAU) * s.firm * Math.sqrt(Math.sin(t * Math.PI))];
}

/** From the rink to somebody's own forward, right and up. */
export const inside = ({ x, y, angle, leanX, leanY }: Place, [px, py, z]: P3): P3 => {
  const [dx, dy, c, s] = [px - x - leanX * z, py - y - leanY * z, Math.cos(angle), Math.sin(angle)];
  return [(dx * c + dy * s) / BODY, (dy * c - dx * s) / BODY, z / BODY];
};
export const outside = ({ x, y, angle, leanX, leanY }: Place, [f, r, u]: P3): P3 => {
  const [c, s, z] = [Math.cos(angle), Math.sin(angle), u * BODY];
  return [x + (f * c - r * s) * BODY + leanX * z, y + (f * s + r * c) * BODY + leanY * z, z];
};

/** Where the right hand hangs. The left one stays where it was made, with a stick and a helmet in it. */
const IDLE = [[1.8, 6.9, 21.8], [2.6, 7.2, 22.2], [1.2, 7.1, 21.5], [3, 8.2, 20]] as const;

export interface Greeter extends Place {
  /** How far the head is turned and tipped, on top of the body. */
  gaze: number; nod: number;
  bent: readonly [left: Bent, right: Bent];
  /** Whose hands they are holding. Never more than one. */
  holding: readonly number[];
}

/** Everything about somebody in the line at a moment. `bones` are those of whichever figure they are drawn as. */
export function greeterAt(line: Line, who: number, age: number, bones: readonly Bones[]): Greeter {
  const n = line * 4 + who;
  const place = placeOf(line, who, age);
  const mine = MINE[line]![who]!;
  const right = IDLE[who]!;
  const [full, heavy] = [bones[0]!.hand, who < 3 ? 1 : 0];
  const loose = Math.sin(age * (1.6 + luck(n + 200)) + n * 2.3);
  // Arms reach out early or late, but never before the last hand has been let go.
  const lead = 0.34 + luck(n + 220) * 0.2;
  const weights = mine.map(({ on, off }, k) => {
    const from = Math.max(on - lead, k ? mine[k - 1]!.off + 0.02 : -9);
    return age < on ? ease((age - from) / (on - from)) : 1 - ease((age - off) / Math.min(0.34, (mine[k + 1]?.on ?? 99) - off));
  });
  const sum = Math.max(1, weights.reduce((a, b) => a + b, 0));
  let hand: P3 = [right[0] + loose * 0.5, right[1], right[2] + loose * 0.15];
  const idle = hand;
  let touch = 0;
  for (const [k, w] of weights.entries()) if (w > 0) {
    const s = mine[k]!;
    // Once they let go, the hand comes away from where it was, and isn't left behind.
    const at = age > s.off ? inside(placeOf(line, who, s.off), meeting(s, s.off)) : inside(place, meeting(s, age));
    // Too far away to reach yet: it goes out in front.
    const far = Math.max(1, Math.hypot(at[0], at[1] - 4.5) / 11.5);
    const to: P3 = [at[0] / far, 4.5 + (at[1] - 4.5) / far, at[2]];
    const m = w / sum;
    hand = [hand[0] + (to[0] - idle[0]) * m, hand[1] + (to[1] - idle[1]) * m, hand[2] + (to[2] - idle[2]) * m];
    touch += m;
  }
  let [gaze, nod] = [0.1 * Math.sin(age * 0.8 + n * 3) + (age < mine[0]!.on ? 0.22 : 0), 0];
  const turned = place.angle - (line ? Math.PI : 0);
  for (const [k, m] of minding(line, who, age, 0.5 + luck(n + 240) * 0.35, 0.3 + luck(n + 260) * 0.3).entries()) {
    const s = mine[k]!;
    gaze += (clamp(towards(s, age) - turned, -0.2, 0.75) - gaze) * m;
    nod += m * (0.05 + s.nod * Math.sin(Math.PI * clamp((age - s.on) / (s.off - s.on), 0, 1)));
  }
  return {
    ...place, gaze, nod,
    bent: [bend(bones[0]!, [full[0] - loose * 0.35 * heavy, full[1], full[2] + loose * 0.3 * heavy], 0), bend(bones[1]!, hand, 1, Math.min(1, touch))],
    holding: mine.filter(({ on, off }) => age >= on && age <= off).map(({ pair }) => pair[1 - line]!),
  };
}

/** Where on the rink somebody's right palm is. */
export const palmAt = (g: Greeter): P3 => outside(g, palmOf(g.bent[1]));
