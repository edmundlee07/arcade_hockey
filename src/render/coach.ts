import { makeCanvas } from './text';

/**
 * The menus are a coach's board: a rink on a whiteboard, with every choice
 * written in marker on a strip of stick tape.
 */

/** Marker letters as strokes on a grid 4 wide and 6 tall, `|` between strokes. */
const HAND: Record<string, string> = {
  A: '0,6 1.1,3 2.1,0 3.1,3 4,6|.7,4 3.5,3.8', B: '.2,0 .2,6|.2,.1 2.4,0 3.3,.8 3.1,2.1 2,2.8 .3,2.9|2,2.8 3.6,3.6 3.7,4.9 2.6,5.9 .2,6',
  C: '3.7,1 2.8,.1 1.5,.1 .4,1.3 .1,3 .4,4.7 1.4,5.9 2.8,5.9 3.8,5', D: '.3,0 .2,6|.1,.1 2,.2 3.4,1.4 3.8,3 3.3,4.7 2,5.8 .2,6',
  E: '3.5,0 .3,.1 .2,6 3.7,5.9|.3,2.9 3,2.8', F: '3.6,0 .3,.1 .2,6|.3,2.9 3,2.8',
  G: '3.6,1 2.8,.1 1.4,.1 .4,1.3 .1,3 .4,4.8 1.4,5.9 2.8,5.8 3.7,4.8 3.7,3.4 2.2,3.4', H: '.2,0 .3,6|3.8,0 3.7,6|.3,3.1 3.7,2.9',
  I: '1,0 1,6', J: '3,0 3.1,4.4 2.5,5.7 1.3,6 .4,5.2', K: '.3,0 .2,6|3.6,.1 .3,3.4|1.4,2.6 3.8,6', L: '.4,0 .2,5.9 3.6,5.9',
  M: '.1,6 .5,0 2.3,3.7 4.1,0 4.5,6', N: '.2,6 .3,.1 3.6,5.9 3.7,0', O: '2,0 .7,.8 .1,2.6 .3,4.6 1.4,5.9 2.8,5.8 3.8,4.4 3.9,2.2 3.2,.6 1.9,0',
  P: '.3,6 .2,0 2.6,.1 3.6,1 3.4,2.6 2.3,3.3 .3,3.3', Q: '2,0 .7,.8 .1,2.6 .3,4.6 1.4,5.9 2.8,5.8 3.8,4.4 3.9,2.2 3.2,.6 1.9,0|2.4,4.2 4.2,6.4',
  R: '.3,6 .2,0 2.6,.1 3.5,1 3.2,2.5 2,3.1 .3,3.2|1.8,3.1 3.8,6', S: '3.5,.8 2.6,0 1.2,.1 .4,1 .7,2.2 2,2.9 3.4,3.7 3.6,5 2.5,6 1,5.9 .1,5',
  T: '0,.2 4,0|2,.1 1.9,6', U: '.2,0 .2,4.2 .9,5.7 2.1,6 3.3,5.4 3.8,4 3.8,0', V: '0,0 1.9,6 3.9,0', W: '0,0 1,6 2.4,2 3.7,6 4.7,0',
  X: '.1,.1 3.8,6|3.7,0 .1,6', Y: '0,0 1.9,2.9 3.9,0|1.9,2.9 1.7,6', Z: '.2,.2 3.7,.1 .1,5.9 3.9,5.8',
  0: '2,0 .7,.8 .1,2.6 .3,4.6 1.4,5.9 2.8,5.8 3.8,4.4 3.9,2.2 3.2,.6 1.9,0', 1: '.6,1.1 1.8,0 1.8,6', 2: '.3,1.2 1.3,.1 2.7,.1 3.5,1.2 3.1,2.7 .2,5.9 3.8,5.8',
  3: '.3,.6 1.7,0 3.1,.5 3.2,2 1.6,2.8 3.4,3.5 3.6,4.9 2.4,6 .2,5.4', 4: '2.9,6 3,0 .1,4 4,4', 5: '3.5,0 .7,.1 .4,2.6 2.2,2.3 3.6,3.4 3.5,5 2.3,6 .3,5.5',
  6: '3.2,.2 1.4,1 .3,3 .3,4.9 1.6,6 3.1,5.6 3.7,4.3 2.8,3 1.3,3 .4,4', 7: '.1,.1 3.8,0 1.4,6', 8: '2,2.8 .6,1.8 .8,.5 2,0 3.2,.6 3.2,1.8 2,2.8 .4,4 .5,5.4 2,6 3.4,5.4 3.5,4 2,2.8', 9: '3.5,2.4 2,3.2 .5,2.4 .5,.9 1.8,0 3.2,.5 3.5,2.2 2.6,6',
  '!': '.6,0 .5,4|.5,5.8 .5,6', '?': '.2,1 1.4,0 3,.3 3.2,1.6 1.8,3 1.7,4.1|1.7,5.8 1.7,6', '.': '.3,5.8 .4,6', ',': '.6,5.5 .1,6.8', '-': '.3,3.1 2.8,3',
  ':': '.4,2 .4,2.2|.4,5 .4,5.2', "'": '.5,0 .2,1.4', '/': '2.9,0 0,6', '&': '3.8,6 .8,1.7 1,.4 2.1,0 2.8,1 2.2,2.2 .3,4 .4,5.5 1.8,6 3.7,3.6', $: '3.5,1.2 2.2,.6 .7,1 .6,2.4 3.2,3.5 3.3,4.9 1.8,5.6 .3,4.8|2,-.4 1.9,6.4',
  '<': '4.4,3 .2,3|2,1 .1,3 2.1,5', '>': '0,3 4.2,3|2.4,1 4.3,3 2.3,5',
};
const letters = new Map<string, { wide: number; strokes: number[][] }>();
for (const [c, drawn] of Object.entries(HAND)) {
  const strokes = drawn.split('|').map((s) => s.split(/[ ,]/).map(Number));
  letters.set(c, { wide: Math.max(...strokes.flatMap((s) => s.filter((_, i) => i % 2 === 0))), strokes });
}

