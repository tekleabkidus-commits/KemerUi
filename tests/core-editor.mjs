import { inspectorTab } from "./studio-interactions.mjs";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use a disposable database");
const users = Array.from({ length: 2 }, () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
}));
const { id, brand } = JSON.parse(
    execFileSync("php", ["tests/seed-staff.php", "core"], {
        input: JSON.stringify(users),
        encoding: "utf8",
    }),
);
const origin = "http://127.0.0.1:8000";
const base = "/api/v1/studio/brands/" + brand + "/pages";
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const button = (p, name) =>
    p.getByRole("button", { name, exact: true }).first();
async function login(actor) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(origin + "/admin");
    await p.getByLabel("Email address").fill(actor.email);
    await p.getByLabel("Password", { exact: true }).fill(actor.password);
    await button(p, "Sign in").press("Enter");
    await button(p, "Open").press("Enter");
    await p.locator(".canvas .rich_text").first().waitFor();
    return p;
}
const saved = (p) => p.getByText("Draft · Saved", { exact: true }).waitFor();
const read = async (p, path) =>
    p.evaluate(async (url) => {
        const r = await fetch(url, { headers: { Accept: "application/json" } });
        if (!r.ok) throw Error("Read " + r.status);
        return r.json();
    }, path);
const draft = async (p) =>
    (await read(p, base + "/" + id + "/draft")).document.nodes;
try {
    const p = await login(users[0]);
    const inspect = p.locator(".inspector");
    const variant = inspect.getByRole("combobox", {
        name: "Variant",
        exact: true,
    });
    const rich = p.locator(".canvas .rich_text");
    await rich.locator("h2").click();
    const body = inspect.locator(".rich-body");
    const field = body.locator("textarea").first();
    const before = await field.inputValue();
    for (const format of ["text/plain", "text/html"]) {
        const result = await field.evaluate((el, type) => {
            const clip = new DataTransfer();
            clip.setData("text/plain", "<iframe>unsupported</iframe>");
            if (type === "text/html")
                clip.setData(type, "<iframe>unsupported</iframe>");
            return el.dispatchEvent(
                new ClipboardEvent("paste", {
                    clipboardData: clip,
                    bubbles: true,
                    cancelable: true,
                }),
            );
        }, format);
        assert.equal(result, false);
        await body.getByText(/Formatted paste rejected/).waitFor();
        assert.equal(await field.inputValue(), before);
    }
    await field.fill("Travel light. ");
    await button(body, "Italic").click();
    await inspectorTab(p, "Design");
    await variant.selectOption("split");
    await inspectorTab(p, "More");
    await inspect.getByText("Accessibility", { exact: true }).click();
    const level = inspect.getByLabel("Heading level");
    const outline = () =>
        rich
            .getByRole("heading")
            .evaluateAll((nodes) => nodes.map((n) => n.tagName));
    assert.deepEqual(await outline(), ["H2", "H3"]);
    await level.fill("3");
    assert.deepEqual(await outline(), ["H3", "H4"]);
    await level.fill("6");
    assert.deepEqual(await outline(), ["H6"]);
    assert.equal(
        await rich.locator(".prose p > strong").last().innerText(),
        "Packing",
    );
    await level.fill("3");
    await saved(p);
    const payment = p.locator(".canvas .payment_actions");
    await payment.getByRole("heading").click();
    await inspectorTab(p, "Design");
    await variant.selectOption("stacked");
    await inspectorTab(p, "Content");
    await inspect
        .getByRole("combobox", { name: /^Action \*/ })
        .first()
        .selectOption("alternative");
    await saved(p);
    const [pay, text] = await draft(p);
    assert.equal(pay.variant, "stacked");
    assert.deepEqual(
        pay.content.actions_list.map((item) => item.action),
        ["alternative", "withdraw"],
    );
    assert.equal(text.variant, "split");
    assert.equal(text.accessibility.heading_level, 3);
    const [run, link] = text.content.body.en.children[0].children;
    assert.deepEqual(run, {
        type: "text",
        text: "Travel light. ",
        marks: ["strong", "emphasis"],
    });
    assert.equal(link.action_id, text.actions[0].id);
    await p.reload();
    await button(p, "Open").click();
    await rich.locator("em strong").waitFor();
    assert.equal(
        await rich.locator("em strong").textContent(),
        "Travel light. ",
    );
    assert.equal(await rich.locator("a").innerText(), "Learn");
    assert.deepEqual(await outline(), ["H3", "H4"]);
    assert.deepEqual(
        await payment.locator("a").evaluateAll((a) => a.map((el) => el.href)),
        ["https://demo.example/alternative", "https://demo.example/withdraw"],
    );
    console.log(
        "AT-M07-01 PASS changed first action in Studio, retained independent withdrawal route after reload.",
    );
    console.log(
        "AT-M10-01 PASS rejected formatted and plain markup, saved plain edits without losing marks or links.",
    );
    console.log(
        "AT-M10-03 PASS H2/H3, H3/H4, H6 without skipped levels, persisted H3/H4 across reload.",
    );
} finally {
    await browser.close();
}
