import { carve, stride, trouser } from './body';
import { add, along, joint, M, mix, sub, unit } from './mold';
import type { Mold, P3 } from './mold';
import { boot, fist, SHIN, SKATER, skeleton, sleeve, sweater, THIGH, top } from './player';
import type { Foot, Hold } from './player';

/**
 * The referee: the player of player.ts in a striped shirt and long black
 * trousers, with bare hands, a whistle, and no stick or padding.
 */

/**
 * What a referee can be doing. `Drop` holds the puck over the dot, and `Open` has just let go of it.
 * The last five are for penalties: a hand coming down on a leg, a fist in a palm, and crossed arms.
 */
export const Duty = { Watch: 0, Drop: 1, Open: 2, Point: 3, Wide: 4, Cross: 5, Arm: 6, Hop: 7, Send: 8, Chop: 9, Chopped: 10, Fist: 11, Pound: 12, Block: 13 } as const;
export const DUTIES = 14;

const REFEREE = { ...SKATER, shoulders: 4.15, pads: 0.93, sleeves: 0.86 };
/** How far in front the hand with the puck is, and how high. */
export const HELD: P3 = [12, 1, 17];

const EVEN: readonly [Foot, Foot] = [{ at: [0.6, -3.7, 3], turn: -0.2 }, { at: [0.2, 3.7, 3], turn: 0.22 }];
/** Each duty: how the body is held, where the skates are, where the hands are, and which way a finger points. */
interface Doing extends Hold { feet: readonly [left: Foot, right: Foot]; hands: readonly [left: P3, right: P3]; poles?: readonly [P3, P3]; finger?: P3 }

const AWAY: readonly [P3, P3] = [[-0.6, -1, -0.2], [-0.6, 1, -0.2]];
/** A whistle held to the mouth. */
const BLOW: P3 = [5.6, -1.1, 35.4];
const DOING: Record<number, Doing> = {
  // Leaning on their knees a little, as they do between whistles.
  [Duty.Watch]: { hip: [-2.8, 0, 20.9], lean: 0.6, crane: 0.35, feet: [{ at: [1, -4.2, 3], turn: -0.15 }, { at: [0, 4.2, 3], turn: 0.18 }], hands: [[4.6, -4.7, 17.6], [4.4, 4.7, 17.6]] },
  // One arm out over the dot, and the other tucked behind the back.
  [Duty.Drop]: { hip: [-4.6, 0, 20], lean: 0.8, crane: 0.4, twist: -0.12, feet: [{ at: [0, -5.6, 3], turn: -0.25 }, { at: [-0.6, 5.6, 3], turn: 0.25 }], hands: [[-5.6, -1.4, 26.4], HELD], poles: [[-0.5, -1, 0.1], [-0.4, 1, 0.2]] },
  [Duty.Open]: { hip: [-4.8, 0, 20.6], lean: 0.66, crane: 0.4, feet: [{ at: [0, -5.6, 3], turn: -0.25 }, { at: [-0.6, 5.6, 3], turn: 0.25 }], hands: [[-5.8, -1.4, 26], [10, 6.4, 24.4]] },
  // Whistle in, and an arm straight at the net.
  [Duty.Point]: { hip: [-0.7, 0, 22.7], lean: 0.16, twist: -0.2, way: 0, feet: [{ at: [-1.6, -4.2, 3], turn: -0.3 }, { at: [2, 3.6, 3], turn: 0.1 }], hands: [BLOW, [12.6, 5.4, 25.4]], poles: [[0.2, -1, -0.5], [-0.4, 1, 0]], finger: [0.82, 0.06, -0.57] },
  [Duty.Wide]: { hip: [-1.4, 0, 21.8], lean: 0.24, crane: 0.4, feet: EVEN, hands: [[2.4, -17.6, 30.6], [2.4, 17.6, 30.6]], poles: [[-0.4, 0, -1], [-0.4, 0, -1]] },
  [Duty.Cross]: { hip: [-2, 0, 21.2], lean: 0.36, crane: 0.4, feet: EVEN, hands: [[10, 3.6, 25.4], [9, -3.6, 24]], poles: AWAY },
  // Trouble: one hand straight up while play goes on.
  [Duty.Arm]: { hip: [-1.6, 0, 21.8], lean: 0.26, crane: 0.4, feet: [{ at: [2.6, -4, 3], turn: -0.1 }, { at: [-1.4, 4, 3], turn: 0.15 }], hands: [BLOW, [1.6, 6, 46]], poles: [[0.2, -1, -0.5], [0, 1, 0]] },
  [Duty.Hop]: { hip: [-1.4, 0, 21.6], lean: 0.34, crane: 0.4, feet: [{ at: [1.8, -5.6, 7.4], turn: -0.3, tip: 0.35 }, { at: [1, 5.6, 7.4], turn: 0.3, tip: 0.35 }], hands: [[2.4, -14.4, 29], [2.4, 14.4, 29]], poles: [[-0.4, 0, -1], [-0.4, 0, -1]] },
  // Off you go.
  [Duty.Send]: { hip: [-0.7, 0, 22.7], lean: 0.08, twist: -0.2, way: 0, feet: [{ at: [-1.6, -4.2, 3], turn: -0.3 }, { at: [2, 3.6, 3], turn: 0.1 }], hands: [BLOW, [15, 5, 33]], poles: [[0.2, -1, -0.5], [-0.4, 1, -0.2]], finger: [1, 0, 0.02] },
  [Duty.Chop]: { hip: [-2.6, 0, 21.4], lean: 0.44, twist: 0.12, feet: [{ at: [-1.8, -4.4, 3], turn: -0.2 }, { at: [3.4, 4, 3], turn: 0.12 }], hands: [[2, -7.6, 20], [11, 11, 27]], poles: AWAY },
  [Duty.Chopped]: { hip: [-4, 0, 20], lean: 0.86, twist: 0.12, feet: [{ at: [-1.8, -4.4, 3], turn: -0.2 }, { at: [3.4, 4, 3], turn: 0.12 }], hands: [[1, -7.6, 19], [6.6, 7, 11.4]], poles: AWAY },
  [Duty.Fist]: { hip: [-1.4, 0, 21.8], lean: 0.24, crane: 0.3, feet: EVEN, hands: [[9, -3.4, 27], [7.4, 9.6, 28.4]], poles: AWAY },
  [Duty.Pound]: { hip: [-1.4, 0, 21.8], lean: 0.24, crane: 0.3, feet: EVEN, hands: [[9.4, -1.2, 27], [9.4, 1.4, 27.2]], poles: AWAY },
  [Duty.Block]: { hip: [-1, 0, 22], lean: 0.16, crane: 0.3, feet: EVEN, hands: [[7.8, 5.4, 32], [9.4, -5.4, 32]], poles: [[0.2, -1, -0.6], [0.2, 1, -0.6]] },
};

