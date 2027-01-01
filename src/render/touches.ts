import { bulk, RINK } from '../data/tuning';
import { ROLES } from '../data/styles';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import type { GameEvent, Side, Skater, World } from '../sim/types';
import type { Effects } from './effects';
import { BODY, Glory } from './figure';
import { GOAL_HEIGHT } from './net';
import { Mood } from './outfit';
import type { Stage } from './stage';

/** Fans with the best seats, right up against the glass: where, and who. */
const GLASS: readonly (readonly [x: number, y: number, who: number])[] = [
  ...[200, 272, 690, 752].map((y, i) => [-29, y, (i * 3) % 8] as const),
  ...[190, 262, 678, 764].map((y, i) => [RINK.width + 29, y, (i * 5 + 2) % 8] as const),
  ...[130, 348].map((x, i) => [x, -29, (i * 3 + 1) % 8] as const),
];
/** How near something has to happen for them to bang on it, and for how long they do. */
const [NEAR, BANG] = [120, 1.7];
/** Seconds between broken sticks, and how often a shot with everything behind it breaks one. */
const [SPARE, SNAPS] = [22, 0.22];

interface Loose { kind: 'top' | 'blade' | 'bottle'; x: number; y: number; z: number; vx: number; vy: number; vz: number; angle: number; spin: number }
export type Touch = 'snap' | 'bang' | 'bottle';

/**
 * The small things that go on around a game: sticks that break, a bottle on top
 * of each net, goalies who have a drink, benches that bang their sticks on the
 * boards, and fans who bang on the glass. Nothing here changes how a match goes.
 */
export class Touches {
  onTouch: (what: Touch, x: number, y: number) => void = () => {};
  calm = false;
  private loose: Loose[] = [];
  /** Who has no stick, and for how much longer. */
  private bare = { who: -1, time: 0 };
  private since = 8;
  private readonly off: [boolean, boolean] = [false, false];
  private readonly glass = GLASS.map(() => 0);
  /** Seconds each bench goes on banging for. */
  readonly benches: [number, number] = [0, 0];
  /** The goalie having a drink, and how long they have been at it. */
  drink: { side: Side; age: number } | null = null;

  constructor(private readonly stage: Stage, private readonly effects: Effects, private readonly random: () => number = Math.random) {}

  /** Everything is picked up again before a face-off. `drinks` is whether there is time for one. */
  tidy(drinks = false): void {
    this.loose = [];
    this.bare.time = 0;
    this.off[0] = this.off[1] = false;
    this.drink = null;
    if (drinks && this.random() < 0.4) this.thirst();
  }

  /** One of the goalies has a drink. */
  thirst(): void {
    this.drink = { side: this.random() < 0.5 ? 0 : 1, age: 0 };
  }

  private bang(x: number, y: number, near: number, seconds: number): void {
    let any = false;
    GLASS.forEach(([gx, gy], i) => {
      if (Math.hypot(gx - x, gy - y) > near) return;
      this.glass[i] = Math.max(this.glass[i]!, seconds - (i % 3) * 0.15);
      any = true;
    });
    if (any && this.stage.where === 'arena') this.onTouch('bang', x, y);
  }

  onEvent(e: GameEvent, w: World, ours: boolean): void {
    if (e.type === 'goal') {
      this.benches[e.side ?? 0] = 1.9;
      if (ours) this.bang(e.x, e.y, 900, 2.2);
      this.pop(e.x, e.y, w.puck.z);
    } else if (e.type === 'hit' || (e.type === 'bump' && e.power > 0.6)) {
      const edge = Math.min(e.x, RINK.width - e.x, e.y);
      if (edge < 75) this.bang(e.x, e.y, NEAR, BANG);
      const by = e.by === undefined ? undefined : w.skaters[e.by];
      if (e.type === 'hit' && by) this.benches[by.side] = Math.max(this.benches[by.side], 1.1);
    } else if (e.type === 'save' && e.power > 0.6) {
      const side = e.y < CENTER_Y ? 1 : 0;
      this.benches[side] = Math.max(this.benches[side], 0.9);
    } else if (e.type === 'shot') this.shot(e, w);
  }

  /** A goal into the top of the net sends the bottle flying. */
  pop(x: number, y: number, z: number, high = 7): void {
    const side: Side = y > CENTER_Y ? 0 : 1;
    if (z < high || this.off[side]) return;
    this.off[side] = true;
    const from = this.shelf(side);
    const out = outward(side);
    this.loose.push({ kind: 'bottle', x: from.x, y: from.y, z: from.z, vx: (this.random() - 0.5) * 50 + (from.x - x) * 1.5, vy: -out * (34 + this.random() * 20), vz: 105, angle: 0.5, spin: 11 });
    for (let i = 0; i < 16 && !this.calm; i++) this.effects.add(from.x, from.y, from.z + 6, (this.random() - 0.5) * 90, -out * this.random() * 70, 60 + this.random() * 90, 0.6, 0.9, '#c8ecff', 260);
    this.onTouch('bottle', from.x, from.y);
  }

