import { thinkAll } from '../ai/players';
import { ROLES, STYLES } from '../data/styles';
import type { Style } from '../data/styles';
import { kitOf, slotOf } from '../data/teams';
import type { TeamId } from '../data/teams';
import { bulk, FIGHT, FLOOD, GOAL_PAUSE, GOLDEN, GRUDGE, LEVELS, MATCH, PULL, RINK, SKATER, STEP, STRENGTH } from '../data/tuning';
import type { Level } from '../data/tuning';
import { carryOver, judge, stepWhistle } from './penalties';
import type { Foul } from './penalties';
import { createFlood, stepFlood, swept } from './flood';
import type { Flood } from './flood';
import { freshIce, shoo, stepQuirks } from './quirks';
import { CENTER_X, CENTER_Y, clamp } from './rink';
import { stepReferee } from './referee';
import { stepDuel } from './shootout';
import type { Duel } from './shootout';
import { NO_INPUT } from './types';
import type { Input, Side, Skater, World } from './types';
import { active, benchY, createWorld, emit, makeSkater, random, resetPositions, step, touch } from './world';

export interface Fight {
  /** The fighters, one from each side, and who is ahead: -1 (side 0) to 1 (side 1). */
  who: [number, number];
  bar: number;
  stage: 'intro' | 'go' | 'done';
  time: number;
  /** Seconds left on each fighter's latest punch, and which arm threw it. */
  punch: [number, number];
  arm: [number, number];
  /** Seconds until the computer's next punch. */
  next: [number, number];
  held: [boolean, boolean];
  winner: Side;
}

export interface Match {
  world: World;
  /** 1 to 3, then 4 for overtime. */
  period: number;
  /** Seconds left in the period. In overtime, seconds played. */
  clock: number;
  /** Which sides are played by a person. */
  people: readonly [boolean, boolean];
  levels: readonly [Level | 'mate', Level | 'mate'];
  teams: readonly [TeamId, TeamId];
  /** The skater each side is controlling, or -1 for the computer. */
  control: [number, number];
  /** Seconds each centre is locked out for pressing too early. */
  early: [number, number];
  /** When the computer's centres will react to the drop. */
  react: [number, number];
  /** Input for each skater, reused every step. */
  inputs: Input[];
  /** One-timers and hits by each side. */
  oneTimers: [number, number];
  hits: [number, number];
  /** The skater taking each face-off. */
  centre: [number, number];
  fight: Fight | null;
  fightsLeft: number;
  /** A big hit that is about to turn into a fight. */
  brewing: { wait: number; who: [number, number] } | null;
  /** Whether penalties are called, the one that is on its way, and how many each side has had this period. */
  strict: boolean;
  foul: Foul | null;
  calls: [number, number];
  /** Each side is let off the first time. */
  warned: [boolean, boolean];
  /** Who is in the box for a penalty, or -1. Unlike after a fight, a goal lets them out. */
  serving: number;
  /** Set for a shootout, or a penalty shot. */
  duel: Duel | null;
  /** How each side plays, and the one with an extra skater instead of a goalie, or -1. */
  styles: readonly [Style, Style];
  empty: Side | -1;
  /** Whether the puck has already had its turn at being gold. */
  gilded: boolean;
  /** Whether somebody cleans the ice between periods, and the cleaning going on now. */
  chores: boolean;
  flood: Flood | null;
  /** How much faster the first side skates this period, for a job well done. */
  fresh: number;
}

const SIDES = [0, 1] as const;
/** Just outside the boards on the right. */
const PENALTY_BOX_X = RINK.width + 26;
/** Centre, then two wings, as offsets from the dot for the bottom team. */
const LINEUP = [[0, 23], [-84, 46], [84, 46]] as const;

