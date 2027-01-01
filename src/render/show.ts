import type { Kit } from '../data/teams';
import { bulk, RINK, SHOT } from '../data/tuning';
import { CENTER_X, clamp } from '../sim/rink';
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
const FELT = [[0.12, 0.12, 0.16], [0.36, 0.24, 0.16], [0.62, 0.12, 0.16], [0.16, 0.26, 0.5], [0.86, 0.68, 0.2], [0.2, 0.42, 0.28], [0.9, 0.9, 0.92]];
/** How many hats come down for a third goal. */
const HATS = 72;

/** Words that burst out of the ice. */
const WORDS = {
  hit: ['BAM!', 'CRUNCH!', 'WHAM!', 'BOOM!', 'SMASH!', 'KAPOW!'],
  post: ['CLANG!', 'PING!'],
  save: ['ROBBED!', 'NOPE!', 'GLOVE!'],
  steal: ['STOLEN!', 'YOINK!'],
  timer: ['ONE-TIMER!'],
  payback: ['PAYBACK!', 'EVEN!'],
  punch: ['POW!', 'BIFF!', 'SOCK!'],
  crack: ['CRACK!', 'KRRK!'],
  splat: ['SPLAT!', 'SQUISH!'],
  glass: ['CRASH!', 'SMASH!'],
  dog: ['YOINK!', 'FETCH!'],
  honk: ['HONK!'],
  trip: ['TIMBER!', 'WHOOPS!'],
  snap: ['SNAP!', 'CRACK!'],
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
  /** `t` is how far through the air each one is, and `from` which side it was thrown from. */
  private hats: { x: number; y: number; z: number; color: readonly number[]; wait: number; t: number; from: number; brim: boolean }[] = [];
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

  /** What the crowd does for a third goal. `slow` is how long it takes them, and is less for a replay. */
  hatTrick(x: number, y: number, slow = 1): void {
    this.hats = [];
    // A few quick ones, then everybody's, from both sides, then the last few.
    for (let i = 0; i < HATS; i++) {
      const a = i * 2.4;
      const r = 18 + Math.sqrt(i / HATS) * 185;
      const wait = (i / HATS) ** 0.7 * 1.15 * slow + ((i * 37) % 11) * 0.02;
      const from = i % 2 ? 1 : -1;
      this.hats.push({
        x: clamp(x + Math.cos(a) * r, 24, CENTER_X * 2 - 24), y: clamp(y + Math.sin(a) * r * 1.1, 40, RINK.height - 40),
        z: this.calm ? 0 : 0.1, color: FELT[(i * 5) % FELT.length]!, wait: this.calm ? 0 : wait, t: this.calm ? 1 : 0, from, brim: i % 3 > 0,
      });
    }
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
      h.z = h.t < 0.82 ? 120 * (1 - (h.t / 0.82) ** 2) : Math.sin(((h.t - 0.82) / 0.18) * Math.PI) * 5;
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
    for (const h of this.hats) {
      if (h.wait > 0) continue;
      const left = Math.max(0, 1 - h.t / 0.82);
      const [x, y] = [h.x + h.from * left * 150, h.y - left * 20];
      // They tumble on the way down.
      const tip = left > 0 ? Math.sin(h.t * 22 + h.x) * 2.2 : 0;
      out.disc(x + 2, y + 1, 5, [0.36, 0.5, 0.86], 0.5);
      // Caps have a peak to one side, and the others a brim all the way round.
      const dark = h.color.map((v) => v * 0.62);
      if (h.brim) out.disc(x + 3.6 * h.from + tip, y + 1.6, 4.2, dark, 1, h.z + 0.6);
      else out.disc(x + tip, y, 6.6, dark, 1, h.z + 0.6);
      out.disc(x, y, 4.8, h.color, 1, h.z + 1.2);
      out.dot(x, y, h.z + 3.4, 3.6, h.color, 1);
      out.dot(x - 0.8, y, h.z + 4.9, 1.6, h.color.map((v) => Math.min(1, v * 1.35)), 1);
    }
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

const rnd = (range: number): number => (Math.random() * 2 - 1) * range;
