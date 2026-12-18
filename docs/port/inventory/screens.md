# Screens inventory for the Godot port (label: screens)

**Scope.** Everything the player sees and touches outside the 3D picture: the HUD and the run overlays (choices, pause, results, help and the Ascent panels) in hud.js and ascent.js; the Sect Hall lobby with its 9 pages and every dialog (hall.js, plus the page halves of vows.js, ranks.js, ascent.js and saves.js); portraits (figures.js); the 2D backdrops (land.js, peaks.js); index.html and the 4 CSS files.

**Size (measured with wc -l).** hud 1009, hall 1072, figures 332, land 224, peaks 101, index 84, CSS 1281 (style 586, hud 385, w8 264, saves 46), saves 680, vows 276, ascent 436, ranks 167, arts page/draw part about 610 (the drawing at about lines 1607-2113, plus about lines 409-504). The rules hidden inside these files come to roughly **700 lines** (vows about 190, ascent about 250, ranks about 110, saves file checks about 145, hud/hall about 60). The remaining **roughly 6,000 lines** are page code, drawing and CSS (read, approximate).

**Most likely to go wrong.** The screens make rule decisions themselves. The card hand is dealt with `Math.random` at the moment the panel opens, not when it is queued. Reroll, banish and the Ascent rest gifts deal again from the same random stream. Rendering the lobby writes the account (`daily()`, `arsenal.fresh`, the rank gifts). And the fight reads the window size (`W`, `H` from land.js). If these are not moved into core/, both the per-second hash check and the account check will fail.

---

## A. Every screen, overlay, panel and pop-up

Containers (read, index.html): `<canvas id="gl">` (3D), an unnamed `<canvas>` (2D; in 3D mode it is a transparent overlay drawn on top), `#hall` (lobby), `#hud` (in-run, hidden in the lobby), `<dialog id="overlay">` (run overlays and Help; JS name `modal`), `<dialog id="hallDialog">` (lobby dialogs).

Fight states (read, game.js): `ready` (lobby), `running`, `paused`, `choosing`, `over`. `tick()` only advances while `running`.

### A1. Lobby shell — hall.js `hallBuild`, `hallChrome`, `hallNav`, `hallBadges` (read)

| Item | Shows / source | Control → function |
|---|---|---|
| Brand | "山 Mistbound · Sect Hall" (literal) | none |
| Jade pill | `account.jade`. Full number, or `hallShortNum` on phones (`.n-short`) | none (tooltip only) |
| Stones pill | `account.stones` (same formatting) | none |
| Rank pill | `'✦ '+realms[rankIndex()][1]` | `nav` → `hallOpen('ranks')`, or `'records'` when no Ranks page is registered |
| Gear button `#gfx` | svg icon | `gfx` → `hallSettings()` (A11) |
| "?" button | none | `help` → `hudHelp()` (A12) |
| Nav rail | `hallAllPages()`: 7 built-in pages (court 院, heroes 侠, armory 器, tree 脉, library 书, bounties 榜, records 录) plus extension pages ranks 名 (ranks.js) and saves 存 (saves.js). That is 9 pages, so the `.many` compact layout is used (more than 7) | `nav` → `hallOpen(id)` |
| Nav badges | `hallBadges()`: heroes = count of `hallHeroAction(i).ready`; armory = count of `bag[].fresh`; tree = dot if any node is `open` and affordable; bounties = claimable contracts + 1 if the bonus is claimable; saves = `'!'` if `metaHold`, otherwise a dot if `!persistent` or link state is prompt/hold/error; ranks = none | none |
| Flash line | `hallFlash(msg)`: text, hidden after 2.6 s | none |
| Page host `#hallPage` | `hallRenderPage()` keeps each `[data-scroll]` scroll position and the focused `[data-act]` button across re-renders | none |

- **Input:** `hallClick` (any `[data-act]`) → `hallPress` → `hallActs[act](arg, el, event)` emits one `ui` event per press (`hallSay`).
- **Keys:** `hallKey` — Esc closes the item drawer, else deselects the tree node. Tree: arrows pan by 60, `+`/`=`/`-` zoom, Enter/Space selects a node. A repeated Enter on "?" is swallowed.
- **Pointer:** `hallPointerDown`/`Move`/`Up` and `hallWheel` (tree only).
- **Re-render:** the whole lobby re-renders (`hallRefresh`) after every action.
- **Fight:** none (state `ready`).

### A2. Courtyard — `hallCourt`, `hallTrial`, `hallBeginButton`, `hallCourtExt` (read)

| Shows | Source |
|---|---|
| Big figure | `avatar(chosen)` (SVG), replaced by the live 3D showcase (`r3lMount`) when 3D is on; greyed when locked |
| Roster of 7 buttons | per hero: `avatar(j)`, `'★'+stars+' Lv'+level` or "Locked", dot if `hallHeroAction(j).ready` |
| Name, stars | `heroes[i].name`, `hallStars(acc.stars)` (5 stars, unfilled shown dim) |
| Level line | `hallLevel(i)`: `'Level L / cap'`, where cap = `levelCap(acc)` = stars×10; bar = xp/`xpNeed(level)`, full at the cap |
| Power | `power(buildHero(i))` (meta.js) |
| Signature weapon | glyph of `arts[h.weaponId]` + `h.weapon` text |
| Trait | `h.trait` |
| Trial cards (6, in 2 rows) | per stage: glyph/colour from `hallStageLook`; name `stages[i]`; subline = `'Tribulation N open'`, "Master undefeated", `stageInfo[i]`, or the lock text `hallStageLock(i).short`; 锁 when locked; tooltip = full lock text |
| Tribulation stepper | "No tribulation"/"Tribulation N"; `stageInfo[stage]`. Info line: `'Foes ×'+runPerilHp(peril)+' health, ×'+runPerilDmg(peril)+' damage · gear tier '+(1+stage*2+peril)`; or "No tribulation · gear tier …"; or "Defeat this trial's master to unlock tribulations" |
| Extension chips (order measured: ranks, vows, ascent, saves) | ranks: `rankTitle()` + progress bar → `rankOpen` (Ranks page). vows: locked chip, or `'Vows · P pts · +X%'` with a mini strip of sworn vows and a "Vows sleep until this master has fallen once" note → `vowOpen` (A13). ascent: `'Ascent · best floor N'`, "no climb yet", or "Ascent: reach Summit Seeker" → `ascInfo` (A14). saves: "Not saving" (`savHoldOpen`), "Reconnect save file" (`savLinkReconnect`), "Your save file has more progress" (`savLinkResolve`), "Save file problem" (`savLinkErrOpen`), first-run card "Played before? Load your save" (`savFirstOpen`) with × (`savFirstNo`) |
| Begin button `#begin` | unlocked hero: "Enter the courtyard →" plus note "Survive 3:00, then defeat the master…". Locked recruitable hero: "Recruit X" (disabled until `shards>=recruitCost`), note `'s / 15 shards · shards come from…'`. Shen Wu locked: disabled "锁 Reach Disciple rank · 75 Renown", note "Earn Renown by defeating foes." |

| Control | Function |
|---|---|
| roster button | `hero` → `selectHero(i)`: sets `chosen=i` (even when locked) and `p=buildHero(i)` |
| trial card | `stage` → only if `hallStageOpen(i)`: `stage=i`; `peril=min(peril, account.peril[stage])` |
| − / + | `peril` → `peril=clamp(peril+d, 0, account.peril[stage])` |
| Begin | `begin` → ignored if a real click comes within 500 ms of `hallShow`; else `hallBegin()`: `start()` if unlocked, else `hallRecruit` if ready |

