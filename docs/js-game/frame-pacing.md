# Frame rate limiter and cold start: state of the work

This page has two parts: a summary by the lead, written after two independent reviews (18 December 2026), and the
report of the agent that finished the work, kept as written.

## Summary (lead, 18 December 2026)

### What the change is

- **A frame rate limiter** (`r3core.js`: `r3PaceGate`, `r3PaceDone`, `r3PaceClock`). The game measures the display's
  refresh rate and draws on every Nth refresh, so frames are evenly spaced. Settings gained two rows, "Frame rate"
  (Auto, Display, or a fixed rate that divides the display rate) and "Show frame rate" (`hud.js`, `w8.css`). The
  choice is stored in `mistbound.gfx.v1`.
- **The quality governor was reworked** (`r3GovTick`) so that it also works under a cap: it lowers the 3D quality
  level when frames miss their slot and raises it again when there is room.
- **A smoother start of a run.** The 3D warm-up (`r3WarmWait`) now works in small slices, one per frame, and the
  lobby keeps its WebGL context between runs (`r3lobby.js`). The longest frame at the start of a run dropped from
  300–420 ms to 100–137 ms (measured, noisy). The price: the run starts 0.1–0.5 s later.
- **Less garbage per fight step** (`game.js`, `arts.js`): lists are filtered in place, and the foes' push-apart
  uses a grid (`runSeparate`, `runSep*`) instead of comparing every pair.
- 3D animation code reads one clock per frame (`r3PaceClock`) instead of calling `performance.now()` itself.

### Does the fight still play the same? Yes (measured)

A reviewer who did not write the change recorded 315 fights on the old and the new code: 126 plain, 42 with every
foe, shot, zone and weapon field hashed, 63 that continue into the Ascent, 84 with Vows. All 315 are byte-identical.
A stress test of the grid against the plain scan (120 crowded worlds) found 0 differences.

**A rule for anyone changing `runMoveFoes`:** the grid is exact only while (1) nothing called inside `runMoveFoes`
moves another foe's `x` or `y` (AI moves only its own foe; knock-back only changes `kx`/`ky`), and (2) every splice
of `foes` does `runSep.cuts++`. Each foe carries two bookkeeping fields, `sepN` and `sepK`. The rules never read
them; tools that hash whole foe objects must leave them out.

### Known limits, found by the review

