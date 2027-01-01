import data from "../../contracts/promo_cards.json";
import type { Data } from "./model";

/** Sunburst, Color Blocks and Night Lights: bright cards on which a person stands
 * taller than the card, next to a small box in which the bonus is played. */
export const colorDesigns: string[] = data.designs;
export const people: Data[] = data.people;
export const boxAnimations: Data[] = data.boxes;
const cards: Data = data.cards;
const personById: Data = Object.fromEntries(people.map((p) => [p.id, p]));
/** The boxes that show a word of their own, such as WIN, LIVE or HALF. */
export const wordBoxes = [
    "score",
    "edit_pick",
    "edit_stake",
    "half_cut",
    "half_pile",
    "half_slide",
];
/** AVIF has about half the weight of WebP, which is there for the oldest phones.
 * The full one has three pixels for each pixel of the card, as sharp phones do, the
 * small one has one and a half, for plain computer screens and for saving data. The number
 * at the end goes up with new pictures, so that no browser shows an old one. */
export const personPicture = (id: string, type: "webp" | "avif" = "webp", small = false) =>
    `/design-presets/people/${id}${small && type === "avif" ? "-s" : ""}.${type}?2`;
/** The people made for this bonus. */
export const peopleFor = (artwork?: string): string[] => cards[artwork!]?.people || ["v-sign"];

/** What one card shows: its own choices first, then what its bonus gives. */
export function colorCard(item: Data, design: string, position = 1) {
    const names = Object.keys(cards);
    const own = cards[item.artwork_preset];
    const card = own || cards[names[Math.max(0, position - 1) % names.length]];
    const look = card[design];
    const person = item.person_preset ?? (own ? look.person : "none");
    const box = item.box_animation ?? (own ? look.box : "none");
    return {
        colors: look.colors as string[],
        panel: look.panel as string,
        soft: card.soft as string,
        pattern: card.pattern as string,
        person: personById[person] as Data | undefined,
        box: box as string,
        word: wordBoxes.includes(box)
            ? box === "score"
                ? "WIN"
                : box.startsWith("edit")
                  ? "LIVE"
                  : "HALF"
            : "",
    };
}

