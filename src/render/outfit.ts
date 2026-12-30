import { numberOf } from '../data/teams';
import type { Kit } from '../data/teams';
import { logo } from './logo';
import { rgb } from './palette';
import { drawText, makeCanvas, textWidth } from './text';

/**
 * Sweaters and faces, painted flat and then wrapped round the players by the
 * graphics card. Every player has their own back and their own face. Each
 * picture is painted twice: once in full, and once in big simple dots for the
 * high playing view, where a whole player is only thirty dots tall.
 */
export const ATLAS = 512;
export const CELL = 64;
/** Rink units covered by a sweater picture, across and up. */
export const CLOTH = 20;
/** Rink units covered by a face. */
export const FACE = 8;
export const Mood = { Calm: 0, Shout: 1, Grit: 2, Hurt: 3 } as const;

/** Rows of the big picture used by each team: sweaters, simple sweaters, faces. */
const ROWS = 3;
export const rowOf = (side: 0 | 1): number => side * ROWS;

/** What makes each player's face their own. */
interface Look {
  skin: string;
  hair: string;
  eyes: string;
  beard: '' | 'stubble' | 'full' | 'goatee' | 'moustache';
  /** Little extras. */
  mark?: 'scar' | 'freckles' | 'plaster' | 'black';
}

const SKIN = { pale: '#f0bc98', fair: '#e8a880', tan: '#cc8c5c', brown: '#a06840', dark: '#744830' };
const HAIR = { black: '#201818', brown: '#5c3420', sand: '#b07c38', red: '#a84818', grey: '#8c8c90' };
const EYES = { blue: '#3070c8', green: '#308050', brown: '#603818' };

/** Centre, left wing, right wing and goalie, in the same order as `players`. */
const LOOKS: Record<string, readonly [Look, Look, Look, Look]> = {
  PRIVATEERS: [
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.green, beard: 'full' },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: 'goatee' },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.blue, beard: 'stubble', mark: 'scar' },
    { skin: SKIN.fair, hair: HAIR.sand, eyes: EYES.blue, beard: '' },
  ],
  HOUNDS: [
    { skin: SKIN.fair, hair: HAIR.sand, eyes: EYES.blue, beard: 'moustache' },
    { skin: SKIN.pale, hair: HAIR.brown, eyes: EYES.brown, beard: '', mark: 'plaster' },
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'stubble' },
    { skin: SKIN.pale, hair: HAIR.black, eyes: EYES.green, beard: '' },
  ],
  MOTORS: [
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'full' },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.green, beard: 'moustache' },
    { skin: SKIN.pale, hair: HAIR.sand, eyes: EYES.blue, beard: '', mark: 'black' },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: '' },
  ],
  OWLS: [
    { skin: SKIN.fair, hair: HAIR.black, eyes: EYES.brown, beard: 'goatee' },
    { skin: SKIN.tan, hair: HAIR.brown, eyes: EYES.green, beard: 'stubble' },
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.blue, beard: '', mark: 'freckles' },
    { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: '' },
  ],
  PIGEONS: [
    { skin: SKIN.tan, hair: HAIR.black, eyes: EYES.brown, beard: 'stubble' },
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.blue, beard: 'moustache', mark: 'freckles' },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: '', mark: 'plaster' },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.green, beard: '' },
  ],
  BEAVERS: [
    { skin: SKIN.pale, hair: HAIR.sand, eyes: EYES.green, beard: 'full', mark: 'black' },
    { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: 'stubble' },
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'full' },
    { skin: SKIN.tan, hair: HAIR.brown, eyes: EYES.brown, beard: '' },
  ],
};

/** Two coaches and two officials: the same picture holds their clothes. */
export const STAFF: readonly { suit: string; trousers: string; look: Look }[] = [
  { suit: '#30343c', trousers: '#282c34', look: { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: 'moustache' } },
  { suit: '#54483c', trousers: '#443a30', look: { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: '' } },
  { suit: '#28305c', trousers: '#484c58', look: { skin: SKIN.pale, hair: HAIR.brown, eyes: EYES.green, beard: '' } },
  { suit: '#28305c', trousers: '#484c58', look: { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: 'full' } },
];
/** Which row of the big picture has their faces. Their clothes are on the next one. */
export const STAFF_ROW = 6;

export const lookOf = (kit: Kit, who: number): Look => LOOKS[kit.name]![who]!;

