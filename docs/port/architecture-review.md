# Architecture review: the game's core parts and where it repeats itself

19 December 2026. Written for the change of port plan the owner asked for that day: "instead we should simplify,
find core components and duplicated code. then clean up our architecture. then build in godot by feature rather
than exact behavior." This document replaces the line-for-line approach of `blueprint.md` and
`phase0-determinism.md` as the starting point. Those two are kept for their facts, not their plan.

Numbers marked *measured* come from `node tools/dupes.cjs . --min 80` (finds repeated runs of 80+ code tokens,
exactly and with names and numbers blanked out) and from `grep` counts on the `src/` tree at commit `0f582d8`.
Numbers marked *estimated* are judgement.

## 1. Answer first

- **Copy-pasted code is not the main problem in the rules.** The rule code (fight, weapons, account: about 10,500
  lines) has little repeated logic. What the clone finder flags there is content tables (weapon lists, vows,
  Chart nodes, terrain props), which is the healthy shape: data, not code.
- **The copy-paste is in the 3D view**, which Godot replaces anyway: seven hand-built hero model files and six
  hand-built master model files that share helpers copied file to file, and that now duplicate the animated
  models in `assets/`.
- **The real duplication is conceptual: the same job done by several separate systems.** Seven ways to change a
  stat, four kinds of "thing that hurts in an area", three hook systems, rules repeated inside the menus. These
  are what make a 1-for-1 port heavy, and they collapse into about a dozen core parts (section 4).
- **About 12,500 lines need no port at all** (section 5), *estimated* from measured file sizes.

## 2. Where the code is (measured, lines)

| Layer | Lines | Share |
|---|---|---|
| 3D view (`src/view3d`) | 27,665 | 65% |
| Weapons (`src/weapons`) | 4,181 | 10% |
| Fight (`src/fight`) | 4,172 | 10% |
| Screens and HUD (`src/screens`) | 2,695 | 6% |
| Account and saves (`src/account`) | 2,213 | 5% |
| Sound (`src/sound`) | 1,235 | 3% |
| Shared tables (`src/shared`) | 414 | 1% |
| **Total** | **42,575** | |

Clone finder, 80-token window (measured): 136 exact repeats covering 1,277 lines; 1,083 repeats after
renaming covering 4,250 lines. Of the 40 files with the most repeated lines, 30 are in the 3D view.

## 3. Duplication found

### 3.1 Conceptual: one job, several systems (these matter for the port)

**D1. Stat changes: seven sources, two styles, mixed rules.** `buildHero` (`src/account/meta.js:358`) turns a
clean stat list (`STATS` keys: `dmg`, `hp`, `speed`, `haste`... used by gear and the Meridian Chart) into hero
fields. Then, separately, each of these writes hero fields with its own hand-written code:
hero talents (`src/shared/data.js`, `p=>p.speed*=1.08`), passives (`src/weapons/arts.js:341-358`), Renown rank
perks (`src/account/ranks.js`), vows (`src/fight/vows.js:109-156`), Ascent gifts (`src/fight/ascent.js:71-90`),
stage-event boons, and two gear uniques checked by name inside the formula (`phoenix`, `swallow`).
Measured: 86 write sites to hero fields in 12 rule files, 39 distinct fields. The same stat follows different
maths depending on source: gear raises attack speed by a percentage that is multiplied in, while the Thunder
passive adds `+0.1` directly. Run-wide foe tuning (`runTune`, `runMod`) is a second copy of the same idea for
the foes' side (written from ranks, vows, Ascent and terrain).
**Core part:** one stat sheet plus one modifier record `{stat, add | multiply, value, source}`. Every source
produces modifiers; the sheet is computed once. Rule changes that are not numbers (no Wind Step, no ward, one
weapon slot) become named flags.
**Status, 19 December 2026: first step done.** `src/shared/stats.js` holds `statApply(p, mods, source)`. Talents,
passives, spirit boons, Ascent gifts, Renown perks and the Vows' run-start changes are now modifier lists
`[stat, op, value]` instead of code, and every change is recorded in `p.mods` with its source (`statTrace(p, stat)`
lists them). The 42 recorded fights play byte for byte as before, so no number moved. Still to do: gear and the
Meridian Chart inside `buildHero` as modifiers too; the temporary bonuses that switch on and off each frame (Dancer's
Rhythm `flowHaste`, `artsx2.js` calm, `artsx4.js` speed and damage factors) as timed modifiers; the foes' side
(`runTune`, `runMod`) through the same record. In Godot this is one `StatSheet` class reading the same lists.

