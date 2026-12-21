import { delivery } from "./delivery.mjs";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use a disposable local database and set KEMER_TEST_LOCAL=yes");
const email = randomUUID() + "@example.org",
    password = randomUUID();
execFileSync("php", ["artisan", "cms:owner", email, "Test"], {
    input: password + "\n",
    stdio: ["pipe", "ignore", "ignore"],
});
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const session = await browser.newContext({
        viewport: { width: 390, height: 844 },
    });
    const page = await session.newPage();
    page.on("pageerror", (e) => console.error(e.message));
    page.on("response", async (r) => {
        if (r.status() >= 400 && r.status() !== 401)
            console.log(r.url(), r.status(), (await r.text()).slice(0, 180));
    });
    page.on("dialog", (d) => {
        console.log(d.message());
        d.dismiss();
    });
    page.setDefaultTimeout(20000);
    const button = (name) =>
        page.getByRole("button", { name, exact: true }).first().click();
    const label = (text) => page.getByLabel(text, { exact: true });
    await page.goto("http://127.0.0.1:8000/");
    await label("Email address").fill(email);
    await label("Password").fill(password);
    await button("Sign in");
    await button("Set up authenticator");
    const secret = await page.locator("code").innerText();
    const otp = execFileSync(
        "php",
        [
            "-r",
            'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
        ],
        { input: secret, encoding: "utf8" },
    );
    await label("Authenticator code").fill(otp);
    await button("Verify");
    await page.getByText("Save your recovery codes").waitFor();
    assert.equal(await page.locator("code").count(), 8);
    await page.getByRole("link", { name: "Continue to studio" }).click();
    console.log(
        "Owner sign-in, authenticator setup and eight recovery codes passed",
    );
    await label("Brand name").fill("Local QA");
    await button("Create brand");
    await button("Create page");
    await label("Name").fill("Home");
    await button("Create draft");
    await button("+ Hero banner");
    await label("Headline * · en").fill("A published heading");
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    await button("Page settings");
    await page
        .locator("label")
        .filter({ hasText: /^Footer/ })
        .locator("select")
        .selectOption("none");
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    await button("Preview");
    await page.getByText("Open private snapshot", { exact: false }).waitFor();
    await button("Revoke");
    await button("Review release");
    await button("Close");
    await page
        .getByText("A published heading", { exact: true })
        .first()
        .waitFor();
    await button("Review release");
    await button("Confirm publication");
    await page
        .getByText("published", { exact: true })
        .waitFor({ timeout: 20000 });
    await button("Pages");
    await button("Embed");
    const direct = await page
        .getByText("Open published content")
        .getAttribute("href");
    const snippet = await label("Automatic height").inputValue();
    await delivery(page, snippet);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(direct);
    await page.getByRole("heading", { name: "A published heading" }).waitFor();
    await page.route("**/host-test", (route) =>
        route.fulfill({
            contentType: "text/html",
            body: '<div style="width:320px">' + snippet + snippet + "</div>",
        }),
    );
    await page.addInitScript(() => {
        const handlers = new Set(),
            add = window.addEventListener,
            remove = window.removeEventListener;
        window.activeListeners = () => handlers.size;
        window.addEventListener = function (type, fn, ...rest) {
            if (type === "message") handlers.add(fn);
            return add.call(this, type, fn, ...rest);
        };
        window.removeEventListener = function (type, fn, ...rest) {
            if (type === "message") handlers.delete(fn);
            return remove.call(this, type, fn, ...rest);
        };
        add.call(window, "message", (event) => {
            if (event.data?.type === "frame.resize")
                window.lastResize = event.data;
        });
    });
    await page.goto("http://127.0.0.1:8000/host-test");
    await page.waitForFunction(
        () =>
            document.querySelectorAll("iframe").length === 2 &&
            [...document.querySelectorAll("iframe")].every(
                (f) => f.style.height !== "400px",
            ),
    );
    assert.equal(page.frames().length, 3);
    assert.equal(await page.evaluate(() => activeListeners()), 2);
    const before = await page
        .locator("iframe")
        .first()
        .evaluate((f) => f.offsetHeight);
    await page.frames()[1].evaluate(() => {
        const img = new Image();
        img.onload = () => document.getElementById("root").append(img);
        img.src =
            'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="270"/>';
    });
    await page.waitForFunction(
        (h) => document.querySelector("iframe").offsetHeight > h + 200,
        before,
    );
    const attacks = await page.evaluate(async () => {
        const frames = [...document.querySelectorAll("iframe")];
        const target = frames.find((f) =>
            f.src.includes(lastResize.instance_id),
        );
        const state = () => [
            location.href,
            ...frames.map((f) => f.style.height),
        ];
        const previous = state();
        const valid = {
            ...lastResize,
            sequence: 10000,
            payload: { height: 9999 },
        };
        for (const [origin, source, data] of [
            ["https://unapproved.example", target.contentWindow, valid],
            [location.origin, window, valid],
            [location.origin, target.contentWindow, { ...valid, version: 2 }],
            [
                location.origin,
                target.contentWindow,
                { ...valid, instance_id: "other" },
            ],
            [
                location.origin,
                target.contentWindow,
                { ...valid, channel_id: "other" },
            ],
            [location.origin, target.contentWindow, { ...valid, sequence: 0 }],
            [
                location.origin,
                target.contentWindow,
                { ...valid, payload: { height: 55555 } },
            ],
            [
                location.origin,
                target.contentWindow,
                {
                    ...valid,
                    type: "action.request",
                    payload: { action_id: "unapproved" },
                },
            ],
        ])
            window.dispatchEvent(
                new MessageEvent("message", { source, origin, data }),
            );
        await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        return [previous, state()];
    });
    assert.deepEqual(...attacks);
    console.log(
        "T-EMB-04 PASS rejected wrong origin, source, version, instance, channel, replay, excessive height and unknown action",
    );
    await page.evaluate(
        () =>
            (document.querySelector("[data-modular-cms]").dataset.locale =
                "am"),
    );
    await page.waitForFunction(
        () =>
            document.querySelector("iframe")?.contentDocument?.documentElement
                ?.lang === "am",
    );
    await page.waitForFunction(
        () => document.querySelector("iframe").style.height !== "400px",
    );
    await page.evaluate(() => {
        const el = document.querySelector("[data-modular-cms]");
        el.remove();
        setTimeout(() => document.body.append(el), 100);
    });
    await page.waitForFunction(
        () =>
            document.querySelectorAll("iframe").length === 2 &&
            [...document.querySelectorAll("iframe")].every(
                (f) => f.style.height !== "400px",
            ),
    );
    assert.equal(await page.evaluate(() => activeListeners()), 2);
    await page.evaluate(() =>
        window[Symbol.for("modular-cms:" + location.origin)].destroy(),
    );
    assert.equal(await page.evaluate(() => activeListeners()), 0);
    assert.equal(await page.locator("iframe").count(), 0);
    assert.equal(await page.locator("[data-modular-cms] a:visible").count(), 2);
    const nojs = await browser.newPage({ javaScriptEnabled: false });
    await nojs.route("**/fallback", (r) =>
        r.fulfill({
            contentType: "text/html",
            body: "<main>Host</main>" + snippet,
        }),
    );
    await nojs.goto("http://127.0.0.1:8000/fallback");
    assert.equal(await nojs.locator("main").innerText(), "Host");
    assert.equal(await nojs.locator("a").getAttribute("href"), direct);
    await nojs.locator("a").click();
    assert.equal(nojs.url(), direct);
    await nojs.close();
    console.log(
        "T-EMB-02 and T-EMB-08 PASS remount, teardown, fallback and host root preserved",
    );
    console.log(
        "PASS login, brand, draft, autosave, queue, standalone, 2 frames, resize and remount",
    );
} finally {
    await browser.close();
}
