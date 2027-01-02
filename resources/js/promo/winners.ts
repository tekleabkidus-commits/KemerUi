/**
 * The winners of the Fast Games: the day above in green, the month below in
 * yellow. The rows come from the website's own public list, where the player
 * numbers are already hidden. Nothing here is made up or added together.
 */
const text = (value: unknown) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** One win. The time is what the clock of the website said, kept as if it were UTC. */
export type Win = { game: string; player: string; sum: number; at: number };
export type Place = "day" | "month";
export type Language = "en" | "am";

const DAY = 864e5;
/** A list whose newest win is older than this is not the list of this day or month any more. */
const AGE: Record<Place, number> = { day: 2 * DAY, month: 40 * DAY };
/** The website's lists follow the clock of Ethiopia. */
const ZONE = 3 * 36e5;

/** Somebody else's list: only what is understood goes on, and no number of a player in full. */
function win(row: any): Win | null {
    const at = Date.parse(String(row?.time).slice(0, 19) + "Z");
    const player = String(row?.player ?? "").trim();
    const game = String(row?.game ?? "").trim();
    if (!game || game.length > 40 || !/^[\w*]{4,24}$/.test(player) || !Number.isFinite(at)) return null;
    if (!(typeof row.sum === "number" && row.sum >= 1 && row.sum < 1e12) || row.money !== "ETB") return null;
    return {
        game,
        player: player.includes("*") ? player : player.slice(0, 2) + "****" + player.slice(-2),
        sum: row.sum,
        at,
    };
}

/**
 * The best win of each player, the highest first. Several wins of one player
 * are never added together. Nothing comes back for a list that is empty or old.
 */
export function standing(rows: unknown, place: Place, now: number): Win[] {
    const wins = (Array.isArray(rows) ? rows.map(win) : []).filter((one) => one !== null);
    const clock = now + ZONE;
    const fresh = wins.some((one) => clock - one.at < AGE[place] && one.at - clock < DAY);
    if (!fresh) return [];
    const best = new Map<string, Win>();
    for (const one of wins.sort((a, b) => b.sum - a.sum))
        if (!best.has(one.player)) best.set(one.player, one);
    return [...best.values()];
}

const WORDS = {
    en: { day: "Daily winners", month: "Monthly winners", birr: "birr", load: "Bringing the winners", example: "Example" },
    am: { day: "የዕለቱ አሸናፊዎች", month: "የወሩ አሸናፊዎች", birr: "ብር", load: "አሸናፊዎችን በማምጣት ላይ", example: "ምሳሌ" },
};
const MONTHS = {
    en: "January February March April May June July August September October November December".split(" "),
    am: "ጃንዋሪ ፌብሩዋሪ ማርች ኤፕሪል ሜይ ጁን ጁላይ ኦገስት ሴፕቴምበር ኦክቶበር ኖቬምበር ዲሴምበር".split(" "),
};
const date = (at: number, lang: Language, short = false) => {
    const month = MONTHS[lang][new Date(at).getUTCMonth()];
    return (short && lang === "en" ? month.slice(0, 3) : month) + " " + new Date(at).getUTCDate();
};
/** What the list is about, from the dates in it: a day, a month, or from one day to another. */
export function when(wins: Win[], place: Place, lang: Language): string {
    const times = wins.map((one) => one.at);
    const [first, last] = [Math.min(...times), Math.max(...times)];
    const same = (size: number) =>
        new Date(first).toISOString().slice(0, size) === new Date(last).toISOString().slice(0, size);
    if (place === "month" && same(7)) return MONTHS[lang][new Date(last).getUTCMonth()];
    return same(10) ? date(last, lang) : date(first, lang, true) + " – " + date(last, lang, true);
}
/** Rounded down, so that nobody reads more than was won. */
export const money = (sum: number) => Math.floor(sum).toLocaleString("en-US");

