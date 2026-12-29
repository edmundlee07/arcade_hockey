import { describe, expect, it } from 'vitest';
import { RINK } from '../src/data/tuning';
import { Camera } from '../src/render/camera';

const SCREENS = [['desktop', 1440, 810], ['phone upright', 390, 640], ['tall phone', 390, 820], ['tablet', 768, 900], ['phone sideways', 844, 390]] as const;

/** Every spot the puck can be, roughly. */
const spots: [number, number][] = [];
for (let x = 12; x <= RINK.width - 12; x += 28) for (let y = 12; y <= RINK.height - 12; y += 29) spots.push([x, y]);

describe.each(SCREENS)('camera on a %s screen', (_name, w, h) => {
  for (const both of [false, true]) {
    it(`keeps the puck in the picture with ${both ? 'two people' : 'one person'}`, () => {
      const cam = new Camera();
      cam.fit(w, h);
      const at: [number, number, number] = [0, 0, 0];
      for (const [x, y] of spots) {
        cam.cut();
        cam.follow(cam.playing(x, y, both), 1, 1);
        cam.project(x, y, 0, at);
        expect(Math.abs(at[0]), `across at ${x},${y}`).toBeLessThan(0.95);
        expect(Math.abs(at[1]), `up at ${x},${y}`).toBeLessThan(0.95);
      }
    });
  }

  it('always shows up the rink as up, and right as right', () => {
    const cam = new Camera();
    cam.fit(w, h);
    const from: [number, number, number] = [0, 0, 0];
    const to: [number, number, number] = [0, 0, 0];
    for (const [x, y] of spots) {
      cam.cut();
      cam.follow(cam.playing(x, y, false), 1, 1);
      cam.project(x, y, 0, from);
      cam.project(x, y - 10, 0, to);
      expect(to[1]).toBeGreaterThan(from[1]);
      cam.project(x + 10, y, 0, to);
      expect(to[0]).toBeGreaterThan(from[0]);
    }
  });
});
