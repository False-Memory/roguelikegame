The inventory follows.

# Inventory: view-fight (the 3D fight drawing)

**What this part is:** the 31 files that draw the 3D fight: camera and renderer, foes, heroes, masters, shots, zones, telegraphs, status marks, effects, held weapons, decals and the character kit. They are read for two things: what a stand-in Godot view must show so the game can be played and read, and every place this drawing code reads from, or writes into, the fight.

**How big:** 20,342 lines (measured, `wc`). There are **0 lines of real rules**. About 14,300 lines build models and rigs (r3kit, r3hero0-6, r3heroes, r3boss0-5, r3bosses, r3foes) and about 6,100 lines are camera and per-frame effects (measured by file). Still, about 25 rule constants are copied into the drawing code (section H), and 2 places write into the fight's `artRun.vfx` list (section B).

**Most likely to go wrong:** these files call `Math.random` on 44 lines (measured). Today that is the same `Math.random` the rules draw from. Also, five rules in game.js depend on the screen size W/H (section C). If the seeded rule stream is shared with view code, or W/H is not frozen into the fight, the same seed will not replay the same fight. A smaller risk: a lot of what the player reads is inferred by the view from edges in rule timers (a hp drop means a hurt flash, a cooldown jump means a strike). The port should emit these as events instead.

Labels: **measured** = a script or grep I ran. **read** = read in the code. My scratch script is `C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/view-fight/looks.cjs`.

---

## A. Everything drawn that carries gameplay information

Fight globals the drawing reads (read): `p` (hero), `foes`, `drops`, `effects`, `hazards`, `boss`, `run`, `artRun`, `time`, `state`, `stage`, `chosen`, `W`, `H`. It also reads rules tables: `heroes`, `runKinds`, `runBosses`, `evRivals`, `evWarn`, `evShrineR`, `runZig`, `rarities`. It calls these rule helpers, all pure reads (read): `artVisible`, `evPulse`, `ax4RamR`, `ax4GallopR`, `ascOnNow`, plus `ax2S.still` and `vowRun.deg.hunted`.

### A1. Hero (r3heroes.js `r3hFrame`, `r3hBuild`)
| Element | File / function | Fight state read | Why the player needs it | Godot stand-in |
|---|---|---|---|---|
| Hero body, position, facing | r3heroes `r3hFrame` | `p.x, p.y, p.moving, p.dash, p.dx, p.dy, p.face` (initial facing), `chosen`, `heroes[i].color` | where am I, which way am I going | capsule tinted in hero colour + facing wedge |
| Ground halo ring r≈30 at the feet, plus a copy drawn with no depth test so it stays visible under a master or a crowd | `r3hBuild` / `r3hFrame` | `p.x, p.y`, `heroes[hi].color` | finding yourself in a crowd | flat ring with `no_depth_test` |
| Hurt flash (~85 ms) | `r3hFrame` | edge: `p.hp < lastHp` | you were hit | albedo flash; better: a `hurt` event |
| I-frame shimmer | `r3hFrame` | `p.inv` (strength `min(1,p.inv*4)`), `state` | you are invulnerable | alpha/emission pulse while `inv>0` |
| Dash pose plus afterimages (one every 45 ms, fading over 0.25 s) | `r3hFrame` | `p.dash>0` | dash is active (i-frames, slip through rings) | stretch the capsule while dashing (afterimages are T2) |
| Strike / attack pose | `r3hFrame` | `artRun.ws[heroes[hi].weaponId].t` jumps up by more than 0.04 → strike lasting `clamp(t*.6,.18,.34)` s | the signature weapon fired | short scale pop; better: a `weapon_fired` event |
| Ward bubble (pops in 0.32 s when it breaks) | `r3hFrame` | `p.ward` (truthy) | a shield is up / just broke | translucent sphere |
| Awakened motes (7 sprites) | `r3hFrame` | `p.awake` has any key | at least one weapon is awakened | T1 (the HUD already shows it) |
| Victory / defeat pose | `r3hFrame` | `state==='over'`, `boss.dead||boss.hp<=0` | end of run | T2 (results screen) |
| Hand anchor (`r3hHand`) used by chains, threads, lantern and glints | `r3hFrame` | the model's hand bone, relative to `p.x/p.y` | where held weapons attach | fixed offset from the capsule |
| Ring count on the Yan Zhaoxue model | r3hero6 (about line 340) | `artRun.ws.ringdao.rings` or `ws.gallop.rings` or `ws.gate.rings` | rings charged toward the roar | label or pips (also A9) |

