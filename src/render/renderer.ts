import { ROLES } from '../data/styles';
import { coloursFor, dressed, kitOf, kitsFor, nameOf, numberOf, plate, shirtOf, slotOf, TEAM_IDS, WEARS, wearsFor } from '../data/teams';
import type { Kit, TeamId, Wear } from '../data/teams';
import { EMPTY, GOALS, lossLine, pick, SOFT, WAITING, WINS } from '../data/words';
import { bulk, DUEL, FIGHT, GOAL_PAUSE, LOADING, MATCH, NET, SHOT, SKATER, STEP, TWO_PLAYERS } from '../data/tuning';
import { ACTIONS, keyLabel as label, PLAYER_KEYS } from '../input/keyboard';
import type { Action } from '../input/keyboard';
import type { Touch } from '../input/touch';
import { WIPE } from '../replay';
import type { Replay } from '../replay';
import type { Kind, Shot } from '../reel';
import { isOvertime } from '../sim/match';
import type { Fight, Match } from '../sim/match';
import { isSudden } from '../sim/shootout';
import type { Duel } from '../sim/shootout';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import { PADS } from '../input/gamepad';
import type { Brand } from '../input/gamepad';
import { PLACE_IDS, PLACES } from '../data/places';
import arena from './places/arena.png?inline';
import backyard from './places/backyard.png?inline';
import pond from './places/pond.png?inline';
import type { Place } from '../data/places';
import { active, angleBetween, benchY } from '../sim/world';
import type { GameEvent, Goalie, Input, Side, Skater, World } from '../sim/types';
import { CUP } from '../data/cup';
import { anySeat, lampY, LAMP } from './arena';
import { banner } from './banner';
import { Ceremony, LIFTED } from './ceremony';
import type { Scene } from './ceremony';
import { Camera, dotsFor, LENS } from './camera';
import { Effects } from './effects';
import { handOf, Mood } from './outfit';
import { BODY, Brawl, cardFoot, cardSize, CARRY, Gait, Glory, Pose, portrait, rgb, Save } from './figure';
import { layoutFor, TOP_BAR } from './layout';
import type { Insets, Layout, Rect } from './layout';
import { doodle, handWidth, MARKER, puckAt, route, strip, whiteboard, write } from './coach';
import { logo } from './logo';
import { C } from './palette';
import { BOARDS, CLASSIC, goalBar, lineup } from './scoreboard';
import { Show } from './show';
import { Stage } from './stage';
import { drawLabel, drawText, textWidth } from './text';
import { wordmark } from './wordmark';

export interface Menu {
  /** Team cards are the first two items on the team screen and have no text. */
  items: readonly string[];
  index: number;
}

/** Something on screen that can be clicked or tapped. */
interface Tap extends Rect {
  item: number;
  /** -1 or 1 for the two halves of something with arrows. */
  dir: -1 | 0 | 1;
}

export interface Overlay {
  screen: 'start' | 'title' | 'places' | 'teams' | 'jerseys' | 'loading' | 'scene' | 'play' | 'paused' | 'keys' | 'over';
  menu: Menu | null;
  touch: boolean;
  /** First-time tips shown under each person's skater. */
  hints: readonly [string | null, string | null];
  /** Which set of keys to show for player 1 when playing alone. */
  soloSet: 0 | 1;
  stats: { fps: number; ms: number } | null;
  held: ReadonlySet<string>;
  /** The teams picked so far, and whether two people are picking. */
  picks: readonly [TeamId, TeamId];
  two: boolean;
  /** The sweaters asked for. The other team changes if theirs is too like yours. */
  wears: readonly [Wear, Wear];
  /** How far through the loading screen, from 0 to 1. */
  loaded: number;
  /** The square of the controls screen that is waiting for a key, and what just happened there. */
  asking: number | null;
  note: string;
  /** The highlight behind the first screens, or null for people who asked for less movement. */
  shot: Shot | null;
  /** The season, if this is the Cup Final, and the scene from it being shown. */
  cup: string;
  scene: Scene | null;
  /** The place being picked. */
  place: Place;
  /** The kind of controller in use, if that is what was used last, and which of its two main buttons are down. */
  pad: Brand | null;
  buttons: Readonly<{ b1: boolean; b2: boolean }>;
  /** Set while the browser won't allow any sound yet. */
  quiet: boolean;
}

/** A slanted sheet in one team's colours, both teams slamming together, or frost. */
export type Sweep = 'slant' | 'versus' | 'ice';

interface Spot { x: number; y: number }

export const ACTION_NAMES: Record<Action, string> = {
  up: 'SKATE UP', left: 'SKATE LEFT', down: 'SKATE DOWN', right: 'SKATE RIGHT', b2: 'SHOOT / HIT', b1: 'PASS / SWITCH',
};

/** What the two sets of keys are called. */
export const KEY_SETS = TWO_PLAYERS ? ['PLAYER 1', 'PLAYER 2'] : ['MAIN KEYS', 'SPARE KEYS'];

/** How wide a key is drawn. Keys with long names get longer caps. */
const capWidth = (code: string): number => (label(code).length > 2 ? textWidth(label(code)) + 8 : 15);

export const periodName = (n: number): string => ['1ST', '2ND', '3RD', 'OT'][n - 1] ?? 'OT';
const clockText = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Snapshots from the game, for picking a place. */
const VIEWS = Object.fromEntries(Object.entries({ arena, pond, backyard }).map(([id, address]) => {
  const picture = new Image();
  picture.src = address;
  return [id, picture];
})) as Record<Place, HTMLImageElement>;

/** Whoever is in the penalty box, and not just waiting for their turn in a shootout. */
const boxed = (w: World): Skater | undefined => w.skaters.find((s) => s.out > 0 && s.out < Infinity);

export class Renderer {
  readonly effects = new Effects();
  readonly show = new Show();
  layout!: Layout;
  /** What can be clicked or tapped on the current screen. */
  taps: Tap[] = [];
  teams!: readonly [TeamId, TeamId];
  /** Corner being aimed at, -1 to 1, for each person. */
  readonly aim: [number, number] = [0, 0];

  private readonly g: CanvasRenderingContext2D;
  private readonly stage: Stage;
  private readonly cam = new Camera();
  private readonly ceremony: Ceremony;
  /** The camera for the small picture in the corner. */
  private readonly closeCam = new Camera();
  /** Screen pixels in one dot, and where the rink picture is, in game pixels. */
  private dot = 1;
  private pic: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private shake = 0;
  private goalFlash = 0;
  private cheer = 0;
  private scored: Side = 0;
  /** Who the camera goes to after a goal. */
  private hero = 0;
  private lastPhase = '';
  /** Called as a skate digs in, so that what is heard matches what is seen. */
  onBlade: (x: number, y: number, power: number, stopping: boolean, who: number) => void = () => {};
  /** Which foot each skater last pushed with, and whether they are stopping. */
  private readonly feet: { left: boolean; stopping: number; rest: number }[] = [];
  private readonly strides: number[] = [];
  /** How fast each skater was going, and is gaining speed. */
  private readonly gains: { speed: number; rate: number }[] = [];
  /** How each skater is leaning into a turn, and their last speed. */
  private readonly leans: { x: number; y: number; vx: number; vy: number }[] = [];
  /** How each skater's body is placed: turned away from `facing`, moved over beside the puck, and crossing over (-1 left, 1 right). */
  private readonly sets: { turn: number; over: number; back: boolean; cross: number; doubt: number; swing: number; passing: boolean }[] = [];
  private clock = 0;
  /** Keeps menus moving while the game itself is paused. */
  private menuClock = 0;
  private lastDraw = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private kits!: readonly [Kit, Kit];
  /** The teams that the building is decorated for. */
  private home: readonly [TeamId, TeamId] = ['privateers', 'owls'];
  private season = '';
  private place: Place = 'arena';
  /** The colours of the swipe that is under way. */
  private sheet!: Kit;
  /** Pictures of players still to be drawn for the opening reel. */
  private toDraw: [Kit, number, number][] | null = null;
  /** Pictures for the team cards. */
  private readonly cards = new Map<string, HTMLCanvasElement>();
  /** The sweaters on show, and when they were last changed. */
  private readonly worn: { now: string; at: number }[] = [];
  private touch = false;
  /** The part of the screen showing the rink right now. */
  private view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private full: Rect = this.view;
  private menus = true;
  /** Which style of score box, from `BOARDS`. */
  board = 0;
  /** The replay being shown, or null. */
  private film: Replay | null = null;
  /** Whether its goal lamp and confetti have gone off yet. */
  private popped = false;
  /** Seconds left of the swipe that hides a cut. */
  private wiping = 0;
  private sweep: Sweep = 'slant';
  /** How long the current phase of play, and the current screen, have been showing. */
  private phase = '';
  private phaseAge = 0;
  private screen = '';
  private screenAge = 0;
  /** Seconds since the last picture. */
  private frame = 0;
  /** Which row of which menu the puck is by, on its way to the one picked. */
  private puckRow = { menu: '', at: 0 };
  /** When each team card last changed. */
  private readonly picked: { id: string; at: number }[] = [];
  /** Where the replay camera is looking, and how much it takes in. */
  private readonly aimed = { x: 0, y: 0, tall: 0 };
  /** Fades the score box while the play is underneath it. */
  private boardFade = 1;

  /** Positions one step ago, to draw smoothly between steps. */
  private prevSkaters: Spot[] = [];
  private readonly prevGoalies: Spot[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly prevPuck: Spot = { x: 0, y: 0 };

  /** The 3D picture goes on `rink`. Everything flat is drawn over it on `canvas`. */
  constructor(
    private readonly canvas: HTMLCanvasElement, private readonly rink: HTMLCanvasElement,
    teams: readonly [TeamId, TeamId], private readonly replay: Replay,
  ) {
    this.g = canvas.getContext('2d')!;
    this.stage = new Stage(rink);
    this.ceremony = new Ceremony(this.stage, this.cam, this.effects, this.show);
    this.resize();
    this.setTeams(teams);
  }

  /** `rink` is whose colours the building is in, if not theirs. `cup` is the season of a Cup Final. */
  setTeams(teams: readonly [TeamId, TeamId], wears: readonly [Wear, Wear] = ['home', 'home'], rink = teams, cup = '', place: Place = 'arena'): void {
    const kits = kitsFor(teams, wears);
    if (this.teams && place === this.place && cup === this.season && rink.every((id, i) => id === this.home[i]) && kits.every((kit, i) => kit.name === this.kits[i]!.name && kit.jersey === this.kits[i]!.jersey)) return;
    this.teams = teams;
    this.home = rink;
    this.season = cup;
    this.kits = kits;
    this.place = place;
    this.stage.dress(kits, coloursFor(rink), cup, place);
  }

  /** Finishes the place at once, for anyone who skips the loading screen. */
  ready(): void {
    this.stage.finish();
  }

  /** Gets a little more of everything else ready, a bit every frame. */
  prepare(): void {
    this.stage.prepare();
  }

  /** Whether that kind of highlight can be shown without a wait. */
  has(kind: Kind): boolean {
    return kind === 'pond' || kind === 'backyard' || kind === 'cup' ? this.stage.has(kind) : true;
  }

  /** What the building is called, or the place, if there isn't one. */
  private get rinkName(): string {
    return PLACES[this.place].at || this.kits[0].rink;
  }

  /** Whoever the building is decorated for against this team, so that it can stay that way. */
  rinkOf(home: TeamId): TeamId {
    const [a, b] = this.home;
    return a === home ? b : TEAM_IDS.find((id) => id !== home)!;
  }

  /** False while start-up work is still spread over the frames. */
  get settled(): boolean {
    return this.stage.settled;
  }

  /** For devices that can't keep up. */
  simplify(): void {
    this.effects.enabled = false;
    this.stage.fancy = false;
  }

  setBoard(board: number): void {
    this.board = board;
    this.resize();
  }

  setTouch(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    this.resize();
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    this.layout = layoutFor(box.width || innerWidth, box.height || innerHeight, devicePixelRatio || 1, this.touch, safeArea(), this.board === CLASSIC ? TOP_BAR : 0);
    const { width, height, detail, crisp } = this.layout;
    this.full = { x: 0, y: 0, w: width, h: height };
    this.canvas.width = width * detail;
    this.canvas.height = height * detail;
    this.canvas.style.imageRendering = crisp ? 'pixelated' : 'auto';
    // The rink has one canvas pixel for each screen pixel, so its dots are all square.
    this.rink.width = Math.round((box.width || innerWidth) * (devicePixelRatio || 1));
    this.rink.height = Math.round((box.height || innerHeight) * (devicePixelRatio || 1));
    this.g.setTransform(detail, 0, 0, detail, 0, 0);
    this.g.imageSmoothingEnabled = false;
    this.look(this.menus ? this.full : this.layout.view);
  }

  /** Points the rink picture at a part of the screen. */
  private look(view: Rect): void {
    this.view = view;
    const { scale } = this.layout;
    // Dots stay the same size whichever score box is chosen.
    const { upright, bar, inset } = this.layout;
    const spare = !this.menus && upright && !bar ? TOP_BAR + inset.top : 0;
    const dots = dotsFor(view.w * scale, view.h * scale, (view.h - spare) * scale);
    this.dot = dots.size;
    this.pic = { x: view.x, y: view.y, w: (dots.width * dots.size) / scale, h: (dots.height * dots.size) / scale };
    this.stage.fit(dots.width, dots.height);
    this.cam.fit(dots.width, dots.height);
    this.closeCam.fit(INSET.w, INSET.h);
  }

  /** The corner picture's place, in game pixels. */
  private get inset(): Rect {
    const k = this.dot / this.layout.scale;
    const { inset, upright } = this.layout;
    const r = { x: this.view.x + 12 + inset.left, y: this.view.y + 12 + (upright ? 0 : inset.top), w: INSET.w * k, h: INSET.h * k };
    // The score box has the top corner, so go under it, or beside it where thumbs need the bottom.
    if (this.board !== CLASSIC) {
      const board = this.boardAt;
      if (this.layout.pads && upright) r.y = board.y + board.h + 10;
      else if (this.layout.pads) r.x += board.w + 12;
      else r.y = this.layout.height - r.h - 38;
    }
    return r;
  }

  /** Draws one camera's picture. `at` is in game pixels; its size follows from the dots. */
  private shoot(cam: Camera, at: { x: number; y: number }): void {
    const { scale } = this.layout;
    const [w, h] = [cam.width * this.dot, cam.height * this.dot];
    this.stage.render(cam, this.clock, Math.min(1, this.cheer), [Math.round(at.x * scale), this.rink.height - Math.round(at.y * scale) - h, w, h]);
  }

  /** Turns a position on the page into game pixels. */
  toGame(clientX: number, clientY: number): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    return [
      ((clientX - box.left) / box.width) * this.layout.width,
      ((clientY - box.top) / box.height) * this.layout.height,
    ];
  }

  tapAt(clientX: number, clientY: number): Tap | null {
    const [x, y] = this.toGame(clientX, clientY);
    return this.taps.find((t) => inside(t, x, y)) ?? null;
  }

  /** Forget the last game's effects when a new one starts. */
  reset(): void {
    this.wiping = 0;
    this.newShot();
  }

  /** The same, but any swipe carries on. */
  newShot(): void {
    this.goalFlash = this.cheer = this.shake = 0;
    this.aimed.tall = 0;
    this.effects.clear();
    this.lastPhase = this.phase = '';
    this.show.clear();
    this.leans.length = this.sets.length = 0;
    this.stage.resurface();
    this.cam.cut();
  }

  /** Covers the screen after `WIPE` seconds, then uncovers it. `shut` starts with it covered. */
  wipe(sweep: Sweep = 'slant', shut = false): void {
    this.sweep = sweep;
    this.sheet = this.kits[this.scored];
    this.wiping = shut ? WIPE : WIPE * 2;
  }

  /** The end of a match, with something to celebrate or not. */
  finale(w: World, happy: boolean): void {
    this.scored = w.score[0] > w.score[1] ? 0 : 1;
    this.wipe('slant', true);
    this.party = happy;
    if (happy) this.show.fireworks(CENTER_Y - 70, this.kits[this.scored], 9, 110);
  }
  private party = false;
  /** Seconds left of telling everybody that a goalie is coming off. */
  private pulledFor = 0;

