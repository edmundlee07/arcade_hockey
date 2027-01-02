/**
 * Every number that changes how the game feels lives here.
 *
 * Distances are rink units (1 unit = 1 game pixel), speeds are units per
 * second and times are seconds.
 */
export const STEP = 1 / 60;

export const RINK = {
  width: 480,
  height: 940,
  /** Thickness of the boards. */
  boards: 10,
  cornerRadius: 104,
  /** Distance from the end of the rink to each goal line. */
  goalLine: 92,
};

export const NET = {
  halfWidth: 23,
  depth: 17,
  postRadius: 2,
};

export const SKATER = {
  radius: 8,
  /** Push from the skates. Top speed is accel / drag. */
  accel: 660,
  drag: 3.2,
  /** Drag when no direction is held: lower, so skaters glide to a stop. */
  glideDrag: 1.7,
  /** Extra push when reversing, so turning back never feels stuck. */
  brakeBoost: 1.5,
  /** Speed multipliers. */
  withPuck: 0.92,
  charging: 0.72,
  /** How quickly the body turns to face the held direction (radians/s). */
  turnRate: 13,
  burstSpeed: 1.55,
  burstTime: 0.32,
  burstCooldown: 0.55,
  boardBounce: 0.25,
  /** Bursting into someone this hard sends them sprawling. */
  checkSpeed: 115,
  /** Seconds spent on the ice after a hit, and safe from another once up. */
  downTime: 1.15,
  upGuard: 0.9,
  bumpBounce: 0.35,
};

export const STICK = {
  /** Where the puck sits in front of a skater carrying it. */
  reach: 16,
  /** How far from the stick a loose puck is picked up. */
  pickup: 12,
  /** Extra reach just after pressing button 1 without the puck. */
  pokeBonus: 9,
  pokeTime: 0.2,
  /** After shooting or passing, how long before you can touch it again. */
  releaseLock: 0.22,
  /** Pucks faster than this bounce off the skater instead of being caught. */
  maxCatchSpeed: 470,
  /** The player a pass is meant for gets a longer reach. */
  receiveBonus: 8,
  /** Opponents get a shorter reach on a fast puck, so passes get through. */
  interceptReach: 8,
  /** And shorter still on a shot, so few are blocked by accident. */
  blockReach: 5,
  /** Chance that a well-timed poke knocks the puck away. */
  pokeChance: 0.5,
  /** Just skating into the puck carrier steals it about this often a second. */
  stealRate: 1.6,
  /** After picking up the puck, how long before it can be poked away. */
  safeTime: 0.85,
  /**
   * For this long after winning the puck, pressing shoot does nothing, as it was
   * meant as a check. Only if the other team had the puck this recently.
   */
  settle: 0.3,
  fresh: 0.9,
};

export const PUCK = {
  radius: 2.5,
  /** Ice friction. */
  drag: 0.42,
  boardBounce: 0.74,
  postBounce: 0.8,
  netBounce: 0.12,
  gravity: 260,
};

export const SHOT = {
  quickSpeed: 410,
  slapSpeed: 640,
  /** Time holding the button to reach full power. */
  chargeTime: 0.6,
  /** Holding for less than this counts as a tap. */
  tapTime: 0.1,
  passSpeed: 310,
  /** Longer passes are hit harder, up to this. */
  passMax: 480,
  oneTimerSpeed: 600,
  /** How long a one-timer stays ready after pressing shoot. */
  oneTimerWindow: 0.7,
  /** How much of the skater's own movement carries into the puck. */
  carry: 0.25,
  /** Shots within this angle of the net are steered onto it (radians). */
  assistAngle: 2.1,
  /** Aim error in radians: quick shot, full slap shot. */
  quickSpread: 0.055,
  slapSpread: 0.08,
};

