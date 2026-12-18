# Hero weapons inventory (artsx0.js to artsx4.js)

**Part:** the 7 heroes' exclusive weapons in `artsx0.js` to `artsx4.js`: 10 weapons, 3 passives and 10 unions, plus their helpers, small tables, registration blocks and hooks. Heroes 0 to 3 have their exclusives in files x0 and x1; heroes 4, 5 and 6 have one file each.

**Size (measured):** 2,068 lines. About 1,281 lines are rules, about 625 are Classic 2D drawing (dropped in the port) and about 162 are the registration blocks (data). The rule code holds about 781 written-in numbers other than 0 and 1.

**Most likely to go wrong:** order. The kits share module-level scratch variables, queue closures that keep values from when they were queued, call `Math.random` for things that only look cosmetic, and fire kill, ward and dash hooks from inside the engine's loops. A port that keeps the arithmetic but changes when or in what order these run will drift off the JS state hash within seconds.

---

## A. What this part does

These files add the hero-locked arts that are unlocked by hero level or stars, with no change to the engine except a few hooks. They do this in five layers:

- **Weapons and unions:** each weapon is a kit `artKits[id](w,lv,dt,awake)` and each union is `artUnions[id](w,dt)`, both called every step by `artTick` (arts.js).
- **Hooks:** handlers pushed into the 11 `artX` lists, which arts.js and game.js call at init, tick, dash, kill, struck (every hit), ward, damage multiplier, and draw time.
- **Primitives:** all damage goes through engine calls (`artDeal`, `artBlast`, `artEach`, `artShoot` with steer and onHit callbacks, `artZone`, `artLater`, `artIgnite`, `knock`, `heal`).
- **Per-foe statuses:** fields kept in `e.fx` (lit, pin, open/exposed, thorn stacks, indictment).
- **Shared hero mechanics:** a movement tracker for Su Wanqing, a path and polygon closer for Lu Mo, momentum and speed bonuses for Yan Zhaoxue, and cases (charged foes) for the Writ and the Ledger.

Each file ends with one guarded block that registers the cards (`arts`, `fusions`), kits, look tables and hooks.

**Heroes per file (measured, from the live tables):**

| File | Hero | Weapons | Passive | Unions |
|---|---|---|---|---|
| artsx0 | 0 Lin Yue | needle (★2, awakener swift) | none | loom = sword+needle (★4) |
| artsx0 | 1 Mei Lan | parasol (★2, rhythm) | none | waltz = fan+parasol (★4) |
| artsx1 | 2 Shen Wu | lantern (★2, goldbell) | none | dawn = staff+lantern (★4) |
| artsx1 | 3 Gu Feng | thorn (★2, mark) | none | briar = daggers+thorn (★4) |
| artsx2 | 4 Su Wanqing | chord (level 3, giant), hush (★2, calm) | calm (level 6) | duet = guqin+chord (level 10), echo = guqin+hush (★4) |
| artsx3 | 5 Lu Mo | loop (level 3, scholar), writ (★2, inkstone) | inkstone (level 6) | inksea = brush+loop (level 10), ledger = brush+writ (★4) |
| artsx4 | 6 Yan Zhaoxue | ram (level 3, swift), parry (★2, banner) | banner (level 6) | gallop = ringdao+ram (level 10), gate = ringdao+parry (★4) |

**Counts (measured):** `arts` has 53 entries (28 weapons); this part adds 13 (10 weapons, 3 passives). `fusions` has 18; this part adds 10. All 10 kits and 10 unions are registered. The three passives have `artPassiveFx` entries that do nothing.

**What the base engine special-cases for these heroes (read):**

| Where | What |
|---|---|
| arts.js `artWardArts` (about line 211) | `parry` and `gate` are never offered under the Vow of the Single Breath. |
| arts.js `artOnHit` (about line 783) | A crit from src `gallop` or `gate` sets `artRun.ringCrit` (read by `ax4CritRing`). |
| arts.js `artKits.guqin` (about line 948) | Reads `artRun.calm`, which hero 4's calm passive writes, so Quiet Mind also speeds up the base guqin. |
| arts.js `artInkDot` | Reads `artRun.ws.brush` (or `{n:0}`). `ax3Trail` recreates `ws.brush` after the brush is forged away, so the Dragon-and-Snake counter keeps going. |
| arts.js `artRingRoar` | Sets `artRun.roared`, which the banner passive reads. |
| arts.js `artZone` | The `keep` flag (zones that survive the zone cap), used by the loop fire and the ink seas. |
| arts.js `artUnderFx` | Gets `'chordring'` added at registration. |
| arts.js load handler (about line 327) | Rebuilds `manualIds` after the artsx files load, and wires `gameOn('hit'/'ward'/'hurt')` to `artX.struck/ward/hurt`. |
| arts.js `artOnDash` | Calls `artRingDash` only while `p.weapons.ringdao` is held and `artFinalStroke` only while `p.weapons.brush` is held. After forging, artsx3 and artsx4 copy these behaviours for the unions. |
| `r3hero6.js` (about line 340) | The hero model's ring count falls back from `ws.ringdao` to `ws.gallop` to `ws.gate`. |

## B. STATE

**Module-level state** (lives for the page unless noted; none of it is saved):

| Name | Shape (W = whole number, F = fraction) | Written by | Read by | Lives | RULE/VIEW |
|---|---|---|---|---|---|
| `ax0CutW, ax0CutDmg F, ax0CutKey str, ax0CutCd F, ax0CutSrc str` | scratch | ax0Needle, ax0Loom, ax0Line | ax0Cut | step | RULE |
| `ax0M` | [0,1,1.35,1.35,1.6,2.0] F | const | needle, parasol | page | RULE (table) |
| `ax0Score` | 6 × W (−1 = taken) | ax0Crowd | ax0Crowd | call | RULE |
| `ax0PX, ax0PY, ax0PF` F | pull centre and force | ax0ParasolPull, ax0Waltz | ax0PullOne | call | RULE |
| `ax0RainDmg F, ax0RainSlow F` | scratch | ax0Waltz | ax0RainOne | call | RULE |
| `ax0AX, ax0AY` | arc point | ax0Arc | drawing | frame | VIEW |
| `ax1Quiet` | {quiet:true} | const | lantern, dawn | page | RULE (hit options; crit is still rolled) |
| `ax1Deg` | π/180 | const | lantern, dawn | page | RULE |
| `ax1PickE` (foe refs), `ax1PickD` (F) | arrays that only grow; tail set to null | ax1Pick | ax1Thorn | page; stale refs survive between runs | RULE |
| `ax1Grads` | gradient cache | ax1Grad | drawing | page | VIEW |
| `ax2S` | {on bool, x F, y F, still F s, move F s, moving bool, dashT F time} | ax2Step, ax2Init, ax2Dash | chord, hush, duet, echo, ax2Still, ax2DrawAuras, **r3artx2.js** (still) | page; reset by ax2Init and the first step | RULE |
| `ax2K` | {x,y,f,stun} F | ax2Blast | ax2Push | call | RULE |
| `ax2D` | {dmg F, src, slow F} | ax2Dome | ax2DomeHit | call | RULE |
| `ax2M` | function: lv → [0,1,1.25,1.25,1.25,1.5] | const | chord, hush | page | RULE |
| `ax3PX, ax3PY` | Float64Array(64) | ax3Close | ax3Shape, Inside, NearEdge, Enclosed, PolyCopy | between a closing and its use | RULE |
| `ax3N` W, `ax3CX/CY` F, `ax3Area` F | polygon results | ax3Close, ax3Shape | loop, inksea | same | RULE |
| `ax3Dashed` bool | was the closing point laid while dashing | ax3Close | ax3Loop, **ax3SeaFlood** (also on the first flood at forging: a stale value, which can come from an earlier run; see L) | page | RULE |
| `ax3In` | foe refs | ax3Enclosed | loop, inksea | call | RULE |
| `ax3Ign` F | scratch | ax3Writ | ax3WritEach | call | RULE |
| `ax3Crit` | {crit:true} | const | writ, ledger | page | RULE |
| `ax3Dash8, ax3NoDash` | dash pattern | const | drawing | page | VIEW |
| `ax4M` | [0,1,1.25,1.25,1.25,1.5] | const | ram, riposte | page | RULE |
| `ax4T` | {dmg F, src, key, cd F, hx F, hy F, push F, stun F, n W, col} | ax4TrampleAll, ax4DashCut | ax4Trample, ax4Cut | call | RULE (col is VIEW) |

**State on `artRun`** (lives for one run; `artFresh` replaces it):

| Field | Shape | Written | Read |
|---|---|---|---|
| `artRun.calm` | F seconds of stillness left | ax2Step | ax2Still, ax2Echo, base guqin kit, ax2DrawAuras, r3artx2 |
| `artRun.ax2Calm` | F multiplier now applied to dmgMul (1 or 1+.04·lv) | ax2Step | ax2Step |
| `artRun.ax4` | {spd:{ram F, banner F, gallop F} (speed added), dmgF F} | ax4Init, ax4St, ax4Speed, ax4Tick | same |
| `artRun.roared` | F time of the last roar | ax4Init, riposte (awakened), gallop roar, gate roar and counter, arts.js artRingRoar | ax4Tick, ax4DrawBanner, r3artx4 |
| `artRun.ringCrit` | bool | ax4Cleave (sets false), arts.js artOnHit | ax4CritRing |
| `artRun.ws.brush` | {t,n} created by ax3Trail | ax3Trail, artInkDot (n++) | artInkDot |

**Per-weapon state `w = artRun.ws[id]`** (lives for the run; starts as `{t:0,n:0}` from artGrant or artForge; deleted when the weapon is forged away):

