// r3cine.js: cinematic camera moments for the 3D view (prefix r3c). Read-only on the simulation.
// A camera hook (r3Hooks.camera) re-places r3Camera after r3UpdateCamera with small eased offsets, and a DOM layer
// (.r3c-root, below #hud) shows letterbox bars, calligraphic title cards and the defeat grade. Moments:
//   boss entrance · rival appears · event start · awakening / union · level-up bob + glint · big-hit fov punch ·
//   victory orbit · defeat drift + desaturate.
// Everything is detected by watching game state (boss, run.ev, p.awake, p.fused, p.level, run.shake, state).
// Switches: r3Gfx.cine===false or (prefers-reduced-motion: reduce) turns the camera moves and bars off (cards still
// show, shorter). r3cMood = {desat, tint, tintA, handled} is the defeat grade (0..1): r3post may read it and set
// r3cMood.handled=true to take over from the DOM backdrop-filter. r3cTest(kind, arg) fires a moment by hand.
const r3cMood={desat:0,tint:'#1a0808',tintA:0,handled:false}
const r3cBossLore=[
 {han:'青',seal:'青',kicker:'The final duel',sub:'Keeper of the Bamboo Court'},
 {han:'赤炎',seal:'赤炎',kicker:'The final duel',sub:'Scourge of the Ember Pass'},
 {han:'月隐',seal:'月',kicker:'The final duel',sub:'Silence of the Moon Shrine'}
]
const r3cEventLore={
 ambush:{seal:'伏',kicker:'Steel in the mist'},
 stampede:{seal:'奔',kicker:'The ground trembles'},
 encircle:{seal:'围',kicker:'No way out'},
 thief:{seal:'盗',kicker:'Quick hands, quicker feet'},
 shrine:{seal:'祠',kicker:'A blessing waits'},
 moon:{seal:'血',kicker:'The sky bleeds'}
}
// tg/a/c: camera offsets [shiftX, shiftY, dist factor, pitch, lift]: target, first and second smoothing stage.
const r3cS={run:null,m:null,queue:[],tg:[0,0,0,0,0],a:[0,0,0,0,0],c:[0,0,0,0,0],yaw:0,yawV:0,kick:0,shake:0,
 boss:null,ev:null,rivalEv:null,awake:new Set(),fused:new Set(),nAwake:0,nFused:0,level:0,over:0,overT:0,force:0,
 calm:9,bob:9,glintWait:false,burst:9,mood:0,moodShown:-1,bars:false,card:false,thin:false,applied:false}
let r3cDom=null,r3cFx=null,r3cMotionQ=null

function r3cReduced(){
 if(typeof r3Gfx!=='undefined'&&r3Gfx.cine===false)return true
 if(r3cMotionQ===null){try{r3cMotionQ=matchMedia('(prefers-reduced-motion: reduce)')}catch{r3cMotionQ=false}}
 return !!(r3cMotionQ&&r3cMotionQ.matches)
}

