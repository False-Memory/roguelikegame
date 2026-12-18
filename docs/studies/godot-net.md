**Godot for real-time co-op and online play (label godot-net)**

**The answer.** For this vision, Godot's main gain is one thing: the same GDScript fight code can run as a headless server. Little else of the co-op and online work gets easier.
- **Godot's built-in sync is not made for 220 foes.** It sends one message per object. A co-op survivors-like with 220 foes and hundreds of shots needs a hand-made batched snapshot stream. Shipped games with many enemies do exactly that or something more radical:
  - Slay the Spire 2 runs no Godot multiplayer at all.
  - Vampire Survivors splits the enemies among the players and corrects their positions once a second.
- **Social features are not Godot features.** Guilds, leaderboards, events, chat, friends, parties and accounts come from a separate back end such as Nakama or W4 Cloud. Nakama works with the current JavaScript game just as well.
- **Web play limits Godot.** Steam and Epic plugins, C#, and raw UDP all drop out, so the transport is WebSocket or WebRTC on either engine.
- **Server cost.** GDScript is an interpreter with no JIT, so a server fight in GDScript will cost several times the processor time of the same fight in JavaScript on Node [guessed; no direct benchmark found].

My judgement: Godot does not decide whether co-op is possible. What decides it is building a fight that runs without drawing, on a fixed tick, with seeded randomness and commands as input. That work is needed on either road.

Every figure is marked [measured], [cited] or [guessed]. Godot was not run.

---

### 0. What I measured in our game (headless Edge, live game files, 17 Dec)

