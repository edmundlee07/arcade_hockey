import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Overlay } from '../src/render/renderer';

describe('what a screen reader says', () => {
  let speech: typeof import('../src/speech');
  beforeAll(async () => {
    vi.stubGlobal('Image', class {});
    speech = await import('../src/speech');
  });
  const on = (screen: Overlay['screen'], items: string[], more: Partial<Overlay> = {}): Overlay =>
    ({ screen, menu: { items, index: 0, main: -1, aimed: false }, picks: ['owls', 'beavers'], wears: ['home', 'alternate'], champs: [], soloSet: 0, touch: false, ...more }) as unknown as Overlay;

  it('reads lines as words, not letters', () => {
    expect(speech.lineOf(on('title', ['QUICK MATCH']), 0)).toBe('Quick Match');
    expect(speech.lineOf(on('title', ['SOUND: ON']), 0)).toBe('Sound: On');
    expect(speech.lineOf(on('teams', ['', '', 'DIFFICULTY  < ROOKIE >']), 2)).toBe('Difficulty: Rookie');
  });

  it('calls keys by their names, not by what is printed on them', () => {
    const o = on('keys', Array<string>(15).fill(''));
    expect(speech.lineOf(o, 14)).toBe('Mute: M');
    expect(speech.lineOf(o, 12)).toBe('Main Keys, Swap Player: B');
    const said = Array.from({ length: 13 }, (_, i) => speech.lineOf(o, i).split(': ')[1]);
    expect(said).toContain('Up Arrow');
    expect(said).toContain('Down Arrow');
    expect(said).toContain('Space');
    for (const name of said) expect(name).toMatch(/^[A-Z0-9][A-Za-z0-9 ]*$/);
  });

  it('has words for everything that is only drawn', () => {
    const teams = on('teams', ['', '', 'DIFFICULTY  < ROOKIE >', 'PICK JERSEYS', 'BACK']);
    expect(speech.lineOf(teams, 0)).toMatch(/^Your team: Montreal Owls\. Speed \d/);
    const jerseys = on('jerseys', ['', '', 'FACE OFF!', 'BACK', ...Array<string>(7).fill('')]);
    for (let i = 0; i < 11; i++) expect(speech.lineOf(jerseys, i), `line ${i}`).not.toBe('');
    // What they really wear, and not what was asked for.
    expect(speech.lineOf(jerseys, 1)).toContain('home, Skyline Blue');
    expect(speech.lineOf(jerseys, 7)).toContain('win the cup final');
    const keys = on('keys', [...Array<string>(15).fill(''), 'BACK', 'RESET TO DEFAULT']);
    for (let i = 0; i < 15; i++) expect(speech.lineOf(keys, i), `key ${i}`).not.toMatch(/undefined|^$/);
  });

  it('says the score, and how to play', () => {
    expect(speech.headingOf(on('over', []), ['owls', 'beavers'], [3, 2])).toBe('Final score: Owls 3, Beavers 2.');
    expect(speech.headingOf(on('loading', []), ['owls', 'beavers'], [0, 0])).toMatch(/Montreal Owls against Toronto Beavers.*shoots/);
  });
});
