**fight-core inventory: the heart of the fight in game.js (with the run-start inputs from meta.js, tree.js, ranks.js and vows.js)**

1. **What this part is:** game.js's run state machine, frame loop and `tick()` order; building the run from the account; the hero (move, dash, hurt, heal, ward, revive); experience and level-ups with the card pause; foes (kinds, `spawn`, director, AI, separation, contact, death); caps; and the damage-number and effect side of `hit`/`kill`.
2. **How big (measured, `wc`, 1,839 lines in game.js):** about 1,235 lines of rules (lines 1–1234) against about 590 lines of 2D drawing (1236–1821) and a 17-line loop. fight-core owns about 750 of the rules lines; the rest is fight-world's (bosses' moves, hazards, storms, events, drops, chests, bank).
3. **Most likely to go wrong:** the order of the foe list and changes to it during a walk. `runMoveFoes` walks `foes` while `spawn` appends to it (the new foes are moved in the same step) and `runCull` splices it (the walk skips one foe). Separation pushes each foe only against earlier foes in the list, with `Math.hypot`. A packed-array port must keep the exact JS list order, stable ids and these mid-walk effects, with 64-bit positions.

---

## A. WHAT THIS PART DOES

`start()` builds the hero `p` from the account (`buildHero`: hero table, stars, level, gear, Meridian Chart, rank, talents). It then runs the `'prestart'` listeners (rank perks, vows, ascent, terrain), which change `p`, `run` and the run multipliers `runTune`. It also fixes the stage modifiers (`runMod`) and the Tribulation curve (`diff`), sets up the arts, grants the starting levels and places 6 bandits.

Each call to `tick(dt)` advances time and runs, in order: the director (spawns, elites, storms, master arrival), events, the hero, foe AI with separation and contact damage, terrain, hazards and arts. It then removes dead foes, checks win and loss, collects drops, ages effects, grants at most one level, and opens one queued card choice. While a choice or the pause menu is open, `tick` does nothing.

`hit` and `kill` are the shared damage entry points used by the arts. `end()` banks the run once.

---

## B. STATE

Lifetimes: step, run, account, page (a value that outlives runs, kept in the browser page).

### B1. Globals declared in game.js

| name | shape / type | writers | readers | lives | R/V |
|---|---|---|---|---|---|
| `runLength` | const 180 (whole) | — | `runFresh`; hud.js, hall.js | const | RULE |
| `keys` | Set of lowercase key strings | keydown/keyup/blur listeners, `pauseGame`, `runNextChoice`, `end`, `runClear`; ascent.js `ascOpenPanel` | `runPlayer` | page | RULE input, becomes a command |
| `stick` | `{id, x, y, dx, dy}` fractions in screen units ÷ `scale`, or null | pointer listeners, `pauseGame`, `runNextChoice`, `end`, `runClear`; ascent.js | `runPlayer`, `runDrawStick` | page | input, becomes a command |
| `sprites` | `{hero, foe, rivals[], figs[], tints{}}` images | `ready`, `start`, `evDefs.rival.warn`, `runFig`; vows.js `vowHunt` | drawing only | page | VIEW (written inside rule functions) |
| `chosen` | whole number 0–6, hero index | hall.js `chosen=i` | everywhere | lobby | RULE argument |
| `stage` | whole number 0–5 | hall.js | everywhere | lobby | RULE argument |
| `peril` | whole number 0–10 (Tribulation) | hall.js | everywhere | lobby | RULE argument |
| `state` | `'ready' \| 'running' \| 'paused' \| 'choosing' \| 'over'` | `ready`, `start`, `pauseGame`, `resume`, `runNextChoice`, `end`; ascent.js sets `'choosing'` | `tick`, input listeners, `dash`, many files | page | RULE |
| `time` | fraction, seconds of play | `tick` (`+=dt`), `runClear` | everywhere (arts 40+ reads) | run | RULE |
| `kills` | whole number | `kill`, `runClear` | `kill` (`%4`), `runBank`, `runTrack`; ascent, hud | run | RULE |
| `p` | hero object (B3) | `ready`, `start`, many | every file | run | RULE (with VIEW fields `moving`, `face`) |
| `foes` | array of foe objects (B4), list order matters | `spawn` (push), `runCull` (splice), `runKeep` (compact in place), `runClear` | arts, terrain, ascent, r3 | run | RULE |
| `drops` | array (fight-world) | `runDrop`, `runCollect`, `runSweepField` | | run | RULE |
| `hazards` | array (fight-world), **reassigned** by `runHazards` | `runHazard`, `runStorm`, `runHazards`; ascent.js `hazards.length=0` | artsx2, terrain, r3 | run | RULE |
| `effects` | array of `{x, y, life, max, …}` | `runFx`, `runAgeFx` | drawing; **its length gates a rule random draw** (`runNumber`) | run | VIEW that leaks into RULE |
| `boss` | reference to the master foe, or null | `runSummonBoss`, `tick`, `runClear`; ascent.js `boss=ascS.echo=e` | AI, director, events, hud, r3 | run | RULE |
| `run` | run record (B2) | `runClear`/`runFresh` and many | many files | run | RULE (fields `shake`, `hurtT`, `event` are VIEW) |
| `diff` | `{hp, dmg}` fractions | `start` | `spawn`, `hurt`, `runStormHit`; r3kit | run | RULE |
| `runMod` | reference to `stageMods[stage]` | `start` (**after** `'prestart'`) | director, `spawn`, AI, storms; sound.js | run | RULE |
| `gameBus` / `gameBad` | name → listener list; WeakSet of failed listeners | `gameOn` | `gameEmit` | page | plumbing |
| `runTune` | 16 fractions, all 1 after reset: `foeHp, foeSpeed, foeDmg, bossHp, bossDmg, spawn, elites, storm, heroDmg, heroSpeed, heal, qi, loot, jade, fame, heroXp` | `runTuneReset` (in `ready` and `start`); ranks.js, vows.js, ascent.js, terrain.js multiply it | throughout game.js and arts | run | RULE |
| `runSolids` / `runWinGate` | function slot or null | terrain.js / ascent.js; `runSlot` sets null after a throw | `tick` | page | RULE hook |
| `runFoeCap`, `runSpawnCap`, `runDropCap`, `runEffectCap` | consts 220 / 160 / 380 / 420 | — | | const | RULE |
| `runSepCell`, `runSepMargin`, `runSepCap` | consts 48 / 12 / 1024 | — | separation | const | RULE |
| `runSep` | `{on bool, n int, base int, count int, maxR float, cuts int, cut0 int, head Int32Array(4096), next Int32Array(1024), items Array(1024), near Int32Array(1024)}` | `runSepStart`, `runSeparate`, `runSepPair`, `runCull` (`cuts++`) | separation | step scratch (`n` and `cuts` grow for the whole page) | RULE |
| `runGot` | reused array | `runCollect` | | step scratch | RULE |
| `runKinds`, `runBosses`, `runBaseDrops`, `dropTables`, `runLootKinds`, `runValuable`, `evDefs`, `evBoons`, `evRivals`, `evShrineR` | data tables | — | | const | RULE data |
| `runLooks`, `runWashed`, `runStageTints`, `runStageTintsAt`, `runGlows`, `runAlphas`, `runFlashWash`, `runZig`, `runDash*`, `runDropArt`, `runDrawHazard`, `runR3Painted`, `runAuto` | caches and drawing tables | drawing | | page | VIEW |
| `runLast`, `runHudAt`, `runNow` | frame clock in ms | `runFrame`, load listener | r3core.js | page | VIEW / loop |

### B2. `run` (made by `runFresh`, plus later fields)

