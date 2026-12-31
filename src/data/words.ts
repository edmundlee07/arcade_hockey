import type { Place } from './places';
import type { TeamId } from './teams';

/**
 * What the game says when it isn't explaining something. It should sound like
 * people who have spent too long at rinks: short, dry and about something in
 * particular. Instructions stay plain, and live where they are drawn.
 */

/** While the controls are up. Three of these take turns. */
export const WAITING: Record<Place, readonly string[]> = {
  arena: ["RESURFACER'S OUT", 'TAPING STICKS', 'SOMEONE FORGOT THE PUCKS', 'SHARPENING ONE SKATE', 'LOOKING FOR THE GOALIE', 'REF IS FINISHING HIS HOT DOG'],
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
