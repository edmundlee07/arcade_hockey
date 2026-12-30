import { Booth } from './audio/booth';
import { Captions } from './audio/captions';
import { GOALS, LOSE, REST, RIFFS, THEME, WIN } from './audio/music';
import { Sound } from './audio/sound';
import type { SoundMode } from './audio/sound';
import { Sticks } from './audio/sticks';
import { TEAM_IDS } from './data/teams';
import type { TeamId } from './data/teams';
import { LOADING, STEP } from './data/tuning';
import type { Level } from './data/tuning';
import { ACTIONS, canUse, Keyboard, keyLabel, PLAYER_KEYS, setKeys } from './input/keyboard';
import type { KeySet } from './input/keyboard';
import { Touch } from './input/touch';
import { combos, Renderer } from './render/renderer';
import { BOARDS } from './render/scoreboard';
import type { Overlay, Sweep } from './render/renderer';
import { Replay, WIPE } from './replay';
import { createMatch, isOvertime, stepMatch } from './sim/match';
import type { Match } from './sim/match';
import { CENTER_X, clamp, goalLineY } from './sim/rink';
import type { Input, World } from './sim/types';
import { createWorld, step } from './sim/world';
import { load, save } from './store';

type Mode = 'demo' | 'one' | 'two' | 'practice';
type Side = 0 | 1;
/** One line of a menu. `step` is set for lines that change with left and right. */
interface Item { text: string; pick: () => void; step?: (by: -1 | 1) => void }

const LEVEL_NAMES: readonly Level[] = ['easy', 'normal', 'hard'];
const SOUND_MODES: readonly SoundMode[] = ['on', 'effects', 'off'];

const seed = (): number => (Math.random() * 2 ** 32) >>> 0;
const blank = (): Input => ({ x: 0, y: 0, b1: false, b2: false });
const anyTeam = (not?: TeamId): TeamId => {
  const list = TEAM_IDS.filter((t) => t !== not);
  return list[Math.floor(Math.random() * list.length)]!;
};
const known = (id: string | null): TeamId | undefined => TEAM_IDS.find((t) => t === id);

const sound = new Sound();
sound.mode = SOUND_MODES.find((m) => m === load('sound')) ?? 'on';
const booth = new Booth();
const captions = new Captions();
captions.on = load('captions') !== 'off';
const sticks = new Sticks();

let mode: Mode = 'demo';
let level: Level = LEVEL_NAMES.find((l) => l === load('level')) ?? 'easy';
let picks: [TeamId, TeamId] = [known(load('team')) ?? 'privateers', 'owls'];
let match: Match | null = createMatch([false, false], 'normal', seed(), 'normal', ['privateers', 'owls']);
let world: World = match!.world;
const players: [Input, Input] = [blank(), blank()];
const practiceInputs = [players[0]];

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const replay = new Replay();
const renderer = new Renderer(canvas, document.querySelector<HTMLCanvasElement>('#rink')!, match!.teams, replay);
const touch = new Touch();
renderer.setBoard(Math.max(0, BOARDS.findIndex((b) => b.name === load('board'))));

/** Tips already acted on, so each is only shown until it has been used. */
let learned: { puck: boolean; chase: boolean }[] = [];
let menuIndex = 0;
let items: Item[] = [];
/** While keys are being changed: the ones chosen so far. */
let newKeys: string[] | null = null;
let riff = 0;
/** Seconds left of the loading screen, and whether anyone is here to see it. */
let loading = 0;
let looking = true;

const overlay: Overlay = {
  screen: 'start', menu: null, touch: matchMedia('(pointer: coarse)').matches, hints: [null, null], soloSet: 0,
  loaded: 0, stats: null, held: new Set(), combosDone: [], picks, two: false, asking: null, caption: null,
};
renderer.setTouch(overlay.touch);
renderer.onBlade = (x, y, power, stopping) => {
  if (mode !== 'demo') sound.skate(x, y, power, stopping);
};
renderer.show.onBang = () => {
  if (mode !== 'demo') sound.firework();
};
const keys = new Keyboard(onKey);
overlay.held = keys.held;
showMenu();

