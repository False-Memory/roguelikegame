// In-run interface: the HUD drawn over the canvas, and the choice, pause, results and help overlays.
const modal=$('#overlay')
const hudRoot=$('#hud')
const hudRefs={}                  // HUD elements by data-ref, collected once below
const hudUi={live:false,mode:null,pick:null,seen:{},noticeTimer:0,openedAt:0,
 chipN:0,ui:'',result:null}       // chip refresh counter, the 'ui' event kind of the press being handled, last results
const hudKinds={weapon:'Weapon',passive:'Passive',inscription:'Inscription',fusion:'Union',boon:'Boon',blessing:'Blessing'}
// summary list, slot-count field on p, mark shown in an empty slot, heading
const hudSlotKinds=[['weapons','weaponSlots','武','Weapons'],['passives','passiveSlots','心','Passives'],['inscriptions','inscriptionSlots','符','Inscriptions']]
// Offered when a hand would otherwise be empty, so a run can never get stuck on the choice screen.
const hudRest={id:'rest',kind:'boon',name:'Steady Breath',glyph:'息',color:'#86dfbd',desc:'There is nothing new to learn right now. Carry on.',apply(){}}
// The event bus lives in game.js; this file also runs on a stub page without it (the HUD self-test).
const hudEmit=typeof gameEmit==='function'?gameEmit:()=>{}
// Extension points (W8-SPEC.md), filled by feature files when they load:
// chips: fn() → html or '' (live chips under the clock) · pause: fn() → html (a section of the pause menu) ·
// results: fn(result) → html (a section of the results panel) · settings: {id,label,kind,get,set,…} rows shown in
// the pause menu and in the lobby's Settings dialog.
const hudExt={chips:[],pause:[],results:[],settings:[]}
const hudExtBad=new WeakSet()
// Runs one extension function (hall.js uses it too): a throw is logged once and gives ''.
function hudExtCall(fn,arg){
 try{const s=fn(arg);return typeof s==='string'?s:''}
 catch(err){
  if(!hudExtBad.has(fn)){hudExtBad.add(fn);console.error('A UI extension failed',err)}
  return ''
 }
}

// Gameplay preferences stored in localStorage under mistbound.prefs.v1.
const hudPrefKey='mistbound.prefs.v1'
function hudPrefRead(){
 try{
  const o=JSON.parse(localStorage.getItem(hudPrefKey)||'{}')
  return o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 }catch{return {}}
}
function hudPrefWrite(patch){
 try{localStorage.setItem(hudPrefKey,JSON.stringify({...hudPrefRead(),...patch}))}catch{}
}
const hudAutoBoons=[
 ['ginseng','Ginseng','Ginseng Root','参','#ff9a8a','+30 health'],
 ['pouch','Jade','Jade Pouch','玉','#86dfbd','+5 ◆'],
 ['stone','Stone','Spirit Stone','◈','#8fc8ff','+1 ◈']
]
const hudAutoMeta=Object.fromEntries(hudAutoBoons.map(([id,short,name,glyph,color,gain])=>[id,{id,short,name,glyph,color,gain}]))
const hudAuto=(()=>{
 const o=hudPrefRead()
 return {boon:typeof o.autoBoon==='string'&&hudAutoMeta[o.autoBoon]?o.autoBoon:''}
})()
const hudPrefs=(()=>{
 const o=hudPrefRead()
 return {pauseOnUnfocus:typeof o.pauseOnUnfocus==='boolean'?o.pauseOnUnfocus:true}
})()
const hudAllBoons=choices=>Array.isArray(choices)&&choices.length>0&&
 choices.every(ch=>ch&&ch.kind==='boon')&&choices.some(ch=>!!hudAutoMeta[ch.id])
function hudSetAutoBoon(id){
 const next=hudAutoMeta[id]?id:''
 if(hudAuto.boon===next)return
 hudAuto.boon=next
 hudPrefWrite({autoBoon:next})
 if(hudUi.live){hudUi.chipN=0;hudChips()}
 if(hudUi.mode==='pause')hudPauseAutoSync()
}
function hudSetPauseOnUnfocus(on){
 const next=!!on
 if(hudPrefs.pauseOnUnfocus===next)return
 hudPrefs.pauseOnUnfocus=next
 hudPrefWrite({pauseOnUnfocus:next})
 hudSetRefresh()
}
hudExt.chips.push(()=>{
 const m=hudAutoMeta[hudAuto.boon]
 if(!m)return ''
 return '<button type="button" class="hud-chip hud-auto-chip" data-act="autoOff" tabindex="-1" style="--c:'+m.color+
  '" title="Auto-selecting '+m.name+' on maxed level-ups · click to turn off"><b>'+m.glyph+'</b>Auto · '+m.short+
  '<span class="hud-auto-x" aria-hidden="true">×</span></button>'
})
hudExt.settings.push(
 {
  id:'autoBoon',group:'Gameplay',label:'Maxed level-up',kind:'choice',
  options:[['','Ask'],...hudAutoBoons.map(([id,short])=>[id,short])],
  get:()=>hudAuto.boon,set:v=>hudSetAutoBoon(v)
 },
 {
  id:'pauseOnUnfocus',group:'Gameplay',label:'Pause on unfocus',kind:'toggle',
  get:()=>hudPrefs.pauseOnUnfocus,set:on=>hudSetPauseOnUnfocus(on)
 }
)

hudRoot.innerHTML=`
<div class="hud-top">
 <div class="hud-vitals">
  <div class="hud-portrait" data-ref="portrait"></div>
  <div class="hud-meters">
   <div class="hud-line"><span class="kicker">Health</span><span class="hud-lives" data-ref="lives"></span><span class="hud-ward" data-ref="ward" hidden>盾</span><b class="hud-num" data-ref="hpText"></b></div>
   <div class="bar hp" data-ref="hpBar"><i data-ref="hpFill"></i></div>
   <div class="hud-line"><b class="hud-level" data-ref="level"></b><div class="bar xp"><i data-ref="xpFill"></i></div><span class="hud-num hud-sub" data-ref="xpText"></span></div>
  </div>
 </div>
 <div class="hud-clock" data-ref="clock">
  <span class="kicker" data-ref="wave"></span>
  <strong class="hud-timer" data-ref="timer"></strong>
  <div class="hud-progress"><i data-ref="progress"></i></div>
  <span class="hud-peril" data-ref="peril" hidden></span>
 </div>
 <div class="hud-side">
  <div class="hud-purse"><span class="pill hud-jade" data-ref="jade"></span><span class="pill" data-ref="kills"></span></div>
  <button id="pause" class="btn sm" type="button" tabindex="-1" aria-label="Pause" data-ref="pause">Ⅱ</button>
 </div>
</div>
<div class="hud-chips" data-ref="chips"></div>
<div class="hud-boss" data-ref="boss" hidden><span class="hud-boss-name" data-ref="bossName"></span><div class="bar hp"><i data-ref="bossFill"></i></div></div>
<div class="hud-event" data-ref="event" hidden><b data-ref="eventName"></b><span data-ref="eventDesc"></span><div class="bar"><i data-ref="eventFill"></i></div></div>
<div class="hud-notice" data-ref="notice" aria-live="polite"></div>
<div class="hud-feed" data-ref="feed"></div>
<div class="hud-bottom">
 <div class="hud-build" data-ref="build"></div>
 <button id="dash" type="button" tabindex="-1" aria-label="Wind Step" data-ref="dash">
  <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><circle cx="20" cy="20" r="18" pathLength="100" data-ref="dashRing"/></svg>
  <b data-ref="dashText"></b><span class="pips" data-ref="dashPips"></span><span class="kicker">Wind Step</span>
 </button>
</div>`
for(const el of hudRoot.querySelectorAll('[data-ref]'))hudRefs[el.dataset.ref]=el

// ---------- small DOM helpers ----------
function hudEl(tag,cls,text){
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!==undefined)el.textContent=text
 return el
}
function hudButton(label,act,cls='btn'){
 const b=hudEl('button',cls,label)
 b.type='button';b.dataset.act=act
 return b
}
function hudPips(on,max){
 const pips=hudEl('span','pips')
 for(let i=0;i<max;i++)pips.append(hudEl('i',i<on?'on':''))
 return pips
}
// Choices and build entries come from other files; make sure the shared icon always gets a glyph and a colour.
function hudGlyph(def,opts={}){
 return artGlyph({...def,glyph:def.glyph||'✦',color:def.color||'#deb978'},opts)
}
const hudPct=v=>Math.round((v||0)*100)+'%'
const hudCompact=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?(n/1e3).toFixed(n>=1e5?0:1)+'k':String(Math.round(n))
const hudSum=list=>list.reduce((a,b)=>a+b,0)
// The choice, pause and results overlays must always open, or the run is stuck behind an empty screen;
// if building their contents throws, log it and use the fallback instead.
function hudTry(build,fallback){
 try{return build()}catch(err){console.error(err);return fallback}
}

