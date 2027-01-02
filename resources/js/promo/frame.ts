/**
 * The widget and the pop-ups on a website. The server decides what is live: it
 * sends one state, and the frame asks again when that state is due to change.
 */
import "./fonts.css";
import "./promo.css";
import "./frame.css";
import { arrowKey, deck, glide, goTo, slides } from "./deck";
import { may, opened, type Opens } from "./opens";
import { fills } from "./together";
import { featureOfVisit } from "./visit";
import { fit as fitted } from "./fit";
import { say as line, setFixed, type Fixed } from "./fixed";
import type { Feature } from "./feature";
import { ownPopup, ownWidget, type Own } from "./premium";
import { fullAddress, here } from "../site-links";
import {
    address,
    message,
    notice,
    popup,
    setPlace,
    tick,
    widget,
    type Message,
    type Notice,
    type Result,
    type View,
} from "./view";

/** `test`: only a test player sees it, and it doesn't count. */
type Live = Extract<View, { kind: "live" }> & { test?: boolean };
type Over = Extract<View, { kind: "over" }>;
type Bonus = Live | Own;
/** An announcement or a wish, with its name in the address of the frame. */
type Info = (Notice | Message) & { name: string; key?: string } & Opens;
interface State {
    now: string;
    changes_at: string | null;
    /** The live codes for everyone, at most two. */
    views: Live[];
    /** Codes for everyone that were over a short time ago. Only the widget gets them. */
    over?: Over[];
    /** What shows without a code. */
    idle: View | Feature;
    empty: View;
    /** Short lines of the brand's own. */
    words?: Partial<Record<Fixed, string>> | null;
    show_end: boolean;
    redeem: { mode: string; url: string; open: string };
    /** Some player has a personal code now. */
    own: boolean;
    /** Another word after each change in the Studio. */
    mark: string;
    /** With a player: the codes of that player, and the live codes that the player has redeemed. */
    mine?: Own[];
    done?: string[];
    /** The codes of both kinds that the website refused once for this player. */
    refused?: string[];
    /** The live codes that this player redeemed a short time ago, and the personal ones. */
    had?: string[];
    /** The widget keeps what a player has redeemed. */
    keeps?: boolean;
    past?: (Own & { result: "ok" | "used" })[];
    /** Only a test player gets these. */
    tests?: string[];
}
const first = JSON.parse(document.getElementById("data")!.textContent!) as State & {
    frame: string;
    base: string;
    waits: boolean;
    /** What comes before the bonuses in this pop-up. It stays as it was when the pop-up opened. */
    infos: Info[];
    /** The allowed websites of the brand. */
    websites: string[];
    /** All the features, for the widget. It shows one of them without a code. */
    features?: (Feature & { id: string })[];
    /** For a pop-up: how often it opens for one player. `never`: only the widget shows codes. */
    opens?: Opens & { never: boolean };
};
const { websites = [], features = [] } = first;
const times: Opens = first.opens || {};
/** Where short links open. */
let place = here(websites);
setPlace(place);
const root = document.getElementById("promo")!;
const kind = first.frame;
let state: State = first;
/** The website says which player is signed in. The frame cannot see that. */
let player: string | null = null;
/** Codes that this player has redeemed outside this frame, until the server says so too. */
const gone = new Set<string>();
/** Codes whose Redeem was pressed here. A pop-up keeps them until it closes. */
const tried = new Set<string>();
/** What became of a press on Redeem, by the ID of the code. */
const results = new Map<string, { name: Result }>();
/** Codes for which the website wants a deposit first, in small letters. `go`: it has a button to its deposit page. */
const deposits = new Map<string, { amount: number; go: boolean }>();
/** The answers that end the story of a code. It then stays only until the next visit. */
const final = (name?: Result) => name === "ok" || name === "used" || name === "expired";
/** A personal code keeps any answer until the next visit: the website says the same for one that is taken, over or wrong. */
const ended = (one: Bonus) => {
    const name = results.get(one.id)?.name;
    return final(name) || (one.kind === "own" && name === "fail");
};

// The clock of the server, whatever the clock of the player says.
let started = performance.now();
let base = Date.parse(first.now);
const now = () => base + performance.now() - started;

