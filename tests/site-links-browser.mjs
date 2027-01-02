// Short links on two websites of one brand: by script and as a plain frame, on a
// phone and on a computer, in pages, in the widget and in an announcement.
// Needs only the build. ENGINES names the browsers, such as chromium,webkit.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as playwright from "playwright";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const defaults = read("contracts/promo_defaults.json");
const first = "https://first.invalid",
    second = "https://second.invalid",
    other = "https://other.invalid",
    cms = "https://cms.invalid";
const websites = [first, second];
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });

const section = (name, url, more = {}) => {
    const n = read(`contracts/examples/modules/${name}.json`);
    for (const action of n.actions) action.payload = { url };
    return { ...n, id: n.id + "_" + more.id, content: { ...n.content, ...more.content } };
};
const label = (en) => ({ label: { en } });
const games = (id, url, text) => {
    const n = section("M03_icon_navigation", url, { id });
    n.content.items = [{ ...n.content.items[0], id, ...label(text) }];
    return n;
};
const nodes = [
    games("short", "/en/promotions", "Short"),
    games("full", other + "/en/promotions", "Full"),
    section("M19_app_download", "/en/app", { id: "app", content: { show_qr: true } }),
    { id: "widget", kind: "promo_widget", brand: "brand" },
    section("M06_game_showcase", "/en/play/game", { id: "showcase" }),
];
const page = (way) => ({
    public_id: "page",
    release: "release_1",
    origins: way === "p" ? [] : [cms, ...websites],
    websites,
    settings: { theme: { colors: { background: "#f7f9fe", text: "#17243c" } } },
    document: { default_locale: "en", locales: ["en"], nodes, settings: {} },
});
const promo = (frame) => {
    const now = new Date();
    const live = {
        kind: "live",
        id: "11111111-1111-4111-8111-111111111111",
        code: "DEMO4821",
        amount: 100,
        rule: null,
        ends_at: new Date(+now + 3600000).toISOString(),
        design: defaults.designs[0],
    };
    return {
        now: now.toISOString(),
        changes_at: null,
        views: frame === "widget" ? [live] : [],
        idle: live,
        empty: live,
        own: false,
        mark: "1",
        words: null,
        show_end: true,
        redeem: { mode: "copy", url: "/en/promocodes?code={code}", open: "same" },
        infos:
            frame === "notice"
                ? [
                      {
                          name: "news",
                          kind: "notice",
                          image: null,
                          design: null,
                          background: "light",
                          popup: "every_visit",
                          note: [
                              {
                                  runs: [
                                      { t: "short", a: "/en/news" },
                                      { t: " and " },
                                      { t: "full", a: other + "/en/news" },
                                      { t: " and " },
                                      { t: "never", a: "//evil.invalid" },
                                  ],
                              },
                          ],
                          button: { text: "Open", url: "/en/button" },
                      },
                  ]
                : [],
        waits: false,
        websites,
        frame,
        base: "/embed/promo/brand",
    };
};
const html = (entry, root, data) => {
    const file = manifest[entry];
    const css = [file, ...(file.imports || []).map((i) => manifest[i])].flatMap((v) => v.css || []);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css
        .map((name) => `<link rel="stylesheet" href="/build/${name}">`)
        .join("")}</head><body style="margin:0"><div id="${root}"></div><script type="application/json" id="data">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${file.file}"></script></body></html>`;
};
const frame = (path) =>
    `<iframe src="${cms}${path}" style="display:block;width:100%;height:1600px;border:0"></iframe>`;
/** The ways in which a website shows something of Kemer UI. */
const ways = {
    script: `<script async src="${cms}/embed/v1/loader.js?page=page"></script>`,
    plain: frame("/embed/pages/page"),
    notice: frame("/embed/promo/brand/notice/news"),
};

/** On a busy machine a press can land while the page still moves. Then it is made once more. */
async function pressed(press, answer) {
    try {
        return (await Promise.all([answer(8000), press()]))[0];
    } catch {
        console.log("    pressed a second time");
        return (await Promise.all([answer(15000), press()]))[0];
    }
}

