# Godot trial, step 1: the skeleton (17 Dec 2026)

The skeleton works, and every test passes as I hand it on (ALL SLICE TESTS PASSED, 9 of 9 GDScript tests). The project is at trial/slice/, and `bash slice/tools/test.sh` runs all the checks. In the fight, the same seed and the same commands always give the same state hash. Each of the 7 heroes covers exactly 195 × its speed multiplier in 60 steps. Two heroes move independently. A scripted 3600-step, 3-hero fight gave the same hash in the editor program, the Windows export and the web build. The main scene ran 300 frames without a window, with no error or warning lines. The web build runs in headless Edge (7.46 MB brotli; screenshot taken). It has one bad number: about 6–7 s between the first and second drawn frame (shader compiling), against about 2.8 s for the near-empty smoke project. The step took about 15 minutes, 8 of them lost to Godot.

## Report

ANSWER: Step 1 (the skeleton) is done and healthy. The one test command `bash "C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/slice/tools/test.sh"` ends with ALL SLICE TESTS PASSED. Last run was at 17:23; it takes about 8 s.

WHAT I BUILT (all in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/slice/)
- project.godot (written by hand)
  - Compatibility renderer, 1280x720.
  - Input map: move_left/right/up/down on WASD, the arrow keys, the gamepad's left stick and its d-pad.
  - Strict typing: five GDScript warnings are turned into errors (untyped_declaration, unsafe_property_access, unsafe_method_access, unsafe_call_argument, integer_division).
- export_presets.cfg: Web and Windows presets, made from smoke/. Tests, tools, logs and AGENTS.md are left out of exports. The Windows preset has the console wrapper on.
- data/heroes.json: names, colours, dash cooldowns and speed multipliers of all 7 heroes. These come from coop/content/json/heroes.json (the "heroes" and "metaHeroBase" tables), which is sound.
  - Four numbers are not in that dump, because they are written straight into functions. I copied them by hand and noted where each came from:
    - base speed 195 (meta.js buildHero)
    - hero radius 14 (game.js runFoes, the touch test `e.r+14`)
    - dash speed 820 and dash time 0.17 (game.js runPlayer and dash()).
- data/view.json: camera numbers (r3core.js r3Cam, r3CamFit, r3UpdateCamera), screen scale (land.js resize) and the Bamboo Court colours (r3Stages[0]).
- sim/ (the fight: no nodes, no Input, no clock)
  - fight.gd (class Fight):
    - Its state is packed arrays (hero_kind, hero_x/y, hero_dx/dy, hero_speed, hero_moving).
    - It advances only through `step(commands: Array[HeroCommand])`, exactly 1/60 s per call.
    - All randomness comes from one seeded RandomNumberGenerator kept in the fight; its state is part of the SHA-256 `state_hash()`.
    - It holds a list of heroes from the start. Heroes 2 and up start 60 units around hero 1, at a seeded angle.
    - Movement copies game.js runPlayer: any direction is normalised (full speed on diagonals and with a half-tilted stick), no command means stand still and keep facing.
  - hero_command.gd: the move direction is stored as whole numbers from -127 to 127, ready to be sent over a network.
  - hero_def.gd: one hero's fixed numbers.
  - fight_data.gd: loads the JSON, with a `num()` helper for reading numbers.
  - fight_check.gd: a fixed scripted fight used to compare builds.
- view/ (drawing and input)
  - main.tscn / main.gd:
    - Fixed-step loop, at most 0.06 s of real time per frame, as in game.js runFrame.
    - Positions are blended between the last two steps, so the picture stays smooth above 60 Hz.
    - A HUD label.
    - Options: --demo/?demo=1 (the hero walks by itself), --seed, --hero, --check/?check=1.
  - follow_camera.gd: the r3core.js "Far" camera — fov 38, pitch 0.93, looks 18 up, follow 1-exp(-9·dt), distance set by the screen's width in world units.
  - hero_placeholder.tscn + hero_view.gd: a capsule in the hero's colour plus a block showing which way it faces.
  - input_reader.gd: keyboard and gamepad turned into commands.
  - floor.gdshader: a world-space grid on the floor.
  - Sun and WorldEnvironment (fog, ACES tone mapping) are coloured from the data file.
