import { ROLES } from '../data/styles';
import { plate } from '../data/teams';
import type { Kit } from '../data/teams';
import type { Side } from '../sim/types';
import { rgb } from './figure';
import type { Rect } from './layout';
import { logo } from './logo';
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
  /** "3 ON 2" while somebody sits out, and which side has the extra skater. */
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
interface Style {
  name: string;
  /** Its size, floating over the rink. */
  w: number;
  h: number;
  draw: (g: G, r: Rect, s: Scores) => void;
}

const INK = '#08080c';
const NIGHT = '#141a28';
const WHITE = '#ffffff';
const GOLD = '#f8c030';
const HOT = '#ff5848';
const SIDES = [0, 1] as const;

const shade = (hex: string, by: number): string => {
  const to = by > 0 ? 255 : 0;
  return `#${rgb(hex).map((v) => Math.round(v + (to - v) * Math.abs(by)).toString(16).padStart(2, '0')).join('')}`;
};

const fill = (g: G, x: number, y: number, w: number, h: number, color: string): void => {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** A glossy block: bright along the top, darker underneath. */
function slab(g: G, x: number, y: number, w: number, h: number, color: string): void {
  fill(g, x, y, w, h, color);
  fill(g, x, y, w, Math.floor(h * 0.42), shade(color, 0.13));
  fill(g, x, y, w, 1, shade(color, 0.42));
  fill(g, x, y + h - 2, w, 2, shade(color, -0.35));
}

/** The same, fading to black towards the right in checkered steps. */
function fade(g: G, x: number, y: number, w: number, h: number, color: string): void {
  slab(g, x, y, w, h, color);
  const from = Math.round(w * 0.45);
  const step = Math.ceil((w - from) / 5);
  for (let i = 0; i < 5; i++) fill(g, x + from + i * step, y, Math.min(step, w - from - i * step), h, `rgba(8, 8, 12, ${0.14 * (i + 1)})`);
}

const badge = (g: G, kit: Kit | null, cx: number, cy: number, size: number): void => {
  const img = logo(kit, size);
  g.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2));
};

/** A small arrow beside whoever has the puck. */
const arrow = (g: G, x: number, y: number): void => {
  for (let i = 0; i < 4; i++) fill(g, x + i, y - 3 + i, 1, 7 - i * 2, GOLD);
};

/** Team colour, or gold for a moment after they score. */
const colorOf = (s: Scores, side: Side): string => (s.goal === side ? '#d8a010' : plate(s.kits[side]));

/** Shots and extra skaters, for the thin line under a score. */
function footnote(g: G, x: number, y: number, w: number, h: number, s: Scores, short: boolean): void {
  const at = y + Math.round((h - 7) / 2);
  if (s.extra) {
    fill(g, x, y, w, h, GOLD);
    const who = s.kits[s.extra.side].short;
    drawText(g, `${who} 3 ON 2`, x + 6, at, INK);
    drawText(g, s.extra.time, x + w - 6, at, INK, { align: 1 });
    return;
  }
  fill(g, x, y, w, h, NIGHT);
  if (short) {
    drawText(g, 'SHOTS', x + 6, at, '#a8b0c8');
    drawText(g, `${s.shots[0]} - ${s.shots[1]}`, x + w - 6, at, WHITE, { align: 1 });
  } else {
    drawText(g, s.note, x + 6, at, WHITE);
    drawText(g, `SHOTS ${s.shots[0]}-${s.shots[1]}`, x + w - 6, at, GOLD, { align: 1 });
  }
}

/** A tall block: badge, two rows of teams, shots, then the clock. */
function broadcast(g: G, { x, y, w, h }: Rect, s: Scores): void {
  const top = 13;
  const row = Math.floor((h - top) / 2);
  const [mark, goals, shots, clock] = [42, 26, 28, 60];
  const teams = w - mark - goals - shots - clock;
  slab(g, x, y, w, top, s.extra ? '#c08c10' : '#1c3c70');
  drawText(g, s.extra ? `${s.kits[s.extra.side].name} 3 ON 2` : s.note, x + 6, y + 3, WHITE, { shadow: INK });
  if (s.extra) drawText(g, s.extra.time, x + w - 6, y + 3, WHITE, { align: 1, shadow: INK });
  else {
    if (!s.replay) fill(g, x + w - 36, y + 4, 5, 5, '#f03040');
    drawText(g, s.replay ? 'REPLAY' : 'LIVE', x + w - 6, y + 3, s.replay ? GOLD : WHITE, { align: 1, shadow: INK });
  }
  const body = y + top;
  fill(g, x, body, w, row * 2, INK);
  badge(g, null, x + mark / 2, body + row, 32);
  for (const side of SIDES) {
    const [at, kit, color] = [body + side * row, s.kits[side], colorOf(s, side)];
    const left = x + mark;
    slab(g, left, at, teams, row, color);
    badge(g, kit, left + 13, at + row / 2, 16);
    drawText(g, kit.short, left + 26, at + 3, WHITE, { size: 2, shadow: INK });
    if (s.puck === side) arrow(g, left + teams - 8, at + row / 2);
    slab(g, left + teams, at, goals, row, shade(color, -0.45));
    drawText(g, String(s.score[side]), left + teams + goals / 2 + 1, at + 3, WHITE, { size: 2, align: 0.5, shadow: INK });
    // A hairline between the rows.
    if (side) fill(g, left, at, teams + goals, 1, INK);
  }
  const sog = x + mark + teams + goals;
  fill(g, sog, body, shots, row * 2, '#242c3c');
  const mid = sog + shots / 2 + 1;
  drawText(g, String(s.shots[0]), mid, body + 4, WHITE, { align: 0.5 });
  fill(g, sog + 2, body + row - 6, shots - 4, 11, '#101420');
  drawText(g, 'SOG', mid, body + row - 4, '#a8b0c8', { align: 0.5 });
  drawText(g, String(s.shots[1]), mid, body + row * 2 - 10, WHITE, { align: 0.5 });
  const late = sog + shots;
  slab(g, late, body, clock, row * 2, NIGHT);
  drawText(g, s.periodName, late + clock / 2 + 1, body + 6, GOLD, { align: 0.5 });
  drawText(g, s.time, late + clock / 2 + 1, body + 19, s.hot ? HOT : WHITE, { size: 2, align: 0.5, shadow: INK });
}

