import { ALL_WEARS, TEAM_IDS } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import { load, save } from './store';

/** What winning the cup has earned so far. */
export interface Prizes {
  /** Teams whose old sweaters are out of the attic: win the cup with a team to get theirs. */
  retro: readonly TeamId[];
  /** Teams whose secret sweaters have turned up. Any cup won with a team might do it. */
  secret: readonly TeamId[];
  /** How many cups each team has won without finding its secret one. */
  tries: Readonly<Partial<Record<TeamId, number>>>;
}

export interface Prize { kind: 'retro' | 'secret'; team: TeamId }

/** How often a cup turns up the secret sweater, and the cup that always does if none has before it. */
export const SECRET = { chance: 1 / 3, sure: 4 };

const teamsIn = (key: string): TeamId[] => {
  const kept = (load(key) ?? '').split(',');
  return TEAM_IDS.filter((t) => kept.includes(t));
};

export function loadPrizes(): Prizes {
  const kept = (load('tries') ?? '').split(',');
  return { retro: teamsIn('retro'), secret: teamsIn('secret'), tries: Object.fromEntries(TEAM_IDS.map((t, i) => [t, Math.max(0, Math.floor(Number(kept[i])) || 0)])) };
}

export function savePrizes(p: Prizes): void {
  save('retro', p.retro.join(','));
  save('secret', p.secret.join(','));
  save('tries', TEAM_IDS.map((t) => p.tries[t] ?? 0).join(','));
}

/** Everything a team has to wear. */
export const closet = (p: Pick<Prizes, 'retro' | 'secret'>, team: TeamId): Wear[] =>
  ALL_WEARS.filter((wear) => (wear !== 'retro' && wear !== 'secret') || p[wear].includes(team));

/** Whatever is new for winning the cup with this team, and everything won once that is added. `luck` is anything from 0 up to 1. */
export function win(had: Prizes, team: TeamId, luck: number): { prizes: Prizes; fresh: Prize[] } {
  const fresh: Prize[] = [];
  const tries = (had.tries[team] ?? 0) + 1;
  if (!had.retro.includes(team)) fresh.push({ kind: 'retro', team });
  if (!had.secret.includes(team) && (luck < SECRET.chance || tries >= SECRET.sure)) fresh.push({ kind: 'secret', team });
  const plus = (kind: Prize['kind']) => TEAM_IDS.filter((t) => had[kind].includes(t) || fresh.some((f) => f.kind === kind && f.team === t));
  return { prizes: { retro: plus('retro'), secret: plus('secret'), tries: { ...had.tries, [team]: tries } }, fresh };
}
