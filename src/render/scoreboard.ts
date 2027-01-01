import { ROLES } from '../data/styles';
import { plate } from '../data/teams';
import type { Kit } from '../data/teams';
import type { Side } from '../sim/types';
import { block, shade, slab, strip } from './broadcast';
import type { Rect } from './layout';
import { fitting, letter, wideAt } from './lettering';
import type { Ink } from './lettering';
import { logo } from './logo';
import { B, C, SCORE } from './palette';
import { drawText, textWidth } from './text';

/** Everything a score box can show. */
interface Scores {
  kits: readonly [Kit, Kit];
  score: readonly [number, number];
  shots: readonly [number, number];
  /** 1 to 3, or 4 for overtime. */
  period: number;
  periodName: string;
  time: string;
  /** The last few seconds, while the clock blinks. */
  hot: boolean;
  /** The power play while somebody sits out: which side has the extra skater, and for how long. */
  extra: { side: Side; time: string } | null;
  /** A line about the game. */
  note: string;
  /** Who has the puck, or -1. */
  puck: number;
  /** Who has just scored, or -1. */
  goal: number;
  /** While a goal is being shown again. */
  replay: boolean;
}

type G = CanvasRenderingContext2D;

const INK = C.ink;
const NIGHT = SCORE.night;
const WHITE = B.white;
const GOLD = B.gold;
const HOT = SCORE.hot;
const SIDES = [0, 1] as const;
/** White letters, and gold ones for whoever has just scored. */
const PLAIN: Ink = { top: WHITE, low: SCORE.low, edge: INK };
const PROUD: Ink = { top: B.flash, low: B.honey, edge: INK };

const fill = (g: G, x: number, y: number, w: number, h: number, color: string): void => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

const badge = (g: G, kit: Kit | null, cx: number, cy: number, size: number): void => {
  const img = logo(kit, size);
  g.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2));
};

/** A raised line all round a box, and a red one under it. */
function frame(g: G, { x, y, w, h }: Rect): void {
  fill(g, x - 2, y - 2, w + 4, h + 5, INK);
  fill(g, x - 1, y - 1, w + 2, h + 2, SCORE.rim);
  fill(g, x - 1, y + h + 1, w + 2, 1, B.red);
}

/** A small arrow beside whoever has the puck. */
const arrow = (g: G, x: number, y: number): void => {
  for (let i = 0; i < 4; i++) fill(g, x + i, y - 3 + i, 1, 7 - i * 2, GOLD);
};

/** Team colour, or gold for a moment after they score. */
const colorOf = (s: Scores, side: Side): string => (s.goal === side ? SCORE.goal : plate(s.kits[side]));

/** How big the score box is, floating over the rink, and how much of that is the badge that can be left off. */
export const BOX = { w: 268, h: 53, mark: 42 };

/** A tall block: badge, two rows of teams, shots, then the clock. */
export function scoreBox(g: G, { x, y, w, h }: Rect, s: Scores): void {
  const top = 13;
  const row = Math.floor((h - top) / 2);
  const [mark, goals, shots, clock] = [w < BOX.w ? 0 : BOX.mark, 26, 28, 60];
  const teams = w - mark - goals - shots - clock;
  frame(g, { x, y, w, h });
  block(g, x, y, w, top, s.extra ? SCORE.extra : SCORE.head);
  drawText(g, s.extra ? `${s.kits[s.extra.side].name} POWER PLAY` : s.note, x + 6, y + 3, WHITE, { shadow: INK });
  if (s.extra) drawText(g, s.extra.time, x + w - 6, y + 3, WHITE, { align: 1, shadow: INK });
  else {
    const wide = s.replay ? 48 : 43;
    slab(g, x + w - wide - 3, y, wide, top, s.replay ? SCORE.replay : SCORE.live);
    if (!s.replay) fill(g, x + w - 38, y + 4, 5, 5, WHITE);
    drawText(g, s.replay ? 'REPLAY' : 'LIVE', x + w - 6, y + 3, WHITE, { align: 1, shadow: INK });
  }
  const body = y + top;
  fill(g, x, body, w, row * 2, INK);
  if (mark) {
    block(g, x, body, mark - 1, row * 2, SCORE.badge);
    badge(g, null, x + mark / 2, body + row, 32);
  }
  for (const side of SIDES) {
    const [at, kit, color] = [body + side * row, s.kits[side], colorOf(s, side)];
    const left = x + mark;
    block(g, left, at, teams, row, color);
    // Their second colour down the front, slanted like everything else.
    slab(g, left, at, 6, row, kit.trim);
    badge(g, kit, left + 21, at + row / 2, 18);
    letter(g, kit.short, left + 35, at + 3, 14, PLAIN);
    if (s.puck === side) {
      arrow(g, left + teams - 8, at + row / 2);
      fill(g, left + teams - 19, at + row / 2 - 1, 8, 4, INK);
      fill(g, left + teams - 18, at + row / 2 - 1, 6, 1, SCORE.puck);
    }
    block(g, left + teams, at, goals, row, shade(color, -0.45));
    letter(g, String(s.score[side]), left + teams + goals / 2, at + 3, 14, s.goal === side ? PROUD : PLAIN, 0.5);
    // A hairline between the rows.
    if (side) fill(g, left, at, teams + goals, 1, INK);
  }
  const sog = x + mark + teams + goals;
  fill(g, sog, body, shots, row * 2, SCORE.shots);
  const mid = sog + shots / 2 + 1;
  drawText(g, String(s.shots[0]), mid, body + 4, WHITE, { align: 0.5 });
  fill(g, sog + 2, body + row - 6, shots - 4, 11, SCORE.shotsLabel);
  drawText(g, 'SOG', mid, body + row - 4, SCORE.label, { align: 0.5 });
  drawText(g, String(s.shots[1]), mid, body + row * 2 - 10, WHITE, { align: 0.5 });
  const late = sog + shots;
  block(g, late, body, clock, row * 2, NIGHT);
  drawText(g, s.periodName, late + 8, body + 6, GOLD, { shadow: INK });
  // A light for each period so far.
  for (let i = 0; i < 3; i++) {
    fill(g, late + clock - 30 + i * 8, body + 6, 6, 6, INK);
    fill(g, late + clock - 29 + i * 8, body + 7, 4, 4, i < s.period ? GOLD : SCORE.rule);
  }
  fill(g, late + 6, body + 16, clock - 12, 1, SCORE.rule);
  drawText(g, s.time, late + clock / 2 + 1, body + 19, s.hot ? HOT : WHITE, { size: 2, align: 0.5, shadow: INK });
}

