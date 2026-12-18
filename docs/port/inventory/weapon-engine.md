# Weapon engine (arts.js minus the kit and union bodies): port inventory

**What it covers:** the weapon engine in arts.js. That is the per-run weapon state, artTick, shots, zones, delayed strikes, foe statuses, artDeal and the hit path, targeting, 20 passives, 5 inscriptions, the artX hook lists, the card deal, the arsenal unlock rules, and the drawing (by name only).

**Size (measured with grep and wc):** arts.js has 2113 lines. Data is lines 1–173. Engine rules are about lines 174–899 (about 725 lines, of which about 80 are account and arsenal rules). The shared kit helpers are about lines 1126–1400 and 1563–1605 (about 320 lines of rules, also used by "weapon-kits"). Drawing is lines 1606–2113 (508 lines, VIEW). The card deal and reroll/banish rules are in hud.js (hudChoices, hudReroll, hudBanish, hudPick).

**Most likely to go wrong:** foe identity. Today the engine keeps foe objects in Sets: `artRun.sick`, each shot's `s.hits`, the chain's `struck`, and the per-foe cooldown map `e.fx.cd`. It also counts on JS rules for Sets and arrays that change while they are walked. The random stream is shared with cosmetic draws and with the crit roll inside game.js hit(), which happens only when `opts.crit` is unset. With packed arrays and slot reuse, the hits, the statuses and the order of random draws will drift unless foes have stable ids and every draw stays in the same place.

---

## A. WHAT THIS PART DOES

It holds everything a run knows about the hero's arts (weapons, passives, inscriptions, awakenings, unions). artInit gives the signature weapon. artGrant and artForge apply a picked card, including the passive stat effects. artCheckAwaken awakens weapons and announces unions that are ready. artChoices deals level-up cards by weight.

Each step, artTick runs the Dancer's Rhythm haste, the extension tick hooks, every weapon kit, every union kit and Golden Bell Body. It then moves and hit-tests the shots, ticks the zones, runs due delayed strikes and pays out status damage (burn, poison, Viper Venom, frost, freeze).

