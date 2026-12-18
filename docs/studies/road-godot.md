**The Godot road (label road-godot)**

## Answer

If the game moves to Godot, use **shape A**: everything in GDScript. One copy of the fight and account rules runs in the web build, in the desktop build and in a headless Godot server. Nakama stores accounts, friends, guilds, leaderboards and events, so none of those are written by hand.

**When:** the port should start straight after the trial week passes. That is after save stage 1 and the performance round land, but **before** any more single-player features are added in JavaScript. The single-player fundamentals then get finished in Godot, not in JavaScript.

- Every hero, weapon or system added in JavaScript before the port has to be translated again.
- The port is the one chance to write the fight for several heroes, a fixed tick, seeded randomness and commands as input from the first line.
- Waiting does not make the port cheaper. It only makes it bigger.

The price is plain: **no new content for players for about 12 to 20 agent waves [guessed]** while the port runs.

**The one fact that could sink this road is speed.** It must be measured in the first two days of the trial:
- Today's JavaScript fight takes about 0.36 ms per tick at 220 foes [measured by the performance round].
- Typed GDScript in 4.8 runs about 24 ns per simple loop pass ([godot-plus #13](https://github.com/garrettlabs/godot-plus/issues/13)) [cited]. A JIT is 6 to 100 times faster than that ([libriscv](https://libriscv.no/blog/introducing-godot-sandbox/), [PR #70838](https://github.com/godotengine/godot/pull/70838)) [cited].
- A straight translation would therefore take about **3.6 to 11 ms per tick native, and 1.5 times that on the web** [guessed]. That is too slow for one hero in a browser at 60 Hz, and it would make a 4-player server mission cost about one CPU core.
- **How the Godot road deals with it:** store foes, shots and drops in packed arrays with a grid, not as objects. If that is still too slow, move the three hot loops (the grid, foes pushing apart, shots hitting foes) into one small C++ module of about 1,000 to 2,000 lines that rarely changes. The rules stay in GDScript.
- If even that fails the pass marks below, the port should stop.

**What this road takes off the co-op bill:** writing the fight for several heroes from the start removes perhaps **half to two thirds** of the "several heroes" rework. FACTS 1 sized that rework at 2,000 to 3,500 lines touched on the JavaScript road [guessed].

What it does **not** remove:
- the network code (batched snapshots, smoothing, prediction, reconnecting);
- the design work (choices that don't stop the fight, reviving, scaling for more players);
- the social back end.

Those cost the same on either road.

Labels: [m] measured, [c] cited, [g] guessed. Nothing was run in Godot. No game files were changed. My scratch folder `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/road-godot/` is empty.

---

## 1. Facts against the port, each stated once, and how this road handles it

| Fact | Size | How the Godot road deals with it |
|---|---|---|
| GDScript is far slower than V8 | 10 to 30 times on loops [g from cited figures] | Packed arrays with a grid. A small C++ module as the fallback (needs cross-origin isolation headers on the web [c, FACTS 2]; our own server can send them). Pass or fail on trial days 1 and 2. |
| Server cost per co-op mission | about 2 to 10 times Node's [g] | At small scale this is still cheap: about 25 missions at once, roughly €60 to 120 a month at the GDScript worst case [g]. It scales linearly, so watch it. |
| The port itself | 41k to 64k lines, 12 to 19 waves, from plan-port [g]. Add 5 to 10% for the multi-hero design [g]. | The trial week and a vertical slice gate come before any commitment. |
| Web download | 0.95 MB today [m, earlier report] against about 10 to 15 MB [c/g] | Accepted. A loading screen, and caching after the first visit. |
| Play from file://, the Classic 2D view, the browser save file | all lost | Online hosting is the plan anyway. The 2D view is dropped. |
| Same results on every machine | Godot's `sin`, `cos`, `atan2` and `pow` call each platform's C library, so web and native builds can differ ([gridline #3](https://github.com/artsaraiva/gridline/issues/3), [kanama PR #331](https://github.com/falcon4ever/kanama/pull/331)) [c] | The fight uses its own trig written with basic arithmetic only (tables or polynomials), plus Godot's seedable RNG or our own. Checked on trial day 3. |
| Tests | about 0% of today's 2,500 test lines carry over as code [g, plan-port] | Fixtures and check lists carry over. The JavaScript game becomes the reference: its Node harness (`fight.cjs`) produces the target balance curves. |
| Agents in Godot | Broken scene ids, Godot exit codes that can't be trusted, old Godot 3 syntax [c, earlier reports] | Thin scenes, plus one `tools/check` that searches the log. Counted on trial day 1. |

## 2. The three shapes

- **(A) Everything in GDScript. Chosen.** One copy of the rules. Single player works offline, because the client has the full rules. The server is the same code run headless. The cost is speed (above), and every rule has to be translated once.
- **(B) Godot draws, the JavaScript rules run on Node.** One copy of the rules, and it is fast. But offline single player is the problem: you would need a server running at all times, or a JavaScript engine inside Godot. The web build could call the page's own V8 through JavaScriptBridge. The desktop build would need something like [godot-quickjs](https://github.com/sttts/godot-quickjs) [c], an interpreter about as slow as GDScript [g].
  - Every new weapon would also be written twice: the rule in JavaScript, the look in Godot, joined by a hand-kept message format.
  - **Rejected:** it gives the owner two engines to maintain forever.
- **(C) Client first, rules in both languages for a while.** This is plan-port's choice. The verdict's critique #6 applies: the rules are written twice with no fixed end, and every balance change is made twice.
  - **Rejected,** with one exception. During stage 2 below, the save import may run once through today's `metaRestore` in Node as a cross-check.

## 3. When, and what happens to the JavaScript game meanwhile

**Now (this week):** finish save stage 1 and the performance round. Then freeze the JavaScript game for new content.

**Still worth doing in JavaScript, because it feeds the port:**
- **Save stage 1's format** (a version number plus upgrade steps). It becomes the import format.
- **20 or more real save fixtures**, kept forever.
- **50 seeded bot runs** from `coop/sim/fight.cjs`, with per-weapon damage and kill rates, as the balance target.
- **String ids** for heroes and stages (FACTS 4 section F).

**During the port:** the JavaScript game stays playable and gets bug fixes only.

**At switch-over:** players upload their save file or save code once. The server upgrades it and keeps it. The server's minimum-version gate then turns old clients away.

The repo is private and the players are, as far as I can tell, the owner and friends, so the freeze costs little in players [g].

**Why not "finish single player in JavaScript first":** the remaining single-player work is mostly new content and systems. Each piece would then be built twice. And the fight would have to be reshaped for several heroes, a fixed tick and seeds in JavaScript, and then again in Godot.

**Why not "port now, before the trial":** the speed and look risks above are unmeasured. A week of measurement is cheap insurance.

## 4. After the port: how a new hero, boss or effect is made, by whom, and whether that is easier

This is the critique's biggest gap. The new-content recipe has to be written down and tested in the trial (experiment 6).

| Piece | File | Made by | Owner can… |
|---|---|---|---|
| Hero stats, talents, weapon id | `data/heroes/<id>.tres` (a HeroDef resource) | agent | change numbers and colours in the Inspector |
| Hero model | `view/heroes/<id>_build.gd`, a `@tool` script that builds the mesh in code, as today, with SurfaceTool | agent | **see the model in the editor without running the game**: `@tool` scripts run in the editor ([forum](https://forum.godotengine.org/t/procedural-mesh-preview-in-3dview/123484), [script-mesh](https://github.com/matjlars/script-mesh)) [c]. Sliders for proportions and colours rebuild it live. |
| Hero motion | `view/heroes/<id>_pose.gd` (today's `pose()` logic, driving Skeleton3D) | agent | scrub through it in a Gallery scene |
| Weapon or boss rule | `core/weapons/<id>.gd` or `core/bosses/<id>.gd`, pure code with no nodes, taking `hero` as an argument | agent | numbers in `data/weapons/<id>.tres` |
| Effect look | `view/fx/<id>.gd` plus an optional `.gdshader`, reacting to fight events | agent | tweak shader settings in the Inspector |
| Test | `tests/test_<id>.gd`: a seeded 60-second run checked against a target band | agent | nothing |

One trap: a `@tool` script must not save the generated mesh into the scene file [c, same forum thread]. The recipe uses a mesh that is built, not saved, plus the check script.

**Is it easier than today?**
- **For agents:** about the same amount of code. A hero is still built in code. Agents may be somewhat slower until the toolchain proves reliable.
- **For the owner:** yes, a real but modest gain. He can see the model, motion and effect in the editor, slide numbers and colours, and use the profiler.
- **New doors:** Godot imports `.glb` natively, so bought or Blender-made models become possible later. Neither road needs them.

I would not promise more than that.

## 5. The fight in Godot: its shape from the first line

**`core/sim/`: no nodes at all (`RefCounted` classes), fixed step of 1/60 s.**
- **`Sim.step(cmds: Array[Cmd])`:** one command per hero per tick: move as two quantised bytes, dash, and pick a card. Nothing else feeds the fight.
- **Foes in packed arrays, one array per field** (sized for up to about 320 foes, so four players fit):
  - `fx, fy, fvx, fvy, fhp, fmax, fstun, fslow`: PackedFloat64Array. GDScript floats are 64-bit, so the maths matches.
  - `fkind, fflags, fid, fseed, ftarget`: PackedInt32Array.
  - Removing a foe swaps the last one into its slot. Ids are stable and only ever count up.
- **Shots (at least 512) and drops (380 or more)** are laid out the same way. Each shot carries an owner hero index.
- **Grid:** a counting sort into cells every tick (`cell_start`, `cell_items`). It is used for foes pushing apart, shot hits, pickups and the "nearest hero" lookup.
- **Heroes:** `Array[HeroState]`. There are at most 4, so ordinary objects are fine. Each hero has its own weapon state (today's `artRun`), XP or a share of team XP, its own queue of card choices, down and revive timers, and its own loot record.
- **Randomness:** one fight stream seeded per run, kept separate from a cosmetic stream used by the view. Trig comes from `core/detmath.gd`. There is no screen size `W`/`H` in the rules: a fixed logical area per hero.
- **Output:** a per-tick list of fight events (hit, kill, spawn, drop, level-up and so on). This replaces `announce`, `toast` and `gameEmit`. Effects never live in the fight.
- **Single player** runs the same `Sim` with one hero. The pause is a choice flag local to that player. In co-op the fight does not stop for one player.

**What is a node (`view/`, reads the fight and never writes to it):**
- one MultiMeshInstance3D per foe kind, with limb motion in a vertex shader reading a data texture;
- one MultiMesh per shot family and one for drops;
- heroes and bosses as real scenes (Skeleton3D);
- pooled effect meshes and CPUParticles3D, driven by events;
- the camera, Control screens for the interface, and audio.

That comes to roughly 30 to 60 nodes in play instead of about 1,000 [g].

**What this removes from the co-op bill [g]:**
- Per-hero weapon state, targeting the nearest of several heroes, spawning around a group, shot ownership and per-hero loot cost about 5 to 10% extra on the fight port, instead of a later rework of 2,000 to 3,500 lines.
- Still left for later: card choices that don't stop the fight, revive rules and scaling for more players (design plus about 1,000 to 2,000 lines), and the network layer (about 2,000 to 4,000 lines).

## 6. Trial week: can start the day the owner agrees to the download

Setup (half a day): Godot 4.8 standard (not .NET), export templates, check the SHA-512 checksum, unzip to one folder. Everything runs `--headless` or as a web build in headless Edge through the existing Playwright set-up, so no window opens. The one exception is experiment 4's native frame log, which needs a window and must be scheduled with the owner.

| # | Experiment | Pass | Fail means |
|---|---|---|---|
| 1 | **Toolchain:** command-line import, run a script, GUT tests, web export, serve on localhost, load in headless Edge. Then 10 agent hand-offs that each change scenes or scripts. | Everything runs from the command line with no window. `tools/check` catches 100% of planted errors. At most 1 in 10 hand-offs needs a fix for broken scene ids or Godot 3 syntax. | Agents cannot run this road. Stop. |
| 2 | **Fight speed:** port the foe movement, foes pushing apart, shots hitting foes, pickups and one weapon (about 800 to 1,200 lines) in the layout of section 5. Same loop in Node. Run 10,000 ticks at 220 foes, 300 shots, 1 and 4 heroes. | Projected full tick (Godot time for this piece × full JS tick ÷ JS time for this piece): **web, 1 hero, mean ≤ 3 ms and p95 ≤ 5 ms; native, 4 heroes, mean ≤ 4 ms.** | If between 1× and 2× the limits, build the C++ module and re-test. If C++ is still over, stop. |
| 3 | **Same results everywhere:** the seeded loop from experiment 2 on native Windows and on the web build, plus Linux if WSL is already present (otherwise on the first server). Hash the state every 60 ticks. | Identical for 10,000 ticks using our own trig. (Also record whether built-in `sin` differs: expected yes.) | Server replay checks are limited to flagging, not banning. Co-op still works with snapshots. Not fatal. |
| 4 | **Look and frame time:** 220 foes in MultiMesh with shader limbs, 300 shots, 400 pooled effects, Lin Yue with toon, rim and ink shaders. | Web p95 frame time no worse than today's game in the same scene (the gate.cjs method). No first-use stall over 30 ms after warm-up. At most 15 MB Brotli. Cold start at most 5 s on localhost. The owner judges 3 side-by-side shots "same or better". | If the look fails, timebox two more days, then stop. |
| 5 | **Network loop:** headless Godot server, 4 clients (2 web builds in headless Edge, 2 native headless), WebSocket, hand-packed snapshots at 20 Hz, with a delay and drop shim (100 ms, 2%). | At most 40 KB/s per client. Zero "Buffer payload full" errors. Server at most 25% of a core per mission at 4 heroes. No client stall over 250 ms. | Above 1 core per mission: re-cost stage 5 before going on. |
| 6 | **New-content recipe:** an agent follows section 4 to add a new foe kind and a new weapon. The owner opens the editor, sees the model and changes a number and a colour. | Each done in 1 agent session. The owner manages without help. | The critique's gap stands. Stop or rethink. |
| 7 | **Save import:** the 20 fixtures go through the GDScript copy of judge.md's upgrade steps, compared with the JavaScript `metaRestore`. | 20 out of 20 equal, field by field. | Fix the code. Not fatal. |

**Go** only if experiments 1, 2, 4 and 6 pass.

## 7. The road in stages

**Stage 0: trial week** (above). About 3,000 to 4,000 lines; the fight pieces are kept [g]. Costs nothing to run. The earliest test that shows the road is wrong: experiment 2 or experiment 6.

**Stage 1: single-player game in Godot, ready for a server (the fundamentals).**
- **The player gets:** the whole game (7 heroes, 6 stages, Ascent, gear, tree, ranks, vows, bounties) on the web and as a Windows program. It works offline. Saves are versioned and stored locally.
- **Built:**
  - `core/`: the fight, plus account rules as named actions, ported from judge.md stages 1 to 3.
  - `data/`: Resource files, converted from data.js by a script, not by hand.
  - `view/`, the interface and the check tools.
- **Reused:** all designs and numbers; data tables through the converter; baked sounds and models as references; the save format and fixtures; judge.md's action names and `runSum` shape; the JavaScript bot curves as the balance target.
- **Size:** 45,000 to 70,000 GDScript lines, 13 to 21 waves [g, plan-port plus the multi-hero design].
- **Running cost:** static hosting only. Free or a few € a month [g].
- **Main risk:** matching the look, and agent reliability over many waves.
- **Earliest wrong-road test:** the vertical slice (hero 0, stage 1, 5 weapons including one union, the master, results) misses experiment 4's numbers, or more than 1 in 5 hand-offs needs fixing.

**Stage 2: online account and switch-over.**
- **The player gets:** sign-in, a cloud save on every device, the one-time import, and old versions blocked.
- **Built:**
  - Nakama, self-hosted with Postgres, for sign-in, storage and the version gate.
  - A headless Godot "rules worker" that runs the named actions and the run bank. Nakama calls it from server to server, so there is one copy of the rules.
  - Run tickets plus `runSum` caps (judge.md stage 4).
  - Then the JavaScript game is switched off.
- **Size:** 3,000 to 6,000 lines plus configuration, 2 to 3 waves [g].
- **Running cost:** about €6 to 15 a month (Hetzner CX23/33 [c, FACTS 4]).
- **Main risk:** Godot is not built to be a request server. The Nakama-plus-worker link is unproven.
- **Earliest test:** the worker handles 200 actions a second with p95 at most 20 ms and restarts cleanly after being killed.

**Stage 3: social features.**
- **The player gets:** friends, guilds, leaderboards (cosmetic prizes only), timed events, a reward inbox.
- **Built:** using Nakama's groups, leaderboards, tournaments and storage. Event table and `claimMail` as worker actions. Age gate, reporting, name filter (FACTS 4 section E).
- **Size:** 4,000 to 8,000 lines, 2 to 4 waves [g].
- **Running cost:** €10 to 50 a month, plus moderation time.
- **Main risk:** legal and moderation duties, not code.
- **Earliest test:** whether the UK Online Safety Act checklist can be met with set phrases and friends-only chat.

**Stage 4: server replay for prize boards.**
- **The player gets:** trustworthy top scores.
- **Built:** the client sends the seed and its command log. The worker re-runs the top runs.
- **Size:** 1,000 to 2,000 lines [g].
- **Running cost:** one 10-minute run is 36,000 ticks at about 2 to 6 ms each, so about 1 to 4 minutes of CPU per replay [g]. Only the top runs are replayed.
- **Earliest test:** experiment 3 again on the real server build.

**Stage 5: co-op with friends.**
- **The player gets:** 2 to 4 friends in one mission, joining by invite or room code, from the web or the desktop program.
- **Built:** one headless Godot process per mission (the maintainer's advice [c, FACTS 2]), WebSocket snapshots, local hero prediction, smoothing of everyone else, card choices that don't stop the fight, revive, scaling for more players, reconnecting. netfox only if it fits; the batched foe stream is hand-made.
- **Size:** 4,000 to 8,000 lines, 4 to 8 waves [g]. On the JavaScript road the same stage would add the 2,000 to 3,500-line multi-hero rework.
- **Running cost:** 0.25 to 1 core per mission [g], about €1 to 4 a month per mission running at once.
- **Main risk:** server CPU per mission, and how it feels on poor Wi-Fi.
- **Earliest test:** experiment 5 in the trial week. Then a 4-friend playtest at 100 ms delay.

**Stage 6 (optional): Steam, phones, a shared town.** GodotSteam for the desktop build only. The town in the Courtyard means 20 to 50 players syncing positions only. These are Godot's real advantages.

## 8. What must be true of the single-player code at the end of stage 1

1. `core/` loads and runs a full seeded run under `godot --headless` with no nodes, no view and no screen size.
2. The fight's only input is `Cmd` lists per tick. Replaying a recorded log gives the same state hash (a test in `tools/check`).
3. All gameplay randomness comes from the fight stream, and all gameplay trig from `detmath`. A grep test bans `randf`, `randi`, `sin(`, `cos(` and `atan2(` in `core/`.
4. Heroes are an array everywhere. A 2-hero headless test run (no network) passes: targeting, spawning, pickups, loot ownership and the bank all work per hero.
5. Pausing and card choices are per player. The fight's only stop is a single-player flag.
6. Every account change is a named action in `core/account/`, and saves carry a schema number with upgrade steps. All fixtures from every version still load.
7. The end of a run produces one `runSum` per hero.
8. Effects are made only from fight events. Every foe, shot and drop has a stable id.
9. The client sends a version number with everything. Content has string ids.

## 9. What this road is bad at

- **Months with no new content**, and the risk of ending with less than today: the look, the 2D view, file:// play, screen-reader support on the web, a 10× bigger download.
- **Raw speed:** GDScript punishes the simple loops that V8 forgives. Agents must follow the data layout rules, and a C++ module may be needed. That module is code the owner can't read, though agents can.
- **Server CPU:** perhaps 2 to 10 times Node's per mission [g].
- **Godot as a request server** (stage 2) is unusual and unproven.
- **Agents** are less fluent in Godot and need the check script on every hand-off.
- **Godot upgrades** rewrite scene files, so upgrades must be planned.

**Where it is good:** one language from client to server, offline included. An editor the owner can see things in. Native desktop, Steam, phones and consoles open later.

## Not checked

- Anything run in Godot.
- Godot 4.8's web download size.
- Whether a C++ module works in a 4.8 web build in practice.
- Whether Godot's RandomNumberGenerator gives the same results on every platform.
- The cost of Nakama-to-Godot worker calls.
- netfox at this scale.
- Hetzner core counts.
- Today's tick after the performance round at 4 heroes.

**Sources:**
- [godot-plus #13 (GDScript 4.8 loop timing)](https://github.com/garrettlabs/godot-plus/issues/13)
- [libriscv benchmark](https://libriscv.no/blog/introducing-godot-sandbox/)
- [Godot PR #70838](https://github.com/godotengine/godot/pull/70838)
- [GDScript typed instructions](https://godotengine.org/article/gdscript-progress-report-typed-instructions/)
- [Godot 4.8 release](https://godotengine.org/releases/4.8/)
- [gridline #3 (browser determinism)](https://github.com/artsaraiva/gridline/issues/3)
- [kanama PR #331](https://github.com/falcon4ever/kanama/pull/331)
- [godot-quickjs](https://github.com/sttts/godot-quickjs)
- [Godot forum: procedural mesh preview](https://forum.godotengine.org/t/procedural-mesh-preview-in-3dview/123484)
- [script-mesh](https://github.com/matjlars/script-mesh)
- Other figures: FACTS 1 to 4, plan-port.md and verdict.md as cited.