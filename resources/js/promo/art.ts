// The artwork of the promo designs, drawn in code so that it needs no request.
// Each picture is 475 by 322. `id` keeps the gradients of two pictures apart.
import type { Look } from "./view";
import { hands } from "./time";

let box = "0 0 475 322";
let now = 0;
const poly = (n: number, R: number, r: number, cx: number, cy: number, a0 = 0) =>Array.from({length:n*2},(_,i)=>{const a=a0+i*Math.PI/n-Math.PI/2,q=i%2?r:R;return (cx+q*Math.cos(a)).toFixed(1)+','+(cy+q*Math.sin(a)).toFixed(1)}).join(' ');
const rnd = (s: number) => () =>(s=(s*16807)%2147483647)/2147483647;
const svg = (b: string, o = '') =>`<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"${o}>${b}</svg>`;
const grad = (id: string, stops: [number, string][], v = 1) =>`<linearGradient id="${id}" x1="0" y1="0" x2="${v?0:1}" y2="${v?1:0}">${stops.map(([o,c])=>`<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const hut = (x: number, y: number, s: number) =>`<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="14" cy="50" rx="62" ry="9" fill="#02241a" opacity=".6"/><path d="M-36 0V46Q0 56 36 46V0Z" fill="#d79a5b"/><path d="M8 0V51Q26 50 36 46V0Z" fill="#9c5f35"/><path d="M-10 52V18Q0 8 10 18V52Z" fill="#ffe08a"/><path d="M-54 8Q-22-22-3-62H3Q22-22 54 8Q0 24-54 8Z" fill="#7a4a22"/><path d="M-54 8Q-22-22-3-62H0Q-6-14-20 14Q-40 13-54 8Z" fill="#c08341"/><path d="M-32 11Q-14-20-2-50M14 13Q8-20 2-50M34 11Q16-18 3-48" stroke="#56310f" stroke-width="2" fill="none"/><circle cy="-64" r="5" fill="#e9b765"/></g>`;
const petal = (x: number, y: number, r: number, rot = 0) =>`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${r/50})">${[0,45,90,135,180,225,270,315].map(a=>`<g transform="rotate(${a})"><path d="M0-8C-17-20-15-46 0-50C15-46 17-20 0-8Z" fill="#ffc400"/><path d="M0-8C9-18 13-40 0-50C15-46 17-20 0-8Z" fill="#f09a00"/></g>`).join('')}<circle r="13" fill="#8a4300"/><circle cx="-3" cy="-3" r="8" fill="#c46a08"/></g>`;
const FID=['፩','፪','፫','፬','፭','፮','፯','፰','፱','፲','፲፩','፲፪'];
const ART: Record<string, (id: string) => string> = {
genna:u=>svg(`<defs>${grad(u+'a',[[0,'#3d0820'],[.55,'#a6162b'],[1,'#f27a3d']])}<radialGradient id="${u}b"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
<rect width="475" height="322" fill="url(#${u}a)"/>${[[40,40],[92,86],[140,30],[196,74],[402,38],[438,96],[60,132],[360,140]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3?1.8:2.8}" fill="#ffe7b0"/>`).join('')}
<circle cx="272" cy="86" r="118" fill="url(#${u}b)"/><path d="M272 86L262 246H282Z" fill="#ffe9a0" opacity=".35"/><polygon points="${poly(4,62,10,272,86)}" fill="#ffe08a"/><polygon points="${poly(4,34,9,272,86,Math.PI/4)}" fill="#ffc94d"/><circle cx="272" cy="86" r="9" fill="#fffbe6"/>
<path d="M0 214Q70 168 150 202T310 190T475 204V322H0Z" fill="#7a1430"/><path d="M0 244Q110 200 230 236T475 222V322H0Z" fill="#4a0f2a"/><path d="M0 274Q120 228 250 262T475 250V322H0Z" fill="#0a4a35"/>
${hut(372,226,.72)}${hut(196,236,.82)}${hut(88,244,1.12)}<path d="M0 306Q150 280 300 300T475 292V322H0Z" fill="#053b29"/>`),
adey:u=>svg(`<defs>${grad(u+'a',[[0,'#4fb3ec'],[1,'#e9f7d2']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<circle cx="372" cy="74" r="58" fill="#fff3b8" opacity=".6"/><circle cx="372" cy="74" r="38" fill="#fffbe2"/>
<g fill="#fff"><ellipse cx="96" cy="58" rx="46" ry="15"/><ellipse cx="124" cy="46" rx="30" ry="17"/><ellipse cx="236" cy="96" rx="34" ry="10"/></g>
<path d="M0 190Q90 118 190 172T360 150T475 168V322H0Z" fill="#8cc5a0"/><path d="M0 222Q120 160 260 208T475 190V322H0Z" fill="#4f9c4e"/><path d="M0 256Q150 212 300 240T475 232V322H0Z" fill="#2d7432"/>
${(r=>Array.from({length:34},()=>{const x=r()*475,y=228+r()*34;return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(2+r()*3).toFixed(1)}" fill="#ffd21f"/>`}).join(''))(rnd(77))}
<g stroke="#1b5423" stroke-width="7" fill="none" stroke-linecap="round"><path d="M96 222Q104 280 92 330"/><path d="M226 184Q218 260 236 330"/><path d="M352 214Q362 270 350 330"/><path d="M432 268V330"/><path d="M164 278V330"/><path d="M294 280V330"/></g>
<g fill="#1f6128"><path d="M99 262Q134 236 150 252Q130 276 99 270Z"/><path d="M224 246Q188 226 178 244Q196 264 225 256Z"/><path d="M357 262Q390 240 402 254Q386 276 358 270Z"/></g>
${petal(164,276,34,10)}${petal(294,282,32,24)}${petal(432,266,38,5)}${petal(96,212,64,12)}${petal(352,206,58,30)}${petal(226,172,72,0)}${petal(20,292,48,20)}`),
match:u=>svg(`<defs>${grad(u+'a',[[0,'#041a2c'],[1,'#0f6a55']])}<radialGradient id="${u}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#eef2f0"/><stop offset="1" stop-color="#93a8a0"/></radialGradient><clipPath id="${u}c"><circle r="62"/></clipPath></defs>
<rect width="475" height="322" fill="url(#${u}a)"/><g fill="#eafff4" opacity=".14"><path d="M52 46L0 250H250Z"/><path d="M428 46L230 250H475V200Z"/></g>
<path d="M0 142Q237 112 475 142V206H0Z" fill="#082a33"/>${(r=>Array.from({length:190},()=>{const x=r()*475,y=138+r()*58;return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.6" fill="${['#ffd75e','#d9ff5a','#f2fff6','#e0475b','#3fa06b'][Math.floor(r()*5)]}" opacity=".8"/>`}).join(''))(rnd(31))}
<rect y="200" width="475" height="122" fill="#139a4e"/>${[0,1,2,3,4].map(i=>`<path d="M${i*110-40} 322L${i*70+75} 200H${i*70+110}L${i*110+15} 322Z" fill="#0d8442"/>`).join('')}<path d="M0 206H475" stroke="#eafff4" stroke-width="3"/>
${[[52,46],[428,46]].map(([x,y])=>`<path d="M${x-3} ${y}H${x+3}L${x+6} 170H${x-6}Z" fill="#8aa39c"/><rect x="${x-34}" y="${y-28}" width="68" height="36" rx="4" fill="#23404a"/>${[0,1,2,3].map(i=>[0,1].map(j=>`<circle cx="${x-24+i*16}" cy="${y-18+j*16}" r="6" fill="#fdffe2"/>`).join('')).join('')}`).join('')}
<g stroke="#dff5ea" stroke-width="1.3" opacity=".75" fill="none">${Array.from({length:14},(_,i)=>`<path d="M${192+i*17} 108L${202+i*15.6} 226"/>`).join('')}${Array.from({length:8},(_,i)=>`<path d="M192 ${108+i*16}H422"/>`).join('')}</g>
<path d="M189 242V104H425V242" stroke="#fff" stroke-width="9" fill="none" stroke-linejoin="round"/><path d="M193 242V108H421" stroke="#a9c2b8" stroke-width="2" fill="none"/>
<ellipse cx="142" cy="294" rx="70" ry="11" fill="#06361d" opacity=".6"/><g transform="translate(130 230) rotate(-12)"><circle r="62" fill="url(#${u}b)"/><g clip-path="url(#${u}c)" fill="#13201b"><polygon points="${Array.from({length:5},(_,i)=>{const a=i*1.2566-1.5708;return (22*Math.cos(a)).toFixed(1)+','+(22*Math.sin(a)).toFixed(1)}).join(' ')}"/>${Array.from({length:5},(_,i)=>`<g transform="rotate(${i*72})"><path d="M0-22V-44" stroke="#13201b" stroke-width="3"/><path d="M-19-64L-13-46L0-42L13-46L19-64Z"/><path d="M13-46L30-37M-13-46L-30-37" stroke="#13201b" stroke-width="3"/></g>`).join('')}</g></g>`),
clock:u=>svg(`<rect width="475" height="322" fill="#ff8a3c"/>${Array.from({length:12},(_,i)=>`<path d="M237 176L${237+420*Math.cos(i*.5236)} ${176+420*Math.sin(i*.5236)}L${237+420*Math.cos(i*.5236+.26)} ${176+420*Math.sin(i*.5236+.26)}Z" fill="#ffa14f"/>`).join('')}
<ellipse cx="240" cy="304" rx="128" ry="12" fill="#b5470c"/><path d="M150 262L126 304H152L178 280Z" fill="#083a40"/><path d="M324 262L348 304H322L296 280Z" fill="#083a40"/>
<path d="M190 48Q237 2 284 48" stroke="#083a40" stroke-width="11" fill="none"/><g transform="rotate(-34 237 176)"><path d="M190 58A47 40 0 0 1 284 58Z" fill="#ffd257"/><path d="M237 18A47 40 0 0 1 284 58H237Z" fill="#dd9d1f"/></g><g transform="rotate(34 237 176)"><path d="M190 58A47 40 0 0 1 284 58Z" fill="#ffd257"/><path d="M237 18A47 40 0 0 1 284 58H237Z" fill="#dd9d1f"/></g>
<circle cx="237" cy="176" r="118" fill="#0c4f56"/><path d="M237 58A118 118 0 0 1 237 294A132 132 0 0 0 237 58Z" fill="#083a40"/><circle cx="237" cy="176" r="101" fill="#fff6e4"/><path d="M165 105A101 101 0 0 1 308 105A112 112 0 0 0 165 105Z" fill="#e8d6b4"/>
<g font-family="'Noto Sans Ethiopic',sans-serif" font-weight="800" font-size="21" fill="#54200c" text-anchor="middle">${FID.map((n,i)=>{const a=(i+1)*Math.PI/6;return `<text x="${(237+80*Math.sin(a)).toFixed(1)}" y="${(183.5-80*Math.cos(a)).toFixed(1)}">${n}</text>`}).join('')}</g>
<g class="hh" transform="rotate(${hands(now)[0]} 237 176)"><path d="M231 186L233 126H241L243 186Z" fill="#54200c"/></g><g class="mh" transform="rotate(${hands(now)[1]} 237 176)"><path d="M233 190L235 100H239L241 190Z" fill="#d1380c"/></g><circle cx="237" cy="176" r="9" fill="#54200c"/><circle cx="237" cy="176" r="3.5" fill="#ffd257"/>`),
ticket:u=>svg(`<defs>${grad(u+'a',[[0,'#0a1a35'],[1,'#1c4c86']])}${grad(u+'b',[[0,'#ffe58a'],[1,'#f0aa22']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<g fill="#6fa8e6" opacity=".16"><path d="M237 262L60 0H170Z"/><path d="M237 262L210 0H290Z"/><path d="M237 262L330 0H440Z"/></g>
${(r=>Array.from({length:44},()=>`<rect x="${(r()*465).toFixed(0)}" y="${(r()*250).toFixed(0)}" width="${(5+r()*6).toFixed(0)}" height="${(4+r()*9).toFixed(0)}" rx="1.5" fill="${['#ffd75e','#2ed089','#ef5067','#f4f8ff'][Math.floor(r()*4)]}" transform="rotate(${(r()*70-35).toFixed(0)} 237 160)"/>`).join(''))(rnd(9))}
<g transform="translate(237 138) rotate(-9)"><path d="M-138-62H64A11 11 0 0 0 86-62H138V-14A14 14 0 0 0 138 14V62H86A11 11 0 0 0 64 62H-138V14A14 14 0 0 0-138-14Z" fill="#a8690c" transform="translate(5 8)"/><path d="M-138-62H64A11 11 0 0 0 86-62H138V-14A14 14 0 0 0 138 14V62H86A11 11 0 0 0 64 62H-138V14A14 14 0 0 0-138-14Z" fill="url(#${u}b)"/><path d="M75-46V48" stroke="#a8690c" stroke-width="3" stroke-dasharray="6 6"/><rect x="-116" y="-48" width="172" height="96" rx="6" fill="none" stroke="#a8690c" stroke-width="2.5"/><text x="-30" y="21" text-anchor="middle" font-family="'Noto Serif Ethiopic','Noto Sans Ethiopic',serif" font-weight="800" font-size="60" fill="#0a1a35">ቦነስ</text><polygon points="${poly(5,20,9,107,0)}" fill="#0a1a35"/></g>
<ellipse cx="240" cy="312" rx="140" ry="10" fill="#061124"/><path d="M130 226H344V306Q344 312 338 312H136Q130 312 130 306Z" fill="#14935a"/><path d="M286 226H344V306Q344 312 338 312H286Z" fill="#0c6e42"/><path d="M118 208H356V234H118Z" fill="#1bb56f"/><path d="M286 208H356V234H286Z" fill="#118551"/><rect x="220" y="208" width="34" height="104" fill="#d92f48"/><rect x="242" y="208" width="12" height="104" fill="#a81c33"/>`)};

const brolly = (x: number, y: number, s: number, a: string, b: string, c: string) =>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3-70H3V150H-3Z" fill="#8a5a1c"/><path d="M0-70H3V150H0Z" fill="#5f3b0f"/><path d="M-92 6Q-84-66 0-72Q84-66 92 6Q61-10 31 4Q0-12-31 4Q-61-10-92 6Z" fill="${a}"/><path d="M0-72Q84-66 92 6Q61-10 31 4Q22-46 0-72Z" fill="${b}"/><path d="M0-72Q-22-46-31 4Q0-12 31 4Q22-46 0-72Z" fill="${c}"/><path d="M-92 6Q-61-10-31 4Q0-12 31 4Q61-10 92 6V16Q61 0 31 14Q0-2-31 14Q-61 0-92 16Z" fill="#ffd24a"/>${Array.from({length:19},(_,i)=>{const X=-90+i*10,Y=12-6*Math.abs(Math.sin((X+92)/61.4*Math.PI))-1;return `<path d="M${X} ${Y.toFixed(1)}v13" stroke="${i%2?'#e9a91c':'#ffd24a'}" stroke-width="4" stroke-linecap="round"/>`}).join('')}<path d="M-62-34Q-46-52-26-58M62-34Q46-52 26-58" stroke="#ffd24a" stroke-width="3" fill="none"/><circle cy="-32" r="8" fill="#ffd24a"/><circle cy="-32" r="3.5" fill="${a}"/><path d="M-7-72Q0-94 7-72Z" fill="#ffd24a"/><path d="M-2.5-116H2.5V-107H9V-102H2.5V-86H-2.5V-102H-9V-107H-2.5Z" fill="#fff0b5"/></g>`;
const candle = (x: number, y: number, h: number) =>`<g transform="translate(${x} ${y})"><circle cy="${-h-18}" r="40" fill="#ffe39a" opacity=".22"/><circle cy="${-h-18}" r="22" fill="#ffe39a" opacity=".35"/><path d="M-8 0V${-h}H8V0Z" fill="#fff3d6"/><path d="M1 0V${-h}H8V0Z" fill="#e3bd86"/><path d="M0 ${-h}v-8" stroke="#3a1a10" stroke-width="2.5"/><path d="M0 ${-h-36}Q12 ${-h-18} 0 ${-h-5}Q-12 ${-h-18} 0 ${-h-36}Z" fill="#ff9d2e"/><path d="M0 ${-h-25}Q6 ${-h-15} 0 ${-h-7}Q-6 ${-h-15} 0 ${-h-25}Z" fill="#fff6cf"/></g>`;
const coin = (x: number, y: number, r: number, rot = 0, q = 1) =>`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${q} 1)"><circle cx="${(r*.12).toFixed(1)}" cy="${(r*.1).toFixed(1)}" r="${r}" fill="#a8620a"/><circle r="${r}" fill="#ffc531"/><path d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${r*1.25} ${r*1.25} 0 0 0 0 ${-r}Z" fill="#eda013"/><circle r="${(r*.78).toFixed(1)}" fill="none" stroke="#b8720c" stroke-width="${(r*.06).toFixed(1)}"/><text y="${(r*.24).toFixed(1)}" text-anchor="middle" font-family="'Noto Sans Ethiopic',sans-serif" font-weight="800" font-size="${(r*.68).toFixed(1)}" fill="#7a4304">ብር</text><path d="M${(-r*.62).toFixed(1)} ${(-r*.5).toFixed(1)}A${(r*.8).toFixed(1)} ${(r*.8).toFixed(1)} 0 0 1 ${(-r*.1).toFixed(1)} ${(-r*.8).toFixed(1)}" stroke="#fff3bf" stroke-width="${(r*.08).toFixed(1)}" fill="none" stroke-linecap="round"/></g>`;
Object.assign(ART, {
timket:(u:string)=>svg(`<defs>${grad(u+'a',[[0,'#2a9fd8'],[1,'#d7f3f5']])}${grad(u+'b',[[0,'#1c93bd'],[1,'#07527c']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<circle cx="82" cy="58" r="52" fill="#fff6c9" opacity=".5"/><circle cx="82" cy="58" r="32" fill="#fffbe4"/><g fill="#fff" opacity=".9"><ellipse cx="410" cy="44" rx="50" ry="12"/><ellipse cx="386" cy="34" rx="28" ry="14"/></g>
<path d="M0 196Q80 146 170 184T340 168T475 186V240H0Z" fill="#6fb48e"/><path d="M0 214Q120 186 250 208T475 204V250H0Z" fill="#3a8a66"/>
<rect y="236" width="475" height="86" fill="url(#${u}b)"/><path d="M0 236H475V244H0Z" fill="#e8d3a2"/><path d="M0 244H475V249H0Z" fill="#a88a55"/>
<g opacity=".35"><ellipse cx="112" cy="276" rx="66" ry="10" fill="#d1254a"/><ellipse cx="242" cy="284" rx="86" ry="12" fill="#17885a"/><ellipse cx="380" cy="276" rx="66" ry="10" fill="#7b2fa0"/></g>
<g stroke="#bfeaf5" stroke-width="3" stroke-linecap="round" opacity=".8"><path d="M30 268h44M150 262h30M196 302h64M300 266h36M404 300h46M88 306h32M330 294h22"/></g>
${brolly(112,138,.8,'#d1254a','#8f1230','#ea4a68')}${brolly(380,136,.8,'#7b2fa0','#4c1669','#9a4fc0')}${brolly(243,122,1.12,'#17885a','#0b5a3a','#2aab74')}
<g fill="#fff">${(r=>Array.from({length:22},()=>{const x=120+r()*250,y=250-r()*56,q=2+r()*4;return `<path d="M${x.toFixed(0)} ${(y-q*2).toFixed(0)}q${q.toFixed(1)} ${(q*2).toFixed(1)} 0 ${(q*3).toFixed(1)}q${(-q).toFixed(1)} ${(-q).toFixed(1)} 0 ${(-q*3).toFixed(1)}Z" opacity=".9"/>`}).join(''))(rnd(21))}</g>`),
fasika:(u:string)=>svg(`<defs>${grad(u+'a',[[0,'#3c1552'],[.6,'#b0457a'],[1,'#ffc46b']])}<clipPath id="${u}c"><path d="M-74 0Q-66 62-46 78H46Q66 62 74 0Z"/></clipPath><clipPath id="${u}d"><path d="M-78 0Q-60-50-10-84H10Q60-50 78 0Z"/></clipPath></defs><rect width="475" height="322" fill="url(#${u}a)"/>
<g fill="#ffe9a8" opacity=".2">${Array.from({length:9},(_,i)=>{const a=Math.PI+(i+.5)*Math.PI/9;return `<path d="M237 250L${(237+430*Math.cos(a-.07)).toFixed(0)} ${(250+430*Math.sin(a-.07)).toFixed(0)}L${(237+430*Math.cos(a+.07)).toFixed(0)} ${(250+430*Math.sin(a+.07)).toFixed(0)}Z"/>`}).join('')}</g><circle cx="237" cy="238" r="112" fill="#ffe08a" opacity=".55"/><circle cx="237" cy="238" r="86" fill="#fff0b8" opacity=".7"/>
<path d="M0 236Q110 204 237 230T475 226V322H0Z" fill="#5a1f4e"/><path d="M0 262Q140 242 280 262T475 256V322H0Z" fill="#3d7a37"/><path d="M0 284Q160 268 300 284T475 280V322H0Z" fill="#2b5e2b"/>
<g stroke="#7fc05a" stroke-width="3" stroke-linecap="round">${(r=>Array.from({length:46},()=>{const x=r()*475,y=272+r()*46,d=r()*16-8;return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l${d.toFixed(0)} -10"/>`}).join(''))(rnd(5))}</g>
<ellipse cx="240" cy="300" rx="104" ry="11" fill="#1c3d1c" opacity=".7"/>
<g transform="translate(237 178)"><path d="M-30 76Q-20 104-56 122H56Q20 104 30 76Z" fill="#d9963f"/><path d="M6 76H30Q20 104 56 122H14Z" fill="#a8641f"/><path d="M-41 108H41L50 116H-50Z" fill="#b3253c"/>
<path d="M-74 0Q-66 62-46 78H46Q66 62 74 0Z" fill="#e9b25a"/><g clip-path="url(#${u}c)"><path d="M-80 14l10 12 10-12 10 12 10-12 10 12 10-12 10 12 10-12 10 12 10-12 10 12 10-12 10 12 10-12 10 12 10-12v14l-10 12-10-12-10 12-10-12-10 12-10-12-10 12-10-12-10 12-10-12-10 12-10-12-10 12-10-12-10 12-10-12Z" fill="#b3253c"/><path d="M-80 54H80V62H-80Z" fill="#17885a"/><path d="M24-4H80V84H8Q26 40 24-4Z" fill="#6b3208" opacity=".3"/></g>
<path d="M-78 0Q-60-50-10-84H10Q60-50 78 0Z" fill="#e9b25a"/><g clip-path="url(#${u}d)"><path d="M-80-14l10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10v12H-80Z" fill="#17885a"/><path d="M-70-44H70V-35H-70Z" fill="#b3253c"/><path d="M-60-60H60V-55H-60Z" fill="#5a1f6e"/><path d="M12-90Q50-40 40 4H90V-90Z" fill="#6b3208" opacity=".3"/></g><rect x="-80" y="-4" width="160" height="9" rx="4" fill="#f6cd80"/><circle cy="-90" r="9" fill="#b3253c"/><circle cx="-2" cy="-92" r="4" fill="#e4607a"/></g>
${candle(104,294,92)}${candle(140,302,62)}${candle(372,294,92)}${candle(338,302,62)}`),
meskel:(u:string)=>svg(`<defs>${grad(u+'a',[[0,'#1d0b2b'],[.65,'#7a2413'],[1,'#e0661c']])}<radialGradient id="${u}b"><stop offset="0" stop-color="#ffd66b" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a1f" stop-opacity="0"/></radialGradient></defs><rect width="475" height="322" fill="url(#${u}a)"/>
${[[36,40],[88,82],[134,28],[408,36],[446,92],[340,30],[50,130],[430,140]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3?1.8:2.6}" fill="#ffe7b0"/>`).join('')}
<circle cx="237" cy="206" r="176" fill="url(#${u}b)"/><path d="M0 268Q120 246 240 264T475 256V322H0Z" fill="#3a1410"/><ellipse cx="237" cy="294" rx="138" ry="13" fill="#1b0806"/>
<g fill="#ff7a1a"><path d="M237 92C296 150 338 196 322 292H152C136 214 176 178 188 138C204 166 214 164 222 150C230 134 234 118 237 92Z"/></g><path d="M240 128C280 176 308 212 296 292H178C164 232 194 206 204 176C216 200 226 196 230 180C236 162 240 148 240 128Z" fill="#ffb52e"/>
<g stroke-linecap="round" stroke-width="9">${([[-96,'#5f3414'],[96,'#3f1f0a'],[-66,'#7a4a1f'],[66,'#4f290e'],[-34,'#8f5a28'],[34,'#5f3414'],[0,'#7a4a1f']] as [number,string][]).map(([d,c])=>`<path d="M${237+d} 294L${237+d*.05} 112" stroke="${c}"/>`).join('')}</g>
<path d="M192 220Q237 236 282 220L286 234Q237 252 188 234Z" fill="#2f7a35"/><path d="M212 166Q237 176 262 166L265 178Q237 190 209 178Z" fill="#2f7a35"/>
<path d="M231 46H243V66H263V78H243V116H231V78H211V66H231Z" fill="#ffe08a"/><path d="M238 46H243V66H263V78H243V116H238Z" fill="#dd9d1f"/>
<path d="M210 292C196 262 214 250 214 228C230 244 232 254 238 240C250 256 268 262 260 292Z" fill="#fff0a8"/>
${petal(200,230,22,8)}${petal(237,238,24,20)}${petal(274,230,22,0)}${petal(222,176,15,0)}${petal(252,176,15,30)}${petal(66,286,34,10)}${petal(116,302,24,30)}${petal(410,284,36,0)}${petal(362,304,24,16)}${petal(22,308,24,5)}${petal(456,310,24,25)}
<g fill="#ffd66b">${(r=>Array.from({length:26},()=>`<circle cx="${(120+r()*240).toFixed(0)}" cy="${(30+r()*150).toFixed(0)}" r="${(1.5+r()*2).toFixed(1)}"/>`).join(''))(rnd(13))}</g>`),
coffee:(u:string)=>svg(`<defs>${grad(u+'a',[[0,'#ff9a62'],[1,'#ffd9a0']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/><circle cx="330" cy="104" r="78" fill="#fff0c9" opacity=".75"/>
<g fill="#e8713f" opacity=".45"><path d="M0 190Q90 150 200 184T475 172V322H0Z"/></g><path d="M0 238H475V322H0Z" fill="#7a2e12"/><path d="M0 238H475V248H0Z" fill="#a84a20"/>
<g stroke="#5a1f0a" stroke-width="2" opacity=".5"><path d="M0 276H475M80 248L50 322M200 248L190 322M320 248L334 322M430 248L460 322"/></g>
<ellipse cx="196" cy="292" rx="150" ry="13" fill="#3a1206" opacity=".6"/><path d="M52 254H372V278H52Z" fill="#c98138"/><path d="M52 270H372V278H52Z" fill="#8a4f18"/><path d="M70 278V300H86V278ZM338 278V300H354V278Z" fill="#8a4f18"/>
<g fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"><path d="M150 44Q134 28 150 14T148-10"/><path d="M174 40Q160 22 176 6"/></g>
<g transform="translate(160 172)"><path d="M46-34Q96-52 84 8Q78 34 52 34" fill="none" stroke="#1d0d08" stroke-width="13"/><path d="M-44 14L-96-34L-86-44L-34-14Z" fill="#2b1410"/><path d="M-15-112H15L20-58Q74-34 66 28Q58 82 0 82Q-58 82-66 28Q-74-34-20-58Z" fill="#2b1410"/><path d="M4-112H15L20-58Q74-34 66 28Q58 82 0 82Q44 60 42 14Q40-34 6-58Z" fill="#120604"/><path d="M-18-112H18V-100H-18Z" fill="#4a2a20"/><path d="M-10-134H10L14-112H-14Z" fill="#d9963f"/><path d="M-50 8Q0 26 50 8" stroke="#d9963f" stroke-width="5" fill="none"/><path d="M-52 22l12 9 12-7 12 9 12-7 12 9 12-7 12 7 12-9" stroke="#d9963f" stroke-width="4" fill="none" stroke-linejoin="round"/><path d="M-46-20Q-40-38-24-46" stroke="#8a6257" stroke-width="6" fill="none" stroke-linecap="round"/></g>
${[[268,'#b3253c'],[326,'#17885a']].map(([x,c])=>`<g transform="translate(${x} 254)"><path d="M-24-42H24Q22-6 10-3H-10Q-22-6-24-42Z" fill="#fffaf0"/><path d="M6-42H24Q22-6 10-3H0Q10-14 6-42Z" fill="#e3cdb0"/><path d="M-23-30Q0-24 23-30L22-20Q0-14-22-20Z" fill="${c}"/><ellipse cy="-42" rx="24" ry="6" fill="#fffaf0"/><ellipse cy="-42" rx="19" ry="4" fill="#3a1608"/><path d="M-12 0H12V-4H-12Z" fill="#e3cdb0"/><path d="M-6-54Q-14-66-4-76M8-54Q0-68 10-80" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/></g>`).join('')}
<g transform="translate(416 268)"><path d="M-44-10H44Q36 26 0 26Q-36 26-44-10Z" fill="#d9963f"/><path d="M10-10H44Q36 26 0 26Q20 10 10-10Z" fill="#a8641f"/><path d="M-40 2L38 2" stroke="#b3253c" stroke-width="5"/>${[[-30,-14],[-14,-20],[4,-22],[22,-18],[33,-12],[-22,-28],[-4,-34],[14,-32],[-8,-10],[14,-10]].map(([x,y])=>`<g transform="translate(${x} ${y})"><circle cx="-5" r="7" fill="#fff"/><circle cx="5" cy="-2" r="7.5" fill="#fffdf4"/><circle cy="5" r="6" fill="#f3e2c0"/><circle r="2.5" fill="#f0b94a"/></g>`).join('')}</g>`),
cash:(u:string)=>svg(`<defs><radialGradient id="${u}a" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="#ff5a3c"/><stop offset="1" stop-color="#8f0a18"/></radialGradient></defs><rect width="475" height="322" fill="url(#${u}a)"/><g fill="#ffd257" opacity=".16">${Array.from({length:14},(_,i)=>{const a=i*Math.PI/7;return `<path d="M237 178L${(237+460*Math.cos(a)).toFixed(0)} ${(178+460*Math.sin(a)).toFixed(0)}L${(237+460*Math.cos(a+.2)).toFixed(0)} ${(178+460*Math.sin(a+.2)).toFixed(0)}Z"/>`}).join('')}</g>
<ellipse cx="237" cy="300" rx="168" ry="13" fill="#4a0510" opacity=".6"/>
${[[-26,-14],[20,10],[-4,-2]].map(([r,x],i)=>`<g transform="translate(${237+x} ${150-i*4}) rotate(${r})"><path d="M-104-50H104V50H-104Z" fill="#0b5a35" transform="translate(5 6)"/><path d="M-104-50H104V50H-104Z" fill="${['#17885a','#1d9a66','#26ad76'][i]}"/><path d="M-94-40H94V40H-94Z" fill="none" stroke="#c9f2d8" stroke-width="3"/><circle r="29" fill="#c9f2d8"/><text y="11" text-anchor="middle" font-family="'Noto Sans Ethiopic',sans-serif" font-weight="800" font-size="27" fill="#0b5a35">ብር</text><circle cx="-72" r="9" fill="#c9f2d8"/><circle cx="72" r="9" fill="#c9f2d8"/></g>`).join('')}
${[[118,0],[172,0],[226,0],[280,0],[334,0],[145,1],[199,1],[253,1],[307,1],[172,2],[280,2]].map(([x,l])=>`<g transform="translate(${x+12} ${288-l*17})"><path d="M-29-8V6Q0 20 29 6V-8Z" fill="#c07a0c"/><path d="M6 0V14Q22 12 29 6V-8Z" fill="#94590a"/><ellipse cy="-8" rx="29" ry="10" fill="#ffc531"/><ellipse cy="-8" rx="20" ry="6" fill="none" stroke="#b8720c" stroke-width="2"/></g>`).join('')}
${coin(70,92,34,-18)}${coin(410,84,38,16)}${coin(238,48,30,6)}${coin(40,214,24,20,.7)}${coin(436,206,28,-14,.75)}${coin(134,36,18,30,.6)}${coin(334,30,20,-20,.8)}${coin(92,282,30,-8)}${coin(392,284,32,10)}`)
});

/** The picture of the notice: a shield that lets the paper plane of the new account through. */
ART.notice = (u) =>
    svg(`<defs>${grad(u + "a", [[0, "#0b2f52"], [1, "#1577b8"]])}${grad(u + "b", [[0, "#ffe58a"], [1, "#f0aa22"]])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<g fill="#8fd0ff" opacity=".12"><circle cx="237" cy="160" r="210"/><circle cx="237" cy="160" r="158"/></g><circle cx="237" cy="160" r="112" fill="#8fd0ff" opacity=".16"/>
<g transform="translate(62 -18) scale(.86)" opacity=".95"><circle cx="74" cy="92" r="36" fill="#c8d6e2"/><path d="M54 92L92 74L84 112L72 102L66 110L66 98Z" fill="#7b8fa1"/><path d="M46 64L102 120M102 64L46 120" stroke="#e5383b" stroke-width="9" stroke-linecap="round"/></g>
<g transform="translate(237 164)"><path d="M0-112Q46-84 92-82V-8Q88 62 0 106Q-88 62-92-8V-82Q-46-84 0-112Z" fill="#a8690c" transform="translate(5 7)"/><path d="M0-112Q46-84 92-82V-8Q88 62 0 106Q-88 62-92-8V-82Q-46-84 0-112Z" fill="url(#${u}b)"/><path d="M0-92Q38-70 76-67V-8Q72 48 0 86Q-72 48-76-8V-67Q-38-70 0-92Z" fill="#0b4a7a"/>
<path d="M-54 2L52-44L36 46L4 22L-14 42L-16 12Z" fill="#fff"/><path d="M-16 12L52-44L4 22L-14 42Z" fill="#c9e4f7"/></g>
<g transform="translate(330 246)"><circle r="33" fill="#0a7a3f"/><circle r="33" fill="none" stroke="#fff" stroke-width="5"/><path d="M-14 1L-4 12L16-11" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
<g fill="#ffe58a"><circle cx="392" cy="70" r="4"/><circle cx="420" cy="116" r="2.6"/><circle cx="366" cy="42" r="2.6"/><circle cx="60" cy="214" r="3"/><circle cx="106" cy="252" r="2.4"/></g>`);

/** The part of each picture that the widget shows: on phones, and on wider screens. */
const CROP: Record<string, [string, string]> = {
    ticket: ["95 56 290 200", "40 40 400 230"],
    genna: ["180 8 250 172", "95 14 365 250"],
    adey: ["130 96 270 186", "120 90 355 210"],
    match: ["20 100 330 215", "60 92 390 222"],
    clock: ["120 54 236 164", "60 40 360 256"],
    timket: ["110 0 270 200", "20 0 440 280"],
    fasika: ["130 70 216 200", "84 72 306 236"],
    meskel: ["120 36 236 176", "96 12 290 290"],
    coffee: ["50 20 290 290", "50 20 290 290"],
    cash: ["100 50 274 190", "60 20 360 290"],
};

let count = 0;
function draw(name: string, view: string, time: number, attributes = ""): string {
    box = view;
    now = time;
    return ART[name]("k" + ++count).replace("<svg", "<svg" + attributes);
}

/** Text that is safe inside HTML and inside its attributes. */
export const esc = (value: unknown) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

const own = (image: string) => `<img src="${esc(image)}" alt="">`;

/** The whole picture of a design, or of the notice. */
export const picture = (look: Pick<Look, "art" | "image">, time: number) =>
    look.image ? own(look.image) : draw(look.art, "0 0 475 322", time);

/** The picture beside the text of the widget. `alone` is a message without a code or countdown. */
export function crop(look: Look, time: number, alone: boolean): string {
    if (look.image) return own(look.image);
    const [phone, wide] = CROP[look.art];
    if (alone && look.art === "ticket")
        return draw(
            "ticket",
            "95 0 290 322",
            time,
            ' style="background:#0a1a35"',
        ).replace("xMidYMid slice", "xMidYMax meet");
    if (alone) return draw(look.art, wide, time);
    return draw(look.art, phone, time, ' class="m"') + draw(look.art, wide, time, ' class="d"');
}
