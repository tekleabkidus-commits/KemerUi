// Making a page and editing everything on it.
import assert from "node:assert/strict";
import {
    browser,
    button,
    canvas,
    dialog,
    fixture,
    headline,
    hero,
    newPage,
    outline,
    read,
    run,
    saved,
    signIn,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("pages", async (passed) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const draft = (id) => read(page, api + "pages/" + id + "/draft");
    const rows = outline(page);
    const view = canvas(page);
    const title = headline(page);

    const id = await newPage(page, "Edited page", "Homepage");
    const first = await draft(id);
    assert.equal(first.name, "Edited page");
    assert.equal(await rows.count(), first.document.nodes.length);
    passed("a page is made with a name and a starting point");

    // Edit on the page itself
    await title.fill("Win more this summer");
    await title.press("Enter");
    await saved(page, false);
    assert.equal(hero((await draft(id)).document).content.headline.en, "Win more this summer");
    await button(page, "Undo").click();
    await saved(page);
    assert.notEqual(hero((await draft(id)).document).content.headline.en, "Win more this summer");
    await button(page, "Redo").click();
    await saved(page);
    assert.equal(hero((await draft(id)).document).content.headline.en, "Win more this summer");
    passed("text is edited on the page, saves by itself, and can be undone and redone");

    // Sections
    const types = async () => (await draft(id)).document.nodes.map((node) => node.type_key);
    const start = await types();
    await button(page, "Add section").first().click();
    await dialog(page).getByLabel("Search by name, code or motion").fill("countdown");
    await dialog(page).locator('[data-module-family="countdown"] button').first().click();
    await button(dialog(page), "Add this section").click();
    await saved(page);
    assert.equal((await types()).filter((type) => type === "countdown").length, start.filter((type) => type === "countdown").length + 1);
    const row = rows.filter({ has: page.locator('[aria-current="true"]') });
    const more = async (item) => {
        await row.locator("summary").click();
        await button(row, item).click();
        await saved(page);
    };
    const place = async () => (await types()).lastIndexOf("countdown");
    const at = await place();
    await more("Move up");
    assert.equal(await place(), at - 1);
    await more("Move down");
    assert.equal(await place(), at);
    await more("Duplicate");
    assert.equal((await types()).length, start.length + 2);
    await more("Remove");
    assert.equal((await types()).length, start.length + 1);
    await rows.nth(at).getByRole("button").first().click();
    await more("Hide");
    assert.equal((await draft(id)).document.nodes[at].visibility.enabled, false);
    await more("Show");
    await more("Remove");
    assert.deepEqual(await types(), start);
    passed("sections are added, moved, duplicated, hidden and removed");

    // Every setting is reachable, and a design change shows at once
    await rows.nth(start.indexOf("promotion_collection")).getByRole("button").first().click();
    const inspector = page.locator(".k-inspector");
    const tabs = await inspector.getByRole("tab").allInnerTexts();
    assert.deepEqual(tabs, ["Content", "Design", "Motion", "Image", "More"]);
    await inspector.getByRole("tab", { name: "Design" }).click();
    await inspector.locator('select[data-field="design_preset"], [data-field="design_preset"] select').first().selectOption("pocket");
    await view.locator('[data-design="pocket"]').first().waitFor();
    await inspector.getByRole("tab", { name: "Motion" }).click();
    await inspector.locator('[data-field="animation_style"] select').first().selectOption("shine");
    await view.locator('[data-motion="shine"]').first().waitFor();
    await saved(page);
    const cards = (await draft(id)).document.nodes.find((n) => n.type_key === "promotion_collection").content;
    assert.deepEqual([cards.design_preset, cards.animation_style], ["pocket", "shine"]);
    passed("design and motion change on the page as they are chosen");

    // A link for one button
    await rows.nth(start.indexOf("hero")).getByRole("button").first().click();
    await inspector.getByRole("tab", { name: "Content" }).click();
    await button(inspector, "+ Add button").click();
    await inspector.locator(".k-link-field").first().getByRole("button", { name: "New link" }).click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Join now");
    await dialog(page).getByLabel("Address", { exact: true }).fill("https://example.com/join");
    await button(dialog(page), "Add link").click();
    await saved(page);
    assert.equal(hero((await draft(id)).document).actions[0].payload.url, "https://example.com/join");
    passed("a button gets its link without leaving the page");
});
