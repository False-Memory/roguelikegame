# Mistbound Godot slice: notes for the next agent

A small, throwaway, playable slice of Mistbound in Godot 4.8, built by six agents one after another.
Read this whole file before you change anything, and improve it when you learn something the next agent needs.
The trial's general rules (no windows, download nothing, read-only JS game) are in `docs/godot/trial-notes.md`.
Note added when the project moved into the repository: `sim/det_math.gd` agrees across Godot builds but not with
JavaScript; the port uses `tools/detmath/det_math_v8.gd` (class DetMathV8) instead. See README.md.
In the repository this project is `trials/godot/skeleton/`; `trials/godot/README.md` says what the trial found.

## Hand-off rule

1. Before changing anything run the test command below and write down whether everything passed.
2. If it did not, repair it first.
3. Before you finish, run it again. Never hand on a failing project.

## The one test command

```
GODOT=<the Godot 4.8 console program> bash trials/godot/skeleton/tools/test.sh
```

It runs three parts, checks each log for `ERROR` / `WARNING` / `Parse Error` / `Failed to load` / `Cannot` /
`Invalid` lines, and ends with `ALL SLICE TESTS PASSED` or a list of `FAILED:` lines and `SLICE TESTS FAILED`:
1. `--import` (re-registers `class_name`s, imports assets);
2. `--script res://tests/run_all.gd` (every `tests/test_*.gd`, every `test_*` method);
3. the main scene for 300 frames without a window, in demo mode (`--quit-after 300 -- --demo`); it must print
   `SLICE main exit frames=300`.
Logs stay in `trials/godot/out/skeleton-logs/` (outside the project, not committed). Takes about 30 s since step 2 (the
foe tests run long fights; `test_foes.test_cap_holds` alone is about 8 s).

Because the check reads the logs, **your own code must not print lines containing ERROR, WARNING, Cannot or Invalid**
unless something is really wrong.

## Godot program and recipes

`G="$GODOT"` (the Godot 4.8 console program each developer installs), always with `--headless`.
- Run the game without a window: `"$G" --headless --path <slice> --quit-after 300 -- --demo`
  Arguments after `--`: `--demo` (hero walks by itself), `--seed=N`, `--hero=N` (0..6, order of data/heroes.json),
  `--check` (prints `SLICE check hash=...` of a fixed scripted fight, plus `SLICE check math ...` fingerprints of
  the maths functions and `SLICE check trace ...` hashes every 300 steps, to find where two builds part; see below).
- Benchmark of one fight step with 220 foes: `"$G" --headless --path <slice> --script res://tools/bench_foes.gd`.
- Web export: `"$G" --headless --path <slice> --export-release "Web" <folder OUTSIDE the slice>/index.html`, then
  `node ../tools/webrun.cjs <that folder> 20 shot.png 1280 720` with `WEBRUN_URLQUERY="?demo=1"` (or `?check=1`).
  The presets' default paths point to `../out/skeleton/` (`trials/godot/out/`, not committed). `tests/`, `tools/` and
  this file are excluded from exports.
- Windows export: `--export-release "Windows" <out>/mistbound-slice.exe`; run `mistbound-slice.console.exe --headless`.

## Layout and names

```
project.godot        settings, input map (move_left/right/up/down: WASD, arrows, left stick, d-pad), strict warnings
export_presets.cfg   Web + Windows, written by hand from ../smoke
data/*.json          every number taken from the JS game, with an "_about" line saying where it came from
sim/                 the fight: plain RefCounted classes, NO nodes, no Input, no clock, no drawing
  fight.gd           class Fight: state in packed arrays, step(commands) advances exactly 1/60 s
  hero_command.gd    class HeroCommand: one player's input for one step (move axes as ints -127..127)
  hero_def.gd        class HeroDef: one hero's fixed numbers
  fight_data.gd      class FightData: loads data/*.json; FightData.num() reads a number from a JSON dictionary
  fight_check.gd     class FightCheck: fixed scripted fight; its hash must match on every build (+ trace, math prints)
  det_math.gd        class DetMath: sin_d/cos_d that give the same bits on every build (USE THESE in sim/)
  foe_def.gd         class FoeDef: one foe kind's numbers (game.js runKinds)
  foe_rules.gd       class FoeRules: spawn / cap / contact / separation literals from game.js
view/                drawing + input; reads the fight, never writes to it
  main.tscn/main.gd  the playable scene: fixed-step loop, input -> commands, draws heroes, camera, HUD label
  follow_camera.gd   class FollowCamera: r3core.js tilted follow camera (Far step)
  hero_placeholder.tscn + hero_view.gd   placeholder hero (capsule + facing block)
  input_reader.gd    class InputReader: keyboard/gamepad (or demo walk) -> HeroCommand
  foes_view.gd       class FoesView (node "Foes" in main.tscn): one MultiMeshInstance3D child per foe kind, named
                     like the kind id (bandit / scout / guard); bandit = assets/foe_bandit.glb mesh, others capsules
assets/              foe_bandit.glb (copied from ../../assets/out/, imports cleanly: 1 mesh, 1270 tris, no skin)
  floor.gdshader     floor with a world-space grid
tests/               run_all.gd (runner), slice_test.gd (base class SliceTest), test_<topic>.gd
tools/test.sh        the one test command
tools/bench_foes.gd  step-time benchmark, 220 foes (not part of the tests)
```

