/**
 * The promo widget and pop-ups as HTML. The frames on a website and the
 * previews in the Studio draw with these same functions, so what is approved
 * in the Studio is what players see.
 */
import { crop, esc, picture } from "./art";
import { hands, left, soon } from "./time";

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
export interface Notice {
    kind: "notice";
    title: string;
    text: string;
    image: string | null;
    footer: string;
    account: string;
    button: string;
}
/** What became of a press on Redeem. Only the website itself can say `ok`. */
export type Result =
    "load" | "ok" | "used" | "expired" | "fail" | "login" | "site" | "copied" | "manual";
export interface Show {
    now: number;
    show_end: boolean;
    result?: Result;
    /** The website's own words, when it gave any. */
    said?: string;
    /** Where Redeem leads when the website's own form cannot be filled in. */
    link?: { url: string; open: string };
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
const paint = (look: Look) =>
    Object.entries(colors)
        .map(([name, key]) => `--${key}:${esc(look.colors[name])}`)
        .join(";");

export const money = (amount: number | null) => (amount ? amount.toLocaleString("en-US") : "");
/** The words on the button. Without an amount, "{amount} ብር" is left out. */
export function buttonText(button: string, amount: number | null): string {
    const text = amount
        ? button.replaceAll("{amount}", money(amount))
        : button.replace(/\{amount\}\s*ብር\s*/g, "").replaceAll("{amount}", "");
    return text.trim() || "ሪደም ያድርጉ";
}
const sum = (amount: number | null) =>
    amount
        ? `<div class="amt" style="--al:${money(amount).length}"><b>${money(amount)}</b> ብር</div>`
        : "";
const ruleLine = (rule: string | null) =>
    rule
        ? `<p class="rule"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg><span>${esc(rule)}</span></p>`
        : "";

/** The parts of a countdown: `tiles` for the next code, `line` for the end of this one. */
function counted(until: number, now: number, form: string): string {
    const [d, h, m, s] = left(until, now);
    if (form === "line") return `<b>${d ? d + " ቀን " : ""}${h}:${m}:${s}</b>`;
    const tile = (n: number | string, name: string) => `<span><b>${n}</b>${name}</span>`;
    return (d ? tile(d, "ቀን") : "") + tile(h, "ሰዓት") + tile(m, "ደቂቃ") + tile(s, "ሰከንድ");
}
const countdown = (tag: string, name: string, until: string, now: number, form: string) =>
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
    login: '<path d="M8 11V8a4 4 0 018 0v3M6 11h12v8H6z"/>',
    copied: '<path d="M9 9h10v11H9zM15 9V4H5v11h4"/>',
};
const results: Record<Result, [string, string, string]> = {
    load: ["", "በማስገባት ላይ…", ""],
    ok: ["ok", "ተሳክቷል!", "ቦነስዎ ገብቷል።"],
    used: ["used", "ይህን ኮድ አስቀድመው ተጠቅመዋል።", ""],
    expired: ["used", "የዚህ ኮድ ጊዜ አልፏል።", ""],
    fail: ["fail", "አልተሳካም።", ""],
    login: ["login", "መጀመሪያ ይግቡ።", "ከገቡ በኋላ እንደገና ሪደም ይጫኑ።"],
    site: ["used", "ውጤቱን በድረ ገጹ መስኮት ይመልከቱ።", ""],
    copied: ["copied", "ኮዱ ኮፒ ተደርጓል።", "በሚከፈተው ሳጥን ውስጥ ይለጥፉት።"],
    manual: ["used", "ኮዱን ተጭነው ኮፒ ያድርጉ።", ""],
};
export const resultNames: [Result, string][] = [
    ["ok", "It worked"],
    ["used", "Already used"],
    ["expired", "Expired"],
    ["fail", "It failed"],
    ["login", "Not signed in"],
    ["site", "Another answer"],
    ["copied", "Code copied"],
];
function resultBox(result: Result, said = ""): string {
    const [icon, title, line] = results[result];
    const small = said || line;
    return `<div class="res ${result}" role="status"><i><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icons[icon] || ""}</svg></i><span>${title}${small ? `<small>${esc(small)}</small>` : ""}</span></div>`;
}

export const address = (url: string, code: string) =>
    url.replaceAll("{code}", encodeURIComponent(code));
