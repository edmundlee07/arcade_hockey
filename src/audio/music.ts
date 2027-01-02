/**
 * All tunes are original, written as text: one entry per eighth note, "." to
 * rest and "-" to hold. Played on a small synthesised rink organ.
 */
export interface Tune {
  /** Eighth notes a minute. */
  pace: number;
  lead: string;
  /** Notes joined by "+" sound together. */
  chords?: string;
  bass?: string;
  /** Drums: k for kick, s for snare, h for a hat, c for clapping hands. */
  beat?: string;
}

const strip = (s: string): string => s.trim().replace(/\s+/g, ' ');

export const THEME: Tune = {
  pace: 292,
  lead: strip(`
    G4 . C5 E5 G5 - E5 C5   A5 - G5 . E5 - . .
    F4 . A4 C5 F5 - E5 D5   D5 - B4 . G4 - . .
    G4 . C5 E5 G5 - E5 C5   A5 - B5 . C6 - . .
    A5 . F5 . G5 . E5 .     D5 E5 D5 B4 C5 - . .
    A4 . C5 E5 A5 - G5 E5   F5 - E5 . D5 - . .
    G4 . B4 D5 G5 - F5 D5   E5 - D5 . C5 - . .
    A5 A5 . F5 G5 G5 . E5   F5 F5 . D5 E5 - . .
    D5 . E5 . F5 . F+5 .    G5 - - - G4 A4 B4 .`),
  chords: strip(`
    . . E4+G4 . . . E4+G4 .   . . C4+E4 . . . C4+E4 .
    . . F4+A4 . . . F4+A4 .   . . F4+B4 . . . F4+B4 .
    . . E4+G4 . . . E4+G4 .   . . C4+F4 . . . E4+G4 .
    . . F4+A4 . . . E4+G4 .   . . F4+B4 . . . E4+G4 .
    . . C4+E4 . . . C4+E4 .   . . D4+F4 . . . D4+F4 .
    . . D4+F4 . . . D4+F4 .   . . E4+G4 . . . E4+G4 .
    . . C4+F4 . . . E4+G4 .   . . D4+F4 . . . C4+E4 .
    . . D4+F4 . . . D4+F4 .   . . D4+G4 . . . D4+F4 .`),
  bass: strip(`
    C3 . . . G2 . . .   A2 . . . E2 . . .
    F2 . . . C3 . . .   G2 . . . D3 . . .
    C3 . . . G2 . . .   F2 . . . C3 . . .
    F2 . . . C3 . . .   G2 . . . C3 . . .
    A2 . . . E2 . . .   D3 . . . A2 . . .
    G2 . . . D3 . . .   C3 . . . G2 . . .
    F2 . . . C3 . . .   D3 . . . A2 . . .
    D3 . . . D2 . . .   G2 . . . G2 A2 B2 .`),
  beat: 'kh . h . sh . h h kh . kh . sh . h .',
};

/** One of these follows the horn after a goal. */
export const GOALS: readonly Tune[] = [
  { pace: 540, lead: strip('C5 . E5 . G5 . C6 - . G5 . C6 - - . . D6 . C6 . A5 . F5 - . G5 . C6 - - - .'), chords: strip('E4+G4 . . . E4+G4 . . . E4+G4 . . . E4+G4 . . . F4+A4 . . . F4+A4 . . . F4+B4 . . . E4+G4 - - .'), bass: strip('C3 . C3 . C3 . C3 . C3 . C3 . C3 . C3 . F2 . F2 . F2 . F2 . G2 . G2 . C3 - - .'), beat: 'kc . h . sc . h . kc . kh . sc . h h' },
  { pace: 520, lead: strip('G5 G5 . G5 . E5 G5 . A5 . G5 . E5 - . . G5 G5 . G5 . A5 B5 . C6 - . B5 C6 - - .'), chords: strip('C4+E4 . . . C4+E4 . . . F4+A4 . . . C4+E4 . . . D4+G4 . . . D4+G4 . . . E4+G4 . . . E4+G4 - - .'), bass: strip('C3 . G2 . C3 . G2 . F2 . C3 . C3 . G2 . G2 . D3 . G2 . D3 . C3 . G2 . C3 - - .'), beat: 'k . sc . kh . sc h' },
  { pace: 560, lead: strip('A4 . A4 C5 . D5 . E5 . G5 . E5 . D5 C5 . A4 . A4 C5 . D5 . E5 . A5 - . G5 A5 - .'), chords: strip('. . C4+E4 . . . C4+E4 . . . D4+G4 . . . D4+G4 . . . C4+F4 . . . C4+F4 . . . E4+A4 . . . E4+A4 .'), bass: strip('A2 . . A2 . . A2 . G2 . . G2 . . G2 . F2 . . F2 . . G2 . A2 . . A2 A2 - - .'), beat: 'kh . h . sc . h k . . kh . sc . h .' },
];

