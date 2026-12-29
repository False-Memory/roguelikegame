<img src="assets/logo.png" width="285" alt="">

# Sworn to the End (生死与共)

> **Status, December 2026.** The game was called *Mistbound* until now; the code, the storage keys and parts of this
> page still use that name. The live game is the Godot build in [godot/](godot/), built and published by
> GitHub on every push to `main` ([docs/godot/launch.md](docs/godot/launch.md)). The JavaScript game in this
> repository is kept as the reference it was ported from. Working notes for contributors are in [CLAUDE.md](CLAUDE.md) and [docs/](docs/README.md).

Sworn to the End is a wuxia-inspired survivors-like roguelike that runs in the browser. You pick a wandering martial artist and walk into one of six trials. Your weapons strike on their own while you move and dodge. You gather qi to learn new arts, survive three minutes of foes and hazards, then defeat the trial's master. Jade, Spirit Stones, shards, manual pages and gear are kept whether you win or lose. You spend them in the Sect Hall on permanent upgrades, equipment and new heroes.

## How to run

**The Godot build** (the live game): see [docs/godot/how-to-play-the-test-build.md](docs/godot/how-to-play-the-test-build.md).

**The JavaScript reference build:** the game is plain HTML, CSS and JavaScript with no build step and no dependencies to install. Open `index.html` in a modern browser, either by double-clicking it or with File > Open. Direct file opening uses the procedural hero models. To load the textured animated heroes and bosses, serve the folder with a static server such as `python3 -m http.server 8000` and open `http://localhost:8000/`.

The 3D view needs WebGL2. If the browser does not support it, the game uses the Classic 2D renderer.

## Controls

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | WASD or the arrow keys | Drag anywhere on the field (virtual joystick) |
| Wind Step (dash) | Space | Tap the Wind Step button (风) |
| Pause / resume | Esc or P (the game also pauses when the window loses focus) | Pause button |
| Pick a card at a level-up | 1, 2, 3 ... or click it; arrow keys move the focus | Tap |
| Reroll a level-up hand / turn banish mode on or off | R / B | Buttons |
| Camera zoom (3D, during a run) | Mouse wheel | |
| Ascent summit panel | B banks the trial, A ascends | Buttons |
| Ascent rest panel | 1-4 picks a gift, D descends and banks | Buttons |

Wind Step dashes straight through foes without taking damage, then recharges. There is no gamepad support.

## The run

A trial lasts 3:00 (less under the Burning Incense vow). After that the trial's master arrives, and the run is won when the master falls. Foes get stronger the longer you survive, golden elites drop treasure chests, and each trial has its own storm of hazards.

### Heroes

| Hero | Starting weapon | Style |
|---|---|---|
| Lin Yue | Jade Sword | Piercing blades cut through two foes; Wind Step recharges 30% faster |
| Mei Lan | Silk Fan | Three petals spread outward and return; faster but more fragile |
| Shen Wu | Sun Staff | Sweeps every foe within reach; starts with 30 extra health |
| Gu Feng | Twin Daggers | Rapid twin daggers at close range; +15% crit chance |
| Su Wanqing | Pine-Wind Guqin | Sound waves pass through every foe; plays faster while standing still |
| Lu Mo | Judge's Brush | Paints an ink stroke wherever you walk, which bursts a moment later |
| Yan Zhaoxue | Nine-Ring Broadsword | Heavy cleaves light nine rings; at nine, a roaring spin stuns all around |

Lin Yue and Mei Lan are available from the start, and Shen Wu joins at the Disciple rank. The other heroes are recruited for 15 shards each. Every hero has talents at hero levels 5, 15 and 25, and a signature technique at ★3.

### Trials

The six trials are Bamboo Court, Ember Pass, Moon Shrine, Reedmist Ferry, Frostbell Monastery and Jade Gate Frontier. Each one has faster or tougher foes than the last, its own hazard storm and a higher Jade bonus. The later trials add water spouts (Reedmist Ferry), icefalls (Frostbell Monastery), and arrow rain and desert gusts (Jade Gate Frontier). Renown ranks open the trials one at a time. From Reedmist Ferry on, a trial also needs the previous trial's master to have been defeated once.

The masters are Summit Master Qing, Ember Warlord Chiyan, the Moonveil Abbess, Lotus Tide Mistress Wan, Frostbell Abbot Huiyan and Iron Banner Marshal Yan Tieshan. Each has its own special attack on top of a charge.