| id | Fields (type) | RULE / VIEW |
|---|---|---|
| needle | pins [{x F, y F, t F, max F}], idle F, n W, tossT F, fire bool; k F (time of the last cut), sp [16×{x,y,t}], si W | pins, idle, n, tossT, fire: RULE. k, sp, si: VIEW, but written by rule code (ax0Cut, ax0Spark); r3artx0 reads k and sp. |
| loom | pins (up to 12), n W, t F; k, sp, si | same as needle |
| parasol | t F, n W (n unused) | RULE. The open parasols are `artRun.zones` with look 'parasol' and fields rot, pull. |
| waltz | par[2] {x,y,toss F,fx,fy,tx,ty, rot F (VIEW, but drawn from the random stream)}, beat F, turn W 0/1, k F, rk F, odd bool, t F | RULE |
| lantern | a F radians, half F, r F, n W, k F, lit W, fl F (flare bucket ≤ 6), flash F, beatT F | RULE; r3artx1 reads a, half, r, flash |
| dawn | a, half, r, sr, sh F, n W, k F, fl F (≤ 8), t F | RULE |
| thorn | t F | RULE |
| briar | t F, fl F (blade bucket ≤ 36), stk Set(foe) ≤ 300, gc F | stk and gc: VIEW support (only drawing reads stk). Rest RULE. |
| chord | c F 0..1, n W, fire | RULE; r3artx2 reads c |
| hush | r F 0..1, R F, x, y, k F, n W, pops F | RULE; r3artx2 reads r, R, x, y |
| duet | notes F, m W, wn W, t F | RULE; r3artx2 reads notes |
| echo | r, R, x, y, k, n W, mv F, pops F, t | RULE |
| loop | pts [{x,y,t,dash bool}] (pooled objects), pool, d F, hold F, px, py, fire | RULE; r3artx3 reads pts |
| writ | cases [{foe ref, t F, T F, need F, hp0 F, now bool, slot W}], pool, wait F, streak W | RULE; r3artx3 reads cases |
| inksea | everything loop has, plus tx, ty, td F, still F, heavy F, t, seas [zone refs] | RULE |
| ledger | the trail fields, plus cases, pool, waits [3 F], tally W | RULE |
| ram | m F, hx, hy F (unit vector), hold F, hits W, lit bool, spd F, lx, ly, mv F, beat F | RULE; r3artx4 reads m, hx, hy |
| parry | up bool, left W, t F | RULE |
| gallop | the momentum fields, plus rings W 0..9, dist F, surge F, t | RULE |
| gate | rings W, g W 0..2 (guards), fury F, lit W, echo F, ea F, t | RULE |

**Per-foe fields this part adds in `e.fx`** (live for the foe):

- lit W and litT F: lantern and dawn.
- pinNo F (pin immunity until) and pinT F (pinned until): thorn and briar.
- openT F (exposed until): thorn and briar. The engine's `artDeal` reads it.
- thornL W, thornD F, thornDur F: the Larder leap.
- th W 0..6: briar stacks.
- ind F (indicted until): ledger.
- Per-foe cooldown keys in `fx.cd`: needle, loom, waltz, qinRing, ringDash, ram, gallop, plus the zone looks parasol, loopfire, inksea.

Foe fields written: `e.slow`, `e.stun`, and `e.kx`/`e.ky` through `knock`.

**Hazard fields written:** `h.life=0` and `h.dmg=0` on missiles (dome dissolve).

**Hero fields written:**
- `p.dmgMul` (calm, banner)
- `p.speed` (ram, banner, gallop)
- `p.ward` (parry, gate)
- `p.cool` (loop level 5)
- `p.hp` (Still Water, written directly)

## C. FUNCTIONS

### artsx0.js

**Rule functions:**

| Function | About line | Lines | Kind | What it does | Called from | Calls into other files |
|---|---|---|---|---|---|---|
| ax0Cut | 9 | 6 | RULE (+ sparks) | Per-foe cooldown, then damage; stamps w.k and a spark | artEachInLine | artCooled, artDeal |
| ax0Spark | 16 | 4 | VIEW state in rule code | Ring of 16 spark slots | ax0Cut | none |
| ax0Line | 20 | 6 | RULE | Segment pin→hero or pin→pin; skipped if shorter than 1 | ax0Needle, ax0Loom | artEachInLine |
| ax0Recall | 27 | 4 | RULE | Shoots a returning pin back to the hero | NeedlePlant, AgePins, LoomPin | artShoot, artReturning |
| ax0AgePins | 32 | 7 | RULE | Ages pins backwards; recalls dead or out-of-reach pins | Needle, Loom | none |
| ax0NeedlePlant | 43 | 15 | RULE | Plants a pin, small blast, Thousand Blades ring | Dash hook, toss closure | artBase, artStep, artBlast, artVfx, artShoot |
| ax0NeedleDash | 59 | 5 | RULE | artX.dash: plants at the hero | artOnDash | none |
| ax0Needle | 64 | 23 | RULE | Needle kit | artTick | artNearest, artVfx, artLater |
| ax0LoomPin | 90 | 5 | RULE | Pin, cap 12 | ShuttleSteer, Loom | none |
| ax0ShuttleSteer | 96 | 6 | RULE | Shot steer: a shuttle at end of life plants a pin | artStepShot | artVfx |
| ax0Loom | 102 | 18 | RULE | Loom union | artTick | artHeroD, artNearest, artVolley, artAngleTo |
| ax0Crowd | 125 | 26 | RULE (random through artRandomFoes) | Crowd picker | Parasol, Waltz | artRandomFoes |
| ax0PullOne | 153 | 1 | RULE | Pull callback | artEach | artPull, which calls knock |
| ax0Stun6, ax0Stun5 | 154 | 2 | RULE | Stun callbacks | artBlast | none |
| ax0ParasolPull | 159 | 4 | RULE | Zone onTick pull | artStepZone | artEach |
| ax0ParasolOpen | 163 | 7 | RULE (one random draw) | Makes the parasol zone and queues the snap | artLater closure | artZone, artLater |
| ax0ParasolSnap | 170 | 12 | RULE | Snap blast; awakened petals | artLater closure | artBlast, artVfx, artFlag, artShoot |
| ax0Parasol | 182 | 11 | RULE | Parasol kit | artTick | artVfx, artLater |
| ax0RainOne | 197 | 5 | RULE | Rain damage-over-time and slow | artEach | artCooled, artDeal |
| ax0WaltzPetals | 202 | 14 | RULE | Petal exchange | ax0Waltz | artShoot, artVolley |
| ax0Waltz | 216 | 45 | RULE (2 random draws at init) | Waltz union | artTick | artBlast, artVfx, artEach, artDue |

**Drawing functions (VIEW, dropped):** ax0DrawParasol (264), ax0DrawRain (297), ax0DrawSwirl (306), ax0DrawPin (312), ax0DrawThreads (327), ax0DrawHeld (345, artX.held), ax0DrawAuras (376, artX.auras), the `ax0ShotLooks` entries needle and shuttle, `ax0ZoneLooks.parasol`, ax0Arc (415), and the `ax0FxLooks` entries needleplant, needletoss, parasoltoss and parasnap.

### artsx1.js

**Rule functions:**

| Function | About line | Lines | Kind | What it does | Called from | Calls into other files |
|---|---|---|---|---|---|---|
| ax1Face | 12 | 7 | RULE | Turns w.a toward (p.dx, p.dy) at 5 rad/s | Lantern, Dawn | artAngleDiff |
| ax1Light | 20 | 6 | RULE | Counts consecutive beam ticks on a foe | Lantern, Dawn | none |
| ax1Lantern | 29 | 26 | RULE | Lantern kit | artTick | artStep, artBase, artInArc, artDeal, artIgnite, artFlag, heal |
| ax1LanternKill | 56 | 9 | RULE | Awakened flare when a lit foe dies | ax1Kill | artVfx, artBlast |
| ax1Dawn | 68 | 36 | RULE | Dawn union | artTick | artHeroD, artInArc, artDeal, artIgnite, artDue, knock, terStrike, heal |
| ax1DawnKill | 105 | 9 | RULE | Dawn flare | ax1Kill | artBlast |
| ax1Pick | 117 | 16 | RULE | n nearest foes, unpinned first | ax1Thorn | none |
| ax1Thorn | 133 | 11 | RULE | Thorn kit | artTick | artDue, artBase, artStep |
| ax1ThornShot | 144 | 4 | RULE | Homing thorn shot | Thorn, ThornKill | artShoot, artHoming |
| ax1Pin | 149 | 9 | RULE | Pin with 2.5 s immunity | ThornHit, Stack | artVfx (with a foe reference) |
| ax1ThornHit | 158 | 7 | RULE | Shot boom: expose, store the leap, damage, pin | artStepShot | artDeal |
| ax1ThornKill | 166 | 9 | RULE | Larder leap | ax1Kill | artNearest |
| ax1Briar | 178 | 15 | RULE | Briar union | artTick | artNearest, artDue, artShoot |
| ax1Stack | 194 | 10 | RULE | onHit: thorn stack, expose, pin | artStepShot | none |
| ax1BriarKill | 205 | 13 | RULE (one random draw) | Burst of blades | ax1Kill | artShoot, artVfx |
| ax1Kill | 219 | 6 | RULE | artX.kill dispatcher | artOnKill | none |

**Drawing functions (VIEW, dropped):** ax1Grad, ax1DrawBeam, ax1Auras, ax1DrawLantern, ax1Held, ax1ShotThorn, ax1FxFlare, ax1FxPin (this one writes `f.life=0` on a vfx record), ax1FxSweep, ax1FxBurst.

### artsx2.js

**Rule functions:**

| Function | About line | Lines | Kind | What it does | Called from | Calls into other files |
|---|---|---|---|---|---|---|
| ax2Step | 10 | 17 | RULE | Movement tracker and Quiet Mind | artX.tick | none (writes p.dmgMul) |
| ax2Still | 28 | 1 | RULE | still ≥ .5 or calm > 0 | Duet, Echo, StillWater | none |
| ax2Init | 29 | 1 | RULE | Resets the tracker | artX.init | none |
| ax2Dash | 30 | 1 | RULE | Stamps dashT | artX.dash | none |
| ax2Push | 34 | 4 | RULE | Knock and stun callback | artBlast | knock |
| ax2Blast | 38 | 4 | RULE | artBlast with push and stun | chord, hush, duet, echo | artBlast |
| ax2DomeHit, ax2Dome | 43, 47 | 8 | RULE | Dome damage-over-time and slow | Hush, Echo | artEach, artDeal |
| ax2Dissolve | 52 | 13 | RULE | Kills missile hazards inside the dome | Hush, Echo | reads and writes game.js `hazards` |
| ax2PullHit | 65 | 1 | RULE | Pull 30 toward the hero | artBlast | artPull |
| ax2QinRings, ax2QinRing | 67, 71 | 12 | RULE | Four rings credited to the union | ax2Duet | artLater, artEach, artCooled, artDeal |
| ax2StillWater | 79 | 3 | RULE | Heals by direct write to p.hp | Duet, Echo | artFlag, artTune |
| ax2Chord | 86 | 22 | RULE | Chord kit | artTick | artBase, artVfx, artLater, artBlast |
| ax2Hush | 111 | 11 | RULE | Hush kit | artTick | none |
| ax2HushBreak | 122 | 13 | RULE (2 random draws) | Dome shatter | ax2Hush | artVfx, artShoot |
| ax2Duet | 138 | 14 | RULE | Duet union | artTick | artDue, artNearest, artVolley |
| ax2DuetBurst | 152 | 14 | RULE (one random draw if no target) | Note burst | ax2Duet | artShoot |
| ax2Echo | 169 | 23 | RULE | Echo union | artTick | artVolley |
| ax2EchoBreak | 192 | 7 | RULE (one random draw) | Echo dome shatter | ax2Echo | artVfx; walks artRun.shots |
| ax2Rebound | 201 | 10 | RULE | Shot steer: rebounds a wave inside the dome | artStepShot | artWaveGrow, artVfx |