  private shot(e: GameEvent, w: World): void {
    const who = w.chain[0] ?? -1;
    const s = w.skaters[who];
    if (!s || e.power < 0.93 || this.since < SPARE || !this.stage.has('cup') || this.random() > SNAPS) return;
    this.since = 0;
    this.bare = { who, time: 2.6 };
    const { vx, vy } = w.puck;
    const a = Math.atan2(vy, vx);
    this.loose.push({ kind: 'blade', x: e.x, y: e.y, z: 3, vx: vx * 0.34 + 20, vy: vy * 0.34, vz: 62, angle: a, spin: 13 });
    this.loose.push({ kind: 'top', x: s.x, y: s.y, z: 14, vx: -vy * 0.1, vy: vx * 0.1, vz: 40, angle: a + 1, spin: -6 });
    for (let i = 0; i < 12 && !this.calm; i++) this.effects.add(e.x, e.y, 5, (this.random() - 0.5) * 150, (this.random() - 0.5) * 150, 40 + this.random() * 70, 0.45, 0.9, i % 2 ? '#e8b048' : '#402c18', 240);
    this.onTouch('snap', e.x, e.y);
  }

  /** Whether this one has to manage without a stick for now. It is back as soon as the puck is. */
  stickless(i: number, s: Skater, w: World): boolean {
    return i === this.bare.who && this.bare.time > 0 && w.phase === 'play' && w.puck.owner !== i && w.puck.passTo !== i && s.down <= 0 && s.swing <= 0 && s.burst <= 0;
  }

  update(dt: number): void {
    this.since += dt;
    this.bare.time -= dt;
    for (const i of [0, 1] as const) this.benches[i] = Math.max(0, this.benches[i] - dt);
    this.glass.forEach((t, i) => (this.glass[i] = Math.max(0, t - dt)));
    if (this.drink && (this.drink.age += dt) > DRINKS) this.drink = null;
    for (const l of this.loose) {
      if (l.z <= 0 && l.vz <= 0) {
        const slow = Math.exp(-2.2 * dt);
        l.vx *= slow;
        l.vy *= slow;
      } else {
        l.vz -= 300 * dt;
        l.z += l.vz * dt;
        l.angle += l.spin * dt;
        if (l.z <= 0) {
          l.z = 0;
          l.vz = l.vz < -70 ? -l.vz * 0.3 : 0;
          if (l.vz) l.z = 0.01;
        }
      }
      // The boards stop them, like everything else.
      l.x = clamp(l.x + l.vx * dt, 20, RINK.width - 20);
      l.y = clamp(l.y + l.vy * dt, 22, RINK.height - 22);
    }
  }

  /** Where the bottle stands. */
  private shelf(side: Side): { x: number; y: number; z: number } {
    return { x: CENTER_X + 9 * outward(side), y: goalLineY(side) - outward(side) * 4.5 * bulk, z: GOAL_HEIGHT * bulk };
  }

  draw(time: number): void {
    const { stage, loose } = this;
    const { figures } = stage;
    for (const side of [0, 1] as const) {
      stage.taps[side] = this.benches[side] > 0;
      if (this.off[side] || this.drink?.side === side) continue;
      const { x, y, z } = this.shelf(side);
      stage.add(figures.bottle, side, 0, x, y, z, 0, { size: bulk, onIce: false });
    }
    for (const l of loose) {
      const flat = l.z <= 0;
      if (l.kind === 'bottle') stage.add(flat ? figures.spilt : Math.floor(l.angle / 1.6) % 2 ? figures.spilt : figures.bottle, l.y > CENTER_Y ? 0 : 1, 0, l.x, l.y, l.z, l.angle, { size: bulk });
      else stage.add(figures.halves[l.kind === 'top' ? 0 : 1][flat ? 0 : 1 + (Math.floor(Math.abs(l.angle)) % 2)]!, 2, 0, l.x, l.y, l.z, l.angle, { size: BODY * bulk });
    }
    if (stage.where !== 'arena') return;
    GLASS.forEach(([x, y, who], i) => {
      const on = this.glass[i]! > 0;
      const side = y < 0 ? Math.PI / 2 : x < 0 ? 0 : Math.PI;
      // Two fists, one after the other, and the glass gives a little.
      const push = on && !this.calm ? Math.max(0, Math.sin(time * 21 + i * 1.3)) * 2.4 : 0;
      stage.add(on ? figures.folk.bang : figures.folk.stand, 3, who, x + Math.cos(side) * push, y + Math.sin(side) * push, 0, side, { size: 0.98, mood: on ? Mood.Shout : Mood.Calm, onIce: false });
    });
  }

  /** How a player looks without a stick. */
  drawBare(s: Skater, slot: number, x: number, y: number, look: number, stride: number, hand: number): void {
    this.stage.add(this.stage.figures.champion(Glory.Easy, stride / 6), s.side, slot, x, y, 0, look, { size: BODY * bulk * ROLES[slot]!.size, mood: Mood.Grit, hand });
  }
}

/** How long a drink takes. */
export const DRINKS = 1.9;
