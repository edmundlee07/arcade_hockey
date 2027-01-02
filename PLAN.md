# Coast to Coast: project plan

A browser hockey game you can learn in a minute and finish in four. It has the
speed and feel of 16-bit console hockey, with nothing to install.

## The test for every decision

**A person who has never seen the game should score a goal in their first match
without reading instructions.** If a feature makes that harder, it is cut or
hidden behind an option.

## What you chose

| Topic | Decision |
|---|---|
| Opponents | Computer. A second player on the same screen is built, but off the menu for now (`TWO_PLAYERS` in `data/tuning.ts`) |
| Device | Computer first, played entirely on the keyboard. Phones next, so it is built light from the start |
| Teams on ice | 3 skaters each, plus a goalie |
| Look | Mid-90s console hockey: pale lavender ice, soft pink lines, thick panelled boards, checkered shadows, stars with sweater numbers, broadcast graphics in navy, white and red, square pixels. Drawn in real 3D underneath |
| Camera | Automatic: a television view from high behind the net, looking straight up the ice; moves in for fights, and shows goals and face-offs in a small framed picture |
| Contact | Big hits, fights and a few ten-second penalties |
| Match | Three 45-second periods, sudden-death overtime |
| Modes | Cup Final (one game for the cup, with a ceremony), quick match and shootout, the last two in an arena, at an outdoor classic in a stadium, on a pond or in a backyard |
| Teams | 6 invented teams in the Original Six cities |
| Fight result | Loser sits out 10 seconds, winner plays 3 on 2 |
| Goalie | Automatic |

The clock stops for goals, face-offs and fights, so expect a match to take
about 3 minutes in real time, plus the replays and ceremonies.

## How it plays

### Controls: move plus two buttons

NHL '94 on the Genesis put nearly everything on two buttons, and we do the same.

| | You have the puck | You don't have the puck |
|---|---|---|
| **Button 1** | Tap to pass to the teammate you're facing. Hold to aim: a dashed line shows the way the puck will go, off the boards too, and it leaves when you let go | Switch to the skater nearest the puck, and poke at it if close. It never switches by itself, except to a teammate who has the puck. During a pass you keep steering the passer until it is caught |
| **Button 2** | Tap for a quick shot, hold for a slap shot | Burst of speed that becomes a body check on contact |

| | Move | Button 1 | Button 2 |
|---|---|---|---|
| Player 1 | W A S D | N | Space |
| Player 2 | Arrow keys | K | L |

- **Solo:** both sets of keys work, so people can use whichever hand position
  they like.
- **Two players:** both share one keyboard, one on each side.
- **Menus:** move with W A S D or the arrow keys, Enter to select, Esc to go
  back. The mouse is never needed.
- **Changing keys:** Controls, on the title screen and the pause menu. Pick one, press
  its new key. If that key was in use, the two swap.
- **Pause:** P or Esc. The game also pauses if you switch to another window.
- **Learning the keys:** each player's keys appear on screen before the opening
  face-off, so nobody has to look them up.

### The opening screen

First a card says who made it: the letters of ED'S STUDIO drop onto the ice, a wooden
stick slides in under them, and then a puck comes straight at the glass and shatters it.
The game is behind the pieces. Any key skips it.

After that the game opens on a highlight reel, like an arcade machine waiting for a coin: a
rush and a goal under the title, the moment the glass has gone, then a big hit, another goal, the six teams, a save, a
fight, the jerseys and a goal from the playing camera, round and round. There is
no video in it. Matches between computer players are played out of sight, a few
thousandths of a second at a time, and the best moments are played again in slow
motion for close-up cameras (`src/reel.ts`). So every visit has its own reel.
The first rush comes from a few matches known to start well (`STARTERS`), as there is little time to look for one. If there is
none yet, a face-off fills in, and the puck drops at once. After a game the reel carries on with what it had left.
It also shows a shootout, the outdoor classic, the pond, the backyard and the cup going up. Those join in
once their scenery is ready, which is worked on a little at a time in the background.
It carries on behind the menus. People who asked for less movement see a quiet
face-off instead.

