**Part:** terrain.js (solid props and breakables on an endless hashed grid), ascent.js (endless floors after the master falls), vows.js (14 opt-in run modifiers and their reward factors).
**Size (read, by line ranges):** about 857 lines of rules (terrain 1–379, ascent about 284, vows 1–193) against about 524 lines of page and drawing code (terrain 380–669 Classic 2D drawing, ascent panels/HUD/hall about 152, vows HUD/hall 195–276).
**Most likely to go wrong:** object identity. Ascent guardians, the echo master, vow hunters and shot hit-sets hold live foe objects and read `.dead` / `.gone` after the foe has left `foes[]`. With packed arrays and reused slots this silently breaks. Close behind: `terHash` (32-bit `Math.imul` in 64-bit ints overflows unless the multiply is split) and `Math.hypot` / `Math.pow`, which do not match `sqrt` or repeated multiplication bit for bit.

---

## A. WHAT THIS PART DOES

**Terrain** lays an endless 240×240 grid. A hash of (cell, run seed) gives each cell nothing, one solid, or 1–3 breakables. Only the 11×11 window around the hero is live, trimmed to the 36 nearest solids and the 26 nearest breakables. Each step `runSolids` pushes the hero and foes out of solids, stops enemy missiles, nudges drops out, lets the hero smash breakables, and runs fire pools and the two buffs. Masters shatter solids. Breakables take damage from blasts, shots, hero hits near foes and storms, and drop qi and loot. Special breakables add an effect: fire pool, steel buff, mind buff, or bell stun.

**Ascent:** when the master falls and rank 8 is held, the run continues. Floors are a 50 s wave, then a guardian. The guardian cycles through Gate Wardens, rival echoes and a master echo. Foe tuning rises each floor, a purse fills, and gifts are offered at rests. The purse is banked in full on a descent, and at 50% (60% at rank 25) on a fall.

**Vows:** chosen in the lobby, fixed at prestart. They multiply `runTune`, change the hero, and hook elite, boss and tick. Reward factors depend on points and on whether a master fell. On a win the run records `vows.best` and `vows.seals`.

## B. STATE

| name | shape / fields (types) | written by | read by | lives for | R/V |
|---|---|---|---|---|---|
| const `terCell`=240, `terReach`=5, `terSpan`=11, `terMaxSolids`=36, `terMaxBreaks`=26, `terClear`=400, `terInset`=42, `terHeroR`=14, `terBShare`=.14 | whole numbers except `terBShare` | – | terrain.js | constant | RULE |
| const `terFoot`=10, `terSS`=2 | whole numbers | – | drawing | constant | VIEW |
| `ter` | `{on:bool, seed:int, stage:int 0..5, cell:240 (never read in terrain.js), rev:int (change counter for the view), solids:[Solid], breaks:[Break], gone:Set<int id>, pools:[Pool ≤6], ci,cj:int or NaN, gi,gj:int, testSeed:null or number, steelT:float s, mindT:float s, native3d:bool (VIEW)}` | terrain.js | r3terrain.js (solids, breaks, pools, rev, stage, on), land.js and r3stage3.js (`ter.on`), r3world.js (`ter.on`) | run (`gone`, `seed`, `stage`); window (`solids`, `breaks`) | RULE (`rev` and `native3d` are for the view) |
| Solid | `{id:int (key*4+3, up to about 1.7e10), key:int, type:str, def:ref, shape:0 or 1, x,y:float, r:float, hw,hh:float (half extents after rotation), rot:0 or π/2, h:int, yaw:float (VIEW only), shatterT:float (0 = standing), terD:float, terMark:int}` | `terMakeSolid`, `terShatter`, `terRefresh` | collision, view | while in window; re-made from the hash when it comes back | RULE |
| Break | `{id:int (key*4+k), key, n:int k, type, def, size:0/1/2, x,y:float, r:16 or 20, h, hp:float (can be fractional), max:int, hitT:float (−9 at birth), deadT:float (0 = alive), terD, terMark}` | `terMakeBreaks`, `terDamage`, `terBreak` | rules, r3terrain | while in window. Partial damage is forgotten when it leaves the window (L2) | RULE |
| Pool | `{x,y:float, r:70, t:float (4 s), tick:float}` | `terBreak`, `runSolids`, `terReset` / `terClearAll` (t=0) | runSolids, r3terrain | run | RULE |
| `terLive` | Map id→object, insertion order | `terRefresh`, `terReset`, `terClearAll` | `terMakeSolid`, `terMakeBreaks` (reuse) | run | RULE |
| `terGrid` | Array 121 of Solid or null, index (i−gi)*11+(j−gj) | `terRefresh` | `terSolidAt` | window | RULE |
| `terBGrid` | Array 363 | `terRefresh` (written only) | nobody | – | dead |
| `terCandS`, `terCandB` | scratch arrays | `terRefresh` | `terRefresh` | step | RULE |
| `terNX`, `terNY` | float, the normal of the last push | `terPushOne` | runSolids foe slide | step | RULE |
| `terHeroPX`, `terHeroPY` | float or NaN, the hero position at the end of the last runSolids | runSolids, `terReset` | runSolids | run | RULE |
| `terStepPt` | `{x,y}` scratch | runSolids | runSolids | step | RULE |
| `terHitOpts` | `{proc:false, src:'terrain'}` | – | `hit()` | const | RULE |
| `terSmallDrops`, `terMediumDrops` | `[[type, chance, value?]]` | – | `terRoll` | const | RULE data |
| `terTypes[6]` | `{share:float, solids:[5 defs], breaks:[3 defs]}`. Solid def `{type,name,shape,r,w,d,h,weight,look}`, built by `terS` (r = `Math.hypot(w/2,d/2)` for boxes). Break def `{type,name,size,r,h,hp,effect,look}` | – | rules, r3terrain | const | RULE data |
| `terLooks[6]`, `terPaint`, `terBreakArt`, `terSprites`, `terPoolCv` | colours, painters, caches | – | drawing. `terLooks[].debris` and `.glow` are also read by r3terrain and by the effects in `terBreak` / `terShatter` | const / page | VIEW |
| const `ascWave`=50, `ascTuneKeys`, `ascGuardNames` | int, string lists | – | ascent | const | RULE (`ascGuardNames` is VIEW) |
| `ascS` | `{run: run ref (identity), phase: '' \| 'interlude' \| 'summit' \| 'wave' \| 'guardian' \| 'cleared' \| 'rest', on:bool, n:int (floor started), cleared:int, t:float, f:{key: float factor in force}, guards:[foe refs], echo: foe ref or null, purse:{jade,fame,xp: float}, J0:int, F0:int, X0:int, picks:{giftId:int}, bonusJ,bonusF: float (+.05 steps), breathAt:int (−9), descended:bool, rank0:int, open0:[bool] or null, offer:[gift refs], life:bool, clock:{timer,wave,progress,final} (VIEW), start:bool}` | ascent.js | hud.js (through `ascHudClock`), music.js (`ascS.n`, `ascOnNow`), r3bosses.js (`ascOnNow`) | run (reset at prestart) | RULE except `clock` |
| `ascGifts[10]` | `{id, name, glyph, color, desc, ok(): bool closure, apply() closure}` | – | `ascDeal`, `ascPick` | const | RULE (name, glyph, colour and desc are VIEW) |
| `ascGiftsAlways` | ids `['leaf','whet','iron','abacus','seal','wheel']` | – | `ascDeal` | const | RULE |
| `account.ascent` | `{best:[int ≥6, clamp 0..9999], hero:[int × heroes], climbs:int, floors:int}` | ascent 'bank' hook. Cleaned by `metaExt('ascent')` | hall, ascent | account | RULE |
| `run.sealed` (owned by game.js, written here) | `{kills:int, elites:int, jade:int (run.jade+40), time:float, reward?:int}` | `ascBegin`, `ascGo` | game.js `jadeReward`, `runBank`; `ascTrial` | run | RULE |
| `vowDefs` | 14 × `{set:1..4, name, glyph, deg:[text], pts:[int]}`, key order iron, silk, thunder, swift, beggar, twin, bowl, rain, pond, wrath, incense, blade, hunted, breath | – | vows, ascent (`ascVow`) | const | RULE (texts are VIEW) |
| `vowIds`, `vowRoman`, `vowSetRank`=[0,9,11,14,17], `vowRankNames`, `vowLadder`, `vowThe` | consts | – | vows (`vowLadder` is a dead fallback) | const | `vowIds` RULE, rest VIEW / dead |
| `account.vows` | `{on:{id:int degree}, best:[6 int, clamp 0..60], seals:{id:int}}` | `hallActs.vowStep` / `vowClear` (page), 'end' hook (best, seals), `metaExt` clean (`vowTrim` to 30) | vows, hall | account | RULE |
| `vowRun` | null or `{deg:{id:int}, list:[[id,int]] in vowIds order, pts:int, won:bool, rainT:float, hunters:[{e: foe ref or null, next:float}], beaten:int, chip: HTML string (VIEW)}` | vows prestart, tick, bossdown | arts.js `artWardBarred` (through `vowDegree`), ascent (`ascVow`), r3bosses.js (`deg.hunted`), HUD | run (null at prestart, not cleared at lobby) | RULE |
| `vowTwinBusy` | bool re-entry guard | 'elite' hook | 'elite' hook | step | RULE |
| `runTune` keys written (owned by game.js) | float multipliers | terrain (heroDmg, qi), ascent (foeHp, foeDmg, bossDmg, bossHp, foeSpeed, spawn, elites, storm, qi), vows (foeHp, bossHp, foeDmg, bossDmg, storm, foeSpeed, qi, heal, fame, jade, heroXp, loot) | game.js | run | RULE |

