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
        return route.fulfill({contentType: "text/html", body: html});
    }
    if (path.startsWith("/build/assets/")) {
        return route.fulfill({path: "public" + path});
    }
    return route.abort();
});
function fixture(motion) {
    const node = read("contracts/examples/modules/M01_hero.json");
    node.variant = "text_only";
    delete node.content.image;
    node.content.animation_style = motion;
    node.content.buttons = [{id: "motion-button", action: "motion-focus", label: {en: "Motion focus target"}, treatment: "primary"}];
    node.actions = [{id: "motion-focus", type: "open_url", target: "new_tab", label: {en: "Motion focus target"}, payload: {url: "https://example.org/motion-fixture"}}];
    const snapshot = {
        revision: "studio-motion-fixture",
        document: {
            default_locale: "en",
            locales: ["en", "am"],
            settings: {locale_fallback: {enabled: true, fallback_locale: "en"}},
            nodes: [node],
        },
    };
    const css = [entry, ...(entry.imports || []).map((key) => manifest[key])]
        .flatMap((asset) => asset.css || [])
        .map((file) => '<link rel="stylesheet" href="/build/' + file + '">')
        .join("");
    return '<!doctype html><html><head><meta name="viewport" content="width=device-width">' + css +
        '</head><body><div style="height:30px"></div><div id="root"></div><div style="height:1600px"></div>' +
        '<script type="application/json" id="data">' + JSON.stringify(snapshot).replaceAll("<", "\\u003c") +
        '</script><script type="module" src="/build/' + entry.file + '"></script></body></html>';
}
async function render(motion) {
    html = fixture(motion);
    await page.goto("http://127.0.0.1:8000/studio-motion-test?locale=en");
    await page.locator(".cms .hero").waitFor();
}
async function state(expected) {
    await page.waitForFunction((value) =>
        document.querySelector(".cms .hero")?.getAttribute("data-module-motion-paused") === value,
    expected);
}
try {
    await render("float");
    await page.mouse.move(2, 2);
    await state("false");
    const section = page.locator(".cms .hero");
    // The unchanged hero markup nests its heading inside the direct .banner
    // child. CSS animates that wrapper; animationName does not inherit to h2.
    const animated = section.locator(":scope > .banner");
    assert.equal(await animated.evaluate((element) => getComputedStyle(element).animationName), "kd-module-float");
    const displacement = await animated.evaluate(async (element) => {
        const animation = element.getAnimations().find((item) => item.animationName === "kd-module-float");
        if (!animation) throw Error("The banner has no running floating animation");
        animation.currentTime = 0;
        await new Promise(requestAnimationFrame);
        const before = element.querySelector("h2").getBoundingClientRect().top;
        animation.currentTime = 3000;
        await new Promise(requestAnimationFrame);
        return element.querySelector("h2").getBoundingClientRect().top - before;
    });
    assert.ok(displacement < -3 && displacement > -5, "The wrapper's real animation must move the nested heading by about 4px");
    await section.hover();
    await state("true");
    assert.equal(await animated.evaluate((element) => getComputedStyle(element).animationPlayState), "paused");
    await page.mouse.move(2, 2);
    await state("false");
    await section.getByRole("link", {name: "Motion focus target", exact: true}).focus();
    await state("true");
    await page.locator("body").click({position: {x: 2, y: 2}});
    await page.mouse.move(2, 2);
    await state("false");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await state("true");
    await page.evaluate(() => window.scrollTo(0, 0));
    await state("false");
    await page.emulateMedia({reducedMotion: "reduce"});
    await state("true");
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".hero > .banner")).animationName === "none");
    assert.equal(await animated.evaluate((element) => getComputedStyle(element).transform), "none");
    console.log("Studio module motion: hover, focus, offscreen and reduced-motion pause PASS");

    await page.emulateMedia({reducedMotion: "no-preference"});
    for (const [motion, name] of [["slide", "kd-module-slide"], ["cascade", "kd-module-reveal"], ["tilt", "kd-module-tilt"]]) {
        await render(motion);
        await page.mouse.move(2, 2);
        await state("false");
        assert.equal(await page.locator(".hero > .banner").evaluate((element) => getComputedStyle(element).animationName), name);
    }
    await render("shine");
    await page.mouse.move(2, 2);
    await state("false");
    assert.equal(await page.locator(".hero").evaluate((element) => getComputedStyle(element, "::after").animationName), "kd-module-shine");
    await page.emulateMedia({reducedMotion: "reduce"});
    await state("true");
    assert.equal(await page.locator(".hero").evaluate((element) => getComputedStyle(element, "::after").display), "none");
    await page.emulateMedia({reducedMotion: "no-preference"});
    await render("none");
    assert.equal(await page.locator(".hero").getAttribute("data-module-motion"), null);
    assert.equal(await page.locator(".hero > .banner").evaluate((element) => getComputedStyle(element).animationName), "none");
    assert.deepEqual(errors, []);
    console.log("Studio five module motions: production CSS and explicit none PASS");
} finally {
    await browser.close();
}
