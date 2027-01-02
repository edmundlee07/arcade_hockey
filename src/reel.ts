import { TEAM_IDS, WEARS, wearsFor } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import type { Place } from './data/places';
import { STEP } from './data/tuning';
import type { Scene } from './render/ceremony';
import { WIPE } from './replay';
import { createMatch, stepMatch } from './sim/match';
import type { Match } from './sim/match';
import { settle } from './sim/quirks';
import { startDuel } from './sim/shootout';
import { CENTER_Y, clamp, goalLineY } from './sim/rink';
import type { GameEvent, Input, Side } from './sim/types';

/** The moments worth showing. `open` is a goal to start with, from beside the rink, and `rush` is one from the playing camera. Both show more of what led up to it. */
const MOMENTS = ['open', 'goal', 'rush', 'hit', 'save', 'fight', 'pond', 'classic', 'shootout', 'backyard'] as const;
type Moment = (typeof MOMENTS)[number];
/** Which moments can turn up in the same match. */
const HUNTS: readonly (readonly Moment[])[] = [['goal', 'open', 'rush', 'hit', 'save', 'fight'], ['pond'], ['classic'], ['shootout'], ['backyard']];
/** `teams` and `jerseys` are drawn flat, over everything. */
export type Kind = Moment | 'teams' | 'jerseys' | 'cup';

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
  readonly place: Place;
  /** Set while the cup is being lifted. */
  readonly scene: Scene | null;
  /** Seconds it has been showing, and steps of play since the moment. Below zero is before it. */
  age: number;
  since: number;
}

/** A match put away a little before something happens in it. */
export interface Cast { teams: readonly [TeamId, TeamId]; wears: readonly [Wear, Wear] }
export interface Clip extends Cast { match: Match; at: number; side: Side; by: number; on: number }

const ORDER: readonly Kind[] = ['open', 'hit', 'goal', 'pond', 'teams', 'save', 'classic', 'shootout', 'fight', 'backyard', 'jerseys', 'rush', 'cup'];
/** Shots that show no play of their own, and how many seconds they last. */
const FLAT: Partial<Record<Kind, number>> = { teams: 3.7, jerseys: 3.6 };
/** How long the cup is on for, and how far into the ceremony that starts. */
const CUP_FOR = 4.4;
const CUP_FROM = 1.15;
/** Steps of play shown before each moment, and after it. */
const BEFORE: Record<Moment, number> = { open: 130, goal: 110, rush: 180, hit: 66, save: 84, fight: 24, pond: 130, classic: 130, shootout: 120, backyard: 130 };
const AFTER: Record<Kind, number> = { open: 70, goal: 56, hit: 46, save: 44, fight: 250, rush: 100, pond: 80, classic: 90, shootout: 56, backyard: 80, teams: 0, jerseys: 0, cup: 0 };
/** When there is nothing to show yet there is a face-off: how soon the puck drops, and when it cuts away. */
const OPENING = 0.3;
const OPEN_FOR = 2.8;
/** Steps between the copies kept of the match being scouted, and how many. */
const GAP = 12;
const KEPT = 17;
/** A match for the film. The puck is always the black one: it never turns gold near the end, as it does in a real game. */
function filmed(teams: readonly [TeamId, TeamId], from = seed()): Match {
  const match = createMatch([false, false], 'normal', from, 'normal', teams);
  match.gilded = true;
  return match;
}

/**
 * Who visits each team first, and how the match between them begins: ones that
 * are known to have a good rush and a goal early on, so that there is something
 * to start with by the time the title appears. Only a head start: where a match
 * goes another way, after a change to the game or in another browser, the search goes on.
 */
