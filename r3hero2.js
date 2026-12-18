// r3hero2.js — Mistbound 3D, hero 2 SHEN WU "the Iron Lantern" (Sun Staff). Prefix r3h2. Wave 7 redesign
// (EXPANSION-HEROES §4.2): a traditional wuxia monk-warrior — shaven head with ordination marks, grey-brown martial
// jacket with a crossed collar, patchwork saffron kasaya over the LEFT shoulder, grey sash, wood mala, waxwood staff
// with iron ferrules and a bronze sun-disc ring. No hat, no glow stick.
// HERO CONTRACT (SPEC3D wave 6): r3Art.heroes[2](opts) -> THREE.Group ~70 tall, feet y=0, facing +Z. opts.dark = rival
// (soot jacket, oxblood kasaya, black mala, red eyes/rim); opts.lod 'hi' (lobby) | 'run' (in-run, 8 draw calls) | 'lo'.
// Built from r3Art.kit (wave-7 head/hands/robe/sash/cloth) + core THREE. Garments are merged per material into skinned
// meshes on the kit rig + 4 extra bones (staff, two staff-bend pivots, the ring). Own procedural animation: the staff
// is posed in body space per mode and both arms reach it with 2-bone IK. Zero allocation per frame.
const r3h2Enabled=true
// ---------------------------------------------------------------------------------------------------------------
// posing (zero allocation)
const r3h2Ok=!!window.THREE
const r3h2V=r3h2Ok?Array.from({length:12},()=>new THREE.Vector3()):null
const r3h2Qa=r3h2Ok?new THREE.Quaternion():null,r3h2Qb=r3h2Ok?new THREE.Quaternion():null,r3h2Qc=r3h2Ok?new THREE.Quaternion():null
const r3h2Qd=r3h2Ok?new THREE.Quaternion():null
const r3h2M=r3h2Ok?new THREE.Matrix4():null,r3h2Mb=r3h2Ok?new THREE.Matrix4():null
const r3h2Up=r3h2Ok?new THREE.Vector3(0,1,0):null,r3h2Dn=r3h2Ok?new THREE.Vector3(0,-1,0):null
const r3h2J={hips:0,spine:1,chest:2,neck:3,head:4,clavL:5,armL:6,foreL:7,handL:8,clavR:9,armR:10,foreR:11,handR:12,thighL:13,shinL:14,footL:15,thighR:16,shinR:17,footR:18}
function r3h2SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function r3h2Set(T,i,x,y,z){T[i*3]=x;T[i*3+1]=y;T[i*3+2]=z}
function r3h2Add(T,i,x,y,z,k){T[i*3]+=x*k;T[i*3+1]+=y*k;T[i*3+2]+=z*k}
// root-space point -> root-space position of a bone origin
function r3h2RootPos(st,b,out){r3h2Mb.copy(st.R.root.matrixWorld).invert();return out.setFromMatrixPosition(b.matrixWorld).applyMatrix4(r3h2Mb)}
// 2-bone IK: a (upper) b (lower, child) c (end, child of b). tgt/pole in root space. sgn +1 arms (bend toward local +Z), -1 legs.
function r3h2IK(root,a,b,c,tgt,pole,sgn){
 const V=r3h2V,par=a.parent
 r3h2M.copy(par.matrixWorld).invert().multiply(root.matrixWorld)
 const T=V[0].copy(tgt).applyMatrix4(r3h2M),Pl=V[1].copy(pole).transformDirection(r3h2M),S=a.position
 const L1=b.position.length(),L2=c.position.length(),D=V[2].subVectors(T,S)
 let d=D.length();d=Math.min(L1+L2-.01,Math.max(Math.abs(L1-L2)+.01,d));D.normalize()
 const cA=Math.max(-1,Math.min(1,(L1*L1+d*d-L2*L2)/(2*L1*d))),cE=Math.max(-1,Math.min(1,(L1*L1+L2*L2-d*d)/(2*L1*L2)))
 const A=Math.acos(cA),beta=Math.PI-Math.acos(cE)
 const Pp=V[3].copy(Pl).addScaledVector(D,-Pl.dot(D));if(Pp.lengthSq()<1e-8)Pp.set(0,0,1);Pp.normalize()
 const U=V[4].copy(D).multiplyScalar(Math.cos(A)).addScaledVector(Pp,Math.sin(A)).normalize()
 r3h2Qa.setFromUnitVectors(r3h2Dn,U)
 const W=V[5].copy(S).addScaledVector(U,L1).multiplyScalar(-1).add(T)   // T - E
 W.addScaledVector(U,-W.dot(U));if(W.lengthSq()<1e-8)W.copy(Pp);W.normalize()
 const Z=V[6].set(0,0,sgn).applyQuaternion(r3h2Qa)
 const ang=Math.atan2(V[7].crossVectors(Z,W).dot(U),Z.dot(W))
 r3h2Qb.setFromAxisAngle(U,ang)
 a.quaternion.multiplyQuaternions(r3h2Qb,r3h2Qa)
 b.rotation.set(-sgn*beta,0,0)
 a.updateMatrixWorld(true)
}
// hand orientation: grip (local Z along the staff axis, fingers continue the forearm) or a fixed root-space basis
function r3h2HandQ(st,fore,axis,side,out){
 const V=r3h2V,root=st.R.root
 root.getWorldQuaternion(r3h2Qa);fore.getWorldQuaternion(r3h2Qb);r3h2Qa.invert();r3h2Qb.premultiply(r3h2Qa)  // fore in root space
 const f=V[8].set(0,-1,0).applyQuaternion(r3h2Qb),zn=V[9].set(0,0,1).applyQuaternion(r3h2Qb)
 const key=side>0?'sgnR':'sgnL';let s=st[key];const dz=zn.dot(axis);if(dz*s<-.25)s=-s;st[key]=s
 const z=V[10].copy(axis).multiplyScalar(s).normalize(),y=V[11].copy(f).multiplyScalar(-1).addScaledVector(z,f.dot(z));if(y.lengthSq()<1e-6)y.set(0,1,0);y.normalize()
 const x=V[8].crossVectors(y,z).normalize()
 r3h2M.makeBasis(x,y,z);out.setFromRotationMatrix(r3h2M)
 return out.premultiply(r3h2Qb.invert())
}
function r3h2BasisQ(st,fore,alpha,out){ // left hand fingers up (palm to the right), tilted forward by alpha
 const V=r3h2V,root=st.R.root
 root.getWorldQuaternion(r3h2Qa);fore.getWorldQuaternion(r3h2Qb);r3h2Qa.invert();r3h2Qb.premultiply(r3h2Qa)
 const x=V[8].set(1,0,0),y=V[9].set(0,-Math.cos(alpha),-Math.sin(alpha)),z=V[10].crossVectors(x,y)
 r3h2M.makeBasis(x,y,z);out.setFromRotationMatrix(r3h2M)
 return out.premultiply(r3h2Qb.invert())
}
function r3h2Dangle(st,dt){
 const V=r3h2V,w=st.K.wind
 for(const D of st.dang){
  const b=D.b,par=b.parent
  const P=V[0].copy(b.position).applyMatrix4(par.matrixWorld)
  if(!D.init||!(dt>0)){D.p.copy(P);D.init=true;D.d.set(0,-1,0);D.v.set(0,0,0)}
  const h=Math.min(dt,.05),vel=V[1].subVectors(P,D.p).divideScalar(h>0?h:1);D.p.copy(P)
  const tg=V[2].set(w.x*.12,-D.g,w.z*.12).addScaledVector(vel,-D.drag)
  if(tg.lengthSq()<1e-6)tg.set(0,-1,0);tg.normalize()
  if(h>0){const n=Math.max(1,Math.ceil(h/.017)),hh=h/n
   for(let s=0;s<n;s++){V[3].subVectors(tg,D.d).multiplyScalar(D.k).addScaledVector(D.v,-D.c);D.v.addScaledVector(V[3],hh);D.d.addScaledVector(D.v,hh).normalize()}}
  par.getWorldQuaternion(r3h2Qa);r3h2Qa.invert()
  const dl=V[4].copy(D.d).applyQuaternion(r3h2Qa)
  b.quaternion.setFromUnitVectors(r3h2Dn,dl);b.updateMatrixWorld(true)
 }
}


