# Arcade Hockey

A light, fast, 16-bit style hockey game for the browser. See [PLAN.md](PLAN.md)
for where it is going. Right now it is a practice rink: one skater, two goalies
and a puck.

## Controls

| | Skate | Shoot (hold for power) / speed burst | Pass / reach |
|---|---|---|---|
| Left side | W A S D | G | F |
| Right side | Arrow keys | L | K |

Hold left or right while you shoot to pick a corner. P pauses, M mutes, T tests
whether your keyboard can handle two players, and I shows the frame rate.

## Working on it

```bash
npm install
```

```bash
npm run dev
```

- `npm test` checks the rules and the goalie.
- `npm run chart` prints how often shots score from around the net.
- `npm run build` makes the whole game as one file, `dist/index.html`.
- Every number that affects the feel is in `src/data/tuning.ts`.
