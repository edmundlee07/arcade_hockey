import type { Kit } from '../data/teams';
import { LETTERS, Sheet, span } from './lettering';
import { logo } from './logo';
import { M } from './mold';
import { bright, lettering, worn } from './outfit';
import { makeCanvas } from './text';
import { Gear, GEAR, SHIRT } from './weave';
import type { Area } from './weave';

/**
 * What is painted on the meshes of weave.ts. Gear is one picture shared by
 * everybody: each dot says which of the player's colours it is and how light or
 * dark, so stitching, laces and tape only have to be painted once. Sweaters are
 * painted per player, with the crest, name and numbers sewn on.
 */
/** The gear's maker, lettered on gloves, shorts, sticks and skates. */
const MAKER = 'COAST';
/** How much of the picture either side of the middle is the front of a leg pad, and of a blocker. The rest goes round the edges. */
export const [PAD_FRONT, BOARD_FRONT] = [0.4, 0.42] as const;
/** Which of the player's colours, or 0 for whatever the part is made of, and how light: 1 is as it is. */
type Dot = readonly [m: number, light: number];
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Dark in a line at `at`, `wide` either side. */
const line = (x: number, at: number, wide: number, much = 0.3): number => 1 - much * Math.max(0, 1 - Math.abs(x - at) / wide);
const grain = (x: number, y: number): number => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

/** Words as dots, upright. `squeeze` narrows the letters. */
function words(text: string, tall: number, squeeze: number, edge = 0): Sheet {
  const unit = tall / 12;
  const sheet = new Sheet(Math.ceil(span(text) * unit * squeeze) + edge * 2 + 1, Math.ceil(tall) + edge * 2 + 1);
  let at = 0;
  for (const c of text) {
    const letter = LETTERS[c];
    if (letter) sheet.fill(letter.lines.map((l) => l.map((v, i) => edge + (i % 2 ? v : (at + v) * squeeze) * unit)), 1);
    at += (letter?.wide ?? 4) + 1.15;
  }
  if (edge) sheet.edge(edge, 2);
  return sheet;
}

