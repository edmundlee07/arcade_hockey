import { describe, expect, it } from 'vitest';
import { Reel, STARTERS } from '../src/reel';
import type { Kind } from '../src/reel';
import { TEAM_IDS } from '../src/data/teams';
import { settle } from '../src/sim/quirks';
import { createMatch, stepMatch } from '../src/sim/match';

const idle = [{ x: 0, y: 0, b1: false, b2: false }, { x: 0, y: 0, b1: false, b2: false }] as const;

describe('the highlight reel', () => {
  const reel = new Reel('owls');
  it('finds some of everything', () => {
    expect(reel.scout(20000)).toBe(true);
    for (const clips of Object.values(reel.finds)) expect(clips.length).toBe(2);
  });

  it('always uses the black puck', () => {
    for (const clips of Object.values(reel.finds)) for (const { match } of clips) {
      expect(match.gilded).toBe(true);
      expect(match.world.golden).toBe(false);
    }
    expect(reel.match.gilded).toBe(true);
  });

  it('plays each one back exactly as it happened', () => {
    const names = { open: 'goal', goal: 'goal', rush: 'goal', hit: 'hit', save: 'save', fight: 'gloves', pond: 'goal', classic: 'goal', shootout: 'goal', backyard: 'goal' } as const;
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
    expect(seen).toEqual(['open', 'hit', 'goal', 'pond', 'teams', 'save', 'classic', 'shootout', 'fight', 'backyard', 'jerseys', 'rush', 'cup']);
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

  it('holds a shot until the players in the next one are ready, though not for ever', () => {
    let ready = false;
    const slow = new Reel('owls', () => ready);
    const wait = (seconds: number) => {
      let said: string[] = [];
      for (let t = 0; t < seconds; t += 1 / 60) {
        const s = slow.run(1 / 60, () => {}, () => {}, true);
        if (s) said = [...said, s];
        if (s === 'cut') break;
      }
      return said;
    };
    expect(wait(7)).toEqual([]);
    ready = true;
    expect(wait(1)).toEqual(['swipe', 'cut']);
    // The next face-off is between whoever was promised.
    const { teams } = slow.coming[0]!;
    slow.next(true);
    expect(slow.shot.teams).toEqual(teams);
    ready = false;
    expect(wait(14)).toEqual(['swipe', 'cut']);
    const before = slow.shot.teams;
    slow.next(true);
    expect(slow.shot.kind).toBe('open');
    expect(slow.shot.teams).toEqual(before);
  });

  it('opens on a rush that ends in a goal, and picks up where the last reel left off', () => {
    const first = new Reel('owls');
    expect(first.begin()).toBe(false);
    first.scout(20000);
    expect(first.begin()).toBe(true);
    expect(first.begin()).toBe(false);
    expect(first.shot.by).toBeGreaterThanOrEqual(0);
    expect(first.match.world.phase).toBe('play');
    let goal = -1;
    let cut = -1;
    for (let t = 0; t < 8 && cut < 0; t += 1 / 60) {
      const said = first.run(1 / 60, () => {}, () => { if (first.match.world.events.some((e) => e.type === 'goal')) goal = t; });
      if (said === 'cut') cut = t;
    }
    // No standing about: it is in the net within three seconds, and on to the next within six.
    expect(goal).toBeGreaterThan(1.5);
    expect(goal).toBeLessThan(3.2);
    expect(cut).toBeLessThan(6);
    expect(new Reel('owls', undefined, first).shot.by).toBeGreaterThanOrEqual(0);
    expect(new Reel('hounds', undefined, first).shot.by).toBe(-1);
  });

  it('drops the puck at once if there is only a face-off to show', () => {
    const fresh = new Reel('owls');
    let drop = -1;
    for (let t = 0; t < 2 && drop < 0; t += 1 / 60) fresh.run(1 / 60, () => {}, () => { if (fresh.match.world.phase === 'play') drop = t; });
    expect(drop).toBeGreaterThan(0);
    expect(drop).toBeLessThan(1.1);
  });

  it('knows a match with an early goal for every team', () => {
    for (const home of TEAM_IDS) for (const [guest, from] of STARTERS[home]) {
      expect(guest).not.toBe(home);
      const match = createMatch([false, false], 'normal', from, 'normal', [home, guest]);
      match.gilded = true;
      settle(match.world, 'arena');
      let steps = 0;
      while (steps < 700 && match.world.score[0] + match.world.score[1] === 0) {
        stepMatch(match, idle);
        steps++;
      }
      // If a change to the game has moved these, look for new ones: matches with a goal in the first ten seconds or so.
      expect(steps, `${home} ${guest} ${from}`).toBeLessThan(700);
    }
  });

  it('starts with a face-off when it has nothing yet, and shows no flat pictures behind a menu', () => {
    const fresh = new Reel('owls', (kind) => kind !== 'cup');
    expect(fresh.shot.kind).toBe('open');
    fresh.next(true);
    expect(fresh.shot.kind).toBe('open');
  });
});
