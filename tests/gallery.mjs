import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local data");
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const account = () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
});
const viewer = account();
const brand = execFileSync("php", ["tests/seed-staff.php", "matrix"], {
    input: JSON.stringify([viewer, account()]),
    encoding: "utf8",
}).trim();
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const page = await browser.newPage({
        viewport: { width: 1280, height: 920 },
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (e) => {
        console.log(e.message);
        errors.push(e.message);
    });
    await page.goto(origin + "/admin/brands/" + brand + "/gallery");
    await page.getByLabel("Email address").fill(viewer.email);
    await page.getByLabel("Password", { exact: true }).fill(viewer.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const choose = (label, v) =>
        page.getByRole("combobox", { name: label }).selectOption(v);
    await page
        .getByRole("heading", { name: "Start with something you can see." })
        .waitFor();
    await page
        .getByRole("button", { name: "Detailed preview", exact: true })
        .click();
    await page.getByRole("heading", { name: "Module gallery" }).waitFor();
    const catalogue = JSON.parse(
        readFileSync("contracts/module_catalogue.json"),
    ).modules;
    const passed = readFileSync("validation/VARIANTS.csv", "utf8")
        .split(/\r?\n/)
        .filter((s) => s.split(",")[4] === "PASS");
    const requests = [];
    page.on("request", (r) => {
        if (r.method() !== "GET" || !r.url().startsWith(origin + "/"))
            requests.push(r.method());
    });
    let count = 0;
    for (const m of catalogue) {
        await choose("Module family", m.id);
        for (const { key } of m.variants) {
            await choose("Layout variant", key);
            const status = await page
                .getByRole("status")
                .filter({ hasText: m.id + " · " + key + " ·" })
                .innerText();
            assert.equal(
                status.includes("Locally qualified"),
                passed.some((row) =>
                    row.startsWith(m.id + "," + m.type_key + "," + key + ","),
                ),
            );
            for (const lang of ["en", "am"]) {
                await choose("Preview language", lang);
                await page
                    .locator(
                        '.cms[lang="' + lang + '"] .' + m.type_key + "." + key,
                    )
                    .waitFor({ state: "attached" });
                if (m.id === "M11") {
                    assert.equal(
                        await page.locator(".image_gallery .thumbnail").count(),
                        key === "carousel" ? 1 : 3,
                    );
                }
                if (m.id === "M12") {
                    const video = page.locator(".video video");
                    await page.waitForFunction(
                        () =>
                            document.querySelector(".video video")
                                ?.readyState >= 1,
                    );
                    assert.deepEqual(
                        await video.evaluate((el) => [
                            el.paused,
                            el.controls,
                            el.getAttribute("src"),
                        ]),
                        [true, true, "/sample-colours.mp4"],
                    );
                }
                if (m.id === "M13")
                    assert.equal(
                        await page.locator(".announcement p").count(),
                        2,
                    );
                if (m.id === "M07") {
                    assert.deepEqual(
                        await page
                            .locator(".payment_actions a")
                            .evaluateAll((links) => links.map((a) => a.href)),
                        [
                            "https://demo.example/deposit",
                            "https://demo.example/withdraw",
                        ],
                    );
                    assert.equal(
                        await page
                            .locator(".payment_actions a .symbol")
                            .count(),
                        2,
                    );
                    assert.match(
                        await page
                            .locator(".payment_actions a")
                            .last()
                            .innerText(),
                        lang === "am" ? /ያውጡ/ : /Withdraw/,
                    );
                }
                if (m.id === "M10") {
                    assert.equal(
                        await page
                            .locator(".rich_text h2,.rich_text .prose h3")
                            .count(),
                        2,
                    );
                    assert.match(
                        await page
                            .locator(".rich_text .prose aside p")
                            .innerText(),
                        lang === "am" ? /ውሃ/ : /water/,
                    );
                }
                assert.deepEqual(
                    errors,
                    [],
                    m.id + " " + key + " " + errors.join(" "),
                );
            }
            count++;
        }
    }
    assert.equal(count, 86);
    await choose("Module family", "M05");
    assert.equal(await page.locator(".tournament_showcase strong").count(), 3);
    assert.match(await page.locator(".prize-terms").innerText(), /ለእያንዳንዱ/);
    await choose("Module family", "M06");
    await choose("Layout variant", "horizontal_rail");
    assert.equal(await page.locator(".game_showcase .tile").count(), 8);
    await page.locator(".rail-controls button").last().click();
    await page.waitForFunction(
        () =>
            document.querySelector(".horizontal_rail .collection").scrollLeft >
            0,
    );
    await choose("Module family", "M03");
    await choose("Layout variant", "grid");
    for (const w of [320, 360, 390, 430, 768, 1024, 1440]) {
        await choose("Preview width", String(w));
        await page
            .locator(
                '.icon_navigation[data-band="' +
                    (w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop") +
                    '"]',
            )
            .waitFor();
        assert.equal(
            await page.locator(".cms").evaluate((el) => el.clientWidth),
            w,
        );
    }
    await choose("Preview width", "768");
    await page.getByLabel("Text color").fill("#345678");
    assert.equal(
        await page
            .locator(".icon_navigation")
            .evaluate((el) => getComputedStyle(el).color),
        "rgb(52, 86, 120)",
    );
    await page.getByRole("button", { name: "Reset style" }).click();
    assert.notEqual(
        await page
            .locator(".icon_navigation")
            .evaluate((el) => getComputedStyle(el).color),
        "rgb(52, 86, 120)",
    );
    if (process.env.KEMER_SCREENSHOT)
        await page.screenshot({
            path: process.env.KEMER_SCREENSHOT,
            mask: [page.getByText(/@example\.org/)],
        });
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log(
        "Viewer gallery PASS · 28 families, 86 layouts, two languages, status matched register, M05 terms and tiers, M06 rail, M07 separate targets, M10 headings and callout, M11 thumbnails, M12 silent clip, M13 notices, M03 seven widths, text color and reset. No writes or external requests.",
    );
} finally {
    await browser.close();
}