// =================================================================================================================
// WAVE 7 — Shen Wu redesign (EXPANSION-HEROES §4.2): traditional wuxia monk-warrior, NO hat. Built from the wave-7
// kit: sculpted head (shaven scalp, ordination marks, beard shadow), finger hands, blended limbs, hanfu jacket with a
// crossed collar, a patchwork saffron kasaya over the left shoulder (skinned wrap + verlet end down the back), grey
// sash, wood mala, waxwood staff with iron ferrules + a sun-disc ring. Garments are merged per material into a few
// skinned meshes (run: cloth/skin/staff in one) on the kit rig + 4 extra bones (staff, two bend pivots, ring).
// =================================================================================================================
const r3h2Pal2={
 hero:{skin:'#c8946a',jacket:'#6f675c',jacketD:'#5b544a',inner:'#d8cfbd',wrap:'#a99f8a',trou:'#c9bba0',leg:'#7d766b',shoe:'#7a766e',
  toe:'#1f1d1b',kas:'#a3713a',seam:'#7a4a1c',sash:'#5c564d',mala:'#3b2618',wood:'#b48a52',iron:'#3a3532',bronze:'#a37b40',bone:'#ddd0b2',
  iris:'#2b1d15',brow:'#17120e',beard:'#1d1612',scalp:'#4a3e36',mark:'#d2a986',flash:'#ff5a4a',ghost:'#ffda79',rim:null},
 dark:{skin:'#977a66',jacket:'#1b1715',jacketD:'#120f0e',inner:'#3a3533',wrap:'#3a3533',trou:'#3a3533',leg:'#2a2624',shoe:'#2a2624',
  toe:'#0c0a0a',kas:'#6e1a1c',seam:'#160a0a',sash:'#262220',mala:'#0e0c0c',wood:'#4a3626',iron:'#2a2624',bronze:'#3e3226',bone:'#6a605a',
  iris:'#5a1010',brow:'#0c0908',beard:'#0e0a09',scalp:'#2a201c',mark:'#7a6a60',flash:'#ffffff',ghost:'#ff3b30',rim:'#8a2226'}
}
const r3h2Tex2=new Map()
function r3h2SSx(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// patchwork kasaya ("paddy fields"): 7 vertical strips of long + short pieces, dark seams, borders top and bottom
function r3h2KasTex(K,lod,dark,P){
 const N=K.texSize(lod),key='kas|'+N+'|'+dark
 let T=r3h2Tex2.get(key);if(T)return T
 const cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d',{willReadFrequently:true}),rnd=K.rng?K.rng(31):Math.random
 const C=new THREE.Color(),hsl={h:0,s:0,l:0}
 const jit=(hex,k)=>{C.set(hex).getHSL(hsl);C.setHSL(hsl.h+(rnd()-.5)*.03*k,Math.max(0,hsl.s*(1+(rnd()-.5)*.1*k)),Math.max(0,Math.min(1,hsl.l*(1+(rnd()-.5)*.06*k))));return '#'+C.getHexString()}
 g.fillStyle=P.kas;g.fillRect(0,0,N,N)
 const bw=.06*N,cols=7,lw=Math.max(1,N/340),sc=K.mix(P.kas,P.seam,.75)
 const splits=[[0,.36,.5,.86,1],[0,.14,.5,.64,1],[0,.36,.5,.86,1],[0,.14,.5,.64,1],[0,.36,.5,.86,1],[0,.14,.5,.64,1],[0,.36,.5,.86,1]]
 for(let c=0;c<cols;c++){const x0=c/cols*N,x1=(c+1)/cols*N,sp=splits[c]
  for(let k=0;k<sp.length-1;k++){const y0=bw+sp[k]*(N-2*bw),y1=bw+sp[k+1]*(N-2*bw)
   g.fillStyle=jit(P.kas,1);g.fillRect(x0,y0,x1-x0,y1-y0)
   const gr=g.createLinearGradient(x0,0,x1,0);gr.addColorStop(0,'rgba(0,0,0,.07)');gr.addColorStop(.12,'rgba(0,0,0,0)');gr.addColorStop(.88,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.07)')
   g.fillStyle=gr;g.fillRect(x0,y0,x1-x0,y1-y0)
   g.strokeStyle=sc;g.lineWidth=lw;g.strokeRect(x0+lw/2,y0+lw/2,x1-x0-lw,y1-y0-lw)}}
 for(const y0 of [0,N-bw]){g.fillStyle=jit(K.shade(P.kas,-.1),.5);g.fillRect(0,y0,N,bw);g.strokeStyle=sc;g.lineWidth=lw;g.beginPath();g.moveTo(0,y0+(y0?lw/2:bw-lw/2));g.lineTo(N,y0+(y0?lw/2:bw-lw/2));g.stroke()}
 // weave grain
 const id=g.getImageData(0,0,N,N),d=id.data
 for(let i=0;i<N*N;i++){const x=i%N,y=(i/N)|0,w=((x&1)^(y&1))?3:-3,n=(rnd()-.5)*12+w;d[i*4]+=n;d[i*4+1]+=n;d[i*4+2]+=n*.8}
 g.putImageData(id,0,0)
 T=new THREE.CanvasTexture(cv);T.encoding=THREE.sRGBEncoding;T.anisotropy=4;T.wrapS=THREE.RepeatWrapping
 r3h2Tex2.set(key,T);return T
}
// shaven scalp + six ordination marks painted over the kit face texture (head2 uv: u=.5+a/2pi, v=fy)
function r3h2HeadTex(src,P,key){
 let T=r3h2Tex2.get(key);if(T)return T
 const im=src.image,W=im.width,H=im.height,cv=document.createElement('canvas');cv.width=W;cv.height=H
 const g=cv.getContext('2d');g.drawImage(im,0,0)
 const X=a=>(.5+a/(Math.PI*2))*W,Y=fy=>(1-fy)*H,ss=r3h2SSx
 const line=a=>{const aa=Math.abs(a);return .75-.045*ss(.15,.6,aa)-.17*ss(.8,1.35,aa)+.06*Math.exp(-(aa-1.62)*(aa-1.62)/.02)-.14*ss(1.7,2.6,aa)}
 const rgb=new THREE.Color(P.scalp),rr=Math.round(rgb.r*255),gg=Math.round(rgb.g*255),bb=Math.round(rgb.b*255)
 g.save();g.filter='blur('+Math.max(1,H/90)+'px)';g.fillStyle='rgba('+rr+','+gg+','+bb+',.34)';g.beginPath()
 for(let i=0;i<=64;i++){const a=-Math.PI+i/64*Math.PI*2;i?g.lineTo(X(a),Y(line(a))):g.moveTo(X(a),Y(line(a)))}
 g.lineTo(W,0);g.lineTo(0,0);g.closePath();g.fill();g.restore()
 let s=7;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647}
 g.fillStyle='rgba('+rr+','+gg+','+bb+',.22)'
 for(let i=0;i<W*H/60;i++){const a=(rnd()-.5)*Math.PI*2,fy=line(a)+.01+rnd()*(1-line(a));g.fillRect(X(a),Y(fy),1,1)}
 g.fillStyle=P.mark;g.globalAlpha=.55
 for(let r=0;r<2;r++)for(let c=-1;c<=1;c++){const fy=.905+r*.03,a=c*.11/(1-fy+.3);g.beginPath();g.ellipse(X(a),Y(fy),W*.0016/(1.05-fy),H*.006,0,0,6.283);g.fill()}
 g.globalAlpha=1
 T=new THREE.CanvasTexture(cv);T.encoding=THREE.sRGBEncoding;T.anisotropy=4
 r3h2Tex2.set(key,T);return T
}
function r3h2Build(opts){
 opts=opts||{}
 const K=r3Art.kit,lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',dark=!!opts.dark,P=dark?r3h2Pal2.dark:r3h2Pal2.hero
 const hi=lod==='hi',lo=lod==='lo',H=70,V3=THREE.Vector3
 const S=dark?K.set({rim:P.rim,lod}):K.set({style:'wuxia',lod})
 const R=K.rig({height:H,heads:8,shoulders:1.18,hips:1.06})
 const j=R.j,root=R.root;root.name='r3h2Hero'
 // ---- extra bones: staff (root space), two bend pivots, the sun-disc ring ----
 const L2=32,tipY=L2*.42
 const xb={},mkB=(name,par,x,y,z)=>{const b=new THREE.Bone();b.name=name;b.position.set(x,y,z);par.add(b);R.bones.push(b);xb[name]=b;return b}
 mkB('staff',root,0,0,0);mkB('staffA',xb.staff,0,tipY,0);mkB('staffB',xb.staff,0,-tipY,0);mkB('ring',xb.staffA,1.3,L2-tipY-1.2,0)
 // ---- materials ----
 const mCloth=S.mat('linen',{color:'#ffffff',vc:true,repeat:6,lod})
 const mSkin=hi?S.mat('skin',{color:'#ffffff',vc:true,lod}):mCloth
 const mHard=hi?S.mat('lacquer',{color:'#ffffff',vc:true,satin:true,rough:.55,lod}):mCloth
 const mKas=S.mat('linen',{color:'#cfc7bd',map:r3h2KasTex(K,lod,dark,P),side:'double',tex:false,rough:.95,lod})
 const mSash=S.mat('linen',{color:P.sash,side:'double',lod})
 const mHand=S.mat('skin',{color:P.skin,lod})
 const groups=new Map([[mCloth,[]],[mSkin,[]],[mHard,[]],[mKas,[]]]),put=(mat,g)=>groups.get(mat).push(g)
 const C3=new THREE.Color(),C4=new THREE.Color()
 const paint=(g,fn)=>{const p=g.attributes.position,uv=g.attributes.uv,n=p.count,a=new Float32Array(n*3)
  for(let i=0;i<n;i++){const c=fn(p.getX(i),p.getY(i),p.getZ(i),uv?uv.getX(i):0,uv?uv.getY(i):0);a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
  g.setAttribute('color',new THREE.BufferAttribute(a,3));return g}
 const solid=hex=>{const c=new THREE.Color(hex);return ()=>c}
 const grab=m=>{root.remove(m);return m.geometry}
 const skinG=(g,bones,pw)=>grab(R.skin(g,mCloth,{bones,power:pw||3}))
 const rigid=(g,b)=>{const n=g.attributes.position.count,SI=new Float32Array(n*4),SW=new Float32Array(n*4),bi=R.bones.indexOf(typeof b==='string'?j[b]||xb[b]:b)
  for(let i=0;i<n;i++){SI[i*4]=bi;SW[i*4]=1}g.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4));return g}
 const rp=n=>K.restPos(R,n)
 const ss=r3h2SSx
 // loft along rig joints in the rest pose: o {from, post, per, sides, r(t,th)}
 const limbG=(chain,o)=>{const J=K.rest(R,()=>chain.map(n=>j[n].getWorldPosition(new V3())))
  if(o.from)J[0].lerp(J[1],o.from);if(o.dy)J[0].y+=o.dy
  if(o.post){const n=J.length;J.push(J[n-1].clone().add(J[n-1].clone().sub(J[n-2]).normalize().multiplyScalar(o.post)))}
  const pts=[];for(let i=0;i<J.length-1;i++)for(let k=0;k<o.per;k++)pts.push(J[i].clone().lerp(J[i+1],k/o.per));pts.push(J[J.length-1].clone())
  return K.loft(pts,(t,th)=>{const r=o.r(t,th);return [Math.cos(th)*r*(o.sx||1),Math.sin(th)*r*(o.sz||1)]},{cols:o.sides,capA:true,capB:true})}
 const sides=n=>hi?n:lod==='run'?Math.round(n*.6):Math.round(n*.4)
 // ---- 1. jacket (crossed collar, right over left) ----
 const shp={shoulders:1.0,chest:1.06,waist:1.2,flare:1.04}
 const rb=K.robe(R,Object.assign({material:mCloth,hem:30/H,folds:9,depth:.004,collar:mCloth,inner:mCloth,collarW:.03,lod},shp))
 put(mCloth,paint(grab(rb.body),solid(P.jacket)));put(mCloth,paint(grab(rb.collar),solid(P.jacketD)));if(rb.inner)put(mCloth,paint(grab(rb.inner),solid(P.inner)))
 // ---- 2. sleeves narrowed at the wrist by hemp wraps ----
 for(const s of ['L','R']){
  const g=limbG(['clav'+s,'arm'+s,'fore'+s,'hand'+s],{from:.55,dy:-1.6,post:.4,per:hi?7:4,sides:sides(18),
   r:(t,th)=>{let r=t<.14?2.9+.25*t/.14:t<.6?3.15-.3*(t-.14)/.46:t<.84?2.85-.3*(t-.6)/.24:2.55-.45*ss(.84,.88,t);if(t>.87)r=2.12+.1*Math.sin(t*170+th);return r+.12*Math.sin(th*3+t*6)*ss(.15,.5,t)*(1-ss(.8,.86,t))}})
  const cj=new THREE.Color(P.jacket),cw=new THREE.Color(P.wrap)
  paint(g,(x,y,z,u,v)=>v>.865?C3.copy(cw).multiplyScalar(.86+.14*Math.sin(v*170+u*6.283)):C3.copy(cj).multiplyScalar(.97+.05*Math.sin(u*6.283*3)))
  put(mCloth,skinG(g,['clav'+s,'arm'+s,'fore'+s,'hand'+s],4))
 }
 // ---- 3. trousers + leg wraps (ankle to knee) + cloth monk shoes ----
 for(const s of ['L','R']){
  const g=limbG(['hips','thigh'+s,'shin'+s,'foot'+s],{from:.7,per:hi?7:4,sides:sides(16),sx:1,sz:1.06,
   r:(t,th)=>t<.56?4.1-.4*ss(.05,.5,t)+.45*Math.exp(-(t-.52)*(t-.52)/.002):(t<.6?3.6:3.25-.25*ss(.62,.8,t)-.6*ss(.82,1,t))+.08*Math.sin(t*125+th)*ss(.58,.6,t)})
  const ct=new THREE.Color(P.trou),cl=new THREE.Color(P.leg)
  paint(g,(x,y,z,u,v)=>v>.575?C3.copy(cl).multiplyScalar(.84+.16*Math.sin(v*125+u*6.283)):C3.copy(ct))
  put(mCloth,skinG(g,['hips','thigh'+s,'shin'+s,'foot'+s],4))
  const f=rp('foot'+s),sh=K.roundBox(4.0,2.7,9.4,1.15,hi?3:2);sh.translate(f.x,1.32,f.z+2.4)
  const ct2=new THREE.Color(P.shoe),ck=new THREE.Color(P.toe)
  put(mCloth,rigid(paint(sh,(x,y,z)=>z>f.z+5.0||y<.32?ck:ct2),'foot'+s))
 }
 // ---- 4. neck + right hand (grip) ----
 // wave 8 (faces-a): slim skinned neck on hi (was a 4.7-radius column); run/lo carry a rigid neck merged into the head
 if(hi||!K.neck){if(K.neck)put(mSkin,paint(grab(K.neck(R,{sex:'m',r:1.95,material:mCloth,lod})),solid(P.skin)))
  else{const g=limbG(['chest','neck','head'],{from:.72,post:1.6,per:hi?5:3,sides:sides(16),r:t=>4.7-1.4*ss(0,.5,t)-.2*ss(.6,1,t)});put(mSkin,skinG(paint(g,solid(P.skin)),['chest','neck','head'],4))}}
 const hl=hi?'hi':'lo',hR=K.hand({side:'R',pose:'grip',gripR:.95,len:7.6,lod:hl}),gripP=new V3().fromArray(hR.userData.grip.p)
 {const w=rp('handR');hR.translate(w.x,w.y,w.z);put(mSkin,rigid(paint(hR,solid(P.skin)),'handR'))}
 // left hand: palm salute / grip variants (separate small meshes, one visible)
 const hLP=new THREE.Mesh(K.hand({side:'L',pose:'palm',len:7.6,lod:hl}),mHand),hLG=new THREE.Mesh(K.hand({side:'L',pose:'grip',gripR:.95,len:7.6,lod:hl}),mHand)
 hLP.castShadow=hLG.castShadow=true;hLP.userData.noInk=hLG.userData.noInk=true;hLG.visible=false;j.handL.add(hLP,hLG)
 const gripL=new V3().fromArray(hLG.geometry.userData.grip.p)
 // ---- 5. kasaya: diagonal wrap over the LEFT shoulder, under the right arm, to the knee (muted saffron, leg wraps show) ----
 const kS0=K.robeShape(R,Object.assign({},shp,{flare:.94,layer:1.05})),hb=y=>1.3*Math.exp(-(y-kS0.hips)*(y-kS0.hips)/60)
 const kS=Object.assign({},kS0,{rx:y=>kS0.rx(y)+hb(y),rz:y=>kS0.rz(y)+hb(y)*.6})
 const top=a=>51.4+6.0*Math.sin(a),hem=a=>19.4+1.0*Math.sin(a+.6)
 const kRad=(a,y)=>{let k=0,tp=top(a)
  if(y<kS.hips){const v=ss(kS.hips,kS.hips-8,y)*(.4+.6*(kS.hips-y)/(kS.hips-12));k+=Math.sin(a*9+.6)*.45*v}
  k+=.22*Math.sin(a*5+y*.18)*ss(kS.hips,kS.hips+4,y)*(1-ss(tp-3,tp,y))
  k+=.4*ss(tp-1.4,tp,y)+.25*ss(hem(a)+1.2,hem(a),y);return k}
 const kSurf=(a,y,k,out)=>{const r=kRad(a,y)+(k||0);out[0]=Math.sin(a)*(kS.rx(y)+r);out[1]=y;out[2]=kS.zc(y)+Math.cos(a)*(kS.rz(y)+r);return out}
 {const cols=hi?72:lod==='run'?44:24,rows=hi?40:lod==='run'?24:12,pos=[],uv=[],idx=[],q=[0,0,0]
  for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const a=-Math.PI+c/cols*Math.PI*2,y=hem(a)+(top(a)-hem(a))*r/rows;kSurf(a,y,0,q);pos.push(q[0],q[1],q[2]);uv.push(c/cols,r/rows)}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const nr=g.attributes.normal,va=new V3(),vb=new V3()
  for(let r=0;r<=rows;r++){const a=r*(cols+1),b=a+cols;va.fromBufferAttribute(nr,a).add(vb.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,va.x,va.y,va.z);nr.setXYZ(b,va.x,va.y,va.z)}
  put(mKas,skinG(g,['hips','spine','chest','neck','clavL','thighL','shinL','thighR','shinR'],3))}
 // bronze ring + bone hook clasp at the left chest
 {const q=kSurf(.5,top(.5)-1.6,.35,[0,0,0]),ring=new THREE.TorusGeometry(.95,.24,6,hi?16:10),hook=new THREE.CapsuleGeometry(.28,1.6,2,6)
  ring.translate(q[0],q[1],q[2]);hook.rotateZ(1.1);hook.translate(q[0]-1.1,q[1]-.5,q[2]+.15)
  put(mHard,rigid(paint(ring,solid(P.bronze)),'chest'));put(mHard,rigid(paint(hook,solid(P.bone)),'chest'))}
 // ---- 6. sash over the kasaya (band + knot skinned; tails are verlet ribbons) ----
 {const save=R.robe;R.robe={shape:{rx:y=>kS.rx(y)+kRad(0,y)+.35,rz:y=>kS.rz(y)+kRad(0,y)+.35,zc:kS.zc}}
  const sa=K.sash(R,{material:mCloth,knotMat:mCloth,tailMat:mSash,y:41.6,w:.058,thick:.35,tails:hi?2:lod==='run'?1:0,tailLen:.21,tailW:.034,knotAng:-.25,lod})
  R.robe=save
  put(mCloth,paint(grab(sa.band),solid(P.sash)));if(sa.knot)put(mCloth,paint(grab(sa.knot),solid(K.shade(P.sash,-.08))))
  for(const t of sa.tails)if(t.mesh){t.mesh.castShadow=hi;t.mesh.userData.noInk=true}}
 // ---- 7. mala: neck loop to the sternum, guru bead + saffron tassel; wrist mala on the left ----
 {const ctl=[[0,58.9,-3.7],[3.4,58.6,-2.4],[5.0,57.6,.4],[5.1,55.6,3.6],[4.0,52.8,6.2],[2.0,50.6,7.6],[0,49.8,8.0],[-2.0,50.6,7.6],[-4.0,52.8,6.2],[-5.1,55.6,3.6],[-5.0,57.6,.4],[-3.4,58.6,-2.4]]
  const crv=new THREE.CatmullRomCurve3(ctl.map(p=>new V3(p[0],p[1],p[2])),true,'centripetal'),len=crv.getLength(),n=Math.round(len/1.02),list=[],q=[0,0,0],br=.5
  const bs=hi?8:lod==='run'?5:4,cm=new THREE.Color(P.mala)

  for(let i=0;i<n;i++){const v=crv.getPointAt(i/n),a=Math.atan2(v.x,v.z-kS.zc(v.y))
   kSurf(a,v.y,0,q);const rs=Math.hypot(q[0],q[2]-kS.zc(v.y)),rv=Math.hypot(v.x,v.z-kS.zc(v.y))
   if(rv<rs+br+.2){const k=(rs+br+.2)/Math.max(.01,rv);v.x*=k;v.z=kS.zc(v.y)+(v.z-kS.zc(v.y))*k}
   if(i===0||Math.abs(i-n/2)<.6)continue
   const b=new THREE.SphereGeometry(br,bs,Math.max(3,bs-2));b.translate(v.x,v.y,v.z);list.push(b)}
  const v0=crv.getPointAt(.5),gb=new THREE.SphereGeometry(.82,bs+2,bs);gb.translate(v0.x,v0.y-.3,v0.z+1.1);list.push(gb)
  const g=K.merge(list,{dispose:true});put(mHard,rigid(paint(g,(x,y,z)=>C3.copy(cm).multiplyScalar(.85+.3*((x*7.3+y*3.1)%1+1)%1)),'chest'))
  const ts=K.tassel(3.2,.42,hi?10:5);ts.translate(v0.x,v0.y-1.0,v0.z+1.35);put(mHard,rigid(paint(ts,solid(P.kas)),'chest'))
  if(!lo){const w=rp('handL'),wl=[];for(let i=0;i<14;i++){const a=i/14*Math.PI*2,b=new THREE.SphereGeometry(.4,bs,Math.max(3,bs-2));b.translate(w.x+Math.cos(a)*2.45,w.y+2.2,w.z+Math.sin(a)*2.45);wl.push(b)}
  put(mHard,rigid(paint(K.merge(wl,{dispose:true}),(x,y,z)=>C3.copy(cm).multiplyScalar(.85+.3*((x*5.1+z*3.7)%1+1)%1)),'foreL'))}}

 // ---- 8. head: sculpted, shaven, beard shadow, deep-set calm eyes ----
 // wave 8 (faces-a, W8/FACES.md): a kind, weathered monk of ~40 - round warm eyes, thick soft brows, gentle smile, light
 // beard shadow, shaven scalp (no hair option: r3h2HeadTex paints the stubble scalp + ordination marks); rigid neck on run/lo
 const HK=K.headKit({set:S,lod,sex:'m',age:.5,build:.85,skin:P.skin,iris:P.iris,brow:P.brow,stubble:.6,beardColor:P.beard,browThick:1.35,
  w:7.5,jaw:.86,eye:'round',browStyle:'thick',expr:'gentle',mole:'L',
  neck:!hi&&K.neck?{r:1.95,len:4.6}:undefined,eyeGlow:dark?'#ff3b30':undefined,seed:23})
 {const tx=r3h2HeadTex(HK.tex.map,P,'head|'+lod+'|'+K.texSize(lod)+'|'+dark)
  HK.head.material=HK.matOpts?S.mat('skin',Object.assign({},HK.matOpts,{map:tx})):S.mat('skin',{color:'#ffffff',map:tx,emissiveMap:HK.tex.emissiveMap||undefined,emissive:HK.tex.emissiveMap?'#ff3b30':undefined,lod})
  HK.group.position.set(0,-.55,.45);j.head.add(HK.group);HK.head.userData.noInk=true}
 // ---- 9. staff: waxwood, iron ferrules with a cloud band, saffron grip wrap; sun-disc ring on the top ferrule ----
 {const pr=[[0,-L2],[.72,-L2+.05],[.98,-L2+.35],[1.03,-L2+.8],[1.16,-L2+1.0],[1.16,-L2+1.4],[1.03,-L2+1.6],[1.03,-L2+2.35],[1.13,-L2+2.55],[1.13,-L2+2.85],[.93,-L2+3.05]]
  const shaft=[];for(let y=-L2+3.4;y<L2-3.3;y+=hi?1.6:2.6)shaft.push([.9-.14*Math.pow(Math.abs(y)/(L2-3),1.5),y])
  const prof=pr.concat(shaft,pr.slice().reverse().map(p=>[p[0],-p[1]]))
  const g=K.lathe(prof,hi?14:lod==='run'?9:6),cw=new THREE.Color(P.wood),cwd=new THREE.Color(K.shade(P.wood,-.3)),ci=new THREE.Color(P.iron)
  paint(g,(x,y,z)=>{if(Math.abs(y)>L2-3.1)return C3.copy(ci).multiplyScalar(Math.abs(y)>L2-1.62&&Math.abs(y)<L2-.85||Math.abs(y)>L2-2.9&&Math.abs(y)<L2-2.5?1.5:1)
   const a=Math.atan2(x,z),n=.5+.5*Math.sin(a*5+Math.sin(y*.13)*1.3)*Math.sin(a*11+y*.031);return C3.copy(cw).lerp(cwd,n*.45)})
  // skin: centre on the staff bone, ends blend to the bend pivots
  const p=g.attributes.position,n=p.count,SI=new Float32Array(n*4),SW=new Float32Array(n*4),b0=R.bones.indexOf(xb.staff),bA=R.bones.indexOf(xb.staffA),bB=R.bones.indexOf(xb.staffB)
  for(let i=0;i<n;i++){const y=p.getY(i),w=ss(tipY*.7,tipY*1.5,Math.abs(y));SI[i*4]=b0;SI[i*4+1]=y>0?bA:bB;SW[i*4]=1-w;SW[i*4+1]=w}
  g.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4));put(mHard,g)
  const wp=[];for(let y=11;y<=19.6;y+=.45)wp.push([.99+.06*Math.abs(Math.sin(y*7)),y]);wp.unshift([.86,10.8]);wp.push([.86,19.8])
  const wg=K.lathe(wp,hi?14:lod==='run'?9:6),ck=new THREE.Color(P.kas);paint(wg,(x,y,z)=>C3.copy(ck).multiplyScalar(.8+.2*Math.sin(y*14+Math.atan2(x,z))));put(mHard,rigid(wg,'staff'))
  const dg=K.jadeDisc(1.15,.45,.22,hi?24:12)