// ------------------------------------------------------------------- menus

function menuItems(): Item[] {
  const audio: Item = {
    text: { on: 'SOUND: ON', effects: 'SOUND: NO MUSIC', off: 'SOUND: OFF' }[sound.mode],
    pick: nextSound,
  };
  const words: Item = { text: `COMMENTARY: ${captions.on ? 'ON' : 'OFF'}`, pick: nextWords };
  const main: Item = { text: 'MAIN MENU', pick: () => start('demo') };
  switch (overlay.screen) {
    case 'title': return [
      { text: overlay.touch ? 'PLAY' : '1 PLAYER', pick: () => openTeams(false) },
      ...(overlay.touch ? [] : [{ text: '2 PLAYERS', pick: () => openTeams(true) }]),
      { text: 'PRACTICE', pick: () => start('practice') },
      ...(overlay.touch ? [] : [{ text: 'KEYS', pick: openKeys }]),
      audio,
      words,
    ];
    case 'teams': {
      const begin = () => start(overlay.two ? 'two' : 'one');
      return [
        { text: '', pick: begin, step: (by) => changeTeam(0, by) },
        { text: '', pick: begin, step: (by) => changeTeam(1, by) },
        ...(overlay.two ? [] : [{ text: `LEVEL  < ${level.toUpperCase()} >`, pick: begin, step: changeLevel }]),
        { text: 'FACE OFF!', pick: begin },
        { text: 'BACK', pick: () => go('title') },
      ];
    }
    case 'paused': return [
      { text: 'KEEP PLAYING', pick: () => go('play') },
      { text: 'START AGAIN', pick: () => start(mode, false, true) },
      ...(match ? [{ text: `SCORES < ${BOARDS[renderer.board]!.name} >`, pick: () => changeBoard(1), step: changeBoard }] : []),
      audio,
      words,
      main,
    ];
    case 'over': return [
      { text: 'REMATCH', pick: () => start(mode) },
      { text: 'CHANGE TEAMS', pick: () => {
        const two = mode === 'two';
        start('demo');
        openTeams(two, false);
      } },
      main,
    ];
    default: return [];
  }
}

function showMenu(): void {
  items = menuItems();
  menuIndex = Math.min(menuIndex, Math.max(0, items.length - 1));
  overlay.menu = items.length ? { items: items.map((i) => i.text), index: menuIndex } : null;
}

function go(screen: Overlay['screen'], index = 0): void {
  overlay.screen = screen;
  menuIndex = index;
  touch.clear();
  if (screen === 'paused') {
    sound.hush();
    sound.scene(0, 0, 0, 0, 0);
    captions.clear();
  }
  showMenu();
}

function openTeams(two: boolean, fresh = true): void {
  overlay.two = two;
  if (fresh) picks = [picks[0], anyTeam(picks[0])];
  overlay.picks = picks;
  go('teams');
  menuIndex = items.findIndex((i) => i.text === 'FACE OFF!');
  showMenu();
}

function changeTeam(side: Side, by: -1 | 1): void {
  const other = picks[side === 0 ? 1 : 0];
  let at = TEAM_IDS.indexOf(picks[side]);
  // Both sides in the same shirts would be chaos, so skip that one.
  do at = (at + by + TEAM_IDS.length) % TEAM_IDS.length; while (TEAM_IDS[at] === other);
  picks = picks.with(side, TEAM_IDS[at]!) as [TeamId, TeamId];
  overlay.picks = picks;
  if (side === 0) save('team', picks[0]);
}

function changeLevel(by: -1 | 1): void {
  level = LEVEL_NAMES[(LEVEL_NAMES.indexOf(level) + by + 3) % 3]!;
  save('level', level);
}

function changeBoard(by: -1 | 1): void {
  renderer.setBoard((renderer.board + by + BOARDS.length) % BOARDS.length);
  save('board', BOARDS[renderer.board]!.name);
}

