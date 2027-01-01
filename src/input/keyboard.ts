import type { Input } from '../sim/types';
import { load, save } from '../store';

export interface KeySet {
  up: string;
  down: string;
  left: string;
  right: string;
  b1: string;
  b2: string;
}

export const ACTIONS = ['up', 'left', 'down', 'right', 'b2', 'b1'] as const;
export type Action = (typeof ACTIONS)[number];

/** Physical key positions, so the layout holds on any language keyboard. */
const DEFAULTS: readonly [KeySet, KeySet] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', b1: 'KeyN', b2: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b1: 'KeyK', b2: 'KeyL' },
];

export const PLAYER_KEYS: readonly [KeySet, KeySet] = [{ ...DEFAULTS[0] }, { ...DEFAULTS[1] }];

/** Keys people may pick. The rest are menu keys, or belong to the browser. */
const ALLOWED = /^(Key[A-Z]|Digit\d|Arrow\w+|Numpad\d|Space|ShiftLeft|ShiftRight|Comma|Period|Slash|Semicolon|Quote|Minus)$/;
const TAKEN = new Set(['KeyP', 'KeyM', 'KeyI']);
export const canUse = (code: string): boolean => ALLOWED.test(code) && !TAKEN.has(code);

/** Null brings back the usual keys. */
export function setKeys(sets: readonly [KeySet, KeySet] | null): void {
  for (const i of [0, 1] as const) Object.assign(PLAYER_KEYS[i], (sets ?? DEFAULTS)[i]);
  save('keys', sets ? JSON.stringify(sets) : '');
}

/**
 * Gives one action a new key. If another action had that key, it gets the old
 * one, so no key ever does two things. Returns the action that had to swap.
 */
export function changeKey(player: 0 | 1, action: Action, code: string): [0 | 1, Action] | null {
  const old = PLAYER_KEYS[player][action];
  if (old === code) return null;
  let swapped: [0 | 1, Action] | null = null;
  for (const who of [0, 1] as const) {
    for (const a of ACTIONS) {
      if (PLAYER_KEYS[who][a] !== code) continue;
      PLAYER_KEYS[who][a] = old;
      swapped = [who, a];
    }
  }
  PLAYER_KEYS[player][action] = code;
  save('keys', JSON.stringify(PLAYER_KEYS));
  return swapped;
}

try {
  const saved = JSON.parse(load('keys') || 'null') as [KeySet, KeySet] | null;
  if (saved?.length === 2 && saved.every((k) => ACTIONS.every((a) => canUse(k[a])))) setKeys(saved);
} catch {
  // Damaged setting: carry on with the usual keys.
}

const LONG: Record<string, string> = { Space: 'SPACE', ShiftLeft: 'L SHIFT', ShiftRight: 'R SHIFT' };
const SHORT: Record<string, string> = { Space: 'SP', ShiftLeft: 'LS', ShiftRight: 'RS' };

/** What to print on a key cap. `short` keeps it to one or two letters. */
export const keyLabel = (code: string, short = false): string =>
  (short ? SHORT : LONG)[code]
  ?? ({ ArrowUp: '^', ArrowDown: '_', ArrowLeft: '<', ArrowRight: '>', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Minus: '-' })[code]
  ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'N');

const PASSING = /^(Tab|CapsLock|NumLock|ScrollLock|ContextMenu|PrintScreen|Fn|F\d+|(Shift|Control|Alt|Meta|OS)(Left|Right)|(Audio|Media|Browser|Launch).*)$/;
/** Whether a key is for getting around a page or a computer, and so not "any key" to start a game with. */
export const isPassing = (code: string): boolean => PASSING.test(code);

export class Keyboard {
  readonly held = new Set<string>();
  /** Keys pressed since the last step, so a very quick tap is never missed. */
  private readonly tapped = new Set<string>();

  /** `asking` is whether the next key is the one somebody is choosing, whatever it would do otherwise. */
  constructor(private readonly onPress: (code: string) => void, asking: () => boolean) {
    /** A key that was chosen, and mustn't press the button it was on as it is let go. */
    let chosen = '';
    addEventListener('keydown', (e) => {
      // Leave browser shortcuts alone.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // These press the button that they are on, which does the rest.
      if (e.target instanceof HTMLButtonElement && /^(Enter|NumpadEnter|Space)$/.test(e.code)) {
        if (!asking() && e.code !== chosen) return;
        e.preventDefault();
        chosen = e.code;
      }
      if (e.code === 'Space' || PLAYER_KEYS.some((k) => ACTIONS.some((a) => k[a] === e.code))) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.tapped.add(e.code);
      this.onPress(e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.code === chosen) {
        e.preventDefault();
        chosen = '';
      }
      this.held.delete(e.code);
    });
    addEventListener('blur', () => this.clear());
  }

  clear(): void {
    this.held.clear();
    this.tapped.clear();
  }

  /** Reads one player's keys, or both sets together for a solo game. */
  read(sets: readonly KeySet[], out: Input): void {
    const down = (pick: keyof KeySet) =>
      sets.some((k) => this.held.has(k[pick]) || this.tapped.has(k[pick]));
    out.x = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);
    out.y = (down('down') ? 1 : 0) - (down('up') ? 1 : 0);
    out.b1 = down('b1');
    out.b2 = down('b2');
  }

  /** Call after each simulation step has read the keys. */
  endStep(): void {
    this.tapped.clear();
  }
}
