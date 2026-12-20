# The port's table exporter

`tools/port/export.cjs` copies the JavaScript game's tables out of the loaded game into data files for the Godot
project. It also takes a fingerprint of every function of the rule files, so a later change to the JavaScript game
gets noticed. Plan: `docs/port/blueprint.md`, section 5. What was measured when it was built: `godot/status/H2.md`.

```
node tools/port/export.cjs            write godot/data/content/ and godot/core/content/content_ids.gd (about 16 s)
node tools/port/export.cjs --check    write nothing; say whether the committed files are what the game gives today
```

The last line says how it went. The exit code is 0 only for the first two lines below.

| Last line | Meaning |
|---|---|
| `EXPORT WRITTEN, 0 unclassified` | the files were written |
| `EXPORT CURRENT, 0 unclassified` | `--check`: the committed files are what the game gives |
| `EXPORT STALE, 0 unclassified` | `--check`: the game has changed since the export. The lines `STALE:` say what. Run the export and commit what it writes |
| `EXPORT FAILED, N unclassified` | a person has to decide something first. The lines `PROBLEM:` say what, and the unsorted names are listed above them |
| `EXPORT FAILED, the tool stopped: ...` | the tool itself broke, or the page loads a script nobody has sorted (`tests/lib/rules-vm.cjs`, `KINDS`) |

Every run of `node tests/godot/run.cjs` starts with `--check` and fails unless it ends with `EXPORT CURRENT`.
`node tests/port/export-selftest.cjs` proves the tool fails when it must and passes when it must. It runs 47 cases on
copies in a temporary folder, about 16 s, and `node tests/godot/run.cjs --selftest` runs it too.

Options for tests of the tool: `--game DIR` reads another copy of the game, `--out DIR` writes to `DIR` in place of
`godot/`, `--classes FILE` reads another class file, and `--no-fights` skips the trial fights (a check refuses an
export written that way).

## Who runs it
The integrator, on the branch `port`, after every merge of `main` that touched a rule file, and any agent whose
milestone needs a new table. Only the integrator commits the files it writes (`docs/port/blueprint.md`, section 3).
Nobody edits them by hand: a check notices.

The export refuses to write while a rule file has changes that are not committed, because the manifest names the
commit it was made from.

## How it reads the game
`tests/lib/rules-vm.cjs` loads the 16 rule files in a Node `vm`, in the order `index.html` gives. Each file is found
by its name, flat or sorted into folders. The page, the 3D view and the sound are stand-ins. Then the page's load
event runs, as it does for a player: arts.js adds four listeners there. Randomness is seeded and the clock is
fixed. A rule file that draws a random number while loading fails the export, because a table could then differ
from one load to the next.

## The class of every name: `export-classes.json`
Every top-level name the rule files declare is sorted into exactly one class:

| Class | What it is | What the export does |
|---|---|---|
| `table` | content: heroes, weapons, foes, stages, events, ranks, tuning numbers | writes it out; a number or text goes to `consts.json` |
| `function` | rule code | takes its fingerprint |
| `state` | what changes while the game is played: the hero, the foes, the run | nothing (functions inside are counted, not fingerprinted) |
| `view-only` | drawing, 3D, sound | takes its fingerprint |
| `page` | menus, text for the screen, the page itself | takes its fingerprint |
| `ignored` | needs a reason under `"why"` | takes its fingerprint if it is a function |

A name that is new or unsorted fails the export. A sorted name that the game no longer has fails it too, and so
does a name filed under the wrong file or sorted as a table while it is a function. **To sort a new name**, add it
to the list of its class under its file. Decide by reading the code: does the fight or the account read it (table
or function), does it change during a run (state), or does only the screen use it (view-only or page)? Then run
the export.

The other keys of the class file:
- `fields`: the class of functions inside tables and handed to the page, by path (`*` is any one step). Without an
  entry, a function inside a table is rule code (`function`). Example: `"evDefs.*.draw": "view-only"`.
- `handed`: the class of what the rules hand to the page (`hallActs.<key>`, `hudActions.<key>`, the listeners they
  add, `hallExt`, `hudExt`).
- `closures`: functions exported as their text too (`"text"`). These are the talent and rank effects, which the
  Godot account maps through the hand-written `godot/account/fx_map.json` (milestone M2). Once that file exists, a
  text it does not know fails the export.
- `probe`: functions read as steps on the hero (`"ops"`, see below). These are the shrine blessings.
- `ids`: the tables that get integer constants in `content_ids.gd`, with their prefixes.
- `why`: the reason for each ignored name.

A pattern under `fields`, `closures` or `probe` that matches no function fails the export. It would otherwise stop
deciding anything without anyone noticing.

## What it writes
```
godot/data/content/<table>.json    one file per table (75)
godot/data/content/consts.json     the tables that are a single number, text or true/false (33)
godot/data/content/js_functions.json   the fingerprint of every function
godot/data/content/manifest.json   where the export came from
godot/core/content/content_ids.gd  integer constants: the position of a row in its table
```

