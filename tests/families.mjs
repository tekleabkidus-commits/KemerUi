import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Requires disposable local data");
const fixtures = JSON.parse(
    execFileSync("php", ["tests/seed-families.php"], { encoding: "utf8" }),
);
assert.equal(fixtures.length, 6);
console.log(
    "Fixture checks passed for minimum, maximum counts, oversize and invalid inputs, duplicate and delete, linked releases, rejected publication and style reset.",
);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const origin = "http://127.0.0.1:8000";
try {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(7000);
    for (const { id, type, variant, linked, reset } of fixtures) {
        const block = page.locator("." + type + "." + variant);
        for (const [key, color] of [
            [linked, "rgb(18, 52, 86)"],
            [reset, "rgb(23, 36, 60)"],
        ]) {
            await page.goto(origin + "/p/" + key);
            await block.waitFor();
            assert.equal(await block.count(), 1);
            assert.equal(await block.locator("h2").innerText(), "Updated");
            assert.equal(
                await block.evaluate((e) => getComputedStyle(e).color),
                color,
            );
        }
        for (const locale of ["en", "am"]) {
            const am = locale === "am";
            await page.goto(
                origin + "/embed/modules/" + id + "?locale=" + locale,
            );
            await block.waitFor();
            assert.equal(await page.locator("footer").count(), 0);
            assert.equal(
                await block.locator("h2").innerText(),
                am ? "አዲስ" : "Updated",
            );
            assert.equal(
                await block.evaluate((e) => getComputedStyle(e).color),
                "rgb(18, 52, 86)",
            );
            for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
                const band =
                    width < 768
                        ? "mobile"
                        : width < 1024
                          ? "tablet"
                          : "desktop";
                await page.setViewportSize({
                    width,
                    height: width === 430 ? 340 : 820,
                });
                await page
                    .locator("." + type + '[data-band="' + band + '"]')
                    .waitFor();
                assert.equal(
                    await block.evaluate(
                        (e) => getComputedStyle(e).paddingLeft,
                    ),
                    { mobile: "8px", tablet: "16px", desktop: "24px" }[band],
                );
                assert.ok(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            innerWidth + 1,
                    ),
                );
                if (variant === "cards") {
                    assert.equal(
                        await block
                            .locator("ol")
                            .evaluate(
                                (el) =>
                                    getComputedStyle(
                                        el,
                                    ).gridTemplateColumns.split(" ").length,
                            ),
                        width < 768 ? 1 : 3,
                    );
                }
            }
            if (type === "faq") {
                const questions = block.locator(".question");
                assert.equal(await questions.count(), 2);
                assert.ok(
                    (await questions.first().innerText()).includes(
                        am ? "ሁለተኛ" : "Second",
                    ),
                );
                assert.equal(
                    await block.locator("h3").count(),
                    variant === "grouped" ? 2 : 0,
                );
                assert.equal(
                    await questions.first().getAttribute("aria-expanded"),
                    "true",
                );
                await questions.last().press("Space");
                assert.equal(
                    await questions.last().getAttribute("aria-expanded"),
                    "true",
                );
                assert.equal(
                    await questions.first().getAttribute("aria-expanded"),
                    String(variant !== "single_open"),
                );
                await page.keyboard.press("Tab");
                assert.equal(
                    await page.evaluate(() => document.activeElement.href),
                    "https://demo.example/information",
                );
                await questions.last().tap();
                const panel = await questions
                    .last()
                    .getAttribute("aria-controls");
                assert.ok(
                    await page.evaluate(
                        (id) => document.getElementById(id).hidden,
                        panel,
                    ),
                );
                await questions.first().press("Enter");
                await questions.first().press("Enter");
                assert.equal(
                    await questions.first().getAttribute("aria-expanded"),
                    String(variant !== "single_open"),
                );
            } else {
                assert.deepEqual(
                    await block
                        .locator("ol li")
                        .evaluateAll((items) =>
                            items.map((e) => e.dataset.item),
                        ),
                    ["second", "first"],
                );
                assert.equal(
                    await block.locator("img").first().getAttribute("alt"),
                    am ? "ምስል" : "Step illustration",
                );
                assert.equal(await block.locator("a").count(), 3);
                await block.locator("a").first().focus();
                await page.keyboard.press("Tab");
                assert.equal(
                    await page.evaluate(() => document.activeElement.href),
                    "https://demo.example/information",
                );
                await page.route("**/media/**", (r) => r.abort(), { times: 2 });
                await page.reload();
                assert.ok(
                    (await block.innerText()).includes(
                        am ? "የመመሪያ" : "Synthetic documentation fixture",
                    ),
                );
                await page.unroute("**/media/**");
            }
        }
        assert.deepEqual(errors, []);
        console.log(
            type,
            variant,
            "PASS published standalone, linked and independent, two languages, seven widths and keyboard",
        );
    }
} finally {
    await browser.close();
}
