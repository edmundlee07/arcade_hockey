import { NET, RINK, SHOT, SKATER } from '../data/tuning';
import { PLAYER_KEYS } from '../input/keyboard';
import { CENTER_X, CENTER_Y, clamp, goalLineY } from '../sim/rink';
import type { GameEvent, Input, World } from '../sim/types';
import { END_MARGIN, paintArena, paintNet } from './arena';
import { Effects } from './effects';
import { layoutFor } from './layout';
import type { Layout, Rect } from './layout';
import { C } from './palette';
import { DIRECTIONS, paintGoalies, paintSkaters, Pose, SPRITE } from './sprites';
import { drawText, textWidth } from './text';

export interface Overlay {
  screen: 'title' | 'play' | 'paused' | 'keys';
  muted: boolean;
  touch: boolean;
  /** Which first-time hint to show under the player, if any. */
  hint: 'move' | 'shoot' | null;
  stats: { fps: number; ms: number } | null;
  held: ReadonlySet<string>;
  combosDone: readonly boolean[];
}

interface Spot { x: number; y: number }

/** Two people pressing at once: three keys each, the hardest real cases. */
export const COMBOS: readonly (readonly string[])[] = [
  ['KeyW', 'KeyD', 'KeyG', 'ArrowUp', 'ArrowRight', 'KeyL'],
  ['KeyW', 'KeyA', 'KeyG', 'ArrowUp', 'ArrowLeft', 'KeyL'],
  ['KeyS', 'KeyD', 'KeyF', 'ArrowDown', 'ArrowRight', 'KeyK'],
  ['KeyS', 'KeyA', 'KeyF', 'ArrowDown', 'ArrowLeft', 'KeyK'],
];

const label = (code: string): string =>
  ({ ArrowUp: '^', ArrowDown: '_', ArrowLeft: '<', ArrowRight: '>' })[code] ?? code.replace('Key', '');

