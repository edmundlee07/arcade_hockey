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
  arena: { name: 'ARENA', at: '', about: ['PACKED TO THE RAFTERS,', 'WITH BRIGHT LIGHTS AND', 'THE CROWD ROARING.'], boards: { bounce: PUCK.boardBounce, rough: 0 }, full: true },
  classic: { name: 'OUTDOOR CLASSIC', at: 'OUTDOOR CLASSIC', about: ['UNDER THE FLOODLIGHTS', 'IN A SNOWY, SOLD-OUT', 'FOOTBALL STADIUM.'], boards: { bounce: PUCK.boardBounce * 0.94, rough: 0.12 }, full: true },
  pond: { name: 'POND', at: 'LOON LAKE', about: ['SKATE A FROZEN LAKE AS', 'THE SUN DROPS BEHIND', 'SNOWY MOUNTAINS.'], boards: { bounce: PUCK.boardBounce * 0.9, rough: 0.08 } },
  backyard: { name: 'BACKYARD', at: 'THE BACK YARD', about: ['HOCKEY AFTER DARK,', 'UNDER STRING LIGHTS,', 'WITH A DOG ON THE ICE.'], boards: { bounce: PUCK.boardBounce, rough: 0 } },
};
