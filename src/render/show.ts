import type { Kit } from '../data/teams';
import { bulk, RINK, SHOT } from '../data/tuning';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import type { Skater, World } from '../sim/types';
import type { Effects } from './effects';
import { rgb } from './figure';
import type { Rect } from './layout';
import { C } from './palette';
import type { Quads } from './stage';
import { drawText, textWidth } from './text';

/** Puck speeds above this set it on fire. */
const FIERY = SHOT.slapSpeed * 0.8;
const FLAMES = ['#fff0a0', '#f8c030', '#f08020', '#d84020'];
const SPARKLE = ['#ff5040', '#38a8ff', '#ffd040', '#48e088', '#ff70c8'];
const GOLD = rgb(C.gold).map((v) => v / 255);
/** The points of a tiny star, around its middle. */
const TWINKLE = [[0, 0], [-1.9, 0], [1.9, 0], [0, 1.9], [0, -1.9]] as const;
/** What people wear to a game, each with something that goes with it. */
const FELT: readonly (readonly [main: string, other: string])[] = [
  ['#1c1c26', '#c8ccd8'], ['#a81c30', '#f4f0e4'], ['#24468c', '#f0b828'], ['#f0ece0', '#c02838'], ['#2c6c44', '#e8d8a8'], ['#6c4428', '#d8b078'],
  ['#e07820', '#2c2c3c'], ['#5c3488', '#e8c8f0'], ['#3c94b8', '#f4f4f0'], ['#e8b020', '#30241c'], ['#d85888', '#fce4ec'], ['#68707c', '#e04040'], ['#183c40', '#68c8a0'], ['#b89468', '#503820'],
];
const PATTERNS = ['plain', 'stripes', 'spots', 'checks', 'halves', 'hoops', 'patch'] as const;
/** A cap has a peak, a felt one a brim all the way round, and a woolly one a bobble. */
const SHAPES = ['cap', 'felt', 'woolly'] as const;
/** How many hats come down for a third goal, and the seconds between one handful and the next. */
const HATS = 96;
const HANDFUL = 0.09;
/** Drawn bigger than life, as the players are. */
const BIG = 1.45;
/** How high they are thrown, and from how far away. */
const TOSS = 120;

interface Hat {
  x: number; y: number; z: number;
  main: readonly number[]; other: readonly number[]; dark: readonly number[];
  pattern: (typeof PATTERNS)[number]; shape: (typeof SHAPES)[number];
  /** Which way round it is, and how fast it is spinning on the way down. */
  turn: number; spin: number;
  /** How long until somebody throws it, how far through the air it is, and where from. */
  wait: number; t: number; from: readonly [number, number];
}

/** Words that burst out of the ice. */
const WORDS = {
  hit: ['BAM!', 'CRUNCH!', 'WHAM!', 'BOOM!', 'SMASH!'],
  post: ['CLANG!', 'PING!'],
  save: ['ROBBED!', 'NOPE!'],
  payback: ['PAYBACK!', 'EVEN!'],
  splat: ['SPLAT!'],
  glass: ['CRASH!', 'SMASH!'],
  dog: ['YOINK!', 'FETCH!'],
  honk: ['HONK!'],
  trip: ['TIMBER!'],
} as const;
type Word = keyof typeof WORDS;

interface Pop { text: string; x: number; y: number; age: number; color: string; size: number; turn: number }
interface Ring { x: number; y: number; age: number; to: number; color: readonly number[] }
interface Burst { wait: number; x: number; y: number; z: number; colors: readonly string[] }

/** The arcade side of things: burst words, shock waves, fireworks, fire and flying hats. */
export class Show {
  /** For people who asked for less movement: words only, and they hold still. */
  calm = false;
  /** How far the camera has jumped in, from 0 to 1. */
  zoom = 0;
  /** Called as each firework goes off. */
  onBang: () => void = () => {};
  private pops: Pop[] = [];
  private rings: Ring[] = [];
  private bursts: Burst[] = [];
  private hats: Hat[] = [];
  /** Seconds of spotlights left, and whose. */
  private lights = 0;
  private lit: readonly string[] = [C.white];
  private clock = 0;
  private count = 0;

