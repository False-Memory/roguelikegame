# Phase 0: making the JavaScript fight comparable step for step with the port

> Report of one agent, 17 December 2026, kept as written. Paths under `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/` are scratch folders on the owner's PC; the sources they name are being moved into this repository.

Phase 0 work list: making the JavaScript fight comparable step for step with the Godot port

**Summary**
1. **Call sites (measured with a static scan plus a run-time site trace):**
   - `Math.random`: 85 sites in the rules files, plus 59 in page and `r3*` files. Of the 85 rules sites, about 62 are rules, 12 are cosmetic draws inside the fight stream, 2 are sort comparators that draw, and 9 are account draws.
   - Rule maths: sin 44, cos 43, atan2 26, asin 1, hypot 25, pow 8, exp 1, log 1, `**` 7, sqrt 10.
   - Order hazards: 5 sorts, about 25 key walks, 5 `for-in`, 3 Set or Map walks that delete while walking, and 1 splice during a `for-of`.
   - Outside inputs: W/H read in 5 rule sites, plus the variable last sub-step in `runFrame`.
2. **The maths proof passed (measured).** My JS `detmath` (a port of fdlibm, the maths library V8 uses) gave 0 bit differences against GDScript `DetMathV8` over 601,566 hex-bit inputs in Godot 4.8 headless. The Godot web build gave the same SHA-256 as Node (`cadff10c…`).
3. **It is also a pure refactor (measured).** With `detmath` swapped in for sin, cos, atan2, asin, hypot and exp, all 42 of 42 golden files stayed byte-identical. Over 1e6 or more inputs per range it gave 0 bit differences against V8 in every range the game uses.
4. **The trial's DetMath must be replaced (measured).** It differs from `Math.sin` on 99.4% of inputs, gives `cos(0) = 0.9999999999939766` and gives `sin(1e22) = 0`.
5. **The change most likely to go wrong: splitting the random stream.** Moving the 12 cosmetic draws and the 2 random-comparator sorts out of the fight stream changes every later draw. All 42 golden files will differ. Only `accept.cjs` can judge it, so it must be one isolated commit, made after every pure refactor.