  /** Somebody has won a face-off. */
  faceWon(w: World): void {
    const by = w.skaters[w.puck.owner >= 0 ? w.puck.owner : w.chain[0] ?? -1];
    this.show.ring(CENTER_X, CENTER_Y, 44, by ? plate(this.kits[by.side]) : C.gold);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.effects.add(CENTER_X, CENTER_Y, 4, Math.cos(a) * 150, Math.sin(a) * 150, 40, 0.28, 1.1, i % 2 ? C.gold : C.white, 120);
    }
  }

  remember(w: World): void {
    if (this.prevSkaters.length !== w.skaters.length) this.prevSkaters = w.skaters.map(() => ({ x: 0, y: 0 }));
    w.skaters.forEach((s, i) => copy(this.prevSkaters[i]!, s));
    w.goalies.forEach((q, i) => copy(this.prevGoalies[i]!, q));
    copy(this.prevPuck, w.puck);
  }

  /** `ours` is false when a goal is scored against the only person playing. */
  onEvent(e: GameEvent, w: World, ours = true): void {
    const { effects: fx, show } = this;
    show.calm = this.calm.matches;
    if (e.type === 'goal') {
      this.goalFlash = 1;
      this.cheer = 2.4;
      this.scored = e.side ?? 0;
      this.hero = -1;
      this.shake = 6;
      const kit = this.kits[this.scored];
      fx.confetti(e.x, e.y, [plate(kit), kit.trim, C.gold, C.white]);
      show.punch(0.16);
      show.ring(e.x, e.y, 90, kit.trim);
      show.ring(e.x, e.y, 60, plate(kit));
      if (ours) {
        show.fireworks(e.y + (e.y < CENTER_Y ? 60 : -60), kit, 6);
        show.spotlights(2.6, [plate(kit), C.gold]);
      }
      if (w.tally[w.goal.by] === 3) show.hatTrick(e.x, e.y + (e.y < CENTER_Y ? 90 : -90));
    } else if (e.type === 'post') {
      this.shake = 3;
      fx.spray(e.x, e.y, 0, 0, 10);
      show.word('post', e.x, e.y, C.blue);
      show.ring(e.x, e.y, 26, C.gold);
    } else if (e.type === 'shot') {
      this.shake = Math.max(this.shake, e.power * 2);
      fx.spray(e.x, e.y, 0, 0, 4 + Math.round(e.power * 10));
      // Only a one-timer or a full wind-up is this hard.
      if (e.power > 0.95) {
        show.ring(e.x, e.y, 30, C.keyDark);
        show.punch(0.04);
      }
    } else if (e.type === 'save') {
      fx.spray(e.x, e.y, 0, 0, 8);
      if (e.power > 0.75) {
        show.word('save', e.x, e.y, plate(this.kits[e.y < CENTER_Y ? 1 : 0]));
        show.ring(e.x, e.y, 34, C.white);
      }
    } else if (e.type === 'pulled') {
      this.pulledFor = 2.6;
    } else if (e.type === 'slam') {
      this.shake = Math.max(this.shake, 2.5);
      fx.spray(e.x, e.y, 0, 0, 14);
    } else if (e.type === 'fumble') {
      fx.spray(e.x, e.y, 0, 0, 5);
    } else if (e.type === 'steal') {
      fx.spray(e.x, e.y, 0, 0, 8);
    } else if (e.type === 'punch') {
      this.shake = Math.max(this.shake, 3);
    } else if (e.type === 'hit') {
      this.shake = 5;
      if (e.by === undefined) return;
      fx.spray(e.x, e.y, 0, 0, 30);
      show.word(e.payback ? 'payback' : 'hit', e.x, e.y, C.red, e.payback ? 2 : 3);
      show.ring(e.x, e.y, 64, C.white);
      show.ring(e.x, e.y, 38, C.gold);
      show.punch(0.09);
      // Sparks.
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        fx.add(e.x, e.y, 14, Math.cos(a) * 190, Math.sin(a) * 190, 50, 0.3, 1.2, i % 2 ? C.gold : C.key, 160);
      }
    } else if (e.type === 'bump' && e.power > 0.4) {
      this.shake = Math.max(this.shake, e.power * 2.5);
      fx.spray(e.x, e.y, 0, 0, 10);
    } else if (e.type === 'board' && e.power > 0.4) {
      fx.spray(e.x, e.y, 0, 0, 5);
    } else if (e.type === 'drop') {
      show.punch(0.05);
    }
  }

  /** Ice thrown up by hard turns and bursts. Called once per step. */
  skate(w: World, inputs: readonly Input[]): void {
    if (w.phase !== 'play' && w.phase !== 'goal' && w.phase !== 'dead') return;
    w.skaters.forEach((s, i) => {
      if (s.out > 0) return;
      if (s.down > 0) {
        if (Math.hypot(s.vx, s.vy) > 40) this.effects.spray(s.x, s.y, s.vx, s.vy, 2);
        return;
      }
      const { x, y } = inputs[i]!;
      const speed = Math.hypot(s.vx, s.vy);
      const feet = (this.feet[i] ??= { left: false, stopping: 0, rest: 0 });
      const left = Math.sin((this.strides[i] ?? 0) * 1.05) > 0;
      const braking = speed > 80 && s.vx * x + s.vy * y < -30;
      if (braking && feet.stopping <= 0) this.onBlade(s.x, s.y, clamp(speed / 200, 0, 1), true, i);
      // Once for each stop, however long it takes.
      feet.stopping = braking ? 0.35 : feet.stopping - STEP;
      // They only push while they want to go somewhere. Little legs move faster than
      // real ones, so at full speed only every other push is heard, or it blurs into a hiss.
      feet.rest -= STEP;
      if (left !== feet.left && feet.rest <= 0 && speed > 24 && !braking && x * x + y * y > 0.05) {
        feet.rest = 0.42;
        this.onBlade(s.x, s.y, clamp(speed / 190, 0.25, 1) * (s.burst > 0 ? 1 : 0.8), false, i);
      }
      feet.left = left;
      const from = this.prevSkaters[i];
      if (from && speed > 25 && Math.hypot(s.x - from.x, s.y - from.y) < 12) {
        // Two blades, pushing in turn, so each cut comes and goes.
        const foot = left ? 3 : -3;
        const [dx, dy] = [(-s.vy / speed) * foot, (s.vx / speed) * foot];
        const hard = s.vx * x + s.vy * y < 0 || s.burst > 0;
        this.stage.cut(from.x + dx, from.y + dy, s.x + dx, s.y + dy, hard ? 1 : 0.5);
      }
      if (braking) this.effects.spray(s.x, s.y + 2, s.vx, s.vy, 2);
      if (s.burst > 0) this.effects.spray(s.x - s.vx * 0.04, s.y - s.vy * 0.04, -s.vx * 0.3, -s.vy * 0.3, 2);
    });
    const p = w.puck;
    if (p.shot && Math.hypot(p.vx, p.vy) > 300) this.effects.add(p.x, p.y, p.z + 1.2, 0, 0, 0, 0.16, 1.5, C.blue);
  }

  draw(w: World, m: Match | null, blend: number, dt: number, o: Overlay, touch: Touch): void {
    const { g, layout, replay } = this;
    const passed = dt;
    const now = performance.now();
    const real = clamp((now - this.lastDraw) / 1000, 0, 0.1);
    this.lastDraw = now;
    this.solo = !!m?.duel;
    const film = replay.playing ? replay : null;
    if (film !== this.film) this.cutTo(film);
    if (film) {
      film.show(o.screen === 'paused' ? 0 : blend);
      w = film.world;
      dt *= film.speed;
      this.refilm(film);
    }
    // Menus have no score bar or thumb controls, so the rink gets the whole screen.
    const menus = o.screen !== 'play' && o.screen !== 'paused';
    if (menus !== this.menus) {
      this.menus = menus;
      this.look(menus ? this.full : layout.view);
    }
    const { view } = this;
    const puck = film ? w.puck : mix(this.prevPuck, w.puck, blend);
    this.taps = [];
    // The crowd stays lively behind the first screens.
    this.clock += o.screen === 'start' || o.screen === 'loading' || o.scene ? real : dt;
    this.menuClock += real;
    this.frame = real;
    const scene = o.scene ?? o.shot?.scene ?? null;
    const over = o.screen === 'over' || !!scene;
    this.show.calm = this.calm.matches;
    if (o.screen !== this.screen) [this.screen, this.screenAge] = [o.screen, 0];
    this.screenAge += real;
    if (!film) {
      if (w.phase !== this.phase) {
        [this.phase, this.phaseAge] = [w.phase, 0];
        if (w.phase === 'lineup') this.show.clear();
      }
      this.phaseAge += dt;
    }
    if (over && !scene && this.party && !this.calm.matches && Math.random() < real * 34) {
      const kit = this.kits[this.scored];
      this.effects.shower(CENTER_X + (this.beside ? 10 : -20), CENTER_Y, [plate(kit), kit.trim, C.gold, C.white]);
    }
    this.effects.update(over ? real : dt);
    this.show.update(over ? real : dt, this.effects);
    this.show.burn(w, puck, dt, this.effects);
    this.cam.zoom = film || menus ? 0 : this.show.zoom;
    this.shake = Math.max(0, this.shake - dt * 18);
    this.pulledFor = Math.max(0, this.pulledFor - dt);
    this.stage.relieve(m && w.skaters.length > 6 ? m.empty : -1);
    this.goalFlash = Math.max(0, this.goalFlash - (scene ? real : dt) * 1.6);
    this.cheer = Math.max(0, this.cheer - (scene ? real : dt));

    const spots = film ? w.skaters : w.skaters.map((s, i) => mix(this.prevSkaters[i] ?? s, s, blend));
    const guards = film ? w.goalies : w.goalies.map((q, i) => mix(this.prevGoalies[i]!, q, blend));
    if (scene) {
      this.ceremony.look(scene, this.calm.matches, this.beside);
      if (scene.mine && scene.kind !== 'lift' || scene.age > LIFTED && scene.mine) this.cheer = Math.max(this.cheer, 0.6);
    } else if (film) {
      this.front = (w.score[0] + w.score[1]) % 2 === 1;
      this.follow(w, film.side, film.scorer, puck, passed);
    } else this.direct(w, m, puck, spots, dt, o, real);
    this.stage.begin(this.clock, this.cheer);
    this.stage.calm = this.calm.matches;
    this.stage.puckAt[0] = puck.x;
    this.stage.puckAt[1] = puck.y;
    if (scene) this.ceremony.act(scene, real, this.kits, this.calm.matches);
    else this.addPlayers(w, m, puck, spots, guards, dt, o);
    this.fadeBoard([puck, spots[m ? Math.max(0, m.control[0]) : 0]!], !!m?.fight, dt);
    if (!film) this.show.lay(this.stage.bits, over || m?.fight ? [] : w.skaters);
    this.effects.draw(this.stage.bits);
    this.shoot(this.cam, view);

    g.clearRect(0, 0, layout.width, layout.height);
    if (!menus && !film && o.screen === 'play' && this.stage.fancy) this.drawInset(w, m, spots, puck);
    if (!menus) {
      g.fillStyle = C.surround;
      if (view.y > 0) g.fillRect(0, 0, layout.width, view.y);
      const below = view.y + view.h;
      if (below < layout.height) g.fillRect(0, below, layout.width, layout.height - below);
      if (m?.fight) this.punchFlash(m.fight);
      else if (!film) this.drawTags(w, m, spots, o);
      if (!m?.fight && !film) this.show.paint(g, view, (x, y, z) => this.onScreen(x, y, z));
    }
    if (o.shot && o.screen === 'start') {
      if (m?.fight) this.punchFlash(m.fight);
      else this.show.paint(g, view, (x, y, z) => this.onScreen(x, y, z));
    }
    if (this.goalFlash > 0.75 && !this.calm.matches) {
      g.fillStyle = `rgba(255, 255, 255, ${(this.goalFlash - 0.75) * 2})`;
      g.fillRect(view.x, view.y, view.w, view.h);
    }
    if (!this.stage.works) drawText(g, 'THIS BROWSER CAN\'T DRAW 3D', layout.width / 2, 40, C.gold, { align: 0.5 });
    if (o.screen === 'start') this.drawStart(o);
    // The highlights change behind whatever there is to press.
    if (o.shot) this.drawWipe(real);
    if (o.screen === 'start') this.drawStartBar(o);
    this.drawInterface(w, m, o);
    if (o.screen === 'play' && layout.pads) this.drawPads(w, m, touch);
    if (o.screen !== 'paused' && !o.shot) this.drawWipe(real);
  }

  /** To the replay, or back to the match. */
  private cutTo(film: Replay | null): void {
    this.film = film;
    this.popped = false;
    this.cheer = this.goalFlash = this.shake = 0;
    this.leans.length = this.sets.length = 0;
    this.aimed.tall = 0;
    this.effects.clear();
    this.cam.cut();
  }

  /** The effects of the goal, all over again. */
  private refilm(film: Replay): void {
    const p = film.world.puck;
    if (p.shot && Math.hypot(p.vx, p.vy) > 300) this.effects.add(p.x, p.y, p.z + 1.2, 0, 0, 0, 0.1, 1.2, C.blue);
    if (!film.scored || this.popped) return;
    this.popped = true;
    this.cheer = 1.6;
    this.effects.confetti(p.x, p.y);
  }

  /** The replay camera: down by the ice, in front of the net or behind it. */
  private follow(w: World, side: Side, scorer: number, puck: Spot, dt: number): void {
    const { aimed, cam, front } = this;
    const target: Side = side === 0 ? 1 : 0;
    const line = goalLineY(target);
    // Keep whoever scored in the picture too, unless it was from a long way out.
    const by = w.skaters[scorer] ?? puck;
    const away = Math.max(Math.abs(puck.y - line), Math.min(170, Math.abs(by.y - line)) * 0.85);
    const aside = puck.x * 0.65 + by.x * 0.35 - CENTER_X;
    // Upright screens are narrow, so take in more to fit as much across.
    const shape = cam.width / cam.height;
    const tall = clamp(46 + away * 0.3 + Math.abs(aside) * 0.15, 50, 92) * clamp(1.25 / shape, 1, 1.75);
    const to = { x: CENTER_X + aside * 0.55, y: line + outward(target) * Math.min(away * 0.5, 120), tall };
    if (!aimed.tall) {
      Object.assign(aimed, to);
      // Look from the other side, so the shooter isn't in the way.
      this.swing = aside > 0 === front ? 0.45 : -0.45;
    }
    const ease = 1 - Math.exp(-4 * dt);
    for (const k of ['x', 'y', 'tall'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
    const yaw = (front === (target === 1) ? 0 : Math.PI) + this.swing;
    cam.near({ x: aimed.x, y: aimed.y, z: 16, tall: aimed.tall, pitch: front ? 0.36 : 0.42, yaw });
  }
  private swing = 0;
  private front = true;

  /** A slanted sheet of the scoring team's colours, sweeping from left to right. */
  private drawWipe(dt: number): void {
    if (this.wiping <= 0) return;
    this.wiping -= dt;
    if (this.calm.matches || this.wiping <= 0) return;
    const { g } = this;
    const { width, height } = this.layout;
    if (this.sweep !== 'slant') return this.drawCurtain(1 - this.wiping / (WIPE * 2));
    const done = 1 - this.wiping / (WIPE * 2);
    const slant = Math.round(height * 0.3);
    // Fully covered for a moment in the middle, when the cut happens.
    const edge = (t: number) => Math.round(-slant - 40 + clamp(t, 0, 1) * (width + slant + 80));
    const [back, front] = [edge((done - 0.56) / 0.44), edge(done / 0.44)];
    const kit = this.sheet;
    const sheet = (inset: number, color: string) => {
      const [a, b] = [back + inset, front - inset];
      if (b <= a) return;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(a, height);
      g.lineTo(a + slant, 0);
      g.lineTo(b + slant, 0);
      g.lineTo(b, height);
      g.fill();
    };
    g.save();
    sheet(0, C.ink);
    sheet(6, kit.trim);
    sheet(20, plate(kit));
    g.clip();
    const mark = logo(kit, 56, C.white);
    const big = mark.width * (Math.min(width, height) > 440 ? 3 : 2);
    g.drawImage(mark, Math.round((width - big) / 2), Math.round((height - big) / 2), big, big);
    g.restore();
  }

  /** The other ways of hiding a cut: both teams' colours slamming together, or the ice frosting over. */
  private drawCurtain(done: number): void {
    const { g } = this;
    const { width, height } = this.layout;
    // Shut from 0.42 to 0.56.
    const shut = Math.min(1, done < 0.5 ? (done / 0.42) ** 2 : 1 - ((done - 0.56) / 0.44) ** 2);
    if (this.sweep === 'ice') {
      const size = Math.ceil(Math.max(width, height) / 14);
      for (let x = 0; x * size < width; x++) {
        for (let y = 0; y * size < height; y++) {
          // Each block has its own moment, from the top corner to the bottom one.
          const late = ((x + y) * size) / (width + height);
          const t = clamp((done < 0.5 ? shut * 1.9 - late : shut * 1.9 - (1 - late)) / 0.9, 0, 1);
          if (t <= 0) continue;
          const s = Math.ceil(size * t);
          g.fillStyle = (x * 7 + y * 3) % 5 ? ((x + y) % 2 ? C.ice : '#b0c8f0') : C.white;
          g.fillRect(Math.round(x * size + (size - s) / 2), Math.round(y * size + (size - s) / 2), s, s);
        }
      }
      return;
    }
    const half = Math.ceil(width / 2);
    const gap = Math.round((1 - shut) * (half + 30));
    const lean = Math.round(height * 0.12);
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const dir = side ? 1 : -1;
      const door = (inset: number, color: string) => {
        const seam = half + dir * (gap + inset);
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(seam + lean, 0);
        g.lineTo(seam - lean, height);
        g.lineTo(half + dir * (width + lean * 2 + gap), height);
        g.lineTo(half + dir * (width + lean * 2 + gap), 0);
        g.fill();
      };
      door(0, C.ink);
      door(3, kit.trim);
      door(12, plate(kit));
      const mark = logo(kit, 56, C.white);
      const big = mark.width * (width > 520 ? 3 : 2);
      g.drawImage(mark, Math.round(half + dir * (half * 0.52 + gap) - big / 2), Math.round(height / 2 - big / 2 - dir * height * 0.12), big, big);
    }
    if (shut < 0.97) return;
    this.starburst(half, height / 2, 62, 50, C.gold);
    drawText(g, 'VS', half, height / 2 - 21, C.white, { size: 6, align: 0.5, shadow: C.red });
  }

  private starburst(x: number, y: number, rx: number, ry: number, color: string): void {
    const { g } = this;
    for (const [edge, fill] of [[4, C.ink], [0, color]] as const) {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const reach = i % 2 ? 0.7 : 1;
        g.lineTo(x + Math.cos(a) * (rx + edge) * reach, y + Math.sin(a) * (ry + edge) * reach);
      }
      g.fill();
    }
  }

  /** How far either side of the middle is free of thumb controls. */
  private clearOf(mid: number): number {
    const { pads, upright } = this.layout;
    return pads && !upright ? Math.min(mid - pads.stick.x - pads.stick.r, pads.b1.x - pads.b1.r - mid) : mid;
  }

  /** Where the score box floats: always the top left corner. */
  private get boardAt(): Rect {
    const { inset } = this.layout;
    const { w, h } = BOARDS[this.board]!;
    return { x: 12 + inset.left, y: 12 + inset.top, w, h };
  }

  private fadeBoard(play: readonly Spot[], fight: boolean, dt: number): void {
    const r = this.boardAt;
    const under = !fight && this.board !== CLASSIC && play.some((p) => {
      const [x, y] = this.onScreen(p.x, p.y, 6);
      return x > r.x - 14 && x < r.x + r.w + 14 && y > r.y - 14 && y < r.y + r.h + 26;
    });
    this.boardFade += ((under ? 0.3 : 1) - this.boardFade) * (1 - Math.exp(-10 * dt));
  }

  /** Points the main camera: at the play, or right up close for a fight. */
  private direct(w: World, m: Match | null, puck: Spot, spots: readonly Spot[], dt: number, o: Overlay, real: number): void {
    const { cam } = this;
    const people = m ? m.people : [true, false];
    const phase = m?.fight ? 'fight' : w.phase;
    if (phase === 'lineup' && phase !== this.lastPhase) {
      cam.cut();
      // The ice is cleaned between periods.
      if (this.lastPhase === 'break') this.stage.resurface();
    }
    this.lastPhase = phase;
    const rattle = this.calm.matches || o.screen === 'paused' ? 0 : this.shake * (m?.fight ? 0.25 : 0.5);
    const [dx, dy] = [(Math.random() * 2 - 1) * rattle, (Math.random() * 2 - 1) * rattle];
    if (m?.fight) {
      const at = this.ring(w, m.fight);
      const intro = m.fight.stage === 'intro' ? m.fight.time * 8 : 0;
      const tall = this.fightTall + intro;
      cam.closeup({ x: at.x + m.fight.bar * 5, y: at.y, z: 21, tall, pitch: 0.16, yaw: Math.sin(this.clock * 0.9) * 0.12 }, dx, dy);
      return;
    }
    if (o.shot && o.shot.kind !== 'open') return this.aimShot(o.shot, w, puck, spots, dt, real, dx, dy);
    if (o.screen === 'start' || o.shot) {
      // Down on the ice as the two centres square up, leaving the top for the title.
      const tall = Math.max(56, (47 * cam.height) / cam.width);
      cam.near({ x: CENTER_X, y: CENTER_Y, z: 14 + tall * 0.36, tall, pitch: 0.13, yaw: 0.95 + Math.sin(this.menuClock * 0.25) * 0.3 }, 0, 0);
      return;
    }
    if (o.screen === 'loading') {
      cam.closeup({ x: CENTER_X, y: CENTER_Y, z: 30, tall: 120, pitch: 0.4, yaw: 0.5 - o.loaded * 0.5 }, 0, 0);
      return;
    }
    if (m && phase === 'over' && o.screen === 'over') {
      const yaw = Math.sin(this.menuClock * 0.4) * 0.12;
      if (this.beside) cam.closeup({ x: CENTER_X + 24, y: CENTER_Y, z: 25, tall: 54, pitch: 0.2, yaw }, 0, 0);
      else {
        // Far enough back to fit all three across, and aimed low to leave them at the top.
        const tall = Math.max(116, ((o.cup ? 84 : 104) * cam.height) / cam.width);
        cam.closeup({ x: CENTER_X - 20, y: CENTER_Y, z: 27 - tall * 0.37, tall, pitch: 0.3, yaw }, 0, 0);
      }
      return;
    }
    if (m?.duel) return this.followDuel(m.duel, puck, dt, dx, dy);
    const me = spots[m ? Math.max(0, m.control[0]) : 0]!;
    // With one person, keep them in mind. With two, the puck is the only fair target.
    const share = (people[0] && people[1]) || !people[0] ? 0 : 0.25;
    const lead = clamp(w.puck.vy * 0.22, -50, 50);
    cam.track(puck.x + (me.x - puck.x) * share, puck.y + (me.y - puck.y) * share + lead, 4.5, dt, dx, dy);
  }

  /** A shootout: the usual view, but closing in on the shooter and the goalie as they meet. */
  private followDuel(d: Duel, puck: Spot, dt: number, dx: number, dy: number): void {
    const net: Side = d.side === 0 ? 1 : 0;
    const line = goalLineY(net);
    const depth = Math.max(0, (puck.y - line) * outward(net));
    const near = 1 - clamp((depth - 60) / 300, 0, 1);
    const want = 0.1 + near * near * 0.26;
    // Drifts in and out, whatever the puck does.
    this.closing += (want - this.closing) * (1 - Math.exp(-3.5 * dt));
    this.cam.zoom += this.closing;
    // Ahead of the shooter, so that the goalie comes into view early.
    this.cam.track(puck.x, line + outward(net) * Math.max(20, depth * 0.8 - 40), 5, dt, dx, dy);
  }
  private closing = 0;

  /** The highlight cameras: the replay ones at the net, one circling a hit, and the one people play with. */
  private aimShot(shot: Shot, w: World, puck: Spot, spots: readonly Spot[], dt: number, real: number, dx: number, dy: number): void {
    const { cam, aimed } = this;
    if (shot.kind === 'teams' || shot.kind === 'jerseys') return;
    if (shot.kind === 'rush') return cam.track(puck.x, puck.y + clamp(w.puck.vy * 0.22, -50, 50), 4.5, dt, dx, dy);
    if (shot.kind === 'pond' || shot.kind === 'backyard') {
      // Low and wide, looking up the ice, so there is plenty to see behind the play.
      this.front = true;
      const wide = clamp(1.4 / (cam.width / cam.height), 1, 1.9);
      const to = { x: CENTER_X + (puck.x - CENTER_X) * 0.55, y: puck.y - 26, tall: 128 * wide };
      if (!aimed.tall) Object.assign(aimed, to);
      const ease = 1 - Math.exp(-3 * dt);
      for (const k of ['x', 'y'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
      return cam.closeup({ x: aimed.x, y: aimed.y, z: 34, tall: aimed.tall - shot.age * 4, pitch: 0.2, yaw: (shot.count % 2 ? 1 : -1) * (0.3 - shot.age * 0.07) }, dx, dy);
    }
    if (shot.kind === 'shootout') {
      // Over the shooter's shoulder, all the way in.
      this.front = true;
      const net: Side = shot.side === 0 ? 1 : 0;
      const line = goalLineY(net);
      const depth = clamp((puck.y - line) * outward(net), 0, 300);
      const to = { x: CENTER_X + (puck.x - CENTER_X) * 0.5, y: line + outward(net) * depth * 0.5, tall: (50 + depth * 0.34) * clamp(1.2 / (cam.width / cam.height), 1, 1.5) };
      if (!aimed.tall) Object.assign(aimed, to);
      const ease = 1 - Math.exp(-5 * real);
      for (const k of ['x', 'y', 'tall'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
      return cam.near({ x: aimed.x, y: aimed.y, z: 17, tall: aimed.tall, pitch: 0.27, yaw: (net === 1 ? 0 : Math.PI) + 0.35 }, dx, dy);
    }
    if (shot.kind === 'goal' || shot.kind === 'save') {
      this.front = shot.kind === 'save';
      return this.follow(w, shot.side, shot.by, puck, real);
    }
    const [a, b] = [spots[shot.by]!, spots[shot.on]!];
    // The one being hit fills the picture more and more as the other one arrives.
    const apart = Math.hypot(a.x - b.x, a.y - b.y);
    const to = { x: b.x * 0.65 + a.x * 0.35, y: b.y * 0.65 + a.y * 0.35, tall: clamp(38 + apart * 0.4, 42, 84) * clamp(1.2 / (cam.width / cam.height), 1, 1.6) };
    if (!aimed.tall) {
      Object.assign(aimed, to);
      // From the middle of the ice, so the boards and the glass never get in the way.
      this.swing = Math.atan2(to.x - CENTER_X, CENTER_Y - to.y);
    }
    const ease = 1 - Math.exp(-6 * real);
    for (const k of ['x', 'y', 'tall'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
    cam.near({ x: aimed.x, y: aimed.y, z: 17, tall: aimed.tall, pitch: 0.3, yaw: this.swing + 0.3 - shot.age * 0.12 }, dx, dy);
  }

  /** Whether the end screen has room for the winners beside the results, rather than above them. */
  private get beside(): boolean {
    return this.layout.width > 620 && !this.layout.upright;
  }

  /** The small framed close-up: the two centres before a face-off, or the scorer. */
  private drawInset(w: World, m: Match | null, spots: readonly Spot[], puck: Spot): void {
    const { closeCam } = this;
    const r = this.inset;
    let name = '';
    if (m && !m.duel && (w.phase === 'lineup' || w.phase === 'drop')) {
      const push = Math.min(1, w.phaseTime / 2) * 4;
      closeCam.near({ x: CENTER_X, y: CENTER_Y, z: 20, tall: 35 - push, pitch: 0.42, yaw: 0.75 });
      name = 'FACE OFF';
    } else if (w.phase === 'goal' && w.goal.soft && w.phaseTime > GOAL_PAUSE - 1.75) {
      // The one who let it in has the better story.
      const beaten = w.goalies[this.scored ? 0 : 1];
      closeCam.near({ x: beaten.x, y: beaten.y, z: 25, tall: 47, pitch: 0.18, yaw: (this.scored ? Math.PI : 0) + 0.4 });
      name = this.kits[beaten.side].players[3];
    } else if (w.phase === 'goal' && this.goalFlash < 0.7) {
      if (this.hero < 0) this.hero = w.goal.by >= 0 ? w.goal.by : nearest(w, this.scored, puck);
      const at = spots[this.hero]!;
      closeCam.near({ x: at.x, y: at.y, z: 27, tall: 36, pitch: 0.2, yaw: (at.x < CENTER_X ? -1 : 1) * 0.35 });
      name = 'GOAL';
    } else return;
    this.shoot(closeCam, r);
    const { g } = this;
    this.bevel(r);
    const wide = textWidth(name) + 8;
    g.fillStyle = C.panel;
    g.fillRect(r.x, r.y + r.h - 12, wide, 12);
    drawText(g, name, r.x + 4, r.y + r.h - 9, C.gold);
  }

  /** How much of the height of the picture a fight fills. Upright screens have to stand further back. */
  private get fightTall(): number {
    return Math.max(38, (44 * this.cam.height) / this.cam.width);
  }

  /** Where a fight takes place: between the two, but with room for the camera in front of the net and the goalie. */
  private ring(w: World, f: Fight): Spot {
    // It starts from a little further back.
    const room = 40 * bulk + (this.fightTall + 12) / LENS;
    const [a, b] = [w.skaters[f.who[0]]!, w.skaters[f.who[1]]!];
    return { x: clamp((a.x + b.x) / 2, 90, CENTER_X * 2 - 90), y: clamp((a.y + b.y) / 2, 120, goalLineY(0) - room) };
  }

  /** Everybody on the ice, the puck, and the marks under them. */
  private addPlayers(w: World, m: Match | null, puck: Spot, spots: readonly Spot[], guards: readonly Spot[], dt: number, o: Overlay): void {
    const { stage } = this;
    const { figures, marks, bits } = stage;
    const control = this.film ? [-1, -1] : m ? m.control : [0, -1];
    const f = m?.fight ?? null;
    const at = f ? this.ring(w, f) : null;
    const ending = w.phase === 'over' && o.screen === 'over';
    w.skaters.forEach((s, i) => {
      const p = spots[i]!;
      // The left wings would stand in front of the opening picture.
      if ((o.shot ? o.shot.kind === 'open' : o.screen === 'start') && slotOf(i) === 1) return;
      if (ending) {
        // The three winners celebrate together at centre ice, facing the camera.
        if (w.score[s.side] < w.score[s.side === 0 ? 1 : 0]) return;
        if (i > 5) return;
        const [x, y, turn] = PODIUM[i % 3]!;
        if (o.cup) {
          // The captain has the cup, and nobody has a stick.
          if (i % 3) this.ceremony.skater(this.kits, s.side, i % 3, Glory.Joy, CENTER_X + x, CENTER_Y + y, Math.PI / 2 + turn);
          else this.ceremony.hero(this.kits, s.side, CENTER_X + x, CENTER_Y + y, Math.PI / 2 + turn);
          return;
        }
        stage.add(figures.skater(Pose.Cheer), s.side, i % 3, CENTER_X + x, CENTER_Y + y, 0, Math.PI / 2 + turn, { size: BODY, mood: Mood.Shout, hand: handOf(this.kits[s.side], i % 3) });
        return;
      }
      if (s.out === Infinity) return;
      const lean = (this.leans[i] ??= { x: 0, y: 0, vx: s.vx, vy: s.vy });
      if (dt > 0) {
        // Tip towards wherever they are pushing.
        const ease = 1 - Math.exp(-9 * dt);
        lean.x += (clamp((s.vx - lean.vx) / dt / 1500, -0.3, 0.3) - lean.x) * ease;
        lean.y += (clamp((s.vy - lean.vy) / dt / 1500, -0.3, 0.3) - lean.y) * ease;
        lean.vx = s.vx;
        lean.vy = s.vy;
      }
      // In a fight, the fighters are drawn apart, and nobody blocks the view.
      if (f && at && (f.who.includes(i) || (p.y > at.y - 12 && Math.abs(p.x - at.x) < 70))) return;
      const upright = s.down <= 0;
      const set = (this.sets[i] ??= { turn: 0, over: 0, back: false, cross: 0, doubt: 0, swing: 0, passing: false });
      // Speeding up sideways is a turn, with one skate crossing over the other.
      const aside = Math.cos(s.facing) * lean.y - Math.sin(s.facing) * lean.x;
      const giving = this.backing(w, s, puck, set.back) && !control.includes(i);
      const cross = !giving && Math.hypot(s.vx, s.vy) > 90 && Math.abs(aside) > (set.cross ? 0.05 : 0.12) ? Math.sign(aside) : 0;
      // They commit to it, rather than changing their feet at every twitch.
      set.doubt = giving === set.back && cross === set.cross ? 0 : set.doubt + dt;
      const busy = !upright || w.puck.owner === i || w.puck.passTo === i || s.burst > 0 || s.swing > 0 || w.phase !== 'play';
      if (set.doubt > (set.back || set.cross ? 0.22 : 0.07) || (busy && set.back)) {
        [set.back, set.cross] = [giving, cross];
        set.doubt = 0;
      }
      const { back } = set;
      const want = back ? angleBetween(s.facing, Math.atan2(puck.y - p.y, puck.x - p.x)) : 0;
      set.turn += angleBetween(set.turn, want) * (1 - Math.exp((back ? -9 : -16) * dt));
      if (!back && Math.abs(set.turn) < 0.03) set.turn = 0;
      // The same swing is for shots and passes.
      if (s.swing > set.swing) set.passing = !w.puck.shot && w.phase === 'play';
      set.swing = s.swing;
      const pose = this.poseOf(w, s, i, dt, back, set.passing);
      const slot = slotOf(i);
      const hand = handOf(this.kits[s.side], slot);
      const fuming = s.mad > 0 && active(s) && (w.phase === 'play' || w.phase === 'lineup' || w.phase === 'drop');
      const mood = pose === Pose.Cheer || pose === Pose.Fist || pose === Pose.Hug ? Mood.Shout : !upright ? Mood.Hurt : pose === Pose.Burst || (pose >= Pose.Windup && pose <= Pose.Follow) || pose === Pose.Poke || fuming ? Mood.Grit : Mood.Calm;
      // Beside the line of the puck, so that the blade is behind it. Nobody jumps there between poses.
      const over = pose < Pose.Cheer || (pose >= Pose.Stop && pose <= Pose.Poke) ? hand * CARRY * BODY * bulk : 0;
      set.over += (over - set.over) * (1 - Math.exp(-14 * dt));
      if (Math.abs(over - set.over) < 0.2) set.over = over;
      // Away from the puck, at speed, they let go with the lower hand to swing that arm.
      const free = w.puck.owner !== i && w.puck.passTo !== i && Math.hypot(s.vx, s.vy) > 75;
      // Left-handers are mirrored, and so are their turns.
      const gait = back ? Gait.Back : set.cross ? (set.cross * hand < 0 ? Gait.Left : Gait.Right) : free ? Gait.Free : Gait.Both;
      const look = s.facing + set.turn;
      const [x, y] = [p.x + Math.sin(look) * set.over, p.y - Math.cos(look) * set.over];
      stage.add(figures.skater(pose, gait), s.side, slot, x, y, 0, look, { leanX: upright ? lean.x : 0, leanY: upright ? lean.y : 0, size: (f ? BODY : BODY * bulk) * ROLES[slot]!.size, mood, hand });
      // Steam comes off somebody with a score to settle.
      if (fuming && !this.menus && !this.film) {
        for (let k = 0; k < 4; k++) {
          const t = (this.clock * 1.5 + k / 4) % 1;
          const [px, py] = [x + (k % 2 ? 5 : -5) * bulk * (0.6 + t), y];
          bits.dot(px, py, (34 + t * 16) * BODY * bulk, (3.4 - t * 1.8) * bulk, t < 0.5 ? RED : STEAM, 1 - t * 0.6);
        }
      }
      const lining = m && !m.duel && m.people[s.side] && (w.phase === 'lineup' || w.phase === 'drop');
      if (lining && control[s.side] !== i) marks.star(x, y, 19 * bulk, unit(positionOf(s.side, i) === 'L' ? C.gold : C.red));
      if (control[s.side] === i && active(s) && !this.menus && !f) {
        marks.star(x, y, 19 * bulk, s.burstWait > 0 ? GREY : unit(s.side ? C.two : C.one));
        if (s.charge > SHOT.tapTime) this.markAim(s, puck, this.aim[s.side]!);
      }
    });
    // Nothing else is in that picture, not even the puck.
    if (ending) return;
    w.goalies.forEach((q, i) => {
      const p = guards[i]!;
      const [angle, pose] = this.goaliePose(w, q, p, puck);
      stage.add(figures.goalie(pose), q.side, 3, p.x, p.y, 0, angle, { size: f ? BODY : BODY * bulk, onIce: p.x > 0 });
      if (m?.duel && m.people[q.side] && m.duel.side !== q.side && !this.menus && !this.film) marks.star(p.x, p.y, 21 * bulk, unit(q.side ? C.two : C.one));
    });
    if (f && at) this.addFight(f, at);
    else if (w.puck.z < 60) stage.add(figures.puck, 0, 0, puck.x, puck.y, w.puck.z, 0, { size: BODY * bulk });
    const lamp = stage.lamp;
    lamp[3] = 0;
    if (dt > 0 && this.place === 'arena' && !this.calm.matches && Math.random() < (this.cheer > 0 ? 0.5 : w.phase === 'lineup' || w.phase === 'drop' ? 0.2 : 0.02)) {
      // Camera flashes in the crowd.
      this.effects.add(...anySeat(), 0, 0, 0, 0.09, 2.2, C.white);
    }
    if (this.cheer > 0 && this.place === 'arena' && o.screen !== 'paused') {
      // The goal lamp behind the net that was scored on.
      const y = lampY(this.scored === 0 ? 1 : 0);
      const lit = this.calm.matches || Math.floor(this.clock * 6) % 2 === 0;
      lamp[0] = CENTER_X;
      lamp[1] = y;
      lamp[2] = LAMP;
      // A slow, gentle swell: fast red flashes over a wide area can harm some people.
      lamp[3] = this.calm.matches ? 0.5 : 0.5 + 0.2 * Math.sin(this.clock * 6);
      // From behind the net the lamp itself is right by the camera, so only show its light.
      if ((this.film || o.shot) && !this.front) return;
      if (lit) bits.glow(CENTER_X, y, LAMP, 26, RED, 1);
      bits.dot(CENTER_X, y, LAMP, 4, RED, 1);
    }
  }

  /** The two fighters, and whatever is flying off them. */
  private addFight(f: Fight, at: Spot): void {
    const { stage } = this;
    for (const side of [0, 1] as const) {
      const foe = side === 0 ? 1 : 0;
      const dir = side === 0 ? -1 : 1;
      let pose: number = Brawl.Guard;
      if (f.stage === 'done') pose = f.winner === side ? Brawl.Win : Brawl.Beaten;
      else if (f.punch[side] > 0) pose = f.arm[side] ? Brawl.Right : Brawl.Left;
      else if (f.punch[foe] > 0) pose = Brawl.Hurt;
      // Losing ground pushes a fighter back; they circle while squaring up.
      const circle = f.stage === 'intro' ? Math.sin(this.clock * 5 + side) * 1.5 : 0;
      const step = f.stage === 'intro' ? 12 + f.time * 5 : pose === Brawl.Beaten ? 21 : 11.5;
      const jolt = pose === Brawl.Hurt && !this.calm.matches ? this.shake * 0.35 : 0;
      const angle = side === 0 ? 0.35 : Math.PI - 0.35;
      // The winner turns to the crowd.
      const turn = pose === Brawl.Win ? Math.PI / 2 : angle;
      const mood = pose === Brawl.Win ? Mood.Shout : pose === Brawl.Hurt || pose === Brawl.Beaten ? Mood.Hurt : Mood.Grit;
      stage.add(stage.figures.fighter(pose), side, f.who[side]! % 3, at.x + dir * (step + jolt) + f.bar * 7 + circle, at.y, 0, turn, { mood });
    }
    if (f.stage === 'intro') {
      const t = FIGHT.intro - f.time;
      for (let i = 0; i < 8; i++) {
        const dir = i % 2 ? 1 : -1;
        const kit = this.kits[i % 2]!;
        stage.bits.dot(at.x + dir * (12 + t * (14 + i * 6)), at.y + 4 + (i % 3) * 4 * t, Math.max(2, 28 + t * (62 + i * 8) - t * t * 80),
          i > 5 ? 2.8 : 1.9, unit(i > 5 ? kit.helmet : kit.gloves), 1);
      }
    } else if (f.stage === 'go' && f.punch[0] + f.punch[1] > 0) {
      for (let i = 0; i < 5; i++) {
        stage.bits.dot(at.x - 16 + i * 8, at.y + 5, 2 + ((this.clock * 24 + i * 5) % 9), 1.3, SNOW, 0.8);
      }
    }
  }

  /** Whether a computer player is giving ground in front of the puck, and should watch it and skate backwards. */
  private backing(w: World, s: Skater, puck: Spot, already: boolean): boolean {
    const { owner, passTo } = w.puck;
    const holder = owner >= 0 ? owner : passTo;
    if (w.phase !== 'play' || holder < 0 || w.skaters[holder]!.side === s.side) return false;
    if (s.down > 0 || s.out > 0 || s.burst > 0 || s.swing > 0) return false;
    const [dx, dy, speed] = [puck.x - s.x, puck.y - s.y, Math.hypot(s.vx, s.vy)];
    const d = Math.hypot(dx, dy);
    if (d < 34 || d > 300 || speed < 25) return false;
    return s.vx * dx + s.vy * dy < (already ? 0 : -0.35) * speed * d;
  }

  private poseOf(w: World, s: Skater, index: number, dt: number, back: boolean, passing: boolean): number {
    const speed = Math.hypot(s.vx, s.vy);
    // Longer, slower strides than running: about two pushes a second each side at full speed.
    const stride = (this.strides[index] = ((this.strides[index] ?? index * 1.7) + dt * (3.2 + speed * 0.035)) % 6);
    const gain = (this.gains[index] ??= { speed, rate: 0 });
    if (dt > 0) {
      gain.rate += ((speed - gain.speed) / dt - gain.rate) * (1 - Math.exp(-12 * dt));
      gain.speed = speed;
    }
    if (s.down > 0) return s.down > 0.95 ? Pose.Tumble : s.down > 0.3 ? Pose.Flat : Pose.Kneel;
    if (s.out > 0) return Pose.Rest;
    if (w.phase === 'goal' && s.side === this.scored) return this.joy(w, s, index);
    // The game is over: the winners celebrate and the others stand and watch.
    const beaten = w.phase === 'goal' || (w.phase === 'over' && w.score[s.side] < w.score[s.side === 0 ? 1 : 0]);
    if (beaten && speed < 70) return slotOf(index) === 1 ? Pose.Rest : Pose.Slump;
    if (w.phase === 'over') return Pose.Cheer;
    if (w.phase === 'break') return Pose.Rest;
    if (w.phase === 'dead') return speed < 70 ? Pose.Slump : Pose.Glide;
    if (s.swing > 0) return passing ? Pose.Pass : s.swing > 0.14 ? Pose.Shoot : Pose.Follow;
    if (s.charge > SHOT.tapTime || s.ready > 0) return Pose.Windup;
    if (s.burst > 0) return Pose.Burst;
    if (s.poke > 0 && w.puck.owner !== index) return Pose.Poke;
    if ((w.phase === 'lineup' || w.phase === 'drop') && Math.abs(s.x - CENTER_X) < 10) return Pose.Draw;
    if (back) return stride;
    // Turned against the slide: a hockey stop, skates sideways.
    if (speed > 55 && s.vx * Math.cos(s.facing) + s.vy * Math.sin(s.facing) < -0.3 * speed) return Pose.Stop;
    // Nobody pushes while they are slowing down.
    return speed < 24 || gain.rate < -70 ? Pose.Glide : stride;
  }

  /** Scorers slide on one knee every other goal, or throw their arms up. Teammates come in to hug them. */
  private joy(w: World, s: Skater, index: number): number {
    const hero = w.skaters[w.goal.by];
    if (s === hero) return (w.score[0] + w.score[1]) % 2 && (this.film || w.phaseTime > 0.7) ? Pose.Fist : Pose.Cheer;
    return hero && hero.side === s.side && Math.hypot(hero.x - s.x, hero.y - s.y) < 32 * bulk && index !== w.goal.by ? Pose.Hug : Pose.Cheer;
  }

  private goaliePose(w: World, q: Goalie, at: Spot, puck: Spot): [angle: number, pose: number] {
    const out = outward(q.side);
    // Square up to the puck, but never turn towards the net.
    const angle = Math.atan2(Math.max(20, (puck.y - at.y) * out) * out, puck.x - at.x);
    // Which way the puck, or the goalie, is going as the goalie sees it.
    const right = -Math.sin(angle);
    // On the way to the bench, and then watching from it.
    if (q.gone) return at.x > 0 ? [Math.atan2(benchY(q.side) - at.y, -at.x), Math.floor(this.clock * 5) % 2 ? Save.Shuffle : Save.Tall] : [0, Save.Tall];
    if (w.phase === 'goal' && q.side !== this.scored) {
      const t = GOAL_PAUSE - w.phaseTime;
      // Stick up, and down. Twice.
      if (w.goal.soft && !this.film && ((t > 0.36 && t < 0.6) || (t > 0.86 && t < 1.1))) return [angle, Save.Raise];
      return [angle, w.goal.soft && !this.film && t >= 0.6 && t < 1.4 ? Save.Slam : Save.Beaten];
    }
    if (q.holding > 0) return [angle, Save.Hold];
    if (q.saving > 0) {
      const wide = (puck.x - at.x) * right;
      return [angle, Math.abs(wide) < 6 * bulk ? Save.Butterfly : wide > 0 ? Save.Right : Save.Left];
    }
    if (q.dive !== 0 || (q.steer === null && Math.abs(q.vx) > 80 * bulk)) return [angle, q.vx * right > 0 ? Save.Right : Save.Left];
    // Stands up to rest while the play is at the other end.
    if (Math.abs(puck.y - at.y) > 420 || w.phase === 'break' || w.phase === 'dead' || w.phase === 'over') return [angle, Save.Tall];
    // One step for so much ice covered, not for so much time.
    return [angle, Math.abs(q.vx) > 12 && Math.floor(at.x / 5) % 2 ? Save.Shuffle : Save.Ready];
  }

  /** Shows which part of the net a shot would be aimed at. */
  private markAim(s: Skater, puck: Spot, aim: number): void {
    const target: Side = s.side === 0 ? 1 : 0;
    const line = goalLineY(target);
    if (aim === 0 || Math.abs(puck.y - line) > 330 || (puck.y - line) * outward(target) < 4) return;
    const color = unit(plate(this.kits[s.side]));
    const x = CENTER_X + aim * (NET.halfWidth - 6 * bulk);
    const [dx, dy] = [x - puck.x, line - puck.y];
    const far = Math.hypot(dx, dy);
    const turn = Math.atan2(dy, dx);
    for (let d = 8; d < far - 4; d += 11) {
      this.stage.marks.tile(puck.x + (dx * d) / far, puck.y + (dy * d) / far, 3, 1.1, turn, color, 0.9);
    }
    this.stage.bits.dot(x, line, 9, 4, color, 1);
    this.stage.bits.dot(x, line + 0.5, 9, 2, WHITE, 1);
  }

  /** Where a point on the rink is on the screen, in game pixels. */
  private onScreen(x: number, y: number, z: number): [number, number] {
    this.cam.project(x, y, z, this.spot);
    const { pic } = this;
    return [pic.x + ((this.spot[0] + 1) / 2) * pic.w, pic.y + ((1 - this.spot[1]) / 2) * pic.h];
  }
  private readonly spot: [number, number] = [0, 0];

  /** Arrows, power bars and tips that belong to a player but are always readable. */
  private drawTags(w: World, m: Match | null, spots: readonly Spot[], o: Overlay): void {
    if (w.phase === 'goal' || w.phase === 'break' || w.phase === 'over') return;
    const control = m ? m.control : [0, -1];
    w.skaters.forEach((s, i) => {
      if (s.mad > 0 && active(s) && w.phase === 'play' && o.screen === 'play') {
        // Somebody has a score to settle, and you may want to keep an eye on them.
        const [x, y] = this.onScreen(spots[i]!.x, spots[i]!.y, 46 * BODY * bulk);
        const jump = this.calm.matches ? 0 : Math.floor(this.clock * 6) % 2 * 2;
        const [left, top] = [Math.round(x) - 6, Math.round(y) - 24 - jump];
        for (const [color, d] of [[C.ink, 2], [C.red, 0]] as const) {
          this.g.fillStyle = color;
          this.g.fillRect(left - d, top - d, 13 + d * 2, 18 + d * 2);
          // A tail, pointing at whose it is.
          this.g.fillRect(left + 4 - d, top + 18, 5 + d * 2, 2 + d);
        }
        drawText(this.g, '!', left + 2, top + 2, C.white, { size: 2 });
      }
      const lining = !m?.duel && m?.people[s.side] && (w.phase === 'lineup' || w.phase === 'drop');
      const mine = control[s.side] === i && active(s);
      if ((!mine && !lining) || o.screen === 'title') return;
      const at = spots[i]!;
      const [x, foot] = this.onScreen(at.x, at.y, 0);
      const y = foot + (13 * bulk * this.dot) / this.layout.scale;
      drawLabel(this.g, shirtOf(this.kits[s.side], i) + positionOf(s.side, i), x, y, s.side ? C.two : C.one, this.layout.upright ? 1 : 1.5);
      if (!mine) return;
      this.pointer(at, s.side, m);
      if (s.charge > SHOT.tapTime) this.power(x, y + 19, s.charge / SHOT.chargeTime);
      const tip = o.hints[s.side];
      if (tip && o.screen === 'play' && w.phase === 'play') this.hint(x, y + 20, tip);
    });
  }

  private shadow(x: number, y: number, rx: number, ry: number): void {
    const { g } = this;
    g.fillStyle = C.shadow;
    g.beginPath();
    g.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, 7);
    g.fill();
  }

  /** Arrow over a person's player, or at the edge if they're out of view. */
  private pointer(at: Spot, side: Side, m: Match | null): void {
    const { g, view } = this;
    const [hx, hy] = this.onScreen(at.x, at.y, 54 * bulk);
    const [, foot] = this.onScreen(at.x, at.y, 0);
    const x = Math.round(clamp(hx, view.x + 10, view.x + view.w - 10));
    let y = Math.round(hy) - 9;
    let dir = 1;
    if (foot < view.y + 6) {
      y = view.y + 12;
      dir = -1;
    } else if (hy > view.y + view.h - 10) y = view.y + view.h - 14;
    else if (y < view.y + 4 || !(m?.people[0] && m.people[1])) return;
    g.fillStyle = C.ink;
    for (let i = 0; i < 7; i++) g.fillRect(x - 7 + i, y + i * dir, 15 - i * 2, 1);
    g.fillStyle = side ? C.two : C.one;
    for (let i = 0; i < 5; i++) g.fillRect(x - 5 + i, y + (1 + i) * dir, 11 - i * 2, 1);
    if (m?.people[0] && m.people[1]) {
      drawText(g, `P${side + 1}`, x, y - (dir > 0 ? 9 : -8), C.white, { align: 0.5, shadow: C.ink });
    }
  }

  private power(cx: number, cy: number, amount: number): void {
    const { g } = this;
    const x = Math.round(cx) - 16;
    const y = Math.round(cy);
    g.fillStyle = C.ink;
    g.fillRect(x - 1, y - 1, 34, 6);
    g.fillStyle = amount >= 1 ? C.red : C.gold;
    g.fillRect(x, y, Math.round(32 * Math.min(1, amount)), 4);
  }

  private hint(cx: number, cy: number, text: string): void {
    const { g, view } = this;
    const w = textWidth(text) + 10;
    const x = clamp(Math.round(cx - w / 2), view.x + 4, view.x + view.w - w - 4);
    const y = Math.min(Math.round(cy), view.y + view.h - 16);
    this.plaque({ x, y, w, h: 13 }, C.dark);
    drawText(g, text, x + 5, y + 3, C.white);
  }

  /** A raised silver frame around a box. */
  private bevel(r: Rect): void {
    const { g } = this;
    const [x, y, w, h] = [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)];
    const line = (color: string, d: number, lit: boolean) => {
      g.fillStyle = color;
      if (lit) {
        g.fillRect(x - d, y - d, w + d * 2, 1);
        g.fillRect(x - d, y - d, 1, h + d * 2);
      } else {
        g.fillRect(x - d, y + h + d - 1, w + d * 2, 1);
        g.fillRect(x + w + d - 1, y - d, 1, h + d * 2);
      }
    };
    for (const d of [3, 2]) {
      line(C.shine, d, true);
      line(C.dark, d, false);
    }
    line(C.edge, 1, true);
    line(C.edge, 1, false);
  }

  /** A solid grey box, light along the top and left. */
  private plaque(r: Rect, color: string = C.grey): void {
    const { g } = this;
    const [x, y, w, h] = [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)];
    const box = (color: string, a: number, b: number, c: number, d: number) => {
      g.fillStyle = color;
      g.fillRect(a, b, c, d);
    };
    box(C.ink, x, y, w + 4, h + 4);
    box(C.white, x - 2, y - 2, w + 4, h + 4);
    box('#484848', x, y, w + 2, h + 2);
    box(color, x, y, w, h);
  }

  private panel(r: Rect): void {
    this.g.fillStyle = C.panel;
    this.g.fillRect(r.x, r.y, r.w, r.h);
    this.bevel(r);
  }

  /** `short` fits any key into a square, for the four that skate. */
  private keycap(code: string, x: number, y: number, on: boolean, short = false): void {
    const { g } = this;
    const text = label(code, short);
    const w = short ? 15 : capWidth(code);
    g.fillStyle = on ? C.keyDark : C.net;
    g.fillRect(x, y + 2, w, 15);
    g.fillStyle = on ? C.key : C.white;
    g.fillRect(x, y + (on ? 2 : 0), w, 14);
    drawText(g, text, x + Math.floor((w - textWidth(text)) / 2), y + (on ? 5 : 3), on ? C.white : C.ink);
  }

  // ------------------------------------------------------------------ interface

  private drawInterface(w: World, m: Match | null, o: Overlay): void {
    const { g, layout } = this;
    if (o.screen === 'play' || o.screen === 'paused' || o.screen === 'over') {
      // The end screen has its own table of numbers.
      if (o.screen === 'paused') this.dim(0.62);
      if (!m) this.practiceBoard(w);
      else if (o.screen !== 'over') this.scoreboard(m);
    }
    if (m && this.film) this.goalBar(m, this.film, o);
    else if (o.screen === 'play') {
      if (m) this.announce(m, o);
      else if (w.phase === 'goal') this.banner(w.puck.y < CENTER_Y ? 'GOAL!' : 'WRONG NET!', C.red, w.puck.y < CENTER_Y ? 7 : 4);
      if (!m) this.controls(o);
    }
    if (o.screen === 'loading' && m) this.drawLoading(m, o);
    if (o.scene) this.drawScene(o.scene, o);
    if (o.screen === 'title') this.drawTitle(o);
    if (o.screen === 'places') this.drawPlaces(o);
    if (o.screen === 'teams') this.drawTeams(o);
    if (o.screen === 'jerseys') this.drawJerseys(o);
    if (o.screen === 'paused') this.drawPaused(o);
    if (o.screen === 'over' && m) this.drawFinal(m, o);
    if (o.screen === 'keys') this.drawKeys(o);
    if (o.quiet && o.screen !== 'play' && o.screen !== 'scene') {
      const text = 'FOR SOUND, CLICK OR PRESS ANY KEY ONCE';
      const wide = textWidth(text) + 16;
      this.plaque({ x: Math.round((layout.width - wide) / 2), y: layout.height - 24, w: wide, h: 17 }, C.dark);
      drawText(g, text, Math.round(layout.width / 2), layout.height - 19, C.gold, { align: 0.5 });
    }
    if (o.stats) {
      const text = `${o.stats.fps} FPS  ${o.stats.ms.toFixed(1)} MS`;
      g.fillStyle = C.panel;
      g.fillRect(0, layout.height - 11, textWidth(text) + 6, 11);
      drawText(g, text, 3, layout.height - 9, C.gold);
    }
  }

  /** Whose goal the replay is showing. */
  private goalBar(m: Match, film: Replay, o: Overlay): void {
    const { inset, view, pads } = this.layout;
    const kit = this.kits[film.side];
    // Clear of rounded corners, unless the thumb controls are underneath.
    const low = view.y + view.h < this.layout.height ? 0 : inset.bottom;
    const r = { x: view.x + inset.left, y: view.y + view.h - 28 - low, w: view.w - inset.left - inset.right, h: 28 };
    const [one, two] = [label(PLAYER_KEYS[0].b1), label(PLAYER_KEYS[1].b1)];
    const keys = o.pad ? PADS[o.pad].b1 : m.people[1] ? `${one} OR ${two}` : [one, two][o.soloSet]!;
    const known = film.scorer >= 0;
    const helpers = m.world.goal.assists.map((i) => nameOf(kit, i));
    goalBar(this.g, r, kit, known ? `GOAL  ${shirtOf(kit, film.scorer)} ${nameOf(kit, film.scorer)}` : `${kit.name} GOAL`,
      this.solo ? 'THE WINNER' : helpers.length ? `ASSISTS: ${helpers.join(', ')}` : known ? 'UNASSISTED' : '',
      pads ? 'TAP TO SKIP' : `${keys} SKIPS`, this.calm.matches || Math.floor(this.menuClock * 2) % 2 === 0);
  }

  private scoreboard(m: Match): void {
    const { g, layout } = this;
    const { score } = m.world;
    const time = clockText(m.clock);
    const hot = !isOvertime(m) && m.clock <= (m.duel ? 3 : 10) && m.world.phase === 'play' && Math.floor(this.clock * 4) % 2 === 0;
    const period = m.duel ? 'SHOTS' : periodName(m.period);
    if (this.board !== CLASSIC) {
      const style = BOARDS[this.board]!;
      const out = boxed(m.world);
      const owner = m.world.skaters[m.world.puck.owner];
      const scores = {
        kits: this.kits, score, shots: m.world.shots, period: m.duel ? 4 : m.period, periodName: m.duel ? 'S/O' : periodName(m.period), time, hot,
        extra: out ? { side: out.side === 0 ? 1 as const : 0 as const, time: clockText(out.out) } : null,
        note: this.note(m), puck: owner ? owner.side : -1,
        goal: m.world.phase === 'goal' && Math.floor(this.menuClock * 3) % 2 === 0 ? this.scored : -1,
        replay: this.film !== null,
      };
      const r = this.boardAt;
      g.globalAlpha = this.boardFade;
      g.fillStyle = 'rgba(8, 8, 12, 0.55)';
      g.fillRect(r.x + 3, r.y + 3, r.w, r.h);
      style.draw(g, r, scores);
      if (m.duel) this.dots(m.duel, r.x, r.y + r.h + 6, r.w);
      g.globalAlpha = 1;
      return;
    }
    if (layout.upright) {
      const top = layout.inset.top;
      // Leave room for the pause button.
      const wide = layout.width - (layout.pads ? 30 : 0);
      const mid = Math.round(wide / 2);
      this.plaque({ x: 2, y: 2, w: layout.width - 4, h: layout.bar - 4 });
      for (const side of [0, 1] as const) {
        const dir = side === 0 ? -1 : 1;
        const kit = this.kits[side];
        const name = textWidth(kit.short) + 14;
        const x = side === 0 ? 6 : wide - 6 - name;
        g.fillStyle = plate(kit);
        g.fillRect(x, top + 7, name, 16);
        g.fillStyle = kit.trim;
        g.fillRect(x, top + 21, name, 2);
        drawText(g, kit.short, x + 7, top + 11, C.white, { shadow: C.ink });
        drawText(g, String(score[side]), mid + dir * 62, top + 8, C.white, { size: 2, align: 0.5, shadow: C.ink });
      }
      const short = boxed(m.world);
      drawText(g, time, mid, top + 5, hot ? '#ffd020' : C.white, { size: 2, align: 0.5, shadow: C.ink });
      drawText(g, short ? `3 ON 2  ${clockText(short.out)}` : period, mid, top + 21, C.white, { align: 0.5, shadow: C.ink });
      if (m.duel) this.dots(m.duel, 8, layout.bar + 6, 150);
      return;
    }
    // Clock on the left and score on the right, along the bottom. Thumbs need
    // that space on phones, so there they sit together at the top.
    const short = boxed(m.world);
    if (m.duel) this.dots(m.duel, 14 + layout.inset.left, 14 + layout.inset.top, 150);
    const clock = `${isOvertime(m) ? 'OT' : m.duel ? 'S/O' : period} ${time}`;
    const style = { size: 2, wide: 1.5, shadow: C.ink };
    const [cw, sw, h] = [Math.max(154, textWidth(clock, 3) + 14), 154, 44];
    const top = layout.pads ? 10 + layout.inset.top : layout.height - h - 14 - (this.film ? 30 : 0);
    const left = layout.pads ? Math.round((layout.width - cw - sw - 10) / 2) : 14 + layout.inset.left;
    const right = layout.pads ? left + cw + 10 : layout.width - sw - 16 - layout.inset.right;
    const base = layout.pads ? top : top + h - 24;
    this.plaque({ x: left, y: base, w: cw, h: 24 });
    drawText(g, clock, left + 7, base + 5, hot ? '#ffd020' : C.white, style);
    if (short) {
      const text = `3 ON 2  ${clockText(short.out)}`;
      this.plaque({ x: left, y: layout.pads ? base + 32 : base - 22, w: textWidth(text) + 14, h: 13 });
      drawText(g, text, left + 7, (layout.pads ? base + 32 : base - 22) + 3, C.white, { shadow: C.ink });
    }
    this.plaque({ x: right, y: top, w: sw, h });
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const x = right + 8 + side * 84;
      drawText(g, kit.short, x, top + 4, C.white, style);
      // A stripe of team colour says whose score it is.
      g.fillStyle = C.ink;
      g.fillRect(x, top + 20, 54, 4);
      g.fillStyle = plate(kit);
      g.fillRect(x, top + 20, 52, 3);
      drawText(g, String(score[side]), x, top + 27, C.white, style);
    }
  }

  /** One line about how the game is going. */
  private note(m: Match): string {
    const [a, b] = m.world.score;
    const [home, away] = this.kits;
    if (isOvertime(m)) return 'OVERTIME - NEXT GOAL WINS';
    if (m.duel && isSudden(m.duel)) return 'SUDDEN DEATH';
    if (m.duel) return `SHOOTOUT AT ${this.rinkName}`;
    if (a === 0 && b === 0) return m.period > 1 ? 'STILL NO GOALS' : this.place === 'arena' ? `${home.rink}, ${home.city}` : this.rinkName;
    if (a === b) return `TIED ${a}-${b}`;
    return a > b ? `${home.name} LEAD ${a}-${b}` : `${away.name} LEAD ${b}-${a}`;
  }

  /** How everyone's shots have gone: a lit dot for a goal, a dark one for a miss, and a ring for whoever is up. */
  private dots(d: Duel, x: number, y: number, w: number): void {
    const { g } = this;
    const each = Math.floor((w - 2) / 2);
    const from = Math.max(0, Math.max(d.shots[0].length, d.shots[1].length) - (d.shots[d.side].length < d.shots[d.side === 0 ? 1 : 0].length || isSudden(d) ? 4 : 5));
    for (const side of [0, 1] as const) {
      const left = x + side * (each + 2);
      g.fillStyle = C.ink;
      g.fillRect(left, y, each, 17);
      g.fillStyle = plate(this.kits[side]);
      g.fillRect(left, y, 5, 17);
      drawText(g, this.kits[side].short, left + 10, y + 5, C.white);
      const list = d.shots[side];
      const count = Math.max(DUEL.shots, list.length + (d.side === side && !list[list.length] && isSudden(d) ? 1 : 0));
      for (let i = Math.max(from, count - 5); i < count; i++) {
        const cx = left + 40 + (i - Math.max(from, count - 5)) * 13;
        const next = i === list.length && d.side === side;
        const dot = (r: number, color: string) => {
          g.fillStyle = color;
          g.beginPath();
          g.arc(cx, y + 8.5, r, 0, 7);
          g.fill();
        };
        dot(5, next ? C.gold : list[i] === undefined ? '#50586c' : list[i] ? C.gold : '#a03038');
        if (list[i] === undefined) dot(next ? 3 : 4, C.ink);
        else if (!list[i]) for (const [dx, dy] of [[-2, -2], [-1, -1], [0, 0], [1, 1], [2, 2], [2, -2], [1, -1], [-1, 1], [-2, 2]] as const) {
          g.fillStyle = C.white;
          g.fillRect(Math.round(cx + dx), Math.round(y + 8 + dy), 1, 1);
        }
      }
    }
  }

  private practiceBoard(w: World): void {
    const { g, layout } = this;
    const goals = String(w.score[0]);
    const shots = String(w.shots[0]);
    if (layout.bar) {
      const y = layout.inset.top;
      const right = layout.width - (layout.pads ? 40 : 10);
      this.plaque({ x: 2, y: 2, w: layout.width - 4, h: layout.bar - 4 });
      drawText(g, 'GOALS', 10, y + 12, C.white, { shadow: C.ink });
      drawText(g, goals, 46, y + 8, C.white, { size: 2, shadow: C.ink });
      drawText(g, shots, right, y + 8, C.white, { size: 2, align: 1, shadow: C.ink });
      drawText(g, 'SHOTS', right - 4 - textWidth(shots, 2), y + 12, C.white, { align: 1, shadow: C.ink });
      return;
    }
    const r = { x: 14 + layout.inset.left, y: 14 + layout.inset.top, w: 154, h: 44 };
    this.plaque(r);
    [['GOALS', goals], ['SHOTS', shots]].forEach(([name, count], i) => {
      const x = r.x + 8 + i * 78;
      drawText(g, name!, x, r.y + 6, C.white, { shadow: C.ink });
      drawText(g, count!, x, r.y + 20, C.white, { size: 2, wide: 1.5, shadow: C.ink });
    });
  }

  /** Key guide: on the right, and on both sides for two players. */
  private controls(o: Overlay): void {
    const { layout } = this;
    if (layout.upright || o.touch) return;
    if (o.pad) return this.padPanel(o, o.pad);
    const k = PLAYER_KEYS[o.soloSet];
    const w = 91 + Math.max(capWidth(k.b1), capWidth(k.b2));
    this.keyPanel({ x: layout.width - 12 - w, y: 12, w, h: 178 }, o.soloSet, 'YOUR KEYS', this.kits[0], o.held);
  }

  /** The same guide for a controller. */
  private padPanel(o: Overlay, pad: Brand): void {
    const { g, layout } = this;
    const r = { x: layout.width - 12 - 118, y: 12, w: 118, h: 122 };
    this.plaque(r);
    g.fillStyle = plate(this.kits[0]);
    g.fillRect(r.x, r.y, r.w, 17);
    drawText(g, 'YOUR BUTTONS', r.x + r.w / 2, r.y + 5, C.white, { align: 0.5, shadow: C.ink });
    ([['b2', 'SHOOT', 'OR HIT'], ['b1', 'PASS', 'OR SWITCH']] as const).forEach(([which, first, second], i) => {
      const y = r.y + 28 + i * 28;
      this.padButton(pad, which, r.x + 19, y + 9, o.buttons[which]);
      drawText(g, first, r.x + 38, y, C.white, { shadow: C.ink });
      drawText(g, second, r.x + 38, y + 11, C.white, { shadow: C.ink });
    });
    drawText(g, 'STICK SKATES', r.x + r.w / 2, r.y + 86, C.white, { align: 0.5, shadow: C.ink });
    drawText(g, pad === 'xbox' ? 'MENU PAUSES' : pad === 'playstation' ? 'OPTIONS PAUSES' : 'PLUS PAUSES', r.x + r.w / 2, r.y + 101, C.white, { align: 0.5, shadow: C.ink });
  }

  /** A round button with its own letter or shape on it, pushed in while it is held. */
  private padButton(pad: Brand, which: 'b1' | 'b2', x: number, y: number, on: boolean): void {
    const { g } = this;
    const disc = (dy: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y + dy, r, 0, 7);
      g.fill();
    };
    const down = on ? 1 : 0;
    disc(1, 10, C.ink);
    disc(down, 9, PADS[pad].colors[which === 'b1' ? 0 : 1]);
    g.fillStyle = 'rgba(255, 255, 255, 0.25)';
    if (!on) g.fillRect(x - 4, y - 7, 8, 2);
    if (pad === 'playstation') {
      // Their shapes rather than letters.
      for (let i = -3; i <= 3; i++) {
        g.fillStyle = C.white;
        if (which === 'b1') for (const way of [1, -1]) g.fillRect(x + i - 0.5, y + i * way - 0.5 + down, 2, 1);
      }
      if (which === 'b2') {
        disc(down, 5, C.white);
        disc(down, 3.2, PADS[pad].colors[1]);
      }
      return;
    }
    drawText(g, PADS[pad][which], x + 0.5, y - 3 + down, C.white, { align: 0.5, shadow: C.ink });
  }

  private keyPanel(r: Rect, set: 0 | 1, title: string, kit: Kit, held: ReadonlySet<string>): void {
    const { g } = this;
    const k = PLAYER_KEYS[set];
    this.plaque(r);
    g.fillStyle = plate(kit);
    g.fillRect(r.x, r.y, r.w, 17);
    const cx = r.x + r.w / 2;
    drawText(g, title, cx, r.y + 5, C.white, { align: 0.5, shadow: C.ink });
    const x = cx - 25;
    const y = r.y + 26;
    this.keycap(k.up, x + 17, y, held.has(k.up), true);
    this.keycap(k.left, x, y + 18, held.has(k.left), true);
    this.keycap(k.down, x + 17, y + 18, held.has(k.down), true);
    this.keycap(k.right, x + 34, y + 18, held.has(k.right), true);
    const words = r.x + 18 + Math.max(capWidth(k.b1), capWidth(k.b2));
    const row = (dy: number, code: string, first: string, second: string) => {
      this.keycap(code, r.x + 10, r.y + dy, held.has(code));
      drawText(g, first, words, r.y + dy, C.white, { shadow: C.ink });
      drawText(g, second, words, r.y + dy + 11, C.white, { shadow: C.ink });
    };
    row(80, k.b2, 'SHOOT', 'OR HIT');
    row(108, k.b1, 'PASS', 'OR SWITCH');
    drawText(g, 'P  PAUSE', cx, r.y + r.h - 30, C.white, { align: 0.5, shadow: C.ink });
  }

  /** Big messages between plays. */
  private announce(m: Match, o: Overlay): void {
    const w = m.world;
    const { g, layout } = this;
    const mid = layout.width / 2;
    // Below the players lined up for a face-off, and the names of the two taking it.
    const y = layout.view.y + Math.round(layout.view.h * 0.76) + 14;
    if (w.phase === 'play' && !isOvertime(m) && m.clock <= (m.duel ? 3 : 5) && m.clock > 0) this.countdown(m.clock);
    if (m.empty >= 0 && this.pulledFor > 0 && w.phase === 'play') {
      const kit = this.kits[m.empty as Side];
      this.slip(`${kit.city} PULLS THE GOALIE`, mid, layout.view.y + (layout.upright ? 86 : 14), 0.5, kit, 2.6 - this.pulledFor);
    }
    if (m.duel && w.phase !== 'goal') return this.announceDuel(m, m.duel, o);
    if (w.phase === 'fight' && m.fight) this.drawFight(m, m.fight, o);
    else if (w.phase === 'goal') {
      const ours = m.people[0] === m.people[1] || m.people[this.scored];
      const color = plate(this.kits[this.scored]);
      if (ours) this.banner('GOAL!', color, 7, this.kits[this.scored]);
      else this.banner(`${this.kits[this.scored].name} SCORE`, color, 3, this.kits[this.scored]);
      this.credits(w, ours ? 7 : 3);
    } else if (w.phase === 'break') {
      const tied = m.period >= MATCH.periods;
      const top = layout.view.y + Math.round(layout.view.h * 0.3);
      const wide = this.boxScore(m, top + 40);
      this.plaque({ x: Math.round(mid - wide / 2), y: top, w: wide, h: 32 }, C.dark);
      drawText(g, tied ? 'TIED UP!' : `END OF ${periodName(m.period)}`, mid, top + 6, C.white, { size: 3, align: 0.5, shadow: C.ink });
      if (tied) {
        this.plaque({ x: Math.round(mid - wide / 2), y: top + 126, w: wide, h: 22 }, C.dark);
        drawText(g, 'NEXT GOAL WINS', mid, top + 130, C.gold, { size: 2, align: 0.5, shadow: C.ink });
      }
    } else if (w.phase === 'lineup' || w.phase === 'drop') {
      if (this.board !== CLASSIC && (layout.upright || !layout.pads)) {
        // Each team in turn.
        const side: Side = Math.floor(this.clock / 2) % 2 ? 1 : 0;
        const { view } = layout;
        const out = w.skaters.findIndex((s) => s.side === side && s.out > 0) % 3;
        const tall = view.w > 560 ? 34 : 24;
        lineup(g, { x: view.x, y: view.y + view.h - tall, w: view.w, h: tall }, this.kits[side], [0, 1, 2, 3].map((i) => numberOf(this.kits[side], i)), out);
      }
      const [one, two] = [label(PLAYER_KEYS[0].b1), label(PLAYER_KEYS[1].b1)];
      const keys = o.pad ? PADS[o.pad].b1 : m.people[1] && m.people[0] ? `${one} OR ${two}` : [one, two][m.people[0] ? o.soloSet : 1]!;
      const text = w.phase === 'drop' ? 'GO!'
        : o.touch ? 'TAP PASS WHEN THE PUCK DROPS' : `PRESS ${keys} WHEN THE PUCK DROPS`;
      this.versus(m, y - 40);
      const pop = this.calm.matches ? 0 : this.phaseAge;
      const size = w.phase === 'drop' ? (pop < 0.05 ? 3 : pop < 0.12 ? 7 : 5) : 1;
      const wide = textWidth(text, size) + 16;
      if (w.phase === 'drop') this.starburst(mid, y + size * 3.5, wide / 2 + 18, size * 3.5 + 18, C.red);
      else this.plaque({ x: Math.round(mid - wide / 2), y: y - 5, w: wide, h: size * 7 + 10 }, C.dark);
      drawText(g, text, mid, y, w.phase === 'drop' ? C.gold : C.white, { size, align: 0.5 });
    }
  }

  /** Whose turn it is, what to do about it, and how it went. */
  private announceDuel(m: Match, d: Duel, o: Overlay): void {
    const { g, layout, view } = this;
    const mid = Math.round(layout.width / 2);
    const mine = m.people[d.side];
    const phase = m.world.phase;
    if (phase === 'lineup') {
      const kit = this.kits[d.side];
      const slot = d.shooter % 3;
      const y = view.y + Math.round(view.h * 0.3);
      const text = mine ? 'YOUR SHOT' : 'STOP THEM!';
      const size = clamp(Math.floor((layout.width - 40) / (text.length * 6)), 3, 6);
      this.slammed(text, mid, y, mine ? C.gold : C.white, size, 0.5, this.phaseAge - 0.05);
      this.slip(`${numberOf(kit, slot)} ${kit.players[slot]}  ${kit.name}`, mid, y + size * 7 + 16, 0.5, kit, this.phaseAge - 0.15);
      const k = PLAYER_KEYS[o.soloSet];
      const sideways = o.pad ? 'STICK' : `${label(k.left, true)} ${label(k.right, true)}`;
      const shoot = o.pad ? PADS[o.pad].b2 : label(k.b2);
      const how = mine ? (o.touch ? 'SKATE IN, THEN TAP SHOOT' : `SKATE IN, THEN ${shoot} SHOOTS`)
        : o.touch ? 'SLIDE TO MOVE YOUR GOALIE, TAP TO DIVE' : `${sideways} ${o.pad ? 'MOVES' : 'MOVE'} YOUR GOALIE   ${shoot} DIVES`;
      // Only until everyone has had a turn or two.
      if (d.shots[d.side].length < 2) {
        const wide = textWidth(how) + 16;
        const at = view.y + Math.round(view.h * 0.76);
        this.plaque({ x: Math.round(mid - wide / 2), y: at, w: wide, h: 17 }, C.dark);
        drawText(g, how, mid, at + 5, C.white, { align: 0.5 });
      }
    } else if (phase === 'dead') {
      const text = d.how === 'save' ? 'SAVED!' : d.how === 'late' ? 'OUT OF TIME!' : 'NO GOAL!';
      // On whichever side of the net is empty.
      const size = clamp(Math.floor((layout.width - 40) / (text.length * 6)), 3, 7);
      const y = view.y + Math.round(view.h * (d.side === 0 ? 0.68 : 0.24));
      this.slammed(text, mid, y, mine ? C.white : C.gold, size, 0.5, this.phaseAge - 0.05);
    }
  }

  /** Both teams' numbers in a grey table. Returns how wide it is. */
  /** The last five seconds, faint enough to play through. */
  private countdown(clock: number): void {
    const { g } = this;
    const { view } = this.layout;
    const left = Math.ceil(clock);
    const t = left - clock;
    g.globalAlpha = this.calm.matches ? 0.5 : 0.75 * (1 - t * 0.75);
    drawText(g, String(left), view.x + view.w / 2, view.y + view.h * 0.12, C.gold, { size: this.calm.matches || t > 0.12 ? 9 : 12, align: 0.5, shadow: C.ink });
    g.globalAlpha = 1;
  }

  /** The two centres' names, charging in from either side to meet in the middle. */
  private versus(m: Match, y: number): void {
    const { g, layout } = this;
    const mid = Math.round(layout.width / 2);
    const still = this.calm.matches;
    const age = this.phaseAge;
    const drop = m.world.phase === 'drop';
    if (drop && (still || age > 0.2)) return;
    // Speeding up all the way in, a knock back, and then flung apart by the drop.
    const away = still ? 0 : drop ? age / 0.2 : age < 0.24 ? 1 - (age / 0.24) ** 2 : age < 0.36 ? 0.035 * Math.sin(((age - 0.24) / 0.12) * Math.PI) : 0;
    const half = Math.min(168, this.clearOf(mid) - 8);
    const names = this.kits.map((kit, side) => kit.players[m.centre[side]! % 3]!);
    const h = 26;
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const dir = side ? 1 : -1;
      const x = Math.round(side ? mid + away * mid : mid - half - away * mid);
      g.fillStyle = C.ink;
      g.fillRect(x - 2, y - 2, half + 4, h + 4);
      g.fillStyle = plate(kit);
      g.fillRect(x, y, half, h);
      g.fillStyle = 'rgba(255, 255, 255, 0.14)';
      g.fillRect(x, y, half, 10);
      g.fillStyle = kit.trim;
      g.fillRect(x, y + h - 3, half, 3);
      const mark = logo(kit, 22, C.white);
      const out = side ? x + half - mark.width - 5 : x + 5;
      g.drawImage(mark, out, y + 1);
      const at = side ? out - 7 : out + mark.width + 7;
      const name = names[side]!;
      const size = names.every((n) => textWidth(n, 2) < half - mark.width - 40) ? 2 : 1;
      drawText(g, name, at, y + (size > 1 ? 5 : 9), C.white, { size, align: side, shadow: C.ink });
      // Streaks behind them on the way in.
      if (away > 0.05) {
        g.fillStyle = kit.trim;
        for (let i = 0; i < 4; i++) g.fillRect(Math.round(side ? x + half + 6 + i * 5 : x - 46 - i * 5), y + 3 + i * 6, 40, 2);
      }
      if (side && away < 0.05) {
        const hit = still ? 1 : age - 0.24;
        const big = hit < 0.07 ? 30 : 20;
        this.starburst(mid, y + h / 2, big, big * 0.85, C.gold);
        drawText(g, 'VS', mid + (hit < 0.12 ? dir : 0), y + h / 2 - 7, C.white, { size: 2, align: 0.5, shadow: C.red });
      }
    }
  }

  private boxScore(m: Match, y: number, mid = this.layout.width / 2): number {
    const { g, layout } = this;
    const { score, shots } = m.world;
    const wide = Math.min(layout.width - 24, 300);
    const x = Math.round(mid - wide / 2);
    const name = 86;
    this.plaque({ x, y, w: wide, h: 78 });
    const all: (readonly [string, readonly [number, number]])[] = [['GOALS', score], ['SHOTS', shots], ['SAVES', [shots[1] - score[1], shots[0] - score[0]]], ['HITS', m.hits]];
    // Narrow phones only have room for three, and nobody hits anybody in a shootout.
    const columns = m.duel || wide < name + 4 * 50 ? all.slice(0, 3) : all;
    const each = (wide - name - 6) / columns.length;
    columns.forEach(([title, counts], i) => {
      const at = x + name + 6 + each * (i + 0.5);
      drawText(g, title, at, y + 5, C.white, { align: 0.5, shadow: C.ink });
      for (const side of [0, 1] as const) {
        drawText(g, String(counts[side]), at, y + 23 + side * 28, C.white, { size: 2, wide: 1.5, align: 0.5, shadow: C.ink });
      }
    });
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const top = y + 19 + side * 28;
      g.fillStyle = plate(kit);
      g.fillRect(x + 6, top, name - 6, 22);
      g.fillStyle = kit.trim;
      g.fillRect(x + 6, top + 20, name - 6, 2);
      g.drawImage(logo(kit, 18), x + 8, top);
      drawText(g, kit.name, x + 14 + name / 2, top + 6, C.white, { align: 0.5, shadow: C.ink });
    }
    return wide;
  }

  /** A comic-book star where a punch lands. */
  private punchFlash(f: Fight): void {
    if (f.stage !== 'go' || (f.punch[0] <= 0.08 && f.punch[1] <= 0.08)) return;
    const { g } = this;
    // The camera is centred on the fight, so the star goes by the losing chin.
    const [x, y] = [this.view.x + this.view.w / 2 + (f.punch[0] > f.punch[1] ? 1 : -1) * this.view.h * 0.07, this.view.y + this.view.h * 0.36];
    const big = this.view.h * 0.05;
    for (const [r, color] of [[big, C.gold], [big * 0.6, C.white]] as const) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + this.clock * 3;
        g.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.5 : 1), y + Math.sin(a) * r * (i % 2 ? 0.5 : 1));
      }
      g.fill();
    }
  }

  /** Tug-of-war bar and instructions over a fight. */
  private drawFight(m: Match, f: Fight, o: Overlay): void {
    const { g, layout, view } = this;
    const mid = Math.round(layout.width / 2);
    // Beside the score box if there's room, or under it.
    const under = this.board !== CLASSIC && layout.width < 840;
    const top = under ? this.boardAt.y + this.boardAt.h : view.y + 8 + (layout.upright ? 0 : layout.inset.top);
    // Who's winning.
    const wide = Math.min(layout.width - 40, 260);
    const x = mid - wide / 2;
    const y = top + 10;
    g.fillStyle = C.ink;
    g.fillRect(x - 3, y - 3, wide + 6, 18);
    g.fillStyle = plate(this.kits[1]);
    g.fillRect(x, y, wide, 12);
    g.fillStyle = plate(this.kits[0]);
    g.fillRect(x, y, Math.round((wide * (1 - f.bar)) / 2), 12);
    g.fillStyle = C.white;
    g.fillRect(mid - 1, y - 3, 2, 18);

    const say = (text: string, size: number, color: string, at: number) => {
      const w = textWidth(text, size) + 16;
      this.plaque({ x: Math.round(mid - w / 2), y: at - 5, w, h: size * 7 + 10 }, C.dark);
      drawText(g, text, mid, at, color, { size, align: 0.5 });
    };
    if (f.stage === 'intro') say('DROP THE GLOVES!', 3, C.gold, top + 38);
    else if (f.stage === 'go') {
      const two = m.people[0] && m.people[1];
      const keys = PLAYER_KEYS[m.people[0] ? o.soloSet : 1];
      const text = o.touch ? 'TAP FAST!' : two ? `MASH ${label(PLAYER_KEYS[0].b2)}  -  MASH ${label(PLAYER_KEYS[1].b2)}` : `MASH ${o.pad ? PADS[o.pad].b2 : label(keys.b2)}!`;
      say(text, 2, Math.floor(this.clock * 6) % 2 ? C.white : C.gold, top + 38);
    } else {
      say(`${this.kits[f.winner].name} WIN IT!`, 2, C.gold, top + 34);
      say('LOSER SITS OUT 10 SECONDS', 1, C.white, top + 62);
    }
  }

  /** Whether this is a shootout, where nobody has help. */
  private solo = false;

  /** Under the big banner: who scored, how many that makes, and who set it up. */
  private credits(w: World, size: number): void {
    const { by, assists } = w.goal;
    if (by < 0) return;
    const { g, layout } = this;
    const { view } = layout;
    const kit = this.kits[this.scored];
    const name = (i: number) => `${shirtOf(kit, i)} ${nameOf(kit, i)}`;
    const goals = w.tally[by]!;
    const nth = `${goals}${goals === 2 ? 'ND' : 'TH'}`;
    const lines = [goals === 3 ? `${name(by)} - HAT TRICK!` : goals > 1 ? `${name(by)} - ${nth} GOAL` : name(by), this.solo ? kit.name : assists.length ? `ASSISTS: ${assists.map(name).join(', ')}` : 'UNASSISTED'];
    const big = Math.min(2, Math.max(1, Math.floor((layout.width - 24) / textWidth(lines[0]!))));
    const line = w.goal.empty ? EMPTY : w.goal.soft ? SOFT : this.solo ? '' : pick(GOALS[this.teams[this.scored]], w.score[0] + w.score[1] + w.shots[0] + w.shots[1]);
    const wide = Math.max(textWidth(lines[0]!, big), textWidth(lines[1]!), textWidth(line)) + 20;
    // Slides in once the letters have landed.
    const late = this.calm.matches ? 0 : clamp((0.75 - this.phaseAge) / 0.2, 0, 1) ** 2;
    if (late === 1) return;
    const mid = Math.round(layout.width / 2 - late * layout.width);
    const [x, y] = [Math.round(mid - wide / 2), view.y + Math.round(view.h * 0.36) + size * 7 + 16];
    this.plaque({ x, y, w: wide, h: big * 7 + (line ? 37 : 24) }, C.dark);
    drawText(g, lines[0]!, mid, y + 5, C.gold, { size: big, align: 0.5, shadow: C.ink });
    drawText(g, lines[1]!, mid, y + big * 7 + 12, C.white, { align: 0.5, shadow: C.ink });
    if (line) drawText(g, line, mid, y + big * 7 + 25, C.muted, { align: 0.5, shadow: C.ink });
  }

  private banner(text: string, color: string, size: number, kit?: Kit): void {
    const { g, layout } = this;
    const { view } = layout;
    const mid = layout.width / 2;
    while (size > 2 && textWidth(text, size) > layout.width - 16) size--;
    const age = this.calm.matches ? 9 : this.phaseAge;
    const y = view.y + Math.round(view.h * 0.36);
    const tall = Math.round((size * 7 + 24) * (1 - (1 - clamp(age / 0.16, 0, 1)) ** 3));
    const top = y - 12 + Math.round((size * 7 + 24 - tall) / 2);
    g.save();
    g.beginPath();
    g.rect(0, top, layout.width, tall);
    g.clip();
    g.fillStyle = color;
    g.fillRect(0, top, layout.width, tall);
    // Slanted stripes running through the band.
    g.fillStyle = 'rgba(255, 255, 255, 0.12)';
    const slide = this.calm.matches ? 0 : (this.phaseAge * 90) % 48;
    for (let x = -96 + slide; x < layout.width; x += 48) {
      g.beginPath();
      g.moveTo(x, top + tall);
      g.lineTo(x + 40, top);
      g.lineTo(x + 60, top);
      g.lineTo(x + 20, top + tall);
      g.fill();
    }
    g.restore();
    g.fillStyle = kit?.trim ?? C.white;
    g.fillRect(0, top + 2, layout.width, 2);
    g.fillRect(0, top + tall - 4, layout.width, 2);
    // Letters slam down one after another, then ripple.
    const left = mid - textWidth(text, size) / 2;
    for (let i = 0; i < text.length; i++) {
      const t = age - 0.08 - i * (size > 4 ? 0.07 : 0.025);
      if (t < 0) continue;
      const fall = t < 0.12 ? -(1 - (t / 0.12) ** 2) * (y - view.y + 40) : t < 0.22 ? -Math.sin(((t - 0.12) / 0.1) * Math.PI) * size * 1.4 : 0;
      const ripple = age < 9 && age > 0.75 ? Math.sin(age * 9 - i * 0.8) * size * 0.45 : 0;
      const shine = age < 9 && Math.floor(age * 7) % (text.length + 3) === i;
      drawText(g, text[i]!, left + i * 6 * size, y + fall + ripple, shine ? C.gold : C.white, { size, shadow: C.ink });
    }
    if (!kit || age < 0.3) return;
    const mark = logo(kit, size > 4 ? 52 : 32, C.white);
    const out = textWidth(text, size) / 2 + mark.width;
    if (out + mark.width / 2 > mid) return;
    const come = age < 0.5 ? ((0.5 - age) / 0.2) ** 2 * mid : 0;
    for (const dir of [-1, 1]) g.drawImage(mark, Math.round(mid + dir * (out + come) - mark.width / 2), Math.round(y + size * 3.5 - mark.height / 2));
  }

  private dim(amount: number): void {
    this.g.fillStyle = `rgba(8, 8, 12, ${amount})`;
    this.g.fillRect(0, 0, this.layout.width, this.layout.height);
  }

  /** Height of one menu line: at least a fingertip on touch screens. */
  private get row(): number {
    const text = (this.layout.width > 330 ? 2 : 1) * 7 + 12;
    return this.touch ? Math.max(text, Math.ceil(44 * this.layout.unit)) : text;
  }

  /** Draws the lines from `first` on, and returns where the next thing can go. */
  private drawMenu(menu: Menu, top: number, first = 0, mid = Math.round(this.layout.width / 2), plays = false): number {
    const { g, layout, row } = this;
    const wide = Math.min(layout.width - 28, 268);
    const count = menu.items.length - first;
    const tall = count * (row + 3) - 3;
    this.coach({ x: mid - wide / 2, y: top - 4, w: wide, h: tall + 8 });
    if (plays) this.play(mid, top, wide, tall);
    // Tape, with room on the left for the puck.
    const h = Math.min(row - 1, 35);
    const long = wide - (plays ? 70 : 60);
    const letters = Math.min(17, Math.round(h * 0.55));
    if (this.puckRow.menu !== this.screen || first > menu.index) this.puckRow = { menu: this.screen, at: menu.index };
    const { puckRow } = this;
    puckRow.at += (menu.index - puckRow.at) * (this.calm.matches ? 1 : 1 - Math.exp(-this.frame * 26));
    for (let i = first; i < menu.items.length; i++) {
      const y = top + (i - first) * (row + 3);
      const text = menu.items[i]!;
      const on = i === menu.index;
      // One strip after another is slapped on.
      const late = this.calm.matches ? 0 : clamp(1 - (this.screenAge - (i - first) * 0.03) / 0.14, 0, 1) ** 3;
      const picture = strip(text, long, h, on ? 'black' : 'white', letters);
      const [w, k] = [picture.width, 1 + late * 0.25];
      g.save();
      g.globalAlpha = 1 - late;
      g.translate(mid + (on ? 3 : 0), y + row / 2);
      g.scale(k, k);
      g.drawImage(picture, Math.round(-w / 2 + 2), Math.round(-picture.height / 2));
      g.restore();
      this.tappable({ x: mid - wide / 2, y, w: wide, h: row }, i, text.includes('<'));
    }
    if (menu.index >= first) puckAt(g, mid - long / 2 - 13, top + (puckRow.at - first) * (row + 3) + row / 2);
    return top + count * (row + 3) + 5;
  }

  /** The coach's board, with `r` as the part that gets written on. */
  private coach(r: Rect): void {
    this.g.drawImage(whiteboard(r.w, r.h), Math.round(r.x) - 5, Math.round(r.y) - 5);
  }

  /** Something the coach drew up earlier, in the margins. */
  private play(mid: number, top: number, wide: number, tall: number): void {
    const { g } = this;
    const [right, foot] = [mid + wide / 2, top + tall];
    doodle(g, 'x', right - 14, top + tall * 0.2, 4);
    doodle(g, 'o', right - 12, top + tall * 0.62, 5);
    route(g, [right - 13, foot - tall * 0.27, right - 19, top + tall * 0.5, right - 14, top + tall * 0.32], MARKER.ink, true);
    doodle(g, 'x', right - 15, foot - 12, 4);
  }

  /** The heading of a screen, on a strip of its own. */
  private heading(text: string, mid: number, y: number, tall = 16): void {
    const picture = strip(text, handWidth(text, tall) + 34, tall + 10, 'white', tall);
    this.g.drawImage(picture, Math.round(mid - picture.width / 2 + 2), Math.round(y) - 2);
  }

  private tappable(r: Rect, item: number, arrows: boolean): void {
    if (!arrows) this.taps.push({ ...r, item, dir: 0 });
    else {
      this.taps.push({ ...r, w: r.w / 2, item, dir: -1 });
      this.taps.push({ ...r, x: r.x + r.w / 2, w: r.w / 2, item, dir: 1 });
    }
  }

  /** The name of the game, over a highlight and what it shows. */
  private drawStart(o: Overlay): void {
    const { g, layout } = this;
    const { width, height, inset } = layout;
    const mid = Math.round(width / 2);
    const { shot } = o;
    if (shot) this.drawAhead();
    if (shot?.kind === 'teams') this.teamParade(shot);
    if (shot?.kind === 'jerseys') this.jerseyParade(shot);
    const opening = !shot || shot.kind === 'open';
    // Night falls towards the top, in steps.
    const band = Math.ceil(height * (opening ? 0.075 : 0.022));
    for (let i = 0; i < (shot?.kind === 'teams' && layout.upright ? 0 : 8); i++) {
      g.fillStyle = `rgba(6, 8, 24, ${0.88 - i * 0.11})`;
      g.fillRect(0, i * band, width, band);
    }
    if (!opening) {
      // Out of the way at the top, on one line.
      const small = wordmark(clamp(Math.round(width / 40), 13, 24), true);
      g.drawImage(small, Math.round(mid - small.width / 2), inset.top + 6);
      this.caption(shot);
      return;
    }
    // Drops in from above, unless movement is unwelcome.
    const age = shot ? shot.age : this.menuClock;
    const fall = this.calm.matches ? 0 : Math.max(0, 1 - age * 2.8) ** 2;
    const big = height > width * 1.4;
    this.name(mid, inset.top + Math.round(height * (big ? 0.09 : 0.035) - fall * height * 0.6), Math.min(width * 0.9, height * (big ? 1 : 0.95)));
  }

  /** The name of the game, in dots twice the usual size, as near to `wide` as they go. Returns how tall it is. */
  private name(mid: number, y: number, wide: number, dot = 2): number {
    const mark = wordmark(this.nameFor(wide / dot));
    this.g.drawImage(mark, Math.round(mid - (mark.width * dot) / 2), Math.round(y), mark.width * dot, mark.height * dot);
    return mark.height * dot;
  }

  /** How tall the letters can be for the name to be no wider than this. */
  private nameFor(wide: number): number {
    return clamp(Math.floor(wide / 7.1), 10, 44);
  }

  /** What the highlight shows, slammed onto the corner of it. */
  private caption(shot: Shot): void {
    const text = CAPTIONS[shot.kind];
    const age = shot.age - 0.3;
    if (!text || age < 0) return;
    const { layout } = this;
    const { width } = layout;
    const flat = shot.by < 0;
    const wide = !layout.upright && !flat;
    const tall = clamp(Math.floor(((width - 80) * 30) / handWidth(text, 30)), 16, flat ? 26 : 34);
    const x = wide ? 26 + layout.inset.left : Math.round(width / 2);
    const align = wide ? 0 : 0.5;
    // A save belongs to the other side's goalie.
    const save = shot.kind === 'save';
    const kit = this.kits[save ? (shot.side ? 0 : 1) : shot.side];
    const foot = this.barTop - (wide ? 26 : flat ? 56 : 58);
    // Slapped on, a bit too big at first.
    const picture = strip(text, handWidth(text, tall) + 34, tall + 12, 'white', tall);
    const near = this.calm.matches ? 1 : 1 + Math.max(0, 1 - age / 0.13) * 0.9;
    const { g } = this;
    g.save();
    g.translate(Math.round(x + picture.width * (0.5 - align)), foot - (flat ? 0 : 12) - Math.round(picture.height / 2));
    g.scale(near, near);
    g.drawImage(picture, -Math.round(picture.width / 2), -Math.round(picture.height / 2));
    g.restore();
    if (flat || age < 0.16) return;
    // Who it was, on a slip in their colours.
    const slot = save ? 3 : shot.by % 3;
    const name = shot.kind === 'fight'
      ? `${kit.players[slot]} VS ${this.kits[1].players[shot.on % 3]}`
      : `${numberOf(kit, slot)} ${kit.players[slot]}  ${kit.name}`;
    this.slip(name, x, foot, align, kit, age - 0.16);
  }

  /** Big letters with an ink edge and a red shadow. */
  private edged(text: string, x: number, y: number, color: string, size: number, align: 0 | 0.5 | 1): void {
    const edge = Math.max(1, Math.round(size / 3));
    for (const [dx, dy] of [[-edge, 0], [edge, 0], [0, -edge], [0, edge], [edge, edge * 2]] as const) {
      drawText(this.g, text, x + dx, y + dy, dy > edge ? C.red : C.ink, { size, align });
    }
    drawText(this.g, text, x, y, color, { size, align });
  }

  /** The same, landing from close to the camera. */
  private slammed(text: string, x: number, y: number, color: string, size: number, align: 0 | 0.5 | 1, age: number): void {
    if (age < 0) return;
    const { g } = this;
    const near = this.calm.matches ? 1 : 1 + Math.max(0, 1 - age / 0.13) * 1.6;
    g.save();
    g.translate(x, y + size * 3.5);
    g.scale(near, near);
    this.edged(text, 0, -size * 3.5, color, size, align);
    g.restore();
  }

  /** A line of small print on a slip in a team's colours, which slides open. */
  private slip(text: string, x: number, y: number, align: 0 | 0.5 | 1, kit: Kit, age: number): void {
    if (age < 0) return;
    const { g } = this;
    const long = textWidth(text) + 20;
    const left = Math.round(x - long * align);
    const shown = this.calm.matches ? long : Math.round(long * Math.min(1, age / 0.12));
    g.fillStyle = C.ink;
    g.fillRect(left - 1, y - 3, shown + 2, 17);
    g.fillStyle = plate(kit);
    g.fillRect(left, y - 2, shown, 15);
    g.fillStyle = kit.trim;
    g.fillRect(left, y - 2, Math.min(shown, 5), 15);
    if (shown === long) drawText(g, text, left + 12, y + 2, C.white, { shadow: C.ink });
  }

  /** What is written over the scenes of a Cup Final. */
  private drawScene(scene: Scene, o: Overlay): void {
    const { g, layout } = this;
    const { width, height, inset } = layout;
    const { kind, age } = scene;
    const mid = Math.round(width / 2);
    const kit = this.kits[kind === 'home' ? 0 : kind === 'away' ? 1 : scene.winner];
    const foot = height - inset.bottom - 34;
    /** The biggest size that these words fit in. */
    const big = (text: string, most: number) => clamp(Math.floor((width - 36) / (text.length * 6)), 2, most);
    if (kind === 'cup') {
      const size = big('CUP FINAL', 9);
      const top = inset.top + Math.round(height * 0.07);
      this.slammed('CUP FINAL', mid, top, C.gold, size, 0.5, age - 0.35);
      if (age > 0.6) this.edged(`${o.cup} ${CUP}`, mid, top + size * 8 + 10, C.white, 2, 0.5);
    } else if (kind === 'home' || kind === 'away') {
      const size = big(kit.name, layout.upright ? 6 : 7);
      const y = foot - size * 7 - 20;
      const mark = logo(kit, 84, C.white);
      const come = this.calm.matches ? 0 : Math.round(clamp(1 - (age - 0.25) / 0.2, 0, 1) ** 2 * -width);
      if (layout.upright) g.drawImage(mark, mid - mark.width / 2 + come, y - mark.height - 10);
      else g.drawImage(mark, 24 + inset.left + come, foot + 12 - mark.height);
      const x = layout.upright ? mid : 122 + inset.left;
      const align = layout.upright ? 0.5 : 0;
      this.slammed(kit.name, x, y, C.white, size, align, age - 0.35);
      this.slip(`${kit.city}   ${[0, 1, 2, 3].map((i) => kit.players[i]).join('  ')}`, x, foot - 6, align, kit, age - 0.5);
    } else if (kind === 'mob') {
      const size = big('CHAMPIONS!', 9);
      this.slammed('CHAMPIONS!', mid, inset.top + Math.round(height * 0.08), C.gold, size, 0.5, age - 0.45);
    } else if (kind === 'lift') {
      const text = scene.mine ? '' : 'SO CLOSE!';
      if (text) this.slammed(text, mid, inset.top + Math.round(height * 0.03), C.white, big(text, 6), 0.5, age - LIFTED - 0.4);
      const [x, align] = layout.upright ? [mid, 0.5 as const] : [26 + inset.left, 0 as const];
      this.slip(`${numberOf(kit, 0)} ${kit.players[0]} LIFTS THE CUP FOR ${kit.city}`, x, foot - (layout.upright ? 20 : 0), align, kit, age - LIFTED - 0.3);
    } else if (kind === 'lap') {
      const [x, align] = layout.upright ? [mid, 0.5 as const] : [26 + inset.left, 0 as const];
      const size = big(kit.name, 6);
      this.slammed(kit.name, x, foot - size * 7 - (layout.upright ? 34 : 14), C.white, size, align, age - 0.4);
      this.slip(`${o.cup} CUP CHAMPIONS`, x, foot - (layout.upright ? 20 : 0), align, kit, age - 0.6);
    } else this.hang(kit, o.cup, age);
    if (this.menuClock % 1.4 < 1) drawText(g, o.touch ? 'TAP TO SKIP' : `${o.pad ? PADS[o.pad].pick : 'ENTER'} SKIPS`, width - 14 - inset.right, height - inset.bottom - 16, C.white, { align: 1, shadow: C.ink });
  }

  /** The banner, let down on two ropes and unrolled. */
  private hang(kit: Kit, season: string, age: number): void {
    const { g, layout } = this;
    const cloth = banner(kit, season);
    const calm = this.calm.matches;
    const scale = this.beside ? Math.min(2.4, (layout.height - 60) / cloth.height) : Math.min(2, (layout.height * 0.52) / cloth.height, (layout.width - 40) / cloth.width);
    const w = Math.round(cloth.width * scale);
    const x = Math.round(layout.width * (this.beside ? 0.24 : 0.5) - w / 2);
    const drop = calm ? 1 : 1 - (1 - clamp((age - 0.2) / 0.6, 0, 1)) ** 3;
    const top = Math.round(-20 + drop * (layout.inset.top + 44));
    const open = calm ? 1 : 1 - (1 - clamp((age - 0.75) / 0.9, 0, 1)) ** 2;
    const rows = Math.round(cloth.height * open);
    g.fillStyle = '#c8b890';
    for (const at of [0.1, 0.9]) g.fillRect(Math.round(x + w * at), 0, 2, top);
    // In strips, so that it sways like cloth.
    const strip = 6;
    if (rows > 0) for (let i = 0; i < cloth.width; i += strip) {
      const sway = calm ? 0 : Math.round(Math.sin(this.menuClock * 2.2 + i * 0.05) * 2.5);
      const wide = Math.min(strip, cloth.width - i);
      const [from, to] = [Math.round(x + i * scale), Math.round(x + (i + wide) * scale)];
      g.drawImage(cloth, i, 0, wide, rows, from, top, to - from, Math.round(rows * scale) + sway);
      g.fillStyle = `rgba(8, 8, 20, ${0.1 + 0.1 * Math.sin(i * 0.13 + (calm ? 0 : this.menuClock * 2.2))})`;
      // The point at the bottom has no cloth to shade.
      g.fillRect(from, top, to - from, Math.round(Math.min(rows, cloth.height - 27) * scale));
    }
    for (const [dy, color] of [[-5, C.ink], [-4, '#f8d878'], [-1, '#a87820']] as const) {
      g.fillStyle = color;
      g.fillRect(x - 8, top + dy, w + 16, dy === -5 ? 9 : 3);
    }
    if (open < 1 && open > 0) {
      // What is still rolled up.
      g.fillStyle = kit.trim;
      g.fillRect(x, top + Math.round(rows * scale), w, 8);
    }
  }

  /** Cuts to the next scene of a Cup Final. */
  sceneChange(scene: Scene): void {
    this.newShot();
    this.show.clear();
    if (scene.kind === 'mob' && scene.mine) this.ceremony.cheer(this.kits[scene.winner]);
  }

  /** The cup has gone up. */
  cupUp(scene: Scene): void {
    if (!scene.mine) return;
    this.ceremony.cheer(this.kits[scene.winner]);
    this.goalFlash = 1;
  }

  /** Where the strip along the bottom of the opening screen begins. */
  private get barTop(): number {
    return this.layout.height - this.layout.inset.bottom - 40;
  }

  /** All six teams along the bottom, and what to do next. */
  private drawStartBar(o: Overlay): void {
    const { g, layout } = this;
    const { width, height } = layout;
    const mid = Math.round(width / 2);
    const foot = this.barTop;
    g.fillStyle = 'rgba(8, 8, 12, 0.88)';
    g.fillRect(0, foot, width, height - foot);
    const each = Math.min(110, width / TEAM_IDS.length);
    TEAM_IDS.forEach((id, i) => {
      const kit = kitOf(id);
      const x = mid + (i - (TEAM_IDS.length - 1) / 2) * each;
      g.fillStyle = plate(kit);
      g.fillRect(Math.round(x - each / 2), foot, Math.ceil(each), 3);
      const badge = logo(kit, 30, C.white);
      g.drawImage(badge, Math.round(x - badge.width / 2), foot + 6);
    });
    if (this.calm.matches || this.menuClock % 1.1 < 0.75) {
      const text = o.touch ? 'TAP TO START' : o.pad ? 'PRESS ANY BUTTON' : 'PRESS ANY KEY';
      const picture = strip(text, handWidth(text, 14) + 34, 26, 'black');
      const wide = picture.width;
      // In the corner, clear of the highlights, where there is one to spare.
      const x = layout.upright || !o.shot || o.shot.kind === 'open' || o.shot.by < 0 ? mid - wide / 2 : width - wide - 26 - layout.inset.right;
      g.drawImage(picture, Math.round(x), foot - 44);
    }
  }

  /** How finely the players on parade are drawn, given how much room each one has. */
  private paradeFine(w: number, h: number): number {
    return clamp(Math.floor(Math.min(w / 36, h / 50)), 2, 4);
  }

  /** The room each team has in their parade: columns, or rows on upright screens. */
  private get teamRoom(): Rect {
    const { width, upright, inset } = this.layout;
    const h = this.barTop;
    const top = inset.top + 38;
    return upright ? { x: 0, y: top, w: width, h: (h - top - 116) / TEAM_IDS.length } : { x: 0, y: 0, w: width / TEAM_IDS.length, h };
  }

  /** Draws the players on parade ahead of time, one now and then, so that nothing stops when they come on. */
  private drawAhead(): void {
    if (!this.toDraw) {
      const room = this.teamRoom;
      const fine = this.layout.upright ? 3 : this.paradeFine(room.w, room.h - 150);
      const big = this.jerseyFine;
      this.toDraw = [
        ...TEAM_IDS.map((id): [Kit, number, number] => [kitOf(id), 0, fine]),
        ...WEARS.flatMap((wear) => TURNS.map((step): [Kit, number, number] => [dressed(this.home[0], wear), step, big])),
      ];
    }
    if (this.menuClock < this.nextDraw) return;
    this.nextDraw = this.menuClock + 0.12;
    const next = this.toDraw.shift();
    if (next) this.card(...next);
  }
  private nextDraw = 0.8;

  /** Six teams, slamming in one after another. */
  private teamParade(shot: Shot): void {
    const { g, layout } = this;
    const { upright, width } = layout;
    const foot = this.barTop;
    const room = this.teamRoom;
    const fine = upright ? 3 : this.paradeFine(room.w, room.h - 150);
    g.fillStyle = C.ink;
    g.fillRect(0, 0, width, foot);
    TEAM_IDS.forEach((id, i) => {
      const kit = kitOf(id);
      const age = shot.age - 0.3 - i * 0.13;
      if (age <= 0) return;
      const come = (1 - clamp(age / 0.16, 0, 1)) ** 2 * (i % 2 ? 1 : -1);
      const lean = upright ? 10 : 16;
      const [x, y, w, h] = upright ? [0, Math.round(room.y + i * room.h), width, Math.ceil(room.h)] : [Math.round(i * room.w), 0, Math.ceil(room.w), foot];
      g.save();
      g.translate(upright ? Math.round(come * width) : 0, upright ? 0 : Math.round(come * foot));
      // A slanted edge between each and the next.
      const slab = (a: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        if (upright) {
          g.moveTo(0, y + a + lean);
          g.lineTo(w, y + a - lean);
          g.lineTo(w, y + h + (i < TEAM_IDS.length - 1 ? lean : -lean));
          g.lineTo(0, y + h + lean);
        } else {
          g.moveTo(x + a + (i ? lean : -lean), 0);
          g.lineTo(x + a - (i ? lean : lean * 3), foot);
          g.lineTo(x + w + lean, foot);
          g.lineTo(x + w + lean, 0);
        }
        g.fill();
      };
      slab(0, C.ink);
      slab(3, kit.trim);
      slab(7, plate(kit));
      g.clip();
      const mark = logo(kit, upright ? 56 : clamp(Math.round(room.w * 0.62), 40, 96), C.white);
      if (upright) {
        g.drawImage(mark, 26, Math.round(y + h / 2 - mark.height / 2 + 4));
        const size = width > 340 ? 3 : 2;
        drawText(g, kit.city, 100, y + h / 2 - 14, C.white, { shadow: C.ink });
        drawText(g, kit.name, 100, y + h / 2 - 2, C.white, { size: textWidth(kit.name, size) > width - 200 ? 2 : size, shadow: C.ink });
        // Only as far down as the belt.
        this.figure(kit, width - 48, y + h + 22 * fine, 0, fine);
      } else {
        const cx = Math.round(x + w / 2);
        const low = foot - 118;
        const top = low - 52 * fine;
        g.drawImage(mark, cx - Math.round(mark.width / 2) + 4, Math.max(42, Math.round((top + 40) / 2 - mark.height / 2)));
        this.patch(cx - 4, low, fine);
        this.figure(kit, cx - 4, low, 0, fine);
      }
      if (age < 0.4) {
        g.fillStyle = `rgba(255, 255, 255, ${0.5 * (1 - age / 0.4)})`;
        g.fillRect(x - 40, y - 20, w + 80, h + 40);
      }
      g.restore();
    });
  }

  private get jerseyFine(): number {
    const { width, inset } = this.layout;
    return clamp(Math.floor(Math.min(width / 3 / 31, (this.barTop - inset.top - 200) / 50)), 2, 4);
  }

  /** One team's three jerseys, turning round to show their backs. */
  private jerseyParade(shot: Shot): void {
    const { g, layout } = this;
    const { width } = layout;
    const foot = this.barTop;
    const fine = this.jerseyFine;
    const top = layout.inset.top + 38;
    const low = Math.round((top + foot - 152 + 50 * fine) / 2);
    const base = kitOf(this.home[0]);
    g.fillStyle = '#4c5c80';
    g.fillRect(0, 0, width, foot);
    g.fillStyle = plate(base);
    g.fillRect(0, low - 6 * fine, width, foot);
    g.fillStyle = base.trim;
    g.fillRect(0, low - 6 * fine - 4, width, 4);
    g.fillStyle = C.dark;
    g.fillRect(0, low + 15, width, foot - low - 15);
    const each = Math.min(width / 3, 230);
    const names = WEARS.map((wear, i) => NAMES[dressed(this.home[0], wear).name]![i]!);
    const size = names.every((name) => textWidth(name, 2) < each - 8) ? 2 : 1;
    WEARS.forEach((wear, i) => {
      const kit = dressed(this.home[0], wear);
      const age = shot.age - 0.32 - i * 0.16;
      if (age <= 0) return;
      const x = Math.round(width / 2 + (i - 1) * each);
      const drop = Math.round((1 - clamp(age / 0.16, 0, 1)) ** 2 * -foot);
      this.patch(x, low, fine);
      // Round in a few quick steps, once they have been seen from the front.
      const step = TURNS[clamp(Math.floor((age - 1.15) * 9), 0, TURNS.length - 1)]!;
      this.figure(kit, x, low + drop, step, fine);
      if (drop) return;
      drawText(g, wear === 'alternate' ? 'ALTERNATE' : wear.toUpperCase(), x, low + 22, C.white, { align: 0.5, shadow: C.ink });
      drawText(g, names[i]!, x, low + 34, C.gold, { size, align: 0.5, shadow: C.ink });
    });
  }

  /** The two teams and everybody's controls, while the ice is made ready. */
  private drawLoading(m: Match, o: Overlay): void {
    const { g, layout } = this;
    const { width, height, inset } = layout;
    const two = m.people[0] && m.people[1];
    const beside = two && width > 700;
    const mid = Math.round(width / 2);
    const wide = Math.min(width - 16, beside ? 680 : 420);
    const left = Math.round(mid - wide / 2);
    const block = two ? 96 : 80;
    const panel = 34 + block * (two && !beside ? 2 : 1) + 56;
    // Three different ones each time.
    const from = Math.floor(m.world.seed % 97);
    const waiting = [0, 1, 2].map((i) => pick(WAITING[this.place], from + i));
    const scout = !two && !m.duel ? 12 : 0;
    const total = 48 + 18 + 8 + scout + panel + 14 + 38;
    this.dim(0.55);
    let y = Math.max(inset.top + 4, Math.round((height - total) / 2));

    // Who is playing, and where.
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const half = Math.round(wide / 2);
      const come = this.calm.matches ? 0 : clamp(1 - this.screenAge / 0.3, 0, 1) ** 2 * mid;
      const x = side ? mid : left;
      g.save();
      g.translate(Math.round((side ? 1 : -1) * come), 0);
      g.fillStyle = plate(kit);
      g.fillRect(x, y, half, 48);
      g.fillStyle = 'rgba(255, 255, 255, 0.13)';
      g.fillRect(x, y, half, 20);
      g.fillStyle = kit.trim;
      g.fillRect(x, y + 45, half, 3);
      const badge = logo(kit, 38, C.white);
      const gap = half < 200 ? 3 : 7;
      const out = side ? left + wide - gap - badge.width : left + gap;
      g.drawImage(badge, out, y + 3);
      const size = this.kits.every((k) => textWidth(k.name, 2) <= half - badge.width - 24) ? 2 : 1;
      const at = side ? out - gap : out + badge.width + gap;
      drawText(g, kit.city, at, y + 9, C.white, { align: side, shadow: C.ink });
      drawText(g, kit.name, at, y + (size > 1 ? 21 : 24), C.white, { size, align: side, shadow: C.ink });
      g.restore();
    }
    g.fillStyle = C.ink;
    g.fillRect(mid - 13, y + 13, 26, 21);
    drawText(g, 'VS', mid, y + 17, C.gold, { size: 2, align: 0.5 });
    y += 48;
    g.fillStyle = C.ink;
    g.fillRect(left, y, wide, 14 + scout);
    if (scout) drawText(g, `${this.kits[1].city} ${m.styles[1].scout}`, mid, y + 16, C.gold, { align: 0.5 });
    drawText(g, `${o.cup ? `${o.cup} CUP FINAL AT` : m.duel ? 'SHOOTOUT AT' : 'AT'} ${this.rinkName}`, mid, y + 4, C.white, { align: 0.5 });
    y += 26 + scout;

    this.coach({ x: left + 5, y, w: wide - 10, h: panel });
    write(g, 'HOW TO PLAY', mid, y + 8, 15, MARKER.ink, { align: 0.5 });
    const top = y + 34;
    if (two) {
      const across = beside ? wide / 2 : 0;
      this.howTo(left, top, beside ? across : wide, 0, 'PLAYER 1', o);
      this.howTo(left + across, beside ? top : top + block, beside ? across : wide, 1, 'PLAYER 2', o);
    } else this.howTo(left, top, wide, m.people[0] ? o.soloSet : 1, '', o);
    const keys = PLAYER_KEYS[two ? 0 : o.soloSet];
    const foot = y + panel - 48;
    g.fillStyle = MARKER.faint;
    g.fillRect(left + 14, foot - 5, wide - 28, 1);
    const [pass, shoot] = o.touch ? ['PASS', 'PUNCH'] : two ? ['PASS', 'SHOOT'] : o.pad ? [PADS[o.pad].b1, PADS[o.pad].b2] : [label(keys.b1), label(keys.b2)];
    const [first, second] = m.duel
      ? [['RULES', 'THREE SHOTS EACH, THEN SUDDEN DEATH'], ['IN GOAL', 'SLIDE ACROSS THE NET AND DIVE LATE']] as const
      : [['FACE-OFF', `PRESS ${pass} AS THE PUCK DROPS`], ['FIGHT', `MASH ${shoot} UNTIL ONE OF YOU FALLS`]] as const;
    [first, second].forEach(([name, text], i) => {
      drawText(g, name, left + 16, foot + 2 + i * 13, MARKER.red);
      drawText(g, text, left + 74, foot + 2 + i * 13, MARKER.ink);
    });
    const spare = PLAYER_KEYS[o.soloSet === 0 ? 1 : 0];
    const arrows = spare.up === 'ArrowUp' ? 'THE ARROWS' : [spare.up, spare.left, spare.down, spare.right].map((c) => label(c, true)).join('');
    drawText(g, o.touch || o.pad ? 'PAUSE' : two ? 'ALSO' : 'OR USE', left + 16, foot + 28, MARKER.red);
    drawText(g, o.pad ? PADS[o.pad].pause : o.touch ? 'THE BUTTON IN THE TOP CORNER' : two ? 'P PAUSE   B SCOREBOARD   M SOUND' : `${arrows}, ${label(spare.b2)} AND ${label(spare.b1)}      P PAUSES`,
      left + 74, foot + 28, MARKER.ink);
    y += panel + 14;
    this.resurfacer(left, y, wide, o.loaded);
    drawText(g, this.calm.matches ? waiting[0]! : pick(waiting, this.screenAge / (LOADING / 3)), left, y + 28, C.white, { shadow: C.ink });
    drawText(g, o.touch ? 'TAP TO SKIP' : `${o.pad ? PADS[o.pad].pick : 'ENTER'} SKIPS`, left + wide, y + 28, C.gold, { align: 1, shadow: C.ink });
  }

  /** One player's controls: how to skate, then what each button does. */
  private howTo(x: number, y: number, wide: number, set: 0 | 1, title: string, o: Overlay): void {
    const { g } = this;
    if (title) {
      g.fillStyle = plate(this.kits[set]);
      g.fillRect(x + 8, y - 2, wide - 16, 12);
      drawText(g, title, x + wide / 2, y, C.white, { align: 0.5, shadow: C.ink });
      y += 16;
    }
    x += Math.round((wide - 318) / 2) - 2;
    const k = PLAYER_KEYS[set];
    const disc = (cx: number, cy: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(cx, cy, r, 0, 7);
      g.fill();
    };
    if (o.touch || o.pad) {
      disc(x + 26, y + 28, 25, C.net);
      disc(x + 26, y + 28, 23, C.ink);
      const t = this.calm.matches ? 0 : this.menuClock * 2.2;
      disc(x + 26 + Math.cos(t) * 11, y + 28 + Math.sin(t) * 11, 11, C.gold);
    } else {
      const cap = (code: string, dx: number, dy: number) => this.keycap(code, x + dx, y + dy, o.held.has(code), true);
      cap(k.up, 18, 8);
      cap(k.left, 0, 27);
      cap(k.down, 18, 27);
      cap(k.right, 36, 27);
    }
    drawText(g, 'SKATE', x + 26, y + 58, MARKER.ink, { align: 0.5 });
    const table = x + 74;
    const cap = o.touch || o.pad ? 15 : Math.max(capWidth(k.b1), capWidth(k.b2));
    const [one, both] = [table + 11 + cap, table + 138 + (cap > 15 ? 10 : 0)];
    drawText(g, this.solo ? 'YOUR SHOTS' : 'WITH THE PUCK', one, y, MARKER.blue);
    drawText(g, this.solo ? 'THEIR SHOTS' : 'WITHOUT IT', both, y, MARKER.blue);
    const row = (at: number, code: string, color: string, a: readonly [string, string], b: readonly [string, string]) => {
      if (o.touch) {
        disc(table + 8, at + 9, 10, C.ink);
        disc(table + 8, at + 8, 9, color);
      } else if (o.pad) this.padButton(o.pad, code === k.b2 ? 'b2' : 'b1', table + 8, at + 8, code === k.b2 ? o.buttons.b2 : o.buttons.b1);
      else this.keycap(code, table, at, o.held.has(code));
      for (const [at2, [first, second]] of [[one, a], [both, b]] as const) {
        drawText(g, first, at2, at + 1, MARKER.ink);
        drawText(g, second, at2, at + 11, MARKER.faint);
      }
    };
    if (this.solo) {
      row(y + 15, k.b2, C.red, ['SHOOT', 'HOLD FOR POWER'], ['DIVE', 'WHILE MOVING']);
      row(y + 42, k.b1, C.one, ['SHOOT', 'STEER TO AIM'], ['DIVE', 'EITHER BUTTON']);
      return;
    }
    row(y + 15, k.b2, C.red, ['SHOOT', 'HOLD FOR POWER'], ['HIT', 'BURST OF SPEED']);
    row(y + 42, k.b1, C.one, ['PASS', 'STEER TO AIM'], ['SWITCH PLAYER', 'POKE IF CLOSE']);
  }

  /** The machine that cleans the ice, crossing a strip of it as time passes. */
  private resurfacer(x: number, y: number, wide: number, done: number): void {
    const { g } = this;
    const h = 20;
    this.plaque({ x, y, w: wide, h }, '#b8c8e4');
    const box = (dx: number, dy: number, w: number, tall: number, color: string) => {
      g.fillStyle = color;
      g.fillRect(Math.round(x + dx), y + dy, w, tall);
    };
    // Scratched ice ahead of it, and wet shining ice behind.
    for (let i = 0; i < wide - 8; i += 9) box(4 + i, 3 + ((i * 7) % 13), 5, 1, '#e8f0fc');
    const at = Math.round(clamp(done, 0, 1) * (wide - 34));
    box(0, 0, at + 4, h, '#e4f0fc');
    box(0, 4, at + 4, 1, C.white);
    box(0, 13, at + 4, 1, C.white);
    const jolt = this.calm.matches ? 0 : Math.floor(this.menuClock * 9) % 2;
    const kit = this.kits[0];
    const color = plate(kit);
    box(at + 1, 14, 6, 4, C.ink);
    box(at + 4, 3 + jolt, 26, 12, C.ink);
    box(at + 5, 4 + jolt, 24, 10, color);
    box(at + 5, 10 + jolt, 24, 2, kit.trim);
    box(at + 18, 4 + jolt, 11, 4, '#e8ecf4');
    box(at + 8, -4 + jolt, 6, 9, C.ink);
    box(at + 9, -3 + jolt, 4, 3, '#e8b088');
    box(at + 9, 0 + jolt, 4, 4, kit.trim);
    for (const wheel of [9, 22]) {
      box(at + wheel, 13, 6, 6, C.ink);
      box(at + wheel + 2, 15, 2, 2, '#8890a0');
    }
  }

  private drawTitle(o: Overlay): void {
    const { g, layout } = this;
    this.dim(0.45);
    const { width, height, inset } = layout;
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3) + 8;
    const tip = o.touch ? 0 : 16;
    const free = height - inset.top - inset.bottom - menu - tip;
    // A phone on its side has no room for the name above the menu, so it goes beside it.
    const beside = !layout.upright && free < 150;
    const mid = Math.round(width * (beside ? 0.7 : 0.5));
    const wide = beside ? width * 0.42 : Math.min(width * 0.88, (free - 24) * 2);
    const dot = wide > 200 ? 2 : 1;
    const tall = wordmark(this.nameFor(wide / dot)).height * dot;
    const spare = Math.max(0, free - tall - 10);
    const top = beside ? Math.round((height - tall) / 2) : inset.top + Math.round(spare * 0.45);
    this.name(Math.round(width * (beside ? 0.25 : 0.5)), top, wide, dot);
    let y = beside ? Math.max(inset.top + 9, Math.round((height - menu) / 2) + 4) : top + tall + 14;
    if (o.menu) y = this.drawMenu(o.menu, y, 0, mid, true);
    if (!o.touch) drawText(g, o.pad ? `STICK TO CHOOSE   ${PADS[o.pad].pick} TO PICK` : 'ARROWS TO CHOOSE   ENTER TO PICK', mid, y + 5, C.white, { align: 0.5, shadow: C.ink });
  }

  /**
   * Two big cards side by side with the menu under them: yours, then the
   * other team's. Teams and jerseys share this, so the cards stay put in between.
   */
  private twoCards(o: Overlay, title: string, tip: string, draw: (r: Rect, side: Side, fine: number) => void): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.72);
    const mid = Math.round(layout.width / 2);
    const rows = (o.two ? 2 : 3) * (this.row + 3);
    const fine = this.roomFor(28 + 208 + 10 + rows + 20, (n) => 2 * (190 + (n - 2) * 36) + 24, o);
    const h = 208 + (fine - 2) * TALLER;
    const total = 28 + h + 10 + rows + (o.touch ? 0 : 16);
    let y = Math.max(layout.inset.top + 4, Math.round((layout.height - total) / 2));
    this.heading(title, mid, y - 6);
    y += 28;
    const w = Math.min(190 + (fine - 2) * 36, Math.floor((layout.width - 24) / 2));
    for (const side of [0, 1] as const) draw({ x: side ? mid + 4 : mid - w - 4, y, w, h }, side, fine);
    y = this.drawMenu({ items: o.menu.items.slice(0, MENU_END[o.screen] ?? 99), index: o.menu.index }, y + h + 14, 2);
    if (!o.touch) drawText(g, tip, mid, y + 7, C.muted, { align: 0.5 });
  }

  /** A picture of each place, with what to expect there. */
  private drawPlaces(o: Overlay): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.72);
    const mid = Math.round(layout.width / 2);
    const { upright } = layout;
    const n = PLACE_IDS.length;
    const [pw, ph] = [168, 86];
    const w = upright ? Math.min(layout.width - 28, 352) : pw + 4;
    const h = upright ? ph + 4 : ph + 50;
    const total = 28 + (upright ? n * (h + 10) : h + 10) + this.row + 3 + (o.touch ? 0 : 16);
    let y = Math.max(layout.inset.top + 4, Math.round((layout.height - total) / 2));
    this.heading('PICK YOUR ICE', mid, y - 6);
    y += 30;
    PLACE_IDS.forEach((id, i) => {
      const on = o.menu!.index === i || (o.menu!.index === n && o.place === id);
      const r = { x: upright ? mid - w / 2 : Math.round(mid + (i - 1) * (w + 10) - w / 2), y: upright ? y + i * (h + 10) : y, w, h };
      g.save();
      if (!this.calm.matches) {
        const late = clamp(1 - (this.screenAge - i * 0.05) / 0.24, 0, 1) ** 3;
        if (i === PLACE_IDS.indexOf(o.place) && this.picking !== id) {
          this.picking = id;
          this.pickedAt = this.menuClock;
        }
        g.translate(0, Math.round(late * 60) + (this.picking === id ? this.nod(this.pickedAt) : 0));
        g.globalAlpha = 1 - late;
      }
      // A snapshot, taped up by the top edge.
      g.fillStyle = 'rgba(4, 6, 16, 0.5)';
      g.fillRect(r.x + 3, r.y + 4, r.w, r.h);
      if (on) {
        g.fillStyle = C.gold;
        g.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
      }
      g.fillStyle = on ? '#fcf8ec' : '#b8b8b4';
      g.fillRect(r.x, r.y, r.w, r.h);
      const picture = VIEWS[id];
      if (picture.complete && picture.naturalWidth) g.drawImage(picture, r.x + 2, r.y + 2, pw, ph);
      if (!on) {
        g.fillStyle = 'rgba(8, 8, 16, 0.42)';
        g.fillRect(r.x + 2, r.y + 2, pw, ph);
      }
      const { name, about } = PLACES[id];
      const [tx, ty, align] = upright ? [r.x + pw + 14, r.y + 24, 0] as const : [r.x + r.w / 2, r.y + ph + 9, 0.5] as const;
      write(g, name, tx, ty - 1, 14, on ? MARKER.red : MARKER.ink, { align });
      about.forEach((line, k) => drawText(g, line, tx, ty + 21 + k * 10, MARKER.ink, { align }));
      const tape = strip('', 38, 11);
      g.drawImage(tape, Math.round(r.x + (upright ? pw / 2 : r.w / 2) - 19), r.y - 8);
      g.restore();
      this.tappable(r, i, false);
    });
    y = this.drawMenu(o.menu, y + (upright ? n * (h + 10) : h + 10) + 4, n);
    if (!o.touch) drawText(g, o.pad ? `STICK TO CHANGE   ${PADS[o.pad].pick} GOES ON` : 'ARROWS TO CHANGE   ENTER GOES ON', mid, y + 7, C.muted, { align: 0.5 });
  }
  private picking: Place = 'arena';
  private pickedAt = -1;

  private drawTeams(o: Overlay): void {
    const { g } = this;
    const tip = o.two ? 'A D AND < > CHANGE TEAMS   ENTER GOES ON' : o.pad ? `STICK TO CHANGE   ${PADS[o.pad].pick} GOES ON` : 'ARROWS TO CHANGE   ENTER GOES ON';
    this.twoCards(o, o.two ? 'PICK YOUR TEAMS' : 'PICK YOUR TEAM', tip, (r, side, fine) => {
      const was = (this.picked[side] ??= { id: o.picks[side], at: -1 });
      if (was.id !== o.picks[side]) Object.assign(was, { id: o.picks[side], at: this.menuClock });
      // Slides in from its own side, and nods when the team changes.
      const come = clamp(1 - this.screenAge / 0.24, 0, 1) ** 3 * (this.layout.width / 2);
      g.save();
      if (!this.calm.matches) g.translate(Math.round((side ? 1 : -1) * come), this.nod(was.at));
      this.teamCard(r, side, o, fine);
      g.restore();
    });
  }

  /** How far a card hops when something on it has just changed. */
  private nod(at: number): number {
    return this.calm.matches ? 0 : -Math.round(Math.sin(clamp(1 - (this.menuClock - at) / 0.16, 0, 1) * Math.PI) * 6);
  }

  private teamCard(r: Rect, side: Side, o: Overlay, fine: number): void {
    const { g } = this;
    const more = (fine - 2) * TALLER;
    const kit = kitsFor(o.picks, o.wears)[side];
    const index = o.menu?.index ?? -1;
    // Left and right change your own team unless something else is picked out.
    const on = o.two || (side === 1 ? index === 1 : index !== 1 && index !== 2);
    if (on) {
      g.fillStyle = C.gold;
      g.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
    }
    this.panel(r);
    g.fillStyle = plate(kit);
    g.fillRect(r.x, r.y, r.w, 106 + more);
    g.fillStyle = 'rgba(8, 8, 12, 0.35)';
    g.fillRect(r.x, r.y, r.w, 17);
    g.fillStyle = kit.trim;
    g.fillRect(r.x, r.y + 104 + more, r.w, 3);
    const cx = r.x + r.w / 2;
    const who = side === 0 ? (o.two ? 'PLAYER 1' : 'YOU') : o.two ? 'PLAYER 2' : 'COMPUTER';
    drawText(g, who, cx, r.y + 5, C.white, { align: 0.5 });

    // The badge on one side, and the player on the other.
    this.model(kit, cx + 14 + fine * 10, r.y + 98 + more, on ? this.menuClock - this.picked[side]!.at : 0, fine);
    const mark = logo(kit, 56 + (fine - 2) * 14, C.white);
    g.drawImage(mark, Math.round(cx - 20 - fine * 9 - mark.width / 2), Math.round(r.y + 60 + more / 2 - mark.height / 2));
    drawText(g, '<', r.x + 7, r.y + 52 + more / 2, C.white, { size: 2, shadow: C.ink });
    drawText(g, '>', r.x + r.w - 7, r.y + 52 + more / 2, C.white, { size: 2, align: 1, shadow: C.ink });

    drawText(g, kit.city, cx, r.y + 114 + more, C.muted, { align: 0.5 });
    drawText(g, kit.name, cx, r.y + 125 + more, C.white, { size: 2, align: 0.5 });
    ([['SPEED', kit.speed], ['SHOT', kit.shot], ['HITS', kit.hits], ['GOALIE', kit.goalie]] as const).forEach(([name, points], i) => {
      const y = r.y + 148 + more + i * 14;
      drawText(g, name, r.x + 14, y, C.muted);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k < points ? C.gold : '#383840';
        g.fillRect(r.x + r.w - 88 + k * 15, y, 13, 7);
      }
    });
    this.tappable(r, side, true);
  }

  /** A player standing tall on a patch of ice, turning round slowly once `turned` seconds have gone by. */
  private model(kit: Kit, x: number, y: number, turned: number, fine: number): void {
    this.patch(x, y, fine);
    // Facing you for a moment first.
    this.figure(kit, x, y, this.calm.matches ? 0 : Math.floor(Math.max(0, turned - 0.8) * 9) % TURN, fine);
  }

  /** A patch of ice to stand on. It helps dark kits stand out. */
  private patch(x: number, y: number, fine: number): void {
    const { g } = this;
    g.fillStyle = C.ice;
    g.beginPath();
    g.ellipse(x, y, 17 + fine * 10, 2 + fine * 3, 0, 0, 7);
    g.fill();
    this.shadow(x, y + 1, 9 * fine, 3 * fine);
  }

  /** A player so many steps of the way round from facing you. */
  private figure(kit: Kit, x: number, y: number, step: number, fine: number): void {
    this.g.drawImage(this.card(kit, step, fine), Math.round(x) - cardSize(fine) / 2, y - cardFoot(fine));
  }

  private card(kit: Kit, step: number, fine: number): HTMLCanvasElement {
    const key = `${kit.name}${kit.jersey}${step}x${fine}`;
    let card = this.cards.get(key);
    if (!card) {
      if (this.cards.size > 200) this.cards.clear();
      card = portrait(kit, Pose.Stand, Math.PI / 2 - 0.2 + (step / TURN) * Math.PI * 2, fine);
      this.cards.set(key, card);
    }
    return card;
  }

  /** How finely to draw the players on the cards: up to twice as big, where there is room for them. */
  private roomFor(rest: number, wide: (fine: number) => number, o: Overlay): number {
    const { layout } = this;
    // Turning a big one is slow work for a phone.
    for (let fine = o.touch ? 3 : 4; fine > 2; fine--) {
      if (rest + (fine - 2) * TALLER <= layout.height - layout.inset.top - 8 && wide(fine) <= layout.width) return fine;
    }
    return 2;
  }

  /** What each team will wear, on the same two cards as the teams. */
  private drawJerseys(o: Overlay): void {
    const { g } = this;
    const kits = kitsFor(o.picks, o.wears);
    const free = wearsFor(o.picks, o.wears[0]);
    // The other team changes by itself out of anything too much like yours.
    const worn = [o.wears[0], free.includes(o.wears[1]) ? o.wears[1] : free[0]!] as const;
    this.twoCards(o, o.two ? 'PICK YOUR JERSEYS' : 'PICK YOUR JERSEY', o.two ? 'A D AND < > CHANGE JERSEYS   ENTER STARTS' : o.pad ? `STICK TO CHANGE   ${PADS[o.pad].pick} STARTS` : 'ARROWS TO CHANGE   ENTER STARTS', (r, side, fine) => {
      const now = kits[side].name + worn[side];
      const was = (this.worn[side] ??= { now, at: -1 });
      if (was.now !== now) Object.assign(was, { now, at: this.menuClock });
      g.save();
      g.translate(0, this.nod(was.at));
      this.jerseyCard(r, side, o, kits[side], worn[side], side ? free : WEARS, fine);
      g.restore();
    });
  }

  /** A jersey from the front and the back, over a row of all three to choose from. */
  private jerseyCard(r: Rect, side: Side, o: Overlay, kit: Kit, worn: Wear, free: readonly Wear[], fine: number): void {
    const { g } = this;
    const more = (fine - 2) * TALLER;
    const index = o.menu?.index ?? -1;
    const theirs = index === 1 || index >= 4 + WEARS.length;
    if (o.two || theirs === (side === 1)) {
      g.fillStyle = C.gold;
      g.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
    }
    this.panel(r);
    // Plain walls behind, so that every colour stands out.
    g.fillStyle = '#4c5c80';
    g.fillRect(r.x, r.y, r.w, 106 + more);
    g.fillStyle = '#5c6e94';
    g.fillRect(r.x, r.y + 17, r.w, 44 + more / 2);
    g.fillStyle = plate(kit);
    g.fillRect(r.x, r.y, r.w, 17);
    g.fillRect(r.x, r.y + 104 + more, r.w, 3);
    const cx = r.x + r.w / 2;
    const who = side === 0 ? (o.two ? 'PLAYER 1' : 'YOU') : o.two ? 'PLAYER 2' : 'COMPUTER';
    drawText(g, who, cx, r.y + 5, C.white, { align: 0.5, shadow: C.ink });

    // Front and back, each with the stick on the outside.
    const apart = Math.min(4 + fine * 13, r.w * 0.24);
    const floor = r.y + 98 + more;
    for (const way of [-1, 1]) this.patch(cx + way * apart, floor, fine);
    this.figure(kit, cx + apart, floor, TURN / 2, fine);
    this.figure(kit, cx - apart, floor, 0, fine);
    if (free.length > 1) {
      drawText(g, '<', r.x + 5, r.y + 52 + more / 2, C.white, { size: 2, shadow: C.ink });
      drawText(g, '>', r.x + r.w - 5, r.y + 52 + more / 2, C.white, { size: 2, align: 1, shadow: C.ink });
    }

    drawText(g, kit.city, cx, r.y + 114 + more, C.muted, { align: 0.5 });
    drawText(g, NAMES[kit.name]![WEARS.indexOf(worn)]!, cx, r.y + 125 + more, C.white, { size: r.w < 170 ? 1 : 2, align: 0.5 });
    const each = Math.floor((r.w - 16) / WEARS.length);
    WEARS.forEach((wear, i) => {
      const tab = { x: r.x + 8 + i * each, y: r.y + 148 + more, w: each, h: 50 };
      const [open, on] = [free.includes(wear), wear === worn];
      const { jersey, trim } = dressed(o.picks[side], wear);
      g.globalAlpha = open ? 1 : 0.3;
      g.fillStyle = on ? C.gold : '#383840';
      g.fillRect(tab.x + 3, tab.y, tab.w - 6, 32);
      g.fillStyle = jersey;
      g.fillRect(tab.x + 5, tab.y + 2, tab.w - 10, 28);
      g.fillStyle = trim;
      g.fillRect(tab.x + 5, tab.y + 19, tab.w - 10, 6);
      const name = wear === 'alternate' && each < 62 ? 'ALT' : wear.toUpperCase();
      drawText(g, name, tab.x + tab.w / 2, tab.y + 39, on ? C.gold : C.muted, { align: 0.5 });
      g.globalAlpha = 1;
      if (open) this.tappable(tab, 4 + side * WEARS.length + i, false);
    });
    this.tappable(r, side, true);
  }

  private drawPaused(o: Overlay): void {
    this.dim(0.3);
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3);
    const y = Math.max(this.layout.inset.top + 6, Math.round((this.layout.height - 52 - menu) / 2));
    this.heading('TIMEOUT', this.layout.width / 2, y, 24);
    if (o.menu) this.drawMenu(o.menu, y + 52, 0, undefined, true);
  }

  /** Thumb controls. The buttons say what they will do right now. */
  private drawPads(w: World, m: Match | null, touch: Touch): void {
    const { g, layout } = this;
    const { stick, b1, b2, pause } = layout.pads!;
    const me = w.skaters[m ? m.control[0] : 0];
    const has = me !== undefined && w.puck.owner === w.skaters.indexOf(me);
    const facing = w.phase === 'lineup' || w.phase === 'drop';
    const fight = w.phase === 'fight';

    const s = touch.stick;
    const held = s.id >= 0;
    const [x, y] = held ? [s.x, s.y] : [stick.x, stick.y];
    const disc = (cx: number, cy: number, r: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(Math.round(cx), Math.round(cy), r, 0, 7);
      g.fill();
    };
    // Over the rink, they would cover a replay. The pause button stays.
    const hidden = this.film && !layout.upright;
    if (!fight && !hidden) {
      disc(x, y, stick.r + 2, 'rgba(255, 255, 255, 0.35)');
      disc(x, y, stick.r, 'rgba(8, 8, 12, 0.6)');
      const knob = stick.r * 0.46;
      disc(x + s.dx * (stick.r - knob * 0.6), y + s.dy * (stick.r - knob * 0.6), knob, held ? C.gold : C.net);
    }

    const button = (c: { x: number; y: number; r: number }, text: string, color: string, on: boolean, strong: boolean) => {
      disc(c.x, c.y + 3, c.r, 'rgba(8, 8, 12, 0.7)');
      g.globalAlpha = strong ? 0.95 : 0.6;
      disc(c.x, c.y + (on ? 3 : 0), c.r, on ? C.white : color);
      g.globalAlpha = 1;
      const size = textWidth(text, 2) < c.r * 1.75 ? 2 : 1;
      drawText(g, text, c.x, c.y - size * 3.5 + (on ? 3 : 0), on ? C.ink : C.white, { size, align: 0.5, shadow: on ? '' : C.ink });
    };
    const lone = m?.duel ? (m.duel.side === 0 ? 'SHOOT' : 'DIVE') : '';
    const ready = me ? me.burstWait <= 0 : true;
    if (fight) button(b2, 'PUNCH', C.red, touch.holding(2), true);
    else if (!hidden) {
      button(b2, lone || (has ? 'SHOOT' : 'HIT'), C.red, touch.holding(2), !!lone || (!facing && (has || ready)));
      button(b1, lone || (has || facing) ? lone || 'PASS' : m ? 'SWAP' : 'POKE', C.blue, touch.holding(1), true);
      if (me && me.charge > SHOT.tapTime) {
        g.strokeStyle = me.charge >= SHOT.chargeTime ? C.red : C.gold;
        g.lineWidth = 5;
        g.beginPath();
        g.arc(b2.x, b2.y, b2.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, me.charge / SHOT.chargeTime));
        g.stroke();
      }
    }

    const px = Math.round(pause.x + pause.w - 24);
    const py = Math.round(pause.y + (layout.upright ? 7 : 14));
    g.fillStyle = C.panel;
    g.fillRect(px - 3, py - 3, 20, 22);
    g.fillStyle = C.white;
    g.fillRect(px + 2, py + 1, 4, 14);
    g.fillRect(px + 9, py + 1, 4, 14);
  }

  private drawFinal(m: Match, o: Overlay): void {
    const { layout } = this;
    const { score } = m.world;
    const { beside } = this;
    this.dim(0.3);
    // Leaves the left side free for the winner when there is one.
    const mid = Math.round(layout.width * (beside ? 0.66 : 0.5));
    const winner: Side = score[0] > score[1] ? 0 : 1;
    const solo = m.people[0] !== m.people[1];
    const mine = solo && m.people[winner];
    const title = o.cup && solo ? (mine ? 'CHAMPIONS!' : 'SO CLOSE!') : solo ? (mine ? 'YOU WIN!' : lossLine(Math.abs(score[0] - score[1]), m.world.time)) : `${this.kits[winner].name} WIN!`;
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3);
    const spare = layout.height - 156 - menu;
    let y = Math.max(layout.inset.top + 8, Math.round(beside ? spare / 2 : spare * 0.94));
    // As big as fits, without crowding whoever is beside it.
    const room = (beside ? layout.width * 0.52 : layout.width - 16) - 40;
    const tall = clamp(Math.floor((room * 30) / handWidth(title, 30)), 14, 32);
    if (o.cup) this.slip(`${o.cup} ${CUP}`, mid, y - 21, 0.5, this.kits[winner], 1);
    else if (mine) this.slip(pick(WINS[m.teams[winner]], m.world.time), mid, y - 21, 0.5, this.kits[winner], 1);
    this.heading(title, mid, y + 2, tall);
    y += 62;
    this.boxScore(m, y, mid);
    if (o.menu) this.drawMenu(o.menu, y + 94, 0, mid);
  }

  /** Every control for both players. Pick a square, then press its new key. */
  private drawKeys(o: Overlay): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.5);
    const mid = Math.round(layout.width / 2);
    const wide = Math.min(layout.width - 12, 372);
    const left = mid - Math.round(wide / 2);
    const names = Math.round(wide * 0.3);
    const cell = Math.floor((wide - names - 20) / 2);
    const step = 23;
    const y = Math.max(8, Math.round((layout.height - 272) / 2));
    this.coach({ x: left, y, w: wide, h: 272 });
    write(g, 'CONTROLS', mid, y + 10, 16, MARKER.ink, { align: 0.5 });
    const top = y + 54;
    const square = (r: Rect, i: number) => {
      g.fillStyle = o.asking === i ? C.gold : o.menu!.index === i ? '#20222c' : '#c4ccd8';
      g.fillRect(r.x, r.y, r.w, r.h);
      this.tappable(r, i, false);
    };
    for (const who of [0, 1] as const) {
      const x = left + 10 + names + who * (cell + 4);
      drawText(g, KEY_SETS[who]!, x + cell / 2, top - 15, MARKER.blue, { align: 0.5 });
      ACTIONS.forEach((action, row) => {
        const code = PLAYER_KEYS[who][action];
        const r = { x, y: top + row * step, w: cell, h: step - 3 };
        const i = row * 2 + who;
        square(r, i);
        const w = capWidth(code);
        if (o.asking !== i) this.keycap(code, Math.round(x + (cell - w) / 2), r.y + 2, o.held.has(code));
        else drawText(g, 'PRESS A KEY', x + cell / 2, r.y + 7, C.ink, { align: 0.5 });
      });
    }
    ACTIONS.forEach((action, row) => drawText(g, ACTION_NAMES[action], left + 12, top + row * step + 7, MARKER.ink));
    const foot = top + ACTIONS.length * step + 7;
    const half = Math.floor((wide - 24) / 2);
    for (const k of [0, 1]) {
      const r = { x: left + 10 + k * (half + 4), y: foot, w: half, h: 20 };
      const i = ACTIONS.length * 2 + k;
      g.drawImage(strip(o.menu.items[i]!, half - 8, 21, o.menu.index === i ? 'black' : 'white', 11), r.x + 4, r.y - 3);
      this.tappable(r, i, false);
    }
    drawText(g, o.note || (o.asking === null ? 'PICK A KEY TO CHANGE IT' : `NEW KEY FOR ${ACTION_NAMES[ACTIONS[o.asking >> 1]!]}`),
      mid, foot + 29, MARKER.red, { align: 0.5 });
    drawText(g, o.asking === null ? TWO_PLAYERS ? 'PLAYING ALONE, EITHER SET WORKS' : 'BOTH SETS WORK' : 'ESC CANCELS', mid, foot + 43, MARKER.ink, { align: 0.5 });
  }
}

