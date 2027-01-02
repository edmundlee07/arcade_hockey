import type { Place } from '../data/places';

/** What a player is asking for this step. The same for keys, touch and AI. */
export interface Input {
  /** Direction, each from -1 to 1. Up the screen is -1 on y. */
  x: number;
  y: number;
  /** Button 1: pass, or poke at the puck. */
  b1: boolean;
  /** Button 2: shoot, or a burst of speed. */
  b2: boolean;
  /** Button 3: switch to another player, when your side doesn't have the puck. */
  b3: boolean;
}

export const NO_INPUT: Readonly<Input> = { x: 0, y: 0, b1: false, b2: false, b3: false };

/** 0 defends the bottom net and attacks up. 1 is the other way round. */
export type Side = 0 | 1;

export interface Skater {
  side: Side;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Radians. 0 points right, -PI/2 points up the screen. */
  facing: number;
  /** Seconds of burst left, and until the next one is allowed. */
  burst: number;
  burstWait: number;
  /** Seconds button 2 has been held for a shot, or -1 when not shooting. */
  charge: number;
  /** Seconds the pass button has been held for, or -1, and which way the pass is aimed. */
  aim: number;
  aimAt: number;
  /** Seconds left on the poke, the release lock and the swing animation. */
  poke: number;
  lock: number;
  swing: number;
  /** Seconds left before the puck can be poked off this player. */
  safe: number;
  /** Seconds a one-timer stays ready, or 0. */
  ready: number;
  /** Seconds left lying on the ice, and then safe from another hit. */
  down: number;
  guard: number;
  /** Seconds left sitting out after losing a fight, or for a penalty. */
  out: number;
  /** Seconds since they last had the puck. */
  since: number;
  /** Seconds left of having only just taken the puck off somebody, when a press was meant for them. */
  won: number;
  /** Multiplies skating power. */
  speed: number;
  /** True for a person's skater: contact alone can steal the puck. */
  eager: boolean;
  /** Multiplies shot speed, and how hard this player hits. */
  shot: number;
  might: number;
  /** Used by computer players: which lane they like, and a held shot. */
  lane: number;
  hold: number;
  /** How often this player fumbles a hard pass, and how far off their own passes go, in radians. 0 for a person's team. */
  fumble: number;
  wild: number;
  /** For computer players: who they last saw with the puck (a side, or -1), and seconds until they notice that has changed. */
  saw: number;
  late: number;
  /** Seconds of gliding past somebody they have just tried to hit, and missed. */
  lost: number;
  /** Seconds they stay angry, and at whom. */
  mad: number;
  foe: number;
  prevB1: boolean;
  prevB2: boolean;
  prevB3: boolean;
}

export interface Goalie {
  side: Side;
  x: number;
  y: number;
  vx: number;
  /** Seconds left holding the puck, or 0. */
  holding: number;
  /** How this goalie misjudges the current shot: a delay and an offset. */
  hesitate: number;
  misread: number;
  /** Multiplies how fast this goalie moves. */
  quick: number;
  /** Current drift from the ideal spot, and where it is heading. */
  sway: number;
  swayTo: number;
  /** Seconds left on the save animation. */
  saving: number;
  /** Which way a person is pushing this goalie, or null if it looks after itself. Only in a shootout. */
  steer: number | null;
  /** Seconds left of a dive. Below zero is to the left. */
  dive: number;
  /** Off to the bench, so that a team that is losing gets another skater. */
  gone: boolean;
}

export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Height above the ice. Only affects how it looks. */
  z: number;
  vz: number;
  /** Index of the skater carrying it, or -1. */
  owner: number;
  /** Which goalie is holding it, or -1. */
  heldBy: number;
  /** The skater a pass is meant for, or -1. */
  passTo: number;
  /** An aimed pass may go the long way round: where its receiver meets it, and for how many more seconds that is still to come. */
  led: number;
  meetX: number;
  meetY: number;
  /** True from a shot until it is saved, caught or slows down. */
  shot: boolean;
  /** True once the latest shot has been stopped by a goalie, so it isn't counted twice. */
  stopped: boolean;
  /** How far from the net the latest shot was taken, or 0 once somebody has played it. */
  far: number;
}

/** What somebody can be sent off for. */
export type FoulKind = 'interference' | 'boarding' | 'tripping';

