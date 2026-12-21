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
    const page = await browser.newPage({ reducedMotion: "reduce" });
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
        for (const scale of [100, 200]) {
            await page.evaluate(
                (s) => (document.documentElement.style.fontSize = s + "%"),
                scale,
            );
            assert.equal(
                await page
                    .locator(".cms")
                    .evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
                scale * 0.16,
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
                const report = await page.evaluate(() => {
                    function luminance(channels) {
                        const [r, g, b] = channels.map((n) =>
                            n / 255 <= 0.04045
                                ? n / 3294.6
                                : ((n / 255 + 0.055) / 1.055) ** 2.4,
                        );
                        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                    }
                    function solid(color) {
                        return color.startsWith("rgb(")
                            ? luminance(color.match(/\d+/g).map(Number))
                            : null;
                    }
                    let total = 0,
                        measured = 0,
                        lowest = 21;
                    const small = [],
                        low = [];
                    for (const el of document.querySelectorAll(
                        ".cms :is(a[href],button,summary,input,select,textarea,[tabindex='0'])",
                    )) {
                        const r = el.getBoundingClientRect();
                        if (
                            !r.width ||
                            !r.height ||
                            getComputedStyle(el).visibility !== "visible"
                        )
                            continue;
                        total++;
                        const key =
                            el.closest("section")?.className +
                            " " +
                            el.tagName +
                            "." +
                            el.className;
                        if (r.width < 44 || r.height < 44)
                            small.push([key, r.width, r.height]);
                        if (!el.innerText?.trim()) continue;
                        const fg = solid(getComputedStyle(el).color);
                        let bg = null;
                        for (
                            let parent = el;
                            parent;
                            parent = parent.parentElement
                        ) {
                            const style = getComputedStyle(parent);
                            if (
                                style.backgroundImage !== "none" ||
                                style.opacity !== "1"
                            )
                                break;
                            if (style.backgroundColor === "rgba(0, 0, 0, 0)")
                                continue;
                            bg = solid(style.backgroundColor);
                            break;
                        }
                        if (bg == null || fg == null) continue;
                        const contrast =
                            (Math.max(bg, fg) + 0.05) /
                            (Math.min(bg, fg) + 0.05);
                        measured++;
                        lowest = Math.min(lowest, contrast);
                        if (contrast < 4.5) low.push([key, contrast]);
                    }
                    return {
                        total,
                        small,
                        measured,
                        lowest: lowest.toFixed(2),
                        low,
                        moving: document
                            .getAnimations()
                            .filter((a) => a.playState === "running").length,
                    };
                });
                console.log(lang, width, scale + "%", JSON.stringify(report));
                assert.ok(report.measured > 0);
                assert.equal(report.moving, 0);
            }
        }
        await page.evaluate(
            () => (document.documentElement.style.fontSize = ""),
        );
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
