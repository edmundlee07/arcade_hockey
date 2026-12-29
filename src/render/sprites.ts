import { STICK } from '../data/tuning';
import { C } from './palette';
import { makeCanvas } from './text';

/** Stand-in players, drawn by code. Real pixel art replaces these in stage 4. */
export const DIRECTIONS = 32;
export const SPRITE = 48;
export enum Pose { Glide, StrideLeft, StrideRight, Windup, Swing }
const POSES = 5;

const INK = [11, 35, 41];

/** Snaps soft edges to solid pixels in the given colours, then adds an outline. */
function pixelate(g: CanvasRenderingContext2D, size: number, colors: readonly string[]): void {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  const rgb = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 120) {
      d[i + 3] = 0;
      continue;
    }
    let best = rgb[0]!;
    let bestD = Infinity;
    for (const c of rgb) {
      const e = (d[i]! - c[0]!) ** 2 + (d[i + 1]! - c[1]!) ** 2 + (d[i + 2]! - c[2]!) ** 2;
      if (e < bestD) {
        best = c;
        bestD = e;
      }
    }
    d.set([best[0]!, best[1]!, best[2]!, 255], i);
  }
  const solid = new Uint8Array(size * size);
  for (let i = 0; i < solid.length; i++) solid[i] = d[i * 4 + 3]! ? 1 : 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      if (!solid[i] && (solid[i - 1] || solid[i + 1] || solid[i - size] || solid[i + size])) {
        d.set([INK[0]!, INK[1]!, INK[2]!, 255], i * 4);
      }
    }
  }
  g.putImageData(img, 0, 0);
}

const SKATER_COLORS = [C.jersey, C.jerseyDark, C.pants, C.skin, C.stick, C.helmet, C.white, C.ink];

function drawSkater(g: CanvasRenderingContext2D, angle: number, pose: Pose): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // `f` is forward, `r` is to the player's right, `up` is height off the ice.
  const at = (f: number, r: number, up = 0): [number, number] =>
    [f * cos - r * sin, (f * sin + r * cos) * 0.92 - up];
  const blob = (f: number, r: number, up: number, rf: number, rr: number, color: string) => {
    const [x, y] = at(f, r, up);
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rf, rr, angle, 0, 7);
    g.fill();
  };
  const line = (a: [number, number], b: [number, number], width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.stroke();
  };

  const stride = pose === Pose.StrideLeft ? 1 : pose === Pose.StrideRight ? -1 : 0;
  blob(1 - stride * 4, 4 + (stride < 0 ? 1.5 : 0), 0, 4.2, 1.9, C.helmet);
  blob(1 + stride * 4, -4 - (stride > 0 ? 1.5 : 0), 0, 4.2, 1.9, C.helmet);
  blob(-0.5, 0, 3, 4, 5.4, C.pants);

  // The blade ends where the puck sits, except while swinging.
  const swing = pose === Pose.Windup ? 1.9 : pose === Pose.Swing ? -0.75 : 0;
  const reach = STICK.reach - 1;
  const blade = at(Math.cos(swing) * reach, Math.sin(swing) * reach, pose === Pose.Windup ? 5 : 0);
  const hands = at(5, swing > 0 ? 4 : 2, 5);
  line(hands, blade, 1.7, C.stick);
  const [bx, by] = blade;
  line([bx - sin * -2, by - cos * 2], [bx + sin * -2.5, by + cos * 2.5], 2, C.stick);

  blob(-0.5, 0, 5.5, 5.4, 8.4, C.jerseyDark);
  blob(0, 0, 8, 5.4, 8.4, C.jersey);
  blob(-3, 0, 8, 1, 6, C.white);
  blob(5, swing > 0 ? 4 : 2.4, 6, 2, 2, C.helmet);
  blob(5, -1.6, 6, 2, 2, C.helmet);
  blob(2, 0, 12.5, 3.2, 3, C.skin);
  blob(0, 0, 14, 3.7, 3.7, C.white);
  blob(-0.6, 0, 15.5, 3, 0.8, C.jersey);
}

/** Every direction and pose in one image. */
export function paintSkaters(): HTMLCanvasElement {
  const [sheet, out] = makeCanvas(SPRITE * DIRECTIONS, SPRITE * POSES);
  const [, g] = makeCanvas(SPRITE, SPRITE);
  for (let pose = 0; pose < POSES; pose++) {
    for (let i = 0; i < DIRECTIONS; i++) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, SPRITE, SPRITE);
      g.translate(SPRITE / 2, SPRITE / 2 + 4);
      drawSkater(g, (i / DIRECTIONS) * Math.PI * 2, pose);
      pixelate(g, SPRITE, SKATER_COLORS);
      out.drawImage(g.canvas, i * SPRITE, pose * SPRITE);
    }
  }
  return sheet;
}

const GOALIE_COLORS = [C.goalie, C.goalieDark, C.pads, C.helmet, C.white, C.stick, C.skin, C.ink];

/** Goalies: columns are facing down then up, rows are ready then saving. */
export function paintGoalies(): HTMLCanvasElement {
  const [sheet, out] = makeCanvas(SPRITE * 2, SPRITE * 2);
  const [, g] = makeCanvas(SPRITE, SPRITE);
  for (let save = 0; save < 2; save++) {
    for (let up = 0; up < 2; up++) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, SPRITE, SPRITE);
      g.translate(SPRITE / 2, SPRITE / 2 + 4);
      const front = up ? -1 : 1;
      const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
      };
      const spread = save ? 3 : 0;
      const padY = up ? -4 : -3;
      box(-8 - spread, padY, 7, 8, 2, C.pads);
      box(1 + spread, padY, 7, 8, 2, C.pads);
      box(-7, -14, 14, 12, 5, C.goalieDark);
      box(-6.5, -15, 13, 10, 5, C.goalie);
      box(-11 - spread, -10 + front * 2, 5, 6, 1.5, C.pads);
      box(6 + spread, -10 + front * 2, 6, 6, 3, C.stick);
      box(-9, front > 0 ? 3 : -6, 18, 2, 0, C.stick);
      box(-4, -20, 8, 8, 4, C.white);
      if (!up) {
        box(-3, -17, 6, 3, 1, C.helmet);
      }
      pixelate(g, SPRITE, GOALIE_COLORS);
      out.drawImage(g.canvas, up * SPRITE, save * SPRITE);
    }
  }
  return sheet;
}
