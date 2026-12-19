# Account inventory: meta.js, tree.js, ranks.js, data.js and the rules half of saves.js

**What this part is:** the persistent account. That covers the save's shape, how it is cleaned and migrated, and how it is stored and held, plus hero levels and stars, gear, bounties, the Meridian Chart and the Renown ranks. It also includes `buildHero`, the single function that turns the account into the stats a hero brings into a run, and the Save page's file and code formats.

**Size (read, approximate):** 1,675 lines in total, measured with `wc`. About 1,100 are rules or data: data.js 188, tree.js about 190, meta.js about 425, ranks.js about 95, saves.js about 200. About 575 are page code: saves.js about 480 (UI, file pickers, IndexedDB, storage events), ranks.js about 70 (HTML), meta.js about 20 (`fmtStat`, `power` text). Nothing here draws in 3D.

**Most likely to go wrong:** JavaScript-era saves stop round-tripping exactly. Three things cause it, all listed in G:
- Godot's JSON reads every number as a float.
- Godot's `JSON.stringify` sorts keys by default, while JavaScript keeps insertion order. That order comes from `Object.assign` in `metaRestore`/`metaItem`.
- Gear rolls and ids happen inside the fight: `makeItem` draws from the random stream and increments `account.nextId` during a run. A port that keeps `nextId` out of the fight, or rolls items on another stream, cannot give the same save.

---

## A. WHAT THIS PART DOES

The account is one JSON object kept under `mistbound.survival.v1`.
- **meta.js** loads it, upgrades it by version (`metaUp`/`metaSteps`) and cleans every field (`metaRestore`, plus a cleaner per feature via `metaExt`). It writes the save through one gate (`metaWrite`), which refuses while a hold is raised (`newer`, `broken`, `stale`). It also holds every lobby rule: levels and stars, recruiting, gear rolls, enhancing, salvaging, equipping, daily bounties dealt from the date, and `buildHero`, which folds base, level, stars, gear, chart and talents into the run's `p` object.
- **tree.js** builds the 79-node Meridian Chart and sums what the owned nodes give.
- **ranks.js** holds the 30 Renown ranks: perks applied at run start, one-time gifts, and Echoes past 1,000,000.
- **data.js** holds the static tables.
- **saves.js** stamps each save (`sav`), compares two saves, and exports or imports the save file and the save code under strict checks (`savCheck`).

---

## B. STATE

### B1. The account (`account`, meta.js; lives for: account; RULE)

Top-level key order of a fresh account (measured, `metaFresh`):
`v, jade, best, fame, wins, stones, heroes, bag, equip, pages, nextId, peril, daily, totals, tree, seen, refund, arsenal, renown, vows, ascent, sav`.

`sav` is added only when saves.js is loaded; the Node harness leaves it out.

| Field | Shape and type | Default | Bounds and cleaning (`metaRestore` or ext `clean`) | Written by | Read by |
|---|---|---|---|---|---|
| v | whole number | 1 (`metaV`) | `metaVer`: a non-negative integer, otherwise 0. Never lowered (`max(metaV, old)`) | metaUp, metaRestore | metaLoad, metaHoldChanged, savCheck |
| jade | whole ≥0 | 0 | `metaInt` (floor, clamp 0..2^53-1, fallback 0); `+refund` for an old `ranks` field | ascend, enhance, treeBuy/Respec, claimBounty, rankGive*, rankSettle echo, game.js runBank, ascent.js bank | hall, savSummary, savEmpty |
| best | whole ≥0 (seconds) | 0 | metaInt | runBank `max(best, floor(time))` | hall records |
| fame (Renown) | whole ≥0 | 0 | metaInt | runBank, ascent.js bank | rankIndex, everything gated by rank |
| wins | whole ≥0 | 0 | metaInt | runBank | hall |
| stones | whole ≥0 | 0 | metaInt | enhance, salvage, storeItem (bag full), claimBounty, rankGiveStones, echo, runBank | hall |
| heroes | positional list, index = data.js `heroes` order; entries `{level, xp, stars, shards, recruited}` plus any unknown sub-fields kept | 7 × `{level:1, xp:0, stars:1, shards:0, recruited:false}` | `metaHero`: stars 1..5 (fallback 1); level 1..stars×10; xp, shards whole ≥0 (xp has no cap at load); recruited `!!`. Records past the roster are kept (`concat`) | gainHeroXp, ascend, recruit, claimBounty/Bonus, rankGiveShards, runBank shards | everywhere |
| bag | list of items (B2), at most `bagCap` = 60 (enforced only by `storeItem`) | [] | `metaBag`: items through `metaItem`; unreadable ones dropped; id 0 or duplicate gets `next++` | storeItem, salvage (reassigns the list), hall lock/fresh | hall, gearTotals |
| equip | keyed `{charm, robe, boots, pendant}` → item id (whole) or 0 | all 0 | keeps an id only if a bag item has that id **and** that slot; unknown slots dropped | equip | gearTotals, isEquipped |
| pages | keyed `{artId: count}`; **fractions allowed** | {} | `metaCounts`: keeps finite numbers ≥0; keys not checked | runBank | learned, nextPage, hall codex |
| nextId | whole ≥1 | 1 | `max(metaInt(saved, 1, 1), 1 + highest item id)` | makeItem (`nextId++`, **mid-run too**) | makeItem |
| peril | positional list, length = `stages.length` (6), whole 0..10 | [0×6] | `metaInt(old.peril[i], 0, 0, 10)`; extra entries **cut** | runBank (won at the highest tribulation reached) | stageUnlocked, rankGiveItem, game.js tier |
| daily | null, or `{day: string, list: [{type, goal, claimed}], stats: {stat: number}, bonus: bool}` | null | `metaDaily`: null unless `day` is a string and every entry has a known type and goal > 0. **goal kept raw, not floored**. stats via metaCounts (fractions kept, e.g. `seconds`) | daily() rollover, track, claimBounty, claimBonus | hall bounties, hallBadges |
| totals | keyed `{runs, kills, elites, items, bosses}` plus any extra non-negative number key | all 0 | `Object.assign(fresh.totals, metaCounts(old))`: fresh keys come first, then the save's extras | runBank | savEmpty, savCompare, hall |
| tree | list of strings (node ids like `blade_t3`), in purchase order | [] | strings only, de-duplicated (`new Set`, first copy kept); **not checked against the chart** | treeBuy (rewrites it and drops unknown ids), treeRespec | treeOwned |
| seen | keyed `{id: true}` (art ids, `fus:`, `awk:`) | {} | keeps truthy values as `true` | markSeen (arts.js, mid-run) | hall codex |
| refund | whole ≥0 | 0 | `metaInt(old.refund)` + refund of an old `ranks` field | metaRestore; hall `hallRefundNotice` sets 0 | hall |
| ranks (old, v1/v2) | list of 4 or 7 whole numbers | (gone) | **deleted**; turned into jade via `metaRankRefund` | metaRestore | — |
| arsenal (arts.js ext) | `{v:1, keep: [string] or null, fresh: [string]}` | metaFresh gives keep `[]`. The arts.js ext `fresh()` gives keep `null` | `artArsIds`: unique strings, at most 64; keep may stay null. The 0→1 step fills keep with 12 ids when keep is not a list | metaSteps[0], artArsKeep, artArsFresh, hall | arts unlock rules |
| renown (ranks.js ext) | `{paid: whole, echo: whole}` | {paid:6, echo:0} | paid `metaInt(…, 6, 6, realms.length-1 = 29)`; echo ≥0. rankSettle also lowers them | rankSettle | rankSettle |
| vows (vows.js ext) | `{on: {id: degree}, best: [6 × whole 0..60], seals: {id: degree}}` | {on:{}, best:[0×6], seals:{}} | known vow ids only; degree 1..pts.length; `vowTrim(on, 30)`; best always exactly 6 | vows.js | vows.js |
| ascent (ascent.js ext) | `{best: [whole 0..9999] × max(6, stages.length), hero: [whole 0..9999] × heroes.length, climbs, floors}` | zeros | per-index metaInt | ascent.js bank | ascent.js, hall |
| sav (saves.js ext) | `{id: string /^[a-z0-9]{1,24}$/ or '', n, at (ms epoch), play (seconds): whole ≥0}` | {id:'', n:0, at:0, play:0} | as stated | savOnWrite (every write), saves.js 'end' (play) | savCompare, Save page |
| unknown top-level keys | any shape | — | **passed through untouched**. Measured: `guild` in future.json survives | — | — |

### B2. An item (in `bag`)

Key order from `makeItem`: `id, slot, rarity, tier, plus, spent, affixes, name[, unique]`, then `fresh` (storeItem), then `locked` (the first lock click). `metaItem` appends `locked` and `fresh` when missing. Measured: a restored item reads `…name, fresh, locked`.

