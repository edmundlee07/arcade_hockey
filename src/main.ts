import { demoInput } from './ai/demo';
import { Sound } from './audio/sound';
import { STEP } from './data/tuning';
import { Keyboard, PLAYER_KEYS } from './input/keyboard';
import { COMBOS, Renderer } from './render/renderer';
import type { Overlay } from './render/renderer';
import type { Input, World } from './sim/types';
import { createWorld, step } from './sim/world';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new Renderer(canvas);
const sound = new Sound();
sound.muted = load('muted') === '1';

const newRink = (): World => createWorld([0], (Math.random() * 2 ** 32) >>> 0);
let world = newRink();
const inputs: Input[] = [{ x: 0, y: 0, b1: false, b2: false }];
let cameFrom: 'title' | 'paused' = 'title';

const overlay: Overlay = {
  screen: 'title', muted: sound.muted, touch: false, hint: null, stats: null,
  held: new Set(), combosDone: [],
};

const keys = new Keyboard(onKey);
overlay.held = keys.held;

function play(): void {
  world = newRink();
  renderer.remember(world);
  overlay.screen = 'play';
  overlay.hint = 'move';
}

function onKey(code: string): void {
  sound.start();
  if (code === 'KeyM') {
    sound.setMuted(!sound.muted);
    overlay.muted = sound.muted;
    save('muted', sound.muted ? '1' : '0');
    return;
  }
  if (code === 'KeyI') {
    overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    return;
  }
  const start = code === 'Enter' || code === 'Space';
  const pause = code === 'KeyP' || code === 'Escape';
  switch (overlay.screen) {
    case 'title':
      if (start) play();
      else if (code === 'KeyT') openKeyTest('title');
      break;
    case 'play':
      if (pause) overlay.screen = 'paused';
      break;
    case 'paused':
      if (start || pause) overlay.screen = 'play';
      else if (code === 'KeyR') play();
      else if (code === 'KeyT') openKeyTest('paused');
      break;
    case 'keys':
      COMBOS.forEach((combo, i) => {
        if (combo.every((c) => keys.held.has(c))) overlay.combosDone = overlay.combosDone.with(i, true);
      });
      if (code === 'Escape') overlay.screen = cameFrom;
      break;
  }
}

function openKeyTest(from: 'title' | 'paused'): void {
  cameFrom = from;
  overlay.combosDone = COMBOS.map(() => false);
  overlay.screen = 'keys';
}

function away(): void {
  if (overlay.screen === 'play') overlay.screen = 'paused';
  sound.suspend();
}
addEventListener('blur', away);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away();
});
addEventListener('resize', () => renderer.resize());
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  if (e.pointerType === 'touch') {
    // No thumb controls yet, but a tap shows how fast it runs on this phone.
    if (overlay.touch) overlay.stats = overlay.stats ? null : { fps: 0, ms: 0 };
    overlay.touch = true;
    return;
  }
  sound.start();
  if (overlay.screen === 'title') play();
  else if (overlay.screen === 'paused') overlay.screen = 'play';
});

function tick(): void {
  const input = inputs[0]!;
  const demo = overlay.screen === 'title';
  if (demo) demoInput(world, input);
  else keys.read(PLAYER_KEYS, input);
  renderer.aim = input.x;
  renderer.remember(world);
  step(world, inputs);
  keys.endStep();
  renderer.skate(world, inputs);
  for (const e of world.events) {
    renderer.onEvent(e);
    if (!demo) sound.play(e);
    if (e.type === 'shot' && overlay.hint === 'shoot') overlay.hint = null;
    if (e.type === 'pickup' && overlay.hint === 'move') overlay.hint = 'shoot';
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
  const running = overlay.screen === 'play' || overlay.screen === 'title';
  if (running) {
    behind += dt;
    while (behind >= STEP) {
      behind -= STEP;
      tick();
      if (overlay.screen !== 'play' && overlay.screen !== 'title') break;
    }
  }
  renderer.draw(world, behind / STEP, running ? dt : 0, overlay);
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
