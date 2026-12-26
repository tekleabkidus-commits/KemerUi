import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes" || !process.env.KEMER_UI_FIXTURE)
    throw Error("Use the guarded disposable Studio CI fixture.");
const origin = process.env.KEMER_UI_ORIGIN || "http://127.0.0.1:8000";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    throw Error("The Studio workflow test only connects to a loopback server.");
const fixture = JSON.parse(fs.readFileSync(process.env.KEMER_UI_FIXTURE, "utf8"));
const output = process.env.KEMER_UI_OUTPUT || "storage/app/studio-ci";
fs.mkdirSync(output, { recursive: true });
const catalogue = JSON.parse(fs.readFileSync("contracts/module_catalogue.json", "utf8")).modules;
const base = `/api/v1/studio/brands/${fixture.brand}/`;
const results = [];
const failures = [];
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
let activePage;
let authenticated = false;

function observe(page) {
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("response", (response) => {
        if (response.status() >= 500)
            failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    page.on("dialog", (dialog) => {
        failures.push(`Unexpected dialog: ${dialog.message()}`);
        dialog.dismiss();
    });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function read(page, endpoint) {
    const response = await page.request.get(origin + endpoint);
    assert.equal(response.status(), 200, `GET ${endpoint}`);
    return response.json();
}
async function mutate(page, endpoint, method, action) {
    const receipt = page.waitForResponse((response) =>
        new URL(response.url()).pathname === endpoint && response.request().method() === method,
    );
    const [response] = await Promise.all([receipt, action()]);
    assert.equal(response.status(), 200, `${method} ${endpoint}: ${await response.text()}`);
    return response.json();
}
async function section(page, name) {
    const navigation = page.getByRole("navigation", { name: "Studio sections", exact: true });
    const mobileMenu = button(page, "Open navigation");
    if (await mobileMenu.isVisible() && await mobileMenu.getAttribute("aria-expanded") !== "true")
        await mobileMenu.click();
    const target = button(navigation, name);
    if (!await target.isVisible()) await button(navigation, "Settings").click();
    await target.click();
}
async function snapshot(page, name) {
    await page.screenshot({ path: path.join(output, name + ".png"), fullPage: true });
}
function passed(name) {
    results.push(name);
    console.log("Studio workflow PASS: " + name);
}
async function login(page, credentials) {
    await page.goto(origin + "/admin");
    await page.getByLabel("Email address", { exact: true }).fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await button(page, "Sign in").click();
    await page.getByRole("navigation", { name: "Studio sections", exact: true }).waitFor();
}

try {
    const ownerContext = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ownerContext.newPage();
    activePage = page;
    observe(page);
    await login(page, fixture.credentials.owner);
    authenticated = true;
    const session = await read(page, "/api/v1/studio/session");
    assert.equal(session.user.id, fixture.credentials.owner.id);
    assert.deepEqual(session.brands.map((brand) => brand.id), [fixture.brand]);
    const factorPolicy = await read(page, "/api/v1/mfa");
    assert.equal(factorPolicy.paused, true);
    assert.equal(factorPolicy.required, false);
    assert.equal(factorPolicy.enrolled, true);
    assert.equal(factorPolicy.verified, false);
    assert.equal(await page.getByLabel("Authenticator code", { exact: true }).count(), 0);
    passed("enrolled owner signs in with password only during the authenticator hold, with a scoped Studio session");
    await snapshot(page, "01-owner-overview");

    await section(page, "Workspace settings");
    await page.getByLabel("Workspace name", { exact: true }).fill("Studio CI reviewed workspace");
    await page.getByLabel("Time zone", { exact: true }).fill("UTC");
    await page.getByRole("combobox", { name: "Start page", exact: true }).selectOption("pages");
    await page.getByLabel("Autosave editor drafts", { exact: true }).uncheck();
    const workspace = await mutate(page, base + "workspace", "PUT", () => button(page, "Save workspace").click());
    assert.equal(workspace.version, 2);
    assert.equal(workspace.preferences.autosave, false);
    assert.equal(workspace.preferences.timezone, "UTC");
    await page.getByText("Workspace preferences saved.", { exact: true }).waitFor();
    await page.reload();
    await page.getByLabel("Workspace name", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Workspace name", { exact: true }).inputValue(), "Studio CI reviewed workspace");
    assert.equal(await page.getByLabel("Autosave editor drafts", { exact: true }).isChecked(), false);
    await button(page.getByRole("navigation", { name: "Screen sections", exact: true }), "Integrations").click();
    const connector = page.locator(".sw-resource-row").filter({ has: page.getByRole("heading", { name: "Studio connector sample", exact: true }) });
    await button(connector, "Edit").click();
    const connectorDialog = page.getByRole("dialog", { name: "Edit data connector", exact: true });
    assert.equal(await connectorDialog.getByLabel("Approved HTTPS endpoint", { exact: true }).inputValue(), "https://provider.example.test/feed");
    assert.equal(await connectorDialog.getByLabel("Environment secret reference", { exact: false }).inputValue(), "STUDIO_CI_REFERENCE");
    await button(connectorDialog, "Cancel").click();
    await page.goto(origin + "/admin");
    await page.waitForURL(`**/admin/brands/${fixture.brand}/pages`);
    passed("persisted workspace settings, configured start page and safe connector configuration preview");

    await button(page.locator(".studio-global-actions"), "Create").click();
    await page.getByRole("menuitem", { name: "Page", exact: true }).click();
    const wizard = page.locator(".studio-create-flow");
    const pageName = "Studio workflow page";
    await wizard.getByLabel("Name", { exact: true }).fill(pageName);
    await wizard.getByLabel("አማርኛ", { exact: true }).check();
    await button(wizard, "Continue").click();
    await wizard.getByRole("button", { name: /^Blank canvas/ }).click();
    await button(wizard, "Continue").click();
    await wizard.getByRole("combobox", { name: "Page footer", exact: true }).selectOption("none");
    const created = await mutate(page, base + "pages", "POST", () => button(wizard, "Create draft").click());
    assert.equal(created.name, pageName);
    assert.deepEqual(created.document.locales, ["en", "am"]);
    assert.equal(created.document.footer.mode, "none");
    await page.locator(".studio-visual-editor").waitFor();
    await button(page, "Add modules").click();
    assert.equal(await page.locator(".module-library > *").count(), 28);
    const hero = catalogue.find((family) => family.type_key === "hero");
    assert.ok(hero.name.startsWith("1. "));
    await button(page, "Preview " + hero.name).click();
    const picker = page.locator(".module-picker-dialog[open]");
    await picker.locator(".module-picker-preview .hero").waitFor();
    await picker.getByRole("combobox", { name: "Layout", exact: true }).selectOption("text_only");
    assert.equal(await picker.getByRole("combobox", { name: "Animation", exact: true }).locator("option").count(), 6);
    await picker.getByRole("combobox", { name: "Animation", exact: true }).selectOption("float");
    const background = picker.getByRole("combobox", { name: "Background", exact: true });
    await background.selectOption("transparent");
    await picker.locator('.hero[data-module-background="transparent"]').waitFor();
    await button(picker, "Add this module").click();
    const heading = page.locator(".studio-rendered-page .hero h2[data-studio-inline]");
    await heading.waitFor();
    const english = "A Studio page, edited on the canvas";
    await heading.fill(english);
    await heading.press("Enter");
    await page.getByText("Draft · Pending", { exact: true }).waitFor();
    const draftPath = base + "pages/" + created.id + "/draft";
    const saved = await mutate(page, draftPath, "PUT", () => page.keyboard.press("ControlOrMeta+s"));
    assert.equal(saved.document.nodes[0].content.headline.en, english);
    assert.equal(saved.document.nodes[0].content.animation_style, "float");
    assert.equal(saved.document.nodes[0].style.background_color, "transparent");
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    const amharic = "በስቱዲዮ በቀጥታ የተስተካከለ ገጽ";
    await page.getByRole("combobox", { name: "Locale", exact: true }).selectOption("am");
    await heading.waitFor();
    await heading.fill(amharic);
    await heading.press("Enter");
    const bilingual = await mutate(page, draftPath, "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.equal(bilingual.document.nodes[0].content.headline.am, amharic);
    assert.equal(bilingual.document.nodes[0].content.headline.en, english);
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    await snapshot(page, "02-inline-editor-amharic");
    await page.reload();
    const row = page.locator(".studio-list-row").filter({ hasText: pageName });
    await button(row, "Open").click();
    await page.locator(".studio-rendered-page .hero h2").waitFor();
    assert.equal(await page.locator(".studio-rendered-page .hero h2").innerText(), english);
    assert.equal((await read(page, draftPath)).document.nodes[0].content.headline.am, amharic);
    passed("three-step page wizard, 28 numbered modules, selected animation and persisted bilingual inline editing");

    await button(page, "Page settings").click();
    await page.getByLabel("SEO title · en", { exact: true }).fill("Studio search title");
    await page.getByLabel("SEO description · en", { exact: true }).fill("Search description edited without structured JSON.");
    await page.getByLabel("Allow search indexing", { exact: true }).check();
    await page.getByLabel("Enable embedded page", { exact: true }).uncheck();
    const metadata = await mutate(page, draftPath, "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.equal(metadata.document.settings.metadata.title.en, "Studio search title");
    assert.equal(metadata.document.settings.delivery.robots_index, true);
    assert.equal(metadata.document.settings.delivery.embed, false);
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    await page.getByRole("combobox", { name: "Locale", exact: true }).selectOption("am");
    await page.getByLabel("SEO title · am", { exact: true }).fill("የስቱዲዮ ፍለጋ ርዕስ");
    const translatedMetadata = await mutate(page, draftPath, "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.equal(translatedMetadata.document.settings.metadata.title.en, "Studio search title");
    assert.equal(translatedMetadata.document.settings.metadata.title.am, "የስቱዲዮ ፍለጋ ርዕስ");
    assert.equal(translatedMetadata.document.settings.metadata.description.en, "Search description edited without structured JSON.");
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    assert.equal((await read(page, draftPath)).document.settings.delivery.embed, false);
    passed("localized search metadata and explicit page delivery preferences persist through focused controls");

    await button(page, "Add modules").click();
    const promotions = catalogue.find((family) => family.type_key === "promotion_collection");
    await button(page, "Preview 6. Promotion cards carousel").click();
    await picker.locator(".module-picker-preview .promotion_collection").waitFor();
    await picker.getByRole("combobox", { name: "Design", exact: true }).selectOption("pocket");
    await picker.getByRole("combobox", { name: "Animation", exact: true }).selectOption("shine");
    await picker.locator('.module-picker-preview .kd-promotion[data-design="pocket"][data-motion="shine"]').first().waitFor();
    assert.equal(await picker.getByRole("combobox", { name: "Layout", exact: true }).inputValue(), "cards_carousel");
    assert.equal(await picker.locator('.module-picker-preview .kd-promotion[data-design="pocket"][data-motion="shine"]').count(), 13);
    assert.equal(await picker.locator(".module-picker-preview [data-promotion]").count(), 13);
    assert.equal(await background.inputValue(), "");
    await background.selectOption("solid");
    await picker.getByLabel("Background color", { exact: true }).fill("#19304d");
    await button(picker, "Add this module").click();
    const promotionCanvas = page.locator(".studio-rendered-page .promotion_collection");
    await promotionCanvas.waitFor();
    assert.equal(await promotionCanvas.locator('[data-promotion]').count(), 13);
    await page.getByText("Draft · Pending", { exact: true }).waitFor();
    const promotionSaved = await mutate(page, draftPath, "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.equal(promotionSaved.version, translatedMetadata.version + 1);
    const assertPromotion = (document) => {
        const promotion = document.nodes.find((entry) => entry.type_key === "promotion_collection");
        assert.ok(promotion);
        assert.equal(promotion.variant, "cards_carousel");
        assert.equal(promotion.content.design_preset, "pocket");
        assert.equal(promotion.content.animation_style, "shine");
        assert.equal(promotion.style.background_color, "#19304d");
        assert.equal(document.nodes.find((n) => n.type_key === "hero").style.background_color, "transparent");
        const items = promotion.content.items;
        assert.equal(items.length, 13);
        assert.equal(new Set(items.map((item) => item.id)).size, 13);
        assert.equal(new Set(items.map((item) => item.artwork_preset)).size, 13);
        assert.equal(items.filter((item) => item.title.en === "Big Odds").length, 2);
        assert.equal(items.find((item) => item.artwork_preset === "auto-cashout").summary.am,
            "ስንት ብር ላይ cashout ማድረግ እንደፈለጉ ቀድመው ይሙሉት እራሱ ያወጣሎታል");
        assert.equal(items.find((item) => item.artwork_preset === "partial-cashout").summary.am,
            "ከመደቦ ላይ ግማሹን ውይም ደስ ያሎትን ኣውጥተው በቀረው መደቡን ይቀጥሉ");
        assert.equal(items.find((item) => item.artwork_preset === "bet-builder").summary.am,
            "በ1 ጨዋታ ብቻ እስከ 1000 ኦድ ይስሩ");
        assert.equal(document.nodes.find((entry) => entry.type_key === "hero").content.headline.am, amharic);
        return promotion;
    };
    const savedPromotion = assertPromotion(promotionSaved.document);
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    await snapshot(page, "02-pocket-promotion-editor");
    await page.reload();
    await button(row, "Open").click();
    await promotionCanvas.waitFor();
    assert.equal(await promotionCanvas.locator('.kd-promotion[data-design="pocket"][data-motion="shine"]').count(), 13);
    assert.equal(await promotionCanvas.evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(25, 48, 77)");
    assert.equal(await page.locator(".studio-rendered-page .hero").getAttribute("data-module-background"), "transparent");
    passed("transparent and solid backgrounds persist independently across save and reload");
    const restoredPromotion = assertPromotion((await read(page, draftPath)).document);
    assert.deepEqual(restoredPromotion, savedPromotion);
    assert.deepEqual(await promotionCanvas.locator("[data-promotion]").evaluateAll((cards) =>
        cards.map((card) => card.getAttribute("data-promotion"))),
        restoredPromotion.content.items.map((item) => item.id));
    passed("Pocket Tiles and Light Sweep selected through the module picker, with 13 unique bilingual cards retained after save and reload");

    await section(page, "Brand appearance");
    const brandDraft = await read(page, base + "settings/draft");
    await button(page.locator(".studio-list-row"), "Open").click();
    await page.getByRole("tab", { name: "Typography", exact: true }).click();
    await page.getByLabel("Font family stack", { exact: true }).fill("Arial, sans-serif");
    await page.getByLabel("Maximum content width (px)", { exact: true }).fill("1440");
    await page.getByRole("combobox", { name: "Corner radius", exact: true }).selectOption("16");
    const appearance = await mutate(page, base + "settings/" + brandDraft.id + "/draft", "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.deepEqual(appearance.document.theme.font_family, ["Arial", "sans-serif"]);
    assert.equal(appearance.document.theme.max_content_width_px, 1440);
    assert.equal(appearance.document.theme.corner_radius_px, 16);
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    const storedAppearance = await read(page, base + "settings/draft");
    assert.deepEqual(storedAppearance.document.theme.font_family, ["Arial", "sans-serif"]);
    assert.equal(storedAppearance.document.theme.max_content_width_px, 1440);
    assert.equal(storedAppearance.document.theme.corner_radius_px, 16);
    passed("brand typography and content width persist without editing raw JSON");

    await page.getByRole("tab", { name: "Logo", exact: true }).click();
    await page.getByRole("combobox", { name: "Brand logo", exact: true }).selectOption(fixture.logo);
    const branded = await mutate(page, base + "settings/" + brandDraft.id + "/draft", "PUT", () => button(page.locator(".studio-editor-header"), "Save").click());
    assert.equal(branded.document.theme.logo.asset_id, fixture.logo);
    assert.equal(branded.document.theme.logo.kind, "image");
    assert.equal(branded.document.theme.logo.alt.en, "Studio test logo");
    assert.equal(branded.document.theme.logo.alt.am, "የስቱዲዮ ሙከራ አርማ");
    assert.equal(branded.document.theme.corner_radius_px, 16);
    await page.getByText("Draft · Saved", { exact: true }).waitFor();
    assert.equal((await read(page, base + "settings/draft")).document.theme.logo.asset_id, fixture.logo);
    await page.waitForFunction((asset) => {
        const image = document.querySelector(".studio-brand-preview-logo");
        return image instanceof HTMLImageElement && image.src.includes("/media/" + asset + "/") && image.complete && image.naturalWidth > 0;
    }, fixture.logo);
    await page.getByRole("tab", { name: "Typography", exact: true }).click();
    assert.equal(await page.locator(".studio-brand-preview-logo").isVisible(), true);
    await snapshot(page, "03-brand-appearance");
    passed("ready brand image selection and optional corner radius persist in versioned brand settings");

    await section(page, "Inbox");
    await button(page, "Read message").click();
    const inbox = page.getByRole("dialog", { name: "Studio contact sample", exact: true });
    await inbox.getByText("Studio synthetic inbox message", { exact: true }).waitFor();
    const reviewed = await mutate(page, base + "submissions/" + fixture.submission, "PATCH", () => button(inbox, "Mark open").click());
    assert.equal(reviewed.status, "reviewed");
    const closed = await mutate(page, base + "submissions/" + fixture.submission, "PATCH", () => button(inbox, "Mark resolved").click());
    assert.equal(closed.version, 3);
    await button(inbox, "Close panel").click();
    await button(page.getByRole("navigation", { name: "Screen sections", exact: true }), "Resolved").click();
    await button(page, "Read message").waitFor();
    const inboxData = await read(page, base + "submissions?page=1&status=closed");
    assert.equal(inboxData.total, 1);
    assert.equal(inboxData.items[0].id, fixture.submission);
    await snapshot(page, "03-inbox-resolved");
    passed("real retained inbox read, versioned triage and status filtering");

    await section(page, "Operations");
    await page.getByRole("heading", { name: "Studio processing sample", exact: true }).waitFor();
    await button(page.getByRole("navigation", { name: "Screen sections", exact: true }), "Processing queue").click();
    await page.getByRole("heading", { name: "Studio operation sample", exact: true }).waitFor();
    await button(page, "Inspect").click();
    const operation = page.getByRole("dialog", { name: "Publication job", exact: true });
    await operation.getByText("Synthetic interrupted publication", { exact: true }).waitFor();
    assert.equal(await operation.getByText("PRIVATE_CANDIDATE_PAYLOAD", { exact: true }).count(), 0);
    await button(operation, "Close panel").click();
    passed("scoped operational state and publication details without candidate payloads");

    await section(page, "Archive");
    await button(page, "Review restore").click();
    const restore = page.getByRole("dialog", { name: "Restore Archived Studio sample", exact: true });
    await restore.getByLabel("I reviewed this resource and its private restoration.", { exact: true }).check();
    const restored = await mutate(page, base + "archive/modules/" + fixture.archived + "/restore", "POST", () => button(restore, "Restore private resource").click());
    assert.equal(restored.archived, false);
    assert.equal(restored.disabled, true);
    assert.equal(restored.version, 2);
    await page.locator(".studio-rendered-page").getByText("Archived Studio example", { exact: true }).waitFor();
    assert.equal((await read(page, base + "operations")).live_release, null);
    await section(page, "Pages");

    // Browser history: Back moves between screens and closes an open editor.
    const heading1 = (name) => page.getByRole("heading", { level: 1, name, exact: true });
    await heading1("Pages").waitFor();
    await section(page, "Media library");
    await heading1("Media library").waitFor();
    await page.goBack();
    await heading1("Pages").waitFor();
    await button(row, "Open").click();
    await page.locator(".studio-visual-editor").waitFor();
    await page.goBack();
    await heading1("Pages").waitFor();
    assert.equal(await page.locator(".studio-visual-editor").count(), 0);
    await page.goForward();
    await page.locator(".studio-visual-editor").waitFor();
    await page.goBack();
    await heading1("Pages").waitFor();
    await page.goBack();
    await page.waitForURL((url) => !url.pathname.endsWith("/pages"));
    await section(page, "Pages");
    passed("browser Back and Forward move between screens and in and out of the editor");

    // An unpublished draft can be archived from its list and found in Archive.
    const spare = await page.evaluate(async ({ url, document }) => {
        const response = await fetch(url, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(), "X-CSRF-TOKEN": window.document.querySelector("meta[name=csrf-token]").content },
            body: JSON.stringify({ name: "Spare draft", document }) });
        return response.json();
    }, { url: base + "pages", document: { ...(await read(page, draftPath)).document, nodes: [] } });
    assert.ok(spare.id, JSON.stringify(spare));
    await page.reload();
    const spareRow = page.locator(".studio-list-row").filter({ hasText: "Spare draft" });
    await spareRow.locator(".studio-row-menu > summary").click();
    page.removeAllListeners("dialog");
    page.once("dialog", (dialog) => dialog.accept());
    await mutate(page, base + "archive/pages/" + spare.id, "POST", () => button(spareRow, "Archive").click());
    await spareRow.waitFor({ state: "detached" });
    page.on("dialog", (dialog) => { failures.push(`Unexpected dialog: ${dialog.message()}`); dialog.dismiss(); });
    await section(page, "Archive");
    await page.getByText("Spare draft", { exact: true }).waitFor();
    await section(page, "Pages");
    passed("unpublished draft archived from its list and listed in Archive");

    await page.setViewportSize({ width: 390, height: 844 });
    await section(page, "Workspace settings");
    await page.getByLabel("Workspace name", { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "Mobile Studio should fit the viewport");
    await snapshot(page, "04-mobile-workspace");
    passed("reviewed private restoration and mobile navigation with a preserved live-release boundary");

    const viewerContext = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const viewer = await viewerContext.newPage();
    activePage = viewer;
    authenticated = false;
    observe(viewer);
    await login(viewer, fixture.credentials.viewer);
    authenticated = true;
    const navigation = viewer.getByRole("navigation", { name: "Studio sections", exact: true });
    assert.equal(await button(navigation, "Inbox").count(), 0);
    assert.equal(await button(navigation, "Team & access").count(), 0);
    assert.equal(await button(viewer.locator(".studio-global-actions"), "Create").count(), 0);
    await section(viewer, "Workspace settings");
    await viewer.getByLabel("Workspace name", { exact: true }).waitFor();
    assert.equal(await viewer.getByLabel("Workspace name", { exact: true }).isDisabled(), true);
    assert.equal(await button(viewer, "Save workspace").isDisabled(), true);
    const workspaceRead = await read(viewer, base + "workspace");
    assert.equal(workspaceRead.can_manage, false);
    assert.equal(workspaceRead.delivery, undefined);
    await section(viewer, "Pages");
    await button(viewer.locator(".studio-list-row").filter({ hasText: pageName }), "Open").click();
    await viewer.locator(".studio-rendered-page .hero h2").waitFor();
    assert.equal(await viewer.locator(".studio-rendered-page [data-studio-inline]").count(), 0);
    assert.equal(await button(viewer.locator(".studio-editor-header"), "Save").count(), 0);
    assert.equal((await viewer.request.get(origin + base + "submissions")).status(), 403);
    assert.equal((await viewer.request.get(origin + base + "integrations/connectors")).status(), 403);
    assert.equal((await viewer.request.get(origin + `/api/v1/studio/brands/${fixture.foreign_brand}/workspace`)).status(), 404);
    await viewer.goto(origin + `/admin/brands/${fixture.foreign_brand}/pages`);
    await viewer.getByRole("heading", { name: "Brand or section unavailable", exact: true }).waitFor();
    await snapshot(viewer, "05-foreign-scope-denied");
    passed("Viewer read-only controls, inbox/integration denial and foreign-brand route denial");
    assert.deepEqual(failures, [], "No uncaught browser errors or HTTP 5xx responses");
    fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ passed: results, failures }, null, 2));
} catch (error) {
    if (authenticated && activePage) await snapshot(activePage, "failure").catch(() => {});
    fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ passed: results, failures, error: String(error.stack || error) }, null, 2));
    throw error;
} finally {
    await browser.close();
}
