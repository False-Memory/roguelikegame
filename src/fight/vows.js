// vows.js - Vows: opt-in run modifiers that make a run harder and raise its rewards (W8-SYSTEMS section C).
// Every top-level name starts with "vow". The choice lives in account.vows (metaExt); the vows in force for the
// running run are fixed in 'prestart' (vowRun) and never change mid-run. runTune is only ever multiplied.

// id, set (1-4), name, effect text per degree, points per degree
const vowDefs={
 iron:{set:1,name:'Iron Tide',glyph:'铁',deg:['Foes have 25% more health, the master 15%','Foes have 50% more health, the master 30%','Foes have 100% more health, the master 50%'],pts:[1,2,4]},
 silk:{set:1,name:'Thin Silk',glyph:'丝',deg:['Foes and the master hit 25% harder','Foes and the master hit 50% harder','Foes and the master hit 100% harder'],pts:[1,2,4]},
 thunder:{set:1,name:'Thunder Sky',glyph:'雷',deg:['Hazard storms come 1.6× as often','Hazard storms come 2.5× as often'],pts:[1,3]},
 swift:{set:1,name:'Swift Current',glyph:'流',deg:['Foes move 12% faster','Foes move 25% faster'],pts:[2,4]},
 beggar:{set:1,name:"Beggar's Road",glyph:'丐',deg:['Elites and rivals drop no chest','Elites and rivals drop no chest · 30% less qi'],pts:[2,4]},
 twin:{set:2,name:'Twin Shadows',glyph:'影',deg:['Every elite arrives with a twin (no chest)','Every elite arrives with two twins (no chest)'],pts:[2,3]},
 bowl:{set:2,name:'Empty Bowl',glyph:'钵',deg:['All healing is halved','Nothing heals (revives still work)'],pts:[2,4]},
 rain:{set:2,name:'Night Rain',glyph:'夜',deg:['3 archers arrive every 12 s from 0:10','3 archers arrive every 8 s from 0:10'],pts:[2,3]},
 pond:{set:3,name:'Still Pond',glyph:'潭',deg:['One Wind Step charge less (at least 1), recharges 50% slower','No Wind Step'],pts:[2,4]},
 wrath:{set:3,name:'Wrathful Master',glyph:'怒',deg:['Below half health the master casts twice as often','The master casts 1.7× as often, twice below half, with 50% more health and 25% more damage'],pts:[2,4]},
 incense:{set:3,name:'Burning Incense',glyph:'香',deg:['The master arrives at 2:30 with 25% more health','The master arrives at 2:00 with 50% more health'],pts:[2,4]},
 blade:{set:4,name:'One Blade',glyph:'刃',deg:['One weapon slot less','One weapon slot only (the signature weapon)'],pts:[2,4]},
 hunted:{set:4,name:'The Hunted',glyph:'猎',deg:['A rival duelist hunts you from 0:30; each next one is 25% stronger (no chest)','Two rival duelists hunt you at once (no chest)'],pts:[2,4]},
 breath:{set:4,name:'Single Breath',glyph:'息',deg:['No revives and no ward this run'],pts:[3]}
}
const vowIds=Object.keys(vowDefs)
const vowRoman=['','I','II','III']
// Ranks that open each set, and the limit table (fallback when ranks.js has no rankPerk yet): [Renown, sets, cap].
const vowSetRank=[0,9,11,14,17]
const vowRankNames={9:'Oathbound',11:'Peak Warden',14:'Sword Sage',17:'Hall Master'}
const vowLadder=[[13500,1,8],[22000,2,12],[42000,3,16],[78000,4,20],[140000,4,24],[250000,4,30]]

metaExt('vows',()=>({on:{},best:[0,0,0,0,0,0],seals:{}}),raw=>{
 const on={},seals={},src=metaObj(raw?.on),sl=metaObj(raw?.seals)
 for(const id of vowIds){
  const d=metaInt(src[id],0,0,vowDefs[id].pts.length);if(d)on[id]=d
  const s=metaInt(sl[id],0,0,vowDefs[id].pts.length);if(s)seals[id]=s
 }
 const b=Array.isArray(raw?.best)?raw.best:[]
 const best=[0,1,2,3,4,5].map(i=>metaInt(b[i],0,0,60))
 vowTrim(on,30)
 return {on,best,seals}
})

