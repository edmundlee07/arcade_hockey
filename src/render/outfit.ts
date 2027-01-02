import { numberOf, plate, shirtOf } from '../data/teams';
import type { Kit } from '../data/teams';
import { logo } from './logo';
import type { Skin } from './head';
import { rgb } from './palette';
import { drawText, makeCanvas, textWidth } from './text';

/**
 * Sweaters and faces, painted flat and then wrapped round the players by the
 * graphics card. Every player has their own back and their own face. Each
 * picture is painted twice: once in full, and once in big simple dots for the
 * high playing view, where a whole player is only thirty dots tall.
 */
export const ATLAS = 512;
/** One more row at the bottom, for the referee. */
export const ATLAS_TALL = 576;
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
interface Look extends Skin {
  /** Most players, and most of these, hold the stick on their left. */
  shoots?: 'right';
}

const SKIN = { pale: '#f0bc98', fair: '#e8a880', tan: '#cc8c5c', brown: '#a06840', dark: '#744830' };
const HAIR = { black: '#201818', brown: '#5c3420', sand: '#b07c38', red: '#a84818', grey: '#8c8c90' };
const EYES = { blue: '#3070c8', green: '#308050', brown: '#603818' };

/** Centre, left wing, right wing and goalie, in the same order as `players`. */
const LOOKS: Record<string, readonly [Look, Look, Look, Look]> = {
  PRIVATEERS: [
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.green, beard: 'full', shoots: 'right', face: { jaw: 0.7, brow: 0.6, nose: 0.3, wide: 0.3 }, hairy: 0.9 },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: 'goatee', face: { nose: -0.4, nostrils: 0.9, lips: 0.9, jaw: 0.4, cheeks: 0.5 }, hairy: 0.15 },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.blue, beard: 'stubble', mark: 'scar', face: { jaw: 1, brow: 1, nose: 0.5, bridge: 0.8, lips: -0.5 }, hairy: 0.5 },
    { skin: SKIN.fair, hair: HAIR.sand, eyes: EYES.blue, beard: '', face: { jaw: -0.3, cheeks: 0.3 }, hairy: 0.7 },
  ],
  HOUNDS: [
    { skin: SKIN.fair, hair: HAIR.sand, eyes: EYES.blue, beard: 'moustache', face: { nose: 0.8, bridge: 0.6, jaw: 0.2, lips: -0.6, wide: -0.4 }, hairy: 0.8 },
    { skin: SKIN.pale, hair: HAIR.brown, eyes: EYES.brown, beard: '', mark: 'plaster', face: { jaw: -0.6, chin: -0.5, brow: -0.6, lips: 0.4, wide: -0.2 }, hairy: 0.6 },
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'stubble', shoots: 'right', face: { nose: 0.4, nostrils: 0.5, brow: 0.7, lips: 0.5, cheeks: -0.3 }, hairy: 0.4 },
    { skin: SKIN.pale, hair: HAIR.black, eyes: EYES.green, beard: '', face: { jaw: 0.4, chin: 0.6 }, hairy: 0.5 },
  ],
  MOTORS: [
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'full', face: { jaw: 0.6, chin: 0.4, nose: 0.2, nostrils: 0.6, lips: 0.6, wide: 0.5 }, hairy: 0.2 },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.green, beard: 'moustache', shoots: 'right', face: { brow: 0.8, nose: 0.6, bridge: 1, cheeks: 0.8, wide: -0.3 }, hairy: 0.6 },
    { skin: SKIN.pale, hair: HAIR.sand, eyes: EYES.blue, beard: '', mark: 'black', face: { jaw: -0.2, chin: 0.7, brow: -0.4, nose: -0.6, wide: 0.4 }, hairy: 0.35 },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: '', face: { lips: 0.8, nostrils: 0.8 }, hairy: 0.2 },
  ],
  OWLS: [
    { skin: SKIN.fair, hair: HAIR.black, eyes: EYES.brown, beard: 'goatee', shoots: 'right', face: { jaw: 0.2, nose: 1, bridge: 0.7, brow: 0.5, cheeks: 0.6, wide: -0.5 }, hairy: 0.85 },
    { skin: SKIN.tan, hair: HAIR.brown, eyes: EYES.green, beard: 'stubble', face: { jaw: 0.8, brow: 0.3, nostrils: 0.3, lips: 0.2, wide: 0.2 }, hairy: 0.55 },
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.blue, beard: '', mark: 'freckles', face: { jaw: -0.7, nose: -0.5, brow: -0.7, cheeks: -0.6, eyes: 0.5 }, hairy: 0.9 },
    { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: '', face: { brow: 0.7, cheeks: 0.9 }, hairy: 0.3 },
  ],
  PIGEONS: [
    { skin: SKIN.tan, hair: HAIR.black, eyes: EYES.brown, beard: 'stubble', face: { jaw: 0.5, nose: 0.7, bridge: 0.4, brow: 0.8, lips: 0.3 }, hairy: 0.8 },
    { skin: SKIN.pale, hair: HAIR.red, eyes: EYES.blue, beard: 'moustache', mark: 'freckles', shoots: 'right', face: { jaw: -0.3, nose: 0.2, cheeks: 0.7, brow: -0.2, wide: -0.5 }, hairy: 0.7 },
    { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: '', mark: 'plaster', face: { jaw: 0.3, nostrils: 0.7, lips: 1, cheeks: 0.7, nose: -0.2 }, hairy: 0.12 },
    { skin: SKIN.fair, hair: HAIR.brown, eyes: EYES.green, beard: '', face: { jaw: 0.6 }, hairy: 0.6 },
  ],
  BEAVERS: [
    { skin: SKIN.pale, hair: HAIR.sand, eyes: EYES.green, beard: 'full', mark: 'black', face: { jaw: 0.9, chin: 0.5, brow: 0.5, wide: 0.7, nose: -0.2 }, hairy: 0.75 },
    { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: 'stubble', face: { cheeks: 1, brow: 0.6, nose: 0.5, lips: -0.7, wide: -0.2 }, hairy: 0.4 },
    { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: 'full', shoots: 'right', face: { jaw: 0.3, nose: 0.6, bridge: 0.5, brow: 0.6, lips: 0.4 }, hairy: 0.8 },
    { skin: SKIN.tan, hair: HAIR.brown, eyes: EYES.brown, beard: '', face: { jaw: 0.2, nose: 0.3 }, hairy: 0.6 },
  ],
};

