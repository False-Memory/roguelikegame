'use strict'
// Loads the JavaScript game's account code in a Node vm, as the game page holds it after loading: stats.js, data.js,
// tree.js, meta.js, the feature files that own a saved field (arts.js and artsx0-4.js: arsenal, ranks.js: renown,
// vows.js, ascent.js) and the `sav` cleaner of saves.js (only its metaExt statement: the rest of saves.js is page code).
// and game.js's runTune. localStorage is empty, so the live account is a fresh one; Math.random is seeded.
// Used by tests/godot/ref/account_data.cjs (the content JSON) and tests/godot/expect/account.cjs (reference outputs).
//
// The port's own account rules are then put in, so that the JavaScript code answers for the port's account:
//   - the Meridian Chart is the port's (godot/data/account/chart.json, written by tools/chart/make_chart.cjs): treeNodes
//     and treeIndex are filled with its points, so treeState, treeBuy, treeTotals, buildHero and the rest use it;
//   - the save version is PORT_V (7), above the JavaScript game's metaV (1): metaUp runs the game's metaSteps and
//     then PORT_STEPS, the port's own steps, then OLD_CHART: a save without the port's chartRefund field (any
//     JavaScript save, whatever its version) has the Jade of every point of the old chart refunded at the frozen old
//     prices (godot/data/account/chart_v1.json) and its chart emptied (SaveClean.old_chart is its GDScript twin);
//     metaFresh writes chartRefund: 0;
//   - the Renown ranks give unlocks only (the owner, 20 December 2026): every stat bonus a rank gave (its hero stat
//     changes, its run tunes, the ward from rank 15, the Jade Bell and its slot from rank 6, the signature art's
//     level from rank 5, Sect Elder's +10% Jade from rank 7, and the Ascent perks restHeal, fallKeep and ascLife) is
//     a rare point of the chart instead (tools/chart/make_chart.cjs RANK_POINTS), and the unlocks that stay on the
//     ranks are spread out (PORT_PERKS): the Ascent one stage at a time, the vows one to three at a time in the order
//     of their difficulty (PORT_VOW_ORDER), the vow limit up to every vow's highest degree at the last rank. Save step
//     1->2 writes legacyRank, so an account from the JavaScript game keeps every Ascent and vow the old table gave at
//     its rank then; every other unlock comes no later than it did. rankTable and realms' reward texts are rewritten
//     to say so; buildHero, rankPerk and the ranks' 'prestart' and 'start' listeners read the chart instead of the
//     rank; __portPrestart() is the new 'prestart' (the bank suite calls it), and a run's `elder` is always false;
//   - the peak vows (PORT_PEAK) are appended to the vows, each leaving one pillar of the hero's growth out of
//     buildHero for the run (vows.js 'prestart' builds the hero again first); vowSworn, vowStep, vowBonus, the vows'
//     cleaner and ascOpen read the new unlocks.
//   - gear upgrades belong to the equipment slot, not the item (the owner, 21 December 2026; portSlots): one optional
//     saved field slotPlus ({slot id: level}); itemStats gives an item the level of its slot, enhancing is
//     __slotEnhance(slot) at PORT_SLOT's prices, salvage pays the rarity's stones only, and a save without slotPlus
//     (any save before this) has its slot levels made from its items and the rest refunded (__oldGear, after
//     metaRestore's other cleaners; SaveClean.old_gear is its GDScript twin). Save step 2->3 does nothing itself.
//   - the gear rules of 21 December 2026 (portGear, godot/data/account/gear.json): an item's main stat comes from
//     its slot, its tier and its slot's level only, its substats (subs) are rolled once and never grow, rarities
//     are seven, the bag holds bag_cap, crit chance before a run stops at crit_start_cap, the daily bonus and the
//     rank gifts roll at the tier of the best open stage, and every item without subs (any save before this) is
//     made new once (__convertOld, after the other cleaners). Save step 3->4 does nothing itself. Attack speed
//     before a run stops at haste_start_cap (22 December 2026), as crit chance does.
//   - the chart was redrawn again (the hexagon of 21 December 2026): save step 4->5 (PORT_STEPS[4]) empties a port
//     save's chart and prestige layers and pays them back at the second chart's frozen prices
//     (godot/data/account/chart_v2.json; SaveClean.reset_v2_chart is its GDScript twin).
//
//   const game = require('./account_ref.cjs').load(root)   // root: a JavaScript checkout (default: this repository)
//   game.run('metaRestore(JSON.parse(text))')
const vm = require('vm'), fs = require('fs'), path = require('path')

const FILES = ['src/shared/stats.js', 'src/shared/data.js', 'src/account/tree.js', 'src/account/meta.js',
  'src/weapons/arts.js', 'src/weapons/artsx0.js', 'src/weapons/artsx1.js', 'src/weapons/artsx2.js',
  'src/weapons/artsx3.js', 'src/weapons/artsx4.js', 'src/account/ranks.js', 'src/fight/vows.js', 'src/fight/ascent.js']