const hexOf = (c: readonly number[]): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** Moves a colour part of the way to another. */
export const blend = (a: string, b: string, t: number): string => {
  const to = rgb(b);
  return hexOf(rgb(a).map((v, i) => v + (to[i]! - v) * t));
};
const bright = (hex: string): number => { const [r, g, b] = rgb(hex) as [number, number, number]; return r * 0.3 + g * 0.6 + b * 0.1; };

type G = CanvasRenderingContext2D;
type Box = (x: number, y: number, w: number, h: number, color: string) => void;
const boxOn = (g: G): Box => (x, y, w, h, color) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};

/** The colours and cut of a sweater, the same for back and front. */
function cloth(g: G, kit: Kit, simple: boolean, plain = false): void {
  const box = boxOn(g);
  const S = CELL;
  const { jersey, trim, third } = kit;
  box(0, 0, S, S, jersey);
  if (plain) {
    // Nothing to get in the way of the number.
  } else if (kit.cut === 'yoke') {
    // Shoulders in the second colour, dipping to a point.
    for (let x = 0; x < S; x++) {
      const dip = 15 + Math.round(Math.max(0, 9 - Math.abs(x - 32) * 0.5));
      box(x, 0, 1, dip, trim);
      if (!simple) box(x, dip, 1, 2, third);
    }
  } else if (kit.cut === 'shoulders') {
    for (const side of [0, 1]) for (let y = 0; y < 24; y++) {
      const wide = Math.round(21 - y * 0.55);
      box(side ? S - wide : 0, y, wide, 1, trim);
      if (!simple) box(side ? S - wide - 2 : wide, y, 2, 1, third);
    }
  } else if (kit.cut === 'racing') {
    // Two stripes down one side, like a fast car.
    box(9, 0, 5, S, trim);
    box(16, 0, 2, S, trim);
  } else if (kit.cut === 'sash') {
    for (let y = 0; y < S; y++) {
      const x = Math.round(58 - y * 0.95);
      box(x - 8, y, 16, 1, trim);
      if (!simple) {
        box(x - 10, y, 2, 1, third);
        box(x + 8, y, 2, 1, third);
      }
    }
  } else if (kit.cut === 'hoops') {
    box(0, 11, S, 3, trim);
  }
  // Stripes round the bottom.
  if (simple) {
    box(0, 44, S, 8, trim);
    return;
  }
  box(0, 43, S, 2, third);
  box(0, 45, S, 6, trim);
  box(0, 51, S, 2, third);
  box(0, 56, S, 2, trim);
}

/** Creases in the cloth, and seams at the shoulders. */
function creases(g: G, back: boolean): void {
  const box = boxOn(g);
  const [dark, light] = ['rgba(0, 0, 0, 0.22)', 'rgba(255, 255, 255, 0.16)'];
  for (const side of [0, 1]) {
    const at = (x: number) => (side ? CELL - 1 - x : x);
    for (let i = 0; i < 16; i++) {
      // From the armpits towards the middle, and up from the waist.
      box(at(9 + i), 20 + (i >> 1), 1, 1, dark);
      box(at(9 + i), 21 + (i >> 1), 1, 1, light);
      if (i < 11) box(at(12 + (i >> 2)), 38 + i, 1, 1, dark);
      if (i < 9) box(at(20 - (i >> 2)), 41 + i, 1, 1, light);
      if (i < 12) box(at(13), 6 + i, 1, 1, dark);
    }
  }
  if (back) box(31, 40, 1, 12, dark);
}

/** Letters or numbers with an edge, `k` dots to each dot of the lettering. */
function stitched(g: G, text: string, x: number, y: number, size: number, color: string, edge: string): void {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
    if (edge) drawText(g, text, x + dx, y + dy, edge, { size, align: 0.5 });
  }
  drawText(g, text, x, y, color, { size, align: 0.5 });
}

function front(g: G, kit: Kit, who: number): void {
  cloth(g, kit, false);
  creases(g, false);
  const box = boxOn(g);
  // A laced collar.
  for (let y = 0; y < 9; y++) box(32 - Math.round((9 - y) * 0.8), y, Math.round((9 - y) * 1.6), 1, y > 6 ? kit.third : blend(kit.jersey, '#000000', 0.45));
  for (const y of [2, 5]) {
    box(29, y, 2, 1, '#ffffff');
    box(33, y, 2, 1, '#ffffff');
    box(31, y + 1, 2, 1, '#ffffff');
  }
  const badge = logo(kit, 28, bright(kit.jersey) > 150 ? '#101018' : '#ffffff');
  // Clear cloth behind the crest, so stripes don't run into it.
  g.fillStyle = kit.jersey;
  g.beginPath();
  g.arc(32, 24, 17, 0, 7);
  g.fill();
  g.drawImage(badge, 32 - badge.width / 2, 9);
  // The captain's letter. The captain plays centre.
  if (who === 0) stitched(g, 'C', 50, 9, 1, bright(kit.jersey) > 150 ? '#101018' : '#ffffff', '');
}

