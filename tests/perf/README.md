# Timing tools (not part of `node tests/all.cjs`)

These measure frame times in a headless browser. Their numbers depend on the display (its refresh rate), the
graphics card and how busy the computer is. Run them on a quiet PC, with nothing else heavy running, and compare
only with numbers taken on the same machine. A result from another computer is not a fault.

They use the same setup as the suites: `tests/lib/paths.cjs` finds the game, `tests/lib/browser.cjs` starts the
browser (env `TEST_BROWSER`, `GAME_DIR`).

| Tool | What it measures | Run | Takes |
|---|---|---|---|
| `pace.cjs` | The frame-rate limiter: a mocked clock (`unit`), real timing per cap (`real`), the Auto cap (`auto`), a fight, and pause / level-up / a blocked main thread (`flow`). Ends with `ALL PACE CHECKS PASSED` or the failures. | `node tests/perf/pace.cjs [unit real auto fight flow]`; env `SECS` = seconds per cap in `real` (default 5) | about 5 min |
| `gate.cjs` | The frame-time gate: runs `stress.cjs` over the 12 worst scenes (220 foes, masters, 1080p and 1440p) and prints one line per scene. `gate-b.json` is a recorded result to compare with. | `node tests/perf/gate.cjs [result.json]` | about 4.5 min |
| `stress.cjs` | One stress scene measured in real time, JSON on stdout. Used by `gate.cjs`; `--help` lists the options. | `node tests/perf/stress.cjs --foes 220 --maxed --seconds 10` | seconds |
| `hitch.cjs` | Long frames (stalls) around a level-up panel, a pick and pause, from the browser's long-animation-frame records. Env `UD=<folder>` uses a kept browser profile; `NOWARM=1` skips the game's warm-up. | `node tests/perf/hitch.cjs [WxH] [foes] [3d\|2d]` (default 1920x1080 120 3d) | about 25 s |

Times are measured once on the owner's PC. `pace.cjs` prints its failures but exits with 0 either way; read its last line. In `gate.cjs` the master (boss) scenes show NOT-OK state=over when the master dies inside the window; the recorded `gate-b.json` shows the same.