/** Short bursts while everyone lines up. */
export const RIFFS: readonly Tune[] = [
  { pace: 400, beat: 'k . c . k . c .', lead: strip('C5 . C5 E5 . G5 . . A5 . G5 . E5 - . .'), bass: strip('C3 . . . C3 . . . F2 . . . C3 - . .') },
  { pace: 420, beat: 'k . k . c . . .', lead: strip('G4 A4 B4 C5 . . D5 . E5 . D5 . G5 - - .'), bass: strip('G2 . . . . . G2 . G2 . . . G2 - - .') },
  { pace: 380, beat: 'k . h c . . h .', lead: strip('E5 . E5 . D5 E5 . G5 . . E5 . C5 - . .'), bass: strip('A2 . . . D3 . . G2 . . . . C3 - . .') },
  { pace: 440, beat: 'k . . k c . . .', lead: strip('A4 . C5 . D5 . D+5 . E5 - . E5 . E5 - .'), bass: strip('A2 . . . . . . . A2 - . A2 . A2 - .') },
];

export const REST: Tune = {
  pace: 330,
  beat: 'k . h . s . h .',
  lead: strip('E5 - C5 . D5 - B4 . C5 - A4 . B4 - G4 . A4 . B4 . C5 . D5 . E5 . D5 . C5 - - -'),
  chords: strip('. . G4 . . . G4 . . . E4 . . . D4 . F4 . . . F4 . . . G4 . F4 . E4 - - -'),
  bass: strip('C3 . . . G2 . . . A2 . . . E2 . . . F2 . . . D3 . . . G2 . . . C3 - - -'),
};

export const WIN: Tune = {
  pace: 420,
  beat: 'k . h . sc . h .',
  lead: strip('G4 . C5 . E5 . G5 - . E5 . G5 - - C6 - - - - -'),
  chords: strip('. . E4 . G4 . C5+E5 - . C5 . B4+D5 - - E5+G5 - - - - -'),
  bass: strip('C3 . . . C3 . G2 - . . . G2 - - C3 - - - - -'),
};

export const LOSE: Tune = {
  pace: 330,
  lead: strip('E5 - . D+5 - . D5 - . C+5 - - - - -'),
  bass: strip('A2 - . G+2 - . G2 - . F+2 - - - - -'),
};

/** Each note held for `n` steps, for a part that moves in even steps. */
const even = (n: number, notes: string): string => strip(notes).split(' ').map((t) => [t, ...Array<string>(n - 2).fill(t === '.' ? '.' : '-'), '.'].join(' ')).join(' ');
/** The left hand of a waltz: the second and third beat of every bar. */
const waltz = (bars: string): string => strip(bars).split(' ').map((c) => `. . ${c} - ${c} -`).join(' ');

/**
 * What the organist plays quietly while the puck is in play, in the old way:
 * long notes, a walking bass and no drums. A hat or a click would sound like a clock.
 */