let gear: Uint8Array | null = null;
/** The shared picture: two numbers to a dot, a colour and how light it is (128 is as it is). */
export function gearPicture(): Uint8Array {
  if (gear) return gear;
  const out = (gear = new Uint8Array(GEAR * GEAR * 2).fill(128));
  for (let i = 0; i < out.length; i += 2) out[i] = 0;
  /** `x` and `y` are dots within the area. */
  const paint = ({ x: left, y: top, w, h }: Area, dot: (x: number, y: number) => Dot): void => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [m, light] = dot(x, y);
      const i = ((top + y) * GEAR + left + x) * 2;
      out[i] = m;
      out[i + 1] = Math.max(0, Math.min(255, light * 128));
    }
  };
  /** Letters on top of what is there, right round a tube if need be, and `turned` to run down the picture. */
  const sew = ({ x: left, y: top, w }: Area, text: string, x: number, y: number, tall: number, squeeze: number, m: M, turned = false): void => {
    const sheet = words(text, tall, squeeze);
    sheet.dots.forEach((on, i) => {
      if (!on) return;
      const [a, b] = [i % sheet.w, Math.floor(i / sheet.w)];
      const [px, py] = turned ? [x + sheet.h - 1 - b, y + a] : [x + a, y + b];
      out.set([m, 128], ((top + py) * GEAR + left + (px % w)) * 2);
    });
  };
  const G = Gear;
  const weave = (x: number, y: number): number => 1 - ((x + y) & 1) * 0.025;
  paint(G.plain, (x, y) => [0, weave(x, y)]);
  paint(G.skin, (x, y) => [0, 1 - grain(x >> 1, y >> 1) * 0.04]);

  // A knitted sock over a shin pad: ribbed, with stripes of the team's colours, tucked and taped at the bottom.
  paint(G.sock, (x, y) => {
    const t = y / G.sock.h;
    const rib = 1 - (x % 4 === 0 ? 0.1 : x % 4 === 2 ? -0.03 : 0) - ((x + y) & 1) * 0.02;
    const from = 0.455;
    const at = (t - from) / 0.3;
    const m = at < 0 || at > 1 ? 0 : at < 0.21 || at > 0.79 ? M.Third : M.Trim;
    const edge = Math.min(...[0, 0.21, 0.79, 1].map((e) => Math.abs(at - e)));
    // Clear tape round the shin, over and under the stripes, holds the pad still.
    const tape = [0.4, 0.83].some((e) => Math.abs(t - e) < 0.013);
    return [m, rib * (edge < 0.03 ? 0.86 : 1) * (tape ? 1.18 : 1) * line(t, 0.245, 0.03, 0.18) * (1 - smooth(0.93, 1, t) * 0.25)];
  });

  // Shorts: panels sewn together, a stripe down the outside, and the hem turned up.
  for (const [a, outside] of [[G.shortsRight, 0.25], [G.shortsLeft, 0.75]] as const) {
    paint(a, (x, y) => {
      const [u, v] = [x / a.w, y / a.h];
      const off = Math.abs(u - outside);
      const stripe = off < 0.05 ? M.Trim : off < 0.066 ? M.Third : 0;
      const seams = line(off, 0.085, 0.014, 0.4) * line(v, 0.9, 0.012, 0.35) * line(Math.abs(u - 0.5), 0.125 + v * 0.02, 0.012, 0.26);
      const stitch = Math.abs(v - 0.925) < 0.008 && x % 3 ? 1.16 : 1;
      // Folds hanging from the waist.
      const fold = 1 + 0.07 * Math.sin(u * 44 + Math.sin(v * 5) * 1.4) * smooth(0.95, 0.3, v);
      return [stripe, weave(x, y) * seams * stitch * fold * (0.86 + 0.14 * smooth(0, 0.3, v))];
    });
    // The maker's mark on one leg, big enough to read, and a badge on the other.
    if (a === G.shortsRight) sew(a, 'CC', 38, 66, 13, 0.9, M.White);
    else for (const [x, y, w, m] of [[42, 66, 13, M.White], [43, 67, 11, M.Trim], [46, 70, 5, M.White]] as const) {
      for (let j = 0; j < w + 1; j++) for (let i = Math.max(0, j - w + 4); i < w - Math.max(0, j - w + 4); i++) out.set([m, 128], ((a.y + y + j) * GEAR + a.x + x + i) * 2);
    }
  }

  // The cuff of a glove: a band with the maker's name, bound at both ends.
  paint(G.cuff, (x, y) => {
    const v = y / G.cuff.h;
    const m = v < 0.09 ? M.Glove : v < 0.72 ? M.Trim : v < 0.8 ? M.Third : 0;
    return [m, (0.97 + 0.03 * ((x + y) & 1)) * line(v, 0.09, 0.05, 0.3) * line(v, 0.72, 0.05, 0.35) * line(x % 32, 0, 1.6, v < 0.72 ? 0.14 : 0.3)];
  });
  for (const x of [45, 109]) sew(G.cuff, MAKER, x, 9, 14, 0.68, M.Third);
  // A pillow of leather: piped at the edges, brightest along the top.
  paint(G.roll, (x, y) => {
    const v = y / 31;
    const [side, end] = [Math.abs((((x / 32) * 2) % 1) - 0.5) * 2, Math.min(v, 1 - v)];
    return [0, (0.78 + 0.28 * smooth(0, 0.22, end)) * (1 - 0.12 * smooth(0.6, 1, side)) * (1 - grain(x, y) * 0.05)];
  });
  paint(G.back, (x, y) => [0, 0.8 - grain(x, y) * 0.05]);
  // Ribbed, with an edge in the third colour.
  paint(G.collar, (x, y) => [y > 11 ? M.Third : 0, (x % 3 === 0 ? 0.8 : 1.04) * (y > 11 ? 1 : 0.92 + y * 0.012)]);

  // Black tape wound up the blade, each turn over the last, with scuffs of wax.
  paint(G.blade, (x, y) => {
    const u = x / G.blade.w;
    if (u < 0.2 || u > 0.93) return [u < 0.2 && y > 6 && y < 13 && u > 0.05 ? M.White : 0, 1.05 - (y / G.blade.h) * 0.2];
    const turn = (x + y * 0.22) % 8;
    return [M.Tape, (turn < 1 ? 0.7 : 1.35 + turn * 0.06) * (1 + (grain(x >> 1, y >> 2) > 0.86 ? 0.75 : 0))];
  });
  paint(G.holder, (x, y) => [0, (y < 3 ? 1.02 : 0.9) * line(x, 30, 2, 0.25) * line(x, 66, 2, 0.25)]);
  // A stick: grip tape at the top, then bands and the maker's name down both faces.
  paint(G.shaft, (x, y) => {
    const v = y / G.shaft.h;
    if (v < 0.21) return [M.White, ((y + (x >> 2)) % 7 < 1 ? 0.72 : 1) * (1 - grain(x, y) * 0.06)];
    const m = (v > 0.6 && v < 0.625) || (v > 0.8 && v < 0.815) ? M.White : v > 0.64 && v < 0.79 ? M.Trim : 0;
    return [m, (m ? 1 : 1.05) * (m ? 1 : 1 + 0.12 * (((x + y * 2) >> 2) & 1))];
  });
  for (const x of [11, 27]) {
    sew(G.shaft, MAKER, x, 92, 9, 1.05, M.White, true);
    sew(G.shaft, '88', x, 222, 8, 1, M.White, true);
  }

  // A goalie's leg pads, one for each leg: a roll down the outside, bars across the knee, and slanted bands of colour.
  for (const [a, side] of [[G.padRight, 1], [G.padLeft, -1]] as const) {
    paint(a, (x, y) => {
      const v = y / (a.h - 1);
      // From -1 to 1 across the front, `o` being towards the outside of the leg, and beyond that round the edges.
      const r = (x / (a.w - 1) - 0.5) / PAD_FRONT;
      const o = -side * r;
      const breaks = line(v, 0.27, 0.011, 0.5) * line(v, 0.8, 0.011, 0.5);
      const ends = v < 0.035 || v > 0.965;
      if (Math.abs(r) > 1.04) return [o > 0 && !ends ? M.Glove : 0, 0.94 * breaks];
      if (o > 0.72) return [ends ? 0 : M.Glove, line(o, 0.73, 0.05, 0.4) * breaks * (Math.abs(v - 0.27) < 0.006 || Math.abs(v - 0.8) < 0.006 ? 0.7 : 1)];
      const [high, low] = [v - 0.15 - o * 0.05, v - 0.7 + o * 0.075];
      const edge = (at: number, from: number, to: number): boolean => at > from && at < to;
      let m: M | 0 = edge(high, -0.055, 0.035) || edge(low, -0.045, 0.045) ? M.Glove : edge(high, 0.052, 0.068) || edge(low, -0.076, -0.06) || edge(low, 0.06, 0.076) ? M.Third : 0;
      if (v > 0.845) m = v < 0.86 ? M.Third : v > 0.965 ? 0 : M.Glove;
      if (o > 0.64) m = ends ? 0 : M.Third;
      // Each bar over the knee is lit from above.
      const roll = v > 0.3 && v < 0.48 ? 1.02 - 0.3 * (((v - 0.3) / 0.06) % 1) ** 4 : 1;
      const seams = v > 0.5 && v < 0.79 ? line(Math.abs(o + 0.14), 0.52, 0.022, 0.24) : 1;
      const stitch = [0.283, 0.49, 0.787].some((at) => Math.abs(v - at) < 0.004) && x % 3 ? 0.82 : 1;
      return [m, roll * seams * stitch * breaks];
    });
    const wide = words(MAKER, 11, 1.12).w;
    sew(a, MAKER, Math.round(48 + side * 5 - wide / 2), 85, 11, 1.12, M.Tape);
  }

  // The face of a blocker: bound at the edge, with the same bands as the pads.
  paint(G.board, (x, y) => {
    const [r, v] = [(x / 71 - 0.5) / BOARD_FRONT, y / 103];
    const edge = Math.min(1 - Math.abs(r), Math.min(v, 1 - v) * 3.6);
    if (edge < 0.13) return [M.Glove, line(edge, 0.13, 0.05, 0.45)];
    const at = v - 0.64 + r * 0.2;
    const band = (from: number, to: number): boolean => at > from && at < to;
    const m = edge < 0.19 || band(-0.15, -0.115) || band(0.115, 0.15) ? M.Third : band(-0.085, 0.085) ? M.Glove : 0;
    return [m, (Math.abs(edge - 0.25) < 0.018 && (x + y) % 3 ? 0.84 : 1) * line(v, 0.3, 0.012, 0.22)];
  });
  sew(G.board, MAKER, 36 - (words(MAKER, 11, 0.9).w >> 1), 14, 11, 0.9, M.Tape);
  // The wide part of a goalie's stick, the same on both sides.
  paint(G.paddle, (x, y) => {
    const v = y / G.paddle.h;
    const band = (at: number): boolean => Math.abs(v - at) < 0.012;
    return [band(0.62) || band(0.9) ? M.Third : v > 0.65 && v < 0.87 ? M.Glove : 0, (1 - 0.04 * (x & 1)) * (v < 0.1 ? 0.94 : 1)];
  });
  for (const x of [0, 28]) sew(G.paddle, MAKER, x + 23, 42, 11, 1.25, M.Tape, true);
  // Black tape from the toe back to the heel.
  paint(G.bigBlade, (x, y) => {
    const u = x / G.bigBlade.w;
    if (u < 0.16) return [0, 1 - (y / 40) * 0.12];
    const turn = (x + y * 0.2) % 7;
    return [M.Tape, (turn < 1 ? 0.7 : 1.4 + turn * 0.06) * (1 + (grain(x >> 1, y >> 2) > 0.9 ? 0.7 : 0))];
  });

  // A jacket, shirt and tie. The tie is in the team's colour.
  paint(G.suit, (x, y) => {
    const [d, v] = [Math.abs(x - 63.5), y / 128];
    const open = Math.max(0, 25 - y * 0.42);
    if (d < open) {
      if (d < 4 + Math.min(3.5, y * 0.06) && y > 3) return [M.Third, y < 12 ? 0.86 : 1 - (((x + y) >> 3) & 1) * 0.1];
      return [M.White, y < 10 && d > 7 ? 0.9 : 1];
    }
    const lapel = d < open + 11 && y < 66;
    const button = Math.hypot(x - 69, y - 78) < 2.4 || Math.hypot(x - 69, y - 98) < 2.4;
    if (button) return [M.Tape, 1.3];
    // A folded handkerchief in the breast pocket.
    if (x > 88 && x < 101 && y > 41 && y < 47) return [M.White, y < 43 ? 1 : 0.85];
    const pocket = Math.abs(y - 92) < 1.4 && d > 24 && d < 46;
    return [0, (lapel ? 1.22 : 1) * (lapel && d > open + 9.5 ? 0.7 : 1) * (pocket ? 0.66 : 1) * (y > 60 ? line(x, 63, 1.4, 0.35) : 1) * (1 - 0.05 * ((x + y) & 1)) * (1 - v * 0.04)];
  });
  paint(G.suitBack, (x, y) => [0, line(x, 63.5, 1.5, 0.35) * (y < 10 ? 1.15 : 1) * (1 - 0.05 * ((x + y) & 1)) * (y > 90 && Math.abs(x - 63.5) < 2 ? 0.5 : 1)]);
  // A quilted winter coat with a zip and two pockets.
  paint(G.coat, (x, y) => {
    const d = Math.abs(x - 63.5);
    if (d < 1.6) return [M.Steel, y & 1 ? 0.8 : 1.1];
    const puff = ((y + Math.sin(x * 0.12) * 1.5) % 16) / 16;
    const pocket = d > 22 && d < 44 && y > 78 && y < 81;
    return [0, (0.82 + 0.24 * Math.sin(puff * Math.PI)) * (d < 5 ? 0.86 : 1) * (pocket ? 0.6 : 1)];
  });
  return out;
}

