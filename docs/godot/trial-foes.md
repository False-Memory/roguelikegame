# Godot trial, step 2: foes (17 Dec 2026)

Step 2 (foes) is finished, and every test passes as I hand it on: ALL SLICE TESTS PASSED, 19 of 19 GDScript tests. The project was healthy when I received it. Foes now spawn, chase the nearest hero, push each other apart through a grid, hurt heroes on contact and stop at 220. A hero standing still dies in exactly 12.05 s, as worked out by hand. One fight step with 220 foes took 1.43 to 2.46 ms (measured, 6 rounds of 3,000 steps). The main finding: Godot's built-in sin and cos round differently in the Windows program and the web build. That made the same fight come out differently on the two builds. I replaced them with my own exact versions, and now the editor program, the Windows build and the web build give the same result. The step took about 27 minutes, 13 of them lost to Godot.

## Report

ANSWER FIRST
Step 2 (foes) is finished. The project was healthy when I received it, and it passes every test as I hand it on (ALL SLICE TESTS PASSED, 19 of 19 GDScript tests). The step took about 27 minutes (17:24 to 17:51), of which about 13 were lost to Godot (trip log below).

The most important result is not about foes. Godot's built-in sin(), cos() and atan2() give different last bits in the Windows program and in the web build. Because of that, the fixed check fight came out differently on the two builds (desktop hash d6a13c0a..., web hash c4c069da...). The trace showed they already differed at step 0, where the opening foes are placed. I measured which maths functions differ: sin, cos and atan2 do; sqrt, + - * /, floor and fmod match bit for bit. The fix is a small sine/cosine written in plain arithmetic (sim/det_math.gd, class DetMath), and a test that fails if anyone calls the built-ins inside sim/. With that, the check hash is 018dd521... in the editor program, the Windows export and the web build. This matters for the online plan: a server-run or lockstep fight in Godot must avoid the built-in trigonometry, and only a cross-build comparison catches the problem, never the normal test run.

WHAT I BUILT (all in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/slice/)
- data/foes.json (new): bandit, scout and guard, taken unchanged from the coop content dump's runKinds, which matches game.js runKinds. It also holds about 27 rule numbers copied by hand from game.js; its "_about" line names the function each comes from:
  - runFoeCap 220 and runSpawnCap 160
  - the runDirector spawn interval and second-spawn phase-in
  - runPickKind with stageMods[0].mix
  - the spawn() edge margin of 45 and near share of 0.75, and the six opening bandits from start()
  - runRamp, the hero touch distance 14 and the hurt() safe time of 0.62
  - the far-despawn distance, and runSepCell 48, runSepMargin 12 and the 0.3 push
  The colours and heights are drawing placeholders, not from the game.
- data/heroes.json (changed): base hp 100 (from meta.js buildHero) and each hero's hp_bonus from metaHeroBase.
- sim/fight.gd (rewritten, about 115 lines to 517):
  - Foes live in packed arrays: foe_kind, x, y, px, py, r, speed, dmg, hp, gone.
  - New hero arrays: hp, max_hp, inv, fell_step.
  - The step order follows tick(): spawner, then heroes, then foes, then removal of gone foes.
  - Spawning: the ambient spawner, kind picking, the cap with removal of the farthest foe (runCull), the far despawn (runVanish) and the six opening bandits.
  - Foes chase the nearest standing hero; contact damage and hurt() with its 0.62 s safe time; heroes can fall.
  - Pushing apart goes through a wrapping 48-unit grid, with pushed foes moved to their new cell (runSepMove). The plain scan of runSeparateAll is kept behind sep_use_grid=false for comparison.
  - Everything new is in state_hash().
  - The fight still holds a list of heroes: foes chase the nearest one, and ambient spawns take turns between the standing heroes.
- New sim files:
  - sim/foe_def.gd (FoeDef) and sim/foe_rules.gd (FoeRules): typed holders for the data.
  - sim/det_math.gd (DetMath): exact sine and cosine.
  - sim/fight_data.gd loads foes.json; sim/fight_check.gd gained trace() and math_fingerprint(), printed with --check or ?check=1.
