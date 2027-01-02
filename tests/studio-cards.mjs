// The color cards in the editor: a design for all cards or for one, and for every
// card its own person, animation and word.
import assert from "node:assert/strict";
import {
    browser,
    button,
    canvas,
    fixture,
    newPage,
    outline,
    read,
    run,
    saved,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("cards", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const id = await newPage(page, "Color cards", "Promotions");
    const content = async () =>
        (await read(page, api + "pages/" + id + "/draft")).document.nodes.find(
            (n) => n.type_key === "promotion_collection",
        ).content;
    await outline(page).nth(1).getByRole("button").first().click();
    const inspector = page.locator(".k-inspector");
    const view = canvas(page);
    const menu = (field) =>
        inspector
            .locator(`select[data-field$="${field}"], [data-field$="${field}"] select`)
            .filter({ visible: true })
            .first();
    const choose = (field, value) => menu(field).selectOption(value);
    const shownTile = (id) =>
        inspector.locator(`[data-person="${id}"]`).filter({ visible: true });
    const edit = async (title) => {
        const list = inspector.locator(".k-cards select");
        const option = list.locator("option", { hasText: title }).first();
        await list.selectOption(await option.getAttribute("value"));
    };
    const shown = (card) => view.locator(`.kd-promotion:has([data-promotion="${card}"])`);

    await tab(page, "Design");
    await choose("design_preset", "blocks");
    await view.locator('.kd-promotion[data-design="blocks"]').nth(13).waitFor({ state: "attached" });
    await view.locator(".kd-box[data-run]").first().waitFor({ state: "attached" });
    await picture(page, "blocks");
    passed("one choice gives every card its colors, its person and its moving box");

    await edit("Accumulator Bonus");
    await choose("design_preset", "night");
    await tab(page, "Image");
    await shownTile("amazed-man-1").waitFor();
    assert.equal(await inspector.locator(".k-people button").filter({ visible: true }).count(), 6);
    await page.waitForFunction(() => {
        const tiles = [...document.querySelectorAll(".k-people img")].filter((img) => img.checkVisibility());
        return tiles.length === 6 && tiles.every((img) => img.complete && img.naturalWidth);
    });
    await picture(page, "people");
    await shownTile("amazed-woman-2").click();
    await saved(page);
    let cards = (await content()).items;
    const bonus = cards.find((c) => c.artwork_preset === "accumulator");
    assert.deepEqual([bonus.design_preset, bonus.person_preset], ["night", "amazed-woman-2"]);
    assert.ok(cards.every((c) => c === bonus || (!c.design_preset && !c.person_preset)));
    // Choosing the card brought it into view.
    await shown(bonus.id).locator('source[srcset*="amazed-woman-2"]').waitFor({ state: "attached" });
    passed("one card gets another design and another person, the others stay");

    await edit("Partial Cash Out");
    await tab(page, "Motion");
    const box = menu("box_animation");
    assert.match(await box.locator("option").first().textContent(), /half of the pile/);
    await box.selectOption("half_slide");
    await picture(page, "animation");
    await tab(page, "Content");
    await inspector.getByLabel(/^Word in the animation/).filter({ visible: true }).fill("ግማሽ");
    await saved(page);
    cards = (await content()).items;
    const part = cards.find((c) => c.artwork_preset === "partial-cashout");
    assert.deepEqual([part.box_animation, part.box_word], ["half_slide", { en: "ግማሽ" }]);
    await shown(part.id).locator('[data-box="half_slide"]').waitFor({ state: "attached" });
    passed("one card gets another animation and its own word in it");

    // A card follows its new bonus with every word that nobody had changed.
    await edit("Big Odds");
    await inspector.getByLabel(/^Summary/).filter({ visible: true }).fill("Our own words");
    await tab(page, "Image");
    await choose("artwork_preset", "edit-your-bet");
    await saved(page);
    const changed = (await content()).items[3];
    assert.deepEqual(
        [changed.title.en, changed.highlight_value.en, changed.highlight_unit.en, changed.summary.en],
        ["Edit Your Bet", "EDIT", "YOUR BET", "Our own words"],
    );
    await shown(changed.id).locator('[data-box="edit_stake"]').waitFor({ state: "attached" });
    passed("Big Odds becomes Edit Your Bet with one choice");

    // One press gives every card its ready line in the other language.
    await inspector.locator(".k-cards select").selectOption("");
    await tab(page, "Content");
    await inspector.getByRole("button", { name: "Amharic", exact: true }).filter({ visible: true }).click();
    await saved(page);
    const lines = (await content()).items.map((c) => c.summary.en);
    assert.equal(lines[3], "Our own words");
    assert.ok(lines.every((line, i) => i === 3 || /[\u1200-\u137f]/.test(line)), `${lines}`);
    await shown(changed.id).getByText("Our own words").waitFor({ state: "attached" });
    await picture(page, "lines");
    await inspector.getByRole("button", { name: "English", exact: true }).filter({ visible: true }).click();
    await saved(page);
    assert.ok((await content()).items.every((c) => !/[\u1200-\u137f]/.test(c.summary.en)));
    passed("the short descriptions change their language together, own words stay");

    // The older designs have none of these settings.
    await button(inspector, "Use the design’s own").filter({ visible: true }).waitFor();
    await tab(page, "Design");
    await choose("design_preset", "neon");
    await tab(page, "Image");
    assert.equal(await inspector.locator(".k-people").filter({ visible: true }).count(), 0);
    passed("other designs show no settings that do nothing for them");

    // The same on a phone.
    await edit("Partial Cash Out");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    await picture(page, "phone");
});
