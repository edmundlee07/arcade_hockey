import type { Kit } from '../data/teams';
import { makeCanvas } from './text';

/**
 * Badges are shapes on a 32 by 32 square, painted in order, so the same drawing
 * works at every size. Colour first, then a circle or oval (centre, radii) or
 * the corners of an outline. `cut` makes a hole. `fine` parts are left out when
 * small.
 */
type Part = { color: string; oval?: readonly [number, number, number, number?]; line?: readonly number[]; gear?: true; fine?: true };

const oval = (color: string, x: number, y: number, rx: number, ry?: number): Part => ({ color, oval: [x, y, rx, ry] });
const line = (color: string, ...at: number[]): Part => ({ color, line: at });
const box = (color: string, x0: number, y0: number, x1: number, y1: number): Part => line(color, x0, y0, x1, y0, x1, y1, x0, y1);
const fine = (part: Part): Part => ({ ...part, fine: true });
/** The same shape on the other side of the middle. */
const flip = (part: Part): Part => part.oval
  ? { ...part, oval: [32 - part.oval[0], part.oval[1], part.oval[2], part.oval[3]] }
  : { ...part, line: part.line!.map((v, i) => (i % 2 ? v : 32 - v)) };
const pair = (part: Part): Part[] => [part, flip(part)];

const GOLD = '#f8b818';
const INK = '#14141c';
const WHITE = '#ffffff';

const BADGES: Record<string, readonly Part[]> = {
  // A ship's lantern.
  LANTERNS: [
    oval(GOLD, 16, 5, 4.6), oval('cut', 16, 5.4, 2.4),
    line(GOLD, 16, 5.5, 26, 12.5, 6, 12.5),
    line(INK, 8.5, 12.5, 23.5, 12.5, 26, 26, 6, 26),
    line('#fff0a0', 10.8, 13.6, 21.2, 13.6, 23, 24.8, 9, 24.8),
    line('#f87818', 16.5, 13.8, 20.4, 20, 18.8, 24.8, 13.2, 24.8, 11.6, 20.2, 14.6, 18.4),
    fine(line('#f8d838', 16, 18.6, 18.2, 21.8, 17.2, 24.8, 14.6, 24.8, 13.8, 21.8)),
    ...pair(fine(line(INK, 12.4, 13.4, 13.3, 13.4, 11.9, 25, 10.8, 25))),
    line(GOLD, 6, 25.6, 26, 25.6, 28.5, 30.6, 3.5, 30.6),
    fine(box('#a87404', 5, 28.6, 27, 30.6)),
  ],
  // A twister, with the puck it has just thrown out.
  CYCLONES: [
    line(INK, 1, 4.5, 31, 4.5, 26, 14, 21.5, 20, 19, 27, 13, 31, 12, 25, 9, 18, 5.5, 11.5),
    oval('#d81830', 16, 5.6, 15, 4.2), oval(INK, 16, 5, 10, 1.7), fine(oval('#f05060', 9, 7.6, 4, 0.8)),
    oval(WHITE, 17, 12.4, 10.6, 2.9), fine(oval('#b8bcc8', 20, 13.9, 6.6, 1.1)),
    oval('#d81830', 14.4, 18.2, 7.4, 2.5), fine(oval('#f05060', 11.4, 18.6, 2.6, 0.7)),
    oval(WHITE, 16.6, 23, 4.7, 2), oval('#d81830', 14.6, 27.2, 3, 1.8),
    oval(INK, 26, 25.4, 4.4, 2.2), fine(box(INK, 21.6, 25.4, 30.4, 28)), fine(oval(INK, 26, 28, 4.4, 2.2)), fine(oval('#585c6c', 26, 25, 3.2, 1.2)),
  ],
  // A cog with a bolt of power through it.
  GEARS: [
    { color: '#e01828', gear: true }, oval(WHITE, 16, 16, 9.6), oval('#e01828', 16, 16, 8.2),
    line(WHITE, 19.8, 5.6, 8.6, 18, 14.4, 18, 11.8, 27, 23.6, 13.8, 17.4, 13.8),
    fine(line('#d0d4dc', 14.4, 18, 11.8, 27, 23.6, 13.8, 21, 13.8, 14.6, 21.4, 16, 17)),
  ],
  // A snowy owl.
  OWLS: [
    line('#d01830', 3, 20, 29, 20, 26, 28, 16, 31.4, 6, 28),
    line('#2848b8', 6, 27, 16, 30, 26, 27, 25, 29, 16, 32, 7, 29),
    line(WHITE, 2.6, 2.5, 10, 4.6, 22, 4.6, 29.4, 2.5, 30, 14, 27.4, 21.5, 21, 26.6, 16, 28, 11, 26.6, 4.6, 21.5, 2, 14),
    ...pair(oval('#c4d0ec', 9.8, 14.6, 6.9)), ...pair(oval(GOLD, 10.2, 14.4, 5)), ...pair(oval(INK, 11, 14.6, 2.7)), ...pair(fine(oval(WHITE, 10.1, 13.4, 0.9))),
    ...pair(line('#2848b8', 2.6, 5, 16, 13.4, 16, 9.4, 9, 6.2)),
    line(INK, 16, 15.6, 19, 19.4, 16, 25, 13, 19.4), fine(line('#505468', 16, 15.6, 16, 25, 13, 19.4)),
    ...pair(fine(oval('#98a8d0', 8.6, 23, 1.1, 0.7))), ...pair(fine(oval('#98a8d0', 11.8, 24.8, 1.1, 0.7))),
  ],
  // The front of an underground train.
  EXPRESS: [
    line(INK, 5, 26, 27, 26, 31, 31.4, 1, 31.4), ...pair(fine(line('#8890a0', 9, 26.6, 11, 26.6, 9.6, 30.6, 7, 30.6))), fine(box('#8890a0', 15, 26.6, 17, 30.6)),
    line('#1c4cc8', 8, 1, 24, 1, 28.6, 6, 28.6, 27, 3.4, 27, 3.4, 6),
    fine(line('#4c7cf0', 8, 1, 24, 1, 25.8, 3, 6.2, 3)),
    box(INK, 9.6, 3.6, 22.4, 7.4), box(GOLD, 10.8, 4.4, 21.2, 6.6),
    ...pair(line('#d0ecfc', 6, 9.4, 14.8, 9.4, 14.8, 17, 5.4, 17)), ...pair(fine(line(WHITE, 8, 9.4, 11, 9.4, 8, 17, 5.4, 17, 5.4, 16))),
    box('#e02838', 3.4, 18.6, 28.6, 21.6), fine(box(WHITE, 3.4, 21.6, 28.6, 22.4)),
    ...pair(oval(GOLD, 8, 24.4, 1.9)), ...pair(fine(oval('#fff8d0', 7.7, 24, 0.9))),
  ],
  // A tall tower over the lake at night.
  TOWERS: [
    oval(WHITE, 16, 16, 15.8), oval('#14389c', 16, 16, 14.2),
    fine(oval('#e8ecf8', 7.6, 9.4, 2.4)), fine(oval('#14389c', 8.8, 8.6, 2.2)),
    box('#6c98e0', 4.6, 19, 8.4, 25), box('#4c78cc', 8.4, 16, 11.4, 26), box('#6c98e0', 20.6, 17.6, 24, 26), box('#4c78cc', 24, 20.4, 27.6, 25),
    line(WHITE, 15.4, 0.6, 16.6, 0.6, 17.2, 9, 14.8, 9), line(WHITE, 14.4, 12, 17.6, 12, 20, 27, 12, 27),
    oval(WHITE, 16, 11.6, 6.4, 2.6), fine(box('#14389c', 11, 11.4, 21, 12.2)), oval(WHITE, 16, 8.6, 2.6, 1.4),
    line('#c8dcf8', 3.6, 24.6, 28.4, 24.6, 24, 29.4, 16, 31, 8, 29.4), fine(box('#6c98e0', 9, 27, 15, 28)), fine(box('#6c98e0', 17, 28.6, 23, 29.4)),
  ],
  // The league's own mark: crossed sticks and a puck on a shield.
  LEAGUE: [
    line('#c8ccd8', 2, 3, 16, 0.6, 30, 3, 29, 20, 16, 31.6, 3, 20), line('#20242c', 4, 4.8, 16, 2.6, 28, 4.8, 27, 19, 16, 29.2, 5, 19),
    ...pair(line(GOLD, 7, 6, 9.6, 6, 21, 21, 25.4, 21, 25.4, 23.4, 19.4, 23.4)),
    oval(WHITE, 16, 25.4, 3.6, 1.6),
  ],
};

