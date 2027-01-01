// The Size menu of every kind of section, used in the editor as people do.
import assert from "node:assert/strict";
import { modules, node } from "../resources/js/model.ts";
import {
    browser,
    button,
    fixture,
    newPage,
    outline,
    read,
    request,
    run,
    saved,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("sizes", async (passed, picture) => {
    const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
    });
    const page = watch(await context.newPage());
    await signIn(page, fixture.credentials.owner);
    const id = await newPage(page, "Every size", "Homepage");
    await saved(page);
    const draft = await read(page, api + "pages/" + id + "/draft");
    draft.document.nodes = modules.map((family) => node(family.type_key));
    const done = await request(
        page,
        api + "pages/" + id + "/draft",
        "PUT",
        { name: draft.name, slug: draft.slug, document: draft.document },
        draft.etag,
    );
    assert.equal(done.status, 200, JSON.stringify(done.data).slice(0, 600));
    await page.reload();
    await outline(page).nth(27).waitFor();
    const inspector = page.locator(".k-inspector");
    // Where every part of the section stands.
    const look = (section) =>
        page.locator(`.k-frame section[id="${section}"]`).evaluate((el) =>
            [el, ...el.querySelectorAll("*")]
                .filter((part) => part.getClientRects().length)
                .map((part) => {
                    const { width, height } = part.getBoundingClientRect();
                    return Math.round(width) + "x" + Math.round(height);
                })
                .join(),
        );
    const turns = async (section, good, text) => {
        for (let wait = 0; wait < 40; wait++) {
            if (good(await look(section))) return;
            await page.waitForTimeout(50);
        }
        assert.fail(text);
    };
    let row = 0;
    for (const { id: section, type_key: type, children = [] } of draft.document.nodes) {
        await outline(page).nth(row).getByRole("button").first().click();
        // The list shows the sections inside tabs as well.
        row += 1 + children.length;
        await tab(page, "Size");
        await inspector.getByText("Everything together").waitFor();
        const hidden = await inspector.getByRole("tablist").evaluate((el) => el.scrollWidth - el.clientWidth);
        assert.ok(hidden <= 0, type + " shows all its menus, " + hidden);
        const names = await inspector
            .locator(".k-size label")
            .evaluateAll((all) => all.map((el) => el.textContent));
        const before = await look(section);
        await button(inspector, "Small").click();
        await turns(section, (now) => now !== before, type + " gets smaller");
        await button(inspector, "Back to normal size").click();
        // A clock ticks and pictures arrive, so only the height tells.
        const high = (all) => Number(all.split(",")[0].split("x")[1]);
        await turns(section, (now) => Math.abs(high(now) - high(before)) <= 1, type + " is as before");
        // The least of every control. Nothing of it may be refused.
        for (const name of names.slice(1)) {
            const field = inspector.getByRole("textbox", { name, exact: true });
            if (!(await field.count())) continue;
            await field.fill("0");
            await field.press("Enter");
        }
        await turns(section, (now) => now !== before, type + " at its smallest");
        console.log("SIZES " + type + ": " + names.join(", "));
        if (["hero", "icon_navigation", "popup", "payment_actions"].includes(type))
            await picture(page, "size-" + type);
    }
    await saved(page);
    const small = await read(page, api + "pages/" + id + "/draft");
    for (const { style, type_key } of small.document.nodes)
        assert.ok(Object.keys(style?.size || {}).length >= 4, type_key);
    passed("every kind of section changes its size in the editor, and its smallest sizes are saved");
});
