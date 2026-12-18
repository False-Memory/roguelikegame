# Fight speed: GDScript against JavaScript, and how far rewriting the loops goes

> Report of one agent, 17 December 2026, kept as written. Paths under `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/` are scratch folders on the owner's PC; the sources they name are being moved into this repository.

**Answer.** Straight GDScript is 19–30 times slower than JavaScript on this fight. Rewriting the hot loops, with identical results, brings that to about 8–12 times.

- **Retest (measured):** the predecessor's "about 24 times" holds in direction. In the same session, GDScript ran 19–27 times slower than Node on Windows and 29–39 times slower than Edge on the web.
- **Web figure (measured):** the web export takes 1.77–1.82 ms per step with 1 hero and 4.74–4.88 ms with 4 heroes.
- **Faster version (measured):** my rewrite "o4b" gives the same results (hashes dc0e2515 and 83f5cdbe). It takes 0.41–0.49 ms on Windows, 2.6–6.2 times faster than the plain version, and 0.62–0.78 ms on the web.
- **Real game (measured, in headless Edge):** a step costs 0.05–0.07 ms in a mid fight and 0.23–0.35 ms in the worst scene.
- **Projection (estimated):** a line-for-line port of the worst scene would take 5–13 ms of a 16.7 ms frame on Windows and 7–19 ms on the web. On the web it may miss 60 fps on this PC and would on a PC half as fast. With rewritten hot loops it would be about 2–4 ms on Windows and 3–7 ms on the web.

## 1. Rerun of the predecessor's benchmark (ms per fight step, 10,000 steps)

Speed on this PC drifted by about 40% between sessions, so compare only within a column. A1 means 1 hero, A4 means 4 heroes.

| program | earlier sessions (measured) | series 3, round 1 / round 2 (measured) | predecessor (cited) |
|---|---|---|---|
| Node JS, soa A1 | 0.075–0.086 | 0.062 / 0.058 | about 0.1 |
| Node JS, soa A4 | 0.108–0.170 | 0.110 / 0.105 | — |
| headless Edge JS, soa A1 | 0.067–0.079 | 0.061 / 0.061 | — |
| headless Edge JS, soa A4 | 0.151–0.173 | 0.131 / 0.122 | — |
| Windows release export, soa A1 | 1.07–1.72 | 1.216 / 1.088 | 2.46 |
| Windows release export, soa A4 | 3.02–4.77 | 2.956 / 2.874 | — |
| **Web release export in headless Edge, soa A1** | 2.35–2.43 (one run disturbed) / 1.66–1.74 | **1.820 / 1.765** | missing |
| **Web release export in headless Edge, soa A4** | 5.86–6.39 / 4.65–5.50 | **4.875 / 4.738** | missing |
| Object-based version (obj), A1, Windows / web | — | 3.17 / 3.19 and 4.73 / 4.80 | — |

All of these runs produced the correct hashes.

The web build downloads 31 MB, or 7.7 MB compressed with brotli (measured).

GDScript against JavaScript in the same session (measured):

| version | Windows vs Node | web vs Edge |
|---|---|---|
| packed arrays, 1 hero | 19–20× | 29–30× |
| packed arrays, 4 heroes | 27× | 37–40× |
| object-based version | 52× | 73–79× |

The editor program was only checked for matching hashes (n=3000). I did not time it in 2 rounds.

## 2. Real game, per phase (headless Edge, sampling profiler, 2 seeds averaged, measured)

| scene | ms per step | largest parts | geometry / damage rules / other logic / garbage collection |
|---|---|---|---|
| mid, hero 0 (125–173 foes) | 0.068 | push apart 43%, foe movement 26% | 66% / 0% / 27% / 7% |
| mid, hero 3 | 0.056 | push apart 42%, foe movement 28% | similar |
| mid with a bigger build, hero 0 | 0.054 | push apart 29%, foe movement 22%, shots 10% | 67% / 2% / 26% / 5% |
| **worst, hero 0** (about 215 foes, 4 weapons, master) | 0.350 (0.267 without the profiler) | shots 37%, drops 21%, push apart 19% | 52% / 31% / 15% / 2% |
| worst, hero 3 | 0.226 | push apart 27%, drops 22%, shots 21% | 54% / 27% / 17% / 2% |

How far the shares can be trusted:
- The profiler adds about 20% (measured: 0.350 against 0.267 ms).
- One sample covers 50 µs, so each phase share is only good to about ±3 percentage points (estimated).
- The bot's mid-fight builds are weak.
- In the worst scene the drop list keeps growing, to about 1,100 drops, which inflates the drops share.
- On the GDScript side, one timer pair costs 0.05–0.08 µs natively and 0.41–0.60 µs on the web (measured). Phase times were corrected for this.

## 3. Per-phase ratios, the twin benchmark, 1 hero (measured)

| phase | Windows GDScript vs Node | web GDScript vs Edge |
|---|---|---|
| pushing foes apart | about 13× | about 18–19× |
| shots: tight number scan | about 27× | about 40× |
| foe chase and contact | about 25× | — |
| drops and pickups | about 19× | about 26× |
| ageing effects | about 22× | about 35× |
| object-style logic (obj version) | about 52× | about 76× |

