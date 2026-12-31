import { C, CONFETTI } from './palette';
import { rgb } from './figure';
import type { Quads } from './stage';

/** Small bits of ice, confetti and puck trail. A fixed pool, reused forever. */
const MAX = 460;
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
  }

  /** Snow kicked up off the ice. */
  spray(x: number, y: number, vx: number, vy: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.add(x + rnd(4), y + rnd(4), 1, vx * 0.5 + rnd(45), vy * 0.5 + rnd(45), 20 + Math.random() * 70,
        0.25 + Math.random() * 0.3, 0.6 + Math.random() * 0.7, Math.random() < 0.4 ? C.frost : C.spray, 260);
    }
  }

  confetti(x: number, y: number, colors: readonly string[] = CONFETTI): void {
    for (let i = 0; i < 130; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 20 + Math.random() * 130;
      this.add(x, y, 14, Math.cos(a) * v, Math.sin(a) * v, 90 + Math.random() * 150, 1.2 + Math.random() * 1.2,
        1, colors[i % colors.length]!, 150);
    }
  }

  /** A firework, opening like a flower. */
  burst(x: number, y: number, z: number, colors: readonly string[], big = 1): void {
    this.add(x, y, z, 0, 0, 0, 0.1, 7 * big, C.white);
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4;
      const up = 1 - (2 * (i + 0.5)) / 44;
      const v = (150 + (i % 3) * 45) * Math.sqrt(big);
      const flat = Math.sqrt(1 - up * up) * v;
      this.add(x, y, z, Math.cos(a) * flat, Math.sin(a) * flat, up * v, 0.6 + Math.random() * 0.45, 1.9 * big, colors[i % colors.length]!, 60);
    }
  }

  /** Paper drifting down over the winners. */
  shower(x: number, y: number, colors: readonly string[]): void {
    this.add(x + rnd(70), y + rnd(45), 78, rnd(12), rnd(12), -26, 3, 0.8, colors[Math.floor(Math.random() * colors.length)]!, 0);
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
  }

  draw(out: Quads): void {
    for (const b of this.bits) {
      if (b.life > 0) out.dot(b.x, b.y, b.z, b.size, b.color, 1);
    }
  }
}

const rnd = (range: number): number => (Math.random() * 2 - 1) * range;
