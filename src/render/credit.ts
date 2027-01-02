import { clamp } from '../sim/rink';
import { GAP, LEAN, letter, span } from './lettering';
import { B } from './palette';
import { makeCanvas } from './text';
import { Art } from './wordmark';

/** Who made it, before anything else, like a console starting up. Then somebody shoots a puck through the screen. */
export const CREDIT = { who: "ED'S STUDIO", does: 'PRESENTS' } as const;
/** The first letter lets go, each one after it, and how long the fall takes. */
const DROP = 0.06;
const AFTER = 0.06;
const FALL = 0.32;
/** When the stick slides in, and how long that takes. */
const SLIDE = 0.86;
const SLIDING = 0.5;
/** When all of it is there and nothing moves. */
export const STILL = 1.66;
/** The puck sets off, and arrives. The cracks are there a moment before the glass gives. */
const SHOT = 1.78;
export const HIT = 2.06;
/** The film starts behind the glass as it falls, and the last of it is gone. */
export const ROLL = 2.36;
export const CLEAR = 3.2;

/** From 0 to 1 over `long` seconds, in the few steps that an old console would fade in. */
const fade = (age: number, from: number, long: number): number => Math.ceil(clamp((age - from) / long, 0, 1) * 10) / 10;
/** The same scatter every time, from 0 to 1. */
const some = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Where everything on the card goes. */
function setting(width: number, height: number) {
  const words = [...CREDIT.who];
  // In units of a twelfth of a letter's height. The blade sticks out on the right, so that counts too.
  const steps = words.map((_, i) => (i ? span(words.slice(0, i).join('')) + GAP + i * 0.7 : 0));
  const units = steps.at(-1)! + span(words.at(-1)!) + LEAN * 12;
  const tall = Math.max(10, Math.floor(Math.min(64, height * 0.15, (width * 0.84 * 12) / (units + 19))));
  const wide = (units / 12) * tall;
  const t = Math.max(3, Math.round(tall * 0.165));
  const top = Math.round(height / 2 - tall * 1.02);
  return { words, steps, tall, wide, t, top, left: Math.round((width - wide - tall * 1.15) / 2), line: top + tall + Math.round(t * 1.25) };
}

/** The card itself. Under the name of the game, which drops in while the last of it goes. */
export function drawCredit(g: CanvasRenderingContext2D, width: number, height: number, age: number, calm: boolean): void {
  if (calm) {
    g.save();
    g.globalAlpha = 1 - fade(age, ROLL, CLEAR - ROLL);
    drawCard(g, width, height, STILL, true, fade(age, 0, 0.35));
    g.restore();
    return;
  }
  const glass = age >= STILL ? glassFor(g, width, height) : null;
  if (!glass || age < HIT) {
    drawCard(g, width, height, age, false, 1);
    if (age > SHOT) drawPuck(g, width, height, clamp((age - SHOT) / (HIT - SHOT), 0, 1));
    return;
  }
  if (age < ROLL) {
    const since = age - HIT;
    const shake = 7 * Math.exp(-since * 13);
    g.fillStyle = CARD;
    g.fillRect(0, 0, width, height);
    g.save();
    g.translate(Math.round(Math.sin(since * 95) * shake), Math.round(Math.cos(since * 120) * shake));
    for (const s of glass.shards) drawShard(g, glass, s, 0, Math.min(1, since / 0.07));
    g.restore();
    if (since < 0.05) {
      g.fillStyle = 'rgba(232, 240, 255, 0.35)';
      g.fillRect(0, 0, width, height);
    }
    drawPuck(g, width, height, 1, since);
    return;
  }
  for (const s of glass.shards) drawShard(g, glass, s, age - ROLL, 1);
  drawPuck(g, width, height, 1, age - HIT);
}

const CARD = '#05071a';

