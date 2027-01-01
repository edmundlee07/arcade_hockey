import type { Place } from './places';
import type { FoulKind } from '../sim/types';
import type { TeamId } from './teams';

/**
 * What the game says when it isn't explaining something. It should sound like
 * people who have spent too long at rinks: short, dry and about something in
 * particular. Instructions stay plain, and live where they are drawn.
 */

/** While the controls are up. Three of these take turns. */
export const WAITING: Record<Place, readonly string[]> = {
  arena: ["RESURFACER'S OUT", 'TAPING STICKS', 'SOMEONE FORGOT THE PUCKS', 'LOOKING FOR THE GOALIE', 'REF IS FINISHING HIS HOT DOG'],
  classic: ['SWEEPING THE SNOW OFF', 'FINDING THE FIFTY YARD LINE', 'SIXTY THOUSAND COCOAS', 'THAWING OUT THE TROMBONES'],
  pond: ['SHOVELING', 'CHECKING THE ICE. TWICE', 'PUTTING A LOG ON THE FIRE'],
  backyard: ['PLUGGING IN THE LIGHTS', 'DAD IS STILL FLOODING IT', 'ASKING THE NEIGHBORS NICELY', 'MOVING THE BARBECUE'],
};

/** After a goal, from the point of view of whoever scored it. */
export const GOALS: Record<TeamId, readonly string[]> = {
  privateers: ['RIGHT OFF THE DOCK', 'THAT WOKE UP THE HARBOR', 'FINDERS KEEPERS'],
  hounds: ['SOMEBODY LEFT THE GATE OPEN', 'GOOD BOY', 'HE FETCHED THAT ONE HIMSELF'],
  motors: ['STILL UNDER WARRANTY', 'STARTED FIRST TRY', "THAT'LL BUFF OUT"],
  owls: ['WAITED ALL NIGHT FOR THAT', 'NEVER MADE A SOUND', 'SAW IT BEFORE YOU DID'],
  pigeons: ['RIGHT ON YOUR WINDSHIELD', 'COO', 'STOLE YOUR LUNCH TOO'],
  beavers: ['MEASURED TWICE, SHOT ONCE', 'CHEWED RIGHT THROUGH THEM', "THEY'LL BUILD ON THAT"],
};
/** What each penalty is called, and what it was for. */
export const FOULS: Record<FoulKind, { name: string; why: string; short: string }> = {
  interference: { name: 'INTERFERENCE', why: 'HIT SOMEBODY WITHOUT THE PUCK', short: 'NO PUCK, NO HIT' },
  boarding: { name: 'BOARDING', why: 'HIT FROM BEHIND, INTO THE BOARDS', short: 'NOT FROM BEHIND, NOT THERE' },
  tripping: { name: 'TRIPPING', why: 'GOT THE SKATES, NOT THE PUCK', short: 'POKE THE PUCK, NOT THE SKATES' },
};
export const EMPTY = 'NOBODY HOME';
export const SOFT = "GOALIE WOULD LIKE THAT ONE BACK";

export const WINS: Record<TeamId, readonly string[]> = {
  privateers: ['CHOWDER IS ON YOU', "TIDE'S IN"],
  hounds: ['WHO WANTS A TREAT', 'SLEEPING ON THE GOOD COUCH TONIGHT'],
  motors: ['PUNCH OUT AND GO HOME', 'RAN LIKE A DREAM'],
  owls: ['OF COURSE WE DID', 'NOW GO TO SLEEP'],
  pigeons: ['FREE BAGELS TOMORROW', 'GET OFF OUR LEDGE'],
  beavers: ['SOLID WORK. BACK AT IT MONDAY', 'DOUBLE DOUBLES ALL ROUND'],
};

/** After losing by one, by two or three, and by more. */
const LOSSES = [
  ['ONE BAD BOUNCE', 'THAT ONE STINGS', 'WE HAD THEM'],
  ['NOT OUR NIGHT', 'LEGS WERE GONE', 'BLAME THE LONG DRIVE'],
  ['BUS LEAVES IN TEN', 'NOBODY TALK', 'WE DO NOT SPEAK OF THIS'],
] as const;
export const lossLine = (by: number, turn: number): string => pick(LOSSES[by < 2 ? 0 : by < 4 ? 1 : 2], turn);

/** The same one for as long as `turn` stays the same. */
export const pick = <T>(from: readonly T[], turn: number): T => from[Math.floor(turn) % from.length]!;

/** What each line of the main menu is for, in a few words. Lines that explain themselves go without. */
export const BLURBS: Record<string, string> = {
  'CUP FINAL': 'ONE GAME FOR THE CUP', 'QUICK MATCH': 'ANY TEAM, ANY ICE', SHOOTOUT: 'JUST YOU AND THE GOALIE', '2 PLAYERS': 'SAME COUCH, SAME KEYS',
  PRACTICE: 'THE ICE TO YOURSELF', CONTROLS: 'CHANGE ANY KEY', SOUND: 'HORNS, SKATES AND ORGAN',
  PUCK: 'YOU EARNED THE GOLD ONE',
};

/** What runs along the bottom of the main menu: last night's scores, then the news. */
export const RESULTS: readonly (readonly [TeamId, number, TeamId, number, string])[] = [
  ['privateers', 3, 'beavers', 2, 'FINAL'], ['hounds', 5, 'motors', 4, 'OT'], ['owls', 1, 'pigeons', 0, 'FINAL'], ['motors', 2, 'privateers', 6, 'FINAL'], ['beavers', 3, 'owls', 2, 'S/O'],
];
export const NEWS = [
  'POND CLOSED TUESDAY. BIG CRACK', "STEIN: 'I SAW IT. I JUST DIDN'T STOP IT'", 'RESURFACER WINS THIRD STAR',
  'OCTOPUS RETURNED TO FISH COUNTER', 'GLASS MAN PUTS IN FOR OVERTIME', "DOG DENIES EVERYTHING",
  'LOST: ONE GLOVE, LEFT, SECTION 12',
] as const;
