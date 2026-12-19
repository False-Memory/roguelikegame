// r3hero2.js — Mistbound 3D, hero 2 SHEN WU "the Iron Lantern" (straw-hat monk, ring-staff "Dawn Bell"). Prefix r3h2.
// HERO CONTRACT (SPEC3D wave 6): r3Art.heroes[2](opts) -> THREE.Group ~70 tall to the crown (hat and staff above),
// feet y=0, facing +Z. opts.dark = rival "Hollow Lantern"; opts.lod 'hi' (lobby) | 'run' (in-run) | 'lo' (rival/far).
// Built only from r3Art.kit + core THREE:
//  - kit rig + extra bones (staff, 3 staff rings, hat, 1-3 hat prayer strips x2, gourd, mala tassel)
//  - ONE skinned mesh with ONE atlas material (face / kasaya / straw / weave / wood / engraved metal / paper / hair...
//    regions painted once per size and cached; vertex colours carry the palette) + ink hull (run/lo)
//  - a small glow mesh (lotus finials), an attack glow line, the kasaya back panel (kit verlet cloth, run/hi)
// Pose: own procedural animation. The staff is posed in body space per mode; both arms reach it with 2-bone IK;
// rings, gourd, mala tassel and prayer strips are damped springs on bones. Zero allocation per frame.
const r3h2Enabled=true
const r3h2Cache=new Map()
let r3h2GlowTex=null

const r3h2Pal={
 hero:{skin:'#b27a4e',beard:'#17120e',scalp:'#8a6a4a',iris:'#5a3a1c',inner:'#cdb893',robe:'#c8702a',robeSh:'#9e5025',dust:'#7a4a26',
  kas:'#f0b548',kasSt:'#b47a22',maroon:'#552421',petal:'#f5d27a',bead:'#4a2618',gold:'#f9c360',bronze:'#a8743a',rope:'#8a6a3a',
  gourd:'#a8672e',net:'#9a2a1e',trou:'#4a3a2e',wrap:'#b8b0a0',sock:'#cfc4ae',sandal:'#b08a4a',straw:'#d49b58',hatRim:'#6a4424',
  hatUnder:'#3a2616',paper:'#efe4c8',glyph:'#b0302a',wood:'#4a2a1c',lotus:'#fff1ac',glow:'#f9c360',leather:'#5a3a22',
  armWrap:'#552421',tattoo:'#7a3a1c',rim:'#ffe2a0',flash:'#ff5a4a'},
 dark:{skin:'#2a1d17',beard:'#0c0908',scalp:'#1c1410',iris:'#ff3b30',inner:'#2e1a12',robe:'#5a2416',robeSh:'#3a160e',dust:'#22110b',
  kas:'#3e2416',kasSt:'#c0281f',maroon:'#170908',petal:'#8a2018',bead:'#1a1818',gold:'#3a3436',bronze:'#2a2628',rope:'#3a2a1c',
  gourd:'#3a1a12',net:'#7a1418',trou:'#1e1612',wrap:'#3a3230',sock:'#2a2420',sandal:'#3a2a1a',straw:'#151113',hatRim:'#2a0e0c',
  hatUnder:'#0a0606',paper:'#8a1a16',glyph:'#1a0606',wood:'#1a100c',lotus:'#ff6a50',glow:'#ff3b30',leather:'#22140e',
  armWrap:'#7a1418',tattoo:'#5a1010',rim:'#ff5a4a',flash:'#ffffff'}
}

// ---------------------------------------------------------------------------------------------------------------
// atlas: regions [x, y, w, h] as fractions; [roughness, metalness] per region (packed G/B)
const r3h2Reg={face:[0,0,.5,.25],straw:[0,.25,.5,.25],kasaya:[.5,0,.5,.5],cloth:[0,.5,.25,.25],wood:[.25,.5,.25,.25],
 metal:[.5,.5,.25,.25],skin:[.75,.5,.125,.125],smooth:[.875,.5,.125,.125],paper:[.75,.625,.125,.125],leather:[.875,.625,.125,.125],
 hair:[0,.75,.25,.25],plain:[.25,.75,.125,.125],mark:[.375,.75,.125,.125]}
const r3h2RM={face:[.62,0],straw:[.82,0],kasaya:[.9,0],cloth:[.95,0],wood:[.42,0],metal:[.3,1],skin:[.56,0],smooth:[.3,0],
 paper:[.85,0],leather:[.72,0],hair:[.5,0],plain:[.92,0],mark:[.28,1]}
