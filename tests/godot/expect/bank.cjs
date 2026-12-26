'use strict'
// Node side of the suite "bank": the account's named actions (godot/account/account_actions.gd) and the banking of
// a run (godot/account/run_bank.gd) against the JavaScript game's own functions, fed the same random values.
//   prepare(genDir)  loads the JavaScript game (tests/godot/ref/account_ref.cjs plus game.js's jadeReward, runBank and
//                    runTrack), replaces Math.random with the port's stream (mulberry32, the seed of each case), and
//                    plays a list of actions on save fixtures. It writes in/<case>.json (the save), cases.json (each
//                    case's seed, day and steps), want/<case>.json (per step: done or refused, how many times the
//                    game wrote the save, random draws so far, and a few numbers; then the account's text at the
//                    end) and daily.json (the bounties dealt for a few days).
//                    It also writes import.json: save files (format 1) and save codes (W0, W1) with what saves.js's
//                    savCheck (and savUncode, done here with Node's zlib) makes of each, for godot/account/save_import.gd.
//   verify(genDir)   compares Godot's got/<case>.json with want/ and names the first step that differs.
// The steps are chosen here from the JavaScript account as it goes (an item that is in the bag, a point of the chart
// that is open), with a generator of their own, so most actions happen and some are refused.
// The hall's actions that are page code in the JavaScript game (hallAscend, hallHeroArts, the lock, open and
// "seen all" buttons, the bulk salvage, the refund notice) are written out below as hall.js does them; keep them equal.
const fs = require('fs'), path = require('path')
const ROOT = path.resolve(__dirname, '..', '..', '..')
const FIX = path.join(ROOT, 'tests', 'saves', 'fix')
const STEPS = 40
const DAYS = ['2026-12-17', '2026-1-5', '2027-2-28', '2026-12-20', '2028-2-29', '1999-12-31']

// The plain fixtures (the gold-vm copies and the newer saves aside); the rich and famous variants add resources (and
// Renown past ranks and Echoes) to a few so that ascents, enhances, claims and rank gifts happen.
const PLAIN = ['empty', 'now', 'old-v1', 'old-v2', 'old-v3final', 'old-v3pre', 'old-v4pre', 'old-v5pre',
  'old-v5pre-play', 'v1-distinct', 'gold-now', 'gold-old-v1', 'gold-old-v5pre']
const RICH = ['empty', 'now', 'old-v5pre-play', 'v1-distinct']
// The prestige cases: whole base branches owned (every one but Sect, or those in own), Jade for a layer or two (or one Jade short of
// the first point), and one near the last layer counted (ChartPrestige.max_layers).
const PRESTIGE = [
  { fixture: 'empty', jade: 1.2e6, prestige: null },
  { fixture: 'now', jade: 6e5, prestige: { body: { done: 1, cur: ['body_p1'] } }, respecAt: 30 },
  { fixture: 'empty', jade: 13999, prestige: null },
  { fixture: 'old-v5pre-play', jade: 2.2e6, prestige: null, own: ['body'] },
  { fixture: 'v1-distinct', jade: 4.4e15, prestige: { blade: { done: 35, cur: [] }, fortune: { done: 3, cur: [] } }, respecAt: 38 },
]

