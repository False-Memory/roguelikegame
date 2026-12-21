# Sign-in and cloud saves in the Godot web build

Started on 21 December 2026 with the owner's yes ("You may start on the cloud sign-in for godot"). The Godot web
build, served on the same address as the browser game, signs in with the same Clerk account and reads and writes
the same cloud save on the same server (`cloud/server.js`, unchanged). Guest play never needs the network. The
desktop build has no cloud at all (the server only takes requests from the site's own address).

## Where it lives

| File | What it does |
| --- | --- |
| `godot/account/cloud_rules.gd` | `CloudRules`: plain rules with no page and no node. The player's title, the body sent to `/api/save`, the server's own checks made before sending, the server's answers read through the project's save reading (`SaveImport.check`, the same path as a save file), and when a page load may carry on without asking (`resume`, `confirmed`). |
| `godot/data/web/cloud.json` | Data: the addresses of the sign-in scripts on the issuer, the time limits. |
| `godot/data/web/cloud_page.js` | The page glue (`window.swornCloud`), run through `JavaScriptBridge.eval`: `/api/config`, loading Clerk, the session token, `fetch` to `/api/save`, the old site's bridge frame. It queues what happens; Godot reads the queue each frame. It holds no rules and no save logic. |
| `godot/view/cloud/cloud_link.gd` | `CloudLink`: the Godot side of that glue. |
| `godot/view/cloud/cloud_sync.gd` | `CloudSync`: the port of `src/account/cloud.js` (the questions, sync, cloud-only mode, sign-out), with the review's cures. |
| `godot/view/lobby/lobby_saves.gd` | The Save page's cloud panel (Compare saves, Account, Sign out / Sign in, Sign up) and the chip on the main page. |
| `tests/godot/cloud-check.cjs` | The check in a headless browser, with a stand-in server and a stand-in Clerk. |

The save sent is the account's save text as `JsJson` wrote it (never Godot's built-in JSON), unchanged. The save
read back is checked like a save file and loaded through the same path as a loaded save file (`load_save`), which
keeps an Undo copy.

## What a player sees (as the browser game)

- No key in `/api/config`, or no answer: guest play, no sign-in buttons, no error.
- Not signed in: once a tab, "Sign in or play as guest" (`mistbound.cloud.guest.v1` in sessionStorage).
- Signed in: the title "Player #000011". The questions of cloud.js: "Existing local save detected", "Cloud save
  found", "Existing save detected" (the old site), "Sync this tab?" (Compare saves), "Save imported to cloud" (keep
  the local save, or use the cloud save from now on: `mistbound.cloud.only.v1`).
- Sync after each account save, with the revision; a 409 pauses with "Another device updated your cloud save.
  Compare saves to continue."; a network failure pauses and play goes on in the browser.
- `mistbound.cloud.tab.v1` resumes a reloaded tab; `mistbound.cloud.justLoaded.v1` is read and removed as cloud.js
  does (this build never reloads the page after a load, so it never sets it).
- Sign out: in cloud-only mode the browser's copy is cleared once the cloud holds it.

## Differences from the browser game

1. **The browser keeps a working copy in cloud-only mode** (the review's cure for C1, C5 and C6). "Use the cloud
   save from now on" does not delete anything: the copy under `mistbound.godot.preview.v1` stays, with every
   backup. What the mode changes: later visits load the cloud save without asking when this browser holds nothing
   newer, and sign-out clears the copy here, but only when the cloud has confirmed it (otherwise it is kept and the
   player is told).
2. **No question on a reload when nothing changed** (C4). This browser keeps a mark of what the cloud last
   confirmed (`mistbound.godot.cloud.v1`: player number and the save's stamp). A reload carries on quietly when
   both copies are the same save, when only the cloud went on (it is loaded), or when only this browser went on
   (it is sent); anything else asks.
3. **Another account** (C3): when the mark names another player number, the dialog says so and "Import local save
   to cloud" is not the main button.
4. **The old site's save is compared and confirmed** before it is imported (C2), and the load keeps an Undo copy.
5. **A cloud save this build cannot read** can be replaced, behind a confirmation (C7).
6. **Another tab's write is checked before every upload** (C8).
7. **The browser game's keys are never written or deleted.** Godot's own save key is the preview key (blueprint
   convention 22). cloud.js deletes `mistbound.survival.v1` and its backups in cloud-only mode; this build does not.
8. **Loading a save file or code** is done on the Save page, then Compare saves; the cloud dialog has no file
   buttons. After a player loads a save, sync pauses until they compare ("Sync paused: a save was loaded on this
   device…").
9. **The save version.** This build writes version 2 (the redrawn Meridian Chart); the browser game reads only up to
   version 1. A save from the browser game loads here as it is (the cloud keeps version 1 until this build next
   saves), but once this build has saved and synced, the browser game refuses the cloud save ("made by a newer
   version") and keeps its own browser copy.
   The dialogs say so before the first sync of a browser-game save. This is one-way while both builds exist.

## The review's findings (docs/reviews/2026-12-19-cloud-saves-models-deploy.md)

| | In this build | Why |
| --- | --- | --- |
| C1 | avoided | the working copy stays in cloud-only mode; a failed upload pauses sync and the progress stays in the browser |
| C2 | avoided | the old site's save is compared and confirmed, with an Undo copy |
| C3 | avoided | the mark records the player number; another account is told and not offered the upload as the main button |
| C4 | avoided | the mark lets a reload resume without a question when nothing is in conflict |
| C5 | avoided | nothing is deleted when cloud-only mode is chosen |
| C6 | avoided | the game opens on the working copy, never on an empty account |
| C7 | avoided | "Replace the cloud save" behind a confirmation |
| C8 | avoided | the other-tab check runs before every upload |
| C9 | kept | the server's `no-store` header is server code (`cloud/server.js`), not changed here |
| C10 | avoided | the bridge's message listener stays for the whole visit |
| C11 | kept | the scripts are still loaded by major version; the addresses are data in `cloud.json`, so pinning exact versions is a data change once they can be checked against the issuer |
| C12 | kept | server-side; no client-side anti-cheat by rule |
| C13 | kept | the 32-bit tie-break of `saves.js` is copied on purpose, so both builds order two saves the same way |

## What the host must do

Serve the Godot web build at `/` with `/api/*` sent to the cloud server, as for the browser game, and the folders
of `web-host.md`. No COOP or COEP headers are needed (no threads); `Cross-Origin-Embedder-Policy: require-corp`
would block the Clerk scripts and the old site's bridge frame, so it must not be added.

## What the check does not cover

The real Clerk service (its sign-in windows, tokens and their signatures) and the real server (origin and `azp`
checks, the database) are stand-ins in `tests/godot/cloud-check.cjs` that copy their API. The first run on the
real site has to be watched: sign in, the welcome, a sync, a reload, sign out.