function r3h2In(r,N){ // painted/uv rect of a region (inset so mip levels bleed less)
 const q=r3h2Reg[r],m=r==='face'?0:.04
 return [(q[0]+q[2]*m)*N,(q[1]+q[3]*m)*N,q[2]*(1-2*m)*N,q[3]*(1-2*m)*N]
}
function r3h2Atlas(K,lod,dark,P){
 const N=lod==='hi'?Math.min(1024,K.texSize('hi')):lod==='lo'?Math.min(256,K.texSize('lo')):Math.min(512,K.texSize('run'))
 const key=N+'|'+(dark?1:0)
 let A=r3h2Cache.get(key);if(A)return A
 const mk=()=>{const c=document.createElement('canvas');c.width=c.height=N;return c}
 const cC=mk(),cH=mk(),cR=mk(),cE=mk(),gC=cC.getContext('2d'),gH=cH.getContext('2d'),gR=cR.getContext('2d'),gE=cE.getContext('2d')
 const rnd=K.rng(dark?77:29),grey=v=>'rgb('+(v|0)+','+(v|0)+','+(v|0)+')'
 gC.fillStyle='#ffffff';gC.fillRect(0,0,N,N);gH.fillStyle=grey(128);gH.fillRect(0,0,N,N);gE.fillStyle='#000';gE.fillRect(0,0,N,N)
 for(const r in r3h2Reg){const q=r3h2Reg[r],rm=r3h2RM[r],ro=dark&&r==='straw'?.34:rm[0]
  gR.fillStyle='rgb(0,'+Math.round(ro*255)+','+Math.round(rm[1]*255)+')';gR.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)}
 const lw=Math.max(1,N/512)
 // ---- face (kit painted face + heavy brows, left-brow scar, scalp stubble, lotus tattoo behind the right ear)
 {const [x,y,w,h]=r3h2In('face',N)
  const F=K.faceTex({skin:P.skin,shade:K.shade(P.skin,-.32),blush:dark?P.skin:'#c27a5c',iris:P.iris,brow:P.beard,lid:'#120c0a',
   lip:dark?'#24120e':'#8e4a3c',lip2:dark?'#2c1610':'#a65c48',jaw:.8,stubble:.9,stubbleColor:P.beard,eyeGlow:dark?'#ff3b30':undefined,lod:lod==='hi'?'hi':'run'})
  gC.drawImage(F.map.image,x,y,w,h)
  if(!dark){gE.fillStyle='rgb(13,5,3)';gE.fillRect(x,y,w,h)}
  if(F.emissiveMap)gE.drawImage(F.emissiveMap.image,x,y,w,h)
  const fp=(fx,fy)=>{const js=fy<.52?.8+.2*Math.pow(fy/.52,1.3):1,x0=Math.max(-.49,Math.min(.49,fx/(js*.96))),y0=fy-.5
   const rr=Math.sqrt(Math.max(1e-4,.25-y0*y0)),z0=Math.sqrt(Math.max(1e-4,rr*rr-Math.min(rr*rr,x0*x0)))
   return [x+(.5+Math.atan2(x0,z0)/(Math.PI*2))*w,y+(1-fy)*h]}
  const poly=pts=>{gC.beginPath();pts.forEach((q,i)=>{const p=fp(q[0],q[1]);i?gC.lineTo(p[0],p[1]):gC.moveTo(p[0],p[1])});gC.closePath()}
  // shaven scalp: stubble tint above the hairline (lower at the back), speckled
  gC.globalAlpha=.42;gC.fillStyle=P.scalp;gC.fillRect(x,y,w,h*.25);gC.fillRect(x,y,w*.24,h*.52);gC.fillRect(x+w*.76,y,w*.24,h*.52)
  gC.globalAlpha=.2;gC.fillRect(x,y+h*.25,w,h*.05);gC.globalAlpha=1
  gC.fillStyle=K.shade(P.scalp,-.35)
  for(let i=0;i<w*h/90;i++){const u=rnd(),v=rnd()*.3;if(v>.25&&u>.24&&u<.76)continue;gC.globalAlpha=.25;gC.fillRect(x+u*w,y+v*h*1.7,lw,lw)}
  gC.globalAlpha=1
  // heavy straight brows
  gC.fillStyle=P.beard
  for(const s of [-1,1]){poly([[s*.05,.6],[s*.17,.622],[s*.34,.626],[s*.39,.607],[s*.33,.6],[s*.17,.594],[s*.06,.582]]);gC.fill()}
  // scar through the left brow (+X side of the face)
  const a1=fp(.2,.675),a2=fp(.255,.565)
  gC.strokeStyle=dark?'#4a2a22':'#e8bf98';gC.lineWidth=Math.max(1.2,h*.011);gC.lineCap='round'
  gC.beginPath();gC.moveTo(a1[0],a1[1]);gC.lineTo(a2[0],a2[1]);gC.stroke()
  gC.strokeStyle=K.shade(P.skin,-.4);gC.lineWidth=Math.max(.6,h*.004);gC.beginPath();gC.moveTo(a1[0]+lw,a1[1]);gC.lineTo(a2[0]+lw,a2[1]);gC.stroke()
  // lotus outline tattoo behind the right ear
  {const cx=x+.205*w,cy=y+.5*h,s=h*.05;gC.strokeStyle=P.tattoo;gC.lineWidth=Math.max(1,h*.007)
   for(const an of [-.75,0,.75]){gC.save();gC.translate(cx,cy+s*.4);gC.rotate(an);gC.beginPath();gC.moveTo(0,0);gC.quadraticCurveTo(s*.5,-s*.55,0,-s*1.1);gC.quadraticCurveTo(-s*.5,-s*.55,0,0);gC.stroke();gC.restore()}
   gC.beginPath();gC.moveTo(cx-s*.9,cy+s*.5);gC.quadraticCurveTo(cx,cy+s*.95,cx+s*.9,cy+s*.5);gC.stroke()}
 }
 // ---- straw (polar: u around the hat = 48 spokes, v along the slope = 9 rings), woven cells
 {const [x,y,w,h]=r3h2In('straw',N),sp=48,rg=9,cw=w/sp,rh=h/rg,base=P.straw
  {const q=r3h2Reg.straw;gC.fillStyle=base;gC.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)}
  const lite=dark?'rgba(120,110,120,':'rgba(255,236,190,',dk=dark?'rgba(0,0,0,':'rgba(70,36,10,'
  for(let j=0;j<rg;j++)for(let i=0;i<sp;i++){
   const cx=x+i*cw,cy=y+j*rh,odd=(i+j)&1
   for(let k=0;k<3;k++){const ty=cy+rh*k/3,v=rnd()*.22+(odd?.1:0)
    gC.fillStyle=lite+(dark?v*.25:v)+')';gC.fillRect(cx,ty+rh*.04,cw,rh/3-rh*.08)
    gC.fillStyle=dk+(dark?.25:.28)+')';gC.fillRect(cx,ty+rh/3-rh*.05,cw,Math.max(lw*.7,rh*.04))
    gH.fillStyle=grey(150+v*90);gH.fillRect(cx,ty+rh*.05,cw,rh/3-rh*.1)
    gH.fillStyle=grey(96);gH.fillRect(cx,ty+rh/3-rh*.05,cw,Math.max(1,rh*.05))}
   if(odd){gC.fillStyle=dk+'.1)';gC.fillRect(cx,cy,cw*.5,rh)}
  }
  for(let i=0;i<sp;i++){const sx=x+i*cw;gC.fillStyle=dk+'.5)';gC.fillRect(sx,y,Math.max(lw,cw*.14),h);gH.fillStyle=grey(200);gH.fillRect(sx,y,Math.max(1,cw*.14),h)}
  for(let j=0;j<=rg;j++){const sy=y+j*rh;gC.fillStyle=dk+'.55)';gC.fillRect(x,sy-lw,w,Math.max(lw*1.5,rh*.07));gH.fillStyle=grey(50);gH.fillRect(x,sy-1,w,Math.max(1.5,rh*.07))}
  gC.strokeStyle=dk+'.45)';gC.lineWidth=lw
  for(let i=0;i<26;i++){const sx=x+rnd()*w,sy=y+rnd()*h;gC.beginPath();gC.moveTo(sx,sy);gC.lineTo(sx+cw*(1+rnd()*2),sy+(rnd()-.5)*rh*.3);gC.stroke()}
 }
 // ---- kasaya: patchwork field (7 columns), stitched bands, maroon border with lotus petals
 {const [x,y,w,h]=r3h2In('kasaya',N),bw=w*.075,ix=x+bw,iy=y+bw,iw=w-2*bw,ih=h-2*bw,cols=7,ck=iw/cols,sb=Math.max(2*lw,w*.013)
  {const q=r3h2Reg.kasaya;gC.fillStyle=P.maroon;gC.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)}
  gC.fillStyle=P.kas;gC.fillRect(x,y,w,h)
  const splits=[[.62],[.36],[.3,.7],[.56],[.34],[.66],[.3,.68]]
  for(let c=0;c<cols;c++){const e=[0].concat(splits[c],[1])
   for(let r=0;r<e.length-1;r++){const px=ix+c*ck,py=iy+e[r]*ih,pw=ck,ph=(e[r+1]-e[r])*ih
    gC.fillStyle=K.shade(P.kas,(rnd()-.5)*.14);gC.fillRect(px,py,pw,ph)
    gC.fillStyle='rgba(0,0,0,.07)';for(let k=0;k<ph;k+=3*lw)gC.fillRect(px,py+k,pw,lw*.6)
    gH.fillStyle=grey(122+rnd()*14);gH.fillRect(px,py,pw,ph)
    if(r>0){gC.fillStyle=P.kasSt;gC.fillRect(px,py-sb/2,pw,sb);gH.fillStyle=grey(178);gH.fillRect(px,py-sb/2,pw,sb)
     gC.fillStyle=dark?'rgba(255,90,70,.55)':'rgba(255,236,170,.6)';for(let k=0;k<pw;k+=sb*2.2)gC.fillRect(px+k,py-sb*.2,sb*1.1,sb*.4)}}
   if(c>0){const px=ix+c*ck;gC.fillStyle=P.kasSt;gC.fillRect(px-sb/2,iy,sb,ih);gH.fillStyle=grey(180);gH.fillRect(px-sb/2,iy,sb,ih)
    gC.fillStyle=dark?'rgba(255,90,70,.55)':'rgba(255,236,170,.6)';for(let k=0;k<ih;k+=sb*2.2)gC.fillRect(px-sb*.2,iy+k,sb*.4,sb*1.1)}
  }
  gC.fillStyle=P.maroon;gC.fillRect(x,y,w,bw);gC.fillRect(x,y+h-bw,w,bw);gC.fillRect(x,y,bw,h);gC.fillRect(x+w-bw,y,bw,h)
  gH.fillStyle=grey(150);gH.fillRect(x,y,w,bw);gH.fillRect(x,y+h-bw,w,bw);gH.fillRect(x,y,bw,h);gH.fillRect(x+w-bw,y,bw,h)
  gC.strokeStyle=P.kasSt;gC.lineWidth=Math.max(lw,bw*.08);gC.strokeRect(x+bw*.12,y+bw*.12,w-bw*.24,h-bw*.24);gC.strokeRect(ix,iy,iw,ih)
  const petal=(cx,cy,s,an)=>{for(const g of [gC,gH]){g.save();g.translate(cx,cy);g.rotate(an);g.beginPath();g.moveTo(0,s*.45)
   g.quadraticCurveTo(s*.55,-s*.1,0,-s*.6);g.quadraticCurveTo(-s*.55,-s*.1,0,s*.45);g.fill();g.restore()}}
  gC.fillStyle=P.petal;gH.fillStyle=grey(215)
  const lot=(cx,cy,s,an)=>{petal(cx,cy,s,an);petal(cx+Math.cos(an)*s*.4,cy+Math.sin(an)*s*.4,s*.8,an+.7);petal(cx-Math.cos(an)*s*.4,cy-Math.sin(an)*s*.4,s*.8,an-.7)}
  for(let k=bw*1.2;k<w-bw;k+=bw*1.6){lot(x+k,y+bw*.55,bw*.62,0);lot(x+k,y+h-bw*.55,bw*.62,Math.PI)}
  for(let k=bw*1.2;k<h-bw;k+=bw*1.6){lot(x+bw*.55,y+k,bw*.62,-Math.PI/2);lot(x+w-bw*.55,y+k,bw*.62,Math.PI/2)}
 }
 // ---- tintable detail regions (white-ish: the vertex colour carries the palette)
 const fill=(r,v)=>{const [x,y,w,h]=r3h2In(r,N),q=r3h2Reg[r];gC.fillStyle=grey(v);gC.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N);return [x,y,w,h]}
 {const [x,y,w,h]=fill('cloth',236)   // plain weave + slubs
  for(let k=0;k<h;k+=2.5*lw){gC.fillStyle='rgba(0,0,0,'+(.02+rnd()*.03)+')';gC.fillRect(x,y+k,w,lw*.8);gH.fillStyle=grey(124);gH.fillRect(x,y+k,w,lw*.8)}
  for(let k=0;k<w;k+=2.5*lw){gC.fillStyle='rgba(0,0,0,.02)';gC.fillRect(x+k,y,lw*.8,h);gH.fillStyle=grey(131);gH.fillRect(x+k,y,lw*.8,h)}
  for(let i=0;i<60;i++){gC.fillStyle=rnd()<.5?'rgba(255,255,255,.06)':'rgba(0,0,0,.05)';gC.beginPath();gC.ellipse(x+rnd()*w,y+rnd()*h,w*.06*rnd()+2,h*.02+1,0,0,6.283);gC.fill()}}
 {const [x,y,w,h]=fill('wood',232)    // ironwood grain along v
  for(let i=0;i<w/(1.6*lw);i++){const sx=x+rnd()*w,a=.08+rnd()*.3;gC.strokeStyle='rgba(30,14,6,'+a+')';gH.strokeStyle=grey(128-a*200);gC.lineWidth=gH.lineWidth=lw*(.6+rnd()*1.6)
   for(const g of [gC,gH]){g.beginPath();g.moveTo(sx,y);for(let k=1;k<=8;k++)g.lineTo(sx+Math.sin(k*1.3+sx)*lw*1.5,y+k*h/8);g.stroke()}}}
 {const [x,y,w,h]=fill('metal',226)   // engraved tiger-stripe clouds (grooves)
  const st=(g,c,wd)=>{g.strokeStyle=c;g.lineWidth=wd;g.lineCap='round'}
  for(let i=0;i<16;i++){const cx=x+rnd()*w,cy=y+rnd()*h,R0=w*(.04+rnd()*.05)
   for(const [g,c] of [[gC,'rgba(60,40,20,.55)'],[gH,grey(40)],[gR,'rgb(0,150,200)'],[gE,dark?'#ff3b30':'#000']]){
    if(g===gE&&!dark)continue;st(g,c,Math.max(1.2*lw,w*.012));g.beginPath()
    for(let k=0;k<=24;k++){const a=k/24*Math.PI*3,r=R0*(1-k/30);const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;k?g.lineTo(px,py):g.moveTo(px,py)}g.stroke()}}
  for(let i=0;i<7;i++){const yy=y+rnd()*h
   for(const [g,c] of [[gC,'rgba(60,40,20,.5)'],[gH,grey(45)],[gR,'rgb(0,150,200)'],[gE,dark?'#ff3b30':'#000']]){
    if(g===gE&&!dark)continue;st(g,c,Math.max(1.2*lw,w*.014));g.beginPath();g.moveTo(x,yy)
    for(let k=1;k<=10;k++)g.lineTo(x+k*w/10,yy+Math.sin(k*1.7+i)*h*.05);g.stroke()}}}
 {const [x,y,w,h]=fill('skin',246);for(let i=0;i<40;i++){gC.fillStyle='rgba(150,60,40,.05)';gC.fillRect(x+rnd()*w,y+rnd()*h,w*.1,h*.1)}
  if(!dark){const q=r3h2Reg.skin;gE.fillStyle='rgb(13,5,3)';gE.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)}}
 fill('smooth',246);fill('plain',240)
 {const [x,y,w,h]=r3h2In('paper',N),q=r3h2Reg.paper;gC.fillStyle=P.paper;gC.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)
  gC.fillStyle=P.glyph;gC.fillRect(x+w*.1,y+h*.04,w*.8,h*.03)
  for(let k=0;k<6;k++){const gy=y+h*(.12+k*.14);gC.fillRect(x+w*.42,gy,w*.16,h*.09);gC.fillRect(x+w*.25,gy+h*.03,w*.5,h*.025);if(k&1)gC.fillRect(x+w*.3,gy+h*.07,w*.12,h*.04)}}
 {const [x,y,w,h]=fill('leather',214);for(let i=0;i<50;i++){gC.fillStyle=rnd()<.5?'rgba(255,255,255,.07)':'rgba(0,0,0,.08)';gC.fillRect(x+rnd()*w,y+rnd()*h,w*.12*rnd()+1,h*.12*rnd()+1)}
  gC.fillStyle='rgba(255,255,255,.35)';for(let k=0;k<w;k+=4*lw)gC.fillRect(x+k,y+h*.08,2*lw,lw)}
 {const [x,y,w,h]=fill('hair',120);for(let i=0;i<w/lw*.8;i++){const sx=x+rnd()*w,a=.15+rnd()*.6;gC.fillStyle='rgba(255,255,255,'+a+')';gC.fillRect(sx,y+rnd()*h*.3,lw*.8,h*(.4+rnd()*.6))
  gH.fillStyle=grey(128+a*100);gH.fillRect(sx,y,lw,h)}}
 {const q=r3h2Reg.mark;gC.fillStyle=dark?'#ff3b30':'#ffffff';gC.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N);if(dark){gE.fillStyle='#ff3b30';gE.fillRect(q[0]*N,q[1]*N,q[2]*N,q[3]*N)}}
 // height -> normal
 const img=gH.getImageData(0,0,N,N).data,hf=new Float32Array(N*N)
 for(let i=0;i<N*N;i++)hf[i]=img[i*4]/255
 const tex=(cv,srgb)=>{const t=K.canvasTex(cv,srgb);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t}
 A={N,map:tex(cC,true),nm:tex(K.normalFromHeight(hf,N,1.5),false),rm:tex(cR,false),em:tex(cE,true)}
 r3h2Cache.set(key,A)
 return A
}