/** The announcements of this pop-up. One that has opened often enough here waits. */
const infos = first.infos.filter((one) => !one.key || may(null, one.key, one, now()));
/** For this player the codes have opened the pop-up often enough. Once it is open, they stay. */
function spent(open: Bonus[]): boolean {
    if (kind === "widget" || tried.size || (told && visible)) return false;
    if (first.opens?.never) return !open.some((one) => one.kind === "live" && one.test);
    return !open.some(
        (one) => (one.kind === "live" && one.test) || may(player, one.id, times, now()),
    );
}

const top_ = window.top !== window ? window.top : null;
const tell = (message: unknown) => parent !== window && parent.postMessage(message, "*");

/** The player's own codes come first. What the player has just redeemed keeps its place. */
let shown: Bonus[] = [];
function bonuses(): Bonus[] {
    // The website refused these before. The widget keeps them for another try, and the pop-up leaves them out.
    const refused = kind === "widget" ? [] : (state.refused || []).filter((id) => !tried.has(id));
    const done = [...(state.done || []), ...refused];
    const open = [...(state.mine || []), ...state.views].filter((one) => !done.includes(one.id));
    const list: Bonus[] = open.filter((one) => !gone.has(one.code.toLowerCase()));
    shown.forEach((one, i) => {
        const stays =
            one.kind === "own"
                ? one.player === player && (ended(one) || now() >= Date.parse(one.ends_at))
                : ended(one) && now() < Date.parse(one.ends_at);
        if (stays && !list.some((other) => other.id === one.id))
            list.splice(Math.min(i, list.length), 0, one);
    });
    return spent(list) ? [] : list;
}

/** What can't be redeemed any more, for the widget: what this player has had, and then the codes that are over. */
function closed(): (Live | Over | NonNullable<State["past"]>[number])[] {
    if (kind !== "widget") return [];
    // Redeemed a moment ago, outside this frame. The server says so at its next answer.
    const left = (one: Bonus) => !!state.keeps && gone.has(one.code.toLowerCase());
    const had = (one: Bonus) => left(one) || (state.had || []).includes(one.id);
    return [
        ...(state.past || []),
        ...(state.mine || []).filter(left).map((one) => ({ ...one, result: "used" as const })),
        ...state.views.filter(had).map((one) => ({ ...one, had: true as const })),
        ...(state.over || []),
    ].filter((one, i, all) => ![...shown, ...all.slice(0, i)].some((other) => other.id === one.id));
}

/** The drawings of the features. `null`: they could not be loaded. */
let day: typeof import("./feature-day") | null | undefined;
let stop = () => {};
/** The one of this visit. */
let chosen: Feature | undefined;
/** The widget of the features hides while this one explains a feature. */
const filled = kind === "widget" ? fills(first.base) : () => {};
/** What shows without a code: a wish, the next code, a feature or the waiting message. */
function idle(show: Parameters<typeof widget>[1]): string {
    const view = state.idle;
    if (view.kind !== "feature") return widget(view, show);
    if (day) return day.feature((chosen ||= featureOfVisit(features, first.base) || view), place);
    if (day === null) return widget(state.empty, show);
    void import("./feature-day")
        .then(
            (loaded) => (day = loaded),
            () => (day = null),
        )
        .then(() => {
            drawn = "";
            draw();
        });
    return "";
}

