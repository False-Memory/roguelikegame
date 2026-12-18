**Summary**
- My part covers the 28 weapon kits (`artKits`) and the 18 union kits (`artUnions`), with their tables (`arts` and `fusions`, which are in arts.js lines ~21-173, not in data.js; data.js only holds `heroes[].weaponId`). 18 kits and 8 unions are in arts.js; artsx0-4.js add 10 kits, 10 unions and 3 passives through the artX hooks.
- Size [measured, wc/grep]: rules are about 2,016 lines (arts.js kits section ~871-1605: 735 lines; artsx0-4 rule parts: 261+225+211+342+242 = 1,281), plus about 325 lines of tables and registration. Classic-2D drawing is about 1,133 lines (arts.js ~1606-2113: 508; artsx drawing: 625), and all of it is dropped. The 3D drawing for these weapons is r3artfx/r3held/r3shots/r3zones/r3status/r3artx0-4 (3,567 lines), which I did not read.
- What will most likely go wrong: the random stream and the order of hits. Nine of the 24 `Math.random` calls in these files are cosmetic (vfx seed/spin/rot), but they sit in rule code and use up the fight stream; on top of that each `artDeal` without a `crit` option draws once inside `hit()`. Translating the kits one by one, but changing which opts a hit passes or moving or removing one cosmetic draw, shifts every later number in the fight. Close behind: closures queued in `artLater` that hold foe objects, and `for…of` over `artRun.shots` while kills append new shots.

## A. WHAT THIS PART DOES
Each tick, `artTick` calls `artKits[id](w,lv,dt,awake)` for every held weapon (in `p.weapons` insertion order), then `artUnions[id](w,dt)` for every forged union (in `p.fused` order). `w` = `artRun.ws[id]`, a free-form per-weapon state object. A kit's cooldown timer is `w.t`, and most kits wait at 0 until a target exists. A kit chooses targets (`artNearest`, `artRandomFoes`, arcs, lines, a crowd picker, polygons) and acts only through the engine: `artShoot`, `artZone`, `artLater`, `artBlast`/`artEach`/`artDeal`, `artIgnite`, `artVfx`, plus `knock` and `heal`. It keeps its own state on `w` and marks on `e.fx`. Awakening (a weapon at max level plus its catalyst passive) changes the kit's branch. A union replaces two awakened weapons. The artsx files also hook dash, kill, ward, hit, multiply and tick (via `artX`). Kits have one output event: `artEmit('fire',id)`, used by sound and by the 3D hero strike.

## B. STATE
| name | shape (types) | written by | read by | lives for | R/V |
|---|---|---|---|---|---|
| `arts` (53 entries: 28 weapon, 20 passive, 5 inscription) [measured] | `{id,kind,name,glyph,color,max:int(5 or levels.length; inscr 3),desc,levels:[str],awaken:{name,desc,needs:id},hero?:int,signature?:bool,unlock?:{level?:int,stars?:int},manual?:bool,snd?:str,sound?:str}` | artWeapon/artPassive/artInscription; artsx0-4 registration | everything (deal, hud, hall, sound.js:572 reads `.sound`, then `.snd`) | page (static) | RULE data |
| `fusions` (18) [measured] | `{id,name,glyph,color,needs:[id,id],hero?,unlock?,snd?,sound?,desc}`; array order = base 8, then the artsx pushes | arts.js, artsx push | artForgeable, artChoices (order matters), artRecipes | page | RULE data |
| `artKits` / `artUnions` | id → function | arts.js; artsx0-4 add entries | artTick | page | RULE |
| `artRun.ws[id]` | per-kit object; always `t:float,n:int` + kit fields (section J) + `fire:bool` | kits, artGrant/artForge (create `{t:0,n:0}`, forge deletes parts), dash/kill/ward hooks | kits; artTick (`t` before/after, `fire`); r3heroes:869 (`ws[weaponId].t` jump = strike anim); r3hero6:340 (`rings`); r3artx0-4; r3zones (pillar, flow) | run | RULE (some fields VIEW, marked in J) |
| `artRun.ringCrit` | bool | ringdao, ax4Cleave (reset to false); artOnHit (sets true on a crit with src ringdao/gallop/gate) | ringdao, ax4CritRing | run | RULE |
| `artRun.roared` | float time | artRingRoar, ax4Riposte (awake), ax4GallopRoar, ax4GateRoar, ax4GateCounter, ax4Init (-9) | ax4Tick (banner), ax4DrawBanner, r3artx4 | run | RULE |
| `artRun.calm` | float s | ax2Step | guqin kit, ax2Still, ax2Echo, r3artx2 | run | RULE |
| `artRun.ax2Calm` | float factor | ax2Step | ax2Step | run | RULE |
| `artRun.ax4` | `{spd:{ram,banner,gallop: float}, dmgF: float}` | ax4St/ax4Speed/ax4Tick/ax4Init | same | run | RULE |
| `artRun.flow` | 0..1 float (engine) | artRhythm; artOnDash | r3zones:649 | run | RULE |
| `ax2S` (module global, NOT in artRun) | `{on:bool,x,y:float,still,move:float,moving:bool,dashT:float}` | ax2Step (artX.tick, hero 4 only), ax2Init, ax2Dash | chord, hush, duet, echo, r3artx2 | page; reset by ax2Init at run start | RULE |
| scratch globals (pass-through, no meaning between calls) | `artTipDmg`; `ax0CutW/ax0CutDmg/ax0CutKey/ax0CutCd/ax0CutSrc`; `ax0Score[6]`; `ax0PX/PY/PF`; `ax0RainDmg/ax0RainSlow`; `ax1PickE/ax1PickD`; `ax2K{x,y,f,stun}`; `ax2D{dmg,src,slow}`; `ax3PX/ax3PY` Float64Array(64), `ax3N, ax3CX, ax3CY, ax3Area, ax3Dashed, ax3Ign, ax3In[]`; `ax4T{dmg,src,key,cd,hx,hy,push,stun,n,col}` | the owning function | callbacks | call | RULE. Exception: `ax3Dashed` persists across calls and is read by ax3SeaFlood's first flood (trap G) |
| view globals | `ax0AX/AY`, `ax1Grads`, `ax3Dash8/ax3NoDash`, `artUnderFx` (ax2 adds 'chordring') | drawing | drawing | page | VIEW |
| `e.fx.*` written by kits | `cd:{key:time}` (artCooled), `openT` (thorn/briar: all direct hits crit), `pinNo, pinT`, `thornL:int, thornD, thornDur`, `lit:int, litT`, `th:int` (briar stacks ≤6), `ind` (ledger indictment until time) | kits | artDeal (`openT`), kill hooks, drawing | foe | RULE |
| foe fields written | `e.slow` (seconds, pace .65), `e.stun` (seconds; game.js zeroes it for bosses), `e.kx/ky` via knock | kits | runMoveFoes | foe | RULE |
| player fields written | `p.hp` (guqin and ax2StillWater heal directly), `p.cool` (loop lv5 −1), `p.ward=true` (parry, gate), `p.speed` (ax4Speed), `p.dmgMul` (ax2Step calm, ax4Tick banner, both by ratio) | kits/hooks | game.js | run | RULE |
| other files' objects written | `drops[].pull=true` (artPullQi); `hazards[].life=0, .dmg=0` (ax2Dissolve, missiles only) | kits | game.js | run | RULE |
| `artRun.vfx` entries | `{look,x,y,life,max,…}` | artVfx from kits | drawing; r3artx1:78 sets `f.life=0` (view writes) | run | VIEW (port as events) |

## C. FUNCTIONS
Engine functions (artDeal, artShoot, artZone, …) belong to "weapon-engine". Only their use by kits is described here.

