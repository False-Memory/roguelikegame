# Port blueprint: Sworn to the End, from JavaScript to Godot 4.8

## 1. Summary for the owner

**The approach.** We rebuild the game's rules in Godot as plain code that has nothing to do with drawing. Simple shapes stand in for the art. The tables (weapons, foes, stages, gear and so on) are copied from the running JavaScript game by a script, never retyped by hand. The look comes after the port.

**What can start now.** On 19 December 2026 you decided how the fight is made fast enough: the whole fight stays inside Godot, in its own language with the heavy loops rewritten and no compiled code beside it ("We'll stick to godot, dont think splitting the brain architecture is a good idea personally speaking"), and Godot's built-in systems may be used where they make it faster ("If there are systems within godot that would improve performance we can utilize them"). This plan was written in two halves because that answer was still open, and the halves remain as the order of work. Wave A is everything that is not Godot fight code: making the JavaScript fight repeatable, the test and comparison tools, the copier for the game's tables, the account and save code, and the maths. Wave B is the Godot fight code. Its first group (the shared fight interfaces and the terrain collision) can now start as well; the rest of wave B waits only for the JavaScript fight to be made repeatable.

**The order.**
1. Agree with the collaborator a check on pull requests that replays the 42 recorded test fights. It does not hold up publishing.
2. Make the JavaScript fight repeatable ("phase 0"), in small reviewed changes to the live game.
3. Build the shared test tools and the account code.
4. Fix the fight interfaces, port the crowd of foes and run a speed test on it, on Windows and in the web build. (This step waited for your answer on speed, which came on 19 December.)
5. Port the weapon engine with the four weapons of the heaviest scene, then run the full speed test.
6. Build the first playable loop: start a run, fight, level up, die or win, and get back to the lobby with the reward banked.
7. Port the remaining weapons, events, terrain, Vows, the Ascent, screens and sound, many agents at once.

**How we will know it plays the same.** We record a fight in JavaScript from a seed and the player's inputs, then replay it in Godot. After every game second we compare fingerprints of each part of the game (hero, foes, shots, weapons, world, terrain, modes). Banking a run must produce a save that is identical to the byte. A difference is traced to the exact step and field automatically, with one known blind spot: some weapon effects are scheduled up to 3 seconds ahead and keep their numbers where the comparison cannot see them, so a mistake there shows when the effect goes off, not when it was set up.

**Speed, in numbers.** Measured on a cut-down test fight: Godot is 19 to 30 times slower than JavaScript when the code is translated line by line, and 8 to 12 times slower with the heavy loops rewritten. Estimated for the heaviest real scene with rewritten loops: 2–4 ms per game step on Windows and 3–7 ms in the web build, out of 16.7 ms for a whole frame at 60 frames per second, which must also draw the picture. On a PC half as fast as yours, double those (estimated). The speed tests now have a "pass", a "warn you" and a "fail" band (section 6). The web build on a slower PC is the case most likely to miss its marks. You decided on 19 December that the fight stays inside Godot, so a miss is answered by rewriting that part further, by trying one of Godot's built-in systems, and by telling you with the numbers, not by adding compiled code.

**Size (estimated).** About 130 agent sessions of building, about 70 short review sessions (one per milestone, worth roughly 35–50 full sessions) and about 10 sessions of overhead for phase 0's pull requests: about 175 to 200 sessions if the JavaScript game stops changing. About 17 of them are phase 0. If it keeps changing, add about 3 sessions each time the port catches up (four catch-ups are planned, so about 12), plus about 1 session for every 2–3 rule changes. There were five rule changes on 18 December alone, so that part cannot be bounded until you say whether the game is frozen. The draft said 140 to 180; review found it had left out one review per milestone and the cost of catching up.

**The biggest risks:**
1. **Speed.** Godot may be too slow in the heaviest scene, above all in the web build on a slower PC. Speed is measured at every fight milestone, and the full test comes early.
2. **Hidden rule details** stop the two games from matching exactly: the order of random draws, foes that disappear while the game is walking the list, and numbers held inside delayed weapon effects. Review has already corrected the plan's description of the order of one game step and of the order of saving at the end of a run.
3. **The JavaScript game keeps changing.** Every rule change has to be carried across. Example: on 19 December the collaborator made the Ascent gift "Spirit of the Peak" roll its blessing when the gifts are dealt instead of when it is picked, which moves a random draw. A tool lists each change. The game's files are also being sorted into folders; the tools find files by name, so that does not break them.
4. **Losing a save** (found on review). Godot cannot catch errors the way JavaScript does, so a bug while loading a save could leave an empty account that is then saved over the real one. The plan adds checks that refuse to save in that case.
5. **A stop when the usage limit runs out** (found on review). Each agent works in its own folder and pushes after every checked step, so a stop loses at most the step in progress.

## 2. Conventions and decisions (one line each)

**The speed approach is decided (19 December 2026).** The owner answered the speed question: the whole fight stays inside Godot, in GDScript with the heavy loops rewritten and no compiled code beside it ("We'll stick to godot, dont think splitting the brain architecture is a good idea personally speaking"), with Godot's built-in systems allowed where they improve performance ("If there are systems within godot that would improve performance we can utilize them"). So there is no GDExtension. A built-in system whose results are identical step by step (bulk functions on packed arrays, a thread for the fight step, MultiMesh drawing, the physics server used only to find what is near) may be used once a test shows the hashes unchanged. One that changes results (the physics engine moving the crowd, way 2 in speed.md) gives up the step-by-step comparison, so it is put to the owner with numbers before it is used. The plan's two halves remain as the order of work. **Wave A (section 8) contains no Godot fight code. Wave B starts with B0 (the fight contracts C0, terrain layout T1 and collision T2), which may now start; C1 onwards still needs PB.** Where this plan named compiled C as a fallback, the text has been amended: see the failure table in section 6.

1. **Clock.** `Fight.time += DT` every step, exactly as `tick` does at game.js:1165, plus an integer `step_no`. Never `time = step_no*DT`. In Godot 4.8, 600 additions of 1/60 give 10.0000000000001, not 10 (measured). The decided phrase "its clock from its step count" means "no wall clock". (fight-core report; game.js `tick`)
2. **Branches.** All port work lives on a long-lived `port` branch and is never pushed to `main`, because `main` deploys. `main` is merged into `port` when the base moves; nothing is rebased or force-pushed. Phase 0 changes reach `main` only through small pull requests. (CLAUDE.md Git)
3. **Base commit.** `godot/PARITY_BASE` holds the commit of `main` last merged into `port`. Every reference is recorded there. (harness report)
4. **Random streams.** F is the fight. L is loot during a run and at its end (`makeItem`, `nextPage`, `randomShardHero`). Both are mulberry32, owned by the fight and seeded from the run seed by the rule phase 0 lands. Lobby actions take `ctx.rng`. The cosmetic stream C belongs to the view and is never compared. (phase0 §1; fight-world §7.3) Draw order is whatever the JavaScript source does at PARITY_BASE. A known move since the inventory: on 19 December (497a3e2) the Ascent gift "Spirit of the Peak" rolls its shrine blessing when the gifts are dealt (`ascDeal` → `ascResolveGift` → `evBlessings(1)`), not when it is picked; that draw is on F, at deal time. Values drawn from C but stored in rule objects (`zone.rot`, `w.par[].rot`) are excluded from the hash by name (section 6).
5. **Hash.** SHA-256 over little-endian float64 values, laid out field by field, cut to 16 hex digits. NaN is written as 0x7FF8000000000000. One layout file serves both sides. Per-second part hashes plus a per-step chain are committed; per-step hashes are made on demand. (harness §4–5)
6. **Foe identity.** A foe uid is assigned in `spawn` at creation (phase 0 step P2). Slots are valid only until the next compaction. Anything kept across a compaction holds the uid. Removed foes leave a "grave" record for the whole run. (fight-core, weapon-kits, terrain reports) Zones (and any shot a weapon keeps) also get a uid at creation (P2), because weapon state and delayed calls keep using zones after the cap of 34 removes them (artsx3 `w.seas`, `ax0ParasolSnap`). `ArtZone` stays a RefCounted object; weapon state refers to it by uid.
7. **Walks.** Every walk over foes, shots, pools or the sick list that can call `hit`, `spawn` or an emit is written as `while i < live_count`. The live count is re-read every time, and nothing is compacted during the walk. (fight-core §5)
8. **Packed arrays.** In Godot 4.8, a packed array kept in a local variable shares its data with the store: writes and appends through either are seen by both (measured). Local aliases of columns are therefore safe in GDScript. For a GDExtension, the C trial (`trials/godot/speed/native/twin_ext.c`) already indexes packed arrays from C and matched the JavaScript hashes, so writes from C do reach GDScript there.
9. **Effects and vfx.** After phase 0b step 2 these are view-only events, not fight state. Checked: rules read `artRun.vfx` only for its length at the cap of 200, and `effects` only in the `runNumber` gate, which moves to stream C.
10. **Statuses.** Per-foe status columns are registered with the FoeStore and compacted with it. Their defaults stand in for JavaScript's "missing": −INF for time comparisons, 1 for `vuln`, 0 otherwise. (weapon-engine §2)
11. **Weapon state.** Each weapon's state is a Dictionary that uses the JavaScript field names. Foe references inside it are uids. There are at most a handful per hero, so the hash and the debugging dump can be generic. (weapon-kits §2) Kit Dictionaries, `fx.cd` and the run-time `artCooled` keys are hashed with sorted keys (the open-key rule). JavaScript's module-level fight state (`ax2S`, `ax3Dashed`, the `ax0` scratch values, `artRun.ringCrit`, `artRun.calm`) is hashed in part WEAPONS like weapon state.
12. **Kit files.** One file per weapon, union and hero extension. Shared helpers live in one file per kit package, owned by that package. A generated `kit_index.gd` lists them. (weapon-engine registration, adjusted)
13. **Hook order.** Module listeners run in JavaScript load order: arts, ranks, terrain, vows, ascent. There is no try/catch isolation; a rule error fails the test. (fight-core §2) JavaScript does isolate errors, in three ways: `artXRun` switches a failing handler off for good, `runSlot` switches the solids or win-gate slot off, `gameEmit` logs and carries on. Godot copies none of them, so a reference is valid only if its end record shows none fired (`errors:0`; true of all 42 golden fights, measured by a critic), and `compare.cjs` refuses any other.
14. **Choices.** Card dealing, reroll, banish and auto-pick are rule code. Phase 0 step P8 moves them from hud.js into game.js. The auto-boon setting becomes a run input and a recorded command. (screens-sound §7) Cards are dealt where the game deals them: inside the step, before the `tick` listeners. Today `rec.cjs` deals after the step, which puts the Vow and Ascent draws in a different order, so R1 Vow and Ascent references are recorded only after P8.
15. **Commands.** Each step takes per hero `(mx, my, dash)` as 64-bit floats: the resolved axes before normalising. Dash is applied before the step body, where the recorder calls `dash()`. Picks and panel actions go between steps. (game.js `runPlayer`)
16. **Data.** One exporter, `tools/port/export.cjs`, writes `godot/data/content/*.json`. They are read only with the project's exact JSON reader. Floats are never generated into `.gd` files, because a literal `5e-324` became −0 (harness, measured). **Finding the game's scripts.** The scripts are being sorted into folders on a branch: `index.html` stays at the root, scripts go to `src/shared`, `src/fight`, `src/weapons`, `src/account`, `src/screens`, `src/sound` and `src/view3d` (with `world`, `heroes`, `foes`, `masters`, `effects` below it), styles to `styles/`. File names do not change, so references such as `game.js:1165` or `arts.js:181` stay valid. Every tool that reads game scripts (`export.cjs`, `export-view.cjs`, `drift.cjs`, `coverage.cjs`, `kit_index.cjs`, `callorder.cjs`, the codemods, the P1 det suite, `rules-vm.cjs`) finds them by file name through `tests/lib/paths.cjs` `findIn(dir, name)` and never assumes a flat folder. Load order is read from the script tags in `index.html`. History tools follow renames (`git log --follow`).
17. **Tags.** Every ported function carries `## js: <name> @<sha8>`. A drift tool compares those tags with the fingerprints. (harness §3)
18. **Account.** The account is an ordered tree of Dictionaries that is the save text. Actions are `static func(acc, args, ctx) -> AcctResult`, and `metaV` is raised only in JavaScript first. (account-saves §1) GDScript has no try/catch: a cleaner that hits an error returns an empty or partial result and the caller carries on (measured by a critic, Godot 4.8 headless, exit code 0). The "broken" hold is therefore raised by checks, not by exceptions (M3, M4). The save stamp `sav.id` is drawn from `ctx.rng` through an exact `JsNum.to_radix36`, never `randi()` (a naive base-36 loop differs from V8 in 13.9% of draws, measured by a critic). `ctx.day` is the local date in JavaScript's unpadded form (`2026-1-5`), never UTC.
19. **No JavaScript change where Godot can copy the behaviour exactly:**
    - `tierMul`: exported as a 1..99 table.
    - `toFixed`: an exact `JsNum.to_fixed` in Godot.
    - The eclipse sort: a stable insertion sort in Godot.
    - `artStepSick`: Set semantics copied exactly, as an insertion-ordered list with tombstones: a delete leaves a hole, an add appends, and the walk runs while `i < live length`, so an entry deleted and re-added in one pass is visited again, as in JavaScript.

    This overrides phase0 §4 and §7 0b-7 at those sites. (weapon-engine §5; account-saves §7)
