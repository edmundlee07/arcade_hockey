import { GOALS, LOSE, REST, RIFFS, THEME, WIN } from './audio/music';
import { Sound } from './audio/sound';
import type { SoundMode } from './audio/sound';
import { BUZZER, HORNS, lengthOf } from './audio/horns';
import { seasonOf } from './data/cup';
import { PLACE_IDS, PLACES } from './data/places';
import type { Place } from './data/places';
import { ALL_WEARS, TEAM_IDS, wearsFor } from './data/teams';
import type { TeamId, Wear } from './data/teams';
import { enlarge, LEVEL_NAMES, LOADING, LOADING_AGAIN, ON_PHONES, PASS, STEP, TWO_PLAYERS } from './data/tuning';
import type { Level } from './data/tuning';
import { ACTIONS, canUse, changeKey, FIXED, isPassing, keyAt, Keyboard, keyLabel, MUTE, PLAYER_KEYS, resetKeys } from './input/keyboard';
import { Gamepads, PADS } from './input/gamepad';
import type { PadPress } from './input/gamepad';
import { Touch } from './input/touch';
import { CLEAR, HIT, ROLL } from './render/credit';
import { Renderer, SOUND_TAP, squareName } from './render/renderer';
import type { Overlay, Sweep } from './render/renderer';
import { HONOURS, LASTS, LIFTED, LINEUPS, LIT, OPENING, STARS, THEIRS } from './render/ceremony';
import type { SceneKind } from './render/ceremony';
import { closet, crown, loadChamps, saveChamps } from './prizes';
import { Reel } from './reel';
import { Replay, WIPE } from './replay';
import { createMatch, isOvertime, passComing, stepMatch } from './sim/match';
import type { Match } from './sim/match';
import { settle } from './sim/quirks';
import { duelWinner, startDuel } from './sim/shootout';
import { threeStars } from './sim/stars';
import { CENTER_X, clamp, goalLineY } from './sim/rink';
import type { Input, World } from './sim/types';
import { createWorld, step } from './sim/world';
import { headingOf, lineOf, plain, scoreLine, team as spokenTeam } from './speech';
import { load, save } from './store';

type Mode = 'demo' | 'one' | 'two' | 'cup' | 'shootout' | 'practice';
type Side = 0 | 1;
/** One line of a menu. `step` is set for lines that change with left and right. */
/** The main button of a screen is white all the time. */
interface Item { text: string; main?: true; pick: () => void; step?: (by: number) => void }

const LEVEL_IDS = Object.keys(LEVEL_NAMES) as Level[];
const SOUND_MODES: readonly SoundMode[] = ['on', 'effects', 'off'];

const seed = (): number => (Math.random() * 2 ** 32) >>> 0;
const blank = (): Input => ({ x: 0, y: 0, b1: false, b2: false });
const anyTeam = (not?: TeamId): TeamId => {
  const list = TEAM_IDS.filter((t) => t !== not);
  return list[Math.floor(Math.random() * list.length)]!;
};
const known = (id: string | null): TeamId | undefined => TEAM_IDS.find((t) => t === id);

/** Recordings to use in place of our own sounds. The game makes its own if there are none. */
const files = import.meta.glob<string>('./audio/recorded/*.mp3', { eager: true, query: '?inline', import: 'default' });
const sound = new Sound(Object.fromEntries(Object.entries(files).map(([path, address]) => [path.slice(path.lastIndexOf('/') + 1, -4), address])));

// Players are hard to follow on a small screen, so there they are bigger. Before anything else is made.
if (Math.min(screen.width, screen.height) < 500) enlarge(ON_PHONES);

let mode: Mode = 'demo';
/** The game that teams are being picked for. */
let chosen: Mode = 'cup';
let level: Level = LEVEL_IDS.find((l) => l === load('level')) ?? 'easy';
/** Where matches are played, and where this one is. Practice and the Cup Final are always in the arena. */
let place: Place = PLACE_IDS.find((p) => p === load('place')) ?? 'arena';
let venue: Place = 'arena';
/** Who is on the ice. */
let teams: [TeamId, TeamId] = ['privateers', 'owls'];
let picks: [TeamId, TeamId] = [known(load('team')) ?? 'privateers', 'owls'];
/** What has been won so far, and anything new still to be shown off. */
let champs = loadChamps();
/** Who has just won it for the first time, until they have been shown what they get. */
let crowned: TeamId | null = null;
/** What a team can wear: the old sweater only once it has been won. */
/** The sweaters asked for: yours, and the other team's. */
let wears: [Wear, Wear] = [closet(champs, picks[0]).find((w) => w === load('wear')) ?? 'home', 'home'];
let match: Match | null = createMatch([false, false], 'normal', seed(), 'normal', ['privateers', 'owls']);
let world: World = match!.world;
const players: [Input, Input] = [blank(), blank()];
const practiceInputs = [players[0]];

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const replay = new Replay();
const renderer = new Renderer(canvas, document.querySelector<HTMLCanvasElement>('#rink')!, match!.teams, replay);
const touch = new Touch();

/** Tips already acted on, so each is only shown until it has been used. */
let learned: { puck: boolean; chase: boolean }[] = [];
let menuIndex = 0;
/** Whether somebody is on that line: with the mouse over it, a finger on it, or keys or a controller. And whether it is keys. */
let aimed = false;
let keyed = false;
/** What a screen reader was last told, and the two places that it finds things. */
const spoken = document.querySelector<HTMLElement>('#say')!;
const buttons = document.querySelector<HTMLElement>('#menu')!;
let told = { screen: '', line: '' };
let telling = false;
let items: Item[] = [];
/** Where the controls screen was opened from. */
let keysFrom: 'title' | 'paused' = 'title';
/** When this screen came up. */
let arrived = 0;
let riff = 0;
/** Seconds left of the loading screen, out of how many, and whether anyone is here to see it. */
let loading = 0;
let wait = LOADING;
/** How long it has gone on past that, for a place that isn't ready. */
let late = 0;
let looking = true;

const overlay: Overlay = {
  screen: 'start', menu: null, touch: matchMedia('(pointer: coarse)').matches, hints: [null, null], soloSet: 0,
  loaded: 0, stats: null, held: new Set(), picks, wears, two: false, asking: null, clash: null, note: '', shot: null, cup: '', scene: null, place, pad: null, buttons: { b1: false, b2: false }, quiet: false, hear: 'ask', credit: 0,
  champs, prize: null,
};
renderer.setTouch(overlay.touch);
renderer.onBlade = (x, y, power, stopping, who) => {
  if (mode !== 'demo') sound.skate(x, y, power, stopping, match ? match.control.includes(who) : who === 0);
};
renderer.show.onBang = () => {
  if (mode !== 'demo') sound.firework();
};
renderer.touches.onTouch = (what, x, y) => {
  if (mode !== 'demo') sound.touch(what, x, y);
};
const keys = new Keyboard(onKey, () => overlay.asking !== null);
overlay.held = keys.held;
const pads = new Gamepads(onPad);
overlay.buttons = pads.held;
showMenu();