| Field | Type | Cleaning |
|---|---|---|
| id | whole | metaInt; 0 or duplicate renumbered by metaBag |
| slot | 'charm', 'robe', 'boots' or 'pendant' | unknown slot → **whole item dropped** |
| rarity | whole 0..4 | metaInt(…, 0, 0, 4) |
| tier | whole 1..99 | metaInt(…, 1, 1, 99). The fight can create tiers above 99; only load clamps them |
| plus | whole 0..10 | metaInt |
| spent | whole ≥0 (stones spent enhancing) | metaInt |
| affixes | positional list of `[statKey, factor]`; factor is a **fraction** with 2 decimals at roll time | key must be in STATS with `roll`; factor finite, clamped 0.1..2. Count and duplicates not checked |
| name | string | non-empty string, otherwise `slot.bases[0]` |
| unique | string id (rarity-4 legendaries) | deleted if not in `uniques[slot]` |
| locked, fresh | bool | `!!` |
| other keys | any | kept |

### B3. Module state (non-account)

| Name | File | Shape | Writes | Reads | Lives | Kind |
|---|---|---|---|---|---|---|
| saveKey | meta | 'mistbound.survival.v1' | — | saves, arts | page | RULE (IO) |
| metaExts | meta | list of `{key, fresh(), clean(raw)}`, in registration order: arsenal, renown, vows, ascent, sav | metaExt | metaExtAll | page | RULE |
| metaExtFails | meta | whole counter | metaExtOne | metaLoad, savCheck | page | RULE |
| persistent | meta | bool (storage works) | metaStore.get, metaWrite | saves.js | page | RULE/IO |
| metaLast | meta | string or null: the exact text last read or written | metaLoad, metaStore.set, savHoldKeep | metaWrite, saves.js | page | RULE/IO |
| metaHold | meta | '', 'newer', 'broken' or 'stale' (the first one raised stays) | metaHoldSet, metaHoldChanged, savHoldKeep | metaWrite, saves.js | page | RULE |
| metaHoldV | meta | whole (version of the stored save) | metaLoad, metaHoldChanged | saves.js text | page | RULE |
| account | meta | B1 | everything | everything | account | RULE |
| metaV, metaSteps, metaOldRanks, metaHeroBase, metaJadeCap | meta | constants (C, J) | — | — | const | RULE |
| heroes, recruitCost, starPerks, realms, stages, stageInfo, stageMods, pagesPerManual, STATS, slots, slotIds, rarities, rarityMul, uniques, uniqueList, bagCap, bountyTypes, bountyReward | data | tables (J). `heroes[i].talents` hold closures; `STATS.ward.fmt` and `bountyTypes[].text` are closures | meta.js gate truncates `heroes.length` | everywhere | const | RULE (colours and texts are VIEW) |
| treeBranches (plus `[-1]` root entry), treeShape, treeContent, treeNodes (79), treeIndex (Map) | tree | nodes `{id, branch, kind, name, desc, cost, stats, x, y, links[]}` | treeBuild | hall, tree functions | const | RULE (x and y are VIEW) |
| rankDefaults, rankTable, rankWardAt=14, rankFirstPaid=6, rankEchoAt=1e6, rankEchoStep=1e5, rankEchoPay | ranks | tables | — | — | const | RULE |
| rankUi | ranks | `{start: rank index at prestart, pending: [notes], perkFame: fame of the cache, perks: cache}` | prestart, lobby, rankPerk | 'start', 'end' | page | `start` and the perk cache are RULE; `pending` is VIEW |
| savSet | saves | `{first: bool, loaded: ms}` (key mistbound.saves.v1) | saves.js | saves.js | device | VIEW |
| savLink | saves | `{handle, name, state 'off'/'ok'/'prompt'/'hold'/'error', last, err, timer, busy, dirty}` | saves.js | saves.js | page | VIEW/IO |
| savHoldUi | saves | `{told, timer}` | saves.js | — | page | VIEW |
| savFirstAtLoad | saves | bool | — | court chip | page | VIEW |

### B4. Other storage keys (read: r3core.js, sound.js, saves.js, meta.js)

| Key | Fields | Owner and cleaning |
|---|---|---|
| mistbound.survival.v1 | the account (B1) | meta.js |
| mistbound.survival.v1.unreadable | raw text of a save that did not parse, or that a "Start over" set aside | meta.js `metaSetAside`, saves.js |
| mistbound.survival.v1.v{n} | raw text kept once before the first upgrade from version n (today only `.v0`) | meta.js `metaKeepOld` |
| mistbound.gfx.v1 | `{mode '3d'/'2d', quality high/medium/low, shadows, post, cine: bool, camera far/near/close, zoom 0..2 (fraction), fps 'auto'/'display'/29..400, fpsShow bool, v: 2}`, plus unknown flags, numbers or short strings (≤40 characters) | r3core.js `r3Gfx`; a file import is cleaned by `savGfxClean`. The 2D mode is dropped in the port |
| mistbound.audio.v1 | `{master, music, effects: 0..1 fractions, mute: bool}`; defaults .7/.55/.7/false | sound.js `sndLoad` |
| mistbound.saves.v1 | `{first: bool, loaded: whole ms}` | saves.js |
| mistbound.saves.undo | `{at: ms, keys: {each of the 4 storage keys: raw string or null}, after: {id, runs, fame}}` | saves.js `savApply`, `savUndo` |
| IndexedDB 'mistbound-saves' v1, store 'kv', key 'link' | a FileSystemFileHandle | saves.js; browser-only, no port value |

---

## C. FUNCTIONS

Line numbers are approximate; other agents are editing.

### data.js

| Name | Line | Lines | Kind | What | Called from | Calls into |
|---|---|---|---|---|---|---|
| `$` | 3 | 1 | VIEW | querySelector | hall, saves, hud | DOM |
| `pick(list)` | 4 | 1 | RULE (random) | one Math.random index | meta (makeItem ×3, nextPage), game.js, r3core.js | — |
| talents `fx(p)` (21 closures in `heroes[].talents`) | 11-50 | — | RULE | change `p` (table in C-extra) | buildHero | — |
| `bountyTypes[].text`, `STATS.ward.fmt` | — | — | VIEW | text | hall | — |

### tree.js

| Name | Line | Lines | Kind | What | Called from | Calls into |
|---|---|---|---|---|---|---|
| treeBuild | 134 | 22 | RULE (links); x and y are VIEW (cos/sin) | builds 79 nodes and both-way links | load | — |
| treeNode | 159 | 1 | RULE | id → node | hall, tree | — |
| treeOwned | 161 | 4 | RULE | Set: 'root', then known saved ids in saved order | tree | — |
| treeState | 166 | 6 | RULE | 'owned', 'open' (links to an owned node) or 'locked' | hall (render, badges), treeBuy | — |
| treeBuy | 172 | 7 | RULE, ACTION | buy an open node for jade; rewrites tree; save() | hall `hallTreeBuy` | meta save |
| treeSpent | 179 | 5 | RULE | sum of owned costs at **today's** prices | hall, treeRespec | — |
| treeRespec | 185 | 5 | RULE, ACTION | refund everything; tree=[]; save() | hall `hallRespec` dialog | save |
| treeTotals | 191 | 6 | RULE | sums of owned stats, `+toFixed(2)` after each addition | buildHero, hall | — |

### meta.js