// ---------- DOM: letterbox, title card, defeat grade ----------
const r3cCss=`
.r3c-root{position:fixed;inset:0;z-index:1;pointer-events:none;overflow:hidden;font-family:var(--serif,Georgia,serif);
 --r3c-han:'STKaiti','KaiTi','Kaiti SC','DFKai-SB','BiauKai','Songti SC',serif}
.r3c-root[hidden]{display:none}
.r3c-bar{position:absolute;left:0;right:0;height:9vh;background:#050b0d;box-shadow:0 0 26px 10px #050b0d;
 transition:transform .5s cubic-bezier(.2,.7,.2,1)}
.r3c-bar.r3c-t{top:0;transform:translateY(-140%)}
.r3c-bar.r3c-b{bottom:0;transform:translateY(140%)}
.r3c-root.r3c-lb .r3c-bar{transform:none}
.r3c-mood{position:absolute;inset:0;opacity:0;display:none;-webkit-backdrop-filter:grayscale(.7) brightness(.9) contrast(1.08);
 backdrop-filter:grayscale(.7) brightness(.9) contrast(1.08);background:radial-gradient(ellipse at 50% 46%,#1a080800 34%,#1a080890 100%)}
.r3c-card{--c:#deb978;position:absolute;left:50%;top:70%;width:max-content;max-width:min(760px,84vw);padding:10px 34px 14px;
 transform:translate(-50%,-50%);text-align:center;color:#f6e8c9;opacity:0;visibility:hidden}
.r3c-card.r3c-in{opacity:1;visibility:visible}
.r3c-card.r3c-out{opacity:0;visibility:visible;transform:translate(-50%,-50%) translateY(-8px);transition:opacity .4s ease-in,transform .4s ease-in}
.r3c-wash{position:absolute;inset:-34% -16%;z-index:-2;background:center/100% 100% no-repeat;opacity:.9;transition:filter .5s}
.r3c-han{transition:filter .5s}
.r3c-card.r3c-thin .r3c-wash{filter:opacity(.36)}
.r3c-card.r3c-thin .r3c-han{filter:opacity(.35)}
.r3c-han{position:absolute;left:50%;top:50%;z-index:-1;transform:translate(-50%,-52%);white-space:nowrap;
 font:400 170px/1 var(--r3c-han);color:var(--c);opacity:.26;letter-spacing:.08em}
.r3c-kicker{display:block;font:600 11px/1.3 var(--sans,Arial,sans-serif);letter-spacing:4px;text-transform:uppercase;color:#deb978;
 text-shadow:0 1px 3px #000}
.r3c-line{position:relative;display:inline-block;margin:3px 0 2px}
.r3c-title{margin:0;font:400 clamp(25px,6.2vw,52px)/1.12 var(--serif,Georgia,serif);letter-spacing:1.5px;text-wrap:balance;
 color:#fff5dc;text-shadow:0 2px 0 #0b1719,0 0 3px #0b1719,0 0 26px var(--c)}
.r3c-rule{display:block;height:2px;width:72%;margin:7px auto 6px;background:linear-gradient(90deg,transparent,var(--c),transparent)}
.r3c-sub{display:block;font:italic 400 clamp(13px,2.6vw,18px)/1.3 var(--serif,Georgia,serif);letter-spacing:.6px;color:#e9dcbd;
 text-shadow:0 1px 4px #000}
.r3c-seal{position:absolute;left:100%;top:50%;margin-left:16px;padding:5px 4px;writing-mode:vertical-rl;
 border:3px double #f0a27e;border-radius:3px;background:#a53d2b;color:#fff3dc;font:400 27px/1.05 var(--r3c-han);font-style:normal;
 box-shadow:0 3px 12px #0009,inset 0 0 6px #6d1f12;transform:translateY(-50%) rotate(-6deg)}
.r3c-card.r3c-in .r3c-wash{animation:r3c-sweep .42s cubic-bezier(.3,.7,.2,1) both}
.r3c-card.r3c-in .r3c-han{animation:r3c-han 1.1s ease-out both}
.r3c-card.r3c-in .r3c-kicker{animation:r3c-rise .4s .12s ease-out both}
.r3c-card.r3c-in .r3c-title{animation:r3c-title .55s .08s cubic-bezier(.2,.8,.2,1) both}
.r3c-card.r3c-in .r3c-rule{animation:r3c-rule .5s .25s ease-out both}
.r3c-card.r3c-in .r3c-sub{animation:r3c-rise .45s .32s ease-out both}
.r3c-card.r3c-in .r3c-seal{animation:r3c-stamp .3s .42s cubic-bezier(.3,1.5,.5,1) both}
.r3c-card[data-kind=event] .r3c-title,.r3c-card[data-kind=rival] .r3c-title{font-size:clamp(23px,5vw,38px)}
.r3c-card[data-kind=event] .r3c-han,.r3c-card[data-kind=rival] .r3c-han{display:none}
.r3c-card[data-kind=event] .r3c-seal,.r3c-card[data-kind=rival] .r3c-seal{font-size:22px;padding:4px 3px}
.r3c-card[data-kind=event],.r3c-card[data-kind=rival]{top:72%}
.r3c-card[data-kind=rival] .r3c-title{font-style:italic}
.r3c-card[data-kind=art] .r3c-title{font-size:clamp(24px,5.6vw,44px)}
.r3c-card[data-kind=art] .r3c-han{font-size:150px}
.r3c-sub:empty,.r3c-kicker:empty,.r3c-han:empty{display:none}
@keyframes r3c-sweep{from{clip-path:inset(0 100% 0 0);opacity:0}to{clip-path:inset(0 0 0 0);opacity:.9}}
@keyframes r3c-han{from{opacity:0;transform:translate(-50%,-52%) scale(1.25)}to{opacity:.26;transform:translate(-50%,-52%)}}
@keyframes r3c-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes r3c-title{from{opacity:0;letter-spacing:9px;filter:blur(5px)}to{opacity:1;letter-spacing:1.5px;filter:none}}
@keyframes r3c-rule{from{opacity:0;transform:scaleX(.1)}to{opacity:1;transform:none}}
@keyframes r3c-stamp{from{opacity:0;transform:translateY(-50%) rotate(-16deg) scale(2.4)}to{opacity:1;transform:translateY(-50%) rotate(-6deg)}}
@media(max-width:640px){
 .r3c-bar{height:6.5vh}
 .r3c-card{top:69%;padding:8px 22px 12px;max-width:80vw}
 .r3c-card[data-kind=event],.r3c-card[data-kind=rival]{top:70%}
 .r3c-han{font-size:120px}
 .r3c-card[data-kind=art] .r3c-han{font-size:110px}
 .r3c-kicker{letter-spacing:3px;font-size:10px}
 .r3c-line{position:static}
 .r3c-seal,.r3c-card[data-kind=event] .r3c-seal,.r3c-card[data-kind=rival] .r3c-seal{left:auto;right:-6px;top:-16px;margin:0;font-size:20px;padding:4px 3px;
  transform:rotate(-6deg)}
 @keyframes r3c-stamp{from{opacity:0;transform:rotate(-16deg) scale(2.4)}to{opacity:1;transform:rotate(-6deg)}}
}
@media(max-height:520px){.r3c-card{top:68%}.r3c-han{font-size:110px}.r3c-bar{height:7vh}}
@media(prefers-reduced-motion:reduce){.r3c-root *{animation-duration:.01s!important;animation-delay:0s!important;transition:none!important}}
`
const r3cWashSvg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" preserveAspectRatio="none"><defs><filter id="f" x="-10%" y="-30%" width="120%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".012 .11" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="1.4"/></filter><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#050b0d" stop-opacity=".0"/><stop offset=".1" stop-color="#050b0d" stop-opacity=".86"/><stop offset=".82" stop-color="#050b0d" stop-opacity=".8"/><stop offset="1" stop-color="#050b0d" stop-opacity="0"/></linearGradient></defs><path d="M24 84 Q300 40 572 70 L590 112 Q300 164 16 128Z" fill="url(#g)" filter="url(#f)"/></svg>`