/** A pass that is aimed by holding the button. A tap goes to whoever is nearest that way. */
export const PASS = {
  /** Holding for less than this counts as a tap. */
  tap: 0.17,
  speed: 440,
  /** How fast the aim swings towards the direction held, in radians a second, and how gently it gets there. */
  turn: 3.4,
  ease: 9,
  /** The passer glides meanwhile, as steering is for the puck. */
  glide: 0.75,
  /** How far ahead the line on the ice goes, in seconds. */
  sight: 1.35,
  /** A teammate this near the line can take the pass, and nearer than that in time is too soon. */
  reach: 18,
  soonest: 0.12,
  /** How long it takes them to set off for it, how long they chase it for, and at what part of top speed. */
  react: 0.22,
  chase: 0.5,
  run: 0.62,
};

export const GOALIE = {
  /** Half the width of the body and pads. */
  halfWidth: 7.5,
  radius: 5,
  /** How far out from the goal line the goalie stands. */
  out: 9,
  /** How far sideways the goalie can go. */
  range: 17,
  /** Normal shuffle speed, and the lunge once a shot has been read. */
  speed: 52,
  lunge: 130,
  /** How old the goalie's view of the play is. This is what a deke beats. */
  reaction: 0.12,
  /** Extra hesitation on each shot, picked at random up to this long. */
  hesitation: 0.19,
  /** Added hesitation on a one-timer, on top of being caught out of position. */
  oneTimerDelay: 0.26,
  /** How far off the goalie's guess at the shot can be. */
  misread: 13,
  /** Never perfectly placed: drifts this far either side of the ideal spot. */
  sway: 5,
  /** Slower saves are held. Faster ones come back out as rebounds. */
  catchSpeed: 330,
  holdTime: 0.55,
  clearSpeed: 230,
  reboundBounce: 0.42,
};

/** Where the benches and the penalty boxes are: how far from the red line, and half their length. */
export const BENCHES = { across: 67, half: 59, box: 43, boxHalf: 29 } as const;

/** How much bigger everybody, the puck and the nets are on a phone. The rink stays as it is. */
export const ON_PHONES = 1.3;

/** How much bigger than usual they are now. */
export let bulk = 1;

/**
 * Makes the players, their sticks, the puck, the goalies and the nets so many
 * times their usual size, for play as well as for show, so what looks like a
 * save is one. Goalies get that much quicker too: they have further to go.
 */
export function enlarge(times: number): void {
  const by = times / bulk;
  bulk = times;
  const grow = <K extends string>(what: Record<K, number>, ...which: K[]) => {
    for (const k of which) what[k] *= by;
  };
  grow(NET, 'halfWidth', 'depth', 'postRadius');
  grow(SKATER, 'radius');
  grow(STICK, 'reach', 'pickup', 'pokeBonus', 'receiveBonus', 'interceptReach', 'blockReach');
  grow(PUCK, 'radius');
  grow(GOALIE, 'halfWidth', 'radius', 'out', 'range', 'speed', 'lunge', 'misread', 'sway');
  grow(DUEL, 'shuffle', 'leap', 'pads', 'stretch');
}

/** Whether two people can play on one keyboard. It all still works, but is off the menu for now. */
export const TWO_PLAYERS: boolean = false;

/** The controls are shown for this long before each match. */
export const LOADING = 8;
/** The same for anybody who has seen the controls before. They are still there to check. */
export const LOADING_AGAIN = 3.2;

/** Pause between a goal and the next drop of the puck. */
export const GOAL_PAUSE = 2.1;
/** And this much longer for somebody's third, while the hats come down. */
export const HAT_PAUSE = 2;

export const MATCH = {
  periods: 3,
  periodTime: 45,
  /** Players line up for this long before the puck drops. */
  lineup: 1.1,
  /** The opening face-off waits a little longer, to find your player. */
  opening: 1.9,
  /** After the drop, how long the two centres have to win it. */
  dropWindow: 0.6,
  /** Pressing before the drop locks you out for this long. */
  earlyLock: 0.3,
  breakTime: 2.6,
};

/** A computer team one or two goals behind takes its goalie off this late in the last period. */
export const PULL = { from: 12, until: 4, behind: 2 };

/** Seconds somebody stays angry about a hit, and how often they mind. */
export const GRUDGE = { lasts: 11, chance: 0.4 };

