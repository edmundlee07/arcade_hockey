import { ROLES } from '../data/styles';
import type { Style } from '../data/styles';
import { slotOf } from '../data/teams';
import { bulk, LEVELS, NET, RINK, SHOT, SKATER, STEP } from '../data/tuning';
import type { Level } from '../data/tuning';
import { isAlone } from '../sim/penalties';
import { CENTER_X, clamp, goalLineY, outward } from '../sim/rink';
import type { Input, Side, Skater, World } from '../sim/types';
import { active, laneGap, random } from '../sim/world';

/**
 * Decides what every computer-run skater wants to do this step. It fills in
 * the same input a keyboard would, so computer players can't cheat the rules.
 *
 * `human[side]` is the index of the skater a person is controlling, or -1.
 * `stakes` is how each side feels about the score: 1 is desperate for a goal,
 * -1 is hanging on to a lead.
 */
export function thinkAll(
  w: World, human: readonly [number, number], levels: readonly [keyof typeof LEVELS, keyof typeof LEVELS], out: Input[],
  styles: readonly [Style, Style], stakes: readonly [number, number],
): void {
  for (const side of [0, 1] as const) {
    const team: number[] = [];
    w.skaters.forEach((s, i) => {
      if (s.side === side && active(s)) team.push(i);
    });
    // Nearest to the puck first. People get a head start, so computer
    // teammates don't race them for every loose puck.
    const p = w.puck;
    const px = p.x + p.vx * 0.25;
    const py = p.y + p.vy * 0.25;
    const far = (i: number) => {
      const s = w.skaters[i]!;
      return Math.hypot(s.x - px, s.y - py) - (human[side] === i ? 45 : 0);
    };
    team.sort((a, b) => far(a) - far(b));
    const holder = p.owner >= 0 ? w.skaters[p.owner]!.side : p.passTo >= 0 ? w.skaters[p.passTo]!.side : -1;
    team.forEach((i, rank) => {
      if (human[side] === i) return;
      const me = w.skaters[i]!;
      const input = out[i]!;
      const level = LEVELS[levels[side]];
      const mine = p.owner === i || p.passTo === i;
      if (behind(me, holder, mine, level)) {
        // Still going where they were going.
        input.b1 = input.b2 = false;
        return;
      }
      input.x = input.y = 0;
      input.b1 = input.b2 = false;
      const way: Way = { level, style: styles[side], stakes: stakes[side], role: ROLES[slotOf(i)]! };
      if (p.owner === i) carry(w, i, me, way, input);
      else if (p.passTo === i) receive(w, me, level, input);
      else if (me.mad > 0 && payBack(w, me, input)) return;
      else if (holder === side) support(w, i, me, team, way, input);
      else defend(w, me, rank, holder >= 0, human[side] >= 0, way, input);
    });
  }
}

type Skill = (typeof LEVELS)[Level];
/** Everything that decides how somebody plays: how good, whose team, what the score is and what they are for. */
interface Way { level: Skill; style: Style; stakes: number; role: (typeof ROLES)[number] }

/** Whether somebody hasn't caught up yet: with the puck changing hands, or with a check that missed. */
function behind(me: Skater, holder: Side | -1, mine: boolean, level: Skill): boolean {
  me.mad = Math.max(0, me.mad - STEP);
  if (me.lost > 0) {
    me.lost -= STEP;
    // Landing it ends the burst early, and there is nothing to recover from.
    if (me.burst <= 0 && me.lost > MISSED) me.lost = 0;
    if (!mine && me.burst <= 0 && me.lost > 0) return true;
  }
  if (holder !== me.saw) {
    me.saw = holder;
    me.late = level.notice * (0.6 + 0.8 * Math.abs(me.lane));
  }
  me.late = Math.max(0, me.late - STEP);
  return me.late > 0 && !mine;
}

/** Throws a check, and lives with it if it misses. */
function check(me: Skater, input: Input): void {
  input.b2 = true;
  me.lost = SKATER.burstTime + MISSED;
}

/** Goes after whoever flattened them. False if there is nobody to go after. */
function payBack(w: World, me: Skater, input: Input): boolean {
  const foe = w.skaters[me.foe];
  if (!foe || !active(foe)) return false;
  const d = Math.hypot(foe.x - me.x, foe.y - me.y);
  const t = clamp(d / 230, 0, 0.6);
  head(input, me, foe.x + foe.vx * t, foe.y + foe.vy * t);
  if (d < 62 && !me.prevB2 && me.burstWait <= 0 && often(w, 5)) check(me, input);
  return true;
}
/** Seconds of gliding on after a check that hit nothing. */
const MISSED = 0.45;
const other = (s: Side): Side => (s === 0 ? 1 : 0);
/** True about `rate` times a second. */
const often = (w: World, rate: number): boolean => random(w) < rate * STEP;

