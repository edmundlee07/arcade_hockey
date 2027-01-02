import { describe, expect, it } from 'vitest';
import { brandOf, Gamepads } from '../src/input/gamepad';
import type { PadPress } from '../src/input/gamepad';

const make = (id = 'Xbox Wireless Controller') => {
  const pad = { id, index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  const said: PadPress[] = [];
  const pads = new Gamepads((p) => said.push(p), () => [null, pad]);
  const press = (i: number, on = true) => (pad.buttons[i] = { pressed: on, value: on ? 1 : 0 });
  const read = () => {
    const out = { x: 0, y: 0, b1: false, b2: false, b3: false };
    pads.read(out);
    return out;
  };
  return { pad, pads, said, press, read };
};

describe('game controllers', () => {
  it('knows whose letters to show', () => {
    expect(brandOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(brandOf('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe('playstation');
    expect(brandOf('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('nintendo');
    expect(brandOf('Something nobody has heard of')).toBe('xbox');
  });

  it('skates at full speed whichever way the stick leans, and ignores a stick that wanders', () => {
    const { pad, pads, read } = make();
    pad.axes = [0.12, -0.2];
    pads.poll(0.016);
    expect(read()).toMatchObject({ x: 0, y: 0 });
    pad.axes = [0.5, -0.5];
    pads.poll(0.016);
    const { x, y } = read();
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(x).toBeGreaterThan(0);
    expect(y).toBeLessThan(0);
  });

  it('skates with the D-pad', () => {
    const { pads, press, read } = make();
    press(14);
    pads.poll(0.016);
    expect(read()).toMatchObject({ x: -1, y: 0 });
  });

  it('never misses a quick tap', () => {
    const { pads, press, read } = make();
    press(1);
    pads.poll(0.016);
    press(1, false);
    pads.poll(0.016);
    expect(read().b2).toBe(true);
    pads.endStep();
    expect(read().b2).toBe(false);
  });

  it('has a button each for passing, shooting and switching player', () => {
    for (const [i, want] of [[0, 'b1'], [1, 'b2'], [2, 'b3'], [3, 'b3'], [4, 'b3'], [5, 'b2'], [6, 'b1'], [7, 'b2']] as const) {
      const { pads, press, read } = make();
      press(i);
      pads.poll(0.016);
      const out = read();
      expect((['b1', 'b2', 'b3'] as const).filter((b) => out[b]), `button ${i}`).toEqual([want]);
    }
  });

  it('moves one line at a time through menus, then repeats', () => {
    const { pad, pads, said } = make();
    pad.axes = [0, 1];
    for (let i = 0; i < 12; i++) pads.poll(1 / 60);
    expect(said).toEqual(['down']);
    for (let i = 0; i < 40; i++) pads.poll(1 / 60);
    expect(said.length).toBeGreaterThan(3);
  });

  it('says each press once, with yes and no where each maker has them', () => {
    const xbox = make();
    xbox.press(0);
    for (let i = 0; i < 5; i++) xbox.pads.poll(0.016);
    expect(xbox.said).toEqual(['yes']);
    const nintendo = make('Pro Controller (Vendor: 057e)');
    nintendo.press(0);
    nintendo.pads.poll(0.016);
    expect(nintendo.said).toEqual(['no']);
  });
});