export type EventType =
  | 'pickup'
  | 'pass'
  | 'shot'
  | 'burst'
  | 'board'
  | 'post'
  | 'save'
  | 'hold'
  | 'goal'
  | 'faceoff'
  | 'bump'
  | 'hit'
  | 'punch'
  | 'gloves'
  | 'return'
  | 'steal'
  | 'drop'
  | 'fumble'
  | 'slam'
  | 'pulled'
  | 'horn'
  | 'hot'
  | 'golden'
  | 'crack'
  | 'dog'
  | 'squall'
  | 'splat'
  | 'glass'
  | 'swept'
  | 'honk'
  /** Caught by a stick, then what came of it: let off, an arm in the air, or off to the box. */
  | 'trip'
  | 'warning'
  | 'delayed'
  | 'penalty';

/** Something worth a sound or an effect. The simulation never reads these. */
export interface GameEvent {
  type: EventType;
  x: number;
  y: number;
  /** 0 to 1: how hard. */
  power: number;
  /** For goals, the side that scored. */
  side?: Side;
  /** For hits: who threw it and who took it. */
  by?: number;
  on?: number;
  /** A hit that somebody had been waiting to give back. */
  payback?: boolean;
  /** What was wrong with it, if anything, and whether it stopped somebody who was in alone. */
  foul?: FoulKind;
  alone?: boolean;
}

/** The dog from the backyard. Coordinates outside the boards are where it waits. */
export interface Dog {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  way: 'home' | 'chase' | 'carry' | 'leave';
  /** Seconds until it next runs out, and spent on what it is doing now. */
  wait: number;
  time: number;
  /** Where it is running to with the puck. */
  tx: number;
  ty: number;
}

/** Watches, and never gets in the way: see referee.ts. */
export interface Referee {
  /** Whether there is one. Not in practice. */
  on: boolean;
  x: number;
  y: number;
  /** Height above the ice, for hopping over a puck. */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number;
  /** What they are signalling, from `Call`, and for how many seconds so far. */
  call: number;
  time: number;
  /** Which side of the rink they are keeping to: -1 is the left. */
  wall: -1 | 1;
}

/** An octopus somebody has thrown. They are used again, so there are always as many. */
export interface Octopus {
  on: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  turn: number;
  /** Seconds until it can trip somebody again. */
  rest: number;
}

export interface Crack { x: number; y: number; size: number; turn: number }

export interface World {
  time: number;
  /**
   * lineup: waiting for the drop. drop: both centres going for it.
   * fight: gloves off, clock stopped. break: between periods. over: final score.
   * dead: a shootout attempt that didn't go in. whistle: a penalty is being called.
   */
  phase: 'lineup' | 'drop' | 'play' | 'goal' | 'fight' | 'break' | 'dead' | 'whistle' | 'over';
  /** Seconds left in the current phase, where it has a limit. */
  phaseTime: number;
  score: [number, number];
  /** Shots on goal: only those that went in, or that the goalie had to stop. */
  shots: [number, number];
  /** Who has had the puck since the other side last did, latest first. */
  chain: number[];
  /** The last skater on each side to have it, or -1. */
  last: [number, number];
  /** Who the latest goal goes to, or -1, and up to two teammates who set it up. */
  goal: {
    by: number; assists: number[];
    /** One the goalie should have had, or one into an empty net. */
    soft: boolean; empty: boolean;
    /** What it counted for, and whether it set the scorer on fire. */
    worth: number; lit: boolean;
  };
  /** Goals scored, whatever they counted for. */
  goals: [number, number];
  /** Whether players can catch fire. Not in practice or a shootout. */
  arcade: boolean;
  /** How closely the referee is watching each side: 0 is not at all, 1 would be a warning, and 2 a penalty. */
  strict: [number, number];
  /** Who is on fire, or -1, who scored last, and how many times running. */
  hot: number;
  streak: { by: number; count: number };
  /** Set while the next goal counts double. */
  golden: boolean;
  /** Which place's surprises to expect, if any. */
  quirk: Place | null;
  cracks: Crack[];
  /** The crack the puck is going over, or -1, so it only hops once. */
  over: number;
  dog: Dog;
  ref: Referee;
  /** Seconds until the next squall and left of this one, how thick it is from 0 to 1, and which way it blows. */
  squall: { wait: number; left: number; thick: number; way: number };
  octopi: Octopus[];
  thrown: number;
  /** Where the glass has been broken, and who is on their way into it. */
  panes: { x: number; y: number }[];
  flying: { who: number; time: number } | null;
  /** Goals by each skater. */
  tally: number[];
  /** Goals each of them has set up. */
  helps: number[];
  skaters: Skater[];
  goalies: [Goalie, Goalie];
  puck: Puck;
  /** Recent puck positions, oldest first. Goalies react to the oldest. */
  trail: { x: number; y: number }[];
  /** State of the random number generator, so a match can be replayed. */
  seed: number;
  /** How lively the boards are, and how unevenly the puck comes off them. */
  boards: { bounce: number; rough: number };
  events: GameEvent[];
}
