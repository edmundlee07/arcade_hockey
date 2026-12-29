import { thinkAll } from '../ai/players';
import { LEVELS, MATCH, STEP } from '../data/tuning';
import type { Level } from '../data/tuning';
import { CENTER_X, CENTER_Y } from './rink';
import type { Input, Side, World } from './types';
import { createWorld, emit, random, resetPositions, step } from './world';

export interface Match {
  world: World;
  /** 1 to 3, then 4 for overtime. */
  period: number;
  /** Seconds left in the period. In overtime, seconds played. */
  clock: number;
  /** Which sides are played by a person. */
  people: readonly [boolean, boolean];
  levels: readonly [Level, Level];
  /** The skater each side is controlling, or -1 for the computer. */
  control: [number, number];
  switchWait: [number, number];
  /** Seconds each centre is locked out for pressing too early. */
  early: [number, number];
  /** When the computer's centres will react to the drop. */
  react: [number, number];
  /** Input for each skater, reused every step. */
  inputs: Input[];
  /** Goals and one-timer counts for the final screen. */
  oneTimers: [number, number];
}

const SIDES = [0, 1] as const;
/** Centre, then two wings, as offsets from the dot for the bottom team. */
const LINEUP = [[0, 23], [-66, 42], [66, 42]] as const;

export function createMatch(
  people: readonly [boolean, boolean], level: Level, seed: number, against: Level = level,
): Match {
  const world = createWorld([0, 0, 0, 1, 1, 1], seed);
  // A person's teammates are always decent, whatever the difficulty.
  const levels = [people[0] ? 'normal' : against, people[1] ? 'normal' : level] as const;
  const m: Match = {
    world, period: 1, clock: MATCH.periodTime, people, levels,
    control: [-1, -1], switchWait: [0, 0], early: [0, 0], react: [0, 0], oneTimers: [0, 0],
    inputs: world.skaters.map(() => ({ x: 0, y: 0, b1: false, b2: false })),
  };
  for (const s of world.skaters) s.speed = people[s.side] ? 1 : LEVELS[levels[s.side]].speed;
  for (const g of world.goalies) g.quick = people[g.side] ? (people[0] && people[1] ? 1 : LEVELS[level].yourGoalie) : LEVELS[levels[g.side]].goalie;
  lineUp(m, MATCH.opening);
  return m;
}

export const isOvertime = (m: Match): boolean => m.period > MATCH.periods;

function lineUp(m: Match, wait: number = MATCH.lineup): void {
  const w = m.world;
  resetPositions(w);
  w.skaters.forEach((s, i) => {
    const [x, y] = LINEUP[i % 3]!;
    s.x = CENTER_X + x;
    s.y = CENTER_Y + (s.side === 0 ? y : -y);
    s.lane = 0;
    s.hold = 0;
  });
  w.phase = 'lineup';
  w.phaseTime = wait;
  w.puck.z = 26;
  w.events.length = 0;
  m.early = [0, 0];
  for (const side of SIDES) {
    if (m.people[side]) m.control[side] = side * 3;
    m.react[side] = LEVELS[m.levels[side]].drop * (0.6 + random(w) * 0.8);
  }
}

/** Advances the match by one step. `players` is one input for each side. */
export function stepMatch(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  switch (w.phase) {
    case 'lineup':
    case 'drop':
      faceoff(m, players);
      return;
    case 'break':
      w.events.length = 0;
      w.phaseTime -= STEP;
      if (w.phaseTime <= 0) {
        m.period++;
        m.clock = isOvertime(m) ? 0 : MATCH.periodTime;
        lineUp(m);
      }
      return;
    case 'over':
      w.events.length = 0;
      return;
    default:
      play(m, players);
  }
}

