# The Godot build, feature by feature

Decided by the owner on 19 and 20 December 2026: the Godot version is not a line-for-line copy of the JavaScript
game. It is built feature by feature, with the parts that the JavaScript game repeats merged into one system each
(the duplicates D1 to D7 in `architecture-review.md`). The JavaScript game stays as it is, apart from the fixed
fight view, and is the reference for how the game should feel and what it contains. Small shifts in numbers are
allowed; what must match is the gameplay.

This replaces the exact-copy plan (`blueprint.md`, `phase0-determinism.md`) for the fight. Still taken from that
plan: the core tools on the `port` branch (`RngStream`, `DetMathV8`, `JsNum`, `JsJson`, the Godot test runner) and
the rules in `godot/AGENTS.md`. The unfinished table exporter is kept on the branch `port-h2-export`.

## How it is built

- Rules are plain classes in `godot/fight/` with no nodes, no input device, no clock and no screen size. A view
  (added later) steps the fight 60 times a second, passes what the player asks, and reads the fight.
- Numbers live in `godot/data/fight/*.json`, read through `JsJson` so that every number is exactly the one written.
- One random stream per fight, the clock is the step count, and the view is a fixed 1280 x 720 world units.
- Every fight milestone measures its speed on the real code (`INFO fight:` line in the test log).
- Tests are behaviour tests in `godot/tests/fight/`: what a player would notice (where foes enter, how fast they
  walk, when the hero is hurt), plus "the same seed gives the same fight".

## The merged systems

| JavaScript game (review) | Godot |
|---|---|
| D1 stat changes from seven sources | `StatSheet`: numbers, flags, and `apply(mods, source)` with the same `[stat, op, value]` modifiers as `statApply` |
| D4 statuses in two shapes | `StatusList` on every foe: `afflict`, `has`, `power`, one `tick`; what a master ignores is in `statuses.json` |
| D5 several clocks | the fight's step count; `time()` is steps / 60 |
| D2 four lists of things that hurt | `Attack`: one type with a side (hero or foe) and a shape (shot, ring, area, spokes); `Fight.deal` is the one damage call for every hit on a foe |
| D7 weapons as mini-systems | `Armory` holds what a hero has (levels, awakenings, unions) and deals the cards; the definitions are `godot/data/fight/arts.json`, written from the JavaScript game by `tests/godot/ref/arts_data.cjs` (`--check` tells when they drift apart). Next: each weapon's firing as data on top of the attack type |

## Order of work

1. **Fight core** (done in the first slice): heroes as a list, foes of every kind as one `Foe` with its data,
   six opening bandits, foes entering at the fixed view's edge, chasing, separation, touch damage with armour and a second life, the cap and
   cull, vanishing when far, the spawn director (ordinary foes, elites, the master), winning and losing.
2. **Attacks and damage** (done in the second slice): one attack type (shot, area, delayed) with a side; one damage call with crits; the
   foes' own ways of moving and attacking (archer, rider, warden, thief, rival, the six masters' attacks).
3. **Weapons as data** and the level-up card deal. Done: the armory and the deal (hands are card for card the
   JavaScript game's on the same random stream, `tests/godot/ref/arts_hands.cjs`), passives' stat changes, the
   ward, rerolls and banishes; the seven signature weapons firing (`godot/fight/arms.gd`, numbers in
   `godot/data/fight/weapons.json`; 0.35 ms a step with all seven at level 5, measured); the eleven weapons any
   hero may take (`godot/fight/arms_common.gd`; 0.75 ms a step with all eleven and the daggers awakened among up to
   147 tough foes, measured); the inscriptions on hits, damage over time and what a kill sets off
   (`godot/fight/afflict.gd`: flame, frost, venom, gale, volt, Viper Venom, Blood Lotus, spreading dragon fire;
   0.50 ms a step with all five inscriptions at 3 and four awakened weapons among up to 101 tough foes, measured).
   The eight unions (`godot/fight/arms_union.gd`; 0.74 ms a step with all eight among up to 48 tough foes,
   measured). The hero-only weapons, first group: Lin Yue's Heron's Needle and Heaven's Loom, Mei Lan's Plum-Rain
   Parasol and Blossom Rain Waltz, with the needle's Wind Step hook (`godot/fight/arms_hero0.gd`; 0.49 ms a step with
   all four on one hero among up to 79 tough foes, measured). Second group: Shen Wu's Iron Lantern and Daybreak
   Vanguard, Gu Feng's Shrike's Thorns and Night of Thorns, with their kill hook (`godot/fight/arms_hero1.gd`;
   0.87 ms a step with all four on one hero among up to 161 tough foes, measured). Third group: Su Wanqing's Held
   Chord and Dome of Silence, her passive Quiet Mind, her unions High Mountain, Flowing Water and Hall of Echoes, with
   her movement tracker and the start, step and Wind Step hooks (`godot/fight/arms_hero2.gd`; 0.45 ms a step with all
   five on one hero among up to 103 tough foes, measured); the domes catch falling shells and storm bursts
   (`ArmsHero2.intercept_mortar`, `catch_storm`, with step 5). Fourth group: Lu Mo's Cinnabar Circle and Writ of Judgment, his passive Never-Dry Inkstone, his
   unions Encircling Sea of Ink and Ledger of Life and Death, with the damage, hit and Wind Step hooks
   (`godot/fight/arms_hero3.gd`; 0.33 ms a step with all five on one hero among up to 46 tough foes, measured). Fifth
   group: Yan Zhaoxue's Road-Opening Charge and Road-Barring Guard, her passive Escort Banner, her unions Nine Rings
   Open the Road and One Blade Holds the Pass, with the start, step, ward and Wind Step hooks (the ward hook runs in
   `Fight.hurt` when the ward takes a hit; `godot/fight/arms_hero4.gd`; 0.31 ms a step with all five on one hero among
   up to 84 tough foes, measured). The two passives that act in the fight rather than change a stat: Dancer's
   Rhythm (haste that builds while moving; Wind Step fills it) and Golden Bell Body (pressing foes struck twice a
   second), in `Arms._rhythm` and `Arms._gold_bell`. Every weapon, union and passive now fights.
