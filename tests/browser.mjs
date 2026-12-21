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
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
    });
    page.on("pageerror", (e) => console.error(e.message));
    page.on("response", async (r) => {
        if (r.status() >= 400 && r.status() !== 401)
            console.log(r.url(), r.status(), (await r.text()).slice(0, 180));
    });
    page.on("dialog", (d) => {
        console.log(d.message());
        d.dismiss();
    });
    page.setDefaultTimeout(9000);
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
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(direct);
    await page.getByRole("heading", { name: "A published heading" }).waitFor();
    await page.route("**/host-test", (route) =>
        route.fulfill({
            contentType: "text/html",
            body: '<div style="width:320px">' + snippet + snippet + "</div>",
        }),
    );
    await page.goto("http://127.0.0.1:8000/host-test");
    await page.waitForFunction(
        () =>
            document.querySelectorAll("iframe").length === 2 &&
            [...document.querySelectorAll("iframe")].every(
                (f) => f.style.height !== "400px",
            ),
    );
    assert.equal(page.frames().length, 3);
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
    console.log(
        "PASS login, brand, draft, autosave, queue, standalone, 2 frames, resize and remount",
    );
} finally {
    await browser.close();
}