/** Paints a mesh's own place on the gear picture, for things sculpted in gear.ts. `dot` gets 0 to 1 across and down. */
export function paintGear({ x, y, w, h }: Area, dot: (u: number, v: number) => Dot): void {
  const out = gearPicture();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [m, light] = dot(i / (w - 1), j / (h - 1));
    out.set([m, Math.max(0, Math.min(255, light * 128))], ((y + j) * GEAR + x + i) * 2);
  }
}

/** Smaller copies of the gear picture. Colours can't be mixed, so each dot takes the commonest of four. */
export function smaller(from: Uint8Array, size: number): Uint8Array {
  const half = size / 2;
  const out = new Uint8Array(half * half * 2);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const i = (y * size + x) * 4;
    let [most, votes, light] = [0, 0, 0];
    for (let a = 0; a < 4; a++) {
      const m = from[i + (a & 1) * 2 + (a >> 1) * size * 2]!;
      let [same, sum] = [0, 0];
      for (let b = 0; b < 4; b++) {
        const at = i + (b & 1) * 2 + (b >> 1) * size * 2;
        if (from[at] !== m) continue;
        same++;
        sum += from[at + 1]!;
      }
      if (same > votes) [most, votes, light] = [m, same, sum / same];
    }
    out.set([most, light], (y * half + x) * 2);
  }
  return out;
}

