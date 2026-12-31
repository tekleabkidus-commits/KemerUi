// What the promo pop-up, the widget and Redeem do on another website. `kemer`
// says where Kemer UI is and changes what is live there, so that these checks
// run against the real application and need nothing else of it.
import assert from "node:assert/strict";
import { betting } from "./promo-site.mjs";

const overlay = "#kemerPromoOverlay";
const visible = (page) =>
    page.evaluate((id) => document.querySelector(id)?.style.opacity === "1", overlay);
const opens = (page) =>
    page
        .waitForFunction((id) => document.querySelector(id)?.style.opacity === "1", overlay, {
            timeout: 12000,
        })
        .then(
            () => true,
            () => false,
        );
const look = (page) =>
    page.evaluate(() => ({
        host: [...document.querySelectorAll(".layer")].some(
            (el) => getComputedStyle(el).visibility === "visible",
        ),
        locked: getComputedStyle(document.body).overflowY === "hidden",
        wrong: !!window.wrong,
        closed: window.closed_ || 0,
        flash: window.flash,
        away: window.away,
        moved: location.href !== window.first,
        kept: document.querySelectorAll("[data-kemer-hide]").length,
        plays: window.plays,
    }));
const game = (page) => page.click("#game", { timeout: 3000 });
const promo = (page) => page.frameLocator(overlay + " iframe");

