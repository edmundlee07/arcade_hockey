import { ROLES, STYLES } from '../data/styles';
import { ALL_WEARS, coloursFor, dressed, kitOf, kitsFor, nameOf, numberOf, edgeOf, isDark, plate, shirtOf, slotOf, TEAM_IDS, WEARS, wearsFor } from '../data/teams';
import type { Kit, TeamId, Wear } from '../data/teams';
import { BLURBS, EMPTY, FOULS, GOALS, lossLine, NEWS, pick, RESULTS, SOFT, WAITING, WINS } from '../data/words';
import { bulk, DUEL, FIGHT, FLOOD, GOAL_PAUSE, LEVEL_NAMES, LOADING, MATCH, NET, PASS, PENALTY, RINK, SHOT, SKATER, STEP, TWO_PLAYERS } from '../data/tuning';
import { ACTIONS, keyAt, keyLabel as label, MUTE, PLAYER_KEYS } from '../input/keyboard';
import type { Action } from '../input/keyboard';
import type { Touch } from '../input/touch';
import { closet } from '../prizes';
import { WIPE } from '../replay';
import type { Replay } from '../replay';
import type { Cast, Kind, Shot } from '../reel';
import type { Flood } from '../sim/flood';
import { isOvertime } from '../sim/match';
import type { Fight, Match } from '../sim/match';
import type { Foul } from '../sim/penalties';
import { isSudden } from '../sim/shootout';
import type { Duel } from '../sim/shootout';
import { aimed } from '../sim/aim';
import type { Trace } from '../sim/aim';
import { Call } from '../sim/referee';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import { PADS } from '../input/gamepad';
import type { Brand } from '../input/gamepad';
import { PLACE_IDS, PLACES } from '../data/places';
import arena from './places/arena.png?inline';
import backyard from './places/backyard.png?inline';
import classic from './places/classic.png?inline';
import pond from './places/pond.png?inline';
import type { Place } from '../data/places';
import { active, angleBetween, benchY } from '../sim/world';
import type { GameEvent, Goalie, Input, Side, Skater, World } from '../sim/types';
import { CUP } from '../data/cup';
import { anySeat, lampY, LAMP } from './arena';
import { classicSeat } from './classic';
import { banner } from './banner';
import { Touches } from './touches';
import { Ceremony, LIFTED, LINEUPS, LIT, OPENING, ROW, STEPS } from './ceremony';
import type { Scene } from './ceremony';
import { Camera, dotsFor, LENS } from './camera';
import { Effects, paperFor } from './effects';
import { drawCredit, ROLL, STILL } from './credit';
import { Duty, HELD } from './official';
import { handOf, Mood, REFEREE } from './outfit';
import { BODY, Brawl, cardFoot, cardSize, CARRY, Gait, Glory, Pose, portrait, portraying, rgb, Save } from './figure';
import { layoutFor, TOP_BAR } from './layout';
import type { Insets, Layout, Rect } from './layout';
import { board, chevrons, dusk, frame, icon, iconFor, lean, meter, shade, slab, strip, tile } from './broadcast';
import { NAME, planCards } from './cards';
import { fitting, GAP, LEAN, letter, span, wideAt } from './lettering';
import { logo } from './logo';
import { B, C, CAP, CLOTH, gleam, ICER, LOOK, over, PRIZE, SPLASH, veil } from './palette';
import { BOX, goalBar, lineup, scoreBox } from './scoreboard';
import { Show } from './show';
import { sparing } from './slowly';
import { Stage } from './stage';
import { drawFlood, drawSurprises, glow } from './surprises';
import { drawLabel, drawText, makeCanvas, setTall, textWidth } from './text';
import { nameline, prepareMark, SHAPE, wordmark } from './wordmark';

export interface Menu {
  /** Team cards are the first two items on the team screen and have no text. */
  items: readonly string[];
  index: number;
  /** The main button, which is white all the time, or -1. */
  main: number;
  /** Whether somebody is on the line at `index`, and it isn't just where the keys would start. */
  aimed: boolean;
}

/** Something on screen that can be clicked or tapped. */
interface Tap extends Rect {
  item: number;
  /** -1 or 1 for the two halves of something with arrows. */
  dir: number;
}

/** How the buttons that are seen together are written: all in letters this tall, and all with an icon or none of them. */
interface Even { tall: number; bare: boolean }

/** What a line of a menu is called, what it is set to, and whether it has arrows to change that. */
function partsOf(text: string): { name: string; value: string; slider: boolean } {
  const slider = /^(.*?)\s*< (.*) >$/.exec(text);
  const set = slider ?? /^(.*): (.*)$/.exec(text);
  return { name: set?.[1] ?? text, value: set?.[2] ?? '', slider: slider !== null };
}

/** Teams, jerseys, places and keys are picked from, and are not buttons that go anywhere. */
const isCard = ({ screen, menu }: Overlay, i: number): boolean =>
  screen === 'places' ? i < PLACE_IDS.length : screen === 'keys' ? i <= MUTE : (screen === 'teams' || screen === 'jerseys') && !menu!.items[i];

/** What the sound button on the opening screen counts as, where there is no menu. */
export const SOUND_TAP = -2;

export interface Overlay {
  screen: 'start' | 'title' | 'places' | 'teams' | 'jerseys' | 'loading' | 'scene' | 'play' | 'paused' | 'keys' | 'prize' | 'over';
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
  /** Set if the last key pressed for it was no good: the square that has it already, or -1. */
  clash: number | null;
  note: string;
  /** Teams whose old sweaters have been earned, and something just won that is being shown off. */
  champs: readonly TeamId[];
  /** Whose championship jersey is being shown off. */
  prize: TeamId | null;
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
  /** For the opening screen: whether there is sound, or it has to be asked for first. */
  hear: 'ask' | 'on' | 'effects' | 'off';
  /** Seconds since the card with who made it came up, or null once it has gone. */
  credit: number | null;
}

/** A slanted sheet in one team's colours, both teams slamming together, or frost. */
export type Sweep = 'slant' | 'versus' | 'ice';

interface Spot { x: number; y: number }

export const ACTION_NAMES: Record<Action, string> = {
  up: 'SKATE UP', left: 'SKATE LEFT', down: 'SKATE DOWN', right: 'SKATE RIGHT', b2: 'SHOOT / HIT', b1: 'PASS / SWITCH',
};

/** What a square of the controls screen is for. */
export const squareName = (square: number): string => (square === MUTE ? 'MUTE' : ACTION_NAMES[ACTIONS[square >> 1]!]);

/** What the two sets of keys are called. */
export const KEY_SETS = TWO_PLAYERS ? ['PLAYER 1', 'PLAYER 2'] : ['MAIN KEYS', 'SPARE KEYS'];

/** A small flame, in one of two shapes. */
function flame(g: CanvasRenderingContext2D, x: number, y: number, size: number, way: number): void {
  const rows = way ? ['...o...', '..oo.o.', '.oyo.oo', 'ooyyooo', 'oyywyoo', 'oywwyyo', '.oywyo.', '..ooo..'] : ['....o..', '.o.oo..', 'oo.oyo.', 'oooyyoo', 'ooywyyo', 'oyywwyo', '.oywyo.', '..ooo..'];
  const put = (dx: number, dy: number, only: string) => rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    g.fillStyle = only || (c === 'o' ? B.flame : c === 'y' ? B.gold : B.flash);
    g.fillRect(x + (i + dx) * size, y + (j + dy) * size, size, size);
  }));
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) put(dx, dy, C.ink);
  put(0, 0, '');
}

/** How wide a key is drawn. Keys with long names get longer caps. */
const capWidth = (code: string): number => (label(code).length > 2 ? textWidth(label(code)) + 8 : 15);

export const periodName = (n: number): string => ['1ST', '2ND', '3RD', 'OT'][n - 1] ?? 'OT';
const clockText = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Snapshots from the game, for picking a place. */
const VIEWS = Object.fromEntries(Object.entries({ arena, classic, pond, backyard }).map(([id, address]) => {
  const picture = new Image();
  picture.src = address;
  return [id, picture];
})) as Record<Place, HTMLImageElement>;

/** How tall a goalie is for the camera, mask and all, and the net behind. */
const GOALIE_TALL = 58;
/** How far in front of somebody the puck is. */
const STICK = 14;
/** As far out as a shootout is shown from, on a wide screen and on an upright phone, where everybody is bigger. */
const FURTHEST = [-0.34, -0.45] as const;

/** Whoever is in the penalty box, and not just waiting for their turn in a shootout. */
const boxed = (w: World): Skater | undefined => w.skaters.find((s) => s.out > 0 && s.out < Infinity);

export class Renderer {
  readonly effects = new Effects();
  readonly show = new Show();
  /** Broken sticks, bottles, and fans against the glass. */
  readonly touches: Touches;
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
  /** Whether small letters would be hard to read at this size, so that they are drawn taller. */
  private tall = false;
  /** On devices that find it hard, the film behind the menus is drawn every other time, and the rest of the work is done in between. */
  easy = false;
  /** Whether the film was left as it was last time. */
  private skipped = true;
  /** Set by whoever did some of that work already. */
  busy = false;
  /** The part of the screen showing the rink right now. */
  private view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private full: Rect = this.view;
  private menus = true;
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
  /** Which menu line is picked out, and since when. */
  private lit = { key: '', at: 0 };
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
  private readonly prevRef: Spot = { x: 0, y: 0 };

  /** The 3D picture goes on `rink`. Everything flat is drawn over it on `canvas`. */
  constructor(
    private readonly canvas: HTMLCanvasElement, private readonly rink: HTMLCanvasElement,
    teams: readonly [TeamId, TeamId], private readonly replay: Replay,
  ) {
    this.g = canvas.getContext('2d')!;
    this.stage = new Stage(rink);
    this.touches = new Touches(this.stage, this.effects);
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
    this.cam.house = place === 'backyard';
    this.stage.dress(kits, coloursFor(rink), cup, place);
  }

  /** False if this browser can't draw in 3D. */
  get works(): boolean {
    return this.stage.works;
  }

  /** Whether the place is still being built. */
  get building(): boolean {
    return this.stage.building || !this.stage.hurry() || !this.stage.posed || !this.rehearsed;
  }

  /** Finishes the place at once, for anyone who skips the loading screen. */
  ready(): void {
    this.stage.finish();
  }

  /** Whether everything that is written over the start of a match has been drawn once, and what hasn't. */
  private rehearsed = false;
  private rehearsal: (() => void)[] | null = null;
  private turns = false;

  /**
   * Draws whatever is about to be written over the start of a match where nobody
   * can see it, a few pictures at a time. Then none have to be made in the
   * first moments of play, which would stutter with all of them at once.
   */
  private rehearse(w: World, m: Match, o: Overlay, touch: Touch, until: number): void {
    const { g, phaseAge, sweep, numbered, taps } = this;
    const { phase } = w;
    const { owner } = w.puck;
    const play: Overlay = { ...o, screen: 'play' };
    const me = m.control[0];
    this.rehearsal ??= [
      () => this.scoreboard(m),
      ...[1, 0.02].map((age) => () => { this.phaseAge = age; this.announce(m, play); }),
      ...(m.duel ? [] : [
        ...([0, 1] as const).map((side) => () => this.lineUp(w, side)),
        () => this.nameInset('FACE OFF'),
        ...[0.02, 0.1, 0.3].map((age) => () => { [w.phase, this.phaseAge] = ['drop', age]; this.announce(m, play); }),
      ]),
      () => this.drawTags(w, m, w.skaters, play),
      ...(this.layout.pads ? [-1, me].map((by) => () => { [w.phase, w.puck.owner] = ['play', by]; this.drawPads(w, m, touch); }) : []),
      ...(!o.cup && (m.duel || !PLACES[this.place].full) ? [] : o.cup ? OPENING : LINEUPS).map((kind) => () => this.drawScene({ kind, winner: 0, mine: false, age: 9 }, o)),
      () => { this.sweep = o.cup ? 'ice' : 'versus'; this.drawCurtain(0.5); },
    ];
    g.save();
    g.beginPath();
    g.rect(0, 0, 0, 0);
    g.clip();
    setTall(this.tall);
    while (this.rehearsal.length) {
      const done = sparing(until, this.rehearsal[0]!);
      [w.phase, w.puck.owner] = [phase, owner];
      [this.phaseAge, this.sweep, this.numbered, this.taps] = [phaseAge, sweep, numbered, taps];
      if (done) this.rehearsal.shift();
      if (performance.now() >= until) break;
    }
    setTall(false);
    g.restore();
    this.rehearsed = !this.rehearsal.length;
  }

  /** Gets a little more of everything else ready, until the clock says so. False once there is nothing left. `lines` is how long the main menu is. */
  prepare(until: number, lines: number, coming: readonly { teams: readonly [TeamId, TeamId]; wears: readonly [Wear, Wear] }[] = []): boolean {
    // The main menu comes first, and its logo is another size.
    const { across, space } = this.titleRoom(lines);
    while ((space >= 90 || this.layout.upright) && prepareMark(across)) if (performance.now() >= until) return true;
    if (!this.newsPicture) {
      setTall(this.tall);
      this.news();
      setTall(false);
      return true;
    }
    for (const { teams, wears } of coming) for (const kit of kitsFor(teams, wears)) this.stage.expect(kit);
    do {
      // Whoever is on a menu first, then whatever the next shots need.
      if (!this.drawCard(this.sooner) && !this.stage.prepare() && !this.drawCard(this.toDraw) && !this.stage.prepare(true)) return false;
    } while (performance.now() < until);
    return true;
  }

  /** Whether that kind of highlight can be shown without a wait, and the two teams in it. */
  has(kind: Kind, cast: Cast | null): boolean {
    if (kind === 'teams' || kind === 'jerseys') return this.toDraw?.length === 0 && !this.drawing;
    if (cast && !kitsFor(cast.teams, cast.wears).every((kit) => this.stage.dressed(kit))) return false;
    return kind === 'pond' || kind === 'classic' || kind === 'backyard' || kind === 'cup' ? this.stage.has(kind) : true;
  }

  /** Whether the film will be left as it is next time, which is when there is time for other things. */
  get between(): boolean {
    return this.easy && !this.skipped;
  }

  /** Whether there are still models to be made. */
  get wanting(): boolean {
    return this.stage.wanting;
  }

  /** Whether the rink has been drawn at least once. */
  private warmed = false;
  /** Whether a menu hides the whole rink, once it has slid into place. */
  covered(o: Overlay): boolean {
    return (o.credit !== null && o.credit < ROLL) || (o.screen === 'teams' || o.screen === 'jerseys') && this.screen === o.screen && this.screenAge > SLIDE;
  }

  /** Whether somebody is looking at a player who is still being drawn. */
  get hurried(): boolean {
    return this.sooner.length > 0;
  }

  /** As part of a sentence. */
  private get atRink(): string {
    return `AT ${this.place === 'classic' ? 'THE ' : ''}${this.rinkName}`;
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

  /** For devices that can't keep up: first without the reflections, and then without anything extra. */
  simplify(): void {
    if (this.stage.mirror) {
      this.stage.mirror = false;
      return;
    }
    this.effects.enabled = false;
    this.stage.fancy = false;
  }

  setTouch(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    this.resize();
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    this.layout = layoutFor(box.width || innerWidth, box.height || innerHeight, devicePixelRatio || 1, this.touch, safeArea());
    const { width, height, detail, crisp, unit } = this.layout;
    const tall = this.touch || 7 / unit < 10;
    if (tall !== this.tall) this.newsPicture = null;
    this.tall = tall;
    // Everything is another size now, and the thumb controls may have come or gone.
    this.rehearsed = false;
    this.rehearsal = null;
    // That empties the picture, so it can't be left as it was.
    this.skipped = true;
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
    const { upright, inset } = this.layout;
    const spare = !this.menus && upright ? TOP_BAR + inset.top : 0;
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
    const board = this.boardAt;
    if (this.layout.pads && upright) r.y = board.y + board.h + 10;
    else if (this.layout.pads) r.x += board.w + 12;
    else r.y = this.layout.height - r.h - 38;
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
    this.rehearsed = false;
    this.rehearsal = null;
    this.newShot();
  }

  /** The same, but any swipe carries on. */
  newShot(): void {
    this.goalFlash = this.cheer = this.shake = 0;
    this.bulletin = null;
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
    copy(this.prevRef, w.ref);
  }

  /** `ours` is false when a goal is scored against the only person playing. */
  onEvent(e: GameEvent, w: World, ours = true): void {
    const { effects: fx, show } = this;
    show.calm = this.touches.calm = this.calm.matches;
    this.touches.onEvent(e, w, ours);
    if (e.type === 'goal') {
      this.goalFlash = 1;
      this.cheer = 2.4;
      this.scored = e.side ?? 0;
      this.hero = -1;
      this.shake = 6;
      const kit = this.kits[this.scored];
      fx.confetti(e.x, e.y, paperFor(kit));
      if (ours && !this.calm.matches) fx.rafters(e.y, paperFor(kit));
      show.punch(0.16);
      if (ours) {
        show.fireworks(e.y + (e.y < CENTER_Y ? 60 : -60), kit, 6);
        show.spotlights(2.6, [plate(kit), C.gold]);
      }
      if (w.tally[w.goal.by] === 3) show.hatTrick(kit);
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
    } else if (e.type === 'warning' || e.type === 'delayed' || e.type === 'penalty') this.onFoul(e, ours);
    else if (e.type === 'trip') {
      fx.spray(e.x, e.y, 0, 0, e.power === 1 ? 26 : 8);
      if (e.power === 1) show.word('trip', e.x, e.y, C.red);
    } else this.onSurprise(e, w);
  }

  /** The referee has seen something. */
  private onFoul(e: GameEvent, ours: boolean): void {
    const side = e.side ?? 0;
    const [kit, foe] = [this.kits[side], this.kits[side ? 0 : 1]];
    const { short } = FOULS[e.foul!];
    const plain = { kit, flame: false, big: false };
    if (e.type === 'warning') {
      // Only for whoever can do something about it.
      if (ours) this.tell({ text: 'WATCH IT!', sub: `${short}. NEXT TIME IT'S A PENALTY`, ...plain });
    } else if (e.type === 'delayed') {
      this.tell({ text: 'PENALTY COMING', sub: ours ? 'PLAY STOPS WHEN YOUR TEAM GETS THE PUCK' : 'KEEP GOING UNTIL THEY TOUCH THE PUCK', ...plain });
    } else if (e.alone) {
      this.tell({ text: 'PENALTY SHOT!', sub: `${nameOf(foe, e.on!)} WAS IN ALONE`, kit: foe, flame: false, big: true });
    } else this.tell({ text: 'POWER PLAY!', sub: `${foe.name} ARE 3 ON 2. A GOAL ENDS IT`, kit: foe, flame: false, big: true });
  }

  /** What the arcade rules and each place get up to. */
  private onSurprise(e: GameEvent, w: World): void {
    const { effects: fx, show } = this;
    if (e.type === 'hot') {
      const kit = this.kits[e.side ?? 0];
      this.tell({ text: `${nameOf(kit, e.by!)} IS ON FIRE!`, sub: `FASTER AND HARDER UNTIL ${this.kits[e.side ? 0 : 1].short} SCORE`, kit, flame: true, big: true });
      show.ring(e.x, e.y, 70, B.orange);
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4;
        fx.add(e.x, e.y, 6 + (i % 5) * 5, Math.cos(a) * 120, Math.sin(a) * 120, 60 + (i % 7) * 14, 0.5, 2, i % 3 ? B.gold : B.orange, 40);
      }
    } else if (e.type === 'golden') {
      this.tell({ text: 'DOUBLE UP!', sub: 'THE NEXT GOAL COUNTS DOUBLE', kit: null, flame: false, big: true });
      show.punch(0.08);
      for (const r of [40, 80]) show.ring(e.x, e.y, r, C.gold);
      fx.confetti(e.x, e.y, [C.gold, B.sun, C.white]);
    } else if (e.type === 'crack') {
      if (e.power < 0.3) return fx.spray(e.x, e.y, 0, 0, 5);
      this.shake = 7;
      fx.spray(e.x, e.y, 0, 0, 26);
    } else if (e.type === 'dog') {
      if (e.power === 1) this.tell({ text: 'LOOSE DOG!', sub: 'HE WANTS THE PUCK. GO AND CATCH HIM', kit: null, flame: false, big: false });
      else if (e.power > 0.6) {
        show.word('dog', e.x, e.y, SPLASH.dog);
        fx.spray(e.x, e.y, 0, 0, 10);
      }
    } else if (e.type === 'squall') {
      this.tell({ text: 'SNOW SQUALL!', sub: `THE PUCK IS SLOW, AND BLOWING ${w.squall.way > 0 ? 'RIGHT' : 'LEFT'}`, kit: null, flame: false, big: false });
    } else if (e.type === 'splat') {
      const n = Math.round(e.power * 22);
      for (let i = 0; i < n; i++) fx.add(e.x, e.y, 3, Math.cos(i * 2.4) * (30 + (i % 4) * 25), Math.sin(i * 2.4) * (30 + (i % 4) * 25), 40 + (i % 5) * 16, 0.4, 1.1, i % 3 ? SPLASH.slime : C.white, 240);
      if (e.power < 1) return;
      show.word('splat', e.x, e.y, SPLASH.octopus);
      show.ring(e.x, e.y, 34, B.blush);
    } else if (e.type === 'glass') {
      this.shake = 9;
      show.word('glass', e.x, e.y, C.blue, 3);
      show.punch(0.12);
      // Most of it comes back over the boards.
      const [dx, dy] = [CENTER_X - e.x, clamp(CENTER_Y - e.y, -120, 120)];
      const far = Math.hypot(dx, dy) || 1;
      for (let i = 0; i < 70; i++) {
        const v = 20 + Math.random() * 130;
        fx.add(e.x - (dx / far) * 18 + (Math.random() - 0.5) * 26, e.y - (dy / far) * 18 + (Math.random() - 0.5) * 26, 26 + Math.random() * 24, (dx / far) * v + (Math.random() - 0.5) * 110, (dy / far) * v + (Math.random() - 0.5) * 110,
          40 + Math.random() * 90, 0.7 + Math.random() * 0.7, 0.8 + Math.random() * 1.3, i % 3 ? SPLASH.water : C.white, 240);
      }
    } else if (e.type === 'swept') {
      fx.spray(e.x, e.y, 0, 0, 22);
      show.ring(e.x, e.y, 44, e.power === 1 ? C.gold : C.white);
    } else if (e.type === 'honk') show.word('honk', e.x, e.y, C.red);
  }