function back(g: G, kit: Kit, who: number): void {
  cloth(g, kit, false);
  creases(g, true);
  const name = kit.players[who]!;
  const [ink, edge] = lettering(kit);
  // A name bar sewn on across the shoulders.
  const wide = textWidth(name) + 6;
  boxOn(g)(32 - wide / 2, 10, wide, 11, kit.jersey);
  drawText(g, name, 32, 12, ink, { align: 0.5 });
  boxOn(g)(14, 20, 36, 24, kit.jersey);
  stitched(g, numberOf(kit, who), 32.5, 22, 3, ink, edge);
}

/** Number and edge colours that show up on this sweater. */
function lettering(kit: Kit): [ink: string, edge: string] {
  const clear = (c: string) => Math.abs(bright(c) - bright(kit.jersey)) > 70;
  const ink = clear(kit.trim) ? kit.trim : clear(kit.third) ? kit.third : bright(kit.jersey) > 128 ? '#101018' : '#ffffff';
  const edge = ink === kit.third ? kit.trim : kit.third;
  return [ink, edge === kit.jersey ? '#101018' : edge];
}

/** For the high camera: big plain shapes, four dots of the picture to each. */
function simpleFront(g: G, kit: Kit): void {
  cloth(g, kit, true);
  const badge = logo(kit, 10, '');
  g.drawImage(badge, 8, 6, 48, 48);
}
function simpleBack(g: G, kit: Kit, who: number): void {
  cloth(g, kit, true, true);
  drawText(g, numberOf(kit, who), 34, 14, bright(kit.jersey) > 128 ? '#101018' : '#ffffff', { size: 4, align: 0.5 });
}

/** A quarter of a cell each: calm, shouting, gritted teeth, and hurt. */
const SMALL = CELL / 2;

