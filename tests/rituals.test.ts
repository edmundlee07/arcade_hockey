import { describe, expect, it } from 'vitest';
import { RINK, STEP } from '../src/data/tuning';
import { Effects } from '../src/render/effects';
import type { Stage } from '../src/render/stage';
import { Touches } from '../src/render/touches';
import { HONOURS, LASTS, LINEUPS, LIT, OPENING, THEIRS } from '../src/render/ceremony';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { threeStars } from '../src/sim/stars';
import type { GameEvent, Input } from '../src/sim/types';

const still = (): Input => ({ x: 0, y: 0, b1: false, b2: false, b3: false });
const game = (seed = 3): Match => createMatch([false, false], 'normal', seed, 'normal', ['owls', 'motors']);

describe('before and after a match', () => {
  it('brings out the visitors first, and shakes hands before the cup', () => {
    expect(LINEUPS).toEqual(['away', 'home']);
    expect(OPENING.slice(1)).toEqual(LINEUPS);
    for (const list of [HONOURS, THEIRS]) expect(list.indexOf('shake')).toBeLessThan(list.indexOf('lift'));
    // Every light is on in time to see who is under it.
    for (const [kind, times] of Object.entries(LIT)) expect(Math.max(...times)).toBeLessThan(LASTS[kind as keyof typeof LASTS] - 1);
  });

  it('picks three stars', () => {
    const m = game();
    Object.assign(m.world, { score: [4, 2], goals: [4, 2], shots: [12, 9], tally: [3, 1, 0, 1, 1, 0], helps: [0, 1, 2, 0, 0, 0] });
    const [first, second, third] = threeStars(m);
    expect(first).toMatchObject({ side: 0, who: 0, line: '3 GOALS' });
    expect(second).toMatchObject({ side: 0, who: 1, line: '1 GOAL, 1 ASSIST' });
    expect(third).toMatchObject({ side: 0, who: 2, line: '2 ASSISTS' });
    // A goalie who lets nothing in is hard to beat.
    Object.assign(m.world, { score: [1, 0], goals: [1, 0], shots: [6, 11], tally: [1, 0, 0, 0, 0, 0], helps: [0, 0, 0, 0, 0, 0] });
    expect(threeStars(m)[0]).toMatchObject({ side: 0, who: 3, line: '11 SAVES, SHUTOUT' });
  });

  it('counts who set up every goal', () => {
    const m = game(41);
    let helped = 0;
    for (let i = 0; i < 600 / STEP && m.world.phase !== 'over'; i++) {
      stepMatch(m, [still(), still()]);
      if (m.world.events.some((e) => e.type === 'goal')) helped += m.world.goal.assists.length;
    }
    expect(m.world.phase).toBe('over');
    expect(m.world.helps.reduce((a, b) => a + b)).toBe(helped);
    expect(threeStars(m)).toHaveLength(3);
  });
});

describe('the small touches', () => {
  const touches = (luck = 0) => {
    const stage = { where: 'arena', has: () => true } as unknown as Stage;
    const t = new Touches(stage, new Effects(), () => luck);
    const heard: string[] = [];
    t.onTouch = (what) => heard.push(what);
    return { t, heard };
  };
  const event = (e: Partial<GameEvent>): GameEvent => ({ type: 'shot', x: 240, y: 300, power: 1, ...e });
  const playing = () => {
    const m = game();
    while (m.world.phase !== 'play') stepMatch(m, [still(), still()]);
    const w = m.world;
    w.chain = [1];
    Object.assign(w.puck, { owner: -1, passTo: -1, vx: 0, vy: -400 });
    return w;
  };

  it('breaks a stick now and then, only on the hardest shots, and gives it back with the puck', () => {
    const w = playing();
    const { t, heard } = touches();
    t.onEvent(event({}), w, true);
    expect(heard).toEqual([]);
    t.update(30);
    t.onEvent(event({ power: 0.6 }), w, true);
    expect(heard).toEqual([]);
    t.onEvent(event({}), w, true);
    expect(heard).toEqual(['snap']);
    const s = { ...w.skaters[1]!, swing: 0, down: 0, burst: 0 };
    expect(t.stickless(1, s, w)).toBe(true);
    expect(t.stickless(0, s, w)).toBe(false);
    w.puck.owner = 1;
    expect(t.stickless(1, s, w)).toBe(false);
    w.puck.owner = -1;
    t.update(3);
    expect(t.stickless(1, s, w)).toBe(false);
    // Nobody breaks two in a row.
    t.onEvent(event({}), w, true);
    expect(heard).toEqual(['snap']);
  });

  it('bangs on the glass near a hit, and only there', () => {
    const w = playing();
    const { t, heard } = touches();
    t.onEvent(event({ type: 'hit', x: 240, y: 470, by: 0 }), w, true);
    expect(heard).toEqual([]);
    expect(t.benches[0]).toBeGreaterThan(0);
    t.onEvent(event({ type: 'hit', x: RINK.width - 24, y: 270, by: 0 }), w, true);
    expect(heard).toEqual(['bang']);
  });

  it('knocks the bottle off once, for a high goal', () => {
    const { t, heard } = touches();
    t.pop(240, 80, 2);
    expect(heard).toEqual([]);
    t.pop(240, 80, 16);
    t.pop(240, 80, 16);
    expect(heard).toEqual(['bottle']);
    t.tidy();
    t.pop(240, 80, 16);
    expect(heard).toHaveLength(2);
  });
});