function mulberry(seed) {
  let s = seed >>> 0
  const f = () => {
    f.draws++
    s = (s + 0x6D2B79F5) >>> 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  f.draws = 0
  return f
}

const HARNESS = `
var __writes=0,__day='',__rng=null,run=null,p=null,kills=0,time=0,stage=0,peril=0
save=function(){__writes++;return true}
today=function(){return __day}
runBossLoot=function(){};runSweepField=function(){};gameEmit=function(){}
hallSay=function(){};hallRefresh=function(){};vowDialog=function(){}
Math.random=function(){return __rng()}
// The listeners one file bound (tests/godot/ref/account_ref.cjs keeps them with their file).
function __emit(name,file,...a){for(const l of __on)if(l.name===name&&l.file==='src/fight/'+file+'.js')l.fn(...a)}
// hall.js hallHeroArts: the New marks of hero i's open arts are shown once and cleared.
function __arsSeen(i){
 const rows=artArsenal(i)
 const fresh=account.arsenal&&Array.isArray(account.arsenal.fresh)?account.arsenal.fresh:[]
 const mine=fresh.filter(id=>rows.some(r=>r.def.id===id&&r.open))
 if(mine.length){account.arsenal.fresh=fresh.filter(id=>!mine.includes(id));save()}
}
// game.js end() for a run summary, with the fight's loot made real first (during the run in the game) and the
// 'end' listeners of ranks.js, vows.js, saves.js and arts.js in their order. The Vows' 'prestart' and 'bossdown'
// and the Ascent's 'prestart' and 'bank' are their own listeners; the climb (s.asc) is set as ascent.js leaves it:
// the trial sealed as the master fell (s.sealed), its reward taken at the summit (ascGo) and each floor cleared
// paid into the purse as ascFloorClear pays it.
function __bank(s){
 chosen=s.hero;stage=s.stage;peril=s.peril
 p=buildHero(chosen)
 runTuneReset()
 // The ranks' 'prestart' as the port has it (account_ref.cjs: the chart's run stats raise the tunes); Sect Elder's
 // +10% Jade is the chart's runJade there, so a run's elder is always false.
 __portPrestart()
 run={jade:s.jade-(s.won?40:0),elites:s.elites,events:s.events,elder:false,
  loot:{items:[],shards:heroes.map(()=>0),pages:{},stones:s.stones},bossAt:600}
 kills=s.kills;time=s.time
 __emit('prestart','vows')
 __emit('prestart','ascent')
 if(s.won)__emit('bossdown','vows',{boss:true})
 p.level=s.level;p.awake={};p.fused={}
 for(let k=0;k<s.awakens;k++)p.awake['a'+k]=1
 for(let k=0;k<s.unions;k++)p.fused['u'+k]=true
 for(const id of s.seen)markSeen(id)
 // A ground page with nothing left to learn is 5 Jade at once, so one found before the master fell (s.sealed.loot_n
 // entries) is in the sealed trial's Jade; the trial is sealed and the summit's reward taken after the loot is made.
 let preJ=0
 s.loot.forEach((e,k)=>{
  if(e.type==='merit')return
  else if(e.type==='shard'){const who=e.own?chosen:randomShardHero();run.loot.shards[who]+=e.n}
  else{const id=nextPage(run.loot.pages);if(id)run.loot.pages[id]=(run.loot.pages[id]||0)+1;else if(e.ground){run.jade+=5;if(s.sealed&&k<(s.sealed.loot_n||0))preJ+=5}}
 })
 // The run's gear, rolled once from its merit at the end (RunBank.merit; account_ref.cjs portGear).
 const m=__merit(s)
 for(let k=0;k<m.items;k++)run.loot.items.push(__makeItem(m.tier,m.level))
 if(s.sealed){
  run.sealed={...s.sealed}
  run.sealed.jade+=preJ
  if(s.asc){
   const t=ascTrial()
   Object.assign(ascS,{run,phase:'rest',on:true,J0:t.jade,F0:t.fame,X0:t.xp,n:s.asc.at,cleared:s.asc.cleared,
    descended:!!s.asc.descended})
   run.sealed.reward=t.jade
   for(const [n,bj,bf] of s.asc.pay){
    const sh=ascShare(n),P=ascS.purse
    P.jade+=ascS.J0*(sh+bj);P.fame+=ascS.F0*(sh+bf);P.xp+=ascS.X0*sh
   }
  }
 }
 const r={won:!!s.won,hero:chosen,stage,peril,time,kills,elites:run.elites,events:run.events,
  jade:0,fame:0,stones:0,xp:0,levelBefore:0,levelAfter:0,capped:false,shards:[],pages:{},learned:[],
  items:[],salvaged:[],salvageStones:0,perilUnlocked:false,rankUp:false,trialsOpened:[],merit:m,dmg:{},build:null,fell:false}
 runBank(!!s.won,r)
 __emit('bank','ascent',r,!!s.won)
 const notes=rankSettle(chosen)
 r.ranks=notes
 if(notes.length)save()
 __emit('end','vows',r)
 __portSealed=false  // the ranks' 'end' as the port has it (account_ref.cjs __portEnd): the chart counts again
 if(account.sav)account.sav.play+=Math.round(time||0)
 artArsEnd(r)
 save()
 return {jade:r.jade,fame:r.fame,xp:r.xp,stones:r.stones}
}
function __act(a){
 const it=()=>itemById(a[1])
 switch(a[0]){
  case 'ascend':{
   const h=account.heroes[a[1]],before=h&&{level:h.level,stars:h.stars}
   if(!ascend(a[1]))return false
   const got=artUnlocksBetween(a[1],before,account.heroes[a[1]])
   if(got.length){artArsFresh(got.map(d=>d.id));save()}
   return true}
  case 'recruit':return recruit(a[1])
  case 'enhance':return __slotEnhance(a[1])
  case 'salvage':{const x=it();return !!(x&&salvage(x))}
  case 'equip':{const x=it();if(!x)return false;equip(x);return true}
  case 'lock':{const x=it();if(!x)return false;x.locked=!x.locked;save();return true}
  case 'open_item':{const x=it();if(!x)return false;if(x.fresh){x.fresh=false;save()}return true}
  case 'seen_all':for(const x of account.bag)x.fresh=false;save();return true
  case 'bulk_salvage':{
   const list=account.bag.filter(it=>!isEquipped(it)&&!it.locked&&it.rarity<=a[1])
   if(!list.length)return false
   for(const it of list)salvage(it)
   return true}
  case 'tree_buy':return treeBuy(a[1])
  case 'tree_respec':if(!treeSpent())return false;treeRespec();return true
  case 'prestige_buy':return __prestigeBuy(a[1],a[2])
  case 'daily':daily();return true
  case 'claim_bounty':{
   const snap=JSON.stringify(account),b=daily().list[a[1]]
   if(!b||claimBounty(b)==null){account=JSON.parse(snap);return false}
   return true}
  case 'claim_bonus':{
   const snap=JSON.stringify(account)
   if(!claimBonus()){account=JSON.parse(snap);return false}
   return true}
  // hall.js hallRefundNotice, with the port's notice of the ranks' stat bonuses (rankNotice) told with it.
  case 'refund_ack':if(!(account.refund>0)&&!account.rankNotice)return false;account.refund=0;if('rankNotice' in account)account.rankNotice=0;save();return true
  // The notice that gear upgrades moved to the slots (Lobby.gear_notice, AccountActions.slot_notice_ack).
  case 'slot_ack':if(!account.slotNotice)return false;account.slotNotice=0;save();return true
  // The level buy on the hero page (account_ref.cjs __levelBuy, AccountActions.level_buy) and the notice of the
  // heroes' reset (save step 5->6; AccountActions.hero_notice_ack).
  case 'level_buy':return __levelBuy(a[1])
  case 'start_pick':return __startPick(a[1],a[2])
  // The welcome to a player of the browser game (SaveClean.old_chart; AccountActions.port_notice_ack).
  case 'port_ack':if(!account.portNotice)return false;account.portNotice=0;save();return true
  case 'hero_ack':if(!account.heroNotice)return false;account.heroNotice=0;save();return true
  case 'shard_ack':if(!account.shardNotice)return false;account.shardNotice=0;save();return true
  case 'arsenal_seen':__arsSeen(a[1]);return true
  case 'rank_settle':{const n=rankSettle(a[1]);if(n.length)save();return true}
  case 'mark_seen':markSeen(a[1]);return true
  case 'track':track(a[1],a[2]);return true
  case 'day':__day=a[1];return true
  case 'bank':return __bank(a[1])
  // hall.js hallActs.vowStep and vowClear for the lobby's hero; a refusal saves nothing.
  case 'vow_step':{chosen=a[1];const w0=__writes;hallActs.vowStep(a[2]+':'+a[3]);return __writes>w0}
  case 'vow_clear':hallActs.vowClear();return true
 }
 throw new Error('unknown step '+a[0])
}
function __state(){
 return {bag:account.bag.map(x=>x.id),
  open:treeNodes.filter(n=>treeState(n.id)==='open').map(n=>n.id),
  popen:__pr.ids.flatMap(b=>__pr.pts(b).filter(p=>__pr.state(account,b,p.id)==='open').map(p=>[b,p.id])),
  list:(account.daily&&account.daily.list||[]).length}
}
function __digest(){
 return {jade:account.jade,stones:account.stones,fame:account.fame,nextId:account.nextId,bag:account.bag.length}
}
// RunBank.merit and merit_input: the run's merit points, level, items and tier (godot/data/account/gear.json merit),
// from the summary s as the bank case gives it (the trial sealed: s.sealed, the climb on from it: s.asc). The bank
// cases have no Ascent-mode runs (their reading, from ascent_floors, is checked in test_gear_rules.gd).
function __kWorth(md,k){
 const raw=k.grunts*md.grunt+k.elites*md.elite+k.rivals*md.rival
 return raw*__tFactor(md,k.secs/60)
}
function __tFactor(md,m){
 const g=md.time_growth,top=md.time_cap
 if(!(g>0)||m*g<=top-1)return 1+g*m/2
 return top-(top-1)*(top-1)/(2*g*m)
}
function __fill(md,raw,cap){const knee=md.knee*cap;return raw<=knee?raw:Math.min(cap,knee+md.slow*(raw-knee))}
function __mLevel(md,points){let n=0;for(const t of md.levels)if(points>=t)n++;return Math.max(1,n)}
function __merit(s){
 const md=__gear.merit,stageN=s.stage+1,grow=1+md.cap_growth*(stageN-1),cap=md.cap_per_s*__stageSecs*grow,floorCap=md.floor_cap_per_s*__floorSecs*grow
 let seals=0
 for(const e of s.loot)if(e.type==='merit')seals+=Math.max(0,e.n||0)
 const rv0=Math.max(0,s.rivals||0),el0=Math.max(0,s.elites||0)
 const whole={grunts:Math.max(0,(s.kills||0)-el0-rv0),elites:el0,rivals:rv0,secs:Math.max(0,s.time||0)}
 let stage=whole,floors=[],guardians=0
 if(s.asc){
  const se=s.sealed||{},srv=Math.max(0,se.rivals||0),sel=Math.max(0,se.elites||0)
  stage={grunts:Math.max(0,(se.kills||0)-sel-srv),elites:sel,rivals:srv,secs:Math.max(0,se.time||0)}
  const cleared=Math.floor(Math.max(0,s.asc.cleared||0)),n=cleared+(s.asc.descended?0:1),every=Math.max(1,md.floor_boss_every)
  guardians=Math.floor(cleared/every)
  for(let i=0;i<n;i++){const fl={};for(const key of ['grunts','elites','rivals','secs'])fl[key]=Math.max(0,whole[key]-stage[key])/n;floors.push(fl)}
 }
 let kills=__fill(md,__kWorth(md,stage),cap)
 for(const fl of floors)kills+=__fill(md,__kWorth(md,fl),floorCap)
 const boss=('master_fell' in s)?!!s.master_fell:!!s.won
 let points=kills+seals*md.seal
 const factor=1+s.peril*md.peril+Math.max(0,vowPoints())*md.vow
 const before=__mLevel(md,points*factor)
 points+=(boss?md.boss*cap:0)+guardians*md.floor_boss*floorCap
 points*=factor
 let level=__mLevel(md,points)
 const anyBoss=boss||guardians>0
 if(anyBoss&&level<=before)level=Math.min(md.levels.length,before+1)
 const from=md.levels[level-1]
 const wide=level<md.levels.length?md.levels[level]-from:from-md.levels[level-2]
 const items=points>=md.min?md.items[level-1]+md.parts.filter(p=>points>=from+p*wide).length:0
 return {points,level,items,tier:s.asc?__bestTier():__stageTier(stageN),boss:anyBoss,kills,floors:floors.length}
}`

function loadGame() {
  const game = require('../ref/account_ref.cjs').load(ROOT)
  const src = fs.readFileSync(path.join(ROOT, 'src', 'fight', 'game.js'), 'utf8')
  for (const name of ['jadeReward', 'runBank', 'runTrack']) {
    const m = new RegExp('^function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}\\n', 'm').exec(src)
    if (!m) throw new Error('bank: ' + name + ' not found in game.js')
    game.run(m[0])
  }
  game.run('__portRunBank()')
  game.run(HARNESS)
  return game
}

// The generator of the steps (not the stream the actions draw from).
function chooser(seed) {
  const f = mulberry(seed ^ 0x5bd1e995)
  f.int = n => Math.floor(f() * n)
  f.of = list => list[f.int(list.length)]
  return f
}

const KINDS = ['ascend', 'ascend', 'recruit', 'enhance', 'enhance', 'enhance', 'salvage', 'equip', 'equip', 'lock',
  'open_item', 'seen_all', 'bulk_salvage', 'tree_buy', 'tree_buy', 'tree_respec', 'daily', 'claim_bounty', 'claim_bounty',
  'claim_bounty', 'claim_bonus', 'claim_bonus', 'refund_ack', 'slot_ack', 'arsenal_seen', 'arsenal_seen', 'rank_settle',
  'mark_seen', 'track', 'track', 'track', 'track', 'day', 'bank', 'bank', 'bank', 'bank', 'vow_step', 'vow_step',
  'vow_step', 'vow_step', 'vow_step', 'vow_clear', 'level_buy', 'level_buy', 'level_buy', 'hero_ack',
  'start_pick', 'port_ack', 'shard_ack']
// The prestige cases' steps (the chart's prestige layers): mostly buying, now and then the base chart; the chart
// reset (refunding the layers) only where a case asks for it (respecAt: the step).
const PRESTIGE_KINDS = ['prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy',
  'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy',
  'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'prestige_buy', 'tree_buy', 'bank', 'ascend']
const VOW_IDS = ['iron', 'silk', 'thunder', 'swift', 'beggar', 'twin', 'bowl', 'rain', 'pond', 'wrath', 'incense', 'blade',
  'hunted', 'breath', 'stars', 'heart', 'robe', 'sealed', 'nowhere']

function runSummary(g, artIds) {
  const stage = g.int(6), peril = g.int(4), won = g() < 0.5
  const loot = []
  for (let k = g.int(9); k > 0; k--) {
    const r = g()
    if (r < 0.4) loot.push({ type: 'merit', n: 1 })
    else if (r < 0.75) loot.push({ type: 'shard', n: 1 + g.int(3), own: g() < 0.6 })
    else if (r < 0.9) loot.push({ type: 'page', ground: true })
    else loot.push({ type: 'page' })
  }
  if (won) {
    loot.push({ type: 'merit', n: 1 })
    loot.push({ type: 'shard', n: 5 + peril, own: true })
    loot.push({ type: 'page' })
  }
  const seen = []
  for (let k = g.int(4); k > 0; k--) seen.push(g.of(['', 'fus:', 'awk:']) + g.of(artIds))
  const out = { hero: g.int(7), stage, peril, won, time: g.int(900 * 60) / 60, kills: g.int(2500), elites: g.int(20),
    events: g.int(6), jade: g.int(800) + (won ? 40 : 0), stones: g.int(200), loot, level: 1 + g.int(35),
    awakens: g.int(3), unions: g.int(2), seen }
  out.rivals = Math.min(out.kills, g.int(6))
  // Some won runs went on past the master (the Ascent): the trial sealed then, and most climbed some floors.
  if (won && g() < 0.45) {
    out.sealed = { kills: Math.floor(out.kills * g()), elites: Math.floor(out.elites * g()), rivals: g.int(out.rivals + 1), jade: 40 + g.int(600),
      time: Math.floor(out.time * g() * 60) / 60, loot_n: g.int(loot.length + 1) }
    if (g() < 0.8) {
      const at = 1 + g.int(14), descended = g() < 0.4, cleared = descended ? at : at - 1, pay = []
      let bj = 0, bf = 0
      for (let n = 1; n <= cleared; n++) {
        pay.push([n, bj, bf])
        if (g() < 0.25) bj += 0.05
        if (g() < 0.25) bf += 0.05
      }
      out.asc = { at, cleared, descended, pay }
    }
  }
  return out
}

function makeSteps(game, g, types, artIds, kinds) {
  const st = JSON.parse(game.run('JSON.stringify(__state())'))
  const id = () => st.bag.length && g() < 0.9 ? g.of(st.bag) : g.int(60)
  const kind = g.of(kinds || KINDS)
  switch (kind) {
    case 'ascend': case 'recruit': case 'arsenal_seen': case 'rank_settle': case 'level_buy': return [kind, g.int(8)]
    // enhance upgrades a slot (account_ref.cjs __slotEnhance), now and then one that does not exist.
    case 'enhance': return [kind, g() < 0.95 ? g.of(['charm', 'robe', 'boots', 'pendant']) : 'nowhere']
    case 'salvage': case 'equip': case 'lock': case 'open_item': return [kind, id()]
    case 'tree_buy': return [kind, st.open.length && g() < 0.85 ? g.of(st.open) : g.of(['root', 'nowhere', 'blade_k'])]
    case 'prestige_buy': return st.popen.length && g() < 0.85 ? [kind, ...g.of(st.popen)]
      : [kind, g.of(['blade', 'wind', 'sect', 'body', 'nope']), g.of(['blade_p1', 'blade_p5', 'body_p14', 'x'])]
    case 'claim_bounty': return [kind, g.int(4)]
    case 'start_pick': return [kind, g.int(8), g.of(['sword', 'spirit', 'needle', 'fan', 'parasol', 'lantern', 'writ', 'bell'])]
    case 'bulk_salvage': return [kind, g.int(3)]
    case 'mark_seen': return [kind, g.of(['', 'fus:', 'awk:']) + g.of(artIds)]
    case 'track': {
      const t = g.of(types)
      return [kind, t.id, g() < 0.2 ? g.int(3) : Math.max(...t.goals) * (0.3 + g())]
    }
    case 'day': return [kind, g.of(DAYS)]
    case 'bank': return [kind, runSummary(g, artIds)]
    case 'vow_step': return [kind, g.int(7), g.of(VOW_IDS), g() < 0.7 ? 1 : -1]
    default: return [kind]
  }
}

function caseList() {
  const out = []
  PLAIN.forEach((n, k) => out.push({ name: n, fixture: n, kind: 'plain', seed: 1000 + k }))
  RICH.forEach((n, k) => out.push({ name: n + '+rich', fixture: n, kind: 'rich', seed: 2000 + k }))
  RICH.forEach((n, k) => out.push({ name: n + '+famous', fixture: n, kind: 'famous', seed: 3000 + k }))
  // Heroes at five stars holding shards, so that every way shards are given pays them as pills instead
  // (AccountActions.spill_max_shards; account_ref.cjs __spill).
  RICH.forEach((n, k) => out.push({ name: n + '+top', fixture: n, kind: 'top', seed: 5000 + k }))
  PRESTIGE.forEach((p, k) => out.push({ name: p.fixture + '+prestige' + k, fixture: p.fixture, kind: 'prestige', seed: 4000 + k, p }))
  return out
}

// saves.js's file check, taken from the file as it is: its constants and the functions from savBadKeys to savCheck.
function loadImport(game) {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'account', 'saves.js'), 'utf8')
  const consts = /^const savApp=[^\n]*\nconst savKeyAcc=[^\n]*\nconst savKeyGfx=[^\n]*\nconst savKeySnd=[^\n]*\n/m.exec(src)
  const from = src.indexOf('const savBadKeys='), to = src.indexOf('\n// Loading is refused')
  if (!consts || from < 0 || to < from) throw new Error('bank: savCheck and its constants not found in saves.js')
  game.run(consts[0] + src.slice(from, to))
}