/** The highlights behind the first screens. People who asked for less movement get one quiet match instead. */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let reel: Reel | null = null;
/** The kinds of cut take turns. */
const CUTS: readonly Sweep[] = ['slant', 'ice'];

/** The one before, for what it still has to show. */
let lastReel: Reel | null = null;

function startReel(): void {
  reel = calm.matches ? null : new Reel(picks[0], (kind, cast) => renderer.has(kind, cast), lastReel);
  lastReel = reel ?? lastReel;
  if (reel) showShot(reel);
  else overlay.shot = null;
}

function showShot(from: Reel): void {
  const { shot, match: m } = from;
  overlay.shot = shot;
  // The flat ones are drawn over whatever was there.
  if (shot.kind === 'teams' || shot.kind === 'jerseys') return;
  renderer.setTeams(shot.teams, shot.wears, [from.home, renderer.rinkOf(from.home)], '', shot.place);
  renderer.newShot();
  renderer.remember(m.world);
}

function runReel(from: Reel, dt: number): void {
  const w = () => from.match.world;
  const { scene } = from.shot;
  if (from.shot.count === 0 && from.begin()) showShot(from);
  const lifting = scene && scene.age < LIFTED;
  const said = from.run(dt, () => renderer.remember(w()), () => {
    renderer.skate(w(), from.match.inputs);
    for (const e of w().events) renderer.onEvent(e, w());
  }, overlay.screen !== 'start');
  if (lifting && scene.age >= LIFTED) renderer.cupUp(scene);
  if (said === 'swipe') renderer.wipe(CUTS[from.shot.count % CUTS.length]);
  else if (said === 'cut') {
    from.next(overlay.screen !== 'start');
    showShot(from);
  } else if (!renderer.easy) getOn(from, 4);
  // There is more time when the film isn't drawn, but the models of the players need some of it as well.
  else if (renderer.between && ++gaps % (renderer.wanting ? 2 : 6)) getOn(from, 0);
}

/** Finding highlights and getting the rest of the game ready take turns, for so many milliseconds at a time. */
const SPARE = 2.5;
let turns = false;
let rested = 0;
let gaps = 0;
/** Does a little of either, and then rests for `ease` times as long as it took, so that a slow phone still keeps up. */
function getOn(from: Reel, ease: number): void {
  const now = performance.now();
  if (now < rested) return;
  renderer.busy = true;
  // What the film starts with comes before everything else.
  const opening = overlay.credit !== null && !from.finds.open.length;
  if (opening) from.scout(SPARE);
  else if (renderer.hurried || !(turns = !turns) || from.scout(SPARE)) renderer.prepare(performance.now() + SPARE, menuItems('title').length - 1, overlay.screen === 'start' ? from.coming : [{ teams: picks, wears }, ...from.coming]);
  const done = performance.now();
  rested = done + (done - now) * ease;
}

// ------------------------------------------------------------------- menus

function menuItems(screen = overlay.screen): Item[] {
  const audio: Item = {
    text: { on: 'SOUND: ON', effects: 'SOUND: NO MUSIC', off: 'SOUND: OFF' }[sound.mode],
    pick: nextSound,
  };
  const changing: Item[] = overlay.touch ? [] : [{ text: 'CONTROLS', pick: openKeys }];
  const main: Item = { text: 'MAIN MENU', pick: () => start('demo') };
  switch (screen) {
    case 'title': return [
      { text: 'CUP FINAL', main: true, pick: () => openTeams('cup') },
      { text: 'QUICK MATCH', pick: () => openPlaces('one') },
      { text: 'SHOOTOUT', pick: () => openPlaces('shootout') },
      ...(overlay.touch || !TWO_PLAYERS ? [] : [{ text: '2 PLAYERS', pick: () => openPlaces('two') }]),
      { text: 'PRACTICE', pick: () => start('practice') },
      ...changing,
      // Drawn as an icon in the corner, and always the last.
      audio,
    ];
    case 'places': return [
      ...PLACE_IDS.map((id) => ({ text: PLACES[id].name, pick: () => {
        pickPlace(id);
        openTeams(chosen);
      } })),
      { text: 'BACK', pick: () => go('title') },
    ];
    case 'teams': {
      const begin = () => go('jerseys', 2);
      return [
        { text: '', pick: begin, step: (by) => changeTeam(0, by) },
        { text: '', pick: begin, step: (by) => changeTeam(1, by) },
        ...(overlay.two ? [] : [{ text: `DIFFICULTY  < ${LEVEL_NAMES[level]} >`, pick: begin, step: changeLevel }]),
        { text: 'PICK JERSEYS', main: true, pick: begin },
        { text: 'BACK', pick: leaveTeams },
      ];
    }
    case 'jerseys': {
      const begin = () => start(chosen);
      return [
        { text: '', pick: begin, step: (by) => changeWear(0, by) },
        { text: '', pick: begin, step: (by) => changeWear(1, by) },
        { text: 'FACE OFF!', main: true, pick: begin },
        { text: 'BACK', pick: backToTeams },
        // Every jersey can be clicked too. Keys never land on these.
        ...([0, 1] as const).flatMap((side) => ALL_WEARS.map((wear) => ({ text: '', step: (by: number) => changeWear(side, by), pick: () => {
          overlay.note = '';
          if (!closet(champs, picks[side]).includes(wear)) overlay.note = side ? 'THEIRS LOCKED' : 'LOCKED';
          else if (side === 0) wearMine(wear);
          else overlay.wears = wears = [wears[0], wear];
          // On a phone, the start button stays lit.
          menuIndex = side && !overlay.touch ? 1 : 2;
        } }))),
      ];
    }
    case 'paused': return [
      { text: 'KEEP PLAYING', main: true, pick: () => go('play') },
      { text: 'START AGAIN', pick: () => start(mode, false, true) },
      ...changing,
      audio,
      main,
    ];
    case 'prize': return [
      { text: 'WEAR IT NEXT', main: true, pick: () => {
        wearMine('champs');
        showPrize();
      } },
      { text: 'LATER', pick: showPrize },
    ];
    case 'over': return [
      { text: 'REMATCH', main: true, pick: () => start(mode) },
      { text: 'CHANGE TEAMS', pick: () => {
        const same = mode;
        start('demo');
        openTeams(same, false);
      } },
      main,
    ];
    // Two columns: every action for both players, then the mute key, then a last row of buttons.
    case 'keys': return [
      ...Array.from({ length: MUTE + 1 }, (_, i) => ({ text: '', pick: () => askForKey(i) })),
      { text: 'BACK', pick: closeKeys },
      { text: 'RESET TO DEFAULT', pick: () => {
        resetKeys();
        askForKey(null, 'EVERY KEY IS BACK TO DEFAULT');
      } },
    ];
    default: return [];
  }
}

