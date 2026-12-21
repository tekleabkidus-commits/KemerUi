import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const read = (f) => JSON.parse(fs.readFileSync(f));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let html;
    // Serve the actual Vite output, including lazy imports and fonts, on
    // runners that have no local HTTP server or database.
    await page.route("**/*", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === "/test-public")
            return route.fulfill({ contentType: "text/html", body: html });
        if (pathname.startsWith("/build/assets/"))
            return route.fulfill({ path: "public" + pathname });
        return route.abort();
    });
    const modules = read("contracts/module_catalogue.json").modules;
    for (const lang of ["en", "am"]) {
        const nodes = [];
        for (const m of modules) {
            for (const variant of m.variants) {
                const n = read(
                    "contracts/examples/modules/" +
                        m.id +
                        "_" +
                        m.type_key +
                        ".json",
                );
                n.variant = variant.key;
                n.id += "_" + n.variant;
                if (n.type_key === "sticky_actions")
                    n.content.mobile_only = false;
                if (n.type_key === "countdown")
                    n.content.ends_at = "2099-01-01T00:00:00Z";
                if (n.type_key === "hero")
                    n.content.headline.am = "የመረጃ ገጽ ሙከራ ".repeat(6);
                nodes.push(n);
            }
        }
        const snapshot = {
            document: {
                nodes,
                default_locale: "en",
                locales: ["en", "am"],
                settings: {
                    locale_fallback: { enabled: true, fallback_locale: "en" },
                },
            },
        };
        html =
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
            [entry, ...entry.imports.map((i) => manifest[i])]
                .flatMap((v) => v.css || [])
                .map(
                    (file) =>
                        '<link rel="stylesheet" href="/build/' + file + '">',
                )
                .join("") +
            '</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">' +
            JSON.stringify(snapshot) +
            '</script><script type="module" src="/build/' +
            entry.file +
            '"></script></body></html>';
        await page.goto("https://renderer.invalid/test-public?locale=" + lang);
        await page.waitForSelector(".cms .hero");
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator(".cms").getAttribute("lang"), lang);
        assert.match(
            await page.locator(".faq .question").first().innerText(),
            /Example question/,
        );
        if (lang === "am")
            assert.match(
                await page.locator(".hero").first().innerText(),
                /የመረጃ/,
            );
        for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 850 });
            await page.waitForTimeout(150);
            const result = await page.evaluate(() => [
                document.documentElement.scrollWidth,
                document.querySelectorAll(".cms>section").length,
            ]);
            assert.deepEqual(
                result,
                [width, 86],
                lang + " " + width + ": " + result,
            );
        }
        const trigger = page.locator(".popup.modal>button").first();
        await trigger.click();
        await page.waitForSelector("dialog[open]");
        await page.keyboard.press("Escape");
        await page.waitForSelector("dialog[open]", { state: "detached" });
        assert.ok(
            await trigger.evaluate((el) => el === document.activeElement),
        );
        assert.deepEqual(errors, []);
        console.log(
            lang,
            "86 fixture sections, seven widths and Escape/focus PASS",
        );
    }
} finally {
    await browser.close();
}