/** Where the winners stand at the end, from centre ice, and how far they turn. */
/** How many lines of a menu are for the keys. Any after that are only for clicking. */
const MENU_END: Partial<Record<Overlay['screen'], number>> = { jerseys: 4 };
/** How much taller a card gets with each size of player. */
const TALLER = 44;
const PODIUM = [[-14, 6, -0.25], [-46, -26, -0.5], [2, -40, 0.1]] as const;

/** Pictures in one turn of a player on a card. */
const TURN = 64;
/** The steps that the jerseys on parade turn in, from front to back. */
const TURNS = [0, 6, 13, 19, 26, 32];
/** What each highlight is called. */
const CAPTIONS: Partial<Record<Kind, string>> = {
  goal: 'TOP SHELF', hit: 'KEEP YOUR HEAD UP', save: 'STOOD ON HIS HEAD', fight: 'FIVE FOR FIGHTING', rush: 'ROOM TO SKATE', teams: 'PICK A SIDE', jerseys: '18 JERSEYS',
  pond: 'BRING A SHOVEL', shootout: 'JUST YOU AND HIM', backyard: 'DAD BUILT THIS ONE', cup: 'WIN THE CUP',
};
/** What each team calls its home, away and alternate sweaters. */
const NAMES: Record<string, readonly [string, string, string]> = {
  PRIVATEERS: ['HARBOR BLACK', 'ROAD WHITE', 'TREASURE GOLD'],
  HOUNDS: ['LAKEFRONT RED', 'ROAD WHITE', 'MIDNIGHT'],
  MOTORS: ['FOUNDRY RED', 'ROAD WHITE', 'BARE STEEL'],
  OWLS: ['FORUM RED', 'ROAD WHITE', 'WINTER SKY'],
  PIGEONS: ['UPTOWN BLUE', 'ROAD WHITE', 'OLD COPPER'],
  BEAVERS: ['SKYLINE BLUE', 'ROAD WHITE', 'DEEP WOODS'],
};

