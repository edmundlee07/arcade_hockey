/** Ten ideas for a Coast to Coast logo. For comparison, and not part of the game. */
import { dressed } from '../../src/data/teams';
import { Pose } from '../../src/render/body';
import { portrait } from '../../src/render/figure';
import { bands, both, box, deep, disc, drawStick, fill, gold, grow, H, ice, INK, inside, lamp, mask, minus, move, Page, pill, poly, puck, ring, shrink, star, stick, W, where, words, type Mask, type Pt } from './kit';

const [RED, DARK, WHITE, NAVY] = ['#c81c34', '#6c0c24', '#ffffff', '#141c48'];
const LEAN = 0.24;

/** 1. The whole rink, with the name from one end to the other. */
function rink(): Page {
  const p = new Page('Full rink');
  const [x, y, w, h] = [18, 44, 304, 126];
  const floor = pill(x, y, w, h, 44);
  p.back(floor, [[9, INK], [7, RED], [4, '#f4f6fc'], [1, '#f0b428']], 6);
  p.put(floor, (a, b) => ((a * 7 + b * 13) % 23 ? '#dfe9fb' : '#cddcf6'));
  const on = (m: Mask, c: string) => p.put(inside(m, floor), c);
  for (const s of [-1, 1]) {
    const gx = 170 + s * 122;
    on(box(gx - 1, y, 2, h), '#e08090');
    on(inside(disc(gx, 107, 20), where((a) => (a - gx) * s < 0)), '#9cc0f8');
    on(box(170 + s * 50 - 2, y, 5, h), '#7c98f0');
    for (const v of [-1, 1]) on(ring(disc(170 + s * 88, 107 + v * 34, 19), 1), '#eca4b0');
    const net = pill(gx + (s > 0 ? 2 : -14), 95, 12, 24, 4);
    p.put(grow(net, 1), '#d8304c').put(net, (a, b) => ((a + b) % 3 ? '#f4f8ff' : '#a8b8d8'));
  }
  on(where((a, b) => Math.abs(a - 170) < 3 && Math.floor(b / 5) % 2 === 0), '#e04860');
  // The rush, end to end.
  for (let t = 0; t < 1; t += 0.034) p.put(disc(62 + t * 208, 137 + Math.sin(t * Math.PI * 3) * 11, 1.7), '#30406c');
  puck(p, 274, 132, 8);
  const [l, r] = [words('COAST', 90, 86, 22, { lean: LEAN }), words('COAST', 245, 86, 22, { lean: LEAN })];
  p.put(grow(deep(both(l, r), 3), 3), INK);
  p.type(l, '#e02840', 3).type(r, '#2450c8', 3);
  const dot = disc(170, 97, 21);
  p.put(grow(dot, 3), INK).put(dot, WHITE).put(shrink(dot, 3), RED).type(words('TO', 171, 88, 18), WHITE, 1, DARK, '');
  return p;
}

/** 2. Two letter Cs that make a rink between them. */
function monogram(): Page {
  const p = new Page('C to C');
  const s = 9.6;
  const c: Pt[] = [[2.8, 0], [8.4, 0], [10, 1.6], [10, 4.3], [7.2, 4.3], [7.2, 3.4], [6.7, 2.9], [4, 2.9], [3, 3.9], [3, 8.1], [4, 9.1], [6.7, 9.1], [7.2, 8.6], [7.2, 7.7], [10, 7.7], [10, 10.4], [8.4, 12], [2.8, 12], [0, 9.2], [0, 2.8]];
  const [ox, oy] = [170 - 11.3 * s, 20];
  const left = fill(mask(), [c.map(([a, b]) => [ox + a * s, oy + b * s])]);
  const right = fill(mask(), [c.map(([a, b]) => [340 - ox - a * s, oy + b * s])]);
  const cs = both(left, right);
  p.back(cs, [[7, INK], [5, RED], [2, INK]], 6);
  // Ice in the middle of both, and across the gap.
  const floor = minus(both(box(ox + 1.5 * s, oy + 1.5 * s, 7 * s, 9 * s), box(340 - ox - 8.5 * s, oy + 1.5 * s, 7 * s, 9 * s), box(ox + 5 * s, oy + 4.3 * s, 340 - 2 * ox - 10 * s, 3.4 * s)), grow(cs, 2));
  p.put(grow(floor, 2), INK).put(floor, '#dfe9fb');
  p.put(left, ice(oy, 12 * s)).put(right, gold(oy, 12 * s)).put(minus(cs, move(cs, 0, 2)), WHITE);
  // A puck on its way across.
  for (let i = 0; i < 3; i++) p.put(poly(ox + (3.6 + (i % 2) * 0.7) * s, oy + (5.35 + i * 0.6) * s, 162, oy + (5.1 + i * 0.6) * s, 162, oy + (5.6 + i * 0.6) * s), '#2c5cd0');
  puck(p, 172, oy + 5.75 * s, 15, 3);
  p.type(words('COAST TO COAST', 170, 168, 21, { lean: LEAN }), WHITE, 4, INK, '');
  return p;
}

