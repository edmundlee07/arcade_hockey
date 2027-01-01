import { PUCK } from './tuning';

export const PLACE_IDS = ['arena', 'classic', 'pond', 'backyard'] as const;
export type Place = (typeof PLACE_IDS)[number];

export const PLACES: Record<Place, {
  name: string;
  /** Where the game is, as the score box says it. The arena goes by the home team's own name. */
  at: string;
  /** What to expect there. */
  about: readonly [string, string];
  /** How lively the boards are, and how unevenly the puck comes off them, in radians. */
  boards: { bounce: number; rough: number };
  /** Whether it is full of people, with an organ, horns and benches. */
  full?: boolean;
}> = {
  arena: { name: 'ARENA', at: '', about: ['SOLD OUT.', 'PARKING WAS $40.'], boards: { bounce: PUCK.boardBounce, rough: 0 }, full: true },
  classic: { name: 'CLASSIC', at: 'OUTDOOR CLASSIC', about: ['60,000 PEOPLE.', 'NOBODY BROUGHT A ROOF.'], boards: { bounce: PUCK.boardBounce * 0.94, rough: 0.12 }, full: true },
  pond: { name: 'POND', at: 'LOON LAKE', about: ['MOUNTAINS ON ALL SIDES.', 'NEAREST COFFEE: 40 MILES.'], boards: { bounce: PUCK.boardBounce * 0.9, rough: 0.08 } },
  backyard: { name: 'BACKYARD', at: 'THE BACK YARD', about: ['DAD BUILT THE BOARDS.', 'HE EVEN USED A LEVEL.'], boards: { bounce: PUCK.boardBounce, rough: 0 } },
};
