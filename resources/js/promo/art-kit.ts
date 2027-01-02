// What every picture is drawn with. Each one is 475 by 322.
import { hands } from "./time";

let box = "0 0 475 322";
let now = 0;
/** Draw with this part of the picture in view, at this time. */
export function inside(view: string, art: () => string, time = now): string {
    const before = [box, now] as const;
    [box, now] = [view, time];
    const drawn = art();
    [box, now] = before;
    return drawn;
}
export const clockHands = () => hands(now);
/** The year that the New Year picture wishes for. It is the next one from July on. */
export const yearAt = (time: number) => new Date(time + 3 * 36e5 + 184 * 864e5).getUTCFullYear();
export const year = () => yearAt(now);
export const poly = (n: number, R: number, r: number, cx: number, cy: number, a0 = 0) =>
    Array.from({ length: n * 2 }, (_, i) => {
        const a = a0 + (i * Math.PI) / n - Math.PI / 2,
            q = i % 2 ? r : R;
        return (cx + q * Math.cos(a)).toFixed(1) + "," + (cy + q * Math.sin(a)).toFixed(1);
    }).join(" ");
export const rnd = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const svg = (b: string, o = "") =>
    `<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"${o}>${b}</svg>`;
export const grad = (id: string, stops: [number, string][], v = 1) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
export const petal = (x: number, y: number, r: number, rot = 0) =>
    `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${r / 50})">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<g transform="rotate(${a})"><path d="M0-8C-17-20-15-46 0-50C15-46 17-20 0-8Z" fill="#ffc400"/><path d="M0-8C9-18 13-40 0-50C15-46 17-20 0-8Z" fill="#f09a00"/></g>`).join("")}<circle r="13" fill="#8a4300"/><circle cx="-3" cy="-3" r="8" fill="#c46a08"/></g>`;

/** The leather ball, 62 in radius around 0 0. `p` names its gradient and its edge. */
// prettier-ignore
export const leather = (p: string) =>
    `<circle r="62" fill="url(#${p}b)"/><g clip-path="url(#${p}c)" fill="#13201b"><polygon points="${Array.from({length:5},(_,i)=>{const a=i*1.2566-1.5708;return (22*Math.cos(a)).toFixed(1)+','+(22*Math.sin(a)).toFixed(1)}).join(' ')}"/>${Array.from({length:5},(_,i)=>`<g transform="rotate(${i*72})"><path d="M0-22V-44" stroke="#13201b" stroke-width="3"/><path d="M-19-64L-13-46L0-42L13-46L19-64Z"/><path d="M13-46L30-37M-13-46L-30-37" stroke="#13201b" stroke-width="3"/></g>`).join('')}</g>`;
export const leatherDefs = (p: string) =>
    `<radialGradient id="${p}b" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#eef2f0"/><stop offset="1" stop-color="#93a8a0"/></radialGradient><clipPath id="${p}c"><circle r="62"/></clipPath>`;
