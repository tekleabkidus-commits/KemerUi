// From the eye and one press on Publish to the script on another website.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import {
    browser,
    button,
    dialog,
    fixture,
    headline as headlineOf,
    hero,
    newPage,
    outline as outlineOf,
    pick,
    read,
    request,
    run,
    saved,
    signIn,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
const links = Object.values(JSON.parse(fs.readFileSync("contracts/bundled_icons.json", "utf8")))
    // A sign is a plain string, and every string has a function of this name.
    .map((icon) => typeof icon === "object" && icon.link)
    .filter(Boolean);
await run("publish", async (passed, picture) => {
    const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = watch(await context.newPage());
    await signIn(page, fixture.credentials.owner);
    const draft = (id) => read(page, api + "pages/" + id + "/draft");
    const outline = outlineOf(page);
    const headline = headlineOf(page);

    const id = await newPage(page, "Summer offers", "Homepage");
    await headline.fill("Win more this summer");
    await headline.press("Enter");

    // The eye
    await button(page, "View").click();
    const finished = dialog(page).frameLocator("iframe");
    await finished.getByText("Win more this summer").first().waitFor();
    const frame = dialog(page).locator("iframe");
    await button(dialog(page), "Phone").click();
    await page.waitForFunction(
        () => document.querySelector("dialog[open] iframe").clientWidth <= 400,
    );
    await picture(page, "view-phone");
    await button(dialog(page), "Desktop").click();
    await page.waitForFunction(
        () => document.querySelector("dialog[open] iframe").clientWidth > 900,
    );
    assert.equal(await frame.count(), 1);
    await button(dialog(page), "Close").click();
    passed("the eye shows the finished page on a phone and a desktop");

    // The games open pages of the website, so it has to be known first
    await button(page, "Publish").click();
    await dialog(page).getByText(/needs your website/).waitFor();
    await picture(page, "website-first");
    await button(dialog(page), "Close").click();
    await button(page, "Share").click();
    const website = dialog(page).getByLabel("Website address");
    const allow = button(dialog(page), "Allow website");
    await website.fill("not a site");
    await allow.click();
    await dialog(page).getByText("Type a website address, like example.com").waitFor();
    for (const [typed, origin] of [
        ["shop.example.com/offers", "https://shop.example.com"],
        ["localhost:8599", "http://localhost:8599"],
    ]) {
        await website.fill(typed);
        await allow.click();
        await button(dialog(page), "Remove " + origin).waitFor();
    }
    await button(dialog(page), "Remove https://shop.example.com").click();
    await button(dialog(page), "Remove https://shop.example.com").waitFor({ state: "detached" });
    passed("a website is allowed under Share before the first publishing");
    await button(dialog(page), "Close").click();

    // Publish: only the open links are asked about. Nobody knows the channel of a brand.
    await button(page, "Add section").first().click();
    await dialog(page).getByLabel("Search by name, code or motion").fill("social");
    await dialog(page).locator('[data-module-family="social_strip"] button').first().click();
    await button(dialog(page), "Add this section").click();
    await saved(page);
    await button(page, "Publish").click();
    await dialog(page)
        .getByText(/ha(s|ve) no link yet/)
        .waitFor();
    await dialog(page).getByRole("textbox").fill("https://example.com/play");
    await button(dialog(page), "Use this link and publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await picture(page, "live");
    await button(dialog(page), "Copy script").click();
    const script = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(
        script,
        new RegExp('^<script async src="[^"]+/embed/v1/loader\\.js\\?page=' + id + '"></script>$'),
    );
    await button(dialog(page), "Close").click();
    await page.locator(".k-bar .k-pill.live", { hasText: /^Live$/ }).waitFor();
    passed("one press publishes and hands over the script of this page");

    // The script on another website
    const host = http.createServer((_, response) =>
        response
            .setHeader("Content-Type", "text/html")
            .end("<!doctype html><h1>Host website</h1>" + script + "<footer>End</footer>"),
    );
    await new Promise((done) => host.listen(8599, done));
    const visitor = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const site = watch(await visitor.newPage());
    await site.goto("http://localhost:8599/");
    await site.frameLocator("iframe").getByText("Win more this summer").first().waitFor();
    await site.waitForFunction(() => document.querySelector("iframe").clientHeight > 1000);
    assert.equal(
        await site.evaluate(() => {
            const all = [...document.body.children].map((el) => el.tagName);
            return all.indexOf("FOOTER") === all.length - 1;
        }),
        true,
        "The page appears where the script is",
    );
    const link = site.frameLocator("iframe").locator('a[href="https://example.com/play"]').first();
    assert.equal(await link.getAttribute("target"), "_top");
    // Each game opens its own page on this website.
    const games = site.frameLocator("iframe").locator(".icon_navigation a[href]");
    const opens = await games.evaluateAll((all) => [...new Set(all.map((a) => a.href))]);
    assert.deepEqual(opens.sort(), links.map((link) => "http://localhost:8599" + link).sort());
    await picture(site, "on-a-website");
    // The same script on a website that is not allowed.
    await site.goto("http://127.0.0.1:8599/");
    await site.waitForTimeout(1500);
    assert.equal(
        await site
            .frames()
            .at(-1)
            .evaluate(() => document.body?.innerText.includes("Win more"))
            .catch(() => false),
        false,
    );
    passed("the script shows the page on an allowed website only, at its full height");

    // Change it again: visitors see the new text without a new script
    await headline.fill("Win even more");
    await headline.press("Enter");
    await saved(page);
    await page.getByText("Live, with unpublished changes").waitFor();
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    await site.goto("http://localhost:8599/");
    await site.frameLocator("iframe").getByText("Win even more").first().waitFor();
    passed("publishing again changes the website without a new script");
    // It fills the website without a background, unless it keeps the brand's.
    await site.setViewportSize({ width: 1870, height: 900 });
    const look = async () => {
        const cms = site.frameLocator("iframe").locator(".cms");
        await site.frameLocator("iframe").getByText("Win even more").first().waitFor();
        return [
            (await cms.boundingBox()).width,
            await cms.evaluate((el) => getComputedStyle(el).backgroundColor),
        ];
    };
    // The page inside the frame takes a moment to follow the wider window.
    await site
        .frameLocator("iframe")
        .locator("body")
        .evaluate(async () => {
            for (let i = 0; i < 100 && innerWidth < 1800; i++)
                await new Promise((next) => setTimeout(next, 50));
        });
    // The browser's own margin of 8 pixels around this bare website.
    assert.deepEqual(await look(), [1854, "rgba(0, 0, 0, 0)"]);
    await picture(site, "fills-a-website");
    // The code for website builders that do not run scripts: the height of the
    // published page at every width, and no bar beside it.
    await button(page, "Share").click();
    await dialog(page).getByText("Other ways to share").click();
    const code = await dialog(page).getByLabel("Frame code").inputValue();
    await button(dialog(page), "Close").click();
    const plain = http.createServer((_, response) =>
        response
            .setHeader("Content-Type", "text/html")
            .end('<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div style="display:flex;flex-direction:column;align-items:flex-start"><div>' + code),
    );
    await new Promise((done) => {
        host.closeAllConnections();
        host.close(done);
    });
    await new Promise((done) => plain.listen(8599, done));
    for (const width of [320, 360, 390, 430, 768, 1870]) {
        await site.setViewportSize({ width, height: 900 });
        await site.goto("http://localhost:8599/");
        const cms = site.frameLocator("iframe").locator(".cms");
        await cms.locator("section").first().waitFor();
        await site.waitForTimeout(400);
        const inside = await cms.evaluate((el) => ({
            width: el.getBoundingClientRect().width,
            hidden: document.documentElement.scrollHeight - innerHeight,
            spare: Math.round(innerHeight - el.getBoundingClientRect().height),
        }));
        console.log("frame of a page", JSON.stringify(inside));
        assert.equal(inside.width, width);
        assert.ok(inside.hidden <= 0, width + " cuts off " + inside.hidden);
    }
    await picture(site, "frame-on-a-website");
    await new Promise((done) => {
        plain.closeAllConnections();
        plain.close(done);
    });
    await new Promise((done) => host.listen(8599, done));
    await site.setViewportSize({ width: 1870, height: 900 });
    await button(page, "Page settings").click();
    await page.locator('[data-field="brand_frame"] input').check();
    await saved(page);
    assert.equal((await draft(id)).document.settings.theme_overrides.brand_frame, true);
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    await site.goto("http://localhost:8599/");
    const [width, color] = await look();
    assert.ok(width < 1854, "width " + width);
    assert.notEqual(color, "rgba(0, 0, 0, 0)");
    passed("a page fills the website, or keeps the look of the brand");

    // The box behind the games gets another size, and the games flow by themselves
    await outline.first().getByRole("button").first().click();
    const inspector = page.locator(".k-inspector");
    await inspector.getByRole("tab", { name: "Design" }).click();
    await inspector.locator('[data-field="image_treatment"] select').selectOption("full_image");
    const preview = page.locator(".k-frame .icon_navigation nav");
    const low = (await preview.boundingBox()).height;
    await inspector.getByRole("tab", { name: "Size" }).click();
    const size = (name) => inspector.getByRole("textbox", { name, exact: true });
    const pictures = () =>
        page.locator(".k-frame .kd-nav-stage").evaluateAll((all) => [...new Set(all.map((el) => el.offsetWidth))]);
    assert.equal(await size("Picture width").inputValue(), "130");
    // One number for all pictures, on the page at once, before it is saved.
    await size("Picture width").fill("90");
    assert.deepEqual(await pictures(), [90]);
    // While somebody types, a number that is too small stays in the box. After
    // that it is the smallest possible one, and saving never fails.
    await size("Picture width").fill("3");
    assert.deepEqual(await pictures(), [90]);
    await size("Picture width").press("Enter");
    assert.deepEqual(await pictures(), [40]);
    await saved(page);
    await button(inspector, "Reset picture width").click();
    assert.deepEqual(await pictures(), [130]);
    const tall = Number(await size("Box height").inputValue());
    await size("Box height").fill(String(tall + 40));
    await size("Box width").fill("80");
    assert.ok((await preview.boundingBox()).height > low + 30);
    await size("Space between pictures").fill("20");
    await size("Space between pictures").press("Enter");
    await picture(page, "size-menu");
    // Pull the corner of a picture on the page.
    const corner = await page.locator(".k-pull.picture_width").boundingBox();
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(corner.x + corner.width / 2 + 30, corner.y + corner.height / 2 + 20, { steps: 6 });
    await page.mouse.up();
    const [pulled] = await pictures();
    assert.ok(pulled > 140, "pulled to " + pulled);
    await button(page, "Undo").click();
    assert.deepEqual(await pictures(), [130]);
    await picture(page, "games-box");
    await inspector.getByRole("tab", { name: "Motion" }).click();
    await inspector.getByLabel("Auto slide").check();
    await inspector.getByLabel("How it slides").selectOption("flow");
    await inspector.getByLabel("Seconds for one card to pass").fill("1");
    await saved(page);
    const row = (await draft(id)).document.nodes[0];
    assert.deepEqual([row.content.slide_mode, row.content.interval_ms], ["flow", 1000]);
    assert.deepEqual(row.style.size, { box_space: 30, box_width: 80, gap: 20 });
    const flowing = async (view) => {
        const at = () => view.locator(".kd-viewport").first().evaluate((el) => el.scrollLeft);
        await view.locator("[data-rail-copy]").first().waitFor({ state: "attached" });
        const before = await at();
        await view.locator(".kd-viewport").first().page().waitForTimeout(1500);
        assert.ok(Math.abs((await at()) - before) > 40, "the games flow");
    };
    await page.mouse.move(2, 2);
    await flowing(page.locator(".k-frame"));
    await picture(page, "games-flow");
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    await site.goto("http://localhost:8599/");
    await flowing(site.frameLocator("iframe").locator(".cms"));
    await picture(site, "games-on-a-website");
    // One press brings each size of the design back.
    await inspector.getByRole("tab", { name: "Size" }).click();
    await button(inspector, "Reset box height").click();
    await button(inspector, "Back to normal size").click();
    await saved(page);
    assert.equal((await draft(id)).document.nodes[0].style.size, undefined);
    await button(page, "Publish").click();
    await dialog(page).getByRole("heading", { name: "Your page is live" }).waitFor();
    await button(dialog(page), "Close").click();
    await page.locator(".k-bar .k-pill.live", { hasText: /^Live$/ }).waitFor();
    passed("the box of the games changes size, and the games flow, in the Studio and live");

    // Later
    await pick(page, "More ways to publish", "Publish later");
    await dialog(page).getByLabel("Date and time").fill("2099-01-02T10:30");
    await button(dialog(page), "Schedule").click();
    await page.getByText(/^Goes live Jan 2, 2099/).waitFor();
    await pick(page, "More ways to publish", "Cancel the plan");
    await page.locator(".k-bar .k-pill.live", { hasText: /^Live$/ }).waitFor();
    passed("publishing can be planned and cancelled");

    // Someone else edits the same page
    const other = await draft(id);
    hero(other.document).content.headline.en = "Typed by someone else";
    assert.equal(
        (
            await request(
                page,
                api + "pages/" + id + "/draft",
                "PUT",
                { name: other.name, slug: other.slug, document: other.document },
                other.etag,
            )
        ).status,
        200,
    );
    await headline.fill("Typed here");
    await headline.press("Enter");
    await dialog(page).getByText("Someone else changed this too").waitFor();
    await picture(page, "conflict");
    await button(dialog(page), "Use their version").click();
    await headline.filter({ hasText: "Typed by someone else" }).waitFor();
    assert.equal(hero((await draft(id)).document).content.headline.en, "Typed by someone else");
    passed("two people editing one page are asked which version to keep");

    // The list: versions, offline, copy, trash
    await button(page, "Back to Pages").click();
    const item = (name) =>
        page.locator(name === "Summer offers" ? `[data-item="${id}"]` : `[data-item="${copy}"]`);
    let copy = "";
    await item("Summer offers").waitFor();
    await pick(item("Summer offers"), "More for Summer offers", "Published versions");
    await dialog(page).locator(".k-versions > *").nth(1).waitFor();
    await button(dialog(page), "Use in draft").last().click();
    await button(dialog(page), "Use this version").click();
    await page.getByText("The earlier version is back in your draft.").waitFor();
    await button(item("Summer offers"), "Summer offers").click();
    await outline.first().waitFor();
    await headline.filter({ hasText: "Win more this summer" }).waitFor();
    await button(page, "Back to Pages").click();
    passed("an earlier version can be brought back to the draft");

    await pick(item("Summer offers"), "More for Summer offers", "Take offline");
    await button(dialog(page), "Take offline").click();
    await item("Summer offers").getByText("Offline").waitFor();
    await site.goto("http://localhost:8599/");
    await site.waitForTimeout(1200);
    assert.equal(await site.frameLocator("iframe").getByText("Win even more").count(), 0);
    await pick(item("Summer offers"), "More for Summer offers", "Put back online");
    await item("Summer offers").getByText("Offline").waitFor({ state: "detached" });
    await site.goto("http://localhost:8599/");
    await site.frameLocator("iframe").getByText("Win even more").first().waitFor();
    passed("a page can be taken offline and put back, with the same script");

    await pick(item("Summer offers"), "More for Summer offers", "Duplicate");
    await dialog(page).getByLabel("Name", { exact: true }).fill("Winter offers");
    await button(dialog(page), "Duplicate").click();
    await outline.first().waitFor();
    copy = page
        .url()
        .match(/[0-9a-f-]{36}/g)
        .at(-1);
    assert.notEqual(copy, id);
    await button(page, "Back to Pages").click();
    await pick(item("Winter offers"), "More for Winter offers", "Move to trash");
    await button(dialog(page), "Move to trash").click();
    await item("Winter offers").waitFor({ state: "detached" });
    passed("a page is duplicated and moved to the trash");
    host.close();
});