let at = "";
/** The next code or a wish, when it is a slide before the codes that are over. */
let soon = false;
let past: ReturnType<typeof closed> = [];
let drawn = "";
let holds = first.waits;
const wide = matchMedia("(min-width: 640px)");
function draw() {
    if (holds) return;
    setFixed(state.words);
    shown = kind === "notice" ? [] : bonuses();
    past = closed();
    soon = !shown.length && !!past.length && ["soon", "holiday"].includes(state.idle.kind);
    const url = fullAddress(state.redeem.url, place.website);
    const link = url ? { ...state.redeem, url } : undefined;
    const show = (one?: Bonus) => {
        const result = one && results.get(one.id);
        const deposit = one && !result && deposits.get(one.code.toLowerCase());
        return {
            now: now(),
            show_end: state.show_end,
            link,
            copy: state.redeem.mode === "copy",
            ...(result && { result: result.name }),
            ...(deposit && { result: "deposit" as const, deposit }),
        };
    };
    const over = (one: Own) => now() >= Date.parse(one.ends_at);
    const waits = (one: Bonus) => !ended(one) && !(one.kind === "own" && over(one));
    const said = infos.map((one) =>
        one.kind === "message" ? message(one, now()) : notice(one, now()),
    );
    const parts = shown.map((one) => {
        if (one.kind === "live") return (kind === "popup" ? popup : widget)(one, show(one));
        const more = shown.some((other) => other !== one && waits(other));
        return (kind === "popup" ? ownPopup : ownWidget)(one, show(one), more);
    });
    const before = past.map((one) =>
        one.kind === "own"
            ? ownWidget(one, { now: now(), show_end: false, result: one.result }, false)
            : widget(one, show()),
    );
    if (soon) before.unshift(widget(state.idle as View, show()));
    const land = wide.matches && shown.some((one) => one.kind === "own");
    // Compare without the countdown, so that a second tick does not draw again.
    const key = JSON.stringify([
        shown,
        shown.map((one) => [results.get(one.id), one.kind === "own" && over(one)]),
        [...deposits],
        past,
        shown.length || (past.length && !soon) ? 0 : state.idle,
        state.show_end,
        state.words,
        link,
        place.website,
        land,
    ]);
    if (key === drawn) return;
    drawn = key;
    const all = [...said, ...parts, ...before];
    const i = Math.max(0, names().indexOf(at));
    // An announcement by itself is only as tall as what is in it.
    const low = all.length === 1 && infos[0]?.kind === "notice";
    if (kind !== "widget")
        root.innerHTML = `<div class="pane${land ? " land" : ""}${low ? " low" : ""}">${deck("p", all, i, !!said.length)}</div>`;
    else root.innerHTML = all.length ? deck("w", all, i) : idle(show());
    stop();
    stop =
        (!all.length && day?.play(root, () => document.hidden || root.hasAttribute("data-rest"))) ||
        (() => {});
    filled(!all.length && state.idle.kind === "feature" && day !== null);
    const rail = root.querySelector<HTMLElement>(".rail");
    if (rail && i) goTo(rail, i, true);
    fit();
    const pane = root.firstElementChild as HTMLElement | null;
    tall.disconnect();
    if (low) tall.observe(pane!.firstElementChild!);
    else if (kind !== "widget") size(0);
    see(at || names()[0]);
}
/** Every slide by its name: the ID of a code, or of an announcement. */
const names = () => [
    ...infos.map((one) => "info " + one.name),
    ...shown.map((one) => one.id),
    ...(soon ? ["soon"] : []),
    ...past.map((one) => one.id),
];
/** The pop-up is as tall as an announcement needs. 0 is its usual height. */
let asked = -1;
function size(height: number) {
    if (height === asked) return;
    asked = height;
    tell({ kemer: "promo-size", height });
}
const tall = new ResizeObserver(([one]) => size(Math.ceil(one.target.scrollHeight)));
/**
 * How many players see a code and press Redeem. Each browser says it once for
 * each code, a little later than it happens, so that nothing waits for it.
 */
const counted = new Set<string>();
const uncounted: string[] = [];
let counting = 0;
function count(step: "seen" | "pressed", id: string) {
    const name = step + " " + id;
    if (counted.has(name)) return;
    counted.add(name);
    try {
        const before = (localStorage.getItem("kemerPromoCounted") || "").split(",");
        if (before.includes(name)) return;
        localStorage.setItem("kemerPromoCounted", [...before, name].slice(-60).join(","));
    } catch {}
    uncounted.push(name);
    counting ||= window.setTimeout(send, 1500 + Math.random() * 2500);
}
function send() {
    counting = 0;
    for (const name of uncounted.splice(0)) {
        const [step, code] = name.split(" ");
        navigator.sendBeacon?.(first.base + "/count", new URLSearchParams({ step, code }));
    }
}
addEventListener("pagehide", send);
/** Somebody can see this frame: the pop-up is open, or the widget is on the screen. */
let visible = false;
function look() {
    const one = shown.find((bonus) => bonus.id === (at || names()[0]));
    if (visible && one && !(one.kind === "live" && one.test)) count("seen", one.id);
}
// A busy phone tells several changes at once, the oldest first: only the last one holds.
if (kind === "widget")
    new IntersectionObserver(
        (all) => {
            visible = all.at(-1)!.isIntersecting;
            look();
        },
        { threshold: 0.5 },
    ).observe(root);

