/**
 * Plays computer-against-computer matches and prints the averages.
 * Run with: npm run season
 */
import type { Level } from '../src/data/tuning';
import { RINK, STEP } from '../src/data/tuning';
import { createMatch, stepMatch } from '../src/sim/match';

const idle = { x: 0, y: 0, b1: false, b2: false, b3: false };
const GAMES = 40;
const ALL: [Level, Level][] = [['normal', 'normal'], ['easy', 'easy'], ['hard', 'hard'], ['normal', 'easy'], ['normal', 'hard']];
/** Pass a row number to run just that one, so rows can run side by side. */
const only = process.argv[2] === undefined ? ALL : [ALL[Number(process.argv[2])]!];

if (only.length > 1) console.log('top     bottom    goals   shots   steals  passes  one-timers    hits  fights  bottom wins  overtime  minutes');
for (const [bottom, top] of only) {
  const t = { goals: 0, shots: 0, steals: 0, hits: 0, fights: 0, passes: 0, one: 0, wins: 0, ot: 0, time: 0 };
  // Shots and goals by distance, then for one-timers.
  const from = [[0, 0], [0, 0], [0, 0], [0, 0]];
  for (let n = 1; n <= GAMES; n++) {
    const m = createMatch([false, false], top, n * 7919, bottom);
    let seen = 0;
    let last = from[0]!;
    while (m.world.phase !== 'over' && t.time < 1e6) {
      stepMatch(m, [idle, idle]);
      t.time += STEP;
      for (const e of m.world.events) {
        if (e.type === 'steal') t.steals++;
        if (e.type === 'pass') t.passes++;
        if (e.type === 'gloves') t.fights++;
        if (e.type === 'shot') {
          const depth = Math.min(Math.abs(e.y - RINK.goalLine), Math.abs(RINK.height - RINK.goalLine - e.y));
          last = from[e.power === 1 && m.oneTimers[0] + m.oneTimers[1] > seen ? 3 : depth < 50 ? 0 : depth < 90 ? 1 : 2]!;
          last[0]!++;
          seen = m.oneTimers[0] + m.oneTimers[1];
        }
        if (e.type === 'goal') last[1]!++;
      }
    }
    const w = m.world;
    t.goals += w.goals[0] + w.goals[1];
    t.shots += w.shots[0] + w.shots[1];
    t.hits += m.hits[0] + m.hits[1];
    t.one += m.oneTimers[0] + m.oneTimers[1];
    t.wins += w.score[0] > w.score[1] ? 1 : 0;
    t.ot += m.period > 3 ? 1 : 0;
  }
  const avg = (v: number) => (v / GAMES).toFixed(1).padStart(7);
  console.log(`${top.padEnd(8)}${bottom.padEnd(8)}${avg(t.goals)} ${avg(t.shots)} ${avg(t.steals)} ${avg(t.passes)} ${avg(t.one)}    ${avg(t.hits)} ${avg(t.fights)}      ${Math.round((100 * t.wins) / GAMES)}%         ${t.ot}     ${avg(t.time / 60)}`);
  const rate = (name: string, [shots, goals]: number[]) => `${name} ${shots} shots ${Math.round((100 * goals!) / Math.max(1, shots!))}% in`;
  console.log(`        close: ${rate('', from[0]!)}   middle: ${rate('', from[1]!)}   far: ${rate('', from[2]!)}   one-timers: ${rate('', from[3]!)}`);
}
