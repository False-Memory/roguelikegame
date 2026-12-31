# Optional hosted saves

The game still works from a file. On a dedicated origin, the Node 22 service
serves a runtime-only directory and two endpoints. The Save page loads Clerk
only when the server supplies a publishable key. Google sign-in requires a
verified Clerk domain and a Google connection in the same instance.

Run `npm ci && npm test` here. The tests use temporary signing keys and
in-memory SQLite. For hosting, use `docker compose --env-file /path/to/settings up -d --build`
in this directory with these settings outside the checkout.

| Variable | Value |
| --- | --- |
| GAME_ORIGIN | Exact player-facing HTTPS origin, without trailing slash |
| GAME_NETWORK | Existing external Docker network shared with the proxy |
| GAME_ROOT | Absolute path to a dedicated runtime copy with index.html, scripts, styles, assets and vendor |
| GAME_DATA | Private persistent directory writable by container UID 1000 |
| CLERK_PUBLISHABLE_KEY | Public key for the selected instance. Leave empty for guest play |

Proxy the whole hostname to `sworn-game:3000`. Keep the database, configuration,
and checkout outside the served directory. No Clerk secret is needed. The API
verifies bearer sessions using the issuer's public keys and checks the origin.
Back up the database with SQLite's online backup API or stop the service before
copying the complete data directory.

## Player experience

Moving to a new origin requires exporting a file from the old Save page and
loading it on the new one. Sign in, then choose Compare saves to opt into sync
for this tab. Only account progress syncs. Graphics, sound and local undo stay
on the device. Sign-out leaves local progress on the device. On a shared
computer use separate browser profiles. A concurrent write pauses sync until
the player compares both versions again.

The first authenticated save lookup assigns a number starting at 11. Numbers
1–10 are reserved. On startup, the cloud service moves the legacy player #0
and their Fellowship records to #1 in one transaction. Back up the database
before rebuilding and restarting the cloud service to apply the migration.
Identity is the verified issuer and subject. Changing
Clerk instances creates separate player records. Saves are player-provided
snapshots and are unsuitable as trusted competitive scores.

## Playing online

`online.js` adds one WebSocket, `/api/online`, for signed-in players: friends, guilds, rankings and co-op rooms. The
proxy must pass WebSocket upgrades for that path. It needs no new setting and no new package. Its tables begin with
`online_`, in the same database as the saves, and it never reads or writes a save.

| File | What it does |
| --- | --- |
| wire.js | WebSocket framing: small text messages only |
| social.js | names, friends, guilds, rankings: tables and actions |
| rooms.js | co-op rooms, and the numbered turns every game in a fight gets |
| online.js | connections, sign-in, who is here, invitations |
| dev-online.js | the same without sign-in, on this computer only: `node dev-online.js` |

The server runs no fight. Every game computes the same fight from the same setup and turns (`godot/fight/coop_run.gd`),
and the server compares their checksums. Rooms live in memory: a restart ends the fights that are running. The
rankings hold what each player's own game reports, so they are not proof of anything.
