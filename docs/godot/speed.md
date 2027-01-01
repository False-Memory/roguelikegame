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

**Decided by the owner on 19 December 2026: the fight stays inside Godot.** It is written in GDScript with the
heavy loops rewritten (way 1). The owner's words: "We'll stick to godot, dont think splitting the brain
architecture is a good idea personally speaking", and then: "If there are systems within godot that would improve
performance we can utilize them". So there is no compiled C beside the rules (way 3), and Godot's own built-in
systems may be used for speed. The lead had recommended way 1 with way 3 kept possible for later; the owner's
answer drops the second half. Speed is measured on the real code at every port milestone. If a mark is missed, the
loop is rewritten further or moved onto a built-in system, and the owner is told with the numbers.

How the lead applies "systems within godot", given that the port's pass mark is a fight that plays the same as
today's game step by step:

- **Used once a test shows the hashes unchanged** (none of these is measured yet):
  - built-in bulk functions on packed arrays in place of GDScript loops;
  - the fight step on its own thread (a web build would need the threaded export, which as far as the lead knows
    from Godot's manual needs cross-origin isolation headers from the host; not checked for 4.8);
  - MultiMesh for drawing the crowd, which is view code and cannot change the rules;
  - the physics server used only to find what is near a shot or a hero, with the candidates checked again in
    64-bit GDScript and put into list order.
- **Put to the owner with numbers first:** the physics engine moving and pushing the crowd (way 2). Measured above
  on the twin: no faster than way 1 on Windows, about a third less time per step in the web build. It changes
  results, it covers only the pushing apart (19% of the worst scene), and an engine update will probably change
  the results again.

What this means for the port's fight code:

- Fight state lives in packed arrays (64-bit), not one object per foe. Objects cost 2.6–3 times more.
- Every loop over "all foes × all shots" or "all foes × all foes" goes through a grid.
- Function calls in inner loops are expensive (35–70 ns each on Windows): the hottest helpers are written inline.
- A speed test on the worst scene belongs in the port's test set from the first fight milestone.

## The crowd made cheaper (30 December 2026, measured on the owner's PC)

The fight keeps its foes as objects; the loops over all of them copy what they need into packed arrays or are written
inline. `godot/tools/step_profile.gd` gives the time of each part of a step and a mark (a hash over every step's
state). In 11 fights (1 to 4 heroes, all six stages, few and many weapons) the marks were the same before and after.

| Part of a step, 4 heroes, 226 foes, Windows | Before | After |
|---|---|---|
| Moving the foes | 0.75 ms | 0.27 ms |
| Pushing them apart (a grid in packed arrays that wraps around) | 0.99 ms | 0.29 ms |
| Touching the heroes | 0.39 ms | 0.11 ms |
| Terrain | 0.29 ms | 0.24 ms |
| Weapons (`FoeField`: a shot asks only the foes near it) | 0.64 ms | 0.28 ms |
| The whole step | 3.30 ms | 1.37 ms |

In the web build, four browsers side by side with the Swarm and 238 to 248 foes: 1.8 to 2.2 ms a step (5.3 to 6.2
before, with 225 to 235 foes) and 16.7 to 17.1 ms a frame (22 to 25.5 before). Foes, fallen foes and health bars outside
the ground the camera sees (`WorldView.seen`) are no longer drawn.

Not done, because they change how a fight plays: far foes moving only every second step, and fewer but tougher foes.

## The interface drawn in fewer commands (31 December 2026, measured on the owner's PC, web build)

In the browser most drawing commands of a frame were the 2D interface's: each `draw_circle` is one, a smoothed
`draw_arc` three, and each damage number two (its outline and its fill lie in different pictures). Icons, level pips,
portrait rings, the Wind Step medallion and the lobby's petals now go out as joined shapes (`UiShapes`), and the fight's
numbers draw all outlines first and then all fills. The fight's rules were not touched.

| Interface commands a frame | Before | After |
|---|---|---|
| Lobby | 311 | 173 |
| Fight, first seconds | 137 | 79 |
| Fight, 180 foes | 171 | 92 |
| Swarm | 303 | 203 |

| Average frame, processor slowed four times | Before | After |
|---|---|---|
| Lobby | 39.7 ms | 28.6 ms |
| Fight, first seconds | 72.7 ms | 59.9 ms |
| Fight, 180 foes | 116.1 ms | 108.4 ms |
| Swarm | 103.2 ms | 104.6 ms |

One run each, a few seconds a scene, so the times are rough (the Swarm's did not change: its fight code is what a slow
processor waits for). Writing out the foes' turning by hand saved 0.2 µs a foe and was not kept.

What is left, in order: GDScript itself (the fight, the crowd's poses and the sounds made ahead), then the browser's
own drawing. On a first visit two parts of the warm-up behind the lobby stop the page for about 2 s each: "zones" and
"grains" (`zone_draw.gd`), whose large shaders the browser compiles five times over. Before that, 5 to 6 of the 10 s
until the lobby opens go to two lit shaders (the engine's own and the hero model's). On a second visit the browser has
them all: the lobby opens after 3 s and nothing stops.

## Fight hot paths, 3D view CPU, cold-start shaders and pack size (1 January 2027, measured on the owner's PC)

- **Fight step (`godot/tools/step_profile.gd`, Windows headless, 100% identical `mark` hashes across default `3669975449`,
  rich `2780226360` and solo `442971009`):** packed solid grid and inline single-cell push in `Terrain`, hoisted hero
  positions in `_move_foes` and `_touch`, squared-distance guard in `Loot.collect`, cached hot stats in `StatSheet` /
  `Fight.deal`, lazy empty return + `INV_CELL` in `FoeField`, and persistent scratch buffers in `_separate`.
  - Default (4 heroes, 226 foes): **1.46 ms → 1.17–1.20 ms** average (**-18 to -20%**), p99 **2.62 → 1.74–1.85 ms** (**-29 to -34%**).
  - Rich (4 heroes, 226 foes): **1.59 → 1.35 ms** average (**-15%**).
  - Solo (1 hero, 178 foes): **0.73 → 0.66 ms** average (**-10%**).
- **3D view CPU (`WorldView.update`, 300 frames, ~199 foes + ~189 drops, Windows headless):** frustum-culled drops and
  constant colors (`pickup_view.gd`), cached `FightFx` colors/params, cached `HeroFigure.hand()` bone index, closed-form
  matrix writes in `FoeCrowd`, and quiet-frame capacity shrinking in `ViewBatch`: **3.49 → 3.10 ms** (**-11%**;
  `ground_drops` **-24%**, `foes` **-14%**, active MultiMesh buffer footprint **-22%**).
- **Cold-start shaders (`web-check.cjs`, headless Edge / ANGLE D3D11):** replaced `StandardMaterial3D` PBR in
  `HeroModels.lit()` and `HeroModels.plain_lit()` with one small custom two-light shader (`HeroModels.lit_shader()`),
  batched the lobby showcase's 33 mist/mote/leaf nodes into `ViewBatch` MultiMeshes (disabling 4× MSAA and capping Web
  SubViewport density at 1.0), removed `discard;` from `depth_draw_never` shaders (`zone_draw.gd`, `fx_shader.gd`),
  split `zone_draw.gd`'s ground disc uber-shader into three small shaders (fire, sigil, ink), and moved zone particle
  motion into GDScript over a thin billboard vertex shader.
  - Cold pre-lobby freeze (`HeroShowcase.prewarm()`): **2,166 ms → 568 ms** (**3.8× lower**).
  - Worst warm-up frame behind the lobby: **1,972 ms / 1,335 ms → 430 ms** (no cold-start or warm-up frame over 570 ms;
    `programs_start=191`, `programs_after=191`, zero mid-fight compiles).
- **Web pack size (`index.pck`):** excluded `tools/*` in `export_presets.cfg` and switched `icon.png` + 116 lossless
  item catalog `.webp.import` files from lossless to lossy WebP (q=0.85): **9.25 → 7.68 MB** raw (**8.00 → 6.46 MB**
  Brotli-11, **-19.2%**).

## Pre-baked SFX, boss model textures, and cloud build tools (1 January 2027, measured on the owner's PC)

- **Pre-baked QOA sound effects (`godot/tools/bake_sfx.gd`, `tools/qoa_pack.py`, `SoundMixer`):** All 130 procedural
  sound effects (241 variants, 219.1 s at 32 kHz mono) are rendered once at export/CI time and packed into one
  Godot-native QOA (`AudioStreamWAV.FORMAT_QOA`) archive (`godot/art/sfx/baked.sfx`, gitignored and generated during
  export). Measured: `14.02 MB` PCM16 -> `2.85 MB` raw QOA (`2.49 MB` Brotli-11, PSNR 42.8 dB, 2.1 s pack time). In
  `tests/godot/web-check.cjs`, `WEBSOUND` drops from warming 241 sounds over ~8.8 s of main-thread WASM CPU to
  `warm_left=0`, `unready=0`, and `warm_worst_ms=0.1 ms` from frame 1 (combined `index.pck` with the pass above:
  `10.54 MB` raw / `8.95 MB` Brotli-11). If `baked.sfx` is absent (e.g., local editor runs), `SoundMixer`
  transparently falls back to runtime `SoundSynth`.
- **Boss and prop `.glb` texture pass (`tools/optimize-boss-glbs.py`, `godot/tools/reencode_img.gd`):** Re-encoded all
  19 files in `assets/bosses/models/` with Godot 4.8's built-in WebP encoder (lossless 1024² prop PNGs -> 512² WebP
  q=0.84 with `EXT_texture_webp`; 2048² boss WebPs -> 1024² WebP q=0.84). Measured: `68.46 MB -> 41.34 MB`
  (`-27.11 MB`, 39.6% smaller) with all boss and prop tests passing.
- **Optional cloud workflows (not yet run in CI; savings estimated):**
  - `.github/workflows/godot-web-template.yml` + `tools/web-template/custom.py`: compiles and caches a stripped
    Godot 4.8 no-threads web template (physics/navigation/XR/unused codecs/modules disabled; `optimize=size`,
    `lto=full`) that `.github/workflows/godot-web.yml` restores automatically when present (estimated 35–45% smaller
    `index.wasm`).
  - `.github/workflows/optimize-assets.yml`: manually decimates high-poly boss props (including `prop-wan-hat.glb`,
    130k triangles) with `@gltf-transform/cli` (without Meshopt/Draco/quantization, which Godot 4.8 runtime
    `GLTFDocument` does not support) and re-encodes `assets/music/*.mp3` from 224 kbps CBR to ~128 kbps VBR MP3
    (estimated ~30–40 MB further asset reduction).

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
