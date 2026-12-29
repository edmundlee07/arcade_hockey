import { kitOf, plate } from '../data/teams';
import type { Kit, TeamId } from '../data/teams';
import { FIGHT, MATCH, NET, RINK, SHOT, SKATER } from '../data/tuning';
import { keyLabel as label, PLAYER_KEYS } from '../input/keyboard';
import type { Touch } from '../input/touch';
import { isOvertime } from '../sim/match';
import type { Fight, Match } from '../sim/match';
import { CENTER_X, CENTER_Y, clamp, goalLineY, outward } from '../sim/rink';
import { active } from '../sim/world';
import type { GameEvent, Goalie, Input, Side, Skater, World } from '../sim/types';
import { END_MARGIN, paintArena, paintNet } from './arena';
import { Effects } from './effects';
import {
  BIG, Brawl, CELL, colorSheet, DIRECTIONS, FOOT_X, FOOT_Y, Pose, Save, sculptFighters, sculptGoalies, sculptSkaters,
} from './figure';
import type { Sheet } from './figure';
import { layoutFor } from './layout';
import type { Insets, Layout, Rect } from './layout';
import { C } from './palette';
import { drawText, textWidth } from './text';

export interface Menu {
  /** Team cards are the first two items on the team screen and have no text. */
  items: readonly string[];
  index: number;
}

/** Something on screen that can be clicked or tapped. */
export interface Tap extends Rect {
  item: number;
  /** -1 or 1 for the two halves of something with arrows. */
  dir: -1 | 0 | 1;
}

export interface Overlay {
  screen: 'title' | 'teams' | 'play' | 'paused' | 'keys' | 'over';
  menu: Menu | null;
  touch: boolean;
  /** First-time tips shown under each person's skater. */
  hints: readonly [string | null, string | null];
  /** Which set of keys to show for player 1 when playing alone. */
  soloSet: 0 | 1;
  stats: { fps: number; ms: number } | null;
  held: ReadonlySet<string>;
  combosDone: readonly boolean[];
  /** The teams picked so far, and whether two people are picking. */
  picks: readonly [TeamId, TeamId];
  two: boolean;
  /** While keys are being changed: what to press next. */
  asking: string | null;
}

interface Spot { x: number; y: number }

/** Two people pressing at once: three keys each, the hardest real cases. */
export function combos(): string[][] {
  const [a, b] = PLAYER_KEYS;
  return ([['up', 'right', 'b2'], ['up', 'left', 'b2'], ['down', 'right', 'b1'], ['down', 'left', 'b1']] as const)
    .map((set) => [a, b].flatMap((keys) => set.map((k) => keys[k])));
}

export const periodName = (n: number): string => ['1ST', '2ND', '3RD', 'OT'][n - 1] ?? 'OT';
const clockText = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

export class Renderer {
  readonly effects = new Effects();
  layout!: Layout;
  /** What can be clicked or tapped on the current screen. */
  taps: Tap[] = [];
  teams!: readonly [TeamId, TeamId];
  /** Corner being aimed at, -1 to 1, for each person. */
  readonly aim: [number, number] = [0, 0];

  private readonly g: CanvasRenderingContext2D;
  private arena!: HTMLCanvasElement;
  private arenaCheer!: HTMLCanvasElement;
  private readonly nets = [paintNet(0), paintNet(1)] as const;
  private kits!: readonly [Kit, Kit];
  private readonly skaterTones: Sheet = sculptSkaters();
  private readonly goalieTones: Sheet = sculptGoalies();
  private skaterSheets: readonly HTMLCanvasElement[] = [];
  private goalieSheets: readonly HTMLCanvasElement[] = [];
  /** Recently coloured teams, so flicking through them stays quick. */
  private readonly dressed = new Map<TeamId, HTMLCanvasElement>();
  private touch = false;
  /** The part of the screen showing the rink right now. */
  private view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private full: Rect = this.view;
  /** What the painted arena was made for. */
  private painted = '';
  /** Only made if a fight breaks out. */
  private fighterSheets: readonly HTMLCanvasElement[] | null = null;
  private camX = 0;
  private camY = 0;
  private camReady = false;
  private shake = 0;
  private goalFlash = 0;
  private cheer = 0;
  private scored: Side = 0;
  private readonly strides: number[] = [];
  private clock = 0;
  /** Keeps menus moving while the game itself is paused. */
  private menuClock = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  /** Positions one step ago, to draw smoothly between steps. */
  private prevSkaters: Spot[] = [];
  private readonly prevGoalies: Spot[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly prevPuck: Spot = { x: 0, y: 0 };

  constructor(private readonly canvas: HTMLCanvasElement, teams: readonly [TeamId, TeamId]) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.setTeams(teams);
  }

  setTeams(teams: readonly [TeamId, TeamId]): void {
    if (this.teams && teams.every((t, i) => t === this.teams[i])) return;
    this.teams = teams;
    this.kits = [kitOf(teams[0]), kitOf(teams[1])];
    this.skaterSheets = teams.map((t) => this.dress(t));
    this.goalieSheets = this.kits.map((k) => colorSheet(this.goalieTones, k));
    this.fighterSheets = null;
    this.resize();
  }

  private dress(team: TeamId): HTMLCanvasElement {
    const sheet = this.dressed.get(team) ?? colorSheet(this.skaterTones, kitOf(team));
    // Most recent last. Keep a few, not all eight, to be kind to phones.
    this.dressed.delete(team);
    this.dressed.set(team, sheet);
    for (const old of this.dressed.keys()) {
      if (this.dressed.size <= 5) break;
      if (!this.teams.includes(old)) this.dressed.delete(old);
    }
    return sheet;
  }

