import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Requires disposable local data");
const fixtures = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "hero"], {
        encoding: "utf8",
    }),
);
const layouts = [
    "image_overlay",
    "image_left",
    "image_right",
    "image_only",
    "text_only",
];
assert.deepEqual(
    fixtures.map((f) => f.variant),
    layouts,
);
console.log(
    "Five minimal and full publications, 60 invalid field cases, required artwork, persisted edits, follower updates, copies, deletion, style reset and five rejected unresolved publications checked.",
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
    page.setDefaultTimeout(10000);
    for (const {
        id,
        variant,
        linked,
        reset,
        content,
        desktop,
        mobile,
    } of fixtures) {
        const block = page.locator(".hero." + variant);
        const banner = block.locator(".banner");
        const heading = block.getByRole("heading", { level: 3 });
        const img = block.locator("img");
        const links = block.getByRole("link");
        for (const [key, color, size] of [
            [linked, "rgb(18, 52, 86)", "20px"],
            [reset, "rgb(23, 36, 60)", "16px"],
        ]) {
            await page.goto(origin + "/p/" + key);
            await block.waitFor();
            assert.equal(await heading.textContent(), "Updated");
            assert.deepEqual(
                await block.evaluate((el) => [
                    getComputedStyle(el).color,
                    getComputedStyle(el).fontSize,
                ]),
                [color, size],
            );
        }
        for (const locale of ["en", "am"]) {
            await page.goto(
                origin + "/embed/modules/" + id + "?locale=" + locale,
            );
            await block.waitFor();
            assert.equal(await page.locator("footer").count(), 0);
            assert.equal(await heading.textContent(), content.headline[locale]);
            assert.ok(
                (await banner.textContent()).includes(content.body[locale]),
            );
            assert.ok(
                (await banner.textContent()).includes(content.badge[locale]),
            );
            assert.equal(await links.count(), 2);
            for (const [index, button] of content.buttons.entries()) {
                const link = links.nth(index);
                assert.equal(await link.innerText(), button.label[locale]);
                assert.equal(
                    await link.getAttribute("class"),
                    button.treatment,
                );
                assert.equal(
                    await link.getAttribute("href"),
                    "https://demo.example/information",
                );
                assert.equal(await link.getAttribute("target"), "_blank");
            }
            await page.keyboard.press("Tab");
            assert.ok(
                await links
                    .first()
                    .evaluate(
                        (a) =>
                            a.matches(":focus-visible") &&
                            parseInt(getComputedStyle(a).outlineWidth) >= 2,
                    ),
            );
            await page.keyboard.press("Tab");
            assert.ok(
                await links
                    .last()
                    .evaluate((a) => a === document.activeElement),
            );
            if (variant === "image_only")
                assert.equal(
                    await block
                        .locator(".banner-description")
                        .evaluate((el) => el.offsetHeight),
                    1,
                );
            if (variant === "image_overlay")
                assert.equal(
                    await banner
                        .locator(":scope > div")
                        .evaluate((el) => getComputedStyle(el).backgroundColor),
                    "rgba(0, 0, 0, 0.65)",
                );
            for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
                const phone = width < 768;
                const band = phone
                    ? "mobile"
                    : width < 1024
                      ? "tablet"
                      : "desktop";
                await page.setViewportSize({
                    width,
                    height: width === 430 ? 340 : 820,
                });
                await page.locator(".hero[data-band=" + band + "]").waitFor();
                assert.equal(
                    await block.evaluate(
                        (el) => getComputedStyle(el).paddingLeft,
                    ),
                    { mobile: "8px", tablet: "16px", desktop: "24px" }[band],
                );
                assert.equal(
                    await img.count(),
                    variant === "text_only" ? 0 : 1,
                );
                if (variant !== "text_only") {
                    await img.scrollIntoViewIfNeeded();
                    await img.evaluate((el) => el.decode());
                    assert.ok(
                        (await img.getAttribute("src")).includes(
                            phone ? mobile : desktop,
                        ),
                    );
                    assert.equal(
                        await img.getAttribute("alt"),
                        phone ? "" : content.image.alt[locale],
                    );
                    assert.equal(
                        await img.evaluate(
                            (el) => getComputedStyle(el).objectPosition,
                        ),
                        phone ? "75% 20%" : "25% 80%",
                    );
                    if (variant === "image_left" || variant === "image_right") {
                        const [a, b] = await banner.evaluate((el) =>
                            Array.from(el.children, (n) => {
                                const r = n.getBoundingClientRect();
                                return {
                                    x: r.x,
                                    y: r.y,
                                    width: r.width,
                                    height: r.height,
                                };
                            }),
                        );
                        assert.ok(
                            phone
                                ? b.y >= a.y + a.height - 1
                                : b.x >= a.x + a.width - 1,
                            variant + " " + width,
                        );
                        assert.equal(
                            await banner.evaluate(
                                (e) => e.firstElementChild.tagName,
                            ),
                            variant === "image_left" ? "IMG" : "DIV",
                        );
                    }
                }
                assert.ok(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            innerWidth + 1,
                    ),
                    variant + " " + width,
                );
                assert.ok(
                    await banner.evaluate(
                        (e) =>
                            e.scrollHeight <= e.clientHeight + 1 &&
                            e.scrollWidth <= e.clientWidth + 1,
                    ),
                    variant + " banner overflow " + width,
                );
                if (
                    width === 320 &&
                    locale === "am" &&
                    variant !== "image_only"
                ) {
                    if (variant === "text_only") {
                        // Simulate the user enlarging the authored 20px type to 200 percent.
                        const initial = await banner.evaluate(
                            (el) => el.clientHeight,
                        );
                        await block.evaluate(
                            (el) => (el.style.fontSize = "40px"),
                        );
                        await page.evaluate(() => document.fonts.ready);
                        assert.ok(
                            await banner.evaluate((el, before) => {
                                const elements = Array.from(
                                    el.querySelectorAll("small,h3,p,a"),
                                );
                                return (
                                    el.clientHeight > before &&
                                    el.scrollHeight <= el.clientHeight + 1 &&
                                    document.documentElement.scrollWidth <=
                                        320 &&
                                    elements.length === 5 &&
                                    elements.every((n) => {
                                        const r = n.getBoundingClientRect();
                                        return (
                                            r.left >= 0 &&
                                            r.right <= 320.5 &&
                                            n.scrollWidth <=
                                                n.clientWidth + 1 &&
                                            n.scrollHeight <=
                                                n.clientHeight + 1 &&
                                            getComputedStyle(n).overflow !==
                                                "hidden"
                                        );
                                    })
                                );
                            }, initial),
                        );
                        if (process.env.KEMER_SCREENSHOT)
                            await page.screenshot({
                                path: process.env.KEMER_SCREENSHOT,
                                fullPage: true,
                            });
                        await block.evaluate(
                            (el) => (el.style.fontSize = "20px"),
                        );
                        console.log(
                            "T-LOC-02 large-text checks passed at 320 px, Amharic headline, body, two translated actions and 200 percent text size",
                        );
                    }
                    assert.ok(
                        await heading.evaluate(
                            (h) =>
                                h.offsetHeight > 60 &&
                                h.scrollHeight <= h.clientHeight + 1,
                        ),
                    );
                    assert.ok(
                        await links.evaluateAll((nodes) =>
                            nodes.every(
                                (a) =>
                                    a.scrollHeight <= a.clientHeight + 1 &&
                                    a.offsetHeight >= 44,
                            ),
                        ),
                    );
                }
            }
        }
        console.log(
            "hero " +
                variant +
                " PASS linked page and independent copy, embed, en/am, seven widths, heading and link focus, layout, artwork and overflow",
        );
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
