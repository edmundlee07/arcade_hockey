import type { Kit } from '../data/teams';
import { plate } from '../data/teams';
import { logo } from './logo';
import { drawText, makeCanvas } from './text';

const WIDE = 150;
const TALL = 172;
const kept = new Map<string, HTMLCanvasElement>();

/** The cloth that goes up in the rafters for good: who won, and when. */
export function banner(kit: Kit, season: string): HTMLCanvasElement {
  const key = kit.name + season;
  const found = kept.get(key);
  if (found) return found;
  const [canvas, g] = makeCanvas(WIDE, TALL);
  const gold = '#f8c030';
  const edge = kit.trim === plate(kit) ? '#ffffff' : kit.trim;
  for (let y = 0; y < TALL; y++) {
    // Cut to a point at the bottom.
    const cut = Math.max(0, y - (TALL - 26)) * 2.6;
    for (const [inset, color] of [[0, gold], [2, edge], [6, plate(kit)]] as const) {
      const low = TALL - inset * 1.4;
      if (y > low) continue;
      const x = Math.round(inset + cut);
      g.fillStyle = color;
      if (x < WIDE / 2 && (y >= inset || inset < 3)) g.fillRect(x, y, WIDE - x * 2, 1);
    }
  }
  const mid = WIDE / 2;
  drawText(g, kit.city, mid, 13, '#ffffff', { align: 0.5, shadow: '#101018' });
  drawText(g, kit.name, mid, 24, '#ffffff', { size: 2, align: 0.5, shadow: '#101018' });
  const mark = logo(kit, 62, '#ffffff');
  g.drawImage(mark, Math.round(mid - mark.width / 2), 43);
  drawText(g, season, mid, 113, gold, { size: 2, align: 0.5, shadow: '#101018' });
  drawText(g, 'CUP CHAMPIONS', mid, 132, '#ffffff', { align: 0.5, shadow: '#101018' });
  kept.set(key, canvas);
  return canvas;
}