function r3cBuildDom(){
 if(r3cDom)return r3cDom
 const style=document.createElement('style')
 style.className='r3c-style';style.textContent=r3cCss
 document.head.appendChild(style)
 const root=document.createElement('div')
 root.className='r3c-root';root.hidden=true;root.setAttribute('aria-hidden','true')
 root.innerHTML='<div class="r3c-mood"></div><div class="r3c-bar r3c-t"></div><div class="r3c-bar r3c-b"></div>'+
  '<div class="r3c-card"><i class="r3c-wash"></i><b class="r3c-han"></b><span class="r3c-kicker"></span>'+
  '<span class="r3c-line"><h2 class="r3c-title"></h2><em class="r3c-seal"></em></span><i class="r3c-rule"></i><span class="r3c-sub"></span></div>'
 // Above the canvases and the (hidden) lobby, below #hud (z-index 2) and the overlay dialogs.
 const hud=document.getElementById('hud')
 if(hud&&hud.parentNode)hud.parentNode.insertBefore(root,hud);else document.body.appendChild(root)
 const q=s=>root.querySelector(s)
 r3cDom={root,style,mood:q('.r3c-mood'),card:q('.r3c-card'),han:q('.r3c-han'),kicker:q('.r3c-kicker'),title:q('.r3c-title'),
  seal:q('.r3c-seal'),sub:q('.r3c-sub')}
 q('.r3c-wash').style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(r3cWashSvg)+'")'
 return r3cDom
}
function r3cCardShow(m){
 const d=r3cBuildDom()
 d.card.dataset.kind=m.kind
 d.card.style.setProperty('--c',m.color||'#deb978')
 d.han.textContent=m.han||'';d.kicker.textContent=m.kicker||'';d.title.textContent=m.title||''
 d.seal.textContent=m.seal||'';d.seal.style.display=m.seal?'':'none';d.sub.textContent=m.sub||''
 d.card.classList.remove('r3c-in','r3c-out','r3c-thin');r3cS.thin=false
 void d.card.offsetWidth // restart the entrance animations
 d.card.classList.add('r3c-in')
 r3cS.card=true
}
function r3cCardHide(now){
 if(!r3cDom||!r3cS.card)return
 r3cS.card=false
 r3cDom.card.classList.remove('r3c-in')
 if(now)r3cDom.card.classList.remove('r3c-out');else r3cDom.card.classList.add('r3c-out')
}
function r3cBars(on){
 if(r3cS.bars===on||!r3cDom)return
 r3cS.bars=on
 r3cDom.root.classList.toggle('r3c-lb',on)
}
function r3cSetMood(v){
 r3cS.mood=v
 r3cMood.desat=Math.min(.7,v);r3cMood.tintA=v*.5 // defeat desaturation capped at .7 (the hero stays readable)
 if(!r3cDom)return
 const shown=r3cMood.handled?0:Math.round(v*50)/50
 if(shown===r3cS.moodShown)return
 r3cS.moodShown=shown
 r3cDom.mood.style.display=shown>0?'block':'none'
 r3cDom.mood.style.opacity=shown
}