/** The same every time for the same place, so nothing on the board fidgets. */
const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};
const seedOf = (text: string): number => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

const GAP = 1.5;
const SPACE = 2;
/** How wide something comes out in marker, for letters `tall` high. */
export const handWidth = (text: string, tall: number): number => Math.ceil(([...text].reduce((n, c) => n + (letters.get(c)?.wide ?? SPACE) + GAP, -GAP) * tall) / 6);

type G = CanvasRenderingContext2D;
/** A felt tip pulled from one point to the next, dot by dot so the edges stay hard. */
function stroke(g: G, x0: number, y0: number, x1: number, y1: number, tip: number): void {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    g.fillRect(Math.round(x0 + (x1 - x0) * t - tip / 2), Math.round(y0 + (y1 - y0) * t - tip / 2), tip, tip);
  }
}

/** Writes in marker. `slope` is how far each dot across climbs. */
export function write(g: G, text: string, x: number, y: number, tall: number, color: string, { align = 0, slope = 0, tip = Math.max(tall < 9 ? 1 : 2, Math.round(tall / 7)) }: { align?: number; slope?: number; tip?: number } = {}): void {
  const k = tall / 6;
  const seed = seedOf(text);
  g.fillStyle = color;
  let at = x - handWidth(text, tall) * align;
  [...text].forEach((c, i) => {
    const letter = letters.get(c);
    if (letter) {
      // No two letters sit quite the same.
      const drop = (chance(seed + i) - 0.5) * k * 0.7 + (at - x) * slope;
      for (const s of letter.strokes) {
        for (let n = 0; n + 3 < s.length; n += 2) stroke(g, at + s[n]! * k, y + drop + s[n + 1]! * k, at + s[n + 2]! * k, y + drop + s[n + 3]! * k, tip);
      }
    }
    at += ((letter?.wide ?? SPACE) + GAP) * k;
  });
}

const done = new Map<string, HTMLCanvasElement>();
function kept(key: string, w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  const found = done.get(key);
  if (found) return found;
  if (done.size > 160) done.clear();
  const [c, g] = makeCanvas(w, h);
  draw(g);
  done.set(key, c);
  return c;
}

