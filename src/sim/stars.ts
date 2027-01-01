import type { Match } from './match';
import type { Side } from './types';

/** One of the three best players of a match. `who` is 0 to 2 for skaters and 3 for the goalie. */
export interface Star { side: Side; who: number; worth: number; line: string }

const count = (n: number, one: string, many = `${one}S`): string => `${n} ${n === 1 ? one : many}`;

/** The three best players, best first. Goals count most, then setting them up, then stopping them. */
export function threeStars(m: Match): Star[] {
  const { tally, helps, goals, shots, score } = m.world;
  const winner: Side = score[0] > score[1] ? 0 : 1;
  const all: Star[] = [];
  for (const side of [0, 1] as const) {
    const foe = side ? 0 : 1;
    const won = side === winner ? 1 : 0;
    for (let who = 0; who < 3; who++) {
      const [g, a] = [tally[side * 3 + who]!, helps[side * 3 + who]!];
      const line = [g ? count(g, 'GOAL') : '', a ? count(a, 'ASSIST') : ''].filter(Boolean).join(', ') || (won ? 'HARD WORK' : 'NEVER GAVE UP');
      all.push({ side, who, worth: g * 3 + a * 2 + won * 0.9, line });
    }
    const saves = Math.max(0, shots[foe] - goals[foe]);
    const shut = goals[foe] === 0 && shots[foe] > 0;
    all.push({ side, who: 3, worth: saves * 0.5 - goals[foe] * 0.6 + (shut ? 3 : 0) + won, line: shut ? `${count(saves, 'SAVE')}, SHUTOUT` : count(saves, 'SAVE') });
  }
  return all.sort((a, b) => b.worth - a.worth).slice(0, 3);
}