// ---------- moments ----------
// {kind, t, camT (camera offsets held until), barT (letterbox until), cardT (card until), title…, ref (foe), burst}
function r3cPush(m,cut){
 const S=r3cS
 m.t=-1
 if(cut){S.queue.length=0;if(S.m)r3cCardHide(true);S.m=m;return}
 if(!S.m){S.m=m;return}
 if(S.queue.length<2)S.queue.push(m)
}
// Boss title-card lore: built-in for stages 0..2; later stages use art.cine (stage contract, SPEC3D Wave 7) over a
// neutral default named after the stage ('Master of the <stage name>', seal 决 "the decisive duel").
function r3cLore(st){
 const own=st>=0&&st<=2?r3cBossLore[st]:null
 const ov=typeof r3wStageGet==='function'?r3wStageGet(st,'cine'):null
 if(own&&!ov)return own
 const nm=typeof stages!=='undefined'&&stages[st]?String(stages[st]):''
 return Object.assign({han:'决',seal:'决',kicker:'The final duel',sub:nm?'Master of the '+nm:'The last gate'},own||{},ov||{})
}
function r3cBossMoment(b){
 const lore=r3cLore(stage)
 r3cPush({kind:'boss',ref:b,camT:2.1,barT:.95,cardT:2.1,title:b.name||'The Master',han:lore.han,seal:lore.seal,kicker:lore.kicker,sub:lore.sub,
  color:b.special&&b.special.color||'#deb978',shift:.4,dist:-.1,pitch:-.09,fit:true},true)
}
function r3cRivalMoment(e){
 r3cPush({kind:'rival',ref:e,camT:.75,barT:.9,cardT:1.9,title:e.name||'Rival Duelist',seal:'敌',kicker:'A rival appears',sub:'',
  color:'#ff7a6a',shift:.32,dist:-.17,pitch:-.04},true)
}
function r3cEventMoment(s){
 const lore=r3cEventLore[s.id]||{seal:'变',kicker:'The mist stirs'}
 r3cPush({kind:'event',camT:.85,barT:0,cardT:1.8,title:s.def&&s.def.name||'Surge',seal:lore.seal,kicker:lore.kicker,sub:'',
  color:s.def&&s.def.color||'#deb978',shift:0,dist:.15,pitch:-.075},false)
}
function r3cArtMoment(id,union){
 let m=null
 if(union){
  const f=typeof artFusion==='function'?artFusion(id):null
  if(!f)return
  const parts=(f.needs||[]).map(w=>arts[w]&&arts[w].name||w).join(' + ')
  m={title:f.name,han:f.glyph,seal:'合',kicker:'Union forged',sub:parts,color:f.color}
 }else{
  const a=typeof arts!=='undefined'?arts[id]:null
  if(!a||!a.awaken)return
  m={title:a.awaken.name,han:a.glyph,seal:'醒',kicker:'Awakening',sub:a.name+' awakens',color:a.color}
 }
 Object.assign(m,{kind:'art',camT:.85,barT:0,cardT:2,shift:0,dist:union?-.22:-.18,pitch:-.05,burst:union?1.25:1})
 r3cPush(m,false)
}
function r3cReset(){
 const S=r3cS
 S.run=run;S.m=null;S.queue.length=0
 for(let i=0;i<5;i++)S.tg[i]=S.a[i]=S.c[i]=0
 S.yaw=S.yawV=S.kick=0;S.over=0;S.overT=0;S.force=0
 S.boss=boss;S.ev=run?run.ev:null;S.rivalEv=null
 S.awake.clear();S.fused.clear();S.nAwake=S.nFused=0
 if(p){
  for(const k in p.awake){S.awake.add(k);S.nAwake++}
  for(const k in p.fused){S.fused.add(k);S.nFused++}
  S.level=p.level
 }
 S.shake=run?run.shake:0
 S.bob=S.glint=S.burst=9;S.calm=9;S.glintWait=false
 r3cCardHide(true);r3cBars(false);r3cSetMood(0)
 if(r3cFx)r3cFxHide()
}
function r3cDetect(){
 const S=r3cS
 if(boss!==S.boss){S.boss=boss;if(boss&&!boss.dead)r3cBossMoment(boss)}
 const ev=run.ev
 if(ev!==S.ev){
  S.ev=ev
  if(ev&&!boss){if(ev.id==='rival')S.rivalEv=ev;else r3cEventMoment(ev)}
 }
 if(S.rivalEv){
  if(run.ev!==S.rivalEv)S.rivalEv=null
  else if(S.rivalEv.rival){r3cRivalMoment(S.rivalEv.rival);S.rivalEv=null}
 }
 let n=0
 for(const k in p.awake)n++
 if(n!==S.nAwake){
  S.nAwake=n
  for(const k in p.awake)if(!S.awake.has(k)){S.awake.add(k);r3cArtMoment(k,false)}
 }
 n=0
 for(const k in p.fused)n++
 if(n!==S.nFused){
  S.nFused=n
  for(const k in p.fused)if(!S.fused.has(k)){S.fused.add(k);r3cArtMoment(k,true)}
 }
 if(p.level!==S.level){
  if(p.level>S.level){S.bob=0;S.glintWait=true}
  S.level=p.level
 }
 // Big hits: a rising edge of run.shake gives a short fov punch on top of the core's shake.
 const sh=run.shake
 if(sh>S.shake+.08)S.kick=Math.max(S.kick,Math.min(3.6,sh*7))
 S.shake=sh
}
function r3cHook(real,dt){
 if(!p||!run||!r3Camera)return
 const S=r3cS
 if(S.run!==run)r3cReset()
 const d=r3cBuildDom()
 if(d.root.hidden)d.root.hidden=false
 const still=r3cReduced(),live=state==='running',tg=S.tg
 // run.won: the master fell earlier and the Ascent kept the run going (ascent.js); banking it is still a victory.
 let over=S.force||(state==='over'?(p.hp>0&&(run.won||boss&&(boss.dead||boss.hp<=0))?1:2):0)
 if(over&&!S.over){
  S.over=over;S.overT=0;S.m=null;S.queue.length=0
  r3cCardHide(false);r3cBars(false)
 }else if(!over&&S.over){S.over=0;S.yaw=S.yawV=0;r3cSetMood(0)}
 tg[0]=tg[1]=tg[2]=tg[3]=tg[4]=0
 let rate=7
 if(over){
  S.overT+=real
  rate=over===1?1.6:.75
  if(over===1){
   // Victory: slow orbit around the hero behind the results screen.
   tg[2]=-.24;tg[3]=-.2;tg[4]=14
   S.yawV+=(.13-S.yawV)*Math.min(1,real*1.2)
  }else{
   // Defeat: the camera sinks toward the fallen hero while the colour drains.
   tg[2]=-.16;tg[3]=-.27;tg[4]=-6
   S.yawV+=(.018-S.yawV)*Math.min(1,real*1.2)
   if(S.mood<1)r3cSetMood(Math.min(1,S.mood+real/2.2))
  }
  if(!still)S.yaw+=S.yawV*real
 }else{
  r3cDetect()
  let m=S.m
  if(m&&live){
   if(m.t<0){
    m.t=0
    if(still){m.camT=0;m.barT=0;m.cardT=Math.min(m.cardT,1.7)}
    // Back-to-back moments: only the first one moves the camera, so the view is never reduced for long.
    else if(S.calm<2.5&&m.kind!=='boss'){m.camT=0;m.barT=0}
    r3cCardShow(m)
    if(m.burst)S.burst=0
   }else m.t+=real
   // After the entrance the ink backing thins out so the fight under the card stays readable.
   if(m.t>=1.1&&!S.thin&&S.card){S.thin=true;d.card.classList.add('r3c-thin')}
   if(m.t>=m.cardT&&S.card)r3cCardHide(false)
   if(m.t>=m.cardT+.42){S.m=m=S.queue.length?S.queue.shift():null}
  }
  if(m&&m.t>=0){
   r3cBars(m.t<m.barT)
   if(m.t<m.camT){
    tg[2]=m.dist;tg[3]=m.pitch
    const e=m.ref
    if(e&&!e.dead&&m.fit&&r3cFit(e,m,tg)){}
    else if(e&&!e.dead&&m.shift){
     // Glide part of the way to the foe, but never so far that the hero leaves the middle of the frame.
     const vh=2*Math.tan(r3Cam.fov*Math.PI/360)*r3Cam.dist,vw=vh*(r3Camera.aspect||1.6)
     const mx=vw*.25,my=vh*.24
     tg[0]=Math.max(-mx,Math.min(mx,(e.x-p.x)*m.shift))
     tg[1]=Math.max(-my,Math.min(my,(e.y-p.y)*m.shift))
    }
   }
  }else r3cBars(false)
  if(m&&m.t>=0&&m.t<m.camT)S.calm=0;else{if(live)S.calm+=real;if(S.bob>=.5)rate=11} // hand the view back quickly
  // Level-up: a tiny upward bob, and a glint over the hero once play resumes.
  if(S.bob<.5){S.bob+=real;if(S.bob<.5)tg[4]=Math.sin(S.bob/.5*Math.PI)*16}
  if(S.glintWait&&live){S.glintWait=false;S.glint=0}
 }
 if(live||over){
  if(S.burst<2)S.burst+=real
  if(S.glint<2)S.glint+=real
 }
 S.kick*=Math.exp(-real*8)
 if(S.kick<.01)S.kick=0
 if(still){for(let i=0;i<5;i++)S.a[i]=S.c[i]=0;S.yaw=0;S.kick=0;S.applied=false;return}
 const k=1-Math.exp(-real*rate),a=S.a,c=S.c
 let mag=0
 for(let i=0;i<5;i++){
  a[i]+=(tg[i]-a[i])*k;c[i]+=(a[i]-c[i])*k
  mag+=Math.abs(c[i])*(i===2||i===3?400:1)
 }
 if(mag<.05&&!S.kick&&!S.yaw){S.applied=false;return}
 S.applied=true
 const dist=r3Cam.dist*(1+c[2]),pitch=r3Cam.pitch+c[3],cp=Math.cos(pitch)*dist
 const fx=r3Cam.x+r3Cam.shakeX+c[0],fz=r3Cam.y+r3Cam.shakeY+c[1]
 r3Camera.position.set(fx+Math.sin(S.yaw)*cp,Math.sin(pitch)*dist+c[4],fz+Math.cos(S.yaw)*cp)
 r3Camera.lookAt(fx,18+c[4],fz)
 if(S.kick){r3Camera.fov=r3Cam.fov+S.kick;r3Camera.updateProjectionMatrix()}
 const fog=r3Scene&&r3Scene.fog
 if(fog&&c[2]>.01&&fog.near!==undefined){fog.near*=1+c[2];fog.far*=1+c[2]}
}

