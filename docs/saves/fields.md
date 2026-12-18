**map-fields report: what is saved, its history, and where backwards compatibility is weak**

**Short answer**
- **Size.** The account has 21 top-level fields: 16 set in meta.js `metaFresh`/`metaRestore` and 5 added through `metaExt` (arsenal, renown, vows, ascent, sav).
- **No device data in the account.** Two fields do depend on this computer's clock or storage: `daily.day` (local date) and the `arsenal.keep` migration (it checks whether localStorage holds a save).
- **Six save shapes exist.** Each can be recognised from its shape. I checked the rules against the four saved files and a current save: all were classed correctly.
- **`metaRestore` is idempotent.** It is stable on all four old saves and on six adversarial inputs.
- **Biggest current risk: older code silently damages newer saves.** I measured it: a wave-8 save opened in the v4pre or v2 build and saved once loses heroes 4-6 and the tribulation records of stages 4-6, with no warning. Today's code will do the same to saves from any future build, because `metaLoad` has no version check.
- **Main forward risks:**
  - Many fields mean something only by their position in an array: `heroes[i]`, `peril[i]`, `vows.best[i]`, `ascent.best[i]`, `ascent.hero[i]`, `renown.paid` (a realms index), and the Meridian Chart ids (`blade_t3` = branch plus slot).
  - Several cleaners cut off data they do not recognise: unknown gear slot, unique, vow or bounty type, and values above today's maximum.

I changed nothing in the game. My scratch scripts are in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/online/map-fields/ (check.cjs, bag.cjs, rules.cjs, rich.json).

---

## 1. Every field of `account` today

Categories: P = PROGRESS (must be held by the server later), S = SELECTION, D = DISPLAY, DEV = DEVICE.

"Cleaning" is what `metaRestore` (meta.js:96) or the field's `metaExt` clean function enforces. `metaInt` floors the number and clamps it, and gives the fallback if the value is not a finite number.

### Core fields (owner meta.js `metaFresh` line 13, `metaRestore` line 96)

| Field | Type, and cleaning | Purpose | Cat |
|---|---|---|---|
| jade | int ≥0, no upper limit | Main currency | P |
| stones | int ≥0, no upper limit | Spirit Stones, used for forging | P |
| fame | int ≥0, no upper limit | Renown. Drives rank (`rankIndex`) and, through it, stage, hero and vow unlocks | P |
| wins | int ≥0 | Masters defeated (record) | P |
| best | int ≥0 | Longest survival in seconds (record) | P |
| heroes[] | array. Its length is the roster length; extra records past the roster are kept (`concat`). Each entry, via `metaHero`: level 1..stars×10, xp int ≥0 (no cap), stars 1..5, shards int ≥0, recruited bool. **Unknown sub-fields are kept.** | Hero progress, by index into data.js `heroes` | P |
| bag[] | items via `metaItem` (line 54): **an item whose slot is unknown is dropped**. id int (0 or duplicate gets a new id), rarity 0..4, tier 1..99, plus 0..10, spent ≥0, affixes = [stat key that has `roll`, value clamped 0.1..2], name any non-empty string, locked bool, fresh bool, unique kept only if it is in `uniques[slot]`. **Unknown sub-fields are kept.** | Gear | P (locked = S, fresh = D) |
| nextId | int ≥ max(saved value, highest item id + 1) | Item id counter | P (bookkeeping; the server must own it) |
| equip | {charm, robe, boots, pendant}: an id only if a bag item with that id and slot exists, else 0. **Slots not in `slotIds` are dropped.** | Worn gear | S |
| pages | {anyKey: finite number ≥0}. Keys are not checked against arts; fractions allowed | Manual pages found, keyed by art id | P |
| peril[] | **length = `stages.length` (6)**, each int 0..10 | Highest tribulation unlocked per stage. Since v5pre, `peril[i-1] ≥ 1` also gates stage i (meta.js `stageUnlocked`) | P |
| daily | null, or {day: any string, list: [{type: a known `bountyTypes` id, goal > 0 (**kept raw, not floored**), claimed bool}], stats: counts, bonus bool}. **If any entry fails, the whole record is set to null.** | Today's bounties and claims | P (day comes from the device clock) |
| totals | {runs, kills, elites, items, bosses} plus **any other non-negative number key** | Lifetime counters. saves.js `savCompare` and `savEmpty` rely on runs | P |
| tree[] | unique strings. **Not checked against the chart** | Meridian Chart nodes owned (positional ids such as `blade_t3`) | P |
| seen | {anyKey: true}, kept for truthy values only | Codex: arts, unions (`fus:`) and awakenings (`awk:`) seen. Read only by hall.js | D (a collection record; gives no power) |
| refund | int ≥0, plus the computed refund for an old `ranks` field | Jade already credited and waiting for the one-time notice; hall.js sets it to 0 | D |
| ranks | **deleted**; converted into jade and refund | v1/v2 linear upgrades | (gone) |

