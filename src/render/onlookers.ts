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

export const ONLOOKERS: Record<Exclude<Place, 'arena'>, readonly Onlooker[]> = {
  pond: [
    // Round the fire, and one who can't look away from the game.
    at(fx - 14, fy - 34, 0, 'sit', 1, 9, fx, fy), at(fx + 12, fy - 34, 1, 'sit', 0.96, 9, fx, fy), at(fx - 34, fy + 2, 2, 'sit', 1, 9, CENTER_X, fy),
    at(-42, 240, 3), at(-46, 262, 4, 'stand', 0.7), at(-60, 474, 5), at(-46, 640, 6, 'stand', 0.74), at(-44, 660, 7),
    at(R + 44, 330, 6, 'stand', 0.7), at(R + 46, 596, 2), at(272, -48, 0, 'stand', 1, 0, 290, 300), at(421, -168, 5, 'stand', 1, 9, 300, 300),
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
    at(-22, 300, 4, 'stand', 0.7), at(-24, 322, 6, 'stand', 0.62), at(-58, 470, 7), at(-24, 676, 2, 'stand', 0.76),
    at(R + 22, 250, 5), at(R + 24, 600, 6, 'stand', 0.72), at(R + 24, 622, 1, 'stand', 0.66),
    // Whoever keeps score, and the dog by its house.
    at(R + 53, CENTER_Y, 0, 'sit', 1, 8, CENTER_X, CENTER_Y), at(KENNEL.x, KENNEL.y, 9, 'dog'),
  ],
};
