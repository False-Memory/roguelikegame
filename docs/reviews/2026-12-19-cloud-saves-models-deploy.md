# Review of the 18 December changes: cloud saves, animated models, soundtrack, effects, deploy

Written 19 December 2026 by the lead (Claude), at the owner's request: "Double check changes on github, the github
version now automatically updates to a live online webpage."

**What was reviewed.** The 22 commits `147edc2..09fe4fe` on `main` (sign-in and cloud saves, the old-site save
import, the production deploy, animated hero, enemy and master models, the recorded soundtrack, the new attack
effects, auto-select and auto-dodge, the in-game rename), as they stand after being merged with the frame-rate work
(`4c96774`).

**How.** Six reviewers, one per area, each read the code and ran the game headless. A second, independent checker
then tried to refute every finding. Only findings the checker confirmed are listed. After that the lead re-measured
the points a decision hangs on. Nothing in this review wrote to the live site: it was only read with plain page
requests.

## The answer first

- **Two problems can lose a player's progress. Both are in the cloud-save code, and both were reproduced** with a
  stand-in sign-in and save server (C1 and C2 below). **They are on the live site and were not changed:** on
  19 December the owner decided "Keep the system of the saves the way it is for now, we'll address it in the
  future". Until then: a player who chose "Delete local save" should export a save file now and then (Save page).
- **Nothing else found loses progress or breaks a run.** The fight plays exactly as before: 42 recorded fights
  (7 heroes, 2 stages, 3 seeds) are identical field by field before and after the merge (measured).
- The animated models, the soundtrack and the new effects are safe to ship: every failed download falls back to
  the older look or sound, with no page errors (measured: blocked, missing, damaged and slow files).
- **Every push to `main` goes live with only a syntax check of the game.** The game's own tests are not run by
  the deploy (D1). Until that changes, whoever pushes must run `node tests/all.cjs` first.

Severity: **high** = can lose progress or break the game for a player; **medium** = a player or a developer will
notice and it costs something real; **low** = small; **note** = worth knowing, no action needed now.

## Cloud saves (`cloud.js`, `cloud/server.js`)

The server side held up: sign-in tokens are checked, the SQL is prepared, a save is only replaced when the revision
matches (otherwise 409), the request origin is checked, a save is limited to 2 MB, and the old-site bridge page only
talks to the game's own address.