/** `lit` is how far it has come up, for those who would rather nothing moved. */
function drawCard(g: CanvasRenderingContext2D, width: number, height: number, age: number, calm: boolean, lit: number): void {
  const { words, steps, tall, wide, t, top, left, line } = setting(width, height);
  const all = g.globalAlpha;
  const foot = top + tall;
  const mid = width / 2;
  g.fillStyle = CARD;
  g.fillRect(0, 0, width, height);
  g.save();
  // The glow of a picture tube.
  for (let i = 5; i > 0; i--) {
    g.globalAlpha = all * lit * 0.2;
    g.fillStyle = B.mid;
    g.beginPath();
    g.ellipse(mid, height / 2, width * 0.13 * i, height * 0.11 * i, 0, 0, 7);
    g.fill();
  }
  g.globalAlpha = all * lit;
  words.forEach((c, i) => {
    if (c === ' ') return;
    const x = left + Math.round((steps[i]! * tall) / 12);
    const since = calm ? 9 : age - DROP - AFTER * words.slice(0, i).filter((w) => w !== ' ').length - FALL;
    if (since < -FALL) return;
    // Down, a good bounce, and a small one.
    const bounce = (from: number, long: number, high: number) => (since > from && since < from + long ? 4 * high * ((since - from) / long) * (1 - (since - from) / long) : 0);
    const up = since < 0 ? (1 - ((since + FALL) / FALL) ** 2) * (foot + tall * 0.4) : (bounce(0, 0.22, 0.24) + bounce(0.22, 0.12, 0.06)) * tall;
    const flat = since >= 0 && since < 0.07 ? 0.2 * (1 - since / 0.07) : 0;
    const { picture, pad } = glyph(c, tall);
    const [w, h] = [picture.width * (1 + flat * 0.5), picture.height * (1 - flat)];
    g.drawImage(picture, Math.round(x - pad - (w - picture.width) / 2), Math.round(foot + pad - h - up + (picture.height - pad * 2 - tall)), Math.round(w), Math.round(h));
    // Snow off the ice where it lands.
    if (since < 0 || since > 0.4) return;
    g.fillStyle = B.white;
    for (let k = 0; k < 9; k++) {
      const way = (some(i * 20 + k) - 0.5) * 2;
      const size = some(k + i) > 0.6 ? 2 : 1;
      g.globalAlpha = all * (1 - since / 0.4);
      g.fillRect(Math.round(x + tall * 0.35 + way * tall * (0.3 + since * 2.2)), Math.round(foot - Math.max(0, (some(k * 7 + i) * 2.6 - since * 7) * since * tall)), size, size);
    }
    g.globalAlpha = all * lit;
  });
  // The stick is laid down under them.
  const come = calm ? 1 : clamp((age - SLIDE) / SLIDING, 0, 1);
  if (come > 0) {
    const ease = 1 - (1 - come) ** 3;
    const stick = drawnStick(Math.round(wide + tall * 0.1), t);
    g.save();
    g.translate(Math.round(left - tall * 0.16 - (1 - ease) * (left + stick.picture.width)), Math.round(line - (1 - ease) * tall * 0.5));
    g.rotate((1 - ease) * 0.3);
    g.drawImage(stick.picture, 0, -stick.shaft);
    g.restore();
  }
  const under = Math.max(8, Math.round(tall * 0.36));
  g.globalAlpha = all * (calm ? lit : fade(age, SLIDE + SLIDING - 0.06, 0.25));
  letter(g, CREDIT.does.split('').join(' '), Math.round(left + wide / 2), line + Math.round(tall * 0.42), under, { top: B.sun, low: B.amber }, 0.5);
  // The lines of the tube, over all of it.
  g.globalAlpha = all * 0.2;
  g.fillStyle = '#000000';
  for (let y = 0; y < height; y += 3) g.fillRect(0, y, width, 1);
  g.restore();
}

