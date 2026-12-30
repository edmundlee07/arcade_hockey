/**
 * All tunes are original, written as text: one entry per eighth note, "." to
 * rest and "-" to hold. Played on a small synthesised rink organ, or by a
 * country band.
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
  /** Guitar, banjo and fiddle instead of the organ. */
  band?: true;
  /** How late every other note is, as a share of one. */
  swing?: number;
}

const strip = (s: string): string => s.trim().replace(/\s+/g, ' ');

/** What a guitar strums and a bass walks between, for each chord of a country tune. */
const SHAPES: Record<string, readonly [strum: string, low: string, high: string]> = {
  G: ['B3+D4+G4', 'G2', 'D3'], C: ['C4+E4+G4', 'C3', 'G2'], D: ['A3+D4+F+4', 'D3', 'A2'], A: ['A3+C+4+G4', 'A2', 'E3'], E: ['B3+E4+G4', 'E3', 'B2'],
};
/** Boom-chick, boom-chick: bass, strum, bass, strum. One chord to each bar. */
const boomChick = (names: string): Pick<Tune, 'chords' | 'bass'> => {
  const bars = names.split(' ').map((name) => SHAPES[name]!);
  return {
    chords: bars.map(([strum]) => `. . ${strum} . . . ${strum} .`).join(' '),
    bass: bars.map(([, low, high]) => `${low} - . . ${high} - . .`).join(' '),
  };
};

/** A foot-stomping country singalong: a picked verse, then a fiddle chorus that everyone claps to. */
export const THEME: Tune = {
  pace: 396,
  band: true,
  swing: 0.16,
  lead: strip(`
    G4 . A4 B4 D5 . B4 .      D5 . E5 D5 B4 . G4 .
    E5 . E5 D5 C5 . E5 .      D5 . B4 . G4 . . .
    G4 . A4 B4 D5 . B4 .      E5 . G5 E5 D5 . B4 .
    C+5 . C+5 B4 A4 . C+5 .   D5 . . . D4 E4 F+4 .
    G4 . A4 B4 D5 . B4 .      D5 . E5 D5 B4 . G4 .
    E5 . G5 E5 C5 . E5 .      D5 . B4 . G4 . B4 .
    C5 . E5 . G5 . E5 C5      B4 . D5 . G5 . D5 .
    A4 . C5 B4 A4 . F+4 .     G4 . . . . . . .
    G5 - - E5 C5 - E5 -       G5 - G5 - A5 - - .
    B5 - - A5 G5 - D5 -       G5 - - - . . . .
    A5 - - F+5 D5 - F+5 -     A5 - C6 - A5 - F+5 -
    B5 - - G5 E5 - D5 -       G5 - - - . . . .
    E5 - G5 - C6 - - A5       G5 - E5 - G5 - - .
    D5 - G5 - B5 - - G5       E5 - - - G5 - A5 -
    A5 - - G5 E5 - C+5 -      D5 - F+5 - A5 - C6 -
    B5 - A5 - G5 - D5 -       G5 - - . D4 E4 F+4 .`),
  ...boomChick('G G C G G E A D G G C G C G D G C C G G D D G G C C G E A D G G'),
  beat: [...new Array(15).fill('k . s . k . s h'), 'k . . . c . c .', ...new Array(16).fill('k . sc . k . sc h')].join(' '),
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

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export type Drum = 'k' | 's' | 'h' | 'c';
export interface Note { at: number; length: number; hertz: number; volume: number; low: boolean; drum?: Drum; by?: 'pick' | 'strum' | 'fiddle' | 'bass' }

/** "F+5" is F sharp in octave 5. "E4+G4" is two notes. */
function hertz(token: string): number[] {
  return [...token.matchAll(/([A-G])(\+?)(\d)/g)].map(([, name, sharp, octave]) =>
    440 * 2 ** ((STEPS[name!]! + (sharp ? 1 : 0) + (Number(octave) - 4) * 12 - 9) / 12));
}

/** Turns a tune into notes with times in seconds. */
export function notesOf(tune: Tune): { notes: Note[]; seconds: number } {
  const beat = 60 / tune.pace;
  const when = (i: number) => (i + (i % 2) * (tune.swing ?? 0)) * beat;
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
      // Long notes are bowed, with the short ones that join them. The rest are picked. A strum catches each string in turn.
      const by = !tune.band ? undefined : low ? 'bass' : part === tune.chords ? 'strum' : held > 1 || steps[i - 1] === '-' ? 'fiddle' : 'pick';
      hertz(token).forEach((f, k) => notes.push({ at: when(i) + (by === 'strum' ? k * 0.011 : 0), length: held * beat * 0.92, hertz: f, volume, low, ...(by && { by }) }));
    });
  }
  // Drums go round and round for as long as the tune lasts.
  const beats = tune.beat?.split(' ') ?? [];
  for (let i = 0; beats.length && i < longest; i++) {
    for (const drum of beats[i % beats.length]!) {
      if (drum !== '.') notes.push({ at: when(i), length: 0.1, hertz: 0, volume: 0.2, low: false, drum: drum as Drum });
    }
  }
  notes.sort((a, b) => a.at - b.at);
  return { notes, seconds: longest * beat };
}