function load(rootIn) {
  const root = path.resolve(rootIn || path.join(__dirname, '../../..'))
  let s = 1
  const M = Object.create(Math)
  M.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const bag = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : (t[k] = []) })
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, Math: M, JSON, Date, Set, Map, Object, Array, Number, String, Symbol,
    Error, Proxy, Reflect, Infinity, NaN, setTimeout() {}, clearTimeout() {}, addEventListener() {},
    document: { querySelector: () => null, getElementById: () => null, addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    hudExt: bag(), hallExt: bag(), hallActs: {}, hudActions: {}, hudGrace: {}, chosen: 0,
  })
  ctx.window = ctx
  // game.js gameOn: the listeners are kept with the file that bound them, so a test can call one file's
  // (__on: [{name, file, fn}], in the order bound).
  ctx.__on = []
  ctx.gameOn = (name, fn) => { ctx.__on.push({ name, file: ctx.__file, fn }) }
  for (const f of FILES) {
    ctx.__file = f
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f })
  }
  ctx.__file = ''
  // saves.js's cleaner for `sav`: the one statement, taken from the file as it is.
  const saves = fs.readFileSync(path.join(root, 'src/account/saves.js'), 'utf8')
  const m = /^metaExt\('sav',[\s\S]*?\n(?=\/\/)/m.exec(saves)
  if (!m) throw new Error("account_ref: metaExt('sav', ...) not found in saves.js")
  vm.runInContext(m[0], ctx, { filename: 'saves.js (sav cleaner)' })
  // game.js's run tunes (ranks.js's run() changes them): the one statement, taken from the file as it is.
  const game = fs.readFileSync(path.join(root, 'src/fight/game.js'), 'utf8')
  const t = /^const runTune=\{[\s\S]*?\}\n/m.exec(game)
  if (!t) throw new Error('account_ref: runTune not found in game.js')
  vm.runInContext(t[0] + 'function runTuneReset(){for(const k in runTune)runTune[k]=1}', ctx, { filename: 'game.js (runTune)' })
  const run = code => vm.runInContext(code, ctx)
  port(ctx, run)
  if (run("metaExts.map(x=>x.key).join()") !== 'arsenal,renown,vows,ascent,sav') throw new Error('account_ref: cleaners are ' + run("metaExts.map(x=>x.key).join()"))
  return { run, ctx, root }
}
// The port's save version and its steps after the JavaScript game's (see the head of this file). Frozen once shipped.
const PORT_V = 7
// The JavaScript game's own save version: the port's steps follow it.
const JS_V = 1
const PORT_STEPS = `({
 // 1->2: the Meridian Chart and the Renown ranks were redrawn. Nothing is done here: __oldChart, after the steps,
 // refunds the old chart and records the old rank for a save of any version (SaveClean.old_chart).
 1:o=>{},
 // 2->3: gear upgrades moved from the items to the slots. Nothing is done here: __oldGear, after metaRestore's
 // cleaners, makes the slot levels and the refund for a save without slotPlus (SaveClean.old_gear). The new version
 // keeps an older port build from writing over such a save (it reads it as newer).
 2:o=>{},
 // 3->4: the gear rules of 21 December 2026 (tiers, substats, rarities, merit). Nothing is done here: after
 // metaRestore's cleaners, every item without a subs list is made new (__convertOld, AccountGear.convert_old).
 3:o=>{},
 // 4->5: the chart was redrawn again. A port save (one with chartRefund) has its chart's points and its prestige
 // layers paid back at the second chart's prices and emptied (SaveClean.reset_v2_chart); a JavaScript save is left
 // to __oldChart.
 4:o=>{
  if(typeof o.chartRefund!=='number'||!isFinite(o.chartRefund))return
  const V=__v2,nodes=new Map(V.nodes.map(n=>[n.id,n])),own=new Set()
  let jade=0
  if(Array.isArray(o.tree))for(const id of o.tree)if(typeof id==='string'&&!own.has(id)&&nodes.has(id)){own.add(id);jade+=nodes.get(id).cost}
  const pr=o.prestige
  if(pr&&typeof pr==='object'&&!Array.isArray(pr)){
   const P=V.prestige,rule=P.cost,nice=x=>{if(!Number.isFinite(x))return Infinity;let p=1;while(x/p>=100)p*=10;return Math.round(x/p)*p}
   const costOf=(f,t)=>{let x=f;for(let i=0;i<t;i++)x*=rule.growth;return nice(x)}
   let base=0;for(const n of V.nodes)base+=n.cost
   const limit=(Number.MAX_SAFE_INTEGER-base)/P.branches.length
   for(const pb of P.branches){
    const e=metaObj(pr[pb.id]);if(!Object.keys(e).length)continue
    const b=V.branches.findIndex(x=>x.id===pb.id)
    let dear=0,whole=b>=0
    for(const n of V.nodes)if(n.branch===b){dear=Math.max(dear,n.cost);whole=whole&&own.has(n.id)}
    if(!whole)continue
    const pts=pb.points,firsts=[nice(rule.start*dear)],layers=[]
    let sum=0
    while(layers.length<1000){
     if(firsts.length<=layers.length)firsts.push(nice(rule.step*firsts[firsts.length-1]))
     let lc=0;for(const p of pts)lc+=costOf(firsts[layers.length],p.tier)
     sum+=lc;if(!(sum<=limit))break
     layers.push(lc)
    }
    const top=layers.length
    let done=metaInt(e.done,0,0,top),cur=[]
    if(done<top){
     const by=new Map(pts.map(p=>[p.id,p])),known=[]
     if(Array.isArray(e.cur))for(const id of e.cur)if(typeof id==='string'&&!known.includes(id)&&by.has(id))known.push(id)
     const reach=new Set(),todo=[]
     for(const id of known)if(by.get(id).tier===0){reach.add(id);todo.push(id)}
     while(todo.length){const id=todo.pop();for(const q of by.get(id).links)if(known.includes(q)&&!reach.has(q)){reach.add(q);todo.push(q)}}
     cur=known.filter(id=>reach.has(id)).map(id=>by.get(id))
    }
    if(cur.length===pts.length){done+=1;cur=[]}
    for(let l=0;l<done;l++)jade+=layers[l]
    for(const p of cur)jade+=costOf(firsts[done],p.tier)
   }
  }
  if(Array.isArray(o.tree)&&o.tree.length)o.tree=[]
  delete o.prestige
  if(jade>0){o.jade=metaInt(o.jade)+jade;o.refund=metaInt(o.refund)+jade;o.chartRefund=metaInt(o.chartRefund)+jade}
 },
 // 5->6: hero levels are bought with Jade and Bone-Tempering Pills, and stars reset (the owner, 22 December 2026).
 // Every hero goes back to level 1 and one star, keeping recruited and any other field. Paid back: 30% of what the new
 // prices ask for the levels it had (Jade 57 L + 100 and pills 7 + floor(L / 3) for level L to L + 1, each share
 // rounded down), 30% of the Jade its stars cost (rounded down), and of the shards its stars cost a fifth (rounded
 // down) as shards and the rest as pills. The numbers are frozen here (SaveClean._step 5 is its twin). heroRefund
 // {jade, pills, shards} and heroNotice 1 tell the lobby, once, when anything was paid back.
 5:o=>{
  if(!Array.isArray(o.heroes))return
  const SH=[10,20,40,80],JD=[50,150,1500,4000]
  let jade=0,pills=0,shards=0,any=false
  o.heroes=o.heroes.map(raw=>{
   if(!raw||typeof raw!=='object'||Array.isArray(raw))return raw
   const stars=metaInt(raw.stars,1,1,5),level=metaInt(raw.level,1,1,stars*10)
   let lj=0,lp=0,ss=0,sj=0
   for(let L=1;L<level;L++){lj+=57*L+100;lp+=7+Math.floor(L/3)}
   for(let k=1;k<stars;k++){ss+=SH[k-1];sj+=JD[k-1]}
   const back=Math.floor(ss/5)
   jade+=Math.floor(lj*0.3)+Math.floor(sj*0.3);pills+=Math.floor(lp*0.3)+ss-back;shards+=back
   if(level>1||stars>1)any=true
   return Object.assign({},raw,{level:1,xp:0,stars:1,shards:metaInt(raw.shards)+back})
  })
  if(!any)return
  o.jade=metaInt(o.jade)+jade;o.pills=metaInt(o.pills)+pills
  o.heroRefund={jade,pills,shards};o.heroNotice=1
 },
 // 6->7: every hero's shards become a tenth as its shards and two fifths as the account's pills; the rest is gone.
 // A hero at five stars takes two pills for each shard of its tenth instead (SaveClean.convert_shards).
 6:o=>{
  if(!Array.isArray(o.heroes))return
  let from=0,kept=0,pills=0
  o.heroes=o.heroes.map(raw=>{
   if(!raw||typeof raw!=='object'||Array.isArray(raw))return raw
   const s=metaInt(raw.shards),top=metaInt(raw.stars)>=5,keep=Math.floor(s*0.1)
   from+=s;pills+=Math.floor(s*0.4)
   if(top)pills+=keep*2;else kept+=keep
   return Object.assign({},raw,{shards:top?0:keep})
  })
  if(from<=0)return
  o.pills=metaInt(o.pills)+pills
  o.shardRefund={from,shards:kept,pills};o.shardNotice=1
 }
})`
// The prices of a slot's upgrades (the owner, 21 December 2026: the slot holds the level, so its price cannot
// depend on the item worn there, or a cheap item would be worn to upgrade): level L to L + 1 costs
// stones * (L + 1) Spirit Stones and jade * (L + 1) Jade, up to plus_max. stones is what a Legendary item paid
// (4 x (rarity + 1) = 20), jade what a tier 5 item paid (5 x tier = 25). account_data.cjs writes them to account.json.
const PORT_SLOT = { stones: 20, jade: 25 }

// SaveClean.old_chart: a save without chartRefund comes from the JavaScript game, whatever its version. Its rank
// then is kept (PORT_PERKS redrew the ranks): legacyRank, so every Ascent map and vow the old table gave there stays
// open (account.json ranks.legacy), and rankNotice: 1 when that rank had stat bonuses (rank 5 on, now points of the
// chart), for the lobby's notice, and portNotice: 1, the lobby's welcome to a player of the browser game. Its old chart's points are refunded, each at its old price, the list emptied, the
// Jade to jade and refund, and chartRefund written (the Jade given back; 0 with no points).
const OLD_CHART = `o=>{
  if(typeof o.chartRefund==='number'&&isFinite(o.chartRefund))return
  const k=__rankOf(metaInt(o.fame));o.legacyRank=k;o.portNotice=1;if(k>=__oldBonusFrom)o.rankNotice=1
  let jade=0
  if(Array.isArray(o.tree)&&o.tree.length){
   for(const id of new Set(o.tree.filter(id=>typeof id==='string')))if(Object.hasOwn(__oldCost,id))jade+=__oldCost[id]
   o.tree=[]
   if(jade>0){o.jade=metaInt(o.jade)+jade;o.refund=metaInt(o.refund)+jade}
  }
  o.chartRefund=jade
 }`

function port(ctx, run) {
  const data = path.join(__dirname, '..', '..', '..', 'godot', 'data', 'account')
  if (run('metaV') !== JS_V) throw new Error('account_ref: the JavaScript game reads save version ' + run('metaV') +
    '; the port\'s own steps start at version ' + JS_V + ' and must be renumbered')
  const old = JSON.parse(fs.readFileSync(path.join(data, 'chart_v1.json'), 'utf8'))
  ctx.__oldCost = Object.fromEntries(old.nodes.map(n => [n.id, n.cost]))
  ctx.__chart = JSON.parse(fs.readFileSync(path.join(data, 'chart.json'), 'utf8'))
  ctx.__v2 = JSON.parse(fs.readFileSync(path.join(data, 'chart_v2.json'), 'utf8'))
  run('treeNodes.length=0;treeNodes.push(...__chart.nodes);treeIndex.clear();for(const n of treeNodes)treeIndex.set(n.id,n)')
  run(`var __portV=${PORT_V},__portSteps=${PORT_STEPS},__oldChart=${OLD_CHART},__fresh=metaFresh;metaFresh=function(){return Object.assign(__fresh(),{chartRefund:0})};var __rankOf=function(f){let k=-1;realms.forEach((r,i)=>{if(f>=r[0])k=i});return k};metaUp=function(old){const o=Object.assign({v:0},old)
   for(let n=metaVer(o);n<__portV;n++)(n<metaV?metaSteps[n]:__portSteps[n])(o)
   __oldChart(o)
   o.v=Math.max(__portV,metaVer(old));return o}
   // legacyRank is never above the rank the account's own Renown gives (SaveClean.restore).
   var __restore=metaRestore;metaRestore=function(raw){const a=__restore(raw)
    if(typeof a.legacyRank==='number'&&isFinite(a.legacyRank)){const k=__rankOf(a.fame);if(a.legacyRank>k)a.legacyRank=k}
    return a}`)
  portRanks(ctx, run)
  portPrestige(ctx, run)
  portSlots(ctx, run)
  portGear(ctx, run)
  portEndless(ctx, run)
  portLevels(ctx, run)
}

