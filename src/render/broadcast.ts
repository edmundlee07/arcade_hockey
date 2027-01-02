import { LEAN } from './lettering';
import { B, PANEL, rgb, veil } from './palette';
import { makeCanvas } from './text';
import { nothing, spare } from './slowly';

/**
 * The parts that every screen is put together from, in the style of a hockey
 * broadcast: slanted slabs, boards, meters and small icons. Each picture is
 * worked out a dot at a time, once, and then kept.
 */

type G = CanvasRenderingContext2D;

/** Lighter above 0, darker below. */
export const shade = (hex: string, by: number): string => {
  const to = by > 0 ? 255 : 0;
  return `#${rgb(hex).map((v) => Math.round(v + (to - v) * Math.abs(by)).toString(16).padStart(2, '0')).join('')}`;
};
const bright = (hex: string): number => {
  const [r, g, b] = rgb(hex);
  return (r! * 0.3 + g! * 0.59 + b! * 0.11) / 255;
};

const done = new Map<string, HTMLCanvasElement>();
/** Paints a picture from what `dot` says each dot is: a colour, with two more digits if it can be seen through, or nothing. */
function paint(key: string, w: number, h: number, make: () => (x: number, y: number) => string): HTMLCanvasElement {
  const found = done.get(key);
  if (found) return found;
  if (!spare()) return nothing();
  if (done.size > 240) done.clear();
  const [canvas, g] = makeCanvas(w, h);
  const image = g.createImageData(canvas.width, canvas.height);
  const parts = new Map<string, readonly number[]>();
  const dot = make();
  for (let y = 0, at = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, at += 4) {
      const color = dot(x, y);
      if (!color) continue;
      let part = parts.get(color);
      if (!part) parts.set(color, (part = [...rgb(color), color.length > 7 ? parseInt(color.slice(7), 16) : 255]));
      image.data.set(part, at);
    }
  }
  g.putImageData(image, 0, 0);
  done.set(key, canvas);
  return canvas;
}

const SHADOW = PANEL.shadow;

/** The bands a face is painted in, mixed where they meet: light at the top, dark at the foot. */
function bands(face: string): (part: number, odd: boolean) => string {
  const all = [shade(face, 0.16), face, shade(face, -0.22)];
  return (part, odd) => all[part + (odd ? 0.05 : -0.05) < 0.4 ? 0 : part + (odd ? 0.05 : -0.05) < 0.8 ? 1 : 2]!;
}

/** How far the top of a slab this tall is ahead of its foot. */
export const lean = (h: number): number => Math.round((h - 1) * LEAN);

/**
 * A slanted slab, `w` along its foot. It has a raised edge, a tab in another
 * colour at the front with a second stripe behind, fine lines that come in
 * towards the end, and a stripe to finish it.
 */
export function slab(g: G, x: number, y: number, w: number, h: number, face: string, tab = ''): void {
  [w, h] = [Math.round(w), Math.round(h)];
  const drop = h > 14 ? 3 : 0;
  g.drawImage(paint(`slab${w}x${h}${face}${tab}`, w + lean(h) + drop, h + drop, () => {
    const tone = bands(face);
    const cap = tab ? bands(tab) : tone;
    const front = tab ? Math.max(4, Math.round(h * 0.26)) : 0;
    const light = bright(face) > 0.6;
    const [top, foot, side] = [shade(face, light ? 1 : 0.42), shade(face, light ? -0.3 : -0.5), shade(face, light ? 0.8 : 0.24)];
    const fine = shade(face, light ? -0.09 : 0.1);
    const tick = tab || shade(face, light ? -0.3 : 0.34);
    const inside = (px: number, py: number) => {
      const u = px - Math.round((h - 1 - py) * LEAN);
      return py >= 0 && py < h && u >= 0 && u < w ? u : -1;
    };
    return (px, py) => {
      const u = inside(px, py);
      if (u < 0) return drop && inside(px - drop, py - drop) >= 0 ? SHADOW : '';
      if (h > 10 && (u === 0 || u === w - 1 || py === 0 || py === h - 1)) return B.ink;
      const odd = (px + py) % 2 === 1;
      const part = py / h;
      if (u < front) return py === 1 ? shade(tab, 0.5) : u === 1 ? shade(tab, 0.3) : cap(part, odd);
      if (front && u === front) return B.ink;
      if (py === 1) return top;
      if (py === h - 2) return foot;
      if (u === 1) return side;
      if (front && h > 18 && (u === front + 2 || u === front + 3)) return tab;
      if (w > 110 && h > 20) {
        if (u === w - 4 || u === w - 5) return tick;
        if (u === w - 7) return fine;
        // One line in four, more of them further along.
        if (u % 4 === 0 && odd && u > w * (0.42 + ((u / 4) % 5) * 0.09)) return fine;
      }
      return tone(part, odd);
    };
  }), Math.round(x), Math.round(y));
}

