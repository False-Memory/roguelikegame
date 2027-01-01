# Godot port: notes for the next agent

The Godot 4.8 (GDScript) port of the JavaScript game. Plan: `docs/port/blueprint.md`. Read this file whole, and
improve it when you learn something the next agent needs.

## Hand-off rule
1. Before changing anything run the test command and write down whether it passed. If not, repair that first.
2. Before you finish run it again. Never hand on a failing project. Paste the real last lines in your report.

## The test commands (from the repository root)
```
node tests/godot/run.cjs all          # every suite under godot/tests/ except selftest; last line GODOT SUITES PASSED
node tests/godot/run.cjs core         # one suite
node tests/godot/run.cjs --selftest   # proves the runner fails when it must; last line RUNNER SELFTEST PASSED
```
Godot is found through the environment variable `GODOT`, else `C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe`.
Logs: `tests/out/godot/` (import.log, run.log). Run `--selftest` after any change to `run.cjs` or `run_all.gd`.
`--selftest` writes scripts that Godot must refuse into `godot/tests/selftest/gen_*/` and removes them again (those
folders are git-ignored). If a self-test is killed half-way, delete them.
`GODOT_TIMEOUT_MIN=8 node tests/godot/run.cjs js` stops a Godot run after 8 minutes (30 without it): use it while
writing code that could loop for ever. `JS_CASES_SEED=5 node tests/godot/run.cjs js` runs the `js` suite on other
random cases than the usual ones (any whole number; the Node side and Godot draw the same).

## Adding things
- Suite: a folder `godot/tests/<suite>/` with files `test_*.gd`, each `extends PortTest` (tests/port_test.gd). A test is
  a top-level method `test_*() -> void` of such a file (or of a base class it extends); tests run in name order.
  Every other method of a test file is a helper and its name starts with `_`: a name like `testmis` or `helper` is
  refused, because a misspelt test would never run. A test inside an inner class is refused for the same reason.
  Use `ok`, `eq` (two floats are compared by their 64 bits), `eq_bits`, `check`. Other scripts in a suite folder are
  named `support_*.gd`; any other `.gd` name (`tes_b.gd`, `test_b.GD`) is refused, because it would be skipped. A
  folder inside a suite is a suite of its own and runs with it; a folder that holds only `support_*.gd` files is
  not a suite. A test file without a `test_*` method fails; so does a suite that asserts nothing and prints no CHECK.
- A CHECK: `check("name", value)` prints `CHECK <suite> <name> <value>` (name without spaces). Write the same value
  in Node in `tests/godot/expect/<suite>.cjs` (`exports.expect = () => ({name: 'value'})`, values as strings). A CHECK
  without an expectation, or an expectation without a CHECK, or a different value, fails the run. Floats go through
  `PortTest.bits_hex(x)` (16 hex digits), never through string formatting (`check` refuses a bare float).
- New `class_name` script: the runner imports first, so just run it. Godot writes a `.uid` file next to each script: commit it.
- Many cases at once (thousands of inputs, answers too long for CHECK lines): `tests/godot/expect/<suite>.cjs` may also
  export `prepare(dir)` and `verify(dir)`. The runner calls `prepare` before Godot starts, with
  `dir = godot/tests/<suite>/gen/` (git-ignored): write the input files there. The test reads them
  (`res://tests/<suite>/gen/...`), writes its answers beside them, and after the run `verify` returns a list of
  reasons in words (empty = fine). `prepare` must delete the answer files of an earlier run. Still print a CHECK
  with the count and a digest of the answers, so that a test which stopped early cannot pass. Example: the `js` suite.

## Rules
- Always `--headless`. Never open the editor or a window.
- Rules (the fight, the account) are plain classes (`RefCounted`), no nodes, no `Input`, no clock, no screen size.
- No `await` in any `.gd` file of the project: the runner refuses the word. A rule or a test runs to its end in one
  call, and code that waits stops there without a word when it is called without `await`. When a view or a menu
  has to wait, its folder is added to `AWAIT_ALLOWED` in `tests/godot/run.cjs`. Listed: `view/audio` (the sound
  renderer spreads a render over frames in the web build; called through `render` it never waits).