All scratch files are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/determinism/` (written `<scratch>/` below). Nothing in the game repository was changed.

---

## 1. RANDOM

### 1a. `Math.random` sites in the 16 rules files

Source: `<scratch>/random.tsv` (static scan) and `<scratch>/sites-agg.tsv` (sites reached in 42 runs).

Stream key:
- **F** is the fight stream.
- **A** is the account stream.
- **C** is a separate cosmetic stream that is not hashed.

| file | function | about line | what it decides | kind | stream | notes |
|---|---|---|---|---|---|---|
| game.js | spawn | 233-244 | edge position and spread, `cd`, `e.seed` | RULE (`seed` is MIXED) | F | Draws `cd` and `seed` for every kind, even when unused. Keep the draw count while it is a refactor. `seed` feeds the thief's sin wobble (a rule). |
| game.js | runDirector / wave picks | 250-330 | kind picks, ring and line placement | RULE | F | |
| game.js | cavalry move | 422 | `sort(()=>random()-.5)` | RULE | F | The draw count depends on V8's TimSort. See section 4. |
| game.js | thief | 363-367 | spark when `random()<dt*10` | COSMETIC | C | Depends on dt. |
| game.js | rival / ghost | 380-382 | ghost when `random()<dt*30`; `u.t=2.2+random()` | MIXED (the ghost is cosmetic; `u.t` is a rule if it is the ability timer) | ghost to C, `u.t` stays F | Read: `u.t` is the rival's cast timer. |
| game.js | master | 385-400 | spawn point, pattern choice | RULE | F | Also reads W/H. |
| game.js | runHit / crits | 520-560 | crits (several draws, lumped as "hit" in rngsites.json) | RULE | F | |
| game.js | runStormBurst | 626, 629, 632 | storm spark offsets | COSMETIC | C | |
| game.js | runDrop | 700-720 | drop chance, scatter (always 2 draws) | RULE | F | The scatter is a rule position (pickup range). |
| game.js | runRollDrops | 730-760 | one draw per table row | RULE | F | |
| game.js | runNumber | 780 | number jitter, gated by `crit\|\|effects.length<runEffectCap*.6` | MIXED | C | The gate depends on how many effects exist. The draw count then depends on effects that are not in the hash. Must move to C. |
| game.js | talisman pickup | 857 | placement | RULE | F | Also reads W/H. |
| game.js | evTick / ev* events | 1000-1120 | event choice, lane, blessing | RULE | F | |
| game.js | evLanes | 1082 | random-comparator sort | RULE | F | Same as the cavalry sort. |
| game.js | evPick | 1120 | weighted pick over `Object.keys(evDefs)` | RULE | F | |
| game.js | runNextChoice / level-up | 1180-1230 | level-up offer | RULE | F | Through `artChoices`. |
| arts.js | artChoices | 464 | weighted pick over `Object.keys(arts)` | RULE | F | Depends on key order. |
| arts.js | weapon fire functions | 900-1550 | spread, target pick, proc chances | RULE | F | Most of the in-tick draws. |
| arts.js | palm | 1074 | seed (visual) | COSMETIC | C | |
| arts.js | artSweep | 1231 | spin | COSMETIC | C | |
| arts.js | artStomp | 1315 | seed | COSMETIC | C | |
| arts.js | tribulation | 1417 | seed | COSMETIC | C | |
| arts.js | (anonymous) | 1378 | proc | RULE | F | |
| artsx0.js | ax0ParasolOpen | 167 | rot | COSMETIC | C | |
| artsx0.js | ax0Waltz | 220 | `par.rot` | COSMETIC | C | |
| artsx0-4.js | other fire and step functions | various | rule spreads and procs | RULE | F | |
| artsx2.js | ax2HushBreak | 127 | spin | COSMETIC | C | |
| artsx2.js | ax2EchoBreak | 195 | spin | COSMETIC | C | |
| terrain.js | terrain generation (`ter.seed`) | 30-90 | layout | RULE | F | The `gameOn('terrain')` listener in r3terrain also draws (see 1c). |
| vows.js, ascent.js | ascDeal, ascGuardian, ascNextFloor | 140-200 | floor deals, guardian | RULE | F (run start) | |
| meta.js | makeItem | 277 | gear stats | RULE | A | |
| meta.js | rollRarity | about 290 | `random()**(1/(1+luck))` | RULE | A | Fractional pow; see section 2. |
| meta.js | randomShardHero, pick | 300-330 | rewards | RULE | A | |
| lobby (rank, bounty) | claimBounty, claimBonus, rankGiveItem | — | rewards | RULE | A | |
| meta.js | daily() | — | its own 16807 LCG | RULE | already seeded | Keep it as it is. |

Measured: 24,423 draws inside tick and 55 outside in one 274-second Lin Yue fight (probe/math.json).

**Default-argument draws (read):** spawn draws `cd` and `seed` for every kind, and `runDrop` always draws 2. When you split the streams, keep these "wasted" draws, or the stream shifts. Remove them only in a step that is allowed to change results.

**Sort comparators that draw (read):** game.js cavalry (about line 422) and `evLanes` (about line 1082).

### 1b. Disagreements with `probe/rngsites.json` (read)

- It groups by function, and it covers only the 19 functions reached in one fight. The static count is 85 sites.
- Its "thief" entry is the cosmetic spark, not a rule draw.
- Its "hit" entry lumps the crit draws together.
- It has no cosmetic or rule split.
- It does not list the comparator draws, `runNumber` as gated, or the account draws.

The site list in `parity.md` matches the 85 static sites.

### 1c. Page and `r3*.js` `Math.random`

Counts (measured): r3artx4 3, r3boss4 9, r3bosses 5, r3decals 15, r3fx 10, r3hero2 1, r3kit 1, r3terrain 1, r3weather 3, sound.js 8, saves.js 2.

| site | runs inside tick? | changes rule state? |
|---|---|---|
| sound.js `gameOn('fire')` guqin (about line 610); `sndQ` / `sndVoice` (280-554) | **yes**, through `gameEmit` | No state, but it **consumes the shared global stream**. Today the browser's fight differs from the headless fight. |
| r3terrain `gameOn('terrain')` | yes, at terrain build | consumes the stream only |
| ascent.js `ascPrebuildEcho` → `r3bPrebuild` | rules path, 3D only | consumes the stream |
| terrain.js `terDrawUnder` `b.x+=shake; b.x-=shake` | draw | **writes a rule position**. Rounding can leave a change (read). |
| r3WarmWait | outside | writes `runLast`, which changes the length of the next sub-step |
| saves.js `sav.id` | no | bookkeeping only |
| other r3* | draw only | no (read) |

Fix: once the fight uses its own stream object, page draws cannot affect it. Remove the `shake` writes from rule fields: draw with an offset instead.

---

## 2. MATHS

**How drawing code was told apart (read, then confirmed by measurement):**
- By line boundary: game.js from about line 1236 ("drawing"), arts.js from 1606, artsx0 from 260, artsx1 from 238, artsx2 from 215, artsx3 from 400.
- All of land.js, peaks.js and tree.js are drawing.
- So are function names containing Draw, Fx, landCourt, makeCourt, terBlob, terDebris, terPoolSprite or power.
- Confirmation: the run-time `--sites` trace (`<scratch>/rec2.cjs`) showed no land or tree call inside tick.

Classification is in `<scratch>/math-class.tsv`:

| kind | sin | cos | atan2 | asin | hypot | pow | exp | log | `**` | sqrt |
|---|---|---|---|---|---|---|---|---|---|---|
| RULE | 44 | 43 | 26 | 1 | 25 | 8 | 1 | 1 | 7 | 10 |
| VIEW | 140 | 93 | 6 | 0 | 5 | 0 | 0 | 0 | 0 | 1 |

**Calls per fight (probe/math.json, measured):** hypot 3.5M, sin 117,542, cos 116,942, sqrt 12,065, atan2 5,942, pow 1 in tick and 2 outside.

Heaviest sites over 42 runs (measured): `dist` hypot 74M, `runStep` 27M, `runSepPair` 17M, `artSpearAim` hypot + atan2 2.66M, `artStepShot` sin/cos 1.02M.

**Argument ranges (measured, 42 seed-1 fights plus peril 5):**
- sin and cos: |x| up to 748.45.
- atan2: up to about 24,448.
- asin: up to 0.94.
- hypot: up to 1e9, from the sentinels `stormX=1e9` and missile `x=y=1e9`. 84 calls had a NaN or Inf argument (terrain "unset" markers).
- pow: (1.4,0), (1.22,0), (1.5,0), and (1.4,5) and (1.22,5) at peril 5.
- exp: only `exp(-1/6)`.

### Replacements

| function | rule sites | replacement | keeps golden files? |
|---|---|---|---|
| sin, cos | 87 | `detmath.sin/cos`, fdlibm 5.3 equal to V8 | yes (measured 42/42) |
| atan2, asin | 27 | `detmath.atan2/asin` | yes (measured) |
| hypot | 25 | `detmath.hypot`, a copy of V8's Torque algorithm | yes (measured). Changing to `sqrt(x*x+y*y)` gives a different result for 38.3% of pairs (worst 2 ulps) and **changes results**. That is an optional later step, judged with accept. |
| pow(b, n), integer n | `runPerilHp` / `runPerilDmg` (game.js about 103-104), `runMasterHp` (118), `ascTuneAt` (ascent about 49), `vowHunt` | A table of V8 results for n = 0..N, recorded once from V8, or binary exponentiation. | A V8-recorded table keeps the results (read). Binary exponentiation may differ by an ulp at n ≥ 3 (not measured). |
| `x**2` (terrain `terRefresh` about 99-100; `terBreak` about 265) | 6 | `x*x` | V8 gives exact results for `**2` (read: V8 turns `**2` into a multiply). Re-record to be sure. |
| fractional pow (meta `rollRarity`) | 1 | A formula that is the same everywhere, chosen in the blueprint's P13. Decided by H1's measurement (19 December 2026): V8 takes this `pow` from the C library, and 9.8% of 1,000,000 cases differ by one step from V8's own routine. | Account only. There is no single result to keep: the engine's two routines already disagree (measured), and C libraries differ from one another (read, not measured). How many rolls change rarity is measured in P13. |
| `exp(-10*dt)` (game.js `runMoveFoes` about 465) | 1 | A constant: the bit pattern of `Math.exp(-1/6)`, given a fixed dt | yes |
| `log` (meta `tierMul`) | 1 | A table of V8 `log(t)` for integer tiers | yes |

**Judging the trial's DetMath (measured, `<scratch>/trial_dm.cjs`):**
- Worst error 6.0e-12.
- It differs from `Math.sin` on 99.4% of inputs.
- `cos(0) = 0.9999999999939766`.
- `sin(1e22) = 0`.
- 15.6 ns per call.

It was internally consistent across Godot builds, but it **cannot reproduce JS**, so it fails the parity requirement. Replace it with `DetMathV8`.

**Accuracy the game needs (read plus measured):** bit-equality with V8 is needed, because the golden comparison is bitwise. That means fdlibm for |x| < 2^30, which covers the measured maximum of 748 with a margin of about a million.

My versions return NaN for |x| ≥ 2^30 in both languages. V8 differs from fdlibm above 1e6 (it uses `kernel_rem_pio2`). No rule argument comes near that (measured).

### The JS version: `<scratch>/detmath.cjs` (measured, `<scratch>/dm_test.txt`)

- **Accuracy:** 0 bit differences against V8 over 1e6 inputs per range.
  - sin and cos: |x| ≤ pi/4, ≤ 10, ≤ 4000, log-uniform 1e-12..8e5, and near k·pi/2.
  - atan2: game ranges, unit vectors, log-uniform values, extreme ratios and small integers.
  - asin, hypot, and exp (2.3M inputs).
  - Special values: 0, -0, NaN, ±Inf, subnormals, MAX and pi.
  - Worst error against the true value is that of fdlibm (< 1 ulp).
- **Speed in Node** (ns per call, built-in versus `detmath`):

| function | built-in | detmath |
|---|---|---|
| sin | 17.1 | 61.2 (38.4 for \|x\| < pi) |
| cos | 23.3 | 48.2 |
| atan2 | 23.8 | 42.6 |
| asin | 17.0 | 22.5 |
| hypot | 16.7 | 23.0 |
| sqrt form | 8.2 | — |

- **Cost per fight:** about 3.5M hypot calls × 6 ns ≈ 21 ms, plus sin/cos at about 9 ms. That is negligible.

### JS and GDScript agree bit for bit (measured)

How the comparison was done:
1. `<scratch>/gen_in.cjs` wrote 601,566 cases as hex bit patterns to `gd/in.txt`, with the expected bits from `detmath.cjs` in `expect.txt`.
2. `<scratch>/gd/cross.gd` decoded each case with `PackedByteArray.decode_double` and ran `DetMathV8` (`<scratch>/gd/det_math_v8.gd`, 485 lines, written by `gen_gd.cjs`). Command: `Godot_v4.8-stable_win64_console.exe --headless --path <scratch>/gd --script res://cross.gd`. It took about 2.5 s.
3. It wrote the result bits as hex, and `<scratch>/compare.cjs` compared them with the expected bits.

