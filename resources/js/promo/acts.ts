/**
 * What happens in a football picture: the ball flies into the goal and it is
 * celebrated, or the fans swing the name of their club. At rest each picture
 * is exactly the design that was approved. The moving parts are a second
 * drawing on top, so the picture itself is never painted again. Everything is
 * SVG and CSS (promo.css), with no script.
 */
import { rnd } from "./art-kit";

/** In a picture: from here on it is what an act moves. */
export const ACT = "<!--act-->";

const ballSrc = new URL("./scenes/ball.webp", import.meta.url).href;
const pitch: Record<string, string> = {
    ucl: new URL("./scenes/ucl-pitch.webp", import.meta.url).href,
    "ucl-knockout": new URL("./scenes/ucl-knockout-pitch.webp", import.meta.url).href,
    "ucl-final": new URL("./scenes/ucl-final-pitch.webp", import.meta.url).href,
};
// The Champions League pictures are three times this size.
const at = (x: number, y: number, x1: number, y1: number) =>
    `x="${(x / 3).toFixed(2)}" y="${(y / 3).toFixed(2)}" width="${((x1 - x) / 3).toFixed(2)}" height="${((y1 - y) / 3).toFixed(2)}"`;

interface Kick {
    /** Where the ball lies, and its radius. `new` is a ball that the picture itself doesn't have. */
    from: [number, number, number];
    fresh?: true;
    /** Where it goes in, how small it is there, and where it comes to lie. */
    to: [number, number, number];
    down: number;
    /** How far above the straight line the ball flies. */
    lift: number;
    colors: string[];
}
const kick: Record<string, Kick> = {
    match: { from: [130, 230, 62], to: [272, 150, 0.32], down: 222, lift: 46, colors: ["#d9ff5a", "#ffffff", "#ffd75e"] },
    ucl: { from: [237.3, 247.2, 26.6], to: [354, 210, 0.44], down: 226, lift: 74, colors: ["#8fd8ff", "#ffffff", "#c9a6ff"] },
    "ucl-knockout": { from: [237.2, 249.2, 21.9], to: [330, 88, 0.6], down: 206, lift: 34, colors: ["#ff9ccc", "#ffffff", "#ffd75e"] },
    "ucl-final": { from: [237.3, 240.6, 52.4], to: [358, 197, 0.25], down: 210, lift: 70, colors: ["#ffd75e", "#ffffff", "#f0b030"] },
    "ucl-tonight": { from: [120, 292, 24], fresh: true, to: [237, 196, 0.3], down: 206, lift: 120, colors: ["#8ff3ff", "#ffffff", "#ffe08a"] },
    "ucl-week": { from: [118, 288, 24], fresh: true, to: [250, 208, 0.34], down: 217, lift: 90, colors: ["#e0b0ff", "#ffffff", "#ffd75e"] },
};

/** A goal of light that shows up for the kick. */
const goal = (x: number, y: number, w: number, h: number, posts = true) => {
    const step = w > 120 ? 15 : 7;
    const lines = [
        ...Array.from({ length: Math.round(w / step) - 1 }, (_, i) => `M${x + (i + 1) * step} ${y}V${y + h}`),
        ...Array.from({ length: Math.round(h / step) - 1 }, (_, i) => `M${x} ${y + (i + 1) * step}H${x + w}`),
    ].join("");
    return `<g class="gl"><g class="nt"><path d="${lines}" stroke="#fff" stroke-width="${posts ? 0.8 : 1}" opacity=".6" fill="none"/></g>${posts ? `<path d="M${x} ${y + h}V${y}H${x + w}V${y + h}" fill="none" stroke="#fff" stroke-width="7" opacity=".28" stroke-linejoin="round"/><path d="M${x} ${y + h}V${y}H${x + w}V${y + h}" fill="none" stroke="#fff" stroke-width="3.6" stroke-linejoin="round"/>` : ""}</g>`;
};
const goals: Record<string, string> = {
    ucl: goal(308, 192, 90, 46),
    "ucl-knockout": goal(98.5, 50.5, 279, 169, false),
    "ucl-final": goal(314, 174, 88, 48),
    "ucl-week": goal(205, 196, 64, 30),
};

