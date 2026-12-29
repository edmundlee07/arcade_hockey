import { NET, RINK } from '../data/tuning';
import { CENTER_X, CENTER_Y, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Kit } from '../data/teams';
import { C, CROWD } from './palette';
import { makeCanvas } from './text';

/** Strip of crowd shown beyond each end of the rink. */
export const END_MARGIN = 58;

/** Same picture every time, whatever the window size. */
function scatter(seed: number) {
  let n = seed;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
}

/**
 * Paints the whole arena once. After that it is a single image to copy.
 * A second copy with `cheering` fans is swapped in and out after a goal.
 */
export function paintArena(width: number, kits: readonly [Kit, Kit], cheering: boolean): HTMLCanvasElement {
  const height = RINK.height + END_MARGIN * 2;
  const [canvas, g] = makeCanvas(width, height);
  const left = Math.round((width - RINK.width) / 2);
  const rnd = scatter(77);

  g.fillStyle = C.surround;
  g.fillRect(0, 0, width, height);

  // Rows of fans, split by stairs.
  const shirts = [...CROWD, ...CROWD, kits[0].jersey, kits[0].jersey, kits[1].jersey];
  for (let y = -4, n = 0; y < height; y += 10, n++) {
    g.fillStyle = n % 2 ? '#0f2c33' : '#133840';
    g.fillRect(0, y + 6, width, 4);
    for (let x = n % 2 ? -3 : 1; x < width; x += 9) {
      const fromRink = Math.abs(x - width / 2);
      const jx = Math.round(x + rnd() * 2);
      const empty = rnd() < 0.08;
      const shirt = shirts[Math.floor(rnd() * shirts.length)]!;
      const skin = ['#d9a87c', '#a87449', '#7a4e33', '#e8bd95'][Math.floor(rnd() * 4)]!;
      const hair = ['#2a1c14', '#5b3a21', '#c9a24a', '#1a1a1f'][Math.floor(rnd() * 4)]!;
      const jump = rnd() < 0.7;
      const stairs = Math.floor((y + 40) / 150) !== Math.floor((y + 50) / 150) && fromRink > RINK.width / 2;
      if (empty || stairs) continue;
      const up = cheering && jump ? 2 : 0;
      g.fillStyle = shirt;
      g.fillRect(jx, y + 4 - up, 7, 6);
      g.fillStyle = skin;
      g.fillRect(jx + 1, y - up, 5, 4);
      g.fillStyle = hair;
      g.fillRect(jx + 1, y - 1 - up, 5, 2);
      if (up) {
        g.fillStyle = skin;
        g.fillRect(jx - 1, y - 3, 2, 4);
        g.fillRect(jx + 6, y - 3, 2, 4);
      }
    }
  }
  g.fillStyle = 'rgba(11, 35, 41, 0.52)';
  g.fillRect(0, 0, width, height);
  benches(g, left - 1, kits, -1);
  benches(g, left + RINK.width + 1, kits, 1);

  g.save();
  g.translate(left, END_MARGIN);
  const shape = (inset: number) => {
    g.beginPath();
    g.roundRect(inset, inset, RINK.width - inset * 2, RINK.height - inset * 2,
      RINK.cornerRadius + RINK.boards - inset);
  };

  // A walkway round the boards, then the glass.
  g.fillStyle = '#2c4a52';
  shape(-6);
  g.fill();
  g.fillStyle = '#7fa9b5';
  shape(-1);
  g.fill();
  g.fillStyle = C.ink;
  shape(0);
  g.fill();
  g.fillStyle = C.boards;
  shape(2);
  g.fill();
  g.fillStyle = C.gold;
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

/** Team benches on the left of the rink, penalty boxes on the right. */
function benches(g: CanvasRenderingContext2D, edge: number, kits: readonly [Kit, Kit], dir: 1 | -1): void {
  const deep = 26;
  const x = dir < 0 ? edge - deep : edge;
  const middle = END_MARGIN + CENTER_Y;
  for (const team of [0, 1] as const) {
    const long = dir < 0 ? 118 : 58;
    const y = team === 0 ? middle + 8 : middle - 8 - long;
    g.fillStyle = C.ink;
    g.fillRect(x - 1, y - 1, deep + 2, long + 2);
    g.fillStyle = '#5d6f75';
    g.fillRect(x, y, deep, long);
    g.fillStyle = '#8a5a34';
    g.fillRect(dir < 0 ? x + 3 : x + deep - 8, y + 2, 5, long - 4);
    if (dir > 0) continue;
    // Players waiting for a shift, watching the ice.
    const kit = kits[team];
    for (let i = 0; i < 7; i++) {
      const py = y + 7 + i * 16;
      g.fillStyle = C.ink;
      g.fillRect(x + 3, py - 3, 15, 13);
      g.fillStyle = kit.jersey;
      g.fillRect(x + 4, py - 1, 9, 10);
      g.fillStyle = kit.trim;
      g.fillRect(x + 4, py + 5, 9, 2);
      g.fillStyle = kit.pants;
      g.fillRect(x + 13, py + 1, 4, 7);
      g.fillStyle = kit.helmet;
      g.fillRect(x + 6, py - 5, 6, 6);
      g.fillStyle = '#eab083';
      g.fillRect(x + 11, py - 3, 2, 4);
    }
  }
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
