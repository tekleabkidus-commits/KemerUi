import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use a disposable local database");
const actors = Array.from({ length: 4 }, () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
}));
const brand = execFileSync("php", ["tests/seed-staff.php"], {
    input: JSON.stringify(actors),
    encoding: "utf8",
}).trim();
assert.match(brand, /^[a-f0-9-]{36}$/);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const url = "http://127.0.0.1:8000/admin";
const button = (page, name) =>
    page.getByRole("button", { name, exact: true }).first();
async function login(actor) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.on("pageerror", (e) => console.log(e.message));
    p.setDefaultTimeout(20000);
    await p.goto(url);
    await p.getByLabel("Email address").fill(actor.email);
    await p.getByLabel("Password", { exact: true }).fill(actor.password);
    await button(p, "Sign in").click();
    await button(p, "Create page").waitFor();
    return p;
}
const saved = (p) => p.getByText("Draft · Saved", { exact: true }).waitFor();
const field = (p) =>
    p
        .locator(".inspector label")
        .filter({ hasText: /^Headline/ })
        .locator("textarea")
        .first();
const get = async (p, path) =>
    p.evaluate(async (path) => {
        const res = await fetch(path, {
            headers: { Accept: "application/json" },
        });
        if (!res.ok) throw Error("Read " + res.status);
        return res.json();
    }, path);