- tests/:
  - run_all.gd finds every test_*.gd file and every test_* method in it.
  - slice_test.gd is the base class, with check() and check_near().
  - test_fight.gd has 6 tests, test_project.gd has 3.
- tools/test.sh: runs the import, then the GDScript tests, then the main scene for 300 frames in demo mode. It searches each log for error and warning lines, because Godot exits with code 0 even after parse errors.
- AGENTS.md: how to run the tests and the game, layout and naming, the typed-GDScript rules with what they forbid, how to write a script or scene without the editor, what follows the JS game and what is simplified, and the traps I met.

MEASUREMENTS (all measured, this session)
- Tests: 9 of 9 pass.
  - Same seed and commands: equal hashes after 600 steps, with 2 heroes. A different seed or different commands changes the hash.
  - Distance: all 7 heroes cover 195 × their multiplier in 60 steps, to within 1e-6 (Mei Lan 218.4, Gu Feng 210.6, Lu Mo 204.75, Yan Zhaoxue 189.15). Diagonals and a half-tilted stick also move at full speed.
  - Two heroes: one walks while the other stays exactly in place. Hero 1's path is the same whether it is alone or with a second hero.
- Checking the checker: in a fresh copy (no .godot folder) I injected a wrong speed and a push_warning. test.sh reported both and ended with SLICE TESTS FAILED. The fresh copy also imported cleanly, so class_name works from scratch after --import.
- Main scene: 300 frames without a window in demo mode, 126–127 fight steps, no error or warning lines (test.sh checks for them).
- Same results on every build: FightCheck (3600 steps, 3 heroes) gave hash 4da3523a…7996 in all of these:
  - the editor program (2 runs)
  - the Windows export (2 runs)
  - the web build in headless Edge (2 runs)

  It took 31 ms natively and 62 ms on the web.
- Web build:
  - Size: 30.87 MB raw, 9.29 MB gzip, 7.46 MB brotli. The game's own data (index.pck) is only 35 KB; the rest is the engine.
  - Start: first engine line after 0.7–1.9 s, the scene's _ready after 4.0–5.2 s.
  - **First frame to second frame: 5.9 s and 6.8 s** (frame 1 at 3.4 s, frame 2 at 9.3 s, after that a steady 60 fps). Edge was using the real graphics card (ANGLE D3D11, RTX 4060 Ti), with a fresh browser profile.
  - For comparison, the smoke project (one cube) took about 3.8 s from _ready to frame 60, of which about 2.8 s was a stall (2 runs).
  - So the stall is shader compiling at the first draw, and it grows with every material or effect added. The JS game had just removed 150–230 ms stalls, so this matters.
  - Whether a player's browser would cache the shaders on a second visit: guessed, not measured.
- Windows export: about 105 MB exe plus a 35 KB pck. It runs headless with no errors.
- Screenshot: C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/slice-1/web-demo.png. It shows the tilted camera, the grid floor, the mint-coloured hero and the HUD.
- Build outputs are in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/slice-1/out/ (web/, win/, logs).

SIMPLIFIED (also listed in AGENTS.md)
- Camera: only the "Far" step — no zoom, shake or lead.
- The three.js hemisphere light is replaced by a flat ambient colour. No shadows.
- The floor is a grid shader, not the painted court.
- The JS game has no gamepad, only a touch stick; here the gamepad drives the same actions as the keys.
- Exact 1/60 s steps instead of the JS game's "at most 1/60 s" steps.
- Dash is not done yet; its numbers are already in the data file.

