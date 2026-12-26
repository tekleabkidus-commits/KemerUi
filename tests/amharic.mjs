import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { inspectorTab, layerButton } from "./studio-interactions.mjs";
if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Local test only");
const actor = { email: randomUUID() + "@example.org", password: randomUUID() };
const seed = JSON.parse(
    execFileSync("php", ["tests/seed-staff.php", "am"], {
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
p.setDefaultTimeout(18000);
const requests = [];
p.on("request", (r) => {
    const url = new URL(r.url());
    if (
        r.method() === "GET" &&
        url.pathname.startsWith("/api/v1/studio/") &&
        /\/(modules|pages|footers|media|datasets|form-definitions|revisions|invitations|releases)$/.test(
            url.pathname,
        )
    )
        requests.push(url);
});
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
    const field = (name) => p.getByLabel(name, { exact: true });
    const saved = () => p.getByText("Draft · Saved", { exact: true }).waitFor();
    const open = async (name) =>
        p
            .locator("article")
            .filter({ hasText: name })
            .getByRole("button", { name: "Open", exact: true })
            .click();
    // Administration screens sit in the closed Settings group of the sidebar.
    const settings = async (name) => {
        const group = button("Settings");
        if ((await group.getAttribute("aria-expanded")) !== "true")
            await group.click();
        await button(name).click();
    };
    await settings("Team & access");
    await p
        .locator("summary")
        .filter({ hasText: "Invite people & manage invitations" })
        .click();
    await button("Next invitations").click();
    await p.getByText(/window27@example.org/).waitFor();
    await field("Search invitations").fill("window1@");
    await p.getByText(/window1@example.org/).waitFor();
    assert.equal(await p.getByText(/window27@example.org/).count(), 0);
    for (const kind of ["Shared modules", "Standard footers", "Pages"]) {
        await button(kind).click();
        console.log("Checking", kind);
        await p
            .getByRole("combobox", { name: "Filter by language", exact: true })
            .selectOption("am");
        await p.getByText("Page 1 of 2").waitFor();
        await button("Next page").press("Enter");
        await p.getByText("Page 2 of 2").waitFor();
        await open("QA 01");
        assert.equal(await field("Locale").inputValue(), "am");
        assert.equal(await field("Locale").locator("option").count(), 1);
        await p.locator(".editor header button").first().click();
        await p.getByText("Page 2 of 2").waitFor();
        assert.equal(
            await p
                .getByRole("combobox", {
                    name: "Filter by language",
                    exact: true,
                })
                .inputValue(),
            "am",
        );
    }
    await field("Search").fill("QA 27");
    await p.getByText("1 result", { exact: true }).waitFor();
    await open("QA 27");
    await button("Page settings").click();
    assert.equal(
        await p
            .getByRole("combobox", {
                name: "Default page language",
                exact: true,
            })
            .inputValue(),
        "am",
    );
    assert.ok(await p.getByLabel(/Enable English/).isDisabled());
    await p
        .getByRole("combobox", { name: "Footer", exact: true })
        .selectOption("selected");
    await button("Next footers").click();
    await p
        .getByRole("combobox", { name: "Selected footer", exact: true })
        .selectOption({ label: "QA 01" });
    await field("Search footers").fill("QA 27");
    await p.getByText("1 footers · 1 / 1").waitFor();
    assert.equal(
        await p
            .getByRole("combobox", { name: "Selected footer", exact: true })
            .locator("option:checked")
            .textContent(),
        "QA 01",
    );
    await inspectorTab(p, "More");
    await p
        .getByText(/Language review/)
        .first()
        .click();
    await p
        .getByRole("button", { name: /headline · missing am/ })
        .press("Enter");
    const input = p.getByLabel(/^Headline.*am/).first();
    await input.waitFor();
    await p.waitForFunction(
        () => document.activeElement?.tagName === "TEXTAREA",
    );
    assert.ok(await input.evaluate((el) => el === document.activeElement));
    // Bypass only the browser's maxlength to exercise the actual draft validator.
    await input.evaluate((el) => el.removeAttribute("maxlength"));
    console.log("Checking server validation");
    await input.fill("ሰ".repeat(101));
    await p.getByText(/Maximum string length is 100/).waitFor();
    await button("Page settings").click();
    await button("Go to invalid field").press("Enter");
    await input.waitFor();
    await p.waitForFunction(
        () => document.activeElement?.tagName === "TEXTAREA",
    );
    assert.ok(await input.evaluate((el) => el === document.activeElement));
    assert.equal(await input.inputValue(), "ሰ".repeat(101));
    await input.fill("ሰላም ዓለም");
    await button("Add modules").click();
    await field("Search shared modules").fill("QA 01");
    await p
        .locator("aside")
        .getByText("QA 01", { exact: true })
        .locator("..")
        .getByRole("button", { name: "Follow" })
        .click();
    await p
        .getByRole("combobox", { name: "Binding", exact: true })
        .selectOption("pinned");
    const pin = await p.getByText(/^Pinned to /).textContent();
    await button("Add modules").click();
    await field("Search shared modules").fill("QA 27");
    await p.getByText("1 shared modules · 1 / 1").waitFor();
    await saved();
    await p.reload();
    await open("QA 27");
    await button("Shared module").click();
    assert.equal(await p.getByText(/^Pinned to /).textContent(), pin);
    await button("Page settings").click();
    await p.waitForFunction(() =>
        [...document.querySelectorAll("option:checked")].some(
            (o) => o.textContent === "QA 01",
        ),
    );
    assert.equal(
        await p
            .getByRole("combobox", { name: "Selected footer", exact: true })
            .locator("option:checked")
            .textContent(),
        "QA 01",
    );
    await button("Review release").click();
    const dialog = p.getByRole("dialog", { name: /QA 27/ });
    await dialog.waitFor();
    assert.ok(
        await dialog.evaluate((el) => el.contains(document.activeElement)),
    );
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        const report = await dialog.evaluate((el) => {
            document.documentElement.style.fontSize = "200%";
            const targets = [...el.querySelectorAll("button")].filter(
                (b) => b.offsetWidth,
            );
            return {
                overflow: el.scrollWidth - el.clientWidth,
                minWidth: Math.min(...targets.map((b) => b.offsetWidth)),
                minHeight: Math.min(...targets.map((b) => b.offsetHeight)),
                motion: matchMedia("(prefers-reduced-motion: reduce)").matches,
            };
        });
        console.log("Studio review at 200% root", width, report);
        assert.ok(
            report.motion &&
                report.overflow <= 1 &&
                report.minWidth >= 44 &&
                report.minHeight >= 44,
        );
    }
    await p.evaluate(() => (document.documentElement.style.fontSize = ""));
    const response = p.waitForResponse((r) =>
        r.url().endsWith("/publications"),
    );
    await button("Confirm publication").click();
    const job = (await (await response).json()).job_id;
    await p
        .locator("summary")
        .filter({ hasText: "Delivery operations & scheduled publications" })
        .click();
    await p
        .locator("article")
        .filter({ hasText: job })
        .getByText("published", { exact: true })
        .waitFor({ timeout: 25000 });
    const live = await browser.newPage();
    for (const path of ["/p/", "/embed/pages/"]) {
        const response = await live.goto(
            origin + path + seed.id + "?locale=en",
        );
        assert.match(await response.text(), /<html lang="am">/);
        assert.equal(await live.title(), "መግቢያ");
        for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
            await live.setViewportSize({ width, height: 900 });
            await live.evaluate(
                () => (document.documentElement.style.fontSize = "200%"),
            );
            for (const text of ["ሰላም ዓለም", "መረጃ", "እንኳን ደህና መጡ"])
                await live
                    .getByText(text, { exact: true })
                    .waitFor({ timeout: 5000 });
            assert.equal(await live.locator("html").getAttribute("lang"), "am");
            assert.ok(
                await live.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                ),
            );
        }
    }
    await settings("Brand appearance");
    await button("Open").click();
    await p.getByRole("tab", { name: "Languages", exact: true }).click();
    await field("Enable English").check();
    await saved();
    await p.locator(".editor header button").first().click();
    await button("Pages").click();
    await open("QA 27");
    await button("Page settings").click();
    await field("Enable English").check();
    await field("Locale").selectOption("en");
    await layerButton(p, "hero").click();
    assert.equal(
        await p
            .getByLabel(/^Headline.*en/)
            .first()
            .inputValue(),
        "Example headline",
    );
    await field("Locale").selectOption("am");
    assert.equal(await input.inputValue(), "ሰላም ዓለም");
    await button("Shared module").click();
    assert.equal(await p.getByText(/^Pinned to /).textContent(), pin);
    await saved();
    console.log(
        "Amharic-only brand, three lists 25+2, nested missing translation focus, off-window pin and selected footer, saved and published, standalone and embed requested en resolved am, seven widths 200% root, English restored.",
    );
    await p.locator(".editor header button").first().click();
    await settings("Brand appearance");
    await p.locator("summary").filter({ hasText: "More actions" }).click();
    await button("Versions").click();
    const versions = p.getByRole("dialog", { name: "Publication history" });
    await versions.getByText(/Current draft v2/).waitFor();
    await versions.locator("summary").filter({ hasText: "Draft v1" }).click();
    p.once("dialog", async (prompt) => {
        assert.match(prompt.message(), /Replace private draft v2.*v1/);
        await prompt.accept();
    });
    const restored = p.waitForResponse((r) =>
        r.url().endsWith("/restore-draft"),
    );
    await versions
        .getByRole("button", { name: "Restore as private draft" })
        .press("Enter");
    const result = await restored;
    assert.equal(result.status(), 200);
    const current = await result.json();
    assert.equal(current.version, 3);
    assert.deepEqual(current.document.locales, ["am"]);
    assert.equal(await field("Enable English").isChecked(), false);
    await p.locator(".editor header button").first().click();
    await button("Pages").click();
    await open("QA 27");
    await button("Page settings").click();
    const retained = p.getByRole("checkbox", {
        name: /Enable English.*Unavailable in brand settings/,
    });
    assert.ok(await retained.isChecked());
    await live.reload();
    assert.equal(await live.title(), "መግቢያ");
    await live.getByText("ሰላም ዓለም", { exact: true }).waitFor();
    console.log(
        "Keyboard-confirmed theme history restored private v3 with Amharic only. The separate bilingual page draft and published Amharic embed survived.",
    );
    assert.ok(
        requests.length &&
            requests.every(
                (url) =>
                    url.searchParams.has("page") &&
                    url.searchParams.getAll("ids[]").length <= 25,
            ),
    );
    for (const kind of ["modules", "footers"])
        assert.ok(
            requests.some(
                (url) =>
                    url.pathname.endsWith("/" + kind) &&
                    url.searchParams.has("ids[]"),
            ),
        );
    console.log(
        requests.length,
        "bounded requests, selected module and footer hydrated",
    );
} finally {
    await browser.close();
}
