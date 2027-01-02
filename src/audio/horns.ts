import type { TeamId } from '../data/teams';

/** A goal horn: pipes on compressed air, and how long each blast lasts. */
export interface Horn {
  /** The note of each pipe in hertz, and how loud it is. */
  pipes: readonly (readonly [hertz: number, loud: number])[];
  /** Where the sound starts to dull, in hertz. Low is a foghorn, high is a train. */
  bright: number;
  /** When each blast starts and how long it lasts, in seconds. */
  blasts: readonly (readonly [start: number, long: number])[];
  /** Hiss of escaping air. */
  air: number;
  /** How far the pitch climbs as the pressure builds, and how many seconds that takes. */
  climb: readonly [share: number, seconds: number];
  /** How far the pitch drops as the air runs out. */
  sag?: number;
  /**
   * For one as big as the building. How hard it is blown, which makes it growl,
   * how much harder in the first moment, and when it comes back off the far
   * stands, in seconds, and how loud.
   */
  arena?: { drive: number; punch: number; echoes: readonly (readonly [late: number, loud: number])[] };
}

/**
 * One for each team, all our own. Real ones were only measured to learn how
 * far apart horns can be: from one deep pipe at 90 Hz to five bright ones, and
 * from one long blast to a row of short ones. All end within three seconds.
 */
export const HORNS: Record<TeamId, Horn> = {
  /** A ship in the harbour: one enormous low blast that grunts as it dies. */
  privateers: { pipes: [[73.4, 1], [110, 0.75], [146.8, 0.5]], bright: 520, blasts: [[0, 2.6]], air: 0.35, climb: [0.09, 0.16], sag: 0.22 },
  /** Two barks and a howl. */
  hounds: { pipes: [[185, 1], [233.1, 0.8], [277.2, 0.7]], bright: 1000, blasts: [[0, 0.24], [0.4, 0.24], [0.82, 1.8]], air: 0.4, climb: [0.13, 0.22], sag: 0.07 },
  /** A big truck leaning on its horn: beep, beep, beeeep. */
  motors: { pipes: [[174.6, 0.7], [349.2, 1], [440, 0.95]], bright: 1700, blasts: [[0, 0.32], [0.46, 0.32], [0.92, 1.6]], air: 0.15, climb: [0.02, 0.03] },
  /** Round and hollow: hoo, hoo-hoo, hoooo. */
  owls: { pipes: [[123.5, 0.8], [246.9, 1], [370, 0.35]], bright: 380, blasts: [[0, 0.42], [0.62, 0.2], [0.9, 0.3], [1.38, 1.3]], air: 0.7, climb: [0.06, 0.07], sag: 0.05 },
  /** An express train coming through the station, five pipes at once. */
  pigeons: { pipes: [[277.2, 0.8], [329.6, 0.9], [415.3, 1], [493.9, 0.85], [622.3, 0.5]], bright: 1500, blasts: [[0, 1.05], [1.22, 1.4]], air: 0.25, climb: [0.03, 0.06] },
  /** The steam whistle at the lumber mill, over a low rumbling pipe. */
  beavers: { pipes: [[98, 0.8], [220, 0.9], [293.7, 1], [392, 0.6]], bright: 800, blasts: [[0, 0.7], [0.9, 1.7]], air: 1.5, climb: [0.1, 0.12], sag: 0.1 },
};

/**
 * Belongs to the rink and not to a team: the end of a period. Real ones were
 * measured for it: a very deep pipe as loud as the ones above it, a full chord,
 * and a lot of bite. One blast, all our own, and the building rings after it.
 */
export const BUZZER: Horn = {
  pipes: [[103.8, 1], [155.6, 0.7], [207.7, 0.95], [261.6, 0.6], [311.1, 0.4]], bright: 620, blasts: [[0, 2.4]], air: 0.3, climb: [0.07, 0.07], sag: 0.05,
  arena: { drive: 1.5, punch: 1.6, echoes: [[0.13, 0.3], [0.24, 0.22], [0.39, 0.16], [0.61, 0.1]] },
};

/** The kind that is sold in a can, for where there is no building to put a big one in. */
export const CAN: Horn = { pipes: [[248.5, 0.8], [394.6, 1], [497, 0.9]], bright: 1900, blasts: [[0, 1]], air: 0.35, climb: [0.03, 0.03] };

/** When the last blast is over. */
export const lengthOf = (blasts: Horn['blasts']): number => Math.max(...blasts.map(([start, long]) => start + long));