**Drawing functions (VIEW, dropped):** ax2Arc, ax2DrawDome, ax2DrawAuras, ax2DrawHeld, and the `ax2Fx` entries chordring, hushbreak, hushpop and echoflash.

### artsx3.js

**Rule functions:**

| Function | About line | Lines | Kind | What it does | Called from | Calls into other files |
|---|---|---|---|---|---|---|
| ax3PathStep | 16 | 19 | RULE | Samples the path every 26 units; detects a closing | Loop, Inksea | none |
| ax3PathClear | 35 | 4 | RULE | Clears the path into the pool | PathStep | none |
| ax3Close | 41 | 19 | RULE | Segment intersection, oldest first; minimum area 3000 | PathStep | none |
| ax3Shape | 61 | 11 | RULE | Shoelace area, centroid, falls back to the box centre | Close | none |
| ax3Inside | 72 | 8 | RULE | Ray cast | Enclosed | none |
| ax3NearEdge | 80 | 9 | RULE | Distance to the edge < tol | Enclosed | none |
| ax3Enclosed | 90 | 11 | RULE | Fills ax3In | Loop, Inksea | none |
| ax3PolyCopy | 101 | 5 | VIEW data | Flat points for vfx and zones | Loop, Inksea | none |
| ax3EdgeTol | 106 | 1 | RULE | 14, or 20 with Wet Ink | Loop, Inksea | artFlag |
| ax3Loop | 109 | 27 | RULE | Loop kit | artTick | artZone, artLater, artBlast |
| ax3CaseOpen, ax3CaseDrop, ax3Charged | 138–152 | 15 | RULE | Case pool | Writ, Ledger | none |
| ax3Accuse | 155 | 17 | RULE | Picks the accused | Writ, Ledger | reads game.js `boss` |
| ax3Boss | 172 | 1 | RULE | The `boss` global or null | none | none |
| ax3WritEach | 173 | 4 | RULE | Verdict slow and burn | artBlast | artIgnite |
| ax3Writ | 177 | 34 | RULE | Writ kit | artTick | artDeal, artBlast, artVfx, artTune |
| ax3Trail | 213 | 17 | RULE | Awakened-brush trail and flick for both brush unions | Inksea, Ledger | artInkDot, artInkFlick |
| ax3SeaTick | 230 | 5 | RULE | Sea zone onTick: 2 ink drops | artStepZone | artVolley, artInkHit |
| ax3Inksea | 235 | 18 | RULE | Inksea union | artTick | none |
| ax3SeaFlood | 253 | 10 | RULE | Sea zone, at most 2 | Inksea | artZone |
| ax3Ledger | 265 | 41 | RULE | Ledger union | artTick | artDeal, artBlast, artInkDot, artEach |
| ax3BookClose | 306 | 5 | RULE | Book-close hit | artEach | artDeal |
| ax3Struck | 312 | 5 | RULE | artX.struck: indicts | gameEmit('hit') | none |
| ax3Dash | 319 | 17 | RULE | artX.dash: Final Stroke for the unions | artOnDash | artInkDot |
| ax3Mul | 338 | 4 | RULE | artX.mul: inkstone multiplier | artXMul in artDeal | none |

**Drawing functions (VIEW, dropped):** ax3DrawPath, ax3DrawCases, ax3DrawTags, ax3DrawHeld, ax3PolyPath, ax3Seal, the `ax3ZoneLooks` entries loopfire and inksea, and the `ax3FxLooks` entries loopseal, verdict, acquit and bookclose.

### artsx4.js

**Rule functions:**

| Function | About line | Lines | Kind | What it does | Called from | Calls into other files |
|---|---|---|---|---|---|---|
| ax4St | 13 | 3 | RULE | Lazy artRun.ax4 | Speed, Tick | none |
| ax4Speed | 17 | 7 | RULE | Applies the difference to the speed bonus | ram, gallop, banner | none |
| ax4LightSword | 25 | 4 | RULE | Lights rings on a held ringdao | ram, riposte | none |
| ax4Escort | 30 | 1 | RULE | ★3 heal of 2 per foe struck, up to 14 | riposte, roars, counter | heal |
| ax4Momentum | 34 | 18 | RULE | Momentum and heading | Ram, Gallop | none |
| ax4Trample, ax4TrampleAll | 53, 62 | 16 | RULE (vfx gate uses screen size) | Trample | Ram, Gallop | artEach, artCooled, artDeal, knock, artVisible |
| ax4RamR, ax4GallopR | 69, 70 | 2 | RULE | Trample radius | kits; r3artx4 | none |
| ax4Ram | 73 | 11 | RULE | Ram kit | artTick | none |
| ax4ParryCd | 86 | 1 | RULE | max(4, (7 or 9)/haste) | Riposte | none |
| ax4Parry | 87 | 8 | RULE | Guard kit | artTick | none |
| ax4ParryHit, ax4ParryHitAw | 96, 97 | 2 | RULE | Stun, knock, roar hit | artBlast | knock, artRoarHit |
| ax4Riposte | 98 | 12 | RULE | Riposte | ax4Ward | artBlast, heal, artVfx |
| ax4Tick | 113 | 9 | RULE | artX.tick: ram cleanup and banner | artTick | none |
| ax4Cleave | 124 | 11 | RULE | Arc cleave | Gallop, GateCleave | artInArc, artDeal, knock |
| ax4CritRing | 135 | 1 | RULE | 2 if Ring Song and a crit this cleave, else 1 | none | artFlag |
| ax4Cut, ax4DashCut | 136, 140 | 9 | RULE | Wind Step cut along the dash line | ax4Dash | artEachInLine |
| ax4Stun7, ax4Stun8 | 145 | 2 | RULE | Stun and roar hit | artBlast | artRoarHit |
| ax4Gallop | 149 | 18 | RULE | Gallop union | artTick | none |
| ax4GallopRoar | 167 | 9 | RULE | Six-ring roar | Gallop | artBlast, artShoot |
| ax4GateLight | 178 | 6 | RULE | Rings and guards | GateCleave, Dash | none |
| ax4GateCleave | 184 | 6 | RULE | Cleave and crescent | Gate | artShoot |
| ax4Gate | 190 | 16 | RULE | Gate union | artTick | none |
| ax4GateRoar | 207 | 6 | RULE | Nine-ring roar | Gate | artBlast |
| ax4GateCounter | 214 | 8 | RULE | Spent-guard roar | ax4Ward | artBlast |
| ax4Init | 224 | 1 | RULE | artX.init | artInit | none |
| ax4Ward | 225 | 6 | RULE | artX.ward | gameEmit('ward') inside hurt() | none |
| ax4Dash | 231 | 11 | RULE | artX.dash | artOnDash | none |

**Drawing functions (VIEW, dropped):** ax4DrawWedge, ax4DrawBanner, ax4DrawAuras, ax4DrawGuard, ax4DrawRings, ax4DrawHeld, ax4FxRiposte, ax4FxRamHit.

**Registration blocks** (data, about 30 lines each): `x0` at about line 449, `x1` 346, `x2` 297, `x3` 485, `x4` 339. Each is guarded by `typeof artX!=='undefined'`; x2 also checks `arts`.

## D. ORDER

**Run start** (game.js start, then `artInit(p)` at about line 137; read):
1. `artRun=artFresh()`.
2. The signature weapon is granted and `ws[sig]={t:0,n:0}` is created.
3. `startWith` grants.
4. `artCheckAwaken`.
5. `artX.init` in order: **ax2Init** (`ax2S.on=false`, `dashT=-9`), then **ax4Init** (`roared=-9`, `ax4={spd:{0,0,0},dmgF:1}`).

The x0, x1 and x3 weapons initialise lazily on their first kit call (`w.pins===undefined`, `w.cases===undefined` and so on). `ax2S.still`, `move` and `moving` reset on the first ax2Step.

**Between steps (input):** `dash()` runs from a key or pointer handler, outside `tick`. It only runs while `state==='running'` and `p.charges>0`. Order inside:
1. Charges, `p.dash=.17` and i-frames are set.
2. `artOnDash`:
   1. `p.passives.rhythm` sets flow.
   2. Shade volley.
   3. `artRingDash` if ringdao is held.
   4. `artFinalStroke` if the brush is held and the hero is Lu Mo ★3.
   5. `artX.dash` in order: **ax0NeedleDash**, **ax2Dash**, **ax3Dash**, **ax4Dash**.
3. The Cloud gear effect.
4. `gameEmit('dash')`.

All of this happens at the hero's position before the dash moves her. Moving happens in the next `runPlayer`. In the port this becomes a command applied at the start of a step, at the same point.

**Each step** (game.js `tick`; read):
1. If `state!=='running'`, return. Paused and choosing states run nothing in this part, and no timers advance.
2. `time+=dt`, director, events.
3. `runPlayer`: moves p, `p.dash-=dt`, recharge, shield ward re-arm (`wardT`).
4. `runMoveFoes`: contact calls `hurt()`. If `p.ward`: `p.ward=false`, `p.inv=.4`, then `gameEmit('ward')` → **ax4Ward** → `ax4Riposte` (if parry is up) and then `ax4GateCounter` (if gate has a guard). These blasts can kill, which runs the kill hooks.
5. `runHazards`: a missile can call `hurt()` → the same ward path.
6. `artTick(dt)`:
   1. `artRun.volts=6`; `artRhythm`.
   2. `artX.tick` in order: **ax2Step** (hero 4 only; updates ax2S, artRun.calm, p.dmgMul), then **ax4Tick** (ram speed cleanup, banner dmgMul and speed).
   3. Kits in `Object.keys(p.weapons)` order, which is grant order with the signature first. Each kit is followed by `if(w.t>t0||w.fire)` → `artEmit('fire',id)`.
   4. Unions in `Object.keys(p.fused)` order (forge order), with the same fire emit.
   5. Goldbell.
   6. Shots, in list order: `for(const s of artRun.shots)` → `artStepShot`: `age+=dt`, `life-=dt`, **steer** (ax0ShuttleSteer, ax2Rebound, artReturning, artHoming, artWaveGrow, artWaveEcho), then return if `life<=0`, then move, then for each foe: boom (ax1ThornHit) or deal then onHit (ax1Stack, artPetalHit, artWavePush, artInkHit). Shots that kill handlers add during this loop (ax1ThornKill, ax1BriarKill) are **stepped in the same loop**. `artKeep(shots)` follows.
   7. Zones: a snapshot taken at the start is stepped. Each zone does its damage pass and then `onTick` (ax0ParasolPull, ax3SeaTick, artInkBurst). Zones created during this wait for the next step.
   8. `artStepLater`: due entries are removed first, then run in queue order (ParasolOpen, ParasolSnap, chord second ring and echoes, Mountain Echo pull, qin rings, loop second strike, needle toss). An entry queued with t=0 in the kits phase runs this same step.
   9. `artStepSick` (burns).
   10. vfx age.