/** Our own pictures of the games, by the letters of the name. */
const pictures: Record<string, string> = {
    jetx: "jetx",
    jetx3: "jetx3",
    aviator: "aviator-name-still",
    aviatrix: "aviatrix",
    bingostar: "bingo-star-still",
    chickencrash: "crash-chicken-still",
    crashchicken: "crash-chicken-still",
    cashshow: "cash-show",
    chickenroad: "chicken-road",
    crash: "crash",
    fishroad: "fish-road-wide",
    fortunecoins2: "fortune-coins-2-still",
    hilo: "hi-lo",
    junglewheel: "jungle-wheel",
    kenoexpress: "keno-express",
    maestro: "maestro",
    minesweeper: "minesweeper",
    multihot5deluxe: "multi-hot-5-deluxe-still",
    multihot5: "multi-hot-5",
    ninjacrash: "ninja-crash",
    penalty: "penalty",
    plinkox: "plinkox-wide",
    rocketon: "rocketon",
    turbomines: "turbo-mines",
    zeppelin: "zeppelin-wide-still",
    "3roaringbells": "3-roaring-bells",
    "777coins": "777-coins",
    fastkeno: "fast-keno",
    // The name of the same game in the list of the winners.
    keno: "fast-keno",
    egyptianlegends: "egyptian-legends",
    fruitywilds: "fruity-wilds",
    habeshafortune5: "habesha-fortune-5",
};
export const picture = (game: string): string | undefined => {
    const name = game.toLowerCase().replace(/[^a-z0-9]/g, "");
    return Object.hasOwn(pictures, name) ? `/design-presets/fast-games/${pictures[name]}.webp` : undefined;
};
/** A game without a picture of ours has its first letters. */
const face = (game: string) => {
    const file = picture(game);
    return file
        ? `<img src="${file}" alt="${text(game)}" width="60" height="40" decoding="async">`
        : `<i class="g" aria-hidden="true">${text(game.split(/\s+/).map((part) => [...part][0]).slice(0, 3).join(""))}</i>`;
};

const icons: Record<Place, string> = {
    day: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 8h24v12a12 12 0 0 1-24 0z" fill="#ffd94a"/><path d="M12 8h9v23.600a12 12 0 0 1-9-11.600z" fill="#ffeb9c"/><path d="M12 12H5c0 9 3 13 9 14M36 12h7c0 9-3 13-9 14" fill="none" stroke="#ffd94a" stroke-width="3"/><path d="M21 31h6v6h-6z" fill="#e0a800"/><path d="M14 37h20v5H14z" fill="#ffd94a"/></svg>`,
    month: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 14l10 9 9-15 9 15 10-9-4 22H9z" fill="#00703a"/><path d="M5 14l10 9 9-15v28H9z" fill="#0b8f52"/><path d="M9 39h30v4H9z" fill="#00502a"/><circle cx="5" cy="13" r="3" fill="#00703a"/><circle cx="24" cy="7" r="3" fill="#00703a"/><circle cx="43" cy="13" r="3" fill="#00703a"/></svg>`,
};
const line = (place: Place, lang: Language, note: string, inside: string) =>
    `<div class="tag">${icons[place]}<span>${WORDS[lang][place]}${note && `<small>${text(note)}</small>`}</span></div><div class="flow">${inside}</div>`;

/** While the list is on its way. */
export const loading = (place: Place, lang: Language): string =>
    line(place, lang, "", `<p role="status"><i></i>${WORDS[lang].load}</p>`);

/** The winners, twice after each other, so that they pass by without an end. */
export function strip(wins: Win[], place: Place, lang: Language, example = false): string {
    const all = wins
        .map(
            (one) =>
                `<li>${face(one.game)}<span><b>${money(one.sum)} <small>${WORDS[lang].birr}</small></b><small>${text(one.player)} · ${text(place === "day" ? one.game : date(one.at, lang, true))}</small></span></li>`,
        )
        .join("");
    const list = (more: string) => `<ol style="--t:${Math.max(16, wins.length * 4)}s"${more}>${all}</ol>`;
    return line(
        place,
        lang,
        example ? WORDS[lang].example : when(wins, place, lang),
        list("") + list(' aria-hidden="true"'),
    );
}

/** For the Studio, where no website is around the widget. They say "Example", and no website shows them. */
export function examples(place: Place, now: number): Win[] {
    const games = ["JetX", "Aviator", "Bingo Star", "Chicken Crash", "Keno Express", "Maestro"];
    return games.map((game, i) => ({
        game,
        player: `1${i}****${i}${i}`,
        sum: (place === "day" ? 60000 : 600000) - i * 1000 * (place === "day" ? 8 : 80),
        at: now + ZONE - i * (place === "day" ? 0 : DAY),
    }));
}