const SUNSET = [[0.16, '#fffbe0'], [0.34, '#ffe45c'], [0.5, '#ffb020'], [0.56, '#fff2b0'], [0.72, '#ff7a28'], [0.88, '#f03050'], [1, '#b01c68']] as const;
const glyphs = new Map<string, { picture: HTMLCanvasElement; pad: number }>();
/** One thick letter, like those on the front of a cartridge. */
function glyph(c: string, tall: number): { picture: HTMLCanvasElement; pad: number } {
  const key = c + tall;
  const found = glyphs.get(key);
  if (found) return found;
  const [edge, deep] = [Math.max(1, Math.round(tall * 0.035)), Math.max(2, Math.round(tall * 0.1))];
  const pad = edge + 1;
  const [w, h] = [Math.ceil((span(c) / 12 + LEAN) * tall) + pad * 2 + deep, tall + pad * 2 + deep];
  const art = new Art(w, h, 1);
  const face = art.words(c, pad, pad, tall);
  const side = art.deep(face, deep);
  art.put(art.grow(side, edge), '#0a0c2c').put(side, { y: pad, tall: tall + deep, bands: [[0.5, '#3c58d8'], [1, '#2438a0']] });
  art.put(art.deep(face, Math.max(1, Math.round(deep * 0.4))), '#6c90ff');
  art.put(face, { y: pad, tall, bands: SUNSET }).put(face.map((v, i) => (v && !face[i - w] ? 1 : 0)), '#ffffff');
  const [picture, p] = makeCanvas(w, h);
  const cut = art.cut();
  p.drawImage(cut, ...art.from);
  const made = { picture, pad };
  glyphs.set(key, made);
  return made;
}

