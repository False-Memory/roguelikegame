# Godot trials: the sources

Sources of the trials run on 17 December 2026 before the port to Godot 4.8. The answers and numbers are in
`docs/godot/`; this folder keeps what is needed to run each trial again from any checkout. They are trials, not the
port: the port starts its own project, and takes from here what the documents say worked.

In the commands below, `<godot>` is the Godot 4.8 **console** program, which each developer installs themselves
(on Windows `Godot_v4.8-stable_win64_console.exe`). The scripts read it from the environment variable `GODOT`:

```
export GODOT=<godot>          # Git Bash, Linux, macOS
```

Always run Godot with `--headless`, so no window opens. Godot exits with code 0 even after a script error, so every
script here judges a run by the text it prints, never by the exit code. Run the commands from the repository root.

Everything a run writes (logs, exports, generated test input, compiled files) goes to `trials/godot/out/`, which
is not committed. Running Godot in a project folder also creates a `.godot/` cache there; it is not committed either.

| Folder | What |
|---|---|
| `skeleton/` | the trial project: fight rules in plain classes, a view that only reads them, tests (steps 1 and 2) |
| `saves/` | reading and writing today's JavaScript saves exactly in GDScript |
| `speed/` | the reduced "twin" fight in JavaScript, GDScript (several versions), engine physics and C |
| `smoke/` | the lead's first project (one cube, one label): proves Godot, its exports and the headless runs work |
| `tools/webrun.cjs` | serves a web export on 127.0.0.1 and opens it in a headless browser |

The portable maths that gives the same bits in JavaScript and GDScript is in `tools/detmath/` (its own README).

## skeleton/: can the fight be built the way the port needs it?

**Question:** can a Godot project keep the fight rules in plain classes with no nodes, read by a view that never
writes to them, with a fixed step, seeded randomness and the same result on every build? **Answer (measured):** yes.
19 of 19 GDScript tests pass; the same seed and commands give the same state hash; a scripted 3,600-step, 3-hero
fight gives the same hash (018dd521…) in the editor program, the Windows export and the web build. That needed one
fix: Godot's built-in `sin`, `cos` and `atan2` round differently on Windows and on the web, so the trial wrote its
own sine (`sim/det_math.gd`). One fight step with 220 foes took 1.43–2.46 ms. Details:
`docs/godot/trial-skeleton.md`, `docs/godot/trial-foes.md`, `docs/godot/trial-notes.md`; conventions for whoever
works in the project: `skeleton/AGENTS.md`.

Note: `skeleton/sim/det_math.gd` agrees across Godot builds but **not with JavaScript**, so it cannot be used for a
port that must match the JavaScript game. The port uses `tools/detmath/det_math_v8.gd` instead.

```
GODOT=<godot> bash trials/godot/skeleton/tools/test.sh                    # last line: ALL SLICE TESTS PASSED
<godot> --headless --path trials/godot/skeleton --quit-after 300 -- --demo --check
<godot> --headless --path trials/godot/skeleton --script res://tools/bench_foes.gd
<godot> --headless --path trials/godot/skeleton --export-release "Web" ../out/skeleton/web/index.html
WEBRUN_URLQUERY="?check=1" node trials/godot/tools/webrun.cjs trials/godot/out/skeleton/web 20
```

(Export paths are relative to the project folder, so `../out/` is `trials/godot/out/`.)

## saves/: can Godot load today's saves exactly?

**Question:** can a Godot version read players' existing saves, change them and write them back so that today's
game still loads them, in the browser and in a Windows program? **Answer (measured):** yes, but not with Godot's own
JSON functions, which change numbers (about 1 in 8 full-precision numbers read one step off), sort keys and once
wrote text the game could not read. A hand-written reader and writer (`save_json.gd`, `exact_num.gd`) and a port of
the save reader (`meta_port.gd`, `save_store.gd`) give: 101 of 101 checks on the 8 fixtures, 300 of 300 varied
saves byte-identical to today's JavaScript, 17,000 of 17,000 numbers exact, saves written by Godot loaded by today's
game with 0 differences, a future save left untouched. Details: `docs/godot/trial-saves.md`.

