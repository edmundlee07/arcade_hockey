# Arcade Hockey

A light, fast hockey game for the browser, on a computer or a phone: 16-bit
style, with the look of the mid-90s console games. Three skaters and a goalie a side, three one-minute periods, big hits and
the odd fight. See [PLAN.md](PLAN.md) for the thinking behind it.

## Games

- **Cup Final:** one game for the Champions Cup. Both teams are introduced, the ice and
  the boards are dressed for the night, and the winners lift the cup, skate it round and
  hang a banner with the season on it. Enter or a tap skips any of that.
- **Quick match:** straight to a game.
- **Shootout:** three shots each, then sudden death. Skate in and beat the goalie, then
  move your own goalie from side to side and press either button to dive.
- **Places:** quick matches and shootouts can be in the arena, on a frozen pond (snowbanks
  stop the puck) or in a backyard at night (the boards bounce a little oddly).
- **Practice:** the ice to yourself.

## Controls

| | Skate | With the puck | Without the puck |
|---|---|---|---|
| Main keys | W A S D | Space shoot (hold for power), N pass | Space hit, N switch player or poke |
| Spare keys | Arrow keys | L shoot (hold for power), K pass | L hit, K switch player or poke |
| Controller | Stick or D-pad | B shoot (hold for power), A pass | B hit, A switch player or poke |
| Phone | Left thumb | Red shoot (hold for power), blue pass | Red hit, blue swap player or poke |

- Plug in or pair an Xbox, PlayStation or Switch style controller and press a button. The game
  then shows that controller's own buttons. Start pauses, the menus work from it, and it rumbles
  on hits and goals where the browser allows it.
- Both sets of keys work at once, so use whichever feels better.
- Pick a team, then its home, away or alternate jersey. The computer's can be changed too,
  to anything that stands out from yours.
- On phones the players, puck, goalies and nets are 30% bigger on the same rink, so they are easier
  to follow. Goalies are that much quicker too, so it is about as hard to score.
- Hold left or right while you shoot to pick a corner.
- Press shoot while a pass is on its way for a one-timer, the best shot there is.
- At a face-off, press pass as soon as the puck drops.
- In a fight, press either button as fast as you can. The loser sits out for ten
  seconds.
- B changes the score box: Broadcast, Ribbon, Corner, Arena or Classic.
- Before each match an eight-second loading screen shows the controls. Enter or a tap skips it.
- You choose who to play as: press switch for the teammate nearest the puck, and again for the next.
  Control only moves by itself once a teammate has the puck. Until a pass is caught you still steer the passer.
- Goals are shown again in slow motion. Pass, shoot, Enter or a tap skips the replay.
- P pauses, M changes the sound and I shows the frame rate. Every key can be
  changed under Controls, on the title screen or while paused.

## Teams

Every team has 12 points to spend, so pick the style you like.

| Team | Speed | Shot | Hits | Goalie |
|---|---|---|---|---|
| Boston Privateers | 2 | 3 | 5 | 2 |
| Chicago Hounds | 5 | 3 | 1 | 3 |
| Detroit Motors | 4 | 2 | 4 | 2 |
| Montreal Owls | 3 | 2 | 2 | 5 |
| New York Pigeons | 4 | 4 | 2 | 2 |
| Toronto Beavers | 3 | 3 | 3 | 3 |

The cities are real; the nicknames, badges and players are invented. If two teams'
colours are too alike, the visitors wear white.

## Working on it

```bash
npm install
```

```bash
npm run dev
```

- `npm test` checks the rules, the goalie, the tunes, the thumb controls and the
  camera.
- `npm run build` makes the game in `dist`. `index.html` alone is the whole game;
  the other files are for home-screen install and playing offline.
- `npm run newcomer` plays as a beginner and as an average player at each level.
- `npm run teams` plays every team against every other.
- `npm run season` plays computer matches and prints average scores.
- `npm run chart` prints how often shots score from around the net.
- Every number that affects the feel is in `src/data/tuning.ts`.

## Publishing

Every change to `main` is checked and then published to GitHub Pages. This needs
switching on once: in the repository's Settings, open Pages and set the source to
GitHub Actions.

The two recordings in `src/audio/recorded/` are used with permission and are not
covered by the MIT licence.
