// The Size menu of every kind of section, used in the editor as people do.
import assert from "node:assert/strict";
import { devices, webkit } from "playwright";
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

    // On an iPhone the sizes lie over the lower half, and the section stays in sight.
    const safari = await webkit.launch();
    try {
        const context = await safari.newContext({
            ...devices["iPhone 14"],
            storageState: await page.context().storageState(),
        });
        const phone = watch(await context.newPage());
        small.document.nodes = [
            node("hero"),
            node("icon_navigation", "rail", "gentle_swing"),
            node("promotion_collection"),
            node("popup"),
        ];
        small.document.nodes[1].content.image_treatment = "full_image";
        const fresh = await request(
            page,
            api + "pages/" + id + "/draft",
            "PUT",
            { name: small.name, slug: small.slug, document: small.document },
            small.etag,
        );
        assert.equal(fresh.status, 200);
        await phone.goto(page.url());
        const panels = phone.getByRole("navigation", { name: "Editor panels" });
        await panels.waitFor();
        const sheet = phone.locator(".k-inspector");
        for (const [i, { id: section, type_key: type }] of small.document.nodes.entries()) {
            await button(panels, "Sections").tap();
            await outline(phone).nth(i).getByRole("button").first().tap();
            await button(panels, "This section").tap();
            await sheet.getByRole("tab", { name: "Size" }).tap();
            await sheet.getByText("Everything together").waitFor();
            await phone.waitForTimeout(700);
            const sight = await phone.evaluate((section) => {
                const box = document.querySelector(`.k-frame section[id="${section}"]`);
                const part = (box.querySelector(":scope > dialog[open]") || box).getBoundingClientRect();
                const top = document.querySelector(".k-canvas").getBoundingClientRect().top;
                const sheet = document.querySelector(".k-inspector").getBoundingClientRect().top;
                const tabs = document.querySelector(".k-inspector [role=tablist]");
                return {
                    seen: Math.round(Math.min(part.bottom, sheet) - Math.max(part.top, top)),
                    room: Math.round(sheet - top),
                    high: Math.round(part.height),
                    hidden: tabs.scrollWidth - tabs.clientWidth,
                    wide: document.documentElement.scrollWidth - innerWidth,
                };
            }, section);
            console.log("PHONE " + type + " " + JSON.stringify(sight));
            await picture(phone, "size-phone-" + type);
            assert.ok(sight.seen >= Math.min(sight.high, sight.room) * 0.8, type + " stays in sight");
            assert.ok(sight.hidden <= 0 && sight.wide <= 0, type + " fits the phone");
            await button(sheet, "Small").tap();
            await phone.waitForTimeout(300);
            await picture(phone, "size-phone-small-" + type);
            if (type !== "icon_navigation") continue;
            // A browser that ignores backface-visibility would show the back, mirrored.
            const back = phone.locator(".k-frame .kd-nav-back").first();
            assert.equal(await back.evaluate((el) => getComputedStyle(el).visibility), "hidden");
            // Only for phones, by the number, a press and a pull on the picture.
            const wide = () => phone.locator(".k-frame .kd-nav-stage").first().evaluate((el) => el.offsetWidth);
            await button(sheet, "Back to normal size").tap();
            await sheet.getByRole("checkbox", { name: /Same size on both/ }).uncheck();
            const field = sheet.getByRole("textbox", { name: "Picture width", exact: true });
            await field.fill("90");
            await field.press("Enter");
            assert.equal(await wide(), 90);
            await button(sheet, "Larger: picture width").tap();
            assert.equal(await wide(), 92);
            await button(panels, "This section").tap();
            const corner = await phone.locator(".k-pull.picture_width").boundingBox();
            const [x, y] = [corner.x + corner.width / 2, corner.y + corner.height / 2];
            await phone.mouse.move(x, y);
            await phone.mouse.down();
            await phone.mouse.move(x + 30, y + 20, { steps: 5 });
            await phone.mouse.up();
            assert.ok((await wide()) > 100, "pulled on the phone");
            await picture(phone, "size-phone-pulled");
        }
        await phone.waitForTimeout(3000);
        const mine = await read(page, api + "pages/" + id + "/draft");
        const { size } = mine.document.nodes[1].style;
        assert.ok(size.phone.picture_width > 100 && size.picture_width === undefined, JSON.stringify(size));
    } finally {
        await safari.close();
    }
    passed("sizes are changed on an iPhone with the section in sight, for the phone alone as well");
});
