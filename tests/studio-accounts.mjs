import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes" || !process.env.KEMER_UI_FIXTURE)
    throw Error("Use the guarded disposable Studio CI fixture.");
const origin = process.env.KEMER_UI_ORIGIN || "http://127.0.0.1:8000";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    throw Error("Account tests only connect to the isolated loopback server.");
const fixture = JSON.parse(fs.readFileSync(process.env.KEMER_UI_FIXTURE, "utf8"));
const output = process.env.KEMER_UI_OUTPUT || "storage/app/studio-ci";
fs.mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" });
const results = [], failures = [];
let active;

function observe(page) {
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("response", (response) => {
        if (response.status() >= 500)
            failures.push(response.status() + " " + new URL(response.url()).pathname);
    });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const slotOf = (page) => new URL(page.url()).searchParams.get("_account") || "";
function scoped(page, endpoint) {
    const url = new URL(endpoint, origin);
    const slot = slotOf(page);
    if (slot) url.searchParams.set("_account", slot);
    return url.href;
}
async function request(page, endpoint, method = "GET", body, etag) {
    // Match the document-bound account context and CSRF token used by the UI.
    return page.evaluate(async ({ endpoint, method, body, etag }) => {
        const slot = new URL(location.href).searchParams.get("_account") || "";
        const target = new URL(endpoint, location.origin);
        if (slot) target.searchParams.set("_account", slot);
        const response = await fetch(target, {
            method, headers: {
                Accept: "application/json", "Content-Type": "application/json",
                "X-CSRF-TOKEN": document.querySelector('meta[name="csrf-token"]').content,
                ...(slot ? { "X-Studio-Account": slot } : {}),
                ...(etag ? { "If-Match": etag } : {}),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        return { status: response.status, data: await response.json().catch(() => null) };
    }, { endpoint, method, body, etag });
}
async function read(page, endpoint) {
    const result = await request(page, endpoint);
    assert.equal(result.status, 200, "GET " + endpoint);
    return result.data;
}
async function identity(page, id) {
    const session = await read(page, "/api/v1/studio/session");
    assert.equal(session.user.id, id);
    return session;
}
async function shell(page) {
    await page.getByRole("navigation", { name: "Studio sections", exact: true }).waitFor();
}
async function signIn(page, credentials) {
    await page.getByLabel("Email address", { exact: true }).fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await button(page, "Sign in").click();
    await shell(page);
}
async function menu(page) {
    const details = page.locator(".studio-account-switcher").first();
    if (await details.getAttribute("open") === null) await details.locator("summary").click();
    return details;
}
async function section(page, name) {
    await button(page.getByRole("navigation", { name: "Studio sections", exact: true }), name).click();
}
function passed(name) {
    results.push(name);
    console.log("Studio accounts PASS: " + name);
}

try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const a = await context.newPage();
    active = a; observe(a);
    await a.goto(origin + "/admin");
    await signIn(a, fixture.credentials.owner);
    await identity(a, fixture.credentials.owner.id);
    const policy = await read(a, "/api/v1/mfa");
    assert.deepEqual([policy.required, policy.verified, policy.enrolled, policy.paused], [false, false, true, true]);
    assert.equal(await a.getByLabel("Authenticator code", { exact: true }).count(), 0);

    // Add B from another tab; A and its cookie must stay intact.
    const b = await context.newPage();
    active = b; observe(b);
    await b.goto(a.url()); await shell(b);
    await button(await menu(b), "Add another account").click();
    await b.getByLabel("Email address", { exact: true }).waitFor();
    const slotB = slotOf(b);
    assert.match(slotB, /^[0-9a-f-]{36}$/i);
    await b.getByLabel("Email address", { exact: true }).fill(fixture.credentials.foreign.email);
    await b.getByLabel("Password", { exact: true }).fill("intentionally-wrong-fixture-password");
    const invalid = b.waitForResponse((response) =>
        new URL(response.url()).pathname === "/api/v1/session" && response.request().method() === "POST");
    await button(b, "Sign in").click();
    assert.equal((await invalid).status(), 422);
    await identity(a, fixture.credentials.owner.id);
    await signIn(b, fixture.credentials.foreign);
    assert.equal(slotOf(b), slotB);
    await Promise.all([identity(a, fixture.credentials.owner.id), identity(b, fixture.credentials.foreign.id)]);
    passed("failed and successful additional-account sign-ins preserve the first account in its original tab");

    const workspaceA = "/api/v1/studio/brands/" + fixture.brand + "/workspace";
    const workspaceB = "/api/v1/studio/brands/" + fixture.foreign_brand + "/workspace";
    for (const [page, endpoint, name] of [[a, workspaceA, "Account A workspace"], [b, workspaceB, "Account B workspace"]]) {
        const current = await read(page, endpoint);
        const update = await request(page, endpoint, "PUT", { name, preferences: current.preferences }, current.etag);
        assert.equal(update.status, 200);
        assert.equal(update.data.name, name);
    }
    assert.equal((await request(a, workspaceB)).status, 404);
    assert.equal((await request(b, workspaceA)).status, 404);
    await Promise.all([a.reload(), b.reload()]);
    await Promise.all([shell(a), shell(b)]);
    await Promise.all([identity(a, fixture.credentials.owner.id), identity(b, fixture.credentials.foreign.id)]);
    passed("simultaneous account reads and writes remain scoped after reload");

    // Native image requests must select the same account as the editor.
    await section(a, "Media library");
    const imageA = a.locator('img[src*="/media/' + fixture.logo + '/"]').first();
    await imageA.waitFor();
    await section(b, "Media library");
    const imageB = b.locator('img[src*="/media/' + fixture.foreign_logo + '/"]').first();
    await imageB.waitFor();
    await b.waitForFunction((id) => {
        const img = document.querySelector('img[src*="/media/' + id + '/"]');
        return img && img.complete && img.naturalWidth > 0;
    }, fixture.foreign_logo);
    const urlA = new URL(await imageA.getAttribute("src"), origin);
    const urlB = new URL(await imageB.getAttribute("src"), origin);
    assert.equal(urlB.searchParams.get("_account"), slotB);
    const privateResponse = await b.request.get(urlB.href);
    assert.equal(privateResponse.status(), 200);
    assert.match(privateResponse.headers()["cache-control"], /private.*no-store|no-store.*private/);
    urlA.searchParams.set("_account", slotB);
    urlB.searchParams.delete("_account");
    assert.ok([403, 404].includes((await b.request.get(urlA.href)).status()));
    assert.ok([403, 404].includes((await a.request.get(urlB.href)).status()));
    passed("private images load through the selected account and reject the other account");

    const wrongCsrf = await b.request.put(scoped(b, workspaceB), {
        headers: { Accept: "application/json", "X-CSRF-TOKEN": "wrong-csrf-fixture", "X-Studio-Account": slotB, "Sec-Fetch-Site": "cross-site" },
        data: { name: "Must not save", preferences: (await read(b, workspaceB)).preferences },
    });
    assert.equal(wrongCsrf.status(), 419);

    // Deliberate switching must allow the user to keep unsaved work.
    await section(a, "Pages");
    const row = a.locator(".studio-list-row").filter({ hasText: "Studio workflow page" });
    await button(row, "Open").click();
    const heading = a.locator(".studio-rendered-page .hero h2[data-studio-inline]");
    await heading.waitFor();
    const unsaved = "Account A unsaved edit stays in account A";
    await heading.fill(unsaved); await heading.press("Enter");
    await a.getByText("Draft · Pending", { exact: true }).waitFor();
    const beforeSwitch = a.url();
    const guardedMenu = await menu(a);
    const dialogReceipt = a.waitForEvent("dialog");
    const guardedSwitch = button(guardedMenu, "Switch to " + fixture.credentials.foreign.email).click();
    const guardDialog = await dialogReceipt;
    const guardMessage = guardDialog.message();
    await guardDialog.dismiss();
    await guardedSwitch;
    assert.match(guardMessage, /Unsaved changes/);
    assert.equal(a.url(), beforeSwitch);
    assert.equal(await heading.innerText(), unsaved);
    await identity(a, fixture.credentials.owner.id);
    const save = a.waitForResponse((response) =>
        /\/pages\/[^/]+\/draft$/.test(new URL(response.url()).pathname) && response.request().method() === "PUT");
    await button(a.locator(".studio-editor-header"), "Save").click();
    assert.equal((await save).status(), 200);
    await a.getByText("Draft · Saved", { exact: true }).waitFor();
    passed("account switching respects unsaved changes and CSRF remains enforced");

    await button(await menu(a), "Switch to " + fixture.credentials.foreign.email).click();
    await a.waitForURL((url) => url.searchParams.get("_account") === slotB);
    await shell(a); await identity(a, fixture.credentials.foreign.id);
    assert.equal(slotOf(a), slotB);
    await button(await menu(a), "Switch to " + fixture.credentials.owner.email).click();
    await a.waitForURL((url) => !url.searchParams.has("_account"));
    await shell(a); await identity(a, fixture.credentials.owner.id);
    assert.equal(slotOf(a), "");
    await identity(b, fixture.credentials.foreign.id);
    passed("the switcher changes one tab without changing another tab's selected account");

    // Reopen from cookies only; stored account labels cannot authenticate.
    const retainedCookies = await context.cookies(origin);
    assert.ok(retainedCookies.filter((cookie) =>
        cookie.httpOnly && cookie.expires > Date.now() / 1000 + 300 * 86400).length >= 2);
    const restarted = await browser.newContext({ storageState: { cookies: retainedCookies, origins: [] } });
    const resumedA = await restarted.newPage(), resumedB = await restarted.newPage();
    observe(resumedA); observe(resumedB);
    await resumedA.goto(origin + "/admin");
    await resumedB.goto(origin + "/admin?_account=" + slotB);
    await Promise.all([shell(resumedA), shell(resumedB)]);
    await Promise.all([identity(resumedA, fixture.credentials.owner.id), identity(resumedB, fixture.credentials.foreign.id)]);
    await restarted.close();
    passed("both accounts resume from persistent HttpOnly cookies without localStorage or authenticator prompts");

    active = b;
    await button(await menu(b), "Sign out of this account").click();
    await b.getByLabel("Email address", { exact: true }).waitFor();
    assert.equal((await request(b, "/api/v1/studio/session")).status, 401);
    await a.reload(); await shell(a); await identity(a, fixture.credentials.owner.id);
    const replay = await browser.newContext({ storageState: { cookies: retainedCookies, origins: [] } });
    const replayPage = await replay.newPage();
    const revoked = await replayPage.request.get(origin + "/api/v1/studio/session?_account=" + slotB, {
        headers: { Accept: "application/json" },
    });
    assert.equal(revoked.status(), 401);
    await replay.close();
    passed("logging out the second account revokes that session while the first remains signed in");

    await menu(a);
    await a.screenshot({ path: path.join(output, "06-multiple-account-menu.png"), fullPage: true });
    assert.deepEqual(failures, []);
    fs.writeFileSync(path.join(output, "account-results.json"), JSON.stringify({ passed: results, failures }, null, 2));
} catch (error) {
    if (active) await active.screenshot({ path: path.join(output, "account-failure.png"), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(output, "account-results.json"), JSON.stringify({
        passed: results, failures, error: String(error.stack || error),
    }, null, 2));
    throw error;
} finally {
    await browser.close();
}
