/**
 * The drawings of the feature of the day, three for each feature. They are
 * built from a few parts, in a field of 200 by 140, with one light from the top
 * left. Nothing here is a photo or belongs to a team, a bank or another brand.
 * The classes move a part when its picture is the one that is spoken of.
 */
/** Colors that the parts share. Once in every document or shadow root that shows a feature. */
export const shared = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="k-paper" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e3e8ee"/></linearGradient>
<linearGradient id="k-gold" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".5" stop-color="#ffcf33"/><stop offset="1" stop-color="#e39a0b"/></linearGradient>
<linearGradient id="k-note" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fe0a6"/><stop offset="1" stop-color="#3fa868"/></linearGradient>
<linearGradient id="k-dark" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#2d3a4d"/><stop offset="1" stop-color="#0d1420"/></linearGradient>
<linearGradient id="k-steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".5" stop-color="#b9c4cf"/><stop offset="1" stop-color="#eef2f6"/></linearGradient>
<linearGradient id="k-skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b97a4e"/><stop offset="1" stop-color="#8a5230"/></linearGradient>
<linearGradient id="k-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fd07c"/><stop offset="1" stop-color="#0c9650"/></linearGradient>
<linearGradient id="k-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a5c"/><stop offset="1" stop-color="#d42a24"/></linearGradient>
</defs></svg>`;
const g = (x: number, y: number, inner: string, cls = "", w = 0, r = 0) =>
    `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ""}"><g${cls ? ` class="${cls}"` : ""}${w ? ` style="--w:${w}s"` : ""}>${inner}</g></g>`;
const sq = (x: number, y: number, w: number, h: number, r: number, fill: string, more = "") =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const tx = (x: number, y: number, s: number, fill: string, t: string, more = "") =>
    `<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" text-anchor="middle" ${more}>${t}</text>`;
const floor = (x: number, y: number, rx: number) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.11}" fill="#000" opacity=".28"/>`;
const tick = (x: number, y: number, r: number, cls = "pop", w = 0) =>
    g(
        x,
        y,
        `<circle r="${r + 2.5}" fill="#fff"/><circle r="${r}" fill="url(#k-green)"/><path d="M${-r * 0.45} ${r * 0.05}L${-r * 0.1} ${r * 0.4}L${r * 0.5} ${-r * 0.35}" fill="none" stroke="#fff" stroke-width="${r * 0.28}" stroke-linecap="round" stroke-linejoin="round"/>`,
        cls,
        w,
    );
const cross = (x: number, y: number, r: number, cls = "pop", w = 0) =>
    g(
        x,
        y,
        `<circle r="${r + 2.5}" fill="#fff"/><circle r="${r}" fill="url(#k-red)"/><path d="M${-r * 0.35} ${-r * 0.35}L${r * 0.35} ${r * 0.35}M${r * 0.35} ${-r * 0.35}L${-r * 0.35} ${r * 0.35}" stroke="#fff" stroke-width="${r * 0.28}" stroke-linecap="round"/>`,
        cls,
        w,
    );
/** A banknote of nobody's: a frame, a medallion and the word birr. */
const note = (w = 92, h = 46) =>
    `${sq(2, 4, w, h, 5, "#000", 'opacity=".25"')}${sq(0, 0, w, h, 5, "url(#k-note)")}${sq(4, 4, w - 8, h - 8, 3, "none", 'stroke="#eafff0" stroke-width="1.6" opacity=".8"')}<circle cx="${w / 2}" cy="${h / 2}" r="${h * 0.3}" fill="#eafff0"/>${tx(w / 2, h / 2 + h * 0.11, h * 0.3, "#1b7a44", "ብር")}<circle cx="13" cy="${h / 2}" r="3.4" fill="#1b7a44" opacity=".55"/><circle cx="${w - 13}" cy="${h / 2}" r="3.4" fill="#1b7a44" opacity=".55"/>`;
