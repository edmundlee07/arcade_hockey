import { describe, expect, it } from 'vitest';
import { RINK } from '../src/data/tuning';
import { Camera, dotsFor } from '../src/render/camera';

/** Size of the rink picture in screen pixels. */
const SCREENS = [
  ['desktop', 1440, 810], ['large desktop', 1920, 950], ['phone upright', 1170, 1920], ['small phone', 750, 990],
  ['phone sideways', 2532, 1170], ['tablet', 1536, 1800],
  ['square window', 1000, 880],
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
    expect(Math.min(dots.width, dots.height)).toBeLessThan(560);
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

  it('always shows up the rink as up, and right as right', () => {
    for (const [x, y] of spots) {
      cam.cut();
      cam.track(x, y, 1, 1);
      const from = see(x, y);
      expect(see(x, y - 10)[1]).toBeGreaterThan(from[1]);
      expect(see(x + 10, y)[0]).toBeGreaterThan(from[0]);
    }
  });

  if (w > h * 0.82) {
    it('fits both side boards in at once', () => {
      cam.cut();
      cam.track(RINK.width / 2, RINK.height / 2, 1, 1);
      expect(see(0, RINK.height / 2 + 100)[0]).toBeGreaterThan(-1);
      expect(see(RINK.width, RINK.height / 2 + 100)[0]).toBeLessThan(1);
    });
  }
});
