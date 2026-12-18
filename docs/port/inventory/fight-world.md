# Inventory: fight-world (game.js: masters, rivals, events, hazards and storms, drops and pick-ups, stage modifiers and Tribulation, end of run, event bus)

**Summary.** My part is the rest of the fight in game.js: masters and their six moves, rival duels, the seven stage events, the storm and wind hazards, drop tables and pick-ups, the end-of-run bank, and the `gameEmit` bus with all 40 of its listeners across 11 files.
**Size (measured, count.cjs):** about 656 lines of rules (plus about 40 lines of rival, thief and master behaviour inside `runAi`) against about 298 lines of my own 2D drawing. All of that 2D drawing is Classic-2D code, so it is dropped.
**Most likely to go wrong:** draw order. Two sorts use a random comparator, so V8's sort decides how many random numbers they draw. Cosmetic draws (`runStormBurst`, thief sparks, rival ghosts, `runNumber`) are mixed into the same stream as the rules. And `spawn` / `runDrop` draw numbers even when the result is multiplied by 0. One wrong draw count moves every later roll.

---

## A. WHAT THIS PART DOES

A master is summoned when `time >= run.bossAt` (180 s, earlier under a vow, never under the Ascent). It chases, makes a 0.45 s charge every 3 s, and during a charge window winds up its stage's special move. Moves become hazards (missiles, quake ring, whirlpool, fissures) or riders. When the master dies, the run is won, unless the Ascent's win gate keeps it going.

Before the master, a timeline of 4–6 slots starts stage events (ambush, stampede, encirclement, thief, shrine, Blood Moon, rival), each with a 3 s warning and its own clock. Storms (flavour set by `stageMods`) and the desert gust run on their own timers.

Kills roll drop tables. Pick-ups are collected inside 24 units and pulled in from inside `p.pickup` or when flagged `pull`.

`end()` banks loot, Renown, Jade, hero XP, Tribulation unlocks, totals and bounty stats into the account, then emits `bank` and `end`, then saves.

---

## B. STATE

Lifetimes: step, run, account, page. "fc" = owned by fight-core, listed only where my part reads or writes it.

| name | shape (I = whole number, F = fraction) | written by | read by (other files too) | lives for | RULE/VIEW |
|---|---|---|---|---|---|
| `chosen` | I hero index | hall.js (lobby) | everywhere; `runBank`, `runDrop` (shard), rival `warn` | page | RULE |
| `stage` | I 0..5 | hall.js | `tier`, `runSummonBoss`, stone pick-up, `jadeReward`, `runBank` | page | RULE |
| `peril` | I 0..10 (Tribulation) | hall.js (clamped to `account.peril[stage]`) | see the Tribulation table in J | page | RULE |
| `state` | string: `ready`/`running`/`paused`/`choosing`/`over` | `start`, `pauseGame`, `resume`, `runNextChoice`, `end`, `ready`; ascent.js `ascOpenPanel` | `tick`, `runFrame`, hud, sound, r3cine | page | RULE (the flow) |
| `time` | F seconds, `+= dt` | `tick`, `runClear` | everything | run | RULE |
| `kills` | I | `kill` (fc), `runClear` | `kill` (Jade every 4th kill), `runBank`, ascent (sealed) | run | RULE |
| `boss` | ref to a foe object, or null | `runSummonBoss`; `tick` (null after the win gate); ascent.js `ascGuardian` | `runDirector`, `evTick`, `runStorm`, `tick`, vows (`!boss`), r3*, hud, sound | run | RULE |
| `hazards` | array of hazard objects (shapes below) | `runHazard`, `runStorm` (`at`), cross `fire` (direct push), `runHazards` (reassigns a filtered array!), ascent.js `ascClearField` (`length=0`) | artsx2.js `ax2Dissolve` (writes `h.life=0`, `h.dmg=0` on missiles), terrain.js `runSolids` (writes missile `life=0`, `x=y=1e9`), r3core / r3decals / r3fx / r3tele (view) | run | RULE |
| hazard `storm` | `{type, x F, y F, life F 1.35, max 1.35, r F, look str}` | `runStorm` | | | |
| hazard `quake` | `{type, x, y, r F (starts at e.r), speed 360, max 560, dmg F, done bool}` | quake `fire` | | | |
| hazard `missile` | `{type, look 'arrow'/'leaf'/'shard', x, y, vx F, vy F, life 2.4, dmg F}` | `runShoot` | | | |
| hazard `whirl` | `{type, x, y, r 150, core 46, life 2.4, max 2.4, pull 130, dmg F, tick F, color}` | whirl `fire` | | | |
| hazard `fissure` | `{type, x, y, a F, n 4, len 620, w 30, delay F, wait? F, life .3, max .3, dmg, done, color, hit?}` | cross `fire` | | | |
| `drops` | array of `{type str, x F, y F, value I/F, item?, hero? I, pull? bool, terOk? (terrain.js)}` | `runDrop`, `runCollect` (in-place filter), `runSweepField` (`=[]`), `runClear` | arts.js ~1320 (sets `pull` on qi), ascent.js `ascFloorClear` (sets `pull` on all), terrain.js (pushes positions out of solids, `terOk`), r3* | run | RULE |
| `effects` | array of `{x, y, r, color, life, max, text, damage, crit, bolt, puff, spark, ghost, face}` | `runFx` | `runNumber` reads `effects.length` (decides a random draw!), `runAgeFx`, drawing | run | VIEW (sits inside the rules) |
| `diff` | `{hp F, dmg F}` | `start` | `spawn` (fc), `hurt` (fc), `runStormHit` | run | RULE |
| `runMod` | ref to a `stageMods[stage]` entry (data.js) | `start` | `runStorm`, `runGust` gate, `runPickKind`, `spawn`, master AI, `runMasterHp`; sound.js (storm look), `runTint` (view) | run | RULE |
| `runTune` | 16 F keys: `foeHp, foeSpeed, foeDmg, bossHp, bossDmg, spawn, elites, storm, heroDmg, heroSpeed, heal, qi, loot, jade, fame, heroXp` | `runTuneReset`; ranks.js / vows.js `prestart`; vows.js `bossdown`; ascent.js `ascTune` / `ascGo`; arts.js, terrain.js read | many | run (reset at prestart and at lobby) | RULE |
| `runSolids` | function or null | terrain.js (top level) | `tick` | page | RULE slot |
| `runWinGate` | function or null | ascent.js ~102 | `tick` | page | RULE slot |
| `gameBus` | `{name: [fn,…]}`, lists replaced on (un)subscribe | `gameOn` | `gameEmit` | page | infra |
| `gameBad` | WeakSet of listeners that already threw (logging only) | `gameEmit` | `gameEmit` | page | infra |
| `run` | object from `runFresh()`, fields below | | | run | |
| `run.jade` | I raw Jade | `kill` (+1, +6 per elite), jade pick-up, ambush/encircle finishes, `runBank` (+40), arts.js boon pouch | `jadeReward`, ascent sealed | run | RULE |
| `run.elites`, `run.events` | I | `kill`; `evFire` | `runBank`, result, ascent | run | RULE |
| `run.hits`, `run.dragonT` | I, F (Dragon Whisker, fc) | `hit` | `hit` | run | RULE |
| `run.dmg` | `{src: I}` (insertion order matters) | `hit` (fc) | `runDmgTotal` → `runDps30` → `runMasterHp`; result | run | RULE |
| `run.event` | `{name, desc, color, t F, total F}` or null | `evBanner`, `evFinish`, `end` | hud.js ~159 | run | VIEW data |
| `run.loot` | `{items:[item], stones I, shards:I[7], pages:{id:I}}` | pick-ups, `runChestLoot`, `runBossLoot`, `runGainItem`; ascent.js `ascFloorClear`; arts.js boons | `runBank`, hud (pills), `nextPage(pending)` | run | RULE |
| `run.spawnIn`, `run.nextElite`, `run.nextStorm`, `run.nextGust` | F timers (initial 0, 45, 25, 20) | `start` (÷ runTune), `runDirector`, `runStorm`, `runSummonBoss` (`nextStorm=time+1`), `runGust`, ascent `ascClearField` / `ascGuardian` | same | run | RULE |
| `run.queue` | array of opts `{title, kicker, choices?, allowReroll?}` | `runQueue`, `end` (`=[]`) | `runNextChoice` | run | RULE (the choice flow) |
| `run.slots` | F[] event times from `evTimeline()` | `evTick` (shift), `runSummonBoss` (`=[]`); ascent (`=[time+12]` or `[]`) | `evTick` | run | RULE |
| `run.seen` | Set of event ids | `evBegin`; ascent (`clear`) | `evPick` | run | RULE |
| `run.ev` | event state `s` or null | `evBegin`, `evFinish` | `evMoon`, `runDirector` (warn), `runGust`, `evTick`; ascent, hud, r3bosses, r3cine, r3tele, r3weather | run | RULE |
| `s` (event state) | `{id, def (ref into evDefs), phase 'warn'/'active', t F, len F, text?, desc?}` plus ambush `{size I, band[], wave I, next F}` · stampede `{lanes[], laneT F, volleys I}` · encircle `{cx, cy, R F, ring[]}` · thief `{spot{x,y}, thief}` · shrine `{spot, hold F, desc str}` · rival `{who, text, desc, spot, rival}` | ev functions; terrain.js `event` listener rewrites `s.spot` | ev functions, r3* | event | RULE |
| `run.calm` | F (no new event before this) | `evFinish` (`time+6`) | `evTick` | run | RULE |
| `run.shake`, `run.hurtT` | F | `runShake`; `hurt`; `tick` decay | drawing, r3cine | run | VIEW |
| `run.banked` | bool | `end` | `end`, ascent pagehide | run | RULE |
| `run.gust` | `{dx F, dy F, t F}` or null | `runGust` | `runGust`; r3tele, sound.js | run | RULE |
| `run.bossAt` | F 180 = `runLength`, Infinity under the Ascent, 150/120 under vow incense | `runFresh`; vows.js `prestart`; ascent.js `ascBegin` | `runDirector`, `runStorm`, `evTick`; hud | run | RULE |
| `run.won` | bool | `tick` (win gate) | `end`; r3cine | run | RULE |
| `run.dpsRing`, `run.dpsN`, `run.dpsAt` | Float64Array(32), I, F | `tick` | `runDps30` | run | RULE |
| `run.mercyT` | F (−99) | `kill` | `kill` | run | RULE |
| `run.stormX`, `run.stormY`, `run.stormT` | F (1e9, 1e9, −99) | `runStormHit` | `runStormHit` | run | RULE |
| `run.elder` | bool | `start` | `jadeReward` | run | RULE |
| `run.sealed` | `{kills, elites, jade, time, reward?}` | ascent.js `ascBegin` / `ascGo` | `jadeReward`, `runBank` | run | RULE |
| master fields on the foe | `name, look, special (ref to a runBosses entry; vows replaces it with a copy), charge F, cast F, wind F, windMax F, vx/vy F or undefined, aim F, to{x,y}, org{x,y}, lanes[], drum I, echo (ascent)` | `runSummonBoss`, master AI, moves; vows.js `boss` listener | moves, r3bosses / r3cine (view), sound `cast` | run | RULE |
| rival fields | `elite: true` (set after spawn), `name, look 'rivalN', duel{phase 'chase'/'aim'/'dash'/'rest', t F, ax F, ay F}` | rival `fire`, rival AI; vows `vowHunt`; ascent `ascGuardian` | rival AI, `runMoveFoes` (dash touch 26) | foe | RULE |
| rider fields | `lane{x, y, dx, dy, len}, life F` | `evVolley`, cavalry `fire` | rider AI | foe | RULE |
| warden ring | `ring{a F, s}` (a reference to the event state) | encircle `fire` / `finish` | warden AI | foe | RULE |
| `p` fields my part reads/writes | `x, y, dx, dy, moving, speed, inv, dash, hitInv, dashInvAt, hp, max, pickup, luck, jadeFind, xpMul, heroXpMul, uniques (Set), xp, damage, level, awake, fused, enemyHp, dmgMul, haste, area, crit, critDmg, dashCharges, charges, armor, regen, lives` | boons write `dmgMul, haste, max, hp, area, crit, critDmg, dashCharges, charges, speed, jadeFind, xpMul, pickup, armor, regen, lives`; whirl and gust write `x, y`; `runStormHit` writes `inv, hitInv` | | run | RULE |
| `result` | `{won, hero, stage, peril, time F, kills, elites, events, jade, fame, stones, xp, levelBefore, levelAfter, capped, shards[], pages{}, learned[], items[], salvaged[], salvageStones, perilUnlocked, rankUp, trialsOpened[], dmg, build, fell}` plus `vows` (vows.js), `ascent` (ascent.js), `ranks` (ranks.js) | `end`, `runBank`, listeners | hudResults | end of run | RULE/ACCOUNT output |
| `runGot` | scratch array | `runCollect` | | step | RULE scratch |
| caps | `runFoeCap` 220, `runSpawnCap` 160, `runDropCap` 380, `runEffectCap` 420 | const | | page | RULE |
| `evWarn` 3, `evShrineR` 95, `runLength` 180 | const | | | page | RULE |
| `runR3Painted`, `runStageTints`, `runStageTintsAt`, `runGlows`, `runAlphas`, `runAuto`, `runLast`, `runHudAt`, `runNow`, `sprites`, `stick`, `keys` | view caches, frame clock, input | | | page | VIEW |
| account fields written by `runBank` | `wins, totals.{bosses, runs, kills, elites, items}, fame, jade, best, heroes[chosen].xp/level` (via `gainHeroXp`), `peril[stage], bag` (via `storeItem`), `stones, heroes[i].shards, pages[id], daily.stats` (via `track`) | `runBank`, `runTrack` | | account | ACCOUNT |

