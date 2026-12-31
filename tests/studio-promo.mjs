// Promo codes: the place in the Studio, and what players then see on another website.
import assert from "node:assert/strict";
import { checkPopup, checkRedeem, checkWidget } from "./promo-checks.mjs";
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
    assert.match(await phone.innerText(), /250/);
    assert.match(await phone.innerText(), /ለዚህ ኮድ ብቻ/);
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
    await page.getByRole("textbox", { name: /^Button/ }).fill("{amount} ብር ይውሰዱ");
    await page.getByLabel("Shape of the widget").selectOption("fasika");
    await page.getByLabel("Background", { exact: true }).fill("#203040");
    const wide = page.getByRole("img", { name: "Widget on a computer" });
    await wide.getByText("100 ብር ይውሰዱ").waitFor();
    assert.equal(await wide.locator(".w-fasika").count(), 1);
    await button(page, "Choose image").click();
    await dialog(page).getByRole("button", { name: "Use Studio brand logo.webp" }).click();
    await wide
        .locator('.wart img[src*="' + fixture.logo + '"]')
        .first()
        .waitFor({ state: "attached" });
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
    await page.getByLabel("Wish", { exact: true }).fill("መልካም የጥምቀት በዓል!");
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
    await page.getByLabel("New Telegram account").fill("https://t.me/Test_support1");
    assert.equal(await page.getByLabel("New Telegram account").inputValue(), "@Test_support1");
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

    // The codes for the website, as a person copies them.
    await tab(page, "Embed codes");
    const websites = ["http://localhost:8591", "http://localhost:8592", "http://localhost:8593"];
    for (const website of websites) {
        await page.getByLabel("Website address").fill(website);
        await button(page, "Allow website").click();
        await button(page, "Remove " + website).waitFor();
    }
    const code = (name) => page.getByLabel(name + " code", { exact: true }).inputValue();
    const address = origin + "/embed/promo/" + fixture.brand;
    const kemer = {
        address,
        widget: await code("Widget"),
        popup: await code("Pop-up"),
        redeem: await code("Redeem script"),
    };
    assert.match(
        kemer.widget,
        /^<iframe src="[^"]+\/widget" title="Promo code" width="100%" height="292"/,
    );
    for (const text of [kemer.popup, kemer.redeem]) {
        assert.ok(text.includes(JSON.stringify(address)) && !text.includes("__KEMER__"));
        // Some website editors break other letters.
        assert.match(text, /^[\x00-\x7f]*$/);
    }
    await picture(page, "embed");
    passed("three codes to paste once");

    // On a page of Kemer UI only the place of the widget can be chosen.
    const clear = async () => {
        for (const item of (await promo()).codes)
            assert.equal(
                (
                    await request(
                        page,
                        api + "promo/codes/" + item.id,
                        "DELETE",
                        undefined,
                        item.etag,
                    )
                ).status,
                200,
            );
    };
    const change = async (edit) => {
        const { document, etag } = await promo();
        edit(document);
        const result = await request(page, api + "promo", "PUT", { document }, etag);
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    const add = async (codes) => {
        const result = await request(page, api + "promo/codes", "POST", {
            codes: codes.map(([text, from, to]) => ({
                code: text,
                starts_at: new Date(from).toISOString(),
                ends_at: new Date(to).toISOString(),
            })),
            amount: 100,
            design: "ticket",
            rule: "r1",
        });
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    kemer.none = clear;
    kemer.follow = async (codes) => {
        await clear();
        // The checks count whole seconds, as the server keeps them.
        await add(
            codes.map(([text, from, to]) => [
                text,
                Math.floor(from / 1000) * 1000,
                Math.floor(to / 1000) * 1000,
            ]),
        );
    };
    kemer.live = async (text, { popup = "every_visit", url, answers } = {}) => {
        await change((doc) => {
            doc.holidays = [];
            doc.settings.popup = popup;
            if (url) doc.redeem.url = url;
            if (answers) doc.redeem.answers = answers;
        });
        await clear();
        await add([[text, Date.now() - 60000, Date.now() + HOUR]]);
    };
    kemer.notice = (account) =>
        change((doc) => {
            doc.notice.account = account;
            doc.notice.enabled = !!account;
        });
    await kemer.live("ONPAGE1");
    await place(page, "Pages");
    const id = await newPage(page, "Bonus page", "Empty page");
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(page, "Promo code");
    await dialog(page).frameLocator("iframe").getByText("ONPAGE1").waitFor();
    await button(dialog(page), "Use it").click();
    await outline(page).filter({ hasText: "Promo code" }).waitFor();
    await canvas(page).frameLocator("iframe").getByText("ONPAGE1").waitFor();
    await button(page, "Open Promo codes").waitFor();
    await picture(page, "page-editor");
    await saved(page);
    const { document: made } = await read(page, api + "pages/" + id + "/draft");
    assert.deepEqual(Object.keys(made.nodes.at(-1)).sort(), ["id", "kind"]);
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Published" }).waitFor();
    await button(dialog(page), "Close").click();
    const visitor = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const live = watch(await visitor.newPage());
    await live.goto(origin + "/p/" + id);
    const frame = live.locator('iframe[title="Promo code"]');
    await live.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE1").waitFor();
    assert.equal(await frame.evaluate((el) => el.clientHeight), 224);
    await live.setViewportSize({ width: 390, height: 800 });
    assert.equal(await frame.evaluate((el) => el.clientHeight), 292);
    await kemer.live("ONPAGE2");
    await live.reload();
    await live.frameLocator('iframe[title="Promo code"]').getByText("ONPAGE2").waitFor();
    await picture(live, "page-phone");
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
    await page.setViewportSize({ width: 390, height: 800 });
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
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 0, name + " is " + over + " pixels too wide on a phone");
    }
    await picture(page, "studio-phone");
    await page.setViewportSize({ width: 1440, height: 900 });
    passed("every part of the place fits a phone");

    const checks = { browser, kemer, passed, picture };
    await checkWidget({ ...checks, port: 8591 });
    await checkPopup({ ...checks, port: 8592 });
    await checkRedeem({ ...checks, port: 8593 });
});