| Name | Line | Lines | Kind | What | Called from | Calls into |
|---|---|---|---|---|---|---|
| (top-level hero gate) | 6 | 5 | MIXED | cuts `heroes.length` at the first hero whose `avatar(i)` SVG fails | load | figures.js avatar. **Drop in the port** (all 7 shown) |
| metaFresh | 13 | 8 | RULE | new account | metaRestore, metaLoad | metaExtAll |
| metaExt | 30 | 5 | RULE | register a field cleaner; apply it to the live account at once | arts, ranks, vows, ascent, saves (at load) | metaExtOne |
| metaExtOne | 35 | 8 | RULE | `a[key] = clean(raw)`, or fresh() when missing, undefined or thrown; a throw counts and, on the live account, raises 'broken' | metaExt, metaExtAll | console |
| metaExtAll | 43 | 4 | RULE | runs every registered cleaner | metaFresh, metaRestore | — |
| metaObj | 47 | 1 | RULE | plain object or {} | many (vows, ascent, saves) | — |
| metaInt(v, fallback=0, min=0, max=2^53-1) | 48 | 3 | RULE | finite number → floor(clamp); otherwise fallback (unclamped) | many | — |
| metaCounts | 52 | 5 | RULE | keeps finite numbers ≥0 | metaRestore, metaDaily | — |
| metaHero | 57 | 4 | RULE | cleans one hero record | metaRestore | — |
| metaItem | 61 | 12 | RULE | cleans one item | metaBag | slotOf |
| metaBag | 74 | 9 | RULE | cleans the bag; renumbers ids; computes nextId | metaRestore | — |
| metaDaily | 84 | 7 | RULE | cleans daily or returns null | metaRestore | — |
| metaRankRefund | 94 | 7 | RULE | jade refund for an old `ranks` list | metaRestore | — |
| metaSteps[0] | 109 | 3 | RULE | 0→1: fill `arsenal.keep` with 12 ids when it is not a list | metaUp | — |
| metaVer | 112 | 1 | RULE | integer ≥0 or 0 | metaUp, metaLoad, metaHoldChanged, savCheck | — |
| metaUp | 114 | 1 | RULE | `{v:0, ...old}` copy (v first), run the steps, set v | metaRestore | — |
| metaKeepOld | 117 | 4 | IO | store raw text once under `.v{n}` | metaLoad | localStorage |
| metaRestore | 123 | 21 | RULE | any parsed save → clean account | metaLoad, savCheck, savUndoRead | metaUp, metaBag, metaExtAll… |
| metaStore.get / set / aside | 150 | 5 | IO | the one access point for the account key | metaLoad, metaWrite, saves.js | localStorage |
| metaNow | 156 | 1 | IO (clock) | Date.now() | today, savOnWrite | — |
| metaHoldSet | 163 | 4 | RULE | raise a hold if none is raised | metaExtOne, metaLoad, metaHoldChanged | console.warn |
| metaHoldChanged(text) | 170 | 7 | RULE | stored text changed: 'newer' if its v > metaV (replaces any hold), otherwise 'stale' | metaWrite, saves.js (storage event, savHoldFresh, savHoldKeep) | — |
| metaWrite(data) | 179 | 11 | RULE/IO | hold? → stored ≠ metaLast? (raise hold) → savOnWrite → write | save, metaLoad | saves.js savOnWrite |
| metaSetAside | 191 | 1 | IO | | metaLoad, savHoldFresh | |
| metaLoad | 195 | 18 | RULE/IO | read → parse → version → restore → hold → write-back for old `ranks` | load | |
| save() | 216 | 1 | IO | metaWrite(account) | ~30 sites (I) | |
| rankIndex | 218 | 1 | RULE | `realms.findLastIndex(fame >= need)` | ranks, game, hall, hud, sound, ascent | — |
| stageUnlocked(i) | 220 | 1 | RULE | `!i \|\| (rankIndex() > i && (i < 3 \|\| peril[i-1] >= 1))` | game, hall, ascent, ranks | — |
| xpNeed, levelCap, starCost | 223-225 | 3 | RULE | formulas (J) | hall, hud, game, ascent | — |
| isUnlocked(i) | 226 | 3 | RULE | `i < 2 \|\| (i === 2 ? rankIndex() >= 1 : recruited)` | game start, hall, ranks, randomShardHero | — |
| gainHeroXp(i, xp) | 230 | 7 | RULE | add round(xp), level up while under the cap, clamp xp at the cap; returns the levels gained | runBank, ascent bank, ascend | — |
| ascend(i) | 237 | 8 | RULE, ACTION | star up | hall `hallAscend` | save |
| recruit(i) | 245 | 5 | RULE, ACTION | spend 15 shards | hall `hallRecruit` | save |
| learned(id) | 252 | 1 | RULE | pages ≥ 3 | arts (offers), game bank, hall | — |
| nextPage(pending={}) | 255 | 7 | RULE (random) | the manual the next page belongs to | game.js (pickup, chest, boss loot), ascent floor | pick |
| markSeen(id) | 262 | 1 | RULE (display flag) | seen[id]=true | arts.js ×4 (**mid-run**) | — |
| slotOf | 265 | 1 | RULE | slot record | many | — |
| tierMul | 268 | 1 | RULE | `1 + .2·ln(max(1, t))` | itemStats | Math.log |
| rollRarity(luck, min=0) | 269 | 4 | RULE (random) | rarity 0..4 | makeItem | `**` |
| makeItem(tier, luck=0, min=0, slot) | 273 | 11 | RULE (random), **writes account.nextId** | roll an item | game.js runDrop, runChestLoot, runBossLoot; ascent floor; ranks gift; claimBonus | pick, rollRarity |
| metaPlusMain, metaPlusAffix | 285-286 | 2 | RULE | enhancement curves | itemStats | — |
| itemStats(it) | 287 | 6 | RULE | the item's stat values | gearTotals, hall | tierMul |
| fmtStat | 294 | 7 | VIEW | stat text | hall | — |
| itemById, isEquipped, uniqueOf, equippedItems | 301-306 | 6 | RULE | lookups | hall, meta | — |
| gearTotals | 308 | 8 | RULE | `{t: summed stats, u: Set of unique ids}` | buildHero, hall | — |
| enhanceCost | 317 | 1 | RULE | cost formula | hall, enhance | — |
| enhance(it) | 318 | 6 | RULE, ACTION | +1 plus | hall `hallActs.enhance` | track, save |
| salvageValue | 324 | 1 | RULE | stones returned | hall, hud, salvage, storeItem | — |
| salvage(it) | 326 | 6 | RULE, ACTION | break an item into stones | hall `hallSalvage`, `hallBulkSalvage` (one save per item) | save |
| equip(it) | 333 | 5 | RULE, ACTION | wear, or take off if already worn | hall `hallActs.equip` | save |
| storeItem(it) | 339 | 5 | RULE | push with fresh=true, or salvage when the bag is full (returns false) | runBank, claimBonus, rankGiveItem | — |
| metaWardCd | 349 | 4 | RULE | ward recharge: lowest of turtle 10 and the tree's `ward`, 0 when neither | buildHero | — |
| buildHero(i) | 355 | 27 | RULE | the run's `p` (D) | game.js ready/start, hall (display), vows.js | gearTotals, treeTotals, rankIndex |
| power(p) | 384 | 10 | RULE (display value only) | Power rating | hall | Math.sqrt |
| today() | 396 | 3 | RULE + clock | local 'Y-M-D', not zero-padded | daily | metaNow, Date |
| daily() | 400 | 14 | RULE (own seeded LCG) | rolls over on a new day; returns the record | track, bountyProgress, claimBonus, hall (badges, page, claim) | today |
| track(stat, n) | 414 | 5 | RULE | add n, or keep the max for `max` types | runTrack (game.js), enhance | daily |
| bountyProgress(b) | 419 | 1 | RULE | `min(goal, floor(stats[type]))` | hall, claimBounty | daily |
| randomShardHero | 420 | 5 | RULE (random) | the hero who gets shards | claimBounty, claimBonus, game.js (shard drop, chest) **mid-run** | isUnlocked |
| claimBounty(b) | 426 | 7 | RULE, ACTION | pay one bounty | hall `hallClaim` | save |
| claimBonus() | 435 | 8 | RULE, ACTION | pay the all-three bonus | hall `hallClaimBonus` | makeItem, storeItem, save |

**Talent closures (data.js `heroes[].talents`; each applies when hero level ≥ the level shown):**

| Hero | Lv 5 | Lv 15 | Lv 25 |
|---|---|---|---|
| 0 Lin Yue | pierce++ | dashCd*=.8 | count++ |
| 1 Mei Lan | speed*=1.08 | count++ | flags 'fanReturn' |
| 2 Shen Wu | armor+=10 | area*=1.2 | flags 'staffHeal' |
| 3 Gu Feng | crit+=.1 | count++ | flags 'ghost' |
| 4 Su Wanqing | area*=1.15 | count++ | flags 'qinStill' |
| 5 Lu Mo | flags 'inkWide' | dashCd*=.85 | count++ |
| 6 Yan Zhaoxue | flags 'ringCrit' | dashCd*=.85 | flags 'ringRoar' |

### ranks.js

| Name | Line | Lines | Kind | What | Called from | Calls into |
|---|---|---|---|---|---|---|
| metaExt('renown') | 39 | 2 | RULE | cleaner | load | meta |
| rankNum | 42 | 1 | VIEW | number with commas | ranks text | — |
| rankEchoes | 43 | 1 | RULE | `fame ≥ 1e6 ? floor((fame − 1e6) / 1e5) : 0` | rankSettle, view | — |
| rankPerk(key) | 46 | 8 | RULE | merge of `rankTable[k].perk` for k ≤ rank, cached by fame | vows.js vowPerk, ascent.js ascOpen/ascPerk | — |
| rankAscentOpen, rankVowsOpen, rankVowSets, rankVowPoints | 54-57 | 4 | RULE | wrappers | ascent, (vows) | — |
| rankGiveJade, rankGiveStones | 60-61 | 2 | RULE + text | add; return text | rankTable once | — |
| rankGiveShards(n, only) | 62 | 5 | RULE + text | n shards to every unlocked hero, or only to hero `only` if unlocked | once, echo | isUnlocked |
| rankGiveItem(min) | 67 | 6 | RULE (random) | an item of the best unlocked tier `max(1 + 2k + peril[k])` | once (ranks 14, 23, 28) | makeItem, storeItem, stageUnlocked |
| rankSettle(hero) | 74 | 19 | RULE (ledger) | pay rank gifts paid+1..top in order, then all Echoes owed in one step | load (hero 0), 'end' (chosen), 'lobby' (chosen) | once closures |
| rankNoteHtml | 93 | 2 | VIEW | | lobby, results | hallEsc |
| gameOn('prestart') | 97 | 5 | RULE | rankUi.start = rank; for k = 0..top `rankTable[k].run(p)` | game.js start | p, runTune |
| gameOn('start') | 102 | 1 | RULE | rank index ≥ 14 → `p.ward = true` | game.js start | |
| gameOn('end') | 104 | 7 | RULE | r.ranks = rankSettle(chosen); r.rankUp; save() if anything was paid | game.js end | save |
| (load) rankSettle(0) | 113 | 2 | RULE | pays gifts owed at page load; save() | load | |
| gameOn('lobby') | 115 | 10 | MIXED | rankSettle(chosen) and save (RULE); dialog (VIEW) | hall.js hallShow | hallDialog |
| rankTitle, rankProgress | 126-137 | 12 | VIEW (rankProgress is maths only) | title and progress bar | court chip, page | |
| court chip, rankPage, results hook | 138-167 | 30 | VIEW | | hallExt, hudExt | |