/** 3. A lighthouse on the coast, with a goal light in it. */
function lighthouse(): Page {
  const p = new Page('Lighthouse');
  const sky = pill(20, 12, 300, 176, 26);
  p.back(sky, [[6, INK], [4, '#ffd060'], [1, INK]], 5, '#8c5410');
  p.put(sky, bands(12, 150, [[0.22, '#141040'], [0.42, '#20206c'], [0.6, '#3c3494'], [0.76, '#7c40a0'], [0.9, '#d85c80'], [2, '#f89060']]));
  for (let i = 0; i < 34; i++) p.put(inside(box(28 + ((i * 97) % 284), 18 + ((i * 41) % 66), 1 + (i % 4 ? 0 : 1), 1 + (i % 4 ? 0 : 1)), sky), i % 3 ? '#a8b0f0' : WHITE);
  // Light from coast to coast.
  for (const [a, alpha] of [[26, 0.3], [17, 0.4], [9, 0.55]] as const) {
    p.put(inside(both(poly(170, 45, 10, 45 - a, 10, 45 + a), poly(170, 45, 330, 45 - a, 330, 45 + a)), sky), '#fff0a0', alpha);
  }
  const at = (d: number, y: number) => 11 + ((y - 56) / 74) * 9 + d;
  const tower = poly(170 - at(0, 56), 56, 170 + at(0, 56), 56, 170 + at(0, 140), 140, 170 - at(0, 140), 140);
  p.put(grow(tower, 2), INK).put(tower, (x, y) => (Math.floor((y - 56 + (x - 170) * 0.35) / 14) % 2 ? '#f4f6fc' : '#e02840')).put(inside(tower, where((x, y) => x > 170 + at(-5, y))), 'rgba(20, 16, 64, 0.35)');
  p.put(box(152, 54, 36, 6), INK).put(box(154, 55, 32, 3), '#c8d4ec');
  lamp(p, 170, 54, 21, false);
  const cap = poly(156, 34, 170, 23, 184, 34);
  p.put(grow(cap, 2), INK).put(cap, '#e02840');
  const l = words('COAST TO COAST', 167, 110, 22, { lean: LEAN });
  // Waves, with ice on top.
  const sea = (y: number, k: number, off: number) => inside(where((a, b) => b > y + 9 - Math.abs(Math.sin(((a + off) / k) * Math.PI)) * 9), sky);
  p.put(sea(128, 34, 0), '#1c3c9c').put(minus(sea(128, 34, 0), move(sea(128, 34, 0), 0, 3)), '#e4f0ff');
  p.put(sea(145, 42, 15), '#2c5cd0').put(minus(sea(145, 42, 15), move(sea(145, 42, 15), 0, 3)), '#f4faff');
  p.put(sea(163, 34, 9), '#58a0f0').put(minus(sea(163, 34, 9), move(sea(163, 34, 9), 0, 3)), WHITE);
  p.put(grow(deep(l, 4), 3), INK).type(l, gold(110, 22), 3);
  return p;
}