### A2. Ordinary foes (r3foes.js `r3fFrameFn`): 7 kinds `bandit scout guard archer rider warden thief`
| Element | Fight state read | Why | Stand-in |
|---|---|---|---|
| Body per kind, scale `e.r/baseR` (baseR: bandit 18, scout 14, guard 24, archer 16, rider 17, warden 26, thief 16) | `e.kind, e.x, e.y, e.r, e.dead, e.boss`, `e.kind!=='rival'` | what it is, where, how big (`r` is the hit radius) | one MultiMesh per kind (capsule, radius `e.r`), with a colour per kind |
| Facing | `e.lane.dx/dy` (riders), thief faces away from the hero, others face the hero; frozen while `e.stun>0` | where the charge goes (rider lanes) | yaw of the instance |
| Elite (palette swap, gold glow billboard) | `e.elite`, `e.special.color` (tints the aura) | elites are tougher and drop loot | tint plus a halo instance |
| Thief gold glow | `e.kind==='thief'` | a target to chase | halo instance |
| Hit flash (70 ms, white 1.8×) | edge `e.hit` rising (rules set `e.hit=.11`, game.js `hit`, about line 709) | the hit landed | instance colour; better: a `hit` event |
| Frost tint | `e.slow>0` | slowed | instance colour |
| Stun stars (3 per foe) | `e.stun>0` | stunned | small instances above the head |
| Archer bow draw | `e.kind==='archer' && e.cd<.7 && e.stun<=0 && distance to hero² < 313600` | arrow coming (tell) | a "draw" flag on the instance |
| Spawn rise out of the mist (0.7 + seed·0.3 s) | `e.seed`, first frame seen | T2 (purely visual, the foe is already live) | none |
| Death topple and ink splat (0.45 s) | foe gone from `foes` with `e.hp<=0 && !e.gone`; `e.kx, e.ky, e.slow, e.elite, e.seed` | a kill | T2; better: a `kill` event |
| Variant parts, flutter phase, lean, bob, roll | `e.seed`, `e.speed` (stride uses the measured movement) | none | T2 |
| Overhead hp bar and name (game.js `runDrawOverlay3d`, not my file) | `e.hp, e.max, e.elite, e.name, e.kind` | damage done; named rivals | Control bar from a projected position |

### A3. Masters and the rival (r3bosses.js `r3bFrame`, `r3bUpdate`, `r3bApply`, `r3bDie`; art r3boss0-5)
| Element | Fight state read | Why | Stand-in |
|---|---|---|---|
| Body (height `e.r*3.8*.9`; rival `max(64,e.r*3.2*.88)`), facing toward the hero or the lunge | `e.boss`, `e.kind==='rival'`, `e.x, e.y, e.r, e.dead, e.look, e.special.{look,attack,color}`, `p.x/p.y` | the master | tall capsule in `e.special.color`; rival #ff7a6a |
| Charge wind-up ring (r 51-56, shrinking second ring) | `e.charge<.6` → k = `1-charge/.6` | lunge in under 0.6 s | flat ring, opacity `.35+.6k` |
| Lunge streak | `e.charge>2.55 && e.vx!==undefined`, `e.vx, e.vy` | lunging now (0.45 s) | stretched flat quad behind |
| Cast wind-up / release pose | `e.wind>0`, `e.windMax` → k; release 0.5 s after the wind-up ends (view only) | special attack coming | glow pulse (the telegraph is in A4) |
| Aim of the leaf-blade fan (Qing) | `e.aim` (r3bosses `r3bApply`, r3boss0) | volley direction | covered by the A4 fan |
| Whirl target / turn (boss3) | `e.to` | where the whirl lands | covered by A4 |
| Lane twist (boss5) | `e.lanes[0].dx/dy` | cavalry lane | covered by A4 |
| Boss5 enraged look (cloak torn, brighter) | `e.hp < e.max*.5` (same threshold as the rules, game.js about line 447) | casts more often | tint change |
| Hit flash (70 ms, at most every 250 ms) | edge `e.hit` | the hit landed | flash |
| Frost tint | `e.slow>0` | slowed | tint |
| Stun stars | `e.stun>0` | stunned | stars |
| Blink burst (Abbess) | position jump of more than 120 units in a frame | she teleported | burst ring at the new spot |
| Appear (0.45 s squash) | new rig | spawn | T2 |
| Death dissolve (boss 1.7 s, rival 0.8 s, `gone` 0.45 s, on real time once `state==='over'`) | `e.hp<=0 && !e.gone`, `e.gone` | the kill | fade over 1.7 s |
| Rival duel crouch / dash / rest | `e.duel.{phase,t,ax,ay}` (aim lasts 0.75 s) | duel tell | pose flag (the lane is in A4) |
| Rival pre-stock (view preloading only) | `run.ev.{id,phase,who.hero}`, `boss`, `time`, `vowRun.deg.hunted`, `ascOnNow()`, `chosen`, `evRivals` | none | none |