function showMenu(): void {
  items = menuItems();
  menuIndex = Math.min(menuIndex, Math.max(0, items.length - 1));
  const main = items.findIndex((i) => i.main);
  // With no mouse over it and no keys in use, another button goes back to rest.
  if (!aimed && main >= 0 && items[menuIndex]!.text) menuIndex = main;
  overlay.menu = items.length ? { items: items.map((i) => i.text), index: menuIndex, main, aimed } : null;
  // Some screens are set up in two goes, which should be read out as one.
  if (telling) return;
  telling = true;
  queueMicrotask(tell);
}

// ---------------------------------------------------------- for screen readers

/** Has something read out. */
function say(text: string): void {
  // The same words twice running would be missed.
  spoken.textContent = spoken.textContent === text ? `${text}\u00a0` : text;
}

/** Reads out the line that is lit, after what the screen is for if that is new, and keeps a real button for every line. */
function tell(): void {
  telling = false;
  const { screen, menu } = overlay;
  const lines = menu ? menu.items.map((_, i) => lineOf(overlay, i)) : [];
  // The line already says which key it has now.
  const note = / IS NOW /.test(overlay.note) ? '' : plain(overlay.note).replaceAll(' / ', ' or ');
  const line = [overlay.asking === null ? lines[menuIndex] ?? '' : note ? '' : 'Press the new key.', note].filter(Boolean).join('. ');
  const fresh = told.screen !== screen;
  if (fresh || told.line !== line) say([fresh ? headingOf(overlay, teams, world.score, !!match?.duel) : '', line].filter(Boolean).join(' '));
  told = { screen, line };
  const extra = { loading: 'Skip', scene: 'Skip', play: 'Pause' }[screen as string];
  const labels = screen === 'start' ? ['Start', 'Sound on or off'] : extra ? [extra] : lines;
  while (buttons.children.length > labels.length) buttons.lastChild!.remove();
  labels.forEach((label, i) => {
    let button = buttons.children[i] as HTMLButtonElement | undefined;
    if (!button) {
      button = document.createElement('button');
      // Keys belong to the game. These are for swiping through.
      button.tabIndex = -1;
      button.addEventListener('click', () => pickButton(i));
      buttons.append(button);
    }
    if (button.textContent !== label) button.textContent = label;
  });
  // Space shoots, so it mustn't be left on the button that pauses.
  if (screen === 'play' && buttons.contains(document.activeElement)) canvas.focus();
}

function pickButton(i: number): void {
  const { waiting } = sound;
  sound.start();
  looking = true;
  const { screen } = overlay;
  // What is read out next is about the line that was pressed.
  aimed = keyed = true;
  if (i < items.length) menuIndex = i;
  if (screen === 'start') {
    if (i) hear(waiting);
    else {
      overlay.credit = null;
      enter();
    }
  } else if (screen === 'loading') skipLoading();
  else if (screen === 'scene') skipScenes();
  else if (screen === 'play') go('paused');
  // Lines that change with left and right go round and round. Every jersey has a button of its own.
  else if (items[i]?.step && !(screen === 'jerseys' && i > 3)) {
    menuIndex = i;
    nudge(i, 1);
  } else choose(i);
}

function go(screen: Overlay['screen'], index = 0): void {
  overlay.screen = screen;
  overlay.note = '';
  menuIndex = index;
  aimed = keyed;
  arrived = performance.now();
  touch.clear();
  pads.endStep();
  if (screen === 'paused') {
    sound.hush();
    sound.scene(0, 0, 0, 0, 0);
  }
  showMenu();
}

/** Whether this is a part of somebody else's page. */
const embedded = window.self !== window.top;
/** Until the game is started, a swipe over it should move the page that it is on. After that, the game needs them all. */
function yieldSwipes(on: boolean): void {
  canvas.style.touchAction = on ? 'pan-y' : '';
  document.documentElement.style.overscrollBehavior = document.body.style.overscrollBehavior = on ? 'auto' : '';
}
if (embedded) yieldSwipes(true);

/** Whether nothing could be heard yet when a finger or the mouse went down. */
let asked = false;
/** Sound for the opening film, without leaving it. Once there is some, this turns it off and on. */
function hear(first: boolean): void {
  if (!first) mute();
  showMenu();
}

/** Leaves the opening screen. While the credit is up, goes on to the film first. */
function enter(): void {
  if (overlay.credit !== null) {
    if (overlay.credit < HIT && !calm.matches) sound.smash(0);
    overlay.credit = overlay.credit < ROLL ? ROLL : null;
    if (overlay.credit !== null) return;
  }
  yieldSwipes(false);
  sound.tick(true);
  go('title');
  // The flat pictures would hide the menu.
  if (!reel || reel.shot.by >= 0 || reel.shot.kind === 'open') return;
  reel.next(true);
  showShot(reel);
}

/** Every game but the Cup Final can be played in any of the places. */
function openPlaces(game: Mode): void {
  chosen = game;
  go('places', PLACE_IDS.indexOf(place));
}

function pickPlace(id: Place): void {
  overlay.place = place = id;
  save('place', id);
}

function leaveTeams(): void {
  if (chosen === 'cup') go('title');
  else openPlaces(chosen);
}

function openTeams(game: Mode, fresh = true): void {
  chosen = game;
  overlay.two = game === 'two';
  if (fresh) picks = [picks[0], anyTeam(picks[0])];
  overlay.picks = picks;
  backToTeams();
}

function backToTeams(): void {
  go('teams');
  menuIndex = items.findIndex((i) => i.text === 'PICK JERSEYS');
  showMenu();
}

function wearMine(wear: Wear): void {
  wears = [wear, wears[1]];
  overlay.wears = wears;
  save('wear', wear);
}

/** Shows the sweater that came with the cup, if it is the team's first, and then the result. */
function showPrize(): void {
  [overlay.prize, crowned] = [crowned, null];
  if (!overlay.prize) return go('over');
  go('prize');
  sound.unlock();
}

/** The cup is won. */
function collect(): void {
  crowned = champs.includes(teams[0]) ? null : teams[0];
  overlay.champs = champs = crown(champs, teams[0]);
  saveChamps(champs);
}