// ---------------------------------------------------------------------------------------------------------------
// geometry helpers (build time only)
const r3h2TK=[[30,6.8,5.3,0],[34,7.2,5.7,.2],[38,7.4,6.2,.6],[41,7.2,6.6,1.1],[44,6.7,6.7,1.4],[47,7.3,6.2,1.1],[50,8.2,5.6,.7],
 [53,8.9,5.2,.4],[55.5,9.0,4.8,.1],[57.3,8.0,4.3,-.2],[58.6,5.4,3.5,-.3],[59.8,3.1,2.9,-.1],[61.5,2.8,2.7,0]]
const r3h2TO=[0,0,0]
function r3h2Tor(y){const T=r3h2TK,o=r3h2TO;let i=0;while(i<T.length-2&&y>T[i+1][0])i++
 const a=T[i],b=T[i+1];let t=(y-a[0])/(b[0]-a[0]);t=t<0?0:t>1?1:t;t=t*t*(3-2*t)
 o[0]=a[1]+(b[1]-a[1])*t;o[1]=a[2]+(b[2]-a[2])*t;o[2]=a[3]+(b[3]-a[3])*t;return o}
function r3h2Surf(a,y,off,out){const o=r3h2Tor(y),s=Math.sin(a),c=Math.cos(a)
 let nx=s/o[0],nz=c/o[1];const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l
 out[0]=s*o[0]+nx*off;out[1]=y;out[2]=c*o[1]+o[2]+nz*off;return out}