Result: "detmath JavaScript vs detmath GDScript bit differences = 0". Cases per function:

| function | cases |
|---|---|
| sin | 140,027 |
| cos | 140,027 |
| asin | 50,027 |
| exp | 50,027 |
| atan2 | 110,729 |
| hypot | 80,729 |
| len (sqrt form) | 30,000 |

**Web build:** `<scratch>/gdweb/` was exported and run in headless Edge through `godot/trial/tools/webrun.cjs`. The SHA-256 of all `detmath` outputs was `cadff10c24fd831354c2e09a0ca885ab33a8ed747c41f93f7460a8ad7801d03e` in Node, Godot native and Godot web.

**Godot built-ins against V8 (measured):**
- sin differs in 16,080 cases, cos 16,079, asin 3,296, exp 4,638, atan2 17,245.
- `Vector2.length` differs in 80,436 of 80,729 cases (float32).
- Built-in hashes: native `86dc9aac…`, web `f393de4c…`, V8 `593f257c…`. All three differ.

**Details the port must copy (measured problems, now fixed):**
- atan2 for k > 60 with x < 0 needs V8's `m&=1`.
- The fabs in atan2 must be written `q<=0?0-q:q` to keep the sign of zero.
- `exp(1)` must return `2.718281828459045` (V8 returns `Math.E`; fdlibm returns `…455`).
- `_rem_pio2`'s n stays a float (`int(n)` overflowed on huge arguments).