  clear(): void {
    this.pops = [];
    this.rings = [];
    this.bursts = [];
    this.hats = [];
    this.zoom = this.lights = 0;
  }

  word(kind: Word, x: number, y: number, color: string, size = 2): void {
    const list: readonly string[] = WORDS[kind];
    if (this.pops.length > 2) this.pops.shift();
    this.pops.push({ text: list[this.count++ % list.length]!, x, y, age: 0, color, size, turn: Math.random() * 6 });
  }

  ring(x: number, y: number, to: number, color: string): void {
    if (!this.calm) this.rings.push({ x, y, age: 0, to, color: rgb(color).map((v) => v / 255) });
  }

  /** Jumps the camera in for a moment. */
  punch(amount: number): void {
    if (!this.calm) this.zoom = Math.max(this.zoom, amount);
  }

  spotlights(seconds: number, colors: readonly string[]): void {
    this.lights = this.calm ? 0 : seconds;
    this.lit = colors;
  }

  /** Fireworks around a spot, one after another. */
  fireworks(y: number, kit: Kit, shots: number, spread = 90): void {
    if (this.calm) return;
    for (let i = 0; i < shots; i++) {
      this.bursts.push({
        wait: 0.25 + i * 0.32, x: CENTER_X + (i % 2 ? 1 : -1) * (0.35 + Math.random() * 0.65) * spread,
        y: y + (Math.random() * 2 - 1) * 60, z: 35 + Math.random() * 40, colors: [i % 2 ? SPARKLE[(i >> 1) % SPARKLE.length]! : kit.trim, SPARKLE[(i + 2) % SPARKLE.length]!, C.white],
      });
    }
  }

  /** What the crowd does for a third goal: a few at a time, from every side, until the ice is covered. They are quicker about it in a replay. */
  hatTrick(kit: Kit, again = false): void {
    this.hats = [];
    const own = [[kit.jersey, kit.trim], [kit.trim, kit.jersey]] as const;
    let wait = again ? 0 : 0.3;
    const from = Math.random();
    for (let i = 0; i < HATS; i++) {
      // Each lands well away from the last few, and in the end they are evenly spread.
      const [u, v] = [(from + (i + 1) * 0.7548777) % 1, (from + (i + 1) * 0.5698403) % 1];
      const x = clamp(26 + u * (RINK.width - 52) + rnd(12), 24, RINK.width - 24);
      const y = clamp(34 + v * (RINK.height - 68) + rnd(16), 34, RINK.height - 34);
      const which = (i * 7) % (FELT.length + own.length);
      const [main, other] = own[which] ?? FELT[which - own.length]!;
      const color = rgb(main).map((c) => c / 255);
      const angle = Math.atan2(y - CENTER_Y, (x - CENTER_X) * 2.2) + rnd(0.5);
      this.hats.push({
        x, y, z: 0, main: color, other: rgb(other).map((c) => c / 255), dark: color.map((c) => c * 0.62),
        pattern: PATTERNS[Math.floor(Math.random() * PATTERNS.length)]!, shape: SHAPES[i % SHAPES.length]!,
        turn: Math.random() * 6.3, spin: rnd(9), wait, t: this.calm ? 1 : 0, from: [Math.cos(angle) * 150, Math.sin(angle) * 110],
      });
      // One, two or three go up together.
      if (Math.random() < 0.5) wait += HANDFUL * (0.6 + Math.random() * 0.8) * (again ? 0.4 : 1);
    }
  }

  /** Somebody has been round with a cart. */
  sweep(): void {
    this.hats = [];
  }