Single operations, ns each with the empty loop's cost removed (measured, Windows / web):

| operation | Windows | web |
|---|---|---|
| function call | 35–70 | 63–85 |
| field read through an Array of objects | 49–77 | 68–91 |
| Dictionary read | 22–26 | 30–43 |
| packed array read or write | 9–17 | 19–26 |
| while loop (cost on top of a for loop) | +7–10 | +16–20 |
| sqrt | 13–15 | 25–36 |
| distance hit test | 31–35 | 63–64 |

JavaScript does most of these in 0.1–1.7 ns.

## 4. Faster GDScript, same results (hashes kept in every run; ms, A1 / A4, measured)

| step | Windows | web | did it help |
|---|---|---|---|
| soa (start) | 1.09–1.22 / 2.87–3.13 | 1.66–1.82 / 4.65–4.88 | — |
| o1: arrays kept in typed local variables | 1.17–1.22 / 2.89–3.12 | 1.70–1.83 / 4.67 | **no**, within noise |
| o2: separation calls written out inline | 0.95–1.07 / 2.90–3.34 | 1.57–1.58 / 4.70 | small, about 5–10% at A1 only |
| o3: grid so shots test only nearby foes | 0.49–0.57 / 0.50–0.69 | 0.73–0.83 / 0.80–0.82 | **yes**, 2× at A1, 5–6× at A4 |
| o4a: for-range loops instead of while loops | 0.46–0.50 / 0.48 | 0.69–0.73 / 0.76–0.78 | small, about 5–10% |
| **o4b: master kept out of the push-apart grid** | **0.41–0.42 / 0.46–0.49** | **0.62–0.74 / 0.76–0.78** | yes on Windows, 10–15% at A1 |

- **What o4b leaves (measured, Windows A1):** foe movement 0.32–0.35, drops 0.05, shots 0.04–0.05, effects 0.02.
- **Fair comparison:** with the same shots grid in JavaScript (0.041–0.051 ms in Node), o4b is still about 8–9× slower with 1 hero and 11–12× with 4 heroes on Windows. On the web it is about 12–19× slower (estimated: this compares against Node, because I did not time the grid version in Edge).

## 5. Projection for the real fight in pure GDScript (ESTIMATE)

Method: each real phase time is multiplied by the ratio for its kind of work. The low end uses times without the profiler and the low ratios. The high end uses profiled times and the object-style ratio for logic.

The share of the frame assumes one fight step per 16.7 ms frame, with nothing else counted.

| scene | line-for-line, Windows | line-for-line, web | rewritten hot loops (8–12× / 12–19×), Windows | rewritten, web |
|---|---|---|---|---|
| mid fight | 0.7–2.0 ms (4–12%) | 1.0–2.9 ms (6–17%) | 0.35–0.8 ms | 0.5–1.3 ms |
| **worst, hero 0** | **5.3–12.7 ms (31–76%)** | **7.2–18.9 ms (43–113%)** | **2.1–4.2 ms (13–25%)** | **3.2–6.7 ms (19–40%)** |
| worst, hero 3 | 3.3–7.8 ms (20–47%) | 4.5–11.6 ms (27–70%) | 1.5–2.7 ms | 2.2–4.3 ms |

On a PC half as fast, double everything:
- Line-for-line worst scene: 62–152% of the frame on Windows and 86–226% on the web. It misses 60 fps.
- Rewritten worst scene: 26–50% on Windows and 38–80% on the web, before drawing.

## TRIP LOG (time Godot itself cost)

| what happened | cause | minutes |
|---|---|---|
| Behaviour of packed arrays held in local variables was unclear | The predecessor's note said they copy; a test showed they share data | 5 |
| Web phase timers were unreliable | On the web the timer costs about 10× native; it needed calibrating | 5 |
| Exports | Each takes 1–2 minutes (about 6 exports in all) | 10 |
| Runs that failed still looked successful | Godot exits with code 0 after script errors, so I checked the logs | 2 |
| Web test runner did not exit after "ALL BENCH DONE" | Probably the page or server keeping its connection open on close (not confirmed). It is in the runner tool rather than Godot, but it blocked the web runs | about 35 (20 in series 2, 15 in series 3, then a watcher stopped only my own runs) |

## Not measured

- The editor program timed over 2 rounds; only hash checks were done.
- The real game itself ported to GDScript: every real-game GDScript number above is a projection.
- The shots grid in JavaScript under Edge.
- Threads, and frame time with drawing included.
- Any PC other than this i7-13700KF.
- Heroes other than 0 and 3, and stages other than the default.
- The cleanup cost of Godot's reference counting, which is counted as zero in the low end.
- The disturbed web runs are marked above. Other agents were loading the PC throughout.

Everything is in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/speed-2/`:
- the faster versions are in `proj/fight_o4b.gd` and the changes behind them in `patches/`;
- the real-game profiler is in `real/realedge.cjs`, with the per-phase averages in `logs/real_agg.json`;
- the raw results are in `logs/s3_*.log`.
