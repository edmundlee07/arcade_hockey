import { describe, expect, it } from 'vitest';
import { RINK } from '../src/data/tuning';
import { Camera, dotsFor, RISE } from '../src/render/camera';

/** Size of the rink picture in screen pixels. */
const SCREENS = [
  ['desktop', 1440, 810], ['large desktop', 1920, 950], ['phone upright', 1170, 1920], ['small phone', 750, 990],
  ['phone sideways', 2532, 1170], ['tablet', 1536, 1800],
] as const;

/** Every spot the puck can be, roughly. */
const spots: [number, number][] = [];
for (let x = 12; x <= RINK.width - 12; x += 28) for (let y = 12; y <= RINK.height - 12; y += 29) spots.push([x, y]);

describe.each(SCREENS)('camera on a %s screen', (_name, w, h) => {
  const dots = dotsFor(w, h);
  const cam = new Camera();
  cam.fit(dots.width, dots.height);
  const see = (x: number, y: number): [number, number] => {
    const at: [number, number] = [0, 0];
    cam.project(x, y, 0, at);
    return at;
  };

  it('fills the screen with a sensible number of square dots', () => {
    expect(dots.width * dots.size).toBeGreaterThanOrEqual(w);
    expect(dots.height * dots.size).toBeGreaterThanOrEqual(h);
    expect(Math.min(dots.width, dots.height)).toBeGreaterThan(230);
    expect(Math.min(dots.width, dots.height)).toBeLessThan(400);
  });

  it('keeps the puck in the picture', () => {
    for (const [x, y] of spots) {
      cam.cut();
      cam.track(x, y, 1, 1);
      const at = see(x, y);
      expect(Math.abs(at[0]), `across at ${x},${y}`).toBeLessThan(0.95);
      expect(Math.abs(at[1]), `up at ${x},${y}`).toBeLessThan(0.95);
    }
  });

  it('shows up the rink as up, right as right, and one unit as one dot', () => {
    cam.cut();
    cam.track(200, 400, 1, 1);
    const [from, up, right] = [see(200, 400), see(200, 390), see(210, 400)];
    expect((up[1] - from[1]) * (dots.height / 2)).toBeCloseTo(10 * RISE, 3);
    expect((right[0] - from[0]) * (dots.width / 2)).toBeCloseTo(10, 3);
  });

  it('only moves by whole dots', () => {
    cam.cut();
    cam.track(203.3, 407.7, 1, 1);
    const at = see(0, 0);
    const [px, py] = [(at[0] * dots.width) / 2, (at[1] * dots.height) / 2];
    expect(Math.abs(px - Math.round(px))).toBeLessThan(1e-6);
    expect(Math.abs(py - Math.round(py))).toBeLessThan(1e-6);
  });
});
