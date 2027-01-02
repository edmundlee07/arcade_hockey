/**
 * Every team plays every other, home and away, to check none is too strong.
 * Run with: npm run teams
 * Pass "2/4" to play the second of four equal shares.
 */
import { TEAM_IDS } from '../src/data/teams';
import { createMatch, stepMatch } from '../src/sim/match';

const idle = { x: 0, y: 0, b1: false, b2: false, b3: false };
const ROUNDS = Number(process.argv[3] ?? 8);
const [part, parts] = (process.argv[2] ?? '1/1').split('/').map(Number) as [number, number];
const table = new Map(TEAM_IDS.map((id) => [id, { played: 0, won: 0, scored: 0, let: 0 }]));

let n = 0;
for (let round = 0; round < ROUNDS; round++) {
  for (const a of TEAM_IDS) {
    for (const b of TEAM_IDS) {
      if (a === b || ++n % parts !== part - 1) continue;
      const m = createMatch([false, false], 'normal', n * 7919, 'normal', [a, b]);
      while (m.world.phase !== 'over') stepMatch(m, [idle, idle]);
      const [x, y] = m.world.score;
      for (const [id, us, them] of [[a, x, y], [b, y, x]] as const) {
        const row = table.get(id)!;
        row.played++;
        row.won += us > them ? 1 : 0;
        row.scored += us;
        row.let += them;
      }
    }
  }
}
for (const [id, t] of table) console.log(id.padEnd(10), t.played, t.won, t.scored, t.let);