/** The puck on its way to the glass, `t` from 0 to 1, and dropping off it afterwards. */
function drawPuck(g: CanvasRenderingContext2D, width: number, height: number, t: number, since = 0): void {
  const { x, y } = impact(width, height);
  const big = Math.min(width, height) * 0.13;
  const near = (v: number) => 1 / (1 + (1 - v) * 14);
  const at = (v: number) => {
    const k = near(v);
    // From out of the dark, rising a little.
    return { x: x + (width * 0.5 + width * 0.02 - x) * (1 - k), y: y + (height * 0.86 - y) * (1 - k) * 0.9, r: big * k };
  };
  const drop = Math.max(0, since - 0.09);
  const fall = drop * drop * height * 3.4;
  if (y + fall - big > height) return;
  g.save();
  if (t < 1) {
    for (let i = 4; i > 0; i--) {
      const ghost = at(Math.max(0, t - i * 0.045));
      g.globalAlpha = 0.13 * (5 - i);
      g.fillStyle = B.haze;
      g.beginPath();
      g.arc(ghost.x, ghost.y, ghost.r * 0.92, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const p = at(t);
  const spin = t < 1 ? t * 9 : 9 + drop * 7;
  const squash = 0.62 + 0.38 * Math.abs(Math.cos(spin * 0.5 + 1.78));
  g.translate(Math.round(p.x), Math.round(p.y + fall));
  g.rotate(-0.35 + Math.sin(spin) * 0.15 + drop * 2);
  const oval = (dy: number, k: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, dy, p.r * k, p.r * k * squash, 0, 0, 7);
    g.fill();
  };
  const thick = p.r * 0.5 * (1.1 - squash) + p.r * 0.1;
  // A cold light behind it, or nobody would see it against the dark.
  oval(thick / 2, 1.1, '#7c98e8');
  oval(thick, 1, '#05060a');
  g.fillStyle = '#0c0e16';
  g.fillRect(-p.r, 0, p.r * 2, thick);
  oval(0, 1, '#343a4e');
  oval(0, 0.93, '#171a26');
  oval(0, 0.62, '#2a2f42');
  oval(0, 0.56, '#10131c');
  g.restore();
}

/** Where it goes through. */
const impact = (width: number, height: number) => ({ x: width * 0.56, y: height * 0.45 });

interface Shard { points: number[]; x: number; y: number; ring: number; n: number }
interface Glass { key: string; fill: CanvasPattern; shards: Shard[]; height: number; x: number; y: number }
let pane: Glass | null = null;

/** The card as a sheet of glass, and the pieces it will break into. */
function glassFor(g: CanvasRenderingContext2D, width: number, height: number): Glass {
  const k = g.getTransform().a;
  const key = [width, height, k].join();
  if (pane?.key === key) return pane;
  const [canvas, p] = makeCanvas(Math.ceil(width * k), Math.ceil(height * k));
  p.imageSmoothingEnabled = false;
  p.scale(k, k);
  drawCard(p, width, height, HIT, false, 1);
  const fill = g.createPattern(canvas, 'no-repeat')!;
  fill.setTransform(new DOMMatrix([1 / k, 0, 0, 1 / k, 0, 0]));
  const { x, y } = impact(width, height);
  const far = Math.hypot(width, height);
  const AROUND = 15;
  const RINGS = [0, 0.045, 0.11, 0.2, 0.34, 0.56, 1.05];
  const spot = (ring: number, i: number): [number, number] => {
    const n = ((i % AROUND) + AROUND) % AROUND;
    const a = ((n + (some(n) - 0.5) * 0.7 + (some(n * 9 + ring) - 0.5) * 0.3) / AROUND) * Math.PI * 2;
    const r = RINGS[ring]! * far * (ring === RINGS.length - 1 ? 1 : 0.78 + some(n * 5 + ring * 31) * 0.5);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  };
  const shards: Shard[] = [];
  const add = (ring: number, ...spots: [number, number][]) => {
    const xs = spots.map((s) => s[0]);
    const ys = spots.map((s) => s[1]);
    if (Math.max(...xs) < 0 || Math.min(...xs) > width || Math.max(...ys) < 0 || Math.min(...ys) > height) return;
    const mean = (v: number[], most: number) => v.reduce((sum, one) => sum + clamp(one, 0, most), 0) / v.length;
    shards.push({ points: spots.flat(), x: mean(xs, width), y: mean(ys, height), ring, n: shards.length });
  };
  for (let ring = 0; ring < RINGS.length - 1; ring++) {
    for (let i = 0; i < AROUND; i++) {
      const [a, b, c, d] = [spot(ring, i), spot(ring, i + 1), spot(ring + 1, i + 1), spot(ring + 1, i)];
      if (ring === 0) add(ring, a, c, d);
      else if ((i + ring) % 3 === 0) {
        add(ring, a, b, c);
        add(ring, a, c, d);
      } else add(ring, a, b, c, d);
    }
  }
  pane = { key, fill, shards, height, x, y };
  return pane;
}

/** One piece: still in place while `t` is 0, and then falling. `cracked` is how far the cracks have run. */
function drawShard(g: CanvasRenderingContext2D, glass: Glass, s: Shard, t: number, cracked: number): void {
  const { points, x, y, ring, n } = s;
  const since = Math.max(0, t - ring * 0.035 - some(n + 3) * 0.05);
  const [dx, dy] = [x - glass.x, y - glass.y];
  const away = Math.hypot(dx, dy) || 1;
  const push = glass.height * (0.25 + some(n * 3) * 0.55) * since;
  const grow = 1 + since * (0.2 + some(n * 7) * 0.9);
  g.save();
  g.globalAlpha = 1 - clamp((t - 0.62) / 0.2, 0, 1);
  g.translate(x + (dx / away) * push, y + (dy / away) * push + glass.height * 3.1 * since * since);
  g.rotate((some(n * 11) - 0.5) * 7 * since);
  // They tumble, so they get narrower and wider.
  g.scale(grow * (since > 0 ? Math.cos(since * (2 + some(n * 13) * 4)) : 1), grow);
  g.translate(-x, -y);
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fillStyle = glass.fill;
  g.fill();
  const lit = cracked * (ring < 6 * cracked ? 1 : 0);
  if (lit > 0) {
    // Each piece catches the light in its own way.
    g.fillStyle = `rgba(190, 214, 255, ${(0.02 + some(n * 17) * 0.13) * lit})`;
    g.fill();
    g.lineWidth = ring < 2 ? 1.4 : 1;
    g.strokeStyle = `rgba(226, 238, 255, ${(ring < 3 ? 0.9 : 0.6) * lit})`;
    g.stroke();
  }
  g.restore();
}

interface Stick { picture: HTMLCanvasElement; /** How far down the middle of the shaft is. */ shaft: number }
let kept: (Stick & { key: string }) | null = null;

/**
 * A wooden stick lying on the ice, in the proportions of a real one: a shaft
 * `long` dots long and `t` thick, a knob and grip of tape on one end of it, and
 * on the other a taped blade going off at an angle.
 */
function drawnStick(long: number, t: number): Stick {
  const key = `${long} ${t}`;
  if (kept?.key === key) return kept;
  const blade = Math.max(long * 0.19, t * 7);
  const edge = Math.max(1, Math.round(t * 0.16));
  const [c, s] = [Math.cos(0.8), Math.sin(0.8)];
  const pad = edge + 2;
  const mid = Math.ceil(blade * s + t * 1.6) + pad;
  const art = new Art(long + blade * c + t * 2 + pad * 2, mid + t * 1.6 + pad, 1);
  const end = long + pad;
  const [top, foot] = [mid - t / 2, mid + t / 2];
  // `along` the blade from the heel to the toe, and up from the edge that lies on the ice.
  const at = (along: number, up: number): [number, number] => [end + c * along * blade - s * up * t, foot - s * along * blade - c * up * t];
  const low = (a: number) => -Math.sin(a * Math.PI) * 0.22 + (a > 0.8 ? ((a - 0.8) / 0.2) ** 2.6 * 1.5 : 0);
  const high = (a: number) => 1.35 + Math.min(1, a * 1.6) * 1.15 - (a > 0.9 ? ((a - 0.9) / 0.1) ** 2.4 * 0.7 : 0);
  const part = (from: number, to: number, lo = 0, hi = 1) => {
    const steps = Array.from({ length: 17 }, (_, i) => from + ((to - from) * i) / 16);
    const up = (a: number, share: number) => at(a, low(a) + (high(a) - low(a)) * share);
    return art.poly(...steps.flatMap((a) => up(a, lo)), ...steps.reverse().flatMap((a) => up(a, hi)));
  };
  const box = (x0: number, x1: number, more = 0) => art.poly(pad + x0, top - more, pad + x1, top - more, pad + x1, foot + more, pad + x0, foot + more);
  const both = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v | b[i]!);
  const whole = both(both(box(t, long), part(0, 1)), box(0, t * 1.5, edge));
  art.put(art.grow(whole, edge), '#0a0c2c');
  // Three plies of ash, lit from above, with the grain running along them.
  art.put(box(t, long), { y: top, tall: t, bands: [[0.16, '#fff0c0'], [0.46, '#f0c880'], [0.6, '#b87c38'], [0.82, '#d8a058'], [1, '#8c5a24']] });
  art.put(part(0, 1), '#e0ac60').put(part(0, 1, 0, 0.3), '#b87c38');
  for (let i = 0; i < 26; i++) {
    const [x, y] = [t * 6 + some(i) * (long - t * 8), top + t * (0.22 + some(i * 3) * 0.66)];
    art.put(art.poly(pad + x, y, pad + x + t * (1 + some(i * 7) * 3), y, pad + x + t * (1 + some(i * 7) * 3), y + 1, pad + x, y + 1), '#c89048');
  }
  // The maker's colours and name.
  const [from, to] = [long * 0.5, long * 0.5 + t * 13];
  art.put(box(from, to), { y: top, tall: t, bands: [[0.2, '#ff6070'], [0.75, '#e02840'], [1, '#98142c']] });
  for (const x of [from - t * 1.1, to + t * 0.6]) art.put(box(x, x + t * 0.5), '#2438a0');
  if (t >= 8) {
    const tall = t * 0.62;
    art.put(art.words('COAST', pad + from + (t * 13 - (span('COAST') / 12 + 0.5) * tall) / 2, mid - tall / 2, tall), '#ffffff');
  }
  // Tape: a knob, a grip wound round and round, and the blade from heel to toe.
  const [WHITE, GREY, SHADE] = ['#f8faff', '#98a4c4', '#c8d0e4'];
  const tape = { y: top, tall: t, bands: [[0.62, WHITE], [1, SHADE]] } as const;
  art.put(box(t, t * 7), tape);
  for (let x = t * 1.9; x < t * 7; x += t * 1.1) art.put(art.poly(pad + x + t * 0.5, top, pad + x + t * 0.5 + edge, top, pad + x + edge, foot, pad + x, foot), GREY);
  art.put(box(0, t * 1.5, edge), { y: top - edge, tall: t + edge * 2, bands: [[0.66, WHITE], [1, GREY]] });
  art.put(part(0.13, 1), WHITE).put(part(0.13, 1, 0, 0.26), SHADE);
  const wraps = Math.max(5, Math.round(blade / Math.max(5, t * 0.8)));
  for (let i = 1; i < wraps; i++) {
    const a = 0.13 + (0.85 * i) / wraps;
    art.put(part(a, a + Math.max(1.1, t * 0.13) / blade), GREY);
  }
  const picture = art.cut();
  kept = { key, picture, shaft: mid - art.from[1] };
  return kept;
}