function covers(p: Part, x: number, y: number): boolean {
  if (p.oval) {
    const [cx, cy, rx, ry = rx] = p.oval;
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  }
  if (p.gear) {
    // Eight square teeth.
    const turn = Math.abs(((Math.atan2(y - 16, x - 16) / (Math.PI / 4) + 8.5) % 1) - 0.5);
    return Math.hypot(x - 16, y - 16) < (turn < 0.24 ? 15.6 : 12);
  }
  const at = p.line!;
  let odd = false;
  for (let i = 0, j = at.length - 2; i < at.length; j = i, i += 2) {
    const [x0, y0, x1, y1] = [at[i]!, at[i + 1]!, at[j]!, at[j + 1]!];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
  }
  return odd;
}

const done = new Map<string, HTMLCanvasElement>();

/** A badge `size` dots across, in flat colours. `edge` is an outline one dot wide outside that. */
export function logo(of: Kit | null, size: number, edge = '#08080c'): HTMLCanvasElement {
  const name = of?.name ?? 'LEAGUE';
  const key = `${name}${size}${edge}`;
  const found = done.get(key);
  if (found) return found;
  const parts = BADGES[name]!.filter((p) => !p.fine || size >= 26);
  const wide = size + 2;
  const dots: string[] = new Array(wide * wide).fill('');
  // Each dot takes the colour that covers most of it.
  const tries = [0.125, 0.375, 0.625, 0.875];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const votes = new Map<string, number>();
      for (const v of tries) {
        for (const u of tries) {
          const [x, y] = [((i + u) * 32) / size, ((j + v) * 32) / size];
          let color = '';
          for (const p of parts) if (covers(p, x, y)) color = p.color === 'cut' ? '' : p.color;
          votes.set(color, (votes.get(color) ?? 0) + 1);
        }
      }
      dots[(j + 1) * wide + i + 1] = [...votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    }
  }
  const [canvas, g] = makeCanvas(wide, wide);
  for (let j = 0; j < wide; j++) {
    for (let i = 0; i < wide; i++) {
      const beside = () => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => i + a! >= 0 && i + a! < wide && dots[(j + b!) * wide + i + a!]);
      const color = dots[j * wide + i] || (edge && beside() ? edge : '');
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(i, j, 1, 1);
    }
  }
  done.set(key, canvas);
  return canvas;
}