---

## C. FUNCTIONS (all of game.js; "fc" = fight-core's, listed for completeness)

| name | about line | lines | kind | what it does | called from | calls into other files |
|---|---|---|---|---|---|---|
| `gameOn` | 19 | 5 | RULE infra | subscribes; returns an unsubscribe function | top level of 10 files | – |
| `gameEmit` | 24 | 8 | RULE infra | calls listeners in subscription order; try/catch, logs once (console.error) | about 27 sites | listeners |
| `runTuneReset` | 36 | 1 | RULE | sets every `runTune` key to 1 | `ready`, `start` | – |
| `runSlot` | 43 | 6 | RULE | calls a slot; switches it off on throw (console.error) | `tick` | terrain / ascent slot |
| `dist` | 56 | 1 | RULE | `Math.hypot` distance | everywhere | – |
| `clock` | 57 | 1 | VIEW | `m:ss` text | hud, ascent | – |
| `tier` | 58 | 1 | RULE | `1+2·stage+peril` | `runDrop`, `runChestLoot`, `runBossLoot`; ascent | – |
| `jadeReward` | 59 | 7 | RULE | Jade pay-out formula (J) | `runBank`; hud.js 149/724; ascent.js 57 | – |
| `circle` | 66 | 4 | VIEW | canvas circle | drawing | – |
| `runFresh` | 72 | 11 | RULE | new `run` object | `runClear` | `evTimeline` |
| `runClear` | 83 | 5 | RULE | resets globals and arrays | `ready`, `start` | – |
| `runCourtFor` | 90 | 3 | VIEW | 2D court index | `start` | land.js |
| `ready` | 93 | 8 | MIXED | `runClear`, `buildHero`, `runTuneReset` (RULE); sprites, `hudReset`, `hallShow` (VIEW) | load, hud.js 283 | meta `buildHero`, hud, hall |
| `runPerilHp` / `runPerilDmg` | 103/104 | 1 each | RULE | 1.4^n / 1.22^n | `start`; hall.js 295 (display) | – |
| `runRamp` | 106 | 1 | RULE fc | contact-damage ramp | `spawn` | – |
| `runDmgTotal` | 107 | 1 | RULE | sums `run.dmg` in key order | `tick`, `runDps30` | – |
| `runDps30` | 109 | 6 | RULE | 30 s DPS from the ring | `runMasterHp` | – |
| `runMasterHp` | 117 | 4 | RULE | master health | `spawn` (boss kind) | – |
| `start` | 121 | 25 | MIXED | run start (order in D); `makeCourt`, `resize`, `sprite`, `hallHide`, `hudStart`, `announce`, `matchMedia` are VIEW | hall.js | meta `buildHero`, `isUnlocked`, `rankIndex`; arts `artInit`; land |
| `pauseGame` / `resume` | 146/152 | 6/7 | MIXED fc | state changes + `hudPause` / `hudClose` | input, hud | hud |
| `runQueue` | 160 | 1 | RULE | pushes choice opts | `runLevelUp`, `runOpenChest`, shrine `tick` | – |
| `runNextChoice` | 161 | 7 | MIXED | opens the next choice (`state='choosing'`), `hudChoices` | `tick` | hud |
| `runLevelUp` | 168 | 6 | RULE fc | level up, `heal(5)`, queue a choice | `tick`, `start` | – |
| key/pointer listeners | 177–195 | 19 | VIEW / input fc | keys, stick, blur → pause | browser | – |
| `runPickKind`, `spawn`, `runCull`, `runMakeRoom`, `runVanish`, `runDirector` | 221–281 | – | RULE fc | spawning and director. `runDirector` holds the boss / storm / gust triggers (D) | – | – |
| `runSummonBoss` | 282 | 12 | MIXED | ends the event, clears slots, spawns the master, sets the boss fields, `nextStorm=time+1`. `runFig` and `announce` are VIEW | `runDirector` | figures.js `figBoss` (view), hud `announce` |
| `runStorm` | 297 | 21 | RULE | schedules the next storm, emits `storm`, places circles by pattern | `runDirector` | – |
| `runGust` | 320 | 13 | MIXED | desert wind push; `announce` is VIEW | `runDirector` (stage 5 only) | hud |
| `runStep` | 334 | 6 | RULE fc | move toward a point without overshooting | AIs | – |
| `runAi.chase`, `.archer`, `.rider`, `.warden` | 342–361 | – | RULE fc (warden ring mode is mine) | behaviours | `runMoveFoes` | – |
| `runAi.thief` | 362 | 7 | MIXED | flees and weaves; line 367 spark is VIEW but draws random numbers | `runMoveFoes` | – |
| `runAi.rival` | 369 | 15 | MIXED | duel state machine; line 380 ghost fx is VIEW with a random draw | `runMoveFoes` | – |
| `runAi.master` | 384 | 9 | RULE | speed, charge, wind-up trigger | `runMoveFoes` | – |
| `runBossMoves.volley.start` / `.fire` | 396–397 | 2 | RULE | aim; 7 leaves | `runBossWind` / `runBossCast` | – |
| `runBossMoves.quake.start` / `.fire` | 398–399 | 2 | RULE (`runShake` VIEW) | quake ring | same | – |
| `runBossMoves.blink.start` / `.fire` | 400–404 | 5 | RULE (`runPuff` VIEW) | target point; teleport + 12 shards | same | – |
| `runBossMoves.whirl.start` / `.fire` | 406–410 | 5 | RULE | lock target; whirlpool | same | – |
| `runBossMoves.cross.start` / `.fire` | 412–418 | 7 | RULE | aim and origin; 2 fissures | same | – |
| `runBossMoves.cavalry.start` / `.tick` / `.fire` | 420–435 | 16 | RULE (`tick` is cosmetic shake only) | choose lanes; drums; riders | same | – |
| `runBossWind` | 437 | 5 | RULE | starts the wind-up, emits `cast` | master AI | – |
| `runBossCast` | 442 | 7 | RULE | counts the wind-up down; fire; next cast interval | master AI | – |
| `runMoveFoes` + separation grid (`runSeparateAll`, `runSepPair`, `runSepKey`, `runSepPut`, `runSepMove`, `runSepStart`, `runSeparate`) | 450–557 | – | RULE fc | movement, contact damage | `tick` | – |
| `runShoot` | 560 | 3 | RULE | missile hazard | archer AI, volley, blink | – |
| `runHazard` | 565 | 1 | RULE | push + emit `hazard` | `runShoot`, quake, whirl | – |
| `runStormHit` | 569 | 8 | RULE | storm damage with grace and rooted rules | storm handler | – |
| `runHazardKinds.storm` / `.quake` / `.missile` / `.whirl` / `.fissure` | 578–619 | 43 | RULE (fissure `runShake` VIEW) | one step of each hazard; returns keep/remove | `runHazards` | – |
| `runStormBurst` | 622 | 13 | VIEW (calls `Math.random` 0/10/16/12 times by look) | burst effects | storm handler | – |
| `runHazards` | 635 | 3 | RULE | `hazards = hazards.filter(step)` | `tick` | artsx2 / terrain mutate the list elsewhere |
| `runPlayer`, `runRecharge`, `dash`, `hurt`, `heal`, `hit`, `kill`, `knock`, `nearestFoe`, `foesWithin`, `randomFoe`, `lightning` | 640–776 | – | RULE fc. `kill` holds my parts: Jade every 4th kill, qi drop, `runRollDrops`, elite +6 Jade, mercy bun | – | – | arts |
| `burst`, `float`, `runNumber`, `runPuff`, `runShake`, `runFx` | 777–787 | 11 | VIEW (`runNumber` draws random only if `crit || effects.length<252`) | effects | many | – |
| `runScaled` | 795 | 1 | RULE | scales base drop chances (at load) | `dropTables` | – |
| `runRollDrops` | 811 | 7 | RULE | per-kill drop rolls | `kill` | – |
| `runDrop` | 818 | 10 | RULE | makes a drop (qi folded at the cap) | `kill`, `runRollDrops`; terrain.js 240/248 | meta `makeItem`, `randomShardHero` |
| `runPickups.qi`, `.gear`, `.shard`, `.page`, `.jade`, `.stone`, `.bun`, `.vortex`, `.talisman`, `.chest` | 831–860 | 30 | MIXED (toast / float / burst / shake VIEW) | pick-up effects | `runCollect`, `runSweepField` | meta `nextPage`; hud `toast` |
| `runGainItem` | 862 | 5 | MIXED | item into loot + toast | gear pick-up, `runChestLoot` | hud |
| `runOpenChest` | 867 | 5 | RULE | chest loot + art choice + emit `chest` | chest pick-up | – |
| `runChestLoot` | 873 | 10 | MIXED (toasts, burst) | item, shards, maybe a page | `runOpenChest`, `runSweepField` | meta `makeItem`, `randomShardHero`, `nextPage` |
| `runCollect` | 886 | 13 | RULE | magnet, collection, qi far cull | `tick` | – |
| `runKeep`, `runAlive` | 900/905 | 6 | RULE | in-place filter | `tick` | – |
| `runAgeFx` | 906 | 5 | VIEW | ages effects | `tick` | – |
| `runBossLoot` | 911 | 7 | RULE | master's loot at the bank | `runBank` | meta `makeItem`, `nextPage` |
| `runSweepField` | 919 | 7 | RULE | collects the field after a win | `runBank` | – |
| `evTimeline` | 934 | 3 | RULE | slot times by peril | `runFresh` | – |
| `evDefs.*` hooks | 937–1034 | 98 | MIXED (`draw` / `screen` VIEW; announce / burst VIEW) | 7 events (E and J) | `evTick`, `evBegin`, `evFire`, `evFinish` | – |
| `evBoons[].apply` | 1042–1053 | 12 | RULE | blessing effects on `p` | blessing choice closure | – |
| `evBlessings` | 1055 | 9 | RULE | deals n blessings as choice objects | shrine `tick`; ascent.js 77 | – |
| `evMoon` | 1064 | 1 | RULE | is the Blood Moon active? | spawn interval, `runMoveFoes`, `kill`, `runRollDrops` | – |
| `evNearby` | 1066 | 4 | RULE | random point at distance d | thief / rival `warn`; vows.js `vowHunt` | – |
| `evAmbushWave` | 1070 | 10 | RULE | one ambush wave | ambush `tick` | – |
| `evLanes` | 1081 | 3 | RULE | random lanes (random-comparator sort) | stampede | – |
| `evLanesAt` | 1085 | 4 | RULE (reads W, H) | lane geometry | `evLanes`, cavalry | – |
| `evVolley` | 1089 | 11 | RULE | rider volley | stampede | – |
| `evTick` | 1101 | 18 | RULE | event state machine | `tick` | – |
| `evPick` | 1119 | 4 | RULE | random unseen event | `evTick` | data.js `pick` |
| `evBegin` / `evFire` / `evFinish` | 1123/1131/1137 | 8/6/5 | RULE (`announce` VIEW) | phase changes + emits | `evTick`; `runSummonBoss`; ascent | hud |
| `evBanner` | 1143 | 4 | VIEW data | writes `run.event` | `evTick`, `evBegin` | – |
| `tick` | 1149 | 25 | RULE | one step (D) | `runFrame` | arts `artTick`, slots |
| `end` | 1179 | 15 | MIXED | banks, emits, `save()`, `hudResults` | `tick`; hud.js 290; ascent.js 246/345 | meta `save`, arts `artSummary`, hud |
| `runBank` | 1194 | 35 | ACCOUNT | the pay-out (D) | `end` | meta `rankIndex`, `stageUnlocked`, `gainHeroXp`, `levelCap`, `storeItem`, `learned` |
| `runTrack` | 1229 | 6 | ACCOUNT | bounty stats | `runBank` | meta `track` (→ `daily()`, Date) |
| `draw`, `runR3`, `runFxKind`, `runR3Painters`, `runDraw3d`, `runAutoQuality` (no-op), `runOverlayAt`, `runText`, `runDrawOverlay3d`, `runOnScreen`, `runReady`, `runTint`, `runFig`, `runGlow`, `runBar`, `runDrawFoe`, `runDrawHero`, `runDrawHazard.*`, `runDrawBossCast`, `runCol`, `runDrawCavalryLanes`, `runDropArt.*`, `runDrawDrop`, `runDrawEffects`, `runDrawVignette`, `runDrawStick`, `evPulse`, `evDrawChevrons`, `evDrawEdges`, `evDrawLanes`, `evDrawRing`, `evDrawGlint`, `evDrawShrine`, `evDrawDuel`, `evPointer`, `evDrawMoon` | 1237–1821 | about 585 | VIEW (no rule writes found, read) | 2D and overlay drawing; telegraph shapes worth copying for stand-ins: lane width 70, ring dashes, duel aim line 390 long | `runFrame` | r3core `r3Paint`, `r3Frame`, `r3Project` |
| `runFrame` | 1826 | 13 | MIXED | rAF, `r3PaceGate`, variable-step loop, `draw`, `hud()` every 90 ms | rAF | r3core, hud |
| load listener | 1839 | 1 | VIEW | `ready()` + start the loop | window | – |