export function createMatch(
  people: readonly [boolean, boolean], level: Level, seed: number, against: Level = level,
  teams: readonly [TeamId, TeamId] = ['beavers', 'beavers'],
): Match {
  const world = createWorld([0, 0, 0, 1, 1, 1], seed);
  // A person's teammates are always decent, whatever the difficulty.
  const levels = [people[0] ? 'mate' : against, people[1] ? 'mate' : level] as const;
  const m: Match = {
    world, period: 1, clock: MATCH.periodTime, people, levels, teams,
    control: [-1, -1], early: [0, 0], react: [0, 0], oneTimers: [0, 0], hits: [0, 0],
    centre: [0, 3], fight: null, fightsLeft: FIGHT.perPeriod, brewing: null, duel: null,
    strict: false, foul: null, calls: [0, 0], warned: [false, false], serving: -1,
    styles: [STYLES[teams[0]], STYLES[teams[1]]], empty: -1,
    gilded: false, chores: false, flood: null, fresh: 0,
    inputs: world.skaters.map(() => ({ x: 0, y: 0, b1: false, b2: false })),
  };
  world.arcade = true;
  for (const s of world.skaters) s.speed = people[s.side] ? 1 : LEVELS[levels[s.side]].speed;
  for (const g of world.goalies) g.quick = people[g.side] ? (people[0] && people[1] ? 1 : LEVELS[level].yourGoalie) : LEVELS[levels[g.side]].goalie;
  const bonus = (points: number, each: number) => 1 + (points - 3) * each;
  world.skaters.forEach((s, i) => {
    const team = kitOf(teams[s.side]);
    const [role, level] = [ROLES[slotOf(i)]!, LEVELS[levels[s.side]]];
    s.speed *= bonus(team.speed, STRENGTH.speed);
    s.shot = bonus(team.shot, STRENGTH.shot) * role.shot;
    s.might = bonus(team.hits, STRENGTH.hits) * role.might;
    // A team that passes all night is good at it.
    const hands = role.hands / Math.max(1, m.styles[s.side].pass);
    s.fumble = level.fumble * hands;
    s.wild = level.wild * hands;
  });
  for (const g of world.goalies) g.quick *= bonus(kitOf(teams[g.side]).goalie, STRENGTH.goalie);
  lineUp(m, MATCH.opening);
  world.ref.on = true;
  stepReferee(m);
  return m;
}

export const isOvertime = (m: Match): boolean => m.period > MATCH.periods;

export function lineUp(m: Match, wait: number = MATCH.lineup): void {
  const w = m.world;
  // The goalie comes back for a face-off, and the extra skater sits down.
  m.empty = -1;
  w.skaters.length = m.inputs.length = w.tally.length = w.helps.length = Math.min(6, w.skaters.length);
  resetPositions(w);
  shoo(w);
  m.brewing = null;
  for (const side of SIDES) {
    // Whoever is available takes the draw, so a short-handed team can line up.
    const ready = [0, 1, 2].map((i) => side * 3 + i).filter((i) => w.skaters[i]!.out <= 0);
    m.centre[side] = ready[0]!;
    ready.forEach((i, slot) => {
      const s = w.skaters[i]!;
      const [x, y] = LINEUP[slot]!;
      s.x = CENTER_X + x;
      // The two centres stand a stick apart.
      const back = slot === 0 ? y * bulk : y;
      s.y = CENTER_Y + (side === 0 ? back : -back);
      s.lane = 0;
      s.hold = 0;
    });
  }
  for (const s of w.skaters) {
    if (s.out <= 0) continue;
    s.x = PENALTY_BOX_X;
    s.y = CENTER_Y + (s.side === 0 ? 37 : -37);
    s.facing = Math.PI;
  }
  w.phase = 'lineup';
  w.phaseTime = wait;
  w.puck.z = 26;
  w.events.length = 0;
  m.early = [0, 0];
  for (const side of SIDES) {
    if (m.people[side]) m.control[side] = m.centre[side];
    m.react[side] = LEVELS[m.levels[side]].drop * (0.6 + random(w) * 0.8);
  }
}

/** Advances the match by one step. `players` is one input for each side. */
export function stepMatch(m: Match, players: readonly [Input, Input]): void {
  advance(m, players);
  stepReferee(m);
}