7. `runKeep(foes)`, master and death checks, collect, level-up.

**Inside any hit** (`artDeal` → `hit`):
1. Multiplier: Mark, then `artX.mul` (**ax3Mul**).
2. `hit` rolls the crit (a random draw if `opts.crit` is undefined).
3. `artOnHit` (inscriptions; `ringCrit` for gallop and gate).
4. `gameEmit('hit')` → **ax3Struck**.
5. If hp ≤ 0: `kill` → `artOnKill` (ghost, lotus random, fire spread, then `artX.kill` → **ax1Kill**) → `gameEmit('kill')`.

**Order inside each kit** is given in section J, entry by entry, because it matters for matching.

**Run end:** nothing in this part runs. `artRun` is replaced at the next `artInit`. What survives the run (page-level): `ax2S` (all fields), `ax3Dashed`, `ax1PickE` and `ax1PickD`, `ax0CutW`, `ax3In` (emptied after use), and `ax4T`.

## E. RANDOM DRAWS (all `Math.random`; read; direct call sites measured with grep: 7)

| Function | What it decides | Gameplay or cosmetic | When drawn |
|---|---|---|---|
| ax0ParasolOpen | `z.rot` start spin | Cosmetic, but in the rule stream | Every parasol opened (0.35 s after the toss) |
| ax0Waltz (init) | `par.rot` × 2 | Cosmetic, in the rule stream | Once, on the waltz's first step |
| ax0Crowd → artRandomFoes | Which up to 6 foes are candidates (partial Fisher–Yates) | Gameplay | `min(6, living foes within range)` draws per call. Parasol calls it every step while due (w.t=0) and foes are in 380; waltz every step while the hop is due and foes are in 420. **When nothing is picked the timer is not reset, so it draws again on the next step.** |
| ax1BriarKill | `a0`, the ring angle of the burst blades | Gameplay | On each riddled foe's death with blades left in the bucket (n>0) |
| ax2HushBreak | `spin` of the vfx | Cosmetic, in the rule stream | Each break with r ≥ .3, **before** the next draw |
| ax2HushBreak | `turn`, the wave ring angle | Gameplay | Only when awakened, after the spin draw |
| ax2DuetBurst | Burst angle | Gameplay | Only when no foe is within 420 |
| ax2EchoBreak | `spin` of the vfx | Cosmetic, in the rule stream | Each break with r ≥ .5 |

**Indirect draws through engine calls:**
- Every `artDeal` whose options carry no `crit` rolls a crit in `hit()`. This includes `ax1Quiet`. It does not include `artDotOpts`, `ax3Crit`, or exposed foes (open → crit:true).
- Briar burst blades have `crit:1`, so `artStepShot` draws `Math.random()<min(.9,p.crit+1)` on each hit, before `hit()`. Their exposure override does not stop this draw.
- `artOnKill` draws for the lotus passive before ax1Kill.
- The inscriptions in `artOnHit` draw for their own procs.

## F. MATHS in rule code (read)

| Function | Which | What for |
|---|---|---|
| ax0Line | sqrt, atan2 (then cos and sin in artEachInLine) | Thread segment |
| ax0Recall | atan2 | Recall heading |
| ax0NeedlePlant | angle j·π/4 (into shot heading, so cos and sin in artStepShot) | Thousand Blades ring |
| ax0Loom | cos, sin | 8-pin star at 210·area |
| ax0ParasolSnap | cos, sin | Petal spawn ring |
| ax0WaltzPetals | hypot, atan2, sin, cos | Distance, heading, side-by-side offset |
| ax0Waltz | hypot | Fallback "walked away" > 500 |
| ax1Face | atan2, `%` (artAngleDiff) | Beam heading |
| ax1Lantern, ax1Dawn, ax4Cleave | hypot, atan2, asin (artInArc) | Sector test |
| ax1Dawn | cos, sin | terStrike point |
| ax1ThornShot | atan2 (plus artHoming atan2) | Heading |
| ax2Step | sqrt | Displacement |
| ax2Rebound | cos, sin, atan2 | Reflection `s.a=2n+π−s.a` |
| ax3PathStep, ax3Trail | sqrt | Distance walked |
| ax3Loop, ax3Inksea | sqrt | `r=sqrt(area/π)` |
| ax3SeaFlood | cos, sin | 24-gon points (drawing only; r is used in the rules) |
| ax3Ledger | cos, sin | 5 heavy dots at radius 60, angle j·2π/5+time |
| ax4Momentum | hypot × 2 | Displacement; heading normalisation |
| ax4Trample | atan2 | vfx only |
| ax4GallopRoar | atan2 | Crescent ring start angle |
| ax4DashCut | atan2 (then cos and sin) | Dash line |
| artPull (called by ax0PullOne, ax2PullHit) | hypot | Pull |
| knock (game.js) | hypot | Push direction |

There are no `pow`, `exp` or `log` calls.

## G. TRANSLATION TRAPS

| Trap | Where | Detail |
|---|---|---|
| Key order | artTick and the hook lists | Kits run in `Object.keys(p.weapons)` insertion order and unions in `p.fused` order. The `artX` lists run in file load order (D). |
| Lists that grow while walked | artStepShot loop; foe loops | `for(const s of artRun.shots)` steps shots added by ax1ThornKill and ax1BriarKill (from kill hooks) in the same step. Foe loops (lantern, dawn, cleave, Enclosed, Accuse) are for-of over `foes`, which would also see foes added during the loop. |
| Removal while walking | ax0AgePins, ax3Writ, ax3Ledger, ax3SeaFlood, ax0NeedlePlant, ax3PathStep, ax3Close | AgePins splices while walking backwards. Writ and Ledger walk backwards with **swap-remove** (`ax3CaseDrop`), which reorders the cases and so changes the order of later verdicts and of the Ledger's slot `used` scan. SeaFlood splices backwards and then shifts. NeedlePlant and PathStep `shift()`. Close shifts `i+1` points while the caller's `while` loop continues. |
| Set erased during iteration | ax1Briar gc | Deletes from `w.stk` while iterating with for-of. Safe in JS; erasing from a Godot Dictionary while iterating is not. (View only.) |
| `??` and `\|\|` where 0 is a legal value | ax1Lantern, ax1Dawn, ax1Briar; ax4Momentum, ax4DashCut, ax3Dash, ax4DrawBanner; ax4Momentum init; ax1BriarKill | `w.fl??6`, `??8`, `??36` keep a real 0 (a spent bucket). `p.dx??1` and `p.dy??0` keep 0, and **p.dx is 0 when walking straight up or down**, so `\|\|` would be wrong. `w.m=w.m\|\|0` and `w.hold=w.hold\|\|0` keep a dash's m=1 and hold=.6 set before init. `Math.floor(w.fl\|\|0)`. |
| Booleans in arithmetic | ax1Thorn | `2+(lv>=3)+p.count+(awake?1:0)`. |
| Integer maths and counters | many | `++w.n%4===0` and similar counters (needle, loom, lantern %9, dawn %3, chord, hush, echo, duet wn, ledger tally %5, gate lit %3); `Math.floor(p.count/2)`; `Math.floor(w.notes)`; `%` on floats in artAngleDiff, which keeps the dividend's sign (use `fmod`, not `fposmod`). |
| Infinity and undefined | shots; ax1Pick; many guards; ax1Face | `pierce:Infinity` must stay a float INF, since `s.pierce--` happens in the engine. ax1Pick adds `1e9` to a squared distance. Guards rely on undefined comparing false: `!(fx.litT>=time-.45)`, `fx.pinNo>time`, `!(w.fl>=1)`, `w.c===undefined` as the init sentinel, `typeof w.a!=='number'\|\|!(w.a===w.a)` (NaN check). |
| Identity | ax3Charged, ax3Accuse/Writ, ax0Needle toss closure, ax1Briar, ax1Pin vfx | Foe identity compares (`ax3Charged`, `e===ax3Boss()`); `artRun.ws.needle===w`; `w.stk` is a Set of foe objects; the vfx keeps a `foe` reference. Packed-array foes need a stable id with a generation, or a reused slot will match. |
| Closures queued for later | ax0Needle, ax0Parasol, ax0ParasolOpen, ax2Chord, ax2QinRings, ax3Loop | needle toss captures `w, tx, ty` and checks the weapon is still held. parasol toss captures `at, R, D, M, lv, awake`, all fixed at toss time. ParasolOpen's snap captures the zone `z` (even if the zone cap evicted it) and reads `p.count` and `artFlag` **at snap time**. Chord laters capture `x, y, R, dmg, push`, but the Mountain Echo pull uses `p.x, p.y` **at run time**. QinRings captures `R` at queue time but reads `p.area` for `inner` at run time. Loop captures `x, y, r, second, pts`. **None of them check whether the weapon was forged away**, except the needle toss. All go into `artRun.later`, which is capped at 160 and **silently drops** past that. |
| Silent caps that change gameplay | artShoot, artZone, artVfx | `artShoot` returns null at 240 shots. `artZone` evicts the oldest non-`keep` zone at 34. `artVfx` drops at 200 (no rule effect). |
| Scratch globals as call parameters | ax0Cut*, ax0P*, ax0Rain*, ax2K, ax2D, ax3Ign, ax4T | No nested overwrite was found among this part's own handlers, but the port must pass these as arguments. Note `ax4DashCut` writes `ax4T.dmg`, `ax4T.src` and `ax4T.n` and leaves `key` and `cd` stale. |
| Multiply and divide drift | ax2Step, ax4Tick, ax4Speed | `p.dmgMul*=want/had` and `p.dmgMul*=f/s.dmgF` are not exact round trips, and they interleave with other `*=` on dmgMul (Tiger boon, ranks, ascent). ax4Speed recomputes the base from `p.speed−Σbonus` every step. Copy the exact operations and their order. |
| Hook that throws is disabled for the run | artXRun | A hook that throws is added to `artXBad` and **skipped from then on**, for the rest of the page. The port must not throw; there is nothing to copy. |
| Direct hp write | ax2StillWater | Writes `p.hp` directly: no 'heal' event, no runTune.heal multiplier on the event, but `artTune('heal')` scales the rate. |
| Sentinel field shapes | ax2Chord, ax2Hush, ax2Duet, ax2Echo, ax3PathStep, ax3Writ, ax3Ledger, ax3Trail, ax4Momentum, ax4Parry, ax4Gallop, ax4Gate | `w.x===undefined` is used as "not yet initialised". The `{t:0,n:0}` base makes `w.n` start at 0 for counters, but chord uses `(w.n\|\|0)`. |

