# Coast to Coast

A light, fast hockey game for the browser, on a computer or a phone: 16-bit
style, with the look of the mid-90s console games. Three skaters and a goalie a side, three 45-second periods, big hits and
the odd fight. See [PLAN.md](PLAN.md) for the thinking behind it.

## Games

- **Cup Final:** one game for the Champions Cup. Both teams are introduced, the ice and
  the boards are dressed for the night. At the end both teams line up to shake hands, and the winners
  lift the cup, skate it round and hang a banner with the season on it. Enter or a tap skips any of that.
- **Quick match:** straight to a game. In the arena and at the Outdoor Classic the lights go down for the
  starting lineups first, and the three stars of the game come out at the end.
- **Shootout:** three shots each, then sudden death. Skate in and beat the goalie, then
  move your own goalie from side to side and press either button to dive.
- **Places:** quick matches and shootouts can be in the arena, in a football stadium at dusk, on a
  rink in the middle of a frozen mountain lake (the last of the sun, and a fire going) or in a backyard at night (under every light they own).
- **Practice:** the ice to yourself.

## Surprises

- **On fire:** score twice in a row with the same player and they are faster, with a harder shot, until
  the other team scores.
- **Double up:** in the last 15 seconds the next goal counts double.
- **A referee:** drops the puck, keeps up with the play from beside the boards, points at the net on a goal,
  waves off posts and hard, fair hits, and stands by when gloves come off. They never get in the way of anybody.
- **Penalties:** in the arena and at the Outdoor Classic, hitting somebody who doesn't have the puck is interference,
  hitting them from behind into the boards is boarding, and a poke that gets their skates is tripping. Each team is let off
  the first time. After that the referee's arm goes up, and play stops once the guilty team touches the puck. That is ten seconds
  in the box and a power play, unless the other team scores first. At most one a team each period, never in overtime, and your
  computer teammates always behave. Trip somebody who is in alone and it is a penalty shot.
- **Every place has a trick:** the lake cracks under big hits, a dog steals the puck in the backyard, snow
  squalls blow it about at the Outdoor Classic, and octopuses land on the ice in the arena.
- **Hat tricks:** three goals by one player and hats of every kind come down, a few at a time, all over the ice.
- **Benches and penalty boxes:** every place has a bench for each team with its players on it, and a penalty box. The lake
  has planks on stumps and a pen made of branches, and the backyard has home-made benches and garden chairs behind a picket
  fence. Whoever is sent off sits there until their time is up.
- **Small touches:** sticks that snap on a hard shot, goalies who stop for a drink, a water bottle that flies off the
  net on a high goal, benches that bang their sticks on the boards, and fans who bang on the glass.
- **Breakable glass:** a big enough hit along the boards shatters the pane.
- **Clean the ice:** drive the ice resurfacer between periods. The more snow you clear, the faster your
  team is in the next one. The pass button skips it and the shoot button honks.
- **Prizes:** win the Cup Final with a team for its championship jersey.

## Controls

| | Skate | With the puck | Without the puck |
|---|---|---|---|
| Main keys | W A S D | Space shoot (hold for power), N pass (hold to aim) | Space hit, N switch player or poke |
| Spare keys | Arrow keys | L shoot (hold for power), K pass (hold to aim) | L hit, K switch player or poke |
| Controller | Stick or D-pad | B shoot (hold for power), A pass (hold to aim) | B hit, A switch player or poke |
| Phone | Left thumb | Red shoot (hold for power), blue pass (hold to aim) | Red hit, blue swap player or poke |

- Plug in or pair an Xbox, PlayStation or Switch style controller and press a button. The game
  then shows that controller's own buttons. Start pauses, the menus work from it, and it rumbles
  on hits and goals where the browser allows it.
- Both sets of keys work at once, so use whichever feels better.
- Pick a team, then its home, away or alternate jersey, or its championship one once you have won the cup. The computer's can be changed too,
  to anything that stands out from yours.
- On phones the players, puck, goalies and nets are 30% bigger on the same rink, so they are easier
  to follow. Goalies are that much quicker too, so it is about as hard to score.
- Hold left or right while you shoot to pick a corner.
- Tap pass and it goes to whoever is nearest the way you steer. Hold it and a dashed line shows where the
  puck would go, off the boards and all. Steer the line, then let go. A ring marks the teammate who would get it.
  Press shoot instead to turn it into a shot.
- Press shoot while a pass is on its way for a one-timer, the best shot there is.
- At a face-off, press pass as soon as the puck drops.
- In a fight, press either button as fast as you can. The loser sits out for ten
  seconds.
- Before your first match an eight-second loading screen shows the controls, and a three-second one after that. Shootouts
  have controls of their own, so they count separately. Enter or a tap skips it.
- Menus, scores and how to play are also written out for screen readers (`src/speech.ts`), with a real button behind every
  line of every menu.
- Tab gets to the game and past it without starting it, and a gold line shows when the keyboard is on it.
- Small letters are drawn taller wherever they would be hard to read: on phones and in small frames on a page.
- On devices that struggle, the film behind the menus runs at half speed before anything is left out.
- The computer changes jerseys if yours are too alike, for colour-blind players as well.
- On a phone, a swipe over the game scrolls the page it is embedded in, until the game is started.
- You choose who to play as: press switch for the teammate nearest the puck, and again for the next.
  Control only moves by itself once a teammate has the puck. Until a pass is caught you still steer the passer.
- Goals are shown again in slow motion. Pass, shoot, Enter or a tap skips the replay.
- P pauses, M mutes and I shows the frame rate. The keys for playing and muting can be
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

They play differently too, whoever is in charge of them:

| Team | How they play |
|---|---|
| Boston | Hits anything that moves |
| Chicago | Always has somebody up the ice for a long pass |
| Detroit | Sends a second player after the puck |
| Montreal | Sits back and waits for a mistake |
| New York | Shoots from anywhere |
| Toronto | Looks for one more pass |

- Every team's centre is a passer, the left wing a shooter and the right wing a tough guy.
- Computer teams fumble hard passes, miss checks and take a moment to react. Your own teammates don't fumble.
- Flatten somebody and they, or their tough guy, may come looking for you. A red tag shows who.
- Late in the last period a team that is behind takes risks, and one that is ahead sits on it. One or two
  goals down, the computer swaps its goalie for a fourth skater.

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
- The app's icons are drawn from the logo. With `npm run dev` going, `/tools/icons.html` shows them.
- `npm run season` plays computer matches and prints average scores.
- `npm run chart` prints how often shots score from around the net.
- Every number that affects the feel is in `src/data/tuning.ts`.

## Publishing

Every change to `main` is checked and then published to GitHub Pages. This needs
switching on once: in the repository's Settings, open Pages and set the source to
GitHub Actions.

The two recordings in `src/audio/recorded/` are used with permission and are not
covered by the MIT licence.
