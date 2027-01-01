/**
 * The artwork of the football and holiday designs, and of the announcements.
 * Like the first ten it is 475 by 322. `tall` pictures go on above and below
 * that, for the phone widget without a code.
 */
import { ACT } from "./acts.js";
import { grad, petal, poly, rnd, svg, year } from "./art-kit.js";
export const MORE = {};
/** The part that the widget shows: on phones, on wider screens, and on phones without a code. */
export const CROPS = {};
/** A picture made for a design. Its lettering is part of it. */
const stadium = (scene) => () => svg(`<image href="${scene}" width="475" height="322" preserveAspectRatio="none"/>`);
// prettier-ignore
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/* a fan seen from behind: hair, neck and a jacket in the club's colour */
// prettier-ignore
const fan = (x, y, s, c, hair) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-92 190Q-96 74-34 58H34Q96 74 92 190Z" fill="${c}"/><path d="M34 58Q96 74 92 190H40Q62 110 34 58Z" fill="${mix(c, '#000000', .28)}"/><path d="M-19 26H19V62Q0 74-19 62Z" fill="#6b3f22"/><path d="M4 26H19V62Q12 68 4 69Z" fill="#4d2b15"/><path d="M-34 6Q-36-40 0-42Q36-40 34 6Q32 40 0 42Q-32 40-34 6Z" fill="${hair}"/><path d="M-36 0Q-44 0-41 12Q-38 22-32 20ZM36 0Q44 0 41 12Q38 22 32 20Z" fill="#6b3f22"/></g>`;
/* the club's name on a scarf, always set to fit */
// prettier-ignore
const cloth = (x, y, name, size, fill) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Sora,sans-serif" font-weight="800" font-size="${size}" fill="${fill}">${name}</text>`;
// prettier-ignore
const tail = (x, y, h, c, b, flip = 0) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}"><g class="lag"><path d="M-24 0H24L27 ${h}H-21Z" fill="${c}"/><path d="M8 0H24L27 ${h}H11Z" fill="#000" opacity=".16"/>${[.36, .56, .76].map(k => `<path d="M${(-24 + 3 * k).toFixed(1)} ${(h * k).toFixed(0)}H${(24 + 3 * k).toFixed(1)}V${(h * k + h * .1).toFixed(0)}H${(-24 + 3 * k).toFixed(1)}Z" fill="${b}"/>`).join('')}<path d="${Array.from({ length: 7 }, (_, i) => `M${-18 + i * 7} ${h}l1 12`).join('')}" stroke="${b}" stroke-width="4" stroke-linecap="round"/></g></g>`;
/* what the fans swing from side to side, around this point */
// prettier-ignore
const swing = (kind, x, y, b) => `<g transform="translate(${x} ${y})"><g class="${kind}"><g transform="translate(${-x} ${-y})">${b}</g></g></g>`;
/* sky above and ground below the picture: only a tall crop shows them */
// prettier-ignore
const tall = (a, b) => `<path d="M-100-400H575V1H-100Z" fill="${a}"/><path d="M-100 321H575V800H-100Z" fill="${b}"/>`;
// prettier-ignore
const CLUB = {
    arsenal: { n: 'ARSENAL', c: '#e01022', d: '#5c0610', b: '#ffffff', k: '#ffffff', hi: '#ff6a5e', z: 47, h: 43 },
    united: { n: 'MAN UNITED', c: '#d3121f', d: '#0d0b0c', b: '#ffd21f', k: '#ffffff', hi: '#ff4433', z: 38, h: 32 },
    city: { n: 'MAN CITY', c: '#5fb0e6', d: '#0a1f3d', b: '#ffffff', k: '#0a1f3d', hi: '#a9dcfb', z: 44, h: 39 },
    chelsea: { n: 'CHELSEA', c: '#1553c7', d: '#061c50', b: '#ffffff', k: '#ffffff', hi: '#5fa0ff', z: 46, h: 42 },
    liverpool: { n: 'LIVERPOOL', c: '#b30f22', d: '#2a050d', b: '#f6d98a', k: '#fff3d0', hi: '#e2454d', z: 41, h: 35 }
};
// prettier-ignore
const joy = (id) => (u) => {
    const q = CLUB[id], r = rnd(id.length * 37 + 5);
    return svg(`<defs>${grad(u + 'a', [[0, q.d], [.55, mix(q.d, q.c, .75)], [1, q.hi]])}<radialGradient id="${u}b"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="475" height="322" fill="url(#${u}a)"/>${tall(q.d, mix(q.d, q.c, .32))}<path d="M147 396H327V700H147Z" fill="${q.c}"/><path d="M276 396H327V700H276Z" fill="#000" opacity=".28"/>
<g fill="#fff" opacity=".13"><path d="M44 24L-40 322H150ZM431 24L325 322H515ZM44 24L190 322H300ZM431 24L175 322H285Z"/></g>
${[44, 431].map(x => `<circle cx="${x}" cy="26" r="62" fill="url(#${u}b)"/><g fill="#fff"><rect x="${x - 26}" y="12" width="52" height="28" rx="4" fill="${mix(q.d, '#ffffff', .2)}"/>${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${x - 17 + (i % 3) * 17}" cy="${20 + (i > 2 ? 13 : 0)}" r="5"/>`).join('')}</g>`).join('')}
<g fill="${mix(q.d, q.c, .32)}">${Array.from({ length: 17 }, (_, i) => { const x = i * 30 - 4, y = 226 + (i % 3) * 9; return `<circle cx="${x}" cy="${y}" r="13"/><path d="M${x - 20} 322V${y + 26}Q${x} ${y + 8} ${x + 20} ${y + 26}V322Z"/>${i % 2 ? `<path d="M${x - 14} ${y + 26}L${x - 22} ${y - 28}M${x + 14} ${y + 26}L${x + 20} ${y - 32}" stroke="${mix(q.d, q.c, .32)}" stroke-width="9" stroke-linecap="round"/>` : ''}`; }).join('')}</g>
${Array.from({ length: 44 }, (_, i) => { const x = r() * 475, y = r() * 250, a = r() * 180, w = 5 + r() * 5, c = [q.b, q.hi, '#ffd75e', '#ffffff'][i % 4]; return (y > 66 && y < 165 && x > 60 && x < 415) || (y > 150 && x > 185 && x < 290) ? '' : `<rect x="${(-w / 2).toFixed(1)}" y="${(-w * .7).toFixed(1)}" width="${w.toFixed(1)}" height="${(w * 1.4).toFixed(1)}" rx="1.5" fill="${c}" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${a.toFixed(0)})"/>`; }).join('')}
${ACT}${swing('sway', 237, 398, `<g stroke-linecap="round" fill="none"><path d="M182 262Q128 214 98 138M293 262Q347 214 377 138" stroke="${q.c}" stroke-width="34"/><path d="M290 268Q352 214 383 142" stroke="#000" stroke-width="10" opacity=".2"/></g>
${fan(237, 212, .98, q.c, '#1d100b')}
${tail(98, 126, 104, q.c, q.b)}${tail(377, 126, 104, q.c, q.b, 1)}
<path d="M74 82Q237 98 401 82V142Q237 158 74 142Z" fill="${q.c}"/><path d="M74 132Q237 148 401 132V142Q237 158 74 142Z" fill="#000" opacity=".2"/><path d="M74 82Q237 98 401 82V88Q237 104 74 88ZM74 126Q237 142 401 126V132Q237 148 74 132Z" fill="${q.b}"/>
${cloth(238, 113 + q.h * .36, q.n, q.h, q.k)}
${[98, 377].map(x => `<g transform="translate(${x} 112)"><path d="M-20-16Q-20-30-6-30H8Q21-30 21-14V14Q21 30 4 30H-6Q-20 30-20 14Z" fill="#7a4a2a"/><path d="M-20-14H10M-20 0H12M-20 14H10" stroke="#4d2b15" stroke-width="3" stroke-linecap="round"/></g>`).join('')}`)}`);
};
// prettier-ignore
const sad = (id) => (u) => {
    const q = CLUB[id], r = rnd(id.length * 53 + 9), n = mix(q.d, '#23344d', .62);
    return svg(`<defs>${grad(u + 'a', [[0, mix(n, '#000000', .25)], [.7, mix(n, '#8fa6c4', .4)], [1, mix(n, '#ffd9a0', .45)]])}<radialGradient id="${u}b"><stop offset="0" stop-color="#ffe3a6" stop-opacity=".95"/><stop offset="1" stop-color="#ffcf80" stop-opacity="0"/></radialGradient></defs><rect width="475" height="322" fill="url(#${u}a)"/>${tall(mix(n, '#000000', .25), mix(n, '#000000', .32))}<path d="M72 356H260V700H72Z" fill="${mix(q.c, '#101820', .52)}"/><path d="M219 354H399V700H219Z" fill="${mix(q.c, '#101820', .36)}"/>
<circle cx="396" cy="96" r="104" fill="url(#${u}b)"/><circle cx="396" cy="96" r="25" fill="#fff0c9"/>
<g fill="${mix(n, '#ffffff', .2)}"><ellipse cx="92" cy="40" rx="100" ry="24"/><ellipse cx="164" cy="24" rx="84" ry="26"/><ellipse cx="350" cy="44" rx="70" ry="18"/><ellipse cx="396" cy="112" rx="62" ry="15"/><ellipse cx="436" cy="100" rx="42" ry="16"/></g>
<path d="M0 214H475V322H0Z" fill="${mix(n, '#000000', .32)}"/><path d="M0 214H475V221H0Z" fill="${mix(n, '#ffffff', .28)}"/>
<g fill="${mix(n, '#000000', .12)}">${Array.from({ length: 3 }, (_, k) => Array.from({ length: 14 }, (_, i) => `<rect x="${i * 36 - 10 + (k % 2) * 14}" y="${232 + k * 32}" width="27" height="20" rx="5"/>`).join('')).join('')}</g>
<g stroke="#d8e6f7" stroke-width="2.4" stroke-linecap="round" opacity=".5">${Array.from({ length: 46 }, () => { const x = r() * 400, y = 50 + r() * 250; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-5 17"/>`; }).join('')}</g>
${ACT}${swing('lean', 237, 372, `${fan(166, 166, 1.02, mix(q.c, '#101820', .52), '#1d100b')}${fan(309, 172, .98, mix(q.c, '#101820', .36), '#2b1a12')}`)}
${swing('flag', 237, 240, `${tail(80, 224, 72, q.c, q.b)}${tail(395, 224, 72, q.c, q.b, 1)}
<path d="M56 226Q58 200 96 202Q237 222 379 202Q417 200 419 226V250Q418 262 400 262Q237 282 75 262Q57 262 56 250Z" fill="${q.c}"/><path d="M57 252Q58 262 75 262Q237 282 400 262Q418 262 419 250Q400 252 237 268Q75 252 57 252Z" fill="#000" opacity=".22"/><path d="M62 212Q70 201 96 202Q237 222 379 202Q405 201 413 212Q402 208 379 209Q237 229 96 209Q72 208 62 212Z" fill="${q.b}"/>
${cloth(237.5, 241 + q.z * .33, q.n, q.z, q.k)}`)}`);
};
// prettier-ignore
for (const id in CLUB) {
    MORE[id + '-happy'] = joy(id);
    MORE[id + '-sad'] = sad(id);
    CROPS[id + '-happy'] = ['24 50 388 300', '30 24 415 290', '108 -40 258 449'];
    CROPS[id + '-sad'] = ['72 72 310 240', '40 60 395 250', '108 -20 258 449'];
}
/* Champions League is back: a picture made for this design (ucl-scene.webp), not drawn in code. The sky behind the text is ucl-sky.webp */
// prettier-ignore
MORE.ucl = stadium(new URL("./scenes/ucl-scene.webp", import.meta.url).href);
// prettier-ignore
CROPS.ucl = ['12 14 394 304', '8 52 402 245', '24 0 428 322'];
/* four more nights, each with its own picture: ucl-tonight-scene.webp and so on */
// prettier-ignore
const NIGHTS = {
    tonight: new URL("./scenes/ucl-tonight-scene.webp", import.meta.url).href,
    week: new URL("./scenes/ucl-week-scene.webp", import.meta.url).href,
    knockout: new URL("./scenes/ucl-knockout-scene.webp", import.meta.url).href,
    final: new URL("./scenes/ucl-final-scene.webp", import.meta.url).href,
};
// prettier-ignore
const NIGHT = { tonight: ['14 4 402 310', '8 22 402 245', '24 36 428 234'], week: ['14 12 402 310', '8 30 402 245', '24 60 428 234'], knockout: ['14 12 402 310', '8 32 402 245', '24 58 428 234'], final: ['14 12 402 310', '8 34 402 245', '24 66 428 234'] };
for (const id in NIGHT) {
    MORE["ucl-" + id] = stadium(NIGHTS[id]);
    CROPS['ucl-' + id] = NIGHT[id];
}
// prettier-ignore
const moon = (x, y, r, f, k = 0.36, rot = -28) => `<path transform="translate(${x} ${y}) rotate(${rot})" d="M0 ${-r}A${r} ${r} 0 1 0 0 ${r}A${(r * (1 - k * .42)).toFixed(1)} ${r} 0 1 1 0 ${-r}Z" fill="${f}"/>`;
// prettier-ignore
const starp = (x, y, r, f) => `<polygon points="${poly(5, r, r * .42, x, y)}" fill="${f}"/>`;
// prettier-ignore
const lamp = (x, y, s, a, b) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-400V-60" stroke="#e9b84a" stroke-width="2.5"/><circle r="62" fill="#ffdf8c" opacity=".2"/><circle cy="-60" r="6" fill="none" stroke="#e9b84a" stroke-width="4"/><path d="M-9-54H9L24-34H-24Z" fill="#e9b84a"/><path d="M-26-34H26L34 14L18 40H-18L-34 14Z" fill="${a}"/><path d="M-10-34H10L13 40H-13Z" fill="${b}"/><path d="M-26-34H-10L-13 40H-18L-34 14Z" fill="#fff" opacity=".18"/><path d="M-34 14H34M-26-34L-34 14L-18 40M26-34L34 14L18 40M-10-34L-13 40M10-34L13 40" stroke="#e9b84a" stroke-width="3.4" fill="none"/><path d="M-20 40H20L14 50H-14Z" fill="#e9b84a"/><path d="M0 50V66" stroke="#e9b84a" stroke-width="3"/><circle cy="70" r="5" fill="#e9b84a"/></g>`;
// prettier-ignore
const dome = (x, y, s, f, g) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-46 0Q-60-40 0-78Q60-40 46 0Z" fill="${f}"/><path d="M0-78Q60-40 46 0H14Q34-40 0-78Z" fill="#000" opacity=".16"/><path d="M0-78V-96" stroke="${g}" stroke-width="4"/>${moon(0, -106, 9, g, .36, -30)}<path d="M-50 0H50V9H-50Z" fill="${g}"/></g>`;
// prettier-ignore
const minar = (x, y, h, f, g) => `<g transform="translate(${x} ${y})"><path d="M-10 0V${-h}H10V0Z" fill="${f}"/><path d="M2 0V${-h}H10V0Z" fill="#000" opacity=".16"/><path d="M-16 ${-h * .62}H16V${-h * .62 + 8}H-16ZM-15 ${-h}H15V${-h + 8}H-15Z" fill="${g}"/><path d="M-10 ${-h}Q-12 ${-h - 18} 0 ${-h - 32}Q12 ${-h - 18} 10 ${-h}Z" fill="${g}"/></g>`;
// prettier-ignore
Object.assign(MORE, {
    fitr: (u) => svg(`<defs>${grad(u + 'a', [[0, '#06263a'], [.6, '#0e6a69'], [1, '#f0b35c']])}${grad(u + 'm', [[0, '#fff3c4'], [1, '#f3b63a']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<circle cx="237" cy="142" r="128" fill="#ffe9ae" opacity=".1"/><circle cx="237" cy="142" r="96" fill="#ffe9ae" opacity=".12"/>${moon(268, 96, 78, `url(#${u}m)`)}${starp(278, 86, 22, '#ffe9ae')}
${[[40, 60], [150, 40], [190, 86], [338, 52], [420, 150], [60, 164], [384, 30]].map(([x, y], i) => `<polygon points="${poly(4, i % 2 ? 6 : 9, 2, x, y)}" fill="#ffe9ae"/>`).join('')}
<g fill="#07394a"><path d="M0 262H475V322H0Z"/><path d="M150 236H326V322H150Z"/><path d="M20 262h40v-16h34v16h40v-24h16v84H20ZM330 262h34v-18h42v18h50v60H330Z"/></g>${dome(238, 238, 1, '#0c5563', '#f3b63a')}${dome(176, 246, .5, '#0c5563', '#f3b63a')}${dome(300, 246, .5, '#0c5563', '#f3b63a')}${minar(130, 322, 176, '#0c5563', '#f3b63a')}${minar(346, 322, 176, '#0c5563', '#f3b63a')}
<g fill="#ffdf8c">${[[176, 268], [204, 268], [272, 268], [300, 268]].map(([x, y]) => `<path d="M${x - 8} ${y + 34}V${y + 8}Q${x - 8} ${y - 2} ${x} ${y - 8}Q${x + 8} ${y - 2} ${x + 8} ${y + 8}V${y + 34}Z"/>`).join('')}<path d="M222 322V280Q222 264 238 254Q254 264 254 280V322Z"/>${[[34, 280], [52, 280], [104, 278], [376, 276], [394, 276], [432, 282]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="12" rx="1"/>`).join('')}</g>
${lamp(78, 120, 1.02, '#c2303e', '#ffcf5c')}${lamp(404, 104, .9, '#17876b', '#ffcf5c')}${lamp(22, 64, .56, '#17876b', '#ffcf5c')}${lamp(450, 70, .6, '#c2303e', '#ffcf5c')}`),
    arafa: (u) => svg(`<defs>${grad(u + 'a', [[0, '#2f7fb0'], [.55, '#ffd79a'], [1, '#ffb35e']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>${tall('#2f7fb0', '#35602a')}<g fill="#fff" opacity=".26">${Array.from({ length: 11 }, (_, i) => { const a = Math.PI + (i + .5) * Math.PI / 11; return `<path d="M237 214L${(237 + 460 * Math.cos(a - .06)).toFixed(0)} ${(214 + 460 * Math.sin(a - .06)).toFixed(0)}L${(237 + 460 * Math.cos(a + .06)).toFixed(0)} ${(214 + 460 * Math.sin(a + .06)).toFixed(0)}Z"/>`; }).join('')}</g><circle cx="237" cy="200" r="104" fill="#fff2c4" opacity=".6"/><circle cx="237" cy="200" r="76" fill="#fff8df"/>
${moon(86, 66, 34, '#fffdf0')}${starp(94, 63, 10, '#fffdf0')}<path d="M0 214Q90 150 180 206T350 190T475 206V322H0Z" fill="#d18a4a"/><path d="M0 238Q120 196 250 232T475 222V322H0Z" fill="#7fa04a"/>${dome(396, 206, .62, '#1b7a5a', '#f3b63a')}<path d="M366 206H426V240H366Z" fill="#fff3dc"/>${minar(444, 240, 112, '#fff3dc', '#f3b63a')}${minar(350, 238, 92, '#fff3dc', '#f3b63a')}<g fill="#c98a3c"><path d="M390 240V222Q396 212 402 222V240Z"/></g>
<path d="M0 270Q150 238 300 262T475 256V322H0Z" fill="#4f7f34"/><path d="M0 300Q160 280 300 294T475 290V322H0Z" fill="#35602a"/>
<g transform="translate(222 208)"><ellipse cx="6" cy="92" rx="102" ry="9" fill="#234519" opacity=".6"/><g fill="#3d2a20"><path d="M-54 40H-40V90H-54ZM-26 44H-12V92H-26ZM32 44H46V92H32ZM56 40H70V90H56Z"/></g><g fill="#fff8ea">${[[-60, 10, 28], [-34, -14, 30], [0, -22, 32], [36, -16, 30], [64, 8, 28], [52, 34, 28], [18, 42, 30], [-18, 42, 30], [-50, 34, 26], [0, 12, 48]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><g fill="none" stroke="#e2d2b4" stroke-width="5" stroke-linecap="round"><path d="M-44-4q10 10 20 0M-6 4q10 10 20 0M30-2q10 10 20 0M-30 28q10 10 20 0M12 30q10 10 20 0M46 22q8 8 16 0"/></g>
<g transform="translate(-84 -22)"><path d="M-26-8Q-30 34 2 42Q34 34 28-8Q14-26 0-26Q-14-26-26-8Z" fill="#4a3427"/><path d="M8-26Q34-20 28-8Q34 34 2 42Q22 20 8-26Z" fill="#35241a"/><g fill="#fff8ea"><circle cx="-14" cy="-24" r="14"/><circle cx="4" cy="-30" r="16"/><circle cx="20" cy="-22" r="13"/></g><path d="M-26-10Q-62-24-58 4Q-54 26-34 18Q-40 6-30 4M28-10Q64-24 60 4Q56 26 36 18Q42 6 32 4" fill="none" stroke="#d9a45a" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><circle cx="-11" cy="4" r="5" fill="#fff"/><circle cx="13" cy="4" r="5" fill="#fff"/><circle cx="-11" cy="5" r="2.6"/><circle cx="13" cy="5" r="2.6"/><path d="M-7 26Q1 33 9 26" stroke="#1d120c" stroke-width="3.4" fill="none" stroke-linecap="round"/></g><path d="M-74 26Q-56 44-34 40" stroke="#c2303e" stroke-width="9" fill="none" stroke-linecap="round"/><circle cx="-62" cy="42" r="8" fill="#f3b63a"/></g>
${[[36, 296], [76, 310], [404, 298], [440, 312], [342, 310]].map(([x, y], i) => petal(x, y, i % 2 ? 13 : 17, i * 9)).join('')}`),
    mawlid: (u) => svg(`<defs>${grad(u + 'a', [[0, '#0c1a4a'], [.65, '#33348f'], [1, '#8a5bb8']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>
<g fill="none" stroke="#f2c96a" opacity=".5">${[126, 104].map((r, i) => `<polygon points="${poly(8, r, r * .77, 237, 138)}" stroke-width="${3 - i}"/>`).join('')}</g><polygon points="${poly(8, 92, 71, 237, 138)}" fill="#f2c96a" opacity=".22"/>${moon(256, 112, 50, '#ffe7a3')}${starp(264, 106, 15, '#ffe7a3')}
<g fill="none" stroke="#f2c96a" stroke-width="2"><path d="M-6 26Q70 96 150 34T320 34T481 26"/><path d="M-6 74Q46 132 100 96M481 74Q428 132 374 96"/></g>${[[24, 49], [58, 64], [94, 62], [128, 48], [172, 28], [212, 46], [254, 58], [296, 48], [346, 34], [384, 52], [420, 52], [452, 38], [24, 100], [60, 112], [414, 112], [450, 100]].map(([x, y], i) => `<circle cx="${x}" cy="${y + 8}" r="14" fill="#ffe7a3" opacity=".22"/><circle cx="${x}" cy="${y + 8}" r="6.5" fill="${['#ffe7a3', '#7fe0c0', '#ff9db0'][i % 3]}"/>`).join('')}
<path d="M0 268H475V322H0Z" fill="#1c1c5c"/><path d="M110 262H366V322H110Z" fill="#f3ecff"/><path d="M110 262H366V270H110Z" fill="#f2c96a"/>${dome(238, 264, 1.12, '#1c9a68', '#f2c96a')}${dome(150, 264, .52, '#1c9a68', '#f2c96a')}${dome(326, 264, .52, '#1c9a68', '#f2c96a')}${minar(92, 322, 190, '#f3ecff', '#f2c96a')}${minar(384, 322, 190, '#f3ecff', '#f2c96a')}<g fill="#33348f">${[138, 170, 202, 274, 306, 338].map(x => `<path d="M${x - 9} 322V292Q${x} 276 ${x + 9} 292V322Z"/>`).join('')}<path d="M220 322V288Q238 264 256 288V322Z" fill="#0c1a4a"/></g>
<g fill="#ffe7a3">${[[30, 150], [140, 130], [52, 206], [336, 122], [440, 176], [420, 214], [150, 186]].map(([x, y], i) => `<polygon points="${poly(4, i % 2 ? 5 : 8, 2, x, y)}"/>`).join('')}</g><g fill="#141447"><path d="M0 286h30v-14h26v14h20v36H0ZM400 286h22v-18h26v18h27v36h-75Z"/></g>`),
    newyear: (u) => svg(`<defs>${grad(u + 'a', [[0, '#0a0f33'], [.7, '#30206e'], [1, '#a63c8c']])}${grad(u + 'g', [[0, '#fff3b8'], [.5, '#ffcf4a'], [1, '#e8971c']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>${tall('#0a0f33', '#160f3d')}
${[[92, 84, 70, '#ffd75e'], [380, 76, 78, '#ff7fa8'], [236, 54, 50, '#7fe3ff'], [446, 190, 40, '#ffd75e'], [28, 196, 38, '#7fe3ff'], [150, -66, 78, '#ff7fa8'], [330, -90, 62, '#ffd75e']].map(([x, y, r, c]) => `<g stroke="${c}" stroke-linecap="round" fill="${c}">${Array.from({ length: 18 }, (_, i) => { const a = i * Math.PI / 9, k = i % 2 ? .72 : 1; return `<path d="M${(x + r * .28 * Math.cos(a)).toFixed(1)} ${(y + r * .28 * Math.sin(a)).toFixed(1)}L${(x + r * k * .86 * Math.cos(a)).toFixed(1)} ${(y + r * k * .86 * Math.sin(a)).toFixed(1)}" stroke-width="${i % 2 ? 2 : 3.4}"/><circle cx="${(x + r * k * Math.cos(a)).toFixed(1)}" cy="${(y + r * k * Math.sin(a)).toFixed(1)}" r="${i % 2 ? 1 : 2}"/>`; }).join('')}</g>`).join('')}
<g fill="#160f3d"><path d="M0 322V262h26v-22h30v30h18v-52h34v44h22v-26h28v46h36v-64h10v-24h8v24h10v64h36v-34h32v34h20v-60h38v42h24v-26h30v44h20v-20h43v60Z"/></g><g fill="#ffd75e" opacity=".85">${((r) => Array.from({ length: 40 }, () => `<rect x="${(4 + r() * 465).toFixed(0)}" y="${(280 + r() * 36).toFixed(0)}" width="5" height="6"/>`).join(''))(rnd(31))}</g>
<g font-family="Sora,sans-serif" font-weight="800" font-size="118" text-anchor="middle"><text x="242" y="217" fill="#5c1d06">${year()}</text><text x="237" y="211" fill="url(#${u}g)">${year()}</text></g>
${((r) => Array.from({ length: 34 }, (_, i) => `<rect width="${(5 + r() * 5).toFixed(0)}" height="${(8 + r() * 5).toFixed(0)}" rx="1.5" fill="${['#ffd75e', '#ff7fa8', '#7fe3ff', '#ffffff'][i % 4]}" transform="translate(${(r() * 470).toFixed(0)} ${(i % 2 ? r() * 110 : 225 + r() * 90).toFixed(0)}) rotate(${(r() * 180).toFixed(0)})"/>`).join(''))(rnd(17))}`),
    love: (u) => {
        const h = (x, y, s, a, b, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 46C-70 0-54-50-24-50C-8-50 0-36 0-28C0-36 8-50 24-50C54-50 70 0 0 46Z" fill="${a}"/><path d="M0 46C70 0 54-50 24-50C14-50 8-46 4-40C40-40 46 0 0 46Z" fill="${b}"/><path d="M-38-18Q-38-36-24-38" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".75"/></g>`, rose = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 10Q-6 60 6 120" stroke="#1f6b3c" stroke-width="7" fill="none"/><path d="M0 62Q-34 40-44 58Q-28 78 0 70ZM2 84Q34 62 46 80Q30 100 3 92Z" fill="#2c8a4e"/><circle r="32" fill="#c4123f"/><path d="M-32 0Q-30 32 0 32Q30 32 32 0Q18 20 0 18Q-18 20-32 0Z" fill="#8f0a2c"/><path d="M-20-8Q0-26 18-8Q22 8 4 12Q-12 12-10 0Q-6-10 6-4" fill="none" stroke="#ff7f9c" stroke-width="5" stroke-linecap="round"/></g>`;
        return svg(`<defs>${grad(u + 'a', [[0, '#ff8fa8'], [1, '#ffd9d2']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/>${tall('#ff8fa8', '#1f6b3c')}<circle cx="237" cy="150" r="142" fill="#fff" opacity=".24"/><circle cx="237" cy="150" r="106" fill="#fff" opacity=".26"/>
<g fill="none" stroke="#a80f3e" stroke-width="2.5"><path d="M182 190Q196 260 236 316M300 176Q286 250 238 316"/></g>${h(296, 118, 1.42, '#ff4d74', '#d9204f', 9)}${h(180, 132, 1.62, '#e01f4f', '#a80f3e', -9)}${h(64, 70, .5, '#fff', '#ffe1e6', -14)}${h(412, 58, .58, '#fff', '#ffe1e6', 12)}${h(442, 170, .4, '#e01f4f', '#a80f3e', 16)}${h(34, 176, .36, '#ff4d74', '#d9204f', -10)}${h(238, 34, .34, '#e01f4f', '#a80f3e', 4)}
${rose(64, 248, .86)}${rose(118, 276, .68)}${rose(410, 248, .86)}${rose(356, 278, .66)}<path d="M206 300L237 312L268 300L262 326H212Z" fill="#ffd75e"/><path d="M0 318H475V322H0Z" fill="#1f6b3c"/>`);
    },
    women: (u) => {
        const f = (x, y, s, a, b, c = '#ffd23e') => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 60, 120, 180, 240, 300].map(t => `<ellipse cy="-17" rx="12" ry="18" fill="${t % 120 ? a : b}" transform="rotate(${t})"/>`).join('')}<circle r="10" fill="${c}"/></g>`, ring = (cx, cy, r, n, o) => Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n; return f((cx + r * Math.cos(a)).toFixed(1), (cy + r * Math.sin(a)).toFixed(1), .62 + (i % 3) * .09, ...[['#ff7fb0', '#ff9dc4'], ['#fff', '#f3e6ff'], ['#ffb84d', '#ffcf7a', '#a8480c'], ['#b07cff', '#c9a3ff']][(i + o) % 4]); }).join('');
        return svg(`<defs>${grad(u + 'a', [[0, '#5a2a9c'], [1, '#d06ab8']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/><circle cx="237" cy="161" r="176" fill="#fff" opacity=".08"/><circle cx="237" cy="161" r="136" fill="#fff" opacity=".1"/>
<g fill="none" stroke="#2f7a45" stroke-width="13"><circle cx="237" cy="100" r="50"/><circle cx="237" cy="216" r="64"/></g>${((r) => Array.from({ length: 30 }, (_, i) => { const b = i % 2, a = r() * 6.28, q = (b ? 68 : 52) + r() * 26; return `<ellipse rx="15" ry="6" fill="${i % 3 ? '#3f9a58' : '#2f7a45'}" transform="translate(${(237 + q * Math.cos(a)).toFixed(0)} ${((b ? 216 : 100) + q * Math.sin(a)).toFixed(0)}) rotate(${(a * 57.3).toFixed(0)})"/>`; }).join(''))(rnd(19))}
${ring(237, 100, 50, 10, 0)}${ring(237, 216, 64, 13, 1)}${f(52, 72, 1, '#ff9dc4', '#ffc0da')}${f(428, 250, 1.1, '#fff', '#f3e6ff')}${f(76, 262, .8, '#ffb84d', '#ffcf7a', '#a8480c')}${f(414, 66, .72, '#b07cff', '#c9a3ff')}
<g fill="#ffd9ee" opacity=".9">${((r) => Array.from({ length: 24 }, () => `<ellipse rx="6" ry="3.4" transform="translate(${(r() > .5 ? r() * 130 : 345 + r() * 130).toFixed(0)} ${(r() * 322).toFixed(0)}) rotate(${(r() * 180).toFixed(0)})"/>`).join(''))(rnd(44))}</g>`);
    },
    xmas: (u) => {
        const g = (x, y, w, h, c, b) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="3" fill="${c}"/><rect x="${w * .62}" width="${w * .38}" height="${h}" fill="#000" opacity=".14"/><rect x="-4" y="-9" width="${w + 8}" height="14" rx="3" fill="${mix(c, '#ffffff', .16)}"/><rect x="${w / 2 - 6}" y="-9" width="12" height="${h + 9}" fill="${b}"/><path d="M${w / 2}-9q-26-22-26-6q4 10 26 6q22 4 26-6q0-16-26 6" fill="${b}"/></g>`;
        return svg(`<defs>${grad(u + 'a', [[0, '#0b1f4d'], [1, '#3c78b4']])}</defs><rect width="475" height="322" fill="url(#${u}a)"/><circle cx="237" cy="130" r="150" fill="#ffe9ae" opacity=".1"/><circle cx="237" cy="130" r="104" fill="#ffe9ae" opacity=".12"/>
<path d="M0 250Q90 204 190 240T380 226T475 236V322H0Z" fill="#cfe3f5"/>${[[42, 236, .7], [96, 228, .5], [430, 226, .76], [380, 220, .5]].map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-90L30-40H16L42 6H-42L-16-40H-30Z" fill="#1d5a63"/>`).join('')}<path d="M0 278Q140 244 270 270T475 262V322H0Z" fill="#f4faff"/>
<path d="M224 258H250V290H224Z" fill="#7a4a22"/><g><path d="M237 34L290 110H264L312 176H282L336 262H138L192 176H162L210 110H184Z" fill="#16794a"/><path d="M237 34L290 110H264L312 176H282L336 262H250Q270 150 237 34Z" fill="#0e5a36"/><path d="M206 116Q240 138 276 112M182 186Q240 214 296 180M160 244Q240 268 318 236" stroke="#ffd75e" stroke-width="5" fill="none" stroke-linecap="round"/>${[[222, 92, '#e5383b'], [250, 146, '#ffd75e'], [208, 158, '#7fe3ff'], [272, 164, '#e5383b'], [186, 226, '#e5383b'], [232, 226, '#ff9dc4'], [282, 216, '#7fe3ff'], [306, 248, '#ffd75e'], [166, 252, '#ffd75e']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/><circle cx="${x - 3}" cy="${y - 3}" r="2.6" fill="#fff" opacity=".85"/>`).join('')}</g><polygon points="${poly(5, 26, 11, 237, 34)}" fill="#ffd23e"/>
${g(96, 252, 58, 44, '#c21f37', '#ffd75e')}${g(328, 246, 64, 50, '#1c4c86', '#ffffff')}${g(292, 270, 42, 30, '#ffd23e', '#c21f37')}<path d="M0 304Q160 288 300 298T475 294V322H0Z" fill="#fff"/><g fill="#fff">${((r) => Array.from({ length: 60 }, () => `<circle cx="${(r() * 475).toFixed(0)}" cy="${(r() * 300).toFixed(0)}" r="${(1.3 + r() * 2.6).toFixed(1)}"/>`).join(''))(rnd(23))}</g>`);
    }
});
// prettier-ignore
Object.assign(CROPS, { fitr: ['130 40 250 190', '60 30 390 260'], arafa: ['56 100 300 232', '66 66 330 241', '104 -50 246 428'], mawlid: ['110 60 260 196', '60 40 370 262'], newyear: ['30 14 396 307', '50 26 374 272', '50 -170 374 650'], love: ['100 24 280 206', '40 20 400 270', '114 -56 246 428'], women: ['30 0 415 322', '0 26 475 273', '141 0 192 322'], xmas: ['60 4 355 275', '0 8 475 273', '144 0 186 322'] });