### On the ice

- **Skating:** quick to start, with a slight glide when turning. Carrying the
  puck makes you a little slower, so chasers can catch up.
- **One-timers:** press shoot while a pass is on its way to you. This is the
  best shot in the game and the main skill to master.
- **Goalies:** good against straight shots, beatable by one-timers, by cutting
  across the net, and by rebounds.
- **Stealing:** press Button 1 near the puck, or just skate into the carrier.
- **Hits:** a check at speed sends the other player sprawling and frees the
  puck.
- **Few stoppages:** no offside and no icing.
- **Penalties:** no extra buttons. They come from hitting or poking at the wrong moment: interference,
  boarding and tripping. They are there for the power plays, so they are rare: a warning first, then at most one
  a team each period, and the computer is held to the same rules. With or without them the computer wins about as often
  (`src/sim/penalties.ts`).
- **Scoring by the book:** the whole puck has to cross the line, and before the
  horn. Up to two assists, for the last teammates to touch it. A shot counts
  only if it goes in or the goalie has to stop it.
- **Sticks and hands:** some players shoot left and some right, and carry the
  puck on that side. A stick is one rigid piece: a pose places the stick, and
  the hands go where they grip it (`src/render/player.ts`).
- **Stances from real players:** posed against photos of NHL games. Knees bent
  and flat back tipped 35 to 50 degrees, hands wide apart on the stick, strides that
  push out to the side, a nearly flat back for face-offs, and one hand on the
  stick when sprinting without the puck. Tests keep the back at a real angle
  and stop arms and legs from stretching.
- **Moving like real players:** one skate crosses over the other in turns.
  Computer defenders skate backwards to keep watching the puck; whoever a person
  is steering always faces the way they are pushed. Passes and pokes have their own
  moves. These only change the picture, never how anyone plays.
- **After a goal:** the scorer slides on one knee or raises both arms, teammates
  skate in for a hug, and the other side stands or slumps. The beaten goalie's
  head drops. A goalie also stands up out of the crouch while the puck is far away.
- **Target score:** 6 to 10 goals a match between both teams.

### Arcade rules *(Built)*

These do change how a match goes, a little, and the same for both teams. Practice and shootouts
leave them out. All the numbers are in `src/data/tuning.ts`.

- **On fire.** Two goals in a row by one player, with nobody else scoring in between, and they skate 10% faster
  and shoot 12% harder until the other team scores. A flame and an orange ring show who.
- **Double up.** In the last 15 seconds of the third period the next goal counts double. The puck gets a ring round it.
- **Breakable glass.** A big enough hit along the boards shatters the pane. There is a new one next period.
- **A referee** (`src/sim/referee.ts`, drawn by `src/render/official.ts`). They only watch: nothing bounces off them
  and they never use the match's random numbers, so a match goes exactly the same way with or without one.
- **Every place has a surprise** (`src/sim/quirks.ts`). Pond: big hits crack the ice, and the puck hops over the
  cracks. Backyard: the dog runs out, takes the puck and has to be caught. Outdoor Classic: snow squalls slow the
  puck and blow it to one side. Arena: octopuses land on the ice, and skating into one slows you down.
- **Clean the ice.** Between periods whoever is playing alone drives the ice resurfacer (a tractor outdoors) for
  11 seconds. Every patch of snow cleaned makes their team faster next period, 5% at most. One button skips it.
- **Prizes** (`src/prizes.ts`). Win the Cup Final with a team and its championship jersey is yours to wear. It is
  kept in the browser.

Simulated players win about as often with all of this as without it: about 97, 82 and 45 matches in 100 on
Rookie, Pro and All-Star.

### Arcade polish *(Built)*

Everything here is only for show. None of it can change how a match goes.

- **Hits.** The match stops for a blink, the camera jumps in, a ring spreads
  over the ice and a word bursts out beside it. The player on the ice sees stars.