function head(input: Input, me: Skater, x: number, y: number, ease = 0): void {
  // Round a net, rather than into it.
  for (const side of [0, 1] as const) {
    const out = outward(side);
    const [front, back] = [goalLineY(side) + out * 6, goalLineY(side) - out * (NET.depth + SKATER.radius)];
    const wide = NET.halfWidth + SKATER.radius + 3;
    const through = [front, back].some((at) => {
      const t = (at - me.y) / (y - me.y || 1);
      return t > 0 && t < 1 && Math.abs(me.x + (x - me.x) * t - CENTER_X) < wide;
    });
    if (!through) continue;
    const off = me.x - CENTER_X;
    const way = Math.sign(Math.abs(off) > 4 ? off : x - CENTER_X) || 1;
    // Out to the corner of it first, then along its side.
    const beside = Math.abs(off) >= wide - 2;
    x = CENTER_X + way * (wide + 5);
    y = beside ? ((me.y - (front + back) / 2) * out > 0 ? back - out * 4 : front + out * 4) : (me.y - (front + back) / 2) * out > 0 ? front + out * 8 : back - out * 4;
    break;
  }
  const dx = x - me.x;
  const dy = y - me.y;
  const d = Math.hypot(dx, dy);
  if (d < 3) return;
  // `ease` slows down over the last stretch instead of overshooting.
  const pace = ease > 0 ? Math.min(1, d / ease) : 1;
  input.x = (dx / d) * pace;
  input.y = (dy / d) * pace;
}

function nearestFoe(w: World, x: number, y: number, side: Side): { foe: Skater | null; d: number } {
  let foe: Skater | null = null;
  let d = Infinity;
  for (const s of w.skaters) {
    if (s.side === side || !active(s)) continue;
    const e = Math.hypot(s.x - x, s.y - y);
    if (e < d) {
      foe = s;
      d = e;
    }
  }
  return { foe, d };
}

