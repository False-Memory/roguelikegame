# Sworn to the End (生死与共)

Notes for Claude and for anyone working on this repository. They record what the owner has asked for and how the
owner wants the work done. Read them before changing anything.

The game was called **Mistbound** until 17 December 2026. Code comments, storage keys, test tools and most documents
still say Mistbound. Storage keys keep that name for good (see Saves).

## What this is

An original wuxia survivors-like roguelike. One hero fights up to 220 foes at once, picks weapons and passives on
level-up, and brings Jade and other rewards back to an account that grows between runs. Today it has 7 heroes,
6 stages, an endless mode (the Ascent), about 70 weapons and unions, masters (bosses), stage events, terrain and
breakables, gear, a skill tree (the Meridian Chart), 30 Renown ranks, Vows (run modifiers), bounties, sound and music.

Today's build is plain JavaScript in the repository root: classic `<script>` files sharing one global scope, a
three.js 3D view (the `r3*.js` files) and a Classic 2D canvas view. It runs by opening `index.html`. All of it was
written by AI coding agents directed by the owner in plain language. **The owner is not a programmer.**

## Where the project stands (17 December 2026)

- **A port to Godot 4.8 (GDScript) is decided.** The owner's words: "focus on porting over the existing content
  into godot and make sure the godot version's fundamental game play matches the current build, and we can
  investigate animations and the design post port". The Classic 2D view is dropped in the Godot version.
- **The JavaScript game is frozen as the reference.** Bug fixes only, plus changes that make it comparable with the
  port (seeded randomness, portable maths). No new heroes, stages or systems until the port is done.
- **Open problem: fight speed.** The same fight code runs 19–30 times slower in typed GDScript than in JavaScript
  (measured, identical results). With the heavy loops rewritten it is about 8–12 times slower. The fight therefore
  cannot be a line-for-line translation. The lead recommends GDScript with rewritten loops now, built so that
  compiled C can be added later for the loops that prove too slow. The owner has been asked and has not answered
  yet. Numbers and options: `docs/godot/speed.md`. Do not start the port's fight code before that is settled.
- **Next step: phase 0.** Today's fight is made repeatable (seeded random numbers, portable maths, fixed order) so
  that the port can be compared with it step by step. The work list is `docs/port/phase0-determinism.md`.
- Documents: `docs/README.md` is the index. The inventory of the whole JavaScript game, written for the port, is in
  `docs/port/inventory/`.

## The owner's vision

- Later: a server-run online game, playable from a webpage or as a standalone program, with co-op missions with
  friends, guilds, leaderboards and special events with special rewards ("potential mmo aspects").
- First: "for now i just want the fundamentals of the game to work first as a single player game".
- So: do not build netcode or servers unless asked, but do not add new assumptions that there is exactly one
  player, that the fight needs a page, or that randomness and the clock are global.

## What the owner has asked for

Quotes are the owner's own words. Everything else is a summary of a request the owner made.

**Look and content**
- Wuxia is the base inspiration. When the heroes drifted, the owner corrected it: "the heros available are starting
  to look very much like ninjago type characters, try to make them look more traditional chinese wuxia designs".
- Detail matters: "improve the character design to look more detailed, something like dynasty warriors kind
  graphics or even triple A". Faces were asked for by name.
- Menus and interface: "improve the overall game ui and improve the menu design".
- The owner likes being offered ideas: "give me more suggestions".
- Every design must be original. Never copy a specific existing game's or show's characters, names, art, music,
  levels or look. A genre and its mechanics are fine.

**Performance**
- "aim for atleast at a stable 60fps". The 3D view was once reported as "pretty laggy", so measure, do not assume.

**Saves**
- Progress must survive game updates, including for people who download the files from GitHub.
- "older saves should work on newer versions". Older versions of the game will not be available once it updates.
- The game will later run from a server "where the saves cannot be edited by the players to cheat". Do not port to
  always-online yet, "but focus on building the saves to work well when we move to always online".

**Engine and port**
- "im thinking godot is a good free choice." The owner also asked for Rust to be looked at; it was not chosen.
- The port order is content first, matching gameplay, then look and animation (quoted above).

**Name**
- "a name like Sworn to the End (生死与共), would fit perfectly for our future ideas of making this a coop game."