/** The big button. With a link it works even when nothing else on the website does. */
function actions(view: Extract<View, { kind: "live" }>, show: Show): string {
    const text = esc(buttonText(view.design.button, view.amount));
    const url = show.link?.url;
    return `<div class="acts">${
        url
            ? `<a class="red" data-redeem href="${esc(address(url, view.code))}" target="${show.link!.open === "new" ? "_blank" : "_top"}" rel="noopener">${text}</a>`
            : `<button type="button" class="red" data-redeem>${text}</button>`
    }<button type="button" class="cpy" data-copy>ኮፒ</button></div>`;
}
const claim = (view: Extract<View, { kind: "live" }>, show: Show, code: string) =>
    show.result ? resultBox(show.result, show.said) : code + actions(view, show);

export function widget(view: View, show: Show): string {
    const { design, kind } = view;
    const live = kind === "live";
    const next = !live && "starts_at" in view ? view.starts_at : null;
    const alone = !live && !next;
    const amount = live || kind === "soon" ? view.amount : null;
    const title = live ? design.title : view.title;
    const line = live
        ? design.line
        : kind === "soon"
          ? soon(Date.parse(view.starts_at), show.now) + " ይጀምራል"
          : view.line;
    const rule = live ? view.rule : null;
    const inside = live
        ? claim(
              view,
              show,
              `<div class="wcode" style="--cl:${Math.max(9, view.code.length + 1)}">${esc(view.code)}</div>`,
          )
        : next
          ? countdown("div", "til", next, show.now, "tiles")
          : "";
    const edge = { genna: '<div class="tib"></div>', timket: '<div class="frn"></div>' }[
        design.shape
    ];
    const names = [
        "w",
        "w-" + esc(design.shape),
        "k-" + kind,
        alone && "solo",
        amount && "has",
        rule && "rl",
    ];
    return `<div class="wf" lang="am"><section class="${names.filter(Boolean).join(" ")}" style="${paint(design)}"><div class="wart">${crop(design, show.now, alone)}</div>${edge || ""}<div class="wt" style="--n:${title.length}"><h3>${esc(title)}</h3>${sum(amount)}${line ? `<p>${esc(line)}</p>` : ""}${
        live && show.show_end
            ? `<div class="cd">የሚያበቃው በ ${countdown("span", "", view.ends_at, show.now, "line")}</div>`
            : ""
    }</div>${inside ? `<div class="wc">${inside}</div>` : ""}${ruleLine(rule)}</section></div>`;
}

export function popup(view: Extract<View, { kind: "live" }>, show: Show): string {
    const { design } = view;
    const size = (100 / Math.max(7, view.code.length)).toFixed(1);
    const code = `<div class="code" style="--cf:clamp(16px,${size}cqw,46px)">${esc(view.code)}</div>`;
    return `<section class="pp pp-${esc(design.shape)}${view.amount ? " has" : ""}" lang="am" style="${paint(design)}"><div class="art">${picture(design, show.now)}</div>${design.shape === "genna" ? '<div class="tib band"></div>' : ""}<div class="panel"><h3>${esc(design.title)}</h3>${sum(view.amount)}${design.line ? `<p class="sub">${esc(design.line)}</p>` : ""}${claim(view, show, code)}${
        show.show_end
            ? `<p class="cd">የሚያበቃው በ ${countdown("span", "", view.ends_at, show.now, "line")}</p>`
            : ""
    }</div>${ruleLine(view.rule)}</section>`;
}

/** The notice about the support account. Without an account it has no button. */
export function notice(view: Notice, now: number): string {
    const lines = view.text
        .split(/\n+/)
        .map((line) => `<p>${esc(line)}</p>`)
        .join("");
    return `<section class="pp pp-notice" lang="am"><div class="art">${picture({ art: "notice", image: view.image }, now)}</div><div class="panel"><h3>${esc(view.title)}</h3><div class="sub">${lines}</div></div><footer>${view.footer ? `<span>${esc(view.footer)}</span>` : ""}${
        view.account
            ? `<strong dir="ltr">@${esc(view.account)}</strong><a class="red" href="https://t.me/${esc(view.account)}" target="_blank" rel="noopener">${esc(view.button)}</a>`
            : ""
    }</footer></section>`;
}