/** Size of the corner picture, in dots. */
const INSET = { w: 104, h: 80 };
const WHITE = [1, 1, 1];
const STEAM = [0.45, 0.47, 0.55];
const GREY = [0.62, 0.7, 0.74];
const SNOW = [0.8, 0.9, 0.95];
const RED = [1, 0.16, 0.2];
const units = new Map<string, number[]>();
/** A colour as numbers from 0 to 1. */
const unit = (hex: string): number[] => {
  let c = units.get(hex);
  if (!c) units.set(hex, (c = rgb(hex).map((v) => v / 255)));
  return c;
};

/** The teammate of `side` closest to a point. */
function nearest(w: World, side: Side, at: Spot): number {
  let best = 0;
  let close = Infinity;
  w.skaters.forEach((s, i) => {
    const d = Math.hypot(s.x - at.x, s.y - at.y);
    if (s.side === side && s.out <= 0 && d < close) {
      close = d;
      best = i;
    }
  });
  return best;
}

const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Notch sizes, which the page passes on from the browser. */
function safeArea(): Insets {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => parseFloat(style.getPropertyValue(`--safe-${name}`)) || 0;
  return { top: read('top'), right: read('right'), bottom: read('bottom'), left: read('left') };
}

const copy = (to: Spot, from: Spot): void => {
  to.x = from.x;
  to.y = from.y;
};

/** Between two steps. Big jumps, such as a new face-off, are not smoothed. */
function mix(a: Spot, b: Spot, t: number): Spot {
  if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > SKATER.radius * 3) return b;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Which position a skater plays: L and R are their own left and right. */
const positionOf = (side: Side, index: number): string => (index > 5 ? 'X' : (side ? 'CRL' : 'CLR')[index % 3]!);