export const MARKER = { ink: '#1c2030', red: '#c8202c', blue: '#1c48b8', faint: '#5c6478' } as const;
const TAPES = {
  white: { cloth: '#f2ead6', weave: '#dcd2ba', edge: '#b4a88c', ink: MARKER.ink },
  black: { cloth: '#20222c', weave: '#343848', edge: '#08080e', ink: '#ffffff' },
} as const;
export type Tape = keyof typeof TAPES;

/** A torn strip of stick tape with something written on it. The canvas is 4 bigger each way than the strip. */
export function strip(text: string, w: number, h: number, tape: Tape = 'white', tall = 14): HTMLCanvasElement {
  [w, h] = [Math.round(w), Math.round(h)];
  return kept(`t${text}/${w}/${h}/${tape}/${tall}`, w + 4, h + 4, (g) => {
    const { cloth, weave, edge, ink } = TAPES[tape];
    const seed = seedOf(text);
    // Nobody tears off a straight one.
    const lift = Math.round((chance(seed) - 0.5) * 4);
    const slope = lift / w;
    const torn = (from: number, step: number) => Array.from({ length: h }, (_, i) => Math.floor(chance(seed + i * step + from) * 4));
    const [left, right] = [torn(0, 3), torn(90, 5)];
    const image = g.createImageData(w + 4, h + 4);
    const dots = new Uint32Array(image.data.buffer);
    // Stored back to front: see-through, blue, green, red.
    const flat = (hex: string) => ((255 << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;
    const [plain, thread, rim] = [cloth, weave, edge].map(flat) as [number, number, number];
    for (const shade of [true, false]) {
      for (let y = 0; y < h; y++) {
        for (let x = left[y]!; x < w - right[y]!; x++) {
          const at = (y + 2 + Math.round((x - w / 2) * slope)) * (w + 4) + x;
          if (shade) dots[at + 2 * (w + 4) + 2] = 0x66180a08;
          else dots[at] = y === h - 1 || x === w - right[y]! - 1 ? rim : (x % 3 === 0 && y % 2 === 0) || (y % 4 === 1 && (x + y) % 5 === 0) ? thread : plain;
        }
      }
    }
    g.putImageData(image, 0, 0);
    // Longer words are written smaller.
    tall = Math.min(tall, Math.floor((tall * (w - 16)) / Math.max(1, handWidth(text, tall))));
    write(g, text, w / 2, 2 + (h - tall) / 2, tall, ink, { align: 0.5, slope });
  });
}

/** The whiteboard itself, `w` by `h` inside a metal frame that goes 5 further out all round. */
export function whiteboard(w: number, h: number): HTMLCanvasElement {
  [w, h] = [Math.round(w), Math.round(h)];
  const F = 5;
  return kept(`b${w}/${h}`, w + F * 2 + 3, h + F * 2 + 3, (g) => {
    const box = (color: string, x: number, y: number, bw: number, bh: number) => {
      g.fillStyle = color;
      g.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(bh));
    };
    const [W, H] = [w + F * 2, h + F * 2];
    box('rgba(4, 6, 16, 0.5)', 3, 3, W, H);
    box('#0c0e18', 0, 0, W, H);
    box('#a4acb8', 1, 1, W - 2, H - 2);
    box('#e4e8f0', 1, 1, W - 2, 1);
    box('#e4e8f0', 1, 1, 1, H - 2);
    box('#6c7484', 1, H - 2, W - 2, 1);
    box('#6c7484', W - 2, 1, 1, H - 2);
    box('#4c5464', F - 1, F - 1, w + 2, h + 2);
    g.save();
    g.beginPath();
    g.rect(F, F, w, h);
    g.clip();
    g.translate(F, F);
    box('#e8eef4', 0, 0, w, h);
    // The rink printed on it: long side up on a tall board, across on a wide one.
    const tall = h > w;
    const [long, short] = tall ? [h, w] : [w, h];
    const bar = (at: number, thick: number, color: string) => (tall ? box(color, 0, at * long - thick / 2, w, thick) : box(color, at * long - thick / 2, 0, thick, h));
    const ring = (a: number, b: number, r: number, color: string) => {
      const [cx, cy] = tall ? [b * short, a * long] : [a * long, b * short];
      g.fillStyle = color;
      for (let i = 0; i < r * 7; i++) g.fillRect(Math.round(cx + Math.cos(i / r) * r), Math.round(cy + Math.sin(i / r) * r), 1, 1);
      g.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3);
    };
    const [red, blue] = ['#f0c4cc', '#bccdee'];
    bar(0.5, 3, red);
    bar(0.35, 3, blue);
    bar(0.65, 3, blue);
    bar(0.07, 1, red);
    bar(0.93, 1, red);
    ring(0.5, 0.5, short * 0.2, blue);
    for (const a of [0.2, 0.8]) for (const b of [0.24, 0.76]) ring(a, b, short * 0.15, red);
    // What the last game plan left behind.
    for (let k = 0; k < 3; k++) {
      const [x, y] = [chance(w + k) * w * 0.7, chance(h + k * 7) * h];
      for (let i = 0; i < 26; i++) box('rgba(120, 140, 176, 0.13)', x + i * 2 + chance(i + k) * 8, y + Math.sin(i * 0.7) * 5, 7, 3);
    }
    // A shine across one corner.
    for (let i = 0; i < 34; i++) box('rgba(255, 255, 255, 0.5)', w * 0.72 + i, 60 - i * 2, 9, 2);
    g.restore();
    for (const [x, y] of [[0, 0], [W - 9, 0], [0, H - 9], [W - 9, H - 9]] as const) {
      box('#0c0e18', x, y, 9, 9);
      box('#38404e', x + 1, y + 1, 7, 7);
      box('#8c94a4', x + 3, y + 3, 2, 2);
    }
  });
}

