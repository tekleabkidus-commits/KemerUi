// Draws one section at a time for tests/size-menu.mjs, with every layout and
// design that the library offers, and changes its sizes as the menu does.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Page } from "../../resources/js/render";
import "../../resources/js/public.css";
import "../../resources/js/size.css";
import { previewModule, previewSettings } from "../../resources/js/module-picker";
import { modules, type Data } from "../../resources/js/model";
import { designGroup, sampleSnapshot } from "../../resources/js/starter-content";
import { boxOf, readSizes, sizeParts, withSizes, writeSize } from "../../resources/js/size";

const examples = Object.values(
    import.meta.glob("../../contracts/examples/modules/M*.json", { eager: true, import: "default" }),
) as Data[];

const cases: { name: string; n: Data }[] = [];
for (const { type_key: type, variants } of modules as Data[]) {
    for (const { key } of variants)
        cases.push({ name: type + " " + key, n: previewModule(type, previewSettings(type, key)) });
    const group = designGroup(type);
    for (const { key } of group?.designs || []) {
        const settings = previewSettings(type, group!.variant, key);
        cases.push({ name: type + " " + settings.variant + " " + key, n: previewModule(type, settings) });
    }
}
// The games in every layout, as circles and as whole pictures, also on a color.
for (const variant of ["rail", "grid", "pill"])
    for (const { key } of designGroup("icon_navigation")!.designs)
        for (const shape of ["circle", "full_image"]) {
            const draft = previewModule("icon_navigation", previewSettings("icon_navigation", variant, key));
            draft.content.image_treatment = shape;
            cases.push({ name: ["icon_navigation", variant, key, shape].join(" "), n: draft });
            if (key !== "gentle_swing") continue;
            const style = { ...draft.style, background_color: "#3a86d2" };
            cases.push({ name: ["icon_navigation", variant, shape, "on a color"].join(" "), n: { ...draft, style } });
        }
// The same with uploaded pictures.
const media: Data = {};
const collect = (value: any) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.asset_id === "string")
        media[value.asset_id] = [{ file: "picture.webp", width: 960, height: 540 }];
    Object.values(value).forEach(collect);
};
for (const n of examples) {
    collect(n);
    if (!JSON.stringify(n).includes('"asset_id"')) continue;
    const { variants } = (modules as Data[]).find((m) => m.type_key === n.type_key)!;
    for (const { key } of variants) cases.push({ name: n.type_key + " " + key + " upload", n: { ...n, variant: key } });
}

const host = document.getElementById("root")!;
const app = createRoot(host);
const now = Date.now();
let n: Data, section: HTMLElement;
const frame = () => new Promise((done) => requestAnimationFrame(() => done(0)));
async function put(next: Data) {
    n = next;
    flushSync(() => app.render(<Page key={n.id} snapshot={{ ...sampleSnapshot(n, now), media }} lang="en" />));
    // The width of the page is known one frame later. A busy machine needs more.
    const wanted = innerWidth < 768 ? "mobile" : innerWidth < 1024 ? "tablet" : "desktop";
    let high = -1;
    for (let wait = 0; wait < 30; wait++) {
        await frame();
        await frame();
        section = document.getElementById(n.id)!;
        const now = host.scrollHeight;
        if (now === high && (!section || section.dataset.band === wanted)) break;
        high = now;
    }
    const dialog = section?.querySelector<HTMLDialogElement>(":scope > dialog");
    if (n.type_key === "popup" && dialog && !dialog.open) dialog.show();
}
const boxes = {
    window: "dialog",
    banner: ".banner",
    cover: ".banner > div",
    strip: ":is(.pa-strip, .co-strip, .so-strip, .st-dock)",
} as Data;
/** What the width belongs to. */
const frameOf = () =>
    section.querySelector<HTMLElement>(n.type_key === "popup" ? ":scope > dialog" : ".st-holder") ||
    (n.type_key === "icon_navigation" && section.dataset.moduleBackground !== "solid"
        ? section.querySelector<HTMLElement>(":scope > nav")
        : null) ||
    section;