/** 4. A club crest with crossed sticks. */
function crest(): Page {
  const p = new Page('Club crest');
  const at = (d: number): number[] => [170 - 70 + d, 22 + d, 170 - 34, 28 + d, 170, 18 + d, 170 + 34, 28 + d, 170 + 70 - d, 22 + d, 170 + 72 - d, 104, 170 + 50 - d * 0.8, 152 - d * 0.6, 170, 192 - d * 1.2, 170 - 50 + d * 0.8, 152 - d * 0.6, 170 - 72 + d, 104];
  const sticks = [stick(95, 188, 3.2, 52, 1), stick(245, 188, 3.2, 52, -1)];
  const shield = poly(...at(0));
  for (const s of sticks) drawStick(p, s, 4);
  p.back(shield, [[5, INK], [3, '#f8b020'], [0, INK]], 5, '#8c5410');
  const field = poly(...at(2));
  p.put(field, (x) => (Math.floor((x - 170 + 700) / 14) % 2 ? '#b81830' : RED));
  p.put(inside(field, where((_, y) => y > 124)), (x) => (Math.floor((x + 700) / 14) % 2 ? '#1c2c6c' : '#182458'));
  p.put(inside(field, where((_, y) => y > 121 && y < 125)), WHITE);
  for (const [i, r] of [[-1, 10], [0, 14], [1, 10]] as const) p.type(star(170 + i * 34, i ? 53 : 48, r), '#ffe070', 2, INK, '');
  // The ribbon.
  const [lo, hi] = [76, 114];
  for (const s of [-1, 1]) {
    const tail = poly(170 + s * 118, lo + 10, 170 + s * 164, lo + 10, 170 + s * 152, lo + 28, 170 + s * 164, hi + 10, 170 + s * 118, hi + 10);
    p.put(grow(tail, 2), INK).put(tail, '#a8b8d8');
    p.put(poly(170 + s * 118, hi, 170 + s * 138, hi, 170 + s * 118, hi + 11), INK);
  }
  const ribbon = box(32, lo, 276, hi - lo);
  p.put(grow(ribbon, 3), INK).put(ribbon, '#f8fcff').put(box(32, hi - 6, 276, 6), '#c4d8f4');
  for (const y of [lo + 3, hi - 4]) p.put(where((a, b) => Math.abs(b - y) < 0.6 && a > 36 && a < 304 && a % 6 < 4), RED);
  p.type(words('COAST TO COAST', 170, lo + 9, 20.5), NAVY, 0, INK, '');
  puck(p, 170, 146, 19, 3);
  return p;
}

/** 5. A real skater from the game, too fast for the letters. */
function breakaway(): Page {
  const p = new Page('Breakaway');
  const l = both(words('COAST TO', 128, 64, 34, { lean: 0.42, align: 0.5 }), words('COAST', 112, 105, 46, { lean: 0.42, align: 0.5 }));
  const streaks = mask();
  for (let i = 0; i < 9; i++) {
    const y = 60 + i * 11.4;
    fill(streaks, [[[4 + ((i * 53) % 40), y + 1], [250 + ((i * 31) % 30), y - 2.5], [250 + ((i * 31) % 30), y + 3.5]]]);
  }
  p.back(both(l, streaks), [[8, INK], [5, '#1c3c9c'], [3, INK]], 6, '#0c1c58');
  p.put(streaks, '#58a0f0');
  p.put(grow(l, 3), INK).put(l, (x, y) => (y < 101 ? ice(64, 34) as (a: number, b: number) => string : gold(105, 46) as (a: number, b: number) => string)(x, y));
  p.put(minus(l, move(l, 0, 1)), WHITE);
  // The letters break up at the back.
  for (let y = 62; y < 152; y++) for (let x = 0; x < 86; x++) if (l[y * W + x] && y % 6 < 2 && x < 24 + ((y * 37) % 60)) p.g.clearRect(x, y, 1, 1), p.put(box(x, y, 1, 1), '#1c3c9c');
  const kit = dressed('motors', 'home');
  const body = portrait(kit, Pose.Burst, 0.7, 4);
  const [bx, by] = [128, 0];
  const data = body.getContext('2d')!.getImageData(0, 0, body.width, body.height).data;
  const shape = where((x, y) => {
    const [a, b] = [Math.floor(x) - bx, Math.floor(y) - by];
    return a >= 0 && b >= 0 && a < body.width && b < body.height && data[(b * body.width + a) * 4 + 3]! > 200;
  });
  p.put(grow(shape, 4), INK).put(grow(shape, 2), WHITE);
  p.g.drawImage(body, bx, by);
  return p;
}

