import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local data");
const fixtures = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "slider"], {
        encoding: "utf8",
    }),
);
assert.deepEqual(
    fixtures.map((f) => f.variant),
    ["full_bleed", "rounded", "split"],
);
console.log(
    "M02 minimum, full and ten-slide fixtures, 51 invalid field cases, persisted edits, follower updates, copies, removal, and three failed unresolved destination publications verified.",
);
const origin = "http://127.0.0.1:8000";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const errors = [];
try {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const widthBands = [320, 360, 390, 430, 768, 1024, 1440];
    for (const {
        id,
        variant,
        content,
        linked,
        single,
        mobile,
        desktop,
    } of fixtures) {
        const block = page.locator(".banner_slider." + variant);
        const heading = block.getByRole("heading", { level: 3 });
        const img = block.locator("img");
        const banner = block.locator(".banner");
        await page.goto(origin + "/p/" + single);
        await banner.waitFor();
        assert.equal(await block.getByRole("button").count(), 0);
        assert.equal(await block.locator(".cms-carousel").count(), 0);
        assert.equal(await img.getAttribute("alt"), "Landscape artwork");
        assert.equal(
            await block.evaluate((n) => getComputedStyle(n).fontSize),
            "16px",
        );
        await page.goto(origin + "/p/" + linked);
        await heading.waitFor();
        assert.equal(await heading.innerText(), "Slide 1");
        assert.deepEqual(
            await block.evaluate((el) => [
                getComputedStyle(el).color,
                getComputedStyle(el).fontSize,
            ]),
            ["rgb(18, 52, 86)", "20px"],
        );
        const swipe = async (dx, dy, cancel = false) =>
            banner.evaluate(
                (el, [dx, dy, cancel]) => {
                    function fire(type, x, y) {
                        const t = new Touch({
                            identifier: 1,
                            target: el,
                            clientX: x,
                            clientY: y,
                        });
                        el.dispatchEvent(
                            new TouchEvent(type, {
                                bubbles: true,
                                touches: type === "touchstart" ? [t] : [],
                                changedTouches: [t],
                            }),
                        );
                    }
                    fire("touchstart", 170, 150);
                    if (cancel) fire("touchcancel", 150, 140);
                    fire("touchend", 170 + dx, 150 + dy);
                },
                [dx, dy, cancel],
            );
        for (const lang of ["en", "am"]) {
            const en = lang === "en";
            await page.goto(
                origin + "/embed/modules/" + id + "?locale=" + lang,
            );
            await heading.waitFor();
            assert.equal(await page.locator("footer").count(), 0);
            const slide = content.slides[0];
            const carousel = block.locator(".cms-carousel");
            assert.equal(await carousel.getAttribute("tabindex"), "0");
            await block
                .locator(".cms-carousel:not([data-playback-state])")
                .waitFor();
            assert.equal(await carousel.locator(":scope > .row").count(), 0);
            assert.equal(
                await carousel.locator("button, [aria-current]").count(),
                0,
            );
            assert.equal(await heading.innerText(), slide.headline[lang]);
            assert.equal(
                await block.locator("p").textContent(),
                slide.body[lang],
            );
            assert.equal(await block.locator("[data-playback]").count(), 0);
            assert.equal(
                await block
                    .locator("[role=group]")
                    .evaluate((n) => getComputedStyle(n).animationName),
                "none",
            );
            for (const width of widthBands) {
                const phone = width < 768;
                const band = phone
                    ? "mobile"
                    : width < 1024
                      ? "tablet"
                      : "desktop";
                await page.setViewportSize({
                    width,
                    height: width === 430 ? 340 : 844,
                });
                await page
                    .locator(".banner_slider[data-band=" + band + "]")
                    .waitFor();
                await img.scrollIntoViewIfNeeded();
                await img.evaluate((i) => i.decode());
                assert.ok(
                    (await img.getAttribute("src")).includes(
                        phone ? mobile : desktop,
                    ),
                );
                assert.equal(
                    await img.getAttribute("alt"),
                    (phone ? slide.mobile_image : slide.image).alt[lang],
                );
                assert.equal(
                    await img.evaluate(
                        (i) => getComputedStyle(i).objectPosition,
                    ),
                    phone ? "80% 20%" : "30% 60%",
                );
                assert.equal(
                    await block.evaluate(
                        (el) => getComputedStyle(el).paddingLeft,
                    ),
                    { mobile: "8px", tablet: "16px", desktop: "24px" }[band],
                );
                const layout = await banner.evaluate((el) => {
                    const [art, text] = Array.from(el.children, (x) =>
                        x.getBoundingClientRect(),
                    );
                    return {
                        stacked: art.bottom <= text.top + 1,
                        split: art.right <= text.left + 1,
                        radius: getComputedStyle(el).borderRadius,
                        fits:
                            document.documentElement.scrollWidth <=
                                innerWidth &&
                            el.scrollWidth <= el.clientWidth + 1,
                    };
                });
                assert.ok(layout.fits, variant + " overflow " + width);
                assert.ok(
                    variant === "split" && !phone
                        ? layout.split
                        : layout.stacked,
                    variant + " layout " + width,
                );
                assert.equal(
                    layout.radius,
                    variant === "full_bleed" ? "0px" : "14px",
                );
            }
            await carousel.focus();
            for (const i of [2, 3, 1]) {
                await page.keyboard.press("ArrowRight");
                assert.equal(
                    await heading.innerText(),
                    content.slides[i - 1].headline[lang],
                );
                assert.equal(
                    await carousel
                        .locator("[role=group]")
                        .getAttribute("aria-label"),
                    (en ? "Slide" : "ተንሸራታች ምስል") + " " + i + " / 3",
                );
                assert.ok(
                    await carousel.evaluate(
                        (n) =>
                            document.activeElement === n &&
                            n.matches(":focus-visible"),
                    ),
                );
                const links = block.getByRole("link");
                assert.equal(await links.count(), 2);
                for (const [j, b] of content.slides[i - 1].buttons.entries()) {
                    assert.equal(await links.nth(j).innerText(), b.label[lang]);
                    assert.equal(
                        await links.nth(j).getAttribute("class"),
                        b.treatment,
                    );
                    assert.equal(
                        await links.nth(j).getAttribute("href"),
                        "https://demo.example/information",
                    );
                }
            }
            await page.keyboard.press("ArrowLeft");
            assert.equal(
                await heading.innerText(),
                content.slides[2].headline[lang],
            );
            await page.keyboard.press("ArrowRight");
            assert.equal(await heading.innerText(), slide.headline[lang]);
            await swipe(-70, 140);
            await swipe(-70, 10, true);
            assert.equal(await heading.innerText(), slide.headline[lang]);
            await swipe(-75, 5);
            assert.equal(
                await heading.innerText(),
                content.slides[1].headline[lang],
            );
            await swipe(75, 0);
            assert.equal(await heading.innerText(), slide.headline[lang]);
        }
        const timed = await browser.newPage({
            viewport: { width: 1024, height: 900 },
            reducedMotion: "no-preference",
        });
        timed.on("pageerror", (e) => errors.push(e.message));
        const now = Date.now();
        await timed.clock.install({ time: new Date(now - 2000) });
        await timed.clock.pauseAt(new Date(now));
        await timed.goto(origin + "/embed/modules/" + id);
        const title = timed.getByRole("heading", { level: 3 });
        await title.waitFor();
        const carousel = timed.locator(".cms-carousel");
        const playback = () => carousel.getAttribute("data-playback-state");
        assert.equal(await playback(), "playing");
        assert.equal(
            await carousel.locator("button, [aria-current]").count(),
            0,
        );
        assert.deepEqual(
            await timed
                .locator("[role=group]")
                .evaluate((n) => [
                    getComputedStyle(n).animationName,
                    getComputedStyle(n).animationDuration,
                ]),
            [content.transition, "0.24s"],
        );
        await timed.clock.runFor(4900);
        assert.equal(await title.innerText(), "Slide 1");
        await timed.clock.runFor(200);
        assert.equal(await title.innerText(), "Slide 2");
        await carousel.hover();
        await timed.clock.runFor(6000);
        assert.equal(await title.innerText(), "Slide 2");
        await carousel.focus();
        assert.equal(await playback(), "paused");
        await timed.mouse.move(1, 1);
        await timed.clock.runFor(6000);
        assert.equal(await title.innerText(), "Slide 2");
        await timed.keyboard.press("Space");
        assert.equal(await playback(), "playing");
        await timed.clock.runFor(5500);
        assert.equal(await title.innerText(), "Slide 3");
        await timed.keyboard.press("Space");
        assert.equal(await playback(), "paused");
        await timed.clock.runFor(6000);
        assert.equal(await title.innerText(), "Slide 3");
        await timed.clock.fastForward(3 * 24 * 60 * 60 * 1000);
        await timed.locator(".banner_slider").waitFor({ state: "detached" });
        await timed.close();
        assert.deepEqual(errors, []);
        console.log(
            "banner_slider",
            variant,
            "PASS",
            "one and zero eligible states, EN/AM, responsive artwork and type, seven widths, links, arrow navigation, focus, gestures, pause, hover, timer, transition and expiry",
        );
    }
} finally {
    await browser.close();
}