- **Face-offs.** Both teams' colours slam together, the two centres' names
  charge in and meet at VS, GO! bursts out on the drop, and the winner's colours
  ring the dot.
- **Goals.** The letters of GOAL! slam down one at a time, with fireworks,
  spotlights and confetti in team colours. A third goal by the same player brings hats raining down in waves.
- **The rituals** (`src/render/ceremony.ts`). Starting lineups with the lights down, one spotlight a player.
  The three stars of the game (`src/sim/stars.ts`), picked on goals, assists, saves and hits, third star first. A
  handshake line after the Cup Final, where all sixteen pairs really shake hands, each at their own moment (`handshakes.ts`, with arms that move by themselves in `limbs.ts`), sticks and helmets in their left hands, before anybody touches the cup. Quick matches have the first two, in the arena
  and at the Outdoor Classic only, and a rematch goes straight to the face-off. All can be skipped.
- **Benches and penalty boxes** (`BENCHES` in `src/data/tuning.ts` says where). Benches on the left and boxes on the right, in
  the same spot everywhere, so the rules for players going on and off never change. In the arena and at the Outdoor Classic
  the boards in front carry each team's name and colours. There is no glass there, so nobody can go through it.
  A corner picture shows whoever has just been sent off, because an upright phone may not reach that far across.
- **Small touches** (`src/render/touches.ts`). Sticks that snap now and then on a full-power shot, a goalie who has a
  drink at a break, a bottle on each net that flies off when a goal goes in high, benches that bang their sticks on the
  boards after a goal, hit or big save, and fans who bang on the glass when somebody is hit in front of them.
- **Fire.** Full-power shots burn. So does anyone who is on fire.
- **Sounds of a real rink.** Worked out by the game as it starts, so there is
  still nothing to download. The skating, crowd and horns were shaped to match
  measurements of real ones; only the skating and crowd are recordings. A stride is a hard bite,
  an edge that rings and slides about, low crunches, and the other foot touching
  down behind it. Skating is quiet and clearest for whoever is being steered.
  Sticks call for passes and work the puck, never at a steady beat. A hit is
  shoulder, breath, dropped stick and a slide, with the boards and glass if it is
  near them. The crowd is thousands blurred into one, different in each ear. A
  goal takes it a second to build and then it stays up.
- **Real skating and crowds.** The recordings in `src/audio/recorded/` (`skates.mp3`,
  `crowd.mp3`) are used in place of the made ones. The crowd is one steady nine
  seconds; its roars and cheers are the same nine seconds, swelling. Without the
  files the game makes its own.
- **A goal horn for each team**, all our own (`src/audio/horns.ts`). It is heard first, well above the crowd, and the roar takes
  over as it ends. On the pond and in the backyard it comes off the back of a truck. Boston: a ship
  in the harbour. Chicago: two barks and a howl. Detroit: a big truck. Montreal:
  hoo, hoo-hoo, hoooo. New York: an express train. Toronto: the steam whistle at
  the lumber mill. The other team's sounds from the far end of the building. The
  end of a period has one that belongs to the rink: one huge chord over a
  very deep pipe, shaped to match measurements of real ones, that growls and rings round the building. The organ waits for it. Outdoors without a crowd it is the
  referee's whistle and somebody's little horn in a can. The pond and the backyard have a small crowd of their own,
  which is the same recording without the rumble of a building, plus voices, mittens and a cowbell.
- **And of an old barn.** While the puck is in play the organist strolls along quietly underneath: a shuffle, a
  skating waltz, a march and a blues, all our own, with long notes, a walking bass, the shiver of an old electric
  organ, and a rest between them. With the puck in the other team's end it sometimes climbs, a step at a time. There are no
  drums in any of it, as a light tick over and over sounds like a clock. It stops for whistles, goals and shootouts,
  and the NO MUSIC setting turns it off. Outdoors without a crowd, it comes out of a little radio instead.