## H. OUTSIDE WORLD (rule code only)

| Function | Touches | Port should become |
|---|---|---|
| ax4Trample | `artVisible` → screen `W`, `H` | Drop the gate. Always emit a `ramhit` event and let the view cull. |
| all kits | `artVfx(...)` (fight-owned vfx list, read by the view) | An event per vfx, with its look and parameters. |
| all kits | `artEmit('fire',id)` via w.fire or w.t → gameEmit → sound.js | `fire` event with the weapon id (sound class from `snd` or `sound` fields). |
| ax1Lantern, ax1Dawn, ax4Riposte, ax4Escort | `heal()` (game.js; emits 'heal') | Fight-core heal, same rules, event. |
| ax2StillWater | direct `p.hp` write | Core; no event. |
| ax1Dawn and every artBlast | `terStrike` (terrain.js breakables) | Core terrain module call. |
| ax2Dissolve | game.js `hazards` array (missiles) | Core hazard arrays. |
| ax3Accuse, ax3Writ, ax3Ledger | game.js `boss` global | Core fight state. |
| many | `knock` (game.js) | Core. |
| ax3Loop | `p.cool` | Core. |
| ax2Step, ax4Tick, ax4Speed | `p.dmgMul`, `p.speed` | Core. |
| ax4Parry, ax4Gate | `p.ward`; consumed by game.js `hurt()` | Core; the ward event goes to `ax4Ward`. |
| artXRun | `console.error` | Nothing. |
| `time` everywhere | game clock (counted in steps, no Date) | Core `time`. Nothing here uses Date or performance.now. |
| registration | sound.js reads `snd` and `sound`; hud and hall read card text; r3 files read the ws fields listed in I | Data tables. |

## I. LINKS

| Name | Direction | When |
|---|---|---|
| `artX.init` ← ax2Init, ax4Init | listens | End of artInit |
| `artX.tick` ← ax2Step, ax4Tick | listens | Start of artTick, before kits |
| `artX.dash` ← ax0NeedleDash, ax2Dash, ax3Dash, ax4Dash | listens | artOnDash (inside dash(), between steps) |
| `artX.kill` ← ax1Kill | listens | artOnKill, inside hit() |
| `artX.struck` ← ax3Struck | listens | gameEmit('hit'), every hit, after damage and before kill (wired in arts.js on load) |
| `artX.ward` ← ax4Ward | listens | gameEmit('ward') inside hurt() |
| `artX.mul` ← ax3Mul | listens | artDeal, every arts hit; the return value multiplies damage (ignored unless 0 < v < 1e3) |
| `artX.held` ← 5 draw functions; `artX.auras` ← 4 draw functions | VIEW | 2D draw (dropped) |
| `artX.hit`, `artX.hurt` | none | none |
| `artKits` {needle, parasol, lantern, thorn, chord, hush, loop, writ, ram, parry} | provides | artTick |
| `artUnions` {loom, waltz, dawn, briar, duet, echo, inksea, ledger, gallop, gate} | provides | artTick |
| `artPassiveFx` {calm, inkstone, banner} (no-ops) | provides | artGrant |
| `arts[...]` × 13, `fusions.push` × 10 | provides (data) | Load |
| `artShotLooks`, `artZoneLooks`, `artFxLooks` entries; `artUnderFx.add('chordring')` | VIEW data | Load |
| emits `fire` (artEmit through artTick) | emits | Kit fired |
| `artRun.roared` | writes; read by base and r3artx4 | Roars |
| `artRun.ws.ringdao.rings` | writes (ax4LightSword) | Ram full charge; riposte |
| `artRun.ringCrit` | reads and writes | Cleaves |
| `artRun.calm` | writes; read by base guqin and r3artx2 | Each step (hero 4) |
| `artRun.ws.brush` | writes | Trail (brush unions) |
| r3artx0..4, r3hero6 | read ws fields | needle and loom pins, k, sp; waltz par; lantern and dawn a, half, r, flash; briar fx.th; hush and echo r, R, x, y; chord c; duet notes; calm; loop and inksea pts; writ and ledger cases, fx.ind; ram and gallop m, hx, hy; parry up; gate g and rings; `ax4RamR` and `ax4GallopR` called by r3artx4 |
| game.js globals read | reads | `p`, `foes`, `time`, `hazards`, `boss`, `knock`, `heal`, `runTune` (via artTune), `terStrike` |

## J. NUMBERS IN CODE and per-weapon entries

**Written-in number counts (measured with a regex over rule lines; values 0 and 1 excluded):**

| File | Count | Largest functions |
|---|---|---|
| artsx0 | 165 | ax0Waltz 31, ax0Loom 23, NeedlePlant 19, Needle 18, WaltzPetals 16, ParasolSnap 14, Parasol 12, ParasolOpen 10 |
| artsx1 | 120 | Lantern 28, Dawn 26, Thorn 15, Briar 12, LanternKill 8, BriarKill 8 |
| artsx2 | 174 | Chord 34, HushBreak 23, Echo 23, DuetBurst 22, Duet 17, Hush 13 |
| artsx3 | 176 | Writ 29, Loop 27, Ledger 22, SeaFlood 15, Dash 15, Trail 12 |
| artsx4 | 146 | Gallop 21, Ram 14, Riposte 14, GallopRoar 12 |
| **Total** | **781** | |

Every one of these belongs in a per-art table in the port. The complete list is in the entries below.

**Notation used below:**
- D = `artBase(id)`, which is p.damage (no signature bonus applies to these).
- H = `artHeroD()` = p.damage × (1.25 if ★5).
- M = level multiplier.
- C = p.count, A = p.area, h = p.haste.
- "/h" means divided by haste.
- Radii are edge-inclusive (`artEach` adds e.r) unless "centre" is stated.

**Count (measured):** 13 arts + 10 unions = 23 entries below, against 13 new `arts` entries and 10 new `fusions` entries. All match.

---

### Group A: Lin Yue (hero 0), artsx0

**1. needle, Heron's Needle**
- **Owner:** hero 0, ★2. Awakens with swift into Heaven-Stitching Needle.
- **Cooldown rule:** no timer. Pins come from each Wind Step (ax0NeedleDash), or from an idle toss.
- **Idle toss:** after 3.5 s with no pin standing and not within .1 s of the last toss's arrival, it targets the nearest foe within 420·A, waits .25 s (vfx), then plants there (the closure checks the needle is still held and ws is the same object).
- **Plant:** `max` pins = awakened 3, else level ≥ 4 → 2, else 1. Pins beyond max are recalled oldest first. Pin life is 3.2 s at level ≥ 3, else 2.6 s. Planting deals a blast of radius 46·A and damage D·M. w.idle=0 and w.fire set.
- **Thousand Blades (hero 0 ★3, every 4th plant):** 8 blades at angles j·π/4, v580, life .9, r10, dmg D·1.2 (no M), pierce 2+p.pierce, look blade.
- **Each step:**
  1. AgePins: reach 420·A·(1.2 at level ≥ 3). A pin whose t ≤ 0 or which is beyond reach from the hero (centre distance) is recalled.
  2. Idle logic.
  3. Cut: `dmg = D·1.1·M·(1+.1C)·(1.4 if awakened)`, per-foe cooldown key 'needle' .5 s, width 10+3·p.pierce, along each pin→hero segment; when awakened, also pin→pin.
- **Recall shot:** v900, life 2, r12, dmg D·1.6·M, pierce ∞, out 0, artReturning (back on the first step, hits cleared), look and src 'needle'.
- **M** = ax0M[lv] = [–, 1, 1.35, 1.35, 1.6, 2.0].
- **State:** pins, idle, tossT, n, k, sp, si.
- **Random:** none. **Trig:** atan2 (recall, line); the ring uses angles.
- **Drawing:** ax0DrawThreads, ax0DrawPin, looks needle, needleplant, needletoss.

**2. loom, Heaven's Loom** (union of sword + needle)
- **Owner:** hero 0, ★4.
- **Condition:** sword and needle both held and awakened. Replaces both, which are deleted together with their ws: **standing needle pins vanish without a recall**.
- **Each step:**
  1. AgePins with reach 520·A; recall damage H·2.4, look 'shuttle', src 'loom', r13.
  2. Cut: H·1.7, key 'loom', cooldown .3, width 12+3·p.pierce, pin→hero only.
  3. Volley when due: nearest foe within 560 (not scaled by area); w.t=.9/h; artVolley with 3+C shots, gap .22, v640, life .62, r11, dmg H·2.1, pierce ∞, look shuttle, src loom, steer ax0ShuttleSteer.
- **Steer:** when the shuttle's life reaches 0, it plants a pin (life 2.6) at its last position (before the final move). Pins cap at 12, oldest recalled.
- **Thousand Blades (hero 0 ★3, every 4th volley):** 8 pins at 210·A around the hero, life 1.6.
- **Random:** none. **Drawing:** threads, pin (warm), shuttle look.

### Group B: Mei Lan (hero 1), artsx0

**3. parasol, Plum-Rain Parasol**
- **Owner:** hero 1, ★2. Awakens with rhythm into Blossoms After Rain.
- **Cooldown rule:** when due, `ax0Crowd(p, 380, 1+floor(C/2), gap 150)`. With no picks, w.t stays 0 and it retries every step (random draws each time). Otherwise w.t = (3.65 at level ≥ 4, else 4.2)/h.
- **Per pick:** vfx, then after .35 s **ParasolOpen**: a zone with r R = (144 at level ≥ 3, else 120)·A, life 2.2, every .2 (first tick at .1), dmg D·.15·M (damage-over-time options), slow (1.5 if hero 1 ★3, else .4), pull (24 at level ≥ 3, else 18), rot = a random draw. The zone's onTick pulls every foe within R·1.25 by `pull` toward the centre (artPull).
- **After 2.2 s, Snap:** blast radius R·.8, damage D·2·M, with a .6 stun at level ≥ 4.
- **Awakened Snap:** 8+C petals (C read at snap time) spawned at R·.5 on a ring, v580, life 2.4, r11, dmg D·.9·M, pierce ∞, out .3, backMul 1.3 with Phoenix Ash (fanReturn) else 1, artReturning, onHit artPetalHit, bursts 0, look petal.
- **Crowd picker:** draws up to 6 random candidates within range. Each is scored by the number of living foes within 110 (centre, strict). The best is taken first (ties go to the lower index), subject to gap from already-taken points and `ad` from (ax, ay).
- **M** = ax0M.
- **State:** t. The open parasols live in `artRun.zones`.
- **Random:** crowd draws; one rot draw per open.
- **Drawing:** parasol zone look, parasoltoss, parasnap.

