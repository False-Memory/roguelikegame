// ranks.js - wave 8: the long Renown ladder (ranks 8-30 are appended to `realms` in data.js), their rewards,
// the Echoes past the last rank, and the ranks UI (Courtyard chip, Ranks page, results section, lobby notice).
// Prefix: rank. Design: W8-SYSTEMS.md section D. API for other features: rankPerk(key), rankAscentOpen(),
// rankVowsOpen(), rankVowSets(), rankVowPoints(), rankEchoes().

// Perks by realm index (rank number = index + 1). perk: values read by vows/ascent through rankPerk.
// mods: the hero's stat changes (stats.js) and run(): the run-wide ones, both applied in 'prestart' for every rank held. once(): the one-time gift, returns its text.
const rankDefaults={ascent:false,vows:false,vowSets:0,vowCap:0,restHeal:.25,gifts:3,startGift:false,fallKeep:.5,ascLife:false}
const rankTable={
 7:{perk:{ascent:true}},
 8:{perk:{vows:true,vowSets:1,vowCap:8}},
 9:{mods:[['rerolls','+',1]],once:()=>rankGiveStones(300)},
 10:{perk:{vowSets:2,vowCap:12}},
 11:{perk:{restHeal:.40},once:()=>rankGiveShards(10)},
 12:{run:()=>{runTune.jade*=1.05},once:()=>rankGiveJade(2500)},
 13:{perk:{vowSets:3,vowCap:16}},
 14:{once:()=>rankGiveItem(3)},                       // the ward itself is set in 'start'
 15:{perk:{gifts:4}},
 16:{perk:{vowSets:4,vowCap:20}},
 17:{run:()=>{runTune.heroXp*=1.10},once:()=>rankGiveShards(15)},
 18:{mods:[['startLevel','+',1]]},
 19:{perk:{vowCap:24},run:()=>{runTune.fame*=1.05}},
 20:{perk:{startGift:true}},
 21:{mods:[['banishes','+',1]],once:()=>rankGiveStones(600)},
 22:{perk:{vowCap:30}},
 23:{run:()=>{runTune.loot*=1.08},once:()=>rankGiveItem(4)},
 24:{perk:{fallKeep:.60}},
 25:{mods:[['max','+',15],['hp','copy','max'],['dmgMul','*',1.03]]},
 26:{mods:[['dashCd','*',.92],['dashCd','max',.4]],once:()=>rankGiveJade(5000)},
 27:{perk:{ascLife:true}},
 28:{once:()=>rankGiveShards(40)+' · '+rankGiveItem(4)},
 29:{run:()=>{runTune.jade*=1.10;runTune.fame*=1.10;runTune.heroXp*=1.10}}
}
const rankWardAt=14,rankFirstPaid=6,rankEchoAt=1e6,rankEchoStep=1e5
const rankEchoPay={jade:1500,stones:150,shards:5}
const rankUi={start:-1,pending:[],perkFame:-1,perks:null}

// Save: account.renown={paid:<highest realm index whose gift was paid>, echo:<Echoes paid>}.
metaExt('renown',()=>({paid:rankFirstPaid,echo:0}),
 raw=>({paid:metaInt(raw?.paid,rankFirstPaid,rankFirstPaid,realms.length-1),echo:metaInt(raw?.echo,0,0)}))

const rankNum=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,',')
function rankEchoes(){return account.fame>=rankEchoAt?Math.floor((account.fame-rankEchoAt)/rankEchoStep):0}

// ---- API for vows and the Ascent ----
function rankPerk(key){
 if(rankUi.perkFame!==account.fame){
  const out={...rankDefaults},top=rankIndex()
  for(let k=0;k<=top;k++)if(rankTable[k]?.perk)Object.assign(out,rankTable[k].perk)
  rankUi.perks=out;rankUi.perkFame=account.fame
 }
 return rankUi.perks[key]
}
const rankAscentOpen=()=>!!rankPerk('ascent')
const rankVowsOpen=()=>!!rankPerk('vows')
const rankVowSets=()=>rankPerk('vowSets')
const rankVowPoints=()=>rankPerk('vowCap')