function changeWear(side: Side, by: number): void {
  overlay.note = '';
  const mine = closet(champs, picks[0]);
  if (side === 0) return wearMine(mine[(mine.indexOf(wears[0]) + by + mine.length) % mine.length]!);
  // The other team can only change into something that stands out from yours.
  const free = wearsFor(picks, wears[0], champs.includes(picks[1]));
  const at = Math.max(0, free.indexOf(wears[1]));
  overlay.wears = wears = [wears[0], free[(at + by + free.length) % free.length]!];
}

function changeTeam(side: Side, by: number): void {
  const other = picks[side === 0 ? 1 : 0];
  let at = TEAM_IDS.indexOf(picks[side]);
  // Both sides in the same shirts would be chaos, so skip that one.
  do at = (at + by + TEAM_IDS.length) % TEAM_IDS.length; while (TEAM_IDS[at] === other);
  picks = picks.with(side, TEAM_IDS[at]!) as [TeamId, TeamId];
  overlay.picks = picks;
  // Not every team has won its last one yet.
  if (!closet(champs, picks[1]).includes(wears[1])) overlay.wears = wears = [wears[0], 'home'];
  if (side !== 0) return;
  save('team', picks[0]);
  if (!closet(champs, picks[0]).includes(wears[0])) wearMine('home');
}

function changeLevel(by: number): void {
  level = LEVEL_IDS[(LEVEL_IDS.indexOf(level) + by + LEVEL_IDS.length) % LEVEL_IDS.length]!;
  save('level', level);
}

function nextSound(): void {
  sound.setMode(SOUND_MODES[(SOUND_MODES.indexOf(sound.mode) + 1) % 3]!);
}

/** What it was before it was turned off. Nothing about sound is kept: every visit starts with it on. */
let unmuted: SoundMode = 'on';
/** Turns the sound off, or back to how it was. */
function mute(): void {
  const { mode } = sound;
  if (mode !== 'off') unmuted = mode;
  sound.setMode(mode !== 'off' ? 'off' : unmuted);
}

function choose(index: number): void {
  sound.tick(true);
  items[index]?.pick();
  showMenu();
}

function nudge(index: number, by: number): void {
  const change = items[index]?.step;
  if (!change) return;
  change(by);
  sound.tick();
  showMenu();
}

// ------------------------------------------------------------ changing keys

function openKeys(): void {
  keysFrom = overlay.screen === 'paused' ? 'paused' : 'title';
  askForKey(null);
  // Starts on shoot, the one people most often want to move.
  go('keys', ACTIONS.indexOf('b2') * 2 + (overlay.soloSet && mode !== 'two' ? 1 : 0));
}

function closeKeys(): void {
  askForKey(null);
  go(keysFrom);
  menuIndex = items.findIndex((i) => i.text === 'CONTROLS');
  showMenu();
}

/** Waits for the new key for one square of the controls screen, or for none. `clash` is for when the last one was no good: the square that has it, or -1. */
function askForKey(square: number | null, note = '', clash: number | null = null): void {
  overlay.asking = square;
  overlay.clash = clash;
  overlay.note = note;
  // So that it is read out as well.
  showMenu();
}

function giveKey(code: string): void {
  const square = overlay.asking!;
  if (code === 'Escape') return askForKey(null);
  const name = keyLabel(code).toUpperCase();
  const refuse = (why: string, clash = -1) => {
    sound.tick();
    askForKey(square, `${name} ${why}. TRY ANOTHER KEY.`, clash);
  };
  const fixed = FIXED[code];
  if (fixed) return refuse(`IS ALREADY TAKEN BY ${fixed}`);
  const taken = canUse(code, square) ? changeKey(square, code) : -1;
  if (taken === -1) return refuse("CAN'T BE USED HERE");
  if (taken !== null) return refuse(`IS ALREADY TAKEN BY ${squareName(taken)}`, taken);
  askForKey(null, `${squareName(square)} IS NOW ${name}`);
  sound.tick(true);
}

// ------------------------------------------------------------------ playing

/** `stay` leaves the menus alone. `quick` goes straight to the face-off. */
function start(next: Mode, stay = false, quick = false): void {
  mode = next;
  const demo = next === 'demo';
  const first = demo ? anyTeam() : picks[0];
  teams = [first, demo ? anyTeam(first) : picks[1]];
  match = next === 'practice' ? null
    : createMatch([!demo, next === 'two'], demo ? 'normal' : level, seed(), demo ? 'normal' : level, teams);
  if (match && next === 'shootout') startDuel(match);
  world = match ? match.world : createWorld([0], seed());
  // In a match that depends on who has the puck.
  if (!match) world.skaters[0]!.eager = true;
  venue = sound.venue = next === 'one' || next === 'two' || next === 'shootout' ? place : 'arena';
  settle(world, venue);
  // Nobody calls penalties on a pond.
  if (match) match.strict = !demo && next !== 'shootout' && !!PLACES[venue].full;
  // Somebody has to clean the ice, and it may as well be you.
  if (match) match.chores = next === 'one' || next === 'cup';
  if (PLACES[venue].full) sound.still();
  learned = [{ puck: false, chase: false }, { puck: false, chase: false }];
  // Everyone sees the controls before a match. Practice has them beside the rink.
  const showKeys = match !== null && !demo && !quick;
  if (!stay && !showKeys) sound.hush();
  replay.forget();
  hold = 0;
  renderer.reset();
  overlay.cup = next === 'cup' ? seasonOf(new Date()) : '';
  overlay.scene = null;
  scenes = [];
  sound.house = overlay.cup ? 1.6 : 1;
  if (demo) startReel();
  else reel = overlay.shot = null;
  if (!reel) {
    renderer.setTeams(teams, demo ? undefined : wears, teams, overlay.cup, venue);
    renderer.remember(world);
  }
  behind = 0;
  // The controls stay up long enough to read the first time, and are only a reminder after that.
  wait = loading = load(lesson()) ? LOADING_AGAIN : LOADING;
  late = 0;
  overlay.loaded = 0;
  if (!stay) go(demo ? 'title' : showKeys ? 'loading' : 'play');
}

/** Shootouts have controls of their own. */
const lesson = (): string => (mode === 'shootout' ? 'seen-shootout' : 'seen-controls');

/** The organ at full size. Nobody brings one to a pond, where there is only a radio during play. */
function organ(...tune: Parameters<Sound['music']>): void {
  if (PLACES[venue].full) sound.music(...tune);
}

