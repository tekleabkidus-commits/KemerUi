/**
 * The gift box that says "bonus" on every card with a code. It keeps opening,
 * and what comes out fits the event. SVG and CSS only (promo.css), and it
 * stands beside the words, so it never covers the picture of a design.
 */
import { petal, poly } from "./art-kit";
import { say } from "./fixed";

// Everything that comes out is drawn around 0 0, about 27 in each direction.
const spark = (r: number, k: number, fill: string, turn = 0) => {
    const q = (r * k).toFixed(1);
    return `<path${turn ? ` transform="rotate(${turn})"` : ""} d="M0-${r}Q${q}-${q} ${r} 0Q${q} ${q} 0 ${r}Q-${q} ${q}-${r} 0Q-${q}-${q} 0-${r}Z" fill="${fill}"/>`;
};
const burst = (r: number, colors: [string, string]) =>
    Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6,
            q = i % 2 ? r * 0.76 : r,
            c = colors[i % 2],
            at = (k: number) => `${(Math.cos(a) * k).toFixed(1)} ${(Math.sin(a) * k).toFixed(1)}`;
        return `<path d="M${at(r * 0.3)}L${at(q * 0.8)}" stroke="${c}"/><path d="M${at(q)}h.1" stroke="${c}" stroke-width="4.400"/>`;
    }).join("");
const ball = (light = "#fff", dark = "#13201b") =>
    `<circle r="24" fill="${light}"/><path d="M11-21A24 24 0 0 1-11 21 27 27 0 0 0 11-21Z" fill="#000" opacity=".13"/><path d="M0-9L8.600-2.800 5.300 7.300H-5.300L-8.600-2.800Z" fill="${dark}"/><path d="M0-9V-16M8.600-2.800L15.500-5M5.300 7.300L9.400 13M-5.300 7.300L-9.400 13M-8.600-2.800L-15.500-5" stroke="${dark}" stroke-width="1.800"/><path d="M-7.500-22.700L0-16 7.500-22.700A24 24 0 0 0-7.500-22.700ZM19.300-14.200L15.500-5 23.900-.1A24 24 0 0 0 19.300-14.200ZM19.400 14L9.400 13 7.300 22.800A24 24 0 0 0 19.400 14ZM-19.400 14L-9.400 13-7.300 22.800A24 24 0 0 1-19.400 14ZM-19.300-14.200L-15.500-5-23.900-.1A24 24 0 0 1-19.300-14.200Z" fill="${dark}"/>`;
const heart = (fill: string, shade: string) =>
    `<path d="M0 24C-36 0-29-25-13-25-4-25 0-17 0-13 0-17 4-25 13-25 29-25 36 0 0 24Z" fill="${fill}"/><path d="M0 24C36 0 29-25 13-25 9-25 6-23 4-21 24-18 25 4 0 24Z" fill="${shade}"/><path d="M-20-9Q-20-18-13-19" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" opacity=".8"/>`;
const star = (fill: string, shade: string) =>
    `<polygon points="${poly(5, 27, 12, 0, 1)}" fill="${fill}" stroke="${fill}" stroke-width="3" stroke-linejoin="round"/><path d="M0-26V1L7-9ZM0 1L26-7 11 5ZM0 1L16 23 0 13Z" fill="${shade}" opacity=".55"/>`;
const coin = (r: number, x = 0, y = 0) =>
    `<g transform="translate(${x} ${y})"><circle cx="1.500" cy="1.500" r="${r}" fill="#a8620a"/><circle r="${r}" fill="#ffc531"/><circle r="${r * 0.76}" fill="#ffe08a" stroke="#c98412" stroke-width="1.300"/><text y="${r * 0.27}" text-anchor="middle" font-size="${r * 0.74}" style="font-size:${r * 0.74}px;fill:#7a4304">ብር</text></g>`;