function face(g: G, look: Look, mood: number): void {
  const box = boxOn(g);
  const { skin, hair, eyes } = look;
  const dark = blend(skin, '#602818', 0.35);
  const deep = blend(skin, '#401010', 0.6);
  const light = blend(skin, '#fff0d8', 0.4);
  const brow = blend(hair, '#101010', 0.35);
  const S = SMALL;
  box(0, 0, S, S, skin);
  // Rounded cheeks, darker towards the ears and under the jaw.
  for (let y = 0; y < S; y++) {
    const wide = y < 20 ? 3 : 3 + Math.round((y - 20) * 0.55);
    box(0, y, wide, 1, dark);
    box(S - wide - 1, y, wide + 1, 1, dark);
  }
  box(7, 20, 4, 2, blend(skin, '#e05040', 0.28));
  box(21, 20, 4, 2, blend(skin, '#e05040', 0.28));

  // Beards go on before the mouth.
  const chin = (x: number, y: number) => ((x - 16) / 12.5) ** 2 + ((y - 19) / 12) ** 2 < 1;
  if (look.beard) {
    const fuzz = look.beard === 'stubble' ? blend(skin, hair, 0.42) : hair;
    for (let y = 18; y < S; y++) for (let x = 1; x < S; x++) {
      const [ax, ay] = [Math.abs(x - 15.5), y];
      const lip = ay > 21 && ay < 24 && ax < 7;
      const jaw = ay > 27 || (ax > 8 && ay > 19) || (ax > 6 && ay > 24);
      const covers = look.beard === 'moustache' ? lip || (ax > 5 && ax < 8 && ay < 27 && ay > 21)
        : look.beard === 'goatee' ? lip || (ax > 5 && ax < 8 && ay > 21) || (ay > 27 && ax < 8) : lip || jaw;
      if (!covers || (look.beard === 'stubble' && (x + y) % 2)) continue;
      box(x, y, 1, 1, look.beard === 'stubble' || (x * 3 + y * 5) % 7 ? fuzz : blend(hair, '#ffffff', 0.2));
    }
  }
  // Sideburns.
  box(0, 4, 4, 14, hair);
  box(S - 4, 4, 4, 14, hair);

  // Nose: lit down one side, dark down the other.
  box(15, 14, 2, 6, light);
  box(17, 14, 1, 6, dark);
  box(13, 19, 6, 2, skin);
  box(14, 19, 2, 1, light);
  box(13, 21, 2, 1, deep);
  box(17, 21, 2, 1, deep);

  for (const side of [-1, 1]) {
    const x = side < 0 ? 7 : 20;
    if (mood === Mood.Hurt) {
      // Screwed shut, and one of them swelling.
      box(x, 15, 5, 1, deep);
      box(x + (side < 0 ? 4 : 0), 14, 1, 3, deep);
      box(x, 16, 5, 2, side < 0 ? '#8c4878' : dark);
    } else {
      const open = mood === Mood.Shout ? 4 : 3;
      box(x - 1, 14, 7, 1, '#281418');
      box(x, 15, 5, open - 1, '#f8f8f4');
      box(x + 1 + (side < 0 ? 1 : 0), 15, 2, open - 1, eyes);
      box(x + 1 + (side < 0 ? 1 : 0), 15, 1, open - 1, '#101014');
      box(x, 14 + open, 5, 1, dark);
    }
    // Brows slope down to the nose when they are angry, and up when shouting.
    for (let i = 0; i < 7; i++) {
      const inner = side < 0 ? i : 6 - i;
      const tilt = mood === Mood.Grit ? inner * 0.45 : mood === Mood.Shout ? -1 - inner * 0.15 : mood === Mood.Hurt ? 1 : inner > 4 ? 0.6 : 0;
      box(x - 1 + i, 11 + Math.round(tilt), 1, 2, brow);
    }
  }

  const lip = blend(skin, '#a02830', 0.5);
  if (mood === Mood.Shout) {
    box(11, 23, 10, 5, '#481018');
    box(12, 23, 8, 2, '#ffffff');
    // Every hockey team has a gap or two.
    if (hair !== HAIR.sand) box(14, 23, 1, 2, '#481018');
    box(13, 27, 6, 1, '#d05058');
    box(11, 28, 10, 1, lip);
  } else if (mood === Mood.Grit || mood === Mood.Hurt) {
    box(11, 23, 10, 4, '#481018');
    box(12, 24, 8, 2, '#f0ece0');
    for (const x of [14, 16, 18]) box(x, 24, 1, 2, '#a8a090');
    if (mood === Mood.Hurt) box(19, 26, 2, 4, '#c02028');
  } else {
    box(11, 24, 10, 1, '#682028');
    box(12, 25, 8, 1, lip);
    box(20, 23, 1, 1, '#682028');
  }
  if (!look.beard) box(13, 28, 6, 1, dark);

  if (look.mark === 'scar') {
    box(22, 17, 1, 2, light);
    box(23, 19, 1, 3, light);
  } else if (look.mark === 'freckles') {
    for (const [x, y] of [[7, 18], [9, 19], [11, 18], [21, 18], [23, 19], [25, 18], [8, 21], [24, 21]] as const) box(x, y, 1, 1, blend(skin, '#a04010', 0.5));
  } else if (look.mark === 'plaster') {
    box(12, 16, 8, 2, '#f0dcc0');
    box(15, 16, 2, 2, '#d8bc98');
  } else if (look.mark === 'black') {
    // Grease under the eyes, to keep off the glare of the lights.
    box(7, 19, 5, 2, '#201c20');
    box(20, 19, 5, 2, '#201c20');
  }
  // Nothing outside the jaw but shadow, and the strap of the helmet.
  for (let y = 18; y < S; y++) for (let x = 0; x < S; x++) if (!chin(x + 0.5, y + 0.5) && y > 27) box(x, y, 1, 1, deep);
}