What is here: `proj/` (the Godot project; `proj/save/` is the code, `proj/tools/` the tests, `proj/fix/` their
inputs), `fixtures/` (the save fixtures and gold files the tests need, copied from the save fixtures of 17 Dec
2026), `refjs/` (today's JavaScript output for each fixture), `snap/` (copies of the game's save code taken at the
start of the trial, so the reference does not move when the game changes), `jsvm.cjs` (that code in a Node vm),
`stress.cjs` (makes the varied saves), `webtest.cjs` (the browser test).

```
GODOT=<godot> sh trials/godot/saves/run_tests.sh                          # last line: SAVE TRIAL CHECKS PASSED
```

The browser test (pass mark 4) needs two web exports of `proj/` and the game itself, served from one address:

```
<godot> --headless --path trials/godot/saves/proj --import
<godot> --headless --path trials/godot/saves/proj --export-release "Web" ../../out/saves/web/A/index.html
<godot> --headless --path trials/godot/saves/proj --export-release "Web" ../../out/saves/web/B/index.html
node trials/godot/saves/webtest.cjs                                        # last line: ALL WEB CHECKS PASSED
```

## speed/: is GDScript fast enough for the fight?

**Question:** how much slower is the fight in GDScript than in JavaScript, and what are the ways out? **Answer
(measured):** the same reduced fight ("twin": 220 foes, shots, drops, effects, levels) runs 19–30 times slower in
typed GDScript than in JavaScript (Windows release 1.09–1.23 ms per step with 1 hero, JavaScript 0.058–0.062 ms).
Rewriting the hot loops ("o4b") brings it to 0.41–0.49 ms, about 8–12 times slower. Engine physics for the crowd:
0.39–0.45 ms. The loops in C through a GDExtension: 0.12–0.13 ms. Every version that keeps the rules gives the same
state hashes as JavaScript: `dc0e2515` with 1 hero and `83f5cdbe` with 4. Details: `docs/godot/speed.md`,
`docs/godot/speed-gdscript.md`, `docs/godot/speed-alternatives.md`.

What is here:
- `js/twin.js` the JavaScript twin (object and packed-array versions), `js/node_bench.cjs` its benchmark,
  `js/twin_grid.js` the version with the shots grid, `js/jsprof.cjs` a phase profile, `js/micro.js`
  micro-benchmarks, `js/untype.cjs` (makes the untyped GDScript variants); `jsweb/` and `jsmicro/` run the same in a
  page (their `twin.js` and `micro.js` are copies of the ones in `js/`; keep them identical).
- `proj/` the Godot project: `fight_obj.gd` (one object per foe), `fight_soa.gd` (packed arrays, the line-for-line
  twin), `fight_soa_fast.gd`, the `_untyped` variants, the rewrite steps `fight_o1.gd` … `fight_o4b.gd`,
  `fight_soa_prof.gd` / `fight_o4b_prof.gd` (timers added by `tools/mkprof.cjs`), `fight_phys.gd` + `main_phys.gd`
  (way A: engine physics), `bench.gd`, `main.gd` (exported builds), `micro.gd`, `tools/run_bench.gd`.
- `patches/o1.gd.txt` … `o4b.gd.txt`: what each rewrite step changed (`tools/splice.cjs` applies one to a base file).
- `native/`: way B, compiled C. `twin.c` (the twin as a plain C program), `twin_ext.c` (the GDExtension
  `TwinNative`), `build_twin.bat` and `build_ext.bat` (Visual Studio C++), `godot/` (the `.gdextension` file and
  `fight_native.gd`, which `build_ext.bat` copies into `proj/` after building; they are kept out of `proj/` because
  the project prints errors when the `.gdextension` is present without its DLL).
