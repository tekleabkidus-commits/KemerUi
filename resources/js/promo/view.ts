/**
 * The promo widget and pop-ups as HTML. The frames on a website and the
 * previews in the Studio draw with these same functions, so what is approved
 * in the Studio is what players see.
 */
import { crop, dated, esc, picture } from "./art";
import { say, type Fixed } from "./fixed";
import { giftBox } from "./gift";
import { moving } from "./moving";
import { hands, left, soon } from "./time";
import { fullAddress, isShort, type Place } from "../site-links";

export const shapes = [
    "ticket",
    "genna",
    "adey",
    "match",
    "clock",
    "timket",
    "fasika",
    "meskel",
    "coffee",
    "cash",
    "ucl",
] as const;

export interface Look {
    shape: string;
    art: string;
    /** The address of a picture of the brand's own, in place of the artwork. */
    image: string | null;
    colors: Record<string, string>;
    title: string;
    line: string;
    button: string;
    /** The words of the design without a bonus. */
    wish_title?: string;
    wish_line?: string;
    /** The moving background. Without one it is the suggestion for this artwork. */
    backdrop?: string | null;
}
export type View =
    | {
          kind: "live";
          id: string;
          code: string;
          amount: number | null;
          rule: string | null;
          ends_at: string;
          design: Look;
          /** This player has redeemed it. The card stays for some hours, and says so. */
          had?: true;
      }
    | {
          /** A code for everyone that is over. Its card stays for some hours. */
          kind: "over";
          id: string;
          code: string;
          amount: number | null;
          rule: string | null;
          ends_at: string;
          design: Look;
          /** For so many players it was, and it is used up. Null: nothing says so. */
          taken: number | null;
      }
    | {
          kind: "soon";
          title: string;
          starts_at: string;
          amount: number | null;
          design: Look;
      }
    | { kind: "holiday"; title: string; line: string; starts_at: string | null; design: Look }
    | { kind: "empty"; title: string; line: string; design: Look };
/** Words of a note: bold, italic, underlined or a link. */
export interface Run {
    t: string;
    b?: true;
    i?: true;
    u?: true;
    a?: string;
}
export type Note = { big?: true; runs: Run[] }[];
/** An announcement: a picture, a note and a button. Each of them can be missing. */
export interface Notice {
    kind: "notice";
    image: string | null;
    /** The picture of this design, in place of an image. */
    design: Pick<Look, "art" | "image"> | null;
    note: Note;
    background: "light" | "dark";
    button: { text: string; url: string } | null;
}
/** The wish of a holiday or a match, in the look of its design and without a bonus. */
export interface Message {
    kind: "message";
    title: string;
    line: string;
    design: Look;
}
/** What became of a press on Redeem. Only the website itself can say `ok`. */
export type Result =
    | "load"
    | "ok"
    | "used"
    | "expired"
    | "fail"
    | "deposit"
    | "login"
    | "site"
    | "copied"
    | "manual";
export interface Show {
    now: number;
    show_end: boolean;
    result?: Result;
    /** The player redeemed it before this visit. */
    had?: boolean;
    /** With the result `deposit`: the sum that the website wants, or 0, and whether a button can lead to its deposit page. */
    deposit?: { amount: number; go: boolean };
    /** The website's own words, when it gave any. */
    said?: string;
    /** Where Redeem leads when the website's own form cannot be filled in. */
    link?: { url: string; open: string };
    /** The player copies the code and uses it by hand. */
    copy?: boolean;
}

const colors: Record<string, string> = {
    background: "p",
    text: "pi",
    title: "ph",
    code_box: "cb",
    code: "ci",
    button: "pb",
    button_text: "pbi",
};
const paint = (look: Pick<Look, "colors">) =>
    Object.entries(colors)
        .filter(([name]) => look.colors[name])
        .map(([name, key]) => `--${key}:${esc(look.colors[name])}`)
        .join(";");