/** Both centres wait for the puck. First to press button 1 after it drops wins. */
function faceoff(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  const p = w.puck;
  w.events.length = 0;
  w.time += STEP;
  const pressed: [boolean, boolean] = [false, false];
  for (const side of SIDES) {
    m.early[side] = Math.max(0, m.early[side] - STEP);
    const centre = w.skaters[side * 3]!;
    if (m.people[side]) {
      pressed[side] = players[side].b1 && !centre.prevB1;
      centre.prevB1 = players[side].b1;
      centre.prevB2 = players[side].b2;
    } else if (w.phase === 'drop') {
      m.react[side] -= STEP;
      pressed[side] = m.react[side] <= 0;
    }
  }
  w.phaseTime -= STEP;
  if (w.phase === 'drop') p.z = Math.max(0, p.z - STEP * 260);

  if (w.phase === 'lineup') {
    for (const side of SIDES) if (pressed[side]) m.early[side] = MATCH.earlyLock;
    if (w.phaseTime > 0) return;
    w.phase = 'drop';
    w.phaseTime = MATCH.dropWindow;
    emit(w, 'drop', p.x, p.y, 1);
    return;
  }

  const ready = SIDES.filter((s) => pressed[s] && m.early[s] === 0);
  if (ready.length === 0 && w.phaseTime > 0) return;
  const winner: Side = ready.length === 1 ? ready[0]! : random(w) < 0.5 ? 0 : 1;
  // Draw it back to the wing being pointed at, or either one.
  const x = m.people[winner] ? players[winner].x : 0;
  const wing = x < 0 ? 1 : x > 0 ? 2 : random(w) < 0.5 ? 1 : 2;
  const to = w.skaters[winner * 3 + wing]!;
  const angle = Math.atan2(to.y - p.y, to.x - p.x);
  p.vx = Math.cos(angle) * 170;
  p.vy = Math.sin(angle) * 170;
  p.passTo = winner * 3 + wing;
  for (const side of SIDES) {
    const centre = w.skaters[side * 3]!;
    centre.swing = 0.2;
    centre.lock = side === winner ? 0.3 : 0.5;
  }
  w.phase = 'play';
  w.phaseTime = 0;
  p.z = 0;
  emit(w, 'pass', p.x, p.y, 0.5);
}

function play(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  chooseControl(m, players);
  thinkAll(w, m.control, m.levels, m.inputs);
  for (const side of SIDES) {
    const i = m.control[side];
    if (i >= 0) Object.assign(m.inputs[i]!, players[side]);
  }
  const ready = w.puck.owner >= 0 && w.skaters[w.puck.owner]!.ready > 0 ? w.skaters[w.puck.owner]!.side : -1;
  w.skaters.forEach((s, i) => (s.eager = m.control[s.side] === i));
  step(w, m.inputs);
  if (ready >= 0 && w.puck.shot) m.oneTimers[ready as Side]++;

  if (w.phase === 'goal') {
    if (w.phaseTime <= 0) {
      if (isOvertime(m)) finish(m);
      else if (m.clock <= 0) endPeriod(m);
      else lineUp(m);
    }
    return;
  }
  m.clock += isOvertime(m) ? STEP : -STEP;
  // A shot already on its way still counts.
  if (!isOvertime(m) && m.clock <= 0) {
    m.clock = 0;
    if (!w.puck.shot) endPeriod(m);
  }
}

function endPeriod(m: Match): void {
  const w = m.world;
  emit(w, 'horn', CENTER_X, CENTER_Y, 1);
  if (m.period >= MATCH.periods && w.score[0] !== w.score[1]) {
    finish(m);
    return;
  }
  w.phase = 'break';
  w.phaseTime = MATCH.breakTime;
}

function finish(m: Match): void {
  m.world.phase = 'over';
  m.world.phaseTime = 0;
}

/** Decides which skater each person is controlling. */
function chooseControl(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  const p = w.puck;
  for (const side of SIDES) {
    if (!m.people[side]) continue;
    const input = players[side];
    const now = m.control[side];
    m.switchWait[side] = Math.max(0, m.switchWait[side] - STEP);

    // Whoever has the puck, or is about to get it.
    const withPuck = p.owner >= 0 ? p.owner : p.passTo;
    if (withPuck >= 0 && w.skaters[withPuck]!.side === side) {
      take(m, side, withPuck, input);
      continue;
    }
    const me = w.skaters[now]!;
    const distance = (i: number) => Math.hypot(w.skaters[i]!.x - p.x - p.vx * 0.2, w.skaters[i]!.y - p.y - p.vy * 0.2);
    let nearest = now;
    for (let i = side * 3; i < side * 3 + 3; i++) if (distance(i) < distance(nearest)) nearest = i;
    if (nearest === now) continue;
    // Button 1 switches, unless you're close enough to poke at the puck.
    const asked = input.b1 && !me.prevB1 && distance(now) > 34;
    const obvious = m.switchWait[side] === 0 && distance(now) - distance(nearest) > MATCH.autoSwitch;
    if (asked || obvious) take(m, side, nearest, input);
  }
}

function take(m: Match, side: Side, index: number, input: Input): void {
  if (m.control[side] === index) return;
  const s = m.world.skaters[index]!;
  // A button already down shouldn't count as a new press for the new player.
  s.prevB1 = input.b1;
  s.prevB2 = input.b2;
  s.hold = 0;
  s.charge = -1;
  m.control[side] = index;
  m.switchWait[side] = MATCH.autoSwitchWait;
}