**arts.js kit section (rules)**
| name | ~line | lines | kind | does | called from | calls other files |
|---|---|---|---|---|---|---|
| artDue | 873 | 6 | RULE | `w.t-=dt`; if still >0 return false; else `w.t=0`, true | kits | – |
| artAny | 879 | 8 | RULE | any living foe whose edge is within r | kits | foes |
| artLineHas | 887 | 5 | RULE | any foe on the line from p | spear, halberd | – |
| artVolley | 893 | 6 | RULE | n shots at offsets `ceil(i/2)*(i odd?+1:-1)*gap` | kits | – |
| artStep | 899 | 1 | RULE | `steps[lv]` | kits | – |
| artKits.* (18) | 901-1124 | 224 | RULE | section J | artTick | knock, heal, terStrike (via artBlast) |
| artPetalHit | 1127 | 9 | RULE | onHit: Crimson Wind slow; bloom burst on return | fan, parasol, waltz shots | – |
| artWaveGrow / artWavePush / artWaveEcho | 1137-1146 | 10 | RULE | wave radius growth; knock 30 outward; grow then return | guqin, hush, duet, echo shots | knock |
| artQinRings / artQinRing | 1148-1159 | 12 | RULE | 4 delayed band rings (src 'guqin') | guqin awake | – |
| artInkDot | 1162 | 12 | RULE | tip cut + ink zone | brush, artFinalStroke, ax3Trail, ax3Ledger, ax3Dash | – |
| artInkTip / artInkBurst / artInkFlick / artInkHit | 1175-1193 | 19 | RULE | tip hit; awake dot flick; flick volley; ink slow/ignite | brush family | – |
| artFinalStroke | 1195 | 5 | RULE | Lu Mo ★3 dash stroke | artOnDash | – |
| artRingDmg / artRingRoar / artRoarHit / artRingDash | 1201-1225 | 25 | RULE | broadsword damage, roar, dash cut | ringdao, artOnDash, ax4 | heal, knock |
| artSweep | 1226 | 8 | RULE (vfx spin random) | staff sweep | staff | heal, knock |
| artDaggers / artRicochet | 1234-1245 | 12 | RULE | dagger fan; ricochet | daggers, shade, eclipse | – |
| artShadeFollow / artShadeEcho / artDaggerDmg / artShadeVolley | 1247-1274 | 28 | RULE | clones | shade, eclipse, artOnDash | – |
| artSpiritSwords | 1276 | 25 | RULE | orbiting and lunging swords | spirit, myriad | – |
| artLash | 1301 | 12 | RULE | ribbon arc + drag | ribbon | knock |
| artStomp | 1313 | 4 | RULE (vfx seed random) | blast + stun + knock | quake | knock |
| artPullQi | 1318 | 4 | RULE | flags qi drops to pull (square test) | bell awake, tribulation | game `drops` |
| artBladeRing | 1323 | 7 | RULE | orbiting blades | knives awake, tempest | – |
| artGourdLand / artSpreadFire | 1330-1343 | 14 | RULE | pool on landing; fire on a burning kill | gourd lob; artOnKill | – |
| artSpearAim / artThrust | 1346-1364 | 19 | RULE | aim; line thrust | spear | knock |
| artTalismanBoom | 1365 | 5 | RULE | explode, maybe sigil | talisman boom | – |
| artHammers | 1372 | 29 | RULE | chained heads + fling | hammer, tempest | knock |
| artHeroD | 1406 | 1 | RULE | `p.damage*(p.stars>=5?1.25:1)` | hero unions, artsx | – |
| artUnions.* (8) | 1407-1562 | 155 | RULE | section J | artTick | heal, knock, dist |
| artWildBoom / artWildLeap | 1563-1579 | 17 | RULE | wildfire pool; pool leap | wildfire | – |
| artMyriadSteer | 1582 | 16 | RULE | myriad steering | myriad shots | – |
| artFeatherHit | 1598 | 8 | RULE | vermilion bloom | vermilion shots | – |

**arts.js drawing ~1606-2113 (VIEW, Classic 2D, dropped)**: artVisible (also used by RULE ax4Trample), artDisc, artRing, artGlow, artJagged, artBlade, artStreak, artPetals, artShotLooks{22 incl. ext}, artDrawLob, artZoneLooks{13 incl. ext}, artPool, artInk, artTongues, artFxLooks{48 incl. ext}, artLashArc, artQuakeRing, artSpearLine, artBolt, artDrawSwordSpirits, artDrawHammers, artDrawBladeRing, artDrawBird, artDrawClone, artDrawHeld, artDrawAuras, artDrawStatus, artUnderFx, artDrawFx, artDrawUnder, artDrawOver. The look-name lists were measured from the live tables.

**artsx0.js** (rules 1-260)
| name | ~line | kind | does | called from |
|---|---|---|---|---|
| ax0Cut | 9 | RULE (+ w.k/spark VIEW) | thread hit with cooldown | artEachInLine via ax0Line |
| ax0Spark | 16 | VIEW state | 16-slot spark ring on w | ax0Cut |
| ax0Line | 20 | RULE | segment cut, skipped if len<1 | needle, loom |
| ax0Recall | 27 | RULE | homing return shot | AgePins, plant, LoomPin |
| ax0AgePins | 32 | RULE | ages pins, recalls expired or out-of-reach ones | needle, loom |
| ax0NeedlePlant / ax0NeedleDash / ax0Needle | 43-86 | RULE | needle kit | artX.dash, artTick, artLater |
| ax0LoomPin / ax0ShuttleSteer / ax0Loom | 90-119 | RULE | loom union | artTick, shot steer |
| ax0Crowd | 125 | RULE | crowd picker | parasol, waltz |
| ax0PullOne / ax0Stun6 / ax0Stun5 | 153-155 | RULE | callbacks | – |
| ax0ParasolPull / Open / Snap / ax0Parasol | 159-192 | RULE (Open: rot random, cosmetic) | parasol kit | zone onTick, artLater |
| ax0RainOne / ax0WaltzPetals / ax0Waltz | 197-260 | RULE (init: rot random) | waltz union | artTick |
| drawing 262-446 | – | VIEW | ax0DrawParasol, ax0DrawRain, ax0DrawSwirl, ax0DrawPin, ax0DrawThreads, ax0DrawHeld, ax0DrawAuras, ax0ShotLooks{needle,shuttle}, ax0ZoneLooks{parasol}, ax0Arc, ax0FxLooks{needleplant,needletoss,parasoltoss,parasnap} | – |
| registration | 449 | data/wiring | arts.needle, arts.parasol, fusions loom, waltz, kits, artX.dash/held/auras | load |

**artsx1.js**: ax1Face 12 (RULE), ax1Light 20, ax1Lantern 29, ax1LanternKill 56, ax1Dawn 68, ax1DawnKill 105, ax1Pick 117, ax1Thorn 133, ax1ThornShot 144, ax1Pin 149, ax1ThornHit 158, ax1ThornKill 166, ax1Briar 178, ax1Stack 194, ax1BriarKill 205 (a0 random, gameplay), ax1Kill 219 (artX.kill dispatcher). Drawing (VIEW) 226-343: ax1Grad, ax1DrawBeam, ax1Auras, ax1DrawLantern, ax1Held, ax1ShotThorn, ax1FxFlare, ax1FxPin (writes `f.life=0`), ax1FxSweep, ax1FxBurst. Registration ~346.

**artsx2.js**: ax2Step 10 (artX.tick, RULE; also the Quiet Mind passive), ax2Still 28, ax2Init 29, ax2Dash 30, ax2Push 34, ax2Blast 38, ax2DomeHit 43, ax2Dome 47, ax2Dissolve 52 (writes game `hazards`), ax2PullHit 65, ax2QinRings/ax2QinRing 67-78, ax2StillWater 79, ax2M 82, ax2Chord 86, ax2Hush 111, ax2HushBreak 122 (spin random cosmetic; turn random gameplay), ax2Duet 138, ax2DuetBurst 152, ax2Echo 169, ax2EchoBreak 192 (spin random cosmetic), ax2Rebound 201. Drawing (VIEW) 212-294: ax2Arc, ax2DrawDome, ax2DrawAuras, ax2DrawHeld, ax2Fx{chordring,hushbreak,hushpop,echoflash}. Registration ~297, which also defines passive `calm` and `artPassiveFx.calm`.

**artsx3.js**: ax3PathStep 16, ax3PathClear 35, ax3Close 41, ax3Shape 61, ax3Inside 72, ax3NearEdge 80, ax3Enclosed 90, ax3PolyCopy 101, ax3EdgeTol 106, ax3Loop 109, ax3CaseOpen 138, ax3CaseDrop 144, ax3Charged 149, ax3Accuse 155, ax3Boss 172, ax3WritEach 173, ax3Writ 177, ax3Trail 213, ax3SeaTick 230, ax3Inksea 235, ax3SeaFlood 253, ax3Ledger 265, ax3BookClose 306, ax3Struck 312 (artX.struck), ax3Dash 319 (artX.dash), ax3Mul 338 (artX.mul, the Never-Dry Inkstone passive). Drawing (VIEW) 343-482: ax3DrawPath, ax3DrawCases, ax3DrawTags, ax3DrawHeld, ax3PolyPath, ax3Seal, ax3ZoneLooks{loopfire,inksea}, ax3FxLooks{loopseal,verdict,acquit,bookclose}. Registration ~485.

**artsx4.js**: ax4St 13, ax4Speed 17, ax4LightSword 25, ax4Escort 30, ax4Momentum 34, ax4Trample 53 (calls VIEW artVisible to gate a vfx), ax4TrampleAll 62, ax4RamR 69, ax4GallopR 70, ax4Ram 73, ax4ParryCd 86, ax4Parry 87, ax4ParryHit/ax4ParryHitAw 96-97, ax4Riposte 98, ax4Tick 113 (artX.tick; Escort Banner passive), ax4Cleave 124, ax4CritRing 135, ax4Cut 136, ax4DashCut 140, ax4Stun7/8 145-146, ax4Gallop 149, ax4GallopRoar 167, ax4GateLight 178, ax4GateCleave 184, ax4Gate 190, ax4GateRoar 207, ax4GateCounter 214, ax4Init 224, ax4Ward 225 (artX.ward), ax4Dash 231. Drawing (VIEW) 243-336: ax4DrawWedge, ax4DrawBanner, ax4DrawAuras, ax4DrawGuard, ax4DrawRings, ax4DrawHeld, ax4FxRiposte, ax4FxRamHit. Registration ~339.