export const STARTERS: Readonly<Record<TeamId, readonly (readonly [TeamId, number])[]>> = {
  privateers: [['pigeons', 58], ['beavers', 139], ['motors', 676], ['hounds', 535]],
  hounds: [['motors', 531], ['pigeons', 633], ['beavers', 414], ['owls', 467], ['privateers', 545]],
  motors: [['owls', 612], ['hounds', 191], ['beavers', 719], ['pigeons', 178], ['privateers', 385]],
  owls: [['motors', 522], ['privateers', 715], ['pigeons', 488], ['hounds', 211], ['beavers', 429]],
  pigeons: [['motors', 682], ['owls', 618], ['beavers', 49], ['privateers', 115], ['hounds', 76]],
  beavers: [['privateers', 365], ['motors', 912], ['owls', 398], ['pigeons', 114], ['hounds', 536]],
};

/** Finds to have in hand of each kind. */
const SPARE = 2;
const NOBODY: readonly [Input, Input] = [{ x: 0, y: 0, b1: false, b2: false }, { x: 0, y: 0, b1: false, b2: false }];

/** How many seconds longer a shot can stay on while the next one is being got ready. */
const HOLD = 6;

const placeOf = (kind: Kind): Place => (kind === 'pond' || kind === 'classic' || kind === 'backyard' ? kind : 'arena');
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
  /** What has been found of each kind, soonest first. */
  readonly finds: Record<Moment, Clip[]> = { open: [], goal: [], rush: [], hit: [], save: [], fight: [], pond: [], classic: [], shootout: [], backyard: [] };
  /** Something to show until a better one turns up. */
  private readonly rough: Partial<Record<Moment, Clip>> = {};

  private place = -1;
  private behind = 0;
  /** Seconds until the cut, once it has been decided on, and how long that has been put off. */
  private closing = Infinity;
  private held = 0;
  /** Who turns up for the next face-off. */
  private guest!: TeamId;
  /** The match being searched, copies of it from the last few seconds, and what it has given so far. */
  private hunt: { match: Match; teams: readonly [TeamId, TeamId]; wears: readonly [Wear, Wear]; steps: number; copies: { match: Match; step: number }[]; kinds: readonly Moment[]; had: Set<Moment> } | null = null;

  /** `home` plays in every highlight, so the rink can stay as it is. `can` says whether the picture is ready for a kind of shot, with these two teams if it has any. */
  constructor(public home: TeamId, private readonly can: (kind: Kind, cast: Cast | null) => boolean = () => true, last: Reel | null = null) {
    // What the last reel had left over is as good as new, if it is for the same team.
    if (last?.home === home) this.finds = last.finds;
    [this.guest, this.starter] = pick(STARTERS[home]);
    this.place = 0;
    const clip = this.finds.open.shift();
    this.show('open', clip ?? null, [home, this.guest]);
    if (!clip) this.invite();
  }

  /** Call before anybody has seen it move. Starts with a goal instead of a face-off, if one has been found by now. */
  begin(): boolean {
    const { shot, finds: { open: [clip] } } = this;
    // Only between the same teams in the same colours, as nobody else is ready to be seen.
    if (shot.kind !== 'open' || shot.by >= 0 || shot.age > 0 || !clip || clip.teams.join() !== shot.teams.join() || clip.wears.join() !== shot.wears.join()) return false;
    this.finds.open.shift();
    this.show('open', clip);
    return true;
  }

  private invite(): void {
    this.guest = pick(TEAM_IDS.filter((t) => t !== this.home));
  }

  /** Who is in the next few shots, soonest first. */
  get coming(): Cast[] {
    const cast: Cast[] = [];
    for (let i = 1; i <= ORDER.length && cast.length < 2; i++) {
      const next = this.castOf(ORDER[(this.place + i) % ORDER.length]!);
      if (next) cast.push(next);
    }
    return cast;
  }

  /** The two teams in a kind of shot, if it has been found. The flat ones have no players. */
  private castOf(kind: Kind): Clip | Cast | null {
    const plain: Cast = { teams: [this.home, this.guest], wears: ['home', 'home'] };
    if (kind === 'cup') return plain;
    return kind in FLAT ? null : this.castClip(kind as Moment) ?? (kind === 'open' ? plain : null);
  }

  private castClip(moment: Moment): Clip | null {
    return this.finds[moment][0] ?? this.rough[moment] ?? null;
  }

  /** The place in the order of the next shot that can be shown, or -1. */
  private choose(plain: boolean): number {
    for (let i = 1; i <= ORDER.length; i++) {
      const place = (this.place + i) % ORDER.length;
      const kind = ORDER[place]!;
      const cast = this.castOf(kind);
      if (kind in FLAT ? !plain && this.can(kind, null) : cast && this.can(kind, cast)) return place;
    }
    return -1;
  }

  /** Looks for highlights for so many milliseconds. True if there is nothing left to look for. */
  scout(ms: number, now: () => number = () => performance.now()): boolean {
    const until = now() + ms;
    while (MOMENTS.some((k) => this.finds[k].length < SPARE)) {
      this.search(10);
      if (now() >= until) return false;
    }
    return true;
  }

  private search(steps: number): void {
    const hunt = (this.hunt ??= this.newHunt());
    const { match, copies, had } = hunt;
    const w = match.world;
    for (let i = 0; i < steps; i++) {
      if (w.phase === 'over' || hunt.kinds.every((k) => had.has(k) || this.finds[k].length >= SPARE)) {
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
        const found = this.judge(match, e, hunt.kinds[0]!);
        if (!found) continue;
        const { side, by, on, clean } = found;
        // Goals take turns between the three cameras.
        const few = (['open', 'goal', 'rush'] as const).reduce((a, b) => (this.finds[b].length < this.finds[a].length ? b : a));
        const kind = found.kind === 'goal' ? few : found.kind;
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

  private starter: number;
  private hunted = false;
  private newHunt() {
    // The first match is the one that is on already, as those two teams are ready to be seen.
    const first = !this.hunted;
    this.hunted = true;
    const teams = first ? this.shot.teams : [this.home, pick(TEAM_IDS.filter((t) => t !== this.home))] as const;
    const mine = first ? 'home' : pick(WEARS);
    const wears = [mine, first ? 'home' : pick(wearsFor(teams, mine))] as const;
    // Whatever there is least of, in the order it will be needed.
    const have = (kinds: readonly Moment[]) => Math.min(...kinds.map((k) => this.finds[k].length));
    const kinds = HUNTS.reduce((a, b) => (have(b) < have(a) ? b : a));
    const match = filmed(teams, first ? this.starter : undefined);
    if (kinds[0] === 'shootout') startDuel(match);
    settle(match.world, placeOf(kinds[0]!));
    return { match, teams, wears, steps: 0, copies: [], kinds, had: new Set<Moment>() };
  }

  /** Whether something that has just happened belongs in the highlights. */
  private judge(m: Match, e: GameEvent, hunting: Moment): { kind: Moment; side: Side; by: number; on: number; clean: boolean } | null {
    const w = m.world;
    // A shot from a little way out, without a crowd in front of the net, is easy to follow.
    const clean = (by: number, x: number, y: number) =>
      Math.hypot(w.skaters[by]!.x - x, w.skaters[by]!.y - y) > 50 && w.skaters.filter((s) => Math.hypot(s.x - x, s.y - y) < 44).length < 2;
    if (e.type === 'goal') {
      const by = w.goal.by;
      const side = e.side ?? 0;
      const scorer = w.skaters[by];
      if (hunting === 'shootout') return { kind: hunting, side, by, on: -1, clean: true };
      // From close enough to have both the shooter and the net in the picture.
      if (!scorer || scorer.side !== side || Math.abs(scorer.y - goalLineY(side === 0 ? 1 : 0)) > 210) return null;
      if (placeOf(hunting) !== 'arena') {
        // Up the ice, towards the scenery.
        return side === 0 ? { kind: hunting, side, by, on: -1, clean: clean(by, e.x, e.y) } : null;
      }
      return { kind: 'goal', side, by, on: -1, clean: clean(by, e.x, e.y) };
    }
    if (hunting !== 'goal') return null;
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
    const place = this.choose(plain);
    // Nothing is ready yet: another face-off, between teams that are.
    if (place < 0) {
      this.place = 0;
      return this.show('open', null, this.shot.teams, this.shot.wears);
    }
    this.place = place;
    const kind = ORDER[place]!;
    if (kind === 'cup' || (kind === 'open' && !this.castClip('open'))) {
      this.show(kind, null, [this.home, this.guest]);
      return this.invite();
    }
    if (kind in FLAT) return this.show(kind, null);
    const moment = kind as Moment;
    const clip = this.castClip(moment)!;
    if (this.finds[moment][0] === clip) this.finds[moment].shift();
    delete this.rough[moment];
    this.show(kind, clip);
  }

  private show(kind: Kind, clip: Clip | null, teams: readonly [TeamId, TeamId] = this.shot?.teams, wears: readonly [Wear, Wear] = ['home', 'home']): void {
    this.behind = this.held = 0;
    this.closing = Infinity;
    const count = (this.shot?.count ?? -1) + 1;
    if (clip) {
      this.match = clip.match;
      this.shot = { kind, count, teams: clip.teams, wears: clip.wears, side: clip.side, by: clip.by, on: clip.on, place: placeOf(kind), scene: null, age: 0, since: -clip.at };
      return;
    }
    // The flat ones leave the last shot standing behind them.
    const fresh = kind === 'open' || kind === 'cup';
    if (fresh) {
      this.match = filmed(teams);
      this.match.world.phaseTime = OPENING;
    }
    this.shot = {
      kind, count, teams, wears: fresh ? wears : this.shot.wears, side: 0, by: -1, on: -1, place: fresh ? 'arena' : this.shot.place,
      scene: kind === 'cup' ? { kind: 'lift', winner: 0, mine: true, age: CUP_FROM } : null, age: 0, since: 0,
    };
  }

  /** How fast it is going right now: slowest at the moment itself. 1 is normal speed. */
  get speed(): number {
    const { kind, since, by } = this.shot;
    if (kind in FLAT || kind === 'cup') return 0;
    if ((kind !== 'open' || by < 0) && kind !== 'goal' && kind !== 'hit' && kind !== 'save' && kind !== 'shootout') return 1;
    const slow = kind === 'hit' ? 0.25 : 0.35;
    if (since < 0) return slow + (1 - slow) * clamp((-since - (kind === 'hit' ? 6 : 14)) / 12, 0, 1);
    return slow + (0.6 - slow) * clamp((since - 10) / 12, 0, 1);
  }

  /** Real seconds left of this shot, near enough. */
  get left(): number {
    const { kind, age, since, by } = this.shot;
    if (kind === 'open' && by < 0) return OPEN_FOR - age;
    const flat = kind === 'cup' ? CUP_FOR : FLAT[kind];
    return flat ? flat - age : ((AFTER[kind] - since) * STEP) / this.speed;
  }

  /** How far it is towards the next step of play, from 0 to 1. */
  get blend(): number {
    return clamp(this.behind / STEP, 0, 1);
  }

  /**
   * Moves on by so many seconds. `before` and `after` are called around every
   * step of play. Says when it is time to hide the cut, and when to make it, which
   * waits until the next shot is ready. `plain` is the same as for `next`.
   */
  run(dt: number, before: () => void, after: () => void, plain = false): 'swipe' | 'cut' | null {
    const { shot } = this;
    shot.age += dt;
    if (shot.scene) shot.scene.age += dt;
    this.behind += dt * this.speed;
    while (this.behind >= STEP) {
      this.behind -= STEP;
      before();
      stepMatch(this.match, NOBODY);
      shot.since++;
      after();
    }
    if ((this.closing -= dt) <= 0) return 'cut';
    if (this.left > WIPE || this.closing < Infinity) return null;
    if (this.held < HOLD && this.choose(plain) < 0) {
      this.held += dt;
      return null;
    }
    this.closing = WIPE;
    return 'swipe';
  }
}