## C. FUNCTIONS

**terrain.js**

| name | ~line | lines | kind | what | called from | calls out |
|---|---|---|---|---|---|---|
| `terHash(i,j,s)` | 16 | 5 | RULE | 32-bit hash → [0,1) | terrain, r3terrain (comment) | – |
| `terKey(i,j)` | 21 | 1 | RULE | cell key `(i+32768)*65536+(j+32768)` | terrain | – |
| `terS`, `terB` | 26, 29 | 4 | RULE (table builders) | build solid / break defs | top level | `Math.hypot` |
| `terMakeSolid(i,j,T,seed)` | 58 | 16 | RULE | weighted def (seed+1), rotation (seed+2), position (seed+3, seed+4), yaw (seed+5); null inside r<400 of the origin or if gone; reuses the old object unless it shattered ≥0.7 s ago | `terRefresh` | – |
| `terMakeBreaks` | 74 | 14 | RULE | n = 1/2/3 (seed+6 <.6/<.9), base angle (seed+7), radius (seed+8[+k]), def (seed+12+k) | `terRefresh` | – |
| `terRefresh(ci,cj)` | 89 | 34 | RULE (+ view events) | rebuild window, sort by distance to hero, cap, grid, add/remove | runSolids | `gameEmit('terrain','add'/'remove')` |
| `terReset(st)` | 124 | 10 | RULE | new field: clear, stage, seed = stage*7919 + (testSeed \| random 0..999999) | prestart hook | `gameEmit('terrain','remove')` |
| `terClearAll` | 134 | 6 | RULE | clear field, keep seed and `gone` | prestart (`ter.on` false), lobby | `gameEmit` |
| `terSolidAt(i,j)` | 140 | 6 | RULE | standing solid of a window cell | push, blocked, `terMaster` | – |
| `terPushOne(o,r,s)` | 150 | 23 | RULE | circle-circle / circle-AABB pushout, sets normal | `terPush` | – |
| `terOverlap` | 173 | 5 | RULE | overlap test | `terBlocked`, `terMaster` | – |
| `terPush(o,r)` | 179 | 11 | RULE | push through every overlapping cell, i-major; returns the last solid hit | runSolids, `terFree` | – |
| `terBlocked(x,y,r)` | 190 | 7 | RULE | any overlap | runSolids | – |
| `terFree(x,y,r=20)` | 198 | 5 | RULE | up to 6 pushes, new object | event hook | – |
| `terDamage(b,dmg)` | 206 | 6 | RULE | `hp -= dmg`, `hitT = time`, break at ≤0 | strike, shot, hit hook | `gameEmit('terrain','hit')` |
| `terStrike(x,y,r,dmg)` | 213 | 11 | RULE | area damage, once per breakable per step (`hitT`) | arts.js `artBlast`, artsx1.js dawn sweep, hazard hook, `terMaster` | – |
| `terShot(s)` | 225 | 11 | RULE | shot vs breakables, once per shot through `s.hits` | arts.js `artStepShot` | – |
| `terRoll(b,table)` | 236 | 7 | RULE | one random draw, cumulative table, shard/gear × `runTune.loot` | `terBreak` | `runDrop` |
| `terBreak(b)` | 245 | 25 | MIXED: 251 (`runFx`), 257/260/263/266 (`float`, `burst`) are VIEW, rest RULE | kill breakable: qi, roll, effect | `terDamage`, runSolids | `runDrop`, `runFx`, `float`, `burst`, `gameEmit('terrain','break')` |
| `terShatter(s)` | 270 | 5 | MIXED: `runShake`, `burst` VIEW | solid destroyed, `gone` | `terMaster` | `runShake`, `burst`, `gameEmit` |
| `runSolids` (assigned lambda) | 279 | 68 | MIXED: line 310 `runFx` spark VIEW | the step (D) | game.js `tick` through `runSlot` | `hit`, `runFx` |
| `terMaster(e)` | 348 | 10 | RULE | boss shatters solids within e.r+6, strikes 999 | runSolids | – |
| hooks prestart / lobby / hit / hazard / event | 360–379 | 20 | RULE | see I | `gameEmit` | – |
| `terLook`, `terE`, `terR`, `terPoly`, `terGlow`, `terPrism`, `terTiles`, `terCyl`, `terRoof`, `terPine`, `terBlob` (own LCG), `terStone`, 34 `terPaint.*` painters, `terSprite`, `terPoolSprite`, `terNative3dOn`, `terVisible` (W, H), `terBlit`, `terDebris`, `terDrawUnder`, `terDrawOver`, `r3Paint('under')` registration | 383–669 | about 290 | VIEW (Classic 2D, dropped) | – | game.js draw, `r3Paint` | canvas |