// Rank perks (ranks.js rankPerk when present; otherwise the same table read from account.fame).
function vowPerk(key){
 if(typeof rankPerk==='function'){const v=rankPerk(key);return typeof v==='number'?v:+!!v}
 const fame=account?.fame||0;let sets=0,cap=0
 for(const [need,s,c] of vowLadder)if(fame>=need){sets=s;cap=c}
 return key==='vowSets'?sets:key==='vowCap'?cap:key==='vows'?+(sets>0):0
}
// Full names: "Vow of the Iron Tide", "Vow of Thin Silk", ...
const vowThe=new Set(['iron','thunder','swift','beggar','bowl','pond','wrath','incense','breath'])
function vowFull(id){return 'Vow of '+(vowThe.has(id)?'the ':'')+vowDefs[id].name.replace(/^The /,'the ')}
function vowRankName(r){return (typeof realms!=='undefined'&&realms[r-1]?.[1])||vowRankNames[r]||'rank '+r}
function vowPtsOf(id,d){return d?vowDefs[id].pts[d-1]:0}
function vowSum(on){let n=0;for(const id in on)n+=vowPtsOf(id,on[id]);return n}
// Drops the most expensive vows until the total fits the cap.
function vowTrim(on,cap){
 while(vowSum(on)>cap){
  let worst=null
  for(const id in on)if(!worst||vowPtsOf(id,on[id])>vowPtsOf(worst,on[worst]))worst=id
  delete on[worst]
 }
 return on
}
// A vow the hero's build makes free cannot be sworn (Single Breath needs a revive or a ward).
function vowAllowed(id,q){
 if(id!=='breath')return true
 q=q||buildHero(chosen)
 return (q.lives||0)>0||(q.wardCd||0)>0
}
// The sworn vows that the account may use now: open sets only, within the cap.
function vowSworn(q){
 const sets=vowPerk('vowSets'),on={}
 for(const id of vowIds){const d=account.vows.on[id];if(d&&vowDefs[id].set<=sets&&vowAllowed(id,q))on[id]=d}
 return vowTrim(on,vowPerk('vowCap'))
}
function vowCount(){return vowSum(vowSworn())}
function vowSleeps(s=stage){return !((account.peril[s]||0)>=1)}
// Reward factors for P points: [jade, renown, hero xp, loot]. A lost run gets only the loot bonus (balance review:
// paying currency for danger the player never survived made dying under vows pay more than a clean win).
function vowBonus(P,won){
 P=Math.min(30,Math.max(0,P))
 return won?[1+.04*P,1+.04*P,1+.03*P,1+.02*P]:[1,1,1,1+.02*P]
}
const vowPct=f=>'+'+Math.round((f-1)*100)+'%'
function vowBonusText(P,won){
 const b=vowBonus(P,won)
 return [['Jade',b[0]],['Renown',b[1]],['Hero experience',b[2]],['Loot',b[3]]].filter(x=>x[1]!==1||!P).map(x=>x[0]+' '+vowPct(x[1])).join(' · ')
}

// ---------- the run ----------
let vowRun=null          // {deg:{id:d}, list:[[id,d]], pts, won, rainT, hunters:[{e,next}], beaten, chip}
let vowTwinBusy=false
function vowDegree(id){return vowRun&&vowRun.deg[id]||0}
function vowPoints(){return vowRun?vowRun.pts:0}