---

## 3. BIT TRAPS

| site | risk | rule |
|---|---|---|
| GDScript float literals | Measured: fdlibm constants parse wrongly in 22/64 shortest forms, 25/64 17-digit forms and 28/64 21-digit forms, some by hundreds of ulps (e.g. `2.48015872894767294178e-5`). `9.33e-302` parses to 0. | Write every non-trivial constant as bits: `_d(0x…)` through `encode_s64`/`decode_double`. **Measured: all 177 non-integer or large literals in the 16 rules files parse correctly**, but use bits for maths constants anyway, and keep a test that checks them (`<scratch>/gd/lit.gd`). |
| GDScript hex literal ≥ 2^63 | Measured: refused with "Cannot represent…", and the script **keeps running with garbage values**. | Use the positive bit pattern and put the sign outside: `-_d(0x3FC…)`. |
| GDScript `-0.0` | Measured: reads as +0.0. | Make -0 by computation: `y * 0.0`, `-z`. |
| FMA | GDScript and V8 do not fuse `a*b+c` (measured indirectly: 0 differences over 601k cases whose kernels are full of `a*b+c`). The C++ compiler could fuse inside engine built-ins. | Do no rule maths through engine built-ins (Vector2, lerp, `move_toward`). Use plain float expressions. |
| int and float mixing (GDScript) | `int/int` divides as integers; JS always divides as floats. | Every rule variable is typed `float`; write `float(n)` before a division. |
| `>>>`, `\|0`, `Math.imul` (mulberry32, `daily` LCG, ids) | GDScript ints are 64-bit signed. | Mask with `& 0xFFFFFFFF` after every operation, and keep the sign handling of `\|0` explicit. Test the stream: 1e6 draws compared as hex. |
| `%` on negatives | JS `%` keeps the sign of the dividend. GDScript `fmod` does the same, but `posmod` and int `%` differ. | Use `fmod` for floats. Do not use `posmod`. |
| `Math.round` | JS rounds -2.5 to -2; GDScript `round` rounds halves away from zero (-3). | `floor(x+0.5)` in both. |
| floor of negatives, `~~x`, `\|0` truncation | `\|0` truncates toward zero; floor does not. | Keep each site's exact meaning in the port. |
| `toFixed` (tree `treeTotals` about line 193: rounding after every addition) | Decimal rounding. GDScript has no identical function. | Replace with integer tenths, or add the same rounding in both (`round(x*10)/10` is not identical to `toFixed`). Changes the account. |
| `parseInt` / `Number` on saves | Strings to numbers. | Account only. Use explicit decoding in Godot (CLAUDE.md: no built-in JSON). |
| NaN / Infinity | Terrain "unset" markers are NaN. Measured: 84 hypot calls had a NaN or Inf argument. | `detmath` keeps V8's NaN and Inf behaviour (measured). Replace the markers with `null` or a flag at the port. |
| `Math.max`/`Math.min` with NaN or undefined | JS gives NaN for any NaN argument. Godot `max` uses comparisons, and its result depends on argument order. | Write `a > b ? a : b` with a defined order in both. Audit `max(0, undefined)` uses such as `luck\|\|0`. |
| -0 | atan2 and sin of -0 return -0. | `detmath` keeps it (measured). The hash already distinguishes -0 (rec.cjs hashes float64 bits, read). |
| evaluation order | Draws inside one expression (e.g. `x+r()*a, y+r()*b`), and default arguments that draw. | Keep the left-to-right order in GDScript. Split multi-draw expressions into named locals in the JS first; that is a pure refactor. |
| `1/60` and `dt` | dt is a computed value. | Use the bits of `1/60` as one constant in both. |