### A4. Telegraphs (r3tele.js; one instanced ground-decal shader with circle, segment, chevron and glow shapes)
| Element | Function | Fight state read | Stand-in |
|---|---|---|---|
| Storm danger circle that fills as the strike nears | `r3tlHazards` | `hazards[type=storm].{x,y,r,life,max}`, k = `1-life/max` | flat disc plus a growing inner disc |
| Quake ring (moving front) | `r3tlHazards` | `hazards[type=quake].{x,y,r,max}`, alpha `1-r/max` | ring |
| Master casts, k = `1-e.wind/e.windMax`. **volley**: 7 lines from `e.aim + i·0.15`, length 420. **quake**: ring `e.r+40k`, ring `e.r+60`. **whirl**: circle r 150 and core 46 at `e.to`. **cross**: 4 lanes from `e.org||e` along `e.aim + j·90°`, length 620, width 52k, plus 4 thin diagonals. **cavalry**: `e.lanes[].{x,y,dx,dy,len}`, width 60, fill grows with k. **blink**: circle r 50 at `e.to` | `r3tlCast` | `boss.wind, windMax, special.attack, special.color, aim, to, org, lanes, r, x, y` | segment and ring decals |
| Event: **ambush** (warn) | `r3tlEvents` | `run.ev.{id,phase,t}`, `evWarn`=3, `p.x/y`, **R = min(W,H)·0.46** (view-only radius) | 20 chevrons in a ring |
| Event: **stampede** | `r3tlEvents` | `s.lanes[].{x,y,dx,dy,len}`, `s.laneT` (k=`1-laneT/3`) | lanes 70 wide |
| Event: **encircle** | `r3tlEvents` | warn: 16 marks at r 360 around the hero; then `s.cx, s.cy, s.R` | ring |
| Event: **thief** (warn glint) | `r3tlEvents` | `s.spot` | glint |
| Event: **shrine** | `r3tlEvents` | `s.spot`, `evShrineR`=95, `s.phase`, `s.hold` (/3), `s.t` | circle, hold-progress ring, rising lantern |
| Event: **rival** | `r3tlEvents` | warn: `s.spot`; then `s.rival.duel.{phase,t,ax,ay}`, `e.r`; lane 390 long, `e.r*2` wide, k=`1-t/.75` | lane decal |
| Jade Gate gust | `r3tlGust` | `run.gust.{dx,dy,t}`; strength `min(1,(5-t)/.5, t/.8)` | wind arrow or particles showing direction |
| Event **moon** | not native (game.js `evDrawMoon`, screen overlay) | `run.ev` | HUD tint (other inventory) |

### A5. Enemy missiles, whirlpool, fissures (r3fx.js `r3xMissiles`, `r3xWhirlFissure`)
| Element | Fight state read | Stand-in |
|---|---|---|
| Missile; look `leaf` (master volley), `shard` (12-way, game.js about line 403), else arrow | `hazards[type=missile].{x,y,vx,vy,look}` | small oriented capsule, colour per look |
| Whirlpool: ring r, core ring, spiral arms, fade `life/.4` | `hazards[type=whirl].{x,y,r,core,life,color}` | rings |
| Fissure: warning dashes while `delay>0` (k=`1-delay/wait`), then a zigzag crack (`runZig`) of `n` arms, length `len` | `hazards[type=fissure].{x,y,a,n,len,delay,wait,life,max,color}` | segment decals |

### A6. Player shots (r3shots.js `r3sFrame`): `artRun.shots` (cap 256 drawn; rules cap 240)
| Field read | Looks (regex scan: every rule look is known to the view) |
|---|---|
| `s.x, s.y, s.a, s.look, s.src, s.age, s.r, s.life, s.lob, s.flight` | blade heaven myriad dagger lotus shadow umbra knife steel petal bloom talisman sunseal bluefire feather dragon wave inkdot crescent; added by r3artx: needle shuttle thorn thornv (by `src` 'briar'). Lob (gourd): arc height `sin(π·age/flight)·85` plus a ground shadow. `wave`/`crescent`/`dragon` are sized by `s.r`. Unknown look falls back to blade |
| Stand-in | MultiMesh per shape class (blade / disc / ring / lob ball plus shadow), colour per look |

### A7. Zones and auras (r3zones.js `r3zFrame`; r3artx0 parasol; r3artx3 loopfire/inksea)
| Element | Fight state read | Stand-in |
|---|---|---|
| Ground zones (34 slots = `artCaps.zones`): wine, dragonfire, samadhi, embers, scorch, petals, sigil, ink, inkheavy, inkfire; parasol (r3artx0); loopfire and inksea polygons (r3artx3 uses `z.pts`) | `artRun.zones[].{x,y,r,life,max,look,spin,fuse,every,pts,rot}`; ink tick flash from `(age-fuse)%every` | disc of radius r, colour per look, alpha by life; polygon mesh for `pts` |
| Solar pillar aura, R=250·`p.area` | `p.fused.pillar`, `p.area`, `artRun.ws.pillar.aura`, `p.haste` (period `.4/haste`) | ring plus a pulse |
| Golden Bell dome (r 44) and its flash | `p.passives.goldbell`, `artRun.vfx[look=goldbell].{life,max}` | dome |
| Dancer's Rhythm (r 30) | `p.passives.rhythm`, `artRun.flow` | ring, alpha = flow |
| Hush / Echo domes | `p.hero===4`, `p.weapons.hush`/`p.fused.echo`, `ws.hush`/`ws.echo` `.{x,y,r,R}` | dome of radius R, fill r |
| Quiet Mind ring and Held Chord charge arc | `p.passives.calm`, `ax2S.still>=.5` or `artRun.calm` (/.25), `ws.chord.c` (≥1 = full) | ring plus an arc |
| Duet notes circling | `ws.duet.notes` (≥12 turns gold) | count label or pips |
| Ram / Gallop momentum wedge | `ws.ram.{m,hx,hy}`, `ws.gallop.{m,hx,hy,rings}`, radius `ax4RamR(m,lv,awake)` / `ax4GallopR(m)`, `p.awake.ram` | flat wedge |
| Parry guard arcs | `ws.parry.{up,left}`, `p.dx/dy` | arc(s) |
| Gate shields, rings, fury | `ws.gate.{g,rings,fury}` | orbiting discs, pips, ring |
| Escort Banner | `p.passives.banner`, `time-artRun.roared<4` | pole marker |