/** The moving background rests while the widget is out of view, and until a pop-up opens. */
root.toggleAttribute("data-rest", true);
if (kind === "widget")
    new IntersectionObserver((all) =>
        root.toggleAttribute("data-rest", !all.at(-1)!.isIntersecting),
    ).observe(root);

/** The website keeps in mind which parts this visitor has looked at, and this frame how often. */
const seen = new Set<string>();
function see(name?: string) {
    look();
    if (kind === "widget" || !name) return;
    if (visible) note(name);
    if (seen.has(name)) return;
    seen.add(name);
    tell({ kemer: "promo-seen", name: name.startsWith("info ") ? name.slice(5) : "" });
}
/** One more opening, of this announcement or of the codes together. */
const noted = new Set<string>();
function note(name: string) {
    const info = name.startsWith("info ") && infos.find((one) => "info " + one.name === name);
    if (info && info.key && !noted.has(name)) opened(null, info.key, info, now());
    noted.add(name);
    if (info) return;
    for (const one of shown) {
        const key = (player || "") + " " + one.id;
        if (!noted.has(key) && !(one.kind === "live" && one.test))
            opened(player, one.id, times, now());
        noted.add(key);
    }
}
slides(root, (i) => see((at = names()[i] || "")));
wide.addEventListener("change", draw);

if (kind === "widget")
    glide(
        root,
        () =>
            document.hidden ||
            root.hasAttribute("data-rest") ||
            !!waiting ||
            [...results.values()].some((one) => !final(one.name)),
    );

const fit = () => kind === "widget" && fitted(root);
addEventListener("resize", fit);

let timer = 0;
let failures = 0;
function plan() {
    clearTimeout(timer);
    // Nobody sees this page now. It asks as soon as somebody comes back to it.
    if (told && document.hidden) return;
    const due = state.changes_at ? Date.parse(state.changes_at) - now() : Infinity;
    // A little later than the change itself, and not all players in the same instant.
    const change = due + 250 + Math.random() * 1200;
    // A server that doesn't answer gets more time after each try, and not all players at once.
    const wait = failures
        ? Math.min(300000, 2000 * 2 ** failures) * (0.6 + Math.random() * 0.4)
        : 45000 + Math.random() * 15000;
    timer = window.setTimeout(ask, Math.max(300, failures ? wait : Math.min(change, wait)));
}
/** One player at a time, and only while there is something that is about a player. */
const load = (path: string, body?: URLSearchParams) =>
    fetch(first.base + path, {
        method: body ? "POST" : "GET",
        body,
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
    });
/**
 * The last answer about the player. Everybody's answer costs the server nearly
 * nothing, and this one asks its database. So it serves five minutes, unless
 * something has changed in the Studio meanwhile, a code starts or ends, or the
 * player redeems one.
 */
let own: { state: State; who: string; until: number } | null = null;
const fits = (next: State) =>
    !!own && own.who === player && own.state.mark === next.mark && now() < own.until;
let turn = 0;
async function ask() {
    clearTimeout(timer);
    const mine = ++turn;
    const who = player;
    try {
        const about = who && (state.own || state.views.length || state.mine?.length);
        const personal = about && !fits(state);
        let response = await load(
            personal ? "/player" : "/view",
            personal ? new URLSearchParams({ player: who }) : undefined,
        );
        // Without an answer about the player, everybody's code still shows.
        if (personal && !response.ok) response = await load("/view");
        if (!response.ok) throw Error(String(response.status));
        let next: State = await response.json();
        if (mine !== turn) return;
        failures = 0;
        base = Date.parse(next.now);
        started = performance.now();
        if (who && next.mine) {
            const change = next.changes_at ? Date.parse(next.changes_at) : Infinity;
            // A test starts and stops at any moment.
            own = { state: next, who, until: Math.min(change, now() + (next.tests ? 0 : 300000)) };
        }
        const news = who && !personal && (next.own || next.views.length) && !fits(next);
        if (who && !next.mine && own && fits(next)) {
            const { mine: codes, done, refused, had, past, changes_at } = own.state;
            const soon = [next.changes_at, changes_at].filter((time) => time !== null).sort()[0];
            next = { ...next, mine: codes, done, refused, had, past, changes_at: soon ?? null };
        }
        state = next;
        if (news) return void ask();
    } catch {
        if (mine !== turn) return;
        failures++;
        // Without an answer, a code still never shows after its end.
        const views = state.views.filter((view) => now() < Date.parse(view.ends_at));
        if (views.length < state.views.length)
            state = {
                ...state,
                views,
                idle: state.idle.kind === "feature" ? state.idle : state.empty,
                changes_at: null,
            };
    }
    holds = false;
    if (kind === "popup" && !infos.length && !bonuses().length) return tell("kemer-promo-close");
    draw();
    ready();
    plan();
}

