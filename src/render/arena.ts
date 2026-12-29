import { NET, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import { C, CROWD } from './palette';
import { makeCanvas } from './text';

/** Strip of crowd shown beyond each end of the rink. */
export const END_MARGIN = 34;

/** Same picture every time, whatever the window size. */
function scatter(seed: number) {
  let n = seed;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
}

/** Paints the whole arena once. After that it is a single image to copy. */
export function paintArena(width: number): HTMLCanvasElement {
  const height = RINK.height + END_MARGIN * 2;
  const [canvas, g] = makeCanvas(width, height);
  const left = Math.round((width - RINK.width) / 2);
  const rnd = scatter(77);

  g.fillStyle = C.surround;
  g.fillRect(0, 0, width, height);

  // Rows of fans, each a head and shoulders.
  for (let y = -4; y < height; y += 9) {
    for (let x = (y / 9) % 2 ? -3 : 1; x < width; x += 8) {
      if (rnd() < 0.12) continue;
      const jx = Math.round(x + rnd() * 2);
      g.fillStyle = CROWD[Math.floor(rnd() * CROWD.length)]!;
      g.fillRect(jx, y + 3, 6, 5);
      g.fillStyle = rnd() < 0.5 ? '#c99a72' : '#8a5f43';
      g.fillRect(jx + 1, y, 4, 4);
    }
  }
  g.fillStyle = 'rgba(11, 35, 41, 0.5)';
  g.fillRect(0, 0, width, height);

  g.save();
  g.translate(left, END_MARGIN);
  const shape = (inset: number) => {
    g.beginPath();
    g.roundRect(inset, inset, RINK.width - inset * 2, RINK.height - inset * 2,
      RINK.cornerRadius + RINK.boards - inset);
  };

  g.fillStyle = C.ink;
  shape(0);
  g.fill();
  g.fillStyle = C.boards;
  shape(2);
  g.fill();
  g.fillStyle = C.boardsKick;
  shape(RINK.boards - 3);
  g.fill();
  g.fillStyle = C.ice;
  shape(RINK.boards);
  g.fill();
  g.clip();

  // Skate marks.
  g.strokeStyle = C.scratch;
  g.lineWidth = 1;
  for (let i = 0; i < 150; i++) {
    const x = rnd() * RINK.width;
    const y = rnd() * RINK.height;
    const a = rnd() * 7;
    g.beginPath();
    g.arc(x, y, 14 + rnd() * 60, a, a + 0.25 + rnd() * 0.5);
    g.stroke();
  }

  const row = (y: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(0, Math.round(y - h / 2), RINK.width, h);
  };
  const ring = (x: number, y: number, r: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.stroke();
  };
  const dot = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };

  row(CENTER_Y, 6, C.red);
  g.fillStyle = C.ice;
  for (let x = 6; x < RINK.width; x += 20) g.fillRect(x, CENTER_Y - 1, 8, 2);
  row(CENTER_Y - 88, 6, C.blue);
  row(CENTER_Y + 88, 6, C.blue);
  ring(CENTER_X, CENTER_Y, 42, C.blue);
  dot(CENTER_X, CENTER_Y, 4, C.blue);

  for (const side of [0, 1] as Side[]) {
    const line = goalLineY(side);
    const out = outward(side);
    row(line, 2, C.red);
    for (const x of [CENTER_X - 92, CENTER_X + 92]) {
      ring(x, line + out * 78, 36, C.red);
      dot(x, line + out * 78, 4, C.red);
      dot(x, CENTER_Y + (side === 0 ? 1 : -1) * 66, 4, C.red);
    }
    g.fillStyle = C.crease;
    g.beginPath();
    g.arc(CENTER_X, line, 32, side === 0 ? Math.PI : 0, side === 0 ? 0 : Math.PI);
    g.fill();
    g.strokeStyle = C.red;
    g.lineWidth = 1.5;
    g.stroke();
  }
  g.restore();
  return canvas;
}

/** One net, drawn over the puck so a goal is seen behind the mesh. */
export function paintNet(side: Side): HTMLCanvasElement {
  const w = NET.halfWidth * 2 + 8;
  const h = NET.depth + 8;
  const [canvas, g] = makeCanvas(w, h);
  if (side === 0) {
    g.translate(0, h);
    g.scale(1, -1);
  }
  // Drawn as the top net: back edge at the top, open at the bottom.
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.fillRect(4, 3, w - 8, NET.depth);
  g.fillStyle = C.net;
  for (let x = 7; x < w - 5; x += 4) g.fillRect(x, 4, 1, NET.depth - 1);
  for (let y = 6; y < NET.depth + 3; y += 4) g.fillRect(5, y, w - 10, 1);
  g.fillStyle = C.red;
  g.fillRect(4, 2, w - 8, 2);
  g.fillRect(3, 3, 2, NET.depth);
  g.fillRect(w - 5, 3, 2, NET.depth);
  g.fillRect(2, NET.depth + 1, 4, 4);
  g.fillRect(w - 6, NET.depth + 1, 4, 4);
  return canvas;
}