**4. waltz, Blossom Rain Waltz** (union of fan + parasol)
- **Owner:** hero 1, ★4.
- **Init:** 2 parasols at (p.x∓80, p.y−20), random rot each; beat .5, turn 0, k 0, rk 0, odd false.
- **Each step, in this order:**
  1. rot += 1.6·dt (view only).
  2. A parasol in flight lerps over .35 s. On landing it blasts radius 110·A, damage H·3, stun .5.
  3. Pull every .2 (k accumulates): standing parasols pull foes within R=150·A by 24.
  4. Rain every .25 (rk): standing parasols hit foes within R with damage H·.5 (damage-over-time options, per-foe key 'waltz' .22) and slow (1.5 for hero 1 ★3, else .5).
  5. Beat every 1/h: odd toggles. Each standing parasol does a petal exchange of 4+C petals: odd → home (parasol to hero), else out (hero to parasol).
  6. Hop when due: the parasol whose turn it is goes to `ax0Crowd(p, 420, 1, gap 0, other parasol, ad 120)`. If none and it is more than 500 from the hero, it comes back to the hero's side (p.x±80, p.y−20). Then w.t=2.6/h, turn flips, toss .35.
- **Petals home:** skipped if d < 30. Petals spaced 9.6 apart on the normal, v580, life 2.4, r11, dmg H·1.7, pierce ∞, out 0, backMul (1.3 with fanReturn), artReturning, artPetalHit, bursts 2 (blast 76·A at s.dmg·.65 on a returning hit), look bloom.
- **Petals out:** artVolley gap .16, v580, life d/580+.15, same damage, bursts 0.
- **Random:** init rot ×2; crowd draws.
- **Drawing:** ax0DrawAuras, parasol, rain, swirl.

### Group C: Shen Wu (hero 2), artsx1

**5. lantern, Iron Lantern**
- **Owner:** hero 2, ★2. Awakens with goldbell into Dawn Lantern.
- **Each step:** Face (5 rad/s); r = (265 at level ≥ 3, else 230)·A; half = (38 at level ≥ 3, else 32)° × (2 if awakened); fl = min(6, fl+6·dt); flash −= dt.
- **Tick:** k accumulates with a floor of 0, step .3/h.
- **dmg** = D·.34·M·(1+.1C), M = [–, 1, 1.25, 1.25, 1.25, 1.5].
- **Flash:** for hero 2 ★3, every 9th tick (counter n).
- **Per foe in the sector:**
  1. Light count.
  2. Deal (quiet, crit rolled).
  3. If alive: slow .4; flash → stun .5; at level ≥ 4 with lit count ≥ 4 → ignite D·.45·M for 2 s.
- **After the tick:** w.lit = count. A flash sets flash .3 and fire, and heals 1 with Sun Pulse (staffHeal) if anything was lit. Otherwise, if anything was lit and beatT has passed, fire and beatT = time+1.2.
- **Kill (awakened):** a foe lit within the last .45 s that dies, while the bucket has ≥ 1, makes a flare: radius 70·A, damage D·1.2·M, no procs.
- **Random:** crit rolls only. **Trig:** atan2, artInArc.
- **Drawing:** beam, lantern, lanternflare.

**6. dawn, Daybreak Vanguard** (union of staff + lantern)
- **Owner:** hero 2, ★4.
- **Each step:** Face. S = H+8+3C. Beam half 55°, r 320·A. Sweep sr 190·A, sh 100°. Bucket fl ≤ 8 (8/s).
- **Beam tick** (.25/h): light, deal S·.9 (quiet); if alive, slow .5 and ignite H·.6 for 2 s.
- **Sweep when due:** only if some foe is in the sweep sector; otherwise w.t stays 0. w.t=.62/h. Stun on every 3rd sweep (hero 2 ★3; .8 s). Each foe in the sector: deal S·2.4 (procs on); if alive, knock 90 and stun if it applies. Then terStrike at the sector midpoint, radius sr·.5, damage S·2.4; vfx; Sun Pulse heals 1 if anything was struck.
- **Kill:** lit within .3 s, bucket ≥ 1 → blast 80·A, damage H·2, no procs.

### Group D: Gu Feng (hero 3), artsx1

**7. thorn, Shrike's Thorns**
- **Owner:** hero 3, ★2. Awakens with mark into Shrike's Larder.
- **When due:** pick n = 2+(level ≥ 3)+C+(1 if awakened) foes within 300 (centre, strict), nearest first, with pinned-immune foes ranked last (+1e9). If none, w.t stays 0. Otherwise w.t = (2.26 at level ≥ 4, else 2.6)/h.
- **dmg** = D·1.2·M (M = [–, 1, 1.25, 1.25, 1.25, 1.5]); pin duration 1.8 s at level ≥ 4, else 1.2.
- **Shot:** v900, life .45, r9, homing at turn 12 rad/s (re-acquires the nearest within 420), **boom** on the first foe touched (any foe).
- **Hit:**
  1. `openT = max(openT, time+dur+.6)` (exposure, so this hit itself crits).
  2. Store the leap if leaps > 0.
  3. Deal.
  4. Pin: skipped for bosses, dead foes, or foes still immune unless `fresh`. Elites are pinned dur/2. Stun d; pinNo = time+d+2.5; pinT = time+d; vfx.
- **Larder (awakened, kill):** if thornL > 0 and the foe is pinned or exposed, the thorn leaps to the nearest foe within 200 of the dead one: dmg thornD·.6, dur thornDur, leaps−1, fresh (ignores pin immunity). The initial leaps value is 2.

**8. briar, Night of Thorns** (union of daggers + thorn)
- **Owner:** hero 3, ★4.
- **Each step:** fl ≤ 36 (36/s); gc every 1 s (view only).
- **When due:** nearest foe within 420, else w.t stays 0. w.t = .26/h. 4+C shots fanned at offsets ceil(i/2)·±.14, v680, life .7, r10, dmg H, pierce 0, onHit ax1Stack.
- **Stack:** th = min(6, th+1). At th ≥ 3: openT = max(openT, time+2) and a pin for 1.2 s (not fresh).
- **Kill:** n = min(12, 2·th, floor(fl)); th=0; fl −= n; random a0; n blades at v620, life .45, r10, dmg H·1.3, pierce 1, crit 1 (90% crit, its own draw), onHit Stack. Shots added during the shot loop are stepped in the same step.

### Group E: Su Wanqing (hero 4), artsx2

**Shared tracker, ax2Step (hero 4 only, every step):** d = displacement this step. `moving = d/dt > 20 && d < 300`. moving → move += dt, still = 0; otherwise still += dt, move = 0. `ax2Still()` = still ≥ .5 or calm > 0.

**9. chord, Held Chord**
- **Owner:** hero 4, level 3. Awakens with giant into High Mountain.
- **Charging:** while moving, c = min(1, c + dt·h/(2 at level ≥ 3, else 2.4)), then return.
- **Ring out:** needs still ≥ .12 and c ≥ .25. c → 0, fire.
  - R = (110+130c)·(1.15 at level ≥ 3)·A
  - dmg = D·(.15+1.15c²)·M·(1+.1C), M = [–, 1, 1.25, 1.25, 1.25, 1.5]
  - push = 30+60c
  - Blast with push, and stun .8 if full (c ≥ 1) at level ≥ 4.
- **Full at level ≥ 4:** a second blast after .3 s at ×.5 damage and ×.5 push, no stun.
- **Awakened and full:** 4 echoes at .5, 1.0, 1.5, 2.0 s, with factor m = .5, .4, .3, .2 on damage and push, no procs.
- **Mountain Echo (hero 4 ★3, every 4th chord):** after .4 s, a blast with dmg·.6 that pulls 30 toward the hero's position at that moment.

**10. hush, Dome of Silence**
- **Owner:** hero 4, ★2. Awakens with calm into Silence Before Thunder.
- **Breaking:** the dome counts as moving when the hero moves, except within .3 s after a dash when awakened. Moving with r > 0 breaks the dome; r and R reset.
- **Growing (otherwise):** the dome centres on the hero. r = min(1, r+dt·h/(2.5 at level ≥ 3, else 3)); R = (70+120r)·(1.15 at level ≥ 3)·A.
- **Tick:** k reset to .5 (not accumulated); damage D·.2·M·(1.6 if awakened), damage-over-time options, slow .6.
- **Dissolve:** missiles within R·.95, pop vfx bucket of 8.
- **Break:** r < .3 → weak vfx only. Otherwise:
  1. Blast R·1.2, damage D·(.3+2.2r²)·M·(1+.1C), push 40+90r, stun .8 if level ≥ 4 and r ≥ 1.
  2. Random spin draw.
  3. The echo counter (hero 4 ★3, every 4th break).
  4. Awakened: 8+C waves with a random turn, v400, life (1.5 on an echo break, else .7), r16, grow 80, dmg D·M, pierce ∞, out .55, backMul .6, steer artWaveEcho on an echo break else artWaveGrow, onHit artWavePush.

**11. calm, Quiet Mind** (passive)
- **Owner:** hero 4, level 6.
- **Effect (in ax2Step):** while still ≥ .5, calm = .25·lv; otherwise calm decays by dt. Multiplier 1+.04·lv while still or calm, applied to p.dmgMul by ratio.
- Also speeds up the base guqin.

**12. duet, High Mountain, Flowing Water** (union of guqin + chord)
- **Owner:** hero 4, level 10.
- **Moving:** notes = min(12+2C, notes + 3.4·dt·h), then return.
- **Still Water** heal.
- **Burst:** still ≥ .12 and notes ≥ 3.
  - n = floor(notes). Target within 420.
  - gap = min(.22, 2π/n) with a target, else 2π/n with a random angle.
  - Echo every 4th wave (hero 4 ★3, counter wn).
  - Waves: v420, life (1.7 on echo, else .9), r18, grow 90, dmg H·2.6.
  - Then a blast: R = (140+14n)·A, damage H·(1+.45n), push 100, stun .8 if n ≥ 12.
