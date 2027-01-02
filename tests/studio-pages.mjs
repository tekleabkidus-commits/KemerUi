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
await run("pages", async (passed, picture) => {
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
    assert.equal(
        (await types()).filter((type) => type === "countdown").length,
        start.filter((type) => type === "countdown").length + 1,
    );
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

    // The quick menu comes with its words, links and animation, and both can change
    await button(page, "Add section").first().click();
    await dialog(page).getByRole("tab", { name: "Quick menu" }).click();
    await dialog(page).getByLabel("Words to start with").selectOption("am");
    await dialog(page).getByText("ዲፖዚት").first().waitFor();
    await dialog(page).getByLabel("Words to start with").selectOption("en");
    await dialog(page).getByLabel("Animation").selectOption("none");
    await button(dialog(page), "Use it").click();
    await saved(page);
    const menu = async () => (await draft(id)).document.nodes.find((n) => n.variant === "slim_bar");
    assert.equal((await menu()).content.animation_style, "none");
    assert.deepEqual(
        (await menu()).actions.map((link) => link.payload.url),
        ["/en/sport", "/en/sport/live", "/en/lobby/fastgames", "/en/pages/3864/1"],
    );
    await page.locator(".k-inspector").getByRole("tab", { name: "Motion" }).click();
    await page.locator(".k-inspector").getByLabel("Animation").selectOption("float");
    await view.locator(".slim_bar[data-menu-motion]").waitFor();
    await saved(page);
    assert.equal((await menu()).content.animation_style, "float");
    await picture(page, "quick-menu");
    await more("Remove");
    assert.deepEqual(await types(), start);
    passed("the quick menu is added with its links, and its animation is turned on and off");

    // The quick access comes with its links and videos, and a ticket has fields for them
    await button(page, "Add section").first().click();
    await dialog(page).getByRole("tab", { name: "Quick access" }).click();
    await dialog(page).getByLabel("Words to start with").selectOption("am");
    await dialog(page).getByText("ማውጣት").first().waitFor();
    await button(dialog(page), "Use it").click();
    await saved(page);
    const access = async () => (await draft(id)).document.nodes.find((n) => n.variant === "tickets");
    assert.deepEqual(
        (await access()).actions.map((link) => link.payload.url.replace(/^(https:..[^/]+).*/, "$1")),
        [
            "/en/pages/3864/1",
            "https://player.mediadelivery.net",
            "/en/pages/3864/1#withdraw",
            "https://player.mediadelivery.net",
            "https://t.me",
        ],
    );
    await view.locator(".tickets[data-menu-motion] .how").first().waitFor();
    const settings = page.locator(".k-inspector");
    await settings.getByRole("tab", { name: "Content" }).click();
    await settings.locator(".k-entry > summary").first().click();
    await settings.locator('[data-field="items.0.how_action"]').waitFor();
    await settings.locator('[data-field="items.0.how_label"] textarea').fill("ቪዲዮ");
    await view.locator(".tickets .how").filter({ hasText: "ቪዲዮ" }).waitFor();
    await saved(page);
    assert.equal((await access()).content.items[0].how_label.en, "ቪዲዮ");
    assert.equal(await settings.locator('[data-field="items.0.highlight"]').count(), 0);
    await picture(page, "quick-access");
    await more("Remove");
    assert.deepEqual(await types(), start);
    passed("the quick access is added with its links and videos, and the words of its button change");

    // Every setting is reachable, and a design change shows at once
    await rows.nth(start.indexOf("promotion_collection")).getByRole("button").first().click();
    const inspector = page.locator(".k-inspector");
    const tabs = await inspector.getByRole("tab").allInnerTexts();
    assert.deepEqual(tabs, ["Content", "Design", "Size", "Motion", "Image", "More"]);
    await inspector.getByRole("tab", { name: "Design" }).click();
    await inspector
        .locator('select[data-field="design_preset"], [data-field="design_preset"] select')
        .first()
        .selectOption("pocket");
    await view.locator('[data-design="pocket"]').first().waitFor();
    await inspector.getByRole("tab", { name: "Motion" }).click();
    await inspector.locator('[data-field="animation_style"] select').first().selectOption("shine");
    await view.locator('[data-motion="shine"]').first().waitFor();
    await saved(page);
    const cards = (await draft(id)).document.nodes.find(
        (n) => n.type_key === "promotion_collection",
    ).content;
    assert.deepEqual([cards.design_preset, cards.animation_style], ["pocket", "shine"]);
    passed("design and motion change on the page as they are chosen");

    // A link for one button
    await rows.nth(start.indexOf("hero")).getByRole("button").first().click();
    await inspector.getByRole("tab", { name: "Content" }).click();
    await button(inspector, "+ Add button").click();
    await inspector
        .locator(".k-link-field")
        .first()
        .getByRole("button", { name: "New link" })
        .click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Join now");
    await dialog(page).getByLabel("Address", { exact: true }).fill("https://example.com/join");
    await button(dialog(page), "Add link").click();
    await saved(page);
    assert.equal(
        hero((await draft(id)).document).actions[0].payload.url,
        "https://example.com/join",
    );
    passed("a button gets its link without leaving the page");

    // Longer text with headings, lists, bold and a link
    await button(page, "Add section").first().click();
    await dialog(page).getByLabel("Search by name, code or motion").fill("rich");
    await dialog(page).locator('[data-module-family="rich_text"] button').first().click();
    await button(dialog(page), "Add this section").click();
    const text = inspector.locator(".k-rich-field").first();
    const kind = inspector.getByLabel("Kind of text");
    const words = (count) =>
        page.evaluate((n) => {
            for (let i = 0; i < n; i++) getSelection().modify("extend", "backward", "word");
        }, count);
    await text.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Rules");
    await kind.selectOption("heading-2");
    await page.keyboard.press("Enter");
    await kind.selectOption("paragraph");
    await page.keyboard.type("Play before Friday");
    await words(1);
    await button(inspector, "Bold").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await button(inspector, "Bold").click();
    await page.keyboard.type("First");
    await kind.selectOption("bullet_list");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Second step");
    await words(1);
    await inspector.getByLabel("Link of the selected words").selectOption("+");
    await dialog(page).getByLabel("Name", { exact: true }).fill("Terms");
    await dialog(page).getByLabel("Address", { exact: true }).fill("https://example.com/terms");
    await button(dialog(page), "Add link").click();
    await text.locator("a", { hasText: "step" }).waitFor();
    await saved(page);
    const written = (await draft(id)).document.nodes.find((node) => node.type_key === "rich_text");
    assert.equal(written.actions[0].payload.url, "https://example.com/terms");
    const plain = (value) => ({ type: "text", text: value });
    const entry = (...children) => ({
        type: "list_item",
        children: [{ type: "paragraph", children }],
    });
    assert.deepEqual(written.content.body.en.children, [
        { type: "heading", level: 2, children: [plain("Rules")] },
        {
            type: "paragraph",
            children: [plain("Play before "), { ...plain("Friday"), marks: ["strong"] }],
        },
        {
            type: "bullet_list",
            children: [
                entry(plain("First")),
                entry(plain("Second "), {
                    type: "link",
                    action_id: written.actions[0].id,
                    children: [plain("step")],
                }),
            ],
        },
    ]);
    await view.locator(".prose li a.inline-link", { hasText: "step" }).waitFor();
    await picture(page, "text");
    await button(page, "Undo").click();
    await text.locator("a").waitFor({ state: "detached" });
    passed("longer text is written with headings, lists, bold and links");
});
