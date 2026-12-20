// r3shots.js: every arts.js projectile (artRun.shots) rendered natively in 3D. Prefix r3s.
// One InstancedMesh per part (blade, ink outline, hilt, trail, glow, petals, paper, feather, dragon, gourd...).
// World (x,y) -> three (x,h,y); a shot at angle a points along (cos a, 0, sin a) = rotation.y of -a.
const r3sCap=256
const r3sSC=2
const r3sG={}
let r3sD=null,r3sTmp=null,r3sWhite=null,r3sOn=false
const r3sLooks={
 blade:{t:'b',owner:'sword',len:15,w:4,col:'#ebfff5',tr:'#81ffe1',trl:40,trw:5,glow:'#81ffe1',gs:30},
 heaven:{t:'b',owner:'sword',len:18,w:5,col:'#fff4c9',tr:'#ffd36b',trl:46,trw:6,glow:'#ffd36b',gs:36},
 myriad:{t:'b',len:17,w:4.5,col:'#f3fffb',tr:'#b8fff0',trl:48,trw:5,glow:'#ffd98a',gs:34},
 dagger:{t:'b',owner:'daggers',len:12,w:3,col:'#e6dbff',tr:'#c7a6ff',trl:24,trw:4,glow:'#c7a6ff',gs:20,hilt:'#c09351'},
 lotus:{t:'b',owner:'daggers',len:13,w:3.5,col:'#f1e6ff',tr:'#ff9fd8',trl:28,trw:5,glow:'#ff9fd8',gs:30,hilt:'#c09351'},
 shadow:{t:'b',owner:'shade',len:12,w:3.5,col:'#8d6bff',tr:'#5a3fa8',trl:30,trw:8,glow:'#6a4cc0',gs:24},
 umbra:{t:'b',len:13,w:4,col:'#1c1230',tr:'#9a6bff',trl:30,trw:6,glow:'#9a6bff',gs:34},
 knife:{t:'b',len:12,w:3,col:'#f1f1f6',tr:'#d8d2e6',trl:22,trw:3,hilt:'#8d7350'},
 steel:{t:'b',len:14,w:3.5,col:'#e3e9f2',tr:'#9fb0c4',trl:30,trw:4,hilt:'#5d6878'},
 petal:{t:'p',col:'#ff947e',glow:'#ffe3c9',gs:14},
 bloom:{t:'p',col:'#ffb347',glow:'#ff6a3d',gs:44},
 talisman:{t:'t',paper:'#ffe08a',mark:'#c0392b'},
 sunseal:{t:'t',paper:'#fff0b0',mark:'#e0572a',glow:'#ffcf4a',gs:44},
 bluefire:{t:'t',paper:'#e8fbff',mark:'#2a8fd8',glow:'#7fe3ff',gs:52},
 feather:{t:'f',glow:'#ff6a3d',gs:34},
 dragon:{t:'d',glow:'#7fd4ff'},
 wave:{t:'w',col:'#40c6ff'},
 inkdot:{t:'i',glow:'#ff782a'},
 crescent:{t:'c',glow:'#bfff4f'}
}
function r3sCol(v){return v instanceof THREE.Color?v:new THREE.Color(v)}