/** On a duty, or below zero skating: `t` is how far through a stride, forwards or backwards. */
export function drawReferee(s: Mold, duty: number, t = 0, back = false): void {
  const over = Math.sin(t * Math.PI * 2);
  const swing = Math.cos((t - 0.46) * Math.PI * 2);
  const doing: Doing = duty >= 0 ? DOING[duty]!
    : back ? { hip: [-3, over, 20], lean: 0.34, way: 0, crane: 0.4, feet: [carve(t + 0.5, -1), carve(t, 1)], hands: [[3.6 + swing, -7.6, 21.4], [3.6 - swing, 7.6, 21.4]] }
      : { hip: [-1.9, -1.5 * over, 20.4], lean: 0.52, way: 0, crane: 0.45, feet: [stride(t + 0.5, -1), stride(t, 1)], hands: [[4.6 - swing * 5.4, -6.6, 21.6 + Math.abs(swing) * 1.4], [4.6 + swing * 5.4, 6.6, 21.6 + Math.abs(swing) * 1.4]] };
  const k = skeleton(doing, REFEREE);
  for (const side of [-1, 0, 1]) s.ball(along(k.hold.hip, [k.hips, side * 1.6], [k.up, 0.2]), 2.7, M.Pants);
  for (const i of [0, 1] as const) longLeg(s, along(k.hold.hip, [k.hips, (i * 2 - 1) * k.build.hips]), doing.feet[i]);
  sweater(s, k);
  for (const i of [0, 1] as const) {
    const [shoulder, hand] = [k.shoulders[i], doing.hands[i]];
    const elbow = joint(shoulder, hand, SKATER.upper, SKATER.fore, (doing.poles ?? AWAY)[i]);
    const wrist = mix(elbow, hand, 0.78);
    if (s.weave) sleeve(s, k, i, elbow, wrist);
    else {
      // Rings of black and white, and an orange band above the elbow.
      s.limb(shoulder, elbow, 2.1, 1.75, M.Jersey, [0.12, 0.3, M.Trim], [0.52, 0.86, M.Glove]);
      s.limb(elbow, wrist, 1.75, 1.35, M.Jersey, [0.22, 0.46, M.Trim], [0.82, 1, M.Trim]);
    }
    s.limb(mix(elbow, hand, 0.72), mix(elbow, hand, 0.92), 0.95, 0.85, M.Skin);
    if (s.weave) fist(s, hand, elbow, 1.4, M.Skin);
    else s.ball(hand, 1.45, M.Skin);
    if (i === 1 && doing.finger) s.limb(hand, along(hand, [unit(doing.finger), 3.4]), 0.62, 0.45, M.Skin);
  }
  top(s, k, true);
  if (doing.hands[0] === BLOW) s.limb(add(BLOW, -0.5, 0.6, 0.6), add(BLOW, 0.5, 0.2, 0.7), 0.5, 0.6, M.Silver);
}

/** Long trousers over a light shin guard, down to a skate. */
function longLeg(s: Mold, socket: P3, { at: foot, turn = 0, tip = 0 }: Foot): void {
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const toe: P3 = [c * Math.cos(tip), n * Math.cos(tip), -Math.sin(tip)];
  const up: P3 = [c * Math.sin(tip), n * Math.sin(tip), Math.cos(tip)];
  const ankle = along(foot, [up, 2], [toe, -1.4]);
  const knee = joint(socket, ankle, THIGH, SHIN, [Math.cos(turn * 0.6), Math.sin(turn * 0.6), 0.2]);
  if (s.weave) trouser(s.weave, socket, knee, along(ankle, [unit(sub(ankle, knee)), 1.1]), 0.98);
  else {
    s.limb(socket, knee, 2.7, 1.95, M.Pants);
    s.limb(knee, ankle, 1.95, 1.7, M.Pants);
  }
  boot(s, foot, toe, up);
}