// ---------- the HUD ----------
// hud() runs about 11 times a second, so every write goes through these: the DOM is touched only when a value changed.
function hudChanged(key,value){
 if(hudUi.seen[key]===value)return false
 hudUi.seen[key]=value
 return true
}
function hudText(ref,value){
 if(hudChanged(ref,value))hudRefs[ref].textContent=value
}
function hudFill(ref,ratio){
 const pct=Math.round(Math.max(0,Math.min(1,ratio||0))*200)/2
 if(hudChanged(ref,pct))hudRefs[ref].style.width=pct+'%'
}
function hudShown(ref,on){
 if(hudChanged(ref+'.shown',!!on))hudRefs[ref].hidden=!on
}
function hudFlag(ref,cls,on){
 if(hudChanged(ref+'.'+cls,!!on))hudRefs[ref].classList.toggle(cls,!!on)
}

function hud(){
 if(!hudUi.live||state==='ready')return
 hudVitals();hudClock();hudBanners();hudBuild();hudDash();hudChips()
}
// Extension chips (hudExt.chips): asked on every third refresh (about 4 times a second), written when the HTML changed.
function hudChips(){
 if(!hudExt.chips.length||hudUi.chipN++%3)return
 let html=''
 for(const fn of hudExt.chips)html+=hudExtCall(fn)
 if(hudChanged('chips',html))hudRefs.chips.innerHTML=html
}
function hudVitals(){
 hudText('hpText',Math.ceil(p.hp)+' / '+Math.round(p.max))
 hudFill('hpFill',p.hp/p.max)
 hudFlag('hpBar','low',p.hp<p.max*.3)
 hudText('lives','♥'.repeat(Math.max(0,p.lives||0)))
 hudShown('ward',p.wardCd>0)
 hudFlag('ward','on',p.ward)
 hudText('level','Lv '+p.level)
 hudFill('xpFill',p.xp/p.goal)
 hudText('xpText',Math.floor(p.xp)+' / '+Math.ceil(p.goal))
}
function hudClock(){
 // ascent.js: during the Ascent the clock shows the floor ({timer, wave, progress, final}), otherwise null.
 const asc=typeof ascHudClock==='function'?ascHudClock():null
 // The master's arrival (run.bossAt, earlier under a vow such as Burning Incense) sets the length of the bar and waves.
 const at=Number.isFinite(run.bossAt)&&run.bossAt>0?run.bossAt:runLength
 const waves=Math.max(1,Math.round(at/30)),final=asc?asc.final:!!boss||time>=(run.bossAt??runLength)
 hudText('timer',asc?asc.timer:clock(time))
 hudText('wave',asc?asc.wave:final?'FINAL DUEL':'WAVE '+Math.min(waves,1+Math.floor(time/30))+' / '+waves)
 hudFill('progress',asc?asc.progress:time/at)
 hudFlag('clock','final',final)
 hudShown('peril',peril>0)
 hudText('peril','TRIBULATION '+peril)
 hudText('jade','◆ '+jadeReward())
 hudText('kills',kills+' slain')
}
function hudBanners(){
 const duel=boss&&boss.hp>0
 hudShown('boss',duel)
 if(duel){
  hudText('bossName',boss.name||'Summit Master')
  hudFill('bossFill',boss.hp/boss.max)
 }
 const ev=run.event
 hudShown('event',ev)
 if(!ev)return
 hudText('eventName',ev.name)
 hudText('eventDesc',ev.desc||'')
 hudFill('eventFill',ev.t/ev.total)
 if(hudChanged('eventColor',ev.color||''))hudRefs.event.style.setProperty('--c',ev.color||'')
}
// The build bar is rebuilt only when the arts held, their levels or the slot counts change.
// The key is read straight from p, so artSummary() is not called on every refresh.
const hudBag=o=>o?Object.entries(o).map(([id,v])=>id+'='+v).join():''
function hudBuild(){
 const sig=[p.weapons,p.passives,p.inscriptions,p.awake,p.fused].map(hudBag).join('|')+'|'+p.weaponSlots+p.passiveSlots+p.inscriptionSlots
 if(!hudChanged('build',sig))return
 const summary=artSummary()
 const groups=hudSlotKinds.map(([list,cap,mark])=>hudSlotGroup(summary[list]||[],p[cap],mark))
 // The slot count lets hud.css shrink the slots on narrow screens so a full bar never overflows.
 hudRefs.build.style.setProperty('--n',groups.reduce((n,g)=>n+g.children.length,0))
 hudRefs.build.replaceChildren(...groups)
}
function hudSlotGroup(entries,cap,mark){
 const group=hudEl('div','hud-group')
 for(let i=0;i<Math.max(cap||0,entries.length);i++)group.append(hudSlot(entries[i],mark))
 return group
}
function hudSlot(entry,mark){
 const slot=hudEl('div','hud-slot')
 if(!entry){
  slot.classList.add('empty')
  slot.append(hudGlyph({glyph:mark,color:'#bda572'},{size:'sm',locked:true}))
 }else{
  slot.append(hudGlyph(entry,{size:'sm',awake:entry.awake,fused:entry.fused}))
  if(!entry.fused&&entry.max>0)slot.append(hudPips(entry.level,entry.max))
 }
 return slot
}
function hudDash(){
 const max=Math.max(1,p.dashCharges||1)
 const have=Math.max(0,Math.min(max,p.charges??(p.cool>0?0:1)))
 const left=Math.max(0,p.cool||0)
 // The ring fills toward the next charge and stays full once every charge is back.
 const ring=have>=max?50:Math.round((1-Math.min(1,left/(p.dashCd||1)))*50)
 hudFlag('dash','ready',have>0)
 hudText('dashText',have>0?'风':left.toFixed(1))
 if(hudChanged('dashRing',ring))hudRefs.dashRing.style.strokeDashoffset=100-ring*2
 if(hudChanged('dashPips',max>1?max+'/'+have:''))hudRefs.dashPips.replaceChildren(...(max>1?hudPips(have,max).children:[]))
}

function hudStart(){
 hudUi.live=true
 hudUi.seen={};hudUi.chipN=0
 hudRefs.portrait.innerHTML=heroPortrait(p.hero)
 hudRefs.portrait.style.setProperty('--c',heroes[p.hero].color)
 hudRoot.hidden=false
 hud()
}
function hudReset(){
 hudUi.live=false
 hudRoot.hidden=true
 hudClose()
 hudRefs.feed.replaceChildren()
 hudClearNotice()
}
function announce(msg){
 clearTimeout(hudUi.noticeTimer)
 // A fresh element restarts the fade animation without forcing a reflow.
 hudRefs.notice.replaceChildren(hudEl('span','',msg))
 hudUi.noticeTimer=setTimeout(hudClearNotice,2300)
 hudEmit('announce',msg)
}
function hudClearNotice(){
 clearTimeout(hudUi.noticeTimer)
 hudRefs.notice.replaceChildren()
}
function toast(html,color='#f6e8c9'){
 const item=hudEl('div','hud-toast')
 item.innerHTML=html
 item.style.color=color
 hudRefs.feed.prepend(item)
 while(hudRefs.feed.children.length>5)hudRefs.feed.lastChild.remove()
 setTimeout(()=>item.remove(),3600)
 hudEmit('toast',html,color)
}