**D2. Things that hurt in an area or move and hit: four lists.** Hero weapon shots and zones (`artRun.shots`,
`artRun.zones`, `src/weapons/arts.js:181`), master and storm attacks (`hazards`, with a hand-written hit routine
per kind in `runHazardKinds`, `src/fight/game.js:581`), and terrain fire pools (`ter.pools`,
`src/fight/terrain.js:13`). Each list moves, ages and hit-tests on its own.
**Core part:** one projectile and one area-effect type, each with a side (hits foes, hits heroes, hits both).
This also removes the single-hero assumption: an enemy missile looks for "a hero", not for `p`.

**D3. Hooks: three mechanisms.** The `gameOn`/`gameEmit` bus (17 event kinds, `src/fight/game.js:17`), the
`artX` lists (11 kinds, `src/weapons/arts.js:305`, some of them forwarded from the bus), and named slots such as
`runWinGate`. **Core part:** Godot signals on one fight object.

**D4. Statuses on foes: two shapes.** Common statuses are fields on the foe (`e.stun` 53 uses, `e.slow` 33),
hero-specific ones live in `e.fx` (`lit`, `pin`, `open`, `vuln`, `th`, `ind`, `psn`, `burnT`, `vip`...), and burn,
poison and frost are paid out by their own code in `artTick`. **Core part:** one status list per foe with
`{kind, time left, strength, source}`.
**Status, 20 December 2026: first step done.** `src/shared/stats.js` lists every foe status in one place
(`foeStatusKinds`). Stun and slow are applied with `foeAfflict` (the longer one wins, as before) and asked with
`foeHas`, from about 40 places that wrote them by hand, and counted down by `foeStatusTick`. No number moved (the
42 recorded fights are identical). Still to do: keep all statuses in one store with one countdown. That moves the
moment stun and slow count down within a frame, so it shifts fights slightly and waits for the owner's approval.
**Found on the way, a rule that asks the screen:** foes farther than `hypot(W, H) * 0.8 + 160` from the hero vanish
(`runMoveFoes`, game.js), so a bigger window keeps more foes alive. The Godot build should use a fixed distance;
changing it here shifts fights, so it is put to the owner first.

**D5. Timed things in a fight: several clocks.** Master arrival (`run.bossAt`), the stage-event timeline (each
event with its own clock), storms and the desert gust (own timers), Ascent floors, delayed strikes
(`artRun.later`), and per-weapon cooldowns. **Core part:** a fight director that schedules encounters on one
timeline, plus a single delayed-action queue.

**D6. Rules repeated in the menus.** Measured by the inventory: `hallStageOpen` repeats `stageUnlocked`;
`hallHeroAction` repeats the recruit and ascend rules; `savCompare` repeats `isUnlocked`. The fight also asks
the screen what is visible (`runOnScreen`, identical to `terVisible`). **Core part:** menus only ask the
account rules; rules never ask the screen.
**Status, 20 December 2026: done except saves.** The menus ask `stageUnlocked`, `canRecruit` and `canAscend`
(meta.js), which `recruit` and `ascend` use too; `hallStageOpen` and `terVisible` are gone. Both screen checks were
only ever used for drawing the Classic 2D view, not by a rule. `savCompare` stays, because the save code is on hold.

**D7. Hero weapons as mini-systems.** The 18 base weapons are short (median 12 lines, measured) and built from
about 12 shared engine calls (shoot, volley, lob, zone, blast, chain, ignite, later...). The 10 hero weapons and
10 unions in `artsx0-4.js` take about 2,070 lines, about 100 each, and the base engine has special cases for
them (listed in `docs/port/inventory/hero-weapons.md`, section A). **Core part:** a weapon is data (cooldown,
targeting, attack type, five upgrade levels, awakening) and only the truly unusual ones get a script.

