# Godot trial: how the tools work on this PC (checked by the lead on 17 December 2026)

Everything below was run by the lead and worked. Use it as given; if something here is wrong, say so in your report.

## What is installed

- Godot **4.8 stable** (official build `4.8.stable.official.6b1d9928d`), downloaded with the owner's approval from the
  official GitHub release and checked against its SHA-512 list.
- Program for the command line: `C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe`
  (the file without `_console` is the same program without console output; do not start it: it opens the editor window).
- It runs in "self-contained" mode (`engine/._sc_`): its settings and the export templates are in
  `C:/Users/Daniel Tian/godot/engine/editor_data/`. Export templates present: **web** (all variants), **Windows x86_64**,
  **Linux x86_64**. No Android, iOS or macOS templates.
- NOT installed: any add-on (no GUT, no gdUnit, no netfox, no Nakama client), any font, Blender. **Download nothing.**
  If the work needs a download, stop that part and write down exactly what is needed and why.
- C# is not available (and C# projects cannot be exported to the web): GDScript only, statically typed.

## No windows on the owner's screen

The owner is using this computer. Nothing you run may open a window.
- Scripts, tests, imports and exports: always pass `--headless`.
- Pictures: `--headless` draws nothing (dummy renderer), so pictures come from the **web export opened in headless
  Edge** with `tools/webrun.cjs` (below). That is also the build players would get.
- Never start the editor without `--headless`, never run an exported `.exe` without `--headless`.

## Recipes

`G="C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe"`

- Version: `"$G" --version`
- Run one script without a scene (the script `extends SceneTree`, does its work in `_init()` and calls `quit()`):
  `"$G" --headless --path <project folder> --script res://tools/thing.gd`
  A script error does NOT always give a non-zero exit code: print a final line such as `ALL ... PASSED` and check for it.
- Import a project's files after adding or changing assets (creates `.godot/`): `"$G" --headless --path <project> --import`
- Run the main scene for N frames without a window: `"$G" --headless --path <project> --quit-after 300`
- Export (needs `export_presets.cfg` in the project; a working one written by hand is in `smoke/`):
  `"$G" --headless --path <project> --export-release "Web" <out folder>/index.html`
  `"$G" --headless --path <project> --export-release "Windows" <out folder>/game.exe`
  Put export output OUTSIDE the project folder, or in a folder that holds an empty file named `.gdignore`; otherwise
  Godot imports the exported files into the project.
  For console output from an exported Windows build set `debug/export_console_wrapper=2` in the preset and run
  `game.console.exe --headless`.
- Web build in headless Edge (no window), with console lines, download sizes (raw, gzip, brotli) and a screenshot:
  `node C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/godot/trial/tools/webrun.cjs <folder with index.html> [seconds] [shot.png] [width] [height]`
  Env: `WEBRUN_UNTIL="text"` stops when a console line contains the text; `WEBRUN_EVAL="js"` evaluates in the page at
  the end; `WEBRUN_URLQUERY="?x=1"`. A Godot web build cannot be opened from file://: it must be served, which this
  tool does on 127.0.0.1 with a free port and stops again. Copy and change the tool in your own folder if you need more
  (input events, several screenshots, frame timing): Playwright is at
  `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/node_modules/playwright-core`, Edge at
  `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`, always `headless: true`.
- `print()` in GDScript arrives as a console line in the web build: that is the simplest way to get numbers out.

## First numbers (lead's smoke project in `smoke/`: one cube, one label)

- Web export of an almost empty project: `index.wasm` 30.5 MB raw, 9.2 MB gzip, 7.4 MB brotli; everything together
  7.44 MB brotli. Cold start in headless Edge: first engine line after 0.8 s, the scene's `_ready` after about 4.4 s.
  (Today's JavaScript game: about 0.95 MB and about 0.4 s to the first lobby frame.)
- A loop of one million `s += sqrt(float(i))` in typed GDScript: 144 ms in the editor program (native, headless),
  73 ms in the web release build. This is a toy loop, not the fight.
- Renderer in the web build: "OpenGL ES 3.0 (WebGL 2.0) - Compatibility", single-threaded, no GDExtension support.

## Files written by hand, no editor

`smoke/project.godot`, `smoke/main.tscn`, `smoke/main.gd`, `smoke/export_presets.cfg` were typed by hand and import,
run and export cleanly. Scene files (`.tscn`) are text. Godot writes `.uid` files next to scripts and `.import` files
next to assets when it imports: leave them alone, and never invent a `uid://` value by hand (refer to files by their
`res://` path instead).