Fight: none. Starting a run hides the lobby.

### A3. Wanderers — `hallHeroes`, `hallHeroTop`, `hallHeroStats`, `hallLevelTrack`, `hallStarTrack`, `hallHeroArts`, `hallAwakenLine` (read)

| Panel | Shows (source) | Controls |
|---|---|---|
| Roster (7 cards) | portrait, name, stars + "Level L", or the recruit note / "Locked"; dot if ready | `hero` → `selectHero` |
| Hero top | big portrait (3D showcase when on), `h.weapon`, name, stars, trait, level text and xp text (`hallLevel`), `acc.shards+' '+name+' shards'` | `recruit` → `hallRecruit(i)` (`recruit()` then the A15 dialog). `ascend` → `hallAscend(i)`: `ascend()`, then `artUnlocksBetween` → `artArsFresh` + `save()`, then a flash. Shows "★★★★★ Fully ascended" or a locked label. "Train in the courtyard →" → `nav court` |
| Attributes (12 cells) | from `buildHero(i)`: Power, Damage (`damage×dmgMul`), Health, Crit (`min(.75,crit)`% ×critDmg), Reduction (`min(60,armor)`%), Attack speed ×haste, Area ×area, Move speed, Wind Step `dashCd`s (×charges), Revives `lives`, Pickup, Art slots w·p·i | none |
| Level track | bar from level 1 to `levelCap({stars:5})` = 50; talent marks `h.talents[[lvl,name,desc]]`; arsenal level-unlock marks (`artArsenal(i)` level-only unlocks); cap marker; fixed note "+2 health and +2% damage per level…"; talent list with ✓ / "Lv N" / far | none |
| Star track | ★1 fixed text, then `starPerks` ★2-★5 (★3 replaced by `h.signature`); cost `starCost(s-1)` shards + jade; classes on/next | none |
| Arsenal | `artArsenal(i)` rows: slot name (`artArsSlot`), unlocked/"unlocks at ★s / hero level L", progress, New marker (`hallArsNow`). Unions: named only if `seen['fus:id']` or unlocked, else "Unknown union". Awaken line: `'Max level + '+catalyst+' → '+(seen['awk:id']?name:'???')` | none |
| Extension (ascent) | "Best Ascent: floor N" (`account.ascent.hero[i]`) | none |

### A4. Armory — `hallArmory`, `hallWorn`, `hallBag`, `hallItemPanel`, `hallCompare`, `hallBulkSalvage` (read)

| Part | Shows | Controls |
|---|---|---|
| Tools | `'Bag n / 60'` (`bagCap`) | "Mark N new as seen" (`seenAll`: all `fresh=false`, then `save`); "Salvage…" (`bulk` → bulk dialog) |
| Equipped | 4 slots (`slots`: charm/robe/boots/pendant): tile + name + `+plus` coloured by rarity, main stat `fmtStat(s.main, itemStats(it)[main])`; empty: `'Empty · '+STATS[main].name+' slot'` | row → `item` → `hallOpenItem` |
| Combined bonuses | `gearTotals().t` in STATS order (`hallStatList`) | none |
| Legendary effects | `gearTotals().u` → `uniqueList` name + desc | none |
| Bag | filter chips (All + 4 slots), sort chips (Rarity/Tier/Newest via `hallSorts`); unequipped items only | `slot`, `sort` (UI state only), `item` |
| Item tile (`hallTileHtml`) | slot glyph, `T`+tier, `+plus`, 锁 when locked, NEW when fresh, rarity colour; legend frame at rarity 4 | none |
| Item drawer | name, `rarity name + slot + Tier (+Equipped)`; stats from `itemStats` (first one = main); legendary desc; compare with the worn item (▲/▼ for differences ≥0.05; gains/loses unique) | `equip` (`equip(it)`); `enhance` (disabled unless `plus<10` and both costs are affordable; `enhanceCost`); `lock` (toggles `it.locked`, then `save`); `salvage` (disabled if worn or locked; a confirm dialog when rarity≥3 or plus>0); ✕ / scrim (`itemClose`); Esc |
| Opening an item | `hallOpenItem`: sets `it.fresh=false` and calls `save()` | none |
| Bulk salvage dialog | 3 tiers: Common only / Fine and below / Rare and below, each with the item count and the stones it gives (`salvageValue`); Cancel | each tier salvages every unequipped, unlocked item with `rarity<=max` |
| Salvage confirm | "Break down X?" / "This Epic item is gone for good." | "Salvage for ◈+N" → `hallSalvage`; "Keep it" |

### A5. Meridians — `hallTree`, `hallTreeSvg`, `hallTreeNode`, `hallNodeDetail`, pan and zoom functions (read)