/** The pop-up code on a website that shows its own pop-up on every visit. */
export async function checkPopup({ browser, kemer, port, passed, picture }) {
    const options = { popup: kemer.popup };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    const failures = [];
    // Many small visits. A few at a time keeps slow machines honest.
    const jobs = [];
    const visit = (
        name,
        steps,
        { kind = "plain", width = 1280, touch, first = 900, unclosed, slow } = {},
    ) =>
        jobs.push(async () => {
            const context = await browser.newContext({
                viewport: { width, height: 800 },
                hasTouch: !!touch,
            });
            if (slow)
                await context.route(kemer.address + "/state", async (route) => {
                    await new Promise((done) => setTimeout(done, slow));
                    await route.continue();
                });
            const page = await context.newPage();
            page.on("pageerror", (error) => failures.push(name + ": " + error.message));
            try {
                await page.goto(site + "?kind=" + kind);
                if (!unclosed)
                    await page.waitForFunction(() => window.closed_ > 0, null, { timeout: 8000 });
                await page.waitForTimeout(first);
                const clean = (state) =>
                    assert.deepEqual(
                        [
                            state.host,
                            state.locked,
                            state.wrong,
                            state.flash,
                            state.away,
                            state.moved,
                        ],
                        [false, false, false, 0, 0, false],
                        name + " " + JSON.stringify(state),
                    );
                clean(await look(page));
                assert.equal(await visible(page), false, name + ": opened by itself");
                await steps(page);
                const after = await look(page);
                clean(after);
                if (!unclosed) assert.equal(after.kept, 0, name + ": a layer stays hidden");
            } catch (error) {
                await picture?.(page, "popup-failure");
                failures.push(name + ": " + error.message);
            }
            await context.close();
        });
    const all = async (text) => {
        const queue = jobs.splice(0);
        await Promise.all(
            Array.from({ length: 4 }, async () => {
                while (queue.length) await queue.shift()();
            }),
        );
        assert.deepEqual(failures, []);
        passed(text);
    };
    const opened = async (page) => {
        await game(page);
        assert.ok(await opens(page), "the promo did not open");
        assert.equal((await look(page)).plays, 1, "the first tap was lost");
    };
    const closes = (how) => async (page) => {
        await opened(page);
        await how(page);
        await page.waitForTimeout(250);
        assert.equal(await page.locator(overlay).count(), 0, "still open");
        await game(page);
        await page.waitForTimeout(800);
        assert.equal(await page.locator(overlay).count(), 0, "opened again");
        assert.equal((await look(page)).plays, 2);
    };
    const quiet = async (page) => {
        await game(page);
        await page.waitForTimeout(700);
        await page.mouse.move(400, 400);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(1200);
        assert.equal(await page.locator(overlay).count(), 0, "a pop-up opened without a promo");
    };

    await kemer.live("POPUP101");
    visit(
        "X",
        closes((page) => page.click(overlay + " button")),
    );
    visit(
        "X on a phone",
        closes((page) => page.tap(overlay + " button")),
        { width: 390, touch: true },
    );
    visit(
        "a tap outside",
        closes((page) => page.mouse.click(20, 400)),
    );
    visit(
        "a tap outside on a phone",
        closes((page) => page.touchscreen.tap(195, 3)),
        { width: 390, touch: true },
    );
    visit(
        "Esc",
        closes((page) => page.keyboard.press("Escape")),
    );
    visit(
        "Esc after a tap in the promo",
        closes(async (page) => {
            await promo(page).locator("h3").click();
            await page.keyboard.press("Escape");
        }),
    );
    await all("the pop-up closes by X, a tap outside and Esc, on a phone and a computer");

    visit(
        "a tap before Kemer UI has answered",
        closes((page) => page.keyboard.press("Escape")),
        { slow: 3000 },
    );
    visit("scroll opens it", async (page) => {
        await page.mouse.move(600, 500);
        await page.mouse.wheel(0, 400);
        assert.ok(await opens(page));
        assert.equal(await promo(page).locator(".code").innerText(), "POPUP101");
    });
    visit("nobody taps", async (page) => {
        await page.waitForTimeout(3500);
        assert.equal(await page.locator("iframe").count(), 0);
        assert.match(await page.evaluate(() => document.body.innerText), /PAGE-TEXT/);
    });
    visit("typing goes on", async (page) => {
        await page.click("#search");
        await page.keyboard.type("abc");
        await page.waitForTimeout(900);
        assert.equal(await visible(page), false);
        await game(page);
        assert.ok(await opens(page));
    });
    visit("a window that the tap opened comes first", async (page) => {
        await page.click("#login");
        await page.waitForTimeout(900);
        assert.equal(await visible(page), false);
        await page.click("#signin-x");
        assert.ok(await opens(page));
    });
    visit("the website opens its pop-up again", async (page) => {
        await page.evaluate(() => window.openPopup());
        await page.waitForFunction(() => window.closed_ === 2);
        await game(page);
        assert.ok(await opens(page));
        assert.equal(await page.locator(overlay).count(), 1);
    });
    await all(
        "it opens after the first tap or scroll, never by itself, and leaves the page as it is",
    );

    for (const kind of ["icon", "aria", "wrap", "beside", "nested", "late"])
        visit("own pop-up: " + kind, opened, { kind });
    visit("own pop-up without X", opened, { kind: "none", first: 4200, unclosed: true });
    await all("the website's own pop-up is hidden and closed at once, wherever its X is");

    await kemer.none();
    for (const kind of ["plain", "beside", "late"]) visit("no promo: " + kind, quiet, { kind });
    visit("no promo on a phone", quiet, { width: 390 });
    visit("no promo and no X", quiet, { kind: "none", first: 4200, unclosed: true });
    await all("without a live code nothing opens and nobody sees an empty pop-up");

    await kemer.live("POPUP102");
    options.popup = kemer.popup.replaceAll(kemer.address, "http://localhost:9");
    visit("Kemer UI is not there", quiet);
    await all("when Kemer UI cannot be reached the website stays as it is");
    options.popup = kemer.popup;

    const player = await browser.newContext({ viewport: { width: 390, height: 780 } });
    const page = await player.newPage();
    const again = async () => {
        await page.goto(site);
        await page.waitForFunction(() => window.closed_ > 0);
        await page.waitForTimeout(700);
        await game(page);
    };
    await kemer.live("POPUP103", { popup: "new_code" });
    await again();
    assert.ok(await opens(page));
    // Drawn at the moment that it shows, and not a little later.
    assert.ok((await page.screenshot()).length > 40000, "the pop-up is empty when it shows");
    await picture?.(page, "popup-phone");
    await again();
    await page.waitForTimeout(1500);
    assert.equal(await page.locator(overlay).count(), 0, "seen twice");
    await kemer.live("POPUP104", { popup: "new_code" });
    await again();
    assert.ok(await opens(page), "a new code opens again");
    passed("once for each new code: shown, not again, and shown for the next code");

    await kemer.notice("TEST_support1");
    await again();
    assert.ok(await opens(page));
    await promo(page).locator(".pp-notice").waitFor();
    assert.equal(
        await promo(page).locator("a.red").getAttribute("href"),
        "https://t.me/TEST_support1",
    );
    assert.equal(await promo(page).locator("footer strong").innerText(), "@TEST_support1");
    await picture?.(page, "notice-phone");
    await kemer.live("POPUP105", { popup: "new_code" });
    await again();
    assert.ok(await opens(page));
    await promo(page).locator(".pp-notice").waitFor();
    await page.click(overlay + " button");
    await page.waitForTimeout(600);
    assert.equal(await page.locator(overlay).count(), 0);
    await game(page);
    assert.ok(await opens(page));
    assert.equal(await promo(page).locator(".code").innerText(), "POPUP105");
    await kemer.none();
    await again();
    assert.ok(await opens(page));
    await kemer.notice("");
    passed("the notice opens first, also without a promo, and the promo after the next tap");
    await player.close();
    server.close();
}

