# Save tests

The project rule: **every older save must load in every newer version**, and `tests/saves/` keeps a fixture of every
version to prove it. The plan these tests come from is `docs/saves/plan.md`.

## The two suites

| Command (from `tests/saves/`) | What it checks | Needs | Last line when it passes |
|---|---|---|---|
| `node ver.cjs` | Save versions and upgrade steps: every old fixture loads to its gold file, the version rules, the hold on a newer save, a cleaner that throws, a save changed in another tab, the copy kept before an upgrade, append-only order of everything saved by position or id. Node only, no browser. | Node | `checks: 467 passed, 0 failed` then `ALL VERSION CHECKS PASSED` |
| `node test.cjs [--shots]` | The Save page in a real headless browser: export, import, linked file, undo, a newer save, two tabs, phone layout, and old builds of the game making a save that then loads in today's game (`old.cjs`). `--shots` writes screenshots to `tests/out/saves/`. | `playwright-core` and Edge or Chrome, started by `tests/lib/browser.cjs` | `ALL SAVE CHECKS PASSED` (95 checks) |

Both read the game from the folder `tests/lib/paths.cjs` finds (set `GAME_DIR` to test another copy).
`VER_META=<file> node ver.cjs` tests another `meta.js` against the same fixtures.

## The files

**`fix/`: the fixtures. The save and gold files are frozen**: never edit, remake or delete them. Their SHA-256 sums are
in `fix/order.json` and `ver.cjs` fails if one changes.

| File | What it is |
|---|---|
| `old-v1.json` | A save from build v1 (the first one: Jade, 4 ranks, best, fame, wins). Made in that build through its own `end()` and shop buttons. Save version 0 (no `v`). |
| `old-v2.json`, `old-v3pre.json`, `old-v3final.json`, `old-v4pre.json`, `old-v5pre.json` | Saves from the builds with those names, each made in that build with its own functions (Jade, fame, hero levels and stars, a recruit, items, gear, Meridian nodes). All save version 0. |
| `old-v5pre-play.json` | A v5pre save played through that build's code, with all 7 heroes different, so a hero swapped while upgrading is caught. |
| `now.json` | A rich save written by today's build before version numbers existed (5 runs banked, vows, 20 items, 9 Meridian nodes, a bounty, Renown). |
| `empty.json` | The first save a first visit writes. |
| `future.json` | A save "from a newer version" (`v:99`, an unknown key, a 6th star, an 8th hero, a `ring` item, a 7th stage). Made from `now.json` by `fix/future.cjs`; every change is listed in that file. The game must play it and write nothing. |
| `v1-distinct.json` | A `v:1` save with 8 different heroes, peril `[1..6]` and three unknown fields, to catch swaps and dropped fields. Hand-made from `gold-now.json`. |
| `gold-<name>.json` | What `metaRestore` made of `<name>.json` in a full game page **before version numbers existed** (commit 98ccdd5). The new code must give exactly this, plus `v:1` and, for the old builds, the 12 kept arts. |
| `gold-vm-<name>.json` | The same, from `data.js`, `tree.js` and `meta.js` alone in a Node vm (no feature cleaners). |
| `today-future.json` | What the code before version numbers did to `future.json` (it lost 9 fields). A record, not checked; `capture.cjs` rewrites it. |
| `order.json` | Append-only record of everything saved by position (heroes, stages, realms, steps...) or by id (slots, arts, vows...), plus the frozen-file sums. Change it only with `node ver.cjs --add-order`. |
| `meta-before-v1.js` | `meta.js` as it was before version numbers (byte-identical to commit 98ccdd5). `ver.cjs` runs it to show what the old code does with a newer save. |
| `capture.cjs` | Writes the gold files from a build: `node fix/capture.cjs [--game DIR] [--out DIR] [--force]`. Never overwrites a gold file without `--force`; prints SAME or the differences. |
| `make.cjs` | How `old-v1`, `old-v3pre`, `now` and `empty` were made. Writes to `tests/out/saves/make/` unless told otherwise. Kept as a record; its output is never copied over the frozen files. |
| `future.cjs` | How `future.json` was made. Running it rewrites `future.json`; do not, unless `ver.cjs` still passes the frozen-sum check afterwards (it will not if anything changed). |

**`builds/`: old builds of the game, as they shipped** (v1, v2, v3pre, v3final, v4pre, v5pre; about 5 MB, most of it
three.min.js, which git stores once because it is identical to the game's own copy). `old.cjs` opens v2, v3final,
v4pre and v5pre in a headless page, makes progress with each build's own functions, and checks that today's game
loads that save without losing anything. `make.cjs` also uses v1 and v3pre. They are test data: never edit them.

## When the save version goes up (`metaV` in meta.js from N to N+1)

Do all of this in **one commit**, together with the code change. Example for N = 1.

1. **Before touching meta.js**, keep the build that still has `metaV = N`:
   `mkdir -p tests/saves/builds/metaV1 && git archive HEAD | tar -x -C tests/saves/builds/metaV1` (from the
   repository root; read-only for git, it copies the committed files).
   After the move to `js-game/`, archive that folder instead: `git archive HEAD:js-game | tar -x -C ...`.
   Delete anything in it that is not part of the game (tests, docs, the Godot project) so only the game remains.
2. **Make a save with that build**, by playing it or through its own functions, the way `old.cjs` `makeOld` and
   `fix/make.cjs` do. Never type a fixture by hand. Store the raw text exactly as the game wrote it as
   `fix/old-metaV1.json`. (Use the `old-metaV<N>` names: `old-v1` ... `old-v5pre` are already taken by builds that
   predate version numbers.) Make it rich: several heroes that differ, items, gear, vows, peril on several stages.
3. **Capture its gold on that same build**: add `'old-metaV1'` to `NAMES` in `fix/capture.cjs`, then
   `node fix/capture.cjs --game tests/saves/builds/metaV1`. It writes `gold-old-metaV1.json` and
   `gold-vm-old-metaV1.json` and prints SAME for every existing gold file. It must end with `CAPTURE DONE`.
4. **Now change meta.js**: append the new step to `metaSteps` (never edit an existing step) and raise `metaV`.
5. **Teach ver.cjs the new fixture**: add `'old-metaV1'` to `OLD`, and in `expect()` say what the new step turns each
   gold into (today it adds `v:1` and the 12 kept arts; after the change every gold also gets step N's change and the
   new `v`).
6. **Add the build to `old.cjs`**: append `'metaV1'` to `builds`, so the browser test also plays it and loads its
   save into the new game.
7. **Record the new frozen files and the new step**: `node ver.cjs --add-order`. It only appends; it refuses a
   reorder or removal.
8. **Run both suites** and paste the last lines: `node ver.cjs` and `node test.cjs`. The check counts go up; nothing
   may fail and no existing check may be removed.

Content added without a version change (a new hero, stage, item, vow...) needs only step 7: `node ver.cjs --add-order`.
Heroes, stages and ranks are stored by position, so they may only be added at the end.