4. **Drops, pick-ups, XP.** Done (`godot/fight/loot.gd`, class `Loot`; numbers and drop tables in
   `godot/data/fight/loot.json`; a thing on the ground is a `Drop` in `Fight.drops`): the kill's Jade (every 4th kill
   from the first, and every kill of a Jade kind), the qi orb, each kind's drop table with luck, the loot tune and the
   Blood Moon's odds, an elite's 6 Jade and certain chest, the mercy bun, the qi cap folding into the last orb;
   pick-up at 24, drift at 460 a second inside the pickup range or when pulled, far qi dropped beyond 2100, and every
   pick-up (qi to XP times `xp_mul` and the qi tune, Jade, stones by stage and Tribulation, the bun's 30 health, the
   vortex, the thunder talisman, the chest's goods and free art); the awakened Jade Bell's and Heavenly Tribulation's
   pull on qi; XP, levels (goal 5, then 5 more each level, heal 5) and `start_level`; the master's loot, the win's 40
   Jade and the sweep of the field. Level-ups and chests queue a choice on the hero (`FightHero.choices`: kind
   "level" or "chest", with the HUD's title and kicker); the fight does not pause itself: the caller takes the
   oldest with `Fight.next_choice` (which deals the hand) and answers with `pick`, `reroll` or `banish_card`.
   The fight has no account: gear, shards and pages are rolled with the JavaScript game's odds and recorded in
   `Fight.loot` (`{type: "gear", tier, luck, min}`, `{type: "shard", n, own}`, `{type: "page"}`); the account slice
   turns them into items (makeItem, randomShardHero, nextPage, and a page's 5 Jade when every manual is complete).
   The Blood Moon (`Fight.moon`, set by the events of step 5) doubles qi and triples drop odds.
   Waiting: the gear uniques (moon's heal on qi, toad's double stones, ember, dragon) for the gear slice; the auto-choice and the HUD for the view. 0.75 ms a step for a 150 s fight with the signature weapon,
   drops, pick-ups and level-up picks (198 kills, up to 131 drops, measured).
5. **Stage events, storms, terrain**, on the director's one timeline. Done.
   Storms (`godot/fight/storms.gd`, class `Storms`; numbers in `godot/data/fight/storms.json`, each stage's pattern
   in `stages.json`): the timer (first at 25 s over the world's `storm` tune, then the stage's seconds, 4% faster a
   Tribulation, 0.7 times in the last minute; 1 s after the master and every 3 s in his fight), the four patterns
   (spiral, ring, line, rain, with the master's variants), the falling shell's path (an `Attack` of shape `STORM`
   in `Fight.attacks`, its drift and height from a hash, not the stream), the burst (12% of health + 1% a
   Tribulation, at least 15, doubled within 80 of the last burst less than 20 s ago), the grace it ignores (an
   ordinary hit's) and keeps (Wind Step's moment, a ward, a revive, another burst), Su Wanqing's domes catching shells
   in the air and bursts on the ground with the 0.25 s volley window, and stage 6's desert wind.
   Events (`godot/fight/stage_events.gd`, class `StageEvents`; the event under way is `Fight.ev`, a `StageEvent`;
   numbers, texts, rivals and blessings in `godot/data/fight/events.json`): the timeline per Tribulation, the pick
   of an unseen event, the 3 s warning (no elite and no desert wind then), the 6 s calm, none within 15 s of the
   master, and the master winding the event up and clearing the timeline. Ambush (three waves, broken at a quarter
   left: 5 Jade), Stampede (three volleys of riders down marked lanes), Encirclement (wardens hold a shrinking ring:
   8 Jade for all down, 4 for breaking free), Jade Thief (runs and weaves; caught, his hoard drops; else he escapes),
   Spirit Shrine (3 s in its circle: a choice of three blessings, kind "blessing", no reroll), Blood Moon (spawning
   1.6 times as often, ordinary foes 1.2 times as fast, qi doubled, drop odds tripled) and Rival Duelist (never the
   hero's own rival; an elite with the rival's drops). Announcements are events "announce" with the text as source.
   1.31 ms a step for 180 s of stage 6 at Tribulation 5 with every storm and six events (measured; stage 1 alone
   went from 1.04 to 1.15 ms a step with its storms and events, more foes on the field).
   Heroes' regeneration (from the Ox blessing now, the Meridian Chart and gear later) heals whole points, as in the
   JavaScript game. Not yet: the Golden Carp's `jade_find` counts once the account slice adds up a run's Jade.
   Terrain (`godot/fight/terrain.gd`, class `Terrain`, held as `Fight.terrain`; numbers and each stage's types in
   `godot/data/fight/terrain.json`): an endless grid of 240-unit cells, each holding at most one solid or a cluster
   of one to three breakables, chosen by the JavaScript game's own hash of the cell and the terrain seed (never the
   fight's stream), nothing within 400 of the start; the 11 x 11 cells around the hero are alive, nearest first, at
   most 36 solids and 26 breakables; a shattered solid and a broken breakable stay gone. Heroes are swept from where
   they stood (no Wind Step through a wall) and pushed out; ordinary foes are pushed out and slide along the surface
   toward the hero; riders and an encirclement's wardens pass; masters shatter solids and break what they reach;
   foe shots stop at solids; drops are pushed out once; the events' spots (thief, shrine, rival) are moved off
   solids. Breakables (8, 30 and 45 health) are broken by touch, by every weapon blast and strike (`Arms.ground`),
   by hero shots (each once), by hits on foes within 60 and by storm bursts (30); they drop 3 or 5 qi and roll their
   size's table, and the special stands set off fire pools, steel (hero damage x 1.25 for 10 s), mind (qi x 1.3 for
   12 s) or the bell (a 1.2 s stun within 220). The layouts match the JavaScript game to the bit for six seeds and
   stages (`tests/godot/ref/terrain_ref.cjs`). Measured: 180 s of stage 1 with the starting weapon, about 0.97 ms
   a step with terrain and 0.91 without.
6. **The 3D view and the HUD**, reading the fight. First playable view done (folder `godot/view/`, main scene
   `res://view/main.tscn`; how to play it: `docs/godot/how-to-play-the-test-build.md`). A start menu (all 7 heroes,
   6 stages, Tribulation 0 to 10, everything open; each hero starts as a fresh account's would, from
   `godot/data/account/roster.json` and `TestAccount`); `FightDriver` steps the fight at exactly 60 steps a
   second of real time (an accumulator in microseconds x 60, at most 4 steps a frame), stops while a hand is out and
   keeps every step's events; `GameMain` reads the keyboard (WASD/arrows, Space, Esc/P, 1-4, R, B) and the clock (the
   seed) and calls only the fight's input and choice API. `WorldView` draws with plain shapes through six
   multimeshes (`ViewBatch`, refilled every frame, nothing allocated once the fight has its size): the hero (capsule
   with a facing marker, flicker while safe), foes by kind (elites gold-ringed, the master bigger with a red ring;
   hit flash, ice/stun/burn/venom tints), foe shots, quake rings, whirlpools, cross spokes (faint while delayed),
   the master's wind-up for each of his six moves, storm shells in flight with their landing marks, hero shots
   and zones in their weapon's colour, drops by type, terrain solids (cylinder or box by shape) and breakables (by
   size and effect), fire pools, stampede lanes, the encirclement ring, the shrine circle with its progress, a
   pointer to the thief and the rival, and a red light in the Blood Moon. The camera is the JavaScript game's far
   view (38 degree lens, 0.93 rad pitch, distance fitted to show the 1280-unit view across). `FightHud`: health,
   qi bar and level, lives and ward, time, kills, the master's clock and bar, Jade, Wind Step charges, the terrain's
   boosts, the stage event's warning and banner with its time bar, announcements, the card panel (level-up, chest,
   shrine blessing; names, level and text from `arts.json`; reroll and banish with their counts), pause (build and
   seed) and the result screen (time, kills, level, Jade, stones, loot, damage by source). Tests:
   `godot/tests/view/` (menu keys, four hero/stage runs with picks by key and by click, pause, reroll and banish,
   a loss and restart, the drawn counts against the fight). Measured headless (no GPU work): about 0.4 ms a frame
   for the world update with 200 foes. A Windows export preset is in `godot/export_presets.cfg` (output
   `godot/build/`, not in git). Waits for the look phase: models and animation, the finished look of the effects
   below (they are plain shapes), stage props and the real ground art, the HUD's design.
   Touch (20 December 2026, branch `godot-touch`; `godot/view/touch_input.gd`, class `TouchInput`, read in
   `GameMain.touch_event`): game.js's drag stick (a finger pressed anywhere on the fight during a run; dead zone 6,
   ring 50, knob 19, travel 44; the stick wins over the keys outside the dead zone and reaches the fight only
   through `FightDriver.advance`'s move), hud.js's Wind Step button (风 or the seconds left, the ring, pips for
   more than one charge) and a pause button, both pressed by any finger so Wind Step works while the stick is held;
   a tap on a card, Reroll, Banish, Auto-select, Descend, the gifts and the pause's and the results' buttons
   (Godot's emulated mouse, `input_devices/pointing/emulate_mouse_from_touch`, set in `project.godot`; the touch
   events themselves are only read for what the mouse does not do, so a tap never counts twice); hud.js hudGrace
   (a tap within 350 ms of a hand or 500 ms of the results is held back, and every deal, reroll and banish redraw
   starts it again); a list scrolled by a finger (Godot's own
   drag scrolling did not start over the lobby's panels, measured in the browser); the chart's pinch (below). Touch
   is in use from the start when the browser says `(pointer: coarse)` (game.js), or from the first touch, until a
   real mouse click; while it is, the HUD and the Courtyard say "tap" and "drag" in place of the keys and drop the
   keys from button texts (hud.css `@media(hover:none)` hides the keyboard hints). With the phone upright a "Turn
   your phone sideways" screen covers the game, keeps a run paused for as long as it shows, and takes every key,
   tap and chart drag (the fight view is the fixed 1280x720; the
   JavaScript game instead plays upright with a narrow view). Tests: `godot/tests/view/test_touch.gd` (the stick
   against the keys, bit for bit for a straight line, within 0.001 for a diagonal; the dead zone; Wind Step and
   pause by touch; the grace and its restart at each redraw; the hints; a list scrolled; the portrait pause and its
   blocked keys; the pinch, also when a phone gives a new finger the index of one that let go), and
   `tests/godot/touch-check.cjs`: the web build in a headless browser as an 844x390 phone with touch (Playwright
   hasTouch, isMobile; fingers through the browser's touch input), tapping through the lobby, the chart (+ once,
   pinch, pan), a list, the settings slider, a fight (stick, Wind Step, cards, pause, upright and back) and out.
   The fight's feedback (20 December 2026, branch `godot-feedback`; `godot/view/fight_fx.gd`, class `FightFx`, and
   the table `godot/data/view/effects.json`): damage numbers (crits bigger, gold, with "!"), floating texts (Jade,
   stones, the bun, the four terrain effects, the auto-select's gain), every weapon's and union's swing, sweep,
   burst and mark as one of eight plain shapes (ring, arc, edge, spin, line, link, bolt, mark: the table maps each
   of the 66 looks the fight names to one, with its colour, life and size), bursts for the ward, a revive, an
   elite's death, chests, the vortex and talisman, unions and awakenings, sparks on hits and debris on kills, health
   bars over hurt and elite foes and over the hero, screen shake from the masters' quake, whirl, cross and cavalry,
   the revive, the talisman, the ambush, a shattered solid and a caught storm, and the lens punch with it (off when
   the 3D view's settings, `mistbound.gfx.v1`, have the camera moments off; read, never written). The caps are the
   JavaScript game's (numbers, texts and bursts in one list of 420, numbers only below 252 unless a crit, important
   texts up to 630; art looks in their own list of 200, arts.js artCaps.vfx). The fight tells the view
   where a swing lands with a picture-only `vfx` event (position, angle, half width, radius, the look's name), and
   marks the hits that show no number (`quiet`, every JavaScript `artDotOpts` and `quiet:true` hit: burn, venom,
   the daggers' bleed, zone ticks, the Dome of Silence's ticks, Blossom Rain Waltz's rain, the pillar's aura, the
   lantern's and dawn beam's ticks); the fight's results and traces are unchanged. Every pool is made once (no allocation per frame). Tests:
   `godot/tests/view/test_fight_fx.gd` (every look has a shape, every look the fight names is in the table, every
   art shows its effects, numbers and crits and quiet hits, the caps, texts and bursts freeze in the pause, the
   shake, the settings, the same fight with and without the feedback, a busy fight's speed). Measured headless (no
   GPU): the world update with the feedback 0.94 to 1.04 ms a frame with up to 135 foes, 5 art effects and 80
   numbers and texts at once (0.82 ms without); with 204 foes 0.86 to 0.90 ms.
   Sound and music (20 December 2026, branch `godot-sound`; folder `godot/view/audio/`). The sound effects and the
   composed music are data (`godot/data/sound/sounds.json` and `music.json`, written from `src/sound/sound.js` and
   `music.js` by `tests/godot/ref/sound_data.cjs`) and are rendered in GDScript into AudioStreamWAV: all 241 sound
   variants and the composer's notes are bit for bit the JavaScript renders (the suite `audio`). Rendering all of
   them takes about 6.8 s (measured on the owner's PC; the six ambience beds about 0.25 s each), and a composed
   note about 20 ms, so nothing is rendered inside a frame: the desktop makes the sounds on a thread from the
   start (the interface's and the fight's common sounds first) and the notes on worker threads a couple of
   seconds before they play, and reads and decodes a recording on a worker thread (about 18 ms each when it was
   on the main thread). A sound asked for before it is made is skipped and made next (a tiny one, under 4,000
   samples, is made at once); a note not made in time is skipped. A render can pause every 256 samples and go
   on in a later frame (used by the web build), and gives the same samples either way. `SoundCues` hears the
   fight's events each frame in the view (the fight never calls sound) and asks for the sounds sound.js's sndListen
   asks for; `SoundMixer` merges a frame's requests per sound, keeps the minimum gaps, per-sound voices and the cap
   of 28 voices (the least important stolen), the ducks, the density leveller, the buses (effects, interface,
   ambience, music) with their levels from the settings and the pause, panning, the master's compressor and
   limiter, and the stage's ambience bed with its details. `MusicPlayer` follows music.js: the piece for the lobby,
   the trial, the master, the climb and the stage events, the danger level, the win and loss cadences, then the
   results piece, the fades; a piece with a recording plays the MP3 from `assets/music/` (desktop: a `music`
   folder beside the program, or the repository's `assets/music` when run from the project), else the composed
   music. Auto-select at a maxed level-up (hud.js) is in the view through the fight's choice API: A (or the button)
   on a hand of boons only, then the boon; the pref `autoBoon`; the HUD chip and Esc turn it off. Tests:
   `godot/tests/audio/` (the settings' layouts, the mixer's merging and limits, the sounds and music of a real
   fight, auto-select, the settings rows, a save file carrying the sound setting). Measured headless with about
   180 foes after the warm-up: the mixer 0.02 ms a frame, the music 0.03 ms, the cues under 0.01 ms; with the
   warm-up running, frames paced at 60 a second, the worst frame was 0.2 ms in the lobby and 5.1 ms in the first
   ten seconds of a fight on the desktop, and 4.4 ms and 8.0 ms the web build's way (slices, below); Godot's own mixing of the voices is on its audio thread and not in these numbers. Not ported:
   the developer's auto-dodge (`src/dev/autododge.js`).
7. **Account, saves (reading the existing save files), menus.** First part done (folder `godot/account/`; content
   in `godot/data/account/account.json`, written from the JavaScript game by `tests/godot/ref/account_data.cjs`,
   which `--check`s it on every run of the suite). Done: the save cleaner (`SaveClean`: metaUp with its steps,
   metaRestore and its helpers, then the cleaners of arsenal, renown, vows, ascent and sav in the JavaScript
   game's order; a save newer than the code reads as "newer"), progress (`AccountProgress`: xpNeed, levelCap,
   starCost, rankIndex, isUnlocked, stageUnlocked, learned), gear without randomness (`AccountGear`: tierMul, the
   plus curves, itemStats, gearTotals), the Meridian Chart (`MeridianChart`: owned, state, spent, totals) and
   buildHero with its talents, ward and power (`HeroBuild`). The suite `account` cleans every fixture in
   `tests/saves/fix/` and seven odd saves and compares the text, key order included, and every number above
   with the real JavaScript code (`tests/godot/expect/account.cjs`): all equal, nothing shifted.
   Second part done (20 December 2026): the account's random rolls from an injected stream (`AccountRolls`:
   rollRarity, makeItem, nextPage, randomShardHero; `AccountCtx` hands every action its stream, today's date as the
   JavaScript game writes it, the time and whether a save was stored), bounties and the daily list (`Bounties`),
   the ranks (`Ranks`: perks, the run perks at a fight's start, the settle with its gifts and Echoes), the hall's
   unlock records (`AccountArsenal`), the named actions (`AccountActions`: ascend, recruit, enhance, salvage,
   equip, lock, open_item, seen_all, tree_buy, tree_respec, claim_bounty, claim_bonus, daily_rollover, refund_ack,
   arsenal_seen, rank_settle, mark_seen; each returns a new account or a refusal, and how many times the
   JavaScript game would have written the save), banking a run (`RunBank`: game.js runBank and runTrack, then the
   'end' listeners of ranks.js, saves.js and arts.js, in that order), the desktop save store (`SaveStore`) and
   reading save files and codes (`SaveImport`). The suite `bank` plays 21 saves × 40 random actions and runs on
   the JavaScript game's own functions in Node with the same random values and days (`tests/godot/expect/bank.cjs`)
   and compares every step and the final text of every account: all equal. It also checks 80 save files and W0/W1
   codes, valid and damaged, made in Node, and the store in a folder of its own that it removes.
   The test build now plays a real account: it reads `user://account.json` (the folder `SwornToTheEnd`), banks
   each finished run into it and writes it (leaving a run from the pause menu, to the menu or to a restart, banks
   it as a loss first, as the JavaScript game's "End run and bank rewards" does); with `-- --account=<path>` it plays that file and writes nothing;
   `--smoke` and the tests use an account in memory and write nothing. A fight starts from buildHero with the rank
   perks (the ward from rank 15, the loot tune as a world change), the armory offers only the arts the account has
   unlocked and the manuals it has learned, and the menu locks heroes (they can be looked at but not started),
   stages and Tribulations the account has not earned. The store follows meta.js metaLoad: a save read as "newer" is
   played as read and never written (the menu says that progress in this session is not saved); an "unreadable"
   one is set aside as `account.json.unreadable` (read back and compared) before a fresh account is played and
   saved; a save of an older version n is kept once as `account.json.v<n>` (metaKeepOld) and, if it still has the
   old `ranks` field, written back at once after its upgrade. If a copy cannot be made, nothing is written that
   session and the menu says so. Every write goes to `account.json.tmp` and is renamed over
   the save. Each write is stamped as savOnWrite does (lineage id, counter, time). At load it runs the rank settle
   (and writes if it paid), as the JavaScript game does. The web build has its own store since 20 December 2026
   (see "Web build" below).
   Third part done (20 December 2026): the lobby (folder `godot/view/lobby/`, class `Lobby`, plain Godot Controls
   built in code with a placeholder look) replaces the bare start menu. Nine pages, keys 1 to 9 (Q/E or Page
   Up/Down step through them): Courtyard (hero, stage and Tribulation, recruit, start), Wanderers (levels, stars,
   ascend, recruit, the hero's build, talents and arts), Armory (worn gear, the bag with sorts and New marks,
   equip, enhance, lock, salvage with the JavaScript game's question for rare or enhanced items, and bulk salvage
   by rarity: the new named action `bulk_salvage`, tested against the JavaScript hall's own loop in the `bank`
   suite), Meridians (the chart drawn from its node positions, open a node, reset with refund), Library (arts,
   unions, manuals), Bounties (the day's list, claim, the bonus), Records, Ranks, and Save. A top bar shows Jade,
   spirit stones, the chosen hero's shards, the rank and red badges (new gear, a hero ready to ascend or recruit,
   meridians that can be opened, bounties to claim), as the hall's. Every button calls a named action through
   `GameMain.account_action`, which keeps the result and writes the save as many times as the JavaScript game
   would; a refusal shows a short message and changes nothing. The Save page sums up the progress, warns when the
   save is held (newer or unreadable), saves a format-1 file to a path the player types (beside the save by
   default; a held newer save is exported byte for byte, as savShownAcc does), shows the save code, and loads a
   file or a pasted code through `SaveImport.check` with the JavaScript game's comparison and "Load this
   progress?" question. A load keeps the save it replaces as `account.json.before-load-<time>` (in the browser
   `sworntotheend.account.v1.before-load-<time>`), then reads the new save as at start; a "Progress loaded" notice
   and an Undo line on the Save page (for a week, until a run is played, as saves.js savUndoShown) put that copy back
   through the store, which keeps the progress it replaces as the next Undo; a held store writes nothing. The Undo
   record is saves.js's own (`{at, keys, after}` with the account, 3D-view, sound and set-aside keys in savKeys
   order, written before the load and put back if the load fails; an Undo writes `{at, keys}` with no `after`), kept
   by the store as `mistbound.saves.undo.json` beside the save, so the Undo is still offered after the program is
   closed and opened again (in the browser under `sworntotheend.account.v1.saves.undo`, see the shifts). The Meridian Chart
   zooms and pans as hall.js's (+, −, Fit, the wheel about the pointer, a drag of 7 pixels or more, the arrow keys
   and + / −, branch chips that centre on a branch; hall.js hallPinch's two-finger pinch: zoom by the change of
   the fingers' distance about their midpoint, pan with the midpoint, and a second finger never picks a point). The lobby tells the rank gifts
   paid when the save was read ("Rewards of your Renown") and has How to play behind a ? button. The suite `view`
   presses the lobby's buttons and keys headless and checks each change against the same action played on a copy,
   and that refusals write nothing.
   The Settings dialog (the lobby's Settings button and the pause) sets the master, music and effects volumes, the
   sound switch and the boon auto-select takes, stored as the browser game stores them (`mistbound.audio.v1`
   `{master, music, effects, mute}` and `autoBoon` merged into `mistbound.prefs.v1`; a file per key in the
   program's user folder, localStorage in the web build; JsJson only). A save file carries the sound setting, not
   the preferences, as saves.js savPayload does, and a load uses it.
   Menu art (20 December 2026): the nine pages are a side rail as hall.js's (`Lobby._build_rail`): each page's
   glyph in a ring (`GlyphIcon`, glyphs in `godot/data/view/icons.json`), its name, its key number (hidden on a touch
   screen) and its badge; mouse, keys and taps all reach it. Each wanderer's portrait (`assets/heroes/portraits/`,
   copied to `godot/art/heroes/portraits/` and imported as lossy WebP at 256 px; named per hero by `portrait` in
   `roster.json`) is shown where hall.js shows it: the Courtyard's hero tiles (grey while locked), the recruit
   question, the Wanderers roster and the chosen wanderer's head, and the fight's top-left corner (round). A hero
   without a picture gets a plain tile in its colour with its first letter (`HeroPortrait`). The level-up, chest
   and shrine cards, the Arsenal, the Library, the bounties, the stage list and the Armory's bag, worn slots and
   item head show each thing's glyph as an icon in a ring or a rarity tile, as the JavaScript game's card icons
   and gear tiles do; the glyph is the art's, union's, passive's, boon's or item slot's own from the content data,
   the pages', stages', bounties' and the Ascent cards' come from `icons.json`. The Vows dialog has the JavaScript
   look (boxed rows lit in the vow colour when sworn, 34-pixel steppers, the degrees indented with the current one
   lit, theme roles `VowRow`, `VowRowSworn`, `VowChipButton`, `VowMini` in `theme.json`), the Courtyard's Vows chip
   lights while points are sworn and tags each sworn vow, and a held save puts saves.js's "存 Not saving" chip in
   the Courtyard. The Noto cuts were re-cut for the new glyphs (263 characters each). Measured: the web download grew by
   158,888 bytes (`index.pck` 1,415,992 against 1,257,104 for the same export of the commit before this work;
   `index.wasm` and `index.js` unchanged): the seven portraits 90,970 bytes, the two font cuts 20,668, the rest the
   new scripts, data and their import files.
   Not ported yet (menus): the HUD's build row still lists its arts as text (the JavaScript HUD has a glyph per
   slot); the Courtyard's signature-weapon glyph; icons on the Library's manuals; a tile in an empty worn slot;
   saves.js's first-run card ("Played before? Load your save", kept in `mistbound.saves.v1`); the hold's dialog
   card (the menu's notice line says it instead).
   Lobby scene (20 December 2026, branch `godot-showcase`; the owner: "keep the background and the selected
   character's model that you can spin on the side of the selection menu"). The Courtyard's painted landscape
   (peaks.js: sky, sun, clouds, five ridges with trees, the pagoda with its lamps, birds, the ledge with its grass,
   the blossoming branches, the grain and the falling petals) is `LobbyScenery` (`godot/view/lobby/lobby_scenery.gd`),
   painted once per window size into a 1600-pixel-wide picture with the JavaScript game's own seeded order, so it is
   the same landscape; every colour, count and place is in `godot/data/view/lobby_scene.json` (`scenery`, `veil`,
   `petals`). The chosen hero stands on the ledge in a column at the menu's left (`HeroShowcase`,
   `godot/view/lobby/hero_showcase.gd`, r3lobby.js): its animated model plays its Idle clip, sways back to its pose
   in the Courtyard and spins slowly on the Wanderers page (in the chosen hero's box there), turns under a mouse or
   finger drag with the fling fading out, and comes back to its idle motion after 1.2 s; a new hero eases in; a
   halo, a shadow, mist, motes and leaves in the hero's colours (`roster.json` `leaves`) stand round it, lit by a
   warm key light and a rim light in the hero's colour. The model file, its clip and the leaf colours are per hero
   in `roster.json` (`model`, `clip`, `leaves`); the framing, lights and motion are in `lobby_scene.json`
   (`showcase`). The figure never takes a click meant for the menu: only its own strip of the page answers a drag
   (`Grip`), the wheel over it still scrolls the page, and a finger dragged on it turns it rather than scrolling the
   page (`TouchInput.list_under` asks every node laid over the list). The Courtyard's Begin button and its line
   stand under the page beside the figure, so they are in sight however far the page scrolls, and a page opens at
   its top (hall.js hallOpen). Tests: `godot/tests/view/test_showcase.gd` (every hero's figure from data, a model
   made ready, the portrait while loading and after a failure and the new try after the wait, a download cut off by
   a move fetched again, a drag and its fling, the Courtyard's figure coming home, clicks reaching the menu, a finger
   turning the figure and not the page, the landscape painted from data); `tests/godot/web-check.cjs` waits for the
   model in the browser, measures the frames on both pages and turns the figure with the mouse;
   `tests/godot/touch-check.cjs` taps a hero beside the figure and drags a finger on it on both pages.
   Loading: the models are not packed into the build. In the browser `HeroModels` fetches `heroes/<file>` beside the
   page and reads it from the bytes with GLTFDocument on the main thread a step a frame: the file without its
   pictures, the figure built, its size measured, then each picture decoded, its mipmaps made and put in place, so
   that no frame holds more than one step. On the desktop it reads a `heroes` folder beside the program, or the
   repository's `assets/heroes` when run from the project, on a worker thread (the pictures are decoded and their
   mipmaps made there too). One download at a time, and only for the hero on show (or the chosen one while the
   world warms up): a download for a hero no longer wanted is cancelled. The loader (`HeroModels`) belongs to the
   lobby, not to the figure, so moving the figure between the Courtyard and the Wanderers page cuts nothing. While
   the lobby is hidden (a fight is running) a download that finishes is kept as bytes and nothing is read or made
   until the lobby shows again, and only the model on show is kept (none when the portrait stands in). While a
   model is on its way, and when it cannot be had, the hero's portrait stands in its place; a failed fetch is tried
   again 20 s later, a missing file (404) after 5 minutes. The showcase's shaders are drawn once behind the lobby's
   first two frames (`HeroShowcase.prewarm`), and every model is dressed so that this one shader draws all its surfaces.
   The Courtyard's figure answers a drag only where it stands (its measured width and height, `showcase.grip`); a
   finger elsewhere in its column scrolls the page. A dark band (`backing`) lies behind the side rail and the top
   bar so their text reads over the sky.
   **Hosting note.** A web server for the Godot build needs, beside `index.html`: the folder `heroes/` holding the
   seven `assets/heroes/*.glb` files (32.7 MB together, 4.2 to 5.2 MB each; served as `model/gltf-binary`, or any
   type), and, as before, `music/` holding `assets/music/*.mp3`. `tests/godot/serve-web.cjs` serves both from the
   repository. Without them the game runs, with portraits in place of the models and the composed music.
   Measured (headless Edge 159, RTX 4060 Ti, one run each): the build's download grew by 85,624 bytes (`index.pck`
   1,478,020 against 1,392,396 for the same export of the commit before; `index.wasm`, `index.js` and `index.html`
   unchanged); the first model fetched is Lin Yue's, 4,171,932 bytes. Reading it took 149 ms and making it ready
   25 ms of the main thread in the browser, each in its own frame (102 and 14 ms in another run); on the desktop,
   125 ms on a worker thread and 0.04 ms of the main thread when it arrives. Read a step a frame (20 December,
   later), Lin Yue's longest step is 48 to 51 ms (the file without its pictures; its build 25 to 29 ms, each of its
   2048-pixel pictures about 35 ms to decode, 7 ms for its mipmaps; Mei Lan's longest 30 ms), in four web checks
   with the PC's graphics card 70 to 99% busy with another program. Frames in the browser: the Courtyard
   p50 12.5 ms, p95 16.6 ms, p99 17.2 ms, worst 66.7 ms; the Wanderers page with the figure spinning p50 8.3 ms,
   p95 12.6 ms, worst 13.0 ms; the figure's own step at most 0.6 ms (0.02 ms a step headless). The warm-up's first
   frame grew from about 3.0 s to 6.3 s, and the lobby takes input 15.0 s after the page opens (11.2 to 12.1 s
   before), because the showcase's shaders are compiled there instead of on the lobby's first frames (the lobby has
   come first since 22 December, see the web build below).
   Waits: the cloud saves, the graphics settings (quality, resolution, shadows, effects,
   frame rate, the 3D/Classic view; the build has one fixed look), and a hold
   when another copy of the game wrote the save meanwhile (the JavaScript game's "stale" hold; one desktop
   program at a time is assumed). The fight takes buildHero's foe health
   (`enemyHp`, as the hero stat `enemy_hp`, the first hero's, applied to every foe and to the master's base before
   its raise) and its starting arts (`startWith`: the Jade Bell from rank 5). The fight carries `jadeFind` and
   `heroXpMul` as the stats `jade_find` and `hero_xp_mul` (the Golden Carp raises `jade_find` during a run) and the
   bank reads them from the hero's stats at the run's end, as game.js reads `p`; `uniques` is unused by the fight
   (the bank reads the Golden Toad from the start, gear does not change in a run). Two differences found on review,
   both only for saves edited by hand: a `"__proto__"` key is kept as a plain key (the JavaScript game's
   `Object.assign` turns it into the object's prototype, so it disappears and its values can show through), and
   `JsJson` refuses a few texts the browser reads (a U+0000 or half a surrogate pair in a string, more than 100
   levels of nesting), so such a save reads as unreadable. The save store must therefore never write over a save
   it could not read (the "broken" hold of blueprint M3).
   **Web build** (20 December 2026; the owner: the game stays a browser game for now, so the Godot version must run
   in the browser too). Step 6: a "Web" export preset (no threads, so no special server headers; output
   `godot/build/web/`, not in git) and `tests/godot/serve-web.cjs` (Node built-ins only; `--build` exports first,
   then serves on http://127.0.0.1:8060/). The fight, lobby, keys and mouse work unchanged in the browser. Measured
   in headless Edge 159 on this PC (RTX 4060 Ti through ANGLE/D3D11) over 30 s of stage 1 with the starting weapon
   and only a handful of foes: 0.34 ms a fight step on average (Godot's clock in the browser has 0.1 ms steps, so
   the longest steps, 1.2 ms, are coarse), frames paced at the headless browser's 240 Hz without a slow frame
   after the start. The first fight's first frame took about 4.1 s (later fights did not), 6.7 s once the fight's
   feedback was drawn (measured). The cause, measured: the browser compiling the world's shaders the first time a
   mesh is drawn (the script's own work in that frame was 5 ms; the 6.4 s were between two frames), almost all of it
   in the first unshaded mesh and the first lit mesh, about 3 s each. Fixed (20 December 2026) as the JavaScript
   game does (r3core.js r3Prewarm): `WorldView.prewarm` draws one of each mesh and material and the feedback's
   numbers and texts, a part at a time, then hides the world. At first it ran before the lobby, which then took
   input only after 12 to 15 s. **Lobby first (22 December 2026).** The lobby is now drawn at once with only its own
   shaders and takes input after two frames (`GameMain.warm_up`, `_warm_step`); the world's parts
   (`WorldView.WARM`, each bringing about one new shader) are drawn behind the open lobby, one every 0.15 s and none
   while a finger or the mouse button is held down. A fight asked for before they are done is kept: the "Preparing
   the world…" screen with a bar takes the lobby's place, the parts left are drawn one a frame, the hero's model
   gets up to 4 s more to arrive, and the fight starts as it was asked for (if another account was read meanwhile,
   the lobby comes back instead). `WebProbe` prints WEBREADY when the lobby takes input and WEBWARM when the world
   is ready.
   **Fewer shaders.** Godot's web renderer links five or six GL programs for every distinct Shader object the first
   time it is drawn, four of them general ones that are never used, so the number of Shader objects is the cost and
   not the number of materials. The fight's many plain looks now share a few (`FxShader`,
   `godot/view/world/fx_shader.gd`): a uniform (`kind`) picks the look, and a mesh turned inside out or holding both
   sides stands in for a cull mode. Added light and laid-over colour stay two objects: one premultiplied blend for
   both was tried and came out up to 15 of 255 darker. The plain lit shapes share the hero models' lit material
   (`HeroModels.plain_lit`), which is kept for good, because Godot throws a built-in shader away with its last
   material and the lobby's was compiled twice. Pictures of 58 shapes and effects before and after are the same to
   1 of 255, but for a random speckle on the flat undersides of the spikes in some attack pictures that was there before.
   Measured (headless Chrome 159, RTX 5060 Ti on Linux through ANGLE/Vulkan, no shader cache, fresh profiles, medians
   of 5 runs a case, before and after): page load to the lobby taking input 6.2 s and 2.8 s; programs linked before
   the lobby 353 and 47, in all 360 and 162; the longest frame of the open lobby 0.11 s and 0.18 s (the parts behind
   it, for about 6 s); the longest frame of a fight's first 15 s 0.09 to 0.10 s in both, with no program linked in
   it; a fight asked for the moment the lobby opens waits 2.8 s, its longest frame there 0.19 s. Not measured on
   Windows (D3D11), where shaders took far longer, or on phones.
   Tests: `test_fight_fx.gd` (the lobby before the warm-up, a fight started at three moments of it, at most 19
   Shader objects in the world), `web-check.cjs` (a fight asked for as the lobby opens compiles nothing while it
   runs). Headless runs have no GPU and never had the pause. The
   default font has no ■ □ ◆ or Chinese characters, which show as boxes on the web (the desktop borrows Windows'
   fonts); a font is proposed, not added. `WebProbe` (`godot/view/web_probe.gd`, only with `?probe` in the
   address) prints the numbers for the check, and `FightDriver` now counts the time inside the fight's steps.
   Step 7: `WebSaveStore` (`godot/account/web_save_store.gd`, over `WebStorage`, the browser's localStorage through
   JavaScriptBridge, text only, JsJson only) follows convention 22: it reads `mistbound.survival.v1` when it has no
   save of its own and never writes it, writes `sworntotheend.account.v1`, holds every write when
   `mistbound.cloud.only.v1` is "1" (with the convention's notice), and keeps the desktop store's holds (newer,
   unreadable set aside as `.unreadable`, old versions kept as `.v<n>`, a load's replaced save as
   `.before-load-<time>`). The Save page offers a download and the browser's file picker (`WebFiles`) in place of
   typed paths. Tested headless in the `bank` suite on an in-memory storage (`test_web_store.gd`), and in a headless
   browser by `tests/godot/web-check.cjs` (build, serve, lobby, 30 s of play by keys, the run banked into the
   preview key with the browser game's key unchanged byte for byte, a reload reading the preview key, download and
   load back through the file picker, and the cloud-only hold). That check is not in `tests/all.cjs`, which checks
   the JavaScript game. Not checked on web: pasting a save code with Ctrl+V (the file picker covers loading), the
   clipboard copy. Touch is checked by `tests/godot/touch-check.cjs` in a headless browser posing as a phone; no
   real phone or tablet has been tried.
   Sound on the web: the seven recordings (about 89 MB) are not in the download. The game fetches a track from
   `music/<name>.mp3` beside the page when it first wants it and plays the composed music until it has arrived,
   then crosses to the recording; `serve-web.cjs` answers `music/` from `assets/music/`, and a site serving the
   build has to put that folder beside it. Measured: the web download is 33.53 MB (`index.wasm` 32,012,415 bytes,
   `index.pck` 1,181,092, `index.js` 282,807) against 33.35 MB before the sound (`index.pck` 1,000,904); the music
   adds nothing to it. The web build has no threads, so it makes the sounds and the notes in slices: at most
   4 ms a frame outside the fight and 2 ms in it (a slice ends within about 0.3 ms of its time), the notes first;
   the whole warm-up takes about 30 s of play, and the stage's ambience bed starts once it is made. Turning a
   fetched recording into a stream costs one frame about 22 ms (measured) when it arrives. It mixes as the desktop does (`audio/general/default_playback_type.web` = Stream): the browser
   sample mode froze the fight for 0.7 s when a recording started and skips the buses' effects. The web check
   prints WEBSOUND lines and fails when no recording was fetched; measured in 40 s of play (going into the fight
   almost at once): the mixer 0.03 ms a frame and the music 0.01 ms; frames 4.18 ms on average (p95 4.3 ms, p99
   5.5 ms); the worst after the first frame 33 ms and 27 ms (each when a recording arrived), every other
   5-second window at most 17 ms; the warm-up finished about 25 s into the fight, and 20 sounds were skipped
   because they were not made yet. Not checked: what a player hears (the check runs muted), and phones.
8. **The Ascent and the Vows** as director rules and modifiers. Done (20 December 2026, branch
   `godot-vows-ascent`). Account side: the Vows' list and numbers are in `godot/data/account/account.json` (from
   the JavaScript files by `tests/godot/ref/account_data.cjs`); `account/vows.gd` has the named actions `vow_step`
   and `vow_clear` (hall.js hallActs.vowStep and vowClear), what is sworn at a run's start (the run tunes, the
   hero's changes from Still Pond, One Blade and Single Breath, the loss bonus), the bonus when the master falls,
   and the records and seals at the end. `RunBank.start` gives the fight the hero, the tunes as world changes, the
   vows and the rank's Ascent perks; `RunBank.bank` pays a climb as game.js and ascent.js do (the sealed trial's
   Renown, Jade and experience; the purse kept in full on a descent, by the rank's share on a fall; the climb's
   records). The suite `bank` plays random vow steps and runs with sealed trials and climbs against the real
   JavaScript files in Node, bit for bit. Fight side: `fight/fight_vows.gd` (Burning Incense, Twin Shadows,
   Beggar's Road, Wrathful Master, Single Breath, Still Pond II, Night Rain, The Hunted) and `fight/fight_ascent.gd`
   (the gate when the master falls, the summit, floors with their tunes, Gate Wardens, a Duel of Echoes and the
   master's echo, the cleared floor's loot and purse share, rests with gifts dealt from the fight's stream, the
   Spirit of the Peak's blessing drawn when dealt, banking, descending and falling); numbers and texts in
   `godot/data/fight/vows.json` and `ascent.json`. Tests: `godot/tests/fight/test_vows_ascent.gd` (each vow, the
   summit, a floor and its rest, descent and fall, echoes, the same seed giving the same climb, and a speed line:
   measured 1.06 ms a step on floor 3 with six vows, up to 161 foes, on the owner's PC). View: Vows and Ascent chips
   and dialogs in the Courtyard (`view/lobby/lobby_vows.gd`), the summit and gifts as cards, D to descend at a
   rest, the vow points and the floor on the HUD; the suite `view` presses them. The HUD shows the floor clock
   (ascent.js ascHudClock) and the purse so far (a copy of the run banked, `RunBank.purse_now`), the vow chip; the
   pause lists the vows sworn and warns that ending the climb counts as a fall; the results show the vow lines
   (points, bonus, records, seals) and the climb lines (floor, purse earned and kept, records), as hud.js's result
   parts in their order; the Records page has the Vows panel (best points per master, seals) and the Ascent panel
   (climbs, floors cleared, best floor per trial and per wanderer); the hero page shows the best floor.
   Waits: the look.

## Known shifts from the JavaScript game (allowed, listed so they are chosen and not accidents)

Touch (`godot/view/touch_input.gd`, `GameMain.touch_event`):
- The Wind Step and pause buttons show only while touch is in use (the JavaScript game shows its Wind Step button
  always; its pause has the Ⅱ button). They are drawn on the HUD and read from the touch events, so they work with a
  second finger; the pause button is two bars, not the Ⅱ character (no font here has it).
- The taps' grace (350 ms after a hand opens, 500 ms after the results) holds back taps only; the JavaScript game
  holds back every click. Keys and mouse clicks never wait, so the desktop plays as before.
- Upright on a phone the port shows "Turn your phone sideways", keeps a run paused under it and takes no keys,
  taps or chart drags until the phone is turned; the JavaScript game plays in the
  narrow upright view. Its phone-only layouts (a screen narrower than 760, such as the chart opening at zoom 1.4)
  have no counterpart: the port's view is always at least 1280x720 units, so on an 844x390 phone everything is
  drawn at about 0.54 of its size and small text is small.
- Without touch the keys in the hints and on the buttons ("Reroll (R)", "Choose a wanderer  (Left / Right)") show
  as before; with touch they are left out and the Courtyard's two lines of keys say what to tap instead (the
  JavaScript game hides its key hints on a touch screen; the port's lines of keys are its own).
- A browser hands a finger's moves to the page twice (Godot's emulated mouse and a mouse of its own, measured as
  device 32); while a finger is down only the emulated one pans the chart.
- Not done: a button can keep its hover look after a tap (Godot keeps the emulated mouse where the finger left);
  pasting a save code on a phone's keyboard was not tried (the file picker covers loading).

Sound (`godot/view/audio/`):
- Panning is in five steps (hard left, left, centre, right, hard right buses) instead of any value; the music's
  notes in three. Sounds start on the frame they are asked for, not at an exact audio time; a voice taken over
  stops at once instead of a 5 ms fade. The reverb of the composed music and the master's compressor are Godot's
  effects set near the JavaScript numbers, not the same filters.
- Sounds the JavaScript game places by a position it has (arrows, storms, pick-ups) are centred when the fight's
  event carries no position; gear picked up plays the first gear sound for every tier.
- A sound or a note asked for before it is made is skipped instead of made at once (in GDScript that would stop
  the frame for 20 to 250 ms); in the web build the warm-up takes about 30 s, so the first fight can lose a few.
  A recording that could not be fetched is asked for again on a piece opened 20 s later, a missing one (404)
  after 5 minutes.
- The sound fades for a hidden page only when the program is minimised. The auto-select's gain floats over the hero and is also a toast line on the HUD.

Menus and saves (`godot/view/lobby/`, `godot/view/glyph_icon.gd`, `godot/view/hero_portrait.gd`):
- The Undo record is kept by the desktop store as the file `mistbound.saves.undo.json` beside the save, and by the
  web store under `sworntotheend.account.v1.saves.undo`, not `mistbound.saves.undo`: the browser game on the same
  address reads that key and would offer an Undo of the port's load over its own save (convention 22). The record's
  text is saves.js's; the desktop file is written through a temporary file and renamed, as the save is. An Undo
  puts back the account and the sound setting (removing a stored sound setting when the record holds none, as
  saves.js savUndo does); the 3D-view settings (the port has no such settings) and a set-aside unreadable save are
  kept in the record but not put back.
- The load question promises "You can undo it afterwards." whenever the store writes, as saves.js does, also over a
  browser-game save read in place of the port's own (the Undo then writes that progress under the port's key).
- The rail names its pages in capitals with their key number; the JavaScript rail shows the name only.
- A gift card's kind reads "Gift" and its glyph is on the icon; the Ascent's bank and climb cards have glyphs of
  the port's own (归, 登) where the JavaScript dialog buttons have none.
- A stage's lock is shown by the 锁 icon, not a "锁 " in front of its line.
- The Armory's bag is a list of named buttons with a rarity tile each, not a bare grid of tiles.

The lobby's scene (`godot/view/lobby/lobby_scenery.gd`, `hero_showcase.gd`, `hero_models.gd`):
- The hemisphere light is an ambient colour (the mean of its sky and ground colours, at its strength): Godot has
  no hemisphere light. The key and rim lights keep their colours, strengths and directions.
- One look: no quality setting (the JavaScript game's showcase follows the 3D quality for its pixel density and
  antialiasing); the figure is drawn at the screen's density up to 2, with 4x MSAA.
- The model's size is measured a moment into the clip (2/30 s), as r3lMeasure does: about 1,500 of its skinned
  points posed through its bones, and the corners of each rigid part's own box. r3lMeasure takes the corners of a
  box round the rigid part's turned box, which is larger for a weapon held at a slant, so the port frames the
  figure a few units tighter (Lin Yue's reach 50.6 against 52.9; the figure about 4% larger). Feet below the
  ground in that pose are lifted, as there.
- The browser reads a model a step a frame, and keeps one download at a time; the JavaScript game reads a whole
  model at once off the page's thread and fetches each hero asked for.
- Every model surface is drawn by one shader: a material that asks for its metal and roughness from other picture
  channels is given the usual ones (Mei Lan's and Su Wanqing's weapons), since a second shader costs about 3 s the
  first time it is drawn in the browser.
- A dark band lies behind the side rail and the top bar, so that their text reads over the sky.
- The Courtyard's figure answers a drag only where it stands; the JavaScript figure's whole canvas does.
- The Wanderers page's figure stands in a fixed 300-pixel box (the JavaScript box follows the page's width); the
  hero's portrait is shown in it while the model loads.
- The phone layout of the JavaScript Courtyard (the figure above the panel) is not ported: the Godot lobby keeps
  one layout at every size, with the figure's column narrowed when the menu needs the room.
- The Courtyard is laid out as a figure column and one menu column (the hero choice, then the trial), with Begin
  under the page beside the figure, in sight at any scroll; the JavaScript panel holds Begin at its end.
  The Courtyard's hero tiles are smaller (70-pixel portraits, names in 13-pixel type cut with "…" when long)
  so that the seven stand in one row.
- The halo, mist, motes and leaves are flat camera-facing quads and diamonds; the grain over the landscape is
  noise made by a shader, not a drawn texture.
- A "drag to turn" line shows under the Wanderers page's figure.
- A page opens scrolled to its top, as hall.js hallOpen does; before, the port kept the last page's scroll.

The fight's feedback (`godot/view/fight_fx.gd`, `godot/data/view/effects.json`):
- The looks are eight plain shapes with the JavaScript game's colours and lives, not its drawn art; the Writ's
  closing seal is drawn as a ring. The finished look waits for the look phase.
- The fight sends a picture-only `vfx` event for each swing and marks quiet hits; neither changes a result.
- A spin's start and turn, sparks and debris take their randomness from the view's own small generator, never
  from the fight's stream, so they differ from the JavaScript game's run for run.
- Not ported: the Dome of Silence's small pops (`hushpop`; the port has no limiter for them), the war drum's and
  the fissure's small shakes (the port's fight sends no event for them).
- Pick-up texts (Jade, stones, the bun) rise over the hero, not over the drop. A broken breakable's effect is a
  floating text and also, as before, a line on the HUD.
- The shake has no setting of its own (none in the JavaScript game either); the lens punch follows the camera
  moments setting.
- The first fight's shaders are compiled behind the open lobby (see the web build above). Each part is a short
  stop of the lobby's picture, and a fight asked for before they are done waits behind "Preparing the world…".
- Damage numbers stay fully opaque until their last 0.15 s (the JavaScript game fades them over their last 0.4 s
  of 0.5 s, which with the default font left them faint); debris takes the foe's colour, a little lighter, instead
  of near-black ink.

- Separation runs after all foes moved, through a grid, instead of each foe right after its own move. A foe is
  filed in its grid cell before the pushes and not filed again when pushed; the cell has a 12-unit margin for that.
- Distances use `sqrt(x*x + y*y)` (exact in every build) instead of `Math.hypot`.
- Every foe's way of moving is in: archers, riders, wardens (an encirclement's ring), the Jade Thief (running and
  weaving away from the nearest hero), rivals and the six masters' moves.
- The shapes of the masters' moves are one attack type each (volley and blink are shots, quake a growing ring,
  whirl a pulling area, cross two sets of spokes); their numbers are in `godot/data/fight/masters.json`.
- Riders a master's cavalry brings in move from the next step; in the JavaScript game the loop over the foes
  reaches them in the step they appear (about 6 units further on).
- Cavalry picks its extra lanes with an even shuffle; the JavaScript game sorts with a random comparator, which
  is uneven and uses a varying number of draws.
- Foes have Armor and both sides have armor penetration (the owner, 21 December 2026; the JavaScript game has
  neither). One formula for both directions, `ArmorMath.share` (`godot/fight/armor_math.gd`): penetration first takes
  its share of the armor away (held between 0 and its cap), then the armor left takes armor / (armor + k x hit) off
  the hit, at most a cap. A foe's Armor is its kind's (`foes.json` "armor") times the depth: the stage's "armor"
  (`stages.json`: 0 on stages 1 and 2) plus `foe_armor_peril` a Tribulation level and `foe_armor_floor` an Ascent
  floor, elites `elite_armor` times as much (`rules.json`). Foes' penetration is their kind's "pen", a master's its
  own entry's (`masters.json`), and riders and the quake ring skip a hero's Armor ("ignoreArmor"). A hero's comes from
  a charm's substat `armorPen` (at most 25% an item, rolls on charms only) and three Blade major points (22%), at most
  50% (`hero_pen_cap`). Damage reduction (the hero's "armor" percentage) is untouched by either. The fight's
  `foe_armor` (rules.json `foe_armor_on`) switches foe Armor off: the tests that compare with the JavaScript game play
  with it off, and `godot/tests/fight/test_armor.gd` checks that a fight with it off is exactly the fight before.
  Charms roll from a pool with one stat more, so a charm's substats differ from the JavaScript game's for the same
  draws (the reference in `tests/godot/ref/account_ref.cjs` rolls the same way); the other slots roll as before.
- The fight tests still play with every art unlocked (`Armory.all_unlocked`); the test build sets the account's
  unlocks with `Fight.account_arts`. The armory checks an art's unlock rule against the fighting hero's account
  level and stars; the JavaScript game reads the level and stars of the art's own hero, which is the same hero for
  every art a hero can be offered.
- rollRarity compares its draw r with `exp((1 + luck) · ln t)` for each threshold t (the logarithms come from the
  JavaScript engine, in `account.json`) instead of `r^(1/(1 + luck)) > t`, so no `pow` is needed; the same rarity
  except within a rounding of a threshold.
- The account's random draws happen at the bank, in the order the loot was found, not while the run goes on:
  in a live JavaScript run makeItem draws when a gear drop appears (so an item id is used even for gear that is
  never picked up) and the Math.random draws interleave with the fight's. The port draws only for loot picked up,
  so item ids skip less; ids stay unique and rise as before. Against the same random values the results are equal
  (the suite `bank`).
- Save import: Date.parse is ported for the ISO forms the game writes (a date, or a date and time with Z or an
  offset); any other form of the file's `saved` reads as 0, including a date and time with no zone, which
  Date.parse reads in the player's local time (rules here read no clock or time zone). It is read only when the
  account has no `sav.at`.
  A W1 code whose bytes are not a gzip stream is refused before decompression. Not tested: a gzip stream damaged past its
  header (the engine's decompression should fail and print an error line) and a code holding bytes that are not
  UTF-8 (the engine's decoder; the browser's TextDecoder puts U+FFFD in their place).
- The save store keeps an existing `account.json.unreadable` with other bytes instead of overwriting it as the
  JavaScript game's set-aside key is; the session is then not saved until the player moves that file. One program
  at a time is assumed (no "stale" hold).
- The account's tier multiplier (meta.js tierMul, a `Math.log`) is read from a table the JavaScript engine wrote
  (`tier_mul` in `godot/data/account/account.json`, tiers 1 to 999), so it is bit for bit the browser's.
- A fight in the test build starts from buildHero, the rank perks and the sworn Vows. Closing the program during
  a run banks nothing, as closing the JavaScript game's page, except on the Ascent: a run whose master fell is
  banked as a fall when the program is asked to close (`GameMain`, NOTIFICATION_WM_CLOSE_REQUEST), as ascent.js
  banks it on pagehide. A program killed without that request (a crash, the task manager) banks nothing.
- The Ascent's summit and rests are card choices in the fight's choice queue (kinds "summit" and "gift"), not
  page dialogs; the descent is a button and the key D beside the gifts. The climb waits for the hero's choices to
  be made, where the JavaScript game waits for its state 'running'.
- The hunters of The Hunted (1.25 to the power of those beaten) and the floors' tunes (1.2, 1.1 and 1.15 to the
  power of the floor) use `Fight._power` (repeated multiplication) instead of `Math.pow`; equal or one rounding
  apart.
- A new floor's tune is put on the world as "divide by the last floor's factor, multiply by this one's" (the
  world's stats are products), where ascent.js sets the run's tune factors directly; equal within a rounding.
- The purse is paid by the account at the bank from the fight's record of each floor cleared (floor, Jade and
  Renown bonus picked by then); the Jade-find and experience factors are those of the hero at the summit. The
  floor's items are made at the bank from the account's stream, as other loot (the shift above).
- A run left from the pause after its master fell banks as a win (game.js end: `won || run.won`).
- A foe's damage taken is multiplied by `vuln` and the world's `hero_dmg`, as `hit()` does; venom and frost set
  `vuln` (Afflict.vuln); terrain's weapon racks (steel) tune the world's `hero_dmg`.
- The weapons' shifts are listed at the top of `godot/fight/arms.gd`: no picture randomness (the staff sweep's picture draws one in the JavaScript
  game), a fallen hero does not fire in its last step, the foes in reach are gathered first and then struck, and
  the caps on shots, zones and delayed strikes are per fight.
- The common weapons take their random draws (which foes, where a gourd lands, a ribbon's swing) from the fight's
  stream; the JavaScript game uses Math.random for them. The awakened Jade Bell pulls loose qi (`Loot.pull_qi`).
- Inscriptions and damage over time (`godot/fight/afflict.gd`): burn, venom, Viper Venom, chill and ice are counted
  down by Afflict at the end of the weapons' step (`"clock": "own"` in `statuses.json`), as artStepSick does. The
  freeze, arc and Blood Lotus draws come from the fight's stream (Math.random in the JavaScript game). With more
  than one hero, damage over time is counted with the hero who last afflicted the foe. Hits on an Exposed foe are
  critical (unless damage over time or an arc); nothing exposes foes until the hero-only weapons.
- The unions (`godot/fight/arms_union.gd`) take their random draws from the fight's stream, draw none for
  pictures; the Heavenly Tribulation pulls loose qi (`Loot.pull_qi`).
- The first hero-only weapons (`godot/fight/arms_hero0.gd`): the parasols' crowd picker draws its random foes from
  the fight's stream; a parasol's spin is only drawn, so it takes no random number (the JavaScript game draws one
  per opened parasol and two when the waltz begins); the threads' cut sparks are left to the view.
- The second hero-only weapons (`godot/fight/arms_hero1.gd`): Night of Thorns' burst takes its random turn from the
  fight's stream; the pin and Exposed times are the statuses "pinned" and "exposed" counted down by the foe's clock
  instead of time stamps; the list of foes carrying thorns (it only drew their marks) is not kept, the view reads
  `Foe.thorns`.
- The third hero-only weapons (`godot/fight/arms_hero2.gd`): Su Wanqing's movement tracker and Quiet Mind's
  lingering stillness are kept on each hero, not in one global; Quiet Mind changes the hero's `dmg_mul` in place
  without a line in the stat history (it comes and goes many times a run); a shattering dome's wave turn and a note
  burst's aim with no foe near take their random numbers from the fight's stream, the pictures' spins take none; the
  domes dissolve foe shots and keep no count of the puffs they draw; Hall of Echoes' break stops the rebounds of its
  own hero's waves only. A dome catching a shell or a burst (ax2InterceptMortar, ax2CatchStorm) catches for its own
  hero only, and the catch's moment (block_*) is kept on each hero.
- The fourth hero-only weapons (`godot/fight/arms_hero3.gd`): whether the last closed circle was drawn by Wind Step
  (the JavaScript game's global ax3Dashed, which the first sea at forging still reads) is kept on each hero; the
  path's points and the cases are kept without the spare-object pools; an indictment is the status "indicted" counted
  down by the foe's clock instead of a time stamp; the foes in a verdict's blast or under the closing book are
  gathered first and then struck; a round sea's corners (for the view) use the project's own cos and sin; the
  pictures are the view's.
- The fifth hero-only weapons (`godot/fight/arms_hero4.gd`): the speed each piece adds, Escort Banner's damage and
  when the last roar sounded are kept on each hero, and the speed and damage change the hero's numbers in place
  without a line in the stat history (as Quiet Mind's damage); the foes in a trample, a blast or a Wind Step cut are
  gathered first and then struck, and a trampled foe that fell meanwhile is skipped; a weapon's state is made when
  Wind Step finds it missing; the pictures are the view's.
- Drops, pick-ups and XP (`godot/fight/loot.gd`): every roll and spread comes from the fight's stream in the
  JavaScript game's order (Math.random there), but a gear drop or chest draws nothing for its item and a shard drop
  only its 60% draw, because makeItem and randomShardHero wait for the account; only the odds match. With more than
  one hero, a drop drifts toward and is picked up by its nearest living hero, each hero has its own XP, level, goal,
  pickup range and choices, the killer's luck counts (the first hero's for a kill with no hero), the mercy bun comes
  when any living hero is under 40% health, and the master's loot is rolled with the first hero's luck. Loot,
  Jade and stones are the fight's. The level-up choice waits on the hero instead of pausing the fight.
- Storms (`godot/fight/storms.gd`): a volley falls around each living hero and its bursts hurt each hero they
  reach; rooted memory is kept on each hero; the path's hash is taken on the fight's clock (steps / 60) instead of
  a summed time (the same to within rounding); the bursts' sparks draw no random numbers
  (pictures).
- Stage events (`godot/fight/stage_events.gd`): lanes, the ring, the spots and the rival's choice follow the first
  living hero; an encirclement is broken free when every living hero is out of it; the shrine counts any hero in
  its circle and gives each living hero a blessing to choose; a Stampede's lanes are shuffled evenly (as the
  cavalry's); an ambush wave's spread draws a random number only when it is above 0 (the JavaScript game's spawn
  draws one for every foe, spread or not); the thief's sparks and the shrine's and blessings' bursts are pictures
  and draw nothing; announcements are events, not a banner. The Golden Carp's Jade is applied to the stat sheet but
  acts only once the account is ported.
- Terrain (`godot/fight/terrain.gd`, the full list at its top): the terrain seed is the stage's part plus the
  fight seed's last six digits (Math.random in the JavaScript game), so a fight seed gives the same field; with more
  than one hero the window follows the first living hero, every living hero is pushed and breaks what it touches,
  and a foe slides toward its nearest hero; a foe meeting a solid with the hero straight behind it picks its side
  by its spawn number (odd or even) instead of a random seed of its own; a breakable is struck at most once a step
  (the JavaScript game's once per tick by time stamp); fire pools burn with the first hero's damage; the per-cell
  list of breakables (only drawn) is not kept; floating texts, debris and shakes are the view's (events
  `ter_break` and `ter_shatter`).
- The share of the climb's purse kept on a fall (the rank perk `fallKeep`) is read in `RunBank.bank` after the
  trial's Renown has been added to the account. When that Renown carries the account across the rank that raises
  the share, the port may keep a different share than the JavaScript game does for the same run. Found in review
  and left as it is for now; it only matters on a fall whose own trial Renown crosses that rank.
