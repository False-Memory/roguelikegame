# What the web host must copy for the Godot build

The Godot web build (`godot/build/web/`, made from the "Web" export preset) packs the game's code, data, fonts,
pictures, ground paintings and foe models into `index.pck`. Three kinds of file are too large to pack and are
fetched from folders beside the page when the game needs them. The host must copy them there; a missing folder
does not stop the game, but what it holds is then not shown or heard.

| Folder beside the page | Copy from the repository | Size (measured 21 Dec 2026) | Read by | Without it |
| --- | --- | ---: | --- | --- |
| `music/` | `assets/music/*.mp3` | 63 MB | `godot/view/audio/music_player.gd` | composed music in place of the recordings |
| `heroes/` | `assets/heroes/*.glb` | 29 MB | `godot/view/lobby/hero_models.gd` (lobby and fight) | the heroes and rivals are capsules |
| `bosses/` | `assets/bosses/` with its `models/` folder (the game asks for `bosses/models/<file>.glb`) | 66 MB | `godot/view/world/master_view.gd` | the masters are plain cylinders |

The folder names are data: `folders.web` in `godot/data/view/lobby_scene.json` (heroes) and
`godot/data/view/master_look.json` (masters); the music's is in `music_player.gd`.

Files fetched one at a time and only when needed: a hero's model when the lobby first shows it, the stage's
master when a fight starts (an Ascent master when it is called), a stage's recording when it first plays.

Not to be copied for players: the "Web checks" export preset makes the same build with the look check's test
commands switched on (`godot/view/web_probe.gd`); it is for `tests/godot/` only.

The local test server (`tests/godot/serve-web.cjs`) serves the same three folders straight from `assets/`, so the
checks see what a host that copies them would serve.

On the desktop the same files are read from folders `music`, `heroes` and `bosses` beside the program, else from
the repository's `assets/` when run from the project.

## Sign-in and cloud saves

The web build signs in and syncs through the same server as the browser game (`cloud/server.js`), on the same
address. Served at `/`, it needs from the host exactly what the browser game needs: `/api/*` sent to the cloud
server (`/api/config` and `/api/save`), and that server's `GAME_ORIGIN` naming the site (it checks `Origin` and the sign-in token's `azp` against it). Nothing else changes.

No cross-origin isolation headers. The Godot build has no threads (`variant/thread_support=false`, and the
preset's `ensure_cross_origin_isolation_headers` is off), so it needs neither COOP nor COEP. Do not add
`Cross-Origin-Embedder-Policy: require-corp`: it would block the sign-in scripts from the Clerk issuer and the old
site's bridge frame unless those answered with CORP or CORS headers, which the page cannot control. Details:
`docs/godot/cloud.md`.
