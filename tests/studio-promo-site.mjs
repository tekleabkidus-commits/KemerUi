// Promo codes as players meet them: the three codes that a person copies from
// the Studio, pasted once into a made-up betting website.
import assert from "node:assert/strict";
import {
    checkDeposit,
    checkKick,
    checkSite,
    checkPlayer,
    checkPopup,
    checkRedeem,
    checkSafety,
    checkWidget,
} from "./promo-checks.mjs";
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
    signIn,
    tab,
    watch,
} from "./studio-browser.mjs";

const api = "/api/v1/studio/brands/" + fixture.brand + "/";
const HOUR = 3600000;
await run("promo-site", async (passed, picture) => {
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await signIn(page, fixture.credentials.owner);
    const promo = () => read(page, api + "promo");
    await place(page, "Promo codes");
    // The codes for the website, as a person copies them.
    await tab(page, "Embed codes");
    const websites = [
        "http://localhost:8591",
        "http://localhost:8592",
        "http://localhost:8593",
        "http://localhost:8594",
        "http://localhost:8595",
        "http://localhost:8596",
        "http://localhost:8597",
        "http://localhost:8598",
    ];
    for (const website of websites) {
        await page.getByLabel("Website address").fill(website);
        await button(page, "Allow website").click();
        await button(page, "Remove " + website).waitFor();
    }
    const code = (name) => page.getByLabel(name + " code", { exact: true }).inputValue();
    const address = origin + "/embed/promo/" + fixture.brand;
    const script = await code("Website script");
    const kemer = {
        address,
        widget: await code("Widget"),
        popup: await code("Pop-up"),
        winners: await code("Winners"),
        site: script,
        // The first part alone, as websites have it from before the pop-up was in this script.
        redeem: script.split("/*\n * Promo pop-up.")[0] + "</script>",
    };
    await place(page, "Features");
    kemer.features = await code("Features");
    await place(page, "Promo codes");
    assert.match(
        kemer.widget,
        /^<iframe src="[^"]+\/widget" title="Promo code" width="100%" height="292"/,
    );
    for (const text of [kemer.popup, kemer.site, kemer.features, kemer.winners]) {
        assert.ok(text.includes(address) && !text.includes("__KEMER__"));
        // Some website editors break other letters.
        assert.match(text, /^[\x00-\x7f]*$/);
    }
    await picture(page, "embed");
    passed("three codes to paste once");

    const clear = async () => {
        for (const item of (await promo()).codes)
            assert.equal(
                (
                    await request(
                        page,
                        api + "promo/codes/" + item.id,
                        "DELETE",
                        undefined,
                        item.etag,
                    )
                ).status,
                200,
            );
    };
    const change = async (edit) => {
        const { document, etag } = await promo();
        edit(document);
        const result = await request(page, api + "promo", "PUT", { document }, etag);
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    const add = async (codes, design = "ticket") => {
        const result = await request(page, api + "promo/codes", "POST", {
            codes: codes.map(([text, from, to]) => ({
                code: text,
                starts_at: new Date(from).toISOString(),
                ends_at: new Date(to).toISOString(),
            })),
            amount: 100,
            design,
            rule: "r1",
            enabled: true,
        });
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    kemer.none = clear;
    kemer.follow = async (codes, design) => {
        await clear();
        // The checks count whole seconds, as the server keeps them.
        await add(
            codes.map(([text, from, to]) => [
                text,
                Math.floor(from / 1000) * 1000,
                Math.floor(to / 1000) * 1000,
            ]),
            design,
        );
    };
    kemer.live = async (text, { popup = "every_visit", url, answers } = {}) => {
        await change((doc) => {
            doc.holidays = [];
            doc.settings.popup = popup;
            if (url) doc.redeem.url = url;
            if (answers) doc.redeem.answers = answers;
        });
        await clear();
        await add([[text, Date.now() - 60000, Date.now() + HOUR]]);
    };
    /** One code more, beside what is there. */
    kemer.more = (text) => add([[text, Date.now() - 60000, Date.now() + HOUR]]);
    /** Settings of the pop-up and the widget, without another code. */
    kemer.rules = (next) => change((doc) => Object.assign(doc.settings, next));
    /** The brand's own short lines. */
    kemer.words = (next) => change((doc) => Object.assign(doc.words, next));
    kemer.code = async (text) => (await promo()).codes.find((one) => one.code === text);
    /** The button that takes everything off, and the one that brings it back. */
    kemer.halt = async (stop) =>
        assert.equal(
            (await request(page, api + "promo/stop", stop ? "POST" : "DELETE")).status,
            200,
        );
    /** Switch a live code off, as a person does, and say that it is finished. */
    kemer.stop = async (text) => {
        await page.reload();
        await place(page, "Promo codes");
        await page.getByLabel("Show " + text).click();
        await dialog(page)
            .getByText("Hide " + text + " from the site?")
            .waitFor();
        await picture(page, "stop");
        await button(dialog(page), "Yes, hide it").waitFor();
        await button(dialog(page), "No, show it as finished").click();
        await dialog(page).waitFor({ state: "detached" });
        const code = (await promo()).codes.find((one) => one.code === text);
        assert.deepEqual([code.enabled, code.used_up], [false, true]);
    };
    kemer.notice = (url) =>
        change((doc) => {
            doc.notices = doc.notices.slice(0, 1);
            doc.notices[0].url = url;
            doc.notices[0].enabled = !!url;
        });
    // Players of a made-up list: ID, code, amount, design, message, rule and end.
    kemer.personal = async (rows) => {
        const list = await read(page, api + "promo/personal");
        for (const item of list.rows)
            assert.equal(
                (await request(page, api + "promo/personal/codes/" + item.id, "DELETE")).status,
                200,
            );
        if (!rows.length) return;
        const result = await request(page, api + "promo/personal/codes", "POST", {
            file: "Players.xlsx",
            rows: rows.map(([player, text, amount, design, message, rule, end]) => ({
                player,
                code: text,
                amount,
                design,
                message: message || null,
                rule: rule || null,
                ends_at: end ? new Date(Math.floor(end / 1000) * 1000).toISOString() : null,
            })),
        });
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    // A code that is off for everybody, and that one player tries.
    kemer.test = async (text, player) => {
        const start = Date.now() + 30 * 24 * HOUR;
        const made = await request(page, api + "promo/codes", "POST", {
            codes: [
                {
                    code: text,
                    starts_at: new Date(start).toISOString(),
                    ends_at: new Date(start + HOUR).toISOString(),
                },
            ],
            amount: 10,
            design: "cash",
            enabled: false,
        });
        const item = api + "promo/tests/" + made.data.codes.find((one) => one.code === text).id;
        await request(page, api + "promo/testers", "PUT", { players: [player] });
        assert.equal((await request(page, item, "POST")).status, 200);
        return () => request(page, item, "DELETE");
    };
    const checks = { browser, kemer, passed, picture };
    // What is over or redeemed has checks of its own. The others begin without it.
    await kemer.rules({ finished_hours: 0, redeemed_hours: 0 });
    const { document } = await promo();
    const features = document.features.list.filter((one) => one.enabled !== false).length;
    await checkWidget({ ...checks, features, port: 8591 });
    await checkPopup({ ...checks, port: 8592 });
    await checkRedeem({ ...checks, port: 8593 });
    await checkPlayer({ ...checks, port: 8594 });
    await checkDeposit({ ...checks, port: 8595 });
    await checkSite({ ...checks, port: 8596 });
    await checkKick({ ...checks, port: 8597 });
    await checkSafety({ ...checks, port: 8598 });
});
