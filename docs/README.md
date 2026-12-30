# Documents

Working documents for the game. [CLAUDE.md](../CLAUDE.md) in the repository root holds the owner's preferences and
the rules of the project; start there.

Most of these were written by AI agents as reports to the lead. They are kept as written. Three things to know when
reading them:

- **Paths that start with `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/`** point to scratch folders on the
  owner's PC that are not in this repository. The test tools they mention are now in [tests/](../tests/README.md);
  anything else under those paths exists on the owner's PC only.
- **The game was called Mistbound** when they were written.
- **They name the game's files without a folder** ("hud.js", "r3core.js:684"), and some say that the files are in the
  repository root. They were, when the documents were written. The scripts are now in folders under `src/` and the
  styles under `styles/` (the map is in the main README, "Code layout"). File names did not change, so search for
  the name.

## The port to Godot

| Document | What it is |
|---|---|
| [godot/speed.md](godot/speed.md) | Fight speed in Godot's language against JavaScript: the main open problem, the ways out, the recommendation |
| [godot/speed-gdscript.md](godot/speed-gdscript.md), [godot/speed-alternatives.md](godot/speed-alternatives.md) | The two detailed speed reports |
| [port/blueprint.md](port/blueprint.md) | The plan for the port to Godot: the order of work, what can start now and what waits, how the two games are compared, the risks, and the questions for the owner |
| [port/blueprint-decisions.txt](port/blueprint-decisions.txt) | What three independent critiques of that plan found, and what was changed for each finding |
| [port/phase0-determinism.md](port/phase0-determinism.md) | Phase 0: every change today's fight needs to become repeatable, in order |
| [godot/trial-notes.md](godot/trial-notes.md) | What is installed on the owner's PC, how to run Godot without a window, recipes that work |
| [godot/trial-skeleton.md](godot/trial-skeleton.md) | Trial step 1: a project skeleton, same results on editor, Windows and web |
| [godot/trial-foes.md](godot/trial-foes.md) | Trial step 2: foes; the built-in trigonometry differs between builds |
| [godot/trial-saves.md](godot/trial-saves.md) | Saves carry over exactly, with a hand-written JSON reader and writer |
| [godot/web-host.md](godot/web-host.md) | The folders the web host must copy beside the Godot build's page (music, heroes, masters), and what sign-in needs from it |
| [godot/cloud.md](godot/cloud.md) | Sign-in and cloud saves in the Godot web build: how they match the browser game, what differs, the review's C1 to C13 |
| [godot/online.md](godot/online.md) | Friends, guilds, rankings and co-op: how they work, how to try and check them, what the live server needs |
| [godot/launch.md](godot/launch.md) | Launching the Godot build at the live address: backup, the deploy call, headers, staging, first sign-in, rollback (the handoff to the server side); [godot/launch-pr.md](godot/launch-pr.md) is the launch PR draft |
| [port/inventory/](port/inventory/) | The whole JavaScript game, part by part, written as a checklist for the port |

The inventory has eleven parts. How complete it is, and what it must not be used for, is in
[port/inventory/README.md](port/inventory/README.md).

| Part | Covers |
|---|---|
| [fight-core](port/inventory/fight-core.md) | game.js: starting a run, the step loop, the hero, foes, spawning |
| [fight-world](port/inventory/fight-world.md) | game.js: masters, rivals, events, hazards, drops, the end of a run |
| [weapon-engine](port/inventory/weapon-engine.md) | arts.js: shots, zones, statuses, damage, the deal of cards |
| [weapon-kits](port/inventory/weapon-kits.md) | arts.js: every weapon and union, with its numbers |
| [hero-weapons](port/inventory/hero-weapons.md) | artsx0–4.js: each hero's own weapons and unions |
| [terrain-ascent-vows](port/inventory/terrain-ascent-vows.md) | terrain.js, ascent.js, vows.js |
| [account](port/inventory/account.md) | meta.js, tree.js, ranks.js, data.js, saves.js: the save and every account action |
| [screens](port/inventory/screens.md) | every screen, the HUD, settings, input |
| [sound](port/inventory/sound.md) | every sound and the music |
| [view-fight](port/inventory/view-fight.md) | the 3D drawing of the fight: what a stand-in view must show |
| [view-world](port/inventory/view-world.md) | stages, weather, cinematics, the hall |

## Studies behind the decisions

| Document | What it is |
|---|---|
| [studies/engine-verdict.md](studies/engine-verdict.md) | Stay on JavaScript or port to Godot: the verdict before the trial |
| [studies/road-godot.md](studies/road-godot.md), [studies/road-js.md](studies/road-js.md) | Each road in stages, with costs |
| [studies/content.md](studies/content.md) | What a script can carry over and what must be rewritten; ten translation traps |
| [studies/parity.md](studies/parity.md) | How to show that two versions play the same |
| [studies/anim-bake.md](studies/anim-bake.md) | Carrying code-driven animation into model files |
| [studies/godot-net.md](studies/godot-net.md), [studies/js-net.md](studies/js-net.md) | Co-op networking on each road |
| [studies/social.md](studies/social.md) | Accounts, guilds, leaderboards, events: services and duties |
| [studies/sim.md](studies/sim.md) | The fight measured without a page |

## The JavaScript game

| Document | What it is |
|---|---|
| [js-game/frame-pacing.md](js-game/frame-pacing.md) | The frame rate limiter and the start of a run: what was fixed, what was measured, what is open |

## Reviews

| Document | What it is |
|---|---|
| [reviews/2026-12-23-weapon-visuals/index.html](reviews/2026-12-23-weapon-visuals/index.html) | Every weapon moving: the browser game, the Godot version before and after its missing weapon effects were restored. Open it in a browser |
| [reviews/2026-12-19-cloud-saves-models-deploy.md](reviews/2026-12-19-cloud-saves-models-deploy.md) | The 18 December changes checked: cloud saves and sign-in, the deploy, animated models, effects, music. What was found, how serious, what was fixed and what was left |

## Saves

| Document | What it is |
|---|---|
| [saves/plan.md](saves/plan.md) | The agreed plan: version numbers, upgrade steps, named actions, the run summary |
| [saves/fields.md](saves/fields.md) | Every field of the save |
| [saves/writes.md](saves/writes.md) | Every place that changes the account |
| [saves/run-to-bank.md](saves/run-to-bank.md) | How a run ends in the bank |

Stage 1 of the plan (version number, upgrade steps, guards) is in the game. Stages 2 to 4 will be built in the
Godot version, not in the JavaScript game.
