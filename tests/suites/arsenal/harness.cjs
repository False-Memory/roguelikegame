// Loads arts.js into a vm context with stubs for every game.js / meta.js / hud.js contract name it uses.
const vm=require('vm'),fs=require('fs')
const ARTS=require('../../lib/paths.cjs').game('arts.js'),STATS=require('../../lib/paths.cjs').game('stats.js')

const prelude=`
var heroes=[{name:'Lin Yue',weaponId:'sword'},{name:'Mei Lan',weaponId:'fan'},{name:'Shen Wu',weaponId:'staff'},{name:'Gu Feng',weaponId:'daggers'}]
let p=null,foes=[],drops=[],time=0,run=null,kills=0,W=1280,H=760
let learnAll=true,inHook=0
const T={seen:{},log:[],toasts:[],violations:[],knocks:0,hits:0,heals:0,hurts:0,ctxCalls:0,bursts:0}
function learned(id){return learnAll}
function markSeen(id){T.seen[id]=true}
function announce(m){T.log.push(m)}
function toast(h,c){T.toasts.push(h)}
function burst(pos,r,color){T.bursts++}
function float(){}
function circle(){}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function heal(n){T.heals+=n;p.hp=Math.min(p.max,p.hp+n)}
function hurt(n){T.hurts+=n}
function knock(e,fx,fy,force){
 if(!Number.isFinite(force)||!Number.isFinite(fx)||!Number.isFinite(fy))T.violations.push('bad knock')
 T.knocks++;if(e.boss)return
 const d=Math.hypot(e.x-fx,e.y-fy)||1;e.x+=(e.x-fx)/d*force*.15;e.y+=(e.y-fy)/d*force*.15
}
function hit(e,n,o={}){
 if(e.hp<=0)return 0
 if(!Number.isFinite(n))T.violations.push('NaN damage from '+o.src)
 if(o.src===undefined)T.violations.push('hit without src')
 if(o.proc!==false&&inHook)T.violations.push('re-entrant proc from '+o.src)
 const crit=o.crit!==undefined?o.crit:Math.random()<Math.min(.75,p.crit)
 n=Math.max(1,Math.round(n*p.dmgMul*(crit?p.critDmg:1)*(e.fx.vuln||1)))
 e.hp-=n;e.hit=.11;T.hits++
 run.dmg[o.src]=(run.dmg[o.src]||0)+n
 if(o.proc!==false){inHook++;try{artOnHit(e,n,crit,o.src)}finally{inHook--}}
 if(e.hp<=0)kill(e,crit,o.src)
 return n
}
function kill(e,crit,src){
 if(e.dead)return
 e.dead=true;kills++
 inHook++;try{artOnKill(e,crit,src)}finally{inHook--}
}
function nearestFoe(pos,maxD=1e9){let b,bd=maxD;for(const e of foes){if(e.hp<=0)continue;const d=dist(e,pos);if(d<bd){bd=d;b=e}}return b}
function foesWithin(pos,r){return foes.filter(e=>e.hp>0&&dist(e,pos)<r+e.r)}
function randomFoe(maxD=520){const l=foes.filter(e=>e.hp>0&&dist(e,p)<maxD);return l[Math.floor(Math.random()*l.length)]}
function lightning(n,dmg,src){for(const e of foes.filter(e=>e.hp>0).slice(0,n))hit(e,dmg,{proc:false,src})}
// A 2D context that accepts any call or property and counts calls.
const c=new Proxy({},{get(t,k){if(k in t)return t[k];return (...a)=>{T.ctxCalls++;for(const v of a)if(typeof v==='number'&&!Number.isFinite(v))T.violations.push('non-finite ctx arg to '+String(k));return {addColorStop(){}}}},set(t,k,v){t[k]=v;return true}})
const canvas={width:1280,height:760}
function makeP(hero=0,extra={}){
 return Object.assign({hero,stars:1,heroLevel:1,x:0,y:0,dx:1,dy:0,face:1,max:100,hp:100,armor:0,regen:0,lives:0,damage:13,dmgMul:1,
  haste:1,area:1,count:0,pierce:0,crit:.05,critDmg:1.5,speed:195,dashCd:2,dashCharges:1,pickup:100,xpMul:1,jadeFind:0,luck:0,heroXpMul:1,
  rerolls:0,banishes:0,weaponSlots:3,passiveSlots:4,inscriptionSlots:2,startLevel:0,wardCd:0,enemyHp:1,sigStart:1,startWith:[],
  flags:new Set(),uniques:new Set(),inv:0,dash:0,cool:0,charges:1,xp:0,level:1,goal:5,moving:true,ward:false,wardT:0,regenAcc:0},extra)
}
function startRun(hero=0,extra={}){
 p=makeP(hero,extra);time=0;kills=0;foes=[];drops=[]
 run={jade:0,elites:0,events:0,hits:0,dmg:{},event:null,loot:{items:[],stones:0,shards:[0,0,0,0],pages:{}}}
 artInit(p)
 return p
}
// A ring of foes that walk toward the player; hp huge unless given.
function ring(n=30,hp=1e9,opts={}){
 foes=[]
 for(let i=0;i<n;i++){
  const a=i/n*Math.PI*2,d=70+((i*137)%330)
  foes.push(Object.assign({kind:'bandit',elite:false,boss:false,x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,r:18,hp,max:hp,speed:50,hit:0,stun:0,slow:0,kx:0,ky:0,dead:false,fx:{},home:d},opts))
 }
}
function stepWorld(dt,{respawn=false,turn=true}={}){
 time+=dt
 if(turn){const a=time*.7;p.dx=Math.cos(a);p.dy=Math.sin(a);p.moving=true}
 for(const e of foes){
  if(e.hp<=0)continue
  e.stun-=dt;e.slow-=dt
  const d=dist(e,p)||1
  if(e.stun<=0&&d>40){const v=e.speed*(e.slow>0?.65:1)*dt;e.x+=(p.x-e.x)/d*v;e.y+=(p.y-e.y)/d*v}
 }
 artTick(dt)
 foes=foes.filter(e=>e.hp>0)
 if(respawn&&foes.length<20){const a=Math.random()*6.28;foes.push({kind:'bandit',elite:false,boss:false,x:p.x+Math.cos(a)*300,y:p.y+Math.sin(a)*300,r:18,hp:respawn,max:respawn,speed:60,hit:0,stun:0,slow:0,kx:0,ky:0,dead:false,fx:{}})}
}
function simulate(secs,opts){for(let k=0;k<secs*60;k++)stepWorld(1/60,opts)}
function draws(){artDrawUnder();artDrawOver()}
`
function load(){
 const ctx=vm.createContext({console})
 vm.runInContext(prelude,ctx,{filename:'prelude.js'})
 vm.runInContext(fs.readFileSync(STATS,'utf8'),ctx,{filename:'stats.js'})
 vm.runInContext(fs.readFileSync(ARTS,'utf8'),ctx,{filename:'arts.js'})
 return ctx
}
module.exports={load,run:(ctx,code)=>vm.runInContext(code,ctx)}