**ascent.js**

| name | ~line | lines | kind | what | called from | calls out |
|---|---|---|---|---|---|---|
| `ascFresh`, `metaExt('ascent', …)` clean | 18–24 | 7 | RULE (save) | default and clean of records | meta.js | `metaObj`, `metaInt` |
| `ascRec`, `ascBest(s=stage)` | 25–26 | 2 | RULE | records access | many | – |
| `ascOpen` | 30 | 7 | RULE | `rankAscentOpen()` (realm index ≥7); fallback fame ≥10000 is dead | win gate, hall | ranks.js |
| `ascPerk(key,fb)` | 37 | 4 | RULE | `rankPerk` or fallback | several | ranks.js |
| `ascVow(re)` | 42 | 5 | RULE | degree of the first vow whose name matches (vowDefs key order) | gifts `ok`, `ascRest` | vows.js |
| `ascTuneAt(n)` | 48 | 4 | RULE | floor factors (J) | `ascTune`, text | `Math.pow` |
| `ascShare(n)` | 52 | 1 | RULE | min(1.25, .5+.05n) | `ascFloorClear`, text | – |
| `ascKeep` | 53 | 1 | RULE | 1 if descended, else max(.5, fallKeep) | bank, text | – |
| `ascTrial` | 55 | 5 | RULE | trial reward with runBank's formulas, won=true | summit, `ascGo` | `jadeReward` |
| `ascNum` | 60 | 1 | VIEW | thousands spacing | text | – |
| `ascPurseKept` | 61 | 4 | RULE | floor(purse × keep) | bank, pause | – |
| `ascLive`, `ascOnNow` | 65–66 | 2 | RULE | `run` identity + phase / on | many, other files | – |
| `ascDeal` | 93 | 7 | RULE | deal 3–4 gifts (E) | `ascRest` | – |
| `runWinGate` (assigned) | 102 | 9 | RULE | master fell: floor clear, begin, or refuse | game.js `tick` | – |
| `ascReset` | 111 | 4 | RULE | zero `ascS` (keeps rank0 and open0) | prestart, `ascBegin` | – |
| `ascClearField` | 115 | 5 | RULE | vanish live foes, clear hazards, delay spawns | begin, interlude end, clear, cleared end | `runVanish` |
| `ascBegin` | 120 | 11 | RULE | seal the trial, interlude 1.6 s | win gate | `evFinish` |
| `ascTune(n)` | 133 | 4 | RULE | `runTune[k] = runTune[k] / old * new` | `ascNextFloor` | – |
| `ascNextFloor` | 137 | 9 | MIXED (`announce` VIEW) | n++, tune, wave phase, one event slot at +12 s | `ascPick`, `ascGo` | `announce` |
| `ascGuardian` | 146 | 51 | MIXED (`announce`, `sprites.rivals`, `runFig` VIEW) | spawn the guardian | ascent tick | `spawn`, `runMakeRoom`, `evFinish`, `gameEmit('boss')` |
| `ascEchoBoss(n)` | 198 | 1 | RULE | `runBosses[(stage + floor(n/3)) % 6]` | guardian, prebuild | – |
| `ascPrebuildEcho` | 200 | 10 | VIEW | 3D rig prebuild | `ascRest` (setTimeout 80 ms) | r3 |
| `ascFloorClear` | 210 | 15 | MIXED (`announce`) | rewards, heal, purse | win gate, ascent tick | `heal`, `makeItem`, `tier`, `nextPage` |
| prestart / tick hooks | 226–243 | 18 | RULE | D | – | – |
| `pagehide` listener | 246 | 1 | RULE (outside world) | close mid-run = `end(true, ascS.on)` | browser | `end` |
| `ascOpenPanel` | 249 | 5 | MIXED: `state='choosing'` is RULE; `keys` / `stick` / `hudOpen` / `gameEmit('choice')` | open a choice | summit, rest | hud |
| `ascTrialLine`, `ascTuneLine`, `ascBtn` | 254–266 | 13 | VIEW | text | panels | – |
| `ascSummit` | 267 | 20 | MIXED: line 268 `phase='summit'` RULE, rest VIEW | summit panel | ascent tick | hud |
| `ascRest(first)` | 287 | 34 | MIXED: lines 288–291 RULE (phase, start, ascLife revive, deal), rest VIEW | rest panel | ascent tick, `ascGo` | hud, `toast` |
| `ascPick(i)` | 321 | 11 | RULE (+`hudClose` / `resume`) | apply a gift, next floor | `hudActions.ascGift`, keydown | `gameEmit('picked')`, `resume` |
| `ascGo` | 332 | 10 | RULE | start the climb: J0/F0/X0, freeze reward, qi ×.6 | `hudActions.ascUp`, key A | – |
| `ascFinish(descend)` | 342 | 5 | RULE | `end(true,false)` | `ascBank`, `ascDown` | `end` |
| `hudActions.ascBank` / `ascUp` / `ascGift` / `ascDown` | 347–350 | 4 | RULE guards (phase checks: bank only at summit; down only at rest and not `start`) | commands | hud | – |
| `hudGrace.asc`, keydown | 351–360 | 10 | VIEW (input) | keys B, A, 1–4, D; 300 ms grace via `performance.now` | window | – |
| 'bank' hook | 363 | 14 | RULE (account) | purse to account, records, `r.ascent` | game.js `runBank` | `gainHeroXp`, `levelCap`, `rankIndex`, `stageUnlocked` |
| `ascHudClock` | 379 | 9 | VIEW | clock text | hud.js `hudClock` | `clock` |
| `hudExt.chips` / `pause` / `results`, `hallExt.court` / `hero` / `records`, `hallActs.ascInfo` | 388–436 | 49 | VIEW (page) | screens | hud, hall | – |

**vows.js**