## D. ORDER
**Run start (artInit, engine):**
1. `artRun=artFresh()`.
2. Signature weapon at level `min(5, max(1, sigStart))`; `ws={t:0,n:0}`.
3. `startWith` grants (each runs artGrant → artCheckAwaken).
4. artCheckAwaken.
5. `artX.init` in this order: **ax2Init** (`ax2S.on=false`, `dashT=-9`), then **ax4Init** (`roared=-9`, `artRun.ax4` reset).
- Kit fields start lazily on their first call (`w.x===undefined` checks).

**Each step (game.js tick):**
- `time+=dt` → director → events → runPlayer (sets `p.dx/dy/moving`, moves p) → foes → solids → hazards → **artTick** → runKeep(foes) → win/lose → collect → level-up.
- While `state!=='running'` (pause, card choice) the tick returns at once: no kit runs and nothing ages.

**artTick:**
1. Return if `!artRun||!p||!p.weapons`.
2. `artRun.volts=6`.
3. artRhythm.
4. artX.tick: **ax2Step** (hero 4 only: displacement tracker, Quiet Mind dmgMul), then **ax4Tick** (drop ram speed if ram is gone; banner dmgMul and speed).
5. For each id in `Object.keys(p.weapons)` (insertion order, snapshot): ensure ws; `t0=w.t`; kit; if `w.t>t0||w.fire` → `w.fire=false`, `artEmit('fire',id)`.
6. The same for `Object.keys(p.fused)` with the union kits.
7. artGoldBell.
8. `for (s of artRun.shots) artStepShot` (live array: shots appended during this loop, such as kill-triggered thorn leaps and briar bursts, are stepped this same tick) → artKeep.
9. Zones: a snapshot taken now (it includes zones that kits and shots made earlier in this step) → artStepZone each → artKeep. Zones made during zone stepping (artWildLeap) wait for the next tick.
10. artStepLater (due items leave the list, then run in order; artLater calls inside them queue for later ticks).
11. artStepSick.
12. vfx age → artKeep.

**Inside a kit:** most kits run `artDue` first (it subtracts dt), then the target search, and set `w.t` only when they fire. Exceptions, which do work before or without artDue:
- guqin: movement and heal first.
- brush: trail first; artDue is evaluated before the teleport return.
- shade: follow first.
- spirit, myriad: orbit and lunge movement first.
- knives awake: blade ring first.
- hammer, tempest: heads first.
- needle, loom: pin aging and cuts.
- lantern, dawn: face first; lantern has no artDue.
- chord, hush, duet, echo: movement state.
- ram, parry, gallop, gate: momentum, guard, rings.
- vermilion: bird and trail.
- pillar: aura.
- eclipse: follow and volley sub-timer.
- waltz: parasols, pull, rain, beat.
- briar: budget and gc.
- writ, ledger: case resolution.

**Dash (dash() is a key handler outside the tick, only while running):**
- `p.dash=.17` and i-frames are set, then artOnDash:
  1. rhythm flow = 1
  2. artShadeVolley (if shade)
  3. artRingDash (if ringdao)
  4. artFinalStroke (if brush, hero 5, ★3)
  5. artX.dash in order: **ax0NeedleDash, ax2Dash, ax3Dash, ax4Dash**
- Then the cloud-boots gear, then `gameEmit('dash')`. The position is the dash START (p has not moved yet); the direction is `p.dx/p.dy`. In the port the dash must become a command applied at one fixed point of `step()`; the JS order between dash and tick depends on input timing.

**Hit/kill/ward re-entry (inside any kit):**
- `artDeal` → `hit()` → `artOnHit` (inscriptions, ringCrit, artX.hit = none) → `gameEmit('hit')` → artX.struck (**ax3Struck**) → kill → `artOnKill` (lotus, spread fire, artX.kill = **ax1Kill**) → `gameEmit('kill')`.
- `hurt()` blocked by `p.ward` → `gameEmit('ward')` → artX.ward (**ax4Ward**). Ward and struck are bound only on the page `load` event (see G and M).

**Run end:** no kit code runs. `artRun` stays until the next artInit; `ax2S` stays in the page global.

## E. RANDOM DRAWS (Math.random in my files; 24 sites [measured grep], 17 rule sites belong to my part)
| function (~line) | decides | gameplay / cosmetic | when |
|---|---|---|---|
| ribbon (1023) | petal zone angle and distance (2 draws × 5) | gameplay | awake, each lash |
| quake (1035) | rotation of the five peaks | gameplay | awake, each stomp |
| knives (1064) | aim jitter for surplus knives | gameplay | only when `i>=targets.length` |
| palm (1074) | vfx `seed` | cosmetic | every target, drawn BEFORE its artDeal |
| gourd (1087) | landing jitter x, y | gameplay (×0 when spare=0) | **always 2 per lob**, even when spare=0 |
| talisman (1108) | launch angle offset ±.8 rad | gameplay | every talisman |
| artSweep (1231) | vfx `spin` | cosmetic | every staff sweep and wheel |
| artLash (1302) | drag direction (`spin` ±1, used in knock) | gameplay | every lash |
| artStomp (1315) | vfx `seed` | cosmetic | every stomp and aftershock |
| tribulation (1417) | vfx `seed` | cosmetic | per target, before artDeal |
| wildfire (1430) | launch angle offset ±1 rad | gameplay | per talisman |
| ax0ParasolOpen (x0:167) | `z.rot` (drawing only) | cosmetic | per parasol |
| ax0Waltz init (x0:220) | `par.rot` ×2 | cosmetic | first union tick |
| ax1BriarKill (x1:213) | ring start angle a0 | gameplay | per riddled kill with budget |
| ax2HushBreak (x2:127) | vfx spin | cosmetic | every strong break |
| ax2HushBreak (x2:131) | wave ring start angle | gameplay | awake strong break |
| ax2DuetBurst (x2:154) | burst direction | gameplay | only when no foe within 420 |
| ax2EchoBreak (x2:195) | vfx spin | cosmetic | strong break |

Indirect draws that kits cause:
- `artRandomFoes` draws `min(n, near)` (eclipse: up to 60 every 2s; ax0Crowd: up to 6).
- `artStepShot` draws one crit roll per hit when `s.crit` is truthy (shade with crit>0, eclipse clones .25, briar burst 1).
- `hit()` draws a crit unless the opts carry `crit` (artDotOpts, artArcOpts, `{crit:true}` and exposed foes do not draw; artNoProc, `{quiet:true}` and undefined do draw).
- Frost and volt draws in artInscribe (engine).

## F. MATHS IN RULE CODE
| function | which | what for |
|---|---|---|
| artAngleTo (all aimed kits) | atan2 | aim |
| artStepShot (every shot, every step) | cos, sin | movement |
| artInArc (ringdao, ribbon, lantern, dawn, ax4Cleave) | hypot, atan2, **asin** | sector test |
| artEachInLine (spear, ring dash, halberd, needle/loom threads, ax4DashCut) | cos, sin | line test |
| artLob (gourd) | atan2, hypot | flight speed |
| ribbon, ribbon/spear aim, halberd, ringdao dash, ax1Face, ax4DashCut | atan2(p.dy,p.dx) | facing |
| ribbon petals, quake peaks, artLash (knock target), halberd split start, tempest launch points, vermilion bird, artSpiritSwords, artHammers, artBladeRing, sword/myriad/needle blade rings (angle only), loom star pins, parasol petal ring, ax3SeaFlood 24-gon, ledger dots, dawn terStrike point, ax2Rebound | cos, sin | positions |
| artSpiritSwords, artHammers, artSpearAim, artMyriadSteer (via dist), myriad `dist`, ax0WaltzPetals/ax0Waltz, ax4Momentum | hypot | distances |
| ax0Line, ax0Recall, ax1ThornShot, ax2Rebound, tempest, artSpiritSwords, ax4Trample (vfx only), ax4GallopRoar | atan2 | angles |
| brush, ax0Line, ax2Step, ax3PathStep, ax3Trail, ax3Loop/Inksea (`sqrt(area/π)`) | sqrt | lengths, radii |

No pow, exp or log in this part [measured regex over the rule ranges]. Counts in the rule ranges: arts.js (engine included) hypot 7, sqrt 2, cos 14, sin 14, atan2 10, asin 1; artsx0 hypot 2, sqrt 1, cos 3, sin 3, atan2 4; artsx1 cos 1, sin 1, atan2 2; artsx2 sqrt 1, cos 1, sin 1, atan2 1; artsx3 sqrt 4, cos 2, sin 2; artsx4 hypot 2, atan2 3. `Math.PI` and `artTau` are constants.

