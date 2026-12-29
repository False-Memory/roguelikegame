# Launching the Godot build at the live address

The plan for replacing the JavaScript game at `https://sworntotheend.michaelyklam.me/` with the Godot web build.
It is the handoff to the collaborator (`Michaelyklam`), who runs the server. Every step says who does it, how to
check it and how to undo it.

**Who:** "We" means the owner and the owner's agents (this repository). "Server" means the collaborator (the
server, its copy script, the proxy and the `/_deploy` handler, none of which are in this repository).

**In one paragraph.** Nothing built is committed. On every push to `main`, `.github/workflows/deploy.yml` runs the
cloud server's tests, the Godot test suites and the players' web export on GitHub's machine (Godot 4.8 is fetched
there from godotengine's release and checked against its SHA-512), packs the export as `godot-web.tar.gz`, and
sends that archive as the body of the existing signed `/_deploy` call. The server unpacks it as the site's root and
copies `music/`, `heroes/` and `bosses/` from the repository's `assets/` beside it. Pull requests run the same build
and tests (`checks.yml`), without sending anything.

## The one thing that cannot be undone by swapping files back

The Godot build writes a newer save version than the JavaScript game can read. On `port` at 1b8871d it writes
version 6 (`meta_v` in `godot/data/account/account.json`); the JavaScript game reads only version 1. Once a signed-in
player has played the Godot build, their cloud save is version 6 or later and **the JavaScript game refuses it**
("made by a newer version"). Worse, the JavaScript game then treats the cloud as empty and offers "Import local save
to cloud" as its main button (`src/account/cloud.js`, the `!hasCloud && hasLocal` branch), which would write the
player's old browser save over their Godot progress.

**The owner accepted this on 22 December 2026:** "we can just go ahead to the port, and notify players of existing
accounts of the change, new players will simply gain access to the game normally." The backups of step 1 stay the
safety net. Players are told in the game: an account that came from the browser game opens the lobby with a
one-time welcome ("The game has been rebuilt", `portNotice`, words in `godot/data/view/notices.json`), followed by
the notices of what changed for it (the chart, the gear, the heroes). A new account sees none of them.

So after launch, going back to the JavaScript game means one of two things, and nothing else:

1. **Restore the database backup from step 1.** Every cloud save goes back to the day of the switch. Everything any
   player earned in the Godot build since is lost from the cloud.
2. **Keep the cloud as it is and accept that the JavaScript game cannot read it.** Signed-in players would see their
   cloud save refused and be offered the upload that overwrites it.

