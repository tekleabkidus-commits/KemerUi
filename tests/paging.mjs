import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Use disposable data");
const actor = () => ({
    email: randomUUID() + "@example.org",
    password: randomUUID(),
});
const user = actor();
const brand = execFileSync("php", ["tests/seed-staff.php", "paging"], {
    input: JSON.stringify([user, actor()]),
    encoding: "utf8",
}).trim();
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(20000);
    const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
    const root = origin + "/admin/brands/" + brand + "/pages";
    const button = (name) =>
        p.getByRole("button", { name, exact: true }).first();
    const field = (name) => p.getByLabel(name, { exact: true });
    await p.goto(root);
    await field("Email address").fill(user.email);
    await field("Password").fill(user.password);
    await button("Sign in").press("Enter");
    await p.getByText("Page 1 of 2").waitFor();
    assert.equal(await p.locator("article").count(), 25);
    await button("Next page").press("Enter");
    await p.getByText("Page 2 of 2").waitFor();
    assert.equal(await p.locator("article").count(), 2);
    await button("Previous page").press("Enter");
    await p.getByText("Page 1 of 2").waitFor();
    await field("Search").fill("QA%_");
    await p.getByText("1 result", { exact: true }).waitFor();
    assert.equal(await p.locator("article").count(), 1);
    await button("Open").press("Enter");
    await button("Page settings").click();
    const english = field("Enable English"),
        amharic = field("Enable Amharic");
    assert.ok(await english.isDisabled());
    await amharic.check();
    await field("Locale").selectOption("am");
    await p.getByRole("textbox", { name: "Title · am" }).fill("መግቢያ");
    await english.uncheck();
    assert.ok(await amharic.isDisabled());
    await p.getByText("Draft · Saved", { exact: true }).waitFor();
    await p.reload();
    await p.getByText("Page 1 of 2").waitFor();
    await p.getByRole("combobox", { name: "Sort by" }).selectOption("name");
    await p
        .getByRole("combobox", { name: "Filter by language" })
        .selectOption("am");
    await p.getByText("1 result", { exact: true }).waitFor();
    await button("Open").press("Enter");
    await button("Page settings").click();
    assert.ok(!(await english.isChecked()));
    assert.ok(await amharic.isChecked());
    assert.equal(
        await p
            .getByRole("combobox", { name: "Default page language" })
            .inputValue(),
        "am",
    );
    await english.check();
    await field("Locale").selectOption("en");
    assert.equal(
        await p.getByRole("textbox", { name: "Title · en" }).inputValue(),
        "Stored English title",
    );
    await field("Locale").selectOption("am");
    assert.equal(
        await p.getByRole("textbox", { name: "Title · am" }).inputValue(),
        "መግቢያ",
    );
    assert.equal(
        await p
            .getByRole("combobox", { name: "Default page language" })
            .inputValue(),
        "am",
    );
    await p.getByText("Draft · Saved", { exact: true }).waitFor();
    console.log(
        "Studio pages 25 + 2, previous, next, literal wildcard search, sort, language filter, single Amharic language saved and reopened, default and both titles retained after re-enabling English.",
    );
    await p.goto(root.replace(/pages$/, "releases"));
    const pageNumber = (label) => p.getByText(label, { exact: true }).waitFor();
    await pageNumber("27 operations");
    await button("Next operations").press("Enter");
    await pageNumber("Operations page 2 of 2");
    await pageNumber("Page 1 of 2");
    assert.equal(await p.locator("article .tag").count(), 2);
    await button("Next page").press("Enter");
    await pageNumber("Page 2 of 2");
    await pageNumber("Operations page 2 of 2");
    assert.equal(await p.locator("article").count(), 4);
    await p
        .getByRole("combobox", { name: "Operation order", exact: true })
        .selectOption("oldest");
    await pageNumber("Operations page 1 of 2");
    await field("Find operations").fill("failed");
    await pageNumber("0 operations");
    await pageNumber("Page 2 of 2");
    assert.equal(await p.locator("article").count(), 2);
    await field("Find operations").fill("published");
    await pageNumber("27 operations");
    await pageNumber("Page 2 of 2");
    console.log(
        "Independent operations and release windows, order, no matches and restored filter across 27 real activations.",
    );
} finally {
    await browser.close();
}
