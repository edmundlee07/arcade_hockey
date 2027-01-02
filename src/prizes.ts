import { ALL_WEARS, TEAM_IDS } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import { load, save } from './store';

/** The teams that have won the cup, and with it their championship sweater. */
export type Champs = readonly TeamId[];

export function loadChamps(): Champs {
  // The two older ones are from when there were other sweaters to win with the same cup.
  const kept = ['champs', 'retro', 'secret'].flatMap((key) => (load(key) ?? '').split(','));
  return TEAM_IDS.filter((t) => kept.includes(t));
}

export const saveChamps = (champs: Champs): void => save('champs', champs.join(','));

/** Everything a team has to wear. */
export const closet = (champs: Champs, team: TeamId): Wear[] => ALL_WEARS.filter((wear) => wear !== 'champs' || champs.includes(team));

/** Everybody who has won once this team has as well. */
export const crown = (champs: Champs, team: TeamId): Champs => TEAM_IDS.filter((t) => t === team || champs.includes(t));