// Hero levels bought with Jade and Bone-Tempering Pills (the owner, 22 December 2026; account_actions.gd level_buy,
// run_bank.gd bank, save_clean.gd). Keep it equal to the GDScript, step for step.
//   pills: one pool for the account (metaFresh writes 0, metaRestore cleans it, last).
//   Runs give no hero experience (gainHeroXp does nothing); level L to L + 1 costs jade_per L + jade_base Jade and
//   pills_base + floor(L / pills_div) pills (__levelBuy), up to the level cap (10 a star).
//   Shards drop at a fifth (floor(n / shard_div) of what a run's loot, a bounty or the daily bonus gave; rank gifts
//   and Echoes are unchanged), and pills drop where shards did, one for each shard the old rules gave, times the
//   hero's pills found (heroXpMul, the chart's old hero-experience points) and the run's tune heroXp (the vows): the
//   run's pills are floor(shards x heroXpMul x heroXp); a bounty's and the bonus's are their old shards.
const PORT_LEVELS = { jade_per: 57, jade_base: 100, pills_base: 7, pills_div: 3, shard_div: 5, max_star_pills: 2 }
// The starting weapon (the owner, 22 December 2026): each hero picks one of its three weapons before a stage, the
// signature always open, the second at 3 stars, the third at 5; it starts one rank higher at 2 stars and again at 4
// (rank_cap at most). Signature Drills (the chart's rank_sig) gives the starting weapon sig_dmg % damage and
// sig_haste % attack speed. Read by the port only (HeroBuild, the lobby, the fight); the JavaScript game has none.
const PORT_START = { rank_cap: 3, rank_at: [2, 4], sig_dmg: 8, sig_haste: 5,
  heroes: [[['sword', 1], ['spirit', 3], ['needle', 5]], [['fan', 1], ['ribbon', 3], ['parasol', 5]],
    [['staff', 1], ['quake', 3], ['lantern', 5]], [['daggers', 1], ['shade', 3], ['thorn', 5]],
    [['guqin', 1], ['chord', 3], ['hush', 5]], [['brush', 1], ['loop', 3], ['writ', 5]],
    [['ringdao', 1], ['ram', 3], ['parry', 5]]].map(ws => ws.map(([id, stars]) => ({ id, stars }))) }
function portLevels(ctx, run) {
  ctx.__lv = PORT_LEVELS
  ctx.__start = PORT_START
  run(`STATS.heroXp.name='Pills found'
   var __lvJade=L=>__lv.jade_per*L+__lv.jade_base,__lvPills=L=>__lv.pills_base+Math.floor(L/__lv.pills_div)
   var __fresh6=metaFresh;metaFresh=function(){return Object.assign(__fresh6(),{pills:0})}
   var __restore6=metaRestore;metaRestore=function(raw){const a=__restore6(raw);a.pills=metaInt(a.pills);return a}
   gainHeroXp=function(){return 0}
   var __levelBuy=function(i){
    const h=account.heroes[i]
    if(!h||h.level>=levelCap(h))return false
    const j=__lvJade(h.level),q=__lvPills(h.level)
    if(account.jade<j||account.pills<q)return false
    const before={level:h.level,stars:h.stars}
    account.jade-=j;account.pills-=q;h.level++
    // The arts the new level opens are marked New, as a star's are (hall.js hallAscend).
    artArsFresh(artUnlocksBetween(i,before,h).map(d=>d.id))
    save();return true}
   // The starting weapon chosen on the hero page (AccountActions.start_pick): one of the hero's three, open at its
   // stars, kept in the hero's start field (metaHero keeps fields it does not know).
   var __startPick=function(i,id){
    const h=account.heroes[i],row=__start.heroes[i]
    if(!h||!row)return false
    const w=row.find(x=>x.id===id)
    if(!w||h.stars<w.stars||h.start===id)return false
    h.start=id;save();return true}
   // The whole shards hero record h gets for n dropped ones (AccountActions.shard_give): the old shards a fifth
   // leaves over are kept in h.shardPart and count towards the next, so nothing is lost to rounding.
   var __shardGive=function(h,n){const d=__lv.shard_div,t=metaInt(h.shardPart,0,0,d-1)+n,g=Math.floor(t/d)
    h.shardPart=t-g*d;return g}
   // A hero at five stars takes max_star_pills pills for each shard it holds (AccountActions.spill_max_shards),
   // wherever shards are given or the fifth star is reached.
   var __spill=function(){let p=0
    for(const h of account.heroes)if(h&&typeof h==='object'&&!Array.isArray(h)&&h.stars>=5&&h.shards>0){p+=h.shards*__lv.max_star_pills;h.shards=0}
    if(p>0)account.pills+=p;return p}
   var __cb6=claimBounty;claimBounty=function(b){const hero=__cb6(b)
    if(hero!=null){const n=bountyReward.shards,h=account.heroes[hero];h.shards+=__shardGive(h,n)-n;account.pills+=n;__spill()}
    return hero}
   var __cbo6=claimBonus;claimBonus=function(){const r=__cbo6()
    if(r){const h=account.heroes[r.hero];h.shards+=__shardGive(h,5)-5;account.pills+=5;__spill()}
    return r}
   var __asc7=ascend;ascend=function(i){const ok=__asc7(i);if(ok)__spill();return ok}
   var __rgs7=rankGiveShards;rankGiveShards=function(n,only){const t=__rgs7(n,only);__spill();return t}
   // game.js runBank, for the bank suite (call after runBank is loaded): the loot's shards cut, the pills paid.
   var __portRunBank=function(){const __rb=runBank;runBank=function(won,r){
    const l=run.loot;let n=0
    for(let i=0;i<l.shards.length;i++){const g=l.shards[i],h=account.heroes[i];n+=g
     l.shards[i]=g>0&&h&&typeof h==='object'&&!Array.isArray(h)?__shardGive(h,g):Math.floor(g/__lv.shard_div)}
    let spill=0
    for(let i=0;i<l.shards.length;i++){const h=account.heroes[i]
     if(h&&typeof h==='object'&&!Array.isArray(h)&&h.stars>=5){spill+=l.shards[i]*__lv.max_star_pills;l.shards[i]=0}}
    __rb(won,r)
    const got=Math.floor(n*(p.heroXpMul||1)*runTune.heroXp)+spill
    account.pills+=got;r.pills=got}}`)
}