**Tribulations** are difficulty levels 0 to 10 for each trial. Each win at your highest tribulation opens the next one. At tribulation n, foes have 1.4^n times the health and deal 1.22^n times the damage.

**Events** start at set moments during a run: four per run, five from tribulation 2 and six from tribulation 5. Each one is drawn at random, without repeats, from Ambush, Stampede, Encirclement, Jade Thief, Spirit Shrine, Blood Moon and Rival Duelist.

### Level-ups and arts

When you gather enough green qi you level up and pick one of several arts:

- **Weapons** attack on their own. You start with 3 weapon slots.
- **Passives** give stat boosts and act as awakening catalysts. You start with 4 passive slots.
- **Inscriptions** add an on-hit effect to every weapon, such as burn, frost, lightning arcs, poison or knockback. You start with 2 inscription slots.
- **Awakening**: if you raise a weapon to its highest level while holding its catalyst passive, it awakens. At ★5, a hero's signature weapon awakens one level early.
- **Unions**: two awakened weapons can be forged into one union weapon. Some unions are shared by every hero, such as Tribulation Bell, Samadhi Wildfire, Heaven-Splitting Halberd and Iron Tempest. Others belong to a single hero.
- **Manuals**: some arts only appear in level-up hands after you collect 3 pages of their manual.

Rerolls and banishes, which come from the skill tree and from ranks, let you redraw a hand or remove an art from the rest of the run.

## Exclusive weapons

Every hero has a signature weapon, two more exclusive weapons, one exclusive passive and two exclusive unions. The first union combines the signature weapon with the second weapon, and the second union combines it with the third weapon. Both parts must be awakened. Because both unions use the signature weapon, a run can forge only one of them.

| Hero | Second weapon | Passive | First union | Third weapon | Second union |
|---|---|---|---|---|---|
| Lin Yue | Sword Spirit | Silk Thread | Myriad Swords Homecoming | Heron's Needle | Heaven's Loom |
| Mei Lan | Crimson Ribbon | Dancer's Rhythm | Vermilion Bird Dance | Plum-Rain Parasol | Blossom Rain Waltz |
| Shen Wu | Mountain Stomp | Golden Bell Body | Pillar of the Sun | Iron Lantern | Daybreak Vanguard |
| Gu Feng | Shadow Clone | Assassin's Mark | Eclipse Assassination | Shrike's Thorns | Night of Thorns |
| Su Wanqing | Held Chord | Quiet Mind | High Mountain, Flowing Water | Dome of Silence | Hall of Echoes |
| Lu Mo | Cinnabar Circle | Never-Dry Inkstone | Encircling Sea of Ink | Writ of Judgment | Ledger of Life and Death |
| Yan Zhaoxue | Road-Opening Charge | Escort Banner | Nine Rings Open the Road | Road-Barring Guard | One Blade Holds the Pass |

**Unlock rules:**

| Art | Unlocks at |
|---|---|
| Second weapon | Hero level 3 |
| Exclusive passive | Hero level 6 |
| First union | Hero level 10 |
| Third weapon | ★2 |
| Second union | ★4 |

A locked art is never offered. A union also stays sealed until the passive that awakens one of its parts is unlocked, so a ★4 hero below level 6 cannot forge the second union yet. Saves that existed before this unlock system keep the twelve original exclusive arts of the first four heroes. Under the Vow of the Single Breath, the arts that only give a ward (Qi Shield, Road-Barring Guard, One Blade Holds the Pass) are not offered.

## Modes and modifiers

### The Ascent (endless mode)

The Ascent opens at rank 8, Summit Seeker (10,000 Renown). When a trial's master falls, a Summit panel gives you two choices:

- **Bank the trial** ends the run as a normal victory.
- **Ascend** seals the trial's reward, so it is yours whatever happens, and starts floor 1.

Each floor is a 50-second wave followed by a guardian. The guardians cycle through Gate Wardens, a Duel of Echoes (rival duelists) and a Master's Echo, which is the echo of a trial's master. Every floor raises foe health and damage, and also foe speed, spawn rate, elites and storms up to a cap. Guardians drop items, shards, Spirit Stones and sometimes a manual page.