/** A straight glossy block, with a raised edge and fine lines coming in towards the end. */
export function block(g: G, x: number, y: number, w: number, h: number, face: string): void {
  [w, h] = [Math.round(w), Math.round(h)];
  g.drawImage(paint(`block${w}x${h}${face}`, w, h, () => {
    const tone = bands(face);
    const [top, foot, side, fine] = [shade(face, 0.45), shade(face, -0.45), shade(face, 0.22), shade(face, 0.1)];
    return (px, py) => {
      if (py === 0) return top;
      if (py === h - 1) return foot;
      if (px === 0) return side;
      if (px === w - 1) return foot;
      const odd = (px + py) % 2 === 1;
      if (w > 60 && px % 4 === 0 && odd && px > w * (0.3 + ((px / 4) % 5) * 0.1)) return fine;
      return tone(py / h, odd);
    };
  }), Math.round(x), Math.round(y));
}

/**
 * A board to write on, with two corners cut off and a faint grid. The first `head` rows are a lighter heading over a line.
 */
export function board(g: G, x: number, y: number, w: number, h: number, head = 0, accent: string = B.red): void {
  [w, h, head] = [Math.round(w), Math.round(h), Math.round(head)];
  const cut = 7;
  g.drawImage(paint(`board${w}x${h}x${head}${accent}`, w + 4, h + 4, () => {
    const inside = (px: number, py: number, by = 0) => px >= by && py >= by && px < w - by && py < h - by
      && px + py >= cut + by && w - 1 - px + (h - 1 - py) >= cut + by;
    const tone = bands(PANEL.head);
    return (px, py) => {
      if (!inside(px, py)) return inside(px - 4, py - 4) ? SHADOW : '';
      if (!inside(px, py, 1)) return B.ink;
      const odd = (px + py) % 2 === 1;
      if (!inside(px, py, 2)) return py < h / 2 ? PANEL.rimTop : B.blue;
      if (!inside(px, py, 3)) return B.ink;
      if (head && py < head) return tone(py / head, odd);
      if (head && py < head + 2) return accent;
      if (head && py === head + 2) return shade(accent, -0.55);
      if (px % 6 === 3 && py % 6 === 3) return PANEL.dot;
      return (py - head) / h + (odd ? 0.06 : -0.06) < 0.3 ? PANEL.top : PANEL.foot;
    };
  }), Math.round(x), Math.round(y));
}

/** Goes around the board that is picked: white and then red, with the same two corners cut off. */
export function frame(g: G, x: number, y: number, w: number, h: number): void {
  const by = 4;
  g.drawImage(paint(`frame${w}x${h}`, w + by * 2, h + by * 2, () => {
    const inside = (px: number, py: number, out: number) => {
      const [u, v] = [px - by + out, py - by + out];
      const [wide, high, cut] = [w + out * 2, h + out * 2, 7 + Math.round(out * 0.6)];
      return u >= 0 && v >= 0 && u < wide && v < high && u + v >= cut && wide - 1 - u + (high - 1 - v) >= cut;
    };
    return (px, py) => (!inside(px, py, 4) || inside(px, py, 0) ? '' : inside(px, py, 2) ? B.white : B.red);
  }), Math.round(x) - by, Math.round(y) - by);
}

