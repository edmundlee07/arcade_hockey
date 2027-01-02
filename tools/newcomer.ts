/**
 * Plays as two kinds of people against each level, to see how hard it is.
 *   newcomer: chases the puck, mashes buttons, reacts late, never aims
 *   regular:  reacts quicker, dodges, checks, passes and picks corners
 * Run with: npm run newcomer   (add "-- easy" for one level)
 */
import type { Level } from '../src/data/tuning';
import { LEVELS, STEP } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import type { Match } from '../src/sim/match';
import { CENTER_X, goalLineY } from '../src/sim/rink';
import type { Input } from '../src/sim/types';

const GAMES = 40;
const idle = { x: 0, y: 0, b1: false, b2: false, b3: false };
/** Eight directions, like a keyboard. */
const snap = (v: number) => (Math.abs(v) < 8 ? 0 : Math.sign(v));

function newcomer(m: Match, t: number): Input {
  const { puck, skaters } = m.world;
  const me = skaters[m.control[0]]!;
  const mine = puck.owner === m.control[0];
  return {
    x: snap((mine ? CENTER_X : puck.x) - me.x),
    y: snap((mine ? goalLineY(1) + 30 : puck.y) - me.y),
    b1: !mine && t % 50 < 6 && Math.hypot(puck.x - me.x, puck.y - me.y) < 40,
    b3: !mine && t % 50 < 6 && Math.hypot(puck.x - me.x, puck.y - me.y) >= 40,
    b2: m.world.phase === 'fight' ? t % 12 < 6 : mine && me.y - goalLineY(1) < 100 && t % 20 < 10,
  };
}

function regular(m: Match, t: number): Input {
  const { puck, skaters, goalies, phase } = m.world;
  if (phase === 'fight') return { ...idle, b2: t % 10 < 5 };
  if (phase === 'drop') return { ...idle, b1: true };
  if (phase === 'lineup') return idle;
  const me = skaters[m.control[0]]!;
  const mine = puck.owner === m.control[0];
  const line = goalLineY(1);
  const foes = skaters.filter((s) => s.side === 1 && s.down <= 0 && s.out <= 0);
  if (!mine) {
    const carrier = foes.find((s) => skaters.indexOf(s) === puck.owner);
    const near = Math.hypot(puck.x - me.x, puck.y - me.y);
    return {
      x: snap(puck.x + puck.vx * 0.2 - me.x), y: snap(puck.y + puck.vy * 0.2 - me.y),
      b1: near < 34 && t % 40 < 5, b3: near > 90 && t % 40 < 5, b2: !!carrier && near < 60 && t % 60 < 8,
    };
  }
  const close = me.y - line;
  const goalie = goalies[1]!;
  if (close < 95 && Math.abs(me.x - CENTER_X) < 90) {
    // Hold for a moment, then let go towards the open side.
    return { x: goalie.x > CENTER_X ? -1 : 1, y: 0, b1: false, b2: t % 24 < 14, b3: false };
  }
  const block = foes.find((s) => me.y - s.y > 0 && me.y - s.y < 70 && Math.abs(s.x - me.x) < 34);
  const mate = skaters.some((s) => s.side === 0 && s !== me && s.y < me.y - 40);
  if (block && mate && t % 90 < 6) return { x: 0, y: -1, b1: true, b2: false, b3: false };
  return { x: block ? (block.x > me.x ? -1 : 1) : snap(CENTER_X - me.x), y: -1, b1: false, b2: false, b3: false };
}

const only = process.argv[2] as Level | undefined;
for (const level of only ? [only] : (Object.keys(LEVELS).filter((l) => l !== 'mate') as Level[])) {
  for (const [name, play, delay] of [['newcomer', newcomer, 0.3], ['regular', regular, 0.18]] as const) {
    let us = 0;
    let them = 0;
    let wins = 0;
    let scored = 0;
    for (let n = 1; n <= GAMES; n++) {
      const m = createMatch([true, false], level, n * 31337);
      const queue: Input[] = Array.from({ length: Math.round(delay / STEP) }, () => ({ ...idle }));
      for (let t = 0; m.world.phase !== 'over'; t++) {
        queue.push(play(m, t));
        stepMatch(m, [queue.shift()!, idle]);
      }
      const [a, b] = m.world.score;
      us += a;
      them += b;
      wins += a > b ? 1 : 0;
      scored += a > 0 ? 1 : 0;
    }
    const avg = (v: number) => (v / GAMES).toFixed(1);
    console.log(`${level.padEnd(7)} ${name.padEnd(9)} average ${avg(us)} - ${avg(them)}   wins ${Math.round((100 * wins) / GAMES)}%   scores in ${Math.round((100 * scored) / GAMES)}%`);
  }
}
