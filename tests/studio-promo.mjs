// Promo codes: the place in the Studio, and the widget on a page of Kemer UI.
import assert from "node:assert/strict";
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
    await picture(page, "add-code");
    await button(dialog(page), "Add code").click();
    await row("STUDIO1").waitFor();
    const [first] = (await promo()).codes;
    assert.deepEqual(
        [first.code, first.amount, first.design, first.rule, first.own_rule],
        ["STUDIO1", 250, "match", null, "ለዚህ ኮድ ብቻ"],
    );
    assert.equal(Date.parse(first.ends_at) - Date.parse(first.starts_at), 2 * HOUR);
    assert.equal(Date.parse(first.starts_at) % HOUR, 0);
    await button(page, "Add codes").click();
    await tab(page, "Several in a row");
    await dialog(page).getByLabel("Codes, one on each line").fill("ROW1\nROW2\nROW3");
    await button(dialog(page), "Add all").click();
    await row("ROW3").waitFor();
    const list = (await promo()).codes;
    assert.deepEqual(
        list.map((item) => item.code),
        ["STUDIO1", "ROW1", "ROW2", "ROW3"],
    );
    for (let i = 1; i < list.length; i++) assert.equal(list[i].starts_at, list[i - 1].ends_at);
    assert.equal(list[1].rule, "r1");
    passed("codes are added one at a time and many in a row, each in the next free time");

    await button(page, "Edit ROW1").click();
    await button(dialog(page), "3 hours").click();
    await button(dialog(page), "Save changes").click();
    await dialog(page)
        .getByText(/ROW2 already shows .* Two codes can't show at the same time/)
        .waitFor();
    await button(dialog(page), "Use the next free time instead").click();
    const kept = answer("PUT", "/promo/codes/");
    await button(dialog(page), "Save changes").click();
    assert.equal((await kept).status(), 200);
    await dialog(page).waitFor({ state: "detached" });
    const moved = (await promo()).codes.at(-1);
    assert.deepEqual([moved.code, moved.starts_at], ["ROW1", list[3].ends_at]);
    await page.getByLabel("Show ROW2").click();
    await row("ROW2").getByText("Off", { exact: true }).waitFor();
    assert.equal((await promo()).codes.find((item) => item.code === "ROW2").enabled, false);
    await button(page, "Delete ROW3").click();
    await button(dialog(page), "Delete code").click();
    await row("ROW3").waitFor({ state: "detached" });
    await picture(page, "schedule");
    passed("a code is changed, switched off and deleted, and two codes can never overlap");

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
    assert.equal(await page.locator(".k-item").count(), 10);
    await picture(page, "designs");
    await button(page, "Edit Everyday bonus").click();
    await page.getByRole("textbox", { name: "Title", exact: true }).fill("አዲስ ርዕስ");
    await page.getByLabel(/turns into the money of each code/).fill("{amount} ብር ይውሰዱ");
    await page.getByLabel("Shape of the widget").selectOption("fasika");
    await page.getByLabel("Background color").fill("#203040");
    const wide = page.getByRole("img", { name: "Widget on a computer" });
    await wide.getByText("100 ብር ይውሰዱ").waitFor();
    assert.equal(await wide.locator(".w-fasika").count(), 1);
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
        [design.title, design.shape, design.colors.background, design.image],
        ["አዲስ ርዕስ", "fasika", "#203040", fixture.logo],
    );
    await button(page, "Reset to the ready design").click();
    await save();
    assert.equal((await promo()).document.designs[0].title, "የዛሬው ቦነስ");
    await page.getByRole("button", { name: "Back to designs" }).click();
    await button(page, "Duplicate Timket").click();
    await page.getByLabel("Name, only you see it").fill("My own Timket");
    await save();
    await page.getByRole("button", { name: "Back to designs" }).click();
    await button(page, "Delete My own Timket").click();
    await save();
    assert.equal((await promo()).document.designs.length, 10);
    passed(
        "rules and designs are edited, with colors, words, a picture and a shape, and can be reset or copied",
    );

    await tab(page, "Waiting messages");
    await page.getByLabel("Title while nothing is planned").fill("ቶሎ እንመለሳለን");
    await page.getByText("Timket 2027").first().click();
    await page
        .locator("details")
        .filter({ hasText: "Timket 2027" })
        .getByLabel("Wish", { exact: true })
        .fill("መልካም የጥምቀት በዓል!");
    await page
        .getByRole("img", { name: "Widget on a computer" })
        .last()
        .getByText("መልካም የጥምቀት በዓል!")
        .waitFor();
    await button(page, "Add a holiday").click();
    await save();
    const { messages, holidays } = (await promo()).document;
    assert.equal(messages.empty, "ቶሎ እንመለሳለን");
    assert.equal(holidays.length, 6);
    assert.ok(holidays.some((one) => one.title === "መልካም የጥምቀት በዓል!"));
    await picture(page, "messages");
    passed("waiting messages and holiday wishes are edited");

    await tab(page, "Notice");
    const notice = page.getByRole("switch", { name: /The notice is/ });
    assert.equal(await notice.isDisabled(), true, "no account, no notice");
    await page
        .getByRole("textbox", { name: "New Telegram account" })
        .fill("https://t.me/Test_support1");
    assert.equal(
        await page.getByRole("textbox", { name: "New Telegram account" }).inputValue(),
        "@Test_support1",
    );
    assert.equal(await notice.isDisabled(), true, "not saved yet");
    await save();
    await page.waitForFunction(
        () => !document.querySelector(".k-plain-fields [role=switch]").disabled,
    );
    const switched = answer("PUT");
    await notice.click();
    assert.equal((await switched).status(), 200);
    assert.equal((await promo()).document.notice.enabled, true);
    await picture(page, "notice");
    const off = answer("PUT");
    await notice.click();
    await off;
    passed("the notice stays off until its account is filled in and saved");

    await tab(page, "Settings");
    await page.getByText("The website's answers").click();
    await button(page, "Add an answer").click();
    await page.getByLabel("Words of the website 2").fill("already been used");
    await page.getByLabel("Meaning 2").selectOption("used");
    await page.getByLabel("The pop-up opens").selectOption("every_visit");
    await save();
    const { redeem, settings } = (await promo()).document;
    assert.deepEqual(redeem.answers[1], { text: "already been used", result: "used" });
    assert.equal(settings.popup, "every_visit");
    await picture(page, "settings");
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
        const look = { amount: 100, design: "ticket", rule: "r1" };
        const added = await request(page, api + "promo/codes", "POST", {
            ...look,
            codes: [{ code: text, starts_at: from, ends_at: to }],
        });
        assert.equal(added.status, 200, JSON.stringify(added.data));
    };
    await live("ONPAGE1");
    await place(page, "Pages");
    const id = await newPage(page, "Bonus page", "Homepage");
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(page, "Promo code");
    await dialog(page).frameLocator("iframe").getByText("ONPAGE1").waitFor();
    await button(dialog(page), "Use it").click();
    await outline(page).filter({ hasText: "Promo code" }).waitFor();
    await canvas(page).frameLocator('iframe[title="Promo code"]').getByText("ONPAGE1").waitFor();
    await button(page, "Open Promo codes").waitFor();
    await canvas(page).locator('iframe[title="Promo code"]').scrollIntoViewIfNeeded();
    await picture(page, "page-editor");
    await saved(page);
    const { document: made } = await read(page, api + "pages/" + id + "/draft");
    assert.deepEqual(Object.keys(made.nodes.find((node) => node.kind === "promo_widget")).sort(), [
        "id",
        "kind",
    ]);
    await button(page, "Publish").click();
    // The starter page has a button without a link.
    await dialog(page).getByRole("textbox").fill("https://example.com/play");
    await button(dialog(page), "Use this link and publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    const visitor = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const seen = watch(await visitor.newPage());
    await seen.goto(origin + "/p/" + id);
    const frame = seen.locator('iframe[title="Promo code"]');
    await seen.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE1").waitFor();
    assert.equal(await frame.evaluate((el) => el.clientHeight), 224);
    await seen.setViewportSize({ width: 390, height: 800 });
    assert.equal(await frame.evaluate((el) => el.clientHeight), 292);
    await live("ONPAGE2");
    await seen.reload();
    await seen.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE2").waitFor();
    await frame.scrollIntoViewIfNeeded();
    await picture(seen, "page-phone");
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
            "Rules",
            "Designs",
            "Waiting messages",
            "Notice",
            "Settings",
            "Embed codes",
        ]) {
            await tab(page, name);
            await page.waitForTimeout(250);
            await fits(name);
        }
    }
    await picture(page, "studio-phone");
    await page.setViewportSize({ width: 1440, height: 900 });
    passed("every part of the place fits a phone and a computer");
});