| name | ~line | lines | kind | what | called from | calls out |
|---|---|---|---|---|---|---|
| `metaExt('vows')` clean | 29 | 11 | RULE (save) | clamp degrees, seals, best[6] clamp 0..60, trim on to 30 | meta.js | `vowTrim` |
| `vowPerk(key)` | 42 | 6 | RULE | `rankPerk` (bool → 0/1); `vowLadder` fallback is dead | many | ranks.js |
| `vowFull`, `vowRankName`, `vowPct`, `vowBonusText` | 50, 51, 83, 84 | 5 | VIEW | text | page | – |
| `vowPtsOf(id,d)`, `vowSum(on)` | 52–53 | 2 | RULE | points | many | – |
| `vowTrim(on,cap)` | 55 | 8 | RULE | delete the most expensive (first in key order on ties) until it fits | clean, `vowSworn` | – |
| `vowAllowed(id,q)` | 64 | 5 | RULE | breath needs `q.lives > 0` or `q.wardCd > 0` (q defaults to `buildHero(chosen)`) | `vowSworn`, page | meta.js `buildHero` |
| `vowSworn(q)` | 70 | 5 | RULE | effective vows: open sets, allowed, trimmed to cap | prestart, page | – |
| `vowCount` | 75 | 1 | RULE (unused in my files, measured by grep: no caller) | – | – | – |
| `vowSleeps(s=stage)` | 76 | 1 | RULE | `account.peril[s] < 1` | prestart, page | – |
| `vowBonus(P,won)` | 79 | 4 | RULE | reward factors [jade, fame, xp, loot] | prestart, bossdown, end, page | – |
| `vowDegree(id)`, `vowPoints()` | 92–93 | 2 | RULE | – | arts.js, ascent; `vowPoints` has no caller (grep) | – |
| prestart hook | 95 | 28 | RULE (`chip` string VIEW) | apply all vows (D, section on vows) | game.js `start` | – |
| start / bossdown / elite / event / boss / tick hooks | 123–171 | 49 | RULE | see I | game.js | `spawn` |
| `vowHunt(h)` | 172 | 11 | MIXED (`sprites.rivals`, `announce` VIEW) | spawn a hunter rival | vows tick | `evNearby`, `spawn` |
| end hook | 183 | 11 | RULE (account) | best, seals, `r.vows` | game.js `end` | – |
| `hudExt.chips` / `pause` / `results`, `hallExt.court` / `records`, `vowDialog`, `hallActs.vowOpen` | 196–266 | about 70 | VIEW (page) | screens | hud, hall | – |
| `hallActs.vowStep(arg)` | 267 | 9 | MIXED: account action (lines 268–273) + `save` / `hallRefresh` / `vowDialog` | raise or lower one degree ('id:±1'). Raising is refused if the set is locked, the vow is not allowed, or the trial sum > cap; lowering is always allowed | page | `hallSay`, `save` |
| `hallActs.vowClear` | 276 | 1 | MIXED: account action `on={}` | clear all | page | `save` |

## D. ORDER

**Run start (game.js `start`, read):**
1. `runClear` (time=0, `foes=[]` and so on), `p = buildHero(chosen)`, `runTuneReset`.
2. `gameEmit('prestart')`, listeners in load order:
   1. ranks.js run perks (`runTune` jade/fame/xp/loot; `p.rerolls`, `dashCd`, …).
   2. terrain: `steelT = mindT = 0`; `terReset(stage)`, which draws the seed (random draw T1) unless `testSeed` is set. With `ter.on` false: `terClearAll`.
   3. vows: `vowRun = null`; return if `!vowPerk('vows')` or `vowSleeps()`; `deg = vowSworn(p)`; return if `pts` = 0; build `vowRun`. Then multiply in this fixed order:
      1. iron foeHp, bossHp
      2. silk foeDmg, bossDmg
      3. thunder storm
      4. swift foeSpeed
      5. beggar≥2 qi
      6. bowl heal
      7. pond1 (dashCharges, dashCd) / pond2 (dashCharges)
      8. wrath≥2 bossHp, bossDmg
      9. incense (bossAt, bossHp, fame, jade, heroXp)
      10. blade (weaponSlots, startWith)
      11. breath (lives, wardCd, ward)
      12. hunted (hunters)
      13. loss bonus factors jade, fame, heroXp, loot.
   4. ascent: `ascReset`; `rank0 = rankIndex()`; `open0`.
3. game.js: `nextElite /= elites`; `nextStorm /= storm`; `Object.assign(p, {charges: dashCharges, ward: wardCd > 0, …})`; … 6 bandits spawn.
4. `gameEmit('start')`: ranks (`ward = true` at rank index ≥14), then vows (breath: `ward = false`).

The terrain window is first built inside the first step's `runSolids`, because `ci` is NaN.

**Each step (game.js `tick`, read).** Nothing below runs while `state` is not `'running'` (paused, choosing, over): no terrain timers, no ascent or vow ticks.
1. `time += dt`; dps ring; `runDirector` (boss at `run.bossAt`; elites; storms; spawns); `evTick`; `runPlayer`; `runMoveFoes`.
2. `runSolids(dt)`. If it throws, game.js switches it off for good.
   1. Return if `!ter.on || !p`.
   2. If the hero's cell (`floor((p+120)/240)`) changed, `terRefresh`:
      - candidates, i outer, j inner, over [ci−5, ci+5]
      - `terD` = squared distance to `p` now
      - stable sort; truncate to 36 / 26
      - `terLive` entries not marked are deleted (emit remove)
      - lists and grid rebuilt; new objects emit add.
   3. Hero: if 10 < |move since last step| < 400, sweep in `ceil(md/10)` steps from `terHeroP`, pushing radius 14 at each point. Then `terPush(p,14)`. Store `terHeroP`.
   4. Foes, in array order: skip dead; boss → `terMaster` (shatter overlapping solids, `terStrike(r+6, 999)`), continue; skip rider and ring warden; if `terPush(e, e.r)`:
      - `kx = ky = 0`
      - tangent (−NY, NX); side from the dot product with the direction to the hero (|dot| < .1 → `e.seed < 4.5 ? 1 : −1`)
      - step = 0 if stunned, else .9·speed·dt·side
      - move, push again.
   5. Hazards with `type 'missile'`, `life > 0` and `terBlocked(r=3)`: spark fx (VIEW); `life = 0`; `x = y = 1e9`.
   6. Drops without `terOk`: set `terOk = 1`; if blocked at r=10, up to 6 pushes.
   7. Breakables in `ter.breaks` order: alive and within b.r+14 of the hero → `terBreak`.
   8. Pools in array order: skip t≤0; `t -= dt`; `tick -= dt` ≤ 0 → `tick = .5`; each foe in `foes` order (alive, hp>0) within q.r+e.r takes `hit(e, p.damage*.6, {proc:false, src:'terrain'})`. That hit draws a crit random number and emits 'hit', which reaches the terrain hit hook.
   9. `steelT` expiry → `heroDmg /= 1.25`; then `mindT` expiry → `qi /= 1.3`.
3. `runHazards`: storm life ends → `runStormBurst` → 'hazard' 'storm' → `terStrike(h.x, h.y, h.r, 30)` → then the storm checks whether it hits the hero.
4. `artTick`: `terShot` after each shot moves (before its foe checks); `artBlast` calls `terStrike` before hitting foes; every `hit()` emits 'hit' → breakables within 60 of the foe take the final damage (skipped if `hitT === time`). `kill(boss)` emits 'bossdown' → vows raise to the win factors (first time only).
5. `runKeep(foes)`. If the boss is dead and `runWinGate` is set:
   - if `ascS.run === run` and `phase` is set: if `phase === 'guardian'` and `b === echo` → `ascFloorClear`; return true.
   - else if `!ascOpen()` → false → `end(true, true)`; return.
   - else `ascBegin` → true.
   Then game.js: `run.won = true`; `boss = null`.
6. `p.hp <= 0` → `end(false, true)`; return.
7. `runCollect`, `runAgeFx`, level-up check, `runNextChoice` (may set `state = 'choosing'`).
8. `gameEmit('tick')` (runs even if step 7 just opened a choice):
   - **vows:** breath forces `lives = 0`, `ward = false`, `wardCd = 0`. Pond≥2 forces charges to 0. Rain: if `time >= rainT`: `rainT = time + 8|12`; angle a (random); spawn 3 archers at a−.3, a, a+.3. Hunted: for each hunter: if it has a foe — alive → continue; dead → `beaten++` unless `gone`, `e = null`, `next = time + 20`. Then if `time >= next && !boss` → `vowHunt`.
   - **ascent:** return unless live.
     - interlude: `t -= dt`; if ≤0 and running → `ascClearField`, `ascSummit` (state choosing).
     - wave: `t += dt`; if ≥50 → `ascGuardian`.
     - guardian: if the `guards` list is non-empty and all are dead → `ascFloorClear`.
     - cleared: `t -= dt`; if ≤0 and running → `ascClearField`, `ascRest(false)`.

