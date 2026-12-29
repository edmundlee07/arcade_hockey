/**
 * Plays as a clumsy first-time player against each level: chases the puck,
 * mashes button 1, reacts late, shoots when near the net without aiming.
 * Run with: npm run newcomer
 */
import type { Level } from '../src/data/tuning';
import { STEP } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';
import { CENTER_X, goalLineY } from '../src/sim/rink';

const GAMES = 40;
const idle = { x: 0, y: 0, b1: false, b2: false };
const DELAY = Math.round(0.3 / STEP);

for (const level of ['easy', 'normal', 'hard'] as Level[]) {
  let us = 0;
  let them = 0;
  let wins = 0;
  let scored = 0;
  for (let n = 1; n <= GAMES; n++) {
    const m = createMatch([true, false], level, n * 31337);
    const queue = Array.from({ length: DELAY }, () => ({ ...idle }));
    let t = 0;
    while (m.world.phase !== 'over') {
      const { puck, skaters } = m.world;
      const me = skaters[m.control[0]]!;
      const mine = puck.owner === m.control[0];
      const goX = mine ? CENTER_X : puck.x;
      const goY = mine ? goalLineY(1) + 30 : puck.y;
      // Eight directions, like a keyboard.
      const snap = (v: number) => (Math.abs(v) < 8 ? 0 : Math.sign(v));
      queue.push({
        x: snap(goX - me.x), y: snap(goY - me.y),
        b1: !mine && t % 50 < 6, b2: mine && me.y - goalLineY(1) < 100 && t % 20 < 10,
      });
      stepMatch(m, [queue.shift()!, idle]);
      t++;
    }
    const [a, b] = m.world.score;
    us += a;
    them += b;
    wins += a > b ? 1 : 0;
    scored += a > 0 ? 1 : 0;
  }
  const avg = (v: number) => (v / GAMES).toFixed(1);
  console.log(`${level.padEnd(8)} average score ${avg(us)} - ${avg(them)}   wins ${Math.round((100 * wins) / GAMES)}%   scores at least once ${Math.round((100 * scored) / GAMES)}%`);
}
