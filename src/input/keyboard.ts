import type { Input } from '../sim/types';
import { load, save } from '../store';

export interface KeySet {
  up: string;
  down: string;
  left: string;
  right: string;
  b1: string;
  b2: string;
  b3: string;
}

export const ACTIONS = ['up', 'left', 'down', 'right', 'b2', 'b1', 'b3'] as const;
export type Action = (typeof ACTIONS)[number];

/** Physical key positions, so the layout holds on any language keyboard. */
const DEFAULTS: readonly [KeySet, KeySet] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', b1: 'KeyN', b2: 'Space', b3: 'KeyB' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b1: 'KeyK', b2: 'KeyL', b3: 'KeyJ' },
];

export const PLAYER_KEYS: readonly [KeySet, KeySet] = [{ ...DEFAULTS[0] }, { ...DEFAULTS[1] }];

/** Keys people may pick. The rest are menu keys, or belong to the browser. */
const ALLOWED = /^(Key[A-Z]|Digit\d|Arrow\w+|Numpad\d|Space|ShiftLeft|ShiftRight|Comma|Period|Slash|Semicolon|Quote|Minus)$/;
/** Keys that always do the same thing. */
export const FIXED: Readonly<Record<string, string>> = { KeyP: 'PAUSE', KeyI: 'FRAME RATE' };
/** Keys that choose things on the menus can't turn the sound off as well. */
const MENUS = /^(Arrow\w+|Space|Key[WASD])$/;
export const canUse = (code: string, square = 0): boolean => ALLOWED.test(code) && !(code in FIXED) && !(square === MUTE && MENUS.test(code));

/** The controls screen has a square for each action of both sets, side by side, and then one for the mute key. */
export const MUTE = ACTIONS.length * 2;
const MUTE_KEY = 'KeyM';
let muteKey = MUTE_KEY;
export const keyAt = (square: number): string => (square === MUTE ? muteKey : PLAYER_KEYS[(square % 2) as 0 | 1][ACTIONS[square >> 1]!]);
/** The square that has a key, or -1. */
export const squareOf = (code: string): number => Array.from({ length: MUTE + 1 }, (_, i) => keyAt(i)).indexOf(code);

/** Brings back the keys that everybody starts with. */
export function resetKeys(): void {
  for (const i of [0, 1] as const) Object.assign(PLAYER_KEYS[i], DEFAULTS[i]);
  muteKey = MUTE_KEY;
  save('keys', '');
  save('mute-key', '');
}

/** Gives a square a new key. If another one has that key already nothing changes, and it says which. */
export function changeKey(square: number, code: string): number | null {
  const taken = squareOf(code);
  if (taken >= 0 && taken !== square) return taken;
  if (square === MUTE) save('mute-key', (muteKey = code));
  else {
    PLAYER_KEYS[(square % 2) as 0 | 1][ACTIONS[square >> 1]!] = code;
    save('keys', JSON.stringify(PLAYER_KEYS));
  }
  return null;
}

/** Keys chosen before switching players had one of its own: it gets the usual one, or else the first that is free. */
export function addSwap(sets: readonly KeySet[], mute: string): void {
  sets.forEach((set, i) => {
    if (set.b3) return;
    const taken = new Set([mute, ...sets.flatMap((k) => ACTIONS.map((a) => k[a]))]);
    set.b3 = [DEFAULTS[i as 0 | 1].b3, 'KeyB', 'KeyJ', 'KeyH', 'KeyG', 'KeyV', 'KeyU', 'KeyY', 'KeyT', 'KeyC', 'KeyX', 'KeyZ', 'KeyF', 'KeyR', 'KeyO'].find((code) => !taken.has(code))!;
  });
}

try {
  const saved = JSON.parse(load('keys') || 'null') as [KeySet, KeySet] | null;
  if (saved?.length === 2) addSwap(saved, load('mute-key') || MUTE_KEY);
  if (saved?.length === 2 && saved.every((k) => ACTIONS.every((a) => canUse(k[a])))) for (const i of [0, 1] as const) Object.assign(PLAYER_KEYS[i], saved[i]);
  const mute = load('mute-key') || MUTE_KEY;
  if (canUse(mute, MUTE)) muteKey = mute;
  // No key may ever do two things.
  if (new Set(Array.from({ length: MUTE + 1 }, (_, i) => keyAt(i))).size <= MUTE) resetKeys();
} catch {
  // Damaged setting: carry on with the keys that everybody starts with.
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
      if (e.code === 'Space' || squareOf(e.code) >= 0) e.preventDefault();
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
    out.b3 = down('b3');
  }

  /** Call after each simulation step has read the keys. */
  endStep(): void {
    this.tapped.clear();
  }
}
