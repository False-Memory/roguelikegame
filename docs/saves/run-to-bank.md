**How a run becomes saved progress: read-only study of the run → account path (label map-run)**

The short answer: a run reads the account once at `start()`. It then holds almost all of its takings in `run`, `p` and the globals `time`, `kills`. It pays everything out in one place, game.js `end()` → `runBank()`, plus three listeners: ascent.js `'bank'`, and ranks.js and vows.js on `'end'`. It then calls `save()` once.

About half the pay-out can be recomputed from a small summary: Renown, hero XP, the Jade multiplier, the boss and Ascent rewards, records and bounty stats. The other half can only be bounded, not recomputed: every looted item, stone, shard and page, and most raw Jade. These are client-side `Math.random()` rolls (about 80 gameplay calls in 11 files).

There is no run seed. The simulation runs on a variable time step, and the viewport size changes gameplay. So a server cannot replay a run today.

I read the code; I did not run the game. Line numbers were re-checked just before writing. game.js and meta.js had small uncommitted edits by other agents, but none of them were in these functions.

---

### 1. What a run reads from the account at start

- **game.js `start()` (l.121)** calls **meta.js `buildHero(chosen)` (l.281)**. That folds `account.heroes[i]` (level, stars), the equipped gear (`gearTotals()` → `account.bag` and `account.equip`), the Meridian Chart (`treeTotals()` → `account.tree`) and the rank (`rankIndex()` → `account.fame`) into a new object `p`. This is a **copy**: the run's stats are fixed from then on.
- **`start()`** also sets `run.elder = rankIndex()>=6` (l.133), a fixed +10% Jade.
- **`'prestart'` listeners** read the account once and write the result into the run:
  - ranks.js l.97 applies `rankTable[k].run(p)` for every rank held: `runTune.jade/fame/heroXp/loot`, rerolls, startLevel, and so on.
  - vows.js l.95 builds `vowRun` from `account.vows.on`, `account.peril[stage]` (`vowSleeps`) and `rankPerk`, then multiplies `runTune`.
  - ascent.js l.226 records `rank0` and `open0`.
- **The run keeps reading the live account in these places.** All of them are read-only and nothing changes these fields during a run, so in practice they behave as start values:
  - arts.js `artOfferable` → `learned(id)` → `account.pages`
  - arts.js `artUnlocked` → `account.heroes[h].level/stars` and `account.arsenal.keep`
  - meta.js `nextPage()` → `account.pages` (plus pages found this run)
  - meta.js `randomShardHero()` → `isUnlocked` → `account.heroes[].recruited` and fame
  - ascent.js `ascOpen()`, `ascPerk()` → `rankPerk` → `account.fame`, read when the master falls and at rests
- **`stage` and `peril` are globals set by the lobby.** hall.js l.921-922 clamps `peril` to `account.peril[stage]`. **`start()` does not re-check `stageUnlocked(stage)` or the peril limit.** It only checks `isUnlocked(chosen)`.

### 2. What a run accumulates, and where

| Fact | Where it is held | Written by |
|---|---|---|
| time survived | global `time` | `tick()` l.1059 (`time+=dt`) |
| kills | global `kills` | `kill()` l.651 |
| raw Jade | `run.jade` | `kill()` l.652/656, `runPickups.jade` l.771, event finishes l.855/878/879, arts.js boon `pouch` l.453 |
| elites, events | `run.elites`, `run.events` | `kill()` l.656, `evFire()` l.1041 |
| items | `run.loot.items` (already-rolled item objects) | `runGainItem()` l.787, `runChestLoot()`, `runBossLoot()`, ascent `ascFloorClear()` l.218 |
| spirit stones | `run.loot.stones` | `runPickups.stone` l.772, boss loot, Ascent floors, boon `stone` |
| shards | `run.loot.shards[hero]` | `runPickups.shard`, `runChestLoot()` l.800, boss loot, Ascent |
| pages | `run.loot.pages{id:n}` | `runPickups.page` l.765, chest (35%), boss loot, every third Ascent floor |
| run level, arts | `p.level`, `p.weapons`, `p.awake`, `p.fused` | `runLevelUp()`, arts.js |
| Jade-find and luck changes | `p.jadeFind` (Golden Carp +0.3), `p.luck` | blessings, game.js l.958 |
| reward multipliers | `runTune.jade/fame/heroXp/loot` | ranks, vows (`'bossdown'` raises them to the win factors, vows.js l.124) |
| Ascent | `ascS.purse{jade,fame,xp}`, `ascS.n/cleared/descended/bonusJ/bonusF`; `run.sealed{kills,elites,jade,time,reward}` | ascent.js |
| damage per source | `run.dmg` | `hit()` (display only) |

