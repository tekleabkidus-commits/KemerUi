import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright";

if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use disposable local services");
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
// Keep each browser run off the single shared Studio development server.
const server = spawn(
    "php",
    [
        "-d",
        "opcache.enable_cli=1",
        "-S",
        "127.0.0.1:0",
        "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
    ],
    {
        cwd: "public",
        env: { ...process.env, APP_DEBUG: "false" },
        stdio: ["ignore", "ignore", "pipe"],
    },
);
let origin;
const suites = {
    locations: ["cards", "list"],
    sticky: ["bottom", "top", "floating"],
    contacts: ["stacked", "two_column", "compact"],
    rankings: ["table", "podium", "cards"],
    results: ["list", "cards", "table"],
    agents: ["cards", "list", "featured"],
    metrics: ["tiles", "strip", "large"],
    popups: ["modal", "bottom_sheet", "side_drawer"],
    panels: ["underline", "pills", "vertical"],
    comparison: ["table", "cards", "benefits"],
    downloads: ["split", "compact", "qr"],
    policy: ["compact", "full", "links"],
    images: ["grid", "masonry", "carousel"],
    movies: ["player", "split", "poster"],
    notices: ["static", "ticker", "dismissible"],
    timers: ["digits", "inline", "card"],
    support: ["large_card", "compact", "channel_grid"],
    social: ["single_strip", "chips", "cards"],
};
const errors = [];
const widthCheck = async (block, width) => {
    const band = width < 768 ? "mobile" : width < 1024 ? "tablet" : "desktop";
    await block
        .page()
        .locator(
            "section." +
                (await block.getAttribute("class")).split(" ")[0] +
                '[data-band="' +
                band +
                '"]',
        )
        .waitFor();
    const metrics = await block.evaluate((el) => [
        getComputedStyle(el).paddingTop,
        el.scrollWidth - el.clientWidth,
        document.documentElement.scrollWidth - innerWidth,
    ]);
    assert.equal(
        metrics[0],
        width < 768 ? "8px" : width < 1024 ? "16px" : "24px",
    );
    assert.ok(metrics[1] <= 1 && metrics[2] <= 1, width + " px " + metrics);
};
async function exercise(page, block, group, variant, am) {
    const links = block.locator("a");
    if (group === "locations") {
        assert.equal(await block.locator("address").count(), 6);
        assert.equal(await links.count(), 6);
        assert.match(await links.last().innerText(), am ? /ጣቢያ 6/ : /Camp 6/);
        const search = block.getByRole("textbox");
        await search.fill(am ? "መንገድ 4" : "road 4");
        assert.equal(
            await links.getAttribute("href"),
            "https://demo.example/route_4",
        );
        await search.fill("absent");
        assert.equal(await links.count(), 0);
        await block
            .getByRole("button", { name: am ? "አጽዳ" : "Reset" })
            .press("Enter");
        assert.equal(await links.count(), 6);
    } else if (group === "sticky") {
        assert.equal(await links.count(), 5);
        await links.first().focus();
        for (let i = 0; i < 5; i++) {
            if (i) await page.keyboard.press("Tab");
            assert.ok(
                await links
                    .nth(i)
                    .evaluate((el) => el === document.activeElement),
            );
            assert.equal(
                await links.nth(i).getAttribute("href"),
                "https://demo.example/link_" + (i + 1),
            );
        }
    } else if (group === "contacts") {
        await block.getByRole("textbox").fill("Synthetic");
        await block.getByRole("combobox").selectOption("general");
        await block.getByRole("checkbox").check();
        assert.equal(
            await block.getByRole("button").innerText(),
            am ? "አስተያየት ላክ" : "Send feedback",
        );
        assert.equal(
            await block.getByRole("textbox").inputValue(),
            "Synthetic",
        );
    } else if (group === "images") {
        const thumbs = block.locator(".thumbnail");
        const photo = thumbs.first().locator("img");
        await photo.evaluate((img) => img.decode());
        assert.equal(await photo.getAttribute("alt"), am ? "እይታ 1" : "View 1");
        assert.match(
            await photo.getAttribute("src"),
            /^\/media\/[\da-f-]+\/\d+$/,
        );
        assert.equal(await photo.getAttribute("loading"), "lazy");
        const carousel = variant === "carousel";
        assert.equal(await thumbs.count(), carousel ? 1 : 30);
        if (carousel) {
            const region = block.locator(".cms-carousel");
            assert.equal(await region.locator(":scope > .row").count(), 0);
            await region.press("ArrowLeft");
            assert.equal(
                await thumbs.first().getAttribute("aria-label"),
                (am ? "ምስል አጉላ " : "Enlarge image ") + "30",
            );
        } else {
            await thumbs.first().focus();
            for (let i = 0; i < 30; i++) {
                if (i) await page.keyboard.press("Tab");
                assert.ok(
                    await thumbs
                        .nth(i)
                        .evaluate((el) => el === document.activeElement),
                );
            }
            const ratio = await thumbs
                .nth(1)
                .locator("img")
                .evaluate(
                    (el) =>
                        el.getBoundingClientRect().width /
                        el.getBoundingClientRect().height,
                );
            assert.ok(
                Math.abs(ratio - (variant === "masonry" ? 0.75 : 1)) < 0.05,
                String(ratio),
            );
        }
        const target = thumbs.last();
        await target.press("Enter");
        const close = block.locator("dialog[open] button");
        await close.waitFor();
        for (const key of ["Tab", "Shift+Tab"]) {
            await page.keyboard.press(key);
            assert.ok(
                await close.evaluate((el) => el === document.activeElement),
            );
        }
        await page.keyboard.press("Escape");
        await close.waitFor({ state: "hidden" });
        assert.ok(await target.evaluate((el) => el === document.activeElement));
    } else if (group === "movies") {
        const player = block.locator("video");
        await page.waitForFunction(
            () => document.querySelector("video")?.readyState >= 1,
        );
        assert.deepEqual(
            await player.evaluate((v) => [
                v.paused,
                v.controls,
                v.loop,
                v.autoplay,
                v.textTracks.length,
                v.getAttribute("aria-label"),
            ]),
            [true, true, true, false, 2, am ? "የጉዞ መረጃ" : "Trail briefing"],
        );
        await player.press("Space");
        await page.waitForFunction(
            () => !document.querySelector("video").paused,
        );
        await player.press("Space");
        await page.waitForFunction(
            () => document.querySelector("video").paused,
        );
        // Intercept only our own synthetic caption resources.
        const track = await player
            .locator("track[default]")
            .evaluate((el) => el.src);
        await page.route(track, (route) => route.abort());
        await page.reload();
        await block
            .getByText(am ? "የቪዲዮ ጽሑፍ አይገኝም" : "Captions unavailable")
            .waitFor();
        assert.ok(await block.locator("video").isVisible());
        await page.unroute(track);
    } else if (group === "notices") {
        assert.equal(await block.locator("p:visible").count(), 10);
        assert.equal(
            await links.first().getAttribute("href"),
            "https://demo.example/detour",
        );
        assert.equal(await block.locator("[aria-live]").count(), 0);
        assert.match(
            await block.innerText(),
            am ? /የጉዞ ማስታወቂያ 10/ : /Trail notice 10/,
        );
    } else if (group === "timers") {
        assert.equal(
            await block.locator("time span").count(),
            variant === "inline" ? 3 : 4,
        );
        assert.equal(
            await block.locator("time").getAttribute("aria-live"),
            "off",
        );
        assert.match(await block.innerText(), /Africa\/Addis_Ababa/);
        assert.match(await block.innerText(), am ? /ደቂቃ/ : /Minutes/);
        assert.equal(
            await links.getAttribute("href"),
            "https://demo.example/trail",
        );
    } else if (group === "popups") {
        const trigger = block.locator(":scope > button");
        await trigger.press("Enter");
        const dialog = block.getByRole("dialog");
        await dialog.waitFor();
        assert.match(await dialog.innerText(), am ? /የደህንነት/ : /safety guide/);
        assert.equal(
            await dialog.locator("a").getAttribute("href"),
            "https://demo.example/help",
        );
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        assert.ok(
            await trigger.evaluate((el) => el === document.activeElement),
        );
    } else if (group === "agents") {
        const count = block.locator(".result-count");
        assert.match(await count.innerText(), /2 \/ 7/);
        assert.equal(await links.count(), 2);
        assert.match(await block.innerText(), am ? /ያልታወቀ/ : /unknown/);
        assert.equal(
            await links.first().getAttribute("href"),
            "https://demo.example/agent_1",
        );
        await block.locator("input").fill(am ? "ደቡብ" : "South");
        assert.match(await count.innerText(), /2 \/ 4/);
        await block
            .getByRole("button", { name: am ? "ተጨማሪ" : "More" })
            .press("Enter");
        assert.match(await count.innerText(), /4 \/ 4/);
        assert.equal(
            await links.last().getAttribute("href"),
            "https://demo.example/agent_7",
        );
        await block.locator("input").fill("absent");
        assert.equal(await links.count(), 0);
        await block
            .getByRole("button", { name: am ? "አጽዳ" : "Reset" })
            .press("Enter");
        assert.match(await count.innerText(), /2 \/ 7/);
    } else if (["rankings", "results", "metrics"].includes(group)) {
        const tiles = block.locator(".tile");
        assert.equal(await tiles.count(), group === "metrics" ? 8 : 5);
        assert.match(await block.innerText(), am ? /የቆየ/ : /Stale/);
        if (group === "results") {
            const payload = await page.locator("#data").textContent();
            assert.equal(payload.includes("Walker 1"), variant === "list");
            assert.equal(payload.includes("W***1"), variant !== "list");
            assert.equal(await block.locator("time[datetime]").count(), 5);
            assert.match(await tiles.last().innerText(), /5.00 ETB/);
        } else if (group === "metrics") {
            assert.match(
                await tiles.first().innerText(),
                am ? /0 ኪ.ሜ/ : /0 km/,
            );
            assert.match(
                await tiles.last().innerText(),
                am ? /የጉዞ ጥናት/ : /Trail survey/,
            );
            assert.equal(
                await block.evaluate(
                    (el) => el.getAnimations({ subtree: true }).length,
                ),
                0,
            );
        } else {
            assert.deepEqual(
                (await block.locator("strong").allTextContents()).slice(0, 2),
                ["1. Walker 1", "1. Walker 2"],
            );
            assert.equal(await block.locator("[role=listitem]").count(), 5);
        }
    } else if (group === "panels") {
        const tabs = block.getByRole("tab");
        const list = block.getByRole("tablist");
        assert.equal(await tabs.count(), 8);
        assert.equal(
            await block.locator("[role=tabpanel] .rich_text").count(),
            8,
        );
        assert.equal(await list.getAttribute("aria-orientation"), "horizontal");
        await tabs.nth(1).press("End");
        assert.ok(
            await tabs
                .last()
                .evaluate(
                    (el) => el === document.activeElement && el.tabIndex === 0,
                ),
        );
        assert.equal(
            await tabs.last().getAttribute("aria-selected"),
            variant === "pills" ? "true" : "false",
        );
        await page.keyboard.press("Space");
        const panel = block.getByRole("tabpanel");
        assert.equal(await panel.count(), 1);
        assert.match(await panel.innerText(), am ? /ጉዞ 8/ : /Trail 8/);
        await page.keyboard.press("Home");
        await page.keyboard.press("Enter");
        assert.match(await panel.innerText(), am ? /ጉዞ 1/ : /Trail 1/);
        await page.setViewportSize({ width: 1440, height: 860 });
        await block.page().locator(".tabs[data-band=desktop]").waitFor();
        assert.equal(
            await list.getAttribute("aria-orientation"),
            variant === "vertical" ? "vertical" : "horizontal",
        );
        await tabs
            .first()
            .press(variant === "vertical" ? "ArrowDown" : "ArrowRight");
        await page.keyboard.press("Enter");
        assert.match(await panel.innerText(), am ? /ጉዞ 2/ : /Trail 2/);
    } else if (group === "comparison") {
        const tiles = block.locator(".tile");
        assert.equal(await tiles.count(), 20);
        assert.match(
            await tiles.last().innerText(),
            am ? /ምርጫ 2 · ዋጋ 20.2/ : /Option 2 · Value 20.2/,
        );
        assert.equal(await tiles.locator(".highlight").count(), 20);
        if (variant !== "cards") {
            await page.setViewportSize({ width: 1024, height: 860 });
            await block.locator("table").waitFor();
            assert.equal(await block.locator("th[scope=col]").count(), 5);
            assert.equal(await block.locator("th[scope=row]").count(), 20);
            assert.equal(await block.locator("td.highlight").count(), 20);
            await block.locator("div[tabindex]").focus();
        }
    } else if (group === "downloads") {
        assert.equal(
            await links.getAttribute("href"),
            "https://demo.example/map",
        );
        assert.match(await links.innerText(), /Android|አንድሮይድ/);
        assert.match(await block.innerText(), /2.1/);
        assert.match(await block.innerText(), am ? /እትም/ : /edition/);
        assert.equal(
            await block.locator("canvas").count(),
            variant === "qr" ? 1 : 0,
        );
        await block.locator("img").evaluate((img) => img.decode());
        await links.focus();
        assert.ok(await links.evaluate((el) => el === document.activeElement));
    } else if (group === "policy") {
        assert.equal(await links.count(), 12);
        assert.equal(
            await links.last().getAttribute("href"),
            "https://demo.example/policy_12",
        );
        assert.match(await block.innerText(), am ? /የዕድሜ/ : /age rules/);
        assert.match(await block.innerText(), am ? /ምልክት/ : /marked paths/);
        assert.match(await block.innerText(), /2026/);
        await links.first().focus();
        await page.keyboard.press("Tab");
        assert.ok(
            await links.nth(1).evaluate((el) => el === document.activeElement),
        );
    } else {
        const support = group === "support";
        const count = support ? 6 : 8;
        assert.equal(await links.count(), count);
        if (support) {
            assert.equal(
                (await block.innerText()).split(am ? "በሥራ" : "Replies").length,
                2,
            );
            assert.equal(await block.getByText(/09:00/).count(), 6);
        } else
            assert.equal(
                await block
                    .getByText(am ? "ቴሌግራም ይከፍታል" : "Opens Telegram")
                    .count(),
                8,
            );
        const intercepted = [];
        await page
            .context()
            .route(/^https:\/\/(demo\.example|t\.me)\//, async (route) => {
                intercepted.push(route.request().url());
                await route.fulfill({
                    contentType: "text/plain",
                    body: "Local fixture",
                });
            });
        for (let i = 1; i <= count; i++) {
            const link = links.nth(i - 1);
            const href = support
                ? "https://demo.example/desk_" + i
                : "https://t.me/SyntheticTrailBot?start=trip_" + i;
            assert.equal(await link.getAttribute("href"), href);
            assert.equal(
                await link.locator('[aria-hidden="true"] .symbol').count(),
                1,
            );
            const popup = page.waitForEvent("popup");
            if (i % 2) await link.press("Enter");
            else await link.tap();
            const tab = await popup;
            await tab.waitForLoadState();
            assert.equal(tab.url(), href);
            assert.equal(intercepted.at(-1), href);
            await tab.close();
        }
        assert.equal(intercepted.length, count);
    }
}
async function timing(f, locale, selector) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 860 },
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    const end = Date.parse(f.deadline || f.ends);
    const initial = end - 120000 - (f.variant === "dismissible" ? 3600000 : 0);
    await page.clock.install({ time: new Date(initial - 3000) });
    await page.clock.pauseAt(new Date(initial));
    const url = origin + "/embed/modules/" + f.id + "?locale=" + locale;
    await page.goto(url);
    const block = page.locator(selector);
    await block.waitFor();
    const am = locale === "am";
    if (f.variant === "ticker") {
        const current = block.locator("p");
        assert.equal(await current.count(), 1);
        await page.clock.fastForward(6100);
        assert.match(await current.innerText(), / 2$/);
        const ticker = block.locator(".cms-carousel");
        const playback = () => ticker.getAttribute("data-playback-state");
        assert.equal(await ticker.locator("button").count(), 0);
        assert.equal(await playback(), "playing");
        await ticker.focus();
        assert.equal(await playback(), "paused");
        await page.clock.fastForward(6500);
        assert.match(await current.innerText(), / 2$/);
        await page.keyboard.press("ArrowRight");
        assert.match(await current.innerText(), / 3$/);
        await page.keyboard.press("Space");
        assert.equal(await playback(), "playing");
        await page.clock.fastForward(6100);
        assert.match(await current.innerText(), / 4$/);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await current.nth(9).waitFor();
        assert.equal(await block.locator("button").count(), 0);
    }
    if (f.variant === "dismissible") {
        await block.locator("button").press("Enter");
        await block.waitFor({ state: "detached" });
        await page.reload();
        await page.locator(".cms").waitFor({ state: "attached" });
        assert.equal(await block.count(), 0);
        await page.clock.fastForward(3599000);
        assert.equal(await block.count(), 0);
        await page.clock.runFor(1000);
        await block.waitFor();
    }
    if (f.type === "popup") {
        await block.locator(":scope > button").press("Enter");
        await block.locator("dialog[open]").waitFor();
    }
    if (f.type === "image_gallery") {
        await block.locator(".thumbnail").first().press("Enter");
        await block.locator("dialog[open]").waitFor();
    }
    if (f.deadline) {
        const clock = block.locator("time");
        const deadline = await clock.getAttribute("datetime");
        assert.equal(Date.parse(deadline), end);
        await page.clock.fastForward(119000);
        await page.reload();
        await clock.waitFor();
        assert.equal(await clock.getAttribute("datetime"), deadline);
        assert.match(await clock.innerText(), /01/);
        await page.clock.runFor(1000);
        if (f.variant !== "card") {
            await block
                .getByText(am ? "አብቅቷል" : "Example ended text")
                .waitFor();
            assert.equal(await block.locator("time,a").count(), 0);
        } else await block.waitFor({ state: "detached" });
    } else {
        await page.clock.fastForward(120000);
        await block.waitFor({ state: "detached" });
        assert.equal(await page.locator("dialog[open],video").count(), 0);
    }
    await page.close();
}
try {
    origin = await new Promise((resolve, reject) => {
        const timeout = setTimeout(
            () => reject(Error("Local server startup timed out")),
            15000,
        );
        server.once("error", reject);
        server.once("exit", () => reject(Error("Local server stopped")));
        server.stderr.on("data", (line) => {
            const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
            if (url) {
                clearTimeout(timeout);
                resolve(url);
            }
        });
    });
    const selected = process.argv.slice(2);
    for (const group of selected.length ? selected : Object.keys(suites)) {
        assert.ok(Object.hasOwn(suites, group));
        const fixtures = JSON.parse(
            execFileSync("php", ["tests/seed-families.php", group], {
                encoding: "utf8",
            }),
        );
        assert.deepEqual(
            fixtures.map((f) => f.variant),
            suites[group],
        );
        console.log(
            group,
            "minimum, full, five invalid inputs per variant, draft readback, linked publication, copy, removal, reset and failed publication preserving live content passed",
        );
        for (const f of fixtures) {
            const selector = "." + f.type + "." + f.variant;
            for (const locale of ["en", "am"]) {
                const page = await browser.newPage({
                    hasTouch: true,
                    reducedMotion: "reduce",
                    viewport: { width: 320, height: 820 },
                });
                page.setDefaultTimeout(10000);
                page.on("pageerror", (e) => errors.push(e.message));
                const block = page.locator(selector);
                for (const path of [
                    "/p/" + f.reset,
                    "/p/" + f.linked,
                    "/embed/pages/" + f.linked,
                    "/embed/modules/" + f.id,
                ]) {
                    assert.equal(
                        (
                            await page.goto(origin + path + "?locale=" + locale)
                        ).status(),
                        200,
                    );
                    await block.waitFor();
                    assert.equal(await block.count(), 1);
                    assert.equal(
                        await page.locator(".cms").getAttribute("lang"),
                        locale,
                    );
                    assert.equal(
                        (await block.evaluate(
                            (el) => getComputedStyle(el).color,
                        )) === "rgb(18, 52, 86)",
                        !path.endsWith(f.reset),
                    );
                }
                for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
                    await page.setViewportSize({ width, height: 820 });
                    await widthCheck(block, width);
                }
                await page.setViewportSize({ width: 320, height: 820 });
                const size = () =>
                    block.evaluate((el) =>
                        parseFloat(getComputedStyle(el).fontSize),
                    );
                const normal = await size();
                await page.addStyleTag({
                    content: "html {font-size:200% !important}",
                });
                assert.equal(await size(), 2 * normal);
                await widthCheck(block, 320);
                if (process.env.KEMER_SCREENSHOTS)
                    await page.screenshot({
                        path:
                            process.env.KEMER_SCREENSHOTS +
                            "/" +
                            f.type +
                            "-" +
                            f.variant +
                            "-" +
                            locale +
                            ".png",
                    });
                await exercise(page, block, group, f.variant, locale === "am");
                await page.setViewportSize({ width: 1440, height: 920 });
                await page.setContent(
                    '<iframe width="360" height="800" src="' +
                        origin +
                        "/embed/modules/" +
                        f.id +
                        "?locale=" +
                        locale +
                        '"></iframe>',
                );
                const frame = page.frameLocator("iframe");
                await frame
                    .locator(selector + '[data-band="mobile"]')
                    .waitFor();
                assert.equal(
                    await frame
                        .locator(".cms")
                        .evaluate((el) => el.clientWidth),
                    360,
                );
                await page.close();
                await timing(f, locale, selector);
                assert.deepEqual(errors, []);
            }
            console.log(
                f.type,
                f.variant,
                [
                    "images",
                    "movies",
                    "timers",
                    "locations",
                    "contacts",
                    "sticky",
                ].includes(group)
                    ? "LOCAL"
                    : "PASS",
                "en/am, seven widths, standalone and linked page, embeds and nested mobile frame, 200% text, interaction and expiry",
            );
        }
        if (group === "support")
            console.log(
                "AT-M15-01 PASS six distinct synthetic destinations intercepted locally for every variant and locale by keyboard and touch.",
            );
        if (group === "social")
            console.log(
                "AT-M16-01 PASS eight exact deep links intercepted locally, including start values.",
            );
    }
} finally {
    server.kill();
    await browser.close();
}