/** 6. A sign in the window of the bar by the rink. */
function neon(): Page {
  const p = new Page('Neon sign');
  const wall = pill(8, 8, 324, 198, 8);
  p.put(wall, (x, y) => {
    const row = Math.floor(y / 11);
    return y % 11 < 1 || (x + (row % 2) * 12) % 24 < 1 ? '#0c0a18' : (row * 7 + Math.floor((x + (row % 2) * 12) / 24) * 5) % 4 ? '#1c1628' : '#221a30';
  });
  const tube = (m: Mask, color: string, core: string, off = false) => {
    if (!off) for (const [r, a] of [[13, 0.07], [9, 0.09], [6, 0.13], [3, 0.3]] as const) p.put(inside(grow(m, r), wall), color, a);
    p.put(move(m, 2, 3), '#08060e', 0.8).put(grow(m, 1), color).put(m, core);
  };
  const line = (m: Mask) => ring(grow(m, 1), 2);
  const y = 40;
  tube(line(words('COAST', 122, y, 41, { lean: LEAN, gap: 1 })), '#ff2c5c', '#ffd8e4');
  tube(line(words('TO', 276, y + 8, 27, { lean: LEAN, gap: 1.4 })), '#ffc030', '#fff8d8');
  tube(line(words('COAST', 208, y + 62, 41, { lean: LEAN, gap: 1 })), '#30a8ff', '#e0f8ff');
  const s = stick(78, 190, 2.6, 22, -1);
  tube(line(s.all), '#40e890', '#e8fff0');
  tube(line(disc(131, 185, 10, 5)), '#ffc030', '#fff8d8');
  tube(both(box(160, 176, 120, 2), box(160, 184, 90, 2), box(160, 192, 56, 2)), '#ff2c5c', '#ffd8e4');
  for (const [a, b] of [[40, 30], [300, 30], [300, 170]] as const) p.put(box(a, b - 22 + 8, 2, 14), '#3c344c');
  return p;
}

/** 7. The box art of a cartridge from 1995. */
function chrome(): Page {
  const p = new Page('16-bit chrome');
  // Bigger towards the bottom, as if it is coming at you.
  const warp = (x: number, y: number): Pt => [170 + (x - 170) * (0.72 + (y / H) * 0.52), y];
  const a = words('COAST', 170, 26, 56, { warp });
  const b = words('COAST', 170, 111, 57, { warp });
  const all = both(a, b);
  p.back(all, [[9, INK], [7, '#4c5cf0'], [5, '#1c1c8c'], [3, INK]], 8, '#101058');
  const metal = (y: number, h: number) => bands(y, h, [[0.12, '#e8f8ff'], [0.24, '#a8dcff'], [0.36, '#58a8f8'], [0.47, '#2c5cd0'], [0.52, '#f8fcff'], [0.57, '#3c1c10'], [0.68, '#a04c14'], [0.8, '#f09028'], [0.92, '#ffd858'], [2, '#fff4b0']]);
  p.put(a, metal(26, 56)).put(b, metal(111, 57));
  p.put(ring(all, 1), '#f4f8ff', 0.7);
  const burst: number[] = [];
  for (let i = 0; i < 26; i++) {
    const [r, t] = [i % 2 ? 0.76 : 1, (i / 26) * Math.PI * 2];
    burst.push(170 + Math.cos(t) * 46 * r, 98 + Math.sin(t) * 22 * r);
  }
  const boom = poly(...burst);
  p.put(grow(boom, 3), INK).put(boom, '#ff3838').put(shrink(boom, 3), RED).type(words('TO', 171, 89, 18, { lean: LEAN }), gold(89, 18), 2);
  for (const [x, y, r] of [[84, 36, 13], [268, 120, 16], [98, 160, 10]] as const) {
    p.put(poly(x - r, y, x - 2, y - 2, x, y - r, x + 2, y - 2, x + r, y, x + 2, y + 2, x, y + r, x - 2, y + 2), WHITE).put(disc(x, y, 3), '#e0f4ff');
  }
  return p;
}