## G. TRANSLATION TRAPS
| function | trap |
|---|---|
| artTick | Kit order = `Object.keys(p.weapons)`/`p.fused` insertion order; a forge deletes keys. A Godot Dictionary keeps insertion order. Keep it. |
| artTick step 8 / artStepShot | `for…of` over `artRun.shots` sees shots pushed during the loop (ax1ThornKill leaps, ax1BriarKill bursts, any kill → shot). A port that snapshots the count will differ. |
| artTick zones | Snapshot after kits and shots: zones made by kits and shot landings this step ARE stepped this step; zones made in zone onTick are not. |
| artStepLater + every `artLater` closure | Captured values: staff wheel (reach, dmg, push); ribbon back lash (ang, dmg); quake aftershocks (x, y FIXED); spear 2nd thrust (ang fixed, `p.x/p.y` read at fire time); halberd (`P` captured, player position at fire time); pillar (x, y, D); chord echoes (x, y, R, dmg); loop 2nd strike (x, y, r, pts); artShadeEcho (`w`; re-reads the level); needle toss (w, tx, ty; checks `artRun.ws.needle===w` by identity); **ax0ParasolSnap holds the zone object z** (it fires even if the zone cap evicted z); **eclipse holds the foe object e** (checks `e.hp>0`). Port as tagged records; foes need stable ids, never slot indices. |
| artLater | Cap 160: overflow is dropped silently. |
| artZone | Cap 34 evicts the oldest non-`keep` zone; artSpreadFire refuses above 26. |
| artShoot | Cap 240 returns null. |
| artAfflict | Cap 260. |
| Objects by identity | `s.hits` Set of foes (pierce, ricochet skip, myriad); blade `b.hits`; `claim` Set (myriad, shared by one volley); `artChain` struck; briar `w.stk` (deleting during iteration); writ/ledger `k.foe` across ticks; thorn and talisman `s.target`; vfx `foe`. Packed-array foes need a stable id plus a liveness check. |
| eclipse | `.sort((a,b)=>b.hp-a.hp)` on a shuffled list. V8 is stable, so ties (equal hp is common) keep the shuffle order. Godot `sort_custom` is unstable → use a stable sort. |
| ax1Pick | Insertion keeps foes-array order on ties (strict `>`). artNearest strict `<` (first wins); artSpearAim `d>=bestD` skip (first wins); ax3Accuse `e.max<bm \|\| e.max===bm&&d>=bd`; ax0Crowd `<=` (first wins). |
| ax3Writ / ax3Ledger | Backward loop with **swap-remove** (`cases[i]=last; pop`): processing order and slot reuse follow from it. Pool objects are reused. |
| ax3Ledger | `if(!e)break` skips the timers of the remaining slots that tick. |
| bool arithmetic | `1+(lv>=3)+p.count` (sword, guqin, gourd), `3+(lv>=3)` fan, `2+(lv>=3)` daggers/shade/talisman/thorn, `(lv>=5)+p.pierce` knives. |
| short-circuit counters | `p.hero===0&&p.stars>=3&&++w.n%4===0` (sword, myriad, needle, loom), staff, lantern, dawn, guqin, hush, duet, echo, chord `(w.n=(w.n\|\|0)+1)`, guqin awake `awake&&(w.m=…)`: the counter advances only when the left side is true. |
| hammer | `awake&&artDue(w,dt)&&…`: w.t is decremented only while awake. |
| duet | `!ax2Still()\|\|!artDue(w,dt)`: w.t does not count down while not still. |
| Infinity | `pierce:Infinity`; `s.pierce--<=0` post-decrement; `Infinity--`. Use float pierce. |
| `\|\|` / `??` | `(w.tossT\|\|-9)`, `w.fl??6/8/36`, `p.dx??1`, `artRun.roared??-9`, `w.px??p.x`, `artRun.ws.brush\|\|{n:0}` (a throwaway counter), `s.backMul\|\|1` (undefined → 1), `thornDur\|\|1.2`. Zero is not a legal value in any of these today. |
| ax1Face | NaN guard `!(w.a===w.a)`. |
| ax3Shape | Division by signed area; bbox fallback when the centroid falls outside. |
| Float drift | `p.dmgMul*=want/had` (ax2Step) and `p.dmgMul*=f/s.dmgF` (ax4Tick): multiply and divide by ratios, not an exact undo. `p.haste+=bonus-flowHaste`; `p.speed+=want-cur`. Copy the exact operation sequence. |
| Module scratch globals | `ax4T, ax2K, ax2D, ax0Cut*, artTipDmg, ax3Ign, ax3In, ax1PickE`: they work only because no re-entry path calls the same helper from inside its own `hit()`. Keep them local in the port. |
| Callbacks stored in shots and zones | steer (artReturning, artHoming, artWaveGrow, artWaveEcho, artMyriadSteer, ax0ShuttleSteer, ax2Rebound), onHit (artPetalHit, artWavePush, artInkHit, artRicochet, artFeatherHit, ax1Stack), boom (artTalismanBoom, artWildBoom, ax1ThornHit), land (artGourdLand), zone onTick (artInkBurst, artWildLeap, ax0ParasolPull, ax3SeaTick). All are top-level functions capturing nothing, except the `pool` object shared by the lobs of one gourd throw. Port as enum ids. |
| artStepShot | `steer` runs before the `life<=0` return (ax0ShuttleSteer relies on it). |
| artCooled zone key = `z.look` | 'ink', 'inkfire' and 'inkheavy' are separate cooldowns; 'dragonfire' is shared by gourd pools and spread fire; 'samadhi' by the wildfire pool, leaps and spread. |
| Shared cooldown key 'ringDash' | ringdao dash, gallop and gate cuts share it. |
| Harness gap [measured] | In content/load.cjs, sim/fight.cjs and parity/rec.cjs `typeof addEventListener` is undefined, so arts.js never binds artX.struck (ledger indictment), artX.ward (parry riposte, gate counter), artX.hurt and artArsEnd. Today's Node recordings lack those behaviours; the browser has them. |

## H. OUTSIDE WORLD (from RULE code in this part)
| function | touches | port as |
|---|---|---|
| ax4Trample | `artVisible` → W, H, p (screen size) to decide whether to add a 'ramhit' vfx | an always-emitted event; the view culls |
| all `artVfx` calls (≈60 sites) | fight-held visual list | events {look, x, y, r, a, …, life} |
| `artEmit('fire',id)` (artTick) | sound.js, r3 hero strike | fight event `fire(id)` |
| `heal()` (staffHeal, bell/tribulation, roar, pillar, riposte, lantern/dawn flash) | game.js; emits 'heal' | call into the hero rules; the heal event |
| guqin, ax2StillWater | write `p.hp` directly with `runTune.heal` (no 'heal' event) | the same, plus an optional event |
| artTune('heal'/'heroDmg') | game.js `runTune` | context value |
| artBlast → `terStrike`; ax1Dawn → `terStrike` directly; artStepShot → `terShot` | terrain.js breakables | call into terrain rules |
| artPullQi | game `drops` | drop-rules call |
| ax2Dissolve | game `hazards` (missiles) | hazard-rules call |
| ax3Boss | game `boss` | fight state |
| `time` | game clock | fight time |
| `knock`, `hit` (via artDeal), `dist` | game.js | core calls |
| DOM, Date, performance, storage | none in kit code [read] | – |

## I. LINKS
| name | direction | when |
|---|---|---|
| `artX.init` ← ax2Init, ax4Init | listens | artInit end |
| `artX.tick` ← ax2Step, ax4Tick | listens | artTick step 4 |
| `artX.dash` ← ax0NeedleDash, ax2Dash, ax3Dash, ax4Dash | listens | artOnDash |
| `artX.kill` ← ax1Kill | listens | artOnKill |
| `artX.struck` ← ax3Struck (via gameOn('hit'), page load only) | listens | every hit() |
| `artX.ward` ← ax4Ward (via gameOn('ward'), page load only) | listens | ward blocks a hit |
| `artX.mul` ← ax3Mul | listens | every artDeal |
| `artX.held/auras` ← ax0-4 draw functions | VIEW | draw |
| Engine → kits | engine calls | artOnDash calls artShadeVolley, artRingDash, artFinalStroke; artOnKill calls artSpreadFire; artOnHit sets `artRun.ringCrit` and Viper Venom |
| `artEmit('fire',id)` | emits | a kit raised `w.t` or set `w.fire` |
| `artEmit('union'/'awaken')` | emits (engine) | forge, awaken |
| `artRegistered tables`: artShotLooks, artZoneLooks, artFxLooks, artUnderFx | written by artsx | load |
| `artPassiveFx.calm/inkstone/banner` (no-ops) | written | load |
| Globals read | in | p, foes, time, boss, hazards, drops, runTune, heroes (no), knock, heal, hit, dist, terStrike, terShot |
| Readers of my state | out | r3heroes:869 (`ws[weaponId].t`), r3hero6:340 (`rings`), r3artx0-4, r3zones:625/649, r3held, r3artfx, r3shots, r3status, sound.js:572-609 |

