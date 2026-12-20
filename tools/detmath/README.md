# detmath: the same maths bits in JavaScript and in Godot

The Godot port must reproduce the JavaScript fight exactly, bit for bit, so that a recorded JavaScript fight can be
replayed in Godot and compared. Plain `+ - * /`, `sqrt` and `floor` already give the same bits in both. `sin`,
`cos`, `atan2`, `asin`, `exp` and `hypot` do not: Godot's built-ins differ from V8's (the JavaScript engine of
Node, Chrome and Edge), and they even differ between Godot's Windows program and its web build.

detmath is one implementation of those functions, written twice, line for line:
- `detmath.cjs`: JavaScript, a port of fdlibm 5.3 (the library V8 uses for `Math.sin/cos/atan2/asin`) and of V8's
  own `Math.hypot`, using only `+ - * /`, `sqrt`, `floor` and comparisons. It returns exactly what V8 returns.
- `godot/det_math_v8.gd`: the GDScript twin (class `DetMathV8`), **generated** by `gen_gd.cjs` from the same
  formulas and from `consts.tsv` (every constant as its exact bit pattern). Do not edit it by hand: change
  `gen_gd.cjs`, run `node tools/detmath/gen_gd.cjs`, and keep `detmath.cjs` in step.

sin and cos equal V8 for |x| < 2^19·π/2 (about 823,550); the game's largest measured angle is 748. Beyond that they
stay deterministic but differ from V8. For the design and the parts of the game that need it, see
`docs/port/phase0-determinism.md`.

## The proof (measured)

- **JavaScript against V8:** `dm_test.cjs`, 17.5 million seeded inputs over the game's ranges, wide ranges and
  special values: 0 bit differences for sin, cos, atan2, asin and hypot (the two rows that differ are sin beyond
  the promised range and the plain `sqrt(x*x+y*y)` form against `Math.hypot`, both shown for comparison). exp is
  not in `dm_test.cjs`; the cross test below compares it with V8 (50,027 cases, 0 differences).
- **JavaScript against GDScript:** `gen_in.cjs` writes 601,566 cases as exact bit patterns; Godot 4.8 runs
  `godot/cross.gd` on them; `compare.cjs` finds **0 bit differences**. The SHA-256 of all 601,566 detmath results
  is `cadff10c24fd831354c2e09a0ca885ab33a8ed747c41f93f7460a8ad7801d03e` in Node, in Godot on Windows and in a Godot
  web build in headless Edge (`web_proof.cjs`). Godot's built-ins give three different hashes (V8 `593f257c…`,
  Godot Windows `86dc9aac…`, Godot web `f393de4c…`).
- **Float literals:** `godot/lit.gd` and `lit_check.cjs` (see the traps below).
- **V8's sort:** `v8sort.cjs` checks a written-out copy of V8's short-array sort (TimSort for fewer than 64 items)
  against `Array.prototype.sort` with a seeded random comparator: 200,000 sorts, 0 order differences, 0 differences
  in the number of comparator calls. The game sorts with random comparators, so the port must sort the same way.

Run the whole proof again (about 15 seconds on the owner's PC, measured; `--quick` skips `dm_test.cjs`):

```
GODOT=<the Godot 4.8 console program> node tools/detmath/proof.cjs
```

Last line: `DETMATH PROOF PASSED`. It checks that `godot/det_math_v8.gd` is what `gen_gd.cjs` writes, runs
`dm_test.cjs` and compares its accuracy lines with `dm_test.recorded.txt` (the run of 17 Dec 2026), runs
`v8sort.cjs`, the 601,566-case cross test and the literal test. The browser half (needs Godot's web export
templates and a browser; run `proof.cjs` first):

```
GODOT=<the Godot 4.8 console program> node tools/detmath/web_proof.cjs
```

Last line: `DETMATH WEB PASSED`. Generated files (`in.txt` 16.8 MB, `expect.txt` and `out.txt` 20.5 MB each, the
web project and export) go to `tests/out/detmath/`, which is not committed. The first Godot run creates
`godot/.godot/` (ignored by git).

Godot exits with code 0 even after a script error, so the scripts judge every Godot run by what it prints.

## Traps for whoever writes GDScript that must match JavaScript (measured, Godot 4.8)

- **Float literals are read wrongly.** Godot reads about 1 in 8 full-precision decimal literals one or more bits
  off (fdlibm constants: 22 of 64 in shortest form, 25 of 64 with 17 digits, 28 of 64 with 21 digits; some by
  hundreds of units in the last place; `9.33e-302` reads as 0). All 177 non-integer or large literals of the game's
  16 rules files happen to read correctly (`lit_check.cjs` keeps checking that), but write every maths constant as
  bits: `_d(0x…)`, decoded through `PackedByteArray.encode_s64` / `decode_double`.
- **Hex literals at or above 2^63 are refused** ("Cannot represent…") and the script keeps running with garbage
  values. Write the positive bit pattern and put the sign outside: `-_d(0x3FC…)`.
- **`0.0` and `-0.0` share one constant per function: the first one written wins.** After a `0.0`, a later `-0.0`
  in the same function reads as +0.0 (what `lit.gd` measures). After a `-0.0`, every later `0.0` in that function
  reads as -0.0 (measured 19 Dec 2026, 8 cases; details in `godot/AGENTS.md` on the branch `port`). Never write a
  negative-zero literal: make negative zero by computation (`-z`, `y * 0.0` with negative y).
- **`exp(1)`**: V8 returns `Math.E` (2.718281828459045); plain fdlibm returns one unit more. detmath returns V8's.
- Also kept from V8 (they were bugs found and fixed during the proof): atan2 needs V8's `m &= 1` for k > 60 with
  x < 0; the absolute value inside atan2 is written `q <= 0 ? 0 - q : q` to keep the sign of zero; in `_rem_pio2`
  the quotient n stays a float.
- Do no rule maths through engine built-ins (`Vector2`, `lerp`, `move_toward`): `Vector2` is 32-bit and the C++
  compiler may fuse operations there. `Vector2(a, b).length()` differed from V8's `Math.hypot` in 80,436 of 80,729
  cases.

## Files

| File | What |
|---|---|
| `detmath.cjs` | the JavaScript functions (sin, cos, atan, atan2, asin, exp, hypot, len) |
| `gen_gd.cjs`, `consts.tsv` | writes `godot/det_math_v8.gd`; the constants as exact bit patterns |
| `godot/det_math_v8.gd` | the GDScript class `DetMathV8` (generated) |
| `godot/project.godot`, `godot/cross.gd` | the headless Godot project of the cross test |
| `godot/lit.gd`, `lit_cases.json`, `lit_check.cjs` | the literal test: what Godot reads, what V8 reads, the comparison |
| `gen_in.cjs`, `compare.cjs` | the cross test's inputs and expected bits; the comparison and the hashes |
| `dm_test.cjs`, `dm_test.recorded.txt` | detmath against V8, and its recorded run |
| `v8sort.cjs` | V8's short-array sort written out, and its test |
| `THIRD_PARTY_NOTICES.md` | the notices of V8, fdlibm and Python: this code follows theirs and has to carry them |
| `trial_dm.cjs` | the skeleton trial's own sine (`trials/godot/skeleton/sim/det_math.gd`) in JavaScript: shows it is consistent but differs from V8, which is why DetMathV8 replaces it |
| `proof.cjs`, `web_proof.cjs` | the two commands above |
| `web/` | the Godot web project of the browser half (`web_proof.cjs` copies it with the class and the inputs into `tests/out/`) |
