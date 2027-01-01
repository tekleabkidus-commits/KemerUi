// Shared by the browser checks of the Studio. They only run against the
// disposable brand that tests/studio-fixtures.php makes.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes" || !process.env.KEMER_UI_FIXTURE)
    throw Error("Use the guarded disposable Studio fixture.");
export const origin = process.env.KEMER_UI_ORIGIN || "http://127.0.0.1:8000";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    throw Error("Studio checks only connect to an isolated loopback server.");
export const fixture = JSON.parse(fs.readFileSync(process.env.KEMER_UI_FIXTURE, "utf8"));
const output = process.env.KEMER_UI_OUTPUT || "storage/app/studio-ci";
fs.mkdirSync(output, { recursive: true });
export const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});

const failures = [];
let active;
const open = new Set();
const refused = [];
const at = (request) => request.method() + " " + new URL(request.url()).pathname;
export function watch(page) {
    active = page;
    // The slowest hosted machines need longer than 8 seconds for a whole page.
    page.setDefaultTimeout(process.env.CI ? 25000 : 8000);
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("request", (request) => open.add(request));
    page.on("requestfinished", (request) => open.delete(request));
    page.on("requestfailed", (request) => {
        open.delete(request);
        refused.push(at(request) + " " + request.failure()?.errorText);
    });
    page.on("response", (response) => {
        if (response.status() >= 400)
            refused.push(at(response.request()) + " " + response.status());
        if (response.status() >= 500)
            failures.push(response.status() + " " + new URL(response.url()).pathname);
    });
    return page;
}

export const button = (scope, name) => scope.getByRole("button", { name, exact: true });
export const dialog = (page) => page.locator("dialog[open]").last();
export const place = (page, name) =>
    page
        .getByRole("navigation", { name: "Studio", exact: true })
        .getByRole("button", { name })
        .click();
export const setting = (page, name) =>
    page
        .getByRole("navigation", { name: "Settings", exact: true })
        .getByRole("button", { name })
        .click();
export const tab = (page, name) => page.getByRole("tab", { name, exact: true }).click();
export const ready = (page) =>
    page.getByRole("navigation", { name: "Studio", exact: true }).waitFor();
/** Open the menu with this name and press one of its items. */
export async function pick(scope, menu, item) {
    await scope.locator(`summary[aria-label="${menu}"]`).click();
    await scope.locator(".k-menu-list").getByRole("button", { name: item }).click();
}

export async function signIn(page, credentials) {
    // Other checks may have made more brands, so open the one under test.
    if (!page.url().startsWith(origin))
        await page.goto(origin + "/admin/brands/" + fixture.brand + "/pages");
    await page.getByLabel("Email address", { exact: true }).fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await button(page, "Sign in").click();
    await ready(page);
}

/** The same requests as the Studio makes, with its account and CSRF token. */
export const request = (page, endpoint, method = "GET", body, etag, key) =>
    page.evaluate(
        async ({ endpoint, method, body, etag, key }) => {
            const slot = new URL(location.href).searchParams.get("_account") || "";
            const target = new URL(endpoint, location.origin);
            if (slot) target.searchParams.set("_account", slot);
            const response = await fetch(target, {
                method,
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN": document.querySelector('meta[name="csrf-token"]').content,
                    ...(slot ? { "X-Studio-Account": slot } : {}),
                    ...(etag ? { "If-Match": etag } : {}),
                    ...(key ? { "Idempotency-Key": key } : {}),
                },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            });
            return { status: response.status, data: await response.json().catch(() => null) };
        },
        { endpoint, method, body, etag, key },
    );
export async function read(page, endpoint) {
    const result = await request(page, endpoint);
    assert.equal(result.status, 200, "GET " + endpoint);
    return result.data;
}
/** Wait until the draft is on the server. With `now`, save by the keyboard. */
export async function saved(page, now = true) {
    if (now) await page.keyboard.press("Control+s");
    await page.locator(".k-bar .k-saving.saved").waitFor();
}
export const canvas = (page) => page.locator(".k-frame");
export const outline = (page) => page.locator(".k-outline-row");
export const headline = (page) => canvas(page).locator(".hero h2[data-studio-inline]");
export const hero = (doc) => doc.nodes.find((node) => node.type_key === "hero");
/** Make a page the way people do, and return its id. */
export async function newPage(page, name, starter) {
    await button(page, "New page").first().click();
    await dialog(page).getByLabel("Name", { exact: true }).fill(name);
    await dialog(page).getByText(starter, { exact: true }).first().click();
    await button(dialog(page), "Create page").click();
    await outline(page).first().waitFor();
    return page
        .url()
        .match(/[0-9a-f-]{36}/g)
        .at(-1);
}

/** Run the steps in order, keep a picture of a failure, and close the browser. */
export async function run(name, steps) {
    const passed = [];
    const file = path.join(output, name);
    const report = (error) =>
        fs.writeFileSync(file + ".json", JSON.stringify({ passed, failures, error }, null, 2));
    try {
        await steps(
            (text) => {
                passed.push(text);
                console.log("PASS " + text);
            },
            (page, view) => page.screenshot({ path: file + "-" + view + ".png" }),
        );
        assert.deepEqual(failures, []);
        report();
    } catch (error) {
        await active?.screenshot({ path: file + "-failure.png" }).catch(() => {});
        // The hosted log has no pictures, so say in words what was open.
        console.error("UNANSWERED " + [...open].map(at).join(", "));
        console.error("REFUSED " + refused.slice(-15).join(", "));
        for (const frame of active?.frames() || []) {
            const text = await frame
                .evaluate(() => (document.querySelector("dialog[open]") || document.body).innerText)
                .catch(String);
            console.error("OPEN " + frame.url() + "\n" + text.slice(0, 700));
        }
        report(String(error.stack || error));
        throw error;
    } finally {
        await browser.close();
    }
}