// ---------- overlay plumbing ----------
function hudOpen(mode,...parts){
 hudUi.mode=mode
 hudUi.openedAt=performance.now()    // every deal, reroll and banish redraw restarts the grace below
 if(mode!=='choices')hudUi.pick=null
 modal.className='ov-'+mode+(typeof r3On!=='undefined'&&r3On?' ov-3d':'')
 hudRoot.classList.add('covered')    // hides the centre notice behind the overlay
 modal.replaceChildren(...parts)
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 // Focus the dialog itself, never a button: a Space or Enter still held from play must not pick a card.
 modal.focus({preventScroll:true})
}
function hudClose(){
 const was=hudUi.mode
 hudUi.mode=hudUi.pick=null
 hudRoot.classList.remove('covered')
 if(modal.open)modal.close()
 modal.replaceChildren()
 if(was==='help'){hudUi.ui='';hudEmit('ui','close','help')}
}
function hudHead(kicker,title){
 const head=hudEl('header','ov-head')
 head.append(hudEl('span','kicker',kicker),hudEl('h2','',title))
 return head
}
function hudSection(title,...children){
 const sec=hudEl('section','ov-sec')
 sec.append(hudEl('h3','',title),...children)
 return sec
}
function hudPill(text,tone){
 return hudEl('span','pill'+(tone?' ov-'+tone:''),text)
}
function hudTiles(items){
 const grid=hudEl('div','ov-tiles')
 for(const it of items)grid.append(itemTile(it,null))
 return grid
}
function hudLeave(page){
 ready()
 if(page)hallOpen(page)
}
const hudActions={
 gfx3d:()=>hudGfxSet({mode:'3d'}),gfx2d:()=>hudGfxSet({mode:'2d'}),
 gfxhigh:()=>hudGfxSet({quality:'high'}),gfxmedium:()=>hudGfxSet({quality:'medium'}),gfxlow:()=>hudGfxSet({quality:'low'}),
 resume:()=>resume(),
 end:()=>end(),
 close:()=>hudClose(),
 home:()=>hudLeave(),
 armory:()=>hudLeave('armory'),
 heroes:()=>hudLeave('heroes'),
 tree:()=>hudLeave('tree'),
 reroll:()=>hudReroll(),
 banish:()=>hudToggleBanish(),
 autoToggle:()=>hudToggleAuto(),
 autoOff:()=>hudSetAutoBoon('')
}
// Esc (the dialog's cancel event) resumes from pause and closes help; choices and results ignore it.
function hudDismiss(){
 if(hudUi.mode==='pause')resume()
 else if(hudUi.mode==='help')hudClose()
 else if(hudUi.pick?.banishing)hudToggleBanish()
 else if(hudUi.pick?.autoing)hudToggleAuto()
}
// Listens on window in the capture phase, so it sees keys wherever focus is while an overlay is open,
// and stops them there: the game's own key handler never sees them (P resuming must not re-pause).
function hudKey(e){
 if(!modal.open||!hudUi.mode)return
 e.stopPropagation()
 if(e.repeat){
  if(e.key==='Escape')e.preventDefault()    // a held Esc must not flicker between pause and resume
  return
 }
 const k=e.key.toLowerCase()
 if(hudUi.mode==='choices')hudChoiceKey(k,e)
 else if(hudUi.mode==='pause'&&k==='p')resume()
 else if(hudUi.mode==='pause'&&k.startsWith('arrow')&&document.activeElement?.closest?.('.ov-gfx-group'))hudGfxArrow(k,e)
 else if(k==='enter'&&e.target===modal){
  // Closing hands focus back to the button that opened the overlay; without this, Enter's default
  // action would then press that button (the lobby's "?" reopening the help).
  e.preventDefault()
  if(hudUi.mode==='help')hudClose()
  else if(hudUi.mode==='results')hudLeave()
 }
}
modal.tabIndex=-1
window.addEventListener('keydown',hudKey,true)
modal.addEventListener('cancel',e=>{e.preventDefault();hudDismiss()})
// A real click or tap (detail>0) that lands just after a hand or the results open is the tail of a
// double-click, a quick second tap or a Wind Step tap, aimed at the screen before: ignore it, so it cannot
// pick a card the player has not seen or skip the results. A scripted .click() has detail 0 and always counts.
const hudGrace={choices:350,results:500}
modal.addEventListener('click',e=>{
 if(e.detail>0&&performance.now()-hudUi.openedAt<(hudGrace[hudUi.mode]||0))return
 const card=e.target.closest('.choice')
 if(card){hudPick(+card.dataset.i);return}
 // Built-in and extension buttons alike: hudActions[act](arg, el, event). One 'ui' event per press: 'click',
 // or whatever the action put in hudUi.ui ('' for none).
 const el=e.target.closest('[data-act]'),act=el&&hudActions[el.dataset.act]
 if(!act){hudSetClick(e.target);return}
 hudUi.ui='click'
 try{act(el.dataset.arg,el,e)}finally{if(hudUi.ui)hudEmit('ui',hudUi.ui,el.dataset.act);hudUi.ui=''}
})
modal.addEventListener('input',e=>hudSetInput(e.target))
// Browsers may close a dialog on a repeated Esc or back gesture even though cancel was prevented.
// hudClose() clears the mode first, so a mode that is still set here means the browser closed it.
modal.addEventListener('close',()=>{
 if(modal.open||!hudUi.mode)return
 if(hudUi.mode==='pause')resume()
 else if(hudUi.mode==='help')hudClose()
 else{modal.showModal();modal.focus({preventScroll:true})}
})

// HUD buttons never keep keyboard focus, otherwise Space (the dash key) would also press them.
for(const b of [hudRefs.pause,hudRefs.dash])b.addEventListener('pointerdown',e=>e.preventDefault())
hudRefs.pause.addEventListener('click',()=>{hudRefs.pause.blur();pauseGame()})
// Dash on press, not release. The click that follows a real press has detail>0 and is skipped;
// a scripted click() has detail 0 and dashes.
hudRefs.dash.addEventListener('pointerdown',e=>{if(!e.button)dash()})
hudRefs.dash.addEventListener('click',e=>{hudRefs.dash.blur();if(!e.detail)dash()})
hudRefs.chips.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()})
hudRefs.chips.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(!b)return
 const act=b.dataset.act
 b.blur()
 if(act==='autoOff'){
  hudSetAutoBoon('')
  toast('Auto-select off · level-ups will pause again','#deb978')
  hudEmit('ui','click','autoOff')
 }else if(hudActions[act]){
  hudActions[act](b.dataset.arg,b,e)
  hudEmit('ui','click',act)
 }
})

