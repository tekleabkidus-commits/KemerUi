// Pages and single sections inside a website with a light and a dark mode, by
// script and as a plain frame. The brand has a light background and a widest
// size of 1248 pixels. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";
import { frameCode, frameHeight, sides, widths } from "../resources/js/studio/frame-code.ts";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const catalog = read("contracts/module_catalogue.json").modules;
const site = "https://site.invalid",
    cms = "https://cms.invalid";
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const navy = "#1b2a49";

const module = (number, change = {}) => {
    const m = catalog[number - 1];
    const n = read("contracts/examples/modules/" + m.id + "_" + m.type_key + ".json");
    return {
        ...n,
        ...change,
        content: { ...n.content, ...change.content },
        style: { ...n.style, ...change.style },
    };
};
const words = (en) => ({ en });
const games = ["Minesweeper", "Zeppelin", "Keno Express", "Chicken Road", "Aviator", "Ninja Crash"];
const nav = module(3, { style: { background_color: "#142a3e" } });
nav.content.items = games.map((name, i) => ({
    ...structuredClone(nav.content.items[0]),
    id: "game_" + i,
    label: words(name),
}));
const promo = module(4, { variant: "cards_grid", style: { background_color: "transparent" } });
promo.content.heading = words("Promotions");
promo.content.items = ["10% Cashback", "2 Million Birr Daily Gifts", "2 Goals Ahead"].map(
    (title, i) => ({
        ...structuredClone(promo.content.items[0]),
        id: "promo_" + i,
        title: words(title),
    }),
);
const balance = module(7, { style: { background_color: "transparent" } });
balance.content.heading = words("Your balance. Your control.");
const faq = module(9, { style: { background_color: "#142a3e" } });
const nodes = [nav, promo, balance, faq];
const all = catalog.flatMap((family, index) =>
    family.variants.map(({ key }) => {
        const n = module(index + 1, { variant: key });
        n.id += "_" + key;
        if (n.type_key === "sticky_actions") n.content.mobile_only = false;
        if (n.type_key === "countdown") n.content.ends_at = "2099-01-01T00:00:00Z";
        return n;
    }),
);
const clearAll = all.map((n) => ({
    ...n,
    style: { ...n.style, background_color: "transparent" },
}));
const kept = { brand_frame: true };
const pages = {
    page: { nodes, settings: {} },
    pagekept: { nodes, settings: { theme_overrides: kept } },
    // Choices of the page itself always stay.
    chosen: {
        nodes,
        settings: {
            max_width: 900,
            theme_overrides: { background_color: "#204030", text_color: "#ffe066" },
        },
    },
    every: { nodes: all, settings: {} },
    everyclear: { nodes: clearAll, settings: {} },
    // Shared sections, embedded without a page around them.
    section: { ...promo, style: {} },
    sectionkept: { ...promo, style: kept },
    questions: faq,
};
// Sections with many cards, in a grid, in a sliding row and in a slideshow.
const many = (number, variant, count, content = {}) => {
    const n = module(number, { variant, content });
    n.id += "_" + variant + (content.design_preset || "");
    n.content.items = Array.from({ length: count }, (_, i) => ({
        ...structuredClone(n.content.items[0]),
        id: "card_" + i,
        ...(n.content.items[0].title ? { title: words("Card " + i) } : { label: words("Card " + i) }),
    }));
    return n;
};
const cards = (counts) => [
    many(3, "grid", 24, counts),
    many(3, "grid", 24, { ...counts, design_preset: "soft_pulse" }),
    many(4, "cards_grid", 12, counts),
    many(4, "cards_grid", 12, { ...counts, design_preset: "neon" }),
    many(6, "art_grid", 24, counts),
    many(11, "grid", 12, counts),
];
pages.cards = { nodes: cards({}), settings: {} };
// Counts that an older section still holds have no effect.
pages.oldcards = { nodes: cards({ desktop_columns: 2, mobile_columns: 2 }), settings: {} };
pages.rows = {
    nodes: [
        many(4, "cards_carousel", 6, { autoplay: false }),
        many(4, "cards_carousel", 6, { autoplay: false, design_preset: "neon" }),
        many(3, "rail", 24, { autoplay: false, design_preset: "soft_pulse" }),
        many(6, "horizontal_rail", 24),
    ],
    settings: {},
};
const document_ = (id) => {
    const snapshot = {
        public_id: id,
        release: "release_1",
        origins: [site],
        settings: {
            theme: {
                colors: { background: "#f7f9fe", text: "#17243c" },
                max_content_width_px: 1248,
            },
        },
        document: { default_locale: "en", locales: ["en"], ...pages[id] },
    };
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        [entry, ...entry.imports.map((i) => manifest[i])]
            .flatMap((v) => v.css || [])
            .map((file) => `<link rel="stylesheet" href="/build/${file}">`)
            .join("") +
        `</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${entry.file}"></script></body></html>`
    );
};
const script = (id, kind = "page") =>
    `<script async src="${cms}/embed/v1/loader.js?${kind}=${id}"></script>`;