const coin = (r = 13) =>
    `<ellipse cy="3.5" rx="${r}" ry="${r}" fill="#a86c05"/><circle r="${r}" fill="url(#k-gold)"/><circle r="${r * 0.72}" fill="none" stroke="#c98a10" stroke-width="1.6"/>${tx(0, r * 0.3, r * 0.72, "#8a5a00", "ብር")}`;
const shirt = (fill: string, s = 1) =>
    `<g transform="scale(${s})"><path d="M-9-14L-20-8L-15 2L-10 0V15H10V0L15 2L20-8L9-14Q0-7-9-14Z" fill="${fill}"/><path d="M0-10Q5-10 9-14L20-8L15 2L10 0V15H0Z" fill="#000" opacity=".16"/></g>`;
const ball = (r = 12) =>
    `<circle r="${r}" fill="url(#k-paper)"/><path d="M0 ${-r * 0.42}L${r * 0.4} ${-r * 0.13}L${r * 0.25} ${r * 0.34}H${-r * 0.25}L${-r * 0.4} ${-r * 0.13}Z" fill="#1a2230"/><path d="M0 ${-r * 0.42}V${-r}M${r * 0.4} ${-r * 0.13}L${r * 0.94} ${-r * 0.32}M${r * 0.25} ${r * 0.34}L${r * 0.58} ${r * 0.8}M${-r * 0.25} ${r * 0.34}L${-r * 0.58} ${r * 0.8}M${-r * 0.4} ${-r * 0.13}L${-r * 0.94} ${-r * 0.32}" stroke="#1a2230" stroke-width="${r * 0.12}"/>`;
/** A bet slip with a torn lower edge. Each row: [colour of the pick, mark]. */
const slip = (w: number, rows: [string, string?][], { head = "#0b8a50", mark = "" } = {}) => {
    const h = 22 + rows.length * 21 + 22,
        n = Math.round(w / 8),
        s = w / n;
    const edge = Array.from({ length: n }, (_, i) => `l${-s / 2} 5l${-s / 2}-5`).join("");
    const paper = `M0 6Q0 0 6 0H${w - 6}Q${w} 0 ${w} 6V${h}${edge}Z`;
    return `<path d="${paper}" transform="translate(4 6)" fill="#000" opacity=".25"/><path d="${paper}" fill="url(#k-paper)"/><path d="M0 16V6Q0 0 6 0H${w - 6}Q${w} 0 ${w} 6V16Z" fill="${head}"/>${tx(w / 2, 11.8, 9, "#fff", "ትኬት")}${rows.map(([c, m], i) => row(0, 20 + i * 21, w, c, m)).join("")}<path d="M7 ${h - 19}H${w - 7}" stroke="#9aa5b1" stroke-width="1.5" stroke-dasharray="3 3"/>${sq(9, h - 13, w * 0.34, 6, 3, "#8994a1")}${sq(w * 0.56, h - 15, w * 0.36, 10, 4, "#172231")}${mark}`;
};
const row = (x: number, y: number, w: number, c: string, m = "") =>
    `<g transform="translate(${x} ${y})">${sq(6, 1, w - 12, 18, 5, "#fff")}<g transform="translate(17 10)">${shirt(c, 0.42)}</g>${sq(29, 5, w * 0.34, 4, 2, "#4b5767")}${sq(29, 12, w * 0.22, 3, 1.5, "#aab3bd")}${m === "ok" ? `<circle cx="${w - 17}" cy="10" r="6" fill="#16a75c"/><path d="M${w - 20} 10l2.3 2.3 4-4.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` : m === "no" ? `<circle cx="${w - 17}" cy="10" r="6" fill="#d9342c"/><path d="M${w - 19.3} 7.7l4.6 4.6m0-4.6l-4.6 4.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>` : m === "up" ? `${sq(w - 31, 3, 23, 14, 4, "url(#k-gold)")}<path d="M${w - 19.5} 14V6.5m-3.5 3.5l3.5-3.5 3.5 3.5" fill="none" stroke="#6b4300" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : sq(w - 29, 5, 20, 10, 4, "#dfe5eb")}</g>`;
