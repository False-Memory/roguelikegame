# Sworn to the End (生死与共)

Notes for Claude and for anyone working on this repository. They record what the owner has asked for and how the
owner wants the work done. Read them before changing anything.

The game was called **Mistbound** until 17 December 2026. The game itself now shows the new name. Code comments,
storage keys, test tools and most documents still say Mistbound. Storage keys keep that name for good (see Saves).

## What this is

An original wuxia survivors-like roguelike. One hero fights up to 220 foes at once, picks weapons and passives on
level-up, and brings Jade and other rewards back to an account that grows between runs. Today it has 7 heroes,
6 stages, an endless mode (the Ascent), about 70 weapons and unions, masters (bosses), stage events, terrain and
breakables, gear, a skill tree (the Meridian Chart), 30 Renown ranks, Vows (run modifiers), bounties, sound and music.

**From the launch (the `port` branch merged into `main`) the live game is the Godot web build** in `godot/`, built
by GitHub's machine on every push to `main`; nothing built is committed. Run it locally with the test-build steps in
`docs/godot/how-to-play-the-test-build.md`. The JavaScript game below stays in the repository as the reference.

The JavaScript build is plain JavaScript: `index.html` in the repository root, the scripts in folders under `src/` (classic
`<script>` files sharing one global scope) and the styles under `styles/`, with a three.js 3D view (the `r3*.js`
files) and a Classic 2D canvas view. It runs by opening `index.html`. Opened from a
folder it shows the built-in hero models; the animated models, sign-in and cloud saves need the game served over
http (the live site, or any static server on the folder). Until 18 December 2026 all of it was written by AI coding
agents directed by the owner in plain language; since then a collaborator (`Michaelyklam` on GitHub) commits to it
as well. **The owner is not a programmer.**

## Where the project stands (19 December 2026)

- **The game is live, and every push to `main` publishes it.** `.github/workflows/deploy.yml` sends `main` to
  `https://sworntotheend.michaelyklam.me` on every push. Before publishing it checks that the scripts parse,
  runs the cloud server's own tests and, once `port` is merged, the Godot test suites and the Godot web export,
  which it sends to the server (`docs/godot/launch.md`). It does not run the JavaScript game's tests. Other branches
  are not published.
- **What the collaborator added on 18 December:** sign-in and cloud saves (`cloud.js`, the server in `cloud/`), an
  import of saves from the old site address, animated models for heroes, enemies and masters (`assets/`,
  `r3hero-clips.js`, `r3boss-clips.js`), a recorded soundtrack (`assets/music/`), new attack effects, auto-select
  at a level-up and a developer-only auto-dodge. They were reviewed: what was found, and what was left open, is in
  `docs/reviews/2026-12-19-cloud-saves-models-deploy.md`. On 19 December they added hero portraits as pictures
  (`assets/heroes/portraits/`) and made the Ascent gift card show the blessing it rolled; the lead read both
  changes and found no problem.
- **The game's tests are in the repository:** `node tests/all.cjs` (20 suites, about 18 minutes), described in
  `tests/README.md`.
- **A port to Godot 4.8 (GDScript) is decided.** The owner's words: "focus on porting over the existing content
  into godot and make sure the godot version's fundamental game play matches the current build, and we can
  investigate animations and the design post port". The Classic 2D view is dropped in the Godot version.
- **The JavaScript game is frozen as the reference.** Bug fixes only, plus changes that make it comparable with the
  port (seeded randomness, portable maths). No new heroes, stages or systems until the port is done. This was
  decided before the collaborator joined, and the collaborator has since added the features listed above to the
  JavaScript game. Whether the freeze still holds is a question for the owner (see the end). Until it is answered,
  agents working for the owner add no features to the JavaScript game, and the port has to match what is there.
- **Fight speed: decided on 19 December 2026.** The same fight code runs 19–30 times slower in typed GDScript than
  in JavaScript (measured, identical results). With the heavy loops rewritten it is about 8–12 times slower. The
  fight therefore cannot be a line-for-line translation. The owner chose to keep the whole fight inside Godot:
  GDScript with the heavy loops rewritten, no compiled C beside it, and Godot's own built-in systems wherever they
  make it faster (quoted under "Engine and port"). Speed is measured on the real code at every fight milestone; a
  missed mark is answered by rewriting the loop, by trying a built-in system, and by telling the owner with the
  numbers. Numbers and options: `docs/godot/speed.md`.
- **Next step: phase 0 and the port's tools.** Today's fight is made repeatable (seeded random numbers, portable
  maths, fixed order) so that the port can be compared with it step by step. The work list is
  `docs/port/phase0-determinism.md`. The plan for the whole port is `docs/port/blueprint.md`.
