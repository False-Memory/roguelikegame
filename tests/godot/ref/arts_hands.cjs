'use strict'
// Prints the hands the JavaScript game's artChoices deals for the cases in godot/tests/fight/test_armory.gd
// (test_hands_match_the_javascript_game), with Math.random replaced by the port's stream (mulberry32).
//   node tests/godot/ref/arts_hands.cjs [root of a JavaScript checkout]
const vm=require('vm'),fs=require('fs'),path=require('path')
const root=require('path').resolve(process.argv[2]||require('path').join(__dirname,'../../..'))
function mulberry(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function run(sc){
 const ctx={console,Object,Array,Set,Map,JSON,Number,String,Infinity,NaN,setTimeout(){},addEventListener(){},localStorage:{getItem(){return null}},document:{}}
 ctx.Math=Object.create(Math);ctx.window=ctx;vm.createContext(ctx)
 vm.runInContext(fs.readFileSync(path.join(root,'src/shared/stats.js'),'utf8'),ctx)
 for(const f of ['arts.js','artsx0.js','artsx1.js','artsx2.js','artsx3.js','artsx4.js'])vm.runInContext(fs.readFileSync(path.join(root,'src/weapons',f),'utf8'),ctx)
 ctx.__r=mulberry(sc.seed);ctx.Math.random=ctx.__r
 vm.runInContext(`var markSeen=()=>{},announce=()=>{},burst=()=>{},toast=()=>{},heal=()=>{},learned=()=>false;
  var p={hero:${sc.hero},stars:${sc.stars},hp:100,max:100,damage:13,dmgMul:1,crit:.05,critDmg:1.5,haste:1,area:1,count:0,pierce:0,speed:195,dashCd:2.2,pickup:100,xpMul:1,armor:0,wardCd:0,wardT:0,
   weaponSlots:3,passiveSlots:4,inscriptionSlots:2,sigStart:${sc.sig},startWith:[],flags:new Set()};
  artInit(p);`,ctx)
 const out=[]
 for(const id of sc.grants)vm.runInContext(`artGrant(${JSON.stringify(id)})`,ctx)
 for(let k=0;k<sc.hands;k++){
  const hand=vm.runInContext('artChoices(3).map(c=>c.kind+":"+c.id+":"+c.level)',ctx)
  out.push(hand.join(','))
 }
 const state=vm.runInContext('JSON.stringify({w:p.weapons,p:p.passives,i:p.inscriptions,a:p.awake,f:p.fused,dmg:p.damage,ward:p.wardCd})',ctx)
 return {out,state}
}
const scs=[
 {seed:1,hero:0,stars:1,sig:1,grants:[],hands:4},
 {seed:77,hero:3,stars:2,sig:2,grants:['fang','rain','bell'],hands:4},
 {seed:12345,hero:5,stars:5,sig:3,grants:['brush','brush','seal','gourd','talisman','flame','frost'],hands:4},
 {seed:9,hero:6,stars:3,sig:1,grants:['shield','shield','thread','thread','dew'],hands:3},
]
for(const sc of scs){const r=run(sc);console.log(JSON.stringify(sc.seed),JSON.stringify(r.out),r.state)}
