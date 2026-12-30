import { kitOf, TEAMS } from '../data/teams';
import { MATCH } from '../data/tuning';
import type { Match } from '../sim/match';
import { CENTER_Y } from '../sim/rink';
import type { GameEvent, Side, World } from '../sim/types';

/** Something said on the air. 0 calls the play, 1 is the expert beside them. */
export interface Line {
  text: string;
  who: 0 | 1;
  /**
   * 1 is chatter, only for when nobody is talking. 2 cuts off chatter. 3 cuts
   * off anything, and is shouted.
   */
  weight: 1 | 2 | 3;
  /** What the expert adds once this is finished. */
  then?: Line;
}

/** `{a}` and so on are filled in. Every list is gone through without repeating the last one. */
const SAY = {
  welcome: ['Welcome to {rink}! {home} against {away}!', 'Good evening from {rink}! Tonight, {away} visits {home}!', 'Hello hockey fans! It\'s {home} and {away}, live from {rink}!'],
  banter: ['I\'ve been waiting for this one all week.', 'Somebody is going into the boards tonight.', 'Sharpen those skates, folks!', 'I can smell the popcorn from here.'],
  period: ['Here comes period {n}!', 'Back under way in period {n}.', 'Skates on! Period {n}.'],
  extra: ['Overtime! The next goal wins!'],
  draw: ['{a} wins the draw.', 'Clean win for {a}.', '{a} gets it back.', '{team} win the face-off.'],
  carry: ['{a} on the move.', 'Here is {a}.', '{a} looking for room.', '{team} are pressing.', '{a} picks up speed.', '{a} has it.'],
  shot: ['{a} shoots!', '{a} fires!', 'Shot by {a}!', '{a} lets it go!'],
  blast: ['{a} winds up and blasts it!', 'What a rocket from {a}!', '{a} with a cannon!', '{a} hammers it!'],
  onetimer: ['One timer!', '{a}, one timer!', 'First touch, {a}!'],
  save: ['Save, {g}!', 'Stopped by {g}!', '{g} has it covered.', '{g} says no!'],
  robbed: ['Oh! What a stop by {g}!', '{g} robs them!', 'How did {g} get to that one?', 'Denied! {g} slams the door!'],
  post: ['Off the post!', 'It rings off the iron!', 'Hit the post! So close!'],
  hit: ['{a} flattens {b}!', 'Oh, big hit by {a}!', 'Down goes {b}!', '{a} runs right over {b}!', 'Boom! {a} on {b}!'],
  ouch: ['That one shook the building.', '{b} will feel that tomorrow.', 'I felt that up here!', 'Keep your head up, {b}!'],
  steal: ['Picked off!', 'Stolen away.', 'Poked loose!', 'Turnover!'],
  goal: ['{a} scores!', 'It\'s in! {a}!', 'Goal! {a} finds the net!', 'Shoots, scores! {a}!', '{a} buries it!'],
  loose: ['It\'s in! {team} score!', 'Goal, {team}!'],
  hat: ['Hat trick! Hat trick for {a}!', 'That\'s three for {a}! Here come the hats!'],
  hot: ['{a} is on fire!', 'That\'s two for {a}. Look out!'],
  tied: ['We\'re all tied up at {x}!', 'And it\'s a brand new game!'],
  lead: ['{team} take the lead!', 'And {team} go in front!'],
  assist: ['Lovely feed from {b}.', '{b} put it right on the tape.', 'Give {b} half of that one.'],
  alone: ['All alone out there. Beautiful.', 'You can\'t leave that much net open.', 'Top drawer finish!', 'The goalie never had a chance.'],
  again: ['Watch this one again.', 'Let\'s see that in slow motion.', 'Look at that!'],
  gloves: ['The gloves are off!', 'Uh oh! They\'re dropping the gloves!', 'Here we go! {a} and {b}!'],
  punches: ['Right hand! Left hand!', 'They\'re really going at it!', 'Haymakers!'],
  winner: ['{a} wins the fight! {b} heads to the box.', 'That one goes to {a}!'],
  back: ['{team} are back to full strength.'],
  ten: ['Ten seconds left!', 'Ten seconds! Can they get one more?'],
  end: ['And that\'s the end of period {n}.', 'There\'s the horn!'],
  level: ['It\'s {x} apiece.'],
  blank: ['Still no score. Somebody has to break this open.', 'Nothing in it yet. The goalies are winning this one.'],
  ahead: ['{team} lead it, {x} to {y}.'],
  overtime: ['We\'re going to overtime! Next goal wins!'],
  final: ['It\'s all over! {team} win it, {x} to {y}!', 'Final score, {x} to {y}! {team} take it!'],
  sudden: ['It\'s over! {a} wins it in overtime!', 'Overtime winner! {a}! Ball game!'],
  bye: ['What a game. Good night, everybody!', 'You want to play that one again, don\'t you?', 'Drive home safely, folks!'],
} as const;
type Topic = keyof typeof SAY;
type Say = (line: Line, then?: Line) => void;
const COUNT = ['one', 'two', 'three'] as const;