SIZE AND TIME
- GDScript: 697 lines in 13 files — fight 233, view 235, tests 229.
- Scenes: 2 .tscn files (91 lines) and 1 shader (19 lines).
- Data: 2 JSON files (50 lines).
- Settings: project.godot 46 lines, export_presets.cfg 51 lines.
- test.sh 43 lines, AGENTS.md 138 lines.
- Time: from 17:08 to about 17:25 by the clock, about 17 minutes, of which about 8 were trips (see the trip log).

COMPARED WITH THE JAVASCRIPT GAME (honest)
- Where Godot was quicker:
  - The input map gave keyboard plus gamepad with a dead zone for free; the JS game has no gamepad at all.
  - The scene tree, lights and fog are a few lines of text.
  - Export to web and Windows is one command each.
  - Typed packed arrays plus a SHA hash made the same-results check easy. That check passed across native and web, which supports later running the fight on a server.
- Where Godot was slower:
  - Strict typing fights JSON, which arrives untyped (`float(dict.get())` is refused), so a helper was needed.
  - Warnings that are not errors are invisible without a window.
  - Parse errors still exit with code 0.
  - Vector2 quietly uses 32-bit numbers.
  - For players: 7.46 MB against about 0.95 MB today, and 4 s to _ready plus a 6–7 s first-frame stall, against about 0.4 s for today's game (the JS figures are cited from TRIAL-NOTES).
- A move-and-follow-camera like this in the existing JS code would be about 30 lines, because the infrastructure already exists. Here it needed the whole skeleton. As a fresh start, Godot cost about the same as JS would for a skeleton.

NOT CHECKED
- A real (non-headless) window and real keyboard or gamepad input. The input map is only checked by a test that reads its bindings, and by the demo walk.
- Shader caching on a second visit in a normal browser profile.
- Running the Windows build with a window.

## Pass marks

| Mark | Result | Number |
|---|---|---|
| (1) project healthy as received | not measured | first step (not applicable) |
| (2) every test passes at hand-on | pass | tools/test.sh last run 17:23: import clean, GDSCRIPT TESTS PASSED 9 (of 9), main scene run clean, final line ALL SLICE TESTS PASSED (measured) |
| (3) main scene 300 frames headless, no error/warning lines from project code | pass | --quit-after 300 -- --demo printed 'SLICE main exit frames=300 steps=127'; test.sh found 0 lines matching ERROR/WARNING/Parse Error/Failed to load/Cannot/Invalid (measured) |
| (4) step additions work as described, shown by tests | pass | same seed and commands give equal hashes after 600 steps (2 heroes); all 7 heroes cover 195 x multiplier in 60 steps to 1e-6; two heroes independent; same scripted-fight hash in editor, Windows export and web (2 runs each); web build ran in headless Edge with a screenshot (slice-1/web-demo.png) (measured) |

## Time lost to Godot itself

| What | Cause | Kind | Minutes |
|---|---|---|---|
| float(dict.get(...)) on JSON values was refused as a parse error in 19 places across two files | unsafe_call_argument set to error makes Variant arguments to float() illegal; I expected the conversion to be allowed. Fixed with a FightData.num() helper | typing | 3 |
| PackedFloat64Array(dict.get(...)) and int(Variant) refused the same way | same strict rule applies to every built-in constructor; assign to a typed local variable first | typing | 1 |
| Diagonal-distance test failed (194.999985 instead of 195) | Vector2 holds 32-bit floats while GDScript float is 64-bit; the test built a Vector2 from 64-bit fight values | typing | 2 |
| Had to check whether non-error GDScript warnings show in headless runs; they do not (integer division, unused variable printed nothing) | warnings are only shown in the editor; without a window they are invisible, so integer_division was also raised to error | no-window limit | 2 |
| Parse errors in main.gd still gave exit code 0 for --import and --quit-after | known Godot behaviour (already in TRIAL-NOTES); test.sh searches the logs instead, so it cost no extra time | misleading error or exit code | 0 |
