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
  arena: ["RESURFACER'S OUT", 'TAPING STICKS', 'SOMEONE FORGOT THE PUCKS', 'SHARPENING ONE SKATE', 'LOOKING FOR THE GOALIE', 'REF IS FINISHING HIS HOT DOG'],
  classic: ['SWEEPING THE SNOW OFF', 'FINDING THE FIFTY YARD LINE', 'SIXTY THOUSAND COCOAS', 'THAWING OUT THE TROMBONES'],
  pond: ['SHOVELING', 'CHECKING THE ICE. TWICE', 'BOOTS ARE THE GOALPOSTS. KIDDING', 'WAITING FOR THE KID WITH THE NET'],
  backyard: ['PLUGGING IN THE LIGHTS', 'DAD IS STILL FLOODING IT', 'ASKING THE NEIGHBORS NICELY', 'MOVING THE BARBECUE'],
};

/** After a goal, from the point of view of whoever scored it. */
export const GOALS: Record<TeamId, readonly string[]> = {
  privateers: ['RIGHT OFF THE DOCK', 'THAT WOKE UP THE HARBOR', 'PUT IT WITH THE OTHERS', 'FINDERS KEEPERS'],
  hounds: ['SOMEBODY LEFT THE GATE OPEN', 'GOOD BOY', 'HE FETCHED THAT ONE HIMSELF', 'NOT GIVING IT BACK EITHER'],
  motors: ['STILL UNDER WARRANTY', 'BUILT ON THE NIGHT SHIFT', 'STARTED FIRST TRY', "THAT'LL BUFF OUT"],
  owls: ['WAITED ALL NIGHT FOR THAT', 'NEVER MADE A SOUND', 'SAW IT BEFORE YOU DID', "IT'S PAST YOUR BEDTIME"],
  pigeons: ['RIGHT ON YOUR WINDSHIELD', 'COO', 'EVERYBODY MOVE OVER', 'STOLE YOUR LUNCH TOO'],
  beavers: ['MEASURED TWICE, SHOT ONCE', 'CHEWED RIGHT THROUGH THEM', "THEY'LL BUILD ON THAT", 'NICE BIT OF WORK'],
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

/** What each line of the menus is for, in a few words. */
export const BLURBS: Record<string, string> = {
  'CUP FINAL': 'ONE GAME FOR THE CUP', 'QUICK MATCH': 'ANY TEAM, ANY ICE', SHOOTOUT: 'JUST YOU AND HIM', '2 PLAYERS': 'SAME COUCH, SAME KEYS',
  PRACTICE: 'THE ICE TO YOURSELF', CONTROLS: 'CHANGE ANY KEY', SOUND: 'HORNS, SKATES AND ORGAN',
  'WEAR IT NEXT': 'SMELLS OF MOTHBALLS', 'PLAY WITH IT': 'TRY NOT TO LOSE IT', LATER: "IT'LL KEEP",
  'KEEP PLAYING': 'BACK TO THE BENCH', 'START AGAIN': 'FORGET THIS EVER HAPPENED', SCORES: 'CHANGE THE SCORE BOX', 'MAIN MENU': 'HIT THE SHOWERS',
  REMATCH: 'SAME TEAMS, SAME ICE', PUCK: 'YOU EARNED THE GOLD ONE', 'CHANGE TEAMS': 'NEW SWEATERS TOO',
};

/** The small print about each way to play, for screens with room for it. */
export const SPECS: Record<string, readonly (readonly [string, string])[]> = {
  'CUP FINAL': [['FORMAT', '3 PERIODS, 1 MINUTE EACH'], ['ICE', "THE HOME TEAM'S RINK"], ['AT STAKE', 'THE CUP, AND A RETRO JERSEY']],
  'QUICK MATCH': [['FORMAT', '3 PERIODS, 1 MINUTE EACH'], ['ICE', 'FOUR RINKS, ONE WITH A ROOF'], ['AT STAKE', 'BRAGGING RIGHTS']],
  SHOOTOUT: [['FORMAT', '3 SHOTS EACH, THEN SUDDEN DEATH'], ['ICE', 'FOUR RINKS, ONE WITH A ROOF'], ['AT STAKE', "SOMEBODY'S NERVES"]],
  PRACTICE: [['FORMAT', 'NO CLOCK, NO HITTING'], ['ICE', 'YOURS UNTIL PUBLIC SKATE'], ['AT STAKE', 'NOTHING. RELAX']],
  CONTROLS: [['MOVE', 'ANY FOUR KEYS YOU LIKE'], ['SPARE SET', 'WORKS AT THE SAME TIME'], ['ALSO', 'PLUG IN A CONTROLLER']],
  PUCK: [['GOLD', 'FOR WINNING THE CUP ON HARD'], ['WORTH', 'THE SAME. IT JUST LOOKS BETTER'], ['CARE', 'PLEASE DO NOT BITE IT']],
  SOUND: [['HORNS', 'SIX, ONE PER TEAM'], ['CROWD', 'FROM THE FAR SEATS'], ['ORGAN', 'CAN BE SENT HOME EARLY']],
};

/** What runs along the bottom of the main menu: last night's scores, then the news. */
export const RESULTS: readonly (readonly [TeamId, number, TeamId, number, string])[] = [
  ['privateers', 3, 'beavers', 2, 'FINAL'], ['hounds', 5, 'motors', 4, 'OT'], ['owls', 1, 'pigeons', 0, 'FINAL'], ['motors', 2, 'privateers', 6, 'FINAL'], ['beavers', 3, 'owls', 2, 'S/O'],
];
export const NEWS = [
  'PARKING STILL $40', 'OUTDOOR CLASSIC SOLD OUT. BRING A HAT', 'POND CLOSED TUESDAY. BIG CRACK', "STEIN: 'I SAW IT. I JUST DIDN'T STOP IT'", 'RESURFACER WINS THIRD STAR',
  'OCTOPUS RETURNED TO FISH COUNTER', 'GLASS MAN PUTS IN FOR OVERTIME', "DOG DENIES EVERYTHING",
  'LOST: ONE GLOVE, LEFT, SECTION 12', "BACKYARD GAME MOVED TO 4 PM. IT'S A SCHOOL NIGHT",
] as const;