function r3h2Grid(nu,nv,fn){
 const n=(nu+1)*(nv+1),pos=new Float32Array(n*3),uv=new Float32Array(n*2),idx=[],o=[0,0,0]
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const k=j*(nu+1)+i;fn(i/nu,j/nv,o);pos[k*3]=o[0];pos[k*3+1]=o[1];pos[k*3+2]=o[2];uv[k*2]=i/nu;uv[k*2+1]=j/nv
  if(i<nu&&j<nv){const c=k+nu+1;idx.push(k,k+1,c+1,k,c+1,c)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();return g
}
let r3h2BK=1
function r3h2Blob(w,h,d,e,ws,hs){ // superellipsoid (e<1 boxier), smooth normals
 const g=new THREE.SphereGeometry(1,Math.max(5,Math.round((ws||10)*r3h2BK)),Math.max(4,Math.round((hs||8)*r3h2BK))),p=g.attributes.position
 for(let i=0;i<p.count;i++){const f=v=>Math.sign(v)*Math.pow(Math.abs(v),e);p.setXYZ(i,f(p.getX(i))*w/2,f(p.getY(i))*h/2,f(p.getZ(i))*d/2)}
 g.computeVertexNormals();return g
}
function r3h2Ring(r,tube,rs,ts,arc){const g=new THREE.TorusGeometry(r,tube,rs||6,ts||16,arc||Math.PI*2);g.rotateX(Math.PI/2);return g}

const r3h2Kid={hips:'spine',spine:'chest',chest:'neck',neck:'head',clavL:'armL',armL:'foreL',foreL:'handL',clavR:'armR',armR:'foreR',
 foreR:'handR',thighL:'shinL',shinL:'footL',thighR:'shinR',shinR:'footR'}

// ---------------------------------------------------------------------------------------------------------------
function r3h2Model(opts){
 opts=opts||{}
 const K=r3Art.kit,lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',dark=!!opts.dark,P=dark?r3h2Pal.dark:r3h2Pal.hero
 const hi=lod==='hi',lo=lod==='lo',seg=n=>K.seg(n,lod)
 // lathe facing outward whatever the profile order (LatheGeometry faces inward for top-to-bottom profiles)
 const lat=(pr,n,o)=>K.lathe(pr[0][1]>pr[pr.length-1][1]?pr.slice().reverse():pr,n,o)
 r3h2BK=hi?1:lo?.55:.75
 const S=K.set({rim:P.rim,lod,rimStrength:dark?1.1:undefined})
 const R=K.rig({height:70,heads:7.5,shoulders:1.17,hips:1.1})
 const j=R.j,root=R.root
 root.name='r3h2ShenWu'
 // ---- extra bones (rest rotations identity) ----
 const Ls=hi?104:lo?108:112,L2=Ls/2,rS=hi?1.25:lo?1.6:1.7,hs=1.15
 const bone=(name,par,x,y,z)=>{const b=new THREE.Bone();b.name=name;b.position.set(x,y,z);par.add(b);return b}
 const xb={}
 xb.staff=bone('staff',root,-14,L2+1,7)
 for(let i=0;i<3;i++){const a=i/3*Math.PI*2+.4;xb['ring'+i]=bone('ring'+i,xb.staff,Math.cos(a)*(rS*1.5+.4),L2-15,Math.sin(a)*(rS*1.5+.4))}
 xb.hat=bone('hat',j.head,0,7.6,-.3)
 const Rh=hi?15:lo?16:16.5,nStrip=hi?3:lo?1:2
 for(let i=0;i<nStrip;i++){const a=Math.PI+(nStrip===1?0:(i/(nStrip-1)-.5)*.7)
  xb['stripA'+i]=bone('stripA'+i,xb.hat,Math.sin(a)*(Rh-.7),-1.3,Math.cos(a)*(Rh-.7));xb['stripB'+i]=bone('stripB'+i,xb['stripA'+i],0,-2.6,0)}
 xb.gourd=bone('gourd',j.hips,-8.9,3.0,2.6)
 // mala path (bandolier: left shoulder -> right hip), shared by beads and tassel
 const malaAt=(a,off,out)=>{const y=49.8+8.2*Math.sin(a)+Math.max(0,Math.sin(a)-.55)*2.2;return r3h2Surf(a,y,off,out)}
 const tp=malaAt(-Math.PI/2,2.2,[0,0,0])
 xb.tassel=bone('tassel',j.hips,tp[0],tp[1]-36.4-1.4,tp[2])
 const tip=new THREE.Object3D();tip.position.set(0,L2+4,0);xb.staff.add(tip)
 const bones=R.bones.concat(Object.values(xb))
 const bi={};bones.forEach((b,i)=>{bi[b.name]=i})
 root.updateMatrixWorld(true)
 R.skeleton=new THREE.Skeleton(bones)
 // ---- part collector ----
 const parts=[],M4=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),V=new THREE.Vector3(),Sc=new THREE.Vector3()
 // place: bone-local TRS -> root rest space
 const place=(g,b,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
  E.set(rx,ry,rz);Q.setFromEuler(E);V.set(x,y,z);Sc.set(sx,sy,sz);M4.compose(V,Q,Sc);g.applyMatrix4(M4)
  if(b){const bb=typeof b==='string'?(j[b]||xb[b]):b;g.applyMatrix4(bb.matrixWorld)}
  return g}
 const add=(g,reg,col,b,soft)=>{if(!g.attributes.normal)g.computeVertexNormals();parts.push({g,reg,col,b,soft,tag:window.r3h2Dbg?new Error().stack.split('\n').slice(2,4).map(l=>l.replace(/.*r3hero2.js:/,'').split(':')[0]).join('>'):''});return g}
 const rig=(g,reg,col,b,x,y,z,rx,ry,rz,sx,sy,sz)=>add(place(g,b,x,y,z,rx,ry,rz,sx,sy,sz),reg,col,b)
 const C3=new THREE.Color(),C4=new THREE.Color()
 const mixc=(a,b,t,out)=>{out.set(a);C4.set(b);return out.lerp(C4,Math.max(0,Math.min(1,t)))}

 // ================= BODY =================
 // torso (skin; bare right shoulder + chest show above the robe line)
 const kTop=a=>Math.min(59.4,58.6+(8.2*Math.sin(a)-7)*.84)
 add(r3h2Grid(seg(18),seg(9),(u,v,o)=>r3h2Surf(u*Math.PI*2-Math.PI,42+v*19.5,0,o)),'skin',P.skin,null,{bones:['hips','spine','chest','neck'],pw:3})
 rig(r3h2Blob(9,6.4,3,.8,12,8),'skin',P.skin,'chest',-4.3,4.6,3.6,.1,-.25,.05)      // right pec
 rig(r3h2Blob(5,3,2.4,.9,8,6),'skin',P.skin,'chest',-6.2,9.2,-.4,0,0,-.35)          // right trapezius/shoulder
 // neck + head + ears + beard
 rig(lat([[3.2,-1.5],[2.9,1],[2.75,3],[2.6,5]],seg(12)),'skin',P.skin,'neck',0,0,.1,-.14)
 const hw=7.6,hh=9.3,hd=8.4
 const headG=K.head({w:hw,h:hh,d:hd,jaw:.8,chin:1.15,cheek:1.25,brow:1.5,nose:1.15,square:2.6,seg:hi?seg(28):lo?14:22})
 // beard shell from the head surface (jaw line + sideburns + chin + thin moustache), pushed out along the normals
 {const p=headG.attributes.position,nr=headG.attributes.normal,ix=headG.index,keep=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){const xn=p.getX(i)/hw,fy=p.getY(i)/hh,zn=p.getZ(i)/hd,ax=Math.abs(xn)
   const jaw=zn>-.12&&fy<.3&&!(ax<.15&&fy>.18),side=zn>-.08&&fy<.46&&ax>.35,mou=fy>.25&&fy<.31&&ax<.2&&zn>.3
   keep[i]=jaw||side||mou?1:0}
  const pos=[],uvs=[],id=[],map=new Int32Array(p.count).fill(-1)
  for(let t=0;t<ix.count;t+=3){const a=ix.getX(t),b=ix.getX(t+1),c=ix.getX(t+2);if(!(keep[a]&&keep[b]&&keep[c]))continue
   for(const v of [a,b,c]){if(map[v]<0){map[v]=pos.length/3;const pu=.32;pos.push(p.getX(v)+nr.getX(v)*pu,p.getY(v)+nr.getY(v)*pu,p.getZ(v)+nr.getZ(v)*pu);uvs.push(p.getX(v)/hw+.5,p.getY(v)/hh)}id.push(map[v])}}
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));bg.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));bg.setIndex(id);bg.computeVertexNormals()
  rig(bg,'hair',P.beard,'head',0,-1.0,.2)
  rig(lat([[0,-2.6],[.7,-1.6],[1.05,0],[.9,.6]],seg(8)),'hair',P.beard,'head',0,-.5,.2+hd*.45,-.35)  // chin tuft
 }
 rig(headG,'face','#ffffff','head',0,-1.0,.2)
 for(const s of [-1,1]){rig(r3h2Blob(1.0,3.1,2.1,.8,8,8),'skin',P.skin,'head',s*3.85,3.3,-.1,0,s*-.3,s*.08)
  rig(r3h2Blob(.7,1.2,1.0,.9,6,6),'skin',P.skin,'head',s*3.95,1.9,.2)}       // big ears + long lobes
 if(dark){const eg=headG.userData;const em=S.mat('glow',{color:'#ff3b30',emissive:'#ff3b30',glow:2})
  const eb=eg.eyes.map(e=>{const s=new THREE.SphereGeometry(.42,8,6);s.translate(e[0],e[1]-1.0,e[2]+.45);return s})
  const m=new THREE.Mesh(K.merge(eb,{dispose:true}),em);m.userData.noInk=true;j.head.add(m)}

 // robe (saffron), hemp collar, kasaya band (left shoulder -> under the right arm)
 const fold=(x,y,z,c)=>{const a=Math.atan2(x,z),k=.5+.5*Math.sin(a*7+y*.25);mixc(P.robe,P.robeSh,k*.55,c);if(y<20)c.lerp(C4.set(P.dust),Math.min(1,(20-y)/6)*.85);return c}
 const torsoSoft={bones:['hips','spine','chest','neck'],pw:3}
 add(r3h2Grid(seg(30),seg(10),(u,v,o)=>{const a=u*Math.PI*2-Math.PI,top=kTop(a)+1.0;return r3h2Surf(a,33+v*(top-33),.38,o)}),'cloth',fold,null,torsoSoft)
 add(r3h2Grid(seg(30),2,(u,v,o)=>{const a=u*Math.PI*2-Math.PI,top=kTop(a);return r3h2Surf(a,top+.4+v*1.7,.26,o)}),'cloth',P.inner,null,torsoSoft)
 add(r3h2Grid(seg(34),seg(7),(u,v,o)=>{const a=u*Math.PI*2-Math.PI,top=kTop(a);return r3h2Surf(a,top-14+v*14.2,.85+.25*v,o)}),'kasaya','#ffffff',null,torsoSoft)
 // left shoulder cap of the kasaya
 {const g=new THREE.SphereGeometry(5.3,seg(14),seg(9),0,Math.PI*2,0,Math.PI*.56);g.scale(1.02,.82,1.08)
  add(place(g,'armL',.2,-.4,0,0,0,.12),'kasaya','#ffffff',null,{bones:['chest','armL'],pw:2})}
 // fastening: bronze ring + lotus hook at the left chest
 {const o=r3h2Surf(.62,53.2,1.4,[0,0,0])
  add(place(r3h2Ring(1.7,.38,6,seg(14)),null,o[0],o[1],o[2],Math.PI/2-.15,.62,0),'metal',P.bronze,'chest')
  add(place(lat([[0,1.4],[.7,.9],[.9,0],[.5,-.7],[0,-.9]],seg(8)),null,o[0]-.4,o[1]-2.2,o[2]+.5,.3,0,0),'metal',P.gold,'chest')}
 // skirt of the robe (skinned to the legs), frayed dusty hem
 {const sk=K.skirt({rTop:7.7,rBot:13.6,h:26,segs:seg(32),rows:seg(11),folds:9,depth:.8,open:0,jag:.05,jagN:7,sz:.86,bell:1.15})
  sk.translate(0,40,.7);add(sk,'cloth',fold,null,{bones:['hips','thighL','shinL','thighR','shinR'],pw:3})}
 // trousers, shin wraps (criss-cross), socks + straw sandals
 for(const s of ['L','R']){const sg=s==='L'?1:-1
  rig(lat([[4.4,1.5],[4.6,-3],[4.3,-9],[3.7,-14],[3.3,-16.2]],seg(12)),'cloth',P.trou,'thigh'+s)
  const wrapC=(x,y,z,c)=>{const b=j['shin'+s].matrixWorld.elements,a=Math.atan2(x-b[12],z-b[14]),ly=y
   const k=Math.abs(Math.sin(a*1.5+ly*.75)),k2=Math.abs(Math.sin(a*1.5-ly*.75));if(ly>14.5)return c.set(P.trou)
   mixc(P.wrap,K.shade(P.wrap,-.45),(k<.22||k2<.22)?.9:0,c);return c}
  rig(lat([[3.4,.6],[3.35,-3],[3.1,-6.5],[2.7,-10.5],[2.35,-13.6],[2.45,-15]],seg(12),{sz:1.05}),'cloth',wrapC,'shin'+s)
  if(!lo)rig(r3h2Blob(3.0,2.6,2.9,.7,8,6),'cloth',P.trou,'shin'+s,0,-4,-1.3)   // calf mass at the back
  rig(r3h2Blob(3.9,2.7,8.6,.55,10,8),'cloth',P.sock,'foot'+s,0,-1.75,2.2)
  rig(r3h2Blob(4.3,.9,9.8,.35,10,6),'straw',P.sandal,'foot'+s,0,-2.75,2.4)
  if(!lo){rig(new THREE.BoxGeometry(4.3,.5,.7),'cloth',P.rope,'foot'+s,0,-1.2,4.4,-.3);rig(new THREE.BoxGeometry(4.2,.5,.7),'cloth',P.rope,'foot'+s,0,-1.0,1.2,.2)}
  if(hi)for(const d of [1,-1]){const pts=[];for(let k=0;k<=12;k++){const yy=-4-k*.85,a=k*.9*d;pts.push([Math.sin(a)*(3.1-k*.05),yy,Math.cos(a)*(3.2-k*.05)])}
   rig(K.tube(pts,.2,{sides:4,segs:40}),'cloth',K.shade(P.wrap,-.2),'shin'+s)}
 }
 // RIGHT arm: bare, muscled; bronze arm ring; maroon forearm wraps; knuckle wraps
 rig(lat([[3.0,1.6],[3.45,-1.2],[3.3,-4.2],[3.05,-7.4],[2.7,-10.8],[2.45,-13.3]],seg(14)),'skin',P.skin,'armR')
 rig(r3h2Blob(4.3,5.2,4.4,.85,12,10),'skin',P.skin,'armR',-.3,-.6,0)                    // deltoid cap
 if(!lo){rig(r3h2Blob(2.6,5.4,2.2,.85,10,8),'skin',P.skin,'armR',.1,-7.2,1.5)            // biceps
  rig(r3h2Blob(2.5,5.6,2.1,.85,10,8),'skin',P.skin,'armR',.1,-6.0,-1.6)}                  // triceps
 rig(r3h2Ring(3.35,.6,6,seg(18)),'metal',P.bronze,'armR',0,-4.0,.1)
 if(!lo)rig(r3h2Ring(3.4,.28,4,seg(18)),'metal',P.gold,'armR',0,-3.1,.1)
 rig(lat([[2.6,1.2],[2.9,0],[2.85,-1.6]],seg(12)),'skin',P.skin,'foreR')
 {const wc=(x,y,z,c)=>{const b=j.foreR.matrixWorld.elements,a=Math.atan2(x-b[12],z-b[14]);mixc(P.armWrap,K.shade(P.armWrap,-.45),Math.abs(Math.sin(a*.5+y*.7))<.18?.85:0,c);return c}
  rig(lat([[2.95,-1.2],[2.95,-3.5],[2.6,-7.2],[2.2,-10.0],[2.15,-11.2]],seg(12)),'cloth',wc,'foreR')
  if(hi){const pts=[];for(let k=0;k<=30;k++){const a=k*.75,yy=-1.4-k*.32;pts.push([Math.sin(a)*(2.95-k*.026),yy,Math.cos(a)*(2.95-k*.026)])}rig(K.tube(pts,.22,{sides:4,segs:90}),'cloth',K.shade(P.armWrap,.12),'foreR')}}
 // hands (huge): palm, curled finger block around the staff (right) / relaxed (left), thumb
 const hand=(s)=>{const sg=s==='R'?1:-1,b='hand'+s
  rig(r3h2Blob(1.7*hs,4.1*hs,3.3*hs,.6,10,8),'skin',P.skin,b,0,-2.2*hs,0)
  if(s==='R'){const fg=new THREE.TorusGeometry(1.25*hs,.82*hs,7,seg(9),Math.PI*1.15);fg.rotateZ(Math.PI*.98);fg.scale(1,1,1.9)
   rig(fg,'skin',P.skin,b,.95*hs,-4.75*hs,0)
   rig(r3h2Blob(1.9*hs,1.3*hs,3.5*hs,.5,8,6),'cloth',P.armWrap,b,0,-3.5*hs,0)}
  else{rig(r3h2Blob(1.3*hs,4.4*hs,3.0*hs,.6,8,8),'skin',P.skin,b,-.35*hs,-5.8*hs,0,0,0,-.42)
   if(hi){for(let i=0;i<12;i++){const a=i/12*Math.PI*2;rig(new THREE.SphereGeometry(.5,6,5),'smooth',P.bead,'foreL',Math.cos(a)*2.25,-10.1,Math.sin(a)*2.25)}}}
  rig(K.tube([[.2*sg*0,-1.3*hs,1.3*hs],[.55*sg,-2.9*hs,1.95*hs],[1.5*sg,-4.0*hs,1.55*hs]],.62*hs,{sides:6,segs:8}),'skin',P.skin,b)
 }
 hand('R');hand('L')
 rig(lat([[2.4,-8.5],[2.3,-11.2]],seg(10)),'skin',P.skin,'foreL')
 // LEFT arm: the wide saffron sleeve (bell to the wrist), inner face darker
 {const pr=[[4.5,-1.6],[4.4,-6],[4.3,-11],[4.6,-14.5],[5.2,-18],[5.7,-21.2],[5.9,-22.6]]
  const sl=lat(pr,seg(16),{sz:.86});place(sl,'armL');add(sl,'cloth',fold,null,{bones:['armL','foreL'],pw:3})
  const inn=K.lathe(pr.map(q=>[q[0]-.35,q[1]]),seg(16),{sz:.86});place(inn,'armL');add(inn,'cloth',P.robeSh,null,{bones:['armL','foreL'],pw:3})}
 // waist: rope belt of 3 twisted hemp cords, front knot + hanging ends
 {const o=r3h2Tor(40),rx=o[0]+1.55,rz=o[1]+1.55,cz=o[2],tw=hi?18:lo?0:7,np=hi?110:36
  if(lo)rig(K.tube(Array.from({length:16},(_,k)=>{const a=k/16*Math.PI*2;return [Math.sin(a)*rx,40,Math.cos(a)*rz+cz]}),.9,{closed:true,sides:4,segs:24}),'cloth',P.rope,null)
  else for(let c=0;c<3;c++){const pts=[];for(let k=0;k<np;k++){const a=k/np*Math.PI*2,ph=a*tw+c*Math.PI*2/3,nx=Math.sin(a),nz=Math.cos(a)
    pts.push([nx*(rx+Math.cos(ph)*.5),40+Math.sin(ph)*.5,nz*(rz+Math.cos(ph)*.5)+cz])}
   add(K.tube(pts,.5,{closed:true,sides:hi?5:3,segs:np*(hi?2:1)}),'cloth',K.shade(P.rope,(c-1)*.08),null,{bones:['hips','spine'],pw:2})}
  const kx=-1.8,kz=rz+cz+.3
  rig(r3h2Blob(2.4,2.0,1.6,.8,8,6),'cloth',P.rope,null,kx,40,kz)
  for(const d of [-1,1])rig(K.tube([[kx+d*.4,39.4,kz],[kx+d*1.2,35,kz+.6],[kx+d*1.5,30,kz+.3]],.42,{sides:5,segs:10}),'cloth',P.rope,'hips',0,-36.4)
 }
 // gourd (lacquered, bronze cap, red cord net) on the right hip; sutra tube (leather) on the left hip
 {const gp=[[0,-14.6],[1.9,-14.1],[2.65,-12.3],[2.55,-10.2],[1.7,-8.8],[1.12,-8.2],[1.55,-7.4],[1.95,-6.1],[1.6,-4.8],[.92,-4.1],[.82,-3.4]]
  rig(lat(gp,seg(14)),'smooth',P.gourd,'gourd')
  rig(lat([[.95,-3.6],[1.12,-2.9],[.62,-2.3],[0,-2.1]],seg(10)),'metal',P.bronze,'gourd')
  rig(K.tube([[0,0,0],[.3,-1.1,.2],[0,-2.2,0]],.22,{sides:4,segs:6}),'cloth',P.net,'gourd')
  if(hi){for(let i=0;i<6;i++){const a=i/6*Math.PI*2,pts=[];for(let k=0;k<=8;k++){const yy=-8.6-k*.7,r=Math.max(.4,2.66*Math.sin(Math.min(1,(k+1)/9)*Math.PI*.9))+.08;pts.push([Math.cos(a)*r,yy,Math.sin(a)*r])}
    rig(K.tube(pts,.1,{sides:3,segs:16}),'cloth',P.net,'gourd')}
   rig(r3h2Ring(2.6,.1,3,20),'cloth',P.net,'gourd',0,-11.2,0)}}
 {
  rig(lat([[1.25,-4.6],[1.3,0],[1.25,4.6]],seg(10)),'leather',P.leather,'hips',8.6,1.0,2.4,.15,0,.32)
  for(const d of [-1,1])rig(lat([[1.4,-.7],[1.45,0],[1.4,.5],[.8,.9],[0,1.0]].map(q=>[q[0],q[1]*d]),seg(10)),'metal',P.bronze,'hips',8.6-Math.sin(.32)*4.9*d,1.0+Math.cos(.32)*4.9*d,2.4+.15*4.9*d,.15,0,.32)}
 // mala bandolier (left shoulder -> right hip): sandalwood beads, 3 gold markers, guru bead + maroon tassel
 {const nb=hi?27:lo?12:18,o=[0,0,0],br=hi?1.15:1.3,mk=new Set([0,Math.round(nb/3),Math.round(nb*2/3)])
  for(let i=0;i<nb;i++){const a=-Math.PI/2-.12+(i+.5)/nb*(Math.PI+.7);malaAt(a,2.1,o)
   add(place(new THREE.SphereGeometry(br,hi?10:lo?5:6,hi?8:4),null,o[0],o[1],o[2]),mk.has(i)?'mark':'smooth',mk.has(i)?P.gold:P.bead,null,{bones:['spine','chest','hips'],pw:3})}
  rig(new THREE.SphereGeometry(br*1.4,hi?10:8,hi?8:6),'mark',P.gold,'tassel',0,0,0)
  rig(lat([[.5,-1.2],[.9,-2.2],[1.1,-4.6],[.9,-6.2],[.2,-6.6]],seg(8)),'hair',P.net,'tassel',0,0,0)}
 // ================= HAT (douli) =================
 {const prof=[[0,8.0],[.9,7.95],[2.2,7.6],[Rh*.5,4.9],[Rh*.85,2.4],[Rh,1.5]].map(q=>[q[0],q[1]-2.9])
  const p0=dark?1.05:0,pl=dark?Math.PI*2-.7:Math.PI*2,hs2=seg(48)
  const top=lat(prof,hs2,{phi0:p0,phiLen:pl});rig(top,'straw','#ffffff','hat')
  const und=K.lathe(prof.map(q=>[q[0],q[1]-.55]),hs2,{phi0:p0,phiLen:pl});rig(und,'plain',P.hatUnder,'hat')
  const rimPts=[];const nr=hi?64:40;for(let k=0;k<=nr;k++){const a=p0+k/nr*pl;rimPts.push([Math.sin(a)*Rh,-1.4-.25,Math.cos(a)*Rh])}
  if(!dark)rimPts.pop()
  rig(K.tube(rimPts,.6,{sides:hi?5:4,segs:Math.round(nr*(hi?2:1.25)),closed:!dark}),'cloth',P.hatRim,'hat')
  rig(lat([[0,-.4],[3.7,-.2],[4.05,.6],[4.05,2.2],[3.4,3.1]],seg(16)),'plain',P.hatUnder,'hat',0,0,0)  // headband ring
  rig(lat([[1.6,0],[1.5,.6],[1.0,1.1],[.6,1.5],[.75,2.3],[.5,3.0],[0,3.3]],seg(10)),'metal',P.bronze,'hat',0,4.95,0)  // finial
  if(hi)for(let i=0;i<6;i++){const a=i/6*Math.PI*2;rig(r3h2Blob(.5,1.3,.9,.9,6,5),'metal',P.gold,'hat',Math.sin(a)*.55,7.2,Math.cos(a)*.55,Math.cos(a)*.5,0,-Math.sin(a)*.5)}
  if(hi)rig(K.tube([[-4.1,-.2,.4],[-4.0,-3.6,1.4],[-2.6,-6.6,3.6],[0,-7.5,4.4],[2.6,-6.6,3.6],[4.0,-3.6,1.4],[4.1,-.2,.4]],.17,{sides:4,segs:30}),'cloth',P.armWrap,'hat')
  // prayer strips tucked under the rim binding at the back (2 bones each)
  const sw=hi?.8:1.4,sl=hi?2.4:2.8
  for(let i=0;i<nStrip;i++){const a=Math.PI+(nStrip===1?0:(i/(nStrip-1)-.5)*.7)
   for(const [bn,y0] of [['stripA'+i,0],['stripB'+i,-2.6]]){const g=new THREE.PlaneGeometry(sw,sl+.2,1,2);g.translate(0,-sl/2,0)
    const uv=g.attributes.uv;for(let k=0;k<uv.count;k++)uv.setY(k,y0===0?.5+uv.getY(k)*.5:uv.getY(k)*.5)
    const d=new THREE.PlaneGeometry(sw,sl+.2,1,2);d.translate(0,-sl/2,0);d.rotateY(Math.PI);d.attributes.uv.array.set(g.attributes.uv.array)
    for(const q of [g,d]){q.rotateY(a);rig(q,'paper','#ffffff',bn)}}}
 }
 // ================= STAFF "Dawn Bell" =================
 const capL=13
 {const sh=Ls/2-capL
  rig(lat([[rS*.95,-sh-.5],[rS,-sh+3],[rS*1.04,0],[rS,sh-3],[rS*.95,sh+.5]],seg(10)),'wood',P.wood,'staff')
  // grip: 30 long, maroon cord binding (ridged) + two bronze collars
  const gp=[];const ng=hi?36:lo?8:22;for(let k=0;k<=ng;k++)gp.push([rS+.22+(k&1?.14:0),-15+k*30/ng]);rig(lat(gp,seg(10)),'cloth',P.armWrap,'staff')
  for(const d of [-1,1])rig(lat([[rS+.3,-.9],[rS+.62,-.5],[rS+.62,.5],[rS+.3,.9]],seg(12)),'metal',P.bronze,'staff',0,d*15.9,0)
  // gilded caps cast with tiger-stripe clouds
  const cp=[[1.08,0],[1.45,.6],[1.32,1.6],[1.24,3],[1.52,4.0],[1.3,5.0],[1.24,8.6],[1.58,10.0],[1.68,11.2],[1.32,12.4],[.85,13]].map(q=>[q[0]*rS,q[1]])
  for(const d of [-1,1]){const c=lat(cp,seg(12));if(d<0)c.rotateX(Math.PI);rig(c,'metal',P.gold,'staff',0,d*sh,0)}
  // rings below the top cap (one bone each) on a small loop
  rig(r3h2Ring(rS*1.5+.4,.32,5,seg(10)),'metal',P.bronze,'staff',0,L2-14.6,0)
  for(let i=0;i<3;i++){const g=new THREE.TorusGeometry(2.4,hi?.3:.42,5,seg(14));g.rotateY(i/3*Math.PI*2+.4+Math.PI/2);rig(g,'metal',P.gold,'ring'+i,0,-2.3,0)}
 }
 if(lo){const pz=-6.3;for(const sd of [1,-1]){const g=r3h2Grid(3,4,(u,v,o)=>{o[0]=sd*(u-.5)*17.5*(1+(1-v)*.25);o[1]=52.2-(1-v)*37.5;o[2]=pz-(1-v)*6.2-(sd<0?.05:0);return o})
  add(g,'kasaya','#ffffff',null,{bones:['chest','spine','hips','thighL','thighR'],pw:3})}}
 // ================= MERGE: one skinned mesh =================
 const A=r3h2Atlas(K,lod,dark,P)
 const mo={color:'#ffffff',vc:true,map:A.map,roughnessMap:A.rm,metalnessMap:A.rm,emissiveMap:A.em,emissive:'#ffffff',glow:1,rough:1,metal:1,env:.65,lod}
 if(!lo)mo.normalMap=A.nm
 const mat=S.mat('basic',mo);mat.normalScale.set(hi?1:.5,hi?1:.5)
 const segs={}
 const segOf=nm=>{if(segs[nm])return segs[nm];const a=new THREE.Vector3(),b=new THREE.Vector3();j[nm].getWorldPosition(a);const k=r3h2Kid[nm]
  if(k)j[k].getWorldPosition(b);else if(nm==='head')b.copy(a).y+=9.3;else if(nm.startsWith('hand'))b.copy(a).y-=7;else b.copy(a).y-=4
  return segs[nm]={a,b,i:bi[nm]}}
 if(window.r3h2Dbg){const m={};for(const q of parts){const t=q.tag;m[t]=(m[t]||0)+(q.g.index?q.g.index.count:q.g.attributes.position.count)/3}window.r3h2Dbg[lod]=Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,14)}
 let nv=0,ni=0;for(const q of parts){nv+=q.g.attributes.position.count;ni+=q.g.index?q.g.index.count:q.g.attributes.position.count}
 const Pp=new Float32Array(nv*3),Nn=new Float32Array(nv*3),Uv=new Float32Array(nv*2),Co=new Float32Array(nv*3),SI=new Uint16Array(nv*4),SW=new Float32Array(nv*4)
 const Ix=nv>65535?new Uint32Array(ni):new Uint16Array(ni)
 let vo=0,io=0
 const ab=new THREE.Vector3(),pt=new THREE.Vector3(),vv=new THREE.Vector3(),wts=new Float32Array(8)
 for(const q of parts){
  const g=q.g,pa=g.attributes.position,na=g.attributes.normal,ua=g.attributes.uv,n=pa.count,rg=r3h2In(q.reg,A.N)
  const u0=rg[0]/A.N,v0=rg[1]/A.N,uw=rg[2]/A.N,vh=rg[3]/A.N
  const constC=typeof q.col==='function'?null:C3.set(q.col||'#ffffff').clone()
  const sl=q.soft?q.soft.bones.map(segOf):null,rb=q.soft?0:bi[typeof q.b==='string'?q.b:'hips']
  for(let i=0;i<n;i++){const o=vo+i,x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i)
   Pp[o*3]=x;Pp[o*3+1]=y;Pp[o*3+2]=z;Nn[o*3]=na.getX(i);Nn[o*3+1]=na.getY(i);Nn[o*3+2]=na.getZ(i)
   let u=ua?ua.getX(i):.5,v=ua?ua.getY(i):.5;u=u<0?0:u>1?1:u;v=v<0?0:v>1?1:v
   Uv[o*2]=u0+u*uw;Uv[o*2+1]=1-(v0+(1-v)*vh)
   const c=constC||q.col(x,y,z,C3);Co[o*3]=c.r;Co[o*3+1]=c.g;Co[o*3+2]=c.b
   if(!sl){SI[o*4]=rb;SW[o*4]=1;continue}
   vv.set(x,y,z)
   for(let s=0;s<sl.length;s++){const Sg=sl[s];ab.subVectors(Sg.b,Sg.a);const ll=ab.lengthSq();let t=ll>0?pt.subVectors(vv,Sg.a).dot(ab)/ll:0;t=t<0?0:t>1?1:t
    pt.copy(Sg.a).addScaledVector(ab,t);const dx=x-pt.x,dy=(y-pt.y)*.6,dz=z-pt.z;wts[s]=1/Math.pow(Math.sqrt(dx*dx+dy*dy+dz*dz)+1.4,q.soft.pw)}
   let tot=0
   for(let k=0;k<4;k++){let best=-1,bw=0;for(let s=0;s<sl.length;s++)if(wts[s]>bw){bw=wts[s];best=s}
    if(best<0)break;SI[o*4+k]=sl[best].i;SW[o*4+k]=bw;tot+=bw;wts[best]=0}
   for(let k=0;k<4;k++)SW[o*4+k]/=tot||1
  }
  if(g.index)for(let i=0;i<g.index.count;i++)Ix[io+i]=g.index.getX(i)+vo;else for(let i=0;i<n;i++)Ix[io+i]=vo+i
  io+=g.index?g.index.count:n;vo+=n;g.dispose()
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(Pp,3));geo.setAttribute('normal',new THREE.BufferAttribute(Nn,3))
 geo.setAttribute('uv',new THREE.BufferAttribute(Uv,2));geo.setAttribute('color',new THREE.BufferAttribute(Co,3))
 geo.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));geo.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4))
 geo.setIndex(new THREE.BufferAttribute(Ix,1))
 const body=new THREE.SkinnedMesh(geo,mat);body.name='r3h2Body';body.castShadow=true;body.frustumCulled=false
 root.add(body);body.updateMatrixWorld(true);body.bind(R.skeleton,body.matrixWorld)
 // ---- glow: lotus-bud finials (+ the attack line along the shaft) ----
 const gm=S.mat('glow',{color:P.lotus,emissive:P.glow,glow:dark?1:.5}),lm=S.mat('glow',{color:'#4a2a1c',emissive:P.glow,glow:.9})
 {const bud=[[0,0],[1.0,.35],[2.1,1.7],[2.0,2.9],[1.2,4.1],[0,5.0]],b1=lat(bud,seg(10)),b2=lat(bud,seg(10))
  b1.translate(0,L2-.2,0);b2.rotateX(Math.PI);b2.translate(0,-L2+.2,0)
  const gmesh=new THREE.Mesh(K.merge([b1,b2],{dispose:true}),gm);gmesh.userData.noInk=true;xb.staff.add(gmesh)
  const ln=[];for(const z of [1,-1]){const b=new THREE.BoxGeometry(.34,Ls-2*capL,.25);b.translate(0,0,z*(rS+.02));ln.push(b)}
  const lmesh=new THREE.Mesh(K.merge(ln,{dispose:true}),lm);lmesh.userData.noInk=true;lmesh.visible=false;xb.staff.add(lmesh);root.userData.r3h2Line=lmesh}
 // ---- kasaya back panel: verlet sheet (run/hi), part of the skinned body on lo ----
 let cloth=null
 const cols=hi?5:4,rows=hi?6:5,pz=-6.3
 const pins=[];for(let c=0;c<cols;c++)pins.push([(c/(cols-1)-.5)*17.5,4.6,pz])
 if(!lo){
  const pm=S.mat('basic',Object.assign({},mo,{side:'double'}));pm.normalScale.copy(mat.normalScale)
  const col=[{obj:j.chest,r:8.8,a:[0,4.4,.3]},{obj:j.hips,r:9.6,a:[0,-1.5,-.4],b:[0,-21,-2.4]},
   {obj:j.thighL,r:4.9,a:[0,0,0],b:[0,-15.7,0]},{obj:j.thighR,r:4.9,a:[0,0,0],b:[0,-15.7,0]}]
  cloth=R.cloth({anchor:'chest',cols,rows,seg:37.5/rows,pins,colliders:col,material:pm,stiff:.035,damp:.93,wind:.6,
   rest:(c,r,out)=>{out[0]=pins[c][0]*(1+r*.05);out[1]=4.6-r*37.5/rows;out[2]=pz-r*1.15}})
  const m=cloth.mesh;m.userData.noInk=true;m.castShadow=hi;m.name='r3h2Kasaya'
  const uv=m.geometry.attributes.uv,rg=r3h2In('kasaya',A.N)
  for(let k=0;k<uv.count;k++){uv.setXY(k,rg[0]/A.N+uv.getX(k)*rg[2]/A.N,1-(rg[1]/A.N+(1-uv.getY(k))*rg[3]/A.N))}
  const cc=new Float32Array(uv.count*3).fill(1);m.geometry.setAttribute('color',new THREE.BufferAttribute(cc,3))
 }
 // rival: eye glow sprite in the hat's shadow
 let spr=null
 if(dark){if(!r3h2GlowTex){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32)
   gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)
   r3h2GlowTex=new THREE.CanvasTexture(c)}
  spr=new THREE.Sprite(new THREE.SpriteMaterial({map:r3h2GlowTex,color:'#ff3b30',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.85,fog:false}))
  spr.scale.set(5.5,3,1);spr.position.set(0,3.6,4.8);j.head.add(spr)}
 if(!hi)K.outline(root,S,'#0c1418',lo?.62:.5)

 // ================= STATE + HOOKS =================
 const ud=root.userData
 const st={R,K,S,xb,L2,Ls,lod,dark,P,hs,mat,gm,lm,spr,body,
  T:new Float32Array(57),C:new Float32Array(57),hT:new THREE.Vector3(),hC:new THREE.Vector3(),
  g:new THREE.Vector3(-13.5,37.5,9),gT:new THREE.Vector3(),dir:new THREE.Vector3(0,1,0),dT:new THREE.Vector3(),gR:0,gRT:0,gL:0,gLT:0,
  wL:0,wLT:0,fL:new THREE.Vector3(2.6,48,9.8),fLT:new THREE.Vector3(),lo:0,loT:0,plant:1,plantT:1,
  hat:0,hatT:0,hatY:0,hatYT:0,glow:0,glowT:0,posed:false,mode:'idle',modeT:0,sT:-1,sDur:.6,sN:0,flinch:0,lastF:0,
  sgnR:1,sgnL:1,neck:new THREE.Vector3(),
  legW:0,legWT:0,ankL:new THREE.Vector3(),ankR:new THREE.Vector3(),
  dang:[]}
 const dg=(b,k,c,drag,g)=>st.dang.push({b,k,c,drag,g:g==null?1:g,d:new THREE.Vector3(0,-1,0),v:new THREE.Vector3(),p:new THREE.Vector3(),init:false})
 for(let i=0;i<3;i++)dg(xb['ring'+i],70,5,.012)
 for(let i=0;i<nStrip;i++){dg(xb['stripA'+i],38,4.5,.02);dg(xb['stripB'+i],30,4,.024)}
 dg(xb.gourd,34,4.2,.01);dg(xb.tassel,40,4.6,.012)
 ud.mode='idle';ud.hand=j.handR;ud.staff=xb.staff;ud.tip=tip;ud.r3h2=st
 ud.pose=(t,mode,dt)=>r3h2Pose(st,t,mode||'idle',dt||0)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>r3h2Pose(st,t,ud.mode||'idle',dt||0)
 ud.strike=dur=>{st.sT=0;st.sDur=Math.max(.5,Math.min(.8,(dur||.25)*2.4));st.sN++}
 ud.fx=(f,sh)=>{f=f||0;sh=sh||0
  if(f>.5&&st.lastF<=.5)st.flinch=1
  st.lastF=f
  if(f>0)S.flash(Math.min(1,f)*.85,P.flash);else if(sh>0)S.flash(sh*.3,P.glow);else S.flash(0)}
 ud.fade=a=>{a=a==null?1:Math.max(0,Math.min(1,a));S.fade(a);if(spr)spr.material.opacity=.85*a}
 ud.makeGhost=()=>K.makeGhost(root,{color:P.glow,opacity:.4})
 ud.syncGhost=gh=>K.syncGhost(gh)
 let gone=false
 ud.dispose=()=>{if(gone)return;gone=true;if(spr){spr.parent&&spr.parent.remove(spr);spr.material.dispose()}K.free(root,S,R)}
 root.flash=f=>ud.fx(f,0);root.fade=ud.fade;root.dispose=ud.dispose
 return root
}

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
// strike overlay: u 0..1, variant 0 overhead slam (tip to the ground, hold), 1 horizontal sweep (back foot pivot)
function r3h2Strike(st,u,vr,T,legs){
 const J=r3h2J,wind=r3h2SS(0,.3,u)*(1-r3h2SS(.3,.42,u))
 if(vr===0){
  const a=r3h2SS(.3,.42,u)
  st.gT.set(-3+1.5*a,73-34*a,-2.5+17.5*a)
  st.dT.set(-.04,.62-1.04*a,-.8+1.71*a).normalize()
  st.gRT=-(st.L2-9);st.gLT=-(st.L2-21);st.wLT=1
  r3h2Add(T,J.spine,-.24*wind+.42*a,0,0,1);r3h2Add(T,J.chest,-.12*wind+.22*a,0,0,1);r3h2Add(T,J.head,-.18*wind-.12*a,0,0,1);r3h2Add(T,J.neck,.1*a,0,0,1)
  st.hT.y+=-3.6*a;st.hT.z+=2.4*a
  if(legs){r3h2Add(T,J.thighL,-.6*a,0,.04,1);r3h2Add(T,J.shinL,.45*a,0,0,1);r3h2Add(T,J.thighR,.38*a,0,-.06,1);r3h2Add(T,J.shinR,.42*a,0,0,1);r3h2Add(T,J.footR,.2*a,0,0,1)}
  st.glowT=a*(1-r3h2SS(.85,1,u))
 }else{
  const a=r3h2SS(.3,.47,u),cy=-.6*wind+(-.6+1.2*a)*(1-wind)*r3h2SS(.25,.32,u)+(u<.3?-.6*wind:0)
  const ph=-2.1+3.45*a,cyy=u<.3?-.6*r3h2SS(0,.3,u):-.6+1.2*a
  const gx=-4.5,gz=9.5,c=Math.cos(cyy*.9),s=Math.sin(cyy*.9)
  st.gT.set(gx*c+gz*s,44-1.5*a,-gx*s+gz*c)
  st.dT.set(Math.sin(ph),.1-.06*a,Math.cos(ph)).normalize()
  st.gRT=-(st.L2-22);st.gLT=-(st.L2-34);st.wLT=1
  r3h2Add(T,J.chest,.1,cyy*.7,0,1);r3h2Add(T,J.spine,.14+.06*a,cyy*.35,0,1);r3h2Add(T,J.head,0,-cyy*.6,0,1)
  st.hT.y+=-2.4*a
  if(legs){r3h2Add(T,J.hips,0,cyy*.3,0,1);r3h2Add(T,J.thighR,.15,.4*a,-.1,1);r3h2Add(T,J.footR,0,.5*a,0,1);r3h2Add(T,J.thighL,-.35*a,0,.12,1);r3h2Add(T,J.shinL,.32*a,0,0,1)}
  st.glowT=a*(1-r3h2SS(.8,1,u))
  void cy
 }
}
function r3h2Pose(st,t,mode,dt){
 const R=st.R,j=R.j,J=r3h2J,T=st.T,C=st.C,V=r3h2V,root=R.root,L2=st.L2
 if(mode!==st.mode){st.mode=mode;st.modeT=0}else st.modeT+=dt
 T.fill(0);st.hT.set(0,0,0)
 const br=Math.sin(t*Math.PI*.8)
 // defaults (idle stance): wide, knees soft, belly forward, chin tucked
 let legsFree=true
 st.wLT=0;st.loT=0;st.plantT=0;st.glowT=0;st.legWT=0
 st.hatT=st.lod==='hi'?.13:-.14;st.hatYT=0
 const idleBody=()=>{
  r3h2Set(T,J.hips,0,.05*Math.sin(t*.4),.02*Math.sin(t*.6));st.hT.set(0,-1.3+.25*br,0)
  r3h2Set(T,J.spine,-.08,0,0);r3h2Set(T,J.chest,.02-.03*br,.04,0);r3h2Set(T,J.neck,.14,0,0);r3h2Set(T,J.head,.04+.02*br,.12*Math.sin(t*.33),0)
  r3h2Set(T,J.clavL,0,0,.02*br);r3h2Set(T,J.clavR,0,0,-.02*br)
  r3h2Set(T,J.thighL,-.05,0,.12);r3h2Set(T,J.thighR,-.02,0,-.12);r3h2Set(T,J.shinL,.16,0,0);r3h2Set(T,J.shinR,.14,0,0)
  r3h2Set(T,J.footL,-.11,0,-.12);r3h2Set(T,J.footR,-.12,0,.12)}
 const planted=(x,y,z,dx,dz)=>{st.gT.set(x,y,z);st.dT.set(dx,1,dz).normalize();st.gRT=0;st.plantT=1}
 const prayer=(y)=>{st.fLT.set(2.4,y,9.6);st.wLT=0;st.loT=.25}
 if(mode==='run'){
  const ph=t*2.25*Math.PI*2,s=Math.sin(ph),c=Math.cos(ph)
  r3h2Set(T,J.thighL,-.72*s-.12,0,.05);r3h2Set(T,J.thighR,.72*s-.12,0,-.05)
  r3h2Set(T,J.shinL,.25+1.05*Math.max(0,c),0,0);r3h2Set(T,J.shinR,.25+1.05*Math.max(0,-c),0,0)
  r3h2Set(T,J.footL,-.25*s,0,0);r3h2Set(T,J.footR,.25*s,0,0)
  st.hT.set(0,-1.8+2.6*Math.abs(s),.5);r3h2Set(T,J.hips,0,.18*s,.04*s)
  r3h2Set(T,J.spine,.2,0,0);r3h2Set(T,J.chest,.04,-.2*s,-.03*s);r3h2Set(T,J.neck,-.06,.06*s,0);r3h2Set(T,J.head,-.1,0,0)
  // staff across the shoulders behind the neck, right hand on it
  st.gT.set(-12.2,st.neck.y+2.4+.6*Math.abs(s),st.neck.z-3.2);st.dT.set(-1,.06+.05*s,-.08).normalize();st.gRT=14
  st.fLT.set(12.4,37.5+1.5*Math.abs(s),1.5-9*s);st.loT=0
  st.hatT+=.05*Math.sin(2*ph)
 }else if(mode==='dash'){
  r3h2Set(T,J.spine,.48,0,0);r3h2Set(T,J.chest,.12,-.32,0);r3h2Set(T,J.neck,-.25,.1,0);r3h2Set(T,J.head,-.25,.2,0)
  r3h2Set(T,J.thighL,-1.0,0,.06);r3h2Set(T,J.shinL,.6,0,0);r3h2Set(T,J.thighR,.75,0,-.06);r3h2Set(T,J.shinR,.95,0,0);r3h2Set(T,J.footR,.4,0,0)
  st.hT.set(0,-4.5,2.5)
  st.gT.set(-9.5,43,9);st.dT.set(.04,-.06,1).normalize();st.gRT=-(L2-22);st.gLT=-(L2-40);st.wLT=1
  st.hatT+=.12
 }else if(mode==='victory'){
  idleBody();const vt=st.modeT
  r3h2Set(T,J.spine,-.12,0,0);r3h2Set(T,J.chest,-.08+.02*br,.12,0);r3h2Set(T,J.head,-.16,.15,.06)
  planted(-13.5,38,9,-.04,.04)
  if(vt<1.7){st.fLT.set(3.2,63.5+r3h2SS(.5,1.2,vt)*2.5,13.5);st.loT=.9;st.hatT=st.hatT+(-.42-st.hatT)*r3h2SS(.55,1.2,vt)}
  else{prayer(48+.3*br);st.hatT=-.42}
 }else if(mode==='defeat'){
  const dt0=st.modeT,k=r3h2SS(0,.5,dt0),bump=Math.sin(Math.min(1,Math.max(0,(dt0-.45)/.3))*Math.PI)*(dt0>.45?1:0)
  r3h2Set(T,J.spine,.34*k,0,0);r3h2Set(T,J.chest,.22*k,0,0);r3h2Set(T,J.neck,.25*k,0,0);r3h2Set(T,J.head,.42*k+.1*bump,0,0)
  st.hT.set(0,-25.5*k+1.2*bump,-1.5*k)
  st.legWT=k;legsFree=false
  st.gT.set(-7.5,14.5-25.5*(1-k)*0,9.5);st.dT.set(1,.03,.1).normalize();st.gRT=-8;st.gLT=8;st.wLT=1
  st.hatT=st.hatT+(1.0-st.hatT)*r3h2SS(.4,.85,dt0);st.hatYT=r3h2SS(.4,.85,dt0)
 }else{
  idleBody()
  planted(-13.5,37.5+.3*br,9,-.06+.025*Math.sin(t*1.3),.04)
  prayer(48+.3*br)
 }
 // strike overlay (in-run fire) or the looping attack mode
 let env=0
 if(mode==='attack'||(st.sT>=0&&mode!=='victory'&&mode!=='defeat')){
  let u,vr
  if(st.sT>=0){u=st.sT/st.sDur;vr=st.sN&1;if(dt>0)st.sT+=dt;if(st.sT>st.sDur)st.sT=-1}
  else{const per=1.2;u=(t/per)%1;vr=Math.floor(t/per)&1}
  env=r3h2SS(0,.1,u)*(1-r3h2SS(.86,1,u))
  if(mode==='attack'&&st.sT<0&&u>=0)env=Math.max(env,.001)
  if(env>0){
   const sg=V[0].copy(st.gT),sd=V[1].copy(st.dT),sgr=st.gRT,sgl=st.gLT,swl=st.wLT,sp=st.plantT
   r3h2Strike(st,u,vr,T,mode!=='run'&&mode!=='dash')
   st.gT.lerpVectors(sg,st.gT,env);st.dT.lerpVectors(sd,st.dT,env).normalize()
   st.gRT=sgr+(st.gRT-sgr)*env;st.gLT=sgl+(st.gLT-sgl)*env;st.wLT=swl+(st.wLT-swl)*env;st.plantT=sp*(1-env);st.loT*=1-env
  }
 }
 // hurt flinch
 if(st.flinch>0){const f=st.flinch;r3h2Add(T,J.spine,-.2,0,0,f);r3h2Add(T,J.head,-.25,.1,0,f);r3h2Add(T,J.chest,-.08,0,.06,f);st.hT.z-=1.5*f;st.hatT-=.16*f;st.gT.z-=2*f
  if(dt>0)st.flinch=Math.max(0,f-dt*4)}
 // ---- smoothing ----
 const first=!st.posed;st.posed=true
 const k=first?1:dt>0?1-Math.exp(-dt*(env>0?24:13)):0,ks=first?1:dt>0?1-Math.exp(-dt*(env>0?30:16)):0
 for(let i=0;i<57;i++)C[i]+=(T[i]-C[i])*k
 st.hC.lerp(st.hT,k)
 const bn=R.bones
 for(let i=0;i<19;i++){if(i===6||i===7||i===8||i===10||i===11||i===12)continue;bn[i].rotation.set(C[i*3],C[i*3+1],C[i*3+2])}
 j.hips.position.copy(R.restPos[0]).add(st.hC)
 root.updateMatrixWorld(true)
 r3h2RootPos(st,j.neck,st.neck)
 if(mode==='run'&&env<1){st.gT.y+=0}  // (run carry uses the neck position of the previous frame: no lag visible)
 st.g.lerp(st.gT,ks);st.dir.lerp(st.dT,ks).normalize()
 st.gR+=(st.gRT-st.gR)*ks;st.gL+=(st.gLT-st.gL)*ks;st.wL+=(st.wLT-st.wL)*ks;st.fL.lerp(st.fLT,ks);st.lo+=(st.loT-st.lo)*ks
 st.plant+=(st.plantT-st.plant)*ks;st.hat+=(st.hatT-st.hat)*k;st.hatY+=(st.hatYT-st.hatY)*k;st.glow+=(st.glowT-st.glow)*ks;st.legW+=(st.legWT-st.legW)*k
 // ---- staff: grip point g, axis dir; planted -> bottom end on the ground ----
 const dir=st.dir
 let gR=st.gR
 if(st.plant>.001){const pg=st.g.y/Math.max(.3,dir.y)-L2;gR+=(pg-gR)*st.plant}
 const sb=st.xb.staff,cen=V[0].copy(st.g).addScaledVector(dir,-gR)
 sb.position.copy(cen);sb.quaternion.setFromUnitVectors(r3h2Up,dir)
 // ---- legs (defeat: cross-legged with IK) ----
 if(st.legW>.001){
  const w=st.legW
  st.ankL.set(5.5+(-9.8)*w,3.15+.2*w,0+8.6*w);st.ankR.set(-5.5+(10.2)*w,3.15+.6*w,0+6.8*w)
  V[1].set(.3+.7*w,.1,1-.4*w);r3h2IK(root,j.thighL,j.shinL,j.footL,st.ankL,V[1],-1)
  V[1].set(-.3-.7*w,.1,1-.4*w);r3h2IK(root,j.thighR,j.shinR,j.footR,st.ankR,V[1],-1)
  j.footL.rotation.set(-.3*w,0,-.6*w);j.footR.rotation.set(-.3*w,0,.6*w)
 }
 void legsFree
 // ---- right arm: IK to the grip (wrist sits ~4.6 up the arm from the fist centre) ----
 sb.updateMatrixWorld(true)
 const sh=r3h2RootPos(st,j.armR,V[1])
 const wt=V[2].subVectors(sh,st.g).normalize().multiplyScalar(4.4*st.hs).add(st.g)
 V[3].set(-.55,-1,-.4);r3h2IK(root,j.armR,j.foreR,j.handR,wt,V[3],1)
 r3h2HandQ(st,j.foreR,dir,1,j.handR.quaternion);j.handR.updateMatrixWorld(true)
 // re-seat the staff in the actual fist
 {const fist=V[4].set(.95*st.hs,-4.75*st.hs,0).applyMatrix4(j.handR.matrixWorld);r3h2Mb.copy(root.matrixWorld).invert();fist.applyMatrix4(r3h2Mb)
  if(st.plant>.001){const pg=fist.y/Math.max(.3,dir.y)-L2;gR=st.gR+(pg-st.gR)*st.plant}
  sb.position.copy(fist).addScaledVector(dir,-gR);sb.updateMatrixWorld(true)}
 // ---- left arm: free target (prayer / hat brim / swing) blended with a staff grip ----
 {const shL=r3h2RootPos(st,j.armL,V[5]),sp=V[6].copy(sb.position).addScaledVector(dir,st.gL)
  const gw=V[7].subVectors(shL,sp).normalize().multiplyScalar(4.2*st.hs).add(sp)
  const tg=V[8].copy(st.fL).lerp(gw,st.wL)
  V[9].set(.6,-1-.3*st.lo,-.4+.3*st.lo);r3h2IK(root,j.armL,j.foreL,j.handL,tg,V[9],1)
  if(st.wL>.01)r3h2HandQ(st,j.foreL,dir,-1,r3h2Qc);else r3h2Qc.set(0,0,0,1)
  const lb=Math.min(1,st.lo*4)
  if(lb>.01)r3h2BasisQ(st,j.foreL,.3+.3*st.lo,r3h2Qd);else r3h2Qd.set(0,0,0,1)
  r3h2Qa.setFromAxisAngle(r3h2V[10].set(1,0,0),-.15).slerp(r3h2Qd,lb)
  j.handL.quaternion.copy(r3h2Qa).slerp(r3h2Qc,st.wL>.01?st.wL:0)
 }
 // ---- hat ----
 const hb=st.xb.hat;hb.rotation.set(st.hat,0,0);hb.position.set(0,7.6-3.2*st.hatY,-.3+1.8*st.hatY)
 // ---- glow ----
 st.gm.emissiveIntensity=(st.dark?1:.5)+st.glow*.6
 const ln=root.userData.r3h2Line;if(ln){ln.visible=st.glow>.05;st.lm.emissiveIntensity=.2+st.glow*.9}
 // ---- matrices, dangles, cloth ----
 root.updateMatrixWorld(true)
 if(dt>0||!st.dangInit)r3h2Dangle(st,dt)
 st.dangInit=true
 R.update(dt)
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

if(r3h2Ok&&typeof r3Art==='object'&&r3Art){window.r3h2Model=r3h2Model;if(r3h2Enabled)r3Art.heroes[2]=r3h2Model}