for (const engine of (process.env.ENGINES || "chromium").split(",")) {
    const executablePath = engine === "chromium" ? process.env.CHROMIUM : undefined;
    const browser = await playwright[engine].launch({ executablePath });
    try {
        const visit = async ({ site, way, width = 390, quiet = false, path = "/en/home" }) => {
            const context = await browser.newContext({
                viewport: { width, height: 900 },
                hasTouch: width < 700,
                reducedMotion: "reduce",
            });
            const errors = [];
            await context.route("**/*", (route) => {
                const url = new URL(route.request().url());
                if (url.origin !== cms)
                    return route.fulfill({
                        contentType: "text/html",
                        headers: quiet ? { "referrer-policy": "no-referrer" } : {},
                        body: `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">${url.pathname === "/en/home" ? ways[way] : "<h1>Here</h1>"}`,
                    });
                // Our own pages never say where they are.
                const ours = (body) =>
                    route.fulfill({
                        contentType: "text/html",
                        headers: { "referrer-policy": "no-referrer" },
                        body,
                    });
                const [, kind] = url.pathname.match(/^\/(embed\/pages|p)\/page$/) || [];
                if (kind) return ours(html("resources/js/public.tsx", "root", page(kind)));
                const [, part] = url.pathname.match(/^\/embed\/promo\/brand\/(widget|notice)/) || [];
                if (part) return ours(html("resources/js/promo/frame.ts", "promo", promo(part)));
                if (url.pathname === "/embed/promo/brand/view")
                    return route.fulfill({ json: promo("widget") });
                const file = "public" + url.pathname;
                return fs.existsSync(file) && fs.statSync(file).isFile()
                    ? route.fulfill({ path: file, headers: { "access-control-allow-origin": "*" } })
                    : route.fulfill({ status: 404, body: "" });
            });
            const tab = await context.newPage();
            tab.setDefaultTimeout(15000);
            tab.on("pageerror", (error) => errors.push(error.message));
            await tab.goto(site + path);
            // A press can miss its link while pictures and the height of the frame still arrive.
            await tab.waitForLoadState("networkidle");
            return {
                context,
                tab,
                close: async () => {
                    assert.deepEqual(errors, []);
                    await context.close();
                },
            };
        };
        const inside = (tab, way) => (way === "stand" ? tab : tab.frameLocator("iframe").first());
        const presses = async (name, options, link, expected) => {
            const { context, tab, close } = await visit(options);
            try {
                const target = link(inside(tab, options.way));
                await target.waitFor();
                await pressed(() => target.click(), (timeout) => tab.waitForURL(expected, { timeout }));
                assert.equal(context.pages().length, 1, name + ": it stays in the same tab");
            } catch (error) {
                throw Error(`${engine}, ${name}: ${await link(inside(tab, options.way)).getAttribute("href").catch(() => "")} ${error.message}`);
            }
            await close();
        };
        const game = (at) => at.getByRole("link", { name: /Short/ }).first();
        const redeem = (at) =>
            at.frameLocator('iframe[title="Promo code"]').locator("a[data-redeem]").first();

        for (const width of [390, 1280])
            for (const site of websites)
                for (const way of ["script", "plain"]) {
                    const options = { site, way, width };
                    const name = `${way} on ${site} at ${width}`;
                    await presses(name, options, game, site + "/en/promotions");
                    await presses(name + ", widget", options, redeem, site + "/en/promocodes?code=DEMO4821");
                }
        console.log("ok", engine, "a short link opens on the website that shows the page, in the same tab");

        for (const site of websites) {
            const options = { site, way: "notice" };
            await presses("button", options, (at) => at.locator(".anb a"), site + "/en/button");
            await presses("note", options, (at) => at.getByRole("link", { name: "short" }), site + "/en/news");
        }
        {
            const { tab, close } = await visit({ site: second, way: "notice" });
            const at = inside(tab, "notice");
            await at.locator(".anb a").waitFor();
            const full = at.getByRole("link", { name: "full" });
            assert.equal(await full.getAttribute("href"), other + "/en/news");
            assert.equal(await full.getAttribute("target"), "_blank");
            assert.equal(await at.locator("a").count(), 3, "an unsafe link stays words");
            await close();
        }
        console.log("ok", engine, "the button and the words of an announcement do the same");

        // Full links are as they were: another tab, exactly this address.
        {
            const { context, tab, close } = await visit({ site: second, way: "script", width: 1280 });
            const at = inside(tab, "script");
            const full = at.getByRole("link", { name: /Full/ }).first();
            await full.waitFor();
            assert.equal(await full.getAttribute("href"), other + "/en/promotions");
            // The page gets its last height with the QR code.
            await at.locator('canvas[aria-label="QR"]').waitFor();
            // Games have links in two kinds of sections.
            const showcase = at.getByRole("link", { name: "Example title", exact: true }).first();
            assert.equal(await showcase.getAttribute("href"), second + "/en/play/game");
            const opened = await pressed(
                () => full.click(),
                (timeout) => context.waitForEvent("page", { timeout }),
            );
            await opened.waitForURL(other + "/en/promotions");
            assert.equal(tab.url(), second + "/en/home");
            if (output) await tab.screenshot({ path: `${output}/site-links-${engine}.png` });
            await close();
        }
        console.log("ok", engine, "a full link still opens its own address in a new tab");

        // A website that hides its address. The script says it by itself. A plain
        // frame knows it from the browser, or goes to the main website.
        for (const way of ["script", "plain"]) {
            const { tab, close } = await visit({ site: second, way, quiet: true });
            const link = game(inside(tab, way));
            await link.waitFor();
            const knows = way === "script" || (await tab.evaluate(() => "ancestorOrigins" in location));
            const href = await link.getAttribute("href");
            console.log("   ", engine, way, "without a referrer:", href);
            assert.ok([first, second].some((site) => href === site + "/en/promotions"));
            if (way === "script") assert.equal(href, second + "/en/promotions");
            else if (!knows) assert.equal(href, first + "/en/promotions");
            await close();
        }
        // A website that isn't allowed gets no links to itself, and the direct
        // link of a page has no website around it: both lead to the main one.
        for (const options of [
            { site: other, way: "plain" },
            { site: other, way: "script" },
            { site: cms, way: "stand", path: "/p/page" },
            { site: cms, way: "stand", path: "/p/page?parent=" + encodeURIComponent(other) },
        ]) {
            const { tab, close } = await visit(options);
            const link = game(inside(tab, options.way));
            await link.waitFor();
            assert.equal(await link.getAttribute("href"), first + "/en/promotions");
            assert.equal(await link.getAttribute("target"), "_top");
            await close();
        }
        console.log("ok", engine, "without a known website the main one takes over, and a stranger never counts");
    } finally {
        await browser.close();
    }
}