/** A goalie's painted mask, with their eyes behind the bars. */
function mask(g: G, kit: Kit, look: Look): void {
  const box = boxOn(g);
  const S = SMALL;
  const base = kit.helmet;
  const other = kit.trim === base ? kit.third : kit.trim;
  box(0, 0, S, S, base);
  // Flames up the sides, meeting on the forehead.
  for (let x = 0; x < S; x++) {
    const from = Math.abs(x - 15.5);
    const lick = 8 + (Math.floor(from) % 5) * 2.4 - (from < 5 ? 6 : 0);
    if (from > 9) box(x, Math.round(lick), 1, S, other);
    if (from > 9) box(x, Math.round(lick) - 1, 1, 1, kit.third);
  }
  box(14, 0, 4, 9, other);
  // The opening, a face inside it, and the cage over both.
  box(7, 9, 18, 17, '#181820');
  box(8, 10, 16, 15, blend(look.skin, '#201018', 0.4));
  for (const x of [9, 18]) {
    box(x, 13, 5, 3, '#f8f8f4');
    box(x + 2, 13, 2, 3, look.eyes);
    box(x - 1, 11, 6, 1, blend(look.hair, '#101010', 0.5));
  }
  box(12, 21, 8, 1, '#602028');
  for (const x of [8, 12, 16, 20, 24]) box(x - 1, 9, 1, 17, '#d0d4dc');
  for (const y of [9, 17, 21, 25]) box(7, y, 18, 1, '#e8ecf0');
  // Air holes in the chin.
  for (const x of [11, 15, 19]) box(x, 28, 2, 1, '#181820');
}

/** The high camera only has room for eyes and a mouth. Four dots of the picture to each. */
function simpleFace(g: G, look: Look, mood: number): void {
  const box = boxOn(g);
  const S = SMALL;
  box(0, 0, S, S, look.skin);
  box(0, 8, S, 4, blend(look.skin, '#602818', 0.3));
  for (const x of [8, 20]) box(x, 12, 4, 4, '#201418');
  if (look.beard && look.beard !== 'stubble') box(4, 22, 24, 10, look.hair);
  box(12, 22, 8, 4, mood ? '#601820' : blend(look.skin, '#802020', 0.6));
}

/** Everything both teams wear, on one picture. */
export function paintOutfits(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(ATLAS, ATLAS);
  g.imageSmoothingEnabled = false;
  const at = (col: number, row: number, wide: number, paint: () => void) => {
    g.save();
    g.beginPath();
    g.rect(col * CELL, row * CELL, wide, wide);
    g.clip();
    g.translate(col * CELL, row * CELL);
    paint();
    g.restore();
  };
  kits.forEach((kit, side) => {
    const top = side * ROWS;
    for (let who = 0; who < 4; who++) {
      at(who, top, CELL, () => front(g, kit, who));
      at(who + 4, top, CELL, () => back(g, kit, who));
      at(who, top + 1, CELL, () => simpleFront(g, kit));
      at(who + 4, top + 1, CELL, () => simpleBack(g, kit, who));
      const look = lookOf(kit, who);
      for (let mood = 0; mood < 4; mood++) {
        const [col, row] = [(mood % 2) / 2, (mood >> 1) / 2];
        at(who + col, top + 2 + row, SMALL, () => (who === 3 ? mask(g, kit, look) : face(g, look, mood)));
        at(who + 4 + col, top + 2 + row, SMALL, () => (who === 3 ? mask(g, kit, look) : simpleFace(g, look, mood)));
      }
    }
  });
  STAFF.forEach((person, who) => {
    for (let mood = 0; mood < 4; mood++) at(who + (mood % 2) / 2, STAFF_ROW + (mood >> 1) / 2, SMALL, () => face(g, person.look, Mood.Calm));
    for (const behind of [false, true]) at(who + (behind ? 4 : 0), STAFF_ROW + 1, CELL, () => suit(g, person, kits[who % 2]!, behind));
  });
  return canvas;
}

/** A jacket, shirt and tie in the team's colour. */
function suit(g: G, person: (typeof STAFF)[number], kit: Kit, behind: boolean): void {
  const box = boxOn(g);
  const S = CELL;
  box(0, 0, S, S, person.suit);
  if (behind) return box(31, 0, 1, S, blend(person.suit, '#000000', 0.4));
  for (let y = 0; y < 34; y++) {
    const half = Math.max(0, 11 - y * 0.32);
    box(32 - half, y, half * 2, 1, '#f0f0f0');
    box(32 - half - 3, y, 3, 1, blend(person.suit, '#ffffff', 0.18));
    box(32 + half, y, 3, 1, blend(person.suit, '#ffffff', 0.18));
  }
  box(30, 2, 5, 26, kit.tone === 'black' ? kit.trim : kit.jersey);
  box(29, 2, 7, 4, kit.tone === 'black' ? kit.trim : kit.jersey);
  for (const y of [38, 48]) box(33, y, 2, 2, '#101014');
}
