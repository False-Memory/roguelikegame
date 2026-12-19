// Persistent account: saving, hero levels and stars, equipment, manuals, bounties.
const saveKey='mistbound.survival.v1'
function freshAccount(){
 return {jade:0,ranks:paths.map(()=>0),best:0,fame:0,wins:0,stones:0,
  heroes:heroes.map(()=>({level:1,xp:0,stars:1,shards:0,recruited:false})),
  bag:[],equip:{charm:0,robe:0,boots:0,pendant:0},pages:{},nextId:1,peril:[0,0,0],daily:null,
  totals:{runs:0,kills:0,elites:0,items:0,bosses:0}}
}
let account=freshAccount(),persistent=true
try{
 const old=JSON.parse(localStorage.getItem(saveKey))
 if(old){
  const t=freshAccount()
  account=Object.assign(freshAccount(),old)
  account.ranks=t.ranks.map((v,i)=>old.ranks?.[i]??v)
  account.heroes=t.heroes.map((h,i)=>Object.assign(h,old.heroes?.[i]))
  account.equip=Object.assign(t.equip,old.equip)
  account.totals=Object.assign(t.totals,old.totals)
  account.peril=t.peril.map((v,i)=>old.peril?.[i]??v)
  account.bag=Array.isArray(old.bag)?old.bag:[]
  account.pages=old.pages||{}
 }
}catch{persistent=false}
function save(){
 try{localStorage.setItem(saveKey,JSON.stringify(account))}catch{persistent=false}
}

const rankIndex=()=>realms.findLastIndex(r=>account.fame>=r[0])

// Hero levels and stars
const xpNeed=level=>50+level*35
const levelCap=h=>h.stars*10
const starCost=s=>({shards:[10,20,40,80][s-1],jade:[50,150,400,900][s-1]})
function isUnlocked(i){
 return i<2||(i===2?rankIndex()>=1:account.heroes[i].recruited)
}
function gainHeroXp(i,xp){
 const h=account.heroes[i];let ups=0
 h.xp+=xp
 while(h.level<levelCap(h)&&h.xp>=xpNeed(h.level)){h.xp-=xpNeed(h.level);h.level++;ups++}
 if(h.level>=levelCap(h))h.xp=Math.min(h.xp,xpNeed(h.level))
 return ups
}
function ascend(i){
 const h=account.heroes[i]
 if(h.stars>=5)return false
 const cost=starCost(h.stars)
 if(h.shards<cost.shards||account.jade<cost.jade)return false
 h.shards-=cost.shards;account.jade-=cost.jade;h.stars++
 gainHeroXp(i,0);save();return true
}
function recruit(i){
 const h=account.heroes[i]
 if(isUnlocked(i)||h.shards<recruitCost)return false
 h.shards-=recruitCost;h.recruited=true;save();return true
}

// Manuals
const learned=id=>(account.pages[id]||0)>=pagesPerManual
function nextPage(pending={}){
 const open=manualIds.filter(id=>(account.pages[id]||0)+(pending[id]||0)<pagesPerManual)
 // Finish a manual already started before opening a new one.
 const started=open.filter(id=>(account.pages[id]||0)+(pending[id]||0)>0)
 return open.length?pick(started.length?started:open):null
}

// Equipment
const slotOf=id=>slots.find(s=>s.id===id)
const tierMul=t=>1+.15*(t-1)
function rollRarity(luck,min=0){
 const x=Math.random()**(1/(1+Math.max(0,luck)))
 return Math.max(min,x>.985?4:x>.92?3:x>.76?2:x>.46?1:0)
}
function makeItem(tier,luck=0,min=0,slot){
 slot=slot||pick(slotIds)
 const s=slotOf(slot),rarity=rollRarity(luck+tier*.08,min)
 const pool=Object.keys(STATS).filter(k=>k!==s.main),affixes=[]
 while(affixes.length<[0,1,2,3,3][rarity])
  affixes.push([pool.splice(Math.floor(Math.random()*pool.length),1)[0],+(.7+Math.random()*.6).toFixed(2)])
 const item={id:account.nextId++,slot,rarity,tier,plus:0,spent:0,affixes,name:pick(s.bases)}
 if(rarity===4){const u=pick(uniques[slot]);item.unique=u.id;item.name=u.name}
 return item
}
function itemStats(it){
 const out={},m=rarityMul[it.rarity]*tierMul(it.tier),main=slotOf(it.slot).main
 out[main]=STATS[main].roll*2*m*(1+.1*it.plus)
 for(const [k,f] of it.affixes)out[k]=(out[k]||0)+STATS[k].roll*m*f*(1+.04*it.plus)
 return out
}
function fmtStat(k,v){
 const s=STATS[k],n=s.pct||s.dec?v.toFixed(1):Math.round(v)
 return (s.minus?'−':'+')+n+(s.pct?'%':'')+' '+s.name
}
const itemById=id=>account.bag.find(it=>it.id===id)
const isEquipped=it=>account.equip[it.slot]===it.id
const uniqueOf=it=>it.unique&&uniqueList.find(u=>u.id===it.unique)
function equippedItems(){
 return slotIds.map(s=>itemById(account.equip[s])).filter(Boolean)
}
function gearTotals(){
 const t={},u=new Set()
 for(const it of equippedItems()){
  for(const [k,v] of Object.entries(itemStats(it)))t[k]=(t[k]||0)+v
  if(it.unique)u.add(it.unique)
 }
 return {t,u}
}
const enhanceCost=it=>({stones:4*(it.plus+1)*(it.rarity+1),jade:5*(it.plus+1)})
function enhance(it){
 const c=enhanceCost(it)
 if(it.plus>=10||account.stones<c.stones||account.jade<c.jade)return false
 account.stones-=c.stones;account.jade-=c.jade;it.spent=(it.spent||0)+c.stones;it.plus++
 track('forge',1);save();return true
}
const salvageValue=it=>[2,5,12,30,80][it.rarity]+Math.floor((it.spent||0)*.5)
function salvage(it){
 if(isEquipped(it))return 0
 account.bag=account.bag.filter(x=>x!==it)
 const n=salvageValue(it);account.stones+=n;return n
}
function equip(it){
 account.equip[it.slot]=isEquipped(it)?0:it.id;save()
}