gameOn('prestart',()=>{
 vowRun=null
 if(!vowPerk('vows')||vowSleeps())return
 const deg=vowSworn(p),list=vowIds.filter(id=>deg[id]).map(id=>[id,deg[id]]),pts=vowSum(deg)
 if(!pts)return
 vowRun={deg,list,pts,won:false,rainT:10,hunters:[],beaten:0,
  chip:'<span class="hud-chip vow-hud" style="--c:#e3866a" title="Vows in force"><b>誓</b>'+pts+'</span>'}
 const d=id=>deg[id]||0,T=runTune
 if(d('iron')){T.foeHp*=[1.25,1.5,2][d('iron')-1];T.bossHp*=[1.15,1.3,1.5][d('iron')-1]}
 if(d('silk')){const k=[1.25,1.5,2][d('silk')-1];T.foeDmg*=k;T.bossDmg*=k}
 if(d('thunder'))T.storm*=[1.6,2.5][d('thunder')-1]
 if(d('swift'))T.foeSpeed*=[1.12,1.25][d('swift')-1]
 if(d('beggar')>=2)T.qi*=.7
 if(d('bowl'))T.heal*=d('bowl')>=2?0:.5
 // The hero's stat changes are modifier lists (stats.js).
 if(d('pond')===1)statApply(p,[['dashCharges','+',-1],['dashCharges','max',1],['dashCd','*',1.5]],'vow:pond 1')
 if(d('pond')>=2)statApply(p,[['dashCharges','=',0]],'vow:pond 2')
 if(d('wrath')>=2){T.bossHp*=1.5;T.bossDmg*=1.25}
 if(d('incense')){run.bossAt=Math.min(run.bossAt,[150,120][d('incense')-1]);T.bossHp*=[1.25,1.5][d('incense')-1]
  // An earlier master removes kills (the source of Renown and Jade): the vow pays that back.
  const k=d('incense')-1;T.fame*=[1.3,1.8][k];T.jade*=[1.3,1.8][k];T.heroXp*=[1.2,1.5][k]}
 if(d('blade')===1)statApply(p,[['weaponSlots','+',-1],['weaponSlots','max',1]],'vow:blade 1')
 if(d('blade')>=2)statApply(p,[['weaponSlots','=',1],['startWith','=',[]]],'vow:blade 2')
 if(d('breath'))statApply(p,[['lives','=',0],['wardCd','=',0],['ward','=',false]],'vow:breath')
 if(d('hunted'))for(let i=0;i<d('hunted');i++)vowRun.hunters.push({e:null,next:30})
 // Rewards: the "run lost" factors now; the first fallen master raises them to the win factors.
 const b=vowBonus(pts,false)
 T.jade*=b[0];T.fame*=b[1];T.heroXp*=b[2];T.loot*=b[3]
})
gameOn('start',()=>{if(vowDegree('breath'))p.ward=false})
gameOn('bossdown',()=>{
 if(!vowRun||vowRun.won)return
 vowRun.won=true
 const w=vowBonus(vowRun.pts,true),l=vowBonus(vowRun.pts,false)
 runTune.jade*=w[0]/l[0];runTune.fame*=w[1]/l[1];runTune.heroXp*=w[2]/l[2]
})
gameOn('elite',e=>{
 if(!vowRun||vowTwinBusy||!e)return
 if(vowDegree('beggar'))e.loot='guard'
 const n=vowDegree('twin')
 if(!n)return
 vowTwinBusy=true
 try{
  for(let i=0;i<n;i++){
   const a=Math.random()*Math.PI*2,t=spawn(e.kind,{elite:true,x:e.x+Math.cos(a)*55,y:e.y+Math.sin(a)*55})
   if(t)t.loot='guard'
  }
 }finally{vowTwinBusy=false}
})
gameOn('event',(phase,ev)=>{
 if(phase==='begin'&&ev&&ev.id==='rival'&&ev.rival&&vowDegree('beggar'))ev.rival.loot='guard'
})
gameOn('boss',b=>{
 const w=vowDegree('wrath')
 if(!w||!b||!b.special)return
 if(w===1)b.special={...b.special,enrage:.5}
 else{b.special={...b.special,every:b.special.every/1.7,enrage:.85};b.cast/=1.7}
})
gameOn('tick',dt=>{
 const v=vowRun
 if(!v)return
 if(v.deg.breath){p.lives=0;p.ward=false;p.wardCd=0}
 if(v.deg.pond>=2&&(p.dashCharges>0||p.charges>0)){p.dashCharges=0;p.charges=0}
 if(v.deg.rain&&time>=v.rainT){
  v.rainT=time+(v.deg.rain>=2?8:12)
  const a=Math.random()*Math.PI*2
  for(let i=-1;i<=1;i++)spawn('archer',{angle:a+i*.3})
 }
 if(v.deg.hunted)for(let i=0;i<v.hunters.length;i++){
  const h=v.hunters[i]
  if(h.e){
   if(!h.e.dead)continue
   if(!h.e.gone)v.beaten++
   h.e=null;h.next=time+20
  }
  if(time>=h.next&&!boss)vowHunt(h)
 }
})
function vowHunt(h){
 const pool=evRivals.filter(r=>r.hero!==chosen),who=pool[Math.floor(Math.random()*pool.length)]
 const spot=evNearby(340),e=spawn('rival',{x:spot.x,y:spot.y,ev:'vow'})
 if(!e){h.next=time+5;return}
 sprites.rivals[who.hero]=sprites.rivals[who.hero]||sprite(avatar(who.hero))
 const f=Math.pow(1.25,vowRun.beaten)
 e.hp=e.max=Math.ceil(e.max*f)
 Object.assign(e,{elite:true,name:who.name,look:'rival'+who.hero,duel:{phase:'chase',t:1.5},loot:'guard',vowHunter:true})
 h.e=e
 announce(who.name+' hunts you')
}
gameOn('end',r=>{
 const v=vowRun
 if(!v||!r)return
 const b=vowBonus(v.pts,!!r.won),out={pts:v.pts,list:v.list,won:!!r.won,bonus:b,record:false,seals:[]}
 if(r.won){
  const A=account.vows
  if(v.pts>(A.best[r.stage]||0)){A.best[r.stage]=v.pts;out.record=true}
  for(const [id,d] of v.list)if(d>(A.seals[id]||0)){A.seals[id]=d;out.seals.push([id,d])}
 }
 r.vows=out
})

