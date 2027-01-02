import { PUCK } from './tuning';

export const PLACE_IDS = ['arena', 'classic', 'pond', 'backyard'] as const;
export type Place = (typeof PLACE_IDS)[number];

export const PLACES: Record<Place, {
  name: string;
  /** Where the game is, as the score box says it. The arena goes by the home team's own name. */
  at: string;
  /** What it is like there: one sentence, over three short lines. */
  about: readonly [string, string, string];
  /** How lively the boards are, and how unevenly the puck comes off them, in radians. */
  boards: { bounce: number; rough: number };
  /** Whether it is full of people, with an organ, horns and benches. */
  full?: boolean;
}> = {
  arena: { name: 'ARENA', at: '', about: ['A PACKED INDOOR RINK', 'WITH BRIGHT LIGHTS,', 'GLASS AND AN ORGAN.'], boards: { bounce: PUCK.boardBounce, rough: 0 }, full: true },
  classic: { name: 'CLASSIC', at: 'OUTDOOR CLASSIC', about: ['A SNOWY NIGHT GAME IN', 'A FOOTBALL STADIUM', 'FULL OF FANS.'], boards: { bounce: PUCK.boardBounce * 0.94, rough: 0.12 }, full: true },
  pond: { name: 'POND', at: 'LOON LAKE', about: ['A FROZEN LAKE AMONG', 'SNOWY MOUNTAINS, LIT', 'BY THE SETTING SUN.'], boards: { bounce: PUCK.boardBounce * 0.9, rough: 0.08 } },
  backyard: { name: 'BACKYARD', at: 'THE BACK YARD', about: ['A HOMEMADE RINK UNDER', 'STRING LIGHTS, BEHIND', 'A HOUSE AT NIGHT.'], boards: { bounce: PUCK.boardBounce, rough: 0 } },
};
