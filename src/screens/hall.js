// The Sect Hall: the between-run lobby. Seven pages behind a persistent navigation, all rendered
// from the shared game state and re-rendered by hallRefresh() after every change.

// ---------- state ----------
const hallPages=[
 {id:'court',name:'Courtyard',glyph:'院'},
 {id:'heroes',name:'Wanderers',glyph:'侠'},
 {id:'armory',name:'Armory',glyph:'器'},
 {id:'tree',name:'Meridians',glyph:'脉'},
 {id:'library',name:'Library',glyph:'书'},
 {id:'bounties',name:'Bounties',glyph:'榜'},
 {id:'records',name:'Records',glyph:'录'}
]
// Extension points (W8-SPEC.md), filled by feature files when they load (registering later works too: call
// hallRefresh() afterwards). pages: {id, name, glyph, view() → html, badge()?} · court: fn() → html chips for the
// Courtyard panel · hero: fn(heroIndex) → html panel on Wanderers · records: fn() → html panel on Records.
// [data-act] buttons inside reach hallActs like the built-in ones.
const hallExt={pages:[],court:[],hero:[],records:[]}
const hallAllPages=()=>hallPages.concat(hallExt.pages.filter(pg=>pg&&pg.id&&typeof pg.view==='function'&&!hallPages.some(b=>b.id===pg.id)))
// The HTML of every extension in a list, each wrapped by wrap(html) when it returned any.
function hallExtHtml(list,arg,wrap){
 let out=''
 for(const fn of list){const html=hudExtCall(fn,arg);if(html)out+=wrap?wrap(html):html}
 return out
}
const hallUi={
 page:'court',built:false,
 item:0,slot:'all',sort:'rarity',        // armory: open item id, bag filter and sort
 lib:'weapon',libOpen:'',                // library: tab and expanded entry
 node:'',view:null,box:null,             // meridians: selected node, pan/zoom {cx,cy,k}, chart frame
 actions:[],flashTimer:0,                // hallDialog buttons, lobby notice timer
 shownAt:0,                              // when hallShow() last ran: #begin's grace (hallActs.begin)
 ui:null,what:''                         // the 'ui' event of the press being handled (hallSay); null outside a press
}

// ---------- small helpers ----------
const hallEsc=s=>String(s).replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';')
function hallEl(html){
 const t=document.createElement('template')
 t.innerHTML=html.trim()
 return t.content.firstElementChild
}
const hallPips=(on,max)=>'<span class="pips">'+Array.from({length:max},(_,i)=>'<i'+(i<on?' class="on"':'')+'></i>').join('')+'</span>'
const hallBar=(frac,cls='')=>'<div class="bar'+(cls?' '+cls:'')+'"><i style="width:'+Math.round(Math.max(0,Math.min(1,frac||0))*100)+'%"></i></div>'
const hallCount=(n,word)=>n+' '+word+(n===1?'':'s')
const hallJade=n=>'<span class="cur-jade">◆ '+n+'</span>'
const hallStones=n=>'<span class="cur-stone">◈ '+n+'</span>'
const hallStars=n=>'<span class="hall-stars" aria-label="'+n+' stars">'+'★'.repeat(n)+'<i>'+'★'.repeat(Math.max(0,5-n))+'</i></span>'
const hallBtn=(label,act,arg='',cls='btn',disabled=false,extra='')=>
 '<button type="button" class="'+cls+'" data-act="'+act+'" data-arg="'+hallEsc(arg)+'"'+(disabled?' disabled':'')+extra+'>'+label+'</button>'

// ---------- shared components (used by the HUD too) ----------
function hallGlyphHtml(def,opts={}){
 const cls=['glyph',opts.size,opts.awake&&'awake',opts.fused&&'fused',opts.locked&&'locked'].filter(Boolean).join(' ')
 const pips=opts.level!==undefined&&opts.level!==null?hallPips(opts.level,Math.max(opts.level,def.max||opts.level)):''
 return '<span class="'+cls+'" style="--c:'+hallEsc(def.color||'#deb978')+'">'+hallEsc(def.glyph||'✦')+pips+'</span>'
}
// <span class="glyph"> art icon; opts {size:'sm'|'lg', awake, fused, locked, level}.
function artGlyph(def,opts={}){
 return hallEl(hallGlyphHtml(def||{},opts||{}))
}
function hallTileHtml(it,tag='div',attrs=''){
 const s=slotOf(it.slot)||{glyph:'?',name:'Item'},r=rarities[it.rarity]||rarities[0]
 const cls='tile'+(it.rarity===4?' legend':'')+(it.fresh?' fresh':'')+(it.locked?' locked':'')
 const title=hallEsc(it.name)+(it.plus?' +'+it.plus:'')+' · '+r[0]+' '+s.name
 return '<'+tag+' class="'+cls+'" style="--r:'+r[1]+'" title="'+title+'"'+attrs+'>'+
  '<b>'+s.glyph+'</b><small>T'+it.tier+'</small>'+(it.plus?'<i>+'+it.plus+'</i>':'')+
  (it.locked?'<s>锁</s>':'')+(it.fresh?'<em>NEW</em>':'')+'</'+tag+'>'
}
// An item tile; a button bound to onClick when one is given.
function itemTile(it,onClick){
 const el=hallEl(hallTileHtml(it,onClick?'button':'div',onClick?' type="button" aria-label="'+hallEsc(it.name)+'"':''))
 if(onClick)el.addEventListener('click',onClick)
 return el
}

// ---------- public API ----------
function hallShow(){
 hallBuild()
 hallUi.shownAt=performance.now()
 document.body.classList.add('home')
 $('#hall').hidden=false
 hallRefresh()
 hallRefundNotice()
 gameEmit('lobby')
}
function hallHide(){
 document.body.classList.remove('home')
 if($('#hall'))$('#hall').hidden=true
 hallCloseDialog()
 if(typeof r3lHide==='function')r3lHide()      // the 3D hero showcase pauses during a run (it keeps its WebGL context)
}
function hallOpen(page){
 const before=hallUi.page
 hallUi.page=hallAllPages().some(pg=>pg.id===page)?page:'court'
 hallUi.item=0;hallUi.node=''
 hallRefresh()
 const view=$('#hallPage');if(view)view.scrollTop=0
 if(hallUi.page!==before)hallSay('page',hallUi.page)
}
function hallRefresh(){
 if(!hallBuild())return
 hallChrome()
 hallRenderPage()
 hallShowcase()
}
// The live 3D hero (r3lobby.js) is re-attached to the freshly rendered page; without it the SVG portrait stays.
function hallShowcase(){
 if(typeof r3lMount!=='function')return
 try{r3lMount()}catch(err){console.error('hall showcase',err)}
}
function selectHero(i){
 if(!heroes[i])return
 chosen=i
 if(state==='ready')p=buildHero(i)
 hallRefresh()
}

