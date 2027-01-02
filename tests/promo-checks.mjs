// What the promo pop-up, the widget and Redeem do on another website. `kemer`
// says where Kemer UI is and changes what is live there, so that these checks
// run against the real application and need nothing else of it.
import assert from "node:assert/strict";
import { travels } from "./kick.mjs";
import { betting } from "./promo-site.mjs";

const overlay = "#kemerPromoOverlay";
/** What the real website says: a window after a code that works, and one line for every failure. */
const WON = "You won {0} free spins in the slot game {1}";
const MISSING = "The promo code does not exist";
const answers = [
    { text: MISSING, result: "fail" },
    { text: "Your bonus of", result: "ok" },
    { text: "already been used", result: "used" },
    { text: "has expired", result: "expired" },
];
const visible = (page) =>
    page.evaluate((id) => document.querySelector(id)?.style.opacity === "1", overlay);
const opens = (page) =>
    page
        .waitForFunction((id) => document.querySelector(id)?.style.opacity === "1", overlay, {
            // As long as the pop-up itself waits for a slow answer, and a little more.
            timeout: 20000,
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
            // What Kemer UI was asked and when it answered, for a visit that goes wrong.
            const began = Date.now();
            const heard = [];
            const hear = (request, end) => {
                if (request.url().startsWith(kemer.address))
                    heard.push(
                        `${Date.now() - began} ms ${request.url().slice(kemer.address.length)} ${end}`,
                    );
            };
            page.on("request", (request) => hear(request, "asked"));
            page.on("response", (response) => hear(response.request(), response.status()));
            page.on("requestfailed", (request) => hear(request, request.failure()?.errorText));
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
                failures.push(name + ": " + error.message + " [" + heard.join(", ") + "]");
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

    // Two times for each player, and then not again in these hours. The website
    // may have an old script: the pop-up itself keeps the count.
    await kemer.rules({ popup_times: 2, popup_hours: 12 });
    await kemer.live("POPUP-TWICE", { popup: "times" });
    for (const time of ["first", "second"]) {
        await again();
        assert.ok(await opens(page), "it does not open the " + time + " time");
        await page.click(overlay + " button");
    }
    const shut = async (why) => {
        await again();
        await page.waitForTimeout(2500);
        assert.equal(await visible(page), false, why);
    };
    await shut("it opens a third time");
    await kemer.live("POPUP-NEXT", { popup: "times" });
    await again();
    assert.ok(await opens(page), "a new code starts a new count");
    await kemer.live("POPUP-OFF", { popup: "never" });
    await shut("it opens while it is off");
    passed("two times for each player, again for a new code, and never while the pop-up is off");

    // An announcement by itself: the button is one full link, and the pop-up is
    // only as tall as what is in it.
    await kemer.none();
    await kemer.notice("https://t.me/TEST_support1");
    await again();
    assert.ok(await opens(page));
    await promo(page).locator(".an h3").waitFor();
    assert.equal(
        await promo(page).locator(".anb a").getAttribute("href"),
        "https://t.me/TEST_support1",
    );
    assert.equal(await promo(page).locator(".rail").count(), 0, "one part needs no slides");
    const height = () => page.locator(".kemer-box").evaluate((box) => box.offsetHeight);
    const needs = await promo(page)
        .locator(".an")
        .evaluate((box) => box.scrollHeight);
    assert.ok(needs < 600 && Math.abs((await height()) - needs) <= 1, "taller than its note");
    await picture?.(page, "announcement-phone");
    passed("an announcement opens by itself, as tall as its note, and its button is the full link");

    // Together with a code: slides, the announcement first. The pop-up never jumps.
    await kemer.live("POPUP105", { popup: "new_code" });
    const slide = () =>
        promo(page)
            .locator(".rail")
            .evaluate((rail) => Math.round(rail.scrollLeft / rail.clientWidth));
    const next = async () => {
        await promo(page).locator("[data-go='1']").click();
        await page.waitForTimeout(700);
    };
    await again();
    assert.ok(await opens(page));
    assert.equal(await promo(page).locator(".sl").count(), 2);
    assert.equal(await promo(page).locator(".sl").first().locator(".an").count(), 1);
    assert.equal(await slide(), 0);
    const before = await height();
    await picture?.(page, "announcement-and-code");
    // This player closes it without a look at the code, so the code comes back.
    await page.click(overlay + " button");
    await page.waitForTimeout(900);
    await game(page);
    await page.waitForTimeout(900);
    assert.equal(await page.locator(overlay).count(), 0, "it opened again after X");
    await again();
    assert.ok(await opens(page));
    assert.equal(await promo(page).locator(".sl").count(), 2);
    await next();
    assert.equal(await slide(), 1);
    assert.equal(await height(), before, "the pop-up jumps between its slides");
    assert.equal(await promo(page).locator(".code").innerText(), "POPUP105");
    await picture?.(page, "announcement-and-code-2");
    // Now this code has been seen once. The announcement shows at every visit.
    await again();
    assert.ok(await opens(page));
    await promo(page).locator(".an").waitFor();
    assert.equal(await promo(page).locator(".rail").count(), 0, "a code that was seen is a slide");
    assert.equal(await promo(page).locator(".code").count(), 0);
    await kemer.live("POPUP106", { popup: "every_visit" });
    await kemer.notice("");
    await again();
    assert.ok(await opens(page));
    assert.equal(await promo(page).locator(".rail").count(), 0);
    assert.equal(await promo(page).locator(".code").innerText(), "POPUP106");
    passed("an announcement and a code are slides of one pop-up, and each keeps its own rule");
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

    await press({ answer: MISSING });
    await result("load");
    await result("fail");
    // The website's line can be wrong for a code that is taken, so players read an honest one.
    assert.match(await widget.locator(".res").innerText(), /ኮዱ አልሰራም/);
    assert.ok(!(await widget.locator(".res").innerText()).includes(MISSING));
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

    await kemer.live("REDEEM1", { url: link + "{code}", answers });
    await press({ answer: "Wonderful! Your bonus of 100 ETB", good: true });
    await result("ok");
    await page.goto(site);
    // Nobody is signed in on this made-up website, so this browser remembers it.
    await widget.locator(".fd").waitFor();
    await kemer.live("REDEEM3", { url: link + "{code}", answers });
    await press({ answer: "This code has already been used" });
    await result("used");
    passed("success and already used show only for the website's own words, once they are known");

    // The window of the website over its form means that the code worked, in any language.
    await page.evaluate(() => window.enter(10000050));
    await kemer.live("REDEEM5", { url: link + "{code}" });
    await press({ answer: "የሆነ ነገር", good: "ask" });
    await result("site");
    assert.equal(await widget.locator(".res.ok").count(), 0, "a window that asks for something");
    await press({ answer: WON, good: true });
    await result("ok");
    const said = await widget.locator(".res").innerText();
    assert.ok(/ተሳክቷል/.test(said) && !/free spins|\{0\}/.test(said), said);
    assert.deepEqual(await sent(), ["REDEEM5"]);
    assert.equal(await page.locator(".won .got").isVisible(), true, "the website's window stays");
    await picture?.(page, "redeem-won");
    await page.goto(site);
    await widget.locator(".fd").waitFor();
    await page.evaluate(() => window.leave());
    passed("the website's window after a code that works is a success, whatever its words are");

    await kemer.live("REDEEM4", { url: link + "{code}", answers });
    await press({ signedOut: true });
    await result("login");
    assert.deepEqual(await sent(), []);
    assert.equal(await page.getByRole("heading", { name: "Login" }).isVisible(), true);
    passed("a player who is signed out sees the website's login, and no code is sent");

    await press({ changed: true });
    await page.waitForURL(link + "REDEEM4", { timeout: 25000 });
    passed("when the website's form has changed, the link opens instead");
    await press({}, "");
    await page.waitForURL(link + "REDEEM4");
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
    await ask(stranger, "REDEEM4");
    await ask(inside, "OTHER");
    await page.evaluate(() =>
        postMessage({ kemer: "promo-redeem", id: "x", code: "REDEEM4" }, "*"),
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
    assert.equal(
        await page.locator(overlay).isVisible(),
        false,
        "the promo covers the website's window",
    );
    await picture?.(page, "redeem-from-popup");
    passed("Redeem in the pop-up makes room for the website's own window");
    assert.deepEqual(errors, []);
    await context.close();
    server.close();
}

/** The widget stays in its place while codes come and go. */
export async function checkWidget({ browser, kemer, port, passed, picture, features }) {
    // The widget of the features stands below it, with a line of the website after it.
    const both = kemer.widget + kemer.features + "<p id='below'>below</p>";
    const server = await betting(port, { widget: both });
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
    const other = (page) => page.locator("#block iframe[title='Features']");
    const room = async (page) => {
        const edge = (selector, side) =>
            page.locator(selector).evaluate((el, side) => el.getBoundingClientRect()[side], side);
        return (
            (await edge("#below", "top")) -
            (await edge("#block iframe[title='Promo code']", "bottom"))
        );
    };
    for (const page of pages) await other(page).contentFrame().locator(".fd section").waitFor();
    const title = (frame) => frame.locator(".fd h3").innerText();
    const opened = await Promise.all(pages.map((page) => title(other(page).contentFrame())));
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
        assert.ok(await other(phone).isVisible(), "the features show beside a code");
        assert.ok((await room(phone)) >= 292);
        if (code === "FIRST-CODE")
            assert.ok(!seen.join("\n").includes("SECOND-CODE"), "the next code came early");
        await picture?.(phone, "widget-" + code.toLowerCase());
    }
    await Promise.all(
        pages.map((page) => inside(page).locator(".fd, .k-holiday").waitFor({ timeout: 25000 })),
    );
    assert.equal(await inside(phone).getByText("SECOND-CODE").count(), 0);
    // The promo widget explains the feature now, so the other one goes, without a gap.
    for (const page of pages) {
        await inside(page).locator(".fd section").waitFor();
        await other(page).waitFor({ state: "hidden" });
        assert.ok((await room(page)) < 30, "a gap of " + (await room(page)));
    }
    // The page stayed open all the time, so its feature is still the same one.
    assert.deepEqual(await Promise.all(pages.map((page) => title(inside(page)))), opened);
    await picture?.(phone, "features-hidden");
    // A refresh brings another one each time, and none again before all the others.
    const visits = [];
    // The visits so far have begun a round already, each window for itself.
    await inside(phone)
        .locator("body")
        .evaluate(() => localStorage.clear());
    assert.ok(features > 3, features + " features are on");
    while (visits.length < features) {
        await phone.reload();
        await inside(phone).locator(".fd section").waitFor();
        visits.push(await title(inside(phone)));
        await other(phone).waitFor({ state: "hidden" });
    }
    assert.equal(new Set(visits).size, features, visits.join(", "));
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

    // The night stadium is a picture. Players load it only while it shows.
    const scenes = [];
    context.on("response", (response) => {
        const name = /\/(ucl-(?:scene|sky|sky-tall))\b/.exec(response.url())?.[1];
        if (name) scenes.push([name, response.status()]);
    });
    const now = Date.now();
    await kemer.follow([["CASH-CODE", now - 60000, now + 3600000]]);
    await phone.goto(site);
    await inside(phone).getByText("CASH-CODE", { exact: true }).waitFor();
    await other(phone).contentFrame().locator(".fd section").waitFor();
    await picture?.(phone, "features-below");
    // On a page without the promo widget it shows too, also on a day without a code.
    await kemer.none();
    await phone.goto(site);
    await other(phone).waitFor({ state: "hidden" });
    await phone.evaluate(() => document.querySelector("#block iframe").remove());
    await other(phone).contentFrame().locator(".fd section").waitFor();
    await kemer.follow([["CASH-CODE", now - 60000, now + 3600000]]);
    await phone.goto(site);
    await inside(phone).getByText("CASH-CODE", { exact: true }).waitFor();
    await phone.waitForTimeout(500);
    assert.deepEqual(scenes, []);
    await kemer.follow([["STAR-CODE", now - 60000, now + 3600000]], "ucl");
    await phone.goto(site);
    await inside(phone).getByText("STAR-CODE", { exact: true }).waitFor();
    for (let turn = 0; turn < 50 && scenes.length < 2; turn++) await phone.waitForTimeout(100);
    assert.deepEqual(scenes.sort(), [
        ["ucl-scene", 200],
        ["ucl-sky", 200],
    ]);
    await phone.waitForTimeout(300);
    await picture?.(phone, "widget-stadium");
    passed("the pictures of the night stadium load only while its design shows");
    await context.close();
    server.close();
}

/** The ball of the football designs flies on a website, in the widget and in the pop-up. */
export async function checkKick({ browser, kemer, port, passed, picture }) {
    const server = await betting(port, { script: kemer.site, widget: kemer.widget });
    await kemer.live("KICK-CODE", { popup: "every_visit" });
    for (const [design, width] of [
        ["match", 390],
        ["ucl-final", 390],
        ["ucl-knockout", 390],
        ["arsenal-happy", 390],
        ["arsenal-sad", 1280],
    ]) {
        const now = Date.now();
        await kemer.follow([["KICK-CODE", now - 60000, now + 3600000]], design);
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        await page.goto("http://localhost:" + port + "/");
        const widget = page.frameLocator("#block iframe[title='Promo code']");
        await widget.getByText("KICK-CODE", { exact: true }).waitFor();
        const ways = [await travels(widget.locator("body"))];
        await game(page);
        assert.ok(await opens(page), design + ": the pop-up did not open");
        await picture?.(page, "kick-" + design);
        ways.push(await travels(promo(page).locator("body")));
        for (const way of ways) {
            assert.equal(way.length, 1, design);
            assert.ok(way[0] > 0.15, design + ": the ball stays where it is, " + way[0]);
        }
        await page.close();
    }
    passed("the ball flies in the widget and in the pop-up, for the matches and for the clubs");
    server.close();
}

/**
 * Two bonuses beside each other, personal codes after login, and a redeemed
 * code that goes away for its player, with our button and without it.
 */
export async function checkPlayer({ browser, kemer, port, passed, picture }) {
    const HOUR = 3600000;
    const good = [WON, true];
    const options = { popup: kemer.popup, widget: kemer.widget, form: { answers: {} } };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    const errors = [];
    const sent = [];
    const visitor = async (width) => {
        const context = await browser.newContext({ viewport: { width, height: 800 } });
        context.on("request", (request) => sent.push(request.url() + " " + request.postData()));
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(error.message));
        return page;
    };
    /** A visit: the website's own pop-up is gone, and then the first tap. */
    const visit = async (page) => {
        await page.goto(site);
        await page.waitForFunction(() => window.closed_ > 0);
        await page.waitForTimeout(900);
        await game(page);
    };
    const inside = (page) => page.frameLocator("#block iframe[title='Promo code']");
    const codes = (frame) => frame.locator(".gco, .code, .wcode").allInnerTexts();
    const at = (frame) =>
        frame.locator(".rail").evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
    const settles = async (frame, i, turns = 30) => {
        for (let turn = 0; turn < turns && (await at(frame)) !== i; turn++)
            await new Promise((done) => setTimeout(done, 100));
        assert.equal(await at(frame), i);
        await new Promise((done) => setTimeout(done, 500));
    };

    // Two codes for everyone at the same time, the newest first.
    const now = Date.now();
    await kemer.live("FIRST", { popup: "every_visit", answers });
    await kemer.follow([
        ["ONE-CODE", now - 60000, now + HOUR],
        ["TWO-CODE", now - 30000, now + 2 * HOUR],
    ]);
    const guest = await visitor(390);
    await visit(guest);
    assert.ok(await opens(guest));
    const pop = promo(guest);
    assert.deepEqual(await codes(pop), ["TWO-CODE", "ONE-CODE"]);
    assert.equal(await pop.locator(".dots u").count(), 2);
    await picture?.(guest, "two-codes-phone");
    await pop.getByRole("button", { name: "Next bonus" }).click();
    await settles(pop, 1);
    assert.equal(await pop.getByRole("button", { name: "Next bonus" }).isDisabled(), true);
    await guest.waitForTimeout(3000);
    assert.equal(await at(pop), 1, "the slides moved by themselves");
    await pop.getByRole("button", { name: "Previous bonus" }).click();
    await settles(pop, 0);
    // A drag with the mouse, like a swipe.
    const drag = async (page, frame, from, to) => {
        const box = await frame.locator(".rail h3").first().boundingBox();
        await page.mouse.move(from, box.y + 5);
        await page.mouse.down();
        await page.mouse.move(to, box.y + 5, { steps: 6 });
        await page.mouse.up();
    };
    await drag(guest, pop, 300, 120);
    await settles(pop, 1);
    await guest.click(overlay + " button");
    assert.equal(await guest.locator(overlay).count(), 0);
    const widget = inside(guest);
    assert.deepEqual(await codes(widget), ["TWO-CODE", "ONE-CODE"]);
    await widget.locator(".rail").focus();
    // The widget may have moved by itself. It rests now.
    await guest.keyboard.press("ArrowLeft");
    await settles(widget, 0);
    await guest.keyboard.press("ArrowRight");
    await settles(widget, 1);
    assert.equal(await widget.locator(".dnav b").innerText(), "2/2");
    passed(
        "two codes for everyone are slides, and the pop-up moves them only by the arrows, a swipe or the keyboard",
    );

    // A swipe with a finger.
    const touch = await browser.newContext({
        viewport: { width: 390, height: 800 },
        hasTouch: true,
        isMobile: true,
    });
    const finger = await touch.newPage();
    await finger.goto(site);
    await inside(finger).locator(".rail").waitFor();
    await finger.waitForFunction(() => window.closed_ > 0);
    const rail = await inside(finger).locator(".rail").boundingBox();
    const screen = await touch.newCDPSession(finger);
    const y = rail.y + 60;
    await screen.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: 330, y }],
    });
    for (const x of [300, 240, 180, 120, 60])
        await screen.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x, y }],
        });
    await screen.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await settles(inside(finger), 1);
    await touch.close();
    passed("a finger swipes from one bonus to the next");

    // A code that is over stays in the widget, after what can still be redeemed,
    // and the slides of the widget move by themselves.
    await kemer.rules({ finished_hours: 24 });
    await kemer.live("OVER-1", { popup: "times" });
    const watch = await visitor(1280);
    await watch.goto(site);
    await inside(watch).getByText("OVER-1").waitFor({ timeout: 8000 });
    await kemer.stop("OVER-1");
    await visit(watch);
    await inside(watch).locator(".shut").getByText("ቦነሱ አልቋል").waitFor({ timeout: 8000 });
    assert.equal(await inside(watch).locator("[data-redeem]").count(), 0);
    await watch.waitForTimeout(1500);
    assert.equal(await watch.locator(overlay).count(), 0, "a pop-up opens for a code that is over");
    await picture?.(watch, "over-computer");
    await kemer.more("OVER-NEXT");
    await visit(watch);
    await inside(watch).getByText("OVER-NEXT").waitFor({ timeout: 8000 });
    assert.deepEqual(await codes(inside(watch)), ["OVER-NEXT", "OVER-1"]);
    await watch.mouse.move(2, 2);
    await watch.click(overlay + " button");
    await settles(inside(watch), 1, 130);
    await settles(inside(watch), 0, 130);
    await watch.setViewportSize({ width: 390, height: 800 });
    await settles(inside(watch), 1, 130);
    await picture?.(watch, "over-phone");
    await watch.close();
    passed("a code that is over stays in the widget, behind a new one, and the slides move");

    // Personal codes: nothing before login, and then only the player's own.
    await kemer.personal([
        ["10000001", "OWN-VIP-1", 5000, "vip", "", "ቢያንስ 100 ብር ዲፖዚት ማድረግ ያስፈልጋል"],
        ["10000002", "OWN-GIFT-2", 500, "gift"],
        ["10000002", "OWN-LOYAL-2", 1500, "gem", "መልካም ልደት!", "", now + 200 * HOUR],
    ]);
    await kemer.rules({ finished_hours: 0, redeemed_hours: 24, popup_times: 2, popup_hours: 12 });
    await kemer.live("FOR-ALL", { popup: "times", answers });
    const phone = await visitor(390);
    await phone.goto(site);
    await phone.waitForFunction(() => window.closed_ > 0);
    await phone.waitForTimeout(900);
    await game(phone);
    assert.ok(await opens(phone));
    assert.deepEqual(await codes(promo(phone)), ["FOR-ALL"]);
    await phone.click(overlay + " button");
    await phone.evaluate(() => window.enter(10000001));
    await inside(phone).locator(".y-vip").waitFor({ timeout: 8000 });
    assert.deepEqual(await codes(inside(phone)), ["OWN-VIP-1", "FOR-ALL"]);
    await game(phone);
    assert.ok(await opens(phone), "it opens after login");
    const own = promo(phone);
    assert.deepEqual(await codes(own), ["OWN-VIP-1", "FOR-ALL"]);
    assert.match(await own.locator(".gmeta").first().innerText(), /10000001/);
    const box = () =>
        phone.locator(overlay + " .kemer-box").evaluate((el) => [el.clientWidth, el.clientHeight]);
    assert.deepEqual(await box(), [370, 700]);
    assert.ok((await phone.screenshot()).length > 60000, "the pop-up is empty when it shows");
    await picture?.(phone, "personal-phone");
    await phone.setViewportSize({ width: 1280, height: 800 });
    assert.deepEqual(await box(), [920, 520]);
    await phone.waitForTimeout(400);
    await picture?.(phone, "personal-computer");
    await phone.setViewportSize({ width: 390, height: 800 });
    await phone.click(overlay + " button");
    // As often as the settings say: two times for this player, and then only the widget.
    await visit(phone);
    assert.ok(await opens(phone), "it opens a second time");
    await phone.click(overlay + " button");
    await visit(phone);
    await phone.waitForTimeout(2500);
    assert.equal(await visible(phone), false, "a personal code opens a third time");
    assert.deepEqual(await codes(inside(phone)), ["OWN-VIP-1", "FOR-ALL"]);
    await kemer.rules({ popup: "every_visit" });
    // After logout nothing of the player stays.
    await phone.evaluate(() => window.leave());
    await inside(phone).locator(".y-vip").waitFor({ state: "detached", timeout: 8000 });
    assert.deepEqual(await codes(inside(phone)), ["FOR-ALL"]);
    passed(
        "a personal code shows after login, first and as often as the settings say, and goes away at logout",
    );

    // Redeem in the pop-up: it makes room, and comes back with the answer.
    options.form.answers["OWN-VIP-1"] = good;
    await phone.evaluate(() => window.enter(10000001));
    await visit(phone);
    assert.ok(await opens(phone));
    await phone.waitForTimeout(700);
    await own.locator(".gbt[data-redeem]").click();
    await phone.waitForFunction(() => window.sent.length === 1, null, { timeout: 15000 });
    assert.equal(await phone.locator(overlay).isVisible(), false);
    assert.deepEqual(await phone.evaluate(() => window.sent), ["OWN-VIP-1"]);
    await phone.locator(overlay).waitFor({ state: "visible", timeout: 10000 });
    await own.getByText("እንኳን ደስ አለዎት!").waitFor();
    assert.equal(await phone.evaluate(() => location.pathname), "/");
    // The count leaves a few seconds after the press. A new page before that would lose it.
    for (let i = 0; i < 24 && !sent.some((one) => one.includes("step=pressed")); i++)
        await phone.waitForTimeout(250);
    await picture?.(phone, "personal-redeemed");
    await own.locator("[data-next]").click();
    await settles(own, 1);
    await phone.click(overlay + " button");
    // On another device too, and the code for everyone stays.
    const other = await visitor(1280);
    await other.goto(site);
    await other.evaluate(() => window.enter(10000001));
    await other.reload();
    await inside(other).locator(".wcode").waitFor();
    // The widget of this player keeps it, as one that is redeemed.
    const taken = inside(other).getByText("ይህን ቦነስ ወስደዋል");
    await taken.first().waitFor({ state: "attached", timeout: 10000 });
    assert.deepEqual(await codes(inside(other)), ["FOR-ALL", "OWN-VIP-1"]);
    assert.equal(await inside(other).locator("[data-redeem]").count(), 1);
    passed(
        "after Redeem the pop-up comes back with the answer, and the code is redeemed on every device",
    );

    // Typed in the website's own form, without our button.
    options.form.answers["FOR-ALL"] = good;
    await other.evaluate(() => {
        history.pushState(null, "", "/en/sport/popup/promocodes");
        dispatchEvent(new PopStateEvent("popstate"));
    });
    await other.locator('input[name="promoCode"]').fill("NOT-A-CODE");
    options.form.answers["NOT-A-CODE"] = [MISSING];
    await other.click(".tb--promo-form__cta input");
    await other.waitForTimeout(1200);
    assert.deepEqual(
        await codes(inside(other)),
        ["FOR-ALL", "OWN-VIP-1"],
        "a wrong code changes nothing",
    );
    await other.evaluate((set) => window.answer(set), options.form.answers);
    await other.locator('input[name="promoCode"]').fill("FOR-ALL");
    await other.click(".tb--promo-form__cta input");
    await inside(other).locator(".shut").nth(1).waitFor({ state: "attached", timeout: 10000 });
    await visit(other);
    await taken.nth(1).waitFor({ state: "attached", timeout: 10000 });
    await other.waitForTimeout(1500);
    assert.equal(await other.locator(overlay).count(), 0, "it opens for what is redeemed");
    assert.deepEqual(await codes(inside(other)), ["OWN-VIP-1", "FOR-ALL"]);
    assert.equal(await inside(other).locator("[data-redeem]").count(), 0);
    await picture?.(other, "redeemed-computer");
    await other.setViewportSize({ width: 390, height: 800 });
    await other.waitForTimeout(500);
    await picture?.(other, "redeemed-phone");
    await other.setViewportSize({ width: 1280, height: 800 });
    await kemer.rules({ redeemed_hours: 0 });
    await visit(other);
    await inside(other).locator(".fd").waitFor();
    assert.equal(await other.locator(overlay).count(), 0, "nothing is left to show");
    // The next player still sees it, with two codes of their own.
    await other.evaluate(() => window.enter(10000002));
    await visit(other);
    assert.ok(await opens(other));
    assert.deepEqual(await codes(promo(other)), ["OWN-GIFT-2", "OWN-LOYAL-2", "FOR-ALL"]);
    await picture?.(other, "personal-two");
    passed("a code typed in the website's own form goes away too, for that player only");

    // Refused by the website, because somebody else took it, and ended while the pop-up was open.
    options.form.answers["OWN-GIFT-2"] = [MISSING];
    await visit(other);
    assert.ok(await opens(other));
    await other.waitForTimeout(700);
    await promo(other).locator(".gbt[data-redeem]").first().click();
    await promo(other).getByText("ኮዱ አልሰራም").waitFor({ timeout: 15000 });
    await other.locator(overlay).waitFor({ state: "visible", timeout: 10000 });
    await picture?.(other, "personal-refused");
    await visit(other);
    assert.ok(await opens(other));
    assert.deepEqual(await codes(promo(other)), ["OWN-LOYAL-2", "FOR-ALL"]);
    // The widget keeps it for another try, and a try that works ends it.
    assert.deepEqual(await codes(inside(other)), ["OWN-GIFT-2", "OWN-LOYAL-2", "FOR-ALL"]);
    // A code for everyone can be one that the website doesn't know yet. It stays in
    // the widget, and the pop-up doesn't open for it again.
    options.form.answers["FOR-ALL"] = [MISSING];
    await other.evaluate(() => window.enter(10000004));
    await visit(other);
    // Another account on the same computer has its own openings.
    assert.ok(await opens(other));
    await other.click(overlay + " button");
    await inside(other).locator("[data-redeem]").click();
    await inside(other).locator(".res.fail").waitFor({ timeout: 15000 });
    await visit(other);
    await other.waitForTimeout(1500);
    assert.equal(await other.locator(overlay).count(), 0, "it opens for a code that was refused");
    assert.deepEqual(await codes(inside(other)), ["FOR-ALL"]);
    await kemer.personal([
        [
            "10000003",
            "OWN-SHORT-3",
            700,
            "gem",
            "",
            "",
            Math.ceil(Date.now() / 1000) * 1000 + 12000,
        ],
    ]);
    await other.evaluate(() => window.enter(10000003));
    await visit(other);
    assert.ok(await opens(other));
    await promo(other).getByText("የዚህ ቦነስ ጊዜ አልፏል").waitFor({ timeout: 20000 });
    await picture?.(other, "personal-ended");
    await other.waitForTimeout(1500);
    await visit(other);
    await other.waitForTimeout(1200);
    assert.deepEqual(await codes(inside(other)), ["FOR-ALL"]);
    passed("refused and ended show once, and then the pop-up is quiet");

    // A test shows to the test player alone, whatever the schedule says.
    const stop = await kemer.test("TRY-IT", "10000005");
    options.form.answers["TRY-IT"] = good;
    await other.evaluate(() => window.enter(10000006));
    await visit(other);
    await inside(other).getByText("FOR-ALL", { exact: true }).waitFor();
    await other.waitForTimeout(1500);
    assert.deepEqual(await codes(inside(other)), ["FOR-ALL"], "somebody else sees the test");
    await other.evaluate(() => window.enter(10000005));
    await visit(other);
    assert.ok(await opens(other));
    await promo(other).getByText("TRY-IT", { exact: true }).waitFor();
    assert.deepEqual(await codes(promo(other)), ["TRY-IT", "FOR-ALL"]);
    await other.waitForTimeout(700);
    await promo(other).locator("[data-redeem]").first().click();
    await promo(other).locator(".res.ok").waitFor({ timeout: 15000 });
    assert.deepEqual(await other.evaluate(() => window.sent), ["TRY-IT"]);
    await stop();
    await visit(other);
    await inside(other).getByText("FOR-ALL", { exact: true }).waitFor();
    assert.deepEqual(await codes(inside(other)), ["FOR-ALL"]);
    passed("a test shows to the test player alone, and Redeem works in it");

    // Every browser counts once for each code, without a word about the player.
    const counts = sent.filter((one) => one.includes("/count "));
    assert.ok(counts.some((one) => one.includes("step=seen")));
    assert.ok(counts.some((one) => one.includes("step=pressed")));
    assert.ok(!/player|100000/.test(counts.join("\n")), "a count names a player");
    passed("how many players see a code and press Redeem is counted without their ID");

    const all = sent.join("\n");
    assert.ok(!all.includes("PRIVATE"), "something else about the player was sent");
    assert.deepEqual(errors, []);
    for (const page of [guest, phone, other]) await page.context().close();
    server.close();
}