## J. NUMBERS IN CODE
**Counts** [measured, regex count of numeric literals other than 0 and 1, comments and strings stripped; approximate]:
- 28 kit bodies: 547
- 18 union bodies: 343
- 42 arts.js helpers: 193
- ax0 helpers: 73; ax1: 38; ax2: 80; ax3: 80; ax4: 97
- Total ≈ 1,451. None of them are in tables today.

**Table count check** [measured]:
- 28 weapons in `arts` = 28 `artKits`, with none missing either way.
- 18 `fusions` = 18 `artUnions`.
- Passives: 20 (17 base + calm, inkstone, banner).
- Inscriptions: 5.

**Notation:**
- D = `artBase(id)` = p.damage × 1.25 when signature, awake and ★5.
- H = `artHeroD()` = p.damage × (★5 ? 1.25 : 1).
- P = p.damage.
- A = p.area, C = p.count, h = p.haste.
- M = `S[...]`, the level step table indexed by lv 1..5.
- "cd" is the `w.t` set on firing; "wait" means it stays at 0 until a target exists.
- Every kit's state includes `t, n, fire`.
- No kit uses trig beyond the helpers listed in F.

### Signature weapons (hero-exclusive; awaken with `seal`, at lv5, or lv4 when the hero is ★5)

**sword**: Jade Sword, hero 0. Awakened: Heavenfall.
- Cooldown: wait for a foe within 560 → cd .49/(h·(lv≥5 ? 1.15 : 1)).
- Damage D×(lv≥2 ? 1.2 : 1). Pierce 2+(lv≥4 ? 2 : 0)+p.pierce.
- Volley: 1+(lv≥3)+C blades, gap .16, v580, life 1.3, r10, look 'blade'.
- Awake: +5 blades, gap .28, v640, life 1.1, r11, dmg×.6, look 'heaven'.
- Hero 0 ★3, every 4th strike (`++w.n%4`): 8 blades at jπ/4, v580, life .9, r10.
- Random: none.

**fan**: Silk Fan, hero 1. Awakened: Phoenix Bloom.
- Cooldown: wait for a foe within 520 → cd .68/(h·(lv≥5 ? 1.15 : 1)).
- Petals: 3+(lv≥3)+C, gap .32, v580, life 2.4, r11, pierce ∞. dmg D×S[1,1.2,1.2,1.4,1.4]. out = lv≥4 ? .56 : .46. backMul = fanReturn ? 1.3 : 1.
- Shot behaviour: steer artReturning, onHit artPetalHit. bursts = awake ? 3 : 0. look bloom/petal.
- artPetalHit: hero 1 ★3 → slow 1.5. While returning with bursts>0: blast 76A, s.dmg×.65, vfx bloomBurst.

**staff**: Sun Staff, hero 2. Awakened: Solar Wheel.
- Cooldown: wait for any foe within reach = 154A×(lv≥3 ? 1.15 : 1) → cd .72/(h·(lv≥5 ? 1.15 : 1)).
- Damage (D+8+3C)×S[1,1.2,1.2,1.4,1.4]. push = lv≥4 ? 45 : 0.
- Hero 2 ★3, every 3rd sweep: stun .8.
- artSweep: blast src 'staff', stun, knock. vfx sweep .28 (random spin). Heals 1 if any hit and the staffHeal flag is set.
- Awake: artLater .25 → sweep reach×1.5, push+30, no stun, look 'wheel' .4.

**daggers**: Twin Daggers, hero 3. Awakened: Shadow Lotus.
- Cooldown: wait for a foe within (lv≥4 ? 420 : 360) → cd .3/(h·(lv≥5 ? 1.15 : 1)).
- Damage D×.6×S[1,1.2,1.2,1.4,1.4].
- Count: awake ? 5 : 2+(lv≥3), then +C. Spread gap .14, v680, life (lv≥4 ? .7 : .55), r10. look lotus/dagger.
- Awake: bounce 1 → artRicochet: nearest within 260 not yet hit; life .45; pierce++.
- After each throw, artShadeEcho: artLater .12 → shade volley.
- Viper Venom is in the engine.

**guqin**: Pine-Wind Guqin, hero 4. Awakened: Flowing Water.
- Every tick: still += dt if moved² < .25, else reset. still = w.still≥.5 or artRun.calm>0. While still with the qinStill flag: p.hp += dt×runTune.heal.
- Cooldown: wait for a foe within 300A → cd .8/(h·(lv≥5 ? 1.15 : 1)·(still ? 1.3 : 1)).
- Damage D×1.3×S[1,1.2,1.2,1.4,1.4].
- Waves: min(6, 1+(lv≥3)+C), gap .35, v400, life (lv≥4 ? .85 : .7) +.8 when echo, r16, grow 80/s, pierce ∞, out .55, backMul .6. onHit knock 30.
- Hero 4 ★3, every 4th note: echo.
- Awake, every 3rd note (w.m): artQinRings at the player: R=(60+60i)A at i×.1s, band R−60A, cooldown 'qinRing' .5, dmg×1.2, slow 1.5.
- State: px, py, still, m.

**brush**: Judge's Brush, hero 5. Awakened: Dragon-and-Snake Script.
- State: px, py, d, still, heavy, plus n (flick counter on ws.brush).
- Trail: a teleport (>240) resets. While moving (>.5) and heavy ≤ 0: one dot every 20 units walked (17 at lv5), interpolated.
- Flick: artDue → foe within 320 → cd (still≥.2 ? .35 : .7)/(h·(lv≥5 ? 1.15 : 1)). Shots: 1+C, gap .18, v520, life .7, r9, pierce 1, dmg D×1.4×S. On hit: slow .8; awake also ignites D×.5 for 2s.
- Dot (artInkDot): r = 28A×(lv≥3 ? 1.25 : 1)×(inkWide ? 1.2 : 1)×(1+.08C)×(heavy ? 1.3 : 1). dmg D×2.1×S×(heavy ? 3 : 1).
  - Tip: foes within r×.8 take dmg×.5 (cooldown 'inktip' .5).
  - Zone: life heavy ? .9 : lv≥4 ? 1.6 : 1.1; fuse heavy ? .3 : .4; every .35/(h·(lv≥5 ? 1.15 : 1)); slow .8. Awake: burn D×.5, every 4th dot flicks (D×1.6, from the zone).
  - Measured bursts at h=1: lv1-3 2 bursts (.417 s, .767 s); lv4 4 bursts; heavy dots 2.
- Hero 5 ★3 dash (Final Stroke): heavy=.2; 9 heavy dots along p.d×140.

**ringdao**: Nine-Ring Broadsword, hero 6. Awakened: Nine Dragons Return.
- Cooldown: wait for a foe within reach = 130A×(lv≥3 ? 1.15 : 1) → cd .95/(h·(lv≥5 ? 1.15 : 1)).
- Damage (D×2.6+4C)×S[1,1.2,1.2,1.4,1.4].
- Roar, when rings ≥ (awake ? 6 : 9), replaces the cleave: R = reach×1.4×(ringRoar flag ? 1.3 : 1), dmg×2.5, stun .6, knock 40 with the flag. Hero 6 ★3 heals min(14, 2n). Sets rings=0 and roared=time.
- Cleave: half-angle (lv≥3 ? 85 : 70)°, push lv≥4 ? 55 : 30. If any foe is hit: rings += 1 (+1 when the cleave crit and the ringCrit flag is set), max 9. vfx cleave.
- Awake: crescent shot v520, life .5, r22, dmg×.8, pierce ∞.
- Dash: line 150×28, cooldown 'ringDash' .3, dmg×1.2 → +1 ring.
- State: rings.

### Hero exclusives

**spirit**: Sword Spirit, hero 0, unlocks at hero level 3. Awakened with thread: Sovereign Spirit.
- dmg D×1.8×S[1,1.25,1.25,1.25,1.5]. Swords: awake 3 : lv≥4 2 : 1. cd base 1.5×(lv≥3 ? .8 : 1). range 300×(lv≥5 ? 1.25 : 1).
- artSpiritSwords: spin 2.4 rad/s, orbit 72A.
  - Touch: r14, cooldown 'spiritTouch' .5, dmg×.3.
  - Lunge 950/s, return 800/s, hit r18 once per lunge, target point = foe + 70 beyond.
  - cd = cd/(h·(1+.5(n−1))). The first idle sword lunges at the foe nearest to it.
- State: blades[{x,y,a,mode,tx,ty,hits}], spin.

