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
};

/** Short bursts while everyone lines up. */
export const RIFFS: readonly Tune[] = [
  { pace: 400, lead: strip('C5 . C5 E5 . G5 . . A5 . G5 . E5 - . .'), bass: strip('C3 . . . C3 . . . F2 . . . C3 - . .') },
  { pace: 420, lead: strip('G4 A4 B4 C5 . . D5 . E5 . D5 . G5 - - .'), bass: strip('G2 . . . . . G2 . G2 . . . G2 - - .') },
  { pace: 380, lead: strip('E5 . E5 . D5 E5 . G5 . . E5 . C5 - . .'), bass: strip('A2 . . . D3 . . G2 . . . . C3 - . .') },
  { pace: 440, lead: strip('A4 . C5 . D5 . D+5 . E5 - . E5 . E5 - .'), bass: strip('A2 . . . . . . . A2 - . A2 . A2 - .') },
];

export const REST: Tune = {
  pace: 330,
  lead: strip('E5 - C5 . D5 - B4 . C5 - A4 . B4 - G4 . A4 . B4 . C5 . D5 . E5 . D5 . C5 - - -'),
  chords: strip('. . G4 . . . G4 . . . E4 . . . D4 . F4 . . . F4 . . . G4 . F4 . E4 - - -'),
  bass: strip('C3 . . . G2 . . . A2 . . . E2 . . . F2 . . . D3 . . . G2 . . . C3 - - -'),
};

export const WIN: Tune = {
  pace: 420,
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

export interface Note { at: number; length: number; hertz: number; volume: number; low: boolean }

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
  notes.sort((a, b) => a.at - b.at);
  return { notes, seconds: longest * beat };
}