---

## D. ORDER

**Run start (`start()`), read:**
1. Return unless `state==='ready'` and `isUnlocked(chosen)`.
2. `runClear()`: `time=kills=0`, `boss=stick=null`, empty arrays, `keys.clear()`, `run=runFresh()`. `evTimeline()` reads `peril` here.
3. `p=buildHero(chosen)`.
4. `runTuneReset()`.
5. `gameEmit('prestart')`. Listeners, in order: ranks (rank perks on `p` and `runTune`), terrain (reset), vows (`runTune` multipliers, `run.bossAt`, `p` changes, hunters), ascent (`ascReset`, `rank0`, `open0`), sound.
6. `run.nextElite /= runTune.elites`, then `run.nextStorm /= runTune.storm`.
7. Assign on `p`: `inv:0, dash:0, cool:0, charges:dashCharges, xp:0, level:1, goal:5, moving:false, ward:wardCd>0, wardT:wardCd, regenAcc:0, dashInvAt:-9`.
8. `runMod = stageMods[stage]||stageMods[0]`.
9. `run.elder = rankIndex()>=6`.
10. `diff = {hp: runMod.hp·1.4^peril·(p.enemyHp||1), dmg: runMod.dmg·1.22^peril}`.
11. `makeCourt`, `resize()` (VIEW, but it sets W and H, which the rules read).
12. Hero sprite (VIEW).
13. `artInit(p)`.
14. `runLevelUp()` × `p.startLevel`: level, `goal+5`, `heal(5)`, queue a choice, emit `levelup`.
15. Six bandits. For a in [−.48, 0, .48]: spawn at angle a (near), then at angle π+a (near). Each spawn draws two random numbers (`cd`, `seed`) and no angle or spread draw, because `near` skips the spread draw.
16. `state='running'`, `hallHide`, `hudStart`, `announce`.
17. `gameEmit('start')`. Listeners: hall, ranks (ward), vows (breath), sound, music.

