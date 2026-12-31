// Promo codes as players meet them: the three codes that a person copies from
// the Studio, pasted once into a made-up betting website.
import assert from "node:assert/strict";
import { checkPopup, checkRedeem, checkWidget } from "./promo-checks.mjs";
import {
    browser,
    button,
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
    const websites = ["http://localhost:8591", "http://localhost:8592", "http://localhost:8593"];
    for (const website of websites) {
        await page.getByLabel("Website address").fill(website);
        await button(page, "Allow website").click();
        await button(page, "Remove " + website).waitFor();
    }
    const code = (name) => page.getByLabel(name + " code", { exact: true }).inputValue();
    const address = origin + "/embed/promo/" + fixture.brand;
    const kemer = {
        address,
        widget: await code("Widget"),
        popup: await code("Pop-up"),
        redeem: await code("Redeem script"),
    };
    assert.match(
        kemer.widget,
        /^<iframe src="[^"]+\/widget" title="Promo code" width="100%" height="292"/,
    );
    for (const text of [kemer.popup, kemer.redeem]) {
        assert.ok(text.includes(JSON.stringify(address)) && !text.includes("__KEMER__"));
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
    const add = async (codes) => {
        const result = await request(page, api + "promo/codes", "POST", {
            codes: codes.map(([text, from, to]) => ({
                code: text,
                starts_at: new Date(from).toISOString(),
                ends_at: new Date(to).toISOString(),
            })),
            amount: 100,
            design: "ticket",
            rule: "r1",
        });
        assert.equal(result.status, 200, JSON.stringify(result.data));
    };
    kemer.none = clear;
    kemer.follow = async (codes) => {
        await clear();
        // The checks count whole seconds, as the server keeps them.
        await add(
            codes.map(([text, from, to]) => [
                text,
                Math.floor(from / 1000) * 1000,
                Math.floor(to / 1000) * 1000,
            ]),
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
    kemer.notice = (account) =>
        change((doc) => {
            doc.notice.account = account;
            doc.notice.enabled = !!account;
        });
    const checks = { browser, kemer, passed, picture };
    await checkWidget({ ...checks, port: 8591 });
    await checkPopup({ ...checks, port: 8592 });
    await checkRedeem({ ...checks, port: 8593 });
});
