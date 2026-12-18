# Fight speed: engine physics and compiled C as ways out

> Report of one agent, 17 December 2026, kept as written. Paths under `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/` are scratch folders on the owner's PC; the sources they name are being moved into this repository.

**Answer.** Both ways bring the twin under the pass mark (3 ms mean) with room to spare. These are measured, ms per step, with 1 hero / 4 heroes, in the Windows release build and the web build:
- **Pure typed GDScript** (packed arrays): 1.16–1.23 / 3.06–3.89 on Windows, and 1.94–1.96 / 5.18–5.49 on the web. This is the first web number for the twin.
- **Engine physics** (rigid bodies, tuned): 0.39–0.45 / 0.47–0.48 on Windows, 0.39–0.45 / 0.50–0.53 on the web. On the twin, the hashes came out the same on Windows, on the web, with real-time pacing and from run to run.
- **C loops through a GDExtension:** 0.12–0.13 / 0.19–0.25 on Windows, and the hashes equal the JavaScript twin's (dc0e2515 / 83f5cdbe). It has no web number: a web build needs the Emscripten SDK, which is not installed.
- **Plain C on its own:** 0.042–0.047 / 0.074–0.080, about 2.3 times faster than V8.

**The catch (estimated):** the real fight costs 3.6 times the twin in V8. If that extra work stays in GDScript at about 19 times V8, it adds roughly 5 ms. So neither way is enough unless the real fight's other hot loops leave GDScript too. Only the native way can move any loop.

## 1. Speed per step (ms, mean of 10,000 steps after 1,000 warm-up, 2 rounds, range shown)

"Script" is my own timer around the GDScript step. "Physics" is the time between the end of one script step and the start of the next inside the same frame. With an empty space that gap is 0.002 ms on Windows and 0.004 ms on the web.

| Variant | Build | 1 hero: script + physics = total | 4 heroes: total |
|---|---|---|---|
| Rigid, default (16 solver passes, bias 0.8) | editor | 0.23–0.24 + 0.29–0.30 = 0.52–0.54 | 0.61–0.65 |
| | Windows | 0.19 + 0.28–0.29 = 0.47–0.48 | 0.51–0.54 |
| | web | 0.25 + 0.25–0.26 = 0.50–0.51 | 0.56–0.57 |
| Rigid, tuned (4 passes, bias 0.3) | editor | 0.20–0.21 + 0.27 = 0.47–0.48 | 0.57–0.59 |
| | Windows | 0.15–0.17 + 0.24–0.27 = 0.39–0.45 | 0.47–0.48 |
| | web | 0.20–0.23 + 0.19–0.22 = 0.39–0.45 | 0.50–0.53 |
| Kinematic, test motion + one slide | editor | 1.14–1.19 + 0.23 = 1.37–1.42 | 0.87–0.88 |
| | Windows | 0.95–1.07 + 0.20–0.22 = 1.15–1.29 | 0.74–0.77 |
| | web | 1.20–1.24 + 0.14–0.15 = 1.34–1.40 | 0.80–0.82 |
| Pure GDScript twin, same session | editor | 1.57 / 1.94 | 4.31 / 4.58 |
| | Windows | 1.23 / 1.16 | 3.89 / 3.06 |
| | web | 1.94 / 1.96 (other rounds 1.66–2.98, PC busy) | 5.49 / 5.18 |
| GDScript twin with C loops | editor | 0.147 (1 round) | 0.281 |
| | Windows | 0.131 / 0.117 | 0.248 / 0.192 |
| Plain C program, /fp:precise | standalone | 0.042–0.043 | 0.074–0.078 |
| Plain C program, /fp:strict | standalone | 0.045–0.047 | 0.077–0.080 |

- Every number in the table is measured.
- The web build has a timer step of 0.005 ms.
- Worst single steps were 1–7 ms, plus one of 11 ms; the PC was busy with other agents.
- In the rigid set-up, where the GDScript time goes (Windows, 1 hero):
  - reading positions back from the engine: 0.02
  - steering the foes: 0.08
  - weapons and shot queries: 0.04
  - drops: 0.016
  - the rest: 0.026
- Performance monitors:
  - `TIME_PHYSICS_PROCESS` gives only the worst physics step of the last second, and it includes my own hashing. It is not usable as a mean.
  - `PHYSICS_2D_COLLISION_PAIRS` works without a window: 205 pairs with 1 hero, 52 with 4.

## 2. Way A, engine physics: behaviour and costs

**How the crowd behaves.** Every 600 steps I took all pairs of foes that overlap and measured the overlap as a share of their two radii combined. Today's rule (the twin) is a soft push of 30% of the overlap each step.

