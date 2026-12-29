import { Sound } from './audio/sound';
import { STEP } from './data/tuning';
import type { Level } from './data/tuning';
import { Keyboard, PLAYER_KEYS } from './input/keyboard';
import { COMBOS, Renderer } from './render/renderer';
import type { Overlay } from './render/renderer';
import { createMatch, stepMatch } from './sim/match';
import type { Match } from './sim/match';
import type { Input, World } from './sim/types';
import { createWorld, step } from './sim/world';

type Mode = 'demo' | 'one' | 'two' | 'practice';
const LEVEL_NAMES: readonly Level[] = ['easy', 'normal', 'hard'];

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new Renderer(canvas);
const sound = new Sound();
sound.muted = load('muted') === '1';

const seed = (): number => (Math.random() * 2 ** 32) >>> 0;
const blank = (): Input => ({ x: 0, y: 0, b1: false, b2: false });

let mode: Mode = 'demo';
let level: Level = LEVEL_NAMES.find((l) => l === load('level')) ?? 'easy';
let match: Match | null = createMatch([false, false], 'normal', seed());
let world: World = match!.world;
const players: [Input, Input] = [blank(), blank()];
const practiceInputs = [players[0]];

/** Tips already acted on, so each is only shown until it has been used. */
let learned: { puck: boolean; chase: boolean }[] = [];
let cameFrom: Overlay['screen'] = 'title';
let menuIndex = 0;

const overlay: Overlay = {
  screen: 'title', menu: null, muted: sound.muted, touch: false, hints: [null, null], soloSet: 0,
  stats: null, held: new Set(), combosDone: [],
};
const keys = new Keyboard(onKey);
overlay.held = keys.held;
showMenu();

function menuItems(): string[] {
  const audio = sound.muted ? 'SOUND: OFF' : 'SOUND: ON';
  switch (overlay.screen) {
    case 'title': return [`1 PLAYER  < ${level.toUpperCase()} >`, '2 PLAYERS', 'PRACTICE', 'KEYBOARD TEST'];
    case 'paused': return ['KEEP PLAYING', 'START AGAIN', audio, 'MAIN MENU'];
    case 'over': return ['REMATCH', 'MAIN MENU'];
    default: return [];
  }
}

function showMenu(): void {
  const items = menuItems();
  overlay.menu = items.length ? { items, index: menuIndex } : null;
}

function go(screen: Overlay['screen'], index = 0): void {
  overlay.screen = screen;
  menuIndex = index;
  showMenu();
}

function start(next: Mode): void {
  mode = next;
  match = next === 'practice' ? null
    : createMatch([next !== 'demo', next === 'two'], next === 'demo' ? 'normal' : level, seed());
  world = match ? match.world : createWorld([0], seed());
  learned = [{ puck: false, chase: false }, { puck: false, chase: false }];
  renderer.reset();
  renderer.remember(world);
  behind = 0;
  go(next === 'demo' ? 'title' : 'play');
}

function choose(index: number): void {
  sound.tick(true);
  switch (overlay.screen) {
    case 'title':
      if (index === 3) openKeyTest();
      else start((['one', 'two', 'practice'] as const)[index]!);
      break;
    case 'paused':
      if (index === 0) go('play');
      else if (index === 1) start(mode);
      else if (index === 2) toggleSound();
      else start('demo');
      break;
    case 'over':
      start(index === 0 ? mode : 'demo');
      break;
  }
}

function toggleSound(): void {
  sound.setMuted(!sound.muted);
  overlay.muted = sound.muted;
  save('muted', sound.muted ? '1' : '0');
  showMenu();
}

function openKeyTest(): void {
  cameFrom = overlay.screen;
  overlay.combosDone = COMBOS.map(() => false);
  go('keys');
}

function onKey(code: string): void {
  sound.start();
  if (code === 'KeyM') return toggleSound();
  if (code === 'KeyI') {
    overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    return;
  }
  const pause = code === 'KeyP' || code === 'Escape';
  if (overlay.screen === 'play') {
    if (pause) go('paused');
    for (const set of [0, 1] as const) if (Object.values(PLAYER_KEYS[set]).includes(code)) overlay.soloSet = set;
    return;
  }
  if (overlay.screen === 'keys') {
    COMBOS.forEach((combo, i) => {
      if (combo.every((c) => keys.held.has(c))) overlay.combosDone = overlay.combosDone.with(i, true);
    });
    if (code === 'Escape') go(cameFrom, 3);
    return;
  }
  // Everything else is a menu.
  const count = overlay.menu?.items.length ?? 0;
  const move = code === 'ArrowDown' || code === 'KeyS' ? 1 : code === 'ArrowUp' || code === 'KeyW' ? -1 : 0;
  const side = code === 'ArrowRight' || code === 'KeyD' ? 1 : code === 'ArrowLeft' || code === 'KeyA' ? -1 : 0;
  if (move) {
    menuIndex = (menuIndex + move + count) % count;
    sound.tick();
    showMenu();
  } else if (side && overlay.screen === 'title' && menuIndex === 0) {
    level = LEVEL_NAMES[(LEVEL_NAMES.indexOf(level) + side + 3) % 3]!;
    save('level', level);
    sound.tick();
    showMenu();
  } else if (code === 'Enter' || code === 'Space') choose(menuIndex);
  else if (pause && overlay.screen === 'paused') go('play');
}

