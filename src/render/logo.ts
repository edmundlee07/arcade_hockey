import type { Kit } from '../data/teams';
import { makeCanvas } from './text';
import { nothing, spare } from './slowly';

/**
 * Badges are shapes on a 32 by 32 square, painted in order, so the same drawing
 * works at every size. Colour first, then a circle or oval (centre, radii) or
 * the corners of an outline. `fine` parts are left out when
 * small.
 */
type Part = { color: string; oval?: readonly [number, number, number, number?]; line?: readonly number[]; fine?: true };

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
  // A pirate captain's skull over crossed sticks.
  PRIVATEERS: [
    ...pair(line(GOLD, 1, 8, 3.8, 6.4, 25.4, 27, 31, 25.6, 31.6, 28.6, 24.6, 31)),
    oval(WHITE, 16, 17.4, 9.4, 8.6), line(WHITE, 10.6, 22, 21.4, 22, 20.8, 30, 11.2, 30), ...pair(fine(oval('#c8ccd8', 8.6, 20.4, 1.8, 2.4))),
    oval(INK, 20.2, 18.4, 3.1), fine(oval(GOLD, 20.4, 18.2, 1.2)), line(INK, 7, 14, 9.4, 13.6, 15.4, 17.4, 14.6, 21.4, 10, 21.8, 8.2, 18.6, 6.6, 17),
    line(INK, 16, 20.6, 17.8, 24, 14.2, 24),
    line(INK, 11.4, 25.8, 20.6, 25.8, 20.6, 26.6, 11.4, 26.6), ...pair(fine(box(INK, 13, 25.4, 13.8, 30))), fine(box(INK, 15.6, 25.4, 16.4, 30)),
    line(INK, 1, 12.6, 5, 8, 9, 7.4, 11, 2.4, 16, 0.6, 21, 2.4, 23, 7.4, 27, 8, 31, 12.6, 24, 14.4, 16, 12.4, 8, 14.4),
    line(GOLD, 1, 12.6, 8, 11.2, 16, 9.4, 24, 11.2, 31, 12.6, 24, 14.4, 16, 12.4, 8, 14.4), fine(oval(WHITE, 16, 6, 2.4)), fine(oval(INK, 16, 6, 1.2)),
  ],
  // A guard dog in a studded collar.
  HOUNDS: [
    line(INK, 7, 25, 25, 25, 27, 30, 16, 32, 5, 30), ...pair(fine(oval(GOLD, 9.4, 28.4, 1.2))), ...pair(fine(oval(GOLD, 13.8, 29.4, 1.2))),
    line('#d81830', 8, 3.4, 24, 3.4, 27.6, 11, 25, 20, 21, 26.6, 11, 26.6, 7, 20, 4.4, 11),
    line('#f05060', 14, 3.4, 18, 3.4, 17.4, 14, 14.6, 14),
    ...pair(line(INK, 9.6, 1.6, 3.6, 2.4, 0.4, 9, 0.8, 19.4, 4, 22, 7, 17.4, 8, 9)), ...pair(fine(line('#4c4c58', 5, 5, 2.4, 9.4, 2.8, 17.6, 4.6, 15, 6, 9))),
    ...pair(line(INK, 7.4, 9.4, 14.4, 12.8, 13.6, 16.2, 8.6, 14.6)), ...pair(line(GOLD, 9.4, 11.8, 13.4, 13.6, 12.6, 15.2, 9.8, 14.2)), ...pair(fine(box(INK, 11.2, 12.8, 12.4, 14.8))),
    oval(WHITE, 16, 21.6, 7.8, 5.4), oval(INK, 16, 18.2, 3.8, 2.4), fine(oval('#8890a0', 14.8, 17.4, 1.1, 0.6)),
    fine(line(INK, 9.6, 22.4, 16, 21.2, 22.4, 22.4, 20.4, 26.6, 11.6, 26.6)), ...pair(fine(line(WHITE, 10.6, 22.2, 13.4, 21.8, 12.2, 25.4))), ...pair(fine(line(WHITE, 14, 26.6, 16, 24.6, 16, 26.6))),
  ],
  // A muscle car, head on.
  MOTORS: [
    ...pair(box(INK, 3, 22, 9, 31)),
    line(INK, 8.6, 2.4, 23.4, 2.4, 27, 12, 5, 12), line('#d0ecfc', 10, 4, 22, 4, 24.4, 11.4, 7.6, 11.4), fine(line(WHITE, 11.6, 4, 15, 4, 11.6, 11.4, 7.6, 11.4)),
    line('#e01828', 5, 11.4, 27, 11.4, 31, 16.4, 31, 25.6, 1, 25.6, 1, 16.4), fine(line('#f85868', 5, 11.4, 27, 11.4, 28.4, 13, 3.6, 13)),
    ...pair(line(WHITE, 11.6, 11.4, 14.6, 11.4, 14.6, 17, 11, 17)), fine(line(INK, 13.4, 9.4, 18.6, 9.4, 19.4, 12.6, 12.6, 12.6)),
    line(INK, 2.4, 17, 29.6, 17, 28.6, 24, 3.4, 24), ...pair(oval(WHITE, 7, 20.4, 3.3)), ...pair(fine(oval('#fff0a0', 7, 20.4, 2.1))),
    ...[12.4, 15.4, 18.4].map((x) => box('#8890a0', x, 18.4, x + 1.2, 22.8)),
    box('#c8ccd8', 1, 25, 31, 28), fine(box(WHITE, 1, 25, 31, 25.9)), fine(box(GOLD, 12.4, 25.8, 19.6, 28.6)),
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
  // A street-corner pigeon in a flat cap.
  PIGEONS: [
    line('#f08030', 12, 29, 14, 29, 14, 31.6, 10.4, 31.6), line('#f08030', 18, 29, 20, 29, 21.6, 31.6, 18, 31.6),
    line('#7888b0', 11, 8, 22, 8, 22.6, 14, 27.4, 19.6, 27, 26, 21, 30, 11, 30, 1, 28.4, 6, 22, 9.4, 16),
    line('#1c4cc8', 9.4, 17.4, 15, 19, 17.4, 23, 14, 27, 0.6, 28.8, 5.6, 22), fine(line('#4c7cf0', 9.4, 17.4, 15, 19, 11, 21, 6.6, 21)), fine(line('#e02838', 5, 24.4, 16.4, 24.4, 15.6, 25.6, 4, 25.8)),
    line('#28a088', 10.8, 13, 22.6, 13, 24.2, 16, 9.4, 16), line('#9050b8', 9.4, 16, 24.2, 16, 26.2, 18.4, 14.6, 18.8, 9, 17.2),
    oval('#7888b0', 16.6, 9.6, 7), line(GOLD, 22.4, 8.6, 31, 12, 22.6, 13.6), fine(line('#c08010', 22.6, 11.4, 31, 12, 22.6, 13.6)), oval(WHITE, 22.8, 8.8, 1.8, 1.3),
    oval(WHITE, 18.4, 9.6, 3), oval('#f87818', 18.8, 9.6, 2.3), oval(INK, 19.2, 9.6, 1.3),
    line('#e02838', 7.4, 6.6, 9, 2.4, 14, 0.6, 21, 1.6, 23.4, 5.2, 22, 6.8), line(INK, 17, 5.6, 25, 4.6, 27.8, 7, 17, 7.6), fine(line('#f86878', 10.4, 2.6, 14, 1.2, 18, 1.8, 11.4, 4)),
  ],
  // A beaver in a woolly hat.
  BEAVERS: [
    ...pair(oval('#5c3418', 5.6, 11.6, 3.6)), ...pair(fine(oval('#d8a070', 5.6, 11.8, 1.8))),
    line('#8c5428', 6, 9, 26, 9, 29, 17, 27, 25, 20, 28, 12, 28, 5, 25, 3, 17),
    ...pair(oval(WHITE, 11, 15, 2.6)), ...pair(oval(INK, 11.7, 15.3, 1.7)), ...pair(line('#5c3418', 7, 11.8, 14.2, 13.4, 14.2, 14.6, 7, 13.6)),
    ...pair(oval('#d8a070', 11.6, 21.4, 5.2, 4)), oval(INK, 16, 17.8, 3.4, 2.3), fine(oval('#8890a0', 14.9, 17, 1, 0.6)),
    ...pair(fine(oval('#8c5428', 9, 21.4, 0.7))), ...pair(fine(oval('#8c5428', 10.8, 23, 0.7))),
    box(INK, 11.8, 23, 20.2, 31.6), box(WHITE, 12.6, 23, 15.7, 31), box(WHITE, 16.3, 23, 19.4, 31),
    line('#14389c', 6.4, 9, 8, 4.4, 12.4, 2, 19.6, 2, 24, 4.4, 25.6, 9), fine(line('#4c78cc', 9, 4.6, 13, 2.6, 13, 7, 8, 7)),
    line(WHITE, 5, 7.6, 27, 7.6, 27.4, 11.4, 4.6, 11.4), ...[8.6, 12.8, 17, 21.2].map((x) => fine(box('#a8b8d8', x, 7.8, x + 1, 11.4))),
    oval(WHITE, 16, 2.2, 3, 2.2),
  ],
  // The cup itself.
  CUP: [
    ...pair(line(GOLD, 9, 8, 5, 5.6, 1.6, 8, 2.4, 13.6, 7.4, 17.6, 11, 17, 10.4, 15, 8, 15, 4.8, 12.4, 4.4, 9, 5.6, 8.2, 9, 10.4)),
    line('#dce4f0', 8, 9.6, 24, 9.6, 23, 15, 18.4, 19.6, 17.4, 24, 14.6, 24, 13.6, 19.6, 9, 15), fine(line(WHITE, 10, 10.6, 12.6, 10.6, 13.4, 17.6, 11, 15)), fine(line('#8c9cc0', 20, 10.6, 23, 10.6, 22, 14.6, 18.6, 18)),
    line('#dce4f0', 10, 8, 12.4, 4.6, 19.6, 4.6, 22, 8), box(GOLD, 7.6, 8, 24.4, 9.8), oval(GOLD, 16, 3, 1.9), box(GOLD, 13.4, 20.6, 18.6, 21.8),
    line('#dce4f0', 14, 24, 18, 24, 20.4, 26, 11.6, 26), box(INK, 9.4, 26, 22.6, 31), box(GOLD, 9.4, 27.6, 22.6, 28.8),
  ],
  // The league's own mark: crossed sticks and a puck on a shield.
  LEAGUE: [
    line('#c8ccd8', 2, 3, 16, 0.6, 30, 3, 29, 20, 16, 31.6, 3, 20), line('#20242c', 4, 4.8, 16, 2.6, 28, 4.8, 27, 19, 16, 29.2, 5, 19),
    ...pair(line(GOLD, 7, 6, 9.6, 6, 21, 21, 25.4, 21, 25.4, 23.4, 19.4, 23.4)),
    oval(WHITE, 16, 25.4, 3.6, 1.6),
  ],
};

