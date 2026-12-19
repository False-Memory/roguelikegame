# Fight speed in Godot (17 December 2026)

**The fight runs 19–30 times slower in typed GDScript than in JavaScript. With the heavy loops rewritten, and the
results kept identical, it is about 8–12 times slower.** That is probably fast enough on a desktop and tight in a
browser on a slower PC. Three agents measured this independently and the lead reran the Windows test.

The detailed reports: [speed-gdscript.md](speed-gdscript.md) (per-phase profile, rewriting the loops) and
[speed-alternatives.md](speed-alternatives.md) (engine physics, compiled C).

## The test

One reduced fight (the "twin"), written line for line the same in JavaScript and in typed GDScript: 220 foes that
chase the nearest hero and push each other apart through a grid, about 45 shots tested against foes, hits, kills and
respawns, 400 effects ageing, 380 drops with a magnet and pick-up, experience and levels. It uses its own seeded
random numbers and only + − × ÷ and square root, so both languages give the same state. They do: the state hashes
match (dc0e2515 with one hero, 83f5cdbe with four) in every run below.

## Time per fight step, the twin (measured, i7-13700KF, ms)

| Where | 1 hero | 4 heroes |
|---|---|---|
| JavaScript, Node | 0.058–0.062 | 0.10–0.11 |
| JavaScript, headless Edge | 0.061 | 0.12–0.13 |
| GDScript packed arrays, Windows release | 1.09–1.23 | 2.87–3.89 |
| GDScript packed arrays, web build | 1.77–1.96 | 4.74–5.49 |
| GDScript, one object per foe, Windows / web | 3.2 / 4.7–4.8 | – |
| GDScript with rewritten loops ("o4b"), Windows | 0.41–0.49 | 0.46–0.49 |
| GDScript with rewritten loops ("o4b"), web | 0.62–0.74 | 0.76–0.78 |
| Crowd in Godot's 2D physics (tuned rigid bodies), Windows / web | 0.39–0.45 / 0.39–0.45 | 0.47–0.48 / 0.50–0.53 |
| GDScript calling compiled C loops (GDExtension), Windows | 0.12–0.13 | 0.19–0.25 |
| Plain C program | 0.042–0.047 | 0.074–0.080 |

An earlier run on a busy PC gave 2.46 ms for the Windows release; the ratio to JavaScript in the same session was
about the same (24 times).

The rewrite that helped most was a grid so that shots test only nearby foes (2 times faster with one hero, 5–6
times with four). Keeping arrays in typed local variables did nothing. `for` loops over a range beat `while` loops
by 5–10%.

## The real fight (measured in headless Edge, then projected)

- Measured: one step of today's game costs 0.05–0.07 ms in a mid fight and 0.23–0.35 ms in the worst scene (about
  215 foes, four weapons, a master). In the worst scene shots take 37%, drops 21% and pushing foes apart 19%.
- Estimated, one step of the worst scene in Godot:

| | Windows | Web |
|---|---|---|
| Translated line for line | 5–13 ms | 7–19 ms |
| Heavy loops rewritten | 2–4 ms | 3–7 ms |

A frame at 60 per second is 16.7 ms and also has to draw the picture. On a PC half as fast, double these.

## The ways out

| | Speed | Same step by step as today's game | Same on every platform | Needs |
|---|---|---|---|---|
| 1. GDScript only, heavy loops rewritten | see above | yes | yes | nothing new |
| 2. Crowd in Godot's 2D physics | fast for the crowd only; shots, drops and weapons stay in GDScript | no, statistics only | it was on the twin, but Godot does not promise it and an engine update will probably change results | nothing new |
| 3. Compiled C for the heavy loops | about 2 times slower than JavaScript on Windows and 3–4 times faster than way 1 (measured on the twin); web not measured (estimated 0.25–0.45 ms per twin step) | yes (same hashes) | Windows yes; web and Linux not measured | the Emscripten SDK 6.0.12 for the web build, a host that sends cross-origin isolation headers, a Linux compiler for a server |

Godot's C# cannot be exported to the web in Godot 4.8, so it is not an option.

## Where this stands

The lead's recommendation to the owner is **way 1 now, built so that way 3 can be added later for exactly the loops
that prove too slow**, with speed measured on the real code at every port milestone. Way 2 is not recommended: it
gives up the step-by-step comparison that proves the port plays the same, and a server could not rely on it.
The owner has been asked; the decision is theirs.

What this means for the port's fight code either way:

- Fight state lives in packed arrays (64-bit), not one object per foe. Objects cost 2.6–3 times more.
- Every loop over "all foes × all shots" or "all foes × all foes" goes through a grid.
- Function calls in inner loops are expensive (35–70 ns each on Windows): the hottest helpers are written inline.
- A speed test on the worst scene belongs in the port's test set from the first fight milestone.

## Other measured facts from the trial

- The web build is 7.4–7.7 MB to download with brotli (today's game: about 1 MB) and reaches its first scene in
  about 3–4 s (today: about 0.4 s). In the trial skeleton the first drawn frame was followed by a 6–7 s stall while
  shaders compiled.
- Godot's built-in `sin`, `cos`, `atan2`, `asin` and `exp` give different last bits on Windows, on the web and in
  JavaScript, and `Vector2.length` is 32-bit. The fight needs its own maths: see
  [../port/phase0-determinism.md](../port/phase0-determinism.md). The maths written for the first trial
  (`det_math.gd`) agreed across Godot builds but not with JavaScript; it is replaced by `DetMathV8`, which gave 0
  bit differences against JavaScript over 601,566 values on Windows and on the web.
- Saves carry over exactly, but only with a hand-written JSON reader and writer: see [trial-saves.md](trial-saves.md).
- Godot exits with code 0 after a script error. Tests must read the log, not the exit code.

## Not measured

The real fight ported to GDScript (every Godot number for it is a projection); compiled C in a web build or on
Linux; threads; frame time with drawing included; any PC other than this one.
