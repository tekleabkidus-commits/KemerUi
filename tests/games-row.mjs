// The row of games on another website: it slides by itself in steps or as a
// flow, on phones and computers, and its box can be made smaller. Needs only
// the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { frameCode, sides, widths } from "../resources/js/studio/frame-code.ts";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const example = read("contracts/examples/modules/M03_icon_navigation.json");
// A row holds 24 cards at most.
const icons = Object.entries(read("contracts/bundled_icons.json"))
    .filter(([key]) => key.startsWith("game_"))
    .slice(0, 24);
const site = "https://site.invalid",
    cms = "https://cms.invalid",
    game = "https://game.invalid";
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });

const row = (content = {}, { variant = "rail", style = {} } = {}) => ({
    ...example,
    variant,
    style,
    actions: icons.map(([key]) => ({
        id: key,
        type: "open_url",
        target: "new_tab",
        label: { en: key },
        payload: { url: `${game}/${key}` },
    })),
    content: {
        ...example.content,
        items: icons.map(([key, icon], i) => ({
            id: key,
            // Two words fit below every picture, so all cards are equally wide.
            label: { en: icon.name.split(" ").slice(0, 2).join(" ") },
            icon: { source: "bundled", key },
            action: key,
            highlight: i === 1,
        })),
        design_preset: "gentle_swing",
        animation_style: "swing",
        image_treatment: "full_image",
        ...content,
    },
});
let current;
const page_ = () => {
    const snapshot = {
        public_id: "row",
        release: "release_1",
        origins: [site],
        settings: { theme: { colors: { background: "#f7f9fe", text: "#17243c" } } },
        document: { default_locale: "en", locales: ["en"], ...current },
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
const script = `<script async src="${cms}/embed/v1/loader.js?section=row"></script>`;
let holder = script;
const host = () =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:#f3f4f6;color:#111;font:600 16px system-ui}.top{background:#07853f;color:#ffe45c;padding:20px}.foot{height:900px}
</style></head><body><div class="top">WEBSITE</div>${holder}<div class="foot">Below</div></body></html>`;

const launch = (...args) =>
    chromium.launch({
        executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
        // The same sharpness for the screen and the phone. Where they differ, Chrome
        // draws a frame of another website too narrow in its view of a phone.
        args: ["--force-device-scale-factor=2", ...args],
    });
const browsers = {
    phone: await launch(),
    // A frame in its own process never hears that the mouse of a test has left.
    // It does hear a real mouse.
    computer: await launch(
        "--disable-features=IsolateOrigins,site-per-process",
        "--disable-site-isolation-trials",
    ),
};
const errors = [];
const visitor = async (device, options) => {
    const context = await browsers[device].newContext(options);
    await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin === site) return route.fulfill({ contentType: "text/html", body: host() });
        if (url.origin === game) return route.fulfill({ contentType: "text/html", body: "Game" });
        if (url.origin !== cms) return route.abort();
        if (url.pathname === "/embed/modules/row")
            return route.fulfill({ contentType: "text/html", body: page_() });
        if (/^\/(build\/assets|design-presets|embed\/v1)\//.test(url.pathname))
            return route.fulfill({
                path: "public" + url.pathname,
                headers: { "access-control-allow-origin": "*" },
            });
        return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    return page;
};
const frame = (page) => page.frameLocator("iframe");
const rail = (page) => frame(page).locator(".kd-viewport");
const open = async (page, document_, way = script) => {
    current = document_;
    holder = way;
    await page.goto(site);
    await frame(page).locator(".icon_navigation").waitFor();
    await page.waitForTimeout(400);
    const { width } = await page.locator("iframe").boundingBox();
    assert.equal(await frame(page).locator("html").evaluate(() => innerWidth), width);
};
const left = (page) => rail(page).evaluate((el) => el.scrollLeft);
// Where the cards are, in every drawn picture, for some time.
const watch = (page, ms) =>
    rail(page).evaluate(
        (el, ms) =>
            new Promise((done) => {
                const all = [];
                const start = performance.now();
                const look = (now) => {
                    const box = el.getBoundingClientRect();
                    const middle = box.left + box.width / 2;
                    let best;
                    el.querySelectorAll(".kd-rail-item").forEach((card) => {
                        const at = card.getBoundingClientRect();
                        const x = at.left + at.width / 2 - middle;
                        if (!best || Math.abs(x) < Math.abs(best.x))
                            best = { id: card.dataset.cardId, x };
                    });
                    // Empty space may never come into view.
                    const cards = [...el.querySelectorAll(".kd-rail-item")].map((card) =>
                        card.getBoundingClientRect(),
                    );
                    all.push({
                        time: now - start,
                        ...best,
                        full:
                            Math.min(...cards.map((c) => c.left)) <= box.left + 20 &&
                            Math.max(...cards.map((c) => c.right)) >= box.right - 20,
                    });
                    if (now - start < ms) requestAnimationFrame(look);
                    else done(all);
                };
                requestAnimationFrame(look);
            }),
        ms,
    );
const pitch = 140;
// The distance between two pictures, also across the end of the row.
const travel = (samples) => {
    const index = (id) => icons.findIndex(([key]) => key === id);
    let total = 0,
        largest = 0;
    for (let i = 1; i < samples.length; i++) {
        let cards = index(samples[i].id) - index(samples[i - 1].id);
        if (cards < -icons.length / 2) cards += icons.length;
        if (cards > icons.length / 2) cards -= icons.length;
        const step = cards * pitch + samples[i - 1].x - samples[i].x;
        total += step;
        largest = Math.max(largest, Math.abs(step) - (samples[i].time - samples[i - 1].time) * 0.4);
    }
    return { total, largest };
};

try {
    for (const [device, options] of [
        [
            "phone",
            {
                viewport: { width: 390, height: 800 },
                deviceScaleFactor: 2,
                hasTouch: true,
                isMobile: true,
            },
        ],
        ["computer", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }],
    ]) {
        const page = await visitor(device, options);
        const phone = device === "phone";
        const devtools = await page.context().newCDPSession(page);
        const middle = async () => {
            const box = await rail(page).boundingBox();
            return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + 55) };
        };
        const swipe = async (distance) => {
            const { x, y } = await middle();
            const touch = (type, at) =>
                devtools.send("Input.dispatchTouchEvent", {
                    type,
                    touchPoints: at === undefined ? [] : [{ x: at, y }],
                });
            const from = x - distance / 2;
            await touch("touchStart", from);
            for (let i = 1; i <= 12; i++) {
                await touch("touchMove", from + (distance * i) / 12);
                await page.waitForTimeout(16);
            }
            await touch("touchEnd");
        };

        // Steps, now as fast as one card a second.
        await open(page, row({ autoplay: true, interval_ms: 1000 }));
        assert.equal(await frame(page).locator("[data-rail-copy]").count(), 0);
        const steps = await watch(page, 4300);
        const walked = travel(steps).total / pitch;
        assert.ok(walked > 2.9 && walked < 5.1, device + " steps " + walked);
        const still = steps.filter((s, i) => i && Math.abs(s.x - steps[i - 1].x) < 0.01).length;
        assert.ok(still > steps.length * 0.2, device + " rests between steps");

        // A flow: the same speed all the time and without an end.
        for (const seconds of [1, 5]) {
            await open(page, row({ autoplay: true, slide_mode: "flow", interval_ms: seconds * 1000 }));
            assert.equal(await frame(page).locator("[data-rail-copy]").count(), 2);
            await page.waitForTimeout(1500);
            const flow = await watch(page, 3000);
            const { total, largest } = travel(flow);
            const time = (flow.at(-1).time - flow[0].time) / 1000;
            console.log(device, seconds, "s a card:", (total / time).toFixed(1), "px a second");
            assert.ok(Math.abs(total / time - pitch / seconds) < (pitch / seconds) * 0.12, "speed");
            assert.ok(largest < 3, "no jump, " + largest);
        }
        // Over the end of the row the next picture looks the same.
        await open(page, row({ autoplay: true, slide_mode: "flow", interval_ms: 1000 }));
        await page.waitForTimeout(500);
        const lap = icons.length * pitch;
        await rail(page).evaluate((el, to) => (el.scrollLeft = to), lap * 2 - 100);
        await page.waitForTimeout(600);
        const seam = await watch(page, 3000);
        assert.ok(travel(seam).total > 300, "passes the end");
        assert.ok(travel(seam).largest < 3, "no jump at the end");
        assert.ok(seam.every((s) => s.full), "no empty space");
        const now = await left(page);
        assert.ok(now >= lap && now < lap + 1000, "goes round, " + now);

        // Also when the website scrolls up and down, and only while in view.
        await page.mouse.move(2, 2);
        await page.evaluate(() => window.scrollTo(0, 700));
        await page.waitForTimeout(400);
        const hidden = await left(page);
        await page.waitForTimeout(500);
        assert.equal(await left(page), hidden, "rests out of view");
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(700);
        assert.notEqual(await left(page), hidden, "goes on in view");

        if (phone) {
            // A finger moves it both ways, it waits, and then flows on.
            await open(page, row({ autoplay: false }));
            await swipe(-200);
            const plain = await left(page);
            assert.ok(plain > 100, "swiping without auto slide " + plain);
            for (const distance of [200, -200]) {
                await open(page, row({ autoplay: true, slide_mode: "flow", interval_ms: 5000 }));
                const before = await left(page);
                await swipe(distance);
                const after = await left(page);
                assert.ok((before - after) / distance > 0.5, `swipe ${distance}: ${before} ${after}`);
                await page.waitForTimeout(1200);
                const rest = await left(page);
                await page.waitForTimeout(300);
                assert.ok(Math.abs((await left(page)) - rest) < 1, "waits after a swipe");
                await page.waitForTimeout(2600);
                assert.ok((await left(page)) > rest + 10, "flows on after a swipe");
            }
        } else {
            // The mouse holds it, and it goes on when the mouse leaves.
            const at = await middle();
            await page.mouse.move(at.x, at.y);
            await page.waitForTimeout(200);
            const held = await left(page);
            await page.waitForTimeout(500);
            assert.equal(await left(page), held, "rests under the mouse");
            await page.mouse.down();
            await page.mouse.move(at.x + 250, at.y, { steps: 10 });
            await page.mouse.up();
            assert.ok(Math.abs(held - (await left(page)) - 250) < 3, "dragging");
            assert.equal(page.context().pages().length, 1, "a drag opens nothing");
            await page.mouse.move(2, 2);
            await page.waitForTimeout(900);
            assert.ok((await left(page)) > held - 240, "goes on after dragging");
        }

        // A press opens the game under the finger, on every set of the cards,
        // also on one that is only partly in view, and the row goes on.
        for (const [mode, place] of [
            ["flow", 0],
            ["flow", lap * 2 - 200],
            ["step", 0],
        ]) {
            await open(page, row({ autoplay: true, slide_mode: mode, interval_ms: 5000 }));
            if (place) await rail(page).evaluate((el, to) => (el.scrollLeft = to), place);
            const box = await rail(page).boundingBox();
            for (const x of [box.x + 25, box.x + box.width / 2, box.x + box.width - 30]) {
                const spot = { x: Math.round(x), y: Math.round(box.y + 60) };
                if (!phone) await page.mouse.move(spot.x, spot.y);
                const card = await rail(page).evaluate((el, x) => {
                    const card = document
                        .elementsFromPoint(x, el.getBoundingClientRect().top + 60)
                        .find((found) => found.matches("a"));
                    return card?.href;
                }, spot.x);
                if (!card) continue;
                // The press is noted in place of leaving: links open in the same tab.
                await rail(page).evaluate(() => {
                    window.pressed = null;
                    window.addEventListener(
                        "click",
                        (event) => {
                            const link = event.target.closest("a");
                            window.pressed = [!event.defaultPrevented && link?.href, link?.target];
                            event.preventDefault();
                        },
                        { once: true },
                    );
                });
                if (phone) await page.touchscreen.tap(spot.x, spot.y);
                else await page.mouse.click(spot.x, spot.y);
                await page.waitForTimeout(300);
                assert.deepEqual(
                    await rail(page).evaluate(() => window.pressed),
                    [card, "_top"],
                    [device, mode, place, x].join(" "),
                );
            }
            await page.bringToFront();
            await page.mouse.move(2, 2);
            await page.waitForTimeout(2500);
            const start = await left(page);
            await page.waitForTimeout(mode === "flow" ? 1500 : 7000);
            assert.ok((await left(page)) > start + 20, device + " " + mode + " goes on after a press");
        }

        // The keyboard finds every game once and stops the movement.
        await open(page, row({ autoplay: true, slide_mode: "flow", interval_ms: 2000 }));
        assert.equal(await frame(page).locator('.kd-navigation a:not([tabindex="-1"])').count(), icons.length);
        assert.equal(await frame(page).locator('[role="listitem"]').count(), icons.length);
        await page.keyboard.press("Tab");
        await page.keyboard.press("Tab");
        await page.waitForTimeout(200);
        const focused = await left(page);
        await page.waitForTimeout(600);
        assert.equal(await left(page), focused, "rests for the keyboard");
        await rail(page).press("ArrowRight");
        await page.waitForTimeout(700);
        const pressed = await left(page);
        // Counted within one round of the row.
        const further = (pressed - focused + 2 * lap) % lap;
        assert.ok(further > 0 && further <= pitch + 2, "one card by key, " + further);
        await rail(page).press("ArrowLeft");
        await rail(page).press("ArrowLeft");
        await page.waitForTimeout(700);

        // No movement for people who ask their device for less of it.
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, row({ autoplay: true, slide_mode: "flow", interval_ms: 1000 }));
        await page.waitForTimeout(1500);
        assert.equal(await left(page), 0);
        assert.equal(await frame(page).locator("[data-rail-copy]").count(), 0);

        // The size of the box.
        const box = async (document_) => {
            await open(page, document_);
            return frame(page).locator(".icon_navigation").evaluate((section) => {
                const solid = section.dataset.moduleBackground === "solid";
                const box = (solid ? section : section.querySelector("nav")).getBoundingClientRect();
                const parts = [...section.querySelectorAll(".kd-nav-stage, .kd-nav-label, .kd-nav-highlight")]
                    .map((el) => el.getBoundingClientRect())
                    .filter((r) => r.right > box.left && r.left < box.right);
                const viewport = section.querySelector(".kd-viewport");
                return {
                    width: box.width,
                    side: [box.left, innerWidth - box.right],
                    height: box.height,
                    above: Math.min(...parts.map((r) => r.top)) - box.top,
                    below: box.bottom - Math.max(...parts.map((r) => r.bottom)),
                    section: section.getBoundingClientRect().width,
                    cut: viewport ? viewport.scrollHeight - viewport.clientHeight : 0,
                };
            });
        };
        const picture = async (name) => {
            if (!output) return;
            const at = await page.locator("iframe").boundingBox();
            await page.screenshot({
                path: `${output}/games-${device}-${name}.png`,
                clip: { x: 0, y: 0, width: options.viewport.width, height: Math.min(480, at.y + at.height + 30) },
            });
        };
        // On its own the row is compact in both shapes: the games stand close
        // together, the box ends below the names, and there is no star. Every picture fills its
        // place up to the edge.
        for (const [shape, apart, tall] of [["full_image", pitch, 138], ["circle", 94, 116]]) {
            const full = row({ image_treatment: shape });
            icons.forEach(([, icon], i) => (full.content.items[i].label.en = icon.name));
            const size = await box(full);
            await picture("box-" + shape);
            const look = await frame(page).locator(".icon_navigation").evaluate((section) => {
                const cards = [...section.querySelectorAll(".kd-rail-item")];
                const [a, b] = cards.map((el) => el.getBoundingClientRect());
                return {
                    apart: b.left - a.left,
                    loose: [...section.querySelectorAll(".kd-treatment-full_image .kd-nav-stage")].filter((place) => {
                        // Measured without the swing of the design.
                        const image = place.querySelector("img");
                        return image.offsetWidth !== place.offsetWidth || image.offsetHeight !== place.offsetHeight;
                    }).length,
                    stars: section.querySelectorAll(".kd-nav-highlight").length,
                    room: section.querySelector("nav").getBoundingClientRect().top - section.getBoundingClientRect().top,
                    // Every name stays on one line, however long.
                    broken: cards
                        .map((el) => el.querySelector(".kd-nav-label"))
                        .filter((el) => el.getBoundingClientRect().height > 25)
                        .map((el) => el.textContent),
                };
            });
            const label = [device, shape, JSON.stringify(size), JSON.stringify(look)].join(" ");
            console.log(label);
            assert.equal(Math.round(look.apart), apart, label);
            assert.equal(look.stars, 0, label);
            assert.deepEqual(look.broken, [], label);
            assert.ok(look.room <= 6, label);
            assert.ok(Math.abs(size.above - 10) <= 1 && Math.abs(size.below - 10) <= 1, label);
            assert.equal(look.loose, 0, label);
            assert.ok(size.height <= tall && size.cut <= 0, label);
        }
        const old = await box(row());
        for (const style of [{}, { background_color: "#142a3e" }, { background_color: "transparent" }]) {
            const solid = style.background_color === "#142a3e";
            const heights = [];
            for (const space of [10, 24, 80]) {
                const size = await box(row({}, { style: { ...style, size: { box_space: space } } }));
                const label = [device, JSON.stringify(style), space, JSON.stringify(size)].join(" ");
                heights.push(size.height);
                assert.ok(Math.abs(size.above - space) <= 2, label);
                assert.ok(Math.abs(size.below - space) <= 2, label);
                assert.ok(size.cut <= 0, label);
                if (!style.background_color) await picture("box-" + space);
            }
            assert.deepEqual(heights.map((h) => Math.round(h - heights[0])), [0, 28, 140]);
            for (const percent of [30, 70, 100]) {
                const size = await box(row({}, { style: { ...style, size: { box_width: percent } } }));
                const whole = solid ? options.viewport.width : options.viewport.width - 36;
                const label = [device, JSON.stringify(style), percent, JSON.stringify(size)].join(" ");
                assert.ok(Math.abs(size.width - Math.max(240, (whole * percent) / 100)) < 1.5, label);
                assert.ok(Math.abs(size.side[0] - size.side[1]) < 1.5, label);
                if (!style.background_color && percent < 100) await picture("width-" + percent);
            }
        }
        const small = await box(row({}, { style: { size: { box_space: 12 } } }));
        console.log(device, "box", Math.round(old.height), "to", Math.round(small.height));
        assert.equal(Math.round(small.height - old.height), 4);
        const both = await box(row({ autoplay: true }, { style: { size: { box_space: 12, box_width: 70 } } }));
        assert.ok(both.height === small.height && both.width < small.width);
        // The other two layouts, and a section without a design.
        for (const variant of ["rail", "grid", "pill"])
            for (const plain of [true, false]) {
                const looks = plain
                    ? { design_preset: "standard", animation_style: "none", image_treatment: "circle" }
                    : {};
                const style = { background_color: "#142a3e" };
                const [less, more] = [
                    await box(row(looks, { variant, style: { ...style, size: { box_space: 12 } } })),
                    await box(row(looks, { variant, style: { ...style, size: { box_space: 52 } } })),
                ];
                assert.equal(Math.round(more.height - less.height), 80, variant + plain);
            }

        // The ready frame code measures the smaller box.
        const samples = [];
        for (const width of widths) {
            await page.setViewportSize({ width, height: 800 });
            const at = [];
            for (const inner of [width, width - sides]) {
                await page.setViewportSize({ width: inner, height: 800 });
                current = row({ autoplay: true, slide_mode: "flow" }, { style: { size: { box_space: 12, box_width: 80 } } });
                if (!samples.length && !at.length) await page.goto(cms + "/embed/modules/row");
                await page.waitForTimeout(80);
                at.push(await page.locator(".cms").evaluate((el) => el.getBoundingClientRect().height));
            }
            samples.push({ width, height: Math.max(...at) });
        }
        await page.setViewportSize(options.viewport);
        await open(page, current, frameCode(cms + "/embed/modules/row", { name: "Games" }, samples));
        const spare = await frame(page)
            .locator(".cms")
            .evaluate((el) => innerHeight - el.getBoundingClientRect().height);
        assert.ok(spare >= 0 && spare <= 12, device + " spare " + spare);
        await page.context().close();
    }
    assert.deepEqual(errors, []);
    console.log("The games slide in steps or flow, and their box changes size PASS");
} finally {
    for (const browser of Object.values(browsers)) await browser.close();
}