/** Who is about to play, along the bottom while everyone lines up. */
export function lineup(g: G, { x, y, w, h }: Rect, kit: Kit, numbers: readonly string[], out: number): void {
  const wide = w > 560;
  const head = wide ? 196 : 34;
  strip(g, y, x + w, h);
  slab(g, x - 14, y + 3, head + 6, h - 3, plate(kit), '');
  slab(g, x + head - 8, y + 3, 4, h - 3, kit.trim);
  badge(g, kit, x + 16, y + h / 2 + 1, wide ? 24 : 18);
  if (wide) {
    drawText(g, 'ON THE ICE', x + 36, y + 6, WHITE, { shadow: INK });
    letter(g, kit.name, x + 34, y + 16, 13, PLAIN);
  }
  const each = (w - head) / 4;
  kit.players.forEach((name, i) => {
    const left = Math.round(x + head + each * i + (wide ? 14 : 5));
    const off = i === out;
    const role = i < 3 ? ROLES[i]!.name : 'GOALIE';
    if (wide) {
      letter(g, numbers[i]!, left + 24, y + 9, 17, off ? { top: SCORE.off } : PROUD, 1);
      letter(g, name, left + 32, y + 8, fitting(name, 12, each - 54), off ? { top: SCORE.off } : { top: WHITE, low: SCORE.low });
      drawText(g, role, left + 31, y + 23, off ? SCORE.offRole : SCORE.role);
    } else {
      const at = y + Math.round((h - 17) / 2) + 1;
      drawText(g, numbers[i]!, left, at, off ? SCORE.off : GOLD);
      drawText(g, name, left + 18, at, off ? SCORE.off : WHITE);
      drawText(g, role, left + 18, at + 10, off ? SCORE.offRole : SCORE.role);
    }
    if (i) slab(g, x + head + each * i - 4, y + 7, 2, h - 12, B.steel);
  });
}

/** Along the bottom of a replay: whose goal it was, and how to move on. */
export function goalBar(g: G, { x, y, w, h }: Rect, kit: Kit, text: string, more: string, skip: string, lit: boolean): void {
  const wide = w > 560;
  const tall = wide ? 14 : 10;
  const head = wide ? 128 : 68;
  const mid = y + Math.round(h / 2) + 1;
  strip(g, y, x + w, h);
  // Their colours, as far as the button to skip.
  const end = w - textWidth(skip) - 26;
  slab(g, x + head - 6, y + 3, end - head, h - 3, plate(kit), kit.trim);
  slab(g, x - 14, y + 3, head + 8, h - 3, SCORE.live);
  if (lit) fill(g, x + 9, mid - 3, 6, 6, WHITE);
  if (wide) letter(g, 'REPLAY', x + 24, mid - 7, tall, PLAIN);
  else drawText(g, 'REPLAY', x + 20, mid - 3, WHITE, { shadow: INK });
  badge(g, kit, x + head + 21, mid, 22);
  const from = x + head + 38;
  const big = fitting(text, tall, x + end - from - 10);
  letter(g, text, from, mid - big / 2, big, PLAIN);
  drawText(g, skip, x + w - 10, mid - 3, WHITE, { align: 1, shadow: INK });
  // Who set it up, where there is room for it.
  const after = from + wideAt(text, big) + 14;
  if (more && after + textWidth(more) < x + end - 6) drawText(g, more, after, mid - 3, WHITE, { shadow: INK });
}