- **And of an arcade.** Drums behind the organ, three goal songs, and a countdown
  for the last five seconds.
- **Transitions.** Team colours before a match, frost between periods, a sweep
  of the scorer's colours around replays. Menus and team cards slide in.
- People who ask their device for less movement get the words without the shaking,
  flashing and flying.

### Fights

- A big hit sometimes starts one. At most one per period, so it stays a treat.
- The clock stops, and both players mash Button 2 for about 5 seconds.
- The loser sits out for 10 seconds of game time. Play restarts with a face-off.
- Cartoon style: flying gloves and dust clouds, no blood.

### The 6 teams

Every team has 12 points to spend, so none is simply the best. Names are
suggestions and easy to change.

| Team | Speed | Shot | Hitting | Goalie | Plays like |
|---|---|---|---|---|---|
| Boston Privateers | 2 | 3 | 5 | 2 | Bruisers, and the first pick |
| Chicago Hounds | 5 | 3 | 1 | 3 | Fast and fragile |
| Detroit Motors | 4 | 2 | 4 | 2 | Fast and mean |
| Montreal Owls | 3 | 2 | 2 | 5 | A wall in net |
| New York Pigeons | 4 | 4 | 2 | 2 | Counter-attack |
| Toronto Beavers | 3 | 3 | 3 | 3 | Balanced |

Everybody on the ice is one player model (`src/render/player.ts`) with the bones of a real one, half of the height in the legs. Players are a little over six heads tall, with sloping
shoulders, a loose sweater, thick shin pads and narrow ankles, and an open helmet over a
face with its eyes halfway down. Up close the head and helmet are triangle meshes (`src/render/head.ts`):
one sculpted head, with every player's own jaw, nose, brow, cheeks and lips, and four moods that move
the jaw, lips and brows. Nothing hangs in front of the face: at this size even a clear visor
looks like a cage. Only goalies wear one. The gear follows photos of the real thing: air holes and a
thin strap on the helmet, gloves with a pad for every finger joint, a number on each sleeve, a letter for the captain, square shorts that
stop above the knee, ribbed socks over shin pads, laced skates, and a black stick with a white grip. The
gear's maker, "Coast", is made up. Up close all of it is triangle meshes too (`src/render/gear.ts`): clothes
are stretched over the bones of each pose and crease where it bends, and boots, gloves and blades are
sculpted once. They are wrapped in one shared picture of the gear and one of each player's own
sweater (`src/render/fabric.ts`). On the team and jersey cards they are drawn up to twice as big
where the screen has room. Both screens have the same two cards side by side, and the
jersey ones show the front and the back. A gold YOU and a dark CPU point down at their heads.

Every team has a home, an away and an alternate jersey, and a championship one to win (`data/teams.ts`). The jersey screen shows all four for both teams, the last one with a lock until
that team has won the cup. Away is white, and
the alternates have colours of their own: treasure gold, midnight, bare steel, winter sky, old
copper and deep woods. Two jerseys that look alike can't meet: the computer changes. The rink,
crowd and score box always keep each team's usual colours.

Badges are drawn in code (`render/logo.ts`), so they work at any size: on the score
box, team cards, crowd banners and centre ice. The score box is in
`render/scoreboard.ts`. On a phone on its side it leaves its badge off, to show more ice.

**Goal replays** (`replay.ts`): the last second and a half before each goal is shown
again in slow motion before the next face-off, from in front of the net or behind
it in turn. It takes about four seconds, and either button, Enter or a tap skips it.
It plays back recorded positions, so it never affects the match.

### Players and arena

Every player has their own face, hair and skin, with four expressions: calm, shouting,
gritted teeth and hurt. Sweaters carry the team's crest, a name bar and a number, and each
team has its own cut. Goalies wear masks with artwork of their own team, tall pads with knee rolls, a glove
with a laced web, a blocker and a taped stick. Faces and sweaters are painted by code
onto one picture and wrapped round the players. Each player is built twice: plainly for
the high playing view, and in detail for close-ups.

