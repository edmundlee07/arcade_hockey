import { TEAM_IDS } from './data/teams';
import type { TeamId } from './data/teams';
import type { Level } from './data/tuning';
import { load, save } from './store';

/** What winning the cup has earned so far. */
export interface Prizes {
  /** Teams whose old sweaters are out of the attic: win the cup with a team to get theirs. */
  retro: readonly TeamId[];
  /** The gold puck, for winning the cup on one of the two hardest levels, and whether it is the one in use. */
  gold: boolean;
  golden: boolean;
}

export type Prize = { kind: 'retro'; team: TeamId } | { kind: 'gold' };

export function loadPrizes(): Prizes {
  const kept = (load('retro') ?? '').split(',');
  const gold = load('gold') === 'yes';
  return { retro: TEAM_IDS.filter((t) => kept.includes(t)), gold, golden: gold && load('puck') === 'gold' };
}

export function savePrizes(p: Prizes): void {
  save('retro', p.retro.join(','));
  save('gold', p.gold ? 'yes' : '');
  save('puck', p.golden ? 'gold' : 'black');
}

/** Whatever is new for winning the cup with this team at this level, and everything won once that is added. */
export function win(had: Prizes, team: TeamId, level: Level): { prizes: Prizes; fresh: Prize[] } {
  const fresh: Prize[] = [];
  if (!had.retro.includes(team)) fresh.push({ kind: 'retro', team });
  const gold = level === 'hard' || level === 'fame';
  if (gold && !had.gold) fresh.push({ kind: 'gold' });
  return {
    prizes: { ...had, retro: TEAM_IDS.filter((t) => t === team || had.retro.includes(t)), gold: had.gold || gold },
    fresh,
  };
}
