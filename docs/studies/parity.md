**The parity yardstick is built and runs today.** For a Godot port, the realistic level of sameness is **"the same statistics"**. Byte-identical files are a test only the JavaScript road can use: a several-hero JavaScript fight run with one hero should reproduce today's golden files exactly. A port can only match bit for bit if it copies V8's maths, its sort routine and its 64-bit positions. That is possible in principle but costly, and Godot's standard `Vector2` breaks it within the first second (measured below).

On the Godot road, this test answers "does the port play the same game?" with a number. Its limits: it needs about 100 recorded runs per hero to catch a change as small as +10% foe health, and today it covers only stage 0 at Tribulation 0.

Everything is in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/parity/`. No game file was changed and git was not used to change anything.

## 0. Snapshot of the code tested [measured]

- **The copies:** the 16 rules files the harness loads, plus `hud.js` and `index.html` for reference, copied at 16:43 EST on 17 Dec 2026 into `parity/game/`. HEAD was `98ccdd5`.
- **git status at copy time:** `M arts.js`, `M game.js`, `M hud.js`, `M meta.js`. The other copied files were clean. The SHA-1 of each copied file is in `parity/game/SNAPSHOT.txt`.
- **Still current:** at 17:12 the live files still matched the copies byte for byte. The save stage 1 and performance work may land after this, and then the reference must be re-recorded (section 5).

## 1. The recorder

**What one recording holds.** `rec.cjs` builds on the sim agent's harness and adds:
- a fresh account each run, with every hero allowed;
- a fixed step of 1/60 s;
- a fixed rules view of 1280×720 and a fixed date;
- a seeded mulberry32 random stream, used only by the rules;
- a fully written-out bot.

It writes one JSON-Lines "golden file" per fight:
- **Once a second:** kills, foes alive, hero health and maximum, level, damage dealt, damage taken, the master's health, how many random numbers have been drawn, the weapons and passives owned with their levels, and a SHA-256 hash of the fight state. The hash covers time, hero, every foe, every drop and every hazard, written as raw 64-bit doubles.
- **Every level-up or chest:** the cards offered and the card taken.
- **The master:** arrival time, health and time to kill.
- **The end:** the summary `end()` would bank (fame, jade, hero xp, stones, shards, pages, items, damage by source, build) and a final hash.

**The bot**, written so another language can implement it. Full rules are in `SPEC.md`:
- It flees: it adds up a 1/d² push from every live foe within 500 units, in foe-list order. It adds the master three times as strongly, plus a weak pull back towards the centre.
- It holds the keys matching the sign of that push.
- It dashes when a live foe is within 60 units (compared as squared distance).
- It uses only + − × ÷ and comparisons, so the bot itself is exact in every language.
- Choice rule: always the first card of the game's own deal. No reroll or banish.

**The set recorded.** 7 heroes × 2 stages (Bamboo Court, Ember Pass) × seeds 1–3 = 42 golden files in `parity/golden/` (2.2 MB). Fights end early when the hero or the master falls. In those 42:
- the bot won 13 and died 29 times;
- the master arrived in 28 of the 42.

**Repeatability [measured].** I recorded all 42 a second time into `parity/golden2/`:
- `diff -r` found **42 of 42 byte-identical**;
- `node read.cjs --diff golden golden2` printed "42 of 42 recordings identical".

**The reader** is `read.cjs`:
- `node read.cjs FILE` prints a summary: level-ups, each minute, the banked summary.
- `node read.cjs DIR` prints one line per fight.
- `node read.cjs --diff A B` names the first second where two recordings part, and which recorded numbers differ.

**Two fixes the sim harness needed for heroes 4–6:**
- **The roster.** meta.js drops a hero from the roster unless `avatar(i)` returns an SVG string. Under the old stand-in only heroes 0–3 existed, so heroes 4–6 failed to start.
- **The bounty date.** The recorder fixes `Date`, because the daily bounties read it.

## 2. What stops another language from matching bit for bit

**Static counts in the 16 rules files [measured with grep, 8,707 lines]:**

| | sin | cos | atan2 | hypot | pow | exp | log | sqrt | random |
|---|---|---|---|---|---|---|---|---|---|
| calls written | 184 | 136 | 32 | 30 | 8 | 1 | 1 | 11 | 85 |

Some of these sit in drawing code inside the same files. For example, all of land.js and peaks.js is the 2D court, and game.js holds the 2D `draw()`.

**Calls made inside `tick()` in one 274-second fight** (Lin Yue, Ember Pass, seed 1) [measured with `--mathprobe`, `probe/math.json`]:
- **`Math.hypot`: about 3.5 million.** Mostly through `dist`, `runStep` and `runSepPair`.
- sin: 117,542; cos: 116,942; sqrt: 12,065; atan2: 5,942.
- `Math.random`: 24,423 (plus 55 outside the tick: card deals and load).
- pow: 1.

**Which operations are exact in every language.**
- **Exact everywhere:** IEEE 754 add, subtract, multiply, divide and square root are correctly rounded on any IEEE machine, so they agree everywhere.
- **Not exact:** sin, cos, atan2, hypot, pow, exp and log. The ECMAScript standard says their precision "is not precisely specified", lists hypot and pow among them, and only *recommends* fdlibm ([ECMA-262 §21.3.2](https://tc39.es/ecma262/multipage/numbers-and-dates.html)) [cited].
- **What Godot does:** `Math::sin`, `atan2`, `pow` and `sqrt` call the C++ `std::` functions, so the platform's maths library decides ([math_funcs.h](https://raw.githubusercontent.com/godotengine/godot/master/core/math/math_funcs.h)) [cited, read in source].
- **What V8 does:** V8 is commonly reported to use its own fdlibm port, but with build-dependent exceptions. The same search showed reports of 1-ulp differences between arm64 and x64 and of browsers using different sin/cos code ([search summary, e.g. scrapfly.dev](https://scrapfly.dev/posts/browser-math-os-fingerprint/)) [cited, secondary sources, not verified].

**`hypot` is the biggest single trap [measured, Node 24, 1,000,000 random pairs in ±1000]:**
- `Math.hypot(a,b)` differs bit-wise from `Math.sqrt(a*a+b*b)` in **37.0%** of cases.
- Godot's `Vector2.length()` and `distance_to()` are `sqrt(x*x+y*y)` in `real_t` ([vector2.cpp](https://raw.githubusercontent.com/godotengine/godot/master/core/math/vector2.cpp)) [cited].

**GDScript and Godot types.**
- **Floats:** GDScript `float` is 64-bit, but "Vector2, Vector3 and Vector4 are 32-bit" unless the engine and export templates are rebuilt with `precision=double` ([Godot docs, large world coordinates](https://docs.godotengine.org/en/stable/tutorials/physics/large_world_coordinates.html)) [cited].
- **Sorting:** Godot's `Array.sort` and `sort_custom` say "The sorting algorithm used is not stable" and warn against random comparators ([Array docs](https://docs.godotengine.org/en/stable/classes/class_array.html)) [cited].
- **Random numbers:** `RandomNumberGenerator` uses PCG32, "an implementation detail" ([docs](https://docs.godotengine.org/en/stable/classes/class_randomnumbergenerator.html)) [cited]. A port must carry its own mulberry32; `SPEC.md` gives the 32-bit masking rule.

**How fast a tiny difference spreads [measured, 6 fights each: heroes 0–2 × seeds 1–2, `exp/`]:**

| Change | Fights whose state hash differed | When |
|---|---|---|
| Positions rounded to 32-bit after every tick (what `Vector2` storage does) | 6/6 | at the first second; outcomes changed (e.g. a 309 s fight became 163 s; level-up offers differ from pick 1–5) |
| sin, cos, atan2 off by 1 ulp on every call | 6/6 | at the first second |
| hypot off by 1 ulp on every 1000th call | 5/6 | from 10 s to 166 s |
| sin, cos, atan2 off by 1 ulp on every 1000th call | 0/6 | absorbed by rounding |

**Randomness shared between rules and visuals [read in code and measured]:**
- **Inside the rules:** the 85 rules calls draw from one stream, and some feed only visuals:
  - `runNumber` (jitter of damage numbers) took 2,374 of the 24,423 draws in that fight, about 10%. It only draws while there are fewer than 252 effects, so the effect count changes the rules' stream.
  - Hazard sparks in game.js (3 loops of 5–8 draws).
  - Foe `seed` and `cd` at spawn.
  - Mood sparks and ghost images in the foe AI.
  - 7 `artVfx` seed or spin draws in arts.js and artsx2.js.
- **In the browser:** the page files share the same `Math.random`: 56 lines in r3*, hud, hall, sound, music and figures [grep, live project; sim.md counted 94 another way]. That interleaving depends on frame rate. In the browser today, a seed alone could not replay a fight; my harness works only because no drawing code is loaded.

**Order that comes from the language [grep, rules files]:**
- `for…in` 5, `Object.keys` 16, `Object.entries` 8, `Object.values` 3.
  - The card deal walks `Object.keys(arts)` and its weighted pick depends on that order.
  - JavaScript puts integer-like keys first (the ranks table uses numeric keys). Godot dictionaries keep insertion order, so a port must order these explicitly.
- `new Set` 25, `new Map` 3: insertion order.
- `.splice` 14, `delete` 11.
- `.sort` 6:
  - 2 sort with a random comparator: game.js `runBossMoves.cavalry` (line ~422) and `evLanes` (~1082). Their results and how many random numbers they consume depend on V8's sort routine.
  - 1 sorts foes by health, where ties depend on stability (arts.js ~1546). V8 is stable; Godot is not.
- No array holes found; not checked exhaustively.

**Rules that read the screen size W/H [read in code]:**
- game.js `spawn` (foes appear just outside the view);
- the master AI in `runBossMoves.master` (`Math.min(W,H)*.47`);
- `runMoveFoes` (the "far" distance);
- the talisman pickup (hits every foe on screen);
- `evLanesAt`.

So today the game plays slightly differently on different window sizes. The recorder fixes 1280×720.

**Conclusion: three levels of sameness.**
1. **Identical files.** Realistic JavaScript-to-JavaScript, as the regression test for the several-hero rework. For a Godot port it would need fdlibm-identical sin, cos and atan2, `hypot` copied or replaced on both sides, 64-bit positions (a `precision=double` build or no `Vector2` in the rules), V8's sort, and the same key orders. That is not worth it.
2. **Identical until the first transcendental call.** This happens within the first second (the 6/6 above), so it is useless as a test.
3. **The same statistics.** This is the realistic test for a port. It is section 3.

**Worth doing now on either road (cheap, and it makes level 1 possible for a later server or port):**
- give the rules their own random stream (`runRand`) and take the visual draws out of it;
- make `dist` use `sqrt(dx*dx+dy*dy)`;
- replace the two random-comparator sorts with a seeded shuffle;
- break sort ties by id;
- make the rules' W/H a constant.

## 3. The acceptance test

**Reference data [measured].** Today's game, 120 seeds each for Lin Yue, Mei Lan and Shen Wu on stage 0: 360 fights in `runs/base/` (21 MB). The full spread table is `spread-17dec.txt`. An excerpt (mean ± sd; win and alive figures are the share of runs):

| | Lin Yue | Mei Lan | Shen Wu |
|---|---|---|---|
| kills by 1:00 | 70.0 ± 6.7 | 33.1 ± 8.2 | 19.0 ± 7.0 |
| kills by 2:00 | 181.6 ± 30.5 | 131.3 ± 21.2 | 95.9 ± 27.2 |
| kills by 3:00 | 339.2 ± 122.6 | 351.9 ± 65.1 | 299.9 ± 73.6 |
| time to level 2 / 4 / 6 (s) | 26.4 / 78.8 / 124.1 | 23.7 / 74.7 / 122.3 | 28.9 / 81.3 / 121.0 |
| damage taken by 2:00 | 39.0 ± 23.4 | 16.3 ± 15.8 | 14.7 ± 14.9 |
| alive at 3:00 (master arrives) | 43% | 80% | 90% |
| won | 16% | 47% | 36% |
| master time to kill, wins only (s) | 123 ± 44 (n=19) | 108 ± 32 (n=56) | 191 ± 94 (n=43) |
| fight length (s) | 197 ± 64 | 246 ± 57 | 303 ± 114 |

**The tool and its pass rule.** `accept.cjs --ref ref-17dec.json FOLDER` takes recordings from **any** implementation and prints PASS or the failing numbers.

What it checks, for each hero and stage group:
- kills, damage dealt and damage taken at 1, 2 and 3 minutes;
- time to levels 2–6 and whether each was reached;
- alive at 1, 2 and 3 minutes, master arrived, won;
- master time to kill (only when both sides have enough wins);
- fight length, final kills, level and damage taken, banked fame and hero xp.

That is 73–75 checks over 3 groups. The pass rule:
- at least 30 runs per group, with the same bot and choice rule;
- every mean within **4 standard errors** of the original (Welch), and every rate within 4 (pooled two-proportion);
- **and** the overall drift D, the mean of z² over all checks, at or below **1.75**. That is the 95th percentile when the original is tested against itself.

**How often it is wrong [measured, 1,000 random splits of the original into 90 reference and 30 candidate runs per hero].**
- **False alarms:** the original fails against itself **5.9%** of the time. With only the 4-standard-error rule it would be 1.9%, but that rule alone missed every 10% change below.
- **A faithful port** (positions stored as 32-bit floats, 30 seeds): **PASS**, D = 0.76.
- **Changed games with 30 seeds per hero:**
  - hero damage −10%: **FAIL** (D = 2.03);
  - foe health +10%: PASS, missed (D = 1.37);
  - foe speed +5%: PASS, missed (D = 1.51).
- **Foe health +10% with 100 seeds per hero:** **FAIL** (D = 2.93; Lin Yue's damage dealt by 1:00 at z = 4.86).

So 30 seeds per hero catches only large changes. **Use 100 per hero.** One caveat: the 1.75 limit was measured with 30-run candidates. Checking it at 100 needs about 200 or more original runs per hero (not done).

## 4. What the recorder cannot see, and how to compare it instead

- **Drawing.**
  - Replay the same recording in both games, freeze at fixed ticks, take screenshots and compare them with a tolerance and by eye. For JavaScript that is headless Playwright and Edge, as the existing suites run. For Godot, the viewport's `get_image()` or `--write-movie`.
  - Also compare frame time p95 and p99 at the 220-foe cap on the owner's real devices.
- **Sound.** Log the sound-triggering events per second (hit, kill, hurt, pickup and the other events sound.js listens to) and compare them with the same statistical rule. Then listen side by side.
- **Feel and input delay.**
  - Timestamp key press to the first frame that shows the move, in each game.
  - Or film the screen and a key press with a phone's slow-motion camera.
  - Then do a blind A/B play session with the owner.
- **Not covered by the bot at all:**
  - stages 2–5, Tribulation above 0, Ascent, vows, gear, the skill tree, account ranks;
  - reroll and banish, and a human's choices;
  - play after about 5 minutes (the bot rarely survives that long);
  - the browser's variable frame steps.
- **Banking.** The banked summary is checked, but the save write itself is not.

## 5. Where it should live, and how long it takes

**Proposed layout in the repository:**
- `tests/parity/`: `rec.cjs`, `batch.cjs`, `read.cjs`, `accept.cjs`, `SPEC.md`. The recorder should load the rules from the repository root through `--game` instead of `parity/game/`.
- `tests/parity/golden/<game version>/`: the 42 files, 2.2 MB, committed.
- `tests/parity/ref/ref-<game version>.json` (small) and the matching spread table, committed.
- The 360-run reference folder is not committed. It is rebuilt with `batch.cjs`, then `accept.cjs --make-ref`.
- Re-record the golden files and the reference whenever balance changes on purpose, and name the version.
- On the Godot road, the port gets a headless test scene that writes the same JSON Lines into a folder. `accept.cjs` keeps running in Node as a test tool.

**Run times [measured on this machine while other agents were working]:**

| Job | Time |
|---|---|
| One fight | 4–10 s |
| 42 golden fights | 45–60 s (14 at a time) |
| 360 reference fights | 485 s (16 at a time) |
| 90 candidate fights | 100–270 s |
| 210 candidate fights | 245 s (20 at a time) |
| A 1,000-split self-test | about 1–2 min [guessed, not timed] |
| One acceptance check | a few seconds |

So a full run is about **10 minutes**: the golden files, the reference and one candidate.

**What needs Godot (not run; Godot is not installed):** in a GDScript script, read `godot-trial/vectors.txt`. It holds 10,000 inputs with Node's exact 64-bit results for sin, cos, atan2, hypot, sqrt(x²+y²) and pow, plus 1,000 mulberry32 outputs. Recompute each, and count bit differences:
- once in plain `float`;
- once through `Vector2(a,b).length()` and `.angle()`;
- on Windows, and on any other target platform.

Expected: sqrt(x²+y²) in `float` identical, mulberry32 identical once masked to 32 bits, `Vector2` widely different. That would confirm the conclusion of section 2 on the real engine.

**Not checked:**
- whether Edge or Chrome's `Math.sin` matches Node's;
- the cost of recording on top of the tick;
- the drift limit at 100-run candidates;
- stages other than 0 for the statistics;
- the false-alarm rate per hero separately.

**Files** (all in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/parity/`):
- **Tools and spec:** `rec.cjs`, `batch.cjs`, `read.cjs`, `accept.cjs`, `SPEC.md`
- **Golden files:** `golden/` and the repeat run `golden2/`
- **Reference and spread table:** `ref-17dec.json`, `spread-17dec.txt`
- **Recorded runs:** `runs/base`, `runs/f32`, `runs/foeHp110`, `runs/heroDmg90`, `runs/foeSpeed105`
- **Experiments and probes:** `exp/` (divergence tests), `probe/` (`math.json`, `rngsites.json`)
- **Godot trial inputs:** `godot-trial/make-vectors.cjs`, `godot-trial/vectors.txt`
- **Snapshot of the game files:** `game/` and `game/SNAPSHOT.txt`