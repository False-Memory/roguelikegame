**Report: the JavaScript road (road-js)**

**Answer first.** The JavaScript road reaches the whole vision except consoles. That covers single player, an account the server holds, leaderboards and events you can trust, real-time co-op with 2 to 4 friends, guilds, and a web page plus a desktop program plus phone apps. It costs less on the way and runs cheaper servers.

The owner would give up five things by staying: an editor, a mainstream engine whose structure hired help already knows, native console builds, native phone builds, and an engine's ready-made networking tools. Consoles are the one loss this road cannot give back. That loss grew this month: Godot's console exports become free in 2027 for developers the console makers have licensed ([GamingOnLinux, 4 Dec 2026](https://www.gamingonlinux.com/2026/12/w4-games-donated-console-porting-tech-to-the-godot-engine-foundation-so-its-now-free/)) [cited].

**When to decide.** Stages 1 to 3 below must be built in the JavaScript game on either road. The port plan's own S1 builds the server and seeding in JS (`godot/reports/plan-port.md`). So the decision point is the end of stage 3, before the fight is rebuilt for several heroes. That rebuild is the most expensive engine-bound piece and should be written once. Two things apply before then:
- Every content wave added to the JS game makes a later port bigger.
- If consoles are a must, that alone settles it for Godot, and the decision can be made today.

---

## New measurements today (on the current working tree, after the speed round)

1. **The fight still runs in plain Node** with the FACTS 1 harness [measured]:
   - normal run: mean 0.30 ms per tick (seed 42, 120 s);
   - held at 220 foes: **mean 2.0 to 3.0 ms per tick** (seed 11; peril 0 and 5; with and without 30 levels of arts).
   
   That is **higher** than FACTS 1's 1.4 to 1.7 ms, and 5 to 8 times the lead's 0.36 ms browser figure. I did not settle why. Possible causes: the harness tops up 8 foes every tick, the hero cannot die, the scene differs, other agents were loading the machine. **The real cost at the cap is the single most important unknown for server prices.** Treat it as 0.4 to 3 ms until it is measured on one agreed scene.

2. **Many fights in one Node process work, with the classic scripts unchanged** [measured]. Script: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/road-js/rooms.cjs`. It gives each fight its own `vm` context and ticks all of them in turn at 1/60 s, bot included.

   | Fights in one process | Game time | CPU, share of one core | Per-fight tick | Round of all fights, p99 | Memory |
   |---|---|---|---|---|---|
   | 1 normal | 120 s | 1.9% | 0.31 ms | 3.6 ms | 61 MB |
   | 8 normal | 120 s | 9.9% | 0.21 ms | 5.4 ms | 105 MB |
   | 24 normal | 120 s | 31.6% | 0.22 ms | **18.3 ms** | 182 MB |
   | 8 held at 220 foes | 60 s | **125%** | 2.6 ms | 96 ms | 110 MB |

   - Each extra fight costs about **5 MB**, not the 20 to 40 MB FACTS 1 guessed.
   - The limit is time per update and garbage collection, not memory. Plan on about 8 to 12 normal fights per worker thread, one worker per core [guessed from the table].
   - Fights held at the cap do not fit 8 to a core at today's harness cost.

---

## What staying gives up, and how much this road gives back

| Given up | Size of the loss | What this road gives back |
|---|---|---|
| **An editor** (scenes, UI layout, animation, inspector) | Moderate. The owner does not program, and agents write everything in code on either road. The port plan itself keeps scenes thin and builds models in code (verdict.md). It matters most if hired artists or designers join. | **Little.** In-game tuning and debug panels in the browser can be built. A real scene editor cannot be had. |
| **A mainstream engine, community, hired help** | Real. A Godot hire knows where things live. A hire on this road must learn 38,532 lines of bespoke code sharing one global scope (63 files) [measured]. | **Partly.** JS and three.js developers are plentiful. Docs, a file map and the tests reduce the learning cost. The bespoke structure stays. |
| **Consoles** | Large if wanted. The cost is ~0 now: Godot's templates are free from 2027, though the console makers still license developers [cited above]. CrossCode needed a JS-to-C++ compiler, and Vampire Survivors moved to Unity (FACTS 3) [cited]. | **About none.** It would mean a port at that time. |
| **Native phone builds** | Small to moderate. The web page already runs on phones. | **Most.** Capacitor wraps a WebGL game into store apps that pass review. iOS is good; cheap Android phones are the risk ([NixieFX](https://nixiefx.com/mobile-game-stack/), [DEV: three.js game on the App Store](https://dev.to/raxxostudios/shipping-a-threejs-game-to-the-ios-app-store-31e1)) [cited]. Phone frame rate at 220 foes was not measured on either engine. |
| **A newer renderer** | Moderate. r149 is 38 releases behind r187 (30 Oct 2026). r187 has a WebGPU renderer that falls back to WebGL 2 ([utsubo](https://www.utsubo.com/blog/threejs-2026-what-changed)) [cited]. | **Most.** It is a real job. r161 removed `three.min.js`, so the upgrade means ES modules. An import map plus a small bridge that sets `window.THREE` keeps the classic scripts working with no build step ([three.js forum](https://discourse.threejs.org/t/build-three-js-depreciation/53915)) [cited]. Modules do not load from `file://` [guessed, not re-checked], which is fine once the game is served online. The WebGL renderer in r18x is the mild step. WebGPU with its new shader system means rewriting the 42 shader programs (plan-port.md) [measured there]. Godot's web export uses its WebGL 2 "Compatibility" renderer [from memory, not re-checked for 4.8], so on the web Godot is not ahead on rendering. |
| **Ready-made networking** | Small. FACTS 2 estimates Godot removes 15 to 25% of the co-op networking work and 0% of the social back end [guessed there]. | Libraries cover most of the rest: Colyseus for rooms, `ws`, and snapshot interpolation (FACTS 3). |
| **Good Steam integration** | Small to moderate. The Steam overlay in Electron is unreliable (steamworks.js #97, #102) [cited in FACTS 3]. | Partly. Achievements, friends and invites work. The overlay is the gap. |

**What staying keeps:**
- No port. The port is 41,000 to 64,000 GDScript lines and 12 to 19 agent waves [guessed in plan-port.md].
- All ~70 weapons and their tuning.
- The 2,500 lines of tests (about 0% carry over to Godot as code [guessed there]).
- One language for browser, server and desktop. The server runs the game's own files, as shown above.
- A server fight in V8. FACTS 2 guesses GDScript at 3 to 10 times slower [guessed].
- A small web download.

---

## The road, in stages

Sizes are all [guessed]. A "session" is one agent working through one well-scoped job.

### Stage 1: single-player fundamentals, built so nothing is thrown away (do now)

- **The player gets:**
  - a finished single-player game;
  - saves that survive every update (judge.md stages 1 to 4);
  - a **daily seeded challenge**, where everyone gets the same run that day (a real feature that seeding makes cheap);
  - bug reports that can be replayed exactly.
- **Built (client and fight only; no server):**
  1. judge.md stages 1 to 4 as designed: `metaV`/`metaSteps`, `metaStore`, `metaActs`, `runSum` plus `metaActs.bank`.
  2. **Fixed step.** `runFrame` (game.js) today slices real time into steps of *up to* 1/60 s. It must carry the remainder and call `tick(1/60)` only. The fight is tuned for 1/60, and FACTS 1 saw 1/30 change outcomes.
  3. **Input records.** `runPlayer` reads `{mx,my,dash}` for the tick from a buffer that the key and joystick listeners fill. A card pick is also an input.
  4. **Two random streams.** `runRand()` serves the fight's 85 calls, seeded per run. `Math.random` stays for drawing and sound. A test fails if a new `Math.random` appears in a fight file.
  5. **`W`/`H` out of the rules.** A fixed logical view is used by `spawn` and `runPickups.talisman`.
  6. **Fight rules out of hud.js.** `hudDeal`→`artChoices`, `hudReroll` and `hudBanish` move into game.js or arts.js. hud.js only shows the cards and sends the pick.
  7. **Page hooks become events.** About 30 call sites of `announce`, `toast`, `sprite`/`avatar`, `hudChoices` and `hudResults` inside the fight go through `gameEmit`. Drawing, sound and HUD listen.
  8. **Stable ids** on foes, drops, shots and hazards, made in one spawn function each.
  9. **String ids** on heroes and stages in data.js. Saves stay positional, append-only (judge A8).
  10. **The harness becomes a suite.** The fight loads in Node with only the event sinks stubbed. A seeded run is played twice from one input log and must give the same world hash.
  11. **House rule for new code:** weapons take their owner hero as an argument. The 1,069 existing `p` reads stay for now.
- **Reuses:** all of today's game; the judge.md design whole; FACTS 1's harness (`coop/sim/fight.cjs`).
- **Size:** judge.md stages as designed, plus items 2 to 10 at about 1,500 to 3,000 lines touched or new. That is about **5 to 9 sessions** on top of judge.md.
- **Running cost:** €0.
- **Main risk:** the fixed step changes how the game feels on high-refresh screens. Hold the fight at 60 Hz and smooth only the drawing.
- **Earliest test that shows the road is wrong:** `node W8/gate.cjs` frame times at 220 foes on a mid-range phone and a weak laptop. If the three.js client cannot hold the frame budget, and an r18x WebGL upgrade does not fix it, the client engine matters. That is the strongest argument for Godot.

**What must be true of the single-player code at the end of stage 1** (each item checkable by a test):
- The fight files load in Node 24 with no `document`, `window` or canvas, and no r3 or hud function. The only stand-ins are event listeners.
- `tick` is only ever called with 1/60.
- The fight reads input only from the per-tick input record, never from `keys` or `stick` directly.
- All gameplay randomness goes through `runRand`. Same seed plus same input log gives the same world hash, in the suites, on every commit.
- No gameplay rule reads `W`, `H`, the camera or the DOM.
- Card dealing, reroll and banish are fight rules. A pick is an input.
- Every account change goes through `metaActs`. The end of a run is exactly one `runSum`.
- Foes, drops, shots and hazards have ids. Heroes and stages have string ids.
- `Date` appears only behind `metaNow()`.

### Stage 2: an account the server holds (always online)

- **The player gets:**
  - sign-in with Google, Discord or Apple;
  - progress kept on the server;
  - old versions locked out ("please reload");
  - daily bounties on the server clock;
  - **cosmetic-only** leaderboards.
- **Built:**
  - a Node server running meta.js's `metaActs` in a `vm`, as the selftest already does;
  - Postgres;
  - HTTPS hosting of the game, with a version-stamping script at deploy;
  - the one-time import of the local save (judge F1/G1);
  - a privacy page, terms and an age question (FACTS 4 E).
  - Nakama's TypeScript runtime cannot run meta.js as it is (ES5-style goja, no async; FACTS 3) [cited]. On this road, a small own Node server is simpler for the rules.
- **Reuses:** meta.js, tree.js, `metaActs`, `metaStore` (localStorage becomes a cache), `runSum`, `metaBankCheck`.
- **Size:** 2,000 to 4,000 lines, **6 to 12 sessions**.
- **Cost:** about €5.49 to €8.49 a month on one Hetzner server, plus a domain at about $10 to 20 a year (FACTS 4) [cited prices, guessed load].
- **Main risk:** sign-in, account recovery and support time, not code. Single-player stops working offline. That is a product loss to state to players.
- **Earliest test:** a closed week with 5 friends. Every account change in the server log arrives through a named action, and the client has no other write path.

### Stage 3: runs the server can trust (replay)

- **The player gets:** leaderboards and events with real rewards for reaching targets. Prize boards are checked by replay.
- **Built:** the client uploads seed plus input log. The server replays runs that pay or rank, in one fixed Node version. A mismatch is flagged, not banned.
- **Reuses:** stage 1's determinism.
- **Size:** 800 to 1,500 lines, **3 to 5 sessions**.
- **Cost of replay:** a normal 10-minute run is 36,000 ticks × 0.3 ms ≈ **11 s of CPU** [derived]. A run held at the cap is up to about 110 s [derived from today's harness].
- **Main risk:** Firefox and Safari compute `Math.sin`/`cos`/`hypot` differently ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math)) [cited], so their runs may not replay. Fix by sending periodic world hashes, or a small portable maths set for the fight.
- **Earliest test:** record the same input log in Edge, Firefox and WebKit through Playwright, replay in Node and compare hashes. Only Edge is set up here; installing the others was not allowed.

**Decision point: before stage 4. This is when to choose the engine.**

### Stage 4: several heroes in one fight, offline first

- **The player gets:** an **AI companion** in single player. It ships the multi-hero fight before any networking exists.
- **Built:**
  - `p` becomes a list of heroes, with `artRun` per hero;
  - foes target the nearest hero; spawning and culling work around the whole group;
  - shared XP; personal loot; down-and-revive;
  - level-up cards that never stop the world online (a pick while moving plus a short guard). Single player keeps the real pause;
  - several heroes drawn in r3.
- **Reuses:** all weapons, rewritten to take their owner; stage 1's input records (a bot is just an input source).
- **Size:** 2,000 to 3,500 lines touched across about 25 files, **25 to 50 sessions**, plus balance testing (FACTS 1) [guessed].
- **Cost:** €0.
- **Main risk:** the weapons. 474 hero-bound lines in 6 files [measured, heuristic] and about 70 weapons to re-test.
- **Earliest test:** the Node harness with 4 bot heroes for 10 minutes at the cap. If the mean tick goes **over about 4 ms**, server co-op at the cap is not affordable as designed on either engine, and the foe count or simulation must change.

### Stage 5: online co-op rooms with friends

- **The player gets:** invite a friend or share a 6-character code, and play a mission together in the browser.
- **Built:**
  - a Node room server, either plain `ws` or Colyseus for rooms and reconnection. Each fight runs in its own `vm` context, workers by core (shown above);
  - foe snapshots packed by hand at 15 to 20 Hz;
  - drops and hazards sent as appear/vanish events; effects drawn by each client;
  - local hero prediction, others drawn about 100 ms behind;
  - reconnect from a full snapshot;
  - WebSocket only at first.
- **Reuses:** stage 4's fight unchanged on the server; stage 2's accounts; stage 3's summary checks.
- **Size:** 3,000 to 5,000 new lines, **10 to 20 sessions**.
- **Cost:**
  - Bandwidth dominates: about 30 to 60 KB/s per player packed [guessed, FACTS 3].
  - CPU: 4 to 25 rooms per core, depending on the unresolved cost at the cap.
  - About €11 to 25 a month at 100 players online at once on Hetzner (FACTS 3 table) [guessed from cited prices].
- **Main risk:** how it feels at 220 foes on bad Wi-Fi (WebSocket stalls), and garbage-collection pauses with many rooms. The 24-room p99 above, 18 ms, is already over one 16.7 ms update.
- **Earliest test:** a 2-player prototype in headless Edge through a Node delay proxy (100 ms, 2% loss). Measure bytes per second against the estimate and count visible snaps on the local hero.

### Stage 6: guilds, events, seasons, inbox

- **The player gets:** friends list, parties, guilds, timed events, seasons, a reward inbox, and chat with set phrases (free text only among friends).
- **Built:**
  - Postgres tables and `metaActs`-style actions: `claimMail`, guild join and kick, an event table with `activeEvents(metaNow())`;
  - or Nakama next to the Node server for friends, groups and chat, with server-to-server payouts.
- **Reuses:** stage 2's actions, stage 3's trusted summaries.
- **Size:** 4,000 to 8,000 lines, **15 to 30 sessions**.
- **Cost:** €20 to 100 a month at 10,000 daily players for the social side (FACTS 4) [guessed]. Moderation time is the real cost.
- **Main risk:** duties (COPPA, UK Online Safety Act), not code.
- **Earliest test:** a one-week event with 20 testers. Payouts come only through the inbox and can be reversed.

### Stage 7 (can run in parallel after stage 2): standalone, stores, renderer

- **The player gets:** a Windows and Steam program, phone store apps, and a newer look.
- **Built:**
  - Electron with an update check at start; online play blocked until updated;
  - Capacitor for iOS and Android;
  - three.js r149 → r18x WebGL renderer through an import-map bridge. WebGPU only later, if wanted.
- **Size:** Electron and Capacitor about 1,000 to 2,000 lines and 4 to 8 sessions. The renderer step is about 6 to 15 sessions, mostly re-testing 25,564 r3 lines [measured count].
- **Cost:** Steam fee, signing and Apple fee [not re-checked].
- **Main risk:** cheap Android phones; the Steam overlay.
- **Earliest test:** `gate.cjs` scenes inside Capacitor on a mid-range Android phone.

**Whole road [guessed]:** about 15,000 to 27,000 lines and 70 to 135 sessions after judge.md. The Godot road needs the same stages 1 to 3 in JS, then the port (41,000 to 64,000 lines), then stages 4 to 6 in GDScript. The social back end is the same on both roads.

---

## What this road is bad at (plainly)

1. **Consoles.** No realistic path. This is now Godot's clearest advantage, and it starts in 2027.
2. **No editor.** The owner will never lay out a scene or tweak an animation by hand. Hired artists have no tool to work in.
3. **Bespoke code in one global scope.** Any of 1,069 reads of the hero `p` can hide a single-player assumption. Every new helper learns the house structure from scratch.
4. **Steam polish.** Electron downloads are over 100 MB and the overlay is flaky.
5. **Networking tools are hand-made.** Snapshots, interpolation and prediction are written by agents. (Godot hand-makes the foe stream too, per FACTS 2.)
6. **The renderer upgrade is a job**, and `file://` play ends with it. Online play ends `file://` anyway.
7. **Precedent.** The closest game, Vampire Survivors, left JavaScript for an engine to reach more platforms and go faster (FACTS 3) [cited].

## Tests that would show which road is wrong

These are listed earliest first.
- **Against the JS road:**
  - stage 1's phone and laptop frame-time test fails even after an r18x upgrade;
  - the owner names consoles as a must;
  - stage 4's 4-hero tick goes over about 4 ms in Node.
- **Against Godot** (needs Godot; plan-port.md S0, about 1 agent-day [guessed there]):
  - a GDScript foe, shot and drop loop at 220 foes and 4 heroes, run `--headless`, takes **more than 3 ms per tick**;
  - a web export of a 220-foe scene misses the frame budget in headless Edge;
  - the web download and start time are worse than today's by a margin the owner would not accept.
  
  Run the same loop in Node 24 on the same machine for the comparison.

---

## What I did not check
- Why the at-cap tick in Node (2 to 3 ms) differs from the lead's 0.36 ms. This needs one agreed scene measured in both.
- The rooms test used bots, not network sends, and no `--trace-gc`. Fights held at the cap were tested only 8 to a process.
- Firefox and Safari replay agreement.
- Capacitor or Electron builds of this game.
- Phone frame rates.
- An r18x upgrade of the r3 files.
- Whether Godot 4.8's web export still supports only the Compatibility renderer.
- Steam and Apple fees.
- Nakama's current release.

No game files were changed. My only file: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/road-js/rooms.cjs`. I also re-ran the existing harness `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/sim/fight.cjs` with no output files.

Sources: [GamingOnLinux: W4 console tech donated](https://www.gamingonlinux.com/2026/12/w4-games-donated-console-porting-tech-to-the-godot-engine-foundation-so-its-now-free/), [Inven Global](https://www.invenglobal.com/articles/29595/w4-games-donates-console-porting-tech-to-godot-foundation-making-console-exports-free), [utsubo: three.js r187](https://www.utsubo.com/blog/threejs-2026-what-changed), [three.js forum: build files removed](https://discourse.threejs.org/t/build-three-js-depreciation/53915), [three.js PR #25435](https://github.com/mrdoob/three.js/pull/25435), [NixieFX web-native mobile stack](https://nixiefx.com/mobile-game-stack/), [DEV: three.js game on iOS](https://dev.to/raxxostudios/shipping-a-threejs-game-to-the-ios-app-store-31e1), [MDN Math](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math). Other figures come from the FACTS 1 to 4 reports and `godot/reports/plan-port.md` and `verdict.md`, as marked.