**rankTable (realms index → effect; rank number = index + 1):**

| idx | perk (via rankPerk) | run(p) at prestart | once (gift) |
|---|---|---|---|
| 7 | ascent:true | | |
| 8 | vows:true, vowSets 1, vowCap 8 | | |
| 9 | | p.rerolls++ | 300 stones |
| 10 | vowSets 2, vowCap 12 | | |
| 11 | restHeal .40 | | 10 shards per unlocked hero |
| 12 | | runTune.jade *= 1.05 | 2,500 jade |
| 13 | vowSets 3, vowCap 16 | | |
| 14 | (ward via 'start') | | Epic item (min rarity 3) |
| 15 | gifts 4 | | |
| 16 | vowSets 4, vowCap 20 | | |
| 17 | | runTune.heroXp *= 1.10 | 15 shards each |
| 18 | | p.startLevel++ | |
| 19 | vowCap 24 | runTune.fame *= 1.05 | |
| 20 | startGift true | | |
| 21 | | p.banishes++ | 600 stones |
| 22 | vowCap 30 | | |
| 23 | | runTune.loot *= 1.08 | Legendary item (min 4) |
| 24 | fallKeep .60 | | |
| 25 | | p.max += 15; p.hp = p.max; p.dmgMul *= 1.03 | |
| 26 | | p.dashCd = max(.4, p.dashCd × .92) | 5,000 jade |
| 27 | ascLife true | | |
| 28 | | | 40 shards each, then a Legendary (shards first, then item: draw order) |
| 29 | | runTune.jade, fame, heroXp each *= 1.10 | |

Defaults: `{ascent:false, vows:false, vowSets:0, vowCap:0, restHeal:.25, gifts:3, startGift:false, fallKeep:.5, ascLife:false}`.

Rank perks 0..6 are not in this table; game.js and meta.js read them by index:
- rank index ≥1: Shen Wu unlocked (`isUnlocked`);
- rank index > i: stage i open (`stageUnlocked`);
- rank index ≥4: `sigStart` +1;
- rank index ≥5: `startWith: ['bell']`, `weaponSlots` +1 (bonus slot for the Jade Bell);
- rank index ≥6: `run.elder`, ×1.1 jade (game.js).

The realm texts for ranks 2 and 3 say "+25% Jade" and "+50% Jade"; that is stage jade in `jadeReward` (`1 + stage·.25`), not a rank perk (read).

### saves.js (rules half in detail; page code grouped)

| Name | Line | Lines | Kind | What | Called from | Calls into |
|---|---|---|---|---|---|---|
| savSet (IIFE), savSetSave | 24-25 | 2 | VIEW/IO | own settings key | | localStorage |
| metaExt('sav') | 28 | 2 | RULE | cleaner | load | |
| savOnWrite(a) | 31 | 6 | RULE + random + clock | id = random base-36 of 10 characters when empty; n++; at = metaNow(); schedule the linked-file write | metaWrite | Math.random, savLinkSoon |
| gameOn('end') play | 37 | 1 | RULE | `sav.play += Math.round(time)` | game end | |
| savEmpty | 41 | 3 | RULE | no fame, jade, runs, bag or tree | savCompare, chips | |
| savSummary | 44 | 6 | RULE (pure) | `{rank text, renown, jade, heroes owned, runs, play}` | export, compare UI | realms |
| savNum, savWhen, savPlay | 50-60 | 10 | VIEW | formatting | | toLocaleString |
| savCmp, savProgress, savCompare | 73-82 | 10 | RULE | which save is ahead (rule in the comments at about lines 62-72) | link adopt/write, compare UI | |
| savReadKey | 85 | 1 | IO | | | localStorage |
| savHeldRaw, savShownAcc | 88-96 | 9 | RULE/IO | while 'newer' or 'broken', the stored text is the progress | export, page | |
| savPayload | 97 | 14 | RULE/IO | builds the format-1 object | savText, savCode | Date |
| savText | 113 | 7 | RULE/IO | `JSON.stringify(f, null, 1)`; splices a held raw account in unchanged | export, link write | Math.random (marker only) |
| savFileName, savExport | 120-134 | 15 | VIEW/IO | file picker or download | button | browser |
| savSafe | 139 | 11 | RULE | depth ≤24, ≤300,000 nodes, strings ≤100,000, no `<` or `>` in strings or keys, no `__proto__`/`constructor`/`prototype` | savCheck | |
| savPlain | 150 | 1 | RULE | | | |
| savGfxClean | 154 | 10 | RULE (settings) | | savCheck | |
| savCheck(text) | 165 | 33 | RULE | full import check (H, K) | import, link read | metaRestore |
| savBusy, savInRun | 199, 327 | 1 each | VIEW/RULE | refuse loading during a run | | state, DOM |
| savCompareHtml, savAskLoad, savRefuse, savImportText, savImportFile | 202-236 | 35 | VIEW | | | |
| savAfter, savUndoKeep | 240-244 | 5 | RULE | undo bookkeeping | | |
| savApply | 245 | 23 | IO | writes all keys (account last, via metaStore), rolls back on failure, reloads | dialogs | localStorage, location |
| savUndoRead | 268 | 9 | RULE/IO | reads the undo key through metaRestore | | |
| savUndoShown, savUndo | 278-299 | 22 | VIEW/IO | Undo shown for 7 days, and only until a run is played after the load | | |
| savIdb, savStore, savLinkShow, savLinkRead, savLinkWriteNow, savLinkSoon, savLinkAdopt, savLinkNew, savLinkOpen, savLinkReconnect, savLinkResolve, savUnlink, savLinkBoot, two gameOn hooks | 302-445 | 140 | IO/VIEW | linked file (File System Access API) | | browser |
| savB64, savUnB64, savPipe, savCode, savUncode | 448-474 | 27 | RULE (format) | save code W0 or W1 | | btoa, CompressionStream |
| savCodeCopy, savCodeCopyNow, savCodePaste | 475-507 | 33 | VIEW | | | clipboard |
| savHoldText, savHoldCmp, savHoldHtml, savHoldNote | 516-555 | 40 | VIEW | hold card | | |
| savHoldFresh | 558 | 9 | RULE/IO | 'broken' → set aside, clear the key, reload | | |
| savHoldKeep | 569 | 9 | RULE/IO | 'stale' → adopt the stored text as metaLast, then save | | |
| storage listener | 580 | 8 | RULE/IO | another tab wrote → metaHoldChanged | browser | |
| savPage, pages/court entries, hallActs (18 entries), DOM listeners, lobby notice, load → savLinkBoot | 588-680 | 90 | VIEW | | | |

---

## D. ORDER

### D1. Page load (read; index.html order: data, tree, meta, arts, game, …, ranks, terrain, vows, ascent, sound, music, saves)

1. data.js tables; tree.js `treeBuild` (79 nodes, links).
2. meta.js hero gate (avatar). Then `metaLoad`:
   1. `raw = metaStore.get()`; `metaLast = raw`.
   2. No text → `metaFresh()`.
   3. JSON is not an object → `metaSetAside(raw)`, then `metaFresh()`.
   4. Otherwise `metaHoldV = metaVer(old)`: above metaV → hold 'newer'; below → `metaKeepOld(raw, n)`.
   5. `metaRestore(old)`, which runs `metaUp` (steps), core cleaning, then `metaExtAll`. At this moment no exts are registered, so this applies only the core fields.
   6. The restore threw, or the ext fail count rose → 'broken'. A throw also returns `metaFresh()`.
   7. `'ranks' in old` and no hold → `metaWrite(restored)` at once. That write happens before saves.js exists, so it is unstamped and lacks renown, vows, ascent and sav.
3. arts.js `metaExt('arsenal')` is applied to the live account; `artArsKeep()` fills a null keep from "does localStorage hold a save".
4. ranks.js `metaExt('renown')`; `rankUi.pending = rankSettle(0)` (gifts may roll items); `save()` if anything was paid. That save is unstamped: savOnWrite is not defined yet.
5. vows.js `metaExt('vows')`; ascent.js `metaExt('ascent')`; saves.js `metaExt('sav')`.
6. Window load: arts.js registers its bus listeners (`artArsEnd` on 'end' is therefore **the last 'end' listener**); manualIds rebuilt from `Object.keys(arts)`; `savLinkBoot`.
7. game.js boot → `ready()` (buildHero for display) → `hallShow` → `gameEmit('lobby')`. On 'lobby', in order: ranks (rankSettle(chosen), save if paid, dialog), terrain, sound, music, saves (link flush), saves (loaded notice). `hallRefundNotice` runs in hallShow (hall.js; order relative to the emit not checked).

### D2. Run start (`start()`, game.js, read)

