# Skeleton trial (Godot 4.8)

The trial project of steps 1 and 2 (skeleton and foes), called "the slice" in the trial's own notes. The rules live
in plain classes under `sim/` (no nodes), the view under `view/` only reads them, the tests are in `tests/`.
`AGENTS.md` has the conventions and the layout; `docs/godot/trial-skeleton.md` and `docs/godot/trial-foes.md` have
the reports; `trials/godot/README.md` has the question and answer in short.

```
GODOT=<the Godot 4.8 console program> bash trials/godot/skeleton/tools/test.sh
```

It imports the project, runs every GDScript test and runs the main scene for 300 frames without a window. Last line:
`ALL SLICE TESTS PASSED`. Logs go to `trials/godot/out/skeleton-logs/` (not committed).

**`sim/det_math.gd` is not the maths for the port.** It gives the same bits on every Godot build (editor program,
Windows export, web build), which is what this trial needed, but it does not give the same bits as JavaScript's
`Math.sin` and `Math.cos`, so a port built on it cannot match the JavaScript game. It is replaced by
`tools/detmath/det_math_v8.gd` (class `DetMathV8`), which matches V8 bit for bit; see `tools/detmath/README.md`.
