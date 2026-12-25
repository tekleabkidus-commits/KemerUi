import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import assert from "node:assert/strict";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use the local disposable CMS only");
const account = () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
});
const roles = ["Viewer", "Editor", "Publisher", "Administrator", "Owner"];
const actors = roles.map(account);
const seed = (mode, input) =>
    execFileSync("php", ["tests/seed-staff.php", mode], {
        input: JSON.stringify(input),
        encoding: "utf8",
    }).trim();
const brand = seed("matrix", actors);
const foreign = seed("matrix", [account()]);
for (const id of [brand, foreign]) assert.match(id, /^[a-f0-9-]{36}$/);
const origin = "http://127.0.0.1:8000";
const route = origin + "/admin/brands/" + brand + "/";
const path = (id) => origin + "/api/v1/studio/brands/" + id + "/";
const base = path(brand);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const errors = [];
async function signIn(actor, privileged) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(40000);
    await page.goto(route + "destinations");
    await page.getByLabel("Email address").fill(actor.email);
    await page.getByLabel("Password", { exact: true }).fill(actor.password);
    await button(page, "Sign in").click();
    if (privileged) {
        await button(page, "Set up authenticator").click();
        const code = execFileSync(
            "php",
            [
                "-r",
                'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
            ],
            { input: await page.locator("code").innerText(), encoding: "utf8" },
        );
        await page.getByLabel("Authenticator code").fill(code);
        await button(page, "Verify").click();
        await page.getByRole("link", { name: "Continue to studio" }).click();
    }
    await button(page, "Open").click();
    return page;
}
const send = (page, url, method, body) =>
    page.evaluate(
        async ({ url, method, body }) => {
            const response = await fetch(url, {
                method,
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN": document.querySelector(
                        "meta[name=csrf-token]",
                    ).content,
                    "Idempotency-Key": crypto.randomUUID(),
                    "If-Match": '"v1"',
                },
                body: JSON.stringify(body),
            });
            return response.status;
        },
        { url, method, body },
    );
const read = async (page, url) => {
    const res = await page.request.get(url, {
        headers: { Accept: "application/json" },
    });
    assert.equal(res.status(), 200);
    return res.json();
};
const inviteRow = (page, email, status) =>
    page
        .locator("div.bar")
        .filter({ hasText: email })
        .filter({ hasText: status });
