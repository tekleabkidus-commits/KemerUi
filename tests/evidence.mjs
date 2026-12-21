import { readFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use a disposable development database");
const dir = process.argv[2] || "storage/app/private/test-evidence";
mkdirSync(dir, { recursive: true });
const manifest = JSON.parse(readFileSync("public/build/manifest.json"));
const chunks = new Set();
function include(key) {
    const chunk = manifest[key];
    if (chunks.has(chunk.file)) return;
    chunks.add(chunk.file);
    (chunk.imports || []).forEach(include);
}
include("resources/js/public.tsx");
assert.ok(!chunks.has(manifest["resources/js/admin.tsx"].file));
const bytes = (name) => gzipSync(readFileSync(name), { level: 9 }).length;
const loader = bytes("public/embed/v1/loader.js");
const renderer = [...chunks].reduce(
    (size, file) => size + bytes("public/build/" + file),
    0,
);
console.log(
    "Local gzip -9 bytes, loader",
    loader,
    "of",
    20 * 1024,
    "and public JavaScript",
    renderer,
    "of",
    150 * 1024,
);
console.log("Static JavaScript imports exclude the editor entry.");
const fixture = JSON.parse(
    execFileSync("php", ["tests/seed-families.php"], { encoding: "utf8" }),
).find((n) => n.variant === "grouped");
const origin = "http://127.0.0.1:8000";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
    });
    console.log("Chromium", browser.version());
    for (const locale of ["en", "am"]) {
        await page.goto(
            origin + "/embed/modules/" + fixture.id + "?locale=" + locale,
        );
        await page.locator(".question").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator(".faq[data-band=mobile]").waitFor();
        await page.screenshot({ path: dir + "/faq-390-" + locale + ".png" });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.route(
            "**/qa-host",
            (r) =>
                r.fulfill({
                    contentType: "text/html",
                    body:
                        '<body style="margin:0"><div style="width:360px"><div data-modular-cms data-module-id="' +
                        fixture.id +
                        '" data-locale="' +
                        locale +
                        '"></div></div><script defer src="/embed/v1/loader.js"></script>',
                }),
            { times: 1 },
        );
        await page.goto(origin + "/qa-host");
        const frame = page.frameLocator("iframe");
        await frame.locator(".faq[data-band=mobile]").waitFor();
        await page.waitForFunction(() => {
            const e = document.querySelector("iframe");
            return e.offsetHeight !== 400 && e.offsetWidth === 360;
        });
        assert.equal(await page.evaluate(() => innerWidth), 1440);
        assert.ok(
            await frame.locator("html").evaluate((e) => e.scrollWidth <= 360),
        );
        await frame.locator(".question").last().focus();
        await page
            .locator("[data-modular-cms]")
            .screenshot({ path: dir + "/faq-frame-360-" + locale + ".png" });
        console.log(
            locale,
            "PASS at 390 and 360 inside 1440, grouped keyboard focus",
        );
    }
} finally {
    await browser.close();
}