export class Renderer {
  readonly effects = new Effects();
  layout!: Layout;
  private readonly g: CanvasRenderingContext2D;
  private arena!: HTMLCanvasElement;
  private readonly nets = [paintNet(0), paintNet(1)] as const;
  private readonly skaters = paintSkaters();
  private readonly goalies = paintGoalies();
  private camX = 0;
  private camY = 0;
  private camReady = false;
  private shake = 0;
  private goalFlash = 0;
  private stride = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  /** Positions one step ago, to draw smoothly between steps. */
  private prevSkaters: Spot[] = [];
  private readonly prevGoalies: Spot[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly prevPuck: Spot = { x: 0, y: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize(): void {
    const ratio = window.devicePixelRatio || 1;
    this.layout = layoutFor(innerWidth * ratio, innerHeight * ratio);
    this.canvas.width = this.layout.width;
    this.canvas.height = this.layout.height;
    this.arena = paintArena(Math.max(this.layout.width, RINK.width));
    this.camReady = false;
  }

  remember(w: World): void {
    if (this.prevSkaters.length !== w.skaters.length) this.prevSkaters = w.skaters.map(() => ({ x: 0, y: 0 }));
    w.skaters.forEach((s, i) => copy(this.prevSkaters[i]!, s));
    w.goalies.forEach((q, i) => copy(this.prevGoalies[i]!, q));
    copy(this.prevPuck, w.puck);
  }

  onEvent(e: GameEvent): void {
    const fx = this.effects;
    if (e.type === 'goal') {
      this.goalFlash = 1;
      this.shake = 7;
      fx.confetti(e.x, e.y);
    } else if (e.type === 'post') {
      this.shake = 3;
      fx.spray(e.x, e.y, 0, 0, 10);
    } else if (e.type === 'shot') {
      this.shake = Math.max(this.shake, e.power * 2.5);
      fx.spray(e.x, e.y, 0, 0, 4 + Math.round(e.power * 10));
    } else if (e.type === 'save') {
      fx.spray(e.x, e.y, 0, 0, 8);
    } else if (e.type === 'board' && e.power > 0.4) {
      fx.spray(e.x, e.y, 0, 0, 5);
    }
  }

  /** Ice thrown up by hard turns and bursts. Called once per step. */
  skate(w: World, inputs: readonly Input[]): void {
    w.skaters.forEach((s, i) => {
      const { x, y } = inputs[i]!;
      const speed = Math.hypot(s.vx, s.vy);
      const against = speed > 70 && s.vx * x + s.vy * y < -20;
      if (against) this.effects.spray(s.x, s.y + 2, s.vx, s.vy, 3);
      if (s.burst > 0) this.effects.spray(s.x - s.vx * 0.04, s.y - s.vy * 0.04, -s.vx * 0.3, -s.vy * 0.3, 2);
    });
    const p = w.puck;
    if (p.shot && Math.hypot(p.vx, p.vy) > 300) this.effects.add(p.x, p.y - p.z, 0, 0, 0.14, 2, C.net);
  }

  draw(w: World, blend: number, dt: number, o: Overlay): void {
    const { g, layout } = this;
    const { view } = layout;
    const puck = mix(this.prevPuck, w.puck, blend);

    this.effects.update(dt);
    this.shake = Math.max(0, this.shake - dt * 18);
    this.goalFlash = Math.max(0, this.goalFlash - dt * 1.6);
    this.follow(w, puck, dt);

    let ox = Math.round(-this.camX);
    let oy = Math.round(view.y - this.camY);
    if (this.shake > 0 && !this.calm.matches) {
      ox += Math.round((Math.random() * 2 - 1) * this.shake);
      oy += Math.round((Math.random() * 2 - 1) * this.shake);
    }

    g.fillStyle = C.surround;
    g.fillRect(0, 0, layout.width, layout.height);
    const pad = Math.round((this.arena.width - RINK.width) / 2);
    g.save();
    g.beginPath();
    g.rect(view.x, view.y, view.w, view.h);
    g.clip();
    g.drawImage(this.arena, ox - pad, oy - END_MARGIN);
    g.translate(ox, oy);

    // A puck in the net goes under the mesh. Everything else goes over it.
    const inNet = w.puck.owner < 0 && (puck.y < goalLineY(1) || puck.y > goalLineY(0));
    if (inNet) this.drawPuck(w, puck);
    g.drawImage(this.nets[0], CENTER_X - NET.halfWidth - 4, goalLineY(0) - 4);
    g.drawImage(this.nets[1], CENTER_X - NET.halfWidth - 4, goalLineY(1) - NET.depth - 4);
    g.fillStyle = C.shadow;
    if (!inNet) g.fillRect(Math.round(puck.x) - 2, Math.round(puck.y), 5, 3);

    w.goalies.forEach((q, i) => {
      const at = mix(this.prevGoalies[i]!, q, blend);
      this.shadow(at.x, at.y + 2, 11, 5);
      const up = q.side === 0 ? 1 : 0;
      this.sprite(this.goalies, up, q.saving > 0 || q.holding > 0 ? 1 : 0, at.x, at.y);
    });

    this.drawAim(w, puck);

    const puckInFront = w.puck.owner < 0 || Math.sin(w.skaters[w.puck.owner]!.facing) > -0.25;
    if (!puckInFront) this.drawPuck(w, puck);
    w.skaters.forEach((s, i) => {
      const at = mix(this.prevSkaters[i]!, s, blend);
      const speed = Math.hypot(s.vx, s.vy);
      this.shadow(at.x, at.y + 2, 9, 6);
      this.marker(at, s.burstWait);
      this.stride += dt * speed * 0.055;
      const pose = s.swing > 0 ? Pose.Swing
        : s.charge > SHOT.tapTime ? Pose.Windup
          : speed < 25 ? Pose.Glide
            : Math.sin(this.stride) > 0 ? Pose.StrideLeft : Pose.StrideRight;
      const turn = Math.round((s.facing / (Math.PI * 2)) * DIRECTIONS);
      this.sprite(this.skaters, ((turn % DIRECTIONS) + DIRECTIONS) % DIRECTIONS, pose, at.x, at.y);
      if (s.charge > SHOT.tapTime) this.power(at, s.charge / SHOT.chargeTime);
      if (o.hint && o.screen === 'play' && w.phase === 'play') this.hint(at, o.hint);
    });
    if (puckInFront && !inNet) this.drawPuck(w, puck);
    this.effects.draw(g);
    g.restore();

    if (this.goalFlash > 0.75 && !this.calm.matches) {
      g.fillStyle = `rgba(255, 255, 255, ${(this.goalFlash - 0.75) * 2})`;
      g.fillRect(view.x, view.y, view.w, view.h);
    }
    if (o.screen !== 'title') this.drawPanels(w, o);
    if (w.phase === 'goal' && o.screen === 'play') this.drawGoal(w);
    if (o.screen === 'title') this.drawTitle(o);
    if (o.screen === 'paused') this.drawPaused(o);
    if (o.screen === 'keys') this.drawKeys(o);
    if (o.stats) {
      const text = `${o.stats.fps} FPS  ${o.stats.ms.toFixed(1)} MS`;
      g.fillStyle = C.panel;
      g.fillRect(0, layout.height - 11, textWidth(text) + 6, 11);
      drawText(g, text, 3, layout.height - 9, C.boardsKick);
    }
  }

  /** The view leads the play a little and never leaves the arena. */
  private follow(w: World, puck: Spot, dt: number): void {
    const { view } = this.layout;
    const s = w.skaters[0]!;
    const lead = clamp(w.puck.vy * 0.28, -70, 70);
    const y = (puck.y * 2 + s.y) / 3 + lead - view.h / 2;
    const x = (puck.x + s.x) / 2 - view.w / 2;
    const targetY = view.h >= RINK.height + END_MARGIN * 2
      ? CENTER_Y - view.h / 2
      : clamp(y, -END_MARGIN, RINK.height + END_MARGIN - view.h);
    const targetX = view.w >= RINK.width ? CENTER_X - view.w / 2 : clamp(x, 0, RINK.width - view.w);
    const ease = this.camReady ? 1 - Math.exp(-5.5 * dt) : 1;
    this.camReady = true;
    this.camX += (targetX - this.camX) * ease;
    this.camY += (targetY - this.camY) * ease;
  }

  private sprite(sheet: HTMLCanvasElement, col: number, row: number, x: number, y: number): void {
    this.g.drawImage(sheet, col * SPRITE, row * SPRITE, SPRITE, SPRITE,
      Math.round(x) - SPRITE / 2, Math.round(y) - SPRITE / 2 - 4, SPRITE, SPRITE);
  }

  private shadow(x: number, y: number, rx: number, ry: number): void {
    const { g } = this;
    g.fillStyle = C.shadow;
    g.beginPath();
    g.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, 7);
    g.fill();
  }

  /** Ring under your player. It fades while the burst recharges. */
  private marker(at: Spot, wait: number): void {
    const { g } = this;
    g.strokeStyle = wait > 0 ? C.net : C.jersey;
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(Math.round(at.x), Math.round(at.y) + 2, 13, 9, 0, 0, 7);
    g.stroke();
  }

  private drawPuck(w: World, at: Spot): void {
    const p = w.puck;
    const { g } = this;
    const x = Math.round(at.x);
    const y = Math.round(at.y - p.z);
    g.fillStyle = C.ink;
    g.fillRect(x - 2, y - 2, 5, 4);
    g.fillRect(x - 3, y - 1, 7, 2);
    g.fillStyle = '#4b6670';
    g.fillRect(x - 1, y - 2, 3, 1);
  }

  /** Shows which part of the net a shot would be aimed at. */
  private drawAim(w: World, puck: Spot): void {
    const s = w.skaters[0]!;
    if (w.puck.owner !== 0 || s.charge < 0) return;
    const line = goalLineY(s.side === 0 ? 1 : 0);
    if (Math.abs(puck.y - line) > 330) return;
    const { g } = this;
    g.strokeStyle = C.jersey;
    g.lineWidth = 2;
    g.setLineDash([4, 5]);
    g.beginPath();
    const x = Math.round(CENTER_X + this.aim * (NET.halfWidth - 6));
    g.moveTo(Math.round(puck.x), Math.round(puck.y));
    g.lineTo(x, line);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = C.jersey;
    g.fillRect(x - 3, line - 3, 7, 7);
    g.fillStyle = C.white;
    g.fillRect(x - 1, line - 1, 3, 3);
  }

  /** Which corner is being held, -1 to 1. Set by the main loop. */
  aim = 0;

  private power(at: Spot, amount: number): void {
    const { g } = this;
    const x = Math.round(at.x) - 12;
    const y = Math.round(at.y) + 15;
    g.fillStyle = C.ink;
    g.fillRect(x - 1, y - 1, 26, 5);
    g.fillStyle = amount >= 1 ? C.red : C.boardsKick;
    g.fillRect(x, y, Math.round(24 * Math.min(1, amount)), 3);
  }

  private hint(at: Spot, hint: 'move' | 'shoot'): void {
    const text = hint === 'move' ? 'WASD OR ARROWS' : 'G OR L TO SHOOT - HOLD FOR POWER';
    const { g } = this;
    const w = textWidth(text) + 10;
    const x = clamp(Math.round(at.x - w / 2), 4, RINK.width - w - 4);
    const y = Math.round(at.y) + 22;
    g.fillStyle = C.panel;
    g.fillRect(x, y, w, 13);
    drawText(g, text, x + 5, y + 3, C.white);
  }

  private panel(r: Rect): void {
    const { g } = this;
    g.fillStyle = C.boardsKick;
    g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    g.fillStyle = C.panel;
    g.fillRect(r.x, r.y, r.w, r.h);
  }

  private keycap(code: string, x: number, y: number, on: boolean): void {
    const { g } = this;
    g.fillStyle = on ? C.jerseyDark : C.net;
    g.fillRect(x, y + 2, 15, 15);
    g.fillStyle = on ? C.jersey : C.white;
    g.fillRect(x, y + (on ? 2 : 0), 15, 14);
    drawText(g, label(code), x + 5, y + (on ? 5 : 3), on ? C.white : C.ink);
  }

  /** The four direction keys in their usual shape, 49 by 34. */
  private moveKeys(set: 0 | 1, x: number, y: number, held: ReadonlySet<string>): void {
    const k = PLAYER_KEYS[set];
    this.keycap(k.up, x + 17, y, held.has(k.up));
    this.keycap(k.left, x, y + 18, held.has(k.left));
    this.keycap(k.down, x + 17, y + 18, held.has(k.down));
    this.keycap(k.right, x + 34, y + 18, held.has(k.right));
  }

  private drawPanels(w: World, o: Overlay): void {
    const { g, layout } = this;
    const { left, right } = layout;
    const goals = String(w.score[0]);
    const shots = String(w.shots[0]);
    if (layout.upright) {
      g.fillStyle = C.panel;
      g.fillRect(left.x, left.y, left.w, left.h);
      drawText(g, 'GOALS', 10, 12, C.muted);
      drawText(g, goals, 46, 8, C.boardsKick, { size: 2 });
      drawText(g, 'SHOTS', left.w - 72, 12, C.muted);
      drawText(g, shots, left.w - 36, 8, C.white, { size: 2 });
      return;
    }
    this.panel(left);
    const cx = left.x + left.w / 2;
    drawText(g, 'GOALS', cx, left.y + 14, C.muted, { align: 0.5 });
    drawText(g, goals, cx, left.y + 30, C.boardsKick, { size: 5, align: 0.5 });
    drawText(g, 'SHOTS', cx, left.y + 92, C.muted, { align: 0.5 });
    drawText(g, shots, cx, left.y + 106, C.white, { size: 3, align: 0.5 });
    drawText(g, 'P PAUSE', cx, left.y + left.h - 32, C.muted, { align: 0.5 });
    drawText(g, o.muted ? 'M SOUND ON' : 'M MUTE', cx, left.y + left.h - 18, C.muted, { align: 0.5 });

    this.panel(right);
    const rx = right.x + right.w / 2;
    drawText(g, 'SKATE', rx, right.y + 14, C.muted, { align: 0.5 });
    if (right.w >= 116) {
      this.moveKeys(0, rx - 53, right.y + 28, o.held);
      this.moveKeys(1, rx + 4, right.y + 28, o.held);
    } else {
      this.moveKeys(0, rx - 25, right.y + 28, o.held);
    }
    const pair = (y: number, a: string, b: string, withPuck: string, without: string) => {
      this.keycap(a, rx - 18, y, o.held.has(a));
      this.keycap(b, rx + 3, y, o.held.has(b));
      drawText(g, withPuck, rx, y + 22, C.white, { align: 0.5 });
      drawText(g, without, rx, y + 33, C.muted, { align: 0.5 });
    };
    pair(right.y + 82, 'KeyG', 'KeyL', 'SHOOT', 'OR SPEED BURST');
    pair(right.y + 146, 'KeyF', 'KeyK', 'PASS', 'OR REACH');
  }

  private dim(): void {
    this.g.fillStyle = 'rgba(11, 35, 41, 0.62)';
    this.g.fillRect(0, 0, this.layout.width, this.layout.height);
  }

  private drawGoal(w: World): void {
    const { g, layout } = this;
    const { view } = layout;
    const mine = w.puck.y < CENTER_Y;
    const text = mine ? 'GOAL!' : 'WRONG NET!';
    const size = mine ? 7 : 4;
    const y = view.y + Math.round(view.h * 0.36);
    g.fillStyle = mine ? C.red : C.panel;
    g.fillRect(0, y - 12, layout.width, size * 7 + 24);
    g.fillStyle = C.white;
    g.fillRect(0, y - 10, layout.width, 2);
    g.fillRect(0, y + size * 7 + 8, layout.width, 2);
    drawText(g, text, layout.width / 2, y, C.white, { size, align: 0.5, shadow: C.ink });
  }

  private drawTitle(o: Overlay): void {
    const { g, layout } = this;
    this.dim();
    const cx = layout.width / 2;
    const size = Math.max(3, Math.min(6, Math.floor(layout.width / 62)));
    let y = Math.round(layout.height / 2 - size * 8.5 - 34);
    drawText(g, 'ARCADE', cx, y, C.white, { size, align: 0.5, shadow: C.red });
    y += size * 8 + 4;
    drawText(g, 'HOCKEY', cx, y, C.boardsKick, { size, align: 0.5, shadow: C.red });
    y += size * 8 + 14;
    drawText(g, 'PRACTICE RINK', cx, y, C.white, { align: 0.5, shadow: C.ink });
    y += 20;
    if (o.touch) {
      drawText(g, 'PLAY WITH A KEYBOARD FOR NOW', cx, y, C.white, { align: 0.5 });
      drawText(g, 'THUMB CONTROLS ARE COMING', cx, y + 14, C.white, { align: 0.5 });
      return;
    }
    const blink = this.calm.matches || Math.floor(performance.now() / 500) % 3 !== 2;
    if (blink) drawText(g, 'CLICK OR PRESS ENTER', cx, y, C.white, { size: 2, align: 0.5, shadow: C.ink });
    drawText(g, 'T  TWO-PLAYER KEYBOARD TEST', cx, y + 30, C.white, { align: 0.5, shadow: C.ink });
  }

  private drawPaused(o: Overlay): void {
    const { g, layout } = this;
    this.dim();
    const cx = layout.width / 2;
    const y = Math.round(layout.height / 2) - 48;
    drawText(g, 'PAUSED', cx, y, C.white, { size: 5, align: 0.5, shadow: C.red });
    const lines = ['ENTER  KEEP PLAYING', 'R  START AGAIN', o.muted ? 'M  SOUND ON' : 'M  MUTE', 'T  TWO-PLAYER KEYBOARD TEST'];
    lines.forEach((t, i) => drawText(g, t, cx, y + 54 + i * 15, C.white, { align: 0.5, shadow: C.ink }));
  }

  private drawKeys(o: Overlay): void {
    const { g, layout } = this;
    g.fillStyle = C.panel;
    g.fillRect(0, 0, layout.width, layout.height);
    const cx = Math.round(layout.width / 2);
    let y = Math.max(8, Math.round(layout.height / 2) - 150);
    drawText(g, 'KEYBOARD TEST', cx, y, C.white, { size: 2, align: 0.5 });
    drawText(g, 'HOLD ALL SIX KEYS IN A ROW AT THE SAME TIME.', cx, y + 26, C.muted, { align: 0.5 });
    drawText(g, 'IF ONE STAYS WHITE, YOUR KEYBOARD MISSED IT.', cx, y + 38, C.muted, { align: 0.5 });
    y += 62;
    COMBOS.forEach((combo, i) => {
      const done = o.combosDone[i];
      combo.forEach((code, k) => {
        this.keycap(code, cx - 88 + k * 19 + (k > 2 ? 14 : 0), y + i * 34, o.held.has(code));
      });
      drawText(g, done ? 'OK' : `${combo.filter((c) => o.held.has(c)).length} OF 6`,
        cx + 54, y + i * 34 + 4, done ? C.boardsKick : C.muted);
    });
    y += COMBOS.length * 34 + 12;
    const all = o.combosDone.every(Boolean);
    drawText(g, all ? 'ALL GOOD FOR TWO PLAYERS' : 'LEFT THREE: PLAYER 1   RIGHT THREE: PLAYER 2',
      cx, y, all ? C.boardsKick : C.white, { align: 0.5 });
    drawText(g, 'ESC  BACK', cx, y + 20, C.muted, { align: 0.5 });
  }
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
