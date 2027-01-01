import catalogue from "../../contracts/module_catalogue.json.js";
import { activeBanner } from "./banner-options.js";
import { bundledIcon } from "./bundled-icons.js";
import { presentation } from "./design-renderer.js";
import { zoomOf } from "./rail-drag.js";
/**
 * The Size menu of a section. A section keeps only the sizes that somebody
 * chose: everything else stays as its design has it. Phones follow the same
 * sizes until they get their own.
 */
const { percent, px } = catalogue.common_settings.style.size;
const kept = { ...percent, ...px };
/** What the menu offers, in pixels on the screen and in percent. */
const offered = {
    all: [50, 200],
    text: [50, 200],
    icons: [50, 200],
    box_width: [30, 100],
    box_space: [0, 120],
    box_side: [0, 120],
    gap: [0, 80],
    card_width: [60, 800],
    picture_width: [40, 400],
    picture_height: [24, 600],
    name: [8, 40],
};
/** The sizes that count on this screen. */
export function sizesOf(n, band) {
    const size = n.style?.size || {};
    return (band === "mobile" && size.phone) || size;
}
const clamp = (value, low, high) => Math.min(Math.max(low, high), Math.max(low, value));
/** Change sizes for one screen, and leave nothing behind when all are gone. */
export function withSizes(n, band, change) {
    const { size: old, ...style } = n.style || {};
    const own = band === "mobile" && old?.phone;
    const next = { ...(own ? old.phone : old), ...change };
    for (const key of Object.keys(next)) {
        if (next[key] == null || next[key] === false)
            delete next[key];
        // Whatever the menu sends can be saved: it never ends in an error.
        else if (kept[key])
            next[key] = clamp(next[key], kept[key].minimum, kept[key].maximum);
    }
    const size = own ? { ...old, phone: next } : next;
    return { ...n, style: Object.keys(size).length ? { ...style, size } : style };
}
/** Give phones sizes of their own, which start as they are now, or one size everywhere. */
export function withPhone(n, apart, band) {
    const { size: old = {}, ...style } = n.style || {};
    const { phone, ...wide } = old || {};
    const size = apart ? { ...wide, phone: { ...wide } } : band === "mobile" && phone ? phone : wide;
    return { ...n, style: Object.keys(size).length ? { ...style, size } : style };
}
/* A designed row, grid or line of pills of games. ------------------------- */
/** The bundled game pictures are 288 by 185 pixels. Their box has the same shape. */
export const gameShape = 185 / 288;
const layoutKeys = ["all", "picture_width", "picture_height", "gap", "name", "hide_names"];
const boxKeys = ["box_space", "box_side"];
const has = (size, keys) => keys.some((key) => size[key] != null);
/** Whether the pictures have exact sizes. Rows always do, a grid or pills once somebody chose one. */
const isExact = (n, band) => n.variant === "rail" || has(sizesOf(n, band), layoutKeys);
let pen;
/** How wide a name is, in parts of its letter size. */
function wide(text) {
    if (pen === undefined)
        pen = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    if (!pen)
        return Array.from(text).length * 0.56;
    pen.font = "600 100px system-ui, sans-serif";
    return pen.measureText(text).width / 100;
}
/**
 * Exact sizes of a designed navigation, or nothing where the layout still
 * arranges itself: a grid or pills that nobody resized.
 */