- Rule state is 64-bit: `int`, `float`, `PackedFloat64Array`. No `Vector2`/`Vector3` in rules (32-bit).
- `sin`, `cos`, `atan2` (and asin, exp, hypot) only through `DetMathV8` (`core/det_math_v8.gd`, a byte-for-byte copy of
  `tools/detmath/godot/det_math_v8.gd`; the runner checks it). Never edit it by hand: change `tools/detmath/gen_gd.cjs`,
  run it, run `tools/detmath/proof.cjs` (last line `DETMATH PROOF PASSED`) and copy the file. Randomness only through
  `RngStream` (`core/rng_stream.gd`, mulberry32, `next()` / `next_u32()`); never `randi`, `randf`, `randomize`.
- Numbers written in code: Godot reads about 1 in 8 full-precision decimal literals one or more bits off and refuses
  hex literals from 2^63 up (`tools/detmath/README.md`, "Traps"). Content numbers come from the exported data files,
  never from generated `.gd` text (blueprint, convention 16). A maths constant with many digits is written as bits,
  as `det_math_v8.gd` does. Never write a negative-zero literal (see the facts below).
- Never rename `application/config/custom_user_dir_name` (`SwornToTheEnd`): Windows saves will live there.
- Never use Godot's built-in JSON functions on a save (they change numbers and key order). Use `JsJson`
  (`core/js/js_json.gd`): `parse(text)` gives a `JsJson.Parsed` (`ok`, `value`, `error`); every number is a float and
  the keys of an object stand in JavaScript's order. `write(v)` / `write_indented(v, n)` give exactly
  `JSON.stringify`'s text, or `""` when `v` holds something a save cannot hold: **check for `""` before storing**.
  The reader refuses three things JavaScript accepts, because a Godot String cannot hold them or to keep reading
  safe: U+0000 in a string, half of a surrogate pair, and more than 100 containers inside one another. They are
  refused wherever they stand in the text, also inside a value that JavaScript would drop because its key stands twice.
- A distance is `sqrt(x * x + y * y)`: `sqrt` is exact in every build, so it is allowed in rules (the fight uses it
  instead of `DetMathV8.hypot_v8` for speed). The fight's rules are in `godot/fight/`, its numbers in
  `godot/data/fight/`, the plan in `docs/port/godot-by-feature.md`.