/** "DOYLE" to "Doyle", so it is read as a word. */
const cased = (s: string): string => s.toLowerCase().replace(/(^|[ -])\w/g, (c) => c.toUpperCase());

/**
 * The commentators. They only watch: nothing here can change a match. Feed them
 * every step, and they hand back something to say now and then.
 */
export class Booth {
  private readonly used: Partial<Record<Topic, number>> = {};
  private phase: World['phase'] = 'lineup';
  private clock = 0;
  private oneTimers = 0;
  private stage = '';
  /** Whose turn with the puck was last mentioned, and how long since anyone spoke. */
  private carrier = -1;
  private quiet = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /** Before the opening face-off. */
  welcome(m: Match): Line {
    this.reset(m);
    return { ...this.line('welcome', 0, 2, this.places(m)), then: this.line('banter', 1, 1) };
  }

  reset(m: Match): void {
    this.phase = m.world.phase;
    this.clock = m.clock;
    this.oneTimers = this.quiet = 0;
    this.stage = '';
    this.carrier = -1;
  }

  /** As the replay starts. */
  replay(): Line {
    return this.line('again', 1, 1);
  }

  watch(m: Match, events: readonly GameEvent[], dt: number): Line | null {
    const w = m.world;
    const was = this.phase;
    this.phase = w.phase;
    this.quiet += dt;
    let best: Line | null = null;
    const say: Say = (line, then) => {
      if (!best || best.weight < line.weight) best = then ? { ...line, then } : line;
    };
    for (const e of events) this.hear(m, e, say);

    if (w.phase !== was) {
      if (w.phase === 'lineup' && was === 'break') say(m.period > MATCH.periods ? this.line('extra', 0, 2) : this.line('period', 0, 2, { n: COUNT[m.period - 1]! }));
      else if (w.phase === 'play' && was === 'drop' && w.chain[0] !== undefined) say(this.line('draw', 0, 1, this.names(m, w.chain[0])));
      else if (w.phase === 'fight' && m.fight) say(this.line('gloves', 0, 3, this.names(m, m.fight.who[0], m.fight.who[1])));
      else if (w.phase === 'break') this.summary(m, say);
      else if (w.phase === 'over') this.farewell(m, say);
    }
    const stage = m.fight?.stage ?? '';
    if (stage !== this.stage && m.fight) {
      const { winner, who } = m.fight;
      if (stage === 'go') say(this.line('punches', 1, 2));
      if (stage === 'done') say(this.line('winner', 0, 3, this.names(m, who[winner], who[winner === 0 ? 1 : 0])));
    }
    this.stage = stage;
    if (w.phase === 'play' && m.period <= MATCH.periods && m.clock <= 10 && this.clock > 10) say(this.line('ten', 0, 2));
    this.clock = m.clock;

    // Nothing much going on: say who has the puck.
    const { owner } = w.puck;
    if (w.phase === 'play' && owner >= 0 && owner !== this.carrier && this.quiet > 3.5) {
      this.carrier = owner;
      say(this.line('carry', 0, 1, this.names(m, owner)));
    }
    if (best) this.quiet = 0;
    return best;
  }

