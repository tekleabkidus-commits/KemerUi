// The parts pages are made of: Library, Images and Data.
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
    // One line that makes its own place, as for a page.
    await button(page, "Share").click();
    assert.match(
        await dialog(page).getByLabel("Page script").inputValue(),
        new RegExp('^<script async src="[^"]+/embed/v1/loader\\.js\\?section=' + shared + '"></script>$'),
    );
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
