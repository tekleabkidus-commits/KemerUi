import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use isolated synthetic data");
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const overlay = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "hero", "load"]),
)[0];
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
function luminance(rgb) {
    const [r, g, b] = rgb.map((n) =>
        n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4,
    );
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
async function minimum(locator) {
    const color = await locator.evaluate((el) => getComputedStyle(el).color);
    assert.ok(color.startsWith("rgb("));
    const foreground = luminance(color.match(/\d+/g).map(Number));
    // Keep the actual theme and composited image. Hide only glyphs and
    // shadows, then compare against every interior pixel in the text box.
    const png = await locator.screenshot({
        style: ".banner :is(h3,p,a) { -webkit-text-fill-color: transparent !important; text-shadow:none!important; }",
    });
    const { data, info } = await sharp(png)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    let ratio = 21;
    for (let y = 6; y < info.height - 6; y++)
        for (let x = 6; x < info.width - 6; x++) {
            const i = (y * info.width + x) * 3;
            const bg = luminance([data[i], data[i + 1], data[i + 2]]);
            ratio = Math.min(
                ratio,
                (Math.max(foreground, bg) + 0.05) /
                    (Math.min(foreground, bg) + 0.05),
            );
        }
    assert.ok(info.width > 12 && info.height > 12);
    return ratio;
}
try {
    const p = await browser.newPage({
        viewport: { width: 1440, height: 960 },
        reducedMotion: "reduce",
    });
    for (const lang of ["en", "am"]) {
        await p.goto(
            origin + "/embed/modules/" + overlay.id + "?locale=" + lang,
        );
        const hero = p.locator(".hero.image_overlay");
        await hero.locator("img").evaluate((el) => el.decode());
        assert.equal(await p.locator(".cms").getAttribute("lang"), lang);
        for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
            await p.setViewportSize({ width, height: 900 });
            await hero.evaluate((el) => (el.style.fontSize = "40px"));
            await p.evaluate(() => document.fonts.ready);
            await hero.locator("img").evaluate((el) => el.decode());
            assert.ok(
                await p.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            );
            assert.ok(
                await hero
                    .locator("a")
                    .evaluateAll(
                        (links) =>
                            links.length === 2 &&
                            links.every(
                                (a) =>
                                    a.offsetWidth >= 44 && a.offsetHeight >= 44,
                            ),
                    ),
            );
            {
                await p.mouse.move(1, 1);
                await p.evaluate(() => document.activeElement?.blur());
                const ratios = [];
                for (const selector of ["h3", "p", "a.primary", "a.secondary"])
                    ratios.push(await minimum(hero.locator(selector)));
                for (const selector of ["a.primary", "a.secondary"]) {
                    const link = hero.locator(selector);
                    await link.hover();
                    ratios.push(await minimum(link));
                    await p.mouse.move(1, 1);
                    // Enter keyboard modality without activating the link.
                    await p.keyboard.press("Tab");
                    await link.focus();
                    assert.ok(
                        await link.evaluate(
                            (el) =>
                                el.matches(":focus-visible") &&
                                parseFloat(getComputedStyle(el).outlineWidth) >
                                    0,
                        ),
                    );
                    ratios.push(await minimum(link));
                    await link.blur();
                }
                console.log(
                    "M01 published image overlay at 0.65, 40px module, reduced motion",
                    lang,
                    width,
                    "heading/body/primary/secondary, primary then secondary hover/focus minimum contrast",
                    ratios.map((x) => x.toFixed(3)).join(" "),
                );
                assert.ok(ratios.every((x) => x >= 4.5));
            }
        }
    }
    console.log(
        "Seven widths, 44px link targets and viewport reflow. Local composition only.",
    );
} finally {
    await browser.close();
}