const gem = (colors: string[], line: string) =>
    `<g stroke="${line}" stroke-width=".8" stroke-linejoin="round">${["-27-6-15-20-13-6", "-15-20 0-20-13-6", "0-20 13-6-13-6", "0-20 15-20 13-6", "15-20 27-6 13-6", "-27-6-13-6 0 25", "-13-6 13-6 0 25", "13-6 27-6 0 25"].map((points, i) => `<polygon points="${points.replace(/(\d)-/g, "$1 -")}" fill="${colors[i]}"/>`).join("")}</g>`;
const moon = (fill: string, x = 0, y = 0) =>
    `<path transform="translate(${x} ${y})" d="M8-24A25 25 0 1 0 22 13 20 20 0 1 1 8-24Z" fill="${fill}"/>`;
const flower = (petals: string, shade: string, heart: string) =>
    `${[0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a})"><path d="M0-4C-15-10-13-27 0-27 13-27 15-10 0-4Z" fill="${petals}"/><path d="M0-4C7-12 8-22 0-27 13-27 15-10 0-4Z" fill="${shade}"/></g>`).join("")}<circle r="7" fill="${heart}"/>`;

const out: Record<string, string> = {
    ticket: `<g transform="rotate(-14)"><path d="M-29-16H29V-6A6 6 0 0 0 29 6V16H-29V6A6 6 0 0 0-29-6Z" fill="#a8690c" transform="translate(1.500 2)"/><path d="M-29-16H29V-6A6 6 0 0 0 29 6V16H-29V6A6 6 0 0 0-29-6Z" fill="#ffd34d"/><path d="M14-13V13" stroke="#a8690c" stroke-width="1.600" stroke-dasharray="3 3"/><g transform="translate(-7 0) scale(.42)">${star("#a8690c", "#7a4a04")}</g></g>`,
    genna: spark(27, 0.13, "#ffe9a0") + spark(16, 0.2, "#ffc62e", 45) + '<circle r="5.500" fill="#fff"/>',
    adey: petal(0, 0, 27, 12),
    match: ball(),
    clock: '<path d="M-17-21A10 9 0 0 0-26-10ZM17-21A10 9 0 0 1 26-10Z" fill="#ffd257"/><path d="M-14 17L-19 26M14 17L19 26" stroke="#083a40" stroke-width="5" stroke-linecap="round"/><circle r="23" fill="#0c4f56"/><circle r="17.500" fill="#fff6e4"/><path d="M0 0V-12M0 0L8 5" stroke="#d1380c" stroke-width="3.600" stroke-linecap="round"/><circle r="2.500" fill="#54200c"/>',
    timket: '<path d="M-1.700-20H1.700V27H-1.700Z" fill="#8a5a1c"/><path d="M-28 3Q-26-21 0-24 26-21 28 3 19-3 9.500 2 0-3-9.500 2-19-3-28 3Z" fill="#d1254a"/><path d="M0-24Q-8-14-9.500 2 0-3 9.500 2 8-14 0-24Z" fill="#ffd24a"/><path d="M-28 3Q-19-3-9.500 2 0-3 9.500 2 19-3 28 3V7Q19 1 9.500 6 0 1-9.500 6-19 1-28 7Z" fill="#fff"/><circle cy="-25" r="3" fill="#ffd24a"/>',
    fasika: '<path d="M0-27C14-27 20-4 20 6A20 20 0 0 1-20 6C-20-4-14-27 0-27Z" fill="#ffd98a"/><path d="M-18-5Q0 3 18-5L20 4Q0 12-20 4Z" fill="#c62f6b"/><path d="M-19.500 9Q0 17 19.500 9L17 16Q0 23-17 16Z" fill="#5a1f6e"/><path d="M-9-15l3-3 3 3-3 3ZM3-15l3-3 3 3-3 3Z" fill="#c62f6b"/><path d="M-9-19Q-14-11-15-3" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".8"/>',
    meskel: '<path d="M0-29C5-16 21-11 21 7A21 20 0 0 1-21 7C-21-5-12-7-10-17-6-12-4-10-3-8-2-15-3-22 0-29Z" fill="#ff6a1f"/><path d="M1-13C4-5 14-1 14 11A14 14 0 0 1-14 11C-14 3-8 1-7-5-3-1-2 0-1 2 1-3 0-8 1-13Z" fill="#ffc23d"/><path d="M0 6C3 10 7 12 7 18A7 7 0 0 1-7 18C-7 12-3 10 0 6Z" fill="#fff6cf"/>',
    coffee: '<path d="M-22-4H18V4A17 17 0 0 1 1 21H-5A17 17 0 0 1-22 4Z" fill="#fff8ea"/><path d="M8-4H18V4A17 17 0 0 1 1 21Q9 11 8-4Z" fill="#e4cfa9"/><path d="M18-1H21A6 6 0 0 1 21 12H15" fill="none" stroke="#fff8ea" stroke-width="3.400"/><path d="M-21.500 2Q-2 8 17.700 2L16 9Q-2 15-19.500 9Z" fill="#c21f37"/><ellipse cx="-2" cy="-4" rx="20" ry="4" fill="#5b2a10"/><path d="M-24 22H20L16 26H-20Z" fill="#c9512c"/><path d="M-10-11Q-14-17-9-21T-9-30M2-11Q-2-17 3-21T3-30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>',
    cash: `<g transform="rotate(-12)"><path d="M-30-13H24V17H-30Z" fill="#0f6e3f"/><path d="M-27-17H27V13H-27Z" fill="#2fb36b"/><path d="M-23-13H23V9H-23Z" fill="none" stroke="#c9f5d9" stroke-width="1.500"/></g>${coin(15)}`,
    ucl: ball("#f2f8ff", "#14246b"),
    "ucl-tonight": moon("#ffe9a6", -3) + `<g transform="translate(11 -3) scale(.55)">${ball("#f2fcff", "#04304f")}</g>`,
    "ucl-week": `<g transform="translate(0 2) scale(.86)">${ball("#fbf5ff", "#3a1080")}</g>${spark(9, 0.18, "#ffe08a").replace("<path", '<path transform="translate(20 -19)"')}${spark(6, 0.18, "#fff").replace("<path", '<path transform="translate(-22 -18)"')}`,
    "ucl-knockout": '<path d="M7-29L-17 4H-3L-8 28 18-7H4Z" fill="#ffd34d" stroke="#ffd34d" stroke-width="2.500" stroke-linejoin="round"/><path d="M7-29L4-7H18L-8 28-1 2H-9Z" fill="#f59b1a" opacity=".7"/>',
    "ucl-final": '<path d="M-13-28H-3L4-6H-5ZM13-28H3L-4-6H5Z" fill="#6f7bff"/><circle cx="1.200" cy="9.500" r="18" fill="#a8620a"/><circle cy="8" r="18" fill="#ffc531"/><circle cy="8" r="13.500" fill="#ffe08a"/>' + `<g transform="translate(0 8) scale(.4)">${star("#c98412", "#8a5606")}</g>`,
    newyear: `<g stroke-width="3.400" stroke-linecap="round"><g class="f1">${burst(27, ["#ffe27a", "#7fe3ff"])}</g><g class="f2">${burst(27, ["#fff", "#ff8fc0"])}</g></g><circle r="4.500" fill="#fff"/>`,
    fitr: moon("#ffe08a", -2) + `<g transform="translate(9 -3) scale(.42)">${star("#fff6cf", "#ffd676")}</g>`,
    arafa: '<g fill="#fffdf4"><circle cx="5" cy="1" r="15"/><circle cx="-7" cy="-7" r="9"/><circle cx="4" cy="-13" r="10"/><circle cx="16" cy="-9" r="9"/><circle cx="21" cy="3" r="8"/><circle cx="12" cy="12" r="9"/><circle cx="-4" cy="11" r="8"/></g><path d="M0 17V26M13 17V26" stroke="#3a2a22" stroke-width="4.500" stroke-linecap="round"/><ellipse cx="-16" cy="-2" rx="8.500" ry="11" fill="#3a2a22"/><circle cx="-19" cy="-4" r="2" fill="#fff"/><circle cx="-13" cy="-4" r="2" fill="#fff"/><path d="M-9-10Q2-14 2-4 1 3-6 1" fill="none" stroke="#dba85b" stroke-width="4" stroke-linecap="round"/>',
    mawlid: '<path d="M0-30V-24" stroke="#ffe092" stroke-width="2.500"/><path d="M-9-17Q0-29 9-17Z" fill="#ffc94d"/><path d="M-12-17H12L16-6 12 16H-12L-16-6Z" fill="#ffc94d"/><path d="M-8-13H8L11-5 8 12H-8L-11-5Z" fill="#1fa975"/><path d="M0-10C4-4 7 0 7 4A7 7 0 0 1-7 4C-7 0-4-4 0-10Z" fill="#fff6cf"/><path d="M-9 16H9L6 22H-6Z" fill="#e0a52c"/><path d="M0 22V28" stroke="#ffe092" stroke-width="2.500"/>',
    love: heart("#ff4d74", "#d9204f"),
    women: flower("#ff8fc6", "#f0629f", "#ffd24a"),
    xmas: `<path d="M-4 20H4V28H-4Z" fill="#7a4a22"/><path d="M0-22L13-6H7L18 7H11L22 21H-22L-11 7H-18L-7-6H-13Z" fill="#1fa35a"/><path d="M0-22L13-6H7L18 7H11L22 21H4Z" fill="#137a41"/><circle cx="-6" cy="3" r="2.800" fill="#ff5f5f"/><circle cx="6" cy="-4" r="2.600" fill="#ffd34d"/><circle cx="7" cy="14" r="2.800" fill="#7fe3ff"/><circle cx="-9" cy="15" r="2.800" fill="#ffd34d"/><g transform="translate(0 -24) scale(.3)">${star("#ffd34d", "#f0a020")}</g>`,
    vip: '<path d="M-26 14L-30-13-14-1 0-22 14-1 30-13 26 14Z" fill="#f6dc9c" stroke="#f6dc9c" stroke-width="2" stroke-linejoin="round"/><path d="M0-22L14-1 30-13 26 14H0Z" fill="#c9954a" opacity=".6"/><path d="M-26 17H26V24H-26Z" fill="#e2bd78"/><circle cy="5" r="4" fill="#a80f3e"/><circle cx="-14" cy="7" r="2.800" fill="#fff"/><circle cx="14" cy="7" r="2.800" fill="#fff"/><circle cx="-30" cy="-16" r="3.600" fill="#fff3d0"/><circle cy="-25" r="4" fill="#fff3d0"/><circle cx="30" cy="-16" r="3.600" fill="#fff3d0"/>',
    gift: gem(["#e0315f", "#ff8dab", "#ff5c86", "#f2447a", "#a80f3e", "#c91a50", "#ff6f95", "#8c0a30"], "#ffd9e3"),
    gem: gem(["#8fe9ee", "#e6feff", "#b4f3f6", "#74d6e0", "#3b97a8", "#5cc4d2", "#c9f9fb", "#22788a"], "#fff"),
};

/** The colors of the box: box, ribbon, label, words on the label, light, and the bits of paper. */
type Paint = [string, string, string, string, string?, string[]?];
const gold = "#ffd25e";
const paint: Record<string, Paint> = {
    ticket: ["#12a05c", "#ffe9a8", "#c8243c", "#fff", "#fff"],
    genna: [gold, "#c21f37", "#c21f37", "#fff"],
    adey: ["#2f8a3a", "#ffe94d", "#c8281e", "#fff", "#fff"],
    match: ["#ffd75e", "#07120d", "#07120d", "#d9ff5a"],
    clock: ["#0f6670", "#ffc14a", "#c9400a", "#fff", "#ff9d3c"],
    timket: ["#d1254a", "#ffd23e", "#ffd23e", "#14324a"],
    fasika: ["#d8457f", "#ffd98a", "#f2b134", "#35113f"],
    meskel: ["#2f8a3a", "#ffc23d", "#d9480f", "#fff"],
    coffee: ["#c9512c", "#fff3e0", "#fff3e0", "#7a2e12", "#ffb679"],
    cash: ["#16804a", "#ffd84a", "#ffd84a", "#4a0508"],
    ucl: ["#2f7df0", "#d9f3ff", "#d9f3ff", "#0a1457", "#9fe4ff"],
    "ucl-tonight": ["#12a5bd", "#ffe9a6", "#ffe9a6", "#04304f", "#b4f6ff"],
    "ucl-week": ["#8d3fe0", "#ffe08a", "#ffe08a", "#2a0a63", "#e3ccff"],
    "ucl-knockout": ["#e02a5e", "#ffd34d", "#ffd34d", "#4a0620", "#ffb3c6"],
    "ucl-final": ["#3b43c9", "#ffd25a", "#ffd25a", "#2a1a00"],
    newyear: ["#f04a8c", "#ffd75e", "#ffd75e", "#3a1470"],
    fitr: ["#138a86", "#ffd676", "#ffd676", "#06343a"],
    arafa: ["#e08a2c", "#fff3cf", "#fff3cf", "#23521f"],
    mawlid: ["#1c9a68", "#ffe092", "#ffe092", "#1b1f66"],
    love: ["#ff5c86", "#fff", "#a80f3e", "#fff", "#fff", ["#ff4d74", "#fff", "#ffb13d"]],
    women: ["#ffb84d", "#c83c92", "#c83c92", "#fff", "#ffc4e2"],
    xmas: ["#d8263c", "#ffd75e", "#127a42", "#fff", "#ffe9a8"],
    vip: ["#2b2621", "#e2bd78", "#e2bd78", "#1d1406"],
    gift: ["#fff", "#dba348", "#a80f3e", "#fff", "#ffc46b", ["#c91a50", "#ffc531", "#ff8dab"]],
    gem: ["#1f8b9c", "#e9fcff", "#e9fcff", "#06404c", "#bff6fb", ["#8ff0ee", "#fff", "#3bb8cc"]],
};
/** The clubs, each with its own two colors. A win brings the ball, and a loss brings a heart. */
const clubs: Record<string, [Paint, string, string]> = {
    arsenal: [["#ffd257", "#fff", "#fff", "#8f0a18", undefined, ["#fff", "#ffd257", "#ff8a8a"]], "#ff3b4e", "#c20d22"],
    united: [["#d3121f", "#ffd21f", "#ffd21f", "#1a1012", undefined, ["#d3121f", "#ffd21f", "#fff"]], "#f0202f", "#a90b17"],
    city: [["#f2f8ff", "#3f8fca", "#9bd3f7", "#0c2340", "#cfeaff", ["#9bd3f7", "#fff", "#ffd257"]], "#9bd3f7", "#5fa9d8"],
    chelsea: [["#2f62e0", "#ffd257", "#ffd257", "#0a1f55", undefined, ["#6f9bff", "#fff", "#ffd257"]], "#4a80ff", "#2a56c4"],
    liverpool: [["#1f9c83", "#f6d98a", "#f6d98a", "#4a0510", undefined, ["#f6d98a", "#fff", "#4fd0b5"]], "#ff3f52", "#b80f22"],
};

/** Where a piece flies to, and with which of the two waves. */
const fly = (x: number, y: number, wave: number, what: string) =>
    `<g class="c${wave}" style="--dx:${x}px;--dy:${y}px">${what}</g>`;
const money = (r: number) =>
    `<circle cx="60.800" cy="84.800" r="${r}" fill="#a8620a"/><circle cx="60" cy="84" r="${r}" fill="#ffc531"/><circle cx="60" cy="84" r="${(r * 0.62).toFixed(1)}" fill="#ffe08a"/>`;
const bit = (color: string, turn: number) =>
    `<rect x="57.500" y="81" width="5" height="7" rx="1" fill="${color}" transform="rotate(${turn} 60 84)"/>`;

let count = 0;
/** The box of a design. `still`: the design has no movement, and the box stands open. */
export function giftBox(art: string, still = false): string {
    const id = "gx" + ++count;
    const [name, mood] = art.split("-");
    const club = clubs[name];
    const [box, ribbon, label, ink, light = "#ffe27a", bits = ["#ff5f92", "#7fe3ff", "#fff"]] =
        club?.[0] || paint[art] || paint.ticket;
    const comes = club
        ? mood === "sad"
            ? heart(club[1], club[2])
            : ball()
        : out[art] || out.ticket;
    const word = say("bonus");
    // A longer word of a brand's own gets smaller letters.
    const size = Math.min(33, 110 / Math.max(1, [...word].length)).toFixed(1);
    const rays = Array.from({ length: 9 }, (_, i) => {
        const at = (a: number) =>
            `${(62 + 54 * Math.cos(a)).toFixed(1)} ${(44 + 54 * Math.sin(a)).toFixed(1)}`;
        return `M62 44L${at((i * Math.PI) / 4.5 - 0.13)}L${at((i * Math.PI) / 4.5 + 0.13)}Z`;
    }).join("");
    // prettier-ignore
    return `<div class="gx${still ? " still" : ""}" role="img" aria-label="${word}" style="--b:${box};--r:${ribbon};--l:${label};--li:${ink};--lt:${light}"><svg viewBox="0 0 120 140" aria-hidden="true"><defs><radialGradient id="${id}g"><stop offset="0" stop-color="#fffbe8"/><stop offset=".3" stop-color="${light}" stop-opacity=".85"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient><linearGradient id="${id}b" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff6c4"/><stop offset=".3" stop-color="${light}" stop-opacity=".6"/><stop offset=".85" stop-color="${light}" stop-opacity="0"/></linearGradient></defs><g class="lit"><g class="ray"><path opacity=".5" d="${rays}"/></g><circle cx="62" cy="52" r="50" fill="url(#${id}g)"/></g><g class="all"><path class="in" d="M24 76H96V92H24Z"/><path class="lit" fill="url(#${id}b)" d="M26 86L6 20H114L94 86Z"/><g class="lid"><path class="bx1" d="M15 66H105V84H15Z"/><path class="bx2" d="M76 66H105V84H76ZM15 80H105V84H15Z"/><path class="rb" d="M52 66H68V84H52Z"/><path class="rb" fill-rule="evenodd" d="M60 67C36 69 24 52 33 43C45 33 57 51 60 67C63 51 75 33 87 43C96 52 84 69 60 67ZM52 60C50 51 42 46 38 49C36 54 43 60 52 60ZM68 60C77 60 84 54 82 49C78 46 70 51 68 60Z"/><rect class="rk" x="54" y="58" width="12" height="11" rx="4"/></g>${fly(-44, -62, 1, money(6.5))}${fly(-30, -76, 2, bit(bits[0], 30))}${fly(46, -50, 2, money(7))}${fly(30, -80, 1, bit(bits[1], 30))}${fly(50, -66, 1, bit(bits[2], 80))}${fly(8, -84, 2, money(5.5))}${fly(-50, -44, 2, bit(bits[1], 10))}<g class="hero"><g transform="translate(71 34) scale(1.28)"><g class="turn">${comes}</g></g></g><path class="bx1" d="M22 82H98V130Q98 134 94 134H26Q22 134 22 130Z"/><path class="bx2" d="M76 82H98V130Q98 134 94 134H76Z"/><path class="rb" d="M52 82H68V134H52Z"/><path d="M22 82H98V86H22Z" opacity=".22"/><g class="tag"><path class="lb" d="M5 90H115L108 107L115 124H5L12 107Z"/><text class="lw" x="60" y="${(107 + Number(size) * 0.395).toFixed(1)}" text-anchor="middle" style="font-size:${size}px">${word}</text></g></g></svg></div>`;
}
