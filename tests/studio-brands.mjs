// More than one brand, pictures on a page, and named places on a website.
import assert from "node:assert/strict";
import {
    browser,
    button,
    canvas,
    dialog,
    fixture,
    hero,
    newPage,
    origin,
    outline,
    pick,
    place,
    read,
    ready,
    run,
    saved,
    setting,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = (brand) => "/api/v1/studio/brands/" + brand + "/";
const brandOf = (page) => page.url().match(/brands\/([0-9a-f-]{36})/)[1];

await run("brands", async (passed, shot) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);

    // A picture on a page
    const id = await newPage(page, "Travelling page", "Homepage");
    await outline(page).filter({ hasText: "Hero banner" }).first().click();
    await tab(page, "Image");
    await page.locator(".k-inspector").getByRole("button", { name: /image/i }).first().click();
    await dialog(page)
        .getByLabel("Upload file")
        .setInputFiles("public/design-presets/stadium.webp");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await saved(page);
    const drawn = await read(page, api(fixture.brand) + "pages/" + id + "/draft");
    const asset = hero(drawn.document).content.image.asset_id;
    assert.match(asset, /^[0-9a-f-]{36}$/);
    await canvas(page).locator(`.hero img[src*="${asset}"]`).first().waitFor();
    await shot(page, "image");
    passed("a picture is uploaded from the page and shown in it");
    await button(page, "Back to Pages").click();

    // A second brand that starts like the first
    await pick(page, "Switch brand", "New brand");
    await dialog(page).getByLabel("Name", { exact: true }).fill("Second brand");
    await dialog(page)
        .getByLabel("Start with")
        .selectOption({ label: await sourceName(page) });
    await dialog(page).locator(".k-swatches").waitFor();
    await shot(page, "new");
    await dialog(page)
        .getByRole("button", { name: /create/i })
        .click();
    await page.waitForURL((url) => !url.pathname.includes(fixture.brand));
    await ready(page);
    const second = brandOf(page);
    const looks = await Promise.all(
        [fixture.brand, second].map((brand) => read(page, api(brand) + "settings/draft")),
    );
    assert.deepEqual(looks[1].document.theme.colors, looks[0].document.theme.colors);
    passed("a new brand starts with the look of another one");

    // The page travels to it
    await page.goto(origin + "/admin/brands/" + fixture.brand + "/pages");
    await ready(page);
    const card = page.locator(".k-item").filter({ hasText: "Travelling page" });
    await pick(card, "More for Travelling page", "Duplicate");
    assert.equal(await dialog(page).locator(".k-problem").count(), 0);
    await dialog(page).locator("form select").first().selectOption(second);
    await dialog(page).locator("form .k-loading").waitFor({ state: "detached" });
    await shot(page, "copy");
    await button(dialog(page), "Duplicate").click();
    await outline(page).first().waitFor();
    assert.equal(brandOf(page), second);
    const copied = page.url().match(/pages\/([0-9a-f-]{36})/)[1];
    const there = await read(page, api(second) + "pages/" + copied + "/draft");
    assert.equal(there.name, "Travelling page copy");
    const own = hero(there.document).content.image.asset_id;
    assert.notEqual(own, asset);
    await canvas(page).locator(`.hero img[src*="${own}"]`).first().waitFor();
    passed("a page is copied to another brand together with its picture");

    // Close the second brand and open it again
    await page.goto(origin + "/admin/brands/" + second + "/settings/brands");
    await ready(page);
    await page
        .locator(".k-row")
        .filter({ hasText: "Second brand" })
        .getByRole("button", { name: "Change" })
        .click();
    await page.getByText("Close this brand", { exact: true }).click();
    await page
        .getByLabel(/password/i)
        .last()
        .fill(fixture.credentials.owner.password);
    await button(page, "Close the brand").click();
    await page.waitForURL((url) => !url.pathname.includes(second));
    await ready(page);
    await place(page, "Settings");
    await setting(page, /^Brands/);
    const closed = page.locator(".k-row").filter({ hasText: "Second brand" });
    await closed.waitFor();
    await closed.getByRole("button").first().click();
    await dialog(page)
        .getByLabel(/password/i)
        .fill(fixture.credentials.owner.password);
    await dialog(page).locator("button[type=submit]").click();
    await page.waitForFunction(
        async (brand) =>
            (
                await (
                    await fetch("/api/v1/studio/session", {
                        headers: { Accept: "application/json" },
                    })
                ).json()
            ).brands.some((item) => item.id === brand),
        second,
    );
    passed("a brand is closed and opened again");

    // A named place on a website
    await page.goto(origin + "/admin/brands/" + fixture.brand + "/settings/websites");
    await ready(page);
    await page.getByPlaceholder("example.com").fill("shop.example.com");
    await button(page, "Allow website").click();
    await page.getByText("shop.example.com").first().waitFor();
    await button(page, "New place").click();
    await dialog(page).getByLabel("Name", { exact: true }).fill("Front page");
    await dialog(page).getByLabel("Short key").fill("front-page");
    await dialog(page).locator("select[name=origin]").selectOption("https://shop.example.com");
    await dialog(page)
        .locator("label")
        .filter({ hasText: /^Page/ })
        .locator("select")
        .selectOption(id);
    await shot(page, "place");
    await dialog(page).locator("button[type=submit]").click();
    const row = page.locator(".k-row").filter({ hasText: "Front page" });
    await row.getByRole("button", { name: "Copy code" }).waitFor();
    passed("a named place is made for a website");
});

async function sourceName(page) {
    const options = await dialog(page).getByLabel("Start with").locator("option").allInnerTexts();
    return options.find((text) => text.startsWith("A copy from"));
}
