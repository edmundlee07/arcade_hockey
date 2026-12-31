import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { logo } from './logo';
import { drawText, makeCanvas } from './text';

/** What the big screens in the building say: who is playing, the score, and how long is left. */
export interface Tally { score: readonly [number, number]; period: string; clock: string; goal: boolean }

export const SCREEN = { wide: 224, tall: 112, score: [0, 0, 1, 1] as const };

/** Paints it on a canvas that is used again each time. */
export function paintScreen(canvas: HTMLCanvasElement | null, kits: readonly [Kit, Kit], t: Tally): HTMLCanvasElement {
  const { wide: W, tall: H } = SCREEN;
  const made = canvas ?? makeCanvas(W, H)[0];
  const g = made.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#080c1c';
  g.fillRect(0, 0, W, H);
  for (const side of [0, 1] as const) {
    const kit = kits[side];
    const x = side * (W / 2);
    g.fillStyle = plate(kit);
    g.fillRect(x + 2, 2, W / 2 - 4, 78);
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    g.fillRect(x + 2, 58, W / 2 - 4, 22);
    g.fillStyle = kit.trim;
    g.fillRect(x + 2, 56, W / 2 - 4, 2);
    const mark = logo(kit, 50, '#ffffff');
    g.drawImage(mark, Math.round(x + 30 - mark.width / 2), Math.round(29 - mark.height / 2));
    drawText(g, String(t.score[side]), x + 82, 11, '#ffffff', { size: 5, align: 0.5, shadow: '#080c1c' });
    drawText(g, kit.name, x + W / 4, 65, '#ffffff', { align: 0.5 });
  }
  g.fillStyle = t.goal ? '#c82838' : '#101830';
  g.fillRect(2, 82, W - 4, H - 84);
  if (t.goal) drawText(g, 'GOAL!', W / 2, 86, '#f8d050', { size: 3, align: 0.5 });
  else {
    drawText(g, t.period, 14, 90, '#f8d050', { size: 2 });
    drawText(g, t.clock, W - 14, 86, '#ffffff', { size: 3, align: 1 });
  }
  // The gaps between the lamps.
  g.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  return made;
}
