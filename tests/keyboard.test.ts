import { afterEach, describe, expect, it, vi } from 'vitest';
import { Keyboard } from '../src/input/keyboard';

/** Just enough of a page to press keys on. */
class Button {}
function page(asking: () => boolean) {
  const on: Record<string, (e: unknown) => void> = {};
  vi.stubGlobal('addEventListener', (kind: string, f: (e: unknown) => void) => (on[kind] = f));
  vi.stubGlobal('HTMLButtonElement', Button);
  const pressed: string[] = [];
  const keys = new Keyboard((code) => pressed.push(code), asking);
  /** Returns whether the browser was stopped from doing what it does with that key. */
  const send = (kind: 'keydown' | 'keyup', code: string, target: unknown = null) => {
    let stopped = false;
    on[kind]!({ code, target, repeat: false, preventDefault: () => (stopped = true) });
    return stopped;
  };
  return { pressed, keys, send };
}
afterEach(() => vi.unstubAllGlobals());

describe('keys on a screen reader button', () => {
  it('leaves Enter and Space to the button', () => {
    const { pressed, send } = page(() => false);
    for (const code of ['Enter', 'Space']) {
      expect(send('keydown', code, new Button())).toBe(false);
      expect(send('keyup', code, new Button())).toBe(false);
    }
    expect(pressed).toEqual([]);
    send('keydown', 'KeyW', new Button());
    expect(pressed).toEqual(['KeyW']);
  });

  it('takes Space as the new key for something, without pressing the button as well', () => {
    let asking = true;
    const { pressed, send } = page(() => asking);
    expect(send('keydown', 'Space', new Button())).toBe(true);
    expect(pressed).toEqual(['Space']);
    asking = false;
    expect(send('keyup', 'Space', new Button())).toBe(true);
    // And from then on it is the button's again.
    expect(send('keydown', 'Space', new Button())).toBe(false);
  });
});
