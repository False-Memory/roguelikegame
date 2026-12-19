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
function avatar(i){
 let svg=fighter(false)
 if(!i)return svg
 const item=[null,
  '<path fill="#a63445" stroke="#fbca95" stroke-width="3" d="M263 122L207 29Q291 -13 354 83Z"/>'+Array.from({length:9},(_,j)=>'<path stroke="#ffdaac" stroke-width="2" d="M263 122L'+(211+j*17)+' '+(30-j*8+j*j*1.7)+'"/>').join(''),
  '<path stroke="#673724" stroke-width="12" d="M169 296L316 9"/><path stroke="#f9c360" stroke-width="6" d="M169 296L316 9"/><path stroke="#fff1ac" stroke-width="13" d="M169 296L184 266M301 39L316 9"/>',
  '<path fill="#e6e3f2" stroke="#2d2440" stroke-width="2" d="M262 116L318 66 313 79 268 124Z"/><path stroke="#c09351" stroke-width="6" d="M253 110L271 129"/>'+
  '<path fill="#e6e3f2" stroke="#2d2440" stroke-width="2" d="M70 166L20 214 31 216 77 173Z"/><path stroke="#c09351" stroke-width="6" d="M62 158L84 178"/>'][i]
 svg=svg.slice(0,svg.indexOf('<path fill="#f9f3d9"'))+item+svg.slice(svg.lastIndexOf('<path fill="#cca67e"'))
 const palette=[null,['#773249','#ea8695','#ecbc87'],['#9e5025','#f5bd55','#552421'],['#2b2340','#7a62a8','#d8d2e6']][i]
 if(i===2)svg=svg.slice(0,svg.indexOf('<circle cx="169"'))+'<path fill="#d49b58" d="M110 53L183 5 260 53Z"/><path d="M110 53L195 46 260 53 183 60Z"/>'+svg.slice(svg.indexOf('<path fill="#af3224"'))
 else svg=svg.replace('<circle cx="169"','<path d="M177 38Q144 10 113 68T15 112Q80 162 126 91L183 64"/><circle cx="169"')
 if(i===3)svg=svg.replace('</svg>','<path fill="#3a2d4f" d="M195 61L216 62 219 66 211 68 211 72 193 66Z"/></svg>')
 return svg.replaceAll('#204448',palette[0]).replaceAll('#45827b',palette[1]).replaceAll('#af3224',palette[2])
}
