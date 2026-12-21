import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Local test only");
const actor = { email: randomUUID() + "@example.org", password: randomUUID() };
const seed = JSON.parse(
    execFileSync("php", ["tests/seed-staff.php", "keyboard"], {
        input: JSON.stringify([actor]),
    }),
);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const p = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
});
p.setDefaultTimeout(13000);
let checks = 0;
async function reach(target, action = "Enter", page = p) {
    await target.waitFor();
    for (let i = 0; i < 250; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) {
            const visible = await target.evaluate((el) => {
                const r = el.getBoundingClientRect(),
                    s = getComputedStyle(el);
                return (
                    el.matches(":focus-visible") &&
                    parseFloat(s.outlineWidth) > 0 &&
                    r.top < innerHeight &&
                    r.bottom > 0 &&
                    r.left < innerWidth &&
                    r.right > 0
                );
            });
            assert.ok(visible, "Invisible focus " + target);
            checks++;
            if (action) await page.keyboard.press(action);
            return;
        }
        await page.keyboard.press("Tab");
    }
    throw Error("Not reachable: " + target);
}
const button = (name) => p.getByRole("button", { name, exact: true }).first();
async function type(target, value) {
    await reach(target, null);
    await p.keyboard.press("Control+a");
    await p.keyboard.type(value);
}
try {
    await p.goto(origin + "/admin");
    await type(p.getByLabel("Email address"), actor.email);
    await type(p.getByLabel("Password", { exact: true }), actor.password);
    await reach(button("Sign in"));
    await reach(button("Set up authenticator"));
    const code = execFileSync(
        "php",
        [
            "-r",
            'require "vendor/autoload.php"; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();',
        ],
        { input: await p.locator("code").innerText(), encoding: "utf8" },
    );
    await type(p.getByLabel("Authenticator code"), code);
    await reach(button("Verify"));
    await reach(p.getByRole("link", { name: "Continue to studio" }));
    await reach(button("Open"));
    console.log("Keyboard login, MFA and editor open");
    await reach(button("Hero"));
    await type(p.getByLabel(/^Headline.*en/).first(), "Keyboard release");
    await reach(p.locator('[title="Move up"]').nth(1));
    await reach(button("Move to group 1"));
    await p.locator(".canvas #group_1 .hero").waitFor();
    await p.getByText("Draft · Saved", { exact: true }).waitFor();
    console.log(
        "Edited hero, moved FAQ up, moved hero into group and autosaved",
    );
    await reach(button("Preview"));
    const preview = p.waitForEvent("popup");
    await reach(p.getByRole("link", { name: /Open private snapshot/ }));
    const privatePage = await preview;
    await privatePage.getByText("Keyboard release", { exact: true }).waitFor();
    await privatePage.close();
    await reach(button("Review release"));
    const accepted = p.waitForResponse((r) =>
        r.url().endsWith("/publications"),
    );
    await reach(button("Confirm publication"));
    const job = (await (await accepted).json()).job_id;
    await p
        .locator("article")
        .filter({ hasText: job })
        .getByText("published", { exact: true })
        .waitFor({ timeout: 20000 });
    await reach(button("Pages"));
    await reach(button("Embed"));
    const opened = p.waitForEvent("popup");
    await reach(p.getByRole("link", { name: "Open published content" }));
    const live = await opened;
    assert.ok(live.url().includes("/p/" + seed.id));
    await live
        .locator("#group_1 .hero")
        .getByText("Keyboard release", { exact: true })
        .waitFor();
    assert.equal(
        await live.locator(".cms > section").first().getAttribute("id"),
        "node_m09",
    );
    const question = live.locator(".question").first();
    await reach(question, "Enter", live);
    assert.equal(await question.getAttribute("aria-expanded"), "true");
    const link = live.getByRole("link", { name: "Published link" });
    await live
        .context()
        .route("https://demo.example/**", (r) =>
            r.fulfill({ body: "Approved synthetic route" }),
        );
    const result = live.waitForEvent("popup");
    await reach(link, "Enter", live);
    assert.equal((await result).url(), "https://demo.example/information");
    console.log(
        "T-A11Y-01 PASS",
        checks,
        "visible focus checks, keyboard review, real queued publication, public FAQ and intercepted destination",
    );
} finally {
    await browser.close();
}
