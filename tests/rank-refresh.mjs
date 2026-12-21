import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import assert from "node:assert/strict";

if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Local only");
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const seed = spawn("php", ["tests/seed-families.php", "rankings", "refresh"], {
    stdio: ["pipe", "pipe", "inherit"],
});
try {
    const [line] = await once(createInterface({ input: seed.stdout }), "line");
    const fixtures = JSON.parse(line);
    const pages = [];
    for (const f of fixtures)
        for (const lang of ["en", "am"]) {
            const page = await browser.newPage({
                viewport: { width: 360, height: 800 },
            });
            const now = Date.now();
            await page.clock.install({ time: now - 1000 });
            await page.clock.pauseAt(now);
            await page.goto(
                origin +
                    (lang === "en"
                        ? "/p/" + f.linked
                        : "/embed/modules/" + f.id) +
                    "?locale=" +
                    lang,
            );
            const rows = page.getByRole("listitem");
            await rows.first().waitFor();
            await page.keyboard.press("Tab");
            await page.keyboard.press("ArrowDown");
            assert.equal(
                await page.locator(":focus").getAttribute("data-item"),
                "entry_2",
            );
            page.on("response", (r) => {
                if (r.url().includes("status/"))
                    console.log("status", r.status());
            });
            pages.push({ page, f, lang, rows });
        }
    const done = once(seed, "exit");
    seed.stdin.end("publish\n");
    assert.equal((await done)[0], 0);
    for (const { page, f, lang, rows } of pages) {
        const updated = page.waitForResponse((r) => r.url() === page.url());
        await page.clock.fastForward(90000);
        assert.equal((await updated).status(), 200);
        await rows
            .nth(4)
            .getByText("5. Walker 2", { exact: true })
            .waitFor({ timeout: 5000 });
        assert.equal(
            await page.locator(":focus").getAttribute("data-item"),
            "entry_2",
        );
        await page.keyboard.press("ArrowUp");
        assert.equal(
            await page.locator(":focus").getAttribute("data-item"),
            "entry_5",
        );
        console.log(
            f.variant,
            lang,
            "AT-M21-03 focused record retained at row five after manual republication, arrow navigation followed new order",
        );
        await page.close();
    }
} finally {
    seed.kill();
    await browser.close();
}