/** Two coaches and two officials: the same picture holds their clothes. */
export const STAFF: readonly { suit: string; trousers: string; look: Look }[] = [
  { suit: '#30343c', trousers: '#282c34', look: { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: 'moustache', face: { jaw: 0.4, cheeks: 0.6, nose: 0.6, wide: 0.5 }, hairy: 0.4 } },
  { suit: '#54483c', trousers: '#443a30', look: { skin: SKIN.brown, hair: HAIR.black, eyes: EYES.brown, beard: '', face: { nostrils: 0.6, lips: 0.6, wide: 0.3 }, hairy: 0.2 } },
  { suit: '#28305c', trousers: '#484c58', look: { skin: SKIN.pale, hair: HAIR.brown, eyes: EYES.green, beard: '', face: { jaw: -0.5, nose: 0.2, brow: -0.4 }, hairy: 0.9 } },
  { suit: '#28305c', trousers: '#484c58', look: { skin: SKIN.dark, hair: HAIR.black, eyes: EYES.brown, beard: 'full', face: { jaw: 0.5, lips: 0.8, nostrils: 0.8 }, hairy: 0.1 } },
];
/** Which row of the big picture has their faces. Their clothes are on the next one. */
export const STAFF_ROW = 6;

/** The referee is the fifth of the staff. Their face is after the others, and their shirt is on the bottom row. */
export const REFEREE: { who: number; number: string; colours: { shirt: string; stripe: string; band: string; trousers: string }; look: Look } = {
  who: 4, number: '7', colours: { shirt: '#f2f4f8', stripe: '#16171e', band: '#f07420', trousers: '#1e2029' },
  look: { skin: SKIN.fair, hair: HAIR.grey, eyes: EYES.blue, beard: 'moustache', face: { jaw: 0.5, chin: 0.4, brow: 0.7, nose: 0.5, bridge: 0.4, cheeks: 0.3 }, hairy: 0.6 },
};
export const REFEREE_ROW = 8;
/** Where the faces of both goalies without their masks start, in the row of staff faces. */
export const BARE_GOALIES = 5;
/** Whoever is not on a team. */
export const staffLook = (who: number): Look => (who === REFEREE.who ? REFEREE.look : STAFF[who % 4]!.look);