  update(dt: number, fx: Effects): void {
    this.clock += dt;
    this.zoom *= Math.exp(-5 * dt);
    if (this.zoom < 0.01) this.zoom = 0;
    this.lights = Math.max(0, this.lights - dt);
    for (const p of this.pops) p.age += dt;
    for (const r of this.rings) r.age += dt;
    for (const h of this.hats) {
      if ((h.wait -= dt) > 0) continue;
      h.t = Math.min(1, h.t + dt * 1.25);
      // Thrown from the seats, in a high arc, with a hop as they land.
      h.z = h.t < 0.82 ? TOSS * (1 - (h.t / 0.82) ** 2) : Math.sin(((h.t - 0.82) / 0.18) * Math.PI) * 5;
      if (h.t < 0.82) h.turn += h.spin * dt;
    }
    if (this.pops[0] && this.pops[0].age > 0.85) this.pops.shift();
    if (this.rings[0] && this.rings[0].age > 0.4) this.rings.shift();
    for (const b of this.bursts) {
      b.wait -= dt;
      if (b.wait > 0) continue;
      fx.burst(b.x, b.y, b.z, b.colors);
      this.onBang();
    }
    this.bursts = this.bursts.filter((b) => b.wait > 0);
  }

  /** Flames behind hard shots, and all over whoever is on fire. */
  burn(w: World, puck: { x: number; y: number }, dt: number, fx: Effects): void {
    if (dt <= 0 || this.calm) return;
    const { vx, vy, owner } = w.puck;
    if (owner < 0 && Math.hypot(vx, vy) > FIERY) {
      for (let i = 0; i < 3; i++) {
        // Spread along the way it came, so there are no gaps.
        const back = Math.random() * dt;
        fx.add(puck.x - vx * back + rnd(2), puck.y - vy * back + rnd(2), w.puck.z + 1 + Math.random() * 2, vx * 0.12 + rnd(14), vy * 0.12 + rnd(14),
          14 + Math.random() * 22, 0.16 + Math.random() * 0.2, 1 + Math.random() * 0.9, FLAMES[Math.floor(Math.random() * 4)]!);
      }
    }
    if (w.phase !== 'play') return;
    const s = w.skaters[w.hot];
    if (!s || s.out > 0) return;
    for (let i = 0; i < 2; i++) {
      if (Math.random() > dt * 70) continue;
      const high = Math.random();
      fx.add(s.x + rnd(7 * bulk), s.y + rnd(4 * bulk), (3 + high * 26) * bulk, s.vx * 0.35 + rnd(8), s.vy * 0.35 + rnd(8), 30 + Math.random() * 34, 0.22 + Math.random() * 0.28, (2.1 - high) * bulk, FLAMES[Math.floor(Math.random() * 4)]!);
    }
  }

  /** Everything that lies on the ice or floats over it. */
  lay(out: Quads, skaters: readonly Skater[], film = false): void {
    if (this.lights > 0 && !film) {
      const alpha = Math.min(1, this.lights * 2) * 0.55;
      for (let i = 0; i < 4; i++) {
        const t = this.clock * (1.1 + i * 0.17) + i * 1.9;
        out.pool(CENTER_X + Math.sin(t) * 150, 470 + Math.sin(t * 0.7 + i) * 190, 62, rgb(this.lit[i % this.lit.length]!).map((v) => 0.45 + (v / 255) * 0.55), alpha);
      }
    }
    if (!film) for (const r of this.rings) {
      const t = clamp(r.age / 0.4, 0, 1);
      out.ring(r.x, r.y, r.to * (1 - (1 - t) ** 3), r.color, 1 - t);
    }
    for (const h of this.hats) if (h.wait <= 0) drawHat(out, h);
    for (const s of skaters) {
      if (s.down <= 0 || s.out > 0) continue;
      // Seeing stars.
      for (let i = 0; i < 4; i++) {
        const a = (this.calm ? 0 : this.clock * 5) + (i * Math.PI) / 2;
        const [x, y] = [s.x + Math.cos(a) * 14, s.y + Math.sin(a) * 9];
        for (const [dx, dz] of TWINKLE) out.dot(x + dx, y, 24 + dz, 1, GOLD, 1);
      }
    }
  }