Files: `snake_case.gd` / `.tscn`; one `class_name` per script in PascalCase matching the file (`hero_view.gd` ->
`HeroView`). Fight code goes in `sim/`, anything with nodes in `view/` (later `ui/` for menus), numbers in `data/`.

## The shape every step keeps

- **Fight = `sim/`**: no nodes, no `Input`, no `Time`, no `randf()` globals. Advances only through
  `Fight.step(commands: Array[HeroCommand])`, one call = 1/60 s. All randomness from `fight.rng`
  (a `RandomNumberGenerator` seeded in `Fight._init`; its `state` is in the hash). It holds a LIST of heroes:
  slot i is index i of every `hero_*` packed array. Add new per-thing state as packed arrays (foes, shots, drops)
  and add them to `state_hash()`.
- **No `sin()`, `cos()`, `atan2()` (nor tan/exp/log/pow) in `sim/`**: they differ in the last bit between the
  Windows program and the web build (measured), which changed the whole fight. Use `DetMath.sin_d/cos_d`; `sqrt`,
  `+ - * /`, `floor`, `fmod` are safe. `tests/test_determinism.gd` scans `sim/*.gd` and fails on those calls.
- Foes live in `foe_*` arrays in spawn order (order matters for pushing apart). Remove foes by setting
  `foe_gone[i] = 1` during a step; `_drop_gone_foes()` compacts all `foe_*` arrays at the end of the step. If you
  add a `foe_*` array, add it to `add_foe`, `_remove_foe_at`, `_drop_gone_foes` and `state_hash` (four places).
- **Drawing = `view/`**: reads fight arrays each frame, never assigns to them. Many alike things -> MultiMesh.
  `main.gd` blends positions between the last two steps (prev_x/prev_y) so it is smooth above 60 Hz.
- **Numbers = `data/*.json`**, from today's JS game. Say in `_about` where each came from.
- **Menus/panels = real `.tscn` scenes** with their nodes in the file.
- **Tests = `tests/test_*.gd`** extending `SliceTest`; methods `test_*() -> void`; use `check()` / `check_near()`.
  A new file is found automatically. Tests that need two heroes: `make_fight(seed, PackedInt32Array([0, 1]))`.

## Typed GDScript rules (enforced: project.godot turns these warnings into errors)

- Every variable, parameter and return value has a type: `var x: float = 0.0`, `func f(a: int) -> void:`,
  loop variables too: `for i: int in n:`, `for e: InputEvent in list:`. Typed arrays `Array[HeroCommand]`.
- `untyped_declaration`, `unsafe_property_access`, `unsafe_method_access`, `unsafe_call_argument`,
  `integer_division` are errors. Consequences:
  - `float(dict.get("k"))` is REFUSED (Variant passed to `float()`). Use `FightData.num(dict, "k", fallback)`,
    or assign first: `var v: float = dict.get("k", 0.0)` (allowed, checked at run time).
  - `PackedFloat64Array(dict.get("k"))` is refused the same way: `var a: Array = dict.get("k", [])` first.
  - `7 / 2` on ints is refused: write `floori(a / 2.0)` or `a / 2` with `@warning_ignore("integer_division")`.
  - Calling a method on an untyped node (`$Foo.bar()`) is refused: type it (`@onready var foo: Foo = $Foo`) or cast.
- Warnings that are NOT errors are invisible in headless runs (unused variables, shadowing...): nobody will see them.
- `Vector2`/`Vector3` hold 32-bit floats; `float` and `PackedFloat64Array` are 64-bit. Keep fight positions in the
  64-bit arrays; a `Vector2` round trip loses precision (a test failed on exactly this).
- Watch for names that clash with built-ins: the fight's clock is `fight_time()`, not `time()`.