/** 8. Felt letters sewn onto an old sweater. */
function sweater(): Page {
  const p = new Page('Old sweater');
  const body = poly(118, 14, 222, 14, 256, 26, 270, 62, 262, 206, 78, 206, 70, 62, 84, 26);
  const arms = both(poly(86, 25, 70, 40, 14, 142, 52, 170, 78, 122), poly(254, 25, 270, 40, 326, 142, 288, 170, 262, 122));
  const all = both(body, arms);
  p.put(grow(all, 3), INK);
  const knit = (a: string, b: string) => (x: number, y: number) => ((x + (y % 4 < 2 ? 0 : 1)) % 3 ? a : b);
  p.put(all, knit('#1c3478', '#182c68'));
  // Hoops at the hem and on the arms.
  const hoop = (lo: number, hi: number, c: [string, string]) => {
    p.put(inside(body, where((_, y) => y > lo && y < hi)), knit(...c));
  };
  hoop(174, 180, ['#f4eedc', '#e0d8c4']);
  hoop(180, 192, ['#c02438', '#a81c30']);
  hoop(192, 198, ['#f4eedc', '#e0d8c4']);
  for (const s of [-1, 1]) {
    const along = (x: number, y: number) => ((x - 170) * s - 100) * 0.47 + (y - 40) * 0.88;
    const arm = inside(minus(arms, body), where((x) => (x - 170) * s > 0));
    p.put(inside(arm, where((x, y) => along(x, y) > 62 && along(x, y) < 68)), '#f4eedc').put(inside(arm, where((x, y) => along(x, y) >= 68 && along(x, y) < 80)), '#c02438').put(inside(arm, where((x, y) => along(x, y) >= 80 && along(x, y) < 86)), '#f4eedc');
  }
  p.put(inside(ring(body, 2), arms), '#101c48');
  const neck = poly(136, 12, 204, 12, 188, 32, 170, 42, 152, 32);
  p.put(grow(neck, 4), '#c02438').put(neck, '#0c1230');
  for (let i = 0; i < 3; i++) p.put(both(poly(158 + i * 2, 24 + i * 6, 161 + i * 2, 23 + i * 6, 182 - i * 2, 30 + i * 6, 180 - i * 2, 32 + i * 6), poly(182 - i * 2, 24 + i * 6, 179 - i * 2, 23 + i * 6, 158 + i * 2, 30 + i * 6, 160 + i * 2, 32 + i * 6)), '#f4eedc');
  const arch = (k: number) => (x: number, y: number): Pt => [x, y + k * ((x - 170) / 80) ** 2];
  const felt = (m: Mask, c: string, edge: string) => {
    p.put(move(grow(m, 3), 1, 2), '#0c1640').put(grow(m, 3), edge).put(m, (x, y) => ((x * 5 + y * 3) % 11 ? c : '#d49a28'));
    // Stitches.
    p.put(inside(ring(grow(m, 2), 1), where((x, y) => (x + y) % 5 < 3)), '#a89c84');
  };
  felt(words('COAST', 170, 56, 34, { warp: arch(13) }), '#f0b434', '#f8f2e0');
  felt(words('COAST', 170, 136, 34, { warp: arch(-13) }), '#f0b434', '#f8f2e0');
  const patch = disc(170, 113, 17);
  p.put(grow(patch, 2), '#f8f2e0').put(patch, '#c02438').put(words('TO', 170, 106, 14), '#f8f2e0');
  for (const s of [-1, 1]) p.put(both(box(170 + s * 44 - 20, 111, 40, 2), box(170 + s * 44 - 14, 115, 28, 2)), '#f8f2e0');
  return p;
}

