import { describe, expect, it } from 'vitest';
import { CREDIT } from '../src/render/credit';
import { iconFor } from '../src/render/broadcast';
import { fitting, LETTERS, wideAt } from '../src/render/lettering';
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
  it('are described in lines that fit on their cards', () => {
    for (const { about } of Object.values(PLACES)) for (const line of about) expect(textWidth(line), line).toBeLessThanOrEqual(132);
  });
});

describe('menu lines', () => {
  it('each have an icon', () => {
    for (const line of [...Object.keys(BLURBS), 'KEEP PLAYING', 'START AGAIN', 'MAIN MENU', 'REMATCH', 'CHANGE TEAMS', 'PICK JERSEYS', 'FACE OFF!', 'BACK', 'DIFFICULTY', 'RESET TO DEFAULT']) expect(iconFor(line), line).not.toBeNull();
  });
});
