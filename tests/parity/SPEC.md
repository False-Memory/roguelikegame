# Mistbound parity yardstick: bot, run set-up and file format (mistbound-parity/1)

Any implementation of the fight (today's JavaScript, a several-hero JavaScript fight, a Godot port) writes
the same files from the same set-up. `read.cjs` and `accept.cjs` read them.

## 0. Run set-up
- Fresh account: hero level 1, 1 star, no gear, no skill tree, no rank, no vows, Tribulation (peril) 0, not Ascent.
  Every hero is allowed (the unlock check is skipped). Stage = the trial index (0 Bamboo Court, 1 Ember Pass).
- Fixed step: `tick(1/60)` 60 times per game second. No pause, no focus loss.
- View size for the rules: W = 1280, H = 720 (scale 1). Used by spawning and the talisman.
- Date fixed at 2026-12-17 12:00 UTC (only daily bounties read it).
- Randomness: one stream, mulberry32 seeded with the seed (a 32-bit unsigned integer), used by the rules only:
  ```
  a = (a + 0x6D2B79F5) mod 2^32
  t = imul32(a ^ (a >>> 15), 1 | a)
  t = (t + imul32(t ^ (t >>> 7), 61 | t)) ^ t        (all 32-bit wrap-around)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  ```
  Every place where the game calls `Math.random()` draws the next number, in the same order. (GDScript: ints are
  64-bit; mask with `& 0xFFFFFFFF` after every step and emulate imul by the low 32 bits of the product.)
- A run lasts at most 600 s, and ends earlier when the hero falls or the master falls.

## 1. The bot ("flee-v1"), before every tick
1. `ax = 0, ay = 0`. For each foe `e` in the foe list, in list order, skipping `e.dead` or `not (e.hp > 0)`:
   `dx = p.x - e.x; dy = p.y - e.y; d2 = dx*dx + dy*dy + 1; if d2 < 250000: ax += dx/d2; ay += dy/d2`.
2. If the master is present and not dead (it is also in the foe list, so it counts twice):
   `dx, dy, d2` as above with no distance limit; `ax += (3*dx)/d2; ay += (3*dy)/d2`.
3. `ax -= p.x * 2e-7; ay -= p.y * 2e-7` (pull back towards the centre).
4. Held keys are cleared, then: right if `ax > 1e-5`, left if `ax < -1e-5`; down (+y) if `ay > 1e-5`, up if `ay < -1e-5`.
5. Dash (Wind Step, the same call as the Space key) once if any live foe has `dx*dx + dy*dy <= 3600`, checked in list order.
Only + - * / and comparisons are used, so the bot itself is exact in every language.

## 2. The choice rule ("first-card")
Whenever a choice panel opens (level-up, chest, blessing) the bot takes card 0 of the hand, at once, and the fight
resumes. A level-up hand is the game's own deal (`artChoices(3)`: unions first, then weighted draws, then boons).
No reroll, no banish. The game does not advance while choosing.

## 3. The file: JSON Lines, one object per line, in this order
- `header`: format, hero, heroName, stage, seed, rng, hz, view, secs, bot, choice, tune (null for the real game).
- `s` (once per game second, after tick 60, 120, ... and once more on the tick the run ends):
  `tick, t` (game time, 3 decimals), `kills, alive` (foes with hp > 0 and not dead), `hp, max` (3 decimals), `level`,
  `dealt` (total hero damage, integer), `taken` (health lost to hits after armour, integer, wards excluded),
  `boss` (master's health rounded, or null), `rng` (random numbers drawn so far), `weapons` {id: level, union: "U"},
  `passives` {id: level, inscription: "iN"}, both sorted by id, `hash`.
- `pick` (every choice): `t, level, title, offered[ids], taken`.
- `boss`: `arrived, max, down, ttk` (null when it did not happen).
- `end`: `ended, ticks, summary` (what `end()` would bank: won, time, kills, elites, events, jade, fame, hero xp,
  stones, shards per hero, pages, items [slot, rarity, id], hero level before and after, damage per source, build),
  `errors, finalHash, rngCalls`.

`hash` = first 16 hex digits of SHA-256 over these numbers written as 64-bit little-endian IEEE doubles:
`time, kills, p.x, p.y, p.hp, p.xp, p.level, p.charges, run.jade, total damage dealt, foe count`, then per foe in
list order `x, y, hp, dead (1/0), kind index` (bandit 0, scout 1, guard 2, archer 3, rider 4, warden 5, thief 6,
rival 7, master 8), then `drop count`, per drop `x, y`, then `hazard count`, per hazard `x, y` (0 if absent).

Files are named `h{hero}-s{stage}-seed{seed}.jsonl`.
