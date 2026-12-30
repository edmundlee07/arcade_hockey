import type { World } from '../sim/types';

/** A stick touching something: how hard, and where. */
export interface Knock { kind: 'tap' | 'tick'; x: number; y: number; power: number }

/**
 * What sticks do between the big moments: the puck being worked from side to
 * side, and a teammate slapping the ice for a pass. It only watches, and changes
 * nothing.
 */
export class Sticks {
  private touch = 0;
  private readonly calls: number[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  watch(w: World, dt: number): Knock[] {
    const out: Knock[] = [];
    const { owner } = w.puck;
    if (w.phase !== 'play') return out;
    const carrier = w.skaters[owner];
    if (!carrier) return out;
    // Never at a steady beat, or it sounds like a clock.
    this.touch -= dt;
    if (this.touch <= 0) {
      this.touch = 0.35 + this.random() ** 2 * 1.4;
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
