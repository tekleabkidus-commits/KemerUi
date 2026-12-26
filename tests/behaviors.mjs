import { controlContrast } from "./control-contrast.mjs";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import fs from "node:fs";
import { chromium } from "playwright";

const read = (path) => JSON.parse(fs.readFileSync(path));
const manifest = read("public/build/manifest.json"),
    entry = manifest["resources/js/public.tsx"];
const catalog = read("contracts/module_catalogue.json").modules;
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await browser.newPage({
    viewport: { width: 320, height: 800 },
    reducedMotion: "reduce",
});
page.setDefaultTimeout(4000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const instant = Date.parse("2026-12-21T12:00:00Z");
const at = (delta) => new Date(instant + delta).toISOString();
const module = (i, variant) => {
    const m = catalog[i - 1],
        n = read(
            "contracts/examples/modules/" + m.id + "_" + m.type_key + ".json",
        );
    if (variant) n.variant = variant;
    return n;
};
const repeat = (item, count) =>
    Array.from({ length: count }, (_, i) => ({
        ...structuredClone(item),
        id: "entry_" + i,
    }));
const loc = (s) => page.locator(s);
const text = (s) => loc(s).innerText();
const key = (k) => page.keyboard.press(k);
const focus = async (s) =>
    assert.ok(await loc(s).evaluate((e) => e === document.activeElement));
const fits = async (selector) =>
    assert.equal(
        await loc(selector).evaluateAll(
            (rows) =>
                rows.length > 0 &&
                rows.every((e) => e.scrollWidth <= e.clientWidth + 1),
        ),
        true,
        selector,
    );
const pass = (...ids) => {
    assert.deepEqual(errors, []);
    for (const id of ids) console.log("AT-M" + id, "PASS");
};
let html;
const origin = "http://127.0.0.1:8000";
await page.route("**/*", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/test")
        return route.fulfill({ contentType: "text/html", body: html });
    if (path.startsWith("/build/assets/"))
        return route.fulfill({ path: "public" + path });
    if (path.startsWith("/media/"))
        return route.fulfill({
            contentType: "image/svg+xml",
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect fill="teal" width="600" height="300"/></svg>',
        });
    return route.abort();
});
await page.clock.install({ time: new Date(instant - 2000) });
await page.clock.pauseAt(new Date(instant));
async function render(nodes, extra = {}, lang = "en") {
    const snapshot = {
        revision: "test-revision",
        document: {
            default_locale: "en",
            locales: ["en", "am"],
            settings: {
                locale_fallback: { enabled: true, fallback_locale: "en" },
            },
            nodes,
        },
        ...extra,
    };
    const css = [entry, ...entry.imports.map((k) => manifest[k])]
        .flatMap((v) => v.css || [])
        .map((file) => '<link rel="stylesheet" href="/build/' + file + '">')
        .join("");
    html =
        '<!doctype html><html><head><meta charset="utf-8">' +
        css +
        '</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">' +
        JSON.stringify(snapshot).replaceAll("<", "\\u003c") +
        '</script><script type="module" src="/build/' +
        entry.file +
        '"></script></body></html>';
    await page.goto(origin + "/test?locale=" + lang);
    await loc(".cms").waitFor({ state: "attached" });
    await page.clock.runFor(50);
    assert.deepEqual(errors, []);
}
const variant = [{ file: 600, width: 600, height: 300 }];
try {
    const hero = module(1),
        slider = module(2),
        nav = module(3, "rail"),
        cards = module(4),
        game = module(6, "horizontal_rail");
    hero.content.headline.am = "የመረጃ ገጽ ሙከራ ".repeat(8);
    hero.content.mobile_image = {
        asset_id: "phone",
        focal_point: { x: 0.2, y: 0.7 },
        ratio: "1:1",
        alt: { am: "ምስል" },
    };
    await render([hero], { media: { phone: variant } }, "am");
    assert.equal(await text(".hero h2"), hero.content.headline.am.trim());
    await fits(".hero h2");
    assert.ok(
        await loc(".hero h2").evaluate(
            (h) =>
                h.offsetHeight > 100 &&
                h.closest("section").getBoundingClientRect().bottom >=
                    h.getBoundingClientRect().bottom,
        ),
    );
    assert.equal(
        await loc(".hero img").evaluate(
            (img) => getComputedStyle(img).objectPosition,
        ),
        "20% 70%",
    );
    await loc(".hero img").evaluate((img) => img.decode());
    assert.ok(
        await loc(".hero img").evaluate(
            (img) => img.naturalWidth > 0 && img.src.includes("/phone/"),
        ),
    );
    pass("01-02");
    slider.content.slides = repeat(slider.content.slides[0], 3);
    slider.content.slides.forEach(
        (s, i) => (s.headline = { en: "Slide " + i }),
    );
    slider.content.slides[0].ends_at = at(10000);
    slider.content.autoplay = true;
    cards.content.items = repeat(cards.content.items[0], 2);
    cards.content.items[0].ends_at = at(10000);
    await render([slider, cards]);
    await page.clock.runFor(6700);
    assert.equal(await text(".banner_slider h2"), "Slide 0");
    assert.equal(
        await loc(".banner_slider .slide").evaluate(
            (e) => getComputedStyle(e).animationName,
        ),
        "none",
    );
    pass("02-02");
    assert.equal(await loc(".banner_slider .cms-carousel > .row").count(), 0);
    await loc(".banner_slider .cms-carousel").focus();
    for (const i of [1, 2, 0, 1]) {
        await key("ArrowRight");
        assert.equal(await text(".banner_slider h2"), "Slide " + i);
    }
    console.log("M02 all slides reachable via keyboard");
    assert.equal(await loc(".promotion_collection .tile").count(), 2);
    await page.clock.runFor(4000);
    assert.equal(await text(".banner_slider h2"), "Slide 1");
    assert.equal(
        await loc('.banner_slider [role="group"]').getAttribute("aria-label"),
        "Slide 1 / 2",
    );
    assert.equal(await loc(".promotion_collection .tile").count(), 1);
    assert.equal(
        await loc(".promotion_collection .tile").getAttribute("data-item"),
        "entry_1",
    );
    pass("02-03", "04-01");
    await loc(".promotion_collection").evaluate(
        (el) => (el.style.fontSize = "200%"),
    );
    await fits(".promotion_collection .tile");
    await fits(".promotion_collection a");
    pass("04-03");
    nav.content.items = repeat(nav.content.items[0], 20);
    for (const x of nav.content.items)
        x.label.en = "Multi-line navigation label " + x.id;
    game.content.items = repeat(game.content.items[0], 7);
    await render([nav, game]);
    assert.equal(await loc(".rail-controls").count(), 0);
    assert.ok(await loc(".collection").evaluateAll((tracks) =>
        tracks.every((track) => getComputedStyle(track).scrollbarWidth === "none"),
    ));
    await loc(".game_showcase .collection").focus();
    await key("ArrowRight");
    assert.ok(await loc(".game_showcase .collection").evaluate((track) => track.scrollLeft > 0));
    for (const [selector, count] of [
        [".icon_navigation", 20],
        [".game_showcase", 7],
    ]) {
        const anchors = loc(selector + " a");
        assert.equal(await anchors.count(), count);
        await anchors.first().focus();
        for (let i = 0; i < count; i++) {
            if (i) await key("Tab");
            await page.clock.runFor(50);
            assert.ok(
                await anchors.nth(i).evaluate((e) => {
                    const a = e.getBoundingClientRect();
                    return (
                        document.activeElement === e &&
                        a.left >= 0 &&
                        a.right <= innerWidth
                    );
                }),
                selector + " " + i,
            );
        }
        assert.ok(
            await loc(selector + " .collection").evaluate(
                (e) => e.scrollLeft > 0,
            ),
        );
    }
    await fits(".icon_navigation .tile");
    assert.ok(
        await loc(".icon_navigation a").evaluateAll((links) =>
            links.every(
                (e, i) =>
                    e.clientHeight > 44 &&
                    (!i ||
                        links[i - 1].getBoundingClientRect().right <=
                            e.getBoundingClientRect().left),
            ),
        ),
    );
    pass("03-01", "03-03", "06-02");
    game.variant = "provider_logos";
    game.actions = [];
    await render([game], { media: { asset_m06_items_1: variant } });
    for (const width of [320, 768, 1248]) {
        await page.setViewportSize({ width, height: 800 });
        await page.clock.runFor(100);
        assert.ok(
            await loc(".game_showcase img").evaluateAll(
                (imgs) =>
                    imgs.length === 7 &&
                    imgs.every(
                        (i) =>
                            getComputedStyle(i).objectFit === "contain" &&
                            Math.abs(i.clientWidth / i.clientHeight - 2) < 0.05,
                    ),
            ),
        );
    }
    assert.equal(
        await loc(".game_showcase a,.game_showcase button").count(),
        0,
    );
    pass("06-01", "06-03");
    await page.setViewportSize({ width: 320, height: 800 });
    const prize = module(5),
        pay = module(7),
        guide = module(8),
        faq = module(9),
        rich = module(10);
    prize.content.prizes[0].amount = "999999999999999.00";
    prize.content.prizes[0].label.am = "የሽልማት ገንዘብ ".repeat(4);
    pay.content.actions_list[0].guide_module_id = guide.id;
    pay.actions = [];
    guide.content.steps = repeat(guide.content.steps[0], 2);
    guide.content.steps[0].body.am = {
        type: "doc",
        children: [
            {
                type: "paragraph",
                children: [{ type: "text", text: "መመሪያ ".repeat(22) }],
            },
        ],
    };
    rich.content.body.en.children[0].children[0].text =
        "https://example.org/" + "a".repeat(500);
    await render([prize, pay, guide, faq, rich], {}, "am");
    await fits(".tournament_showcase .tile");
    assert.match(await text(".tournament_showcase"), /999999999999999\.00/);
    assert.match(await text(".tournament_showcase"), /የሽልማት/);
    assert.doesNotMatch(
        await text(".tournament_showcase"),
        /verified|live total/i,
    );
    pass("05-01", "05-03");
    assert.match(await text(".payment_actions"), /አይገኝም/);
    const trigger = ".payment_actions .tile button";
    await loc(trigger).focus();
    await key("Enter");
    await focus(".payment_actions dialog[open] button");
    await key("Escape");
    await loc(".payment_actions dialog[open]").waitFor({ state: "detached" });
    await focus(trigger);
    pass("07-02", "07-03");
    // The close event removes a separate guide copy asynchronously.
    const standalone = "#" + guide.id + ".step_guide";
    await loc(standalone).evaluate((e) => (e.style.fontSize = "200%"));
    await fits(standalone + " li");
    assert.match(await text(standalone), /መመሪያ/);
    await fits(".rich_text");
    await fits("html");
    pass("08-02", "10-02");
    const gallery = module(11, "masonry"),
        video = module(12),
        announcement = module(13, "dismissible");
    gallery.content.lightbox = true;
    gallery.content.items = repeat(gallery.content.items[0], 3);
    gallery.content.items.forEach(
        (x, i) => (x.image = { asset_id: "phone", alt: { en: "Photo " + i } }),
    );
    video.content.source_kind = "approved_provider";
    video.content.provider_video_id = "unapproved";
    video.content.description = { en: "Walk summary" };
    delete video.content.video_asset;
    announcement.content.dismissible = true;
    await render([gallery, video, announcement], { media: { phone: variant } });
    const thumbs = loc(".image_gallery .tile button");
    await thumbs.first().focus();
    for (let i = 0; i < 3; i++) {
        if (i) await key("Tab");
        assert.equal(
            await page.evaluate(() =>
                document.activeElement.getAttribute("aria-label"),
            ),
            "Photo " + i,
        );
    }
    await key("Enter");
    await loc(".image_gallery dialog[open]").waitFor();
    await key("Escape");
    assert.equal(
        await page.evaluate(() =>
            document.activeElement.getAttribute("aria-label"),
        ),
        "Photo 2",
    );
    assert.equal(
        await loc(".image_gallery .tile img").first().getAttribute("width"),
        "600",
    );
    assert.equal(
        await loc(".image_gallery .tile img").first().getAttribute("height"),
        "300",
    );
    pass("11-01");
    console.log(
        "M11 masonry keyboard order checked. Screen reader acceptance pending.",
    );
    assert.match(await text(".video"), /Video unavailable/);
    assert.match(await text(".video"), /Walk summary/);
    assert.equal(await loc(".video video, .video iframe").count(), 0);
    console.log(
        "M12 unavailable provider fallback checked. Approved provider rejection pending.",
    );
    await page.evaluate(() =>
        Object.defineProperty(window, "localStorage", {
            get() {
                throw Error("Storage denied");
            },
        }),
    );
    await loc(".announcement button").focus();
    await key("Enter");
    assert.equal(await loc(".announcement").count(), 0);
    pass("13-02");
    const countdown = module(14),
        support = module(15),
        social = module(16, "chips"),
        tabs = module(17),
        table = module(18);
    const deadline = await page.evaluate(() => Date.now() + 5000);
    countdown.content.ends_at = new Date(deadline).toISOString();
    support.content.response_note = { en: "Response estimate ".repeat(8) };
    support.content.channels[0].hours = {
        en: "Editorial service hours ".repeat(5),
    };
    support.actions = [];
    social.content.channels = repeat(social.content.channels[0], 8);
    await render([countdown, support, social, tabs, table]);
    const remaining = await text(".countdown time");
    await page.clock.runFor(2000);
    await page.setViewportSize({ width: 1024, height: 680 });
    await page.reload();
    await loc(".countdown time").waitFor();
    assert.ok(remaining > (await text(".countdown time")));
    assert.equal(await loc(".countdown time").getAttribute("aria-live"), "off");
    assert.equal(
        await loc(".countdown time").getAttribute("datetime"),
        countdown.content.ends_at,
    );
    await page.setViewportSize({ width: 320, height: 800 });
    await page.clock.runFor(3100);
    assert.match(await text(".countdown"), /Example ended text/);
    pass("14-01");
    console.log(
        "M14 aria-live is off. AT-M14-03 needs an actual screen reader.",
    );
    await fits(".support_panel");
    await fits(".support_panel p");
    assert.match(await text(".support_panel"), /Response estimate/);
    assert.match(await text(".support_panel"), /Editorial service hours/);
    assert.match(await text(".support_panel"), /Unavailable/);
    pass("15-02", "15-03");
    await fits(".social_strip");
    assert.equal(await loc(".social_strip a").count(), 8);
    assert.doesNotMatch(await text(".social_strip"), /joined/i);
    pass("16-02", "16-03");
    for (const [i, child] of tabs.children.entries()) {
        assert.equal(await loc("#" + child.id).count(), 1);
        assert.equal(
            await loc("[role=tabpanel]")
                .nth(i)
                .locator("#" + child.id)
                .count(),
            1,
        );
    }
    await loc("[role=tab]").first().focus();
    await key("ArrowRight");
    await key("Enter");
    assert.ok(await loc("[role=tabpanel]").last().isVisible());
    assert.ok(!(await loc("[role=tabpanel]").first().isVisible()));
    pass("17-01");
    assert.match(await text(".comparison_table"), /Example label · Example/);
    pass("18-02");
    const rank = module(21),
        results = module(22),
        stats = module(23),
        agents = module(24),
        places = module(25, "map_list");
    agents.content.show_availability = true;
    const row = {
        id: "one",
        rank: 1,
        score: "5",
        public_alias: "First",
        observed_at: at(-600000),
    };
    stats.content.metrics = [
        { ...stats.content.metrics[0], manual_value: "0" },
        { key: "missing", label: { en: "Missing metric" } },
    ];
    const datasets = {
        [rank.content.dataset_id]: {
            records: [{ ...row, id: "two", public_alias: "Second" }, row],
        },
        [agents.content.dataset_id]: {
            records: [
                {
                    id: "a",
                    display_name: { en: "QA agent" },
                    region: { en: "QA region" },
                    payment_method_keys: [],
                    availability: "available",
                    observed_at: at(-600000),
                },
            ],
        },
    };
    await page.addInitScript(() => {
        window.locationRequests = 0;
        navigator.geolocation.getCurrentPosition = () =>
            window.locationRequests++;
        navigator.geolocation.watchPosition = () => ++window.locationRequests;
    });
    await render([rank, results, stats, agents, places], { datasets });
    assert.match(await text(".leaderboard"), /Stale/);
    assert.ok((await text(".leaderboard")).includes(row.observed_at));
    assert.match(await text(".results_feed"), /No records available/);
    assert.deepEqual(await loc(".leaderboard strong").allTextContents(), [
        "1. First",
        "1. Second",
    ]);
    pass("21-01", "21-02", "22-03");
    assert.equal((await loc(".statistics h3").first().innerText()).trim(), "0");
    assert.equal(
        (await loc(".statistics h3").last().innerText()).trim(),
        "Unknown",
    );
    assert.equal(
        await loc(".statistics").evaluate(
            (e) => e.getAnimations({ subtree: true }).length,
        ),
        0,
    );
    pass("23-01", "23-02");
    assert.match(await text(".agent_directory"), /unknown/);
    await loc(".agent_directory input").fill("not present");
    assert.match(await text(".agent_directory"), /No records available/);
    await loc(".agent_directory button").focus();
    await key("Enter");
    assert.match(await text(".agent_directory"), /QA agent/);
    assert.equal(await page.evaluate(() => window.locationRequests), 0);
    pass("24-01", "24-02", "25-03");

    // Stable ordered steps and long rich text with a keyboard-reachable action.
    const ordered = module(8);
    ordered.content.steps = repeat(ordered.content.steps[0], 3);
    ordered.content.steps.forEach((s, i) => (s.title.en = "Step " + i));
    ordered.content.steps[1].image = { asset_id: "phone" };
    await render([ordered], { media: { phone: variant } });
    assert.equal(await loc(".step_guide img").count(), 1);
    const bodies = await loc(".step_guide li p").allTextContents();
    const step = ordered.content.steps.splice(1, 1)[0];
    ordered.content.steps.unshift(step);
    delete step.image;
    await render([ordered]);
    assert.equal(await loc(".step_guide img").count(), 0);
    assert.deepEqual(
        await loc(".step_guide ol li").evaluateAll((els) =>
            els.map((e) => [
                e.dataset.item,
                e.querySelector("h3").textContent,
                getComputedStyle(e).listStyleType,
            ]),
        ),
        [1, 0, 2].map((i) => ["entry_" + i, "Step " + i, "decimal"]),
    );
    assert.deepEqual(await loc(".step_guide li p").allTextContents(), bodies);
    pass("08-01", "08-03");
    const long = module(9);
    long.actions = module(3).actions;
    long.content.items[0].answer.en.children[0].children = [
        { type: "text", text: "Example answer. ".repeat(150) },
        {
            type: "link",
            action_id: long.actions[0].id,
            children: [{ type: "text", text: "Full terms" }],
        },
    ];
    await render([long]);
    await loc(".faq button.question").focus();
    await key("Enter");
    await key("Tab");
    await focus(".faq a");
    assert.equal(
        await loc(".faq a").getAttribute("href"),
        long.actions[0].payload.url,
    );
    await fits("html");
    pass("09-03");
    const announcement2 = module(13, "dismissible");
    announcement2.content.dismissible = true;
    await render([announcement2], { revision: "old" });
    await loc(".announcement button").focus();
    await key("Enter");
    await render([announcement2], { revision: "old" });
    assert.equal(await loc(".announcement button").count(), 0);
    await render([announcement2], { revision: "new" });
    assert.equal(await loc(".announcement button").count(), 1);
    pass("13-01");
    const notices = module(13, "ticker");
    notices.content.messages = repeat(notices.content.messages[0], 5);
    await render([notices]);
    assert.equal(await loc(".ticker p:visible").count(), 5);
    await fits(".ticker");
    assert.equal(
        await loc(".ticker").evaluate(
            (e) => e.getAnimations({ subtree: true }).length,
        ),
        0,
    );
    pass("13-03");
    for (const expiry_action of ["message", "hide"]) {
        const timer = module(14);
        timer.content.ends_at = await page.evaluate(() =>
            new Date(Date.now() + 2000).toISOString(),
        );
        timer.content.expiry_action = expiry_action;
        await render([timer]);
        await page.clock.runFor(1949);
        assert.equal(await loc(".countdown time").count(), 1);
        await page.clock.runFor(1);
        assert.equal(await loc(".countdown time").count(), 0);
        assert.equal(
            (await text("body")).includes("Example ended text"),
            expiry_action === "message",
        );
    }
    pass("14-02");
    const download = module(19, "qr");
    download.content.show_qr = true;
    const legal = module(20);
    legal.content.age_notice = { en: "Required notice", am: "ማስታወቂያ" };
    const unavailable = module(25, "map_list");
    unavailable.actions = module(3).actions;
    unavailable.content.locations = repeat(unavailable.content.locations[0], 3);
    unavailable.content.locations.forEach((l, i) => {
        l.directions_action = unavailable.actions[0].id;
        l.address.en = "Address " + i;
    });
    await page.addInitScript(() => {
        window.cameraCalls = 0;
        navigator.mediaDevices.getUserMedia = async () => {
            window.cameraCalls++;
            throw Error("denied");
        };
    });
    await render([download, legal, unavailable]);
    const linkUrl = download.actions[0].payload.url;
    await loc(".app_download a").focus();
    assert.equal(await loc(".app_download a").getAttribute("href"), linkUrl);
    assert.equal(
        await loc(".app_download canvas").evaluate((e) => e.width),
        162,
    );
    assert.equal(await page.evaluate(() => window.cameraCalls), 0);
    const matrix = QRCode.create(linkUrl).modules;
    const pixels = await loc(".app_download canvas").evaluate(
        (element, size) => {
            const context = element.getContext("2d");
            const unit = element.width / (size + 8);
            return Array.from({ length: size * size }, (_, i) => {
                const x = ((i % size) + 4.5) * unit,
                    y = (Math.floor(i / size) + 4.5) * unit;
                return context.getImageData(x, y, 1, 1).data[0] < 128 ? 1 : 0;
            });
        },
        matrix.size,
    );
    assert.deepEqual(pixels, Array.from(matrix.data));
    pass("19-01", "19-02");
    assert.match(await text(".location_directory"), /Map unavailable/);
    assert.deepEqual(
        await loc(".location_directory address").allTextContents(),
        ["Address 0", "Address 1", "Address 2"],
    );
    assert.deepEqual(
        await loc(".location_directory a").evaluateAll((els) =>
            els.map((e) => e.href),
        ),
        Array(3).fill(unavailable.actions[0].payload.url),
    );
    pass("25-01");
    for (const width of [320, 360, 390, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 768 });
        await page.clock.runFor(120);
        await fits(".legal");
        assert.match(await text(".legal"), /Required notice/);
    }
    await render([legal], {}, "am");
    assert.match(await text(".legal"), /ማስታወቂያ/);
    pass("20-02");
    download.actions = [];
    await render([download]);
    assert.match(await text(".app_download"), /Unavailable/);
    assert.doesNotMatch(await text(".app_download"), /installed|success/i);
    assert.equal(await loc(".app_download a,.app_download canvas").count(), 0);
    pass("19-03");
    const wide = module(18);
    wide.content.columns = repeat(wide.content.columns[0], 5);
    wide.content.rows[0].cells = Array(5).fill({ en: "Wide comparison value" });
    await page.setViewportSize({ width: 820, height: 760 });
    await render([wide]);
    await page.clock.runFor(120);
    const scroller = loc(".comparison_table div[tabindex]");
    await scroller.waitFor();
    assert.equal(await scroller.getAttribute("aria-label"), "Comparison");
    assert.equal(await loc("table th[scope=col]").count(), 5);
    assert.equal(await loc("table th[scope=row]").count(), 1);
    await scroller.focus();
    await key("ArrowRight");
    await page.clock.runFor(500);
    await page.waitForFunction(
        () =>
            document.querySelector(".comparison_table div[tabindex]")
                .scrollLeft > 0,
        undefined,
        { polling: 100 },
    );
    await fits("html");
    pass("18-03");

    const channel = module(16);
    Object.assign(channel.actions[0], {
        type: "telegram",
        payload: { username: "DemoExample", start: "qa_123-x" },
    });
    await render([channel]);
    assert.equal(
        await loc(".social_strip a").getAttribute("href"),
        "https://t.me/DemoExample?start=qa_123-x",
    );
    pass("16-01");
    const noContent = [module(8), module(9)];
    noContent[0].content.steps = [];
    noContent[1].content.items = [];
    await render(noContent);
    assert.equal(await loc(".step_guide,.faq").count(), 0);
    console.log("M08 and M09 hide empty sections");
    {
        const source = module(3),
            target = module(27);
        source.actions[0] = {
            ...source.actions[0],
            type: "open_dialog",
            target: "embed",
            payload: { node_id: target.id },
        };
        target.visibility = {
            enabled: true,
            devices: ["mobile"],
            locales: ["am"],
            ends_at: new Date(
                (await page.evaluate(() => Date.now())) + 8500,
            ).toISOString(),
            expiry_behavior: "message",
        };
        await page.setViewportSize({ width: 320, height: 800 });
        const localButton = loc(".icon_navigation button");
        const control = (state) =>
            loc(".icon_navigation button:" + state).waitFor();
        await render([source, target]);
        await control("disabled");
        await render([source, target], {}, "am");
        await control("enabled");
        await localButton.focus();
        await key("Enter");
        await loc(".popup dialog[open]").waitFor();
        await key("Escape");
        await page.clock.runFor(100);
        await focus(".icon_navigation button");
        await page.setViewportSize({ width: 1024, height: 800 });
        await page.clock.runFor(150);
        await control("disabled");
        await page.setViewportSize({ width: 320, height: 800 });
        await page.clock.runFor(150);
        await control("enabled");
        await page.clock.fastForward(9000);
        await control("disabled");
        source.actions[0].type = "scroll_to";
        target.visibility = { enabled: true };
        await render([source, target]);
        await control("enabled");
        await localButton.focus();
        await key("Enter");
        await focus(".popup");
        console.log(
            "B01 local destination PASS language, breakpoint, expiry, scroll and dialog focus",
        );
    }
    // Hold back real Chromium image requests to measure each reserved box.
    for (const layout of ["grid", "masonry", "carousel"]) {
        for (const lang of ["en", "am"]) {
            const m = module(11, layout);
            const asset = "pending-" + layout + "-" + lang;
            const item = m.content.items[0];
            item.caption = { en: "Ridge", am: "ተራራ" };
            item.image = { asset_id: asset, alt: item.caption, ratio: "1:1" };
            m.content.lightbox = true;
            m.visibility.ends_at = new Date(
                (await page.evaluate(() => Date.now())) + 10000,
            ).toISOString();
            let releaseImage;
            const ready = new Promise((resolve) => {
                releaseImage = resolve;
            });
            const delayed = "**/media/" + asset + "/*";
            await page.route(delayed, async (route) => {
                await ready;
                return route.fallback();
            });
            const media = { [asset]: variant };
            await page.setViewportSize({
                width: lang === "en" ? 1024 : 390,
                height: 800,
            });
            try {
                const pending = page.waitForRequest(delayed);
                const settings = {
                    theme: {
                        colors: {
                            text: "#f6f9ff",
                            surface: "#132042",
                            surface_alt: "#21365e",
                            background: "#101828",
                        },
                    },
                };
                await render([m], { media, settings }, lang);
                await pending;
                const photo = loc(".image_gallery .gallery-frame img").first();
                const target = loc(".image_gallery .thumbnail");
                const measure = () =>
                    photo.evaluate((img) => [
                        img.clientWidth,
                        img.clientHeight,
                    ]);
                const [w, h] = await measure();
                assert.ok(
                    w > 0 &&
                        h > 0 &&
                        Math.abs(w / h - (layout === "masonry" ? 2 : 1)) < 0.03,
                );
                assert.equal(await photo.getAttribute("loading"), "lazy");
                assert.equal(
                    await photo.evaluate((img) => img.complete),
                    false,
                );
                releaseImage();
                await photo.evaluate((img) => img.decode());
                assert.deepEqual(await measure(), [w, h]);
                await target.focus();
                await key("Enter");
                const modal = loc(".image_gallery dialog[open]");
                await modal.waitFor();
                assert.equal(
                    await modal.getAttribute("aria-label"),
                    item.caption[lang],
                );
                await focus(".image_gallery dialog button");
                const close = modal.locator("button");
                const ratios = [
                    await controlContrast(modal),
                    await controlContrast(close),
                ];
                await close.hover();
                ratios.push(await controlContrast(close));
                console.log(
                    layout,
                    lang,
                    "Dark dialog, focus and hover",
                    ratios,
                );
                await page.clock.fastForward(11000);
                await modal.waitFor({ state: "detached" });
                assert.equal(await loc(".image_gallery").count(), 0);
            } finally {
                releaseImage();
                await page.unroute(delayed);
            }
            delete m.visibility.ends_at;
            await page.route(delayed, (route) => route.abort());
            await render([m], { media }, lang);
            await loc(".gallery-frame [role=status]").waitFor();
            assert.equal(
                await loc(".image_gallery p").first().innerText(),
                item.caption[lang],
            );
            assert.ok(
                await loc(".gallery-frame").evaluate(
                    (frame) => frame.clientHeight > 0,
                ),
            );
            await page.unroute(delayed);
        }
    }
    pass("11-03");
    console.log(
        "Grid, masonry, carousel in en/am retained dimensions before and after decode, kept captions on delivery failure and closed on expiry.",
    );
    await render([{ ...gallery, content: { ...gallery.content, items: [] } }]);
    assert.equal(await loc(".image_gallery").count(), 0);
    // Exercise the real visitor bundle, including surfaces rendered in a
    // separate panel or top-layer dialog rather than on a single section.
    const backgrounds = catalog.flatMap((family, index) =>
        family.variants.map(({ key }) => {
            const draft = module(index + 1, key);
            draft.id += "_" + key;
            if (draft.type_key === "sticky_actions") draft.content.mobile_only = false;
            if (draft.type_key === "countdown") draft.content.ends_at = "2099-01-01T00:00:00Z";
            return draft;
        }),
    );
    const fill = (selector) =>
        loc(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const clear = "rgba(0, 0, 0, 0)";
    for (const [color, expected] of [
        ["transparent", clear],
        ["#19304d", "rgb(25, 48, 77)"],
    ]) {
        for (const draft of backgrounds) draft.style.background_color = color;
        await render(backgrounds, { settings: { theme: { colors: { background: "#f0f1f2" } } } });
        assert.equal(await fill(".cms"), "rgb(240, 241, 242)");
        const sections = loc(".cms > section");
        assert.equal(await sections.count(), 86);
        assert.deepEqual(await sections.evaluateAll((elements, expected) =>
            elements.filter((el) => getComputedStyle(el).backgroundColor !== expected)
                .map((el) => el.id), expected), []);
        for (const selector of [".hero .banner", ".banner_slider .banner"])
            assert.equal(await fill(selector), clear);
        for (const selector of [".popup.modal", ".popup.bottom_sheet", ".popup.side_drawer"]) {
            await loc(selector + " > button").press("Enter");
            await loc(selector + " > dialog[open]").waitFor();
            assert.equal(await fill(selector + " > dialog"), expected);
            await key("Escape");
        }
        assert.equal(await fill(".game_showcase .tile"), "rgb(255, 255, 255)");
        assert.equal(await fill(".faq .question"), "rgb(239, 243, 249)");
    }
    // A tab panel can have its own explicitly colored nested modules.
    const parent = module(17);
    const child = module(7);
    child.id = parent.children[0].id;
    child.style.background_color = "#318acc";
    child.content.design_preset = "wallet_levitation";
    parent.children[0] = child;
    for (const color of ["transparent", "#fafafa"]) {
        parent.style.background_color = color;
        await render([parent]);
        assert.equal(await fill(".tabs .payment_actions .kd-action"), "rgb(49, 138, 204)");
    }
    assert.deepEqual(errors, []);
    console.log("Module backgrounds: all 86 layouts, dialogs and nested modules PASS");
    const promo = module(4, "cards_grid");
    promo.content.items = repeat(promo.content.items[0], 4);
    promo.content.design_preset = "pocket";
    for (const item of promo.content.items) {
        item.summary = { en: "Same text", am: "ይዘት" };
        item.badge = { en: "Offer", am: "ስጦታ" };
        item.highlight_value = { en: "25", am: "25" };
        item.highlight_unit = { en: "%", am: "%" };
    }
    promo.style.typography = {
        title: { font_family: "serif", font_size: 22, font_weight: 700, text_color: "#235678" },
        body: { font_style: "italic", text_color: "#334556" },
        badge: { text_color: "#10afc7" },
        value: { font_family: "monospace", font_weight: 800 },
        unit: { font_size: 12, font_style: "normal" },
    };
    for (const lang of ["en", "am"]) {
        await render([promo], {}, lang);
        for (const [role, expected] of Object.entries({
            title: { fontFamily: "serif", fontSize: "22px", fontWeight: "700", color: "rgb(35, 86, 120)" },
            body: { fontStyle: "italic", color: "rgb(51, 69, 86)" },
            badge: { color: "rgb(16, 175, 199)" },
            value: { fontFamily: "monospace", fontWeight: "800" },
            unit: { fontSize: "12px", fontStyle: "normal" },
        })) {
            const matches = loc('[data-text-role="' + role + '"]');
            assert.equal(await matches.count(), 4, role);
            assert.ok(await matches.evaluateAll((els, expected) => els.every((el) =>
                Object.entries(expected).every(([key, value]) => getComputedStyle(el)[key] === value)
            ), expected), role);
        }
    }
    console.log("Independent typography on all promotion cards in English and Amharic PASS");
    console.log("Module interaction checks completed in Chromium");
    if (process.env.KEMER_OVERLAYS === "yes") {
        const { overlays } = await import("./overlays.mjs");
        await overlays({ page, render, module, loc, origin, pass });
    }
} finally {
    await browser.close();
}