---

## 4. ORDER

| site | why order matters | fix |
|---|---|---|
| game.js cavalry `sort(()=>random()-.5)` (about 422) and `evLanes` (about 1082) | The result **and the number of draws** depend on V8's sort algorithm. | Measured: `<scratch>/v8sort.cjs` writes out V8's short TimSort (a run count, then binary insertion). Over 200,000 sorts of lengths 2-8 with a seeded random comparator it gave 0 order differences and 0 draw-count differences against V8. That is a pure-refactor option, if the arrays stay under 64 items (not checked at these sites). The better fix is a seeded Fisher-Yates, which changes results. |
| terrain `terRefresh` stable sort by distance (about 101) | Ties need a stable sort; Godot's `sort_custom` is not stable (read). | Add an index as a tie-break, or use a written-out stable sort. |
| arts.js `eclipse` sort by hp (about 1548) | Ties. | Tie-break by foe id. |
| arts.js `artArsenal` sort (about 277) | UI only. | none |
| arts.js `artTick`: `Object.keys(p.weapons)` and `Object.keys(p.fused)` (about 810/816) | Weapon step order, so the order of draws and hits. | Order of first insertion. Integer-like keys come first in JS! The port must use an ordered list of weapon ids. |
| arts.js `artChoices` `Object.keys(arts)` weighted pick (about 464); `artCheckAwaken` (394); `artWaitingOn` (421); `artSummary` (480); `artRecipes` (489); `manualIds` (153/329) | The pick result depends on key order. | Use a fixed ordered id list from data. |
| game.js `evPick` `Object.keys(evDefs)` (about 1120) | Weighted pick. | Fixed ordered list. |
| game.js `runBank` `Object.entries(l.pages)` (about 1215); `runTrack` (1231) | Account totals; float addition order. | Fixed order. |
| game.js `runDmgTotal` for-in over `run.dmg` (about 107) | The order of float additions changes the hashed total. | Ordered list, or integer damage. |
| game.js `runTuneReset` for-in (36) | Assignment only. | Safe as it is (read). |
| vows.js `vowSum` (53); `vowTrim` (58: on ties the first key wins); `Object.keys(vowDefs)` (22) | Sum order and the tie winner. | Fixed order. |
| ascent.js `ascVow` for-in (44); `ascNextFloor` (142) | Pick order. | Fixed order. |
| meta.js `makeItem` `Object.keys(STATS)` (277); `gearTotals` (309-311); `metaCounts` (54); `metaRestore` (136-137) | Account draws and sums. | Fixed order. |
| tree.js `treeTotals` `Object.entries` with `toFixed` per addition (193) | Sum order plus decimal rounding. | Fixed order plus integer tenths. |
| arts.js `artStepSick`: walks the Set `artRun.sick` while deleting (about 708) | JS Sets survive deletion during a walk; Godot Dictionary or Array do not. | Walk a copy, or write a fresh list. |
| artsx1 `w.stk` Set: deletes during the walk (about 182) | Same. | Same. |
| terrain `terLive` Map: deletes during the walk (about 108) | Same. | Same. |
| game.js `runCull` splices `foes` during the `for-of` in `runMoveFoes` | A splice in a JS `for-of` skips the next item. The Godot port must copy that skip exactly, or both must change. | Mark the foe dead, then compact after the loop. This **changes results**: accept step. |
| arts.js `artZone` splice at the cap (oldest non-keep zone first) | The live `artZoneNow` snapshot already protects the walk. | Port the snapshot. |
| artsx0 `ax0AgePins` | Walks backward. | Safe (read). |
| artsx3 `ax3SeaFlood` splice (257) | Not checked in detail. | Review. |
| lightning, `evBlessings`, `ascDeal`, `ascGuardian`, `makeItem`: splice from pools | Pool index order. | Keep arrays, not dictionaries. |
| `run.seen`, `p.uniques`, `s.hits` Sets | Membership only, as read. If any are walked, it is in insertion order. | Port as ordered arrays or dictionaries (Godot dictionaries keep insertion order). |
| `delete`: `artForge`, `artVuln`, boss move fire (game.js about 409/417/434), `vowTrim`/`vowStep`, `metaItem`/`metaRestore` | Changes later key order. | Fixed order lists. |

