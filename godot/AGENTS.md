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

## Rules
- Always `--headless`. Never open the editor or a window.
- Rules (the fight, the account) are plain classes (`RefCounted`), no nodes, no `Input`, no clock, no screen size.
- No `await` in any `.gd` file of the project: the runner refuses the word. A rule or a test runs to its end in one
  call, and code that waits stops there without a word when it is called without `await`. When a view or a menu
  has to wait, its folder is added to `AWAIT_ALLOWED` in `tests/godot/run.cjs`.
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
- Never use Godot's built-in JSON functions on a save (they change numbers and key order).
- Your own output must not contain ERROR, WARNING, Cannot, Invalid, SCRIPT ERROR, Parse Error or Failed to load:
  the runner treats those lines as failures.
- Typed GDScript is enforced: untyped declarations and unsafe property/method/call accesses are errors
  (`for i: int in n:`, `var x: float = ...`). Test code may use `@warning_ignore("unsafe_method_access")` if it needs to.
  Also errors: a division of two ints, a float put into an int without a conversion, a line that is only an
  expression (`a == 2`), and a lambda that assigns to a local it captured. `--selftest` proves each is refused.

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
