// The widget of the winners on two made-up betting websites: its own frame, and
// a page of Kemer UI by script and as a plain frame, on a phone and a computer.
// The list comes, is late, goes and comes back. Needs only the build. ENGINES
// names the browsers, such as chromium,webkit.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as playwright from "playwright";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json");
const first = "https://first.invalid",
    second = "https://second.invalid",
    cms = "https://cms.invalid";
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });

/* ---- what the website answers ---- */
const day = 864e5,
    zone = 3 * 36e5;
const time = (at) => new Date(at + zone).toISOString().slice(0, 22);
const win = (playerId, gameImgAlt, winAmount, creationTime) => ({
    ...{ playerId, gameImgAlt, winAmount, creationTime },
    ...{ gameId: 1, betAmount: 0, currencyId: "ETB", documentId: "PRIVATE-ROUND", gameUrl: "x" },
});
// Noon of yesterday in Ethiopia, and days before it in one month.
const noon = Math.floor((Date.now() + zone) / day) * day - day / 2 - zone;
const answers = {
    1: [
        win("36****055", "JetX", 128353, time(noon)),
        win("36****836", "JetX", 176498.93, time(noon - 36e5)),
        win("36****836", "JetX", 173627.99, time(noon - 36e5)),
        win("32****773", "Aviator", 113400, time(noon + 36e5)),
        win("32****920", "Bingo Star", 67344, time(noon)),
        win("33****866", "New Game", 62400, time(noon)),
    ],
    2: [
        win("35****631", "Bingo Star", 664800, time(noon - 3 * day)),
        win("32****863", "Chicken Crash", 600000, time(noon - 9 * day)),
        win("35****246", "Aviator", 400000, time(noon - 12 * day)),
        win("35****338", "JetX", 308260, time(noon - 20 * day)),
    ],
};

/* ---- the website ---- */
const script = ["redeem-code", "popup-code"]
    .map((name) => fs.readFileSync(`resources/js/promo/${name}.js`, "utf8"))
    .join("\n")
    .replaceAll("__KEMER__", JSON.stringify(cms + "/embed/promo/brand"));
const plain = (path, height) =>
    `<iframe src="${cms}${path}" title="ours" width="100%" height="${height}" style="display:block;width:100vw;max-width:100%;border:0;color-scheme:light;height:${height}px"></iframe>`;
const ways = {
    frame: plain("/embed/promo/brand/winners", 0),
    page: plain("/embed/pages/page", 300),
    loader: `<script async src="${cms}/embed/v1/loader.js?page=page"></script>`,
};
const website = (way, { installed = true, dark = false } = {}) =>
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><body style="margin:0;background:${dark ? "#101820" : "#f1f1f1"}"><h1 style="margin:0;height:60px">Website</h1>${ways[way]}<p id="after" style="margin:0;height:60px">after</p><div style="height:3000px"></div>${installed ? `<script>${script}</script>` : ""}</body></html>`;

const module = read("contracts/examples/modules/M03_icon_navigation.json");
const page = {
    ...{ public_id: "page", release: "release_1", origins: [cms, first, second] },
    websites: [first, second],
    settings: { theme: { colors: { background: "#f7f9fe", text: "#17243c" } } },
    document: {
        ...{ default_locale: "en", locales: ["en"], settings: {} },
        nodes: [
            { id: "winners", kind: "winners_widget", brand: "brand" },
            { ...module, id: "games" },
        ],
    },
};
const html = (entry, root, data) => {
    const file = manifest[entry];
    const css = [file, ...(file.imports || []).map((i) => manifest[i])].flatMap((v) => v.css || []);
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css
        .map((name) => `<link rel="stylesheet" href="/build/${name}">`)
        .join("")}</head><body><div id="${root}"></div><script type="application/json" id="data">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${file.file}"></script></body></html>`;
};

// A check that stands still says so, and holds nobody up.
setTimeout(() => {
    throw Error("The check of the winners takes too long.");
}, 600000).unref();

