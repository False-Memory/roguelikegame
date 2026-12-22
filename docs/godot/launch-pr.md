# Launch PR draft: port into main

Title: **Replace the browser game at the live address with the Godot build**

---

@Michaelyklam, this PR makes the Godot build the game players get at `https://sworntotheend.michaelyklam.me/`.
**Please do not merge it yourself.** It needs your server steps first; the owner's side merges it once you say
they are done. The full plan, with a check and a rollback for each step, is `docs/godot/launch.md`.

## What changes for players

- `/` serves the Godot web build (Godot 4.8, no threads) instead of the JavaScript game.
- The same sign-in (Clerk) and the same cloud save (`cloud/server.js`, unchanged).
- The Godot build reads the JavaScript game's browser save on its first start and never writes or deletes it. It
  keeps its own progress under `sworntotheend.account.v1`; every key it writes is `sworntotheend.*`.
- A player whose account came from the browser game is welcomed once ("The game has been rebuilt"), then told what
  changed for their account. New players see no notice.
- **One-way, accepted by the owner on 22 December 2026:** the Godot build writes save version 6 (the JavaScript
  game reads only version 1). Once a player has synced from the Godot build, the JavaScript game cannot read their
  cloud save. Going back after that means restoring the database backup (losing what was earned since) or
  accepting the loss.

## What changes in the repository

- `.github/workflows/godot-web.yml` (new): on GitHub's machine, fetches the official Godot 4.8 editor for Linux and
  the export templates from godotengine's GitHub release, checks their SHA-512, runs the Godot test suites
  (`node tests/godot/run.cjs all`), exports the players' "Web" preset and uploads `godot-web.tar.gz` as the artifact
  `godot-web`. It also exports the developers' test copy ("Web (developers)" preset) as the artifact
  `godot-web-dev`, which is never sent anywhere. Nothing built is committed.
- `.github/workflows/deploy.yml`: the deploy job now waits for the JavaScript and cloud checks **and** the Godot
  tests and export, and sends the archive as the body of the existing OIDC-signed `/_deploy` call, with the headers
  `X-Sworn-Build: godot-web`, `X-Sworn-Commit` and `X-Sworn-Sha256`.
- `.github/workflows/checks.yml`: pull requests run the same Godot tests and export (nothing is sent).
- The JavaScript game stays in the repository as the reference. It is no longer served.

## Your steps (details in docs/godot/launch.md)

1. **Back up the save database** with SQLite's online backup, and check it (`PRAGMA integrity_check`, the player
   count). Take a second backup right before the merge.
2. **Change `/_deploy`**: with `X-Sworn-Build: godot-web`, check the token's `repository`, `ref` and `workflow_ref`,
   the body's SHA-256 and its file list; check out `X-Sworn-Commit`; build a fresh release folder from the archive
   plus `music/` (`assets/music/*.mp3`), `heroes/` (`assets/heroes/*.glb`) and `bosses/` (`assets/bosses/` with
   `models/`); swap it in as `GAME_ROOT` and keep the old folder. Without the header, keep doing what it does today,
   so the new handler can go live before the merge.
3. **Headers at the proxy**: no COOP or COEP (never `require-corp`); `.wasm` as `application/wasm`;
   `Cache-Control: no-cache` for `index.*`, or leave today's `no-store` (the owner is fine with the 36 MB download
   as long as it is not kept twice; neither setting duplicates it; the names do not change between releases, so
   never `immutable`),
   `max-age=86400` for `music/`, `heroes/`, `bosses/`; gzip or brotli for `.wasm`, `.pck`, `.js`. `/api/*` stays
   proxied to the cloud service as now.
4. **Dry run with the developers' test copy** from this PR's `godot-web-dev` artifact, at a path such as `/beta/`.
   It shows only a sign-in page until an account numbered 0 to 10 signs in; anyone else is refused and nothing of
   theirs is changed. A developer's own cloud save moves to the Godot version when they play it.
5. **Tell us when 1 to 4 are done.** We run the full tests on the merge commit and merge; the push deploys.
6. **Watch the first real sign-in** (your own account): welcome question, a sync (`PUT /api/save 200`), a reload with
   no question, a second device, sign-out. Then the server log for `401`, `409`, `400` and `413` for a day.

Rollback before any player signed in: put the kept folder back as `GAME_ROOT`, and we revert the merge with a new
commit. After players signed in: restore the backup, or accept the loss (see the top).

## Checked before asking for review

- [ ] Checks green on this PR, including "Godot tests and web export" (its first run on Linux)
- [ ] `node tests/all.cjs` on the merge commit: `ALL SUITES PASSED`
- [ ] On the owner's PC: `tests/godot/web-check.cjs`, `cloud-check.cjs`, `touch-check.cjs`, `swarm-check.cjs`,
      `look-check.cjs` pass
- [ ] Dry run with the developers' test copy done (step 4)

## Before launch (our side, open)

1. **The save keys: decided.** The owner, 22 December 2026: the Godot build uses the new name, not `mistbound`.
   Every key it writes is `sworntotheend.*`, on CLAUDE.md's never-rename list. It still reads the browser game's
   `mistbound.survival.v1` (and the earlier test builds' `mistbound.godot.preview.v1`) to carry progress over.
2. **The Godot tests have never run on Linux** (blueprint L1 was not done). This PR's Checks run is the first time.
   A failure there (fight maths, the `js` suite) must be fixed before the merge, not waved through.
3. **The browser checks are not in CI.** web-check, cloud-check, touch-check, swarm-check and look-check need a
   browser with a GPU (web-check fails below 60 fps). They must be run by hand on the launch commit.
4. **The real Clerk and the real server were never met by the Godot build**: cloud-check uses stand-ins. Step 6
   is the first test.
5. **Every visit downloads the whole game again**: `cloud/server.js` answers `no-store` for everything. The owner
   accepts this (22 December 2026): `no-store` keeps no copy on the player's computer. `no-cache` at the proxy
   (step 3) would save the download on return visits.
6. **Review findings still open**: C9 (server headers) and C11 (sign-in scripts loaded by major version, not pinned).
7. **Two tabs across the switch.** A player with an old JavaScript tab still open while the Godot build syncs gets a
   409 there (safe), but "Compare saves" in that tab finds the cloud save unreadable and offers to upload the old
   save over it. Not fixable on our side without touching the frozen JavaScript save code; the launch notice could
   tell players to close old tabs.
8. **Docs that describe the old setup**: `docs/godot/web-host.md` names `ALLOWED_ORIGINS`, but the server checks
   `GAME_ORIGIN`; CLAUDE.md and README.md say the game runs by opening `index.html` and that the deploy runs no game
   tests. To be updated with the launch.
9. **Save version wording**: this build writes version 6 (`godot/data/account/account.json`, since the hero
   rework); check it against the commit that is merged.
10. **Time per deploy**: each run downloads the 1.35 GB template archive (measured size) to use one 9.7 MB
    template, plus the Godot tests. A cache can come later; it is left out so that what is deployed is always built
    from files checked against the release's sums.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
