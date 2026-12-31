import { plate } from '../data/teams';
import type { Kit } from '../data/teams';
import { CENTER_X, CENTER_Y } from '../sim/rink';
import { C } from './palette';
import { rgb } from './figure';
import { Stock } from './paper';
import type { Papers } from './paper';
import type { Quads } from './stage';

/** Small bits of ice and puck trail. A fixed pool, reused forever. */
const MAX = 460;
/** What gets thrown for a team: its colours, two golds, and only a little white. */
export const paperFor = (kit: Kit): string[] => {
  const own = [plate(kit), kit.trim, kit.third].filter((c) => Math.min(...rgb(c)) < 200);
  return [...own, '#ffc21e', plate(kit), '#ffe27a', '#ffffff'];
};
/** Paper and sparks, in a pool of their own. */
const SHEETS = 500;
const colors = new Map<string, number[]>();
const colorOf = (hex: string): number[] => {
  let c = colors.get(hex);
  if (!c) colors.set(hex, (c = rgb(hex).map((v) => v / 255)));
  return c;
};

export class Effects {
  /** Turned off if the device can't keep up. */
  enabled = true;
  /** Position, speed, seconds left, size. */
  private readonly bits = Array.from({ length: MAX }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, drop: 0, color: colorOf(C.spray),
  }));
  private next = 0;
  /** Which way each piece is turned, how fast it is spinning, how it sways, and how long it has been out. */
  private readonly sheets = Array.from({ length: SHEETS }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, spin: 0, tumble: 0, sway: 0, life: 0, age: 0,
    long: 0, wide: 0, curl: 0, stock: 0 as number, color: colorOf(C.spray),
  }));
  private turn = 0;

  private sheet(stock: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, long: number, wide: number, color: string): void {
    if (!this.enabled) return;
    const s = this.sheets[this.turn]!;
    this.turn = (this.turn + 1) % SHEETS;
    Object.assign(s, {
      stock, x, y, z, vx, vy, vz, life, long, wide, age: 0, color: colorOf(color),
      yaw: Math.random() * 6.3, pitch: rnd(1.2), roll: Math.random() * 6.3, spin: rnd(3), tumble: (5 + Math.random() * 9) * (Math.random() < 0.5 ? -1 : 1),
      sway: Math.random() * 6.3, curl: stock === Stock.Streamer ? Math.random() * 6.3 : 0.15 + Math.random() * 0.6,
    });
  }

  /** One piece of paper, cut long or nearly square, or now and then a streamer. */
  private cut(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: string, streamers: number): void {
    if (Math.random() < streamers) return this.sheet(Stock.Streamer, x, y, z, vx, vy, vz, life, 4.5 + Math.random() * 3, 0.75 + Math.random() * 0.25, color);
    const long = 1 + Math.random() * 0.9;
    this.sheet(Stock.Strip, x, y, z, vx, vy, vz, life, long, Math.random() < 0.6 ? 0.42 + Math.random() * 0.2 : long * 0.7, color);
  }

  /** `drop` is how fast it falls. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string, drop = 0): void {
    if (!this.enabled) return;
    const bit = this.bits[this.next]!;
    this.next = (this.next + 1) % MAX;
    bit.x = x;
    bit.y = y;
    bit.z = z;
    bit.vx = vx;
    bit.vy = vy;
    bit.vz = vz;
    bit.life = life;
    bit.size = size;
    bit.drop = drop;
    bit.color = colorOf(color);
  }

  clear(): void {
    for (const b of this.bits) b.life = 0;
    for (const s of this.sheets) s.life = 0;
  }

  /** Snow kicked up off the ice. */
  spray(x: number, y: number, vx: number, vy: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.add(x + rnd(4), y + rnd(4), 1, vx * 0.5 + rnd(45), vy * 0.5 + rnd(45), 20 + Math.random() * 70,
        0.25 + Math.random() * 0.3, 0.6 + Math.random() * 0.7, Math.random() < 0.4 ? C.frost : C.spray, 260);
    }
  }

  confetti(x: number, y: number, colors: readonly string[]): void {
    // Thrown up hard, and slowed at once by the air.
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 190;
      this.cut(x, y, 14, Math.cos(a) * v, Math.sin(a) * v, 90 + Math.random() * 190, 2.4 + Math.random() * 1.6, colors[i % colors.length]!, 0.1);
    }
  }

  /** Let go from the rafters over one end of the rink, `y` being its goal line, for a goal. */
  rafters(y: number, colors: readonly string[]): void {
    const way = y < CENTER_Y ? 1 : -1;
    for (let i = 0; i < 190; i++) {
      this.cut(CENTER_X + rnd(CENTER_X * 0.94), y + way * (Math.random() * 400 - 40), 35 + Math.random() * 130, rnd(20), rnd(20), -30, 2.6 + Math.random() * 2.4, colors[i % colors.length]!, 0.09);
    }
  }

  /** A firework, opening like a flower. */
  burst(x: number, y: number, z: number, colors: readonly string[], big = 1): void {
    this.sheet(Stock.Flash, x, y, z, 0, 0, 0, 0.14, 15 * big, 15 * big, C.white);
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4;
      const up = 1 - (2 * (i + 0.5)) / 44;
      const v = (150 + (i % 3) * 45) * Math.sqrt(big);
      const flat = Math.sqrt(1 - up * up) * v;
      this.spark(x, y, z, Math.cos(a) * flat, Math.sin(a) * flat, up * v, 0.7 + Math.random() * 0.5, 0.5 * big, colors[i % colors.length]!);
    }
  }

  /** Something burning, drawn as a streak along the way it is going. */
  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string): void {
    this.sheet(Stock.Spark, x, y, z, vx, vy, vz, life, size * 9, size, color);
  }

  /** Paper drifting down over the winners. */
  shower(x: number, y: number, colors: readonly string[]): void {
    this.cut(x + rnd(70), y + rnd(45), 78, rnd(12), rnd(12), -26, 3.6, colors[Math.floor(Math.random() * colors.length)]!, 0.07);
  }

  update(dt: number): void {
    const keep = Math.exp(-2.4 * dt);
    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.vz -= b.drop * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z = Math.max(0.5, b.z + b.vz * dt);
      b.vx *= keep;
      b.vy *= keep;
    }
    const [thin, air] = [Math.exp(-3.4 * dt), Math.exp(-2.2 * dt)];
    for (const s of this.sheets) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.age += dt;
      if (s.stock === Stock.Flash) continue;
      if (s.stock === Stock.Spark) {
        s.vx *= air;
        s.vy *= air;
        s.vz = s.vz * air - 70 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        continue;
      }
      if (s.z <= 0.4) {
        // Down, and lying where it fell.
        s.z = 0.4;
        s.pitch *= thin;
        s.roll += (Math.round(s.roll / Math.PI) * Math.PI - s.roll) * (1 - thin);
        continue;
      }
      // It sinks at its own speed however hard it was thrown, sliding from side to side as it turns over.
      const sink = s.stock === Stock.Streamer ? -30 : -21 - 6 * Math.cos(s.roll * 2);
      s.vx *= thin;
      s.vy *= thin;
      s.vz = sink + (s.vz - sink) * thin;
      s.sway += dt * 4.2;
      const slide = Math.sin(s.sway) * 15 * Math.min(1, s.age);
      s.x += (s.vx + Math.cos(s.yaw) * slide) * dt;
      s.y += (s.vy + Math.sin(s.yaw) * slide) * dt;
      s.z += s.vz * dt;
      const calmer = 0.45 + 0.55 * Math.exp(-s.age);
      s.yaw += s.spin * dt * calmer;
      s.pitch += Math.cos(s.sway) * 1.6 * dt;
      if (s.stock === Stock.Streamer) s.curl += s.tumble * dt * calmer;
      else s.roll += s.tumble * dt * calmer;
    }
  }

  /** `papers` is for whatever is drawn at full sharpness. */
  draw(out: Quads, papers: Papers): void {
    for (const s of this.sheets) {
      if (s.life <= 0) continue;
      if (s.stock === Stock.Flash) {
        papers.put(s.x, s.y, s.z, 0, 0, 0, s.long, s.wide, 0, s.stock, s.color, Math.min(1, s.life * 10));
        continue;
      }
      if (s.stock === Stock.Spark) {
        const fast = Math.hypot(s.vx, s.vy, s.vz);
        papers.put(s.x, s.y, s.z, Math.atan2(s.vy, s.vx), -Math.asin(s.vz / (fast || 1)), 0, s.long * Math.min(1, 0.25 + fast / 130), s.wide, 0, s.stock, s.color, Math.min(1, s.life * 3));
        continue;
      }
      // Streamers unroll as they go, and everything shrinks away at the end.
      const size = Math.min(1, s.life * 4);
      const out = s.stock === Stock.Streamer ? Math.min(1, 0.25 + s.age * 1.6) : 1;
      papers.put(s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.long * size * out, s.wide * size, s.curl, s.stock, s.color);
    }
    for (const b of this.bits) {
      if (b.life > 0) out.dot(b.x, b.y, b.z, b.size, b.color, 1);
    }
  }
}

const rnd = (range: number): number => (Math.random() * 2 - 1) * range;
