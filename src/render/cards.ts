import { PLACE_IDS, PLACES } from '../data/places';
import { fitting, LEAN } from './lettering';
import { textWidth } from './text';

function breakUp(text: string, room: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && textWidth(longer) <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Breaks a sentence into lines no wider than `room`, about as long as each other so that no word is left on its own. */
export function wrap(text: string, room: number): string[] {
  let lines = breakUp(text, room);
  for (let less = room - 6; less > 30; less -= 6) {
    const even = breakUp(text, less);
    if (even.length > lines.length || even.some((line) => textWidth(line) > less)) break;
    lines = even;
  }
  return lines;
}

/** Between cards: as much as there is room for. */
const GAPS = [12, 8];
/** How tall the strip with the name is. */
export const NAME = 24;
/** What the strip's stripes take up at the front, and what is left clear at its end. */
const [FRONT, END] = [17, 7];

/**
 * How the cards for the rinks are laid out. There is one plan for all of them,
 * so each has its picture, name and words in the same place and at the same
 * size. The longest name decides how big the names are.
 */
export interface Cards {
  w: number; h: number; across: number;
  /** How many dots of the screen each dot of the picture takes up. */
  scale: number;
  /** All of these are counted from the corner of the card. */
  picture: { x: number; y: number; w: number; h: number };
  name: { x: number; y: number; w: number; tall: number; at: number };
  words: { x: number; y: number; room: number; step: number; lines: readonly string[][] };
  spots: readonly { x: number; y: number }[];
}

/** The plan with so many next to each other, and the words beside the picture or under it. Null if it would be too tight. */
function plan(left: number, right: number, top: number, low: number, across: number, beside: boolean, tall: boolean, gap: number): Cards | null {
  const down = PLACE_IDS.length / across;
  const step = tall ? 13 : 10;
  const width = right - left;
  const each = Math.floor((width - 16 - (across - 1) * gap) / across);
  const most = Math.floor((low - top - (down - 1) * gap) / down);
  const scale = !beside && each >= 260 && most >= 210 ? 1.5 : 1;
  const w = beside ? Math.min(356, each - 4) : Math.min(168 * scale + 8, each);

  const pw = beside ? Math.min(168, Math.round(w * (across > 1 ? 0.38 : 0.47))) : w - 8;
  const x = beside ? pw + 9 : 5;
  const strip = w - x - 5 - Math.ceil(NAME * LEAN);
  const room = w - x - 6 - 9;
  const lines = PLACE_IDS.map((id) => wrap(PLACES[id].about, room));
  const text = Math.max(...lines.map((l) => l.length)) * step;

  const under = NAME / 2 + 9 + text + 8;
  const ph = beside ? Math.min(86, most - 8) : Math.min(86 * scale, most - 4 - under);
  const h = beside ? Math.max(ph + 8, 6 + NAME + 7 + text + 4) : 4 + ph + under;
  const y = beside ? 6 : 4 + ph - NAME / 2;
  const size = Math.min(...PLACE_IDS.map((id) => fitting(PLACES[id].name, 14, strip - FRONT - END)));
  if (h > most || ph < 48 || size < 9) return null;

  const block = down * (h + gap) - gap;
  const from = Math.round(top + (low - top - block) * (down === 4 ? 0.4 : 0.5));
  const first = Math.round(left + (width - across * (w + gap) + gap) / 2);
  return {
    w, h, across, scale,
    picture: { x: 4, y: 4, w: pw, h: beside ? h - 8 : ph },
    name: { x, y, w: strip, tall: size, at: x + FRONT },
    words: { x: x + 6, y: y + NAME + (beside ? 7 : 9), room, step, lines },
    spots: PLACE_IDS.map((_, i) => ({ x: first + (i % across) * (w + gap), y: from + Math.floor(i / across) * (h + gap) })),
  };
}

/** The first of these that there is room for. */
export function planCards(left: number, right: number, top: number, low: number, upright: boolean, tall: boolean): Cards {
  const ways: readonly [across: number, beside: boolean][] = upright ? [[1, true], [2, false], [2, true]] : [[4, false], [2, true], [2, false]];
  for (const [across, beside] of ways) for (const gap of GAPS) {
    const found = (across < 4 || right - left >= 690) && plan(left, right, top, low, across, beside, tall, gap);
    if (found) return found;
  }
  // Too small to play in, so it only has to draw something.
  return plan(0, 760, top, top + 240, 4, false, tall, 12)!;
}