**Each step (`tick(dt)`), read.** `runFrame` today calls it with `min(left, 1/60)`, so the last step of a frame is fractional. The port uses a fixed 1/60 s.
0. Return if `state!=='running'`. Nothing advances while paused or choosing: no timers, events, hazards or storms. `runFrame` also stops its inner loop as soon as the state leaves running, for example when a choice opens mid-frame.
1. `time += dt`.
2. If `time >= run.dpsAt`: set `dpsAt = floor(time)+1`, then `dpsRing[dpsN++ % 32] = runDmgTotal()`.
3. `run.shake = max(0, shake−dt)`; `run.hurtT -= dt`.
4. `runDirector(dt)`:
   - a. if `time >= bossAt` and no boss: `runSummonBoss()`;
   - b. elite (not while a boss is up, not during an event warning);
   - c. if `time >= nextStorm`: `runStorm()`;
   - d. if `runMod.gust`: `runGust(dt)`;
   - e. ambient spawns.
5. `evTick(dt)`.
6. `runPlayer(dt)` (fc).
7. `runMoveFoes(dt)`. For each foe in list order: AI (master: wind-up/cast/fire; moves can push hazards and spawn riders here), knockback, separation, contact damage.
8. `runSolids(dt)` slot (terrain.js: solids, missiles stopped, drops pushed out).
9. `runHazards(dt)`. Hazards made in step 7 are processed in the same tick.
10. `artTick(dt)` (arts.js; may dissolve missiles, set `pull` on drops, kill foes).
11. `runKeep(foes, runAlive)`.
12. If `boss && boss.dead`:
    - if `runWinGate` returns true: `run.won=true`, and `boss=null` if the boss is still dead;
    - else `end(true,true)` and **return**, skipping 13–17.
13. If `p.hp <= 0`: `end(false,true)` and **return**. The boss check comes first, so if both fall in the same tick it is a victory.
14. `runCollect(dt)`.
15. `runAgeFx(dt)`.
16. If `p.xp >= p.goal`: `xp -= goal`, `runLevelUp()`. At most one level per tick.
17. `runNextChoice()`, which may set `state='choosing'`.
18. `gameEmit('tick', dt)`. Listeners: vows (rain archers, hunters, breath/pond), then ascent (floor phases).

**Inside `evTick`:**
- No event running: if `slots.length && time >= slots[0] && time >= calm && !boss`, then `slots.shift()`. Then `id = time < bossAt−15 && evPick()`; `evPick` draws only when that condition holds. If there is an id, `evBegin(id)`. Return.
- Event running:
  - `s.t -= dt`;
  - in warn: `warnTick?.()`, then `evFire` if `t <= 0`;
  - when active: if `tick?.()` is truthy, `evFinish('done')`; else if `t <= 0`, `evFinish('timeout')`;
  - finally, if `run.ev === s`, `evBanner(s)`.
- `evFire` runs `def.fire` on the tick the warning ends; `def.tick` first runs on the next tick.

**`runSummonBoss` order:**
1. If an event is running: `evFinish(ev,'boss')`.
2. `run.slots = []`.
3. `b = runBosses[stage]||[0]`.
4. `boss = spawn('master',{angle:0})`; if null, return and retry on the next tick.
5. Assign `name, look, special:b, charge:3, cast:every·.6, wind:0`.
6. `runFig` (VIEW).
7. `nextStorm = time+1`.
8. `announce`.
9. `gameEmit('boss')`. The vows listener may then replace `special` with a copy and divide `cast` by 1.7.

**Inside `runAi.master` (one foe, one step):**
1. `e.speed = (d > min(W,H)·.47 ? p.speed·heroSpeed+85 : 106)·runMod.speed`.
2. If `wind > 0`: `runBossCast` and return. The charge clock is frozen during a wind-up.
3. `charge -= dt`; if `charge <= 0`: `charge = 3`, `vx, vy` = unit vector to the hero.
4. If `charge > 2.55` and `vx` is defined: dash at `520·pace`. Otherwise `runStep` toward the hero at `speed·pace`.
5. `cast -= dt`; if `cast <= 0` and `.8 < charge < 2.4`: `runBossWind`.

**`runBossCast`:**
- `wind -= dt`. If still above 0, call `tick?.(e, 1−wind/windMax)` and return.
- Otherwise `fire(e)`, then `cast = every × (enrage && hp < max·.5 ? enrage : 1)`.

