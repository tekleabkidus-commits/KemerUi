// The parts pages are made of: Library, Images and Data.
import assert from "node:assert/strict";
import http from "node:http";
import {
    browser,
    button,
    dialog,
    fixture,
    newPage,
    origin,
    outline,
    place,
    read,
    ready,
    run,
    saved,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
await run("places", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const row = (name) => page.locator(".k-item").filter({ hasText: name }).first();
    const id = () =>
        page
            .url()
            .match(/[0-9a-f-]{36}/g)
            .at(-1);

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
    // A section has a ready frame code, with the height it really has.
    await button(page, "Share").click();
    const website = dialog(page).getByLabel("Website address");
    await website.fill("localhost:8598");
    await button(dialog(page), "Allow website").click();
    await button(dialog(page), "Remove http://localhost:8598").waitFor();
    const code = await dialog(page).getByLabel("Section code").inputValue();
    assert.match(code, new RegExp('^<iframe src="[^"]+/embed/modules/' + shared + '" title="Rules everywhere" width="100%" height="\\d+" style="[^"]+"></iframe>$'));
    await picture(page, "section-code");
    await dialog(page).getByText("Other ways to share").click();
    for (const [label, value] of [
        ["Section script", `<script async src="${origin}/embed/v1/loader.js?section=${shared}"></script>`],
        ["Script for the whole website", `<script async src="${origin}/embed/v1/loader.js"></script>`],
        ["Line for this section", `<div data-modular-cms data-module-id="${shared}"></div>`],
    ])
        assert.equal(await dialog(page).getByLabel(label).inputValue(), value);
    // On a website that never runs a script.
    const host = http.createServer((_, response) =>
        response
            .setHeader("Content-Type", "text/html")
            .end('<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;background:#1b2a49">' + code),
    );
    await new Promise((done) => host.listen(8598, done));
    const visitor = await browser.newContext();
    const site = watch(await visitor.newPage());
    for (const width of [1870, 1000, 430, 390, 360, 320]) {
        await site.setViewportSize({ width, height: 900 });
        await site.goto("http://localhost:8598/");
        const box = site.frameLocator("iframe").locator(".cms");
        await box.locator("section").waitFor();
        await site.waitForTimeout(300);
        const inside = await box.evaluate((el) => ({
            width: el.getBoundingClientRect().width,
            background: getComputedStyle(el).backgroundColor,
            hidden: document.documentElement.scrollHeight - innerHeight,
            spare: innerHeight - el.getBoundingClientRect().height,
        }));
        assert.equal(inside.width, width);
        assert.equal(inside.background, "rgba(0, 0, 0, 0)");
        assert.ok(inside.hidden <= 0, width + " hides " + inside.hidden);
        assert.ok(inside.spare < 80, width + " leaves " + inside.spare);
    }
    await picture(site, "section-on-a-website");
    await visitor.close();
    host.close();
    passed("the code of a section shows all of it on a website without scripts");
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
    await dialog(page)
        .locator(".k-row")
        .filter({ hasText: "Rules everywhere" })
        .getByRole("button")
        .first()
        .click();
    await saved(page);
    const made = await read(page, api + "pages/" + id() + "/draft");
    assert.equal(
        made.document.nodes.find((node) => node.kind === "shared_module").shared_module_id,
        shared,
    );
    await button(page, "Back to Pages").click();
    passed("a template starts a new page, and the page uses the shared section");

    // Images
    await place(page, "Images");
    await page.getByLabel("Upload files").setInputFiles("public/design-presets/stadium.webp");
    const tile = page
        .locator(".k-media-grid")
        .getByRole("button", { name: /stadium/ })
        .first();
    await tile.waitFor();
    await tile.click();
    await dialog(page)
        .getByLabel("Description for people who cannot see it")
        .fill("A stadium at night");
    const stored = page.waitForResponse(
        (answer) => answer.request().method() === "PATCH" && answer.url().includes("/media/"),
    );
    await button(dialog(page), "Save").click();
    assert.equal((await stored).status(), 200);
    const files = await read(page, api + "media?page=1&search=stadium");
    assert.ok(
        files.items.some(
            (file) =>
                file.metadata?.alt?.en === "A stadium at night" ||
                file.alt?.en === "A stadium at night",
        ),
        JSON.stringify(files.items[0]).slice(0, 400),
    );
    passed("a picture is uploaded and described");

    // Data
    await page.goto(new URL(page.url()).origin + "/admin/brands/" + fixture.brand + "/data/tables");
    await ready(page);
    await button(page, "New table").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("July ranking");
    await button(dialog(page), "Create table").click();
    await page.locator(".k-record").waitFor();
    await button(page.locator(".k-record"), "+ Add row").first().click();
    await saved(page);
    assert.equal(
        (await read(page, api + "datasets/" + id() + "/draft")).document.records.length,
        1,
    );
    await button(page, "Back to Tables").click();
    await tab(page, "Forms");
    await button(page, "New form").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Call me back");
    await button(dialog(page), "Create form").click();
    await button(page.locator(".k-record"), "+ Add question").click();
    await saved(page);
    assert.equal(
        (await read(page, api + "form-definitions/" + id() + "/draft")).document.fields[0]
            .input_type,
        "text",
    );
    await picture(page, "form");
    await button(page, "Back to Forms").click();
    await row("Studio contact sample").waitFor();
    await tab(page, "Messages");
    await page
        .getByRole("button", { name: /^Read message from/ })
        .first()
        .click();
    await dialog(page).getByText("Studio synthetic inbox message").waitFor();
    await button(dialog(page), "Mark as done").click();
    await dialog(page).locator("dd", { hasText: "Done" }).waitFor();
    await button(dialog(page), "Close").click();
    assert.ok(!(await page.content()).includes("Expired fixture"));
    passed("tables hold rows, forms hold questions, and messages are read and closed");
});