// The stats a hero brings into a run, combining every progression system.
function buildHero(i){
 const h=account.heroes[i],hero=heroes[i],r=account.ranks,{t,u}=gearTotals()
 const p={x:0,y:0,face:1,dx:1,dy:0,hero:i,stars:h.stars,uniques:u,
  max:80+r[0]*12+(t.hp||0)+2*(h.level-1),speed:195+r[2]*12+(t.speed||0),pickup:100+r[3]*20+(t.pickup||0),
  damage:13+r[1]*2,dmgMul:(1+(t.dmg||0)/100)*(1+.02*(h.level-1))*(1+.08*(h.stars-1)),
  rate:hero.rate/(1+(t.haste||0)/100),crit:.05+r[6]*.02+(t.crit||0)/100,critDmg:1.5+(t.critDmg||0)/100,
  armor:t.armor||0,regen:(t.regen||0)/5,dashCd:hero.dash*(1-(t.dash||0)/100)*(u.has('swallow')?.65:1),
  jadeFind:r[5]*.1+(t.jade||0)/100,luck:(t.luck||0)/100,rerolls:r[4],
  count:1,pierce:2,reach:154,ring:0,knives:0,palm:0,lotus:0,wardCd:u.has('turtle')?10:0,
  lives:(h.stars>=4)+u.has('phoenix'),evolveAt:h.stars>=5?3:4,arts:{mastery:1},evos:{},
  fire:0,inv:0,dash:0,cool:0,echo:0,pulse:0,xp:0,level:1,goal:5,regenAcc:0,ward:false,wardT:0,knifeT:1,palmT:3}
 if(i===1){p.speed*=1.12;p.max-=15}
 if(i===2)p.max+=30
 if(i===3){p.speed*=1.08;p.max-=10;p.crit+=.15}
 for(const [level,,,fx] of hero.talents)if(h.level>=level)fx(p)
 p.arts.mastery+=(rankIndex()>=4)+(h.stars>=2)
 p.damage+=(p.arts.mastery-1)*5
 if(rankIndex()>=5){p.arts.bell=1;p.ring=18}
 p.max=Math.round(p.max*(1+.08*(h.stars-1)))
 p.hp=p.max;p.ward=p.wardCd>0
 return p
}
const powerWeight=[1,1.5,1.4,.72]
function power(p){
 const dps=p.damage*p.dmgMul*(1+Math.min(.75,p.crit)*(p.critDmg-1))/p.rate
 return Math.round(dps*8*powerWeight[p.hero]+p.max*1.5+p.speed*.4+p.armor*6)
}

// Daily bounties
function today(){
 const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()
}
function daily(){
 const day=today()
 if(account.daily?.day!==day){
  let seed=[...day].reduce((a,ch)=>(a*31+ch.charCodeAt(0))%2147483646,7)+1
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647
  const pool=bountyTypes.slice(),list=[]
  while(list.length<3){
   const b=pool.splice(Math.floor(rnd()*pool.length),1)[0]
   list.push({type:b.id,goal:b.goals[Math.floor(rnd()*b.goals.length)],claimed:false})
  }
  account.daily={day,list,stats:{},bonus:false}
 }
 return account.daily
}
function track(stat,n){
 const d=daily(),type=bountyTypes.find(b=>b.id===stat)
 d.stats[stat]=type?.max?Math.max(d.stats[stat]||0,n):(d.stats[stat]||0)+n
}
const bountyProgress=b=>Math.min(b.goal,Math.floor(daily().stats[b.type]||0))
const bountyReward={jade:60,stones:20,shards:3}
function randomShardHero(){
 // Locked heroes are favored so they can be recruited sooner.
 const locked=heroes.map((h,i)=>i).filter(i=>i===3&&!isUnlocked(i))
 return locked.length&&Math.random()<.5?locked[0]:Math.floor(Math.random()*heroes.length)
}
function claimBounty(b){
 if(b.claimed||bountyProgress(b)<b.goal)return null
 b.claimed=true
 const hero=randomShardHero()
 account.jade+=bountyReward.jade;account.stones+=bountyReward.stones;account.heroes[hero].shards+=bountyReward.shards
 save();return hero
}
function claimBonus(){
 const d=daily()
 if(d.bonus||!d.list.every(b=>b.claimed))return null
 d.bonus=true
 const item=makeItem(3,0,3),hero=randomShardHero()
 storeItem(item);account.heroes[hero].shards+=5
 save();return {item,hero}
}

// Adds an item to the bag, salvaging it if the bag is full.
function storeItem(it){
 if(account.bag.length>=bagCap){account.stones+=salvageValue(it);return false}
 account.bag.push(it);return true
}