// The gear rules of 21 December 2026 (godot/data/account/gear.json; account_gear.gd, account_rolls.gd, the item
// cleaner and restore of save_clean.gd, hero_build.gd's crit cap). Keep it equal to the GDScript, step for step: the
// same draws in the same order, the same sums in the same order.
function portGear(ctx, run) {
  ctx.__gear = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'godot', 'data', 'account', 'gear.json'), 'utf8'))
  // The fight's run lengths merit's caps are made from (account_content.gd stage_secs, floor_secs).
  ctx.__fightNum = (file, key) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'godot', 'data', 'fight', file + '.json'), 'utf8'))[key]
  // merit's caps: the stage's length (rules.json pace.run_length when the pace is on) and the Ascent mode's floor.
  const __rules = ctx.__fightNum('rules', 'pace') || {}
  ctx.__stageSecs = __rules.on ? __rules.run_length : ctx.__fightNum('rules', 'run_length')
  ctx.__floorSecs = (ctx.__fightNum('ascent', 'mode') || {}).wave
  run(`var __tierUp=[];{let x=1;for(let i=0;i<__gear.tier_max;i++){__tierUp.push(x);x*=__gear.tier_growth}}
   function __tierF(t){return __tierUp[Math.min(__tierUp.length-1,Math.max(0,Math.trunc(t)-1))]}
   function __stageTier(n){return 1+Math.floor(Math.max(0,n-1)/__gear.stages_per_tier)}
   function __bestTier(){let b=1;stages.forEach((_,k)=>{if(stageUnlocked(k))b=Math.max(b,__stageTier(k+1))});return b}
   // A rarity on the merit level's row of odds (one draw), and where a substat lands in its range (skew).
   function __rollRarity(level){
    const odds=__gear.merit.odds,row=odds[Math.min(odds.length-1,Math.max(0,Math.trunc(level)-1))],r=Math.random()*100
    let sum=0,top=0
    for(let i=0;i<row.length;i++){const p=row[i];if(p>0)top=i;sum+=p;if(r<sum)return i}
    return top
   }
   function __subRoll(rarity){
    const skew=Math.trunc(__gear.rarities[rarity].skew)
    if(skew===0)return 1
    let x=Math.random()
    for(let i=0;i<Math.abs(skew)-1;i++){const y=Math.random();x=skew>0?Math.max(x,y):Math.min(x,y)}
    return x
   }
   function __makeItem(tierIn,level=1,min=0){
    const g=__gear,s=pick(slots),t=Math.floor(tierIn)
    const tier=Math.min(g.tier_max,Math.max(1,t||1))
    const rarity=Math.min(g.rarities.length-1,Math.max(min,__rollRarity(level)))
    const [lo,hi]=g.rarities[rarity].subs
    let want=lo
    if(hi>lo)want=lo+Math.floor(Math.random()*(hi-lo+1))
    const main=g.main[s.id][0],pool=Object.keys(g.subs).filter(k=>k!==main&&__portSlotOk(k,s.id)),subs=[]
    while(subs.length<want&&pool.length){
     const k=pool.splice(Math.floor(Math.random()*pool.length),1)[0],[a,b]=g.subs[k]
     subs.push([k,+(a+(b-a)*__subRoll(rarity)).toFixed(2)])
    }
    const id=account.nextId++
    const item={id,slot:s.id,rarity,tier,plus:0,spent:0,affixes:[],subs,name:pick(s.bases)}
    if(rarity>=g.unique_from){const u=pick(uniques[s.id]);item.unique=u.id;item.name=u.name}
    return item
   }
   makeItem=function(tier,level,min){return __makeItem(tier,level,min)}
   // The main stat from the slot, the tier and the level; the substats as they are; a stat's cap.
   function __gearStats(it,L){
    const out={},m=__gear.main[it.slot]
    const rm=__gear.rarity_main
    out[m[0]]=m[1]*__tierF(it.tier)*(1+__gear.slot_step*L)*rm[Math.min(rm.length-1,Math.max(0,Math.trunc(it.rarity)))]
    if(Array.isArray(it.subs))for(const [k,v] of it.subs)out[k]=(out[k]||0)+v
    for(const k of Object.keys(out))if(Object.hasOwn(STATS,k)&&typeof STATS[k].cap==='number')out[k]=Math.min(STATS[k].cap,out[k])
    return out
   }
   __itemStatsAt=function(it,L){return __gearStats(it,L)}
   itemStats=function(it){return __gearStats(it,__slotLv(account,it.slot))}
   // An item from before, made new in place (gear.json old.about).
   function __convertOld(it,plus){
    const muls=__gear.old.rarity_mul,m=muls[Math.min(muls.length-1,Math.max(0,Math.trunc(it.rarity)))]*tierMul(it.tier)
    const subs=it.affixes.map(([k,f])=>[String(k),STATS[k].roll*m*f*metaPlusAffix(plus)])
    const mk=(__gear.old.main_moved||{})[it.slot]
    if(mk!==undefined){
     const mv=STATS[mk].roll*2*m*metaPlusMain(plus)
     let merged=false
     for(const a of subs)if(a[0]===mk){a[1]=a[1]+mv;merged=true}
     if(!merged)subs.unshift([mk,mv])
    }
    let t=1
    while(__tierF(t)<m&&t<__tierUp.length)t++
    it.oldTier=it.tier;it.tier=t;it.affixes=[];it.subs=subs
   }
   function __subsClean(raw,slot){
    const out=[]
    for(const e of raw){
     if(out.length>=__gear.subs_most)break
     if(!Array.isArray(e))continue
     const k=e[0],v=e[1]
     if(typeof k!=='string'||!Object.hasOwn(__gear.subs,k)||!__portSlotOk(k,slot))continue
     if(typeof v!=='number'||!Number.isFinite(v))continue
     out.push([k,Math.min(__gear.sub_max,Math.max(0,v))])
    }
    return out
   }
   var __gMetaItem=metaItem
   metaItem=function(raw){
    const it=__gMetaItem(raw)
    if(!it)return it
    const o=metaObj(raw)
    if(Array.isArray(o.subs)){
     it.rarity=metaInt(o.rarity,0,0,__gear.rarities.length-1);it.tier=metaInt(o.tier,1,1,__gear.tier_max)
     it.subs=__subsClean(o.subs,it.slot);it.affixes=[]
    }
    return it
   }
   var __gRestore=metaRestore;metaRestore=function(raw){const a=__gRestore(raw)
    let any=false
    for(const it of a.bag)if(!Array.isArray(it.subs)){__convertOld(it,__slotLv(a,it.slot));any=true}
    if(any)a.slotNotice=1
    return a}
   __salvageValue=it=>__gear.rarities[it.rarity].salvage
   storeItem=function(it){
    if(account.bag.length>=__gear.bag_cap){account.stones+=__salvageValue(it);return false}
    it.fresh=true;account.bag.push(it);return true
   }
   var __gBuild=buildHero;buildHero=function(i,off){const p=__gBuild(i,off);p.crit=Math.min(__gear.crit_start_cap,p.crit);p.haste=Math.min(__gear.haste_start_cap,p.haste);return p}
   claimBonus=function(){
    const d=daily()
    if(d.bonus||!d.list.every(b=>b.claimed))return null
    d.bonus=true
    const item=__makeItem(__bestTier(),__gear.merit.bonus_level,3),hero=randomShardHero(),stored=storeItem(item)
    account.heroes[hero].shards+=5
    save();return {item,hero,stored}
   }
   rankGiveItem=function(min){
    const it=__makeItem(__bestTier(),1,min),kept=storeItem(it)
    return (min>=4?'a Legendary':'an Epic')+' '+(it.name||'item')+(kept?'':' (bag full: salvaged into Spirit Stones)')
   }`)
}