---

## 5. OUTSIDE INPUTS

| site | effect | constant or argument |
|---|---|---|
| land.js `resize()`: `W=clientWidth/scale`, `H=clientHeight/scale` | Arena size in the rules. Today W=1250 for 775-1562 px widths, and H depends on the aspect ratio; the recorder uses 1280×720. **The browser fight is not reproducible across window sizes.** | Rule constants `RULE_W=1280` and `RULE_H=720` in the fight state. The view scales separately. This changes browser results but not the golden files. |
| game.js `spawn` (about 234) | Edge spawn ring. | RULE_W/H |
| game.js `master` (about 385) | Boss placement. | RULE_W/H |
| game.js `runMoveFoes` `hypot(W,H)` (about 451) | Leash distance. | RULE_W/H |
| game.js talisman pickup (about 857-858) | Placement. | RULE_W/H |
| game.js `evLanesAt` (about 1086) | Lane positions. | RULE_W/H |
| terrain `terVisible` (about 612) | View culling. | Leave it if it never decides rules. Not checked whether its result feeds a rule. |
| game.js `runFrame` (about 1826): `left=min(.06,max(0,(now-runLast)/1000)); while(left>1e-6){step=min(left,1/60);tick(step)…}` | Real time decides the number of steps and the **length of the last, shorter step**. | A fixed-step accumulator: whole 1/60 s steps only, with the remainder carried. Changes browser results; the headless recorder already uses fixed steps. |
| r3WarmWait writes `runLast` | Changes the next step. | Gone once the accumulator is in. |
| meta.js `metaNow` / `today` (Date) | Account (daily, bounties). | Pass `now` as an argument to account actions. |
| ascent.js (about 353) `performance.now` | UI debounce. | Not a rule (read). |
| game.js `start` (about 142) `matchMedia` | Announcement text only. | none |
| game.js stick from `pointer/scale` (about 190-193) | Input. | Turn it into a per-step command `(mx,my)` quantised in the fight's input. |

