import type { Input } from '../sim/types';

export interface KeySet {
  up: string;
  down: string;
  left: string;
  right: string;
  b1: string;
  b2: string;
}

/** Physical key positions, so the layout holds on any language keyboard. */
export const PLAYER_KEYS: readonly [KeySet, KeySet] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', b1: 'KeyF', b2: 'KeyG' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', b1: 'KeyK', b2: 'KeyL' },
];

const GAME_KEYS = new Set(PLAYER_KEYS.flatMap((k) => Object.values(k)));

export class Keyboard {
  readonly held = new Set<string>();
  /** Keys pressed since the last step, so a very quick tap is never missed. */
  private readonly tapped = new Set<string>();

  constructor(private readonly onPress: (code: string) => void) {
    addEventListener('keydown', (e) => {
      // Leave browser shortcuts alone.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (GAME_KEYS.has(e.code) || e.code === 'Space') e.preventDefault();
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
    const down = (pick: (k: KeySet) => string) =>
      sets.some((k) => this.held.has(pick(k)) || this.tapped.has(pick(k)));
    out.x = (down((k) => k.right) ? 1 : 0) - (down((k) => k.left) ? 1 : 0);
    out.y = (down((k) => k.down) ? 1 : 0) - (down((k) => k.up) ? 1 : 0);
    out.b1 = down((k) => k.b1);
    out.b2 = down((k) => k.b2);
  }

  /** Call after each simulation step has read the keys. */
  endStep(): void {
    this.tapped.clear();
  }
}
