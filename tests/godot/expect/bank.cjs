'use strict'
// Node side of the suite "bank": the account's named actions (godot/account/account_actions.gd) and the banking of
// a run (godot/account/run_bank.gd) against the JavaScript game's own functions, fed the same random values.
//   prepare(genDir)  loads the JavaScript game (tests/godot/ref/account_ref.cjs plus game.js's jadeReward, runBank and
//                    runTrack), replaces Math.random with the port's stream (mulberry32, the seed of each case), and
//                    plays a list of actions on save fixtures. It writes in/<case>.json (the save), cases.json (each
//                    case's seed, day and steps), want/<case>.json (per step: done or refused, how many times the
//                    game wrote the save, random draws so far, and a few numbers; then the account's text at the
//                    end) and daily.json (the bounties dealt for a few days).
//   verify(genDir)   compares Godot's got/<case>.json with want/ and names the first step that differs.
// The steps are chosen here from the JavaScript account as it goes (an item that is in the bag, a point of the chart
// that is open), with a generator of their own, so most actions happen and some are refused.
// The hall's actions that are page code in the JavaScript game (hallAscend, hallHeroArts, the lock, open and
// "seen all" buttons, the refund notice) are written out below as hall.js does them; keep them equal.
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
Math.random=function(){return __rng()}
// hall.js hallHeroArts: the New marks of hero i's open arts are shown once and cleared.
function __arsSeen(i){
 const rows=artArsenal(i)
 const fresh=account.arsenal&&Array.isArray(account.arsenal.fresh)?account.arsenal.fresh:[]
 const mine=fresh.filter(id=>rows.some(r=>r.def.id===id&&r.open))
 if(mine.length){account.arsenal.fresh=fresh.filter(id=>!mine.includes(id));save()}
}
// game.js end() for a run summary, with the fight's loot made real first (during the run in the game) and the
// 'end' listeners of ranks.js, saves.js and arts.js in their order.
function __bank(s){
 chosen=s.hero;stage=s.stage;peril=s.peril
 p=buildHero(chosen)
 runTuneReset()
 const top=rankIndex()
 for(let k=0;k<=top;k++){statApply(p,rankTable[k]?.mods,'rank:'+(k+1));rankTable[k]?.run?.()}
 run={jade:s.jade-(s.won?40:0),elites:s.elites,events:s.events,elder:rankIndex()>=6,
  loot:{items:[],shards:heroes.map(()=>0),pages:{},stones:s.stones}}
 kills=s.kills;time=s.time
 p.level=s.level;p.awake={};p.fused={}
 for(let k=0;k<s.awakens;k++)p.awake['a'+k]=1
 for(let k=0;k<s.unions;k++)p.fused['u'+k]=true
 for(const id of s.seen)markSeen(id)
 for(const e of s.loot){
  if(e.type==='gear')run.loot.items.push(makeItem(e.tier,e.luck,e.min))
  else if(e.type==='shard'){const who=e.own?chosen:randomShardHero();run.loot.shards[who]+=e.n}
  else{const id=nextPage(run.loot.pages);if(id)run.loot.pages[id]=(run.loot.pages[id]||0)+1;else if(e.ground)run.jade+=5}
 }
 const r={won:!!s.won,hero:chosen,stage,peril,time,kills,elites:run.elites,events:run.events,
  jade:0,fame:0,stones:0,xp:0,levelBefore:0,levelAfter:0,capped:false,shards:[],pages:{},learned:[],
  items:[],salvaged:[],salvageStones:0,perilUnlocked:false,rankUp:false,trialsOpened:[],dmg:{},build:null,fell:false}
 runBank(!!s.won,r)
 const notes=rankSettle(chosen)
 r.ranks=notes
 if(notes.length)save()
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
  case 'enhance':{const x=it();return !!(x&&enhance(x))}
  case 'salvage':{const x=it();return !!(x&&salvage(x))}
  case 'equip':{const x=it();if(!x)return false;equip(x);return true}
  case 'lock':{const x=it();if(!x)return false;x.locked=!x.locked;save();return true}
  case 'open_item':{const x=it();if(!x)return false;if(x.fresh){x.fresh=false;save()}return true}
  case 'seen_all':for(const x of account.bag)x.fresh=false;save();return true
  case 'tree_buy':return treeBuy(a[1])
  case 'tree_respec':if(!treeSpent())return false;treeRespec();return true
  case 'daily':daily();return true
  case 'claim_bounty':{
   const snap=JSON.stringify(account),b=daily().list[a[1]]
   if(!b||claimBounty(b)==null){account=JSON.parse(snap);return false}
   return true}
  case 'claim_bonus':{
   const snap=JSON.stringify(account)
   if(!claimBonus()){account=JSON.parse(snap);return false}
   return true}
  case 'refund_ack':if(!(account.refund>0))return false;account.refund=0;save();return true
  case 'arsenal_seen':__arsSeen(a[1]);return true
  case 'rank_settle':{const n=rankSettle(a[1]);if(n.length)save();return true}
  case 'mark_seen':markSeen(a[1]);return true
  case 'track':track(a[1],a[2]);return true
  case 'day':__day=a[1];return true
  case 'bank':return __bank(a[1])
 }
 throw new Error('unknown step '+a[0])
}
function __state(){
 return {bag:account.bag.map(x=>x.id),
  open:treeNodes.filter(n=>treeState(n.id)==='open').map(n=>n.id),
  list:(account.daily&&account.daily.list||[]).length}
}
function __digest(){
 return {jade:account.jade,stones:account.stones,fame:account.fame,nextId:account.nextId,bag:account.bag.length}
}`

function loadGame() {
  const game = require('../ref/account_ref.cjs').load(ROOT)
  const src = fs.readFileSync(path.join(ROOT, 'src', 'fight', 'game.js'), 'utf8')
  for (const name of ['jadeReward', 'runBank', 'runTrack']) {
    const m = new RegExp('^function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}\\n', 'm').exec(src)
    if (!m) throw new Error('bank: ' + name + ' not found in game.js')
    game.run(m[0])
  }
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
  'open_item', 'seen_all', 'tree_buy', 'tree_buy', 'tree_respec', 'daily', 'claim_bounty', 'claim_bounty',
  'claim_bounty', 'claim_bonus', 'claim_bonus', 'refund_ack', 'arsenal_seen', 'arsenal_seen', 'rank_settle',
  'mark_seen', 'track', 'track', 'track', 'track', 'day', 'bank', 'bank', 'bank', 'bank']

function runSummary(g, artIds) {
  const stage = g.int(6), peril = g.int(4), won = g() < 0.5, tier = 1 + stage * 2 + peril
  const loot = []
  for (let k = g.int(9); k > 0; k--) {
    const r = g()
    if (r < 0.4) loot.push({ type: 'gear', tier, luck: g.of([0, 0, 0.07, 0.15, 0.3]), min: g.of([0, 0, 1]) })
    else if (r < 0.75) loot.push({ type: 'shard', n: 1 + g.int(3), own: g() < 0.6 })
    else if (r < 0.9) loot.push({ type: 'page', ground: true })
    else loot.push({ type: 'page' })
  }
  if (won) {
    for (let k = 0; k < 2 + (peril >= 3 ? 1 : 0); k++) loot.push({ type: 'gear', tier: tier + 1, luck: 0, min: 2 })
    loot.push({ type: 'shard', n: 5 + peril, own: true })
    loot.push({ type: 'page' })
  }
  const seen = []
  for (let k = g.int(4); k > 0; k--) seen.push(g.of(['', 'fus:', 'awk:']) + g.of(artIds))
  return { hero: g.int(7), stage, peril, won, time: g.int(900 * 60) / 60, kills: g.int(2500), elites: g.int(20),
    events: g.int(6), jade: g.int(800) + (won ? 40 : 0), stones: g.int(200), loot, level: 1 + g.int(35),
    awakens: g.int(3), unions: g.int(2), seen }
}

function makeSteps(game, g, types, artIds) {
  const st = JSON.parse(game.run('JSON.stringify(__state())'))
  const id = () => st.bag.length && g() < 0.9 ? g.of(st.bag) : g.int(60)
  const kind = g.of(KINDS)
  switch (kind) {
    case 'ascend': case 'recruit': case 'arsenal_seen': case 'rank_settle': return [kind, g.int(8)]
    case 'enhance': case 'salvage': case 'equip': case 'lock': case 'open_item': return [kind, id()]
    case 'tree_buy': return [kind, st.open.length && g() < 0.85 ? g.of(st.open) : g.of(['root', 'nowhere', 'blade_k'])]
    case 'claim_bounty': return [kind, g.int(4)]
    case 'mark_seen': return [kind, g.of(['', 'fus:', 'awk:']) + g.of(artIds)]
    case 'track': {
      const t = g.of(types)
      return [kind, t.id, g() < 0.2 ? g.int(3) : Math.max(...t.goals) * (0.3 + g())]
    }
    case 'day': return [kind, g.of(DAYS)]
    case 'bank': return [kind, runSummary(g, artIds)]
    default: return [kind]
  }
}

function caseList() {
  const out = []
  PLAIN.forEach((n, k) => out.push({ name: n, fixture: n, kind: 'plain', seed: 1000 + k }))
  RICH.forEach((n, k) => out.push({ name: n + '+rich', fixture: n, kind: 'rich', seed: 2000 + k }))
  RICH.forEach((n, k) => out.push({ name: n + '+famous', fixture: n, kind: 'famous', seed: 3000 + k }))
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
    if (c.kind !== 'plain') {
      game.ctx.__text = text
      const a = JSON.parse(game.run('JSON.stringify(metaRestore(JSON.parse(__text)))'))
      a.jade += 2e6; a.stones += 2e5
      for (const h of a.heroes) h.shards += 600
      if (c.kind === 'famous') { a.fame += 1.25e6; a.refund = 750 }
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
      const step = makeSteps(game, g, types, artIds)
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
}

// The daily bounties the inventory measured (account.md, section E), read again from the JavaScript game now.
exports.expect = () => {
  const game = loadGame()
  const out = { cases: String(caseList().length), steps: String(caseList().length * STEPS) }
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