| | What happens | State |
|---|---|---|
| Display change | If the monitor or its refresh rate changes during a session while frames are heavy, the old rate stays until the page is reloaded. The readout and the offered rates are then wrong; going from 240 or 144 Hz to 50 Hz also drops 3D quality to its lowest level. | open. A fix that measures the rate again during play was tried by the checker and not taken: the limiter's drift check then failed more often (4 of 10 runs against 1 of 8, measured), and a change from 240 to 60 Hz was still not noticed. |
| CPU-only load | Under load that only costs processor time, the governor lowers 3D quality although that cannot help, and needs about 25–30 s to climb back. The game itself has no such load today (the fight costs under 0.4 ms a step). | open, by design for now |
| Start of a run on 60 Hz | About 0.3–0.5 s slower than before (measured, noisy), because the warm-up slices are per frame. | open |
| Settings click | If the measured display rate changed while the settings panel was open, a "Frame rate" button could set a different rate than its label (reproduced: pressing "30" set 120). | fixed 19 December 2026: an open "Frame rate" row is drawn again when the measured rate changes (`r3PaceMeasure` calls `hudSetRefresh`), a button sets the rate it shows wherever that rate is in the list now, and a press on a rate that is no longer offered sets nothing and draws the row again (`hud.js` `hudSetClick`, `hudSetSync`; checked by the `settings` suite). Left: a press that is held down at the very moment the rate changes is lost (nothing is set, measured with a mouse); press again. |
| 48 and 72 Hz displays | These rates lie on the edge of the 4% the game allows around 50 and 75 Hz, so the measured rate went back and forth between the two (53 changes in 300 measurements of a 72 Hz display with 0.2% jitter, simulated through the game's own measuring). | fixed 19 December 2026: the nearest common rate is taken, and 48 and 72 are in the list (`r3PaceSnap`; checked by the `settings` suite). Not seen on a real 48 or 72 Hz display. |
| Effects on a slow PC | Attack effects followed only the quality setting, so they kept full detail when the game had lowered quality by itself. | fixed 19 December 2026: from automatic level 4 they draw what Low draws, and they are back at the detail of the setting when the level is back at 2 (`r3artfx.js` `r3vDetail`; 18,540 → 12,810 vertices for three heavy effects, measured). At levels 1 to 3 on the way down they keep the detail of the setting. The few effects that ignore Low altogether still do (F1 in `docs/reviews/2026-12-19-cloud-saves-models-deploy.md`). |
| Wait before trying higher quality | A step up in quality that did not hold doubles the wait before the next try, up to 120 s. The longer wait carried over into every later run of the session, so a computer that was slow only late in one run stayed at low quality long into the next. | fixed 19 December 2026: each run starts with the short wait of 10 s (`r3Begin`). The price on a computer that is always too slow for the next level: every run repeats the early tries (about 12, 36 and 80 s into the run at 60 Hz, about 5, 29 and 73 s under Auto on a 120 Hz display, each 2 to 3 s of slower frames), where before only the first run of a session did. Simulated with the game's own governor code and made-up frame times, not measured. |
| Quality level swinging | When the load of a fight swings, the automatic level can go up in a calm spell and down again in the next heavy wave, again and again (every 20 to 40 s in a simulation with made-up frame times; not measured). The doubling wait does not stop it: it counts only a step down within 4 s of the step up. A swing across levels 3 and 4 switches anti-aliasing each time; the detail of attack effects does not switch with it (see "Effects on a slow PC"). The price of that: because effects stay thin at level 3 on the way up, level 3 can hold only thanks to the thin effects, and the step to level 2 then brings back full effects and sharper drawing together, so for some loads the level goes 2, 4, 3, 2 instead of 3, 4, 3. Over 540 made-up load patterns the game with these fixes had 26% fewer slow frames in total than before them, but more than 5% more in 112 of the patterns and fewer in 219 (simulated by the checker, not measured). | open |
| Three textures | The mountain, kasaya and feather textures differ from before by a few colour levels at edges (they are now drawn on the CPU). Cosmetic. | accepted |

### The timing tools

`tests/perf/` holds `pace.cjs`, `gate.cjs` and `hitch.cjs`. They depend on the display and on a quiet PC. The check
"fight 22 ms: settled again after the load" in `pace.cjs` fails when the governor is still climbing back when the
test window ends; both reviewers judged that a fault of the test, not of the game.

## The finishing agent's report (17 December 2026)

> Kept as written. Paths under `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/` are scratch folders on the
> owner's PC; the tools they name are now in `tests/perf/`. Its list of changed files further down leaves out
> `game.js`, which also changed (see the summary above).

**perf2-finish report**

The 15 pace failures did not come from a broken limiter. The 13 unit "drift" failures came from the fix agent's intended late-frame change, so the test expectation was out of date and I updated it in `pacer/pace.cjs`. The 2 flow failures came from the test machine: headless Edge was running at 60 Hz during that run, and the flow checks had 240 Hz values hard-coded. I made those checks depend on the measured refresh rate. I did not change any game file; the fix agent's game edits were already correct.

- **Full suite:** passed, with no reruns needed.
- **Pace checks:** 1 failure is left, "fight 22 ms: settled again after the load". It fails the same way on the code from before the fix agent's edits, so it is not new.
- **Same results:** `eq` showed diff 0, and the 18 reviewer bot runs are now identical to the old code.
- **Cold start:** it removed the long frames but did not make the start faster. Click to play is about 0.1–0.3 s slower than HEAD.

The GPU was 70–99% busy from other programs during every timing run, so the timing numbers are noisy. The counts and the mocked-clock checks are exact.

### Findings

| Finding | State | Evidence |
|---|---|---|
| gov-blind-under-cap | Fixed | `sim4` (current code), 240 Hz Auto, work 18/20/22 ms: 59.7 fps, governor ends at 1/3/4. Display gives the same. Before: 49.3 / 48.5 / 48.7 fps, governor 0. |
| hz-follows-framerate | Partly fixed | `sim5`, 240 Hz, GPU 7/10/13 ms: the rate stays at 240 in Auto, 60 and Display (before: 120/80/66, which switched the limiter off). The lobby's own draw now reports its cost (`r3PaceCost`). Still open: the reviewer's synthetic `real.cjs` (another rAF callback that busy-waits 22 ms) still reads "41 Hz" and recovers about 1 s after the busy loop stops. Old and new code behave the same here. The game has no such loop: besides the lobby, `requestAnimationFrame` is only used by hudWarm (one-time) and sound.js. Rejecting such readings would also block real odd rates like 200 Hz, so I left it. |
| coldstart-not-reproduced | Measured, no edits | See the cold-start section below. |
| prof-unpinned | Fixed | `perf-lead/prof.cjs` and `ab.cjs` now set `r3PacePin = 0` before loading (seen in the diff). |
| gov-steady-heuristic | Fixed | `sim4`, 60 Hz, work 20/22/26 ms: 58.7–59.2 fps, governor ends at 3/4/6 (before: 30 fps, governor 0). |
| gov-stale-in-2d | Fixed for 2D | `r3PaceAuto` ignores the governor level when 3D is off (`r3On` is false in 2D; set in r3Begin/r3End). Left on purpose: a new 3D run starts at the previous run's governor level. It is the same machine, so that is adaptive state, not a fault. |
| drop-catchup | Fixed | `sim2` with dropped callbacks: short intervals are 0 at every rate (before: 18–19 short against 18–19 long). The updated unit test catches the old catch-up (13 FAILs, short 1, on the old code). |
| cap-maps-below-60 | Fixed | `sim`: a saved 60 now gives 82 fps on 165 Hz and 72 on 144 Hz; 55 gives 72 on 144 Hz. Every offered rate still maps to itself. |
| jitter-misread | Fixed | `sim2` Display with ±0.75 ms jitter reads 240 and 360 Hz correctly. The 360 Hz case is still 99.5% even, which is the jitter itself. |
| own-clock-left | Fixed | `r3kit.js` eye blink now uses `r3PaceClock()`. |
| zones-live-index | Fixed | Reviewer's `m.cjs zdemo`: old and new both step all 34 original zones and not the new one. Bot h5t5s2 is byte-identical to the old code (WON, t 204, kills 1787, lives 3). All 18 runs in `rev-same/bots.json` are identical to the old code. |
| smoke-flake | Not reproduced | smoke passed in `all.cjs` (ALL CHECKS PASSED, 50 s). |
| saves-suite | Not reproduced | saves passed in `all.cjs` (ALL SAVE CHECKS PASSED). |

### The failing pace checks

**13 unit "drift N ms" checks (one per capped rate).**
- **Cause:** the fix agent's intended change for drop-catchup. A frame that arrives one or more whole refreshes late now moves the slot onto its own refresh, instead of catching up with a short interval. So after the injected 2-refresh stall, the frame grid shifts by whole refreshes. The old check measured drift against the first frame's grid, which assumed catch-up.
- **Proof:** the old test passes on the pre-fix code and fails on the new code (14 FAIL lines).
- **What I changed:** the drift grid now restarts at a late frame. I added a check that each late interval is a whole number of refreshes (`lateOff < 1 ms`). I removed the exemption for a short interval after a late frame, so that check is now stricter.
- **Result:** the updated test passes on the new code, and on the old code it fails all 13 capped rows with "short 1". It still checks what it should: no short interval, even spacing, and no drift between late frames.

**2 flow checks (readout "cap 60" and pause row "Auto,Display (60),30").**
- **Cause:** the machine, not the code. In that run the "real" section showed a 16.67 ms target at every cap, so rAF was at 60 Hz. On 60 Hz, a saved 80 correctly maps to 60, and the row correctly offers only 30.
- **Now:** the display is back at 240 Hz (WMI reports 240; headless rAF median 4.2 ms), and both checks pass unchanged.
- **What I changed:** the flow check reads `r3Pace.hz` and uses a table of expected values for 240/165/144/120/60 Hz, which reproduces the old 240 Hz expectations exactly. It prints the rate it used.

**Not one of the 15: "fight 22 ms: settled again after the load".** This check fails the same way on the pre-fix code under the same load, and in the pacer agent's own earlier runs (`pacer/pace-final.txt`, `pace-rerun.txt`). The governor raises quality back one level about every 4 s after the load ends, and the test window is too short to see it settle. With the new floor rule it goes deeper (level 7 against 4–5), so recovery takes longer. That matches Display mode, which also counts the 20.8 ms intervals of a 22 ms load as slow. I left the check unchanged.

### Cold start

All pairs were run alternately, with a fresh browser profile each run. "Old" is the reviewer's HEAD snapshot `rev-pace/head` (before the pacer and cold-start work). GPU load from other programs was 74–96%.

| | Old (HEAD) | New |
|---|---|---|
| 3D click to play (rs.cjs, default settings, 4 pairs) | 1593 / 1614 / 1547 / 1484 ms | 1905 / 1718 / 1718 / 1658 ms |
| 3D longest frame from click to play | 383 / 417 / 371 / 304 ms | 113 / 108 / 113 / 100 ms |
| 3D cs.cjs, 2 pairs: click to play | 1548 / 1727 ms | 1888 / 1695 ms |
| 3D cs.cjs: worst click frame | 263 / 339 ms | 105 / 100 ms |
| 3D cs.cjs: worst frame under the veil | 260 / 294 ms | 137 / 122 ms |
| 3D results-screen frame | 211 / 219 ms | none over 30 ms |
| 3D reload to first lobby frame | 454 / 451 ms | 524 / 556 ms |
| 2D click to play (3 pairs) | 200 / 213 / 159 ms | 171 / 205 / 214 ms |
| 2D click frame | 138 / 133 / 100 ms | 113 / 125 / 108 ms |

What the cold-start change bought:
- In 3D, the worst frame from Begin to play drops from 300–420 ms to 100–137 ms, and the stall at the results screen is gone.
- Click to play is not faster; it is about 0.1–0.3 s slower.
- 2D is unchanged within noise.
- The first-load lobby freeze of about 2.3 s is in both versions.
- Reload to the first lobby frame is about 70–100 ms slower in these runs.
- The report's 1.45–1.52 s and under-100 ms numbers were not reproduced under this load.

### Verification output
- `node all.cjs`: all 18 suites PASS, including saves (97 s), fullcheck (285 s), weapons3d (380 s) and smoke (50 s). Last line: `ALL SUITES PASSED`.
- `node pacer/pace.cjs` (GPU 88% before and after): unit all ok; real all ok; auto all ok; flow all ok (`readout "80 fps · worst 17 ms · cap 80"`, `pause row Auto,Display (240),120,80,60`). Ends with `1 PACE CHECKS FAILED: fight 22 ms: settled again after the load (no oscillation in the last 5 s)`. The same check fails on the pre-fix code (`perf2-finish/fight-orig.txt`).
- `node gate.cjs gate-b.json` (GPU 45–99% per scene, 70% after): no frame over 33 ms in any scene; the most over 20 ms is 0.01 (boss s2 1440p). For example, crowd s0 1080p: 228.65 fps, p95 4.3, max 70.9; boss s2 1440p: 99.27 fps, p95 16.6, max 25. All boss scenes print `NOT-OK state=over`, the same as the earlier `gate1.json`, so that is not new.
- `stalls/hitch.cjs 1920x1080 120 3d` (GPU 80–82%): every gap over 30 ms falls between the click (4147) and running (6331), under the veil, the largest 121.8 ms. Nothing over 30 ms at level-up, pick, pause or resume. Last line: `stats {"warm":1535,"gov":0,"fps":221.7} errors []`.
- `stalls/hitch.cjs 1920x1080 120 2d` (GPU 82–83%): one gap of 95.7 ms on the click frame, nothing after. Last line: `stats {"gov":0,"fps":0} errors []`.
- `node simloops/meas.cjs eq 3000 777`: `eq ticks 3000 max |foe x,y,hp,kx,ky| diff 0 first mismatch none`. With the zone fix there is no difference left to explain, and `simloops/A.html` loads the `simloops/orig/` copies, the same reference the task asked for.

### Files I changed
- `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/pacer/pace.cjs`:
  - the unit drift check now restarts its grid at a late frame, with the new whole-refresh check and the stricter short check;
  - the flow check's readout and pause-row expectations follow the measured display rate;
  - it accepts an optional `PAGE` setting so it can run against another copy of the game.
  - The pre-edit copy is `perf2-finish/pace.before.cjs`.
- No game files. The fix agent's edits to `r3core.js`, `r3lobby.js`, `r3kit.js`, `hall.js` and `arts.js` stay as they are; all pass `node --check`.
- My scratch files are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/perf2-finish/`:
  - `origproj/` is a copy of the game with the fix agent's originals swapped in;
  - `cs-game.cjs` and `real-orig.cjs` are copies of `cs.cjs` and `real.cjs` that can load another copy of the game;
  - `simorig/` holds the simulations, pointable at another `r3core.js`;
  - the rest are output files.

### What I did not check
- The 60 Hz branch of the new flow expectations. The display was at 240 Hz the whole time, so only the 240 Hz entry actually ran.
- Real 120, 144 or 165 Hz hardware; those rest on the simulations.
- A quiet GPU for any timing. The cold-start numbers were all taken under 74–96% load from other programs.
- Separately, the simulations show the display rate is not re-measured when a 240 Hz monitor drops to 60 Hz while every refresh renders. Old and new code behave the same, and the frames stay evenly spaced.
- Cinematic and telegraph timing, the Summit panel, and the 2D/3D switch in the pause menu.