// Master arrival (wave 8 fix): frame the hero AND the whole master while the card is up. Aims at the point between
// them and pulls the camera back until both figures (feet to head) project inside the frame, whatever the Camera step
// (Close and Near used to leave the master cut off at the edge). Writes tg[0..3]; false when there is no camera yet.
function r3cFit(e,m,tg){
 if(!r3Camera||!p)return false
 const tv=Math.tan(r3Cam.fov*Math.PI/360),asp=r3Camera.aspect||1.6,pitch=r3Cam.pitch+m.pitch,sp=Math.sin(pitch),cp=Math.cos(pitch)
 const Hb=Math.max(80,(e.r||30)*3.6),fx=(p.x+e.x)/2,fz=(p.y+e.y)/2+20
 const pts=[p.x,0,p.y, p.x,72,p.y, e.x,0,e.y, e.x,Hb,e.y]
 let d=m.dist
 for(;d<1.2;d+=.04){
  const D=r3Cam.dist*(1+d),cx=fx,cy=sp*D,cz=fz+cp*D
  // forward (to the look-at point (fx,18,fz)), right = +x, up = right x forward
  let ay=18-cy,az=fz-cz;const n=Math.hypot(ay,az);ay/=n;az/=n
  let ok=true
  for(let i=0;i<12&&ok;i+=3){
   const rx=pts[i]-cx,ry=pts[i+1]-cy,rz=pts[i+2]-cz,depth=ry*ay+rz*az
   if(depth<=1){ok=false;break}
   const sx=rx/depth/(tv*asp),uy=(-az)*ry+ay*rz // up = (0,-az,ay)
   const sy2=uy/depth/tv
   if(Math.abs(sx)>.84||sy2>.8||sy2<-.86)ok=false
  }
  if(ok)break
 }
 tg[0]=fx-r3Cam.x;tg[1]=fz-r3Cam.y;tg[2]=Math.min(d,1.2);tg[3]=m.pitch
 return true
}
// ---------- 3D light bursts (own layer) ----------
function r3cTex(draw){
 const cv=document.createElement('canvas')
 cv.width=cv.height=256
 const g=cv.getContext('2d')
 g.translate(128,128);draw(g)
 const t=new THREE.CanvasTexture(cv)
 return t
}
function r3cFxInit(){
 let seed=11
 const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
 const rays=r3cTex(g=>{
  for(let i=0;i<34;i++){
   const a=rnd()*Math.PI*2,w=.02+rnd()*.07,len=74+rnd()*52
   const gr=g.createRadialGradient(0,0,6,0,0,len)
   gr.addColorStop(0,'rgba(255,255,255,'+(.5+rnd()*.5)+')');gr.addColorStop(.55,'rgba(255,255,255,.34)');gr.addColorStop(1,'rgba(255,255,255,0)')
   g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.arc(0,0,len,a-w,a+w);g.closePath();g.fill()
  }
  const core=g.createRadialGradient(0,0,0,0,0,56)
  core.addColorStop(0,'rgba(255,255,255,.95)');core.addColorStop(.4,'rgba(255,255,255,.3)');core.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=core;g.beginPath();g.arc(0,0,56,0,7);g.fill()
 })
 const ring=r3cTex(g=>{
  const gr=g.createRadialGradient(0,0,78,0,0,124)
  gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.72,'rgba(255,255,255,.22)');gr.addColorStop(.9,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.beginPath();g.arc(0,0,126,0,7);g.fill()
 })
 const glint=r3cTex(g=>{
  for(let i=0;i<2;i++){
   g.rotate(Math.PI/2*i)
   const gr=g.createLinearGradient(-124,0,124,0)
   gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)')
   g.fillStyle=gr;g.beginPath();g.moveTo(-124,0);g.quadraticCurveTo(0,-7,124,0);g.quadraticCurveTo(0,7,-124,0);g.fill()
  }
  const core=g.createRadialGradient(0,0,0,0,0,40)
  core.addColorStop(0,'rgba(255,255,255,1)');core.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=core;g.beginPath();g.arc(0,0,40,0,7);g.fill()
 })
 const sm=map=>new THREE.SpriteMaterial({map,color:0xffffff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false})
 const fx={tex:[rays,ring,glint],rays:new THREE.Sprite(sm(rays)),core:new THREE.Sprite(sm(rays)),glint:new THREE.Sprite(sm(glint)),
  ringGeo:new THREE.PlaneGeometry(1,1),ring:null,group:new THREE.Group(),col:new THREE.Color()}
 fx.ringGeo.rotateX(-Math.PI/2)
 fx.ring=new THREE.Mesh(fx.ringGeo,new THREE.MeshBasicMaterial({map:ring,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}))
 fx.ring.renderOrder=3;fx.rays.renderOrder=4;fx.core.renderOrder=5;fx.glint.renderOrder=6
 fx.group.add(fx.ring,fx.rays,fx.core,fx.glint)
 fx.group.name='r3cine'
 for(const o of fx.group.children){o.visible=false;o.frustumCulled=false}
 r3cFx=fx
 return fx
}
function r3cFxHide(){for(const o of r3cFx.group.children)o.visible=false}
function r3cFxFrame(){
 const fx=r3cFx,S=r3cS
 if(!fx||!p)return
 const m=S.m,bt=S.burst,dur=1.05
 if(bt<dur&&m&&m.burst){
  const u=bt/dur,e=1-(1-u)*(1-u)*(1-u),s=m.burst,inn=Math.min(1,u*9)
  fx.col.set(m.color||'#ffda79')
  fx.rays.visible=fx.core.visible=fx.ring.visible=true
  fx.rays.position.set(p.x,44,p.y);fx.rays.scale.setScalar((150+470*e)*s)
  fx.rays.material.color.copy(fx.col);fx.rays.material.opacity=.8*inn*Math.pow(1-u,1.4);fx.rays.material.rotation=.6*u
  fx.core.position.set(p.x,46,p.y);fx.core.scale.setScalar((90+150*e)*s)
  fx.core.material.color.set(0xfff6dc);fx.core.material.opacity=.75*inn*Math.pow(1-u,2.6);fx.core.material.rotation=-.9*u+1
  fx.ring.position.set(p.x,4,p.y);fx.ring.scale.setScalar((90+620*e)*s)
  fx.ring.material.color.copy(fx.col);fx.ring.material.opacity=.7*inn*(1-u)*(1-u)
 }else if(fx.rays.visible)fx.rays.visible=fx.core.visible=fx.ring.visible=false
 const gt=S.glint
 if(gt<.55){
  const u=gt/.55,s=Math.sin(Math.min(1,u*1.6)*Math.PI/2)*(1-u*u)
  fx.glint.visible=true
  fx.glint.position.set(p.x,96,p.y);fx.glint.scale.setScalar(30+120*s)
  fx.glint.material.color.set(0xffda79);fx.glint.material.opacity=Math.min(1,s*1.5);fx.glint.material.rotation=u*.9
 }else if(fx.glint.visible)fx.glint.visible=false
}