**Ascent commands (from the panel, between steps):**
- `ascGo`: `J0, F0, X0 = ascTrial()`; `on = true`; `sealed.reward = J0`; `qi *= .6`; with the `startGift` perk → `ascRest(true)`, else `resume` and `ascNextFloor`.
- `ascPick(i)`: `apply`; `picks++`; emit 'picked'; `resume`; `ascNextFloor` (n++, `ascTune`, wave, `slots = [time + 12]`, maybe `seen.clear`).
- `ascFinish`: `end(true, false)`.

**Run end (`end`):**
1. `state = 'over'`.
2. `runBank`: won → `run.jade += 40`, bossLoot, sweep; fame / jade / xp from `run.sealed` when set; …; then 'bank' → ascent: if `on`, kept purse to the account, `gainHeroXp`, `r` fields, records `climbs++`, `floors += cleared`, `best` / `hero` max.
3. `r.build`.
4. 'end': arts, then ranks (`rankSettle`, `r.rankUp` overwritten from `rankUi.start`), then vows (if `r.won`: best per stage, seals; `r.vows`), music, saves.
5. `save()`; `hudResults`.

**Lobby:** 'lobby' → `terClearAll`; `steelT = mindT = 0`. `ready()` resets `runTune`. `vowRun` stays until the next prestart.

## E. RANDOM DRAWS (all gameplay unless marked)

| function | decides | condition |
|---|---|---|
| `terReset` | field seed `floor(rand·1e6)` | every prestart with `ter.on` and `testSeed == null` |
| `terRoll` | breakable loot roll (1 draw) | every break |
| → `runDrop` (game.js) | spread x, y (2 draws). Gear: `makeItem` draws. Shard: hero draw | each drop, except qi folded into an orb at the 380-drop cap (0 draws) |
| → `hit()` from fire pools (game.js) | crit draw (`opts.crit` undefined); `runNumber` jitter draw (cosmetic, same stream) | each pool hit; jitter only if crit or effects < cap·.6 |
| `ascDeal` | gift picks, 1 per gift (splice) | every rest |
| `ascGuardian` g=0 | ring offset angle | floors 1, 4, 7, … |
| `ascGuardian` g=1 | offset angle; which rival (splice), 1 per rival | floors 2, 5, … |
| `ascGuardian` g=2 | echo spawn angle | floors 3, 6, … |
| → `spawn` (game.js) | `cd`, `seed` (2 draws); plus an edge distance draw when no x/y is given (echo, rain archers) | each spawn that succeeds the cap check |
| → gift 'peak' `evBlessings(1)` | blessing | when picked |
| → `ascFloorClear` `makeItem`, `nextPage` (`pick`) | item, page | every floor clear; page on n%3 == 0 |
| vows 'elite' | twin angle, 1 per twin | twin vow, every elite spawn |
| vows tick rain | volley angle | every 8 or 12 s |
| `vowHunt` | which rival; `evNearby` angle | hunter due and no boss; `who` is drawn even if the spawn then fails |
| `terBlob` | own LCG (16807) | VIEW only, dropped |

## F. MATHS IN RULE CODE

| function | which | for |
|---|---|---|
| `terS` | `Math.hypot(w/2, d/2)` | bounding r of boxes. Measured: the cheval (120×40) gives 63.24555320336759, while `sqrt` gives 63.245553203367585. Copy the table values from Node. |
| `terMakeSolid` | `Math.PI` | rot, yaw (yaw is VIEW only) |
| `terMakeBreaks` | `Math.cos`, `Math.sin`, `Math.PI` | breakable positions (collision-relevant) |
| `terPushOne` | `Math.sqrt` | pushout |
| runSolids | `Math.hypot` ×2 | hero move length `md`; foe→hero length `hd` |
| `ascTuneAt` | `Math.pow(1.2|1.1|1.15, n)` | floor factors. Measured: 148 of n = 0..200 differ from repeated multiplication. |
| `ascGuardian` | `cos`, `sin`, `PI` | guardian ring positions |
| `vows` 'elite' | `cos`, `sin` | twin positions |
| `vowHunt` | `Math.pow(1.25, beaten)` | hunter hp |
| (indirect) `evNearby`, `spawn` | `cos`, `sin` | spawn positions |

## G. TRANSLATION TRAPS

