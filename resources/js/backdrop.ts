/**
 * Simple moving backgrounds: fireworks, confetti, lanterns and so on. They are
 * plain HTML and CSS. Every part moves by transform and opacity only, so the
 * graphics chip of a phone does the work. There is no script, no extra request
 * and no picture to load. The parts stay behind the words of a card.
 */
export const backdrops = [
    ["none", "No moving background"],
    ["fireworks", "Fireworks"],
    ["lanterns", "Lanterns and stars"],
    ["stars", "Twinkling stars"],
    ["confetti", "Confetti"],
    ["rain", "Soft rain"],
    ["lights", "Stadium lights"],
    ["coins", "Floating coins"],
    ["money", "Money rain"],
    ["flowers", "Yellow flowers"],
    ["petals", "Petals"],
    ["hearts", "Hearts"],
    ["snow", "Snow"],
    ["water", "Water drops"],
    ["candles", "Candle glow"],
    ["sparks", "Bonfire sparks"],
    ["steam", "Coffee steam"],
    ["shine", "Passing shine"],
] as const;
export type Backdrop = (typeof backdrops)[number][0];

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Place = Record<string, string | number>;
/** One moving part. `n` is the kind of the part, `inside` what turns inside it. */
const part = (n: string, at: Place, inside = "") =>
    `<i class="${n}" style="${Object.entries(at)
        .map(([key, value]) => `--${key}:${value}`)
        .join(";")}">${inside}</i>`;

/** Parts that fall or rise across the whole card, spread evenly and never in step. */
function flow(
    n: string,
    count: number,
    seconds: number,
    size: [number, number],
    turn = "",
    wide = 0,
) {
    const next = random(count * 7919 + n.length * 104729 + n.charCodeAt(0));
    // On a wide widget the same number would look thin, so it gets more of them.
    return Array.from({ length: count + wide }, (_, i) => {
        const time = seconds * (0.8 + next() * 0.5);
        return part(
            `${n} v${i % 4}${i < count ? "" : " wide"}`,
            {
                x: ((((i * 0.618) % 1) * 0.94 + next() * 0.06) * 100).toFixed(1) + "%",
                y: (8 + next() * 76).toFixed(0) + "%",
                s: (size[0] + next() * (size[1] - size[0])).toFixed(0) + "px",
                t: time.toFixed(1) + "s",
                d: (-time * ((i * 0.381 + next() * 0.2) % 1)).toFixed(1) + "s",
                w: (-26 + next() * 52).toFixed(0) + "px",
                r: (next() > 0.5 ? "" : "-") + (200 + next() * 400).toFixed(0) + "deg",
                o: (0.6 + next() * 0.4).toFixed(2),
            },
            turn,
        );
    }).join("");
}
/** Parts that stay in their place and light up in turn. */
function glow(n: string, count: number, seconds: number, size: [number, number], top = 90) {
    const next = random(count * 6151 + n.length * 7907);
    return Array.from({ length: count }, (_, i) => {
        const time = seconds * (0.7 + next() * 0.7);
        return part(n, {
            x: ((((i * 0.618) % 1) * 0.94 + 0.03) * 100).toFixed(1) + "%",
            y: (4 + next() * (top - 4)).toFixed(0) + "%",
            s: (size[0] + next() * (size[1] - size[0])).toFixed(0) + "px",
            t: time.toFixed(1) + "s",
            d: (-time * next()).toFixed(1) + "s",
        });
    }).join("");
}

