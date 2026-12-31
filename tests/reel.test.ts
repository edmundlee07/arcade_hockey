import { describe, expect, it } from 'vitest';
import { Reel } from '../src/reel';
import type { Kind } from '../src/reel';
import { stepMatch } from '../src/sim/match';

const idle = [{ x: 0, y: 0, b1: false, b2: false }, { x: 0, y: 0, b1: false, b2: false }] as const;

describe('the highlight reel', () => {
  const reel = new Reel('owls');
  it('finds some of everything', () => {
    expect(reel.scout(20000)).toBe(true);
    for (const clips of Object.values(reel.finds)) expect(clips.length).toBe(2);
  });

  it('plays each one back exactly as it happened', () => {
    const names = { goal: 'goal', rush: 'goal', hit: 'hit', save: 'save', fight: 'gloves', pond: 'goal', classic: 'goal', shootout: 'goal', backyard: 'goal' } as const;
    for (const [kind, clips] of Object.entries(reel.finds)) for (const clip of clips) {
      const match = structuredClone(clip.match);
      expect(match.world.phase).toBe('play');
      for (let i = 0; i < clip.at; i++) stepMatch(match, idle);
      expect(match.world.events.map((e) => e.type)).toContain(names[kind as keyof typeof names]);
    }
  });

  it('shows every kind of shot in one go round, with a swipe before each cut', () => {
    const seen: Kind[] = [];
    let seconds = 0;
    while (seen.length < 13 && seconds < 120) {
      let swipes = 0;
      let said: string | null = null;
      while (said !== 'cut') {
        said = reel.run(1 / 60, () => {}, () => {});
        if (said === 'swipe') swipes++;
        seconds += 1 / 60;
      }
      expect(swipes).toBe(1);
      seen.push(reel.shot.kind);
      reel.next();
    }
    expect(seen).toEqual(['open', 'goal', 'hit', 'pond', 'teams', 'save', 'classic', 'shootout', 'fight', 'backyard', 'jerseys', 'rush', 'cup']);
    expect(seconds).toBeLessThan(62);
  });

  it('leaves out whatever the picture is not ready for', () => {
    const early = new Reel('owls', (kind) => kind !== 'pond' && kind !== 'cup');
    early.scout(20000);
    const seen = new Set<Kind>();
    for (let i = 0; i < 20; i++) {
      early.next();
      seen.add(early.shot.kind);
      expect(early.shot.place).toBe(early.shot.kind === 'classic' ? 'classic' : early.shot.kind === 'backyard' ? 'backyard' : early.shot.kind === 'jerseys' ? 'backyard' : 'arena');
    }
    expect(seen.has('pond') || seen.has('cup')).toBe(false);
    expect(seen.has('backyard')).toBe(true);
  });

  it('starts with a face-off when it has nothing yet, and shows no flat pictures behind a menu', () => {
    const fresh = new Reel('owls', (kind) => kind !== 'cup');
    expect(fresh.shot.kind).toBe('open');
    fresh.next(true);
    expect(fresh.shot.kind).toBe('open');
  });
});