**Run end (`end(won, fell)`):**
1. Return unless `state` is running, paused or choosing, `run` exists and `!run.banked`.
2. `won ||= run.won`.
3. `state='over'`, `banked=true`, `event=null`, `queue=[]`, `keys.clear()`, `stick=null`.
4. Build the result object.
5. `try runBank(!!won, r)`:
   - a. If won: `run.jade += 40`, `account.wins++`, `totals.bosses++`, `runBossLoot()`, `runSweepField()`.
   - b. `r.shards/pages/items/stones` are copies of the loot.
   - c. `oldRank = rankIndex()`.
   - d. `s = run.sealed || {kills, elites, time}`.
   - e. `r.fame = round((s.kills + (won?50:0) + 5·s.elites)·runTune.fame)`; `account.fame += r.fame`.
   - f. `r.jade = jadeReward()`; `account.jade += r.jade`.
   - g. `account.best = max(best, floor(time))`.
   - h. `r.levelBefore = h.level`.
   - i. `r.xp = floor((1.2·s.time + .3·s.kills + (won?150:0))·(1+.1·peril)·(p.heroXpMul||1)·runTune.heroXp)`; `gainHeroXp`.
   - j. `levelAfter`, `capped`.
   - k. If `won && peril >= (account.peril[stage]||0) && peril < 10`: `account.peril[stage] = peril+1`, `perilUnlocked`.
   - l. For each item in order: `storeItem` (bag or salvage stones) → `r.salvaged`, `r.salvageStones`, `r.stones`.
   - m. `account.stones += l.stones`.
   - n. Shards per hero.
   - o. Pages in `Object.entries` order, `learned` list.
   - p. Totals: `runs+1`, `kills`, `elites`, `items`.
   - q. `rankUp`.
   - r. `trialsOpened`.
   - s. `runTrack`: kills, elites, seconds, items, level, events, awakens, unions, and wins when won.
   - t. `gameEmit('bank', r, won)`. Listener: ascent pays the purse.
6. `try r.build = artSummary()`.
7. `gameEmit('end', r)`. Listeners in order: ranks (`rankSettle`, may `save()`), vows (records), sound, music, saves (`sav.play += round(time)`), saves (link), arts `artArsEnd` (registered on window load, so it is last).
8. `try save()`.
9. `try hudResults(r)`.

An exception inside `runBank` stops the pay-out partway (it is caught).

---

## E. RANDOM DRAWS (game.js `Math.random`: 33 sites, measured by grep; plus `pick`)

| function | what it decides | gameplay or cosmetic | always or under a condition |
|---|---|---|---|
| `runPickKind` (fc) | ambient kind | gameplay | always, 1 per spawn without a kind |
| `spawn` (fc) | angle | gameplay | only if no x/y and no `o.angle` |
| `spawn` (fc) | extra distance `random·(spread||0)` | gameplay | **always when no x/y and not `near`, even when spread is 0** |
| `spawn` (fc) | `cd = 1.5+2r`, `seed = 9r` | gameplay (`seed` steers terrain and thief weave) | always, 2 per spawn |
| `runDirector` (fc) | second spawn between 45 and 105 s | gameplay | only if `!boss && time>45 && time<105` (short-circuit) |
| `runStorm` rain | scatter angle and radius | gameplay | 2 per circle after the first, rain stages only |
| `runGust` | wind direction | gameplay | when a gust starts |
| `runAi.thief` | spark chance; spark x | **cosmetic** | 1 per thief per tick always; a 2nd if the spark spawns |
| `runAi.rival` dash | ghost image | **cosmetic** | 1 per tick while dashing |
| `runAi.rival` rest | next chase time `2.2+r` | gameplay | when rest ends |
| `blink.start` | landing angle | gameplay | per blink cast |
| `cavalry.start` | ±π/2 side | gameplay | per cast |
| `cavalry.start` | `[-2,-1,1,2].sort(()=>random−.5)` | gameplay | **3–6 draws, count set by V8's sort (measured)** |
| `runStormBurst` | spark positions | **cosmetic** | spout 12, ice 10, arrows 16, fire 0 per storm circle that bursts |
| `hit` (fc) | crit | gameplay | unless `opts.crit` is given |
| `kill` (fc) | ember unique | gameplay | only with the ember unique and a non-boss |
| `randomFoe`, `lightning` (fc) | target | gameplay | per call |
| `runNumber` | number x jitter | **cosmetic** | **only if `crit || effects.length < 252`**, so it depends on effect count |
| `runRollDrops` | each table entry | gameplay | **1 per entry always, even for chance-1 entries** |
| `runDrop` | spread x, y | gameplay (position) | **2 always (even spread 0)**, except a qi folded at the cap |
| `runDrop` | shard hero `<.6` | gameplay | shard drops; `randomShardHero` adds 1–2 more |
| `runPickups.qi` | moon unique heal (10%) | gameplay | only with the moon unique |
| `runChestLoot` | shard count `1+floor(2r+peril/4)`; hero `<.6` (+ `randomShardHero`); page `< .35·loot` | gameplay | always 3 (+ `makeItem` draws first; + `nextPage` pick if a page is chosen and one is open) |
| shrine `warn` | spot angle jitter | gameplay | per shrine |
| rival `warn` | `pick(evRivals…)` | gameplay | per rival |
| `evBlessings` | splice index | gameplay | n draws |
| `evNearby` | angle | gameplay | per call (thief, rival, vows hunters) |
| `evAmbushWave` | offset angle, kind roll | gameplay | 1 + 1 per foe |
| `evLanes` | angle; `[-2..2].sort(random)` | gameplay | **1 + 4–9 draws set by V8's sort (measured)** |
| `evPick` | event id via `pick` | gameplay | only when `time < bossAt−15` and an event is unseen |
| outside game.js, called from my part: meta `makeItem`, `randomShardHero`, `nextPage`→`pick` | item, shard hero, manual | gameplay | as listed |

---

## F. MATHS (RULE code only)

| function | which | what for |
|---|---|---|
| `dist`, `runStep`, `runSepPair`, `knock`, `runPlayer` (fc), `runStormHit`, whirl, encircle `tick`, `runMoveFoes` (`far`), `evLanesAt` (len) | hypot | distances |
| `runPerilHp`, `runPerilDmg`, `runMasterHp` | pow | 1.4^n, 1.22^n, 1.5^n |
| `runMoveFoes` (fc) | exp | knockback decay `exp(−10dt)` |
| `spawn` (fc), `runStorm` (ring / rain / spiral), `runGust`, blink, whirl, cross, cavalry, `evLanesAt`, encircle `fire`, shrine `warn`, `evNearby`, `runShoot`, fissure, thief AI | sin, cos | directions and circles |
| archer AI, thief AI, volley `start`, cross `start`, cavalry `start`, shrine `warn` | atan2 | aim |
| thief AI | sin | weave `sin(time·2.3+seed)·.9` |
| `runStormBurst`, drawing | sin/cos | cosmetic only |

---

## G. TRANSLATION TRAPS