// ---- One-time gifts ----
function rankGiveJade(n){account.jade+=n;return rankNum(n)+' Jade'}
function rankGiveStones(n){account.stones+=n;return rankNum(n)+' Spirit Stones'}
function rankGiveShards(n,only){
 let who=0
 heroes.forEach((_,i)=>{if((only===undefined||only===i)&&account.heroes[i]&&isUnlocked(i)){account.heroes[i].shards+=n;who++}})
 return only===undefined?n+' shards for each of '+who+' heroes':n+' shards for '+(heroes[only]?.name||'your hero')
}
function rankGiveItem(min){
 let best=1
 stages.forEach((_,k)=>{if(stageUnlocked(k))best=Math.max(best,1+2*k+(account.peril[k]||0))})
 const it=makeItem(best,0,min),kept=storeItem(it)
 return (min>=4?'a Legendary':'an Epic')+' '+(it.name||'item')+(kept?'':' (bag full: salvaged into Spirit Stones)')
}
// Pays every gift and Echo the account is owed, exactly once. Returns [{rank,name,reward,gifts}] / echo rows.
function rankSettle(hero){
 const a=account.renown,top=rankIndex(),notes=[]
 if(a.paid>Math.max(rankFirstPaid,top))a.paid=Math.max(rankFirstPaid,top)
 while(a.paid<top){
  const k=++a.paid,row=realms[k]
  notes.push({rank:k,name:row[1],reward:row[2],gift:rankTable[k]?.once?rankTable[k].once():''})
 }
 const echoes=rankEchoes()
 if(a.echo>echoes)a.echo=echoes
 // All Echoes owed are paid in one step (a huge Renown total must not loop once per Echo).
 if(a.echo<echoes){
  const n=echoes-a.echo,from=a.echo+1
  a.echo=echoes
  account.jade+=rankEchoPay.jade*n;account.stones+=rankEchoPay.stones*n
  notes.push({echo:echoes,from,gift:rankNum(rankEchoPay.jade*n)+' Jade · '+rankNum(rankEchoPay.stones*n)+' Spirit Stones · '+
   rankGiveShards(rankEchoPay.shards*n,Math.max(0,Math.min(heroes.length-1,hero|0)))})
 }
 return notes
}
const rankNoteHtml=n=>n.echo?'<li><b>'+(n.from&&n.from<n.echo?'Echoes '+rankNum(n.from)+'–'+rankNum(n.echo):'Echo '+rankNum(n.echo))+'</b> — '+n.gift+'</li>':
 '<li><b>Rank '+(n.rank+1)+' · '+hallEsc(n.name)+'</b> — '+hallEsc(n.reward)+(n.gift?'<br><span class="rank-gift">Received: '+hallEsc(n.gift)+'</span>':'')+'</li>'

// ---- Run perks ----
gameOn('prestart',()=>{
 const top=rankIndex()
 rankUi.start=top
 for(let k=0;k<=top;k++){statApply(p,rankTable[k]?.mods,'rank:'+(k+1));rankTable[k]?.run?.()}
})
gameOn('start',()=>{if(rankUi.start>=rankWardAt)p.ward=true})
// After 'bank' (the Ascent adds Renown there): pay the rank gifts and Echoes, tell the results screen.
gameOn('end',r=>{
 if(!r)return
 const notes=rankSettle(chosen)
 r.ranks=notes
 if(rankUi.start>=0)r.rankUp=rankIndex()>rankUi.start
 if(notes.length)save()
})