const shapes: Record<string, (c: string, d: number[]) => string> = {
    plus: (c, d) =>
        `<path d="M${d[0] - 8} ${d[1]}h16M${d[0]} ${d[1] - 8}v16" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/>`,
    cashback: (c, d) =>
        `<circle cx="${d[0]}" cy="${d[1]}" r="8" fill="${c}"/><circle cx="${d[0]}" cy="${d[1]}" r="4.6" fill="none" stroke="#0003" stroke-width="1.6"/>`,
    gift: (c, d) =>
        `<rect x="${d[0] - 7}" y="${d[1] - 3}" width="14" height="6" rx="2" fill="${c}" transform="rotate(${(d[0] * 3) % 180} ${d[0]} ${d[1]})"/>`,
    "two-goals": (c, d) =>
        `<path d="M${d[0] - 6} ${d[1] - 8}l6 13 6-13" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    cash: (c, d) =>
        `<path d="M${d[0]} ${d[1] + 8}v-15M${d[0] - 6} ${d[1] - 2}l6-6 6 6" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    loss: (c, d) =>
        `<path d="M${d[0] + 5} ${d[1] - 5}a7 7 0 1 0 2 5" fill="none" stroke="${c}" stroke-width="3.600" stroke-linecap="round"/><path d="M${d[0] + 9} ${d[1] - 9}v7h-7z" fill="${c}"/>`,
    single: (c, d) => `<path d="M${d[0] + 2} ${d[1] - 10}l-8 11h5l-1 9 8-12h-5z" fill="${c}"/>`,
    builder: (c, d) =>
        `<path d="M${d[0] - 7} ${d[1] - 7}h14v4a3 3 0 1 1 0 6v4h-14v-4a3 3 0 1 0 0-6z" fill="${c}"/>`,
    bboost: (c, d) =>
        `<path d="M${d[0] - 7} ${d[1] - 1}l7-6 7 6M${d[0] - 7} ${d[1] + 7}l7-6 7 6" fill="none" stroke="${c}" stroke-width="3.800" stroke-linecap="round" stroke-linejoin="round"/>`,
    auto: (c, d) =>
        `<circle cx="${d[0]}" cy="${d[1]}" r="8" fill="none" stroke="${c}" stroke-width="3.200"/><path d="M${d[0]} ${d[1] - 4}v4.500h3.500" fill="none" stroke="${c}" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>`,
    acca: (c, d) =>
        `<path d="M${d[0] - 6} ${d[1] + 7}L${d[0] + 6} ${d[1] - 7}" stroke="${c}" stroke-width="3" stroke-linecap="round"/><circle cx="${d[0] - 5}" cy="${d[1] - 5}" r="3" fill="${c}"/><circle cx="${d[0] + 5}" cy="${d[1] + 5}" r="3" fill="${c}"/>`,
    part: (c, d) =>
        `<path d="M${d[0] - 2} ${d[1] - 8}a8 8 0 0 0 0 16z" fill="${c}"/><path d="M${d[0] + 2} ${d[1] - 7}a7 7 0 0 1 0 14z" fill="none" stroke="${c}" stroke-width="2"/>`,
};
const spots = [
    [140, 26],
    [318, 18],
    [38, 176],
    [88, 160],
    [135, 185],
    [316, 120],
];
/** Drawn backgrounds: a few hundred bytes each. */
const walls: Record<string, (c: string[], id: string) => string> = {
    sunburst: (c) => {
        let o = `<rect width="330" height="206" fill="${c[0]}"/>`;
        for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2,
                b = a + Math.PI / 14,
                p = (t: number) =>
                    `${(216 + 420 * Math.cos(t)).toFixed(0)} ${(92 + 420 * Math.sin(t)).toFixed(0)}`;
            o += `<path d="M216 92L${p(a)}L${p(b)}z" fill="${c[1]}"/>`;
        }
        return (
            o +
            `<circle cx="216" cy="92" r="112" fill="${c[2]}" opacity=".35"/><circle cx="216" cy="92" r="92" fill="${c[2]}"/>`
        );
    },
    blocks: (c) => {
        let d = "";
        for (let y = 0; y < 5; y++)
            for (let x = 0; x < 7; x++) d += `M${14 + x * 13 + (y % 2) * 6.5} ${150 + y * 12}h.01`;
        return `<rect width="330" height="206" fill="${c[0]}"/><path d="M168 206L236 0H330V206z" fill="${c[1]}"/><path d="M128 206L196 0H236L168 206z" fill="${c[2]}"/><path d="${d}" stroke="#fff" stroke-opacity=".5" stroke-width="4.500" stroke-linecap="round"/><circle cx="292" cy="34" r="46" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="9"/>`;
    },
    night: (c, g) => {
        const G = (n: string, x: number, y: number, r: number, k: string) =>
                `<radialGradient id="${g}${n}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="${k}"/><stop offset="1" stop-color="${k}" stop-opacity="0"/></radialGradient>`,
            R = (n: string) => `<rect width="330" height="206" fill="url(#${g}${n})"/>`;
        return `<defs>${G("a", 230, 70, 170, c[1])}${G("b", 330, 206, 150, c[2])}${G("c", 60, 206, 150, c[3])}</defs><rect width="330" height="206" fill="${c[0]}"/>${R("c")}${R("a")}${R("b")}${[66, 92, 118, 146].map((r, i) => `<circle cx="222" cy="96" r="${r}" fill="none" stroke="#fff" stroke-opacity="${0.5 - i * 0.11}" stroke-width="${3 - i * 0.5}"/>`).join("")}<path d="M-10 190L90 90M10 206L70 146M250 20L330 -60M270 40L340 -30" stroke="#fff" stroke-opacity=".22" stroke-width="5" stroke-linecap="round"/>`;
    },
};

export const backdrop = (design: string, c: string[], pattern: string, id: string) =>
    `<svg viewBox="0 0 330 206" preserveAspectRatio="xMidYMid slice">${walls[design](c, id)}${spots.map((d, n) => shapes[pattern](design === "night" ? [c[2], "#fff", c[1]][n % 3] : n % 2 ? "#fff" : design === "sunburst" ? c[3] : "#152537", d)).join("")}</svg>`;
