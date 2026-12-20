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

## The menu

Pick a hero, a stage and the Tribulation with the mouse, or with the keys: Left/Right hero, Up/Down stage, - and +
Tribulation, Enter to start. Every hero, stage and Tribulation is open in this build, and each hero starts as a
brand-new account's would (level 1, one star, no gear, no Meridian Chart). Unlocks, gear and saves come later.

## Keys in the fight

| Key | What it does |
|---|---|
| W A S D or the arrow keys | move |
| Space | Wind Step (dash) |
| Esc or P | pause and resume (the pause screen shows your arts and the fight's seed) |
| 1 2 3 4 (or click) | take a card at a level-up, a chest or a shrine |
| R | reroll the cards (when you have rerolls) |
| B, then a number | banish that card for the rest of the run (when you have banishes) |
| R or Enter / M | on the result screen: play again / back to the menu |

The game pauses by itself when its window loses focus.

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
  ball qi vortices; flat yellow tiles talismans; gold boxes chests; spinning cubes with a ring gear, shards and pages.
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

The look, the sounds, damage numbers and the menu design are not part of this test.
