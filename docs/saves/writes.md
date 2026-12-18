Every write to the persistent `account` is listed below: 47 rows in all. I read every .js file at the root of the game folder; vendor/ is excluded. The r3*.js files, hud.js, sound.js, music.js, terrain.js, land.js, peaks.js and figures.js never write to `account`. hud.js only reads `account.pages` and `account.heroes` for the results screen.

**Main findings for the server plan**
1. **The client decides what a run is worth.** game.js `runBank` (via `end()`) adds fame, jade, xp, items, stones, shards, pages and totals from whatever the run's own numbers say (`kills`, `time`, `run.jade`, `run.loot`). It checks nothing. Items are rolled during the run with `Math.random`. The pause button "End run and bank rewards" (hud.js:290) and `pagehide` during an Ascent climb (ascent.js:246) both bank a run. This is the hardest part to move to a server.
2. **Lobby actions are already shaped like server actions.** Ascend, recruit, enhance, salvage, equip, buy node, respec and claim bounty each sit in one function in meta.js or tree.js. Each checks first, then changes, then calls `save()`. Two of them use `Math.random` (bounty shards hero, bonus item), and bounties depend on the local clock (`today()`). A server would have to own both.
3. **Some page-load and render code changes the account.** These are migration, rank gifts paid at load (which can roll a random item), daily rollover from inside the lobby badge code, and `hallHeroArts` saving during a render.

Line numbers were read on 17 December, just before writing. Other agents are editing, so each row also names the function.

## 1. Every write site

Columns: # · file:line function · fields changed · trigger · checked first? · random/clock · saves itself? · kind (P = real progress, D = display flag or preference, F = fix-up or migration, B = bookkeeping)

