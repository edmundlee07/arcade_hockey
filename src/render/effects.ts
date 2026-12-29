import { C, CONFETTI } from './palette';

/** Small bits of ice, confetti and puck trail. A fixed pool, reused forever. */
const MAX = 260;

export class Effects {
  /** Turned off if the device can't keep up. */
  enabled = true;
  private readonly x = new Float32Array(MAX);
  private readonly y = new Float32Array(MAX);
  private readonly vx = new Float32Array(MAX);
  private readonly vy = new Float32Array(MAX);
  private readonly life = new Float32Array(MAX);
  private readonly size = new Uint8Array(MAX);
  private readonly color: string[] = new Array<string>(MAX).fill(C.spray);
  private next = 0;

  add(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    if (!this.enabled) return;
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.size[i] = size;
    this.color[i] = color;
  }

  spray(x: number, y: number, vx: number, vy: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.add(x + rnd(4), y + rnd(3), vx * 0.5 + rnd(45), vy * 0.5 + rnd(45),
        0.18 + Math.random() * 0.25, Math.random() < 0.3 ? 2 : 1, Math.random() < 0.4 ? C.crease : C.spray);
    }
  }

  confetti(x: number, y: number): void {
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 230;
      this.add(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.6 + Math.random() * 0.9, 2,
        CONFETTI[i % CONFETTI.length]!);
    }
  }

  update(dt: number): void {
    const keep = Math.exp(-3.2 * dt);
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      this.x[i]! += this.vx[i]! * dt;
      this.y[i]! += this.vy[i]! * dt;
      this.vx[i]! *= keep;
      this.vy[i]! *= keep;
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      g.fillStyle = this.color[i]!;
      const s = this.size[i]!;
      g.fillRect(this.x[i]! | 0, this.y[i]! | 0, s, s);
    }
  }
}

const rnd = (range: number): number => (Math.random() * 2 - 1) * range;