// Gear upgrades on the slots (godot/account/account_gear.gd, account_actions.gd enhance_slot, save_clean.gd
// old_gear; the owner, 21 December 2026). Keep it equal to the GDScript, step for step.
//   slotPlus: {slot id: level 0..10}, every slot in slot order. metaFresh writes it with zeros.
//   __oldGear(a), for a cleaned account without slotPlus (not a plain object): each slot's level is the highest
//   plus of the bag's items of that slot; the item that gave it (the worn one when it has that plus, else the first
//   in the bag) counts as moved to the slot, and every other item's enhancing is paid back at enhanceCost's prices
//   (Spirit Stones to stones, Jade to jade). Written: slotPlus, slotRefund {stones, jade}, and slotNotice: 1 when any
//   item had a plus (the lobby's notice). Items keep their plus and spent, which nothing reads any more. The refund
//   belongs to the save step 2->3: a save read at version 3 or more gets its levels made again and is paid nothing.
function portSlots(ctx, run) {
  run(`var __slotPrice=${JSON.stringify(PORT_SLOT)}
   function __slotPlain(v){return !!v&&typeof v==='object'&&!Array.isArray(v)}
   function __slotClean(v){const o=metaObj(v),out={};for(const s of slotIds)out[s]=metaInt(o[s],0,0,10);return out}
   function __slotLv(acc,s){return __slotPlain(acc&&acc.slotPlus)?metaInt(acc.slotPlus[s],0,0,10):0}
   function __slotCost(L){return {stones:__slotPrice.stones*(L+1),jade:__slotPrice.jade*(L+1)}}
   function __itemSpent(it){let stones=0,jade=0;for(let p=0;p<it.plus;p++){const c=enhanceCost(Object.assign({},it,{plus:p}));stones+=c.stones;jade+=c.jade}return {stones,jade}}
   function __oldGear(a,refund){
    const lv={},kept={}
    for(const s of slotIds)lv[s]=0
    let stones=0,jade=0,any=false
    for(const it of a.bag){
     if(!(it.plus>0))continue
     any=true
     const c=__itemSpent(it),k=kept[it.slot],worn=a.equip[it.slot]===it.id
     stones+=c.stones;jade+=c.jade
     if(!k||it.plus>k.it.plus||(it.plus===k.it.plus&&worn&&!k.worn))kept[it.slot]={it,c,worn}
    }
    for(const s of slotIds)if(kept[s]){lv[s]=kept[s].it.plus;stones-=kept[s].c.stones;jade-=kept[s].c.jade}
    if(!refund){stones=0;jade=0;any=false}
    a.stones+=stones;a.jade+=jade
    a.slotPlus=lv;a.slotRefund={stones,jade}
    if(any)a.slotNotice=1
   }
   var __slRestore=metaRestore;metaRestore=function(raw){const a=__slRestore(raw)
    if(__slotPlain(a.slotPlus))a.slotPlus=__slotClean(a.slotPlus);else __oldGear(a,metaVer(raw)<3)
    return a}
   var __slFresh=metaFresh;metaFresh=function(){return Object.assign(__slFresh(),{slotPlus:__slotClean({})})}
   // An item counts at its slot's level.
   var __slItemStats=itemStats;itemStats=function(it){return __slItemStats(Object.assign({},it,{plus:__slotLv(account,it.slot)}))}
   // The item's stats at a level of its own choosing (the lobby's base stats: level 0).
   function __itemStatsAt(it,L){return __slItemStats(Object.assign({},it,{plus:L}))}
   // One more level for the slot, for its stones and Jade; the day's forge bounty counts it.
   function __slotEnhance(s){
    if(!slotIds.includes(s))return false
    const L=__slotLv(account,s),c=__slotCost(L)
    if(L>=10||account.stones<c.stones||account.jade<c.jade)return false
    account.stones-=c.stones;account.jade-=c.jade
    if(!__slotPlain(account.slotPlus))account.slotPlus=__slotClean({})
    account.slotPlus[s]=L+1
    track('forge',1);save();return true
   }
   // Salvage pays the rarity's stones: the stones spent enhancing an item were refunded with the move to the slots.
   var __salvageValue=it=>[2,5,12,30,80][it.rarity]
   salvage=function(it){
    if(!account.bag.includes(it)||isEquipped(it)||it.locked)return 0
    account.bag=account.bag.filter(x=>x!==it)
    const n=__salvageValue(it);account.stones+=n
    save();return n
   }
   storeItem=function(it){
    if(account.bag.length>=bagCap){account.stones+=__salvageValue(it);return false}
    it.fresh=true;account.bag.push(it);return true
   }`)
}

// The endless stages (godot/account/account_progress.gd stage_unlocked, save_clean.gd; the owner, 21 December
// 2026: "players must clear the previous stage before continuing on"), which the JavaScript game does not have:
// every stage after the first needs the one before it cleared (or its own master beaten once), the first
// PORT_ENDLESS.ranked stages a rank above it as well; the stages past the sixth keep their Tribulations in the save
// while each is cleared, up to PORT_ENDLESS.stage_max stages.
const PORT_ENDLESS = { ranked: 6, stage_max: 1000 }
function portEndless(ctx, run) {
  ctx.__portEndless = PORT_ENDLESS
  run(`stageUnlocked=function(i){if(!i)return true;if(i<0||i>=__portEndless.stage_max)return false
    if(i<__portEndless.ranked&&!(rankIndex()>i))return false
    const p=account.peril;return (p[i-1]||0)>=1||(p[i]||0)>=1}
   var __enRestore=metaRestore;metaRestore=function(raw){const a=__enRestore(raw)
    const old=raw&&typeof raw==='object'?raw.peril:null
    if(Array.isArray(old))for(let i=a.peril.length;i<Math.min(old.length,__portEndless.stage_max);i++){
     const v=metaInt(old[i],0,0,10);if(!(v>=1))break;a.peril.push(v)}
    return a}
   __bestTier=function(){const n=Math.min(Math.max(stages.length,account.peril.length+1),__portEndless.stage_max)
    let t=0;for(let i=0;i<n;i++)if(stageUnlocked(i))t=i;return __stageTier(t+1)}`)
}

// The Meridian Chart's prestige layers (godot/account/chart_prestige.gd, the owner, 21 December 2026), which the
// JavaScript game does not have: chart.json "prestige", one optional saved field "prestige" ({branch id: {done, cur}}),
// their stats added to treeTotals, their Jade to treeSpent, closed by treeRespec, cleaned by metaRestore, bought by
// __prestigeBuy(bid, pid) (AccountActions.prestige_buy). Keep it equal to the GDScript, step for step.
function portPrestige(ctx, run) {
  ctx.__prest = ctx.__chart.prestige
  ctx.__prestBranches = ctx.__chart.branches.map(b => b.id)
  // Armor counts as more health in the Power figure (HeroBuild.power): max / (1 - its share of a hit of armor_flat_hit).
  ctx.__prPow = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'godot', 'data', 'account', 'account.json'), 'utf8')).rules.power
  run(`var __pr=(function(){
   const P=__prest,ids=P.branches.map(b=>b.id),firsts={},maxes={}
   const br=bid=>P.branches.find(b=>b.id===bid)||null
   const bindex=bid=>__prestBranches.indexOf(bid)
   const pts=bid=>(br(bid)||{points:[]}).points
   const pt=(bid,pid)=>pts(bid).find(p=>p.id===pid)||null
   const nice=x=>{if(!Number.isFinite(x))return Infinity;let p=1;while(x/p>=100)p*=10;return Math.round(x/p)*p}
   const costOf=(f,tier)=>{let x=f;for(let i=0;i<tier;i++)x*=P.cost.growth;return nice(x)}
   function first(bid,layer){
    if(layer<1||!br(bid))return Infinity
    if(!firsts[bid]){const b=bindex(bid);let dear=0;for(const n of treeNodes)if(n.branch===b)dear=Math.max(dear,n.cost);firsts[bid]=[nice(P.cost.start*dear)]}
    const list=firsts[bid]
    while(list.length<layer)list.push(nice(P.cost.step*list[list.length-1]))
    return list[layer-1]
   }
   const cost=(bid,layer,pid)=>costOf(first(bid,layer),pt(bid,pid).tier)
   const layerCost=(bid,layer)=>{let s=0;const f=first(bid,layer);for(const p of pts(bid))s+=costOf(f,p.tier);return s}
   function maxLayers(bid){
    if(!br(bid))return 0
    if(!(bid in maxes)){let base=0;for(const n of treeNodes)base+=n.cost;const limit=(Number.MAX_SAFE_INTEGER-base)/ids.length;let sum=0,n=0
     while(n<1000){sum+=layerCost(bid,n+1);if(!(sum<=limit))break;n++}
     maxes[bid]=n}
    return maxes[bid]
   }
   const fadeAt=(v,layer)=>{let x=v;for(let i=0;i<layer-1;i++)x*=P.fade;return Math.floor(x*10)/10}
   const riseAt=(v,k,layer)=>{let x=v;for(let i=0;i<layer-1;i++)x*=k;return Math.floor(x*10)/10}
   function pointStats(p,layer){const out=Object.assign({},p.stats);const R=metaObj(P.rise);for(const k of Object.keys(out))if(Object.prototype.hasOwnProperty.call(R,k))out[k]=riseAt(out[k],+R[k],layer);for(const [k,v] of Object.entries(metaObj(p.fade))){const f=fadeAt(v,layer);if(f>0)out[k]=f}return out}
   const ownedOf=acc=>new Set(['root',...(Array.isArray(acc.tree)?acc.tree:[]).filter(id=>typeof id==='string'&&treeIndex.has(id))])
   function baseDone(acc,bid,own){const b=bindex(bid);if(b<0||!br(bid))return false;const o=own||ownedOf(acc);return treeNodes.every(n=>n.branch!==b||o.has(n.id))}
   function entry(acc,bid){const e=metaObj(metaObj(acc.prestige)[bid]);return {done:e.done?+e.done:0,cur:Array.isArray(e.cur)?e.cur:[]}}
   function state(acc,bid,pid){
    const p=pt(bid,pid);if(!p||!baseDone(acc,bid))return 'locked'
    const e=entry(acc,bid);if(e.done>=maxLayers(bid))return 'locked'
    if(e.cur.includes(pid))return 'owned'
    if(p.tier===0)return 'open'
    return p.links.some(o=>e.cur.includes(o))?'open':'locked'
   }
   const add=(out,st)=>{for(const [k,v] of Object.entries(st))out[k]=+((out[k]||0)+v).toFixed(2)}
   function addTotals(acc,out){
    if(!acc.prestige||typeof acc.prestige!=='object'||Array.isArray(acc.prestige))return
    for(const bid of ids){const e=entry(acc,bid)
     for(let l=1;l<=e.done;l++)for(const p of pts(bid))add(out,pointStats(p,l))
     for(const pid of e.cur)add(out,pointStats(pt(bid,String(pid)),e.done+1))}
   }
   function spent(acc){
    let jade=0
    if(!acc.prestige||typeof acc.prestige!=='object'||Array.isArray(acc.prestige))return jade
    for(const bid of ids){const e=entry(acc,bid)
     for(let l=1;l<=e.done;l++)jade+=layerCost(bid,l)
     for(const pid of e.cur)jade+=cost(bid,e.done+1,String(pid))}
    return jade
   }
   function reachable(bid,v){
    const known=[]
    if(Array.isArray(v))for(const id of v)if(typeof id==='string'&&!known.includes(id)&&pt(bid,id))known.push(id)
    const reach=new Set(),todo=[]
    for(const id of known)if(pt(bid,id).tier===0){reach.add(id);todo.push(id)}
    while(todo.length){const id=todo.pop();for(const o of pt(bid,id).links)if(known.includes(o)&&!reach.has(o)){reach.add(o);todo.push(o)}}
    return known.filter(id=>reach.has(id))
   }
   function clean(v,acc){
    if(!v||typeof v!=='object'||Array.isArray(v))return null
    const own=ownedOf(acc),out={}
    for(const bid of ids){
     const e=metaObj(v[bid])
     if(!Object.keys(e).length||!baseDone(acc,bid,own))continue
     const top=maxLayers(bid)
     let done=metaInt(e.done,0,0,top),cur=done<top?reachable(bid,e.cur):[]
     if(cur.length===pts(bid).length){done+=1;cur=[]}
     if(done>0||cur.length)out[bid]={done,cur}
    }
    return Object.keys(out).length?out:null
   }
   return {ids,pts,cost,first,layerCost,maxLayers,state,entry,addTotals,spent,clean}
  })()
  var __prPower=power;power=function(p){const af=p.armorFlat||0,w=__prPow;if(!(af>0))return __prPower(p)
   return __prPower(Object.assign({},p,{max:p.max/(1-Math.min(w.armor_flat_cap,af/(af+w.armor_flat_k*w.armor_flat_hit)))}))}
  var __prTotals=treeTotals;treeTotals=function(){const out=__prTotals();__pr.addTotals(account,out);return out}
  var __prSpent=treeSpent;treeSpent=function(){return __prSpent()+__pr.spent(account)}
  treeRespec=function(){const jade=treeSpent();account.jade+=jade;account.tree=[];delete account.prestige;save();return jade}
  var __prRestore=metaRestore;metaRestore=function(raw){const a=__prRestore(raw)
   if(Object.hasOwn(a,'prestige')){const pr=__pr.clean(a.prestige,a);if(pr==null)delete a.prestige;else a.prestige=pr}
   return a}
  function __prestigeBuy(bid,pid){
   if(__pr.state(account,bid,pid)!=='open')return false
   const e=__pr.entry(account,bid),cost=__pr.cost(bid,e.done+1,pid)
   if(!(account.jade>=cost))return false
   account.jade-=cost
   let done=e.done,cur=[...e.cur,pid]
   if(cur.length===__pr.pts(bid).length){done+=1;cur=[]}
   if(!account.prestige||typeof account.prestige!=='object'||Array.isArray(account.prestige))account.prestige={}
   account.prestige[bid]={done,cur}
   account.prestige=__pr.clean(account.prestige,account)
   save();return true
  }`)
}