Script: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/godot-net/net.cjs`. It is adapted from `simloops/meas.cjs`. Stage 0, hero 0, a maxed account (the build ended with 4 weapons and no unions), foes topped up to 220 every tick, boss present, 1,200 timed ticks.

**Cost of one tick [measured]:**
- `tick(1/60)` with one player and 220 foes takes **0.39 ms** on average (median 0.30, p95 0.9, max 1.6).
- That is JavaScript on V8, which is the same engine as Node.

**What was alive, averaged over 20 samples [measured]:**

| | foes | shots | effects | drops |
|---|---|---|---|---|
| average | 175 | 34 | 406 | 597 |
| maximum | 219 | 47 | 425 | 738 |

The drops figure goes past the 380 cap named in the brief, probably because my harness resets the hero's XP every tick. I did not look into it.

**Size of a compact snapshot [measured counts, guessed bytes per object]:**
- Assumed sizes: 8 bytes per foe, 7 per shot, 6 per drop.
- Average **5.2 KB**, maximum **6.3 KB**. Drops make up two thirds of it.
- Foes alone: about **1.4 KB**.

**Same seed gives the same fight [measured]:**
- Two pages ran with the same seeded `Math.random` and a fake clock.
- After 1,800 ticks they were **identical**.
- So replay or lockstep is possible inside one JavaScript engine today.

Not tested: different browsers, 4 players, late-game builds with unions (more shots).

---

### 1. Godot's high-level multiplayer API

**What it is.** Godot 4.8 is current stable (docs header "Godot Engine 4.8") [cited]. The high-level API gives you:
- `@rpc` functions with three modes: reliable, unreliable and unreliable-ordered. Reliable "has a significant performance penalty" [cited].
- Per-node authority, which belongs to the server by default.
- Channels, and a hook for checking a player when they connect.
- The docs advise: "treat all client input as untrusted" and "use server-authoritative logic" [cited: [High-level multiplayer](https://docs.godotengine.org/en/stable/tutorials/networking/high_level_multiplayer.html)].

**MultiplayerSpawner and MultiplayerSynchronizer:**
- Each synchronizer copies chosen properties of one node from its authority to the other players. It can send every time (`replication_interval`) or only when values change (`delta_interval`).
- It has per-player visibility through `set_visibility_for` and `add_visibility_filter`, which is basic interest management [cited: [MultiplayerSynchronizer class](https://docs.godotengine.org/en/stable/classes/class_multiplayersynchronizer.html)].
- It cannot send Objects or Resources [cited].
- The docs give no limits on how many objects it can handle.

**What it does well.** A few players, a few dozen networked objects, and quick prototypes.

**Known limits with hundreds of objects:**
- **One message per synchronized node.** A developer with about 1,000 enemies, each with its own synchronizer, got "Buffer payload full! Dropping data" on the web at under 2 MiB/s, because "each RPC has too much overhead". No built-in batching exists. He ended up writing his own snapshot stream, `RealmSnapshot.gd`: one packet with a 16-bit foe count and tick, then about 6 bytes per foe (quantized position, heading, flags), with smoothing on the client. He also dropped netfox over its complexity [cited: [Godot forum, Aug 2025 to May 2026](https://forum.godotengine.org/t/how-to-batch-multiplayersynchronizer-updates-on-nodes/120483)].
- **Many separate missions in one server process are not designed in.** The proposal for "rooms" has no design or code. A Godot maintainer suggested one headless process per room instead [cited: [proposals #9110](https://github.com/godotengine/godot-proposals/discussions/9110)].
- **Visibility filters are run by Godot every frame unless you switch them to manual updates.** One project did this to avoid the cost [cited: [slopocalypse PR #586](https://github.com/Saturate/slopocalypse/pull/586)].
- **Bandwidth figures in blogs are not benchmarks.** One blog says synchronizers work for 2 to 16 players [cited, weak source: [StraySpark](https://www.strayspark.studio/blog/godot-4-multiplayer-networking-authoritative-server)].

**What shipped games with many enemies do instead:**
- **Vampire Survivors online co-op** (not Godot; built with the coherence SDK):
  - Each client owns a share of the enemies ("400 enemies, four players, each client owns 100").
  - Every client runs all enemies at 60 Hz locally. Enemy positions are synced at **1 Hz** and only nudge the local copy.
  - Enemy targets are sent only when they change. The host creates pickups.
  - UI events go as ordered commands.
  - "Coherence can tolerate a fairly wide margin of desync."
  - There is no server-side checking [cited: [coherence case study](https://coherence.io/blog/tradecraft/vampire-survivors-online-coop-case-study)].
- **Slay the Spire 2** (Godot 4 fork, C#, 4-player co-op):
  - The developer who built its co-op writes that the code "isn't structured in a way that suits Godot's built-in multiplayer". Godot nodes are only the visuals, and "they didn't use any of Godot's multiplayer features" [cited, from search summary: [straypixels.net](https://straypixels.net/sts2-multiplayer-timeline/); the page itself returned 403 to me].
  - An unofficial reading of the decompiled code describes a deterministic command pipeline over Steam/ENet [cited, weak: [DeepWiki](https://deepwiki.com/2147211690/SlaytheSpire2)].
  - Co-op is Steam friends only, with no matchmaking [cited: [Mega Crit FAQ](https://www.megacrit.com/faq/)].

**Three ways to do it:**

| Pattern | What it means |
|---|---|
| (a) Server-run fight plus batched, quantized snapshots | Delta-compressed, with only nearby objects per player |
| (b) Seeded, deterministic simulation | Inputs or commands are exchanged; everyone simulates |
| (c) Exact state for players; seeds and rare corrections for foes | Shots are sent as "spawn" events, not positions |

Effects (406 alive in our measurement) are cosmetic and should never be sent. Drops should be spawn and despawn events.

**Rough bandwidth for (a) [guessed from measured counts]:**
- Foe snapshots at 20 Hz: about 1.4 KB × 20 ≈ **28 KB/s (≈0.22 Mbit/s) per player** before delta compression.
- About 0.9 Mbit/s out of the server for a 4-player mission.
- Affordable, but only if hand-built. Godot's per-node synchronizers will not produce this.

### 2. Transports: browser and desktop players in one mission

**What the web export can use:**
- Only HTTP, the WebSocket client and WebRTC: "Low-level networking is not implemented due to lacking support in browsers" [cited: [Exporting for the Web 4.8](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)].
- So ENet (UDP) cannot reach browser players.
- A browser cannot host. The server must be a native headless process [cited: [slapjam](https://slapjam.ai/news/godot-web-multiplayer-websocket-webrtc/)].
- Tabs in the background pause `_process`, which "can cause networked games to disconnect" [cited, same docs]. Reconnecting with a full snapshot is a must.

**WebSocket (`wss://`)**
- **Simplest choice:** desktop and web clients can both use it, so everyone shares one server.
- **TLS:** needed, because an https page cannot open plain `ws://` [cited: [Harlepengren](https://harlepengren.com/from-local-to-online-building-browser-compatible-godot-multiplayer-game/)]. A free certificate behind a proxy is enough.
- **Packet loss:** it runs over TCP, so one lost packet holds up the ones behind it. One source reads the engine code as ignoring "unreliable" over WebSocket and sending everything reliable and in order [cited, third-party: [zawodev research](https://github.com/zawodev/zawosite-v3-react/issues/5)].
- **Latency cost [guessed]:**
  - On good connections, about the same as UDP.
  - With packet loss, stalls of one round trip or more.
  - For co-op against AI foes, an interpolation buffer of about 100 to 150 ms hides most of this.

**WebRTC data channels**
- These give true unreliable delivery.
- Talking to a Godot server also needs:
  - the `webrtc-native` GDExtension on the server;
  - a signalling server;
  - STUN, and TURN for players behind strict networks [cited: [webrtc-native](https://github.com/godotengine/webrtc-native/releases), [WebRTCPeerConnection docs](https://docs.godotengine.org/en/stable/classes/class_webrtcpeerconnection.html)].
- **Recent bug reports** (third-party, October 2026, against Godot 4.3 to 4.7.2):
  - Godot's own WebRTC peer may misspell the option `maxPacketLifeTime`, so its default "unreliable" channels may not be unreliable.
  - The web build dropped "reliable" snapshots when its buffer filled [cited: [signal-fish #403](https://github.com/Ambiguous-Interactive/signal-fish-client-godot/issues/403), [#442](https://github.com/Ambiguous-Interactive/signal-fish-client-godot/issues/442)].
  - Another developer: WebRTC client-server connections "silently die consistently after some time" [cited, forum anecdote via [slapjam](https://slapjam.ai/news/godot-web-multiplayer-websocket-webrtc/)].
- **TURN cost:** Cloudflare TURN is $0.05/GB after the first 1,000 GB a month free [cited: [Cloudflare Realtime pricing](https://developers.cloudflare.com/realtime/sfu/platform/pricing/)].

**WebTransport** (UDP-like, browser to server)
- Browser support is broad as of 2026 [cited, commenters in the proposal].
- Godot core does not support it. The proposal is open and a third-party extension exists [cited: [proposals #3899](https://github.com/godotengine/godot-proposals/issues/3899)].

**Recommendation.** Use WebSocket for every client in the first co-op version, on both engines. The transport choice is the same for JavaScript and Godot; neither engine has an advantage here.

### 3. Dedicated servers: cost and capacity

**Export.** Godot exports a dedicated server: `--headless`, the `dedicated_server` feature tag, and visuals stripped from the package. A systemd service is advised on Linux. The docs give no memory or processor figures and do not cover running several instances [cited: [Exporting for dedicated servers](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_dedicated_servers.html)].

**Memory and processor per instance [cited]:**
- An empty headless project uses about 111 MB per process.
- One team (Godot 4.3) measured:
  - **190 MB and 55% of a core** with the full game scene running headless;
  - **94 MB and 5% of a core** with a lean simulation-only scene at 60 Hz.
- Their lesson: never run the client's main scene on the server.
- They chose one process per match (crash isolation) and estimated about 90 MB per match process [cited: [CraterBowl #166](https://github.com/bpenwell/CraterBowl/issues/166)].
- Several sessions in one process can be done through `set_multiplayer` on a subtree, but that loses the use of extra cores. A maintainer recommends one process per room [cited: [#9110](https://github.com/godotengine/godot-proposals/discussions/9110)].

**How many 220-foe fights fit on a core in GDScript:**
- No benchmark of GDScript against JavaScript exists that I could find.
- Cited ratios are weak and vary widely:
  - C# 2 to 10 times faster than GDScript [cited, mixed blogs: [issue #36060](https://github.com/godotengine/godot/issues/36060), [StraySpark](https://www.strayspark.studio/blog/gdscript-vs-csharp-godot-2026-choosing-scripting-language)];
  - C++ GDExtension 40 to 100 times faster [cited: [PR #70838](https://github.com/godotengine/godot/pull/70838)].
- My estimate [guessed]:
  - GDScript is 3 to 10 times slower than V8 for this kind of loop.
  - Our measured 0.39 ms single-player tick in V8 becomes about 1 ms for 4 players (more weapons and shots) [guessed].
  - That is about **3 to 10 ms per tick in GDScript**, or 18 to 60% of a core at 60 Hz, half that at a 30 Hz server tick.
  - **Roughly 1 to 5 missions per core in GDScript, against roughly 10 to 30 in JavaScript on Node.**
  - This needs the experiment in section 9.

**When GDScript is too slow, the usual fixes:**
- **C#:** but "Projects written in C# using Godot 4 currently cannot be exported to the web". The tracking issue was locked in June 2026 with "the foundation is evaluating solutions" [cited: web docs; [#70796](https://github.com/godotengine/godot/issues/70796) via search].
  - C# only on the server is possible, but then the fight is written twice (GDScript client, C# server), which removes the one Godot advantage.
- **C++ GDExtension:** it works in web builds only with cross-origin isolation headers [cited: web docs]. And it is C++, a hard language for AI agents run by a non-programmer.

**Hosting cost [cited prices, guessed load]:**
- **A small VPS:** Hetzner CX23 at about €5.49 a month plus €0.50 for an IPv4 address, 20 TB of traffic included [cited: [DEV review](https://dev.to/rozoomnews/hetzner-cloud-review-2026-four-years-three-servers-and-every-bill-explained-26kn)].
  - Its 2 vCPU and 4 GB size is from memory, not re-checked.
  - By memory, about 30 Godot processes at about 100 MB each; by processor, 2 to 10 GDScript missions at once [guessed].
- **Edgegap**, billed per use: $0.00115 per vCPU-minute [cited: [Edgegap glossary](https://edgegap.com/glossary/headless-server)].
  - A 20-minute mission at half a vCPU is about **$0.012** [guessed load].
  - Edgegap is now netfox's official hosting partner [cited: [Edgegap blog](https://edgegap.com/blog/netfox-and-edgegap-dedicated-server-hosting-for-godot-multiplayer-games)].

### 4. Client prediction, lag compensation and rollback

**What exists:**
- **netfox** (MIT, Fox's Sake Studio):
  - Features: a shared network clock, `RollbackSynchronizer` (the client predicts, the server corrects), interpolation, input-free rollback nodes for NPCs, a rewindable random generator, and noray relay support.
  - Latest v1.49.12, 23 November 2026; about 1.2k GitHub stars; a handful of Steam games (Bubble Battle, Chrome Carnage, Nitro Turtles and others).
  - The internals are being reworked (new "server" singletons, diff states).
  - The docs make no web or performance claims, and the examples "may or may not work" outside Godot 4.1.
  - Rollback cost grows with nodes × ticks replayed. Godot physics cannot be rewound (it needs the Rapier add-on or a custom engine build).
  - A forum user reports it has interpolation bugs being worked on.
  - [cited: [netfox docs](https://foxssake.github.io/netfox/latest/), [GitHub](https://github.com/foxssake/netfox), [Asset Store](https://store.godotengine.org/asset/foxssake/netfox/), [DeepWiki summary](https://deepwiki.com/foxssake/netfox/3.1-netfox-core), [forum](https://forum.godotengine.org/t/how-to-batch-multiplayersynchronizer-updates-on-nodes/120483)]
- **Snopek "Godot Rollback Netcode":** v1.0.0 in June 2026, marked unstable by its own author [cited: [Asset Store](https://store.godotengine.org/asset/snopek-games/godot-rollback-netcode/)]. It is built for fighting games and peer-to-peer, not for 220 server-owned foes.

**What a co-op survivors-like actually needs [guessed, standard practice]:**
1. Prediction for the local hero's movement only.
2. Interpolation (about 100 ms behind) for the other heroes and all foes.
3. Server-decided hits, damage, kills, drops and level-ups.
4. Shots sent as spawn events (seed, origin, direction), with each client simulating its own copy.
5. No rollback of foes. Lag compensation is not needed: auto-aim weapons in PvE are forgiving, and Vampire Survivors tolerates wide desync.

**Where netfox fits:** it covers item 1 well and item 2 partly. Items 3 to 5 and the batched foe stream are hand-made in either engine.

### 5. Accounts, friends, parties, guilds, leaderboards, events, chat

| Back end | Features | Works from a Godot web export? | Works from today's JS game? |
|---|---|---|---|
| **Nakama** (Apache-2.0, self-host or Heroic Cloud) | Accounts, friends, groups (clans), chat (1-to-1, group, rooms), notifications, parties, matchmaker, leaderboards, **tournaments** (timed events), storage, purchase validation, authoritative matches in TypeScript, Go or Lua at a set tick rate; "thousands of matches" per node [cited: [concepts](https://heroiclabs.com/docs/nakama/concepts/), [authoritative](https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/)] | Yes, the GDScript client; the .NET client needs adapters [cited: [nakama-godot](https://github.com/heroiclabs/nakama-godot)]. The latest release date was not confirmed. | Yes, its JavaScript client (not tested) |
| **W4 Cloud** (AGPL self-host; hosted price not published) | Supabase sign-in (OAuth, anonymous), database and realtime, lobbies and matchmaker, WebRTC signalling, Agones fleets that launch a Godot Linux server per round; recommends "send inputs, not positions". **No guilds, friends or chat documented** on the pages I read; a database you can build them on [cited: [docs.w4.gd](https://docs.w4.gd/tutorials/getting_started/020.how-w4-multiplayer-works.html), [GameFromScratch](https://gamefromscratch.com/w4-games-launch-w4-cloud-complete-godot-multiplayer-solution/)] | Built for Godot; web not stated on the page I read | Supabase parts yes; the add-on is Godot-only |
| **GodotSteam** | Steam friends, lobbies, invites, P2P relay, leaderboards | **No**: Linux, Mac and Windows only [cited: [godotsteam.com](https://godotsteam.com/)] | No |
| **Epic Online Services (EOSG)** | Lobbies, P2P through Godot's multiplayer peer, friends, leaderboards, voice, anti-cheat | **Web not listed**; Windows, Android and iOS documented [cited: [EOSG repo](https://github.com/3ddelano/epic-online-services-godot)] | No |

**Conclusion.** For a game that must also run on a webpage, Nakama is the strongest ready-made social back end, and it is **engine-neutral**. Nakama's own fight-simulation code is TypeScript, Go or Lua, not GDScript. For heavy simulations it points to headless engine instances managed beside it [cited]. Steam and Epic only become options for a desktop or Steam build.

### 6. Shipped Godot online games, and what they show

- **Slay the Spire 2** (2026, Godot fork, C#):
  - 4-player online co-op; 570k concurrent players within 4 days (secondary source).
  - Godot's multiplayer layer was bypassed entirely. The game logic is plain C# kept separate from Godot nodes [cited: [Wikipedia](https://en.wikipedia.org/wiki/Slay_the_Spire_II), [straypixels](https://straypixels.net/sts2-multiplayer-timeline/), [indiegame](https://indiegame.com/en/archives/23273)].
  - Lesson: the engine drew the game; the net code was their own. C# also means no web build.
- **Webfishing** (2024, Godot): a Steam peer-to-peer chat game. A security flaw let outsiders send host commands (kicks, chat spam) [cited: [Wikipedia](https://en.wikipedia.org/wiki/Webfishing), [Lost Rabbit blog](https://www.lostrabbit.digital/blog/reeltalk-multiplayer-security-godot)]. Lesson: peer-to-peer with trust in the host is exploitable.
- **Brotato** (Godot 3, the closest genre match): only **local** co-op in Update 1.1 (2024). Online play comes from Remote Play or fan mods, some removed from the Workshop [cited: [Brotato wiki](https://brotato.fandom.com/wiki/Update_1.1), [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3817308437)].
- **netfox games:** small Steam titles, no postmortems found.
- **Browser-playable online Godot game with a shipped postmortem:** none found. Only tutorials and prototype devlogs [cited: [Harlepengren](https://harlepengren.com/from-local-to-online-building-browser-compatible-godot-multiplayer-game/), [Niel McLaren](https://nielmclaren.com/devlog/2026-02-08-dipping-toes-into-network-multiplayer/)].
- **No Godot MMO-like game at scale found.**

### 7. Cheating: what a server-run Godot fight stops

**Stopped**, if the server runs the fight and clients only send inputs:
- god mode and changed damage;
- faked kills, Jade or wins;
- speed hacks (the server keeps the clock);
- spawning items;
- edited saves (the server holds the account).

**Not stopped:**
- aim and input bots (aim matters little in an auto-fire game);
- reading hidden information from the client (maps, drop tables);
- several accounts farming events;
- abuse of the social features (chat spam, invite spam: Webfishing's flaw was this kind);
- denial of service;
- server code that trusts arguments sent by the client (the docs warn to validate RPC arguments and rate-limit them [cited]).

The .pck can be unpacked, so the client must hold no secrets [common knowledge, not verified]. All of this is the same with a Node server running the JavaScript fight. A server-run fight is what stops cheating; the engine does not.

**The trade-off:** a server-run fight is the most expensive kind of protection. Vampire Survivors chose client simulation with no checks because its co-op is not competitive. Leaderboards and event rewards are what make cheating protection matter.

### 8. My judgement: what Godot takes off the team's hands

**What Godot gives for this vision:**
1. **One language for client and server fights,** through the headless export. This is real and worth a lot.
   - The JavaScript road can get the same thing: Node runs the same V8 engine, and our seeded fight already replays identically [measured].
   - It first needs the fight separated from the page code, which an earlier report measured as 21 document, window or canvas references in game.js.
2. RPC plumbing, an authority model, a WebSocket peer, spawner and synchronizer for **low-count** objects such as heroes, bosses and chests, and visibility filters.
3. netfox for hero prediction (maturing, not proven at this scale).
4. W4 Cloud, if it matures and publishes prices, for lobbies plus a Godot server launched per mission.

**Still hand-made on either road:**
- the batched, quantized foe and shot snapshot stream;
- interest management that holds up with hundreds of objects;
- shots and drops sent as events;
- reconnecting and catching up from a full snapshot;
- a fixed-tick fight split from drawing, with seeded randomness;
- the server's game rules;
- the version gate;
- mission orchestration (one process per mission, start and stop);
- running Nakama;
- guild, event and leaderboard **rules**: the services store the data, the design is ours;
- moderation.

**Estimate [guessed]:** Godot removes perhaps 15 to 25% of the co-op networking work and about 0% of the social, MMO-like back end. It adds risks this road does not have today:
- slower server fights in GDScript;
- no C# on the web;
- a 10 MB+ web download [cited earlier: online-fit.md];
- web-specific WebRTC and buffer bugs;
- a full port before any of this can start.

**When to decide.** The engine choice must be made before co-op networking starts, because the networked fight loop is the most expensive single piece and should be written once. The account and save work being built today (versioned saves, named actions, one run summary) is engine-neutral and does not force the choice.

Things worth building into the single-player game now on either road, all checkable in today's code:
- the fight as a pure `step(state, inputs)` with no DOM access;
- one seeded random generator per run, kept separate from cosmetic randomness;
- a fixed tick;
- stable entity ids;
- player input recorded as commands;
- effects strictly cosmetic;
- drops and shots created through one spawn function each, so they can become network events later.

### 9. What only Godot can settle: the exact experiments

1. **Server cost of a GDScript fight.** Port a 200-line foe, shot and drop loop to GDScript, with foes and shots in typed arrays, not nodes. Run it `--headless` on Linux at 220 foes and 4 heroes, 60 Hz and 30 Hz, for 10,000 ticks. Record milliseconds per tick (mean and p95) and process memory. Run the same loop in Node 24.
2. **Batched snapshots against synchronizers.** Same scene, two variants:
   - (a) one MultiplayerSynchronizer per foe;
   - (b) one hand-made snapshot packet per tick.

   Connect 4 clients, two of them web exports in headless Edge over `wss://`. Record bytes per second, messages per second, "Buffer payload full" errors, and client frame time.
3. **Behaviour under packet loss.** Same as experiment 2 with 2% loss and 100 ms delay (the netfox network simulator or `tc netem`). Record stall times over WebSocket and over WebRTC with `webrtc-native`.
4. **Cross-build determinism.** Run the seeded loop on web wasm, Windows and Linux headless builds. Compare a state hash every 60 ticks.
5. **netfox at scale.** netfox `RollbackSynchronizer` on the 4 heroes plus `StateSynchronizer` on 220 foes, with its performance monitors (rollback ticks and nodes) read out.
6. **nakama-godot on Godot 4.8 web.** Sign in, join a group, write a leaderboard score, send a chat message.

### What I did not check

- Godot 4.8's own networking changelog.
- Nakama-godot's latest release date.
- W4 Cloud's hosted price, and whether it supports web exports.
- Whether one Godot server can mix ENet and WebSocket clients in one mission.
- The straypixels article itself (403; I used the search summary).
- Hetzner CX23's processor and memory size.
- Our tick cost with 4 players, with unions, and in Firefox or Safari.

**Files made:** `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/godot-net/net.cjs`. No game files were changed.

**Other sources:**
- [Godot issue #62127](https://github.com/godotengine/godot/issues/62127): closed and fixed in 2022.
- [Edgegap and netfox](https://edgegap.com/blog/netfox-and-edgegap-dedicated-server-hosting-for-godot-multiplayer-games)
- [Cloudflare TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/)
- [W4 Games blog](https://www.w4games.com/blog/w4-games-news-1/democratizing-multiplayer-with-godot-18)
- [caisual: Godot web multiplayer](https://caisual.com/blog/godot-web-export-multiplayer)