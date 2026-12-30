import type { World } from '../sim/types';

/** A stick touching something: how hard, and where. */
export interface Knock { kind: 'tap' | 'tick'; x: number; y: number; power: number }

/**
 * What sticks do between the big moments: the puck being worked from side to
 * side, a teammate slapping the ice for a pass, and everyone setting their
 * blades down for a face-off. It only watches, and changes nothing.
 */
export class Sticks {
  private touch = 0;
  private readonly calls: number[] = [];
  private readonly set: number[] = [];
  private phase = '';

  constructor(private readonly random: () => number = Math.random) {}

  watch(w: World, dt: number): Knock[] {
    const out: Knock[] = [];
    const { owner } = w.puck;
    if (w.phase !== this.phase) {
      this.phase = w.phase;
      // One after another, as each gets set.
      w.skaters.forEach((_, i) => (this.set[i] = 0.3 + this.random() * 0.65));
    }
    if (w.phase === 'lineup') {
      w.skaters.forEach((s, i) => {
        const before = this.set[i]!;
        this.set[i] = before - dt;
        if (before > 0 && this.set[i]! <= 0 && s.out <= 0) out.push({ kind: 'tap', x: s.x, y: s.y, power: 0.5 + this.random() * 0.3 });
      });
    }
    if (w.phase !== 'play') return out;
    const carrier = w.skaters[owner];
    if (!carrier) return out;
    // Quicker hands at speed.
    this.touch -= dt;
    if (this.touch <= 0) {
      this.touch = 0.42 - Math.min(0.2, Math.hypot(carrier.vx, carrier.vy) * 0.001) + this.random() * 0.12;
      if (carrier.charge < 0) out.push({ kind: 'tick', x: carrier.x, y: carrier.y, power: 0.3 + this.random() * 0.3 });
    }
    w.skaters.forEach((s, i) => {
      this.calls[i] ??= 1 + this.random() * 4;
      if (i === owner || s.side !== carrier.side || s.down > 0 || s.out > 0) return;
      // Two smacks: "I'm open!"
      const before = this.calls[i]!;
      const after = (this.calls[i] = before - dt);
      if ((before > 0.16 && after <= 0.16) || after <= 0) out.push({ kind: 'tap', x: s.x, y: s.y, power: 0.75 });
      if (after <= 0) this.calls[i] = 3.5 + this.random() * 6;
    });
    return out;
  }
}