// ---------- choice cards ----------
// Resolves an own-dealt hand silently when auto-select is on and only boon cards remain; returns true if handled.
function hudTryAutoChoice(opts={}){
 if(!hudAuto.boon||opts.choices)return false
 const choices=hudDeal()
 if(!hudAllBoons(choices)){opts._hand=choices;return false}
 const ch=choices.find(c=>c.id===hudAuto.boon)||choices[0]
 const meta=hudAutoMeta[ch.id]
 const hpBefore=p?p.hp:0
 try{ch.apply();hudEmit('picked',ch.id,ch.kind)}catch(err){console.error(err)}
 if(meta){
  let gain=meta.gain
  if(ch.id==='ginseng'&&p){
   const healed=Math.round(p.hp-hpBefore)
   gain=healed>0?'+'+healed+' health':(typeof runTune==='object'&&runTune.heal<=0?'no heal':'full health')
  }
  if(typeof float==='function'&&p)float(p.x,p.y,gain,ch.color)
  toast('Auto · <b>'+ch.name+'</b> ('+gain+')',ch.color)
 }
 return true
}
// Reroll and banish deal from artChoices(), so they are offered only for hands this file dealt itself
// (no opts.choices); allowReroll:false turns them off for such a hand, e.g. a chest.
function hudChoices(opts={}){
 const own=!opts.choices
 const pre=own&&Array.isArray(opts._hand)?opts._hand:null
 if(own&&'_hand' in opts)delete opts._hand
 const choices=own?(pre||hudDeal()):opts.choices.length?opts.choices.slice():[hudRest]
 const allBoons=own&&hudAllBoons(choices)
 hudUi.pick={choices,banishing:false,autoing:false,allBoons,extras:own&&opts.allowReroll!==false,
  title:opts.title||'Choose an art',kicker:opts.kicker||'LEVEL '+p.level+' · THIS RUN ONLY'}
 hudDrawChoices()
}
function hudChoiceHead(s){
 if(s.banishing)return hudHead('IT WILL NOT BE OFFERED AGAIN THIS RUN','Banish an art')
 if(s.autoing)return hudHead('REPEATS ON FUTURE MAXED LEVEL-UPS · ESC OR HUD CHIP TO TURN OFF','Choose a boon to auto-select')
 return hudHead(s.kicker,s.title)
}
function hudAutoBtn(on){
 const b=hudButton('','autoToggle','btn ghost ov-auto-btn')
 hudAutoBtnSync(b,on)
 return b
}
function hudAutoBtnSync(b,on){
 if(!b)return
 b.setAttribute('aria-pressed',!!on)
 b.replaceChildren(document.createTextNode(on?'Cancel auto-select':'Auto-select on level-up'),hudEl('kbd','','A'))
}
function hudToggleAuto(){
 const s=hudUi.pick
 if(!s?.allBoons||s.banishing)return
 s.autoing=!s.autoing
 modal.classList.toggle('autoing',s.autoing)
 const head=modal.querySelector('.ov-head')
 if(head)head.replaceWith(hudChoiceHead(s))
 hudAutoBtnSync(modal.querySelector('.ov-auto-btn'),s.autoing)
}
function hudDrawChoices(){
 const s=hudUi.pick
 const cards=hudEl('div','ov-cards')
 s.choices.forEach((ch,i)=>cards.append(hudCard(ch,i,s.banishing)))
 const actions=hudEl('div','ov-actions')
 if(s.extras&&p.rerolls>0&&!s.banishing&&!s.allBoons)actions.append(hudExtra('↻ Reroll',p.rerolls,'R','reroll'))
 if(s.extras&&p.banishes>0&&s.choices.some(hudCanBanish))actions.append(s.banishing?hudButton('Keep them all','banish','btn ghost'):hudExtra('⊘ Banish',p.banishes,'B','banish'))
 if(s.allBoons&&!s.banishing)actions.append(hudAutoBtn(s.autoing))
 hudOpen('choices',hudChoiceHead(s),cards,actions)
 modal.classList.toggle('banishing',s.banishing)
 modal.classList.toggle('autoing',!!s.autoing)
}
function hudExtra(label,left,key,act){
 const b=hudButton(label,act,'btn ghost')
 b.append(hudEl('b','',left),hudEl('kbd','',key))
 return b
}
const hudCanBanish=ch=>['weapon','passive','inscription'].includes(ch.kind)
function hudTag(ch){
 const kind=hudKinds[ch.kind]||'',tag=ch.tag||''
 return !tag||tag.toLowerCase()===kind.toLowerCase()?kind:kind+' · '+tag
}
function hudCard(ch,i,banishing){
 const card=hudEl('button','choice')
 card.type='button'
 card.dataset.i=i
 card.dataset.kind=ch.kind
 card.disabled=banishing&&!hudCanBanish(ch)
 card.style.setProperty('--c',ch.color||'#deb978')
 card.style.setProperty('--i',i)
 const icon=hudEl('span','ov-icon')
 icon.append(hudGlyph(ch,{size:'lg',fused:ch.kind==='fusion'}))
 card.append(hudEl('span','ov-key',i+1),hudEl('span','ov-tag',hudTag(ch)),icon,hudEl('span','ov-name',ch.name),hudCardLevel(ch),hudEl('span','ov-desc',ch.desc))
 const hint=ch.hint||(ch.kind==='fusion'?hudUnionParts(ch.id):'')
 if(hint)card.append(hudEl('span','ov-hint','✦ '+hint))
 return card
}
function hudUnionParts(id){
 return (fusions.find(f=>f.id===id)?.needs||[]).map(w=>arts[w]?.awaken?.name||arts[w]?.name||w).join(' + ')
}
// The line under a card's name: NEW and level pips for arts, the two awakened weapons it merges for a union.
function hudCardLevel(ch){
 const line=hudEl('span','ov-level')
 if(ch.kind==='fusion'){
  const parts=(fusions.find(f=>f.id===ch.id)?.needs||[]).filter(id=>arts[id])
  parts.forEach((id,i)=>line.append(...(i?[hudEl('b','ov-plus','+')]:[]),hudGlyph(arts[id],{size:'sm',awake:true})))
  return line
 }
 if(ch.isNew)line.append(hudEl('em','','NEW'))
 if(ch.level>0&&ch.max>0){
  const pips=hudPips(ch.level,ch.max)
  pips.children[ch.level-1]?.classList.add('next')
  line.append(pips)
  if(!ch.isNew)line.append(hudEl('small','','Lv '+ch.level))
 }
 return line
}
function hudPick(i){
 const s=hudUi.pick,ch=s?.choices[i]
 if(!ch)return
 if(s.banishing){hudBanish(i);return}
 const auto=s.autoing&&hudAutoMeta[ch.id]?ch:null
 hudUi.pick=null
 if(auto){
  hudSetAutoBoon(auto.id)
  toast('Auto-select on · <b>'+auto.name+'</b> · Esc to change',auto.color)
 }
 // Resume even if an art's apply() throws, so one bad card cannot freeze the run.
 try{ch.apply();hudEmit('picked',ch.id,ch.kind)}finally{resume()}
}
function hudReroll(){
 const s=hudUi.pick
 if(!s?.extras||s.banishing||!(p.rerolls>0))return
 p.rerolls--
 s.choices=hudDeal()
 hudDrawChoices()
 hudEmit('reroll')
}
function hudDeal(){
 const hand=hudTry(()=>artChoices(3),[])
 return hand.length?hand:[hudRest]
}
function hudToggleBanish(){
 const s=hudUi.pick
 if(!s?.extras||!(p.banishes>0))return
 s.banishing=!s.banishing
 hudDrawChoices()
}
// Banishing removes one card for the rest of the run and deals a single replacement; the others stay.
function hudBanish(i){
 const s=hudUi.pick,ch=s.choices[i]
 if(!hudCanBanish(ch))return
 artBanish(ch.id)
 p.banishes--
 s.choices.splice(i,1)
 const held=new Set(s.choices.map(c=>c.kind+c.id))
 const fresh=hudDeal().find(c=>!held.has(c.kind+c.id))
 if(fresh)s.choices.splice(i,0,fresh)
 s.banishing=false
 hudDrawChoices()
 hudEmit('banish',ch.id)
}
function hudChoiceKey(k,e){
 const n=Number(k)-1
 if(hudUi.pick.choices[n]){
  e.preventDefault()
  // A quick second press would otherwise pick from the next hand before it is seen.
  if(performance.now()-hudUi.openedAt<250)return
  if(!modal.querySelectorAll('.choice')[n].disabled)hudPick(n)
 }else if(k==='r')hudReroll()
 else if(k==='b')hudToggleBanish()
 else if(k==='a'&&hudUi.pick?.allBoons){
  e.preventDefault()
  if(performance.now()-hudUi.openedAt<350)return
  hudToggleAuto()
  hudEmit('ui','click','autoToggle')
 }
 else if(k.startsWith('arrow')){
  e.preventDefault()
  hudStepFocus(k==='arrowleft'||k==='arrowup'?-1:1)
 }
}
function hudStepFocus(dir){
 const cards=[...modal.querySelectorAll('.choice:enabled')],at=cards.indexOf(document.activeElement)
 if(cards.length)cards[at<0?(dir>0?0:cards.length-1):(at+dir+cards.length)%cards.length].focus()
}

// ---------- pause ----------
function hudPause(){
 const actions=hudEl('footer','ov-actions')
 // The controls reminder lives in the sticky footer, so content never scrolls up underneath it.
 actions.append(hudGfxRow(),hudButton('Resume','resume','btn primary'),hudButton('End run and bank rewards','end','btn ghost danger'),
  hudEl('p','ov-note','Move with WASD, arrows or drag · Space or the Wind Step button dashes through foes'+
   (typeof r3On!=='undefined'&&r3On?' · Mouse wheel zooms':'')+' · Esc or P resumes'))
 hudOpen('pause',...hudTry(hudPauseParts,[hudHead('','Journey paused')]),actions)
}
// Graphics row of the pause menu: 3D / Classic 2D and the quality step (.ov-gfx-btn), then the 3D view settings
// (.ov-set-btn): camera framing, post effects and cinematic camera moments, hidden in Classic 2D. Everything takes effect
// at once (draw() swaps views; r3UpdateCamera eases to the new framing; r3post/r3cine read their switch every frame).
const hudSetOpts=[
 ['Camera','camera',[['far','Far'],['near','Near'],['close','Close']]],
 ['Post FX','post',[[true,'On'],[false,'Off']]],
 ['Cinematics','cine',[[true,'On'],[false,'Off']]]
]
for(const [,key,opts] of hudSetOpts)for(const [v] of opts)hudActions['set-'+key+'-'+v]=()=>hudGfxSet({[key]:v})
// Frame rate cap and the corner readout (r3core.js r3Pace, saved in r3Gfx): settings rows, so they show in Classic 2D
// too, in the pause menu and in the lobby Settings dialog. The rates offered depend on the display (r3PaceChoices).
if(typeof r3PaceChoices==='function')hudExt.settings.push(
 {id:'fpsCap',group:'Display',label:'Frame rate',kind:'choice',get options(){return r3PaceChoices()},get:()=>r3PaceValue(),set:v=>r3SetGfx({fps:v})},
 {id:'fpsShow',group:'Display',label:'Show frame rate',kind:'toggle',get:()=>r3Gfx.fpsShow===true,set:on=>r3SetGfx({fpsShow:!!on})})