// The unlocks each rank gives (by rank index; rank number = index + 1), replacing ranks.js's perks (the owner, 20 and
// 21 December 2026). The Ascent opens one stage at a time (ascentMaps: stages 0 .. n-1), first map first; the vows
// open one to three at a time, easiest first (vowOpen: the first n of PORT_VOW_ORDER); the vow limit (vowCap) rises
// to 30 by rank 17 and to every vow's highest degree at the last rank (no limit). An account upgraded from the
// JavaScript game keeps what the old table gave at its rank then (legacyRank, account.json ranks.legacy), so the
// Ascent and vows may open later here than they did there; every other unlock opens no later than it did.
const PORT_PERKS = {
 4: { ascent: true, ascentMaps: 1 },
 5: { vows: true, vowOpen: 2, vowCap: 8 },
 6: { vowOpen: 5 },
 7: { gifts: 4, ascentMaps: 2, vowCap: 12 },
 8: { vowOpen: 7 },
 9: { startGift: true, ascentMaps: 3 },
 10: { vowOpen: 8, vowCap: 16 },
 11: { vowOpen: 10 },
 12: { ascentMaps: 4, vowCap: 20 },
 13: { vowOpen: 12 },
 14: { ascentMaps: 5, vowCap: 24 },
 15: { vowOpen: 13 },
 16: { ascentMaps: 6, vowCap: 30 },
 17: { vowOpen: 14 },
 18: { vowOpen: 15 },
 19: { vowCap: 36 },
 20: { vowOpen: 16 },
 22: { vowCap: 44 },
 24: { vowOpen: 17 },
 25: { vowCap: 52 },
 27: { vowOpen: 18 },
 29: { vowCap: 'full' },
}
// The order the vows open in, by difficulty (points and effect): PORT_PERKS vowOpen counts along it.
const PORT_VOW_ORDER = ['iron', 'silk', 'thunder', 'swift', 'beggar', 'twin', 'rain', 'incense', 'bowl', 'wrath', 'pond',
  'hunted', 'blade', 'breath', 'stars', 'heart', 'robe', 'sealed']
// The peak vows, appended to vowDefs (set 5: no set of the old table opens them). Each switches off one pillar of the
// hero's growth for the run (PORT_PILLAR: buildHero leaves it out), so the fight needs no rule of its own.
const PORT_PEAK = [
 ['stars', { set: 5, name: 'Unlit Stars', glyph: '曜', deg: ['Your wanderer fights at one star in everything: health, damage, revives, the signature art, the star powers and the arts offered that need stars'], pts: [5] }],
 ['heart', { set: 5, name: 'Unlearned Heart', glyph: '心', deg: ["Your wanderer's level talents are forgotten this run"], pts: [6] }],
 ['robe', { set: 5, name: 'Plain Robe', glyph: '衣', deg: ['Worn gear gives nothing: no stats and no unique powers'], pts: [7] }],
 ['sealed', { set: 5, name: 'Sealed Meridians', glyph: '锁', deg: ['The Meridian Chart gives your wanderer nothing: no stats, no head starts and no ward'], pts: [8] }],
]
const PORT_PILLAR = { stars: 'stars', heart: 'talents', robe: 'gear', sealed: 'chart' }
// "Vow of the ..." for the peak vows that take "the" (vows.js vowThe).
const PORT_THE = ['stars', 'heart', 'robe']
// What each rank says it gives (realms' third column), by rank index.
const PORT_REWARDS = [
 'Bamboo Court and two wanderers', 'Shen Wu and his Sun Staff', 'Ember Pass · faster enemies, +25% Jade',
 'Moon Shrine · tougher enemies, +50% Jade', 'Reedmist Ferry · the Ascent opens on Bamboo Court',
 'Frostbell Monastery · Vows open: Iron Tide and Thin Silk · 8 points',
 "Jade Gate Frontier · vows: Thunder Sky, Swift Current and Beggar's Road",
 'Four gifts at every Ascent rest · the Ascent on Ember Pass · vow limit 12 points',
 'Vows: Twin Shadows and Night Rain',
 'The Ascent begins with a gift · the Ascent on Moon Shrine · once: 300 Spirit Stones',
 'Vow: Burning Incense · vow limit 16 points',
 'Vows: Empty Bowl and Wrathful Master · once: 10 shards for every recruited hero',
 'The Ascent on Reedmist Ferry · vow limit 20 points · once: 2,500 Jade',
 'Vows: Still Pond and The Hunted',
 'The Ascent on Frostbell Monastery · vow limit 24 points · once: an Epic item',
 'Vow: One Blade',
 'The Ascent on Jade Gate Frontier · vow limit 30 points',
 'Vow: Single Breath · once: 15 shards for every recruited hero',
 'Peak vow: Unlit Stars',
 'Vow limit 36 points',
 'Peak vow: Unlearned Heart',
 'Once: 600 Spirit Stones',
 'Vow limit 44 points',
 'Once: a Legendary item',
 'Peak vow: Plain Robe',
 'Vow limit 52 points',
 'Once: 5,000 Jade',
 'Peak vow: Sealed Meridians',
 'Once: 40 shards for every recruited hero and a Legendary item',
 'No vow limit · gold title · Echoes begin',
]
// The old table's stat bonuses, by rank index, in words (the lobby's notice names those a player had; they are
// points of the chart now). Checked against ranks.js: every rank that changed stats, and nothing else.
const PORT_OLD_BONUS = {
 4: 'The signature weapon started one level higher',
 5: 'Every run began with a Jade Bell in a bonus weapon slot',
 6: '+10% Jade from every run',
 9: '+1 reroll every run',
 11: 'Ascent rests healed 40%',
 12: '+5% Jade',
 14: 'Every run started under a qi ward',
 17: '+10% hero experience',
 18: 'One more free level-up at the start of every run',
 19: '+5% Renown',
 21: '+1 banish every run',
 23: '+8% loot chance',
 24: 'A fall in the Ascent kept 60% of the purse',
 25: '+15 health and +3% damage at the start of every run',
 26: 'Wind Step recharged 8% faster',
 27: 'The first Ascent rest of a run granted a revive',
 29: '+10% Jade, Renown and hero experience',
}
// The old table's perks kept for a legacyRank (ranks.js's own, with "ascent" as every stage's Ascent).
const LEGACY_KEYS = ['ascent', 'vows', 'vowSets', 'vowCap']
// The chart's stats that do what the ranks did (account.json "ranks" "chart"): the rank perks a chart stat adds to
// (a number: default + stat / 100; true or false: default or stat > 0), the run tunes a chart stat raises
// (tune *= 1 + stat / 100), the stat that starts a run under a ward, and the two the built hero reads.
const PORT_CHART = { perks: ['restHeal', 'fallKeep', 'ascLife'],
  tunes: { runJade: 'jade', runFame: 'fame', runHeroXp: 'heroXp', runLoot: 'loot' }, ward: 'wardStart',
  sig: 'sigStart', bell: 'bell' }