| function | trap |
|---|---|
| `terHash` | `Math.imul` + `^` + `>>>` on int32. In GDScript, the product of two uint32 values (up to about 1.8e19) **overflows int64**, so split the multiply (16-bit halves) and mask with `& 0xFFFFFFFF`. Negative i, j must first become their uint32 view (`i & 0xFFFFFFFF`). Shifts must apply to the masked uint32. Result: `uint32 / 4294967296.0`. Measured: a BigInt emulation of this recipe matched JS on 100,000 random inputs. Worked values (Node): `terHash(0,0,0) = 0.5421679092105478` (uint32 2328593439); `terHash(3,-2,7919) = 0.5908111545722932` (2537514587); `terHash(-5,11,139300) = 0.09817207395099103` (421645847); `terHash(-1,-1,1000000) = 0.9369529327377677` (4024182204). |
| `terRefresh` | Field fixtures (Node, p at 0,0, time 0), measured: `testSeed` 12345, stage 0 → seed 12345, 28 solids, 26 breaks, first solid `[id 8589541383, 'pavilion', x −474.1107876226306, y 233.78289698809385]`, first break `[8590589948, 'clayjar', 442.9018943886023, −222.61184938691173, hp 8]`. `testSeed` 777, stage 3 → seed 24534, 24 / 23, first solid `[8590065659, 'sampan', −0.19845043386141117, −479.7263496396057]`. Script: `…/port/inv/terrain-ascent-vows/layout.cjs`. |
| `terRefresh` | `sort(terByDist)` is stable in V8, but Godot's `sort_custom` is not; the order decides which objects survive the 36/26 cut. Measured: 0 tied distances in 300 layouts, but use a stable sort, or a tie-break on candidate index. |
| `terRefresh` | Floor of negatives: `Math.floor((x+120)/240)`. Integer division in GDScript truncates toward zero; use `floori` on the float. |
| `terKey` / ids | `id = key*4+k` up to about 1.7e10. Must be int64, never `PackedInt32Array` and never a float32. |
| `terRefresh`, `terReset` | `ci`, `cj`, `terHeroPX` use NaN as "unset" (`NaN !== x` forces a refresh; `md` NaN skips the sweep). Use explicit flags in GDScript, since int fields cannot hold NaN. |
| `terMakeSolid` | `def.shape && h<.5 ? π/2 : 0`: shape 0 always gives rot 0. `rot ? d : w` uses truthiness of π/2. |
| `terRoll` | Cumulative `u -= chance*k` over table order. Entries without a value → `runDrop`'s `o.value || default` (jade 3, others 1). |
| `terShot` | `s.r || 10` (0 counts as unset). `s.hits?.add(b)` puts breakable objects into the shot's foe Set (an identity Set mixing two kinds). |
| `terDamage` / `terStrike` / hit hook | `hitT === time` means "once per step". Compare against the step counter or exactly the same float. |
| `terBreak` / `terShatter` | `time || 1e-3` (time 0 fallback). |
| `terBreak` fire | `pools.find(q => q.t <= 0)`; if none and length < 6, push; else reuse `pools[0]` (allocated object thrown away). |
| runSolids / `terPush` | Pushes go cell by cell in i-major order and the "hit" returned is the last one. The foe slide uses the normal of the last push. The order matters. |
| `ascTune` | `runTune[k] / (ascS.f[k] || 1) * t[k]`: divide, then multiply, in that exact order. Other features multiply the same keys (vows, ranks), so the float result depends on order. |
| vows prestart | Multiplication order on `runTune` (see D). `bossdown`: `runTune.jade *= w[0]/l[0]` (ratio first). |
| `ascS.run === run`, `b === ascS.echo`, `out.includes(g)` | Identity comparisons. Give each run and each foe a stable id. |
| `ascS.guards`, `ascS.echo`, `vowRun.hunters[].e` | Hold foe references and read `e.dead` / `e.gone` **after `runKeep` has removed the foe from `foes`**. With packed arrays and reused slots, keep a stable foe id and a "dead/gone" record. |
| `ascGifts` ok/apply, `evBlessings` | Closures stored in tables. They read live globals (`p`, `runTune`, `ascS`) when called, so nothing is captured early. `ascS.offer` holds gift refs until the pick. |
| `ascDeal` | `splice(floor(rand*len), 1)`. Reproduce the index maths exactly (`floor(r*len)`), with the same pool order (`ascGifts` order filtered). |
| `ascGuardian` g=1 | `evRivals.filter(...)` order, then splice by random index. |
| `ascPerk` uses | `+ascPerk('gifts',3) || 3`, `+ascPerk('fallKeep',.5) || .5`, `+ascPerk('restHeal',.25) || .25`: a perk of 0 would fall back. |
| gifts | `(p.lives || 0)`, `ascS.picks[id] || 0`, `(p.rerolls || 0)`. |
| `ascS.purse` | Fractional accumulation (`J0 * (share + bonusJ)`; `bonusJ` grows by .05, a non-exact float); floored only at the bank and in the text. Same order needed. |
| `vowPerk` | `+!!v` (bool to 0/1); `typeof v === 'number'`. |
| `vowTrim` | Strict `>`, so on ties the first key in iteration order is deleted. `vowSworn` builds keys in `vowIds` order; `account.vows.on` has the player's insertion order (`vowStep`), and the clean function rebuilds it in `vowIds` order. |
| `ascVow` | Regex on vow names, iterating `vowDefs` keys in order. |
| `vowStep` | `String(arg).split(':')`, `+s || 0`; `ascPick(+i)` takes a string from `dataset`. |
| `run.bossAt = Infinity` | GDScript float `INF` works; keep it a float. |
| `vowDegree` | `vowRun && vowRun.deg[id] || 0`. |
| hunters | Integer `ceil(e.max * 1.25^beaten)`. Guardians: `e.hp = e.max = e.max * 3` (integer). |

## H. OUTSIDE WORLD (rule code only)

| function | what | in the port |
|---|---|---|
| `terRefresh`, `terReset`, `terClearAll`, `terDamage`, `terBreak`, `terShatter` | `gameEmit('terrain', add/remove/hit/break/shatter, obj)` read by r3terrain | step events (with id, type, x, y, size, hp) |
| `terBreak`, `terShatter`, runSolids | `runFx`, `float` (text), `burst`, `runShake` | events: `ter_break_fx`, `float_text`, `shake` |
| `terBreak` | `terLooks[stage].debris` colour | the view looks it up from stage and type |
| `terReset` | `Math.random` for the seed | the seeded run stream (or a seed argument) |
| `ascGuardian`, `vowHunt` | `sprites.rivals[...] = sprite(avatar())`, `runFig` | the view prepares models from a spawn event |
| `ascNextFloor`, `ascGuardian`, `ascFloorClear`, gift 'peak', `vowHunt` | `announce(text)` | announce event |
| `ascRest` | `toast` (ascLife revive) | event |
| `ascOpenPanel`, `ascSummit`, `ascRest` | `state = 'choosing'`, `keys.clear()`, `stick = null`, `hudOpen`, `gameEmit('choice')` | the fight enters "awaiting ascent choice {kind, offer}"; the answer comes back as a command (`asc_bank`, `asc_up`, `asc_gift i`, `asc_down`) |
| `ascPick`, `ascGo`, `ascFinish` | `hudClose`, `resume`, `end` | command handling inside the core |
| `ascRest` | `setTimeout(80)` → `ascPrebuildEcho` (r3) | view-only event "next floor is an echo of boss X" |
| `pagehide` | closing the browser mid-climb = `end(true, ascS.on)` | an app-quit / disconnect action into the core |
| keydown listener | `performance.now`, `modal`, `hudUi` | view input → commands |
| `ascOpen`, `ascPerk` | `console.error`, try/catch | none |
| vows prestart | `vowRun.chip` HTML | view builds it |
| `vowStep`, `vowClear` | `save()`, `hallRefresh`, `hallSay`, DOM focus | named account actions `vow_step(id, ±1)` and `vow_clear`; the page saves |
| `vowAllowed` | `buildHero(chosen)` | context argument (hero build) |
| `ascOpen`, `vowPerk`, `ascPerk` | `rankPerk` reads `account.fame` (cached) | context value (rank perks) |
| `spawn` (game.js) via echo `{angle}` and rain archers `{angle}` | **W and H (screen size)** set the spawn distance | a fixed view-size constant in the core context |

## I. LINKS