/** 9. Lights on the scoreboard over centre ice. */
function scoreboard(): Page {
  const p = new Page('Scoreboard');
  for (const x of [84, 254]) p.put(box(x, 0, 4, 34), INK).put(box(x + 1, 0, 2, 34), '#8494a8');
  const frame = pill(14, 32, 312, 160, 9);
  p.back(frame, [[3, INK]], 6, '#2c3448');
  p.put(frame, bands(32, 160, [[0.05, '#c8d4e8'], [0.5, '#8494b0'], [2, '#64748c']]));
  const face = pill(21, 39, 298, 146, 5);
  p.put(grow(face, 1), INK).put(face, '#0c0e18');
  const lit = (text: string, cx: number, y: number, tall: number, on: string, glow: string, off: string, x0: number, x1: number, rows: number) => {
    const small = words(text, (cx - x0) / 3, 2, tall);
    for (let j = 0; j < rows; j++) for (let i = 0; i < Math.floor((x1 - x0) / 3); i++) {
      const hit = small[(j + 1) * W + i];
      p.g.fillStyle = hit ? glow : '#0c0e18';
      p.g.fillRect(x0 + i * 3, y + j * 3, 3, 3);
      p.g.fillStyle = hit ? on : off;
      p.g.fillRect(x0 + i * 3, y + j * 3, 2, 2);
    }
  };
  lit('COAST TO', 170, 44, 13, '#ffd040', '#8c4c08', '#1c1c24', 26, 314, 16);
  lit('COAST', 118, 96, 13, '#ffd040', '#8c4c08', '#1c1c24', 26, 209, 16);
  p.put(box(214, 96, 100, 47), '#2c3448');
  lit('1:00', 265, 97, 11, '#ff4040', '#7c0c18', '#1c1420', 216, 312, 15);
  p.put(box(26, 149, 288, 2), '#2c3448');
  // A dash of lights from one end to the other, with a puck in front.
  for (let i = 0; i < 40; i++) p.put(box(30 + i * 6, 164 + Math.round(Math.sin(i / 5) * 5), 3, 3), i > 8 ? '#40e070' : i > 3 ? '#1c7c3c' : '#143c24');
  puck(p, 282, 163, 13);
  for (const x of [44, 296]) lamp(p, x, 33, 17, false);
  return p;
}

/** 10. A graphic from the broadcast, like the menus. */
function broadcast(): Page {
  const p = new Page('On the air');
  const bar = (x: number, y: number, w: number, h: number) => poly(x + h * 0.36, y, x + w + h * 0.36, y, x + w, y + h, x, y + h);
  const plate = (x: number, y: number, w: number, h: number, face: [string, string, string], tab: string, trim: string) => {
    const m = bar(x, y, w, h);
    p.put(grow(deep(m, 6), 2), INK).put(deep(m, 6), '#080c24').put(m, (a, b) => {
      const f = (b - y) / h + ((a + b) % 2 ? 0.02 : -0.02);
      return f < 0.45 ? face[0] : f < 0.92 ? face[1] : face[2];
    });
    p.put(inside(m, where((a, b) => (a + (b - y) * 0.36 - x) % 9 < 1 && b > y + h * 0.5)), 'rgba(80, 110, 200, 0.16)');
    p.put(bar(x, y, 13, h), tab).put(bar(x + 16, y, 3, h), trim).put(bar(x + w - 5, y, 3, h), tab);
  };
  // A streak of light behind it all.
  for (let i = 0; i < 5; i++) p.put(poly(30, 103 + i * 2, 330 - i * 14, 94 + i * 7, 330 - i * 14, 97 + i * 7), ['#2c5cd0', '#58a0f0', WHITE, '#58a0f0', '#2c5cd0'][i]!);
  plate(26, 30, 226, 62, [WHITE, '#e4ecfc', '#b8c8ec'], '#e02840', NAVY);
  plate(72, 118, 226, 62, ['#28389c', '#141c58', '#0c1240'], '#f8b020', WHITE);
  p.type(words('COAST', 152, 41, 40, { lean: LEAN }), NAVY, 0, INK, '');
  const low = words('COAST', 198, 129, 40, { lean: LEAN });
  p.put(move(low, 2, 3), '#080c24').put(low, ice(129, 40)).put(minus(low, move(low, 0, 1)), WHITE);
  const mid = bar(130, 87, 74, 36);
  p.put(grow(deep(mid, 4), 3), INK).put(mid, gold(87, 36)).type(words('TO', 171, 94, 22, { lean: LEAN }), NAVY, 0, INK, '');
  const live = bar(262, 40, 50, 17);
  p.put(grow(live, 2), INK).put(live, '#e02840').put(box(272, 47, 4, 4), WHITE).put(words('LIVE', 295, 44, 9), WHITE);
  puck(p, 34, 104, 17, 3);
  return p;
}

export const LOGOS = [rink, monogram, lighthouse, crest, breakaway, neon, chrome, sweater, scoreboard, broadcast];