/** What each strength point above or below 3 is worth. */
export const STRENGTH = { speed: 0.015, shot: 0.04, hits: 0.07, goalie: 0.19 };

export const FIGHT = {
  /** Chance that a big hit starts one, and how many are allowed a period. */
  chance: 0.12,
  perPeriod: 1,
  /** Time from the hit to the gloves coming off, then each part of the fight. */
  delay: 0.75,
  intro: 1.5,
  length: 5,
  result: 2,
  /** How far one press moves the bar, which runs from -1 to 1. */
  push: 0.075,
  /** The loser sits out for this much game time. */
  sitOut: 10,
};

/** Distances are in rink units, and times in seconds of play. */
export const PENALTY = {
  time: 10,
  perPeriod: 1,
  /** Nothing is called with less than this left in a period. */
  until: 6,
  /** How much of what could be called is. */
  sees: 0.75,
  /** A hit is late this long after they last had the puck, if it is also this far away. */
  since: 0.75,
  away: 62,
  /** Boarding: how close to the boards, and how squarely from behind, in radians. */
  boards: 34,
  behind: 0.85,
  /** A poke that misses from behind, this close and within this many radians, catches their skates this often. */
  reach: 34,
  skates: 1.2,
  catches: 0.8,
  trip: 0.85,
  /** In alone is from no further out than this. */
  alone: 330,
  /** The shortest and longest that play goes on with an arm up, and how long the stoppage is. */
  least: 0.5,
  most: 7,
  stop: 3.4,
};

/** Two goals running by the same player sets them on fire, until the other team scores. These multiply how fast they skate and how hard they shoot. */
export const HOT = { goals: 2, speed: 1.1, shot: 1.12 };

/** This late in the last period the puck turns to gold, and the next goal counts for more. */
export const GOLDEN = { from: 15, worth: 2 };

/** What goes on at each place. Times are seconds of play. */
export const QUIRKS = {
  /** Hits this hard crack the pond. The puck hops off line over a crack, by up to this many radians. */
  crack: { power: 0.78, size: 17, most: 6, hop: 0.45, keep: 0.86 },
  /** A dog runs out, takes the puck, and keeps it until it is caught or gets bored. */
  dog: { first: 8, spread: 22, again: 34, chase: 255, carry: 172, dash: 0.7, keeps: 3.4, gives: 7, reach: 13 },
  /** A squall slows the puck and blows it sideways. */
  squall: { first: 7, spread: 16, again: 17, lasts: 8, drag: 0.75, push: 46 },
  /** Thrown from the stands: how high from, and how much a skater loses running into one. */
  octopus: { first: 8, spread: 26, again: 23, from: 150, radius: 7, trip: 0.55, bounce: 0.5 },
  /** Hits this hard, near enough to the boards, put somebody through the glass. */
  glass: { power: 0.78, time: 0.55, most: 4 },
};

/** Cleaning the ice between periods. */
export const FLOOD = {
  time: 11,
  /** Patches of snow to clear, and how wide the machine sweeps. */
  patches: 10,
  patch: 21,
  sweep: 17,
  /** Its speed with and without a direction held, and how fast it turns, in radians a second. */
  speed: 212,
  idle: 90,
  turn: 3.7,
  /** How much faster a team skates for the next period after a perfect job. */
  boost: 0.05,
  after: 1.7,
};

/** The referee. Distances are in rink units and speeds in units a second. */
export const REFEREE = {
  radius: 7,
  speed: 205,
  /** How quickly they get going, and turn, in radians a second. */
  push: 4.5,
  turn: 7,
  /** From the face-off dot, so that the puck is over it. */
  reach: 13.2,
  /** From the outside of the boards, and from each end, so they stay out of the corners. */
  room: 34,
  end: 150,
  /** How far behind the play they skate, and how much room they give it. */
  behind: 105,
  clear: 42,
  /** From the middle of the net, for a shootout or a goal. */
  beside: 52,
  /** A hit this hard gets a signal that it was fair. */
  big: 0.55,
  /** Seconds that signal lasts, and that others are held after they are over. */
  safe: 1.15,
  after: 0.35,
  jump: 125,
  gravity: 430,
};