| Id | Severity | Where | What happens | Proposed fix | Status |
|---|---|---|---|---|---|
| C1 | **high** | `cloud.js:44-54`, `111-127`, `566-575`, `705-711` | After "Delete local save" the progress lives only in the page's memory and in the cloud. One failed upload switches sync off without a retry; every run after that is in memory only. A reload then quietly restores the older cloud copy, and signing out resets to an empty account. Reproduced: 2,000 Jade lost. | Keep the browser copy as the working copy of the cloud save, and replace it without asking only when it holds nothing the cloud has not received. | Held |
| C2 | **high** | `cloud.js:432`, `316-345` | "Import save from (old site)" replaces the progress on this device and in the cloud in one click: no comparison, no confirmation, no undo copy. Reproduced: 40 runs and 2,000 Renown replaced by 2 runs and 100. | Send it through the same confirmation as a save file (`cloudConfirmImport`), show the device's own progress next to it, and write the undo copy as `savApply` does. | Held |
| C3 | medium | `cloud.js:476`, `512-514` | Nothing records which account the browser's progress belongs to. A second person who signs in on the same browser is offered the first person's progress as "Import local save to cloud", as the main button. | Remember the account that last synced this browser's progress; for another account do not make the upload the main button. | Held |
| C4 | medium | `cloud.js:589-609` | On every page load sync switches itself off and a pop-up asks which progress to keep, even when the two saves are identical. Until the pop-up is answered nothing is uploaded. | When the browser copy and the cloud copy are the same save, resume without asking. | Held |
| C5 | medium | `cloud.js:41-43` | "Delete local save" also deletes the undo copy, the backup of the older save version and the set-aside copy of a damaged save. | Leave the backups alone, or keep them until the next successful upload. | Open |
| C6 | medium | `cloud.js:722`, `566` | In "Delete local save" mode the game opens on an empty account until sign-in has loaded, and stays empty when it cannot load (offline, sign-in service down). A run played in that state is not kept. | Cured by the fix for C1 (the browser copy is there at once). | Held |
| C7 | low | `cloud.js:555-560` | A cloud save this version cannot read stops sync for good; there is no button to replace it. | Offer "Replace the cloud save with this device's progress" behind a confirmation. | Open |
| C8 | low | `cloud.js:284-296`, `316` | "Import local save to cloud" uploads this tab's copy without the check `cloudFlush` makes (`metaStore.get()!==metaLast`), so a save from another tab can be overwritten in the cloud. | Make the same check before both uploads. | Held |
| C9 | low | `cloud/server.js:33` | The server forbids browsers to keep any file, so every visit downloads everything again, including 4 to 10 MB models. | `no-store` only for `/api/*` and `index.html`; `no-cache` (the files already carry an ETag) for the rest. | Open |
| C10 | low | `cloud.js:195-214` | If the old-site bridge answers late once, old-save detection stops working for the rest of the visit. Reproduced. | Keep listening for the "ready" message outside a single call. | Open |
| C11 | note | `cloud.js:687-689` | The sign-in scripts are loaded by major version only, with no integrity check, and through an internal hook of the sign-in library. An update on their side can change or break sign-in without a commit here. | Pin exact versions. | Open |
| C12 | note | `cloud/server.js:74` | The server stores whatever the game sends, so a player can still edit progress; there is no rate limit. This is as planned for now (real protection comes with the server-run game), but it should not be mistaken for protection. | None now. | — |
| C13 | low | `saves.js:80` | The rule for "which save is ahead" cuts the save time to 32 bits in its last tie-break (`sa.at\|0`), so two copies of one save with the same progress and the same save counter can be ordered wrongly. Rare, and it is the lead's own code, not the collaborator's. | Compare with `metaInt`, as the other branch of the rule does. | Held |

**Held** means the owner's decision of 19 December 2026 quoted above: no save code was changed by this review, and
no pull request was opened. "Open" items in this table wait on the same decision.

