/**
 * The promo widget and pop-ups as HTML. The frames on a website and the
 * previews in the Studio draw with these same functions, so what is approved
 * in the Studio is what players see.
 */
import { crop, dated, esc, picture } from "./art.js";
import { say } from "./fixed.js";
import { giftBox } from "./gift.js";
import { moving } from "./moving.js";
import { hands, left, soon } from "./time.js";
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
];
const colors = {
    background: "p",
    text: "pi",
    title: "ph",
    code_box: "cb",
    code: "ci",
    button: "pb",
    button_text: "pbi",
};
const paint = (look) => Object.entries(colors)
    .filter(([name]) => look.colors[name])
    .map(([name, key]) => `--${key}:${esc(look.colors[name])}`)
    .join(";");
export const money = (amount) => (amount ? amount.toLocaleString("en-US") : "");
/** The words on the button. Without an amount, "{amount} ብር" is left out, and "give me" gets "the bonus". */
export function buttonText(button, amount) {
    const text = amount
        ? button.replaceAll("{amount}", money(amount))
        : button.replace(/\{amount\}\s*ብር\s*/g, "").replaceAll("{amount}", "");
    return text.trim().replace(/^(ስጠኝ)?$/, "ቦነሱን ስጠኝ");
}
const sum = (amount) => amount
    ? `<div class="amt" style="--al:${money(amount).length}"><b>${money(amount)}</b> ብር</div>`
    : "";