  /** News for the top of the screen, once there is a moment for it. */
  private bulletin: { text: string; sub: string; kit: Kit | null; flame: boolean; big: boolean } | null = null;
  private newsAge = 0;
  private tell(news: NonNullable<Renderer['bulletin']>): void {
    this.bulletin = news;
    this.newsAge = 0;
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
    this.sooner.length = 0;
    const { view } = this;
    const puck = film ? w.puck : mix(this.prevPuck, w.puck, blend);
    this.taps = [];
    // The crowd stays lively behind the first screens.
    this.clock += o.screen === 'start' || o.screen === 'loading' || o.scene ? real : dt;
    this.menuClock += real;
    this.realTime = dt > 0 ? real : 0;
    const scene = o.scene ?? o.shot?.scene ?? null;
    const over = o.screen === 'over' || o.screen === 'prize' || !!scene;
    this.show.calm = this.calm.matches;
    if (o.screen !== this.screen) [this.screen, this.screenAge] = [o.screen, 0];
    this.main = o.menu?.main ?? -1;
    this.resting = !o.menu?.aimed;
    this.yields = !!o.menu?.aimed && o.menu.index !== this.main && !isCard(o, o.menu.index);
    if (this.resting && o.menu?.index === this.main) this.lit.key = '';
    this.screenAge += real;
    if (!film) {
      if (w.phase !== this.phase) {
        const first = this.phase === '';
        // However the celebration ends, the ice is clear for what comes next.
        if (this.phase === 'goal') this.show.sweep();
        [this.phase, this.phaseAge] = [w.phase, 0];
        if (w.phase === 'lineup') {
          this.show.clear();
          this.touches.tidy(!first && !m?.duel);
        } else if (w.phase === 'break' && !m?.flood) this.touches.thirst();
        else this.touches.drink = null;
      }
      this.phaseAge += dt;
    }
    if (over && !scene && this.party && !this.calm.matches && Math.random() < real * 34) {
      const kit = this.kits[this.scored];
      this.effects.shower(CENTER_X + (this.aside ? 10 : -20), CENTER_Y, paperFor(kit));
    }
    this.effects.update(over ? real : dt);
    this.show.update(over ? real : dt, this.effects);
    this.show.burn(w, puck, dt, this.effects);
    this.touches.update(dt);
    this.cam.zoom = film || menus ? 0 : this.show.zoom;
    this.shake = Math.max(0, this.shake - dt * 18);
    this.pulledFor = Math.max(0, this.pulledFor - dt);
    const { gust } = this.stage;
    [gust.thick, gust.way] = [this.place === 'classic' ? w.squall.thick : 0, w.squall.way];
    gust.blown += dt * (this.calm.matches ? 14 : 240);
    this.stage.dogOut = w.dog.way !== 'home' && !film;
    this.stage.smash(w.panes);
    this.stage.relieve(m && w.skaters.length > 6 ? m.empty : -1);
    this.goalFlash = Math.max(0, this.goalFlash - (scene ? real : dt) * 1.6);
    this.cheer = Math.max(0, this.cheer - (scene ? real : dt));

    const spots = film ? w.skaters : w.skaters.map((s, i) => mix(this.prevSkaters[i] ?? s, s, blend));
    const guards = film ? w.goalies : w.goalies.map((q, i) => mix(this.prevGoalies[i]!, q, blend));
    const aiming = film || scene || w.phase !== 'play' || m?.duel || o.shot ? -1 : w.skaters.findIndex((s) => s.aim > PASS.tap);
    this.passing = aiming >= 0 && w.puck.owner === aiming ? aimed(w, aiming) : null;
    if (scene) {
      this.ceremony.look(scene, this.calm.matches, this.aside);
      if (scene.mine && scene.kind !== 'lift' || scene.age > LIFTED && scene.mine) this.cheer = Math.max(this.cheer, 0.6);
    } else if (film) {
      this.front = (w.score[0] + w.score[1]) % 2 === 1;
      this.follow(w, film.side, film.scorer, puck, passed);
    } else this.direct(w, m, puck, spots, dt, o, real);
    if (m) {
      const { tally } = this.stage;
      tally.score = w.score;
      tally.period = m.duel ? (m.duel.award ? 'SHOT' : 'SHOTS') : periodName(m.period);
      tally.clock = clockText(m.clock);
      // It takes turns with the score, slowly enough for anybody.
      tally.goal = this.cheer > 0 && !scene && Math.floor(this.clock * 1.5) % 2 === 0;
    }
    this.stage.begin(this.clock, this.cheer);
    this.stage.calm = this.calm.matches;
    this.stage.puckAt[0] = puck.x;
    this.stage.puckAt[1] = puck.y;
    if (scene) this.ceremony.act(scene, real, this.kits, this.calm.matches);
    else if (m?.flood) drawFlood(this.stage, m.flood, blend, this.clock, this.calm.matches);
    // Nobody misses them behind the how-to-play, and they may still be getting dressed.
    else if (o.screen !== 'loading' || (this.stage.hurry() && this.stage.posed)) this.addPlayers(w, m, puck, spots, guards, film ? w.ref : mix(this.prevRef, w.ref, blend), dt, o);
    const seen = [puck, spots[m ? Math.max(0, m.control[0]) : 0]!];
    // The same goes for where a pass is being aimed.
    if (this.passing) seen.push(...this.passing.banks.map((n) => this.passing!.spots[n]!), this.passing.spots.at(this.passing.meet)!);
    this.fadeBoard(seen, !!m?.fight, dt);
    this.show.lay(this.stage.bits, film || over || m?.fight ? [] : w.skaters, !!film);
    this.effects.draw(this.stage.bits, this.stage.papers);
    // The teams and their jerseys fill the whole screen, so there is no rink to see behind them.
    const parade = o.shot?.kind === 'teams' || o.shot?.kind === 'jerseys';
    const skip = !!o.shot && this.between;
    this.stage.eased = !!o.shot && this.easy && !skip;
    // The loading screen has time for a third of every frame, and for most of it once it is only waiting. One kind of work at a time.
    const spend = o.screen !== 'loading' ? 0 : o.loaded < 1 ? clamp(real * 300, 4, 16) : clamp(real * 700, 11, 50);
    const turn = spend > 0 && m !== null && !this.rehearsed && (this.turns = !this.turns);
    this.stage.spend = turn ? 0.01 : spend;
    if (turn) this.rehearse(w, m, o, touch, performance.now() + spend);
    // The first picture of the rink takes the longest by far, so it is taken while the card in front of it holds still.
    const early = o.credit !== null && o.credit < ROLL;
    const first = early && !this.warmed && o.credit! >= STILL;
    this.warmed ||= first;
    if (first) this.shoot(this.cam, view);
    else if (this.covered(o) || (skip && !this.busy)) this.stage.work(false);
    else if (!parade && !skip) this.shoot(this.cam, view);
    this.stage.eased = this.busy = false;
    this.skipped = skip;

    g.clearRect(0, 0, layout.width, layout.height);
    if (!menus && !film && o.screen === 'play' && this.stage.fancy) this.drawInset(w, m, spots, puck);
    setTall(this.tall);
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
      g.fillStyle = gleam((this.goalFlash - 0.75) * 2);
      g.fillRect(view.x, view.y, view.w, view.h);
    }
    // What is in front of it is painted for the first time then too, under the card.
    if (first) {
      wordmark(this.nameWide);
      this.drawStartBar(o);
      this.startSound(o);
    }
    if (o.credit !== null) drawCredit(g, layout.width, layout.height, o.credit, this.calm.matches);
    if (early) return setTall(false);
    if (o.screen === 'start') this.drawStart(o);
    // The highlights change behind whatever there is to press.
    if (o.shot) this.drawWipe(real);
    if (o.screen === 'start') {
      this.drawStartBar(o);
      this.startSound(o);
    }
    this.drawInterface(w, m, o);
    if (o.screen === 'play' && layout.pads) this.drawPads(w, m, touch);
    if (o.screen !== 'paused' && !o.shot) this.drawWipe(real);
    setTall(false);
  }

  /** To the replay, or back to the match. */
  private cutTo(film: Replay | null): void {
    this.film = film;
    this.popped = false;
    this.cheer = this.goalFlash = this.shake = 0;
    this.touches.tidy();
    this.show.sweep();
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
    this.touches.pop(p.x, p.y, p.z);
    if (film.world.tally[film.scorer] === 3) this.show.hatTrick(this.kits[film.side]!, true);
    this.effects.confetti(p.x, p.y, paperFor(this.kits[this.scored]!));
    if (!this.calm.matches) this.effects.rafters(p.y, paperFor(this.kits[this.scored]!));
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
          g.fillStyle = (x * 7 + y * 3) % 5 ? ((x + y) % 2 ? C.ice : C.frost) : C.white;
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

  /** A phone on its side, where every bit of ice counts. */
  private get small(): boolean {
    return !this.layout.upright && this.layout.pads !== null;
  }

  /** Where the score box floats: always the top left corner. */
  private get boardAt(): Rect {
    const { inset } = this.layout;
    return { x: 12 + inset.left, y: 12 + inset.top, w: BOX.w - (this.small ? BOX.mark : 0), h: BOX.h };
  }

  private fadeBoard(play: readonly Spot[], fight: boolean, dt: number): void {
    const r = this.boardAt;
    const under = !fight && play.some((p) => {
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
    const calling = !!this.called(w, m);
    if (calling !== this.calling) cam.cut();
    this.calling = calling;
    if (phase === 'lineup' && phase !== this.lastPhase) {
      cam.cut();
      // The ice is cleaned between periods.
      if (this.lastPhase === 'break') this.stage.resurface();
    }
    this.lastPhase = phase;
    if (m?.flood) {
      if (!this.flooding) cam.cut();
      this.flooding = true;
      return cam.track(m.flood.x, m.flood.y + m.flood.vy * 0.2, 4, dt);
    }
    this.flooding = false;
    const rattle = this.calm.matches || o.screen === 'paused' ? 0 : this.shake * (m?.fight ? 0.25 : 0.5);
    const [dx, dy] = [(Math.random() * 2 - 1) * rattle, (Math.random() * 2 - 1) * rattle];
    if (m?.fight) {
      const at = this.ring(w, m.fight.who);
      const intro = m.fight.stage === 'intro' ? m.fight.time * 8 : 0;
      const tall = this.fightTall + intro;
      cam.closeup({ x: at.x + m.fight.bar * 5, y: at.y, z: 21, tall, pitch: 0.16, yaw: Math.sin(this.clock * 0.9) * 0.12 }, dx, dy);
      return;
    }
    if (calling) {
      // Television goes straight to the referee.
      const at = this.ring(w, [m!.foul!.by, m!.foul!.by]);
      const age = PENALTY.stop - w.phaseTime;
      const still = this.calm.matches ? 1 : 0;
      cam.closeup({ x: at.x + 5, y: at.y, z: 22, tall: this.fightTall + 5 - age * 2 * (1 - still), pitch: 0.12, yaw: -0.1 + age * 0.05 * (1 - still) }, 0, 0);
      return;
    }
    if (o.shot && (o.shot.kind !== 'open' || o.shot.by >= 0)) return this.aimShot(o.shot, w, puck, spots, dt, real, dx, dy);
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
    if (m && phase === 'over' && (o.screen === 'over' || o.screen === 'prize')) {
      const yaw = Math.sin(this.menuClock * 0.4) * 0.12;
      if (this.beside) cam.closeup({ x: CENTER_X + 24, y: CENTER_Y, z: 25, tall: 54, pitch: 0.2, yaw }, 0, 0);
      else {
        // Far enough back to fit all three across, and aimed low to leave them at the top.
        const tall = Math.max(116, ((o.cup ? 84 : 104) * cam.height) / cam.width);
        cam.closeup({ x: CENTER_X - 20, y: CENTER_Y, z: 27 - tall * 0.37, tall, pitch: 0.3, yaw }, 0, 0);
      }
      return;
    }
    if (m?.duel) return this.followDuel(m.duel, w, puck, dt, dx, dy);
    const me = spots[m ? Math.max(0, m.control[0]) : 0]!;
    // With one person, keep them in mind. With two, the puck is the only fair target.
    const share = (people[0] && people[1]) || !people[0] ? 0 : 0.25;
    const lead = clamp(w.puck.vy * 0.22, -50, 50);
    let aim = cam.within(puck.y + (me.y - puck.y) * share + lead);
    // Closing in on the far net, show what there is to shoot at.
    const line = goalLineY(1);
    const near = clamp((360 - (puck.y - line)) / 120, 0, 1);
    if (near > 0) {
      const [low, high] = cam.between(line, GOALIE_TALL, this.clearTop(false), puck.y + STICK, this.clearLow());
      aim += (Math.max(Math.min(aim, high), Math.min(aim, low)) - aim) * near;
    }
    const across = puck.x + (me.x - puck.x) * share;
    const path = this.passing;
    if (!path) {
      this.leaning += (0 - this.leaning) * (1 - Math.exp(-4 * dt));
      cam.zoom += this.leaning;
      return cam.track(across, aim, 4.5, dt, dx, dy, true);
    }
    // Somebody is aiming a pass: lean over, and back a little, to see where it would end up.
    const last = path.meet >= 0 ? path.meet : path.spots.length - 1;
    let [far, close, side] = [puck.y, puck.y, puck.x];
    for (let i = 0; i <= last; i += 2) {
      const spot = path.spots[i]!;
      far = Math.min(far, spot.y);
      close = Math.max(close, spot.y);
      if (Math.abs(spot.x - puck.x) > Math.abs(side - puck.x)) side = spot.x;
    }
    const [top, low] = [this.clearTop(false), this.clearLow()];
    const room = cam.fitting(far - 12, STICK, top, close + 12, low);
    const want = clamp(room, this.layout.upright ? -0.34 : -0.2, 0);
    this.leaning += (want - this.leaning) * (1 - Math.exp(-5 * dt));
    cam.zoom += this.leaning;
    const [from, to] = cam.between(far - 12, STICK, top, close + 12, low, this.leaning);
    // If there is no room for all of it, whoever is passing stays in.
    const [a, b] = cam.between(puck.y - 12, STICK, top, puck.y + 12, low, this.leaning);
    const best = from <= to ? clamp(aim, from, to) : (from + to) / 2;
    cam.track(cam.across(puck.x, side, this.leaning), cam.within(clamp(best, a, Math.max(a, b)), this.leaning), 5, dt, dx, dy, true);
  }
  /** Where the pass being aimed would go, and how far back the camera has leaned for it. */
  private passing: Trace | null = null;
  private leaning = 0;

  /** How far up the picture, from -1 to 1, a goalie in the far net can be without the score box in the way. */
  private clearTop(duel: boolean): number {
    const { layout, boardAt: r } = this;
    const mid = layout.view.x + layout.view.w / 2;
    const covered = r.x + r.w > mid - 50 ? r.y + r.h + (duel ? 29 : 6) - layout.view.y : 10;
    return 1 - (2 * covered) / layout.view.h;
  }

  /** How far down it somebody can be and still have room for the number and the hint under them. */
  private clearLow(): number {
    return -1 + (2 * 60) / this.layout.view.h;
  }

  private flooding = false;

  /**
   * A shootout: the usual view, but with both the shooter and the goalie in it,
   * clear of the score box, and closing in on them as they meet.
   */
  private followDuel(d: Duel, w: World, puck: Spot, dt: number, dx: number, dy: number): void {
    const { cam } = this;
    const net: Side = d.side === 0 ? 1 : 0;
    const line = goalLineY(net);
    const depth = Math.max(0, (puck.y - line) * outward(net));
    const near = 1 - clamp((depth - 60) / 300, 0, 1);
    const [far, close] = net === 1 ? [line, Math.max(puck.y + STICK, line + 24)] : [Math.min(puck.y, line - 24), line];
    const [top, low] = [this.clearTop(true), this.clearLow()];
    const room = cam.fitting(far, GOALIE_TALL, top, close, low);
    const want = Math.max(FURTHEST[this.layout.upright ? 1 : 0], Math.min(0.1 + near * near * 0.26, room));
    // Drifts in and out, whatever the puck does, but is there when it starts.
    this.closing += (want - this.closing) * (w.phase === 'lineup' ? 1 : 1 - Math.exp(-3.5 * dt));
    cam.zoom += this.closing;
    const [from, to] = cam.between(far, GOALIE_TALL, top, close, low, this.closing);
    // With no room for both, the one who is skating comes first.
    const keep = (y: number) => net === 1 ? Math.max(from, Math.min(to, y)) : Math.min(to, Math.max(from, y));
    cam.track(puck.x, keep(cam.within(line + outward(net) * Math.max(20, depth * 0.8 - 40), this.closing)), 6, dt, dx, dy, true);
  }
  private closing = 0;

  /** The highlight cameras: the replay ones at the net, one circling a hit, and the one people play with. */
  private aimShot(shot: Shot, w: World, puck: Spot, spots: readonly Spot[], dt: number, real: number, dx: number, dy: number): void {
    const { cam, aimed } = this;
    if (shot.kind === 'teams' || shot.kind === 'jerseys') return;
    if (shot.kind === 'open') {
      // From beside the rink, going along with whoever has the puck, and low enough to leave the top for the title.
      this.front = true;
      const net: Side = shot.side === 0 ? 1 : 0;
      const line = goalLineY(net);
      const away = clamp((puck.y - line) * outward(net), 0, 400);
      const wide = Math.max(1, (0.95 * cam.height) / cam.width);
      // Close to the net, both it and the shooter are in the picture.
      const to = { x: CENTER_X + (puck.x - CENTER_X) * 0.6, y: puck.y - outward(net) * Math.min(away * 0.42, 34), tall: 72 * wide };
      if (!aimed.tall) this.swing = spots[shot.by]!.x > CENTER_X ? 1.02 : -1.02;
      const yaw = net === 1 ? this.swing : Math.PI - this.swing;
      // The menu stands in front of the left half, so the play moves over.
      const over = this.screen === 'start' || this.layout.upright ? 0 : to.tall * (cam.width / cam.height) * 0.22;
      to.x -= Math.cos(yaw) * over;
      to.y -= Math.sin(yaw) * over;
      if (!aimed.tall) Object.assign(aimed, to);
      const ease = 1 - Math.exp(-5 * real);
      for (const k of ['x', 'y', 'tall'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
      return cam.near({ x: aimed.x, y: aimed.y, z: 12 + aimed.tall * 0.3, tall: aimed.tall, pitch: 0.2, yaw }, dx, dy);
    }
    if (shot.kind === 'rush') return cam.track(puck.x, puck.y + clamp(w.puck.vy * 0.22, -50, 50), 4.5, dt, dx, dy);
    if (shot.kind === 'pond' || shot.kind === 'classic' || shot.kind === 'backyard') {
      // Low and wide, looking up the ice, so there is plenty to see behind the play.
      this.front = true;
      const wide = clamp(1.4 / (cam.width / cam.height), 1, 1.9);
      const to = { x: CENTER_X + (puck.x - CENTER_X) * 0.55, y: puck.y - 26, tall: 128 * wide };
      if (!aimed.tall) Object.assign(aimed, to);
      const ease = 1 - Math.exp(-3 * dt);
      for (const k of ['x', 'y'] as const) aimed[k] += (to[k] - aimed[k]) * ease;
      // There is a skyline to fit in at the stadium.
      const sky = shot.kind === 'classic';
      return cam.closeup({ x: aimed.x, y: aimed.y, z: sky ? 46 : 34, tall: (sky ? 1.3 : 1) * aimed.tall - shot.age * 4, pitch: sky ? 0.12 : 0.2, yaw: (shot.count % 2 ? 1 : -1) * (0.3 - shot.age * 0.07) }, dx, dy);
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

  /** Whether a banner has room next to the cup. It only needs a narrow strip. */
  private get aside(): boolean {
    return this.layout.width > 540 && !this.layout.upright;
  }

  /** The small framed close-up: the two centres before a face-off, or the scorer. */
  private drawInset(w: World, m: Match | null, spots: readonly Spot[], puck: Spot): void {
    // On a slow phone they may still be getting dressed, and nobody misses a close-up.
    if (!this.stage.hurry() || !this.stage.posed) return;
    const { closeCam } = this;
    const r = this.inset;
    let name = '';
    if (m && !m.duel && (w.phase === 'lineup' || w.phase === 'drop')) {
      const push = Math.min(1, w.phaseTime / 2) * 4;
      const sent = boxed(w);
      if (sent && sent.out > PENALTY.time - 0.1 && sent.x > RINK.width && w.phase === 'lineup') {
        // Somebody has just been shown to their seat.
        closeCam.near({ x: RINK.width + 31, y: sent.y, z: 15, tall: 33 - push, pitch: 0.5, yaw: 1.15 });
        name = 'PENALTY BOX';
      } else {
        closeCam.near({ x: CENTER_X, y: CENTER_Y, z: 20, tall: 35 - push, pitch: 0.42, yaw: 0.75 });
        name = 'FACE OFF';
      }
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
    } else if (w.phase === 'break' && this.touches.drink && this.phaseAge > 0.2) {
      const q = w.goalies[this.touches.drink.side];
      closeCam.near({ x: q.x, y: q.y, z: 31, tall: 36, pitch: 0.14, yaw: (q.side ? 0 : Math.PI) + 0.3 });
      name = this.kits[q.side].players[3];
    } else return;
    this.shoot(closeCam, r);
    this.bevel(r);
    this.nameInset(name);
  }

  private nameInset(name: string): void {
    const { g, inset: r } = this;
    slab(g, r.x - 3, r.y + r.h - 13, textWidth(name) + 24, 15, B.navy, B.red);
    drawText(g, name, r.x + 13, r.y + r.h - 9, C.white);
  }

  /** How much of the height of the picture a fight fills. Upright screens have to stand further back. */
  private get fightTall(): number {
    return Math.max(38, (44 * this.cam.height) / this.cam.width);
  }

  /** Where a fight takes place: between the two, but with room for the camera in front of the net and the goalie. */
  private ring(w: World, who: readonly [number, number]): Spot {
    // It starts from a little further back.
    const room = 40 * bulk + (this.fightTall + 12) / LENS;
    const [a, b] = [w.skaters[who[0]]!, w.skaters[who[1]]!];
    return { x: clamp((a.x + b.x) / 2, 90, CENTER_X * 2 - 90), y: clamp((a.y + b.y) / 2, 120, goalLineY(0) - room) };
  }

  /** The penalty being explained, once the picture has cut to the referee. */
  private called(w: World, m: Match | null): Foul | null {
    return w.phase === 'whistle' && m && w.phaseTime < PENALTY.stop - 0.6 ? m.foul : null;
  }
  private calling = false;

  /** Everybody on the ice, the puck, and the marks under them. */
  private addPlayers(w: World, m: Match | null, puck: Spot, spots: readonly Spot[], guards: readonly Spot[], referee: Spot, dt: number, o: Overlay): void {
    const { stage } = this;
    const { figures, marks, bits } = stage;
    const control = this.film ? [-1, -1] : m ? m.control : [0, -1];
    this.touches.draw(this.clock);
    const f = m?.fight ?? null;
    const call = this.called(w, m);
    const at = f ? this.ring(w, f.who) : call ? this.ring(w, [call.by, call.by]) : null;
    const ending = w.phase === 'over' && (o.screen === 'over' || o.screen === 'prize');
    w.skaters.forEach((s, i) => {
      const p = spots[i]!;
      // The left wings would stand in front of the opening picture.
      if ((o.shot ? o.shot.kind === 'open' && o.shot.by < 0 : o.screen === 'start') && slotOf(i) === 1) return;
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
      // In a fight, the fighters are drawn apart, and nobody blocks the view. The same goes for a penalty.
      if (at && ((f ? f.who.includes(i) : i === call!.by) || (p.y > at.y - 12 && Math.abs(p.x - at.x) < 70))) return;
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
      if (s.out > 0 && s.x > RINK.width) stage.add(figures.sulking, s.side, slot, RINK.width + 33, p.y, 0, Math.PI, { size: BODY, mood: Mood.Grit, hand, onIce: false });
      else if (!this.film && !at && this.touches.stickless(i, s, w)) this.touches.drawBare(s, slot, x, y, look, this.strides[i] ?? 0, hand);
      else stage.add(figures.skater(pose, gait), s.side, slot, x, y, 0, look, { leanX: upright ? lean.x : 0, leanY: upright ? lean.y : 0, size: (at ? BODY : BODY * bulk) * ROLES[slot]!.size, mood, hand });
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
      if (control[s.side] === i && active(s) && !this.menus && !at) {
        marks.star(x, y, 19 * bulk, s.burstWait > 0 ? GREY : unit(s.side ? C.two : C.one));
        if (s.charge > SHOT.tapTime) this.markAim(s, puck, this.aim[s.side]!);
        else if (this.passing && w.puck.owner === i) this.markPass(this.passing, spots);
      }
    });
    // Nothing else is in that picture, not even the puck.
    if (ending) return;
    w.goalies.forEach((q, i) => {
      const p = guards[i]!;
      const [angle, pose] = this.goaliePose(w, q, p, puck);
      stage.add(figures.goalie(pose), q.side, 3, p.x, p.y, 0, angle, { size: at ? BODY : BODY * bulk, onIce: p.x > 0 });
      if (m?.duel && m.people[q.side] && m.duel.side !== q.side && !this.menus && !this.film) marks.star(p.x, p.y, 21 * bulk, unit(q.side ? C.two : C.one));
    });
    if (call && at) return this.addCall(call, w, at);
    if (w.ref.on) this.addReferee(w, f, at, referee, dt);
    if (f && at) this.addFight(f, at);
    else if (w.puck.z < 60) {
      // Before a face-off it is in the referee's hand.
      const high = w.ref.on && w.ref.call === Call.Drop ? Math.min(w.puck.z, (HELD[2] - 1.6) * BODY * bulk) : w.puck.z;
      // Marked until it is in the net, when the goal counts double.
      const double = w.golden || (w.goal.worth > 1 && (w.phase === 'goal' || !!this.film));
      stage.add(figures.puck, 0, 0, puck.x, puck.y, high, 0, { size: BODY * bulk * (double ? 1.25 : 1) });
      if (double && !ending) glow(stage, puck.x, puck.y, w.puck.z, this.clock, this.calm.matches);
    }
    if (!f) drawSurprises(stage, w, this.clock, this.calm.matches, !!this.film);
    this.billow(puck, w.puck.z, dt);
    const lamp = stage.lamp;
    lamp[3] = 0;
    const { full } = PLACES[this.place];
    if (dt > 0 && full && !this.calm.matches && Math.random() < (this.cheer > 0 ? 0.5 : w.phase === 'lineup' || w.phase === 'drop' ? 0.2 : 0.02)) {
      // Camera flashes in the crowd.
      this.effects.add(...(this.place === 'classic' ? classicSeat() : anySeat()), 0, 0, 0, 0.09, 2.2, C.white);
    }
    if (this.cheer > 0 && this.place === 'classic' && dt > 0 && !this.calm.matches) this.fireworks(dt);
    if (this.cheer > 0 && full && o.screen !== 'paused') {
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

  /** Over the open end of the stadium, and in fountains from the corners of the rink. */
  private fireworks(dt: number): void {
    const colours = [this.kits[this.scored]!.trim, C.white, C.gold];
    if ((this.fuse -= dt) <= 0) {
      this.fuse = 0.28 + Math.random() * 0.3;
      this.effects.burst(CENTER_X + (Math.random() - 0.5) * 620, -380, 370 + Math.random() * 100, colours, 2.4);
    }
    for (const x of [-30, RINK.width + 30]) for (const y of [120, RINK.height - 120]) {
      if (Math.random() < dt * 40) this.effects.spark(x, y, 12, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 190 + Math.random() * 120, 0.9, 0.7, colours[Math.floor(Math.random() * colours.length)]!);
    }
  }
  private fuse = 0;

  /** The netting stretches when a puck goes in, and swings a little before it settles. */
  private billow(puck: Spot, z: number, dt: number): void {
    const side: Side = puck.y > CENTER_Y ? 0 : 1;
    const back = (goalLineY(side) - puck.y) * outward(side);
    const { at, push } = this.stage.bulge;
    const inside = back > 1 && back < NET.depth + 6 && Math.abs(puck.x - CENTER_X) < NET.halfWidth;
    this.netted = inside ? this.netted + dt : 0;
    const swing = inside ? Math.exp(-this.netted * 3.2) * Math.cos(this.netted * 13) * 5 * bulk : 0;
    Object.assign(at, [puck.x, goalLineY(side) - outward(side) * NET.depth, Math.max(5, z + 4)]);
    push[0] = 0;
    push[1] = -outward(side) * swing;
    push[2] = Math.abs(swing) * 0.25;
  }
  private netted = 0;

  /** The referee, wherever they are, and whatever they are signalling. */
  private addReferee(w: World, f: Fight | null, ring: Spot | null, at: Spot, dt: number): void {
    const { stage } = this;
    const { referee } = stage.figures;
    const r = w.ref;
    if (f && ring) {
      // Behind the fighters, watching, until there is a winner.
      const done = f.stage === 'done';
      const way = Math.sin(this.clock * 0.7);
      stage.add(referee.duties[done ? Duty.Wide : Duty.Watch]!, 2, REFEREE.who, ring.x + (done ? 0 : way * 7), ring.y - 30, 0, Math.PI / 2 - way * 0.2, { mood: done ? Mood.Shout : Mood.Grit });
      return;
    }
    const speed = Math.hypot(r.vx, r.vy);
    const back = speed > 1 && r.vx * Math.cos(r.facing) + r.vy * Math.sin(r.facing) < 0;
    this.refStride = (this.refStride + dt * (0.45 + speed * 0.0062)) % 1;
    const { duties, ahead, back: behind } = referee;
    const t = this.refStride;
    const shape = r.z > 1 ? duties[Duty.Hop]!
      : r.call === Call.Drop ? duties[w.phase === 'lineup' ? Duty.Drop : Duty.Open]!
        : r.call === Call.Goal ? duties[Duty.Point]!
          // Swept out, across, and out again.
          : r.call === Call.Safe ? duties[r.time % 0.56 < 0.36 ? Duty.Wide : Duty.Cross]!
            : r.call === Call.Arm ? duties[Duty.Arm]!
              : speed < 22 ? duties[Duty.Watch]!
                : back ? behind[Math.floor(t * behind.length)]! : ahead[Math.floor(t * ahead.length)]!;
    stage.add(shape, 2, REFEREE.who, at.x, at.y, r.z, r.facing, { size: BODY * bulk, mood: r.call === Call.Drop ? Mood.Grit : Mood.Calm });
  }
  private refStride = 0;

  /** The referee facing the camera to say what it was for, and whoever did it not looking at anybody. */
  private addCall(call: Foul, w: World, at: Spot): void {
    const { stage } = this;
    const { duties } = stage.figures.referee;
    const t = PENALTY.stop - 0.6 - w.phaseTime;
    const beat = this.calm.matches ? 0 : Math.floor(t * 4.4) % 2;
    const duty = t > 1.7 ? Duty.Send : call.kind === 'tripping' ? (beat ? Duty.Chop : Duty.Chopped) : call.kind === 'boarding' ? (beat ? Duty.Fist : Duty.Pound) : Duty.Block;
    // Pointing across the picture, over to the box.
    const angle = duty === Duty.Send ? 0.5 : duty === Duty.Chop || duty === Duty.Chopped ? Math.PI / 2 - 0.5 : Math.PI / 2;
    stage.add(duties[duty]!, 2, REFEREE.who, at.x - 7, at.y + 2, 0, angle, { mood: Mood.Grit });
    const { side } = w.skaters[call.by]!;
    const slot = slotOf(call.by);
    stage.add(stage.figures.skater(Pose.Slump), side, slot, at.x + 21, at.y - 7, 0, Math.PI / 2 + 0.35, { size: BODY * ROLES[slot]!.size, mood: Mood.Hurt, hand: handOf(this.kits[side], slot) });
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
    if (w.phase === 'dead' || w.phase === 'whistle') return speed < 70 ? Pose.Slump : Pose.Glide;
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
    if (this.touches.drink?.side === q.side && !this.film && !q.gone) return [q.side ? Math.PI / 2 : -Math.PI / 2, Save.Drink];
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

  /** Where a pass that is being aimed would go: dashes off every board on the way, to whoever would get it. */
  private markPass(path: Trace, spots: readonly Spot[]): void {
    const { marks } = this.stage;
    const last = path.meet >= 0 ? path.meet : path.spots.length - 1;
    const [gap, long, thick] = [13 * bulk, 3.6 * bulk, 1.25 * bulk];
    // The dashes run along it, towards where it is going.
    let next = 11 * bulk + (this.calm.matches ? 0 : (this.clock * 46) % gap);
    let gone = 0;
    const dash = (x: number, y: number, turn: number, alpha: number, size = long) => {
      marks.tile(x, y, size + 1.1, thick + 1.1, turn, NIGHT, alpha);
      marks.tile(x, y, size, thick, turn, TRACER, alpha, 0.7);
    };
    for (let n = 1; n <= last; n++) {
      const [a, b] = [path.spots[n - 1]!, path.spots[n]!];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const far = Math.hypot(dx, dy);
      for (; next <= gone + far; next += gap) {
        const t = (next - gone) / far;
        // With nobody at the end of it, it fades away.
        dash(a.x + dx * t, a.y + dy * t, Math.atan2(dy, dx), path.mate < 0 && path.net < 0 ? clamp(2.4 - (n / last) * 2, 0.3, 1) : 1);
      }
      gone += far;
      if (path.banks.includes(n)) {
        marks.disc(b.x, b.y, 8 * bulk, NIGHT, 1, 0.8);
        marks.disc(b.x, b.y, 5.4 * bulk, TRACER, 1, 0.9);
      }
    }
    const beat = this.calm.matches ? 0 : Math.sin(this.clock * 9) * 1.4;
    const end = path.spots[last]!;
    const mate = spots[path.mate];
    if (mate) {
      marks.ring(mate.x, mate.y, (18.5 + beat) * bulk, NIGHT, 1);
      marks.ring(mate.x, mate.y, (17 + beat) * bulk, TRACER, 1);
    }
    // The point of an arrow.
    const from = path.spots[Math.max(0, last - 2)]!;
    const turn = Math.atan2(end.y - from.y, end.x - from.x);
    for (const way of [1, -1]) {
      const a = turn + way * 2.5;
      dash(end.x + Math.cos(a) * long * 1.3, end.y + Math.sin(a) * long * 1.3, a, 1, long * 1.5);
    }
  }

  /** Where a point on the rink is on the screen, in game pixels. */
  private onScreen(x: number, y: number, z: number): [number, number] {
    this.cam.project(x, y, z, this.spot);
    const { pic } = this;
    return [pic.x + ((this.spot[0] + 1) / 2) * pic.w, pic.y + ((1 - this.spot[1]) / 2) * pic.h];
  }
  private readonly spot: [number, number] = [0, 0];

  /** Arrows, power bars and tips that belong to a player but are always readable. */
  /** How far down the screen the numbers under a line-up go, or 0. */
  private numbered = 0;
  private drawTags(w: World, m: Match | null, spots: readonly Spot[], o: Overlay): void {
    this.numbered = 0;
    if (w.phase === 'goal' || w.phase === 'break' || w.phase === 'whistle' || w.phase === 'over') return;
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
      if (w.hot === i && s.out <= 0 && s.mad <= 0 && o.screen === 'play') {
        const [x, y] = this.onScreen(spots[i]!.x, spots[i]!.y, 46 * BODY * bulk);
        flame(this.g, Math.round(x) - 6, Math.round(y) - 22, 2, this.calm.matches ? 0 : Math.floor(this.clock * 9) % 2);
      }
      const lining = !m?.duel && m?.people[s.side] && (w.phase === 'lineup' || w.phase === 'drop');
      const mine = control[s.side] === i && active(s);
      if ((!mine && !lining) || s.out > 0 || o.screen === 'title') return;
      const at = spots[i]!;
      const [x, foot] = this.onScreen(at.x, at.y, 0);
      const y = foot + (13 * bulk * this.dot) / this.layout.scale;
      drawLabel(this.g, shirtOf(this.kits[s.side], i) + positionOf(s.side, i), x, y, s.side ? C.two : C.one, this.layout.upright ? 1 : 1.5);
      if (lining) this.numbered = Math.max(this.numbered, y + 16);
      if (!mine) return;
      this.pointer(at, s.side, m);
      // Under their number, or over their head when they are at the foot of the picture.
      const { view } = this;
      const below = y + 36 <= view.y + view.h;
      const under = below ? y + 20 : this.onScreen(at.x, at.y, 56 * BODY * bulk)[1] - 32;
      if (s.charge > SHOT.tapTime) this.power(x, under - 1, s.charge / SHOT.chargeTime);
      const tip = o.hints[s.side];
      if (tip && o.screen === 'play' && w.phase === 'play') this.hint(x, under, tip);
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
    const [x, y] = [Math.round(cx) - 20, Math.round(cy)];
    const full = amount >= 1;
    g.fillStyle = B.ink;
    g.fillRect(x - 2, y - 2, 44, 10);
    g.fillStyle = full && this.menuClock % 0.2 < 0.1 ? C.white : B.haze;
    g.fillRect(x - 1, y - 1, 42, 8);
    // Eight cells, from gold to red.
    for (let i = 0; i < 8; i++) {
      const on = amount * 8 > i;
      g.fillStyle = on ? [B.sun, B.gold, B.amber, B.flame, B.red][full ? 4 : Math.floor(i / 2)]! : B.navy;
      g.fillRect(x + i * 5, y, 4, 6);
      if (on) {
        g.fillStyle = gleam(0.45);
        g.fillRect(x + i * 5, y, 4, 1);
      }
    }
  }

  private hint(cx: number, cy: number, text: string): void {
    const { g, view } = this;
    const w = textWidth(text) + 16;
    const x = clamp(Math.round(cx - w / 2), view.x + 4, view.x + view.w - w - 4);
    const y = Math.min(Math.round(cy), view.y + view.h - 16);
    tile(g, x, y, w, 13);
    drawText(g, text, x + 9, y + 3, C.white);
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
    box(C.dark, x, y, w + 2, h + 2);
    box(color, x, y, w, h);
  }

  /** `short` fits any key into a square, for the four that skate. */
  private keycap(code: string, x: number, y: number, on: boolean, short = false): void {
    const { g } = this;
    const text = label(code, short);
    const w = short ? 15 : capWidth(code);
    const box = (color: string, dx: number, dy: number, wide: number, tall: number) => {
      g.fillStyle = color;
      g.fillRect(x + dx, y + dy, wide, tall);
    };
    const down = on ? 2 : 0;
    // A cap with sides, and a dished top.
    box(B.ink, -1, down - 1, w + 2, 19 - down);
    box(on ? C.keyDark : CAP.side, 0, down, w, 17 - down);
    box(on ? C.key : CAP.face, 0, down, w, 14);
    box(on ? CAP.heldRim : B.white, 1, down, w - 2, 12);
    box(on ? C.key : CAP.top, 2, down + 1, w - 4, 10);
    drawText(g, text, x + Math.floor((w - textWidth(text)) / 2), y + (on ? 5 : 3), on ? C.white : B.navy);
  }

  // ------------------------------------------------------------------ interface

  private drawInterface(w: World, m: Match | null, o: Overlay): void {
    const { g, layout } = this;
    if (o.screen === 'play' || o.screen === 'paused' || o.screen === 'over') {
      // The end screen has its own table of numbers.
      if (o.screen === 'paused') this.dim(0.62);
      // Behind the pause menu it would only be half a score.
      const [score, menu] = [this.boardAt, this.timeout(o)];
      if (o.screen === 'paused' && menu.x < score.x + score.w + 8 && menu.y - 20 < score.y + score.h) { /* Left out. */ }
      else if (!m) this.practiceBoard(w);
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
    if (o.screen === 'prize' && o.prize) this.drawPrize(o.prize, o);
    if (o.screen === 'keys') this.drawKeys(o);
    if (o.quiet && o.screen !== 'play' && o.screen !== 'scene') {
      const text = 'FOR SOUND, CLICK OR PRESS ANY KEY ONCE';
      const wide = textWidth(text) + 16;
      tile(g, Math.round((layout.width - wide) / 2), layout.height - 24, wide, 17);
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
    const { g } = this;
    const { score } = m.world;
    const time = clockText(m.clock);
    const hot = !isOvertime(m) && m.clock <= (m.duel ? 3 : 10) && m.world.phase === 'play' && Math.floor(this.clock * 4) % 2 === 0;
    const out = boxed(m.world);
    const owner = m.world.skaters[m.world.puck.owner];
    const scores = {
      kits: this.kits, score, shots: m.world.shots, period: m.duel && !m.duel.award ? 4 : m.period, periodName: m.duel ? (m.duel.award ? 'P/S' : 'S/O') : periodName(m.period), time, hot,
      extra: out ? { side: out.side === 0 ? 1 as const : 0 as const, time: clockText(out.out) } : null,
      note: this.note(m), puck: owner ? owner.side : -1,
      goal: m.world.phase === 'goal' && Math.floor(this.menuClock * 3) % 2 === 0 ? this.scored : -1,
      replay: this.film !== null,
    };
    const r = this.boardAt;
    g.globalAlpha = this.boardFade;
    g.fillStyle = veil(0.55);
    g.fillRect(r.x + 3, r.y + 3, r.w, r.h);
    scoreBox(g, r, scores);
    if (m.duel) this.dots(m.duel, r.x, r.y + r.h + 6, r.w);
    g.globalAlpha = 1;
  }

  /** One line about how the game is going. */
  private note(m: Match): string {
    const [home] = this.kits;
    if (isOvertime(m)) return 'OVERTIME - NEXT GOAL WINS';
    if (m.duel && isSudden(m.duel)) return 'SUDDEN DEATH';
    if (m.world.golden) return 'DOUBLE UP - NEXT GOAL X2';
    const hot = m.world.skaters[m.world.hot];
    if (hot) return `${nameOf(this.kits[hot.side], m.world.hot)} IS ON FIRE`;
    if (m.world.squall.thick > 0) return 'SNOW SQUALL';
    if (m.fresh > 0 && m.clock > MATCH.periodTime - 12) return `FRESH ICE: +${Math.round(m.fresh * 100)}% SPEED`;
    if (m.duel?.award) return 'PENALTY SHOT';
    if (m.duel) return `SHOOTOUT ${this.atRink}`;
    return this.place === 'arena' ? `${home.rink}, ${home.city}` : this.rinkName;
  }

  /** How everyone's shots have gone: a lit dot for a goal, a dark one for a miss, and a ring for whoever is up. */
  private dots(d: Duel, x: number, y: number, w: number): void {
    const { g } = this;
    if (d.award) return;
    const each = Math.floor((w - 2) / 2);
    const from = Math.max(0, Math.max(d.shots[0].length, d.shots[1].length) - (d.shots[d.side].length < d.shots[d.side === 0 ? 1 : 0].length || isSudden(d) ? 4 : 5));
    for (const side of [0, 1] as const) {
      const left = x + side * (each + 2);
      const kit = this.kits[side];
      tile(g, left, y, each - 3, 17, kit.trim);
      slab(g, left + 3, y, 25, 17, plate(kit));
      drawText(g, kit.short, left + 9, y + 5, C.white, { shadow: C.ink });
      const list = d.shots[side];
      const count = Math.max(DUEL.shots, list.length + (d.side === side && !list[list.length] && isSudden(d) ? 1 : 0));
      for (let i = Math.max(from, count - 5); i < count; i++) {
        const cx = left + 45 + (i - Math.max(from, count - 5)) * 13;
        const next = i === list.length && d.side === side;
        const dot = (r: number, color: string) => {
          g.fillStyle = color;
          g.beginPath();
          g.arc(cx, y + 8.5, r, 0, 7);
          g.fill();
        };
        dot(5, next ? C.gold : list[i] === undefined ? C.item : list[i] ? C.gold : B.wine);
        if (list[i] === undefined) dot(next ? 3 : 4, C.ink);
        else if (!list[i]) for (const [dx, dy] of [[-2, -2], [-1, -1], [0, 0], [1, 1], [2, 2], [2, -2], [1, -1], [-1, 1], [-2, 2]] as const) {
          g.fillStyle = C.white;
          g.fillRect(Math.round(cx + dx), Math.round(y + 8 + dy), 1, 1);
        }
      }
    }
  }

  private practiceBoard(w: World): void {
    const { g } = this;
    const goals = String(w.score[0]);
    const shots = String(w.shots[0]);
    const { x, y } = this.boardAt;
    const r = { x, y, w: 160, h: 48 };
    board(g, r.x, r.y, r.w, r.h, 17);
    [['GOALS', goals], ['SHOTS', shots]].forEach(([name, count], i) => {
      const left = r.x + 8 + i * 78;
      drawText(g, name!, left, r.y + 6, C.white, { shadow: C.ink });
      letter(g, count!, left, r.y + 25, 15, LOOK.gold);
    });
  }

  /** Key guide: on the right, and on both sides for two players. */
  private controls(o: Overlay): void {
    const { layout } = this;
    if (layout.upright || o.touch) return;
    if (o.pad) return this.padPanel(o, o.pad);
    const k = PLAYER_KEYS[o.soloSet];
    const w = 94 + Math.max(capWidth(k.b1), capWidth(k.b2));
    this.keyPanel({ x: layout.width - 12 - w, y: 12, w, h: 178 }, o.soloSet, 'YOUR KEYS', this.kits[0], o.held);
  }

  /** The same guide for a controller. */
  private padPanel(o: Overlay, pad: Brand): void {
    const { g, layout } = this;
    const r = { x: layout.width - 12 - 118, y: 12, w: 118, h: 122 };
    board(g, r.x, r.y, r.w, r.h, 19, plate(this.kits[0]));
    drawText(g, 'YOUR BUTTONS', r.x + r.w / 2, r.y + 7, C.white, { align: 0.5, shadow: C.ink });
    ([['b2', 'SHOOT', 'OR HIT'], ['b1', 'PASS', 'HOLD TO AIM']] as const).forEach(([which, first, second], i) => {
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
    g.fillStyle = gleam(0.25);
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
    board(g, r.x, r.y, r.w, r.h, 19, plate(kit));
    const cx = r.x + r.w / 2;
    drawText(g, title, cx, r.y + 7, C.white, { align: 0.5, shadow: C.ink });
    const x = cx - 25;
    const y = r.y + 28;
    this.keycap(k.up, x + 17, y, held.has(k.up), true);
    this.keycap(k.left, x, y + 18, held.has(k.left), true);
    this.keycap(k.down, x + 17, y + 18, held.has(k.down), true);
    this.keycap(k.right, x + 34, y + 18, held.has(k.right), true);
    const words = r.x + 18 + Math.max(capWidth(k.b1), capWidth(k.b2));
    const row = (dy: number, code: string, first: string, second: string) => {
      this.keycap(code, r.x + 10, r.y + dy, held.has(code));
      drawText(g, first, words, r.y + dy, C.white, { shadow: C.ink });
      drawText(g, second, words, r.y + dy + 11, B.pale, { shadow: C.ink });
    };
    row(80, k.b2, 'SHOOT', 'OR HIT');
    row(108, k.b1, 'PASS', 'HOLD TO AIM');
    drawText(g, 'P  PAUSE', cx, r.y + r.h - 24, B.gold, { align: 0.5, shadow: C.ink });
  }

  /** Big messages between plays. */
  private announce(m: Match, o: Overlay): void {
    const w = m.world;
    const { g, layout } = this;
    const mid = layout.width / 2;
    // Below the players lined up for a face-off, and the names of the two taking it.
    let y = layout.view.y + Math.round(layout.view.h * 0.76) + 14;
    // And above the thumb controls, on phones too short to keep those off the ice.
    const over = layout.upright && layout.pads && layout.view.h === layout.height ? layout.pads : null;
    // And clear of everybody's numbers.
    if (this.numbered && (w.phase === 'lineup' || w.phase === 'drop')) y = Math.min(Math.max(y, this.numbered + 50), layout.height - layout.inset.bottom - 18);
    if (over) y = Math.min(y, over.b2.y - over.b2.r - 20);
    if (w.phase === 'play' && !isOvertime(m) && m.clock <= (m.duel ? 3 : 5) && m.clock > 0) this.countdown(m.clock);
    if (m.empty >= 0 && this.pulledFor > 0 && w.phase === 'play') {
      const kit = this.kits[m.empty as Side];
      this.slip(`${kit.city} PULLS THE GOALIE`, mid, layout.view.y + (layout.upright ? 86 : 14), 0.5, kit, 2.6 - this.pulledFor);
    }
    if (w.phase === 'play' || w.phase === 'lineup' || w.phase === 'drop') this.drawNews(layout.view.y + (layout.upright ? 86 : 14) + (this.pulledFor > 0 ? 28 : 0));
    if (m.duel && w.phase !== 'goal') {
      if (w.phase === 'lineup' && m.duel.award) this.drawNews(layout.view.y + (layout.upright ? 86 : 14));
      return this.announceDuel(m, m.duel, o);
    }
    if (w.phase === 'fight' && m.fight) this.drawFight(m, m.fight, o);
    else if (w.phase === 'whistle') this.drawCall(w, this.called(w, m));
    else if (w.phase === 'goal') {
      const ours = m.people[0] === m.people[1] || m.people[this.scored];
      const color = plate(this.kits[this.scored]);
      if (ours) this.banner('GOAL!', color, 7, this.kits[this.scored]);
      else this.banner(`${this.kits[this.scored].name} SCORE`, color, 3, this.kits[this.scored]);
      this.credits(w, ours ? 7 : 3);
    } else if (w.phase === 'break' && m.flood) this.floodSigns(m.flood, m, o);
    else if (w.phase === 'break') {
      const tied = m.period >= MATCH.periods;
      const top = layout.view.y + Math.round(layout.view.h * 0.3);
      this.boxScore(m, top + 44);
      this.heading(tied ? 'TIED UP!' : `END OF ${periodName(m.period)}`, mid, top + 3, 24);
      if (tied) this.heading('NEXT GOAL WINS', mid, top + 142, 13);
    } else if (w.phase === 'lineup' || w.phase === 'drop') {
      if (layout.upright ? !over : !layout.pads) {
        // Each team in turn.
        this.lineUp(w, Math.floor(this.clock / 2) % 2 ? 1 : 0);
      }
      const [one, two] = [label(PLAYER_KEYS[0].b1), label(PLAYER_KEYS[1].b1)];
      const keys = o.pad ? PADS[o.pad].b1 : m.people[1] && m.people[0] ? `${one} OR ${two}` : [one, two][m.people[0] ? o.soloSet : 1]!;
      const text = w.phase === 'drop' ? 'GO!'
        : o.touch ? 'TAP PASS WHEN THE PUCK DROPS' : `PRESS ${keys} WHEN THE PUCK DROPS`;
      // Between the thumb controls, where those are too close together for the middle of the screen to be between them.
      const { pads } = layout;
      const mid = this.small && this.clearOf(layout.width / 2) < 138 ? Math.round((pads!.stick.x + pads!.stick.r + pads!.b1.x - pads!.b1.r) / 2) : Math.round(layout.width / 2);
      this.versus(m, y - 46, mid);
      const pop = this.calm.matches ? 0 : this.phaseAge;
      const size = w.phase === 'drop' ? (pop < 0.05 ? 3 : pop < 0.12 ? 7 : 5) : 1;
      const wide = textWidth(text, size) + 16;
      if (w.phase === 'drop') this.starburst(mid, y + size * 3.5, wide / 2 + 18, size * 3.5 + 18, C.red);
      else tile(g, Math.round(mid - wide / 2), y - 5, wide, size * 7 + 10);
      if (w.phase === 'drop') letter(g, text, mid, y, size * 7, { top: B.flash, low: B.honey, edge: B.ink, thick: 2, side: B.maroon, deep: 3 }, 0.5);
      else drawText(g, text, mid, y, C.white, { align: 0.5 });
    }
  }

  /** Who is on the ice for a team, along the bottom. */
  private lineUp(w: World, side: Side): void {
    const { view } = this.layout;
    const out = w.skaters.findIndex((s) => s.side === side && s.out > 0) % 3;
    const tall = view.w > 560 ? 34 : 24;
    lineup(this.g, { x: view.x, y: view.y + view.h - tall, w: view.w, h: tall }, this.kits[side], [0, 1, 2, 3].map((i) => numberOf(this.kits[side], i)), out);
  }

  /** What the penalty is, who it is for and what it costs. */
  private drawCall(w: World, call: Foul | null): void {
    if (!call) return;
    const { g, layout, view } = this;
    const kit = this.kits[w.skaters[call.by]!.side];
    const { name, why } = FOULS[call.kind];
    const who = `${shirtOf(kit, call.by)} ${nameOf(kit, call.by)}`;
    const cost = call.alone ? 'PENALTY SHOT' : `${PENALTY.time} SECONDS`;
    const wide = Math.min(layout.width - 16, Math.max(wideAt(name, 24), wideAt(who, 13) + textWidth(cost) + 24, textWidth(why)) + 92);
    const t = PENALTY.stop - 0.6 - w.phaseTime;
    const late = this.calm.matches ? 0 : clamp(1 - t / 0.2, 0, 1) ** 2;
    const [x, y] = [Math.round(layout.width / 2 - wide / 2 - late * layout.width), view.y + Math.round(view.h * (layout.upright ? 0.72 : 0.74))];
    board(g, x, y, wide, 74, 34, edgeOf(kit));
    slab(g, x + 7, y + 6, 44, 61, plate(kit), kit.trim);
    const badge = logo(kit, 34, C.white);
    g.drawImage(badge, x + 39 - Math.round(badge.width / 2), y + 37 - Math.round(badge.height / 2));
    letter(g, name, x + 70, y + 6, fitting(name, 24, wide - 84), LOOK.name);
    letter(g, who, x + 68, y + 41, fitting(who, 12, wide - 92 - textWidth(cost)), LOOK.white);
    drawText(g, cost, x + wide - 12, y + 44, B.gold, { align: 1, shadow: B.ink });
    drawText(g, why, x + 66, y + 60, B.pale);
  }

  /** Something has happened that changes how to play. It opens, waits long enough to be read, and closes. */
  private drawNews(top: number): void {
    const { bulletin: news, layout } = this;
    if (!news) return;
    this.newsAge += this.realTime;
    const lasts = news.big ? 3.4 : 2.8;
    if (this.newsAge > lasts) {
      this.bulletin = null;
      return;
    }
    const { g } = this;
    const open = this.calm.matches ? 1 : Math.min(1, this.newsAge / 0.14, (lasts - this.newsAge) / 0.12);
    const box = this.boardAt;
    // On a phone on its side it goes between the score and the pause button.
    const room = this.small ? layout.pads!.pause.x - box.x - box.w - 22 : layout.width - 24;
    const tall = fitting(news.text, news.big ? 22 : 17, room - (news.flame ? 76 : 56));
    const wide = Math.min(room, Math.max(wideAt(news.text, tall) + (news.flame ? 74 : 44), textWidth(news.sub) + 36));
    const h = tall + 30;
    // Clear of the score box, where that leaves enough room.
    let mid = Math.max(Math.round(layout.width / 2), !layout.upright && box.x + box.w + wide + 16 < layout.width ? box.x + box.w + Math.round(wide / 2) + 12 : 0);
    // On a phone held upright, the face-off picture has the left side.
    if (layout.upright && this.phase !== 'play') mid = Math.max(mid, layout.width - Math.round(wide / 2) - 8);
    const y = Math.max(top, !layout.upright && mid - wide / 2 < box.x + box.w ? box.y + box.h + 8 : 0);
    const x = Math.round(mid - wide / 2);
    g.save();
    g.beginPath();
    g.rect(x - 4, y - 4 + ((h + 10) * (1 - open)) / 2, wide + 12, (h + 10) * open);
    g.clip();
    board(g, x, y, wide, h, tall + 11, news.kit ? edgeOf(news.kit) : C.gold);
    const start = news.flame ? 12 : 0;
    if (news.flame) flame(g, Math.round(mid - wideAt(news.text, tall) / 2) - 16, y + 3, 2, this.calm.matches ? 0 : Math.floor(this.clock * 9) % 2);
    letter(g, news.text, mid + start, y + 5, tall, LOOK.prize, 0.5);
    drawText(g, news.sub, mid, y + tall + 16, B.white, { align: 0.5 });
    g.restore();
  }
  /** Seconds since the last picture, however fast the match is going. */
  private realTime = 0;

  /** Cleaning the ice: what to do, how much is left, and how it went. */
  private floodSigns(f: Flood, m: Match, o: Overlay): void {
    const { g, layout, view } = this;
    const mid = Math.round(layout.width / 2);
    const done = f.patches.filter((p) => p.done).length;
    const age = FLOOD.time - f.time;
    if (f.done) {
      if (f.skip) return;
      // Where the card was, so the machine is left to be seen.
      const y = view.y + (layout.upright ? 86 : Math.max(14, this.boardAt.y + this.boardAt.h + 10));
      const all = done === f.patches.length;
      this.heading(all ? 'SPOTLESS!' : done > f.patches.length / 2 ? 'GOOD ENOUGH' : 'MISSED A BIT', mid, y, all ? 30 : 22);
      const by = Math.round((done / f.patches.length) * FLOOD.boost * 100);
      const text = by ? `${this.kits[0].name} SKATE ${by}% FASTER NEXT PERIOD` : 'NO FRESH LEGS THIS TIME';
      const wide = textWidth(text) + 20;
      tile(g, Math.round(mid - wide / 2), y + 46, wide, 17, C.gold);
      drawText(g, text, mid, y + 51, by ? B.gold : B.white, { align: 0.5 });
      return;
    }
    const wide = Math.min(layout.width - 24, 250);
    const x = Math.round(mid - wide / 2);
    const y = view.y + (layout.upright ? 86 : this.boardAt.x + this.boardAt.w + 10 > x ? this.boardAt.y + this.boardAt.h + 10 : 14);
    board(g, x, y, wide, 48, 22, C.gold);
    letter(g, 'CLEAN THE ICE', x + 14, y + 5, 13, LOOK.prize);
    const hurry = f.time < 3 && Math.floor(this.menuClock * 5) % 2 === 0;
    letter(g, String(Math.max(0, Math.ceil(f.time))), x + wide - 14, y + 5, 13, { top: hurry ? B.hot : B.white, low: hurry ? B.red : B.sky, edge: B.ink }, 1);
    // One light for each patch.
    const each = (wide - 26) / f.patches.length;
    f.patches.forEach((_, i) => {
      g.fillStyle = B.ink;
      g.fillRect(Math.round(x + 13 + i * each), y + 29, Math.round(each) - 3, 10);
      g.fillStyle = i < done ? C.gold : B.steel;
      g.fillRect(Math.round(x + 13 + i * each) + 1, y + 30, Math.round(each) - 5, 8);
    });
    // How to, until they have had time to read it, and how to get out of it.
    const k = PLAYER_KEYS[m.people[0] ? o.soloSet : 1];
    const [b1, b2] = o.touch ? ['PASS', 'SHOOT'] : o.pad ? [PADS[o.pad].b1, PADS[o.pad].b2] : [label(k.b1), label(k.b2)];
    const how = done === 0 && age < 4 ? 'DRIVE OVER THE SNOW' : o.touch ? 'CLEAN ICE MAKES YOU FASTER' : `${b2} HONKS   ${b1} SKIPS`;
    const long = textWidth(how) + 18;
    tile(g, Math.round(mid - long / 2), y + 56, long, 15);
    drawText(g, how, mid, y + 60, B.white, { align: 0.5 });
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
      this.slip(`${numberOf(kit, slot)} ${kit.players[slot]}  ${kit.name}`, mid, y + this.below(size), 0.5, kit, this.phaseAge - 0.15);
      const k = PLAYER_KEYS[o.soloSet];
      const sideways = o.pad ? 'STICK' : `${label(k.left, true)} ${label(k.right, true)}`;
      const shoot = o.pad ? PADS[o.pad].b2 : label(k.b2);
      const how = mine ? (o.touch ? 'SKATE IN, THEN TAP SHOOT' : `SKATE IN, THEN ${shoot} SHOOTS`)
        : o.touch ? 'SLIDE TO MOVE YOUR GOALIE, TAP TO DIVE' : `${sideways} ${o.pad ? 'MOVES' : 'MOVE'} YOUR GOALIE   ${shoot} DIVES`;
      // Only until everyone has had a turn or two.
      if (d.shots[d.side].length < 2) {
        const wide = textWidth(how) + 16;
        const at = view.y + Math.round(view.h * 0.76);
        tile(g, Math.round(mid - wide / 2), at, wide, 17);
        drawText(g, how, mid, at + 5, C.white, { align: 0.5 });
      }
    } else if (phase === 'dead') {
      const text = d.how === 'save' ? 'SAVED!' : d.how === 'late' ? 'OUT OF TIME!' : 'NO GOAL!';
      // On whichever side of the net is empty.
      const size = clamp(Math.floor((layout.width - 40) / (text.length * 6)), 3, 7);
      const y = view.y + Math.round(view.h * (d.side === 0 ? 0.68 : 0.24));
      this.slammed(text, mid, y, mine ? C.white : C.gold, size, 0.5, this.phaseAge - 0.05);
      if (d.how === 'back' && this.phaseAge > 0.3) {
        const why = 'NO SKATING BACKWARDS';
        const wide = textWidth(why) + 16;
        const at = y + this.below(size);
        tile(g, Math.round(mid - wide / 2), at, wide, 17);
        drawText(g, why, mid, at + 5, C.white, { align: 0.5 });
      }
    }
  }

  /** The last five seconds, faint enough to play through. */
  private countdown(clock: number): void {
    const { g } = this;
    const { view } = this.layout;
    const left = Math.ceil(clock);
    const t = left - clock;
    g.globalAlpha = this.calm.matches ? 0.5 : 0.8 * (1 - t * 0.75);
    letter(g, String(left), view.x + view.w / 2, view.y + view.h * 0.12, this.calm.matches || t > 0.12 ? 66 : 88, { top: B.sun, low: B.amber, edge: B.ink, thick: 3, side: B.wine, deep: 5 }, 0.5);
    g.globalAlpha = 1;
  }

  /** The two centres' names, charging in from either side to meet in the middle. */
  private versus(m: Match, y: number, mid: number): void {
    const { g } = this;
    const still = this.calm.matches;
    const age = this.phaseAge;
    const drop = m.world.phase === 'drop';
    if (drop && (still || age > 0.2)) return;
    // Speeding up all the way in, a knock back, and then flung apart by the drop.
    const away = still ? 0 : drop ? age / 0.2 : age < 0.24 ? 1 - (age / 0.24) ** 2 : age < 0.36 ? 0.035 * Math.sin(((age - 0.24) / 0.12) * Math.PI) : 0;
    // Badges only where there is room for the names as well.
    const half = Math.min(168, this.clearOf(mid) - 8);
    const bare = half < 130;
    const names = this.kits.map((kit, side) => kit.players[m.centre[side]! % 3]!);
    const h = 32;
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const dir = side ? 1 : -1;
      const x = Math.round(side ? mid + away * mid : mid - half - away * mid);
      const wide = half - lean(h) / 2;
      slab(g, x - (side ? lean(h) / 2 : 0), y, wide, h, plate(kit), side ? '' : kit.trim);
      if (side) slab(g, x - lean(h) / 2 + wide - 8, y, 8, h, kit.trim);
      const mark = bare ? null : logo(kit, 24, C.white);
      const out = Math.round(side ? x + wide - (mark?.width ?? 0) - 15 : x + 16);
      if (mark) g.drawImage(mark, out, y + 3);
      const at = side ? out - (mark ? 6 : 0) : out + (mark ? mark.width + 5 : 2);
      const room = half - (mark ? mark.width + 52 : 46);
      const tall = Math.min(...names.map((n) => fitting(n, 14, room)));
      letter(g, names[side]!, at, y + 5 + (14 - tall) / 2, tall, LOOK.white, side);
      drawText(g, `${numberOf(kit, m.centre[side]! % 3)} CENTER`, at, y + 22, C.white, { align: side, shadow: C.ink });
      // Streaks behind them on the way in.
      if (away > 0.05) {
        g.fillStyle = kit.trim;
        for (let i = 0; i < 4; i++) g.fillRect(Math.round(side ? x + half + 6 + i * 5 : x - 46 - i * 5), y + 3 + i * 6, 40, 2);
      }
      if (side && away < 0.05) {
        const hit = still ? 1 : age - 0.24;
        const big = hit < 0.07 ? 30 : 20;
        this.starburst(mid, y + h / 2, big, big * 0.85, C.gold);
        letter(g, 'VS', mid + (hit < 0.12 ? dir : 0), y + h / 2 - 7, 14, { top: C.white, edge: B.brick }, 0.5);
      }
    }
  }

  /** Both teams' numbers. Returns how wide it is. It is 90 tall. */
  private boxScore(m: Match, y: number, mid = this.layout.width / 2): number {
    const { g, layout } = this;
    const { goals, score, shots } = m.world;
    const wide = Math.min(layout.width - 24, 330);
    const x = Math.round(mid - wide / 2);
    const name = 104;
    board(g, x, y, wide, 90, 18);
    drawText(g, m.world.phase === 'break' ? `AFTER ${m.period}` : 'FINAL', x + 13, y + 6, B.gold, { shadow: B.ink });
    const all: (readonly [string, readonly [number, number]])[] = [['GOALS', score], ['SHOTS', shots], ['SAVES', [shots[1] - goals[1], shots[0] - goals[0]]], ['HITS', m.hits]];
    // Narrow phones only have room for three, and nobody hits anybody in a shootout.
    const columns = m.duel || wide < name + 4 * 48 ? all.slice(0, 3) : all;
    const each = (wide - name - 14) / columns.length;
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const top = y + 24 + side * 31;
      slab(g, x + 7, top, wide - 21, 27, B.row);
      slab(g, x + 7, top, name, 27, plate(kit), kit.trim);
      g.drawImage(logo(kit, 20, C.white), x + 20, top + 3);
      letter(g, kit.name, x + 44, top + 8, Math.min(...this.kits.map((k) => fitting(k.name, 11, name - 42))), LOOK.white);
    }
    columns.forEach(([title, counts], i) => {
      const at = Math.round(x + name + 8 + each * (i + 0.5));
      drawText(g, title, at + 3, y + 6, C.white, { align: 0.5, shadow: C.ink });
      if (i) {
        g.fillStyle = B.steel;
        g.fillRect(Math.round(at - each / 2) + 2, y + 24, 1, 58);
      }
      for (const side of [0, 1] as const) {
        const best = counts[side] > counts[side ? 0 : 1];
        letter(g, String(counts[side]), at + 3, y + 31 + side * 31, 14, best ? LOOK.gold : LOOK.cool, 0.5);
      }
    });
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
    // Beside the score box if there's room, or under it.
    const box = this.boardAt;
    const { small } = this;
    const from = box.x + box.w + 12;
    const space = small ? layout.pads!.pause.x - 12 - from : 0;
    const under = layout.width < 840 && !small;
    const clear = under ? 0 : box.x + box.w + 184;
    const mid = small ? Math.round(from + space / 2) : Math.max(Math.round(layout.width / 2), clear);
    const top = under ? this.boardAt.y + this.boardAt.h : view.y + 8 + (layout.upright ? 0 : layout.inset.top);
    // Who's winning.
    const wide = small ? Math.min(space - 80, 260) : Math.min(layout.width - 40, 260);
    const x = mid - wide / 2;
    const y = top + 10;
    board(g, x - 40, y - 7, wide + 80, 27);
    for (const side of [0, 1] as const) {
      const badge = logo(this.kits[side], 20, C.white);
      g.drawImage(badge, Math.round(side ? x + wide + 6 : x - 6 - badge.width), y - 5);
    }
    const split = Math.round((wide * (1 - f.bar)) / 2);
    slab(g, x, y, wide, 13, plate(this.kits[1]));
    g.save();
    g.beginPath();
    g.rect(x - 2, y - 2, split + 2, 18);
    g.clip();
    slab(g, x, y, wide, 13, plate(this.kits[0]));
    g.restore();
    // Marked off along its length, and a gold pointer at who has the better of it.
    for (let i = 1; i < 10; i++) {
      g.fillStyle = veil(0.35);
      g.fillRect(Math.round(x + (wide * i) / 10) + 1, y + 1, 1, i === 5 ? 11 : 5);
    }
    g.fillStyle = B.ink;
    g.fillRect(x + split - 3, y - 4, 7, 21);
    g.fillStyle = B.gold;
    g.fillRect(x + split - 1, y - 2, 3, 17);

    const say = (text: string, size: number, color: string, at: number) => {
      const w = (size > 1 ? wideAt(text, size * 7) : textWidth(text)) + 18;
      tile(g, Math.round(mid - w / 2), at - 5, w, size * 7 + 10);
      if (size > 1) letter(g, text, mid, at, size * 7, { top: color, low: color === C.gold ? B.amber : B.sky, edge: B.ink }, 0.5);
      else drawText(g, text, mid, at, color, { align: 0.5 });
    };
    if (f.stage === 'intro') say('DROP THE GLOVES!', small && space < 320 ? 2 : 3, C.gold, top + 38);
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
    const nth = w.goal.worth > 1 ? 'COUNTS DOUBLE!' : w.goal.lit ? 'ON FIRE!' : goals === 3 ? 'HAT TRICK!' : goals === 2 ? '2ND TONIGHT' : goals > 3 ? `${goals}TH TONIGHT` : '';
    const help = this.solo ? kit.name : assists.length ? `ASSISTS: ${assists.map(name).join(', ')}` : 'UNASSISTED';
    const line = w.goal.empty ? EMPTY : w.goal.soft ? SOFT : this.solo ? '' : pick(GOALS[this.teams[this.scored]], w.score[0] + w.score[1] + w.shots[0] + w.shots[1]);
    const wide = Math.min(layout.width - 16, Math.max(wideAt(name(by), 18) + 24 + textWidth(nth), textWidth(help), textWidth(line)) + 78);
    // Slides in once the letters have landed.
    const late = this.calm.matches ? 0 : clamp((0.75 - this.phaseAge) / 0.2, 0, 1) ** 2;
    if (late === 1) return;
    const [x, y] = [Math.round(layout.width / 2 - late * layout.width - wide / 2), view.y + Math.round(view.h * 0.36) + size * 7 + 25];
    const tall = line ? 62 : 48;
    board(g, x, y, wide, tall, 26, edgeOf(kit));
    slab(g, x + 7, y + 6, 38, tall - 13, plate(kit), kit.trim);
    const badge = logo(kit, tall > 50 ? 30 : 24, C.white);
    g.drawImage(badge, x + 36 - Math.round(badge.width / 2), Math.round(y + tall / 2 - badge.height / 2));
    letter(g, name(by), x + 62, y + 6, fitting(name(by), 17, wide - 88 - textWidth(nth)), LOOK.name);
    drawText(g, nth, x + wide - 12, y + 11, (goals === 3 || w.goal.lit || w.goal.worth > 1) && this.menuClock % 0.4 < 0.2 ? B.gold : B.white, { align: 1, shadow: B.ink });
    drawText(g, help, x + 60, y + 34, B.white);
    if (line) drawText(g, line, x + 60, y + 47, B.pale);
  }

  private banner(text: string, color: string, size: number, kit?: Kit): void {
    const { g, layout } = this;
    const { view } = layout;
    const mid = layout.width / 2;
    const big = fitting(text, Math.round(size * 7.6), layout.width - 24);
    const age = this.calm.matches ? 9 : this.phaseAge;
    const y = view.y + Math.round(view.h * 0.36);
    const full = size * 7 + 28;
    const tall = Math.round(full * (1 - (1 - clamp(age / 0.16, 0, 1)) ** 3));
    const top = y - 14 + Math.round((full - tall) / 2);
    const trim = kit?.trim ?? C.white;
    const row = (at: number, h: number, fill: string) => {
      g.fillStyle = fill;
      g.fillRect(0, at, layout.width, h);
    };
    g.save();
    g.beginPath();
    g.rect(0, top, layout.width, tall);
    g.clip();
    row(top, tall, color);
    row(top, tall * 0.4, shade(color, 0.12));
    row(top + tall * 0.78, tall, shade(color, -0.2));
    // Slanted stripes running through the band, with thin ones between.
    const slide = this.calm.matches ? 0 : (this.phaseAge * 90) % 48;
    for (let x = -96 + slide; x < layout.width; x += 48) {
      for (const [from, wide, light] of [[0, 20, 0.12], [27, 3, 0.2]] as const) {
        g.fillStyle = gleam(light);
        g.beginPath();
        g.moveTo(x + from, top + tall);
        g.lineTo(x + from + 40, top);
        g.lineTo(x + from + 40 + wide, top);
        g.lineTo(x + from + wide, top + tall);
        g.fill();
      }
    }
    g.fillStyle = this.halftone();
    g.fillRect(0, top, layout.width, tall);
    // The name of the team, again and again, along both edges.
    if (kit && full > 60) {
      const said = `${kit.city} ${kit.name}   `;
      const long = said.length * 6;
      const run = this.calm.matches ? 0 : Math.round(this.phaseAge * 40) % long;
      for (let x = -run; x < layout.width; x += long) {
        drawText(g, said, x, top + 5, shade(color, 0.4));
        drawText(g, said, x + run * 2 - long, top + tall - 12, shade(color, 0.4));
      }
    }
    g.restore();
    row(top - 3, 3, B.ink);
    row(top - 1, 2, trim);
    row(top + tall - 1, 2, trim);
    row(top + tall + 1, 3, B.ink);
    // Letters slam down one after another, then ripple.
    let left = mid - wideAt(text, big) / 2;
    const dy = (size * 7 - big) / 2;
    for (let i = 0; i < text.length; i++) {
      const at = left;
      left += (span(text[i]!) + GAP) * (big / 12);
      const t = age - 0.08 - i * (size > 4 ? 0.07 : 0.025);
      if (t < 0) continue;
      const fall = t < 0.12 ? -(1 - (t / 0.12) ** 2) * (y - view.y + 40) : t < 0.22 ? -Math.sin(((t - 0.12) / 0.1) * Math.PI) * size * 1.4 : 0;
      const ripple = age < 9 && age > 0.75 ? Math.sin(age * 9 - i * 0.8) * size * 0.45 : 0;
      const shine = age < 9 && Math.floor(age * 7) % (text.length + 3) === i;
      letter(g, text[i]!, at, y + dy + fall + ripple, big, {
        top: shine ? B.flash : B.white, low: shine ? B.honey : B.sky, edge: B.ink, thick: size > 4 ? 3 : 2, side: shade(color, -0.6), deep: size > 4 ? 5 : 2,
      });
    }
    if (!kit || age < 0.3) return;
    const mark = logo(kit, size > 4 ? 52 : 32, C.white);
    const out = wideAt(text, big) / 2 + mark.width;
    if (out + mark.width / 2 > mid) return;
    const come = age < 0.5 ? ((0.5 - age) / 0.2) ** 2 * mid : 0;
    for (const dir of [-1, 1]) g.drawImage(mark, Math.round(mid + dir * (out + come) - mark.width / 2), Math.round(y + size * 3.5 - mark.height / 2));
  }

  private dim(amount: number): void {
    this.g.fillStyle = veil(amount);
    this.g.fillRect(0, 0, this.layout.width, this.layout.height);
  }

  /** Height of one menu line: at least a fingertip on touch screens. */
  private get row(): number {
    const text = this.layout.width > 330 ? 35 : 24;
    return this.touch ? Math.max(text, Math.ceil(44 * this.layout.unit)) : text;
  }

  /** Draws the lines from `first` on, one under another, and returns where the next thing can go. */
  private drawMenu(menu: Menu, top: number, first: number, x: number, wide: number): number {
    const { g, row } = this;
    const even = this.evenly(menu.items.slice(first).map((text) => [text, wide - GROW]), row);
    for (let i = first; i < menu.items.length; i++) {
      const y = top + (i - first) * (row + 4);
      // One after another, in from the side.
      const late = this.calm.matches ? 0 : clamp(1 - (this.screenAge - (i - first) * 0.035) / 0.16, 0, 1) ** 3;
      g.save();
      g.globalAlpha = 1 - late;
      g.translate(-Math.round(late * 70), 0);
      this.line({ x, y, w: wide, h: row }, menu.items[i]!, i, i === menu.index, even, GROW);
      g.restore();
    }
    return top + (menu.items.length - first) * (row + 4);
  }

  /** The main button of the screen, or -1. */
  private main = -1;
  /** Whether nobody is on any line, and the main button is only where the keys would start. */
  private resting = false;
  /** Whether another button is picked out, as only one of them is white at a time. */
  private yields = false;

  /**
   * One line of a menu. It turns white from the left when it is picked out, and is then `grow` longer. The main one
   * is white to begin with, so it turns red at the edge instead, and its arrows start to run.
   */
  private line(r: Rect, text: string, item: number, on: boolean, even: Even, grow = 0): void {
    const { g } = this;
    const { name, value, slider } = partsOf(text);
    const choices = CHOICES[name];
    const levels = choices && r.w >= (choices.length < 4 ? 270 : 350) ? choices : null;
    const key = `${this.screen}${item}`;
    const main = item === this.main;
    const aimed = on && !(main && this.resting);
    if (aimed && this.lit.key !== key) this.lit = { key, at: this.menuClock };
    this.writing(r, name, value, levels, slider, even, main && !this.yields ? 'main' : 'plain', r.w - grow);
    if (aimed) {
      const open = this.calm.matches ? 1 : 1 - (1 - clamp((this.menuClock - this.lit.at) / 0.13, 0, 1)) ** 3;
      g.save();
      g.beginPath();
      g.rect(r.x - 2, r.y - 2, (r.w + 24) * open, r.h + 8);
      g.clip();
      this.writing(r, name, value, levels, slider, even, 'aimed', r.w);
      g.restore();
    }
    if (levels) {
      // Straight to the level that was pressed.
      const spots = this.levelsAt(r, name, levels);
      const now = levels.indexOf(value);
      spots.forEach(({ x, w }, i) => {
        if (i !== now) this.taps.push({ x, y: r.y, w, h: r.h, item, dir: i - now });
      });
      this.taps.push({ ...r, w: spots[0]!.x - r.x, item, dir: 1 });
    } else this.tappable(r, item, slider);
  }

  /** Where the choices go on a line that shows them all. */
  private levelsAt(r: Rect, name: string, levels: readonly string[]): { x: number; w: number }[] {
    const few = levels.length < 4;
    // Longer names get more of the room. With many of them, what it is called is in small letters.
    let x = few ? r.x + 48 + wideAt(name, 12) + 14 : r.x + Math.round(r.h * 0.26) + (r.w < 400 ? 14 : r.h >= 56 ? 51 : 38) + textWidth(name) + 11;
    const room = r.x + r.w - 12 - x;
    // As much space round each as there is room for, with none of them too small for a finger.
    let least = this.touch ? Math.ceil(44 * this.layout.unit) : 0;
    const wideWith = (space: number) => levels.map((level) => Math.max(least, textWidth(level) + space));
    let space = 34;
    const over = () => wideWith(space).reduce((sum, w) => sum + w, 0) > room;
    while (space > 15 && over()) space--;
    while (least > 24 && over()) least--;
    while (space > 8 && over()) space--;
    const each = few ? levels.map(() => Math.floor(Math.min(90, room / levels.length))) : wideWith(space);
    return each.map((w) => {
      x += w;
      return { x: x - w, w };
    });
  }

  /** The room for words on a button this wide. */
  private roomOn(w: number, h: number, bare: boolean): number {
    return w - Math.round(h * 0.26) - 12 - (bare ? 0 : 13 * (h >= 56 ? 2 : 1) + 8) - 14 - (w > 190 ? 26 : 0);
  }

  /** One size of letters for all the buttons that are seen together. If it would be small, none of them has an icon. */
  private evenly(all: readonly (readonly [text: string, w: number])[], h: number): Even {
    const most = clamp(Math.round(h * 0.4), 11, 18);
    const size = (bare: boolean) => Math.min(...all.map(([text, w]) => fitting(partsOf(text).name, most, this.roomOn(w, h, bare))));
    const tall = size(false);
    return tall >= Math.min(12, most) ? { tall, bare: false } : { tall: size(true), bare: true };
  }

  /** What is on a line: an icon, what it is called, what it is for, and how it is set. */
  private writing(r: Rect, name: string, value: string, levels: readonly string[] | null, arrows: boolean, { tall, bare }: Even, how: 'plain' | 'main' | 'aimed', wide: number): void {
    const { g } = this;
    const { x, y, h } = r;
    const on = how !== 'plain';
    slab(g, x, y, wide, h, on ? B.paper : B.navy, how === 'aimed' ? B.red : B.line);
    const mid = Math.round(y + h / 2);
    const [ink, extra] = on ? [B.navy, B.red] : [B.white, B.gold];
    const size = h >= 56 ? 2 : 1;
    // There is no room for one next to four choices on an upright phone.
    const many = (CHOICES[name]?.length ?? 0) > 3;
    const mark = bare || (many && r.w < 400) ? null : iconFor(name);
    let at = x + Math.round(h * 0.26) + 12;
    if (mark) {
      icon(g, mark, at, mid - 6.5 * size, ink, extra, size);
      at += 13 * size + 8;
    }
    let end = x + wide - 10;
    if (levels) {
      const spots = this.levelsAt(r, name, levels);
      levels.forEach((level, i) => {
        const { x: from, w: each } = spots[i]!;
        const set = level === value;
        const high = Math.min(24, h - 11);
        slab(g, from, mid - high / 2, each - 6, high, set ? B.red : on ? B.frost : B.mid);
        drawText(g, level, from + (each - 6 + lean(high)) / 2 + 1, mid - 3, set ? B.white : on ? B.soft : B.pale, { align: 0.5 });
      });
      end = spots[0]!.x - 6;
      if (levels.length > 3) return drawText(g, name, at, mid - 3, ink);
    } else if (value) {
      const loose = { top: on ? B.red : B.gold };
      const room = many ? end - at - textWidth(name) - 8 : wide * 0.5;
      // Made for the longest it can be set to, so that nothing changes size from one to the next.
      const all = CHOICES[name] ?? SWITCHES[name] ?? [value];
      const big = Math.min(...all.map((v) => fitting(v, 11, room - (arrows ? 30 : 0))));
      const most = Math.max(...all.map((v) => wideAt(v, big)));
      if (arrows) {
        letter(g, '>', end, mid - 5, 11, loose, 1);
        end -= 14;
      }
      letter(g, value, end, mid - big / 2, big, value === 'OFF' ? { top: on ? B.soft : B.pale } : loose, 1);
      if (arrows) letter(g, '<', end - wideAt(value, big) - 5, mid - 5, 11, loose, 1);
      end -= most + (arrows ? 19 : 5);
    } else if (on && wide > 190) {
      // The room for them is kept, so that the words don't move when they turn up.
      if (how === 'aimed') chevrons(g, end - 20, mid - 3, this.calm.matches ? 0 : this.menuClock - this.lit.at, B.red, B.frost);
      end -= 26;
    }
    // With four to choose from, what it is called is in small letters there too.
    if (many) return drawText(g, name, at, mid - 3, ink);
    const about = h >= 32 && !levels ? BLURBS[name] : undefined;
    const small = about && textWidth(about) <= end - at - 4 ? about : '';
    // Both lines together go in the middle. Small letters are two dots taller on some screens, and start one higher.
    const up = this.tall ? 1 : 0;
    const top = Math.round(mid - (tall + (small ? 10 + up * 2 : 0)) / 2);
    letter(g, name, at, top, tall, { top: ink, low: on ? B.dusk : B.silver });
    if (small) drawText(g, small, at, top + tall + 3 + up, on ? B.soft : B.pale);
  }

  /** The heading of a screen. */
  private heading(text: string, mid: number, y: number, tall = TITLE): void {
    const { g } = this;
    const mark = iconFor(text);
    const h = tall + 14;
    const tab = Math.round(h * 0.26);
    const wide = wideAt(text, tall) + tab + 34 + (mark ? 22 : 0);
    const x = Math.round(mid - (wide + lean(h)) / 2);
    slab(g, x, y - 2, wide, h, B.navy, B.red);
    let at = x + tab + 16;
    if (mark) {
      icon(g, mark, at, y + h / 2 - 8, B.white, B.gold);
      at += 22;
    }
    letter(g, text, at, y + 5, tall, LOOK.cool);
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
      g.fillStyle = veil(0.88 - i * 0.11);
      g.fillRect(0, i * band, width, band);
    }
    if (!opening) {
      // Out of the way at the top, on one line.
      const small = nameline(clamp(Math.round(width / 42), 12, 20));
      // The sound is in the other corner, and there isn't room for both on an upright phone.
      g.drawImage(small, layout.upright ? inset.left + 8 : Math.round(mid - small.width / 2), inset.top + 6);
      this.caption(shot);
      return;
    }
    // Drops in from above, unless movement is unwelcome.
    const age = shot ? shot.age : this.menuClock;
    const fall = this.calm.matches ? 0 : Math.max(0, 1 - age * 2.8) ** 2;
    this.name(mid, inset.top + Math.round(height * (height > width * 1.4 ? 0.09 : 0.035) - fall * height * 0.6), this.nameWide);
  }

  /** How wide the name of the game is on the opening screen. */
  private get nameWide(): number {
    const { width, height } = this.layout;
    return Math.min(width * 0.88, height > width * 1.4 ? 460 : height * 0.86);
  }

  private name(mid: number, y: number, wide: number): void {
    const mark = wordmark(wide);
    this.g.drawImage(mark, Math.round(mid - mark.width / 2), Math.round(y));
  }

  /** What the highlight shows, slammed onto the corner of it. */
  private caption(shot: Shot): void {
    const text = CAPTIONS[shot.kind];
    const age = shot.age - 0.3;
    if (!text || age < 0) return;
    const { g, layout } = this;
    const { width } = layout;
    const flat = shot.by < 0;
    const aside = !layout.upright && !flat;
    const tall = fitting(text, flat ? 20 : 28, width - 84);
    const h = tall + 16;
    const tab = Math.round(h * 0.26);
    const wide = wideAt(text, tall) + tab + 34;
    const x = aside ? 26 + layout.inset.left : Math.round((width - wide) / 2);
    // A save belongs to the other side's goalie.
    const save = shot.kind === 'save';
    const kit = this.kits[save ? (shot.side ? 0 : 1) : shot.side];
    const foot = this.barTop - (aside ? 35 : flat ? 52 : 60);
    // Slapped on, a bit too big at first.
    const near = this.calm.matches ? 1 : 1 + Math.max(0, 1 - age / 0.13) * 0.9;
    g.save();
    g.translate(Math.round(x + wide / 2), foot - (flat ? 0 : 12) - Math.round(h / 2));
    g.scale(near, near);
    slab(g, -wide / 2, -h / 2, wide, h, B.paper, B.red);
    letter(g, text, -wide / 2 + tab + 14, -tall / 2, tall, LOOK.dark);
    g.restore();
    if (flat || age < 0.16) return;
    // Who it was, on a slip in their colours.
    const slot = save ? 3 : shot.by % 3;
    const name = shot.kind === 'fight'
      ? `${kit.players[slot]} VS ${this.kits[1].players[shot.on % 3]}`
      : `${numberOf(kit, slot)} ${kit.players[slot]}  ${kit.name}`;
    this.slip(name, aside ? x : width / 2, foot, aside ? 0 : 0.5, kit, age - 0.16);
  }

  /** Big letters with an ink edge and a red side. */
  private edged(text: string, x: number, y: number, color: string, size: number, align: 0 | 0.5 | 1): void {
    const tall = Math.round(size * 7.4);
    const thick = Math.max(1, Math.round(size / 2.4));
    letter(this.g, text, x, y, fitting(text, tall, this.layout.width - 20), {
      top: color === C.gold ? B.sun : color, low: color === C.gold ? B.amber : B.sky, edge: B.ink, thick, side: B.wine, deep: Math.max(2, size),
    }, align);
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

  /** How far under the top of big words their slip goes, to be the same distance from all of them. */
  private below(size: number): number {
    return Math.round(size * 8.4) + 9;
  }

  /** A line of small print on a slip in a team's colours, which slides open. */
  private slip(text: string, x: number, y: number, align: 0 | 0.5 | 1, kit: Kit, age: number): void {
    if (age < 0) return;
    const { g } = this;
    const long = textWidth(text) + 48;
    const left = Math.round(x - (long + 4) * align);
    const shown = this.calm.matches ? 1 : Math.min(1, age / 0.12);
    g.save();
    g.beginPath();
    g.rect(left, y - 6, (long + 10) * shown, 26);
    g.clip();
    slab(g, left, y - 4, long, 19, plate(kit), kit.trim);
    g.drawImage(logo(kit, 14, C.white), left + 12, y - 3);
    drawText(g, text, left + 33, y + 2, C.white, { shadow: C.ink });
    g.restore();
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
      const y = foot - 6 - this.below(size);
      const mark = logo(kit, 84, C.white);
      const come = this.calm.matches ? 0 : Math.round(clamp(1 - (age - 0.25) / 0.2, 0, 1) ** 2 * -width);
      if (layout.upright) g.drawImage(mark, mid - mark.width / 2 + come, y - mark.height - 10);
      else g.drawImage(mark, 24 + inset.left + come, foot + 12 - mark.height);
      const x = layout.upright ? mid : 122 + inset.left;
      const align = layout.upright ? 0.5 : 0;
      this.slammed(kit.name, x, y, C.white, size, align, age - 0.35);
      this.slip(`${kit.city}   STARTING LINE-UP`, x, foot - 6, align, kit, age - 0.5);
      ROW.forEach((dx, i) => {
        const since = this.calm.matches ? 1 : age - LIT[kind]![i]! - 0.12;
        if (since <= 0) return;
        const [px, py] = this.onScreen(CENTER_X + dx, CENTER_Y + (i % 2) * 3, (i < 3 ? 46.5 : 48) * BODY);
        const name = `${numberOf(kit, i)} ${kit.players[i]}`;
        const wide = textWidth(name) + 10;
        slab(g, px - wide / 2, py - 8, wide, 14, plate(kit), kit.trim);
        drawText(g, name, px, py - 4, C.white, { align: 0.5, shadow: C.ink });
      });
    } else if (kind === 'stars') {
      const size = big('THREE STARS', layout.upright ? 5 : 7);
      const top = inset.top + Math.round(height * (layout.upright ? 0.09 : 0.04));
      this.slammed('THREE STARS', mid, top, C.gold, size, 0.5, age - 0.1);
      const { score } = this.stage.tally;
      this.slip(`FINAL   ${this.kits[0].name} ${score[0]}   ${this.kits[1].name} ${score[1]}`, mid, top + this.below(size), 0.5, kit, age - 0.3);
      // All in one row, under whoever stands furthest forward.
      const row = Math.round(Math.min(Math.max(...STEPS.map(([dx, dy]) => this.onScreen(CENTER_X + dx, CENTER_Y + dy, 0)[1])) + 24, foot - 52));
      STEPS.forEach(([dx, dy], i) => {
        const star = scene.stars?.[2 - i];
        const since = this.calm.matches ? 1 : age - LIT.stars![i]! - 0.25;
        if (!star || since <= 0) return;
        const theirs = this.kits[star.side];
        const [px] = this.onScreen(CENTER_X + dx, CENTER_Y + dy, 0);
        const name = `${numberOf(theirs, star.who)} ${theirs.players[star.who]}`;
        const lines = star.line.split(', ');
        const wide = Math.max(wideAt(name, 13), ...lines.map((l) => textWidth(l))) + 18;
        const x = Math.round(px - wide / 2);
        const y = row + Math.round(Math.max(0, 0.16 - since) * 120);
        board(g, x, y, wide, 27 + lines.length * 11, 20, plate(theirs));
        letter(g, name, px, y + 5, 13, LOOK.white, 0.5);
        lines.forEach((l, k) => drawText(g, l, px, y + 24 + k * 11, B.gold, { align: 0.5 }));
        for (let k = 0; k <= 2 - i; k++) this.starAt(px + (k - (2 - i) / 2) * 20, y - 11, 9);
      });
    } else if (kind === 'shake') {
      const size = big('GOOD GAME', layout.upright ? 6 : 7);
      const [x, align] = layout.upright ? [mid, 0.5 as const] : [26 + inset.left, 0 as const];
      this.slammed('GOOD GAME', x, foot - (layout.upright ? 20 : 0) - this.below(size), C.white, size, align, age - 0.4);
      this.slip('BOTH TEAMS SHAKE HANDS AFTER THE FINAL', x, foot - (layout.upright ? 20 : 0), align, kit, age - 0.6);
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
      this.slammed(kit.name, x, foot - (layout.upright ? 20 : 0) - this.below(size), C.white, size, align, age - 0.4);
      this.slip(`${o.cup} CUP CHAMPIONS`, x, foot - (layout.upright ? 20 : 0), align, kit, age - 0.6);
    } else this.hang(kit, o.cup, age);
    if (this.menuClock % 1.4 < 1) drawText(g, o.touch ? 'TAP TO SKIP' : `${o.pad ? PADS[o.pad].pick : 'ENTER'} SKIPS`, width - 14 - inset.right, height - inset.bottom - 16, C.white, { align: 1, shadow: C.ink });
  }

  /** A gold star with a dark edge. */
  private starAt(x: number, y: number, size: number): void {
    const { g } = this;
    for (const [r, color] of [[size + 3, C.ink], [size, C.gold]] as const) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1));
      }
      g.fill();
    }
  }

  /** The banner, let down on two ropes and unrolled. */
  private hang(kit: Kit, season: string, age: number): void {
    const { g, layout } = this;
    const cloth = banner(kit, season);
    const calm = this.calm.matches;
    const scale = this.aside ? Math.min(2.4, (layout.height - 60) / cloth.height) : Math.min(2, (layout.height * 0.52) / cloth.height, (layout.width - 40) / cloth.width);
    const w = Math.round(cloth.width * scale);
    const x = Math.round(layout.width * (this.aside ? 0.24 : 0.5) - w / 2);
    const drop = calm ? 1 : 1 - (1 - clamp((age - 0.2) / 0.6, 0, 1)) ** 3;
    const top = Math.round(-20 + drop * (layout.inset.top + 44));
    const open = calm ? 1 : 1 - (1 - clamp((age - 0.75) / 0.9, 0, 1)) ** 2;
    const rows = Math.round(cloth.height * open);
    g.fillStyle = CLOTH;
    for (const at of [0.1, 0.9]) g.fillRect(Math.round(x + w * at), 0, 2, top);
    // In strips, so that it sways like cloth.
    const strip = 6;
    if (rows > 0) for (let i = 0; i < cloth.width; i += strip) {
      const sway = calm ? 0 : Math.round(Math.sin(this.menuClock * 2.2 + i * 0.05) * 2.5);
      const wide = Math.min(strip, cloth.width - i);
      const [from, to] = [Math.round(x + i * scale), Math.round(x + (i + wide) * scale)];
      g.drawImage(cloth, i, 0, wide, rows, from, top, to - from, Math.round(rows * scale) + sway);
      g.fillStyle = veil(0.1 + 0.1 * Math.sin(i * 0.13 + (calm ? 0 : this.menuClock * 2.2)));
      // The point at the bottom has no cloth to shade.
      g.fillRect(from, top, to - from, Math.round(Math.min(rows, cloth.height - 27) * scale));
    }
    for (const [dy, color] of [[-5, C.ink], [-4, B.sun], [-1, PRIZE.dark]] as const) {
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
    strip(g, foot, width, height - foot);
    const each = width / TEAM_IDS.length;
    const roomy = each > 100;
    const tall = Math.min(...TEAM_IDS.map((id) => fitting(kitOf(id).name, 10, Math.round(each) - lean(30) - 56)));
    TEAM_IDS.forEach((id, i) => {
      const kit = kitOf(id);
      const x = Math.round(i * each);
      const wide = Math.round(each) - lean(30) - 4;
      slab(g, x + 4, foot + 6, wide, 30, plate(kit), kit.trim);
      const badge = logo(kit, 24, C.white);
      g.drawImage(badge, roomy ? x + 20 : Math.round(x + 9 + wide / 2 - badge.width / 2), foot + 8);
      if (!roomy) return;
      drawText(g, kit.city, x + 52, foot + 11, B.white, { shadow: C.ink });
      letter(g, kit.name, x + 51, foot + 21 + (10 - tall) / 2, tall, { top: B.white, edge: B.ink });
    });
    if (this.calm.matches || this.menuClock % 1.1 < 0.75) {
      const text = o.touch ? 'TAP TO START' : o.pad ? 'PRESS ANY BUTTON' : 'PRESS ANY KEY';
      const wide = wideAt(text, 13) + 62;
      // In the corner, clear of the highlights, where there is one to spare.
      const x = Math.round(layout.upright || !o.shot || o.shot.kind === 'open' || o.shot.by < 0 ? mid - wide / 2 : width - wide - 26 - layout.inset.right);
      slab(g, x, foot - 42, wide, 28, B.red, B.gold);
      letter(g, text, x + 20, foot - 35, 13, { top: B.white, edge: B.maroon });
      chevrons(g, x + wide - 22, foot - 32, this.menuClock, B.white, B.blush);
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

  /** Decides which players on parade to draw ahead of time, so that nothing stops when they come on. */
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
  }
  /** Does a little of the next one. False if there are none. */
  private drawCard(list: [Kit, number, number][] | null): boolean {
    if (!this.drawing) {
      const next = list?.shift();
      if (!next) return false;
      const [kit, step, fine] = next;
      const key = cardKey(kit, step, fine);
      if (this.cards.has(key)) return true;
      this.drawing = { key, work: portraying(kit, Pose.Stand, cardAngle(step), fine) };
    }
    const { done, value } = this.drawing.work.next();
    if (done) {
      this.keep(this.drawing.key, value);
      this.drawing = null;
    }
    return true;
  }
  /** The same for the two on a menu, which can't wait as long. */
  private sooner: [Kit, number, number][] = [];
  private drawing: { key: string; work: Generator<void, HTMLCanvasElement> } | null = null;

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
      const sheet = (a: number, color: string) => {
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
      sheet(0, C.ink);
      sheet(3, kit.trim);
      sheet(7, plate(kit));
      g.clip();
      g.fillStyle = this.halftone();
      g.fillRect(x - 40, y - 20, w + 80, h + 40);
      const mark = logo(kit, upright ? 56 : clamp(Math.round(room.w * 0.62), 40, 96), C.white);
      if (upright) {
        g.drawImage(mark, 26, Math.round(y + h / 2 - mark.height / 2 + 4));
        drawText(g, kit.city, 101, y + h / 2 - 14, C.white, { shadow: C.ink });
        letter(g, kit.name, 98, y + h / 2 - 2, Math.min(...TEAM_IDS.map((t) => fitting(kitOf(t).name, 21, width - 196))), { top: C.white, low: B.silver, edge: B.ink, thick: 2 });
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
        g.fillStyle = gleam(0.5 * (1 - age / 0.4));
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
    g.fillStyle = B.steel;
    g.fillRect(0, 0, width, foot);
    g.fillStyle = plate(base);
    g.fillRect(0, low - 6 * fine, width, foot);
    g.fillStyle = base.trim;
    g.fillRect(0, low - 6 * fine - 4, width, 4);
    g.fillStyle = B.navy;
    g.fillRect(0, low + 15, width, foot - low - 15);
    g.fillStyle = B.red;
    g.fillRect(0, low + 15, width, 2);
    // Slanted light along the wall, and dots over all of it.
    for (let x = -60; x < width; x += 74) {
      g.fillStyle = gleam(0.07);
      g.beginPath();
      g.moveTo(x + 60, 0);
      g.lineTo(x + 86, 0);
      g.lineTo(x + 26, low - 6 * fine - 4);
      g.lineTo(x, low - 6 * fine - 4);
      g.fill();
    }
    g.fillStyle = this.halftone();
    g.fillRect(0, 0, width, foot);
    const each = Math.min(width / 3, 230);
    const names = WEARS.map((wear, i) => JERSEYS[dressed(this.home[0], wear).name]![i]!);
    const tall = Math.min(...names.map((n) => fitting(n, 14, each - 50)));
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
      const wide = each - 18;
      slab(g, x - wide / 2 - 4, low + 24, wide, 38, B.mid, isDark(kit) ? kit.jersey : kit.trim);
      drawText(g, wear === 'alternate' ? 'ALTERNATE' : wear.toUpperCase(), x + 5, low + 30, B.pale, { align: 0.5, shadow: C.ink });
      letter(g, names[i]!, x + 5, low + 41 + (14 - tall) / 2, tall, { top: B.sun, low: B.honey, edge: B.ink }, 0.5);
    });
  }

  /** The two teams and everybody's controls, while the ice is made ready. */
  private drawLoading(m: Match, o: Overlay): void {
    const { g, layout } = this;
    const { width, height, inset } = layout;
    const two = m.people[0] && m.people[1];
    const beside = two && width > 700;
    const mid = Math.round(width / 2);
    const wide = Math.min(width - 16, beside ? 700 : 460);
    const left = Math.round(mid - wide / 2);
    const block = two ? 96 : 82;
    const panel = 34 + block * (two && !beside ? 2 : 1) + 56;
    // Three different ones each time.
    const from = Math.floor(m.world.seed % 97);
    const waiting = [0, 1, 2].map((i) => pick(WAITING[this.place], from + i));
    // A short screen does without the name of the rink, and puts everything closer together.
    const short = height - inset.top - inset.bottom < 312;
    const under = short ? 0 : 19;
    const gap = short ? 8 : 14;
    const total = 58 + under + (short ? 2 : 10) + panel + gap + 38;
    this.dim(0.55);
    let y = Math.max(inset.top + 4, Math.round((height - total) / 2));

    // Who is playing, and where.
    const half = Math.round(wide / 2) - lean(54) / 2;
    for (const side of [0, 1] as const) {
      const kit = this.kits[side];
      const come = this.calm.matches ? 0 : clamp(1 - this.screenAge / 0.3, 0, 1) ** 2 * mid;
      const x = side ? mid - lean(54) / 2 : left;
      g.save();
      g.translate(Math.round((side ? 1 : -1) * come), 0);
      slab(g, x, y, half, 54, plate(kit), side ? '' : kit.trim);
      if (side) slab(g, x + half - 11, y, 11, 54, kit.trim);
      const badge = logo(kit, 40, C.white);
      const tight = half < 200;
      const out = side ? x + half - 14 - badge.width : x + (tight ? 21 : 26);
      g.drawImage(badge, out, y + 6);
      const at = side ? out - (tight ? 3 : 8) : out + badge.width + (tight ? 2 : 6);
      const room = half - badge.width - (tight ? 55 : 64);
      drawText(g, kit.city, at, y + 11, C.white, { align: side, shadow: C.ink });
      const tall = Math.min(...this.kits.map((k) => fitting(k.name, 20, room)));
      letter(g, kit.name, at, y + 23 + (20 - tall) / 2, tall, LOOK.white, side);
      g.restore();
    }
    this.starburst(mid, y + 27, 22, 19, C.gold);
    letter(g, 'VS', mid, y + 20, 14, { top: B.white, edge: B.brick }, 0.5);
    y += 58;
    if (!short) {
      tile(g, left + 10, y, wide - 20, under - 4);
      drawText(g, `${o.cup ? `${o.cup} CUP FINAL ` : m.duel ? 'SHOOTOUT ' : ''}${this.atRink}`, mid, y + 4, C.white, { align: 0.5 });
    }
    y += under + (short ? 2 : 10);

    board(g, left, y, wide, panel, 25);
    icon(g, o.touch ? 'sticks' : 'keys', left + 14, y + 8, B.white, B.gold);
    letter(g, 'HOW TO PLAY', left + 36, y + 6, TITLE, LOOK.cool);
    const top = y + 36;
    if (two) {
      const across = beside ? wide / 2 : 0;
      this.howTo(left, top, beside ? across : wide, 0, 'PLAYER 1', o, m.strict);
      this.howTo(left + across, beside ? top : top + block, beside ? across : wide, 1, 'PLAYER 2', o, m.strict);
    } else this.howTo(left, top, wide, m.people[0] ? o.soloSet : 1, '', o, m.strict);
    const keys = PLAYER_KEYS[two ? 0 : o.soloSet];
    const foot = y + panel - 48;
    g.fillStyle = B.steel;
    g.fillRect(left + 14, foot - 5, wide - 28, 1);
    const [pass, shoot] = o.touch ? ['PASS', 'PUNCH'] : two ? ['PASS', 'SHOOT'] : o.pad ? [PADS[o.pad].b1, PADS[o.pad].b2] : [label(keys.b1), label(keys.b2)];
    const [first, second] = m.duel
      ? [['RULES', "THREE SHOTS EACH. DON'T SKATE BACKWARDS"], ['IN GOAL', 'SLIDE ACROSS THE NET AND DIVE LATE']] as const
      : [['FACE-OFF', `PRESS ${pass} AS THE PUCK DROPS`], ['FIGHT', `MASH ${shoot} UNTIL ONE OF YOU FALLS`]] as const;
    const spare = PLAYER_KEYS[o.soloSet === 0 ? 1 : 0];
    const arrows = spare.up === 'ArrowUp' ? 'THE ARROWS' : [spare.up, spare.left, spare.down, spare.right].map((c) => label(c, true)).join('');
    const third = [o.touch || o.pad ? 'PAUSE' : two ? 'ALSO' : 'OR USE',
      o.pad ? PADS[o.pad].pause : o.touch ? 'THE BUTTON IN THE TOP CORNER' : two ? `P PAUSE   ${label(keyAt(MUTE))} MUTE` : `${arrows}, ${label(spare.b2)} AND ${label(spare.b1)}     P PAUSES     ${label(keyAt(MUTE))} MUTES`] as const;
    [first, second, third].forEach(([name, text], i) => {
      g.fillStyle = B.red;
      g.fillRect(left + 16, foot + 3 + i * 13, 3, 5);
      drawText(g, name, left + 24, foot + 2 + i * 13, B.gold);
      drawText(g, text, left + 84, foot + 2 + i * 13, B.white);
    });
    y += panel + gap;
    this.resurfacer(left, y, wide, o.loaded);
    drawText(g, this.calm.matches ? waiting[0]! : pick(waiting, this.screenAge / (LOADING / 3)), left, y + 28, C.white, { shadow: C.ink });
    drawText(g, o.touch ? 'TAP TO SKIP' : `${o.pad ? PADS[o.pad].pick : 'ENTER'} SKIPS`, left + wide, y + 28, B.gold, { align: 1, shadow: C.ink });
  }

  /** One player's controls: how to skate, then what each button does. */
  private howTo(x: number, y: number, wide: number, set: 0 | 1, title: string, o: Overlay, strict: boolean): void {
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
    drawText(g, 'SKATE', x + 26, y + 58, B.white, { align: 0.5 });
    const table = x + 74;
    const cap = o.touch || o.pad ? 15 : Math.max(capWidth(k.b1), capWidth(k.b2));
    const [one, both] = [table + 11 + cap, table + 138 + (cap > 15 ? 10 : 0)];
    drawText(g, this.solo ? 'YOUR SHOTS' : 'WITH THE PUCK', one, y, B.gold);
    drawText(g, this.solo ? 'THEIR SHOTS' : 'WITHOUT IT', both, y, B.gold);
    const row = (at: number, code: string, color: string, a: readonly [string, string], b: readonly [string, string]) => {
      if (o.touch) {
        disc(table + 8, at + 9, 10, C.ink);
        disc(table + 8, at + 8, 9, color);
      } else if (o.pad) this.padButton(o.pad, code === k.b2 ? 'b2' : 'b1', table + 8, at + 8, code === k.b2 ? o.buttons.b2 : o.buttons.b1);
      else this.keycap(code, table, at, o.held.has(code));
      for (const [at2, [first, second]] of [[one, a], [both, b]] as const) {
        drawText(g, first, at2, at + 1, B.white);
        drawText(g, second, at2, at + (this.tall ? 13 : 11), B.pale);
      }
    };
    if (this.solo && o.touch) {
      row(y + 20, k.b2, C.red, ['SHOOT', 'HOLD FOR POWER'], ['DIVE', 'WHILE MOVING']);
      drawText(g, 'STEER TO AIM', one, y + 46, B.pale);
      return;
    }
    if (this.solo) {
      row(y + 15, k.b2, C.red, ['SHOOT', 'HOLD FOR POWER'], ['DIVE', 'WHILE MOVING']);
      row(y + 42, k.b1, C.one, ['SHOOT', 'STEER TO AIM'], ['DIVE', 'EITHER BUTTON']);
      return;
    }
    row(y + 15, k.b2, C.red, ['SHOOT', 'HOLD FOR POWER'], ['HIT', strict ? 'PUCK CARRIER ONLY' : 'BURST OF SPEED']);
    row(y + (this.tall ? 45 : 42), k.b1, C.one, ['PASS', 'HOLD TO AIM IT'], ['SWITCH PLAYER', 'POKE IF CLOSE']);
  }

  /** The machine that cleans the ice, crossing a strip of it as time passes. */
  private resurfacer(x: number, y: number, wide: number, done: number): void {
    const { g } = this;
    const h = 20;
    this.plaque({ x, y, w: wide, h }, B.mist);
    const box = (dx: number, dy: number, w: number, tall: number, color: string) => {
      g.fillStyle = color;
      g.fillRect(Math.round(x + dx), y + dy, w, tall);
    };
    // Scratched ice ahead of it, and wet shining ice behind.
    for (let i = 0; i < wide - 8; i += 9) box(4 + i, 3 + ((i * 7) % 13), 5, 1, ICER.snow);
    const at = Math.round(clamp(done, 0, 1) * (wide - 34));
    box(0, 0, at + 4, h, ICER.clean);
    box(0, 4, at + 4, 1, C.white);
    box(0, 13, at + 4, 1, C.white);
    const jolt = this.calm.matches ? 0 : Math.floor(this.menuClock * 9) % 2;
    const kit = this.kits[0];
    const color = plate(kit);
    box(at + 1, 14, 6, 4, C.ink);
    box(at + 4, 3 + jolt, 26, 12, C.ink);
    box(at + 5, 4 + jolt, 24, 10, color);
    box(at + 5, 10 + jolt, 24, 2, kit.trim);
    box(at + 18, 4 + jolt, 11, 4, ICER.cab);
    box(at + 8, -4 + jolt, 6, 9, C.ink);
    box(at + 9, -3 + jolt, 4, 3, ICER.face);
    box(at + 9, 0 + jolt, 4, 4, kit.trim);
    for (const wheel of [9, 22]) {
      box(at + wheel, 13, 6, 6, C.ink);
      box(at + wheel + 2, 15, 2, 2, ICER.hub);
    }
  }

  private drawTitle(o: Overlay): void {
    const { g, layout } = this;
    // The two who will be on the next screen.
    kitsFor(o.picks, o.wears).forEach((kit, side) => this.hurry(kit, side ? TURN - 5 : 5, this.fineOn('teams', o)));
    const { width, height, inset, upright } = layout;
    if (upright) dusk(g, width, height, height * 0.72, 'foot');
    else dusk(g, width, height, width * 0.66, 'left');
    const low = height - inset.bottom - 26;
    const left = inset.left + (upright ? 14 : 30);
    // The last one is the sound, which is up in the corner instead.
    const lines = (o.menu?.items.length ?? 1) - 1;
    const { top, space, across } = this.titleRoom(lines);
    const oneLine = space < 90 && !upright;
    const size = o.touch ? this.row : 30;
    // Where the sound button starts, which the name has to stay clear of.
    const corner = width - inset.right - size - lean(size) - 16;
    const wide = oneLine ? Math.min(316, corner - left - 24 - nameline(12).width) : Math.min(width - left - 26, upright ? 352 : 316);
    // A phone on its side has room beside the menu instead, on one line, as the players are underneath.
    if (oneLine) {
      const room = corner - left - wide - 24;
      const beside = nameline(clamp(Math.floor(room / 16), 12, 22));
      g.drawImage(beside, Math.round(left + wide + 24 + (room - beside.width) / 2), inset.top + 8);
    } else {
      const mark = wordmark(across);
      const y = inset.top + Math.round((top - inset.top - mark.height) * (upright ? 0.34 : 0.6));
      if (mark.height < space + 10) g.drawImage(mark, upright ? Math.round((width - mark.width) / 2) : left - 6, y);
    }
    if (o.menu) {
      this.drawMenu({ ...o.menu, items: o.menu.items.slice(0, lines) }, top, 0, left, wide);
      this.soundButton(o.menu, lines, o.touch);
    }

    this.ticker(low, height - low);
  }

  /** Whether there is sound, in the corner. What it is set to is spelled out while somebody is on it, and for a moment after it changes. */
  private soundButton(menu: Menu, item: number, touch: boolean): void {
    const text = menu.items[item]!;
    const on = menu.aimed && menu.index === item;
    if (this.heard.text !== text) this.heard = { text, at: this.heard.text ? this.menuClock : -9 };
    const name = text.endsWith('OFF') ? 'mute' : text.endsWith('ON') ? 'sound' : 'hush';
    this.corner(name, on || this.menuClock - this.heard.at <= 1.6 ? text : '', on, item, touch);
  }
  private heard = { text: '', at: -9 };

  /** The same on the opening screen, where the film has no sound until somebody asks for it. */
  private startSound(o: Overlay): void {
    const { width } = this.layout;
    const text = o.hear !== 'ask' ? '' : o.touch ? 'TAP FOR SOUND' : 'CLICK FOR SOUND';
    // The big name comes first where there isn't room for both.
    const snug = !this.layout.upright && (!o.shot || o.shot.kind === 'open') && width < this.layout.height * 1.45;
    this.corner(o.hear === 'on' ? 'sound' : o.hear === 'effects' ? 'hush' : 'mute', snug ? '' : text, false, SOUND_TAP, o.touch);
  }

  private corner(name: 'sound' | 'hush' | 'mute', text: string, on: boolean, item: number, touch: boolean): void {
    const { g, layout } = this;
    const size = touch ? this.row : 30;
    const x = layout.width - layout.inset.right - size - lean(size) - 8;
    const y = layout.inset.top + 8;
    slab(g, x, y, size, size, on ? B.paper : B.navy, on ? B.red : B.line);
    const big = size >= 40 ? 2 : 1;
    icon(g, name, x + Math.round((size + lean(size) * 2 - 13 * big) / 2), y + Math.round((size - 13 * big) / 2), on ? B.navy : B.white, on ? B.red : B.gold, big);
    this.tappable({ x, y, w: size + lean(size), h: size }, item, false);
    if (!text) return;
    const wide = textWidth(text) + 16;
    tile(g, x - wide - 8, y + (size >> 1) - 9, wide, 17);
    drawText(g, text, x - wide, y + (size >> 1) - 4, B.white);
    // The words are part of the button too.
    this.tappable({ x: x - wide - 8, y, w: wide + 8, h: size }, item, false);
  }

  /** Where the main menu starts when it has `count` lines, and how wide the name can be in what is left above it. */
  private titleRoom(count: number): { top: number; space: number; across: number } {
    const { width, height, inset, upright } = this.layout;
    const top = height - inset.bottom - 26 - count * (this.row + 4) - (upright ? 14 : 10);
    const space = top - inset.top - 14;
    return { top, space, across: clamp(Math.min(upright ? width * 0.86 : 320, space / SHAPE), 90, 420) };
  }

  /** Scores and news, running along the bottom. */
  private ticker(y: number, h: number): void {
    const { g, layout } = this;
    const { width } = layout;
    strip(g, y, width, h);
    const news = this.news();
    const head = 104 + layout.inset.left;
    const at = this.calm.matches ? 0 : Math.round(this.menuClock * 30) % news.width;
    g.save();
    g.beginPath();
    g.rect(head - 8, y, width, 26);
    g.clip();
    for (let x = head + 6 - at; x < width; x += news.width) g.drawImage(news, x, y + 4);
    g.restore();
    slab(g, -12, y + 2, head + 6, 24, B.red, '');
    g.drawImage(logo(null, 18), layout.inset.left + 8, y + 4);
    drawText(g, 'AROUND', layout.inset.left + 34, y + (this.tall ? 4 : 6), B.white);
    drawText(g, 'THE RINKS', layout.inset.left + 34, y + 15, B.white);
  }
  private newsPicture: HTMLCanvasElement | null = null;

  /** Everything the ticker has to say, side by side in one long picture. */
  private news(): HTMLCanvasElement {
    if (this.newsPicture) return this.newsPicture;
    const parts: { wide: number; draw: (g: CanvasRenderingContext2D, x: number) => void }[] = [];
    const tag = (text: string) => parts.push({ wide: textWidth(text) + 34, draw: (g, x) => {
      slab(g, x, 3, textWidth(text) + 14, 15, B.gold);
      drawText(g, text, x + 9, 7, B.ink);
    } });
    tag('SCORES');
    for (const [a, for_, b, against, how] of RESULTS) {
      parts.push({ wide: 152 + textWidth(how), draw: (g, x) => {
        ([[a, for_, for_ > against], [b, against, against > for_]] as const).forEach(([id, goals, won], i) => {
          const kit = kitOf(id);
          const at = x + i * 62;
          g.drawImage(logo(kit, 16), at, 1);
          drawText(g, kit.short, at + 22, 7, won ? B.white : B.pale);
          drawText(g, String(goals), at + 45, 7, won ? B.gold : B.pale);
        });
        drawText(g, how, x + 126, 7, B.pale);
      } });
    }
    tag('NEWS');
    for (const line of NEWS) parts.push({ wide: textWidth(line) + 28, draw: (g, x) => {
      drawText(g, line, x, 7, B.silver);
      g.fillStyle = B.red;
      g.fillRect(x + textWidth(line) + 11, 9, 4, 4);
    } });
    const [canvas, g] = makeCanvas(parts.reduce((sum, p) => sum + p.wide, 0), 20);
    let x = 0;
    for (const part of parts) {
      part.draw(g, x);
      x += part.wide;
    }
    return (this.newsPicture = canvas);
  }

  /**
   * The two teams face to face, with the buttons along the bottom. Teams and
   * jerseys share this, so everybody stays put in between. `extra` fills the
   * space that is left: between them, or underneath on an upright screen.
   */
  private faceOff(o: Overlay, title: string, tip: string, kits: readonly [Kit, Kit], big: readonly [string, string], on: readonly [boolean, boolean], turned: readonly [number, number], extra: (r: Rect) => void, need: number): void {
    const { g, layout } = this;
    if (!o.menu) return;
    const { width, height, inset, upright } = layout;
    const mid = Math.round(width / 2);
    const last = Math.min(o.menu.items.length, MENU_END[o.screen] ?? 99);
    const { row } = this;
    const leveled = o.menu.items[2]!.startsWith('DIFFICULTY');
    const setting = leveled ? 2 : -1;
    const stacked = upright && setting >= 0 ? 2 : 1;
    const plateTall = PLATE;
    const { foot, name, floor, top } = this.stand(stacked, need);

    // Each side in its own colours, with a slanted seam between.
    const slope = LEAN * (upright ? 0.5 : 1);
    const cut = (y: number) => mid + (height / 2 - y) * slope;
    const come = this.calm.matches || o.screen !== 'teams' ? 0 : Math.round(clamp(1 - this.screenAge / SLIDE, 0, 1) ** 3 * mid);
    if (come) this.dim(0.72);
    const size = this.modelSize(floor - top - (upright ? TAG + 10 : 0), mid, o.touch);
    // The left one has the seam, so it goes over the other.
    for (const side of [1, 0] as const) {
      const from = side ? Math.floor(cut(foot)) : 0;
      g.drawImage(this.half(kits[side], side, { x: from, y: top, w: side ? width - from : Math.ceil(cut(0)) + 4, h: foot }, cut, floor), from + (side ? come : -come), 0, side ? width - from : Math.ceil(cut(0)) + 4, foot);
    }
    for (const side of [0, 1] as const) {
      const centre = mid + (side ? 1 : -1) * mid * this.apart;
      const x = Math.round(centre + (upright ? (side ? 4 : -4) : 0)) + (side ? come : -come);
      const nod = this.calm.matches ? 0 : this.nod((o.screen === 'teams' ? this.picked[side]! : this.worn[side]!).at);
      g.save();
      this.shadow(x, floor - 2, size.fine * size.dot * 9, size.fine * size.dot * 2);
      g.translate(x, floor + nod);
      g.scale(size.dot, size.dot);
      this.figure(kits[side], 0, 0, this.turning(side, kits[side], size.fine, on[side] && !this.calm.matches && turned[side] > 0.8), size.fine);
      g.restore();
      // Over their heads, whose side it is. The title is in the way on an upright screen, and beside it on a wide one.
      const who = side === 0 ? (o.two ? 'PLAYER 1' : 'YOU') : o.two ? 'PLAYER 2' : 'CPU';
      this.nameTag(who, x, Math.max(floor - 42 * size.fine * size.dot - TAG - 9, inset.top + (upright ? 40 : 6)), side === 0);
    }

    this.heading(title, mid, inset.top + 7);
    // Only two people sharing a keyboard need telling whose keys are whose.
    const told = !!tip && !o.touch && !upright;
    if (told && leveled) {
      tile(g, mid - textWidth(tip) / 2 - 8, inset.top + 40, textWidth(tip) + 18, 13);
      drawText(g, tip, mid + 1, inset.top + 43, B.pale, { align: 0.5 });
    }
    extra(upright ? { x: 6, y: foot - need - 8, w: width - 12, h: need } : { x: mid - (leveled ? 124 : 138), y: inset.top + (told && leveled ? 62 : 46), w: leveled ? 248 : 276, h: name - inset.top - (told && leveled ? 66 : 50) });

    for (const side of [0, 1] as const) {
      const kit = kits[side];
      const wide = Math.min(upright ? mid - 16 : width * 0.4, 330);
      const x = side ? width - inset.right - wide - lean(plateTall) - 5 : inset.left + (upright ? 4 : 12);
      const lit = on[side];
      slab(g, x, name, wide, plateTall, lit ? B.paper : B.navy, side ? '' : lit ? B.red : kit.trim);
      if (side) slab(g, x + wide - 9, name, 9, plateTall, lit ? B.red : kit.trim);
      // Jerseys have longer names, and on an upright phone those need the room that the badge has.
      const badge = upright && !leveled ? null : logo(kit, upright ? 30 : 34, lit ? C.ink : C.white);
      const gap = upright ? 5 : 7;
      const room = wide - (!badge ? 32 : upright ? 24 : 34) - (badge ? badge.height + gap : 0);
      const out = side ? x + wide - (upright ? 12 : 14) - (badge?.width ?? 0) : x + (badge ? (upright ? 16 : 20) : 22);
      if (badge) g.drawImage(badge, out, name + Math.round((plateTall - badge.height) / 2));
      const at = side ? out - (badge ? gap : 0) : out + (badge ? badge.width + gap : 0);
      drawText(g, kit.city, at, name + 7, lit ? B.soft : B.pale, { align: side });
      // The same size whoever is picked, and for both sides.
      const tall = Math.min(...(leveled ? TEAM_IDS.map((id) => kitOf(id).name) : Object.values(JERSEYS).flat()).map((n) => fitting(n, upright ? 17 : 21, room)));
      letter(g, big[side], at, name + 18 + (21 - tall) / 2, tall, lit ? LOOK.dark : { top: B.white, low: B.silver }, side);
      // The arrows either side of whoever can be changed.
      const y = Math.round((top + floor) / 2);
      const near = (upright ? cut(y) : mid) + (side ? 1 : -1) * (upright ? 8 : leveled ? 134 : 146);
      const far = side ? width - inset.right - 6 : inset.left + 6;
      const beat = lit && !this.calm.matches ? Math.round(Math.sin(this.menuClock * 5) * 1.5) : 0;
      for (const way of [-1, 1] as const) {
        const edge = way < 0 ? Math.min(near, far) : Math.max(near, far);
        const ink = { top: lit ? B.sun : B.white, low: lit ? B.amber : B.sky, edge: B.ink, thick: 2 };
        letter(g, way < 0 ? '<' : '>', edge + way * beat, y - 11, 22, ink, way < 0 ? 0 : 1);
      }
      this.tappable({ x: side ? mid : 0, y: top, w: side ? width - mid : mid, h: name + plateTall - top }, side, true);
    }

    // The buttons.
    strip(g, foot, width, height - foot);
    const { y, from, all, back: [x2, w2], go: [x1, w1], even } = this.bar(foot);
    const press = (i: number, x: number, w: number, at: number) => this.line({ x: Math.round(x), y: at, w: Math.round(w), h: row }, o.menu!.items[i]!, i, o.menu!.index === i, even);
    const [back, go] = [last - 1, last - 2];
    const at = y + (stacked - 1) * (row + 5);
    press(back, x2, w2, at);
    press(go, x1, w1, at);
    // Whatever else there is goes between them, or above.
    const wide = upright ? all : Math.min(430, x1 - x2 - w2 - 16);
    const middle = upright ? from + all / 2 : (x2 + w2 + x1) / 2;
    if (setting >= 0) press(setting, middle - wide / 2, wide, y);
    else if (!upright && width > 700 && told) drawText(g, tip, middle, y + row / 2 - 3, B.pale, { align: 0.5 });
  }

  /** The buttons along the bottom, which are in the same place and have the same letters on every screen with a way back and a way on. */
  private bar(foot: number): { y: number; from: number; all: number; back: readonly [x: number, w: number]; go: readonly [x: number, w: number]; even: Even } {
    const { width, inset, upright } = this.layout;
    const { row } = this;
    const [from, to] = [inset.left + (upright ? 6 : 14), width - inset.right - lean(row) - (upright ? 6 : 12)];
    const all = to - from;
    const [w1, w2] = [clamp(all * 0.27, 176, 270), clamp(all * 0.19, 112, 132)];
    const [back, go] = upright ? this.pair(from, all) : [[from, w2], [to - w1, w1]] as const;
    return { y: foot + 6, from, all, back, go, even: this.evenly([['BACK', back[1]], ['PICK JERSEYS', go[1]], ['FACE OFF!', go[1]]], row) };
  }

  /** Says who somebody is, pointing down at their head. Yours is the bright one. */
  private nameTag(who: string, x: number, y: number, mine: boolean): void {
    const { g } = this;
    const tall = TAG - 10;
    const wide = wideAt(who, tall) + 26;
    const face = mine ? B.gold : B.navy;
    for (const [grow, color] of [[2, B.ink], [0, mine ? B.amber : B.navy]] as const) {
      g.fillStyle = color;
      for (let i = 0; i < 6 + grow; i++) g.fillRect(x - 6 - grow + i, y + TAG - 1 + i, (6 + grow - i) * 2, 1);
    }
    slab(g, x - (wide + lean(TAG)) / 2, y, wide, TAG, face);
    letter(g, who, x, y + 5, tall, mine ? LOOK.dark : LOOK.white, 0.5);
  }

  /** Where two buttons next to each other go: the way back on the left, and the way on, which is bigger, under a right thumb. */
  private pair(from: number, all: number): readonly [left: readonly [x: number, w: number], right: readonly [x: number, w: number]] {
    const back = all * 0.34;
    return [[from, back], [from + back + 6, all - back - 6]];
  }

  /** How far from the middle the two of them stand. A little further on a small screen, to be clear of what is between them. */
  private get apart(): number {
    return this.layout.upright ? 0.5 : this.layout.width < 660 ? 0.7 : 0.6;
  }

  /** Where the two of them stand, and the names under them. */
  private stand(stacked: number, need: number): { foot: number; name: number; floor: number; top: number } {
    const { height, inset, upright } = this.layout;
    const foot = height - inset.bottom - stacked * (this.row + 5) - 9;
    const name = foot - (upright ? need + 12 : 0) - PLATE - 10;
    return { foot, name, floor: name + 6, top: inset.top + 40 };
  }

  /** What is behind each of them: their colours, up to the seam. It is a lot to draw, so it is only done when something changes. */
  private readonly halves: { key: string; canvas: HTMLCanvasElement }[] = [];
  private half(kit: Kit, side: Side, { x: from, y: top, w, h: foot }: Rect, cut: (y: number) => number, floor: number): HTMLCanvasElement {
    const { width, detail } = this.layout;
    const key = [kit.name, kit.jersey, kit.plate, width, w, foot, floor, top, detail].join();
    const was = this.halves[side];
    if (was?.key === key) return was.canvas;
    const mid = Math.round(width / 2);
    const slope = (cut(0) - cut(foot)) / foot;
    const [canvas, g] = makeCanvas(w * detail, foot * detail);
    g.imageSmoothingEnabled = false;
    g.scale(detail, detail);
    g.translate(-from, 0);
    const color = plate(kit);
    g.save();
    g.beginPath();
    g.moveTo(cut(0), 0);
    g.lineTo(cut(foot), foot);
    g.lineTo(side ? width : 0, foot);
    g.lineTo(side ? width : 0, 0);
    g.clip();
    g.fillStyle = color;
    g.fillRect(0, 0, width, foot);
    // Slanted light, more of it towards the outside.
    for (let i = 0; i < 7; i++) {
      const x = side ? width - i * mid * 0.17 : i * mid * 0.17;
      g.fillStyle = i % 2 ? shade(color, 0.09) : shade(color, -0.12);
      g.beginPath();
      g.moveTo(x + foot * slope, 0);
      g.lineTo(x + foot * slope + mid * 0.1, 0);
      g.lineTo(x + mid * 0.1, foot);
      g.lineTo(x, foot);
      g.fill();
    }
    const centre = mid + (side ? 1 : -1) * mid * this.apart;
    const mark = logo(kit, 96, '');
    const k = Math.max(1.6, Math.min(3, (floor - top) / 110));
    g.globalAlpha = 0.2;
    g.drawImage(mark, Math.round(centre - (mark.width * k) / 2), Math.round((top + floor) / 2 - (mark.height * k) / 2), mark.width * k, mark.height * k);
    g.globalAlpha = 1;
    g.fillStyle = this.halftone();
    g.fillRect(0, 0, width, foot);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = veil(0.09 * (i + 1));
      g.fillRect(0, foot - 104 + i * 13, width, 13);
    }
    g.restore();
    for (let y = 0; side === 0 && y < foot; y++) {
      const x = Math.round(cut(y));
      g.fillStyle = B.ink;
      g.fillRect(x - 4, y, 8, 1);
      g.fillStyle = y % 2 ? B.paper : B.white;
      g.fillRect(x - 2, y, 4, 1);
    }
    this.halves[side] = { key, canvas };
    return canvas;
  }

  /** How far round each of the two has turned, and when the next step is due. */
  private readonly spins: { key: string; steps: number; due: number }[] = [];
  /** Which way one of them is facing. They only go as fast as the pictures can be drawn. */
  private turning(side: Side, kit: Kit, fine: number, on: boolean): number {
    const start = side ? TURN - 5 : 5;
    const key = cardKey(kit, 0, fine);
    let spin = this.spins[side]!;
    if (spin?.key !== key || !on) spin = this.spins[side] = { key, steps: 0, due: 0 };
    if (!on) return start;
    const at = (by: number) => (start + spin.steps + by) % TURN;
    if (this.menuClock >= spin.due && this.cards.has(cardKey(kit, at(1), fine))) {
      spin.steps++;
      spin.due = Math.max(spin.due, this.menuClock - 1 / 9) + 1 / 9;
    }
    for (const by of [1, 2, 3, 4]) this.hurry(kit, at(by), fine);
    return at(0);
  }

  /** How finely the two of them are drawn on one of their screens. */
  private fineOn(screen: 'teams' | 'jerseys', o: Overlay): number {
    const { floor, top } = this.stand(this.layout.upright && screen === 'teams' && !o.two ? 2 : 1, this.needed(screen));
    return this.modelSize(floor - top - (this.layout.upright ? TAG + 10 : 0), Math.round(this.layout.width / 2), o.touch).fine;
  }
  /** The height of everything between them and the buttons, on an upright screen. */
  private needed(screen: 'teams' | 'jerseys'): number {
    if (screen === 'teams') return this.brief ? 98 : 136;
    return this.brief ? 58 : this.touch ? Math.max(154, Math.ceil(44 * this.layout.unit) * 4 + 14) : 154;
  }
  /** Asks for both pictures of a jersey, front and back. */
  private hurryJersey(kit: Kit, side: Side, o: Overlay): void {
    this.hurry(kit, side ? TURN - 5 : 5, this.fineOn('jerseys', o));
    this.hurry(kit, BACKS[side], this.behind);
  }
  /** How finely they are drawn from the back. */
  private behind = 3;

  /** Asks for a picture that will be needed soon. */
  private hurry(kit: Kit, step: number, fine: number): void {
    const key = cardKey(kit, step, fine);
    if (!this.cards.has(key) && this.drawing?.key !== key) this.sooner.push([kit, step, fine]);
  }

  /** How finely to draw the two of them, and how many times over each dot goes. */
  private modelSize(tall: number, wide: number, touch: boolean): { fine: number; dot: number } {
    // Turning a finely drawn one is slow work for a phone.
    const sizes = touch ? [[3, 3], [3, 2], [4, 1], [3, 1], [2, 1]] : [[4, 3], [3, 3], [4, 2], [3, 2], [4, 1], [3, 1], [2, 1]];
    const [fine, dot] = sizes.find(([a, b]) => a! * b! * 42 <= tall && a! * b! * 20 <= wide) ?? [2, 1];
    return { fine: fine!, dot: dot! };
  }

  private dotted: CanvasPattern | null = null;
  /** Printed dots over a flat colour. */
  private halftone(): CanvasPattern {
    if (!this.dotted) {
      const [canvas, g] = makeCanvas(6, 6);
      g.fillStyle = gleam(0.07);
      g.fillRect(0, 0, 2, 2);
      g.fillRect(3, 3, 2, 2);
      this.dotted = this.g.createPattern(canvas, 'repeat')!;
    }
    return this.dotted;
  }

  /** A picture of each place, with what to expect there. */
  private drawPlaces(o: Overlay): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.5);
    const { upright, width, height, inset } = layout;
    dusk(g, width, height, height * 0.8, 'foot');
    const mid = Math.round(width / 2);
    const n = PLACE_IDS.length;
    const low = height - inset.bottom - this.row - 14;
    this.heading('PICK YOUR RINK', mid, inset.top + 7);
    const { w, h, scale, picture: p, name: strap, words, spots } = planCards(inset.left, width - inset.right, inset.top + 46, low - 10, upright, this.tall);
    PLACE_IDS.forEach((id, i) => {
      const on = o.menu!.index === i || (o.menu!.index === n && o.place === id);
      const { x, y } = spots[i]!;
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
      board(g, x, y, w, h);
      if (on) frame(g, x, y, w, h);
      const [px, py] = [x + p.x, y + p.y];
      g.fillStyle = B.ink;
      g.fillRect(px - 1, py - 1, p.w + 2, p.h + 2);
      const view = VIEWS[id];
      if (view.complete && view.naturalWidth) g.drawImage(view, (168 - p.w / scale) / 2, (86 - p.h / scale) / 2, p.w / scale, p.h / scale, px, py, p.w, p.h);
      if (!on) {
        g.fillStyle = veil(0.45);
        g.fillRect(px, py, p.w, p.h);
      }
      slab(g, x + strap.x, y + strap.y, strap.w, NAME, on ? B.paper : B.navy, on ? B.red : B.line);
      letter(g, PLACES[id].name, x + strap.at, y + strap.y + Math.round((NAME - strap.tall) / 2), strap.tall, on ? LOOK.dark : { top: B.white, low: B.silver });
      words.lines[i]!.forEach((line, k) => drawText(g, line, x + words.x, y + words.y + k * words.step, on ? B.white : B.pale));
      g.restore();
      this.tappable({ x, y, w, h }, i, false);
    });
    strip(g, low, width, height - low);
    const { y, back, even } = this.bar(low);
    this.line({ x: Math.round(back[0]), y, w: Math.round(back[1]), h: this.row }, o.menu.items[n]!, n, o.menu.index === n, even);
  }
  private picking: Place = 'arena';
  private pickedAt = -1;

  /** Whether a phone is too short for everything. */
  private get brief(): boolean {
    return this.layout.upright && this.layout.height < 600;
  }

  private drawTeams(o: Overlay): void {
    const { g } = this;
    const tip = o.two ? 'A D AND < > CHANGE TEAMS' : '';
    const kits = kitsFor(o.picks, o.wears);
    for (const side of [0, 1] as const) {
      const was = (this.picked[side] ??= { id: o.picks[side], at: -1 });
      if (was.id !== o.picks[side]) Object.assign(was, { id: o.picks[side], at: this.menuClock });
    }
    // Whoever is next either way, so that there is no wait for them, and then the next screen.
    const fine = this.fineOn('teams', o);
    for (const side of [0, 1] as const) for (const by of [1, -1]) {
      let i = TEAM_IDS.indexOf(o.picks[side]);
      do i = (i + by + TEAM_IDS.length) % TEAM_IDS.length; while (TEAM_IDS[i] === o.picks[side ? 0 : 1]);
      this.hurry(kitsFor(side ? [o.picks[0], TEAM_IDS[i]!] : [TEAM_IDS[i]!, o.picks[1]], o.wears)[side], side ? TURN - 5 : 5, fine);
    }
    kits.forEach((kit, side) => this.hurryJersey(kit, side as Side, o));
    // Left and right change your own team unless something else is picked out.
    const index = o.menu?.index ?? -1;
    const on = [o.two || (index !== 1 && index !== 2), o.two || index === 1] as const;
    const { brief } = this;
    // Since each changed, or since they came on.
    const since = [0, 1].map((side) => Math.min(this.screenAge, this.menuClock - this.picked[side]!.at)) as [number, number];
    this.faceOff(o, o.two ? 'PICK YOUR TEAMS' : 'PICK YOUR TEAM', tip, kits, [kits[0].name, kits[1].name], on, since, (r) => {
      // How they measure up.
      const step = this.layout.upright ? 25 : 29;
      const mid = Math.round(r.x + r.w / 2);
      const wide = Math.min(r.w - 8, 300);
      const cell = Math.min(20, Math.floor((wide - 74) / 10));
      ([['SPEED', 'speed'], ['SHOT', 'shot'], ['HITS', 'hits'], ['GOALIE', 'goalie']] as const).forEach(([name, key], i) => {
        const y = r.y + i * step;
        const late = this.calm.matches ? 0 : clamp(1 - (this.screenAge - 0.12 - i * 0.05) / 0.16, 0, 1);
        if (late === 1) return;
        slab(g, mid - wide / 2 - 2, y, wide, step - 5, B.navy);
        for (const side of [0, 1] as const) {
          const points = kits[side][key];
          const better = points > kits[side ? 0 : 1][key];
          // The cells fill up one after another when a team changes.
          const shown = this.calm.matches ? 5 : Math.floor((since[side] - 0.1) * 18);
          meter(g, mid + (side ? 34 : -33), y + (step - 5) / 2 - 5, Math.min(points, shown), side ? 1 : -1, cell, 10, better ? B.gold : B.pale);
        }
        drawText(g, name, mid + 2, y + (step - 5) / 2 - 3, B.white, { align: 0.5, shadow: B.ink });
      });
      if (brief) return;
      const top = r.y + 4 * step + 4;
      const lines = [0, 1].map((side) => STYLES[o.picks[side as Side]].scout);
      if (this.layout.upright) {
        tile(g, r.x + 6, top - 2, r.w - 12, 30);
        lines.forEach((line, side) => {
          drawText(g, kits[side as Side].short, r.x + 18, top + 3 + side * 12, B.gold);
          drawText(g, line[0], r.x + 46, top + 3 + side * 12, B.white);
          const from = r.x + 46 + textWidth(line[0]) + 12;
          if (from + textWidth(line[1]) < r.x + r.w - 10) drawText(g, line[1], from, top + 3 + side * 12, B.pale);
        });
        return;
      }
      const gap = this.tall ? 12 : 10;
      const each = gap * 2 + 7;
      const spare = r.h - (top - r.y) - 2;
      const least = 24 + each * 2;
      if (spare < least) return;
      const where = spare >= least + 20;
      board(g, r.x + 4, top, r.w - 8, least + (where ? 20 : 0), 19);
      drawText(g, 'SCOUTING REPORT', mid, top + 7, B.white, { align: 0.5, shadow: B.ink });
      lines.forEach((line, side) => {
        const kit = kits[side as Side];
        const y = top + 27 + side * each;
        g.drawImage(logo(kit, 14, C.white), r.x + 11, y);
        line.forEach((text, i) => drawText(g, text, r.x + 32, y + i * gap, i ? B.white : B.gold));
      });
      if (where) drawText(g, `AT ${kits[0].rink}`, mid, top + least + 3, B.gold, { align: 0.5 });
    }, this.needed('teams'));
  }

  /** How far a card hops when something on it has just changed. */
  private nod(at: number): number {
    return this.calm.matches ? 0 : -Math.round(Math.sin(clamp(1 - (this.menuClock - at) / 0.16, 0, 1) * Math.PI) * 6);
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
    const key = cardKey(kit, step, fine);
    const card = this.cards.get(key) ?? portrait(kit, Pose.Stand, cardAngle(step), fine);
    this.keep(key, card);
    return card;
  }

  /** The last ones used stay at the end of the list, and the first go when there are too many. */
  private keep(key: string, card: HTMLCanvasElement): void {
    this.cards.delete(key);
    if (this.cards.size > 200) this.cards.delete(this.cards.keys().next().value!);
    this.cards.set(key, card);
  }

  /** What each team will wear: from the front on their own side, and from the back beside all four to choose from. */
  private drawJerseys(o: Overlay): void {
    const kits = kitsFor(o.picks, o.wears);
    const free = wearsFor(o.picks, o.wears[0], o.champs.includes(o.picks[1]));
    // The other team changes by itself out of anything too much like yours.
    const worn = [o.wears[0], free.includes(o.wears[1]) ? o.wears[1] : free[0]!] as const;
    for (const side of [0, 1] as const) {
      const now = kits[side].name + worn[side];
      const was = (this.worn[side] ??= { now, at: -1 });
      if (was.now !== now) Object.assign(was, { now, at: this.menuClock });
    }
    const index = o.menu?.index ?? -1;
    const theirs = index === 1 || (index >= 4 + ALL_WEARS.length && !o.menu!.items[index]);
    const tip = o.two ? 'A D AND < > CHANGE JERSEYS' : '';
    const names = [0, 1].map((side) => JERSEYS[kits[side as Side].name]![ALL_WEARS.indexOf(worn[side as Side])]!) as [string, string];
    const { upright } = this.layout;
    this.faceOff(o, o.two ? 'PICK YOUR JERSEYS' : 'PICK YOUR JERSEY', tip, kits, names, [o.two || !theirs, o.two || theirs], [this.screenAge, this.screenAge], (r) => {
      // What it takes to win one can be wider than its board, so that one goes last.
      for (const side of o.note === 'THEIRS LOCKED' ? [0, 1] as const : [1, 0] as const) {
        const mine = Math.floor(r.w * 0.5) - 3;
        const h = upright ? r.h : Math.min(r.h, 284);
        this.locker({ x: r.x + side * (mine + 6), y: r.y, w: side ? r.w - mine - 6 : mine, h }, side, o, kits[side], worn[side], side ? free : closet(o.champs, o.picks[0]));
      }
    }, this.needed('jerseys'));
    for (const side of [0, 1] as const) for (const wear of side ? free : closet(o.champs, o.picks[0])) this.hurryJersey(dressed(o.picks[side], wear), side, o);
  }

  /** One team's jerseys: the one picked, from the back, and all of them to choose from. There is always a place for the championship one, won or not. */
  private locker(r: Rect, side: Side, o: Overlay, kit: Kit, worn: Wear, free: readonly Wear[]): void {
    const { g } = this;
    const { upright } = this.layout;
    const brief = r.h < 90;
    // On a phone on its side there is only room for the choices, so those are big.
    const short = !upright && r.h < 220;
    board(g, r.x, r.y, r.w, r.h, 0, kit.trim === B.white || isDark(kit) ? B.red : kit.trim);
    // Lights behind, so that dark ones stand out.
    if (!brief && !short) {
      const [floor, cx] = upright ? [r.y + r.h - 6, r.x + r.w * 0.29] : [r.y + r.h - TABS - 18, r.x + r.w / 2];
      const [w, h] = [upright ? r.w * 0.5 : r.w - 20, floor - r.y - 9];
      // As big as fits under the edge of the card, helmet and all.
      const fine = (this.behind = upright ? 3 : clamp(Math.floor(h / 43), 2, 4));
      for (let i = 0; i < 6; i++) {
        g.fillStyle = shade(B.wave, [-0.24, -0.1, 0, 0, -0.1, -0.24][i]!);
        g.fillRect(Math.round(cx - w / 2 + (i * w) / 6), r.y + 7, Math.ceil(w / 6), h);
      }
      g.fillStyle = B.mist;
      g.fillRect(Math.round(cx - w / 2), floor - 7, Math.round(w), 5);
      this.shadow(cx, floor - 5, 8 * fine, 3);
      this.figure(kit, cx, floor - 3 + this.nod(this.worn[side]!.at), BACKS[side], fine);
    }
    const n = ALL_WEARS.length;
    const beside = upright && !brief;
    ALL_WEARS.forEach((wear, i) => {
      // In two rows of two, or one under the other.
      const row = i >> 1;
      const box = short ? { y: r.y + 6, h: r.h - 12 } : { y: r.y + r.h - TABS - 8, h: TABS };
      const tab = beside
        ? { x: r.x + r.w * 0.57, y: r.y + 6 + i * ((r.h - 11) / n), w: r.w * 0.41, h: (r.h - 14) / n }
        : { x: r.x + 6 + (i % 2) * ((r.w - 12) / 2), y: box.y + (row * box.h) / 2, w: (r.w - 14) / 2, h: box.h / 2 - 2 };
      const [open, on] = [free.includes(wear), wear === worn];
      const locked = wear === 'champs' && !o.champs.includes(o.picks[side]);
      const { jersey, trim } = dressed(o.picks[side], wear);
      g.globalAlpha = open || locked ? 1 : 0.3;
      if (on) {
        g.fillStyle = B.red;
        g.fillRect(Math.round(tab.x), Math.round(tab.y), Math.round(tab.w), Math.round(tab.h));
      }
      g.fillStyle = on ? B.paper : B.blue;
      g.fillRect(Math.round(tab.x) + 2, Math.round(tab.y) + 2, Math.round(tab.w) - 4, Math.round(tab.h) - 4);
      const [sx, sy] = beside ? [tab.x + 6, tab.y + tab.h / 2 - 13] : [tab.x + tab.w / 2 - 13, tab.y + tab.h / 2 - 19];
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) icon(g, 'shirt', sx + dx, sy + dy, B.ink, B.ink, 2);
      if (locked) {
        // Only its shape can be seen until it is won.
        icon(g, 'shirt', sx, sy, B.night, B.mid, 2);
        icon(g, 'lock', sx + 7, sy + 7, B.gold, B.ink);
      } else icon(g, 'shirt', sx, sy, jersey, trim, 2);
      const label = locked ? 'CUP WIN' : wear === 'alternate' ? 'ALT' : wear.toUpperCase();
      const color = on ? B.navy : locked ? B.gold : B.white;
      // There, two words only fit on two lines.
      if (beside) label.split(' ').forEach((word, k, all) => drawText(g, word, tab.x + 39, tab.y + tab.h / 2 + 2 - all.length * 5 + k * 10, color));
      else drawText(g, label, tab.x + tab.w / 2 + 1, tab.y + tab.h / 2 + 10, color, { align: 0.5 });
      g.globalAlpha = 1;
      if (open || locked) this.tappable(tab, 4 + side * ALL_WEARS.length + i, false);
    });
    if (o.note !== (side ? 'THEIRS LOCKED' : 'LOCKED')) return;
    // What it takes, for anyone who has tried to put it on.
    const at = brief ? r.y - 14 : r.y + 12;
    const lines = ['WIN THE CUP FINAL', `WITH THE ${kitOf(o.picks[side]).name}`];
    const long = Math.max(...lines.map((l) => textWidth(l))) + 14;
    const left = Math.round(clamp(r.x + (upright ? r.w * 0.29 : r.w / 2) - long / 2, r.x + 2, this.layout.width - long - 6));
    tile(g, left, at, long, lines.length * 11 + 5, C.gold);
    lines.forEach((l, i) => drawText(g, l, left + long / 2 + 1, at + 5 + i * 11, i ? B.gold : B.white, { align: 0.5 }));
  }

  private drawPaused(o: Overlay): void {
    const { g, layout } = this;
    this.dim(0.3);
    const { x, y, w, h } = this.timeout(o);
    board(g, x, y, w, h);
    this.heading('TIMEOUT', layout.width / 2, y - 16, 24);
    if (o.menu) this.drawMenu(o.menu, y + 40, 0, x + 20, w - 40 - lean(this.row) + GROW);
  }

  /** Where the board with the pause menu goes. */
  private timeout(o: Overlay): Rect {
    const { layout } = this;
    const h = (o.menu?.items.length ?? 0) * (this.row + 4) + 52;
    const w = Math.min(layout.width - 24, 356);
    return { x: Math.round((layout.width - w) / 2), y: Math.max(layout.inset.top + 24, Math.round((layout.height - h - 10) / 2) + 18), w, h };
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
    // Over the rink, they would cover a replay, a call, who scored, or the score between periods, when there is nothing to steer. The pause button stays.
    const hidden = (this.film || (m && ['goal', 'dead', 'whistle'].includes(w.phase)) || (w.phase === 'break' && !m?.flood)) && !layout.upright;
    if (!fight && !hidden) {
      disc(x, y, stick.r + 3, veil(0.6));
      disc(x, y, stick.r + 1, over(B.pale, 0.7));
      disc(x, y, stick.r - 1, over(B.navy, 0.92));
      // An arrow each way.
      for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        const lit = held && s.dx * ax + s.dy * ay > 0.5;
        g.fillStyle = lit ? B.gold : B.wave;
        for (let i = 0; i < 5; i++) {
          const [px, py] = [x + ax * (stick.r - 6 - i), y + ay * (stick.r - 6 - i)];
          g.fillRect(Math.round(px - (ay ? i : 0)), Math.round(py - (ax ? i : 0)), ay ? i * 2 + 1 : 1, ax ? i * 2 + 1 : 1);
        }
      }
      const knob = stick.r * 0.46;
      disc(x + s.dx * (stick.r - knob * 0.6), y + s.dy * (stick.r - knob * 0.6), knob, B.ink);
      disc(x + s.dx * (stick.r - knob * 0.6), y + s.dy * (stick.r - knob * 0.6) - 1, knob - 2, held ? C.gold : B.pale);
      disc(x + s.dx * (stick.r - knob * 0.6), y + s.dy * (stick.r - knob * 0.6) - 1, knob - 6, held ? B.sun : B.sky);
    }

    const button = (c: { x: number; y: number; r: number }, text: string, color: string, on: boolean, strong: boolean) => {
      const y = c.y + (on ? 3 : 0);
      disc(c.x, c.y + 4, c.r + 1, veil(0.75));
      g.globalAlpha = strong ? 0.96 : 0.6;
      disc(c.x, y, c.r, on ? C.white : shade(color, 0.35));
      disc(c.x, y + 1, c.r - 2, on ? B.silver : shade(color, -0.35));
      disc(c.x, y, c.r - 4, on ? C.white : color);
      if (!on) {
        // Light across the top half.
        g.fillStyle = gleam(0.13);
        g.beginPath();
        g.arc(Math.round(c.x), Math.round(y), c.r - 5, Math.PI, 0);
        g.fill();
      }
      g.globalAlpha = 1;
      const tall = fitting(text, 15, c.r * 1.7);
      letter(g, text, c.x, y - tall / 2, tall, on ? { top: B.navy } : LOOK.white, 0.5);
    };
    const lone = m?.duel ? (m.duel.side === 0 ? 'SHOOT' : 'DIVE') : '';
    const ready = me ? me.burstWait <= 0 : true;
    if (fight) button(b2, 'PUNCH', C.red, touch.holding(2), true);
    else if (m?.flood) {
      if (!m.flood.done) {
        button(b2, 'HONK', C.red, touch.holding(2), true);
        button(b1, 'SKIP', C.blue, touch.holding(1), true);
      }
    }
    else if (!hidden) {
      // There is nobody to pass to in a shootout, so there is one button, and all of that side presses it.
      button(b2, lone || (has ? 'SHOOT' : 'HIT'), C.red, touch.holding(2) || (!!lone && touch.holding(1)), !!lone || (!facing && (has || ready)));
      if (!lone) button(b1, has || facing ? 'PASS' : m ? 'SWAP' : 'POKE', C.blue, touch.holding(1), true);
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
    tile(g, px - 4, py - 3, 22, 22);
    g.fillStyle = C.white;
    g.fillRect(px + 2, py + 1, 4, 14);
    g.fillRect(px + 9, py + 1, 4, 14);
  }

  /** Something won with the cup, shown off under the lights. */
  private drawPrize(team: TeamId, o: Overlay): void {
    const { g, layout } = this;
    const { width, height, inset, upright } = layout;
    const mid = Math.round(width / 2);
    this.dim(0.8);
    const kit = dressed(team, 'champs');
    const menu = this.row + 4;
    const tall = clamp(height - inset.top - inset.bottom - menu - 92, 96, upright ? 250 : 220);
    const total = 50 + tall + 12 + menu;
    const top = Math.max(inset.top + 6, Math.round((height - inset.bottom - total) / 2));
    const wide = Math.min(width - 16, 400);
    const x = Math.round(mid - wide / 2);
    const y = top + 42;
    this.heading('UNLOCKED!', mid, top + 4, fitting('UNLOCKED!', 26, width - 60));
    board(g, x, y, wide, tall, 22, C.gold);
    drawText(g, 'CUP CHAMPIONS', x + 14, y + 8, B.gold);
    // Beams of light, turning slowly behind it.
    const [cx, cy] = [x + Math.round(wide * 0.27), y + Math.round((tall + 22) / 2)];
    const r = { x: x + 8, y: y + 27, w: Math.round(wide * 0.5), h: tall - 35 };
    g.save();
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
    g.clip();
    g.fillStyle = B.blue;
    g.fillRect(r.x, r.y, r.w, r.h);
    const spin = this.calm.matches ? 0 : this.menuClock * 0.25;
    for (let i = 0; i < 12; i += 1) {
      g.fillStyle = i % 2 ? B.steel : B.wave;
      g.beginPath();
      g.moveTo(cx, cy);
      for (const d of [-0.1, 0.1]) g.lineTo(cx + Math.cos((i / 12) * Math.PI * 2 + spin + d) * 400, cy + Math.sin((i / 12) * Math.PI * 2 + spin + d) * 400);
      g.fill();
    }
    const fine = clamp(Math.floor((r.h - 8) / 43), 1, 4);
    this.shadow(cx, r.y + r.h - 6, 8 * fine, 3);
    this.figure(kit, cx, r.y + r.h - 5, this.calm.matches ? 3 : Math.floor(this.menuClock * 7) % TURN, fine);
    g.restore();
    const [tx, room] = [x + Math.round(wide * 0.5) + 20, Math.round(wide * 0.5) - 34];
    const name = JERSEYS[kit.name]![ALL_WEARS.indexOf('champs')]!;
    letter(g, name, tx, y + 36, fitting(name, 18, room), LOOK.prize);
    [`THE ${kit.name}`, 'CHAMPIONSHIP JERSEY'].forEach((l, i) => drawText(g, l, tx, y + 62 + i * 13, B.white));
    if (tall > 110) ["IT'S WITH YOUR", 'OTHER JERSEYS'].forEach((l, i) => drawText(g, l, tx, y + 96 + i * 13, B.pale));
    // The way on is the first in the menu, but on the right.
    const [left, right] = this.pair(x + 6, wide - 26);
    const even = this.evenly((o.menu?.items ?? []).map((text, i) => [text, (i ? left : right)[1]]), this.row);
    for (const [i, [at, w]] of [right, left].entries()) {
      if (o.menu) this.line({ x: Math.round(at), y: y + tall + 14, w: Math.round(w), h: this.row }, o.menu.items[i]!, i, i === o.menu.index, even);
    }
  }

  private drawFinal(m: Match, o: Overlay): void {
    const { layout } = this;
    const { score } = m.world;
    const { beside } = this;
    this.dim(0.3);
    // Leaves the left side free for the winner when there is one.
    const mid = Math.round(layout.width * (beside ? 0.68 : 0.5));
    const winner: Side = score[0] > score[1] ? 0 : 1;
    const solo = m.people[0] !== m.people[1];
    const mine = solo && m.people[winner];
    const title = o.cup && solo ? (mine ? 'CHAMPIONS!' : 'SO CLOSE!') : solo ? (mine ? 'YOU WIN!' : lossLine(Math.abs(score[0] - score[1]), m.world.time)) : `${this.kits[winner].name} WIN!`;
    const menu = (o.menu?.items.length ?? 0) * (this.row + 4);
    const spare = layout.height - layout.inset.bottom - 168 - menu;
    // A short screen has no room for the line above the title.
    const short = spare < 8;
    let y = short ? layout.inset.top + 1 : Math.max(layout.inset.top + 8, Math.round(beside ? spare / 2 : spare * 0.94)) + 16;
    // As big as fits, without crowding whoever is beside it.
    const room = (beside ? layout.width * 0.56 : layout.width - 16) - 60;
    const tall = fitting(title, 30, room);
    if (o.cup && !short) this.slip(`${o.cup} ${CUP}`, mid, y - 17, 0.5, this.kits[winner], 1);
    else if (mine && !short) this.slip(pick(WINS[m.teams[winner]], m.world.time), mid, y - 17, 0.5, this.kits[winner], 1);
    this.heading(title, mid, y + 5 + (30 - tall) / 2, tall);
    y += short ? 46 : 54;
    const wide = this.boxScore(m, y, mid);
    if (o.menu) this.drawMenu(o.menu, y + (short ? 95 : 98), 0, Math.round(mid - wide / 2), wide - lean(this.row) + GROW);
  }

  /** Every control for both players. Pick a square, then press its new key. */
  private drawKeys(o: Overlay): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.5);
    const mid = Math.round(layout.width / 2);
    const wide = Math.min(layout.width - 12, 420);
    const left = mid - Math.round(wide / 2);
    const names = Math.round(wide * 0.31);
    const cell = Math.floor((wide - names - 24) / 2);
    const rows = ACTIONS.length + 1;
    const step = clamp(Math.floor((layout.height - 134) / rows), 22, 27);
    const tall = 58 + rows * step + 60;
    const y = Math.max(8, Math.round((layout.height - tall) / 2));
    board(g, left, y, wide, tall, 29);
    icon(g, 'keys', left + 14, y + 9, B.white, B.gold);
    letter(g, 'CONTROLS', left + 36, y + 8, TITLE, LOOK.cool);
    if (o.asking !== null) drawText(g, 'ESC CANCELS', left + wide - 14, y + 12, B.pale, { align: 1 });
    const top = y + 58;
    const from = left + 12 + names;
    for (const who of [0, 1] as const) {
      const x = from + who * (cell + 4);
      slab(g, x, y + 38, cell - 6, 15, B.mid, who ? B.haze : B.gold);
      drawText(g, KEY_SETS[who]!, x + cell / 2 + 2, y + 42, B.white, { align: 0.5 });
    }
    for (let row = 0; row < rows; row++) {
      const at = top + row * step;
      const first = row * 2;
      // There is one mute key, across both columns.
      const squares = first === MUTE ? [first] : [first, first + 1];
      const mine = squares.includes(o.menu.index);
      g.fillStyle = mine ? B.blue : row % 2 ? B.night : B.row;
      g.fillRect(left + 8, at, wide - 16, step - 2);
      if (mine) {
        g.fillStyle = B.red;
        g.fillRect(left + 8, at, 4, step - 2);
      }
      drawText(g, squareName(first), left + 20, at + (step >> 1) - 4, mine ? B.white : B.pale);
      squares.forEach((i, k) => {
        const code = keyAt(i);
        const r = { x: from + k * (cell + 4), y: at + 1, w: squares.length > 1 ? cell : cell * 2 + 4, h: step - 4 };
        const [on, asking, clash] = [o.menu!.index === i, o.asking === i, o.clash === i];
        if (on || asking || clash) {
          g.fillStyle = clash ? B.gold : B.red;
          g.fillRect(r.x, r.y, r.w, r.h);
          // Red all the way through where the key is already taken.
          g.fillStyle = clash ? B.red : asking && (this.calm.matches || this.menuClock % 0.7 < 0.4) ? B.gold : B.paper;
          g.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
        }
        if (asking) drawText(g, 'PRESS A KEY', r.x + r.w / 2, r.y + (r.h >> 1) - 3, B.ink, { align: 0.5 });
        else this.keycap(code, Math.round(r.x + (r.w - capWidth(code)) / 2), r.y + (r.h >> 1) - 8, o.held.has(code));
        this.tappable(r, i, false);
      });
    }
    const foot = top + rows * step + 6;
    const pair = this.pair(left + 11, wide - 30);
    const even = this.evenly(pair.map(([, w], k) => [o.menu!.items[MUTE + 1 + k]!, w]), 27);
    for (const [k, [x, w]] of pair.entries()) {
      const i = MUTE + 1 + k;
      this.line({ x: Math.round(x), y: foot, w: Math.round(w), h: 27 }, o.menu.items[i]!, i, o.menu.index === i, even);
    }
    if (o.clash !== null) {
      // An error, in a box of its own so that it isn't only the colour that says so.
      const long = Math.min(wide - 12, textWidth(o.note) + 34);
      const x = Math.round(mid - long / 2);
      g.fillStyle = B.red;
      g.fillRect(x, foot + 31, long, 17);
      letter(g, '!', x + 11, foot + 34, 11, { top: B.white }, 0.5);
      drawText(g, o.note, x + 22, foot + 36, B.white);
    } else drawText(g, o.note || (o.asking === null ? 'PICK A KEY TO CHANGE IT' : `NEW KEY FOR ${squareName(o.asking)}`), mid, foot + 37, o.note || o.asking !== null ? B.gold : B.white, { align: 0.5 });
  }
}

