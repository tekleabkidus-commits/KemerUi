/**
 * The widget of the winners on a website. The list belongs to the website, and
 * only a script of its own page may read it. So this frame asks the Website
 * script, which stands on every page there, and decides everything else itself:
 * when to ask again, when a list is gone, and how high the widget is. Without
 * an answer it stays closed, and the website shows no gap.
 */
import "./fonts.css";
import "./frame.css";
import "./winners.css";
import { examples, loading, standing, strip, type Language, type Place, type Win } from "./winners";

const { now } = JSON.parse(document.getElementById("data")!.textContent!) as { now: string };
/** From the clock of the server, whatever the clock of the player says. */
const ahead = Date.parse(now) - Date.now();
const clock = () => Date.now() + ahead;
const root = document.getElementById("promo")!;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** When to ask again after a try that brought nothing, and then each minute. */
const AGAIN = [2, 5, 10, 20, 40, 60].map((time) => time * SECOND);
/** The website renews its lists every ten minutes. */
const RENEW = 10 * MINUTE;
/** A list stays so long after the last time it was read. */
const KEEP = 30 * MINUTE;

type State = "waits" | "loading" | "shows" | "gone";
type List = {
    place: Place;
    number: 1 | 2;
    el: HTMLElement;
    state: State;
    /** What its line holds. */
    html: string;
    wins: Win[];
    /** The rows as they came, and when. */
    rows: unknown;
    read: number;
    /** When it began to wait, for a list that isn't there. */
    since: number;
    tries: number;
    timer: number;
};
let lang: Language = "en";
let here = false;
let inView = false;

root.innerHTML = `<section class="w"><div class="line day" data-state="gone"></div><div class="line month" data-state="gone"></div></section>`;
const lists = (["day", "month"] as const).map(
    (place, i): List => ({
        place,
        number: (i + 1) as 1 | 2,
        el: root.querySelector<HTMLElement>("." + place)!,
        state: "waits",
        html: "",
        wins: [],
        rows: null,
        read: 0,
        since: 0,
        tries: 0,
        timer: 0,
    }),
);

/* ---- what this browser remembers between two pages of the website ---- */
const KEY = "kemerWinners";
type Kept = Partial<Record<Place, { rows: unknown; read: number } | { lost: number }>>;
let kept: Kept = {};
try {
    kept = JSON.parse(sessionStorage.getItem(KEY)!) || {};
} catch {
    // Nothing yet, or this browser keeps nothing for a frame.
}
function keep(list: List) {
    kept[list.place] = list.read ? { rows: list.rows, read: list.read } : { lost: Date.now() };
    try {
        sessionStorage.setItem(KEY, JSON.stringify(kept));
    } catch {}
}

/* ---- what shows ---- */
let room = -1;
/** The page around this frame gives it exactly the height that it needs, and none without winners. */
function fit() {
    const open = lists.filter((list) => list.state === "loading" || list.state === "shows").length;
    const px = open * (innerWidth >= 700 ? 78 : 68);
    if (px === room) return;
    room = px;
    if (parent !== window)
        parent.postMessage({ kemer: "winners-room", id: "", px, top: 0, still: calm.matches || !inView }, "*");
}
function draw(list: List, state: State) {
    const html =
        state === "loading"
            ? loading(list.place, lang)
            : state === "shows"
              ? strip(list.wins, list.place, lang)
              : "";
    list.state = state;
    // The line closes with what it had.
    if (html && list.html !== html) {
        list.el.innerHTML = html;
        list.html = html;
    }
    list.el.dataset.state = state === "waits" ? "gone" : state;
    fit();
}