### Fields added through `metaExt`

| Field (owner) | Type, and cleaning | Purpose | Cat |
|---|---|---|---|
| arsenal (arts.js:240) | {v forced to 1, keep: unique strings (max 64) or **null**, fresh: unique strings (max 64) or []}. Ids are not checked against `arts`. A fresh account gets keep:[]; an old save gets keep:null, which `artArsKeep` later turns into the 12 old arts **if localStorage holds a save** | keep = arts unlocked by old rules (grandfathered); fresh = "New" badges | keep P, fresh D |
| renown (ranks.js:39) | {paid: int 6..`realms.length-1` (29), default 6; echo: int ≥0}. `rankSettle` (ranks.js:74) also lowers paid to the current rank and echo to the Echoes earned | Ledger of one-time rank gifts and Echoes already paid | P |
| vows (vows.js:29) | {on: {known vow id: degree 1..pts.length}, then `vowTrim(on,30)`; best: **always exactly 6 entries**, int 0..60; seals: {known vow id: 1..pts.length}}. Unknown vow ids are dropped | on = sworn vows; best = top vow points per stage; seals = record per vow | on S; best and seals P |
| ascent (ascent.js:19) | {best: int 0..9999, length max(6, stages.length); hero: int 0..9999, **length = heroes.length (after the portrait gate)**; climbs, floors: int ≥0} | Ascent records per stage and per hero | P |
| sav (saves.js:27) | {id: matches /^[a-z0-9]{1,24}$/, else ''; n, at, play: int ≥0}. Written by `savOnWrite` on every `metaWrite` | Lineage id, save counter, last save time, play seconds | Sync metadata. play is a record. at and play come from the device clock |

**Top level:** any key the code does not know passes through untouched, in any shape (I checked: `futureField` survived every build). Nothing in the account holds graphics, sound, a last-opened page or a last-chosen hero or stage. The chosen hero, stage and tribulation are not persisted at all.

**Meaning that lives only in code, not in the save:**
- Arsenal unlocks are derived from hero level and stars; only `keep` is stored.
- Prices (`starCost`, `enhanceCost`, tree node `cost`) are not recorded per purchase. `treeRespec` refunds today's price, and salvage refunds from `spent` stones only. If a price changes, refunds change with it.

## 2. Other storage

| Store | Content and cleaning | Cat |
|---|---|---|
| `mistbound.gfx.v1` (r3core.js `r3Gfx`; added in v4pre) | {mode '3d'/'2d', quality high/medium/low, shadows, post, cine (bool), camera far/near/close, zoom 0..2, fps 'auto'/'display'/29..400, fpsShow bool, v (settings version, 2)}. r3core.js cleans most of these; saves.js `savGfxClean` cleans a file import | DEV |
| `mistbound.audio.v1` (sound.js `sndKey`, `sndLoad`; added in wave 8) | {master, music, effects: 0..1, mute bool} | DEV |
| `mistbound.saves.v1` (saves.js `savSet`) | {first: bool (first-run card dismissed), loaded: time of the last load from a file} | DEV/D |
| `mistbound.saves.undo` (saves.js `savApply`, `savUndo`) | {at, keys: {the 4 storage keys as raw strings}, after: {id, runs, fame}}. A full previous account, read through `metaRestore` | A copy of P. On a server this becomes a server-side rollback |
| `mistbound.survival.v1.unreadable` (meta.js `metaSetAside`) | The raw text of a save that failed to parse. Overwritten by the next failure | A copy of P |
| IndexedDB `mistbound-saves` v1, store `kv`, key `link` (saves.js `savIdb`, `savStore`) | A `FileSystemFileHandle` for the linked save file | DEV |

