/**
 * The widget and the pop-ups on a website. The server decides what is live: it
 * sends one state, and the frame asks again when that state is due to change.
 */
import "./fonts.css";
import "./promo.css";
import "./frame.css";
import { address, notice, popup, tick, widget, type Notice, type Result, type View } from "./view";

interface State {
    now: string;
    changes_at: string | null;
    view: View | Notice;
    empty: View;
    show_end: boolean;
    redeem: { mode: string; url: string; open: string };
}
const first = JSON.parse(document.getElementById("data")!.textContent!) as State & {
    frame: string;
    base: string;
};
const root = document.getElementById("promo")!;
const kind = first.frame;
let state: State = first;
let result: { code: string; name: Result; said?: string } | null = null;

// The clock of the server, whatever the clock of the player says.
let started = performance.now();
let base = Date.parse(first.now);
const now = () => base + performance.now() - started;

const top_ = window.top !== window ? window.top : null;
const tell = (message: unknown) => parent !== window && parent.postMessage(message, "*");

let drawn = "";
function draw() {
    const view = state.view;
    const show = {
        now: now(),
        show_end: state.show_end,
        link: state.redeem.url ? state.redeem : undefined,
        ...(result && view.kind === "live" && view.code === result.code
            ? { result: result.name, said: result.said }
            : {}),
    };
    // Compare without the countdown, so that a second tick does not draw again.
    const key = JSON.stringify([view, show.result, show.said, state.show_end, state.redeem]);
    if (key === drawn) return;
    drawn = key;
    root.innerHTML =
        view.kind === "notice"
            ? notice(view, show.now)
            : kind === "popup"
              ? view.kind === "live"
                  ? popup(view, show)
                  : ""
              : widget(view, show);
    fit();
}

/** A place that is lower than the widget needs shows it smaller, never cut off. */
function fit() {
    if (kind !== "widget") return;
    root.style.zoom = "1";
    const need = innerWidth >= 700 ? 224 : 292;
    if (innerHeight > 100 && innerHeight < need) root.style.zoom = String(innerHeight / need);
}
addEventListener("resize", fit);

let timer = 0;
let failures = 0;
function plan() {
    clearTimeout(timer);
    const due = state.changes_at ? Date.parse(state.changes_at) - now() : Infinity;
    // A little later than the change itself, and not all players in the same instant.
    const change = due + 250 + Math.random() * 1200;
    const wait = failures ? Math.min(30000, 1500 * 2 ** failures) : 45000 + Math.random() * 15000;
    timer = window.setTimeout(ask, Math.max(300, failures ? wait : Math.min(change, wait)));
}
async function ask() {
    clearTimeout(timer);
    try {
        const response = await fetch(first.base + "/view", {
            credentials: "omit",
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw Error(String(response.status));
        const next: State = await response.json();
        failures = 0;
        base = Date.parse(next.now);
        started = performance.now();
        if (kind !== "notice") state = next;
    } catch {
        failures++;
        const view = state.view;
        // Without an answer, a code still never shows after its end.
        if (view.kind === "live" && now() >= Date.parse(view.ends_at))
            state = { ...state, view: state.empty, changes_at: null };
    }
    if (kind === "popup" && state.view.kind !== "live") return tell("kemer-promo-close");
    draw();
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

let calm = 0;
function say(code: string, name: Result, said?: string) {
    clearTimeout(calm);
    result = { code, name, said };
    draw();
    // The code and its button come back, except when this player is done with it.
    if (!["load", "ok", "used", "expired"].includes(name))
        calm = window.setTimeout(() => {
            result = null;
            draw();
        }, 9000);
}

/**
 * The script on the website answers when it is there. Then a press can fill in
 * the website's own form. Without it, the link of the button does its work.
 */
let helper: { source: Window; origin: string } | null = null;
let waiting: { id: string; code: string; timer: number } | null = null;
const redeems = first.redeem.mode === "site" && !!top_ && kind !== "notice";
if (redeems) {
    let turn = 0;
    const greet = () => {
        if (helper || turn++ > 40) return;
        top_!.postMessage({ kemer: "promo-hello" }, "*");
        setTimeout(greet, turn < 10 ? 500 : 3000);
    };
    greet();
}
const answers: Result[] = ["ok", "used", "expired", "fail", "login", "site"];
addEventListener("message", (event) => {
    const data = event.data;
    if (!top_ || event.source !== top_ || !data || typeof data !== "object") return;
    if (data.kemer === "promo-here") helper = { source: top_, origin: event.origin };
    if (!waiting || data.id !== waiting.id || event.origin !== helper?.origin) return;
    if (data.kemer === "promo-taken") {
        const { code } = waiting;
        clearTimeout(waiting.timer);
        waiting.timer = window.setTimeout(() => {
            waiting = null;
            say(code, "site");
        }, 30000);
    }
    if (data.kemer === "promo-result") {
        const { code } = waiting;
        clearTimeout(waiting.timer);
        waiting = null;
        // The form did not open, or this code has just made way for the next one.
        if (data.result === "none") return byHand(code, link(), true);
        if (data.result === "old") {
            result = null;
            return void ask();
        }
        // An unknown word is never good news.
        const name: Result = answers.includes(data.result) ? data.result : "site";
        const said = typeof data.said === "string" ? data.said.slice(0, 160) : undefined;
        say(code, name, name === "fail" ? said : undefined);
    }
});

/** Where the website's own form is, for the code that is live now. */
function link(): string {
    const { url } = state.redeem;
    return url && state.view.kind === "live" ? address(url, state.view.code) : "";
}
/** Copy the code, and open the website's own form for it. */
function byHand(code: string, url: string, follow: boolean) {
    const name = copy(code) ? "copied" : "manual";
    // The browser follows the link of the button first.
    setTimeout(() => say(code, name));
    if (!follow || !url) return;
    if (state.redeem.open === "new") window.open(url, "_blank", "noopener");
    else (top_ || window).location.href = url;
}

root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const view = state.view;
    if (view.kind !== "live") return;
    const small = target.closest<HTMLElement>("[data-copy]");
    if (small) {
        const done = copy(view.code);
        small.textContent = done ? "ኮፒ ሆኗል" : "ኮዱን ይጫኑ";
        setTimeout(() => (small.textContent = "ኮፒ"), 2200);
        return;
    }
    const press = target.closest<HTMLElement>("[data-redeem]");
    if (!press) return;
    if (!helper) return byHand(view.code, "", false);
    event.preventDefault();
    if (waiting) return;
    const { code } = view;
    const id = crypto.randomUUID();
    copy(code);
    waiting = {
        id,
        code,
        timer: window.setTimeout(() => {
            waiting = null;
            byHand(code, link(), true);
        }, 1500),
    };
    say(code, "load");
    helper.source.postMessage({ kemer: "promo-redeem", id, code }, helper.origin);
});

addEventListener("keydown", (event) => {
    if (event.key === "Escape" && kind !== "widget") tell("kemer-promo-close");
});

draw();
plan();
setInterval(() => tick(root, now()), 1000);
document.addEventListener("visibilitychange", () => !document.hidden && void ask());
// The website shows the pop-up only once there is something to see: after its
// letters are here and it has been drawn. A slow machine is not waited for.
if (root.firstChild) {
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const drawn = () =>
        new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    void Promise.race([document.fonts.ready, wait(1500)])
        .then(() => Promise.race([drawn(), wait(500)]))
        .then(() => tell("kemer-promo-ready"));
}