- **The Godot project is built on the branch `port`** (folder `godot/`). It is not merged into `main`, because
  `main` is the live JavaScript game. Changes to the JavaScript game that the port needs reach `main` through
  small pull requests.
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
- 19 December 2026, after the review had found problems in the cloud-save code: "Keep the system of the saves the
  way it is for now, we'll address it in the future".

**Engine and port**
- "im thinking godot is a good free choice." The owner also asked for Rust to be looked at; it was not chosen.
- The port order is content first, matching gameplay, then look and animation (quoted above).
- Fight speed, 19 December 2026, after being shown three ways (GDScript only, the engine's physics for the crowd,
  compiled C for the heavy loops): "We'll stick to godot, dont think splitting the brain architecture is a good
  idea personally speaking", and then: "If there are systems within godot that would improve performance we can
  utilize them". So the fight stays inside Godot, with no compiled code beside GDScript, and Godot's built-in
  systems may be used for speed.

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
- Folders: "work on organizing the game files into a more organized folders", and again on 19 December 2026: "Dont
  forget to reorganize the files". Done for the JavaScript game: the scripts are in folders under `src/` by what
  they do and the styles under `styles/` (the map is in README.md, "Code layout"). File names did not change, and
  `index.html`, `assets/` and `vendor/` stayed where they were, so the page keeps its address and people who play
  from a downloaded folder keep their saves. The live site copies the game with a script on the collaborator's
  server that is not in this repository: it has to copy `src/` and `styles/` too. The Godot project is organised
  into folders from its first commit.

## Rules that follow

**Reporting to the owner**
- Plain language, the answer first, then the numbers. Say what failed and what was not checked. A bad number that
  threatens a decision is reported at once, not softened.
- Mark numbers as measured or estimated.

**Saves**
- Never rename a storage key: `mistbound.survival.v1` (the account), `mistbound.gfx.v1`, `mistbound.audio.v1`,
  `mistbound.saves.v1`, `mistbound.saves.undo`, the IndexedDB database `mistbound-saves`. The same holds for the
  keys the collaborator's features added: `mistbound.prefs.v1` and `mistbound.cloud.only.v1`.
- The Godot version writes only keys under the new name (the owner, 22 December 2026: "use the new name
  sworntotheend ... and not mistbound"), and these are never renamed either: `sworntotheend.account.v1`,
  `sworntotheend.audio.v1`, `sworntotheend.prefs.v1`, `sworntotheend.saves.undo`, `sworntotheend.cloud.only.v1`,
  `sworntotheend.cloud.v1`, and in the tab's session storage `sworntotheend.cloud.tab.v1`, `.justLoaded.v1` and
  `.guest.v1`. It reads the `mistbound` keys above to carry progress over, and never writes them.
- Leave the save and cloud-save code as it is (`saves.js`, `cloud.js`, `cloud/`, the save plumbing in `meta.js`)
  until the owner brings saves up again (quoted above). A problem found there is reported, not fixed unasked. The
  known ones are C1 to C13 in the review document.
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
  so rules use the project's own. No compiled extension beside GDScript (the owner's decision of 19 December
  2026). Godot's built-in systems may be used for speed when a test shows the fight's results unchanged; one that
  changes the results (for example the physics engine moving the crowd) is put to the owner with numbers first,
  because the port's pass mark is that the fight plays the same.

**Checking**
- Run the tests before saying something works, and paste the real result. Browser tests run headless so that no
  window appears on anyone's screen. The tests are `node tests/all.cjs`; frame-time tools, whose numbers depend on
  the PC, are in `tests/perf/`.
- A reviewer that did not write the change checks important work before it is committed.

**Git**
- Pull before starting. Commit small, verified steps and push them. Never force-push, and never rewrite history
  that is on GitHub.
- **A push to `main` is published to players as soon as the deploy has run.** Run `node tests/all.cjs` on exactly
  what is about to be pushed, and push only when it ends with `ALL SUITES PASSED`. Work that should not be live
  yet goes on a branch and a pull request.
- The live site is only read, with plain page requests. Never call its `/_deploy` address by hand, and never write
  to `/api/save` on it.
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

- Whether single-player may require an internet connection once the game is online. Until told otherwise, the
  Godot version works offline.
- Which platforms beyond the web and Windows matter: Steam, phones, consoles.
- Whether the in-world rank titles "Mistbound Paragon" and "Mistbound Immortal" keep the old name.
- Whether the JavaScript game is still frozen, now that the collaborator adds features to it. If it is not, the
  port has a moving target, and somebody has to say when the list of what is ported closes.
- When to take up the problems the review found in the cloud-save code (held by the owner on 19 December).
