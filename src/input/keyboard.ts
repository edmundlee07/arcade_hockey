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

/** Physical key positions, so the layout holds on any language keyboard. */
const DEFAULTS: readonly [KeySet, KeySet] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', b1: 'KeyF', b2: 'KeyG' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b1: 'KeyK', b2: 'KeyL' },
];

export const PLAYER_KEYS: readonly [KeySet, KeySet] = [{ ...DEFAULTS[0] }, { ...DEFAULTS[1] }];

/** Keys people may pick. The rest are menu keys, or belong to the browser. */
const ALLOWED = /^(Key[A-Z]|Digit\d|Arrow\w+|Numpad\d|Space|ShiftLeft|ShiftRight)$/;
const TAKEN = new Set(['KeyP', 'KeyM', 'KeyI']);
export const canUse = (code: string): boolean => ALLOWED.test(code) && !TAKEN.has(code);

export function setKeys(sets: readonly [KeySet, KeySet] | null): void {
  for (const i of [0, 1] as const) Object.assign(PLAYER_KEYS[i], (sets ?? DEFAULTS)[i]);
  save('keys', sets ? JSON.stringify(sets) : '');
}

try {
  const saved = JSON.parse(load('keys') || 'null') as [KeySet, KeySet] | null;
  if (saved?.length === 2 && saved.every((k) => ACTIONS.every((a) => canUse(k[a])))) setKeys(saved);
} catch {
  // Damaged setting: carry on with the usual keys.
}

/** What to print on a key cap: one or two letters. */
export const keyLabel = (code: string): string =>
  ({ ArrowUp: '^', ArrowDown: '_', ArrowLeft: '<', ArrowRight: '>', Space: 'SP', ShiftLeft: 'LS', ShiftRight: 'RS' })[code]
  ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'N');

export class Keyboard {
  readonly held = new Set<string>();
  /** Keys pressed since the last step, so a very quick tap is never missed. */
  private readonly tapped = new Set<string>();

  constructor(private readonly onPress: (code: string) => void) {
    addEventListener('keydown', (e) => {
      // Leave browser shortcuts alone.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' || PLAYER_KEYS.some((k) => ACTIONS.some((a) => k[a] === e.code))) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.tapped.add(e.code);
      this.onPress(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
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
