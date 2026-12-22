import { controlContrast } from "./control-contrast.mjs";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local data");
const layout = process.argv[2] || "stacked";
assert.ok(["stacked", "two_column", "compact"].includes(layout));
const fixture = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "forms", layout], {
        encoding: "utf8",
    }),
);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
// Limit enabling submissions to one temporary loopback server, leaving .env unchanged.
const server = spawn(
    "php",
    [
        "-S",
        "127.0.0.1:0",
        "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
    ],
    {
        cwd: "public",
        env: {
            ...process.env,
            CMS_FORMS_ENABLED: "true",
            CACHE_STORE: "array",
            APP_DEBUG: "false",
        },
        stdio: ["ignore", "ignore", "pipe"],
    },
);
try {
    const origin = await new Promise((resolve, reject) => {
        const timeout = setTimeout(
            () => reject(Error("Local form server did not start")),
            10000,
        );
        server.on("exit", () => reject(Error("Form server exited")));
        server.stderr.on("data", (line) => {
            const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
            if (url) {
                clearTimeout(timeout);
                resolve(url);
            }
        });
    });
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
    });
    const path = "/public/v1/forms/" + fixture.form + "/submissions";
    const calls = [];
    let stale = false;
    page.setDefaultTimeout(15000);
    // Inject a transport error after the actual server has committed the first success.
    await page.addInitScript((endpoint) => {
        const send = window.fetch.bind(window);
        window.fetch = async (...args) => {
            const response = await send(...args);
            if (
                response.url.endsWith(endpoint) &&
                response.status === 202 &&
                !window.lostReceipt &&
                document.documentElement.lang === "en"
            ) {
                window.lostReceipt = await response.json();
                throw new TypeError("Simulated connection loss");
            }
            return response;
        };
    }, path);
    await page.route("**" + path, async (route) => {
        const body = route.request().postDataJSON();
        assert.equal(
            route.request().headers()["idempotency-key"],
            body.submission_id,
        );
        if (calls.length === 0) {
            const sending = page.locator(".form button:disabled");
            await sending.waitFor();
            console.log("Sending (disabled)", await controlContrast(sending));
        }
        calls.push(body);
        if (stale) {
            await route.continue({
                postData: JSON.stringify({
                    ...body,
                    form_revision_id: "retired_revision",
                }),
            });
        } else if (calls.length === 1 || calls.length === 4) {
            // Tamper with a select key in transit. The real endpoint must refuse it.
            await route.continue({
                postData: JSON.stringify({
                    ...body,
                    fields: { ...body.fields, topic: "unknown" },
                }),
            });
        } else await route.continue();
    });
    const visit = async (lang) => {
        await page.goto(origin + "/p/" + fixture.id + "?locale=" + lang);
        assert.equal(await page.locator("html").getAttribute("lang"), lang);
        await page.locator(".form." + layout + " form").waitFor();
        const topic = page.locator("select[name=topic]");
        await topic.selectOption({
            label: lang === "am" ? "አጠቃላይ" : "General example",
        });
        assert.equal(await topic.inputValue(), "general");
        await page.getByRole("checkbox").check();
    };
    const send = async () => {
        const result = page.waitForResponse((r) => r.url().endsWith(path));
        await page.locator(".form form button").press("Enter");
        return await result;
    };
    async function rejected(lang) {
        await visit(lang);
        const am = lang === "am";
        assert.equal((await send()).status(), 422);
        await page
            .getByRole("alert")
            .filter({ hasText: am ? /አልተላከም/ : /Not sent/ })
            .waitFor();
        assert.equal(
            await page
                .getByText(
                    am ? "ተቀብለናል" : "Synthetic submission acknowledgement",
                )
                .count(),
            0,
        );
        const invalid = page.locator("[aria-invalid=true]");
        await invalid.waitFor();
        const summary = page.getByRole("group", {
            name: am ? "መልሶችዎን ይከልሱ" : "Review your answers",
        });
        assert.ok(
            await summary.evaluate((el) => el === document.activeElement),
        );
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
        assert.deepEqual(
            await invalid.evaluate((el) => [
                el.name,
                el === document.activeElement,
                document.getElementById(el.getAttribute("aria-describedby"))
                    ?.textContent,
            ]),
            ["topic", true, am ? "ይህን መልስ ይመልከቱ።" : "Review this answer."],
        );
        console.log(
            lang,
            "Focused invalid option",
            await controlContrast(invalid),
        );
        await page
            .locator(".form." + layout)
            .evaluate((el) => (el.style.fontSize = "40px"));
        await page.evaluate(() => document.fonts.ready);
        for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            assert.ok(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
                layout + " " + lang + " overflow at " + width,
            );
            assert.ok(
                await invalid.evaluate((el) => el === document.activeElement),
            );
        }
        console.log(
            layout,
            lang,
            "focused summary to rejected option with localized description. Seven widths with 40px module text.",
        );
    }
    await rejected("en");
    console.log(
        "M26 keyboard: focused summary linked to rejected option and referenced a visible field error. Assistive technology pending.",
    );
    console.log(
        "AT-M26-01 PASS rejected unknown option with HTTP 422, visible error and no success message",
    );
    assert.equal((await send()).status(), 202);
    await page.waitForFunction(() => !!window.lostReceipt);
    await page
        .getByRole("alert")
        .filter({ hasText: /Receipt unconfirmed/ })
        .waitFor();
    const retry = await send();
    assert.equal(retry.status(), 202);
    assert.deepEqual(
        await page.evaluate(() => window.lostReceipt),
        await retry.json(),
    );
    assert.deepEqual(calls[1], calls[2]);
    await page.getByText("Synthetic submission acknowledgement").waitFor();
    console.log(
        "AT-M26-02 PASS lost response after durable acceptance, unchanged retry body and key, identical receipt and single acknowledgement",
    );
    await rejected("am");
    const accepted = await send();
    assert.equal(accepted.status(), 202);
    await page.getByText("ተቀብለናል").waitFor();
    assert.equal(calls[2].fields.topic, "general");
    assert.equal(calls[4].fields.topic, calls[2].fields.topic);
    assert.notEqual(calls[2].submission_id, calls[4].submission_id);
    stale = true;
    for (const lang of ["am", "en"]) {
        await visit(lang);
        const conflict = await send();
        assert.equal(conflict.status(), 409);
        assert.match(conflict.headers()["content-type"], /^application\/json/);
        const error = await conflict.json();
        assert.equal(error.request_id, conflict.headers()["x-request-id"]);
        await page
            .getByRole("alert")
            .filter({ hasText: lang === "am" ? /ተቀይሯል/ : /Reload and review/ })
            .waitFor();
        assert.equal(
            await page.locator("select[name=topic]").inputValue(),
            "general",
        );
        assert.ok(await page.getByRole("checkbox").isChecked());
    }
    console.log(
        "Both locales rejected a stale revision with 409, retained answers and requested review.",
    );
    const count = execFileSync(
        "php",
        [
            "-r",
            'require "vendor/autoload.php"; $app=require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); echo Illuminate\\Support\\Facades\\DB::table("submissions")->whereForm($argv[1])->count();',
            fixture.form,
        ],
        { encoding: "utf8" },
    );
    assert.equal(count, "2");
    console.log(
        "T-FORM-02 browser check passed for English and Amharic select labels with the same key. Two logical submissions produced two stored receipts.",
    );
} finally {
    server.kill();
    await browser.close();
}