1. Guard: `state === 'ready' && isUnlocked(chosen)`.
2. `runClear()`.
3. `p = buildHero(chosen)`, built in this order:
   1. Gather: `gear = gearTotals().t` (items in slot order charm, robe, boots, pendant; per item main stat first, then affixes in order); `u = unique Set`; `tree = treeTotals()`; `rank = rankIndex()`. `bonus(k) = (gear[k] || 0) + (tree[k] || 0)`; `whole(k) = max(0, round(bonus(k)))`.
   2. `max = max(10, 100 + base.hp + bonus.hp + 2·(level − 1))`
   3. `armor = bonus.armor`; `regen = max(0, bonus.regen) / 5`
   4. `lives = (stars ≥ 4) + has('phoenix') + whole('lives')`
   5. `damage = max(1, 13 + bonus.atk)`
   6. `dmgMul = max(.1, 1 + bonus.dmg / 100) × (1 + .02·(level − 1)) × (1 + .08·(stars − 1))`, multiplied left to right
   7. `haste = max(1, 1 + bonus.haste / 100)`; `area = max(1, 1 + bonus.area / 100)`; `count = whole('count')`; `pierce = whole('pierce')`
   8. `crit = .05 + base.crit + bonus.crit / 100`; `critDmg = 1.5 + bonus.critDmg / 100`
   9. `speed = (195 + bonus.speed) × (base.speed || 1)`
   10. `dashCd = hero.dash × (1 − min(60, bonus.dash) / 100) × (swallow ? .65 : 1)`; `dashCharges = 1 + whole('dashCharges')`
   11. `pickup = 100 + bonus.pickup`; `xpMul = 1 + bonus.xp / 100`; `jadeFind = min(.6, max(0, bonus.jade / 100))`; `luck = bonus.luck / 100`; `heroXpMul = 1 + bonus.heroXp / 100`
   12. `rerolls`, `banishes` = whole; `weaponSlots = 3 + whole + (rank ≥ 5)`; `passiveSlots = 4 + whole`; `inscriptionSlots = 2 + whole`; `startLevel = whole`
   13. `wardCd = metaWardCd(u, tree)`; `enemyHp = max(.25, 1 + bonus.enemyHp / 100)`
   14. `sigStart = 1 + (rank ≥ 4) + (stars ≥ 2)`; `startWith = rank ≥ 5 ? ['bell'] : []`; `flags = new Set()`; `uniques = u`; plus `hero`, `stars`, `heroLevel`, `x:0, y:0, dx:1, dy:0, face:1`
   15. Talents in table order for each talent with level ≥ its level: `fx(p)`
   16. `dashCd = max(.4, dashCd)`
   17. `max = round(max × (1 + .08·(stars − 1)))`; `hp = max`
   
   `metaHeroBase` = `[{}, {speed:1.12, hp:−15}, {hp:30}, {speed:1.08, hp:−10, crit:.15}, {}, {speed:1.05}, {hp:20, speed:.97}]`.
4. `runTuneReset()` (every runTune key = 1).
5. `gameEmit('prestart')` → listeners in registration order:
   1. **ranks.js**: `rankUi.start = top`; for k = 0..top, `rankTable[k].run(p)`. Rank 25 adds 15 to max **after** the rounding in step 3.17.
   2. terrain.js.
   3. **vows.js**: changes `p` and runTune; reads `p.lives`, `wardCd`, `weaponSlots`, `dashCharges`, `startWith`.
   4. **ascent.js**: `rank0 = rankIndex()`, `open0 = stages.map(stageUnlocked)`.
   5. sound.js.
6. game.js:
   1. `run.nextElite /= runTune.elites`; `run.nextStorm /= runTune.storm`.
   2. `Object.assign(p, {…, charges: dashCharges, ward: wardCd > 0, wardT: wardCd, …})`.
   3. `run.elder = rankIndex() >= 6`.
   4. `diff.hp` uses `p.enemyHp`.
   5. `artInit(p)` (markSeen of the signature art; `sigStart`, `startWith`).
   6. `startLevel` × runLevelUp; spawns; `state = 'running'`.
7. `gameEmit('start')`, in order:
   1. hall.js clears hallArsNow.
   2. **ranks.js**: start index ≥ 14 → `p.ward = true`.
   3. **vows.js**: 'breath' vow → `p.ward = false`. Vows win because they run after ranks.
   4. sound, music.

### D3. Each step

My part runs nothing per step. These are called from fight code during a run and **draw from the random stream and/or write the account**:
- `makeItem` (game.js `runDrop` for gear, `runChestLoot`, `runBossLoot`; ascent floor clears) writes `account.nextId++`.
- `randomShardHero` (shard drops, chests) reads `isUnlocked`, i.e. account fame and `recruited`.
- `nextPage` (page pickups, chests, boss loot) reads `account.pages`.
- `markSeen` (arts.js) writes `account.seen`.
- `rankPerk` (ascent rest heal, gifts, fallKeep, ascLife) reads a cache keyed on fame.

I did not read game.js's tick to say what runs while paused.

### D4. Run end (`end()` → `runBank`, game.js read; my functions marked *)

1. Guard (state running/paused/choosing and not yet banked); `won ||= run.won`; state 'over'.
2. `runBank(won, r)`:
   1. `wasOpen = stages.map(stageUnlocked*)`.
   2. If won: `run.jade += 40`; `wins++`; `totals.bosses++`; `runBossLoot()` (makeItem* × (2 + (peril ≥ 3)), shards +5 + peril, stones +20 + 5·peril, nextPage*); `runSweepField()`.
   3. Copy loot into r; `oldRank = rankIndex*`.
   4. `fame += round((kills + 50·won + 5·elites) × runTune.fame)`, using the sealed figures if set.
   5. `jade += jadeReward()`, where jadeReward = `floor(run.jade × (1 + .25·stage + .15·peril) × (1 + p.jadeFind) × (toad ? 1.4 : 1) × (elder ? 1.1 : 1) × runTune.jade)`.
   6. `best = max(best, floor(time))`.
   7. `xp = floor((time·1.2 + kills·.3 + 150·won) × (1 + .1·peril) × heroXpMul × runTune.heroXp)`; `gainHeroXp*`.
   8. Won and `peril ≥ account.peril[stage]` and `peril < 10` → `account.peril[stage] = peril + 1`.
   9. `storeItem*` for each loot item in order (salvaged when the bag is full).
   10. `stones += l.stones`; shards per hero; pages (learned* before and after).
   11. totals runs, kills, elites, items.
   12. `rankUp`; `trialsOpened`.
   13. `runTrack` → `track*` in this order: kills, elites, seconds (fractional time), items, level (max), events, awakens, unions, then wins (if won). The first call may roll `daily` over.
   14. `gameEmit('bank')` → ascent.js: purse jade and fame, `gainHeroXp*`, records.
3. `artSummary`.
4. `gameEmit('end', r)`, in order:
   1. **ranks**: `rankSettle(chosen)`, gifts in rank order, then Echoes; **`save()` if anything was paid**.
   2. vows: records if won.
   3. sound; music.
   4. **saves**: `sav.play += round(time)`; then saves link flush.
   5. **arts `artArsEnd`**: registered on window load, so last.
5. `save()` → `metaWrite`:
   1. return if held;
   2. stored text ≠ metaLast → hold and return;
   3. `savOnWrite` (id if empty, n++, at = now);
   4. `setItem`.
6. `hudResults`.

---

## E. RANDOM DRAWS (Math.random)

Draw counts per item are measured over 4,000 `makeItem` calls.

| Function | Decides | Gameplay or cosmetic | When drawn |
|---|---|---|---|
| `pick` (data.js) | an index | per caller | always, 1 draw |
| makeItem: `pick(slots)` | slot | gameplay | **always**; no caller passes `slot` (grep) |
| rollRarity | rarity, `x = r^(1/(1 + max(0, luck)))` with luck = `luck + tier·.08` | gameplay | always, 1 draw |
| makeItem affix loop | per affix: index into the remaining pool (`splice`), then factor `+(.7 + r·.6).toFixed(2)` | gameplay | 2 draws per affix; affix count `[0,1,2,3,3][rarity]` |
| makeItem `pick(s.bases)` | name | display, but it shifts the stream | **always, even for a legendary** whose name is then replaced |
| makeItem `pick(uniques[slot])` | legendary | gameplay | only when rarity = 4 |
| → total per makeItem (measured) | | | rarity 0: 3 draws, 1: 5, 2: 7, 3: 9, 4: 10 |
| nextPage `pick(started or open)` | manual | gameplay | only when some manual is still open |
| randomShardHero | `r < .5` → first locked hero (index ≥3), else `floor(r·heroes.length)` | gameplay | first draw only if a locked hero ≥3 exists; second draw only if the first fails or none is locked |
| claimBounty → randomShardHero | | gameplay (lobby) | on a valid claim |
| claimBonus → makeItem(3, 0, 3), then randomShardHero | | gameplay (lobby) | on a valid claim; item draws come first |
| rankGiveItem → makeItem | gift item | gameplay | gifts at ranks 14, 23, 28, at load, end or lobby |
| savOnWrite `Math.random().toString(36).slice(2, 12)` | sav.id | bookkeeping, saved | only when sav.id is empty |
| savText marker | splice marker | none | export while held |