| | Overlapping pairs (1 hero) | Mean overlap | Worst | 4 heroes: pairs / worst |
|---|---|---|---|---|
| Today's rule | 178 | 1.9% | 21% | 34 / 16% |
| Rigid, default | 134 | 0.5% | 51% (one spike) | 30 / 1.8% |
| Rigid, tuned | 194 | 0.5% | 2.6% | 28 / 21% |
| Kinematic | 7 | 1.1% | 35% | 0.4 / 3% |

- **Rigid, tuned is cheapest and closest to today.** It is a soft crowd with a similar number of touching foes, but it overlaps less.
- **Kinematic is a hard wall.** Foes block each other and queue up instead of squeezing in. It costs 2–3 times as much, because 220 collision tests per step are called from GDScript.
- **Fight results are alike but not the same.** Over 11,000 steps with 1 hero, today's rule gives 2,430 kills and level 27. Rigid gives 2,369 kills and level 30; kinematic 2,674 kills and level 29.

**(a) Repeatability.** All measured; each line below is the combined hash of a full 11,000-step run.

| Set-up | Combined hash | Where it was the same |
|---|---|---|
| Rigid, 1 hero | 8c9bb88 | 2 rounds each in the editor, the Windows build and the web build |
| Rigid, 4 heroes | b97ffbb8 | same |
| Kinematic, 1 hero | 54a68128 | same |
| Kinematic, 4 heroes | 90c40353 | same |
| Tuned rigid, 1 hero | 4afe3522 | 2 editor rounds |
| Tuned rigid, 4 heroes | 95bd3b42 | 2 editor rounds |

The tuned web runs printed only the 1,200-step hashes, which I did not compare.

Not guaranteed:
- Godot does not promise deterministic 2D physics.
- It held here only because bodies are created and changed in exactly the same order.
- Any engine upgrade will probably change the results, which would break saved replays and server-against-client checks.
- Positions are 32-bit floats.

**(b) No step-by-step check against today's game.** With the crowd in the engine, the fight can only be compared with today's game statistically (kills, levels, crowd measures), never step by step.

**(c) Headless against paced frames.** I compared the same short fight (first 1,200 steps, measured) three ways:
- 100 physics steps per frame, run headless;
- one step per frame at real 60 Hz, which is what a window does;
- the web build, which has a real renderer.

All three gave identical hash lists, ending in 1b245533 (rigid) and 93b2d586 (kinematic). A real window was not opened (not allowed).

**Engine limit.** Godot 4.8 has no script call to step a physics space by hand. I ran the engine at 6,000 physics ticks per second with time scale 100. The physics step was confirmed as exactly 1/60 s, and the engine ran ticks back to back.

## 3. Way B, native code

- **(1) Plain C** (`native/twin.c`, 286 lines): the hashes equalled the JavaScript twin's on the first try, under both /fp:precise and /fp:strict.
- **(2) The real GDExtension** (`native/twin_ext.c`, 243 lines: about 150 lines of copied loops and 90 of glue):
  - It is written in C directly against the header Godot dumps itself; no godot-cpp.
  - Class `TwinNative` has one static method, `run(op, arrs: Array, sc: PackedFloat64Array)`.
  - It writes in place into the GDScript-owned packed arrays.
  - `fight_native.gd` is 522 lines (fight_soa.gd + about 30) and calls it twice per step.
  - Hashes match in the editor and the Windows export; the export copies the DLL by itself.
  - It took about 25 minutes, well under a third of my effort.
  - Traps:
    - Not unregistering the class at shutdown made `--import` crash at exit.
    - A GDScript member name that clashed with a local gave a parse error, yet Godot still exited with code 0.
  - It needs Godot 4.7 or later, because it uses `classdb_register_extension_class6`; the older versions are marked deprecated.
- **(3) Web and Linux.** Measured on an empty project, both builds without threads:

| | Download (brotli) | Raw | First engine line → `_ready` |
|---|---|---|---|
| web_nothreads_release | 7.44 MB | 30.8 MB | 2.84 / 3.83 s → 2.94 / 3.94 s |
| web_dlink_nothreads_release | 8.25 MB (+0.81 MB, +11%) | 37.7 MB | 2.72 / 3.98 s → 2.82 / 4.16 s |

- Start-up is the same within noise. The extension-ready build loads an extra 34 MB `index.side.wasm` plus 2.1 MB of JavaScript.
- GDScript speed is the same in both builds: twin 2.98 vs 2.97 ms and 1.66 vs 1.80 ms; rigid 0.74 vs 0.75 and 0.43 vs 0.47 total. Measured in 2 rounds each.
- To build the extension itself for the web:
  - It needs the **Emscripten SDK 6.0.12**: the web build prints "Emscripten 6.0.12". The Godot 4.8 docs say Emscripten 6.0.12 or later is needed to compile the engine for the web.
  - Third-party notes (not verified) say an extension must use the same Emscripten version as the engine templates.
  - Size, estimated and not verified: roughly 0.4–0.5 GB download, 1.5–2 GB installed.
  - Licence: MIT / University of Illinois NCSA, with LLVM under Apache-2.0 with exceptions.
