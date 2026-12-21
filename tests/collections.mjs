import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Disposable local CMS only");
const origin = "http://127.0.0.1:8000";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const errors = [];
const widths = [320, 360, 390, 430, 768, 1024, 1440];
try {
    for (const group of ["navigation", "promotions"]) {
        const nav = group === "navigation";
        const fixtures = JSON.parse(
            execFileSync("php", ["tests/seed-families.php", group], {
                encoding: "utf8",
            }),
        );
        assert.deepEqual(
            fixtures.map((f) => f.variant),
            nav
                ? ["rail", "grid", "pill"]
                : ["cards_grid", "cards_carousel", "compact_list"],
        );
        console.log(
            group,
            "minimum, maximum, nine invalid fixtures per layout, draft edit and readback, linked publication, copy, removal, style reset and failed publication with retained live content passed",
        );
        for (const f of fixtures) {
            const { type, variant } = f,
                carousel = variant === "cards_carousel";
            const selector = "." + type + "." + variant;
            for (const locale of ["en", "am"]) {
                const page = await browser.newPage({
                    viewport: { width: 320, height: 820 },
                    hasTouch: true,
                    reducedMotion: "reduce",
                });
                page.setDefaultTimeout(15000);
                page.on("pageerror", (e) => errors.push(e.message));
                const block = page.locator(selector);
                const links = block.locator("a");
                const navigate = async (path) => {
                    const response = await page.goto(
                        origin + path + "?locale=" + locale,
                    );
                    assert.equal(response.status(), 200);
                    await block.waitFor();
                    assert.equal(await block.count(), 1);
                    assert.equal(
                        await page.locator(".cms").getAttribute("lang"),
                        locale,
                    );
                    assert.match(
                        await links.first().innerText(),
                        locale === "am" ? /የደጋ/ : /Explore the highland trails/,
                    );
                    assert.equal(
                        await links.first().getAttribute("href"),
                        "https://demo.example/updated",
                    );
                };
                await navigate("/p/" + f.reset);
                assert.equal(
                    await block.evaluate((el) => getComputedStyle(el).color),
                    "rgb(23, 36, 60)",
                );
                await navigate("/p/" + f.linked);
                assert.equal(
                    await block.evaluate((el) => getComputedStyle(el).color),
                    "rgb(18, 52, 86)",
                );
                await navigate("/embed/pages/" + f.linked);
                await navigate("/embed/modules/" + f.id);
                assert.equal(await links.count(), nav ? 20 : carousel ? 1 : 3);
                await block
                    .locator("img")
                    .first()
                    .evaluate((img) => img.decode());
                for (const width of widths) {
                    await page.setViewportSize({ width, height: 820 });
                    const band =
                        width < 768
                            ? "mobile"
                            : width < 1024
                              ? "tablet"
                              : "desktop";
                    await page
                        .locator(selector + '[data-band="' + band + '"]')
                        .waitFor();
                    const metrics = await block.evaluate((el) => ({
                        fits:
                            document.documentElement.scrollWidth <=
                                innerWidth + 1 &&
                            [
                                ...el.querySelectorAll("a, .tile, .promotion"),
                            ].every(
                                (x) =>
                                    x.scrollWidth <= x.clientWidth + 1 &&
                                    (!x.matches("a") ||
                                        (x.offsetHeight >= 44 &&
                                            x.offsetWidth >= 44)),
                            ),
                        columns: el.querySelector(".collection")
                            ? getComputedStyle(
                                  el.querySelector(".collection"),
                              ).gridTemplateColumns.split(" ").length
                            : 0,
                        padding: getComputedStyle(el).paddingTop,
                    }));
                    assert.ok(
                        metrics.fits,
                        variant + " " + locale + " " + width,
                    );
                    assert.equal(
                        metrics.padding,
                        width < 768 ? "8px" : width < 1024 ? "16px" : "24px",
                    );
                    if (variant === "grid" || variant === "cards_grid")
                        assert.equal(
                            metrics.columns,
                            width < 768 ? (nav ? 3 : 1) : nav ? 5 : 3,
                        );
                    if (width === 390 && process.env.KEMER_SCREENSHOTS) {
                        await page.screenshot({
                            path:
                                process.env.KEMER_SCREENSHOTS +
                                "/" +
                                variant +
                                "-" +
                                locale +
                                ".png",
                        });
                    }
                }
                await page.setViewportSize({ width: 320, height: 820 });
                await page.locator(selector + '[data-band="mobile"]').waitFor();
                if (nav) {
                    assert.equal(
                        await block.getByRole("navigation").count(),
                        1,
                    );
                    assert.equal(
                        await block
                            .locator('a [aria-hidden="true"] .symbol')
                            .count(),
                        20,
                    );
                    assert.equal(await block.locator("a strong").count(), 1);
                    assert.equal(
                        await links.nth(1).getAttribute("href"),
                        "https://demo.example/information",
                    );
                    await links.first().focus();
                    for (let i = 0; i < 20; i++) {
                        if (i) await page.keyboard.press("Tab");
                        const good = await links.nth(i).evaluate((e) => {
                            const box = e.getBoundingClientRect();
                            return (
                                e === document.activeElement &&
                                box.x >= -1 &&
                                box.right <= innerWidth + 1 &&
                                (!e.matches(":focus-visible") ||
                                    getComputedStyle(e).outlineStyle !== "none")
                            );
                        });
                        assert.ok(good, variant + " focus " + i + " " + locale);
                    }
                    if (variant === "rail")
                        assert.ok(
                            await block
                                .locator(".collection")
                                .evaluate((e) => e.scrollLeft > 0),
                        );
                    await page.evaluate(() =>
                        document.addEventListener(
                            "click",
                            (e) => {
                                e.preventDefault();
                                window.lastLink = e.target.closest("a")?.href;
                            },
                            { capture: true },
                        ),
                    );
                    await page.keyboard.press("Enter");
                    assert.equal(
                        await page.evaluate(() => window.lastLink),
                        "https://demo.example/information",
                    );
                    await links.first().tap();
                    assert.equal(
                        await page.evaluate(() => window.lastLink),
                        "https://demo.example/updated",
                    );
                } else {
                    assert.equal(
                        await block
                            .locator("time")
                            .first()
                            .getAttribute("datetime"),
                        f.expires,
                    );
                    if (carousel) {
                        const next = block.getByRole("button", {
                            name: locale === "am" ? "ቀጣይ" : "Next",
                        });
                        await next.focus();
                        await page.keyboard.press("Enter");
                        assert.equal(
                            await links.first().getAttribute("href"),
                            "https://demo.example/information",
                        );
                        await next.tap();
                        assert.equal(
                            await block
                                .locator("[data-promotion]")
                                .getAttribute("data-promotion"),
                            "item_3",
                        );
                        await page.keyboard.press("ArrowRight");
                        assert.equal(
                            await block
                                .locator("[data-promotion]")
                                .getAttribute("data-promotion"),
                            "item_1",
                        );
                    } else {
                        assert.deepEqual(
                            await block
                                .locator("[data-promotion]")
                                .evaluateAll((a) =>
                                    a.map((x) => x.dataset.promotion),
                                ),
                            ["item_1", "item_2", "item_3"],
                        );
                    }
                }
                await block.evaluate((el) => (el.style.fontSize = "200%"));
                assert.ok(
                    await links.evaluateAll((els) =>
                        els.every((e) => e.scrollWidth <= e.clientWidth + 1),
                    ),
                );
                await page.setViewportSize({ width: 1440, height: 920 });
                await page.setContent(
                    '<iframe width="360" height="800" src="' +
                        origin +
                        "/embed/modules/" +
                        f.id +
                        "?locale=" +
                        locale +
                        '"></iframe>',
                );
                const frame = page.frameLocator("iframe");
                await frame
                    .locator(selector + '[data-band="mobile"]')
                    .waitFor();
                assert.equal(
                    await frame
                        .locator(".cms")
                        .evaluate((el) => el.clientWidth),
                    360,
                );
                await page.close();
                const timed = await browser.newPage({
                    viewport: { width: 390, height: 800 },
                });
                timed.on("pageerror", (e) => errors.push(e.message));
                const end = Date.parse(nav ? f.ends : f.expires);
                await timed.clock.install({ time: new Date(end - 5000) });
                await timed.clock.pauseAt(new Date(end - 2000));
                await timed.goto(
                    origin + "/embed/modules/" + f.id + "?locale=" + locale,
                );
                await timed.locator(selector).waitFor();
                await timed.clock.fastForward(3000);
                await timed.locator(selector).waitFor({ state: "detached" });
                if (variant === "grid")
                    assert.match(
                        await timed.locator(".cms").innerText(),
                        locale === "en" ? /ended/ : /አብቅቷል/,
                    );
                else
                    assert.equal(
                        (await timed.locator(".cms").innerText()).trim(),
                        "",
                    );
                await timed.close();
                assert.deepEqual(errors, []);
            }
            console.log(
                type,
                variant,
                "PASS standalone, linked and independent embeds, en/am, seven widths and 360px nested frame, 200% text, expiry and interaction checks",
            );
        }
    }
} finally {
    await browser.close();
}