;dg.rotateY(Math.PI/2);const lp=new THREE.TorusGeometry(.42,.12,5,10);lp.rotateY(Math.PI/2)
  const rpos=new V3(1.3,L2-1.2,0);dg.translate(rpos.x+.12,rpos.y-.6,rpos.z);lp.translate(rpos.x,rpos.y-.3,rpos.z)
  const cb=new THREE.Color(P.bronze);put(mHard,rigid(paint(K.merge([dg,lp],{dispose:true}),(x,y,z)=>C3.copy(cb).multiplyScalar(.9+.25*Math.sin(Math.hypot(y-rpos.y+2.15,z)*9))),'ring'))}
 // ---- merge per material into skinned meshes ----
 const bodies=[]
 for(const [mat,list] of groups){if(!list.length)continue
  const g=K.merge(list,{dispose:true}),m=new THREE.SkinnedMesh(g,mat);m.name='r3h2'+(mat===mKas?'Kasaya':'Body');m.castShadow=true;m.frustumCulled=false
  root.add(m);m.bind(R.skeleton,new THREE.Matrix4());bodies.push(m)}
 // ---- 10. kasaya end: falls from the left shoulder down the back (verlet sheet) ----
 if(!lo){const cols=hi?4:3,rows=hi?7:5,len=31,ch=rp('chest'),pins=[],q=[0,0,0]
  for(let c=0;c<cols;c++){const a=1.75+c/(cols-1)*.95,y=top(a)-.5;kSurf(a,y,.5,q);pins.push([q[0]-ch.x,q[1]-ch.y,q[2]-ch.z])}
  const col=[{obj:j.chest,r:7.2,a:[4,4.2,-.6]},{obj:j.chest,r:7.2,a:[-4,4.2,-.6]},{obj:j.hips,r:8.4,a:[0,1,-.4],b:[0,-18,-1.2]},{obj:j.thighL,r:5.6,a:[0,0,0],b:[0,-15.7,0]},{obj:j.thighR,r:5.6,a:[0,0,0],b:[0,-15.7,0]}]
  const cl=R.cloth({anchor:'chest',cols,rows,seg:len/rows,pins,colliders:col,material:mKas,stiff:.03,damp:.93,wind:.55,
   rest:(c,r,out)=>{const p0=pins[c];out[0]=p0[0]*(1-r*.035);out[1]=p0[1]-r*len/rows;out[2]=p0[2]-r*.35}})
  cl.mesh.castShadow=hi;cl.mesh.userData.noInk=true;cl.mesh.name='r3h2KasayaEnd'}
 if(lod==='run')K.outline(root,S,dark?'#1a0a0a':'#2a2420',.35)
 // ================= STATE + HOOKS =================
 const ud=root.userData
 const st={R,K,S,P,L2,lod,dark,xb,hLP,hLG,gripP,gripL,
  T:new Float32Array(57),C:new Float32Array(57),hT:new V3(),hC:new V3(),
  g:new V3(-20,46,5.5),gT:new V3(),dir:new V3(0,1,0),dT:new V3(),gR:0,gRT:0,gL:0,gLT:0,
  wL:0,wLT:0,fL:new V3(2.2,48,10.4),fLT:new V3(),lo:0,loT:0,plant:1,plantT:1,bend:0,bendT:0,
  posed:false,mode:'idle',modeT:0,sT:-1,sDur:.6,sN:0,flinch:0,lastF:0,sgnR:1,sgnL:1,dang:[],up:new V3(0,1,0),q:new THREE.Quaternion()}
 st.dang.push({b:xb.ring,k:70,c:5,drag:.012,g:1,d:new V3(0,-1,0),v:new V3(),p:new V3(),init:false})
 ud.mode='idle';ud.hand=j.handR;ud.staff=xb.staff;ud.r3h2=st
 ud.pose=(t,mode,dt)=>r3h2Pose2(st,t,mode||'idle',dt||0)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>r3h2Pose2(st,t,ud.mode||'idle',dt||0)
 ud.strike=dur=>{st.sT=0;st.sDur=Math.max(.5,Math.min(.8,(dur||.25)*2.4));st.sN++}
 ud.fx=(f,sh)=>{f=f||0;sh=sh||0
  if(f>.5&&st.lastF<=.5)st.flinch=1
  st.lastF=f
  if(f>0)S.flash(Math.min(1,f)*.85,P.flash);else if(sh>0)S.flash(sh*.3,'#ffcf7a');else S.flash(0)}
 ud.fade=a=>{S.fade(a==null?1:Math.max(0,Math.min(1,a)))}
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.4})
 ud.syncGhost=gh=>K.syncGhost(gh)
 let gone=false
 ud.dispose=()=>{if(gone)return;gone=true;K.free(root,S,R)}
 root.flash=f=>ud.fx(f,0);root.fade=ud.fade;root.dispose=ud.dispose
 return root
}
// ---- posing (zero allocation): stillness first, staff-driven arms via 2-bone IK ----
function r3h2Strike2(st,u,T,legs){
 const J=r3h2J,a=r3h2SS(.3,.47,u),cyy=u<.3?-.6*r3h2SS(0,.3,u):-.6+1.2*a
 const ph=-2.1+3.45*a,gx=-4.5,gz=10,c=Math.cos(cyy*.9),s=Math.sin(cyy*.9)
 st.gT.set(gx*c+gz*s,44-1.5*a,-gx*s+gz*c)
 st.dT.set(Math.sin(ph),.1-.06*a,Math.cos(ph)).normalize()
 st.gRT=-(st.L2-22);st.gLT=-(st.L2-34);st.wLT=1
 st.bendT=.2*Math.sin(Math.PI*Math.max(0,Math.min(1,(u-.3)/.22)))
 r3h2Add(T,J.chest,.1,cyy*.7,0,1);r3h2Add(T,J.spine,.14+.06*a,cyy*.35,0,1);r3h2Add(T,J.head,0,-cyy*.6,0,1)
 st.hT.y+=-2.6*a
 if(legs){r3h2Add(T,J.hips,0,cyy*.25,0,1);r3h2Add(T,J.thighR,.12,.25*a,-.1,1);r3h2Add(T,J.thighL,-.3*a,0,.12,1);r3h2Add(T,J.shinL,.28*a,0,0,1);r3h2Add(T,J.shinR,.12,0,0,1)}
}
function r3h2Pose2(st,t,mode,dt){
 const R=st.R,j=R.j,J=r3h2J,T=st.T,C=st.C,V=r3h2V,root=R.root,L2=st.L2
 if(mode!==st.mode){st.mode=mode;st.modeT=0}else st.modeT+=dt
 T.fill(0);st.hT.set(0,0,0)
 const br=Math.sin(t*Math.PI*.5)
 st.wLT=0;st.loT=0;st.plantT=0;st.bendT=0
 const idleBody=()=>{
  r3h2Set(T,J.hips,0,.02*Math.sin(t*.4),.01*Math.sin(t*.5));st.hT.set(0,-1.0+.2*br,0)
  r3h2Set(T,J.spine,-.05,0,0);r3h2Set(T,J.chest,.02-.022*br,.03,0);r3h2Set(T,J.neck,.07,0,0);r3h2Set(T,J.head,.03+.008*br,.05*Math.sin(t*.23),0)
  r3h2Set(T,J.clavL,0,0,.012*br);r3h2Set(T,J.clavR,0,0,-.012*br)
  r3h2Set(T,J.thighL,-.03,0,.09);r3h2Set(T,J.thighR,-.02,0,-.09);r3h2Set(T,J.shinL,.1,0,0);r3h2Set(T,J.shinR,.09,0,0)
  r3h2Set(T,J.footL,-.07,0,-.09);r3h2Set(T,J.footR,-.07,0,.09)}
 const planted=(x,y,z,dx,dz)=>{st.gT.set(x,y,z);st.dT.set(dx,1,dz).normalize();st.gRT=0;st.plantT=1}
 const salute=y=>{st.fLT.set(2.0,y,10.6);st.wLT=0;st.loT=.3}
 if(mode==='run'){
  const ph=t*2.1*Math.PI*2,s=Math.sin(ph),c=Math.cos(ph)
  r3h2Set(T,J.thighL,-.7*s-.12,0,.05);r3h2Set(T,J.thighR,.7*s-.12,0,-.05)
  r3h2Set(T,J.shinL,.25+1.0*Math.max(0,c),0,0);r3h2Set(T,J.shinR,.25+1.0*Math.max(0,-c),0,0)
  r3h2Set(T,J.footL,-.25*s,0,0);r3h2Set(T,J.footR,.25*s,0,0)
  st.hT.set(0,-2.2+1.7*Math.abs(s),.6);r3h2Set(T,J.hips,0,.14*s,.03*s)
  r3h2Set(T,J.spine,.24,0,0);r3h2Set(T,J.chest,.03,-.16*s,-.02*s);r3h2Set(T,J.neck,-.08,.05*s,0);r3h2Set(T,J.head,-.1,0,0)
  st.gT.set(-12.6,31.5+.5*Math.abs(s),3.5-1.2*s);st.dT.set(.07,-.05,-1).normalize();st.gRT=-(L2-6.5)
  st.fLT.set(12.8,36+1.4*Math.abs(s),2-9*s);st.loT=0
 }else if(mode==='dash'){
  r3h2Set(T,J.spine,.5,0,0);r3h2Set(T,J.chest,.1,-.5,0);r3h2Set(T,J.neck,-.2,.22,0);r3h2Set(T,J.head,-.22,.22,0)
  r3h2Set(T,J.thighL,-1.0,0,.06);r3h2Set(T,J.shinL,.6,0,0);r3h2Set(T,J.thighR,.75,0,-.06);r3h2Set(T,J.shinR,.95,0,0);r3h2Set(T,J.footR,.4,0,0)
  st.hT.set(0,-4.8,2.5)
  st.gT.set(-11.5,33,-1.5);st.dT.set(.1,-.12,-1).normalize();st.gRT=-(L2-8)
  st.fLT.set(4.5,47,11.5);st.loT=0
 }else if(mode==='victory'){
  idleBody();const vt=st.modeT,b=r3h2SS(.45,1.0,vt)*(1-r3h2SS(2.3,2.9,vt))
  planted(-19.5,46,5.5,-.05,.03);salute(50+.3*br)
  r3h2Add(T,J.head,.42,0,0,b);r3h2Add(T,J.neck,.18,0,0,b);r3h2Add(T,J.spine,.12,0,0,b);r3h2Add(T,J.chest,.06,0,0,b)
 }else if(mode==='defeat'){
  const k=r3h2SS(0,.55,st.modeT)
  r3h2Set(T,J.thighL,-1.15*k,0,.1*k);r3h2Set(T,J.thighR,-1.15*k,0,-.1*k);r3h2Set(T,J.shinL,2.65*k,0,0);r3h2Set(T,J.shinR,2.65*k,0,0)
  r3h2Set(T,J.footL,.55*k,0,0);r3h2Set(T,J.footR,.55*k,0,0)
  st.hT.set(0,-27.6*k,-1*k)
  r3h2Set(T,J.spine,.16*k,0,0);r3h2Set(T,J.chest,.12*k,0,0);r3h2Set(T,J.neck,.2*k,0,0);r3h2Set(T,J.head,.4*k,0,0)
  st.gT.set(-8,12.5,10.5);st.dT.set(1,.03,.08).normalize();st.gRT=-8;st.gLT=8;st.wLT=1
 }else{
  idleBody()
  planted(-20,46+.25*br,5.5,-.05+.015*Math.sin(t*.9),.03)
  salute(48.5+.25*br)
 }
 // strike overlay (in-run fire) or the looping attack mode
 let env=0
 if(mode==='attack'||(st.sT>=0&&mode!=='victory'&&mode!=='defeat')){
  let u
  if(st.sT>=0){u=st.sT/st.sDur;if(dt>0)st.sT+=dt;if(st.sT>st.sDur)st.sT=-1}
  else u=(t/1.2)%1
  env=r3h2SS(0,.1,u)*(1-r3h2SS(.86,1,u))
  if(env>0){
   const sg=V[0].copy(st.gT),sd=V[1].copy(st.dT),sgr=st.gRT,sgl=st.gLT,swl=st.wLT,sp=st.plantT
   r3h2Strike2(st,u,T,mode!=='run'&&mode!=='dash')
   st.gT.lerpVectors(sg,st.gT,env);st.dT.lerpVectors(sd,st.dT,env).normalize()
   st.gRT=sgr+(st.gRT-sgr)*env;st.gLT=sgl+(st.gLT-sgl)*env;st.wLT=swl+(st.wLT-swl)*env;st.plantT=sp*(1-env);st.loT*=1-env;st.bendT*=env
  }
 }
 if(st.flinch>0){const f=st.flinch;r3h2Add(T,J.spine,-.2,0,0,f);r3h2Add(T,J.head,-.25,.1,0,f);r3h2Add(T,J.chest,-.08,0,.06,f);st.hT.z-=1.5*f;st.gT.z-=2*f
  if(dt>0)st.flinch=Math.max(0,f-dt*4)}
 // ---- smoothing ----
 const first=!st.posed;st.posed=true
 const k=first?1:dt>0?1-Math.exp(-dt*(env>0?24:12)):0,ks=first?1:dt>0?1-Math.exp(-dt*(env>0?30:15)):0
 for(let i=0;i<57;i++)C[i]+=(T[i]-C[i])*k
 st.hC.lerp(st.hT,k)
 const bn=R.bones
 for(let i=0;i<19;i++){if(i===6||i===7||i===8||i===10||i===11||i===12)continue;bn[i].rotation.set(C[i*3],C[i*3+1],C[i*3+2])}
 j.hips.position.copy(R.restPos[0]).add(st.hC)
 root.updateMatrixWorld(true)
 st.g.lerp(st.gT,ks);st.dir.lerp(st.dT,ks).normalize()
 st.gR+=(st.gRT-st.gR)*ks;st.gL+=(st.gLT-st.gL)*ks;st.wL+=(st.wLT-st.wL)*ks;st.fL.lerp(st.fLT,ks);st.lo+=(st.loT-st.lo)*ks
 st.plant+=(st.plantT-st.plant)*ks;st.bend+=(st.bendT-st.bend)*ks
 // ---- staff: grip point g, axis dir; planted -> bottom end on the ground ----
 const dir=st.dir,sb=st.xb.staff
 let gR=st.gR
 if(st.plant>.001){const pg=st.g.y/Math.max(.3,dir.y)-L2;gR+=(pg-gR)*st.plant}
 sb.position.copy(st.g).addScaledVector(dir,-gR);sb.quaternion.setFromUnitVectors(r3h2Up,dir)
 // ---- right arm: IK to the grip, then re-seat the staff in the actual fist ----
 sb.updateMatrixWorld(true)
 const gd=st.gripP.length(),sh=r3h2RootPos(st,j.armR,V[1])
 const wt=V[2].subVectors(sh,st.g).normalize().multiplyScalar(gd).add(st.g)
 V[3].set(-.55,-1,-.4);r3h2IK(root,j.armR,j.foreR,j.handR,wt,V[3],1)
 r3h2HandQ(st,j.foreR,dir,1,j.handR.quaternion);j.handR.updateMatrixWorld(true)
 {const fist=V[4].copy(st.gripP).applyMatrix4(j.handR.matrixWorld);r3h2Mb.copy(root.matrixWorld).invert();fist.applyMatrix4(r3h2Mb)
  if(st.plant>.001){const pg=fist.y/Math.max(.3,dir.y)-L2;gR=st.gR+(pg-st.gR)*st.plant}
  sb.position.copy(fist).addScaledVector(dir,-gR);sb.updateMatrixWorld(true)}
 // staff flex: both ends lag the sweep (rotation about the vertical, in staff space)
 {const xa=st.xb.staffA,xbB=st.xb.staffB
  if(Math.abs(st.bend)>1e-3){st.q.copy(sb.quaternion).invert();V[0].copy(st.up).applyQuaternion(st.q);xa.quaternion.setFromAxisAngle(V[0],-st.bend);xbB.quaternion.copy(xa.quaternion)}
  else{xa.quaternion.set(0,0,0,1);xbB.quaternion.set(0,0,0,1)}}
 // ---- left arm: palm salute / swing target blended with a staff grip ----
 {const shL=r3h2RootPos(st,j.armL,V[5]),sp=V[6].copy(sb.position).addScaledVector(dir,st.gL)
  const gw=V[7].subVectors(shL,sp).normalize().multiplyScalar(st.gripL.length()).add(sp)
  const tg=V[8].copy(st.fL).lerp(gw,st.wL)
  V[9].set(.6,-1-.3*st.lo,-.4+.3*st.lo);r3h2IK(root,j.armL,j.foreL,j.handL,tg,V[9],1)
  if(st.wL>.01)r3h2HandQ(st,j.foreL,dir,-1,r3h2Qc);else r3h2Qc.set(0,0,0,1)
  const lb=Math.min(1,st.lo*4)
  if(lb>.01)r3h2BasisQ(st,j.foreL,.25+.3*st.lo,r3h2Qd);else r3h2Qd.set(0,0,0,1)
  r3h2Qa.setFromAxisAngle(V[10].set(1,0,0),-.15).slerp(r3h2Qd,lb)
  j.handL.quaternion.copy(r3h2Qa).slerp(r3h2Qc,st.wL>.01?st.wL:0)
  const palm=st.lo>.12&&st.wL<.5;st.hLP.visible=palm;st.hLG.visible=!palm}
 root.updateMatrixWorld(true)
 if(dt>0||!st.dangInit)r3h2Dangle(st,dt)
 st.dangInit=true
 R.update(dt)
}

if(r3h2Ok&&typeof r3Art==='object'&&r3Art){window.r3h2Build=r3h2Build;if(r3h2Enabled)r3Art.heroes[2]=r3h2Build}

