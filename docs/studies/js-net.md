**Answer for js-net: the JavaScript road for real-time co-op, guilds, leaderboards and events, run by a server**

## Lead

1. **The JavaScript road fits this vision.** It is the better road unless releasing on consoles becomes a firm goal. Its decisive strength is one language everywhere. The same fight code can run in the browser, in a desktop build and on the Node server that is in charge, with nothing written twice. The tools exist, are free and open source, and are proven in shipped browser games. Colyseus or plain WebSockets run the fight rooms. Nakama or Postgres handle accounts, friends, guilds, leaderboards and events. Electron makes the desktop and Steam build.
2. **Its real weak points:**
   - Consoles are effectively closed to it.
   - three.js r149 cannot be upgraded past r159 without switching to modules.
   - The Steam overlay inside Electron is unreliable.
   - The fight must be reworked for several heroes. That rework is needed on either road; on Godot it would be a rewrite on top of a port.
3. **When to decide:** before the first line of co-op networking code, meaning the multi-hero fight and the server room. Nothing in today's single-player work forces the choice. If the owner says consoles are a must, decide now, because that alone favours an engine.
4. **What to build into the single-player game now** (section 10): a fixed-step fight driven by input records, seeded randomness, a fight that loads without the page or the 3D view, stable ids, and a determinism test. Each piece is useful today (replays, bug reproduction, the run summary from judge.md), and none of it is thrown away later.

Every number is marked [measured], [cited] or [guessed]. I did not run Godot (not needed for this road). I did not build a server prototype.

---

## 0. What I measured in the game today

