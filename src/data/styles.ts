import type { TeamId } from './teams';

/** How a team likes to play. These multiply what its level does, unless they say otherwise. */
export interface Style {
  /** How readily they throw a check, and from how far away. 1 is only at whoever has the puck. */
  check: number;
  /** 0 to 1: how hard a second player goes after the puck, right down to the other net. */
  press: number;
  /** 0 to 1: how far everybody sits back and waits. */
  trap: number;
  /** Shots from in close, and from further out. */
  shoot: number;
  long: number;
  pass: number;
  /** How far up the ice somebody waits for a long pass. */
  stretch: number;
  /** What a scout would say about them. */
  scout: string;
}

export const STYLES: Record<TeamId, Style> = {
  privateers: { check: 2, press: 0.2, trap: 0, shoot: 1, long: 1, pass: 0.8, stretch: 1, scout: 'HITS ANYTHING THAT MOVES' },
  hounds: { check: 0.5, press: 0, trap: 0, shoot: 1.1, long: 0.5, pass: 1.3, stretch: 2.2, scout: 'ALWAYS HAS A MAN UP ICE' },
  motors: { check: 1.1, press: 1, trap: 0, shoot: 1, long: 0.8, pass: 0.9, stretch: 1, scout: 'WILL CHASE YOU TO THE PARKING LOT' },
  owls: { check: 0.7, press: 0, trap: 1, shoot: 0.9, long: 0.7, pass: 1, stretch: 1.5, scout: 'WAITS FOR YOU TO MESS UP' },
  pigeons: { check: 0.8, press: 0.2, trap: 0, shoot: 1.6, long: 3.4, pass: 0.55, stretch: 1, scout: 'SHOOTS FROM THE CAR' },
  beavers: { check: 0.9, press: 0, trap: 0.2, shoot: 1.05, long: 0.3, pass: 1.9, stretch: 1, scout: 'ONE MORE PASS. THEN ONE MORE' },
};

/** What each of the three skaters is for: centre, left wing, right wing. A fourth is only on without a goalie. */
export const ROLES = [
  { name: 'PASSER', shoot: 0.65, pass: 1.5, check: 0.6, shot: 0.95, might: 0.95, hands: 0.5, size: 1 },
  { name: 'SHOOTER', shoot: 1.45, pass: 0.65, check: 0.6, shot: 1.08, might: 0.92, hands: 0.9, size: 0.98 },
  { name: 'TOUGH GUY', shoot: 0.9, pass: 0.9, check: 1.5, shot: 0.98, might: 1.13, hands: 1.5, size: 1.06 },
  { name: 'EXTRA', shoot: 1.2, pass: 1, check: 0.6, shot: 1, might: 1, hands: 1, size: 1 },
] as const;