function nextSound(): void {
  sound.setMode(SOUND_MODES[(SOUND_MODES.indexOf(sound.mode) + 1) % 3]!);
  save('sound', sound.mode);
}

function nextWords(): void {
  captions.on = !captions.on;
  captions.clear();
  save('captions', captions.on ? 'on' : 'off');
}

function choose(index: number): void {
  sound.tick(true);
  items[index]?.pick();
  showMenu();
}

function nudge(index: number, by: -1 | 1): void {
  const change = items[index]?.step;
  if (!change) return;
  change(by);
  sound.tick();
  showMenu();
}

// ------------------------------------------------------------ changing keys

function openKeys(): void {
  overlay.combosDone = combos().map(() => false);
  newKeys = overlay.asking = null;
  go('keys');
}

function askForKey(): void {
  const n = newKeys!.length;
  if (n === ACTIONS.length * 2) {
    const set = (from: number) =>
      Object.fromEntries(ACTIONS.map((a, i) => [a, newKeys![from + i]])) as unknown as KeySet;
    setKeys([set(0), set(ACTIONS.length)]);
    openKeys();
    return;
  }
  const what = { up: 'UP', left: 'LEFT', down: 'DOWN', right: 'RIGHT', b2: 'SHOOT AND HIT', b1: 'PASS AND SWITCH' }[ACTIONS[n % ACTIONS.length]!];
  overlay.asking = `PLAYER ${n < ACTIONS.length ? 1 : 2}: PRESS THE KEY FOR ${what}`;
}

function onKeysScreen(code: string): void {
  if (newKeys) {
    if (code === 'Escape') openKeys();
    else if (canUse(code) && !newKeys.includes(code)) {
      newKeys.push(code);
      sound.tick(true);
      askForKey();
    }
    return;
  }
  combos().forEach((combo, i) => {
    if (combo.every((c) => keys.held.has(c))) overlay.combosDone = overlay.combosDone.with(i, true);
  });
  if (code === 'Enter') {
    newKeys = [];
    askForKey();
  } else if (code === 'Delete' || code === 'Backspace') {
    setKeys(null);
    openKeys();
  } else if (code === 'Escape') go('title', 3);
}

// ------------------------------------------------------------------ playing

/** `stay` leaves the menus alone. `quick` goes straight to the face-off. */
function start(next: Mode, stay = false, quick = false): void {
  mode = next;
  const demo = next === 'demo';
  const first = demo ? anyTeam() : picks[0];
  const teams: [TeamId, TeamId] = [first, demo ? anyTeam(first) : picks[1]];
  match = next === 'practice' ? null
    : createMatch([!demo, next === 'two'], demo ? 'normal' : level, seed(), demo ? 'normal' : level, teams);
  world = match ? match.world : createWorld([0], seed());
  learned = [{ puck: false, chase: false }, { puck: false, chase: false }];
  // Everyone sees the controls before a match. Practice has them beside the rink.
  const showKeys = match !== null && !demo && !quick;
  if (!stay && !showKeys) sound.hush();
  replay.forget();
  captions.clear();
  hold = 0;
  renderer.setTeams(teams);
  renderer.reset();
  renderer.remember(world);
  behind = 0;
  loading = LOADING;
  overlay.loaded = 0;
  if (!stay) go(demo ? 'title' : showKeys ? 'loading' : 'play');
  if (!match || demo) return;
  if (showKeys) captions.say(booth.welcome(match));
  else booth.reset(match);
}

/** Counts down the loading screen, then swipes to the face-off. */
function getReady(dt: number): void {
  // Wait for anyone who has gone to another window.
  if (!looking) return;
  const before = loading;
  loading -= dt;
  overlay.loaded = Math.min(1, 1 - (loading - WIPE) / (LOADING - WIPE));
  if (loading <= WIPE && before > WIPE) swipe('versus');
  if (loading > 0) return;
  sound.hush();
  sound.slam();
  go('play');
}

/** Cuts the loading screen short. */
function skipLoading(): void {
  if (loading > WIPE) getReady(loading - WIPE);
}