`daily()` does **not** use Math.random. It uses its own LCG seeded from the date string:
- `seed = (fold over chars c, starting at 7: a = (a·31 + code(c)) mod 2147483646) + 1`
- `rnd = (seed = seed·16807 mod 2147483647) / 2147483647`
- 3 rounds of (type index by splicing the 10-type pool, then goal index).

Measured vectors: '2026-12-17' → forge 3, level 16, wins 1. '2026-1-5' → seconds 720, events 8, level 16. '2027-2-28' → awakens 3, forge 3, kills 1000.

---

## F. MATHS IN RULE CODE

| Function | Which | What for |
|---|---|---|
| tierMul | Math.log | gear growth with tier. Feeds `itemStats` → `buildHero` → fight stats |
| rollRarity | `**` (pow with a fractional exponent) | rarity roll; decides the number of later draws |
| power | Math.sqrt | Power display only |
| treeBuild | Math.cos, Math.sin | node x and y on the chart: VIEW only |
| makeItem, treeTotals | `toFixed(2)` (decimal rounding) | affix factor; chart sums |

Measured tierMul values: 1→1, 2→1.13862943611198908, 3→1.21972245773362187, 5→1.32188758248682015, 10→1.46051701859880922, 99→1.91902397002691805.

---

## G. TRANSLATION TRAPS

1. **JSON numbers come back as floats in Godot** (content.md trap 2).
   - `metaVer` uses `Number.isInteger(o.v)`, so a Godot float 1.0 must count as the integer 1.
   - `savCheck` uses `typeof === 'number'`.
   - `isEquipped` compares `equip[slot] === it.id`; the int/float mix must be normalised in `metaRestore`.
   - Fields that are legitimately fractional: affix factors, `pages` values, `daily.stats` (`seconds`), extra `totals` keys, gfx zoom, audio volumes.
2. **Key order.**
   - `metaRestore` output order = input order (`Object.assign({}, old)`, with `v` forced first by `metaUp`), then missing core keys in code order, then ext keys in registration order (arsenal, renown, vows, ascent, sav).
   - Item key order: `makeItem` gives `…name[, unique]`, then `fresh`, then `locked` on the first lock; `metaItem` appends `locked` and `fresh` (measured: a freshly made item and its restored copy differ in text).
   - `metaCounts` and `Object.entries` put integer-like keys first in JavaScript.
   - Godot `JSON.stringify` sorts keys unless `sort_keys = false`.
   - Compare saves as parsed trees, or reproduce the order exactly.
3. **Set order.** `treeOwned` is a Set: 'root' first, then saved order. `treeTotals` sums in that order with `toFixed(2)` after every addition, so the order changes the rounding. `treeBuy` rewrites `tree` as owned-minus-root plus the new id: duplicates dropped, unknown ids dropped. `metaRestore` `new Set` keeps the first copy.
4. **`toFixed(2)`** (makeItem, treeTotals) rounds the exact binary value. Measured: 1.005 → "1.00", 1.145 → "1.15", 2.675 → "2.67". Godot `snapped()` or `round(x·100) / 100` will differ on some values. Write a helper and test it against Node over many values.
5. **pow and log.** `rollRarity` and `tierMul` use V8's fdlibm-based routines. Godot calls the C library. A 1-ulp difference changes `itemStats` → `buildHero` → the fight hash, and at a rarity threshold it changes the number of draws. A literal tierMul table for tiers 1..N taken from Node, and a portable pow, would avoid this.
6. **`||` fallbacks where 0 is legal.**
   - `Math.max(1, Math.floor(tier) || 1)` (makeItem, enhanceCost): tier 0 or NaN → 1.
   - `luck || 0`; `metaHeroBase[i] || {}`; `base.speed || 1`; `Math.round(xp) || 0`; `it.spent || 0`; `account.peril[i-1] || 0`; `d.stats[stat] || 0`; `hero.sigStart || 1` (arts.js).
   - In GDScript an empty Dictionary or Array is falsy. `metaObj` and `savPlain` must test the type, not truthiness.
7. **Default arguments.** `makeItem(tier, luck = 0, min = 0, slot)`: `slotOf(slot) || pick(slots)` draws only when the slot is missing, which is always today. `nextPage(pending = {})`; `rollRarity(luck, min = 0)`; `metaInt(v, fallback = 0, min = 0, max = 2^53-1)`. No default draws a random number.
8. **true/false in arithmetic.** buildHero `lives = (stars >= 4) + u.has('phoenix') + whole('lives')`; `sigStart = 1 + (rank >= 4) + (stars >= 2)`. In GDScript, wrap with `int()`.
9. **Whole against fractional division.**
   - `regen / 5`, `bonus / 100` must be float.
   - `rankEchoes` `floor((fame - 1e6) / 1e5)` is fine with ints.
   - The `daily` LCG must use **int** `%` (`seed·16807` reaches about 3.6e13: exact in a double and in int64).
   - `savPlay` `s % 3600 / 60`.
   - Integer fields read from JSON as floats will need `int()` before `%`.
10. **32-bit tricks.**
    - `savCompare`: `sa.n | 0`, and `sa.at | 0` on millisecond timestamps (measured: `1797529479998 | 0 = -2061817026`). It wraps, so the comparison is on the low 32 bits. Port it as is (L).
    - `rankSettle`: `hero | 0`.
11. **Reads past the end, undefined, Infinity.**
    - `starCost(5)` returns `{shards: undefined, jade: undefined}`; hall guards it.
    - `[2,5,12,30,80][rarity]` and `rarityMul[rarity]` rely on rarity being 0..4.
    - `realms[top + 1]` is undefined at the last rank (handled).
    - `account.heroes[i]?.recruited`; `old.peril?.[i]`; `oldHeroes[i]` with an undefined record → `metaHero(undefined)` gives defaults.
    - `metaWardCd` avoids `Math.min()` of an empty list.
12. **Identity.**
    - `salvage(it)`: `bag.includes(it)` and `filter(x => x !== it)`; `equip(it)`, `enhance(it)` and `claimBounty(b)` take live objects.
    - hall passes `daily().list[+k]`. After a day rollover inside the call the old `b` is gone; hallClaim handles that by comparing `day`.
    - In the port, actions take ids or indices.
13. **Closures in tables.**
    - Talents `fx(p)`; `rankTable` `run` and `once` (they capture the globals `p`, `runTune` and `account`, read when run); `metaSteps`; `metaOldRanks` prices; `metaExts` fresh/clean; `bountyTypes.text`; `STATS.ward.fmt`.
    - Make them named effects plus one `match`.
14. **Removing from a list while walking it.** `makeItem` and `daily` `splice` from a copied pool (safe). Bulk salvage loops over its own list while `salvage` reassigns `account.bag` (safe). No other case.
15. **Local date.** `today()` uses local time with no zero padding (`'2026-1-5'`); the string itself seeds the deal. It must come from a context value, not the engine clock.
16. **`Math.round`.** JavaScript rounds .5 toward +∞; Godot rounds half away from zero. Every rounded value here is ≥0 (`gainHeroXp` xp, `whole()`, `max`, `sav.play`), so this is safe today, but a negative tree or gear stat would break it.
17. **Positional ids.** `heroes[i]`, `peril[i]`, `vows.best[i]`, `ascent.hero[i]`, `renown.paid` (realms index), chart ids `branch_slot`, `metaHeroBase[i]`, `metaOldRanks[i]`. The port's tables must keep today's order exactly. The verifier's frozen list is `saves/fix/order.json`.
18. **The fight writes the account.** `makeItem` increments `account.nextId` during the run, for drops never picked up too. `markSeen` writes `seen`. The fight must carry a `next_item_id` copied from the account at start and handed back at bank, and `seen` ids as events.

---

## H. OUTSIDE WORLD (RULE code touching the page or the machine)

| Function | What | In the port |
|---|---|---|
| meta.js hero gate | `avatar()` (figures.js) | drop; the roster is fixed at 7 |
| metaStore.get/set/aside, metaKeepOld, metaLoad, metaWrite | localStorage | storage adapter (desktop: `user://` file; web: localStorage through JavaScriptBridge), injected |
| metaNow, today | Date.now, local `new Date` | `ctx.now_ms`, `ctx.day_string` |
| metaExtOne, metaHoldSet, metaLoad | console.error/warn | log |
| save() in ascend, recruit, enhance, salvage, equip, treeBuy, treeRespec, claimBounty, claimBonus, ranks (load, end, lobby), runBank, hall | writes | actions return a new account; one `persist()` after each action |
| savOnWrite | Math.random id, Date | persistence layer with ctx.rng and ctx.now. Exclude `sav.n` and `sav.at` from save parity, or inject them |
| saves.js 'end' | reads global `time` | bank argument |
| ranks.js prestart, start, end | globals `p`, `runTune`, `chosen` | `apply_rank_run_perks(hero_stats, run_tune, rank)`; `rank_settle(account, hero)` returns notes as events |
| ranks.js lobby | `hallDialog`, `document.getElementById` | view reads the notes |
| rankGive* | return display text | return data; the view formats it |
| makeItem, randomShardHero, nextPage, rollRarity, pick | Math.random | `rng` argument: the fight's stream in a run, an account stream in the lobby |
| buildHero | reads `account` and globals (`heroes`) | `build_hero(account, hero_index, content)` |
| arts.js `artArsKeep` (tied to metaSteps[0]) | localStorage presence | treat as a fixed rule: the step already fills keep for v0 saves |
| savCheck, savUndoRead | metaRestore, metaExtFails | pure |
| savBusy | `state`, DOM `#hall` | app state |
| storage event listener | another tab | web only; desktop has no 'stale' case. Keep the text-compare rule |