/** Which side a player holds the stick on: 1 is the right, -1 the left. */
export const handOf = (kit: Kit, who: number): 1 | -1 => (lookOf(kit, who).shoots === 'right' ? 1 : -1);
export const lookOf = (kit: Kit, who: number): Look => LOOKS[kit.name]![who]!;

const hexOf = (c: readonly number[]): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** Moves a colour part of the way to another. */
export const blend = (a: string, b: string, t: number): string => {
  const to = rgb(b);
  return hexOf(rgb(a).map((v, i) => v + (to[i]! - v) * t));
};
export const bright = (hex: string): number => { const [r, g, b] = rgb(hex) as [number, number, number]; return r * 0.3 + g * 0.6 + b * 0.1; };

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
  } else if (kit.cut === 'barber') {
    // Bands all the way down.
    for (let y = 6; y < 40; y += 12) {
      box(0, y, S, 6, trim);
      if (!simple) for (const edge of [y - 1, y + 6]) box(0, edge, S, 1, third);
    }
  } else if (kit.cut === 'chevron') {
    // A wide V from shoulder to shoulder.
    for (let x = 0; x < S; x++) {
      const y = Math.round(39 - Math.abs(x - 31.5) * 0.95);
      box(x, y - 7, 1, 7, trim);
      if (!simple) for (const edge of [y - 9, y]) box(x, edge, 1, 2, third);
    }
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
  const badge = logo(kit, 26, bright(kit.jersey) > 150 ? '#101018' : '#ffffff');
  // Clear cloth behind the crest, so stripes don't run into it.
  g.fillStyle = kit.jersey;
  g.beginPath();
  g.arc(32, 24, 17, 0, 7);
  g.fill();
  g.drawImage(badge, 32 - badge.width / 2, 9);
  // The captain's letter. The captain plays centre.
  if (who === 0) stitched(g, 'C', 50, 9, 1, bright(kit.jersey) > 150 ? '#101018' : '#ffffff', '');
}

export const worn = (kit: Kit, who: number): string => (kit.players[who] === kit.spare ? shirtOf(kit, 6) : numberOf(kit, who));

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
  stitched(g, worn(kit, who), 32.5, 22, 3, ink, edge);
}

/** Number and edge colours that show up on this sweater. */
export function lettering(kit: Kit): readonly [ink: string, edge: string] {
  if (kit.ink) return kit.ink;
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
  drawText(g, worn(kit, who), 34, 14, bright(kit.jersey) > 128 ? '#101018' : '#ffffff', { size: 4, align: 0.5 });
}

/** A quarter of a cell each: calm, shouting, gritted teeth, and hurt. */
const SMALL = CELL / 2;

/**
 * Laid out like a real face: eyes halfway down the head and one eye's width
 * apart, then the nose and the mouth close together above the chin. Features are
 * soft shadows rather than lines, with the eyes in the shade of the brow.
 */