Script: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/js-net/snap.cjs`. It runs headless Edge with the 2D view, stage 0, every weapon granted, foes topped up to 220 and the hero kept alive. It took 20 samples over 10 s.

| Thing | Value |
|---|---|
| Live foes | average 194 [measured] |
| Effects | average 74, maximum 246 [measured] |
| Drops | average 298, maximum 382 [measured] |
| Hazards | average 13 [measured] |
| Fields per object | foe 24, effect 10, drop 7, hero (`p`) 59 [measured] |
| One naive JSON snapshot | about 107 KB: foes 75 KB, drops 24 KB, effects 8 KB, hero 0.9 KB [measured] |
| `tick()` time, one hero, this PC | average 0.30 ms, p95 0.5 ms, maximum 1.7 ms [measured, 432 ticks] |

A packed binary snapshot would hold, per foe: id, kind, x and y quantised, health byte and flags, about 9 bytes. Drops would be sent once when they appear and once when collected. Effects would be events the client draws itself. That gives about **2 to 4 KB per snapshot** [guessed]. At 15 snapshots a second that is **30 to 60 KB/s per player** [guessed]. Sending the game's objects as they are (107 KB × 15 a second) would be about 13 Mbit/s per player, so a hand-made compact encoding is mandatory.

**Coupling in the fight code** [measured by grep on the working tree; other agents are editing it]:
- `Math.random` appears 130 times in 21 files. game.js has 42 of them and arts.js 19.
- game.js has 22 references to the page or canvas and 42 to `r3…` 3D functions. land.js has 14 page references.
- The hero is one global `p`. About 1,950 `p.` references across all files (rough regex): arts.js 484, game.js 266, artsx4.js 132.
- `tick(dt)` in game.js reads global `keys`/`stick` through `runPlayer`. Level-up sets `state='choosing'`, and while it is set `tick` does not run, so the whole world stops.

## 1. Running the fight on a Node server

**Colyseus** [cited]:
- MIT licence, free to self-host with no player limits ([pricing](https://colyseus.io/pricing/)).
- Current line is 0.17, released February 2026: automatic reconnection and a new `defineServer()` ([blog](https://colyseus.io/blog/)). A 0.18 is reported by a third party, not confirmed.
- 0.16 added `StateView` (per-client filtering, the building block for sending each player only what is near them) and experimental WebTransport ([0.16 notes](https://colyseus.io/blog/colyseus-016-is-here/)).
- Colyseus Cloud starts at $15 a month per location and has no free tier.
- What it takes off the team: rooms, matchmaking, joining by code (friend invites), reconnection, scaling across processes with Redis, and automatic delta state sync.
- What it does not: its Schema sync tracks per-field changes on decorated classes. 220 moving foes plus shots, re-encoded 20 times a second, is the worst case for that model, and the game's plain objects would have to be mirrored into Schema classes. For the foe swarm I would use Colyseus for rooms and lifecycle, and send the swarm as a hand-packed binary message [guessed].

**Plain WebSockets** (the `ws` or uWebSockets.js library) with hand-written snapshots: less framework, more code to write. Rooms, reconnection and matchmaking would be built by hand. Hordes.io, a browser MMORPG made by one person in Node, started on Socket.io with JSON. Its author later moved to uWebSockets with his own serialisation "to send much data at a fraction of the cost" ([interview](https://www.webgamedev.com/interviews/dek-hordes)). That is the same lesson as the 107 KB measurement above.

**How shipped action games do it** [cited]:
- **Snapshots plus deltas against an acknowledged baseline, with quantised positions** ([Gaffer On Games, Snapshot Compression](https://gafferongames.com/post/snapshot_compression/)).
- **Interest management**: send each client only what is near it. Colyseus `StateView` does this.
- **Seeds and inputs**: send seeds and inputs for parts every client can work out alone ([State Synchronization](https://gafferongames.com/post/state_synchronization/)).

What I recommend here [guessed]:
- The server sends packed snapshots of foes at 15 to 20 Hz.
- Drops and long-lived hazards go as appear/vanish events.
- Hits, explosions and particles go as small events, and each client draws its own effects.
- Weapon shot patterns can come from a seed, so the client draws them without receiving every shot.

**Several rooms in one process with the game's one global scope.** Node's `vm.createContext` gives every room its own set of globals. The classic scripts could then be loaded once per room unchanged. The other choice is one worker thread per room or per core. This is **untested**. Experiment: load data.js, figures.js, arts*.js and game.js into two `vm` contexts in Node 24 with a stub `document`, then tick both 10,000 times, recording memory per context and time per tick.

## 2. Transports in browsers today

- **WebSocket**: works everywhere and from every host. It is TCP, so one lost packet holds back the ones behind it, which shows as stutter on poor Wi-Fi.
- **WebTransport**: in every major browser since Safari 26.4 (March 2026), about 92% of users ([caniuse](https://caniuse.com/webtransport)). The server side is the weak part: Colyseus support is still marked experimental, and it needs an HTTP/3 stack.
- **WebRTC data channels**: unreliable, UDP-like delivery to a Node server through [geckos.io](https://github.com/geckosio/geckos.io). It needs open UDP ports, and a relay (TURN) server for strict networks.

For a co-op game against computer-run foes, nobody gains from a late packet the way they do in player-versus-player. **Start on WebSocket.** Keep message encoding separate from the transport so WebTransport can be added later without changing game code [guessed].

## 3. Feel at 80 to 150 ms of delay

The standard technique ([Gambetta, client prediction and reconciliation](https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html); [Valve, Source multiplayer networking](https://developer.valvesoftware.com/wiki/Source_Multiplayer_Networking)) has three parts:
- The **local hero moves at once** from local input. When the server's view of the hero arrives, the client replays the inputs the server has not yet seen.
- **Foes and the other heroes are drawn about 100 ms in the past**, smoothed between two snapshots.
- **Your own shots and hit flashes are shown at once** and settled by the server.

In player-versus-environment co-op it is acceptable to trust the client's own position within a speed limit the server checks. That feels perfect and costs little cheat protection [guessed].

What a co-op survivors-like needs beyond the netcode (design, not networking):
- **Level-up choices cannot stop the world.** Today 'choosing' pauses everything. With four players that means constant pauses. Choices must be made while the fight runs, or by a timed shared pause.
- XP sharing, drop ownership (personal loot avoids fights over pickups), revive and downed rules, and foe counts and health scaled to the number of players.
- Damage numbers and screen shake for other players' weapons need limiting.

## 4. Server capacity and cost

Node runs one main thread per process, so use one process or one worker per core. Published figures [cited]:
- Colyseus FAQ: a 1 vCPU server handles "1,000 to 2,000 connections for simple games, fewer for large state" ([FAQ](https://docs.colyseus.io/faq)).
- A load test found one busy combat room (about 45 players, 66 mobs) used a whole process. CPU sets the limit, not memory ([TechHive](https://www.techhivelabs.net/blog/game-server-scaling)).
- The maintainer reports 57k connections on 16 vCPU for a light game ([issue #794](https://github.com/colyseus/colyseus/issues/794)).

My estimate [guessed]:
- 0.3 ms per tick with one hero. Four heroes with full builds might take about 1 ms. Add snapshot packing for 4 clients.
- At 30 Hz that is 3 to 5% of a core per room, so about **15 to 25 rooms (60 to 100 players) per core**, leaving headroom.
- Garbage-collection pauses are a risk. `tick` builds new arrays every step (`foes=foes.filter`, `effects=effects.filter`). Many rooms in one process add up those pauses.
- Experiment: run 25 rooms in one process for 10 minutes and record tick p99 with `--trace-gc`.

**Bandwidth is the bigger bill**, not CPU. 1 player at 30 KB/s comes to about 78 GB a month of continuous play [guessed from the estimate above]. Unit prices [cited]:
- **Hetzner**: CAX Arm plans €5.99 to €40.99 a month after the 2026 increases. Each server includes 20 TB of EU traffic, and extra traffic costs €1/TB. CAX/CX were reported sold out in autumn 2026 ([Northflank](https://northflank.com/blog/hetzner-cloud-server-price-increases), [trackvps](https://trackvps.com/hetzner-cloud-pricing)).
- **Fly.io**: $2.19 a month for its smallest shared machine, $0.02/GB egress in North America and Europe, no free tier ([Fly pricing](https://fly.io/pricing/)).
- **Oracle Always Free**: now 2 Arm OCPU / 12 GB (halved in 2026), with 10 TB egress ([InfoQ](https://www.infoq.com/news/2026/07/oracle-cloud-free-tier-limits/)).

Monthly cost for the fight servers alone [guessed totals from the cited unit prices; the social back end adds about €10 to 50]:

| Players online at once | Cores | Traffic a month | Hetzner (EU) | Fly.io |
|---|---|---|---|---|
| 100 | 2 to 4 | about 8 TB | €11 to 25 (one CAX21/31, traffic included) | about $170 to 200 |
| 1,000 | 20 to 40 | about 78 TB | €150 to 300 (3 × CAX41, about 18 TB extra) | about $2,000 |
| 10,000 | 200 to 400 | about 780 TB | €1,500 to 3,000 | about $20,000 |

At 100 players, the Oracle free tier might cost €0 but has little headroom and sign-up risk. Halving the snapshot size or rate roughly halves the traffic column.

**Vendor risk** [cited]: Hathora, a game-server host, was bought and shut its game hosting on 5 May 2026. Stormgate had to rush out an offline mode ([Game Developer](https://www.gamedeveloper.com/business/stormgate-rushing-offline-mode-after-losing-server-access-to-an-ai-company)). Prefer open-source pieces that can move between hosts.

## 5. A standalone program, Steam and phones

**Electron** [cited]:
- It ships its own Chromium, so WebGL behaves exactly as in Chrome. Installer about 115 MB ([dawloom](https://dawloom.com/blog/electron-alternatives/)).
- Auto-update through electron-updater from GitHub Releases is free.
- The Steam overlay through steamworks.js is unreliable: open issues [#97](https://github.com/ceifa/steamworks.js/issues/97) and [#102](https://github.com/ceifa/steamworks.js/issues/102). Achievements, friends and invites through the Steam API do work.
- Steam networking through steamworks.js: **not checked**.

**Tauri**: far smaller download. But it uses the system's web view. On Windows that is Chromium (WebView2), which is fine. On Linux it is WebKitGTK, where WebGL can drop to a slow path ([deskifier](https://www.deskifier.com/blog/electron-vs-tauri-vs-nwjs-for-html5-games)). Use Electron for Steam.

**Signing the Windows program**: Azure Artifact Signing costs $9.99 a month, but individuals can sign up only in the US and Canada ([licenseseat](https://licenseseat.com/azure-trusted-signing)). The Apple developer fee ($99 a year) and the Steam Direct fee ($100) are from memory, **not re-checked**.

**Shipped games that took this road** [cited]:
- **Cookie Clicker on Steam** is "an electron wrapper around the HTML game", with Greenworks for Steam ([Orteil](https://orteil42.tumblr.com/post/659056422845333504/so-ive-spent-the-past-day-reading-over-everyones), [SteamDB](https://steamdb.info/app/1454400/linked/)).
- **CrossCode** runs on NW.js. For consoles its makers had to build a compiler that turns the JavaScript into C++. For their next game they rewrote the code base in TypeScript "to simplify ports for consoles" ([summary with sources](https://en.wikipedia.org/wiki/CrossCode), [Radical Fish](https://www.radicalfishgames.com/?p=6892)).
- **Vampire Survivors** was Phaser/JavaScript until version 1.6, then moved to Unity in August 2023 for performance and to reach more platforms ([Wikipedia](https://en.wikipedia.org/wiki/Vampire_Survivors), [GamesRadar](https://www.gamesradar.com/vampire-survivors-dev-asked-if-hell-ever-use-unity-again-lol-no-thank-you/)). This is the closest example to this game, and the warning to take from it.
- **Hordes.io** is a browser MMORPG built in JavaScript by one person over about 10 years. It moved from three.js to the lower-level OGL library for speed ([interview](https://www.webgamedev.com/interviews/dek-hordes)).

**Phones**: the web page already runs on phones. An installed home-screen app on iOS keeps its storage if used regularly. iOS has no background running, and push works only for installed apps ([PWA guide](https://progressivewebapps.com/blog/pwa-myths-debunked-12-misconceptions-checked/)). Store releases need a wrapper such as Capacitor, **not checked here**. Phone performance at 220 foes in 3D is the real limit; see the mobile suites, not re-measured.

## 6. Accounts, friends, parties, guilds, leaderboards, events, chat

**Nakama** [cited]:
- Apache-2.0, version 3.42.0 (November 2026). It covers accounts, friends, groups (guilds), chat, parties, a matchmaker, leaderboards, recurring tournaments (events) and notifications. Self-hosted on Postgres ([release notes](https://heroiclabs.com/docs/nakama/getting-started/release-notes/)).
- Clustering across several machines is Enterprise-only. One node is free.
- Its TypeScript runtime is the goja engine: ES5, no Node APIs, no async, no setTimeout ([docs](https://heroiclabs.com/docs/nakama/server-framework/typescript-runtime/), [forum](https://forum.heroiclabs.com/t/typescript-nakama-runtime-does-not-support-async-functions-for-custom-rpcs/5209)).
- So it **can** run small checked actions: reward caps, guild rules, event payouts. It **should not** run the 60 Hz fight. The game's code is ES2015+, and goja is an interpreter, likely many times slower than V8 [guessed].

The JavaScript-road set-up is then:
- **Nakama** for the social side, with its JavaScript client.
- **A Node room server** (Colyseus or plain) running the real fight.
- At the end of a run, the room server reports the run summary to Nakama through a server-to-server call.

The alternatives:
- **Colyseus plus Postgres plus hand-written code** for guilds and leaderboards: more code, but one Node stack.
- **Supabase**: Apache-2.0 and self-hostable. Auth, Postgres and realtime are included; the free tier pauses after 7 idle days (prior report). Guilds and leaderboards would be tables you design.

All of these are free when self-hosted.

## 7. Keeping old versions away from players

- **Web**:
  - Each build gets a version number. The client sends it when connecting, and the server refuses mismatches with "reload". Serve index.html with `Cache-Control: no-cache`, and give the game files version names or `?v=` so the browser cannot mix old and new files.
  - With no build step today, this means a small stamping script at deploy time [guessed].
  - The server also rejects saves and actions written by an older protocol. Old saves still go through the upgrade steps in judge.md.
- **Electron**: check for updates at start and block online play until updated. The server version check is the real lock either way.
- **Steam**: Steam updates the game itself.
- Single-player offline play from an old copy cannot be stopped. It simply earns nothing the server accepts.

## 8. Cheating

**A server-run fight stops:**
- invented rewards, kills or damage;
- being unkillable;
- spawning items;
- speed hacks, if the server checks movement;
- edited saves, once the save lives on the server.

**It does not stop:**
- bots and auto-play (a survivors-like is half automatic already);
- multiple accounts and trading between them;
- abuse of genuine rule bugs;
- stolen accounts;
- clients that show hidden information (harmless in co-op).

**Cheap things to add first** [guessed order]:
1. Reward caps per run and per day, applied on the server.
2. Plausibility checks on the run summary, for example kills no higher than the most foes that could have spawned in that time.
3. Keep the seed and input log of any run above a threshold, and replay it on the server.

Replay has a catch. JavaScript's Math.sin, cos and exp may differ in the last bits between engines. The spec calls them "implementation-approximated" (from my knowledge of the standard, not re-checked). So replays must be checked on the server's own Node version, and client and server can drift in co-op, which snapshots correct anyway.

Single-player offline runs stay unprovable until rewards come only from server-run or replayed runs.

## 9. Judgement: weak points and strong points

**Weak:**
- **Consoles.** Both precedents (CrossCode, Vampire Survivors) needed a compiler or an engine move. If Switch or PlayStation becomes a goal, this road costs a rewrite then.
- **three.js r149 is 38 releases behind r187** (October 2026, [Wikipedia](https://en.wikipedia.org/wiki/Three.js)). The classic `three.min.js` file was removed in r160 ([migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)), so upgrading means ES modules. From memory, modules do not load from `file://` in Chromium, not re-checked. An online game is served over HTTP anyway, so this matters less later, but it is a real job.
- **One global scope** makes the multi-hero rework riskier. Any of the 1,950 `p.` uses can hide an "only one hero" assumption. Running several rooms per process depends on the untested `vm` approach.
- **The fight rework for several players** is large: weapons, pickups, XP, level-up flow and the director. It is needed on either road. On this road it changes existing code and keeps about 70 weapons; on Godot it comes on top of a full port.
- The Electron Steam overlay is flaky, and the desktop download is over 100 MB.
- There are no ready-made engine networking tools. Snapshot packing, interpolation and prediction are about 1 to 3k lines written by hand [guessed]. Libraries such as @geckos.io/snapshot-interpolation help.

