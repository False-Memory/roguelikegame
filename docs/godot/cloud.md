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
- Not signed in: once a tab, "Sign in or play as guest" (`sworntotheend.cloud.guest.v1` in sessionStorage).
- Signed in: the title "Player #000011". The questions of cloud.js: "Existing local save detected", "Cloud save
  found", "Existing save detected" (the old site), "Sync this tab?" (Compare saves), "Save imported to cloud" (keep
  the local save, or use the cloud save from now on). This build keeps that choice under its own key,
  `sworntotheend.cloud.only.v1`; the browser game's `mistbound.cloud.only.v1` is never read, written or removed
  here, so a choice made in one build does not change how the other loads.
- Sync after each account save, with the revision; a 409 pauses with "Another device updated your cloud save.
  Compare saves to continue."; a network failure pauses and play goes on in the browser.
- `sworntotheend.cloud.tab.v1` resumes a reloaded tab; `sworntotheend.cloud.justLoaded.v1` is read and removed as cloud.js
  does (this build never reloads the page after a load, so it never sets it).
- Sign out: in cloud-only mode the browser's copy is cleared once the cloud holds it. The clearing is a load of a
  fresh account, so the progress is kept beside it (`sworntotheend.account.v1.before-load-<time>`) and Undo on
  the Save page puts it back.
- The sessionStorage keys (`sworntotheend.cloud.tab.v1`, `.justLoaded.v1`, `.guest.v1`) play the part of cloud.js's
  `mistbound.cloud.*` ones under this game's own name (the owner, 22 December 2026: use "sworntotheend", not
  "mistbound"). They live in one tab only and end with it.

## Differences from the browser game

1. **The browser keeps a working copy in cloud-only mode** (the review's cure for C1, C5 and C6). "Use the cloud
   save from now on" does not delete anything: the copy under `sworntotheend.account.v1` stays, with every
   backup. What the mode changes: later visits load the cloud save without asking when this browser holds nothing
   newer, and sign-out clears the copy here, but only when it is the very save the cloud confirmed for the player
   who signs out (same lineage, write counter and text), no write is waiting to be sent and no other tab wrote since
   (otherwise it is kept and the player is told).
2. **No question on a reload when nothing changed** (C4). This browser keeps a mark of what the cloud last
   confirmed (`sworntotheend.cloud.v1`: player number, the save's stamp, and an MD5 digest of the save text, used
   only to tell two texts apart). A reload carries on quietly when both copies are the same save, when only the
   cloud went on (it is loaded), or when only this browser went on (it is sent); anything else asks. A refusal from
   the server (409: the cloud holds a write this browser never saw) removes the mark, so the next reload asks.
3. **Another account** (C3): when the mark names another player number, the dialog says so and "Import local save
   to cloud" is not the main button.
4. **The old site's save is compared and confirmed** before it is imported (C2), and the load keeps an Undo copy.
   It is offered for removal only after it was itself imported; uploading this browser's own save never offers to
   remove it. The bridge is opened only at an `https` address (plain `http` only on this computer, for the check),
   and only messages from its own frame are heard.
5. **A cloud save this build cannot read** can be replaced, behind a confirmation (C7).
6. **Two tabs** (C8). Before this build writes the save, it checks that the browser still holds what this tab last
   read or wrote. When another tab wrote it since, nothing is written over it: this tab's progress is kept beside it
   (`sworntotheend.account.v1.other-tab-<time>`), the tab stops saving and syncing, and the menu says to reload
   (the reload goes on with the newer save). The same check runs before every upload. The Save page lists the
   copies kept this way ("Copies kept in this browser"), each with a "Load this copy" button that goes through the
   usual load (compared, asked, and undoable). Only the newest three `other-tab` copies and the newest three
   `before-load` copies are kept: older ones are removed after a successful write, or first when the storage is too
   full for a new copy. Nothing else is ever removed (not `.v<n>`, `.unreadable`, the Undo record, or any key of the
   browser game). A storage read that fails mid-session is not taken for another tab: the store holds with "The
   browser's storage could not be read", and sync pauses.
7. **The browser game's localStorage keys are never written or deleted.** Godot's own save key is the preview key
   (blueprint convention 22), and its cloud-only choice and mark are keys of its own. cloud.js deletes
   `mistbound.survival.v1` and its backups in cloud-only mode; this build does not.
8. **Loading a save file or code** is done on the Save page, then Compare saves; the cloud dialog has no file
   buttons. After a player loads a save, sync pauses until they compare ("Sync paused: a save was loaded on this
   device…").
9. **Compare saves during an upload** (cloud.js drops it) is made once the upload's answer is in and no dialog is
   open. When the upload's own question follows ("Save imported to cloud"), that question settles it; after a
   refused upload (409) the compare is asked once the refusal is closed. A question is never dropped: it waits for
   the lobby to have no other dialog. The "Cloud sync is on" messages are shown only while this tab follows the
   cloud.
10. **The save version.** This build writes a newer save version than the browser game (which reads only up to
   version 1). A save from the browser game loads here as it is (the cloud keeps version 1 until this build next
   saves), but once this build has saved and synced, the browser game refuses the cloud save ("made by a newer
   version"). Its own save in that browser is not changed, but a browser-game player who chose "Use the cloud save
   from now on" there keeps no save of their own, so that game cannot be played with this progress until it is
   updated. The dialogs say so whenever the cloud does not hold this build's version yet: an empty cloud, or one
   holding the browser game's save. This is one-way while both builds exist.

## The review's findings (docs/reviews/2026-12-19-cloud-saves-models-deploy.md)

| | In this build | Why |
| --- | --- | --- |
| C1 | avoided | the working copy stays in cloud-only mode; a failed upload pauses sync and the progress stays in the browser; sign-out clears the copy only when the cloud confirmed that very text, and keeps it beside (Undo) |
| C2 | avoided | the old site's save is compared and confirmed, with an Undo copy |
| C3 | avoided | the mark records the player number; another account is told and not offered the upload as the main button |
| C4 | avoided | the mark lets a reload resume without a question when nothing is in conflict |
| C5 | avoided | nothing is deleted when cloud-only mode is chosen |
| C6 | avoided | the game opens on the working copy, never on an empty account |
| C7 | avoided | "Replace the cloud save" behind a confirmation |
| C8 | avoided | the other-tab check runs before every write of the save and before every upload; a 409 removes the mark, so a reload asks instead of sending |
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