export const STROLLS: readonly Tune[] = [
  // A shuffle. Three steps to a beat, so that it swings.
  { pace: 372,
    lead: strip(`
      G4 . A4 C5 . E5 G5 - - E5 . C5    A5 - - G5 . E5 C5 - - . . .
      D5 . F5 A5 . F5 D5 - - F5 . E5    D5 - - B4 . D5 G4 - - . . .
      G4 . A4 C5 . E5 G5 - - A5 . G5    A5 . C6 A5 . F5 C5 - - F5 . A5
      G5 . F5 D5 . B4 G4 . A4 B4 . D5   C5 - - - - - . . . . . .`),
    chords: even(6, `
      G3+C4+E4 G3+C4+E4   A3+C4+E4 A3+C4+E4   A3+D4+F4 A3+D4+F4   G3+B3+D4 G3+B3+D4
      G3+C4+E4 G3+C4+E4   A3+C4+F4 A3+C4+F4   F3+B3+D4 F3+B3+D4   G3+C4+E4 .`),
    bass: even(3, 'C3 E3 G3 E3  A2 C3 E3 C3  D3 F3 A3 F3  G2 B2 D3 B2  C3 E3 G3 E3  F2 A2 C3 A2  G2 B2 D3 F3  C3 G2 C3 .') },
  // A waltz for going round and round to.
  { pace: 348,
    lead: strip(`
      C5 - - - A4 -    C5 - - - F5 -    E5 - - - D5 -    D5 - A+4 - - .
      A+4 - - - G4 -   A+4 - - - D5 -   C5 - A+4 - G4 -  A4 - - - . .
      C5 - - - A4 -    C5 - F5 - A5 -   G5 - - - F5 -    D5 - - - . .
      C5 - D5 - E5 -   G5 - E5 - C5 -   F5 - - - - -     - - . . . .`),
    chords: waltz('A3+C4 A3+C4 A+3+E4 A+3+E4 A+3+D4 A+3+D4 A+3+E4 A3+C4 A3+C4 A3+C4 A+3+D4 A+3+D4 A+3+E4 A+3+E4 A3+C4 A3+C4'),
    bass: even(6, 'F2 C3 C3 G2 G2 D3 C3 F2 F2 C3 A+2 F2 G2 C3 F2 F2') },
  // A march in a minor key, for a close one.
  { pace: 352,
    lead: strip(`
      A4 - C5 . D5 - E5 .   E5 - D5 . C5 - A4 .   D5 - F5 . E5 - D5 .    C5 - E5 . A4 - . .
      F5 - E5 . D5 - C5 .   B4 - D5 . G5 - F5 .   E5 - G+4 . B4 - D5 .   C5 - B4 . A4 - . .`),
    chords: even(4, `
      A3+C4+E4 A3+C4+E4   A3+C4+E4 A3+C4+E4   A3+D4+F4 A3+D4+F4   A3+C4+E4 A3+C4+E4
      A3+C4+F4 A3+C4+F4   G3+B3+D4 G3+B3+D4   G+3+B3+E4 G+3+B3+E4   A3+C4+E4 A3+C4+E4`),
    bass: even(4, 'A2 E3  A2 E3  D3 A2  A2 E3  F2 C3  G2 D3  E2 B2  A2 A2') },
  // Something bluesy from the back of the rink.
  { pace: 340,
    lead: strip(`
      G4 . B4 D5 . E5 D5 - - B4 . G4     A4 . A+4 B4 - - . . . . . .
      C5 . E5 G5 . A5 G5 - - E5 . C5     D5 . E5 D5 - - B4 - - . . .
      F+5 . E5 D5 . C5 A4 - - C5 . D5    E5 . D5 C5 . A4 G4 - - A4 . A+4
      B4 . D5 E5 . D5 B4 . G4 A4 . B4    G4 - - - - - . . . . . .`),
    chords: even(6, `
      G3+B3+D4 G3+B3+D4   F3+B3+D4 F3+B3+D4   G3+C4+E4 G3+C4+E4   G3+B3+D4 G3+B3+D4
      F+3+A3+C4 F+3+A3+C4   G3+C4+E4 G3+C4+E4   G3+B3+D4 F+3+A3+C4   G3+B3+D4 .`),
    bass: even(3, 'G2 B2 D3 E3  G2 B2 D3 B2  C3 E3 G3 E3  G2 B2 D3 B2  D3 F+3 A3 F+3  C3 E3 G3 E3  G2 B2 D3 D3  G2 D3 G2 .') },
];

/** And when your side has the puck in the other end: the same thing again and again, each time a step higher. */
export const BUILDS: readonly Tune[] = [
  { pace: 420,
    lead: ['C4+E4+G4', 'C+4+F4+G+4', 'D4+F+4+A4', 'D+4+G4+A+4', 'E4+G+4+B4', 'F4+A4+C5'].map((c) => `${c} - . ${c} - . ${c} .`).join(' ') + ' G4+B4+D5+G5 - - - - - - .',
    bass: even(8, 'C3 C+3 D3 D+3 E3 F3 G2') },
  { pace: 440,
    lead: strip(`
      A4 - C5 - E5 - C5 -   A+4 - C+5 - F5 - C+5 -   B4 - D5 - F+5 - D5 -
      C5 - D+5 - G5 - D+5 -   C+5 - E5 - G+5 - E5 -   E5 - G+5 - B5 - - .`),
    bass: even(8, 'A2 A+2 B2 C3 C+3 E3') },
];

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export type Drum = 'k' | 's' | 'h' | 'c';
export interface Note { at: number; length: number; hertz: number; volume: number; low: boolean; drum?: Drum }

/** "F+5" is F sharp in octave 5. "E4+G4" is two notes. */
function hertz(token: string): number[] {
  return [...token.matchAll(/([A-G])(\+?)(\d)/g)].map(([, name, sharp, octave]) =>
    440 * 2 ** ((STEPS[name!]! + (sharp ? 1 : 0) + (Number(octave) - 4) * 12 - 9) / 12));
}

/** Turns a tune into notes with times in seconds. */
export function notesOf(tune: Tune): { notes: Note[]; seconds: number } {
  const beat = 60 / tune.pace;
  const notes: Note[] = [];
  let longest = 0;
  for (const [part, volume, low] of [[tune.lead, 0.16, false], [tune.chords, 0.07, false], [tune.bass, 0.2, true]] as const) {
    if (!part) continue;
    const steps = part.split(' ');
    longest = Math.max(longest, steps.length);
    steps.forEach((token, i) => {
      if (token === '.' || token === '-') return;
      let held = 1;
      while (steps[i + held] === '-') held++;
      for (const f of hertz(token)) notes.push({ at: i * beat, length: held * beat * 0.92, hertz: f, volume, low });
    });
  }
  // Drums go round and round for as long as the tune lasts.
  const beats = tune.beat?.split(' ') ?? [];
  for (let i = 0; beats.length && i < longest; i++) {
    for (const drum of beats[i % beats.length]!) {
      if (drum !== '.') notes.push({ at: i * beat, length: 0.1, hertz: 0, volume: 0.2, low: false, drum: drum as Drum });
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, seconds: longest * beat };
}