**Strong:**
- One language from browser to server to desktop. Balance changes are made once.
- The account rules already load in Node (prior report).
- Free, open, self-hostable parts at every layer.
- Web distribution: no install for friends joining by link.
- AI coding agents are fluent in this stack.
- Shipped examples show it works at hobby-to-indie scale.

## 10. Build these into the single-player game now (worth it on either road)

1. **A fixed fight step driven by input records.** `runPlayer` reads `{move x, move y, dash}` for the tick from a buffer, not `keys`/`stick` directly. Later the server fills that buffer for each player.
2. **Seeded randomness.** Replace the 130 `Math.random` calls with a fight random stream seeded per run, and a separate cosmetic stream for effects only. This also gives replays and reproducible bug reports.
3. **Fight separate from drawing.** game.js, arts*.js, ascent.js, terrain.js and land.js must load in Node with no `document` and no `r3…`. Drawing reacts to `gameEmit` events and state.
4. **Stable ids** on foes, drops, hazards and shots, which snapshots need.
5. **A determinism test in the suites.** Run a seeded fight headless twice from the same input log and compare a checksum of the world.
6. **The run summary from judge.md stage 1**, plus a format version number. Later it also carries the seed and the input-log reference.
7. **A rule for new code:** weapons and passives take their owner hero as an argument rather than reading `p`. Do not convert all 1,950 uses now; just stop adding new ones.
8. **Level-up choice as data** (`offer → pick` messages), so a shared or non-pausing choice can replace the pause later.

None of these needs a server, and none is thrown away if the owner later picks Godot: the design carries over, though the code would not.

**Not checked:** a server prototype; Steam networking in steamworks.js; Capacitor; phone frame rates; the `vm` multi-room load; GC under many rooms; Apple and Steam fees.