**meta.js**
1. meta.js:97-113 `metaRestore` · the whole account is rebuilt; `jade+=refund`, `refund`, `delete ranks`, clamps, drops unknown items and uniques · page load (`metaLoad`), file or code import (`savCheck`), undo read (`savUndoRead`) · validates field by field · none · no (returns a new object) · F
2. meta.js:133 `metaLoad` · writes the restored account once when the old `ranks` field is present · page load · none · none · yes (`metaWrite`) · F
3. meta.js:34 `metaExtOne` (from `metaExt` and `metaExtAll`) · `account.arsenal`, `.renown`, `.vows`, `.ascent`, `.sav` are created or cleaned · page load, when each feature file loads · `clean()` · none · no · F
4. meta.js:158-160 `gainHeroXp` · `heroes[i].xp`, `.level` · called by #5, #18, #31 · cap only · none · no · P
5. meta.js:168-169 `ascend` · `heroes[i].shards`, `.stars`, `account.jade`, xp clamp (via #4) · lobby click (hall.js:228 `hallAscend`) · yes (stars<5, shards, jade) · none · yes · P
6. meta.js:174 `recruit` · `heroes[i].shards`, `.recruited` · lobby click (hall.js:220 `hallRecruit`) · yes · none · yes · P
7. meta.js:188 `markSeen` · `account.seen[id]` · called from arts.js: 366 `artInit` (run start), 380 `artGrant` (level-up pick and starting arts), 388 `artForge` (union mid-run), 398 `artCheckAwaken` (mid-run) · no · none · no (saved at `end()`) · D (only the codex in hall.js reads `seen`)
8. meta.js:206 `makeItem` · `account.nextId++` · mid-run game.js:749 `runDrop`, :799 `runChestLoot`, :821 `runBossLoot` (inside `runBank`), ascent.js:218 `ascFloorClear`; also ranks.js:70, meta.js:365 · no · Math.random, pick, rollRarity · no · B (item ids are handed out on the client, mid-run)
9. meta.js:247 `enhance` · `stones`, `jade`, `it.spent`, `it.plus` · lobby click (hall.js:935 `hallActs.enhance`) · yes (plus<10, stones, jade) · none · yes · P
10. meta.js:248 `enhance`→`track('forge')` · `daily.stats.forge`, and may replace `daily` (see #15) · same as #9 · no · clock · yes · P
11. meta.js:254-255 `salvage` · `account.bag` (filter-reassign), `stones` · lobby click: hall.js:429 `hallSalvage`, hall.js:440 `hallBulkSalvage` (one `save()` per item) · yes (in bag, not worn, not locked) · none · yes · P
12. meta.js:261 `equip` · `account.equip[slot]` (on or off) · lobby click (hall.js:934) · in bag only · none · yes · P (loadout: `buildHero` reads it)
13. meta.js:266 `storeItem` (bag full) · `stones += salvageValue` · called by #19, #26, #37 · capacity · none · no · P
14. meta.js:267-268 `storeItem` · `it.fresh=true`, `bag.push` · same callers · capacity · none · no · P (the `fresh` flag is D)
15. meta.js:336 `daily` · `account.daily` replaced on a new day · called by `track`, `bountyProgress`, `claimBonus`, hall.js:196 `hallBadges` (every lobby render), hall.js:811 bounty page, hall.js:835 `hallClaim` · no · clock (`today()`), list seeded from the date · no · F/P (rollover)
16. meta.js:343 `track` · `daily.stats[stat]` · game.js:1141 `runTrack` (bank), #10 · no · clock (via `daily`) · no · P
17. meta.js:354-356 `claimBounty` · `b.claimed`, `jade`, `stones`, `heroes[r].shards` · lobby click (hall.js:835 `hallClaim`) · yes (not claimed, goal reached) · Math.random (`randomShardHero`), clock · yes · P
18. meta.js:364-366 `claimBonus` · `daily.bonus`, `nextId`, bag or stones (via #8 and #13/#14), `heroes[r].shards+=5` · lobby click (hall.js:842 `hallClaimBonus`) · yes (all three claimed, not yet paid) · Math.random (item and hero), clock · yes · P

**tree.js**
19. tree.js:175-176 `treeBuy` · `jade`, `account.tree` (rewritten; ids the chart no longer knows are dropped) · lobby click (hall.js:545 `hallTreeBuy`) · yes (node open, jade) · none · yes · P
20. tree.js:187 `treeRespec` · `jade += treeSpent()`, `tree=[]` · lobby dialog (hall.js:555 `hallRespec`) · no (refund is computed) · none · yes · P

**game.js `runBank` (inside `end()`, which calls `save()` at game.js:1099 after `'end'`)**
21. game.js:1104 · `wins++`, `totals.bosses++` · run end, won · none · none · end saves · P
22. game.js:1109 · `fame += r.fame` (from kills, elites, runTune) · run end · none · none · end saves · P
23. game.js:1110 · `jade += jadeReward()` · run end · none · none · end saves · P
24. game.js:1111 · `best = max(best, time)` · run end · none · none · end saves · P (record)
25. game.js:1114 · hero xp and level via #4 · run end · none · none · end saves · P
26. game.js:1116 · `peril[stage]=peril+1` · run end, won at the highest tribulation reached · weak (won and peril≥current) · none · end saves · P (unlock)
27. game.js:1119 · bag and stones via `storeItem`, for every `run.loot.items` · run end · bag capacity only · items rolled earlier (Math.random) · end saves · P
28. game.js:1121 · `stones += l.stones` · run end · none · none · end saves · P
29. game.js:1122 · `heroes[i].shards += l.shards[i]`, for all heroes · run end · none · none · end saves · P
30. game.js:1125 · `pages[id] += n` · run end · none · pages picked mid-run with random `nextPage` · end saves · P
31. game.js:1129 · `totals.runs/kills/elites/items` · run end · none · none · end saves · P (records)
32. game.js:1141 `runTrack`→`track` × 8–9 stats · run end · none · clock · end saves · P (bounties)
   - Run end is triggered from game.js:1073 (win), :1075 (death), hud.js:290 (pause "End run and bank rewards"), ascent.js:345 `ascFinish`, ascent.js:246 `pagehide` during a climb.

**`'bank'` and `'end'` listeners on the same run end**
33. ascent.js:366 `gameOn('bank')` · `jade`, `fame`, hero xp (#4) from the climb purse · run end during an Ascent · none · none · end saves · P
34. ascent.js:371-373 same listener · `ascent.climbs`, `.floors`, `.best[stage]`, `.hero[chosen]` · same · none · none · end saves · P (records)
35. ascent.js:25 `ascRec` · creates `account.ascent` if missing · lazy, any read · no · none · no · F
36. vows.js:189-190 `gameOn('end')` · `vows.best[stage]`, `vows.seals[id]` · run end, won · weak (only if higher) · none · end saves · P (records)
37. ranks.js:74-88 `rankSettle` · `renown.paid`, `renown.echo`, jade and stones for Echoes; calls each `rankTable[k].once()`, which uses `rankGiveJade` (60), `rankGiveStones` (61), `rankGiveShards` (64), `rankGiveItem` (70: `makeItem`+`storeItem`) · page load (ranks.js:113), run end (ranks.js:104), each lobby (ranks.js:115) · works as a ledger: it pays only what fame says is owed · Math.random (gift items) · yes, if anything was paid · P
38. saves.js:36 `gameOn('end')` · `sav.play += time` · run end · none · none · end saves · B
39. arts.js:293-299 `artArsEnd` (registered on load, arts.js:335) → `artArsFresh` · `arsenal.fresh` push and splice · run end · none · none · end saves · D

**arts.js**
40. arts.js:231-235 `artArsKeep` · creates `account.arsenal`; sets `keep` to the 12 old arts when `keep` is null **and localStorage holds a save** · page load (arts.js:241), and lazily from `artUnlocked` (mid-run offers, hall rendering) · no · none · no · F (this decision reads browser storage, not the save itself)
41. arts.js:288-290 `artArsFresh` · `arsenal.fresh` · called by #39 and hall.js:231 · no · none · no · D

**hall.js and vows.js (lobby)**
42. hall.js:231 `hallAscend` · `arsenal.fresh` (#41), then a second `save()` · after #5 · none · none · yes · D
43. hall.js:422 `hallOpenItem` · `it.fresh=false` · opening an item in the lobby · none · none · yes · D
44. hall.js:730 `hallHeroArts` · `arsenal.fresh` filtered · during a **render** of the hero page · none · none · yes · D
45. hall.js:932 `hallActs.seenAll` · `fresh=false` on every bag item · lobby click · none · none · yes · D
46. hall.js:936 `hallActs.lock` · `it.locked` toggled · lobby click · none · none · yes · D (but it does block `salvage`)
47. hall.js:1066 `hallRefundNotice` · `refund=0` · each lobby show (`hallShow`) · `refund>0` · none · yes · D
48. vows.js:273 `hallActs.vowStep` · `vows.on[id]` set or deleted · lobby click · yes when raising (set, cap, allowed) · none · yes · D (a pre-run setting that does change rewards)
49. vows.js:276 `hallActs.vowClear` · `vows.on={}` · lobby click · none · none · yes · D

**saves.js**
50. saves.js:32-33 `savOnWrite` · `sav.id` (Math.random, once), `sav.n++`, `sav.at=Date.now()` · every `save()` · none · random + clock · it is part of saving · B
51. saves.js:232 and :235 `savApply`, :265 `savUndo` · replaces the whole `account` (and localStorage), then reloads · Save page: load from file or code, Undo · `savCheck` (through `metaRestore`), refused during a run (`savBusy`) · Date.now (undo stamp) · writes localStorage directly · F

**Not persisted (checked):** `chosen`, `stage` and `peril` are module variables (game.js:8, hall.js:114, hall.js:921-922); none of them is on `account`. Graphics, sound and Save-page settings use their own keys (r3core.js:104, sound.js:17, saves.js:24).

## 2. Proposed player actions

Each name is a candidate for a server request. The count is the sites behind it.

| Action | Sites | Notes for a server |
|---|---|---|
| **bank a finished run** | 21–34, 36, 38, 39 (17 rows), plus mid-run #7 ×4 callers and #8 ×4 callers | Today the client sends the result. A server would need a run start that issues a seed and a ticket, plus limits on kills, time and loot. Item rolls, item ids (`nextId`), page picks and shard drops all happen on the client mid-run. |
| **settle rank gifts and Echoes** | 37 (+ `rankGive*` ×4) | Derived from fame; a ledger (`renown.paid`/`echo`). On a server this becomes a side effect of the two actions that add fame (bank run, bank ascent), not a player request. |
| **ascend hero** | 5, 4 (clamp), 42 | Checked; no randomness. |
| **recruit hero** | 6 | Checked. |
| **enhance item** | 9, 10 | Checked; also adds to the daily `forge` stat. |
| **salvage items** (one or bulk) | 11 | Checked; bulk = N saves. Better as one request with a list of ids. |
| **equip / unequip item** | 12 | Checks bag membership. |
| **lock / unlock item** | 46 | Preference, but it gates salvage. |
| **buy meridian node** | 19 | Checked. |
| **reset meridian chart** | 20 | Refunds only nodes the chart still knows. |
| **claim bounty** | 17 (+15) | Random hero for shards; local clock. |
| **claim all-bounties bonus** | 18 (+8, 13/14, 15) | Random item and hero; local clock. |
| **set / clear vows** | 48, 49 | Pre-run setting that changes rewards; must be checked again at run start. |
| **acknowledge "New" marks** | 43, 44, 45, 41/42, 47 | Display flags only. They could stay on the client or be one "seen" request. |
| **load save / undo load** | 51 | On a server this becomes "import a legacy save", done once. |

**Writes that fit no action:**
- **Page-load migration and fix-ups:** #1 `metaRestore`, #2 `metaLoad` write-back, #3 `metaExtOne`, #35 `ascRec`, #40 `artArsKeep`.
- **Clock-driven rollover:** #15 `daily()`. It is reached from the lobby badge render (`hallBadges`) without a save.
- **Bookkeeping:** #50 `savOnWrite` stamp, #38 play time, #8 `nextId`.
- **Codex:** #7 `markSeen`.

## 3. Answers

**Which rule files touch DOM, canvas, window or three.js at load?** I checked this by loading each file into a bare Node vm with no `document` and no `window`; the script is `online/map-writes/vmload.cjs`.

- **Load with nothing but localStorage:** data.js, figures.js, tree.js, meta.js, arts.js, artsx0–4.js.
  - data.js defines `$` with `document.querySelector`, but only calls it later.
  - figures.js `new Image()` is inside a function.
  - arts.js `addEventListener('load')` is guarded by `typeof`.
  - With a trap `document` and `window`, the only thing touched during load was `addEventListener:load`. The account came out with 7 heroes and every field.
- **Need small stubs:**
  - ranks.js and vows.js fail with `gameOn is not defined` (from game.js). They load once `gameOn`, `hudExt`, `hallExt` and `hallActs` are stubbed. ranks.js also calls `rankSettle(0)` and `save()` at load; DOM is touched only in its lobby listener.
  - ascent.js also needs `hudGrace` and `hudActions`, plus `window.addEventListener` (pagehide, keydown at load).
  - With those stubs all three load (`vmload2.cjs`). Headless calls to `ascend`, `treeBuy`, `makeItem`, `storeItem`, `enhance`, `track`, `daily` and `claimBounty` worked, and `save()` wrote 1,230 bytes to the stub localStorage.
- **Cannot load in Node:**
  - game.js reads the canvas at load (`canvas.addEventListener` at :187 and window listeners at :177-185). Banking (`runBank`, `jadeReward`, `runBossLoot`) lives there and reads run globals (`run`, `p`, `kills`, `time`, `runTune`).
  - hall.js, hud.js, saves.js and the r3*.js files are UI or three.js.
- **Not pure even though they load:** meta.js uses localStorage (`metaLoad`, `metaWrite`), and arts.js reads localStorage in `artArsKeep`.

**How the existing suites load the game:**
- progression/selftest.cjs loads data.js, tree.js and meta.js in a Node vm with a stub `localStorage` and `document`. I ran it: "ALL 2990 CHECKS PASSED".
- arsenal/harness.cjs loads arts.js in a vm with stubs.
- The save suite saves/test.cjs uses Playwright and headless Edge on the real `index.html` over `file://`.

So the rules for every lobby action can be run in Node today. Banking a run cannot, until `runBank` is moved out of game.js.

**Other things found that matter for backward compatibility and for a server:**
- `treeBuy` rewrites `account.tree` without the ids the chart no longer knows. `treeRespec` refunds only known nodes. If an update removes a node, its Jade is lost.
- `metaRestore` drops items whose slot is unknown and removes unique ids that are not in `uniques`.
- `artArsKeep` decides "this is a pre-wave-8 save" from whether localStorage has a save, not from the save. A server, or a file loaded into a browser that refuses storage, would get a different result.
- Bounties depend on the local date: changing the PC clock gives new contracts.
- Saves are not versioned. Old shapes are detected by shape (`'ranks' in old`, `keep===null`).

**What I did not check:** I did not run the game in a browser, and I did not run `test.cjs` or the old-save files. I did not trace into `runSweepField` or `runGainItem` beyond the fact that they write `run.loot`, not `account`. I did not search vendor/. All line numbers come from one read and may have moved.

Scratch scripts are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/online/map-writes/`:
- vmload.cjs
- vmload2.cjs