## Adding a script or a scene without the editor

- Script: write the `.gd` file. If it has `class_name`, run `tools/test.sh` (or `"$G" --headless --path . --import`)
  before other code that uses the name is run with `--script`, so the global class list is updated.
  Godot then writes a `.gd.uid` file next to it: leave it, do not write `uid://` values yourself.
- Scene: write the `.tscn` as text, `[gd_scene format=3]` (no uid, no load_steps needed). Refer to scripts and
  resources by `res://` path: `[ext_resource type="Script" path="res://view/x.gd" id="1_x"]`. Sub-resources
  (`[sub_resource type="BoxMesh" id="Mesh_a"]`) before nodes; the first node has no `parent`, the others
  `parent="."` or `parent="Path/To"`. See `view/main.tscn`. Enum properties are written as numbers
  (Environment: background_mode 1 = colour, ambient_light_source 2 = colour, tonemap_mode 3 = ACES, fog_mode 1 = depth).
- Add a check to `tests/test_project.gd` that the scene loads and has the nodes your code expects.
- Input actions live in `project.godot` `[input]`; events can be written short, e.g.
  `Object(InputEventKey,"physical_keycode":65)` (65 = A, 4194319..22 = Left, Up, Right, Down);
  `test_input_map_has_keys_and_gamepad` proves they load.

## What follows the JS game, and what is simplified

- Hero speed: `195 * speed_mul` world units per second (meta.js `buildHero`, metaHeroBase), movement as game.js
  `runPlayer`: any non-zero direction is normalised (diagonals and half-tilted sticks move at full speed), no
  command = stand still, facing kept. Units are the JS world units (1 unit = 1 three.js unit), world y = Godot +Z.
