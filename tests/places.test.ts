import { describe, expect, it } from 'vitest';
import { PLACE_IDS, PLACES } from '../src/data/places';
import { RINK } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Input } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });

/** Enough to notice a puck getting stuck, without holding everything up. */
const MATCHES = 4;

describe('places', () => {
  /** How fast the puck comes back after being fired straight at the side. */
  const bounce = (place: (typeof PLACE_IDS)[number], seed = 1) => {
    const w = createWorld([], seed);
    w.boards = PLACES[place].boards;
    w.phase = 'play';
    Object.assign(w.puck, { x: 60, y: 470, vx: -300, vy: 0, owner: -1 });
    for (let i = 0; i < 90 && w.puck.vx <= 0; i++) step(w, []);
    return [w.puck.vx, w.puck.vy] as const;
  };

  it('cold boards outdoors take a little off the puck, and the backyard plays like the arena', () => {
    const speed = (p: (typeof PLACE_IDS)[number]) => Math.hypot(...bounce(p));
    expect(speed('pond')).toBeLessThan(speed('backyard') * 0.96);
    expect(speed('pond')).toBeGreaterThan(speed('backyard') * 0.75);
    expect(bounce('backyard')).toEqual(bounce('arena'));
  });

  it('comes off true boards straight, and off ones put up by hand a little crooked', () => {
    const most = (p: (typeof PLACE_IDS)[number]) => Math.max(...[1, 2, 3, 4, 5, 6].map((seed) => Math.abs(bounce(p, seed)[1])));
    expect(most('arena')).toBeLessThan(1);
    expect(most('backyard')).toBeLessThan(1);
    expect(most('pond')).toBeGreaterThan(1);
  });

  it.each(PLACE_IDS)('whole matches can be played and finished: %s', (place) => {
    let goals = 0;
    for (let seed = 1; seed <= MATCHES; seed++) {
      const m = createMatch([false, false], 'normal', seed, 'normal', ['owls', 'motors']);
      m.world.boards = PLACES[place].boards;
      let steps = 0;
      let stuck = 0;
      for (; m.world.phase !== 'over' && steps < 60 * 900; steps++) {
        stepMatch(m, [still(), still()]);
        const { puck, phase } = m.world;
        expect(puck.x > 0 && puck.x < RINK.width && puck.y > 0 && puck.y < RINK.height).toBe(true);
        stuck = phase === 'play' && puck.owner < 0 && Math.hypot(puck.vx, puck.vy) < 5 ? stuck + 1 : 0;
        expect(stuck).toBeLessThan(60 * 8);
      }
      expect(m.world.phase).toBe('over');
      goals += m.world.score[0] + m.world.score[1];
    }
    console.log(place, 'goals per match', (goals / MATCHES).toFixed(1));
    expect(goals).toBeGreaterThan(MATCHES);
  });
});
