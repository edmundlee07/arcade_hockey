import type { Place } from '../data/places';
import type { ArenaMeshes, V } from './arena';
import { buildPond, paintBank, paintLake } from './pond';
import { paintSigns } from './scenery';
import { buildYard, paintPlanks, paintYardIce } from './yard';

/** The places outside, built the same way as the arena. The rink itself never changes. */
export type Outdoors = Exclude<Place, 'arena'>;

/** Everything needed to draw one of these places. */
export interface Scenery {
  meshes: ArenaMeshes;
  ice: HTMLCanvasElement;
  boards: HTMLCanvasElement;
  signs: HTMLCanvasElement;
}

/** The places that look the same whoever is playing. */
export type Plain = Exclude<Outdoors, 'classic'>;

/** Makes a place a piece at a time, so that it can be spread over a few frames. */
export function* makeScenery(place: Plain): Generator<void, Scenery> {
  const pond = place === 'pond';
  const meshes = yield* pond ? buildPond() : buildYard();
  yield;
  const ice = yield* pond ? paintLake() : paintYardIce();
  yield;
  const boards = pond ? yield* paintBank() : paintPlanks();
  yield;
  const signs = paintSigns(pond
    ? [['LOON LAKE', '#ffffff', '#40745c'], ['ICE IS THICK', '#b83040', '#e8e0c8'], ['PENALTY BOX', '#ffffff', '#b83040']]
    : [['BEDTIME 9 PM', '#b83040', '#e8e0c8'], ['BEWARE OF DOG', '#30343f', '#f0d868']]);
  return { meshes, ice, boards, signs };
}

/** How each place is lit: what every colour is multiplied by, and the colour past the end of everything. */
export const LIGHTING: Record<Place, { tone: V; far: V }> = {
  arena: { tone: [1, 1, 1], far: [0.03, 0.03, 0.05] },
  classic: { tone: [0.97, 0.98, 1.04], far: [0.2, 0.26, 0.5] },
  pond: { tone: [1.03, 0.98, 0.95], far: [0.98, 0.86, 0.76] },
  backyard: { tone: [0.9, 0.9, 1], far: [0.16, 0.18, 0.36] },
};