- Run scripts: `check_hashes.sh` (the hash check below), and the measurement series as they were run:
  `run_all.sh`, `series1.sh` … `series3.sh`, `run_A_editor.sh`, `run_B_win.sh`, `run_C.sh`. The Windows runs need
  the Windows export first (`run_B_win.sh` makes it).

The trial used three folders (`speed`, `speed-2`, `speed-alt`); they are merged into this one. Where they differed,
the latest was kept: `bench.gd` and `main.gd` from `speed-2` (its `bench.gd` loads any `fight_<kind>.gd`, which
covers `native`), `export_presets.cfg` from `speed-alt` (it adds the web preset with extensions); `project.godot`
from `speed-2` (main scene `main.tscn`). `speed-alt` started `main_phys.tscn` as the main scene; here `main.gd`
hands over to it when the options contain `jobs=` (the one line added), so the physics commands work unchanged.

```
GODOT=<godot> sh trials/godot/speed/check_hashes.sh                         # last line: TWIN HASHES MATCH
node trials/godot/speed/js/node_bench.cjs 1000 10000 1                     # JavaScript only
<godot> --headless --path trials/godot/speed/proj --script res://tools/run_bench.gd -- 1000 10000 1 soa,o4b
<godot> --headless --path trials/godot/speed/proj -- jobs=idle:1,rigid:1,rigid:4,kin:1,kin:4,soa:1,soa:4 warm=1000 n=10000 reps=2
WEBRUN_UNTIL="ALL BENCH DONE" WEBRUN_URLQUERY="?warm=1000&n=10000&reps=1" node trials/godot/tools/webrun.cjs trials/godot/speed/jsweb 120
```

The C way (Windows, Visual Studio C++): `trials\godot\speed\native\build_ext.bat` (with `GODOT` set; it makes
Godot write `gdextension_interface.h` into `trials/godot/out/speed/api/` with
`<godot> --headless --dump-gdextension-interface`, compiles against it and puts `twin_ext.dll` in `proj/bin/`), then
the jobs `native:1,native:4` in the Windows export (`run_C.sh`). `build_twin.bat` builds the plain C program into
`trials/godot/out/speed/`.

## smoke/: do Godot and its exports work on this PC?

The lead's first check (`docs/godot/trial-notes.md`): a hand-written project with one cube, exported to the web
and to Windows and run headless. Its `export_presets.cfg` is the one the other trials started from.

```
<godot> --headless --path trials/godot/smoke --script res://t.gd           # prints a sum and the Godot version
<godot> --headless --path trials/godot/smoke --quit-after 80               # prints SMOKE ready ... and SMOKE 60 frames
<godot> --headless --path trials/godot/smoke --export-release "Web" ../out/smoke/web/index.html
node trials/godot/tools/webrun.cjs trials/godot/out/smoke/web 8
```

## tools/webrun.cjs

Serves a folder (a web export, or a plain page such as `speed/jsweb/`) on 127.0.0.1, opens it in a headless browser
(the one `tests/lib/browser.cjs` picks: Edge on Windows, else Chrome; `TEST_BROWSER` overrides it), prints every
console line, the bytes served and frame timing, and closes everything at the end.
`node trials/godot/tools/webrun.cjs <folder> [seconds] [screenshot.png] [width] [height]`; environment:
`WEBRUN_URLQUERY` (appended to the address), `WEBRUN_UNTIL` (stop when a line contains it), `WEBRUN_EVAL`,
`WEBRUN_ARGS`. It is the trial's later version (`webrun2.cjs`, which adds frame timing and `WEBRUN_ARGS`).

## Not kept

Exports, logs, `.godot/` caches, compiled files, the browser profiles, screenshots, and the header files Godot
writes (`gdextension_interface.h`, `extension_api.json`: recreate them with `--dump-gdextension-interface` and
`--dump-extension-api`). Also left out: the look and menu trials (no document in `docs/godot/` reports on them yet,
and they hold large models and fonts: about 11.5 MB of `.glb` models and a 19.6 MB font), and the profiles of the real game (`speed-2/real/`), which depend on
other scratch tools.