for (const engine of (process.env.ENGINES || "chromium").split(",")) {
    const executablePath = engine === "chromium" ? process.env.CHROMIUM : undefined;
    const browser = await playwright[engine].launch({ executablePath });
    const passed = (words) => console.log("ok", engine, words);
    try {
        const visit = async ({ site = first, way = "frame", width = 390, calm = false, ...more }) => {
            const context = await browser.newContext({
                viewport: { width, height: 800 },
                hasTouch: width < 700,
                reducedMotion: calm ? "reduce" : "no-preference",
            });
            const errors = [];
            // How the website answers now: "ok", "bad", "empty", or a promise to wait for.
            const now = { 1: "ok", 2: "ok" };
            const asked = [];
            await context.route("**/*", async (route) => {
                const url = new URL(route.request().url());
                const ours = (body) => route.fulfill({ contentType: "text/html", body });
                if (url.origin !== cms) {
                    if (url.pathname === "/siteapi/Statistics/GetTopWinners") {
                        const list = url.searchParams.get("dateType");
                        assert.equal(url.searchParams.get("lobbyName"), "fastgames");
                        asked.push(url.origin + " " + list);
                        if (typeof now[list] !== "string") await now[list];
                        if (now[list] === "bad") return route.fulfill({ status: 503, body: "" });
                        const bigWins = now[list] === "empty" ? [] : answers[list];
                        return route.fulfill({ json: { name: "Winners", bigWins } });
                    }
                    return ours(website(way, more));
                }
                if (url.pathname === "/embed/promo/brand/winners")
                    return ours(
                        html("resources/js/promo/winners-frame.ts", "promo", {
                            now: new Date().toISOString(),
                            changes_at: null,
                        }),
                    );
                if (url.pathname === "/embed/pages/page")
                    return ours(html("resources/js/public.tsx", "root", page));
                if (url.pathname === "/embed/promo/brand/state")
                    return route.fulfill({
                        headers: { "access-control-allow-origin": "*" },
                        json: {
                            ...{ now: new Date().toISOString(), changes_at: null, popups: [] },
                            ...{ codes: [], code: null, own: false, mark: "1", form: null },
                        },
                    });
                const file = "public" + url.pathname;
                return fs.existsSync(file) && fs.statSync(file).isFile()
                    ? route.fulfill({ path: file, headers: { "access-control-allow-origin": "*" } })
                    : route.fulfill({ status: 404, body: "" });
            });
            const tab = await context.newPage();
            tab.setDefaultTimeout(15000);
            tab.on("pageerror", (error) => errors.push(error.message));
            await tab.clock.install();
            more.before?.(now);
            await tab.goto(site + "/en/home");
            const outer = tab.locator("iframe").first();
            const inner = way === "frame" ? outer : outer.contentFrame().locator("iframe").first();
            const widget = inner.contentFrame();
            const high = way === "frame" ? outer : inner;
            /** Until the widget has this height, and has stopped moving. */
            const height = async (wanted) => {
                let is;
                for (let i = 0; i < 60; i++) {
                    const last = is;
                    is = await high.evaluate((el) =>
                        el.closest("section[data-away]") ? 0 : el.getBoundingClientRect().height,
                    );
                    if (is === wanted && last === is) return;
                    await tab.waitForTimeout(100);
                }
                assert.equal(is, wanted);
            };
            return {
                ...{ tab, now, asked, outer, inner, widget, height, context },
                after: () => tab.locator("#after").evaluate((el) => el.getBoundingClientRect().top),
                picture: async (name) =>
                    output && tab.screenshot({ path: `${output}/winners-${engine}-${name}.png` }),
                close: async () => {
                    assert.deepEqual(errors, []);
                    await context.close();
                },
            };
        };
        const text = (at) => at.locator("ol:not([aria-hidden]) li").allInnerTexts();

        for (const [width, line] of [
            [390, 68],
            [1280, 78],
        ])
            for (const site of [first, second]) {
                const on = await visit({ site, width });
                await on.height(2 * line);
                const daily = on.widget.locator(".day"),
                    monthly = on.widget.locator(".month");
                await on.widget.locator(".month[data-state=shows]").waitFor();
                const wins = (await text(daily)).map((one) => one.replace(/\s+/g, " ").trim());
                assert.equal(wins.length, 5, "each player once");
                assert.match(wins[0], /176,498 birr 36\*\*\*\*836 · JetX$/);
                assert.match(wins[1], /128,353/);
                assert.match((await text(monthly))[0], /664,800/);
                const box = (at) => at.evaluate((el) => el.getBoundingClientRect().top);
                assert.ok((await box(daily)) < (await box(monthly)), "the day is above the month");
                assert.equal(await on.after(), 60 + 2 * line);
                assert.ok(!(await on.widget.locator("body").innerHTML()).includes("PRIVATE"));
                assert.deepEqual([...new Set(on.asked)].sort(), [site + " 1", site + " 2"]);
                assert.equal(on.asked.length, 2, "one question for each list");
                // Every picture is ours, and a new game has its letters.
                await on.widget.locator(".day .g").first().waitFor();
                for (const image of await on.widget.locator(".day ol:not([aria-hidden]) img").all())
                    assert.ok(await image.evaluate((el) => el.decode().then(() => el.naturalWidth > 0)));
                assert.equal(await on.tab.evaluate(() => document.documentElement.scrollWidth), width);
                // It moves, and it rests out of view.
                const at = () =>
                    on.widget
                        .locator(".day ol")
                        .first()
                        .evaluate((el) => getComputedStyle(el).animationPlayState);
                assert.equal(await at(), "running");
                if (site === first) await on.picture("" + width);
                await on.tab.evaluate(() => scrollTo(0, 1500));
                for (let i = 0; i < 40 && (await at()) !== "paused"; i++) await on.tab.waitForTimeout(100);
                assert.equal(await at(), "paused");
                // Another page of the website: the winners are there without a loading sign.
                on.now[1] = on.now[2] = new Promise(() => {});
                await on.tab.goto(site + "/en/other");
                await on.widget.locator(".month[data-state=shows]").waitFor();
                await on.close();
            }
        passed("day and month as one widget, on every domain, and nothing private");

        for (const way of ["frame", "page", "loader"])
            for (const width of way === "loader" ? [390, 1280] : [390]) {
                const line = width < 700 ? 68 : 78;
                let come;
                const on = await visit({
                    ...{ way, width },
                    before: (now) => (now[1] = now[2] = new Promise((done) => (come = done))),
                });
                const name = `${way} at ${width}`;
                const lineOf = (place, state) =>
                    on.widget.locator(`.${place}[data-state=${state}]`).waitFor({ state: "attached" });
                // A short gap: the loading sign keeps the place.
                await lineOf("day", "loading");
                await on.height(2 * line);
                await on.widget.getByText("Bringing the winners").first().waitFor();
                if (way === "frame") await on.picture("loading");
                on.now[1] = on.now[2] = "ok";
                come();
                await lineOf("day", "shows");
                await lineOf("month", "shows");
                // The website around it gives exactly this room.
                const room = async () => {
                    if (way !== "page") return;
                    const section = on.inner.evaluate(
                        (el) => el.closest("section").getBoundingClientRect().height,
                    );
                    assert.equal(
                        await on.outer.evaluate((el) => Math.round(el.getBoundingClientRect().height)),
                        300 + Math.round(await section),
                        name,
                    );
                };
                await on.height(2 * line);
                await on.tab.waitForTimeout(600);
                await room();
                if (way !== "frame") await on.picture(way + "-" + width);
                // Later the month is gone: half an hour after the last list its line closes.
                on.now[2] = "bad";
                await on.tab.clock.fastForward(11 * 60000);
                await on.tab.waitForTimeout(300);
                await lineOf("month", "shows");
                await on.tab.clock.fastForward(21 * 60000);
                await lineOf("month", "gone");
                await lineOf("day", "shows");
                await on.height(line);
                await on.tab.waitForTimeout(600);
                await room();
                if (way === "frame") await on.picture("month-gone");
                // The reader is below the widget. Everything goes and comes back, and the words stay.
                await on.tab.locator("#after").evaluate((el) =>
                    scrollTo(0, el.getBoundingClientRect().top + scrollY + 20),
                );
                await on.tab.waitForTimeout(300);
                const place = await on.after();
                const stays = async () => {
                    await on.tab.waitForTimeout(700);
                    const is = await on.after();
                    assert.ok(Math.abs(is - place) <= 1, `${name}: from ${place} to ${is}`);
                };
                on.now[1] = "empty";
                await on.tab.clock.fastForward(11 * 60000);
                await on.tab.waitForTimeout(300);
                await on.tab.clock.fastForward(21 * 60000);
                await lineOf("day", "gone");
                await on.height(0);
                await stays();
                on.now[1] = on.now[2] = "ok";
                await on.tab.clock.fastForward(61000);
                await lineOf("day", "shows");
                await lineOf("month", "shows");
                await on.height(2 * line);
                await stays();
                await on.tab.evaluate(() => scrollTo(0, 0));
                await on.tab.waitForTimeout(300);
                await room();
                await on.close();
            }
        passed("loading, one list gone, everything gone without a gap, and back, while the reader stays");

        {
            // The website has no list from the start: a minute of loading, and then nothing.
            const on = await visit({ before: (now) => (now[1] = now[2] = "bad") });
            await on.height(136);
            await on.tab.clock.fastForward(30000);
            await on.tab.waitForTimeout(300);
            await on.height(136);
            await on.tab.clock.fastForward(31000);
            await on.height(0);
            assert.equal(await on.after(), 60);
            // The next page doesn't wait for it again, and opens when the list is back.
            await on.tab.goto(first + "/en/other");
            await on.tab.waitForTimeout(1500);
            await on.height(0);
            on.now[1] = on.now[2] = "ok";
            await on.tab.clock.fastForward(61000);
            await on.height(136);
            await on.close();
        }
        passed("a website without the list shows nothing after a minute");

        for (const way of ["frame", "page", "loader"]) {
            // No script, or one from before the winners: no gap and no question.
            const on = await visit({ way, installed: false });
            await on.inner.waitFor({ state: "attached" });
            await on.tab.waitForTimeout(1500);
            await on.height(0);
            assert.deepEqual(on.asked, []);
            if (way !== "loader") assert.equal(await on.after(), way === "page" ? 360 : 60);
            await on.close();
        }
        passed("without the script of the website it takes no room");

        {
            const on = await visit({ dark: true, calm: true });
            await on.widget.locator(".month[data-state=shows]").waitFor();
            assert.equal(
                await on.widget.locator("html").evaluate((el) => el.hasAttribute("data-dark")),
                true,
            );
            assert.equal(await on.widget.locator("ol[aria-hidden]").first().isVisible(), false);
            assert.equal(
                await on.widget
                    .locator(".day .flow")
                    .evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX),
                "auto",
            );
            await on.picture("dark");
            await on.tab.evaluate(() => (document.body.style.background = "#fff"));
            await on.tab.clock.fastForward(2000);
            await on.widget.locator("html:not([data-dark])").waitFor({ state: "attached" });
            await on.close();
        }
        passed("dark and light websites, and a visitor who asked for less motion");
    } finally {
        await browser.close();
    }
}