- Camera: r3core.js `r3CamFit` Far step + `r3UpdateCamera` follow (fov 38 vertical, pitch 0.93, looks 18 up,
  follow 1-exp(-9 dt), distance from the screen's world width per land.js `resize`). Not ported: Near/Close
  zoom and wheel, shake, lead, the sun's shadow box.
- Stage look: Bamboo Court colours from r3Stages[0]; the hemisphere light is approximated by a flat ambient colour.
  No shadows yet. Floor is a grid shader, not the painted court.
- Time step: JS runs variable steps of at most 1/60 s; the slice runs exactly 1/60 s steps (accumulator, at most
  0.06 s real time per frame as in `runFrame`). Commands are quantised to -127..127 per axis (network-ready).
- Gamepad: the JS game has none (it has a touch stick); here the left stick / d-pad drive the same actions.
- Several heroes start 60 units around hero 0 at a seeded angle (slice choice; the JS game has one hero at 0,0).
- Foes (step 2), from game.js:
  - Kinds bandit, scout, guard with runKinds numbers (data/foes.json, from the coop content dump). Speed at spawn
    `speed + growth * min(t, 180)`, hp `ceil(hp * (1 + t/170))` (kept for step 3), contact damage
    `dmg * runRamp` (0.5 at 0:00 to 1 at 1:30), all fixed at spawn as in spawn().
  - Spawning (runDirector, ambient part only): first spawn on step 1, then every `max(0.16, 0.85 - 0.0045 t)` s;
    a second spawn phases in between 0:45 and 1:45; the ambient spawner stops at 160 foes; the hard cap is 220
    (spawn_foe removes the foe farthest from its nearest hero, runCull). A new foe appears just outside the view
    (edge + 45) at a random angle; the view is fixed at 1250 x 703 world units (JS at 1280x720) so a server can
    run it. Opening: six bandits inside the view, as start(). Co-op: ambient spawns take turns between the
    standing heroes (slice choice).
  - runPickKind with stageMods[0] (Bamboo Court): guards from 0:40 (16%), scouts from 0:15 (26%); the archer share
    (11% from 1:05) spawns bandits, because archers are not in the slice.
  - Chase (runAi.chase / runStep): toward the NEAREST STANDING hero (JS: the one hero), no overshoot. Foes farther
    than `hypot(1250,703)*0.8+160` from every hero vanish (runVanish). If every hero has fallen, foes stand still.
  - Contact (runMoveFoes / hurt): a foe within `r + 14` of a standing hero hurts it for `max(1, round(dmg))`, then
    the hero is safe for 0.62 s. Every hero is tested (JS: one hero). Ward, armour, second wind, difficulty
    multipliers (all 1 on stage 1, tribulation 0), stun, slow, knockback are not in the slice.
  - Hero health: `100 + metaHeroBase hp` (fresh level-1, 1-star hero without gear; Lin Yue 100, Shen Wu 130).
    `hero_hp`, `hero_max_hp`, `hero_inv`, `hero_fell_step`. A fallen hero ignores commands.
  - Pushing apart (runSeparate / runSepPair / runSep*): each solid foe, right after it moves, is pushed against the
    solid foes already moved this step, `(gap - len) * 0.3 / len` each way, through a 48-unit grid that wraps every
    64 cells, with pushed foes re-filed when they change cell (runSepMove). SIMPLIFIED: candidates are visited in
    grid order instead of being sorted back into list order, and there is no fallback to the plain scan when a foe
    is pushed more than 12 units. So results are not bit-identical to the plain scan, only alike;
    `Fight.sep_use_grid = false` runs the plain scan (runSeparateAll) for comparison.
  - Measured with that rule: a heap of 150 overlapping foes with nobody to chase settles to a worst overlap of
    0.12 units in 5 s. Foes crowding a WALKING hero keep up to about 50% of a gap of overlap (grid 53%, plain scan
    64% over 20 s); around a STANDING hero 60-90% (both methods). That is the JS push rule itself (one 0.3 push per
    pair per step while everyone presses in), not a grid bug.
- Drawing foes: positions blend between `foe_px/py` (start of the last step) and `foe_x/y`; each foe faces the
  hero it chases. Scout and guard are capsules in placeholder colours from data/foes.json.
- Main scene: the HUD line shows hero HP, fight clock and foe count. When the hero falls the fight stops; Enter /
  Space / gamepad A (ui_accept) starts a new fight with the next seed; demo mode restarts by itself after 2 s.
- Not yet: dash (Wind Step; dash numbers are already in data/heroes.json), weapons, use of foe health, drops,
  menus, elites, events, archers/riders and the other kinds.

## Measured numbers (step 2, 17 Dec 2026, PC busy with other agents)

- One `Fight.step()` with exactly 220 foes and one walking hero, editor program, `--headless`, mean over 3,000 steps
  (`tools/bench_foes.gd`), 3 rounds, run twice: **grid 1.43, 1.58, 1.44 ms; then 2.46, 1.61, 1.73 ms**.
  Plain scan for comparison: 7.0, 6.5, 8.0 ms; then 6.7, 9.2, 12.9 ms. One step is 16.7 ms of game time, so the
  grid fight costs about 10% of one core on this PC in the debug editor program (release/web not measured).
- Standing Lin Yue with the real spawner (seed 11) falls at 17.17 s; one bandit touching her: exactly 12.05 s
  (step 723 = 1 + 19 x 38 steps, 20 hits of 5).

## Traps met so far

- A GDScript parse error does NOT stop `--quit-after` or `--import` from exiting 0: only the logs tell. test.sh checks.
- Release exports drop nothing you need from `data/` (JSON files are exported with the "all_resources" filter;
  checked: the web build loads data/heroes.json).
- Web build first frame: in headless Edge (real GPU, ANGLE D3D11, fresh profile) frame 1 -> frame 2 took
  5.9 s and 6.8 s (shader compilation); the near-empty smoke project took about 2.8 s. Each new material, shader
  or effect adds to this. Watch the `SLICE frame=1/2/10/60 at N ms` lines when you add looks.
- Determinism: `FightCheck` gave the same hash in the editor program, the Windows export and the web build
  (step 1: `4da3523a...`; step 2 with foes: `018dd521...`). It changes whenever the fight rules change, which is
  fine, but it must then match across builds again: export the web build, open it with `?check=1`, compare.
  Step 2 first got DIFFERENT hashes (desktop `d6a13c0a...`, web `c4c069da...`, already different at step 0 of
  the trace): built-in sin/cos/atan2 differ between builds (see `SLICE check math`). Fixed with DetMath. The test
  suite cannot catch this (it runs one build only): re-check the web hash whenever you touch `sim/`.
- `--headless` uses a dummy renderer that KEEPS NO MultiMesh instance data: `multimesh.get_instance_transform(i)`
  returns the identity and `multimesh.buffer` is empty. Test what you would write (FoesView.foe_transform), not
  what the MultiMesh holds. `instance_count` / `visible_instance_count` do survive.
- GDScript `%` formatting has no `%e`: scale the number and use `%.1f`.
- Web first frame got slower with step 2's looks: frame 1 -> frame 2 took 9.3 s and 10.2 s in headless Edge
  (step 1: 5.9 / 6.8 s). New materials = more shader compiling at start; worth a look before the slice grows.