/** Paper that flies out of the goal, a ring of light, and a flash. */
function cheer(u: string, { to, colors }: Kick, size: number) {
    const next = rnd(41);
    const paper = Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * 2 * Math.PI + next() * 0.3;
        const far = size * (0.55 + next() * 0.65);
        const w = 6 + next() * 5;
        return `<g class="pp-bit" style="--dx:${(far * Math.cos(a) * 1.25).toFixed(0)}px;--dy:${(far * Math.sin(a) - size * 0.25).toFixed(0)}px;--r:${(next() * 540 - 270).toFixed(0)}deg"><rect x="${(-w / 2).toFixed(1)}" y="${(-w * 0.7).toFixed(1)}" width="${w.toFixed(1)}" height="${(w * 1.4).toFixed(1)}" rx="1" fill="${colors[i % 3]}"/></g>`;
    }).join("");
    return `<defs><radialGradient id="${u}f"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="${colors[0]}" stop-opacity=".5"/><stop offset="1" stop-color="${colors[0]}" stop-opacity="0"/></radialGradient></defs><g transform="translate(${to[0]} ${to[1]})"><circle class="fl" r="${size}" fill="url(#${u}f)"/><circle class="rg" r="${size}" fill="none" stroke="${colors[0]}" stroke-width="3"/>${paper}</g>`;
}

function score(name: string, ball: string, shadow = "") {
    const one = kick[name];
    const [x, y, r] = one.from;
    const [gx, gy, k] = one.to;
    const vars = `--gx:${(gx - x).toFixed(1)}px;--gy:${(gy - y).toFixed(1)}px;--top:${(Math.min(gy, y) - y - one.lift).toFixed(1)}px;--gd:${(one.down - y).toFixed(1)}px;--k:${k}`;
    const flying = `<g transform="translate(${x} ${y})" style="${vars}"${one.fresh ? ' class="fresh"' : ""}>${shadow}<g class="bx"><g class="by"><g class="bs">${ball}</g></g></g></g>`;
    return { flying, one };
}
const photo = (r: number) =>
    `<image href="${ballSrc}" x="${-r * 1.022}" y="${-r * 1.022}" width="${r * 2.044}" height="${r * 2.044}"/>`;
const gone = (name: string, ...box: [number, number, number, number]) =>
    `<image class="gone" href="${pitch[name]}" ${at(...box)} preserveAspectRatio="none"/>`;

const scene = (name: string, under = "", size = 60) => (u: string) => {
    const { flying, one } = score(name, photo(kick[name].from[2]));
    return under + (goals[name] || "") + flying + cheer(u, one, size);
};

/** What moves in each picture. `parts` is what the picture itself has after ACT. */
export const ACTS: Record<string, (u: string, parts: string) => string> = {
    match: (u, parts) => {
        // The picture draws the ball in its place. Here it starts from the middle of itself.
        const [, shadow, ball] = parts.match(/^(<ellipse[^>]*>)([\s\S]*)$/)!;
        const { flying, one } = score(
            "match",
            ball.replace("translate(130 230) ", ""),
            shadow.replace(' cx="142" cy="294"', ' class="sh" cx="12" cy="64"'),
        );
        const next = rnd(17);
        const cameras = Array.from({ length: 14 }, () => {
            const [x, y] = [next() * 475, 138 + next() * 54];
            return `<circle class="cam" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="3.4" fill="#fff" style="--d:${(-next() * 4).toFixed(1)}s"/>`;
        }).join("");
        return `${cameras}${flying}${cheer(u, one, 96)}<g transform="translate(152 226)"><text class="yes" text-anchor="middle" font-family="'Noto Sans Ethiopic',sans-serif" font-weight="900" font-size="76" fill="#fff" stroke="#05331d" stroke-width="10" paint-order="stroke" stroke-linejoin="round">ጎል!</text></g>`;
    },
    ucl: scene("ucl", gone("ucl", 606, 640, 818, 890), 66),
    "ucl-knockout": scene("ucl-knockout", gone("ucl-knockout", 622, 664, 802, 906), 92),
    "ucl-final": scene("ucl-final", gone("ucl-final", 528, 542, 896, 926), 70),
    "ucl-tonight": scene("ucl-tonight", "", 110),
    "ucl-week": scene("ucl-week", "", 78),
};

/** A picture with its act on top. One without an act stays as it is. */
export function lively(name: string, u: string, drawn: string) {
    const [picture, rest = ""] = drawn.split(ACT);
    const parts = rest.replace(/<\/svg>$/, "");
    const act = ACTS[name]?.(u, parts) || parts;
    if (!act) return drawn;
    const open = drawn.slice(0, drawn.indexOf(">") + 1);
    const twin = open.includes(' class="')
        ? open.replace(' class="', ' class="act ')
        : open.replace("<svg", '<svg class="act"');
    return `${picture}${rest ? "</svg>" : ""}${twin}${act}</svg>`;
}
