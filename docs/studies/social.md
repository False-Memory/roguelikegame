For the social and co-op side, neither road is ruled out. Staying on the JavaScript code fits a little better. None of the features below (guilds, leaderboards, events, friends, parties, invites, chat, seasons, a reward inbox) depends on the engine. They live on a server, and the open-source back ends have clients for both a webpage and Godot: Nakama has official JavaScript and Godot 4 clients ([JS](https://heroiclabs.com/docs/nakama/client-libraries/javascript/), [Godot](https://heroiclabs.com/docs/nakama/client-libraries/godot/)). The one place the engine matters is real-time co-op, because the server or one player's machine has to run the fight.

On JavaScript, the server can run the game's own rules files unchanged in Node. The save design already does this: the planned version test, ver.cjs, and the existing selftest load meta.js in a Node vm (judge.md). On Godot, the server would be a headless Godot program ([example](https://juryquinn.com/articles/Integrate%20Godot%20Headless%20Server%20with%20Nakama)). Both work.

**When to decide:** before anyone starts making the fight work for more than one player. That job means a list of players instead of one, a fight that can be replayed exactly, and a fight that never stops for one player. It is the biggest job on this list, and it would have to be done again after a port. Social features and server-held saves can start on either road; they carry over if the engine later changes.

**What to build into the single-player game now:** mostly cheap things. The list is in section F: string ids for heroes and stages, one game clock, one random-number function for gameplay, a table of time-limited events, a reward inbox, and run summaries kept. Do not start turning the one player into a list of players now. The size guide: the code has **1,962 uses of `p.`** (measured: a text search of all 63 files, which may include a few local variables also named `p`).

Number labels: **[M]** measured by me, **[C]** cited, **[G]** my guess.

---

## A. The social features: what the server stores and checks

Every feature below assumes the three stages in judge.md:
- the server holds the save;
- every account change is a named action (`metaActs`), checked on the server;
- the end of a run is one summary (`runSum`), and the server pays it out (`metaActs.bank`).

All the social features are more named actions and more server tables on top of that.

| Feature | Server stores | Server checks | Ties to the save design |
|---|---|---|---|
| **Accounts / display names** | account id, sign-in identities, display name, ban flag, age band | name filter, one name change per N days | the server account id replaces `sav.id`. The local save is imported once (judge.md, owner question 3). |
| **Friends** | pairs (a, b, state: asked, accepted, blocked) | blocking works both ways; limit on requests per day | nothing in the save |
| **Parties and invites** | short-lived room record: members, host, stage, peril, a 6-character code, expiry | everyone may enter the chosen stage and peril (`stageUnlocked`, `account.peril[stage]`) | the start of a run becomes a server action (`runStart`) that hands out a run id |
| **Leaderboards** | (board id, period, account, score, run id, time) | the score came from a banked run summary that passed `metaBankCheck`, and was never typed in by the client | built from `metaActs.bank`. Each board names which summary field it ranks. |
| **Guilds** | guild (id, name, tag, owner, settings), members (account, rank, joined), guild-wide totals | name filter, size cap, rank rights (kick, invite) | guild totals are added up from banked summaries. A guild has no currency of its own at first. |
| **Special events** | event table (id, start, end, rules, reward table) and per-player progress | the run took place inside the window, by the **server** clock; progress comes only from banked summaries | needs `metaNow()` (stage 1) and an event hook in the run (section F) |
| **Seasons** | season id and dates; season boards; season rewards paid | same as events | the same table as events, only longer |
| **Reward inbox** | messages (id, account, reward list, reason, expiry, claimed time) | claiming is one named action (`claimMail`) and pays exactly once | all event, season, leaderboard and apology rewards come this way. Nothing is ever written straight into the account. |
| **Chat** | messages: kept briefly, or not at all for party-only chat; reports; mutes | filter, rate limit, block list, age rules | nothing in the save. This is the costliest duty (section E). |

**Bought against written by hand.** "Free" below means free software you host yourself; prices are what the services list.
- **Nakama** (free to self-host, Apache-2.0) has accounts, friends, groups (guilds), leaderboards and tournaments with reset schedules, storage, chat, parties, matchmaking, and fights the server runs, written in TypeScript [C: [Nakama docs](https://heroiclabs.com/docs/nakama/concepts/server-authoritative-multiplayer/)]. Running it across several servers needs their paid Enterprise tier [C: [tech-insider](https://tech-insider.org/spacetimedb-vs-playfab-vs-nakama-2026/)]. Their hosted service, Heroic Cloud, starts at about **$600/month** [C, third-party sources only: [AccelByte comparison](https://accelbyte.io/blog/best-game-backend-providers-in-2026-a-fair-comparison), [toolradar](https://toolradar.com/tools/nakama/pricing)]. **This is the best fit.** Its server code is TypeScript, so the account rules in meta.js can be moved into it almost as they are.
- **Supabase** (a Postgres database with sign-in and live messages) has a free plan with 50,000 monthly active users, a 500 MB database and 200 live connections. A free project with no activity for 7 days is paused. Pro costs $25/month plus use [C: [makerkit](https://makerkit.dev/blog/saas/supabase-pricing), third-party sources checked against supabase.com in Dec 2026]. Leaderboards, guilds and the inbox would be tables and functions written by hand. That is fine for AI agents, but it is more code to own.
- **PlayFab** is free only up to **1,000 player accounts ever created**, cut from 100,000 on 11 March 2026 [C: [Supercraft](https://crux.supercraft.host/blog/playfab-cut-free-tier-99-percent-foundation-mode-fix-2026/), [Keystone](https://keystone-studios.com/blog/playfab-pricing-change-keystone-alternative)]. After that it is pay-as-you-go, $99/month or more. It is also Microsoft's closed service, so leaving it later is hard. **Not recommended.**
- **Unity Gaming Services** made Leaderboards, Lobby and Friends free under fair use about a week ago [C: [Unity forum](https://discussions.unity.com/t/matchmaking-leaderboards-lobby-and-friends-are-now-free/1743742), [UGS pricing](https://unity.com/products/gaming-services/pricing)]. Its Economy service is closed to new projects, and it has offered no dedicated servers since April 2026 [C: same search, not checked on Unity's own page]. Unity has changed these prices more than once.
- **For real-time rooms:** **Colyseus** is open source (MIT) and written in TypeScript; its hosted service starts at $15/month per region [C: [colyseus.io/pricing](https://colyseus.io/pricing/)]. **Cloudflare Durable Objects** has a free plan, but a busy real-time room uses it up after about 11 four-player 30-minute rooms a day [C: [tech-insider](https://tech-insider.org/cloudflare-durable-objects-game-server-setup-2026/), a third-party estimate].
- **Self-hosting:** the cheapest Hetzner server, CX23, now costs **€5.49/month**, up 38% in 2026; CX33 costs €8.49 [C: [cloudspend, checked 9 Dec 2026](https://cloudspend.xyz/article/hetzner-price-increase-2026/), [Northflank](https://northflank.com/blog/hetzner-cloud-server-price-increases)]. What can be ordered changes from month to month.

**Running costs, social features only** (no real-time fight; all **[G]**). Assumptions: each daily player makes about 50 server calls a day, the save is about 2 KB (judge.md's own estimate), and there is a ledger and run history of about 20 KB per player per month.

| Daily players | Self-hosted (Nakama + Postgres on Hetzner) | Hosted |
|---|---|---|
| 100 | €5.49/month for one CX23 | Supabase free: $0, but it pauses when quiet |
| 1,000 | €8.49/month for one CX33, plus about €2/month for backups | Supabase free probably still fits; PlayFab is already past its free cap |
| 10,000 | about €20–45/month for 2–3 small servers plus backups | Supabase Pro about $25–60/month; Heroic Cloud ≥ $600/month |

At these sizes the real costs are not servers. They are someone's time on moderation, sign-in support and bans (section E), plus a domain name (about $10–20/year **[G]**).

---

## B. Cheating, in the order to build against it

Every reward from leaderboards and events is worth cheating for. Here is what each step buys.

0. **Today nothing can be trusted.** The save sits in localStorage and anyone can edit it (judge.md, point 4 for the owner). No leaderboard or event reward can be offered on this basis.
1. **The server holds the save, and changes go through named actions** (judge.md stages 2–3, then on a server). This stops editing the save. Spending (ascending, forging, buying tree nodes) becomes trustworthy, provided the income is.
2. **Run tickets plus a summary with limits** (stage 4, `runSum` and `metaBankCheck`). The server hands out a run id at the start and already knows the build. The client reports the summary. The server rolls the items and pages, checks the limits, and pays out.
   - It stops the crude cheats (a billion Jade, a 10,000-kill run, impossible stages).
   - It does not stop a player who makes themselves unkillable, plays at double speed, or runs a bot while staying inside the limits. The limits are loose: the Jade multiplier alone tops out near ×50 (map-run.md §5, worked out from the formula).
   - Pauses cannot be told from play, so **time-based boards cannot be trusted at this step.**
   - Consequence for design: until step 3 exists, **event rewards should go to reaching a target** ("finish 5 Moon Shrine trials at Tribulation 3 or higher this week"), with the target inside the limits. **Leaderboard prizes should be cosmetic only** (a title, a frame), never power or currency. The top entries should be checked by hand.
3. **A server replay of the fight.** The client sends a seed and its inputs; the server re-runs only the runs that matter (the top 100 of each board, or any run that pays a prize). This makes the top of a board trustworthy, except against bots and assist tools, which no game fully stops.
   - It needs the list in map-run.md §6: a seeded random generator for gameplay, a fixed 1/60 s step, a fixed logical play area, an input log, a fight separated from the screen display, and the same maths results on every machine. Browsers outside V8 may drift on `Math.sin` and similar, so a replay that disagrees should be flagged, not banned.
   - The cost of re-running one 3–5 minute run with 220 foes has **not been measured**. The experiment: load game.js headless in Node (the selftest already does this for meta.js), drive `tick(1/60)` with a recorded input log, and time it.
4. **The server runs the fight.** This is fully trustworthy, but it costs server time for every second of play, and players feel the network delay. It is needed only for co-op with strangers, or for prizes worth real money.

**Order:** 1 → 2 → co-op among friends with one player's machine as host, trusted no more than step 2 → 3 for prize boards → 4 only if public co-op with strangers arrives. Steps 3 and 4 need the same fight rebuild that co-op needs. **That shared rebuild is the work that ties to the engine decision.**

---

## C. Co-op in a survivors-like: what is usual, what it asks of the fight code, and defaults for this game

These are general practice for the genre, not taken from any one game.

**1. Level-up choices.** Today `runLevelUp` calls `runQueue` and the whole fight stops (`state='choosing'`, game.js) [M]. With 2–4 players a stop on every level-up would halt the game every few seconds. Usual answers:
- (a) the fight keeps running, the player picks from a small card while still moving, and gets a short safety window while the card is open;
- (b) a shared pause with a short timer;
- (c) the choices are stored and opened when the player likes.

**Default:** (a) plus (c). The fight never stops online. Opening the card gives a 3-second guard and slows nearby foes **[G, to tune]**. Unopened choices pile up behind a button. Single player keeps the real pause.

**Asks of the fight code:** the pause and the queue of choices belong to each player, not to the whole game. A choice is a player input (choice index), so it can be replayed.

**2. XP and pickups.** Shared XP avoids fights over kills, and all players level together. Loot that each player sees only for themselves avoids fights over items.

**Default:**
- XP orbs: shared. Anyone picks one up and everyone gets the XP.
- Healing: only for the player who takes it.
- Jade, gear, shards and pages: rolled separately for each player, by the server.

**Asks:** drops carry an owner, or a "shared" mark. `run.loot` exists once per player.

**3. Reviving.**

**Default:**
- At zero health a player goes down. They have a 25-second bleed-out **[G]**, and an ally standing next to them for 3 seconds brings them back **[G]**.
- A spare life works on its owner only.
- The run ends only when everyone is down.
- A player who bleeds out watches the others, then banks with the team at the end.

**Asks:** `hurt()` → `end(false,true)` must become "down, then check whether the whole team is down". `end()` banks once per player.

**4. Enemy numbers and health.** The foe cap of 220 (game.js `runFoeCap`) [M] would be shared, so adding more foes soon hits it.

**Default:**
- Spawn rate ×(1 + 0.5·(players − 1)), with health ×(1 + 0.3·(players − 1)) on top **[G]**. Bosses and elites get ×(1 + 0.6·(players − 1)) **[G]**.
- Spawns happen around each player.
- The cap may rise to about 320 for four players **only if** a frame-time test shows it holds; this was not measured. The house test is `node W8/gate.cjs`.

**Asks:** spawning and despawning work from the set of all players. Today spawn distance, removal of far foes, rider AI and some arts' reach depend on one player and the screen size `W`, `H` (map-run.md §6). That has to become a fixed logical area per player.

**5. Camera when players spread out.** Online, every player has their own screen and camera, so this is mostly a question of the world, not the camera.

**Default:**
- Each camera follows its own player.
- Arrows at the screen edge point to allies.
- A soft pull starts beyond about 2 screens apart **[G]**.
- A foe is removed only when it is far from **every** player.
- Couch co-op on one screen is out of scope for now.

**Asks:** no "the player" in the code that decides what is near, on screen or targeted. Targeting must pick the nearest player.

**6. Difficulty and rewards.** The aim is that playing together is neither required nor pointless.

**Default:**
- Each player earns what a solo run of the same quality would earn, plus about **+10% for playing in a party** **[G]**.
- Co-op-only titles, frames and bounties exist, but no power is available only in co-op.
- The party plays at the host's chosen stage and Tribulation. Each player must already have it unlocked. A win raises a player's own record only if they had that level unlocked before the run.

**Asks:** rewards depend on the player's own summary. Scaling depends only on the number of players.

**7. Joining.** **Default:** an invite from the friends list, or a 6-character room code; the code is what works from a webpage. Players join in the lobby before the run starts. Joining a run already in progress comes later.

**Asks:** a run is set up from a start message (stage, peril, vows, seed, each player's build). That matches the run ticket in section B.

**8. Dropping out.**

**Default:**
- A player who drops has 60 seconds to reconnect **[G]**. Meanwhile their hero stays, cannot be hurt and does nothing.
- After that the hero leaves, and that player banks a summary as at leaving, under the same rules as quitting. Today quitting is never worse than dying (map-run.md §4), and that should stay true.
- If the host's machine leaves in a game run by the host, the run ends for everyone. This is the main reason to move to rooms the server runs once co-op is public.

**Asks:** one summary per player, which can be made at any moment.

**The work this adds up to:**
- the one player `p` becomes a list of players;
- each player's state and input is kept separately;
- the fight never stops for one player;
- a seeded random generator, a fixed step and a fixed logical area;
- the fight separated from the screen display.

That is the same work replay needs. It costs roughly the same in either engine, and **it should be done once, in the engine that ships co-op.**

---

## D. Three sizes of "MMO aspects"

| Ambition | What it is | Build **[G]** | Run, 10,000 daily players **[G]** |
|---|---|---|---|
| **1. Social around single player plus small co-op** | accounts, server saves, friends, parties of 2–4, guilds, boards, events, seasons, inbox | back end and social features: weeks to a few months of agent work. Co-op fight rebuild: the largest single job. | €20–100/month social; plus fight servers if the server runs the fight (60 four-player rooms at peak **[G]**, unmeasured CPU per room: perhaps €20–80/month) |
| **2. A shared town or hub** | 20–50 players per copy of the town, walking, emotes, chat, notice boards, starting runs from there | ambition 1 plus syncing movement in the town (positions only, 5–10 times a second), splitting into many town copies, a 3D town, and much heavier moderation, since strangers now meet | low server cost (positions are cheap); the cost is moderation |
| **3. A shared persistent world** | one world that is always on, with many players and a world economy and trading | a different game. A survivors-like fight with 220 foes per player does not fit a shared open world. Trading brings item duplication, real-money trade and fraud. | high and ongoing |

**Aim at 1.** Design the menus so that 2 can come later: the lobby (Courtyard) is already a place, so it could later show other players. Treat 3 as out of reach for a team of one non-programmer and AI agents.

---

## E. Duties that come with online play

- **Children and data.**
  - The amended US COPPA rule has been fully in force since **22 April 2026**. It names a "mixed audience" category, asks for written security and data-retention policies, and fines up to **$53,088 per violation** [C: [privacylawmap](https://privacylawmap.com/blog/coppa-rule-amendments-april-2026-compliance-checklist), [Federal Register 90 FR 16970](https://www.federalregister.gov/d/2025-05904)].
  - Under GDPR Article 8, children under 13–16 (the age differs by country) need a parent's consent [C: [gdpr-info.eu](https://gdpr-info.eu/art-8-gdpr/)].
  - **Day one:** an age question at sign-up. Under-13s get no free chat and no public name, or are refused; the owner's choice.
  - Collect only an email address or a sign-in provider id, plus a display name.
  - A privacy page; delete-my-account and export-my-data, which can be done by hand at first.
- **UK Online Safety Act.** Any game with chat or player names that UK players can see is covered, at any size.
  - Required: an illegal-content risk assessment, an assessment of whether children use the service, a report button and a complaints process, a record of these, and the stated takedown times [C: [Wiggin](https://www.wiggin.co.uk/insight/ofcoms-online-safety-update-for-2026-2027/), [Ofcom overview](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/overview-of-regulated-services.pdf?v=387540)].
  - **Day one:** no free-text chat with strangers. Use set phrases and emotes, plus free text among friends only, with a filter and a report button on each message and each name.
  - Never allow sharing images; that brings image-scanning duties.
- **Names.** A word filter, a "report name" button, and the power to force a rename.
- **Recovering an account.** Use sign-in by Google, Discord or Apple, or an email link, so there are no passwords to look after.
  - Keep the one-time import of the old local save (judge.md).
  - Restoring an account by hand needs a record of what changed. That is the server-side ledger (section F).
- **Cheaters and bans.**
  - Ban levels: removal from boards; a ban from boards and events only; a full ban.
  - Rewards must be reversible, which is easy when they came through the inbox and the ledger.
  - Write the rules down in the terms.
- **Terms page** on day one: the rules of conduct, no ownership of in-game items, the right to ban, and the right to reset or change rewards. Plus a privacy page.
- **Forced updates** (the owner wants old versions unplayable). The server refuses clients older than a minimum version; judge.md's version number is the hook. A web game does this almost for free, since the page is updated on the server. A standalone program needs an update check.

---

## F. What to decide and record in the single-player game now

Checked against the code (meta.js `metaFresh`, data.js, judge.md).

| Item | State today | Cost now | Cost later | Advice |
|---|---|---|---|---|
| **Stable account id** | `sav.id`, a random lineage id made at the first write (judge.md F1) | done | — | Keep it. It is the key for the one-time import. The server makes the real id. |
| **Stable string ids for content** | Heroes have **no id**: data.js `heroes` entries carry `name` and `weaponId`, and saves use the position `account.heroes[i]` [M]. Stages are bare name strings, and `account.peril` and `vows.best` are by position [M]. Tree nodes and gear slots have string ids [M]. | **Cheap:** add `id:'linyue'` and the like to each hero and stage in data.js. The save does not change. Keep the arrays add-at-the-end-only (judge.md A8). | Medium: every board, event rule and server table would use positions, and renaming the game is coming. | **Do now.** New content always gets a fixed string id, and an id is never reused. |
| **Ledger of currency changes** | none; judge.md H1 postpones it | — | Cheap once `metaAct` exists: one log line per action. The server keeps it, not the client. | Agree with judge.md: wait. Make sure every Jade, stone or shard change goes through a named action (stages 2–4), so a ledger is then one line. |
| **Run summaries kept** | none; `runSum` is stage 4 | Cheap at stage 4: keep the last 20 summaries in the save **[G size: about 20 × 400 bytes]** | Lost history cannot be recovered | **Do at stage 4.** They give real data for the limits, which judge.md says the bot data cannot. They are not trusted. |
| **A clock that can come from a server** | `metaNow()` is planned in stage 1; the daily reset uses the local date (`today()`) | done in stage 1 | — | Also decide **now** that events and seasons start and end at fixed UTC times. Daily bounties can stay at local midnight until the server exists (judge.md owner question 2). |
| **Hooks for time-limited content** | none | **Cheap:** an empty table `events=[{id,from,to,mods,rewards}]` and one function `activeEvents(now)` that the run and the lobby read | Medium: event logic scattered through the code | **Do soon.** The single-player game can try out local events with it. |
| **Rewards through an inbox** | Rewards go straight into the account: `rankSettle`, `runBank`, bounty claims (map-run.md §3) | Moderate: an `account.inbox` plus a `claimMail` action, after stage 2 | High if events grow first: every event writes into the account in its own way | **Do after stage 2,** and route all *new* reward sources through it. Keep run banking direct. |
| **Display names** | none (no match for any name field) [M] | Cheap: an optional field, shown only locally | Cheap | Optional. Do **not** collect real names or email offline. |
| **One random-number function for gameplay** | about 80 gameplay `Math.random` calls in 11 files (map-run.md); game.js has 33 [M] | **Cheap rule:** new gameplay randomness calls one function `gRnd()`, backed by Math.random for now (no seeding or threading, so it fits judge.md C2) | Grows with every new art | **Make it a house rule now.** Converting the old calls is part of the replay work. |
| **Fixed logical play area** | gameplay reads `W`, `H` (map-run.md §6) | Medium; game.js is being edited by others today | Grows | A rule for new code: do not use screen size in gameplay. Fix the old uses with the fight rebuild. |
| **No premium currency or paid items** | none | — | Refunds, laws and fraud | Keep it that way until the server holds the save. |

**Expensive later, cheap now:** content string ids, the rule for one gameplay random function, the rule against screen size in gameplay, the event table, and routing new rewards through the inbox. **Fine to leave for later:** the ledger, the server account id, chat, guilds, boards, and the co-op fight rebuild itself. The rebuild is costly in either engine, and doing it now in code that may be ported would mean doing it twice.

---

**What I did not check:**
- Heroic Labs' and Supabase's official price pages; the figures above are third-party, from November–December 2026.
- Whether a Godot plugin for Supabase is maintained.
- How long one `tick()` with 220 foes takes in Node, which decides fight-server costs and replay cost. The experiment: load game.js headless in Node, drive `tick(1/60)` for 18,000 steps with fixed inputs, and time it.
- Whether a cap of 320 foes holds the frame budget (`node W8/gate.cjs`).
- Whether Godot gets the same maths results on every machine, for replay. This needs Godot itself: run the same seeded fight on two operating systems and compare the end states.
- I ran nothing in the browser. The cost figures for co-op rooms are guesses.

Files I read: `C:/Users/Daniel Tian/.t3/projects/roguelikegame/game.js` (`runLevelUp`, `hurt`, `end`), `meta.js` (`metaFresh`), `data.js` (`heroes`, `stages`), `tree.js`; `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/online/judge.md`, `map-run.md`. Scratch folder: `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/coop/social/`; nothing was written there.

Sources:
- [Nakama server-run matches](https://heroiclabs.com/docs/nakama/concepts/server-authoritative-multiplayer/), [Nakama JavaScript client](https://heroiclabs.com/docs/nakama/client-libraries/javascript/), [Nakama Godot client](https://heroiclabs.com/docs/nakama/client-libraries/godot/), [headless Godot with Nakama](https://juryquinn.com/articles/Integrate%20Godot%20Headless%20Server%20with%20Nakama)
- [AccelByte comparison](https://accelbyte.io/blog/best-game-backend-providers-in-2026-a-fair-comparison), [toolradar on Nakama prices](https://toolradar.com/tools/nakama/pricing), [tech-insider on Nakama](https://tech-insider.org/spacetimedb-vs-playfab-vs-nakama-2026/)
- [PlayFab free tier cut (Supercraft)](https://crux.supercraft.host/blog/playfab-cut-free-tier-99-percent-foundation-mode-fix-2026/), [PlayFab change (Keystone)](https://keystone-studios.com/blog/playfab-pricing-change-keystone-alternative)
- [Supabase prices (makerkit)](https://makerkit.dev/blog/saas/supabase-pricing)
- [Colyseus prices](https://colyseus.io/pricing/), [Cloudflare Durable Objects prices](https://developers.cloudflare.com/durable-objects/platform/pricing), [Durable Objects game server (tech-insider)](https://tech-insider.org/cloudflare-durable-objects-game-server-setup-2026/)
- [UGS prices](https://unity.com/products/gaming-services/pricing), [Unity forum on free services](https://discussions.unity.com/t/matchmaking-leaderboards-lobby-and-friends-are-now-free/1743742)
- [Hetzner prices (cloudspend)](https://cloudspend.xyz/article/hetzner-price-increase-2026/), [Hetzner prices (Northflank)](https://northflank.com/blog/hetzner-cloud-server-price-increases)
- [COPPA checklist (privacylawmap)](https://privacylawmap.com/blog/coppa-rule-amendments-april-2026-compliance-checklist), [GDPR Article 8](https://gdpr-info.eu/art-8-gdpr/)
- [Ofcom update for 2026 (Wiggin)](https://www.wiggin.co.uk/insight/ofcoms-online-safety-update-for-2026-2027/), [Ofcom overview of regulated services](https://www.ofcom.org.uk/siteassets/resources/documents/online-safety/information-for-industry/illegal-harms/overview-of-regulated-services.pdf?v=387540)