| function | trap |
|---|---|
| `runBossMoves.cavalry.start`, `evLanes` | Sort with a random comparator. The draw count varies 3–6 (4 items) and 4–9 (5 items), measured over 2000 sorts. The order depends on V8's sort. The JS must first be changed to a seeded Fisher-Yates shuffle. |
| `spawn`, `runDrop`, `runRollDrops`, `runChestLoot` | Random numbers drawn even when unused: ×0 spread, chance-1 entries, the page roll. They must still be drawn in the port. |
| `runStormBurst`, thief and rival AI, `runNumber` | Cosmetic draws sit in the rule stream today. `runNumber`'s draw depends on `effects.length` (a view count). These must move to a cosmetic stream before the seed split, or the port cannot match. |
| `runDmgTotal` → `runDps30` → `runMasterHp` | A float sum in `for…in` insertion order of `run.dmg` source keys. A different key order changes master health in the last bits. |
| `evPick` | `Object.keys(evDefs)` order: ambush, stampede, encircle, thief, shrine, moon, rival (measured). `pick` indexes that list. |
| `runBank` pages | `Object.entries(l.pages)` order sets the `r.learned` order (display only). |
| `dropTables` | Chances are products computed at load (for example scout gear = 0.0009000000000000001, measured). Compute `chance·m` the same way; do not type in rounded literals. |
| `runMoveFoes` + cavalry `fire` | The cast fires inside `for (const e of foes)`. `runMakeRoom` → `runCull` → `foes.splice()` shifts the list being walked, so the next foe is skipped this tick. Riders pushed during the walk are moved in the same tick. `spawn` at the cap also culls. Copy this exactly or match it deliberately. |
| `runHazards` | `hazards = hazards.filter(...)`. Hazards pushed during the filter (from a listener or a nested hurt) are lost. Latent today; I found no pusher. `ascClearField` uses `length=0` instead. |
| `runCollect` | Distance measured before moving. Pick-ups are applied after the in-place filter, so drops made by a talisman's kills land in `drops` for the next tick. |
| `runPickups.talisman` | Walks `foes` with for…of while `hit` → `kill` may run listeners. Appended foes would be visited. |
| `runDrop` | `o.value||(type==='jade'?3:1)`: value 0 becomes the default. |
| `runStorm` | `p.dx??1` (line) against `p.dx||0` (rain). |
| `evBanner` | `s.desc||d.desc`: shrine `desc=''` falls back to the default. |
| `evBegin` | `s.text||def.warnText`. |
| `runMasterHp` | `peril||0`, `p.enemyHp||1`. |
| `runBossLoot` | `2+(peril>=3)`: boolean used as a number. |
| ambush `fire` | `Math.round(time/20)`: JS rounds .5 up (positive values only here). GDScript `round` also rounds .5 away from zero, so the same for positives. |
| stone pick-up, `evVolley`, cavalry pack, chest count | `floor(stage/2+peril/3)`, `floor(peril/2)`, `floor(peril/3)`, `floor(2r+peril/4)`. Float division then floor. In GDScript, `int/int` truncates: cast to float or use the same floor. |
| `spawn` | `W/2/Math.abs(dx)` divides by 0 → Infinity at angle 0 (the master); `min` picks the finite side. GDScript float division by 0.0 gives inf, but int division by 0 errors. |
| `run.bossAt` | Infinity under the Ascent: `time>=bossAt−60` is false, `time<bossAt−15` is true. |
| `nearestFoe` | `maxDist=Infinity` default. |
| `runStormHit` | `stormX = 1e9` sentinel. |
| master AI | `e.vx!==undefined` is state: undefined until the first charge, reset by blink. Use a flag. |
| `evBlessings` | Closures in choice objects capture `b` (the boon) and run later, when the player picks after resume. They act on global `p` at pick time. |
| `runQueue` | Opts objects are queued. |
| `evDefs`, `runBossMoves`, `runHazardKinds`, `runPickups`, `runAi` | Tables of functions keyed by string. |
| vows.js `boss` listener | Replaces `boss.special` with a copy, so identity changes. Code must read `e.special` each time (it does). |
| `boss`, `ascS.echo`, `run.ev === s` | Identity compares. The boss stays referenced after `runKeep` removed it from `foes`. |
| `run.seen`, `runLootKinds`, `runValuable`, `p.uniques` | Sets used for membership only. |
| `gameEmit` | Swallows listener exceptions and continues with the next listener. A half-run rule listener leaves partial state. |
| events `tick?.()` | A missing hook returns undefined, which counts as false. Moon has no `tick`, so it always times out. |
| `runDps30` | Ring index `(n−1−span)%32`; Float64Array. |
| `time += dt` | Repeated float adding; `dpsAt = floor(time)+1`. Same in GDScript with 64-bit floats. |
| bus listener order | Fixed by script load order, and arts.js's listeners are added at window load, so they come last. In the port, the rule listeners must become direct calls in that order: `prestart` ranks → terrain → vows → ascent; `hit` terrain → arts; `event` terrain → vows; `tick` vows → ascent; `end` ranks → vows → saves → arts. |

---

## H. OUTSIDE WORLD (RULE code touching the page or the machine)

| function | what | in the port |
|---|---|---|
| `start` | `makeCourt`, `resize` (sets W, H), `sprite`, `hallHide`, `hudStart`, `announce`, `window.matchMedia` | view on a `start` event; W, H become a constant context value (1280×720 per parity SPEC) |
| master AI, `evLanesAt`, talisman, `spawn` (fc), `runMoveFoes` (fc) | read W, H | fixed logical view constant |
| `runSummonBoss` | `runFig`, `announce` | event `boss` (the view shows the name) |
| `runGust`, `evBegin`, event finishes / ticks, `hurt` (fc) | `announce(text)` | event `announce{key, args}` |
| shard / page pick-ups, `runGainItem`, `runChestLoot` | `toast(html, color)` | event `loot_toast{kind, ids}` |
| jade / stone / bun pick-ups | `float` | event `float_text` |
| everywhere | `burst`, `runPuff`, `runFx`, `runNumber`, `runShake`, `runStormBurst` | fight events (`fx` kind, pos, r); shake as an event; `run.shake` and `run.hurtT` leave the core |
| rival `warn` | `sprite(avatar())` | view preload on the event warn |
| `evBanner` | `run.event` HUD data | the view derives it from the event state |
| `runNextChoice`, `pauseGame`, `resume` | `hudChoices`, `hudPause`, `hudClose` | choice flag + event `choice` |
| `end` | `save()` (localStorage via `metaWrite` → `savOnWrite` with `Date.now`, `Math.random` id), `hudResults`, `console.error` | `end` returns a run summary; account action `bank_run(account, summary, ctx)`; the save happens outside core |
| `runTrack` → `track` → `daily()` | local date (`today()`) | `ctx.day` argument |
| `runFrame` | `performance.now`, rAF, `r3PaceGate`, variable dt | view loop with an accumulator calling `step()` at 1/60 s |
| `gameEmit`, `runSlot` | `console.error` | – |
| ascent.js 246 | pagehide → `end` | app-quit hook in view |
| key/pointer/blur (fc) | input | commands |

---

## I. LINKS

