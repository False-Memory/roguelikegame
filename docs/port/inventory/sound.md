# Sound inventory: sound.js and music.js, for the Godot 4.8 port

**What this part is:** `sound.js` (686 lines) makes every sound effect and the stage ambience in code. `music.js` (506 lines) composes the music while the game runs and plays it. Neither uses any audio file (grep found no `<audio>`, `.wav`, `.mp3` or `.ogg`).

**Size:** none of the 1,192 lines is a fight rule; it is all presentation (measured: neither file writes any rule state). About 560 lines are synthesis maths that could be baked to files, about 330 are a composer that has to become code, about 300 are playback, mixing and reacting to the game.

**Most likely to go wrong:** the music is composed live from a danger level the fight feeds it, using a seeded 32-bit random stream, so it cannot become a few fixed tracks without losing its reaction. Second risk: one sound listener calls `Math.random` inside the fight step (section D).

---

## A. Sound effects

### A.0 How every effect is made and played (read)

| Stage | What happens |
|---|---|
| Register | `sndRegister(name, def)` merges in `sndDefaults` = {bus:'sfx', vol:.4, min:.06, prio:1, poly:3, pitch:.04, var:2, peak:.8}. The seed is a hash of the name: `[...name].reduce((s,c)=>s*31+c.charCodeAt(0)>>>0, 7)`. Unless `len` is given, it is `min(3, max over layers of t + (dur ?? d*5+a))`. |
| Render (lazy, cached) | `sndRenderOne(def, v)` uses the random stream `sndRng((seed||1)*7919 + v*977)` (mulberry32). Variants v>0 shift every layer frequency by a factor `jit = 1+(rnd()-.5)*.05`. Layers are summed, then non-loops get a 10 ms fade at the end, then the buffer is scaled so its peak equals `def.peak`. Mono, sample rate `min(32000, device rate)`. |
| Layer `tone` | Waveform sine, tri, saw or square (no band limiting). Frequency glides exponentially from f to f1 over `gl` (default: the layer's length). Optional vibrato `vib:[rate, depth]`. Envelope: linear attack `a` (default .002 s), then exponential decay with time constant `d` (no d means it holds at 1). |
| Layer `noise` | White, pink (3 one-pole filters: .99765/.963/.57 with weights .099/.2965/1.0527, plus .1848·w, times .25) or brown (`br=(br+.02w)/1.02`, times 3.5). Same envelope as tone. |
| Layer `pluck` | Karplus-Strong. The ring of N=sr/f samples is filled with noise through a one-pole low-pass (coefficient .25+.75·bright, default bright .5). Feedback `fb=.001^(1/(d·sr/N))`, so it falls 60 dB in `d` seconds. Ignores `a` and the envelope. |
| Layer `bell` | Sum of partials `parts=[[ratio, amp, decayScale]]`, each a recursive oscillator with a random start phase, 2 ms attack, decay time constant `D·decayScale`. Partials above .45·sr are skipped. Three partial sets: `sndBellParts` (5 partials), `sndGongParts` (6), `sndRingParts` (4). |
| Layer `crack` | n short noise bursts (1.5 to 6.5 ms) placed at `pow(rnd, skew)·span·.85`, loudness .35 to 1. Optional overall decay `d`. |
| Layer `jingle` | n bell hits with `sndRingParts` at f·(1+rnd·.35), each decaying in .05 to .13 s. Optional overall decay `d`. |
| Filter (any layer) | `flt` lp, hp or bp: an RBJ biquad (the bp has a constant 0 dB peak), coefficients refreshed every 32 samples, cutoff sweeping exponentially from ff to ff1, capped at .45·sr, q default .707. Every layer ends with a 4 ms fade, then is multiplied by `g`. |
| Queue | `sndQ(name, x, g, rate, v)` does nothing until the audio context is running. Requests are gathered per sound: count n, pan sum, largest gain, last rate, last variant. Pan = `clamp((x-p.x)/480, -1, 1)·.75` from world x; NaN means centre. |
| Flush (every animation frame) | `sndFlush`: at most one voice per sound per frame. If less than `min` seconds have passed since the last play, the request stays queued; after .25 s waiting it is dropped and counted as merged. Played gain = `vol·maxGain·min(1.7, 1+.22·log2 n)`. Pan = the average. Rate = `(qrate||1)·(1+(rand-.5)·2·pitch)·(n>3?.97:1)`. Variant = the requested one, otherwise a random one. |
| Voices | `sndVoice`: 28 slots for the whole engine. `poly` counts only voices already sounding (start ≤ now). At or over poly, the sound's own oldest voice is replaced. Otherwise a free slot is used. Otherwise the slot with the lowest prio (oldest among equals) is stolen, but only if its prio ≤ the new sound's prio; if not, the new sound is dropped. A stolen voice fades out (5 ms time constant) and stops after 30 ms. Each voice is buffer, then gain, then an optional stereo panner, then its bus. A voice ends at `start + duration/rate + .02`. |
| `sndPlay(name, {delay, pan, gain, rate, v})` | With `delay>0` or `pan` set, it plays at once (or at the given delay) without the queue, with its own random pitch. Otherwise it goes through `sndQ`. |

### A.1 Every effect

Columns: **len** = buffer seconds (measured by loading the defs). **var** = number of pre-rendered variants. **pitch** = random spread of the playback rate (±). **min** = shortest gap between plays (s). **prio / poly** as above. Defaults where not stated: pitch .04, poly 3, prio 1.

**Weapons and unions. Trigger:** the fight event `fire(id)`, emitted from `artTick` (arts.js, about lines 814 and 820) at most once per weapon or union per fight step, whenever its cooldown was raised or `w.fire` was set. **Fight event.** The sound is chosen by `sndWeapon(id)`: first the `sndClassOf` table, then the def's `sound:`, then `snd:`, then `artSnd(id)`, then `'w_blade'`. Exception: `guqin` walks randomly over `w_gq0..6` (section D).

| Name | Made of (layers) | len | var | vol | min | Played by (measured mapping) |
|---|---|---|---|---|---|---|
| w_blade | band-pass white noise 2.2→6.5 kHz + 3300→3150 Hz sine ping | .25 | 3 | .30 | .07 | fang, thunder, rain, dew, mist, giant, swift, scholar, seal, iron, lotus, eye, shield, thread, rhythm, goldbell, mark, flame, frost, volt, venom, gale, needle, thorn, calm, inkstone, banner; unions loom, briar, gallop. Only weapons and unions emit `fire`; passives and inscriptions never sound. |
| w_blunt | low-passed noise 700→160 Hz + 120→48 Hz thump | .30 | 2 | .36 | .09 | writ, ram |
| w_string | pluck 440 Hz | .60 | 3 | .30 | .08 | chord; unions duet, echo |
| w_ink | band-passed pink noise + rising tone 700→1500 Hz | .30 | 2 | .30 | .08 | loop; union inksea |
| w_fire | low-passed pink noise + 10 high-passed cracks | .50 | 2 | .32 | .09 | lantern; union dawn |
| w_thunder | 30 cracks + brown noise low-passed at 300 Hz + high-passed hiss | .80 | 3 | .34 | .12 | **unused** (nothing maps to it) |
| w_bell | bell 587 Hz + 1174 Hz sine | 2.0 | 2 | .30 | .25 | bell, parry; union gate |
| w_paper | 14 band-passed cracks + high-passed noise | .20 | 2 | .28 | .08 | parasol; unions waltz, ledger |
| w_wind | pink noise band-passed 500→2400 Hz | .40 | 3 | .28 | .08 | hush |
| w_water | two rising blips + band-passed noise | .30 | 3 | .28 | .09 | **unused** |
| w_sword | noise swoosh + ring bell 2637 Hz | .60 | 3 | .30 | .07 | sword |
| w_fan | pink noise swoosh + 6 cracks | .30 | 3 | .26 | .08 | fan |
| w_staff | low-passed noise + 620/1240 Hz knock + 110→70 Hz thump | .27 | 2 | .34 | .09 | staff |
| w_daggers | two band-passed noise flicks 50 ms apart | .15 | 3 | .26 | .06 | daggers |
| w_gq0..w_gq6 | pluck on D-pentatonic degree i + octave sine | 1.1 | 1 | .32 | .05 | guqin (poly 4, pitch .002) |
| w_brush | pink swoosh + hiss + rising tick | .30 | 3 | .30 | .08 | brush |
| w_ringdao | noise swoosh + 7-hit jingle 2600 Hz | .27 | 3 | .32 | .10 | ringdao |
| w_spirit | noise swoosh + 1760→2350 Hz tone with vibrato | .40 | 3 | .26 | .08 | spirit |
| w_ribbon | pink noise band-passed 700→2800 Hz | .50 | 3 | .24 | .10 | ribbon |
| w_quake | 80→38 Hz sine + brown rumble + low-passed cracks | .70 | 2 | .42 | .20 | quake |
| w_shade | band-passed pink noise + 220→150 Hz triangle | .30 | 3 | .26 | .10 | shade |
| w_knives | high noise flick + 4200 Hz tick | .10 | 3 | .24 | .06 | knives |
| w_palm | 40 cracks + hiss + brown boom | .92 | 3 | .34 | .12 | palm |
| w_gourd | triangle 210→120 Hz + pink noise + cracks | .61 | 2 | .30 | .12 | gourd |
| w_spear | band-passed noise + 2100 Hz tick | .26 | 3 | .30 | .08 | spear |
| w_talisman | band-passed cracks + rising tone | .20 | 3 | .26 | .08 | talisman |
| w_hammer | jingle 900 Hz + low-passed noise + 95→45 Hz thump | .51 | 2 | .36 | .12 | hammer |
| u_tribulation | bell 440 Hz + 40 cracks + brown rumble | 2.0 | 2 | .40 | .40 | tribulation |
| u_wildfire | pink noise band-passed 1.5→3.5 kHz + 16 cracks | .60 | 2 | .34 | .12 | wildfire |
| u_halberd | swoosh + 90→40 Hz thump + ring bell 1900 Hz | 1.1 | 2 | .40 | .20 | halberd |
| u_tempest | swoosh + jingle 1800 Hz | .30 | 3 | .34 | .10 | tempest |
| u_myriad | swoosh + jingle 2900 Hz | .35 | 3 | .34 | .12 | myriad |
| u_vermilion | pink noise + 1500→2600 Hz tone with vibrato | .60 | 2 | .32 | .14 | vermilion |
| u_pillar | brown rumble + gong bell 330 Hz | 1.52 | 2 | .36 | .20 | pillar |
| u_eclipse | low pink swoosh + high flick at .12 s | .25 | 3 | .30 | .10 | eclipse |

Counted: 53 arts and 18 unions (measured, scratch `map.cjs`).

**Combat, growth, loot, danger, flow.** "Fight" means the event is emitted inside the fight step in game.js or arts.js. "Flow" means start, end or menus.

| Name | Bus | Made of | len | var | vol | min | prio | poly | pitch | Trigger (every call site) |
|---|---|---|---|---|---|---|---|---|---|---|
| hit | sfx | low-passed noise 1600→500 Hz + 180→90 Hz thump | .12 | 4 | .20 | .045 | 0 | 4 | .12 | Fight: `hit` (game.js `hit()`, about line 717) when not a crit. Panned by e.x. Every damage instance, quiet ones included. |
| crit | sfx | hiss + ring bell 1900 Hz + 150→70 Hz thump | .30 | 3 | .26 | .08 | 1 | 3 | .08 | Fight: `hit` with crit=true |
| kill | sfx | pink noise sweep + 240→110 Hz tone | .25 | 3 | .20 | .06 | 0 | 3 | .10 | Fight: `kill` (`kill()`, about line 737), not elite, not master. Kills are counted for one frame and played once per frame at the last kill's x, if fewer than 6. |
| killmany | sfx | pink noise + 22 cracks + 90→50 Hz thump | .60 | 3 | .30 | .22 | 1 | 2 | .04 | The same per-frame count when ≥6 kills; gain `min(1.4, .8+kills·.03)` |
| elite | sfx | two 65→45 Hz thumps + gong 147 Hz | 1.82 | 1 | .45 | .6 | 2 | 3 | .04 | Fight: `elite` (`spawn()`, about line 247) |
| elitedie | sfx | gong 196 Hz + pink noise + jingle | 1.4 | 2 | .42 | .3 | 2 | 3 | .04 | Fight: `kill` of an elite |
| hurt | sfx | triangle 170→75 Hz + low-passed noise | .25 | 2 | .42 | .28 | 3 | 1 | .06 | Fight: `hurt` (`hurt()`, about line 684) |
| ward | sfx | bell 1250 Hz + hiss | .9 | 2 | .38 | .15 | 3 | 1 | .04 | Fight: `ward` (`hurt()` when the ward absorbs the hit) |
| revive | sfx | triangle 220→880 Hz + bell 880 Hz + pink sweep | 2.1 | 1 | .50 | 1 | 3 | 3 | .04 | Fight: `revive` (`hurt()`, second wind). Also ducks music to .4 for 1.5 s, release 1 s. |
| heal | ui | two bells (D-pentatonic degrees 19 and 24) | .88 | 1 | .22 | .7 | 1 | 3 | .04 | Fight: `heal(n)` (`heal()`, about line 697). The amounts are summed; it plays each time the sum reaches 8, then the sum resets. |
| dash | sfx | pink noise band-passed 400→2600 Hz | .40 | 3 | .32 | .12 | 2 | 1 | .04 | Fight: `dash` (`dash()`, about line 677) |
| lowhp | sfx | two low thumps (a heartbeat) | .42 | 1 | .34 | .5 | 3 | 1 | 0 | Polled per frame in `sndGame` (no event): hp/max < .25 and hp > 0. Three beats 1.1 s apart, then one every 9 s at gain .7. The count resets only once hp/max > .4. |
| qi | ui | bell 1175 Hz with partials [1, 2, 3] | .25 | 1 | .15 | .035 | 0 | 3 | .004 | Fight: `pickup('qi', o)` (`runCollect`, about line 897). Rate = `2^(penta[min(streak>>1, 7)]/12)`; the streak grows (max 20) when pickups are less than .6 s apart on the audio clock. |
| jade | ui | two ring bells 2350/2790 Hz | .36 | 2 | .28 | .08 | 1 | 3 | .04 | `pickup('jade')` |
| shard | ui | two ring bells 3135/4700 Hz | .6 | 2 | .28 | .1 | 1 | 3 | .04 | `pickup('shard')` |
| page | ui | band-passed cracks + pluck | .92 | 2 | .32 | .2 | 1 | 3 | .04 | `pickup('page')` |
| pick | ui | pluck + bell | .5 | 2 | .22 | .1 | 1 | 3 | .04 | `pickup` of stone, bun or talisman |
| vortex | ui | pink noise sweeping 3000→400 Hz | 1.1 | 1 | .34 | .5 | 1 | 3 | .04 | `pickup('vortex')` |
| gear0..gear4 | ui | rising bell arpeggio of r+1 notes; noise shimmer from r ≥ 2 | 1.0 to 1.28 | 1 | .26+.05r | .12 | 1, or 2 for r>2 | 3 | .04 | `pickup('gear', o)` with r = `clamp(o.item.rarity, 0, 4)` |
| chest | ui | brown creak + knock + 3 plucks + bell | 1.54 | 1 | .42 | .3 | 2 | 3 | .04 | Fight: `chest` (`runOpenChest`, about line 870). The `pickup('chest')` event that follows plays nothing. |
| levelup | ui | 5 rising plucks + bell | 1.3 | 1 | .40 | .3 | 2 | 3 | .04 | Fight: `levelup` (`runLevelUp`). Silent in the 'lobby' phase, which mutes the start-level bonus level-ups during `start()`. |
| card | ui | noise + 2 plucks | .54 | 1 | .36 | .15 | 1 | 3 | .04 | Menu: `picked` (hud.js `hudPick`; ascent.js gift about line 327) |
| reroll | ui | 24 cracks + pink noise | .3 | 2 | .30 | .12 | 1 | 3 | .04 | Menu: `reroll` (hud.js `hudReroll`) |
| banish | ui | pink noise + cracks + 220→110 Hz triangle | .6 | 1 | .32 | .15 | 1 | 3 | .04 | Menu: `banish` (hud.js `hudBanish`) |
| awaken | ui | pink sweep + 3 bells | 2.3 | 1 | .50 | 1 | 3 | 3 | .04 | `awaken` (arts.js `artCheckAwaken`: from a card or chest pick, a grant, or `artInit` at start). Ducks music to .5 for 1.5 s, release 1 s. |
| union | ui | gong 98 Hz + 55→40 Hz thump + 5 plucks + bell | 2.6 | 1 | .55 | 1 | 3 | 3 | .04 | `union` (arts.js `artForge`, from a pick or grant). Ducks music to .35 for 2.2 s, release 1.5 s. |
| warn_fire / warn_spout / warn_ice / warn_arrows | sfx | 1 to 1.3 s swells: noise + cracks, brown + tone, tone + jingle, saw + brown | 1.2 to 1.3 | 1 | .34 to .38 | .8 | 2 | 3 | .04 | Fight: `storm` (`runStorm`). The look comes from `runMod.storm.look`: stages 0 to 2 fire, 3 spout, 4 ice, 5 arrows. |
| burst_fire / burst_spout / burst_ice / burst_arrows | sfx | impact layers per look | .38 to .7 | 3 | .40 to .42 | .15 | 2 | 2 | .04 | Fight: `hazard('storm', h)` in `runHazardKinds.storm` when each circle lands. The 4 to 7 circles of one storm merge into one voice. |
| quake | sfx | 60→30 Hz + brown + cracks | 1.4 | 2 | .48 | .4 | 3 | 3 | .04 | Fight: `hazard('quake')` (master move quake, through `runHazard`) |
| whirl | sfx | pink sweep + low tone | 1.3 | 1 | .44 | .4 | 3 | 3 | .04 | Fight: `hazard('whirl')` |
| fissure | sfx | 35 cracks + brown | 1.0 | 2 | .42 | .3 | 2 | 3 | .04 | Fight: `hazard('fissure')`, emitted once per fissure on its first step in `runHazardKinds.fissure` (a delayed fissure counts too) |
| missile | sfx | narrow band-passed noise | .18 | 3 | .22 | .09 | 1 | 3 | .10 | Fight: `hazard('missile')` from `runShoot`: every foe or master projectile |
| evwarn | sfx | 4 thumps + saw swell | 1.6 | 1 | .45 | 1 | 3 | 3 | .04 | Fight: `event('warn')` (`evBegin`) |
| evbegin | sfx | gong 131 Hz + thump | 2.0 | 1 | .45 | 1 | 3 | 3 | .04 | Fight: `event('begin')` (`evFire`). Music also ducks to .6 for 1 s, release 1 s (music.js). |
| bossin | sfx | 5 drum hits + gong 82 Hz + pink noise | 3.0 | 1 | .55 | 2 | 3 | 3 | .04 | Fight: `boss` (`runSummonBoss`; ascent.js guardian, about line 190). Ducks music to .35 for 2.5 s (release 1.5 s) and ambience to .4 for 3 s (release 2 s). |
| bossdown | sfx | gong 98 Hz + pink noise + jingle | 3.0 | 1 | .55 | 2 | 3 | 3 | .04 | Fight: `bossdown` (`kill()`). Ducks music to .3 for 2.5 s, release 2 s. |
| cast_volley / cast_quake / cast_blink / cast_whirl / cast_cross / cast_cavalry | sfx | .9 to 1.6 s wind-up swells | .9 to 1.6 | 1 | .36 to .44 | .8 | 3 | 3 | .04 | Fight: `cast(e)` (`runBossWind`), key `'cast_'+e.special.attack`, panned by e.x |
| hit_volley / hit_blink / hit_cross / hit_cavalry | sfx | impact | .4 to 1.5 | 1 | .36 to .46 | .5 | 3 | 3 | .04 | **Derived, no event.** On `cast` the listener stores `castAt = time + e.wind`; `sndGame` plays `'hit_'+attack` once the fight's `time ≥ castAt`, panned by boss.x. There is no hit_quake and no hit_whirl: those land as hazard sounds. |
| gust | sfx | pink band-pass swell + 700→950 Hz tone | 3.0 | 1 | .36 | 3 | 2 | 3 | .04 | **Polled:** `run.gust` going from false to true (Jade Gate, `runGust`; no event) |
| runstart | ui | thump + gong 147 Hz + pink sweep | 1.72 | 1 | .42 | 1 | 3 | 3 | .04 | Flow: `start` |
| victory / defeat | ui | gong + 7 rising plucks + 2 bells / 6 falling plucks + gong 73 Hz | 3.0 | 1 | .50 / .45 | 2 | 3 | 3 | .04 | Flow: `end(r)` depending on r.won. Ducks music to .3 for 3 s, release 2 s. |
| tally | ui | ring bell 1568 Hz + tick | .15 | 1 | .16 | .04 | 2 | 3 | 0 | 1.6 s after `end`: 10 plays through `sndPlay` with delay `i·.085`, rate `1+i·.06`, pan 0 |
| rankup | ui | gong 110 Hz + 6 plucks + bell | 2.6 | 1 | .50 | 1 | 3 | 3 | .04 | On `end`, if `rankIndex()` is higher than it was at `prestart`: `sndPlay` with delay 2.8 s |

**Interface (all on the ui bus, prio 2 unless stated).** Trigger: the `ui` event, mapped by `sndUiNames`, plus pause and resume.

| Name | Made of | len | var | vol | min | Triggered by |
|---|---|---|---|---|---|---|
| ui_click | 1800 Hz + 900 Hz ticks | .06 | 2 | .24 | .03 | `ui('click')`: every hall.js `hallPress` without its own kind; every hud.js modal `[data-act]` press; settings choice rows (`hudSetPick`, hall.js gfx option about line 1022). Also called directly: moving the Effects slider calls `sndPlay('ui_click')`. |
| ui_page | pink noise sweep | .15 | 2 | .20 | .05 | `hallSay('page')` in `hallOpen` when the page changes |
| ui_open | pink sweep + pluck | .55 | 1 | .24 | .05 | `hallSay('open')`: `hallOpenItem`, dialog open (about line 1008); hud.js `hudHelp` `ui('open', 'help')`; and the `pause` event (`pauseGame`) |
| ui_close | reverse sweep + pluck | .48 | 1 | .22 | .05 | `hallSay('close')`: `itemClose`, dialog backdrop click; hud.js `hudClose` after help; `resume` when from 'paused' (resuming from 'choosing' is silent) |
| ui_buy | jingle + bell | .55 | 2 | .30 | .08 | `hallRecruit` success; `hallTreeBuy` success |
| ui_upgrade | 2 plucks + bell | .77 | 1 | .32 | .08 | `enhance` success |
| ui_equip | ring bell 820 Hz + triangle 140 Hz | .30 | 2 | .30 | .08 | `equip` |
| ui_error | two falling triangles 196/165 Hz | .25 | 1 | .26 | .15 | Failures: `hallRecruit`, `hallAscend`, `hallTreeBuy`, `hallClaimFailed`, `enhance`; vows.js vow step refused (about line 272) |
| ui_star (prio 3) | 5 rising bells | 1.28 | 1 | .36 | .2 | `hallAscend` success |
| ui_claim | jingle + pluck + bell | .75 | 1 | .32 | .1 | `hallClaim`, `hallClaimBonus` |

Any other `ui` kind is silent. The help button sets `hallUi.ui=''`, so it makes no click; `hudHelp` emits its own 'open' instead.

**Ambience.** The ui bus also covers loot and level-up so they stay audible while a card panel is open. The amb bus is used only here.

| Name | Made of | len | var | vol | Notes |
|---|---|---|---|---|---|
| amb0 to amb5 (loop) | `sndBed`: pink or brown noise of 8.5 s × slow "swell" sines with whole cycles per loop (floor .05) → fixed lp/bp/hp filters → the first .5 s crossfaded with the tail so the loop is seamless. peak .6 | 8 | 1 | .28 / .32 / .12 / .30 / .30 / .30 | One per stage (index = `stage` clamped 0..5). Started on `start` by `sndAmbStart`: random start offset of 0 to 7 s, linear fade-in over 2.5 s to `vol`. Stopped on `end` and `lobby`: fade with time constant .5 s, stop after 2.5 s. |
| amb0 Bamboo Court | bp 520 q .6, hp 150 | | | | details a_knock, a_leaves every 1.5 to 4 s |
| amb1 Ember Pass | brown, lp 380 | | | | a_ember ×2, a_pop every .4 to 1.6 s |
| amb2 Moon Shrine | lp 900, hp 200 | | | | a_cricket ×2, a_owl every .6 to 2.2 s |
| amb3 Reedmist Ferry | lp 700, hp 90 | | | | a_drip ×2, a_reed every .8 to 2.5 s |
| amb4 Frostbell Monastery | bp 850 q .5 | | | | a_whistle, a_ice every 2 to 5 s |
| amb5 Jade Gate | bp 320 q .7 | | | | a_sand, a_whistle every 2 to 5 s |
| a_knock .21 s v3 · a_leaves .9 s v3 · a_ember .15 s v4 (pitch .2) · a_pop .08 s v3 · a_cricket .485 s v3 (8 chirps at 4300 Hz) · a_owl 1.25 s v1 · a_drip .08 s v4 (pitch .15) · a_reed 1.4 s v3 · a_whistle 2 s v3 · a_ice .4 s v3 · a_sand 1.6 s v3 | | | | | `sndAmbDetails` (per frame, only in the 'run' phase) plays these through `sndVoice` directly, so `min` does not apply. Choice is uniform over the list (duplicates weigh double). Gain vol·(.6..1.1), random pan ±.8, random rate ±pitch. All prio 0. |

Totals (measured): 130 sounds, 241 variants, 219.1 s, 13.38 MB as 16-bit mono 32 kHz WAV.

---

## B. Music (music.js)

### B.1 Instruments (rendered per (instrument, MIDI pitch, variant) into mono 22,050 Hz buffers; read)

| Instrument | Kind | Buffer s | Gain g | Range (MIDI) | Synthesis | Variants |
|---|---|---|---|---|---|---|
| qin | ks | 2.4 | .95 | 38 to 74 | Karplus-Strong (`musKS`: fractional-delay ring of 4096 samples, loop gain `10^(-3/(f·dec))`, low-passed noise burst) + body (`musBody`: 3 band-pass resonances + low-pass) | 0 plain, 1 slide up from a whole tone below, 2 vibrato, 3 harmonic (3 partials) |
| zheng | ks | 1.6 | .75 | 43 to 88 | as qin, brighter | 0 to 3 |
| pipa | pipa | 1.8 | .62 | 50 to 86, sus | .5 s KS pluck + body | 0 single, 1 tremolo (repeats every 1/(12.5+2·rnd) s at loudness .65 to 1) |
| dizi | wind | 2.2 | .50 | 67 to 93, sus | wavetable (8 harmonics) + band-passed breath noise + buzz waveshaper, vibrato 5.6 Hz | 0 |
| xiao | wind | 2.3 | .62 | 55 to 81, sus | wavetable (5 harmonics), breathier, vibrato 4.8 Hz | 0 |
| erhu | bow | 2.2 | .46 | 55 to 86, sus | saw wavetable + 3 formant band-passes + low-pass 5200 Hz, vibrato 6 Hz | v-5 = slide in semitones (v 1 to 9) |
| bell | bell | 1.7 | .34 | 72 to 100 | 5 partials + noise strike | 0 |
| fdrum | fdrum | .5 | .50 | (36) | swept sine + band-passed noise | 0, 1 |
| bdrum | bdrum | .9 | .62 | (36) | swept sine + low-passed noise | 0, 1 |
| wood | wood | .22 | .36 | (36) | 2 partials + click | 0, 1 |
| gong | gong | 3.6 | .45 | (36) | 10 partials (base 92 Hz, or 140 Hz for v1) + noise | 0, 1 |

Every buffer is scaled to peak .9 with a 30 ms fade at the end. The random stream is `musRng(m·131 + v·7 + i·1009 + 17)`, so each buffer is deterministic. The cache is an LRU of 3.5 M samples (keeps at least 8 buffers).

### B.2 Pieces (measured with scratch `pieces.cjs`)

| Key | Name | Mode | Tonic | bpm | Lead / answer | Accompaniment | Percussion | Rhythm | Cycle 0 |
|---|---|---|---|---|---|---|---|---|---|
| lobby | Hall of Mist | gong | 50 | 64 | qin / dizi | arp | none | calm | 30 bars, 112 s |
| results | Still Water (quiet) | yu | 45 | 52 | qin / xiao | sparse | none | calm | 31 bars, 143 s |
| trial:0 | Bamboo Court | zhi | 55 | 80 | dizi / zheng | arp | wood | flow | 90 s |
| trial:1 | Ember Pass | shang | 52 | 96 | pipa / erhu | pulse | drum | flow | 75 s |
| trial:2 | Moon Shrine | yu | 57 | 58 | xiao / qin | sparse | bells | calm | 124 s |
| trial:3 | Reedmist Ferry | jue | 50 | 72 | zheng / xiao | arp | none | flow | 100 s |
| trial:4 | Frostbell Monastery | gong | 53 | 54 | qin / bell | drone | temple | calm | 133 s |
| trial:5 | Jade Gate Frontier | yu | 48 | 84 | erhu / dizi | drone | march | flow | 86 s |
| master:s | T + " - Master" | same | same | max(112, round(bpm·1.4)): 112, 134, 112, 112, 112, 118 | lead = erhu if T.lead is qin, zheng or xiao, else T.lead; answer pipa (erhu if lead is pipa) | ost (pipa) | battle | fast; floor intensity .65; rest .04 | 28 bars, 50 to 60 s |
| ascent:s | T + " - Ascent" | same | tonic+2 | round(bpm·1.15) | lead = T.ans (dizi if bell), answer = T.lead | same | same | calm becomes flow; asc=1 | 65 to 116 s |
| win:s / lose:s | T | | | T.bpm | | | | | 3 bars / 4 bars, played once |

Modes (scale steps): gong [0,2,4,7,9], shang [0,2,5,7,10], jue [0,3,5,8,10], zhi [0,2,5,7,9], yu [0,3,5,7,10]. Accompaniment instrument by style: arp, pulse and sparse use zheng; drone uses qin; ost uses pipa.

### B.3 Composition (read; deterministic given the key and the intensity history)

| Step | Rule |
|---|---|
| Seeds | Deck seed = `musHash(key)` (FNV-1a with `Math.imul`). Motifs: `musRng(seed)` draws 3 motifs {rhythm from `musRh[rh].m`, steps from `musSteps=[-2,-1,-1,-1,1,1,1,2,2,-3,3,0]`, start from [0,2,3,1,4]}. Plan per cycle: `musRng(seed·31 + c·7919 + 1)`. Shared stream for phrases, accompaniment and percussion: `musRng(seed ^ 0x9e3779b9)`, reseeded every new cycle with `musRng(seed ^ (cycle·0x85ebca6b))` (JS ToInt32 semantics). |
| Plan (`musPlan`) | intro (4 bars on cycle 0, 2 if ost, 2 on later cycles); A: 4 two-bar phrases (lead/answer, motifs 0,0,1,1, ending half/tonic) + 1 rest bar; B: 4 phrases (register +2, or -1 when cycle%3==1, on the first two; transforms drawn from `musTfs`) + rest; A': 3 phrases (the last a cadence) + 2 rest bars (3 if quiet). The first phrases of cycle 0 are untransformed. win = 3 cadence bars; lose = 4 (the 4th silent). |
| Phrase (`musPhrase`) | First half = motif rhythm and steps from the instrument's home scale index. Transforms: inv, ret, seq (+2), aug (doubled up to 6 beats), orn (split notes ≥1 beat into note + neighbour). Second half walks to the target (tonic 0, half 3, open 1 or 2) and lands on a long note in an 8-beat frame. Notes are skipped with probability `rest` (never the first or last). Velocity `.72` (`.55` quiet) `+ .18·sin(π·mid/8) + (r-.5)·.08`, ×.85 on the last note. Variant: ks uses 2 if len ≥ 1.5 and r<.45, else 1 if r<orn·.5; bow uses interval+5 if 0<|iv|≤4 and r<.55; pipa uses 1 if the note lasts ≥ .7 s. Wind and bow get a grace note .07 s early with probability `orn`. bell adds an octave echo one beat later on notes ≥2 beats. Lead pans -1, answer +1. |
| Accompaniment (`musAcc`) | Root pattern [0,0,-2,0,3,0,-1,0] per bar (0 on a cadence). Velocity (.38, or .3 quiet) + .12·I. arp: 8-step pattern, eighths if I > .3 or rhythm is flow. pulse: quarters; adds a note at beat 3.5 if I > .4. sparse: even bars, plus a harmonic every 4th bar. drone: bar note + optional (r<.6). ost: fixed 4-note ostinato. |
| Percussion (`musPerc`) | Base per piece: wood, drum, bells, temple (gong every 8 bars), march, battle (full kit, gong every 8 bars, fill every 4th). **Battle layer for pieces that are not battle:** I>.12 frame drums; I>.3 bass drum (not march) + random wood ghosts (`r()<I`, so the shared stream's draw count depends on I); I>.5 more drums + pipa tremolo on even bars; I>.75 gong every 4 bars + fill. Low health: extra bass drum offbeats (and downbeats if I ≤ .3). Ascent floor `fl`: ≥3 bell on odd bars; ≥6 bass drum on beats 1 and 3; ≥10 gong every 4 bars. |
| Extras in `musBar` | In the intro, a qin harmonic on even bars (not quiet, not ost). On a cadence bar, a bell (not with battle). |

### B.4 Scheduling and reaction (read)

| Item | Rule |
|---|---|
| Clock | `setInterval(musTick, 90)` after the audio context exists. Events are composed up to `now+2.2 s` and played when `t < now+.45`. Events later than `now-.06` are dropped (counted as skipped). |
| Voice cap | 18 music voices (separate from the 28 effect slots). At ≥18 only events with pr≥2 (melody) play; at ≥22 none. A missing buffer is rendered on the spot: always for pr≥2, otherwise at most one per tick. Buffers for queued events are pre-warmed within 2.5 ms per tick. |
| Notes | Note gain = `e.v·ins.g`, through one of 3 panners (-.42, 0, .42). Sustained instruments are released with gain time constant .07 at `t+dur` and stopped .4 s later. |
| Piece choice (`musTarget`, polled every 240 ms) | state running, paused or choosing: master if `boss` exists, else ascent if `ascOnNow()`, else trial (index from global `stage`). State over: `musEndKey` (win:s or lose:s, set on `end`) or results. Anything else: lobby. When a once-piece is done and is still the wanted piece, it switches to results. |
| Crossfade | A new deck fades in linearly; every old deck fades out linearly over the same time (sources due after the fade are stopped, the queue cleared). Fade: .05 s if silent, master 1 s, win/lose .5 s, results 3 s, else 2.5 s. |
| Danger (`musDanger`, only in the 'run' phase) | `min(1, min(1, foes.length/70)·.6 + min(.3, elites·.12) + (event on? .2) + (low? .25))`, where low = hp/max < .3 and hp > 0. `musI` moves toward it by ×.35 going up and ×.12 going down per poll. In 'lobby' it resets to 0; in paused or choosing it stays frozen. Deck I = max(floorI, ascent ? min(.9, .15+.05·floor) : 0, the key is trial/ascent/master ? musI : 0). |
| Events | `start` clears the end key, musI and the event flag. `end` sets musEndKey = (won ? 'win:' : 'lose:') + stage. `lobby` clears the end key. `event('begin')` sets event on and ducks music to .6 for 1 s; `event('finish')` sets it off. |
| Silent or hidden | When muted, music volume ≤ .001, or the page is hidden: no notes play; the deck skips ahead bar by bar on the beat grid and its queue is dropped. The same happens when the timer was throttled (`barT < now-1`). |
| Reverb | `musOut` (gain .55) feeds the music bus directly and through a convolver (stereo noise impulse 2.2 s, decay time constant .55 s, 12 ms attack, `musRng(77)`) with a .2 wet gain. |

---

## C. Mixer, settings, start-up, hidden page (read)

| Item | Detail |
|---|---|
| Graph | Buses sfx, ui, amb and music (gains) → mix → DynamicsCompressor (threshold -14 dB, knee 10, ratio 8, attack 3 ms, release 180 ms) → WaveShaper soft clip (linear to .6, then `.6+.34·tanh((a-.6)/.34)`, 1025 points) → out gain → destination |
| Bus levels (`sndApply`, every 100 ms from the frame loop and on visibilitychange) | out = mute ? 0 : master × (hidden ? 0 : 1), time constant .05 hidden / .08. sfx = effects × leveller × (paused ? 0 : 1) × duck, time constant .05. ui = effects × duck. amb = effects × .9 × (run 1, choosing .55, paused .3, lobby/over 0) × duck, time constant .35. music = music × (paused .45, choosing .8, else 1) × duck, time constant .25. Phase comes from the global `state`: running→run, paused, choosing, anything else→lobby. |
| Density leveller | Smoothed count of sfx voice starts per second; above 14/s the sfx bus is multiplied by `max(.56, sqrt(14/dens))` |
| Ducking | `sndDuck(bus, level, hold, release)`: holds at `level` until `until`, then rises linearly over `release`; the lowest active duck wins; a repeat of the same bus and level extends the hold |
| Settings key | localStorage `mistbound.audio.v1` = {master:.7, music:.55, effects:.7, mute:false}. On load each volume must be finite and is clamped 0..1; mute only if strictly `true`. Saved on every change. saves.js copies this key into save files on export and import (`savKeySnd`; checked only as "plain"; `sndLoad` cleans it on reload). |
| Settings rows | Pushed into `hudExt.settings` (pause menu and lobby Settings dialog): toggle "Sound" (= !mute), sliders "Master volume", "Music", "Effects" (0..1, step .05). Moving the Effects slider plays ui_click. |
| First gesture | No audio context until the first `pointerdown`, `keydown` or `touchend` (capture listeners on window). `sndInit` builds the graph, starts the frame loop, runs `sndOnReady` callbacks (music setup), then starts the warm-up (renders every def in idle callbacks). Later gestures resume a suspended context unless the page is hidden. Every play request before that is dropped (`sndQ` and `sndPlay` return when the context is not running), so the lobby music starts at the first click or key. |
| Hidden page | Out bus → 0 (time constant .05). The frame loop stops with requestAnimationFrame, so no flush, no ambience details, no lowhp. Music ticks skip ahead silently. Separately, game.js pauses the run on window `blur`. |
| Failure | No WebAudio means every call is a no-op; errors are counted in `sndStats` / `musStats` and logged once. |

---

## D. Every Math.random (measured: 10 calls on 8 lines in sound.js, 0 in music.js)

| Where (function, about line) | What it draws | Runs inside a fight step? |
|---|---|---|
| `sndPlay`, about line 280 | playback rate jitter for a delayed or panned play | Only from the `end` listener (rankup) and from `sndGame` (tally), so no. `end()` runs during banking, synchronously, and only if the context is running. |
| `sndVoice`, about line 303 | random variant | From the flush (frame loop), ambience details, or `sndPlay` inside `end()`. Not in a step. |
| `sndFlush`, about line 328 | playback rate jitter | Frame loop only |
| `sndAmbStart`, about line 539 | loop start offset 0 to 7 s | **Synchronously inside `start()`** through `gameEmit('start')`, only if the context exists. Account flow, not a step. |
| `sndAmbDetails`, about lines 552 to 554 (5 calls) | next detail time, which detail, gain, pan, rate | Frame loop only |
| `on('fire')` guqin, about line 610 | random walk of the guqin note index | **YES.** It runs inside `artTick` during the fight step, every time the guqin fires, **even with no audio context** (the draw happens before `sndQ`). In the browser it takes numbers from the same `Math.random` stream as the rules. Once the JS game has its own seeded fight stream this stops mattering. In Godot, use a view-only RandomNumberGenerator. |

music.js has no `Math.random`: all its randomness is `musRng`, seeded by key, cycle and note. That is why sim.md's count ("sound 4, music 2") is out of date.

---

## E. Two ways to carry the sound into Godot

### E.1 Test run (measured; scratch `render.cjs`, `comp.cjs`, `reach.cjs`; output in `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/sound/out/`)

| Test | Result |
|---|---|
| Every effect rendered in Node with the game's own `sndRenderOne` (no browser) | 241 buffers, 219.1 s, 13.38 MB WAV (16-bit mono 32 kHz), 8.1 s in the vm |
| Same buffer in headless Edge and in Node, for hit, levelup and bossin | **Identical hashes** (6f5e20389b6a, 804894e49071, 5eeac42b41a3). The baked buffers are exactly what the game plays. |
| hit, through an OfflineAudioContext with the master chain | raw .12 s, peak .80, RMS .166; after the chain peak .043, audible .123 s; render 2.6 ms; 7.7 KB raw WAV |
| levelup | raw 1.3 s, peak .80, RMS .137; after the chain peak .388; 25 ms; 83 KB |
| bossin | raw 3.0 s, peak .80, RMS .153; after the chain peak .519; 16 ms; 192 KB |
| With and without the compressor (gain = vol × .7 × .7) | hit: peak .078 dry, .030 compressed. levelup: .150 dry, .272 compressed. bossin: .216 dry, .390 compressed. The WebAudio compressor cuts short clicks by about 8 dB and lifts long sounds by about 5 dB (its automatic make-up gain). See G. |
| 10 s of music, trial:2 calm, music.js graph with reverb | 6 notes, 5 distinct buffers, rendered in 675 ms. Peak L/R .125/.147, RMS .013/.024. 1.76 MB stereo WAV at 44.1 kHz. 6 notes is what the code gives for Moon Shrine's 58 bpm intro (checked by hand: bar 0 = 3 events, bar 1 = 1, bar 2 = 2 before 10 s). |
| Music note buffers that can be reached | **491 buffers, about 994 s, 41.8 MB** WAV at 22 kHz. Measured by composing 120 bars of all 32 keys × I in {0..1} × low × floor {0,4,8,12} × 6 seeds; the live seeds are a subset. Upper bound, every pitch × every variant: 785 buffers, 1,598 s, 67 MB. |

Plausibility: lengths match each sound's `len`, peaks sit at the designed .8, the tails reach the full length, and the music note count matches the code. I did not listen to the files.

### E.2 Comparison

| Family | (1) Bake to WAV with a script | (2) Rewrite the synthesis in GDScript (AudioStreamGenerator or generated AudioStreamWAV) | Recommendation |
|---|---|---|---|
| Effects (weapons, combat, loot, danger, interface) | **Loses nothing.** The buffers are deterministic per (name, variant) and measured identical. The randomness lives in playback (variant pick, pitch, pan, merging), which is ported as code. 13.4 MB as WAV (Ogg smaller; not measured). | About 400 lines of per-sample DSP (biquad, Karplus-Strong, partials, noise colours). GDScript is far slower than V8 (guessed, not measured; Godot not run). Needs exact float and 32-bit `imul` emulation to match. godot-now.md notes that procedural audio is not available in Godot's default web audio mode [cited there, not checked]. | **(1)**, plus a ported playback layer |
| Ambience beds and details | Loses nothing (the beds are already seamless 8 s loops). | as above | **(1)**, plus the detail scheduler as code |
| Music | (a) Fixed tracks: lose the live reaction to danger, low health, events and Ascent floors, and the endless variation. 32 keys × e.g. 3 min × 2 intensity layers ≈ 1.8 GB WAV (computed from 10.1 MB per stereo minute). (b) **Bake only the ≤491 note samples (≈42 MB WAV) and port the composer** (`musPiece`…`musFill` plus the `musTick` logic, about 330 JS lines): loses nothing except exact timing and the convolution reverb. | Instrument synthesis in GDScript (about 160 JS lines), same cost concerns as above. | **(1b): baked notes plus the composer as GDScript.** The composer needs a mulberry32/FNV port with 32-bit wrap (`imul`, `>>>0`, `^` ToInt32). Note timing in Godot: AudioStreamPlayer has no start-at-time call; scheduling must go through a polyphonic stream or player pool driven by `_process` and AudioServer timing (not checked in Godot 4.8). |
| Reverb | IR rendered once to WAV | | Godot has no convolution effect as far as I know (not checked). Use AudioEffectReverb on the music bus, tuned by ear. |
| Master chain | | | AudioEffectCompressor plus a limiter on Master; the exact soft-clip curve and the WebAudio make-up gain will not match. Accept a level match by ear. |

**Naming the fight's sound cues as events.** The fight should emit meaning, not sound names; the sound module maps events to sounds, as today. Every event needs the world x for pan.

| JS event | Fields the sound uses | Proposed Godot fight event |
|---|---|---|
| fire | weapon/union id | `weapon_fired{id}` |
| hit | e.x, crit | `foe_hit{x, crit}` |
| kill | e.x, e.elite, e.boss | `foe_killed{x, elite, master}` |
| elite | e.x | `elite_spawned{x}` |
| boss (game.js and ascent.js) | | `master_arrived` |
| bossdown | | `master_fell` |
| hurt / ward / revive / dash | | `hero_hurt`, `ward_blocked`, `hero_revived`, `hero_dashed` |
| heal | amount | `hero_healed{amount}` |
| levelup | | `level_up{level}` (note the start-level silence rule) |
| pickup | kind, o.x, o.item.rarity | `pickup{kind, x, rarity}` |
| chest | | `chest_opened` |
| storm | runMod.storm.look | `storm_warned{look}` |
| hazard | type, h.x, h.look | `hazard_struck{type, x, look}` (storm, quake, whirl, fissure, missile) |
| cast | special.attack, e.x, e.wind | `master_cast{attack, x, wind}`. The view plays `hit_<attack>` when fight time ≥ cast time + wind, or the fight could emit `master_strike{attack, x}`. |
| event | phase | `trial_event{phase: warn, begin, finish}` |
| awaken / union | id | `art_awakened{id}`, `union_forged{id}` (inside the choice command) |
| picked / reroll / banish | | menu/command results: `choice_picked`, `choice_rerolled`, `choice_banished` |
| (polled) run.gust starting | | `gust_started`, or the view reads the state |
| (polled) hp/max | | the view reads the hero's hp |
| prestart, start, end, lobby, pause, resume, ui | | flow and menu signals outside the step |

---

## F. Proposed Godot modules (lines are estimates, guessed from the JS sizes)

| Module | Contents | Est. lines |
|---|---|---|
| `tools/bake_audio.cjs` (Node, outside Godot) | Loads the game's sound.js and music.js (as `render.cjs` does), writes 241 effect WAVs + 6 loops + ≤491 note WAVs (or the full 785) + the reverb impulse + a JSON manifest of each sound's vol, min, prio, poly, pitch, var, bus, len and loop | 150 |
| `view/audio/sound_defs.json` (generated) | 130 entries plus the weapon→sound table (`sndClassOf` + `snd:` fields, measured mapping in A.1) | data |
| `view/audio/mixer.gd` | Buses Master/SFX/UI/Amb/Music, compressor and limiter, per-phase levels, ducking, density leveller, mute, focus loss and hidden window, settings load/save under the key `mistbound.audio.v1` plus the four settings rows | 180 |
| `view/audio/sfx_player.gd` | Request queue with per-frame merging, min/poly/prio, 28-voice pool with stealing and fades, variant and pitch draws from a view RNG, pan from x relative to the hero | 250 |
| `view/audio/sound_listener.gd` | Event→sound mapping (all rows of A), kill merging, qi streak pitch, heal sum, lowhp beats, gust edge, master strike timing, tally burst, rank-up check, guqin walk | 200 |
| `view/audio/ambience.gd` | Stage loop start/stop and fades, detail scheduler | 80 |
| `view/audio/music_composer.gd` (pure, no nodes) | Modes, pieces, rhythms, `musRng`/`musHash` with 32-bit wrap, deck, plan, phrase, accompaniment, percussion, cadence, bar, fill | 420 |
| `view/audio/music_player.gd` | Target poll, decks and crossfades, danger/intensity smoothing, lookahead scheduling, 18-voice cap, sustain release, silent skip-ahead | 220 |
| `tests/audio_composer_parity` | Event list per key and intensity script, compared with JS output | 150 |
| (not recommended) synthesis port | `sndLayer` + `musRender` in GDScript | 600 |

---

## G. Oddities (copy them, do not fix them)

1. **Unused sounds.** `w_thunder` and `w_water` are registered but nothing maps to them. The art `thunder` maps to w_blade and never fires anyway (it is a passive).
2. **Rule-stream draw in a listener.** The guqin listener draws `Math.random` inside the fight step even when audio is off (D).
3. **The master's impact sound depends on fight time.** It is triggered by comparing fight `time` with `castAt` in a per-frame audio poll, not by an event. No sound exists for the quake and whirl impacts beyond their hazard sounds.
4. **Two low-health thresholds.** lowhp sounds at hp < 25% and re-arms only above 40%; the music's "low" flag uses 30%.
5. **Silent level-ups at start.** `levelup` is muted in the 'lobby' phase, so the start-level bonus level-ups in `start()` are silent. `awaken` and `union` at `artInit` are **not** muted. Any sounds during `start()` happen before `runstart`.
6. **Silent victory sweep.** `runSweepField` after a victory calls `runPickups` without emitting `pickup`, so the swept loot is silent.
7. **Chest pickup.** A chest triggers both `chest` (sound) and `pickup('chest')` (silent).
8. **Merged storm.** All circles of one storm merge into one burst voice per frame; louder by `1+.22·log2 n`, rate ×.97 if n>3.
9. **Pan ignores the camera.** Pan uses world x minus hero x over 480, whatever way the 3D camera faces.
10. **Lost requests.** Requests rate-limited by `min` for more than .25 s are dropped. Before the first gesture everything is dropped, so there is no lobby music until the first click or key.
11. **Guqin walk never resets.** `sndGqStep` keeps its value across runs. `sndG.inRun` and `sndG.eliteDie` are written but never read.
12. **Warm-up order.** The comment suggests loops first, but `pop()` renders non-loops first, in reverse registration order, and the loops last.
13. **Compressor level shift.** Measured offline: the WebAudio compressor makes short transients (hit) about 8 dB quieter and long sounds about 5 dB louder. Relative loudness in the browser depends on this; a Godot compressor will differ. The offline start-up state may exaggerate it (not tested live).
14. **Music depends on intensity history.** The shared composition stream draws `r()<I` only when I > .3, so the notes depend on the danger history, not only on the key.
15. **Same-sounding masters.** Masters of stages 2, 3 and 4 share lead erhu, answer pipa and 112 bpm (the tempo floor). Ascent stage 4 replaces the bell lead with dizi.
16. **Win/lose keys and the Ascent.** win/lose use the global `stage`; in an Ascent run they use that same stage index. After a once-piece ends the music goes to "Still Water" (results).
17. **Danger counts the whole array.** `musDanger` counts `foes.length` including any dead foes still in the array (removal timing not checked) and walks the whole array every 240 ms.
18. **Hidden-page backlog (not tested).** While the page is hidden, effect requests may keep collecting (the context stays running) and would play merged on return. The game itself pauses on window blur.
19. **Saves carry audio settings.** Exported save files include the audio settings; the Godot import must accept and carry `mistbound.audio.v1`.

---

## H. Not read / not checked

- Earlier reports: I skimmed only the sound parts of code-map.md, assets.md, sim.md and parity.md; I did not read content.md, road-godot.md, judge.md or the map-*.md files beyond the line about the audio key.
- hall.js and hud.js: I read only the `ui`-event paths (`hallPress`, `hallSay`, the modal click, settings, pick/reroll/banish). I did not list every `hallActs` and `hudActions` key; each one makes a plain `ui_click` unless it names a kind.
- Whether `foes` holds dead entries between steps (G17).
- Godot behaviour: Godot was not run. Its convolution support, AudioStreamGenerator speed, web mode limits and scheduling precision are unverified.
- Live (real-time) level balance and listening: only offline waveform statistics, no listening.
- Ogg sizes were not measured.
- The r3*.js files, hud.js and hall.js contain no audio code (grep found no snd/mus/Audio references outside sound.js, music.js and saves.js); I did not read them in full.