- view/foes_view.gd (FoesView) and main.tscn: a "Foes" node with three MultiMeshInstance3D children in the scene file (bandit, scout, guard), one draw call per kind with room for 220 each.
  - The bandit uses assets/foe_bandit.glb. It imported cleanly: 1 mesh, 1,270 triangles, no skeleton, already in world units.
  - Scout and guard are capsules in placeholder colours.
  - Foes face the hero they chase, and their positions are blended between steps.
- view/main.gd:
  - The on-screen line shows HP, the fight clock and the foe count.
  - When the hero falls the fight stops. Enter, Space or gamepad A starts a new one; demo mode restarts after 2 s.
- Tests:
  - tests/test_foes.gd (7 tests): kinds come from data; opening and spawning (including that all 3 kinds have appeared by 1:10); chasing the nearest hero, including switching after one falls; overlap after settling; the cap; time of death; repeatable hash with two heroes.
  - tests/test_determinism.gd (2 tests): DetMath is within 1e-10 of the built-ins, and sim/ uses no platform trigonometry.
  - tests/test_project.gd: checks the new scene nodes, and a new test that FoesView draws per kind without changing the fight.
- tools/bench_foes.gd: the step-time benchmark.
- AGENTS.md: updated with the foe rules, what is simplified, the measurements and three new traps.
- Builds made outside the project, in trial/slice-2/: web/ and win/ exports, and a screenshot at slice-2/shot-foes.png. It shows a crowd of bandit models, one scout capsule and the hero, with the line "HP 24/100 0:20 foes 31".

Size of the change:
- GDScript: about 1,090 lines added (new files 728; additions to fight.gd about 400; main.gd, fight_data.gd, fight_check.gd and test_project.gd about 160 together).
- Scenes: main.tscn about 30 lines (4 sub-resources, 4 nodes).
- Data: foes.json 37 lines, plus heroes.json edits.

MEASUREMENTS
- One fight step with exactly 220 foes and one walking hero, editor program, --headless, mean over 3,000 steps, 3 rounds, run twice (measured):
  - Grid: 1.43, 1.58, 1.44 ms, then 2.46, 1.61, 1.73 ms.
  - Plain scan (runSeparateAll) in the same sessions: 7.0, 6.5, 8.0 ms, then 6.7, 9.2, 12.9 ms.
  - The spread comes from other load on the PC. So the grid is about 4 to 7 times faster, and the fight uses about 10% of one core in the debug editor program. I did not measure release or web step time.
- Overlap (measured):
  - A heap of 150 foes with nobody to chase settles to a worst overlap of 0.12 units in 5 s.
  - Foes crowding a walking hero overlap by up to 48 to 53% of the distance that would keep them just touching (the plain scan: 64%).
  - Around a hero who stands still, the overlap is 60 to 90% with both methods. That comes from the game's own push rule, not from the grid.
- Time of death (measured, and matching the sum done by hand): one bandit spawned at 0:00 hits for 10 × 0.5 = 5, every 38 steps, so Lin Yue falls on step 723 (12.05 s) and Shen Wu on step 951. With the real spawner (seed 11), a standing Lin Yue falls at 17.17 s.
- Cross-build check hash (measured): 018dd521... in the editor program, the Windows export and the web build.
- Web start-up (measured, 2 runs in headless Edge): the gap between the first and second drawn frame grew to 9.3 s and 10.2 s, from 5.9 / 6.8 s in step 1. The cause is probably shader compiling for the new materials. Steady speed was 60 fps with 30 or more foes.

WHAT IS SIMPLIFIED (also listed in AGENTS.md)
- The grid visits nearby foes in grid order, not sorted back into list order, and does not fall back to the plain scan. Results are alike, not bit-identical to the game's own method.
- The archer share of spawns makes bandits.
- Left out: elites, events, the boss, ward, armour, second wind, stun, slow and knockback.
- The view size is fixed at 1250 × 703 world units, so a server can run the fight.