The arena has two decks, a ring of moving lights that changes when someone scores, warm
boxes, pennants, coaches, officials, photographers and made-up signs on the boards. Ice
reflections, rafters and detailed players only appear in close-ups, to keep play smooth.

### Screens

Startup screen (any key or a tap) → title → pick teams and a difficulty (Rookie, Pro, All-Star or Hall of Fame) → pick jerseys
→ eight seconds of loading screen showing everyone's controls (Enter or a tap skips it)
→ match → the winners celebrating beside a table of numbers, with **Rematch** already selected. From the
title to the first face-off should take about 20 seconds, or 25 with the starting lineups, and a
few for anybody who skips.

### Difficulty

Measured with stand-in people over 100 full matches each: a beginner who only chases,
shoots and mashes, and a regular who dodges, passes to open teammates and hits.

| | Rookie | Pro | All-Star |
|---|---|---|---|
| Beginner wins | 91% | 70% | 3% |
| Regular wins | 100% | 92% | 42% |

Hall of Fame came later: the regular wins about 3 matches in 100.

These are only stand-ins. Real first-time players still have the last word.

## How it's built

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript | Catches mistakes early |
| Drawing and sound | The browser's own 3D (WebGL2), 2D canvas and audio, no game engine | Lightest option; see below |
| Build tool | Vite | Instant reload while tuning the feel |
| Tests | Vitest | Checks the rules and the computer players |
| Hosting | GitHub Pages | The game is only static files, so no server is needed |

**The key design choice:** the hockey itself (skating, puck, hits, goalie,
computer players, clock) is kept separate from the drawing, and advances in
fixed steps of 1/60 second. This gives us three things:

1. The game plays the same on every computer, fast or slow.
2. Hundreds of computer-against-computer matches can run without a screen, to
   check scores and team balance with numbers. On Pro, every team wins between 47% and 55%
   of its matches against the others.
3. Online play stays possible later without a rewrite.

```
src/
  sim/      rules, skating, puck, hits, fights, goalie, clock (no drawing code)
  ai/       computer teammates and opponents
  audio/    sound effects and organ tunes
  input/    keyboard and thumbs turned into "move, button 1, button 2"
  replay.ts keeps the last moments of play and shows goals again
  main.ts   screens and menus: title, team select, match, final score
  render/   3D rink and players, camera, scoreboard, effects
  data/     teams, plus every tuning number in one file
tests/
```

**Why no game engine:** an empty Phaser 4 project is about 430 KB compressed and
PixiJS about 190 KB, before any of our own code. We need roughly ten players and
a puck on a mostly still rink, which browsers draw well unaided. The cost is
writing small helpers for drawing, camera and sound ourselves.

**How the 3D works:** in the playing view players are built from a few hundred shaded balls each, so
they turn smoothly at any camera angle. Close-ups swap in detailed meshes, which slow devices leave out. Everything is drawn small with flat
tones and checkered patterns, then scaled up with hard square pixels. The playing
view looks through a long lens from high behind the net, so the rink narrows gently
into the distance. Small shaders add roof lights mirrored in the ice, glints on the
boards and glass, red light from the goal lamp, and skate marks that build up until the
ice is cleaned between periods. Players sit on whole pixels, so they don't flicker as they skate. The score, menus and thumb controls are a flat layer
on top. Confetti, streamers and sparks are the one exception to the square pixels: they are drawn at the
screen's full sharpness. Slow preparation (faces, jerseys, arenas) is spread over many frames in
small slices, so nothing on screen stops for it. The playing camera never turns, so up on the keys is always up the rink, and a
test checks that it never loses the puck.

## Light, smooth and ready for phones

### Speed targets

These apply from stage 1, not just at the end.

| Target | Limit |
|---|---|
| Smoothness | Steady 60 frames a second on a mid-range phone |
| Total download, art and sound included | Under 2 MB |
| Time from opening the link to the title screen | Under 3 seconds on a normal mobile connection |

