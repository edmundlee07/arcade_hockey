import { dressed } from '../../src/data/teams';
import { Brawl, drawFighter, drawSkater, Gait, Pose } from '../../src/render/body';
import { castOf, picture } from '../../src/render/figure';
import type { Mold } from '../../src/render/mold';

/** The player model from four sides, in the poses that matter most. */
const SHEET: readonly (readonly [string, (s: Mold) => void])[] = [
  ['Standing', (s) => drawSkater(s, Pose.Stand)], ['Ready', (s) => drawSkater(s, Pose.Glide)],
  ['Face-off', (s) => drawSkater(s, Pose.Draw)], ['Stride', (s) => drawSkater(s, 2, Gait.Both)],
  ['Shot', (s) => drawSkater(s, Pose.Shoot)], ['Wind-up', (s) => drawSkater(s, Pose.Windup)],
  ['Fight', (s) => drawFighter(s, Brawl.Guard)], ['Hard stop', (s) => drawSkater(s, Pose.Stop)],
];
const TEAMS = ['privateers', 'hounds', 'beavers', 'motors', 'owls', 'pigeons'] as const;

SHEET.forEach(([name, draw], i) => {
  const cast = castOf(draw);
  const row = document.createElement('section');
  const title = document.createElement('h2');
  title.textContent = name;
  row.append(title, ...[0, 0.75, 1.45, -0.85].map((angle) => picture(dressed(TEAMS[i % TEAMS.length]!, 'home'), cast, angle, 5)));
  document.body.append(row);
});
