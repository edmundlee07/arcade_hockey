import { PLACE_IDS, PLACES } from './data/places';
import { closet } from './prizes';
import { ALL_WEARS, kitOf, WEARS, wearsFor } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import { keyAt, keyLabel, MUTE, PLAYER_KEYS } from './input/keyboard';
import { JERSEYS, KEY_SETS, squareName } from './render/renderer';
import type { Overlay } from './render/renderer';

/**
 * The game is one picture, which a screen reader can't see into. So whatever is
 * on the menus is also written down here in words, and read out as it changes.
 */

/** Words in capitals tend to be spelled out a letter at a time. */
export const plain = (text: string): string => text.toLowerCase().replace(/(^|[\s(])([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase());
/** Key caps have arrows and dots on them, which aren't read out as what they are called. */
const spokenKey = (code: string): string => {
  const arrow = /^Arrow(.+)$/.exec(code);
  if (arrow) return `${arrow[1]} Arrow`;
  const name = keyLabel(code);
  return /^\W$/.test(name) ? code : name.length > 1 ? plain(name) : name;
};
const sentence = (text: string): string => text.charAt(0) + text.slice(1).toLowerCase();
export const team = (id: TeamId): string => `${plain(kitOf(id).city)} ${plain(kitOf(id).name)}`;

export const scoreLine = (teams: readonly [TeamId, TeamId], score: readonly number[]): string =>
  teams.map((id, side) => `${plain(kitOf(id).name)} ${score[side]}`).join(', ');

/** What a line of the menu says, for lines that are only drawn. */
export function lineOf(o: Overlay, index: number): string {
  const text = o.menu?.items[index] ?? '';
  if (o.screen === 'teams' && index < 2) {
    const id = o.picks[index]!;
    const { speed, shot, hits, goalie } = kitOf(id);
    return `${index ? 'Other team' : 'Your team'}: ${team(id)}. Speed ${speed}, shot ${shot}, hits ${hits}, goalie ${goalie} out of 5`;
  }
  const jersey = (side: number, wear: Wear) => `${wear}, ${plain(JERSEYS[kitOf(o.picks[side]!).name]![ALL_WEARS.indexOf(wear)]!)}`;
  if (o.screen === 'jerseys' && !text) {
    const free = wearsFor(o.picks, o.wears[0]);
    if (index < 2) return `${index ? 'Their jersey' : 'Your jersey'}: ${jersey(index, index && !free.includes(o.wears[1]) ? free[0]! : o.wears[index]!)}`;
    const side = index < 4 + ALL_WEARS.length ? 0 : 1;
    const wear = side ? WEARS[index - 4 - ALL_WEARS.length]! : ALL_WEARS[index - 4]!;
    const locked = side ? !free.includes(wear) : !closet(o, o.picks[0]).includes(wear);
    // What a secret one is called would give it away.
    if (locked && wear === 'secret') return 'Your secret jersey, any cup final win might unlock it';
    return `${side ? 'Their' : 'Your'} ${jersey(side, wear)}${locked ? side ? ', too much like yours' : ', win the cup final to unlock' : ''}`;
  }
  if (o.screen === 'keys' && index <= MUTE) {
    return `${index === MUTE ? '' : `${plain(KEY_SETS[index % 2]!)}, `}${plain(squareName(index)).replace(' / ', ' or ')}: ${spokenKey(keyAt(index))}`;
  }
  if (o.screen === 'places' && index < PLACE_IDS.length) return `${plain(text)}. ${PLACES[PLACE_IDS[index]!].about.map(sentence).join(' ')}`;
  return plain(text.replace(/\s*< (.*) >$/, ': $1'));
}

/** What a screen is for, as it comes up. */
export function headingOf(o: Overlay, teams: readonly [TeamId, TeamId], score: readonly number[], duel = false): string {
  const keys = PLAYER_KEYS[o.soloSet];
  const skate = [keys.up, keys.left, keys.down, keys.right].map(spokenKey).join(', ');
  const press = o.touch ? '' : ' Press Enter to skip.';
  switch (o.screen) {
    case 'start': return `Ed's Studio presents Coast to Coast, an arcade hockey game. ${o.touch ? 'Tap' : 'Press any key'} to start.`;
    case 'title': return 'Main menu.';
    case 'places': return 'Pick your ice.';
    case 'teams': return 'Pick your team. Left and right change it.';
    case 'jerseys': return 'Pick your jersey. Left and right change it.';
    case 'loading': if (duel) return `Shootout. ${teams.map(team).join(' against ')}. ${o.touch ? 'Steer with your left thumb, and press on the right to shoot, or to dive when you are in goal.' : `Skate with ${skate}. ${spokenKey(keys.b2)} shoots, or dives when you are in goal.`}${press}`;
    return o.touch
      ? `${teams.map(team).join(' against ')}. Steer with your left thumb. On the right are shoot, which also hits, and pass, which also switches player.`
      : `${teams.map(team).join(' against ')}. Skate with ${skate}. ${spokenKey(keys.b2)} shoots or hits. ${spokenKey(keys.b1)} passes or switches player.${press}`;
    case 'scene': return `Ceremony.${press}`;
    case 'play': return 'Playing.';
    case 'paused': return `Paused. ${scoreLine(teams, score)}.`;
    case 'keys': return 'Controls. Pick one to change its key.';
    case 'prize': return `Unlocked: ${o.prize?.kind === 'secret' ? 'the secret' : 'an old'} jersey${o.prize ? ` for the ${team(o.prize.team)}` : ''}.`;
    case 'over': return `Final score: ${scoreLine(teams, score)}.`;
  }
}