// ---------- run HUD ----------
hudExt.chips.push(()=>vowRun?vowRun.chip:'')
hudExt.pause.push(()=>{
 if(!vowRun)return ''
 return '<h3>Vows · '+vowRun.pts+' points</h3><ul class="vow-list">'+vowRun.list.map(([id,d])=>
  '<li><b>'+vowDefs[id].glyph+'</b> <span>'+hallEsc(vowDefs[id].name)+' '+vowRoman[d]+'</span> <small>'+hallEsc(vowDefs[id].deg[d-1])+'</small></li>').join('')+
  '</ul><p class="vow-note">'+(vowRun.won?'Master defeated: ':'If the master falls: ')+vowBonusText(vowRun.pts,true)+'</p>'
})
hudExt.results.push(r=>{
 const v=r.vows
 if(!v)return ''
 const names=v.list.map(([id,d])=>hallEsc(vowDefs[id].name)+' '+vowRoman[d]).join(', ')
 return '<h3>'+(v.won?'Vows kept: ':'Vows sworn: ')+v.pts+' points</h3><p class="vow-note">'+names+'</p>'+
  '<p class="vow-note">Bonus applied: '+vowBonusText(v.pts,v.won)+'</p>'+
  (v.record?'<p class="vow-rec">New record for '+hallEsc(stages[r.stage])+': '+v.pts+' points</p>':'')+
  (v.seals.length?'<p class="vow-rec">New seals: '+v.seals.map(([id,d])=>hallEsc(vowDefs[id].name)+' '+vowRoman[d]).join(', ')+'</p>':'')
})