### A8. Held weapons (r3held.js `r3mFrame`; r3artx0/1/3)
| Element | Fight state read | Stand-in |
|---|---|---|
| Flying swords (Sword Spirit; Myriad) | `p.weapons.spirit`, `ws.spirit.blades[].{x,y,a,mode}`, `p.awake.spirit` (gold, plus a ring of `72·p.area`), `p.fused.myriad`, `ws.myriad.spirit.blades` | small blade instances |
| Meteor hammers / Iron Tempest heads | `ws.hammer.heads[].{x,y,r,a}`, `p.awake.hammer`; `ws.tempest.{heads,spin2}` | spheres of radius r plus a line to the hero |
| Blade rings (Tempest r=`80·area`, 6 blades; awakened Knives r=`88·area`, 4 blades) plus 3 wind arcs r `105·area` | `ws.tempest.spin2`, `ws.knives.spin`, `p.awake.knives`, `time` | orbit instances (the radii are copies of the arts.js constants) |
| Vermilion Bird | `ws.vermilion.bird.{x,y,a}` | marker |
| Shadow clones (Shade, Eclipse) | `ws.shade.clones[].{x,y,flash}`, `ws.eclipse.clones`, `p.awake.shade`, `p.dx/dy/moving` | dark capsules |
| Needle / Loom pins and threads, cut sparks | `ws.needle/loom.{pins[].{x,y,t,max},k,sp[16].{x,y,t}}`, `p.awake.needle` (threads between pins) | pin markers plus lines |
| Parasols (waltz pair, toss, snap) | `ws.waltz.par[2].{x,y,toss,rot}` (R=150·area); vfx `needletoss/parasoltoss/parasnap` `.{life,max,r,x,y,land,rot}` | discs |
| Lantern / Dawn beam cone | `ws.lantern` / `ws.dawn` `.{a,half,r,flash}` | flat sector |
| Thorn pins, briar marks | vfx `thornpin.{foe,life,max}`; `foes[].fx.th` (1 mark per stack, max 6) | spike plus pips |
| Cinnabar path; Writ/Ledger case rings | `ws.loop.pts`, `ws.inksea.pts`; `ws.writ/ledger.cases[].{foe,hp0,need,t,T}` (progress `(hp0-e.hp)/need`, timer `t/T`) | line strip; two arcs around the foe |
| Ledger tags | `foes[].fx.ind > time` | small card |

### A9. Status marks (r3status.js `r3tFrame`): iterates `artRun.sick` (a Set)
| Mark | Fight state read | Stand-in |
|---|---|---|
| Frozen: disc, ring, 3 shards | `e.fx.iceT>0`, `e.r`, `e.boss` (height) | blue disc |
| Chilled ring | `e.fx.chillT>0` | ring |
| Burning flame (blue for wildfire) | `e.fx.burnT>0`, `e.fx.burnSrc==='wildfire'` | orange/blue cone |
| Poison drops, one per 4 stacks (max 3; 2 on low quality) | `e.fx.psnT>0`, `e.fx.psn` | green dots |
| Assassin's Mark ticks | `p.passives.mark`, `e.elite||e.boss` (**only foes inside `sick`**, see H) | 4 ticks |

### A10. Drops (r3fx.js `r3xDrops`), culled beyond 1900 units of the camera
| Type | Fields | Stand-in |
|---|---|---|
| qi (size grows with `o.value`), jade (larger if `value>=5`), stone, shard (colour `heroes[o.hero].color`, beam), page (beam), bun, vortex, talisman (beam), chest (big beam), gear (colour `rarities[o.item.rarity][1]`, beam if rarity ≥2, ring if ≥3) | `drops[].{x,y,type,value,hero,item.rarity}` | MultiMesh per type, colour coded; beams as tall thin cylinders |

### A11. game.js effects list (r3fx.js `r3xEffects`), plus floating text (game.js overlay)
| Kind (`runFxKind`) | Fields | Stand-in |
|---|---|---|
| bolt (lightning) | `f.x, f.y, f.life, f.max` | vertical line plus a ring |
| puff | same | T2 |
| spark | `f.spark` (colour) | T2 |
| ghost | `f.r` | T2 |
| ring / burst (default; radius shrinks `(f.r||40)·(1-k)`) | `f.r, f.color` | ring (gameplay: blast radius) |
| damage number / text (game.js `runDrawOverlay3d`) | `f.damage, f.crit, f.text, f.color` | Label3D or a projected Control |

### A12. Weapon vfx (r3artfx.js plus r3artx0-4 looks), from `artRun.vfx`
| Fields read | Looks (regex scan: none missing) | Stand-in |
|---|---|---|
| `f.x, f.y, f.r, f.a, f.half, f.color, f.spin, f.stun, f.seed, f.look, f.life, f.max, f.follow, f.foe, f.land, f.rot` | acquit after aurora azure bell bloomBurst bolt bookclose boom briarburst chain chime chordring cleave collapse crescent dawnsweep echoflash eclipse goldbell heavens hushbreak hushpop lanternflare leap loopseal meteor needleplant needletoss parasnap parasoltoss peak pillar pillarFall qinring ramhit ribbon riposte roar splash split stomp sweep thornpin thrust tribulation verdict wheel | one generic "flash shape" per look class: sector (`a`, `half`, `r`), ring (`r`), line. These show where the hits landed |

---