**ribbon**: Crimson Ribbon, hero 1, level 3. Awakened with swift: Dancing Aurora.
- reach 170A×(lv≥3 ? 1.15 : 1). Half-angle: awake π, else (lv≥3 ? 80 : 60)°. Aimed at the facing `atan2(p.dy,p.dx)`.
- Fires only when a foe is in the arc (or behind it, when the back lash applies). cd 1.3/(h·(lv≥5 ? 1.2 : 1)).
- dmg D×1.3×S[1,1.25,1.25,1.25,1.5]×(awake ? 1.3 : 1).
- artLash: random spin ±1; knock 70 toward a point 10 units along angle(p→e)+spin·π/2.
- lv≥4, not awake: artLater .16 → back lash.
- Awake: 5 petal zones at random a, d = reach×(.35+rand×.55); r 32A, life 2.5, every .5, dmg×.25.

**quake**: Mountain Stomp, hero 2, level 3. Awakened with dew: Five Peaks Collapse.
- R = 140A×(lv≥3 ? 1.2 : 1). Fires only with a foe within R. cd 2.5×(lv≥4 ? .85 : 1)/h.
- dmg D×1.6×S[1,1.25,1.25,1.25,1.55]. stun lv≥4 ? .6 : .3. push 110.
- Awake: 5 peaks starting at a random angle, at R×.95, r 55A, dmg×.7, stun. Aftershocks at .35 s (R×1.35) and .7 s (R×1.7): dmg×.45, stun×.5, push 80, fixed point.

**shade**: Shadow Clone, hero 3, level 3. Awakened with thunder: Thousand Shades.
- Clones: awake 2 : 1. Each follows a point 58 behind the player, ±38 sideways when there are two, lerping k = min(1, 6dt).
- Without daggers held: artDue + any foe within 380 → cd .45/h → volley.
- Volley: dmg = dagger damage (at the daggers level, or 1) × S[.5,.6,.6,.75,.75]. crit bonus (lv≥5 ? .15 : 0)+(awake ? .25 : 0). Per clone: foe within 400 → 2+(lv≥3)+C daggers, life .55.
- Also fires on dash and .12 s after each daggers throw.
- State: clones[{x,y,flash}].

### Common weapons

**bell**: Jade Bell. Awakened with mist: Heaven's Chime.
- Fires with no target check. cd (lv≥5 ? 1.7 : 2)/h.
- r = 155A×(lv≥3 ? 1.15 : 1)×(awake ? 1.5 : 1). dmg D×1.6×S[1,1.3,1.3,1.7,1.7]×(awake ? 1.2 : 1).
- Awake: heal 3 and pull qi (square ±450).

**knives**: Flying Daggers (manual). Awakened with eye: Storm of Knives.
- Awake: 4 orbiting blades, r 88A, 3.2 rad/s, D×.7, cooldown .35.
- n = S[2,3,3,4,4]+C random foes within 480 → cd 1/h.
- dmg D×.7×(lv≥3 ? 1.25 : 1). v680, life .8, r9, pierce (lv≥5)+p.pierce. Knives beyond the target count are jittered ±.15 rad.

**palm**: Lightning Palm (manual). Awakened with thunder: Nine Heavens Thunder.
- S[2,2,3,3,3]+(awake ? 2 : 0) random foes within 520 → cd (lv≥5 ? 2.1 : 2.5)×(awake ? .5 : 1)/h.
- dmg D×2.5×S[1,1.2,1.2,1.4,1.4]×(awake ? .7 : 1).

**gourd**: Drunkard's Gourd. Awakened with dew: Dragon's Breath Wine.
- n = 1+(lv≥3)+C random foes within 420 → cd 2.4/h. base D×S[1,1.2,1.2,1.2,1.45].
- Pool: r 70A×(lv≥4 ? 1.25 : 1)×(awake ? 1.4 : 1); life lv≥2 ? 4 : 3; dmg base×.35 every .5; splash 60A for base×.8.
- Lob: flight .55, r8; jitter 45 on surplus targets (2 draws always).
- Awake: burn dmg×.6 and spread 'dragon'. Spread fire: r 42A, life 1.6, P×.3, burn ×.5.

**spear**: Dragon Spear. Awakened with fang: Azure Dragon Lunge.
- len 230A×(lv≥3 ? 1.25 : 1). Aim: the move direction when moving and a foe stands on it; otherwise the nearest foe within len+e.r and within .87 rad of the move direction (or its back when awake; any direction when standing). No aim → wait.
- cd 1.5/h. dmg D×1.8×S[1,1.2,1.2,1.2,1.45]. Line width 44, knock 120.
- lv≥4: .16 s later, a second thrust at ×.6.
- Awake: front and back thrusts, plus a dragon shot v520, life 1.1, r 30A, ×.8, pierce ∞.

**talisman**: Paper Talismans. Awakened with scholar: Sunfire Seals.
- n = 2+(lv≥3)+C random foes within 450 → cd 1.6/h.
- dmg D×.9×S[1,1.2,1.2,1.2,1.45]. Explosion 55A×(lv≥4 ? 1.3 : 1).
- Shot: v330, life 2.4, r11, homing at 5 rad/s (re-targets within 420), random launch offset ±.8. Explodes on first contact.
- Awake: sigil zone r = explosion×.9, life 2.5, every .5, dmg×.2.

**hammer**: Meteor Hammer. Awakened with giant: Falling Star.
- dmg D×1.8×S[1,1.2,1.2,1.2,1.45]. Heads: awake 2 : 1. R 115A. spin 2.6×(lv≥3 ? 1.25 : 1). head 18×(lv≥4 ? 1.3 : 1). push 160×(lv≥4 ? 1.4 : 1). Contact cooldown .5.
- Fling every 2.2×(lv≥3 ? .8 : 1)/h: needs a foe within 330A that is farther than R×.8; travels 760/s to 30 beyond the foe.
- Awake slam: artDue and a foe near a head → cd 3/h; each head blasts 90A, ×1.3, stun .4.
- State: spin, heads[{x,y,a,r,mode,tx,ty}], fling.

### artsx weapons (all hero-exclusive)

**needle**: Heron's Needle, hero 0 ★2. Awakened with swift: Heaven-Stitching Needle.
- No cooldown. Plants on dash, or tosses after 3.5 s with no pin and a foe within 420A (.25 s flight).
- M = [1,1.35,1.35,1.6,2.0]. Pin life lv≥3 ? 3.2 : 2.6. Max pins awake 3 : lv≥4 2 : 1. Plant blast 46A D×M.
- Recall when the pin expires or is beyond 420A×(lv≥3 ? 1.2 : 1): v900, life 2, r12, D×1.6×M.
- Thread cut: D×1.1×M×(1+.1C)×(awake ? 1.4 : 1), cooldown .5, width 10+3·pierce. Awake also cuts pin-to-pin.
- Hero 0 ★3, every 4th plant: 8 blades D×1.2.
- State: pins[{x,y,t,max}], idle, tossT, n, k/sp/si (view).

**parasol**: Plum-Rain Parasol, hero 1 ★2. Awakened with rhythm: Blossoms After Rain.
- ax0Crowd(380, 1+⌊C/2⌋, gap 150) → cd (lv≥4 ? 3.65 : 4.2)/h. R (lv≥3 ? 144 : 120)A. Opens .35 s after the toss.
- Zone 2.2 s, every .2: D×.15×M. Slow: hero 1 ★3 1.5, else .4. Pull (lv≥3 ? 24 : 18) on foes within r×1.25.
- Snap: R×.8, D×2×M, stun .6 at lv≥4.
- Awake: 8+C petals, D×.9×M, out .3.

**lantern**: Iron Lantern, hero 2 ★2. Awakened with goldbell: Dawn Lantern.
- Beam turns 5 rad/s toward facing. r (lv≥3 ? 265 : 230)A. half (lv≥3 ? 38 : 32)°×(awake ? 2 : 1).
- Tick every .3/h: D×.34×M×(1+.1C), quiet, slow .4. lv≥4: ignite D×.45×M for 2 s on the 4th consecutive lit tick.
- Hero 2 ★3, every 9th tick: flash, stun .5 (heal 1 with staffHeal).
- Awake kill flare: 70A, D×1.2×M, budget 6/s.
- State: a, r, half, k, n, fl, flash, lit (view), beatT.

**thorn**: Shrike's Thorns, hero 3 ★2. Awakened with mark: Shrike's Larder.
- Targets: the 2+(lv≥3)+C+(awake ? 1 : 0) nearest foes within 300, unpinned first → cd (lv≥4 ? 2.26 : 2.6)/h.
- dmg D×1.2×M. pin dur lv≥4 ? 1.8 : 1.2 (elites half, bosses never; immune for 2.5 s after).
- Exposure openT = time+dur+.6. Shot v900, life .45, homing 12.
- Awake: leaps 2 at ×.6 to the nearest foe within 200.