Clearing a floor heals 25% of your health (40% from the Mist Walker rank) and adds a share of the sealed trial reward to a purse. The share starts at 55% on floor 1 and grows by 5% per floor, up to 125%. At each rest you either pick a gift (three are offered, four from the Storm Caller rank) and climb to the next floor, or descend and bank. If you descend, you keep the trial reward and the whole purse. If you fall, you keep the trial reward and half the purse (60% from the Celestial Envoy rank). Items, shards, stones and pages found are always kept. Your best floor for each trial and each hero is recorded.

### Vows

Vows are optional modifiers that make a run harder and raise its rewards. They open at rank 9, Oathbound. There are fourteen vows in four sets, such as Iron Tide (tougher foes), Thunder Sky (more storms), Empty Bowl (less or no healing), Still Pond (fewer or no Wind Steps) and Single Breath (no revives or ward). Each vow has one to three degrees, and each degree costs points. Ranks open later sets and raise the point limit from 8 up to 30.

With P vow points, defeating the master multiplies Jade and Renown by 1 + 0.04 × P and hero experience by 1 + 0.03 × P. Loot chance is multiplied by 1 + 0.02 × P whether you win or lose. Burning Incense also adds its own reward bonus. Vows only apply on trials whose master you have already defeated once; on other trials they "sleep". They stay in force during the Ascent.

## Progression between runs

- **Jade** is the main currency. You spend it on the skill tree, star upgrades and gear enhancement.
- **Hero levels**: heroes gain experience from runs. The level cap is 10 per star, so ★5 allows level 50. Each level adds 2 maximum health.
- **Stars and shards**: shards plus Jade raise a hero's star level. The costs are 10 shards + 50 Jade for ★2, 20 + 150 for ★3, 40 + 1,500 for ★4 and 80 + 4,000 for ★5. The star perks are Battle-tested (★2), the signature technique (★3), Second Wind, which is one revive per run (★4), and Awakened (★5).
- **Gear**: there are four slots (Charm, Robe, Boots, Pendant) and five rarities (Common, Fine, Rare, Epic, Legendary), plus unique items with special effects. You can enhance items up to +10 with Spirit Stones and Jade, or salvage them for Spirit Stones. The bag holds 60 items.
- **The Meridian Chart** is the skill tree: a web of permanent upgrades bought with Jade, in six branches (Blade, Wind, Fortune, Sect, Body, Spirit). It can be reset for a full refund.
- **Bounties**: three daily bounties. Each pays Jade, Spirit Stones and shards. Claiming all three gives an Epic or better item and five shards.
- **Renown ranks**: Renown from runs raises your rank, from Initiate to Mistbound Immortal (30 ranks, the last at 1,000,000 Renown). Ranks open trials, heroes, the Ascent and vow sets. They also give lasting bonuses, such as extra rerolls and banishes, more Jade, Renown and experience, a starting ward and an extra starting level, and one-time gifts of Jade, Spirit Stones, shards and items.
- **Echoes**: past 1,000,000 Renown, every further 100,000 Renown is one Echo. Each Echo pays 1,500 Jade, 150 Spirit Stones and 5 shards.

## World, sound and graphics

**Terrain and breakables.** The field is an endless grid generated anew for each run. Each trial has its own solids, such as the stone lanterns, bamboo, walls and pavilions of Bamboo Court. Solids block you and most foes, and foes slide around them. Your attacks pass over solids, but enemy missiles such as arrows are stopped by them, so solids give cover. Masters smash through whatever they walk into.

Breakable jars and crates are not solid. They break when you walk into them or your attacks hit them, and drop qi and sometimes Jade, buns, Spirit Stones or other pickups. Each trial also has a special breakable:

- fire pools in Bamboo Court and Reedmist Ferry
- Borrowed Steel (+25% damage) in Ember Pass and Jade Gate Frontier
- Clear Mind (+30% qi) in Moon Shrine
- a stunning bell in Frostbell Monastery

**Sound and music.** After the first interaction, the Sect Hall plays the ACE-Step loading theme. Each trial streams a relaxed ACE Music V1 Flash level score from `assets/music/`, ducks with a low-pass sweep into *Crimson Eclipse* during a Blood Moon (resuming where it paused afterward), and sweeps into its high-energy boss peak cut synced to the `0.9s` bronze gong when the Master arrives. Web Audio synthesises effects, result cues and fallback music if a track fails to load. Settings has a sound on/off toggle and sliders for master volume, music and effects.