/** A small box for a line or two of text, with a stripe down its front. */
export function tile(g: G, x: number, y: number, w: number, h: number, accent: string = B.red): void {
  [w, h] = [Math.round(w), Math.round(h)];
  g.drawImage(paint(`tile${w}x${h}${accent}`, w + 7, h + 7, () => (px, py) => {
    const [u, v] = [px - 2, py - 2];
    if (u < -2 || v < -2 || u >= w + 2 || v >= h + 2) return px >= 3 && py >= 3 ? SHADOW : '';
    if (u < -1 || v < -1 || u >= w + 1 || v >= h + 1) return B.ink;
    if (u < 2) return v < h * 0.45 ? shade(accent, 0.2) : accent;
    if (u === 2) return B.ink;
    if (v === -1) return B.haze;
    if (u === w || v === h) return PANEL.tileRim;
    const odd = (px + py) % 2 === 1;
    if (h > 20 && u % 6 === 3 && v % 6 === 3) return PANEL.tileDot;
    return v / h + (odd ? 0.08 : -0.08) < 0.4 ? PANEL.tile : B.navy;
  }), Math.round(x) - 2, Math.round(y) - 2);
}

/** A row of five slanted cells, filled from the near end. `way` is -1 to count to the left. */
export function meter(g: G, x: number, y: number, points: number, way: 1 | -1, cell = 15, tall = 9, color: string = B.gold): void {
  for (let i = 0; i < 5; i++) {
    const on = i < points;
    const left = Math.round(way > 0 ? x + i * cell : x - (i + 1) * cell + 2);
    g.drawImage(paint(`cell${cell}x${tall}${on ? color : ''}`, cell + lean(tall), tall, () => {
      const tone = bands(on ? color : PANEL.plain);
      return (px, py) => {
        const u = px - Math.round((tall - 1 - py) * LEAN);
        if (u < 0 || u >= cell - 2) return '';
        if (py === 0) return shade(on ? color : PANEL.plain, on ? 0.6 : 0.2);
        return py === tall - 1 ? shade(on ? color : PANEL.plain, -0.45) : tone(py / tall, (px + py) % 2 === 1);
      };
    }), left, Math.round(y));
  }
}

/** Little arrows running along, one lit after another. Still if `t` is. */
export function chevrons(g: G, x: number, y: number, t: number, color: string, dim: string): void {
  const lit = Math.floor(t * 6) % 5;
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i === lit ? color : dim;
    for (let j = 0; j < 7; j++) g.fillRect(Math.round(x) + i * 6 + (j < 4 ? j : 6 - j), Math.round(y) + j, 2, 1);
  }
}

/** 13 by 13 dots. # is the main colour and o the other one. */
const ICONS = {
  cup: '.###########.|##.#######.##|#..#######..#|##.#######.##|.###########.|...#######...|....#####....|.....###.....|......#......|......#......|....#####....|...ooooooo...|...ooooooo...',
  sticks: '#...........#|##.........##|.##.......##.|..##.....##..|...##...##...|....##.##....|.....###.....|....##.##....|...##...##...|..##.....##..|.##..ooo..##.|####.ooo.####|###..ooo..###',
  net: 'ooooooooooooo|o.#.#.#.#.#.o|o#.#.#.#.#.#o|o.#.#.#.#.#.o|o#.#.#.#.#.#o|o.#.#.#.#.#.o|o#.#.#.#.#.#o|o.#.#.#.#.#.o|o###########o|.............|.....###.....|....#####....|.....###.....',
  cone: '......#......|.....###.....|.....###.....|....ooooo....|....ooooo....|...#######...|...#######...|..ooooooooo..|..ooooooooo..|.###########.|.###########.|.............|#############',
  keys: '....#####....|....#...#....|....#.o.#....|....#...#....|....#####....|.............|#############|#...#...#...#|#.o.#.o.#.o.#|#...#...#...#|#############|.............|.............',
  hush: '......#......|.....##......|....###.o....|...####..o...|#######..o...|#######..o...|#######..o...|#######..o...|#######..o...|...####..o...|....###.o....|.....##......|......#......',
  mute: '......#......|.....##......|....###......|...####......|#######.o...o|#######..o.o.|#######...o..|#######..o.o.|#######.o...o|...####......|....###......|.....##......|......#......',
  sound: '......#......|.....##...o..|....###.o..o.|...####..o..o|#######..o..o|#######..o..o|#######..o..o|#######..o..o|#######..o..o|...####..o..o|....###.o..o.|.....##...o..|......#......',
  play: '..##.........|..####.......|..######.....|..########...|..#########..|..###########|..###########|..###########|..#########..|..########...|..######.....|..####.......|..##.........',
  again: '....#####..o.|..#######.oo.|.###...##ooo.|.##.....oooo.|##.....ooooo.|##...........|##.........##|##.........##|##.........##|.##.......##.|.###.....###.|..#########..|....#####....',
  home: '......#......|.....###.....|....#####....|...###.###...|..###...###..|.###..o..###.|###..ooo..###|.##..ooo..##.|.##.......##.|.##..ooo..##.|.##..ooo..##.|.##..ooo..##.|.###########.',
  shirt: '...##...##...|.#####.#####.|#############|#############|###.#####.###|##..#####..##|##..ooooo..##|oo..ooooo..oo|....#####....|....#####....|....ooooo....|....ooooo....|....#####....',
  lock: '....#####....|...##...##...|..##.....##..|..##.....##..|..##.....##..|.###########.|.###########.|.####ooo####.|.####ooo####.|.#####o#####.|.#####o#####.|.###########.|.###########.',
  puck: '.............|.............|....#####....|..##ooooo##..|.#ooooooooo#.|#ooooooooooo#|##ooooooooo##|####ooooo####|#############|#############|.###########.|...#######...|.............',
  back: '.............|.....#.......|....##.......|...###.......|..#########..|.###########.|..#########..|...###....##.|....##....##.|.....#...###.|......#####..|......####...|.............',
  level: '.............|..........###|..........###|..........###|......###.###|......###.###|......###.###|..###.###.###|..###.###.###|..###.###.###|..###.###.###|.............|ooooooooooooo',
  arena: '.............|...#######...|.####ooo####.|###ooooooo###|##ooooooooo##|###ooooooo###|#.###ooo###.#|#...#####...#|#.#.......#.#|#.#.##.##.#.#|.##.##.##.##.|..#.##.##.#..|.....#.#.....',
} as const;
export type Icon = keyof typeof ICONS;

