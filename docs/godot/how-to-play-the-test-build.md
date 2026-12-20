# How to play the Godot test build

This build shows whether the Godot fight plays like the browser game. Everything is drawn with plain shapes and
colours on purpose: models, animation, effects and art come after the port.

## Starting it

Either of these:

- **The ready-made program:** double-click `godot\build\SwornToTheEnd.exe` in the repository folder (on this PC:
  `C:\Users\Daniel Tian\AppData\Local\Temp\sworn-check\port-tree\godot\build\SwornToTheEnd.exe`). It is made on
  this PC and not kept in git; to make it again, run from the repository folder:
  `"C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe" --headless --path godot --export-release "Windows Desktop" build/SwornToTheEnd.exe`
- **From Godot:** open `C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64.exe`, choose Import, pick the
  file `godot/project.godot`, and press the Play button (the triangle at the top right) or F5.

## The lobby

The game opens on the lobby: a top bar (Jade, spirit stones, the chosen hero's shards, your rank) and nine pages.
Click a page's name, press its number key 1 to 9, or step through them with Q and E (or Page Up and Page Down).
Everything works with the mouse; Tab and the arrow keys move between buttons and Enter or Space presses one. Esc
closes a question box or an open item or meridian. A red number on a page's name says something there wants you
(new gear, a hero ready to ascend, meridians you can open, bounties to claim). The look is a placeholder.

1. **Courtyard:** pick a hero, a stage and the Tribulation (keys: Left/Right hero, Up/Down stage, - and +
   Tribulation, Enter to start). Locked heroes, stages and Tribulations show what opens them. Under the
   Tribulation, **Vows** (from rank 9) opens the vows: + and - raise and lower each one, the dialog shows the
   points, the bonus they bring and why a vow is locked; vows sleep in a trial whose master has never fallen.
   **Ascent** explains the endless climb (it opens at the rank Summit Seeker) and shows your best floor.
2. **Wanderers:** each hero's level, stars and stats; recruit and ascend with shards and Jade.
3. **Armory:** worn gear and the bag; click an item to equip, enhance, lock or salvage it. "Salvage…" salvages
   every unlocked, unequipped item up to a rarity.
4. **Meridians:** the skill tree. Click a node to see it and open it; reset refunds everything.
5. **Library:** the arts, unions and manuals you have found.
6. **Bounties:** today's bounties; claim finished ones and the bonus.
7. **Records** and 8. **Ranks:** your lifetime numbers, and the 30 Renown ranks with their perks.
9. **Save:** see below.

Your progress is saved by itself after every run and every change in the lobby, in
`%APPDATA%\SwornToTheEnd\account.json` on Windows.

## Moving progress (the Save page)

- **Save to a file:** type where the file should go (it starts as a file beside your save, named with today's
  date) and press the button. The file is the same kind the browser game's "Export" makes.
- **Show save code:** the same progress as text, to send to yourself.
- **Load from a file / Load this code:** type a file's path, or paste a code from this game or the browser game.
  The game checks it, shows it beside your progress now and says which is ahead, and asks before loading. Your
  progress before the load is kept beside the save as `account.json.before-load-<time>`; to go back, close the
  game, delete `account.json` and rename that file to `account.json`.

## Playing in the browser

The game is meant to stay a browser game, so the Godot build also runs in a web page. On this PC, from the
repository folder (it needs Node, which the tests already use; nothing is downloaded or installed):

1. `node tests/godot/serve-web.cjs --build` makes the web build (about ten seconds, into `godot/build/web/`, not
   kept in git) and starts a small web server on this computer only. Next time, `node tests/godot/serve-web.cjs`
   serves the build made last.
2. Open **http://127.0.0.1:8060/** in Edge or Chrome. The first start takes a few seconds (a 32 MB download from
   your own PC).
3. Ctrl+C in the window where the server runs stops it.

It plays like the desktop program: same keys, same lobby. Differences:

- **Saves.** The browser keeps this build's progress for the address it was opened at (http://127.0.0.1:8060/),
  under its own key, `mistbound.godot.preview.v1`. On its first start it reads the browser game's progress
  (`mistbound.survival.v1`) when the browser holds one for the same address, and carries on from it; it never
  writes the browser game's key, so the browser game's progress is never changed. A browser keeps each address's
  saves apart, so at this local address there is no browser-game progress and the build starts fresh: bring your
  progress over with the Save page (export a file in the browser game, then "Load a save file…" here). If the browser game keeps its progress only in the cloud on this browser, this build
  says "Your progress is in the cloud: export a save file from the main game" and saves nothing.