export const money = (amount: number | null) => (amount ? amount.toLocaleString("en-US") : "");
/** The words on the button. Without an amount, "{amount} ብር" is left out, and "give me" gets "the bonus". */
export function buttonText(button: string, amount: number | null): string {
    const text = amount
        ? button.replaceAll("{amount}", money(amount))
        : button.replace(/\{amount\}\s*ብር\s*/g, "").replaceAll("{amount}", "");
    return text.trim().replace(/^(ስጠኝ)?$/, "ቦነሱን ስጠኝ");
}
const sum = (amount: number | null) =>
    amount
        ? `<div class="amt" style="--al:${money(amount).length}"><b>${money(amount)}</b> ብር</div>`
        : "";
export const info =
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>';
const ruleLine = (rule: string | null) =>
    rule ? `<p class="rule">${info}<span>${esc(rule)}</span></p>` : "";

/** The parts of a countdown: `tiles` for the next code, `line` for the end of this one. */
function counted(until: number, now: number, form: string): string {
    const [d, h, m, s] = left(until, now);
    if (form === "line") return `<b>${d ? `${d} ${say("days")} ` : ""}${h}:${m}:${s}</b>`;
    const tile = (n: number | string, name: string) => `<span><b>${n}</b>${name}</span>`;
    return (
        (d ? tile(d, say("days")) : "") +
        tile(h, say("hours")) +
        tile(m, say("minutes")) +
        tile(s, say("seconds"))
    );
}
export const countdown = (tag: string, name: string, until: string, now: number, form: string) =>
    `<${tag} class="${name}" data-until="${Date.parse(until)}" data-form="${form}">${counted(Date.parse(until), now, form)}</${tag}>`;

/** Move the countdowns and the hands of the clock on, without drawing anything again. */
export function tick(root: ParentNode, now: number) {
    for (const el of root.querySelectorAll<HTMLElement>("[data-until]")) {
        const next = counted(Number(el.dataset.until), now, el.dataset.form!);
        if (el.innerHTML !== next) el.innerHTML = next;
    }
    hands(now).forEach((angle, i) => {
        for (const hand of root.querySelectorAll(i ? ".mh" : ".hh"))
            hand.setAttribute("transform", `rotate(${angle} 237 176)`);
    });
}

const icons: Record<string, string> = {
    ok: '<path d="M5 13l4 4L19 7"/>',
    used: '<path d="M12 7v6M12 17v.01"/>',
    fail: '<path d="M7 7l10 10M17 7L7 17"/>',
    deposit: '<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>',
    login: '<path d="M8 11V8a4 4 0 018 0v3M6 11h12v8H6z"/>',
    copied: '<path d="M9 9h10v11H9zM15 9V4H5v11h4"/>',
};
const results: Record<Result, [string, Fixed, Fixed?]> = {
    load: ["", "load"],
    ok: ["ok", "ok", "ok_line"],
    used: ["used", "used"],
    expired: ["used", "expired"],
    // The website has one answer for all of these, so nothing here says which one it is.
    fail: ["fail", "fail", "fail_line"],
    deposit: ["deposit", "deposit", "deposit_line"],
    login: ["login", "login", "login_line"],
    site: ["used", "site"],
    copied: ["copied", "copied", "copied_line"],
    manual: ["used", "manual"],
};
/** The nights in the stadium share a shape, and each has its own sky and light. */
const shaped = ({ shape, art }: Look) =>
    esc(shape) + (shape === "ucl" && art.startsWith("ucl-") ? " " + esc(art) : "");
export const resultNames: [Result, string][] = [
    ["ok", "It worked"],
    ["used", "Already used"],
    ["expired", "Expired"],
    ["fail", "It didn't work"],
    ["deposit", "Needs a deposit"],
    ["login", "Not signed in"],
    ["site", "Another answer"],
    ["copied", "Code copied"],
];
export const resultIcon = (name: string) =>
    `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ""}</svg>`;
export function resultBox(result: Result, said = ""): string {
    const [icon, title, line] = results[result];
    const small = said ? esc(said) : line ? say(line) : "";
    return `<div class="res ${result}" role="status"><i>${resultIcon(icon)}</i><span>${say(title)}${small ? `<small>${small}</small>` : ""}</span></div>`;
}

export const address = (url: string, code: string) =>
    url.replaceAll("{code}", encodeURIComponent(code));