const rays = (count: number, from: number, to: number, width: number, turn = 0) =>
    Array.from({ length: count }, (_, i) => {
        const a = ((i + turn) * 2 * Math.PI) / count;
        const at = (r: number) =>
            `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
        return `<path d="M${at(from)}L${at(to)}" stroke-width="${width}"/>`;
    }).join("");
const dots = (count: number, r: number, size: number, turn = 0) =>
    Array.from({ length: count }, (_, i) => {
        const a = ((i + turn) * 2 * Math.PI) / count;
        return `<circle cx="${(50 + r * Math.cos(a)).toFixed(1)}" cy="${(50 + r * Math.sin(a)).toFixed(1)}" r="${size}"/>`;
    }).join("");
const burst = `<svg viewBox="0 0 100 100"><g stroke="currentColor" stroke-linecap="round" fill="none">${rays(14, 22, 38, 1.7)}${rays(14, 13, 24, 1.1, 0.5)}</g><g fill="currentColor">${dots(14, 45, 2)}${dots(14, 31, 1.4, 0.5)}</g></svg>`;
const lantern = `<svg viewBox="0 0 60 150"><path d="M30 0V52" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><path d="M30 46a7 7 0 1 1 .1 0ZM30 43a4 4 0 1 0-.1 0Z" fill-rule="evenodd"/><path d="M16 66Q18 54 30 51Q42 54 44 66Z"/><path d="M13 66H47V70H13ZM15 114H45V118H15Z"/><path d="M20 118H40L35 126H25Z"/><circle cx="30" cy="131" r="3"/></g><path d="M17 70H43L46 92L41 114H19L14 92Z" fill="#fff3c4" opacity=".92"/><path d="M17 70H43L46 92L41 114H19L14 92ZM30 70V114M14 92H46M17 70L46 92L30 114L14 92L43 70" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;

// A banknote of no country, with the word for money that the cards use.
const note = `<b><svg viewBox="0 0 80 40"><rect x=".7" y=".7" width="78.6" height="38.6" rx="4" fill="currentColor" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/><rect x="5" y="5" width="70" height="30" rx="2" fill="none" stroke="#fff" stroke-opacity=".6"/><circle cx="40" cy="20" r="11.5" fill="#fff" fill-opacity=".9"/><text x="40" y="24.4" text-anchor="middle" font-family="'Noto Sans Ethiopic',Nyala,sans-serif" font-weight="800" font-size="12" fill="currentColor">ብር</text><path d="M11 12h9M11 16h6M69 28h-9M69 24h-6" stroke="#fff" stroke-opacity=".75" stroke-width="2"/></svg></b>`;

/**
 * Where each burst opens: a share of the width and of the height, its size and
 * its start. A widget has its words on the left, so most of them open elsewhere.
 */
const high = [
    [16, 20, 1, 0],
    [76, 15, 1.15, 0.36],
    [47, 30, 0.8, 0.66],
    [91, 40, 0.75, 0.16],
    [8, 58, 0.7, 0.82],
    [90, 74, 0.7, 0.5],
];
const low = [
    [62, 22, 0.95, 0],
    [84, 32, 1.1, 0.36],
    [96, 12, 0.8, 0.68],
    [50, 88, 0.7, 0.2],
    [6, 92, 0.75, 0.84],
    [44, 24, 1, 0.52],
];
const draw: Record<Exclude<Backdrop, "none">, (big: boolean) => string> = {
    fireworks: (big) =>
        (big ? high : low)
            .map(([x, y, s, d], i) =>
                part(
                    `burst c${i % 3}${!big && i === 5 ? " wide" : ""}`,
                    {
                        x: x + "%",
                        y: y + "%",
                        s: Math.round(s * (big ? 190 : 120)) + "px",
                        t: "4.8s",
                        d: (-4.8 * d).toFixed(2) + "s",
                    },
                    burst,
                ),
            )
            .join("") + glow("star", big ? 12 : 8, 3.4, [5, 11]),
    lanterns: (big) =>
        (big
            ? [
                  [8, 50, 5.2],
                  [28, 68, 6.1],
                  [50, 45, 4.8],
                  [71, 62, 5.7],
                  [91, 52, 5],
              ]
            : [
                  [58, 26, 5.2],
                  [67, 18, 6.1],
                  [95, 25, 4.8],
                  [6, 36, 5.6],
                  [24, 26, 5],
              ]
        )
            .map(([x, s, t], i) =>
                part(
                    "lantern" + (big || i < 3 ? "" : " wide"),
                    { x: x + "%", s: s + "px", t: t + "s", d: (-i * 1.3).toFixed(1) + "s" },
                    lantern,
                ),
            )
            .join("") + glow("star", big ? 16 : 10, 3.6, [6, 14]),
    stars: (big) =>
        glow("star", big ? 24 : 16, 3.4, [6, 17]) +
        part("fall-star", { x: "70%", y: "4%", t: "7s", d: "-2s" }),
    confetti: (big) => flow("bit", big ? 26 : 16, big ? 7 : 5, [7, 12], "", big ? 0 : 12),
    rain: (big) => flow("drop", big ? 24 : 16, big ? 1.9 : 1.3, [22, 40], "", big ? 0 : 16),
    lights: (big) =>
        [
            [6, -34, 16, 9],
            [36, -14, 22, 11],
            [66, 12, -20, 10],
            [94, 34, -14, 12],
        ]
            .map(([x, a, w, t], i) =>
                part("beam", {
                    x: x + "%",
                    a: a + "deg",
                    b: a + w + "deg",
                    t: t + "s",
                    d: -i * 2.7 + "s",
                }),
            )
            .join("") + glow("star", big ? 18 : 11, 3.2, [5, 13], 70),
    coins: (big) => flow("coin", big ? 14 : 9, big ? 11 : 8, [16, 30], "<b></b>", big ? 0 : 6),
    money: (big) =>
        flow("note", big ? 22 : 14, big ? 7 : 4.6, big ? [48, 76] : [38, 60], note, big ? 0 : 10) +
        flow("mint", big ? 12 : 8, big ? 5 : 3.4, [14, 23], "<b></b>", big ? 0 : 5),
    flowers: (big) => flow("flower", big ? 15 : 10, big ? 11 : 8, [15, 28], "", big ? 0 : 7),
    petals: (big) => flow("petal", big ? 18 : 12, big ? 11 : 8, [11, 20], "", big ? 0 : 8),
    hearts: (big) => flow("heart", big ? 15 : 10, big ? 10 : 7.5, [13, 28], "", big ? 0 : 6),
    snow: (big) => flow("flake", big ? 30 : 18, big ? 13 : 9, [5, 12], "", big ? 0 : 14),
    water: (big) =>
        glow("ring", big ? 7 : 5, 4.6, [60, 110]) +
        flow("bead", big ? 16 : 10, big ? 6 : 4.6, [6, 13], "", big ? 0 : 6),
    candles: (big) =>
        glow("flame", big ? 6 : 4, 4, [70, 130]) +
        flow("ember", big ? 16 : 10, big ? 10 : 7, [4, 8], "", big ? 0 : 6),
    sparks: (big) => flow("spark", big ? 26 : 16, big ? 5.4 : 3.8, [4, 9], "", big ? 0 : 12),
    steam: (big) =>
        flow("wisp", big ? 8 : 6, big ? 9 : 7, [46, 90], "", big ? 0 : 3) +
        glow("star", big ? 7 : 5, 4, [5, 11]),
    shine: (big) =>
        part("band", { t: big ? "6s" : "5s", d: "-1s" }) + glow("star", big ? 16 : 10, 3, [7, 18]),
};

/** The background as HTML. `big` is for a pop-up, which is much taller than a widget. */
export const backdrop = (name: string | null | undefined, big = false) =>
    name && Object.hasOwn(draw, name)
        ? `<div class="fx fx-${name}${big ? " fx-big" : ""}" aria-hidden="true">${draw[name as keyof typeof draw](big)}</div>`
        : "";
