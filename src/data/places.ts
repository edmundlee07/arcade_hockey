import { PUCK } from './tuning';

export const PLACE_IDS = ['arena', 'pond', 'backyard'] as const;
export type Place = (typeof PLACE_IDS)[number];

export const PLACES: Record<Place, {
  name: string;
  /** Where the game is, as the score box says it. The arena goes by the home team's own name. */
  at: string;
  /** What to expect there. */
  about: readonly [string, string];
  /** How lively the boards are, and how unevenly the puck comes off them, in radians. */
  boards: { bounce: number; rough: number };
}> = {
  arena: { name: 'ARENA', at: '', about: ['BRIGHT LIGHTS, BIG CROWD', 'FAST, TRUE BOARDS'], boards: { bounce: PUCK.boardBounce, rough: 0 } },
  pond: { name: 'POND', at: 'LOON LAKE', about: ['FRESH AIR, FALLING SNOW', 'SNOWBANKS STOP THE PUCK'], boards: { bounce: 0.3, rough: 0.2 } },
  backyard: { name: 'BACKYARD', at: 'THE BACK YARD', about: ['STRING LIGHTS, HOT COCOA', 'BOARDS BOUNCE FUNNY'], boards: { bounce: 0.7, rough: 0.6 } },
};