- **Linux server:** needs a Linux C compiler. Options: WSL2 with Ubuntu and gcc (about 1 GB, GPL compiler), or a Linux build machine. zig cc is another option I did not check. None of these is installed or was downloaded.
- **How reliable GDExtension is on the web:**
  - The Godot 4.8 docs ("Exporting for the Web") say extension support "requires the use of cross-origin isolation headers". The host must send them, and the docs warn that means "no ads, nor third-party integrations".
  - The docs also say extensions "need to be specifically compiled for the web platform", and the default templates leave GDExtension out "for performance and compatibility reasons".
  - Known issue: godotengine/godot#94537, where the threads and no-threads variants must match.
  - I did not test whether the dlink build runs without those headers (my test server always sends them), and I could not test a real web extension.

## 4. Summary table (twin, ms per step: Windows release / web, 1 hero ; 4 heroes)

| Option | Windows | Web | Same step by step as today's game | Same results on every platform | Tools for a 2nd developer | Upkeep | Web build | Headless server |
|---|---|---|---|---|---|---|---|---|
| Pure GDScript (measured) | 1.16–1.23 ; 3.06–3.89 | 1.94–1.96 ; 5.18–5.49 | Yes | Yes (predecessor) | Godot only | Lowest | Fits the 3 ms mark for the twin alone; the real fight projects to about 7 ms (est.) | Works, but costs the most CPU |
| Engine physics, rigid tuned (measured) | 0.39–0.45 ; 0.47–0.48 | 0.39–0.45 ; 0.50–0.53 | No: statistics only | Yes on the twin (all builds, 1.2k and 11k steps); not promised by Godot, and engine upgrades will probably change results | Godot only | Medium: crowd feel differs, tuning knobs, 32-bit positions | Works now, normal template | Works; same hash headless and paced |
| Native C loops (measured, Windows) | 0.12–0.13 ; 0.19–0.25 | Not measured; est. 0.25–0.45 | Yes (same hashes) | Yes for Windows; web/Linux not measured (C under /fp:precise should match, unverified) | Visual Studio C++ (have), Emscripten 6.0.12 (web), a Linux compiler (server) | Highest: 3 builds per change, C code AI must keep in step with GDScript, C interface versioned per Godot minor | +0.81 MB, extension template, cross-origin headers required | Needs a Linux build of the DLL |

## Trip log (time Godot itself cost me)

- **No manual physics stepping** (no `space_step` call): built the 6,000-ticks / time-scale-100 trick instead. About 5 min.
- **GDExtension shutdown crash:** "Extension class still registered at exit", then a segfault during `--import`. Fixed by unregistering in `deinitialize`. About 3 min.
- **Exit code 0 after a parse error:** the member/local name clash ("Cannot find member resize in base int"). About 2 min.
- **Performance monitor is a per-second worst value, not a mean:** found by comparing it with my own timers. About 2 min.
- **Not Godot, but it cost time:**
  - The C compiler under /fp:strict refused a `1.0/60.0` constant initializer.
  - The `.bat` file needs a full Windows path when started with `cmd //c`.
  - Twice the web runner did not return after the page finished, and one series stopped before its last web run. About 20 min of waiting; the cause was not found.

## Not measured

- Way B in a web build (no Emscripten) and on Linux.
- Physics hashes on Linux, on other CPUs or browsers, and over more than 11,000 steps.
- A real window (not allowed): real-time paced frames were the stand-in.
- The real fight: every figure for it is a projection from the twin. The next step that decides most is to profile which loops of today's 0.36 ms step dominate.
- Physics with several heroes standing far apart in a long co-op fight, foes pushed by knockback, and the godot-cpp route.

Files are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/speed-alt/`:
- `logs/`: every run
- `proj/fight_phys.gd`, `proj/main_phys.gd`, `proj/fight_native.gd`, `proj/twin.gdextension`
- `native/twin.c`, `native/twin_ext.c`, `native/build_*.bat`
- `empty/`: the empty project for the size test
- `run_A_editor.sh`, `run_C.sh`

Sources: [Godot 4.8 docs, Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html) · [Godot 4.8 docs, Compiling for the Web](https://docs.godotengine.org/en/stable/engine_details/development/compiling/compiling_for_web.html) · [godot#94537](https://github.com/godotengine/godot/issues/94537) · third-party notes on matching the Emscripten version, not verified: [FMOD-GODOT #1](https://github.com/luc4s/FMOD-GODOT/issues/1), [gdnc #3](https://github.com/anomaleigh/gdnc/issues/3)