Every hit from an art goes through artDeal (Assassin's Mark, extension multipliers, "exposed" auto-crit) into game.js hit(). hit() calls back into artOnHit (the inscriptions) and artOnKill. artOnDash runs on Wind Step. The file also holds the account-side arsenal unlock rules (artArs*) and canvas drawing for the dropped 2D view.

## B. STATE

| name | shape / fields (W = whole number, F = fraction) | writes | reads | lives for | R/V |
|---|---|---|---|---|---|
| `arts` | object id→def; insertion order measured: sword,fan,staff,daggers,guqin,brush,ringdao,spirit,ribbon,quake,shade,bell,knives,palm,gourd,spear,talisman,hammer,fang,thunder,rain,dew,mist,giant,swift,scholar,seal,iron,lotus,eye,shield,thread,rhythm,goldbell,mark,flame,frost,volt,venom,gale, then from artsx: needle,parasol,lantern,thorn,chord,hush,calm,loop,writ,inkstone,ram,parry,banner (53 defs: 28 weapons, 20 passives, 5 inscriptions). def: id, kind, name, glyph, color, max W, desc, levels[], awaken{name, desc, needs}, hero W?, signature?, manual?, unlock{level W?, stars W?}, snd? | arts.js, artsx0–4 at load | everything; **the key order decides the card pool order** | page | RULE data |
| `fusions` | array of {id, name, glyph, color, needs[2], hero?, unlock?, desc, snd?}; 18 measured, in array order tribulation…gate | arts.js, artsx push | deck, hud, hall, sound | page | RULE data |
| `manualIds` | array of ids with .manual (knives, palm, iron, lotus, eye, shield, measured); rebuilt in place on the window 'load' event | arts.js | artOfferable (via learned), hall.js, meta.js | page | RULE |
| `artCaps` | {shots:240, zones:34, vfx:200, later:160, sick:260} all W | const | engine | page | RULE |
| `artRun` | object made by artFresh, replaced by artInit; never cleared at run end | artInit | all files below | run | mixed |
| `artRun.banned` | Set of ids (banish) | artBanish | artOfferable, artChoices | run | RULE |
| `artRun.consumed` | Set of weapon ids eaten by a union | artForge | artCanGain, artRecipes | run | RULE |
| `artRun.told` | Set of fusion ids already toasted "Union ready" | artCheckAwaken | same | run | RULE (only gates a toast) |
| `artRun.ws` | object id→weapon state {t F cooldown, n W counter, fire bool, plus kit fields: clones[], blades[], heads[], spin F, fling F, rings W, heavy F, spin2…} | artInit, artGrant, artForge, artTick (lazy), kits | kits, artOnDash, artInkDot, artShadeEcho, artFinalStroke, artRingDash; r3heroes, r3hero6, r3zones, r3artx2/3/4 (measured greps) | run | RULE (kit fields: weapon-kits) |
| `artRun.shots` | array of shot objects (see shot fields below) | artShoot | artTick, artDrawOver, artsx2, r3shots | run | RULE |
| `artRun.zones` | array of zone objects (see zone fields below) | artZone (splice at cap) | artTick, artSpreadFire (length), artsx0/3, r3zones, r3decals, r3artx3 | run | RULE |
| `artRun.vfx` | array {look, x, y, life F, max F, r?, a?, x2?, y2?, color?, follow?, spin?, seed?, half?, stun?…} | artVfx; `f.x`/`f.y` rewritten by artDrawFx when follow | artTick (life only), artDrawFx, r3artfx, r3zones, r3decals | run | VIEW |
| `artRun.later` | array {t F, fn closure} | artLater | artStepLater | run | RULE |
| `artRun.sick` | **Set of foe objects** with live statuses (insertion order) | artAfflict, artStepSick (delete) | artStepSick, artDrawStatus, r3status, r3decals | run | RULE |
| `artRun.volts` | W; set to 6 at the start of each artTick, decremented per Thunder Verse arc | artTick, artInscribe | artInscribe | step | RULE |
| `artRun.flow` | F 0..1, Dancer's Rhythm build | artRhythm, artOnDash (=1) | artRhythm, artDrawAuras, r3zones | run | RULE |
| `artRun.flowHaste` | F, haste currently added by Rhythm | artRhythm | artRhythm | run | RULE |
| `artRun.mark` | F, the Mark × artXMul multiplier while hit() runs (saved and restored with try/finally) | artDeal | artOnHit | inside a hit | RULE |
| `artRun.ringCrit` | bool, set when the src of a crit is ringdao, gallop or gate | artOnHit, artsx4 | ringdao kit, artsx4 | run | RULE |
| `artRun.roared` | F time stamp | artRingRoar | artsx4 (7 uses), r3artx4 | run | RULE |
| `artRun.calm`, `artRun.ax2Calm`, `artRun.ax4` | not made by artFresh; added lazily by artsx2 and artsx4 | artsx2/4 | artsx2/4, r3artx2 | run | RULE (other reader) |
| shot object | x, y F; a F (angle); v F; life F; age F; r F (default 10, × gale); dmg F; src string; pierce W or Infinity; hits Set (foes and terrain breakables); look string; lob bool; flight F; land fn; steer fn; onHit fn; boom fn; crit F (extra chance); out F; back bool; backMul F; target foe; turn F rad/s; kit extras (bursts, grow, blast, sigil, pool, bounce, claim Set, base, dur, leaps, fresh…) | artShoot, artStepShot, steer/onHit functions | the same; terShot (s.hits, s.r, s.dmg) | until life ≤ 0 | RULE |
| zone object | x, y, r F; life F; max F (=life at creation); tick F (first strike delay, default .1); every F; dmg F; src; look (also the per-foe cooldown key); color; burn F (dps); spread string\|0; slow F; onTick fn; keep bool; fuse F (VIEW only); gen W, leap F (wildfire); flick bool; pts, drop (artsx3) | artZone, artStepZone | artTick, drawing, r3zones (fuse, every, life) | until life ≤ 0 | RULE |
| `e.fx` (on each foe) | cd {key→F time stamp}; burn F, burnT F, burnSrc string, burnAcc F, spread string\|0; psn W stacks, psnT F, psnAcc F; vip F, vipT F, vipAcc F; iceT F; chillT F; thaw F time stamp; dotT F; vuln F (deleted when 1); openT F time stamp (written by artsx1); artsx1/3 add lit, litT, pinNo, pinT, th, thornD, thornDur, thornL, ind | engine, artsx1/3 | game.js hit (vuln), r3status, r3decals | foe | RULE |
| foe fields the engine writes | e.slow F seconds, e.stun F seconds (both by Math.max); e.kx, e.ky via knock() | engine | game.js runMoveFoes | foe | RULE |
| hero fields the engine writes | p.weapons {id:W level}, p.passives {id:W}, p.inscriptions {id:W}, p.awake {id:bool}, p.fused {id:true} (insertion order matters); stat writes from passives: damage, haste, count, max, pickup, area, speed, dashCd, xpMul, armor, crit, critDmg, wardCd, wardT, pierce, dmgMul; p.cool (Ghost Step) | artInit, artGrant, artForge, artPassiveFx, artRhythm, artOnKill | everyone | run | RULE |
| hero fields the engine reads | hero, stars, damage, dmgMul, crit, haste, count, area, x, y, dx, dy, moving, flags Set, weaponSlots, passiveSlots, inscriptionSlots, sigStart, startWith, rerolls, banishes | | | | |
| `artX` | {init, tick, dash, hit, kill, struck, ward, hurt, mul, held, auras}: arrays of functions | artsx0–4 at load | artXRun, artXMul | page | RULE (held, auras: VIEW) |
| `artXBad` | Set of handlers that threw | artXRun | artXRun | page | RULE (do not port) |
| `artUnlockAll` | bool, debug | tests | artUnlocked | page | RULE |
| `account.arsenal` | {v:1, keep: ids[] or null, fresh: ids[] (max 64)} | artArsKeep (lazy migration), artArsFresh, metaExt sanitiser | artUnlocked, hall.js | account | RULE (account) |
| `account.seen[id]` | written through markSeen(id / 'fus:'+id / 'awk:'+id) | artInit, artGrant, artForge, artCheckAwaken | hall.js library | account | RULE (account write from the fight) |
| `artTipDmg` | F module scratch (set by artInkDot, read by artInkTip) | artInkDot | artInkTip | call | RULE |
| `artDueNow`, `artZoneNow` | reused scratch arrays | artStepLater, artTick | same | step | RULE (an implementation detail) |
| `artDotOpts`, `artNoProc`, `artArcOpts` | constant option objects; **compared by identity** in artDeal | const | artDeal | page | RULE |
| `artBoonList` | ginseng, pouch, stone | const | artBoons | page | RULE |
| `artBags` | kind→p bag name | const | | page | RULE |
| `artWardArts` | Set {shield, parry, gate} | const | artWardBarred | page | RULE |
| `artArsOld` | 12 ids kept unlocked for saves made before wave 8 | const | artArsKeep | page | RULE |
| `artPassiveFx` | id→fn(lv); 20 keys measured | arts.js, artsx2/3/4 (calm, inkstone, banner are no-ops) | artGrant | page | RULE |
| `artShotLooks` (22), `artZoneLooks` (13), `artFxLooks` (48), `artUnderFx` | draw tables (keys listed in C) | arts.js, artsx | drawing | page | VIEW |
| hud.js `hudUi.pick` | {choices[], banishing, extras, title, kicker} | hudChoices, hudReroll, hudBanish | hud | while choosing | mixed: the hand is RULE |

## C. FUNCTIONS

Line numbers are approximate ("about").

| name | ~line | lines | R/V | does | called from | calls into other files |
|---|---|---|---|---|---|---|
| artEmit(name,a,b,c) | 8 | 1 | RULE→event | passes through to gameEmit when it exists | artForge, artCheckAwaken, artTick | game.js gameEmit |
| artTune(key) | 9 | 1 | RULE | runTune[key], or 1 when there is no game.js (undefined for an unknown key) | kits (eclipse), artsx3 | game.js runTune |
| artWeapon/artPassive/artInscription | 12–20 | 9 | data | def builders (weapon max 5; passive max = number of levels; inscription max 3) | load, artsx | – |
| artFresh() | 180 | 3 | RULE | new artRun | artInit | – |
| artCount(o) | 185 | 1 | RULE | number of keys | slot counts | – |
| artFusion(id) | 186 | 1 | RULE | finds a fusion | artGrant, artSnd | – |
| artLevel(id) | 187 | 4 | RULE | level held (0 if none) | deck, cards | – |
| artSlotsUsed(kind) | 191 | 3 | RULE | weapon slots = weapons + fused; other kinds = their bag | artCanGain | – |
| artSlotCap(kind) | 194 | 3 | RULE | p.weaponSlots / passiveSlots / inscriptionSlots | artCanGain | – |
| artForHero(def) | 197 | 1 | RULE | def.hero undefined or equal to p.hero | many | – |
| artFlag(name) | 199 | 1 | RULE | p.flags.has (names used: fanReturn, staffHeal, ghost, inkWide, qinStill, ringCrit, ringRoar) | kits, artOnKill | – |
| artCanGain(id) | 201 | 6 | RULE | for this hero, not consumed, lv < max, and a free slot if new | artGrant, artOfferable | – |
| artOfferable(id) | 207 | 3 | RULE | artCanGain, not banned, manual learned, unlocked, not ward-barred | artChoices | meta learned (account.pages) |
| artWardBarred(id) | 212 | 1 | RULE | the breath vow bars shield, parry and gate | artOfferable, artChoices | vows.js vowDegree |
| artAwakenAt(id) | 214 | 4 | RULE | max, or max−1 for your own signature at ★5 | artCheckAwaken, hints, recipes | – |
| artForgeable(f) | 218 | 3 | RULE | for this hero, not fused, both parts held and awake | deck, artForge, artCheckAwaken | – |
| artArsIds(raw) | 228 | 1 | RULE (account) | sanitise: strings only, deduplicated, first 64 | metaExt | – |
| artArsKeep() | 229 | 10 | RULE (account) + storage | lazily creates account.arsenal; keep = artArsOld if a save existed in localStorage | artUnlocked, load | **localStorage.getItem(saveKey)** |
| (load-time code) metaExt('arsenal'…) | 239 | 4 | RULE (account) | registers the save field, default and sanitiser | load | meta.js metaExt |
| artArsMet(u,s) | 243 | 1 | RULE | level and stars both meet (missing counts as 1) | unlock rules | – |
| artUnlocked(def) | 244 | 10 | RULE | unlock check against account.heroes plus the keep list; a union also needs the awakening passives of its parts unlocked (recursive) | artOfferable, deck, weights, hall | account |
| artArsAwakener(w) | 254 | 1 | RULE | the passive that awakens w | unlock rules | – |
| artUnlockText(def) | 255 | 10 | VIEW text | "★n" or "Hero level n" plus awakener texts | hints, hall | – |
| artArsUnion, artArsSlot | 265–272 | 8 | VIEW label | slot label | artArsenal | – |
| artArsenal(i) | 274 | 5 | RULE / VIEW | the hero's arts sorted by key (stable sort) | hall.js, artUnlocksBetween | – |
| artUnlocksBetween(i,before,after) | 280 | 4 | RULE (account) | defs newly unlocked by a level/star change | artArsEnd, hall.js | – |
| artArsFresh(ids) | 285 | 7 | RULE (account) | appends to account.arsenal.fresh (keeps the last 64) | artArsEnd, hall.js | – |
| artArsEnd(r) | 293 | 8 | RULE (account) | on 'end': r.arsenalNew plus fresh | gameOn('end') | account |
| artArsName(id) | 302 | 1 | VIEW | name | hud.js | – |
| artXRun(list,a..e) | 307 | 7 | RULE | calls the handlers in order; one that throws is skipped for good (console.error) | engine | console |
| artXMul(e,src) | 314 | 9 | RULE | product of handler returns, each accepted only if 0<v<1000 | artDeal | (ax3Mul) |
| artPull(e,x,y,force) | 324 | 1 | RULE | if hypot > e.r: knock toward (x,y) with min(force,d) | artsx (3 calls) | game.js knock |
| artSnd(id) | 326 | 1 | VIEW | sound class | sound.js | – |
| (window 'load' handler) | 327 | 10 | RULE wiring | rebuilds manualIds; gameOn hit→artX.struck, ward→artX.ward, hurt→artX.hurt, end→artArsEnd | browser | game.js gameOn |
| artPassiveFx.* | 340 | 20 | RULE | per-level stat changes (see J) | artGrant | game.js heal |
| artInit(hero) | 361 | 10 | RULE | fresh run, signature weapon, startWith grants, awaken check, artX.init | game.js start | meta markSeen |
| artGrant(id) | 371 | 13 | RULE | +1 level, passive effect, ws entry, markSeen, awaken check (no manual, banish or unlock gate) | cards, artInit, artsx? | markSeen |
| artForge(f) | 384 | 9 | MIXED | removes the parts, consumed, fused, ws entry; announce, burst, emit union (VIEW lines: announce, burst) | cards, artGrant | hud announce, game burst |
| artCheckAwaken() | 393 | 12 | MIXED | awakens weapons in p.weapons key order; toasts "Union ready" once per fusion (VIEW: announce, burst, toast) | artInit, artGrant | hud announce/toast, game burst, markSeen |
| artBanish(id) | 405 | 3 | RULE | banned.add | hud.js hudBanish | – |
| artWeight(id) | 411 | 8 | RULE | card weight (J) | artChoices | – |
| artWaitingOn(passiveId) | 420 | 3 | RULE | owned, not-awake weapons that this passive awakens | weight, hint | – |
| artTag, artHint | 423–441 | 19 | VIEW text | card tag and hint | artCard | heroes[] |
| artCard(id) | 442 | 5 | RULE+text | card object; apply() = artGrant(id) | artChoices | – |
| artFusionCard(f) | 447 | 4 | RULE+text | apply() = artForge(f) | artChoices | – |
| artBoons(n) | 456 | 4 | RULE | first n boons (ginseng, pouch, stone) | artChoices | game heal, run.jade, run.loot |
| artChoices(n=3) | 460 | 12 | RULE | deals a hand (see D) | hud.js hudDeal | – |
| artSummary, artRecipes | 474–504 | 31 | VIEW (pure reads) | build summary for the HUD and results | hud.js, game.js end | learned |
| artDeal(e,n,src,opts) | 514 | 12 | RULE | Mark, artXMul, exposed crit → hit() | everything | game.js hit |
| artBase(id) | 527 | 4 | RULE | p.damage ×1.25 for an awakened signature at ★5 | kits | – |
| artEach(x,y,r,fn) | 532 | 9 | RULE | living foes with d² < (r+e.r)², in foes order; fn(e, sqrt distance); returns the count | many | foes |
| artNearest(x,y,maxD,skip) | 541 | 9 | RULE | nearest living foe (centre distance, strict <; the first wins ties), skipping a Set; undefined if none | many | – |
| artRandomFoes(x,y,maxD,n) | 551 | 12 | RULE | partial Fisher–Yates over foes in range | kits, artWildLeap | – |
| artAngleTo(a,b) | 563 | 1 | RULE | atan2 | many | – |
| artAngleDiff(a,b) | 564 | 4 | RULE | wraps (b−a) % 2π into (−π, π] | many | – |
| artInArc(e,x,y,r,ang,half) | 569 | 5 | RULE | sector test with a widening of asin(min(1, e.r/d)) | lash, kits | – |
| artEachInLine(x,y,ang,len,width,fn) | 575 | 9 | RULE | line test: along in [−e.r, len+e.r], |cross| < width/2 + e.r | spear, dash | – |
| artCooled(e,key,cd) | 585 | 6 | RULE | per-foe cooldown on absolute time | many | time |
| artBlast(x,y,r,dmg,src,each,opts) | 592 | 4 | RULE | terStrike, then artEach + artDeal; each(e) only if the foe still lives | many | terrain terStrike |
| artShoot(s) | 600 | 9 | RULE | cap check, gale speed and size, defaults; push; null at cap | many | – |
| artStepShot(s,dt) | 609 | 20 | RULE | one shot step (see D) | artTick | terShot, hit |
| artReturning(s,dt) | 630 | 6 | RULE | steer: out, then home | shots (steer) | – |
| artHoming(s,dt) | 637 | 6 | RULE | steer: turn toward the target, re-acquired within 420 | shots | – |
| artLob(x,y,tx,ty,flight,o) | 644 | 3 | RULE | lobbed shot | gourd | – |
| artZone(z) | 650 | 11 | RULE | cap eviction, defaults, push | many | – |
| artStepZone(z,dt) | 662 | 13 | RULE | zone tick | artTick | – |
| artLater(t,fn) | 676 | 3 | RULE | queues a closure (dropped if 160 are already queued) | kits | – |
| artVfx(f) | 680 | 5 | VIEW (called from RULE) | pushes a visual (dropped if 200) | many | – |
| artAfflict(e) | 688 | 7 | RULE | adds to sick (false at 260) | statuses | – |
| artIgnite(e,dps,dur,src,spread) | 695 | 7 | RULE | burn | inscribe, zones, kits | – |
| artVuln(e) | 703 | 4 | RULE | fx.vuln from venom and ice | statuses | – |
| artStepSick(dt) | 707 | 22 | RULE | status step | artTick | – |
| artFlushDots(e,min,which=7) | 731 | 6 | RULE | pays the accumulated DoT damage | artStepSick, artsx (4) | – |
| artInscribe(e,base) | 741 | 18 | RULE | 5 inscriptions in order | artOnHit, artsx (2) | knock |
| artChain(from,n,dmg,src,color,opts=artNoProc) | 760 | 12 | RULE+vfx | lightning jumps | volt, kits | – |
| artOnHit(e,dmg,crit,src) | 774 | 12 | RULE | base, inscribe, Viper, ringCrit, artX.hit | game.js hit | – |
| artOnKill(e,crit,src) | 786 | 8 | RULE | Ghost Step, lotus, spread fire, artX.kill | game.js kill | heal |
| artOnDash() | 794 | 9 | RULE | rhythm, shade, ringdao, brush, artX.dash | game.js dash | – |
| artTick(dt) | 803 | 33 | RULE | the step (D) | game.js tick | – |
| artKeep(list) | 838 | 5 | RULE | in-place filter on life > 0 | artTick | – |
| artStepLater(dt) | 845 | 7 | RULE | runs due delayed calls | artTick | – |
| artRhythm(dt) | 853 | 8 | RULE | Rhythm haste | artTick | – |
| artGoldBell() | 862 | 8 | RULE+vfx | reflect damage | artTick | – |
| artDue(w,dt) | 873 | 6 | RULE | cooldown tick; clamps w.t to 0 and returns true when ready | kits | – |
| artAny(x,y,r) | 879 | 8 | RULE | any living foe in range | kits | – |
| artLineHas(ang,len,width) | 887 | 5 | RULE | any foe in the line from p | spear | – |
| artVolley(from,a,count,gap,o) | 893 | 6 | RULE | fan of shots (offsets 0, +g, −g, +2g…) | kits | – |
| artStep(lv,steps) | 899 | 1 | RULE | steps[lv] (undefined past the end) | kits | – |
| artKits.* / artUnions.* | 901–1124 / 1407–1562 | – | RULE | **weapon-kits reader** | artTick | – |
| artPetalHit(s,e) | 1127 | 9 | RULE | Mei Lan ★3 slow 1.5; on the way back, bursts of 76·area for .65 dmg | fan, parasol, waltz | – |
| artWaveGrow, artWavePush, artWaveEcho | 1137–1146 | 8 | RULE | guqin wave grow / knock 30 / echo | guqin | knock |
| artQinRings(x,y,dmg), artQinRing | 1148–1159 | 12 | RULE | 4 rings at artLater(i·.1), R = (60+60i)·area, band 60·area, cooldown .5, slow 1.5 | guqin | – |
| artInkDot(x,y,lv,awake,heavy) | 1162 | 12 | RULE | brush ink zone and tip damage | brush, artFinalStroke | – |
| artInkTip(e), artInkBurst(z), artInkFlick, artInkHit | 1175–1193 | 19 | RULE | brush helpers | brush | – |
| artFinalStroke() | 1195 | 5 | RULE | 9 heavy dots along p.dx/dy·140 | artOnDash | – |
| artRingDmg, artRingRoar, artRoarHit, artRingDash | 1201–1225 | 25 | RULE | Nine-Ring helpers | ringdao, artOnDash | heal, knock |
| artSweep(reach,dmg,stun,push,look) | 1226 | 8 | RULE+vfx | staff sweep; staffHeal heal(1) | staff | – |
| artDaggers, artRicochet | 1234–1245 | 12 | RULE | dagger fan (gap .14, v 680, r 10); ricochet within 260, life .45, pierce++ | daggers, shade | – |
| artShadeFollow, artShadeEcho, artDaggerDmg, artShadeVolley | 1247–1274 | 28 | RULE | clones | shade, eclipse, artOnDash | – |
| artSpiritSwords(w,dt,n,dmg,cd,range,src) | 1276 | 25 | RULE | orbiting and lunging swords | spirit, myriad | – |
| artLash(ang,reach,half,dmg,aurora) | 1301 | 12 | RULE | ribbon arc | ribbon, vermilion? | knock |
| artStomp(x,y,r,dmg,stun,push,src,look) | 1313 | 4 | RULE | stomp | quake, pillar | knock |
| artPullQi(r) | 1318 | 4 | RULE | sets o.pull on qi drops within a box of r | bell | game drops |
| artBladeRing(w,dt,n,r,speed,dmg,src,key='spin') | 1323 | 7 | RULE | orbiting blades, radius 14, cooldown .35 | knives, tempest | – |
| artGourdLand(s) | 1330 | 7 | RULE | splash 60·area plus pool zone | gourd lob | – |
| artSpreadFire(e,kind) | 1338 | 6 | RULE | fire on death of a burning foe | artOnKill | – |
| artSpearAim, artThrust | 1346–1364 | 19 | RULE | spear aim and thrust | spear, halberd | knock |
| artTalismanBoom(s) | 1365 | 5 | RULE | blast plus optional sigil zone | talisman | – |
| artHammers(w,dt,n,R,speed,head,dmg,push,src,fling) | 1372 | 29 | RULE | hammers | hammer, tempest | knock |
| artHeroD() | 1406 | 1 | RULE | p.damage ×1.25 at ★5 | unions | – |
| artWildBoom, artWildLeap | 1563–1579 | 17 | RULE | wildfire | wildfire | – |
| artMyriadSteer(s,dt) | 1582 | 16 | RULE | myriad steer | myriad | – |
| artFeatherHit(s,e) | 1598 | 8 | RULE | vermilion feathers | vermilion | – |
| artVisible … artDrawOver (artDisc, artRing, artGlow, artJagged, artBlade, artStreak, artPetals, artDrawLob, artPool, artInk, artTongues, artLashArc, artQuakeRing, artSpearLine, artBolt, artDrawSwordSpirits, artDrawHammers, artDrawBladeRing, artDrawBird, artDrawClone, artDrawHeld, artDrawAuras, artDrawStatus, artDrawFx, artDrawUnder, artDrawOver) | 1607–2113 | 508 | VIEW | canvas drawing. Look keys: shots blade, heaven, petal, bloom, dagger, lotus, shadow, umbra, knife, steel, talisman, sunseal, bluefire, dragon, myriad, wave, inkdot, crescent, feather, needle, shuttle, thorn. Zones wine, dragonfire, samadhi, embers, scorch, petals, ink, inkheavy, inkfire, sigil, parasol, loopfire, inksea. Fx (48) bell … ramhit. | game.js draw | canvas c, W, H, time |

hud.js functions that hold RULES of the deal: hudChoices, hudDeal (artChoices(3), or [hudRest] when the hand is empty), hudReroll (p.rerolls--, a new deal), hudBanish (artBanish, p.banishes--, a full new deal, takes the first card whose kind+id is not already held, spliced in at the same index), hudPick (apply → hudEmit 'picked' → resume), hudCanBanish (weapon, passive and inscription only). hudRest is a no-op 'Steady Breath' card.

## D. ORDER

**Run start** (game.js start, read):
1. buildHero, runTuneReset, gameEmit('prestart'), then p gets inv, charges, ward:p.wardCd>0, wardT…
2. artInit(p): artRun = artFresh().
3. The signature weapon is the first in Object.values(arts) with signature && hero === p.hero. Its level is min(max, max(1, sigStart||1)).
4. passives, inscriptions, awake and fused are set to {}. ws[sig] = {t:0, n:0}, then markSeen(sig).
5. For each id of startWith (['bell'] at rank ≥ 5): artGrant(id), which runs artPassiveFx, ws, markSeen and artCheckAwaken.
6. artCheckAwaken().
7. artX.init handlers: ax2Init, then ax4Init.
8. p.startLevel times runLevelUp(): p.level++, goal += 5, heal(5), a choice is queued, emit levelup. **No hand is dealt yet.**
9. 6 bandits spawn, state = 'running'.

**Each game tick** (only while state === 'running'; 'paused' and 'choosing' return at once, so no time passes and none of this runs): time += dt; director; events; player; foes move; solids; hazards; **artTick(dt)**; runKeep(foes); boss and death checks; collect; age fx; level-up; **runNextChoice()** (this is where artChoices is called and draws its random numbers); emit tick.

**artTick(dt):**
1. Return if there is no artRun, p or p.weapons.
2. artRun.volts = 6.
3. artRhythm(dt), only if rhythm: flow = clamp(flow ± …); p.haste += bonus − flowHaste.
4. artX.tick handlers: ax2Step, then ax4Tick.
5. For each id in Object.keys(p.weapons) (insertion order, keys taken once): skip if there is no kit; make ws if missing; t0 = w.t; run artKits[id](w, lv, dt, awake). If w.t > t0 or w.fire: fire = false, then emit 'fire'(id).
6. For each id in Object.keys(p.fused), the same with artUnions[id](w, dt).
7. artGoldBell() if goldbell is held.
8. `for (s of artRun.shots) artStepShot(s, dt)`. JS for-of over an array also visits shots pushed during this loop.
9. artKeep(shots).
10. Zones: a snapshot of the zones as they are now. It includes zones made by kits and by shots in this same tick, so those get their first tick decrement now. Each zone in the snapshot gets artStepZone. Zones made during this loop wait for the next tick.
11. artKeep(zones).
12. artStepLater(dt): every entry gets t −= dt. The due ones (t ≤ 0) are taken out first, then run in insertion order. A call queued now with t ≤ dt runs next tick. A call queued by a kit with t = 0 runs in this same tick.
13. artStepSick(dt).
14. vfx life −= dt; artKeep(vfx).

**artStepShot(s,dt):**
1. age += dt; life −= dt.
2. steer(s, dt), which runs even when life is now ≤ 0.
3. If life ≤ 0 and not a lob, return (the shot is removed by artKeep).
4. Move: x += cos(a)·v·dt; y += sin(a)·v·dt.
5. A lob calls land(s) if life ≤ 0, then returns (no contact).
6. terShot(s).
7. For e of foes in order: skip if dead, if d² ≥ (e.r + s.r)², or if already in hits. Otherwise hits.add(e).
   - If boom: boom(s, e), life = 0, return.
   - Otherwise artDeal(e, s.dmg, s.src, s.crit ? {crit: rand < min(.9, p.crit + s.crit)} : undefined); then onHit(s, e).
   - `if (s.pierce-- <= 0) {life = 0; return}`.

**artStepZone(z,dt):** life −= dt; tick −= dt. Return if tick > 0 or life ≤ 0. Then tick += every. For each foe from artEach(z.x, z.y, z.r): if artCooled(e, z.look, every·.9) → artDeal(dmg, src, artDotOpts); then, if alive, burn → artIgnite(e, burn, 2, src, spread); then, if alive, slow → e.slow = max. After the foes: onTick(z).

**artStepSick(dt):** for e of sick (a Set, insertion order; foes added during the walk are visited):
1. If dead: delete and continue.
2. Burn: burnAcc += burn·min(dt, burnT); burnT −= dt; if it ends, spread = 0 and ended |= 1.
3. Poison: psnAcc += psn·p.damage·.1·min(dt, psnT); psnT −= dt; if it ends, psn = 0, artVuln, ended |= 2.
4. Viper: vipAcc += vip·min(dt, vipT); vipT −= dt; if it ends, ended |= 4.
5. Ice: iceT −= dt; if it ends, artVuln.
6. Chill: chillT −= dt.
7. dotT = (dotT||0) − dt; if ≤ 0: dotT = .5 and artFlushDots(e, 1). A new foe therefore flushes on its first step.
8. If anything ended: artFlushDots(e, .05, ended).
9. If nothing is live: artFlushDots(e, .05), zero all the accumulators, delete from sick.

Flush order: burn (src = burnSrc or 'flame'), poison ('venom'), viper ('daggers'). All use artDotOpts, so there is no crit draw.

**Hit path** (artDeal → hit → callbacks):
1. artDeal returns 0 if e.hp ≤ 0.
2. m = 1 + .08·mark when mark is held and the foe is elite, a boss, or at hp ≥ .7·max. m ×= artXMul.
3. open = e.fx.openT > time and opts is not the identical object artDotOpts or artArcOpts.
4. artRun.mark = m. Call hit(e, n·m, opts): {src} plus opts, plus crit:true when open.
5. hit():
   - crit = opts.crit ?? (rand < min(.75, p.crit));
   - raw = n·dmgMul·(crit ? critDmg : 1)·(fx.vuln||1); dmg = max(1, round(raw·runTune.heroDmg));
   - run.dmg[src] += min(dmg, hp); hp −= dmg; e.hit = .11; damage number unless quiet;
   - if proc !== false: artOnHit(e, tune === 1 ? dmg : max(1, round(raw)), crit, src), then the Dragon tassel;
   - gameEmit('hit') → artX.struck (ax3Struck), plus other listeners;
   - kill() if hp ≤ 0.
6. artRun.mark is restored.

**artOnHit:**
1. base = dmg / (max(.1, dmgMul)·(vuln||1)·(mark||1)).
2. artInscribe in this order:
   - flame → artIgnite(base·k, dur, 'flame');
   - frost (if artAfflict): slow and chill; then, if not a boss and not thawing, rand < chance → freeze;
   - venom (if artAfflict);
   - gale (cooldown .35) → knock;
   - volt (if volts > 0 and rand < chance) → volts--, artChain(e, lv+1, base·k, 'volt', default colour, artArcOpts).
3. Viper: a crit by hero 3 at ★3 → vip = .3·base, vipT = 2.
4. ringCrit when a crit's src is ringdao, gallop or gate.
5. artX.hit (empty today).

**kill() → artOnKill:**
1. Ghost Step: on a crit, p.cool −= .3.
2. Lotus: rand < .05·lv → heal(2).
3. If the foe was burning with spread → artSpreadFire.
4. artX.kill (ax1Kill).

This happens after jade and drops and before the ember gear (rand) and gameEmit('kill').

**Dash** (input event, outside the tick, read): dash() → charges and i-frames → artOnDash:
1. rhythm: flow = 1;
2. shade volley;
3. artRingDash if ringdao is held;
4. artFinalStroke if hero 5 at ★3 holds the brush;
5. artX.dash: ax0NeedleDash, ax2Dash, ax3Dash, ax4Dash.

Then the cloud gear, then gameEmit('dash').

**Card deal** (inside tick at runNextChoice; also on reroll or banish while choosing):
1. artChoices(n = 3): n = max(1, floor(n) || 1). If there is no run, return n boons.
2. Union cards first: fusions in array order that are forgeable, unlocked, not banned and not ward-barred, cut to the first n.
3. The pool is Object.keys(arts) filtered by artOfferable, each with its weight.
4. While the hand is short of n and the pool is not empty: r = rand·Σw (the sum taken with reduce, left to right). Walk i from 0 to len−2 and stop when (r −= w_i) < 0; the last index is taken without a test. Splice that entry out and make its card.
5. Pad with artBoons(n − out.length), the first k boons.

Pick: the card's apply() (artGrant / artForge / boon gain), then hudEmit('picked', id, kind), then resume().

**Awakening:** inside every artGrant and at artInit. Weapons are checked in key order; a weapon awakens when level ≥ artAwakenAt and its passive is held. The fusion "ready" toast happens once per run, in fusion array order.

**Run end:** arts.js does nothing on its own. game.js end puts result.build = artSummary(). gameOn('end') → artArsEnd(r) writes r.arsenalNew and account.arsenal.fresh. artRun stays alive until the next artInit.

## E. RANDOM DRAWS (Math.random)

| function (file) | decides | gameplay / cosmetic | when drawn |
|---|---|---|---|
| artChoices (arts ~466) | which card | gameplay | once per non-union card dealt (min(n − unions, pool size)); at deal, reroll and banish (a banish deals a full hand) |
| artRandomFoes (~559) | which foes | gameplay | min(n, near.length) draws, including the forced last swap |
| artStepShot (~624) | crit of a shot with s.crit | gameplay | each contact of an s.crit shot (shade/eclipse daggers, etc.) |
| artInscribe frost (~746) | freeze | gameplay | frost held, artAfflict succeeded, not a boss, not thawing |
| artInscribe volt (~754) | arc | gameplay | volt held and artRun.volts > 0 (only 6 draws per tick can pass… each failed draw still costs a draw) |
| artOnKill (~789) | lotus heal | gameplay | lotus held, each kill |
| artSweep (~1231) | vfx spin | **cosmetic, but in the shared stream** | every sweep |
| artLash (~1302) | drag direction ±1 | gameplay | every lash |
| artStomp (~1315) | vfx seed | **cosmetic, shared stream** | every stomp |
| kit bodies ~1023, 1035, 1064, 1074 (cosmetic seed), 1087, 1108, 1417 (cosmetic seed), 1430 | weapon-kits reader | mixed | – |
| game.js hit (~704) | crit | gameplay | **every artDeal whose opts has no crit field**: opts undefined, artNoProc, {src}, kit options. Not for artDotOpts or artArcOpts. |
| game.js kill (ember) and drops | – | – | game reader |
| Drawing (1606+) | none (measured grep); artJagged uses sin(time) | – | – |

## F. MATHS in RULE code

| function | which | for |
|---|---|---|
| artPull | hypot | distance |
| artAngleTo | atan2 | heading |
| artAngleDiff | % (fmod) and π | wrap |
| artInArc | hypot, atan2, **asin** | sector widening (asin is not in the planned portable set) |
| artEachInLine | cos, sin | line axis |
| artStepShot | cos, sin | movement each step |
| artHoming, artReturning | atan2 (via artAngleTo) | steer |
| artLob | atan2, hypot | aim and speed |
| artEach | sqrt | distance passed to fn |
| artSpiritSwords | cos, sin, hypot, atan2 | orbit and lunge |
| artBladeRing, artHammers | cos, sin, hypot | orbit |
| artSpearAim | atan2, hypot | aim |
| artLash | cos, sin, atan2 | drag |
| artRingDash | atan2(p.dy, p.dx) | line |
| artMyriadSteer, artWildLeap | cos, sin / – | steer |
| shield fx | Math.round(x·10)/10 | ward cooldown |
| game.js knock (called by everything) | hypot | push direction |
| game.js hit | Math.round | damage |

## G. TRANSLATION TRAPS

| function | trap |
|---|---|
| artTick, artCheckAwaken, artSummary | The order of Object.keys(p.weapons / p.fused / p.passives) is pick order. artForge deletes keys. A Godot Dictionary keeps insertion order too, but the order of ws creation and deletion must be the same. |
| artChoices | The pool order is the key order of `arts`, including the artsx additions in load order (list in B). Σw is summed left to right. The last index is taken without a test. |
| artStepSick | Walks a **Set of foe objects**: deletes while walking (allowed), and adds while walking (visited in the same pass, e.g. a DoT kill → kill hooks or a 'hit' listener afflicting another foe). Needs stable foe ids, not packed-array slots that runKeep compacts. Dead foes stay in sick until its next pass. |
| artStepShot, artChain, artRicochet, artMyriadSteer, artSpiritSwords | `s.hits`, `struck`, `claim` and `b.hits` are Sets of objects. s.hits also holds terrain breakables (terShot), so foe and breakable ids must not collide. |
| artTick shots loop | for-of over an array visits shots pushed during the walk; artKeep compacts afterwards. |
| artTick zones | Snapshot semantics (B/D). artZone may splice the live list at the cap while kits run. |
| artStepLater | Due entries are taken out before any runs; new entries wait. Entries hold **closures**: artQinRings captures (x, y, R, dmg) by value; artShadeEcho captures w and checks p.weapons.shade again when it runs; kit closures (weapon-kits) may hold foe references that die before they run. Needs a typed record per kind. |
| shots and zones | steer, onHit, boom, land and onTick are function references stored in state; they need enum dispatch in the port. Card apply() is a closure too. |
| artDeal | `opts !== artDotOpts && opts !== artArcOpts` is an **identity** compare; any other option object (even {proc:false, crit:false}) gets the exposed auto-crit. Object.assign({src}, opts): opts.src would win over src. |
| game.js hit | `opts.crit ?? random` means crit:false skips the draw, while crit:undefined or a missing field draws. |
| artShoot | `s.r||10` (r:0 becomes 10); `s.pierce||0`; returns null at the cap and callers may use the result. |
| artZone | `z.tick||.1`: tick:0 cannot mean "at once". |
| artPassiveFx.shield | `p.wardCd||99`. |
| artOnHit | `e.fx.vuln||1`, `artRun.mark||1`. |
| artFlushDots | `fx.burnSrc||'flame'`. |
| artInit | `hero.sigStart||1`. |
| artDaggerDmg | `lv||1`. |
| artStepSick | `(fx.dotT||0)-dt`. |
| artStep | steps[lv] past the end is undefined, so the damage becomes NaN. |
| artNearest | returns undefined when nothing is found; callers test it. |
| artTune | returns undefined for an unknown key. |
| artShadeVolley | `2+(lv>=3)+p.count`: a boolean in arithmetic. |
| artStepSick, artFlushDots | `ended|=1/2/4`, `which&1`: bit flags. Whole numbers, safe. |
| artStepShot | `s.pierce--<=0` is a post-decrement; pierce may be Infinity. |
| artSpearAim | bestD = Infinity; returns null when nothing is found. |
| artAngleDiff | JS `%` on floats keeps the sign of the dividend: use fmod, not posmod (and not the int `%`). |
| artRandomFoes | `Math.floor(rand*(len-i))` gives an integer index. |
| artRhythm | p.haste is changed by **incremental deltas**, so float drift must be reproduced exactly (the same op order). terrain.js does heroDmg ×1.25 then ÷1.25, the same kind of trap. |
| all timers | `time` is a sum of dt; per-foe cooldowns are absolute stamps (cds[key] > time); `l.t -= dt` and `z.tick -= dt` accumulate. Use the same 64-bit float ops in the same order. |
| artXRun, artXMul | try/catch that drops a failing handler for good: do not port, but note the behaviour. |
| artDeal | try/finally save and restore of artRun.mark across nested hits (the volt chain calls artDeal inside hit). |
| artArsenal | Array.prototype.sort is stable; the keys include .5 for unions; ties keep definition order. |
| cosmetic draws | artSweep, artStomp and kit vfx seeds use the **same** Math.random stream. Either the port draws them from the rule stream in the same places, or both games move them to a second stream. |

## H. OUTSIDE WORLD (from RULE code)

| function | what | becomes in the port |
|---|---|---|
| artArsKeep | localStorage.getItem(saveKey) to tell a pre-wave-8 save | a migration step with a "had a save" context flag |
| artInit, artGrant, artForge, artCheckAwaken | markSeen writes account.seen during the fight | event 'seen'(id); account action at bank time |
| artForge | announce, burst(p, 280, color), artEmit('union') | events union_forged(id) |
| artCheckAwaken | announce, burst(p, 220), artEmit('awaken'), toast('Union ready') | events awaken(id), union_ready(id) |
| artTick | artEmit('fire', id) (sound.js listens) | event fire(id) |
| artVfx (67 call sites, counted with grep including the definition) | pushes visuals into run state | event vfx{look, …}; cosmetic random stays a decision (E) |
| artXRun | console.error | drop |
| artOfferable, artRecipes | learned(id) reads account.pages | context: learned manuals |
| artUnlocked | account.heroes, account.arsenal | context: account snapshot |
| artWardBarred | vowDegree('breath') | run context |
| artTag | heroes[].name | view |
| artPullQi | writes o.pull on game drops | fight-internal (drops array) |
| artBoons | run.jade, run.loot.stones, heal | fight state |
| artBlast, artStepShot | terStrike, terShot (terrain.js rules) | fight-internal call |
| hud.js hudDeal, hudReroll, hudBanish, hudPick | deal, reroll, banish and apply live in the DOM layer | commands pick(i), reroll, banish(i) applied between steps |
| game.js dash (keydown handler) | artOnDash runs outside tick() | command dash, applied at a fixed point in the step |
| window 'load' | binds gameOn listeners, rebuilds manualIds | explicit init |
| drawing | c (canvas), W, H, time | view/ |

## I. LINKS

| name | dir | when |
|---|---|---|
| gameEmit 'fire'(id) | out | per weapon or union per tick when it fired |
| gameEmit 'union'(fid) | out | artForge |
| gameEmit 'awaken'(id) | out | artCheckAwaken |
| gameOn 'hit' → artX.struck(e, dmg, crit, src) | in | inside hit(), after artOnHit, before kill |
| gameOn 'ward' → artX.ward | in | hurt() blocked by the ward |
| gameOn 'hurt' → artX.hurt(n) | in | hurt() (empty today) |
| gameOn 'end' → artArsEnd(r) | in | run end |
| artX.init | ext | ax2Init, ax4Init; at artInit |
| artX.tick(dt) | ext | ax2Step, ax4Tick; artTick step 4 |
| artX.dash | ext | ax0NeedleDash, ax2Dash, ax3Dash, ax4Dash; artOnDash last |
| artX.hit(e, dmg, crit, src, base) | ext | empty; artOnHit last |
| artX.kill(e, crit, src) | ext | ax1Kill; artOnKill last |
| artX.mul(e, src) → factor | ext | ax3Mul; artDeal |
| artX.held, artX.auras | ext VIEW | 5 and 4 drawing handlers |
| hudEmit 'picked', 'reroll', 'banish' | out (hud) | card actions |
| called by game.js | in | artInit (start), artTick (tick), artOnHit (hit), artOnKill (kill), artOnDash (dash), artSummary (end), artDrawUnder/Over |
| called by hud.js | in | artChoices, artBanish, artSummary, fusions, arts, artArsName |
| called by hall.js | in | artArsenal, artUnlocksBetween, artArsFresh, artUnlocked, artUnlockText, artArsUnion, manualIds |
| called by sound.js | in | artSnd, arts, fusions |
| game.js globals read | in | p, foes, time, run, drops, runTune, hit, knock, heal, burst |
| other globals read | in | account, saveKey, heroes, learned, markSeen, metaExt (meta.js); vowDegree (vows.js); terStrike, terShot (terrain.js); announce, toast (hud.js) |
| written outside | out | p.* (B), e.slow, e.stun, e.fx, knock velocity, drops[].pull, run.jade, run.loot.stones, account.arsenal, account.seen |

## J. NUMBERS IN CODE

Count by group (read, approximate): passive effects about 25; deck about 10; primitives about 15; statuses and inscriptions about 35; hooks about 10; shared kit helpers about 90 (these overlap with weapon-kits). Full list for the engine:

| where | numbers |
|---|---|
| artCaps | shots 240, zones 34, vfx 200, later 160, sick 260 |
| artShoot | default r 10; gale +.15 per level on speed (not lobs) and on r |
| artReturning | home radius: box of 20 in |dx| and |dy| |
| artHoming | re-acquire range 420 |
| artZone / artStepZone | default first tick .1; same-look per-foe cooldown every·.9; zone burn duration 2 |
| artSpreadFire | skip if zones.length > 34−8. Wildfire: dmg p.damage·.45, r 50·area, src wildfire, look samadhi. Otherwise .3, 42·area, gourd, dragonfire. Life 1.6, every .5, burn dmg·.5 |
| artChain | jump range 180, vfx life .2, colour #f4e06a |
| flame | dps factor [0, .3, .45, .6]·base; duration 2, or 3 at level 3 |
| frost | slow and chill 1+.5·lv seconds; freeze chance [0, .04, .07, .1]; stun 1; iceT 1; thaw 3 s; no freeze on bosses |
| venom | stack cap [0, 5, 8, 12], +1 per hit; psnT 3; dps psn·p.damage·.1; vuln .02 per stack (.03 at level 3) |
| ice vuln | +.2 at frost level 3; vuln = (1+venom)·(1+ice) |
| gale | cooldown .35; knock 30+25·lv from the hero |
| volt | chance [0, .1, .15, .2]; jumps lv+1; dmg .5·base (.7 at level 3); 6 arcs per tick |
| DoT | flush every .5 with min 1; tail min .05 |
| Viper Venom | hero 3, ★3, crit: vip .3·base for 2 s |
| artOnKill | Ghost Step −.3 cool; lotus .05·lv chance to heal 2 |
| artDeal | Mark +.08·lv; health threshold .7; xMul accepted in (0, 1000) |
| artOnHit | base divisor floor .1 on dmgMul |
| artBase / artHeroD | ×1.25 at ★5 (artBase also needs an awakened signature) |
| game.js hit | crit cap .75 (shots with s.crit: cap .9); e.hit .11 |
| artRhythm | builds over 1.5 s, fades over 1 s; .06·lv |
| artGoldBell | radius 22; dmg p.damage·(.6+.3·lv); cooldown .5; vfx life .3 |
| artPassiveFx | fang +2 damage; thunder +.1 haste; rain +1 count; dew +20 max, heal 45; mist +55 pickup; giant +.1 area; swift +10 speed, dashCd = min(cd, max(.4, cd·.93)); scholar +.08 xpMul; seal +.08 haste; iron +5 armor; eye +.05 crit, +.15 critDmg; shield wardCd = round(min(17−2lv, (wardCd or 99)·.85)·10)/10, wardT clamped; thread odd levels pierce+1, even levels dmgMul ×1.08; goldbell +4 armor; lotus, rhythm, mark, calm, inkstone, banner: no-op |
| artWeight | owned 3; new inscription 1.2; new hero-exclusive 1.6; else 1; +3 passive awaiting; +1.5 owned or +1 new weapon whose awakener is held; +1.5 owned union part with the other part held |
| artChoices | default n 3 |
| boons | ginseng heal 30; pouch +5 jade; stone +1 |
| artAwakenAt | −1 for your own signature at ★5 |
| arsenal | keep and fresh lists capped at 64 |
| artInArc | asin(min(1, e.r/d)) widening |
| artVolley | offsets ceil(i/2)·(±)·gap |
| shared helpers (overlap with weapon-kits) | petal burst 76·area ×.65, slow 1.5; feather burst 80·area ×.6, ignite p.damage·.3 for 2; wave knock 30; qin rings (60+60i)·area, band 60·area, .1 s apart, cooldown .5, slow 1.5, vfx 240·area; ink dot r 28·area ×1.25 (lv≥3) ×1.2 (inkWide) ×(1+.08·count) ×1.3 (heavy); dmg brush·2.1·[0,1,1.2,1.2,1.4,1.4] ×3 heavy; fuse .3 heavy, else .4; life .9 / 1.6 (lv≥4) / 1.1; every .35/(haste·1.15 at lv5); tip .5·dmg in .8r, cooldown .5; burn .5·base; slow .8; flick every 4th, range 320, 1.6·base; flick v 520, life .7, r 9, gap .18, pierce 1; final stroke 9 dots over 140, heavy .2; ring dmg (2.6·base + 4·count)·steps; roar R reach·1.4 (×1.3 ringRoar), dmg ×2.5, heal 2 per foe up to 14 (hero 6 ★3), stun .6, knock 40; ring dash ×1.2, length 150, width 28, cooldown .3, rings max 9; sweep stun .8, heal 1, vfx .4 / .28; daggers gap .14, v 680, r 10; ricochet range 260, life .45; clone follow 58 behind, side 38, lerp dt·6; shade echo .12; dagger dmg .6·base·steps; clone dmg [0, .5, .6, .6, .75, .75], crit +.15 (lv5) +.25 (awake), count 2+(lv≥3)+count, range 400, life .55, flash .15; spirit swords spin 2.4/s, orbit 72·area, touch r 14 ×.3 cooldown .5, lunge 950 / return 800, hit r 18, cd/(haste·(1+.5(n−1))), overshoot 70; lash drag 10, force 70, vfx .32; stomp vfx .4 / .6; pull-qi box r; blade ring r 14, cooldown .35; gourd splash 60·area, pool every .5, burn .6·dmg; spear width 44, cone .87 rad, knock 120, vfx .24; talisman sigil r ·.9, life 2.5, every .5, ·.2 dmg; hammers move 760, cooldown .5, fling range 330·area, min .8R, overshoot 30; wildfire boom ignite .5·dmg 2.5 s, pool 115·area, life 3, every .4, ·.44 dmg, burn .4; leap once per 1 s, range 220, r ·.8, life 2, gen ≤ 1; myriad spiral 1.6 rad/s for .35 s, range 380, turn 10 |

## K. PROPOSED GDSCRIPT MODULES

| file | holds | ~lines | depends on |
|---|---|---|---|
| core/arts/art_defs.gd (+ JSON) | arts, fusions, boons, passive-effect table, inscription tables, caps, key order | 150 + data | – |
| core/arts/art_run.gd | ArtRun: banned, consumed, told, ws (Dictionary of typed records), volts, flow, flowHaste, mark, ringCrit, roared, extension slots | 80 | defs |
| core/arts/art_query.gd | each, nearest, random_foes, angle_to, angle_diff, in_arc, each_in_line, any, line_has, cooled (per-foe cooldown by foe id + key) | 160 | fight foes (stable ids), portable maths (incl. asin, hypot), rng |
| core/arts/art_shots.gd | packed arrays (64-bit) per field; steer, on_hit, boom and land as enum ids; hits as per-shot id sets; shoot, step, keep, returning, homing, lob, volley | 280 | query, damage, terrain |
| core/arts/art_zones.gd | zone arrays, cap eviction, snapshot step, on_tick enum | 140 | query, status, damage |
| core/arts/art_later.gd | delayed-call queue of typed records {t, kind, args} | 90 | kits |
| core/arts/art_status.gd | per-foe status fields (packed by foe id), sick list in insertion order, ignite, vuln, step, flush | 220 | damage |
| core/arts/art_damage.gd | deal (mark, mul hooks, exposed), inscribe, chain, on_hit, on_kill, on_dash, gold bell, rhythm | 220 | fight hit/kill/knock |
| core/arts/art_engine.gd | init, tick order, hook lists, grant, forge, check_awaken, passive effects, the 'fire' event | 200 | all of the above |
| core/arts/art_deck.gd | weights, choices, cards; reroll, banish and pick commands (moved out of hud.js) | 170 | engine, account context |
| core/account/arsenal.gd | unlock rules, keep/fresh, the end-of-run unlock action, migration | 130 | account |
| core/arts/kit_helpers.gd | the shared helpers in C (with weapon-kits) | 350 | query, shots, zones |
| view/arts/* | stand-ins for 22 shot looks, 13 zone looks, 48 fx looks, held weapons, auras, status markers | – | events |

**Port order:**
1. defs + art_query. Check with unit tests on numbers dumped from Node (nearest, in_arc, each_in_line, angle_diff with negatives, random_foes with a fixed stream).
2. art_damage deal plus the hit contract (with fight). Unit test: mark, exposed, crit-draw count per opts kind.
3. art_status. Unit test: burn, poison and viper totals, flush timing, cap 260 against a Node trace.
4. shots, zones, later. Same-seed hash using the signature weapon only (sword hero) against JS.
5. engine artTick + passives + grant/forge/awaken. Hash with startWith bell and scripted grants.
6. deck + pick/reroll/banish commands. Deterministic hand dump compared with JS for 1000 seeds.
7. arsenal account actions. Same save + actions → same save.
8. All kits (weapon-kits) → full hash per hero, then accept.cjs stats.
9. View stand-ins, checked by eye.

## L. ODDITIES (copy them, do not fix)

- artOnHit's `base` divides out dmgMul, vuln and the Mark but **not the crit multiplier**, and it starts from the rounded damage. Inscriptions and Viper Venom are therefore stronger on crits, which the comment says should not happen.
- Bosses lose `slow` twice per step (game.js runMoveFoes `e.slow-=dt` on both lines), so slows on bosses last half as long.
- `z.tick||.1`: a zone cannot ask for an immediate first strike.
- A banished fusion is filtered in artChoices, but hud cannot banish fusion cards, so that check is dead.
- Unions fill the hand first (`slice(0,n)`): 3 ready unions crowd out every art.
- artRandomFoes draws a random number even for the last, forced swap.
- artStepShot calls steer on the step the shot dies.
- artSpreadFire skips when zones > 26, a cap separate from artCaps.
- A kit option object that is equal to artDotOpts in content but not identical gets the exposed auto-crit.
- runTune.heroDmg is written only by the terrain.js steel shrine (×1.25, then ÷1.25), measured with grep. Vows and ascent never touch it.
- artArsKeep decides migration from the existence of a localStorage key.
- artArsKeep also runs once at file load (when metaExt exists).
- artWardArts lists 'gate', which is a fusion (it works only through the fusion filter).
- Not ported: artXBad/try-catch and artUnlockAll (debug), plus the scratch arrays artDueNow and artZoneNow.
- No-op passive effects: lotus, rhythm, mark, calm, inkstone, banner. The effect lives elsewhere.
- artBoons when there is no run (a harness path).

## M. NOT READ / NOT CHECKED

- Kit bodies (arts ~901–1124, ~1407–1562) and the drawing look bodies (~1646–1992). Look keys only, measured with Node.
- artsx0–4 bodies, apart from their registration lines.
- All r3*.js files, apart from grep counts of the artRun fields they read.
- game.js: runKeep, runFx, runNumber, runMoveFoes beyond the slow and stun lines; whether `foes` can grow during artStepShot's foe loop.
- meta.js: metaExt, learned, and the talents that set p.flags.
- sound.js listener order relative to the artX.struck 'hit' listener.
- No JS was run against a fight. The semantics claims (for-of over arrays and Sets that change during the walk, % sign, Math.round) are from the language specification, not measured.
- The call counts of primitives (artVfx 67, artDeal 40, artShoot 24, artLater 20, etc.) are grep counts over arts.js and artsx*.js, definitions included.

Scratch scripts (measured probes): C:/Users/Daniel Tian/AppData/Local/Temp/mistcheck/r3/w8/port/inv/weapon-engine/probe.cjs and looks.cjs.