export const DUEL = {
  /** Shots each, before it goes to one more each until somebody wins. */
  shots: 3,
  /** Seconds to take one. */
  time: 10,
  /** How far back the shooter can drift before it is over, in rink units. */
  slack: 10,
  /** Waiting for the whistle, the first time and after that, and looking at a save. */
  opening: 2.4,
  wait: 1.5,
  after: 1.35,
  /** A steered goalie's shuffle, dive and slow crawl back up, in rink units a second. */
  shuffle: 105,
  leap: 185,
  /** Seconds a dive lasts, and until the next one. */
  dive: 0.26,
  getUp: 0.4,
  /** How much further the pads of a steered goalie reach, and in a dive. */
  pads: 5,
  stretch: 9,
  /** How hard a computer shooter skates in. */
  pace: 0.8,
  /** Quickness of a person's goalie while nobody steers, and how much quicker the computer's is than in a match. */
  idle: 0.35,
  keen: 1.25,
  /** How often the computer's goalie guesses right and throws everything at it. */
  reads: { easy: 0.14, normal: 0.28, hard: 0.42, fame: 0.58 },
};

export type Level = 'easy' | 'normal' | 'hard' | 'fame';
/** What they are called, from the easiest up. */
export const LEVEL_NAMES: Readonly<Record<Level, string>> = { easy: 'ROOKIE', normal: 'PRO', hard: 'ALL-STAR', fame: 'HALL OF FAME' };

/** How good the computer's team is. */
/** 'mate' is how a person's computer teammates play, whatever the difficulty. */
export const LEVELS: Record<Level | 'mate', {
  speed: number; pokeRate: number; shootRate: number; passRate: number;
  oneTimer: number; aim: number; drop: number; goalie: number;
  /** Slap shots a second from out by the blue line, with room to take one. */
  longShot: number;
  /** Quickness of the goalie on a person's team. */
  yourGoalie: number;
  /** Punches a second in a fight. */
  punch: number;
  /** Seconds to notice that the puck has changed hands. */
  notice: number;
  /** Chance of fumbling a hard pass, and how far off passes go, in radians. */
  fumble: number;
  wild: number;
}> = {
  mate: { speed: 1, pokeRate: 0.8, shootRate: 2.2, passRate: 0.9, oneTimer: 0.4, aim: 0.4, drop: 0.36, longShot: 0.35, goalie: 1, yourGoalie: 1, punch: 4.4, notice: 0.06, fumble: 0, wild: 0 },
  easy: { speed: 0.7, pokeRate: 0.3, shootRate: 1.5, passRate: 0.4, oneTimer: 0.1, aim: 0.1, drop: 0.5, longShot: 0.9, goalie: 0.54, yourGoalie: 2.3, punch: 3, notice: 0.28, fumble: 0.13, wild: 0.2 },
  normal: { speed: 0.785, pokeRate: 0.45, shootRate: 1.9, passRate: 0.65, oneTimer: 0.2, aim: 0.3, drop: 0.38, longShot: 0.8, goalie: 0.89, yourGoalie: 2.2, punch: 4.2, notice: 0.13, fumble: 0.09, wild: 0.14 },
  hard: { speed: 0.875, pokeRate: 1, shootRate: 2.6, passRate: 1.2, oneTimer: 0.55, aim: 0.5, drop: 0.24, longShot: 0.8, goalie: 1.05, yourGoalie: 2, punch: 5.5, notice: 0.07, fumble: 0.05, wild: 0.08 },
  // As fast as a person, and better at everything.
  fame: { speed: 1, pokeRate: 1.9, shootRate: 3.6, passRate: 1.9, oneTimer: 0.85, aim: 0.8, drop: 0.16, longShot: 0.9, goalie: 1.24, yourGoalie: 1.9, punch: 7, notice: 0.02, fumble: 0.01, wild: 0.03 },
};