**Account fields written during a run, before the end. None of these is saved before the end:**

- `account.nextId++` in meta.js `makeItem()` l.206. It runs for every gear drop **when it drops** (l.749), even if the item is never picked up.
- `account.seen[id]=true` via `markSeen()` (meta.js l.188), called from arts.js `artInit` l.366, `artGrant` l.380, `artForge` l.388 and `artCheckAwaken` l.398.
- `account.arsenal.keep` may be initialised by `artArsKeep()`.

Items, pages and totals are **not** stored at once; they bank at the end. Bounty stats are written only at the end (`runTrack`).

### 3. The exact end-of-run pay-out

`end(won,fell)` (game.js l.1087) sets `won = won || run.won`. It sets `state='over'` and `run.banked=true`, so banking happens only once. It then runs `runBank` → `'end'` listeners → `save()` → `hudResults`.

**game.js `runBank(won,r)` (l.1102), in this order:**

1. **If won:**
   - `run.jade+=40`, `account.wins++`, `account.totals.bosses++`.
   - **`runBossLoot()` (l.819).** Gives 2 items, or 3 when peril ≥3, each `makeItem(tier()+1, p.luck, peril>=6?3:2)` with `tier()=1+2·stage+peril`. Adds `shards[chosen] += 5+peril` and `stones += 20+5·peril`, plus one page from `nextPage()`. **Random:** item slot, rarity, affixes, base name and unique; `pick()` of the manual.
   - **`runSweepField()` (l.827).** Collects everything still lying on the ground. A chest gives `runChestLoot()`: one item at rarity ≥1, then `1+floor(rand·2+peril/4)` shards for `chosen` (60%) or `randomShardHero()`, then a page with chance 0.35·`runTune.loot`. **Random** in all of these. Jade, stone, shard and page drops on the ground use their pickup rules.
2. **Sealed facts:** `s = run.sealed || {kills, elites:run.elites, time}`. After the master falls in the Ascent, these are the frozen trial numbers.
3. **Renown:** `r.fame = round((s.kills + (won?50:0) + 5·s.elites) · runTune.fame)`, then `account.fame += r.fame`.
4. **Jade:** `jadeReward()` (l.59) gives `floor(J · (1+0.25·stage+0.15·peril) · (1+p.jadeFind) · (toad?1.4:1) · (elder?1.1:1) · runTune.jade)`, with `J = run.sealed ? run.sealed.jade : run.jade`. If `run.sealed.reward` is set (frozen at `ascGo`), that figure is used instead. Then `account.jade += r.jade`.
5. **Best time:** `account.best = max(best, floor(time))`. This uses the **whole** time, Ascent included.
6. **Hero XP:** `r.xp = floor((1.2·s.time + 0.3·s.kills + (won?150:0)) · (1+0.1·peril) · p.heroXpMul · runTune.heroXp)`. Then meta.js `gainHeroXp()` (l.156): `xpNeed(L)=50+35L`, cap `stars·10`, and XP past the cap is clamped.
7. **Tribulation record:** if `won && peril>=account.peril[stage] && peril<10`, then `account.peril[stage]=peril+1`.
8. **Items:** `storeItem()` (meta.js l.265) puts each item in the bag. If the bag is full (`bagCap` 60), it adds `salvageValue = [2,5,12,30,80][rarity]` stones instead.
9. **Stones:** `account.stones += l.stones`.
10. **Shards:** `account.heroes[i].shards += l.shards[i]`.
11. **Pages:** `account.pages[id] += n`. Manuals that reach 3 pages are reported in `r.learned`.
12. **Totals:** `totals.runs+1`, `totals.kills += kills` (**all** kills, Ascent included), `totals.elites += run.elites`, `totals.items += l.items.length`.
13. **Bounties:** `runTrack()` (l.1137) calls `track()` for kills, elites, seconds (`time`), items, level (`p.level`, kept as the best value), events, awakens, unions, and wins if won. These go into `account.daily.stats`. `daily()` deals a new day's bounties from the **client's local date** (meta.js l.322-336).
14. `gameEmit('bank',r,won)`.