export function icon(g: G, name: Icon, x: number, y: number, main: string, other: string, size = 1): void {
  g.drawImage(paint(`icon${name}${main}${other}${size}`, 13 * size, 13 * size, () => {
    const rows = ICONS[name].split('|');
    return (px, py) => {
      const dot = rows[Math.floor(py / size)]![Math.floor(px / size)];
      return dot === '#' ? main : dot === 'o' ? other : '';
    };
  }), Math.round(x), Math.round(y));
}

/** Which one goes with a line of a menu. */
const MATCHING: readonly (readonly [string, Icon])[] = [
  ['CUP', 'cup'], ['QUICK', 'sticks'], ['FACE', 'sticks'], ['2 PL', 'sticks'], ['SHOOTOUT', 'net'], ['PRACTICE', 'cone'], ['CONTROLS', 'keys'], ['RESET', 'keys'],
  ['SOUND', 'sound'], ['KEEP', 'play'], ['START', 'again'], ['REMATCH', 'again'], ['MAIN', 'home'], ['CHANGE', 'shirt'], ['PICK J', 'shirt'],
  ['PICK YOUR T', 'shirt'], ['PICK YOUR J', 'shirt'], ['PICK YOUR R', 'arena'], ['BACK', 'back'], ['DIFFICULTY', 'level'], ['WEAR', 'shirt'], ['LATER', 'back'],
];
export const iconFor = (text: string): Icon | null => MATCHING.find(([start]) => text.startsWith(start))?.[1] ?? null;

/** Darkens one side in steps, thinning out in a checkered pattern. `reach` is how far it goes. */
export function dusk(g: G, w: number, h: number, reach: number, from: 'left' | 'foot'): void {
  const steps = 14;
  const each = Math.ceil(reach / steps);
  for (let i = 0; i < steps; i++) {
    g.fillStyle = veil(+(0.94 * (1 - i / steps) ** 1.3).toFixed(3));
    if (from === 'left') g.fillRect(i * each, 0, each, h);
    else g.fillRect(0, h - (i + 1) * each, w, each);
  }
}

/** A band right across, for tickers and rows of buttons, with a lit line along the top. */
export function strip(g: G, y: number, w: number, h: number): void {
  const row = (at: number, tall: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(0, Math.round(y) + at, w, tall);
  };
  row(0, h, B.navy);
  row(0, Math.round(h * 0.4), PANEL.strip);
  row(-1, 1, B.ink);
  row(0, 2, B.red);
  row(2, 1, PANEL.stripRed);
  row(3, 1, PANEL.stripLine);
}
