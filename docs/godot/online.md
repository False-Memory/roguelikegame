# Playing online: friends, guilds, rankings, co-op

What the owner asked for on 29 December 2026: friends, a guild, rankings "and most importantly the coop mode", for up
to four players, with foes that scale with the number of players and a setting that makes it very hard to survive far
from the others.

## What a player sees

The lobby's tenth page, **Fellowship** (key 0), needs a sign-in. A new player is asked for a name, and can roll one
(the lists are in `godot/data/view/online.json`, "names"). Its tabs:

- **Party**: gather one or join by a six-letter code or a friend's invitation; the host picks the stage, the
  Tribulation and the Sworn Bond; everybody else says they are ready; the host begins.
- **Friends**: ask by name or number, accept, see who is online, invite.
- **Sect** (guild in the code and on the server): found or find one, requests, notice, elders, leader. Up to 30 members.
- **Hero Roll** (the rankings): Renown, deepest Ascent floor, stages cleared, guilds; everybody or friends only.

## How a co-op fight works

Every game computes the whole fight itself. The server (`cloud/rooms.js`) only sends everybody the same setup and the
same numbered turns, 20 a second, each with what every player pressed. The fight is deterministic, so all games show
the same one; now and then they send a checksum, and a game that differs from the others is taken out.

- The numbers are in `godot/data/fight/coop.json` (foe scaling, the bond's reach and harm, the rescue, the choosing
  time). They are first guesses, to be tuned by play.
- With more players the Swarm (shown as Thousand-Blade Tide) brings more, more foes may stand at once, and when
  rival duelists come there is one for each living player. A level needs more qi, as everybody gets all of it.
- The party levels together; the fight waits for everybody's card, 20 seconds at most, then the first card is taken.
- A fallen hero gets up when a companion stands by them. The fight is lost when all are down.
- Everybody banks the party's run for their own hero. A player who leaves banks what there was.
- A broken connection has 60 seconds to come back; the game then catches up. The hero stands still meanwhile.
- No Vows, no Ascent and no pause in co-op. A guest may join a stage they have not opened themselves.
- An account plays in one window at a time: the newest sign-in. The other one's game stops behind a full screen
  (`AwayScreen`) that says so and offers "Play here", which sends the newer one away in turn. A party and a running
  co-op fight go to the newest window and are banked there; a run played alone stands still behind the screen. A window
  that comes back by itself (a broken line, a phone that slept) says `again` and does not take the account back.
- All games in a party must hold the same fight rules (`Online.build()`): a page left open over an update is told to
  reload.

## The code

| Part | Where |
| --- | --- |
| Rules | `godot/fight/coop.gd`, `coop_run.gd`; the hero a player brings: `godot/account/coop_loadout.gd` |
| Connection and state | `godot/view/online/online_link.gd`, `online.gd` |
| The fight on screen | `godot/view/online/coop_game.gd`, `coop_driver.gd`, `coop_hud.gd`; `godot/view/world/companions.gd` |
| The page | `godot/view/lobby/lobby_online.gd`; words in `godot/data/view/online.json` |
| The server | `cloud/online.js`, `social.js`, `rooms.js`, `wire.js` (`cloud/README.md`) |

## Trying it on one computer

`node cloud/dev-online.js` starts a server without sign-in. Two desktop games then join with
`-- --online=ws://127.0.0.1:8787/api/online --online-token="player 11"` (the other: `"player 12"`).

## Checks

- `node tests/godot/run.cjs coop`: the rules, and that two games given the same turns stay the same.
- `node --test cloud/online.test.js`: the server.
- `node tests/godot/coop-check.cjs`: whole games against the test server, without windows (friends, guild, party, a
  fight, a broken connection, leaving).
- `node tests/godot/coop-web.cjs --players=2`: the web build in two to four browsers, with frame times and pictures.

## What the live server needs

The container has to be built again from `cloud/` (new files, no new package or setting), and the proxy has to pass
WebSocket upgrades for `/api/online`. Until then the page says the online server cannot be reached; nothing else
changes.

## Known gaps

- The rankings show what each player's game reports: a cheater can report anything.
- Names are checked for length and letters only, and there is no tool yet to rename or remove a player. No chat.
- Rooms live in the server's memory: a server restart ends the parties and fights that are on.
