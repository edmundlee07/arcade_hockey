import { STEP } from './data/tuning';
import { CENTER_Y, clamp } from './sim/rink';
import type { Side, World } from './sim/types';

/** What the picture needs to know about each player. The rest isn't kept. */
const SKATER = ['x', 'y', 'vx', 'vy', 'facing', 'burst', 'charge', 'poke', 'swing', 'ready', 'down', 'out'] as const;
const GOALIE = ['x', 'y', 'vx', 'holding', 'saving', 'dive'] as const;
const REFEREE = ['x', 'y', 'z', 'vx', 'vy', 'facing', 'call', 'time'] as const;
const PUCK = ['x', 'y', 'z', 'vx', 'vy', 'owner', 'passTo'] as const;
/** These glide between steps. Everything else jumps, like the pose it belongs to. */
const SMOOTH = new Set<string>(['x', 'y', 'z', 'vx', 'vy']);

/** Steps shown before and after the puck goes in. */
const BEFORE = Math.round(1.5 / STEP);
const AFTER = Math.round(0.6 / STEP);
/** Not worth showing with less than this before the goal. */
const LEAST = Math.round(0.4 / STEP);
const LENGTH = BEFORE + AFTER + 2;
/** Seconds for the swipe that hides each cut to cover the screen, and again to leave. */
export const WIPE = 0.26;

/** How fast it plays, by steps from the goal: slowest as the puck goes in. */
const pace = (at: number): number => {
  if (at < 0) return 0.35 + 0.5 * clamp((-at - 20) / 14, 0, 1);
  return 0.35 + 0.25 * clamp((at - 8) / 10, 0, 1);
};

/**
 * Keeps the last moments of play, and shows a goal again in slow motion. The
 * match itself is never touched: this fills in a copy of the world to draw.
 */
export class Replay {
  playing = false;
  /** The copy to draw. */
  world!: World;
  /** Which side scored, and which skater, or -1. */
  side: Side = 0;
  scorer = -1;

  /** The latest steps, going round and round. */
  private readonly film: Float32Array[] = [];
  private count = 0;
  /** How many skaters are in it. */
  private cast = 0;
  /** Which step the goal was, or -1. */
  private goal = -1;
  private shown = false;
  private head = 0;
  /** Seconds until the cut back, once it is on its way out. */
  private leaving = -1;

  /** Call after every step of a match. */
  record(w: World): void {
    if (w.phase !== 'play' && w.phase !== 'goal') {
      if (this.count) this.forget();
      return;
    }
    if (this.goal >= 0 && this.count > this.goal + AFTER) return;
    if (w.phase === 'goal' && this.goal < 0) {
      this.goal = this.count;
      this.side = w.puck.y < CENTER_Y ? 0 : 1;
      this.scorer = w.goal.by;
    }
    // Somebody has come on or gone off: the film so far has too few people in it.
    if (this.cast !== w.skaters.length && this.goal < 0) this.count = 0;
    this.cast = w.skaters.length;
    const size = w.skaters.length * SKATER.length + GOALIE.length * 2 + PUCK.length + REFEREE.length + 1;
    let f = this.film[this.count % LENGTH];
    if (f?.length !== size) f = this.film[this.count % LENGTH] = new Float32Array(size);
    let n = 0;
    for (const s of w.skaters) for (const k of SKATER) f[n++] = s[k];
    for (const g of w.goalies) for (const k of GOALIE) f[n++] = g[k];
    for (const k of PUCK) f[n++] = w.puck[k];
    for (const k of REFEREE) f[n++] = w.ref[k];
    f[n] = w.puck.shot ? 1 : 0;
    this.count++;
  }

  forget(): void {
    this.playing = this.shown = false;
    this.count = 0;
    this.goal = this.leaving = -1;
  }

  /** True once there is a goal to show that hasn't been shown. */
  get ready(): boolean {
    return !this.shown && !this.playing && this.goal >= LEAST;
  }

  play(w: World): void {
    this.world = structuredClone(w);
    this.head = Math.max(0, this.goal - BEFORE);
    this.leaving = -1;
    this.playing = this.shown = true;
    this.show(0);
  }

  /** True once the puck is in. */
  get scored(): boolean {
    return this.head >= this.goal;
  }

  /** How fast it is going right now. 1 is normal speed. */
  get speed(): number {
    return pace(this.head - this.goal);
  }

  /** True while it is on its way out. */
  get closing(): boolean {
    return this.leaving >= 0;
  }

  /** Cuts it short. */
  skip(): void {
    if (this.playing && !this.closing) this.leaving = WIPE;
  }

  /** Moves on by one step of real time. */
  step(): void {
    const last = this.count - 1;
    this.head = Math.min(last, this.head + this.speed);
    if (this.closing) {
      this.leaving -= STEP;
      if (this.leaving <= 0) this.playing = false;
    } else if (last - this.head <= (WIPE / STEP) * this.speed) this.leaving = WIPE;
  }

  /** Fills in `world` for now. `blend` is how far on it is towards the next step. */
  show(blend: number): void {
    const { world: w, count } = this;
    const at = Math.min(count - 1, this.head + blend * this.speed);
    const from = Math.floor(at);
    const [a, b] = [this.film[from % LENGTH]!, this.film[Math.min(count - 1, from + 1) % LENGTH]!];
    const t = at - from;
    let n = 0;
    const next = (key: string): number => {
      const [p, q] = [a[n]!, b[n++]!];
      if (key === 'facing') return p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) * t;
      return SMOOTH.has(key) ? p + (q - p) * t : p;
    };
    for (const s of w.skaters) for (const k of SKATER) s[k] = next(k);
    for (const g of w.goalies) for (const k of GOALIE) g[k] = next(k);
    for (const k of PUCK) w.puck[k] = next(k);
    for (const k of REFEREE) w.ref[k] = next(k);
    w.puck.shot = a[n]! > 0;
    w.phase = this.scored ? 'goal' : 'play';
  }
}