  private hear(m: Match, e: GameEvent, say: Say): void {
    const w = m.world;
    switch (e.type) {
      case 'shot': {
        // Everything after this happens fast, so only some shots get a mention.
        const early = m.oneTimers[0] + m.oneTimers[1] > this.oneTimers;
        this.oneTimers = m.oneTimers[0] + m.oneTimers[1];
        const by = w.chain[0] ?? -1;
        if (by < 0) return;
        if (early) say(this.line('onetimer', 0, 2, this.names(m, by)));
        else if (e.power > 0.8) say(this.line('blast', 0, 2, this.names(m, by)));
        else if (this.quiet > 2) say(this.line('shot', 0, 1, this.names(m, by)));
        return;
      }
      case 'save': {
        const g = kitOf(m.teams[w.puck.y < CENTER_Y ? 1 : 0]).players[3];
        const names = { g: cased(g) };
        if (e.power > 0.6) say(this.line('robbed', 0, 2, names));
        else if (this.quiet > 1) say(this.line('save', 0, 1, names));
        return;
      }
      case 'post': return say(this.line('post', 0, 2));
      case 'steal': return this.quiet > 2.5 ? say(this.line('steal', 0, 1)) : undefined;
      case 'return': return say(this.line('back', 1, 1, this.team(m, e.side ?? 0)));
      case 'hit':
        if (e.by === undefined || e.on === undefined) return;
        return say(this.line('hit', 0, 2, this.names(m, e.by, e.on)), this.line('ouch', 1, 1, this.names(m, e.by, e.on)));
      case 'goal': return this.goal(m, e.side ?? 0, say);
      default:
    }
  }

  private goal(m: Match, side: Side, say: Say): void {
    const { goal, tally, score } = m.world;
    const by = goal.by;
    const other: Side = side === 0 ? 1 : 0;
    const names = by >= 0 ? this.names(m, by, goal.assists[0]) : this.team(m, side);
    if (m.period > MATCH.periods) return say(this.line(by >= 0 ? 'sudden' : 'loose', 0, 3, names));
    const more = score[side] === score[other] ? this.line('tied', 1, 2, { x: String(score[0]) })
      : by >= 0 && tally[by] === 2 ? this.line('hot', 1, 2, names)
        : score[side] === score[other] + 1 && score[other] > 0 ? this.line('lead', 1, 2, this.team(m, side))
          : goal.assists.length ? this.line('assist', 1, 2, names) : this.line('alone', 1, 2);
    say(this.line(by < 0 ? 'loose' : tally[by] === 3 ? 'hat' : 'goal', 0, 3, names), more);
  }

  private summary(m: Match, say: Say): void {
    const { score } = m.world;
    if (m.period >= MATCH.periods) return say(this.line('overtime', 0, 3));
    const ahead: Side = score[0] >= score[1] ? 0 : 1;
    const [x, y] = [String(score[ahead]), String(score[ahead === 0 ? 1 : 0])];
    say(this.line('end', 0, 2, { n: COUNT[m.period - 1]! }),
      x === '0' ? this.line('blank', 1, 1) : x === y ? this.line('level', 1, 1, { x }) : this.line('ahead', 1, 1, { ...this.team(m, ahead), x, y }));
  }

  private farewell(m: Match, say: Say): void {
    const { score } = m.world;
    const won: Side = score[0] > score[1] ? 0 : 1;
    say(this.line('final', 0, 3, { ...this.team(m, won), x: String(score[won]), y: String(score[won === 0 ? 1 : 0]) }), this.line('bye', 1, 1));
  }

  private names(m: Match, a: number, b?: number): Record<string, string> {
    const name = (i: number) => cased(kitOf(m.teams[m.world.skaters[i]!.side]).players[i % 3]!);
    return { a: name(a), ...(b === undefined ? {} : { b: name(b) }), ...this.team(m, m.world.skaters[a]!.side) };
  }

  private team(m: Match, side: Side): Record<string, string> {
    return { team: `the ${cased(TEAMS[m.teams[side]].name)}` };
  }

  private places(m: Match): Record<string, string> {
    const [home, away] = [kitOf(m.teams[0]), kitOf(m.teams[1])];
    return { rink: `the ${cased(home.rink)}`, home: cased(home.city), away: cased(away.city) };
  }

  private line(topic: Topic, who: 0 | 1, weight: Line['weight'], fill: Record<string, string> = {}): Line {
    const list = SAY[topic];
    let at = Math.floor(this.random() * list.length);
    if (at === this.used[topic]) at = (at + 1) % list.length;
    this.used[topic] = at;
    const text = list[at]!.replace(/\{(\w+)\}/g, (_, key: string) => fill[key] ?? '');
    // Names filled in at the start of a sentence need a capital.
    return { text: text.replace(/(^|[.!?] )[a-z]/g, (c) => c.toUpperCase()), who, weight };
  }
}