**chord**: Held Chord, hero 4, level 3. Awakened with giant: High Mountain.
- Charges while moving: dt·h/(lv≥3 ? 2 : 2.4). Rings when still ≥ .12 s and c ≥ .25.
- R (110+130c)×(lv≥3 ? 1.15 : 1)A. dmg D×(.15+1.15c²)×M×(1+.1C). push 30+60c.
- Full chord and lv≥4: stun .8 and a .3 s re-ring at ×.5.
- Awake and full: 4 echoes at .5 s steps, ×.5/.4/.3/.2, NoProc.
- Hero 4 ★3, every 4th chord: .4 s pull ring ×.6.
- State: c, n.

**hush**: Dome of Silence, hero 4 ★2. Awakened with calm: Silence Before Thunder.
- Grows dt·h/(lv≥3 ? 2.5 : 3). R (70+120r)×(lv≥3 ? 1.15 : 1)A.
- Tick every .5: D×.2×M×(awake ? 1.6 : 1) as DoT, slow .6. Dissolves missiles within R×.95.
- Break on moving (awake ignores the .3 s after a dash): r<.3 weak; else R×1.2, D×(.3+2.2r²)×M×(1+.1C), push 40+90r, stun .8 if lv≥4 and full.
- Awake break: 8+C waves D×M, life .7 (1.5 when echo).
- State: r, R, k, n, x, y, pops.

**loop**: Cinnabar Circle, hero 5, level 3. Awakened with scholar: Sentence Without Appeal.
- Path: a point every 26 units; points live lv≥3 ? 4.4 : 3.6 s; max 48. Closure needs area ≥ 3000.
- Damage on closure: D×3.6×[1,1.4,1.4,1.8,2.0]×(1+.05·min(10,n))×(1+.1C)×(1.5 when the closing point was made during a dash, Lu Mo ★3). Slow 1.5; stun .5 at lv≥4.
- lv5: p.cool −1.
- Awake: fire zone 3 s, D×.5×M, burn D×.4; then a 2nd strike at ×.5.
- State: pts, pool, d, hold, px, py.

**writ**: Writ of Judgment, hero 5 ★2. Awakened with inkstone: Double Docket.
- Case window 4 s. need = min(max hp×.22, D×dmgMul×heroDmg×(boss ? 30 : 26))×(lv≥3 ? .8 : 1).
- Conviction: D×4.5×M×S_streak×(1+.1C) with crit, then blast 130A D×2×M×S_streak. Streak multiplier at lv≥4: 1+.1·min(5,streak). Awake: ignite D×.4×M×S_streak for 3 s.
- Wait between cases: lv≥5 ? 1.5 : 2.5. Slots: awake 2 : 1.
- State: cases[{foe,t,T,need,hp0,now,slot}], pool, wait, streak.

**ram**: Road-Opening Charge, hero 6, level 3. Awakened with swift: Thousand-Li Road.
- Momentum fills in (lv≥3 ? 1.28 : 1.6) s, decays in .5 s. A turn sharper than dot .64 spills ×.4 (not when awake, not during the dash hold).
- Trample when m ≥ .5: R (26+10m)×(lv≥3 ? 1.25 : 1)×(awake and m≥.95 ? 2 : 1)A. dmg (D×(1.2+1.8m)+4C)×M. Cooldown .6, push 60+80m, stun .35.
- lv≥4 at full momentum: +12% speed.
- 3 trampled foes at full momentum: light 1 broadsword ring.
- Dash: m=1, hold .6.
- State: m, hx, hy, hold, hits, lit, spd, lx, ly, mv, beat.

**parry**: Road-Barring Guard, hero 6 ★2. Awakened with banner: Wall of Nine Rings.
- Guard comes back after cd max(4, (lv≥4 ? 7 : 9)/h).
- Riposte: R 150A×(lv≥3 ? 1.2 : 1)×(awake ? 1.15×(ringRoar ? 1.3 : 1) : 1). dmg D×4.5×M+4C. stun .5, knock 90.
- Rings lit: lv≥5 ? 3 : 2. lv≥3: heal 4.
- Blocks before the guard breaks: awake 2, else 1.
- State: up, left, t.

### Unions
All unions follow the same rule:
- Forgeable when the union is for this hero, not yet fused, and both parts are held AND awake.
- It is offered as a card only if it is unlocked; a direct grant is not gated.
- Forging deletes both parts from `p.weapons` and `ws`, marks them consumed, and keeps `p.awake`.

| id (parts) | numbers |
|---|---|
| tribulation (bell+palm) | No target check, cd 1.6/h. Blast 250A P×3; heal 3; pull qi 480. 7+C random foes within 520: P×5 + chain 2 (180) at P×1.5. |
| wildfire (gourd+talisman) | 5+C within 480, cd 1.4/h. Shot v360, life 2.4, homing 6, ±1 rad, P×1.5, blast 70A with ignite P×.5 for 2.5 s. Pool 115A, 3 s, every .4, P×.44, burn P×.4; leaps once a second (gen 0 only) within 220 to an r×.8, 2 s pool. Spread on kill: 50A, P×.45. |
| halberd (spear+hammer) | Foe within 600A, cd 1.2/h. Swing R 190A P×2.7, knock 200; .3 s back swing ×1.35; .5 s split line 2×600A, width 64, P×6.3, stun .35. |
| tempest (knives+hammer) | 3 hammers 135A, 2.4 rad/s, head 20, P×2.3, push 180. 6 blades 80A at −4 rad/s, P×1.4. 6+C within 500, cd .8/h, v720, life .85, P×1.27, pierce 1+p.pierce. |
| myriad (sword+spirit) | 3 spirit swords H×3, cd 1.2, range 560. Foe within 560, cd 1.1/h: 8+2C swords, v560, life 3.2, H×1.45, out 1.55 when the foe is beyond 420 else 1.2, turn 10. Every 2nd volley (hero 0 ★3): 8 blades H×1.2, pierce 4+p.pierce. |
| vermilion (fan+ribbon) | Bird at R 140A, 3.4 rad/s, contact 26A, cooldown .4, H×2.6 + ignite H×.4. Ember zone every .2 s: 26A, 1 s, H×.4. Foe within 520, cd 1.2/h: 12+C feathers, gap .2, H×2.2, bursts 3 (80A, ×.6, ignite P×.3). |
| pillar (staff+quake) | Aura every .4/h: 250A, (H+8+3C)×2.25, quiet. Foe within 420, cd 1.6/h: .25 s later blast 130A H×9, stun .9, knock 200; scorch zone r×.8, 2 s, H×.8; heal 2 with staffHeal. |
| eclipse (daggers+shade) | 2 clones. Volley cd .28/h: 5+C daggers H×.95, life .7, bounce 2; clones 2+C at H×.5, bounce 1, crit .25. cd 2/h: the 4 highest-hp of 60 random foes within 420; clone blinks to 34 left; strike at .1+.08i s: H×6 with crit, or executes non-bosses at ≤25% hp. |
| loom (sword+needle) | ≤12 pins, reach 520A, recall H×2.4. Cut H×1.7, cooldown .3, width 12+3·pierce. Foe within 560, cd .9/h: 3+C shuttles, gap .22, v640, life .62, H×2.1; each plants a 2.6 s pin. Every 4th volley (hero 0 ★3): 8 pins at 210A, 1.6 s. |
| waltz (fan+parasol) | 2 parasols, R 150A. Pull 24 every .2; rain H×.5 every .25, cooldown .22, slow .5 (1.5 for ★3). Petal beat 1/h, alternating direction: 4+C, H×1.7. Hop cd 2.6/h to the crowd within 420, ≥120 from the other parasol (or back to her when >500 away); toss .35 s, landing 110A H×3, stun .5. |
| dawn (staff+lantern) | Beam half 55°, r 320A, tick .25/h: (H+8+3C)×.9 quiet, slow .5, ignite H×.6. Sweep half 100°, r 190A, cd .62/h: ×2.4, knock 90, stun .8 every 3rd (★3). Kill flare 80A H×2, budget 8/s. |
| briar (daggers+thorn) | Foe within 420, cd .26/h: 4+C thorns, H, life .7. Each hit: +1 stack (max 6); at 3, exposed 2 s and pinned 1.2 s. Kill burst min(12, 2×stacks, budget 36/s): H×1.3, crit 1, pierce 1. |
| duet (guqin+chord) | Notes +3.4·h per s while moving, cap 12+2C. Burst on stopping (still ≥ .12, ≥3 notes): ⌊notes⌋ waves H×2.6, life .9 (1.7 echo), plus blast R (140+14n)A, H×(1+.45n), push 100, stun .8 at 12 notes. Still plucks cd .5/(1.3h): 3+C waves H×2.2; every 3rd pluck, rings H×2.6. |
| echo (guqin+hush) | Dome R (110+110r)A, grows in 1.6 s, tick .5: H×.8, slow .8. Breaks after .35 s of walking (dash and calm excepted): R×1.3, H×5r, push 120, stun .6. Plucks cd .62/(h·1.3 when still): 2+C waves H×1.9; rebound up to 3 times (5 on every 4th volley, ★3), each +.5 s life and ×.8 dmg. |
| inksea (brush+loop) | Awakened brush trail (dot every 17 units, lv5 brush numbers, flick cd .3/.6 per h, 2+C drops at H×2.2). Path life 5 s, 56 points. Closure: H×7×(1+.05n), slow 1.5, stun .6. Sea: life 4 (8 after a dash, Lu Mo ★3), H×1.4, burn H×.5, slow .8, 2 drops of H×1.6 per tick, max 2 seas, plus a first 110A sea when forged. |
| ledger (brush+writ) | Trail as inksea. 3 case slots, T 3.5 s, need min(max hp×.15, H×dmgMul×heroDmg×(boss ? 26 : 22)); indicted foes first. Conviction: H×8 with crit, blast 150A H×3.2; if the foe dies, 5 heavy dots at 60. Every 5th conviction: indicted foes within 520 take H×5, stun .6. Indictment lasts 4 s on any brush or ledger hit. ★3 dash convicts charged foes on the dash path. |
| gallop (ringdao+ram) | Momentum fills in 1.1 s, no spill. Trample R (30+12m)×(2 at full)A, H×(2+2.6m)+4C, cooldown .5, stun .4. A ring per 110 units travelled at full momentum. Cleave cd .8/h, 150A, half 90°, H×5.2. Roar at 6 rings: 195A, H×9, stun .7, 9 crescents H×2.8, then m=1, hold 2, surge 2 (+15% speed). Dash cut H×4.4 → +1 ring. |
| gate (ringdao+parry) | Cleave cd .85/h, 150A, half 85°, H×5.6, crescent H×2.6. Every 3rd lit ring gives a guard (max 2), which sets `p.ward`. Counter on a block: 200A H×8, stun .7, fury 3 s (an echo cleave at ×.6 .15 s after each cleave). Roar at 9 rings: 230A H×11, stun .8. Dash cut H×4.7 → +1 ring. |