- **Plucking:** only while ax2Still(); the timer does not count down otherwise. Target within 320; w.t = .5/(h·1.3); volley of 3+C, gap .3, v400, life .8, r16, grow 80, H·2.2. Every 3rd pluck adds ax2QinRings: 4 rings at radii (60+60i)·A, i·.1 s apart, each striking only its 60·A band, damage H·2.6, slow 1.5, per-foe key 'qinRing' .5.

**13. echo, Hall of Echoes** (union of guqin + hush)
- **Owner:** hero 4, ★4.
- **Each step:**
  - mv += dt while moving, not calm, and more than .3 s after a dash; mv resets when not moving.
  - The dome follows the hero.
  - mv > .35 → break (if r > 0), r = 0. Else, if not moving or calm, r = min(1, r+dt/1.6) (not scaled by haste).
  - R = (110+110r)·A.
  - If r > 0: tick (reset to .5) for H·.8 with slow .8, and dissolve within R.
  - Still Water.
- **Volley when due:** target within 320; w.t = .62/(h·(1.3 if still)); bmax 5 on every 4th volley for hero 4 ★3, else 3; 2+C waves, gap .35, v400, life .8, r16, grow 80, H·1.9, steer ax2Rebound.
- **Rebound:** grows only while age < .8. While the dome has r ≥ .5 and bn < bmax, a wave outside R that is moving outward reflects about the normal: hits cleared, bn+1, life +.5, dmg ×.8, back = true.
- **Break:** r < .5 → weak vfx only. Otherwise blast R·1.3, damage H·5·r, push 120, stun .6; random spin; all echo shots get bn = 99.

### Group F: Lu Mo (hero 5), artsx3

**Shared path (ax3PathStep):**
- A point is laid every 26 units walked, interpolated along the step. Points older than `life` expire.
- A jump of more than 240 in one step clears the path. Moves under .01 are ignored. After a closing, sampling holds for .25 s.
- A closing is the newest segment crossing an older one (not the last 3 segments). The oldest crossing is taken. The loop must have area ≥ 3000; a smaller one drops the points before it.
- Enclosed foes: foe centre inside the polygon, or within tol (14, or 20 with Wet Ink) of an edge.
- Point `dash` flag = `p.dash > -.02`.

**14. loop, Cinnabar Circle**
- **Owner:** hero 5, level 3. Awakens with scholar into Sentence Without Appeal.
- **Path:** life 4.4 at level ≥ 3, else 3.6; at most 48 points.
- **On closing:**
  - M = [–, 1, 1.4, 1.4, 1.8, 2.0]
  - Final Stroke multiplier fs = 1.5 if the closing point was laid while dashing (hero 5 ★3), else 1
  - dmg = D·3.6·M·(1+.05·min(10, n))·(1+.1C)·fs
  - Each enclosed foe: deal; if alive, slow 1.5 and (at level ≥ 4) stun .5.
  - Level ≥ 5: p.cool −= 1.
- **Awakened:**
  - A zone of radius r = √(area/π) at the centroid, life 3, every .5, damage D·.5·M, burn D·.4, keep.
  - After 3 s, a blast of radius r at damage dmg·.5 (the second strike is a circle, not the drawn shape).

**15. writ, Writ of Judgment**
- **Owner:** hero 5, ★2. Awakens with inkstone into Double Docket.
- **Cases** (walked backwards, swap-remove):
  - **Conviction:** the foe is dead (by any cause) or has taken ≥ need since the charge.
    1. S = 1+.1·min(5, streak) at level ≥ 4, else 1.
    2. If alive, deal D·4.5·M·S·(1+.1C) as a forced crit.
    3. Blast 130·A at D·2·M·S, each foe hit gets slow 1.5 and, when awakened, a burn of D·.4·M·S for 3 s.
    4. streak +1; wait = 1.5 at level 5, else 2.5.
  - **Acquittal:** t ≤ 0 → streak = 0, the same wait.
- **Accusing:** after the wait, fill up to (2 if awakened, else 1) slots with `ax3Accuse(380)`.
  - The master is taken first if it is within 380 (centre).
  - Otherwise the foe with the highest max hp, ties to the nearer, skipping already charged foes.
  - need = min(max·.22, D·p.dmgMul·heroDmg·(30 for the master, else 26)), ×.8 at level ≥ 3.
  - The case lasts 4 s.

**16. inkstone, Never-Dry Inkstone** (passive)
- **Owner:** hero 5, level 6.
- **Effect:** ax3Mul. Every artDeal against a foe with slow > 0 is multiplied by 1+.05·lv, whatever the source, damage-over-time included.

**17. inksea, Encircling Sea of Ink** (union of brush + loop)
- **Owner:** hero 5, level 10.
- **Trail (ax3Trail):** an ink dot every 17 units walked (level 5, awakened, as `artInkDot`), suppressed while `heavy` > 0. The flick fires when due at a foe within 320: w.t = (.3 if still ≥ .2, else .6)/h; 2+C drops at H·2.2.
- **On forging:** a first sea of radius 110·A floods around the hero.
- **Path:** life 5, at most 56 points.
- **On closing:** dmg = H·7·(1+.05·min(10, n)); each enclosed foe takes it, then slow 1.5 and stun .6. A sea floods at the centroid.
- **Sea:**
  - At most 2; the oldest drains (life 0).
  - Life 8 if `ax3Dashed` (hero 5 ★3), else 4.
  - Every .5: damage H·1.4, burn H·.5, slow .8.
  - Each tick, 2 drops (gap .18, v520, life .7, r9, damage H·1.6, pierce 1) at the nearest foe within r+300 of the sea's centre.

**18. ledger, Ledger of Life and Death** (union of brush + writ)
- **Owner:** hero 5, ★4.
- **Trail:** as inksea.
- **Cases:** 3 slots, each with its own wait.
- **Conviction:** the foe is dead, `now` (set by a dash stroke), or has taken ≥ need.
  1. If alive, deal H·8 as a forced crit.
  2. Blast 150·A at H·3.2.
  3. If the foe is now dead: 5 heavy dots at radius 60, angles j·2π/5+time.
  4. That slot waits 1 s.
  5. Every 5th conviction: BookClose, which hits each indicted foe within 520 for H·5 and stuns .6.
- **Acquittal:** t ≤ 0 → the slot waits 1 s.
- **Charging:** accuse among indicted foes within 420 first. If there are no indicted foes and no case is open, accuse anyone in range. A slot with no one to charge **breaks the slot loop** (later slots are not counted down that step).
  - need = min(max·.15, H·dmgMul·heroDmg·(26 for the master, else 22)); the case lasts 3.5 s.
- **Indicted:** any hit with src 'brush' or 'ledger' sets ind = time+4.
- **Final Stroke for both unions** (ax3Dash, hero 5 ★3): heavy = .2, then 9 heavy dots along 140 in the dash direction. For the ledger, a charged foe within the stroke (reach 28·A·1.25·(1.2 with Wet Ink)·(1+.08C)·1.3, plus its radius, of the segment) is convicted at once (`now`).

### Group G: Yan Zhaoxue (hero 6), artsx4

**Shared momentum (ax4Momentum):**
- Moving means displacement/dt > 20.
- A turn with dot < .64 snaps the heading, and spills m ×.4 if spill is on and there is no dash hold. Otherwise the heading eases toward the facing at k = min(1, 6dt).
- m grows by dt/fill while moving; while not moving and not held it decays by dt/.5.

**19. ram, Road-Opening Charge**
- **Owner:** hero 6, level 3. Awakens with swift into Thousand-Li Road.
- **Fill:** 1.28 at level ≥ 3, else 1.6. Awakened turns no longer spill.
- **Speed:** +.12 at level ≥ 4 when full (m ≥ .95).
- **Trample:** only at m ≥ .5.
  - R = (26+10m)·(1.25 at level ≥ 3)·(2 if awakened and full)·A
  - dmg = (D·(1.2+1.8m)+4C)·ax4M[lv]
  - Per-foe key 'ram', cooldown .6; only foes ahead (projection > −8).
  - Knock from 40 behind the hero, force 60+80m; stun .35.
- **Rings:** at full momentum, 3 foes trampled in one charge light 1 ring on a held ringdao (once per charge).
- **Dash:** m = 1, hold .6.

**20. parry, Road-Barring Guard**
- **Owner:** hero 6, ★2. Awakens with banner into Wall of Nine Rings.
- **Guard:** raised as soon as w.t ≤ 0, with left = 2 if awakened, else 1. While up, p.ward is held true.
- **Ward (in hurt), riposte:**
  - R = 150·A·(1.2 at level ≥ 3)·(1.15·(1.3 with ringRoar) if awakened)
  - Blast damage D·4.5·ax4M + 4C; each foe: stun .5, knock 90 (+ roar hit when awakened)
  - Lights 3 rings at level 5, else 2
  - Heals 4 at level ≥ 3
  - Awakened: Escort heal, and roared = time
  - left −1; at 0 the guard drops and t = max(4, (7 at level ≥ 4, else 9)/h)

**21. banner, Escort Banner** (passive)
- **Owner:** hero 6, level 6.
- **Effect (ax4Tick):** within 4 s of any roar, dmgMul × (1+.06·lv) by ratio, and speed bonus .03·lv.

**22. gallop, Nine Rings Open the Road** (union of ringdao + ram)
- **Owner:** hero 6, level 10.
- **Momentum:** fill 1.1, no spill.
- **Speed:** .15 during a surge, .12 at full.
- **Rings:** at full, +1 ring per 110 units walked (max 9).
- **Trample at m ≥ .5:** R = (30+12m)·(2 if m ≥ .95)·A; dmg H·(2+2.6m)+4C; key 'gallop', cooldown .5; stun .4.
- **Roar at rings ≥ 6** (checked twice per step):
  - Blast 195·A·(1.3 with ringRoar) at H·9, stun .7 and roar hit, Escort heal
  - 9 crescents at v520, life .6, r22, H·2.8, pierce ∞
  - m = 1, hold 2, surge 2, rings 0, roared
- **Cleave when due:** target within 150·A; w.t = .8/h; half-angle π/2; damage H·5.2; push 55. If anything was hit, rings += CritRing (1 or 2).
- **Dash:** m = 1, hold = max(hold, .6); a dash cut along 150 (width 28, per-foe key 'ringDash' .3) at H·4.4; if anything was cut, +1 ring.