  setTouch(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    this.resize();
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    this.layout = layoutFor(box.width || innerWidth, box.height || innerHeight, devicePixelRatio || 1, this.touch, safeArea());
    const { width, height, detail, crisp } = this.layout;
    this.full = { x: 0, y: 0, w: width, h: height };
    this.canvas.width = width * detail;
    this.canvas.height = height * detail;
    this.canvas.style.imageRendering = crisp ? 'pixelated' : 'auto';
    this.g.setTransform(detail, 0, 0, detail, 0, 0);
    this.g.imageSmoothingEnabled = false;
    // Phones resize whenever the address bar slides, so only repaint if needed.
    const wide = Math.max(width, RINK.width);
    const made = `${wide} ${this.teams.join()}`;
    if (made !== this.painted) {
      this.arena = paintArena(wide, this.kits, false);
      this.arenaCheer = paintArena(wide, this.kits, true);
      this.painted = made;
    }
    this.camReady = false;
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
    this.goalFlash = this.cheer = this.shake = 0;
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
      this.cheer = 2.4;
      this.scored = e.side ?? 0;
      this.shake = 6;
      fx.confetti(e.x, e.y);
    } else if (e.type === 'post') {
      this.shake = 3;
      fx.spray(e.x, e.y, 0, 0, 10);
    } else if (e.type === 'shot') {
      this.shake = Math.max(this.shake, e.power * 2);
      fx.spray(e.x, e.y, 0, 0, 4 + Math.round(e.power * 10));
    } else if (e.type === 'save' || e.type === 'steal') {
      fx.spray(e.x, e.y, 0, 0, 8);
    } else if (e.type === 'punch') {
      this.shake = Math.max(this.shake, 3);
    } else if (e.type === 'hit') {
      this.shake = 5;
      if (e.by !== undefined) fx.spray(e.x, e.y, 0, 0, 26);
    } else if (e.type === 'bump' && e.power > 0.4) {
      this.shake = Math.max(this.shake, e.power * 2.5);
      fx.spray(e.x, e.y, 0, 0, 10);
    } else if (e.type === 'board' && e.power > 0.4) {
      fx.spray(e.x, e.y, 0, 0, 5);
    }
  }

  /** Ice thrown up by hard turns and bursts. Called once per step. */
  skate(w: World, inputs: readonly Input[]): void {
    if (w.phase !== 'play' && w.phase !== 'goal') return;
    w.skaters.forEach((s, i) => {
      if (s.out > 0) return;
      if (s.down > 0) {
        if (Math.hypot(s.vx, s.vy) > 40) this.effects.spray(s.x, s.y, s.vx, s.vy, 2);
        return;
      }
      const { x, y } = inputs[i]!;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 80 && s.vx * x + s.vy * y < -30) this.effects.spray(s.x, s.y + 2, s.vx, s.vy, 2);
      if (s.burst > 0) this.effects.spray(s.x - s.vx * 0.04, s.y - s.vy * 0.04, -s.vx * 0.3, -s.vy * 0.3, 2);
    });
    const p = w.puck;
    if (p.shot && Math.hypot(p.vx, p.vy) > 300) this.effects.add(p.x, p.y - p.z, 0, 0, 0.14, 2, C.net);
  }

  draw(w: World, m: Match | null, blend: number, dt: number, o: Overlay, touch: Touch): void {
    const { g, layout } = this;
    // Menus have no score bar or thumb controls, so the rink gets the whole screen.
    const menus = o.screen === 'title' || o.screen === 'teams';
    if (menus !== (this.view === this.full)) this.camReady = false;
    this.view = menus ? this.full : layout.view;
    const { view } = this;
    const puck = mix(this.prevPuck, w.puck, blend);
    this.taps = [];
    this.clock += dt;
    this.menuClock += dt || 1 / 60;
    this.effects.update(dt);
    this.shake = Math.max(0, this.shake - dt * 18);
    this.goalFlash = Math.max(0, this.goalFlash - dt * 1.6);
    this.cheer = Math.max(0, this.cheer - dt);
    this.follow(puck, w, m, dt);

    let ox = Math.round(view.x - this.camX);
    let oy = Math.round(view.y - this.camY);
    if (this.shake > 0 && !this.calm.matches) {
      ox += Math.round((Math.random() * 2 - 1) * this.shake);
      oy += Math.round((Math.random() * 2 - 1) * this.shake);
    }

    g.fillStyle = C.surround;
    g.fillRect(0, 0, layout.width, layout.height);
    g.save();
    g.beginPath();
    g.rect(view.x, view.y, view.w, view.h);
    g.clip();
    const pad = Math.round((this.arena.width - RINK.width) / 2);
    const jumping = this.cheer > 0 && Math.floor(this.clock * 7) % 2 === 0;
    g.drawImage(jumping ? this.arenaCheer : this.arena, ox - pad, oy - END_MARGIN);
    g.translate(ox, oy);
    this.drawIce(w, m, puck, blend, dt, o);
    this.effects.draw(g);
    g.restore();

    if (this.goalFlash > 0.75 && !this.calm.matches) {
      g.fillStyle = `rgba(255, 255, 255, ${(this.goalFlash - 0.75) * 2})`;
      g.fillRect(view.x, view.y, view.w, view.h);
    }
    this.drawInterface(w, m, o);
    if (o.screen === 'play' && layout.pads) this.drawPads(w, m, touch);
  }

  private drawIce(w: World, m: Match | null, puck: Spot, blend: number, dt: number, o: Overlay): void {
    const { g } = this;
    // A puck in the net goes under the mesh. Everything else goes over it.
    const inNet = w.puck.owner < 0 && (puck.y < goalLineY(1) || puck.y > goalLineY(0))
      && Math.abs(puck.x - CENTER_X) < NET.halfWidth;
    if (inNet) this.drawPuck(w, puck);
    g.drawImage(this.nets[0], CENTER_X - NET.halfWidth - 4, goalLineY(0) - 4);
    g.drawImage(this.nets[1], CENTER_X - NET.halfWidth - 4, goalLineY(1) - NET.depth - 4);

    const control = m ? m.control : [0, -1];
    const spots = w.skaters.map((s, i) => mix(this.prevSkaters[i]!, s, blend));
    const guards = w.goalies.map((q, i) => mix(this.prevGoalies[i]!, q, blend));
    for (const at of guards) this.shadow(at.x, at.y + 1, 13, 5);
    spots.forEach((at, i) => {
      this.shadow(at.x, at.y + 1, 9, 4.5);
      const side = w.skaters[i]!.side;
      if (control[side] === i && active(w.skaters[i]!) && o.screen !== 'title' && o.screen !== 'teams') this.marker(at, this.kits[side], w.skaters[i]!.burstWait);
    });
    if (!inNet) {
      g.fillStyle = C.shadow;
      g.fillRect(Math.round(puck.x) - 2, Math.round(puck.y), 5, 2);
    }

    // Whoever is further down the screen is in front.
    const order: { y: number; paint: () => void }[] = [];
    w.goalies.forEach((q, i) => order.push({ y: guards[i]!.y, paint: () => this.goalie(q, guards[i]!, puck) }));
    w.skaters.forEach((s, i) => order.push({ y: spots[i]!.y, paint: () => this.skater(w, s, i, spots[i]!, dt) }));
    if (!inNet) order.push({ y: puck.y - 1, paint: () => this.drawPuck(w, puck) });
    order.sort((a, b) => a.y - b.y);
    for (const item of order) item.paint();

    if (o.screen === 'title' || o.screen === 'teams') return;
    w.skaters.forEach((s, i) => {
      if (control[s.side] !== i || !active(s)) return;
      const at = spots[i]!;
      this.pointer(at, s.side, m);
      if (s.charge > SHOT.tapTime) {
        this.power(at, s.charge / SHOT.chargeTime);
        this.drawAim(s, puck, this.aim[s.side]!);
      }
      const tip = o.hints[s.side];
      if (tip && o.screen === 'play' && w.phase === 'play') this.hint(at, tip);
    });
  }

  private skater(w: World, s: Skater, index: number, at: Spot, dt: number): void {
    const speed = Math.hypot(s.vx, s.vy);
    const stride = (this.strides[index] = ((this.strides[index] ?? index * 1.7) + dt * (4 + speed * 0.05)) % 6);
    let pose: number;
    if (s.down > 0) pose = s.down > 0.95 ? Pose.Tumble : s.down > 0.3 ? Pose.Flat : Pose.Kneel;
    else if (s.out > 0) pose = Pose.Glide;
    else if (w.phase === 'goal' && s.side === this.scored) pose = Pose.Cheer;
    else if (s.swing > 0) pose = s.swing > 0.14 ? Pose.Shoot : Pose.Follow;
    else if (s.charge > SHOT.tapTime || s.ready > 0) pose = Pose.Windup;
    else if (s.burst > 0) pose = Pose.Burst;
    else if (speed < 24) pose = Pose.Glide;
    else pose = Pose.Stride + Math.floor(stride);
    this.figure(this.skaterSheets[s.side]!, s.facing, pose, at);
  }

  private goalie(q: Goalie, at: Spot, puck: Spot): void {
    const out = outward(q.side);
    // Square up to the puck, but never turn towards the net.
    const angle = Math.atan2(Math.max(20, (puck.y - at.y) * out) * out, puck.x - at.x);
    // Which way the puck, or the goalie, is going as the goalie sees it.
    const right = -Math.sin(angle);
    let pose: number = Save.Ready;
    if (q.holding > 0) pose = Save.Hold;
    else if (q.saving > 0) {
      const wide = (puck.x - at.x) * right;
      pose = Math.abs(wide) < 6 ? Save.Butterfly : wide > 0 ? Save.Right : Save.Left;
    } else if (Math.abs(q.vx) > 80) pose = q.vx * right > 0 ? Save.Right : Save.Left;
    else if (Math.abs(q.vx) > 12 && Math.floor(this.clock * 8) % 2) pose = Save.Shuffle;
    this.figure(this.goalieSheets[q.side]!, angle, pose, at);
  }

  private figure(sheet: HTMLCanvasElement, angle: number, row: number, at: Spot): void {
    const turn = Math.round((angle / (Math.PI * 2)) * DIRECTIONS);
    const col = ((turn % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
    this.g.drawImage(sheet, col * CELL, row * CELL, CELL, CELL,
      Math.round(at.x) - FOOT_X, Math.round(at.y) - FOOT_Y, CELL, CELL);
  }

  /** The view leads the play a little and never leaves the arena. */
  private follow(puck: Spot, w: World, m: Match | null, dt: number): void {
    const { view } = this;
    const me = w.skaters[m ? Math.max(0, m.control[0]) : 0]!;
    const both = m !== null && m.people[1];
    // With one person, keep them in mind. With two, the puck is the only fair target.
    const lead = clamp(w.puck.vy * 0.25, -60, 60);
    const y = (both || !m?.people[0] ? puck.y : (puck.y * 3 + me.y) / 4) + lead - view.h / 2;
    const tall = RINK.height + END_MARGIN * 2;
    const targetY = view.h >= tall ? CENTER_Y - view.h / 2 : clamp(y, -END_MARGIN, RINK.height + END_MARGIN - view.h);
    const targetX = view.w >= RINK.width ? CENTER_X - view.w / 2 : clamp(puck.x - view.w / 2, 0, RINK.width - view.w);
    const ease = this.camReady ? 1 - Math.exp(-5 * dt) : 1;
    this.camReady = true;
    this.camX += (targetX - this.camX) * ease;
    this.camY += (targetY - this.camY) * ease;
  }

  private shadow(x: number, y: number, rx: number, ry: number): void {
    const { g } = this;
    g.fillStyle = C.shadow;
    g.beginPath();
    g.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, 7);
    g.fill();
  }

  /** Ring under a person's player. It greys out while the burst recharges. */
  private marker(at: Spot, kit: Kit, wait: number): void {
    const { g } = this;
    for (const [width, color] of [[4, C.white], [2, wait > 0 ? C.net : plate(kit)]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.ellipse(Math.round(at.x), Math.round(at.y) + 1, 14, 8, 0, 0, 7);
      g.stroke();
    }
  }

  /** Arrow over a person's player, or at the edge if they're out of view. */
  private pointer(at: Spot, side: Side, m: Match | null): void {
    const { g } = this;
    const { view } = this.layout;
    const top = this.camY;
    const bottom = this.camY + view.h;
    const x = Math.round(at.x);
    let y = Math.round(at.y) - 44;
    let dir = 1;
    if (at.y < top - 4) {
      y = Math.round(top) + 12;
      dir = -1;
    } else if (at.y - 34 > bottom) y = Math.round(bottom) - 14;
    else if (y < top + 4) return;
    g.fillStyle = C.ink;
    for (let i = 0; i < 6; i++) g.fillRect(x - 6 + i, y + i * dir, 13 - i * 2, 1);
    g.fillStyle = plate(this.kits[side]);
    for (let i = 0; i < 4; i++) g.fillRect(x - 4 + i, y + (1 + i) * dir, 9 - i * 2, 1);
    if (m?.people[0] && m.people[1]) {
      drawText(g, `P${side + 1}`, x, y - (dir > 0 ? 9 : -8), C.ink, { align: 0.5 });
    }
  }

  private drawPuck(w: World, at: Spot): void {
    const { g } = this;
    const x = Math.round(at.x);
    const y = Math.round(at.y - w.puck.z);
    g.fillStyle = C.ink;
    g.fillRect(x - 2, y - 2, 5, 4);
    g.fillRect(x - 3, y - 1, 7, 2);
    g.fillStyle = '#4b6670';
    g.fillRect(x - 1, y - 2, 3, 1);
  }

  /** Shows which part of the net a shot would be aimed at. */
  private drawAim(s: Skater, puck: Spot, aim: number): void {
    const target: Side = s.side === 0 ? 1 : 0;
    const line = goalLineY(target);
    if (aim === 0 || Math.abs(puck.y - line) > 330 || (puck.y - line) * outward(target) < 4) return;
    const { g } = this;
    const color = plate(this.kits[s.side]);
    const x = Math.round(CENTER_X + aim * (NET.halfWidth - 6));
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.setLineDash([4, 5]);
    g.beginPath();
    g.moveTo(Math.round(puck.x), Math.round(puck.y));
    g.lineTo(x, line);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = color;
    g.fillRect(x - 3, line - 3, 7, 7);
    g.fillStyle = C.white;
    g.fillRect(x - 1, line - 1, 3, 3);
  }

  private power(at: Spot, amount: number): void {
    const { g } = this;
    const x = Math.round(at.x) - 12;
    const y = Math.round(at.y) + 14;
    g.fillStyle = C.ink;
    g.fillRect(x - 1, y - 1, 26, 5);
    g.fillStyle = amount >= 1 ? C.red : C.gold;
    g.fillRect(x, y, Math.round(24 * Math.min(1, amount)), 3);
  }

  private hint(at: Spot, text: string): void {
    const { g } = this;
    const w = textWidth(text) + 10;
    const x = clamp(Math.round(at.x - w / 2), RINK.boards, RINK.width - w - RINK.boards);
    const y = Math.round(at.y) + 21;
    g.fillStyle = C.panel;
    g.fillRect(x, y, w, 13);
    drawText(g, text, x + 5, y + 3, C.white);
  }

  private panel(r: Rect): void {
    const { g } = this;
    g.fillStyle = C.gold;
    g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    g.fillStyle = C.panel;
    g.fillRect(r.x, r.y, r.w, r.h);
  }

  private keycap(code: string, x: number, y: number, on: boolean): void {
    const { g } = this;
    g.fillStyle = on ? C.keyDark : C.net;
    g.fillRect(x, y + 2, 15, 15);
    g.fillStyle = on ? C.key : C.white;
    g.fillRect(x, y + (on ? 2 : 0), 15, 14);
    const text = label(code);
    drawText(g, text, x + (text.length > 1 ? 2 : 5), y + (on ? 5 : 3), on ? C.white : C.ink);
  }

  // ------------------------------------------------------------------ interface

  private drawInterface(w: World, m: Match | null, o: Overlay): void {
    const { g, layout } = this;
    if (o.screen !== 'title' && o.screen !== 'teams') {
      if (m) this.scoreboard(m);
      else this.practiceBoard(w);
    }
    if (o.screen === 'play') {
      if (m) this.announce(m, o);
      else if (w.phase === 'goal') this.banner(w.puck.y < CENTER_Y ? 'GOAL!' : 'WRONG NET!', C.red, w.puck.y < CENTER_Y ? 7 : 4);
      const opening = m && m.period === 1 && m.clock === MATCH.periodTime && w.score[0] + w.score[1] === 0;
      if (!m || (opening && w.phase === 'lineup')) this.controls(m, o);
    }
    if (o.screen === 'title') this.drawTitle(o);
    if (o.screen === 'teams') this.drawTeams(o);
    if (o.screen === 'paused') this.drawPaused(o);
    if (o.screen === 'over' && m) this.drawFinal(m, o);
    if (o.screen === 'keys') this.drawKeys(o);
    if (o.stats) {
      const text = `${o.stats.fps} FPS  ${o.stats.ms.toFixed(1)} MS`;
      g.fillStyle = C.panel;
      g.fillRect(0, layout.height - 11, textWidth(text) + 6, 11);
      drawText(g, text, 3, layout.height - 9, C.gold);
    }
  }

  private scoreboard(m: Match): void {
    const { g, layout } = this;
    const { score, shots } = m.world;
    const time = clockText(m.clock);
    const hot = !isOvertime(m) && m.clock <= 10 && m.world.phase === 'play' && Math.floor(this.clock * 4) % 2 === 0;
    if (layout.upright) {
      const top = layout.inset.top;
      // Leave room for the pause button.
      const wide = layout.width - (layout.pads ? 30 : 0);
      const mid = Math.round(wide / 2);
      g.fillStyle = C.panel;
      g.fillRect(0, 0, layout.width, layout.bar);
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
        drawText(g, String(score[side]), mid + dir * 62, top + 8, C.gold, { size: 2, align: 0.5 });
      }
      const short = m.world.skaters.find((s) => s.out > 0);
      drawText(g, time, mid, top + 5, hot ? C.red : C.white, { size: 2, align: 0.5 });
      drawText(g, short ? `3 ON 2  ${clockText(short.out)}` : periodName(m.period), mid, top + 21, short ? C.gold : C.muted, { align: 0.5 });
      return;
    }
    const r = { x: 12 + layout.inset.left, y: 12 + layout.inset.top, w: 122, h: 104 };
    this.panel(r);
    drawText(g, periodName(m.period), r.x + 10, r.y + 13, C.muted);
    drawText(g, time, r.x + r.w - 10, r.y + 9, hot ? C.red : C.white, { size: 2, align: 1 });
    for (const side of [0, 1] as const) {
      const y = r.y + 32 + side * 25;
      g.fillStyle = plate(this.kits[side]);
      g.fillRect(r.x, y, r.w, 22);
      g.fillStyle = this.kits[side].trim;
      g.fillRect(r.x, y + 20, r.w, 2);
      drawText(g, this.kits[side].name, r.x + 10, y + 7, C.white, { shadow: C.ink });
      drawText(g, String(score[side]), r.x + r.w - 10, y + 3, C.white, { size: 2, align: 1, shadow: C.ink });
    }
    const short = m.world.skaters.find((s) => s.out > 0);
    if (short) drawText(g, `3 ON 2   ${clockText(short.out)}`, r.x + r.w / 2, r.y + r.h - 13, C.gold, { align: 0.5 });
    else drawText(g, `SHOTS ${shots[0]} - ${shots[1]}`, r.x + r.w / 2, r.y + r.h - 13, C.muted, { align: 0.5 });
  }

  private practiceBoard(w: World): void {
    const { g, layout } = this;
    const goals = String(w.score[0]);
    const shots = String(w.shots[0]);
    if (layout.upright) {
      const y = layout.inset.top;
      const right = layout.width - (layout.pads ? 40 : 10);
      g.fillStyle = C.panel;
      g.fillRect(0, 0, layout.width, layout.bar);
      drawText(g, 'GOALS', 10, y + 12, C.muted);
      drawText(g, goals, 46, y + 8, C.gold, { size: 2 });
      drawText(g, shots, right, y + 8, C.white, { size: 2, align: 1 });
      drawText(g, 'SHOTS', right - 4 - textWidth(shots, 2), y + 12, C.muted, { align: 1 });
      return;
    }
    const r = { x: 12 + layout.inset.left, y: 12 + layout.inset.top, w: 100, h: 78 };
    this.panel(r);
    drawText(g, 'GOALS', r.x + 10, r.y + 19, C.muted);
    drawText(g, goals, r.x + r.w - 10, r.y + 10, C.gold, { size: 3, align: 1 });
    drawText(g, 'SHOTS', r.x + 10, r.y + 50, C.muted);
    drawText(g, shots, r.x + r.w - 10, r.y + 46, C.white, { size: 2, align: 1 });
  }

  /** Key guide: on the right, and on both sides for two players. */
  private controls(m: Match | null, o: Overlay): void {
    const { layout } = this;
    if (layout.upright || o.touch) return;
    const two = m !== null && m.people[0] && m.people[1];
    const r = { x: layout.width - 118, y: 12, w: 106, h: 166 };
    if (two) {
      this.keyPanel({ ...r, x: 12, y: 132 }, 0, 'PLAYER 1', this.kits[0], o.held);
      this.keyPanel(r, 1, 'PLAYER 2', this.kits[1], o.held);
    } else {
      this.keyPanel(r, o.soloSet, 'YOUR KEYS', this.kits[0], o.held);
    }
  }

  private keyPanel(r: Rect, set: 0 | 1, title: string, kit: Kit, held: ReadonlySet<string>): void {
    const { g } = this;
    const k = PLAYER_KEYS[set];
    this.panel(r);
    g.fillStyle = plate(kit);
    g.fillRect(r.x, r.y, r.w, 17);
    const cx = r.x + r.w / 2;
    drawText(g, title, cx, r.y + 5, C.white, { align: 0.5, shadow: C.ink });
    const x = cx - 25;
    const y = r.y + 26;
    this.keycap(k.up, x + 17, y, held.has(k.up));
    this.keycap(k.left, x, y + 18, held.has(k.left));
    this.keycap(k.down, x + 17, y + 18, held.has(k.down));
    this.keycap(k.right, x + 34, y + 18, held.has(k.right));
    const row = (dy: number, code: string, first: string, second: string) => {
      this.keycap(code, r.x + 10, r.y + dy, held.has(code));
      drawText(g, first, r.x + 33, r.y + dy, C.white);
      drawText(g, second, r.x + 33, r.y + dy + 11, C.muted);
    };
    row(80, k.b2, 'SHOOT', 'OR HIT');
    row(108, k.b1, 'PASS', 'OR SWITCH');
    drawText(g, 'P  PAUSE', cx, r.y + r.h - 16, C.muted, { align: 0.5 });
  }

  /** Big messages between plays. */
  private announce(m: Match, o: Overlay): void {
    const w = m.world;
    const { g, layout } = this;
    const mid = layout.width / 2;
    const y = layout.view.y + Math.round(layout.view.h * 0.3);
    if (w.phase === 'fight' && m.fight) this.drawFight(m, m.fight, o);
    else if (w.phase === 'goal') {
      const ours = m.people[0] === m.people[1] || m.people[this.scored];
      const color = plate(this.kits[this.scored]);
      if (ours) this.banner('GOAL!', color, 7);
      else this.banner(`${this.kits[this.scored].name} SCORE`, color, 3);
    } else if (w.phase === 'break') {
      const tied = m.period >= MATCH.periods;
      this.banner(tied ? 'TIED UP!' : `END OF ${periodName(m.period)}`, C.panel, 4);
      const text = tied ? 'NEXT GOAL WINS' : `${this.kits[0].name} ${w.score[0]} - ${w.score[1]} ${this.kits[1].name}`;
      const top = layout.view.y + Math.round(layout.view.h * 0.36) + 48;
      const wide = textWidth(text) + 20;
      g.fillStyle = C.gold;
      g.fillRect(Math.round(mid - wide / 2), top, wide, 17);
      drawText(g, text, mid, top + 5, C.ink, { align: 0.5 });
    } else if (w.phase === 'lineup' || w.phase === 'drop') {
      const [one, two] = [label(PLAYER_KEYS[0].b1), label(PLAYER_KEYS[1].b1)];
      const keys = m.people[1] && m.people[0] ? `${one} OR ${two}` : [one, two][m.people[0] ? o.soloSet : 1]!;
      const text = w.phase === 'drop' ? 'GO!'
        : o.touch ? 'TAP PASS WHEN THE PUCK DROPS' : `PRESS ${keys} WHEN THE PUCK DROPS`;
      const size = w.phase === 'drop' ? 5 : 1;
      const wide = textWidth(text, size) + 16;
      g.fillStyle = C.panel;
      g.fillRect(Math.round(mid - wide / 2), y - 5, wide, size * 7 + 10);
      drawText(g, text, mid, y, w.phase === 'drop' ? C.gold : C.white, { size, align: 0.5 });
    }
  }

  /** Close-up of two players going at it. */
  private drawFight(m: Match, f: Fight, o: Overlay): void {
    const { g, layout } = this;
    this.fighterSheets ??= ((sheet) => this.kits.map((k) => colorSheet(sheet, k)))(sculptFighters());
    const { view } = layout;
    const mid = Math.round(layout.width / 2);
    this.dim(0.45);
    const h = Math.min(view.h - 20, 250);
    const top = Math.round(view.y + (view.h - h) / 2);
    g.fillStyle = C.gold;
    g.fillRect(0, top - 3, layout.width, h + 6);
    // A strip of crowd above the ice.
    g.save();
    g.beginPath();
    g.rect(0, top, layout.width, h);
    g.clip();
    const loud = f.stage === 'go' ? 9 : 5;
    const hop = Math.floor(this.clock * loud) % 2 === 0;
    g.drawImage(hop ? this.arenaCheer : this.arena, 0, 0, layout.width, 50, 0, top, layout.width, 50);
    g.drawImage(hop ? this.arena : this.arenaCheer, 0, 0, layout.width, 40, 0, top + 46, layout.width, 40);
    g.fillStyle = C.boards;
    g.fillRect(0, top + 84, layout.width, 14);
    g.fillStyle = C.gold;
    g.fillRect(0, top + 95, layout.width, 4);
    g.fillStyle = C.ice;
    g.fillRect(0, top + 99, layout.width, h);

    const jolt = this.calm.matches ? 0 : this.shake;
    const floor = top + h - 22;
    for (const side of [1, 0] as const) {
      const foe = side === 0 ? 1 : 0;
      const dir = side === 0 ? -1 : 1;
      let pose: number = Brawl.Guard;
      if (f.stage === 'done') pose = f.winner === side ? Brawl.Win : Brawl.Beaten;
      else if (f.punch[side] > 0) pose = f.arm[side] ? Brawl.Right : Brawl.Left;
      else if (f.punch[foe] > 0) pose = Brawl.Hurt;
      // Losing ground pushes a fighter back; they circle while squaring up.
      const lean = f.bar * 22 + (f.stage === 'intro' ? Math.sin(this.clock * 5 + side) * 3 : 0);
      const step = f.stage === 'intro' ? 34 + f.time * 14 : pose === Brawl.Beaten ? 62 : 33;
      const x = Math.round(mid + dir * step + lean + (pose === Brawl.Hurt ? dir * jolt : 0));
      this.shadow(x, floor + 2, 32, 7);
      g.drawImage(this.fighterSheets[side]!, pose * BIG, side * BIG, BIG, BIG, x - BIG / 2, floor - BIG + 26, BIG, BIG);
    }
    if (f.stage === 'intro') {
      // Gloves and helmets go flying.
      const t = FIGHT.intro - f.time;
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 ? 1 : -1;
        const x = mid + dir * (40 + t * (60 + i * 26));
        const y = floor - 80 - t * (150 + i * 22) + t * t * 210;
        const kit = this.kits[i % 2]!;
        const size = i > 3 ? 13 : 10;
        g.fillStyle = C.ink;
        g.fillRect(Math.round(x) - 1, Math.round(Math.min(y, floor)) - 1, size + 2, size);
        g.fillStyle = i > 3 ? kit.helmet : kit.gloves;
        g.fillRect(Math.round(x), Math.round(Math.min(y, floor)), size, size - 2);
      }
    } else if (f.stage === 'go' && (f.punch[0] > 0.08 || f.punch[1] > 0.08)) {
      // Dust and a comic-book flash where the punch lands.
      const x = mid + f.bar * 22 + (f.punch[0] > f.punch[1] ? 24 : -24);
      const y = floor - 106;
      for (const [r, color] of [[15, C.gold], [9, C.white]] as const) {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + m.world.time * 3;
          g.lineTo(x + Math.cos(a) * r * (i % 2 ? 0.5 : 1), y + Math.sin(a) * r * (i % 2 ? 0.5 : 1));
        }
        g.fill();
      }
      g.fillStyle = 'rgba(200, 215, 222, 0.8)';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(mid - 44 + i * 22, floor - 4 - ((this.clock * 40 + i * 9) % 16), 7, 0, 7);
        g.fill();
      }
    }
    g.restore();

    // Who's winning.
    const wide = Math.min(layout.width - 40, 300);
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
      g.fillStyle = C.panel;
      g.fillRect(Math.round(mid - w / 2), at - 5, w, size * 7 + 10);
      drawText(g, text, mid, at, color, { size, align: 0.5 });
    };
    if (f.stage === 'intro') say('DROP THE GLOVES!', 3, C.gold, top + 38);
    else if (f.stage === 'go') {
      const two = m.people[0] && m.people[1];
      const keys = PLAYER_KEYS[m.people[0] ? o.soloSet : 1];
      const text = o.touch ? 'TAP FAST!' : two ? `MASH ${label(PLAYER_KEYS[0].b2)}  -  MASH ${label(PLAYER_KEYS[1].b2)}` : `MASH ${label(keys.b2)}!`;
      say(text, 2, Math.floor(this.clock * 6) % 2 ? C.white : C.gold, top + 38);
    } else {
      say(`${this.kits[f.winner].name} WIN IT!`, 2, C.gold, top + 34);
      say('LOSER SITS OUT 10 SECONDS', 1, C.white, top + 62);
    }
  }

  private banner(text: string, color: string, size: number): void {
    const { g, layout } = this;
    const { view } = layout;
    while (size > 2 && textWidth(text, size) > layout.width - 16) size--;
    const y = view.y + Math.round(view.h * 0.36);
    g.fillStyle = color;
    g.fillRect(0, y - 12, layout.width, size * 7 + 24);
    g.fillStyle = C.white;
    g.fillRect(0, y - 10, layout.width, 2);
    g.fillRect(0, y + size * 7 + 8, layout.width, 2);
    drawText(g, text, layout.width / 2, y, C.white, { size, align: 0.5, shadow: C.ink });
  }

  private dim(amount: number): void {
    this.g.fillStyle = `rgba(11, 35, 41, ${amount})`;
    this.g.fillRect(0, 0, this.layout.width, this.layout.height);
  }

  /** Height of one menu line: at least a fingertip on touch screens. */
  private get row(): number {
    const text = (this.layout.width > 330 ? 2 : 1) * 7 + 12;
    return this.touch ? Math.max(text, Math.ceil(44 * this.layout.unit)) : text;
  }

  /** Draws the lines from `first` on, and returns where the next thing can go. */
  private drawMenu(menu: Menu, top: number, first = 0): number {
    const { g, layout, row } = this;
    const mid = Math.round(layout.width / 2);
    const size = layout.width > 330 ? 2 : 1;
    const wide = Math.min(layout.width - 24, 268);
    let y = top;
    for (let i = first; i < menu.items.length; i++) {
      const text = menu.items[i]!;
      const r = { x: mid - wide / 2, y, w: wide, h: row };
      const on = i === menu.index;
      g.fillStyle = on ? C.gold : 'rgba(11, 35, 41, 0.85)';
      g.fillRect(r.x, r.y, r.w, r.h);
      drawText(g, text, mid, r.y + Math.round((row - size * 7) / 2), on ? C.ink : C.white, { size, align: 0.5 });
      this.tappable(r, i, text.includes('<'));
      y += row + 3;
    }
    return y;
  }

  private tappable(r: Rect, item: number, arrows: boolean): void {
    if (!arrows) this.taps.push({ ...r, item, dir: 0 });
    else {
      this.taps.push({ ...r, w: r.w / 2, item, dir: -1 });
      this.taps.push({ ...r, x: r.x + r.w / 2, w: r.w / 2, item, dir: 1 });
    }
  }

  private drawTitle(o: Overlay): void {
    const { g, layout } = this;
    this.dim(0.5);
    const mid = layout.width / 2;
    const size = Math.max(3, Math.min(8, Math.floor(layout.width / 60)));
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3);
    let y = Math.max(layout.inset.top + 10, Math.round((layout.height - size * 16 - 24 - menu - 16) / 2));
    drawText(g, 'ARCADE', mid, y, C.white, { size, align: 0.5, shadow: C.red });
    y += size * 8 + 4;
    drawText(g, 'HOCKEY', mid, y, C.gold, { size, align: 0.5, shadow: C.red });
    y += size * 8 + 20;
    if (o.menu) y = this.drawMenu(o.menu, y);
    if (!o.touch) drawText(g, 'ARROWS TO CHOOSE   ENTER TO PICK', mid, y + 7, C.white, { align: 0.5, shadow: C.ink });
  }

  private drawTeams(o: Overlay): void {
    const { g, layout } = this;
    if (!o.menu) return;
    this.dim(0.72);
    const mid = Math.round(layout.width / 2);
    const h = 208;
    const total = 28 + h + 10 + (o.menu.items.length - 2) * (this.row + 3) + (o.touch ? 0 : 16);
    let y = Math.max(layout.inset.top + 4, Math.round((layout.height - total) / 2));
    drawText(g, o.two ? 'PICK YOUR TEAMS' : 'PICK YOUR TEAM', mid, y, C.white, { size: 2, align: 0.5, shadow: C.red });
    y += 28;
    const w = Math.min(190, Math.floor((layout.width - 24) / 2));
    this.teamCard({ x: mid - w - 4, y, w, h }, 0, o);
    this.teamCard({ x: mid + 4, y, w, h }, 1, o);
    y = this.drawMenu(o.menu, y + h + 10, 2);
    const tip = o.two ? 'A D AND < > CHANGE TEAMS   ENTER STARTS' : 'ARROWS TO CHANGE   ENTER STARTS';
    if (!o.touch) drawText(g, tip, mid, y + 7, C.muted, { align: 0.5 });
  }

  private teamCard(r: Rect, side: Side, o: Overlay): void {
    const { g } = this;
    const kit = kitOf(o.picks[side]);
    const index = o.menu?.index ?? -1;
    // Left and right change your own team unless something else is picked out.
    const on = o.two || (side === 1 ? index === 1 : index !== 1 && index !== 2);
    g.fillStyle = on ? C.gold : C.net;
    g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    g.fillStyle = C.panel;
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = plate(kit);
    g.fillRect(r.x, r.y, r.w, 106);
    g.fillStyle = 'rgba(11, 35, 41, 0.35)';
    g.fillRect(r.x, r.y, r.w, 17);
    g.fillStyle = kit.trim;
    g.fillRect(r.x, r.y + 104, r.w, 3);
    const cx = r.x + r.w / 2;
    const who = side === 0 ? (o.two ? 'PLAYER 1' : 'YOU') : o.two ? 'PLAYER 2' : 'COMPUTER';
    drawText(g, who, cx, r.y + 5, C.white, { align: 0.5 });

    // An ice patch, so dark kits still stand out.
    g.fillStyle = C.ice;
    g.beginPath();
    g.ellipse(cx, r.y + 92, 44, 10, 0, 0, 7);
    g.fill();
    this.shadow(cx, r.y + 93, 18, 6);
    const stride = on && !this.calm.matches ? Pose.Stride + (Math.floor(this.menuClock * 9) % 6) : Pose.Glide;
    g.drawImage(this.dress(o.picks[side]), (side === 0 ? 3 : 5) * CELL, stride * CELL, CELL, CELL,
      Math.round(cx) - FOOT_X * 2, r.y + 91 - FOOT_Y * 2, CELL * 2, CELL * 2);
    drawText(g, '<', r.x + 7, r.y + 52, C.white, { size: 2, shadow: C.ink });
    drawText(g, '>', r.x + r.w - 7, r.y + 52, C.white, { size: 2, align: 1, shadow: C.ink });

    drawText(g, kit.city, cx, r.y + 114, C.muted, { align: 0.5 });
    drawText(g, kit.name, cx, r.y + 125, C.white, { size: 2, align: 0.5 });
    ([['SPEED', kit.speed], ['SHOT', kit.shot], ['HITS', kit.hits], ['GOALIE', kit.goalie]] as const).forEach(([name, points], i) => {
      const y = r.y + 148 + i * 14;
      drawText(g, name, r.x + 14, y, C.muted);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = k < points ? C.gold : '#23434b';
        g.fillRect(r.x + r.w - 88 + k * 15, y, 13, 7);
      }
    });
    this.tappable(r, side, true);
  }

  private drawPaused(o: Overlay): void {
    this.dim(0.62);
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3);
    const y = Math.round((this.layout.height - 56 - menu) / 2);
    drawText(this.g, 'PAUSED', this.layout.width / 2, y, C.white, { size: 5, align: 0.5, shadow: C.red });
    if (o.menu) this.drawMenu(o.menu, y + 56);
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
    if (!fight) {
      disc(x, y, stick.r + 2, 'rgba(255, 255, 255, 0.35)');
      disc(x, y, stick.r, 'rgba(11, 35, 41, 0.6)');
      const knob = stick.r * 0.46;
      disc(x + s.dx * (stick.r - knob * 0.6), y + s.dy * (stick.r - knob * 0.6), knob, held ? C.gold : C.net);
    }

    const button = (c: { x: number; y: number; r: number }, text: string, color: string, on: boolean, strong: boolean) => {
      disc(c.x, c.y + 3, c.r, 'rgba(11, 35, 41, 0.7)');
      g.globalAlpha = strong ? 0.95 : 0.6;
      disc(c.x, c.y + (on ? 3 : 0), c.r, on ? C.white : color);
      g.globalAlpha = 1;
      const size = textWidth(text, 2) < c.r * 1.75 ? 2 : 1;
      drawText(g, text, c.x, c.y - size * 3.5 + (on ? 3 : 0), on ? C.ink : C.white, { size, align: 0.5, shadow: on ? '' : C.ink });
    };
    const ready = me ? me.burstWait <= 0 : true;
    if (fight) button(b2, 'PUNCH', C.red, touch.holding(2), true);
    else {
      button(b2, has ? 'SHOOT' : 'HIT', C.red, touch.holding(2), !facing && (has || ready));
      button(b1, has || facing ? 'PASS' : m ? 'SWAP' : 'POKE', C.blue, touch.holding(1), true);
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
    const { g, layout } = this;
    const { score, shots } = m.world;
    this.dim(0.66);
    const mid = Math.round(layout.width / 2);
    const winner: Side = score[0] > score[1] ? 0 : 1;
    const solo = m.people[0] !== m.people[1];
    const title = solo ? (m.people[winner] ? 'YOU WIN!' : 'YOU LOSE') : `${this.kits[winner].name} WIN!`;
    const menu = (o.menu?.items.length ?? 0) * (this.row + 3);
    let y = Math.max(layout.inset.top + 8, Math.round((layout.height - 156 - menu) / 2));
    drawText(g, title, mid, y, C.white, { size: solo ? 6 : 4, align: 0.5, shadow: plate(this.kits[winner]) });
    y += 62;
    for (const side of [0, 1] as const) {
      const x = mid + (side === 0 ? -122 : 2);
      g.fillStyle = plate(this.kits[side]);
      g.fillRect(x, y, 120, 60);
      drawText(g, this.kits[side].name, x + 60, y + 8, C.white, { align: 0.5, shadow: C.ink });
      drawText(g, String(score[side]), x + 60, y + 22, C.white, { size: 4, align: 0.5, shadow: C.ink });
    }
    y += 70;
    drawText(g, `SHOTS ${shots[0]} - ${shots[1]}   HITS ${m.hits[0]} - ${m.hits[1]}   ONE-TIMERS ${m.oneTimers[0]} - ${m.oneTimers[1]}`, mid, y, C.white, { align: 0.5 });
    if (o.menu) this.drawMenu(o.menu, y + 22);
  }

  private drawKeys(o: Overlay): void {
    const { g, layout } = this;
    g.fillStyle = C.panel;
    g.fillRect(0, 0, layout.width, layout.height);
    const mid = Math.round(layout.width / 2);
    let y = Math.max(8, Math.round(layout.height / 2) - 150);
    drawText(g, 'KEYBOARD TEST', mid, y, C.white, { size: 2, align: 0.5 });
    drawText(g, 'HOLD ALL SIX KEYS IN A ROW AT THE SAME TIME.', mid, y + 26, C.muted, { align: 0.5 });
    drawText(g, 'IF ONE STAYS WHITE, YOUR KEYBOARD MISSED IT.', mid, y + 38, C.muted, { align: 0.5 });
    y += 62;
    combos().forEach((combo, i) => {
      const done = o.combosDone[i];
      combo.forEach((code, k) => {
        this.keycap(code, mid - 88 + k * 19 + (k > 2 ? 14 : 0), y + i * 34, o.held.has(code));
      });
      drawText(g, done ? 'OK' : `${combo.filter((c) => o.held.has(c)).length} OF 6`,
        mid + 54, y + i * 34 + 4, done ? C.gold : C.muted);
    });
    y += 4 * 34 + 12;
    if (o.asking) {
      g.fillStyle = C.gold;
      g.fillRect(mid - 150, y - 8, 300, 38);
      drawText(g, o.asking, mid, y - 1, C.ink, { size: 1, align: 0.5 });
      drawText(g, 'ESC CANCELS', mid, y + 15, C.ink, { align: 0.5 });
      return;
    }
    const all = o.combosDone.every(Boolean);
    drawText(g, all ? 'ALL GOOD FOR TWO PLAYERS' : 'LEFT THREE: PLAYER 1   RIGHT THREE: PLAYER 2',
      mid, y, all ? C.gold : C.white, { align: 0.5 });
    drawText(g, 'ENTER  CHANGE THE KEYS     DELETE  USUAL KEYS     ESC  BACK', mid, y + 20, C.muted, { align: 0.5 });
  }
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