function r3sTexTrail(){
 const cv=document.createElement('canvas');cv.width=64;cv.height=16
 const g=cv.getContext('2d')
 let gr=g.createLinearGradient(0,0,64,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.6,'rgba(255,255,255,.4)');gr.addColorStop(1,'rgba(255,255,255,1)')
 g.fillStyle=gr;g.fillRect(0,0,64,16)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
function r3sTexGlow(){
 const cv=document.createElement('canvas');cv.width=cv.height=64
 const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32)
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,64,64)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
// Merge geometries (already transformed) into one non-indexed geometry with a vertex colour attribute.
function r3sMerge(parts){
 const gs=parts.map(p=>p.geo.index?p.geo.toNonIndexed():p.geo)
 let n=0;for(const g of gs)n+=g.attributes.position.count
 const pos=new Float32Array(n*3),col=new Float32Array(n*3);let o=0
 gs.forEach((g,i)=>{
  const a=g.attributes.position,c=r3sCol(parts[i].color)
  for(let k=0;k<a.count;k++){
   pos[(o+k)*3]=a.getX(k);pos[(o+k)*3+1]=a.getY(k);pos[(o+k)*3+2]=a.getZ(k)
   col[(o+k)*3]=c.r;col[(o+k)*3+1]=c.g;col[(o+k)*3+2]=c.b
  }
  o+=a.count
 })
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 return geo
}
function r3sMk(name,geo,mat,cap,order){
 const m=new THREE.InstancedMesh(geo,mat,cap||r3sCap)
 m.frustumCulled=false;m.count=0;m.renderOrder=order||0
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 m.setColorAt(0,r3sWhite);m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 m.visible=false;m.castShadow=false;m.receiveShadow=false
 r3Root.add(m)
 r3sG[name]={mesh:m,n:0,cap:cap||r3sCap}
}
// Build the projectile meshes once. Bake the blade facets,
// strings and sparks in draw order so the ink beneath the light stays visible
// on bright terrain. Local +X is travel, Z is across the shot, Y is height.
function r3sStrips(){
 const pos=[],colors=[],flow=[],indices=[],c=new THREE.Color()
 function point(x,y,z,col,alpha,wx,wz,phase,pulse){
  c.set(col)
  pos.push(x,y,z);colors.push(c.r,c.g,c.b,alpha);flow.push(wx,wz,phase,pulse)
 }
 // Each profile row gives offset through the strip, colour, alpha and lift.
 // One traveling ripple displaces the whole cross-section, keeping edges joined.
 function strip(n,profile,sample){
  const stride=profile.length
  for(let i=0;i<=n;i++){
   const [x,y,z,dx,dz,opacity,wx,wz,phase,pulse]=sample(i/n)
   for(let j=0;j<stride;j++){
    const [d,col,a,h=0]=profile[j],v=pos.length/3,b=v-stride
    point(x+dx*d,y+h*opacity,z+dz*d,col,a*opacity,wx,wz,phase,pulse)
    if(i&&j)indices.push(b-1,b,v-1,v-1,b,v)
   }
  }
 }
 // Four-pointed glints have a soft tinted centre and narrow, unequal rays.
 function glint(x,z,size,phase,col,wx,wz){
  const base=pos.length/3
  const hi=new THREE.Color(col).lerp(new THREE.Color(0xebf2f5),.45)
  point(x,.08,z,hi,.72,wx,wz,phase,.16)
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4,d=size*(i%2 ? .22 : .78)
   point(x+1.3*d*Math.cos(a),.08,z+d*Math.sin(a),col,i%2 ? .62 : .08,wx,wz,phase,.22)
   indices.push(base,base+i+1,base+(i+1)%8+1)
  }
 }
 function finish(){
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,4))
  geo.setAttribute('flow',new THREE.Float32BufferAttribute(flow,4))
  geo.setIndex(indices)
  return geo
 }
 return {strip,glint,finish}
}
function r3sCrest(blade){
 const {strip,glint,finish}=r3sStrips()
 if(blade){
  // Yan Zhaoxue (Nine-Ring Broadsword): rich jade-gold crescent without white blowout.
  const plume=[[-1,0x006640,0],[-.32,0x008e62,.46],[-.12,0x3cc26b,.72],
   [0,0xd2ec96,.88],[.11,0x8cdd54,.78],[1,0x127350,0]]
  for(const side of [-1,1]){
   const length=side<0?2.46:1.96
   strip(24,plume,t=>{
    const bend=Math.sin(Math.PI*t),w=.047*(1-t)+.26*bend
    return [.24-length*t,0,side*(.49+.33*bend+.16*t),0,w,(1-t*t)*.9,0,.10*side*t,side-7*t,.08]
   })
   strip(18,[[-1,0x2dd49a,0],[0,0xe8d580,.82],[1,0xb9de4a,0]],t=>
    [.21-length*.87*t,.018,side*(.44+.17*Math.sin(5*t)+.12*t),0,.048*(1-t*t),(1-t*t)*.85,0,.12*t,side-6*t,.09])
  }
  const jade=[[-1.42,0x00c974,0],[-1,0x064234,.86],[-.89,0x086e4e,.96],
   [-.72,0x16a460,.98],[-.51,0x87d83d,.96,.03],[-.4,0xbde66a,.95,.04],
   [-.24,0xdff2a8,.94,.055],[-.09,0xe6f5b8,.94,.055],[0,0xaee04c,.94,.04],
   [.08,0x0c5e47,.84,.03],[.34,0x8ae05a,0]]
  strip(36,jade,u=>{
   const t=2*u-1,w=1-t*t
   return [.64-t*t-.15*t**4,0,t*1.025,.48*w,0,Math.min(1,6*w),.018*w,0,t*5,.025]
  })
  strip(24,[[-1,0xe6981e,0],[0,0xeed36a,.86],[1,0xe6b830,0]],u=>{
   const t=1.43*u-.8,w=1-t*t
   return [.64-t*t-.15*t**4-.42*w,.012,t*1.025,.025*Math.sin(Math.PI*u),0,.9,.018*w,0,t*5,.09]
  })
  for(let i=0;i<5;i++){
   const z=(i%2?1:-1)*(.14+.14*(i%4)),size=.016+.010*(i%3)
   strip(2,[[-1,0xe69a24,.82],[1,0xf0e4a0,.88]],t=>
    [t*size*4,.03,z-size*t*Math.sin(i*2),0,size*Math.sin(Math.PI*t),.85,0,.08,i*.38,-1])
  }
  strip(32,[[-1,0xe0b93e,0],[0,0xecd67c,.82],[1,0xf0e6a8,0]],u=>{
   const t=2*u-1,w=1-t*t
   return [-.13-.71*t*t+.16*t,.018,t*.87,.02*w,0,.82,.04*w,0,t*4,.12]
  })
  glint(-.53,-.45,.08,2.3,0xebd078,.08,.04)
  glint(.53,-.16,.14,.58,0xe6dc8a,.014,0)
 }else{
  // Su Wanqing (Pine-Wind Guqin): moonlit cerulean sound waves with clear blue string separation
  // and restrained glints so overlapping fan volleys never blow out to white.
  const string=[[-1,0x3a42c4,0],[-.43,0x27329c,.58],[-.13,0x4eaef2,.88],
   [0,0xbee8ff,.92],[.15,0x58c8f5,.82],[1,0x1962d4,0]]
  for(let i=0;i<3;i++){
   const z=.73+.09*i
   strip(32,string,u=>{
    const t=2*u-1,w=1-t*t
    return [-.74+(.36+.25*i)*w,.02,t*z,(.062+.02*i)*w,0,.58+.12*i,
     .042*w,0,7*t-2.1*i,.09]
   })
  }
  for(let i=0;i<3;i++){
   strip(28,[[-1,0x4f56cc,0],[0,0x8cd8f5,.62],[1,0x3596e0,0]],u=>{
    const t=2*u-1,w=1-t*t
    return [-.74+(.47+.255*i)*w,.01,t*(.79+.09*i),.018*w,0,.64,
     .062*w,0,5*t+2.3*i,.14]
   })
  }
  const blue=[[-1.5,0x2b3cd4,0],[-.96,0x1b2e9c,.46],[-.6,0x122266,.86],
   [-.46,0x2155d6,.90,.01],[-.27,0x16a4e6,.92,.025],[-.16,0x7cd8f5,.92,.04],
   [-.04,0xcceeff,.94,.045],[.06,0x8ae0f7,.90,.045],[.18,0x3ab6e8,.82,.025],
   [.3,0x143382,.68],[.81,0x137cd4,0]]
  strip(40,blue,u=>{
   const t=2*u-1,w=1-t*t
   return [.55-.88*t*t-.29*t**4,0,t,.25*w,0,Math.min(1,6*w),.024*w,0,t*5,.02]
  })
  strip(24,[[-1,0x2496d8,0],[0,0x9ee2f7,.84],[1,0x5ec6eb,0]],u=>{
   const t=1.61*u-.91,w=1-t*t
   return [.55-.88*t*t-.29*t**4+.18*w,0,t,.026*Math.sin(Math.PI*u),0,.75,.03*w,0,t*5,.09]
  })
  // Just 4 quiet glints (down from 18) so overlapping waves stay crisp and un-speckled.
  glint(.68,-.09,.09,-.5,0x7ad6f5,.028,0)
  for(let i=0;i<3;i++){
   const t=(i-1)*.46,w=1-t*t
   glint(-.74+(.36+.25*i)*w,t*(.73+.09*i),i===1 ? .072 : .048,7*t-2.1*i,0x6ecff2,.04*w,0)
  }
 }
 return finish()
}
// A jian or a dart and its entire wake fit in one instanced draw per look.
// Local x=1 is the tip. The raised spine and curled guards have real height.
function r3sEdge(name){
 const {strip,glint,finish}=r3sStrips()
 const gold=name==='heaven',jian=gold||name==='blade',lotus=name==='lotus',shade=name==='shadow'
 const ink=jian?0x092733:0x180f36
 const rim=gold?0xe8cc78:jian?0x7ee6cb:lotus?0xe894c0:shade?0x8a7ee6:0xbca0eb
 const deep=gold?0x8c2a08:jian?0x004a4f:lotus?0x5c145c:shade?0x1e123d:0x341073
 const mid=gold?0xe6840c:jian?0x00be98:lotus?0xe02c7c:shade?0x613bd4:0x8838e8
 const pearl=gold?0xf2e4b0:jian?0xd8f5ec:lotus?0xf0d6e8:shade?0x8f79d4:0xd8cef0
 const brass=[[-1.2,ink,0],[-.97,ink,1],[-.72,0xa8601e,1],[-.35,0xeed992,1,.04],
  [.06,0xebba46,1,.06],[.68,0x9e4f12,1],[.99,ink,1],[1.2,ink,0]]
 const crystal=[[-1.2,ink,0],[-1.02,deep,.99],[-.8,pearl,1],[-.42,rim,1,.035],
  [0,mid,1,.07],[.66,deep,1],[.92,rim,1],[1.2,mid,0]]
 // A tapered curved facet or a pair of folded wings. Bend is perpendicular
 // to the segment, with its sign choosing which face catches the light.
 function leaf(profile,x,z,tx,tz,w,bend=0,alpha=1,steps=7,sway=0){
  const dx=tx-x,dz=tz-z,len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len
  strip(steps,profile,t=>{
   const q=4*t*(1-t),h=w*(steps===2?q:q*(1.25-.5*t))
   return [x+dx*t+nx*bend*q,.04*q,z+dz*t+nz*bend*q,nx*h,nz*h,alpha,0,t*sway,3*t,sway===0?0:.09]
  })
 }
 const vapor=[[-1,mid,0],[-.45,deep,.42],[-.21,mid,.89],[0,rim,.97],[.12,mid,.85],[1,deep,0]]
 const wire=[[-1,mid,0],[0,pearl,.96],[1,rim,0]]
 if(jian){
  // Silk coils and gold whiskers weave in and out of the sword's wake.
  for(const side of [-1,1]){
   const length=side<0?2.62:2.05
   strip(22,vapor,t=>{
    const arch=Math.sin(t*Math.PI)
    return [-.63-length*t,0,side*(.19*arch+.08*t),0,.31*arch+.067*(1-t),1-t*t,
     0,side*(.045+.21*t),side-8*t,.08]
   })
   strip(18,wire,t=>[-.54-length*t,0,side*(.195+.125*Math.sin(t*7)),0,.036*(1-t*t),
    1-t,0,side*.145,side-9*t,.12])
   // A hairline of foil below the crest catches light as the coils turn.
   strip(18,[[-1,0xffbb21,0],[0,0xffefaa,.97],[1,0xffb834,0]],t=>{
    const w=Math.sin(Math.PI*t)
    return [-.63-length*t,.015,side*(.148*w+.08*t),0,.017*w,1-t*t,
     0,side*(.045+.21*t),side-8*t,.11]
   })
  }
  if(gold){
   // A pierced solar disc, tilted behind the wings of each golden guard.
   strip(32,[[-1,0xf5ab23,0],[-.51,0xff8623,.81],[0,pearl,.97],[1,0xf6ba12,0]],t=>{
    const a=2*Math.PI*t,c=Math.cos(a),s=Math.sin(a)
    return [-.49+.312*c,.013,.495*s,.043*c,.04*s,1,0,0,0,.16]
   })
   // The five swords carry matching sunburst feathers above their hilts.
   for(const side of [-1,1]){
    leaf(crystal,.05,0,-1.43,.42*side,.095,-.116*side,.86)
    leaf(brass,-.28,0,-1.20,.55*side,.055,-.065*side,.97)
    glint(-1.2,side*.54,.093,side,0xffbf24,0,0)
   }
  }
 }else{
  // A pair of broken silhouettes lags behind each dagger. Their facets
  // diverge near the hilt, like split reflections in obsidian.
  for(let i=2;i>0;i--){
   const side=i===2?-1:1,base=-1.03*i
   leaf(crystal,base-.78,side*.07,base+.76,side*.36,.176,-side*.23,.82-i*.21,6,side*.105)
   leaf(wire,base-.55,side*.31,base+.76,side*.36,.044,-.25*side,.81,6,side*.105)
  }
  strip(14,vapor,t=>[-.15-2.79*t,0,0,0,.28*(1-t*t),1-t,0,.1*t,6*t,.09])
  if(lotus){
   for(const side of [-1,1]){
    leaf(crystal,-.55,0,-1.56,.35*side,.097,.075*side,.85,7,side*.078)
    leaf(crystal,-.49,0,-1.1,.57*side,.148,.043*side,1,8,side*.055)
    leaf(crystal,-.51,0,-.42,.52*side,.12,-.14*side)
    leaf(wire,-.49,0,-1.02,.48*side,.03,0,1,6,side*.055)
    glint(-1.12,side*.57,.09,3,0xff86be,.02,side*.055)
   }
  }
 }
 // Shed chips of jade, gold leaf or amethyst. The shared vertex shader
 // advects and fades these before they loop (negative pulse marks debris).
 for(let i=0;i<8;i++){
  const z=(i%2?1:-1)*(.18+.082*(i%5)),size=.022+.013*(i%3)
  strip(2,[[-1,i%3?mid:0xffbd43,.88],[1,i%3?rim:pearl,1]],t=>
   [-.74+t*size*4,0,z+t*size*1.45*Math.sin(i*4),0,size*Math.sin(t*Math.PI),1,0,.075,i*.37,-1])
 }
 // Translucent outer aura, dark border, white edge, tinted bevel and raised spine.
 const steel=[[-1.9,mid,0],[-1.16,mid,.39],[-1.05,ink,1],[-.93,pearl,1],[-.74,rim,1],
  [-.24,mid,1,.08],[-.07,pearl,1,.103],[.08,pearl,1,.103],[.22,deep,1,.084],
  [.73,mid,1,.034],[.93,pearl,1],[1.06,ink,1],[1.18,mid,.34],[1.9,mid,0]]
 const edge=jian?[[-.48,.166],[-.18,.176],[.67,.115],[1.12,0]]:
  [[-.58,.11],[-.24,.27],[.25,.19],[.48,.177],[1.04,0]]
 strip(edge.length-1,steel,t=>{
  const [x,w]=edge[Math.round(t*(edge.length-1))]
  return [x,0,jian?0:.17*t*(1-t),0,w,1,0,0,0,0]
 })
 leaf([[-1,ink,1],[0,mid,1],[1,ink,1]],-1.08,0,-.25,0,.104,0,1,4)
 if(jian){
  for(let i=0;i<4;i++)leaf(brass,-.91+.105*i,-.074,-.87+.105*i,.074,.023,0,1,2)
  for(const side of [-1,1]){
   leaf(brass,-.58,.03*side,-.24,.4*side,.094,.087*side)
   leaf(brass,-.48,.08*side,-.67,.31*side,.066,-.05*side)
  }
  leaf(brass,-1.17,0,-.85,0,.147,0,1,2)
  leaf(crystal,-1.11,0,-.92,0,.084,0,1,2)
 }else{
  // Short throwing blades end in a ring instead of a sword pommel.
  strip(14,lotus?brass:crystal,t=>{
   const a=t*2*Math.PI,c=Math.cos(a),s=Math.sin(a)
   return [-1+.133*c,.01,.133*s,.042*c,.042*s,1,0,0,0,0]
  })
  if(!lotus)for(const side of [-1,1])leaf(crystal,-.44,0,-.76,.314*side,.092,.045*side)
  // Broken crystal facets across the fuller.
  leaf(crystal,-.32,.115,.28,-.127,.055,0,1,2)
  leaf(crystal,-.06,.196,.47,-.09,.035,0,1,2)
 }
 leaf(jian||lotus?brass:crystal,-.71,0,-.14,0,.168,0,1,2)
 leaf(crystal,-.55,0,-.23,0,.105,0,1,2)
 glint(-.405,0,.085,0,rim,0,0)
 glint(jian ? .72 : .54,-.092,.105,2.4,pearl,0,0)
 // Draw the ridge down into a single point, even in a grazing side view.
 const geo=finish(),p=geo.attributes.position,tip=edge[edge.length-1][0]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)
  if(x>.6)p.setY(i,p.getY(i)*(tip-x)/(tip-.6))
 }
 return geo
}
// Mei Lan: the silk streamers track the flight direction, while the petals
// tumble independently. The two halves of each petal meet at a folded keel.
function r3sBlossom(fire){
 const {strip,glint,finish}=r3sStrips()
 const outer=fire?0xe66b14:0xe04682,inner=fire?0xebb632:0xeb92ac
 const edge=fire?0xf2d98c:0xf2d4d2,base=fire?0xb31a24:0x9e1240
 const face=[[-1,edge,.96,1.4],[-.82,outer,.98,.8],[-.32,inner,.98,.3],[0,edge,.95,0],
  [.09,base,.98,0],[.77,outer,.98,1],[1,edge,.96,1.7]]
 for(let i=0;i<5;i++){
  const a=i*Math.PI*.4,c=Math.cos(a),s=Math.sin(a)
  strip(14,face,t=>{
   const w=7.7*Math.pow(Math.sin(t*Math.PI),.62)*(.48+.83*t)
   const h=1+4*t*t,d=19*t,z=2.1*Math.sin(t*Math.PI)
   return [c*d-s*z,h,s*d+c*z,-s*w,c*w,1,c*t,s*t,i,.025]
  })
 }
 glint(0,0,3.2,0,fire?0xf0cb6a:0xf2c6d4,0,0)
 return finish()
}
function r3sSilk(fire){
 const {strip,glint,finish}=r3sStrips()
 const rose=fire?0xe04814:0xdf2e6a,peach=fire?0xeba426:0xeb78ad
 const ribbon=[[-1,rose,0],[-.63,rose,.45],[-.19,peach,.78],[.1,fire?0xf0d29c:0xf0ced8,.85],[.32,peach,.6],[1,rose,0]]
 const thread=[[-1,peach,0],[0,fire?0xedd27c:0xf0c2d4,.82],[1,peach,0]]
 for(const side of [-1,1]){
  const phase=side*1.4,len=side>0?95:80
  strip(28,ribbon,t=>{
   const b=Math.sin(Math.PI*t)
   return [-len*t,2+side*3*b,side*(6+5*b+4*Math.sin(7*t)),0,7*b+4*(1-t),1-t*t,0,8*t,phase-8*t,.08]
  })
  strip(21,thread,t=>[-len*t,3,side*(4+12*Math.sin(3*t)),0,1.25,1-t*t,0,6*t,phase-5*t,.1])
  if(fire){
   // A rising fan of feathers extends from either side on Phoenix Bloom.
   for(let j=0;j<3;j++){
    const l=24+11*j
    strip(14,ribbon,t=>{
     const b=Math.sin(t*Math.PI)
     return [-l*t,3+9*b,side*(5+(23-5*j)*t+9*b),side*b*4,5*b,1-.45*t,0,3*t,j+side*2-4*t,.11]
    })
   }
  }
 }
 // Loose petals break away on the outside of the two curling streamers.
 for(let j=0;j<7;j++){
  const side=j%2?1:-1,z=side*(7+6*(j%3)),a=j*1.86
  strip(5,[[-1,rose,.6],[0,peach,1],[1,0xffedd3,.92]],t=>
   [-20-10*j+7*t,3+j%3,z+side*4*t,-side*Math.sin(t*Math.PI),1.9*Math.sin(t*Math.PI),1,3,5,a,.28])
 }
 return finish()
}

