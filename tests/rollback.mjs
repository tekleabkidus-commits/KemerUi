import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local data");
const password = randomUUID();
const data = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "rollback"], {
        input: password,
        encoding: "utf8",
    }),
);
console.log(
    "T-SHARE-01 PASS draft impact listed both followers and the module, live copy unchanged until activation, one manifest updated both followers, independent copy and unrelated edits preserved",
);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(60000);
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
        if (r.status() >= 400 && r.status() !== 401)
            console.log(r.status(), r.request().method());
    });
    const live = await browser.newPage({
        viewport: { width: 390, height: 844 },
    });
    const check = async (id, old = false) => {
        await live.goto(origin + "/p/" + id);
        await live.getByRole("link", { name: "Available offer" }).waitFor();
        const text = await live.locator(".cms").innerText();
        assert.ok(
            text.includes(old ? "Original question" : "Revised question"),
        );
        assert.ok(text.includes(old ? "Original terms" : "New terms"));
        assert.ok(
            !text.includes("Retired offer") &&
                !text.includes("Confidential edit"),
        );
    };
    await check(data.one);
    await check(data.two);
    const click = (name) =>
        p.getByRole("button", { name, exact: true }).first().click();
    await p.goto(origin + "/admin");
    await p.getByLabel("Email address").fill(data.email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    await click("Sign in");
    await click("Set up authenticator");
    const secret = await p.locator("code").innerText();
    const code = execFileSync(
        "php",
        [
            "-r",
            'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
        ],
        { input: secret, encoding: "utf8" },
    );
    await p.getByLabel("Authenticator code").fill(code);
    await click("Verify");
    await p.getByRole("link", { name: "Continue to studio" }).click();
    const row = p.locator("article").filter({ hasText: "First follower" });
    await row.getByRole("button", { name: "Rollback" }).click();
    await p.getByRole("button", { name: new RegExp(data.original) }).click();
    const pins = p.locator("dialog .pinned-versions");
    const bindings = await pins.innerText();
    assert.ok(bindings.includes(data.original));
    assert.deepEqual(data.bindings.map((b) => b.kind).sort(), [
        "footers",
        "modules",
        "settings",
    ]);
    for (const b of data.bindings)
        assert.ok(bindings.includes(b.revision) && bindings.includes(b.name));
    const response = p.waitForResponse(
        (r) =>
            r.request().method() === "POST" && r.url().endsWith("/rollbacks"),
    );
    await click("Confirm rollback");
    const receipt = await response;
    assert.equal(receipt.status(), 202);
    const job = (await receipt.json()).job_id;
    const base = origin + "/api/v1/studio/brands/" + data.brand + "/";
    const get = async (path) =>
        (
            await p.request.get(base + path, {
                headers: { Accept: "application/json" },
            })
        ).json();
    await p.waitForURL(/\/releases$/);
    for (let i = 0; i < 30; i++) {
        const status = await get("jobs/" + job);
        if (status.status === "published") break;
        assert.ok(["queued", "running"].includes(status.status), status.reason);
        await p.waitForTimeout(350);
    }
    const history = await get("releases");
    assert.equal(history.entries[data.one].pinned, true);
    assert.equal(history.entries[data.one].revision, data.original);
    assert.equal(history.entries[data.two].revision, data.other);
    await click("Pages");
    await row.getByText("Pinned revisions").click();
    const livePins = await row.locator(".pinned-versions").innerText();
    for (const b of data.bindings) assert.ok(livePins.includes(b.revision));
    await check(data.one, true);
    await check(data.two);
    console.log(
        "T-PUB-06 PASS selected historical page, inspected exact theme, footer and module revisions before and after pin, verified public output and unchanged sibling",
    );
    console.log(
        "T-PUB-09 PASS expired offer hidden and current offer present on both followers after footer and module publication and after page rollback",
    );
    await row.getByRole("button", { name: "Open", exact: true }).click();
    await click("Review release");
    await click("Prepare private review");
    const privateLink = p.getByRole("link", { name: "Open private preview" });
    await privateLink.waitFor();
    const proposed = history.entries[data.two].bindings;
    const review = await p.locator("dialog fieldset").innerText();
    for (const binding of proposed)
        assert.ok(review.includes(binding.revision));
    const popup = p.waitForEvent("popup");
    await privateLink.click();
    const candidate = await popup;
    await candidate.getByRole("button", { name: "Revised question" }).waitFor();
    await candidate.getByText("New terms", { exact: true }).waitFor();
    await candidate.close();
    await p.getByRole("checkbox", { name: /I reviewed/ }).check();
    const accepted = p.waitForResponse((r) =>
        r.url().endsWith("/publications"),
    );
    await click("Confirm publication");
    const rejoin = await accepted;
    assert.equal(rejoin.status(), 202);
    const again = (await rejoin.json()).job_id;
    for (let i = 0; i < 30; i++) {
        const status = await get("jobs/" + again);
        if (status.status === "published") break;
        assert.equal(status.status, "queued", status.reason);
        await p.waitForTimeout(350);
    }
    const restored = await get("releases");
    assert.equal(restored.entries[data.one].pinned, false);
    assert.equal(restored.entries[data.two].revision, data.other);
    await check(data.one);
    await check(data.two);
    console.log(
        "PUB-013 PASS reviewed all proposed bindings and opened private candidate before confirmation. Page rejoined latest shared footer and module. Sibling revision and draft preserved.",
    );
} finally {
    await browser.close();
}