On the player's own browser nothing is lost either way: the Godot build never writes or deletes the JavaScript
game's keys (`mistbound.survival.v1` and the rest), and keeps its own progress under `sworntotheend.account.v1`
(every key it writes is `sworntotheend.*`, the owner's choice of 22 December 2026; the list is in CLAUDE.md, Saves).
A rolled-back player gets their browser save from the day of the switch, without what they earned since.

Rolling back **before any player has signed in to the Godot build** is free: swap the files back (step 5).

## Step 0. Our side is ready (we)

- The gaps of "Before launch" (`launch-pr.md`) are closed or accepted by the owner.
- The launch pull request (`port` into `main`) is open and its **Checks** run is green, including the job "Godot
  tests and web export". That job is the first run of the Godot tests on Linux.
- On the exact commit to be merged: `node tests/all.cjs` ends with `ALL SUITES PASSED`, and the browser checks that
  CI does not run (they need a real GPU and a browser) pass on the owner's PC: `node tests/godot/web-check.cjs`,
  `cloud-check.cjs`, `touch-check.cjs`, `swarm-check.cjs`, `look-check.cjs`.

Check: the PR page shows every check green; the pasted results end with their PASSED lines.
Rollback: nothing has changed for players yet.

## Step 1. Back up the save database (server)

The database is `/data/game.sqlite` in the container, that is `$GAME_DATA/game.sqlite` on the host, in WAL mode.
Copy it with SQLite's online backup (a plain `cp` of a live WAL database can be torn):

```sh
sqlite3 "$GAME_DATA/game.sqlite" ".backup '/somewhere/private/game-before-godot-$(date +%Y%m%d-%H%M).sqlite'"
```

or stop the container (`docker compose stop game`) and copy the whole data directory, `-wal` and `-shm` included.

Check:

```sh
sqlite3 /somewhere/private/game-before-godot-*.sqlite "PRAGMA integrity_check; SELECT count(*), max(revision) FROM players;"
```

gives `ok`, and the same count as the live database. Keep the copy off the served folder and off the repository: it
holds every player's save. Take it **again right before step 5** (the switch); that later copy is the one a rollback
restores.

Rollback: none needed; this step changes nothing.

## Step 2. Teach `/_deploy` to take the archive (server)

After the merge, `deploy.yml` calls `/_deploy` as today (POST, `Authorization: Bearer <GitHub OIDC token>`, audience
`https://sworntotheend.michaelyklam.me`) but with a body and three headers:

| | |
| --- | --- |
| body | `godot-web.tar.gz`: the Godot export, files at the top level (no folder) |
| `Content-Type` | `application/gzip` |
| `X-Sworn-Build` | `godot-web` |
| `X-Sworn-Commit` | the commit it was built from (`GITHUB_SHA`) |
| `X-Sworn-Sha256` | the SHA-256 of the body |

The archive is also kept for 30 days as the run's artifact `godot-web` (Actions page of the run), for a look or a
manual deploy.

What the handler must do:

1. Check the token as today, and also its claims: `repository` is `False-Memory/roguelikegame`, `ref` is
   `refs/heads/main`, `workflow_ref` starts with `False-Memory/roguelikegame/.github/workflows/deploy.yml@`.
2. **If `X-Sworn-Build` is absent, do exactly what it does today** (the JavaScript game). This lets the new handler
   go live before the merge without changing anything: pushes to `main` before the launch carry no body.
3. With `X-Sworn-Build: godot-web`: cap the body (the archive was 13 MB when measured on 22 December 2026; 100 MB is a safe cap),
   check its SHA-256 against the header, and list it before unpacking: only regular files and folders, no absolute
   paths, no `..`, no links. It must hold `index.html`, `index.js`, `index.wasm` and `index.pck`.
4. Bring the repository checkout to `X-Sworn-Commit` (`git fetch && git checkout --detach <sha>`), so the copied
   assets match the build.
5. Make the new site in a fresh folder, for example `releases/<sha>/`:
   - the archive, unpacked at the top;
   - `music/` from `assets/music/*.mp3`;
   - `heroes/` from `assets/heroes/*.glb` (the `portraits/` folder is not needed);
   - `bosses/` from `assets/bosses/`, with its `models/` folder (the game asks for `bosses/models/<file>.glb`).
   Nothing else: not the old `index.html`, `src/`, `styles/`, `vendor/`, `cloud/`, `docs/`, `tests/` or `godot/`.
6. Swap it in as `GAME_ROOT` in one move, and keep the folder it replaces. The container mounts `GAME_ROOT` at
   start, so a symlink swap of that path is not seen inside; `rsync -a --delete --delay-updates releases/<sha>/
   "$GAME_ROOT"/` is close to one move and removes the JavaScript files from the served folder.

Check: a push to `main` before the merge still deploys the JavaScript game as before (step 2.2).
Rollback: put the old handler back.

## Step 3. Headers, cache and the `/api` proxy (server)

The Node service (`cloud/server.js`) serves `GAME_ROOT` and `/api/*` on one port, and the proxy sends the whole
host name to it. That stays as it is: `/api/config` and `/api/save` are the same for the Godot build, and
`GAME_ORIGIN` stays the site's address (the server checks `Origin` and the token's `azp` against it).