const live = (x: number, y: number, w = 0) =>
    g(
        x,
        y,
        `${sq(-23, -9, 46, 18, 9, "#0d1420")}<circle cx="-12" r="4" fill="#35e08a" class="blink"/>${tx(6, 3.6, 10, "#fff", "LIVE")}`,
        "pop",
        w,
    );
const phone = (inner: string) =>
    `${sq(3, 6, 66, 118, 12, "#000", 'opacity=".28"')}${sq(0, 0, 66, 118, 12, "#0b111b")}${sq(1.2, 1.2, 63.6, 115.6, 11, "none", 'stroke="#64748b" stroke-width="1.2"')}${sq(5, 6, 56, 106, 8, "#f3f6f9")}${sq(23, 8.5, 20, 4, 2, "#0b111b")}${inner}`;
/** A hand from the lower right that touches the point 0 0. */
const finger = `<path d="M-5 2Q-5-4 0-4T5 2V20L24 24Q32 26 31 35L28 62H2L-15 38Q-19 31-13 29L-5 33Z" fill="#000" opacity=".22" transform="translate(3 4)"/><path d="M-5 2Q-5-4 0-4T5 2V20L24 24Q32 26 31 35L28 62H2L-15 38Q-19 31-13 29L-5 33Z" fill="url(#k-skin)"/><path d="M5 20V31M14 22V32M23 24V33" stroke="#6b3d22" stroke-width="1.6" stroke-linecap="round" opacity=".7"/><path d="M-2.8 1Q-2.8-2 0-2T2.8 1V4H-2.8Z" fill="#e9b592"/>`;
const ring = (x: number, y: number, w: number) =>
    g(x, y, `<circle r="13" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/>`, "pop", w);
const board = (a: string, b: string) =>
    `${sq(4, 6, 118, 58, 9, "#000", 'opacity=".28"')}${sq(0, 0, 118, 58, 9, "url(#k-dark)")}${sq(1.5, 1.5, 115, 55, 8, "none", 'stroke="#ffffff38" stroke-width="1.5"')}${sq(10, 9, 42, 40, 6, "#05080d")}${sq(66, 9, 42, 40, 6, "#05080d")}${tx(31, 41, 33, "#ffe27a", a)}${tx(87, 41, 33, b > a ? "#ff8d80" : "#ffe27a", b)}<circle cx="59" cy="23" r="3" fill="#ffe27a"/><circle cx="59" cy="36" r="3" fill="#ffe27a"/>`;
const scissors = `<g fill="none" stroke="url(#k-steel)" stroke-width="5" stroke-linecap="round"><path d="M-7 14L6-22"/><path d="M7 14L-6-22"/></g><circle cx="-10" cy="21" r="7.5" fill="none" stroke="#ff5a4a" stroke-width="5"/><circle cx="10" cy="21" r="7.5" fill="none" stroke="#ff5a4a" stroke-width="5"/><circle r="2.2" cy="-5" fill="#56616e"/>`;
const clip = (id: string, d: string) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
const half = (id: string) => `<g clip-path="url(#${id})">${note(104, 54)}</g>`;
const halves = (k: string) =>
    clip("k-l" + k, "M0-4H52l-4 8 8 9-8 9 8 9-8 9 8 9-5 12H-4V-4Z") +
    clip("k-r" + k, "M110-4H52l-4 8 8 9-8 9 8 9-8 9 8 9-5 12H112Z");
const bolt = `<path d="M6-22L-12 4H-1L-6 22L13-5H2Z" fill="url(#k-gold)" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>`;
const versus = (a: string, b: string) =>
    `${sq(3, 5, 128, 62, 10, "#000", 'opacity=".25"')}${sq(0, 0, 128, 62, 10, "url(#k-paper)")}${g(32, 27, shirt(a, 1))}${g(96, 27, shirt(b, 1))}${tx(64, 33, 13, "#4b5767", "VS")}${sq(19, 49, 26, 5, 2.5, "#8994a1")}${sq(83, 49, 26, 5, 2.5, "#8994a1")}`;