function onKey(code: string): void {
  sound.start();
  setTouch(false);
  looking = true;
  if (overlay.screen === 'start') {
    sound.tick(true);
    return go('title');
  }
  if (overlay.screen === 'keys') return onKeysScreen(code);
  if (code === 'KeyM') {
    nextSound();
    return showMenu();
  }
  if (code === 'KeyI') {
    overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    return;
  }
  // B looks through the score boxes, unless somebody plays with it.
  if (code === 'KeyB' && match && (overlay.screen === 'play' || overlay.screen === 'paused')
    && !PLAYER_KEYS.some((set) => Object.values(set).includes(code))) {
    changeBoard(1);
    return showMenu();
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
    else if (code === 'Enter' || PLAYER_KEYS.some((set) => code === set.b1 || code === set.b2)) skipReplay();
    noteKeys(code);
    return;
  }
  // Everything else is a menu.
  const picking = overlay.screen === 'teams';
  const move = code === 'ArrowDown' || code === 'KeyS' ? 1 : code === 'ArrowUp' || code === 'KeyW' ? -1 : 0;
  const side = code === 'ArrowRight' || code === 'KeyD' ? 1 : code === 'ArrowLeft' || code === 'KeyA' ? -1 : 0;
  if (move) {
    do menuIndex = (menuIndex + move + items.length) % items.length;
    while (picking && overlay.two && menuIndex < 2);
    sound.tick();
    showMenu();
  } else if (side && picking && overlay.two) nudge(code.startsWith('Arrow') ? 1 : 0, side);
  else if (side) nudge(items[menuIndex]?.step ? menuIndex : 0, side);
  else if (code === 'Enter' || code === 'Space') choose(menuIndex);
  else if (pause && overlay.screen === 'paused') go('play');
  else if (pause && picking) go('title');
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
  captions.clear();
  sound.suspend();
}
addEventListener('blur', away);
addEventListener('focus', () => (looking = true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away();
});
addEventListener('resize', () => renderer.resize());

canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  looking = true;
  sound.start();
  setTouch(e.pointerType === 'touch');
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
  if (overlay.screen === 'keys') return go('title');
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
  if (overlay.screen === 'start') {
    sound.tick(true);
    return go('title');
  }
  const tap = renderer.tapAt(e.clientX, e.clientY);
  // Only counts if the finger went down on the same line.
  if (!tap || pressed !== `${overlay.screen}${tap.item}`) return;
  pressed = '';
  if (tap.dir) nudge(tap.item, tap.dir);
  else choose(tap.item);
});
canvas.addEventListener('pointercancel', (e) => touch.up(e.pointerId));
// Stops long presses and double taps from selecting or zooming the picture.
canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

let pressed = '';
function highlight(e: PointerEvent): void {
  const tap = renderer.tapAt(e.clientX, e.clientY);
  if (e.type === 'pointerdown') pressed = tap ? `${overlay.screen}${tap.item}` : '';
  canvas.style.cursor = tap ? 'pointer' : '';
  // On a phone, changing a team leaves the start button lit.
  if (!tap || tap.item === menuIndex || (tap.dir && e.pointerType === 'touch')) return;
  menuIndex = tap.item;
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
    if (!replay.playing) captions.clear();
    return replay.playing;
  }
  if (!match || world.phase !== 'goal' || !replay.ready) return false;
  const left = world.phaseTime;
  if (left <= WIPE && left > WIPE - STEP) swipe();
  // The cut comes just as the celebration would have ended.
  if (left <= STEP) {
    replay.play(world);
    if (replay.playing) captions.say(booth.replay());
  }
  return replay.playing;
}