20. **Two hot grids:**
    - Push-apart: an exact twin of `runSeparate`, fallbacks included. (docs/js-game/frame-pacing.md)
    - Foes during the weapon step: one FoeGrid built at the start of `artTick`. Foes do not move, appear or disappear inside `artTick`; two analysts checked this by reading, and a debug assertion guards it. Results are sorted by list order. **The grid is valid only from its build at the start of `artTick` to the end of `artTick`.** Fight keeps `grid_valid`; every ArtApi query checks it and uses the plain scan when it is false, and a debug assertion checks it is cleared on leaving. Queries do run outside `artTick`: the dash hooks (`artRingDash`, `ax4DashCut`, the shade volley) from `dash()` before the step, and the parry (`ax4Ward` → `ax4Riposte` → `artBlast`) from `hurt()` inside the foe walk, after earlier foes have moved (game.js:474, artsx4.js:140, 225).
21. **Tests.** Tests print `PASS <suite>`. The runner reads the logs, because Godot exits with code 0 after script errors (trial). Godot always runs with `--headless`.
22. **The web save.** Until the account work matches JavaScript, a Godot web build only reads `mistbound.survival.v1` and writes to a separate preview key. (harness §9) The preview build is served from a separate origin or a local server until CL1, not from a sub-path of the live site, because the live game's cloud code deletes local keys on its own origin (cloud-only mode, sign-out; cloud.js:41–54, 705–711). Since the web build's cloud sign-in (docs/godot/cloud.md, 21 December 2026), Godot keeps its own cloud-only choice under `mistbound.godot.cloud.only.v1` (the browser game's `mistbound.cloud.only.v1` is never read, written or removed): the progress is kept in the cloud and the browser keeps a working copy under the preview key. Godot writes its mark `mistbound.godot.cloud.v1` and the sessionStorage keys `mistbound.cloud.tab.v1`, `.justLoaded.v1` and `.guest.v1` as cloud.js does (they live in one tab), and never writes or deletes the browser game's localStorage keys. Godot writes `mistbound.survival.v1` only at CL1 and only with the owner's yes. Preview progress goes back through the existing file or code import with `savCompare`. **Renamed 22 December 2026** (the owner: "use the new name sworntotheend ... and not mistbound"): every key the Godot build writes is now `sworntotheend.*` — the account `sworntotheend.account.v1` (read first; else the earlier test builds' `mistbound.godot.preview.v1`, else the browser game's `mistbound.survival.v1`, both only read), `sworntotheend.cloud.only.v1`, `sworntotheend.cloud.v1`, `sworntotheend.cloud.tab.v1`, `.justLoaded.v1`, `.guest.v1`, `sworntotheend.audio.v1`, `sworntotheend.prefs.v1` (the mistbound settings are copied over once) and the desktop Undo `sworntotheend.saves.undo`. The Godot build does not take over the browser game's keys at CL1: it keeps its own names for good.
23. **Number built-ins.** Godot's `max`, `min`, `maxf`, `minf`, `maxi`, `mini`, `clamp`, `clampf`, `round`, `roundf`, `sign`, `signf`, `snapped`, `int(`, `floor`, `ceil`, `posmod` and `%` on floats differ from JavaScript at −0, NaN, halves and overflow (measured by a critic: `max(0.0,-0.0)` gives −0, `maxf(NAN,1.0)` gives 1, `round(-2.5)` gives −3, `int(NAN)` gives INT64_MIN). Under `sim/`, `account/` and `save/` they are banned outside `core/js/js_num.gd`, and so are `randi`, `randf` and `randomize`. One exception, for speed: inside the hot loops named in section 10, an inline `a if a > b else b` is allowed where a comment says why −0 and NaN cannot reach it; the reviewer checks the comment and a debug assertion guards it. Reason: a function call in an inner loop costs 35–70 ns (measured, speed.md), and a JsNum call on every comparison in the hottest code would eat the gain from rewriting the loops.
24. **Per hero.** Fight takes one AcctView and one RunLedger per hero, `summary(hi)` gives one summary per hero, every FightCommand carries a hero index (0 today), and "hero down" is a loop that ends the run when every hero is down. No co-op behaviour is built beyond this. (future critic O2)
25. **No state shared between fights.** Content arrays and dictionaries are made read-only at load (`make_read_only()`); kit instances are built per Fight and hold no member variable except `mod`.
26. **Where Windows saves live.** `project.godot` sets `application/config/use_custom_user_dir=true` and a permanent `custom_user_dir_name`. That name joins the never-rename list, because otherwise renaming the project (done once already) would move every desktop save.

## 3. The folder tree of `godot/` (branch `port`)

```
godot/
  project.godot  export_presets.cfg  AGENTS.md  PARITY_BASE  README.md     # harness owner only
  core/          det_math_v8.gd (copy of tools/detmath/godot/, checked equal), rng_stream.gd
    js/          js_num.gd (round, to_fixed, imul32, i32/u32, NaN max/min, num_text; no pow, see P13)
                 js_json.gd (exact reader/writer; moved from trials/godot/saves/proj/save/)
    content/     content.gd, fn_registry.gd, content_ids.gd (generated)
  data/content/  *.json, manifest.json, js_functions.json                # written only by the exporter
  data/view/     looks.json, stages.json, camera.json                    # hand-made look data / view export
  sim/fight/     fight.gd fight_config.gd fight_command.gd hero_state.gd run_tune.gd fight_run.gd
                 foe_store.gd foe_extra.gd foe_grave.gd foe_spawn.gd director.gd foe_ai.gd separation.gd
                 foe_grid.gd hero_rules.gd combat.gd choices.gd fight_events.gd fx_log.gd fight_module.gd
                 fight_setup.gd
  sim/world/     hazard_list.gd storms.gd masters.gd stage_events.gd drop_list.gd run_loot.gd run_end.gd
                 run_summary.gd
  sim/arts/      art_defs.gd art_run.gd art_api.gd art_shots.gd art_zones.gd art_later.gd art_status.gd
                 art_combat.gd art_engine.gd art_deck.gd art_kit.gd art_ext.gd passive_fx.gd
                 kit_index.gd (generated by tools/port/kit_index.cjs)
    kits/        sword.gd … (28)      unions/ tribulation.gd … (18)      ext/ ext0.gd … ext4.gd
    shared/      k1a.gd k1b.gd k2.gd …  (one per kit package; helpers used by several kits)
  sim/terrain/   ter_hash.gd ter_field.gd ter_collide.gd ter_step.gd
  sim/modes/     vow_run.gd asc_run.gd rank_module.gd
  account/       acct_ctx.gd acct_result.gd acct_content.gd acct_clean.gd acct_rules.gd acct_roll.gd
                 hero_build.gd acct_view.gd run_ledger.gd acct_actions.gd acct_bank.gd vow_rules.gd
                 asc_bank.gd arsenal_rules.gd
  save/          kv.gd kv_memory.gd kv_file.gd kv_web_local.gd save_store.gd save_file.gd (later: cloud_client.gd)
  harness/       hash_layout.gd (generated) state_hash.gd recording.gd replay.gd state_dump.gd
  app/           main.tscn main.gd run_driver.gd prefs.gd
  ui/            input/ (move_keys, touch_stick, command_log)  text/fmt.gd  models/*.gd
                 hud/  overlays/  lobby/ (lobby.tscn, pages/, dialogs/)
  audio/         sound_cues.gd sfx_player.gd mixer.gd ambience.gd music_director.gd sfx/ (baked) sound_defs.json
  view/          fight_view.gd camera_rig.gd stage_env.gd
    build/       hero_draw.gd foe_draw.gd boss_draw.gd tele_draw.gd world_draw.gd item_draw.gd shot_draw.gd
                 zone_draw.gd status_draw.gd text_draw.gd draw_sink.gd
    kits/        vfx_looks.gd kit_draw.gd      layers/  shaders/ (3)   models/ (later)
  tools/         replay_cli.gd bench.gd view_bench.gd
  status/        <milestone>.md: done, next, last check output (section 9)
  tests/         run_all.gd port_test.gd, then one folder per area: core fight world arts kits terrain modes
                 account save harness ui audio view
```

These files live at the repository root on `port`:
- `tools/port/` holds `export.cjs`, `export-view.cjs` (headless Edge), `drift.cjs`, `coverage.cjs`, `kit_index.cjs` and `codemods/`.
- `tests/lib/rules-vm.cjs` is the one shared vm loader. It and every tool above find game scripts by name through `tests/lib/paths.cjs` `findIn(dir, name)` (convention 16).
- `tools/port/callorder.cjs` writes the call list of the step functions (section 4).
- `tests/parity/` gains `rec3.cjs`, `layout.json`, `compare.cjs`, `dumpdiff.cjs`, `scenarios/*.json` and `ref/`.
- `tests/port/acct/` holds `ref.cjs` and `fuzz.cjs`.
- `tests/godot/` holds `run.cjs` and `web.cjs`.
- `tools/audio-bake/bake.cjs` bakes the sound effects.
- `docs/port/rule-changes.md` is the running list of JavaScript rule changes.

Class names are unique across the project. The view's builders are `*Draw`, so they do not clash with the account's `HeroBuild`.

Generated files (`data/content`, `content_ids.gd`, `kit_index.gd`, `hash_layout*.gd`) are not committed on package branches: `GT` runs the generators first, and only the integrator commits them on `port`. The hash layout is one file per part (`tests/parity/layout/<part>.json`), not one `layout.json` (section 6).

## 4. Interfaces fixed before parallel work (milestone C0)

```gdscript
# ---- core ----
class_name RngStream extends RefCounted          # mulberry32, bit-equal to JS
var state: int; var draws: int
func _init(seed: int) -> void
func next() -> float

class_name Content extends RefCounted            # loaded once from data/content, read-only
static func load_dir(path: String) -> Content
func table(name: String) -> Array
func row(name: String, id: String) -> Dictionary
func ids(name: String) -> PackedStringArray       # JS key order
func id_of(table: String, id: String) -> int     # interned int ids (kinds, src, looks, events)

# ---- the fight ----
class_name FightConfig extends RefCounted
var hero_kinds: PackedInt32Array; var stage: int; var peril: int; var seed: int
var auto_boon: PackedInt32Array                  # per hero, -1 = off
var scenario: Dictionary                         # test-only knobs: director_off, events_off, terrain_off,
                                                 # boss_at, force_event, immortal; never set in play

class_name Fight extends RefCounted
const DT := 1.0 / 60.0
const RULE_W := 1280.0
const RULE_H := 720.0
enum { READY, RUNNING, CHOOSING, PANEL, PAUSED, OVER }
var time: float; var step_no: int; var state: int; var kills: int
var rng: RngStream; var loot_rng: RngStream
var heroes: Array[HeroState]; var foes: FoeStore; var run: FightRun; var tune: RunTune
var boss_uid: int                                # -1 = none
var arts: ArtEngine; var shots: ArtShots; var zones: ArtZones; var later: ArtLater; var status: ArtStatus
var hazards: HazardList; var storms: StormRules; var masters: MasterRules; var stage_ev: StageEvents
var drops: DropList; var loot: Array[RunLoot]
var ter: TerField; var vows: VowRun; var asc: AscRun
var choices: ChoiceQueue; var events: FightEvents; var fxlog: FxLog
var grid_valid: bool                             # true only inside arts.tick (convention 20)
var modules: Array[FightModule]                  # [arts, ranks, terrain, vows, ascent], JS load order
func _init(cfg: FightConfig, content: Content, accts: Array[AcctView], ledgers: Array[RunLedger]) -> void  # one per hero
func start() -> bool                             # game.js start/ready/runClear + 'prestart'/'start'
func step(cmd: PackedFloat64Array) -> void       # stride 3 per hero: mx, my, dash(0/1)
func command(c: FightCommand) -> void            # c.hero (0 today); PICK i, REROLL, BANISH i, SET_AUTO id, ASC_*, PAUSE, RESUME, QUIT
func end(won: bool, fell: bool) -> void
func summary(hi: int) -> RunSummary              # valid when state == OVER; one per hero
func record() -> RunRecord                       # seed, base, config, aids, command-log hash
func target_hero(foe_slot: int) -> int           # 0 today; the only place a co-op target rule will go
# services used by every area (slot arguments; never stored across a compaction)
func spawn(kind: int, o: SpawnOpts) -> int       # slot, or -1
func make_room(n: int) -> void
func vanish(slot: int) -> void
func hit(slot: int, n: float, src: int, proc: bool = true, crit: int = -1, quiet: bool = false, hi: int = 0) -> float
func kill(slot: int, crit: bool, src: int) -> void
func knock(slot: int, fx: float, fy: float, force: float) -> void
func hurt(hi: int, n: float) -> void
func heal(hi: int, n: float) -> void
func nearest_foe(x: float, y: float, max_d: float) -> int
func foes_within(x: float, y: float, r: float, out: PackedInt32Array) -> int
func random_foe(hi: int, max_d: float) -> int
func lightning(n: int, dmg: float, src: int) -> void
func level_up(hi: int) -> void
```

**`Fight.step` order** (game.js `tick` at HEAD, which phase 0 will leave in this order). Where this list and the JavaScript source at PARITY_BASE disagree, the source wins. `tools/port/callorder.cjs` writes the call list, with line numbers, of `tick`, `runDirector`, `runMoveFoes`, `artTick`, `end` and `runBank`, and `drift.cjs` flags every change to it. Items 5, 8 and 11 were corrected on review (game.js:270–283 and 457–475, arts.js:803–807; item 5 re-read by the reviser).
1. If the state is not RUNNING, return; nothing advances.
2. Apply the dash flags, in hero order.
3. Copy previous positions for the view. These are not hashed.
4. `time += DT`, `step_no += 1`, update the DPS ring, count down `shake`/`hurtT`.
5. Director, in this order, each part drawing from F: the master summon when `time ≥ run.bossAt` and none is out (`on_boss`); the elite, not while a master is out or during an event warning (`on_elite`); the storm; the gust; then ambient spawns (one, and a second phased in between 0:45 and 1:45).
6. `stage_ev.tick`, which calls `on_event` in the terrain and vows modules.
7. Hero movement, per hero: command axes, with a `steer` hook that is null.
8. Foe walk over the live length, per foe: far-vanish check, hit timer, master stun clear, slow and stun countdown, the AI `match` (master moves), knockback, separation, then contact. Contact can call `hurt`, and through it the ward hooks (parry), while `grid_valid` is false.
9. The `solids` slot (terrain).
10. `hazards.step`.
11. `arts.tick`: `artRun.volts = 6` and `artRhythm`, then ext tick hooks → kits in weapon order → unions in fused order → gold bell → shots over the live length → zone snapshot → later calls → sick list.
12. `foes.compact_dead()`.
13. If the boss is dead: the `win_gate` modules, otherwise `end(true, true)`.
14. Each hero with hp ≤ 0 is down; when every hero is down, `end(false, true)` (today's behaviour with one hero).
15. `drops.collect`.
16. Level-up when xp ≥ goal, per hero.
17. `choices.next()`: deals inside the step, before the tick listeners; a loop that may apply several auto picks.
18. `on_tick` modules (vows, then ascent).

```gdscript
class_name FoeStore extends RefCounted
const ELITE := 1, BOSS := 2, DEAD := 4, GONE := 8, SOLID := 16
enum Fate { ALIVE, DEAD, GONE }
var n: int; var next_uid: int
var uid: PackedInt64Array
var kind: PackedInt32Array; var flags: PackedInt32Array; var qi: PackedInt32Array
var loot: PackedInt32Array; var ev: PackedInt32Array; var sep_k: PackedInt32Array
var x: PackedFloat64Array; var y: PackedFloat64Array; var r: PackedFloat64Array
var hp: PackedFloat64Array; var max_hp: PackedFloat64Array; var speed: PackedFloat64Array
var hit_t: PackedFloat64Array; var stun: PackedFloat64Array; var slow: PackedFloat64Array
var kx: PackedFloat64Array; var ky: PackedFloat64Array; var dmg: PackedFloat64Array
var cd: PackedFloat64Array; var seed: PackedFloat64Array
var arrow_at: PackedFloat64Array                 # view-only, default -INF, not hashed
var px: PackedFloat64Array; var py: PackedFloat64Array   # view-only
var extra: Array[FoeExtra]                       # master/rival/rider/warden fields; null for plain foes
func add(kind: int) -> int
func slot_of(uid: int) -> int
func fate(uid: int) -> int
func grave(uid: int) -> FoeGrave                 # x, y, r, hp, max_hp, flags, fate; kept the whole run
func register_f64(name: StringName, dflt: float) -> int   # extra columns (statuses), compacted together
func col_f64(i: int) -> PackedFloat64Array
func compact_dead() -> void                      # runKeep: keeps order, moves every column
func remove_at(slot: int) -> void                # splice; only if phase 0b step 4 has not landed

class_name FightEvents extends RefCounted        # per-step log for view and sound; rules never read it
enum { SPAWN, ELITE, BOSS, BOSSDOWN, KILL, HIT, HURT, WARD, REVIVE, DASH, HEAL, LEVELUP, PICKUP, CHEST,
       STORM, HAZARD, CAST, GUST, EVENT_PHASE, FIRE, UNION, AWAKEN, SEEN, CHOICE_OPEN, PICKED,
       ANNOUNCE, TOAST, TERRAIN, ASC_PANEL, START, END }
var n: int; var kind: PackedInt32Array; var hero: PackedInt32Array
var a: PackedInt64Array; var b: PackedInt64Array
var x: PackedFloat64Array; var y: PackedFloat64Array; var v: PackedFloat64Array
func push(k: int, hi: int, a: int, b: int, x: float, y: float, v: float) -> void
func clear() -> void                             # called by RunDriver / Replay after readers, never by rules
class_name FxLog extends RefCounted              # vfx, floats, bursts, puffs: look id + 8 floats; view-only
func push(look: int, x: float, y: float, life: float, p: PackedFloat64Array) -> void

class_name FightModule extends RefCounted
func listens() -> int: return 0                  # bitmask; Fight builds per-hook lists once
func on_prestart(f: Fight) -> void: pass
func on_start(f: Fight) -> void: pass
func on_spawn(f: Fight, slot: int) -> void: pass
func on_elite(f: Fight, slot: int) -> void: pass
func on_boss(f: Fight, slot: int) -> void: pass
func on_bossdown(f: Fight, slot: int) -> void: pass
func on_hit(f: Fight, slot: int, dmg: float, crit: bool, src: int) -> void: pass
func on_hurt(f: Fight, hi: int, n: float) -> void: pass
func on_ward(f: Fight, hi: int) -> void: pass
func on_hazard(f: Fight, type: int, hz: int) -> void: pass
func on_event(f: Fight, phase: int, ev_id: int, why: int) -> void: pass
func on_tick(f: Fight, dt: float) -> void: pass
func on_end(f: Fight, s: RunSummary) -> void: pass
func solids(f: Fight, dt: float) -> void: pass
func win_gate(f: Fight, boss_uid: int) -> bool: return false

# ---- weapons ----
class_name ArtKit extends RefCounted             # sim/arts/kits/<id>.gd, unions/<id>.gd, shared/<pkg>.gd
var mod: int                                     # registry index, set by ArtEngine; kits are built per Fight, no other member vars
func tick(f: Fight, h: int, w: Dictionary, lv: int, dt: float, awake: bool) -> void: pass
func tick_union(f: Fight, h: int, w: Dictionary, dt: float) -> void: pass
func shot_steer(f: Fight, s: int, code: int, dt: float) -> void: pass
func shot_hit(f: Fight, s: int, foe: int, code: int) -> void: pass
func shot_boom(f: Fight, s: int, foe: int, code: int) -> void: pass
func shot_land(f: Fight, s: int, code: int) -> void: pass
func zone_tick(f: Fight, z: ArtZone, code: int) -> void: pass
func later(f: Fight, c: ArtLaterCall) -> void: pass   # c: t, owner, mod, code, a[8], ref, foe uid
func each_hit(f: Fight, h: int, foe: int, code: int) -> void: pass
class_name ArtExt extends ArtKit                 # ext0..4: hero hooks, called in index order
func on_init(f: Fight, h: int) -> void: pass
func on_tick(f: Fight, h: int, dt: float) -> void: pass
func on_dash(f: Fight, h: int) -> void: pass
func on_kill(f: Fight, h: int, foe: int, crit: bool, src: int) -> void: pass
func on_struck(f: Fight, h: int, foe: int, dmg: float, crit: bool, src: int) -> void: pass
func on_ward(f: Fight, h: int) -> void: pass
func on_hit(f: Fight, h: int, foe: int, dmg: float, crit: bool, src: int, base: float) -> void: pass  # artX.hit
func on_hurt(f: Fight, h: int, n: float) -> void: pass   # artX.hurt
func mul(f: Fight, h: int, foe: int, src: int) -> float: return 1.0
# ArtApi ("A", static), the only engine surface a kit may call:
#  each / nearest(skip) / random_foes / each_in_line / in_arc / any / alive / cooled(key) / key(name)
#  deal(f,h,e,n,src,opts_kind,crit) / blast / chain / ignite / afflict
#  shoot(f,h,mod,x,y,a,v,life,r,dmg,src,look,pierce)->slot|-1 / volley / lob
#  zone(f,h,z)->ArtZone / later(f,h,t,mod,code)->ArtLaterCall|null / vfx(f,look,...)
#  due / step(lv,steps)->float(NAN past the end) / base / hero_d / flag
class_name ArtDeck                               # deal(f,h,n)->Array[ChoiceCard]; apply(f,h,card); banish(f,h,id)

# ---- world, terrain, modes ----
# HazardList.shoot(f,x,y,a,speed,dmg,look)  step(f,dt)  dissolve(i)  stop_missile(i)
# StormRules.tick(f,dt)   MasterRules.summon(f,def_ix)->uid   MasterRules.ai(f,slot,d,dt,pace)
# StageEvents.tick(f,dt) finish(f,why) nearby(f,hi,d) blessings(f,n)->PackedInt32Array apply_boon(f,hi,i)
# DropList.drop(f,kind,x,y,value,spread,min_r) roll(f,slot) collect(f,dt) pull_all(mask)
# TerStep.step(f,dt) strike(f,x,y,r,dmg) shot(f,s) on_hit(f,slot,dmg) on_event_spot(f,x,y)
# TerCollide.push(field,x,y,r)->PackedFloat64Array   (a query with no side effects; autododge can use it later)
# VowRun / AscRun / RankModule extend FightModule; AscRun.cmd_bank/up/gift(i)/down/quit(f)

class_name RunSummary extends RefCounted         # fixed key order; to_ordered() -> Dictionary for JsJson
# hero, stage, peril, won, fell, time, kills, elites, events, jade_raw, sealed, loot{items,stones,shards,pages},
# next_id_end, seen, jade_find, uniques, elder, run_tune, hero_xp_mul, p_level, awakens, unions,
# dmg(ordered), vows{deg,won,beaten}, ascent{purse,picks,n}, build
# RunSummary stays byte-equal to JavaScript's summary; nothing is added to it.
class_name RunRecord extends RefCounted           # kept beside the summary for every live run
# seed (issued by app/run_driver.gd, the one place a server can issue it later), PARITY_BASE, content hash,
# FightConfig (scenario must be empty in play), aids mask (auto_boon per hero, autododge), SHA-256 of the command log

# ---- account and saves ----
class_name AcctCtx extends RefCounted            # now_ms: int; day: String; rng: RngStream; c: AcctContent
                                                 # day: local date from now_ms and the system time-zone bias, in
                                                 # JS's unpadded form ('2026-1-5'); never UTC
class_name AcctResult extends RefCounted         # ok: bool; err: String; acc: Dictionary; out: Dictionary; persists: int
# AcctActions.<name>(acc: Dictionary, args..., ctx: AcctCtx) -> AcctResult
#   lobby (17): ascend recruit enhance salvage salvage_many equip lock open_item seen_all tree_buy
#   tree_respec claim_bounty claim_bonus vow_step vow_clear refund_ack arsenal_seen
#   system: restore daily_refresh rank_settle bank_run import_save undo_load start_over keep_this_tab
# HeroBuild.build(acc, hero: int, c: AcctContent) -> HeroState
# AcctView.of(acc, c, storage_has_save: bool) -> AcctView  # read-only snapshot; storage_has_save feeds artArsKeep
# RunLedger: next_item_id: int; seen: PackedStringArray; arsenal_keep_init (artArsKeep fills a null arsenal.keep
#   on the first deal); ascent_created (ascRec makes account.ascent lazily)   (the fight's only account writes)
# AcctBank.bank_run(acc, s: RunSummary, ledger: RunLedger, ctx: AcctCtx) -> AcctResult
#   order (game.js:1201-1205, 1239-1241; index.html load order): the runBank body, runTrack, asc_bank.bank
#   (on 'bank'), artSummary into result.build, then the 'end' listeners: arsenal_rules.on_end, ranks
#   rank_settle with its own persist when notes came out, vow_rules.on_end, sav.play; then the final persist.
#   The persist count is compared.
class_name Kv extends RefCounted                 # get(key)->Variant(String|null); set(key,text)->bool; remove(key)
class_name SaveStore extends RefCounted          # _init(kv); load()->Dictionary; persist(acc, ctx)->bool;
                                                 # hold: '', newer, broken, stale; keep_old(); hold_changed(text)
                                                 # 'broken' comes from checks, not exceptions: a shape check against
                                                 # metaFresh and the ext cleaners, and restore(parse(write(r))) == r;
                                                 # on failure nothing is written. sav.id: ctx.rng via JsNum.to_radix36.
                                                 # load promotes '<key>.json.tmp' if the main file is missing.
# Storage keys are the JS keys unchanged: mistbound.survival.v1, .gfx.v1, .audio.v1, .prefs.v1, .saves.v1 ...
# The Godot build's own keys (the owner, 22 December 2026: the new name, not mistbound): the account
# sworntotheend.account.v1, settings sworntotheend.audio.v1 and .prefs.v1 (the mistbound ones copied over once),
# the Undo sworntotheend.saves.undo, the cloud sync's sworntotheend.cloud.only.v1 and .cloud.v1, and the
# sessionStorage keys sworntotheend.cloud.tab.v1, .justLoaded.v1, .guest.v1 (convention 22, docs/godot/cloud.md).
# The browser game's keys (mistbound.survival.v1, .gfx.v1, ...) are only read, never written.

# ---- harness ----
# every rule area: hash_append(part: int, out: PackedFloat64Array) and dump_rows(part: int) -> Array
# parts: RUN HERO FOES SHOTS WEAPONS WORLD TERRAIN MODES (+ ACCOUNT at the end); counters: draws F, L
# WEAPONS includes the JS module-level fight state (ax2S, ax3*, ax0*, artRun.*) and live zones by uid
```

## 5. Data export

- **The script.** `node tools/port/export.cjs [--check]`, on the `port` branch. It loads the 16 rule files through `tests/lib/rules-vm.cjs`, finding each by file name (convention 16), so it works before and after the folder sort. After P8 it also loads the rule-side choice tables, and the screen text tables from hud.js and hall.js.
  - A second script, `export-view.cjs`, runs in headless Edge. It exports `r3Stages` after each stage's `r3Begin`, the camera constants, `baseR` per foe kind and the look name lists, because those need THREE loaded.
  - `tools/audio-bake/bake.cjs` makes the sound files.
- **Outputs:**
  - `godot/data/content/<table>.json`, shaped `{"schema":1,"order":[…],"rows":[…]}`. Sets are written as `{"$set":[…]}`, and Infinity and NaN as `{"$num":"Infinity"}`.
  - `manifest.json`: the base commit, plus the SHA-256 of each file.
  - `js_functions.json`: a fingerprint for every top-level function (590) and every function field (432).
  - `content_ids.gd`: generated integer constants only.
- **Behaviour stored inside tables.** Each slot is exported as `{"$fn":"artKits.sword","src":"<sha8>"}`, and FnRegistry fails if an id has no GDScript function.
  - Talent and rank closures are exported as source text, mapped through a hand-written `account/fx_map.json`. An unknown text fails the export.
  - Shrine boons are classified by the Proxy probe (fight-world §3). A boon the probe cannot classify fails the export.
  - Numbers inside function bodies are not exported. They are covered by the fingerprints and the references. **No `kit_tuning.json`** (weapon-kits §10 is right: it would mean retyping).
- **When it is rerun:** at every move of the base, and by any agent whose milestone needs a new table. `export.cjs --check` runs in every test pass and must print `EXPORT CURRENT, 0 unclassified`.
- **Completeness.** `tools/port/export-classes.json` sorts every top-level name of every rule file into table, function, view-only, page or ignored. A name that is new or unsorted fails `--check`, so a table the collaborator adds cannot slip past. `coverage.cjs` lists the JavaScript functions with no `## js:` tag, and the tags whose fingerprint is out of date.

## 6. The comparison harness

- **What is recorded.** `tests/parity/rec3.cjs` writes format `mistbound-parity/2` as JSON Lines:
  - **header:** the JavaScript commit, the scenario, heroes, stage, peril, seed, the account's exact save text, whether a save existed in storage (`storage_has_save`, which decides what `artArsKeep` offers), the content hash and the layout version;
  - **commands, run-length encoded:** `{from,to,slot,mx,my}`, plus dash, `pick{step,slot,offered,taken,auto}`, `asc` and `set_auto`;
  - **per game second:** the v1 hash fields, the part hashes, a chain hash over every step's combined hash, and the draw count per stream;
  - **end:** the summary, the account text after banking, the persist count, the final hash, and the error counters (`errors`, and whether `artXBad`, `gameBad` or a `runSlot` switch-off fired). A recording with any of them non-zero is not a reference.

  Per-step hashes are not committed. `--steps A:B` rebuilds them; all 42 fights take 13.3 s (measured).

  Once per base, `rec3 --dump` also writes a canonical state dump per game second (every field, gzipped JSON Lines). The dumps stay on the integrator's disk and are rebuilt from the base commit; they are never committed. Per-second part hashes are derived from the dumps with the current layout, so a layout change regenerates them without re-running JavaScript; only the per-step chain needs a JavaScript rerun.
- **Scenarios** are JSON files in `tests/parity/scenarios/`. One recorder serves every area; there are no separate area recorders. Options:
  - `--stub fn,…` replaces named functions in the vm, for early fight milestones;
  - director off, events off, terrain off; `--boss-at`, `--event id@t`;
  - `--kills uid@step`, `--immortal`, `--account fixture`, `--auto-boon id`;
  - `--ban ids`, a bot that rerolls or banishes, and Ascent command scripts;
  - **bench mode:** a fixed crowd, a forced build, scripted movement, every 6 steps (weapon-kits §4);
  - `--dump-start`.
- **The hash.** SHA-256 over little-endian float64 values, field by field within a part. Each area's `hash_append` adds `slice(0,n)` of its columns in `layout.json` order:
  - integers are written as float64;
  - strings are written as their exported ids;
  - missing values become the layout's defaults;
  - NaN becomes one fixed pattern.

  The layout is one file per part (`layout/<part>.json`), each owned by the milestone that ports that part; `hash_layout.gd` is generated from them. Kit Dictionaries, `fx.cd` and `artCooled` keys use the open-key rule (sorted keys). An exclude list names rule-object fields filled from stream C (`zone.rot`, `w.par[].rot`, and any others a grep for random draws stored in objects finds). Cost in Godot: 64–136 µs per step, replay only (measured, debug build).
- **The replay.** `godot --headless --path godot -s res://tools/replay_cli.gd -- --rec F` prints `PARITY OK <name>` or `PARITY DIFF <name> second S part P`. Godot replays the recorded commands and never runs the bot.
- **From a difference to its cause:**
  1. The per-second chain hash names the second.
  2. `compare.cjs` reruns both sides with `--steps` for that second and names the step and the part.
  3. `state_dump` on both sides plus `dumpdiff.cjs` names the entity and the field.
  4. The draw counters name the first draw that differs, and `rec3 --trace-draw N` prints the JavaScript call stack for it.

  **Limit.** About 20 `artLater` sites and about 40 shot and zone hooks keep their numbers inside JavaScript closures, which no hash sees. A wrong captured value shows at the step the call fires (up to 3 s later, artsx3.js:129), not where it was queued. The draw trace and the `state_dump` of Godot's `ArtLaterCall` (its arguments are in `a[8]`) narrow it down. If such differences prove hard to trace at G4, the fallback is a phase 0 step that turns `artLater(t, fn)` into `artLater(t, code, args)` records. It is not done up front because it rewrites about 60 sites in the live game.
- **The reference sets** are re-recorded at every move of the base.
  - **R0:** the 42 golden fights in format 2.
  - **R1, scenarios:**
    - the bench: 46 kits and 5 extensions, about 278 runs (weapon-kits §4);
    - 7 heroes × stages 2–5, seed 1;
    - peril 3 and 5 on stages 0–5;
    - 7 forced events × perils 0, 3 and 5;
    - 6 masters × perils 0 and 3;
    - each of the 14 Vows at full degree, plus one 30-point set;
    - 3 Ascent scripts (climb, fall, summit bank);
    - auto-boon on;
    - the reroll and banish bot;
    - an account at rank 5 or above, which has 4 weapon slots;
    - the stress scene.
  - **R2, account:** every save fixture of every version through restore, 10,000 fuzzed lobby actions, and the bank triples.
- **Coverage.** `tests/parity/looks.cjs` counts what R0 and R1 exercise: every weapon, union, passive, event, master move, hazard, terrain type and drop type. The pass requires all of them. Today the 42 golden fights use 12 of the 28 weapons, 0 of the 18 unions and only stages 0–1 (measured by the harness analyst).
- **What "pass" means.**
  - **Port parity:** every recording in R0 and R1 gives `PARITY OK` on the Windows desktop build: every part hash, every chain hash and the draw counters at every second, the end summary, and an account text that is identical to the byte.
  - **Account parity:** R2 identical to the byte, the save count and the draw count included.
  - **Web build:** 3 recordings at H8, and the whole of R0 at R1-web.
  - The statistical yardstick `accept.cjs` judges only the phase 0b changes in JavaScript; it is never the port's pass mark.
  - **Not covered:** Linux. Until L1 runs, the pass statement says "Linux server: unverified".
  - **Tiers, so a check fits in a session.** Per merge: the merged area's own scenarios plus 7 R0 fights (one per hero). Per gate: all of R0. At G5 and at every base move: all of R1, split over parallel headless Godot processes. Estimated: 16–60 s per stage-1 fight in Godot, 15–40 min for R0, several hours for R0+R1 (from Node's 0.12 ms per step, measured, times 8–30, plus hashing). H5 measures replay seconds per 10,000 steps, and that figure replaces this estimate. Every wave B and C exit check names its tier.
- **Speed gate (H7, `tools/bench.gd`).** 3,000 steps of the stress scene with hashing off (hashing alone costs 64–136 µs per step), from the release export and from the web build, on the owner's PC (i7-13700KF). It reports the mean and the 99th percentile per step, and Node's time on the same recorded steps. A frame at 60 per second is 16.7 ms and must also draw; on a PC half as fast the numbers double (speed.md). The bands are estimates built on speed.md's projection for the worst scene with rewritten loops (2–4 ms Windows, 3–7 ms web); the real fight in Godot has never been measured.

  | | pass | warn: tell the owner | fail |
  |---|---|---|---|
  | Windows release | mean ≤ 3 ms and p99 ≤ 6 ms | mean 3–4 ms or p99 6–8 ms | mean > 4 ms or p99 > 8 ms |
  | web build | mean ≤ 4 ms and p99 ≤ 8 ms | mean 4–7 ms or p99 8–12 ms | mean > 7 ms or p99 > 12 ms |
  | Godot ÷ Node, same steps | ≤ 12× | 12–15× | > 15× |

  The ratio band sits between the measured 8–12× (loops rewritten) and 19–30× (line for line): above 15× means a hot loop was translated line for line, whatever the milliseconds say. A web mean of 4 ms leaves about 8.7 ms for drawing on a PC half as fast; the draft's 7 ms left about 2.7 ms.

  **If it fails:**
  - Godot's built-in systems are allowed for speed (the owner, 19 December 2026: "If there are systems within godot that would improve performance we can utilize them"). Candidates, none measured yet: bulk functions on packed arrays, a thread for the fight step, the physics server as a finder of what is near. One is kept only if the hashes stay identical and the bench improves. They are tried when a number is in the warn or fail band, and at C7.
  - G1 (foes only) over its mark: stop before E1 and profile; the push-apart and the foe grid are the first to be rewritten further.
  - Warn band: carry on, tell the owner, and C7 targets the three most expensive functions.
  - Fail in the web build only: carry on with Windows (ship Windows first) and tell the owner with the numbers. The named hot functions are rewritten further in GDScript or moved onto a built-in Godot system that keeps the hashes identical; the web build waits until it passes or the owner decides otherwise.
  - Fail on Windows: stop the kit fan-out of wave C (it multiplies slow code) and rewrite the named hot functions, or move them onto a built-in Godot system that keeps the hashes identical. If it still fails, the owner is told at once with the numbers and the choices that are left; one of them is the physics engine for the crowd (way 2 in speed.md), which changes results. Compiled C kernels (way 3) are not a fallback: the owner decided on 19 December 2026 that the fight stays inside Godot.
  - The G2 scene has terrain and events off. One report-only run with terrain and an event on is added, because the real worst scene can have both.

- **Process test.** Fights A, B and then A again in one process must give the same hashes. A second test steps fights A and B in turn in one process and must give the same hashes as each run alone. A scan refuses, under `sim/`, `account/` and `save/`: `static var`, `Vector2`, built-in `sin`/`cos`/`atan2`/`hypot`/`pow`/`exp`, `randi`/`randf`/`randomize`, and the number built-ins of convention 23 outside `core/js/js_num.gd` and its allow-listed hot loops.

## 7. What must be added to the JavaScript game first (phase 0), in order

The rules for every step:
- Each step is a short branch and a pull request to `main`. Merge `main` into the branch before merging; never rebase or force-push.
- A step is merged only after `node tests/all.cjs` prints `ALL SUITES PASSED` on exactly what is merged, and a reviewer approves.
- Each pull request names the files it touches, so the collaborator sees it.
- Edits that sweep a whole file are re-runnable codemods (`tools/port/codemods/`): after a collaborator push they are run again on fresh `main` instead of merging by hand.
- **Precondition of P1:** the pull-request checks workflow of section 13 item 3 (syntax, golden compare, det suite; it does not block the deploy), agreed with the collaborator first. Without it, a rule change merged by anyone makes the goldens differ and no P step can show it is neutral.
- When `main` gains a rule change that is not part of phase 0, the lead re-records the goldens in a separate commit ("goldens moved to <sha>: <reason>") before the next P step merges.
- The folder sort (scripts into `src/…`, styles into `styles/`, on a branch) changes paths, not names. Codemods and suites find files by name; a P step that is open when the sort merges takes `main` and re-runs its codemod.
- Before P8, the lead updates fight-core.md §17 and the screens inventory for auto-select (`runNextChoice` now loops through `hudTryAutoChoice`).

**Phase 0a: the 42 golden fights must stay byte-identical.**

| # | change | files |
|---|---|---|
| P1 | Add `detmath.js` (from `tools/detmath/detmath.cjs`) as a classic script before the rule files. Add a new suite `tests/suites/det/` that fails when a rule file uses raw `Math.random`/`sin`/`cos`/`atan2`/`asin`/`hypot`/`exp`/`pow`. It starts with an allow-list file, so a new raw call becomes an entry in the rule-change list rather than a red `all.cjs` that blocks every agent. Before turning that suite on, agree with the collaborator that it runs in `all.cjs`. | new file, index.html, tests |
| P2 | Foe uid `e.uid=++run.uidN` at creation in `spawn`. `gameEmit('input',{dx,dy})` after the axes are resolved in `runPlayer`, plus an emit in `dash()`. Move `runBossLoot()` and `runSweepField()` out of `runBank` into `end()` just before it, keeping the same draw order. Give zones (and any shot a weapon keeps) a uid at creation, with no draw. | game.js, arts.js |
| P3 | A codemod sends the rule maths through detmath. Two agents can work at once: game.js, terrain, vows and ascent; and arts plus artsx0–4. | rule files |
| P4 | A helper for whole-number powers: a table recorded from V8 for n up to N, and repeated multiplication from the last entry above N. `x**2` becomes `x*x`, and `exp(-10*dt)` becomes a constant. Not `tierMul`, which the port takes as an exported table. | game, ascent, vows, terrain |
| P5 | Stream F as an object `run.rng`, the same mulberry32 in the same order. | about 85 sites |
| P6 | Ordered id lists in place of `Object.keys` walks on rule paths. A snapshot for the `terLive` walk only. Not `artStepSick` (weapon-engine §5 explains why a copy is not equivalent in general). | arts, game, vows, ascent, terrain |
| P7 | `RULE_W`/`RULE_H` = 1280×720 in the fight state. This changes fights in the browser (the arena no longer depends on the window size), so the owner is told. | game.js |
| P8 | Move the card rules into game.js: `runDeal`, `runChoose(i)`, `runReroll`, `runBanish(i)`, `runAutoPick`. hud.js calls them. `run.autoBoon` is set at start from `hudAuto` and changed by a command. This touches hud.js, which the collaborator edits, so agree it with him first; he may prefer to make the change himself. The recorder deals with `artChoices(3)` between steps today, so if the golden fights move, the agent must show the cause is that stand-in, re-record, and say so in the pull request. hud.js changed again on 19 December (6857884, frame-rate buttons): merge `main` first. | game.js, hud.js |

**Phase 0b: changes fights on purpose.** Each step is one pull request, judged with `accept.cjs` (100 bot fights per hero). The owner is told before it goes live.

| # | change |
|---|---|
| P9 | A fixed-step accumulator in `runFrame`: whole 1/60 s steps only, the remainder carried, a cap of 0.06 s. Keep the `r3PaceGate` behaviour. |
| P10 | Split the streams: F, C and L (convention 4). C takes the 12 cosmetic draws, `runNumber`, the thief spark, the rival ghost, the draws inside `artVfx` arguments, the guqin sound draw, `ascPrebuildEcho`, and the draws in r3 and sound files. L takes `makeItem`, `rollRarity`, `nextPage`, `randomShardHero` and `pick` during a run and at its end. This needs an rng argument on functions in meta.js and data.js. Those are rule functions, not save plumbing, but the owner is told. Lobby actions keep `Math.random`; the test runner seeds it. The Ascent gift "Spirit of the Peak" now rolls its shrine blessing when the gifts are dealt (`ascDeal` → `ascResolveGift` → `evBlessings(1)`, 497a3e2), not when picked; that draw stays on F, at deal time. Stream-C values stored in rule objects (`zone.rot`, `w.par[].rot`) are excluded from the hash by name. |
| P11 | Seeded Fisher-Yates for the two random-comparator sorts. Mark-and-compact in place of the `runCull` splice, with the separation-grid fallback adjusted to match. Remove the spread draws in `runDrop` when the spread is 0. **Not** `spawn`'s `cd` and `seed`: rules read both (the archer's first shot, game.js:350; the thief's weave, game.js:367; the side each foe slides round a solid, terrain.js:302), so they stay on F. Removing them would be a gameplay change needing its own step and the owner's yes. |
| P12 | `hypot` becomes `sqrt(x*x+y*y)` at rule sites. That is about 3.5 million calls per fight, and `sqrt` is exact on every platform. |
| P13 | `rollRarity` gets a portable formula in place of `random()**(1/(1+luck))`. H1 scheduled this on 19 December 2026: V8 takes `Math.pow` with a fractional exponent from the C library it was built with (its switch `--use-std-math-pow`, on in Node 24.11.1), so the last bit of the result can differ from one build to the next (read; not measured on a second machine). Measured on Node 24.11.1 against V8's own routine (`node --no-use-std-math-pow`): 98,461 of 1,000,000 game-shaped cases and 98,222 of 1,000,000 general ones differ, always by one step (`tests/godot/ref/pow_compare.cjs` on the branch `port`). One Godot routine cannot equal both, so `JsNum` has no `pow`. The formula is chosen in P13 and uses only what is the same everywhere (`+ - * /`, `sqrt`, the functions of `detmath`); how many of 1,000,000 seeded rolls change rarity is measured and told to the owner before it goes live. Also remove terrain draw code's writes to `shake`. |
| PB | Re-record R0 and R1 with `rec3` at the commit that holds P1–P13. That commit becomes the first `PARITY_BASE`. |

**Not proposed:**
- No change to `saves.js`, `cloud.js`, `cloud/` or the save plumbing in meta.js. The account is read through `metaRestore` and `save()` in the vm.
- No change to the eclipse sort, `artStepSick`, `treeTotals` or `tierMul`.
- No move of view writes into the rules (view report 7a): vfx is cosmetic (convention 9).
- `autododge.js` stays as it is. Recordings have it off, and the P2 input emit captures its output if it is ever on.

## 8. The milestone plan

"Sess." is estimated agent sessions. Every exit check runs without a window. `GT` stands for `node tests/godot/run.cjs <suite>`, which ends with `GODOT SUITES PASSED`.

**Wave A: no Godot fight code.**

Done so far, on the branch `port` (19 December 2026): H0 and H1. What was built, measured and decided is in `godot/status/H0.md` and `godot/status/H1.md` there. H1's exit check ran with 1,060,725 cases a run and 0 differences. Its `pow` measurement is the decision in row P13 (section 7).

| id | goal | JS covered | files | depends on | can run beside | exit check | sess. |
|---|---|---|---|---|---|---|---|
| PRE | pull-request checks workflow (with the collaborator) | — | .github/workflows (checks only) | his agreement | H*, M* | a pull request with a changed golden fight shows a failed check; the deploy is unaffected | 1 |
| H0 | Godot project, runner, maths and stream | trial AGENTS.md, test.sh | project.godot, AGENTS.md, core/det_math_v8.gd, rng_stream.gd, tests/run_all.gd, tests/godot/run.cjs | — | P*, H2, M0 | `GT core`: DetMathV8 copy equals source; 1,000,000 RngStream draws equal Node's; `use_custom_user_dir` set with a permanent name | 1 |
| H1 | JS number and JSON core | phase0 §3, trial save_json | core/js/* | H0 | H2, M0 | `GT js`: 5,000 Node cases (round, toFixed, imul, `\|0`, NaN max/min, number to text) give 0 differences; JSON parse 17,000/17,000 exact; max/min with −0 and NaN, round at halves, int of NaN and 1e20 as JS; `to_radix36`: 1,000,000 Node doubles, 0 differences. 1e6 fractional pow cases: the result is a decision recorded in the plan; if they differ, P13 is scheduled | 2 |
| P1–P8 | phase 0a | §7 | JS rule files | PRE; H0 for P1's Godot side | H*, M*, T1 | 42/42 golden identical; `node tests/all.cjs` gives ALL SUITES PASSED | 9 |
| H2 | exporter and fingerprints | 16 rule files (read) | tools/port/export.cjs, rules-vm.cjs, data/content | — | H1, M0 | `export.cjs --check` prints `EXPORT CURRENT, 0 unclassified`; run twice, identical bytes; scripts found by name in both the flat and the sorted layout | 2 |
| H3 | content loader, FnRegistry, coverage | — | core/content/*, coverage.cjs | H1, H2 | H4 | `GT content`: every table writes back identical to the byte; 20 named fields (weapon level steps, foe hp, realm thresholds) read in the vm and in Godot agree | 1 |
| H4 | recorder v2 and scenarios | rec.cjs, rec2.cjs, fight.cjs | rec3.cjs, layout.json, SPEC2.md, scenarios/ | — | H2 | the v1 fields of 42 v2 recordings equal golden/; two runs identical | 3 |
| H5 | hash, recording, replay | — | harness/*, tools/replay_cli.gd | H0, H4 | C0 | `GT harness`: 10,000 random states (NaN, −0, denormals) hash the same in Node and Godot; replay seconds per 10,000 steps measured and written into section 6 | 1 |
| H10 | drift and rule-change list | git history | drift.cjs, docs/port/rule-changes.md | H2 | all | on `147edc2..HEAD` it lists by name: the separation grid (runSep*, runSepPair, runSeparateAll, sepN/sepK, the cull's cuts), runNextChoice's auto-pick loop, press-order keys, autoDodgeSteer in runPlayer, e.arrowAt, foesWithin, runCollect, artKeep, artStepLater, artZoneNow, artStepShot's hit check, weaponSlots (rank ≥ 5, an int+bool), buildHero, the cloud keys and metaWrite's cloudSaved call, and ascDeal's gift roll (497a3e2). Any change to metaV or metaSteps is flagged "blocks save transfer". It follows renames into `src/` | 1 |
| M0 | account reference runner | meta, tree, ranks, vows, ascent, arts cleaners; sav line read only | tests/port/acct/ref.cjs, fuzz.cjs | — | H* | `ref.cjs --self` reproduces ver.cjs gold for every fixture; 2,000 fuzzed actions identical twice | 1 |
| M2 | account content | data.js, tree.js, rankTable, metaHeroBase | account/acct_content.gd, fx_map.json | H2, H3 | M3 | position lists equal a committed tests/saves/fix/order.json (today ver.cjs writes it on its first run, so this check cannot fail until it is committed: owner question 13); every closure text mapped | 1 |
| M3 | restore and upgrade | metaRestore and the 5 ext cleaners | acct_clean.gd | H1, M2 | M4 | every fixture, v1-distinct and future give the same bytes as M0; 600 stress saves; restoring twice changes nothing; the shape check flags each of 20 hand-damaged results | 1 |
| M4 | store and holds | metaLoad, metaWrite, holds, savOnWrite | save/kv*.gd, save_store.gd | M3 | M5 | ver.cjs hold sections ported: newer, stale and broken behave as in JS; `.v0` written once; an injected cleaner fault leaves the stored text byte-identical; a deleted main file with a good `.tmp` is recovered | 1 |
| M5 | pure rules and HeroBuild | rankIndex … treeTotals, buildHero, rank run perks | acct_rules.gd, hero_build.gd, sim/modes/rank_module.gd | M2, M3, C0 | M6 | 7 heroes × (fixtures + 200 fuzzed accounts): every HeroState field equal as 64-bit hex | 1 |
| M6 | random account parts | rollRarity, makeItem, nextPage, randomShardHero, daily | acct_roll.gd | M5, H1 | M7 | 5,000 seeded calls: identical items and draw counts; `ctx.day` equals Node's in 3 time zones; re-run automatically at PB (P10 and P13 change these functions) | 1 |
| M7 | lobby actions | the 17 actions, daily_refresh, rank_settle | acct_actions.gd | M4–M6 | M9 | 10,000 fuzzed actions: identical stored text after every persist, and identical persist and draw counts; the random parts re-run at PB | 2 |
| M9 | save file, code, undo | savCheck … savCompare, W0/W1 | save_file.gd | M3, M4 | M7 | JS files and codes of every version load identical; a Godot file passes JS savCheck | 1 |
| S0 | formatters | clock, hud, hall, sav, rank number formats | ui/text/fmt.gd | H1 | all | 2,000 Node values: 0 differences | 1 |
| AU1 | sound bake | sound.js (read) | tools/audio-bake, audio/sfx | — | all | 130 rows / 241 files baked at build time (manifest and hashes committed, the 13 MB of WAVs not: they are build output); hit, levelup and bossin hashes equal headless Edge | 1 |
| P9–P13, PB | phase 0b and references | §7 | JS game; tests/parity/ref | P1–P8, H4 | M*, T*, S0 | accept.cjs PASS per step; R0 and R1 recorded at PARITY_BASE | 7 |

**Wave B: the risky core with real content.** It waited for the owner's speed answer, which came on 19 December 2026 (the fight stays inside Godot, no compiled code), so B0 can start; C1 onwards also needs PB. B0 (C0, T1, T2, moved from wave A on review because they are fight code) comes first. `tools/bench.gd` is built in C0 and run at every wave B exit check, Windows and web, as a report-only trend line (speed.md: a speed test belongs in the test set from the first fight milestone).

| id | goal | JS covered | files | depends on | can run beside | exit check | sess. |
|---|---|---|---|---|---|---|---|
| C0 | contracts (section 4) as stubs; FoeStore; events; modules | — | sim/fight/* shells, ArtKit, AcctResult, RunSummary | H0 | M*, T* | `GT fight_store`: appends during a walk, compaction, uid and grave lookups, the A-B-A and interleaved tests, the banned-API scan, per-hero surfaces, read-only Content; `tools/bench.gd` runs a stub scene | 2 |
| T1 | terrain hash and layout | terHash … terClearAll | sim/terrain/ter_hash.gd, ter_field.gd | H2, H1 | T2 | `TER LAYOUT n/n identical`: 6 stages × 50 seeds × 40-point path; re-run at PB (P12 changes the solid radius's `hypot`, terrain.js:27) | 1 |
| T2 | collision | terPush … terFree | ter_collide.gd | T1 | M* | 20,000 Node push vectors bit-identical | 1 |
| C1 | run start and spawning | start, runClear, spawn, pick kind, cull, make room, vanish, master hp, ramp, peril curves | fight_setup, foe_spawn, run_tune, fight_run, a skeleton fight.gd step that C1 owns and C6 completes | C0, T1, M5, PB | W1 | start dumps for 7 heroes × 6 stages × peril 0/5 identical to the bit, with a scenario knob that turns the vows, ranks and ascent prestart hooks off (terrain's is real, from T1) | 1 |
| C2 | hero, chase, contact, plain separation, director | runPlayer, runRecharge, dash, hurt, heal, ward, revive, runMoveFoes (chase), runDirector (ambient, elite) | hero_rules, foe_ai, separation, director | C1 | W1 | stubbed 120 s scenarios, stages 0–5 × 3 seeds: per-step FOES/HERO/RUN identical | 2 |
| C3 + G1 | push-apart grid twin; foes-only speed gate | runSeparate and its fallbacks | separation.gd, tools/bench.gd (H7) | C2, H5 | E1 | C2 still identical with the grid on; foes-only bench under 1 ms per step on Windows release and under 1.5 ms in the web build (estimates from the twin's 0.41–0.49 and 0.62–0.74 ms, measured); on failure see section 6 | 1+1 |
| E1 | foe grid and queries | artEach, artNearest, artRandomFoes, artInArc, artEachInLine, artAny | foe_grid.gd, art_api (queries) | C0, C2 | C4 | 100,000 grid queries equal the plain scan; 2,000 queries on recorded crowds equal Node to the bit; queries outside arts.tick use the plain scan, tested with a parry under contact, ram and ringdao dash cuts and a gate union, recorded with dashes and taken hits | 1 |
| C4 | other foe AIs | runAi archer/rider/warden/thief/rival/master movement | foe_ai.gd | C2 | E1, W1 | scripted spawns of every kind: identical hashes and call logs | 1 |
| W1 | hazards and storm hits | runShoot, runHazard, 5 kinds, runStormHit, runHazards | sim/world/hazard_list.gd | C1 | C4 | 8 hazard scenarios identical per step | 1 |
| C5 | combat | hit, kill, knock, lightning, queries, damage-number gate | combat.gd | C4 | E2 | test weapon plus Dragon Whisker build: identical hashes and draws | 1 |
| E2 | shots, zones, later calls, deal contract | artShoot … artStepShot, artZone, artLater, artDeal | art_shots, art_zones, art_later, art_api | E1, C5 | W3 | 20 frozen-crowd scenarios × 300 steps identical | 1 |
| E3 | statuses and combat hooks | artAfflict, artIgnite, artVuln, artStepSick, artChain, on_hit/kill/dash, gold bell, rhythm | art_status, art_combat | E2 | W3, W4 | the same scenarios with every inscription at levels 1–3: identical; the sick list (tombstones) tested with flame 3, spread fire and venom re-igniting a foe dropped earlier in the same pass | 1 |
| E4 | engine, registry, passives, sword | artTick, artGrant, artForge, artCheckAwaken, artPassiveFx, artInit | art_engine, art_kit, passive_fx, kits/sword.gd, kit_index | E3 | W3, W4 | bench `kit:sword`, 8 variants identical; passive bench gives identical stat vectors | 2 |
| K1a | the stress-scene kits: spirit, bell | arts.js kits and their helpers | kits/spirit.gd, kits/bell.gd, shared/k1a.gd | E4 | W3, W4 | `BENCH spirit 8/8`, `BENCH bell 8/8` identical | 1 |
| W3 | masters | runSummonBoss, master AI moves, runBossWind, runBossCast, 6 moves | masters.gd | C4, C5 | E2–K1a | 12 master scenarios, 60 s each: identical | 1 |
| W4 | drops, pick-ups, chests, kill rewards | runRollDrops, runDrop, runCollect, runPickups, chest; the kill() pieces | drop_list, run_loot | C5, M6 | W3 | 10 scripted-kill scenarios: identical world and loot hashes | 1 |
| G2 | **speed gate with real content** | — | bench report | C3, K1a, W1, W3, W4 | C6 | stress scene (hero 0: sword, spirit, bell; passives fang, thunder, rain, dew; inscriptions flame, frost; master; 220 foes; terrain and events off): `PARITY OK` over 3,000 steps, and the H7 thresholds hold | 1 |
| C6 | full step order, modules, choices | tick order, runNextChoice, runLevelUp, the P8 card rules, end hand-off | fight.gd, choices.gd | C5, E4, W4 | E5 | stubbed-world recordings of hero 0; auto-boon recordings identical | 2 |
| E5 | the deck | artWeight, artChoices, artCard, artFusionCard, artBanish | art_deck.gd | E4, M5 | C6 | 1,000 seeds × 40 states: identical hands and draw counts; a pre-wave-8 account (no arsenal) with and without a stored save deals as JS | 1 |
| W7 | run end and summary | end steps 1–4, boss loot, sweep | run_end, run_summary | W3, W4 | M8 | 20 endings: summary JSON identical to the byte | 1 |
| M8 | bank | runBank, runTrack, jadeReward, and the bank/end listeners | acct_bank.gd, vow_rules (end part), asc_bank (stub), arsenal_rules | M7, W7 | S1 | 30 bank triples give an identical account text and persist count, in the order of section 4 | 1 |
| S1 | input and run driver | key and stick handlers, runFrame, blur pause | ui/input/*, app/run_driver.gd | C6 | S2 | scripted key and pointer events give identical per-step axes; the accumulator matches P9 | 1 |
| S2, S3 | HUD; choices, pause, results, help, auto-select | hud.js render and panel code | ui/hud, ui/overlays, models | S1, E5, M8 | VI1 | HUD strings equal JS on recorded states; golden recordings driven through the UI give identical hashes and command log | 3 |
| S4 | lobby shell and Courtyard, Wanderers page, start of a run | hallBuild, nav, courtyard, recruit, hallHeroes and the hero tracks (hallHeroTop … hallUnionHtml, hallExt.hero) | ui/lobby | M7 | S3 | scripted lobby clicks give a save identical to JS | 1 |
| VI1, VI2 | stand-in view: camera, ground, hero, foes, masters, status marks, numbers | r3core camera, r3hFrame, r3fFrameFn, r3bFrame, r3tFrame, runDrawOverlay3d | view/* | C2, C4 | S* | `VIEW TESTS PASSED`; replays identical with the view attached and detached | 2 |
| G3 | **first playable build** | — | app/main.tscn | S1–S4, M8, VI2, W7, E4 | wave C | headless script: lobby → start (hero 0, stage 0) → 3 level-ups → death → results → lobby. Account text and persist count equal `bank_run` of the same summary in M0; replaying the G3 command log gives the same hash as JavaScript; no error lines. The owner tries it on Windows. | 1 |

**Wave C: the bulk, in parallel. Gates in order at the end.**

| id | goal | JS covered | depends on | exit check | sess. |
|---|---|---|---|---|---|
| K1b | fan, staff, palm, gourd, talisman | kits and helpers | E4 | bench 5 kits × 8 variants | 1 |
| K2 | daggers, shade, knives, hammer, spear, quake, ribbon | arts.js | K1b | bench | 2 |
| K3 | guqin, brush, ringdao, dash hooks | arts.js | K1b | bench | 1 |
| K4, K5 | the 8 base unions (stable sort for eclipse, dead-foe records) | arts.js 1407–1605 | K2, K3 | bench ★1/★3/★5 | 2 |
| K6–K11 | hero kits Lin Mei, Shen Gu, Su, Lu ×2, Yan | artsx0–4 | K3 (K10 after K9) | bench, including master crowds and touch crowds | 6 |
| W2 | storm patterns and gust | runStorm, runGust | C6 | stages 0–5, 120 s, weapons off: identical | 1 |
| W5, W6 | stage events, blessings, rival duel, rider and warden data | evDefs, evLanes, evBlessings and the rest | W3, C6, T3 (free spot) | forced-event scenarios identical | 2 |
| T3 | breakables, the terrain step, re-entrant pools | runSolids, terDamage … terShatter | T2, C6, E2 | 7 heroes × stages 0–1 with terrain in the hash: identical | 1 |
| VO1, VO2 | Vows (account part; fight part) | vows.js | M7; C6 | 200 action lists identical; the prestart probe; 15 vow recordings | 2 |
| AS1–AS3 | Ascent floors, echo floors, banking (the gift blessing is drawn at deal time since 497a3e2) | ascent.js | C6, W5, M8 | Ascent scripts identical; saves after banking identical | 3 |
| E6 | arsenal account actions | artArsEnd, artArsFresh, keep migration | M7 | 50 fixtures identical | 1 |
| K12 | weapon integration | — | K*, W*, T3 | forced-build full fights for 7 heroes identical | 2 |
| S5–S9 | Armory, Chart, Bounties, Vows dialog, Summit and Rest, Save page, Records, Ranks, Library, Settings | hall.js, saves.js page, ranks/vows/ascent pages | S4, M9, VO1, AS1 | identical saves after scripted clicks; model strings equal JS | 5 |
| AU2, AU3 | sound cues, voices, mixer; ambience, music decks, stingers | sound.js listeners; music.js | AU1, C6 | identical cue log per frame; identical deck switches | 2 |
| VI3–VI5 | telegraphs, drops, terrain, shots, zones, vfx looks, held weapons and auras | r3tele, r3x*, r3terrain, r3shots, r3zones, r3artfx, r3held, r3artx0–4 | VI2, K* | every look in the census mapped; replays identical with the view attached | 4 |
| H6, H8, H9 | drill-down tools; web runner; all.cjs suite | — | H5 | an injected 1e-12 error is reported as `step 500, part foes, foe[k].x`; web prints the same PARITY lines | 3 |
| M10 | web storage adapter | — | M4, H8 | headless browser, JS and Godot on one origin: fixtures shared both ways; preview-key rule respected; with the cloud-only flags set (Godot's `sworntotheend.cloud.only.v1`, the browser game's `mistbound.cloud.only.v1`) Godot keeps a working copy under the preview key and touches neither flag (docs/godot/cloud.md) | 1 |
| G4 | **R0 parity**: 42/42 | everything above | `PARITY OK` 42/42 on Windows | 4 |
| G5 | **R1 and R2 parity, full coverage** | — | G4 | every scenario OK; `looks.cjs` coverage complete | 3 |
| C7, VI6 | speed pass; web frame budget and warm-up | — | G4 | hashes unchanged; H7 "pass" band (section 6); frame time with drawing measured; web view at most 60 draw calls | 2 |
| R1 | **web release candidate**: Godot web on a separate origin or local server, preview key (convention 22) | — | G5, M10, VI6 | R0 identical in the web build; offline play works | 2 |

**Later, each needing the owner's yes:**
- CL1, cloud sign-in and `/api/save` in the web build: 5–8 sessions (re-estimated on review; the browser side is 724 lines). The desktop build cannot use `/api/save` without a server change (origin and `azp` checks, cloud/server.js:46, 54).
- L1, a Linux headless export that replays R0 with `PARITY OK` and records ms per step: 1 session; needs a download (WSL or a GitHub Linux machine). No server code.
- X1, auto-dodge as a command producer: 2 sessions.
- VI7–VI10, models (foe pose files, hero and master glb, cards): 4 sessions.

**The inventory's parts, mapped to milestones:**

| inventory part | milestones |
|---|---|
| fight-core | C, G |
| fight-world | W, M8 |
| weapon-engine | E |
| weapon-kits, hero-weapons | K |
| terrain-ascent-vows | T, VO, AS |
| account | M, E6 |
| screens | S |
| sound | AU |
| view-fight, view-world | VI |

land.js keeps only W/H; its court drawing, figures.js and peaks.js are dropped (section 10).

**Analyst estimates I changed:**
- Fight-core's "1–2 sessions of integration fixes" for 42 golden fights is too low. I budget 4 for G4 and 3 for G5.
- Fight-world's 10–12 sessions shrink to about 8, because the scenario recorder is shared (H4).
- Weapon-engine's WE0 (export) and WE7 (dumps) are absorbed into H2 and H5/H6.
- The account's 2 MB parse should take about 0.4 s: estimated from the harness measurement of 80 KB in 16.5 ms, scaled linearly.
- On review (estimated): one review per milestone, about 70 short sessions; about 10 sessions of phase 0 pull-request overhead (a 17-minute `all.cjs` per merge, codemods re-run after collaborator pushes); about 6 sessions added by review findings (broken-save detection, `to_radix36`, zone uids, the grid fallback, the sessions-and-stops tooling, the call-order tool). Totals in section 1.

## 9. Parallel work

- **Split into packages:**
  - kits: K1b, K2, K3, K4/K5 and K6–K11, up to 6 agents at once after K1b;
  - phase 0 P3: 2 agents;
  - the account M-track beside everything;
  - the lobby pages S5–S9;
  - the view VI3–VI5;
  - the Vow and Ascent work beside the world work.
- **The file rule:**
  - An agent writes only the files its milestone names, plus tests under `tests/<area>/` and its own reference files.
  - Shared files have one owner each. `project.godot`, `AGENTS.md`, `layout.json` and the export presets belong to the harness owner; section 4 contracts belong to the integrator. Generated files (`data/content`, `content_ids.gd`, `kit_index.gd`, `hash_layout.gd`) are written only by their tools.
  - A kit package may call earlier packages' `shared/*.gd` but never edit them; it asks the integrator.
  - Each agent works on a branch `port-<milestone>` (git cannot hold a branch named `port` and branches under `port/` at the same time).
- **Sessions and stops (usage limit).**
  - Every agent works in its own git worktree at a fixed path (`../wt/<milestone>`) and runs `godot --headless --import` there first. No two agents share a folder.
  - Every milestone is cut into steps that each end with a check. After each step the agent commits and pushes its branch with `godot/status/<milestone>.md` (done, next, last check output).
  - A new session on an interrupted milestone re-runs the last passing check from the pushed branch. Anything not pushed is thrown away.
  - The lead starts a parallel wave only when the usage window has room for all of it, highest priority first.
- **Generated files** are not committed on package branches (section 3). Contract changes are applied in a fixed slot, once per day or once per wave, so waiting kit agents know when.
- **The integrator** (the lead or one agent per wave):
  - merges package branches into `port`;
  - regenerates the generated files;
  - runs `GT all`, the per-merge parity tier (section 6) and `export.cjs --check` after every merge, and all of R0 at gates;
  - owns contract changes: proposed in writing, applied once, all callers fixed in the same merge;
  - moves the base (section 11, risk 4).
- **The reviewer** is an agent that did not write the change. For each milestone it:
  - reruns the exit check from a clean checkout;
  - reads the change against the JavaScript function, using the `## js:` tags;
  - looks for the traps listed in the area reports: `int/int`, `||` against `??`, live-length walks, unstable sorts, draws that are not used, `Vector2`, built-in maths;
  - confirms no save, cloud or page code was touched.

  Nothing is merged without it (CLAUDE.md).

## 10. Left for after the port, with the stand-in used until then

| part | stand-in until then |
|---|---|
| look: hero, master and foe models, held-weapon art, glow, particles, post-processing, sky, weather, r3cine, the 3D lobby showcase | capsules, discs and decals (VI1–VI5); flat lobby |
| animated models (assets/*.glb, *.ef) | none. Cost: about 4 sessions (heroes 1, masters 1, foe poses 1, cards 1). Sensible after G5; for the web, only with packs loaded on demand (about 80 MB otherwise, measured file total) |
| mp3 soundtrack in the web package | fetched on demand from the same site (AU3); bundled on Windows |
| synthesised music composer | baked stingers plus the mp3 decks; composer dropped |
| Classic 2D view, figures.js, peaks.js, land.js court | dropped (decided) |
| auto-dodge developer aid | off; X1 later |
| cloud sign-in and `/api/save` | offline saves; CL1 after R1 (web only; the desktop needs a server change) |
| server-side checking of runs | not built. RunRecord is kept for every run, and `tests/port/acct/ref.cjs` is kept after the port as the JavaScript twin of the account actions, a candidate for the Node server |
| Linux build | unverified until L1 |
| web font for CJK and symbols | English and ASCII only in the web build until the owner approves a font; Windows uses system fonts (measured) |
| GDExtension kernels | not planned: the owner decided on 19 December 2026 that the fight stays in GDScript. The loops still sit behind narrow functions (FoeGrid, Separation, `collect_scan`, `step_missiles`), because that is what lets one loop be rewritten without touching the rest |
| co-op | arrays of one hero, `target_hero()` returns 0 |

## 11. Risks

1. **Speed.**
   - *Shows early:* the bench trend at every wave B milestone, G1 (foes only, Windows and web) and G2 (real stress scene). The web build's 99th percentile on a PC slower than the owner's is the tightest case.
   - *Fallback:* the failure table in section 6: rewrite the named narrow functions further in GDScript, or move them onto a built-in Godot system that keeps the hashes identical, and tell the owner with the numbers. If only the web build is too slow, ship Windows first. A GDExtension is not a fallback (the owner's decision of 19 December 2026: the fight stays in GDScript). For the record, the C trial (`twin_ext.c`) matched the JavaScript hashes on Windows; for the web it would have needed the Emscripten SDK 6.0.12 and possibly cross-origin isolation headers.
2. **Exact match does not converge.**
   - *Shows early:* C1–C5 and E1–E4 each match against stubbed references before integration. Then watch how many differences are still open at G4.
   - *Fallback:* the drill-down tools (H6) and the draw trace; the chain hash catches transient differences. A difference whose cause cannot be found within 2 sessions goes to the lead.
3. **Wrong weapon interface.**
   - *Shows early:* E4, K1a and K1b together use every engine path (shots, lob/land, boom, zones, later calls, homing, statuses) before the bulk starts.
   - *Fallback:* only the integrator changes the interface, once, in one merge.
4. **Moving JavaScript target.**
   - *Shows early:* `drift.cjs` on every merge of `main` into `port`; the guard suite in `all.cjs`; the rule-change list growing faster than it is ported.
   - *Fallback:* move the base only at gates (G2, G3, G4), never during a package. If the owner freezes the game, the base stops moving and nothing else changes. If it is not frozen, budget about 1 session per 2–3 rule changes (estimated). Two kinds of change need more than a list entry: a change to `metaV` or `metaSteps` blocks moving saves into Godot until it is ported (drift flags it), and moved random draws, such as the 19 December change that rolls the Ascent gift's blessing at deal time (497a3e2). The folder sort on a branch moves files but keeps names; the tools find files by name.
5. **Phase 0 collides with the collaborator or hurts live play.**
   - *Shows early:* merge conflicts, `accept.cjs` failures.
   - *Fallback:* re-runnable codemods; one file per pull request; tell the owner before each 0b step; revert through a new commit, never by rewriting history.
6. **Foe identity and live walks.**
   - *Shows early:* the C0 store tests, the A-B-A test, the debug assertion that `artTick` does not change the foe count or positions.
   - *Fallback:* the grave records keep every removed foe for the whole run.
7. **Coverage gap.** The 42 golden fights miss 16 weapons, all unions and stages 2–5.
   - *Shows early:* the `looks.cjs` report.
   - *Fallback:* R1 scenarios are required for G5.
8. **Web build.** Font, a download of about 7.5 MB plus assets, shader stalls of 6–10 s on the first frame (measured in trials), no threads.
   - *Shows early:* H8 and VI6.
   - *Fallback:* 3 materials and a warm-up veil; music fetched on demand; a font only with the owner's yes.
9. **Two builds writing one save on the same site.**
   - *Shows early:* M10.
   - *Fallback:* the preview key until R1; Godot never raises `metaV`.
10. **Godot traps:**
    - Godot exits with code 0 after script errors: the runner reads the logs.
    - `sort_custom` is not stable: use a written-out insertion sort.
    - Erasing from a Dictionary while walking it is unsafe: walk ids from the lists instead.
    - `int/int` truncates in GDScript: the review checklist covers it.
    - Built-in `max`/`min`/`round`/`int()` differ from JavaScript at −0, NaN and halves: convention 23.
11. **A save overwritten after an error.** GDScript has no try/catch, so a bug while restoring an account can leave an empty result that the next save writes over the real one.
    - *Shows early:* the M3 and M4 injected-fault tests.
    - *Fallback:* the shape and round-trip checks raise 'broken' and nothing is written; optionally a one-time backup key (owner question 12).
12. **A usage-limit stop in the middle of parallel work.**
    - *Shows early:* status files that stop moving.
    - *Fallback:* worktrees, a push after every checked step, and a restart from the last passing check (section 9).

## 12. Questions only the owner can answer (each with the lead's default)

1. **Speed approach.** *Answered on 19 December 2026:* the whole fight stays inside Godot, in GDScript with the heavy loops rewritten and no compiled code beside it ("We'll stick to godot, dont think splitting the brain architecture is a good idea personally speaking"); Godot's built-in systems may be used where they improve performance ("If there are systems within godot that would improve performance we can utilize them"). B0 can start.
2. **Should the JavaScript game be frozen, and when?** *Default: not frozen. The port follows it in batches at each gate. Once the port reaches G5, we ask again.*
3. **May phase 0 change how fights play on the live site?** This covers the fixed arena size, fixed steps and the split random streams. Fights become statistically the same, not identical. *Default: yes, one change at a time, each announced to you first.*
4. **May phase 0 add a random-stream argument to item rolls in meta.js and data.js?** These are rule functions, not save code. *Default: yes. If you say no, the port matches loot by seeding instead, and the step is marked "needs the owner's yes".*
5. **A Chinese-capable font in the web build**: an open-licence font, either the full file (about 8–16 MB) or a small subset (about 100 KB; making the subset needs a tool download). *Default: no font; the web build is English-only until you decide.*
6. **Godot tests on GitHub's machines** (Godot 4.8 for Linux would be downloaded onto GitHub's machine, not your PC). *Default: no; the tests run on PCs only.*
7. **Godot web build on the live site** under a sub-path, after it matches the JavaScript game. *Default: not on the live site before CL1. The preview runs on a separate address, because the live game's cloud code deletes local saves on its own address.*
8. **Sign-in and cloud saves in the Godot web build.** *Default: after R1, web build only, about 5–8 sessions; the Windows build would need a change to the cloud server.*
9. **Platforms beyond Windows and web.** *Default: Windows and web only.*
10. **Should Godot have the auto-dodge developer aid?** *Default: later, behind a developer flag.*
11. **Rank titles "Mistbound Paragon" and "Mistbound Immortal".** *Default: they keep their exported text.*
12. **A backup copy of the save** (a new storage key; none is renamed) that Godot writes once before it first overwrites a save it did not write itself. *Default: yes, once the account work matches.*
13. **Commit `tests/saves/fix/order.json`** (a test file that today the first test run writes) from a commit you trust, so the save-order check can fail. *Default: yes; it touches no save code.*
14. **A Linux check** (WSL or a GitHub Linux machine, a download). *Default: after G2, only if you want the server plan kept open.*
15. **The Emscripten SDK download.** *Not needed: no compiled code is planned (your answer to question 1).*
16. **Baked sound files in the repository** (about 13 MB of WAV). *Default: no; they are baked at build time.*

## 13. Work the collaborator could take without colliding with the agents

1. **The P8 move of the card rules** from hud.js into game.js (his file). Also make `autododge.js` use detmath, and write its output through the P2 input event.
2. **Reviewing phase 0 pull requests** that touch his files. Adding a "rule change" note to his own pull requests when they touch rule files, so they reach `docs/port/rule-changes.md`.
3. **A `checks` workflow** for pull requests: syntax check, golden compare, the det suite, `export --check`. It does not block the deploy. It is now a precondition of P1 (section 7). The Godot part needs the owner's yes.
4. **Later: a deploy step** that builds the Godot web export into `/godot/` on the server. Build output is never committed.
5. **On the `port` branch, `godot/view/models/` only:** the model import (VI7–VI10). He made these assets, and they never touch the fight.
6. **Recording browser play** once P2 is in: real human input files, as extra references.

**Not checked:**
- I ran no fight in Godot and no exit check. All session counts and costs are estimates.
- Godot facts I did measure (4.8, headless, Windows):
  - packed arrays in local variables share data with the store;
  - a `for` loop over a packed array also visits elements appended during the loop;
  - 600 sums of 1/60 give 10.0000000000001;
  - the `NAN` constant's bits.
- The worst-scene build (sword, spirit, bell with 4 passives and 2 inscriptions, 3 weapon slots) was measured in a Node vm with a fresh account. The browser scene in `tests/perf/pace.cjs` uses the owner's account and may have more weapons and unions.
- That vfx and effects are cosmetic was checked by grep of the rule files only.
- Checked since, in H1 (19 December 2026): V8's fractional `pow` does not match its own fdlibm routine. 9.8% of 1,000,000 cases differ by one step, so P13 is scheduled (section 7).
- Not checked at all:
  - whether `ResourceLoader.exists` and dynamic script loading work in exported web builds;
  - GDExtension copy-on-write;
  - whether foes stay still through `artTick` at run time (two analysts read it; nobody ran it);
  - whether P8 keeps the 42 golden fights identical;
  - what `deploy.yml`'s server copies.
- HEAD was dac69f8 when the draft was written. Since then (read with `git show --stat` on review): 497a3e2 changed ascent.js, a rule file (the gift blessing draw moved to deal time), and w8.css; 6857884 changed hud.js, r3core.js, r3artfx.js and added a settings suite (frame-rate buttons). The folder sort is on a branch, not merged.

Files of mine: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/blueprint/architect/grant.cjs` (the worst-scene build) and `alias.gd` (the Godot checks).

## 14. Speed tests checked against the measurements (stand-in for the lost fourth critic)

**Checked by one reviewer only**, from docs/godot/speed.md and this plan; no Godot or browser run.

1. **The ratio mark is sound.** "Godot more than 15× Node" sits between the measured 8–12× (rewritten loops) and 19–30× (line for line), so it catches an unrewritten hot loop. For the web the twin's margin is narrower (0.62–0.74 ms against Node's 0.06 ms, about 10–12×, measured). Kept, with a 12–15× warn band.
2. **The millisecond marks only checked the projection.** The draft failed G2 at a Windows mean above 4 ms or a web mean above 7 ms: exactly the tops of speed.md's projected 2–4 and 3–7 ms. That tests the projection, not the owner's "stable 60fps": on a PC half as fast (speed.md: double), 7 ms becomes 14 ms of a 16.7 ms frame before any drawing, which was never measured. Changed to pass, warn and fail bands (section 6).
3. **The number to watch had no mark.** Risk 1 named the web build's 99th percentile as the number to watch, but the gate had no web p99 mark. Added (8 ms pass, 12 ms fail).
4. **Hashing inflated the bench.** Hashing costs 64–136 µs per step (measured, debug); the bench now runs with it off.
5. **Order.** speed.md says a speed test on the worst scene belongs in the test set from the first fight milestone, but the draft's first real number (G2) came after about 15 wave B sessions, and G1 was Windows only. Now `bench.gd` is built in C0 and run at every wave B exit check on Windows and web as a trend, and G1 also has a web mark. G2 stays the gate.
6. **Failure had one line.** "Fallback: a GDExtension" did not say what stops and who decides. Section 6 now has a table: warn means carry on and tell the owner; web-only failure means Windows goes ahead and the owner is asked about Emscripten; Windows failure stops the wave C fan-out. (Amended on 19 December 2026 after the owner's decision: compiled code is no longer a fallback, see section 6.)
7. **The stress scene is not quite the worst scene.** G2 runs with terrain and events off, and its build was measured in a Node vm with a fresh account, while speed.md's 0.23–0.35 ms worst scene came from headless Edge with (probably) the owner's account. A report-only run with terrain and an event on is added; comparing against Node on the same recorded steps (the ratio mark) removes the account difference.
8. **Speed against exactness.** The parity critic's ban on built-in `max`/`min` (F7) would put a function call (35–70 ns, measured) on every comparison in the hottest loops. Decided: ban, with an allow-listed inline form in the named hot loops (convention 23).
9. **Replay time** (doable critic A2) agrees with speed.md's ratios; the tiers in section 6 follow from it.

Not checked here: frame time with drawing; any PC but the owner's; compiled C in a web build or on Linux; threads; the real fight in Godot at all.

## 15. How this plan was checked

- **Nine area analyses** (account and saves, fight core, fight world, harness, screens and sound, terrain-Ascent-Vows, view, weapon engine, weapon kits) read the JavaScript game and the trials; the draft was written from them.
- **Three independent critiques** of the draft, each reading the code and measuring some Godot and Node facts: exact match (12 findings), the online future and saves (12), doability with agents (12). Of the 36 findings, 31 were accepted, 5 accepted in part and none rejected; one line each in `decisions.txt` beside this file.
- **A fourth critique, on speed and the web build, was lost** when the usage limit ran out. Section 14 stands in for it, by one reviewer.
- **The reviser** read the draft, the critiques and speed.md in full, re-read `runDirector` (game.js:268–284, which agrees with critic F3), the `ascResolveGift` lines in ascent.js, and the file lists of the two newest commits. The other code claims in the critiques were taken on their stated evidence, not re-checked. The area analyses were not reopened.
- **Nobody checked:** any fight in Godot; any exit check; `node tests/all.cjs`; the session counts (all estimates); Linux; compiled C on the web; frame time with drawing; whether `tests/lib/paths.cjs` exists with `findIn` as described (it is planned on the folder-sort branch); whether Godot's file rename on Windows is atomic; whether −0 or NaN ever reaches a hashed field in a real fight; whether P8 keeps the 42 golden fights identical.