// A save code as savCode makes it: base64url of the text, gzipped for W1 (Node's gzip, as CompressionStream's).
const b64url = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
// savUncode, with Node's atob, TextDecoder and zlib in place of the page's.
function uncode(code) {
  const c = String(code || '').replace(/\s+/g, '')
  if (c.length > 4e6 || !/^W[01][A-Za-z0-9_-]+$/.test(c)) throw new Error('code')
  const bin = atob(c.slice(2).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0))
  if (c[1] === '0') return new TextDecoder().decode(bytes)
  return new TextDecoder().decode(require('zlib').gunzipSync(bytes))
}

function importCases(game) {
  loadImport(game)
  const out = []
  const file = (acc, extra) => Object.assign({ app: 'wuxia-survivors-save', format: 1, saved: '2026-12-20T08:30:15.250Z',
    summary: { rank: 'x', runs: 1 }, data: { 'mistbound.survival.v1': acc } }, extra || {})
  const add = (name, text, kind) => out.push({ name, kind: kind || 'file', input: text })
  for (const n of PLAIN) {
    const acc = JSON.parse(fs.readFileSync(path.join(FIX, n + '.json'), 'utf8'))
    const text = JSON.stringify(file(acc), null, 1)
    add('file ' + n, text)
    add('W0 ' + n, 'W0' + b64url(Buffer.from(text, 'utf8')), 'code')
    add('W1 ' + n, 'W1' + b64url(require('zlib').gzipSync(Buffer.from(text, 'utf8'))), 'code')
  }
  const now = JSON.parse(fs.readFileSync(path.join(FIX, 'now.json'), 'utf8'))
  const old = JSON.parse(fs.readFileSync(path.join(FIX, 'old-v1.json'), 'utf8'))
  const j = (o, i) => JSON.stringify(o, null, i)
  const deep = n => { let x = 1; for (let i = 0; i < n; i++) x = [x]; return x }
  add('empty', '')
  add('blank', '  \n ')
  add('not json', '{"app":')
  add('a list', '[1,2]')
  add('another app', j(file(now, { app: 'other' })))
  add('format 2', j(file(now, { format: 2 })))
  add('format 0', j(file(now, { format: 0 })))
  add('format 1.5', j(file(now, { format: 1.5 })))
  add('format text', j(file(now, { format: '1' })))
  add('markup in a text', j(file(Object.assign({}, now, { note: 'a <b>' }))))
  add('markup in a key', j(file(Object.assign({}, now, { 'x>y': 1 }))))
  add('proto key', j(file(now)).replace('"data": {', '"data": {"__proto__": {"a": 1},').replace('"data":{', '"data":{"__proto__":{"a":1},'))
  add('constructor key', j(file(Object.assign({}, now, { constructor: 1 }))))
  add('too deep', j(file(Object.assign({}, now, { deep: deep(22) }))))
  add('deep enough', j(file(Object.assign({}, now, { deep: deep(21) }))))
  add('long text', j(file(Object.assign({}, now, { long: 'a'.repeat(100001) }))))
  add('no data', j(Object.assign(file(now), { data: 3 })))
  add('no account', j(file(null)))
  add('account is a list', j(file([1])))
  add('newer account', j(file(Object.assign({}, now, { v: 999, jade: 'lots' }))))
  add('jade as text', j(file(Object.assign({}, now, { jade: '5' }))))
  add('heroes not a list', j(file(Object.assign({}, now, { heroes: {} }))))
  add('totals a list', j(file(Object.assign({}, now, { totals: [] }))))
  add('gfx', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.gfx.v1': { mode: '2d', quality: 'ultra', shadows: true,
    post: 1, camera: 'near', zoom: 3, extra: 'short', long: 'b'.repeat(41), n: 7, obj: { a: 1 }, 2: true, 1: 'x' } } })))
  add('gfx not an object', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.gfx.v1': 'high' } })))
  add('sound', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.audio.v1': { vol: 0.5, music: false, z: [1] } } })))
  add('sound a list', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.audio.v1': [1] } })))
  add('unreadable kept', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.survival.v1.unreadable': '{oops' } })))
  add('unreadable not text', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.survival.v1.unreadable': 5 } })))
  add('unknown key kept out', j(file(old, { data: { 'mistbound.survival.v1': old, 'mistbound.future.v9': { a: 1 } } })))
  for (const [nm, d] of [['no date', undefined], ['date only', '2025-03-04'], ['bad date', 'soon'], ['old date', '1960-01-01T00:00:00Z'],
    ['date no ms', '2026-01-02T03:04:05Z']]) {
    const a = JSON.parse(j(old)); delete a.sav
    const f = file(a); if (d === undefined) delete f.saved; else f.saved = d
    add('saved ' + nm, j(f))
  }
  add('code W2', 'W2abcd', 'code')
  add('code short', 'W0a', 'code')
  add('code bad gzip', 'W1' + b64url(Buffer.from('not gzip at all')), 'code')
  add('code bad char', 'W0ab+c', 'code')
  add('code with spaces', ' W0' + b64url(Buffer.from(j(file(old)), 'utf8')).replace(/(.{60})/g, '$1\n ') + ' \n', 'code')
  add('code empty', 'W0', 'code')
  for (const c of out) {
    let text = c.input
    if (c.kind === 'code') {
      try { text = uncode(c.input) } catch { c.want = { ok: false, err: 'code' }; continue }
    }
    game.ctx.__text = text
    c.want = JSON.parse(game.run('JSON.stringify(savCheck(__text),(k,v)=>k==="acc"?undefined:v)'))
  }
  return out
}

exports.prepare = dir => {
  const game = loadGame()
  fs.rmSync(dir, { recursive: true, force: true })
  for (const d of ['in', 'want', 'got']) fs.mkdirSync(path.join(dir, d), { recursive: true })
  const types = JSON.parse(game.run('JSON.stringify(bountyTypes)'))
  const artIds = JSON.parse(game.run('JSON.stringify(Object.keys(arts))'))
  const cases = []
  for (const c of caseList()) {
    let text = fs.readFileSync(path.join(FIX, c.fixture + '.json'), 'utf8')
    if (c.kind === 'prestige') {
      game.ctx.__text = text
      const a = JSON.parse(game.run('JSON.stringify(metaRestore(JSON.parse(__text)))'))
      const chart = JSON.parse(fs.readFileSync(path.join(ROOT, 'godot', 'data', 'account', 'chart.json'), 'utf8'))
      const own = (c.p.own || ['blade', 'wind', 'fortune', 'body', 'spirit']).map(id => chart.branches.findIndex(b => b.id === id))
      a.tree = [...new Set([...a.tree, ...chart.nodes.filter(n => own.includes(n.branch)).map(n => n.id)])]
      a.jade = c.p.jade
      if (c.p.prestige) a.prestige = c.p.prestige
      text = JSON.stringify(a)
    } else if (c.kind !== 'plain') {
      game.ctx.__text = text
      const a = JSON.parse(game.run('JSON.stringify(metaRestore(JSON.parse(__text)))'))
      a.jade += 2e6; a.stones += 2e5
      for (const h of a.heroes) h.shards += 600
      if (c.kind === 'top') a.heroes.forEach((h, i) => { if (i % 2 === 0) h.stars = 5 })
      if (c.kind === 'famous') {
        a.fame += 1.25e6; a.refund = 750
        // Masters that fell once, so the Vows wake in those trials.
        a.peril = [0, 1, 2, 3, 4, 5].map(i => Math.max(a.peril[i] || 0, i < 4 ? 1 : 0))
        // The chart's points that were the ranks' bonuses (account_ref.cjs portRanks): the run tunes, the Ascent's
        // purse kept after a fall, the ward and the Bell, so that runs bank them as the JavaScript game would.
        a.tree = [...new Set([...a.tree, 'rank_elder', 'rank_jade', 'rank_crown', 'rank_tutor', 'rank_banner',
          'rank_loot', 'rank_fall', 'rank_rest', 'rank_revive', 'rank_ward', 'rank_bell', 'rank_sig'])]
      }
      text = JSON.stringify(a)
    }
    fs.writeFileSync(path.join(dir, 'in', c.name + '.json'), text)
    const rng = mulberry(c.seed)
    game.ctx.__rng = rng
    game.ctx.__text = text
    game.ctx.__day = DAYS[c.seed % 3]
    game.run('account=metaRestore(JSON.parse(__text));artArsKeep()')
    const g = chooser(c.seed)
    const steps = [], rows = []
    for (let k = 0; k < STEPS; k++) {
      const step = c.p && c.p.respecAt === k ? ['tree_respec'] : makeSteps(game, g, types, artIds, c.kind === 'prestige' ? PRESTIGE_KINDS : null)
      steps.push(step)
      game.ctx.__step = step
      const w0 = game.ctx.__writes
      const done = game.run('__act(__step)')
      rows.push({ ok: !!done, writes: game.ctx.__writes - w0, draws: rng.draws,
        n: JSON.parse(game.run('JSON.stringify(__digest())')) })
    }
    cases.push({ name: c.name, seed: c.seed, day: DAYS[c.seed % 3], steps })
    fs.writeFileSync(path.join(dir, 'want', c.name + '.json'),
      JSON.stringify({ rows, account: game.run('JSON.stringify(account)') }))
  }
  fs.writeFileSync(path.join(dir, 'cases.json'), JSON.stringify(cases))
  const daily = {}
  for (const d of DAYS) { game.ctx.__day = d; game.run('account.daily=null'); daily[d] = JSON.parse(game.run('JSON.stringify(daily().list)')) }
  fs.writeFileSync(path.join(dir, 'daily.json'), JSON.stringify(daily))
  fs.writeFileSync(path.join(dir, 'import.json'), JSON.stringify(importCases(loadGame())))
}

// The daily bounties the inventory measured (account.md, section E), read again from the JavaScript game now.
exports.expect = () => {
  const game = loadGame()
  const out = { cases: String(caseList().length), steps: String(caseList().length * STEPS),
    import_cases: String(importCases(loadGame()).length) }
  const want = { '2026-12-17': 'forge:3,level:16,wins:1', '2026-1-5': 'seconds:720,events:8,level:16',
    '2027-2-28': 'awakens:3,forge:3,kills:1000' }
  for (const [d, w] of Object.entries(want)) {
    game.ctx.__day = d
    game.run('account.daily=null')
    const got = JSON.parse(game.run('JSON.stringify(daily().list)')).map(b => b.type + ':' + b.goal).join(',')
    if (got !== w) throw new Error(`bank: the JavaScript game deals ${got} on ${d}; the inventory measured ${w}`)
    out['daily_' + d] = got
  }
  return out
}

exports.verify = dir => {
  const reasons = []
  const cases = JSON.parse(fs.readFileSync(path.join(dir, 'cases.json'), 'utf8'))
  for (const c of cases) {
    const gotFile = path.join(dir, 'got', c.name + '.json')
    if (!fs.existsSync(gotFile)) { reasons.push(`bank: Godot wrote nothing for ${c.name}`); continue }
    const want = JSON.parse(fs.readFileSync(path.join(dir, 'want', c.name + '.json'), 'utf8'))
    const got = JSON.parse(fs.readFileSync(gotFile, 'utf8'))
    const k = want.rows.findIndex((r, i) => JSON.stringify(r) !== JSON.stringify(got.rows[i]))
    if (k >= 0) {
      reasons.push(`bank: ${c.name} step ${k} ${JSON.stringify(c.steps[k]).slice(0, 300)}: Godot ${JSON.stringify(got.rows[k])}, JavaScript ${JSON.stringify(want.rows[k])}`)
      continue
    }
    if (got.account !== want.account) {
      let at = 0
      while (at < got.account.length && got.account[at] === want.account[at]) at++
      reasons.push(`bank: ${c.name} account text differs near ...${got.account.slice(Math.max(0, at - 150), at + 80)}... (JavaScript ...${want.account.slice(Math.max(0, at - 150), at + 80)}...)`)
    }
  }
  return reasons
}