/** One long line, with a thinner line of news under it. */
function ribbon(g: G, { x, y, w, h }: Rect, s: Scores): void {
  const tall = h - 13;
  const [mark, clock] = [26, 96];
  const each = Math.floor((w - mark - clock) / 2);
  fill(g, x, y, w, tall, INK);
  badge(g, null, x + mark / 2, y + tall / 2, 20);
  for (const side of SIDES) {
    const [left, kit] = [x + mark + side * each, s.kits[side]];
    slab(g, left, y, each - 1, tall, colorOf(s, side));
    badge(g, kit, left + 13, y + tall / 2, 18);
    drawText(g, kit.short, left + 26, y + tall / 2 - 7, WHITE, { size: 2, shadow: INK });
    fill(g, left + each - 25, y + 2, 22, tall - 4, WHITE);
    drawText(g, String(s.score[side]), left + each - 13, y + tall / 2 - 7, INK, { size: 2, align: 0.5 });
    if (s.puck === side) arrow(g, left + each - 31, y + tall / 2);
  }
  const late = x + mark + each * 2;
  slab(g, late, y, w - mark - each * 2, tall, '#38404c');
  drawText(g, s.periodName, late + 7, y + tall / 2 - 3, GOLD);
  drawText(g, s.time, x + w - 6, y + tall / 2 - 7, s.hot ? HOT : WHITE, { size: 2, align: 1, shadow: INK });
  footnote(g, x, y + tall, w, 13, s, false);
}

/** A small block for the corner: clock on the left, teams fading out to the right. */
function corner(g: G, { x, y, w, h }: Rect, s: Scores): void {
  const under = 12;
  const row = Math.floor((h - under) / 2);
  const clock = 56;
  slab(g, x, y, clock, row, '#3c3c48');
  drawText(g, s.periodName, x + clock / 2 + 9, y + row / 2 - 3, WHITE, { align: 0.5, shadow: INK });
  badge(g, null, x + 11, y + row / 2, 14);
  fill(g, x, y + row, clock, row, NIGHT);
  drawText(g, s.time, x + clock / 2 + 1, y + row + row / 2 - 7, s.hot ? HOT : WHITE, { size: 2, align: 0.5 });
  for (const side of SIDES) {
    const [at, kit, left] = [y + side * row, s.kits[side], x + clock + 2];
    fade(g, left, at, w - clock - 2, row - (side ? 0 : 1), colorOf(s, side));
    badge(g, kit, left + 12, at + row / 2, 16);
    drawText(g, kit.short, left + 25, at + row / 2 - 7, WHITE, { size: 2, shadow: INK });
    drawText(g, String(s.score[side]), x + w - 14, at + row / 2 - 7, WHITE, { size: 2, align: 0.5, shadow: INK });
    if (s.puck === side) arrow(g, x + w - 32, at + row / 2);
  }
  fill(g, x + clock, y, 2, row * 2, INK);
  footnote(g, x, y + row * 2, w, under, s, true);
}

