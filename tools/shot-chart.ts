/**
 * Prints how often shots score from around the net, for tuning the goalie.
 * Run with: npm run chart
 */
import { CENTER_X, goalLineY } from '../src/sim/rink';
import { dekeRate, scoringRate } from '../tests/helpers';

const SHOTS = 60;
const pct = (rate: number) => `${Math.round(rate * 100)}%`.padStart(6);

console.log('Standing still     middle          corner, near    corner, far');
console.log('distance  offset   quick   slap    quick   slap    quick   slap');
for (const d of [30, 45, 70, 110, 170, 240]) {
  for (const off of [0, 50]) {
    const at = (aim: number, power: number) => pct(scoringRate(CENTER_X + off, goalLineY(1) + d, aim, power, SHOTS));
    console.log(
      `${String(d).padStart(8)}${String(off).padStart(8)}  ${at(0, 0)} ${at(0, 1)}   ${at(1, 0)} ${at(1, 1)}   ${at(-1, 0)} ${at(-1, 1)}`,
    );
  }
}
console.log('\nSkating across the net, quick shot');
console.log('distance   with the motion   middle   against the motion');
for (const d of [45, 70, 110]) {
  const at = (aim: number) => pct(dekeRate(d, CENTER_X - 80, aim, SHOTS));
  console.log(`${String(d).padStart(8)}   ${at(1)}            ${at(0)}   ${at(-1)}`);
}
