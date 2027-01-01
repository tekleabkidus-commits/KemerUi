// Settings, search, a person who may only look, and the Studio on a phone.
import assert from "node:assert/strict";
import {
    browser,
    button,
    dialog,
    fixture,
    newPage,
    outline,
    place,
    read,
    request,
    run,
    saved,
    setting,
    signIn,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("settings", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);

    // Something to find and to look at
    await newPage(page, "Find this page", "Tournament");
    await button(page, "Back to Pages").click();

    // Settings
    await place(page, "Settings");
    await setting(page, /^Links/);
    await button(page, "New link").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Deposit now");
    await dialog(page).getByLabel("Address", { exact: true }).fill("https://example.com/deposit");
    await button(dialog(page), "Add link").click();
    await saved(page);
    assert.equal(
        (await read(page, api + "destinations/draft")).document.actions[0].id,
        "deposit-now",
    );
    passed("a shared link is made once for all pages");

    // A short link needs no domain. It follows the websites of the brand.
    await setting(page, /^Websites/);
    for (const site of ["builder.example", "betting.example"]) {
        await page.getByLabel("Website address").fill(site);
        await button(page, "Allow website").click();
        await button(page, "Remove https://" + site).waitFor();
    }
    await button(page, "Make https://betting.example the main website").click();
    await button(page, "Make https://builder.example the main website").waitFor();
    assert.equal((await read(page, api + "workspace")).origins[0], "https://betting.example");
    await picture(page, "websites");
    await setting(page, /^Links/);
    await button(page, "New link").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Promotions");
    const address = dialog(page).getByLabel("Address", { exact: true });
    await dialog(page).getByLabel("Open in").waitFor();
    for (const [typed, answer] of [
        ["en/promotions", /Start with a slash for your own website/],
        ["//evil.example", /Start with one slash/],
        ["http://betting.example/en", /must start with https/],
    ]) {
        await address.fill(typed);
        await address.blur();
        await dialog(page).getByText(answer).waitFor();
        await button(dialog(page), "Add link").click();
        assert.equal(await dialog(page).count(), 1, typed + " is not saved");
    }
    await address.fill("https://betting.example/en/promotions");
    await dialog(page).getByText(/Type \/en\/promotions instead/).waitFor();
    await address.blur();
    assert.equal(await address.inputValue(), "/en/promotions");
    // Pasted as it is copied from the browser, the domain goes at once.
    await address.fill("");
    await address.focus();
    await page.evaluate(() => {
        const input = document.activeElement;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(
            input,
            "betting.example/en/play/jetx?a=1",
        );
        input.dispatchEvent(
            new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
        );
    });
    assert.equal(await address.inputValue(), "/en/play/jetx?a=1");
    await address.fill("https://betting.example.evil.example/en");
    await address.blur();
    assert.equal(await address.inputValue(), "https://betting.example.evil.example/en");
    await address.fill(" /en/promotions ");
    assert.equal(await address.inputValue(), "/en/promotions");
    await dialog(page).getByText(/^Opens betting\.example\/en\/promotions, or the same page/).waitFor();
    assert.equal(await dialog(page).getByLabel("Open in").count(), 0, "it always stays in the tab");
    await button(dialog(page), "Check link").click();
    await dialog(page)
        .getByRole("status")
        .filter({ hasText: "Opens https://betting.example/en/promotions" })
        .waitFor();
    await picture(page, "short-link");
    await button(dialog(page), "Add link").click();
    await saved(page);
    assert.equal(
        (await read(page, api + "destinations/draft")).document.actions[1].payload.url,
        "/en/promotions",
    );
    passed("a link of the website itself is typed without its domain");

    await setting(page, /^Team/);
    const person = "person-" + Date.now() + "@example.org";
    await button(page, "Invite someone").click();
    await dialog(page).getByLabel("Email").fill(person);
    await button(dialog(page), "Send invitation").click();
    await page.getByText(person).first().waitFor();
    passed("someone is invited to the team");

    for (const name of [/look/i, /history/i, /connections/i, /brands/i, /account/i]) {
        await setting(page, name);
        await page.locator(".k-loading").first().waitFor({ state: "detached" });
        assert.equal(await page.locator(".k-problem").count(), 0, String(name));
    }
    await setting(page, /look/i);
    await page.getByRole("tab", { name: "Small words" }).or(button(page, "Small words")).first().click();
    await page.getByLabel("Days", { exact: true }).fill("ቀን");
    await page.getByLabel("Ends", { exact: true }).fill("ያበቃል");
    await saved(page);
    await picture(page, "small-words");
    const words = async () => (await read(page, api + "settings/draft")).document.words;
    assert.deepEqual(await words(), { Days: "ቀን", Ends: "ያበቃል" });
    await page.getByLabel("Ends", { exact: true }).fill("");
    await saved(page);
    assert.deepEqual(await words(), { Days: "ቀን" });
    passed("the small words that sections add can be written anew");

    await setting(page, /^Trash/);
    await page
        .locator(".k-row, .k-item")
        .filter({ hasText: "Archived Studio sample" })
        .getByRole("button", { name: "Bring back" })
        .click();
    await outline(page).first().waitFor();
    await button(page, "Back to Sections").click();
    await place(page, "Pages");
    passed("every settings screen opens, and the trash gives things back");

    // Search
    await page.keyboard.press("Control+k");
    await dialog(page).getByLabel("Search pages, sections and settings").fill("Find this");
    await dialog(page)
        .getByRole("button", { name: /^Find this page/ })
        .waitFor();
    await page.keyboard.press("Enter");
    await outline(page).first().waitFor();
    await page.goBack();
    await page.locator(".k-side").waitFor();
    passed("search opens a page, and Back returns");

    // Someone who may only look
    const viewer = watch(
        await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(),
    );
    await signIn(viewer, fixture.credentials.viewer);
    await viewer.locator(".k-item").first().waitFor();
    assert.equal(await button(viewer, "New page").count(), 0);
    await viewer.locator(".k-item").first().getByRole("button").first().click();
    await outline(viewer).first().waitFor();
    for (const name of ["Publish", "Add section", "Undo"])
        assert.equal(await button(viewer, name).count(), 0, name);
    assert.equal(await viewer.locator("[contenteditable=true]").count(), 0);
    assert.equal((await request(viewer, api + "submissions?page=1")).status, 403);
    assert.equal(
        (await request(viewer, api.replace(fixture.brand, fixture.foreign_brand) + "pages?page=1"))
            .status,
        404,
    );
    passed("a viewer can look but not change, and never sees another brand");

    // A phone
    const phone = watch(
        await browser.newPage({
            viewport: { width: 390, height: 844 },
            storageState: await page.context().storageState(),
        }),
    );
    await phone.goto(page.url());
    for (const name of ["Pages", "Library", "Images", "Data", "Settings"]) {
        await place(phone, name);
        await phone.waitForLoadState("networkidle");
        assert.ok(
            await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            name + " fits a phone",
        );
    }
    await place(phone, "Pages");
    await phone.locator(".k-item").first().getByRole("button").first().click();
    const panels = phone.getByRole("navigation", { name: "Editor panels" });
    await panels.waitFor();
    assert.ok(
        await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "The editor fits a phone",
    );
    await picture(phone, "phone-editor");
    passed("everything fits and works on a phone");
});
