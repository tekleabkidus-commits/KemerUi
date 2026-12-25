import {
    inspectorTab,
    selectModule,
    layerButton,
    addModule,
} from "./studio-interactions.mjs";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use a disposable database");
const users = Array.from({ length: 3 }, () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
}));
const { id, brand } = JSON.parse(
    execFileSync("php", ["tests/seed-staff.php", "published"], {
        input: JSON.stringify(users),
        encoding: "utf8",
    }),
);
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
const base = "/api/v1/studio/brands/" + brand + "/pages";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const button = (p, name) =>
    p.getByRole("button", { name, exact: true }).first();
async function login(actor, page) {
    const p =
        page ??
        (await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await p.goto(origin + "/admin");
    await p.getByLabel("Email address").fill(actor.email);
    await p.getByLabel("Password", { exact: true }).fill(actor.password);
    await button(p, "Sign in").press("Enter");
    await button(p, "Open").press("Enter");
    await p.locator(".canvas .hero").first().waitFor();
    return p;
}
const saved = (p) => p.getByText("Draft · Saved", { exact: true }).waitFor();
async function review(p, target, activate = true) {
    await target.waitFor();
    for (let i = 0; i < 200; i++) {
        await p.keyboard.press("Tab");
        if (await target.evaluate((el) => el === document.activeElement)) {
            assert.ok(
                await target.evaluate((el) => el.matches(":focus-visible")),
            );
            if (activate) await p.keyboard.press("Enter");
            return;
        }
    }
    throw Error("Unavailable by Tab: " + target);
}
const read = async (p, path) =>
    p.evaluate(async (url) => {
        const r = await fetch(url, { headers: { Accept: "application/json" } });
        if (!r.ok) throw Error("Read " + r.status);
        return r.json();
    }, path);
const draft = async (p) =>
    (await read(p, base + "/" + id + "/draft")).document.nodes;
// Keep one real tab and document across two synthetic sessions. The
// second editor has access to the server draft, never the first tab copy.
async function recoveryScope() {
    const tab = await login(users[0]);
    const writes = [];
    tab.on("request", (r) => {
        if (r.method() !== "GET" && r.url().includes(base))
            writes.push(r.method());
    });
    const inspect = async () => {
        await selectModule(tab, "hero");
        const input = tab
            .locator(".inspector label")
            .filter({ hasText: /^Label \* · en/ })
            .locator("textarea")
            .first();
        await input.waitFor();
        assert.equal(await input.inputValue(), "Published link");
        return input;
    };
    const first = await inspect();
    await tab.context().setOffline(true);
    await first.fill("First editor tab only");
    await tab.getByText(/Waiting for connection/).waitFor();
    await button(tab, "Keep in this tab and close").click();
    await tab.context().setOffline(false);
    await tab.context().clearCookies();
    await login(users[1], tab);
    const other = await inspect();
    assert.equal(await button(tab, "Recover local edits").count(), 0);
    assert.equal(await tab.getByText("First editor tab only").count(), 0);
    await tab.evaluate(() => {
        Object.defineProperty(window, "sessionStorage", {
            get() {
                throw new DOMException("Denied", "SecurityError");
            },
        });
    });
    await tab.context().setOffline(true);
    await other.fill("Unsaved in memory");
    await tab.getByText(/Waiting for connection/).waitFor();
    const alert = tab.waitForEvent("dialog");
    const close = button(tab, "Keep in this tab and close").click();
    const failure = await alert;
    assert.match(failure.message(), /Tab storage unavailable/);
    await failure.accept();
    await close;
    assert.equal(await other.inputValue(), "Unsaved in memory");
    await tab.context().setOffline(false);
    assert.equal(
        (await draft(tab))[0].content.buttons[0].label.en,
        "Published link",
    );
    // Reload only this test session, deliberately leaving its synthetic
    // unsaved value, and verify the original actor's copy still exists.
    await tab.context().clearCookies();
    await login(users[0], tab);
    await button(tab, "Recover local edits").waitFor();
    await button(tab, "Discard tab copy").click();
    assert.deepEqual(writes, []);
    console.log(
        "Same-tab account switch PASS. Second editor saw the server draft only. Denied storage kept edits open. First editor retained the opt-in copy. No document writes.",
    );
}
try {
    if (process.argv.includes("--recovery-scope")) {
        await recoveryScope();
    } else await editorJourney();
} finally {
    await browser.close();
}
async function editorJourney() {
    const a = await login(users[0]);
    const original = (await draft(a))[0].id;
    const keys = () =>
        a
            .locator(".canvas .cms > section")
            .evaluateAll((els) => els.map((el) => el.id));
    await addModule(a, "hero");
    const added = (await keys())[1];
    assert.ok(added && added !== original);
    await review(a, a.locator('[title="Move up"]').last());
    assert.deepEqual(await keys(), [added, original]);
    const width = a.getByLabel("Width", { exact: true });
    await review(a, width, false);
    await a.keyboard.press("Home");
    await a.keyboard.press("ArrowDown");
    await a.keyboard.press("ArrowDown");
    await a.keyboard.press("ArrowDown");
    assert.equal(await width.inputValue(), "390");
    assert.equal(
        await a
            .locator(".canvas .cms")
            .evaluate((e) => e.getBoundingClientRect().width),
        390,
    );
    await saved(a);
    await review(a, button(a, "Preview"));
    const grant = a.getByRole("link", { name: /Open private snapshot/ });
    await grant.waitFor();
    const pop = a.waitForEvent("popup");
    await review(a, grant);
    const preview = await pop;
    await preview.setViewportSize({ width: 390, height: 844 });
    await preview.locator(".cms .hero").first().waitFor();
    assert.deepEqual(
        await preview
            .locator(".cms > section")
            .evaluateAll((els) => els.map((el) => el.id)),
        [added, original],
    );
    await preview.close();
    console.log(
        "UX-A02 PASS keyboard Tab and Enter added and reordered a hero and opened the 390 px private preview with matching identities",
    );
    await selectModule(a, "hero");
    await a.locator('[title="Duplicate"]').press("Enter");
    const duplicated = await keys();
    assert.equal(duplicated.length, 3);
    assert.equal(new Set(duplicated).size, 3);
    await a.locator('[title="Undo"]').press("Enter");
    assert.deepEqual(await keys(), [added, original]);
    await a.locator('[title="Redo"]').press("Enter");
    assert.deepEqual(await keys(), duplicated);
    await a.locator('[title="Move up"]').last().press("Enter");
    await saved(a);
    assert.deepEqual(
        (await draft(a)).map((n) => n.id),
        [added, duplicated[2], original],
    );
    const live = await browser.newPage();
    async function checkLive() {
        await live.goto(origin + "/p/" + id);
        await live.getByRole("link", { name: "Published link" }).waitFor();
        assert.deepEqual(
            await live
                .locator(".cms > section")
                .evaluateAll((els) => els.map((el) => el.id)),
            [original],
        );
    }
    await checkLive();
    console.log(
        "T-DRAFT-03 PASS duplicate, undo, redo, reorder, stable distinct IDs after save, published version unchanged",
    );
    // A second array item, module action and rich leaf must each select
    // their own input, including after changing the inspector and locale.
    const lang = a.getByLabel("Locale", { exact: true });
    const advanced = a.getByLabel("Advanced module fields", { exact: true });
    async function structured(edit) {
        await inspectorTab(a, "More");
        const details = a
            .locator(".inspector details")
            .filter({ has: advanced });
        if (!(await details.evaluate((element) => element.open)))
            await details.locator(":scope > summary").click();
        const value = JSON.parse(await advanced.inputValue());
        edit(value);
        await advanced.fill(JSON.stringify(value));
        await advanced.blur();
    }
    async function invalid(target, value, correct, locale) {
        const response = a.waitForResponse(
            (r) => r.request().method() === "PUT" && r.url().endsWith("/draft"),
        );
        await target.evaluate((el) => el.removeAttribute("maxlength"));
        await target.fill(value);
        const r = await response;
        const message = (await r.json()).message;
        assert.equal(r.status(), 422, message);
        console.log(message.slice(0, 130));
        await button(a, "Page settings").click();
        if (locale) await lang.selectOption(locale === "en" ? "am" : "en");
        await button(a, "Go to invalid field").click();
        await a.waitForFunction(() =>
            document.activeElement?.matches(
                ".inspector textarea,.inspector input",
            ),
        );
        assert.ok(await target.evaluate((el) => el === document.activeElement));
        assert.equal(await target.inputValue(), value);
        assert.equal(await lang.inputValue(), locale ?? "en");
        await target.fill(correct);
        await saved(a);
    }
    await selectModule(a, "hero");
    await structured((node) => {
        node.actions.push({ ...node.actions[0], id: "second" });
        node.content.buttons.push({
            ...node.content.buttons[0],
            id: "second",
            action: "second",
        });
    });
    await lang.selectOption("am");
    await inspectorTab(a, "Content");
    await invalid(
        a.locator('[data-field="buttons.1.label"] textarea'),
        "ሰ".repeat(41),
        "ሰላም",
        "am",
    );
    await lang.selectOption("en");
    await inspectorTab(a, "More");
    await a.locator("summary").filter({ hasText: "Module actions" }).click();
    await invalid(
        a.locator('[data-field="actions.1.payload.url"]'),
        "https://example.org/" + "a".repeat(2049),
        "https://example.org/second",
        null,
    );
    await addModule(a, "rich_text");
    await structured(
        (node) =>
            (node.content.body = {
                am: {
                    type: "doc",
                    children: ["first", "second"].map((text) => ({
                        type: "paragraph",
                        children: [{ type: "text", text }],
                    })),
                },
            }),
    );
    await lang.selectOption("am");
    await inspectorTab(a, "Content");
    await invalid(
        a.locator('[data-field="body.am.children.1.children.0.text"]'),
        "ሰ".repeat(20001),
        "ሰላም",
        "am",
    );
    await lang.selectOption("en");
    const b = await login(users[1]);
    const cta = (p) =>
        p
            .locator(".inspector label")
            .filter({ hasText: /^Label \* · en/ })
            .locator("textarea")
            .first();
    for (const p of [a, b]) {
        await selectModule(p, "hero");
        assert.equal(await cta(p).inputValue(), "Published link");
    }
    await cta(a).fill("First editor");
    await saved(a);
    const conflict = b.waitForResponse(
        (r) => r.request().method() === "PUT" && r.url().endsWith("/draft"),
    );
    await cta(b).fill("Other editor");
    assert.equal((await conflict).status(), 412);
    assert.equal(await cta(b).inputValue(), "Other editor");
    await b.getByText(/Compare with server draft/).press("Enter");
    const diff = await b
        .locator("details:has(summary:text('Compare with server draft')) pre")
        .allTextContents();
    assert.match(diff[0], /Other editor/);
    assert.match(diff[1], /First editor/);
    await button(b, "Keep in this tab and close").click();
    await button(b, "Open").waitFor();
    await b.reload();
    await button(b, "Open").click();
    await button(b, "Recover local edits").click();
    await inspectorTab(b, "Content");
    assert.equal(await cta(b).inputValue(), "Other editor");
    await b.getByLabel("Locale", { exact: true }).selectOption("am");
    await b.getByLabel("Locale", { exact: true }).selectOption("en");
    assert.equal(await cta(b).inputValue(), "Other editor");
    await button(b, "Save independent copy").press("Enter");
    await b.getByText("Keyboard QA copy", { exact: false }).first().waitFor();
    const copy = (await read(a, base)).find((x) => x.id !== id);
    assert.equal(
        copy.document.nodes.filter((n) => n.type_key === "hero").at(-1).content
            .buttons[0].label.en,
        "Other editor",
    );
    assert.equal(
        (await draft(a)).filter((n) => n.type_key === "hero").at(-1).content
            .buttons[0].label.en,
        "First editor",
    );
    await checkLive();
    // Return to the original after saving the independent conflict copy.
    const reopen = async () => {
        await b.reload();
        await b
            .locator("article")
            .filter({ hasNotText: "copy" })
            .getByRole("button", { name: "Open", exact: true })
            .first()
            .click();
        await selectModule(b, "hero");
    };
    await reopen();
    await b.context().setOffline(true);
    await cta(b).fill("Offline only");
    await b.getByText(/Waiting for connection/).waitFor();
    await button(b, "Keep in this tab and close").click();
    const role = (role) =>
        assert.equal(
            execFileSync("php", ["tests/seed-staff.php", "editor-role"], {
                input: JSON.stringify({ brand, email: users[1].email, role }),
                encoding: "utf8",
            }),
            "1",
        );
    const writes = [];
    b.on("request", (r) => {
        if (["PUT", "POST", "PATCH"].includes(r.method()))
            writes.push(r.method());
    });
    role("Viewer");
    await cta(a).fill("Server after outage");
    await saved(a);
    await b.context().setOffline(false);
    await reopen();
    assert.ok(await cta(b).isDisabled());
    assert.equal(await button(b, "Recover local edits").count(), 0);
    assert.equal(await cta(b).inputValue(), "Server after outage");
    role("Editor");
    await reopen();
    await button(b, "Recover local edits").click();
    await b.getByText(/Compare with server draft/).click();
    await b
        .locator("details pre")
        .filter({ hasText: "Server after outage" })
        .waitFor();
    assert.equal(await cta(b).inputValue(), "Offline only");
    b.once("dialog", (dialog) => dialog.accept());
    await button(b, "Use server version").click();
    assert.deepEqual(writes, []);
    assert.equal(
        (await draft(a)).filter((n) => n.type_key === "hero").at(-1).content
            .buttons[0].label.en,
        "Server after outage",
    );
    await checkLive();
    console.log(
        "Offline copy hidden after demotion, restored editor compared and discarded, no automatic writes.",
    );
    console.log(
        "UX-A01 PASS concurrent button edits returned 412, recovered local copy, persisted winner and unchanged live link",
    );
}