**ascent.js `'bank'` (l.363), only if the player ascended (`ascS.on`):**

- Each cleared floor n added to the purse (`ascFloorClear` l.210):
  - `purse.jade += J0·(min(1.25, 0.5+0.05n) + bonusJ)`
  - `purse.fame += F0·(share + bonusF)`
  - `purse.xp += X0·share`
  - J0, F0 and X0 are the trial reward frozen at `ascGo` (`ascTrial()`). Each Jade Abacus or Chronicle Seal pick adds 0.05 to `bonusJ` or `bonusF` (at most 3 picks each).
- `kept = floor(purse · k)`, with `k = 1` if the player descended, otherwise `max(0.5, rankPerk fallKeep)` (0.5, or 0.6 from rank 24).
- Pays `account.jade`, `account.fame` and `gainHeroXp`.
- Records: `account.ascent.climbs++`, `floors += cleared`, `best[stage]`, `hero[chosen]`.
- Each floor also gave loot during play: one item (`tier()+min(8,floor(n/2))`, rarity ≥2, or ≥3 from floor 6), `2+floor(n/3)` shards, `10+2n` stones, and a page every third floor.

**`'end'` listeners, which run before `save()`, in script order:**

- **ranks.js l.104 `rankSettle()`:** one-time rank gifts and Echoes (Jade, stones, shards, and `rankGiveItem` → `makeItem`, which is **random**).
- **vows.js l.183:** if won, `account.vows.best[stage] = max(pts)` and `seals[id] = max(d)`.
- **saves.js l.36:** `account.sav.play += round(time)`.
- **arts.js `artArsEnd` (l.293):** adds new unlocks to `account.arsenal.fresh`.
- **meta.js `metaWrite` → `savOnWrite`:** `sav.n++`, `sav.at=Date.now()`, and `sav.id` from `Math.random` the first time.

**Every use of randomness in the pay-out itself:**

- `runBossLoot` (items, page pick)
- `runSweepField` → `runChestLoot` (item, shard count, shard hero, page chance and pick) and page pickups (`nextPage` → `pick`)
- `rankGiveItem`
- the `sav.id` lineage id

Everything earlier was rolled during play: drop rolls in `runRollDrops` l.740 and terrain.js `terRoll` l.236, item rolls at drop, shard hero at drop (l.750), and chest contents.

### 4. Quitting, closing the tab, dying

- **Dying:** `tick()` l.1075 calls `end(false,true)`, a loss. Everything collected banks: Renown, Jade, XP and all `run.loot`. A spare life is used first in `hurt()`.
- **Quitting from the pause menu:** the button "End run and bank rewards" calls `hudActions.end` → `end()` (hud.js l.290). This is **the same as dying**, and is a win only if the master already fell (`run.won`). A player can quit at any second and keep everything collected so far. Ending the run early is never worse than dying.
- **Closing the tab during a normal run:** there is **no** `pagehide` or `beforeunload` handler in game.js. Nothing is banked. localStorage keeps the last lobby save, and the in-memory `nextId` and `seen` changes are lost.
- **Closing the tab after the master fell:** ascent.js l.246 runs `end(true, ascS.on)` on `pagehide`. It banks a **win**: the trial, boss loot, the field sweep, and the purse at the fall rate.
- **Hiding the window:** `blur` pauses the run (game.js l.185).

### 5. The smallest "run summary" for recomputation

If the server issues the run and owns the account, it already knows: the hero build at start, stage, peril, active vows and points, rank perks, `runTune` at start, and `elder`. The client would only need to report these facts:

| Field | Type | Upper limit and how I got it |
|---|---|---|
| `runId` | string from the server | — |
| `hero`, `stage`, `peril` | int | checked against the account (`peril ≤ account.peril[stage] ≤ 10`) |
| `outcome` | `'lost' \| 'quit' \| 'won' \| 'ascFell' \| 'ascDescended'` | — |
| `time` | number, seconds | ≤ server wall-clock time between start and end. Pauses cannot be told apart from play, so the limit is loose. A trial has no timeout once the master arrives (180 s, or 150/120 with Burning Incense). Bots ran for at most 300 s. |
| `kills` | int | Limited by spawning. Ambient spawn interval: `max(.16,.85−.0045t)/(1+.05·peril)/(moon?1.6:1)/runTune.spawn`, two spawns per interval from 105 s (`runDirector` l.276). That gives 12.5/s at T0, 18.75/s at T10, 30/s under the Blood Moon, and up to about 45/s with the Moon on an Ascent floor (`spawn` ×1.5). Events add at most 45 (ambush), 22 (encirclement) or 120 (stampede at T10, (5+5)·4 lanes·3 volleys), with at most 6 event slots per trial. **Suggested limit: ≤ 20/s·time + 600 per trial, ≤ 45/s on Ascent floors.** Measured in balance/*.jsonl (694 bot runs): at most 9.83 kills/s and 2,649 kills per run. |
| `elites` | int | One per `max(24, 40−2·peril)/runTune.elites` s from 45 s until the master; ×3 with Twin Shadows II; plus 1 rival, Hunted rivals (one per 20 s after each falls, two at once at degree II), and Ascent guardians (≤6 per floor, +2 on echo floors from floor 9) with Ascent elites ×≤3. **About 40 per trial**; only loosely derived. |
| `events` | int | ≤ 6 per trial (`evTimeline`), plus 1 per Ascent floor. |
| `sealed` | `{kills, elites, time, jade}` | Same limits as above; must be ≤ the final values. |
| `jadeRaw` | int (`run.jade`, or `sealed.jade`) | Per kill at most 1 (l.652) plus a 3-Jade pouch at chance 0.01·(1+luck)·3. +6 and up to 6 more per elite, 32 per thief, events +5/+8/+4, the Jade Pouch boon +5 per level-up, terrain breaks 3 or 8 each, +40 for a win. **The number of terrain breaks was not derived.** Suggested check: ≤ 1.2·kills + 12·elites + 50·events + 5·level + 40. |
| `carps` | int 0..k | Golden Carp blessings (+0.3 Jade-find each). One shrine per trial; more on the Ascent once every event has been seen. |
| `level` | int | Run level. Measured maximum 52. Needs about 2.5·L² qi; **no hard bound derived.** |
| `awakens`, `unions` | int | ≤ number of weapon slots. |
| `ascent` | `{cleared, at, descended, abacus, seal}` | `cleared ≤ at`; picks ≤ 3 each; each floor takes ≥ 50 s plus the guardian, so `cleared ≤ time_after_seal/50`. |
| `loot` | `{items:[{tier,min}], stones, shards:[], pages:{}}` | See the next paragraph. |

**Jade multiplier ceiling, derived from the formula:** 3.75 (stage 5, T10) × 1.9 (jade-find cap 0.6 plus one carp) × 1.4 (Golden Toad) × 1.1 (Sect Elder) × 2.2 (vows at the 30-point cap, won) × 1.8 (Burning Incense II) × 1.05 × 1.10 (ranks 12 and 29) ≈ **×50**. Each extra carp adds about 0.3 to the 1.9.

**Per-pickup limits:**

- A stone pickup is `(1+floor(stage/2+peril/3))·(toad?2:1)` ≤ **12**.
- A chest gives ≤ 5 shards.
- The boss gives ≤ 15 shards and ≤ 70 stones.
- Measured maxima per run: 1,354 stones, 20 items, 10,690 reward Jade (about 44/s).

**What a summary cannot recompute today, and why:**

- **Every item.** Rarity, slot, affixes, name and unique are rolled in the client at the moment of the drop (`makeItem`, meta.js l.199) and carried as finished objects. A server can only check the counts and tiers against odds. The fix is for the client to report only "N gear drops at tier T, minimum rarity m" and for the server to roll the items.
- **Stones, shards, pages and most raw Jade.** Each comes from independent random drop rolls per kill (`runRollDrops`), whether the player walked over the drop, Blood Moon timing, and luck. A server can only apply a binomial upper limit from kills by enemy kind.
  - To recompute them, the summary would have to carry kills per loot table, per stone pickup and so on, and the server would do the rolling.
  - That changes the game: today a drop that is not picked up is lost, unless the run was won.
- **`runSweepField` and `runChestLoot` at the end** depend on what is lying on the field, which is client state.
- **Which manual a page goes to** (`nextPage` → `pick`). This is easy to move to the server.
- **Daily bounties** depend on the client's local date (`today()`).

**What the server can compute exactly from the summary plus the account:**

- Renown
- hero XP and levels
- the Jade multiplier
- the Ascent purse
- peril, wins, bosses, best, totals, vow records, Ascent records
- rank gifts (if the server rolls the gift items)
- boss loot (if the server rolls it)

**Two quirks to settle before writing a server formula:**

- `best` and `totals.kills` include Ascent time and kills, while Renown and XP use the sealed trial numbers.
- `account.nextId` is used up by drops that were never collected.

### 6. Seed, determinism, replay

- **There is no run seed.**
  - The only seed is terrain.js `ter.seed` (l.130), and it is itself `Math.random()`, made for the terrain layout only.
  - meta.js `daily()` has a date-seeded generator, but only for dealing bounties.
- **Gameplay calls `Math.random`** about 80 times across 11 non-r3 files (data.js `pick` among them), for: spawns, enemy kinds, crits (`hit` l.632), drops, items, art choices (`artChoices` l.466), events, blessings, Ascent gifts and guardians, vows, and terrain steering (`e.seed`, used in terrain.js l.302). The 3D r3*.js files also use `Math.random`; in the ones I checked it was only for effects.
- **The time step is not fixed.** `runFrame` (l.1734) takes the real elapsed time, clamps it to 0.06 s, and calls `tick()` in steps of at most 1/60 s with a fractional remainder. The step sizes depend on display refresh and on `r3PaceGate` frame pacing (r3core.js l.557).
- **The viewport size changes gameplay.** `W` and `H` (land.js `resize`) set:
  - spawn distance (`spawn` l.234)
  - rider AI (l.385)
  - culling of far foes (l.451)
  - the Thunder Talisman's reach (l.783)
  - stampede lane length (l.994)
  - which foes arts.js counts as on screen (l.1589)
- **So the simulation is not deterministic, and a server cannot replay a run today.** Replay would need all of the following:
  1. a seeded random generator for gameplay, separate from a visual one, replacing every gameplay `Math.random` and `pick`;
  2. a fixed 1/60 s step with an accumulator;
  3. a fixed logical viewport for gameplay;
  4. a log of inputs per tick: move vector, dash, choice index, reroll, banish, Ascent buttons, pause and quit;
  5. a headless simulation separated from the DOM and HUD (`toast`, `announce`, `hudChoices`, `hudOpen`);
  6. identical floating point between client and server. `Math.sin`, `cos`, `pow`, `hypot` and `atan2` are implementation-approximated in JavaScript, so a Firefox or Safari client may drift from a V8 server. Same-engine replay is likely, but not guaranteed.

  I did not measure what a 3-5 minute replay with up to 220 foes would cost on a server.

The cheaper path matches the owner's "not always online yet": the server owns the pay-out and the item rolls. The client sends the summary above, and the server checks it against the rate limits. A save kept in the browser can still be edited, and a key shipped in the client does not stop that.

**Not checked:** I did not run any of this in the game. I did not check how drop odds stack with every luck source (they multiply), the exact qi per kill, or the number of terrain breaks per minute.

Files: C:/Users/Daniel Tian/.t3/projects/roguelikegame/game.js, meta.js, ascent.js, vows.js, ranks.js, arts.js, saves.js, terrain.js, hud.js, hall.js; bot data in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/balance/*.jsonl.