const invite = async (page, role) => {
    const email = account().email;
    await page.getByLabel("Staff email").fill(email);
    await page.locator("select[name=role]").selectOption(role);
    await button(page, "Invite").click();
    await inviteRow(page, email, "pending").waitFor();
    return email;
};
try {
    for (const [i, role] of roles.entries()) {
        const privileged = i >= 2,
            admin = i >= 3,
            owner = i === 4;
        const page = await signIn(actors[i], privileged);
        const add = button(page, "Add destination");
        await add.waitFor();
        assert.equal(await add.isEnabled(), admin);
        assert.equal(
            await button(page, "Review release").count(),
            privileged ? 1 : 0,
        );
        const url = base + "destinations";
        const before = await read(page, url);
        assert.equal(
            await send(page, path(foreign) + "destinations", "PUT", before),
            404,
        );
        assert.equal(
            await send(page, path(foreign) + "invitations", "POST", {
                email: account().email,
                role: "Viewer",
            }),
            404,
        );
        if (!admin) {
            assert.equal(await send(page, url, "PUT", before), 403);
            assert.equal(
                await send(page, base + "invitations", "POST", {
                    email: account().email,
                    role: "Viewer",
                }),
                403,
            );
            await page.goto(route + "members");
            await page
                .getByRole("heading", { name: "Brand or section unavailable" })
                .waitFor();
            assert.equal(await button(page, "Invite").count(), 0);
        } else {
            await add.click();
            const group = page
                .locator("fieldset")
                .filter({ has: page.getByLabel(/^IdKey/) })
                .last();
            await group.getByLabel(/^IdKey/).fill(role);
            await group.getByLabel(/^Label/).fill(role + " example");
            const field = group.getByLabel(/^Url/);
            const saveResponse = () =>
                page.waitForResponse(
                    (r) =>
                        r.url().endsWith("/draft") &&
                        r.request().method() === "PUT",
                );
            const invalid = saveResponse();
            await field.fill("javascript:void(0)");
            assert.equal((await invalid).status(), 422);
            await page
                .getByRole("status")
                .filter({ hasText: /Error/ })
                .waitFor();
            assert.equal((await read(page, url)).version, before.version);
            const valid = saveResponse();
            await field.fill("https://example.org/" + role);
            assert.equal((await valid).status(), 200);
            await page.getByText("Draft · Saved", { exact: true }).waitFor();
            await page.reload();
            await button(page, "Open").click();
            assert.equal(
                await page.getByLabel(/^Url/).last().inputValue(),
                "https://example.org/" + role,
            );
            const telegram = saveResponse();
            await page
                .getByLabel("Destination type")
                .last()
                .selectOption("telegram");
            await page
                .getByLabel("Telegram username")
                .last()
                .fill("example_bot");
            await page.getByLabel("Optional start").last().fill("demo");
            assert.equal((await telegram).status(), 200);
            await page.getByText("Draft · Saved", { exact: true }).waitFor();
            await page.reload();
            await button(page, "Open").click();
            assert.equal(
                await page.getByLabel("Telegram username").last().inputValue(),
                "example_bot",
            );
            await button(page, "Check destination").last().click();
            await page.getByText(/Valid external address format/).waitFor();
            const saved = (await read(page, url)).document.actions.at(-1);
            assert.deepEqual(saved.payload, {
                username: "example_bot",
                start: "demo",
            });
            assert.equal(saved.label.en, role + " example");
            console.log(
                role,
                "switched HTTPS to Telegram and reloaded without stale fields",
            );
            await page.goto(route + "members");
            await page
                .locator("summary")
                .filter({ hasText: "Invite people & manage invitations" })
                .click();
            await button(page, "Invite").waitFor();
            assert.equal(
                await page
                    .locator(
                        "select[name=role] option[value=Administrator],select[name=role] option:text-is('Administrator')",
                    )
                    .count(),
                owner ? 1 : 0,
            );
            assert.equal(
                await page
                    .locator('details.studio-fold[open] input[name="inbox"]')
                    .isVisible(),
                owner,
            );
            const email = await invite(
                page,
                owner ? "Administrator" : "Editor",
            );
            assert.equal(seed("expire-invite", { brand, email }), "1");
            await page.reload();
            await page
                .locator("summary")
                .filter({ hasText: "Invite people & manage invitations" })
                .click();
            const expired = inviteRow(page, email, "expired");
            await expired.waitFor();
            assert.equal(await button(expired, "Revoke invitation").count(), 0);
            page.once("dialog", (d) => d.accept());
            await button(expired, "Renew invitation").click();
            const current = inviteRow(page, email, "pending");
            await current.waitFor();
            assert.equal(await inviteRow(page, email, "revoked").count(), 1);
            const rows = (await read(page, base + "invitations")).filter(
                (r) => r.email === email,
            );
            assert.equal(rows.length, 2);
            assert.ok(
                rows.every(
                    (r) => r.role === (owner ? "Administrator" : "Editor"),
                ),
            );
            await button(current, "Revoke invitation").click();
            await inviteRow(page, email, "revoked").nth(1).waitFor();
            assert.equal(
                (await read(page, base + "invitations")).filter(
                    (r) => r.status === "pending",
                ).length,
                0,
            );
        }
        await page.goto(route + "brands");
        await page
            .getByRole("heading", { name: "One workspace. Every brand." })
            .waitFor();
        if (admin) await button(page, "Details").click();
        assert.equal(
            await button(page, "Review withdrawal").count(),
            owner ? 1 : 0,
        );
        if (owner) {
            await button(page, "Review withdrawal").click();
            await page
                .getByText("Withdraw Staff QA", { exact: true })
                .waitFor();
            assert.ok(
                await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            );
            await page.getByLabel(/Make all public links/).check();
            await page.getByLabel(/Cancel all pending/).check();
            await page.getByLabel("Owner password").fill(actors[i].password);
            await button(page, "Withdraw and archive").click();
            await page
                .getByText("Archived brands (1)", { exact: true })
                .click();
            await page.getByLabel("Owner password").fill(actors[i].password);
            await button(page, "Restore drafts").click();
            await page
                .getByText("Your first release is ahead", { exact: true })
                .waitFor();
            assert.equal(
                (await read(page, base + "destinations")).document.actions
                    .length,
                2,
            );
            const members = await read(page, base + "members");
            assert.equal(members.length, 4);
            assert.ok(members.every((m) => m.suspended));
            console.log(
                "B01 PASS Owner reviewed and archived the last brand at 390px, restored drafts without public delivery or reactivating staff",
            );
        }
        await page.close();
        console.log(
            "B01 PASS",
            role,
            admin
                ? "rejected unsafe destination, saved and reloaded HTTPS, expired, renewed and revoked allowed role"
                : "read-only destinations and direct denied mutations, unavailable invitation UI",
            "and foreign workspace controls denied",
        );
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