**A table file.** The first line is the head and the rows follow, one per line, so a change shows as a changed
line in a diff:
```
{"schema":1,"name":"evBoons","from":"game.js","kind":"list","order":["tiger","crane",...,"phoenix"],"rows":[
{"id":"tiger","name":"Tiger Spirit","glyph":"虎","color":"#ff9a5a","desc":"+15% damage for the rest of the run","apply":{"$fn":"evBoons.tiger.apply","src":"77b9adde","ops":[["mul","dmgMul",1.15]]}},
...
]}
```
- `kind`: `list` (an array), `map` (an object: `order` is its keys, in order), `set` or `pairs` (a JavaScript Set or
  Map: rows without names).
- `order`: the names of the rows. In a list whose every row has its own text `id`, those ids; otherwise `[]`.
- `props`: a list that also has named properties, as `[name, value]` pairs.
- `shared`: objects of this table that an earlier table also holds, as `[path here, path there]`. In JavaScript
  they are one object; the data file holds a full copy. Today: `uniqueList` (8 rows of `uniques`) and `treeNodes`
  (78 `stats` of `treeContent`). The rules find them by id, so the copy does no harm, but a loader can link them.
- Paths name a row of a list by its id where it has one (`evBoons.tiger.apply`), else by its position.

Special values. A key starting with `$` never comes from the game: the export refuses such a key.

| Written | Meaning |
|---|---|
| `{"$fn":"<path>","src":"<sha8>"}` | a function; `src` is its fingerprint. `"text"` and `"ops"` are added for `closures` and `probe` |
| `{"$num":"Infinity"}`, `"-Infinity"`, `"NaN"`, `"-0"` | numbers JSON cannot write |
| `{"$set":[...]}`, `{"$map":[[key, value], ...]}` | a Set or a Map inside a row |
| `{"$array":[...],"$props":[[name, value], ...]}` | a list with named properties inside a row |

Numbers are written by `JSON.stringify` and read back exactly by `godot/core/js/js_json.gd` (milestone H1). Read
these files only with that reader, never with Godot's own JSON functions, which change numbers.

**`ops`, the steps of a shrine blessing.** The export runs the function five times on a stand-in hero with different
numbers in every field. It accepts a reading only when one reading explains all five runs:
`["mul", f, k]` is f = f × k, `["mulOr1", f, k]` is f = (f or 1) × k, `["add", f, k]` is f = f + k, `["set", f, v]`
is f = v, and `["copy", f, g]` is f = g. A blessing that does anything else fails the export: someone has to
decide how the port handles it.

**`js_functions.json`.** One row per function:
`{"id":"artKits.sword","file":"arts.js","class":"function","src":"e8a0229e","len":688}`. The rows cover the
top-level functions first, then those inside tables, then those handed to the page. `src` is the first 8 hex
digits of the SHA-256 of the function's text, with CRLF read as LF. `same` names the id under which the very same
function was met first. Every ported GDScript function carries `## js: <id> @<sha8>` (convention 17), so a changed
fingerprint finds the Godot code that has to follow.

**`manifest.json`.**
- `base`: the newest commit that changed a rule file. It is `null` when the game folder has no git history, as in a
  copy or a shallow checkout, and `--check` then says it did not compare it.
- `order`: the rule files in loading order.
- `game`: the SHA-256 of each rule file. `files`: that of each written file. `content_ids`: that of the constants.
- `trials`: the trial fights the export was written with.
- `count`: how many names fell into each class, and how many functions were fingerprinted.

**`content_ids.gd`.** `const ART_SWORD: int = 0` and so on, plus `const N_ART: int = 53`, the number of rows. Whole
numbers only. A number with a fraction is never generated into a script, because Godot reads some long decimal
literals a bit off.
**These numbers are positions in today's export.** They change when the JavaScript game puts a new row in the
middle of a table. Use them inside a running program only. A save, a recording or a message to a server stores the
text id (`"sword"`).

## Trial fights
Writing the export also plays one full fight of 600 s per hero, the fight of `tests/parity/rec.cjs`: a fresh
account, the bot that runs from the foes, the first card of every deal. After each fight the game is read again.
Every table must be byte for byte what it was at loading, and every function must be the one it was. If a table
changes while the game is played, it is state, and the class file is wrong. If a rule puts another function in a
function's place, the port has to handle that by hand. Today: 7 fights, 2,930 kills and 57 cards, with nothing
changed. A check does not replay the fights, because the manifest names the rule files they were played with.

## Limits
- Two tables hold numbers that V8 computes while the game loads: `terTypes` (`r` = `Math.hypot`, terrain.js:27) and
  `treeNodes` (positions from `Math.cos` and `Math.sin`, rounded, tree.js:142). The export stores V8's result and
  Godot reads it; it never recomputes it. Only Node 24.11.1 was measured. If another Node version ever gave a
  different last bit, `--check` would report those tables as changed.
- The fingerprint covers a function's own text. Three listeners that arts.js adds on loading use a helper `live`
  defined in the load listener around them (`listeners.arts.load.0`), and that listener's fingerprint covers it.
  V8's list of scopes shows that every other one of the 1,106 functions uses only top-level names.
- Rule code that calls something of the view or the page (14 rule functions, found by a text search) is listed in
  `godot/status/H2.md`.