**Events emitted by game.js, with every listener in any file** (measured by grep of `gameOn(` and sound.js's `on(` wrapper; there is no other subscription path):

| name (args) | emitted where | listeners (load order) and kind |
|---|---|---|
| `prestart` | `start` | ranks.js 97 (RULE: rank perks), terrain.js 360 (RULE), vows.js 95 (RULE), ascent.js 226 (RULE), sound 659 (VIEW) |
| `start` | `start` | hall.js 721 (VIEW), ranks.js 102 (RULE: ward), vows.js 123 (RULE), sound 660, music 504 |
| `pause` / `resume(from)` | `pauseGame` / `resume` | sound |
| `choice(opts)` | `runNextChoice`; ascent.js 252 | none |
| `levelup(level)` | `runLevelUp` | sound |
| `spawn(e)` | `spawn` | none |
| `elite(e)` | `spawn` | vows.js 130 (RULE: twin elites spawned *inside* `spawn`, loot → guard), sound |
| `boss(e)` | `runSummonBoss`; ascent.js 190 | vows.js 146 (RULE: special copy, enrage, cast/1.7), sound |
| `storm` | `runStorm` | sound |
| `cast(e)` | `runBossWind` | sound (reads `e.wind`) |
| `hazard(type, h)` | `runHazard`; storm burst; fissure first active tick | terrain.js 374 (RULE: storm strikes breakables → drops), sound |
| `dash` / `ward` / `hurt(n)` / `revive` / `heal(n)` | fc | arts.js 333/334 (RULE: artX ward/hurt), sound |
| `hit(e, dmg, crit, src)` | fc | terrain.js 363 (RULE), sound, arts.js 332 (RULE: artX struck) |
| `kill(e, crit, src)` | fc | sound |
| `bossdown(e)` | `kill` | vows.js 124 (RULE: raises `runTune.jade/fame/heroXp`), sound |
| `chest(o)` | `runOpenChest` | sound |
| `pickup(type, o)` | `runCollect` | sound |
| `event(phase, s, why)` | `evBegin` 'warn', `evFire` 'begin', `evFinish` 'finish' | terrain.js 376 (RULE: moves `s.spot` out of solids on warn/begin), vows.js 143 (RULE: rival loot), sound, music |
| `tick(dt)` | `tick` | vows.js 152 (RULE), ascent.js 227 (RULE) |
| `bank(r, won)` | `runBank` | ascent.js 363 (ACCOUNT) |
| `end(r)` | `end` | ranks.js 104 (ACCOUNT), vows.js 183 (ACCOUNT), sound, music, saves.js 37 (ACCOUNT: play time), saves.js 370 (machine: file link), arts.js 335 `artArsEnd` (ACCOUNT) |

**Emitted by other files through the same bus:**

| name | emitted by | listeners |
|---|---|---|
| `lobby` | hall.js 85 | ranks, terrain, sound, music, saves×2 |
| `ui` | hall, hud | sound |
| `announce`, `toast` | hud.js 227/240 | none |
| `picked` | hud.js 434, ascent.js 327 | sound |
| `reroll`, `banish` | hud | sound |
| `union`, `awaken`, `fire` | arts | sound |
| `terrain` | terrain.js | r3terrain |

**Slots:** `runSolids` (terrain.js sets it), `runWinGate` (ascent.js sets it).

**Globals of other files that my part reads:** `stageMods`, `heroes`, `arts`, `rarities`, `stages`, `account`, `pick`, `makeItem`, `randomShardHero`, `nextPage`, `storeItem`, `gainHeroXp`, `levelCap`, `learned`, `rankIndex`, `stageUnlocked`, `isUnlocked`, `buildHero`, `track`, `save`, `artInit`, `artTick`, `artOnHit`, `artOnKill`, `artOnDash`, `artSummary`, `W`, `H`, `scale`, `c`, `canvas`, `modal`, hud/hall functions.

**Other files that read or write my state:**
- ascent: `evFinish`, `evDefs`, `run.seen`, `run.slots`, `evBlessings`, `evRivals`, `runBosses`, `runLooks`, `runFig`, `hazards`, `drops`, `run.bossAt`, `run.sealed`, `runTune`, `jadeReward`, `end`.
- vows: `evRivals`, `evNearby`, `spawn`, `runTune`, `run.bossAt`.
- terrain: `runDrop`, `hazards`, `drops`, `runFx`, `runTune.loot`.
- artsx2: `hazards`.
- arts: `drops`.
- hall: `runPerilHp/Dmg`, `runBosses`.
- hud: `run.event`, `run.bossAt`, `jadeReward`, `end`.
- r3bosses, r3cine, r3tele, r3weather, r3core, r3fx, r3decals: `run.ev`, `boss`, `hazards`, `drops`, `evDefs`, `evRivals`, `run.gust` (view, read-only; grep found no writes).

---

## J. NUMBERS IN CODE

Counted by hand while reading, about 230 literals: masters and moves about 55, hazards and storms about 40, events about 70, drops and pick-ups about 35, bank about 25, misc about 5. All of them should go to tables.

**Masters**

| where | numbers |
|---|---|
| `runBosses` (table) | every 5 / 6 / 6.5 / 6 / 6.5 / 7, enrage .7 (stage 5 only) |
| master hp | base 2300 × `runMod.hp` × 1.5^n × `enemyHp`; floor at `T`, `14·D30`, cap `T·min(2, 1.5+.05n)`, × `bossHp`; ceil, min 1. Not × `diff.hp`, not ramped; dmg 24, r 36 |
| AI | chase speed 106 (or hero speed + 85 when `d > .47·min(W,H)`) × `runMod.speed`; charge every 3 s; dash for 0.45 s (charge > 2.55) at 520; cast only when .8 < charge < 2.4; first cast at `every·.6`; enrage when hp < 50%; slow wears off at 2× speed (decremented twice); stun and knockback ignored |
| summon | spawn angle 0; `nextStorm = time+1` |
| volley | wind .6; 7 shots at aim + i·.15 (i = −3..3); speed 300; dmg 12 × `bossDmg` |
| quake | wind .8; r from e.r to 560 at 360/s; hits once in a ±18 band if not invulnerable; dmg 18; shake .35 |
| blink | wind .9; lands 170 from the hero; 12 shards at i·π/6; speed 230; dmg 10 |
| whirl | wind 1; at the hero's spot at wind start; r 150, core 46, life 2.4, pull 130·(.4+.6(1−d/r)) capped at d, no pull while dashing; core dmg 8 every .5 s (first immediate); shake .2 |
| cross | wind 1.1; 4 rays at aim and 4 at aim+π/4 (delay .7); len 620; hit band w+10 = 40; life .3; dmg 18; shakes .3 / .12 |
| cavalry | wind 1.3; axis aim ±π/2; lanes [0 + 2 of (−2,−1,1,2)], 3 of them at peril ≥ 3; spacing 120; len hypot(W,H)+400; pack 4+floor(peril/3); back 36, side ±14; life (len+back)/speed + .5; drums at k ≥ .5 and ≥ .85 (shake .08); shake .25 |
| missile | life 2.4; hit radius 16; archer shot 310 speed, dmg 8 (14 elite) × `foeDmg`; archer reload 2.6, range 560 (fc) |

**Storms and gust**

| where | numbers |
|---|---|
| storm | life 1.35; r and n and every from `stageMods`; interval `every/(1+.04·peril)` × .7 in the last 60 s before the master, 3 s during the master fight, ÷ `runTune.storm` |
| storm patterns | ring: radius 110 at angles i/n·2π + time; with a master n−2 (min 3) plus one on the hero. Line: centre 60 ahead, spacing 120. Rain: lead .9·hero speed when moving, others at 60–300 radius; 8 with a master. Spiral: angle i·2.4 + time, radius 0 then 90+24i; 8 with a master |
| storm hit | `max(15, (.12+.01·peril)·max/diff.dmg)` × 2 if within 80 of the last hit and less than 20 s ago, × `foeDmg`; strips ordinary-hit grace (tests .32 dash window, 1e-4); sets `hitInv=−9` |
| gust | first at 20 s, every 28 s, lasts 5 s, 55 u/s, not while dashing, not during an event warning |

**Events**

| where | numbers |
|---|---|
| general | warning 3 s; slots [50,85,125,160] / [40,70,100,130,160] at peril ≥ 2 / [35,60,85,110,135,160] at peril ≥ 5; calm 6 s; no event within 15 s of `bossAt` |
| ambush | dur 12; size `min(45, 30+2p+round(t/20))`; 3 waves of round(size/3) (the last takes the rest), .35 s apart; kinds: guard if t > 60 and roll < .12, scout if roll < .32, else bandit; spread 70; done when ≤ 25% alive; +5 Jade; shake .5 |
| stampede | dur 10.5; 3 of 5 lanes (4 at peril ≥ 3); pack 5+floor(p/2); 3 volleys at fire, +3 s, +6 s; never resolves early; no reward |
| encircle | dur 12; R 360 shrinking 30/s to 90; n = min(22, 16+peril) wardens; warden ring speed ≥ 130; shattered +8 Jade; broke free (distance > R+60) +4 Jade |
| thief | dur 10; spot 300 away; foe hp 90 (scaled by time and diff), speed 180, dmg 0; flees at min(.9 × hero speed, 180), 60 when farther than 520; weave .9 |
| shrine | dur 18; spot 260 along the heading ±.8 rad; radius 95; hold 3 s; decays at .5×; 3 blessings |
| moon | dur 20; spawn interval ÷1.6; foe pace ×1.2 (not the boss); qi ×2; drop chances ×3 (not certain drops) |
| rival | dur 35; spot 340; foe hp 380, r 24, speed 124, dmg 18 (26 while dashing, unramped), qi 12; duel: chase 1.5 s first, aim when d < 480 for .75 s, dash .5 s at 780, rest .6 s, then chase 2.2 + random s |
| boons (table `evBoons`) | tiger ×1.15 dmg · crane +.12 haste · tortoise +30 max and full heal · dragon ×1.2 area · serpent +.08 crit, +.25 crit dmg · swallow +1 charge, ×1.1 speed · carp +.3 jadeFind · rabbit ×1.25 xpMul, +60 pickup · ox +10 armour, +1 regen · phoenix +1 life |

**Drops and pick-ups**

| where | numbers |
|---|---|
| drop tables | see `dropTables`: base × 1 / .9 / 1.2 / .8 / 2.5 / 2.5; elite, rival, thief lists |
| roll | luck `1+max(0, p.luck)`; `runTune.loot` scales gear/chest/shard/page; certain drops `min(1, k)`; spread 22, 60 for the thief |
| drop | qi folded at 380 drops; Jade value 3 by default; shard 60% for `chosen` |
| collect | pick radius 24; magnet 460 u/s inside `p.pickup` or when flagged; qi beyond 2100 deleted |
| pick-ups | page with no manual left → 5 Jade; stone `(1+floor(stage/2+peril/3))` ×2 with toad; bun heals 30; talisman `40+2·damage` to foes inside a W×H rectangle; vortex pulls qi, gear, shard, page, jade, stone; moon unique 10% heal 2 |
| chest | item tier(), min rarity 1; shards `1+floor(2r+peril/4)`; 60% `chosen`; page `.35·loot` |
| kill | +1 Jade when `kills%4===1` or the kind pays Jade; elite +6 Jade; qi × 2 under the Moon; mercy bun at T0, hp < 40%, once per 20 s |

**Bank**

| where | numbers |
|---|---|
| win | +40 Jade |
| boss loot | 2 items (3 at peril ≥ 3) at tier+1, min rarity 2 (3 at peril ≥ 6); shards 5+peril; stones 20+5·peril; 1 page |
| Renown | `kills + 50 (win) + 5·elites` |
| XP | `1.2·time + .3·kills + 150 (win)`, × (1+.1·peril) |
| Jade | × (1+.25·stage+.15·peril) × (1+jadeFind) × 1.4 toad × 1.1 elder |
| Tribulation unlock | while peril < 10 |

**Tribulation (peril n) changes:**
- foe hp ×1.4^n (`diff.hp`); damage taken ×1.22^n (`diff.dmg`);
- master hp ×1.5^n and its cap `1.5+.05n`;
- elite interval `max(24, 40−2n)`; spawn interval ÷(1+.05n); storm interval ÷(1+.04n);
- storm hit % `.12+.01n`; cavalry lanes (n ≥ 3) and pack (+floor(n/3)); stampede lanes (n ≥ 3) and pack (+floor(n/2));
- ambush size +2n; encircle count +n; event timeline (n ≥ 2, n ≥ 5);
- mercy bun only at n = 0; stone pick-up +floor(n/3); chest shards +floor(n/4);
- boss loot count (n ≥ 3), rarity (n ≥ 6), shards +n, stones +5n;
- Jade +.15n; XP +10%·n; gear `tier()` +n.

**Stage (`runMod`) changes:**
- foe hp (`diff.hp` and master base); foe speed (all foes and the master); damage (`diff.dmg`);
- storm every / n / r / pattern / look; ambient mix [guard, archer, scout]; archerAt; gust;
- wash and vig (view only).

---

## K. PROPOSED GDSCRIPT MODULES

| file | holds | est. lines | depends on |
|---|---|---|---|
| `data/masters.json`, `boss_moves.json` | `runBosses` + every move number above | – | – |
| `data/events.json`, `boons.json`, `drops.json`, `storms.json` | `evDefs` numbers, `evBoons`, `runBaseDrops` / `dropTables` (stored as base × multiplier), storm and gust numbers | – | – |
| `core/fight/fight_events.gd` | enum of event kinds (the 27 bus names + announce, toast, fx, shake) and the per-step event list | 120 | – |
| `core/fight/hazards.gd` | packed arrays per hazard field (type, x, y, vx, vy, r, life, max, dmg, a, n, len, w, delay, tick, flags); `step_hazards` in list order with keep/remove; `shoot`; `storm_hit`; storm patterns; gust | 400 | detmath, rng, hero, fight_events |
| `core/fight/masters.gd` | summon, master AI, `wind`/`cast`, the six moves, master hp, win gate hook | 330 | hazards, spawn (fc), events (`evFinish`), lanes |
| `core/fight/stage_events.gd` | timeline, `evTick`, the 7 events, lanes, volley, ambush wave, blessings, rival and thief AI | 560 | spawn / makeRoom / vanish (fc), rng, choice queue |
| `core/fight/drops.gd` | drop arrays, `roll_drops`, `drop`, collect + magnet, pick-ups, chest loot, boss loot, sweep | 380 | items (meta port), choice queue, hero |
| `core/fight/run_end.gd` | build the run summary (sealed numbers, loot, totals) | 120 | drops |
| `core/account/bank_run.gd` | action `bank_run(account, summary, ctx)` = `runBank` + `runTrack`, then the ascent / ranks / vows / saves / arts steps in bus order | 260 | meta port (`gainHeroXp`, `storeItem`, `learned`, `rankIndex`, `stageUnlocked`, `track`) |
| `view/hazard_view.gd`, `telegraph_view.gd`, `drop_view.gd`, `event_hud.gd`, `sound_cues.gd` | stand-in visuals from state + events; banner and pointer; sound map from sound.js `on(...)` | 600 | core read-only |

**Port order for this part:**

1. **Fight event list + hazards (missile, quake, whirl, fissure, storm without patterns).** Check: unit tests with numbers taken from Node (pull step, fissure hit geometry, storm hit with grace).
2. **Storm patterns + gust.** Check: a same-seed hash against JS at stage 0, 3, 4 and 5. Needs the JS fixes first: seeded stream, cosmetic split, W/H constant.
3. **Masters (6 moves).** Check: forced `bossAt=5` runs, hashed per second against JS, for each stage.
4. **Drops, pick-ups, magnet, chests.** Check: a JS-measured table of roll outcomes for a fixed draw sequence; the run hash.
5. **Events (all 7, forced by id).** Check: per-event hash runs and the timeline.
6. **End summary + `bank_run`.** Check: the same save + summary gives the same save. Fixtures recorded from JS `runBank` with `makeItem` stubbed to a seeded stream.
7. **View stand-ins.** Check by eye against telegraph shapes.

Then the statistical test with accept.cjs.

Steps 1, 4 and 6 can run in parallel; 3 and 5 need fc's spawn.

---

## L. ODDITIES (keep them; do not fix)

- Boss death and hero death in the same tick count as a victory (`tick`).
- A missile is used up on contact even during i-frames; `hurt` ignores it but the missile is gone (`runHazardKinds.missile`).
- The storm-hit floor of 15 is applied before `hurt` multiplies by `diff.dmg` and armour, so the real minimum grows with Tribulation and stage.
- Rival: `elite:true` is set after `spawn`, so there is no ×8 hp, no ×1.45 size, no `elite` event, and loot stays the `rival` table. The kill still counts as an elite (+1 elite, +6 Jade). The same applies to vow hunters and ascent echoes.
- Encircle with zero wardens placed (cap full) resolves at once as "shattered", +8 Jade.
- Stampede never resolves early and pays nothing. Its riders keep `ev='stampede'`, so they are never culled until their life ends.
- Event slots are used up even when no event can start (`time ≥ bossAt−15`).
- An elite blocked by an event warning fires as soon as the warning ends, because `nextElite` was not advanced. The gust does the same.
- `runDropCap` only limits qi; other drops have no cap.
- The master's slow wears off twice as fast (decremented twice). Intended per the comment.
- `blink` leaves `e.to` set; the 2D cast drawing falls to the else-branch.
- `runSummonBoss` keeps retrying each tick if the cap stops the master spawning; any event was already ended.
- Quake: an invulnerable hero is not marked as hit, so the front can still hit later while the hero stays inside the ±18 band.
- Sweep after a win calls pick-up functions that toast and float after the run ended.
- `account.best` and `totals.kills` include Ascent time and kills; Renown and XP use the sealed numbers (from map-run.md, confirmed by reading).
- `account.nextId` is used up by gear drops never picked up (`makeItem` at drop time; from map-run.md).

**Dead code, not to port:**
- `runAutoQuality` (no-op), `runAuto`, `runCourtFor`;
- the whole Classic 2D path (`draw` 2D branch, `runLooks`, `runTint`, `runWashed`, `runGlow`, `runDropArt`, `runDrawHazard`, `runDrawBossCast`, `ev*Draw*`, `evPointer` 2D);
- `runFxKind` / `runR3Painters` 2D fallbacks;
- `dropTables.master` (empty, never read because masters skip drops).

---

## M. NOT READ / NOT CHECKED

**Read and measured:**
- Read all of game.js (1839 lines).
- Read every `gameOn` listener body (ascent, vows, ranks, terrain, sound, music, saves, arts, hall, r3terrain).
- Read the meta.js helpers `gainHeroXp`, `nextPage`, `storeItem`, `randomShardHero`, `track`, `makeItem` (first lines only), `rankIndex`, `stageUnlocked`.
- Measured: `evDefs` key order, drop table values, master base hp, Tribulation factors, timelines, and the sort comparator counts (scripts in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/fight-world/: probe1.cjs, count.cjs).

**Not read:**
- `makeItem` beyond its first lines (its full draw count) and `rollRarity`;
- hud.js `hudDeal` / `hudResults` (the chest and level-up card deal is another reader's);
- ascent.js outside lines 95–400; vows.js outside 85–205; terrain.js outside the excerpts quoted;
- arts.js `artArsEnd`, `artXRun`;
- r3* files beyond grepping for writes to rule state (none found by that pattern; not proven).

**Not checked:**
- whether any arts.js code pushes hazards during `runHazards`;
- the exact current line numbers (other agents are editing);
- runtime behaviour: I ran no fight.