**Places where a shorter last step changes results (read):**
- thief `random()<dt*10` and rival `random()<dt*30`: the chance and the draw.
- `exp(-10*dt)` in `runMoveFoes`.
- artsx2 `ax2Step` `/dt>20` (about 17), and the `dt>0` check (about 11).
- artsx4 `ax4Momentum` `dt>0&&w.mv/dt>20` (about 39).
- Every timer crossing: `t-=dt; if(t<=0)`.
- Per-step "once" logic: terrain `hitT===time`, `artCooled`.
- The dps ring.

All of these are only safe with fixed steps.

---

## 6. THE HASH

**What `coop/parity/rec.cjs` hashes (read):** `time`, `kills`, `p.x`, `p.y`, `p.hp`, `p.xp`, `p.level`, `p.charges`, `run.jade`, `runDmgTotal`, the foe count, and per foe `x`, `y`, `hp`, `dead`, `kind`. Also drop `x`/`y` and hazard `x`/`y`.

**Not covered (read):**
- shots (`artRun.shots`), zones, statuses (`e.fx`, stun, slow, knockback `kx`/`ky`)
- weapon state (`artRun.ws`: cooldowns, stacks), `p.weapons` levels, `p.fused`, `p`'s other stats
- terrain (`ter.solids`, breaks, pools, seed), events (`run.ev`, `run.slots`)
- boss cast state, `runTune`, timers
- the level-up queue and offered choices, the draw counter
- the account (`nextId`, items)

Proposed sub-hashes per second (each a SHA-256 truncated to 8 hex digits, reported separately so that a mismatch names its subsystem):

| sub-hash | contents |
|---|---|
| H_player | everything in `p`, in a fixed field order (stats, weapons with level and cooldown, fused, charges) |
| H_foes | per foe: id, kind, x, y, hp, dead, fx, stun, slow, kx, ky, seed, timers |
| H_shots | `artRun.shots` and zones: owner, kind, x, y, vx, vy, t, hits |
| H_weapons | `artRun.ws`, `artRun.sick`, stacks |
| H_world | terrain solids and breaks, pools, hazards, drops, events, slots, boss cast |
| H_run | time, kills, jade, dmg total, `runTune`, the queue and choices |
| H_account | the account after the run is banked (end only) |

Counters per second:
- fight-stream draws (and cosmetic-stream draws, reported but not compared)
- steps
- spawns, hits, kills
- detmath calls per function (debug build only)

The first counter to differ shows where a split began, even before the positions differ.

---

## 7. ORDER OF CHANGES

**First, re-record a baseline:**
```
node coop/parity/rec.cjs --game <repo>   # 7 heroes x stages 0-5 x seeds 1-3 -> coop/parity/golden-new
node coop/parity/read.cjs --diff coop/parity/golden coop/parity/golden-new
```
- Measured: the live files reproduce golden today (14/14 seed-1 files byte-identical, and 42/42 with `detmath`).
- Commit the baseline after the other agent's fixes to r3core.js and arts.js land, because those may change it.

### Phase 0a: pure refactors