| field | type | writers | readers | R/V |
|---|---|---|---|---|
| `jade` | whole number in practice | `kill`, pick-ups, events, `runBank` | `jadeReward`; ascent | RULE |
| `elites`, `events` | whole | `kill` / `evFire` | bank; hud | RULE |
| `hits` | whole (Dragon Whisker proc counter) | `hit` | `hit` | RULE |
| `dmg` | `{src: sum}`, insertion order; each value is a whole number (`min(dmg, e.hp)`, foe hp stays whole, measured by grep) | `hit` | `runDmgTotal` → `runDps30` → master hp; results screen | RULE |
| `event` | `{name, desc, color, t, total}` HUD banner | `evBanner`, `evFinish`, `end` | hud.js | VIEW written by rules |
| `loot` | `{items[], stones whole, shards whole[7], pages{id: whole}}` | pick-ups, chests, boss loot | bank; hud | RULE |
| `spawnIn` | fraction | `runDirector`; ascent | | RULE |
| `nextElite` | fraction, starts 45 then `/= runTune.elites` | `runDirector`, `start`; ascent | | RULE |
| `nextStorm` | fraction, starts 25 then `/= runTune.storm` | `runStorm`, `runSummonBoss`, `start`; ascent | | RULE |
| `queue` | array of choice options (may hold closures) | `runQueue`, `runNextChoice`, `end` | | RULE |
| `slots` | number[] event times from `evTimeline()` (uses `peril` when `runClear` runs) | `evTick`, `runSummonBoss`; ascent | | RULE |
| `seen` | Set of event ids | `evBegin` | `evPick` | RULE |
| `ev` | event state or null | events | `evMoon`, director, gust | RULE |
| `calm` | fraction | `evFinish` | `evTick` | RULE |
| `shake` | fraction | `runShake`, `tick` | drawing | VIEW |
| `hurtT` | fraction (falls below 0 and keeps falling) | `hurt`, `tick` | vignette | VIEW |
| `banked` | bool | `end` | `end`; ascent | RULE |
| `dragonT` | fraction | `hit` | `hit` | RULE |
| `gust`, `nextGust` | `{dx, dy, t}` or null; fraction (starts 20) | `runGust` | | RULE |
| `bossAt` | fraction, 180; vows.js `Math.min`; ascent.js sets `Infinity` | | director, `runStorm`, `evTick`; hud | RULE |
| `won` | bool | `tick` (win gate) | `end` | RULE |
| `dpsRing` | Float64Array(32) | `tick` | `runDps30` | RULE |
| `dpsN` / `dpsAt` | whole | `tick` | `runDps30` | RULE |
| `mercyT` | −99 | `kill` | | RULE |
| `stormX`, `stormY`, `stormT` | 1e9, 1e9, −99 | `runStormHit` | | RULE |
| `elder` | bool (added in `start`: `rankIndex()>=6`) | `start` | `jadeReward` | RULE |
| `sealed` | `{kills, elites, jade, time, reward?}` (ascent.js) | ascent | `jadeReward`, `runBank` | RULE |

### B3. Hero `p`

Built by meta.js `buildHero(i)` (read), with fields added by `start`, `hurt` and arts.

| field | whole / fraction | source | notes |
|---|---|---|---|
| `hero`, `stars`, `heroLevel` | whole | `account.heroes[i]` | |
| `x`, `y` | fraction | 0, 0 | `runPlayer`, whirl pull, gust, terrain |
| `dx`, `dy` | fraction (unit vector) | 1, 0 | movement direction, frozen while dashing |
| `face` | ±1 | 1 | VIEW, but read by arts? (not checked) |
| `max` | fraction, then `Math.round` | `max(10, 100+base.hp+bonus('hp')+2*(level−1))`, then `round(max*(1+.08*(stars−1)))` | blessings and rank 25 add whole numbers |
| `hp` | fraction (heal × `runTune.heal` can give .5) | `= max` | |
| `armor` | fraction | `bonus('armor')` | capped at 60 in `hurt` |
| `regen` | fraction | `max(0, bonus('regen'))/5` | |
| `lives` | whole, **bool arithmetic**: `(stars>=4)+u.has('phoenix')+whole('lives')` | | |
| `damage` | fraction | `max(1, 13+bonus('atk'))` | |
| `dmgMul` | fraction | `max(.1, 1+bonus('dmg')/100)*(1+.02*(level−1))*(1+.08*(stars−1))` | |
| `haste`, `area` | fraction | `max(1, 1+bonus/100)` | |
| `count`, `pierce` | whole | `whole(k) = max(0, round(bonus))` | |
| `crit` | fraction | `.05+base.crit+bonus/100` | capped at .75 in `hit` |
| `critDmg` | fraction | `1.5+bonus/100` | |
| `speed` | fraction | `(195+bonus('speed'))*(base.speed||1)` | |
| `dashCd` | fraction | `hero.dash*(1−min(60,bonus('dash'))/100)*(swallow ? .65 : 1)`, then talents, then `max(.4, …)` | rank 26 and vows change it later |
| `dashCharges` | whole | `1+whole('dashCharges')` | |
| `pickup` | fraction | `100+bonus` | |
| `xpMul` | fraction | `1+bonus('xp')/100` | |
| `jadeFind` | fraction | `min(.6, max(0, bonus/100))` | |
| `luck` | fraction | `bonus('luck')/100` | |
| `heroXpMul` | fraction | | |
| `rerolls`, `banishes`, `weaponSlots` (3+, +1 at rank ≥5), `passiveSlots` (4+), `inscriptionSlots` (2+), `startLevel` | whole | | |
| `wardCd` | fraction | `metaWardCd(u, tree)`: min of turtle 10 and `tree.ward` | |
| `enemyHp` | fraction | `max(.25, 1+bonus/100)` | |
| `sigStart` | whole, **bool arithmetic** | `1+(rank>=4)+(stars>=2)` | |
| `startWith` | string[] | `rank>=5 ? ['bell'] : []` | |
| `flags` | Set | talents | |
| `uniques` | Set of equipped legendary ids | `gearTotals().u` | |
| added by `start` | | `inv:0, dash:0, cool:0, charges:dashCharges, xp:0, level:1, goal:5, moving:false, ward:(wardCd>0), wardT:wardCd, regenAcc:0, dashInvAt:-9` | `xp` is a fraction |
| `hitInv` | fraction | `hurt`, `runStormHit` | undefined until the first hit (read with `??-9`) |
| `weapons`, `passives`, `inscriptions`, `awake`, `fused` | | arts.js `artInit` | arts' part |

`bonus(k)` is `gear[k]+tree[k]`. `tree` comes from `treeTotals()`, which sums the owned nodes with `+((a+b).toFixed(2))`.

### B4. Foe object (made in `spawn`)

