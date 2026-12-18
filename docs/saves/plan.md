The lead should build design-small. Two pieces come from design-risk: the two-tab write check and the copy of a save kept before it is first migrated. A third rule comes from none of them: when a feature's cleaner throws on a save, the game stops saving. design-server's later-stage shape (bank hooks, ids not objects) is the long-term target, but most of its now-work should wait.

I checked against meta.js and saves.js, which match HEAD 98ccdd5 (uncommitted edits are only in game.js, hud.js and r3*.js). I also read arts.js `artArsKeep`, ranks.js `rankSettle` and `metaExt('renown')`, vows.js and ascent.js `metaExt`, the hall.js call sites, index.html script order, progression/selftest.cjs `load()`, saves/test.cjs, W8/all.cjs and balance/*.jsonl. I ran no suites and opened no browser.

## Part 1: what is wrong in each design

**All three**
- **A cleaner that throws loses data and can pay rewards twice.** meta.js `metaExtOne` catches the throw from `clean()` and puts `fresh()` in its place. The next `save()` writes that.
  - If ranks.js `clean` throws, `renown` becomes `{paid:6,echo:0}`. `rankSettle` then pays every rank gift above 6 a second time (`while(a.paid<top)`), along with the Echoes.
  - Loss of the vows and ascent records is silent.
  - design-risk parks the value in `a.bad`, but the game still plays on and writes the fresh value, so gifts are still paid twice. Only stopping all writes is safe.
- **The first save at boot is unstamped.** ranks.js saves at load (`if(rankUi.pending.length)save()`) before saves.js is loaded, so `savOnWrite` does not exist yet. The hold must therefore be decided inside meta.js `metaLoad`. All three do this, but none says why. The hold card has to read state that meta.js set.
- **The bot runs cannot test the limits.** balance/*.jsonl lines carry `t, kills, lvl, jade (reward), fame, xp, stones, items`. They have no elites, no events, no raw Jade and no loot. design-small's "694 runs, zero breaches" cannot be run on them. design-server's golden test "20 recorded summaries from balance/*.jsonl" is impossible as written. The limits need new summaries recorded from instrumented bot runs.
- **Rolling back after a step has run does not undo it.** Old code passes `v` through, so `v:1` survives. That is safe for step 0→1, which only fills `arsenal.keep`. Each later step needs its own rollback note.

**design-small**
- **The vm trick has two hidden costs.**
  - meta.js declares `let account`, a lexical global. It is not a property of the context object, so the host must run `vm.runInContext('account=…')`.
  - selftest.cjs `load()` passes the host's `Math` into the context. "The server swaps Math.random" therefore needs each context to get its own `Math`.

  Both work, but they are not free.
- **It misses the two-tab loss.** No `storage` listener exists in any .js file (I checked). A lobby tab can overwrite a run that another tab just banked.
- **One example is muddled.** "2026-12-17, not zero-padded": December happens to be two digits. `today()` gives `2026-1-5` in January. The rule itself is right.
- **The rest holds.**
  - The arsenal step gives the same result as `artArsKeep` in every case where storage holds a save, and it fixes the case where storage is refused.
  - The hall.js site list (220, 228, 429, 440, 545, 555, 835, 842, 934–936) matches.

**design-server**
- **`metaV=7`, with unnumbered saves counted as 6, is arbitrary.** No step uses MAP 3's shape numbers, so they only confuse.
- **Its stale-tab check is fragile.** It matches `/^\{"v":(\d+)/`, which depends on key order and misses a second tab of the same version. design-risk's exact-text compare covers both.
- **It builds things now that nothing uses.**
  - `aid` command ids are made and thrown away.
  - `metaRnd`, `ctx.rnd` and `makeItem(…,rnd)` change signatures in stage 2 for no present user.
  - `summary.v` repeats `data[key].v`.
- **Its stage 4 golden test needs data that does not exist** (see above).
- **Its strength is the target shape for later stages:** feature hooks for bank (`metaBankExt`) and a stated server request set. Keep those for stage 4.

**design-risk**
- **`vmin` and shape tests that re-run steps are over-built.** A save that an old build cut (heroes 7 → 4) has already lost the data, and re-running a step cannot bring it back. `vmin` has no use case yet.
- **Holding on any rule exception in `metaDo` is too drastic.** One bad click would stop all saving. Rules check before they change anything, so refusing that one action and not saving is enough.
- **Two items should wait.** The ledger `led` (made by diffing totals in `metaDo`) misses bank-time changes until stage 4. `hist` and the `build` label are as editable as jade.
- **What is right:**
  - the two-tab compare (`metaLast`);
  - the copy kept before migrating (`metaKeepOld`);
  - "Start over (your save is kept aside)" for a broken save;
  - recording limits without enforcing them.
- **One claim is unverified:** "every suite seeds with setItem then reload". I confirmed it only for saves/test.cjs (`localStorage.clear()`, then `reload`) and the selftest (a fresh vm per load).

## Part 2: the plan

### 2.1 Decisions

- **A1.** `account.v`, an integer at the top level. `metaV=1`. Saves without a version are 0. One step, 0→1, fills `arsenal.keep`. *(small; simplest, and no step needs to tell v3 from v5)*
- **A2.** Today's `metaRestore` stays as the cleaner for unnumbered saves. It is not split into steps. *(all three)*
- **A3.** Features that own a field through `metaExt` get no version of their own. A change to their shape is a new `metaSteps` entry with literal values. `arsenal.v` stays frozen at 1. *(small, server)*
- **A4.** A save newer than the code (`v>metaV`) puts the game on hold:
  - the game plays from a cleaned copy in memory;
  - nothing is written to the account key, the linked file or the undo key;
  - export still works, because `savPayload` copies the raw stored text;
  - loading an older file over it is allowed as the player's own choice;
  - a newer file is refused by `savCheck`. *(all three)*
- **A5.** The game also holds when a save parses but the cleaning code throws, including a `metaExt` `clean()` that throws. That is a code bug, not a damaged save. *(new; risk had part of it)*
- **A6.** Before the first migration step runs on a stored save, the raw text is copied once to `saveKey+'.v'+n` (`metaKeepOld`). *(risk)*
- **A7.** Fixture rule: frozen old saves, plus golden outputs captured from HEAD before any edit, plus a hand-written `future.json`. *(risk + small)*
- **A8.** Positional arrays stay as they are. Their order is append-only, enforced by a test. Fix the two arrays that are cut short: `vows.best` (fixed at 6) and `ascent.hero` (cut to `heroes.length`). *(all three)*
- **B1.** One storage boundary for the account key: `metaStore`. Boot stays synchronous. Online, localStorage becomes a cache of the server copy, followed by a reload. *(server)*
- **B2.** Two-tab check: `metaWrite` compares the stored text with `metaLast` and holds as `'stale'` if they differ. *(risk; the local form of revision checking)*
- **C1.** Rules: `metaActs[name](args,ctx)` returns an object, or an error string. `metaAct(name,args)` saves once per action. Arguments are ids and indices, never live objects. *(small)*
- **C2.** No rng is threaded through; Math.random stays. `metaNow()` is the one clock. *(small, with the vm caveat above)*
- **C3.** The old function names stay as wrappers with the same return values, so hall.js and the tests are untouched in stage 2. *(all three)*
- **D1.** Run end becomes `runSum()` plus `metaActs.bank`. Limits are recorded and never enforced. *(all three; feature hooks from server)*
- **E1.** No field moves. Display flags are listed in `metaShow`. *(all three)*
- **F1.** `sav.id` is the lineage used for a one-time import. `sav.n` is the local counter. The server's `rev` replaces both later. No `aid` and no `rev` are built now. *(small)*
- **G1.** The save file and code become a backup plus a one-time import. Now: `savCheck` ignores unknown `data` keys; no signing. *(all three)*
- **H1.** Not now:
  - keyed objects;
  - rng threading;
  - a separate rules file;
  - ledger and run history;
  - command ids;
  - async storage;
  - replay;
  - clock-rollback detection;
  - signing. *(small, plus server's list)*

### 2.2 Names and shapes

**meta.js, version and migration.** This goes above `metaRestore`:
```js
const metaV=1
// Frozen once shipped. Literal values only (runs before feature files load). Never reuse a removed field or id.
const metaSteps=[
 o=>{if(!Array.isArray(o.arsenal?.keep))o.arsenal={v:1,keep:['spirit','ribbon','quake','shade','thread','rhythm',
   'goldbell','mark','myriad','vermilion','pillar','eclipse'],fresh:Array.isArray(o.arsenal?.fresh)?o.arsenal.fresh:[]}},
]
const metaVer=o=>Number.isInteger(o?.v)&&o.v>=0?o.v:0
function metaUp(old){const o=Object.assign({},old);for(let n=metaVer(o);n<metaV;n++)metaSteps[n](o);o.v=Math.max(metaV,metaVer(old));return o}
```
- `metaRestore(old)` starts with `old=metaUp(old)` and ends by setting `a.v=old.v`, so it never lowers the number.
- `metaFresh` adds `v:metaV`.
- `metaKeepOld(raw,n)` writes the copy only if that key is empty.

**meta.js, storage and hold.**
- `metaStore={get,set,aside}`: each method has a try/catch and sets `persistent`, as today.
- `metaLast`: the exact string last read or written.
- `metaHold`: `''`, `'newer'`, `'broken'` or `'stale'`. `metaHoldV` records the save's version.
- **`metaLoad`:**
  - bad JSON → set aside, as today;
  - `metaVer>metaV` → `'newer'`, restored copy in memory;
  - `metaRestore` throws → `'broken'`, `metaFresh()` in memory, stored text left untouched;
  - the `ranks` write-back is skipped while held.
- **`metaExtOne`:** a throwing `clean` sets `metaHold='broken'`. It still fills in `fresh()` so the game can run.
- **`metaWrite`**, in this order:
  1. `if(metaHold)return`;
  2. `if(persistent&&metaStore.get()!==metaLast){metaHold='stale';return}`;
  3. call `savOnWrite`;
  4. write through `metaStore.set`, and set `metaLast` to the text written.

  All three checks come before `savOnWrite`, so neither the stamp nor the linked file moves.
- **`metaNow=()=>Date.now()`.** `today()` uses `new Date(metaNow())`.

**What the player sees** (saves.js `savHoldHtml()`, shown in the `!persistent` warning panel, plus a Courtyard chip and the Save-page badge):

| Hold | Message | Buttons |
|---|---|---|
| newer | "Your progress was saved by a newer version of the game (save version N, this copy reads 1). This copy will not save anything, to protect it. Update the game to keep playing." | [Export save file] [Play without saving] |
| broken | "This version could not read your progress. Nothing was changed." | [Export save file] [Start over (your save is kept aside)] |
| stale | "Your progress was changed in another tab." | [Reload: use the latest progress] [Keep this tab's progress] |

- "Start over" calls `metaSetAside` and then writes a fresh save.
- "Keep this tab's progress" sets `metaLast` to the current stored text and saves.

**saves.js, stage 1 changes:**
- `savCheck`:
  - refuses an account with `metaVer(a)>metaV`, using the existing "newer version" text (the link code already matches `/newer version/`);
  - ignores unknown `data` keys instead of calling the file damaged.
- `savLinkWriteNow`: return at once if `metaHold`.
- `savOnWrite`: use `metaNow()`.
- `savApply` and `savUndo`: write the account key through `metaStore.set`, so `metaLast` stays right before the reload.
- Optional: a `storage` listener on `saveKey` as an early warning. It is unverified whether that event fires on file://.

**Action API (stage 2):**
```js
const metaActs={}
function metaAct(name,args){
 const f=Object.hasOwn(metaActs,name)&&metaActs[name]
 if(!f)return {ok:false,err:'unknown'}
 let out
 try{out=f(metaObj(args),{now:metaNow()})}catch(e){console.error('metaAct '+name,e);return {ok:false,err:'error'}}
 if(typeof out==='string')return {ok:false,err:out}
 save();return Object.assign({ok:true},out)
}
```
- A rule checks everything before it changes anything.
- A rule never calls `save()` and never touches the DOM.
- If a rule throws, nothing is saved.

Worked example, meta.js `ascend` today:
```js
function ascend(i){
 const h=account.heroes[i]
 if(h.stars>=5)return false
 const cost=starCost(h.stars)
 if(h.shards<cost.shards||account.jade<cost.jade)return false
 h.shards-=cost.shards;account.jade-=cost.jade;h.stars++
 gainHeroXp(i,0);save();return true
}
```
After:
```js
metaActs.ascend=({hero})=>{
 const h=Number.isInteger(hero)&&account.heroes[hero]
 if(!h)return 'missing'
 if(h.stars>=5)return 'max'
 const cost=starCost(h.stars)
 if(h.shards<cost.shards||account.jade<cost.jade)return 'cost'
 h.shards-=cost.shards;account.jade-=cost.jade;h.stars++
 gainHeroXp(hero,0)
 return {stars:h.stars}
}
function ascend(i){return metaAct('ascend',{hero:i}).ok}
```

Actions to convert:

| Action | Args | Returns | Errors |
|---|---|---|---|
| ascend | `{hero}` | `{stars}` | missing, max, cost |
| recruit | `{hero}` | `{}` | missing, owned, cost |
| enhance | `{id}` | `{plus}` | missing, max, cost (`track('forge')` inside) |
| salvage | `{ids}` | `{stones,n}` | missing, worn, locked (all or nothing) |
| equip | `{id}` | `{worn}` | missing |
| lock | `{id}` | `{locked}` | missing |
| claimBounty | `{k,day}` | `{hero}` | day, claimed, goal |
| claimBonus | `{day}` | `{item,hero,stored}` | day, done, goal |
| treeBuy | `{id}` | `{}` | locked, cost |
| treeRespec | `{}` | `{jade}` | |
| vowSet | `{id,d}` | `{}` | cap, locked |
| vowClear | `{}` | `{}` | |

- Leave as unchecked display writes, listed in `metaShow=['seen','refund','arsenal.fresh','bag[].fresh']`:
  - `markSeen`, `hallOpenItem`, `seenAll`, `hallHeroArts`, `hallRefundNotice`, `artArsFresh`;
  - the `daily()` rollover.
- `rankSettle` stays a side effect of fame, not a player action.
- Behaviour must not change in stage 2. Example: `ascend` does not check `isUnlocked` today. Tightening rules like that is a later, separate change.

**Run summary (stage 4).** `runSum()` in game.js runs after `runBossLoot` and `runSweepField`:
```
{sv:1,hero,stage,peril,vows:{…on},how:'died'|'quit'|'won'|'left',time,kills,elites,events,jadeRaw,carps,toad,elder,
 level,awakens,unions,sealed:{kills,elites,time,jade,reward}|null,
 asc:{at,cleared,descended,abacus,seal,purse:{jade,fame,xp}}|null,
 loot:{items:[…rolled],rolls:[{tier,min,luck}],stones,shards:[…],pages:{id:n}}}
```
- `metaActs.bank(sum)` pays what `runBank` pays today, in the same order.
- `metaBankExt` hooks take over the work of the `'bank'` and `'end'` listeners:
  - ascent.js: the purse and records;
  - vows.js: the records;
  - ranks.js: `rankSettle`;
  - saves.js: `sav.play`;
  - arts.js: `artArsEnd`.
- `metaBankCheck(sum)` returns a list of breaches. Offline they are only logged. The figures are MAP 2's:
  - kills ≤ 20·time+600 per trial, and ≤ 45/s on Ascent floors;
  - jadeRaw ≤ 1.2·kills+12·elites+50·events+5·level+40;
  - events ≤ 6+floors;
  - each stone pickup ≤ 12; boss ≤ 15 shards and ≤ 70 stones;
  - `cleared` ≤ (time−sealed.time)/50; abacus and seal ≤ 3 each;
  - `peril` ≤ `account.peril[stage]`; the stage and hero are unlocked.
- **A server can never verify:**
  - that the kills happened;
  - play time against pause time;
  - quitting against dying;
  - which drops were walked over;
  - the field sweep;
  - the item, stone, shard and page rolls, until the server rolls them from `rolls`.
- **A server can recompute:** Renown, XP, the Jade multiplier, the purse, the records and the boss loot.

### 2.3 Staged build

**Stage 1 (meta.js, saves.js and tests only).** Before editing, copy each file to `<scratch>/orig/`. Fix all names in advance (as above) so the pieces can be built in parallel.

| Piece | File and functions | Must not touch |
|---|---|---|
| 1a | meta.js: `metaV`, `metaSteps`, `metaVer`, `metaUp`, `metaKeepOld`; first and last lines of `metaRestore`; `metaFresh` | `metaLoad`, `metaWrite` |
| 1b | meta.js: `metaStore`, `metaLast`, `metaHold`, `metaHoldV`, `metaLoad`, `metaWrite`, `metaExtOne`, `metaNow`, `today` | `metaRestore` |
| 1c | saves.js: `savCheck`, `savLinkWriteNow`, `savOnWrite`, `savApply`/`savUndo` through `metaStore.set`, `savHoldHtml`, the chip, the badge, the hold actions | meta.js |
| 1d | tests (below) | game files |

The tests in piece 1d:
- **Capture first, from HEAD, before anything is edited:** `gold-*.json` = `metaRestore` output for each fixture.
- **Make the missing fixtures with old.cjs:** `old-v1.json` (mist-backup) and `old-v3pre.json`. Hand-write `future.json`: `v:99`, an unknown key, ★6 level 60, a `ring` item, and a 7th peril entry.
- **New `W8/saves/ver.cjs`** (a Node vm like the selftest), checking:
  1. `metaUp`+`metaRestore` on each fixture = gold + `v:1` + the 12 kept arts, and it is idempotent;
  2. `v` absent, `"1"`, `-1` or `1.5` counts as 0;
  3. future.json: the stored text is byte-identical after `save()`, after `ascend` and after the ranks-style save at load;
  4. a `clean()` that throws ⇒ `'broken'`, and storage is untouched;
  5. a stored text changed behind the page ⇒ `'stale'`, and nothing is written;
  6. `metaKeepOld` writes once.
- **saves/test.cjs additions:**
  - future.json in a real page: the card is shown; after an equip, a run and a lobby visit, the key is byte-identical; a mock link handle gets `writes===0`; export returns the raw text; a future file import is refused;
  - a format-1 file with an extra key loads;
  - two pages in one context: B saves, then A's equip does not write and shows the stale card.
- **Add `ver` to W8/all.cjs, then run all 16 suites + ver.**

Acceptance checks for a reviewer to try to break:
- Does any path write the account key while held? Look for direct `localStorage.setItem(saveKey` outside `metaStore`.
- Does the held card appear when the hold happens before saves.js loads?
- Does a fresh first-ever visit raise a false `'stale'`? Stored is null and `metaLast` is null, so it should not.
- Does `savApply`'s "stray save() before the reload" raise `'stale'`?

Risk and rollback:
- **Risk:** a wrong version compare locks a player out of saving. They see a card; no data is lost.
- **Rollback:** restore the two files. `v:1` and an array `keep` are both fine in the old code.

**Stage 2 (meta.js, tree.js and tests).** tree.js is not being edited by other agents.
- Pieces:
  - 2a: meta.js `metaActs` for ascend, recruit, enhance, salvage, equip, lock, claimBounty, claimBonus, plus the wrappers;
  - 2b: tree.js `treeBuy`/`treeRespec` registered into `metaActs`;
  - 2c: `W8/online/diff-acts.cjs`. It loads HEAD and the new files into two vms, each with its own seeded `Math`, runs random action sequences on every fixture, and compares the account JSON and the `setItem` count.
- **Tests:** the selftest unchanged ("ALL 2990 CHECKS PASSED"), each action's error codes with the account unchanged on refusal, then all 16 suites.
- **Risk:** a wrapper's return value differs from today's. Saves are unaffected.
- **Rollback:** restore the files.

**Stage 3 (after the performance team is done with hall.js).**
- Pieces:
  - hall.js call sites switch to `metaAct`, and bulk salvage becomes one `{ids}` call;
  - vows.js `vowSet`/`vowClear`, and `best` follows `Math.max(6,stages.length)`;
  - ascent.js `hero` keeps records past `heroes.length` (concat);
  - arts.js `artArsKeep` drops its localStorage read and treats `null` as the 12 kept arts.
- **Tests:** flows, hud, vows, ranks, ascent, unlock, saves, diff-acts.
- **Risk:** a lobby button does nothing.

**Stage 4 (game.js, meta.js, ascent, vows, ranks, saves, arts).**
- Work: `runSum`, `metaActs.bank`, `metaBankExt`, `metaBankCheck`.
- Before changing anything, instrument bot.cjs to record `(account before, summary, account after)` triples with old `runBank` and a seeded `Math`. The current jsonl cannot serve.
- Item ids at `storeItem` only if hud results do not read `item.id` (not checked).
- **Tests:** the triples replay to an identical account delta; ascent, flows, smoke, ranks, vows.
- **Risk:** the highest of the four stages. The reward order changes (`rankSettle` after the Ascent Renown).

### 2.4 Owner questions (each with a default)

1. **May a player keep playing, without saving, when the save is from a newer version?** Default: yes, with a permanent "Not saving" chip.
2. **Daily reset when online: local midnight or one fixed time?** Default: keep local midnight now and decide when the server exists.
3. **Offline progress when going online: a one-time import, uncapped?** Default: yes, one import per lineage, flagged as imported.
4. **Is it acceptable that an older copy of the game cannot save once a newer one has?** Default: yes.

### 2.5 For the owner

1. Your save will carry a version number, and every old save will be updated through one tested path, so saves from all past versions keep loading.
2. If an older copy of the game finds a save made by a newer copy, it will refuse to write over it and tell the player to update, instead of quietly losing heroes and stage progress as it does today.
3. Every change to progress (ascending a hero, forging, claiming a bounty, ending a run) will go through one named rule, so a server can later run the same rules and be the only one allowed to change a save.
4. Nothing kept in the player's browser can be made cheat-proof, and we will not pretend otherwise; real protection starts when the server holds the save.
5. The first step changes only the save code and its tests, can be undone by restoring two files, and does not touch the parts other people are working on today.

**Not checked:** whether the `storage` event fires on file://; hud results' use of `item.id`; how the 14 suites other than saves and the selftest seed saves; whether a `.v0` copy fits under storage limits on a full browser (it is about 2 KB, so I expect yes). Files: C:/Users/Daniel Tian/.t3/projects/roguelikegame/meta.js, saves.js, arts.js, ranks.js, vows.js, ascent.js, hall.js; C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/progression/selftest.cjs, r3/w8/saves/test.cjs, r3/w8/all.cjs, r3/w8/balance/*.jsonl.