function advance(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  if (m.duel) return stepDuel(m, players);
  switch (w.phase) {
    case 'lineup':
    case 'drop':
      faceoff(m, players);
      return;
    case 'fight':
      brawl(m, players);
      return;
    case 'whistle':
      stepWhistle(m);
      return;
    case 'break':
      w.events.length = 0;
      w.phaseTime -= STEP;
      if (m.flood && !m.flood.done) {
        const { flood } = m;
        stepFlood(w, flood, players[0]);
        w.phaseTime = !flood.done ? flood.time + FLOOD.after : flood.skip ? 0.3 : FLOOD.after;
      } else if (w.phaseTime <= 0 && m.chores && !m.flood && m.period < MATCH.periods) {
        m.flood = createFlood(w);
        w.phaseTime = FLOOD.time + FLOOD.after;
      } else if (w.phaseTime <= 0) {
        freshen(m, m.flood ? swept(m.flood) * FLOOD.boost : 0);
        m.flood = null;
        freshIce(w);
        m.period++;
        m.fightsLeft = FIGHT.perPeriod;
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
    const centre = w.skaters[m.centre[side]]!;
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
  const mates = [1, 2].map((i) => winner * 3 + i).filter((i) => i !== m.centre[winner] && w.skaters[i]!.out <= 0);
  const target = mates.length < 2 ? mates[0]! : x < 0 ? mates[0]! : x > 0 ? mates[1]! : mates[random(w) < 0.5 ? 0 : 1]!;
  const to = w.skaters[target]!;
  const angle = Math.atan2(to.y - p.y, to.x - p.x);
  p.vx = Math.cos(angle) * 170;
  p.vy = Math.sin(angle) * 170;
  p.passTo = target;
  touch(w, m.centre[winner]);
  for (const side of SIDES) {
    const centre = w.skaters[m.centre[side]]!;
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
  thinkAll(w, m.control, m.levels, m.inputs, m.styles, [stakes(m, 0), stakes(m, 1)]);
  for (const side of SIDES) {
    const i = m.control[side];
    if (i < 0) continue;
    Object.assign(m.inputs[i]!, players[side]);
    const to = w.puck.passTo;
    if (to < 0 || to === i || w.skaters[to]!.side !== side) continue;
    // The computer skates your teammate onto the pass, but only you can call for the one-timer.
    const coming = passComing(w, side);
    m.inputs[to]!.b2 = coming && players[side].b2 && !w.skaters[i]!.prevB2;
    if (coming) m.inputs[i]!.b1 = m.inputs[i]!.b2 = false;
  }
  w.skaters.forEach((s, i) => (s.eager = m.control[s.side] === i));
  if (w.phase === 'goal') celebrate(m);
  const ready = w.puck.owner >= 0 && w.skaters[w.puck.owner]!.ready > 0 ? w.skaters[w.puck.owner]!.side : -1;
  step(w, m.inputs);
  stepQuirks(w);
  // A button held since the pass isn't a new press once the pass is over.
  for (const side of SIDES) {
    const me = w.skaters[m.control[side]];
    if (me) [me.prevB1, me.prevB2] = [players[side].b1, players[side].b2];
  }
  if (ready >= 0 && w.puck.shot) m.oneTimers[ready as Side]++;

  if (w.phase !== 'goal') stirUp(m);
  judge(m);
  if (w.phase === 'goal') {
    sulk(w);
    if (w.phaseTime <= 0) {
      if (isOvertime(m)) finish(m);
      else if (m.clock <= 0) endPeriod(m);
      else lineUp(m);
    }
    return;
  }
  if (w.phase !== 'play') return;
  pull(m);
  m.clock += isOvertime(m) ? STEP : -STEP;
  if (w.arcade && !m.gilded && m.period === MATCH.periods && m.clock <= GOLDEN.from) {
    m.gilded = w.golden = true;
    emit(w, 'golden', w.puck.x, w.puck.y, 1);
  }
  // As in real hockey, the whole puck has to be in before the horn.
  if (!isOvertime(m) && m.clock <= 0) {
    m.clock = 0;
    endPeriod(m);
  }
}

/** How much a side needs a goal, from 1, or needs there not to be one, to -1. It only starts to matter late on. */
function stakes(m: Match, side: Side): number {
  if (m.people[side] || m.period !== MATCH.periods) return 0;
  const lead = m.world.score[side] - m.world.score[side === 0 ? 1 : 0];
  return -Math.sign(lead) * clamp(1.25 - m.clock / 30, 0, 1);
}

/** A computer team that is running out of time swaps its goalie for another skater. */
function pull(m: Match): void {
  const w = m.world;
  if (m.empty >= 0) {
    const g = w.goalies[m.empty as Side];
    if (g.x > 0 || w.skaters.length > 6 || w.phase !== 'play') return;
    // Over the boards as the goalie sits down.
    const s: Skater = makeSkater(g.side);
    const like = w.skaters[g.side * 3]!;
    Object.assign(s, {
      x: RINK.boards + SKATER.radius + 4, y: benchY(g.side), vx: 120, facing: 0,
      speed: like.speed, shot: like.shot, might: like.might, fumble: like.fumble, wild: like.wild,
    });
    w.skaters.push(s);
    w.tally.push(0);
    w.helps.push(0);
    m.inputs.push({ ...NO_INPUT });
    return;
  }
  if (w.phase !== 'play' || m.period !== MATCH.periods || m.clock > PULL.from || m.clock < PULL.until || m.brewing) return;
  const { owner, y } = w.puck;
  const side = w.skaters[owner]?.side;
  if (side === undefined || m.people[side] || w.skaters.some((s) => s.out > 0)) return;
  const down = w.score[side === 0 ? 1 : 0] - w.score[side];
  // Only with the puck, and once it is well clear of their own net.
  if (down < 1 || down > PULL.behind || (side === 0 ? y > CENTER_Y : y < CENTER_Y)) return;
  m.empty = side;
  w.goalies[side].gone = true;
  emit(w, 'pulled', w.goalies[side].x, w.goalies[side].y, 1, side);
}

/** A goalie who should have had it takes it out on the ice, twice. */
const SLAMS = [GOAL_PAUSE - 0.62, GOAL_PAUSE - 1.12];
function sulk(w: World): void {
  if (!w.goal.soft) return;
  const g = w.goalies[w.puck.y < CENTER_Y ? 1 : 0];
  for (const at of SLAMS) if (w.phaseTime <= at && w.phaseTime > at - STEP) emit(w, 'slam', g.x, g.y, 0.8, g.side);
}

/** Whoever was hit remembers it, or the tough guy does it for them. */
function grudge(m: Match, by: number, on: number): boolean {
  const w = m.world;
  const hitter = w.skaters[by]!;
  if (hitter.mad > 0 && hitter.foe === on) {
    hitter.mad = 0;
    return true;
  }
  const { side } = w.skaters[on]!;
  if (m.people[side] || w.skaters.some((s) => s.side === side && s.mad > 0) || random(w) > GRUDGE.chance) return false;
  const tough = side * 3 + 2;
  const who = on !== tough && w.skaters[tough]!.out <= 0 && random(w) < 0.5 ? tough : on;
  Object.assign(w.skaters[who]!, { mad: GRUDGE.lasts, foe: by });
  return false;
}

/** After a goal, computer teammates skate over to the scorer, and everyone else stops playing. */
function celebrate(m: Match): void {
  const w = m.world;
  const hero = w.skaters[w.goal.by];
  w.skaters.forEach((s, i) => {
    if (m.control[s.side] === i) return;
    const input = m.inputs[i]!;
    Object.assign(input, NO_INPUT);
    if (!hero || s === hero || s.side !== hero.side || !active(s)) return;
    const [dx, dy] = [hero.x - s.x, hero.y - s.y];
    const d = Math.hypot(dx, dy);
    if (d < SKATER.radius * 2 + 4) return;
    const pace = Math.min(1, d / 50) / d;
    input.x = dx * pace;
    input.y = dy * pace;
  });
}

/** Counts hits, and lets a big one boil over into a fight. */
function stirUp(m: Match): void {
  const w = m.world;
  for (const e of w.events) {
    if (e.type !== 'hit' || e.by === undefined || e.on === undefined) continue;
    const by = w.skaters[e.by]!;
    m.hits[by.side]++;
    e.payback = grudge(m, e.by, e.on);
    const even = w.skaters.every((s) => s.out <= 0);
    if (m.brewing || m.foul || m.fightsLeft <= 0 || !even || m.empty >= 0 || m.clock < 4 || isOvertime(m)) continue;
    if (random(w) < FIGHT.chance) {
      m.brewing = { wait: FIGHT.delay, who: by.side === 0 ? [e.by, e.on] : [e.on, e.by] };
    }
  }
  if (!m.brewing || w.puck.shot) return;
  m.brewing.wait -= STEP;
  if (m.brewing.wait > 0) return;
  m.fight = {
    who: m.brewing.who, bar: 0, stage: 'intro', time: FIGHT.intro, punch: [0, 0], arm: [0, 0],
    next: [0.2, 0.2], held: [true, true], winner: 0,
  };
  m.brewing = null;
  m.fightsLeft--;
  w.phase = 'fight';
  emit(w, 'gloves', CENTER_X, CENTER_Y, 1);
}

/** Both sides mash either button. The bar, or time running out, decides it. */
function brawl(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  const f = m.fight!;
  w.events.length = 0;
  w.time += STEP;
  f.time -= STEP;
  for (const side of SIDES) {
    f.punch[side] = Math.max(0, f.punch[side] - STEP);
    const down = players[side].b1 || players[side].b2;
    let swing = m.people[side] && down && !f.held[side];
    f.held[side] = down;
    if (!m.people[side] && f.stage === 'go') {
      f.next[side] -= STEP;
      if (f.next[side] <= 0) {
        swing = true;
        f.next[side] = (0.6 + random(w) * 0.8) / LEVELS[m.levels[side]].punch;
      }
    }
    if (!swing || f.stage !== 'go') continue;
    f.punch[side] = 0.16;
    f.arm[side] = 1 - f.arm[side];
    f.bar += (side === 0 ? -1 : 1) * FIGHT.push * w.skaters[f.who[side]]!.might;
    emit(w, 'punch', side === 0 ? -1 : 1, 0, 0.6, side);
  }
  if (f.stage === 'intro' && f.time <= 0) {
    f.stage = 'go';
    f.time = FIGHT.length;
  } else if (f.stage === 'go' && (f.time <= 0 || Math.abs(f.bar) >= 1)) {
    f.winner = f.bar < 0 ? 0 : f.bar > 0 ? 1 : random(w) < 0.5 ? 0 : 1;
    f.stage = 'done';
    f.time = FIGHT.result;
    emit(w, 'hit', CENTER_X, CENTER_Y, 1, f.winner);
  } else if (f.stage === 'done' && f.time <= 0) {
    const loser = w.skaters[f.who[f.winner === 0 ? 1 : 0]]!;
    loser.out = FIGHT.sitOut;
    m.fight = null;
    lineUp(m);
  }
}

function endPeriod(m: Match): void {
  const w = m.world;
  m.brewing = null;
  w.golden = false;
  emit(w, 'horn', CENTER_X, CENTER_Y, 1);
  if (m.period >= MATCH.periods && w.score[0] !== w.score[1]) {
    finish(m);
    return;
  }
  carryOver(m);
  w.phase = 'break';
  w.phaseTime = MATCH.breakTime;
}

/** Fresh legs for a person's team, in place of whatever they had last period. */
function freshen(m: Match, by: number): void {
  for (const s of m.world.skaters) if (s.side === 0) s.speed *= (1 + by) / (1 + m.fresh);
  m.fresh = by;
}

function finish(m: Match): void {
  m.world.phase = 'over';
  m.world.phaseTime = 0;
}

/**
 * Decides which skater each person is controlling. Control moves to a teammate
 * once they have the puck, never while a pass is still on its way. Otherwise it
 * only changes when button 1 is pressed.
 */
function chooseControl(m: Match, players: readonly [Input, Input]): void {
  const w = m.world;
  const p = w.puck;
  for (const side of SIDES) {
    if (!m.people[side]) continue;
    const input = players[side];
    const now = m.control[side];
    if (p.owner >= 0 && w.skaters[p.owner]!.side === side) {
      take(m, side, p.owner, input);
      continue;
    }
    const me = w.skaters[now]!;
    // Tapping pass twice shouldn't jump ahead of the puck.
    if (passComing(w, side) && me.out <= 0) continue;
    const distance = (i: number) => (active(w.skaters[i]!) ? 0 : 1000) + Math.hypot(w.skaters[i]!.x - p.x - p.vx * 0.2, w.skaters[i]!.y - p.y - p.vy * 0.2);
    // Close to the puck, button 1 pokes at it instead. Nobody can play from the penalty box.
    const asked = input.b1 && !me.prevB1 && (distance(now) > 34 * bulk || !active(me));
    if (!asked && me.out <= 0) continue;
    // The teammate nearest the puck. If that's already you, the next nearest.
    let nearest = -1;
    for (let i = side * 3; i < side * 3 + 3; i++) {
      if (i !== now && w.skaters[i]!.out <= 0 && (nearest < 0 || distance(i) < distance(nearest))) nearest = i;
    }
    if (nearest >= 0) take(m, side, nearest, input);
  }
}

/** Whether a pass is on its way to someone on this side. Not once it has gone past them. */
export function passComing(w: World, side: Side): boolean {
  const { owner, passTo, led, x, y, vx, vy } = w.puck;
  const to = w.skaters[passTo];
  return owner < 0 && to?.side === side && (led > 0 || (to.x - x) * vx + (to.y - y) * vy > 0);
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
}