// Lu Mo: three slipping brush hairs behind a wet ink bead. A verge of
// unpainted paper keeps the black lacquer visible over dark terrain.
function r3sInkStroke(fire){
 const {strip,glint,finish}=r3sStrips()
 const shell=fire?0xe65e28:0xe6cfa4,ink=0x0d101b,gold=0xe6b44a
 const wash=[[-1,shell,0],[-.76,shell,.93],[-.6,ink,1],[0,ink,1],[.33,fire?0xd92e16:0x424250,1],[.6,ink,.93],[1,shell,0]]
 strip(34,wash,t=>[-98*t,0,8*Math.sin(7*t)*t,0,(1-t)*(10+4*Math.sin(t*29)),1-t*t,0,8*t,1-6*t,.02])
 for(const side of [-1,1]){
  strip(22,[[-1,ink,.25],[0,fire?gold:ink,1],[1,shell,.7]],t=>
   [-81*t,1,side*(4+7*Math.sin(4*t)),0,3*(1-t),1-t*t,0,7*t,side-7*t,.05])
 }
 for(let j=0;j<13;j++){
  const z=(j%2?1:-1)*(7+8*Math.sin(j*8)**2),r=.65+(j%3)*.71
  strip(5,[[-1,shell,.8],[0,ink,1],[1,ink,1]],t=>
   [-8-j*5.3-r*4*t,1,z,0,r*Math.sin(t*Math.PI),.94,2,4,j,.2])
 }
 // Open, hooked terminal stroke.
 const tip=[[-1,shell,.85],[-.8,ink,1],[-.17,ink,1],[.12,fire?0xe53713:0x282a35,1],[.75,ink,1],[1,gold,1]]
 strip(32,tip,t=>{
  const a=t*6.6,w=(1-t*t)*6,c=Math.cos(a),s=Math.sin(a),r=5+7*t
  return [c*r,2+t,s*r,c*w,s*w,1,0,0,0,0]
 })
 glint(6,-5,2.0,0,gold,0,0)
 return finish()
}
// Azure Dragon Lunge. The scales, fins and wake use the same wave at each
// distance down the spine so they stay attached as the tail changes direction.
function r3sDragon(){
 const {strip,glint,finish}=r3sStrips()
 const navy=0x091b54,blue=0x006cee,ice=0x6dfaff,pearl=0xfffce1,gold=0xffae26
 const fin=[[-1,navy,0],[-.56,blue,.9],[0,ice,1,2],[.54,pearl,.98],[1,ice,0]]
 const foil=[[-1,navy,.6],[-.72,gold,1],[0,pearl,1,1.5],[.8,gold,1],[1,navy,.7]]
 const spine=[[-1.38,blue,0],[-1,ice,1],[-.83,navy,1],[-.46,blue,1,3],
  [0,ice,1,7],[.23,blue,1,4],[.76,navy,1],[1,ice,1],[1.5,blue,0]]
 function curl(x,y,z,dx,dz,a,pulse){
  const d=Math.max(0,-x/158)
  return [x,y,z,dx,dz,a,0,18*Math.min(1,2*d),-11*d,pulse]
 }
 for(const s of [-1,1]){
  strip(40,fin,t=>curl(-158*t,0,s*(7+14*Math.sin(t*5)),0,7+6*Math.sin(t*8),1-t*t,.19))
  strip(36,foil,t=>curl(-152*t,2,s*(17+5*Math.cos(t*13)),0,1.4,.9*(1-t*t),.1))
 }
 strip(56,spine,t=>curl(-158*t,0,0,0,15*(1-t*t)*(.91-.37*t),1-t**5,.05))
 for(const s of [-1,1]){
  // Sweep the overlapping chevrons toward the head.
  for(let i=9;i>=0;i--){
   const x=-17-12*i,k=1-i*.082
   strip(6,i%3===0?foil:fin,t=>curl(x-(8*t+4*t*t)*k,6-4*t,s*12*t*k,3*k,0,.91,.1))
  }
  // Three blade-shaped streamers over each cheek, and branching gold antlers.
  for(let j=0;j<3;j++){
   strip(12,fin,t=>curl(7-(65-10*j)*t,3,s*(8+8*j*t+12*Math.sin(3.5*t)),0,7*(1-t*t),1,.07))
  }
  strip(10,foil,t=>curl(2-41*t,10,s*(7+t*18+4*Math.sin(t*5)),0,4*(1-t*t),1,0))
  strip(5,foil,t=>curl(-12-12*t,10,s*(17+14*t),0,2.6*(1-t*t),1,0))
 }
 // Broad mask tapering to a blunt, pale muzzle.
 strip(16,spine,t=>[-12+t*39,5,0,0,9+9*Math.sin(t*5)*(1-t),1,0,0,0,0])
 for(const s of [-1,1]){
  strip(6,foil,t=>[14-t*16,11,s*(4+8*t),0,3*Math.sin(t*Math.PI),1,0,0,0,0])
  glint(9,s*6,3.2,0,gold,0,0)
  // Long whiskers meet the muzzle, then float clear of the mane.
  strip(24,foil,t=>[24-87*t,6,s*(6+29*Math.sin(t*3.5)+19*t),0,1.6*(1-t*t),1-t*t,0,9*t,4*t,.06])
 }
 strip(4,foil,t=>[16-22*t,13,0,0,4*Math.sin(t*Math.PI),1,0,0,0,0])
 glint(3,0,4,2,ice,0,0)
 return finish()
}