Each commit must keep all 42 golden files byte-identical. Line counts are estimated.

| step | change | files and lines touched |
|---|---|---|
| 1 | Add `detmath.js`, from `<scratch>/detmath.cjs` turned into a classic script (no other edits). Add `det_math_v8.gd` to the Godot project with the cross test. | new file, about 330 lines |
| 2 | Rule sin/cos/atan2/asin/hypot/exp → `detmath`. | game.js about 25, arts.js about 45, artsx0-4 about 30 together, terrain about 10, ascent/vows about 2 |
| 3 | Integer pow → V8-recorded table; `x**2` → `x*x`; `exp(-10*dt)` → constant; `tierMul` log → table. | game.js 4, ascent 3, vows 1, terrain 6, meta 1 |
| 4 | Fight stream as an object passed in (`run.rng`) in place of global `Math.random`, same mulberry32 and same order. The cosmetic draws still come from it. | about 85 sites |
| 5 | Ordered id lists for `Object.keys` in rule paths (same order as today's insertion order). | arts about 10, game 4, vows 3, ascent 2 |
| 6 | Sets and Maps walked through snapshots, where the result is provably the same. | arts 1, artsx1 1, terrain 1 |
| 7 | Rule W/H: read from fight state with 1280×720 (equal to the recorder's values). | game.js 6 |
| 8 | Optional: written-out V8 TimSort for the two random sorts (`v8sort.cjs`, measured equal). | game.js 2 |

### Phase 0b: changes results on purpose

Each step is a separate commit, re-recorded and judged with `accept.cjs` (100 bot fights per hero):

1. **Fixed-step accumulator in `runFrame`.** Headless is unchanged; only the browser changes.
2. **Split the streams: F, C and A.** Move the 12 cosmetic draws, `runNumber`, the thief spark and the rival ghost to C; account draws to A. **This is the riskiest step.**
3. Seeded Fisher-Yates in place of the two random-comparator sorts.
4. Mark-and-compact in place of the `runCull` splice during the walk.
5. Remove the draws whose value is never used (spawn `cd`/`seed`, `runDrop`).
6. Optional: hypot → `sqrt(x*x+y*y)`, about 2.6× faster.
7. `toFixed` in `treeTotals` → integer tenths; `rollRarity` fractional pow.
8. Remove the `shake` writes from terrain draw code; stop the page and sound draws from reading the fight stream.

After 0b, re-record golden once and freeze it as the reference for Godot.

**Two agents can work in parallel** once `detmath.js` is in (step 1):
- Agent A: game.js.
- Agent B: arts.js and artsx0-4.
- terrain/vows/ascent and meta/tree/data are small enough for either agent.

Each agent runs the 42-file check on its own files.

---

## 8. Not read or not checked

- Each of the 11 inventory files in `port/inventory/` was not compared item by item against the code. Only the random site counts (parity.md) and rngsites.json were cross-checked.
- Line numbers are from the live files during another agent's edits, so they are "about".
- I did not read every one of the about 62 rule-draw sites in arts and artsx; their meanings are grouped in the table.
- Whether the arrays sorted by the two random comparators can reach 64 items (V8's TimSort changes above 64): not checked.
- Rule W/H at real window sizes: the effect was read, not measured in a browser.
- The browser path (sound.js and r3terrain draws on the shared stream) was read, not measured.
- The 64-bit integer masking of mulberry32 in GDScript: not tested.
- `x**2` against `x*x` in V8: read, not measured.
- Binary exponentiation against `Math.pow`: not measured. The V8-table option avoids the question.
- `accept.cjs` was not run, so no phase 0b step has been tried.
- Only seed 1 was run with `--detmath` (42 files). Peril-5 runs were measured for ranges only.
- The web proof ran in headless Edge only; other browsers were not tested.

Main scratch files, all in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/determinism/`:
- `detmath.cjs`
- `gen_gd.cjs` and `gd/det_math_v8.gd`
- `gd/cross.gd`, `gen_in.cjs` and `compare.cjs`
- `gdweb/`
- `rec2.cjs`
- `scan.cjs`, with `random.tsv`, `math-class.tsv` and `sites-agg.tsv`
- `dm_test.txt`
- `consts.tsv`
- `gd/lit.gd`
- `trial_dm.cjs`
- `v8sort.cjs`