## B. Places where drawing code writes fight state, calls rules, or draws random numbers

| File | Function | Effect |
|---|---|---|
| **r3artfx.js** | layer `frame` (about line 509) | `if(f.follow){f.x=p.x;f.y=p.y}` **writes into `artRun.vfx` entries**. This runs before the `artVisible` check, for every vfx whose look is known. The 2D painter does the same (arts.js about line 2078). No rule reads vfx x/y (grep: rules only touch `vfx` for push, cap, life and `artKeep`), so there is no gameplay effect, but it is fight-list state. |
| **r3artx1.js** | `r3x1PinFx` (thornpin look) | `f.life=0` when `f.foe` is dead or `hp<=0`, and `f.x=e.x; f.y=e.y`. It writes `artRun.vfx` **only for pins inside `artVisible` (depends on W/H)**, so the vfx list length depends on the screen, and so does the cap (`artCaps.vfx`=200) that refuses new vfx. No rule depends on vfx. The same write exists in artsx1.js `ax1FxPin` (2D). |
| r3core.js | `r3WarmWait` | Writes the game-loop clock `runLast=now+1e7` to hold the run during the "Entering the trial" warm-up (no sim steps), then `runLast=r3Last`. It stops the clock but writes no fight field. |
| r3core.js | `r3SetGfx`, `r3CamWheel` | localStorage `mistbound.gfx.v1` (graphics settings: mode, quality, shadows, post, cine, camera, zoom, fps, fpsShow, v). Not the account save. |
| r3bosses.js | `r3bRig` | `seed:(e.seed||Math.random())` |
| r3bosses.js | `r3bFx` | 4 `Math.random` per mote (10-22 motes per rig) |
| r3bosses.js | `r3bPrebuild`, `r3bRivalStock` | build stand-in foe objects (not in `foes`) with `seed:Math.random()*9`. **Called from a rules file:** ascent.js `ascPrebuildEcho` → `r3bPrebuild` (only when `r3On`), so in 3D a rules path consumes `Math.random`. |
| r3fx.js | `r3xDecal`, `r3xHitFx`, `r3xKillFx`, `r3xParticles`, `r3xEffects` | 10 `Math.random` lines; the count per frame depends on hits, kills and frame rate |
| r3decals.js | `r3dHero`, `r3dFoes`, `r3dScars`, `r3dScarPut` | 15 `Math.random` lines |
| r3boss4.js | canvas texture painting | 9 `Math.random` lines (at build) |
| r3artx4.js | `r3x4DustEmit` | 3 `Math.random` lines |
| r3kit.js | cloth init (about line 1115) | `t:Math.random()*10` |
| r3hero2.js | texture (about line 103) | `Math.random` only if `K.rng` is missing |
| r3artx4.js | `r3x4Frame` | calls rules functions `ax4RamR`, `ax4GallopR` (pure: they read `p.area`) |
| r3artfx, r3artx0-4, r3status | many | call `artVisible` (pure, reads `p`, `W`, `H`) |
| r3tele.js | `r3tlEvents`, `r3tlGlint`, `r3tlLampAt` | call `evPulse` (pure, reads `time`) |
| r3bosses.js | `r3bRivalWant` | calls `ascOnNow()` (pure) |
| r3artx0, r3artx1, r3artx3 | top level | mutate **view tables** `r3sLooks` and `r3zLookId` (parasol, loopfire and inksea are set to hidden there). Not fight state. |

The grep for direct assignments to `p/run/artRun/boss/time/kills/state/stage/peril/foes/drops/effects/hazards` and their fields found **no other writes** (measured). Every hit was a local variable or GLSL. `foes.length` is only read (r3foes `r3fLast`).

Total `Math.random` in my files: **44 lines** (measured). Today the rules use the same global `Math.random`; the parity report already notes that view draws interleave with rule draws depending on frame rate. Rules also draw randoms **only for visuals**, and the port must keep these draws in the rule stream: `e.seed` and `e.cd` at spawn, artVfx `spin` (arts.js about line 1231), thief sparkles (`runFx`, game.js about line 366), rival `u.t=2.2+Math.random()`.

---

## C. Camera, and rules that depend on the screen

### C1. Camera (r3core.js `r3UpdateCamera`, `r3CamFit`, `r3CamWheel`, camera layer `begin`)
| Rule | Value (read) |
|---|---|
| Projection | perspective, vertical fov 38°, near 10, far 12000; looks at (x, 18, z) |
| Position | (x, sin(pitch)·dist, z + cos(pitch)·dist); world (x,y) maps to Godot (x, height, y) |
| Far distance `base` | `clamp(650, 2200, W·0.92 / (2·tan(fov/2)·aspect))` |
| Zoom steps | 0 Far, 1 Near, 2 Close. Per step: k [1, .8, .62]; pitch [.93, .9, .85] rad; reach [0, 250, 230]; lead [0, .35, .5]. Phone (aspect <.8): kPhone [1, .72, .5], reachPhone [0, 190, 150]. Linear blend between steps (`r3CamLerp`) |
| Lead | the focus sits `lead` world units toward the camera (+y) at Near/Close |
| Zoom easing | `zoom += (zoomT-zoom)·(1-e^(-7·real))`, snaps when the gap is under .002 |
| Follow | `cam += (target-cam)·(1-e^(-9·real))`, using **real** frame time (capped .1 s), so it also moves while paused |
| Mouse wheel | only while running, over the canvas, without Ctrl. Pixels per notch: deltaMode 1 → ·40, 2 → ·800; step = clamp(±240)/200; saved after 400 ms. Camera name: z<.5 far, <1.5 near, else close |
| Start | zoom jumps to the saved value (no glide); camera at `p.x`, `p.y+lead`. If nothing is saved and innerWidth <600, starts at Near |
| Shake | `shakeX = sin(r3Time·83)·run.shake·14`, `shakeY = cos(r3Time·71)·run.shake·14`. `run.shake` is set by the rules (`runShake(n)=max`, decays by dt in the rules); `r3Time` only advances while running |
| Fog | near = dist·0.95, far = dist·2.2 (or a per-stage `fogK`) |
| Sun shadow box | follows the camera |
| Cinematic moments | r3cine.js hook (not my file; its header says it only reads the sim) |