function hudGfxRow(){
 const row=hudEl('div','ov-gfx'),can=typeof r3Available==='function'&&r3Available()
 const group=(label,opts,cls,key)=>{
  const g=hudEl('div','ov-gfx-group'+(key?' ov-set-'+key:''));g.append(hudEl('span','kicker',label))
  g.setAttribute('role','group');g.setAttribute('aria-label',label)
  for(const [act,text] of opts){const b=hudButton(text,act,'btn sm '+cls);g.append(b)}
  return g
 }
 row.append(group('View',[['gfx3d','3D'],['gfx2d','Classic 2D']],'ov-gfx-btn'),group('Quality',[['gfxhigh','High'],['gfxmedium','Medium'],['gfxlow','Low']],'ov-gfx-btn'))
 for(const [label,key,opts] of hudSetOpts)row.append(group(label,opts.map(([v,t])=>['set-'+key+'-'+v,t]),'ov-set-btn',key))
 if(!can){row.append(hudEl('p','ov-note','3D needs WebGL2, which this browser does not offer: Classic 2D is in use.'))}
 hudGfxMark(row)
 return row
}
function hudGfxMark(root){
 const can=typeof r3Available==='function'&&r3Available(),g=typeof r3Gfx==='object'?r3Gfx:{mode:'2d',quality:'high'}
 for(const b of root.querySelectorAll('.ov-gfx-btn')){
  const a=b.dataset.act,on=a==='gfx3d'?g.mode==='3d'&&can:a==='gfx2d'?g.mode==='2d'||!can:a==='gfx'+g.quality
  b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)
  if(a==='gfx3d'){b.disabled=!can;b.title=can?'':'WebGL2 is not available'}
  if(a.startsWith('gfx')&&/high|medium|low/.test(a))b.disabled=!can||g.mode!=='3d'
 }
 const flat=!can||g.mode!=='3d',lowQ=g.quality==='low'
 for(const grp of root.querySelectorAll('.ov-gfx-group[class*="ov-set-"]'))grp.hidden=flat
 for(const [,key,opts] of hudSetOpts)for(const [v] of opts){
  const b=root.querySelector('[data-act="set-'+key+'-'+v+'"]');if(!b)continue
  const cur=key==='camera'?(g.camera||'far'):g[key]!==false
  const on=key==='post'&&lowQ?v===false:cur===v
  b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)
  b.disabled=flat||(key==='post'&&lowQ)
  b.title=key==='post'&&lowQ?'Post effects need High or Medium quality':''
 }
}
// Arrow keys inside the Graphics row: left/right step through a group's options, up/down move between groups
// (landing on the selected option; down from the last group goes to Resume). Tab order stays the natural one.
function hudGfxArrow(k,e){
 const b=document.activeElement,grp=b.closest('.ov-gfx-group')
 e.preventDefault()
 if(k==='arrowleft'||k==='arrowright'){
  const bs=[...grp.querySelectorAll('button:enabled')],i=bs.indexOf(b)
  if(bs.length)bs[(i+(k==='arrowright'?1:-1)+bs.length)%bs.length].focus()
  return
 }
 const gs=[...modal.querySelectorAll('.ov-gfx-group:not([hidden])')].filter(g=>g.querySelector('button:enabled'))
 const n=gs[gs.indexOf(grp)+(k==='arrowdown'?1:-1)]
 if(n)(n.querySelector('button.on:enabled')||n.querySelector('button:enabled')).focus()
 else if(k==='arrowdown')modal.querySelector('[data-act="resume"]')?.focus()
}
function hudGfxSet(patch){
 if(typeof r3SetGfx!=='function')return
 const focus=document.activeElement?.dataset?.act
 r3SetGfx(patch)
 const row=modal.querySelector('.ov-gfx');if(row)hudGfxMark(row)
 // Keep keyboard focus on the pressed button; if it just became disabled or hidden, fall back to Resume.
 const again=focus&&modal.querySelector('[data-act="'+focus+'"]')
 if(again&&(again.disabled||again.closest('[hidden]')))modal.querySelector('[data-act="resume"]')?.focus()
}
function hudPauseAutoBar(){
 const m=hudAutoMeta[hudAuto.boon],bar=hudEl('div','ov-auto-bar')
 bar.dataset.ref='pauseAuto'
 if(!m){bar.hidden=true;return bar}
 bar.style.setProperty('--c',m.color)
 const text=hudEl('span','ov-auto-text')
 text.append(document.createTextNode('Auto-selecting '),hudEl('strong','',m.name),document.createTextNode(' on maxed level-ups'))
 bar.append(hudEl('b','ov-auto-g',m.glyph),text,hudButton('Turn off','autoOff','btn sm ghost'))
 return bar
}
function hudPauseAutoSync(){
 const old=modal.querySelector('[data-ref="pauseAuto"]')
 const hadFocus=old&&old.contains(document.activeElement)
 if(old)old.replaceWith(hudPauseAutoBar())
 hudSetSync(modal)
 if(hadFocus)modal.querySelector('[data-act="resume"]')?.focus()
}
function hudPauseParts(){
 const summary=artSummary()
 const body=hudEl('div','ov-body'),left=hudEl('div','ov-col')
 if(summary.recipes?.length)left.append(hudSection('Recipes',hudRecipes(summary.recipes)))
 left.append(hudSection('Loot so far',hudLoot()))
 body.append(hudSection('Your build',hudBuildList(summary)),left,hudSection('Stats',hudStats()),...hudExtSections('pause'))
 const rows=hudSetHtml()
 if(rows){
  const sec=hudEl('section','ov-sec ov-ext ov-settings')
  sec.innerHTML='<h3>Settings</h3>'+rows
  body.append(sec)
 }
 const devRows=hudSetHtml('dev')
 if(devRows){
  const sec=hudEl('section','ov-sec ov-ext ov-settings ov-dev')
  sec.innerHTML='<h3>Dev settings</h3><p class="ov-dev-note">In-run developer tools · Auto-dodge predicts oncoming hazards and steers around them like a bullet-hell player.</p>'+devRows
  body.append(sec)
 }
 return [hudHead(hudTrial(stage,peril)+' · '+clock(time),'Journey paused'),hudPauseAutoBar(),body]
}