**For when it is taken up.** C1, C3, C4, C6 and C8 share one cure, which was drafted but not applied or tested:
the browser copy stays the working copy of the cloud save at all times (it is written at every save, as for a
guest), and "Delete local save" becomes "Use the cloud save from now on", which only stops the questions. The
browser remembers what the cloud last confirmed (player number and the save's id, counter and time). With that it
can tell three cases apart without asking: the two copies are the same save (carry on), the browser holds nothing
new (take the cloud's copy), or the cloud still holds exactly what this browser last sent and the browser has
gone on (send the rest). Everything else is a real choice and gets the pop-up. C2 needs only the existing
confirmation screen and the undo copy that loading a save file already writes.

## The deploy and the repository

No secret was found in the 22 commits. The deploy runs only on a push to `main` or a manual run, never from a pull
request or a fork, with the smallest permissions, one deploy at a time.

| Id | Severity | Where | What happens | Proposed fix | Status |
|---|---|---|---|---|---|
| D1 | medium | `.github/workflows/deploy.yml:28-43` | Before going live, only `node --check` on the game's scripts and the cloud server's own tests run. A change that breaks the game or the reading of an older save still goes live. | Run the save tests and a headless load of the game before the deploy step (the tests are in the repository as of this review), and protect `main` so that a reviewed pull request is required. | Open |
| D2 | medium | `cloud/compose.yaml:15`, `cloud/README.md:23` | Every cloud save is in one SQLite file on one server, and the repository sets up no backup. For players in "Delete local save" mode it is the only copy. | A scheduled backup (`sqlite3 … ".backup"`) copied off the server, and one test restore. | Open |
| D3 | low | `deploy.yml:55-60` | The deploy request does not name a commit, and the `/_deploy` handler is not in the repository, so which commit goes live, how files are copied and how to roll back cannot be told from GitHub. | Send the commit hash; describe `/_deploy` and the rollback in `cloud/README.md`. | Open |
| D4 | low | `deploy.yml:6` | A manual run from any branch reaches the deploy step. | `if: github.ref == 'refs/heads/main'` on the job. | Open |
| D5 | low | `deploy.yml:10,21,24,43` | Actions are pinned by tag, every step can ask for the deploy token, `npm ci` runs install scripts. No exposure today. | Pin by commit, `npm ci --ignore-scripts`, a separate deploy job. | Open |
| D6 | medium | `tools/bake-enemy-poses.py:11`, `tools/accent-hero-attacks.py` | The tools that rebuild the model files need source files that are not in the repository, and what they need (Blender, numpy) is not written down. Nobody else can rebuild those files from GitHub. | A `tools/README.md` with inputs and command lines; commit the sources or say where they are kept. | Open |
| D7 | low | `assets/heroes/SOURCES.md`, `assets/bosses/SOURCES.md:47-51`, `README.md` | The motion-capture credit is recorded. The terms for the music, the logo and icon, and the generated models and rigs are not, so there is no record that the game may ship them, for example in a paid release. | Add the tool, the plan or licence and the date for each. | Open |
| D8 | low | `docs/enemy-runtime.md:48` | Says the six masters have no replacement models. They have. | Update the document. | Open |
| D9 | note | `assets/bosses/SOURCES.md:53` | A personal email address and an unlisted preview link are in a public file. | Remove them if that was not meant. | Open |
| D10 | note | `assets/music/*.mp3` | Seven tracks of about 8 minutes at 224 kbps, 13 MB each. About half the size at 128 kbps (estimated). | Re-encode if download size matters. | Open |
| D11 | low | `cloud/Dockerfile:1` | The base image is not pinned to an exact build and there is no health check. | Pin and add one. | Open |

**Caching, measured again on 19 December.** With ordinary page requests the live site sends `Cache-Control: no-store`
for `index.html`, every script, the stylesheet and the models. One reviewer's finding that scripts were kept for
4 hours, so that a returning player could run old and new scripts together after a deploy, came from requests for a
part of a file (those answers do carry `max-age=14400`, as the music does). A browser loads scripts with whole
requests, so **that risk is not confirmed**. What remains is C9: nothing is kept, so everything is downloaded on
every visit.

## Animated models (`r3hero-clips.js`, `r3boss-clips.js`, `r3heroes.js`, `r3foes.js`, `r3lobby.js`)

Measured headless: 60 frames a second held with the models (frame work 1.9 to 2.8 ms against 1.5 to 2.2 ms without,
noisy), no graphics-memory growth over four runs.

| Id | Severity | Where | What happens | Proposed fix | Status |
|---|---|---|---|---|---|
| M1 | medium | `r3boss-clips.js:31-40` | The master models (10 to 18 MB) are downloaded and decoded again at the start of every run: nothing keeps them between runs, and the server forbids the browser to keep them (C9). Measured: 20, 36 and 52 MB after three runs. | Keep the loaded files in a map, as the heroes do. | Open |
| M2 | medium | `r3lobby.js` | A clash between the two lines of work: the frame-rate work keeps the lobby's graphics context through a run, and the lobby kept the textured model of every hero the player had looked at. Measured: 222 MB of hero textures held through every run after browsing all seven. | The lobby now keeps the three heroes shown last while browsing and only the one on show during a run. Measured after the fix: 97 MB while browsing, 35 MB during a run, no page errors. | **Fixed on `main`** |
| M3 | low | `r3heroes.js:851` | When the hero's model finishes downloading after the run began, the swap freezes the picture for about a third of a second. | Build it over several frames, or wait for the next quiet moment. | Open |
| M4 | low | `r3boss-clips.js:112` | A master's first appearance can stutter 67 to 100 ms: its shaders and textures are not in the run-start warm-up. | Add it to the warm-up. | Open |
| M5 | low | `r3heroes.js:203` | A failing animated model also switches off the detailed built-in model for that hero (they share one flag). | A flag of its own. | Open |
| M6 | low | `r3heroes.js:951-958` | The hero's attack animation stops for the rest of the run once the signature weapon is fused into a union. | Follow the union as well. | Open |
| M7 | note | `r3heroes.js:879`, `r3hero-clips.js:92`, `r3boss-clips.js:34`, `r3foes.js:811` | A strike is dropped when the hero is hurt in the same frame; a colour is created every frame; one failed fetch of the list switches master models off for the session; baked enemies cast the old outline as their shadow. | Small clean-ups. | Open |

## Fight rules and input (`autododge.js`, `hud.js`, `meta.js`, `game.js`)

Fights are identical with auto-dodge absent, off, or showing paths only (seeded, measured). Auto-dodge uses no
random numbers and no clock and costs 0.25 ms a step at 220 foes. The auto-select loop always ends.

| Id | Severity | Where | What happens | Proposed fix | Status |
|---|---|---|---|---|---|
| R1 | low | `autododge.js:45-53` | The developer-only auto-dodge is open to anyone who downloads the game and opens it from a folder ("Dev settings · Auto-dodge" in the pause menu). The code comment says this is intended. | An explicit switch such as `?dev=1`. | Open |
| R2 | low | `hud.js:592` | On a level-up that offers only boons, the key A (also "move left") switches the screen to "choose a boon to auto-select"; the next card picked becomes a permanent auto-pick. | Another key. | Open |
| R3 | note | `game.js:654`, `autododge.js` | The fight step now reads page state (the address bar, the cloud account, the HUD). The port needs these as inputs to the fight, not as things the fight looks up. | Pass them in. | Open |
| R4 | note | `meta.js:375,390` | Grandmaster accounts get a fourth weapon slot, and their Power number rises with it. Intended; the tests now expect it. | — | — |

## Effects, music and menus

All 28 awakenings and 18 unions ran headless among about 200 foes: no page errors, no failed shaders, graphics
memory flat over 64 seconds. The streamed music is well built: nothing plays or downloads before the first click,
one track at a time, a missing track falls back to the synthesised score and the two never play together. Every
settings row shows, works and survives a reload, in 3D and Classic 2D, at three window sizes.

| Id | Severity | Where | What happens | Proposed fix | Status |
|---|---|---|---|---|---|
| F1 | low | `r3artfx.js:817,824`, `r3artx4.js:174`, `r3artx3.js:138` | The new, heavier effects follow only the quality setting. When the game lowers quality by itself on a slow PC they stay at full detail, and a few ignore Low. | Include the automatic level in the effect scale (one line). | **Partly fixed on `main`**: from automatic level 4 the effects draw what Low draws (18,540 → 12,810 vertices for three heavy effects, measured). The few that ignore Low still do: open. |
| F2 | note | `r3artfx.js:5` | The shared effect buffer can fill up in dense builds; effects beyond it are skipped without a message. | Count the skips in the frame-rate overlay. | Open |
| F3 | medium (process) | commits `b1924d8`, `09fe4fe` | About 1,500 lines of new visuals went into the JavaScript game, which `CLAUDE.md` declared frozen for the port. Players are not harmed and the fight is unchanged; the port has more to match. | The owner decides whether the JavaScript game is still frozen; `CLAUDE.md` is updated either way. | Owner |
| F4 | low | `music.js:426-446` | When a track cannot load, the fallback music is about twice as loud as before and has no reverb. | Reconnect the deck to `musOut` in the error handler. | Open |
| F5 | low | `music.js:447` | A 13 MB track is downloaded even when sound is muted or the music volume is 0. | Skip the stream while silent. | Open |
| F6 | note | `assets/icon.png` | The page icon is a 504 KB picture. | A smaller copy. | Open |

## What was not checked

- Sign-in against the real sign-in service, and the real save server. The cloud findings were reproduced with
  stand-ins for both, in throw-away scripts on the lead's PC; there is no cloud test suite in the repository yet.
- The `/_deploy` handler and the web server's settings: they are not in the repository.
- The cloud server's own tests were not run on the owner's PC (they need a package download); GitHub runs them on
  every push.
- Phones, and real graphics cards: every measurement above is from a headless browser on one Windows PC.
- How the soundtrack sounds.