### C2. Rules that depend on W/H, the screen, or what is drawn (read by grep; rules files are not mine)
| Where | Rule |
|---|---|
| game.js `spawn` (about line 234) | spawn point on the screen edge: `edge = min(W/2/|dx|, H/2/|dy|)`, then `+45 + rand·spread` (`near`: edge·.75) |
| game.js (about line 385), master AI | catch-up speed if `d > min(W,H)·.47` |
| game.js `runMoveFoes` (about line 451) | `far = hypot(W,H)·.8 + 160` |
| game.js pickup `talisman` (about line 857) | burst radius `max(W,H)·.6`; hits every foe with `|dx|<W/2 && |dy|<H/2` |
| game.js `evLanesAt` (about line 1086) | lane length `hypot(W,H)+400` |
| W/H source: land.js | `scale = clamp(clientWidth/1250, .62, 1.25)`, `W = clientWidth/scale`, `H = clientHeight/scale` |
| Drawing only (no rule effect) | `artVisible` (arts.js), `runOnScreen`, foe cull `max(W,H)·1.15`, the ambush ring radius, evPointer. **But** artVisible decides the B-row vfx writes |
| Camera zoom / `r3Cam` / `r3Gfx` | no rule reads them (grep) |

---

## D. Timings: who owns them

| Timing | Owner | Detail (read) |
|---|---|---|
| Hero weapon fire | rules (`artRun.ws[id].t`) | the view infers a strike from a jump in `t` of more than 0.04. The strike lasts `clamp(t·.6, .18, .34)` s (view) |
| Hero dash | rules `p.dash` | afterimages every .045 s, fade .25 s (view) |
| Hurt | rules (`p.hp`, `p.inv`, `run.hurtT` for the vignette in game.js) | flash .085 s from the hp drop (view); shimmer `sin(t·38)` |
| Hero death / win | rules `state='over'` | pose and over-animation on real time (view) |
| Foe hit | rules `e.hit=.11` | flash .07 s on the rising edge (view) |
| Foe spawn rise | view only | .7 + seed·.3 s |
| Foe death | rules remove the foe at once | .45 s corpse (view) |
| Archer wind-up | rules `e.cd` (reset 2.6, fires at `cd<=0 && d<560`) | draw shown while `cd<.7` and d<560 (view copies 560²) |
| Master charge | rules `e.charge` (reset 3; lunge while `>2.55`, 520 u/s) | ring while `<.6`; lunge pose k=`(3-charge)/.45` (view copies 3, 2.55, .6) |
| Master cast | rules `e.wind/e.windMax` (per move: volley .6, cross 1.1, …) | release pose .5 s after (view) |
| Master hit / death / appear | view | flash .07 s with a .25 s cooldown; death 1.7 s (rival .8, gone .45); appear .45 s |
| Rival duel | rules `e.duel` (aim .75, dash .5, rest .6, chase 2.2+rand) | view copies .75 in the pose and the lane |
| Storm | rules `life` / `max` (1.35) | fill k=`1-life/max` |
| Quake ring | rules `r` (speed 360, max 560) | alpha `1-r/max` |
| Whirl | rules `life` | fade `life/.4` (view, the same as 2D) |
| Fissure | rules `delay` / `wait`, `life` / `max` | warn k=`1-delay/wait` |
| Events | rules `run.ev.t` (evWarn 3), `laneT` (/3), `hold` (/3), `gust.t` (5 s) | fill fractions |
| Zones | rules `life/max`, `fuse`, `every` | alpha envelope per look (`r3zAlpha`); ink tick .2 s |
| Pulses (`evPulse`, `time·k`) | rules `time` | view |

---

## E. Data per foe sent to the graphics card today, and draw calls

**Per visible foe, per frame (read, `r3fEmit`):**
| Buffer | Floats | Meaning |
|---|---|---|
| instanceMatrix | 16 | position (x, rise+bob, y); rotation Euler (roll, yaw, −lean, 'YZX'); scale (sc, sc·sy, sc), with `sc = e.r/baseR·kindScale` (×1.1 on a hit), `sy` = seed jitter ±5%, squashed .77 on a hit and during the rise |
| instanceColor | 3 | brightness .92-1.08 by seed; frost (×.55, .85, 1.45); hit = 1.8 white |
| aSwing | 4 | swing of leg L, leg R, arm L, arm R (gallop: fore L/R, hind L/R) |
| aBend | 4 | knee and elbow bends |
| aMisc | 4 | elite 0/1, variant 0/1 (from seed), flutter phase (seed·2.1), bow draw 0-6 |
| **Total** | **31 floats = 124 bytes** | the ink shell and the shadow proxy share these buffers |

