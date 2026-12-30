import { TEAM_IDS, WEARS, wearsFor } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import { STEP } from './data/tuning';
import { WIPE } from './replay';
import { createMatch, stepMatch } from './sim/match';
import type { Match } from './sim/match';
import { CENTER_Y, clamp, goalLineY } from './sim/rink';
import type { GameEvent, Input, Side } from './sim/types';

/** The moments worth showing. `rush` is a goal from the playing camera, with more of what led up to it. */
const MOMENTS = ['goal', 'rush', 'hit', 'save', 'fight'] as const;
type Moment = (typeof MOMENTS)[number];
/** `teams` and `jerseys` are drawn flat, over everything. */
export type Kind = 'open' | Moment | 'teams' | 'jerseys';

/** What the picture needs to know about the shot being shown. */
export interface Shot {
  readonly kind: Kind;
  /** Goes up by one with every shot. */
  readonly count: number;
  readonly teams: readonly [TeamId, TeamId];
  readonly wears: readonly [Wear, Wear];
  /** Which side the moment belongs to, and who did it to whom, or -1. */
  readonly side: Side;
  readonly by: number;
  readonly on: number;
  /** Seconds it has been showing, and steps of play since the moment. Below zero is before it. */
  age: number;
  since: number;
}

/** A match put away a little before something happens in it. */
export interface Clip { match: Match; at: number; side: Side; by: number; on: number; teams: readonly [TeamId, TeamId]; wears: readonly [Wear, Wear] }

const ORDER: readonly Kind[] = ['open', 'goal', 'hit', 'teams', 'save', 'fight', 'jerseys', 'rush'];
/** Shots that show no play of their own, and how many seconds they last. */
const FLAT: Partial<Record<Kind, number>> = { teams: 3.7, jerseys: 3.6 };
/** Steps of play shown before each moment, and after it. */
const BEFORE: Record<Moment, number> = { goal: 110, rush: 180, hit: 66, save: 84, fight: 24 };
const AFTER: Record<Kind, number> = { open: 0, goal: 56, hit: 46, save: 44, fight: 250, rush: 100, teams: 0, jerseys: 0 };
/** How long the opening face-off waits for the title, and when it cuts away. */
const OPENING = 3.4;
const OPEN_FOR = 4.6;
/** Steps between the copies kept of the match being scouted, and how many. */
const GAP = 12;
const KEPT = 17;
/** Finds to have in hand of each kind. */
const SPARE = 2;
const NOBODY: readonly [Input, Input] = [{ x: 0, y: 0, b1: false, b2: false }, { x: 0, y: 0, b1: false, b2: false }];

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const seed = (): number => (Math.random() * 2 ** 32) >>> 0;

/**
 * The highlights behind the first screens. There is no video: matches between
 * computer players are played out of sight, and the best bits are played again
 * for the cameras. So every visit has its own.
 */
export class Reel {
  /** The match being shown. */
  match!: Match;
  shot!: Shot;
  readonly finds: Record<Moment, Clip[]> = { goal: [], rush: [], hit: [], save: [], fight: [] };
  /** Something to show until a better one turns up. */
  private readonly rough: Partial<Record<Moment, Clip>> = {};

  private place = -1;
  private behind = 0;
  private swiped = false;
  /** The match being searched, copies of it from the last few seconds, and what it has given so far. */
  private hunt: { match: Match; teams: readonly [TeamId, TeamId]; wears: readonly [Wear, Wear]; steps: number; copies: { match: Match; step: number }[]; had: Set<Moment> } | null = null;

  /** `home` plays in every highlight, so the rink can stay as it is. */
  constructor(public home: TeamId) {
    this.next();
  }

  /** Looks for highlights for so many milliseconds. True if there is nothing left to look for. */
  scout(ms: number, now: () => number = () => performance.now()): boolean {
    const until = now() + ms;
    while (MOMENTS.some((k) => this.finds[k].length < SPARE)) {
      this.search(60);
      if (now() >= until) return false;
    }
    return true;
  }

  private search(steps: number): void {
    const hunt = (this.hunt ??= this.newHunt());
    const { match, copies, had } = hunt;
    const w = match.world;
    for (let i = 0; i < steps; i++) {
      if (w.phase === 'over' || had.size === MOMENTS.length) {
        this.hunt = null;
        return;
      }
      if (w.phase === 'play' && hunt.steps % GAP === 0) {
        copies.push({ match: structuredClone(match), step: hunt.steps });
        if (copies.length > KEPT) copies.shift();
      } else if (w.phase !== 'play') copies.length = 0;
      stepMatch(match, NOBODY);
      hunt.steps++;
      for (const e of w.events) {
        const found = this.judge(match, e);
        if (!found) continue;
        const { side, by, on, clean } = found;
        // Goals take turns between the two cameras.
        const kind = found.kind === 'goal' && this.finds.rush.length < this.finds.goal.length ? 'rush' : found.kind;
        if (had.has(kind) || this.finds[kind].length >= SPARE) continue;
        const from = copies.findLast((c) => hunt.steps - c.step >= BEFORE[kind]);
        if (!from) continue;
        // The copy may be used again, for something else that happens soon after.
        const clip = { match: structuredClone(from.match), at: hunt.steps - from.step, side, by, on, teams: hunt.teams, wears: hunt.wears };
        if (clean) {
          had.add(kind);
          this.finds[kind].push(clip);
        } else this.rough[kind] = clip;
      }
    }
  }