How we get good graphics cheaply:

- Draw at a small size and let the browser scale it up. This is what gives the
  crisp retro look, and it means far fewer pixels to draw.
- Build the rink, stands and every player pose once, and leave them on the
  graphics card. Each frame only says where things are.
- Recolour one player set for all teams.
- Reuse effects such as ice spray instead of creating new ones mid-play, which
  avoids stutter.
- If a device can't keep up, drop effects, shaped shadows, reflections, skate marks and the small close-ups first. Game speed never changes.

### How it will play on a phone

- **Held upright.** The rink already runs up and down and is 480 wide. An
  upright phone shows a bit over half of that, and the view slides across with the puck. The game fills the top, with controls below it.
- **Same three inputs.** Left thumb steers, right thumb has two big buttons that
  do the same jobs as on the keyboard. No new rules to learn.
- **Solo only.** Two players sharing one phone isn't practical.
- **No app store.** It opens from a link and can be added to the home screen.

### What we do now so phones are easy later

- Every screen layout works both wide and upright.
- Menus have targets big enough to tap, even while they are used by keyboard.
- Each stage is checked on a real phone, using a computer-against-computer match
  once stage 2 is done.

## Build order

Each stage ends with something you can play. We don't move on until it feels
right.

1. **Feel.** *(Done.)* One skater, a puck, a goalie and a net, using plain shapes.
   Skating, shooting and scoring. Includes a check that two people can press
   keys at once on a normal keyboard. *Done when shooting on an empty rink is fun by
   itself.*
2. **A real match.** *(Done.)* 3 on 3, passing, one-timers, computer players, face-offs,
   clock, overtime, and a second player on the same keyboard. *Done when a full match works
   start to finish for one or two players.*
3. **Contact.** *(Built.)* Body checks, loose pucks, fights and the 3 on 2. *Done when hits
   feel great and fights don't get in the way.*
4. **Look and sound.** *(Built.)* The other teams, team select, organ, horn, menus.
   *Done when no placeholder is left.*
5. **Tune and launch.** *(Balanced with simulated players. Still needs real first-time
   players, and publishing.)* Balance, difficulty levels, newcomer tests, publish.
   *Done when 4 of 5 first-time players score in their first match.*
6. **Phones.** *(Built. Still needs testing on a real iPhone and Android.)* Thumb controls, upright layout, home-screen install, testing on
   iPhone and Android. *Done when stage 5's newcomer test also passes on a
   phone.*

## Risks

| Risk | What we do about it |
|---|---|
| It works but isn't fun | Stage 1 is only about feel, before any art exists |
| Pixel art is the largest single job: skating, shooting, checking, falling and fighting, in several directions | Solved in stage 2: players are 3D figures posed by code, then recoloured for each team |
| Many keyboards miss keys when two people press at once, and both players share one | Test in stage 1, and every key can be changed under Controls, where keys light up as they are held |
| Computer players look dumb or unbeatable | Tune with automated matches plus real play |
| Thumbs on glass are less precise than keys | Passes and shots aim themselves a little on phones; tune in stage 6 |
| Too close to NHL '94 legally | Borrow the style of play only; all names, art and music are our own |

## Next: ways to play *(In progress)*

Pick a game, then a place to play it. Teams, jerseys, controls and difficulty
work the same everywhere.

| Game | What it is |
|---|---|
| **Cup Final** | One game for the cup, always in the arena. First on the menu |
| **Quick match** | The 3 on 3 there is now, in any of the four places |
| **Shootout** | One skater against the goalie, taking turns, in any of the four places |

