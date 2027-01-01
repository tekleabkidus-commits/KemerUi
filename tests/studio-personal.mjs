// Personal codes: an Excel file in the Studio, checked and saved, and what one player sees.
import assert from "node:assert/strict";
import {
    browser,
    button,
    dialog,
    fixture,
    origin,
    place,
    read,
    run,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";

/** A small Excel file: a zip that holds its parts as they are. */
function sheet(rows) {
    const cell = (value, column, row) => {
        const at = String.fromCharCode(65 + column) + (row + 1);
        return typeof value === "number"
            ? `<c r="${at}"><v>${value}</v></c>`
            : `<c r="${at}" t="inlineStr"><is><t>${value}</t></is></c>`;
    };
    const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const parts = {
        "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Codes" sheetId="1" r:id="rId1"/></sheets></workbook>`,
        "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
        "xl/worksheets/sheet1.xml": `<worksheet xmlns="${main}"><sheetData>${rows.map((row, y) => `<row r="${y + 1}">${row.map((value, x) => cell(value, x, y)).join("")}</row>`).join("")}</sheetData></worksheet>`,
    };
    const local = [];
    const central = [];
    let at = 0;
    for (const [name, text] of Object.entries(parts)) {
        const [label, data] = [Buffer.from(name), Buffer.from(text)];
        const head = Buffer.alloc(30);
        head.writeUInt32LE(0x04034b50, 0);
        head.writeUInt32LE(data.length, 18);
        head.writeUInt32LE(data.length, 22);
        head.writeUInt16LE(label.length, 26);
        const entry = Buffer.alloc(46);
        entry.writeUInt32LE(0x02014b50, 0);
        entry.writeUInt32LE(data.length, 20);
        entry.writeUInt32LE(data.length, 24);
        entry.writeUInt16LE(label.length, 28);
        entry.writeUInt32LE(at, 42);
        local.push(head, label, data);
        central.push(entry, label);
        at += 30 + label.length + data.length;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(3, 8);
    end.writeUInt16LE(3, 10);
    end.writeUInt32LE(Buffer.concat(central).length, 12);
    end.writeUInt32LE(at, 16);
    return Buffer.concat([...local, ...central, end]);
}

await run("personal", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const list = () => read(page, api + "promo/personal");
    await place(page, "Personal codes");
    await page.getByText("No players yet").waitFor();
    await picture(page, "empty");

    // The sample that people download is a file that works.
    const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("link", { name: "Download sample Excel" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "Personal codes sample.xlsx");
    const upload = (file) => page.getByLabel("Excel file").setInputFiles(file);
    await upload(
        await download.path().then(async (path) => {
            const { readFileSync } = await import("node:fs");
            return {
                name: "Players.xlsx",
                mimeType: "application/octet-stream",
                buffer: readFileSync(path),
            };
        }),
    );
    await page.getByRole("heading", { name: "Check before saving" }).waitFor();
    await page.getByText("Nothing is saved yet.").waitFor();
    assert.equal((await list()).rows.length, 0);
    await picture(page, "check");
    await page.getByRole("button", { name: /^Save \d+ codes$/ }).click();
    await page.getByText("Last file: Players.xlsx").waitFor();
    const first = await list();
    assert.ok(first.rows.length >= 5);
    passed("the sample file downloads, is checked, and is saved only after a press");

    // A file with mistakes: only the good rows are saved.
    const columns = [
        "Player ID",
        "Promo code",
        "Amount",
        "Design",
        "Start",
        "End",
        "Message",
        "Rule",
    ];
    const file = (rows, name = "Second.xlsx") => ({
        name,
        mimeType: "application/octet-stream",
        buffer: sheet(rows),
    });
    await upload(
        file([
            columns,
            ["20000001", "DEMOVIP1", 5000, "VIP"],
            ["20000001", "DEMOGEM1", 1000, "Loyal"],
            ["20000002", "demovip1", 400, "Normal"],
            ["", "DEMOGIFT5", 300, ""],
            [20000003, "DEMOGIFT6", 300, "Gold"],
        ]),
    );
    await page.getByText("2 of 5 rows are ready.").waitFor();
    await page.getByText("Same code as row 2. Every code must be different").waitFor();
    await page.getByText("Player ID is empty").waitFor();
    await page.getByText("Another code for the player in row 2. Both show as slides").waitFor();
    await picture(page, "mistakes");
    await button(page, "Save the 2 good rows").click();
    await page.getByText("Last file: Second.xlsx").waitFor();
    assert.deepEqual(
        (await list()).rows
            .slice(0, 2)
            .map((row) => [row.player, row.code, row.design, row.status]),
        [
            ["20000001", "DEMOVIP1", "vip", "wait"],
            ["20000001", "DEMOGEM1", "gem", "wait"],
        ],
    );
    assert.equal((await list()).rows.length, first.rows.length + 2, "old codes stay");
    await upload(
        file([
            ["Name", "Code"],
            ["x", "y"],
        ]),
    );
    await page.getByText("The file has no Player ID column").waitFor();
    await upload({ name: "old.xls", mimeType: "x/x", buffer: Buffer.from("x") });
    await page.getByText("Please choose an Excel file that ends in .xlsx").waitFor();
    passed("mistakes are marked row by row, and only good rows are saved");

    const days = page.getByLabel("It disappears after this many days");
    assert.equal(await days.inputValue(), "7");
    await days.fill("5");
    await button(page, "Save 5 days").click();
    await button(page, "Save 5 days").waitFor({ state: "detached" });
    assert.equal((await list()).days, 5);
    await page.getByRole("searchbox", { name: "Find a player or code" }).fill("demogem1");
    await page.waitForFunction(() => document.querySelectorAll(".k-players tbody tr").length === 1);
    await picture(page, "list");
    await page.getByRole("searchbox", { name: "Find a player or code" }).fill("");
    await page.waitForFunction(() => document.querySelectorAll(".k-players tbody tr").length > 5);
    passed("the days can be changed, and a player or a code can be found");

    // The three designs, with words of one's own.
    await tab(page, "Designs");
    for (const name of ["VIP black card", "Ruby gift", "Loyal diamond"]) {
        await page.getByRole("button", { name: new RegExp("^" + name) }).click();
        await picture(page, "design-" + name.split(" ")[0].toLowerCase());
    }
    const phone = page.getByRole("group", { name: "Pop-up on a phone" });
    await phone.locator("[data-redeem]").click();
    await phone.locator(".res.ok").waitFor();
    for (const state of ["Needs a deposit", "Not accepted", "Ended", "Two codes"]) {
        await tab(page, state);
        await picture(page, "state-" + state.split(" ")[0].replace("’", "").toLowerCase());
    }
    await phone.locator("[data-go='1']").click();
    await page.waitForTimeout(700);
    await phone.locator(".code").waitFor();
    await tab(page, "Bonus waiting");
    await page.getByLabel("Title", { exact: true }).fill("አዲስ ርዕስ");
    await phone.getByText("አዲስ ርዕስ").waitFor();
    await page.getByLabel("Moving background").selectOption({ label: "Money rain" });
    await phone.locator(".fx .note").first().waitFor({ state: "attached" });
    await page.getByLabel("Background color").fill("#102030");
    assert.equal(
        await phone
            .locator(".g-gem")
            .evaluate((element) => getComputedStyle(element).backgroundColor),
        "rgb(16, 32, 48)",
    );
    await picture(page, "changed-look");
    await button(page, "Save the changes").click();
    await button(page, "Save the changes").waitFor({ state: "detached" });
    const { gem } = (await list()).words;
    assert.deepEqual(
        [gem.title, gem.background, gem.backdrop],
        ["አዲስ ርዕስ", "#102030", "money"],
    );
    passed("three designs show every state, and their words, colors and movement can be changed");

    // What one player sees, on a made-up website. No real code is touched.
    await tab(page, "Excel upload");
    await page
        .locator(".k-players tr")
        .filter({ hasText: "DEMOVIP1" })
        .getByRole("button", { name: "See it as this player" })
        .click();
    const site = page.getByRole("group", { name: "The website as this player sees it" });
    await site.getByText("ID 20000001").waitFor();
    await page.getByText(/2 personal bonuses are waiting/).waitFor();
    await picture(page, "player");
    await site.locator(".gpop [data-redeem]").first().click();
    await site.locator(".gpop .res.ok").waitFor();
    await picture(page, "player-redeemed");
    await button(page, "Visit the site again").click();
    await page.getByText(/^A personal bonus is waiting/).waitFor();
    // A deposit first: the pop-up says how much, and opens again at the next visit.
    await tab(page, "Deposit first");
    await site.locator(".gpop [data-redeem]").first().click();
    await site.locator(".gpop .res.deposit").getByText("500 ብር").waitFor();
    await picture(page, "player-deposit");
    await button(page, "Visit the site again").click();
    await site.locator(".gpop .res.deposit").waitFor();
    // What the site doesn't accept stays in the widget, and the pop-up leaves it out.
    await tab(page, "Not accepted");
    await site.locator(".gpop [data-redeem]").first().click();
    await site.locator(".gpop .res.fail").waitFor();
    await button(page, "Visit the site again").click();
    await page.getByText(/^Your site did not accept this code/).waitFor();
    assert.equal(await site.locator(".gpop").count(), 0);
    if (await site.locator("[data-act=close]").count())
        await site.locator("[data-act=close]").click();
    await site.getByText("DEMOGEM1").waitFor();
    await site.getByRole("button", { name: "PromoCode" }).click();
    await site.getByLabel("Promo code", { exact: true }).fill("demogem1");
    await site.getByRole("button", { name: "Activate" }).click();
    await page.getByText("Our script saw it. DEMOGEM1 is gone").waitFor();
    await page.locator(".k-btn").getByText("Log out", { exact: true }).click();
    await page.getByText(/^Not logged in/).waitFor();
    await tab(page, "Computer");
    await page.locator(".k-btn").getByText("Log in", { exact: true }).click();
    await page.getByLabel("Player ID").selectOption("10000099");
    await page.getByText("This ID is not in your Excel list").waitFor();
    assert.ok(
        (await list()).rows.every((row) => row.status !== "ok"),
        "a sample redeemed a code",
    );
    passed("a made-up website shows what one player sees, and touches no real code");

    await tab(page, "Excel upload");
    await button(page, "Remove DEMOGEM1").click();
    await button(dialog(page), "Remove code").click();
    await page
        .locator(".k-players tr")
        .filter({ hasText: "DEMOGEM1" })
        .waitFor({ state: "detached" });
    const master = page.getByRole("switch", { name: /Personal codes are/ });
    await master.click();
    await page.getByText("Personal codes are off", { exact: true }).waitFor();
    assert.equal((await list()).enabled, false);
    await master.click();
    await page.getByText("Personal codes are on", { exact: true }).first().waitFor();
    passed("a code can be removed, and one switch turns all of them off");

    const other = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const guest = watch(await other.newPage());
    await signIn(guest, fixture.credentials.viewer);
    await place(guest, "Personal codes");
    await guest.getByText("Only people who may publish see the players").waitFor();
    assert.equal(await guest.locator(".k-players").count(), 0);
    assert.equal(await button(guest, "Choose Excel file").isDisabled(), true);
    await other.close();
    passed("people who may not publish see no player and no code");

    // Nothing is wider than its place, on a computer and on a phone.
    await page.goto(origin + "/admin/brands/" + fixture.brand + "/personal");
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 800 });
        for (const name of ["Excel upload", "Designs", "What the player sees"]) {
            await tab(page, name);
            await page.waitForTimeout(400);
            const wide = await page.evaluate(() =>
                [...document.querySelectorAll(".k-promo *")]
                    .filter(
                        (one) =>
                            !one.parentElement.closest(".k-drawing, svg, [role=tablist]") &&
                            one.getBoundingClientRect().right > innerWidth + 1,
                    )
                    .slice(0, 5)
                    .map((one) => one.outerHTML.slice(0, 120)),
            );
            assert.deepEqual(wide, [], name + " is too wide at " + width);
            await picture(page, name.split(" ")[0].toLowerCase() + "-" + width);
        }
    }
    passed("every part of the place fits a phone and a computer");
});