  /** The burst words, over the picture. */
  paint(g: CanvasRenderingContext2D, view: Rect, place: (x: number, y: number, z: number) => [number, number]): void {
    for (const p of this.pops) {
      // Overshoots, settles, and snaps shut.
      const grow = this.calm ? 1 : p.age < 0.07 ? 0.5 + p.age * 12 : p.age < 0.14 ? 1.25 : p.age > 0.75 ? (0.85 - p.age) * 10 : 1;
      if (grow <= 0) continue;
      const size = Math.max(1, Math.round(p.size * grow));
      const [rx, ry] = [(textWidth(p.text, p.size) / 2 + 17) * grow, (p.size * 3.5 + 12) * grow];
      const [px, py] = place(p.x, p.y, 0);
      // Off to one side, so that it never hides what happened.
      const beside = px + rx + 26 < view.x + view.w ? 1 : -1;
      const x = Math.round(clamp(px + beside * (rx + 22), view.x + rx, view.x + view.w - rx));
      const y = Math.round(clamp(py - 26 - p.age * 14, view.y + ry, view.y + view.h - ry));
      for (const [edge, color] of [[4, C.ink], [0, p.color], [-5, C.gold]] as const) {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + p.turn;
          const reach = i % 2 ? 0.72 : i % 4 ? 1 : 1.16;
          g.lineTo(x + Math.cos(a) * (rx + edge) * reach, y + Math.sin(a) * (ry + edge) * reach);
        }
        g.fill();
      }
      drawText(g, p.text, x, y - size * 3.5, C.white, { size, align: 0.5, shadow: C.ink });
      if (size > 1) drawText(g, p.text, x, y - size * 3.5, C.white, { size, align: 0.5 });
    }
  }
}

function drawHat(out: Quads, h: Hat): void {
  const left = Math.max(0, 1 - h.t / 0.82);
  const [x, y] = [h.x + h.from[0] * left, h.y + h.from[1] * left];
  const [c, s] = [Math.cos(h.turn), Math.sin(h.turn)];
  /** Something on top, `a` along the way it faces and `b` across. */
  const at = (a: number, b: number): [number, number] => [x + (a * c - b * s) * BIG, y + (a * s + b * c) * BIG];
  /** A round layer of it, `up` from the ice. */
  const disc = (size: number, color: readonly number[], up: number, on: readonly [number, number] = [x, y]) => out.disc(on[0], on[1], size * BIG, color, 1, z + up * BIG);
  const tile = (on: readonly [number, number], w: number, d: number) => out.tile(on[0], on[1], w * BIG, d * BIG, h.turn, other, 1, z + 3.5 * BIG);
  const { main, other, dark, z } = h;
  const woolly = h.shape === 'woolly';
  out.disc(x + 2, y + 1, 5.4 * BIG, [0.36, 0.5, 0.86], 0.5 * (1 - z / TOSS));
  if (h.shape === 'felt') disc(7.2, dark, 0.6);
  else if (h.shape === 'cap') disc(4.3, h.pattern === 'halves' ? other : dark, 0.6, at(3.8, 0));
  // Rounded off towards the top.
  disc(5, woolly ? other : dark, 1);
  disc(4.8, h.shape === 'felt' ? other : main, 2);
  disc(4.5, main, 3.2);
  if (h.pattern === 'stripes') for (const b of [-2.4, 0, 2.4]) tile(at(0, b), b ? 3.5 : 4.4, 0.6);
  else if (h.pattern === 'spots') for (let i = 0; i < 5; i++) disc(0.95, other, 3.5, at(i ? Math.cos(i * 1.57) * 2.9 : 0, i ? Math.sin(i * 1.57) * 2.9 : 0));
  else if (h.pattern === 'checks') for (const [a, b] of [[-1.5, -1.5], [1.5, 1.5]] as const) tile(at(a, b), 1.5, 1.5);
  else if (h.pattern === 'halves') tile(at(1.7, 0), 1.7, 3.4);
  else if (h.pattern === 'hoops') {
    disc(3.4, other, 3.5);
    disc(2.1, main, 3.8);
  } else if (h.pattern === 'patch') disc(1.9, other, 3.5, at(2.4, 0));
  // A bobble, or the button on a cap.
  if (woolly) out.dot(x, y, z + 5.4 * BIG, 1.9 * BIG, other, 1);
  else if (h.shape === 'cap') out.dot(x, y, z + 4 * BIG, 0.7 * BIG, dark, 1);
}

const rnd = (range: number): number => (Math.random() * 2 - 1) * range;