| Place | Look | How it differs |
|---|---|---|
| **Arena** | Two full decks, a big screen over center ice and one in each far corner with the live score, exits, catwalks, banners, home-made signs | True boards |
| **Outdoor Classic** | A rink in the middle of a football field at dusk: a full stadium, floodlights, the city behind a giant live scoreboard, yard lines under the snow, a small rink for children, fireworks after goals | A little snow on the ice, so the boards are slightly slower. Crowd, organ and horns as in the arena, with a light wind |
| **Pond** | A rink in the middle of a frozen mountain lake as the sun goes down: low wooden boards with local adverts, proper painted lines over ice with long cracks in it, floodlights on poles, two small stands, a swept path for skating round, islands, a log cabin and dock on the shore, and snowy mountains all the way round | Boards a little slower and a little crooked. No glass and no organist, just wind, skates, voices and a little radio |
| **Backyard** | Night: low wooden boards, string lights and work lamps, a house with every window lit, a garage with a hoop, a tree house, neighbors down the street, family and a dog watching | A proper rink: straight lines, and boards as true as the arena's |

Every place has the same rink size and shape, so skating, passing and the
computer players need no changes, and there is only one game to balance.

**Build order.** Each step ends with something to play.

1. **Menu** *(Built)*. Cup Final is first, then Quick match. Shootout and the
   cards for each place join the menu when they can be played, so nothing on it
   is a dead end.
2. **Cup Final** *(Built)*. An introduction for both teams, cup markings on the ice and
   banners, and a louder crowd. A tie goes to sudden-death overtime. Then the
   ceremony: gloves and sticks in the air, the cup carried out, the captain lifts
   it and skates it round, confetti, and a banner naming the team and the season,
   such as 2026-27. The season comes from today's date. If the computer wins, a
   short scene of them with the cup, then a rematch. Enter or a tap skips any of
   it.
3. **Shootout** *(Built)*. Three shots each, then sudden death. You skate in on your
   shots and steer the goalie on theirs. *Done when it takes about a minute and
   a newcomer scores in their first one.*
4. **Pond** *(Built)*. *Done when it is clearly outdoors at a glance and still runs smoothly on
   a phone.*
5. **Backyard** *(Built)*. The same test.
6. **Game controllers** *(Built. Still needs a real one to test with.)* Plug in or pair an Xbox, PlayStation or Switch style
   controller and play: stick or D-pad to skate, one button to shoot and hit, one
   to pass and switch, Start to pause, and the menus work from it too. The how-to-play
   screen shows the controller's buttons, and hits and goals rumble where the
   browser allows it. *Done when someone can go from the opening screen to the end
   of a match without touching the keyboard.*
7. **Opening reel** *(Built)*. Add the cup, the shootout and both new places to it.
   The **Outdoor Classic** *(built)* came later, when the nets and the other three places were rebuilt in more detail.

8. **More human** *(Built)*. Drier, more particular wording (all in `src/data/words.ts`), six playing styles and
   three kinds of player (`src/data/styles.ts`), and computer players who make mistakes, read the score, hold
   grudges and get annoyed. Wins for a stand-in player came out where they were before: about 96, 84 and 46 in 100
   on Rookie, Pro and All-Star.
9. **Logo and menus** *(Built)*. A drawn logo (`src/render/wordmark.ts`): chrome letters on broadcast bars, with a puck
   going across. Mixed from two of the ideas in `drafts/logos`. And menus
   in the style of a hockey broadcast: slanted bars with an icon and a line about each choice, a scores ticker, teams
   face to face with their numbers between them, and the same look for everything over the ice, from the score box to
   replays (`src/render/broadcast.ts`, with the lettering in `src/render/lettering.ts`). Picked from the five styles in
   `drafts/menus`. Pausing is a timeout.

The cup is our own design with our own name. The Stanley Cup's name and shape
belong to the NHL, and this will be public.

## Not in the first version

Online play, 5 on 5, steering the goalie outside shootouts, real
teams or players, saved stats. A cup run of several games gave way to a single Cup
Final, which gets to the good part in one sitting.

## Still to decide

1. **Game name.** Now "Coast to Coast", for carrying the puck the length of the ice. It still needs a proper
   trademark check before launch.
