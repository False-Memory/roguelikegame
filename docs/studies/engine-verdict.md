**Verdict: Godot or JavaScript for Mistbound's online future**

## The answer

**Recommendation: run the Godot trial now, and decide on its numbers.** Until the decision, freeze every large piece of JavaScript work that a port would throw away. If the trial passes, port. If it fails, stay on JavaScript and take the JavaScript road as written, with the cuts below.

**What the numbers say, plainly:**
- **Total work:** the Godot road costs more. It is the whole JavaScript road plus a port of about 41,000 to 64,000 lines [guessed, plan-port.md]. Against that, it saves only part of one job. Writing the fight for several heroes from the start avoids perhaps 1,000 to 2,300 lines of rework [guessed: half to two thirds of FACTS 1's 2,000 to 3,500].
- **What the port buys** is not cheaper co-op. It buys four things:
  - an editor the owner can look into;
  - native desktop, phone and console builds (console tools become free in 2027 for developers the console makers license, [Game Developer](https://www.gamedeveloper.com/programming/godot-foundation-can-now-do-console-porting-without-going-through-w4)) [cited];
  - a mainstream code layout that hired help already knows;
  - an end to the bespoke 63-file global scope.
- **What it costs:**
  - months with no new content for players;
  - a 5 to 15 MB web download instead of 0.95 MB;
  - fights that cost more server time;
  - a real risk that the result looks or plays worse than today.
- **The two decisive unknowns** can only be measured in Godot: how fast the fight runs in GDScript, and whether the look survives.

The owner's vision includes a standalone program, a long future and possibly consoles. For that vision the port is a defensible investment, if the trial passes. Without consoles or a strong wish for the editor, the JavaScript road reaches the same vision with less work.

**When the choice must be final:** at the end of the trial week. That is the go or no-go. There is one cheap exit later, at the vertical-slice gate a few waves into the port. After that, turning back wastes the port. Whatever happens, the choice must be final before three things start: the fight is rewritten for several heroes, any new hero or stage is added, or any further three.js view work begins.

Labels used below: [m] measured, [c] cited, [g] guessed. Nothing was run in Godot. No game files were changed.

---

## 1. Checking the claims that carry the most weight

### Claims on both roads

1. **The JavaScript fight speed has three figures that disagree.** The two figures below the cap are browser runs averaging only about 175 to 194 live foes, and neither was a solo run held at exactly 220 foes.

   | Source | Setting | ms per tick |
   |---|---|---|
   | Lead | browser, after the speed round | 0.36 [m] |
   | FACTS 2 | headless Edge, maxed build, topped up to 220, about 175 alive on average | 0.39 [m] |
   | FACTS 1 | Node, held at 220 | 1.4 to 1.7 [m] |
   | road-js | Node, held at 220 | 2.0 to 3.0 [m] |

   I read the Node harness (`coop/sim/fight.cjs`, the main loop after `start()`). With `--fill --god --peril 5`, 220 foes that cannot die all pile onto one hero, who also cannot die. Foes pushing apart and hit checks then work on the densest crowd possible. The browser runs kill foes as fast as they arrive. My guess is that crowd density explains most of the 5 to 8 times gap [g, not measured]. This matters twice:
   - Server prices on both roads depend on the absolute figure.
   - The Godot speed test projects from a ratio of JavaScript to Godot time, so both sides must run the same agreed scene. Until then, treat the cap cost as 0.4 to 3 ms.

2. **The GDScript speed claim (road-godot) has a solid figure from a weak source.** The "24 ns per loop pass" comes from a bug report on a third-party fork, [godot-plus #13](https://github.com/garrettlabs/godot-plus/issues/13). Official 4.8-beta2 ran a typed loop of 2 million passes in 48 ms; release templates ran it in 54 to 58 ms [c]. So about 24 to 29 ns per pass is a fair figure for simple typed loops.

   Turning that into "10 to 30 times slower than V8, so 3.6 to 11 ms per tick" is a guess. FACTS 2 guessed 3 to 10 times. The real game tick is dominated by property access, `hypot`/`sin`/`cos` and creating short-lived objects. GDScript calls native code for the maths and is badly slow on dictionary and object access. So a ratio anywhere from 3 to 30 is possible. **This is the single fact that can sink the port, and nobody can narrow it without Godot.**

3. **"A C++ module as the fallback" (road-godot) understates the cost.** That code cannot be read by the owner and is the hardest kind for agents run by a non-programmer. On the web it needs cross-origin isolation headers [c, FACTS 2]. I would count "needs C++ for the fight" as **half a failure**. It is acceptable only if the module stays under about 1,500 lines and is written once.

4. **Account rules do not need porting if the game is always online, and road-godot misses this.** road-godot stage 2 invents a "headless Godot rules worker" called from Nakama, and itself calls it unproven. The owner has said the game will be server-run and always online. So `meta.js`, `tree.js`, `ranks.js` and `vows.js` (about 1,155 rule lines [m, content study]) can simply **stay in JavaScript on a small Node server**. That is exactly where judge.md stages 2 to 4 put them already. The Godot client only calls named actions.

   This removes the riskiest part of road-godot stage 2 and shrinks the port. It costs one thing: offline single player in the Godot build has no account rules. Under the owner's vision that is acceptable; it is question 3 in section 5.

5. **Same results on every machine is the same problem on both roads.** road-js marks Firefox and Safari replay as a risk; road-godot marks web against native Godot. Both are fixed the same way, by fight maths built only from + − × ÷ and square root, which are exact everywhere. The parity study measured that a 1-ulp change in sin, cos or atan2 on every call splits every run within the first second [m]. Its other finding:
   - 37% of `Math.hypot` results differ from `sqrt(x*x+y*y)` [m];
   - Godot's `Vector2` stores 32-bit floats [c], and rounding positions to 32-bit after every tick changed every test run at the first second [m], so the fight in Godot must not keep its state in `Vector2`.

   road-godot's packed arrays of 64-bit floats already avoid this, and its replay test gives the needed pass mark. Neither road is ahead here.

6. **The units are not comparable, so neither road's total can be read against the other's.** road-js counts "sessions"; road-godot and plan-port count "waves". Most of the "Godot is more work" judgement therefore rests on line counts: 41,000 to 64,000 port lines against 15,000 to 27,000 for the whole JavaScript road [both g].

### Claims on the JavaScript road

7. **Its decision point (end of its stage 3) is not neutral.** Its stages 1 to 3 include the fixed step, input records, events and the server's replay of the JavaScript fight. That is about 10 to 20 sessions of fight-shaping and server work [g, derived from road-js]. If the port then happens, almost all of that code is thrown away: the design carries over, the code does not. Its claim that "the port plan's own S1 builds the server in JS" holds only for plan-port's client-first shape, and road-godot rejects that shape. **If the owner leans Godot, deciding after JavaScript stage 3 is the expensive order.**

8. **Its rooms test is real and useful** [m]: about 5 MB per extra fight, but a p99 of 18.3 ms for 24 rooms. "8 to 12 normal fights per worker" is the honest reading. Fights held at the cap (2.6 ms each in that harness) do not fit 8 to a core. That again needs the agreed scene from point 1.

9. **The renderer upgrade is played down.** Moving from r149 to r18x means ES modules, ends play from `file://`, and means re-testing 25,564 r3 lines [m]. Rewriting the 42 shaders only arises with WebGPU. On the web, Godot is not ahead in rendering: official 4.8 still targets WebGL 2 with the Compatibility renderer, and WebGPU is not supported ([Godot web export docs](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)) [c]. Both roads therefore draw through the same WebGL 2 in the browser.

10. **Phones are unmeasured on both roads.** The Capacitor claims rest on blogs [c]. No one has measured frames at 220 foes on a mid-range phone in either engine.

### Claims on the Godot road

11. **The size of the "no content" period is the real price.** It is 13 to 21 waves [g] with nothing new for players. The content study shows why a converter will not shorten it much:
    - About 880 tuning numbers live inside weapon, union, foe and boss code, not in tables [m].
    - About 6,000 lines of rule logic [m] become 9,000 to 15,000 GDScript lines [g].
    - There are ten known translation traps [m, with real examples]: integer division, JSON numbers arriving as floats, 32-bit bit operations, sorts that are not stable, truthiness, and `??` defaults that draw random numbers.

    Tables, about 3,900 values [m], carry over by script. Behaviour does not.

12. **Its animation plan contradicts the animation bake trial.** road-godot ports `pose()` logic into GDScript per hero. The bake trial shows a script can carry every bone and node motion exactly at the keys [m]. The largest error between keys is 9.4% of hero height at 30 fps and 3.5% at 60 fps [m]. That removes most of the pose-code translation for heroes and bosses. The port should bake heroes and bosses at 60 fps, use Godot's spring bones for cloth, and keep foes as a MultiMesh with the game's shader ported.

    The catch in that last part is cited: a MultiMesh instance gets only 4 custom numbers plus a colour, packed to 16 bits in the Compatibility renderer, while the game sends 12 per foe ([MultiMesh docs](https://docs.godotengine.org/en/stable/classes/class_multimesh.html)) [c]. The foe shader has to work out its swings itself.

13. **The look is the second unknown that could sink the port.** It is lost on export [m]. The three shader files written for Godot have never been run. Skin skips tone mapping, the hit flash is drawn after tone mapping, and the light units differ (three.js r149 used legacy units). Each of these can fail quietly.

14. **The web download is not the 10 to 15 MB road-godot accepts.** The engine's WebAssembly file is about 5 MB with Brotli and 30 to 40 MiB uncompressed [c, secondary: [Pita](https://pita.sh/blog/how-to-host-a-godot-4-web-export), [Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)]. Baked clips add 4 to 6 MB once cloth uses spring bones [g, bake trial]. So a total of 10 to 15 MB is plausible.

15. **What the port gives up (missing from both plans):** the Classic 2D view, which is today's fallback for weak devices; play from `file://`; screen-reader text on the web; and today's 2,500 test lines (only fixtures and the parity yardstick carry over).

16. **The parity yardstick must be used at 100 seeds per hero.** At 30 seeds it missed foe health +10% [m]. It covers only stage 0 at Tribulation 0. "Plays the same" is therefore proven only for the opening of the game. Stages 2 to 5, Ascent, gear, the skill tree and vows have no yardstick yet.

### What running nothing in Godot leaves open

These questions decide the choice:
- the GDScript fight cost (3 to 30 times V8);
- the look and frame time in a Godot web build;
- whether agents can work reliably in Godot (scene file ids, Godot 3 syntax, unreliable exit codes);
- whether a web build and a native build compute the same fight.

These matter less:
- netfox at this scale;
- Nakama's Godot client on 4.8 web.

Neither road relies on either of them for the foe stream.

---

## 2. The roads compared for this vision

| | JavaScript | Godot (shape A, account rules on a JavaScript server) |
|---|---|---|
| Single-player fundamentals | Finished in place; content keeps coming [g: judge.md plus 5 to 9 sessions] | Trial week, then 13 to 21 waves with no new content [g] |
| Server saves, leaderboards, events | Node + Postgres, 6 to 12 sessions [g]; replay 3 to 5 [g] | The same Node account server (reused, not rebuilt), plus the Godot client calling it; replay worker in Godot |
| Co-op with friends | Multi-hero rework 2,000 to 3,500 lines [g] + network 3,000 to 5,000 [g] | Multi-hero mostly designed in during the port; network 4,000 to 8,000 [g]. Godot removes 15 to 25% of network work [g, FACTS 2] |
| Guilds and the rest | Nakama or own tables; same on both | Same |
| Server CPU per co-op mission | 4 to 25 rooms per core, depending on the open cap cost [m/g] | 1 to 5 per core, wider if the trial is bad [g] |
| Server bill at friend scale (100 online) | About €11 to 25 a month [g, cited prices] | About €20 to 60 [g]; small either way at this scale; grows with players |
| Webpage | 0.95 MB [m]; starts fast; 2D fallback | 10 to 15 MB [c/g]; loading screen; no 2D fallback |
| Standalone program | Electron, over 100 MB, flaky Steam overlay [c] | Native build, GodotSteam; better |
| Phones | Capacitor wrap [c]; unmeasured | Native export; unmeasured |
| Consoles | Closed for good without a later port | Open from 2027 for licensed developers [c] |
| New content by agents | Fast today; agents fluent; the global scope grows riskier | Slower until the toolchain proves itself; owner can look into the editor; `.glb` models become possible |
| Risk of ending with less than today | Low | Real: look, 2D view, speed, months of agent drift |

Neither road closes off phones. Only the JavaScript road closes off consoles.

---

## 3. Recommended course, decision time and the trial

**Course:**
1. Finish save stage 1 and the performance round.
2. Do the "both roads" list in section 4. It takes about 1 to 2 weeks of agent time [g], meanwhile.
3. Freeze everything on the "do not build now" list.
4. Run the trial the day the download is allowed.
5. The trial gives go or no-go. On go, port with shape A, keeping the account rules in JavaScript on the server. On no-go, take the JavaScript road with my corrections, starting with its stage 1.

**Final engine decision:** at the end of the trial, about 7 to 9 working days after the download [g]. The last cheap exit is the vertical slice in the port's first waves: hero 0, stage 1, 5 weapons, the master, the results screen, held to the trial's pass numbers.

**Downloads** (none done; sizes are guesses unless marked):
- Godot 4.8 stable, standard (not .NET), Windows x86_64, about 60 to 80 MB zip [g];
- export templates (`.tpz`), about 1 GB [g], needed for web builds;
- the GUT test add-on, a few MB [g];
- verify the SHA-512 checksums;
- no Linux and no WSL install, because that would be a new install. Cross-OS checks move to the first rented server.

**Day 0, before the download (no Godot needed):** agree one reference scene and measure it in Node and in headless Edge. Use hero 0, stage 0, a seeded run, the parity bot, 220 foes held by topping up only, a hero that can die, and real deaths. This removes the 0.36 against 2 to 3 ms confusion. Both experiment 2 and every server price depend on it.

**Experiments in order.** An agent experiment needs 3 out of 3 runs to pass. The owner's judgement items are separate.

| # | Experiment | Pass | Fail |
|---|---|---|---|
| 1 | Toolchain: import, run scripts, GUT, web export, serve, load in headless Edge; 10 agent hand-offs that edit scenes and scripts | All from the command line; the check tool catches all planted errors; at most 1 of 10 hand-offs needs fixing | Stop: agents cannot run this road |
| 2 | Fight speed: foe movement, pushing apart, shot hits, pickups and 1 weapon (800 to 1,200 lines) in packed 64-bit arrays; the same piece in Node on the day-0 scene; 10,000 ticks at 220 foes, 300 shots, 1 and 4 heroes | Projected full tick: web, 1 hero, mean ≤ 3 ms, p95 ≤ 5; native, 4 heroes, mean ≤ 4 ms | 1× to 2× over: one C++ try, capped at 1,500 lines and 2 days. Still over: stop |
| 3 | Look and frames: the bake trial's `.glb` (hero, bandit, Qing) imported and played; the 3 shader files; 220 MultiMesh foes, 300 shots, 400 effects; web build in headless Edge | p95 frame time no worse than today (`gate.cjs` method); no stall over 30 ms after warm-up; Brotli total ≤ 15 MB; cold start ≤ 5 s on localhost; baked poses match the bake trial within 0.5% of height at the keys | Two more days on the look, then stop |
| 4 | New-content recipe: an agent adds one foe kind and one weapon following road-godot section 4 | Each in 1 session; passes its seeded band test | Rethink before porting |
| 5 | Same results: seeded loop with own trig, native Windows against the web build, hash every 60 ticks | 10,000 ticks identical | Not fatal: replay only flags, never bans |
| 6 | Network loop: headless server, 4 clients (2 web in headless Edge), WebSocket, hand-packed 20 Hz snapshots, 100 ms delay and 2% loss | ≤ 40 KB/s per client; no "Buffer payload full"; ≤ 25% of a core per mission; no client stall over 250 ms | Re-cost co-op before going on |
| 7 | The Godot client calls the account server: sign-in stub, one named action against today's `metaActs` in Node | Round trip works; old version refused | Fix; not fatal |

**Go only if 1, 2, 3 and 4 pass.**

**What the owner must look at himself.** Experiment 3 needs one windowed session, scheduled with him:
- three side-by-side shots and a 30-second video of today's game against the Godot build;
- the 220-foe web build played in his own browser, judging feel and load time;
- opening the editor himself: find the hero, change a colour and a number, and see the change.

**What would change my mind:**
- **Towards the JavaScript road:** experiment 2 needs C++ to pass; the look fails; more than 1 in 10 hand-offs break; the owner says consoles are not wanted and the editor does not matter to him; or the owner will not accept months with no new content.
- **Towards porting without the full trial:** the owner names consoles as a must. Experiments 1 and 2 would still be needed, but the trial would no longer weigh the port against staying.

---

## 4. Build now, and do not build now

### Right on both roads: build now

- **Save stages 2 to 4: build all three.** That means `metaV`/`metaSteps`/`metaStore`, `metaActs` in meta.js and tree.js, and `runSum` with `metaActs.bank` and `metaBankCheck`. Under an always-online game these files *are* the future account server on either road (point 4 above). On the Godot road they are not thrown away; they move to Node. One rule: keep the actions pure. They take the account and arguments and return the new state or an error, with no DOM, no hud and no `Date` outside `metaNow()`.
- **Tests into the repository: yes, now.** Bring in:
  - the parity yardstick (`coop/parity`: `rec.cjs`, `read.cjs`, `accept.cjs`, `SPEC.md`) as `tests/parity/`, with the 42 golden files and the reference table;
  - 20 or more real save fixtures, kept forever;
  - the fight harness (`coop/sim/fight.cjs`) with its stand-ins.

  These are the balance and save targets a port must hit, and the regression net for the JavaScript road. Re-record the golden files after the speed round lands, because the reference must be today's game.
- **String ids** on heroes and stages in data.js (e.g. `id:'linyue'`), with positional saves kept and lists only ever added to at the end (judge A8). Cheap; every server table needs them.
- **Agree the reference scene** (day 0 above) and record it in the repository.
- **House rules for any new code:**
  - no screen size `W`/`H` in rules;
  - new gameplay randomness through one function;
  - a new weapon takes its owner hero as an argument;
  - no `Infinity` in tables;
  - no sorts with a random comparator;
  - no new rule in hud.js.
- **The event table and reward-inbox design** (FACTS 4 F) as a paper design only. Server work, engine-neutral.

### Thrown away on one road: do not build now

- **Sorting the 63 files into folders: no.** It is churn on files other agents are editing, it is thrown away by a port, and it gains little. A one-page file map in the README does most of the good.
- **More performance work on the three.js view: no**, bug fixes only. It is all thrown away on the Godot road. On the JavaScript road the r18x upgrade comes first and would redo much of it.
- **New content (heroes, stages): no, until the decision.** Every hero adds roughly a hero file of 300 to 1,000 lines plus weapons and art [g] to the port, and each piece meets the ten translation traps. If the owner wants something for players during the trial, change balance numbers or add vows or bounties. Those are mostly data.
- **The multi-hero change to the fight: no.** Every report agrees it is written once, in the engine that ships co-op.
- **JavaScript-road stage 1 fight work: defer to after the decision.** That is the fixed step in `runFrame`, input records in `runPlayer`, `runRand` across the 85 calls, `gameEmit` for about 30 page hooks, stable ids, and moving card dealing from hud.js. Its *design* carries over as the spec for the Godot fight; its code does not. It is about 5 to 9 sessions [g] to spend only after a no-go. The one exception: if the trial is delayed by weeks, `runRand` and the 2 random-comparator sorts (game.js `runBossMoves.cavalry` and `evLanes`) are cheap and help parity on both roads.
- **The three.js r18x upgrade, Electron, Capacitor and the replay server: no**, all JavaScript-road only.

---

## 5. Questions for the owner (with my default)

1. **Are consoles a must, a maybe, or not wanted?** Default: "maybe later". Then the trial decides; a "must" decides for Godot today.
2. **Will you accept about 3 to 6 months [g] with no new content for players while the port runs?** Default: yes, if the trial passes.
3. **May single player require an internet connection?** Default: yes. The account rules then stay in JavaScript on the server on either road, and the port is smaller.
4. **May the Classic 2D view go?** Default: yes on the Godot road. Weak devices then rely on a low-quality 3D setting.
5. **May the trial download Godot and its export templates (about 1.1 GB [g])?** Default: yes. That covers the Godot program, the export templates and one small test add-on, with nothing else installed.

---

## 6. For the owner, in plain words

Both roads can reach your vision: server-held saves, leaderboards, events, co-op with friends, guilds, and play from a webpage or as a program. Neither engine makes co-op or guilds cheap. The servers, the network code and the co-op design cost about the same either way.

Porting to Godot is more total work. It buys:
- an editor you can open and look at;
- proper desktop, phone and (from 2027) console versions;
- a standard structure that hired help would recognise.

It costs:
- some months with no new content;
- a 10 to 15 MB download instead of 1 MB;
- a real chance it runs slower or looks worse than today.

Two of those risks are unknown, the speed of the fight in Godot and whether the look carries over. No one can measure them until Godot is installed.

My advice: allow the download, and let the team run a test of about one week with fixed pass marks, set in advance. You personally judge side-by-side pictures, how the game feels in your browser, and whether the editor makes sense to you. If it passes, port, and don't look back. If it fails, stay on JavaScript, knowing exactly why.

Until then, the team finishes the save system (useful on both roads), puts its tests into the project, and adds string ids to heroes and stages. It holds off on new heroes and stages, more 3D tuning, sorting files into folders, and the multi-hero fight. Each of those would be wasted on one of the two roads.

---

**Not checked by me:**
- the cause of the tick-cost gap (crowd density is a guess);
- Godot download and template sizes;
- whether Godot's random number generator gives the same results on every platform;
- phone frame rates;
- plan-port's line counts (accepted as given).

**Sources:**
- [Godot: Exporting for the Web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)
- [Pita: hosting a Godot 4 web export](https://pita.sh/blog/how-to-host-a-godot-4-web-export)
- [godot-plus #13](https://github.com/garrettlabs/godot-plus/issues/13)
- [Godot Benchmarks](https://benchmarks.godotengine.org/benchmark/2026-02-11_92a90a8e6/)
- [Game Developer: console porting](https://www.gamedeveloper.com/programming/godot-foundation-can-now-do-console-porting-without-going-through-w4)
- [GamingOnLinux](https://www.gamingonlinux.com/2026/12/w4-games-donated-console-porting-tech-to-the-godot-engine-foundation-so-its-now-free/)
- [AUTOMATON](https://automaton-media.com/en/news/open-source-game-engine-godot-to-make-console-porting-tools-free-of-charge-eliminating-fees-of-at-least-800-per-year/)
- [MultiMesh docs](https://docs.godotengine.org/en/stable/classes/class_multimesh.html)
- All other figures are from the road, trial and FACTS reports, as labelled.