export const info = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>';
const ruleLine = (rule) => rule ? `<p class="rule">${info}<span>${esc(rule)}</span></p>` : "";
/** The parts of a countdown: `tiles` for the next code, `line` for the end of this one. */
function counted(until, now, form) {
    const [d, h, m, s] = left(until, now);
    if (form === "line")
        return `<b>${d ? `${d} ${say("days")} ` : ""}${h}:${m}:${s}</b>`;
    const tile = (n, name) => `<span><b>${n}</b>${name}</span>`;
    return (d ? tile(d, say("days")) : "") + tile(h, say("hours")) + tile(m, say("minutes")) + tile(s, say("seconds"));
}
export const countdown = (tag, name, until, now, form) => `<${tag} class="${name}" data-until="${Date.parse(until)}" data-form="${form}">${counted(Date.parse(until), now, form)}</${tag}>`;
/** Move the countdowns and the hands of the clock on, without drawing anything again. */
export function tick(root, now) {
    for (const el of root.querySelectorAll("[data-until]")) {
        const next = counted(Number(el.dataset.until), now, el.dataset.form);
        if (el.innerHTML !== next)
            el.innerHTML = next;
    }
    hands(now).forEach((angle, i) => {
        for (const hand of root.querySelectorAll(i ? ".mh" : ".hh"))
            hand.setAttribute("transform", `rotate(${angle} 237 176)`);
    });
}
const icons = {
    ok: '<path d="M5 13l4 4L19 7"/>',
    used: '<path d="M12 7v6M12 17v.01"/>',
    fail: '<path d="M7 7l10 10M17 7L7 17"/>',
    deposit: '<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>',
    login: '<path d="M8 11V8a4 4 0 018 0v3M6 11h12v8H6z"/>',
    copied: '<path d="M9 9h10v11H9zM15 9V4H5v11h4"/>',
};
const results = {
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
const shaped = ({ shape, art }) => esc(shape) + (shape === "ucl" && art.startsWith("ucl-") ? " " + esc(art) : "");
export const resultNames = [
    ["ok", "It worked"],
    ["used", "Already used"],
    ["expired", "Expired"],
    ["fail", "It didn't work"],
    ["deposit", "Needs a deposit"],
    ["login", "Not signed in"],
    ["site", "Another answer"],
    ["copied", "Code copied"],
];
export const resultIcon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ""}</svg>`;
export function resultBox(result, said = "") {
    const [icon, title, line] = results[result];
    const small = said ? esc(said) : line ? say(line) : "";
    return `<div class="res ${result}" role="status"><i>${resultIcon(icon)}</i><span>${say(title)}${small ? `<small>${small}</small>` : ""}</span></div>`;
}
export const address = (url, code) => url.replaceAll("{code}", encodeURIComponent(code));
/** The website wants a deposit first: how much, the way there, and the button to try again. */
export function depositBox({ deposit }) {
    const sum = money(deposit?.amount || null);
    // Without a sum, "{amount} ብር" is left out.
    const line = say("deposit").replace(sum ? /\{amount\}/g : /\{amount\}\s*(ብር\s*)?/g, sum);
    return `<div class="res deposit" role="status"><i>${resultIcon("deposit")}</i><span>${line}<small>${say("deposit_line")}</small></span></div>`;
}
export const depositGo = (look, { deposit }) => deposit?.go
    ? `<button type="button" class="${look}" data-deposit>${say("deposit_go")}</button>`
    : "";
/** The big button. With a link it works even when nothing else on the website does. */
export const action = (look, text, code, show) => show.link?.url
    ? `<a class="${look}" data-redeem href="${esc(address(show.link.url, code))}" target="${show.link.open === "new" ? "_blank" : "_top"}" rel="noopener">${text}</a>`
    : `<button type="button" class="${look}" data-redeem>${text}</button>`;
function actions(view, show) {
    const text = show.copy ? say("enter") : esc(buttonText(view.design.button, view.amount));
    return `<div class="acts">${show.copy ? `<button type="button" class="cpy" data-copy>${say("copy")}</button>` : ""}${action("red", text, view.code, show)}</div>`;
}
function claim(view, show, code) {
    if (show.result === "deposit") {
        const text = esc(buttonText(view.design.button, view.amount));
        const go = depositGo("red", show);
        return `${depositBox(show)}<div class="acts">${go}${action(go ? "cpy half" : "red", text, view.code, show)}</div>`;
    }
    return show.result ? resultBox(show.result, show.said) : code + actions(view, show);
}
/** The answers after which there is no bonus left to promise. */
const lost = ["used", "expired", "fail"];
/** The gift box of a bonus that can still be had, or that has just been won. */
export const bonusBox = (art, show, backdrop) => lost.includes(show.result) ? "" : giftBox(art, backdrop === "none");
export function widget(view, show) {
    const { design, kind } = view;
    const live = kind === "live";
    const next = !live && "starts_at" in view ? view.starts_at : null;
    const alone = !live && !next;
    const amount = live || kind === "soon" ? view.amount : null;
    const title = dated(live ? design.title : view.title, show.now);
    const line = live
        ? design.line
        : kind === "soon"
            ? soon(Date.parse(view.starts_at), show.now) + " "
            : view.line;
    const rule = live ? view.rule : null;
    const inside = live
        ? claim(view, show, `<div class="wcode" style="--cl:${Math.max(9, view.code.length + 1)}">${esc(view.code)}</div>`)
        : next
            ? countdown("div", "til", next, show.now, "tiles")
            : "";
    const box = live ? bonusBox(design.art, show, design.backdrop) : "";
    const edge = { genna: '<div class="tib"></div>', timket: '<div class="frn"></div>' }[design.shape];
    const names = [
        "w",
        "w-" + shaped(design),
        "k-" + kind,
        alone && "solo",
        amount && "has",
        rule && "rl",
        box && "bx",
    ];
    return `<div class="wf" lang="am"><section class="${names.filter(Boolean).join(" ")}" style="${paint(design)}"><div class="wart">${crop(design, show.now, alone)}</div>${edge || ""}${moving(design.art, design.backdrop)}<div class="wt" style="--n:${title.length}"><h3>${esc(title)}</h3>${sum(amount)}${line ? `<p>${esc(line)}${kind === "soon" ? say("starts") : ""}</p>` : ""}${live && show.show_end
        ? `<div class="cd">${say("ends")} ${countdown("span", "", view.ends_at, show.now, "line")}</div>`
        : ""}</div>${inside ? `<div class="wc">${inside}${box}</div>` : ""}${ruleLine(rule)}</section></div>`;
}
/** In a pop-up the box stands beside the title and the amount. */
export const beside = (words, box) => box ? `<div class="top"><div>${words}</div>${box}</div>` : words;
export function popup(view, show) {
    const { design } = view;
    const size = (100 / Math.max(7, view.code.length)).toFixed(1);
    const box = bonusBox(design.art, show, design.backdrop);
    const head = `<h3>${esc(dated(design.title, show.now))}</h3>${sum(view.amount)}`;
    const code = `<div class="code" style="--cf:clamp(16px,${size}cqw,46px)">${esc(view.code)}</div>`;
    return `<section class="pp pp-${shaped(design)}${view.amount ? " has" : ""}" lang="am" style="${paint(design)}"><div class="art">${picture(design, show.now, design.backdrop !== "none")}</div>${design.shape === "genna" ? '<div class="tib band"></div>' : ""}${moving(design.art, design.backdrop, true)}<div class="panel">${beside(head, box)}${design.line ? `<p class="sub">${esc(design.line)}</p>` : ""}${claim(view, show, code)}${show.show_end
        ? `<p class="cd">${say("ends")} ${countdown("span", "", view.ends_at, show.now, "line")}</p>`
        : ""}</div>${ruleLine(view.rule)}</section>`;
}
/** The wish of a holiday or a match as a pop-up. */
export function message(view, now) {
    const { design, line } = view;
    return `<section class="pp pp-notice pp-${shaped(design)}" lang="am" style="${paint(design)}"><div class="art">${picture(design, now, design.backdrop !== "none")}</div>${moving(design.art, design.backdrop, true)}<div class="panel"><h3>${esc(dated(view.title, now))}</h3>${line ? `<div class="sub"><p>${esc(line)}</p></div>` : ""}</div></section>`;
}
const outside = (url) => `href="${esc(url)}" target="_blank" rel="noopener"`;
/** A note as HTML. A link that is not https stays words. */
const runs = (list) => list
    .map(({ t, b, i, u, a }) => {
    let text = esc(t);
    if (b)
        text = `<b>${text}</b>`;
    if (i)
        text = `<i>${text}</i>`;
    if (u)
        text = `<u>${text}</u>`;
    return a?.startsWith("https://") ? `<a ${outside(a)}>${text}</a>` : text;
})
    .join("") || "<br>";
export const noteHtml = (note) => note
    .map((one) => (one.big ? `<h3>${runs(one.runs)}</h3>` : `<p>${runs(one.runs)}</p>`))
    .join("");
export const hasWords = (note) => note.some((one) => one.runs.some((run) => run.t.trim()));
/** An announcement: a plain pop-up that is as tall as what is in it. */
export function notice(view, now) {
    const { image, design, button, note } = view;
    const art = image
        ? `<img src="${esc(image)}" alt="">`
        : design
            ? `<div class="anp">${picture(design, now)}</div>`
            : "";
    const press = button
        ? `<div class="anb">${button.url ? `<a ${outside(button.url)}>${esc(button.text)}</a>` : `<button type="button">${esc(button.text)}</button>`}</div>`
        : "";
    return `<section class="an an-${view.background === "dark" ? "dark" : "light"}" lang="am">${art}${hasWords(note) ? `<div class="ant">${noteHtml(note)}</div>` : ""}${press}</section>`;
}