// ---- Sweaters ----

/** Where a dot of the front or back is on the older, smaller picture that the cuts were drawn for. */
const across = (x: number): number => 32 + (x + 0.5 - 64) / 2.78;
const downTo = (y: number): number => (y + 0.5 + 21.5) / 2.69;
/** The colour of the cloth at a place on the front or back. */
function pattern(kit: Kit, x: number, y: number, back: boolean): string {
  const { jersey, trim, third } = kit;
  // Stripes round the bottom.
  if (y > 43 && y < 52.6) return y < 44.6 || y > 51 ? third : trim;
  if (y > 55) return y > 57 ? jersey : trim;
  const mid = Math.abs(x - 32);
  switch (kit.cut) {
    case 'yoke': {
      const dip = 15 + Math.max(0, 9 - mid * 0.5);
      return y < dip ? trim : y < dip + 1.5 ? third : jersey;
    }
    case 'shoulders': {
      const wide = 21 - y * 0.55 - (32 - mid);
      return y < 24 && wide > 0 ? trim : y < 24 && wide > -1.5 ? third : jersey;
    }
    case 'racing': {
      const from = back ? 64 - x : x;
      return (from > 9 && from < 14) || (from > 16 && from < 18) ? trim : jersey;
    }
    case 'sash': {
      const off = Math.abs(x - (back ? 6 + y * 0.95 : 58 - y * 0.95));
      return off < 8 ? trim : off < 9.7 ? third : jersey;
    }
    case 'hoops': return y > 11 && y < 14 ? trim : y > 14 && y < 15 ? third : jersey;
    case 'barber': {
      const at = (y - 6) % 12;
      return y < 5.4 || y > 36.6 ? jersey : at >= 0 && at < 6 ? trim : at < 0.7 || at > 11.3 || (at >= 6 && at < 6.7) ? third : jersey;
    }
    case 'chevron': {
      const at = 39 - mid * 0.95 - y;
      return at > 0 && at < 7 ? trim : at > -1.6 && at < 8.6 ? third : jersey;
    }
    default: return jersey;
  }
}