/** The board that hangs over centre ice: a steel frame and rows of bulbs. */
function arena(g: G, { x, y, w, h }: Rect, s: Scores): void {
  slab(g, x, y, w, h, '#58606c');
  for (const bx of [x + 2, x + w - 4]) for (const by of [y + 3, y + h - 5]) fill(g, bx, by, 2, 2, '#c8d0d8');
  fill(g, x + 6, y + 4, w - 12, h - 8, INK);
  /** Lit bulbs over a row of dark ones. */
  const bulbs = (text: string, cx: number, at: number, color: string, size: number) => {
    drawText(g, text.replace(/\d/g, '8'), cx, at, '#301c10', { size, align: 0.5 });
    drawText(g, text, cx, at, color, { size, align: 0.5 });
  };
  const side = Math.floor((w - 12 - 72) / 2);
  for (const i of SIDES) {
    const left = x + 6 + (i ? w - 12 - side : 0);
    const kit = s.kits[i];
    slab(g, left, y + 4, side, 13, colorOf(s, i));
    const name = textWidth(kit.name) < side - 8 ? kit.name : kit.short;
    drawText(g, name, left + side / 2 + 1, y + 7, WHITE, { align: 0.5, shadow: INK });
    const out = i ? left + side - 16 : left + 16;
    badge(g, kit, out, y + 31, 24);
    bulbs(String(s.score[i]), i ? left + side - 44 : left + 44, y + 21, '#ffb020', 3);
    if (s.puck === i) arrow(g, i ? left + 6 : left + side - 10, y + 31);
    drawText(g, `SHOTS ${s.shots[i]}`, left + side / 2 + 1, y + h - 14, '#c8a060', { align: 0.5 });
  }
  const mid = x + w / 2;
  bulbs(s.time, mid + 1, y + 9, s.hot ? WHITE : '#ff4830', 2);
  drawText(g, s.extra ? '3 ON 2' : 'PERIOD', mid + 1, y + 29, s.extra ? GOLD : '#8890a0', { align: 0.5 });
  if (s.extra) bulbs(s.extra.time, mid + 1, y + h - 21, GOLD, 1);
  else if (s.period > 3) bulbs('OT', mid + 1, y + h - 21, '#ffb020', 1);
  else for (let i = 0; i < 3; i++) fill(g, mid - 14 + i * 11, y + h - 20, 6, 6, i < s.period ? '#ffb020' : '#301c10');
}

/** The grey boxes are drawn by the renderer, since they sit in two places. */
export const BOARDS: readonly Style[] = [
  { name: 'BROADCAST', w: 268, h: 53, draw: broadcast },
  { name: 'RIBBON', w: 316, h: 36, draw: ribbon },
  { name: 'CORNER', w: 176, h: 50, draw: corner },
  { name: 'ARENA', w: 268, h: 62, draw: arena },
  { name: 'CLASSIC', w: 0, h: 30, draw: () => {} },
];
export const CLASSIC = 4;

/** Who is about to play, along the bottom while everyone lines up. */
export function lineup(g: G, { x, y, w, h }: Rect, kit: Kit, numbers: readonly string[], out: number): void {
  const wide = w > 560;
  const head = wide ? 192 : 30;
  fill(g, x, y - 1, w, 1, INK);
  fill(g, x, y, w, h, '#242830');
  fill(g, x, y, w, 1, '#50586c');
  slab(g, x, y, head, h, plate(kit));
  badge(g, kit, x + 15, y + h / 2, 18);
  if (wide) {
    drawText(g, kit.name, x + 30, y + h / 2 - 7, WHITE, { size: 2, shadow: INK });
    drawText(g, 'ON ICE', x + head - 5, y + h / 2 - 3, WHITE, { align: 1, shadow: INK });
  }
  const each = (w - head) / 4;
  kit.players.forEach((name, i) => {
    const label = `${numbers[i]} ${name}`;
    const size = wide && textWidth(label, 2) < each - 8 ? 2 : 1;
    const left = Math.round(x + head + each * i + (each - textWidth(label, size)) / 2);
    const at = y + Math.round((h - size * 7 - 10) / 2);
    drawText(g, i < 3 ? ROLES[i]!.name : 'GOALIE', left + 18 * size, at + size * 7 + 3, i === out ? '#505868' : '#98a4bc');
    drawText(g, numbers[i]!, left, at, i === out ? '#707890' : GOLD, { size });
    drawText(g, name, left + 18 * size, at, i === out ? '#707890' : WHITE, { size });
    if (i) fill(g, x + head + each * i, y + 4, 1, h - 8, '#50586c');
  });
}

/** Along the bottom of a replay: whose goal it was, and how to move on. */
export function goalBar(g: G, { x, y, w, h }: Rect, kit: Kit, text: string, more: string, skip: string, lit: boolean): void {
  const wide = w > 560;
  const size = wide ? 2 : 1;
  const head = textWidth('REPLAY', size) + 22 + size * 6;
  fill(g, x, y - 1, w, 1, INK);
  slab(g, x, y, w, h, plate(kit));
  fill(g, x, y + h - 2, w, 2, kit.trim);
  slab(g, x, y, head, h, NIGHT);
  const mid = y + Math.round(h / 2) - 1;
  if (lit) fill(g, x + 8, mid - size * 3, size * 5, size * 5, '#f03040');
  drawText(g, 'REPLAY', x + 12 + size * 6, mid - Math.round(size * 3.5), GOLD, { size, shadow: INK });
  badge(g, kit, x + head + 16, mid, 20);
  drawText(g, text, x + head + 32, mid - Math.round(size * 3.5), WHITE, { size, shadow: INK });
  drawText(g, skip, x + w - 8, mid - 3, WHITE, { align: 1, shadow: INK });
  // Who set it up, where there is room for it.
  const from = x + head + 32 + textWidth(text, size) + 14;
  if (more && from + textWidth(more) + 14 < x + w - 8 - textWidth(skip)) drawText(g, more, from, mid - 3, WHITE, { shadow: INK });
}