/** Counts down the loading screen, then swipes to the face-off. */
function getReady(dt: number): void {
  // Wait for anyone who has gone to another window.
  if (!looking) return;
  const before = loading;
  loading -= dt;
  // Making what is left all at once would be seen as a freeze. This is a few more frames.
  if (loading <= WIPE && before > WIPE && renderer.building && (late += Math.min(dt, 0.1)) < 7) loading = WIPE + 0.001;
  overlay.loaded = Math.min(1, 1 - (loading - WIPE) / (wait - WIPE));
  if (loading <= WIPE && before > WIPE) swipe(overlay.cup ? 'ice' : 'versus');
  if (loading > 0) return;
  save(lesson(), 'yes');
  sound.hush();
  // Nobody turns the lights down on a pond, or for a shootout.
  if (!overlay.cup && (match!.duel || !PLACES[venue].full)) return faceOff();
  sound.music(RIFFS[0]!);
  playScenes(overlay.cup ? OPENING : LINEUPS, faceOff);
}

function faceOff(): void {
  renderer.ready();
  sound.hush();
  sound.slam();
  go('play');
}

// ------------------------------------------- before and after the big matches

/** Scenes still to come, and what happens after the last one. */
let scenes: SceneKind[] = [];
let afterwards = (): void => {};

function playScenes(list: readonly SceneKind[], then: () => void): void {
  scenes = [...list];
  afterwards = then;
  nextScene();
  go('scene');
}

function nextScene(): void {
  const kind = scenes.shift();
  if (!kind) {
    overlay.scene = null;
    renderer.newShot();
    return afterwards();
  }
  const winner = world.score[0] > world.score[1] ? 0 : 1;
  overlay.scene = { kind, winner, mine: match!.people[winner], stars: kind === 'stars' ? threeStars(match!) : undefined, age: 0 };
  renderer.sceneChange(overlay.scene);
  if (kind === 'cup' || kind === 'home' || kind === 'away' || kind === 'mob') sound.roar();
  if (kind === 'shake') sound.respect();
  if (kind === 'lap') sound.music(THEME, true);
}

function runScene(dt: number): void {
  const { scene } = overlay;
  if (!scene || !looking) return;
  const before = scene.age;
  scene.age += dt;
  for (const [i, at] of (LIT[scene.kind] ?? []).entries()) if (before < at && scene.age >= at) {
    sound.spotlight();
    if (scene.kind === 'stars' && scene.stars?.[2 - i]) sound.roar();
  }
  if (scene.kind === 'lift' && before < LIFTED && scene.age >= LIFTED) {
    renderer.cupUp(scene);
    if (scene.mine) {
      sound.roar();
      if (overlay.touch) navigator.vibrate?.(90);
      if (overlay.pad) pads.rumble(500, 0.6);
    }
  }
  const last = LASTS[scene.kind];
  if (before < last - WIPE && scene.age >= last - WIPE) swipe(scenes.length ? (scenes.length % 2 ? 'slant' : 'ice') : world.phase === 'over' ? 'slant' : 'versus');
  if (scene.age >= last) nextScene();
}

/** Goes straight to what comes after the scenes. Not in the first moment, when keys may still be going from the game. */
function skipScenes(): void {
  const { scene } = overlay;
  if (!scene || performance.now() - arrived < 900 || scene.age >= LASTS[scene.kind] - WIPE) return;
  scenes = [];
  scene.age = LASTS[scene.kind] - WIPE - 0.001;
}

/** Cuts the loading screen short. */
function skipLoading(): void {
  if (loading > WIPE) getReady(loading - WIPE);
}

function onKey(code: string): void {
  if (!renderer.works || (overlay.screen === 'start' && isPassing(code))) return;
  overlay.pad = null;
  press(code);
}

/** A controller does the same as keys would, but which ones depends on what is on the screen. */
function onPad(what: PadPress): void {
  if (!looking) return;
  overlay.pad = pads.brand;
  const way = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', yes: 'Space', no: 'Escape', start: 'Space' }[what];
  const { screen } = overlay;
  const steering = way.startsWith('Arrow');
  // Any button starts the game or stops waiting for a key, but leaning on the stick shouldn't.
  if (screen === 'start' || overlay.asking !== null) return steering ? undefined : press('Escape');
  if (screen === 'play') {
    sound.start();
    setTouch(false);
    if (what === 'start') go('paused');
    else if (!steering) skipReplay();
    return;
  }
  // The other button can be tried out while the how-to-play is up.
  if (screen === 'loading' || screen === 'scene') return steering || what === 'no' ? undefined : press('Enter');
  press(screen === 'paused' && what === 'start' ? 'Escape' : way);
}

function press(code: string): void {
  aimed = keyed = true;
  const { waiting } = sound;
  sound.start();
  setTouch(false);
  looking = true;
  if (overlay.screen === 'start') return code === keyAt(MUTE) ? hear(waiting) : enter();
  if (overlay.asking !== null) return giveKey(code);
  if (code === keyAt(MUTE)) {
    mute();
    return showMenu();
  }
  if (code === 'KeyI') {
    overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    return;
  }
  if (overlay.screen === 'scene') {
    if (code === 'Enter' || code === 'Escape') skipScenes();
    return;
  }
  if (overlay.screen === 'loading') {
    if (code === 'Enter') skipLoading();
    else noteKeys(code);
    return;
  }
  const pause = code === 'KeyP' || code === 'Escape';
  if (overlay.screen === 'play') {
    if (pause) go('paused');
    // Enter or either player's buttons move on from a replay.
    else if (code === 'Enter' && match?.flood) match.flood.skip = true;
    else if (code === 'Enter' || PLAYER_KEYS.some((set) => code === set.b1 || code === set.b2)) skipReplay();
    noteKeys(code);
    return;
  }
  // Everything else is a menu.
  const dressing = overlay.screen === 'jerseys';
  const picking = overlay.screen === 'teams' || dressing;
  const move = code === 'ArrowDown' || code === 'KeyS' ? 1 : code === 'ArrowUp' || code === 'KeyW' ? -1 : 0;
  const side = code === 'ArrowRight' || code === 'KeyD' ? 1 : code === 'ArrowLeft' || code === 'KeyA' ? -1 : 0;
  const changing = overlay.screen === 'keys';
  // The places stand side by side, with a button underneath.
  if (overlay.screen === 'places' && (side || move)) {
    const n = PLACE_IDS.length;
    menuIndex = side ? ((menuIndex < n ? menuIndex : PLACE_IDS.indexOf(place)) + side + n) % n : menuIndex < n ? n : PLACE_IDS.indexOf(place);
    if (menuIndex < n) pickPlace(PLACE_IDS[menuIndex]!);
    sound.tick();
    return showMenu();
  }
  // Two buttons side by side.
  if (overlay.screen === 'prize' && (move || side)) {
    menuIndex ^= 1;
    sound.tick();
    showMenu();
  } else if (changing && (move || side)) {
    // The mute key has a row to itself.
    const last = MUTE + 1;
    if (menuIndex === MUTE) menuIndex = move < 0 ? MUTE - 2 : move ? last : MUTE;
    else if (side) menuIndex = menuIndex < MUTE ? menuIndex ^ 1 : menuIndex === last ? last + 1 : last;
    else if (menuIndex >= last) menuIndex = move < 0 ? MUTE : menuIndex - last;
    else menuIndex = menuIndex + move * 2 < 0 ? last + menuIndex : Math.min(MUTE, menuIndex + move * 2);
    sound.tick();
    showMenu();
  } else if (move) {
    // The jersey screen has more to click on than there are lines.
    const order = (dressing ? items.slice(0, 4) : items).map((_, i) => i).filter((i) => !(picking && overlay.two && i < 2));
    const at = order.indexOf(menuIndex);
    menuIndex = at < 0 ? 2 : order[(at + move + order.length) % order.length]!;
    sound.tick();
    showMenu();
  } else if (side && picking && overlay.two) nudge(code.startsWith('Arrow') ? 1 : 0, side);
  else if (side) nudge(items[menuIndex]?.step ? menuIndex : 0, side);
  // Space also shoots, and nobody mashing it at the horn wants a rematch yet.
  else if (code === 'Enter' || (code === 'Space' && ((overlay.screen !== 'over' && overlay.screen !== 'prize') || performance.now() - arrived > 1200))) choose(menuIndex);
  else if (pause && overlay.screen === 'paused') go('play');
  else if (pause && dressing) backToTeams();
  else if (pause && picking) leaveTeams();
  else if (pause && overlay.screen === 'places') go('title');
  else if (pause && changing) closeKeys();
}