function tick(): void {
  if (mode === 'two') {
    keys.read([PLAYER_KEYS[0]], players[0]);
    keys.read([PLAYER_KEYS[1]], players[1]);
  } else if (mode !== 'demo') {
    keys.read(PLAYER_KEYS, players[0]);
    touch.read(players[0]);
  }
  renderer.aim[0] = players[0].x;
  renderer.aim[1] = players[1].x;

  if (showAgain()) {
    keys.endStep();
    touch.endStep();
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
  renderer.skate(world, match ? match.inputs : practiceInputs);
  const solo = mode === 'one';
  for (const e of world.events) {
    const ours = !solo || e.side !== 1;
    renderer.onEvent(e, world, ours);
    if (mode === 'demo') continue;
    sound.play(e, ours);
    // Everything stops for a blink, so the big ones feel big.
    if (e.type === 'hit' && e.on !== undefined) hold = 0.07;
    if (e.type === 'goal') {
      hold = 0.1;
      if (ours) sound.music(GOALS[(world.score[0] + world.score[1]) % GOALS.length]!, false, 1.3);
    }
    if (overlay.touch && e.type in BUZZ) navigator.vibrate?.(BUZZ[e.type]!);
  }
  if (mode === 'demo') {
    // The background match starts over without disturbing any menu in front of it.
    if (world.phase === 'over') start('demo', true);
    return;
  }
  if (world.phase !== before) stoppage(before);
  if (overlay.screen === 'play') for (const k of sticks.watch(world, STEP)) sound.knock(k);
  if (match) {
    const line = booth.watch(match, world.events, STEP);
    if (line) captions.say(line);
    const left = Math.ceil(match.clock);
    if (world.phase === 'play' && !isOvertime(match) && left < Math.ceil(clock) && left > 0 && left <= 5) sound.count(left);
  }
  teach();
  if (match && world.phase === 'over' && overlay.screen === 'play') go('over');
}

/** A short buzz for the big moments, on phones that can. */
const BUZZ: Record<string, number> = { hit: 35, goal: 90, punch: 12, post: 20, gloves: 40 };

/** The organ fills the gaps between plays. */
function stoppage(before: World['phase']): void {
  if (world.phase === 'lineup') sound.slam();
  if (before === 'drop' && world.phase === 'play') renderer.faceWon(world);
  if (world.phase === 'break') sound.music(REST);
  else if (world.phase === 'lineup' && before !== 'break') sound.music(RIFFS[riff++ % RIFFS.length]!);
  else if (world.phase === 'over') {
    const won = mode === 'two' || world.score[0] > world.score[1];
    sound.music(won ? WIN : LOSE, false, 0.9);
    renderer.finale(world, won);
    sound.whoosh();
  }
}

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
    const [b1, b2] = [keyLabel(k.b1), keyLabel(k.b2)];
    const has = world.puck.owner === me;
    let tip: string | null = null;
    if (world.phase === 'play') {
      if (has && input.b2) used.puck = true;
      if (!has && match && input.b1) used.chase = true;
      if (has && !used.puck) tip = overlay.touch ? 'HOLD SHOOT FOR POWER' : match ? `${b2} SHOOT   ${b1} PASS` : `${b2} SHOOT - HOLD FOR POWER`;
      else if (!has && match && !used.chase && !overlay.touch) tip = `${b1} SWITCH PLAYER   ${b2} HIT`;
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
  // A match between computer players carries on behind the first menus.
  const moving = () => overlay.screen === 'play' || (mode === 'demo' && overlay.screen !== 'keys' && overlay.screen !== 'start');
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
  if (overlay.screen === 'title' || overlay.screen === 'teams' || overlay.screen === 'loading') sound.music(THEME, true);
  sound.update();
  captions.update(dt);
  overlay.caption = captions.now;
  listen(running ? dt : 0);
  renderer.draw(world, match, Math.min(1, behind / STEP), running ? dt : 0, overlay, touch);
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
}

function measure(now: number, ms: number): void {
  frames++;
  busy += ms;
  if (now - since < 1000) return;
  const fps = Math.round((frames * 1000) / (now - since));
  // Struggling for three seconds running: drop the extras, keep the speed.
  slowSeconds = fps < 45 && renderer.settled && sound.ready && !document.hidden ? slowSeconds + 1 : 0;
  if (slowSeconds >= 3) renderer.simplify();
  if (overlay.stats) overlay.stats = { fps, ms: busy / frames };
  frames = busy = 0;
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
requestAnimationFrame(frame);
canvas.focus();