// ---------- extension sections and settings rows (hudExt, W8-SPEC.md) ----------
// One <section class="ov-sec ov-ext"> per extension that returned HTML. [data-act] buttons inside reach hudActions.
function hudExtSections(kind,arg){
 const out=[]
 hudExt[kind].forEach((fn,i)=>{
  const html=hudExtCall(fn,arg)
  if(!html)return
  const sec=hudEl('section','ov-sec ov-ext')
  sec.dataset.ext=kind+':'+i
  sec.innerHTML=html
  out.push(sec)
 })
 return out
}
// Redraws the extension sections and settings rows of the open pause or results overlay in place.
function hudExtRefresh(){
 for(const sec of modal.querySelectorAll('[data-ext]')){
  const [kind,i]=sec.dataset.ext.split(':'),fn=hudExt[kind]?.[i]
  if(fn)sec.innerHTML=hudExtCall(fn,kind==='results'?hudUi.result:undefined)
 }
 hudSetSync(modal)
}
// Settings rows: {id, label, kind:'slider'|'toggle'|'choice', get(), set(v), options:[[value,text],…], min, max, step,
// group, format(v)}. The same HTML serves the pause menu (#overlay) and the lobby Settings dialog (#hallDialog);
// w8.css styles it. A toggle is a choice between true and false.
const hudSetOnOff=[[true,'On'],[false,'Off']]
const hudSetChoices=s=>s.kind==='toggle'?s.options||hudSetOnOff:s.options||[]
const hudSetList=()=>hudExt.settings.filter(s=>s&&s.id&&typeof s.get==='function'&&typeof s.set==='function'&&(typeof s.when!=='function'||s.when()))
function hudSetGet(s){
 try{return s.get()}catch(err){if(!hudExtBad.has(s)){hudExtBad.add(s);console.error('A setting failed',err)}}
}
function hudSetText(s,v){
 if(s.format)return hudExtCall(s.format,v)
 return Number.isFinite(v)?(s.max>1?String(Math.round(v*100)/100):Math.round(v*100)+'%'):''
}
// A row's options can change while its panel is open: "Frame rate" follows the measured display rate, which is not
// known in the first moments after loading and changes when the window moves to another display. So a button carries
// what it sets (data-v, from hudSetKey) and is matched to an option by that, not by its place in the list, and a row
// carries a fingerprint of the options it was drawn with (data-set-sig), so that hudSetSync can tell when to draw its
// buttons again. An option value is a short string, a number or true/false: a string with a carriage return or a NUL
// character in it would not match its own button, because both are changed on the way through the page.
const hudSetKey=v=>typeof v+':'+v
const hudSetAttr=t=>String(t).replace(/[&"<>]/g,c=>'&#'+c.charCodeAt(0)+';')
const hudSetSig=s=>hudSetChoices(s).map(o=>hudSetKey(o[0])+'\n'+o[1]).join('\n\n')
const hudSetButtons=(s,v)=>hudSetChoices(s).map(([value,text],i)=>'<button type="button" class="set-opt" data-set="'+s.id+'" data-i="'+i+
 '" data-v="'+hudSetAttr(hudSetKey(value))+'" aria-pressed="'+(value===v)+'">'+text+'</button>').join('')
function hudSetHtml(scope){
 let html='',group=''
 for(const s of hudSetList()){
  if(scope==='dev'?!s.dev:!!s.dev)continue
  const v=hudSetGet(s),label=s.label||s.id
  if(s.group&&s.group!==group)html+='<div class="set-head kicker">'+s.group+'</div>'
  group=s.group||''
  let ctl
  if(s.kind==='slider'){
   const min=s.min??0,max=s.max??1
   ctl='<input type="range" data-set="'+s.id+'" min="'+min+'" max="'+max+'" step="'+(s.step??(max-min)/20)+'" value="'+(Number.isFinite(v)?v:min)+
    '" aria-label="'+label+'"><output>'+hudSetText(s,v)+'</output>'
  }else ctl=hudSetButtons(s,v)
  html+='<div class="set-row" data-set-row="'+s.id+'"'+(s.kind==='slider'?'':' data-set-sig="'+hudSetAttr(hudSetSig(s))+'"')+
   '><span class="kicker">'+label+'</span><div class="set-ctl'+(s.kind==='slider'?'':' set-seg')+
   '" role="group" aria-label="'+label+'">'+ctl+'</div></div>'
 }
 return html&&'<div class="set-rows" data-set-root>'+html+'</div>'
}
// Shows the current options and values on every settings row under root (after any set(), or when another row
// changed them).
function hudSetSync(root){
 if(!root)return
 for(const row of root.querySelectorAll('[data-set-row]')){
  const s=hudSetList().find(x=>x.id===row.dataset.setRow)
  if(!s)continue
  const v=hudSetGet(s)
  if(s.kind==='slider'){
   const input=row.querySelector('input'),out=row.querySelector('output')
   if(input&&document.activeElement!==input&&Number.isFinite(v))input.value=v
   if(out)out.textContent=hudSetText(s,v)
  }else if(row.dataset.setSig!==hudSetSig(s)){
   // the options are not the ones this row was drawn with: draw its buttons again and keep keyboard focus in the row
   const ctl=row.querySelector('.set-ctl')
   if(!ctl)continue
   const had=ctl.contains(document.activeElement),at=had?document.activeElement.dataset.v:null
   ctl.innerHTML=hudSetButtons(s,v);row.dataset.setSig=hudSetSig(s)
   if(had)([...ctl.querySelectorAll('button')].find(b=>b.dataset.v===at)||ctl.querySelector('[aria-pressed="true"]')||ctl.querySelector('button'))?.focus()
  }else{
   const opts=hudSetChoices(s)
   row.querySelectorAll('button[data-set]').forEach((b,i)=>b.setAttribute('aria-pressed',opts[i]?.[0]===v))
  }
 }
}
// The same for every settings panel in the page. r3core.js calls it when the measured display rate changes.
function hudSetRefresh(){for(const root of document.querySelectorAll('[data-set-root]'))hudSetSync(root)}
// A press on a settings option, or a slider moved. Both return true when the target was a settings control.
function hudSetClick(target){
 const el=target.closest?.('button[data-set]')
 if(!el||el.disabled)return false
 const s=hudSetList().find(x=>x.id===el.dataset.set)
 if(!s)return false
 // The button sets the option it was drawn for, wherever that option is in the list now. An option that is no longer
 // offered sets nothing; hudSetSync below then draws the row again with the options offered now.
 const opt=hudSetChoices(s).find(o=>hudSetKey(o[0])===el.dataset.v)
 if(opt){try{s.set(opt[0])}catch(err){console.error('A setting failed',err)}}
 hudSetSync(el.closest('[data-set-root]'))
 hudEmit('ui','click','setting')
 return true
}
function hudSetInput(target){
 if(!target.matches?.('input[data-set]'))return false
 const s=hudSetList().find(x=>x.id===target.dataset.set)
 if(!s)return false
 try{s.set(+target.value)}catch(err){console.error('A setting failed',err)}
 hudSetSync(target.closest('[data-set-root]'))
 return true
}
const hudTrial=(st,per)=>stages[st]+(per?' · Tribulation '+per:'')
function hudBuildList(summary){
 const wrap=hudEl('div','ov-build')
 for(const [list,cap,,label] of hudSlotKinds){
  const col=hudEl('div','ov-build-col')
  col.append(hudEl('span','kicker',label+' '+summary[list].length+' / '+p[cap]))
  for(const a of summary[list])col.append(hudBuildEntry(a))
  if(!summary[list].length)col.append(hudEl('p','ov-none','None yet'))
  wrap.append(col)
 }
 return wrap
}
function hudBuildEntry(a){
 const row=hudEl('div','ov-art'),text=hudEl('span','ov-art-text')
 text.append(hudEl('b','',a.name))
 if(a.fused)text.append(hudEl('em','','Union'))
 else{
  text.append(hudPips(a.level,a.max))
  if(a.awake)text.append(hudEl('em','','Awakened'))
 }
 row.append(hudGlyph(a,{size:'sm',awake:a.awake,fused:a.fused}),text)
 return row
}
function hudRecipes(recipes){
 const list=hudEl('ul','ov-recipes')
 for(const r of recipes)list.append(hudEl('li',r.done?'done':'',r.text))
 return list
}
function hudStats(){
 const rows=[
  ['Damage',Math.round(p.damage*p.dmgMul)],
  ['Attack speed','+'+hudPct(p.haste-1)],
  ['Crit',hudPct(Math.min(.75,p.crit))+' ×'+(p.critDmg||0).toFixed(2)],
  ['Area','+'+hudPct(p.area-1)],
  ['Health',Math.ceil(p.hp)+' / '+Math.round(p.max)],
  ['Reduction',Math.round(Math.min(60,p.armor||0))+'%'],
  ['Regen',(p.regen||0).toFixed(1)+' / s'],
  ['Revives',p.lives||0],
  ['Speed',Math.round(p.speed)],
  ['Wind Step',(p.dashCd||0).toFixed(1)+'s'+(p.dashCharges>1?' ×'+p.dashCharges:'')],
  ['Qi gain','+'+hudPct(p.xpMul-1)],
  ['Fortune','+'+hudPct(p.luck)]]
 const grid=hudEl('div','ov-stats')
 for(const [label,value] of rows){
  const cell=hudEl('div')
  cell.append(hudEl('span','kicker',label),hudEl('b','',value))
  grid.append(cell)
 }
 return grid
}
function hudLoot(){
 const l=run.loot,wrap=hudEl('div','ov-loot'),pills=hudEl('div','ov-pills')
 const shards=hudSum(l.shards),pages=hudSum(Object.values(l.pages))
 pills.append(hudPill('◆ '+jadeReward()+' Jade','jade'),hudPill('◈ '+l.stones+' Spirit Stones','stone'))
 if(shards)pills.append(hudPill(shards+' hero shard'+(shards>1?'s':'')))
 if(pages)pills.append(hudPill(pages+' manual page'+(pages>1?'s':'')))
 pills.append(hudPill(l.items.length+' equipment'))
 wrap.append(pills)
 if(l.items.length)wrap.append(hudTiles(l.items))
 return wrap
}

// ---------- results ----------
// 3D: when the master or the hero fell in play, the results panel waits so the victory / defeat pose, boss death and
// r3cine's orbit are seen; a key or tap skips it. Ending from the pause menu (or a test) shows it at once.
let hudResTimer=0
function hudResults(r){
 if(r.fell&&typeof r3On!=='undefined'&&r3On){
  clearTimeout(hudResTimer)
  const go=()=>{clearTimeout(hudResTimer);hudResTimer=0;window.removeEventListener('keydown',go,true);window.removeEventListener('pointerdown',go,true);if(state==='over'&&!modal.open)hudResultsNow(r)}
  window.addEventListener('keydown',go,true);window.addEventListener('pointerdown',go,true)
  hudResTimer=setTimeout(go,r.won?2600:1800)
  return
 }
 hudResultsNow(r)
}
function hudResultsNow(r){
 hudUi.result=r
 const actions=hudEl('footer','ov-actions'),armory=hudButton('Equipment','armory'),{kept}=hudSplitLoot(r)
 if(kept.length)armory.append(hudEl('b','ov-count',kept.length))
 actions.append(hudButton('Return to the courtyard','home','btn primary'),armory,hudButton('Wanderers','heroes'),hudButton('Meridians','tree'))
 hudOpen('results',...hudTry(()=>hudResultParts(r),[hudHead('Rewards banked',r.won?'Victory':'The journey ends')]),actions)
}
function hudResultParts(r){
 const hero=heroes[r.hero]
 const head=hudHead(hero.name+' · '+hudTrial(r.stage,r.peril),r.won?'Victory':'The journey ends')
 head.classList.add(r.won?'won':'lost')
 head.prepend(hudEl('span','ov-seal',r.won?'胜':'终'))
 const gains=hudEl('div','ov-gains')
 gains.append(hudRewards(r),hudHeroXp(r,hero),hudNews(r),...hudExtSections('results',r))
 const {kept,lost}=hudSplitLoot(r)
 if(kept.length)gains.append(hudSection('Equipment found',hudTiles(kept)))
 if(lost.length)gains.append(hudSalvaged(r,lost))
 const record=hudEl('div','ov-record')
 record.append(hudSection('Damage dealt',hudDamage(r.dmg)),hudSection('Final build',hudFinalBuild(r.build||{})))
 const body=hudEl('div','ov-body')
 body.append(gains,record)
 return [head,hudTally(r),body]
}
// The items that reached the bag, and those salvaged because it was full (r.salvaged holds the same objects as r.items).
function hudSplitLoot(r){
 const lost=Array.isArray(r.salvaged)?r.salvaged:[]
 return {kept:(Array.isArray(r.items)?r.items:[]).filter(it=>!lost.includes(it)),lost}
}
function hudSalvaged(r,lost){
 const stones=Number.isFinite(r.salvageStones)?r.salvageStones:typeof salvageValue==='function'?hudSum(lost.map(it=>salvageValue(it))):0
 // Copies without the NEW marker: these never reached the bag.
 const sec=hudSection('Salvaged · bag full',hudTiles(lost.map(it=>({...it,fresh:false}))))
 sec.classList.add('ov-lost')
 sec.append(hudEl('p','ov-none',(stones?'Broken down for ◈ '+stones+' Spirit Stones · ':'')+'free space in the Armory to keep future finds'))
 return sec
}
function hudTally(r){
 const row=hudEl('div','ov-tally')
 for(const [label,value] of [['Time',clock(r.time)],['Defeated',r.kills],['Elites',r.elites||0],['Events',r.events||0]]){
  const cell=hudEl('div')
  cell.append(hudEl('b','',value),hudEl('span','kicker',label))
  row.append(cell)
 }
 return row
}
function hudRewards(r){
 const pills=hudEl('div','ov-pills')
 pills.append(hudPill('◆ +'+r.jade+' Jade','jade'),hudPill('✦ +'+r.fame+' Renown','gold'),hudPill('◈ +'+r.stones+' Spirit Stones','stone'))
 ;(r.shards||[]).forEach((n,i)=>{if(n)pills.append(hudPill('+'+n+' '+heroes[i].name+' shard'+(n>1?'s':'')))})
 for(const [id,n] of Object.entries(r.pages||{})){
  const have=Math.min(pagesPerManual,account.pages[id]||0)
  pills.append(hudPill('+'+n+' '+(arts[id]?.name||id)+' page'+(n>1?'s':'')+' · '+have+'/'+pagesPerManual))
 }
 return pills
}
function hudHeroXp(r,hero){
 const acc=account.heroes[r.hero],atCap=acc.level>=levelCap(acc),ups=r.levelAfter-r.levelBefore
 const box=hudEl('div','ov-xp'),line=hudEl('div','ov-xp-line'),bar=hudEl('div','bar gold'),fill=hudEl('i')
 line.append(hudEl('b','',hero.name),hudEl('span','',ups>0?'Level '+r.levelBefore+' → '+r.levelAfter:'Level '+r.levelAfter))
 if(ups>0)line.append(hudEl('em','','Level up'+(ups>1?' ×'+ups:'')))
 line.append(hudEl('span','ov-xp-gain','+'+r.xp+' XP'))
 fill.style.width=(atCap?100:Math.min(100,acc.xp/xpNeed(acc.level)*100))+'%'
 bar.append(fill)
 box.append(line,bar)
 if(r.capped)box.append(hudEl('p','ov-none','Level cap reached · ascend in Wanderers to keep growing'))
 return box
}
// Unlocks and other one-off news from the run.
function hudNews(r){
 // A salvaged list gets its own section with the tiles (hudSalvaged); only a bare count is reported here.
 const list=hudEl('ul','ov-news'),lost=Array.isArray(r.salvaged)?0:r.salvaged||0
 if(r.perilUnlocked)list.append(hudEl('li','','Tribulation '+(r.peril+1)+' unlocked for '+stages[r.stage]))
 for(const name of r.trialsOpened||[])list.append(hudEl('li','','New trial opened · '+name))
 // ranks.js lists every new rank in its own 'Renown ranks' section (r.ranks): say it only once.
 if(r.rankUp&&!(Array.isArray(r.ranks)&&r.ranks.length&&hudExt.results.length)){
  const realm=realms[rankIndex()]
  list.append(hudEl('li','','New rank · '+realm[1]+' — '+realm[2]))
 }
 for(const name of r.learned||[])list.append(hudEl('li','','Manual learned · '+name+' now appears in level-ups'))
 for(const id of r.arsenalNew||[])list.append(hudEl('li','','Arsenal · '+(typeof artArsName==='function'?artArsName(id):id)+' unlocked'))
 if(lost)list.append(hudEl('li','plain','Bag full · '+lost+' item'+(lost>1?'s':'')+' salvaged into Spirit Stones'))
 return list
}
function hudSource(id){
 return arts[id]||fusions.find(f=>f.id===id)||
  (id==='gear'?{name:'Equipment',glyph:'器',color:'#deb978'}:{name:'Other',glyph:'✦',color:'#a9bdb5'})
}
// Ranked horizontal bars, one hue for magnitude; the coloured glyph beside each bar carries identity.
function hudDamage(dmg){
 const all=Object.entries(dmg||{}).filter(([,n])=>n>0).map(([id,n])=>({...hudSource(id),n})).sort((a,b)=>b.n-a.n)
 const rows=all.slice(0,8),rest=hudSum(all.slice(8).map(row=>row.n)),total=hudSum(all.map(row=>row.n))
 if(rest)rows.push({name:'Everything else',glyph:'余',color:'#a9bdb5',n:rest})
 const chart=hudEl('div','ov-dmg')
 if(!rows.length)chart.append(hudEl('p','ov-none','No damage dealt'))
 for(const row of rows){
  const line=hudEl('div','ov-dmg-row'),track=hudEl('span','ov-dmg-track'),fill=hudEl('i')
  fill.style.width=Math.max(1,row.n/rows[0].n*100)+'%'
  track.append(fill)
  line.title=row.name+' · '+Math.round(row.n).toLocaleString('en')+' damage · '+hudPct(row.n/total)+' of the total'
  const value=hudEl('span','ov-dmg-value',hudCompact(row.n))
  const share=row.n/total
  value.append(hudEl('small','',share<.005?'<1%':hudPct(share)))
  line.append(hudGlyph(row,{size:'sm'}),hudEl('span','ov-dmg-name',row.name),track,value)
  chart.append(line)
 }
 return chart
}
function hudFinalBuild(summary){
 const row=hudEl('div','ov-final')
 for(const [list] of hudSlotKinds)for(const a of summary[list]||[]){
  const icon=hudGlyph(a,{size:'sm',awake:a.awake,fused:a.fused})
  icon.title=a.name+(a.fused?' · Union':' · Level '+a.level+(a.awake?' · Awakened':''))
  row.append(icon)
 }
 if(!row.children.length)row.append(hudEl('p','ov-none','No arts learned'))
 return row
}

// ---------- help ----------
const hudHelpTopics=[
 ['行','#86dfbd','Move','WASD or the arrow keys, or drag anywhere on the courtyard. Your weapons strike on their own.'],
 ['风','#f4d48f','Wind Step','Space or the Wind Step button dashes straight through foes unharmed, then recharges.'],
 ['气','#58dfb3','Qi and arts','Gather green qi to level up and choose an art. Weapons fight for you, passives strengthen you, and inscriptions add an effect to every weapon.'],
 ['醒','#ffd27a','Awakening','Raise a weapon to its highest level while holding its catalyst passive and it awakens. Two awakened weapons can merge into a union.'],
 ['劫','#df705a','Trials','Ambushes, stampedes, shrines and thieves arrive at set moments, and golden elites drop treasure chests. Outlast the waves, then defeat the master.'],
 ['宝','#8fc8ff','Spoils','Jade, Spirit Stones, shards, manual pages and gear are banked win or lose. Spend them in the Sect Hall on meridians, equipment and your wanderers.']]
function hudHelp(){
 if(hudUi.mode&&hudUi.mode!=='help')return    // never replace an overlay the run is waiting on
 const grid=hudEl('div','ov-topics')
 for(const [glyph,color,title,text] of hudHelpTopics){
  const item=hudEl('div','ov-topic'),copy=hudEl('div')
  copy.append(hudEl('b','',title),hudEl('p','',text))
  item.append(hudGlyph({glyph,color}),copy)
  grid.append(item)
 }
 const actions=hudEl('footer','ov-actions')
 actions.append(hudButton('Close','close','btn primary'))
 const head=hudHead('SURVIVE '+clock(runLength)+' · DEFEAT THE MASTER','How to play')
 const logo=hudEl('img','ov-logo')
 logo.src='assets/logo.png'
 logo.alt='Sworn to the End · 生死与共'
 head.prepend(logo)
 hudOpen('help',head,grid,actions)
 hudEmit('ui','open','help')
}

// ---------- GPU pipeline warm-up (wave 8, stalls) ----------
// Chromium draws pages and 2D canvases with Skia Graphite on Dawn/D3D11. The first time a new KIND of draw appears
// (a gradient on a rounded clip, the dialog backdrop, a radial-gradient arc at half alpha on a canvas, an SVG filter...)
// the GPU process compiles a pipeline with FXC, 60-200 ms, and the frame waits for it. That, not script, was the
// 140-230 ms frame when a level-up panel opened, the one 0.4-1 s after a pick (a new art's first canvas effect, a new
// HUD row) and the pause hitch. So once per page, in the lobby, paint a near-invisible sample of each for a few frames;
// the compiled pipelines then live for the whole browser session (and in the GPU disk cache after it).
const hudWarmS={started:false,box:null,dlg:null,hud:null,step:0}
function hudWarmSample(){
 const all=Object.entries(typeof arts==='object'?arts:{}).map(([id,a])=>({id,...a}))
 const of=k=>all.find(a=>a.kind===k)||{}
 const card=(a,kind,extra)=>({id:a.id||kind,kind,name:a.name||'Sample',glyph:a.glyph||'✦',color:a.color||'#deb978',
  desc:a.desc||'A sample line of text so the card wraps the way real cards do.',tag:a.tag,...extra})
 const fu=typeof fusions!=='undefined'&&fusions[0]
 return [card(of('weapon'),'weapon',{isNew:true,level:1,max:5}),card(of('weapon'),'weapon',{level:3,max:5,hint:'Awakens at level 5'}),
  card(of('passive'),'passive',{level:2,max:5}),card(of('inscription'),'inscription',{isNew:true,level:1,max:3}),
  fu?card({...arts[fu.id],id:fu.id},'fusion',{}):hudRest,card({},'blessing',{color:'#9fd0ff'}),hudRest]
}
// The 2D-canvas draw kinds the arts use (Classic 2D and the 3D paint planes): solid, linear, radial (inner radius 0)
// and two-circle radial fills of 4 stops or fewer on rects, circles, paths and strokes, at full and part alpha.
// A real panel holds 3 or 4 cards and does not scroll, so its cards are painted under the dialog's rounded clip:
// warm it with the same card counts (a 7-card sample overflows, scrolls on its own layer and skips that clip).
function hudWarmCards(a,b){
 const cards=hudEl('div','ov-cards')
 hudWarmSample().slice(a,b).forEach((ch,i)=>cards.append(hudTry(()=>hudCard(ch,i%3,false),hudEl('span'))))
 return cards
}
function hudWarmCanvas(){
 const cv=hudEl('canvas','');cv.width=cv.height=256
 const g=cv.getContext('2d')
 const lin=()=>{const gr=g.createLinearGradient(0,0,40,40);gr.addColorStop(0,'#86dfbd');gr.addColorStop(.5,'#ffd27a88');gr.addColorStop(1,'#86dfbd00');return gr}
 const rad=r0=>{const gr=g.createRadialGradient(20,20,r0,20,20,24);gr.addColorStop(0,'#ffd27acc');gr.addColorStop(.6,'#ff7a6a66');gr.addColorStop(1,'#ff7a6a00');return gr}
 const src=hudEl('canvas','');src.width=src.height=48
 const sg=src.getContext('2d');sg.fillStyle='#86dfbd';sg.fillRect(8,8,32,32)
 const paints=[()=>'#c8e0d0',lin,()=>rad(0),()=>rad(4)]
 const shapes=[
  ()=>g.fillRect(0,0,40,40),
  ()=>{g.beginPath();g.arc(20,20,18,0,7);g.fill()},
  ()=>{g.beginPath();g.moveTo(2,30);g.lineTo(20,4);g.quadraticCurveTo(30,20,38,30);g.lineTo(10,36);g.closePath();g.fill()},
  ()=>{g.lineWidth=3;g.beginPath();g.arc(20,20,16,0,4);g.stroke()},
  ()=>{g.lineWidth=2;g.beginPath();g.moveTo(0,0);g.lineTo(40,30);g.stroke()}]
 let x=0,y=0
 const at=f=>{g.save();g.translate(x,y);f();g.restore();x+=16;if(x>220){x=0;y=(y+16)%220}}
 for(const alpha of [1,.55])for(const paint of paints)for(const sh of shapes){g.globalAlpha=alpha;g.fillStyle=g.strokeStyle=paint();at(sh)}
 for(const alpha of [1,.55]){g.globalAlpha=alpha;at(()=>g.drawImage(src,0,0,40,40));at(()=>{g.rotate(.5);g.drawImage(src,0,0,40,40)})}
 // the figure tints (game.js runTint): a filtered drawImage, then a source-atop wash, on a plain offscreen canvas
 const looks=typeof runLooks==='object'?Object.values(runLooks):[]
 for(const f of new Set(looks.map(s=>s&&s.filter).filter(Boolean))){
  const t=hudEl('canvas','');t.width=240;t.height=200
  const tg=t.getContext('2d');tg.filter=f;tg.drawImage(src,0,0,240,200);tg.filter='none'
  tg.globalCompositeOperation='source-atop';tg.globalAlpha=.4;tg.fillStyle='#ffffff';tg.fillRect(0,0,240,200)
  g.globalAlpha=1;at(()=>g.drawImage(t,0,0,40,34))
 }
 g.globalAlpha=1
 return cv
}
// Steps, three frames apart, all at opacity .004 so nothing shows. They use COPIES of #hud and #overlay (same ids, so the
// same CSS; appended after the originals, so getElementById, $() and the game's hudRoot/modal still find the real ones),
// so the game's own HUD and dialog are never touched and a run started meanwhile is not disturbed.
// 0: the HUD copy and the level-up panel with 3 cards (a real panel holds 3 or 4 and does not scroll, so its cards are
//    painted under the dialog's rounded clip; 7 cards would scroll on their own layer and skip that clip), its backdrop.
// 1: the banish look with 4 cards. 2: the pause panel, the hero portrait SVG in the HUD copy. 3: one more HUD change.
// On steps 1-3 the numbers and meters beside the portrait change, as in a run, so those tiles are re-rastered in part,
// under a clip, with and without the portrait's SVG in the tile (that switches MSAA raster on and off); the meter fills
// are only a few px long, so the track's rounded clip cuts them (the first XP of a run, the XP left after a level-up).
function hudWarmQuiet(build,fallback){try{return build()}catch{return fallback}}
function hudWarmStep(){
 const s=hudWarmS,box=s.box,dlg=s.dlg,hud=s.hud
 const ref=k=>hud?.querySelector('[data-ref="'+k+'"]')
 const cls=k=>k+(typeof r3On!=='undefined'&&r3On?' ov-3d':'')
 if(s.step===0){
  box.append(hudWarmCanvas())
  if(typeof r3cWashSvg==='string'){const w=hudEl('i','hud-warm-wash');w.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(r3cWashSvg)+'")';box.append(w)}
  ref('feed')?.prepend(hudEl('div','hud-toast','Warm'))
  ref('notice')?.replaceChildren(hudEl('span','','Warm'))
  const actions=hudEl('div','ov-actions')
  actions.append(hudExtra('↻ Reroll',2,'R','reroll'),hudExtra('⊘ Banish',1,'B','banish'),hudButton('Keep them all','banish','btn ghost'))
  dlg.className=cls('ov-choices')
  dlg.replaceChildren(hudHead('LEVEL 2 · THIS RUN ONLY','Choose an art'),hudWarmCards(0,3),actions)
  // show(), not showModal(): showModal would make the lobby inert for these frames (a click or key would be lost);
  // the full-screen backdrop gradient is painted by a plain element in the box instead
  box.append(hudEl('i','hud-warm-backdrop'))
  s.focus=document.activeElement
  hudWarmQuiet(()=>dlg.show())
 }else if(s.step===1){
  dlg.classList.add('banishing');dlg.querySelector('.ov-cards')?.replaceWith(hudWarmCards(3,7))
 }else if(s.step===2){
  const actions=hudEl('footer','ov-actions')
  actions.append(hudWarmQuiet(hudGfxRow,hudEl('span')),hudButton('Resume','resume','btn primary'),hudButton('End run and bank rewards','end','btn ghost danger'),hudEl('p','ov-note','Esc or P resumes'))
  // the real pause parts when they can be built (they scroll, as in a run), plus a sample build row with glyph and pips
  const list=()=>hudEl('p','ov-none','—'),parts=hudWarmQuiet(hudPauseParts,[hudHead('WARM · 0:00','Journey paused'),hudEl('div','ov-body')])
  const w=hudWarmSample()[1],row=hudWarmQuiet(()=>hudBuildEntry({...w,awake:false,fused:false}),list())
  parts[parts.length-1].append(hudSection('Your build',row),hudSection('Loot so far',list()),hudSection('Notes',list()))
  dlg.className=cls('ov-pause')
  dlg.replaceChildren(...parts,actions)
  const pic=ref('portrait');if(pic&&!pic.firstChild)hudWarmQuiet(()=>{pic.innerHTML=heroPortrait(Object.keys(heroes)[0])})
 }else if(s.step>=4){
  hudWarmQuiet(()=>dlg.close())
  if(s.focus&&s.focus!==document.body&&document.activeElement!==s.focus&&s.focus.isConnected)s.focus.focus?.({preventScroll:true})
  box.remove();dlg.remove();hud?.remove();s.box=s.dlg=s.hud=null
  return
 }
 if(s.step>0){
  for(const k of ['level','xpText','hpText']){const el=ref(k);if(el)el.textContent=String(s.step*7+3)}
  for(const k of ['xpFill','hpFill']){const el=ref(k);if(el)el.style.width=[0,2,4,1][s.step]+'%'}
 }
 s.step++
 requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(hudWarmStep)))
}
function hudWarm(){
 if(hudWarmS.started)return
 hudWarmS.started=true
 const box=hudWarmS.box=hudEl('div','hud-warm-box')
 box.setAttribute('aria-hidden','true')
 const dlg=hudWarmS.dlg=document.createElement('dialog')
 dlg.id='overlay';dlg.inert=true;dlg.setAttribute('data-warm','')
 const hud=hudWarmS.hud=hudRoot.cloneNode(true)
 hud.hidden=false;hud.inert=true;hud.setAttribute('data-warm','');hud.setAttribute('aria-hidden','true')
 document.body.append(box,hud,dlg)
 requestAnimationFrame(hudWarmStep)
}
if(document.readyState==='complete')setTimeout(hudWarm,200);else window.addEventListener('load',()=>setTimeout(hudWarm,200),{once:true})