Extras per foe: a blob shadow (16+3). Elites and thieves add an aura billboard (16+3). Riders add 3 dust puffs, stunned foes 3 stars, and each corpse re-emits for .45 s. LOD: `hi` on screen near the hero, `lo` off screen or on medium/low quality. Above 60 foes only the 30 nearest plus elites get `hi`.

**Mesh count (read):** 7 kinds × 3 LODs (hi, lo, elite) × (body, ink, shadow proxy) = 63 InstancedMeshes plus 5 effect meshes. Only those with count >0 are visible. The shadow proxy draws only in the shadow pass (its count is set to 0 around the main draw; whether three.js still issues a call for it was not checked).

**Draw calls (measured by earlier agents, quoted from PERF-RULES.md and perf2r/foelod.md, not by me):**
- Bamboo Court, 220 foes, maxed build: whole scene 167 main-pass calls, 946k triangles, 2.5 MB uploaded per frame.
- Foes alone: 29 calls, 424k triangles, shadow pass 212k triangles, 463 KB per frame.
- Other layers: hero 14 calls; shots 7; fx 11.5; status 5 budget; telegraphs 6 budget; zones 3; artfx 2-3 batches.
- After the LOD work: 118-127 calls whole frame.

A Godot stand-in: one MultiMesh per foe kind (7), plus elites as a colour or a second MultiMesh. That is about 7-14 calls for all foes.

---

## F. What the export scripts already carry into .glb files, and the animation bake

Source: assets.md and anim-bake.md (read). I did not run them.

| Character | Exported .glb | Animation baked | Carried by script without hand work? |
|---|---|---|---|
| Hero 0 (Lin Yue), lobby and run rigs | yes: `hero_lobby.glb` (43.6k tris, 29 skins, 19 bones), `hero_run.glb` (27.8k, 2 skins) | yes: 7 clips (idle, run, dash, attack, strike, victory, defeat), on-key error ≤0.00003; worst between keys: strike 9.4% at 30 fps | **yes for shape and clips.** Lost: material patches (rim, wrap, flash, fade), ink shells (export as black covers), cloth only as a recording |
| Heroes 1-6 | no | no | probably yes: the same contract (`r3Art.heroes[i]`, `poseSelf`, 8 states in all 7 files by grep). Not tried. r3hero1 has a fan morph target and a shawl ribbon (extra risk, not tested) |
| Rival (hero model, `opts.dark`) | no | no | the same builders with the dark palette; reuses the hero clips |
| Bandit (plain and elite) | yes: `foe_bandit.glb` 1,270 tris, elite 1,570 | yes: 6 clips; shader bones converted to 29 real bones by `BKC.foe` (~90 lines). The hit pop is not captured between keys (27% at 30 fps) | **yes** |
| Other 6 foe kinds (scout, guard, archer, rider gallop, warden, thief) | no | no | probably the same script (the same bone-code scheme; rider uses codes 1-4 as fore/hind, archer code 6 = bow draw). Not tried |
| Master Qing (boss0) | yes: `boss.glb` 25.6k tris, 9 sprites dropped | yes: 8 clips; lunge and release pops 17-30% at 30 fps | yes for nodes. Effects (spirit-sword fan sprites, aura, wisps) lost |
| Masters 1-5 (chiyan, abbess, boss3, boss4, boss5) | no | no | node rigs under the same contract, so likely by script. But their art `update()` functions react to `e.aim`, `e.to`, `e.lanes`, enrage. Not tried |
| Weapons | `weapon_sword.glb` (84 tris), `weapon_fx_r3x2.glb` (shape only) | — | shapes yes; all effect shaders lost |

Lost everywhere (measured there): `onBeforeCompile` patches, ShaderMaterial, toon ramps, ink hulls, sprites, per-instance data (until flattened), fog and post. Zero `AnimationClip` uses exist in the game.

---

## G. Tiers