function r3sBuild(){
 r3sD=new THREE.Object3D();r3sD.rotation.order='YXZ'
 r3sTmp=new THREE.Color();r3sWhite=new THREE.Color(1,1,1)
 const basic=(o)=>new THREE.MeshBasicMaterial(Object.assign({toneMapped:false,forceSinglePass:true},o))
 // blade: swallow-tailed arrow, flat, with a little thickness
 const sh=new THREE.Shape();sh.moveTo(1,0);sh.lineTo(-1.4,1);sh.lineTo(-.8,0);sh.lineTo(-1.4,-1);sh.closePath()
 const bg=new THREE.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false});bg.translate(0,0,-.5);bg.rotateX(-Math.PI/2)
 r3sMk('ink',bg,basic({color:0x0b1719}))
 r3sMk('blade',bg,basic({}))
 const hg=new THREE.BoxGeometry(1,1,1)
 r3sMk('hilt',hg,basic({}))
 // tapering ribbon: full width at the head (x=0), a point at the tail (x=-1)
 const tg=new THREE.BufferGeometry()
 tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,-.5, 0,0,.5, -1,0,0]),3))
 tg.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([1,0, 1,1, 0,.5]),2))
 const tm=basic({map:r3sTexTrail(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide})
 r3sMk('trail',tg,tm,r3sCap,2)
 r3sMk('core',tg,tm,r3sCap,2)
 const gm=basic({map:r3sTexGlow(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})
 r3sMk('glow',new THREE.PlaneGeometry(1,1),gm,r3sCap*2,3)
 // five-petal flower, flat
 const pp=[]
 for(let i=0;i<5;i++){
  const e=new THREE.Shape();e.absellipse(0,0,8,3,0,Math.PI*2,false)
  const g=new THREE.ShapeGeometry(e,10);g.translate(8,0,0);g.rotateZ(i*Math.PI*2/5);g.rotateX(-Math.PI/2)
  pp.push({geo:g,color:'#ffffff'})
 }
 r3sMk('petal',r3sMerge(pp),basic({vertexColors:true,side:THREE.DoubleSide}))
 // talisman paper + red marks
 const pg=new THREE.PlaneGeometry(12,18);pg.rotateX(-Math.PI/2)
 r3sMk('paper',pg,basic({side:THREE.DoubleSide}))
 const a1=new THREE.PlaneGeometry(3,12);a1.rotateX(-Math.PI/2);a1.translate(0,.35,0)
 const a2=new THREE.PlaneGeometry(8,2);a2.rotateX(-Math.PI/2);a2.translate(0,.35,-3)
 r3sMk('mark',r3sMerge([{geo:a1,color:'#fff'},{geo:a2,color:'#fff'}]),basic({side:THREE.DoubleSide}))
 // feather: lens + gold spine
 const fe=new THREE.Shape();fe.absellipse(0,0,13,4.5,0,Math.PI*2,false)
 const fg=new THREE.ShapeGeometry(fe,16);fg.rotateX(-Math.PI/2)
 const sp=new THREE.BoxGeometry(25,.6,1.2);sp.translate(0,.4,0)
 r3sMk('feather',r3sMerge([{geo:fg,color:'#ff6a3d'},{geo:sp,color:'#ffd36b'}]),basic({vertexColors:true,side:THREE.DoubleSide}))
 // gourd: two bulbs, red band, stopper
 const b1=new THREE.SphereGeometry(8,12,9);b1.translate(0,-2,0)
 const b2=new THREE.SphereGeometry(5.2,12,9);b2.translate(0,7,0)
 const b3=new THREE.CylinderGeometry(6,6,2.6,10);b3.translate(0,3.2,0)
 const b4=new THREE.SphereGeometry(2.4,8,6);b4.translate(0,12.5,0)
 r3sMk('gourd',r3sMerge([{geo:b1,color:'#c77a3a'},{geo:b2,color:'#d98d47'},{geo:b3,color:'#a3282a'},{geo:b4,color:'#6b3b1a'}]),basic({vertexColors:true}),r3sCap)
 // Reuse the instance colour stream for shot age and remaining opacity.
 // The geometry carries its own RGBA; no per-frame ribbon tessellation.
 // flow = X/Z ripple displacement, phase, pulse depth (negative for drifting flecks).
 const crest=new THREE.ShaderMaterial({
  vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
  vertexShader:`
   attribute vec4 flow;
   varying vec4 vInk;
   void main(){
    float age=instanceColor.r;
    float wave=sin(11.0*age+flow.z);
    vec3 p=position;
    p.xz+=wave*flow.xy;
    float light=1.0-flow.w*0.45*(1.0-wave);
    if(flow.w<0.0){
     // Gold leaf sheds continuously, fading before the next cycle.
     float u=fract(3.4*age+flow.z);
     p.x-=0.07+1.96*u;
     light=4.0*u*(1.0-u);
    }
    // Unfurl the long wake as the weapon leaves the hand.
    if(instanceColor.b>0.0&&p.x<-.98&&flow.w!=0.0){
     float stretch=smoothstep(0.0,.135,age);
     p.x=-.98+(p.x+.98)*stretch;
     light*=stretch;
    }
    vInk=vec4(color.rgb,color.a*instanceColor.g*light);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.0);
   }`,
  fragmentShader:`
   varying vec4 vInk;
   void main(){
    gl_FragColor=vInk;
    #include <encodings_fragment>
   }`
 })
 for(const name in r3sLooks)if(r3sLooks[name].owner)r3sMk('edge'+name,r3sEdge(name),crest,r3sCap,2)
 r3sMk('dragon',r3sDragon(),crest,r3sCap,2)
 r3sMk('wave',r3sCrest(false),crest,r3sCap,2)
 r3sMk('cres',r3sCrest(true),crest,r3sCap,2)
 r3sMk('silk',r3sSilk(false),crest,r3sCap,2)
 r3sMk('phoenix',r3sSilk(true),crest,r3sCap,2)
 r3sMk('blossom',r3sBlossom(false),crest,r3sCap,3)
 r3sMk('flame',r3sBlossom(true),crest,r3sCap,3)
 r3sMk('stroke',r3sInkStroke(false),crest,r3sCap,2)
 r3sMk('script',r3sInkStroke(true),crest,r3sCap,2)
 const sg=new THREE.CircleGeometry(1,16);sg.rotateX(-Math.PI/2)
 r3sMk('shadow',sg,basic({color:0x07191c,transparent:true,opacity:.4,depthWrite:false,fog:false}),r3sCap,1)
 for(const k in r3sLooks){
  const L=r3sLooks[k]
  for(const f of['col','tr','glow','hilt','paper','mark'])if(typeof L[f]==='string')L[f]=new THREE.Color(L[f])
 }
}
function r3sPut(g,col,k){
 if(g.n>=g.cap)return
 r3sD.updateMatrix()
 g.mesh.setMatrixAt(g.n,r3sD.matrix)
 if(col){
  if(k!==undefined&&k!==1){r3sTmp.copy(col).multiplyScalar(k);col=r3sTmp}
  g.mesh.setColorAt(g.n,col)
 }
 g.n++
}
function r3sGlow(x,h,z,size,col,k){
 // Convert display-space glow strength k to linear (ColorManagement.legacyMode=false sRGB-encodes instanceColor).
 const lk=k!=null?k*k:1
 r3sD.quaternion.copy(r3Camera.quaternion)
 r3sD.position.set(x,h,z);r3sD.scale.set(size,size,1)
 r3sPut(r3sG.glow,col,lk)
}
function r3sFlat(g,x,h,z,a,sx,sy,sz,col,k,rx,rz){
 r3sD.rotation.set(rx||0,-a,rz||0);r3sD.position.set(x,h,z);r3sD.scale.set(sx,sy,sz)
 r3sPut(g,col,k)
}
function r3sUp(a,n){a.updateRange.offset=0;a.updateRange.count=n*a.itemSize;a.needsUpdate=true}
function r3sFlush(){
 for(const k in r3sG){
  const g=r3sG[k],m=g.mesh
  m.count=g.n;m.visible=g.n>0
  if(g.n){r3sUp(m.instanceMatrix,g.n);r3sUp(m.instanceColor,g.n)}
  g.n=0
 }
}
function r3sFrame(dt,t){
 if(!r3sD)return
 const ar=typeof artRun!=="undefined"?artRun:null
 if(!ar||!ar.shots||!ar.shots.length){r3sFlush();return}
 const sots=ar.shots,H=24,G=r3sG,fl=.94+.06*Math.sin(t*14),SC=r3sSC
 for(let i=0;i<sots.length&&i<r3sCap;i++){
  const s=sots[i],a=s.a,ca=Math.cos(a),sa=Math.sin(a),x=s.x,z=s.y
  if(s.lob){
   const k=Math.min(1,s.age/(s.flight||1)),h=Math.sin(Math.PI*k)*85
   r3sFlat(G.shadow,x,1,z,0,11*(1-h/260),1,11*(1-h/260))
   r3sFlat(G.gourd,x,16+h,z,a,1.3,1.3,1.3,r3sWhite,1,0,s.age*9)
   continue
  }
  let L=r3sLooks[s.look]||r3sLooks.blade
  if(L.bySrc&&L.bySrc[s.src])L=L.bySrc[s.src]   // a look may vary by source (wave 8: thorn darts of briar are violet)
  if(L.owner&&L.owner===s.src){
   const size=L.len*SC,opacity=Math.min(1,s.life*20)
   r3sFlat(G['edge'+s.look],x,H,z,a,size,size,size,r3sTmp.setRGB(s.age,opacity,1))
   r3sGlow(x,H+3,z,L.gs*SC*.82,L.glow,.20*fl*opacity)
  }else if(L.t==='b'){
   r3sFlat(G.ink,x,H-.8,z,a,L.len*SC*1.12,L.w*.9,L.w*SC*1.35,r3sInk)
   r3sFlat(G.blade,x,H,z,a,L.len*SC,L.w*.7,L.w*SC,L.col)
   if(L.hilt){
    r3sFlat(G.hilt,x-ca*8.5*SC,H+1.2,z-sa*8.5*SC,a,5*SC,2.5*SC,3*SC,L.hilt)
   }
   const tl=Math.max(30,Math.min(40,L.trl))*SC
   r3sFlat(G.trail,x-ca*3*SC,H-.5,z-sa*3*SC,a,tl,1,L.trw*SC*1.1,L.tr,.62)
   r3sFlat(G.core,x-ca*3*SC,H-.2,z-sa*3*SC,a,tl*.7,1,L.trw*SC*.36,r3sWhite,.48)
   if(L.glow)r3sGlow(x,H+3,z,L.gs*SC*.72,L.glow,.26*fl)
  }else if(L.t==='p'&&(s.src==='fan'||s.src==='parasol')){
   const fire=s.look==='bloom',scale=Math.min(1.3,(s.r||11)/11)*(s.src==='parasol'?.78:1)
   const travel=s.back?s.age-(s.out||0):s.age
   const stretch=Math.max(.01,Math.min(1,travel*.01*(s.v||420)))
   const pulse=s.age*.75+a*.18,flutter=.35*Math.sin(pulse*13)
   r3sFlat(fire?G.phoenix:G.silk,x,H,z,a,stretch,1,scale,r3sTmp.setRGB(pulse,stretch,0))
   r3sFlat(fire?G.flame:G.blossom,x,H+3,z,a+s.age*7,scale,scale,scale,r3sTmp.setRGB(pulse,1,0),1,flutter,.25)
   r3sGlow(x,H+3,z,fire?48:36,L.glow,(fire?.32:.22)*fl)
  }else if(L.t==='p'){
   const sp=s.age*14
   r3sD.rotation.set(.45,sp,.25)
   r3sD.position.set(x,H+4,z);r3sD.scale.set(1.5,1.5,1.5)
   r3sPut(G.petal,L.col)
   r3sGlow(x,H+4,z,L.gs*1.15,L.glow,.36*fl)
  }else if(L.t==='t'){
   const roll=Math.sin(s.age*12)*.55
   r3sFlat(G.paper,x,H+3,z,a,SC,SC,SC,L.paper,1,roll,.35)
   r3sFlat(G.mark,x,H+3,z,a,SC,SC,SC,L.mark,1,roll,.35)
   if(L.glow)r3sGlow(x,H+4,z,L.gs*1.1,L.glow,.34*fl)
  }else if(L.t==='w'){
   const r=Math.max(12,s.r||16)*1.05,al=Math.min(1,s.life*3)
   r3sFlat(G.wave,x,H,z,a,r,r,r,r3sTmp.setRGB(s.age,al,0))
   r3sGlow(x+ca*r*.35,H+2,z+sa*r*.35,r*1.08,L.col,.18*al)
  }else if(L.t==='i'){
   const scale=(s.r||9)/9,alpha=Math.min(1,s.life*16)
   r3sFlat(s.burn?G.script:G.stroke,x,H,z,a,scale,scale,scale,r3sTmp.setRGB(s.age,alpha,1))
   if(s.burn)r3sGlow(x,H+2,z,31,L.glow,.26*fl*alpha)
  }else if(L.t==='c'){
   const r=(s.r||22)*1.5,al=Math.min(1,s.life*8)
   r3sFlat(G.cres,x,H,z,a,r,r,r,r3sTmp.setRGB(s.age,al,0))
   r3sGlow(x+ca*r*.35,H+3,z+sa*r*.35,r*1.12,L.glow,.20*fl*al)
  }else if(L.t==='f'){
   const roll=Math.sin(s.age*10)*.5
   r3sFlat(G.feather,x,H+2,z,a,SC,SC,SC,r3sWhite,1,roll,0)
   r3sGlow(x,H+3,z,L.gs*1.15,L.glow,.36*fl)
   r3sFlat(G.trail,x-ca*8*SC,H-1,z-sa*8*SC,a,30*SC,1,7*SC,L.glow,.58)
  }else if(L.t==='d'){
   const scale=(s.r||30)/30,alpha=Math.min(1,s.life*9)
   r3sFlat(G.dragon,x,H+3,z,a,scale,scale,scale,r3sTmp.setRGB(s.age*.71,alpha,1))
   r3sGlow(x+ca*6*scale,H+6,z+sa*6*scale,58*scale,L.glow,.24*fl*alpha)
  }
 }
 r3sFlush()
}
const r3sInk=new (window.THREE?THREE.Color:Object)(0x0b1719)
r3Layer({name:'shots',order:20,
 init(){
  r3sBuild()
  // No render here (it compiled the whole scene: 700-800 ms in init). r3Prewarm (lobby warm-up and r3Begin) draws
  // every hidden pool once, which compiles these programs and uploads the geometries behind the run start.
  for(const k in r3sG)r3sG[k].mesh.visible=false
 },
 begin(){r3sFlush();for(const k in r3sG)r3sG[k].mesh.visible=false},
 frame:r3sFrame,
 end(){for(const k in r3sG){r3sG[k].n=0;r3sG[k].mesh.visible=false}}
})
r3Native.shots=true
