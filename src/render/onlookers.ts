import { RINK } from '../data/tuning';
import type { Place } from '../data/places';
import { CENTER_X, CENTER_Y } from '../sim/rink';
import { FIRE } from './outdoors';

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
    at(-42, 240, 3), at(-46, 262, 4, 'stand', 0.7), at(-44, 470, 5), at(-46, 640, 6, 'stand', 0.74), at(-44, 660, 7),
    at(R + 44, 330, 6, 'stand', 0.7), at(R + 46, 590, 2), at(R + 44, 676, 1, 'stand', 1.02), at(R + 46, 696, 4, 'stand', 0.66),
    at(272, -48, 0, 'stand', 1, 0, 290, 300), at(108, -60, 5, 'stand', 1, 7, 140, 300), at(-44, 498, 8, 'dog'),
  ],
  backyard: [
    // Mum, dad and a grandparent on the deck, the children right by the boards, and the dog.
    at(170, -74, 1, 'stand', 0.98, 10, 200, 300), at(192, -78, 3, 'stand', 1.04, 10, 210, 300), at(330, -78, 0, 'sit', 0.98, 19, 280, 300),
    at(-22, 300, 4, 'stand', 0.7), at(-24, 322, 6, 'stand', 0.62), at(-26, 520, 7), at(-24, 660, 2, 'stand', 0.76),
    at(R + 22, 250, 5), at(R + 24, 600, 6, 'stand', 0.72), at(R + 24, 622, 1, 'stand', 0.66),
    // Whoever keeps score, and the dog by its house.
    at(R + 53, CENTER_Y, 0, 'sit', 1, 8, CENTER_X, CENTER_Y), at(-30, 566, 9, 'dog'),
  ],
};