**23. gate, One Blade Holds the Pass** (union of ringdao + parry)
- **Owner:** hero 6, ★4.
- **Guards:** g > 0 holds p.ward true. Every 3rd ring lit adds a guard (max 2).
- **Fury echo:** .15 s after a cleave made during fury, a second cleave at ×.6 that lights no rings.
- **Cleave when due:** target within 150·A; w.t = .85/h; half-angle 85°; damage H·5.6·mul; plus a crescent shot (v520, life .5, r22, H·2.6·mul). If anything was hit, light rings by CritRing.
- **Great roar at rings ≥ 9** (checked twice per step): blast 230·A·(1.3 with ringRoar) at H·11, stun .8.
- **Ward, counter:** g −1; blast 200·A·(1.3 with ringRoar) at H·8, stun .7; fury 3 s; roared.
- **Dash:** a dash cut at H·4.7 lights 1 ring.

### Card text against code (each item below was read)

**Lin Yue (hero 0)**
- Needle: the card says "+25% damage" at levels 2 and 5, but M is 1.35 (+35%) at level 2, 1.6 at level 4 (a raise the card does not mention), and 2.0 at level 5 (+25% relative).
- Needle: the idle auto-toss and the plant blast are not on the card.
- Loom: the card says "Every blade you fire plants": only the union's own shuttles plant.

**Mei Lan (hero 1)**
- Parasol: uses the same ax0M steps, so the same +35% at level 2 and the same hidden level-4 raise.
- Parasol, Blossoms After Rain: the card says "eight petals"; the code fires 8+C.

**Shen Wu (hero 2)**
- Lantern level 4: the card says "held in the light for 1.2s". The code counts 4 consecutive ticks at .3/h, which is shorter than 1.2 s with haste.
- Dawn Lantern: the card says "widens to a full dawn". The code doubles the half-angle, which gives a cone of 64° or 76° (128° or 152° wide), not a full circle.

**Gu Feng (hero 3)**
- Thorn: the card says "every hit on a pinned foe is critical". The code exposes the foe for the pin time + .6 s. It also exposes **bosses** and pin-immune foes, which are not pinned, and exposes elites for the full time while pinning them for half.
- Thorn, Larder: the card does not say that the leap does 60% damage or that it can leap at most twice.

**Su Wanqing (hero 4)**
- Chord: "the moment you stop" needs .12 s still and charge ≥ .25.
- Hush: a break with r < .3 does nothing.
- Hush, Silence Before Thunder: "Wind Step no longer breaks the dome" is only a .3 s grace after each dash. The card's "eight waves" are 8+C in the code.
- Duet: the card says "every third note is a ring". The code rings on every 3rd volley.

**Lu Mo (hero 5)**
- Loop: level 2 is +40% and level 4 is ×1.8 (the card says +25% for both). Level 5 also raises M to 2.0, which the card does not mention.
- Loop: the second strike is a circle of equal area, not the drawn shape.
- Writ: a charged foe killed by anything counts as a conviction (streak +1, blast).
- Inkstone: "Your ink slows everything it touches" describes the base ink. The passive adds no slow.

**Yan Zhaoxue (hero 6)**
- Parry: the card says "every 9s". The code returns the guard 9/h s (minimum 4) after the guard breaks.
- Parry: "lights two rings" only happens while the Nine-Ring Broadsword is held.
- Parry: the awakened riposte also reaches ×1.15 farther; the card does not say so.
- Gate: the card says "Lit rings become guards". The code gives 1 guard per 3 rings lit, at most 2.
- Ram: the card says "at speed". Trampling starts at m ≥ .5.

## K. PROPOSED GDSCRIPT MODULES

| File | Holds | Estimated lines | Depends on |
|---|---|---|---|
| `core/arts/hero/hx_data.gd` (or JSON) | 13 art cards, 10 union cards, level texts, unlocks, snd, plus one tuning table per art holding every number in J | 350 | none |
| `core/arts/hero/hx_shared.gd` | crowd picker; line cut; beam face and light count; pick-n-nearest; pin and expose; Su tracker; ax2Blast and dome helpers; path sampler, closer, shape and enclosure; case pool and accuse; momentum, speed bonus, trample, cleave, dash cut | 420 | arts engine (deal, each, blast, in-arc, each-in-line, cooled), foe columns |
| `core/arts/hero/hx_lin_mei.gd` | needle, loom, parasol, waltz, shuttle steer, parasol zone tick | 260 | shared, shots (steer ids), zones, later queue |
| `core/arts/hero/hx_shen_gu.gd` | lantern, dawn, thorn, briar, thorn boom, stack onHit, kill hook | 200 | shared, shots |
| `core/arts/hero/hx_su.gd` | chord, hush, calm, duet, echo, rebound steer, qin rings, dissolve | 230 | shared, hazards |
| `core/arts/hero/hx_lu.gd` | loop, writ, inkstone mul, inksea, ledger, trail, sea tick, struck hook, dash hook | 300 | shared, ink dot and flick (base brush), zones |
| `core/arts/hero/hx_yan.gd` | ram, parry, banner, gallop, gate, ward hook, dash hook, tick hook | 260 | shared, ringdao state |
| `view/arts/hx_view_*.gd` | stand-in drawing from events plus read-only ws fields (pins, threads, beams, domes, paths, cases, wedges, rings, guards) | 400 | core state read-only |

**Engine contracts this part needs (agree on these first):**
- Shots and zones must carry the **behaviour id** (steer, onHit, boom, onTick) as an enum, because closures are not portable state.
- The later queue holds `{t, kind, args}` records that keep the values of the moment they were queued, run in FIFO order, are capped at 160, and are dropped silently past the cap.
- The hook lists run in a fixed order.
- Per-foe fields: lit, litT, pinNo, pinT, openT, thornL, thornD, thornDur, th, ind, and the cooldown map.
- A foe handle with a stable identity.

**Port order:**

| Step | What | How to check it |
|---|---|---|
| 1 | Data and tables (cards, unlocks, numbers) | Unit test: dump from Node with load.cjs and diff the JSON |
| 2 | Shared geometry: ax3Close, Shape, Inside, NearEdge; ax1Pick; ax0Crowd scoring (random injected); ax4Momentum; ax1Face | Unit tests with fixed inputs, expected numbers taken from Node |
| 3 | Hook wiring in the engine: init, tick, dash, kill, struck, ward, mul, in JS order | Same-seed hash for a hero with no exclusives (should not change) |
| 4 | Hero 6 (no random draws in this file; simplest state): ram, parry, banner, then gallop, gate | Same-seed hash with a forced build (startWith); bot statistics |
| 5 | Hero 2 and hero 3: lantern, thorn, then dawn, briar (kill hook, shots added during the loop, random draw) | Same-seed hash |
| 6 | Hero 4: tracker, chord, hush, calm, then duet, echo (cosmetic draws must stay in the stream) | Same-seed hash |
| 7 | Hero 5: loop, writ, inkstone, then inksea, ledger (swap-remove order, slot-loop break, stale ax3Dashed) | Same-seed hash; unit test of ax3Close with a recorded path |
| 8 | Heroes 0 and 1: needle, parasol, then loom, waltz (crowd draws every step while due) | Same-seed hash |
| 9 | View stand-ins | By eye |

## L. ODDITIES (copy them; do not fix)

1. **ax3Dashed** is page-level. The first sea flooded when the inksea is forged takes its life (8 s or 4 s) from the last circle closed earlier, which may be the loop weapon earlier in this run or **a previous run**.
2. **Forging away a weapon:**
   - Needle pins vanish without a recall.
   - Parasol snaps and petals queued with artLater still fire after parasol becomes waltz.
   - Chord echoes still fire.
   - The hush dome vanishes without shattering.
   - Writ cases vanish.
3. **Ward sharing:** a ward from the shield passive also triggers the parry riposte or the gate counter when one is up. A parry ward that gets consumed resets the shield's `wardT`.
4. **ax3Ledger slot loop:** `break` when there is no one to accuse skips the later slots' wait countdown for that step.
5. **ax0Parasol and ax0Waltz:** when nothing is picked, the timer is not reset, so `artRandomFoes` draws again every step.
6. **ax2Duet:** the pluck timer only counts down while she is still.
7. **ax2Hush and ax2Echo:** the dome tick resets `k=.5` (not accumulated), unlike the waltz and lantern timers. The echo dome growth ignores haste; the hush dome growth uses it.
8. **Writ and Ledger:** a foe killed by anyone counts as a conviction. A conviction with the foe alive still blasts.
9. **Thorn:** bosses are exposed (always critted) by thorns although they are never pinned.
10. **Briar burst blades:** a `crit:1` roll is drawn even against exposed foes (wasted draw).
11. **ax0WaltzPetals (outbound):** life d/580 ignores the gale speed multiplier, so the petals overshoot the parasol.
12. **ax3SeaFlood:** a sea zone evicted by the zone cap (only when every zone is `keep`) stays in `w.seas` with life > 0 until it is shifted out.
13. **ax4Speed:** `p.speed*=1.1` (a boon) while a bonus is applied makes the bonus's base drift.
14. **ax3Loop at level 5:** `p.cool-=1` is wasted when the charges are full (runRecharge sets cool to 0).
15. **Dead or VIEW-only code that needs no rule port:**
    - All "Classic 2D drawing" sections (about 625 lines).
    - `ax0Spark`, `w.k`, `w.sp` (view state only).
    - `w.stk` and `gc` in briar (marks only).
    - `ax3PolyCopy` and the SeaFlood 24-gon points (drawing).
    - `ax1Grads`, `ax3Dash8`.
    - `artPassiveFx` no-ops.
    - The parasol `w.n` field (never used).
16. **The cosmetic random draws** (parasol rot, waltz rot, hush and echo spin) must stay in the stream until JS is changed. They cannot simply be dropped.

## M. NOT READ / NOT CHECKED

- r3artx0–4.js were not read beyond grepping which fields they read.
- sound.js was only read at about lines 570–610.
- game.js `runMoveFoes` and `runHazards` internals were not read: which contact or missile calls `hurt` was not traced.
- Whether `boss` is also an entry in `foes` was not checked (it matters for ax3Accuse picking the master twice).
- The order of `gameOn('hit')` listeners from other files relative to ax3Struck was not checked.
- Nothing was run live per weapon. The only scripts run were the table and hook count (`count.cjs`) and the written-number count (`nums.cjs`), both in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/hero-weapons/`.
- `artInkDot`, `artWaveEcho` and `artPetalHit` were read, but their full engine paths (`artInkBurst` flick counters) were only read briefly.
- `knock`'s effect on movement (kx and ky decay) was not read.