/* ---- Redeem ---- */
function copy(text: string): boolean {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.append(field);
    field.select();
    let done = false;
    try {
        done = document.execCommand("copy");
    } catch {}
    field.remove();
    if (!done) void navigator.clipboard?.writeText(text).catch(() => {});
    return done || !!navigator.clipboard;
}

const calm = new Map<string, number>();
function say(id: string, name: Result | null) {
    clearTimeout(calm.get(id));
    if (name) results.set(id, { name });
    else results.delete(id);
    draw();
    // The code and its button come back, except when this player is done with it.
    const one = shown.find((bonus) => bonus.id === id);
    if (name && name !== "load" && !final(name) && !(one && ended(one)))
        calm.set(
            id,
            window.setTimeout(() => say(id, null), 9000),
        );
}

/**
 * The script on the website answers when it is there. It says which player is
 * signed in, and a press can fill in the website's own form. Without it, the
 * link of the button does its work.
 */
let helper: { source: Window; origin: string } | null = null;
let waiting: { id: string; bonus: Bonus; timer: number } | null = null;
if (top_ && kind !== "notice") {
    let tries = 0;
    const greet = () => {
        if (helper || tries++ > 40) return;
        top_.postMessage({ kemer: "promo-hello" }, "*");
        setTimeout(greet, tries < 10 ? 500 : 3000);
    };
    greet();
}
const answers: Result[] = ["ok", "used", "expired", "fail", "login", "site"];
addEventListener("message", (event) => {
    const data = event.data;
    if (!top_ || event.source !== top_ || !data || typeof data !== "object") return;
    if (data.kemer === "promo-here") {
        helper = { source: top_, origin: event.origin };
        // The website itself has answered: that is surer than what the browser tells.
        if (websites.includes(event.origin) && place.website !== event.origin) {
            place = { ...place, website: event.origin };
            setPlace(place);
            draw();
        }
    }
    if (event.origin !== helper?.origin) return;
    if (data.kemer === "promo-player") {
        const id = typeof data.player === "string" ? data.player : null;
        if (id === player && !holds) return;
        // Nothing of one player stays for the next one.
        if (id !== player) {
            results.clear();
            tried.clear();
            gone.clear();
            deposits.clear();
        }
        player = id;
        own = null;
        state = { ...state, mine: [], done: [], refused: [], had: [], past: [] };
        return void ask();
    }
    // The player has typed a code in the website's own form.
    if (data.kemer === "promo-gone" && typeof data.code === "string") {
        gone.add(data.code.toLowerCase());
        deposits.delete(data.code.toLowerCase());
        own = null;
        const found = shown.find((one) => one.code.toLowerCase() === data.code.toLowerCase());
        if (found) results.delete(found.id);
        if (kind === "popup" && !infos.length && !bonuses().length)
            return tell("kemer-promo-close");
        return draw();
    }
    // The website wants a deposit before this code works. It said so now, or at an earlier visit.
    if (data.kemer === "promo-deposit" && typeof data.code === "string") {
        const amount = Number.isInteger(data.amount) && data.amount > 0 ? data.amount : 0;
        deposits.set(data.code.toLowerCase(), { amount, go: data.go === true });
        return draw();
    }
    if (!waiting || data.id !== waiting.id) return;
    const { bonus } = waiting;
    if (data.kemer === "promo-taken") {
        clearTimeout(waiting.timer);
        waiting.timer = window.setTimeout(() => {
            waiting = null;
            say(bonus.id, "site");
        }, 30000);
    }
    if (data.kemer === "promo-result") {
        clearTimeout(waiting.timer);
        waiting = null;
        own = null;
        // The form did not open.
        if (data.result === "none") return byHand(bonus, true);
        // This code has just made way for the next one, or the script on the
        // website is from before there were two codes.
        if (data.result === "old")
            return void ask().then(() => {
                if (bonuses().some((one) => one.id === bonus.id)) byHand(bonus, true);
                else say(bonus.id, null);
            });
        if (player && bonus.kind === "live" && !bonus.test) heard(player, bonus.id, data.result);
        // The card already says how much, and stays so until another answer comes.
        if (data.result === "deposit") return say(bonus.id, null);
        deposits.delete(bonus.code.toLowerCase());
        // An unknown word is never good news.
        const name: Result = answers.includes(data.result) ? data.result : "site";
        say(bonus.id, name);
    }
});

