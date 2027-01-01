import { describe, expect, it } from 'vitest';
import { Camera } from '../src/render/camera';
import { goalLineY } from '../src/sim/rink';

/** Where a point is up and down the picture, from -1 to 1. */
const up = (cam: Camera, y: number, z: number): number => {
  const out: [number, number] = [0, 0];
  cam.project(240, y, z, out);
  return out[1];
};

describe('the view of a shootout', () => {
  const line = goalLineY(1);
  for (const [name, width, height] of [['a desktop', 480, 300], ['a phone on its side', 422, 196], ['an upright phone', 390, 508], ['a tall phone', 234, 412]] as const) {
    it(`fits the shooter and the goalie on ${name}`, () => {
      const cam = new Camera();
      cam.fit(width, height);
      for (const near of [line + 30, line + 120, line + 220, line + 380]) {
        const zoom = Math.min(0.3, cam.fitting(line, 58, 0.6, near, -0.8));
        const [from, to] = cam.between(line, 58, 0.6, near, -0.8, zoom);
        expect(from).toBeLessThanOrEqual(to + 0.01);
        for (const aim of [from, to]) {
          cam.cut();
          cam.zoom = zoom;
          cam.track(240, aim, 5, 0.016, 0, 0, true);
          expect(up(cam, line, 58)).toBeLessThanOrEqual(0.601);
          expect(up(cam, near, 0)).toBeGreaterThanOrEqual(-0.801);
        }
      }
    });
  }
});