| name | dir | when |
|---|---|---|
| `runSolids` slot | terrain sets, game.js calls | every step after `runMoveFoes` |
| `runWinGate` slot | ascent sets, game.js calls | boss dead in step |
| `terStrike` | arts.js `artBlast`, artsx1.js dawn sweep call in | hero blasts |
| `terShot` | arts.js `artStepShot` calls in | every shot move |
| `terDrawUnder`, `terDrawOver` | game.js Classic draw | dropped |
| on 'prestart' | terrain, vows, ascent | run start |
| on 'start' | vows | after prestart |
| on 'lobby' | terrain | lobby |
| on 'hit' (e, dmg) | terrain | every `hit()` |
| on 'hazard' (type, h) | terrain (storm only) | storm burst |
| on 'event' (phase, s) | terrain (moves `s.spot` for every phase except finish); vows (begin + rival + beggar → `ev.rival.loot = 'guard'`) | events |
| on 'bossdown' | vows | any boss killed (master or echo) |
| on 'boss' (b) | vows (wrath edits `b.special`, `b.cast`) | `runSummonBoss` and the ascent echo |
| on 'elite' (e) | vows (beggar loot, twins) | every `spawn(..., {elite: true})`, ascent wardens included |
| on 'tick' | vows, then ascent | end of each step |
| on 'bank' (r, won) | ascent | in `runBank` |
| on 'end' (r) | vows | after bank |
| emit 'terrain' | terrain → r3terrain | see H |
| emit 'boss' | ascent (echo) → vows, others | echo spawn |
| emit 'choice', 'picked' | ascent → hud, sound | panels, gift pick |
| `hudExt.chips` / `pause` / `results`, `hallExt.court` / `hero` / `records`, `hallActs`, `hudActions`, `hudGrace` | ascent, vows push | page |
| `metaExt('ascent')`, `metaExt('vows')` | register save sections | load |
| `ascHudClock` | hud.js reads | every HUD frame |
| `ascOnNow`, `ascS.n` | music.js, r3bosses.js read | view |
| `vowDegree('breath')` | arts.js `artWardBarred` reads (bars arts shield, parry, gate) | card offers, forge |
| `vowRun.deg.hunted` | r3bosses.js reads | view prebuild |
| `vowDefs`, `vowDegree` | ascent reads | gifts |
| globals read | `p`, `foes`, `hazards`, `drops`, `time`, `stage`, `peril`, `kills`, `boss`, `run`, `runTune`, `chosen`, `state`, `account`, `stages`, `heroes`, `evDefs`, `evRivals`, `runBosses`, `runKinds`, `runLooks`, `modal`, `hudUi` | – |
| globals written | `p.x`, `p.y`, `inv`, `hp`, `max`, `lives`, `ward`, `wardCd`, `dashCharges`, `charges`, `dashCd`, `dmgMul`, `rerolls`, `banishes`, `weaponSlots`, `startWith`; foe `x`, `y`, `kx`, `ky`, `stun`, `hp`, `max`, `loot`, `name`, `look`, `duel`, `elite`, `ev`, `special`, `cast`, …; hazard `life`, `x`, `y`; drop `x`, `y`, `terOk`, `pull`; `runTune.*`; `run.bossAt`, `sealed`, `slots`, `seen`, `spawnIn`, `nextElite`, `nextStorm`, `loot.*`; `hazards.length = 0`; `boss`; `state`; `account.jade`, `fame`, `ascent`, `vows`; hero xp | – |

## J. NUMBERS IN CODE

Counts (read, approximate):
- terrain rules: about 45 literals
- ascent rules: about 45
- vows: about 40 outside `vowDefs` texts and degree arrays

Full list:

| where | numbers |
|---|---|
| `terMakeSolid` | rot if hash < .5; reuse window .7 s; slack = max(0, 120 − 42 − r) |
| `terMakeBreaks` | n: <.6 → 1, <.9 → 2, else 3; radius n=1: hash·50; n>1: 28 + hash·30; angle step 2π/3; def thresholds .6 / .9 (small, medium, special) |
| hash seed offsets | +0 cell kind, +1 def, +2 rot, +3 x, +4 y, +5 yaw, +6 count, +7 angle, +8..+10 radius, +12..+14 def |
| `terPushOne` | eps 1e-6 (circle), 1e-9 (box) |
| `terFree` | default r 20, 6 tries; event spot r 40 |
| `terShot` | default shot r 10 |
| drops | qi 5 (medium) / 3 (small and special), spread 10; loot spread 14; tables `terSmallDrops`, `terMediumDrops` |
| fire | pool r 70, life 4 s, first tick .2, then every .5; max 6 pools; damage `p.damage` × .6 |
| steel | `heroDmg` ×1.25 for 10 s (refresh, no stack) |
| mind | `qi` ×1.3 for 12 s |
| bell | radius 220, stun 1.2 s |
| runSolids | sweep if 10 < md < 400, step 10; foe slide .9 × speed; side dead zone .1; `e.seed` split 4.5; missile r 3; drop r 10 × 6 tries |
| `terMaster` | reach e.r + 6, breakable damage 999 |
| hooks | hit splash radius 60; storm breakable damage 30 |
| view-only fx | break fx r×2.4 / .35 s; shatter shake .18, burst r+40; float y −40 |
| ascent flow | wave 50 s; interlude 1.6 s; cleared 1.4 s; retry at 49.5; spawn delay ≥1.8 s; elite and storm ≥ now+4; p.inv ≥3 (begin), ≥2 (clear); sealed jade +40; event slot +12 s |
| `ascTuneAt` | foeHp 1.2ⁿ, foeDmg 1.1ⁿ, bossDmg 1.1ⁿ, bossHp 1.15ⁿ, foeSpeed min(1.24, 1+.02n), spawn min(1.5, 1+.05n), elites min(3, 1+.2n), storm min(2, 1+.08n) |
| `ascShare` | min(1.25, .5+.05n); keep .5 / perk |
| wardens | count min(6, 2+⌊n/3⌋), radius 420, hp ×3, all but the last get loot 'guard' |
| rivals | count n≥5 ? 3 : 2, radius 340, duel t 1.5 + i·.6, hp ×3, i>0 loot 'guard' |
| echo | charge 3, cast every × .6, next storm +1 s; n≥9: 2 guards at ±.6 rad, distance 80 |
| floor clear | heal max(.25, restHeal) × max; item tier + min(8, ⌊n/2⌋), min rarity n≥6 ? 3 : 2; shards 2+⌊n/3⌋; stones 10+2n; page if n%3 == 0 |
| ascend | qi ×.6 |
| gifts | max 3 picks each; 3–4 offered; breath gap 3 floors; whet ×1.12; iron +40 max, heal 40; wind dashCd /1.15 (min .4), +1 charge first time; abacus and seal +.05; wheel +2 rerolls, +1 banish; leaf 2 level-ups |
| records | clamp 0..9999; fallback open at 10,000 fame |
| view | keydown grace 300 ms; `hudGrace` 400 ms; prebuild 80 ms |
| vows | degree tables in prestart (iron [1.25, 1.5, 2] / [1.15, 1.3, 1.5]; silk [1.25, 1.5, 2]; thunder [1.6, 2.5]; swift [1.12, 1.25]; beggar2 qi .7; bowl .5 / 0; pond1 −1 charge (min 1), cd ×1.5; wrath2 bossHp 1.5, bossDmg 1.25; incense bossAt 150 / 120, bossHp [1.25, 1.5], fame and jade [1.3, 1.8], xp [1.2, 1.5]; blade); bonus .04 / .04 / .03 / .02 per point, P clamp 0..30; wrath enrage .5 / .85, every and cast /1.7; rain first at 10 s, every 12 / 8 s, 3 archers spread .3 rad; hunters first at 30 s, +20 after a kill, +5 retry, distance 340, ×1.25 per beaten, duel t 1.5; twins at 55; best clamp 60; load trim cap 30 |

## K. PROPOSED GDSCRIPT MODULES