- Number work that must match JavaScript goes through `JsNum` (`core/js/js_num.gd`): `math_round`, `math_floor`,
  `math_ceil`, `math_trunc`, `math_sign`, `math_max`, `math_min`, `mod` (JavaScript's `%`), `i32` (`x | 0`), `u32`
  (`x >>> 0`), `imul32`, `num_text` (`String(x)`), `to_fixed`, `to_radix36`, `read_decimal`. Godot's own `round`,
  `max`, `min`, `sign`, `int(`, `str(float)`, `String.to_float()` and `"%f"` differ from JavaScript at -0, NaN,
  halves, large values or in the last digit (blueprint, convention 23). `js_num.gd` is a translation of
  `tests/godot/ref/js_ref.cjs`, function by function: change both together, and run
  `node tests/godot/expect/js.cjs --selfcheck` (the reference against V8) and the `js` suite. There is no `pow`:
  V8's `Math.pow` with a fraction is the C library's and differs between machines (`godot/status/H1.md`).
  `JsNum` and `JsJson` keep nothing between calls, so any thread may call them: add no shared buffer or cache, and
  let no helper change an array it was given (the constants `_ONE` and `_TWO` are shared by all callers). A number
  text is read from its first 780 digits and the fact that more follow (`MAX_DIGITS`, the same in both files).
  The text functions (`num_text`, `to_fixed`, `to_radix36`, `read_decimal`, all of `JsJson`) are for saves and
  tools: 30 to 90 microseconds for one number (measured), which is too slow for the fight's step.
- Code that follows another project's source needs that project's notice in `godot/THIRD_PARTY_NOTICES.md`.
- Your own output must not contain ERROR, WARNING, Cannot, Invalid, SCRIPT ERROR, Parse Error or Failed to load:
  the runner treats those lines as failures.
- Typed GDScript is enforced: untyped declarations and unsafe property/method/call accesses are errors
  (`for i: int in n:`, `var x: float = ...`). Test code may use `@warning_ignore("unsafe_method_access")` if it needs to.
  Also errors: a division of two ints, a float put into an int without a conversion, a line that is only an
  expression (`a == 2`), and a lambda that assigns to a local it captured. `--selftest` proves each is refused.

## The view (test build)
- `AutoDodge` (`view/auto_dodge.gd`) is the browser game's developer auto-dodge (src/fight/autododge.js): it reads the
  fight's threats, weighs standing still and 24 ways over the next moments, and answers a way to walk or a Wind Step;
  `FightDriver` gives it to the fight through the same input API as the keyboard. `GameMain.dodge_allowed` says who has
  it (the developer numbers of `data/web/cloud.json`; anyone in a check build that is not signed in), never in co-op.
  A new kind of attack that can hurt the hero must be added to its `_gather`. To see how well and how fast it plays:
  `<godot> --headless --path godot --script res://tools/dodge_probe.gd -- <stage> <secs> <mode> <seed> [steps between looks]`
  (fights differ much from seed to seed: compare several).
- `account/` holds the account's rules (plain classes): `SaveClean` cleans a parsed save of any version as meta.js
  metaRestore does, `HeroBuild` is buildHero; numbers come from `data/account/account.json` (written by
  `tests/godot/ref/account_data.cjs`, never by hand). Account numbers are floats, as in the JavaScript game, and
  the account's key order matters (JsJson writes it): keep a save's own keys first and add missing ones after.
  An account action takes the account and an `AccountCtx` (its random stream, today, the time, whether a save was
  stored), deep-copies the account and returns `AccountActions.Result` (the new account or a refusal, and how many
  times the JavaScript game would have written the save). `SaveStore` is the only account code that touches files;
  `SaveImport` reads save files and codes. Never open the real user folder in a test: give `SaveStore` a folder
  under `tests/*/gen/` and remove it, and give `GameMain` its account before `setup()` (then no store is made).
- `view/` holds the only nodes: `GameMain` (main scene `view/main.tscn`: menu, keyboard, clock, the seed),
  `FightDriver` (60 steps a second of real time, stops while a hand is out, keeps every step's events),
  `WorldView` (plain shapes through `ViewBatch` multimeshes), `FightHud`, `Lobby` (`view/lobby/`: the Sect Hall's pages,
  each change a named `AccountActions` action run through `GameMain.account_action`, which writes the save),
  `TestAccount` (the menu's roster from `data/account/roster.json`, and a save named with `-- --account=<path>`,
  only read, never written). `GameMain._ready` opens the save in `user://` (`SaveStore`), banks every run when it ends or is left (as a loss)
  (`RunBank`) and writes it; `--account=` and `--smoke` write nothing. The view reads the fight and calls only its
  input and choice API; `GameMain` sets the account's side once when it makes a fight (`start_ward`,
  `account_arts`), before the first step.
- Tests run inside the SceneTree's `_init`: `Engine.get_main_loop()` is null there and the tree has not started, so
  `godot/tests/view/` keeps the main node outside the tree, calls `setup()` itself and hands keys to
  `_unhandled_input`. Anything the view does must therefore work outside the tree (no `look_at`, no `get_viewport()`
  without `is_inside_tree()`). Free every node a test makes, or Godot prints a leak WARNING at exit and the run fails.
- Touch: `GameMain._input` hands pointer events to `touch_event` (tests call it directly with
  `InputEventScreenTouch` / `InputEventScreenDrag`); `TouchInput` holds the stick, the list a finger scrolls and
  whether touch is in use. Headless, a Control's GUI input cannot be tested by position (the window is tiny), so
  taps on buttons are checked in the browser by `tests/godot/touch-check.cjs` (needs a web build; it makes one).
- Export (headless): `mkdir -p godot/build` then `Godot_v4.8-stable_win64_console.exe --headless --path godot
  --export-release "Windows Desktop" build/SwornToTheEnd.exe` (preset in `export_presets.cfg`; the folder must exist,
  else "The given export path doesn't exist"). The templates are in `engine/editor_data/export_templates/4.8.stable/`
  (self-contained mode). Check it with `build/SwornToTheEnd.console.exe --headless --quit-after 300 -- --smoke`: the
  smoke option starts a fight with nobody at the keys and prints a `SMOKE` line at exit.
- Web build (preset "Web", no threads): `node tests/godot/serve-web.cjs --build` exports to `godot/build/web/` and
  serves it at http://127.0.0.1:8060/; `node tests/godot/web-check.cjs` builds, plays and checks it in a headless
  browser (needs `tests/node_modules`, see `tests/README.md`; last line `WEB CHECK PASSED`). Run it after changing the
  view, the lobby or the save store. On the web the save is `WebSaveStore` (localStorage through JavaScriptBridge):
  it only reads `mistbound.survival.v1` and writes `sworntotheend.account.v1` (blueprint, convention 22); never
  let it write the browser game's keys. Cloud sign-in and cloud saves (web only) are `CloudSync`
  (`godot/view/cloud/`, page glue in `godot/data/web/cloud_page.js`) over the rules in `CloudRules`; they are
  described in `docs/godot/cloud.md` and checked by `node tests/godot/cloud-check.cjs` (last line
  `CLOUD CHECK PASSED`). Code that needs the page goes behind `OS.has_feature("web")`; files the
  player picks go through `WebFiles` (download, file picker), never a typed path. The default font lacks ■ □ ◆ and
  Chinese characters on the web.
- The tutorial is `Tutorial` (`view/tutorial.gd`, held as `GameMain.tutor`): an offer to a new account, a guided run on
  stage 1, then a tour of the Meridian Chart and the Armory. Its words are `data/view/tutorial.json` (touch versions
  beside them). Which card to recommend is `TutorialPlan` (`fight/tutorial_plan.gd`); `Armory.guided` makes sure that
  card is among the offered ones and is off in every other run. How far a player got is the pref `tutorial` ("",
  "hall", "done") under `sworntotheend.prefs.v1`, never in the save. `tools/tutorial_probe.gd` measures how soon a guided run
  awakens and unites; `node tests/godot/tutorial-check.cjs` walks through it in a headless browser on three screens
  (last line `TUTORIAL CHECK PASSED`, pictures in `tests/out/tutorial/`).
- In a git worktree without `tests/node_modules`, the browser checks need `NODE_PATH` set to that folder of the main checkout.
- The look is one theme: `data/view/theme.json` (palette, fonts, boxes, and which boxes and colours each control type
  and variation uses), built once by `GameTheme` (`view/game_theme.gd`) and merged into Godot's default theme by
  `GameTheme.install()`, so every Control gets it with no code of its own. A control picks a look by
  `theme_type_variation` (PrimaryButton, DangerButton, NavButton, ChipButton, TileButton, CardButton, ChartNode,
  DialogPanel, OverlayPanel, PillPanel, HeadingLabel, TitleLabel, KickerLabel). Change the look in the data, not in
  the screens; never build boxes per frame. The heading font is `fonts.heading` (empty: Godot's default font).
  Outside the tree a control is drawn with its base type's boxes, so tests read a variation from the theme itself.
  `node tests/godot/style-shots.cjs` takes screenshots of the menus and fight screens of the web build into
  `tests/out/style/` (headless).
- The item illustrations in `art/items/` load through `ItemIcons.catalog(id)` and `ItemIcons.gear(item)`. The
  `items` suite checks the base and wider arsenal, boons, gear slots and uniques. See `docs/godot/item-icons.md`.
- The HUD's and the results' pieces: `VitalBar` (every bar: health, qi, master, progress), `WindStep` (the dash
  medallion, drawn on the touch button too), `RunLog` (the run sampled for the graph; the HUD keeps it, `clear` on a
  new run), `RunChart` (the graph) and `RunResult` (all the results' content). Pictures for things that are not arts
  (Jade, time, kills, the ward) are `marks` in `data/view/icons.json`: `GlyphIcon.mark(name, px)`.
- Draw circles and rings of the interface with `UiShapes` (joined into one drawing command), not `draw_circle` and
  smoothed `draw_arc` (one and three commands each): in the browser the commands are what the interface costs. Many
  outlined texts: all outlines first, then all fills (`FightFx._draw`).
- A texture loaded inside `_draw` and held by nothing is freed after it and shows as a white shape: keep it in a member.
- `style-shots.cjs` shows the results of a made-up full run (`fx:ran` in `web_probe.gd`, checks build only).
- The fight's feedback (numbers, texts, swings, bursts, sparks, shake) is `FightFx` (`view/fight_fx.gd`) over the
  table `data/view/effects.json`. A new look is a row in its `looks` (one of the eight shapes); the fight names it
  with `Fight.vfx` (a picture-only event: never let it draw randomness or change a result), and the view test
  `test_every_look_the_fight_names_is_in_the_table` fails until the row is there. A new mesh or material in the
  world view joins the warm-up (`WorldView.WARM`, drawn a part at a time behind the open lobby), or the first fight
  that shows it stops in the web build while the browser compiles its shader. Every new Shader object costs five or
  six programs, so a plain look is a new `kind` in `FxShader` (`view/world/fx_shader.gd`) and not a new shader;
  `test_the_world_is_drawn_by_few_shaders` counts them. Never use `PREMUL_ALPHA_FACTOR`: Godot 4.8's web renderer
  does not compile it.
- The fight's 3D look (`docs/godot/fight-look.md`): the hero is `HeroFigure`, the foes `FoeCrowd` (baked `.ef`
  poses in `art/enemies/`, one MultiMesh per kind and detail), the masters and rivals `MasterView`, the shots and
  status marks `ShotView`, the stage's look `StageLook` and `StageGround`, its solids, breakables, plants and
  shadows `StageScenery` (models in `art/world/`), its mountains and drifting leaves `StageAir`, the pickups
  `PickupView`. Every per-foe, per-master, per-shot and per-stage number is in `data/view/*.json` (foe_look,
  master_look, shot_look, stage_look, scenery): new content is a row there. `scenery.json` and `art/world/` are
  written by `tools/world_models.cjs` and `world_models.gd`: change the tool, not the files. Hero and master models are never packed: `HeroModels` loaders fetch them from
  `heroes/` and `bosses/` beside the page (the web host copies `assets/heroes` and `assets/bosses` there, with
  `assets/music` as `music/`), or on the desktop from those folders beside the program, else the repository's
  `assets/`. A figure whose model has not come is drawn plain (capsule, cylinder) and must keep working that way.
- The repository keeps LF line endings (`.gitattributes`: no conversion). Python's text mode on Windows writes CRLF:
  write files in binary mode or with `newline="\n"`.
- Endless stages (`data/fight/endless.json`): stage index i plays the look `FightData.look_of(i)` (i mod 6) and
  `FightData.stage_rules(i)`; stages 0 to 5 are stages.json's own objects, so their fights are unchanged (proved by
  `tests/endless/test_stage_parity.gd`, digests taken before the change). Code that draws, plays music or picks a
  look's master uses `fight.look`, never `stage_index`. The per-stage list `peril` grows past 6 only by clearing
  (`SaveClean`, `AccountProgress.stage_unlocked`); per-look lists (`ascent.best`, Vows bests, rank gifts) stay six
  long. The Ascent is its own mode (`AscentMode`, `Fight.ascent_mode(from)`): floors only, checkpoints every
  `ascent.checkpoint_every` floors from `ascent.best[look]`, each look opened by its Renown rank.
- A stage lasts 5 minutes (`data/fight/rules.json` `pace`): the master at `Fight.run_length()`, the director's
  schedule, the event timeline and Burning Incense stretched by `Fight.pace_stretch()`, foe health growing until then
  and fixed at spawn, hits growing at the moment they land (`Fight.hurt_time`). A test that compares a fight with the
  JavaScript game (3:00, digests, timings ported from it) calls `f.use_js_pace()` right after `Fight.new`.
- The in-run level curve is steeper on a paced stage (`data/fight/loot.json` `level_curve`, `Loot.goal_at`): level L
  needs floor((base + step x (L - 1)) x growth^(L - 1)) qi, the power by repeated products (no `pow`). With
  `use_js_pace` (or `level_curve.on` 0) it is the JavaScript game's 5 more a level. The pace is read before the
  hero's start levels. `tests/levels/support_bot.gd` is a stand-in player (walks to qi and chests, picks toward awakenings) and
  `tools/xp_probe.gd` measures levels, awakenings and full slots with it (`-- 0,2 0,1,2,3,4,5,6 1,2,3 400`).

## Godot 4.8 facts found the hard way
- Godot exits with code 0 after a script error, parse error or failed load. Only the output tells. The runner scans it.
- `integer_division` is an error, like the typing warnings: `/` between two ints does not compile. Where a division of
  two ints is meant, write `@warning_ignore("integer_division")` on the line above (as `ilog2` in `det_math_v8.gd`
  does). Godot prints nothing for a plain warning (level 1), so a warning that matters has to be level 2 in
  project.godot. A per-file `directory_rules` entry does not exempt a file (only directories work).
- A lambda copies the locals it uses (measured): after `total += n` inside `func(n: int) -> void:` the outer `total`
  was unchanged, while an element of a captured array was changed. JavaScript closures share the variable, so ported
  code keeps such state in an object or an array, never in a captured local.
- A test method that reaches an `await` stops there for good and Godot prints nothing (found by the reviewer); the
  runner sees the paused state that `call()` hands back and fails the test. A helper that waits, called without
  `await`, stops the same way while its caller runs on as if all were well: nothing at run time shows it, which is
  why the word is refused in the source.
- A script with a compile error can still come back from `load()` non-null and `can_instantiate()` true; the failure
  is only in the output (`Failed to load script ... Compilation failed`). A bad dependency also breaks every script that uses it.
- Calling a missing method on a Variant is a run-time `SCRIPT ERROR: Invalid call`; the test method stops, the run goes on.
- Touch with `emulate_mouse_from_touch` on (measured, 4.8): the emulated mouse event (device -1,
  `InputEvent.DEVICE_ID_EMULATION`) comes just before its ScreenTouch / ScreenDrag, and only for the first finger
  down (any index; a browser's first touch had index 1). A second finger gives touch events only, so a Button
  cannot be pressed by it. In a browser each finger move also arrives as a mouse motion of device 32 beside the
  emulated one, and no browser mouse events follow a touch (Godot cancels them). `JavaScriptBridge.eval` of a
  JavaScript boolean did not come back as a `bool` in the web build: return a string and compare. Keep fingers by
  index, each added on press and removed on release: Android gives a new finger the lowest free index, so index 0
  can arrive while another finger is still down.
- `--script` runs need the global class list: `--import` first (the runner does it), else `class_name` names are unknown.
- Arguments after `--` reach the script through `OS.get_cmdline_user_args()`.
- `use_custom_user_dir=true` still makes Godot create `%APPDATA%/SwornToTheEnd/objectdb_snapshots/` (empty) on a
  headless run; with file logging off nothing else is written there. Do not delete it while tests run.
- File logging: both `debug/file_logging/enable_file_logging` and `...enable_file_logging.pc` are set false (the `.pc`
  override is on by default on desktop).
- A GDScript int is 64-bit and wraps silently; masking with `& 0xFFFFFFFF` and a product of two masked 32-bit
  values gives the same low 32 bits as `Math.imul` (measured on Windows; not yet on a web build).
- **Zero and minus zero share one constant per function, and the first one written wins** (measured, 8 cases, 19
  Dec 2026). After `var p: float = 0.0`, a later `-0.0` in the same function is +0.0. After `var n: float = -0.0`,
  every later `0.0` in that function is -0.0, inside sums and products too (`one * 0.0` gave -0.0). A constant that
  folds to minus zero counts as well: `K` with `const K: float = -0.0`, or `XS[1]` with a constant index. Inside one
  constant array both signs survive (`[0.0, -0.0]`, read with a variable index). So never write a negative-zero
  literal in the port; make minus zero by computing it from a variable (`-z`, or `y * 0.0` with a negative `y`, as
  `det_math_v8.gd` does). The runner refuses a negative-zero literal in every `.gd` file; a test input list inside
  one constant array may carry `# negzero-ok` on that line.
- 8 million mulberry32 draws plus checksums take about 6 s in Godot (measured), so the full 8 seeds x 1,000,000 stay.
- `floor()` and `ceil()` hand back a Variant, so `int(floor(x))` does not compile under the port's typing rules:
  use `floorf` and `ceilf`. Both, and `fmod`, give JavaScript's results including -0 and NaN (measured against V8
  in the `js` suite, more than 600 cases each).
- A compile error in a `class_name` script shows up in its callers (`Nonexistent function 'x' in base 'GDScript'`),
  not only in the broken file: search `tests/out/godot/run.log` for `Parse Error` first.
- `static var` tables that are built from one another work when they are declared in that order.
- A script error in `_init` of the `--script` SceneTree before `quit()` leaves headless Godot running for ever
  (measured). `run_all.gd` therefore runs each suite through `call("_run_suite", s)`: an error then ends that suite only.
- Godot's own glTF WebP reader (`EXT_texture_webp`) takes a GLB's WebP pictures before any GLTFDocumentExtension
  sees them, decodes them at once with no mipmaps, and in the web build made the masters' bodies fail to load
  (measured, 4.8). `HeroModels.claim_webp` renames their type in the read bytes so the loader's own picture step
  decodes them, one a frame.
- A Godot String cannot hold U+0000 or half of a surrogate pair. `String.chr(0xDC00)` prints "Unicode parsing error"
  and gives U+FFFD, `char(0)` ends the string, and a zero byte inside UTF-8 text cuts the String there without a
  word. The runner treats "Unicode parsing error" in the output as a failure. U+FFFF and a U+FEFF that is not the
  first character are kept, and a character beyond U+FFFF is ONE character (JavaScript counts two).
- `"8000000000000000".hex_to_int()` prints an error and gives 2^63 - 1: read 16 hex digits as two halves
  (`PortTest.float_of_hex`). `String.to_float()` is wrong at the ends of the range and sometimes a step off;
  `str(5.0)` is "5.0"; `"%.0f" % 2.0 ** 63` is "9223372036854775800"; `int(NAN)` and `int(1e20)` are the smallest int.
- 1,000,000 numbers to base-36 text plus 60,000 other number and JSON cases take about 12 s (measured).
- Friends, guilds, rankings and co-op are described in `docs/godot/online.md`. A change to the fight, the HUD's cards or
  `GameMain`'s states is also checked with two games playing together: `node tests/godot/coop-check.cjs` (last line
  `COOP CHECK PASSED`). In a co-op fight nothing outside the turns may change the fight.