| Part | Shows | Controls |
|---|---|---|
| Chart (SVG) | 79 nodes (measured) from `treeNodes` at x,y; 4 range rings; links (owned/open/locked colouring by branch); branch labels outside the farthest node; node size by kind (root 30, minor 13, major 19, keystone a 30 diamond); states owned/open/locked; afford pulse; selection ring | tap/click a node → `hallSelectNode`, on pointer **release** on the same node with under 7 px of movement (a real click is ignored via `e.detail>0`); drag pans (`hallPan`); 2-finger pinch; wheel zooms ×exp(-dy×0.0016); zoom clamped 0.8-4 |
| Zoom box | none | `zoom` ×1.35 / ÷1.35; `fit` (reset view); start zoom k=1.4 on screens ≤760 px wide |
| Side panel | Jade available, Invested (`treeSpent()`); node detail: branch · kind, name, desc, stats; action = "✓ Opened" / "Sealed" (disabled) / "Need ◆ X more" (disabled) / "Open for ◆ cost" | `buy` → `hallTreeBuy` → `treeBuy(id)` |
| Branches | 6 chips (`treeBranches`: Blade, Wind, Fortune, Sect, Body, Spirit) | `branch` → `hallFocusBranch` (centre on the mean of the branch's nodes, k=1.9) |
| Totals | `'Total bonuses · '+(owned-1)+' / 78 opened'`, `treeTotals()` | "Reset the chart" (disabled if nothing spent) → `hallRespec` dialog → `treeRespec()` |

### A6. Library — `hallLibrary`, `hallLibCard`, `hallUnionHtml`, `hallManuals` (read)

| Shows | Controls |
|---|---|
| "Discovered k / (53 arts + 18 unions)", counted by `account.seen[id]` and `seen['fus:'+id]` | none |
| Tabs: Weapons (28) / Passives (20) / Inscriptions (5) / Unions (18) / Manuals (6) (measured), each with a seen count (manuals: learned count) | `lib` (tab) |
| Art card: glyph (locked if unseen, awake ring if `seen['awk:']`); tags (Signature, "X only", Manual, Locked, "max N"); name or "Undiscovered"; desc or a hint (manual / signature / hero-only / unlock text); awaken line; expanded: `levels[]` list and the "Awakens …" catalyst line | `libOpen` (toggle; disabled when unseen) |
| Union card: name or "Unknown union", desc, parts "· both awakened", "Sealed until …" | none |
| Manual card: `n/3 pages` or "Learned · offered in runs", bar | none |

### A7. Bounties — `hallBounties`, `hallClaim`, `hallClaimBonus` (read)

| Shows | Controls |
|---|---|
| Header "New contracts every day · renew in Hh Mm" (local midnight − now) | none |
| 3 contracts from `daily().list`: glyph from `hallBountyGlyph[type]`, `bountyTypes[type].text(goal)`, bar `bountyProgress(b)/goal` (seconds shown as minutes), reward "◆60 · ◈20 · 3 hero shards" | "Claim" (`claim k` → `claimBounty`; flash names the shard hero). If the day rolled over: `hallClaimFailed` → "New contracts have arrived" |
| Bonus: "Complete all three" → Epic+ item and 5 shards; pips | "Claim reward" (`bonus` → `claimBonus`) → dialog with the item tile, the name, "bag was full, so it was salvaged", "+5 X shards"; "View in the armory" (`hallOpen('armory')` + `hallOpenItem`) / Close |

### A8. Records — `hallRecords` (read)

| Panel | Shows |
|---|---|
| Ranks | current rank; `fame / next` Renown bar; the 5 ranks around the current one (k±2) from `realms`; "All 30 ranks →" (`nav ranks`); note "Renown: 1 per foe, 5 per elite, 50 per master" |
| Lifetime | Renown, Runs (`totals.runs`), Victories (`wins`), Best time `clock(best)`, Foes, Elites, Masters slain, Gear found |
| Trials | 6 rows: glyph, name, `stageInfo` or the lock text; "Tribulation N open" / "Master undefeated" / "Locked"; pips `best` of max(best, 3) |
| Extensions | vows (A13 records: best points per stage, seals pips per vow), then ascent (climbs, floors, best per trial, best per hero, or the "Opens at Summit Seeker" text) |
| Warning | "Storage is unavailable…" if `!persistent` |

### A9. Ranks page — ranks.js `rankPage` (read)

Shows `rankTitle()` ("Rank N · name · Echo e"); `rankProgress()` → `'have / need Renown to label'` plus a bar; Next rank name + reward text, or the Echoes text (1,000,000 + 100,000 steps; 1500 Jade, 150 stones, 5 shards). The ladder of 30 rows: ranks before `top-1` are folded into a `<details>`; marks ✓ / number; requirement. No controls except the fold toggle.

### A10. Save page and its dialogs — saves.js `savPage` and others (read)

| Panel | Shows | Controls → function |
|---|---|---|
| Warning | hold card (`savHoldHtml`: title, text, a comparison table when 'stale', version small print when 'newer'), or "This browser is not keeping your progress" | hold buttons: `savHoldExport` (export), `savHoldPlay` (close; go to court), `savHoldFresh` (set aside the broken save, clear it, reload), `savHoldReload` (reload), `savHoldKeep` (save over the other tab's save) |
| Progress | `savSummary(savShownAcc())`: Rank, Renown, Jade, Heroes owned, Runs, Play time (`sav.play`), Last saved (`sav.at`) | none |
| Save file | text; "Or drop a save file here"; Undo line (shown for 7 days and only until a run is played) | "Save to a file" (`savExport`: file picker, else a download); "Load from a file" (`savPick` → hidden `#savFile` → `savImportFile` → `savCheck` → load dialog); drag-and-drop onto `.sav-drop`; "Undo" (`savUndo` dialog) |
| Linked file (only when the browser has the File System Access API) | linked file name; state ok/prompt/hold/error with a last-written time or the error | `savLinkNew`, `savLinkOpen`, `savLinkReconnect`, `savLinkResolve` ("Compare and choose" / "Try again"), `savUnlink` |
| Save code | none | `savCodeCopy` → dialog with a readonly textarea + "Copy" (`savCodeCopyNow`); `savCodePaste` → dialog with a textarea + "Load" (reads the text before the dialog closes) → `savUncode` → `savImportText` |

Dialogs:

- **"Load this progress?"** (`savAskLoad`): comparison table from `savCompareHtml` (Saved, Rank, Renown, Jade, Heroes, Runs, Play time) plus a verdict from `savCompare`. "Load it" → `savApply` (writes localStorage, then `location.reload()`). Extra "Keep mine, replace the file" in the link case.
- **"Not loaded"** (`savRefuse`).
- **"Undo the last load?"**
- **"This save file holds other progress"**: Replace the file / Load it instead / Cancel.
- **"Progress loaded"** notice at the first lobby after a load: OK / Undo.
- **Hold card** once per hold: `savHoldNote`, opened via the nav badge function and the dialog-close listener.

Loading is refused while `state!=='ready'` (`savBusy`).

### A11. Settings dialog — `hallSettings` (read)

In `#hallDialog`: the graphics rows from r3lobby.js `r3lGfxBody` (Renderer 3D/Classic 2D, Quality, Shadows, Camera, Post FX, Cinematics, plus one note), then the `hudSetHtml()` rows (Display: Frame rate, Show frame rate; Sound: Sound on/off, Master, Music, Effects sliders). Graphics clicks: `[data-gfx]` → `r3lGfxClick` → `r3SetGfx`, re-render; mode/quality changes also `hallRefresh` the lobby. Setting rows: `hudSetClick` / `hudSetInput`. Footer "Done". See D.

### A12. Help overlay — hud.js `hudHelp` (read)

In `#overlay`, mode `help`. Kicker `'SURVIVE '+clock(runLength)+' · DEFEAT THE MASTER'`, title "How to play". 6 topics (`hudHelpTopics`: glyph, colour, title, text). "Close". Opened only from the lobby "?". Esc / Enter (focus on the dialog) close it. It never replaces another open overlay.

### A13. Vows dialog — vows.js `vowDialog` (read)

- **Head:** `'P of cap points · '+vowBonusText(P,true)`, the loss line (loot bonus only), and the "sleep" note when `vowSleeps()`; or "Vows open at rank 9 · Oathbound".
- **"Clear all"** → `vowClear` (`account.vows.on={}`, save).
- **14 rows (measured):** glyph, `vowFull(id)`, degree pips, − / + (`vowStep id:±1`), points; degree list (`deg[]` text + pts, current one highlighted); why-locked line ("Opens at rank N · name" or "This wanderer has no revive or ward to give up").
- **+ is disabled when:** the set is locked, the vow is not allowed (Single Breath without lives/ward), the vow is at max degree, or P+next cost > cap.
- **Footer:** "Done". On open, focus goes to the first enabled step button and the dialog scrolls to the top.

### A14. Ascent info dialog — `hallActs.ascInfo` (read)

4 paragraphs of fixed text plus `'Best for '+stages[stage]+': floor N / none yet'`. Close.

### A15-A18. Other lobby pop-ups (read)

| Name | Function | Opened from | Content and buttons |
|---|---|---|---|
| Recruit | `hallRecruit` | Recruit buttons, Begin | "New wanderer recruited", portrait, trait; "Wonderful" |
| Refund notice | `hallRefundNotice` | `hallShow` when `account.refund>0` | sets `refund=0` and saves; "Open the Meridian Chart" / "Later" |
| Rank rewards | ranks.js `gameOn('lobby')` | every lobby show with gifts pending | `rankNoteHtml` list; "View ranks" / "Close". Waits for the next lobby if another dialog is open |
| Generic | `hallDialog(kicker, title, body, actions)` | all of the above | Each footer button closes the dialog and then runs its function. Focus goes first to a ghost (safe) button. A click on the backdrop closes it. Esc closes it (browser default; the action does not run). Body `[data-act]` buttons run `hallActs` without closing |

### A19-A24. Run overlays (`#overlay`, `hudOpen(mode, …)`) (read)

| Name | Function | Opened from | Shows | Controls | Fight |
|---|---|---|---|---|---|
| Choices | `hudChoices` / `hudDrawChoices` / `hudCard` | `runNextChoice()` at the end of a tick when `run.queue` is non-empty: level-up (`runLevelUp`), chest (`runOpenChest`), shrine (`choices: evBlessings(3)`) | head kicker/title (`'LEVEL n · THIS RUN ONLY'` / "Choose an art"; "A FREE ART FROM THE ELITE'S HOARD" / "Treasure chest"; "CHOOSE A BLESSING…" / "Spirit Shrine"); banish mode: "IT WILL NOT BE OFFERED AGAIN THIS RUN" / "Banish an art". Up to 3 cards (or as many as given): key number, tag (`hudTag`: kind · tag), large glyph (fused frame for unions), name, level line (NEW, pips with the next level marked, "Lv n"; union = the two awakened part glyphs), desc, hint ("✦ " + `ch.hint` or union parts) | card → `hudPick(i)` (`ch.apply()`, emit `picked`, `resume()`); "↻ Reroll [n] R" (`hudReroll`) when `extras && p.rerolls>0`; "⊘ Banish [n] B" (`hudToggleBanish`) when `extras && p.banishes>0` and a banishable card exists; "Keep them all" leaves banish mode; in banish mode a card → `hudBanish(i)` | state `choosing` (paused) |
| Pause | `hudPause` / `hudPauseParts` | `pauseGame()`: Esc / P / the Ⅱ button / window blur | head `stages[stage]+' · Tribulation n · '+clock(time)` / "Journey paused". Your build (3 columns: `'Weapons n / slots'` with entries: glyph, name, pips, Awakened/Union). Recipes (`artRecipes`, done ones struck). Loot so far (◆ `jadeReward()` Jade, ◈ stones, shard and page counts, equipment count + tiles). Stats (12 cells, `hudStats`). Extension sections (vows list and bonus text; ascent fall warning). Settings rows | Graphics row: View 3D/Classic 2D, Quality, Camera, Post FX, Cinematics (`hudGfxSet` → `r3SetGfx`). "Resume" (`resume`). "End run and bank rewards" (`end()`, no confirmation). Note line (keyboard hints; hidden on touch) | `paused` |
| Results | `hudResults` → `hudResultsNow` / `hudResultParts` | `end()` (always) | seal 胜/终; head `hero.name+' · '+trial` / "Victory" or "The journey ends". Tally: Time, Defeated, Elites, Events. Rewards pills: +jade, +fame Renown, +stones, shards per hero, pages with `have/3`. Hero XP box: Level a → b, "Level up ×n", +xp, bar from `account`, cap note. News: tribulation unlocked, trials opened, new rank (unless ranks.js shows it), manuals learned, arsenal unlocks, "Bag full · n salvaged" when only a count is given. Extension sections in order: ranks ("Renown ranks"), vows, ascent. Equipment found tiles. "Salvaged · bag full" tiles + stones. Damage dealt (top 8 sources + "Everything else", bar, compact number, share %). Final build glyphs | "Return to the courtyard" (`hudLeave()` → `ready()`); "Equipment" (with the kept count) → `hudLeave('armory')`; "Wanderers" → heroes; "Meridians" → tree; Enter when the dialog itself has focus → home | `over` |
| Results delay | `hudResults` | `r.fell && r3On` (3D only) | none; the panel waits 2600 ms (won) or 1800 ms (lost) | any key or pointerdown skips the wait | `over` |
| Ascent Summit | ascent.js `ascSummit` (opened via `ascOpenPanel`) | `gameOn('tick')` 1.6 s after the master falls (`ascBegin` sets phase `interlude`), when `state==='running'` | "The master has fallen" / "The summit path opens"; sealed reward line (`ascTrial()`: jade · renown · xp); rules text; two option boxes; "Floor 1 · Gate Wardens · "+`ascTuneLine(1)`; best floor | "Bank the trial [B]" (`ascBank` → `ascFinish(false)` → `end(true,false)`); "Ascend [A]" (`ascUp` → `ascGo`) | `choosing` |
| Ascent Rest | `ascRest(first)` | after `ascGo` when the rank perk `startGift` is held (first=true: "The climb begins" / "A gift for the climb"); after each floor clear, 1.4 s later ("Ascent · stage" / "Floor n cleared") | purse ◆ · ✦ · XP; "Descend now: …"; "If you fall: … (k%)"; next floor line (guardian name, tuning); best; 3-4 gift buttons (glyph, name, desc, `[1-4]`, "taken t/3"); note "Pick a gift to climb to floor n · health restored x%" | gift → `ascPick(i)`; "Descend and bank [D]" (`ascDown`, not offered on the first rest) | `choosing` |

Overlay plumbing (read):

- `hudOpen` focuses the dialog itself, not a button.
- The `cancel` event (Esc) → `hudDismiss`: pause → resume; help → close; banish mode → leave banish mode; choices, results and asc ignore it.
- If the browser closes the dialog anyway: pause → resume, help → close, any other mode → `showModal()` again.
- Click grace periods (real clicks only, `detail>0`): choices 350 ms, results 500 ms, asc 400 ms.
- Key grace periods: card keys 250 ms, Ascent keys 300 ms.
- `#hud.covered` hides the centre notice while an overlay is open.

---

## B. In-fight HUD and announcements

### B1. HUD elements (hud.js; `hud()` runs when `now-runHudAt>90` ms, about 11 per second, in every state except `ready`; each value is written only when it changed) (read)

| Element (data-ref) | Reads | Text / format |
|---|---|---|
| portrait | `avatar(p.hero)` with the `<animate>` tags stripped, ring colour `heroes[p.hero].color` (set once in `hudStart`) | none |
| hpText, hpFill, hpBar.low | `p.hp`, `p.max`; low when `hp<max*0.3` | `ceil(hp)+' / '+round(max)`; fill rounded to 0.5% |
| lives | `p.lives` | ♥ × lives |
| ward | shown if `p.wardCd>0`; class `on` if `p.ward` | 盾 |
| level, xpFill, xpText | `p.level`, `p.xp`, `p.goal` | `'Lv n'`, `floor(xp)+' / '+ceil(goal)` |
| timer, wave, progress, clock.final | `ascHudClock()`, else `time`, `run.bossAt` (falls back to `runLength`=180), `boss` | `clock(time)`; `'WAVE '+min(waves,1+floor(time/30))+' / '+round(at/30)`, or "FINAL DUEL" once `boss` exists or `time>=bossAt`; Ascent: "MASTER DEFEATED", "FLOOR n · ASCENT" (countdown of 50 s), "FLOOR n · GUARDIAN", "FLOOR n CLEARED" |
| peril | `peril` (global) | `'TRIBULATION n'`, hidden at 0 |
| jade | `jadeReward()` | `'◆ '+n` |
| kills | `kills` | `n+' slain'` |
| pause button Ⅱ | none | `pointerdown` preventDefault; click → `pauseGame()` |
| chips | every 3rd refresh: `hudExt.chips` (vows: `誓 pts`; ascent: "登 Guardians · k left" during the guardian phase, plus the purse "◆ j · ✦ f") | HTML |
| boss bar | `boss && boss.hp>0`: `boss.name` (or "Summit Master"), `boss.hp/boss.max` | none |
| event banner | `run.event` = {name, desc, color, t, total} (game.js `evBanner`, every tick) | name, desc, fill t/total, colour |
| notice (centre) | `announce(msg)` | one line; fades; cleared after 2.3 s |
| feed | `toast(html,color)` | HTML lines, newest on top, at most 5 kept (3 shown on phones), each removed after 3.6 s |
| build bar | rebuilt when `p.weapons/passives/inscriptions/awake/fused` or the slot counts change; `artSummary()` | 3 groups (武/心/符 marks in empty slots, up to the slot cap): glyph (awake/fused frame), pips level/max (not for unions) |
| Wind Step button | `p.dashCharges`, `p.charges` (or `p.cool>0?0:1`), `p.cool`, `p.dashCd` | "风" when ready, else the cooldown in 0.1 s steps; ring fill; pips `max/have` when more than 1 charge. `pointerdown` (button 0) → `dash()`; a scripted click (detail 0) also dashes |

Drawn by game.js on the 2D canvas over the 3D view (not my files but player-facing; read): foe HP bars (non-boss foes that are hurt or elite; rivals red, elites gold), names of named non-boss foes, hero HP bar above the hero, damage numbers (crits bold with "!"), floating texts (`float()`), hurt vignette (`run.hurtT`), touch stick ring, event screen effects (ambush edge glow; off-screen arrows to the thief, the shrine (active) and the rival; Blood Moon red wash and moon). All of these are in `runDrawOverlay3d`, `runDrawVignette`, `runDrawStick` and `evDefs[].screen`.

### B2. Every call of `announce`, `toast`, `float` and `hallFlash` (measured by grep; each becomes an event)

| Caller (file) | Kind | Text (and colour) |
|---|---|---|
| game.js `start` | announce | touch: "Drag anywhere to move · tap 风 to dash", else "Move · WASD or drag / Wind Step · Space" (the device is read by `matchMedia('(pointer: coarse)')`) |
| game.js `runDirector` | announce | "An elite foe appears" |
| game.js `runSummonBoss` | announce | `b.name+' approaches'` |
| game.js `runGust` (about line 331) | announce | "The desert wind rises" |
| game.js `hurt` | announce | "Second Wind!" |
| game.js `evBegin` | announce | `s.text \|\| def.warnText` (per event, from `evDefs`) |
| game.js `evDefs` ambush/encircle/thief/shrine/moon/rival | announce | "The ambush is broken!", "The ring is shattered!", "You broke free!", "Jackpot! The thief drops his hoard", "The thief slipped away", "The shrine grants a blessing", "The shrine fades into the mist", "The Blood Moon sets", `name+' is defeated!'`, `name+' withdraws into the mist'` |
| game.js `runPickups` shard / page | toast | `'+1 '+hero+' shard'` (hero colour); `'Manual page · '+name` (#f4d48f) |
| game.js `runGainItem` | toast | `'<b>'+item.name+'</b> · '+rarity` (rarity colour) |
| game.js `runChestLoot` | toast | `'+'+n+' '+hero+' shards'`; `'Manual page · '+name` |
| game.js `runPickups` jade / stone / bun | float | `'+v ◆'`, `'+n ◈'`, "+30 health" |
| arts.js `artForge` | announce | `f.name+' forged!'` |
| arts.js `artCheckAwaken` | announce + toast | `awaken.name+' awakened!'`; toast `'Union ready · <b>'+f.name+'</b>'` (union colour) |
| vows.js `vowHunt` | announce | `who.name+' hunts you'` |
| ascent.js gift `peak` | announce | `b.name+': '+b.desc` |
| ascent.js `ascNextFloor` / `ascGuardian` / `ascFloorClear` | announce | "Floor n: the Gate Wardens bar the way" (and its 2 variants), "Gate Wardens close in", "Echoes of rival duelists descend", `'Echo of '+name+' descends'`, `'Floor n cleared'` |
| ascent.js `ascRest` | toast | "The peak grants a revive" (#ff9a8a) |
| terrain.js (about lines 257-266) | float | "Fire pool", "Borrowed Steel +25%", "Clear Mind +30% qi", "The bell rings" |
| hall.js | hallFlash (lobby) | ascend/arsenal joins; salvaged; bulk salvaged; node opened; jade refunded; "New contracts have arrived"; bounty reward line; "X enhanced to +n" |
| saves.js | hallFlash (lobby) | "Saved to …", "Save file downloaded", "Loaded for this visit only…", "Could not undo…", "Could not make a save code", "Save code copied", "Copying was refused…", "Could not keep your save aside…", "Could not start over…", "Could not save…" |

`announce` and `toast` also emit `hudEmit('announce'|'toast', …)` on the bus. Toast text holds HTML `<b>`.

---

## C. Flow graph (read)

| From | Event | To |
|---|---|---|
| page load | `window load` (game.js) → `ready()` → `hudReset()`, `hallShow()` | Lobby on its current page (`court` at start) |
| `hallShow` | `hallRefundNotice` (if refund), then `gameEmit('lobby')` → ranks.js rank-gift dialog; saves.js "Progress loaded" notice (after 50 ms, if no dialog is open); hold card (via badge, after 60 ms) | dialogs on top of the lobby |
| load (saves.js) | `savLinkBoot()` → may open the "Load this progress?" or "other progress" dialog | dialog |
| ranks.js at script load | `rankSettle(0)` (pays owed gifts; any Echo shards go to hero 0), then `save()` | dialog shown at the first lobby |
| first run | fresh account: Courtyard, hero 0 (Lin Yue), Bamboo Court, no tribulation; "Played before? Load your save" chip (`savFirstAtLoad`) | Courtyard |
| Lobby page | nav / rank pill / chips | other lobby page or dialog |
| Courtyard Begin | `hallBegin` → `start()` → `hallHide()`, `hudStart()`, announce | Run (state `running`); in 3D a "Entering the trial" veil (r3core `#r3warm`) |
| Courtyard Begin (locked hero) | `hallRecruit` | Recruit dialog |
| Run | Esc / P / Ⅱ / window blur | Pause |
| Pause | Resume / Esc / P | Run |
| Pause | End run and bank | `end(false,false)` → Results (immediately). During the Ascent this counts as a fall |
| Run | level-up / chest / shrine queued; at the end of the tick, while running | Choices |
| Choices | pick a card | Run. The next queued hand opens at the end of the next tick |
| Run | `p.hp<=0` | `end(false,true)` → (3D: wait 1.8 s or key) → Results |
| Run | boss dead and `runWinGate` false (Ascent locked) | `end(true,true)` → (3D: wait 2.6 s) → Results |
| Run | boss dead and Ascent open | interlude 1.6 s → Summit |
| Summit | Bank the trial (B) | `end(true,false)` → Results |
| Summit | Ascend (A) | rest gift (if `startGift`), else Run floor 1 |
| Floor | 50 s wave → guardian → cleared, 1.4 s | Rest |
| Rest | gift (1-4) | Run, next floor |
| Rest (not the first) | Descend (D) | `end(true,false)` with `descended=true` → Results |
| Run during the Ascent | hero dies | `end(false,true)`; `won` becomes true via `run.won`; bank keeps the fall share (`ascKeep`) |
| Run | page closed (pagehide) | Ascent live: `end(true, ascS.on)` banks. Otherwise nothing is banked; the run is lost |
| Results | Return / Enter | `ready()` → Lobby (the page that was open, normally Courtyard) |
| Results | Equipment / Wanderers / Meridians | `ready()` then `hallOpen(armory/heroes/tree)` |
| Save page | Load it / Undo / Start over / Reload | `location.reload()` → page load |

---

## D. Settings (read)

| Setting | Storage key → field | Default | Read by |
|---|---|---|---|
| Renderer | `mistbound.gfx.v1` → `mode` | `'3d'` | r3core `r3Wanted`, hud `hudGfxMark`, r3lobby, `draw()`. The port drops 2D |
| Quality | `quality` | `'high'`; forced back to high once when `v<2` | r3core `r3ApplyQuality`; also disables Post/Shadows at low |
| Shadows | `shadows` | true | r3core, r3lobby |
| Post FX | `post` | true | r3post (every frame); disabled at low |
| Cinematics | `cine` | true | r3cine |
| Camera step | `camera` | `'far'`; `'near'` if nothing is saved and `innerWidth<600` | r3core camera |
| Zoom | `zoom` 0..2 | from the camera step | r3core; mouse wheel in a run (saved 400 ms later) |
| Frame rate cap | `fps` | `'auto'` (or `'display'` or 29..400) | r3core `r3Pace`. **Changes the JS fight step sizes** (J9) |
| Show frame rate | `fpsShow` | false | r3core `#r3fps` |
| settings version | `v` | 2 | r3core |
| Sound on | `mistbound.audio.v1` → `mute` | false | sound.js `sndApply` |
| Master / Music / Effects | `master` / `music` / `effects` | 0.7 / 0.55 / 0.7 | sound.js (music.js not read) |
| First-run card dismissed | `mistbound.saves.v1` → `first` | false | saves.js court chip |
| Last load time | `mistbound.saves.v1` → `loaded` | 0 | saves.js lobby notice (10 min window) |
| Undo copy | `mistbound.saves.undo` | none | saves.js |
| Linked file handle | IndexedDB `mistbound-saves` / store `kv` / key `link` | none | saves.js |
| Account | `mistbound.survival.v1` (and `.unreadable`, `.v0` backups) | `metaFresh()` | meta.js |
| Not stored (session only) | `chosen`, `stage`, `peril` (game.js globals, reset to 0 on reload), `hallUi.page/slot/sort/lib/libOpen/node/view` | 0 / 'court' / 'all' / 'rarity' / 'weapon' | hall.js |

Settings rows are registered in `hudExt.settings` in this order (measured): `fpsCap`, `fpsShow` (hud.js, group Display), then `sndOn`, `sndMaster`, `sndMusic`, `sndFx` (sound.js, group Sound). They are shown both in the pause menu and in the lobby Settings dialog.

---

## E. Rules hidden in page files (must move into core/) (read)

| File | Function | What it decides |
|---|---|---|
| hud.js | `hudChoices`, `hudDeal` | **When the hand is dealt**: `artChoices(3)` (Math.random) runs when the panel opens (end of the tick, `runNextChoice`), not when it was queued. Chest and level-up hands are dealt here; the shrine hand was already dealt at queue time (`evBlessings`). An empty hand → the `hudRest` card "Steady Breath" (no effect) |
| hud.js | `hudChoices` | `extras` (reroll/banish allowed) = the hand was dealt here (level-up **and chest**) and `allowReroll!==false` |
| hud.js | `hudReroll` | `p.rerolls--` and a new full deal (random draws) |
| hud.js | `hudBanish`, `hudCanBanish` | only weapon/passive/inscription cards can be banished; `artBanish(id)`; `p.banishes--`; removes the card, deals a **full** new hand (random draws), inserts the first card not already shown at the same index (or nothing) |
| hud.js | `hudPick` | `ch.apply()`, emit `picked`, then `resume()` even if apply throws |
| hud.js | Wind Step and pause buttons | issue `dash()` and `pauseGame()` (commands) |
| hud.js | `hudKey`, `hudDismiss` | Esc/P resume; keys swallowed while an overlay is open |
| hud.js | `hudResults` | delays the results (UI only) |
| hall.js | `hallActs.stage` | the run's `stage` is accepted only if `hallStageOpen` (duplicate of `stageUnlocked`); clamps `peril`. `start()` does **not** check the stage or the peril |
| hall.js | `hallActs.peril` | `peril` = clamp(0, `account.peril[stage]`) |
| hall.js | `selectHero` | `chosen=i` with no unlock check; `p=buildHero(i)` |
| hall.js | `hallBegin` | start if unlocked, else recruit if affordable |
| hall.js | `hallHeroAction` | duplicates the recruit/ascend rules (Shen Wu at rank 1; others recruited with 15 shards; ascend cost `starCost`) for labels and badges |
| hall.js | `hallAscend` | after `ascend()`: `artUnlocksBetween` → `artArsFresh` → `save()` |
| hall.js | `hallOpenItem`, `seenAll` | `it.fresh=false` + save |
| hall.js | `hallActs.lock` | toggles `it.locked` + save (no meta.js action exists for this) |
| hall.js | `hallBulkSalvage` | chooses the set: unequipped, unlocked, `rarity<=max` (max 0, 1 or 2) |
| hall.js | `hallHeroArts` (**render**) | moves this hero's open ids out of `account.arsenal.fresh` into the session set `hallArsNow`, then `save()` |
| hall.js | `hallBadges`, `hallBounties` (**render**) | call `daily()`, which replaces `account.daily` when the local date changed (meta.js) |
| hall.js | `hallRefundNotice` | `account.refund=0` + save |
| hall.js | `hallClaim`, `hallClaimBonus`, `hallTreeBuy`, `hallRespec`, equip/enhance/salvage | thin wrappers on meta.js/tree.js actions (pre-checks repeat the same rules) |
| vows.js | `hallActs.vowStep` | changes `account.vows.on[id]` within set open / allowed / cap rules; save |
| vows.js | `hallActs.vowClear` | `account.vows.on={}`; save |
| ascent.js | `ascSummit` / `ascGo` | `ascGo`: J0/F0/X0 = `ascTrial()`; `run.sealed.reward` frozen; `runTune.qi*=0.6`; first rest if `startGift` |
| ascent.js | `ascRest` | `ascDeal()` (random gift draws) at panel open; the rank-27 `ascLife` gives +1 life and a toast on the first non-first rest |
| ascent.js | `ascPick` | gift apply, `picks[id]++`, `ascNextFloor()` |
| ascent.js | `ascFinish` | sets `descended`, calls `end(true,false)` |
| ascent.js | pagehide listener | banks the run on page close during the Ascent |
| ranks.js | load-time `rankSettle(0)`; `gameOn('lobby')` `rankSettle(chosen)` | pays rank gifts (jade, stones, shards, **random items via `makeItem`**) and Echoes when the lobby shows; saves |
| saves.js | `savOnWrite` | every save sets `sav.id` (Math.random, once), `sav.n++`, `sav.at=now`. **This breaks "same save + same actions = same save" unless excluded** |
| saves.js | `gameOn('end')` | `account.sav.play += round(time)` |
| saves.js | `savCheck`, `savCompare`, `savSummary`, `savGfxClean` | save-file acceptance and the "which is ahead" rule (owned-hero count duplicates `isUnlocked`) |
| saves.js | `savApply`, `savUndo`, `savHoldFresh`, `savHoldKeep` | replace or keep the account, then reload |
| land.js | `resize` → `W`, `H`, `scale` | **Rule inputs from the window size** (W = clientWidth/scale, scale = clamp(clientWidth/1250, 0.62, 1.25); the harness has 1250×742.19). Used by game.js `spawn` (spawn ring distance), `runAi.master` (chase speed above 0.47×min(W,H)), `runMoveFoes` (despawn beyond 0.8×hypot+160), `runPickups.talisman` (hits foes inside the W×H screen box), `evLanesAt` (lane length), stick scale (measured by grep) |
| arts.js page part | `artCard`, `artFusionCard`, `artBoons`, `artHint`, `artTag`, `artSummary`, `artRecipes` | card contents and texts (`apply` closures are rules) |
| `gameOn('end')` order | measured from load order | ranks settle → vows result → saves play time → arts `artArsEnd` (registered at window load). Account writes happen in this order |

---

## F. Player-facing text (read; counts measured roughly with a regex)

| Where | What | Rough count |
|---|---|---|
| data.js (and the content dump `text.json`, 1,036 strings) | hero name, weapon, trait, talents, signature; `stageInfo`; `realms` names + reward text (30); `starPerks`; `bountyTypes[].text(goal)` functions; `uniqueList`; STATS names | report says 1,036 |
| arts.js / artsx*.js | name, desc, `levels[]`, `awaken{name,desc}`, union desc; card hints (`artHint`), recipes (`artRecipes`), unlock text (`artUnlockText`), slot names (`artArsSlot`) | about 270 literals in arts.js |
| tree.js | node names/desc, branch names | not counted |
| hud.js | head and button labels, help topics (6), stats labels, news lines | about 85 |
| hall.js | page texts, notes, hints, dialog texts | about 140 |
| saves.js | all save page and dialog texts, error messages | about 140 |
| vows.js | `vowDefs` names + degree texts (14 vows), dialog | about 65 |
| ascent.js | gifts (10), panels, guardian names (3), records | about 75 |
| ranks.js | page and notes | about 15 |
| game.js | announcements, toasts, event texts, `evBoons` (10) | about 80 |

String builders: `vowFull` ("Vow of the …"), `rankTitle`, `hallStageLock` (short/full), `hallHeroAction` labels, `hudTag`, `hudTrial`, `hallLevel`, `vowBonusText`, `ascTrialLine`, `ascTuneLine`, `hallCount` (plurals), plus inline plurals (shard(s), page(s), item(s), climb(s)). The texts mix Chinese glyphs (seals, slot marks 武心符, page glyphs) with English, and contain HTML (`<b>`, `<small>`, `<br>`).

Number formatters:

- `clock(t)`: m:ss
- `hudPct`: rounded %
- `hudCompact`: 1.2k / 120k / 1.5M
- `hallShortNum`: 1.04M / 104k / 10.4k
- `savNum`: en-US commas
- `rankNum`: commas
- `ascNum`: space separators
- `savWhen`: **the user's locale** date/time
- `savPlay`: "h h m min"
- `toLocaleString('en')` in the damage tooltip
- `toFixed` in stats (1 or 2 places)
- `vowPct` (+%), `vowRoman` (I-III), `hallStars` (★), `fmtStat` (meta.js, not read)

---

## G. Portraits and pictures (read)

| Item | Detail |
|---|---|
| `avatar(i)` | `figHero(figHeroes[i]?i:0)` → `figDraw(def)`: SVG 360×300 built from strings (about lines 78-328, **not read line by line**). It has animated ribbons (`<animate>`); the HUD strips them |
| `figHeroes` (7 entries) | skin, robe, inner, trim, sash, acc, jade colours; hair type (tail/tallbun/bald/loose/lowbun/crown/braid); crown; weapon (sword/fan/staff/daggers/guqin/brush/dao); flags fem/bulk/hem/skirt/pants/wraps/split/open/wrot/tuck/boots/cloak/wback/armor/beard/beardLong/brow; face `f{eye,brow,mouth,fr,lock,mark,scar}` (66 field reads, measured) |
| `figBosses` | entries 3-5 (oar mistress, bell-staff abbot, glaive marshal) for the 2D masters only (`runFig`) |
| `fighter(enemy)` | generic 2D foe/hero SVG (`sprites.foe`), used only by the 2D fight |
| `sprite(svg)` | SVG → Image for the 2D canvas (game.js, vows.js, ascent.js rivals). 2D only |
| meta.js gate | drops heroes 4+ whose `avatar(i)` throws, does not start with `<svg`, or contains "undefined". Since `avatar` falls back to hero 0 for an unknown index, a hero with **no** figure entry is **not** dropped (it shows Lin Yue) |
| Avatar call sites | Courtyard figure and roster, Wanderers cards and big portrait, Recruit dialog, HUD portrait, `hudWarm`, 2D sprites. In 3D the court figure and hero-big host the live r3lobby model; the SVG stays only for layout |
| Other menu drawings | glyph badges (`hallGlyphHtml`/`artGlyph`: a character on a colour `--c`, sizes sm/lg, awake/fused/locked); item tiles (`hallTileHtml`); Meridian Chart SVG (`hallTreeSvg`); pips, bars, stars; gear icon SVG; dash ring SVG; `assets/icon.svg` (favicon, the only asset file) |
| land.js | `canvas`, `c`, `W`, `H`, `scale`, `resize()`: **still needed** (rule inputs, E). `makeCourt`/`landCourt`/`tile`/`court()`: the Classic 2D floor; called by `start()` and `draw()` only on the 2D path. **Dead once 2D is dropped** (r3world reproduces the emblem and lantern-slot layout natively). `landLook` is read by `runCourtFor` |
| peaks.js | `vista()` (ink mountains panorama + 58 falling leaves) is drawn whenever `state==='ready'`, in 3D too, behind the lobby; visible only on the Courtyard page (other pages have an opaque background). `leaves(22)` is also used by the 2D fight. In the port: Courtyard backdrop only (T2) |

---

## H. Input (read)

| Context | Keys | Mouse / touch |
|---|---|---|
| Run (`running`, no overlay) | WASD and arrows held (added on every keydown, auto-repeat included); Space → `dash()` (not on repeat); Esc or P → pause | drag anywhere on the 2D canvas = virtual stick (one pointer, pointer capture; offset in W×H units; active above 6 units; **analog direction**, normalised in `runPlayer`); Wind Step button (pointerdown); Ⅱ button; wheel = 3D camera zoom (r3core, not rules) |
| Movement rule | `dx=(d\|→)-(a\|←)`, `dy=(s\|↓)-(w\|↑)`; the stick overrides the keys; the direction is not changed while dashing | none |
| Choices | 1-9 pick (if the card exists and is enabled; not within 250 ms); R reroll; B banish toggle; arrows move focus; Enter/Space on a focused card picks it (button default); Esc leaves banish mode | click or tap a card (350 ms grace) |
| Pause | P resume; Esc (`cancel`) resume; arrows move inside the Graphics row (left/right within a group, up/down between groups, down from the last → Resume) | buttons |
| Results | Enter (when the dialog has focus) → home | buttons (500 ms grace) |
| Ascent panels | Summit: B / A. Rest: 1-4, D (300 ms grace) | buttons (400 ms grace) |
| Lobby | Esc closes the item drawer or the node; tree: arrows / +/- / Enter / Space | pan / pinch / wheel on the chart; drag rotates the 3D showcase (r3lobby) |
| Focus and pause rules | `window blur` → clear keys and stick, `pauseGame()` (only while running). Pausing and opening a choice clear `keys`. HUD buttons never take focus. A hidden tab: requestAnimationFrame stops and dt is capped at 0.06 s, so the fight barely advances (no explicit pause) | none |
| Gamepad | **none in the JS game** (grep found no Gamepad). The trial project maps the left stick and d-pad. A gamepad port would need: move axes, dash, pause, card 1-4/reroll/banish, Ascent B/A/D/1-4, menu focus navigation | none |

---

## I. Godot plan per screen (GDScript line counts are guesses)

| Screen | Control scenes | GDScript lines | Needs from core/ (queries / actions) | Tier |
|---|---|---|---|---|
| HUD | 1 (+ build-slot and toast items) | 350 | hero list (hp, max, lives, ward, wardCd, level, xp, goal, charges, cool, dashCd, dashCharges, build bags); time, bossAt, boss, peril, kills, jade_reward(), run.event, ascent clock/chips, vows chip; events: announce, toast, float | T0 |
| 2D overlay (foe bars, names, numbers, hero bar, pointers, vignette, stick) | view layer | 250 | foe arrays (hp, max, elite, kind, name, boss), effects, event targets | T0 |
| Choices overlay | 2 (panel, card) | 250 | `offer` (hand, own-deal flag, rerolls, banishes) as state; actions `pick(i)`, `reroll`, `banish(i)`; card data (artCard fields + hint) | T0 |
| Pause | 1 | 200 | `artSummary`, `artRecipes`, loot, stats, vows and ascent texts; actions `pause`, `resume`, `end_run` | T0 |
| Results | 1 (+ sub-panels) | 300 | the result record (all fields of `end()` + vows, ranks, ascent, arsenalNew), account after the bank | T0 |
| Ascent Summit / Rest | 2 | 200 | ascent state (phase, purse, keep, offer, picks); actions `asc_bank`, `asc_up`, `asc_gift(i)`, `asc_down` | T0 (blocking once rank ≥ 8) |
| Lobby shell + nav + badges + flash + dialog host | 2 | 250 | account summary, `rank_index`, badges queries, `daily()` (as an action at day change) | T0 |
| Courtyard (roster, trial picker, peril, Begin, chips) | 1 | 300 | `is_unlocked`, `hero_action`, `power(build_hero)`, `stage_unlocked`, peril caps, `run_peril_hp/dmg`; actions `select_hero`, `set_stage`, `set_peril`, `start_run`, `recruit` | T0 |
| Wanderers | 1 | 300 | `build_hero` stats, `level_cap`, `xp_need`, `star_cost`, talents, `star_perks`, `art_arsenal`; actions `recruit`, `ascend` (+ arsenal fresh), `clear_arsenal_fresh` | T1 |
| Armory + drawer + dialogs | 3 | 400 | bag, equip, `item_stats`, `gear_totals`, compare, `enhance_cost`, `salvage_value`; actions `open_item` (fresh), `mark_all_seen`, `equip`, `enhance`, `toggle_lock`, `salvage`, `bulk_salvage(max)` | T1 |
| Meridians | 1 (custom draw) | 350 | tree nodes/state/totals/spent; actions `tree_buy`, `tree_respec` | T1 |
| Bounties | 1 | 150 | `daily`, `bounty_progress`; actions `claim_bounty(k)`, `claim_bonus` | T1 |
| Vows dialog + chip | 1 | 200 | `vow_perk`, `vow_sworn`, `vow_allowed`, `vow_bonus`; actions `vow_step(id,±1)`, `vow_clear` | T1 |
| Rank-gift notice | 1 | 60 | action `rank_settle(hero)` → notes | T1 |
| Save page: import/export, code, hold card | 2 | 350 | `sav_check`, `sav_compare`, `sav_summary`, metaRestore; actions `load_account`, `undo`, hold actions | T1 (import is how JS saves come in) |
| Save page: linked file (File System Access) | 0-1 | 150 | none | T2 (browser-only) |
| Records | 1 | 150 | totals, peril, realms, vows/ascent records | T2 |
| Ranks page | 1 | 100 | `rank_progress`, `realms`, echoes | T2 |
| Library | 1 | 200 | arts, fusions, seen, manuals, learned | T2 |
| Settings dialog | 1 | 150 | none (view settings: camera, quality, sound) | T2 |
| Help | 1 | 50 | none | T2 |
| Ascent info, refund notice, recruit dialog | 3 | 100 | as above | T2 |
| Courtyard backdrop (peaks) | 0-1 | 50 | none | T2 |

Total: about 4,500 GDScript lines (guess), about 30 scenes.

---

## J. Oddities and dead code (read unless marked)

1. The `hudChoices` comment says a chest passes `allowReroll:false`; `runOpenChest` passes nothing, so **chest hands allow reroll and banish**.
2. The meta.js avatar gate never removes a hero with no figure: `avatar` falls back to hero 0.
3. Help says "SURVIVE 3:00" (`runLength`) even when Burning Incense moves the master earlier; the Courtyard Begin note says the same.
4. `rankSettle(0)` at script load pays owed Echo shards to **hero 0**, not the chosen hero.
5. Banish deals a full new hand (3 cards' worth of random draws) to take one card.
6. Movement keys held through a choice or pause are cleared; movement resumes only when OS key repeat sends a keydown again.
7. `hallStageOpen` repeats `stageUnlocked` exactly (redundant check). `start()` trusts the page for stage and peril.
8. The fight rules depend on the window size (E, land.js). Measured harness value: W=1250, H=742.19.
9. game.js frame loop: dt = real elapsed time, capped at 0.06 s and split into steps of at most 1/60 s with a remainder, so the frame-rate cap setting changes step sizes. Consecutive queued choices always have at least one simulated step between them.
10. game.js `runNumber` takes a `Math.random()` for damage-number jitter only when under the effects cap. A cosmetic effect consumes the rule random stream (game.js, cross-file note).
11. `savSummary` repeats `rankIndex` and `isUnlocked`.
12. `hudRest` "Steady Breath" card: pick does nothing; it emits `picked('rest','boon')`.
13. The pause "End run and bank rewards" has no confirmation.
14. Dead or not needed in the port:
    - `hudWarm*` (about lines 888-1009, GPU warm-up of invisible copies)
    - the Classic 2D court (`makeCourt`, `landCourt`, `court`, `tile`)
    - `fighter`, `sprite`, `figBosses` (2D only)
    - `runAutoQuality` / `runAuto` no-ops
    - the "Classic 2D" buttons in pause and Settings
    - `r3lGfxOpen` (kept only as a name)
    - `hudExtRefresh` (no caller found by grep)
15. `artArsKeep` sets `keep` from whether localStorage holds a save when `keep` is null. meta.js step 0→1 now fixes it for old saves.
16. The bounty renew countdown and `daily()` use the local clock; `savWhen` uses the browser locale.

## K. Not read / not checked

- game.js beyond the functions quoted here (spawn, AI, events and pickups were read only around the lines cited).
- meta.js beyond lines 1-20, 100-125, 216-262, 300-354 and 384-440.
- tree.js beyond lines 160-200.
- `figDraw` body (figures.js about lines 78-328): only grep-checked (no `Math.random` found).
- music.js (whether it reads `sndSet.music`); sound.js beyond the settings part.
- r3cine.js title cards, the defeat grade and letterbox (player-visible boss and event titles: **not inventoried**); r3core `#r3warm` "Entering the trial" veil and `#r3fps` (seen by grep only).
- terrain.js (only its 4 `float` calls).
- The CSS files: read only by grep for layout and visibility rules (phones ≤700 px hide the HUD portrait and show at most 3 toasts; `(hover:none)` hides key hints; `(pointer:coarse)` hides Ascent key badges). Visual styling was not inventoried.
- No browser was run; every behaviour above is from reading the code.

Scratch scripts are in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/screens/`: `count.cjs`, `c2.cjs` (content counts) and `strs.cjs` (rough text counts).