/** The website knows the code, and wants a deposit first. Its player can come back and take the bonus. */
export async function checkDeposit({ browser, kemer, port, passed, picture }) {
    const first = (sum) => [`Deposit ${sum} ETB to activate the Promo Code.`];
    const options = {
        ...{ widget: kemer.widget, script: kemer.redeem, cashier: "Deposit", above: 1500 },
        form: { redraws: true, closes: 600, answers: { "DEP-ALL": first("500") } },
    };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    const errors = [];
    const sent = [];
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    context.on("request", (request) => sent.push(request.url() + " " + request.postData()));
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    const widget = page.frameLocator("#block iframe[title='Promo code']");
    const owes = widget.locator(".res.deposit");
    const enter = async (player) => {
        await page.goto(site);
        await page.evaluate((id) => window.enter(id), player);
        await page.goto(site);
        await widget.locator("[data-redeem]").first().waitFor();
        // The frame and the script find each other.
        await page.waitForTimeout(1300);
    };
    const reported = (word) => sent.filter((one) => one.includes("result=" + word)).length;

    await kemer.personal([]);
    await kemer.live("DEP-ALL", {
        popup: "new_code",
        answers: [
            { text: MISSING, result: "fail" },
            { text: "Deposit {amount} ETB to activate the Promo Code", result: "deposit" },
        ],
    });
    // The brand can name the sum. The built-in words don't.
    await kemer.words({ deposit: "መጀመሪያ {amount} ብር ዲፖዚት ያድርጉ።" });
    await enter(10000011);
    await widget.locator("[data-redeem]").click();
    await page.waitForFunction(() => window.sent.length === 1, null, { timeout: 15000 });
    await page.waitForFunction(() => location.pathname === "/", null, { timeout: 15000 });
    await owes.waitFor({ timeout: 15000 });
    assert.match(await owes.innerText(), /500 ብር ዲፖዚት/);
    assert.deepEqual(await page.evaluate(() => window.sent), ["DEP-ALL"]);
    await page.waitForFunction(() => {
        const box = document.querySelector("#block iframe").getBoundingClientRect();
        return box.top >= 0 && box.bottom <= innerHeight;
    });
    await page.waitForTimeout(500);
    await picture?.(page, "deposit-widget");
    passed("the player comes back to the widget, which says how much the website wants first");

    await widget.locator("[data-deposit]").click();
    await page.waitForFunction(() => window.cash === 1);
    await page.goto(site);
    await owes.waitFor();
    assert.match(await owes.innerText(), /500 ብር/);
    assert.equal(reported("deposit"), 1);
    assert.equal(reported("fail"), 0);
    passed(
        "the button leads to the website's own deposit, and the card says the same at the next visit",
    );

    // Another player on this browser sees the code as it is.
    await enter(10000012);
    assert.equal(await owes.count(), 0);
    options.form.answers["DEP-ALL"] = first("1,500.00");
    await page.goto(site);
    await page.waitForTimeout(1300);
    await widget.locator("[data-redeem]").click();
    await widget.getByText("1,500 ብር").waitFor({ timeout: 15000 });
    passed("any sum is read from the website's answer, and it stays with that player");

    // After the deposit the same button takes the bonus, and the code goes away.
    options.form.answers["DEP-ALL"] = [WON, true];
    await enter(10000011);
    await owes.waitFor();
    await widget.locator("[data-redeem]").click();
    await page.locator(".won .got").waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    assert.equal(reported("ok"), 1);
    await page.goto(site);
    await widget.locator(".fd").waitFor();
    passed("after the deposit the same button takes the bonus");

    // A personal code, in the pop-up: it comes back with the message, and opens at the next visit.
    Object.assign(options, { popup: kemer.popup, script: "", above: 0, cashier: "ዲፖዚት" });
    options.form.answers = { "OWN-DEP": first("2000"), "DEP-ALL": first("500") };
    await kemer.rules({ popup: "every_visit" });
    await kemer.personal([["10000013", "OWN-DEP", 750, "vip"]]);
    const visit = async () => {
        await page.goto(site);
        await page.waitForFunction(() => window.closed_ > 0);
        await page.waitForTimeout(900);
        await game(page);
        assert.ok(await opens(page));
        await page.waitForTimeout(700);
    };
    await page.goto(site);
    await page.evaluate(() => window.enter(10000013));
    await visit();
    const own = promo(page);
    await own.locator("[data-redeem]").first().click();
    await own.locator(".res.deposit").waitFor({ timeout: 15000 });
    await page.locator(overlay).waitFor({ state: "visible", timeout: 10000 });
    assert.match(await own.locator(".res.deposit").innerText(), /2,000 ብር/);
    await page.waitForTimeout(3500);
    assert.equal(await page.evaluate(() => location.pathname), "/");
    await picture?.(page, "deposit-popup");
    await visit();
    await own.locator(".res.deposit").waitFor();
    await own.locator("[data-deposit]").click();
    await page.waitForFunction(() => window.cash === 1);
    assert.equal(await page.locator(overlay).count(), 0, "the pop-up is in the way");
    passed("the pop-up of a personal code says it too, and opens again until the bonus is taken");

    // Typed in the website's own form, without our button.
    options.form = { answer: first("300")[0] };
    await page.evaluate(() => window.enter(10000014));
    await page.goto(site);
    await widget.locator(".wcode").waitFor();
    await page.waitForTimeout(1300);
    await page.evaluate(() => {
        history.pushState(null, "", "/en/sport/popup/promocodes");
        dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.locator('input[name="promoCode"]').fill("dep-all");
    await page.click(".tb--promo-form__cta input");
    await widget.getByText("300 ብር").waitFor({ timeout: 10000 });
    passed("a code that is typed in the website's own form gets the message too");
    await kemer.words({ deposit: "" });
    await page.goto(site);
    await widget.getByText("ይህ ቦነስ ለቀመር ቋሚ ደንበኞች ብቻ ነው።").waitFor({ timeout: 15000 });
    assert.doesNotMatch(await widget.locator(".res.deposit").innerText(), /\d/);
    passed("with the built-in words the player doesn't learn the sum");
    assert.deepEqual(errors, []);
    await context.close();
    server.close();
}

/** The script on every page, without any pop-up of the website's own. */
export async function checkSite({ browser, kemer, port, passed, picture }) {
    const options = { script: kemer.site, form: { answers: {} } };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    await kemer.personal([]);
    const visit = async (steps, { path = "", player } = {}) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
        const page = await context.newPage();
        const asked = [];
        const wrong = [];
        page.on("pageerror", (error) => wrong.push(error.message));
        page.on("request", (request) => {
            if (request.url().startsWith(kemer.address))
                asked.push(request.url().slice(kemer.address.length));
        });
        if (player)
            await context.addInitScript(
                (id) => sessionStorage.setItem("player", JSON.stringify({ id })),
                player,
            );
        try {
            await page.goto(site + path);
            await page.waitForTimeout(900);
            assert.equal(await page.locator(overlay).count(), 0, "opened by itself");
            await steps(page, asked);
            assert.deepEqual(wrong, []);
        } catch (error) {
            await picture?.(page, "site-failure");
            throw error;
        }
        await context.close();
    };
    const nothing = async (page, asked) => {
        await game(page);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(1500);
        assert.equal(await page.locator("iframe").count(), 0, "something was loaded");
        assert.deepEqual(asked, ["/state"]);
    };
    await kemer.none();
    await visit(nothing);
    await visit(nothing, { player: "made-up-1" });
    passed("one script: without a promo nothing opens, and a visit asks Kemer UI once");

    await kemer.live("SITE101");
    const opened = async (page) => {
        await game(page);
        assert.ok(await opens(page), "the promo did not open");
        assert.equal(await page.locator(overlay).count(), 1);
        assert.equal(await promo(page).locator(".code").innerText(), "SITE101");
        assert.equal((await look(page)).plays, 1, "the first tap was lost");
    };
    await visit(async (page, asked) => {
        await opened(page);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(250);
        assert.equal(await page.locator(overlay).count(), 0);
        assert.equal(asked.filter((one) => one === "/state").length, 1);
    });
    await visit(opened, { player: "made-up-1" });
    // A visitor who comes to the sign-in of the website has that first.
    await visit(
        async (page) => {
            await page.locator("input[name=password]").waitFor();
            await page.click("input[name=login]");
            await page.mouse.click(195, 250);
            await page.waitForTimeout(1200);
            assert.equal(await page.locator(overlay).count(), 0, "it opened over the sign-in");
            await page.evaluate(() => {
                history.pushState(null, "", "/en/sport");
                dispatchEvent(new PopStateEvent("popstate"));
            });
            await opened(page);
        },
        { path: "en/sport/popup/login" },
    );
    passed("one script: the promo opens after the first tap, and never over the sign-in");

    // The old pop-up code may still be there, in the website's own pop-up.
    options.popup = kemer.popup;
    await visit(async (page) => {
        await page.waitForFunction(() => window.closed_ > 0);
        await opened(page);
        assert.equal((await look(page)).flash, 0, "the website's own pop-up was seen");
    });
    passed("one script: an older pop-up code beside it still closes the website's own pop-up");
    await kemer.none();
    server.close();
}

/** A code that ends by itself, and the button that stops everything, on a website that draws its page again behind the form, as the real one does. */
export async function checkSafety({ browser, kemer, port, passed, picture }) {
    const options = {
        script: kemer.site,
        widget: kemer.widget,
        form: { answer: MISSING, redraws: true },
    };
    const server = await betting(port, options);
    const site = "http://localhost:" + port + "/";
    const errors = [];
    const visitor = async (player) => {
        const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(site);
        await page.evaluate((id) => window.enter(id), player);
        return page;
    };
    const visit = async (page) => {
        await page.goto(site);
        await page.waitForTimeout(900);
        await game(page);
    };
    const inside = (page) => page.frameLocator("#block iframe[title='Promo code']");
    const ended = async (text) => {
        for (let turn = 0; turn < 60; turn++) {
            const code = await kemer.code(text);
            if (code.refused) return assert.equal(code.enabled, false);
            await new Promise((done) => setTimeout(done, 500));
        }
        assert.fail(text + " was refused, and nobody counted it");
    };
    const quiet = async (page, text) => {
        await visit(page);
        await page.waitForTimeout(2500);
        assert.equal(await page.locator(overlay).count(), 0, "a pop-up opens for " + text);
        await inside(page).locator("section").first().waitFor();
        assert.ok(!(await inside(page).locator("body").innerText()).includes(text));
    };

    // One refusal is enough here, so that one player shows the whole way: our button, the website's answer, Kemer UI.
    await kemer.rules({ finish_after: 1 });
    await kemer.live("ENDS-1", { answers });
    const one = await visitor(10000021);
    await visit(one);
    assert.ok(await opens(one));
    await one.waitForTimeout(1300);
    await promo(one).locator("[data-redeem]").click();
    await one.waitForFunction(() => window.sent.length === 1, null, { timeout: 15000 });
    await ended("ENDS-1");
    const two = await visitor(10000022);
    await quiet(two, "ENDS-1");
    await kemer.live("ENDS-2", { popup: "never", answers });
    await two.goto(site);
    await inside(two).locator(".wcode").waitFor();
    await two.waitForTimeout(1300);
    await inside(two).locator("[data-redeem]").click();
    await ended("ENDS-2");
    await kemer.rules({ finish_after: 1000 });
    passed(
        "a refusal counts from the pop-up and from the widget, also when the website closes them",
    );

    // Everything off, on a page that is open and on a new one, and back again.
    await kemer.live("STOP-1", { answers });
    const open = await visitor(10000023);
    await visit(open);
    assert.ok(await opens(open));
    await promo(open).getByText("STOP-1", { exact: true }).waitFor();
    await kemer.halt(true);
    await quiet(two, "STOP-1");
    await picture?.(two, "stopped");
    await open.waitForFunction((id) => !document.querySelector(id), overlay, { timeout: 90000 });
    await inside(open).getByText("STOP-1", { exact: true }).waitFor({ state: "detached" });
    await kemer.halt(false);
    await visit(two);
    assert.ok(await opens(two));
    await promo(two).getByText("STOP-1", { exact: true }).waitFor();
    passed("one button takes everything off new and open pages, and brings it back");
    assert.deepEqual(errors, []);
    for (const page of [one, two, open]) await page.context().close();
    server.close();
}
