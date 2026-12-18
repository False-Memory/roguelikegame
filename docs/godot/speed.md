# Fight speed in Godot: what is measured so far (17 Dec 2026)

**Typed GDScript ran the same fight code about 24 times slower than JavaScript.** This is the main open problem of
the port. It is being measured further; this page is updated as numbers arrive.

## The test

One reduced fight, written line for line the same in JavaScript and in typed GDScript: 220 foes that chase the
nearest hero and push each other apart through a grid, about 45 shots tested against foes, hits, kills and respawns,
400 effects ageing, 380 drops with a magnet and pick-up, experience and levels. It uses its own seeded random
numbers and only + − × ÷ and square root, so both languages can give the same state. They do: the state hashes
match (dc0e2515 with one hero, 83f5cdbe with four).

## Time per fight step (measured, one round, on an i7-13700KF)

| Where | 1 hero | 4 heroes |
|---|---|---|
| JavaScript in Node | 0.10 ms | 0.19–0.22 ms |
| JavaScript in headless Edge | 0.10 ms | 0.21 ms |
| GDScript, packed arrays, typed, Windows release build | 2.46 ms | 6.15 ms |
| GDScript, packed arrays, typed, editor program | 3.19 ms | 7.45 ms |
| GDScript, packed arrays, untyped, Windows release build | 4.60 ms | 12.8 ms |
| GDScript, one object per foe, typed, Windows release build | 9.70 ms | 29.8 ms |
| GDScript in the web build | not measured yet | not measured yet |

## What it means

- Today's real fight takes about 0.36 ms per step in the browser in its worst scene (220 foes, a late build, a
  master). This reduced fight takes 0.10 ms, so the real one is about 3.5 times heavier.
- A line-for-line translation therefore projects to roughly 8–9 ms per step in a Windows build (an estimate), on
  one of the fastest desktop processors sold. The pass mark set before the trial was 3 ms.
- A frame at 60 per second is 16.7 ms and also has to draw the picture.

## Ways out being measured

1. **Let Godot's built-in 2D physics handle the crowd** (keeping foes apart, shot hits, pick-ups). That code is
   compiled and also runs in the web build. The fight could then be compared with today's game only statistically,
   not step by step.
2. **A small compiled module for the hot loops.** A C++ compiler is already on the owner's PC, so this works for
   Windows today. A web build would need the Emscripten SDK and a Linux server a Linux compiler; neither is
   installed.
3. **Hand-optimised GDScript.** A first attempt did not help (2.87 ms against 2.46 ms).

## Other measured facts from the trial

- The web build is about 7.5 MB to download (today's game: about 1 MB) and reaches its first scene in about 4 s
  (today: about 0.4 s). In the trial skeleton the first drawn frame was followed by a 6–7 s stall while shaders
  compiled.
- Godot's built-in `sin`, `cos` and `atan2` give different last bits in the Windows build and the web build. Square
  root and + − × ÷ match. The fight needs its own trigonometry: see [trial-foes.md](trial-foes.md).
- Saves carry over exactly, but only with a hand-written JSON reader and writer: see [trial-saves.md](trial-saves.md).