/** Where the winners stand at the end, from centre ice, and how far they turn. */
/** How many lines of a menu are for the keys. Any after that are only for clicking. */
/** How long the two halves take to slide together, and how tall the names under them are. */
const SLIDE = 0.22;
const PLATE = 44;
/** How tall the jerseys to choose from are, under the one that is picked. */
const TABS = 94;
/** How tall the signs over the two teams' heads are. */
const TAG = 26;
/** The size of every screen's title. */
const TITLE = 14;
/** How much longer a line of a menu gets when it is picked out. */
const GROW = 14;
const MENU_END: Partial<Record<Overlay['screen'], number>> = { jerseys: 4 };
/** Settings that show everything they can be, as the menu spells them. */
const CHOICES: Record<string, readonly string[]> = { DIFFICULTY: Object.values(LEVEL_NAMES) };
/** The rest of the lines that can be set to something, which only show what it is now. */
const SWITCHES: Record<string, readonly string[]> = { SOUND: ['ON', 'NO MUSIC', 'OFF'] };
const PODIUM = [[-14, 6, -0.25], [-46, -26, -0.5], [2, -40, 0.1]] as const;

/** Pictures in one turn of a player on a card. */
const TURN = 64;
/** The steps that show what is on the back of each of the two. */
const BACKS = [TURN / 2 + 4, TURN / 2 - 4] as const;
const cardAngle = (step: number): number => Math.PI / 2 - 0.2 + (step / TURN) * Math.PI * 2;
const cardKey = (kit: Kit, step: number, fine: number): string => `${kit.name}${kit.jersey}${step}x${fine}`;
/** The steps that the jerseys on parade turn in, from front to back. */
const TURNS = [0, 6, 13, 19, 26, 32];
/** What each highlight is called. */
const CAPTIONS: Partial<Record<Kind, string>> = {
  goal: 'HE SHOOTS, HE SCORES', hit: 'KEEP YOUR HEAD UP', save: 'WHAT A SAVE', fight: "ROUGH 'EM UP", rush: 'GO ON THE ODD-MAN RUSH', teams: 'PICK A SIDE', jerseys: '18 UNIQUE JERSEYS',
  pond: 'OUT ON THE LAKE', classic: 'AND THE CROWD GOES WILD', shootout: '1 ON 1 SHOOTOUT', backyard: 'YOUR OWN BACKYARD RINK', cup: 'WIN THE CUP',
};
/** What each team calls its home, away, alternate and championship sweaters. */
export const JERSEYS: Record<string, readonly [string, string, string, string]> = {
  PRIVATEERS: ['HARBOR BLACK', 'ROAD WHITE', 'TREASURE GOLD', 'GHOST SHIP'],
  HOUNDS: ['LAKEFRONT RED', 'ROAD WHITE', 'MIDNIGHT', 'THE WORKS'],
  MOTORS: ['FOUNDRY RED', 'ROAD WHITE', 'BARE STEEL', 'NIGHT DRIVE'],
  OWLS: ['FORUM RED', 'ROAD WHITE', 'WINTER SKY', 'NORTHERN LIGHTS'],
  PIGEONS: ['UPTOWN BLUE', 'ROAD WHITE', 'OLD COPPER', 'RUSH HOUR'],
  BEAVERS: ['SKYLINE BLUE', 'ROAD WHITE', 'DEEP WOODS', 'MAPLE SYRUP'],
};

/** Size of the corner picture, in dots. */
const INSET = { w: 104, h: 80 };
const WHITE = [1, 1, 1];
const STEAM = [0.45, 0.47, 0.55];
const GREY = [0.62, 0.7, 0.74];
/** The line of an aimed pass, and its dark edge, to show on ice and on paint. */
const TRACER = [1, 0.5, 0.06];
const NIGHT = [0.05, 0.07, 0.24];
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