// The words for those stats (added to STATS, after every stat a gear roll can have, so no roll of the other slots
// changes). armorPen (armor penetration, the owner, 21 December 2026) is a gear roll itself, but only on the slots it
// lists (the charm, the one attack-stat slot) and at most cap percent an item (__portGear below).
const PORT_STATS = {
  sigStart: { name: 'Starting weapon rank', plural: 'Starting weapon ranks' },
  bell: { name: 'Jade Bell at the start' }, wardStart: { name: 'Qi ward at the start' },
  runJade: { name: 'Jade from every run', pct: true }, runFame: { name: 'Renown from every run', pct: true },
  runHeroXp: { name: 'Bone-Tempering Pills from every run', pct: true }, runLoot: { name: 'Loot chance', pct: true },
  restHeal: { name: 'Ascent rest healing', pct: true }, fallKeep: { name: 'Purse kept after an Ascent fall', pct: true },
  ascLife: { name: 'Revive at the first Ascent rest' },
  armorFlat: { name: 'Armor' },
  armorPen: { name: 'Armor penetration', pct: true, roll: 3, cap: 25, slots: ['charm'] },
}

function portRanks(ctx, run) {
  if (run('realms.length') !== PORT_REWARDS.length) throw new Error('account_ref: realms has ' + run('realms.length') + ' ranks; PORT_REWARDS has ' + PORT_REWARDS.length)
  // The peak vows, then the full total of every vow's highest degree (the last rank's limit, the reward's cap).
  ctx.__portPeak = PORT_PEAK
  run(`for(const [id,d] of __portPeak){if(Object.hasOwn(vowDefs,id))throw new Error('vow '+id+' exists');vowDefs[id]=d;vowIds.push(id)}
   for(const id of ${JSON.stringify(PORT_THE)})vowThe.add(id)
   var __vowFull=vowIds.reduce((n,id)=>n+Math.max(...vowDefs[id].pts),0)`)
  const full = run('__vowFull')
  const order = run('vowIds.slice().sort().join()')
  if (PORT_VOW_ORDER.slice().sort().join() !== order) throw new Error('account_ref: PORT_VOW_ORDER does not list every vow once')
  const perks = Object.fromEntries(Object.entries(PORT_PERKS).map(([k, p]) => [k, Object.assign({}, p, p.vowCap === 'full' ? { vowCap: full } : {})]))
  // The old table's stat bonuses: the ranks whose mods, run or Ascent perks changed stats, the ward's, and the three
  // buildHero and game.js read by index (the signature art at 4, the Jade Bell at 5, Sect Elder at 6).
  const had = JSON.parse(run(`JSON.stringify(Object.entries(rankTable).filter(([,v])=>v.mods||v.run||(v.perk&&${JSON.stringify(PORT_CHART.perks)}.some(k=>k in v.perk))).map(([k])=>+k).concat([4,5,6,rankWardAt]).sort((a,b)=>a-b))`))
  if (had.join() !== Object.keys(PORT_OLD_BONUS).join()) throw new Error('account_ref: PORT_OLD_BONUS is for ranks ' + Object.keys(PORT_OLD_BONUS) + '; the old table changed stats at ' + had)
  // The old table's Ascent and vow perks, for legacyRank; an unlock the port gives later than the JavaScript game
  // did is one of these (every other: refuse).
  const legacy = JSON.parse(run(`JSON.stringify(Object.entries(rankTable).filter(e=>e[1].perk).map(([k,v])=>({k:+k,perk:Object.fromEntries(Object.entries(v.perk).filter(([key])=>${JSON.stringify(LEGACY_KEYS)}.includes(key)))})).filter(r=>Object.keys(r.perk).length))`))
  for (const r of legacy) if (r.perk.ascent) r.perk.ascentMaps = run('stages.length')
  const js = JSON.parse(run('JSON.stringify(Object.fromEntries(Object.entries(rankTable).filter(e=>e[1].perk).map(e=>[e[0],e[1].perk])))'))
  const at = (perks, key, val) => Math.min(...Object.entries(perks).filter(([, p]) => p[key] !== undefined && (val === undefined || p[key] >= val)).map(([k]) => +k))
  for (const [k, p] of Object.entries(js)) for (const [key, val] of Object.entries(p)) {
    if (PORT_CHART.perks.includes(key) || LEGACY_KEYS.includes(key)) continue
    const v = typeof val === 'number' ? val : undefined
    if (!(at(perks, key, v) <= +k)) throw new Error('account_ref: the port opens ' + key + ' ' + val + ' later than rank ' + (+k + 1))
  }
  ctx.__portPerks = perks
  ctx.__portLegacy = legacy
  ctx.__portOldBonus = Object.entries(PORT_OLD_BONUS).map(([k, text]) => ({ k: +k, text }))
  ctx.__portVowOrder = PORT_VOW_ORDER
  ctx.__portPillar = PORT_PILLAR
  ctx.__oldBonusFrom = Math.min(...Object.keys(PORT_OLD_BONUS).map(Number))
  ctx.__portRewards = PORT_REWARDS
  ctx.__portChart = PORT_CHART
  ctx.__portStats = PORT_STATS
  run(`for(const k of Object.keys(rankTable)){const o=rankTable[k].once;delete rankTable[k];if(o)rankTable[k]={once:o}}
   for(const [k,perk] of Object.entries(__portPerks))rankTable[k]=Object.assign(rankTable[k]||{},{perk})
   Object.assign(rankDefaults,{ascentMaps:0,vowOpen:0})
   realms.forEach((r,k)=>{r[2]=__portRewards[k]})
   for(const [k,s] of Object.entries(__portStats))if(!Object.hasOwn(STATS,k))STATS[k]=s
   var __portWhole=k=>Math.max(0,Math.round(treeTotals()[k]||0))
   var __portBuild=buildHero
   // off: the pillars of growth a peak vow leaves out (PORT_PILLAR): 'stars' (one star), 'talents', 'gear', 'chart'.
   buildHero=function(i,off){
    off=off||[]
    const rank=rankIndex,gt=gearTotals,tt=treeTotals,h=account.heroes[i],stars=h.stars,tal=heroes[i].talents
    rankIndex=()=>-1
    if(off.includes('gear'))gearTotals=()=>({t:{},u:new Set()})
    if(off.includes('chart'))treeTotals=()=>({})
    if(off.includes('stars'))h.stars=1
    if(off.includes('talents'))heroes[i].talents=[]
    let p
    try{
     p=__portBuild(i)
     // The starting weapon's rank (PORT_START: one more at 2 and at 4 stars, rank_cap at most); Signature Drills
     // (the chart's sig points) give it damage and attack speed instead, only when owned (HeroBuild.build).
     p.sigStart=Math.min(__start.rank_cap,1+__start.rank_at.filter(s=>account.heroes[i].stars>=s).length)
     const dr=__portWhole(__portChart.sig)
     if(dr>0){p.sigDmg=__start.sig_dmg*dr;p.sigHaste=__start.sig_haste*dr}
     if(__portWhole(__portChart.bell)>0)p.startWith=['bell']
     // Armor (the chart's prestige layers), last and only when there is some (HeroBuild.build).
     const af=(gearTotals().t.armorFlat||0)+(treeTotals().armorFlat||0)
     if(af>0)p.armorFlat=af
     // Armor penetration (gear and the chart), only when there is some, as a share, at most build.armor_pen_max %.
     const ap=(gearTotals().t.armorPen||0)+(treeTotals().armorPen||0)
     if(ap>0)p.armorPen=Math.min(50,ap)/100
    }finally{rankIndex=rank;gearTotals=gt;treeTotals=tt;h.stars=stars;heroes[i].talents=tal}
    return p
   }
   // Gear stats that roll on some slots only (STATS[k].slots) and stop at a cap an item (STATS[k].cap): makeItem's
   // pool, itemStats and the cleaner's affixes (metaItem) follow them, as the port's AccountRolls, AccountGear and
   // SaveClean do. Every other stat is unchanged, so an item of another slot rolls as before.
   var __portRolls=k=>STATS[k].roll
   function __portSlotOk(k,slot){return !STATS[k].slots||STATS[k].slots.includes(slot)}
   makeItem=function(tier,luck=0,min=0,slot){
    const s=slotOf(slot)||pick(slots)
    tier=Math.max(1,Math.floor(tier)||1)
    const rarity=rollRarity(luck+tier*.08,min)
    const pool=Object.keys(STATS).filter(k=>__portRolls(k)&&k!==s.main&&__portSlotOk(k,s.id)),affixes=[]
    while(affixes.length<[0,1,2,3,3][rarity])
     affixes.push([pool.splice(Math.floor(Math.random()*pool.length),1)[0],+(.7+Math.random()*.6).toFixed(2)])
    const item={id:account.nextId++,slot:s.id,rarity,tier,plus:0,spent:0,affixes,name:pick(s.bases)}
    if(rarity===4){const u=pick(uniques[s.id]);item.unique=u.id;item.name=u.name}
    return item
   }
   var __portItemStats=itemStats
   itemStats=function(it){
    const out=__portItemStats(it)
    for(const k of Object.keys(out))if(Object.hasOwn(STATS,k)&&typeof STATS[k].cap==='number')out[k]=Math.min(STATS[k].cap,out[k])
    return out
   }
   var __portMetaItem=metaItem
   metaItem=function(raw){
    const it=__portMetaItem(raw)
    if(it)it.affixes=it.affixes.filter(a=>__portSlotOk(a[0],it.slot))
    return it
   }
   // The rank kept from the JavaScript game's table (save step 1->2), or -1.
   function __portLegacyRank(){const L=account.legacyRank;return typeof L==='number'&&Number.isFinite(L)?Math.floor(L):-1}
   // A run under Sealed Meridians: the chart's Ascent perks (restHeal, fallKeep, ascLife) count for nothing.
   var __portSealed=false
   var __portPerk=rankPerk
   rankPerk=function(key){
    let v=__portPerk(key)
    if(!__portSealed&&__portChart.perks.includes(key)){
     const t=treeTotals()[key]||0
     v=typeof rankDefaults[key]==='boolean'?(!!v||t>0):v+t/100
    }
    const L=__portLegacyRank()
    for(const r of __portLegacy)if(r.k<=L&&Object.hasOwn(r.perk,key)){const o=r.perk[key];v=typeof o==='boolean'?(!!v||o):Math.max(v,o)}
    return v
   }
   // The vows open one by one (PORT_VOW_ORDER), or by the old table's sets for a legacyRank.
   function __portVowOpen(id){const i=__portVowOrder.indexOf(id);return (i>=0&&i<rankPerk('vowOpen'))||vowDefs[id].set<=rankPerk('vowSets')}
   vowSworn=function(q){
    const on={}
    for(const id of vowIds){const d=account.vows.on[id];if(d&&__portVowOpen(id)&&vowAllowed(id,q))on[id]=d}
    return vowTrim(on,vowPerk('vowCap'))
   }
   vowBonus=function(P,won){
    P=Math.min(__vowFull,Math.max(0,P))
    return won?[1+.04*P,1+.04*P,1+.03*P,1+.02*P]:[1,1,1,1+.02*P]
   }
   hallActs.vowStep=arg=>{
    const [id,s]=String(arg).split(':'),def=vowDefs[id]
    if(!def)return
    const on=account.vows.on,cur=on[id]||0,next=Math.max(0,Math.min(def.pts.length,cur+(+s||0)))
    // Every open vow saved counts, whatever the hero, so switching heroes never lets the total pass the cap.
    const trial={};for(const v of vowIds){const d=on[v];if(d&&__portVowOpen(v))trial[v]=d}
    if(next)trial[id]=next;else delete trial[id]
    if(next>cur&&(!__portVowOpen(id)||!vowAllowed(id)||vowSum(trial)>vowPerk('vowCap'))){hallSay('error');return}
    if(next)on[id]=next;else delete on[id]
    save();hallRefresh();vowDialog()
   }
   // The saved vows' cleaner, with every vow's highest degree as the cap (it was 30, and 60 for a trial's best).
   metaExts.find(x=>x.key==='vows').clean=raw=>{
    const on={},seals={},src=metaObj(raw?.on),sl=metaObj(raw?.seals)
    for(const id of vowIds){
     const d=metaInt(src[id],0,0,vowDefs[id].pts.length);if(d)on[id]=d
     const s=metaInt(sl[id],0,0,vowDefs[id].pts.length);if(s)seals[id]=s
    }
    const b=Array.isArray(raw?.best)?raw.best:[]
    const best=[0,1,2,3,4,5].map(i=>metaInt(b[i],0,0,__vowFull))
    vowTrim(on,__vowFull)
    return {on,best,seals}
   }
   // The Ascent of the trial played: open on the first ascentMaps stages.
   ascOpen=function(){return stage<rankPerk('ascentMaps')}
   // The vows in force for a run, picked once on the hero built whole (as the Courtyard shows them for this hero),
   // or {} while the Vows are closed or asleep; the pillars their peak vows leave out.
   var __portRunDeg={}
   function __portPick(q){return !vowPerk('vows')||vowSleeps()?{}:vowSworn(q)}
   function __portOff(deg){return vowIds.filter(id=>deg[id]&&__portPillar[id]).map(id=>__portPillar[id])}
   // vows.js 'prestart' with the pick made in the ranks' 'prestart' (before it, on the whole hero): the hero is built
   // again without the pillars the peak vows leave out, and the listener reads that pick, not one on the new hero.
   function __portVowsPrestart(f){return function(){
    const deg=__portRunDeg,off=__portOff(deg)
    if(off.length)p=buildHero(chosen,off)
    const sw=vowSworn;vowSworn=()=>({...deg})
    try{return f.apply(this,arguments)}finally{vowSworn=sw}
   }}
   // The ranks' 'prestart': the run's vows picked, then the chart's run stats raise the tunes (none under Sealed
   // Meridians).
   function __portPrestart(){
    rankUi.start=rankIndex()
    __portSealed=false
    __portRunDeg=__portPick(p)
    __portSealed=__portOff(__portRunDeg).includes('chart')
    if(__portSealed)return
    const t=treeTotals()
    for(const [k,key] of Object.entries(__portChart.tunes))if(t[k])runTune[key]*=1+t[k]/100
   }
   function __portStart(){if(__portWhole(__portChart.ward)>0&&!__portSealed)p.ward=true}
   // The ranks' 'end': the run is over, the chart counts again.
   function __portEnd(f){return function(){__portSealed=false;return f.apply(this,arguments)}}`)
  // The ranks' own 'prestart' and 'start' listeners become the port's.
  for (const e of ctx.__on) if (e.file === 'src/account/ranks.js') {
    if (e.name === 'prestart') e.fn = ctx.__portPrestart
    else if (e.name === 'start') e.fn = ctx.__portStart
    else if (e.name === 'end') e.fn = ctx.__portEnd(e.fn)
  } else if (e.file === 'src/fight/vows.js' && e.name === 'prestart') e.fn = ctx.__portVowsPrestart(e.fn)
}

module.exports = { load, PORT_V, PORT_LEVELS, PORT_START, PORT_CHART, PORT_PILLAR, PORT_VOW_ORDER, PORT_SLOT, PORT_ENDLESS }
