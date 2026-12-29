# Arcade Hockey

A light, fast, 16-bit style hockey game for the browser. See [PLAN.md](PLAN.md)
for where it is going. Right now you can play full 3-on-3 matches against the
computer or a friend on the same keyboard.

## Controls

| | Skate | With the puck | Without the puck |
|---|---|---|---|
| Player 1 | W A S D | G shoot (hold for power), F pass | G speed burst, F switch player or poke |
| Player 2 | Arrow keys | L shoot (hold for power), K pass | L speed burst, K switch player or poke |

Playing alone, either set works. Press shoot while a pass is on its way for a
one-timer. At a face-off, press pass as soon as the puck drops.

Hold left or right while you shoot to pick a corner. P pauses, M mutes and I
shows the frame rate.

## Working on it

```bash
npm install
```

```bash
npm run dev
```

- `npm test` checks the rules and the goalie.
- `npm run chart` prints how often shots score from around the net.
- `npm run season` plays computer matches and prints average scores.
- `npm run newcomer` checks how a clumsy beginner does at each level.
- `npm run build` makes the whole game as one file, `dist/index.html`.
- Every number that affects the feel is in `src/data/tuning.ts`.