/** Redeem fills in the website's own form, and says only what the website said. */
export async function checkRedeem({ browser, kemer, port, passed, picture }) {
    const options = { widget: kemer.widget, script: kemer.redeem, form: {} };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await context.newPage();
    // A stand-in for the page that opens when the form cannot be filled in.
    const link = "https://redemption.example/open?code=";
    await context.route("https://redemption.example/**", (route) =>
        route.fulfill({ contentType: "text/html", body: "<h1>Redemption page</h1>" }),
    );
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await kemer.live("REDEEM1", { url: link + "{code}" });
    const widget = page.frameLocator("#block iframe[title='Promo code']");
    const press = async (form, script = kemer.redeem) => {
        Object.assign(options, { form, script });
        await page.goto(site);
        await widget.locator(".wcode").waitFor();
        // The frame and the script find each other.
        await page.waitForTimeout(1300);
        await widget.locator("[data-redeem]").click();
    };
    const result = (name) => widget.locator(".res." + name).waitFor({ timeout: 25000 });
    const sent = () => page.evaluate(() => window.sent);

    await press({ answer: "The promo code does not exist" });
    await result("load");
    await result("fail");
    assert.match(await widget.locator(".res").innerText(), /The promo code does not exist/);
    assert.deepEqual(await sent(), ["REDEEM1"]);
    assert.equal(
        await page.locator(".tb--notice-error_sub").isVisible(),
        true,
        "the website's own window stays",
    );
    assert.equal(new URL(page.url()).pathname, "/en/sport/popup/promocodes");
    await picture?.(page, "redeem-wrong");
    // The code comes back, and a second press sends it once more.
    await widget.locator("[data-redeem]").waitFor({ timeout: 15000 });
    assert.deepEqual(await sent(), ["REDEEM1"]);
    passed(
        "one press fills in the website's form and sends the code once, and the widget shows the website's answer",
    );

    await press({ answer: "Something that nobody has seen before" });
    await result("site");
    assert.deepEqual(await sent(), ["REDEEM1"]);
    await press({ answer: "Wonderful! Your bonus of 100 ETB", good: true });
    await result("site");
    assert.equal(await widget.locator(".res.ok").count(), 0);
    passed("an unknown answer is never shown as a success");

    await kemer.live("REDEEM1", {
        url: link + "{code}",
        answers: [
            { text: "The promo code does not exist", result: "fail" },
            { text: "Your bonus of", result: "ok" },
            { text: "already been used", result: "used" },
        ],
    });
    await press({ answer: "Wonderful! Your bonus of 100 ETB", good: true });
    await result("ok");
    await press({ answer: "This code has already been used" });
    await result("used");
    passed("success and already used show only for the website's own words, once they are known");

    await press({ signedOut: true });
    await result("login");
    assert.deepEqual(await sent(), []);
    assert.equal(await page.getByRole("heading", { name: "Login" }).isVisible(), true);
    passed("a player who is signed out sees the website's login, and no code is sent");

    await press({ changed: true });
    await page.waitForURL(link + "REDEEM1", { timeout: 25000 });
    passed("when the website's form has changed, the link opens instead");
    await press({}, "");
    await page.waitForURL(link + "REDEEM1");
    passed("without the script the code is copied and the link opens in the whole window");

    // Any other frame, and any other code, gets nothing.
    options.widget = kemer.widget + '<iframe id="stranger" srcdoc="<p>x</p>"></iframe>';
    await press({ answer: "The promo code does not exist" });
    await result("fail");
    await page.goto(site);
    await widget.locator(".wcode").waitFor();
    const frames = page.frames();
    const inside = frames.find((frame) => frame.url().endsWith("/widget"));
    const stranger = frames.find((frame) => frame.url() === "about:srcdoc");
    const ask = (frame, code) =>
        frame.evaluate(
            (value) => top.postMessage({ kemer: "promo-redeem", id: "x", code: value }, "*"),
            code,
        );
    await ask(stranger, "REDEEM1");
    await ask(inside, "OTHER");
    await page.evaluate(() =>
        postMessage({ kemer: "promo-redeem", id: "x", code: "REDEEM1" }, "*"),
    );
    await page.waitForTimeout(2500);
    assert.deepEqual(await sent(), []);
    assert.equal(page.url(), site);
    passed("the script ignores other frames, and codes that are not live");

    // From the pop-up, with the code that is in the pop-up itself.
    Object.assign(options, {
        widget: "",
        script: "",
        popup: kemer.popup,
        form: { answer: "The promo code does not exist" },
    });
    await kemer.live("REDEEM2", { url: link + "{code}", popup: "every_visit" });
    await page.goto(site);
    await page.waitForFunction(() => window.closed_ > 0);
    await page.waitForTimeout(700);
    await game(page);
    assert.ok(await opens(page));
    await page.waitForTimeout(1300);
    await promo(page).locator("[data-redeem]").click();
    await page.waitForFunction(() => window.sent.length === 1, null, { timeout: 15000 });
    assert.deepEqual(await sent(), ["REDEEM2"]);
    assert.equal(await page.locator(overlay).count(), 0, "the promo covers the website's window");
    await picture?.(page, "redeem-from-popup");
    passed("Redeem in the pop-up makes room for the website's own window");
    assert.deepEqual(errors, []);
    await context.close();
    server.close();
}