// ---------- chrome: top bar, navigation, badges ----------
// Builds the lobby skeleton once. Returns false when the page has no #hall.
function hallBuild(){
 const root=$('#hall')
 if(!root)return false
 if(hallUi.built)return true
 root.innerHTML=
  '<header class="hall-top">'+
   '<div class="hall-brand"><img src="assets/icon.png" alt=""><span><strong>Sworn to the End</strong><span class="hall-sub"><small class="kicker">Sect Hall</small><span class="hall-build" data-ref="build"></span></span></span></div>'+
   '<div class="hall-purse">'+
    '<span class="pill hall-jade" data-ref="jade" title="Jade: spend it on the Meridian Chart, ascensions and enhancing"></span>'+
    '<span class="pill hall-stone" data-ref="stones" title="Spirit Stones: enhance equipment"></span>'+
    '<button type="button" class="pill hall-rank" data-act="nav" data-arg="records" data-ref="rank" title="Path of cultivation"></button>'+
    '<button type="button" class="btn sm ghost hall-help hall-gfx" id="gfx" data-act="gfx" aria-label="Settings" title="Settings">'+
     '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.7.7 2.2-1.5 2.4 2.4-1.5 2.2.7 1.7 2.6.5v3.4l-2.6.5-.7 1.7 1.5 2.2-2.4 2.4-2.2-1.5-1.7.7-.5 2.6h-3.4l-.5-2.6-1.7-.7-2.2 1.5-2.4-2.4 1.5-2.2-.7-1.7L1.7 13.7v-3.4l2.6-.5.7-1.7-1.5-2.2 2.4-2.4 2.2 1.5 1.7-.7zM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z"/></svg></button>'+
    '<button type="button" class="btn sm ghost hall-help" data-act="help" aria-label="How to play">?</button>'+
   '</div>'+
  '</header>'+
  '<nav class="hall-nav" aria-label="Sect Hall"></nav>'+        // filled by hallNav(): built-in and extension pages
  '<main id="hallPage" class="hall-page" tabindex="-1"></main>'+
  '<div class="hall-flash" data-ref="flash" role="status" aria-live="polite"></div>'
 root.addEventListener('click',hallClick)
 root.addEventListener('keydown',hallKey)
 root.addEventListener('pointerdown',hallPointerDown)
 root.addEventListener('pointermove',hallPointerMove)
 root.addEventListener('pointerup',hallPointerUp)
 root.addEventListener('pointercancel',hallPointerUp)
 root.addEventListener('wheel',hallWheel,{passive:false})
 const dialog=$('#hallDialog')
 if(dialog){
  dialog.addEventListener('click',hallDialogClick)
  dialog.addEventListener('input',e=>hudSetInput(e.target))      // sliders among the settings rows
 }
 hallUi.built=true
 return true
}
const hallRef=name=>$('#hall [data-ref="'+name+'"]')
// Developer check matching autododge.js: verified Player #0-10 online, or local file/localhost without cloud auth.
function hallIsDev(){
 if(typeof cloud==='object'&&cloud.number!=null){
  return Number.isInteger(cloud.number)&&cloud.number>=0&&cloud.number<=10
 }
 if(typeof location==='object'&&(location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  return !(typeof cloud==='object'&&cloud.ready)
 }
 return false
}
function hallBuildDate(iso,full=false){
 if(typeof iso!=='string'||!iso)return ''
 const d=new Date(iso)
 if(Number.isNaN(d.getTime()))return ''
 try{
  return full
   ?d.toLocaleString()
   :d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 }catch{
  return iso.slice(0,16).replace('T',' ')
 }
}
// Formats BUILD (src/shared/build.js) for the Sect Hall badge: {text, devText, url, title, linkTitle}.
// Everyone sees build number + local date/time; dev also sees the commit / PR as a clickable GitHub link.
function hallBuildInfo(){
 const b=typeof BUILD==='object'&&BUILD?BUILD:null
 if(!b)return {text:'',devText:'',url:'',title:'',linkTitle:''}
 const dev=hallIsDev()
 const sha=typeof b.sha==='string'&&b.sha?b.sha:''
 const pr=Number.isInteger(b.pr)&&b.pr>0?b.pr:null
 const url=dev&&typeof b.url==='string'&&/^https?:\/\//.test(b.url)?b.url:''
 const suffix=b.dirty?'-dirty':''
 const hasNum=Number.isInteger(b.number)&&b.number>0
 const dateShort=hallBuildDate(b.builtAt,false)
 const dateFull=hallBuildDate(b.builtAt,true)
 const baseParts=[]
 if(hasNum)baseParts.push('b'+b.number)
 else if(!dev||sha==='local')baseParts.push('local')
 if(dateShort)baseParts.push(dateShort)
 const text=baseParts.join(' · ')
 let devText=''
 if(dev&&(sha&&sha!=='local'||pr)){
  const shaPart=sha&&sha!=='local'?sha+suffix:''
  devText=pr?(shaPart?'PR #'+pr+' · '+shaPart:'PR #'+pr):shaPart
 }else if(!text&&dev&&sha){
  devText=sha+suffix
 }
 const titleParts=[]
 if(hasNum)titleParts.push('Build '+b.number)
 else titleParts.push('Local build'+(dev&&b.dirty?' (dirty)':''))
 if(dateFull)titleParts.push(dateFull)
 if(dev&&pr)titleParts.push('PR #'+pr)
 if(dev&&sha&&sha!=='local')titleParts.push('commit '+sha+suffix)
 const linkTitle=url?(pr?'Open PR #'+pr+' on GitHub'+(sha?' ('+sha+suffix+')':''):'Open commit '+(sha+suffix)+' on GitHub'):''
 return {text,devText,url,title:titleParts.join(' · '),linkTitle}
}
// (Re)builds the navigation when the list of pages changed: a feature may register its page at any time.
// More than seven pages switch on the compact layout (.many, w8.css): a tighter rail, a scrolling bar on phones.
function hallNav(pages){
 const nav=$('#hall .hall-nav'),sig=pages.map(pg=>pg.id).join()
 if(nav.dataset.sig===sig)return
 nav.dataset.sig=sig
 nav.classList.toggle('many',pages.length>7)
 nav.innerHTML=pages.map(pg=>'<button type="button" data-act="nav" data-arg="'+pg.id+'"><b aria-hidden="true">'+pg.glyph+'</b><span>'+pg.name+
  '</span><em data-badge="'+pg.id+'" hidden></em></button>').join('')
}
function hallChrome(){
 const root=$('#hall'),pages=hallAllPages()
 if(!pages.some(pg=>pg.id===hallUi.page))hallUi.page='court'
 hallNav(pages)
 root.dataset.page=hallUi.page
 // Full counts on wide screens; phones show the short form (1.04M, 104k: style.css .n-short) so the bar fits.
 const num=(g,n)=>'<span class="n-full">'+g+' '+n+'</span><span class="n-short">'+g+' '+hallShortNum(n)+'</span>'
 hallRef('jade').innerHTML=num('◆',account.jade)
 hallRef('stones').innerHTML=num('◈',account.stones)
 hallRef('rank').textContent='✦ '+realms[rankIndex()][1]
 // The rank pill opens the Ranks page once ranks.js has registered it (Records otherwise).
 hallRef('rank').dataset.arg=pages.some(pg=>pg.id==='ranks')?'ranks':'records'
 const bEl=hallRef('build')
 if(bEl){
  const bi=hallBuildInfo()
  const devHtml=bi.devText
   ?(bi.url?'<a href="'+hallEsc(bi.url)+'" target="_blank" rel="noopener noreferrer" title="'+hallEsc(bi.linkTitle)+'">'+hallEsc(bi.devText)+'</a>':hallEsc(bi.devText))
   :''
  const html=bi.text&&devHtml?hallEsc(bi.text)+' · '+devHtml:(bi.text?hallEsc(bi.text):devHtml)
  if(bEl.innerHTML!==html)bEl.innerHTML=html
  if(bi.title)bEl.title=bi.title;else bEl.removeAttribute('title')
 }
 const badges=hallBadges()
 for(const pg of pages){
  const tab=root.querySelector('.hall-nav [data-arg="'+pg.id+'"]'),badge=tab.querySelector('em')
  // An extension page may give its own badge(): a count, or true for a plain dot.
  let n=badges[pg.id]
  if(typeof pg.badge==='function')try{n=pg.badge()}catch(err){n=0}
  if(pg.id===hallUi.page)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current')
  badge.hidden=!n
  badge.textContent=n===true?'':n||''
  badge.classList.toggle('dot',n===true)
 }
 // The compact phone bar scrolls sideways: keep the open page's tab in view.
 const cur=root.querySelector('.hall-nav.many [aria-current]')
 if(cur&&cur.scrollIntoView)cur.scrollIntoView({block:'nearest',inline:'nearest'})
}
const hallShortNum=n=>n>=999500?+(n/1e6).toFixed(n>=1e7?1:2)+'M':n>=1e5?Math.round(n/1e3)+'k':n>=1e4?+(n/1e3).toFixed(1)+'k':String(n)
// Counts (or true for a plain dot) shown on the navigation.
function hallBadges(){
 const d=daily()
 return {
  heroes:heroes.filter((h,i)=>hallHeroAction(i).ready).length,
  armory:account.bag.filter(it=>it.fresh).length,
  tree:treeNodes.some(n=>account.jade>=n.cost&&treeState(n.id)==='open'),
  bounties:d.list.filter(b=>!b.claimed&&bountyProgress(b)>=b.goal).length+(!d.bonus&&d.list.every(b=>b.claimed)?1:0)
 }
}

// ---------- heroes: shared helpers ----------
// What the hero's main button does next: recruit, ascend, or nothing (with the reason).
function hallHeroAction(i){
 const acc=account.heroes[i],h=heroes[i]
 if(!isUnlocked(i)){
  // Shen Wu joins with rank (meta.js heroJoinsByRank); every other locked hero is recruited with shards.
  if(heroJoinsByRank(i))return {kind:'locked',ready:false,label:'Reach '+realms[1][1]+' rank · '+realms[1][0]+' Renown'}
  return {kind:'recruit',ready:canRecruit(i),label:'Recruit '+h.name,note:acc.shards+' / '+recruitCost+' shards'}
 }
 if(acc.stars>=5)return {kind:'max',ready:false,label:'Fully ascended'}
 const cost=starCost(acc.stars)
 return {kind:'ascend',ready:canAscend(i),cost,
  label:'Ascend to '+'★'.repeat(acc.stars+1),note:acc.shards+' / '+cost.shards+' shards · ◆ '+cost.jade}
}
function hallRecruit(i){
 if(!recruit(i)){hallSay('error');return}
 hallSay('buy')
 selectHero(i)
 hallDialog('New wanderer recruited',heroes[i].name+' joins the sect',
  '<div class="hd-portrait">'+heroPortrait(i)+'</div><p>'+hallEsc(heroes[i].trait)+'</p>',[['Wonderful',null,'primary']])
}
function hallAscend(i){
 const before={level:account.heroes[i].level,stars:account.heroes[i].stars}
 if(!ascend(i)){hallSay('error');return}
 hallSay('star')
 const got=typeof artUnlocksBetween==='function'?artUnlocksBetween(i,before,account.heroes[i]):[]
 if(got.length){artArsFresh(got.map(d=>d.id));save()}
 selectHero(i)
 hallFlash(got.length?got.map(d=>d.name).join(' and ')+(got.length>1?' join':' joins')+' the arsenal':heroes[i].name+' ascended to '+'★'.repeat(account.heroes[i].stars))
}
const hallPortrait=(i,cls='')=>'<div class="hall-avatar'+(cls?' '+cls:'')+(isUnlocked(i)?'':' locked')+'" aria-hidden="true">'+heroPortrait(i)+'</div>'
// The hero's level as text plus progress towards the next level (full at the cap).
function hallLevel(i){
 const acc=account.heroes[i],cap=levelCap(acc),capped=acc.level>=cap
 return {text:'Level '+acc.level+' / '+cap,frac:capped?1:acc.xp/xpNeed(acc.level),capped,
  xp:capped?'Level cap reached · ascend to raise it':acc.xp+' / '+xpNeed(acc.level)+' XP'}
}

// ---------- Courtyard ----------
const hallStageLook=[['道','#86dfbd'],['火','#ff9b5e'],['月','#8fc8ff'],['渡','#f4a6c8'],['雪','#c9b8ff'],['关','#f0cf72']]
// A trial opens at its rank; from the fourth trial on, the previous trial's master must also have fallen once
// (meta.js stageUnlocked holds the rule; the menus ask it).
// What still keeps trial i closed: {short} fits a card, {full} is the whole rule ('' when open).
function hallStageLock(i){
 if(stageUnlocked(i))return {short:'',full:''}
 const rank=rankIndex()>i,beat=i>=3&&!((account.peril[i-1]||0)>=1)
 const reach='Reach '+(realms[i+1]?realms[i+1][1]:'a higher rank'),foe=(runBosses[i-1]?.name||'the previous master')+' in '+stages[i-1]
 const short=(runBosses[i-1]?.name||'the previous master').split(' ').slice(-2).join(' ')
 return {short:rank?'Defeat '+short:reach,
  full:rank?'Defeat '+foe:beat?reach+' and defeat '+foe:reach}
}
function hallCourt(){
 const i=chosen,h=heroes[i],acc=account.heroes[i],open=isUnlocked(i),q=buildHero(i),lv=hallLevel(i),sig=arts[h.weaponId]
 const roster=heroes.map((hero,j)=>{
  const a=account.heroes[j],tag=isUnlocked(j)?'★'+a.stars+' Lv'+a.level:'Locked'
  return '<button type="button" class="court-pick" data-act="hero" data-arg="'+j+'" aria-pressed="'+(j===i)+'" aria-label="'+hero.name+'">'+
   hallPortrait(j)+'<small>'+tag+'</small>'+(hallHeroAction(j).ready?'<em class="hall-dot"></em>':'')+'</button>'
 }).join('')
 const ext=hallCourtExt()
 return '<section class="hall-court">'+
  '<div class="court-figure'+(open?'':' locked')+'" aria-hidden="true">'+avatar(i)+'</div>'+
  '<div class="court-panel panel framed'+(ext?' has-ext':'')+'">'+       // has-ext: w8.css makes room for the chip row
   '<div class="kicker">Choose your wanderer</div>'+
   '<div class="court-roster">'+roster+'</div>'+
   '<h1>'+h.name+'</h1>'+hallStars(acc.stars)+
   '<div class="court-level"><span class="kicker">'+lv.text+'</span><span class="kicker court-power">Power '+power(q)+'</span></div>'+
   hallBar(lv.frac,'gold')+
   '<div class="court-weapon">'+(sig?hallGlyphHtml(sig,{size:'sm'}):'')+'<span>'+h.weapon+'</span></div>'+
   '<p class="court-trait">'+hallEsc(h.trait)+'</p>'+
   hallTrial()+
   ext+
   hallBeginButton()+hallOfflineNote()+
  '</div></section>'
}
// Opened from a folder (file://) the browser will not load the animated 3D characters, and there are no other
// hero or master bodies: say so, and where to play with them.
function hallOfflineNote(){
 if(location.protocol!=='file:'||typeof r3Gfx==='undefined'||r3Gfx.mode!=='3d')return ''
 return '<p class="court-offline">Opened from a folder, the browser blocks the 3D characters. Play at '+
  '<b>sworntotheend.michaelyklam.me</b>, or open this folder through any local web server. Your progress here is kept.</p>'
}
// Extension chips (hallExt.court) between the trial picker and Begin: they wrap so all stay visible (w8.css).
function hallCourtExt(){
 const html=hallExtHtml(hallExt.court)
 return html?'<div class="court-ext" data-scroll="courtExt">'+html+'</div>':''
}
function hallTrial(){
 // Six trials: two rows of compact cards (hud.css .court-stages.many); the chosen trial's modifiers show below them.
 const many=stages.length>3
 const cards=stages.map((name,i)=>{
  const open=stageUnlocked(i),lock=hallStageLock(i),look=hallStageLook[i]||['道','#deb978'],best=account.peril[i]||0
  const sub=open?(best?'Tribulation '+best+' open':many?'Master undefeated':stageInfo[i]):lock.short
  return '<button type="button" class="court-stage" data-act="stage" data-arg="'+i+'" aria-pressed="'+(i===stage)+'"'+(open?'':' disabled')+
   ' style="--c:'+look[1]+'" title="'+hallEsc(name+' · '+(open?stageInfo[i]:lock.full))+'"><b>'+(open?look[0]:'锁')+'</b><span>'+name+'</span><small>'+hallEsc(sub)+'</small></button>'
 }).join('')
 const max=account.peril[stage]||0
 const info=peril?'Foes ×'+(+runPerilHp(peril).toFixed(1))+' health, ×'+(+runPerilDmg(peril).toFixed(2))+' damage · gear tier '+(1+stage*2+peril):
  max?'No tribulation · gear tier '+(1+stage*2):'Defeat this trial’s master to unlock tribulations'
 return '<div class="court-trial"><div class="kicker">Trial</div><div class="court-stages'+(many?' many':'')+'">'+cards+'</div>'+
  '<div class="court-peril">'+hallBtn('−','peril',-1,'btn sm',peril<=0,' aria-label="Lower tribulation"')+
  '<div><b>'+(peril?'Tribulation '+peril:'No tribulation')+'</b>'+(many?'<small class="court-mods">'+hallEsc(stageInfo[stage]||'')+'</small>':'')+'<small>'+info+'</small></div>'+
  hallBtn('+','peril',1,'btn sm',peril>=max,' aria-label="Raise tribulation"')+'</div></div>'
}
function hallBeginButton(){
 if(isUnlocked(chosen))return '<button type="button" id="begin" class="btn primary court-begin" data-act="begin">Enter the courtyard <span aria-hidden="true">→</span></button>'+
  '<p class="court-note">Survive '+clock(runLength)+', then defeat the master. Rewards are kept win or lose.</p>'
 const act=hallHeroAction(chosen)
 if(act.kind==='recruit')return '<button type="button" id="begin" class="btn primary court-begin" data-act="begin"'+(act.ready?'':' disabled')+'>'+act.label+'</button>'+
  '<p class="court-note">'+act.note+' · shards come from bounties, elite chests and the trial masters.</p>'
 return '<button type="button" id="begin" class="btn primary court-begin" disabled>锁 '+act.label+'</button><p class="court-note">Earn Renown by defeating foes.</p>'
}
function hallBegin(){
 if(isUnlocked(chosen)){start();return}
 if(hallHeroAction(chosen).ready)hallRecruit(chosen)
}

// ---------- page frame ----------
function hallHead(kicker,title,tools=''){
 return '<header class="sheet-head"><div><span class="kicker">'+kicker+'</span><h2>'+title+'</h2></div>'+(tools?'<div class="sheet-tools">'+tools+'</div>':'')+'</header>'
}
// Rebuilds the lobby preview of the chosen hero after any progression change, then re-renders.
function hallChanged(){
 if(state==='ready')p=buildHero(chosen)
 hallRefresh()
}

// ---------- Armory ----------
const hallSorts={
 rarity:(a,b)=>b.rarity-a.rarity||b.tier-a.tier||b.plus-a.plus||b.id-a.id,
 tier:(a,b)=>b.tier-a.tier||b.rarity-a.rarity||b.plus-a.plus||b.id-a.id,
 newest:(a,b)=>b.id-a.id
}
const hallSortNames={rarity:'Rarity',tier:'Tier',newest:'Newest'}
// Unequipped items in the bag, filtered and sorted as chosen.
function hallBagItems(){
 return account.bag.filter(it=>!isEquipped(it)&&(hallUi.slot==='all'||it.slot===hallUi.slot)).sort(hallSorts[hallUi.sort]||hallSorts.rarity)
}
// '<li>' lines for a {stat: value} object, in STATS order (keys STATS lacks go last).
function hallStatList(t){
 const order=Object.keys(STATS),rank=k=>order.includes(k)?order.indexOf(k):order.length
 return Object.keys(t).filter(k=>t[k]).sort((a,b)=>rank(a)-rank(b)).map(k=>'<li>'+fmtStat(k,t[k])+'</li>').join('')
}
function hallArmory(){
 const it=itemById(hallUi.item)
 if(!it)hallUi.item=0
 const fresh=account.bag.filter(x=>x.fresh).length
 const tools='<span class="pill">Bag '+account.bag.length+' / '+bagCap+'</span>'+
  (fresh?hallBtn('Mark '+fresh+' new as seen','seenAll','','btn sm ghost'):'')+hallBtn('Salvage…','bulk','','btn sm danger')
 return '<section class="hall-sheet sheet-armory'+(it?' has-drawer':'')+'">'+hallHead('Equipment kept between runs','Armory',tools)+
  '<div class="armory-grid"><div class="armory-worn panel">'+hallWorn()+'</div>'+
  '<div class="armory-bag panel">'+hallBag()+'</div></div>'+
  (it?hallItemPanel(it):'')+'</section>'
}
function hallWorn(){
 const rows=slots.map(s=>{
  const it=itemById(account.equip[s.id])
  if(!it)return '<div class="worn-row empty"><div class="tile empty"><b>'+s.glyph+'</b></div><div class="worn-text"><span class="kicker">'+s.name+'</span><p>Empty · '+STATS[s.main].name+' slot</p></div></div>'
  const r=rarities[it.rarity],main=itemStats(it)[s.main]
  return '<button type="button" class="worn-row" data-act="item" data-arg="'+it.id+'"'+(hallUi.item===it.id?' aria-pressed="true"':'')+'>'+hallTileHtml(it)+
   '<div class="worn-text"><span class="kicker">'+s.name+'</span><b style="color:'+r[1]+'">'+hallEsc(it.name)+(it.plus?' +'+it.plus:'')+'</b><small>'+fmtStat(s.main,main)+'</small></div></button>'
 }).join('')
 const {t,u}=gearTotals()
 const effects=[...u].map(id=>uniqueList.find(x=>x.id===id)).filter(Boolean)
  .map(x=>'<li class="unique"><b>'+x.name+'</b>'+x.desc+'</li>').join('')
 return '<h3>Equipped</h3><div class="worn-list">'+rows+'</div><h3>Combined bonuses</h3>'+
  (Object.keys(t).length?'<ul class="stat-list">'+hallStatList(t)+'</ul>':'<p class="hall-empty">Nothing equipped yet. Gear drops from elites, events, masters and, rarely, from any foe.</p>')+
  (effects?'<h3>Legendary effects</h3><ul class="stat-list effects">'+effects+'</ul>':'')
}
function hallBag(){
 const filters=[['all','All'],...slots.map(s=>[s.id,s.glyph+' '+s.name])].map(([id,label])=>
  hallBtn(label,'slot',id,'chip',false,' aria-pressed="'+(hallUi.slot===id)+'"')).join('')
 const sorts=Object.keys(hallSorts).map(k=>hallBtn(hallSortNames[k],'sort',k,'chip',false,' aria-pressed="'+(hallUi.sort===k)+'"')).join('')
 const items=hallBagItems()
 const grid=items.length?items.map(it=>hallTileHtml(it,'button',' type="button" data-act="item" data-arg="'+it.id+'" aria-label="'+hallEsc(it.name)+'"'+
  (hallUi.item===it.id?' aria-pressed="true"':''))).join(''):
  '<p class="hall-empty">'+(account.bag.length?'No unequipped items here.':'Your bag is empty. Defeat elites and complete events to find gear.')+'</p>'
 return '<div class="bag-bar"><div class="chips" role="group" aria-label="Filter by slot">'+filters+'</div>'+
  '<div class="chips" role="group" aria-label="Sort"><span class="kicker">Sort</span>'+sorts+'</div></div>'+
  '<div class="bag-grid">'+grid+'</div>'
}
// The item detail: a side drawer on wide screens, a bottom sheet on phones (CSS decides).
function hallItemPanel(it){
 const s=slotOf(it.slot),r=rarities[it.rarity],stats=itemStats(it),u=uniqueOf(it),worn=isEquipped(it),cost=enhanceCost(it)
 const lines=Object.entries(stats).map(([k,v],j)=>'<li'+(j?'':' class="main"')+'>'+fmtStat(k,v)+'</li>').join('')
 const canEnhance=it.plus<10&&account.stones>=cost.stones&&account.jade>=cost.jade
 const enhanceLabel=it.plus>=10?'Fully enhanced':'Enhance to +'+(it.plus+1)+'<small>'+hallStones(cost.stones)+' · '+hallJade(cost.jade)+'</small>'
 const salvageLabel='Salvage<small>'+(worn?'unequip first':it.locked?'unlock first':hallStones('+'+salvageValue(it)))+'</small>'
 return '<div class="drawer-scrim" data-act="itemClose"></div>'+
  '<aside class="item-drawer panel framed'+(it.rarity===4?' legend':'')+'" style="--r:'+r[1]+'" tabindex="-1" aria-label="Item details">'+
  hallBtn('✕','itemClose','','btn sm ghost drawer-close',false,' aria-label="Close"')+
  '<div class="item-body" data-scroll="item">'+
   '<div class="item-head">'+hallTileHtml(it)+'<div><h3 style="color:'+r[1]+'">'+hallEsc(it.name)+(it.plus?' +'+it.plus:'')+'</h3>'+
   '<span class="kicker">'+r[0]+' '+s.name+' · Tier '+it.tier+(worn?' · Equipped':'')+'</span></div></div>'+
   '<ul class="item-stats">'+lines+'</ul>'+
   (u?'<p class="item-unique"><span class="kicker">Legendary effect</span>'+u.desc+'</p>':'')+hallCompare(it)+
  '</div>'+
  '<div class="item-actions">'+
   hallBtn(worn?'Unequip':'Equip','equip',it.id,'btn '+(worn?'ghost':'primary'))+
   hallBtn(enhanceLabel,'enhance',it.id,'btn',!canEnhance)+
   '<div class="item-row">'+hallBtn(it.locked?'锁 Unlock':'Lock','lock',it.id,'btn ghost',false,' aria-pressed="'+!!it.locked+'"')+
   hallBtn(salvageLabel,'salvage',it.id,'btn danger',worn||it.locked)+'</div>'+
   '<p class="item-purse">You have '+hallJade(account.jade)+' · '+hallStones(account.stones)+'</p>'+
  '</div></aside>'
}
// Stat differences against the item worn in the same slot.
function hallCompare(it){
 const worn=itemById(account.equip[it.slot])
 if(!worn||worn===it)return ''
 const a=itemStats(it),b=itemStats(worn),rows=[]
 for(const k of Object.keys(STATS)){
  const d=(a[k]||0)-(b[k]||0)
  if(Math.abs(d)>=.05)rows.push('<li class="'+(d>0?'up':'down')+'">'+(d>0?'▲ ':'▼ ')+fmtStat(k,Math.abs(d)).replace(/^[+−]/,'')+'</li>')
 }
 const ua=uniqueOf(it),ub=uniqueOf(worn)
 if(ub&&ub!==ua)rows.push('<li class="down">▼ Loses '+ub.name+'</li>')
 if(ua&&ua!==ub)rows.push('<li class="up">▲ Gains '+ua.name+'</li>')
 return '<div class="item-compare"><span class="kicker">Compared with '+hallEsc(worn.name)+(worn.plus?' +'+worn.plus:'')+'</span>'+
  '<ul>'+(rows.join('')||'<li>No difference</li>')+'</ul></div>'
}
function hallOpenItem(id){
 const it=itemById(+id)
 if(!it)return
 hallUi.item=it.id
 if(it.fresh){it.fresh=false;save()}
 hallSay('open')
 hallRefresh()
 const drawer=$('#hall .item-drawer')
 if(drawer&&!drawer.contains(document.activeElement))drawer.focus({preventScroll:true})
}
function hallSalvage(it){
 const n=salvage(it)
 if(!n)return
 hallUi.item=0
 hallChanged()
 hallFlash('Salvaged for '+n+' Spirit Stones')
}
function hallBulkSalvage(){
 const pool=account.bag.filter(it=>!isEquipped(it)&&!it.locked)
 const tiers=[0,1,2].map(max=>{
  const list=pool.filter(it=>it.rarity<=max),value=list.reduce((a,it)=>a+salvageValue(it),0)
  return [(max?rarities[max][0]+' and below':'Common only')+'<small>'+hallCount(list.length,'item')+' · '+hallStones('+'+value)+'</small>',
   list.length?()=>{let n=0;for(const it of list)n+=salvage(it);hallUi.item=0;hallChanged();hallFlash('Salvaged '+hallCount(list.length,'item')+' for '+n+' Spirit Stones')}:null,
   'danger',!list.length]
 })
 hallDialog('Bulk salvage','Break down unwanted gear',
  '<p>Equipped and locked items are always kept. Salvaging returns Spirit Stones, plus half of those spent enhancing.</p>',
  [...tiers,['Cancel',null,'ghost']])
}

// ---------- Meridians (skill tree) ----------
const hallKinds={root:'Origin',minor:'Minor point',major:'Major point',keystone:'Keystone'}
const hallNodeSize={root:30,minor:13,major:19,keystone:30}
const hallBranch=n=>treeBranches[n.branch]||{name:'Origin',glyph:'元',color:'#deb978'}
// The chart's frame in tree units: the nodes' bounding box plus room for the branch labels.
// The layout never changes after load, so it is measured once.
function hallTreeBox(){
 if(hallUi.box)return hallUi.box
 const xs=treeNodes.map(n=>n.x),ys=treeNodes.map(n=>n.y),pad=110
 const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad,w=Math.max(...xs)+pad-x,h=Math.max(...ys)+pad-y
 return hallUi.box={x,y,w,h,cx:x+w/2,cy:y+h/2}
}
// k=1 shows the whole chart; by default phones open a little closer so the points are big enough to tap.
function hallTreeView(k){
 if(!hallUi.view){const b=hallTreeBox();hallUi.view={cx:b.cx,cy:b.cy,k:k||(matchMedia('(max-width:760px)').matches?1.4:1)}}
 return hallUi.view
}
function hallTreeTransform(){
 const b=hallTreeBox(),v=hallTreeView()
 return 'translate('+b.cx+' '+b.cy+') scale('+v.k+') translate('+(-v.cx)+' '+(-v.cy)+')'
}
function hallTreeSvg(){
 const box=hallTreeBox(),jade=account.jade,root=treeNodes.find(n=>n.kind==='root')||treeNodes[0]
 const states=new Map(treeNodes.map(n=>[n.id,treeState(n.id)]))
 const reach=Math.max(...treeNodes.map(n=>Math.hypot(n.x-root.x,n.y-root.y)))
 const rings=[.25,.5,.75,1].map(f=>'<circle class="tree-ring" cx="'+root.x+'" cy="'+root.y+'" r="'+Math.round(reach*f)+'"/>').join('')
 let links=''
 const drawn=new Set()
 for(const n of treeNodes)for(const id of n.links){
  const m=treeNode(id),pair=[n.id,id].sort().join('|')
  if(!m||drawn.has(pair))continue
  drawn.add(pair)
  const a=states.get(n.id),b=states.get(id),cls=a==='owned'&&b==='owned'?'owned':a==='owned'||b==='owned'?'open':'locked'
  const color=n.branch===m.branch||m.kind==='root'?hallBranch(n).color:n.kind==='root'?hallBranch(m).color:'#deb978'
  links+='<line class="tree-link '+cls+'" style="--c:'+color+'" x1="'+n.x+'" y1="'+n.y+'" x2="'+m.x+'" y2="'+m.y+'"/>'
 }
 const nodes=treeNodes.map(n=>hallTreeNode(n,states.get(n.id),jade)).join('')
 const labels=treeBranches.map((br,b)=>{
  const tips=treeNodes.filter(n=>n.branch===b)
  if(!tips.length)return ''
  const far=tips.reduce((a,n)=>Math.hypot(n.x-root.x,n.y-root.y)>Math.hypot(a.x-root.x,a.y-root.y)?n:a)
  const d=Math.hypot(far.x-root.x,far.y-root.y)||1,x=root.x+(far.x-root.x)*(d+52)/d,y=root.y+(far.y-root.y)*(d+52)/d
  return '<g class="tree-label" style="--c:'+br.color+'" transform="translate('+Math.round(x)+' '+Math.round(y)+')">'+
   '<text class="tree-label-glyph" y="-4">'+br.glyph+'</text><text class="tree-label-name" y="18">'+br.name+'</text></g>'
 }).join('')
 return '<svg class="tree-svg" viewBox="'+box.x+' '+box.y+' '+box.w+' '+box.h+'" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Meridian Chart">'+
  '<defs><radialGradient id="hallTreeGlow"><stop offset="0" stop-color="#deb978" stop-opacity=".16"/><stop offset="1" stop-color="#deb978" stop-opacity="0"/></radialGradient></defs>'+
  '<g class="tree-view" transform="'+hallTreeTransform()+'">'+
  '<circle cx="'+root.x+'" cy="'+root.y+'" r="'+Math.round(reach*.7)+'" fill="url(#hallTreeGlow)"/>'+rings+links+nodes+labels+'</g></svg>'
}
function hallTreeNode(n,st,jade){
 const br=hallBranch(n),r=hallNodeSize[n.kind]||13,afford=st==='open'&&jade>=n.cost
 const cls='tree-node '+st+' k-'+n.kind+(afford?' afford':'')+(hallUi.node===n.id?' sel':'')
 const shape=n.kind==='keystone'?'<rect class="tn-body" x="'+(-r*.75)+'" y="'+(-r*.75)+'" width="'+r*1.5+'" height="'+r*1.5+'" rx="4" transform="rotate(45)"/>':
  '<circle class="tn-body" r="'+r+'"/>'
 const ring=n.kind==='major'?'<circle class="tn-ring" r="'+(r+5)+'"/>':''
 const halo=afford?'<circle class="tn-pulse" r="'+(r+6)+'"/>':''
 const sel=hallUi.node===n.id?'<circle class="tn-sel" r="'+(r+10)+'"/>':''
 const mark=n.kind==='minor'?'':'<text class="tn-glyph" y="1">'+br.glyph+'</text>'
 const label=n.name+' · '+(st==='owned'?'opened':'◆ '+n.cost)
 return '<g class="'+cls+'" style="--c:'+br.color+'" transform="translate('+n.x+' '+n.y+')" data-act="node" data-arg="'+n.id+'" tabindex="0" role="button" aria-label="'+hallEsc(label)+'">'+
  '<title>'+hallEsc(label)+'</title>'+halo+sel+ring+shape+mark+'</g>'
}
function hallTree(){
 const n=hallUi.node&&treeNode(hallUi.node),totals=treeTotals(),owned=treeNodes.filter(x=>treeState(x.id)==='owned').length
 const legend='<ul class="tree-legend"><li class="owned">Opened</li><li class="afford">Affordable</li><li class="open">Reachable</li><li class="locked">Sealed</li></ul>'
 const branches=treeBranches.map((br,b)=>hallBtn('<b style="color:'+br.color+'">'+br.glyph+'</b> '+br.name,'branch',b,'chip')).join('')
 return '<section class="hall-tree">'+
  '<div class="tree-stage" tabindex="-1">'+hallTreeSvg()+
   '<div class="tree-zoom">'+hallBtn('+','zoom',1.35,'btn sm',false,' aria-label="Zoom in"')+hallBtn('−','zoom',1/1.35,'btn sm',false,' aria-label="Zoom out"')+
   hallBtn('⤢','fit','','btn sm',false,' aria-label="Show the whole chart"')+'</div>'+
   '<div class="tree-hint kicker">Drag to pan · scroll or pinch to zoom</div>'+
  '</div>'+
  '<aside class="tree-panel panel framed" data-scroll="tree">'+
   '<span class="kicker">The Meridian Chart</span><h2>Meridians</h2>'+
   '<div class="tree-purse"><div><span class="kicker">Jade available</span><b class="cur-jade">◆ '+account.jade+'</b></div>'+
   '<div><span class="kicker">Invested</span><b>◆ '+treeSpent()+'</b></div></div>'+
   '<div class="tree-detail">'+(n?hallNodeDetail(n):'<p class="hall-empty">Select a point on the chart. Points linked to an opened point can be bought with Jade; every bonus applies to all wanderers.</p>'+legend)+'</div>'+
   '<h3>Branches</h3><div class="chips tree-branches">'+branches+'</div>'+
   '<h3>Total bonuses · '+(owned-1)+' / '+(treeNodes.length-1)+' opened</h3>'+
   (Object.keys(totals).length?'<ul class="stat-list">'+hallStatList(totals)+'</ul>':'<p class="hall-empty">No meridians opened yet.</p>')+
   hallBtn('Reset the chart<small>full refund · ◆ '+treeSpent()+'</small>','respec','','btn danger tree-reset',!treeSpent())+
  '</aside></section>'
}
function hallNodeDetail(n){
 const br=hallBranch(n),st=treeState(n.id),stats=hallStatList(n.stats||{})
 let action
 if(st==='owned')action='<p class="tree-state owned">✓ Opened</p>'
 else if(st==='locked')action=hallBtn('Sealed<small>open a linked point first · ◆ '+n.cost+'</small>','buy',n.id,'btn',true)
 else if(account.jade<n.cost)action=hallBtn('Need ◆ '+(n.cost-account.jade)+' more<small>costs ◆ '+n.cost+'</small>','buy',n.id,'btn',true)
 else action=hallBtn('Open for ◆ '+n.cost,'buy',n.id,'btn primary')
 return '<div class="tree-node-head" style="--c:'+br.color+'">'+hallGlyphHtml({glyph:br.glyph,color:br.color},{locked:st==='locked'})+
  '<div><span class="kicker">'+br.name+' · '+(hallKinds[n.kind]||n.kind)+'</span><h3>'+hallEsc(n.name)+'</h3></div></div>'+
  '<p>'+hallEsc(n.desc)+'</p>'+(stats?'<ul class="stat-list">'+stats+'</ul>':'')+action
}
function hallTreeBuy(id){
 const n=treeNode(id)
 if(!n||!treeBuy(id)){hallSay('error');return}
 hallSay('buy')
 hallChanged()
 hallFlash(n.name+' opened')
}
function hallRespec(){
 const spent=treeSpent()
 if(!spent)return
 hallDialog('Reset the chart','Close every meridian?',
  '<p>All points except the origin close, and every piece of Jade invested returns to you. You can reopen them at any time.</p><p class="hd-big">◆ '+spent+' refunded</p>',
  [['Reset and refund ◆ '+spent,()=>{const jade=treeRespec();hallUi.node='';hallChanged();hallFlash(jade+' Jade refunded')},'danger'],['Keep my meridians',null,'ghost']])
}
// Centres the chart on a branch and zooms in on it.
function hallFocusBranch(b){
 const list=treeNodes.filter(n=>n.branch===b)
 if(!list.length)return
 const v=hallTreeView()
 v.cx=list.reduce((a,n)=>a+n.x,0)/list.length;v.cy=list.reduce((a,n)=>a+n.y,0)/list.length;v.k=1.9
 hallTreeApply()
}

// ---------- Meridians: pan and zoom ----------
const hallPointers=new Map()          // active pointers on the chart: id → {x, y, node pressed}
const hallDrag={moved:0}              // pixels moved since the press (a tap only counts below 7)
function hallTreeApply(){
 const g=$('#hall .tree-view')
 if(g)g.setAttribute('transform',hallTreeTransform())
}
function hallTreeClamp(){
 const v=hallTreeView(),b=hallTreeBox()
 v.cx=Math.max(b.x,Math.min(b.x+b.w,v.cx));v.cy=Math.max(b.y,Math.min(b.y+b.h,v.cy))
}
// Zooms by f keeping the chart point under the screen point (x, y) in place; without a point, the centre.
function hallZoom(f,x,y){
 const svg=$('#hall .tree-svg'),m=svg&&svg.getScreenCTM(),v=hallTreeView(),b=hallTreeBox()
 const k=Math.max(.8,Math.min(4,v.k*f))
 if(!m||k===v.k)return
 const at=x===undefined?{x:b.cx,y:b.cy}:new DOMPoint(x,y).matrixTransform(m.inverse())
 const px=v.cx+(at.x-b.cx)/v.k,py=v.cy+(at.y-b.cy)/v.k
 v.k=k;v.cx=px-(at.x-b.cx)/k;v.cy=py-(at.y-b.cy)/k
 hallTreeClamp();hallTreeApply()
}
// Pans by a distance in screen pixels.
function hallPan(dx,dy){
 const svg=$('#hall .tree-svg'),m=svg&&svg.getScreenCTM(),v=hallTreeView()
 if(!m)return
 v.cx-=dx/m.a/v.k;v.cy-=dy/m.d/v.k
 hallTreeClamp();hallTreeApply()
}
function hallPinch(){
 const [a,b]=[...hallPointers.values()]
 return b?{d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null
}
function hallPointerDown(e){
 if(!e.target.closest('.tree-stage')||e.target.closest('.tree-zoom'))return
 // A primary pointer means nothing else is pressed: forget any pointer whose release was missed.
 if(e.isPrimary){hallPointers.clear();hallDrag.moved=0}
 hallPointers.set(e.pointerId,{x:e.clientX,y:e.clientY,node:e.target.closest('[data-act="node"]')})
 // A second finger makes this a pinch, never a tap.
 if(hallPointers.size>1)hallDrag.moved=99
}
function hallPointerMove(e){
 const prev=hallPointers.get(e.pointerId)
 if(!prev)return
 const before=hallPinch(),now={x:e.clientX,y:e.clientY,node:prev.node}
 hallPointers.set(e.pointerId,now)
 const stage=$('#hall .tree-stage')
 if(before){
  const after=hallPinch()
  hallDrag.moved=99
  hallZoom(after.d/(before.d||after.d),after.x,after.y)
  hallPan(after.x-before.x,after.y-before.y)
  return
 }
 hallDrag.moved+=Math.abs(now.x-prev.x)+Math.abs(now.y-prev.y)
 if(hallDrag.moved<7)return
 // Capture only once a drag starts, so a plain tap still clicks the node under it.
 if(stage&&!stage.hasPointerCapture(e.pointerId))stage.setPointerCapture(e.pointerId)
 hallPan(now.x-prev.x,now.y-prev.y)
}
// A node is selected on release, not on click: Chromium drops the click of a tap that comes within a few
// hundred ms of a pan. Real pointer clicks on nodes are therefore ignored in hallActs.node.
// A tap only counts when it is pressed and released on the same node.
function hallPointerUp(e){
 const down=hallPointers.get(e.pointerId)
 const tap=e.type==='pointerup'&&hallPointers.size===1&&down&&hallDrag.moved<7&&!e.button
 hallPointers.delete(e.pointerId)
 const node=tap&&e.target.closest&&e.target.closest('[data-act="node"]')
 if(!node||down.node!==node)return
 hallSelectNode(node.dataset.arg)
}
function hallWheel(e){
 if(!e.target.closest('.tree-stage'))return
 e.preventDefault()
 hallZoom(Math.exp(-Math.max(-300,Math.min(300,e.deltaY))*.0016),e.clientX,e.clientY)
}
function hallSelectNode(id){
 if(hallDrag.moved>=7||!treeNode(id))return
 hallUi.node=id
 hallRefresh()
 hallRevealDetail()
}
// On phones the side panel scrolls on its own under the chart: scroll it (and only it) so the node detail
// and its Buy button are in view after a pick.
function hallRevealDetail(){
 const pane=$('#hall .tree-panel'),detail=$('#hall .tree-detail')
 if(!pane||!detail)return
 const a=pane.getBoundingClientRect(),b=detail.getBoundingClientRect()
 if(b.top<a.top)pane.scrollTop+=b.top-a.top-8
 else if(b.bottom>a.bottom)pane.scrollTop+=Math.min(b.bottom-a.bottom+8,b.top-a.top-8)
}

// ---------- Wanderers ----------
function hallHeroes(){
 const i=chosen
 const roster=heroes.map((h,j)=>{
  const a=account.heroes[j],act=hallHeroAction(j)
  return '<button type="button" class="hero-card" data-act="hero" data-arg="'+j+'" aria-pressed="'+(j===i)+'" style="--c:'+h.color+'">'+hallPortrait(j)+
   '<span><b>'+h.name+'</b>'+(isUnlocked(j)?hallStars(a.stars)+'<small>Level '+a.level+'</small>':'<small>'+(act.kind==='recruit'?act.note:'Locked')+'</small>')+'</span>'+
   (act.ready?'<em class="hall-dot"></em>':'')+'</button>'
 }).join('')
 return '<section class="hall-sheet sheet-heroes">'+hallHead('The wanderers of your sect','Wanderers')+
  '<div class="heroes-grid"><div class="hero-roster">'+roster+'</div><div class="hero-detail">'+hallHeroTop(i)+
  '<div class="hero-cols"><div class="panel">'+hallHeroStats(i)+'</div><div class="panel">'+hallLevelTrack(i)+'</div>'+
  '<div class="panel">'+hallStarTrack(i)+'</div><div class="panel">'+hallHeroArts(i)+'</div>'+
  hallExtHtml(hallExt.hero,i,html=>'<div class="panel hero-ext">'+html+'</div>')+'</div></div></div></section>'
}
function hallHeroTop(i){
 const h=heroes[i],acc=account.heroes[i],lv=hallLevel(i),act=hallHeroAction(i),open=isUnlocked(i)
 let button
 if(act.kind==='recruit')button=hallBtn(act.label+'<small>'+act.note+'</small>','recruit',i,'btn primary',!act.ready)
 else if(act.kind==='ascend')button=hallBtn(act.label+'<small>'+acc.shards+' / '+act.cost.shards+' shards · '+hallJade(act.cost.jade)+'</small>','ascend',i,'btn primary',!act.ready)
 else button='<button type="button" class="btn" disabled>'+(act.kind==='max'?'★★★★★ Fully ascended':'锁 '+act.label)+'</button>'
 return '<div class="hero-top panel framed" style="--c:'+h.color+'">'+hallPortrait(i,'hero-big')+
  '<div class="hero-id"><span class="kicker">'+h.weapon+'</span><h3>'+h.name+'</h3>'+hallStars(acc.stars)+
  '<p>'+hallEsc(h.trait)+'</p>'+
  (open?'<div class="hero-xp"><span class="kicker">'+lv.text+'</span><small>'+lv.xp+'</small></div>'+hallBar(lv.frac,'gold'):'')+
  '<p class="hero-shards">'+acc.shards+' '+h.name+' shards</p></div>'+
  '<div class="hero-actions">'+button+(open?hallBtn('Train in the courtyard →','nav','court','btn ghost'):'')+'</div></div>'
}
function hallHeroStats(i){
 const q=buildHero(i),num=v=>Number(v)||0
 const cells=[['Power',power(q)],['Damage',Math.round(num(q.damage)*num(q.dmgMul))],['Health',Math.round(num(q.max))],
  ['Crit',Math.round(Math.min(.75,num(q.crit))*100)+'% ×'+num(q.critDmg).toFixed(2)],['Reduction',Math.round(Math.min(60,num(q.armor)))+'%'],
  ['Attack speed','×'+num(q.haste).toFixed(2)],['Area','×'+num(q.area).toFixed(2)],['Move speed',Math.round(num(q.speed))],
  ['Wind Step',num(q.dashCd).toFixed(2)+'s'+(q.dashCharges>1?' ×'+q.dashCharges:'')],['Revives',num(q.lives)],
  ['Pickup',Math.round(num(q.pickup))],['Art slots',q.weaponSlots+' · '+q.passiveSlots+' · '+q.inscriptionSlots]]
 return '<h3>Attributes</h3><div class="hero-stats">'+cells.map(([k,v])=>'<div><span class="kicker">'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'+
  '<p class="hall-note">Includes level, stars, talents, equipment and meridians. Art slots: weapons · passives · inscriptions.</p>'
}
function hallLevelTrack(i){
 const h=heroes[i],acc=account.heroes[i],cap=levelCap(acc),top=levelCap({stars:5}),at=l=>(Math.max(1,l)-1)/(top-1)*100
 const marks=h.talents.map(([l,name])=>'<i class="lt-mark'+(acc.level>=l?' on':'')+'" style="left:'+at(l)+'%" title="Level '+l+' · '+hallEsc(name)+'"></i>').join('')+
  (typeof artArsenal==='function'?artArsenal(i).filter(r=>r.def.unlock&&r.def.unlock.level&&!r.def.unlock.stars).map(r=>'<i class="lt-mark art'+(acc.level>=r.def.unlock.level?' on':'')+'" style="left:'+at(r.def.unlock.level)+'%" title="Level '+r.def.unlock.level+' · '+hallEsc(r.def.name)+'"></i>').join(''):'')
 const talents=h.talents.map(([l,name,desc])=>'<li class="'+(acc.level>=l?'on':l>cap?'far':'')+'"><span class="lt-lv">'+(acc.level>=l?'✓':'Lv '+l)+'</span>'+
  '<div><b>'+name+'</b><p>'+desc+'</p></div></li>').join('')
 return '<h3>Level track</h3><div class="level-track"><div class="lt-fill" style="width:'+at(acc.level)+'%"></div>'+
  '<div class="lt-cap" style="left:'+at(cap)+'%"><span class="kicker">Cap '+cap+'</span></div>'+marks+'</div>'+
  '<div class="lt-scale"><span>1</span><span>'+top+'</span></div>'+
  '<p class="hall-note">Each level: +2 health and +2% damage. Wanderers earn experience on every run; each star raises the cap by 10.</p>'+
  '<ul class="perk-list">'+talents+'</ul>'
}
function hallStarTrack(i){
 const h=heroes[i],acc=account.heroes[i]
 const perks=[[1,'Wanderer','Level cap 10 · the signature weapon and trait · a second weapon at level 3, a passive at level 6, a union at level 10'],...starPerks]
 const steps=perks.map(([s,name,desc])=>{
  if(s===3)[name,desc]=h.signature
  const cost=s>1?starCost(s-1):null,state=acc.stars>=s?'on':acc.stars+1===s?'next':''
  return '<li class="'+state+'"><span class="st-star">★'+s+'</span><div><b>'+name+'</b><p>'+desc+'</p>'+
   (cost&&acc.stars<s?'<small>'+cost.shards+' shards · '+hallJade(cost.jade)+'</small>':'')+'</div></li>'
 }).join('')
 return '<h3>Star track</h3><p class="hall-note">Each star: +8% damage and health, +10 level cap. Ascending costs shards and Jade.</p><ul class="perk-list star-list">'+steps+'</ul>'
}
// Wave 8 Arsenal track: every exclusive weapon, passive and union of the hero in unlock order (arts.js artArsenal).
// Unlocks the player has not seen yet (account.arsenal.fresh) are marked New for this lobby visit, then cleared.
const hallArsNow=new Set()
if(typeof gameOn==='function')gameOn('start',()=>hallArsNow.clear())
function hallHeroArts(i){
 const h=heroes[i],acc=account.heroes[i]
 if(typeof artArsenal!=='function')return '<h3>'+h.name+'’s arts</h3>'
 const rows=artArsenal(i),first=rows.findIndex(r=>!r.open)
 const fresh=account.arsenal&&Array.isArray(account.arsenal.fresh)?account.arsenal.fresh:[]
 const mine=fresh.filter(id=>rows.some(r=>r.def.id===id&&r.open))
 if(mine.length){
  for(const id of mine)hallArsNow.add(id)
  account.arsenal.fresh=fresh.filter(id=>!mine.includes(id))
  try{save()}catch{}
 }
 const html=rows.map((r,k)=>{
  const d=r.def,u=d.unlock||{},isNew=r.open&&hallArsNow.has(d.id)
  const kick=r.slot+(r.open?d.signature?'':' · unlocked':' · unlocks at '+(u.stars?'★'+u.stars:'hero level '+u.level))
  const prog=r.open?'':'<small class="ars-prog">'+(u.stars?'★'+acc.stars+' / ★'+u.stars:'Level '+acc.level+' / '+u.level)+'</small>'
  let body
  if(artArsUnion(d)){
   // An unlocked union is named (the results already announced it by name); a locked one stays a mystery until forged.
   const seen=account.seen['fus:'+d.id],known=seen||r.open,parts=d.needs.map(id=>arts[id]?arts[id].name:id).join(' + ')
   body=hallGlyphHtml(d,{fused:seen&&r.open,locked:!seen||!r.open})+'<div><span class="kicker">'+kick+(isNew?' <em class="ars-new">New</em>':'')+'</span>'+prog+
    '<b>'+(known?d.name:'Unknown union')+'</b><p>'+(known?hallEsc(d.desc)+(seen?'':' Awaken both weapons in one run to forge it.'):'Awaken both weapons in one run to forge it.')+'</p><p class="awaken">'+parts+' · both awakened</p></div>'
  }else body=hallGlyphHtml(d,{locked:!r.open})+'<div><span class="kicker">'+kick+(isNew?' <em class="ars-new">New</em>':'')+'</span>'+prog+
   '<b>'+d.name+'</b><p>'+hallEsc(d.desc)+'</p>'+hallAwakenLine(d)+'</div>'
  return '<li class="'+(r.open?'on':k===first?'next':'far')+(isNew?' new':'')+'" data-ars="'+d.id+'">'+body+'</li>'
 }).join('')
 return '<h3>Arsenal</h3><p class="hall-note">'+hallEsc(h.name)+'’s own arts: new ones unlock with hero levels and stars.</p><ul class="art-list arsenal-track">'+html+'</ul>'
}
// "Awakens with Spirit Seal → Heavenfall", hiding the awakened name until it has been seen.
function hallAwakenLine(a){
 if(!a.awaken)return ''
 const need=arts[a.awaken.needs],seen=account.seen['awk:'+a.id]
 return '<p class="awaken">Max level + '+(need?need.name:a.awaken.needs)+' → <b>'+(seen?a.awaken.name:'???')+'</b>'+(seen?' · '+hallEsc(a.awaken.desc):'')+'</p>'
}
function hallUnionHtml(f){
 const seen=account.seen['fus:'+f.id],parts=f.needs.map(id=>arts[id]?arts[id].name:id).join(' + ')
 return hallGlyphHtml(f,{fused:seen,locked:!seen})+'<div><span class="kicker">Union'+(f.hero!==undefined&&heroes[f.hero]?' · '+heroes[f.hero].name+' only':'')+'</span>'+
  '<b>'+(seen?f.name:'Unknown union')+'</b><p>'+(seen?hallEsc(f.desc):'Awaken both weapons in one run to forge it.')+'</p><p class="awaken">'+parts+' · both awakened</p>'+
  (typeof artUnlocked==='function'&&!artUnlocked(f)?'<p class="ars-lock">Sealed until '+artUnlockText(f).replace('Hero','hero')+'</p>':'')+'</div>'
}

// ---------- Library ----------
const hallLibTabs=[['weapon','Weapons'],['passive','Passives'],['inscription','Inscriptions'],['union','Unions'],['manual','Manuals']]
function hallLibrary(){
 const list=Object.values(arts),known=list.filter(a=>account.seen[a.id]).length+fusions.filter(f=>account.seen['fus:'+f.id]).length
 const count=id=>{
  if(id==='union')return fusions.filter(f=>account.seen['fus:'+f.id]).length+' / '+fusions.length
  if(id==='manual')return manualIds.filter(learned).length+' / '+manualIds.length
  const of=list.filter(a=>a.kind===id)
  return of.filter(a=>account.seen[a.id]).length+' / '+of.length
 }
 const tabs=hallLibTabs.map(([id,name])=>hallBtn(name+' <small>'+count(id)+'</small>','lib',id,'chip',false,' aria-pressed="'+(hallUi.lib===id)+'"')).join('')
 let body
 if(hallUi.lib==='union')body='<ul class="lib-grid">'+fusions.map(f=>'<li class="lib-card">'+hallUnionHtml(f)+'</li>').join('')+'</ul>'
 else if(hallUi.lib==='manual')body=hallManuals()
 else body='<ul class="lib-grid">'+list.filter(a=>a.kind===hallUi.lib).map(hallLibCard).join('')+'</ul>'
 return '<section class="hall-sheet sheet-library">'+hallHead('Codex of the martial arts','Library',
  '<span class="pill">Discovered '+known+' / '+(list.length+fusions.length)+'</span>')+
  '<div class="chips lib-tabs" role="group" aria-label="Codex section">'+tabs+'</div>'+body+'</section>'
}
function hallLibCard(a){
 const seen=account.seen[a.id],open=hallUi.libOpen===a.id&&seen
 const owner=a.hero!==undefined&&heroes[a.hero]
 let hint=a.manual?'A secret manual: collect '+pagesPerManual+' pages to learn it.':a.signature&&owner?'Revealed in '+owner.name+'’s first run.':
  owner?'Only '+owner.name+' can learn this art.':'Offered among the arts during runs.'
 const lock=typeof artUnlocked==='function'&&!artUnlocked(a)?artUnlockText(a).replace('Hero','hero'):''
 if(lock&&!seen)hint='Only '+owner.name+' can learn this art · unlocks at '+lock+'.'
 const tags=[a.signature&&'Signature',owner&&owner.name+' only',a.manual&&'Manual',lock&&'Locked'].filter(Boolean)
 const catalyst=a.kind==='passive'?Object.values(arts).filter(w=>w.awaken&&w.awaken.needs===a.id).map(w=>w.name):[]
 const details=open?'<ol class="lib-levels">'+(a.levels||[]).map(l=>'<li>'+hallEsc(l)+'</li>').join('')+'</ol>'+
  (catalyst.length?'<p class="awaken">Awakens '+catalyst.join(', ')+'</p>':''):''
 return '<li class="lib-card'+(seen?'':' unseen')+(open?' open':'')+'">'+
  '<button type="button" data-act="libOpen" data-arg="'+a.id+'"'+(seen?' aria-expanded="'+open+'"':' disabled')+'>'+
  hallGlyphHtml(a,{locked:!seen,awake:seen&&account.seen['awk:'+a.id]})+
  '<div><span class="kicker">'+([...tags,seen&&'max '+a.max].filter(Boolean).join(' · ')||a.kind)+'</span><b>'+(seen?a.name:'Undiscovered')+'</b>'+
  '<p>'+(seen?hallEsc(a.desc):hint)+'</p>'+(seen&&lock?'<p class="ars-lock">Locked · unlocks at '+lock+'</p>':'')+(seen?hallAwakenLine(a):'')+details+'</div></button></li>'
}
function hallManuals(){
 const rows=manualIds.map(id=>{
  const a=arts[id],n=Math.min(pagesPerManual,account.pages[id]||0),done=learned(id)
  return '<li class="lib-card manual'+(n?'':' unseen')+'">'+hallGlyphHtml(a,{locked:!n})+
   '<div><span class="kicker">'+(done?'Learned · offered in runs':n+' / '+pagesPerManual+' pages')+'</span><b>'+(n?a.name:'Unknown manual')+'</b>'+
   '<p>'+(n?hallEsc(a.desc):'Pages drop from elite chests, events, masters and, very rarely, any foe.')+'</p>'+hallBar(n/pagesPerManual,done?'xp':'gold')+'</div></li>'
 }).join('')
 return '<p class="hall-note lib-note">Collect '+pagesPerManual+' pages of a secret manual to add its art to your level-up choices.</p><ul class="lib-grid">'+rows+'</ul>'
}

// ---------- Bounties ----------
const hallBountyGlyph={kills:'斩',elites:'精',seconds:'时',wins:'胜',items:'宝',level:'级',forge:'锻',events:'劫',awakens:'醒',unions:'合'}
function hallBounties(){
 const d=daily(),reward=hallJade(bountyReward.jade)+' · '+hallStones(bountyReward.stones)+' · '+bountyReward.shards+' hero shards'
 const cards=d.list.map((b,k)=>{
  const type=bountyTypes.find(t=>t.id===b.type)||{text:()=>b.type},n=bountyProgress(b),done=n>=b.goal
  const shown=b.type==='seconds'?Math.floor(n/60)+' / '+b.goal/60+' min':n+' / '+b.goal
  const button=b.claimed?'<span class="bounty-done">✓ Claimed</span>':done?hallBtn('Claim','claim',k,'btn primary'):'<span class="bounty-status">In progress</span>'
  return '<li class="bounty panel'+(b.claimed?' claimed':done?' ready':'')+'">'+hallGlyphHtml({glyph:hallBountyGlyph[b.type]||'榜',color:done?'#86dfbd':'#deb978'},{size:'lg'})+
   '<div class="bounty-body"><b>'+type.text(b.goal)+'</b>'+hallBar(n/b.goal,done?'xp':'gold')+'<span class="kicker">'+shown+'</span><p>'+reward+'</p></div>'+button+'</li>'
 }).join('')
 const all=d.list.every(b=>b.claimed)
 const bonus='<li class="bounty bonus panel framed'+(d.bonus?' claimed':all?' ready':'')+'">'+hallGlyphHtml({glyph:'赏',color:'#ffb54a'},{size:'lg',awake:all&&!d.bonus})+
  '<div class="bounty-body"><b>Complete all three</b><p>An Epic or better piece of equipment and 5 hero shards.</p>'+hallPips(d.list.filter(b=>b.claimed).length,d.list.length)+'</div>'+
  (d.bonus?'<span class="bounty-done">✓ Claimed</span>':all?hallBtn('Claim reward','bonus','','btn primary'):'<span class="bounty-status">In progress</span>')+'</li>'
 const left=new Date().setHours(24,0,0,0)-Date.now(),hours=Math.floor(left/36e5),mins=Math.floor(left/6e4)%60
 return '<section class="hall-sheet sheet-bounties">'+hallHead('New contracts every day · renew in '+hours+'h '+mins+'m','Bounties')+
  '<ul class="bounty-list">'+cards+bonus+'</ul><p class="hall-note">Progress counts across every run you play today, win or lose.</p></section>'
}
// Past local midnight daily() deals the new day's contracts, so a Claim on the old page finds nothing:
// redraw the page and say why instead of leaving dead buttons on screen.
function hallClaimFailed(day){
 hallSay('error')
 hallRefresh()
 if(account.daily?.day!==day)hallFlash('New contracts have arrived')
}
function hallClaim(k){
 const day=account.daily?.day,b=daily().list[+k],hero=b&&claimBounty(b)
 if(hero==null){hallClaimFailed(day);return}
 hallSay('claim')
 hallChanged()
 hallFlash('+'+bountyReward.jade+' Jade · +'+bountyReward.stones+' Spirit Stones · +'+bountyReward.shards+' '+heroes[hero].name+' shards')
}
function hallClaimBonus(){
 const day=account.daily?.day,got=claimBonus()
 if(!got){hallClaimFailed(day);return}
 hallSay('claim')
 hallChanged()
 const it=got.item,stored=got.stored!==false
 hallDialog('All bounties complete','The guild’s reward',
  '<div class="hd-tile">'+hallTileHtml(it)+'</div><p class="hd-big" style="color:'+rarities[it.rarity][1]+'">'+hallEsc(it.name)+'</p>'+
  '<p>'+rarities[it.rarity][0]+' '+slotOf(it.slot).name+' · Tier '+it.tier+(stored?'':' · your bag was full, so it was salvaged')+'</p><p>+5 '+heroes[got.hero].name+' shards</p>',
  [...(stored?[['View in the armory',()=>{hallOpen('armory');hallOpenItem(it.id)},'primary']]:[]),['Close',null,'ghost']])
}

// ---------- Records ----------
function hallRecords(){
 const rank=rankIndex(),next=realms[rank+1],t=account.totals
 // Thirty ranks: show the current one, two before and two after; the whole ladder is on the Ranks page (ranks.js).
 const path=realms.map(([need,title,reward],k)=>Math.abs(k-rank)>2?'':'<li class="'+(k<rank?'on':k===rank?'now':'')+'"><span class="rk-mark">'+(k<=rank?'✓':'◇')+'</span>'+
  '<div><b>'+title+'</b><p>'+reward+'</p></div><span class="kicker">'+need+' Renown</span></li>').join('')
 const prev=realms[rank][0],toNext=next?'<div class="rank-next"><span class="kicker">'+account.fame+' / '+next[0]+' Renown to '+next[1]+'</span>'+
  hallBar((account.fame-prev)/(next[0]-prev),'gold')+'</div>':'<p class="hall-note">The highest rank of the sect is yours.</p>'
 const cells=[['Renown',account.fame],['Runs',t.runs],['Victories',account.wins],['Best time',clock(account.best||0)],
  ['Foes defeated',t.kills],['Elites',t.elites],['Masters slain',t.bosses],['Gear found',t.items]]
 const trials=stages.map((name,k)=>{
  const look=hallStageLook[k]||['道','#deb978'],open=stageUnlocked(k),best=account.peril[k]||0
  return '<li style="--c:'+look[1]+'">'+hallGlyphHtml({glyph:look[0],color:look[1]},{locked:!open})+'<div><b>'+name+'</b><p>'+
   hallEsc(open?stageInfo[k]:'Opens when you '+hallStageLock(k).full.replace(/^./,ch=>ch.toLowerCase()))+'</p></div>'+
   '<span class="kicker">'+(open?(best?'Tribulation '+best+' open':'Master undefeated'):'Locked')+'</span>'+hallPips(best,Math.max(best,3))+'</li>'
 }).join('')
 return '<section class="hall-sheet sheet-records">'+hallHead('Path of cultivation','Records')+
  '<div class="records-grid"><div class="panel"><h3>Ranks · '+realms[rank][1]+'</h3>'+toNext+'<ul class="rank-path">'+path+'</ul>'+
  (hallAllPages().some(pg=>pg.id==='ranks')?'<p class="rank-all">'+hallBtn('All '+realms.length+' ranks →','nav','ranks','btn ghost sm')+'</p>':'')+
  '<p class="hall-note">Renown: 1 per foe, 5 per elite, 50 per master defeated.</p></div>'+
  '<div class="records-side"><div class="panel"><h3>Lifetime</h3><div class="hero-stats">'+cells.map(([k,v])=>'<div><span class="kicker">'+k+'</span><b>'+v+'</b></div>').join('')+'</div></div>'+
  '<div class="panel"><h3>Trials and tribulations</h3><ul class="trial-list">'+trials+'</ul>'+
  '<p class="hall-note">Defeat a trial’s master to open its next tribulation: tougher foes, better gear, more Jade.</p></div>'+
  hallExtHtml(hallExt.records,undefined,html=>'<div class="panel records-ext">'+html+'</div>')+
  (persistent?'':'<p class="hall-note warn">Storage is unavailable: progress lasts only for this session.</p>')+'</div></div></section>'
}

// ---------- page rendering ----------
const hallViews={
 court:hallCourt,
 heroes:hallHeroes,
 armory:hallArmory,
 tree:hallTree,
 library:hallLibrary,
 bounties:hallBounties,
 records:hallRecords
}
// An extension page (hallExt.pages): its view() HTML inside the usual sheet. hallHead(kicker, title, tools) gives
// it the same heading as the built-in pages.
function hallExtPage(id){
 const pg=hallExt.pages.find(x=>x&&x.id===id)
 return '<section class="hall-sheet sheet-ext sheet-'+hallEsc(id)+'">'+(pg?hudExtCall(pg.view):'')+'</section>'
}
// Rebuilds the current page, keeping scroll positions and keyboard focus where they were.
function hallRenderPage(){
 const view=$('#hallPage'),active=document.activeElement
 const focus=active&&view.contains(active)&&active.dataset.act?[active.dataset.act,active.dataset.arg]:null
 const scrolls=[[null,view.scrollTop,0],...[...view.querySelectorAll('[data-scroll]')].map(el=>[el.dataset.scroll,el.scrollTop,el.scrollLeft])]
 view.dataset.page=hallUi.page
 view.innerHTML=hallViews[hallUi.page]?hallViews[hallUi.page]():hallExtPage(hallUi.page)
 for(const [key,top,left] of scrolls){
  const el=key?view.querySelector('[data-scroll="'+key+'"]'):view
  if(el){el.scrollTop=top;if(left)el.scrollLeft=left}
 }
 // Sideways strips that hold more than they show get a fade at the edge (w8.css .vow-minis.more).
 for(const el of view.querySelectorAll('.vow-minis'))el.classList.toggle('more',el.scrollWidth>el.clientWidth+1)
 if(focus){
  const el=view.querySelector('[data-act="'+focus[0]+'"][data-arg="'+CSS.escape(focus[1]||'')+'"]')
  if(el&&!el.disabled)el.focus({preventScroll:true})
 }
}

// ---------- input ----------
const hallActs={
 nav:page=>hallOpen(page),
 help:()=>{hallUi.ui='';hudHelp()},        // the help overlay says 'open' itself (hud.js)
 gfx:()=>hallSettings(),
 hero:i=>selectHero(+i),
 stage:i=>{if(!stageUnlocked(+i))return;stage=+i;peril=Math.min(peril,account.peril[stage]||0);hallRefresh()},
 peril:d=>{peril=Math.max(0,Math.min(account.peril[stage]||0,peril+ +d));hallRefresh()},
 // On phones #begin sits where the results' "Return to the courtyard" was: the second tap of a double-tap
 // there must not start a run. Only real pointer clicks (detail>0) wait; keys and scripted clicks never do.
 begin:(a,el,e)=>{if(e&&e.detail>0&&performance.now()-hallUi.shownAt<500)return;hallBegin()},
 recruit:i=>hallRecruit(+i),
 ascend:i=>hallAscend(+i),
 item:id=>hallOpenItem(id),
 itemClose:()=>{hallUi.item=0;hallRefresh();hallSay('close')},
 slot:id=>{hallUi.slot=id;hallRefresh()},
 sort:k=>{hallUi.sort=k;hallRefresh()},
 seenAll:()=>{for(const it of account.bag)it.fresh=false;save();hallRefresh()},
 bulk:()=>hallBulkSalvage(),
 equip:id=>{const it=itemById(+id);if(it){equip(it);hallChanged();hallSay('equip')}},
 enhance:id=>{const it=itemById(+id);if(it&&enhance(it)){hallChanged();hallFlash(it.name+' enhanced to +'+it.plus);hallSay('upgrade')}else hallSay('error')},
 lock:id=>{const it=itemById(+id);if(it){it.locked=!it.locked;save();hallRefresh()}},
 lib:id=>{hallUi.lib=id;hallUi.libOpen='';hallRefresh()},
 libOpen:id=>{hallUi.libOpen=hallUi.libOpen===id?'':id;hallRefresh()},
 claim:k=>hallClaim(k),
 bonus:()=>hallClaimBonus(),
 node:(id,el,e)=>{if(e&&e.detail>0)return;hallSelectNode(id)},   // real taps/clicks select in hallPointerUp
 buy:id=>hallTreeBuy(id),
 respec:()=>hallRespec(),
 zoom:f=>hallZoom(+f),
 fit:()=>{hallUi.view=null;hallTreeView(1);hallTreeApply()},
 branch:b=>hallFocusBranch(+b),
 salvage:id=>{
  const it=itemById(+id)
  if(!it)return
  if(it.rarity<3&&!it.plus){hallSalvage(it);return}
  hallDialog('Salvage','Break down '+hallEsc(it.name)+(it.plus?' +'+it.plus:'')+'?','<p>This '+rarities[it.rarity][0]+' item is gone for good.</p>',
   [['Salvage for '+hallStones('+'+salvageValue(it)),()=>hallSalvage(it),'danger'],['Keep it',null,'ghost']])
 }
}
function hallClick(e){
 const el=e.target.closest('[data-act]')
 if(!el||el.disabled||!hallActs[el.dataset.act])return
 if(el.dataset.act!=='begin')hallUi.shownAt=0    // the lobby has been used, so it has been seen: #begin's grace ends
 hallPress(el,e)
}
// Runs hallActs[act](arg, el, event) for a pressed [data-act] element and emits exactly one 'ui' event for it:
// 'click', or the kind the action named with hallSay().
function hallPress(el,e){
 hallUi.ui='click';hallUi.what=el.dataset.act
 try{hallActs[el.dataset.act](el.dataset.arg,el,e)}
 finally{
  const kind=hallUi.ui
  hallUi.ui=null
  if(kind)gameEmit('ui',kind,hallUi.what)
 }
}
// hallSay(kind, what): the 'ui' event for what just happened: click, open, close, page, buy, equip, upgrade, error,
// star, claim ('' for silence). Inside a press the first kind named replaces the plain 'click'; elsewhere it is
// emitted at once.
function hallSay(kind,what){
 if(hallUi.ui===null){if(kind)gameEmit('ui',kind,what)}
 else if(hallUi.ui==='click'){hallUi.ui=kind;if(what!==undefined)hallUi.what=what}
}
function hallKey(e){
 const act=e.target.dataset&&e.target.dataset.act
 // Holding Enter after closing Help would re-activate the focused '?' button and reopen it.
 if(act==='help'&&e.key==='Enter'&&e.repeat){e.preventDefault();return}
 // SVG nodes are not buttons, so Enter and Space are handled here.
 if(act==='node'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();hallDrag.moved=0;hallSelectNode(e.target.dataset.arg);return}
 if(e.target.closest('.tree-stage')){
  const pan={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key]
  if(pan){e.preventDefault();hallPan(...pan);return}
  if(e.key==='+'||e.key==='='){hallZoom(1.35);return}
  if(e.key==='-'){hallZoom(1/1.35);return}
 }
 if(e.key!=='Escape')return
 if(hallUi.item){hallUi.item=0;hallRefresh()}
 else if(hallUi.node){hallUi.node='';hallRefresh()}
}

// ---------- dialog (#hallDialog) and notices ----------
// actions: [[label, fn|null, extra classes, disabled]]; every button closes the dialog before running fn.
function hallDialog(kicker,title,body,actions){
 const d=$('#hallDialog')
 if(!d)return
 hallUi.actions=actions
 // Called again while open (a feature redrawing its own dialog): keep the scroll and the focus on the pressed button.
 const act=d.open&&d.contains(document.activeElement)?document.activeElement.dataset:null
 const again=act&&act.act&&act.act!=='dlg'?[act.act,act.arg||'']:null,top=d.open?d.scrollTop:0
 d.innerHTML='<header><span class="kicker">'+kicker+'</span><h2>'+title+'</h2></header>'+
  '<div class="hd-body">'+body+'</div>'+
  '<footer>'+actions.map(([label,,cls,off],i)=>hallBtn(label,'dlg',i,'btn '+(cls||''),off)).join('')+'</footer>'
 if(!d.open){d.showModal();hallSay('open','dialog')}
 // Focus the safe choice (ghost) when there is one, so Enter never confirms something destructive.
 const first=(again&&d.querySelector('[data-act="'+again[0]+'"][data-arg="'+CSS.escape(again[1])+'"]:enabled'))||
  d.querySelector('footer .btn.ghost:enabled')||d.querySelector('footer .btn:enabled')
 // Without preventScroll a tall dialog would open scrolled down to its buttons, hiding the heading.
 if(first)first.focus({preventScroll:true})
 d.scrollTop=again?top:0
}
function hallDialogClick(e){
 const d=$('#hallDialog'),r=d.getBoundingClientRect()
 // A click on the dialog element itself outside its box is a click on the backdrop.
 if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){hallCloseDialog();hallSay('close','dialog');return}
 // Graphics options (r3lobby.js) change a setting and keep the dialog open.
 const opt=e.target.closest('[data-gfx]')
 if(opt){if(!opt.disabled&&typeof r3lGfxClick==='function'){r3lGfxClick(opt);hallSay('click','setting')};return}
 // Settings rows that features registered (hud.js hudExt.settings).
 if(hudSetClick(e.target))return
 const el=e.target.closest('[data-act]')
 if(!el||el.disabled)return
 if(el.dataset.act!=='dlg'){
  // A [data-act] button a feature put in the dialog body: hallActs[act](arg, el, event), and the dialog stays
  // open (the action closes it with hallCloseDialog() or redraws it with hallDialog()).
  if(hallActs[el.dataset.act])hallPress(el,e)
  return
 }
 // A footer button closes the dialog and then runs its action: one 'ui' event for the press.
 const fn=hallUi.actions[+el.dataset.arg]?.[1]
 hallUi.ui='click';hallUi.what='dlg'
 try{hallCloseDialog();if(fn)fn()}
 finally{
  const kind=hallUi.ui
  hallUi.ui=null
  if(kind)gameEmit('ui',kind,hallUi.what)
 }
}
// The Settings dialog (the gear button): the graphics rows of r3lobby.js, then the rows features registered in
// hudExt.settings. It opens in Classic 2D too.
function hallSettings(){
 const gfx=typeof r3lGfxBody==='function'?r3lGfxBody():'',ext=hudSetHtml()
 hallDialog('Sect Hall','Settings',(gfx&&ext?'<div class="set-head kicker">Graphics</div>':'')+gfx+ext||
  '<p>There is nothing to set here yet.</p>',[['Done',null,'primary']])
}
function hallCloseDialog(){
 const d=$('#hallDialog')
 if(d&&d.open)d.close()
}
function hallFlash(msg){
 const el=hallRef('flash')
 if(!el)return
 el.textContent=msg
 el.classList.add('on')
 clearTimeout(hallUi.flashTimer)
 hallUi.flashTimer=setTimeout(()=>el.classList.remove('on'),2600)
}
// One-time notice after the old linear upgrades were refunded by the save migration.
function hallRefundNotice(){
 if(!(account.refund>0))return
 const jade=account.refund
 account.refund=0
 save()
 hallDialog('The Meridian Chart','Your cultivation was refunded',
  '<p>The seven cultivation paths have become the <b>Meridian Chart</b>, a web of permanent upgrades. '+
  'Every piece of Jade you spent on them has been returned.</p><p class="hd-big">◆ '+jade+' Jade refunded</p>',
  [['Open the Meridian Chart',()=>hallOpen('tree'),'primary'],['Later',null,'ghost']])
}