/** The website wants a deposit first: how much, the way there, and the button to try again. */
export function depositBox({ deposit }: Show): string {
    const sum = money(deposit?.amount || null);
    // Without a sum, "{amount} ብር" is left out.
    const line = say("deposit").replace(sum ? /\{amount\}/g : /\{amount\}\s*(ብር\s*)?/g, sum);
    return `<div class="res deposit" role="status"><i>${resultIcon("deposit")}</i><span>${line}<small>${say("deposit_line")}</small></span></div>`;
}
export const depositGo = (look: string, { deposit }: Show) =>
    deposit?.go
        ? `<button type="button" class="${look}" data-deposit>${say("deposit_go")}</button>`
        : "";

/** The big button. With a link it works even when nothing else on the website does. */
export const action = (look: string, text: string, code: string, show: Show) =>
    show.link?.url
        ? `<a class="${look}" data-redeem href="${esc(address(show.link.url, code))}" target="${show.link.open === "new" ? "_blank" : "_top"}" rel="noopener">${text}</a>`
        : `<button type="button" class="${look}" data-redeem>${text}</button>`;
function actions(view: Extract<View, { kind: "live" }>, show: Show): string {
    const text = show.copy ? say("enter") : esc(buttonText(view.design.button, view.amount));
    return `<div class="acts">${show.copy ? `<button type="button" class="cpy" data-copy>${say("copy")}</button>` : ""}${action("red", text, view.code, show)}</div>`;
}
function claim(view: Extract<View, { kind: "live" }>, show: Show, code: string): string {
    if (show.result === "deposit") {
        const text = esc(buttonText(view.design.button, view.amount));
        const go = depositGo("red", show);
        return `${depositBox(show)}<div class="acts">${go}${action(go ? "cpy half" : "red", text, view.code, show)}</div>`;
    }
    return show.result ? resultBox(show.result, show.said) : code + actions(view, show);
}

/** In place of the button: the code is over, or this player has had it. Nothing here can be pressed. */
export function closedBox(view: { kind: string; taken?: number | null }): string {
    const all = view.kind === "over" ? money(view.taken ?? null) : "";
    return `<div class="acts"><p class="shut">${say(view.kind === "over" ? "over" : "had")}${all ? `<small>${say("over_all").replace("{count}", all)}</small>` : ""}</p></div>`;
}

/** The answers after which there is no bonus left to promise. */
const lost: (Result | undefined)[] = ["used", "expired", "fail"];
/** The gift box of a bonus that can still be had, or that has just been won. */
export const bonusBox = (art: string, show: Show, backdrop?: string | null) =>
    lost.includes(show.result) ? "" : giftBox(art, backdrop === "none");

export function widget(view: View, show: Show): string {
    const { design, kind } = view;
    const live = kind === "live" || kind === "over";
    const closed = kind === "over" || (kind === "live" && view.had);
    const next = !live && "starts_at" in view ? view.starts_at : null;
    const alone = !live && !next;
    const amount = live || kind === "soon" ? view.amount : null;
    const title = dated(live ? design.title : view.title, show.now);
    const line = live
        ? design.line
        : kind === "soon"
          ? soon(Date.parse(view.starts_at), show.now) + " "
          : view.line;
    const rule = live && !closed ? view.rule : null;
    const code = live
        ? `<div class="wcode" style="--cl:${Math.max(9, view.code.length + 1)}">${esc(view.code)}</div>`
        : "";
    const inside = closed
        ? code + closedBox(view)
        : kind === "live"
          ? claim(view, show, code)
          : next
            ? countdown("div", "til", next, show.now, "tiles")
            : "";
    const box = live && !closed ? bonusBox(design.art, show, design.backdrop) : "";
    const edge = { genna: '<div class="tib"></div>', timket: '<div class="frn"></div>' }[
        design.shape
    ];
    const names = [
        "w",
        "w-" + shaped(design),
        "k-" + kind,
        alone && "solo",
        amount && "has",
        rule && "rl",
        box && "bx",
        closed && "shutw",
    ];
    return `<div class="wf" lang="am"><section class="${names.filter(Boolean).join(" ")}" style="${paint(design)}"><div class="wart">${crop(design, show.now, alone)}</div>${edge || ""}${moving(design.art, design.backdrop)}<div class="wt" style="--n:${title.length}"><h3>${esc(title)}</h3>${sum(amount)}${line ? `<p>${esc(line)}${kind === "soon" ? say("starts") : ""}</p>` : ""}${
        live && !closed && show.show_end
            ? `<div class="cd">${say("ends")} ${countdown("span", "", view.ends_at, show.now, "line")}</div>`
            : ""
    }</div>${inside ? `<div class="wc">${inside}${box}</div>` : ""}${ruleLine(rule)}</section></div>`;
}

