// Every place around the pages: Library, Images, Data and Settings, then a
// person who may only look, and the Studio on a phone.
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
    ready,
    request,
    run,
    saved,
    setting,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("places", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const row = (name) => page.locator(".k-item").filter({ hasText: name }).first();
    const id = () => page.url().match(/[0-9a-f-]{36}/g).at(-1);

    // Library: a shared section goes live and onto a page
    await place(page, "Library");
    await tab(page, "Shared sections");
    await button(page, "New section").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Rules everywhere");
    await dialog(page).getByLabel("Kind of section").selectOption("legal");
    await button(dialog(page), "Create section").click();
    await outline(page).first().waitFor();
    const shared = id();
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Published" }).waitFor();
    await button(dialog(page), "Close").click();
    await button(page, "Back to Sections").click();
    passed("a shared section is made and published");

    await tab(page, "Footers");
    await button(page, "New footer").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Main footer");
    await button(dialog(page), "Create footer").click();
    await outline(page).first().waitFor();
    const footer = id();
    await button(page, "Back to Footers").click();
    await button(row("Main footer"), "Make standard").click();
    await button(dialog(page), "Make standard").click();
    await row("Main footer").getByText("Standard footer").waitFor();
    assert.equal((await read(page, api + "settings/draft")).document.default_footer_id, footer);
    passed("a footer becomes the standard of the brand");

    await tab(page, "Templates");
    await button(page, "New template").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("House style");
    await button(dialog(page), "Create template").click();
    await page.getByRole("button", { name: "Add section" }).first().click();
    await dialog(page).getByLabel("Search by name, code or motion").fill("hero");
    await dialog(page).locator('[data-module-family="hero"] button').first().click();
    await button(dialog(page), "Add this section").click();
    await saved(page);
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Published" }).waitFor();
    await button(dialog(page), "Close").click();
    await button(page, "Back to Templates").click();
    await tab(page, "Section designs");
    await page.locator(".module-choice").first().waitFor();
    await place(page, "Pages");
    await newPage(page, "From my template", "House style");
    assert.equal(await outline(page).count(), 1);
    await page.getByRole("button", { name: "Add section" }).first().click();
    await tab(dialog(page), "Shared sections");
    await dialog(page).locator(".k-row").filter({ hasText: "Rules everywhere" }).getByRole("button").first().click();
    await saved(page);
    const made = await read(page, api + "pages/" + id() + "/draft");
    assert.equal(made.document.nodes.find((node) => node.kind === "shared_module").shared_module_id, shared);
    await button(page, "Back to Pages").click();
    passed("a template starts a new page, and the page uses the shared section");

    // Images
    await place(page, "Images");
    await page.getByLabel("Upload files").setInputFiles("public/design-presets/stadium.webp");
    const tile = page.locator(".k-media-grid").getByRole("button", { name: /stadium/ }).first();
    await tile.waitFor();
    await tile.click();
    await dialog(page).getByLabel("Description for people who cannot see it").fill("A stadium at night");
    await button(dialog(page), "Save").click();
    await page.waitForFunction(() => !document.querySelector("dialog[open]") || document.querySelector(".k-toast"));
    const files = await read(page, api + "media?page=1&search=stadium");
    assert.ok(files.items.some((file) => file.metadata?.alt?.en === "A stadium at night" || file.alt?.en === "A stadium at night"), JSON.stringify(files.items[0]).slice(0, 400));
    passed("a picture is uploaded and described");

    // Data
    await page.goto(new URL(page.url()).origin + "/admin/brands/" + fixture.brand + "/data/tables");
    await ready(page);
    await button(page, "New table").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("July ranking");
    await button(dialog(page), "Create table").click();
    await page.locator(".k-record").waitFor();
    await button(page.locator(".k-record"), "+ Add item").first().click();
    await saved(page);
    assert.equal((await read(page, api + "datasets/" + id() + "/draft")).document.records.length, 1);
    await button(page, "Back to Tables").click();
    await tab(page, "Forms");
    await row("Studio contact sample").waitFor();
    await tab(page, "Messages");
    await page.getByRole("button", { name: /^Read message from/ }).first().click();
    await dialog(page).getByText("Studio synthetic inbox message").waitFor();
    await button(dialog(page), "Mark as closed").click();
    await dialog(page).getByText("Closed", { exact: true }).waitFor();
    await button(dialog(page), "Close").click();
    assert.ok(!(await page.content()).includes("Expired fixture"));
    passed("tables hold rows, and messages are read and closed");

    // Settings
    await place(page, "Settings");
    await setting(page, /^Links/);
    await button(page, "New link").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Deposit now");
    await dialog(page).getByLabel("Address", { exact: true }).fill("https://example.com/deposit");
    await button(dialog(page), "Add link").click();
    await saved(page);
    assert.equal((await read(page, api + "destinations/draft")).document.actions[0].id, "deposit-now");
    passed("a shared link is made once for all pages");

    await setting(page, /websites/i);
    await page.getByLabel("Website address").fill("shop.example.com");
    await button(page, "Allow website").click();
    await button(page, "Remove https://shop.example.com").waitFor();
    await page.getByLabel("Website address").fill("not a site");
    await button(page, "Allow website").click();
    await page.getByRole("alert").first().waitFor();
    await button(page, "Remove https://shop.example.com").click();
    await button(page, "Remove https://shop.example.com").waitFor({ state: "detached" });
    passed("websites are allowed and removed, and a wrong address is explained");

    await setting(page, /^Team/);
    await button(page, "Invite someone").click();
    await dialog(page).getByLabel("Email").fill("new-person@example.org");
    await button(dialog(page), "Send invitation").click();
    await page.getByText("new-person@example.org").first().waitFor();
    passed("someone is invited to the team");

    for (const name of [/look/i, /history/i, /connections/i, /brands/i, /account/i]) {
        await setting(page, name);
        await page.locator(".k-loading").first().waitFor({ state: "detached" });
        assert.equal(await page.locator(".k-problem").count(), 0, String(name));
    }
    await setting(page, /^Trash/);
    await page.locator(".k-row, .k-item").filter({ hasText: "Archived Studio sample" }).getByRole("button", { name: "Bring back" }).click();
    await page.getByText("Archived Studio sample").first().waitFor({ state: "detached" });
    passed("every settings screen opens, and the trash gives things back");

    // Search
    await page.keyboard.press("Control+k");
    await dialog(page).getByLabel("Search pages, sections and settings").fill("From my temp");
    await dialog(page).getByRole("button", { name: /^From my template/ }).waitFor();
    await page.keyboard.press("Enter");
    await outline(page).first().waitFor();
    await page.goBack();
    await page.locator(".k-side").waitFor();
    passed("search opens a page, and Back returns");

    // Someone who may only look
    const viewer = watch(await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage());
    await signIn(viewer, fixture.credentials.viewer);
    await viewer.locator(".k-item").first().waitFor();
    assert.equal(await button(viewer, "New page").count(), 0);
    await viewer.locator(".k-item").first().getByRole("button").first().click();
    await outline(viewer).first().waitFor();
    for (const name of ["Publish", "Add section", "Undo"]) assert.equal(await button(viewer, name).count(), 0, name);
    assert.equal(await viewer.locator("[contenteditable=true]").count(), 0);
    assert.equal((await request(viewer, api + "submissions?page=1")).status, 403);
    assert.equal((await request(viewer, api.replace(fixture.brand, fixture.foreign_brand) + "pages?page=1")).status, 404);
    passed("a viewer can look but not change, and never sees another brand");

    // A phone
    const phone = watch(await browser.newPage({ viewport: { width: 390, height: 844 }, storageState: await page.context().storageState() }));
    await phone.goto(page.url());
    for (const name of ["Pages", "Library", "Images", "Data", "Settings"]) {
        await place(phone, name);
        await phone.waitForLoadState("networkidle");
        assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " fits a phone");
    }
    await place(phone, "Pages");
    await phone.locator(".k-item").first().getByRole("button").first().click();
    const panels = phone.getByRole("navigation", { name: "Editor panels" });
    await panels.waitFor();
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "The editor fits a phone");
    await picture(phone, "phone-editor");
    passed("everything fits and works on a phone");
});