  private newHunt() {
    const teams = [this.home, pick(TEAM_IDS.filter((t) => t !== this.home))] as const;
    const mine = pick(WEARS);
    const wears = [mine, pick(wearsFor(teams, mine))] as const;
    return { match: createMatch([false, false], 'normal', seed(), 'normal', teams), teams, wears, steps: 0, copies: [], had: new Set<Moment>() };
  }

  /** Whether something that has just happened belongs in the highlights. */
  private judge(m: Match, e: GameEvent): { kind: Moment; side: Side; by: number; on: number; clean: boolean } | null {
    const w = m.world;
    // A shot from a little way out, without a crowd in front of the net, is easy to follow.
    const clean = (by: number, x: number, y: number) =>
      Math.hypot(w.skaters[by]!.x - x, w.skaters[by]!.y - y) > 50 && w.skaters.filter((s) => Math.hypot(s.x - x, s.y - y) < 44).length < 2;
    if (e.type === 'goal') {
      const by = w.goal.by;
      const side = e.side ?? 0;
      const scorer = w.skaters[by];
      // From close enough to have both the shooter and the net in the picture.
      if (!scorer || scorer.side !== side || Math.abs(scorer.y - goalLineY(side === 0 ? 1 : 0)) > 210) return null;
      return { kind: 'goal', side, by, on: -1, clean: clean(by, e.x, e.y) };
    }
    if (e.type === 'hit' && e.by !== undefined && e.on !== undefined) return { kind: 'hit', side: w.skaters[e.by]!.side, by: e.by, on: e.on, clean: true };
    if (e.type === 'save' && e.power > 0.75) {
      const side: Side = e.y < CENTER_Y ? 0 : 1;
      const by = w.last[side];
      return by < 0 ? null : { kind: 'save', side, by, on: -1, clean: clean(by, e.x, e.y) };
    }
    if (e.type === 'gloves' && m.fight) return { kind: 'fight', side: 0, by: m.fight.who[0], on: m.fight.who[1], clean: true };
    return null;
  }

  /** Cuts to the next shot. `plain` leaves out the ones that are drawn flat, for behind a menu. */
  next(plain = false): void {
    for (let tries = 0; tries < ORDER.length; tries++) {
      this.place = (this.place + 1) % ORDER.length;
      const kind = ORDER[this.place]!;
      const flat = kind in FLAT;
      if (kind === 'open' || (flat && !plain)) return this.show(kind, null);
      if (flat) continue;
      const moment = kind as Moment;
      const clip = this.finds[moment].shift() ?? this.rough[moment];
      delete this.rough[moment];
      if (clip) return this.show(kind, clip);
    }
    // Nothing found yet: another face-off.
    this.place = 0;
    this.show('open', null);
  }

  private show(kind: Kind, clip: Clip | null): void {
    this.behind = 0;
    this.swiped = false;
    const count = (this.shot?.count ?? -1) + 1;
    if (clip) {
      this.match = clip.match;
      this.shot = { kind, count, teams: clip.teams, wears: clip.wears, side: clip.side, by: clip.by, on: clip.on, age: 0, since: -clip.at };
      return;
    }
    // The flat ones leave the last shot standing behind them.
    const teams = kind === 'open' ? [this.home, pick(TEAM_IDS.filter((t) => t !== this.home))] as const : this.shot.teams;
    if (kind === 'open') {
      this.match = createMatch([false, false], 'normal', seed(), 'normal', teams);
      this.match.world.phaseTime = OPENING;
    }
    this.shot = { kind, count, teams, wears: kind === 'open' ? ['home', 'home'] : this.shot.wears, side: 0, by: -1, on: -1, age: 0, since: 0 };
  }

  /** How fast it is going right now: slowest at the moment itself. 1 is normal speed. */
  get speed(): number {
    const { kind, since } = this.shot;
    if (kind in FLAT) return 0;
    if (kind !== 'goal' && kind !== 'hit' && kind !== 'save') return 1;
    const slow = kind === 'hit' ? 0.25 : 0.35;
    if (since < 0) return slow + (1 - slow) * clamp((-since - (kind === 'hit' ? 6 : 14)) / 12, 0, 1);
    return slow + (0.6 - slow) * clamp((since - 10) / 12, 0, 1);
  }

  /** Real seconds left of this shot, near enough. */
  get left(): number {
    const { kind, age, since } = this.shot;
    if (kind === 'open') return OPEN_FOR - age;
    const flat = FLAT[kind];
    return flat ? flat - age : ((AFTER[kind] - since) * STEP) / this.speed;
  }

  /** How far it is towards the next step of play, from 0 to 1. */
  get blend(): number {
    return clamp(this.behind / STEP, 0, 1);
  }

  /**
   * Moves on by so many seconds. `before` and `after` are called around every
   * step of play. Says when it is time to hide the cut, and when to make it.
   */
  run(dt: number, before: () => void, after: () => void): 'swipe' | 'cut' | null {
    const { shot } = this;
    shot.age += dt;
    this.behind += dt * this.speed;
    while (this.behind >= STEP) {
      this.behind -= STEP;
      before();
      stepMatch(this.match, NOBODY);
      shot.since++;
      after();
    }
    if (this.left <= 0) return 'cut';
    if (this.left > WIPE || this.swiped) return null;
    this.swiped = true;
    return 'swipe';
  }
}