**Graphics.** The game has two renderers, a 3D view built on three.js and Classic 2D, and you can switch between them in the pause menu or in Settings. The 3D view has High, Medium and Low quality, shadows, post effects, cinematic camera moments and three camera distances (Far, Near, Close). An automatic quality governor keeps the 3D view near 60 fps by lowering the render scale, anti-aliasing, post effects and shadow updates when frames run slow. It does this only while you play and never changes your saved quality choice.

## Save data

Everything is stored in the browser's `localStorage`:

| Key | Holds |
|---|---|
| `mistbound.survival.v1` | The account: currencies, heroes, gear, skill tree, bounties, ranks, vows and Ascent records |
| `mistbound.survival.v1.unreadable` | A backup copy, written only if a stored save could not be read, or when you choose **Start over** on a save this version cannot read |
| `mistbound.survival.v1.v0` | A copy of your save exactly as it was before the game first upgraded it to a newer save version (written once, never changed; see below) |
| `mistbound.gfx.v1` | Graphics settings |
| `mistbound.audio.v1` | Audio settings |
| `mistbound.saves.v1`, `mistbound.saves.undo` | The Save page's own notes and the progress kept for one Undo after a load (not part of a save file) |

The Save page also keeps the link to a save file it keeps up to date in IndexedDB (database `mistbound-saves`, store
`kv`). It is not part of a save file.

These key names never change, so every newer version of the game reads an older save. Progress can be moved between
copies, folders and browsers with the lobby's **Save** page (see below).

The account carries a save version number, `v` (the first field; `1` now, and a save without one counts as `0`). When
a newer copy of the game opens an older save, it upgrades it step by step to the current version, and before the
first step it keeps the old text once under the account key plus `.v` and the old number (for example
`mistbound.survival.v1.v0`). From this version on, an older copy of the game never writes over a save with a higher
version number than it knows: see "If the game says it is not saving" below. Copies from before this version cannot
tell, so do not open an old copy of the game after updating. The save stays plain JSON.

The game has no reset button. To start over, clear the site data for the page in your browser, or run `localStorage.removeItem('mistbound.survival.v1')` in the developer console and reload. If the Save page keeps a save file up to date, press **Stop updating the file** first, or the game offers that file's progress again after the reset.

## Keeping your progress when you update the game

Your progress is kept by your browser, not in the game folder. Whether a new copy of the game sees it depends on
the browser:

| Browser | Same folder after an update | New or moved folder |
|---|---|---|
| Edge, Chrome and other Chromium browsers (tested) | Kept | Kept: every game opened from your disk shares the same storage |
| Firefox (from its documentation, not tested) | Kept | **Starts empty**: Firefox keeps a separate store for each file location |
| Safari (not documented clearly, not tested) | Kept | May start empty |
| Any browser, game opened from a web address | Kept | Kept as long as the address stays the same |

Progress is also tied to the browser: another browser, or a private window, starts empty.

The easy ways to keep it:

1. **Update in place.** `git pull` in the same folder, or copy the new files over the old ones. A ZIP from GitHub
   holds one folder (for example `roguelikegame-main`): copy the files from *inside* that folder into your existing
   game folder and let them replace the old ones. Unpacking the ZIP next to the old copy, or into it, makes a new
   folder, and Firefox and Safari treat that as a different place.

   **If your copy has no Save page yet** (it is older than this version), this is the only way to keep your
   progress in Firefox or Safari this one time: update in place, do not unpack to a new folder. From then on the
   Save page below works too.
2. **Save to a file.** In the lobby open **Save**, press **Save to a file** before you update, then **Load from a file**
   in the new copy (or drop the file on the panel). You see what the file holds next to your progress now before
   anything is replaced, and you can undo a load.
3. **Keep a save file up to date** (Edge and Chrome). On the Save page pick a file once: the game rewrites it after
   every save. In a new copy, choose **Use an existing save file** and pick the same file: the game sees that the file
   holds more progress than the new, empty game and offers to load it. It never overwrites a save file it cannot read, and never one that holds
   more progress unless you choose to. Firefox, Safari and phone browsers cannot do this, so
   the panel is not shown there: use options 2 or 4.
4. **Save code.** The same progress as a piece of text, for phones or to send to yourself.
5. **Play from one web address.** Hosting the game at a single address (for example GitHub Pages) keeps progress
   across updates without any of the above.

