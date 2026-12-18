# The inventory of the JavaScript game

Eleven documents that together describe everything the JavaScript game does, written as a checklist for the port
to Godot. The list of parts is in [docs/README.md](../../README.md). Each was written by one reader agent that read
its files in full; none of them changed the game.

## How complete it is (measured 17 December 2026)

`node tools/inventory-cover.cjs . docs/port/inventory` lists every top-level name (function, constant, variable)
declared in each game script and reports the ones that no inventory document mentions. A name being mentioned does
not prove it is described correctly, but a name that is missing was certainly skipped.

| Files | Top-level names | Not mentioned |
|---|---|---|
| Rules: arts.js, artsx0–4.js, ascent.js, data.js, land.js, meta.js, ranks.js, terrain.js, tree.js, vows.js | 664 | 0 |
| game.js | 200 | 4 (the list of movement keys, and three line patterns of the dropped 2D view) |
| saves.js | 79 | 11 (nine storage-key constants, listed in CLAUDE.md, and two small helpers) |
| hud.js, hall.js (screens) | 227 | 95 |
| sound.js, music.js | 144 | 93 |
| figures.js, peaks.js (2D drawing) | 18 | 6 |
| The 3D view, `r3*.js` | 1578 | 1449 |

So the rules are covered name by name. The screens, the sound and the 3D view are described by what the player
sees and hears, not function by function, which is what the port needs from them: the Godot version gets its own
view, and the 2D view is dropped.

## What the inventory is not

**It is not the source of the content tables.** A second check looked for every `id:` and `name:` in the rule
files. Of the 284 found, 3 ids and 90 display names are not in the inventory (gear names, vow names, master names
and so on). Names, descriptions and numbers must reach Godot by a script that exports the tables from the running
JavaScript game, never by retyping from these documents.