### Card text against code [read]
**Damage steps that do not match the card:**
- **needle and parasol**: the card says lv2 "+25%"; the code gives ×1.35. lv4 also adds damage (1.35 → 1.6) that the card does not mention.
- **loop**: lv2 and lv4 "+25%" are +40 percentage points each in the code. lv5 also adds ×2.0/1.8 damage, not on the card.

**Timing and duration:**
- **sword**: card "every 0.5s"; code .49 s.
- **staff**: card "every 0.7s"; code .72 s. The card never mentions the flat +8+3C.
- **lantern**: card "held in the light for 1.2s"; the code ignites on the 4th consecutive tick, which is 0.9 s at haste 1.
- **thorn**: card "a hit on a pinned foe is critical"; the exposure lasts the pin's full duration plus .6 s (not halved for elites) and also applies to bosses, which are never pinned.
- **brush**: card lv4 "burst a second time"; lv1-3 already burst twice and lv4 bursts 4 times [measured, 60 Hz].

**Unlisted effects:**
- **palm**: awakened damage ×.7, not on the card.
- **hush**: awakened dome ticks ×1.6, not on the card.
- **ribbon**: awakened ×1.3 damage, not on the card.
- **tempest**: card "in every direction"; the knives are aimed at random foes.

## K. PROPOSED GDSCRIPT MODULES
| file | holds | est. lines | depends on |
|---|---|---|---|
| data/arts.json, data/fusions.json | the tables (dumped from Node, as in content/json) | data | – |
| data/kit_tuning.json | every number in J, keyed per kit | data | – |
| core/arts/kit_common.gd | artDue, artAny, artLineHas, artVolley, the shared behaviours (petal, wave, ink, ring, sweep, daggers, ricochet, shade, spirit swords, lash, stomp, pull qi, blade ring, gourd land, spread fire, spear aim, thrust, boom, hammers, wild boom/leap, myriad steer, feather); shot/zone callback enums | 650 | engine (shots, zones, later, status, deal), foes arrays, detmath, rng |
| core/arts/later_tasks.gd | tagged records replacing the artLater closures (kind + captured values + foe ids) | 150 | engine later |
| core/arts/kits_signature.gd | 7 signature kits | 260 | kit_common |
| core/arts/kits_exclusive.gd | spirit, ribbon, quake, shade | 140 | kit_common |
| core/arts/kits_common.gd | bell…hammer | 200 | kit_common |
| core/arts/unions_base.gd | 8 base unions | 330 | kit_common |
| core/arts/ext_lin_mei.gd (ax0) | needle, parasol, loom, waltz, crowd picker | 300 | kit_common |
| core/arts/ext_shen_gu.gd (ax1) | lantern, thorn, dawn, briar, kill hook | 250 | kit_common |
| core/arts/ext_su.gd (ax2) | tracker, calm, chord, hush, duet, echo | 240 | kit_common, hazards |
| core/arts/ext_lu.gd (ax3) | path/polygon, loop, writ, inksea, ledger, inkstone, dash/struck | 380 | kit_common |
| core/arts/ext_yan.gd (ax4) | momentum, ram, parry, banner, gallop, gate, ward/dash | 270 | kit_common, hero ward |
| core/arts/art_events.gd | event kinds for the ≈48 vfx looks plus 'fire' | 80 | – |
| view/arts/* | stand-in meshes per look, threads, domes, beams, case rings | – | events, read-only state |

Total core ≈ 3,250 GDScript lines, against about 2,016 rule lines of JS.

**Port order:**
1. Tables and tuning JSON. Check: a unit test comparing them with the Node dumps.
2. (Engine, from "weapon-engine", is a prerequisite.)
3. kit_common + later_tasks. Check: unit tests with foe layouts and results recorded from Node (call `artKits.x` on the load.cjs context with a fixed foe list, record shots, zones and damage).
4. The 7 signature kits. Check: same-seed hash against JS, one recorded fight per hero (signature only).
5. Common weapons, exclusives and awakenings. Check: same-seed hash with scripted picks or `startWith`.
6. In parallel, five packages ax0..ax4 (separate files; they share only kit_common). Check: same-seed hash per hero with the weapon granted.
7. Base unions, then ext unions, via forced forge. Check: same-seed hash.
8. Statistical check with accept.cjs, 100 bot fights per hero.
9. View stand-ins: by eye.

Before steps 4-7, the JS recorder must bind the `load`-time hooks (G), or the ward and struck behaviours cannot be compared.

## L. ODDITIES (copy them, do not fix)
- bell, tribulation and the pillar aura fire with no foe present; awakened bell and tribulation heal 3 every cooldown regardless.
- Parry and gate set the shared `p.ward`: a hit blocked by Qi Shield's ward also triggers the riposte or counter, and a parry block resets `p.wardT`.
- Briar burst `crit:1` is capped to a 90% crit chance by `min(.9,…)`. Shade clone daggers with crit 0 roll the normal crit (cap .75 in hit()), while those with crit > 0 use the .9 cap.
- ax3Ledger `break` skips the remaining slot timers.
- ax0ParasolSnap fires at an evicted parasol's spot.
- artQinRing/ax2QinRing: the .5 s cooldown means a foe is struck by only one of the 4 rings of a set.
- A myriad sword that found no foe keeps a fake target and never re-seeks.
- Gourd draws 2 randoms per lob even when the jitter is 0.
- Eclipse shuffles 60 foes every 2 s just to sort them.
- ax3SeaFlood's first flood reads a stale global `ax3Dashed`.
- Loop's awakened fire zone is a circle of radius √(area/π), not the polygon.
- artInkDot falls back to `{n:0}` (a counter that is thrown away).
- Writ counts any damage source and any death as a conviction.
- artPullQi uses a square, not a circle.
- ax4Trample's vfx depend on screen size.
- artCard never shows `levels[0]` (it shows `desc` instead).
- artQuakeRing (view) is never passed `cracks`, so no cracks are drawn.
- Dead code for the port: all Classic-2D drawing (about 1,133 lines). No dead rule function found [read].

## M. NOT READ / NOT CHECKED
- The r3* 3D drawing files for these weapons (3,567 lines) were not read; I only grepped their reads of artRun.
- The engine internals (artDeal, hit crit rules, artStepSick, the card deal) were read only as far as the kits call them; full detail belongs to "weapon-engine".
- The hud, sound and hall uses of `arts` were not read beyond sound.js:572-609.
- I did not run a fight. Everything in J is read except the zone-burst timings (measured with a standalone loop that copies artStepZone, in C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/weapon-kits/zone.cjs) and the counts (count.cjs, nums.cjs in the same folder; the literal counts are regex-based and approximate).
- I did not check whether `p.dash`, `p.dx` and `p.dy` at dash time match what the recorder's SPEC sends as a command.