const shirts = new Map<string, HTMLCanvasElement>();
/** Everything on one player's sweater: front, back and a sleeve, one above the other. */
export function shirtFor(kit: Kit, who: number): HTMLCanvasElement {
  const key = [kit.name, kit.jersey, who, kit.players[who]].join();
  let made = shirts.get(key);
  if (!made) {
    // Two teams, and a few more for people trying on others.
    if (shirts.size > 40) shirts.clear();
    shirts.set(key, (made = sew(kit, who)));
  }
  return made;
}

function sew(kit: Kit, who: number): HTMLCanvasElement {
  const { wide: W, tall: H } = SHIRT;
  const [canvas, g] = makeCanvas(W, H);
  const image = g.createImageData(W, H);
  const colours = new Map<string, readonly number[]>();
  const rgbOf = (hex: string): readonly number[] => {
    let c = colours.get(hex);
    if (!c) colours.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))));
    return c;
  };
  /** `lay` puts one colour on one dot, and the light on the cloth goes on at the end. */
  const lay = (x: number, y: number, hex: string): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const c = rgbOf(hex);
    const i = (y * W + x) * 4;
    for (let k = 0; k < 3; k++) image.data[i + k] = c[k]!;
    image.data[i + 3] = 255;
  };
  const { jersey, trim, third } = kit;
  for (const back of [false, true]) for (let y = 0; y < 128; y++) for (let x = 0; x < W; x++) {
    let c = pattern(kit, across(x), downTo(y), back);
    // Clear cloth round the crest and behind the number, so stripes don't run into them.
    const topped = kit.cut === 'yoke' || kit.cut === 'shoulders';
    if (back ? !topped && Math.abs(x - 63.5) < 50 && y > 13 && y < 91 : Math.hypot(x - 63.5, y - (who === 3 ? 45 : 53)) < (kit.cut === 'yoke' ? 36 : 39)) c = jersey;
    lay(x, y + (back ? 128 : 0), c);
  }
  // Sleeves: the shoulders' colour over the top, and stripes from the elbow down.
  const top = kit.cut === 'yoke' || kit.cut === 'shoulders' ? trim : jersey;
  for (let y = 0; y < 112; y++) for (let x = 0; x < W; x++) {
    const v = y / 112;
    const at = (v - 0.69) / 0.2;
    lay(x, y + 256, v < 0.2 ? (v > 0.185 && top !== jersey ? third : top) : at < 0 || at > 1 ? jersey : at < 0.2 || at > 0.8 ? third : trim);
  }

  /** Letters with an edge, middle at `x`, sewn on so that they stand a little off the cloth. */
  const stitched = (text: string, x: number, y: number, tall: number, squeeze: number, ink: string, edge: string, thick: number): void => {
    const sheet = words(text, tall, squeeze, thick);
    const [left, up] = [Math.round(x - sheet.w / 2), y - thick];
    sheet.dots.forEach((on, i) => {
      if (on) lay(left + (i % sheet.w), up + Math.floor(i / sheet.w), on === 1 ? ink : edge);
    });
  };
  const [ink, edge] = lettering(kit);
  const name = kit.players[who]!;
  const tallName = Math.min(12, Math.floor((12 * 88) / (span(name) * 0.95)));
  const plateY = 128 + 16;
  const nameWide = Math.ceil((span(name) * tallName * 0.95) / 12) + 8;
  for (let y = -3; y < tallName + 3; y++) for (let x = -nameWide / 2; x < nameWide / 2; x++) lay(Math.round(64 + x), plateY + y, jersey);
  stitched(name, 64, plateY, tallName, 0.95, ink, '', 0);
  // Numbers in two layers of twill.
  if (kit.cut === 'yoke' || kit.cut === 'shoulders') for (let y = 28; y < 91; y++) for (let x = 22; x < 106; x++) lay(x, y + 128, jersey);
  stitched(worn(kit, who), 64, 128 + 37, 50, 0.84, ink, edge, 2);
  stitched(worn(kit, who), 64, 256 + 33, 25, 0.9, ink, edge, 1);
  // The captain and an alternate wear a letter over the heart.
  const pale = bright(jersey) > 150;
  // It moves to the other side if a sash is in the way.
  if (who < 2) stitched(who ? 'A' : 'C', kit.cut === 'sash' ? 38 : 89, 7, 14, 0.95, pale ? '#101018' : '#ffffff', kit.cut === 'yoke' ? '' : third === jersey ? '' : third, 0);
  g.putImageData(image, 0, 0);

  // The crest, with a shadow under the edge of the patch.
  // A goalie's sits higher, clear of the fold in the lap.
  const crestY = who === 3 ? 15 : 23;
  const crest = logo(kit, 60, pale ? '#101018' : '#ffffff');
  g.globalAlpha = 0.35;
  g.drawImage(tinted(crest), 64 - crest.width / 2 + 1, crestY + 2);
  g.globalAlpha = 1;
  g.drawImage(crest, 64 - crest.width / 2, crestY);
  // A smaller one on the shoulder, for the teams with room there.
  if (top === jersey && kit.cut !== 'barber') {
    const small = logo(kit, 18, pale ? '#101018' : '#ffffff');
    g.drawImage(small, 64 - small.width / 2, 256 + 9);
  }

  // Last, the cloth itself: a fine mesh, seams, and a double row of stitches along every edge.
  const all = g.getImageData(0, 0, W, H);
  const pressed = (x: number, y: number): number => {
    const sleeve = y >= 256;
    const v = sleeve ? y - 256 : y & 127;
    let k = (x & 1) + (v & 1) === 0 ? 0.955 : 1;
    if (sleeve) {
      k *= line(v, 21, 1.6, 0.34) * line(v, 105, 1.4, 0.3) * line(v, 108, 1.2, 0.2);
      k *= line(Math.min(x, 127 - x), 0, 2, 0.3);
      // Creases inside the elbow.
      const inside = smooth(40, 60, Math.abs(x - 63.5));
      return k * (1 - 0.12 * inside * Math.max(0, Math.sin(v * 0.8)) * smooth(18, 4, Math.abs(v - 68)));
    }
    const d = Math.min(x, 127 - x);
    k *= line(d, 0, 2.4, 0.34) * line(v, 121, 1.2, 0.25) * line(v, 124, 1.2, 0.25);
    // From the armpits towards the middle, and up from the waist.
    k *= 1 - 0.13 * smooth(2.6, 0.6, Math.abs(v - 38 - d * 0.52)) * smooth(34, 8, d);
    k *= 1 - 0.1 * smooth(2.4, 0.6, Math.abs(v - 92 + d * 0.7)) * smooth(30, 6, d);
    k *= 1 + 0.08 * smooth(2.4, 0.6, Math.abs(v - 42 - d * 0.52)) * smooth(34, 8, d);
    return k;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const k = pressed(x, y);
    for (let c = 0; c < 3; c++) all.data[i + c]! *= k;
  }
  g.putImageData(all, 0, 0);
  return canvas;
}

/** A picture's outline, all in black. */
function tinted(from: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, g] = makeCanvas(from.width, from.height);
  g.drawImage(from, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#000000';
  g.fillRect(0, 0, from.width, from.height);
  return canvas;
}