/** Where a part starts and ends along the line at height `y`: pairs of left and right, in order. */
function spans({ oval, line = [] }: Part, y: number): number[] {
  if (oval) {
    const [cx, cy, rx, ry = rx] = oval;
    const half = 1 - ((y - cy) / ry) ** 2;
    return half > 0 ? [cx - rx * Math.sqrt(half), cx + rx * Math.sqrt(half)] : [];
  }
  const out: number[] = [];
  for (let i = 0, j = line.length - 2; i < line.length; j = i, i += 2) {
    const [x0, y0, x1, y1] = [line[i]!, line[i + 1]!, line[j]!, line[j + 1]!];
    if (y0 > y !== y1 > y) out.push(((x1 - x0) * (y - y0)) / (y1 - y0) + x0);
  }
  return out.sort((a, b) => a - b);
}

const done = new Map<string, HTMLCanvasElement>();

/** A badge `size` dots across, in flat colours. `edge` is an outline one dot wide outside that. */
export function logo(of: Kit | 'CUP' | null, size: number, edge = '#08080c'): HTMLCanvasElement {
  const name = of === 'CUP' ? of : of?.name ?? 'LEAGUE';
  const key = `${name}${size}${edge}`;
  const found = done.get(key);
  if (found) return found;
  if (!spare()) return nothing();
  const parts = BADGES[name]!.filter((p) => !p.fine || size >= 26);
  const colors = ['', ...new Set(parts.map((p) => p.color))];
  // Painted four times as big, a row at a time. Each dot then takes the colour that covers most of it.
  const big = size * 4;
  const paint = new Uint8Array(big * big);
  const at = (n: number) => ((n + 0.5) * 32) / big;
  for (const p of parts) {
    const color = colors.indexOf(p.color);
    for (let j = 0; j < big; j++) {
      const ends = spans(p, at(j));
      for (let k = 0; k < ends.length; k += 2) {
        let i = Math.max(0, Math.ceil((ends[k]! * big) / 32 - 0.5));
        for (; i < big && at(i) < ends[k + 1]!; i++) paint[j * big + i] = color;
      }
    }
  }
  const wide = size + 2;
  const dots: string[] = new Array(wide * wide).fill('');
  const votes = new Uint8Array(colors.length);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      votes.fill(0);
      const corner = (j * big + i) * 4;
      for (let k = 0; k < 16; k++) votes[paint[corner + (k >> 2) * big + (k & 3)]!]!++;
      // When two cover as much, the one nearest the top left.
      let most = paint[corner]!;
      for (let k = 1; k < 16; k++) {
        const other = paint[corner + (k >> 2) * big + (k & 3)]!;
        if (votes[other]! > votes[most]!) most = other;
      }
      dots[(j + 1) * wide + i + 1] = colors[most]!;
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