/** With the puck: attack the net, dodge, and pick between shot and pass. */
function carry(w: World, index: number, me: Skater, { level, style, stakes, role }: Way, input: Input): void {
  const target = other(me.side);
  const line = goalLineY(target);
  const out = outward(target);
  const depth = (me.y - line) * out;
  const off = me.x - CENTER_X;
  const goalie = w.goalies[target];
  const [push, sit] = [Math.max(0, stakes), Math.max(0, -stakes)];

  // Nobody home: from anywhere with a clear look.
  if (goalie.gone && depth > 16 && me.charge < 0 && me.hold <= 0 && often(w, 2.2)) {
    const clear = w.skaters.every((s) => s.side === me.side || !active(s) || laneGap(me.x, me.y, CENTER_X, line, s.x, s.y) > 20);
    if (clear) {
      head(input, me, CENTER_X, line);
      input.x *= 0.05;
      me.lane = 0.01;
      me.hold = STEP * 6;
      input.b2 = true;
      return;
    }
  }

  if (me.hold > 0) {
    // Winding up. Hold the stick towards the corner the goalie has left open.
    me.hold -= STEP;
    input.x = me.lane;
    input.y = -out * 0.3;
    input.b2 = me.hold > 0;
    return;
  }
  // Decide on a lane when the puck is won, and again now and then.
  if (often(w, 0.7) || Math.abs(me.lane) < 0.05) me.lane = random(w) * 2 - 1;

  // Ahead of the net, cut towards the far side. Behind it, come back out.
  if (depth < 12) head(input, me, CENTER_X + Math.sign(off || 1) * 95, line + out * 62);
  else if (depth > 130) head(input, me, CENTER_X + me.lane * 145, line + out * 105);
  else head(input, me, CENTER_X - Math.sign(off || 1) * 28, line + out * 48);

  // Lean away from anyone close and in the way.
  const { foe, d } = nearestFoe(w, me.x + input.x * 14, me.y + input.y * 14, me.side);
  if (foe && d < 48) {
    const lean = (1 - d / 48) * 1.1;
    input.x += ((me.x - foe.x) / d) * lean;
    input.y += ((me.y - foe.y) / d) * lean * 0.6;
  }
  const room = RINK.boards + 22;
  if (me.x < room) input.x = Math.max(input.x, 0.4);
  if (me.x > RINK.width - room) input.x = Math.min(input.x, -0.4);

  if (depth > 16 && depth < 120 && Math.abs(off) < 105) {
    const close = Math.max(0.08, 1 - depth / 110);
    const angle = 1 - Math.abs(off) / 130;
    const open = Math.abs(goalie.x - CENTER_X) / 10;
    if (often(w, level.shootRate * style.shoot * role.shoot * (1 + push * 0.7) * (close * angle * 2 + open * close))) {
      const hurried = d < 40;
      me.hold = hurried ? STEP * 3 : SHOT.tapTime + random(w) * SHOT.chargeTime * 0.7;
      const away = goalie.x > CENTER_X + 1 ? -1 : goalie.x < CENTER_X - 1 ? 1 : random(w) < 0.5 ? -1 : 1;
      me.lane = random(w) < level.aim ? away : random(w) * 2 - 1;
      input.b2 = true;
      return;
    }
  }

  // From further out, let one go now and then if nobody is in the way.
  const range = style.long > 2 || push > 0.5 ? 290 : 215;
  if (depth >= 120 && depth < range && Math.abs(off) < 120 && d > 44 && often(w, level.longShot * style.long * role.shoot * (1 + push) * (1 - sit * 0.6))) {
    me.hold = SHOT.chargeTime * (0.5 + random(w) * 0.5);
    me.lane = random(w) * 2 - 1;
    input.b2 = true;
    return;
  }

  // Pass when pressed, or when someone is better placed.
  let best = -1;
  let bestGain = 0;
  w.skaters.forEach((mate, i) => {
    if (i === index || mate.side !== me.side || !active(mate)) return;
    const gap = nearestFoe(w, mate.x, mate.y, me.side).d;
    let lane = 60;
    for (const s of w.skaters) if (s.side !== me.side && active(s)) lane = Math.min(lane, laneGap(me.x, me.y, mate.x, mate.y, s.x, s.y));
    if (lane < 16 || gap < 24) return;
    const mateDepth = (mate.y - line) * out;
    if (mateDepth < 14) return;
    // Worth more to whoever can finish.
    const gain = (depth - mateDepth) / (style.stretch > 2 ? 85 : 130) + (ROLES[slotOf(i)]!.shoot - 1) * 0.5 + (Math.min(gap, 80) - Math.min(d, 80)) / 60
      + (mateDepth < 110 && Math.abs(mate.x - CENTER_X) < 80 ? (depth < 210 ? 1.3 : 0.4) : 0);
    if (gain > bestGain) {
      best = i;
      bestGain = gain;
    }
  });
  const pressed = d < 36 ? 1.8 : 0.5;
  if (best >= 0 && me.charge < 0 && often(w, level.passRate * style.pass * role.pass * pressed * Math.min(2, bestGain))) {
    const mate = w.skaters[best]!;
    head(input, me, mate.x, mate.y);
    input.b1 = true;
  }
}

/** A pass is coming: go and meet it, maybe with a one-timer ready. */
function receive(w: World, me: Skater, level: Skill, input: Input): void {
  const p = w.puck;
  const t = clamp(Math.hypot(p.x - me.x, p.y - me.y) / 420, 0, 0.6);
  const target = other(me.side);
  const line = goalLineY(target);
  const depth = (me.y - line) * outward(target);
  // One that was aimed may be going the other way for now, to come back off the boards.
  if (p.led > 0.15) head(input, me, p.meetX, p.meetY, 10);
  else head(input, me, p.x + p.vx * t, p.y + p.vy * t, 14);
  if (me.ready > 0) {
    input.x = w.goalies[target].x > CENTER_X ? -1 : 1;
    return;
  }
  if (depth > 18 && depth < 100 && Math.abs(me.x - CENTER_X) < 85 && !me.prevB2) {
    // Rate chosen so a pass in the air for 0.3 s gives about `oneTimer` odds.
    input.b2 = often(w, level.oneTimer * 4.5);
  }
}

/** A teammate has the puck: get open, one player high and one near the net. */
function support(w: World, index: number, me: Skater, team: readonly number[], { style, stakes }: Way, input: Input): void {
  const p = w.puck;
  const target = other(me.side);
  const line = goalLineY(target);
  const out = outward(target);
  const puckDepth = (p.y - line) * out;
  const carrier = p.owner >= 0 ? p.owner : p.passTo;
  // The teammate further up the ice goes to the net.
  const mates = team.filter((i) => i !== carrier);
  const nth = mates.indexOf(index);
  const depthOf = (i: number) => (w.skaters[i]!.y - line) * out;
  const first = mates.every((i) => i === index || depthOf(index) < depthOf(i) || (depthOf(index) === depthOf(i) && index < i));
  const across = p.x > CENTER_X ? -1 : 1;
  let x: number;
  let y: number;
  if (first) {
    const ahead = clamp(puckDepth - 115 * style.stretch, 48, 640);
    x = CENTER_X + across * (puckDepth < 200 ? 55 : 125);
    y = line + out * ahead;
  } else {
    // Alone at the back, unless they need a goal or there are enough of them.
    x = CENTER_X + across * (mates.length > 2 ? (nth % 2 ? -95 : 30) : -20);
    y = line + out * clamp(puckDepth + 80 - Math.max(0, stakes) * 60 + Math.max(0, -stakes) * 70, 110, 700);
  }
  // Drift off anyone standing in the way of a pass.
  const { foe, d } = nearestFoe(w, x, y, me.side);
  if (foe && d < 34) x += (x > foe.x ? 1 : -1) * (34 - d);
  head(input, me, x, y, 26);
}