// ---- Lobby ----
rankUi.pending=rankSettle(0)
if(rankUi.pending.length)save()
gameOn('lobby',()=>{
 const more=rankSettle(chosen)
 if(more.length){rankUi.pending.push(...more);save()}
 if(!rankUi.pending.length)return
 const d=document.getElementById('hallDialog')
 if(!d||d.open)return                    // another notice is up: show ours at the next lobby
 const list=rankUi.pending;rankUi.pending=[]
 hallDialog('Path of cultivation','Rewards of your Renown','<p>Your Renown has earned these ranks and gifts:</p>'+
  '<ul class="rank-notes">'+list.map(rankNoteHtml).join('')+'</ul>',[['View ranks',()=>hallOpen('ranks'),'primary'],['Close',null,'ghost']])
})

function rankTitle(){
 const top=rankIndex(),e=rankEchoes()
 return 'Rank '+(top+1)+' · '+realms[top][1]+(e?' · Echo '+e:'')
}
// Progress toward the next rank (or the next Echo past the last rank), measured from the rank (or Echo) last
// reached so the text and the bar agree: [fraction, Renown gained in this step, size of the step, label].
function rankProgress(){
 const top=rankIndex(),next=realms[top+1],f=account.fame
 if(next){const lo=realms[top][0],step=next[0]-lo;return [(f-lo)/step,f-lo,step,next[1]]}
 const base=rankEchoAt+rankEchoes()*rankEchoStep
 return [(f-base)/rankEchoStep,f-base,rankEchoStep,'Echo '+(rankEchoes()+1)]
}
hallExt.court.push(()=>{
 const [frac]=rankProgress(),gold=rankIndex()>=realms.length-1
 return hallBtn('<b>名</b> '+hallEsc(rankTitle())+'<i class="rank-chip-bar"><i style="width:'+Math.round(Math.max(0,Math.min(1,frac))*100)+'%"></i></i>',
  'rankOpen','','chip rank-chip'+(gold?' gold':''))
})
hallActs.rankOpen=()=>hallOpen('ranks')

function rankPage(){
 const top=rankIndex(),[frac,have,need,label]=rankProgress(),next=realms[top+1]
 const row=k=>{
  const [req,name,reward]=realms[k]
  return '<li class="'+(k<top?'on':k===top?'now':k===top+1?'next':'later')+'"><span class="rk-mark">'+(k<=top?'✓':k+1)+'</span>'+
   '<div><b>'+hallEsc(name)+'</b><p>'+hallEsc(reward)+'</p></div><span class="kicker">'+rankNum(req)+'</span></li>'
 }
 const fold=Math.max(0,top-1),early=[],rest=[]
 for(let k=0;k<realms.length;k++)(k<fold?early:rest).push(row(k))
 const head='<div class="panel rank-head"><h3>'+hallEsc(rankTitle())+'</h3>'+
  '<div class="rank-next"><span class="kicker">'+rankNum(have)+' / '+rankNum(need)+' Renown to '+hallEsc(label)+'</span>'+hallBar(frac,'gold')+'</div>'+
  (next?'<p class="rank-up-next"><b>Next · '+hallEsc(next[1])+'</b> '+hallEsc(next[2])+'</p>':
   '<p class="rank-up-next"><b>Echoes</b> Every 100,000 Renown past 1,000,000 is an Echo: '+rankNum(rankEchoPay.jade)+' Jade, '+
   rankEchoPay.stones+' Spirit Stones and '+rankEchoPay.shards+' shards for the hero of that run.</p>')+'</div>'
 return hallHead('Path of cultivation','Ranks')+head+'<div class="panel">'+
  (early.length?'<details class="rank-fold"><summary>'+early.length+' earlier ranks reached</summary><ul class="rank-path">'+early.join('')+'</ul></details>':'')+
  '<ul class="rank-path rank-ladder">'+rest.join('')+'</ul></div>'
}
hallExt.pages.push({id:'ranks',name:'Ranks',glyph:'名',view:rankPage})

// ---- Results ----
hudExt.results.push(r=>Array.isArray(r.ranks)&&r.ranks.length?
 '<h3>Renown ranks</h3><ul class="rank-notes">'+r.ranks.map(rankNoteHtml).join('')+'</ul>':'')