// ---------- lobby ----------
hallExt.court.push(()=>{
 if(!vowPerk('vows'))return hallBtn('<b>誓</b> Vows: reach '+vowRankName(9),'vowOpen','','chip vow-chip locked')
 const on=vowSworn(),P=vowSum(on),sleep=vowSleeps()
 let html=hallBtn('<b>誓</b> Vows · '+P+' pts · '+vowPct(vowBonus(P,true)[0]),'vowOpen','','chip vow-chip',false,' aria-pressed="'+(P>0)+'"')
 if(P){
  html+='<span class="vow-minis">'+vowIds.filter(id=>on[id]).map(id=>'<span class="vow-mini'+(sleep?' sleep':'')+'">'+vowDefs[id].glyph+' '+hallEsc(vowDefs[id].name)+' '+vowRoman[on[id]]+'</span>').join('')
  if(sleep)html+='<span class="vow-mini sleep note">Vows sleep until this master has fallen once</span>'
  html+='</span>'
 }
 return html
})
hallExt.records.push(()=>{
 if(!vowPerk('vows')&&!account.vows.best.some(Boolean))return ''
 const A=account.vows
 const bests='<div class="vow-bests">'+stages.map((n,i)=>'<span><small>'+hallEsc(n)+'</small><b>'+(A.best[i]||0)+'</b></span>').join('')+'</div>'
 const seals='<div class="vow-seals">'+vowIds.map(id=>{
  const def=vowDefs[id],s=A.seals[id]||0
  return '<span title="'+hallEsc(def.name)+'"><b>'+def.glyph+'</b>'+def.pts.map((_,i)=>'<i class="'+(i<s?'on':'')+'"></i>').join('')+'</span>'
 }).join('')+'</div>'
 return '<h3>Vows</h3><p class="vow-note">Highest points with which each master fell</p>'+bests+'<p class="vow-note">Seals</p>'+seals
})
function vowDialog(){
 const sets=vowPerk('vowSets'),cap=vowPerk('vowCap'),q=buildHero(chosen),on=account.vows.on
 const P=vowSum(vowSworn(q)),open=sets>0
 const rows=vowIds.map(id=>{
  const def=vowDefs[id],locked=def.set>sets,free=!vowAllowed(id,q),d=locked?0:on[id]||0
  const nextCost=d<def.pts.length?def.pts[d]-vowPtsOf(id,d):0
  const canUp=!locked&&!free&&d<def.pts.length&&P+nextCost<=cap
  const pips=def.pts.map((_,i)=>'<i class="'+(i<d?'on':'')+'"></i>').join('')
  const degs=def.deg.map((t,i)=>'<li class="'+(i+1===d?'cur':'')+'"><b>'+vowRoman[i+1]+'</b> '+hallEsc(t)+' <em>'+def.pts[i]+' pt'+(def.pts[i]>1?'s':'')+'</em></li>').join('')
  const why=locked?'Opens at rank '+vowSetRank[def.set]+' · '+vowRankName(vowSetRank[def.set]):free?'This wanderer has no revive or ward to give up':''
  return '<div class="vow-row'+(locked||free?' locked':'')+(d?' sworn':'')+'"><div class="vow-top"><b class="vow-g">'+def.glyph+'</b>'+
   '<span class="vow-name">'+hallEsc(vowFull(id))+'</span>'+
   '<span class="vow-pips" aria-label="Degree '+d+' of '+def.pts.length+'">'+pips+'</span>'+
   hallBtn('−','vowStep',id+':-1','btn sm ghost vow-step',locked||!d,' aria-label="Lower '+hallEsc(def.name)+'"')+
   hallBtn('+','vowStep',id+':1','btn sm vow-step',!canUp,' aria-label="Raise '+hallEsc(def.name)+'"')+
   '<span class="vow-pts">'+vowPtsOf(id,d)+'</span></div>'+
   '<ul class="vow-degs">'+degs+'</ul>'+(why?'<p class="vow-why">'+hallEsc(why)+'</p>':'')+'</div>'
 }).join('')
 const sleep=open&&vowSleeps()?'<p class="vow-why">Vows sleep in '+hallEsc(stages[stage])+' until its master has fallen once.</p>':''
 const head=open?'<p class="vow-sum"><b>'+P+' of '+cap+' points</b> · '+vowBonusText(P,true)+'</p>'+
  '<p class="vow-why">If the master does not fall: only the loot bonus ('+vowPct(vowBonus(P,false)[3])+').</p>'+sleep
  :'<p class="vow-sum">Vows open at rank 9 · '+hallEsc(vowRankName(9))+'. Earn Renown to reach it.</p>'
 const tools=open?'<div class="vow-tools">'+hallBtn('Clear all','vowClear','','btn sm ghost',!P)+'</div>':''
 hallDialog('Courtyard','Vows',head+tools+'<div class="vow-rows">'+rows+'</div>',[['Done',null,'primary']])
}
hallActs.vowOpen=()=>{
 vowDialog()
 // Open at the top with the focus on the first vow button (hallDialog focuses Done at the bottom).
 const d=document.getElementById('hallDialog'),first=d?.querySelector('.vow-step:enabled')
 if(first)first.focus({preventScroll:true})
 if(d)d.scrollTop=0
}
hallActs.vowStep=arg=>{
 const [id,s]=String(arg).split(':'),def=vowDefs[id]
 if(!def)return
 const on=account.vows.on,cur=on[id]||0,next=Math.max(0,Math.min(def.pts.length,cur+(+s||0)))
 const trial={...vowSworn()};if(next)trial[id]=next;else delete trial[id]
 if(next>cur&&(def.set>vowPerk('vowSets')||!vowAllowed(id)||vowSum(trial)>vowPerk('vowCap'))){hallSay('error');return}
 if(next)on[id]=next;else delete on[id]
 save();hallRefresh();vowDialog()
}
hallActs.vowClear=()=>{account.vows.on={};save();hallRefresh();vowDialog()}