| field | type | readers outside game.js (measured grep; short names give noisy hits) | R/V |
|---|---|---|---|
| `kind` | string | many | RULE |
| `elite`, `boss` | bool | | RULE |
| `x`, `y` | fraction | | RULE |
| `r` | fraction (`k.r*1.45` for elites) | | RULE |
| `hp`, `max` | whole-valued fraction | ascent, vows rewrite them | RULE |
| `speed` | fraction (the master's is rewritten every step) | | RULE |
| `hit` | fraction, hit-flash timer | r3 | VIEW |
| `stun`, `slow` | fraction | arts | RULE |
| `kx`, `ky` | fraction, knockback velocity | terrain, r3 | RULE |
| `dead`, `gone` | bool | | RULE |
| `fx` | object, arts statuses (`fx.vuln` read in `hit`) | arts | RULE |
| `sepN` | whole | | RULE (separation) |
| `sepK` | whole | | RULE (separation) |
| `dmg` | fraction, contact damage baked in at spawn | | RULE |
| `qi` | whole | | RULE |
| `loot` | string key into `dropTables` (vows/ascent set `'guard'`) | | RULE |
| `ev` | string or null | | RULE |
| `cd` | fraction, archer timer | | RULE |
| `seed` | fraction 0–9 (thief AI and drawing) | r3, arts | RULE |
| master only | `name, look, special` (reference to a `runBosses` entry; vows.js replaces it with a copy), `charge, cast, wind, windMax, vx, vy` (undefined at first), `aim, to, org, lanes, drum` | | RULE |
| rival only | `duel{phase, t, ax, ay}`, `name`, `look` | | RULE |
| rider only | `lane{x, y, dx, dy, len}`, `life` | | RULE |
| warden only | `ring{a, s}` (s = the event state) | | RULE |
| vow hunter only | `vowHunter` | | RULE |

---

## C. FUNCTIONS (game.js, every function, about-lines)

Owners: **core** = fight-core, **world** = fight-world, **2D** = drawing (dropped), **other** = plumbing, page or loop.

| name | ≈line | lines | type | what it does | called from | calls into other files | owner |
|---|---|---|---|---|---|---|---|
| `gameOn` | 19 | 5 | RULE plumbing | subscribe; the list is replaced, not changed | 10 files | — | other |
| `gameEmit` | 24 | 8 | RULE plumbing | calls listeners in subscription order; a listener that throws is logged once | everywhere | console | other |
| `runTuneReset` | 36 | 1 | RULE | all `runTune` values to 1 (for-in) | `ready`, `start` | | core |
| `runSlot` | 43 | 6 | RULE | try/catch around `runSolids`/`runWinGate`; sets the slot to null on a throw | `tick` | console | core |
| `dist` | 56 | 1 | RULE | `Math.hypot` of the difference | everywhere, r3 | | core |
| `clock` | 57 | 1 | VIEW | m:ss text | hud, hall, … | | other |
| `tier` | 58 | 1 | RULE | `1+stage*2+peril` | drops, chest; hall, meta | | world |
| `jadeReward` | 59 | 7 | RULE | Jade paid by the bank | `runBank`; ascent, hud | | world |
| `circle` | 66 | 4 | VIEW | 2D circle | 2D | | 2D |
| `runFresh` | 72 | 10 | RULE | new `run` record (calls `evTimeline`) | `runClear` | | core |
| `runClear` | 83 | 5 | RULE | reset time, kills, lists, keys, run | `ready`, `start` | | core |
| `runCourtFor` | 90 | 3 | VIEW | 2D court choice | `start` | | 2D |
| `ready` | 93 | 8 | MIXED | rule: `runClear`, `p=buildHero`, `state='ready'`, `runTuneReset`; view: sprite, `hudReset`, `hallShow` | load, hud.js `hudLeave` | meta `buildHero`; figures; hud; hall | core |
| `runPerilHp` / `runPerilDmg` | 103–104 | 1 each | RULE | `1.4^n` / `1.22^n` | `start`; hall | | core |
| `runRamp` | 106 | 1 | RULE | contact-damage ramp | `spawn` | | core |
| `runDmgTotal` | 107 | 1 | RULE | sum of `run.dmg` | `tick`, `runDps30` | | core |
| `runDps30` | 109 | 6 | RULE | damage per second over 30 s | `runMasterHp` | | core |
| `runMasterHp` | 117 | 4 | RULE | master health | `spawn` | | core |
| `start` | 121 | 25 | MIXED | rule: lines 122–134, 137–140, 144; view: `makeCourt`/`resize` (135; **resize changes W/H**), `sprite` (136), `hallHide`/`hudStart` (141), `matchMedia`/`announce` (142–143) | hall.js `hallBegin` | meta, arts `artInit`, land, hud, hall | core |
| `pauseGame` | 146 | 6 | MIXED | state paused, clear input; `hudPause` | keys, blur, hud | hud | core |
| `resume` | 152 | 6 | MIXED | from paused/choosing back to running; `hudClose` | hud (pick, resume), ascent | hud | core |
| `runQueue` | 160 | 1 | RULE | push a choice | `runLevelUp`, chest, shrine | | core |
| `runNextChoice` | 161 | 7 | MIXED | open one queued choice: `state='choosing'`; **hud.js `hudChoices` deals the cards (`artChoices`, random) when the options carry none** | `tick` | hud → arts | core |
| `runLevelUp` | 168 | 5 | RULE | level+1, goal+5, `heal(5)`, queue a choice | `tick`, `start`; ascent | | core |
| keydown listener | 177 | 7 | input | movement keys, Space dashes, Esc/P pauses | DOM | | core (becomes a command) |
| keyup listener | 184 | 1 | input | | DOM | | core |
| blur listener | 185 | 1 | input | clear input and pause | DOM | | core |
| pointerdown / pointermove / lostpointercapture | 187–195 | 9 | input | virtual stick (÷ `scale`) | DOM | | core |
| `runPickKind` | 221 | 3 | RULE | ambient foe kind from `runMod.mix` | `spawn` | | core |
| `spawn` | 227 | 23 | RULE | make a foe (cap, position, stats), emit `'spawn'` and `'elite'` | director, events, boss moves; vows, ascent | | core |
| `runCull` | 251 | 8 | RULE | splice out the farthest ordinary foe | `spawn`, `runMakeRoom` | | core |
| `runMakeRoom` | 260 | 2 | RULE | cull until n fit | events, cavalry; ascent | | core |
| `runVanish` | 264 | 1 | RULE | gone, no kill | many; ascent | | core |
| `runDirector` | 267 | 15 | MIXED | boss arrival, elites, storms, gust, ambient spawns; `announce` | `tick` | hud | core |
| `runSummonBoss` | 282 | 12 | MIXED | master spawn and setup; `runFig` sprite, `announce` | `runDirector` | hud | world |
| `runStorm` | 297 | 21 | RULE | lay out storm hazards | `runDirector` | | world |
| `runGust` | 320 | 13 | MIXED | Jade Gate wind; `announce` | `runDirector` | hud | world |
| `runStep` | 334 | 6 | RULE | move toward a point, no overshoot | AI | | core |
| `runAi.chase` | 342 | 1 | RULE | | `runMoveFoes` | | core |
| `runAi.archer` | 343 | 9 | RULE | keep range, shoot | | | core |
| `runAi.rider` | 352 | 4 | RULE | lane run, expires | | | core |
| `runAi.warden` | 356 | 6 | RULE | hold the ring | | | core |
| `runAi.thief` | 362 | 7 | MIXED | flee; spark fx (cosmetic, but drawn from the rules' random) | | | core |
| `runAi.rival` | 369 | 15 | MIXED | chase, aim, dash, rest; ghost fx (cosmetic random) | | | core |
| `runAi.master` | 384 | 9 | RULE | speed, charge, cast window | | | core (AI) / world (cast) |
| `runBossMoves.{volley,quake,blink,whirl,cross,cavalry}.start/.fire/.tick` | 395–436 | 42 | RULE (+ `runShake` VIEW) | master specials | `runBossWind`, `runBossCast` | | world |
| `runBossWind` / `runBossCast` | 437 / 442 | 5 / 7 | RULE | | `runAi.master` | | world |
| `runMoveFoes` | 450 | 24 | RULE | per foe: far vanish, timers, AI, knockback, separation, contact | `tick` | | core |
| `runSeparateAll` | 480 | 6 | RULE | plain pair scan | `runSeparate` | | core |
| `runSepPair` | 486 | 11 | RULE | push one pair apart | | | core |
| `runSepKey`, `runSepPut`, `runSepMove`, `runSepStart` | 503–518 | 16 | RULE | grid upkeep | | | core |
| `runSeparate` | 519 | 39 | RULE | grid query with fallbacks | `runMoveFoes` | | core |
| `runShoot` / `runHazard` | 560 / 565 | 3 / 1 | RULE | missile push; emit `'hazard'` | AI, boss moves | | world |
| `runStormHit` | 569 | 8 | RULE | storm damage to the hero | `runHazardKinds.storm` | | world (calls `hurt`) |
| `runHazardKinds.*` | 577–620 | 44 | RULE | storm, quake, missile, whirl, fissure | `runHazards` | | world |
| `runStormBurst` | 622 | 13 | VIEW, but draws rule randoms | burst fx and sparks | storm | | world |
| `runHazards` | 635 | 3 | RULE | filter into a **new** array | `tick` | | world |
| `runPlayer` | 640 | 17 | RULE | input → move, timers, regen, ward recharge | `tick` | | core |
| `runRecharge` | 658 | 4 | RULE | dash charges | `runPlayer` | | core |
| `dash` | 662 | 17 | MIXED | Wind Step; `burst` VIEW | keydown; r3/hud? (hud has a dash button, not checked) | arts `artOnDash` | core |
| `hurt` | 679 | 13 | MIXED | ward, armour, damage, revive; `burst`/`announce`/`runShake` VIEW | foes, hazards, arts | hud | core |
| `heal` | 693 | 6 | RULE | | many | | core |
| `hit` | 702 | 19 | MIXED | crit roll, damage, record, number fx, procs, kill | arts and others | arts `artOnHit` | core |
| `kill` | 721 | 19 | MIXED | death: kill count, jade, drops, mercy bun, ember | `hit` | arts `artOnKill` | core |
| `knock` | 741 | 5 | RULE | knockback velocity | arts | | core |
| `nearestFoe` / `foesWithin` / `randomFoe` | 746 / 756 / 761 | 9 / 5 / 8 | RULE | queries | arts | | core |
| `lightning` | 769 | 8 | RULE (+ bolt fx) | strike random foes | `hit`; arts | | core |
| `burst` / `float` / `runNumber` / `runPuff` / `runShake` / `runFx` | 777–787 | 1–3 each | VIEW (`runNumber` draws a rule random) | effects | many | | core (fx) |
| `runScaled` | 795 | 1 | RULE data | | | | world |
| `runRollDrops`, `runDrop` | 811, 818 | 7, 10 | RULE | | `kill` | meta `makeItem`, `randomShardHero` | world |
| `runPickups.{qi, gear, shard, page, jade, stone, bun, vortex, talisman, chest}` | 830–861 | 31 | MIXED (toast, float) | | `runCollect` | meta, hud | world |
| `runGainItem`, `runOpenChest`, `runChestLoot`, `runCollect` | 862–898 | 37 | MIXED | | | meta, hud | world |
| `runKeep` / `runAlive` / `runAgeFx` | 900 / 905 / 906 | 5 / 1 / 5 | RULE | in-place filters | `tick`; arts | | core |
| `runBossLoot`, `runSweepField` | 911, 919 | 7, 7 | RULE | | `runBank` | meta | world |
| `evTimeline`, `evDefs.*`, `evBlessings`, `evMoon`, `evNearby`, `evAmbushWave`, `evLanes`, `evLanesAt`, `evVolley`, `evTick`, `evPick`, `evBegin`, `evFire`, `evFinish`, `evBanner` | 934–1146 | ~210 | MIXED | events | `tick` | hud | world |
| `tick` | 1149 | 25 | RULE | the step | `runFrame` | | core |
| `end` | 1179 | 15 | MIXED | bank, `'end'`, `save`, `hudResults` | `tick`, hud, ascent | meta `save`, hud | core (order) / world (bank) |
| `runBank`, `runTrack` | 1194, 1229 | 35, 6 | RULE (`track` reads Date) | | `end`; ascent | meta | world |
| `draw` | 1237 | 26 | VIEW | | `runFrame` | | 2D / other |
| `runR3`, `runFxKind`, `runR3Painters`, `runDraw3d`, `runAutoQuality` (no-op), `runOverlayAt`, `runText`, `runDrawOverlay3d` | 1264–1338 | | VIEW | 3D glue and overlay | | r3core | other (view) |
| `runOnScreen`, `runReady`, `runTint`, `runFig`, `runGlow`, `runBar`, `runDrawFoe`, `runDrawHero`, `runDrawHazard.*`, `runDrawBossCast`, `runCol`, `runDrawCavalryLanes`, `runDropArt.*`, `runDrawDrop`, `runDrawEffects`, `runDrawVignette`, `runDrawStick` | 1339–1718 | | VIEW | | | | 2D |
| `evPulse`, `evDrawChevrons`, `evDrawEdges`, `evDrawLanes`, `evDrawRing`, `evDrawGlint`, `evDrawShrine`, `evDrawDuel`, `evPointer`, `evDrawMoon` | 1721–1821 | | VIEW | | | | 2D |
| `runFrame` | 1826 | 13 | LOOP | rAF, pace gate, sub-steps, draw, hud every 90 ms | rAF | r3core `r3PaceGate`/`r3PaceDone` | core (loop) |
| load listener | 1839 | 1 | LOOP | `ready()`, start the loop | DOM | | core |

### C2. Functions outside game.js that the run start or the card choice uses (read)

| file / function | ≈line | role |
|---|---|---|
| meta.js `buildHero(i)` | 355 | hero stats (B3) |
| meta.js `gearTotals`, `equippedItems`, `itemStats`, `tierMul`, `metaPlusMain`/`metaPlusAffix` | 287–315 | gear sums |
| meta.js `metaWardCd` | 349 | ward recharge time |
| meta.js `isUnlocked` | 226 | `start` guard |
| meta.js `rankIndex` | 218 | `realms.findLastIndex(r => fame >= r[0])` |
| meta.js `makeItem`, `rollRarity`, `randomShardHero`, `nextPage` | | random; `makeItem` **writes `account.nextId++` during the fight** |
| tree.js `treeTotals` | 191 | sum of owned nodes' stats with `toFixed(2)` |
| ranks.js `'prestart'` | 97 | `rankTable[k].run(p)` for k = 0..rank, keys in numeric order (9: rerolls+1, 12: jade×1.05, 17: heroXp×1.1, 18: startLevel+1, 19: fame×1.05, 21: banishes+1, 23: loot×1.08, 25: max+15 then hp=max, dmgMul×1.03, 26: dashCd=max(.4, dashCd×.92), 29: jade, fame and heroXp ×1.1) |
| ranks.js `'start'` | 102 | `p.ward=true` from rank index 14 |
| vows.js `'prestart'` | 95 | `vowRun`; `runTune` multipliers; `p.dashCharges`/`dashCd`/`weaponSlots`/`startWith`/`lives`/`wardCd`; `run.bossAt` |
| vows.js `'start'`, `'tick'`, `'elite'`, `'boss'`, `'bossdown'`, `'event'` | 123–171 | the `'tick'` listener spawns archers and hunters (random) |
| ascent.js `'prestart'` | 226 | reset; reads rank and opened stages |
| ascent.js `runWinGate`, `'tick'` | 102, 227 | |
| terrain.js `'prestart'` | 360 | `terReset(stage)` (`terRoll` random) |
| arts.js `artInit(p)` | 361 | signature weapon, `startWith`; `markSeen` **writes `account.seen`** |
| hud.js `hudChoices` / `hudDeal` / `hudPick` / `hudReroll` / `hudBanish` | 365–467 | rules hidden in the menu file: deal = `artChoices(3)` or `[hudRest]`; pick = `ch.apply()` then `resume()`; reroll = `p.rerolls--` and a new deal; banish = `artBanish(id)`, `p.banishes--`, a new deal of which the first card not already held fills the gap |

---

## D. ORDER

### D1. Page load (read)
1. Script order (index.html): land, peaks, data, figures, tree, meta, arts, artsx0–4, game, r3*…, hud, hall, ranks, terrain, vows, ascent, sound, music, saves.
2. Because listeners run in subscription order, `gameOn` registrations happen in that load order:
   - `'prestart'`: ranks → terrain → vows → ascent → sound
   - `'start'`: hall → ranks → vows → sound → music
   - `'tick'`: vows → ascent
   - `'end'`: arts → ranks → vows → sound → music → saves (two listeners)
   - `'hit'`: arts → terrain → sound
   - `'elite'`: vows → sound
3. On window load: `ready()`, then `runLast=performance.now()`, then requestAnimationFrame(`runFrame`).

### D2. `ready()`
`runClear()` (time=kills=0, boss=stick=null, all lists emptied, `keys.clear`, `run=runFresh()`), then the foe sprite (VIEW), `p=buildHero(chosen)`, `state='ready'`, `runTuneReset()`, `hudReset()`, `hallShow()` (which emits `'lobby'`).

### D3. `start()` (exact order, read)
1. Return unless `state==='ready'` and `isUnlocked(chosen)`.
2. `runClear()`. This makes `run.slots=evTimeline()` from the current `peril`.
3. `p=buildHero(chosen)`. Inside: `gearTotals`, `treeTotals`, `rankIndex`; base stats; talents in table order for `acc.level>=level`; `dashCd=max(.4, …)`; `max=round(max*(1+.08*(stars−1)))`; `hp=max`.
4. `runTuneReset()`.
5. `gameEmit('prestart')`, listeners in order:
   - ranks: `rankUi.start=rank`; the `run(p)` perks for k = 0..rank.
   - terrain: steel and mind timers to 0; `terReset(stage)` or `terClearAll`.
   - vows: `vowRun` and all of its `runTune`, `p` and `run.bossAt` changes.
   - ascent: `ascReset`; `rank0`; `open0`.
   - sound: rank.
6. `run.nextElite /= runTune.elites`, then `run.nextStorm /= runTune.storm`.
7. `Object.assign(p, {inv:0, dash:0, cool:0, charges:p.dashCharges, xp:0, level:1, goal:5, moving:false, ward:p.wardCd>0, wardT:p.wardCd, regenAcc:0, dashInvAt:-9})`. This comes after the vows, so a Still Pond or Single Breath vow is reflected.
8. `runMod=stageMods[stage]||stageMods[0]`. **It is set after `'prestart'`.**
9. `run.elder=rankIndex()>=6`.
10. `diff={hp: runMod.hp*1.4^peril*(p.enemyHp||1), dmg: runMod.dmg*1.22^peril}`.
11. VIEW: `makeCourt`, `resize()` (sets W/H), hero sprite.
12. `artInit(p)` (arts.js: signature weapon, `startWith` grants, `artCheckAwaken`, `artX.init`).
13. `for i < p.startLevel: runLevelUp()`. Each one: `level++`, `goal+=5`, `heal(5)` (at full health this emits nothing), queue a choice, emit `'levelup'`.
14. Six bandits in order: angle −.48 (near), π−.48, 0, π, .48, π+.48. Each `spawn` draws `cd` and `seed`. Not drawn here: angle (given), distance (`near` uses edge×.75), kind (given). Each emits `'spawn'`.
15. `state='running'`.
16. VIEW: `hallHide`, `hudStart`, `announce`.
17. `gameEmit('start')`:
   - hall: clear.
   - ranks: `p.ward=true` if rank ≥ 14.
   - vows: `p.ward=false` under Single Breath.
   - sound, music.

### D4. `runFrame(now)` (browser loop)
1. Schedule the next rAF first.
2. If `r3PaceGate(now)` says skip, return.
3. `left=min(.06, max(0, (now−runLast)/1000))`; `runLast=now`.
4. `while(left>1e-6 && state==='running'){ step=min(left, 1/60); tick(step); left-=step }`. The last sub-step is the remainder (variable dt), and a frame holds at most 4 sub-steps. When a choice opens mid-frame, the rest of the frame's time is **dropped**.
5. `draw()`; `hud()` every 90 ms or more; `r3PaceDone`.

The port uses a fixed 1/60 s step. The browser does not, so exact replay holds only under the recorder's fixed steps.

### D5. `tick(dt)` (exact order, read)
0. If `state!=='running'`, return. Nothing runs while paused, while choosing, or when over.
1. `time+=dt`.
2. If `time>=run.dpsAt`: `run.dpsAt=floor(time)+1`; `dpsRing[dpsN++%32]=runDmgTotal()`.
3. `run.shake=max(0, shake−dt)`; `run.hurtT-=dt` (VIEW).
4. `runDirector(dt)`:
   1. If `time>=bossAt` and no boss: `runSummonBoss()`. That finishes the current event (`'boss'`), sets `slots=[]` and calls `spawn('master', {angle:0})`. On null it retries next tick. Otherwise it sets the master fields, `nextStorm=time+1`, announces, and emits `'boss'` (vows may rewrite `special` and `cast`).
   2. Elite: if no boss, `time>=nextElite` and the event phase is not `'warn'`: `nextElite += max(24, 40−2·peril)/runTune.elites`; spawn an elite (guard after 90 s, bandit before). `'spawn'` and `'elite'` are emitted, so vows twins are spawned inside this call. Announce on success.
   3. If `time>=nextStorm`: `runStorm()`.
   4. If `runMod.gust`: `runGust(dt)`.
   5. If `(spawnIn-=dt)<=0`: reset `spawnIn` (formula in J). If `foes.length<160`: `spawn()`, then if there is no boss, `time>45`, and (`time>=105` or `random<(time−45)/60`): a second `spawn()`.
5. `evTick(dt)` (fight-world). With no event: if a slot is due, `time>=calm` and no boss, shift the slot; if `time<bossAt−15`, `evPick()` → `evBegin`. With an event: `s.t-=dt`. In warn: `warnTick`, then `evFire` when t≤0. Active: `tick` true → finish `'done'`; t≤0 → finish `'timeout'`. Then `evBanner`.
6. `runPlayer(dt)`:
   1. Input to dx/dy (key booleans; the stick wins if its length is over 6).
   2. If moving and not dashing: unit `p.dx/p.dy`; `face=sign(dx)` if dx≠0.
   3. `moving=mag>0`.
   4. `step=dt*(dash>0 ? 820 : mag ? speed*heroSpeed : 0)`; move along `p.dx/p.dy`.
   5. `inv-=dt`; `dash-=dt`.
   6. `runRecharge`.
   7. Regen accumulator gives whole-number heals.
   8. Ward recharge.
7. `runMoveFoes(dt)`: compute `far` and `frenzy`; `runSepStart()`; then for each foe in list order, **including foes appended during the loop**:
   1. Skip if dead.
   2. `d=dist||.01`.
   3. If beyond `far` and not boss, elite or event foe: vanish and continue.
   4. `hit-=dt`. Boss: `stun=0`, `kx=ky=0`, `slow-=dt`. Then everyone: `slow-=dt`, `stun-=dt`.
   5. `pace`.
   6. `runAi[kind]`. The master can call `runBossCast` → `fire` → cavalry `runMakeRoom`/`spawn` inside this loop.
   7. Knockback move and decay.
   8. If solid: `runSeparate(e)`.
   9. Contact: `touch` = 26 in a rival dash, else `e.dmg`. If touch, `stun<=0` and `dist<e.r+14`: `hurt(touch*(boss ? bossDmg : foeDmg))`. A revive inside `hurt` hits foes within 320, so `kill` and drops can run mid-loop.

   After the loop: `runSep.on=false`.
8. If `runSolids`: `runSlot('runSolids', …, dt)` (terrain).
9. `runHazards(dt)`: `hazards = hazards.filter(kind handler)`.
10. `artTick(dt)` (arts).
11. `runKeep(foes, runAlive)`: dead foes are compacted out here, and only here.
12. If `boss&&boss.dead`: if the win gate returns true, `run.won=true` and `boss=null`; else `end(true, true)`; return.
13. If `p.hp<=0`: `end(false, true)`; return. The hero is checked after the master, so if both fall in the same step the run is a win.
14. `runCollect(dt)` (fight-world).
15. `runAgeFx(dt)`.
16. If `p.xp>=p.goal`: `xp-=goal`; `runLevelUp()`. **At most one level per step.**
17. `runNextChoice()`. Opens at most one: `state='choosing'`, clears input, `hudChoices` (deals cards with random), emits `'choice'`. The next queued choice opens only at the end of the first step after `resume()`, so one 1/60 s step of play happens between two queued choices.
18. `gameEmit('tick', dt)`: vows (archers and hunters spawn here, so they do not move until the next step), then ascent.

### D6. Between steps (commands)
`dash()` (key or button), pause/resume, card pick (`ch.apply()` then `resume()`), reroll, banish, the ascent panels, and `end()` from the pause menu. In the browser these happen between frames, so in the port they are commands applied before the next step.

### D7. `end(won, fell)`
1. Guard: state is running, paused or choosing, and not `run.banked`.
2. `won ||= run.won`.
3. `state='over'`; `banked=true`; `event=null`; `queue=[]`; input cleared.
4. Build the result object.
5. `runBank(won, result)` in a try.
6. `result.build=artSummary()`.
7. `gameEmit('end')`: arts, then ranks (`rankSettle`, may save), then vows (records and seals), sound, music, saves (play time).
8. `save()`.
9. `hudResults`.

`runBank` order (fight-world, listed for completeness):
1. If won: jade+40, `account.wins++`, `totals.bosses++`, `runBossLoot()`, `runSweepField()`.
2. Copy the loot into the result; `oldRank`.
3. Pick the sealed or live counts; fame.
4. `jadeReward`; `account.best` (uses live `time`).
5. Experience, `gainHeroXp`; Tribulation unlock.
6. `storeItem` each item, salvaging when the bag is full.
7. Stones, shards, pages and newly learned manuals; totals; `rankUp`; trials opened.
8. `runTrack`: `track` → `daily()` → **Date**.
9. `gameEmit('bank')`: ascent.

---

## E. RANDOM DRAWS (game.js, every `Math.random`)

Measured, `rcount.cjs`, seed 1, hero 0, stage 1 (Ember Pass), 400 s, 1,074 kills, 16 picks. Draws per caller:

| caller | draws |
|---|---|
| `spawn` | 9,123 |
| `runRollDrops` | 8,592 |
| `runDrop` | 2,661 |
| `runNumber` | 2,434 |
| `runPickKind` | 2,222 |
| arts `artInscribe` | 2,200 |
| `hit` | 2,070 |
| terrain `terRoll` | 143 |
| `runDirector` | 138 |
| arts `artChoices` | 48 |
| `evAmbushWave` | 41 |
| `evLanes` sort comparator | 24 |
| data `pick` | 4 |
| `evLanes` | 3 |
| `evDefs.*.warn` | 1 |

Every draw in game.js, line by line:

| function | ≈line | decides | gameplay / cosmetic | when drawn |
|---|---|---|---|---|
| `runPickKind` | 222 | ambient foe kind | gameplay | every `spawn` without a kind |
| `spawn` | 233 | spawn angle | gameplay | no x/y and `o.angle` is null/undefined (`??`) |
| `spawn` | 235 | extra distance `random*spread` | gameplay (0 when there is no spread) | **always** when there is no x/y and no `near`, even with spread 0 |
| `spawn` | 244 | `cd=1.5+2r` (archer first shot) | gameplay (archers; other kinds never read it) | always, every spawn |
| `spawn` | 244 | `seed=9r` | gameplay for the thief, else bob and visuals | always, every spawn |
| `runDirector` | 279 | second spawn chance | gameplay | no boss, 45<time<105, and the first spawn branch taken |
| `runStorm` (rain) | 313 | scatter angle and radius (2 per storm) | gameplay | rain pattern (stage 5), n−1 times |
| `runGust` | 329 | wind direction | gameplay | each new gust (stage 5) |
| `runAi.thief` | 367 | spark chance `<dt*10`, then x jitter | cosmetic | every step per moving thief; jitter only on success |
| `runAi.rival` | 380 | ghost chance `<dt*30` | cosmetic | each dash-phase step |
| `runAi.rival` | 382 | rest-to-chase timer `2.2+r` | gameplay | at each phase change |
| `runBossMoves.blink.start` | 400 | blink spot angle | gameplay | each blink |
| `runBossMoves.cavalry.start` | 421 | ±90° side | gameplay | each cavalry |
| `runBossMoves.cavalry.start` | 422 | **sort with random comparator** of `[-2,-1,1,2]` | gameplay; the number of calls depends on V8's sort | each cavalry |
| `runStormBurst` | 626 / 629 / 632 | spark angle and radius (6×2 spout, 5×2 ice, 8×2 arrows) | cosmetic | every storm burst, stages 3–5 |
| `hit` | 704 | crit roll | gameplay | only when `opts.crit` is null/undefined (`??`); `false` skips it |
| `kill` | 733 | Ember Seal 15% | gameplay | only with the `ember` unique and a non-boss foe |
| `randomFoe` | 765 | reservoir pick, one draw per eligible foe | gameplay | arts callers |
| `lightning` | 772 | target pick | gameplay | per bolt |
| `runNumber` | 780 | damage-number x jitter | cosmetic, **but gated by `effects.length<252` or crit** | when not `quiet` |
| `runRollDrops` | 815 | each table row, one draw per row | gameplay | every non-boss kill; table length 8 for ordinary foes |
| `runDrop` | 823 | x and y spread jitter (2 draws) | gameplay (position) | every drop except the qi folded into an orb at the 380 cap |
| `runDrop` | 825 | shard hero 60% (+ `randomShardHero` 1–2 more) | gameplay | shard drops |
| `runPickups.qi` | 833 | Moon unique heal 10% | gameplay | with `moon` only |
| `runChestLoot` | 875 / 877 | shard count, hero, page chance (+ `makeItem` draws) | gameplay | chests, victory sweep |
| `evDefs.shrine.warn` | 992 | shrine angle | gameplay | shrine event |
| `evBlessings` | 1058 | 3 boons from 10 (splice) | gameplay | shrine success |
| `evNearby` | 1067 | angle | gameplay | thief, rival; vows hunter |
| `evAmbushWave` | 1071 / 1074 | ring offset; kind per foe | gameplay | per wave; per foe |
| `evLanes` | 1082 | lane angle + **random-comparator sort** of 5 | gameplay | stampede |
| `pick` (data.js) via `evPick`, rival warn, `nextPage`, `makeItem` | — | | gameplay | |

Draws reached from game.js in other files:
- meta `makeItem`: slot `pick`, rarity, affixes, name, unique.
- meta `rollRarity`.
- meta `randomShardHero`: 1–2 draws.
- hud `hudDeal` → arts `artChoices`: at choice open (inside `tick`), and on reroll or banish (between steps).

There are **no default arguments that draw** (read).

---

## F. MATHS in RULE code (game.js, read; measured listing by awk)

| function | call | used for |
|---|---|---|
| `dist` | `hypot` | every distance, 3.5 M calls per fight according to parity.md |
| `runPerilHp` / `runPerilDmg` / `runMasterHp` | `pow` (1.4^n, 1.22^n, 1.5^n) | Tribulation curves (exact for whole n? not checked) |
| `spawn` | `cos`, `sin` of the spawn angle | position |
| `runStorm` | `cos`, `sin`: ring (`i/n*2π+time`), rain, spiral (`i*2.4+time`) | storm layout |
| `runGust` | `cos`, `sin` | wind |
| `runStep` | `hypot` | move toward |
| `runAi.archer` | `atan2` | arrow angle |
| `runAi.warden` | `cos`, `sin` | ring slot |
| `runAi.thief` | `atan2`, `sin(time*2.3+seed)`, `cos`, `sin` | flee direction |
| boss moves | `atan2` (volley, cross, cavalry), `cos`/`sin` (blink) | |
| `runMoveFoes` | `hypot(W,H)`; `exp(-10*dt)` | far distance; knockback decay |
| `runSepPair` | `hypot` | push |
| `runShoot` | `cos`, `sin` | missile velocity |
| `runStormHit` | `hypot` | rooted check |
| `runHazardKinds.whirl` | `hypot` | pull |
| `runHazardKinds.fissure` | `cos`, `sin` | crack test |
| `runStormBurst` | `cos`, `sin` | cosmetic sparks |
| `runPlayer` | `hypot` ×2 | stick length; input length |
| `knock` | `hypot` | |
| encircle, shrine, `evNearby`, `evLanesAt` | `cos`/`sin`/`atan2`/`hypot`(W,H) | events |
| meta `tierMul` | `log` | gear |
| meta `rollRarity` | `**` (pow) | gear |

---

## G. TRANSLATION TRAPS (real ones)

| trap | function(s) | detail |
|---|---|---|
| **list walked while it grows or is spliced** | `runMoveFoes` (for-of over `foes`) | `spawn` during the loop (cavalry fire from the master AI; vows twins through `'elite'`; revive → `hit` → arts) appends foes, and the same loop moves them. `runCull` → `foes.splice` during the loop shifts indexes, so for-of skips the next foe. Port: an index loop over a live length, with a splice that shifts the walk position the same way. |
| list replaced while walked | `runHazards` | `hazards.filter` builds a new array: a hazard pushed during the filter is visited? no, and is then **lost**. None found that do this (read). |
| in-place compaction timing | `runKeep` | dead foes stay in `foes` (flagged `dead`) until after `artTick`. Every query must skip `dead` and `hp<=0`. |
| order-dependent pairwise physics | `runSeparateAll` / `runSeparate` / `runSepPair` | foe e is pushed only against earlier foes, in list order, and each push also moves the other foe. The grid claims identical results to the plain scan (code comment; **not verified**). The port may use either, but list order must equal JS order. |
| identity | `runSeparateAll` (`o===e` break), `boss===`, ascent `b===ascS.echo`, `s.band`, `s.ring`, `s.thief`, `s.rival`, vows `h.e`, ascent guards | packed arrays need stable foe ids that survive compaction. |
| ties | `nearestFoe` uses `d<=bestD` | the **last** foe at equal distance wins. |
| ties | `runCull` uses `d>far` | the first farthest foe wins. |
| order | `foesWithin`, `lightning` | results in list order. |
| random-comparator sort | cavalry (`[-2,-1,1,2].sort(()=>random-.5)`), `evLanes` (5 items) | the result and the number of draws depend on V8's sort (measured: 24 comparator draws over 3 `evLanes` calls). |
| bool arithmetic | `runPlayer` (`keys.has(..)||..` minus …) | |
| bool arithmetic | meta `buildHero` | `lives`, `sigStart` |
| bool arithmetic | `runBossLoot` | `2+(peril>=3)` |
| `??` versus `||` | `spawn` `o.angle??random` | angle 0 is legal (the master). GDScript has no `??`; test for null, never falsiness. |
| `??` versus `||` | `hit` `opts.crit??random` | `false` is legal and means no draw. |
| `??` versus `||` | `runStorm` `p.dx??1`; `runStormHit`/`dash` `p.hitInv??-9`, `p.dashInvAt??-9` | |
| `||` fallbacks that hide a 0 | `hit` `e.fx?.vuln||1` | a vuln of 0 would become 1 |
| `||` fallbacks that hide a 0 | `runDrop` `o.value||(jade ? 3 : 1)` | |
| `||` fallbacks that hide a 0 | `spawn` `o.spread||0`, `o.ev||null` | |
| `||` fallbacks that hide a 0 | `runMod.archerAt||65` | archerAt 0 would become 65 |
| `||` fallbacks that hide a 0 | `p.xpMul||1`, `p.enemyHp||1`, `p.heroXpMul||1` | |
| `||` fallbacks that hide a 0 | `stageMods[stage]||[0]`, `runBosses[stage]||[0]`, `dropTables[e.loot]||[]`, `run.dragonT||0`, `runPerilHp(n||0)` | |
| draw that happens even when unused | `spawn` | `edge+45+random*(spread||0)` draws even when the spread is 0. |
| draw that happens even when unused | `spawn` | `cd` and `seed` are drawn for every kind. |
| whole versus fractional division in GDScript | `runStorm` ring `i/n*PI*2`; encircle `i/n*PI*2` | with whole-number i and n, GDScript gives 0. |
| whole versus fractional division in GDScript | `runStorm` line `(st.n-1)/2` | |
| whole versus fractional division in GDScript | `runPickups.stone` `floor(stage/2+peril/3)` | the sum must be fractional. |
| whole versus fractional division in GDScript | `runChestLoot` `floor(random*2+peril/4)` | |
| whole versus fractional division in GDScript | `evVolley` `peril/2`; cavalry `peril/3`; `evAmbushWave` `round(size/3)` | |
| whole versus fractional division in GDScript | `runMasterHp` `.05*n` | fine |
| 32-bit bit tricks | `runSepKey` `Math.floor(x/48)&63` | on negatives (−1&63 = 63); GDScript 64-bit `&` gives the same for these ranges. |
| typed arrays | `runSep` Int32Array; `dpsRing` Float64Array | |
| `Math.round` rounds half up | `hurt`, `hit`, ambush size, `runBank` | GDScript rounds half away from zero. Every input here is ≥ 0, so they agree; keep it that way. |
| `toFixed(2)` | tree.js `treeTotals` | decimal rounding through a string; it changes hero stats. GDScript `snappedf` is not the same. |
| `undefined` as a state | master `e.vx` | `vx` undefined until the first charge; blink resets it to undefined. The check is `e.vx!==undefined`. |
| `undefined` as a state | `p.hitInv` | undefined at first |
| `Infinity` | `run.bossAt` (ascent), `nearestFoe` default | `time>=run.bossAt-60` stays false. |
| sums whose order would matter | `runDmgTotal` (for-in over `run.dmg`) | the values are whole numbers (measured: no fractional foe hp writes), so order does not matter today. |
| Set/Map order | `run.seen` | |
| Set/Map order | `p.uniques`, `p.flags` | membership only |
| Set/Map order | `evPick` `Object.keys(evDefs)` | insertion order ambush, stampede, encircle, thief, shrine, moon, rival, then `pick`. |
| numeric object keys | ranks `rankTable` | iterated by k = 0..top, numeric order. |
| closures queued for later | `run.queue` options | blessing `apply()` captures boon `b` and reads the **global** `p` when it runs. Level-up options carry no closures; the cards are dealt when the choice opens. |
| shared reference that a listener replaces | `runBosses` entry as `boss.special` | vows `'boss'` replaces it with a copy, so it is never mutated. |
| event closures | `evDefs` hooks | static; they capture nothing per run. |
| `findLast` | `runDrop` | qi folded into the last qi orb. |
| name clash | `float()` | `float` is a GDScript type. |
| re-entrancy | `spawn` → `'elite'` → vows twin → `spawn` | `vowTwinBusy` guards it. |
| re-entrancy | `hurt` → revive → `hit` → `kill` → drops and arts | inside the foe loop |

---

## H. OUTSIDE WORLD (RULE code touching page or machine)

| function | touches | becomes in the port |
|---|---|---|
| `spawn` | `W`, `H` (spawn edge) | context constants (view width and height in world units; the recorder uses 1280-wide → W=1250) |
| `runAi.master` | `min(W,H)*.47` | context |
| `runMoveFoes` | `hypot(W,H)*.8+160` | context |
| `runPickups.talisman` | `W/2`, `H/2` box | context |
| `evLanesAt` | `hypot(W,H)+400` | context |
| `start` | `makeCourt`, `resize()` (changes W/H **before** the 6 bandits spawn), `sprite`, `matchMedia`, `announce` text, `hallHide`, `hudStart` | events `run_started` and `announce(id)`; W/H fixed in the context |
| `ready` | `sprite`, `hudReset`, `hallShow` | view |
| `pauseGame` / `resume` / `runNextChoice` | `hudPause` / `hudClose` / `hudChoices` | event `choice_opened(cards)`; the core deals the cards itself |
| `runDirector`, `runSummonBoss`, `runGust`, events, `hurt` (Second Wind) | `announce` | event `announce` |
| `runSummonBoss`, rival warn, vows hunter | `runFig`, `sprite(avatar)` | view |
| `runPickups.shard`/`.page`, `runGainItem`, `runChestLoot` | `toast` | event |
| `burst`, `float`, `runPuff`, `runNumber`, `runShake`, `runFx`, `runStormBurst` | effects list, `run.shake` | events (keep only a counter if `runNumber`'s gate stays) |
| `evBanner` | `run.event` (HUD banner) | view reads the event state |
| `end` | `save()`, `hudResults`, `console.error` | the bank becomes an account action; the result is returned |
| `runBank` → `track` → `daily` → `metaNow()`/`Date` | the date | context `today` |
| `runSlot`, `gameEmit` | `console.error` | log |
| input listeners | window, canvas, `scale` | commands `move(dx,dy)`, `dash`, `pause` |
| `runFrame` | `requestAnimationFrame`, `performance.now`, `r3PaceGate` | Godot `_physics_process` at a fixed 60 Hz |
| `makeItem` | `account.nextId++` (account written during the fight) | run-local ids, or a context counter (decision needed) |
| `artInit` → `markSeen` | `account.seen` written | an event or an account action at the end |

---

## I. LINKS

### I1. Events game.js emits

| name (arguments) | from | listeners (load order) |
|---|---|---|
| `prestart` | `start` | ranks, terrain, vows, ascent, sound |
| `start` | `start` | hall, ranks, vows, sound, music |
| `pause` | `pauseGame` | sound |
| `resume`(from) | `resume` | sound |
| `choice`(opts) | `runNextChoice`; ascent | — |
| `levelup`(level) | `runLevelUp` | sound |
| `spawn`(e) | `spawn` | (none found by gameOn grep) |
| `elite`(e) | `spawn` with elite | vows (twins, beggar loot), sound |
| `boss`(b) | `runSummonBoss`; ascent | vows (wrath), sound |
| `storm` | `runStorm` | sound |
| `hazard`(type, h) | `runHazard`, storm burst, fissure crack | terrain (`terStrike` on storm), sound |
| `cast`(e) | `runBossWind` | sound |
| `dash` | `dash` | sound |
| `ward` | `hurt` | arts (`artX.ward`), sound |
| `hurt`(n) | `hurt` | arts (`artX.hurt`), sound |
| `revive` | `hurt` | sound |
| `heal`(gained) | `heal` | sound |
| `hit`(e, dmg, crit, src) | `hit` | arts (`artX.struck`), terrain, sound |
| `kill`(e, crit, src) | `kill` | sound |
| `bossdown`(e) | `kill` | vows (win factors), sound |
| `chest`(o) | `runOpenChest` | sound |
| `pickup`(type, o) | `runCollect` | sound |
| `event`(phase, s, why) | `evBegin`/`evFire`/`evFinish` | terrain, vows, sound, music |
| `tick`(dt) | `tick` | vows, ascent |
| `end`(result) | `end` | arts, ranks, vows, sound, music, saves |
| `bank`(r, won) | `runBank` | ascent |

Emitted by others (no game.js listener): `lobby` (hall), `ui` (hall), `picked`/`reroll`/`banish`/`announce`/`toast` (hud), `union`/`awaken`/`fire` (arts via `artEmit`), `terrain` (terrain).

### I2. Hooks game.js calls directly
- `runSolids` (terrain).
- `runWinGate` (ascent).
- arts.js: `artInit`, `artTick`, `artOnHit`, `artOnKill`, `artOnDash`, `artSummary`, `artDrawUnder`/`artDrawOver`.
- hud.js: `artChoices` via `hudChoices`.

### I3. Other files' globals game.js reads
- data: `stageMods`, `heroes`, `rarities`, `arts`, `stages`, `pick`.
- meta: `account`, `buildHero`, `isUnlocked`, `rankIndex`, `stageUnlocked`, `makeItem`, `randomShardHero`, `nextPage`, `gainHeroXp`, `levelCap`, `storeItem`, `learned`, `track`, `save`, `slotOf`.
- land: `W`, `H`, `scale`, `c`, `canvas`, `makeCourt`, `resize`, `landLook`.
- hud: `modal`, `announce`, `toast`, hud functions.
- r3: `r3*`.

### I4. game.js globals other files write
- `chosen`, `stage`, `peril`: hall.
- `state`, `keys`, `stick`, `boss`: ascent.
- `p.*`: ranks, vows, ascent, arts, terrain.
- `runTune.*`: ranks, vows, ascent, terrain.
- `run.bossAt`/`sealed`/`slots`/`spawnIn`/`nextElite`/`nextStorm`, `hazards.length`: ascent.
- foe `hp`/`max`/`loot`/`ev`/`elite`/`name`/`look`/`duel`: ascent, vows.
- `runSolids`, `runWinGate`.
- r3 files: none found writing rule state (measured with a grep over writes to `run.*`, `boss.*`, `p.x|y|hp|inv|dash|face|dx|dy`; the only hits were GLSL shader text).

---

## J. NUMBERS IN CODE

Approximate counts per group (read): fight-core functions about 150 tuning numbers; fight-world functions about 170.

Complete list for the fight-core part, plus the master AI:

| group | numbers |
|---|---|
| run | `runLength` 180; foe cap 220; ambient cap 160; drop cap 380; effect cap 420; first elite 45; first storm 25; first gust 20; dps ring 32 slots / 30 s window; `mercyT` −99; storm memory 1e9 / −99 |
| start | `goal` 5; `dashInvAt` −9; six opening bandits at angles −.48, 0, .48 and the same +π, `near` |
| level-up | goal +5 per level; `heal(5)` |
| curves | foe hp ×1.4^n; damage ×1.22^n; contact ramp .5 + .5·min(1, t/90); master `T=2300·runMod.hp·1.5^n·enemyHp`, `max(T, min(14·dps30, T·min(2, 1.5+.05n)))·bossHp` |
| spawn | spawn just off the view: edge + 45 + random·spread; `near` = edge × .75; hp growth ×(1 + min(t,180)/170) unless the kind is fixed; elite hp ×8, r ×1.45, speed ×.85, dmg ×1.5; speed + growth·min(t,180); `cd` 1.5 + 2r; `seed` 9r; hp floor 1 (`ceil`) |
| `runPickKind` | guard after 40 s; archer after 65 s (or `archerAt`); scout after 15 s, with `roll > 1 − mix[2]` |
| director | elite every max(24, 40 − 2·peril)/elites; elite kind guard after 90 s; spawn interval max(.16, .85 − .0045t)/(1 + .05·peril)/(1.6 under the Blood Moon)/spawn; second spawn from 45 s, certain from 105 s, chance (t − 45)/60 |
| AI chase / warden | warden ring speed max(speed, 130) |
| AI archer | approach above 340; retreat below 250 at factor −.7; fires below 560; cooldown 2.6; arrow speed 310; damage 14 (elite) / 8 |
| AI rider | `life = (len+back)/speed + .5` (set by the caller) |
| AI thief | wobble sin(2.3t + seed)·.9; beyond 520 speed 60, else min(hero speed·heroSpeed·.9, e.speed); spark rate 10/s, jitter 20, y+10, life .5 |
| AI rival | first chase 1.5; aim when t ≤ 0 and d < 480; aim .75; dash .5 at 780; rest .6; chase 2.2 + r; dash contact 26; ghost rate 30/s, life .3 |
| AI master | far threshold min(W,H)·.47; speed hero + 85 (far) or 106, ×`runMod.speed`; charge 3; dash while charge > 2.55 at 520; cast only while 0.8 < charge < 2.4; first cast every·.6; enrage below 50% hp |
| foe movement | far vanish hypot(W,H)·.8 + 160; slow pace .65; Blood Moon frenzy 1.2; knockback decay exp(−10dt), stop below 4; contact range e.r + 14; d fallback .01 |
| separation | cell 48; margin 12; cap 1024; grid 64×64 wrap; reach e.r + 12 + 1; force (gap − len)·.3/len; query limit < 63 cells |
| hero movement | dash speed 820; dash .17; dash i-frames .32; i-frame gap .4 (−1e-6); stick dead zone 6; regen to whole-number heals |
| `hurt` | ward inv .4; hit inv .62; `hurtT` .3; armour cap 60; minimum damage 1; revive at 50% hp, inv 2, radius 320, damage 3·`p.damage` |
| `hit` / `kill` | crit cap .75; hit flash .11; Dragon Whisker every 8 procs, cooldown 1.5, 3 bolts at 1.2·damage; Jade every 4th kill (`kills%4===1`); elite +6 Jade; mercy bun below 40% hp, every 20 s, Tribulation 0 only; Ember Seal 15%, radius 80, .8·damage; Cloud Step (dash) radius 150, 1.5·damage |
| queries | `randomFoe` 520; `lightning` 520 |
| `knock` | ×10; elite ×.5; clamp ±3000 |
| effects | burst life .4; float 1.3; number .5 with jitter 16, drawn below 60% of the cap; puff .6; important effects up to 1.5× the cap; bolt .25 |
| loop | frame clamp .06 s; sub-step 1/60; 1e-6 remainder; hud every 90 ms |
| fight-world (listed in their tables) | storm patterns (110, 60, 120, .9, 60+240r, 2.4, 90+24i, ×.7 in the last 60 s, 1.04^peril rate, 3 s during the master, life 1.35); gust 28/5/55; boss moves; hazards; storm hit (.12 + .01·peril, minimum 15, rooted 80/20, ×2); drops, pick-ups (24, 460, 2100), chest (35%, 60%), boss loot; events (B and evDefs); bank (40, 50, 5, 1.2, .3, 150, .1, .25, .15, 1.4, 1.1, Tribulation cap 10) |

---

## K. PROPOSED GDSCRIPT MODULES (fight-core part)

| file | holds | est. lines | depends on |
|---|---|---|---|
| `core/fight/tables/fight_core_data.gd` (or JSON) | `runKinds`, caps, every number in section J (core) | 150 | — |
| `core/fight/run_setup.gd` | `build_hero(account, hero, ctx)` = `buildHero` + `gearTotals` + `treeTotals` (with `toFixed(2)`) + talents; the prestart pipeline in fixed order (rank perks → terrain → vows → ascent); start-field assignment; `diff`; `runMod`; elder | 300 | account model, data tables, vows/ranks modules |
| `core/fight/fight_state.gd` | time, kills, state, run record (B2), `run_tune`, hero list (B3) | 200 | — |
| `core/fight/foe_store.gd` | packed arrays per foe field, stable ids, list order, side dictionaries for rare fields (`duel`/`ring`/`lane`/`special`/`fx`), append, splice-at-index, compact | 250 | — |
| `core/fight/spawn.gd` | `spawn`, `pick_kind`, cull, `make_room`, vanish, master hp, dps ring, ramp | 200 | foe_store, rng |
| `core/fight/director.gd` | `runDirector` (calls into world: storm, gust, boss summon) | 80 | spawn, world |
| `core/fight/foe_ai.gd` | `run_step`, the 7 AIs, `move_foes` loop with live-length walk, knockback, contact | 300 | foe_store, hero, world (boss cast) |
| `core/fight/separation.gd` | plain-scan pair push (port `runSeparateAll` exactly; the grid is optional, after the hash matches) | 120 | foe_store |
| `core/fight/hero.gd` | `runPlayer`, recharge, dash, hurt, heal, ward, revive | 200 | combat, events |
| `core/fight/combat.gd` | hit, kill, knock, nearest/within/random, lightning, effect counter for `runNumber`'s gate | 220 | foe_store, arts hooks, drops (world) |
| `core/fight/fight.gd` | `step(commands)` with the exact D5 order; choice queue (dealt in core); pause/resume/pick/reroll/banish commands; `end` | 220 | everything above |
| `core/fight/math_port.gd` (shared) | portable hypot, sin, cos, atan2 matching the JS plan | (shared) | — |
| `core/rng.gd` (shared) | mulberry32 per SPEC.md | (shared) | — |

### Port order for this part

| step | content | check |
|---|---|---|
| 1 | tables + `build_hero` + prestart pipeline | unit test: the `p` dict for 7 heroes × several saves equals the Node dump of `buildHero` + prestart (a scratch script built on `fight.cjs`) |
| 2 | `foe_store` + `spawn` / cull / vanish | unit test: same seed and `time` give the same foe fields and the same draw count as Node |
| 3 | `hero.gd` (move, dash, hurt, heal, revive) | same-seed hash with foes switched off (scripted commands) |
| 4 | `foe_ai` + separation + contact, chase / archer / thief / rival / warden / rider | same-seed hash every second against JS for 60 s at stage 0 |
| 5 | director + `fight.gd` tick order + choices | full-fight same-seed hash (with fight-world and arts plugged in) |
| 6 | `end` → bank action | account-rules check: save + actions gives the same save |
| 7 | 100 bot fights per hero | `accept.cjs` statistics |
| 8 | view events (numbers, shake, announce) | by eye |

---

## L. ODDITIES (copy them, do not fix)

- `runMod` is set **after** `'prestart'`, so prestart listeners see the previous run's stage modifiers. None of today's prestart listeners read it (read).
- Only one level is granted per step, even when xp is several goals ahead.
- A queued second choice opens only at the end of the step after `resume()`, so one 1/60 s step of play happens between two queued choices.
- The browser's last sub-step uses the leftover dt, and frame time left over after a choice opens is discarded.
- Bosses decrease `slow` twice per step. Their `stun` is zeroed at the start of each of their steps, so stuns never affect them.
- A stunned rival's duel timer freezes (`if(pace)u.t-=dt`). A stun during its dash breaks the dash.
- The rival event sets `elite:true` **after** `spawn`. Result: no ×8 hp, no ×1.45 radius, no `'elite'` emit (no vows twins), and loot table `'rival'`; yet on death it counts as an elite (+6 Jade, `run.elites++`).
- Contact damage is baked in at spawn (`runRamp`). The master's contact damage ignores `diff` scaling at spawn (`k.boss ? runMasterHp() : …`, ternary precedence) but `hurt` still multiplies by `diff.dmg`.
- Master health uses 1.5^n, not `diff.hp`'s 1.4^n.
- The master's speed is reset every step, ignoring `runTune.foeSpeed`.
- If the master and the hero both fall in the same step, the run is a win (the master is checked first).
- The hero can die in `runMoveFoes` while hazards and arts still run in the same step at 0 hp (`heal` is blocked).
- `spawn` draws a distance random even with spread 0.
- `runSummonBoss` finishes the event and clears the slots before trying to spawn. If the cap blocks the spawn, it retries every step.
- `run.hurtT` falls below zero without limit.
- `hit` records `min(dmg, e.hp)` in `run.dmg`, so overkill is not counted.
- `runNumber`'s cosmetic jitter uses the rules' random stream and depends on the effects count. This is about 10% of all draws (2,434 of the measured 400 s fight).
- `runStorm`'s ring and spiral angles add `time` (a fraction), so storm shapes depend on exact time.
- `account.best` uses live `time`, but fame uses the sealed counts. `runTrack` uses live kills.
- Dead or unneeded code: `runAutoQuality` (no-op) and `runAuto`; all 2D drawing (`draw`, `circle`, `runDraw*`, `evDraw*`, `runTint`, `runGlow`, `runCourtFor`, `sprites`); `runR3*` glue (3D view replaced); the grid half of `runSeparate` (optional if the plain scan is fast enough). Keep: `runFxKind` semantics as event kinds.
- The measured 400 s fight (hero 0, stage 1) was still running at 400 s although the master arrives at 180 s. Not investigated (possibly the ascent win gate).

---

## M. NOT READ / NOT CHECKED

- **Not read:**
  - arts.js / artsx*.js internals (`artTick`, `artChoices`, `artOnHit`, `artOnKill`, `artOnDash`, `artSummary`, `artBanish`).
  - terrain.js `runSolids` and `terReset`.
  - ascent.js beyond the win gate, the tick listener and `ascBegin`.
  - hud.js beyond the choice and notice functions; hall.js beyond start, lobby and stage choice.
  - sound.js and music.js beyond the listener list.
  - all r3*.js except the grep for writes.
  - tree.js beyond `treeTotals`; the data.js tables beyond `heroes` (head) and `stageMods`.
- **Not checked:**
  - that the separation grid gives exactly the plain scan's result (the code says so).
  - the V8 sort comparator call pattern.
  - whether `p.face` is read by rules.
  - whether hud's dash button calls `dash()`.
  - `Math.pow` exactness for whole exponents.
  - why the measured fight did not end.
  - W/H at window sizes other than 1280 wide.
- **Measured:**
  - the random-by-caller counts: one fight only, with `STUBS=hallActs,hudActions,hudGrace` added to the copied harness.
  - the cross-file name counts: `xref.cjs`, word-boundary matches, noisy for short names.
  - the foe hp writes outside game.js: grep.

Scratch scripts are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/fight-core/`: `xref.cjs`, `rcount.cjs`, `r1.txt`, `stubs.txt`.