const chip = (c: string, w = 86) =>
    `${sq(2, 4, w, 24, 7, "#000", 'opacity=".22"')}${sq(0, 0, w, 24, 7, "url(#k-paper)")}${sq(0, 0, 8, 24, 4, c)}${sq(16, 7, w * 0.42, 5, 2.5, "#4b5767")}${sq(16, 15, w * 0.26, 3.5, 1.7, "#aab3bd")}<circle cx="${w - 15}" cy="12" r="6.5" fill="#16a75c"/><path d="M${w - 18} 12l2.3 2.4 4.2-4.8" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
const R = "#e5383b",
    B = "#2f6fed",
    Y = "#f4a80c",
    G = "#14a05a",
    P = "#8b46d8";

/** The three pictures of each feature. */
export const pictures = {
    partial: [
        floor(100, 128, 62) +
            g(48, 9, slip(104, [[R, "ok"], [B, "ok"], [Y]]), "up") +
            live(152, 22, 0.35),
        floor(100, 122, 74) +
            halves("a") +
            g(40, 46, half("k-la"), "left", 1) +
            g(56, 46, half("k-ra"), "right", 1) +
            `<path d="M100 14V130" stroke="#fff" stroke-width="2" stroke-dasharray="5 5" opacity=".6"/>` +
            g(100, 96, scissors, "snip", 0.1),
        floor(52, 122, 42) +
            floor(149, 122, 42) +
            halves("b") +
            g(10, 44, half("k-lb"), "up") +
            tick(36, 34, 13, "pop", 0.4) +
            g(84, 44, half("k-rb"), "up", 0.2) +
            live(154, 32, 0.6),
    ],
    auto: [
        g(
            40,
            11,
            phone(
                `${sq(11, 20, 44, 6, 3, "#8994a1")}${sq(11, 32, 44, 22, 6, "#fff", 'stroke="#0b8a50" stroke-width="2.4"')}${sq(17, 40, 22, 6, 3, "#172231")}<path d="M44 37V49" stroke="#0b8a50" stroke-width="2.4" class="blink"/>${sq(11, 64, 44, 18, 6, "url(#k-green)")}${sq(23, 71, 20, 4.5, 2.2, "#fff")}${sq(11, 90, 30, 4, 2, "#cdd5dd")}${sq(11, 98, 38, 4, 2, "#cdd5dd")}`,
            ),
            "up",
        ) +
            ring(73, 84, 0.9) +
            g(76, 84, finger, "tap", 0.3) +
            g(
                142,
                42,
                `${sq(-29, -15, 58, 30, 9, "url(#k-gold)")}<path d="M-4 15L-16 25L-14 14Z" fill="#e39a0b"/>${tx(0, 5.5, 15, "#6b4300", "ብር")}`,
                "pop",
                0.25,
            ),
        sq(16, 14, 168, 112, 12, "#05080d", 'opacity=".5"') +
            `<path d="M30 42H170" stroke="#ffcf33" stroke-width="2.6" stroke-dasharray="7 5"/><path d="M34 108L74 94L96 98L132 70L162 48V116H34Z" fill="#35e08a" opacity=".16"/><path pathLength="1" class="draw" d="M34 108L74 94L96 98L132 70L162 42" fill="none" stroke="#35e08a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
            g(
                44,
                32,
                `${sq(-18, -10, 36, 17, 6, "url(#k-gold)")}${tx(0, 2.5, 10, "#6b4300", "ብር")}`,
            ) +
            g(162, 42, `<circle r="9" fill="#fff"/><circle r="5.5" fill="#16a75c"/>`, "ride"),
        floor(100, 124, 60) +
            g(
                67,
                9,
                phone(
                    `<g transform="translate(33 46)"><circle r="17" fill="url(#k-green)"/><path d="M-7.5 1L-2 6.5L8-5.5" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>${sq(15, 72, 36, 5, 2.5, "#4b5767")}${sq(21, 82, 24, 4, 2, "#aab3bd")}`,
                ),
                "up",
            ) +
            g(4, 76, note(74, 38), "drop", 0.35, -8) +
            g(120, 82, note(74, 38), "drop", 0.55, 7) +
            g(40, 46, coin(13), "drop", 0.75) +
            g(162, 50, coin(13), "drop", 0.9),
    ],
    goals: [
        floor(100, 128, 62) +
            g(44, 20, `${slip(112, [[R, "ok"]])}`, "up") +
            g(
                100,
                58,
                `${sq(-52, -11, 104, 24, 7, "none", 'stroke="#16a75c" stroke-width="3.4"')}`,
                "pop",
                0.5,
            ) +
            ring(140, 92, 1) +
            g(142, 92, finger, "tap", 0.5),
        `<path d="M-200 104H400V240H-200Z" fill="#0f7a3c"/><path d="M-200 104H400" stroke="#fff" stroke-width="2" opacity=".6"/><g stroke="#fff" opacity=".35" stroke-width="1.2"><path d="M150 60H196M150 72H196M150 84H196M150 96H196M158 50V104M170 50V104M182 50V104"/></g><path d="M146 104V48H200" fill="none" stroke="#fff" stroke-width="4.5"/>` +
            g(20, 12, board("2", "0"), "drop") +
            floor(168, 122, 12) +
            g(168, 106, ball(14), "right", 0.3) +
            g(56, 104, shirt(R, 0.95), "up", 0.35),
        g(8, 14, board("2", "3"), "up") +
            floor(146, 130, 42) +
            g(108, 40, `${slip(78, [[R, "ok"]])}`, "up", 0.25) +
            g(
                146,
                102,
                `<g transform="rotate(-9)">${sq(-43, -15, 86, 30, 8, "url(#k-gold)", 'stroke="#fff" stroke-width="3"')}${tx(0, 6.3, 17, "#5c3a00", "አሸንፏል")}</g>`,
                "pop",
                0.7,
            ),
    ],
    edit: [
        floor(92, 130, 60) +
            g(38, 8, slip(108, [[R], [B], [Y]]), "up") +
            g(
                150,
                78,
                `<g transform="rotate(38)"><path d="M-7-44H7V20L0 36L-7 20Z" fill="#000" opacity=".22" transform="translate(4 3)"/><path d="M-7-36H7V20H-7Z" fill="url(#k-gold)"/><path d="M1-36H7V20H1Z" fill="#000" opacity=".12"/><path d="M-7-46Q-7-50-3-50H3Q7-50 7-46V-36H-7Z" fill="#ff6a5c"/><path d="M-7-38H7V-33H-7Z" fill="url(#k-steel)"/><path d="M-7 20H7L0 36Z" fill="#f3d9b5"/><path d="M-2.8 30H2.8L0 36Z" fill="#1a2230"/></g>`,
                "pop",
                0.4,
            ),
        floor(100, 130, 66) +
            g(40, 8, slip(120, [[R], ["#cfd6dd"], [Y]]), "") +
            g(
                40,
                49,
                `${sq(3, 1, 114, 20, 6, "#ffd9d5")}${row(0, 0.5, 120, B, "no")}`,
                "bye",
                0.7,
            ) +
            g(
                40,
                49,
                `<g>${sq(-4, -3, 128, 27, 8, "#000", 'opacity=".2"')}${sq(-6, -5, 132, 27, 8, "url(#k-gold)")}${row(0, -1.5, 120, G, "ok")}</g>`,
                "left",
                1.2,
            ),
        floor(100, 130, 60) +
            g(
                46,
                8,
                slip(108, [[R], [G], [Y]], {
                    mark: sq(4, 40, 100, 21, 6, "none", 'stroke="#16a75c" stroke-width="3"'),
                }),
                "up",
            ) +
            tick(154, 92, 21, "pop", 0.4),
    ],
    cash: [
        floor(100, 128, 60) +
            g(
                46,
                14,
                slip(108, [
                    [R, "no"],
                    [B, "ok"],
                    [Y, "no"],
                ]),
                "up",
            ) +
            cross(156, 34, 16, "pop", 0.4),
        floor(70, 128, 44) +
            g(
                70,
                68,
                `<circle r="48" fill="#000" opacity=".22" cx="3" cy="5"/><circle r="48" fill="url(#k-paper)"/><path d="M0 0V-48A48 48 0 0 1 28.2-38.8Z" fill="url(#k-gold)"/><circle r="29" fill="#172231"/>${tx(0, 7, 21, "#ffe27a", "10%")}`,
                "pop",
            ) +
            g(
                132,
                30,
                `${sq(2, 4, 58, 28, 8, "#000", 'opacity=".22"')}${sq(0, 0, 58, 28, 8, "url(#k-red)")}${tx(29, 19, 14, "#fff", "1,000")}`,
                "left",
                0.35,
            ) +
            g(
                132,
                80,
                `${sq(2, 4, 58, 28, 8, "#000", 'opacity=".22"')}${sq(0, 0, 58, 28, 8, "url(#k-gold)")}${tx(29, 19.5, 15, "#5c3a00", "100")}`,
                "left",
                0.9,
            ) +
            `<path d="M161 63V74m-5-4.5l5 5 5-5" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
        floor(100, 126, 66) +
            g(54, 30, note(92, 46), "drop", 0.5, -5) +
            g(
                38,
                56,
                `${sq(3, 5, 124, 66, 12, "#000", 'opacity=".25"')}${sq(0, 0, 124, 66, 12, "#7a4a24")}${sq(0, 0, 124, 66, 12, "url(#k-skin)", 'opacity=".8"')}${sq(5, 5, 114, 56, 9, "none", 'stroke="#f2c79c" stroke-width="1.6" stroke-dasharray="4 3" opacity=".8"')}${sq(88, 22, 42, 23, 9, "#5c3418")}<circle cx="101" cy="33.5" r="5" fill="url(#k-gold)"/>${tx(44, 42, 22, "#fff", "+100")}`,
                "",
            ) +
            g(168, 34, coin(13), "drop", 0.8),
    ],
    boost: [
        g(24, 12, chipRow(R, B), "up") +
            g(24, 51, `${sq(-5, -5, 162, 40, 11, "url(#k-gold)")}${chipRow(G, Y)}`, "up", 0.15) +
            g(24, 96, chipRow(P, "#14a3b8"), "up", 0.3) +
            g(176, 54, bolt, "pop", 0.55),
        floor(100, 128, 66) +
            g(
                40,
                62,
                `${sq(0, 0, 44, 64, 7, "#aab6c4")}${sq(22, 0, 22, 64, 7, "#000", 'opacity=".12"')}`,
                "grow",
            ) +
            g(
                108,
                20,
                `${sq(0, 0, 50, 106, 8, "url(#k-gold)")}${sq(25, 0, 25, 106, 8, "#000", 'opacity=".1"')}`,
                "grow",
                0.35,
            ) +
            `<path pathLength="1" class="draw" style="--w:.6s" d="M36 44Q62 40 88 18" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
            g(
                90,
                16,
                `<path d="M-14-2L4-6L-1 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
                "pop",
                1.6,
            ) +
            tx(133, 78, 14, "#6b4300", "ODDS"),
        floor(100, 124, 60) +
            g(44, 24, slip(112, [[G, "up"]]), "up") +
            tick(156, 96, 17, "pop", 0.5) +
            g(40, 40, bolt, "pop", 0.3),
    ],
    builder: [
        floor(100, 114, 70) + g(36, 36, versus(R, B), "up") + g(100, 34, ball(13), "drop", 0.35),
        g(20, 12, chip(R), "left", 0.1) +
            g(20, 48, chip(Y), "left", 0.4) +
            g(20, 84, chip(B), "left", 0.7) +
            `<path pathLength="1" class="draw" style="--w:.9s" d="M110 24H122Q130 24 130 32V60H146M110 96H122Q130 96 130 88V60M110 60H146" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>` +
            g(
                166,
                60,
                `<circle r="20" fill="#000" opacity=".22" cx="2" cy="4"/><circle r="20" fill="url(#k-gold)"/>${tx(0, 9, 25, "#5c3a00", "1")}`,
                "pop",
                1.6,
            ),
        floor(100, 130, 62) +
            g(
                42,
                8,
                slip(
                    116,
                    [
                        [R, "ok"],
                        [Y, "ok"],
                        [B, "ok"],
                    ],
                    { head: "#e39a0b" },
                ),
                "up",
            ) +
            g(
                152,
                100,
                `<circle r="25" fill="#fff"/><circle r="22" fill="url(#k-gold)"/><path d="M0 12V-10m-9 9l9-9 9 9" fill="none" stroke="#5c3a00" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
                "pop",
                0.45,
            ),
    ],
    generator: [
        g(
            26,
            18,
            `${sq(3, 5, 148, 44, 11, "#000", 'opacity=".22"')}${sq(0, 0, 148, 44, 11, "url(#k-paper)")}${sq(12, 10, 46, 5, 2.5, "#8994a1")}${sq(12, 22, 62, 11, 4, "#172231")}${g(126, 21, coin(12))}`,
            "up",
        ) +
            g(
                26,
                76,
                `${sq(3, 5, 148, 44, 11, "#000", 'opacity=".22"')}${sq(0, 0, 148, 44, 11, "url(#k-paper)", 'stroke="#ffcf33" stroke-width="3"')}${sq(12, 10, 58, 5, 2.5, "#8994a1")}${sq(12, 22, 84, 11, 4, "#172231")}${g(118, 20, coin(10))}${g(128, 24, coin(10))}`,
                "up",
                0.25,
            ),
        floor(100, 124, 54) +
            g(84, 64, gear(34, "url(#k-gold)", "#a86c05"), "spin") +
            g(137, 92, gear(22, "url(#k-steel)", "#6f7c89"), "spin"),
        floor(100, 130, 74) +
            `<clipPath id="k-out"><path d="M0 48H200V240H0Z"/></clipPath><g clip-path="url(#k-out)">${g(52, 44, slip(96, [[R], [B], [Y]]), "drop", 0.2)}</g>` +
            g(
                34,
                16,
                `${sq(3, 5, 132, 40, 10, "#000", 'opacity=".25"')}${sq(0, 0, 132, 40, 10, "url(#k-dark)")}${sq(12, 28, 108, 7, 3.5, "#05080d")}<circle cx="18" cy="14" r="4" fill="#35e08a" class="blink"/>${sq(30, 11, 40, 6, 3, "#64748b")}`,
            ),
    ],
};
function chipRow(a: string, b: string) {
    return `${sq(2, 4, 152, 30, 8, "#000", 'opacity=".2"')}${sq(0, 0, 152, 30, 8, "url(#k-paper)")}${g(20, 15, shirt(a, 0.62))}${tx(41, 19, 9, "#8994a1", "VS")}${g(62, 15, shirt(b, 0.62))}${sq(88, 8, 24, 14, 4, "#dfe5eb")}${sq(118, 8, 24, 14, 4, "#dfe5eb")}`;
}
function gear(r: number, fill: string, dark: string) {
    const t = Array.from(
        { length: 8 },
        (_, i) =>
            `<rect x="${-r * 0.19}" y="${-r * 1.24}" width="${r * 0.38}" height="${r * 0.5}" rx="${r * 0.08}" transform="rotate(${i * 45})"/>`,
    ).join("");
    return `<g fill="${fill}">${t}<circle r="${r}"/></g><circle r="${r * 0.62}" fill="${dark}" opacity=".35"/><circle r="${r * 0.36}" fill="#0d1420"/>`;
}

/** The color of each drawing, the light on it and its shade. */
export const tones: Record<Picture, [string, string, string]> = {
    partial: ["#0f7a48", "#25a866", "#06361f"],
    auto: ["#1450b8", "#2f7df0", "#08235a"],
    goals: ["#a3173a", "#d93a5c", "#4a0718"],
    edit: ["#0c7282", "#1fa5b5", "#04323b"],
    cash: ["#6b2bb0", "#9853e0", "#2c0f52"],
    boost: ["#c4460c", "#f0762a", "#5a1b02"],
    builder: ["#27389e", "#4a63dd", "#101a52"],
    generator: ["#3c4656", "#66748a", "#171d27"],
};
export type Picture = keyof typeof pictures;
