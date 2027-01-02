import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bulk, enlarge, GOALIE, NET, ON_PHONES, RINK } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Input } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });

/** Goals and shots over a few matches between computer players. */
const play = (matches: number) => {
  let [goals, shots] = [0, 0];
  for (let seed = 1; seed <= matches; seed++) {
    const m = createMatch([false, false], 'normal', seed, 'normal', ['owls', 'motors']);
    for (let i = 0; m.world.phase !== 'over' && i < 60 * 900; i++) {
      stepMatch(m, [still(), still()]);
      const { puck } = m.world;
      expect(puck.x > 0 && puck.x < RINK.width && puck.y > 0 && puck.y < RINK.height).toBe(true);
    }
    expect(m.world.phase).toBe('over');
    goals += m.world.score[0] + m.world.score[1];
    shots += m.world.shots[0] + m.world.shots[1];
  }
  return { goals, shots };
};

describe('bigger players and nets on phones', () => {
  const usual = play(20);
  beforeAll(() => enlarge(ON_PHONES));
  afterAll(() => enlarge(1));

  it('grows the goalie with the net', () => {
    expect(bulk).toBe(ON_PHONES);
    expect(NET.halfWidth).toBeCloseTo(23 * ON_PHONES);
    expect(GOALIE.halfWidth / NET.halfWidth).toBeCloseTo(7.5 / 23);
  });

  it('keeps matches going, and about as hard to score in', () => {
    const phone = play(20);
    const rate = (r: typeof usual) => r.goals / r.shots;
    expect(phone.goals).toBeGreaterThan(20);
    expect(rate(phone) / rate(usual)).toBeGreaterThan(0.62);
    expect(rate(phone) / rate(usual)).toBeLessThan(1.55);
  });
});