### T0: must exist for a playable, readable port (GDScript lines are **guesses**)
| # | Package | Contents | Lines |
|---|---|---|---|
| 1 | Camera | follow (9/s, real dt), Far/Near/Close plus wheel, phone framing, lead, shake from the fight's `shake` | 150 |
| 2 | Hero stand-in | capsule plus facing, halo with a no-depth copy, hurt flash, i-frame shimmer, dash stretch, ward bubble, strike pop | 130 |
| 3 | Foe crowd | 7 MultiMeshes; radius from `r`, elite and thief tint, hit flash, frost, stun stars, archer draw tell, facing, rider lane facing | 220 |
| 4 | Masters and rival | capsule in boss colour, charge ring, lunge streak, cast glow, hit flash, frost, stun, enrage tint, death fade 1.7 s, blink ring | 180 |
| 5 | Telegraphs | storm, quake, 6 casts, 6 events (ambush, stampede, encircle, thief, shrine with lantern and hold ring, rival), gust direction. One flat-decal MultiMesh with circle, segment and chevron shapes | 350 |
| 6 | Enemy hazards | missiles (3 looks), whirl, fissure warn and crack | 120 |
| 7 | Player shots | ~23 looks mapped to 5 shape classes, plus the lob arc and shadow | 140 |
| 8 | Zones | 15 looks as discs; `pts` polygons for loopfire and inksea; parasol | 160 |
| 9 | Hero auras and charge readouts | pillar, bell, rhythm, hush/echo domes, calm/chord, duet notes, ram/gallop wedge, parry arcs, gate shields/rings/fury, banner, ring pips | 260 |
| 10 | Held weapons | swords, hammers plus chain line, blade rings, bird, clones, needle/loom pins plus threads, parasols, lantern/dawn cone, thorn pins and briar pips, cinnabar path, case rings, ledger tags | 380 |
| 11 | Status marks | burn (blue for wildfire), poison count, frozen, chill, mark ticks | 90 |
| 12 | Drops | 10 types, colour per type and rarity, beams | 110 |
| 13 | Effects plus vfx shapes | bolt, burst ring; ~45 vfx looks via a table look → {sector, ring, line} | 200 |
| 14 | Floating numbers, foe hp bars, names, hero hp bar (game.js overlay; listed for completeness) | projected Labels | 120 |
| 15 | Fight events the view needs (core side) | `hit(foe)`, `kill(foe,pos,r,elite)`, `hurt`, `weapon_fired(id)`, `ward_broke`, `blink(from,to)`, `spawn`. This replaces the edge detection | 60 (core) |
| **Total** | | | **about 2,700** |

### T1: cheap to carry by script
- Hero, boss and foe .glb models plus baked clips (export.cjs, anim-bake).
- Sound WAVs.
- Awakened motes.
- Victory and defeat poses.
- Foe spawn rise and corpse topple, as short clips.
- The rival as a dark hero model.

### T2: look work for after the port (list only)
Toon, rim and wrap shaders; ink outlines; cloth and hair; dash afterimages; decals (footprints, scars, rime); particles (sparks, ink, smoke); flash light; dust; wisps and motes and orbiters on masters; the spirit-sword fan; stage fog per camera distance; post; the quality governor `r3Gov`; the frame pacer `r3Pace`; shader warm-up and veil; paint planes; LOD; shadow proxies; wind particles; lantern rise mesh; parasol canopies; beam shaders.

---

## H. Oddities (copy them, do not fix)

1. The 3D Assassin's Mark ticks are drawn only for elites and bosses that are in `artRun.sick` (have a status). The 2D version marks every visible elite and boss (arts.js `artDrawStatus`).
2. r3decals reads `e.flying`, which no rule ever sets.
3. Hero victory or defeat pose is decided only by `boss.dead||boss.hp<=0`. Any other way of ending the run shows defeat.
4. Foes rise out of the mist for 0.7-1.0 s while they are already active in the rules. Corpses stay 0.45 s after the rules removed them.
5. Rule constants copied into the view:
   - charge: 3, 2.55, .6
   - duel aim: .75
   - archer range: 560² and the .7 draw window
   - blade ring radii: 72, 80, 88, 105 × area
   - pillar: 250 × area, period .4/haste
   - shrine: r 95 (via evShrineR)
   - enrage: .5
   - foe and boss heights: 2.72r and 3.42r
   The view copies these numbers instead of reading them from the rules.
6. Strike detection needs `ws.t` to jump. A signature weapon without a `t` timer never animates a strike.
7. The hurt flash comes from an `hp` drop between rendered frames. Damage healed in the same frame shows nothing.
8. Drawing caps: shots 256, zones 34, telegraph instances 640, elite-LOD foes 96, status 260 per kind, artfx vertex batches. Anything over a cap is silently not drawn.
9. Foes are culled at `max(W,H)·1.15` from the camera; drops and effects at 1900 units. Both depend on the screen.
10. Shake phase uses the view clock (`r3Time`) in 3D, but the sim `time` in 2D.
11. `r3hFrame` rebuilds the hero model if `chosen` changes mid-run.
12. A master's hit flash shows at most once every 0.25 s (damage over time re-arms `e.hit` every tick).
13. The rival pre-stock reads vows and Ascent state from the view. ascent.js calls into the view (`r3bPrebuild`, `r3Prewarm`).
14. The JS sim steps take real frame time in sub-steps of at most 1/60 s (r3core pacer comment). The port uses exactly 1/60.
15. The ambush telegraph radius `min(W,H)·.46` is drawing only.

## I. Not read / not checked

- **Not read:** r3world.js, r3terrain.js and r3stage3-5.js (obstacles and solids are drawn there: gameplay-relevant, belongs to another inventory); r3cine.js (only its header); r3post, r3sky, r3weather, r3lobby; game.js overlay and HUD beyond the lines quoted.
- **Read only in part:** mesh-building bodies of r3hero0-6, r3boss0-5, r3kit (grepped for fight reads only); r3foes model table; r3core lines 700-780 (pacer); shader GLSL in r3zones, r3tele and r3decals; r3artfx per-look bodies (fields tallied by grep); r3held builders; r3artx2 `r3x2Looks`.
- **Not checked:** whether a three.js InstancedMesh with count 0 still costs a draw call; draw-call numbers (quoted from earlier reports, not measured by me); the regex look scan misses look names built at run time; whether ink-zone looks such as `wine` are still produced by any rule; whether `p.face` is set anywhere other than the 2D drawing. I did not run the game or Godot.