**How to work**
- "double check for bugs". Verify before reporting.
- "notify me of any updates" and "ping me when everything is done". Give time estimates when asked.
- Agents: "stick to the claude agents do not use gpt astra" (said about coding agents). Many agents in parallel are
  welcome when they speed things up ("you may use up to 100s of agents if it will improve work efficency").
- Usage limits are real: "If the limit runs out, we'll just pause and wait till it is refreshed." Order work by
  priority so that a stop does not leave the important job half done.
- GitHub is the source of truth: "we have a collaburator that will also be working on this game, so we'll work off
  files that exist on github rather than this pc". Anything the work depends on must be in this repository.
- Folders: "work on organizing the game files into a more organized folders". Held for the JavaScript game, because
  the port replaces it; the Godot project is organised into folders from its first commit.

## Rules that follow

**Reporting to the owner**
- Plain language, the answer first, then the numbers. Say what failed and what was not checked. A bad number that
  threatens a decision is reported at once, not softened.
- Mark numbers as measured or estimated.

**Saves**
- Never rename a storage key: `mistbound.survival.v1` (the account), `mistbound.gfx.v1`, `mistbound.audio.v1`,
  `mistbound.saves.v1`, `mistbound.saves.undo`, the IndexedDB database `mistbound-saves`.
- A save is plain JSON with a version number `v`. Each version change gets one upgrade step, and steps are never
  edited after release. Every older save must load in every newer version: `tests` keeps fixtures of every version.
- Heroes, stages and ranks are stored by position. Lists are append-only: never reorder or reuse a position.
- No client-side "anti-cheat" (signing, obfuscation, checksums with a key that ships to the player). It is not
  protection. Real protection comes with the server.
- Account changes are written as named actions that take the account and arguments and return the result, with no
  drawing, page or clock inside, so the same code can run on a server later.
- In Godot, never use the built-in JSON functions on a save: they change numbers and key order. See `docs/godot/`.

**Code**
- New fight code takes its randomness from one seeded stream, its clock from its step count, and no screen size.
  A weapon takes its owner hero as an argument.
- In Godot: rules live in plain classes with no nodes; the view reads the fight and never writes to it; rule state
  is 64-bit (Godot's `Vector2` is 32-bit); built-in `sin`, `cos` and `atan2` differ between Windows and web builds,
  so rules use the project's own.

**Checking**
- Run the tests before saying something works, and paste the real result. Browser tests run headless so that no
  window appears on anyone's screen.
- A reviewer that did not write the change checks important work before it is committed.

**Git**
- Pull before starting. Commit small, verified steps and push them. Never force-push, and never rewrite history
  that is on GitHub.
- The repository is public on purpose ("Yes the repo is meant to be public"). Folder paths from the owner's PC in
  documents are fine; secrets and tokens are not.
- Do not commit secrets, `.claude/settings.local.json`, build output or downloaded programs.
- Commit messages say what changed for a player or a developer, in plain words. They give the purpose of the
  change, not where the files came from (the owner, 18 December 2026: "reflect what their purpose was rather than
  where the files came from").

**Tools and downloads**
- On the owner's PC, ask before downloading or installing anything. So far only Godot 4.8 and its export templates
  are approved (in `C:\Users\Daniel Tian\godot`, self-contained). No add-ons, fonts or other programs without a yes.
- Do not let tools open windows over someone's work without telling them first.

## Skills

- `.claude/skills/assetfurnace-character-pipeline/`: the owner's pipeline for making a character model (image views,
  local AssetFurnace, GameReady, Blender rebuild). It is for the look work after the port. Two things to settle
  before its first use: it hands a step to "Astra 6.3", which the owner's earlier rule for coding agents excludes,
  so ask the owner; and it refers to a "pipeline acceptance checklist" and a "bald contour gate" that are not in
  this repository yet.

## Open questions for the owner

- How the Godot fight should be made fast enough: the recommendation and the numbers are in `docs/godot/speed.md`.
- Whether single-player may require an internet connection once the game is online. Until told otherwise, the
  Godot version works offline.
- Which platforms beyond the web and Windows matter: Steam, phones, consoles.
- Whether the in-world rank titles "Mistbound Paragon" and "Mistbound Immortal" keep the old name.