/** The widget stays in its place while codes come and go. */
export async function checkWidget({ browser, kemer, port, passed, picture }) {
    const server = await betting(port, { widget: kemer.widget });
    const site = "http://localhost:" + port + "/";
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const seen = [];
    context.on("response", async (response) => {
        if (response.url().startsWith(kemer.address))
            seen.push(await response.text().catch(() => ""));
    });
    // Two codes that follow each other a few seconds from now, and then nothing.
    const start = Date.now() + 9000;
    await kemer.follow([
        ["FIRST-CODE", start, start + 9000],
        ["SECOND-CODE", start + 9000, start + 18000],
    ]);
    const desktop = await context.newPage();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 800 });
    const pages = [desktop, phone];
    await Promise.all(pages.map((page) => page.goto(site)));
    const inside = (page) => page.frameLocator("#block iframe[title='Promo code']");
    await Promise.all(pages.map((page) => inside(page).locator(".k-soon .til").waitFor()));
    const next = (await Promise.all(seen)).join("\n");
    assert.ok(
        !/FIRST-CODE|SECOND-CODE/.test(next),
        "a code that has not started reached the browser",
    );
    for (const code of ["FIRST-CODE", "SECOND-CODE"]) {
        await Promise.all(
            pages.map((page) =>
                inside(page).getByText(code, { exact: true }).waitFor({ timeout: 25000 }),
            ),
        );
        const at = Date.now() - start - (code === "SECOND-CODE" ? 9000 : 0);
        assert.ok(at >= 0 && at < 6000, code + " came " + at + " ms after its time");
        if (code === "FIRST-CODE")
            assert.ok(!seen.join("\n").includes("SECOND-CODE"), "the next code came early");
        await picture?.(phone, "widget-" + code.toLowerCase());
    }
    await Promise.all(
        pages.map((page) =>
            inside(page).locator(".k-empty, .k-holiday").waitFor({ timeout: 25000 }),
        ),
    );
    assert.equal(await inside(phone).getByText("SECOND-CODE").count(), 0);
    passed(
        "an open page goes from countdown to code to next code by the server's clock, and no code travels early",
    );

    for (const width of [320, 360, 390, 430, 600, 767, 768, 1024, 1440, 1900]) {
        await desktop.setViewportSize({ width, height: 800 });
        await desktop.waitForTimeout(150);
        const size = await desktop
            .locator("#block iframe[title='Promo code']")
            .evaluate((el) => [
                el.clientWidth,
                el.clientHeight,
                document.documentElement.scrollWidth - innerWidth,
            ]);
        assert.deepEqual(size, [width, width < 768 ? 292 : 224, 0]);
    }
    passed("the widget fills the width and keeps its height at phone and desktop widths");
    await context.close();
    server.close();
}