/** Remembers which set of keys somebody playing alone is using. */
function noteKeys(code: string): void {
  for (const set of [0, 1] as const) if (Object.values(PLAYER_KEYS[set]).includes(code)) overlay.soloSet = set;
}

/** Shows thumb controls or key hints, whichever was used last. */
function setTouch(on: boolean): void {
  if (overlay.touch === on) return;
  overlay.touch = on;
  touch.clear();
  renderer.setTouch(on);
  showMenu();
}

function away(): void {
  if (overlay.screen === 'play') go('paused');
  touch.clear();
  looking = false;
  sound.suspend();
}
addEventListener('blur', away);
addEventListener('focus', () => {
  looking = true;
  sound.wake();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away();
});
addEventListener('gamepaddisconnected', () => {
  // Flat batteries shouldn't cost anybody a goal.
  if (overlay.pad && overlay.screen === 'play') go('paused');
});
addEventListener('resize', () => renderer.resize());

// A line around the game for whoever gets to it with Tab, until they use it. From then on the lit line shows where they are.
addEventListener('keyup', (e) => {
  if (e.code === 'Tab' || !isPassing(e.code)) document.body.classList.toggle('tabbed', e.code === 'Tab' && document.activeElement === canvas);
});
for (const gone of ['blur', 'pointerdown']) canvas.addEventListener(gone, () => document.body.classList.remove('tabbed'));

canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  looking = true;
  asked = sound.waiting;
  sound.start();
  setTouch(e.pointerType === 'touch');
  if (overlay.touch) overlay.pad = null;
  if (overlay.screen === 'play') {
    const { pads, width } = renderer.layout;
    if (!pads) return;
    const [x, y] = renderer.toGame(e.clientX, e.clientY);
    const p = pads.pause;
    if (x >= p.x && y < p.y + p.h) return go('paused');
    skipReplay();
    // In a fight the whole screen is the button.
    touch.down(e.pointerId, world.phase === 'fight' ? pads.b2.x : x, world.phase === 'fight' ? pads.b2.y : y, pads, width / 2);
    return;
  }
  if (overlay.screen === 'loading') return skipLoading();
  if (overlay.screen === 'scene') return skipScenes();
  highlight(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (overlay.screen === 'play') {
    const { pads } = renderer.layout;
    if (pads && world.phase !== 'fight') touch.move(e.pointerId, ...renderer.toGame(e.clientX, e.clientY), pads);
    return;
  }
  if (e.pointerType !== 'touch') highlight(e);
});
canvas.addEventListener('pointerup', (e) => {
  // Phones only allow sound once a finger lifts.
  sound.start();
  touch.up(e.pointerId);
  const tap = renderer.tapAt(e.clientX, e.clientY);
  if (overlay.screen === 'start') return tap?.item === SOUND_TAP ? hear(asked) : enter();
  if (e.pointerType === 'touch') letGo();
  // Only counts if the finger went down on the same line.
  if (!tap || pressed !== `${overlay.screen}${tap.item}`) return;
  pressed = '';
  if (tap.dir) nudge(tap.item, tap.dir);
  else choose(tap.item);
});
// Some iPhones only count this one as a go-ahead for sound.
canvas.addEventListener('touchend', () => sound.start());
canvas.addEventListener('pointercancel', (e) => {
  touch.up(e.pointerId);
  letGo();
});
canvas.addEventListener('pointerleave', letGo);
// Stops long presses and double taps from selecting or zooming the picture.
canvas.addEventListener('touchstart', (e) => {
  if (!embedded || overlay.screen !== 'start') e.preventDefault();
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

/** Nothing is being pointed at any more. */
function letGo(): void {
  if (!aimed || keyed) return;
  aimed = false;
  showMenu();
}

let pressed = '';
function highlight(e: PointerEvent): void {
  const tap = renderer.tapAt(e.clientX, e.clientY);
  if (e.type === 'pointerdown') pressed = tap ? `${overlay.screen}${tap.item}` : '';
  canvas.style.cursor = tap ? 'pointer' : '';
  if (overlay.screen === 'start') return;
  const over = !!tap && !(tap.dir && e.pointerType === 'touch');
  // A mouse left lying still doesn't take over from the keys.
  if (keyed && !over && e.pointerType !== 'touch') return;
  keyed = false;
  if (!over) return letGo();
  if (!aimed && tap.item === menuIndex) {
    aimed = true;
    return showMenu();
  }
  aimed = true;
  // On a phone, changing a team leaves the start button lit.
  if (!tap || tap.item === menuIndex || (tap.dir && e.pointerType === 'touch')) return;
  menuIndex = tap.item;
  if (overlay.screen === 'places' && tap.item < PLACE_IDS.length) pickPlace(PLACE_IDS[tap.item]!);
  showMenu();
}

/** Swipes back to the match early. */
function skipReplay(): void {
  if (!replay.playing || replay.closing) return;
  replay.skip();
  swipe();
}

function swipe(sweep: Sweep = 'slant'): void {
  renderer.wipe(sweep);
  sound.whoosh();
}

/** Shows each goal again before play goes on. True while that holds up the match. */
function showAgain(): boolean {
  if (replay.playing) {
    const { closing, scored } = replay;
    replay.step();
    if (replay.closing && !closing) swipe();
    if (replay.scored && !scored) sound.roar();
    return replay.playing;
  }
  if (!match || world.phase !== 'goal' || !replay.ready) return false;
  // A shootout keeps moving. Only the goal that wins it is worth another look.
  if (match.duel && duelWinner(match.duel) < 0) return false;
  const left = world.phaseTime;
  if (left <= WIPE && left > WIPE - STEP) swipe();
  // The cut comes just as the celebration would have ended.
  if (left <= STEP) replay.play(world);
  return replay.playing;
}

function tick(): void {
  if (mode === 'two') {
    keys.read([PLAYER_KEYS[0]], players[0]);
    keys.read([PLAYER_KEYS[1]], players[1]);
  } else if (mode !== 'demo') {
    keys.read(PLAYER_KEYS, players[0]);
    touch.read(players[0]);
    if (looking) pads.read(players[0]);
  }
  renderer.aim[0] = players[0].x;
  renderer.aim[1] = players[1].x;

  sound.gust = world.squall.thick;
  if (showAgain()) {
    keys.endStep();
    touch.endStep();
    pads.endStep();
    return;
  }
  const before = world.phase;
  const clock = match?.clock ?? 0;
  // The ice frosts over between periods.
  if (before === 'break' && world.phaseTime <= WIPE && world.phaseTime > WIPE - STEP) swipe('ice');
  renderer.remember(world);
  if (match) stepMatch(match, players);
  else step(world, practiceInputs);
  if (match && mode !== 'demo') replay.record(world);
  keys.endStep();
  touch.endStep();
  pads.endStep();
  renderer.skate(world, match ? match.inputs : practiceInputs);
  const solo = mode !== 'two' && mode !== 'practice';
  for (const e of world.events) {
    const ours = !solo || e.side !== 1;
    renderer.onEvent(e, world, ours);
    if (mode === 'demo') continue;
    const team = teams[e.side === 1 ? 1 : 0];
    sound.play(e, ours, team);
    // Everything stops for a blink, so the big ones feel big.
    if (e.type === 'hit' && e.on !== undefined) hold = 0.07;
    if (e.type === 'goal') {
      hold = 0.1;
      say(`Goal, ${spokenTeam(team)}! ${scoreLine(teams, world.score)}.`);
      if (ours) organ(GOALS[(world.score[0] + world.score[1]) % GOALS.length]!, false, lengthOf(HORNS[team].blasts) - 0.1);
    }
    if (e.type in BUZZ && overlay.touch) navigator.vibrate?.(BUZZ[e.type]!);
    // Controllers are bigger than phones, and need longer to get going.
    if (e.type in BUZZ && overlay.pad) pads.rumble(60 + BUZZ[e.type]! * 4, Math.min(1, 0.35 + BUZZ[e.type]! / 90));
  }
  if (mode === 'demo') {
    // The background match starts over without disturbing any menu in front of it.
    if (world.phase === 'over') start('demo', true);
    return;
  }
  if (world.phase !== before) stoppage(before);
  if (match) {
    const left = Math.ceil(match.clock);
    if (world.phase === 'play' && !isOvertime(match) && left < Math.ceil(clock) && left > 0 && left <= (match.duel ? 3 : 5)) sound.count(left);
  }
  teach();
  if (match && world.phase === 'over' && overlay.screen === 'play') {
    if (overlay.cup) {
      const mine = world.score[0] > world.score[1];
      if (mine) collect();
      playScenes(mine ? HONOURS : THEIRS, showPrize);
    }
    else if (PLACES[venue].full && !match.duel) playScenes(STARS, () => go('over'));
    else go('over');
  }
}

/** A short buzz for the big moments, on phones that can. */
const BUZZ: Record<string, number> = { penalty: 30, trip: 25, glass: 60, hot: 30, golden: 30, honk: 15, hit: 35, goal: 90, horn: 60, punch: 12, post: 20, gloves: 40 };

/** The organ fills the gaps between plays. */
function stoppage(before: World['phase']): void {
  if (world.phase === 'lineup') sound.slam();
  if (before === 'drop' && world.phase === 'play') renderer.faceWon(world);
  if (world.phase === 'break') say(`End of the ${['first', 'second', 'third'][match!.period - 1] ?? 'last'} period. ${scoreLine(teams, world.score)}.`);
  // Everything waits for the horn to finish.
  const horn = lengthOf(BUZZER.blasts);
  if (world.phase === 'break') organ(REST, false, horn);
  // Nerves: no organ until it is all over.
  else if (match?.duel && world.phase !== 'over') return;
  else if (world.phase === 'lineup' && before !== 'break') organ(RIFFS[riff++ % RIFFS.length]!);
  else if (world.phase === 'over') {
    const won = mode === 'two' || world.score[0] > world.score[1];
    sound.music(won ? WIN : LOSE, false, before === 'play' && !match?.duel ? horn + 0.1 : 0.9);
    renderer.finale(world, won);
    sound.whoosh();
  }
}

/** Whether anybody here has ever aimed a pass. */
let aimedOnce: 'no' | 'soon' | 'yes' = load('aimed') === 'yes' ? 'yes' : 'no';
/** Shows what the two buttons do, until each has been used once. */
function teach(): void {
  for (const side of [0, 1] as const) {
    const me = match ? match.control[side] : side === 0 ? 0 : -1;
    const input = players[side];
    const used = learned[side]!;
    if (me < 0 || !(match ? match.people[side] : true)) {
      overlay.hints = overlay.hints.with(side, null) as [string | null, string | null];
      continue;
    }
    const k = PLAYER_KEYS[mode === 'two' ? side : overlay.soloSet];
    const [b1, b2] = overlay.pad ? [PADS[overlay.pad].b1, PADS[overlay.pad].b2] : [keyLabel(k.b1), keyLabel(k.b2)];
    const has = world.puck.owner === me;
    const passing = passComing(world, side);
    const alone = !match || !!match.duel;
    let tip: string | null = null;
    if (world.phase === 'play') {
      if (has && input.b2) used.puck = true;
      if (!has && !passing && !alone && input.b1) used.chase = true;
      // How to aim a pass is only explained until somebody has done it once.
      const aiming = has ? world.skaters[me]!.aim : -1;
      if (aimedOnce === 'soon' && aiming < 0) save('aimed', (aimedOnce = 'yes'));
      if (aiming > PASS.tap) {
        // And then nothing is in the way of the line.
        if (aimedOnce !== 'yes') {
          aimedOnce = 'soon';
          tip = 'STEER THE LINE - LET GO TO PASS';
        }
      } else if (has && used.puck && aimedOnce === 'no') tip = `HOLD ${overlay.touch ? 'PASS' : b1} TO AIM A PASS`;
      else if (has && !used.puck) tip = overlay.touch ? 'HOLD SHOOT FOR POWER' : !alone ? `${b2} SHOOT   ${b1} PASS` : `${b2} SHOOT - HOLD FOR POWER`;
      else if (!has && !passing && !alone && !used.chase && !overlay.touch) tip = `${b1} SWITCH PLAYER   ${b2} HIT`;
    }
    overlay.hints = overlay.hints.with(side, tip) as [string | null, string | null];
  }
}

let last = performance.now();
let behind = 0;
let frames = 0;
let busy = 0;
let since = last;
let slowSeconds = 0;
/** Seconds the match stands still after a big moment. */
let hold = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  // After a hiccup, catch up at most a quarter of a second.
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  const begin = performance.now();
  pads.poll(dt);
  // Browsers don't count a controller's buttons as a go-ahead for sound.
  overlay.quiet = overlay.pad !== null && sound.blocked;
  // A match between computer players carries on behind the first menus.
  const moving = () => overlay.screen === 'play' || (mode === 'demo' && !reel && overlay.screen !== 'keys' && overlay.screen !== 'start');
  const running = moving();
  if (running) {
    const still = Math.min(hold, dt);
    hold -= still;
    behind += dt - still;
    while (behind >= STEP && moving() && hold <= 0) {
      behind -= STEP;
      tick();
    }
  }
  if (overlay.screen === 'loading') getReady(dt);
  if (overlay.screen === 'scene') runScene(dt);
  overlay.hear = sound.waiting ? 'ask' : sound.mode;
  if (overlay.screen === 'start' || overlay.screen === 'title' || overlay.screen === 'places' || overlay.screen === 'teams' || overlay.screen === 'jerseys' || overlay.screen === 'loading') sound.music(THEME, true);
  sound.update();
  if (overlay.credit !== null) {
    const was = overlay.credit;
    overlay.credit += Math.min(dt, 0.05);
    if (was < HIT && overlay.credit >= HIT && !calm.matches) sound.smash(ROLL - HIT);
    if (overlay.credit >= CLEAR) overlay.credit = null;
  }
  listen(running ? dt : 0);
  if (reel && renderer.covered(overlay)) {
    // Nobody can see the highlights, so they wait, and there is more time for the two in front.
    getOn(reel, renderer.hurried ? 1 : 5);
    renderer.draw(reel.match.world, reel.match, reel.blend, 0, overlay, touch);
  } else if (reel) {
    runReel(reel, Math.min(dt, 0.1));
    renderer.draw(reel.match.world, reel.match, reel.blend, dt * reel.speed, overlay, touch);
  } else renderer.draw(world, match, Math.min(1, behind / STEP), running ? dt : 0, overlay, touch);
  measure(now, performance.now() - begin);
}

/** The rink around the play, and a crowd that gets louder as the puck nears a net. */
function listen(dt: number): void {
  const { puck } = world;
  const me = world.skaters[match ? Math.max(0, match.control[0]) : 0]!;
  if (overlay.screen !== 'play' || mode === 'demo') return;
  const live = world.phase === 'play' && !replay.playing;
  const away = Math.min(...([0, 1] as const).map((side) => Math.hypot(puck.x - CENTER_X, puck.y - goalLineY(side))));
  // Skating is heard from halfway between the puck and whoever is being played.
  sound.scene(dt, live && me.down <= 0 ? Math.hypot(me.vx, me.vy) : 0, live && match ? clamp(1 - (away - 60) / 200, 0, 1) : 0, (puck.x + me.x) / 2, (puck.y + me.y) / 2);
  // Nobody plays through a shootout. It is too tense for that.
  const ours = mode !== 'two' && world.skaters[puck.owner]?.side === 0;
  sound.accompany(dt, live && !match?.duel, ours && !!match && puck.y - goalLineY(1) < 290);
}

/** Frames that took most of the time there is, and for how many seconds running that was a lot of them. */
let heavy = 0;
let hardSeconds = 0;

function measure(now: number, ms: number): void {
  frames++;
  busy += ms;
  if (ms > 11) heavy++;
  if (now - since < 1000) return;
  const fps = Math.round((frames * 1000) / (now - since));
  // Struggling for three seconds running: drop the extras, keep the speed.
  // A steady 30 with little to do is a phone saving its battery, and nothing would make it faster.
  const slow = fps < 45 && !(fps > 28 && fps < 32 && busy / frames < 8);
  // The first screens never stop getting things ready, but in bits too small to matter after the first few seconds.
  const fair = reel ? now > 6000 : renderer.settled && sound.ready;
  slowSeconds = slow && fair && !document.hidden ? slowSeconds + 1 : 0;
  // The film behind the menus is the hardest part, so it goes down to half speed before anything is left out.
  hardSeconds = reel && !renderer.easy && now > 3000 && !document.hidden && (slow || heavy > frames / 6) ? hardSeconds + 1 : 0;
  if (hardSeconds >= 2) {
    renderer.easy = true;
    hardSeconds = slowSeconds = 0;
  }
  if (slowSeconds >= 3) {
    renderer.simplify();
    slowSeconds = 0;
  }
  if (overlay.stats) overlay.stats = { fps, ms: busy / frames };
  frames = busy = heavy = 0;
  since = now;
}

// Lets the game open without a connection once it is on a home screen.
// Embedded pages may refuse even to be asked, and then it just won't work offline.
if (import.meta.env.PROD && location.protocol !== 'file:') {
  try {
    navigator.serviceWorker?.register('./sw.js').catch(() => {});
  } catch { /* not allowed here */ }
}

renderer.remember(world);
// The first picture is the slowest, as everything in it has to be made.
// Starting it a moment late lets the page say so first.
if (renderer.works) {
  requestAnimationFrame(() => setTimeout(() => {
    startReel();
    frame(performance.now());
    void sound.startAlone();
    document.getElementById('wait')?.remove();
  }));
  canvas.focus();
} else {
  // Better to say so than to let somebody into a game that they can't see.
  for (const it of [canvas, document.querySelector('#rink')!, spoken, buttons]) it.remove();
  const sorry = document.querySelector<HTMLElement>('#wait')!;
  const why = document.createElement('span');
  why.textContent = 'Sorry, this browser can\u2019t show the game. It is drawn in 3D, which needs WebGL 2.';
  const what = document.createElement('span');
  what.textContent = 'Try an up-to-date Chrome, Safari, Firefox or Edge, or turn on graphics acceleration in this one\u2019s settings.';
  sorry.className = 'sorry';
  sorry.replaceChildren(sorry.querySelector('b')!, why, what);
}