/** In a pop-up the box stands beside the title and the amount. */
export const beside = (words: string, box: string) =>
    box ? `<div class="top"><div>${words}</div>${box}</div>` : words;

export function popup(view: Extract<View, { kind: "live" }>, show: Show): string {
    const { design } = view;
    const size = (100 / Math.max(7, view.code.length)).toFixed(1);
    const box = bonusBox(design.art, show, design.backdrop);
    const head = `<h3>${esc(dated(design.title, show.now))}</h3>${sum(view.amount)}`;
    const code = `<div class="code" style="--cf:clamp(16px,${size}cqw,46px)">${esc(view.code)}</div>`;
    return `<section class="pp pp-${shaped(design)}${view.amount ? " has" : ""}" lang="am" style="${paint(design)}"><div class="art">${picture(design, show.now, design.backdrop !== "none")}</div>${design.shape === "genna" ? '<div class="tib band"></div>' : ""}${moving(design.art, design.backdrop, true)}<div class="panel">${beside(head, box)}${design.line ? `<p class="sub">${esc(design.line)}</p>` : ""}${claim(view, show, code)}${
        show.show_end
            ? `<p class="cd">${say("ends")} ${countdown("span", "", view.ends_at, show.now, "line")}</p>`
            : ""
    }</div>${ruleLine(view.rule)}</section>`;
}

/** The wish of a holiday or a match as a pop-up. */
export function message(view: Message, now: number): string {
    const { design, line } = view;
    return `<section class="pp pp-notice pp-${shaped(design)}" lang="am" style="${paint(design)}"><div class="art">${picture(design, now, design.backdrop !== "none")}</div>${moving(design.art, design.backdrop, true)}<div class="panel"><h3>${esc(dated(view.title, now))}</h3>${line ? `<div class="sub"><p>${esc(line)}</p></div>` : ""}</div></section>`;
}

/** Where short links open. Only the frames on a website know it: the Studio draws them as they are. */
let place: Place | null = null;
export const setPlace = (next: Place) => void (place = next);
/** What a link needs, or nothing when it leads nowhere. */
function leads(url = ""): string {
    const full = place ? fullAddress(url, place.website) : url;
    return full
        ? `href="${esc(full)}" target="${place && isShort(url) ? place.target : "_blank"}" rel="noopener"`
        : "";
}
/** A note as HTML. A link that is not safe to open stays words. */
const runs = (list: Run[]) =>
    list
        .map(({ t, b, i, u, a }) => {
            let text = esc(t);
            if (b) text = `<b>${text}</b>`;
            if (i) text = `<i>${text}</i>`;
            if (u) text = `<u>${text}</u>`;
            const link = a?.startsWith("https://") || isShort(a) ? leads(a) : "";
            return link ? `<a ${link}>${text}</a>` : text;
        })
        .join("") || "<br>";
export const noteHtml = (note: Note) =>
    note
        .map((one) => (one.big ? `<h3>${runs(one.runs)}</h3>` : `<p>${runs(one.runs)}</p>`))
        .join("");
export const hasWords = (note: Note) => note.some((one) => one.runs.some((run) => run.t.trim()));

/** An announcement: a plain pop-up that is as tall as what is in it. */
export function notice(view: Notice, now: number): string {
    const { image, design, button, note } = view;
    const art = image
        ? `<img src="${esc(image)}" alt="">`
        : design
          ? `<div class="anp">${picture(design, now)}</div>`
          : "";
    const to = leads(button?.url);
    const press = button
        ? `<div class="anb">${to ? `<a ${to}>${esc(button.text)}</a>` : `<button type="button">${esc(button.text)}</button>`}</div>`
        : "";
    return `<section class="an an-${view.background === "dark" ? "dark" : "light"}" lang="am">${art}${hasWords(note) ? `<div class="ant">${noteHtml(note)}</div>` : ""}${press}</section>`;
}
