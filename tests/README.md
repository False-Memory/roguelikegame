# Tests of the JavaScript game

The game is *Sworn to the End* (formerly *Mistbound*; code and storage keys still say Mistbound). These tests
drive the real game in a headless browser (no window appears) or load its files in Node.

## What you need

- Node.js 18 or newer (measured with 24).
- One installed Chromium-based browser: Microsoft Edge (the default on Windows) or Google Chrome (the default
  elsewhere). See `TEST_BROWSER` below.
- Once, inside `tests/`: `npm install` (installs `playwright-core`, the only dependency; it downloads no browser).

## Running

```
node tests/all.cjs              # every suite, one line each; ends with ALL SUITES PASSED or N SUITES FAILED
node tests/all.cjs terrain      # only the suites whose name contains "terrain"
node tests/suites/vows/test.cjs # one suite directly
```

`all.cjs` exits with 1 when a suite fails. A suite passes when it exits with 0, prints its pass line and prints no
`FAIL` line. Everything takes about 17 minutes on the owner's PC (measured once); fullcheck (5 min) and weapons3d (6 min) are the long ones, the rest take under 2 minutes each.

## The suites

| Name | Script | What it covers |
|---|---|---|
| progression | `suites/progression/selftest.cjs` | Account, skill tree and gear rules (data.js, tree.js, meta.js) in Node, no browser |
| arsenal | `suites/arsenal/test.cjs` | Every weapon, passive and union of arts.js in Node with stubs: damage, awakening, unions, summaries |
| golden | `parity/check.cjs` | The 42 recorded fights of `parity/golden/` are played again in Node and must come out the same, byte for byte. Red after a change to the rules; if the change is meant, `node tests/parity/check.cjs --record` and commit the files |
| hud | `suites/hud/test.cjs real` | The in-run HUD (hud.js with the real CSS) at desktop, phone and landscape sizes |
| flows | `suites/flows/flows.cjs` | The real game through clicks and keys: old save, lobby, recruit, armory, run, pause, results |
| quick3d | `suites/quick3d/quick.cjs` | A short 3D run starts, draws and raises no error |
| settings | `suites/settings/settings.cjs` | Settings rows: a choice, a toggle and a slider in the lobby dialog; the "Frame rate" row in the lobby dialog and the pause menu (it is drawn again when the measured display rate changes, a button sets the rate it shows wherever that rate is in the list now, a rate that is no longer offered sets nothing). The measured display rate near 48 and 72 Hz. What the automatic quality level changes: the wait at the start of a run, the detail of attack effects |
| ranks | `suites/ranks/test.cjs` | Renown ranks: thresholds, perks, one-time gifts, Echoes, results |
| vows | `suites/vows/test.cjs` | Vows (run modifiers): old saves, locks, tuning, rewards |
| ascent | `suites/ascent/asc-fix.cjs` | The endless Ascent: floors, gifts, purse, descend and fall |
| unlock | `suites/unlock/unlock.cjs` | Weapon unlock gating, old saves, late-registered arts, results news |
| saves | `saves/test.cjs` | Save page and storage (described in `saves/`) |
| ver | `saves/ver.cjs` | Save versions and upgrade steps on every old fixture (described in `saves/`) |
| terrain-breaks | `suites/terrain/breaks.cjs` | Breakable objects: breaking, drops, buffs, events |
| terrain-bots | `suites/terrain/bots.cjs` | Terrain with bots: seeded layout, walk anywhere, dash tunnelling, foes reach the hero, arrows blocked, survival with and without terrain |
| sound | `suites/sound/audio.cjs` | A real run with sound (220 foes, maxed build, 20 s recorded), sound settings kept, runs with no audio device |
| music | `suites/music/flow.cjs` | A session lobby, run, master, victory, results, lobby: the music follows each phase |
| fullcheck | `suites/fullcheck/fullcheck.cjs` | 3D view over stages x heroes, events, masters, maxed builds, 3D/2D switch, memory |
| weapons3d | `suites/fullcheck/weapons.cjs` | Every weapon drawn in 3D without errors or double drawing; contact sheets |
| smoke | `suites/smoke/smoke.cjs` | In 3D and Classic 2D: old save, every lobby page, skill tree, runs for every hero, every art, unions, phone layout |

The save tests (`saves/`) and the comparison with the Godot port (`parity/`, `sim/`) are described in their own
folders. Frame-time tools that depend on the PC are in `perf/` and are not run by `all.cjs`.

## On a pull request

`.github/workflows/checks.yml` runs the part that needs no browser on every pull request: the game scripts parse,
`golden`, `progression`, `arsenal` and `ver`. It takes a few minutes, publishes nothing and does not hold up the
deploy. The suites that need a browser are still run by hand with `node tests/all.cjs` before a push to `main`.

## Where things go

Everything a test writes (logs `all-<name>.log`, screenshots, reports) goes under `tests/out/`, which is not
committed. Nothing in it is needed; delete it at will.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `GAME_DIR` | the repository root | The folder with `index.html`. Its scripts are found by name under `src/` and its styles under `styles/`, or loose in the folder for an older copy of the game |
| `TEST_OUT` | `tests/out` | Where tests write their output |
| `TEST_BROWSER` | Edge on Windows, Chrome elsewhere | `chrome`, `msedge`, `chromium` (playwright's own, needs `npx playwright install chromium`) or a path to a browser program |

`tests/lib/paths.cjs` is the only file that knows where the game is; `tests/lib/browser.cjs` starts the browser.
