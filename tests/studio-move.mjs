// The betting website moves to another domain. Everything was pasted and made
// for the old one; the new one has the same codes, and nothing is pasted again.
// Needs a cache that outlives one request, because the Studio warns from it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { betting } from "./promo-site.mjs";
import {
    browser,
    button,
    dialog,
    fixture,
    origin,
    place,
    read,
    request,
    run,
    setting,
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
const HOUR = 3600000;
// An address with https, as links have it. The two that open here are on this computer.
const named = "https://old.example";
const old = "http://localhost:8611";
const fresh = "http://localhost:8612";
const overlay = "#kemerPromoOverlay";
const example = (name) => JSON.parse(fs.readFileSync("contracts/examples/" + name + ".json"));

await run("move", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 1000 } }));
    await signIn(page, fixture.credentials.owner);
    const ask = async (...rest) => {
        const result = await request(page, ...rest);
        assert.ok(result.status < 300, rest[0] + " " + JSON.stringify(result));
        return result.data;
    };
    const allow = async (website) => {
        await page.getByLabel("Website address").fill(website);
        await button(page, "Allow website").click();
        await button(page, "Remove " + website).waitFor();
    };

    // Before the move: a page with a short link and a full one, a code for everyone,
    // one for a player, and the redemption page as a full address.
    await place(page, "Promo codes");
    await tab(page, "Embed codes");
    await allow(named);
    await allow(old);
    const code = (name) => page.getByLabel(name + " code", { exact: true }).inputValue();
    const [script, widget, winners] = [
        await code("Website script"),
        await code("Widget"),
        await code("Winners"),
    ];
    await place(page, "Features");
    const features = await code("Features");
    const games = example("modules/M03_icon_navigation");
    const links = { short: "/en/short", full: named + "/en/full" };
    games.actions = Object.entries(links).map(([id, url]) => ({
        id,
        type: "open_url",
        target: "new_tab",
        label: { en: id },
        payload: { url },
    }));
    games.content.items = Object.keys(links).map((id) => ({
        ...games.content.items[0],
        id: "item-" + id,
        label: { en: id },
        action: id,
    }));
    const document = example("page_shared_bindings");
    document.footer = { mode: "none" };
    document.nodes = [games];
    const made = await ask(api + "pages", "POST", { name: "Front page", document });
    await ask(
        api + "pages/" + made.id + "/publish",
        "POST",
        { version: made.version, unlinked: true },
        undefined,
        "first-publication",
    );
    const promo = await read(page, api + "promo");
    promo.document.holidays = [];
    promo.document.settings.popup = "every_visit";
    promo.document.redeem.url = named + "/en/casino/popup/promocodes";
    await ask(api + "promo", "PUT", { document: promo.document }, promo.etag);
    const time = (ms) => new Date(Math.floor((Date.now() + ms) / 1000) * 1000).toISOString();
    await ask(api + "promo/codes", "POST", {
        codes: [{ code: "FOR-ALL", starts_at: time(-60000), ends_at: time(HOUR) }],
        amount: 100,
        design: "ticket",
        rule: "r1",
        enabled: true,
    });
    await ask(api + "promo/personal/codes", "POST", {
        file: "Players.xlsx",
        rows: [
            {
                player: "20000001",
                code: "OWN-MOVE",
                amount: 500,
                design: "vip",
                message: null,
                rule: null,
                ends_at: null,
            },
        ],
    });

    // The same website on two domains, with the same codes on both.
    const options = {
        script,
        widget:
            widget +
            features +
            winners +
            `<script async src="${origin}/embed/v1/loader.js?page=${made.id}"></script>` +
            `<iframe id="plain" src="${origin}/embed/pages/${made.id}" style="width:100%;height:300px;border:0"></iframe>`,
        form: {
            answers: { "OWN-MOVE": ["You won {0} free spins in the slot game {1}", true] },
        },
    };
    const servers = [await betting(8611, options), await betting(8612, options)];
    const wrong = [];
    const visit = async (site, { width = 390, player } = {}, steps) => {
        const context = await browser.newContext({
            viewport: { width, height: 900 },
            hasTouch: width < 700,
        });
        const tab = await context.newPage();
        tab.setDefaultTimeout(20000);
        tab.on("pageerror", (error) => wrong.push(site + ": " + error.message));
        if (player)
            await context.addInitScript(
                (id) => sessionStorage.setItem("player", JSON.stringify({ id })),
                player,
            );
        try {
            await tab.goto(site + "/en/home");
            await tab.waitForTimeout(1200);
            await steps(tab);
        } catch (error) {
            await picture(tab, "visitor-failure");
            throw error;
        }
        await context.close();
    };
    const pages = (tab) => [
        tab.frameLocator("#block iframe[src*='/embed/pages/']:not(#plain)"),
        tab.frameLocator("#plain"),
    ];
    const href = (frame, name) =>
        frame.getByRole("link", { name, exact: true }).first().getAttribute("href");
    const everywhere = [
        { width: 390 },
        { width: 1280 },
        { width: 390, player: "20000001" },
        { width: 1280, player: "20000001" },
    ];
    /** Everything works here: the page in both ways, its links, the widget and the pop-up. */
    const works = async (site, full, own = true) => {
        for (const who of everywhere)
            await visit(site, who, async (tab) => {
                for (const frame of pages(tab)) {
                    assert.equal(await href(frame, "short"), site + "/en/short");
                    assert.equal(await href(frame, "full"), full);
                }
                const codes = who.player && own ? ["OWN-MOVE", "FOR-ALL"] : ["FOR-ALL"];
                const shown = async (frame, texts = codes) => {
                    await frame
                        .getByText(texts.at(-1), { exact: true })
                        .first()
                        .waitFor({ state: "attached" });
                    assert.deepEqual(
                        await frame.locator(".gco, .code, .wcode").allInnerTexts(),
                        texts,
                    );
                };
                // The widget keeps a redeemed code for its player, behind the others. The pop-up doesn't.
                const had = who.player && !own ? ["OWN-MOVE"] : [];
                await shown(tab.frameLocator("iframe[title='Promo code']"), [...codes, ...had]);
                const feature = tab.frameLocator("iframe[title='Features']");
                const opens = await feature.locator("a[href]").first().getAttribute("href");
                assert.ok(opens.startsWith(site + "/en/"), opens);
                // The list of the winners is the website's own, and its frame is not refused.
                await tab
                    .frameLocator("iframe[title='Daily and monthly winners']")
                    .locator(".w")
                    .waitFor({ state: "attached" });
                await tab.click("#game");
                await shown(tab.frameLocator(overlay + " iframe"));
                await tab.keyboard.press("Escape");
                const short = pages(tab)[1]
                    .getByRole("link", { name: "short", exact: true })
                    .first();
                // On a busy machine the first press can land while the page still moves.
                await short.click();
                await tab.waitForURL(site + "/en/short", { timeout: 8000 }).catch(async () => {
                    await short.click();
                    await tab.waitForURL(site + "/en/short");
                });
            });
    };
    /** Nothing is shown, and the website itself goes on as if we were not there. */
    const quiet = (site) =>
        visit(site, {}, async (tab) => {
            await tab.click("#game");
            await tab.waitForTimeout(2500);
            assert.equal(await tab.locator(overlay).count(), 0);
            assert.equal(await tab.evaluate(() => window.plays), 1);
            for (const frame of tab.frames().slice(1))
                assert.ok(
                    !/FOR-ALL|short/.test(await frame.locator("body").innerText()),
                    frame.url(),
                );
        });
    await works(old, links.full);
    passed("before the move: pages, links, widget and pop-up on the old domain");

    await quiet(fresh);
    await page.reload();
    const warning = page.getByRole("region", { name: "Website warnings" });
    await warning.getByRole("heading", { name: fresh + " is not allowed yet" }).waitFor();
    assert.equal(await warning.locator("article").count(), 1);
    await picture(page, "warning");
    await page.setViewportSize({ width: 390, height: 800 });
    await picture(page, "warning-phone");
    assert.equal(
        await page.evaluate(() => window.document.documentElement.scrollWidth > innerWidth),
        false,
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    passed("a domain that is not in the list shows nothing, and the Studio says so");

    await button(warning, "Allow " + fresh).click();
    await warning.waitFor({ state: "detached" });
    await works(fresh, links.full);
    await works(old, links.full);
    passed("one press, and everything works on the new domain and still on the old one");

    // The links that still open the old one.
    await place(page, "Settings");
    await setting(page, /^Websites/);
    await button(page, "Make " + fresh + " the main website").click();
    await button(page, "Make " + named + " the main website").waitFor();
    assert.equal((await read(page, api + "workspace")).origins[0], fresh);
    await page.getByRole("heading", { name: "Links that stay on one domain" }).waitFor();
    await page.getByRole("cell", { name: "/en/full", exact: true }).waitFor();
    await page.getByRole("cell", { name: "/en/casino/popup/promocodes", exact: true }).waitFor();
    await picture(page, "full-links");
    await page.setViewportSize({ width: 390, height: 800 });
    await picture(page, "full-links-phone");
    assert.equal(
        await page.evaluate(() => window.document.documentElement.scrollWidth > innerWidth),
        false,
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    await button(page, "Make 2 links short").click();
    await dialog(page).getByText("Live at once: Front page, Promo codes.").waitFor();
    await button(dialog(page), "Make them short").click();
    await page.getByText("2 links made short.").waitFor();
    assert.equal(
        (await read(page, api + "promo")).document.redeem.url,
        "/en/casino/popup/promocodes",
    );
    assert.deepEqual((await read(page, api + "full-links")).items, []);
    for (const site of [fresh, old]) await works(site, site + "/en/full");
    passed("full links become short in one go, and open on the domain of the player");

    // A player redeems on the new domain. The old one knows it too.
    await visit(fresh, { player: "20000001" }, async (tab) => {
        await tab.click("#game");
        const box = tab.frameLocator(overlay + " iframe");
        await box.locator(".gbt[data-redeem]").waitFor();
        await tab.waitForTimeout(700);
        await box.locator(".gbt[data-redeem]").click();
        await tab.waitForFunction(() => window.sent.length === 1);
        assert.deepEqual(await tab.evaluate(() => window.sent), ["OWN-MOVE"]);
        await box.getByText("እንኳን ደስ አለዎት!").waitFor();
        assert.equal(await tab.evaluate(() => location.origin), fresh);
    });
    await works(old, old + "/en/full", false);
    passed("a code that was redeemed on one domain is redeemed on the other");

    // The old domain is given up.
    for (const site of [old, named]) {
        await button(page, "Remove " + site).click();
        await button(page, "Remove " + site).waitFor({ state: "detached" });
    }
    await quiet(old);
    await works(fresh, fresh + "/en/full", false);
    await page.reload();
    await button(warning, old + " is not mine").click();
    await warning.waitFor({ state: "detached" });
    await quiet(old);
    await page.reload();
    await button(page, "Remove " + fresh).waitFor();
    assert.equal(await warning.count(), 0);
    passed("without the old domain in the list, only the new one works");

    assert.deepEqual(wrong, []);
    for (const server of servers) server.close();
});