- **No cross-origin isolation headers.** Do not add `Cross-Origin-Embedder-Policy` or `Cross-Origin-Opener-Policy`.
  The build has no threads and needs neither; `require-corp` would block the Clerk sign-in scripts and the old
  site's bridge frame (`docs/godot/cloud.md`).
- **`.wasm` must be served as `application/wasm`** (needed for streaming compile). `.pck` as
  `application/octet-stream`, `.glb` as `model/gltf-binary`, `.mp3` as `audio/mpeg`.
- **Cache.** Today the service answers everything with `Cache-Control: no-store`, so every visit downloads
  `index.wasm` and `index.pck` again (36 MB together, measured on 22 December 2026). The owner, 22 December 2026:
  "36mb download is negligable, as long as it is deleted from the player's computers or kept within temp files and
  doesnt duplicated everytime it is opened". Both settings below meet that: with `no-store` the browser keeps no copy
  at all; with `no-cache` it keeps one copy in its own cache, replaced in place when a release changes the file,
  never one more copy per visit. So `no-store` may simply stay; `no-cache` saves the download on a return visit. The file names do not change between
  releases, so **never** `immutable` or a long `max-age` on them: a browser would mix an old `.wasm` with a new
  `.pck`. Recommended, set at the proxy (the cloud code is on hold, see CLAUDE.md, so not in `server.js` without the
  owner's yes):
  - `index.html`, `index.js`, `index.wasm`, `index.pck`, the worklets: `Cache-Control: no-cache` (the browser asks
    each time and gets `304` from the ETag the service already sends).
  - `music/`, `heroes/`, `bosses/`: `Cache-Control: public, max-age=86400`.
  - `/api/*`: unchanged (`no-store`).
- **Compression.** gzip or brotli at the proxy for `.wasm`, `.pck`, `.js`, `.html` (not `.mp3`).

Check (on the test copy's path of step 4, then on `/`):

```sh
curl -sI https://sworntotheend.michaelyklam.me/beta/index.wasm | grep -i 'content-type\|cache-control\|cross-origin\|content-encoding'
curl -s  https://sworntotheend.michaelyklam.me/api/config
```

Rollback: put the old proxy settings back; they do not touch saves.

## Step 4. Dry run with the developers' test copy (server, then we)

The owner, 22 December 2026, against a hidden test page: "using hidden pages on live sights could cause problems
incase someone figures out the url and logs into it causing them to lose all their progress in the current version.
What we could try is only allowing the dev's accounts to access a test/beta version, player Id from 0 to 10."

So the dry run uses a separate copy of the game, the **developers' test copy**: the export preset
"Web (developers)" (feature `dev_only`), built by every **Checks** run beside the players' build as the artifact
`godot-web-dev`. It is the same game with a gate in front:

- It opens on a page that says it is the developers' test version and offers only **Sign in**. The lobby stays
  hidden, no fight can start, the browser save is opened read only and nothing is sent to the cloud.
- After sign-in it asks the server for the player's number (`GET /api/save`, a read). Only numbers 0 to 10 get in
  (`dev_numbers` in `godot/data/web/cloud.json`, the same range as the browser game's auto-dodge in
  `src/fight/autododge.js`). Then the save is opened for writing and the game goes on as the players' build does.
- Any other account is told "This test version is open to the developers' accounts only. Nothing was changed" and
  can only sign out. Its cloud save, and the save in its browser, are not touched (checked by
  `tests/godot/cloud-check.cjs`, part "dev gate": nothing written, no `PUT`).

A stranger who finds the address therefore cannot lose anything. A developer who signs in **does** move their own
cloud save to the Godot version for good (see the top of this page): the browser game then refuses it. Use an
account you are willing to move, or make a fresh one and give it a number from 0 to 10 in the database.

1. Server: download `godot-web-dev` from the launch PR's latest **Checks** run and make a folder from it exactly as
   step 2.5 says, served at a path of the site, for example `GAME_ROOT/beta/` (`rsync --delete` in step 2.6 must
   then leave `beta/` alone, or be pointed at it). The game fetches its files beside the page, so it works on a
   path; it asks for `/api/config` and `/api/save` at the site's root, so it uses the real cloud.
2. Open it in a private window, not signed in: only the gate shows. Sign in with an account above 10: refused, and
   its `revision` in the database is unchanged.
3. A developer account (0 to 10) in a normal browser: the lobby comes up with the turning hero model; a fight
   starts and plays with music; the master appears as a model; the console shows no errors; the network tab shows
   `heroes/`, `bosses/models/` and `music/` answering 200 and no COEP header; after a run the server log shows
   `PUT /api/save 200`; a reload asks nothing; sign-out closes the gate again.
4. A phone or tablet: touch controls come up and a fight plays.

On the same address as the JavaScript game the copy reads that game's browser save (`mistbound.survival.v1`) on its
first start, the real first-start path players will take, and never writes it. The browser game's cloud code removes only its
own keys on sign-out and in cloud-only mode (`cloudDeleteLocalKeys` in `src/account/cloud.js`: the account, its
Undo, its unreadable copy and `.v0`), so it cannot remove the copy's `sworntotheend.*` progress either.

Rollback: delete `GAME_ROOT/beta/`.

## Step 5. The switch (we, then server watches)

1. Server: the new handler (step 2) and the proxy settings (step 3) are live. Fresh backup (step 1).
2. We: merge the launch PR into `main` (only after step 0). The push runs `deploy.yml`: checks, Godot tests and
   export (30 to 60 minutes, estimated: the Godot tests alone took 22 minutes on the owner's PC, measured), then `/_deploy` with the archive.
3. Check: the run is green; `https://sworntotheend.michaelyklam.me/` shows the Godot game; `curl -s / | grep -c
   index.pck` is 1; `index.wasm` is `application/wasm`; the served folder holds no `src/` or `styles/`.

Rollback before any player signed in: put the previous folder back as `GAME_ROOT` (step 2.6 kept it) and revert
the merge on `main` by a new commit (`git revert -m 1 <merge>`; never a force-push). After players signed in: see
the top of this page; restore the backup of step 5.1 or accept the loss.

## Step 6. The first real sign-in (server, with us)

The cloud check (`tests/godot/cloud-check.cjs`) uses a stand-in Clerk and a stand-in server. The real ones are first
met here. Right after the switch, the collaborator (or the owner) signs in with their **own real account**:

1. Sign in. The title shows "Player #000011" (their number). The question asked matches the save situation
   (cloud save found / existing local save).
2. Play one short run, back to the lobby. Server log: `PUT /api/save 200`. Database:
   `SELECT number, revision, json_extract(progress,'$.v') FROM players WHERE number = <n>;` shows the revision up
   by one and the Godot save version.
3. Reload: no question; the progress is there.
4. A second browser or device: sign in; the cloud save loads.
5. Sign out: the progress stays on the device.

Then for the first day, watch the server log for `401` (token or `azp` checks), `409` (two devices), `400` and
`413` answers to `/api/save`, and any player report of a lost save. A rise in any of them is a reason to stop and
look before more players move to the new version.

Rollback: as in step 5.

## The JavaScript game after the launch

- **Kept in the repository** as the reference the port is measured against: `index.html`, `src/`, `styles/`,
  `vendor/`, `tests/`. Its tests still run. It is no longer served at `/`.
- **No public fallback address for it** (recommended). A copy at, say, `/classic/` would ask the same `/api/config`
  and sign players in; for every player who has used the Godot build it would refuse the cloud save and offer the
  upload that overwrites it (see the top). A guest-only copy would need a change to `cloud/server.js` (on hold) or
  its own host name, where the players' browser saves are not. Instead, keep the last JavaScript release folder on
  the server for 30 days, ready for the swap-back of step 5.
- A player who wants their old browser save as a file can still use the Save page of the Godot build (Download).