/** Without the puck: one chases, one marks, one guards the front of the net. */
function defend(w: World, me: Skater, rank: number, theirs: boolean, helper: boolean, { level, style, stakes, role }: Way, input: Input): void {
  const p = w.puck;
  const line = goalLineY(me.side);
  const out = outward(me.side);
  const near = Math.hypot(p.x - me.x, p.y - me.y);
  const puckDepth = (p.y - line) * out;
  const eager = level.pokeRate * 0.7 * style.check * role.check;
  const press = clamp(style.press + stakes * 0.7, 0, 1);
  const trap = clamp(style.trap - stakes, 0, 1);

  // Some players will hit anybody.
  if (style.check * role.check > 2.5 && !me.prevB2 && me.burstWait <= 0) {
    const { foe, d } = nearestFoe(w, me.x, me.y, me.side);
    if (foe && d > 24 && d < 50 && often(w, eager * 0.35)) {
      head(input, me, foe.x + foe.vx * 0.12, foe.y + foe.vy * 0.12);
      check(me, input);
      return;
    }
  }
  // Sitting back: let them come out of their own end, and wait in the middle.
  if (rank === 0 && theirs && trap > 0.5 && puckDepth > 560) {
    head(input, me, CENTER_X + (p.x - CENTER_X) * 0.5, line + out * 440, 30);
    return;
  }
  // Close to our own net, a computer teammate helps a person chase.
  const helping = rank === 1 && helper && (p.y - line) * out < 260;
  // A second one goes in after it while it is deep in the other end.
  const hounding = rank === 1 && theirs && puckDepth > 720 - press * 330 && press > 0.4;
  if (rank === 0 || helping || hounding || (!theirs && near < 60)) {
    if (p.heldBy >= 0) {
      head(input, me, CENTER_X + (me.x > CENTER_X ? 60 : -60), line + out * 220, 30);
      return;
    }
    const t = clamp(near / 230, 0, 0.7);
    // Head off the carrier on the net side, rather than trailing behind.
    const goalSide = hounding ? -30 : theirs && near > 30 ? 16 : 0;
    head(input, me, p.x + p.vx * t, p.y + p.vy * t - out * goalSide);
    if (theirs && near < 26 && !me.prevB1) input.b1 = often(w, level.pokeRate);
    // Beaten, with only the goalie left: a desperate reach at whatever is nearest.
    else if (w.strict[me.side] && p.owner >= 0 && near < 52 * bulk && !me.prevB1 && isAlone(w, p.owner)) input.b1 = often(w, 0.6);
    const lined = near > 24 && near < 75 && (p.x - me.x) * input.x + (p.y - me.y) * input.y > near * 0.9;
    if (lined && !me.prevB2 && me.burstWait <= 0 && often(w, eager)) check(me, input);
    return;
  }
  if (rank === 1 && theirs) {
    // Stay between our net and their most dangerous player without the puck.
    let mark: Skater | null = null;
    let danger = Infinity;
    w.skaters.forEach((s, i) => {
      if (s.side === me.side || i === p.owner || !active(s)) return;
      const d = Math.hypot(s.x - CENTER_X, s.y - line);
      if (d < danger) {
        mark = s;
        danger = d;
      }
    });
    if (mark) {
      const m: Skater = mark;
      head(input, me, m.x + (CENTER_X - m.x) * 0.2, m.y + (line - m.y) * 0.2, 20);
      return;
    }
  }
  // In front of our net when the puck is near it, further out when it isn't.
  const up = clamp(puckDepth * (0.5 - trap * 0.08), 40, (rank === 1 ? 430 : 300) + press * 70 - trap * 60);
  const x = CENTER_X + (p.x - CENTER_X) * (rank === 1 ? -0.45 : 0.35);
  head(input, me, x, line + out * up, 24);
}