const plain = (id, kind) => frameCode(`${cms}/embed/${kind}/${id}`, { name: id }, [
    { width: 360, height: 900 },
    { width: 1920, height: 900 },
]);
const host = (id, { css = "", mode = "", holder = script(id) } = {}) =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:${navy};color:#fff;font:600 16px system-ui}body.day{background:#f3f4f6;color:#111}
.top{background:#07853f;color:#ffe45c;padding:20px}.strip{background:#ffe45c;height:40px}
.foot{background:#ffe45c;height:120px}${css}
</style></head><body class="${mode}"><div class="top">KEMER</div><div class="strip"></div><div class="wrap"><div class="container">${holder}</div></div><div class="foot"></div></body></html>`;

const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const page = await browser.newPage({
        viewport: { width: 1870, height: 1000 },
        reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let html;
    const serve = (route) => {
        const url = new URL(route.request().url());
        if (url.origin === site) return route.fulfill({ contentType: "text/html", body: html });
        if (url.origin !== cms) return route.abort();
        const [, kind, id] = url.pathname.match(/^\/embed\/(pages|modules)\/(\w+)$/) || [];
        if (id && (kind === "modules") !== (pages[id].kind === "module"))
            return route.fulfill({ status: 404, body: "" });
        if (id) return route.fulfill({ contentType: "text/html", body: document_(id) });
        if (/^\/(build\/assets|design-presets)\//.test(url.pathname) || url.pathname === "/embed/v1/loader.js")
            return route.fulfill({
                path: "public" + url.pathname,
                headers: { "access-control-allow-origin": "*" },
            });
        return route.abort();
    };
    await page.route("**/*", serve);
    const frame = page.frameLocator("iframe");
    const open = async (id, options) => {
        html = host(id, options);
        await page.goto(site);
        await frame.locator(".cms > section").first().waitFor();
        await page.waitForFunction(() => document.querySelector("iframe").style.height !== "400px");
        await page.waitForTimeout(300);
    };
    // Left and right edge of the page inside its frame.
    const place = async () => {
        const box = await frame.locator(".cms").boundingBox();
        assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            page.viewportSize().width,
            "the website never scrolls sideways",
        );
        return [Math.round(box.x), Math.round(box.x + box.width)];
    };
    const ink = (selector = ".cms") =>
        frame.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
    const picture = async (name) => {
        if (output) await page.screenshot({ path: `${output}/embed-${name}.png`, fullPage: true });
    };
    // The color of the website or the page, half way down the left edge of the
    // Promotions heading, where no section paints anything.
    const pixel = async () => {
        const box = await frame.locator(".promotion_collection").boundingBox();
        await page.evaluate((y) => window.scrollTo(0, y), box.y + (await page.evaluate(() => scrollY)) - 100);
        const now = await frame.locator(".promotion_collection").boundingBox();
        const { data } = await sharp(
            await page.screenshot({ clip: { x: now.x + 3, y: now.y + 3, width: 1, height: 1 } }),
        )
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        await page.evaluate(() => window.scrollTo(0, 0));
        return [...data].slice(0, 3);
    };

    const websites = { dark: [27, 42, 73], light: [243, 244, 246] };
    const white = "rgb(255, 255, 255)",
        brandInk = "rgb(23, 36, 60)",
        middle = "rgb(116, 128, 154)";
    const readable = (tone) =>
        frame.locator(".cms").evaluate((root, website) => {
            const light = (color) => {
                const [r, g, b] = color
                    .match(/[\d.]+/g)
                    .map(Number)
                    .map((n) => (n / 255 <= 0.04045 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const found = [];
            let lowest = 21,
                measured = 0;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const el = walker.currentNode.parentElement;
                if (!walker.currentNode.data.trim() || !el.getClientRects().length) continue;
                let back;
                for (let p = el; p && !back; p = p.parentElement) {
                    const css = getComputedStyle(p);
                    back =
                        css.backgroundImage !== "none" ||
                        css.position === "absolute" ||
                        css.backgroundColor !== "rgba(0, 0, 0, 0)";
                }
                // Only text that lies on the website itself.
                if (back) continue;
                measured++;
                const [a, b] = [light(getComputedStyle(el).color), light(website)];
                const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
                lowest = Math.min(lowest, contrast);
                if (contrast < 3)
                    found.push(
                        `${el.closest("section")?.id} ${el.tagName}.${el.className}: ${contrast.toFixed(1)}`,
                    );
            }
            return { measured, lowest, found: [...new Set(found)] };
        }, `rgb(${websites[tone].join(", ")})`);

    // The normal look, already for what is published and pasted: the whole
    // width, no background, and text that is readable on both modes.
    for (const [width, device] of [
        [1870, "desktop"],
        [390, "phone"],
    ]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const [mode, tone] of [
            ["", "dark"],
            ["day", "light"],
        ])
            for (const kind of ["page", "section"]) {
                const folder = kind === "page" ? "pages" : "modules";
                for (const [way, holder] of [
                    ["script", script(kind, kind)],
                    ["frame", plain(kind, folder)],
                    // As pasted before this version, without a color scheme.
                    ["older-frame", plain(kind, folder).replace("color-scheme:light", "")],
                ]) {
                    const label = [kind, way, tone, device].join("-");
                    await open(kind, { mode, holder });
                    assert.deepEqual(await place(), [0, width], label);
                    assert.deepEqual(await pixel(), websites[tone], label);
                    const expected =
                        way !== "script" ? middle : tone === "dark" ? white : brandInk;
                    assert.equal(await ink(), expected, label);
                    const text = await readable(tone);
                    assert.deepEqual(text.found, [], label);
                    if (way !== "older-frame") await picture(label);
                }
                // What it looked like before, still there as a choice.
                await open(kind, { mode, holder: script(kind + "kept", kind) });
                const side = Math.max(0, (width - 1248) / 2);
                assert.deepEqual(await place(), [side, width - side]);
                assert.deepEqual(await pixel(), [247, 249, 254]);
                assert.equal(await ink(), brandInk);
                await picture([kind, "before", tone, device].join("-"));
            }
    }

    await page.setViewportSize({ width: 1870, height: 1000 });
    // The website's own light and dark switch.
    await open("page");
    for (const [day, color] of [
        [true, brandInk],
        [false, white],
    ]) {
        await page.evaluate((day) => document.body.classList.toggle("day", day), day);
        await page.waitForTimeout(500);
        assert.equal(await ink(), color);
    }
    // A website that declares a dark color scheme, and one with space at its sides.
    const scheme = { css: ":root{color-scheme:dark}" };
    await open("page", scheme);
    assert.deepEqual(await pixel(), websites.dark);
    await open("section", { ...scheme, holder: plain("section", "modules") });
    assert.deepEqual(await pixel(), websites.dark);
    await open("page", { css: ".container{padding:0 24px;max-width:1920px;margin:auto}" });
    assert.deepEqual(await place(), [24, 1846]);

    // A background, a widest size and a text color of the page itself stay.
    await open("chosen");
    assert.deepEqual(await place(), [485, 1385]);
    assert.deepEqual(await pixel(), [32, 64, 48]);
    assert.equal(await ink(), "rgb(255, 224, 102)");

    // Every section layout stays readable on both modes.
    for (const id of ["every", "everyclear"])
        for (const [way, holder] of [
            ["script", script(id)],
            ["frame", plain(id, "pages")],
        ])
            for (const [mode, tone] of [
                ["", "dark"],
                ["day", "light"],
            ]) {
                await open(id, { mode, holder });
                const text = await readable(tone);
                console.log(id, way, tone, text.measured, "texts, lowest", text.lowest.toFixed(2));
                assert.ok(text.measured > 50, id);
                assert.deepEqual(text.found, [], [id, way, tone].join(" "));
            }

    // The space decides how many cards stand beside each other.
    const rows = () =>
        frame.locator(".cms").evaluate((root) =>
            [...root.querySelectorAll(".collection, .kd-grid")].map((grid) => {
                const css = getComputedStyle(grid);
                const tracks = css.gridTemplateColumns.split(" ").map(parseFloat).filter(Boolean);
                return {
                    kind: grid.closest("section").id,
                    count: tracks.length,
                    card: tracks[0],
                    // The narrowest card of this kind, as the browser computes it.
                    least: (() => {
                        const probe = document.createElement("i");
                        probe.style.cssText = "display:block;grid-column:1;width:var(--card-min)";
                        grid.parentElement.append(probe);
                        const width = probe.getBoundingClientRect().width;
                        probe.remove();
                        return width;
                    })(),
                    gap: parseFloat(css.columnGap),
                    width: grid.clientWidth,
                    cut: [...grid.querySelectorAll("a, button, .tile")].filter(
                        (el) => el.scrollWidth > el.clientWidth + 1,
                    ).length,
                };
            }),
        );
    for (const width of [320, 360, 390, 430, 600, 768, 1024, 1440, 1870]) {
        await page.setViewportSize({ width, height: 1000 });
        await open("oldcards");
        const older = (await rows()).map((row) => row.count);
        await open("cards");
        const now = await rows();
        assert.deepEqual(await place(), [0, width]);
        console.log(width, now.map((row) => `${row.count} of ${Math.round(row.card)}`).join(", "));
        assert.deepEqual(now.map((row) => row.count), older, "saved counts at " + width);
        for (const row of now) {
            const label = width + " " + JSON.stringify(row);
            assert.equal(row.cut, 0, label);
            assert.ok(row.count === 1 || row.card >= row.least - 1, label);
            // One more would not have fitted.
            assert.ok((row.count + 1) * row.least + row.count * row.gap > row.width - 1, label);
        }
        if ([390, 1870].includes(width)) await picture("cards-" + width);

        // Rows still slide, by themselves and not with the page around them.
        await open("rows");
        const slides = await frame.locator(".cms-slides, .cms-carousel > [role=group]").first();
        const shown = await slides.locator(".promotion").count();
        assert.equal(shown, Math.min(6, Math.max(1, Math.floor((width - 36 + 14) / 294))), "slides " + width);
        if (shown < 6) {
            const first = await slides.innerText();
            await frame.locator(".cms-carousel").focus();
            await page.keyboard.press("ArrowRight");
            assert.notEqual(
                await frame.locator(".cms-carousel > [role=group]").innerText(),
                first,
                "the slideshow moves on",
            );
        }
        for (const selector of [".promotion_collection .kd-viewport", ".icon_navigation .kd-viewport", ".game_showcase .collection"]) {
            const row = frame.locator(selector).first();
            const moved = await row.evaluate((el) => {
                if (el.scrollWidth <= el.clientWidth + 1) return true;
                el.scrollTo({ left: 120, behavior: "instant" });
                return el.scrollLeft > 60;
            });
            assert.ok(moved, selector + " slides at " + width);
        }
        if (width === 390) await picture("rows-390");
    }

    // Blocks of website builders that take the width of their content, where a
    // percentage alone gives a frame of 300 pixels, and no bar at its side.
    const heights = async (id, kind) => {
        const samples = [];
        const alone = await browser.newPage();
        await alone.route("**/*", (route) => serve(route));
        for (const width of [...new Set(widths)]) {
            await alone.setViewportSize({ width, height: 900 });
            if (!samples.length) {
                await alone.goto(`${cms}/embed/${kind}/${id}`);
                await alone.locator(".cms > section").first().waitFor();
            }
            const at = [];
            for (const inner of [width, width - sides]) {
                await alone.setViewportSize({ width: inner, height: 900 });
                await alone.waitForTimeout(80);
                at.push(await alone.locator(".cms").evaluate((el) => el.getBoundingClientRect().height));
            }
            samples.push({ width, height: Math.max(...at) });
        }
        await alone.close();
        return samples;
    };
    for (const [id, kind] of [
        ["page", "pages"],
        ["cards", "pages"],
        ["section", "modules"],
    ]) {
        const code = frameCode(`${cms}/embed/${kind}/${id}`, { name: id }, await heights(id, kind));
        for (const [block, css] of Object.entries({
            plain: "",
            column: ".wrap{display:flex;flex-direction:column;align-items:flex-start}",
            centered: ".wrap{display:flex;justify-content:center}",
            inline: ".container{display:inline-block}",
            table: ".container{display:table}",
            fit: ".container{width:fit-content}",
        })) {
            for (const width of block === "plain" ? [320, 360, 375, 390, 412, 430, 600, 768, 1024, 1366, 1870] : [360, 430, 1870]) {
                await page.setViewportSize({ width, height: 1000 });
                html = host(id, { css, holder: code });
                await page.goto(site);
                await frame.locator(".cms > section").first().waitFor();
                await page.waitForTimeout(250);
                const label = [id, block, width].join(" ");
                assert.deepEqual(await place(), [0, width], label);
                const inside = await frame.locator(".cms").evaluate((el) => ({
                    hidden: document.documentElement.scrollHeight - innerHeight,
                    bar: innerWidth - document.documentElement.clientWidth,
                    spare: Math.round(innerHeight - el.getBoundingClientRect().height),
                }));
                if (block === "plain") console.log(label, JSON.stringify(inside));
                assert.ok(inside.hidden <= 0, label + " cuts off " + inside.hidden);
                assert.equal(inside.bar, 0, label);
            }
        }
        if (id === "page") {
            await page.setViewportSize({ width: 390, height: 1000 });
            await page.goto(site);
            await frame.locator(".cms > section").first().waitFor();
            await page.waitForTimeout(250);
            await picture("page-frame-390");
        }
    }
    // A frame that was pasted earlier with too little height: no bar, and
    // everything can still be reached.
    await page.setViewportSize({ width: 390, height: 1000 });
    html = host("page", { holder: `<iframe src="${cms}/embed/pages/page" width="100%" height="800" style="border:0"></iframe>` });
    await page.goto(site);
    await frame.locator(".cms > section").first().waitFor();
    assert.deepEqual(
        await frame.locator(".cms").evaluate(() => {
            const root = document.documentElement;
            window.scrollTo(0, 99999);
            return [innerWidth - root.clientWidth, Math.round(scrollY + innerHeight) >= root.scrollHeight - 1, scrollY > 0];
        }),
        [0, true, true],
    );

    // The height of a plain frame: one number, or a formula of the window width.
    for (const [height, simple] of [
        [() => 208, true],
        [(width) => (width < 768 ? 620 - width / 4 : 300), false],
        [(width) => (width * 9) / 16, false],
    ]) {
        const samples = widths.map((width) => ({
            width,
            height: height(width),
        }));
        assert.equal(!frameHeight(samples).formula, simple);
        html = `<!doctype html><meta name="viewport" content="width=device-width">${frameCode(cms + "/embed/pages/page", { name: "Games" }, samples)}`;
        await page.goto(site);
        for (const width of [360, 390, 700, 767, 768, 769, 1000, 1500, 1920]) {
            await page.setViewportSize({ width, height: 900 });
            const real = await page.evaluate(() => document.querySelector("iframe").offsetHeight);
            const spare = real - height(width);
            assert.ok(spare >= 0 && spare <= 12, `${width}: ${real} for ${height(width)}`);
        }
    }
    await page.setViewportSize({ width: 1870, height: 1000 });

    // A page and shared sections on one website, each from its own line. The
    // older form with an element keeps working, and an editor that dropped
    // that element does not stop the others.
    const older = `<div data-modular-cms data-module-id="questions"></div><script async src="${cms}/embed/v1/loader.js"></script>`;
    const dropped = `<script async src="${cms}/embed/v1/loader.js"></script>`;
    for (const [label, holder, expected] of [
        ["page and section", script("page") + script("questions", "section"), [".icon_navigation", ".faq"]],
        ["section and page", script("questions", "section") + script("page"), [".faq", ".icon_navigation"]],
        ["section alone", script("questions", "section"), [".faq"]],
        ["element", older, [".faq"]],
        ["dropped element", dropped + script("questions", "section") + script("page"), [".faq", ".icon_navigation"]],
    ]) {
        html = host("page", { holder });
        await page.goto(site);
        await page.waitForFunction(
            (count) =>
                [...document.querySelectorAll("iframe")].filter((f) => f.style.height !== "400px")
                    .length === count,
            expected.length,
        );
        assert.equal(await page.locator("iframe").count(), expected.length, label);
        for (const [i, selector] of expected.entries())
            await page.locator("iframe").nth(i).contentFrame().locator(".cms > " + selector).waitFor();
        await picture(label.replaceAll(" ", "-"));
    }
    // A website builder that inserts blocks without running their scripts, and
    // changes pages without loading again: one script for the whole website.
    html = host("page", { holder: "" }).replace("</body>", dropped + "</body>");
    await page.goto(site);
    for (const [kind, id, selector] of [
        ["module", "questions", ".faq"],
        ["page", "page", ".icon_navigation"],
        ["module", "section", ".promotion_collection"],
    ]) {
        await page.evaluate(
            ([kind, id]) => {
                history.pushState({}, "", "/" + id);
                document.querySelector(".container").innerHTML =
                    `<div data-modular-cms data-${kind}-id="${id}"></div><script>window.ran = true</script>`;
            },
            [kind, id],
        );
        await frame.locator(".cms > " + selector).waitFor();
        await page.waitForFunction(() => document.querySelector("iframe").style.height !== "400px");
        assert.equal(await page.locator("iframe").count(), 1);
    }
    assert.equal(await page.evaluate(() => window.ran), undefined);

    // Leaving removes every trace of the measuring.
    await page.evaluate(
        (cms) => window[Symbol.for("modular-cms:" + cms)].destroy(),
        cms,
    );
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Embedded pages and sections fill the website and stay readable PASS");
} finally {
    await browser.close();
}