/* ---- the lists ---- */
const say = (message: object) => window.top!.postMessage(message, "*");
function plan(list: List, wait: number) {
    clearTimeout(list.timer);
    list.timer = setTimeout(() => ask(list), wait) as unknown as number;
}
function ask(list: List) {
    clearTimeout(list.timer);
    // Nobody looks: it asks when somebody does.
    if (document.hidden) {
        list.timer = 0;
        return;
    }
    list.since ||= Date.now();
    say({ kemer: "winners-ask", list: list.number });
    // No answer at all is an answer too.
    list.timer = setTimeout(() => answer(list, null), 12 * SECOND) as unknown as number;
}
function answer(list: List, rows: unknown) {
    const wins = standing(rows, list.place, clock());
    if (wins.length) {
        Object.assign(list, { wins, rows, read: Date.now(), since: 0, tries: 0 });
        keep(list);
        draw(list, "shows");
        // Not every open page at the same moment.
        return plan(list, RENEW + Math.random() * 30 * SECOND);
    }
    plan(list, AGAIN[Math.min(list.tries++, AGAIN.length - 1)]);
    check();
}
/** A short gap shows the loading sign. After a minute without a list its line closes, and it opens again with the next one. */
function check() {
    if (!here) return;
    for (const list of lists) {
        if (list.state === "shows") {
            const old = Date.now() - list.read > KEEP || !standing(list.rows, list.place, clock()).length;
            if (!old) continue;
        } else if (list.state !== "loading" || Date.now() - list.since < MINUTE) continue;
        list.read = 0;
        keep(list);
        draw(list, "gone");
    }
}
setInterval(check, SECOND);

/** The script of the website is there, so this frame can have a height. */
function begin() {
    here = true;
    for (const list of lists) {
        const old = kept[list.place];
        if (old && "read" in old && Date.now() - old.read < KEEP) {
            list.wins = standing(old.rows, list.place, clock());
            if (list.wins.length) Object.assign(list, { rows: old.rows, read: old.read });
        }
        // A list that was gone a moment ago, on another page, is not waited for again.
        const lost = old && "lost" in old && Date.now() - old.lost < KEEP;
        list.since = Date.now();
        draw(list, list.wins.length ? "shows" : lost ? "gone" : "loading");
        ask(list);
    }
}

/** On a page of Kemer UI the background behind the widget can be seen from here. */
function behind(): boolean | undefined {
    try {
        for (let el = window.frameElement; el; el = el.parentElement) {
            const color = getComputedStyle(el).backgroundColor.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/);
            if (color && (color[4] === undefined || +color[4] > 0.5))
                return +color[1] * 0.3 + +color[2] * 0.59 + +color[3] * 0.11 < 110;
        }
    } catch {
        // The website itself is around this frame, and its script says it.
    }
}

/* ---- in the Studio ---- */
function example(): boolean {
    if (location.hash === "#example") return true;
    try {
        if (window.top === window || !window.top!.location.pathname.startsWith("/admin")) return false;
        // The height of a page for a website is measured without it: it takes its room only when it shows.
        for (let w: Window = window; w !== window.top; w = w.parent) if (w.name === "kemer-measure") return false;
        return true;
    } catch {
        return false;
    }
}

if (example()) {
    for (const list of lists) {
        list.el.innerHTML = strip(examples(list.place, clock()), list.place, lang, true);
        list.state = "shows";
        list.el.dataset.state = "shows";
    }
    fit();
} else {
    addEventListener("message", ({ source, data }) => {
        if (source !== window.top || !data || typeof data !== "object") return;
        if (data.kemer === "winners-here") {
            document.documentElement.toggleAttribute("data-dark", behind() ?? data.dark === true);
            if (here) return;
            lang = /^am/i.test(data.lang) ? "am" : "en";
            document.documentElement.lang = lang;
            begin();
        } else if (data.kemer === "winners-list" && here) {
            const list = lists.find((one) => one.number === data.list);
            if (list) answer(list, data.rows);
        }
    });
    // The script can come later than this frame.
    let wait = 250;
    (function hello() {
        if (here) return;
        say({ kemer: "winners-ask", list: 0 });
        wait = Math.min(wait * 2, 30 * SECOND);
        setTimeout(hello, wait);
    })();
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && here) for (const list of lists) if (!list.timer) ask(list);
    });
}
addEventListener("resize", fit);

// Nothing moves while the widget is out of view.
root.toggleAttribute("data-rest", true);
new IntersectionObserver((all) => {
    inView = all.at(-1)!.isIntersecting;
    root.toggleAttribute("data-rest", !inView);
}).observe(root);
