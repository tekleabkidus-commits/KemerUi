import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local data");
const [viewer, admin, unrelated, owner] = Array.from({ length: 4 }, () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
}));
const setup = (members) =>
    execFileSync("php", ["tests/seed-staff.php", "scopes"], {
        input: JSON.stringify(members),
        encoding: "utf8",
    }).trim();
const first = setup([viewer, admin, owner]);
const second = setup([
    unrelated,
    { email: randomUUID() + "@example.org", password: randomUUID() },
]);
for (const id of [first, second]) assert.match(id, /^[0-9a-f-]{36}$/);
const base = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const adminUrl = (id) => base + "/admin/brands/" + id;
const path = (id) => base + "/api/v1/studio/brands/" + id;
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
async function signIn(account, url) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(40000);
    await page.goto(url);
    await page.getByLabel("Email address").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    return page;
}
try {
    const staff = await signIn(viewer, adminUrl(second) + "/pages");
    const denied = staff.getByRole("heading", {
        name: "Brand or section unavailable",
    });
    await denied.waitFor();
    assert.equal(await staff.locator("nav").count(), 0);
    assert.equal(
        (
            await staff.request.get(path(second) + "/pages", {
                headers: { Accept: "application/json" },
            })
        ).status(),
        404,
    );
    await staff.getByRole("link", { name: "Return to studio" }).click();
    await staff
        .getByRole("heading", { name: "Welcome back to Studio." })
        .waitFor();
    await staff
        .getByRole("button", { name: "Open navigation", exact: true })
        .click();
    await staff.getByText("Viewer workspace", { exact: true }).waitFor();
    for (const name of [
        "New brand",
        "Create",
        "Team & access",
        "Inbox",
        "Activity log",
    ])
        assert.equal(
            await staff.getByRole("button", { name, exact: true }).count(),
            0,
        );
    assert.equal(
        await staff.getByLabel("Brand", { exact: true }).inputValue(),
        first,
    );
    const send = (page, url, method, data, version) =>
        page.evaluate(
            async ({ url, method, data, version }) => {
                const r = await fetch(url, {
                    method,
                    headers: {
                        Accept: "application/json",
                        "Content-Type": "application/json",
                        "X-CSRF-TOKEN": document.querySelector(
                            "meta[name=csrf-token]",
                        ).content,
                        ...(version
                            ? { "If-Match": '"v' + version + '"' }
                            : {}),
                        "Idempotency-Key": crypto.randomUUID(),
                    },
                    body: JSON.stringify(data),
                });
                return r.status;
            },
            { url, method, data, version },
        );
    assert.equal(await send(staff, path(first) + "/pages", "POST", {}), 403);
    await staff.goto(adminUrl(first) + "/members");
    await denied.waitFor();
    assert.equal(
        (
            await staff.request.get(path(first) + "/members", {
                headers: { Accept: "application/json" },
            })
        ).status(),
        403,
    );
    await staff.goto(adminUrl(first) + "/overview");
    await staff
        .getByRole("heading", { name: "Welcome back to Studio." })
        .waitFor();
    assert.equal(
        await staff.getByRole("button", { name: "Create a page" }).count(),
        0,
    );
    console.log(
        "B01 PASS Viewer could read setup, could not create or manage staff and did not fall through to a different brand on an unauthorized link",
    );
    const other = await signIn(unrelated, adminUrl(first) + "/pages");
    await other
        .getByRole("heading", { name: "Brand or section unavailable" })
        .waitFor();
    assert.equal(
        (
            await other.request.get(path(first) + "/overview", {
                headers: { Accept: "application/json" },
            })
        ).status(),
        404,
    );
    assert.equal(
        (
            await other.request.get(path(second) + "/overview", {
                headers: { Accept: "application/json" },
            })
        ).status(),
        200,
    );
    await other.close();
    const manager = await signIn(admin, adminUrl(first) + "/members");
    await manager.getByRole("button", { name: "Set up authenticator" }).click();
    const otp = execFileSync(
        "php",
        [
            "-r",
            'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
        ],
        { input: await manager.locator("code").innerText(), encoding: "utf8" },
    );
    await manager.getByLabel("Authenticator code").fill(otp);
    await manager.getByRole("button", { name: "Verify", exact: true }).click();
    await manager.getByRole("link", { name: "Continue to studio" }).click();
    await manager
        .locator("summary")
        .filter({ hasText: "Invite people & manage invitations" })
        .click();
    await manager
        .getByRole("button", { name: "Invite", exact: true })
        .waitFor();
    assert.equal(manager.url(), adminUrl(first) + "/members");
    const members = path(first) + "/members";
    const row = (
        await (
            await manager.request.get(members, {
                headers: { Accept: "application/json" },
            })
        ).json()
    ).find((a) => a.email === viewer.email);
    assert.ok(row && row.role === "Viewer");
    const member = members + "/" + row.staff;
    assert.equal(
        await send(
            manager,
            member,
            "PATCH",
            { role: "Administrator" },
            row.version,
        ),
        403,
    );
    assert.equal(
        await send(manager, path(first) + "/origins", "PUT", {
            origins: ["https://host.example"],
        }),
        403,
    );
    assert.equal(
        await send(
            manager,
            member,
            "PATCH",
            { status: "suspended" },
            row.version,
        ),
        200,
    );
    assert.equal(
        (
            await staff.request.get(path(first) + "/overview", {
                headers: { Accept: "application/json" },
            })
        ).status(),
        404,
    );
    await staff.bringToFront();
    await staff.getByText(/Your access has changed/).waitFor();
    assert.equal(await staff.locator(".brand-overview").count(), 0);
    console.log(
        "B01 PASS unrelated workspace denied, authorized deep link survived MFA, administrator privilege and origin escalation denied, suspended Viewer lost API and open-screen access",
    );
} finally {
    await browser.close();
}