export function navigationSize(n, band, names = [], shapes = [], always = false) {
    const c = n.content || {};
    const size = sizesOf(n, band);
    const pill = n.variant === "pill";
    const exact = isExact(n, band);
    if (!always && !exact && !has(size, boxKeys))
        return;
    const look = presentation("icon_navigation", c);
    const circle = look.treatment === "circle";
    const k = (size.all ?? 100) / 100;
    const known = shapes.filter((shape) => !!shape).sort((a, b) => a - b);
    const shape = circle ? 1 : clamp(known[known.length >> 1] ?? gameShape, 0.4, 2.5);
    const width = Math.round(clamp((size.picture_width ?? (pill ? (circle ? 52 : 74) : circle ? 70 : 130)) * k, 40, 400));
    const height = !circle && size.picture_height != null
        ? Math.round(clamp(size.picture_height * k, 24, 600))
        : Math.round(width * shape);
    const gap = Math.round(clamp((size.gap ?? (circle && !pill ? 24 : 10)) * k, 0, 80));
    // A name may use the space beside its picture. Names of pills have their own room.
    const room = pill ? 1000 : width + Math.max(0, gap - 4);
    const fits = (words) => words.length ? Math.floor((room - 1) / Math.max(0.5, ...words.map(wide))) : 40;
    const largest = clamp(fits(names.flatMap((name) => name.split(/\s+/))), 8, 40);
    // On its own every name stays on one line. The few longest ones get smaller
    // letters, so that they don't make all the others small.
    const wanted = (circle ? 13 : 14) * k;
    const lines = names.filter(Boolean).map((name) => fits([name])).sort((a, b) => a - b);
    const name = Math.round(size.name != null
        ? clamp(size.name * k, 8, largest)
        : clamp(Math.min(wanted, lines[Math.floor(lines.length / 5)] ?? 40), 9, 40));
    const small = {};
    if (size.name == null && !pill)
        for (const text of names)
            if (fits([text]) < name)
                small[text] = Math.max(8, fits([text]));
    const moves = look.motion;
    const least = moves === "swing" ? Math.ceil(width * 0.07) : moves === "none" ? 0 : 6;
    const space = Math.round(Math.max(least, clamp((size.box_space ?? 10) * k, 0, 120)));
    const solid = !!n.style?.background_color?.startsWith("#");
    const side = Math.round(clamp((size.box_side ?? (solid ? 32 : 14)) * k, 6, 120));
    return { width, height, gap, name, space, side, least, largest, shape, shown: !size.hide_names, exact, small };
}
/** Height for each pixel of width, for a bundled picture or an uploaded one. */
export function shapeOf(item, media = {}) {
    const upload = item.icon?.media?.asset_id;
    const file = upload && media[upload]?.[0];
    if (upload)
        return file?.width && file?.height ? file.height / file.width : undefined;
    return typeof bundledIcon(item.icon?.key) === "object" ? gameShape : undefined;
}
/** The colored box of a section: the section itself, or a banner or window inside it. */
export function boxOf(n) {
    if (n.type_key === "popup")
        return "window";
    if (["hero", "banner_slider"].includes(n.type_key))
        return n.variant === "image_overlay" ? "cover" : "banner";
    return activeBanner(n) ? "strip" : "";
}
const boxes = {
    window: "dialog",
    banner: ".banner",
    cover: ".banner > div",
    strip: ":is(.pa-strip, .co-strip, .so-strip, .st-dock)",
};
/** What the page needs to draw a section in its chosen sizes. */
export function sizeAttributes(n, band, nav) {
    const size = sizesOf(n, band);
    const data = {};
    const css = {};
    const parts = [];
    const use = (key, name, value) => {
        parts.push(name);
        css["--sz-" + name] = value;
    };
    // A floating bar is narrower than its place, so there 100% is a choice as well.
    if (size.box_width != null && (size.box_width < 100 || n.type_key === "sticky_actions"))
        use("box_width", "width", size.box_width + "%");
    if (nav) {
        data["data-nav-box"] = [
            (nav.exact || size.box_space != null) && "space",
            (nav.exact || size.box_side != null) && "side",
        ]
            .filter(Boolean)
            .join(" ");
        if (nav.exact)
            data["data-nav-size"] = nav.shown ? "named" : "";
        Object.assign(css, {
            "--nav-width": nav.width + "px",
            "--nav-height": nav.height + "px",
            "--nav-gap": nav.gap + "px",
            "--nav-name": nav.name + "px",
            "--nav-space": nav.space + "px",
            "--nav-side": nav.side + "px",
        });
        if (size.name != null)
            parts.push("name");
    }
    else {
        if (size.all != null && size.all !== 100)
            use("all", "all", size.all / 100);
        if (size.text != null && size.text !== 100)
            use("text", "text", size.text / 100);
        if (size.icons != null && size.icons !== 100)
            use("icons", "icons", size.icons / 100);
        for (const [key, name] of [
            ["box_space", "space"],
            ["box_side", "side"],
            ["gap", "gap"],
            ["card_width", "card"],
            ["picture_height", "picture"],
        ])
            if (size[key] != null)
                use(key, name, size[key] + "px");
    }
    if (parts.length) {
        data["data-size"] = parts.join(" ");
        if (boxOf(n))
            data["data-size-box"] = boxOf(n);
    }
    return { data, style: css };
}
/* What a drawn section has, for the menu. --------------------------------- */
const number = (value) => Math.round(parseFloat(value)) || 0;
const inside = (section, selector) => [...section.querySelectorAll(selector)].filter(
// A section inside this one has its own sizes, and a closed window shows nothing.
(el) => el.closest("section") === section && !!el.getClientRects().length);
export const sizeParts = {
    gap: ":is(.collection, .kd-grid, .kd-rail-group, .cms-slides, .row:not(.rail-controls), .pa-actions, .so-actions, .st-dock, ol)",
    card: ":is(.collection, .kd-grid, .kd-rail-group, .cms-slides, ol)",
    picture: ":is(.banner > img, .tile > img, .tile .gallery-frame img, .promotion > img, .kd-promo-visual, .prize-summary > img, li > img, video, dialog > img, img.sz-picture)",
    icons: ":is(.kd-action-art, .pa-visual, .co-emblem, .so-emblem, .st-kmark, .kb-custom-icon, .faux-cta svg, .symbol)",
};
/** Lists and tables have one card below the other, as wide as the section. */
const lists = ["stacked", "compact_list", "tier_list", "list", "table", "vertical", "compact", "strip"];
/** A card is never wider than the place it stands in. */
function cardRoom(section, cards) {
    const view = cards.closest(".kd-viewport");
    return view ? section.clientWidth - 24 : innerRoom(cards);
}
/** The width inside the padding. */
const innerRoom = (el) => {
    const { paddingLeft, paddingRight } = getComputedStyle(el);
    return el.clientWidth - number(paddingLeft) - number(paddingRight);
};
/** The screen that a window opens on: the page, or the phone that the Studio draws. */
const innerWidthOf = (el) => el.offsetParent?.clientWidth || innerWidth;
/** Only what this section really has, with the size that it has now. */
export function measureSizes(section, n, band) {
    const size = sizesOf(n, band);
    const popup = n.type_key === "popup";
    const name = boxOf(n);
    const box = (name && section.querySelector(boxes[name])) || section;
    const look = getComputedStyle(box);
    const found = {};
    const add = (key, now, low = offered[key][0], high = offered[key][1]) => {
        // A control starts where the section stands, also outside of the usual range.
        now = size[key] ?? now;
        found[key] = { key, now, low: Math.min(low, now), high: Math.max(low, high, now) };
    };
    const banner = name === "banner" || name === "cover";
    const words = (banner ? box : section).innerText.trim();
    add("all", 100);
    if (words)
        add("text", 100);
    if (inside(section, sizeParts.icons).length)
        add("icons", 100);
    const pictures = inside(section, sizeParts.picture);
    const cover = name === "cover" && pictures.length > 0;
    // Words that lie on a picture always stay inside it.
    const lines = cover ? [...box.children].filter((el) => el.getClientRects().length) : [];
    const needed = lines.length
        ? (lines.at(-1).getBoundingClientRect().bottom - lines[0].getBoundingClientRect().top) / zoomOf(box) +
            2 * number(look.paddingTop)
        : 0;
    if (pictures.length)
        add("picture_height", pictures[0].offsetHeight, Math.max(40, Math.ceil(needed)));
    const holders = inside(section, sizeParts.gap).filter((el) => [...el.children].filter((child) => child.getClientRects().length).length > 1);
    if (holders.length) {
        // The real distance, whatever makes it.
        const [a, b] = [...holders[0].children]
            .filter((child) => child.getClientRects().length)
            .map((child) => child.getBoundingClientRect());
        add("gap", Math.max(0, Math.round(Math.max(b.left - a.right, b.top - a.bottom) / zoomOf(holders[0]))));
    }
    const cards = inside(section, sizeParts.card)[0];
    const first = cards?.firstElementChild;
    if (cards && first && !lists.includes(n.variant))
        // Cards with sentences keep room for whole words.
        add("card_width", first.offsetWidth, ["icon_navigation", "game_showcase", "image_gallery"].includes(n.type_key) ? 60 : 140, Math.min(800, cardRoom(section, cards)));
    const bar = section.querySelector(".st-holder") || (n.type_key === "sticky_actions" ? section : null);
    const part = (el, room) => Math.round((el.offsetWidth / Math.max(1, room)) * 100);
    add("box_width", popup ? part(box, innerWidthOf(box)) : bar ? part(bar, innerRoom(bar.parentElement)) : 100, 30, popup ? 94 : 100);
    found.box_width.low = kept.box_width.minimum;
    found.box_width.now = Math.max(found.box_width.low, found.box_width.now);
    // Words on a picture stay in its middle: the height of the picture says it all.
    if (!cover)
        add("box_space", number(look.paddingTop));
    // The words keep at least 160 pixels.
    add("box_side", number(look.paddingLeft), 0, Math.min(120, Math.floor((box.clientWidth - 160) / 2)));
    return found;
}
/** The same for a designed navigation, where every size is exact. */
export function measureNavigation(section, n, band, nav) {
    const size = sizesOf(n, band);
    const rows = section.querySelector(".kd-viewport, .kd-grid");
    // The pictures with their names, and the line around the box.
    const content = (rows ? rows.clientHeight - 2 * number(getComputedStyle(rows).paddingTop) : 0) + 2;
    if (rows && !nav.exact) {
        // A section with a color of its own is the box.
        const around = [rows, rows.closest("nav"), ...(section.dataset.moduleBackground === "solid" ? [section] : [])];
        const looks = around.map((el) => getComputedStyle(el));
        nav.space = looks.reduce((sum, look) => sum + number(look.paddingTop), 0);
        nav.side = looks.reduce((sum, look) => sum + number(look.paddingLeft), 0);
    }
    const found = {};
    const add = (key, now, low, high) => (found[key] = { key, now, low, high: Math.max(low, high) });
    const [least, most] = offered.picture_width;
    const own = size.picture_width ?? nav.width / ((size.all ?? 100) / 100);
    add("all", size.all ?? 100, Math.max(50, Math.ceil((least / own) * 100)), Math.min(200, Math.floor((most / own) * 100)));
    add("picture_width", nav.width, least, most);
    if (presentation("icon_navigation", n.content || {}).treatment !== "circle")
        add("picture_height", nav.height, ...offered.picture_height);
    add("gap", nav.gap, ...offered.gap);
    if (nav.shown)
        add("name", nav.name, offered.name[0], nav.largest);
    add("box_width", size.box_width ?? 100, ...offered.box_width);
    add("box_height", content + 2 * nav.space, content + 2 * nav.least, content + 2 * offered.box_space[1]);
    add("box_side", nav.side, 6, offered.box_side[1]);
    return { parts: found, content };
}
/** The pictures of a grid as they stand there, in sizes of their own. */
function firstSize(n, band, section) {
    const [one, two] = [...section.querySelectorAll(".kd-grid .kd-nav-stage")];
    if (n.variant !== "grid" || !one)
        return n;
    const beside = two && two.offsetTop === one.offsetTop;
    const between = beside ? two.getBoundingClientRect().left - one.getBoundingClientRect().right : 10;
    return withSizes(n, band, {
        picture_width: one.offsetWidth,
        gap: clamp(Math.round(between), ...offered.gap),
    });
}
/** Everything the menu and the handles need to know about the section on the page. */
export function readSizes(section, n, media, lang) {
    const band = section.dataset.band || "desktop";
    if (n.type_key === "icon_navigation" && section.dataset.customDesign === "true") {
        const items = n.content.items || [];
        const names = items.map((item) => item.label?.[lang] || "");
        const shapes = items.map((item) => shapeOf(item, media));
        const own = navigationSize(n, band, names, shapes, true);
        // A grid that nobody resized spreads its pictures over the whole width.
        // The menu starts with what stands there.
        const nav = own.exact ? own : { ...navigationSize(firstSize(n, band, section), band, names, shapes, true), exact: false };
        return { band, nav, ...measureNavigation(section, n, band, nav) };
    }
    return { band, parts: measureSizes(section, n, band), content: 0 };
}
/** One change of the menu. Pixels are those on the screen. */
export function writeSize(n, reading, key, value) {
    const { band, nav, parts, content } = reading;
    const part = parts[key];
    const next = part ? clamp(Math.round(value), part.low, part.high) : Math.round(value);
    if (!nav || key === "box_width")
        return withSizes(n, band, { [key]: next });
    // The first change of a grid starts with the pictures as they stand there.
    if (n.variant === "grid" && !nav.exact && !key.startsWith("box_"))
        n = withSizes(n, band, { gap: nav.gap, picture_width: nav.width });
    if (key === "all")
        return withSizes(n, band, { all: next });
    const k = (sizesOf(n, band).all ?? 100) / 100;
    const before = (size) => Math.round((size / k) * 100) / 100;
    if (key === "box_height")
        return withSizes(n, band, { box_space: before((next - content) / 2) });
    return withSizes(n, band, { [key]: before(next) });
}