try {
    const a = await login(actors[0]);
    await button(a, "Create page").click();
    await a.getByLabel("Name", { exact: true }).fill("Editor test");
    await button(a, "Create draft").click();
    await button(a, "+ Hero banner").click();
    await a
        .locator(".inspector label")
        .filter({ hasText: /^Variant/ })
        .locator("select")
        .first()
        .selectOption("text_only");
    await field(a).fill("Baseline");
    await saved(a);
    const list = "/api/v1/brands/" + brand + "/pages";
    const {
        data: [item],
    } = await get(a, list);
    const path = list + "/" + item.id;
    assert.equal(
        (await get(a, path + "/draft")).document.nodes[0].content.headline.en,
        "Baseline",
    );
    assert.equal(await button(a, "Review release").count(), 0);
    const attemptPublish = (p, item) =>
        p.evaluate(
            async ({ path, item }) => {
                const result = await fetch(path + "/publications", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json",
                        "X-CSRF-TOKEN": document.querySelector(
                            "meta[name=csrf-token]",
                        ).content,
                        "If-Match": item.etag,
                        "Idempotency-Key": crypto.randomUUID(),
                    },
                    body: JSON.stringify({
                        draft_version: item.version,
                        base_release_id: null,
                    }),
                });
                return [result.status, (await result.json()).code];
            },
            { path, item },
        );
    const response = await attemptPublish(a, item);
    assert.deepEqual(response, [403, "http_403"]);
    console.log(
        "T-AUTH-01 PASS mobile editor saved, no release button, direct authenticated API returned 403",
    );
    const b = await login(actors[1]);
    await button(b, "Open").click();
    await button(b, "Hero").click();
    await field(b)
        .waitFor({ timeout: 5000 })
        .catch(async (e) => {
            console.log(
                (await b.locator(".inspector").allInnerTexts())
                    .join(" ")
                    .slice(0, 210),
            );
            throw e;
        });
    assert.equal(await field(b).inputValue(), "Baseline");
    await field(a).fill("First editor saved");
    await saved(a);
    await field(b).fill("Preserve my edit");
    await button(b, "Save independent copy").waitFor();
    assert.match(
        await b.getByRole("status").first().innerText(),
        /Draft changed/,
    );
    assert.equal(await field(b).inputValue(), "Preserve my edit");
    await button(b, "Save independent copy").click();
    await b.getByText("Editor test copy", { exact: false }).first().waitFor();
    const copy = (await get(a, list)).data.find((d) => d.id !== item.id);
    assert.equal(
        (await get(a, list + "/" + copy.id + "/draft")).document.nodes[0]
            .content.headline.en,
        "Preserve my edit",
    );
    assert.equal(
        (await get(a, path + "/draft")).document.nodes[0].content.headline.en,
        "First editor saved",
    );
    console.log(
        "T-DRAFT-01 PASS two editor sessions, stale save rejected and independent copy recovered",
    );
    let fail = true;
    await a.route("**/pages/*/draft", (route) =>
        fail && route.request().method() === "PUT"
            ? route.abort()
            : route.continue(),
    );
    await field(a).fill("After reconnect");
    await button(a, "Retry").waitFor();
    assert.equal(await field(a).inputValue(), "After reconnect");
    fail = false;
    await button(a, "Retry").press("Enter");
    await saved(a);
    assert.equal(
        (await get(a, path + "/draft")).document.nodes[0].content.headline.en,
        "After reconnect",
    );
    console.log(
        "Autosave retry preserved the local edit after interrupted PUT",
    );
    await a.context().setOffline(true);
    await field(a).fill("While offline");
    await a.getByText(/Offline · Error/).waitFor();
    assert.ok(await button(a, "Retry").isDisabled());
    await a.context().setOffline(false);
    await a.getByText(/Draft · Error/).waitFor();
    await button(a, "Retry").press("Enter");
    await a.getByText("Draft · Saving…", { exact: true }).waitFor();
    await saved(a);
    assert.equal(
        (await get(a, path + "/draft")).document.nodes[0].content.headline.en,
        "While offline",
    );
    console.log(
        "T-DRAFT-02 PASS offline status, keyboard retry, saving and persisted edit",
    );
    await a.close();
    await b.close();
    const privileged = async (actor) => {
        const p = await browser.newPage({
            viewport: { width: 390, height: 844 },
        });
        await p.goto(url);
        await p.getByLabel("Email address").fill(actor.email);
        await p.getByLabel("Password", { exact: true }).fill(actor.password);
        await button(p, "Sign in").click();
        await button(p, "Set up authenticator").click();
        const secret = await p.locator("code").innerText();
        const otp = execFileSync(
            "php",
            [
                "-r",
                'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
            ],
            { input: secret, encoding: "utf8" },
        );
        await p.getByLabel("Authenticator code").fill(otp);
        await button(p, "Verify").click();
        await p.getByRole("link", { name: "Continue to studio" }).click();
        await button(p, "Open").waitFor();
        return p;
    };
    const publisher = await privileged(actors[2]);
    await button(publisher, "Open").click();
    await button(publisher, "Review release").waitFor();
    const admin = await privileged(actors[3]);
    const members = "/api/v1/studio/brands/" + brand + "/members";
    const staff = (await get(admin, members)).find(
        (m) => m.email === actors[2].email,
    );
    assert.equal(staff.role, "Publisher");
    const code = await admin.evaluate(
        async ({ members, staff }) => {
            return (
                await fetch(members + "/" + staff.staff, {
                    method: "PATCH",
                    headers: {
                        Accept: "application/json",
                        "Content-Type": "application/json",
                        "X-CSRF-TOKEN": document.querySelector(
                            "meta[name=csrf-token]",
                        ).content,
                        "If-Match": '"v' + staff.version + '"',
                    },
                    body: JSON.stringify({ role: "Editor" }),
                })
            ).status;
        },
        { members, staff },
    );
    assert.equal(code, 200);
    await publisher.bringToFront();
    await button(publisher, "Review release").waitFor({
        state: "detached",
        timeout: 30000,
    });
    assert.equal((await get(publisher, "/api/v1/session")).role, "editor");
    const current = await get(publisher, path);
    assert.deepEqual(await attemptPublish(publisher, current), [
        403,
        "http_403",
    ]);
    console.log(
        "UX-A05 PASS live Publisher demotion removed review from the open editor and denied direct publication",
    );
} finally {
    await browser.close();
}
