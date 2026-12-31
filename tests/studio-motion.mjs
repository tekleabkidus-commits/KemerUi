import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";

// Run against the production visitor bundle. These fixtures do not contact a
// backend, modify a brand or execute a destination.
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await browser.newPage({
    viewport: { width: 390, height: 800 },
    reducedMotion: "no-preference",
});
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
let html = "";
await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/studio-motion-test") {
        return route.fulfill({ contentType: "text/html", body: html });
    }
    if (path.startsWith("/build/assets/")) {
        return route.fulfill({ path: "public" + path });
    }
    return route.abort();
});
function fixture(motion, standalone) {
    const node = read("contracts/examples/modules/M01_hero.json");
    node.variant = "text_only";
    delete node.content.image;
    node.content.animation_style = motion;
    node.content.buttons = [
        {
            id: "motion-button",
            action: "motion-focus",
            label: { en: "Motion focus target" },
            treatment: "primary",
        },
    ];
    node.actions = [
        {
            id: "motion-focus",
            type: "open_url",
            target: "new_tab",
            label: { en: "Motion focus target" },
            payload: { url: "https://example.org/motion-fixture" },
        },
    ];
    const snapshot = {
        revision: "studio-motion-fixture",
        settings: { default_locale: "en", theme: { colors: { background: "#e7edf6" } } },
        document: standalone || {
            default_locale: "en",
            locales: ["en"],
            settings: { locale_fallback: { enabled: true, fallback_locale: "en" } },
            nodes: [node],
        },
    };
    const css = [entry, ...(entry.imports || []).map((key) => manifest[key])]
        .flatMap((asset) => asset.css || [])
        .map((file) => '<link rel="stylesheet" href="/build/' + file + '">')
        .join("");
    return (
        '<!doctype html><html><head><meta name="viewport" content="width=device-width">' +
        css +
        '</head><body><div style="height:30px"></div><div id="root"></div><div style="height:1600px"></div>' +
        '<script type="application/json" id="data">' +
        JSON.stringify(snapshot).replaceAll("<", "\\u003c") +
        '</script><script type="module" src="/build/' +
        entry.file +
        '"></script></body></html>'
    );
}
async function render(motion) {
    html = fixture(motion);
    await page.goto("http://127.0.0.1:8000/studio-motion-test?locale=en");
    await page.locator(".cms .hero").waitFor();
}
async function state(expected) {
    await page.waitForFunction(
        (value) =>
            document.querySelector(".cms .hero")?.getAttribute("data-module-motion-paused") ===
            value,
        expected,
    );
}
try {
    await render("float");
    await page.mouse.move(2, 2);
    await state("false");
    const section = page.locator(".cms .hero");
    // The unchanged hero markup nests its heading inside the direct .banner
    // child. CSS animates that wrapper; animationName does not inherit to h2.
    const animated = section.locator(":scope > .banner");
    assert.equal(
        await animated.evaluate((element) => getComputedStyle(element).animationName),
        "kd-module-float",
    );
    const displacement = await animated.evaluate(async (element) => {
        const animation = element
            .getAnimations()
            .find((item) => item.animationName === "kd-module-float");
        if (!animation) throw Error("The banner has no running floating animation");
        animation.currentTime = 0;
        await new Promise(requestAnimationFrame);
        const before = element.querySelector("h2").getBoundingClientRect().top;
        animation.currentTime = 3000;
        await new Promise(requestAnimationFrame);
        return element.querySelector("h2").getBoundingClientRect().top - before;
    });
    assert.ok(
        displacement < -3 && displacement > -5,
        "The wrapper's real animation must move the nested heading by about 4px",
    );
    await section.hover();
    await state("true");
    assert.equal(
        await animated.evaluate((element) => getComputedStyle(element).animationPlayState),
        "paused",
    );
    await page.mouse.move(2, 2);
    await state("false");
    await section.getByRole("link", { name: "Motion focus target", exact: true }).focus();
    await state("true");
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    await page.mouse.move(2, 2);
    await state("false");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await state("true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await state("false");
    // Less motion is a calm version, which pauses in the same way.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(
        () =>
            getComputedStyle(document.querySelector(".hero > .banner")).animationName === "kd-calm",
    );
    await state("false");
    await section.hover();
    await state("true");
    assert.equal(
        await animated.evaluate((element) => getComputedStyle(element).animationPlayState),
        "paused",
    );
    await page.mouse.move(2, 2);
    console.log("Studio module motion: hover, focus, offscreen pause and calm version PASS");
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // A moving background plays behind the words of a section, and rests out of view.
    for (const [file, name, part] of [
        ["M01_hero", "fireworks", ".burst"],
        ["M07_payment_actions", "coins", ".coin"],
        ["M14_countdown", "lanterns", ".lantern"], ["M16_social_strip", "money", ".note"], ["M04_promotion_collection", "confetti", ".bit"], ["M10_rich_text", "snow", ".flake"], ["M28_sticky_actions", "hearts", ".heart"],
    ]) {
        const module = read("contracts/examples/modules/" + file + ".json");
        if (file === "M01_hero") {
            module.variant = "text_only";
            delete module.content.image;
        }
        module.style = { ...module.style, backdrop: name };
        html = fixture("none", {
            default_locale: "en",
            locales: ["en"],
            settings: { locale_fallback: { enabled: true, fallback_locale: "en" } },
            nodes: [module],
        });
        // An address of its own: the browser would go back to where the last page was left.
        await page.goto("http://127.0.0.1:8000/studio-motion-test?locale=en&part=" + file);
        const layer = page.locator(".cms [data-backdrop] > .fx-place");
        await layer.locator(part).first().waitFor({ state: "attached" });
        assert.equal(await layer.count(), 1, file);
        const playing = () =>
            layer
                .locator(part)
                .first()
                .evaluate((element) => getComputedStyle(element).animationPlayState);
        await page.waitForTimeout(1200);
        console.log(file, await page.evaluate(() => { const p = document.querySelector(".fx-place").parentElement; return JSON.stringify([scrollY, p.className, p.tagName, p.getBoundingClientRect(), document.querySelector(".fx-place").className, document.querySelectorAll(".fx-place").length]); }));
        for (const [w, h] of [[1100, 500], [390, 620]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900); fs.mkdirSync("sec", { recursive: true }); await page.screenshot({ path: `sec/${file}-${w}.jpg`, type: "jpeg", quality: 80 }); }
        const behind = await layer.evaluate((element) => {
            const box = element.parentElement.getBoundingClientRect();
            const own = element.getBoundingClientRect();
            const words = [...element.parentElement.querySelectorAll("h1,h2,h3,p,a,button,time")]
                .filter((one) => one.getClientRects().length);
            return {
                fills: Math.abs(own.width - box.width) <= 4 && Math.abs(own.height - box.height) <= 4,
                free: words.every((one) => {
                    const { left, top, width, height } = one.getBoundingClientRect();
                    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
                    return !hit?.closest(".fx-place");
                }),
                words: words.length,
            };
        });
        assert.ok(behind.fills && behind.free && behind.words, file + JSON.stringify(behind));
        assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
            false,
            file,
        );
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForFunction(() =>
            document.querySelector(".fx-place").classList.contains("fx-rest"),
        );
        assert.equal(await playing(), "paused", file);
    }
    console.log("Moving backgrounds of sections: behind the words, and at rest out of view PASS");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const [motion, name] of [
        ["slide", "kd-module-slide"],
        ["cascade", "kd-module-reveal"],
        ["tilt", "kd-module-tilt"],
    ]) {
        await render(motion);
        await page.mouse.move(2, 2);
        await state("false");
        assert.equal(
            await page
                .locator(".hero > .banner")
                .evaluate((element) => getComputedStyle(element).animationName),
            name,
        );
    }
    await render("shine");
    await page.mouse.move(2, 2);
    await state("false");
    assert.equal(
        await page
            .locator(".hero")
            .evaluate((element) => getComputedStyle(element, "::after").animationName),
        "kd-module-shine",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
        await page
            .locator(".hero")
            .evaluate((element) => getComputedStyle(element, "::after").display),
        "none",
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await render("none");
    assert.equal(await page.locator(".hero").getAttribute("data-module-motion"), null);
    assert.equal(
        await page
            .locator(".hero > .banner")
            .evaluate((element) => getComputedStyle(element).animationName),
        "none",
    );
    assert.deepEqual(errors, []);
    console.log("Studio five module motions: production CSS and explicit none PASS");

    const navigation = read("contracts/examples/modules/M03_icon_navigation.json");
    const original = navigation.content.items[0];
    Object.assign(navigation.content, {
        items: Array.from({ length: 20 }, (_, i) => ({ ...original, id: "card-" + i })),
        design_preset: "flip_cards",
        animation_style: "swing",
        autoplay: true,
        interval_ms: 2500,
    });
    navigation.style.background_color = "transparent";
    const loadNavigation = async () => {
        html = fixture("none", navigation);
        await page.goto("http://127.0.0.1:8000/studio-motion-test?locale=en");
        await page.locator(".cms .icon_navigation .kd-viewport").waitFor();
    };
    await loadNavigation();
    await page.mouse.move(1, 1);
    const track = page.locator(".kd-viewport");
    const offset = () => track.evaluate((element) => element.scrollLeft);
    assert.equal(await page.locator(".kd-controls, .rail-controls, [data-kd-play]").count(), 0);
    assert.equal(await page.locator(".kd-navigation a").count(), 20);
    assert.equal(await track.evaluate((el) => getComputedStyle(el).scrollbarWidth), "none");
    for (const selector of [".cms", ".icon_navigation", "nav", ".kd-navigation a"]) {
        const surface = page.locator(selector).first();
        assert.equal(
            await surface.evaluate((el) => getComputedStyle(el).backgroundColor),
            "rgba(0, 0, 0, 0)",
            selector,
        );
    }
    await page.waitForFunction(() => document.querySelector(".kd-viewport").scrollLeft > 30);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(
        () =>
            !document
                .querySelector(".kd-viewport")
                .getAttribute("aria-keyshortcuts")
                .includes("Space"),
    );
    await track.focus();
    await track.press("ArrowLeft");
    assert.equal(await offset(), 0);
    await track.press("ArrowRight");
    assert.ok((await offset()) > 40);
    await track.press("ArrowLeft");
    const box = await track.boundingBox();
    await page.mouse.move(box.x + 220, box.y + 52);
    await page.mouse.down();
    await page.mouse.move(box.x + 54, box.y + 52, { steps: 10 });
    await page.mouse.up();
    assert.ok((await offset()) > 100);
    assert.equal(page.context().pages().length, 1, "Dragging must not activate a card");
    navigation.style.background_color = "#f4f8ff";
    await loadNavigation();
    assert.equal(
        await page
            .locator(".icon_navigation")
            .evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(244, 248, 255)",
    );
    assert.equal(
        await page
            .locator(".kd-navigation a")
            .first()
            .evaluate((el) => getComputedStyle(el).color),
        "rgb(0, 0, 0)",
    );
    assert.deepEqual(errors, []);
    console.log(
        "Public navigation: transparent embed, solid color, auto slide, keyboard and drag PASS",
    );

    // Exercise the actual public controls and animation stylesheet, including
    // the clock's change-driven effects. Defaults in old revisions remain inert.
    await page.setViewportSize({ width: 374, height: 1550 });
    await page.mouse.move(1, 1);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const groups = read("contracts/design_options.json").groups.filter((g) =>
        ["M07", "M14", "M16", "M28"].includes(g.module_id),
    );
    for (let i = 0; i < 5; i++) {
        const nodes = groups.map((g) => {
            const n = read(
                "contracts/examples/modules/" + g.module_id + "_" + g.type_key + ".json",
            );
            n.variant = g.variant;
            Object.assign(n.content, {
                banner_mode: true,
                banner_kicker: { en: "Intro" },
                design_preset: g.designs[i].key,
                animation_style: g.animations[i].key,
            });
            if (g.module_id === "M14") {
                n.content.ends_at = new Date(Date.now() + 546000).toISOString();
                n.content.show_days = false;
            }
            if (g.module_id === "M28") n.content.banner_helper = { en: "Helper" };
            n.style.typography = { badge: { font_style: "italic", text_color: "#457ef2" } };
            if (i === 4) n.style.background_color = "transparent";
            return n;
        });
        html = fixture("none", { nodes, locales: ["en"], default_locale: "en" });
        await page.goto("http://127.0.0.1:8000/studio-motion-test?locale=en");
        const frames = page.locator(".cms .kb-banner");
        await page.waitForFunction(
            () => document.querySelectorAll('.kb-banner[data-motion-paused="false"]').length === 4,
        );
        assert.equal(await frames.count(), 4);
        assert.equal(await frames.locator("a.faux-cta").count(), 3);
        assert.equal(await frames.locator(".kd-controls,.st-host-art,.rail-controls").count(), 0);
        assert.ok(
            await frames.evaluateAll((banners) =>
                banners.every((b) => {
                    const tag = getComputedStyle(b.querySelector('[data-text-role="badge"]'));
                    return (
                        b.offsetHeight > 0 &&
                        b.scrollWidth <= b.clientWidth + 1 &&
                        tag.color === "rgb(69, 126, 242)" &&
                        tag.fontStyle === "italic"
                    );
                }),
            ),
        );
        await page.waitForFunction(() =>
            Array.from(document.querySelectorAll(".kb-banner")).every((b) =>
                b
                    .getAnimations({ subtree: true })
                    .some((a) => a.animationName?.startsWith("kb-") && a.playState === "running"),
            ),
        );
        if (i === 4) {
            for (const selector of [".so-strip", ".co-strip", ".pa-strip", ".st-scene"]) {
                assert.ok(
                    await page.locator(selector).evaluate((b) => {
                        const style = getComputedStyle(b);
                        return (
                            style.backgroundColor === "rgba(0, 0, 0, 0)" &&
                            style.backgroundImage === "none"
                        );
                    }),
                    selector,
                );
            }
            await page.emulateMedia({ reducedMotion: "reduce" });
            // One part of each banner still moves a little. Nothing else does.
            await page.waitForFunction(() =>
                Array.from(document.querySelectorAll(".kb-banner")).every((b) => {
                    const names = b
                        .getAnimations({ subtree: true })
                        .filter((a) => a.playState === "running")
                        .map((a) => a.animationName);
                    return names.length === 1 && names[0] === "kd-calm";
                }),
            );
        }
    }
    assert.deepEqual(errors, []);
    console.log(
        "20 combined banners: active motion, buttons, typography, transparent backgrounds and the calm version PASS",
    );
} finally {
    await browser.close();
}