- **The Save page** offers "Download a save file" (the browser saves it to your Downloads folder) and "Load a save
  file…" (the browser's file picker) instead of typed paths. The save code works as on the desktop. Before a load,
  your progress is kept in the browser under `mistbound.godot.preview.v1.before-load-<time>`.
- **The first fight freezes for about 4 seconds** at its start (measured in headless Edge on this PC; later fights do
  not): the browser is preparing the drawing for the first time. A fix comes with the view work.
- **Characters:** the Wind Step charges (■ □) and the ◆ in a notice show as empty boxes in the browser, because
  the built-in font has no such characters and a web page cannot borrow the computer's fonts. The game does not
  show its Chinese title (生死与共) anywhere yet; the built-in font could not draw it either.
- This build must not be put on a sub-path of the live site: the live game's cloud code removes saves of its own
  address. A separate address (like this local one) keeps the two apart.

A check that does all of this in a headless browser (no window appears): `node tests/godot/web-check.cjs`.

## Keys in the fight

| Key | What it does |
|---|---|
| W A S D or the arrow keys | move |
| Space | Wind Step (dash) |
| Esc or P | pause and resume (the pause screen shows your arts and the fight's seed) |
| 1 2 3 4 (or click) | take a card at a level-up, a chest or a shrine |
| R | reroll the cards (when you have rerolls) |
| B, then a number | banish that card for the rest of the run (when you have banishes) |
| D | at an Ascent rest: descend and keep everything |
| R or Enter / M | on the result screen: play again / back to the menu |

The game pauses by itself when its window loses focus.

**The Ascent:** once you have the rank Summit Seeker, a master's fall offers two cards: bank the trial (the usual
victory) or ascend. Each floor is a 50 s wave, then a guardian (Gate Wardens, a Duel of Echoes, or the echo of a
master); clearing it adds to a purse and gives loot. Between floors you choose a gift. At a rest, D (or the
Descend button) ends the climb and keeps everything; falling keeps the trial and part of the purse. Closing the
program during a climb banks it as a fall. The HUD shows your vow points and the floor.

## What you see

- You: a capsule in your hero's colour with a white marker on the side you face, and a ring on the ground. It
  flickers while you cannot be hurt.
- Foes: upright cylinders coloured by kind (rust bandits, yellow scouts, grey guards, green archers, brown riders,
  blue wardens, gold thief, purple rival). Elites are gold-tinted with a gold ring; the master is large and red with
  a red ring and a gold ball above. A foe flashes white when hit; ice, stun, burn and venom tint it.
- Red balls are foe arrows. Orange rings are quakes. Purple circles are whirlpools. Red bars on the ground are a
  warning of where an attack will land (the master's next move, crossing cuts, stampede lanes); they turn bright
  when they hurt. Storm shells fly as balls and their landing spot is a circle that fills as they fall.
- Your weapons' shots and areas are in each weapon's colour. Instant swings and sweeps have no picture yet: you
  see them only as foes flashing white.
- Drops: small cyan balls are qi; green balls Jade; blue cubes spirit stones; cream balls buns; purple rings with a
  ball qi vortices; flat yellow tiles talismans; gold boxes chests; flat coloured tiles gear, shards and pages.
- Terrain: grey cylinders and brown boxes block the way; small brown barrels and coloured stands break.
- Stage events: a banner under the clock (a warning first, then the event with its time bar), a ring for an
  encirclement, a green circle for the shrine (it fills while you stand in it), an arrow pointing at the thief or
  the rival, and red light during the Blood Moon.

## What to compare with the browser game

Play the same hero, stage and Tribulation in both, and note anything that feels different:

- How fast you move and how far and how often Wind Step goes.
- How quickly foes come, how many there are, how fast they move and how hard they hit; when elites and the master
  come (the clock shows "Master in ...").
- Your weapons: how often they fire, how far they reach, how much they kill; what the cards offer at each level,
  and what rerolls, banishes, chests and unions do.
- Stage events, storms and the desert wind, terrain and what breaking things gives.
- How long a run lasts and how much Jade and loot the result screen shows.
- With vows sworn: when the master comes, the twins, archers and hunters the vows bring; on the Ascent: how hard
  each floor is, the guardians, the gifts offered and what a climb pays.

The look, the sounds, damage numbers and the menu design are not part of this test.