// Fire a moment by hand (tests / other modules): boss | rival | event,id | awaken,id | union,id | level | hit | victory | defeat | clear
function r3cTest(kind,arg){
 if(!p||!run)return false
 const S=r3cS
 if(S.run!==run)r3cReset()
 if(kind==='boss')r3cBossMoment(boss||{name:(runBosses[stage]||runBosses[0]).name,special:runBosses[stage]||runBosses[0],x:p.x+500,y:p.y-200})
 else if(kind==='rival')r3cRivalMoment(foes.find(e=>e.kind==='rival')||{name:arg||'Rival Duelist',x:p.x-500,y:p.y-150})
 else if(kind==='event')r3cEventMoment({id:arg||'ambush',def:evDefs[arg||'ambush']})
 else if(kind==='awaken')r3cArtMoment(arg||'sword',false)
 else if(kind==='union')r3cArtMoment(arg||'tribulation',true)
 else if(kind==='level'){S.bob=0;S.glintWait=true}
 else if(kind==='hit')S.kick=3.6
 else if(kind==='victory')S.force=1
 else if(kind==='defeat')S.force=2
 else if(kind==='clear'){S.force=0;S.m=null;S.queue.length=0;r3cCardHide(true);r3cBars(false)}
 else return false
 return true
}

if(typeof r3Layer==='function'&&typeof r3Hooks!=='undefined'&&window.THREE){
 r3Hooks.camera.push(r3cHook)
 r3Layer({name:'cine',order:90,
  init(scene){r3cFxInit();(typeof r3Root!=='undefined'&&r3Root?r3Root:scene).add(r3cFx.group)},
  begin(){r3cBuildDom().root.hidden=false;r3cReset()},
  frame(){r3cFxFrame()},
  end(){
   r3cS.run=null;r3cS.m=null;r3cS.queue.length=0;r3cS.over=0;r3cS.force=0
   r3cCardHide(true);r3cBars(false);r3cSetMood(0)
   if(r3cDom)r3cDom.root.hidden=true
   if(r3cFx)r3cFxHide()
  }})
}