---

## I. LINKS

| Name | Direction | When |
|---|---|---|
| gameOn('prestart') ranks | listens | start(), after buildHero and runTuneReset |
| gameOn('start') ranks | listens | end of start() |
| gameOn('end') ranks, saves ×2 | listens | after runBank and 'bank' |
| gameOn('lobby') ranks, saves ×2 | listens | hallShow |
| metaExt(key, fresh, clean) | provides; registered by arts (arsenal), ranks (renown), vows, ascent, saves (sav) | at file load |
| savOnWrite | meta calls saves | every write |
| hallExt.pages (ranks, saves), hallExt.court (rank chip, save chips), hallActs (rankOpen, 18 sav* acts), hudExt.results (rank notes) | provides to hall and hud | render |
| reads `p`, `runTune`, `chosen`, `time`, `state` | game.js globals | prestart, start, end, savBusy |
| reads `arts`, `manualIds` | arts.js | learned, nextPage |
| reads `avatar` | figures.js | load |
| reads `r3Key`, `sndKey` | r3core.js, sound.js | saves.js load |
| reads hallDialog, hallOpen, hallEsc, hallBtn, hallHead, hallBar, hallRefresh, hallChanged, hallFlash, hallCloseDialog, hallUi, hudExt | hall.js, hud.js | view |
| provides rankPerk, rankAscentOpen | to vows.js `vowPerk`, ascent.js | lobby and run |
| provides buildHero | to game.js, hall.js, vows.js | |
| provides gainHeroXp, makeItem, storeItem, track, nextPage, randomShardHero, learned, levelCap, rankIndex, stageUnlocked, isUnlocked | to game.js, ascent.js, arts.js, hud.js, hall.js, sound.js | |
| writes `account` | many files (map-writes.md: about 50 sites) | |

---

## J. NUMBERS IN CODE

Count per group: meta.js about 95 literals; ranks.js about 45; tree.js 0 outside its tables; saves.js about 15.

**All of these should become table entries in the port:**

| Where | Numbers |
|---|---|
| metaHero | stars 1..5; level cap stars×10 |
| metaItem | rarity 0..4; tier 1..99; plus 0..10; affix factor .1..2 |
| peril clamp | 0..10 (also runBank `peril < 10`) |
| metaOldRanks | top `[5,5,5,5,3,5,5]`; prices `10+30r` (×4), `80+90r`, `40+45r`, `30+40r` |
| metaSteps[0] keep | spirit, ribbon, quake, shade, thread, rhythm, goldbell, mark, myriad, vermilion, pillar, eclipse |
| xpNeed | 50 + 35·level |
| levelCap | 10 per star |
| starCost | shards [10,20,40,80]; jade [50,150,1500,4000] |
| recruitCost | 15 (data.js) |
| isUnlocked | i < 2 free; i === 2 needs rank index 1 |
| stageUnlocked | rank index > i; i ≥ 3 also needs peril[i−1] ≥ 1 |
| tierMul | 1 + .2·ln t |
| rollRarity | thresholds .985 / .92 / .76 / .46; luck += tier·.08 |
| makeItem | affix counts [0,1,2,3,3]; factor .7 + r·.6, 2 decimals; main stat ×2 |
| rarityMul | [1, 1.3, 1.7, 2.2, 3] |
| metaPlusMain | +.1 for each of the first 3 levels, then +.03 per level |
| metaPlusAffix | +.04 for each of the first 3 levels, then +.01 per level |
| enhanceCost | stones 4·(plus+1)·(rarity+1); jade 5·(plus+1)·tier |
| enhance cap | plus 10 |
| salvageValue | [2,5,12,30,80] + floor(spent·.5) |
| bagCap | 60 |
| metaHeroBase | `[{}, {speed:1.12, hp:−15}, {hp:30}, {speed:1.08, hp:−10, crit:.15}, {}, {speed:1.05}, {hp:20, speed:.97}]` |
| metaWardCd | turtle 10 |
| metaJadeCap | .6 |
| buildHero | max ≥10; base 100; +2/level; regen /5; damage 13 (min 1); dmgMul min .1, +.02/level, +.08/star; haste min 1; area min 1; crit .05; critDmg 1.5; speed 195; dash cap 60; swallow .65; dashCharges 1; pickup 100; slots 3(+1 at rank ≥5)/4/2; enemyHp min .25; sigStart rank ≥4 and stars ≥2; startWith rank ≥5 'bell'; lives stars ≥4; dashCd floor .4; max ×(1 + .08·(stars−1)) |
| power | .75, .2, .05, .25, .08, .1, .05, .04, .04, 60, .4, 45, 300, .4, 20, 16.5, 1.5 |
| daily | seed start 7, ×31, mod 2147483646, +1; multiplier 16807; mod 2147483647; 3 bounties |
| bountyReward | jade 60, stones 20, shards 3 |
| claimBonus | makeItem(3, 0, 3); 5 shards |
| randomShardHero | i ≥ 3; .5 |
| rank | rankWardAt 14; rankFirstPaid 6; echo at 1e6, step 1e5, pay jade 1500, stones 150, shards 5; all rankTable values above; rankGiveItem tier 1 + 2k + peril[k] |
| saves | savMaxBytes 2e6; savSafe 300,000 nodes, depth 24, strings 100,000; sav.id 10 characters, regex 1..24; undo shown 7 days; loaded notice 6e5 ms; link write after 1,200 ms (idle timeout 3,000); hold card 60 ms; notice 50 ms; base64 chunk 0x8000 |

The data.js tables (`STATS.roll`, `slots`, `uniques`, `bountyTypes.goals`, `realms`, `stageMods`) are already tables. They are dumped in `coop/content/json/`.

---

## K. PROPOSED GDSCRIPT MODULES