## 3. History

| Build | Where the save is handled | Account fields | Change |
|---|---|---|---|
| mist-backup (v1) | game.js:32-36. `Object.assign(account, parsed)`, no cleaning | jade, ranks (4 entries: life, power, speed, reach), best, fame, wins | — |
| v2 | meta.js `freshAccount` plus per-field merges, little checking | + stones, heroes (4), bag (items without locked/fresh), equip (4 slots), pages, nextId, peril (3), daily, totals. ranks grows to 7 (`paths`) | Added |
| v3pre | meta.js `metaFresh`/`metaRestore`/`metaLoad`, field-by-field cleaning (today's design) | ranks **removed** and refunded as jade (`metaRankRefund`, written back at once); + tree, seen, refund; items gain locked and fresh. heroes still cut to the roster length | Renamed/removed |
| v3final | meta.js identical in shape | Meaning changes only: `starCost` ★3/★4 jade 400/900 → 1500/4000; `tierMul` linear → logarithmic; plus bonus curve; enhance jade × tier; dash cooldown floor. The same stored tier and plus now give different power | Changed meaning |
| v4pre | meta.js **identical to v3final** (3D renderer added) | Same as v3final. The gfx key appears | — |
| v5pre | meta.js | peril grows to 6, heroes to 7 (portrait gate; extra records kept with `concat`). `peril[i-1] ≥ 1` now also gates stage i | Changed meaning |
| wave 8 (git HEAD 2b3c237 and 1be8a18) | + `metaExt` | + arsenal (also in `metaFresh`), renown, vows, ascent. Base hp 80 → 100 (meaning). Audio key appears | Added |
| today (saves.js, not committed) | `metaWrite` calls `savOnWrite` | + sav | Added |

**How today's `metaRestore` handles each build** (measured on the four files):
- **v2 file:** ranks [2,0,0,0,0,1,0] become a refund of 90 jade (19,950 → 20,040, refund 90).
- **All four files:** heroes are padded to 7, peril to 6; arsenal {keep:null}, renown {paid:6}, fresh vows, ascent and sav are added. Nothing is lost (old.cjs and test.cjs check the same).
- **A v1 save** (no file exists; I reasoned it from the code): ranks of length 4 are refunded at 10+30r per rank (the first four entries of `metaOldRanks`), and everything else is filled fresh.

**Proposed schema numbers, with the rule that recognises each unnumbered save** (apply in this order):

1. **schema 1 (v1):** `Array.isArray(a.ranks) && !Array.isArray(a.heroes)`
2. **schema 2 (v2):** `Array.isArray(a.ranks) && Array.isArray(a.heroes)`
3. **schema 6 (saves.js):** `'sav' in a`
4. **schema 5 (wave 8):** `'arsenal' in a`
5. **schema 4 (v5pre):** `Array.isArray(a.peril) && a.peril.length >= 4`
6. **schema 3 (v3pre, v3final, v4pre):** everything else (no ranks, has tree, peril length 3)

7. **Schema 7:** the first save that carries an explicit `schema: 7` field. A number found in the save is used as is.

Results (rules.cjs): old-v2 → 2, old-v3final → 3, old-v4pre → 3, old-v5pre → 4, rich.json (a current save) → 6, a synthetic v1 shape → 1.

**Caveat: mixed shapes.** A save that an *older* build rewrote can carry new keys with old lengths. For example, after v4pre writes it, the save still has sav and arsenal, but peril has length 3 and heroes length 4. The rules call that schema 6. A "downgraded" check is needed (peril or heroes shorter than that schema always wrote). Recording `schema` and `minReader` in the save fixes this from now on.

## 4. Weak points for backwards compatibility, each with a concrete failure

1. **Values tied to array position.**
   - `heroes[i]`, `ascent.hero[i]`, `arts` `def.hero`, `metaHeroBase[i]`, and the `isUnlocked` rule (i<2 free, i===2 at rank 1).
   - Failure: insert a hero at index 1, and Mei Lan's level, stars and shards go to the new hero. Mei Lan inherits Shen Wu's record and now needs rank 1.
   - Hero order has only ever been appended so far (I checked v2 and v5pre), but nothing enforces it.

2. **`peril[i]` and stage order.** Insert a stage at index 3: the old Reedmist Ferry tribulation now belongs to the new stage, and `stageUnlocked` gates stages by `peril[i-1]`, so a stage can open or lock wrongly.

3. **`vows.best` is fixed at 6 entries** (vows.js:29 maps over `[0..5]`), unlike `ascent.best`. Add a 7th stage, and every load drops its vow record, even in the new build itself.

4. **`ascent.hero` is cut to `heroes.length` after the portrait gate** (meta.js line 6). If `avatar(5)` fails once (a figures.js bug), heroes.length becomes 5 and the Ascent records of heroes 5 and 6 are lost at the next save. `heroes[]` itself keeps them (`concat`).

5. **`renown.paid` is a realms index, clamped to `realms.length-1`.** A future build adds realms 30-35 and the player reaches 33 (paid = 33). Today's code clamps paid to 29. Back in the new build, `rankSettle` pays gifts 30-33 a second time. Inserting a realm mid-table shifts every gift (data.js says "append only", but nothing enforces it).

6. **Tree ids are positional (`branch_slot`), and `treeBuy` rewrites `account.tree` from `treeOwned()`, which drops unknown ids.** A future node `blade_t6` is bought, then an older build buys any node: `blade_t6` is gone with no refund. Reshaping a branch silently changes what a stored id gives. Refunds use today's `cost`, not the price paid.

7. **Unknown gear slot: the whole item is deleted** (`metaItem` returns null), and the `equip` entry is dropped. A future 'ring' slot, opened in today's build: every ring is gone after the next save.

8. **Unknown unique: `delete it.unique`.** The item stays rarity 4 with the unique's name but without its power, permanently.

9. **Affix with an unknown stat: the affix is dropped.** Values outside 0.1..2 are clamped.

10. **Higher limits in a future build are clamped by older code.** stars above 5, level above stars×10, peril above 10, tier above 99, plus above 10. Example: a future ★6 at level 60 comes back as ★5 at level 50.

11. **One unknown bounty type nulls the whole `daily`.** The bounties are re-dealt and their claimed flags reset, so the same day's rewards can be claimed again.

12. **Unknown vow ids are dropped from `on` and `seals`**, and `vowTrim(on, 30)` hard-codes the cap of 30.

13. **The `arsenal.keep` migration depends on localStorage, not on the save** (`artArsKeep`). A server running `metaRestore` on a pre-wave-8 save would resolve keep to [] and deny the 12 grandfathered arts. `metaRestore(x)` alone also leaves keep:null.

14. **Fields with no real cleaning:**
    - unknown top-level keys (any shape);
    - unknown sub-fields of heroes and items;
    - `pages` and `seen` keys (an art renamed in an update orphans its pages);
    - `totals` extra keys;
    - `daily.day` (any string) and `daily` goal (not floored: 2.5 is kept);
    - `arsenal` ids;
    - item name (any text);
    - affix count and duplicate affixes;
    - a unique on an item below rarity 4;
    - no upper limit on currencies.

15. **Ids that can be reused.** If `nextId` is missing or low, it becomes the highest item id + 1, so the id of a salvaged highest item is handed out again (bad for any server log). `sav.id` comes from `Math.random` in the client.

16. **An exception inside `metaRestore` throws away the whole save.** `metaLoad` catches it, sets the raw text aside under `.unreadable`, and returns `metaFresh()`. The next `save()` then overwrites the real key. One bug in a future cleaner therefore looks like total loss, recoverable only by hand. (The `metaExt` cleaners are protected by try/catch; the core lines are not.)

17. **Today's `savCheck` refuses a format-1 file that has an extra storage key** (`Object.keys(d).some(k => !savKeys.includes(k))` → "damaged"), instead of ignoring the key. A future build that adds a storage key to the file breaks loading in today's build, even though format is still 1.

## 5. When older code loads a save written by newer code

No build has a version check on the localStorage path. `metaLoad` just runs its own `metaRestore`:
- v2 does `Object.assign` and then cuts arrays to its own lengths;
- v3pre, v3final and v4pre run their own `metaRestore`, which **cuts `heroes` to the roster length** (no `concat`) and cuts `peril` to 3;
- unknown top-level keys survive in every build.

Nothing is written until the old build's first `save()`, but almost any action saves (run end, equip, buying a node). Builds older than saves.js do not stamp `sav`, so `sav.n` and `sav.at` go stale while progress changes. `savCompare` uses runs and fame first, so this is mostly harmless.

**Measured worked example** (check.cjs):
- **The save:** I built a current save: 7 heroes all level 15 ★2, with Gu Feng, Su Wanqing, Lu Mo and Yan Zhaoxue recruited; peril [3,2,2,1,1,1]; 6 tree nodes; vows, ascent and sav filled; an unknown `futureField`. I seeded it into each old build, called `save()` there, and loaded the result back into the current build.
- **v4pre (and v3final):** no page errors and no warning. The written save had heroes 7 → 4 and peril → [3,2,2]. Back in the current build:
  - heroes 4-6 were reset to level 1 ★1, not recruited: their levels, stars, 7 shards each and the 15-shard recruitment are lost;
  - peril became [3,2,2,0,0,0], so Frostbell Monastery and Jade Gate Frontier are locked again (`stageUnlocked(5)` = false);
  - jade, fame, bag, tree, arsenal, renown, vows, ascent, sav and futureField survived (`sav.n` stayed at 7).
- **v2:** the same loss, plus `ranks:[0,0,0,0,0,0,0]` was added. On return this gave a refund of 0, which is harmless.
- **v5pre:** nothing lost. The only change was `locked:false` and `fresh:false` added to items, which came from how my test created them.

**Today's code is the "older code" for every future build:**
- **localStorage path:** items 4 to 12 above apply silently.
- **File path:** `savCheck` refuses `format > 1` cleanly. A future file that stays format 1 but changes the account loads through today's `metaRestore`, and the comparison dialog says nothing about what is cut.
- **Linked file:** `savLinkWriteNow` refuses to write to a file it cannot read (good). But a readable newer file that today's account counts as behind gets overwritten with the downgraded data.

## 6. Idempotence (run in headless Edge, current build)

For each old save, `JSON(metaRestore(x))` equals `JSON(metaRestore(JSON.parse(JSON(metaRestore(x)))))`, and also equals `metaRestore` run on the restored object itself:

| Save | Idempotent | Notes |
|---|---|---|
| old-v2 | yes | 21 keys; jade 20,040 in both passes, so the refund is applied once |
| old-v3final | yes | |
| old-v4pre | yes | |
| old-v5pre | yes | |

I also tested adversarial inputs, all idempotent:
- duplicate and missing item ids with `equip` pointing at a duplicate;
- level 40 with no stars;
- negative or fractional or out-of-range numbers in peril, vows, renown, sav, arsenal, tree, seen and daily;
- a full ranks array (refund 3,110 jade once);
- an unknown top-level key and an 8th hero record.

A fresh live account also round-trips unchanged.

**Two caveats:**
- **Idempotent only within one build.** Restoring in an older build and then a newer one is not neutral (section 5).
- **The live in-page account can differ from its restored form** until it is reloaded. Example: `arsenal.keep` null versus the 12 arts that `artArsKeep` sets in memory.

## Not checked

- v1 behaviour was reasoned from the code; no v1 save file exists.
- I did not check whether manual and art ids (the keys of `pages` and `seen`) were renamed between v2 and today.
- I did not check what v1 code does with a current save beyond reading it: `Object.assign` keeps every field and re-adds `ranks:[0,0,0,0]`.
- I did not run the full save suite (test.cjs) or the progression selftest.
- Other agents are editing files now. Line numbers were re-checked just before writing (meta.js `metaRestore` 96, `metaLoad` 124; saves.js `savCheck` 142).