| file | holds | est. lines | depends on |
|---|---|---|---|
| `core/terrain/ter_hash.gd` | `imul32`, `u32`, `ter_hash`, `ter_key` | 40 | – |
| `core/terrain/ter_data.gd` (or JSON) | `terTypes` (r copied from Node, not recomputed), drop tables, constants J | 90 | – |
| `core/terrain/ter_field.gd` | window state, `make_solid`, `make_breaks`, `refresh` (stable sort), `reset`, `clear_all`, `solid_at`, the `gone` set, `live` dict | 200 | hash, data, rng |
| `core/terrain/ter_collide.gd` | `push_one`, `overlap`, `push`, `blocked`, `free`, last normal | 110 | field |
| `core/terrain/ter_break.gd` | `damage`, `strike`, `shot`, `roll`, `break`, `shatter`, effects, pools, buffs | 170 | field, fight drops, hit, rng, events |
| `core/terrain/ter_step.gd` | `run_solids` steps 1–9, `master`, hook handlers (hit, hazard, event) | 150 | all of the above, foes / hazards / drops arrays |
| `core/ascent/asc_rules.gd` | `tune_at`, `share`, `keep`, `trial`, gifts table + ok/apply as match branches, `deal` | 180 | runTune, hero, rng, vows |
| `core/ascent/asc_flow.gd` | `ascS` state, `win_gate`, `begin`, `clear_field`, `next_floor`, `guardian`, `floor_clear`, tick phase machine, commands (go, pick, bank, down), quit-as-fall | 260 | asc_rules, spawn, events, stable foe ids |
| `core/account/asc_account.gd` | save clean / fresh; bank action (purse → account, records, `r.ascent`) | 90 | account helpers |
| `core/vows/vow_defs.gd` | `vowDefs` (ids, sets, pts) | 40 | – |
| `core/account/vow_account.gd` | `perk`, `sum`, `trim`, `allowed`, `sworn`, `sleeps`, `bonus`; actions `vow_step`, `vow_clear`; end action (best, seals); save clean | 150 | ranks, `build_hero` |
| `core/vows/vow_run.gd` | prestart apply, start, bossdown, elite, event, boss, tick (rain, hunters, breath, pond), `hunt` | 190 | spawn, rng, events, stable foe ids |
| `view/terrain_view.gd` | stand-in shapes from add/remove/break events, pools, buff text | 150 | events |
| `view/ascent_panels.gd`, `view/vow_dialog.gd`, HUD chips / clock / pause / results / hall sections | screens | 350 | core read-only |

**Port order:**

| step | build | check |
|---|---|---|
| 1 | `ter_hash` | unit test: the four worked values in G, plus 1,000 Node vectors (bit-exact uint32) |
| 2 | `ter_data` + `ter_field` (`refresh` with p at 0,0) | unit test: the layout fixtures in G (ids, types, x, y to the bit), dumped from `layout.cjs` for more seeds and stages |
| 3 | `ter_collide` | unit test: Node-generated push cases (circle, box, inside-box, both rotations) |
| 4 | `ter_break` + `ter_step` inside the fight | same-seed hash against JS (needs the JS seeded stream); fixed `testSeed` |
| 5 | `vow_account` actions + clean | account-rule test: same save + `vow_step` list → same save |
| 6 | `vow_run` | same-seed hash with vows sworn (each vow alone, then a full 30-point set) |
| 7 | `asc_rules` + `asc_flow` (commands) | same-seed hash through floors 1–9 with a bot picking gift 0 |
| 8 | `asc_account` bank | account-rule test: the end-of-run bank gives the same save for fall, descend and summit-bank |
| 9 | views | by eye |

## L. ODDITIES (copy, do not fix)

1. **Mirror symmetry of the layout hash (measured):** `terHash(i,j,s) == terHash(−i,−j,s)` for 2,200 of 6,000 cell pairs (odd/odd cells and |i| = |j| cells). So the field is often point-mirrored around the origin.
2. Partial damage on a breakable is lost when its cell leaves the 11×11 window, or when it drops out of the 26 nearest. It comes back at full hp. Only broken ones (in `gone`) stay gone.
3. Breakables never respawn within a run. The `terReset` comment says it is also called "for a new Ascent floor"; ascent never calls it.
4. Special breakables (size 2) give the small drop table and qi 3; medium ones give qi 5 and the medium table.
5. `terShot` and `terStrike` deal the raw `dmg` (no `dmgMul`, crit or `runTune.heroDmg`). The 'hit' splash uses the final damage. `terShot` ignores the once-per-step `hitT` rule, which the other two respect.
6. `terBGrid` is written and never read (dead). `ter.cell` is never read in terrain.js.
7. Hero shots pass through solids. Only enemy `'missile'` hazards are blocked. Drops are checked once (`terOk`) and may later be pulled into solids.
8. The hero sweep is skipped for jumps ≥400 and on the first step (NaN).
9. When all 6 pools are busy, the new fire pool replaces `pools[0]` even if it is active. An object is allocated and discarded.
10. Dead: the `vowPerk` fallback (`vowLadder`) and the `ascOpen` fallback (10,000 fame), because ranks.js always loads first (index.html). `vowCount` and `vowPoints` have no caller (grep).
11. `ascDeal`'s second fill ignores the 3-pick cap and `ok()` (only the always-gifts, whose `ok` is always true).
12. The Twin Shadows vow fires on Ascent Gate Wardens (spawned elite). The twins are not in `ascS.guards`, get normal hp, and do not block the floor clear. With Beggar's Road the last warden's chest becomes 'guard'.
13. Wrath I replaces any boss enrage with .5 (overrides boss5's own .7). Wrath II divides only the first `cast` by 1.7.
14. The hall text says a fall keeps "half the purse"; at rank 25 it keeps 60%.
15. `vowHunt` draws the rival before trying to spawn; if the spawn fails, that draw is wasted. Hunter rivals are made elite after spawn, so no 'elite' event fires and no twins appear.
16. `vows.best` has a fixed 6 entries; `ascent.best` uses max(6, stages.length).
17. `ascS.clock` (VIEW) lives inside rule state.
18. `runTune` multipliers from the steel / mind buffs stay on if the run ends mid-buff. This is harmless because `runTune` resets at the next start.
19. Ascent factors for foeHp and foeSpeed apply only to foes spawned afterwards (read in game.js `spawn`).
20. `hit()` from pools draws a cosmetic `runNumber` jitter from the same random stream as gameplay (game.js).
21. A closing browser (pagehide) during the climb banks as a fall. At the summit it banks the trial.

## M. NOT READ / NOT CHECKED

- Not read: r3terrain.js beyond lines 580–620 and a grep for writes to `ter` (none found). hud.js `hudOpen` / `hudButton` / `resume` paths for giving up from pause. hall.js dialogs. game.js `runPlayer`, `runMoveFoes`, `runKeep`, `evTick`, `evTimeline`, `runStormBurst`, `buildHero`. The content JSON dumps, rec.cjs, parity SPEC.md and the Godot trial project.
- Not checked: 'tick' / 'elite' / 'boss' listeners registered in files using non-literal event names (the grep looked only for `gameOn('name'`).
- Not checked: whether `gameEmit('picked')` is distinct from hud's `hudEmit('picked')` for sound.
- Not checked: how often terrain changes fight outcomes in bot runs.
- Nothing was run in a browser or in Godot.
- Scratch scripts (measured): `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/terrain-ascent-vows/hash.cjs`, `layout.cjs`, `sym.cjs`, `hyp.cjs`.