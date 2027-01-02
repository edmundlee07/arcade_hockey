import { describe, expect, it } from 'vitest';
import { CREDIT } from '../src/render/credit';
import { iconFor } from '../src/render/broadcast';
import { layoutFor } from '../src/render/layout';
import { NAME, planCards } from '../src/render/cards';
import { fitting, LEAN, LETTERS, wideAt } from '../src/render/lettering';
import { textWidth } from '../src/render/text';
import { PLACES } from '../src/data/places';
import { TEAM_IDS, TEAMS } from '../src/data/teams';
import { BLURBS, lossLine } from '../src/data/words';

const TITLES = [
  ...Object.keys(BLURBS), 'KEEP PLAYING', 'START AGAIN', 'MAIN MENU', 'REMATCH', 'CHANGE TEAMS', ...Object.values(PLACES).map((p) => p.name),
  ...TEAM_IDS.flatMap((id) => [TEAMS[id].name, TEAMS[id].short, TEAMS[id].spare, ...TEAMS[id].players]),
  ...[1, 2, 5].flatMap((by) => [0, 1, 2].map((turn) => lossLine(by, turn))),
  CREDIT.who, CREDIT.does, 'COAST TO COAST', 'FACE OFF!', 'PICK YOUR TEAM', 'TIMEOUT', 'GOAL!', '2026-27 CHAMPIONS CUP', '0123456789', '3:00', '< >',
];

describe('lettering', () => {
  it('has a shape for everything written in it', () => {
    const missing = new Set(TITLES.join('').split('').filter((c) => c !== ' ' && !LETTERS[c]));
    expect([...missing]).toEqual([]);
  });

  it('shrinks words until they fit', () => {
    for (const title of TITLES.filter((t) => t.length > 3)) {
      const tall = fitting(title, 30, 200);
      if (tall > 7) expect(wideAt(title, tall)).toBeLessThanOrEqual(201);
    }
  });
});

describe('places', () => {
  it('have cards that are all alike, with everything inside them, on any screen', () => {
    const clear = { top: 0, right: 0, bottom: 0, left: 0 };
    for (const touch of [false, true]) for (let across = 320; across <= 1900; across += 37) for (const down of [320, 360, 393, 480, 568, 667, 844, 1080]) for (const tall of [false, true]) {
      const { width, height, upright, unit } = layoutFor(across, down, touch ? 2 : 1, touch, clear);
      // Smaller than any phone, or a window that is only a sliver.
      if (Math.max(across, down) < 560 || width < 340 || across / down < 0.42 || height < 280) continue;
      const [top, low] = [52, height - 26 - (touch ? Math.max(35, Math.ceil(44 * unit)) : 35)];
      const c = planCards(0, width, top, low, upright, tall);
      const where = `${across}x${down} (${width}x${height}) ${touch} ${tall}`;
      const { picture: p, name, words } = c;
      for (const { x, y } of c.spots) {
        expect(x, where).toBeGreaterThanOrEqual(4);
        expect(x + c.w, where).toBeLessThanOrEqual(width - 4);
        expect(y, where).toBeGreaterThanOrEqual(top);
        expect(y + c.h, where).toBeLessThanOrEqual(low);
      }
      expect(p.x + p.w, where).toBeLessThanOrEqual(c.w - 4);
      expect(p.y + p.h, where).toBeLessThanOrEqual(c.h - 4);
      expect(p.h, where).toBeGreaterThan(40);
      expect(name.x + name.w + NAME * LEAN, where).toBeLessThanOrEqual(c.w - 4);
      expect(name.tall, where).toBeGreaterThanOrEqual(9);
      for (const { name: text } of Object.values(PLACES)) expect(name.at + wideAt(text, name.tall), `${where} ${text}`).toBeLessThanOrEqual(name.x + name.w - 4);
      for (const lines of words.lines) {
        for (const line of lines) expect(words.x + textWidth(line), `${where} ${line}`).toBeLessThanOrEqual(c.w - 8);
        expect(words.y + lines.length * words.step, where).toBeLessThanOrEqual(c.h - 4);
      }
    }
  });
});

describe('menu lines', () => {
  it('each have an icon', () => {
    for (const line of [...Object.keys(BLURBS), 'KEEP PLAYING', 'START AGAIN', 'MAIN MENU', 'REMATCH', 'CHANGE TEAMS', 'PICK JERSEYS', 'FACE OFF!', 'BACK', 'DIFFICULTY', 'RESET TO DEFAULT']) expect(iconFor(line), line).not.toBeNull();
  });
});