function face(g: G, look: Look, mood: number): void {
  const box = boxOn(g);
  const { skin, hair, eyes } = look;
  const soft = blend(skin, '#7c3420', 0.13);
  const dark = blend(skin, '#6c2c20', 0.27);
  const deep = blend(skin, '#381010', 0.58);
  const light = blend(skin, '#fff0d8', 0.24);
  const flush = blend(skin, '#d84838', 0.13);
  const brow = blend(blend(hair, '#181010', 0.3), skin, 0.12);
  const S = SMALL;
  /** The same on both sides. `x` is counted from the outside in. */
  const pair = (x: number, y: number, w: number, h: number, color: string) => {
    box(x, y, w, h, color);
    box(S - x - w, y, w, h, color);
  };
  box(0, 0, S, S, skin);
  // Temples, the hollow under each cheekbone, and the turn of the jaw.
  for (let y = 0; y < S; y++) pair(0, y, y < 12 ? 6 : y < 19 ? 5 : 5 + Math.round((y - 19) * 0.34), 1, soft);
  for (let i = 0; i < 4; i++) pair(6 + (i >> 1), 20 + i, 3, 1, soft);
  pair(0, 27, 9, 5, dark);
  // Light on the forehead and cheekbones.
  box(12, 8, 8, 2, light);
  pair(7, 18, 4, 1, light);
  pair(7, 19, 4, 1, flush);

  // Beards go on before the mouth.
  if (look.beard) {
    const fuzz = look.beard === 'stubble' ? blend(skin, hair, 0.2) : blend(hair, skin, 0.1);
    for (let y = 16; y < S; y++) for (let x = 0; x < S; x++) {
      const [ax, ay] = [Math.abs(x - 15.5), y];
      const lip = ay > 21 && ay < 25 && ax < 4 + (ay - 21) * 0.7 && ax > 0.6;
      const jaw = ay > 28 || (ax > 9 && ay > 18) || (ax > 6.5 && ay > 23) || (ay > 26 && ax > 2.6);
      const covers = look.beard === 'moustache' ? lip
        : look.beard === 'goatee' ? lip || (ax > 4.6 && ax < 6.6 && ay > 23) || (ay > 27 && ax < 6.6) : lip || jaw;
      if (!covers || (look.beard === 'stubble' && (x + y) % 2)) continue;
      // Separate hairs, some catching the light.
      const strand = (x * 3 + y * 5) % 7;
      box(x, y, 1, 1, look.beard === 'stubble' || strand > 1 ? fuzz : blend(hair, strand ? '#000000' : '#ffffff', strand ? 0.25 : 0.12));
    }
  }
  // Sideburns, and a hairline for when the helmet is off.
  pair(0, 0, 5, 14, hair);
  pair(5, 0, 1, 8, hair);
  for (let x = 6; x < S - 6; x++) box(x, 0, 1, 3 + ((x * 5) % 3) + (Math.abs(x - 15.5) > 7 ? 2 : 0), hair);

  // The nose: shaded down one side, light on the tip, and dark only underneath.
  pair(13, 13, 1, 3, soft);
  box(15, 13, 2, 7, light);
  box(17, 14, 1, 6, soft);
  pair(12, 20, 1, 2, dark);
  box(14, 19, 3, 2, light);
  box(14, 21, 4, 1, dark);
  pair(13, 21, 1, 1, deep);

  const lash = blend('#241410', skin, 0.1);
  for (const side of [-1, 1]) {
    const x = side < 0 ? 8 : 19;
    /** Counted from the nose outwards. */
    const at = (n: number) => (side < 0 ? x + 4 - n : x + n);
    box(x - (side < 0 ? 1 : 0), 13, 6, 1, dark);
    if (mood === Mood.Hurt) {
      // Screwed shut, and one of them swelling.
      box(x, 15, 5, 1, lash);
      box(at(4), 14, 1, 1, lash);
      box(x, 16, 5, 2, side < 0 ? blend(skin, '#803070', 0.42) : dark);
    } else {
      // An upper lid, then the eye in its shade: mostly iris, with a little white at each side.
      const open = mood === Mood.Shout ? 3 : 2;
      const [white, shade] = ['#ece4da', blend('#ece4da', dark, 0.45)];
      box(x, 14, 5, 1, lash);
      box(x, 15, 5, open, white);
      box(x, 15, 5, 1, shade);
      box(at(0), 15, 1, open, shade);
      box(at(2), 15, 2, open, blend(eyes, '#101010', 0.25));
      if (side > 0) box(at(1), 15, 1, open, blend(eyes, '#101010', 0.25));
      else box(at(3), 15, 1, open, blend(eyes, '#101010', 0.25));
      box(side < 0 ? 10 : 21, 15, 1, open, '#0c0c10');
      box(at(4), 14 + open, 1, 1, dark);
      box(x, 15 + open, 5, 1, dark);
      box(x + 1, 16 + open, 3, 1, soft);
    }
    // Brows follow the bone: down to the nose when angry, up when shouting.
    for (let n = -1; n < 6; n++) {
      const lift = mood === Mood.Grit ? 1.2 - n * 0.45 : mood === Mood.Shout ? -1.4 : mood === Mood.Hurt ? n * 0.3 - 0.6 : n > 4 ? 1 : 0;
      const y = 12 + Math.round(lift);
      box(at(n), y, 1, 1, n > 4 ? blend(brow, skin, 0.4) : brow);
      if (n > -1 && n < 4) box(at(n), y - 1, 1, 1, blend(brow, skin, n === 3 ? 0.6 : 0.3));
    }
  }
  if (mood === Mood.Grit) pair(14, 11, 1, 2, dark);
  // Folds beside the mouth when the face is working.
  if (mood !== Mood.Calm) for (const [x, y] of [[11, 21], [10, 22], [9, 23], [9, 24]] as const) pair(x, y, 1, 1, dark);

  const lip = blend(skin, '#a03840', 0.34);
  const line = blend(skin, '#401014', 0.68);
  if (mood === Mood.Shout) {
    box(11, 23, 10, 1, lip);
    box(11, 24, 10, 4, '#481018');
    box(12, 28, 8, 1, '#481018');
    box(12, 24, 8, 1, '#f0ece0');
    // Every hockey team has a gap or two.
    if (hair !== HAIR.sand) box(14, 24, 1, 1, '#481018');
    box(13, 27, 6, 1, '#b84c54');
    box(12, 29, 8, 1, lip);
  } else if (mood === Mood.Grit || mood === Mood.Hurt) {
    box(12, 23, 8, 1, lip);
    box(11, 24, 10, 3, line);
    box(12, 24, 8, 2, '#e8e0d0');
    for (const x of [14, 16, 18]) box(x, 25, 1, 1, '#b4aa98');
    box(12, 27, 8, 1, lip);
    if (mood === Mood.Hurt) box(19, 27, 1, 3, '#b02028');
  } else {
    // A thin upper lip, a fuller lower one, and a shadow under it.
    box(13, 24, 6, 1, blend(skin, lip, 0.6));
    box(12, 25, 8, 1, line);
    pair(11, 25, 1, 1, dark);
    box(13, 26, 6, 1, lip);
    if (!look.beard || look.beard === 'moustache') box(14, 27, 4, 1, dark);
  }
  if (!look.beard || look.beard === 'moustache') box(14, 29, 4, 1, light);

  if (look.mark === 'scar') {
    for (const [x, y] of [[23, 18], [23, 19], [24, 20], [24, 21]] as const) box(x, y, 1, 1, light);
    box(25, 20, 1, 2, soft);
    // Straight through the eyebrow.
    box(22, 11, 1, 2, skin);
  } else if (look.mark === 'freckles') {
    for (const [x, y] of [[8, 18], [10, 19], [12, 18], [19, 18], [21, 19], [23, 18], [9, 20], [22, 20], [14, 17], [17, 18]] as const) box(x, y, 1, 1, blend(skin, '#a04010', 0.3));
  } else if (look.mark === 'plaster') {
    box(13, 16, 6, 2, '#ecd4b4');
    box(15, 16, 2, 2, '#d8bc98');
  } else if (look.mark === 'black') {
    // Grease under the eyes, to keep off the glare of the lights.
    pair(8, 18, 4, 1, '#2c2222');
    pair(9, 19, 3, 1, '#2c2222');
  }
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

const painter = (g: G) => (col: number, row: number, wide: number, paint: () => void): void => {
  g.save();
  g.beginPath();
  g.rect(col * CELL, row * CELL, wide, wide);
  g.clip();
  g.translate(col * CELL, row * CELL);
  paint();
  g.restore();
};

/** One player's front, back and faces, for up close and for far away. */
function paintPerson(g: G, kit: Kit, side: number, who: number, masked: boolean): void {
  const at = painter(g);
  const top = side * ROWS;
  at(who, top, CELL, () => front(g, kit, who));
  at(who + 4, top, CELL, () => back(g, kit, who));
  at(who, top + 1, CELL, () => simpleFront(g, kit));
  at(who + 4, top + 1, CELL, () => simpleBack(g, kit, who));
  const look = lookOf(kit, who);
  for (let mood = 0; mood < 4; mood++) {
    const [col, row] = [(mood % 2) / 2, (mood >> 1) / 2];
    at(who + col, top + 2 + row, SMALL, () => (masked ? mask(g, kit, look) : face(g, look, mood)));
    at(who + 4 + col, top + 2 + row, SMALL, () => (masked ? mask(g, kit, look) : simpleFace(g, look, mood)));
  }
}

/** Puts whoever comes on for the goalie in the goalie's place in the picture, or puts the goalie back. */
export function paintRelief(canvas: HTMLCanvasElement, kit: Kit, side: 0 | 1, on: boolean): void {
  const g = canvas.getContext('2d')!;
  const [a, b, c] = kit.players;
  paintPerson(g, on ? { ...kit, players: [a, b, c, kit.spare] } : kit, side, 3, !on);
}

/** Everything both teams wear, on one picture. */
export function paintOutfits(kits: readonly [Kit, Kit]): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(ATLAS, ATLAS_TALL);
  g.imageSmoothingEnabled = false;
  const at = painter(g);
  kits.forEach((kit, side) => {
    for (let who = 0; who < 4; who++) paintPerson(g, kit, side, who, who === 3);
  });
  STAFF.forEach((person, who) => {
    for (let mood = 0; mood < 4; mood++) at(who + (mood % 2) / 2, STAFF_ROW + (mood >> 1) / 2, SMALL, () => face(g, person.look, Mood.Calm));
    for (const behind of [false, true]) at(who + (behind ? 4 : 0), STAFF_ROW + 1, CELL, () => suit(g, person, kits[who % 2]!, behind));
  });
  // Goalies with their masks off, for the handshake line.
  for (const side of [0, 1] as const) for (let mood = 0; mood < 4; mood++) at(BARE_GOALIES + side + (mood % 2) / 2, STAFF_ROW + (mood >> 1) / 2, SMALL, () => face(g, lookOf(kits[side], 3), mood));
  // Few, wide stripes, as only the high camera uses these.
  for (let mood = 0; mood < 4; mood++) at(REFEREE.who + (mood % 2) / 2, STAFF_ROW + (mood >> 1) / 2, SMALL, () => simpleFace(g, REFEREE.look, mood));
  for (const behind of [0, 4]) at(behind, REFEREE_ROW, CELL, () => {
    for (let x = 0; x < CELL; x++) boxOn(g)(x, 0, 1, CELL, (x + 7) % 11 < 4.5 ? REFEREE.colours.stripe : REFEREE.colours.shirt);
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
  box(30, 2, 5, 26, plate(kit));
  box(29, 2, 7, 4, plate(kit));
  for (const y of [38, 48]) box(33, y, 2, 2, '#101014');
}