const inner = (el: HTMLElement) => {
    const look = getComputedStyle(el);
    return el.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
};
const seen = (el: Element) => !!el.getClientRects().length;
function facts() {
    const name = boxOf(n);
    const box = (name && section.querySelector<HTMLElement>(boxes[name])) || section;
    const look = getComputedStyle(box);
    const at = box.getBoundingClientRect();
    const first = (selector: string) => [...section.querySelectorAll<HTMLElement>(selector)].filter(seen);
    const holder = first(sizeParts.gap).find((el) => [...el.children].filter(seen).length > 1);
    const cards = first(sizeParts.card)[0];
    let gap = null;
    if (holder) {
        const [a, b] = [...holder.children].filter(seen).map((el) => el.getBoundingClientRect());
        gap = Math.max(b.left - a.right, b.top - a.bottom);
    }
    const all = [...section.querySelectorAll<HTMLElement>("*")].filter(seen);
    const stage = first(".kd-nav-stage");
    const outer = section.getBoundingClientRect();
    // Something that stands out of its section, unless a row cuts it there.
    const cut = (el: Element) => {
        for (let up = el.parentElement; up && up !== section.parentElement; up = up.parentElement)
            if (getComputedStyle(up).overflowX !== "visible") return true;
        return false;
    };
    const out = all
        .filter((el) => el.textContent?.trim() || el.tagName === "IMG")
        .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 1 && (r.right > outer.right + 2 || r.left < outer.left - 2) && !cut(el);
        })
        .map((el) => el.tagName + "." + (el.getAttribute("class") || ""));
    return {
        height: outer.height,
        boxWidth: frameOf().getBoundingClientRect().width,
        boxHeight: at.height,
        navHeight: n.type_key === "icon_navigation" ? frameOf().getBoundingClientRect().height : 0,
        room: n.type_key === "popup" ? innerWidth : inner(frameOf().parentElement!),
        space: parseFloat(look.paddingTop),
        side: parseFloat(look.paddingLeft),
        gap,
        card: (cards?.firstElementChild as HTMLElement)?.offsetWidth,
        picture: first(sizeParts.picture)[0]?.offsetHeight,
        stage: stage[0] && [stage[0].offsetWidth, stage[0].offsetHeight],
        name: first(".kd-nav-label")[0] && parseFloat(getComputedStyle(first(".kd-nav-label")[0]).fontSize),
        text: first("[data-text-role]").reduce((sum, el) => sum + el.getBoundingClientRect().height, 0),
        // A picture that does not reach the edge of its place.
        loose: stage.filter((el) => {
            const image = el.querySelector("img");
            if (!image) return false;
            // A circle cuts the sides of a wide picture. Nothing else may show in it.
            if (el.closest(".kd-treatment-circle") && getComputedStyle(image).objectFit !== "cover") return true;
            const a = el.getBoundingClientRect(),
                b = image.getBoundingClientRect();
            return Math.max(...(["left", "right", "top", "bottom"] as const).map((k) => Math.abs(a[k] - b[k]))) > 0.6;
        }).length,
        out: out.slice(0, 4),
        wide: document.documentElement.scrollWidth - innerWidth,
        where: all.map((el) => {
            const r = el.getBoundingClientRect();
            return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2)).join();
        }).join(),
    };
}
Object.assign(window, {
    kemer: {
        cases: cases.map(({ name, n }) => ({ name, type: n.type_key })),
        async draw(i: number, style: Data = {}, content: Data = {}) {
            const { n } = cases[i];
            await put({ ...n, style: { ...n.style, ...style }, content: { ...n.content, ...content } });
            return facts();
        },
        read: () => readSizes(section, n, media, "en"),
        /** Everything that the menu offers, at both ends. */
        async check(i: number) {
            const base = cases[i].n;
            await put(base);
            if (!section) return { lost: true };
            const reading = readSizes(section, n, media, "en");
            const before = facts();
            const tries: Data[] = [];
            for (const [key, part] of Object.entries(reading.parts))
                for (const value of new Set([part.low, part.high, Math.round((part.low + part.high) / 2)])) {
                    await put(writeSize(base, reading, key, value));
                    const { where, ...after } = facts();
                    tries.push({ key, value, moved: where !== before.where, style: n.style, ...after });
                }
            if (reading.nav) {
                await put(withSizes(base, reading.band, { hide_names: true }));
                const { where, ...after } = facts();
                tries.push({ key: "hide_names", value: 1, moved: where !== before.where, style: n.style, ...after });
            }
            const { where, ...normal } = before;
            return { normal, band: reading.band, parts: reading.parts, tries, node: base };
        },
    },
});