| File | Holds | Est. lines | Depends on |
|---|---|---|---|
| data/account/*.json | heroes (no closures; talent effect names), realms, stages, STATS, slots, rarities, rarityMul, uniques, bountyTypes, bountyReward, chart shape and content, rankTable as data, metaOldRanks, metaHeroBase, tierMul table | — | — |
| core/account/account_content.gd | loads the above; typed lookups | 120 | data |
| core/account/json_num.gd | `meta_int`, `meta_obj`, is-integral, a JS-exact `to_fixed2`, `js_round`, `u32` wrap for `\|0` | 80 | — |
| core/account/save_clean.gd | metaUp and metaSteps, metaRestore, metaHero, metaItem, metaBag, metaDaily, metaCounts, metaRankRefund, ext cleaners (arsenal, renown, vows, ascent, sav) in fixed order; key-order-preserving output | 320 | content, json_num |
| core/account/progress.gd | xpNeed, levelCap, starCost, rankIndex, isUnlocked, stageUnlocked, gainHeroXp, learned, nextPage(rng) | 90 | content |
| core/account/gear.gd | tierMul, rollRarity, makeItem(rng, id counter), plus curves, itemStats, gearTotals, enhanceCost, salvageValue, storeItem | 150 | content, json_num |
| core/account/chart.gd | build nodes and links; owned, state, spent, totals | 110 | content |
| core/account/hero_build.gd | buildHero, talent effects, metaWardCd, power | 150 | gear, chart, progress |
| core/account/bounties.gd | day string from ctx, LCG deal, track, progress, randomShardHero(rng) | 100 | progress |
| core/account/ranks.gd | perks (cached), run perks applied to hero stats and run_tune, settle and gifts, echoes | 140 | gear, progress |
| core/account/actions.gd | named actions (table below); returns account or a refusal | 260 | all above |
| core/save/save_store.gd | storage adapter; load with holds (newer, broken, stale); keep-old copy; set-aside | 150 | save_clean |
| core/save/save_file.gd | format-1 export/import, savSafe, savCheck, savCompare, savSummary, savGfxClean, save code W0/W1 (`Marshalls`, base64url fix-up, gzip `decompress_dynamic`), undo record | 260 | save_clean |
| view/ui/save_page, rank_page, rank chip, hold card | Control scenes | 300 | — |

### FUTURE NAMED ACTIONS

| Action | Arguments | Checks and refusals | Changes | Random | Date? | Called from (today) |
|---|---|---|---|---|---|---|
| ascend | hero | stars ≥5 → max; shards < cost or jade < cost → cost. **No isUnlocked check** | shards, jade, stars++, gainHeroXp(0) | — | — | hall `hallAscend`; followed by artArsFresh and a 2nd save |
| recruit | hero | missing; isUnlocked → owned; shards < 15 → cost | shards −15, recruited | — | — | hall `hallRecruit` |
| enhance | item id | plus ≥10; stones; jade | stones, jade, spent, plus++, track('forge', 1) | — | yes (daily rollover) | hall `hallActs.enhance` |
| salvage | item id (bulk = list; today one save per item) | not in bag; equipped; locked → returns 0 | bag minus item, stones += value | — | — | hall `hallSalvage`, `hallBulkSalvage` |
| equip | item id | not in bag | equip[slot] = id, or 0 if already worn | — | — | hall `hallActs.equip` |
| lock (hall.js) | item id | missing | locked toggled | — | — | hall `hallActs.lock` |
| open_item (hall.js) | item id | — | fresh = false | — | — | hall `hallOpenItem` |
| seen_all (hall.js) | — | — | every bag item fresh = false | — | — | hall |
| tree_buy | node id | not 'open'; jade < cost | jade, tree (rewritten) | — | — | hall `hallTreeBuy` |
| tree_respec | — | (none; hall skips when spent is 0) | jade += spent, tree = [] | — | — | hall `hallRespec` |
| claim_bounty | index, day | claimed; progress < goal (returns null) | claimed, jade +60, stones +20, shards +3 to the drawn hero | randomShardHero | yes | hall `hallClaim` |
| claim_bonus | day | bonus already paid; not all claimed | bonus, item (nextId) or stones, 5 shards | makeItem, then randomShardHero | yes | hall `hallClaimBonus` |
| daily_rollover (implicit) | — | day equal → none | daily replaced | LCG from the date | yes | daily() via track, bountyProgress, hallBadges (render, no save) |
| refund_ack (hall.js) | — | refund > 0 | refund = 0 | — | — | hall `hallRefundNotice` |
| arsenal_seen (hall.js, arts.js) | ids | — | arsenal.fresh filtered or pushed (max 64) | — | — | `hallHeroArts` (during render), `hallAscend`, `artArsEnd` |
| rank_settle (side effect) | hero | ledger | renown.paid/echo, jade, stones, shards, items | gift items | — | load, 'end', 'lobby' |
| vow_set / vow_clear (vows.js) | id, degree | cap, locked | vows.on | — | — | vows.js hallActs |
| bank (game.js + listeners) | run summary | — | D4 list | items already rolled in the run | yes (track) | end() |
| import_save / undo_load (saves.js) | text | savCheck | whole account | — | Date (undo stamp) | Save page |
| mark_seen (from the fight) | id | — | seen | — | — | arts.js mid-run |

### Port order for this part

| # | Step | Check |
|---|---|---|
| 1 | content JSON (B1, J) and loader | Node dump equals the JSON (unit test) |
| 2 | json_num helpers, including `to_fixed2`, `js_round`, `\|0` | 10,000 values compared with Node output (unit) |
| 3 | save_clean: metaRestore and ext cleaners | every fixture in `saves/fix/` (old-v1, v2, v3pre, v3final, v4pre, v5pre, now, empty, future, today-future) through Godot equals the Node `metaRestore` output, as parsed trees **and** as text with `sort_keys = false`; idempotent; adversarial cases from `online/map-fields/check.cjs` |
| 4 | progress, chart, gear (no random): tierMul, itemStats, gearTotals, treeTotals | unit tests with Node numbers. Example (measured, now.json): `itemStats(bag[0]) = {dmg: 22.043865883128113, pickup: 39.70300644332129, crit: 6.132603488686241, dash: 12.60909128514928}`; full-chart totals as in a2.cjs |
| 5 | hero_build | buildHero field by field (`==`) for 7 heroes × all fixtures. Measured: fresh hero 0 → max 100, damage 13, speed 195, dashCd 1.82; now.json hero 0 → dmgMul 2.6105283536938093, max 283. Power on fresh heroes: 448, 435, 493, 455, 448, 452, 476 |
| 6 | random users with an injected rng: makeItem, rollRarity, nextPage, randomShardHero | feed the same scripted value list to JavaScript (Math.random replaced) and Godot; compare items and draw counts (3/5/7/9/10) |
| 7 | bounties LCG | date vectors in E |
| 8 | ranks: perks, run perks, settle | unit tests; settle on fame ladders |
| 9 | actions | replay random action lists on each fixture in Node (scratch harness: `coop/content/load.cjs`) and in Godot with the same rng and clock; compare the resulting saves (accept check 3) |
| 10 | save_store and holds | unit: newer (`future.json` is never written over), broken (a cleaner throws), keep-old written once |
| 11 | save_file: format-1 file and W0/W1 code import | import files and codes produced by the JavaScript game (Node 24 has CompressionStream, so `savCode` can be driven from a vm) |
| 12 | bank with the run agent; buildHero inside the fight start | same-seed fight hash (check 1) |
| 13 | Save page, rank page, chips | by eye |

**What a Godot version must read to accept a JavaScript-era save:**
1. **The raw account JSON**, under key `mistbound.survival.v1` (web build on the same origin, via JavaScriptBridge), or inside a file. Every historical shape: v1 (`{jade, ranks[4], best, fame, wins}`), v2 (ranks[7]), v3pre, v3final, v4pre, v5pre, wave 8, saves.js era (no `v`), and `v:1`. It must apply `metaUp` step 0→1 and `metaRestore` with all five ext cleaners exactly. It must keep unknown keys and refuse `v > 1` as 'newer'.
2. **The file format 1:** `{app: 'wuxia-survivors-save', format: integer 1, saved: ISO string, summary, data: {'mistbound.survival.v1': object, 'mistbound.gfx.v1'?: object, 'mistbound.audio.v1'?: object, 'mistbound.survival.v1.unreadable'?: string}}`, applying every `savCheck` and `savSafe` rule. Unknown data keys are ignored. The file is pretty-printed with a 1-space indent; a held account is spliced in as raw text, which is still valid JSON.
3. **The save code:** `'W0' + base64url(UTF-8 JSON of the format-1 object)` or `'W1' + base64url(gzip(…))`. Whitespace is removed; the code must match `^W[01][A-Za-z0-9_-]+$` and be at most 4e6 characters. There is no `=` padding, and `-` and `_` replace `+` and `/`.
4. **Optionally** the undo key, the `.v0` copy and the `.unreadable` text; all are raw strings.

---

## L. ODDITIES (port as is; do not fix)

1. `recruit(2)` works on Shen Wu at rank 0 if he has 15 shards: shards are spent and `recruited` is set, but `isUnlocked(2)` ignores it. hall never offers it.
2. `ascend` does not check `isUnlocked`.
3. `makeItem` uses up `nextId` for items never collected, and for items salvaged at a full bag. `pick(s.bases)` is drawn even for legendaries.
4. `metaDaily` keeps `goal` unfloored and accepts any `day` string. One unknown bounty type nulls the whole record, and the bounties are re-dealt with claims reset.
5. `treeRespec` refunds today's prices, and `treeBuy` drops unknown ids without refund.
6. `gainHeroXp` at the cap keeps xp up to a full bar, so the next ascend levels up at once.
7. `savCompare` `sa.at | 0` wraps millisecond timestamps (measured). It only matters when runs, fame and `sav.n` are all equal within one lineage.
8. ranks.js 'end' calls `save()` before the final save, so `sav.n` rises by 2 in a run that pays a gift. The load-time `rankSettle` save and the `metaLoad` `ranks` write-back happen before saves.js exists, so they are unstamped and partial.
9. `hallBadges` calls `daily()` on every lobby render: a rollover without a save. `hallHeroArts` saves during a render.
10. `rankGiveShards(n, only)` gives nothing if the hero `only` is not unlocked, but the text still says it gave the shards.
11. `randomShardHero` can give shards to any hero, including locked heroes other than the first, and Shen Wu.
12. `rankPerk` caches by the fame value only.
13. hall.js `hallStageOpen` repeats the `peril[i−1]` test that `stageUnlocked` already makes (redundant).
14. The ranks 'start' handler sets `p.ward = true` even when `wardCd` is 0, a one-off ward. Vow 'breath' runs later and removes it.
15. `artArsKeep` (arts.js) still reads localStorage presence; after `metaSteps[0]` that matters only for an in-memory account built by the arts.js ext `fresh()` (keep null).
16. Dead code or no port value: the hero portrait gate; `savText`'s random marker; IndexedDB and the linked-file code (browser-only); `metaOldRanks` refund is still needed for v1/v2 saves.

---

## M. NOT READ / NOT CHECKED

- I did not run Godot. Godot JSON float formatting on stringify (for example whether 3.0 prints as "3.0") and whether `decompress_dynamic` reads the browser's gzip are **not checked**.
- I did not run `savCode`/`savUncode`, the File System Access code or the storage event.
- game.js: I read only start, end, runBank, runTrack, jadeReward, the drop, chest and boss-loot functions, and tier. I did not read the tick (what runs while paused), `runSweepField` or `runGainItem`.
- hall.js: I read only the call sites listed. vows.js and ascent.js: only their cleaners and their prestart, start, bank and end hooks. arts.js: only the arsenal and listener-registration parts. hud.js: only grep hits.
- `manualIds` was measured in the Node harness (6 manuals); the window-load rebuild did not run there.
- The line split of rules against page code is estimated by reading, not counted.

Scratch scripts are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/account/`:
- a1.cjs: fixtures, tables, chart nodes, buildHero.
- a2.cjs: daily dates, draw counts, buildHero on now.json, toFixed.
- a3.cjs: key-order differences against the gold files.