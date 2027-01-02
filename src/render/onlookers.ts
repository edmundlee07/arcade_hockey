import { RINK } from '../data/tuning';
import type { Place } from '../data/places';
import { CENTER_X, CENTER_Y } from '../sim/rink';
import { KENNEL } from '../sim/quirks';
import { FIRE, ROWS, STANDS } from './pond';

/** Somebody watching from the snow, or from the back step. `way` is one of `Folk`. */
export interface Onlooker { x: number; y: number; z: number; angle: number; size: number; who: number; way: 'stand' | 'sit' | 'dog' }

const facing = (x: number, y: number, tx: number, ty: number): number => Math.atan2(ty - y, tx - x);
const at = (x: number, y: number, who: number, way: Onlooker['way'] = 'stand', size = 1, z = 0, tx = CENTER_X, ty = y + (CENTER_Y - y) * 0.4): Onlooker =>
  ({ x, y, z, angle: facing(x, y, tx, ty), size, who, way });
const [fx, fy] = FIRE;
const R = RINK.width;

/**
 * A crowd along one stretch of the boards, or behind a net: neighbours and
 * children two deep, no two standing quite alike, looking over at the play.
 */
function crowd(side: 'left' | 'right' | 'far', from: number, to: number, seed: number, z = 0): Onlooker[] {
  const all: Onlooker[] = [];
  let along = from;
  let who = seed;
  for (let i = 0; along <= to; i++) {
    // Always the same crowd, without a list of it.
    const luck = (k: number) => ((Math.sin((seed + i) * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    const back = i % 2;
    // Never in the same coat as whoever is next to them, or behind.
    who = (who + 2 + Math.floor(luck(3) * 4)) % 8;
    const child = !back && luck(1) < 0.45;
    const out = RINK.boards + 12 + back * 15 + luck(2) * 4;
    const [x, y] = side === 'far' ? [along, -out] : [side === 'left' ? -out : R + out, along];
    all.push(at(x, y, who, 'stand', child ? 0.66 + luck(4) * 0.1 : 0.96 + luck(4) * 0.08, z + back * 3, side === 'far' ? CENTER_X : x + (CENTER_X - x) * 0.6));
    along += 10 + luck(5) * 7;
  }
  return all;
}

export const ONLOOKERS: Record<Exclude<Place, 'arena'>, readonly Onlooker[]> = {
  pond: [
    // Round the fire, and one who can't look away from the game.
    at(fx - 14, fy - 34, 0, 'sit', 1, 9, fx, fy), at(fx + 12, fy - 34, 1, 'sit', 0.96, 9, fx, fy), at(fx - 34, fy + 2, 2, 'sit', 1, 9, CENTER_X, fy),
    at(-60, 474, 5),
    ...crowd('left', 150, 214, 3), ...crowd('left', 246, 322, 11), ...crowd('left', 616, 700, 23), ...crowd('left', 742, 800, 37),
    ...crowd('right', 262, 368, 41), ...crowd('right', 566, 668, 59), ...crowd('far', 150, 214, 71), ...crowd('far', 330, 372, 83),
    at(272, -48, 0, 'stand', 1, 0, 290, 300), at(421, -168, 5, 'stand', 1, 9, 300, 300),
    // The stands, which are as full as they get.
    ...([[0, 0, 0.28, 3], [0, 1, 0.5, 1], [0, 1, 0.66, 7], [0, 2, 0.8, 4], [1, 0, 0.3, 5], [1, 0, 0.44, 0], [1, 1, 0.72, 2], [1, 2, 0.52, 6]] as const)
      .map(([stand, row, t, who]) => at(R + ROWS[row][0], STANDS[stand][0] + t * (STANDS[stand][1] - STANDS[stand][0]), who, 'sit', who === 4 ? 0.8 : 1, ROWS[row][1] + 2.4)), at(-30, 470, 8, 'dog'),
  ],
  classic: [
    // Crews with their hands in their pockets, children waiting for their turn, and whoever sings at the break.
    at(-62, 330, 7), at(R + 62, 540, 3), at(-66, 196, 2, 'stand', 1, 0, -86, 190), at(-104, 182, 5, 'stand', 1, 0, -86, 196),
    at(R + 66, 706, 0), at(R + 104, 716, 1, 'stand', 1, 0, R + 86, 706), at(-60, 566, 6), at(R + 58, 322, 2), at(48, -56, 4),
    at(-200, 400, 4, 'stand', 0.66, 0, -200, 470), at(-176, 440, 6, 'stand', 0.7, 0, -210, 500), at(-214, 486, 1, 'stand', 0.62, 0, -180, 440),
    at(-190, 520, 3, 'stand', 0.72, 0, -200, 470), at(-170, 494, 0, 'stand', 0.64, 0, -200, 470),
    at(R + 170, 430, 5, 'stand', 1, 14), at(R + 168, 462, 1, 'stand', 1, 14), at(R + 194, 392, 7, 'stand', 1, 14),
    at(262, -140, 2, 'stand', 1, 0, 300, -100), at(-104, 92, 3), at(R + 104, 92, 6), at(-44, 860, 9, 'dog'),
  ],
  backyard: [
    // Mum, dad and a grandparent on the deck, the children right by the boards, and the dog.
    at(170, -74, 1, 'stand', 0.98, 10, 200, 300), at(192, -78, 3, 'stand', 1.04, 10, 210, 300), at(330, -78, 0, 'sit', 0.98, 19, 280, 300),
    at(-58, 470, 7),
    // The rest of the street has come round as well.
    ...crowd('left', 236, 326, 5), ...crowd('left', 616, 690, 17), ...crowd('left', 740, 790, 29),
    ...crowd('right', 176, 226, 31), ...crowd('right', 262, 352, 43), ...crowd('right', 570, 660, 61), ...crowd('right', 730, 786, 73),
    // Whoever keeps score, and the dog by its house.
    at(R + 53, CENTER_Y, 0, 'sit', 1, 8, CENTER_X, CENTER_Y), at(KENNEL.x, KENNEL.y, 9, 'dog'),
  ],
};