/** What the website answered to our own button. The server ends a code that fails for too many players. */
function heard(who: string, code: string, result: unknown) {
    if (!["ok", "deposit", "fail", "expired"].includes(String(result))) return;
    const body = new URLSearchParams({ player: who, code, result: String(result) });
    void fetch(first.base + "/tried", {
        method: "POST",
        body,
        credentials: "omit",
        keepalive: true,
    }).catch(() => {});
}

/** Copy the code, and open the website's own form for it. */
function byHand(bonus: Bonus, follow: boolean) {
    const name = copy(bonus.code) ? "copied" : "manual";
    // The browser follows the link of the button first.
    setTimeout(() => say(bonus.id, name));
    const page = fullAddress(state.redeem.url, place.website);
    if (!follow || !page) return;
    const url = address(page, bonus.code);
    if (state.redeem.open === "new") window.open(url, "_blank", "noopener");
    else (top_ || window).location.href = url;
}

root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-close]")) return tell("kemer-promo-close");
    if (target.closest("[data-deposit]"))
        return helper?.source.postMessage({ kemer: "promo-cashier" }, helper.origin);
    const slide = target.closest(".sl");
    const place = slide ? [...slide.parentElement!.children].indexOf(slide) : 0;
    const bonus = shown[place - infos.length];
    if (!bonus) return;
    const small = target.closest<HTMLElement>("[data-copy]");
    if (small) {
        const done = copy(bonus.code);
        small.innerHTML = line(done ? "copy_done" : "copy_hand");
        setTimeout(() => (small.innerHTML = line("copy")), 2200);
        return;
    }
    if (!target.closest("[data-redeem]")) return;
    if (!(bonus.kind === "live" && bonus.test)) count("pressed", bonus.id);
    if (!helper || state.redeem.mode !== "site") return byHand(bonus, false);
    event.preventDefault();
    if (waiting) return;
    tried.add(bonus.id);
    const id = crypto.randomUUID();
    copy(bonus.code);
    waiting = {
        id,
        bonus,
        timer: window.setTimeout(() => {
            waiting = null;
            byHand(bonus, true);
        }, 1500),
    };
    say(bonus.id, "load");
    helper.source.postMessage({ kemer: "promo-redeem", id, code: bonus.code }, helper.origin);
});

addEventListener("keydown", (event) => {
    if (event.key === "Escape" && kind !== "widget") tell("kemer-promo-close");
    else arrowKey(root, event);
});

let told = false;
/**
 * The website shows the pop-up only once there is something to see: after its
 * letters are here and it has been drawn. A slow machine is not waited for.
 */
function ready() {
    if (told || !root.firstChild) return;
    told = true;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const drawn = () =>
        new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const pictures = [...root.querySelectorAll("img")].map((one) => one.decode().catch(() => {}));
    void Promise.race([Promise.all([document.fonts.ready, ...pictures]), wait(2500)])
        .then(() => Promise.race([drawn(), wait(500)]))
        .then(() => {
            tell("kemer-promo-ready");
            if (kind !== "widget") {
                visible = true;
                root.removeAttribute("data-rest");
            }
            look();
            if (kind !== "widget") note(at || names()[0] || "");
        });
}

/** There is nothing to open for, for this player and now. */
const nothing = () =>
    kind !== "widget" && !infos.length && (kind === "notice" || !bonuses().length);
if (!holds && nothing()) tell("kemer-promo-close");
else {
    draw();
    ready();
}
// Announcements by themselves have nothing to ask for.
if (kind !== "notice") plan();
// The website did not say who is there. Then everybody's code shows.
if (holds) setTimeout(() => holds && ask(), 2500);
setInterval(() => {
    tick(root, now());
    draw();
}, 1000);
if (kind !== "notice")
    document.addEventListener("visibilitychange", () => !document.hidden && void ask());