function away(): void {
  if (overlay.screen === 'play') go('paused');
  sound.suspend();
}
addEventListener('blur', away);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away();
});
addEventListener('resize', () => renderer.resize());
canvas.addEventListener('pointermove', (e) => {
  const at = renderer.menuAt(e.clientX, e.clientY);
  canvas.style.cursor = at < 0 ? '' : 'pointer';
  if (at >= 0 && at !== menuIndex && e.pointerType !== 'touch') {
    menuIndex = at;
    showMenu();
  }
});
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  if (e.pointerType === 'touch') {
    // No thumb controls yet, but a tap shows how fast it runs on this phone.
    if (overlay.touch) overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    overlay.touch = true;
    return;
  }
  sound.start();
  const at = renderer.menuAt(e.clientX, e.clientY);
  if (at >= 0) choose(at);
});

function tick(): void {
  if (mode === 'two') {
    keys.read([PLAYER_KEYS[0]], players[0]);
    keys.read([PLAYER_KEYS[1]], players[1]);
  } else if (mode !== 'demo') keys.read(PLAYER_KEYS, players[0]);
  renderer.aim[0] = players[0].x;
  renderer.aim[1] = players[1].x;

  renderer.remember(world);
  if (match) stepMatch(match, players);
  else step(world, practiceInputs);
  keys.endStep();
  renderer.skate(world, match ? match.inputs : practiceInputs);
  const solo = mode === 'one';
  for (const e of world.events) {
    renderer.onEvent(e);
    if (mode !== 'demo') sound.play(e, !solo || e.side !== 1);
  }
  if (mode !== 'demo') teach();
  if (match && world.phase === 'over') {
    if (mode === 'demo') start('demo');
    else if (overlay.screen === 'play') go('over');
  }
}

/** Shows what the two buttons do, until each has been used once. */
function teach(): void {
  for (const side of [0, 1] as const) {
    const me = match ? match.control[side] : side === 0 ? 0 : -1;
    const input = players[side];
    const known = learned[side]!;
    if (me < 0 || !(match ? match.people[side] : true)) {
      overlay.hints = overlay.hints.with(side, null) as [string | null, string | null];
      continue;
    }
    const k = PLAYER_KEYS[mode === 'two' ? side : overlay.soloSet];
    const [b1, b2] = [k.b1.slice(3), k.b2.slice(3)];
    const has = world.puck.owner === me;
    let tip: string | null = null;
    if (world.phase === 'play') {
      if (has && input.b2) known.puck = true;
      if (!has && match && input.b1) known.chase = true;
      if (has && !known.puck) tip = match ? `${b2} SHOOT   ${b1} PASS` : `${b2} SHOOT - HOLD FOR POWER`;
      else if (!has && match && !known.chase) tip = `${b1} SWITCH PLAYER   ${b2} BURST`;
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

function frame(now: number): void {
  requestAnimationFrame(frame);
  // After a hiccup, catch up at most a quarter of a second.
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  const begin = performance.now();
  const moving = () => overlay.screen === 'play' || overlay.screen === 'title';
  const running = moving();
  if (running) {
    behind += dt;
    while (behind >= STEP && moving()) {
      behind -= STEP;
      tick();
    }
  }
  renderer.draw(world, match, Math.min(1, behind / STEP), running ? dt : 0, overlay);
  measure(now, performance.now() - begin);
}

function measure(now: number, ms: number): void {
  frames++;
  busy += ms;
  if (now - since < 1000) return;
  const fps = Math.round((frames * 1000) / (now - since));
  // Struggling for three seconds running: drop the extras, keep the speed.
  slowSeconds = fps < 45 && !document.hidden ? slowSeconds + 1 : 0;
  if (slowSeconds >= 3) renderer.effects.enabled = false;
  if (overlay.stats) overlay.stats = { fps, ms: busy / frames };
  frames = busy = 0;
  since = now;
}

function load(key: string): string | null {
  try {
    return localStorage.getItem(`arcade-hockey-${key}`);
  } catch {
    return null;
  }
}

function save(key: string, value: string): void {
  try {
    localStorage.setItem(`arcade-hockey-${key}`, value);
  } catch {
    // Private browsing: the setting just won't be remembered.
  }
}

renderer.remember(world);
requestAnimationFrame(frame);
canvas.focus();