/** An X, an O or an arrow, as a play is drawn up. */
export function doodle(g: G, kind: 'x' | 'o', x: number, y: number, size: number): void {
  g.fillStyle = kind === 'x' ? MARKER.red : MARKER.blue;
  if (kind === 'x') {
    stroke(g, x - size, y - size, x + size, y + size - 1, 2);
    stroke(g, x + size, y - size + 1, x - size, y + size, 2);
    return;
  }
  for (let i = 0; i <= 20; i++) {
    const [a, b] = [(i / 20) * 6.6 - 1, ((i + 1) / 20) * 6.6 - 1];
    stroke(g, x + Math.cos(a) * size, y + Math.sin(a) * size, x + Math.cos(b) * size, y + Math.sin(b) * size, 2);
  }
}

/** A dashed pass or a solid skate, with a head on it. */
export function route(g: G, points: readonly number[], color: string, dashed: boolean): void {
  g.fillStyle = color;
  let run = 0;
  let [dx, dy] = [0, 0];
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [x0, y0, x1, y1] = [points[i]!, points[i + 1]!, points[i + 2]!, points[i + 3]!];
    const long = Math.hypot(x1 - x0, y1 - y0) || 1;
    [dx, dy] = [(x1 - x0) / long, (y1 - y0) / long];
    for (let t = 0; t < long; t++, run++) if (!dashed || run % 9 < 5) g.fillRect(Math.round(x0 + dx * t), Math.round(y0 + dy * t), 2, 2);
  }
  const [x, y] = [points[points.length - 2]!, points[points.length - 1]!];
  for (const turn of [2.5, -2.5]) stroke(g, x, y, x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * 6, y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * 6, 2);
}

/** The puck that sits by your pick, seen from a little above. */
export function puckAt(g: G, x: number, y: number): void {
  const rows = [[4, 8], [2, 12], [1, 14], [0, 16], [0, 16], [0, 16], [0, 16], [1, 14], [2, 12], [4, 8]] as const;
  [x, y] = [Math.round(x) - 8, Math.round(y) - 5];
  g.fillStyle = 'rgba(8, 10, 24, 0.35)';
  g.fillRect(x + 2, y + 6, 17, 6);
  rows.forEach(([from, long], i) => {
    g.fillStyle = i < 6 ? '#3c404c' : i % 2 ? '#0c0c12' : '#1c1e28';
    g.fillRect(x + from, y + i, long, 1);
  });
  g.fillStyle = '#6c7280';
  g.fillRect(x + 4, y, 8, 1);
  g.fillRect(x + 2, y + 1, 3, 1);
}