WHAT I DID NOT CHECK
- Step time in the release or web build, and the same measurement in the JavaScript game.
- Input with a real window.
- How the foes look from the camera beyond the one screenshot.
- Whether the bandit model's forward direction matches the game exactly. I assumed +X forward, from r3foes.js.

HOW IT COMPARED WITH THE JAVASCRIPT GAME
- Quicker in Godot:
  - Drawing many foes: a MultiMesh per kind was about 30 lines.
  - The glb loaded straight away.
  - Headless tests gave me exact numbers for death time and overlap quickly.
- Slower in Godot:
  - Strictly typed GDScript with parallel packed arrays is much longer than JavaScript objects. Every new per-foe value has to be added in four places (add, remove, compact, hash). The game's runMoveFoes plus the runSep functions are about 90 lines; my version is about 400.
  - The plain-scan comparison runs at 7 to 13 ms per step, so GDScript arithmetic loops are slow, and the grid is necessary, not optional.
- Fighting the tool:
  - The trigonometry difference between builds. The JS game never needed cross-build determinism, so the problem is new to the port.
  - The headless renderer silently drops MultiMesh data, so tests must check what would be written, not what the MultiMesh holds.

TRIP LOG: 4 items, about 13 minutes. They are listed in the trips field.

## Pass marks

| Mark | Result | Number |
|---|---|---|
| (1) project healthy as received | pass | Measured: tools/test.sh at 17:24 ended with ALL SLICE TESTS PASSED, 9/9 GDScript tests, main scene exit frames=300. |
| (2) every test passes at hand-on, including earlier steps' tests | pass | Measured: final tools/test.sh at 17:51 ended with ALL SLICE TESTS PASSED, 19/19 GDScript tests (the 9 from step 1 plus 10 new). The whole command now takes about 29 s (was 8 s). |
| (3) main scene runs 300 frames without a window, no error/warning lines from project code | pass | Measured: --quit-after 300 -- --demo printed SLICE main exit frames=300, and test.sh's log scan found 0 error or warning lines. I also ran 9,000 frames once: the hero fell twice (26.05 s, 25.43 s), the fight restarted by itself each time, and there were 0 errors. |
| (4) the step's additions work as described, shown by tests | pass | Measured by tests: (a) overlap after settling: a heap of 150 foes goes from a worst overlap of 46.3 units to 0.12 units in 5 s. (b) Cap: 300 forced spawns leave exactly 220 foes, with 80 removed; in a 150 s two-hero fight the most foes alive was 160. (c) A standing hero touched by one bandit falls on step 723 (12.05 s, Lin Yue) and on step 951 (Shen Wu). (d) Same seed and same commands give the same state hash with foes and two heroes. Also: foes chase the nearest standing hero, kinds and opening spawns come from data, one MultiMesh per kind, and no platform sin/cos/atan2 in sim/. The 220-foe step time is recorded in AGENTS.md. |

## Time lost to Godot itself

| What | Cause | Kind | Minutes |
|---|---|---|---|
| The check fight gave different hashes in the editor program (d6a13c0a...) and the web build (c4c069da...) once foes spawned at random angles. I traced it to the built-in sin, cos and atan2, then wrote DetMath and a guard test. | Godot's sin(), cos() and atan2() call the platform maths library, and the Windows and web builds round the last bit differently. The class reference does not warn about this. sqrt and + - * / match. | other | 8 |
| A test read back MultiMesh instance positions and got the identity at the origin for every foe. | In --headless mode the dummy renderer keeps no MultiMesh instance data: get_instance_transform() returns the identity and the buffer is empty. Only instance_count and visible_instance_count survive. | no-window limit | 3 |
| A test message using %.3e raised 'String formatting error: unsupported format character'. | GDScript's % string formatting has no %e (scientific notation). I assumed C or Python behaviour. | other | 1 |
| A throwaway probe script failed to parse because of an integer division. | The project turns integer_division warnings into errors (documented in AGENTS.md). This was my slip, not a Godot fault, but the rule cost a rerun. | typing | 1 |
