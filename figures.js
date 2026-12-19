// Character artwork: SVG figures shared by the lobby portraits and the in-run sprites.
// fighter(enemy) -> SVG string, sprite(svg) -> Image, avatar(heroIndex) -> SVG string.
function fighter(enemy){
 const robe=enemy?'#662d29':'#204448',light=enemy?'#aa5140':'#45827b',ink='#101c21'
 return `<svg viewBox="0 0 360 300" preserveAspectRatio="none" fill="${ink}">
 <path d="M158 182L120 243 86 282 61 297 107 297 111 286 179 237 194 192M179 199L226 240 243 296 291 296 264 283 251 218 214 183"/>
 <path fill="${robe}" d="M164 143Q135 196 31 255L87 244 54 265 146 248 178 203 170 250 200 239 214 211 270 230 210 146Z"/>
 <path d="M166 149L80 249 143 227 118 249 174 233 188 178 212 213 240 218 199 147"/>
 <path fill="${light}" d="M167 159Q109 230 56 245L129 219 115 235 185 164 163 223 196 164 244 213 204 152"/>
 <path d="M181 80Q150 74 117 124L56 149 92 191 150 162 172 146 210 157 214 105Z"/>
 <path fill="${robe}" d="M179 75L135 106 146 145 111 178 163 159 205 155 221 102 196 80"/>
 <path fill="${light}" d="M159 94L194 139 178 145 141 111 127 127 79 149 126 135 152 139 180 156 209 101 201 91 192 124"/>
 <path d="M167 84L168 47Q178 19 209 42L213 58 219 65 213 68 210 81 199 81 195 96Z"/>
 <path fill="#d5aa7c" d="M196 53L212 55 212 61 218 65 211 67 211 71 192 64Z"/>
 <path d="M201 59L213 58 207 61Z"/>
 ${enemy?'<path d="M110 58L184 10 263 55 211 62Z"/><path fill="#a98457" d="M119 54L184 10 251 51 188 44Z"/><path d="M182 15L147 48 174 44Z"/>':'<circle cx="169" cy="32" r="16"/><path d="M173 39Q139 23 112 71T31 86Q82 115 126 76T174 54"/><path stroke="#bd935d" stroke-width="6" d="M155 40L180 32"/>'}
 <path fill="#af3224" d="M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z"><animate attributeName="d" dur="3s" repeatCount="indefinite" values="M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z;M201 85L172 70Q122 67 90 82T0 69Q41 101 81 97T173 90L202 100Z;M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z"/></path>
 <path d="M156 143L211 150 210 165 155 155Z"/><path fill="#c39b5f" d="M190 150L205 151 202 161 188 159Z"/>
 <path fill="${robe}" d="M203 94L228 116 262 115 247 177 200 151 185 124Z"/>
 <path d="M194 111L224 131 260 116 242 166 210 147Z"/>
 <path fill="${light}" d="M199 95L227 114 259 112 223 124Z"/>
 <path fill="#f9f3d9" stroke="#344548" stroke-width="1" d="M276 109L358 18 352 37 282 117Z"/>
 <path stroke="#282528" stroke-width="8" d="M237 150L281 107"/><path stroke="#c09351" stroke-width="6" d="M263 95L292 122"/>
 <path fill="#cca67e" d="M250 118L265 112 271 124 257 136 249 131Z"/></svg>`
}
function sprite(svg){
 const img=new Image()
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg" width="360" height="300"'))
 return img
}
// Hero figures (wave 7): traditional wuxia wanderers in one flat ink-wash style. Natural-dye robes with ONE accent
// each, ankle-length layered robes, wide sleeves, sash ends and pendants, hair in crowns and pins, calm faces.
// Same 360x300 frame and anchor as fighter(), so every avatar(i) slot (lobby, cards, HUD, results, in-run) still fits.
const figInk='#17151a',figHair='#15110f'
const figHeroes=[
 // 0 Lin Yue, the Jade Heron: moon-grey column, high ponytail in a silver crown, jian with a celadon tassel
 {skin:'#e2c09e',robe:'#b9bcb4',inner:'#ece4d2',trim:'#6f7470',sash:'#7fae96',acc:'#7fae96',jade:'#7fae96',hair:'tail',crown:'#b8b6b0',weapon:'sword',fem:1,f:{eye:'phoenix',brow:'willow',mouth:'calm',fr:'whiskers',lock:76}},
 // 1 Mei Lan, the Plum Wind: dusk-plum robe, pale gauze, tall cloud bun with pearl pins, rose stole, painted fan
 {skin:'#e8c8a8',robe:'#5e4450',inner:'#e9d6d0',trim:'#c0607c',sash:'#c0607c',acc:'#c0607c',jade:'#ece4d2',hair:'tallbun',crown:'#c9a24a',weapon:'fan',fem:1,f:{eye:'peach',brow:'arched',mouth:'gentle',fr:'wispy',lock:70,mark:'#c0405a'}},
 // 2 Shen Wu, the Iron Lantern: shaven head, grey jacket, saffron patchwork kasaya, mala, waxwood staff
 {skin:'#c4906a',robe:'#6f675c',inner:'#c9bba0',trim:'#5c564d',sash:'#5c564d',acc:'#5c564d',jade:'#b8772e',hair:'bald',weapon:'staff',bulk:1.13,hem:262,skirt:'#b8772e',pants:'#c9bba0',wraps:'#8a8378',f:{eye:'round',brow:'thick',mouth:'gentle'}},
 // 3 Gu Feng, the Night Shrike: near-black split coat, gromwell sash, loose streaming hair, twin daggers
 {skin:'#cfa98a',robe:'#2c2b2e',inner:'#17151a',trim:'#6c6a66',sash:'#5e4370',acc:'#15110f',jade:'#5e4370',hair:'loose',crown:'#3a3836',weapon:'daggers',split:1,f:{eye:'narrow',brow:'sword',mouth:'smirk',fr:'side',lock:80,scar:'brow'}},
 // 4 Su Wanqing, Zither of the Pine Wind: woad open coat over a linen skirt, low bun with a long pin, guqin
 {skin:'#e6c7a6',robe:'#4f6f9f',inner:'#d8cfbd',trim:'#ece4d2',sash:'#ece4d2',acc:'#4f6f9f',jade:'#d9d6c4',hair:'lowbun',crown:'#3a2a20',weapon:'guqin',open:1,fem:1,wrot:-14,f:{eye:'phoenix',brow:'willow',mouth:'serene',fr:'curtain',lock:74,mark:'#7fb89e'}},
 // 5 Lu Mo, the Ink Judge: ivory scholar's robe with broad black borders, gauze crown, scroll case, iron brush
 {skin:'#dcb894',robe:'#ece4d2',inner:'#f2ede2',trim:'#1b1a18',sash:'#1b1a18',acc:'#1b1a18',jade:'#b8402c',hair:'crown',crown:'#1b1a18',weapon:'brush',wrot:-28,tuck:1,f:{eye:'almond',brow:'straight',mouth:'calm',fr:'square',lock:61}},
 // 6 Yan Zhaoxue, the Nine-Ring Escort: knee riding robe over tall boots, dark half-cloak, high bun and braid, ring dao
 {skin:'#c9966e',robe:'#5a4636',inner:'#3a2a20',trim:'#7a6450',sash:'#6f8f2f',acc:'#6f8f2f',jade:'#a07a3a',hair:'braid',crown:'#a07a3a',weapon:'dao',hem:236,pants:'#3a2a20',boots:1,cloak:'#2a2220',fem:1,wrot:-105,wback:1,f:{eye:'sharp',brow:'sword',mouth:'smirk',fr:'side',lock:66,scar:'chin'}}
]
function figMix(a,b,t){
 const x=[1,3,5].map(k=>parseInt(a.slice(k,k+2),16)),y=[1,3,5].map(k=>parseInt(b.slice(k,k+2),16))
 return '#'+x.map((v,k)=>Math.round(v+(y[k]-v)*t).toString(16).padStart(2,'0')).join('')
}
// A cloth ribbon trailing back (towards -x) from (x,y); ph picks the wave phase so two calls make an animation pair.
function figRib(x,y,len,dy,amp,ph){
 const a=Math.sin(ph)*amp,b=Math.cos(ph)*amp,r=v=>Math.round(v)
 return 'M'+x+' '+y+'C'+r(x-len*.25)+' '+r(y+dy*.2+a)+' '+r(x-len*.45)+' '+r(y+dy*.4-b)+' '+r(x-len*.62)+' '+r(y+dy*.58+a*.7)+
  'S'+r(x-len*.88)+' '+r(y+dy*.9+b)+' '+r(x-len)+' '+r(y+dy-a*.8)
}
// Animated ribbon (inked edge + colour); the HUD strips <animate .../> so every animate here is self-closing.
function figFlow(x,y,len,dy,amp,col,w,dur){
 const d0=figRib(x,y,len,dy,amp,0),d1=figRib(x,y,len,dy,amp,2.4),an='<animate attributeName="d" dur="'+(dur||3)+'s" repeatCount="indefinite" values="'+d0+';'+d1+';'+d0+'"/>'
 return '<path fill="none" stroke="'+figInk+'" stroke-width="'+(w+3)+'" stroke-linecap="round" d="'+d0+'">'+an+'</path>'+
  '<path fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round" d="'+d0+'">'+an+'</path>'
}
// Classic 2D masters of trials 3-5, drawn with the hero machinery so they share the ink-wash style (game.js runLooks fig:n).
const figBosses=[null,null,null,
 // 3 Lotus Tide Mistress Wan: river-teal working robe tucked over wrapped trousers, lotus-pink scarf, sculling oar
 {skin:'#dcb090',robe:'#2f4f52',inner:'#d8d0bc',trim:'#d47a9a',sash:'#d47a9a',acc:'#d47a9a',jade:'#f0a8c0',hair:'loose',crown:'#d47a9a',weapon:'oar',hem:254,pants:'#2a3a3a',wraps:'#c9bba0',fem:1,f:{eye:'phoenix',brow:'arched',mouth:'smirk',fr:'curtain',lock:78,mark:'#ff8fc8'}},
 // 4 Frostbell Abbot Huiyan: heavy grey-violet robe, burgundy kasaya, white brows and beard, ringed bell staff
 {skin:'#d8b48e',robe:'#4e4a5e',inner:'#d9d4e4',trim:'#c9a24a',sash:'#c9a24a',acc:'#a98bff',jade:'#c9a24a',hair:'bald',weapon:'bellstaff',bulk:1.18,skirt:'#6a2840',beard:'#ecebe6',beardLong:1,brow:'#ecebe6',f:{eye:'narrow',brow:'thick',mouth:'serene'}},
 // 5 Iron Banner Marshal Yan Tieshan: lamellar over an iron-grey riding robe, red half-cloak, domed helm, banner glaive
 {skin:'#b88a64',robe:'#3c4046',inner:'#2a2224',trim:'#c9a24a',sash:'#8a2a22',acc:'#2f9a8a',jade:'#c9a24a',hair:'helm',crown:'#4a4e54',weapon:'glaive',bulk:1.16,hem:250,pants:'#2a2224',boots:1,cloak:'#7a1e1c',armor:'#8a8e94',beard:'#15110f',f:{eye:'sharp',brow:'sword',mouth:'stern'}}
]
function figBoss(n){return figDraw(figBosses[n]||figHeroes[0])}
function figHero(i){return figDraw(figHeroes[i]||figHeroes[0])}
function figDraw(h){
 const k=figInk,o=[]
 const S=' stroke="'+k+'" stroke-linejoin="round" stroke-linecap="round"',S2=S+' stroke-width="2"'
 const P=(fill,d,extra)=>o.push('<path fill="'+fill+'"'+(extra===undefined?S2:extra)+' d="'+d+'"/>')
 const L=(col,w,d,op)=>o.push('<path fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+(op?' opacity="'+op+'"':'')+' d="'+d+'"/>')
 const C=(fill,x,y,r,extra)=>o.push('<circle fill="'+fill+'" cx="'+x+'" cy="'+y+'" r="'+r+'"'+(extra||'')+'/>')
 const robe=h.robe,robeD=figMix(robe,k,.34),skirt=h.skirt||robe,skirtD=figMix(skirt,k,.3),skinD=figMix(h.skin,'#6a3424',.35)
 const hm=h.hem||290,bx=Math.round(172-(hm-150)*.68),fx=Math.round(219+(hm-156)*.19),bulk=h.bulk||1
 const g0='<g transform="translate(196 150) scale('+bulk+' 1) translate(-196 -150)">'
 // 1. flowing element (behind everything)
 if(h.hair==='tail')o.push(figFlow(190,27,104,34,9,h.acc,4,3))
 else if(h.hair==='tallbun')o.push(figFlow(182,98,170,26,12,h.acc,6,3.4),figFlow(186,100,120,60,9,h.acc,4,2.8))
 else if(h.hair==='bald')o.push(figFlow(176,156,86,30,8,h.sash,5,2.6))
 else if(h.hair==='loose')o.push(figFlow(190,46,126,40,10,figHair,4,2.6),figFlow(188,58,104,52,9,figHair,3,3.1))
 else if(h.hair==='lowbun')o.push(figFlow(182,64,104,62,9,h.acc,3,3.2),figFlow(184,66,86,74,7,h.acc,3,2.7))
 else if(h.hair==='crown')o.push(figFlow(187,28,74,30,7,h.acc,3,2.8),figFlow(188,30,62,44,6,h.acc,3,3.3))
 else if(h.hair==='braid')o.push(figFlow(176,154,118,18,10,h.acc,5,2.9))
 else if(h.hair==='helm')o.push(figFlow(200,12,70,24,7,'#8a2a22',4,2.6))
 // a point along the long-pole line through the lead hand (177,294)->(323,8), s px to the side
 const A=(t,s)=>Math.round(177+146*t+.891*s)+' '+Math.round(294-286*t+.455*s)
 // 2. hair masses that fall behind the body
 if(h.hair==='tail')P(figHair,'M194 24Q160 16 128 38Q106 56 90 86Q112 66 136 54Q164 40 192 34Z')
 if(h.hair==='loose')P(figHair,'M190 40Q160 46 132 62Q112 76 94 98Q118 88 140 84Q122 100 114 118Q146 98 166 86Q180 78 192 70Z')
 if(h.hair==='tallbun')P(figHair,'M190 50Q176 78 168 112Q184 94 194 72Z')
 if(h.weapon==='brush'){L(k,15,'M160 64L198 170');L('#5a4636',11,'M160 64L198 170');L('#b8402c',3,'M157 74L169 70');P('#2a2220','M152 66L156 58L166 54L168 62Z')}
 // 3. far arm and sleeve
 if(h.weapon==='guqin'||h.tuck)P(robeD,'M182 96Q168 130 164 170Q160 190 170 196Q186 196 192 184Q194 150 198 110Z')
 else{
  P(robeD,'M184 96Q156 104 128 124L112 134Q113 152 120 168Q134 177 148 168Q166 150 180 130Z')
  L(h.trim,4,'M113 136Q115 152 121 166')
  P(h.skin,'M113 134Q104 129 95 133L86 131L85 135L95 139Q103 146 113 146Z')
  L(skinD,1,'M95 136L106 137')
 }
 // 4. legs below the hem (trousers, wraps, boots)
 const pants=h.pants||'#2c2b2e',boot='#2a2220'
 if(hm<280){
  P(pants,'M146 '+(hm-14)+'L170 '+(hm-8)+'L128 286L108 284Z');P(pants,'M210 '+(hm-16)+'L234 '+(hm-14)+'L264 288L242 290Z')
  if(h.wraps)for(let j=0;j<4;j++){const t=j/4;L(h.wraps,4,'M'+Math.round(152-24*t)+' '+Math.round(hm-4+(282-hm)*t)+'l14 3');L(h.wraps,4,'M'+Math.round(220+22*t)+' '+Math.round(hm-6+(282-hm)*t)+'l14 -3')}
  if(h.boots){P(boot,'M122 246L140 250L130 284L134 296L98 296Q100 288 110 282Z');P(boot,'M238 246L256 242L266 284L282 296L240 296Z')}
 }
 P(boot,'M98 296L128 296Q130 288 124 284L108 282Q100 288 98 296Z');P(boot,'M238 289L262 286Q276 290 280 296L238 296Z')
 L(figMix(boot,'#ffffff',.35),1.5,'M100 295L127 295M240 295L278 295')
 // 5. skirt: under-layer strip, inner front panel, outer robe with folds and a hem border
 if(hm>=280){
  P(h.inner,'M'+(bx+6)+' '+(hm+4)+'Q160 '+(hm+10)+' '+(fx-2)+' '+(hm+4)+'L'+(fx-2)+' '+(hm-6)+'L'+(bx+6)+' '+(hm-6)+'Z')
  P(h.inner,h.open?'M204 156Q236 196 254 244Q264 268 270 '+(hm-1)+'L222 '+(hm+3)+'Q206 230 196 170Z':'M212 158Q232 200 250 246Q260 270 266 '+(hm-1)+'L236 '+(hm+3)+'Q226 230 212 172Z')
  L(figMix(h.inner,k,.18),1.3,h.open?'M216 180Q236 230 246 '+(hm-2):'M226 190Q242 236 252 '+(hm-2),.8)
 }
 P(skirt,'M172 150L219 156Q226 '+(hm-90)+' '+(fx-8)+' '+(hm-30)+'Q'+(fx-4)+' '+(hm-12)+' '+fx+' '+(hm-2)+'Q'+(fx-18)+' '+(hm+5)+' '+(fx-36)+' '+hm+
  'Q'+(fx-56)+' '+(hm+6)+' '+(fx-76)+' '+(hm+1)+'Q'+(fx-98)+' '+(hm+6)+' '+(fx-120)+' '+hm+'Q'+Math.round((fx-120+bx)/2)+' '+(hm+4)+' '+bx+' '+(hm-2)+'Q'+Math.round(bx+(172-bx)*.6)+' '+Math.round(hm-(hm-150)*.45)+' 172 150Z')
 if(h.split)P(pants,'M150 '+(hm-64)+'L160 '+(hm-60)+'L156 '+(hm+2)+'L140 '+(hm+3)+'Z')
 if(h.skirt){
  // kasaya patchwork seams
  for(let j=1;j<4;j++)L('#7a4a1c',1.2,'M'+(172+j*12)+' 152L'+(bx+j*Math.round((fx-bx)/4))+' '+(hm-2),.7)
  L('#7a4a1c',1.2,'M'+(bx+18)+' '+(hm-30)+'Q170 '+(hm-24)+' '+(fx-6)+' '+(hm-34)+'M150 196Q190 200 222 196',.7)
 }
 L(figMix(skirt,k,.4),1.5,'M190 160Q194 '+(hm-60)+' 200 '+hm+'M180 160Q166 '+(hm-70)+' '+(bx+70)+' '+(hm+2)+'M202 162Q214 '+(hm-60)+' '+(fx-20)+' '+hm,.65)
 L(h.trim,4,'M'+(bx+6)+' '+(hm-6)+'Q'+Math.round((bx+fx)/2)+' '+(hm-2)+' '+(fx-4)+' '+(hm-7))
 if(h.open)L(h.trim,4,'M219 158Q226 '+(hm-90)+' '+(fx-8)+' '+(hm-30)+'Q'+(fx-4)+' '+(hm-12)+' '+(fx-1)+' '+(hm-4))
 // 6. torso (broader for heavy builds), sash and pendant
 o.push(g0)
 P(robe,'M176 96Q166 124 172 152L218 156Q226 128 220 102Q214 88 204 84L188 84Q180 88 176 96Z')
 P(robeD,'M176 96Q166 124 172 152L184 153Q177 124 186 96Q182 92 178 94Z','',)
 L(robeD,1.4,'M196 100Q200 122 198 146',.7)
 if(h.weapon==='guqin')L(h.acc,6,'M214 92L180 150')
 if(h.armor){
  // lamellar coat over the chest and two tassets over the skirt
  P(figMix(h.armor,k,.25),'M171 152L220 156L226 204Q198 210 166 202Z')
  for(let y=104;y<150;y+=7)L(h.armor,1.4,'M176 '+y+'Q197 '+(y+3)+' 219 '+(y-1),.85)
  for(let y=162;y<204;y+=8)L(h.armor,1.4,'M'+(171-Math.round((y-152)*.1))+' '+y+'Q196 '+(y+4)+' '+(221+Math.round((y-156)*.1))+' '+(y+1),.85)
  L(k,1.4,'M196 156L196 208',.8)
 }
 o.push('</g>')
 // cross collar: wearer's left over right, three stacked edges
 P(h.inner,'M194 84L207 81L204 98Z','')
 L(h.jade===h.trim?h.inner:figMix(h.inner,k,.12),9,'M206 83Q200 114 186 150')
 L(h.trim,6,'M203 84Q197 114 182 150')
 if(h.skirt){
  // saffron kasaya over the far shoulder, a bronze ring at the chest, mala beads
  o.push(g0);P(h.skirt,'M200 84L216 92Q208 126 194 154L172 151Q190 118 200 84Z');L('#7a4a1c',1.2,'M209 96L183 112M204 120L180 134',.8);o.push('</g>')
  C('none',208,102,4,' stroke="#c9a24a" stroke-width="2"')
  for(let j=0;j<9;j++){const a=-.3+j*.34;C('#3b2618',Math.round(198+Math.cos(a)*11),Math.round(84+Math.sin(a)*14),2.3)}
 }
 P(h.sash,'M171 145Q195 151 220 149L221 161Q195 165 172 158Z')
 P(h.sash,'M214 160Q221 186 211 214L219 215Q228 186 221 160Z');P(h.sash,'M209 160Q206 186 196 207L203 209Q213 186 216 160Z')
 C(h.sash,217,155,5,' stroke="'+k+'" stroke-width="1.6"')
 L(k,1.2,'M196 162L194 175')
 if(h.weapon==='brush')P(h.jade,'M189 175L199 175L199 186L189 186Z','')
 else{C(h.jade,194,181,6,' stroke="'+k+'" stroke-width="1.5"');C(h.skirt||robe,194,181,2)}
 L(h.acc===figHair?h.sash:h.jade,1.6,'M193 187L191 206M195 187L196 207')
 // 7. half-cloak off the near shoulder
 if(h.cloak){P(h.cloak,'M196 82Q224 84 234 104Q242 144 228 182L204 172Q214 132 194 98Z');L(figMix(h.cloak,'#ffffff',.25),3,'M198 84Q222 86 232 104')}
 // 8. neck and head (headAt: where a weapon carried behind the head is spliced in)
 const headAt=o.length
 P(h.skin,'M195 70L194 86L206 84L205 69Z',S+' stroke-width="1.2"');o.push('<path fill="'+skinD+'" opacity=".55" d="M195 71Q201 77 206 72L206 79Q200 81 195 78Z"/>')
 if(h.hair==='bald')P(h.skin,'M187 62Q181 40 194 31Q209 27 214 40Q215 46 214 50L219 56L215 58L215 61Q214 66 210 68Q205 73 199 72Q191 70 187 62Z')
 else P(h.skin,'M190 40Q199 33 210 37Q214 43 214 50L219 56L215 58L215 61Q214 66 210 68Q205 73 199 72Q191 70 188 62Z')
 o.push('<ellipse fill="'+h.skin+'"'+S+' stroke-width="1.5" cx="194" cy="55" rx="3.2" ry="4.6"/>')
 // wave 8 face (matches the 3D head kit, h.f): hair framing the face first, then painted features on top
 const fe=h.f||{},R=v=>Math.round(v*10)/10
 if(h.hair==='bald'){
  for(let j=0;j<6;j++)C(skinD,196+(j%3)*5,35+(j>2?4:0)+(j%3===1?-1:0),.9)
  o.push('<path fill="#4a3428" opacity=".22" d="M199 65Q206 73 213 66L214 62Q208 70 200 63Z"/><path fill="#4a3428" opacity=".12" d="M190 60Q196 72 206 72Q198 66 194 58Z"/>')
 }else{
  // hair: back mass to the nape, cool sheen, a soft side lock over the cheek and a fringe that breaks the hairline
  P(figHair,'M188 64Q180 40 192 31Q204 25 213 35L213 40Q206 37 199 40Q194 46 195 56Q194 64 191 72Z')
  L('#4a4652',1.5,'M190 37Q199 29 209 33',.9)
  const ly=fe.lock||(h.fem?72:64),lx=ly>68?202.6:200.8
  P(figHair,'M197.6 39Q204.2 49 '+lx+' '+ly+'Q199.6 '+(ly-12)+' 196.4 50Z','')
  L('#4a4652',.8,'M199.4 42Q202.4 50 '+R(lx-.6)+' '+R(ly-8),.6)
  const fr={whiskers:'M199 38Q206 34 213.4 38Q212.8 41 210.8 42.4Q210.4 40.6 208.6 40.4Q207.8 42.8 205.6 43.6Q205.8 41.4 203.6 41Q202 42.4 200.2 44.6Z',
   wispy:'M199 38Q206 34 213.4 38Q213 40.6 211.8 41.8Q211 40.2 209.8 40.4Q209.2 42.2 207.8 42.8Q207.8 41 206.2 40.8Q205 42.4 203.4 43Q203.6 41.2 202 41.4Z',
   side:'M199 37Q208 32.6 214 38.6Q214.8 43.6 212.6 47Q211.6 42.6 206.4 41.4Q202.4 41 199.8 43.6Z',
   curtain:'M199 38Q207 34 213.4 38.2Q214.4 42.8 213.2 46.2Q211.4 41.4 206 41.2Q201.6 41.6 199.4 45.6Z',
   square:'M199 38L213.2 37.4L213.2 40.6L199.4 41.2Z'}[fe.fr]
  if(fr)P(figHair,fr,'')
  if(fe.fr==='whiskers')L(figHair,.8,'M212 40Q214.4 44 213.6 48.6')
  if(fe.fr==='wispy')L(figHair,.7,'M211.8 40.4Q213.6 43 213.2 45.4M203 41.4Q202.4 44 203.2 46')
 }
 // eyes: a calm almond / phoenix opening with an upper lash line, a large dark iris and a catch-light, no hard lower rim
 const E={phoenix:[2.2,1.2,1],peach:[2.6,1.8,0],round:[2.6,1.9,0],narrow:[1.6,.9,1],sharp:[1.9,1,1.4],almond:[2.1,1.3,0]}[fe.eye]||[2.1,1.3,0]
 const et=E[0],eb=E[1],ey=50.4,eu=R(ey-2*et),ed=R(ey+2*eb)
 P('#f1e6dc','M204.2 50.6Q208.2 '+eu+' 212.4 50.2Q208.6 '+ed+' 204.2 50.6Z','')
 const iry=R((et+eb)*.47),icy=R(ey+(eb-et)*.47)
 o.push('<ellipse fill="#2e1e16" cx="209.2" cy="'+icy+'" rx="'+R(Math.min(1.9,iry*.85+.3))+'" ry="'+iry+'"/>')
 C('#120c0a',209.4,icy,R(iry*.5));C('#fff',209.9,R(icy-iry*.42),.55)
 L(skinD,.7,'M205.2 '+R(49.4-et*.5)+'Q208.4 '+R(eu-1.2)+' 211.6 '+R(49.4-et*.3),.45)
 L(k,1.6,'M203.8 50.8Q208.2 '+R(eu-.3)+' 212.6 50.2')
 if(E[2])L(k,1.1,'M204.4 50.5L'+R(204.4-1.6*E[2])+' '+R(50.5-1.3*E[2]))
 L(skinD,.7,'M205.6 51.3Q208.6 '+R(ed+.2)+' 211.8 50.8',.45)
 // brows: relaxed, shaped per hero; never a frown
 const bc=h.brow||(h.hair==='bald'?'#3a2a20':'#231a15')
 const bs={willow:[1.3,'M202.6 45.2Q207.6 42.6 213 43.8'],arched:[1.4,'M203 45.6Q207.4 41.8 212.6 43.6'],thick:[2.5,'M202.8 45Q208 42.4 213.2 44'],
  sword:[1.8,'M202.8 43.4Q208 43.2 213 44.8'],straight:[1.7,'M202.8 44.4Q208 43.6 212.8 44.2']}[fe.brow]||[1.6,'M203 45Q208 43 213 44.5']
 L(bc,bs[0],bs[1])
 if(fe.mark)C(fe.mark,212.3,41.6,.95)
 if(fe.scar==='brow')L('#e8c0b0',.9,'M205.4 41.4L207.4 47.4',.85)
 if(fe.scar==='cheek')L(figMix(h.skin,'#ffffff',.3),.9,'M203.6 56.4L207.2 60',.7)
 if(fe.scar==='chin')L(figMix(h.skin,'#ffffff',.3),.9,'M206.2 67L208.4 70.4',.75)
 // nose shadow, blush, small soft lips
 L(skinD,1,'M214.2 55.4Q216.2 57.4 214.8 58.2',.6)
 o.push('<ellipse fill="#d8786a" opacity="'+(h.fem?.26:.13)+'" cx="207.4" cy="59" rx="4.2" ry="2.6"/>')
 const lip=h.fem?'#c86e68':figMix(h.skin,'#8a4436',.35),mo=fe.mouth
 P(lip,'M210.2 63.6Q212.6 62.4 214.6 63.1Q214.4 65.2 212.2 65.5Q210.8 65.1 210.2 63.6Z','')
 L('#7a3a30',.8,mo==='smirk'?'M210 62.9Q212.4 64.1 214.4 63.5':mo==='stern'?'M210.2 63.8L214.4 63.6':mo==='calm'?'M210.4 63.9Q212.6 63.9 214.4 63.6':'M210.2 63.3Q212.4 64.1 214.4 63.6',.85)
 if(h.hair==='tail'){C(figHair,196,27,6);P(h.crown,'M190 30L191 22Q197 18 203 22L204 30Z');L('#d8d6d0',2,'M184 25L211 25');C(h.acc,212,25,2.2)}
 else if(h.hair==='tallbun'){
  P(figHair,'M188 34Q177 12 191 4Q207 -2 214 9Q217 22 206 32Z');L('#4a4652',1.3,'M190 22Q192 10 204 7',.9)
  L(h.crown,2,'M179 15L216 21');for(let j=0;j<3;j++)C('#f4eee2',215+j*.6,25+j*5,1.6)
  C(h.acc,206,30,3,' stroke="'+k+'" stroke-width="1"')
 }else if(h.hair==='loose'){C(figHair,197,28,6);P(h.crown,'M191 31L192 23Q197 20 202 23L203 31Z');L(figHair,2,'M186 25L208 26')}
 else if(h.hair==='lowbun'){
  o.push('<ellipse fill="'+figHair+'"'+S2+' cx="187" cy="63" rx="9" ry="7"/>')
  L(h.crown,2.2,'M172 54L203 71');C('#f4eee2',171,60,1.8);L(h.acc,2.4,'M181 60Q187 57 193 61')
 }else if(h.hair==='crown'){C(figHair,197,28,6);P(h.crown,'M188 32L189 17Q197 12 205 17L206 32Z');L('#f2ede2',2,'M181 24L213 24');L('#3a3836',1,'M192 18L192 31M201 18L201 31',.8)}
 else if(h.hair==='braid'){
  C(figHair,195,24,8);L('#5a3a24',3,'M188 30L202 30');L(h.crown,2,'M182 20L209 24')
  for(let j=0;j<7;j++)o.push('<ellipse fill="'+figHair+'"'+S+' stroke-width="1.2" cx="'+Math.round(186-j*2.2)+'" cy="'+(38+j*10)+'" rx="4" ry="6"/>')
 }else if(h.hair==='helm'){
  // domed iron helm with a brass brow band, a neck guard and a red plume knob
  P(h.crown,'M186 70Q178 56 186 46L193 47Q188 58 192 70Z')
  P(h.crown,'M185 47Q182 22 200 17Q218 16 220 38L218 44Q206 37 194 41Q189 44 188 50Z')
  L(figMix(h.crown,'#ffffff',.3),1.6,'M190 30Q196 21 208 20',.8)
  L(h.trim,3,'M186 45Q201 35 219 42');L(h.trim,2.4,'M200 17L201 8');C('#8a2a22',201,7,3.2,S+' stroke-width="1"')
 }
 if(h.beard){
  if(h.beardLong)P(h.beard,'M198 62Q205 71 215 63L216 68Q215 86 205 102Q199 88 196 72Z','')
  else P(h.beard,'M203 66Q208 70 214 66L214 70Q212 78 207 80Q203 74 203 66Z','')
  L(h.beard,1.8,'M206 62Q211 59.5 216 62')
 }
 // 9. weapon (behind the lead hand) and the lead sleeve; h.wrot turns the weapon about the lead hand for a pose
 const wAt=o.length
 if(h.weapon==='sword'){
  P('#e8ece6','M281 101L349 25L353 23L352 28L286 106Z',' stroke="'+k+'" stroke-width="1.4" stroke-linejoin="round"');L('#a9b4ae',1,'M283 104L350 26')
  L(k,7,'M252 132L280 104');L('#3a3030',5,'M252 132L280 104');L('#b08a4a',4,'M273 96L289 112');C('#b08a4a',251,133,3.4,S2)
  o.push(figFlow(250,136,30,26,4,h.acc,2.4,2.2))
 }else if(h.weapon==='fan'){
  const px=268,py=118,q=(t,a,b,c)=>Math.round((1-t)*(1-t)*a+2*t*(1-t)*b+t*t*c),in_=.42,pts=[]
  for(let j=0;j<=10;j++){const t=j/10;pts.push([q(t,212,294,356),q(t,26,-14,78)])}
  const I=pt=>[Math.round(px+(pt[0]-px)*in_),Math.round(py+(pt[1]-py)*in_)]
  P('#ece4d2','M212 26Q294 -14 356 78L'+I([356,78]).join(' ')+'Q'+Math.round(px+(294-px)*in_)+' '+Math.round(py+(-14-py)*in_)+' '+I([212,26]).join(' ')+'Z')
  L(k,1.5,'M244 66Q262 40 292 30M262 46Q256 34 266 20',.75)
  for(const [x,y] of [[292,30],[266,20],[278,40],[304,44],[256,36]])C(h.acc,x,y,3.4)
  for(const pt of pts)L('#4a3024',2,'M'+px+' '+py+'L'+I(pt).join(' '))
  for(const pt of pts)L(h.acc,1,'M'+I(pt).join(' ')+'L'+pt.join(' '),.55)
  L('#4a3024',4.5,'M'+px+' '+py+'L212 26M'+px+' '+py+'L356 78')
 }else if(h.weapon==='staff'){
  L(k,10,'M177 294L323 8');L('#b48a52',7,'M177 294L323 8');L('#8a6638',1.2,'M182 284L318 18',.7)
  L('#2a2624',8,'M178 292L186 276M322 10L314 26')
 }else if(h.weapon==='daggers'){
  P('#3e4650','M276 112L322 70L316 83L281 119Z',' stroke="'+k+'" stroke-width="1.4"');L('#c9ced0',1.2,'M279 113L320 73')
  L(k,7,'M260 126L277 112');L('#2a2220',5,'M260 126L277 112')
  P('#3e4650','M100 147L70 186L82 180L104 151Z',' stroke="'+k+'" stroke-width="1.4"');L('#c9ced0',1.2,'M98 150L73 183')
  L(k,6,'M106 138L101 148');L('#2a2220',4,'M106 138L101 148')
 }else if(h.weapon==='guqin'){
  P('#2a1a14','M149 141.6L312.5 111Q320 118 315.5 129L151 154.4Q146 148 149 141.6Z')
  L('#4a3428',4,'M154 145L311 117',.9)
  for(let j=0;j<7;j++){const d=-4.5+j*1.5;L('#ece4d2',.7,'M'+Math.round(162)+' '+(146.5+d).toFixed(1)+'L306 '+(121+d).toFixed(1),.85)}
  for(let j=0;j<13;j++)C('#f4eee2',Math.round(170+j*10.5),Math.round(156.5-j*1.8),.9)
  L(h.acc,2,'M152 152L147 176M154 152L151 177');L(h.acc,2.2,'M326 98Q334 113 326 128',.6);L(h.acc,1.8,'M338 90Q350 113 338 136',.35)
 }else if(h.weapon==='brush'){
  if(!h.wrot){P('#1b1a18','M334 40Q298 0 236 12Q290 12 328 48Z','');C('#1b1a18',226,18,2.4);C('#1b1a18',244,4,1.6);C('#1b1a18',214,10,1.3)}
  L(k,6,'M254 132L318 62');L('#3a3836',4,'M254 132L318 62')
  for(let j=1;j<5;j++){const x=254+j*12.8,y=132-j*14;L('#9a9892',1.4,'M'+Math.round(x-3)+' '+Math.round(y-3)+'L'+Math.round(x+3)+' '+Math.round(y+3))}
  L('#c9ced0',5,'M312 69L318 62');P('#1b1a18','M316 64Q326 48 336 38Q332 54 321 68Z');L(h.jade,2,'M254 132L250 150',.9)
 }else if(h.weapon==='dao'){
  P('#c9ced0','M278 100L346 26L353 30Q345 56 323 75Q301 96 288 112Z',' stroke="'+k+'" stroke-width="1.6" stroke-linejoin="round"')
  L('#8a9094',3,'M280 101L347 28');L('#eef2f2',1.1,'M290 108Q318 82 350 32',.8)
  for(let j=0;j<5;j++){const t=.14+j*.15;C('none',Math.round(280+67*t-4),Math.round(101-73*t-4),4.4,' stroke="#c9a24a" stroke-width="1.7"')}
  L(k,8,'M254 130L274 108');L('#3a2a20',6,'M254 130L274 108');o.push('<ellipse fill="#5a5450"'+S+' stroke-width="1.5" cx="276" cy="106" rx="8" ry="4" transform="rotate(48 276 106)"/>')
  o.push(figFlow(254,132,26,24,4,h.acc,2.2,2.4))
 }else if(h.weapon==='oar'){
  L(k,9,'M177 294L'+A(.8,0));L('#8a6a44',6,'M177 294L'+A(.8,0))
  P('#a8885a','M'+A(.74,0)+'Q'+A(.79,11)+' '+A(.85,11)+'L'+A(.99,9)+'Q'+A(1.02,0)+' '+A(.99,-9)+'L'+A(.85,-11)+'Q'+A(.79,-11)+' '+A(.74,0)+'Z')
  L('#6a5034',1.4,'M'+A(.79,0)+'L'+A(.98,0),.8);L(h.acc,3,'M'+A(.55,-5)+'L'+A(.55,5)+'M'+A(.57,-5)+'L'+A(.57,5))
 }else if(h.weapon==='bellstaff'){
  L(k,10,'M177 294L'+A(.9,0));L('#5a2a22',7,'M177 294L'+A(.9,0));L('#c9a24a',8,'M'+A(.88,0)+'L'+A(.91,0))
  const c=A(.955,0)
  o.push('<ellipse fill="none" stroke="'+k+'" stroke-width="5" cx="'+c.split(' ')[0]+'" cy="'+c.split(' ')[1]+'" rx="10" ry="13" transform="rotate(27 '+c+')"/>')
  o.push('<ellipse fill="none" stroke="#c9a24a" stroke-width="2.6" cx="'+c.split(' ')[0]+'" cy="'+c.split(' ')[1]+'" rx="10" ry="13" transform="rotate(27 '+c+')"/>')
  for(const [t,s] of [[.93,-10],[.93,10],[.98,-9],[.98,9]]){const q=A(t,s).split(' ');C('none',q[0],q[1],3.4,' stroke="#c9a24a" stroke-width="1.8"')}
  const b=A(.8,8).split(' '),bx_=+b[0],by=+b[1]
  L(k,1.4,'M'+bx_+' '+by+'L'+bx_+' '+(by+9))
  P('#b08a3a','M'+(bx_-7)+' '+(by+21)+'Q'+(bx_-7)+' '+(by+9)+' '+bx_+' '+(by+9)+'Q'+(bx_+7)+' '+(by+9)+' '+(bx_+7)+' '+(by+21)+'Z')
  C(k,bx_,by+23,2)
 }else if(h.weapon==='glaive'){
  L(k,10,'M177 294L'+A(.86,0));L('#2a2224',7,'M177 294L'+A(.86,0))
  // banner on the shaft, then the crescent blade, brass collar and a red tassel
  P(h.acc,'M'+A(.8,0)+'L236 58L246 76L234 94L'+A(.69,0)+'Z');L(h.trim,2,'M'+A(.8,0)+'L236 58M234 94L'+A(.69,0),.9)
  C(h.trim,262,76,3.6)
  P('#c9ced0','M'+A(.83,-4)+'Q'+A(.92,24)+' '+A(1.02,5)+'Q'+A(.95,5)+' '+A(.88,-5)+'Z',' stroke="'+k+'" stroke-width="1.6" stroke-linejoin="round"')
  L('#eef2f2',1.1,'M'+A(.86,6)+'Q'+A(.92,18)+' '+A(1,5),.8)
  L(k,9,'M'+A(.82,0)+'L'+A(.85,0));L('#c9a24a',7,'M'+A(.82,0)+'L'+A(.85,0))
  const t=A(.82,0).split(' ');o.push(figFlow(+t[0],+t[1],28,26,4,'#8a2a22',3,2.4))
 }
 if(h.wrot){const w=o.splice(wAt);w.unshift('<g transform="rotate('+h.wrot+' 268 116)">');w.push('</g>');if(h.wback)o.splice(headAt,0,...w);else o.push(...w)}
 o.push(g0)
 P(robe,'M206 92Q226 96 240 108L256 104L262 126Q252 132 244 144Q236 166 220 172Q207 170 210 150Q204 130 206 92Z')
 L(robeD,1.4,'M222 110Q228 140 220 168',.7)
 P(h.inner,'M256 104L262 126Q266 115 256 104Z','')
 L(h.trim,4,'M254 104L260 127')
 if(h.armor){
  P(h.armor,'M203 90Q230 84 246 104L238 120Q226 102 205 104Z')
  L(figMix(h.armor,k,.45),1.3,'M210 96Q226 94 240 108M212 101Q226 99 236 114',.8)
 }
 o.push('</g>')
 // lead hand over the grip
 P(h.skin,'M258 108Q268 103 276 109L279 121Q271 128 261 126Z')
 L(skinD,1.1,'M263 112L272 114M262 117L273 119M262 122L271 123')
 return '<svg viewBox="0 0 360 300" preserveAspectRatio="none">'+o.join('')+'</svg>'
}
// Hero portrait / in-run figure. Unknown indices fall back to hero 0 so a data entry can never get a blank figure.
function avatar(i){
 return figHero(figHeroes[i]?i:0)
}
// Action-shot profile portraits (1:1 WebP) for HUD, lobby cards, and recruit dialog.
// avatar(i) remains the SVG figure for Classic 2D in-run sprites and the full-body courtyard fallback.
const heroPortraits=['lin-yue','mei-lan','shen-wu','gu-feng','su-wanqing','lu-mo','yan-zhaoxue']
function heroPortrait(i){
 const slug=heroPortraits[+i]||heroPortraits[0]
 return '<img class="hero-portrait" src="assets/heroes/portraits/'+slug+'.webp" alt="" decoding="async" draggable="false">'
}
