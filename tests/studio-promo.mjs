// Promo codes: the place in the Studio, and the widget on a page of Kemer UI.
import assert from "node:assert/strict";
import { travels } from "./kick.mjs";
import {
    browser,
    button,
    canvas,
    dialog,
    fixture,
    newPage,
    origin,
    outline,
    place,
    read,
    run,
    saved,
    signIn,
    request,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
const HOUR = 3600000;
await run("promo", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const promo = () => read(page, api + "promo");
    const answer = (method, what = "/promo") =>
        page.waitForResponse(
            (response) => response.request().method() === method && response.url().includes(what),
        );
    const save = async (status = 200) => {
        const done = answer("PUT");
        await button(page, "Save").click();
        assert.equal((await done).status(), status);
    };
    const row = (code) => page.locator(`article[data-code="${code}"]`);

    // Every preview stays inside the panel that holds it, and the page inside the screen.
    const fits = async (name) => {
        const wide = await page.evaluate(() => {
            const inside = ".k-card, .k-promo-stage, .k-item, .k-promo";
            const out = [...document.querySelectorAll(".k-promo *")].filter((one) => {
                const edge = one.parentElement.closest(inside).getBoundingClientRect().right;
                return (
                    !one.parentElement.closest(".k-drawing, svg, [role=tablist]") &&
                    one.getBoundingClientRect().right > Math.min(edge, innerWidth) + 1
                );
            });
            if (out.length) return out.slice(0, 5).map((one) => one.outerHTML.slice(0, 120));
            return Math.max(0, document.documentElement.scrollWidth - innerWidth);
        });
        assert.deepEqual(wide, 0, name + " is too wide at " + page.viewportSize().width);
    };

    // Schedule
    await place(page, "Promo codes");
    await page.getByText("No codes yet").waitFor();
    await button(page, "Add codes").click();
    await button(dialog(page), "Add code").click();
    await dialog(page).getByText("Type a promo code first.").waitFor();
    await dialog(page).getByLabel("Promo code", { exact: true }).fill("STUDIO1");
    await dialog(page).getByLabel("Amount in birr").fill("250");
    await dialog(page).getByLabel("Rule for players").selectOption("own");
    await dialog(page).getByLabel("Rule for this code only").fill("ለዚህ ኮድ ብቻ");
    await dialog(page).getByRole("button", { name: "Match day", exact: true }).click();
    const phone = dialog(page).getByRole("img", { name: "Widget on a phone" });
    await phone.getByText("STUDIO1").waitFor();
    await phone.getByText(/250/).first().waitFor();
    await phone.getByText("ለዚህ ኮድ ብቻ").waitFor();
    await button(dialog(page), "2 hours").click();
    const under = () =>
        dialog(page)
            .locator("#k-promo-code")
            .evaluate((form) => form.scrollWidth - form.clientWidth);
    assert.equal(await under(), 0, "the form lies under its preview");
    await picture(page, "add-code");
    // A new code is nobody's yet. All players see it only after another press, which asks first.
    await dialog(page).getByText("until you press Show to all players.").waitFor();
    await dialog(page).getByLabel("Your player ID, for the test").waitFor();
    await button(dialog(page), "Add code").click();
    const waiting = page.getByRole("region", { name: "Codes that wait for you" });
    await waiting.getByText("STUDIO1 waits for you").waitFor();
    await row("STUDIO1").getByText("Not shown yet").waitFor();
    await picture(page, "add-code-waits");
    assert.deepEqual(
        (await promo()).codes.map((one) => [one.enabled, one.waits]),
        [[false, true]],
    );
    await button(waiting, "Show to all players").click();
    await dialog(page)
        .getByText(/It hasn't worked for anybody yet, not in a test either\. Is it active/)
        .waitFor();
    await picture(page, "add-code-all");
    await button(dialog(page), "Cancel").click();
    await dialog(page).waitFor({ state: "detached" });
    assert.equal((await promo()).codes[0].enabled, false, "a slip shows a new code");
    await button(waiting, "Show to all players").click();
    await button(dialog(page), "Show to all players").click();
    await waiting.waitFor({ state: "detached" });
    assert.equal((await promo()).codes[0].enabled, true);
    const [first] = (await promo()).codes;
    assert.deepEqual(
        [first.code, first.amount, first.places, first.design, first.rule, first.own_rule],
        ["STUDIO1", 250, 20000, "match", null, "ለዚህ ኮድ ብቻ"],
    );
    assert.equal(Date.parse(first.ends_at) - Date.parse(first.starts_at), 2 * HOUR);
    assert.equal(Date.parse(first.starts_at) % HOUR, 0);
    await button(page, "Add codes").click();
    await tab(page, "Several in a row");
    await dialog(page).getByLabel("Codes, one on each line").fill("ROW1\nROW2\nROW3");
    await button(dialog(page), "Add all").click();
    await row("ROW3").waitFor();
    assert.equal((await promo()).codes.filter((one) => one.enabled).length, 1);
    await picture(page, "add-many-wait");
    await button(waiting, "Show all 3 to all players").click();
    await dialog(page).getByText("None of them have worked in a test.").waitFor();
    await button(dialog(page), "Show all to all players").click();
    await waiting.waitFor({ state: "detached" });
    assert.equal((await promo()).codes.filter((one) => one.enabled).length, 4);
    const list = (await promo()).codes;
    assert.deepEqual(
        list.map((item) => item.code),
        ["STUDIO1", "ROW1", "ROW2", "ROW3"],
    );
    for (let i = 1; i < list.length; i++) assert.equal(list[i].starts_at, list[i - 1].ends_at);
    assert.equal(list[1].rule, "r1");
    passed("codes are added one at a time and many in a row, each in the next free time");

    // Two codes can show at a time, as slides. A third one gets another time.
    const change = async (code, length) => {
        await button(page, "Edit " + code).click();
        await button(dialog(page), length).click();
    };
    const keep = async () => {
        const kept = answer("PUT", "/promo/codes/");
        await button(dialog(page), "Save changes").click();
        assert.equal((await kept).status(), 200);
        await dialog(page).waitFor({ state: "detached" });
    };
    await change("ROW1", "3 hours");
    await dialog(page)
        .getByText(/Together with ROW2 and ROW3, as slides/)
        .waitFor();
    await keep();
    await change("ROW2", "2 hours");
    await button(dialog(page), "Save changes").click();
    await dialog(page)
        .getByText(/Two codes already show at that time, and that is the most/)
        .waitFor();
    await dialog(page)
        .getByRole("button", { name: /^Start at .* instead$/ })
        .click();
    await keep();
    const moved = (await promo()).codes.at(-1);
    assert.deepEqual([moved.code, moved.starts_at], ["ROW2", list[3].ends_at]);
    await page.getByLabel("Show ROW2").click();
    await row("ROW2").getByText("Off", { exact: true }).waitFor();
    assert.equal((await promo()).codes.find((item) => item.code === "ROW2").enabled, false);
    await button(page, "Delete ROW3").click();
    await button(dialog(page), "Delete code").click();
    await row("ROW3").waitFor({ state: "detached" });
    await picture(page, "schedule");
    passed("a code is changed, switched off and deleted, and a third one never shows at a time");

    // Rules, designs and messages are saved together, on purpose.
    await tab(page, "Rules");
    await page.getByLabel("Rule 2").fill("ለአዲስ ተጫዋቾች ብቻ");
    await button(page, "Add a rule").click();
    await page.getByLabel("Rule 3").fill("ሦስተኛ ደንብ");
    await place(page, "Pages");
    await dialog(page).getByRole("heading", { name: "Leave without saving?" }).waitFor();
    await button(dialog(page), "Cancel").click();
    await save();
    assert.deepEqual(
        (await promo()).document.rules.slice(1).map((rule) => rule.text),
        ["ለአዲስ ተጫዋቾች ብቻ", "ሦስተኛ ደንብ"],
    );
    await tab(page, "Designs");
    const designs = (await promo()).document.designs;
    const total = designs.length;
    const cards = page.locator(".k-item");
    assert.equal(await cards.count(), total);
    await picture(page, "designs");
    // One category at a time, as in the approved design page.
    const category = (name) =>
        page.getByRole("tab", { name: new RegExp("^" + name + " ?\\d") }).click();
    const names = () => cards.locator("h2").allInnerTexts();
    await category("Football");
    assert.deepEqual(
        (await names()).filter((name) => /sad/.test(name)),
        [],
    );
    assert.equal((await names()).filter((name) => /happy/.test(name)).length, 5);
    await picture(page, "designs-football");
    await tab(page, "Sad, they lost");
    assert.equal((await names()).filter((name) => /sad/.test(name)).length, 5);
    await category("Holidays");
    await tab(page, "Muslim");
    assert.deepEqual((await names()).sort(), ["Eid al-Adha (Arafa)", "Eid al-Fitr", "Mawlid"]);
    await picture(page, "designs-holidays");
    await category("All");
    await button(page, "Edit Everyday bonus").click();
    await page.getByRole("textbox", { name: "Title", exact: true }).fill("አዲስ ርዕስ");
    await page.getByLabel(/turns into the money of each code/).fill("{amount} ብር ይውሰዱ");
    await page.getByLabel("Shape of the widget").selectOption("fasika");
    await page.getByLabel("Background color").fill("#203040");
    const wide = page.getByRole("img", { name: "Widget on a computer" });
    await wide.getByText("100 ብር ይውሰዱ").waitFor();
    assert.equal(await wide.locator(".w-fasika").count(), 1);
    await page.getByLabel("Moving background").selectOption({ label: "Snow" });
    await wide.locator(".fx .flake").first().waitFor({ state: "attached" });
    await button(page, "Choose image").click();
    await dialog(page).getByRole("button", { name: "Use Studio brand logo.webp" }).click();
    await wide
        .locator('.wart img[src*="' + fixture.logo + '"]')
        .first()
        .waitFor({ state: "attached" });
    await page.waitForFunction((logo) => {
        const drawings = [...document.querySelectorAll(".k-drawing > div")];
        const images = drawings.flatMap((one) => [
            ...one.shadowRoot.querySelectorAll('img[src*="' + logo + '"]'),
        ]);
        return images.length && images.every((image) => image.naturalWidth > 0);
    }, fixture.logo);
    await fits("Design editor");
    await picture(page, "design-editor");
    await save();
    const design = (await promo()).document.designs[0];
    assert.deepEqual(
        [design.title, design.shape, design.colors.background, design.image, design.backdrop],
        ["አዲስ ርዕስ", "fasika", "#203040", fixture.logo, "snow"],
    );
    await button(page, "Reset to the ready design").click();
    await save();
    assert.equal((await promo()).document.designs[0].title, "የዛሬው ቦነስ");
    await page.getByRole("button", { name: "Back to designs" }).click();
    for (const name of ["Match day", "Arsenal, happy"]) {
        await button(page, "Edit " + name).click();
        await page.getByRole("img", { name: "Widget on a computer" }).waitFor();
        const ways = await travels(page.locator(".k-drawing > div"));
        assert.ok(ways.length >= 2 && ways.every((way) => way > 0.25), name + " " + ways);
        await picture(page, "design-" + name.replace(/\W+/g, "-").toLowerCase());
        await page.getByRole("button", { name: "Back to designs" }).click();
    }
    passed("the ball of a football design flies in the editor");
    await button(page, "Duplicate Timket").click();
    await page.getByLabel("Name, only you see it").fill("My own Timket");
    await save();
    await page.getByRole("button", { name: "Back to designs" }).click();
    await button(page, "Delete My own Timket").click();
    await save();
    assert.equal((await promo()).document.designs.length, total);
    passed(
        "rules and designs are edited, with colors, words, a picture and a shape, and can be reset or copied",
    );

    // The features have a place of their own: order, switch, words, a new one, and what players get.
    await place(page, "Features");
    const entry = (id) => page.locator(`[data-feature="${id}"]`);
    const order = () =>
        page.locator("[data-feature] strong").evaluateAll((all) => all.map((one) => one.innerText));
    const big = page.getByRole("img", { name: "Feature on a computer" });
    const was = (await promo()).document.features.list.map((one) => one.title);
    assert.deepEqual(await order(), was);
    assert.equal(await page.locator("[data-feature] small", { hasText: "On" }).count(), 7);
    await fits("Features");
    for (const { id } of (await promo()).document.features.list) {
        await entry(id).getByRole("button").first().click();
        await page.waitForTimeout(1300);
        await picture(page, "feature-" + id);
    }
    await button(page, "Move Partial Cash Out down").click();
    await entry("goals").getByRole("button").first().click();
    await page.getByLabel("What it is, in one or two sentences").fill("ሁለት ግብ ብልጫ");
    await page.getByLabel("Under picture 2").fill("ሁለተኛ ሥዕል");
    await big.getByText("ሁለተኛ ሥዕል").waitFor();
    await page.getByLabel("The button opens").selectOption({ label: "Another page" });
    await page.getByRole("textbox", { name: "Link", exact: true }).fill("kemer.co/x");
    assert.equal(await entry("goals").getByRole("switch").isChecked(), false, "half a link");
    await page.getByRole("textbox", { name: "Link", exact: true }).fill("/en/other");
    await page.getByLabel("Show 2 Goals Ahead").click();
    await page.getByLabel("Show Edit Your Bet").click();
    await entry("goals").getByRole("button").first().click();
    await entry("goals").getByText("On", { exact: true }).waitFor();
    const only = page.getByLabel("Only in these competitions");
    assert.equal((await only.inputValue()).split("\n").length, 18);
    await only.fill("First League, Ethiopia\n\n");
    await only.pressSequentially("Second Cup");
    await button(page, "Add a feature").click();
    assert.equal(await only.inputValue(), "");
    assert.equal(await page.getByLabel("Show New feature").isDisabled(), true);
    await page.getByLabel("Name", { exact: true }).fill("Live Cash Out");
    await page.getByLabel("Drawing").selectOption({ label: "Phone and target" });
    await picture(page, "feature-new");
    await save();
    const { features } = (await promo()).document;
    assert.deepEqual(
        features.list.slice(0, 3).map((one) => [one.id, one.enabled]),
        [
            ["goals", true],
            ["partial", true],
            ["edit", false],
        ],
    );
    const [goals] = features.list;
    assert.deepEqual(goals.only, ["First League, Ethiopia", "Second Cup"]);
    assert.deepEqual(
        [goals.text, goals.steps[1], goals.url, features.list.length],
        ["ሁለት ግብ ብልጫ", "ሁለተኛ ሥዕል", "/en/other", 9],
    );
    const [main] = (await read(page, api + "workspace")).origins;
    // The widget itself, on a phone and on a computer, while no code may show.
    const turn = async (on) => {
        const { document, etag } = await promo();
        await request(page, api + "promo", "PUT", { document: { ...document, enabled: on } }, etag);
    };
    await turn(false);
    // A browser that has seen all the others shows this one next.
    const others = features.list.map((one) => one.id).filter((id) => id !== "goals");
    const goalsNext = (context) =>
        context.addInitScript(
            ([key, seen]) => {
                try {
                    localStorage.setItem(key, seen);
                } catch {}
            },
            ["kemerFeatures /embed/promo/" + fixture.brand, JSON.stringify(others)],
        );
    for (const [width, height, kind, name] of [
        [366, 292, "feature", "2 Goals Ahead"],
        [1200, 224, "feature", "2 Goals Ahead"],
        [366, 292, "widget", "2 Goals Ahead"],
        [1200, 224, "widget", "2 Goals Ahead"],
    ]) {
        const frame = watch(await browser.newPage({ viewport: { width, height } }));
        await goalsNext(frame);
        await frame.goto(origin + "/embed/promo/" + fixture.brand + "/" + kind);
        const shown = frame.locator(".fd section");
        await shown.getByText(name).waitFor();
        const box = await shown.boundingBox();
        assert.deepEqual([box.width, box.height], [width, height]);
        // The button follows the main website, and without one there is no button.
        const go = frame.locator(".fd .go");
        if (!main) assert.equal(await go.count(), 0);
        else assert.equal(await go.getAttribute("href"), main + goals.url);
        for (const step of ["1", "2", "3", "1"])
            await frame.locator(`.fd section[data-s="${step}"]`).waitFor({ timeout: 8000 });
        await frame.waitForTimeout(1500);
        // A tap on the small mark opens the competitions in which it counts.
        const sheet = frame.locator(".fd .sheet");
        assert.equal(await sheet.isVisible(), false);
        await frame.getByRole("button", { name: "በ2 ውድድሮች ብቻ" }).click();
        await sheet.getByText("Second Cup").waitFor();
        await picture(frame, "feature-only-" + kind + "-" + width);
        await frame.keyboard.press("Escape");
        await sheet.waitFor({ state: "hidden" });
        await frame.getByRole("button", { name: "በ2 ውድድሮች ብቻ" }).click();
        await frame.getByRole("button", { name: "ዝጋ" }).click();
        await sheet.waitFor({ state: "hidden" });
        await picture(frame, "feature-" + kind + "-" + width);
        if (width < 700) {
            await frame.locator('.fd [data-to="3"]').click();
            await frame.locator('.fd section[data-s="3"]').waitFor({ timeout: 1000 });
        }
        await frame.close();
    }
    // Each visit shows another one, and none comes again before all the others.
    const titles = features.list.filter((one) => one.enabled).map((one) => one.title);
    for (const kind of ["feature", "widget"]) {
        const visitor = watch(await browser.newPage({ viewport: { width: 366, height: 292 } }));
        const shown = [];
        for (let visit = 0; visit < titles.length * 2; visit++) {
            await visitor.goto(origin + "/embed/promo/" + fixture.brand + "/" + kind);
            shown.push(await visitor.locator(".fd h3").innerText());
        }
        assert.deepEqual([...new Set(shown.slice(0, titles.length))].sort(), [...titles].sort());
        assert.deepEqual(shown.slice(titles.length), shown.slice(0, titles.length));
        await visitor.close();
    }
    watch(page);
    await turn(true);
    await page.reload();
    passed(
        "the features are edited, put in order and switched, and each visit explains another one",
    );
    await place(page, "Promo codes");
    await tab(page, "Waiting messages");
    await page.getByLabel("Title while nothing is planned").fill("ቶሎ እንመለሳለን");
    await picture(page, "messages");
    await save();
    await tab(page, "Holidays");
    const holiday = (name) =>
        page
            .locator(".k-holiday-list li")
            .filter({ has: page.locator("strong").getByText(name, { exact: true }) });
    await holiday("Timket").locator("summary").click();
    await holiday("Timket").getByLabel("Wish", { exact: true }).fill("መልካም የጥምቀት በዓል!");
    await holiday("Timket").getByRole("switch", { name: "It also opens as a pop-up" }).click();
    for (const name of ["Widget on a computer", "Widget on a phone", "Wish pop-up"])
        await page.getByRole("img", { name }).getByText("መልካም የጥምቀት በዓል!").waitFor();
    // Another design brings its own words to a wish that nobody has changed.
    await holiday("Mawlid").locator("summary").click();
    await holiday("Mawlid").getByRole("combobox").selectOption("fitr");
    assert.equal(
        await holiday("Mawlid").getByLabel("Wish", { exact: true }).inputValue(),
        "ኢድ ሙባረክ!",
    );
    await fits("Holidays");
    await picture(page, "holidays");
    await button(page, "Add a holiday or a match").click();
    await save();
    const { messages, holidays } = (await promo()).document;
    assert.equal(messages.empty, "ቶሎ እንመለሳለን");
    assert.equal(holidays.length, 13);
    assert.ok(holidays.some((one) => one.title === "መልካም የጥምቀት በዓል!" && one.popup));
    passed("waiting messages and holiday wishes are edited");

    // A holiday is coming. The warning fills in a code or a banner, and publishes nothing.
    const soon = new Date(Date.now() + 3 * HOUR + 3 * 24 * HOUR).toISOString().slice(0, 10);
    const settle = async (edit) => {
        const { document, etag } = await promo();
        edit(document);
        const done = await request(page, api + "promo", "PUT", { document }, etag);
        assert.equal(done.status, 200, JSON.stringify(done.data));
    };
    await settle((doc) => {
        const love = doc.holidays.find((one) => one.id === "love");
        doc.holidays = [{ ...love, from: soon, to: soon }];
        doc.settings.warn_days = 3;
    });
    await place(page, "Pages");
    const warning = page.getByRole("region", { name: "Holiday warnings" });
    await warning.getByRole("heading", { name: "Valentine's Day is in 3 days" }).waitFor();
    await picture(page, "holiday-warning");
    const before = (await promo()).document;
    await button(warning, "Create promo code").click();
    await dialog(page).getByRole("heading", { name: "Add a code for Valentine's Day" }).waitFor();
    assert.equal(await dialog(page).getByLabel("Starts").inputValue(), soon);
    await dialog(page).getByText("Design: Valentine's Day").waitFor();
    await dialog(page).getByLabel("Promo code", { exact: true }).fill("LOVE1");
    await picture(page, "holiday-code");
    assert.equal((await promo()).codes.filter((item) => item.code === "LOVE1").length, 0);
    await button(dialog(page), "Add code").click();
    await row("LOVE1").waitFor();
    await button(
        page.getByRole("region", { name: "Codes that wait for you" }),
        "Show to all players",
    ).click();
    await button(dialog(page), "Show to all players").click();
    await dialog(page).waitFor({ state: "detached" });
    const love = (await promo()).codes.find((item) => item.code === "LOVE1");
    assert.equal(love.design, "love");
    assert.equal(
        love.starts_at,
        new Date(Date.parse(soon + "T00:00:00+03:00")).toISOString().replace(".000", ""),
    );
    assert.equal(Date.parse(love.ends_at) - Date.parse(love.starts_at), 24 * HOUR);
    await warning.waitFor({ state: "detached" });
    await button(page, "Delete LOVE1").click();
    await button(dialog(page), "Delete code").click();
    await button(warning, "Create banner").click();
    const wish = page.getByRole("textbox", { name: "Note", exact: true });
    await wish.getByText("መልካም የፍቅረኞች ቀን!").waitFor();
    assert.equal(await page.getByLabel("Or a picture from your designs").inputValue(), "love");
    assert.equal(await page.getByLabel("From, if you like").inputValue(), soon);
    assert.deepEqual((await promo()).document, before, "something was published by itself");
    await picture(page, "holiday-banner");
    await save();
    await warning.waitFor({ state: "detached" });
    await settle((doc) => (doc.notices = doc.notices.slice(0, 1)));
    await page.reload();
    await button(warning, "Not this time").click();
    await warning.waitFor({ state: "detached" });
    assert.deepEqual((await read(page, api + "promo/holidays")).items, []);
    passed("a holiday that is near is a warning, which fills in a code or a banner");

    // An announcement: a picture, a note and a button with one full link.
    await place(page, "Promo codes");
    await tab(page, "Announcements");
    const item = page.locator(".k-item").filter({ hasText: "Support account" });
    assert.equal(await item.getByRole("switch").isDisabled(), true, "no link, no announcement");
    await item.getByText("Paste the button’s link first").waitFor();
    await button(page, "Edit Support account").click();
    const on = page.getByRole("switch", { name: /This announcement is/ });
    assert.equal(await on.isDisabled(), true);
    await page.getByLabel(/^Link(?! for)/).fill("t.me/Test_support1");
    await page.getByLabel(/^Link(?! for)/).blur();
    await page.getByText("Start with a slash for your own website").waitFor();
    // A page of the website itself needs only what comes after the domain.
    await page.getByLabel(/^Link(?! for)/).fill("/en/promotions");
    await page.getByText(/It stays in the same tab|This link needs your website/).waitFor();
    assert.equal(await on.isDisabled(), false, "a short link is enough");
    await page.getByRole("switch", { name: /^Button/ }).click();
    assert.equal(await on.isDisabled(), false, "without a button it needs no link");
    await page.getByRole("switch", { name: /^Button/ }).click();
    await page.getByLabel(/^Link(?! for)/).fill("https://t.me/Test_support1");
    const note = page.getByRole("textbox", { name: "Note", exact: true });
    await note.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Big news");
    await page.keyboard.press("Control+a");
    // The first line was a big one already. The same button makes it an ordinary line, and big again.
    if (await note.locator("h3").count()) await button(page, "Big line").click();
    assert.equal(await note.locator("h3").count(), 0);
    await button(page, "Big line").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Read this ");
    await page.keyboard.type("here");
    await page.keyboard.press("Control+Shift+ArrowLeft");
    await button(page, "Bold").click();
    await button(page, "Add a link").click();
    await page.getByLabel("Link for the marked words").fill("https://example.com/news");
    await button(page, "Add").click();
    const shown = page.getByRole("img", { name: "Announcement", exact: true });
    await shown.locator('a[href="https://example.com/news"] b').waitFor();
    // What is pasted comes in without its look.
    await note.evaluate((box) => {
        const data = new DataTransfer();
        data.setData("text/html", "<img src=x onerror=window.bad=1><h1>loud</h1>");
        data.setData("text/plain", "pasted ");
        getSelection().selectAllChildren(box);
        getSelection().collapseToStart();
        box.dispatchEvent(
            new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
        );
    });
    await shown.getByText("pasted").waitFor();
    await button(page, "Choose image").click();
    await dialog(page).getByRole("button", { name: "Use Studio brand logo.webp" }).click();
    await shown.locator('img[src*="' + fixture.logo + '"]').waitFor({ state: "attached" });
    await tab(page, "Dark");
    await on.click();
    await fits("Announcement");
    await picture(page, "announcement");
    await save();
    const [saved_] = (await promo()).document.notices;
    assert.equal(saved_.enabled, true);
    assert.equal(saved_.url, "https://t.me/Test_support1");
    assert.equal(saved_.background, "dark");
    assert.equal(saved_.image, fixture.logo);
    assert.match(saved_.note[0].runs.map((run) => run.t).join(""), /^pasted\s+Big news$/);
    assert.equal(saved_.note[0].big, true);
    const link = saved_.note.flatMap((one) => one.runs).find((run) => run.a);
    assert.deepEqual([link.t.trim(), link.b, link.a], ["here", true, "https://example.com/news"]);
    assert.ok(!/loud|onerror|</.test(JSON.stringify(saved_.note)));
    await button(page, "All announcements").click();
    await item.getByText("On now").waitFor();
    await picture(page, "announcements");
    const off = answer("PUT");
    await item.getByRole("switch").click();
    assert.equal((await off).status(), 200);
    await item.getByText("Off", { exact: true }).waitFor();
    assert.equal((await promo()).document.notices[0].enabled, false);
    passed(
        "an announcement has a picture, a note with bold and links, and a button that is optional",
    );

    // A test: off for everybody, and on the website for the saved player IDs only.
    await tab(page, "Schedule");
    await button(page, "Add codes").click();
    await dialog(page).getByLabel("Promo code", { exact: true }).fill("TRY10");
    await dialog(page).getByLabel("Amount in birr").fill("10");
    await dialog(page).getByLabel("Your player ID, for the test").fill("20000001");
    await picture(page, "test-code");
    await button(dialog(page), "Add code").click();
    await row("TRY10")
        .getByText(/only your test player sees it, until/)
        .waitFor();
    await picture(page, "test-row");
    // The switch shows it to everybody, so it asks first, and then it is no test any more.
    const testLine = row("TRY10").getByText(/only your test player sees it/);
    const isOn = async () => (await promo()).codes.find((item) => item.code === "TRY10").enabled;
    await page.getByLabel("Show TRY10").click();
    await dialog(page)
        .getByText(/All players will see this code .* The test ends\./)
        .waitFor();
    await picture(page, "test-switch");
    await button(dialog(page), "Cancel").click();
    await dialog(page).waitFor({ state: "detached" });
    await testLine.waitFor();
    assert.equal(await isOn(), false, "a slip shows a test to everybody");
    await page.getByLabel("Show TRY10").click();
    await button(dialog(page), "Show to all players").click();
    await testLine.waitFor({ state: "detached" });
    assert.equal(await isOn(), true);
    assert.deepEqual(Object.keys((await promo()).tests), []);
    // And back: a test takes it off for everybody.
    await button(page, "Test TRY10").click();
    await dialog(page).getByText("Show TRY10 only to test players?").waitFor();
    await button(dialog(page), "Only test players").click();
    await testLine.waitFor();
    assert.equal(await isOn(), false);
    const tried = (await promo()).codes.find((item) => item.code === "TRY10");
    assert.equal(tried.enabled, false);
    const embed = "/embed/promo/" + fixture.brand + "/";
    const post = (path, body) =>
        page.evaluate(
            async ([url, data]) => {
                const answer = await fetch(url, {
                    method: "POST",
                    body: new URLSearchParams(data),
                });
                return answer.status === 204 ? null : answer.json();
            },
            [embed + path, body],
        );
    assert.deepEqual((await post("player", { player: "20000001" })).tests, ["TRY10"]);
    assert.ok(!JSON.stringify(await post("player", { player: "20000002" })).includes("TRY10"));
    await post("redeemed", { player: "20000001", code: "TRY10", result: "ok" });
    await page.reload();
    await row("TRY10")
        .getByText(/The test worked at/)
        .waitFor();
    await picture(page, "test-worked");
    await tab(page, "Announcements");
    await button(page, "Test Support account").click();
    await item.getByText(/only your test player sees it, until/).waitFor();
    await button(page, "Stop the test of Support account").click();
    await button(page, "Test Support account").waitFor();
    await tab(page, "Settings");
    assert.equal(await page.getByLabel("Player IDs of your testers").inputValue(), "20000001");
    await page.getByLabel("Player IDs of your testers").fill("20000001\n20000009");
    await button(page, "Save test players").click();
    await page.getByText("Test players saved").waitFor();
    assert.deepEqual((await promo()).testers, ["20000001", "20000009"]);
    await picture(page, "testers");
    passed("a test shows a code or an announcement to the saved players only");

    // What became of a live code, and a warning when the website refuses it again and again.
    const live_ = Date.now() - 60000;
    const added = await request(page, api + "promo/codes", "POST", {
        codes: [
            {
                code: "LIVE1",
                starts_at: new Date(live_).toISOString(),
                ends_at: new Date(live_ + 20 * 60000).toISOString(),
            },
        ],
        amount: 100,
        design: "arsenal-happy",
        enabled: true,
    });
    assert.equal(added.status, 200, JSON.stringify(added.data));
    const now_ = added.data.codes.find((one) => one.code === "LIVE1").id;
    for (let i = 0; i < 9; i++) await post("count", { code: now_, step: "seen" });
    for (let i = 0; i < 7; i++) await post("count", { code: now_, step: "pressed" });
    await post("redeemed", { player: "20000100", code: "LIVE1", result: "ok" });
    // The server keeps whole seconds.
    await page.waitForTimeout(1100);
    for (let i = 1; i < 7; i++)
        await post("redeemed", { player: "2000010" + i, code: "LIVE1", result: "fail" });
    await page.reload();
    const failing = page.getByRole("region", { name: "Codes that fail" });
    await failing.getByText("The last 6 players who tried LIVE1 did not get the bonus").waitFor();
    await picture(page, "failing");
    await tab(page, "Results");
    const line = page.locator(".k-results tr").filter({ hasText: "LIVE1" });
    await line.waitFor();
    assert.deepEqual(await line.locator("td[data-label]").allInnerTexts(), [
        "9",
        "7 (78%)",
        "1 (11%)",
        "0",
        "6",
    ]);
    assert.equal(await page.locator(".k-results tr").filter({ hasText: "TRY10" }).count(), 0);
    await picture(page, "results");
    await tab(page, "By design");
    await page.locator(".k-results tr").filter({ hasText: "Arsenal, happy" }).waitFor();
    await button(failing, "Stop LIVE1").click();
    await failing.waitFor({ state: "detached" });
    assert.equal((await promo()).codes.find((one) => one.id === now_).enabled, false);
    for (const code of ["LIVE1", "TRY10"]) {
        const gone = (await promo()).codes.find((one) => one.code === code);
        await request(page, api + "promo/codes/" + gone.id, "DELETE", undefined, gone.etag);
    }
    await page.reload();
    passed("results for each code, and a warning that only a person acts on");

    await tab(page, "Settings");
    await page.getByText("The website's answers").click();
    await button(page, "Add an answer").click();
    await page.getByLabel("Words of the website 3").fill("already been used");
    await page.getByLabel("Meaning 3").selectOption("used");
    assert.equal(await page.getByLabel("The pop-up opens").inputValue(), "times");
    await page.getByLabel("Times for each player").fill("3");
    await page.getByLabel("Hours until it opens as often again").fill("");
    await page.getByLabel("Hours until it opens as often again").fill("6");
    await page.getByLabel("The widget still shows a finished code").selectOption("12");
    await page.getByLabel("A player still sees a code that they redeemed").selectOption("0");
    await page.getByLabel(/End a code after this many/).fill("2000");
    await page.getByLabel("The pop-up opens").selectOption("every_visit");
    assert.equal(
        await page
            .getByRole("switch", { name: /The website's own window means it worked/ })
            .isChecked(),
        true,
    );
    await page.getByLabel("Before the time left").fill("ያበቃል በ");
    await page.getByLabel("It worked", { exact: true }).fill("ገብቷል!");
    await page.locator(".res.ok").getByText("ገብቷል!").first().waitFor();
    await save();
    const { redeem, settings, words } = (await promo()).document;
    assert.deepEqual(words, { ends: "ያበቃል በ", ok: "ገብቷል!" });
    assert.deepEqual(redeem.answers[2], { text: "already been used", result: "used" });
    assert.equal(settings.popup, "every_visit");
    assert.deepEqual(
        [
            settings.popup_times,
            settings.popup_hours,
            settings.finish_after,
        ],
        [3, 6, 2000],
    );
    assert.deepEqual([settings.finished_hours, settings.redeemed_hours], [12, 0]);
    await picture(page, "settings");
    // An empty field goes back to the standard line, which the checks of the website read.
    await page.getByLabel("Before the time left").fill("");
    await page.getByLabel("It worked", { exact: true }).fill("");
    await save();
    assert.equal((await promo()).document.words, undefined);
    const master = page.getByRole("switch", { name: /Promos are/ });
    const all = answer("PUT");
    await master.click();
    await all;
    assert.equal((await promo()).document.enabled, false);
    const back = answer("PUT");
    await master.click();
    await back;
    passed("redeem, pop-up and countdown settings, and one switch for all promos");

    // On a page of Kemer UI only the place of the widget can be chosen.
    const live = async (text) => {
        for (const item of (await promo()).codes) {
            const gone = await request(
                page,
                api + "promo/codes/" + item.id,
                "DELETE",
                undefined,
                item.etag,
            );
            assert.equal(gone.status, 200);
        }
        const [from, to] = [Date.now() - 60000, Date.now() + HOUR].map((at) =>
            new Date(at).toISOString(),
        );
        const look = { amount: 100, design: "ticket", rule: "r1", enabled: true };
        const added = await request(page, api + "promo/codes", "POST", {
            ...look,
            codes: [{ code: text, starts_at: from, ends_at: to }],
        });
        assert.equal(added.status, 200, JSON.stringify(added.data));
    };
    // A code that the website refuses for too many players ends by itself, and a red line says so.
    await settle((doc) => (doc.settings.finish_after = 1));
    await live("ENDS1");
    const refuse = async (player) => {
        const { id } = (await promo()).codes.find((one) => one.code === "ENDS1");
        await post("tried", { player, code: id, result: "press" });
        await post("redeemed", { player, code: "ENDS1", result: "fail" });
        await page.reload();
    };
    await refuse("20000200");
    await tab(page, "Schedule");
    const endedOnes = page.getByRole("region", { name: "Codes that ended themselves" });
    await endedOnes.getByText(/ENDS1 ended itself at/).waitFor();
    await row("ENDS1").getByText("Finished", { exact: true }).waitFor();
    await picture(page, "ended-itself");
    await fits("ended-itself");
    await button(endedOnes, "Show again").click();
    await dialog(page)
        .getByText(/All players will see this code at once/)
        .waitFor();
    await button(dialog(page), "Show to all players").click();
    await endedOnes.waitFor({ state: "detached" });
    assert.equal((await promo()).codes[0].enabled, true);
    await settle((doc) => (doc.settings.finish_after = 1000));
    passed("a code that the website refuses for too many players ends by itself, and says so");

    // One button for an emergency, on both pages about codes. It asks once, and everything comes back.
    await live("STOP1");
    await page.reload();
    await button(page, "Stop everything").click();
    await dialog(page).getByText("Every promo code, personal code, test and announcement").waitFor();
    await picture(page, "stop-ask");
    await button(dialog(page), "Cancel").click();
    await dialog(page).waitFor({ state: "detached" });
    assert.equal((await promo()).stopped_at, null);
    await button(page, "Stop everything").click();
    await button(dialog(page), "Stop everything").click();
    const halted = page.getByRole("region", { name: "Everything is stopped" });
    await halted.getByText(/Everything is stopped since/).waitFor();
    const views = async () =>
        (await post("player", { player: "20000002" })).views.map((one) => one.code);
    assert.deepEqual(await views(), []);
    await page.getByText("Widget only, no pop-up").waitFor();
    await picture(page, "stopped");
    await fits("stopped");
    await place(page, "Personal codes");
    await halted.waitFor();
    await button(halted, "Start again").click();
    await halted.waitFor({ state: "detached" });
    await button(page, "Stop everything").waitFor();
    assert.deepEqual(await views(), ["STOP1"]);
    assert.equal((await promo()).stopped_at, null);
    passed("one button stops everything after one question, and another brings it back");

    await live("ONPAGE1");
    await place(page, "Pages");
    const id = await newPage(page, "Bonus page", "Tournament");
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(page, "Promo code");
    await dialog(page).frameLocator("iframe").getByText("ONPAGE1").waitFor();
    await button(dialog(page), "Use it").click();
    await outline(page).filter({ hasText: "Promo code" }).waitFor();
    await canvas(page).frameLocator('iframe[title="Promo code"]').getByText("ONPAGE1").waitFor();
    await button(page, "Open Promo codes").waitFor();
    await canvas(page).locator('iframe[title="Promo code"]').scrollIntoViewIfNeeded();
    await picture(page, "page-editor");
    // The widget of the features stands on the same page, whatever the codes do.
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(page, "Features");
    await dialog(page).frameLocator("iframe").locator(".fd section").waitFor();
    await picture(page, "add-features");
    await button(dialog(page), "Use it").click();
    await outline(page).filter({ hasText: "Features" }).waitFor();
    const feature = 'iframe[title="Features"]';
    await canvas(page).frameLocator(feature).locator(".fd section").waitFor();
    await button(page, "Open Features").waitFor();
    // The winners come from the website, so the Studio shows an example of them.
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(page, "Winners");
    await dialog(page).frameLocator("iframe").getByText("Example").first().waitFor();
    await picture(page, "add-winners");
    await button(dialog(page), "Use it").click();
    await outline(page).filter({ hasText: "Winners" }).waitFor();
    const winners = 'iframe[title="Daily and monthly winners"]';
    await canvas(page).frameLocator(winners).getByText("Monthly winners").waitFor();
    await canvas(page).locator(winners).scrollIntoViewIfNeeded();
    await picture(page, "page-winners");
    await button(page, "Open Embed codes").waitFor();
    await saved(page);
    const { document: made } = await read(page, api + "pages/" + id + "/draft");
    assert.deepEqual(Object.keys(made.nodes.find((node) => node.kind === "promo_widget")).sort(), [
        "id",
        "kind",
    ]);
    await button(page, "Publish").click();
    // The prizes have a button without a link.
    await dialog(page).getByRole("textbox").fill("https://example.com/play");
    await button(dialog(page), "Use this link and publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    const visitor = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await goalsNext(visitor);
    const seen = watch(await visitor.newPage());
    await seen.goto(origin + "/p/" + id);
    const frame = seen.locator('iframe[title="Promo code"]');
    await seen.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE1").waitFor();
    assert.equal(await frame.evaluate((el) => el.clientHeight), 224);
    await seen.frameLocator(feature).getByText("2 Goals Ahead").waitFor();
    assert.equal(await seen.locator(feature).evaluate((el) => el.clientHeight), 224);
    await seen.locator(feature).scrollIntoViewIfNeeded();
    await picture(seen, "page-features");
    // Away from the website nobody has a list, and no example shows.
    assert.equal(await seen.locator("section.winners_widget").evaluate((el) => el.clientHeight), 0);
    await seen.setViewportSize({ width: 390, height: 800 });
    assert.equal(await seen.locator(feature).evaluate((el) => el.clientHeight), 292);
    assert.equal(await frame.evaluate((el) => el.clientHeight), 292);
    await live("ONPAGE2");
    await seen.reload();
    await seen.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE2").waitFor();
    await frame.scrollIntoViewIfNeeded();
    await picture(seen, "page-phone");
    // Without a code the promo widget explains the feature, and the other section goes.
    await turn(false);
    await seen.reload();
    await seen.frameLocator('iframe[title="Promo code"]').getByText("2 Goals Ahead").waitFor();
    await seen.locator(feature).waitFor({ state: "hidden" });
    assert.equal(await seen.locator("section.feature_widget").isVisible(), false);
    await turn(true);
    await seen.reload();
    await seen.frameLocator(feature).getByText("2 Goals Ahead").waitFor();
    await visitor.close();
    passed(
        "a page gets the widget as a section, and follows new codes without being published again",
    );

    // Somebody who may not publish looks, and nothing more.
    const other = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const guest = watch(await other.newPage());
    await signIn(guest, fixture.credentials.viewer);
    await place(guest, "Promo codes");
    await guest.getByText("Only people who may publish can change them").waitFor();
    await guest.locator('article[data-code="ONPAGE2"]').waitFor();
    assert.equal(await button(guest, "Add codes").count(), 0);
    assert.equal(await button(guest, "Edit ONPAGE2").count(), 0);
    await tab(guest, "Rules");
    assert.equal(await guest.getByLabel("Rule 1").isDisabled(), true);
    await other.close();
    passed("people who may not publish can look and change nothing");

    // The Studio on a phone.
    await page.goto(origin + "/admin/brands/" + fixture.brand + "/promo");
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 800 });
        for (const name of [
            "Schedule",
            "Results",
            "Rules",
            "Designs",
            "Holidays",
            "Announcements",
            "Waiting messages",
            "Settings",
            "Embed codes",
        ]) {
            await tab(page, name);
            await page.waitForTimeout(250);
            await fits(name);
            if (width === 390) await picture(page, "phone-" + name.toLowerCase().replace(" ", "-"));
        }
        await page.goto(origin + "/admin/brands/" + fixture.brand + "/features");
        await page.locator("[data-feature]").first().waitFor();
        await page.waitForTimeout(250);
        await fits("Features");
        if (width === 390) await picture(page, "phone-features");
        await page.goto(origin + "/admin/brands/" + fixture.brand + "/promo");
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    // A picture in an announcement is public. The next checks need it private again.
    await settle((doc) => (doc.notices = doc.notices.map((one) => ({ ...one, image: null }))));
    passed("every part of the place fits a phone and a computer");
});