### 3.2 Copy-paste (matters only for cleaning up the JavaScript)

| Where | What | Measured |
|---|---|---|
| `src/view3d/heroes/r3hero0-6.js`, `r3heroes.js` | Seven hand-built hero models; the same helpers copied with a new prefix (`r3h0SS` = `r3h1SS` = ... nine identical copies of one smoothstep) | 6,197 lines; hero file pairs share up to 3,080 tokens |
| `src/view3d/masters/r3boss0-5.js`, `r3bosses.js` | Six hand-built master models; `r3b0Flush` = `r3b3Flush` = `r3b4Flush` = `r3b5Flush`, canvas painter copied four times | 4,445 lines; `r3boss0`/`r3boss3` share 3,157 tokens |
| `src/view3d/effects/*` | update loop copied in four files (`r3xUp` = `r3mUp` = `r3sUp` = `r3tUp`), colour helper twice | small |
| `src/sound/music.js`, `sound.js` | the same random-number helper twice (`musRng` = `sndRng`) | small |
| `src/fight/game.js:1613` vs `:1764` and `:433` vs `:1106` | the same 2D drawing and spawning snippets twice | small |

No top-level function is declared twice (measured), so the single global scope has no silent overwrites.

## 4. The game distilled: core parts for the Godot build

Built feature by feature, each part playable on its own before the next.

1. **Fight world.** Heroes (a list, even if it holds one), foes (normal, elite, rival and master are kinds of
   foe with different data and AI), movement, crowd separation, contact damage.
2. **Damage and statuses.** One damage call (crit, armour, marks) and one status list (D4).
3. **Attacks.** Projectile, area effect, delayed action, each with a side (D2). Used by weapons, masters,
   storms and terrain alike.
4. **Stats and modifiers.** One stat sheet, one modifier record, named flags (D1). Used by gear, Chart, ranks,
   talents, passives, vows, Ascent, events, and for foes by peril, stage and vows.
5. **Weapons.** Data-defined weapon and union cards built on part 3; scripts only for unusual ones (D7).
6. **Level-up and cards.** XP, the weighted card deal, rerolls and banishes.
7. **Director.** Spawn waves, stage events, master arrival, storms on one timeline (D5).
8. **Drops and pick-ups.** Drop tables, magnet, collection.
9. **Terrain.** Solid props and breakables on the endless grid.
10. **Modes.** The Ascent and the Vows expressed as director rules plus modifiers, not as separate code paths.
11. **Account.** Currencies, heroes, gear, Chart, ranks, bounties, as named actions (as CLAUDE.md already asks).
12. **Presentation.** 3D view, HUD, menus, sound and music, reading the fight through signals and never writing
    to it.

## 5. What does not need porting (estimated about 12,500 lines)

| What | Why | Size |
|---|---|---|
| Hand-built hero and master models | `assets/` has animated models for all 7 heroes and 6 masters; Godot packs assets, so no offline fallback is needed | 10,642 lines (measured file sizes; some of it is shared pose code the GLB path may still use) |
| Classic 2D drawing inside rule files | the 2D view is dropped | about 460 drawing calls in `game.js`, `arts.js`, `artsx0-4.js`, `terrain.js` (measured), plus `figures.js` and `peaks.js` (440 lines) |
| `src/fight/autododge.js` | developer-only aid | 928 lines |
| JavaScript-exact maths and parity tools on branch `port` | built for byte-equal comparison, which is no longer the bar | 2,309 lines of GDScript (measured), mostly `godot/core/js` and test harness; no gameplay yet |

Saves still need care: progress must carry over, so the Godot account must read today's save format. That is a
loader, not a port of `meta.js`'s internals.

## 6. Not checked

- The clone finder sees repeated text, not repeated ideas; section 3.1 comes from reading code at the cited
  lines and from the inventory, not from a full read of all 42,575 lines.
- The weapon-kit size count covers the 26 kit and union bodies the script could match; the hero weapons'
  size is from file totals.
- Sound, music, HUD and menus were only scanned for clones, not reviewed for design.