A save file holds the account with its version number. A copy of the game refuses a save file made by a newer
version ("made by a newer version of the game"); parts of a file that it does not know are left out.

### If the game says it is not saving

Sometimes the game keeps playing but saves nothing, to protect your progress. A card explains why when the lobby
opens, the Courtyard shows a red **Not saving** chip for as long as it lasts, the **Save** tab shows a red **!**, and
the **Save** page shows the card again.

| Card | What happened | Your choices |
|---|---|---|
| This copy of the game is older than your save | Your progress was saved by a newer version of the game (perhaps an updated copy in another folder or tab). Saving here could lose what the newer version added. The numbers this copy shows may be lower than your real progress; nothing is lost. | **Save to a file** keeps the save exactly as it is stored. **Play without saving** lets you play on; nothing is kept. Update the game to keep playing with your progress. |
| Your progress could not be read | The save is readable text, but this version of the game failed to read it (a fault in the game). Nothing was changed. | **Save to a file**, or **Start over**: your save is first kept aside (`mistbound.survival.v1.unreadable`, which every save file includes), then the game starts fresh. |
| Progress changed in another tab | The game is open twice, and the other tab saved. Saving here would undo that. The card shows both side by side. | **Reload: use the latest progress** carries on from the other tab's progress (what was played in this tab since is dropped). **Keep this tab's progress** saves this tab over it, unless the other tab is a newer version of the game: then this copy shows the card above instead. **Save to a file** keeps this tab's progress in a file. |

Loading a save file (made by this version or an older one) from the Save page works while the game is not saving,
as your own choice, and once it is loaded the game saves normally again.

## Code layout

The scripts are loaded in order by `index.html` as classic scripts. They all share one global scope, so most files prefix their top-level names with a short name of their own (for example `art` in arts.js, `rank` in ranks.js, `ter` in terrain.js, `vow` in vows.js, `asc` in ascent.js, `snd` in sound.js, `mus` in music.js and `r3` in the 3D files). The older core files (data.js, meta.js, game.js) use plain names such as `heroes`, `stages` and `account`. Files talk to each other through a small event bus (`gameOn` / `gameEmit`), shared run multipliers (`runTune`) and extension lists for the lobby and HUD (`hallExt`, `hudExt`).

The page is `index.html` in the top folder. The scripts are under `src/`, in folders by what they do, and the styles under `styles/`. File names are unique, so a file is found by its name.

| Folder | Contents |
|---|---|
| `index.html` | The page: it loads the styles and then the scripts, in order |
| `styles/` | `style.css` (lobby and shared parts), `hud.css` (in-run HUD and overlays), `w8.css` (ranks, terrain, Vows, the Ascent, sound), `saves.css` (the Save page) |
| `vendor/` | three.js and its model loader, vendored |
| `assets/` | Models of heroes, foes and masters, the soundtrack, the icon and the logo |
| `src/shared/` | What everything else relies on: `data.js` (heroes, trials, ranks, stats, gear tables, bounties) and `land.js` (the play area and the 2D canvas) |
| `src/fight/` | `game.js` (the run: input, foes, masters, events, hazards, rewards, Classic 2D drawing), `terrain.js` (terrain and breakables), `vows.js`, `ascent.js`, `autododge.js` (a developer tool) |
| `src/weapons/` | `arts.js` (weapons, passives, inscriptions, awakenings, unions and unlock rules), `artsx0.js` to `artsx4.js` (each hero's exclusive arsenal) |
| `src/account/` | `meta.js` (account, saving, hero levels and stars, gear, bounties), `tree.js` (the Meridian Chart), `ranks.js` (Renown ranks and Echoes), `saves.js` (the Save page: save to / load from a file, a linked save file, save codes), `cloud.js` (sign-in and cloud saves) |
| `src/screens/` | `hud.js` (in-run HUD and overlays), `hall.js` (the Sect Hall lobby and its pages), `figures.js` (portraits and the Classic 2D figures), `peaks.js` (the lobby backdrop) |
| `src/sound/` | `sound.js` (sound effects), `music.js` (ACE soundtrack and procedural fallback) |
| `src/view3d/` | The 3D renderer, `r3*.js`: core and quality governor, shared model parts, camera, post effects and the lobby view, with the folders `world/` (stages, sky, weather, terrain models), `heroes/`, `foes/`, `masters/` and `effects/` (shots, zones, attack effects, danger warnings) |

