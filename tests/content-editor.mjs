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
const manual = process.argv[2] === "manual";
const { id, brand } = JSON.parse(
    execFileSync(
        "php",
        manual
            ? ["tests/seed-families.php", "manual-editor"]
            : ["tests/seed-staff.php", "content"],
        {
            input: JSON.stringify(manual ? users[0] : users),
            encoding: "utf8",
        },
    ),
);
const origin = process.env.KEMER_ORIGIN || "http://127.0.0.1:8000";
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
    await p
        .locator(manual ? ".canvas .leaderboard" : ".canvas .image_gallery")
        .first()
        .waitFor();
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
    p.setDefaultTimeout(30000);
    const inspector = p.locator(".inspector");
    const select = inspector.getByRole("combobox", {
        name: "Variant",
        exact: true,
    });
    const choices = manual
        ? {
              leaderboard: ["cards", "table", "podium"],
              results_feed: ["table", "list", "cards"],
              statistics: ["large", "tiles", "strip"],
              agent_directory: ["list", "cards", "featured"],
              location_directory: ["list", "cards", "map_list"],
              form: ["two_column", "stacked", "compact"],
              sticky_actions: ["floating", "bottom", "top"],
              popup: ["bottom_sheet", "modal", "side_drawer"],
          }
        : {
              image_gallery: ["carousel", "grid", "masonry"],
              video: ["poster", "player", "split"],
              announcement: ["ticker", "static", "dismissible"],
              countdown: ["card", "digits", "inline"],
              support_panel: ["compact", "large_card", "channel_grid"],
              social_strip: ["chips", "single_strip", "cards"],
              tabs: ["pills", "underline", "vertical"],
              comparison_table: ["table", "benefits", "cards"],
              app_download: ["compact", "split", "qr"],
              legal: ["links", "compact", "full"],
          };
    for (const [type, layouts] of Object.entries(choices)) {
        const section = p.locator(".canvas ." + type);
        if (type === "sticky_actions")
            await section.locator("a").first().click();
        else if (type === "popup") {
            await section.locator(":scope > button").click();
            await p.keyboard.press("Escape");
        } else
            await section
                .locator(
                    type === "announcement"
                        ? "p"
                        : type === "statistics"
                          ? "h3"
                          : "h2",
                )
                .first()
                .click();
        await inspectorTab(p, "Design");
        for (const variant of layouts) {
            await select.selectOption(variant);
            await p.locator(".canvas ." + type + "." + variant).waitFor();
        }
        await inspectorTab(p, "More");
        if (type === "image_gallery") {
            await inspector.getByLabel(/Lightbox/).check();
            await inspector.getByLabel(/Desktop columns/).fill("4");
            await inspectorTab(p, "Image");
            await inspector
                .getByLabel(/Alt text/)
                .first()
                .fill("");
            await saved(p);
            assert.deepEqual((await draft(p))[0].content.items[0].image.alt, {
                am: "እይታ",
            });
            await inspector
                .getByLabel(/Alt text/)
                .first()
                .fill("North ridge");
        }
        if (type === "video") {
            await inspectorTab(p, "Image");
            const track = inspector.getByLabel(/Captions/);
            const id = await track.inputValue();
            assert.ok(id);
            await track.selectOption("");
            await saved(p);
            assert.deepEqual(
                Object.keys((await draft(p))[1].content.captions),
                ["am"],
            );
            await track.selectOption(id);
            await inspectorTab(p, "More");
            await inspector.getByLabel(/Loop/).check();
        }
        if (type === "sticky_actions")
            await inspector.getByLabel(/Offset px/).fill("12");
        if (type === "location_directory") {
            await inspectorTab(p, "Content");
            await inspector
                .getByLabel(/Address/)
                .first()
                .fill("New trail road");
        }
        if (type === "form") {
            await inspectorTab(p, "Content");
            await inspector
                .getByLabel(/Submit label/)
                .first()
                .fill("Send feedback");
        }
        if (type === "leaderboard")
            await inspector.getByLabel(/Max rows/).fill("4");
        if (type === "results_feed")
            await inspector.getByLabel(/Show amount/).check();
        if (type === "statistics") {
            await inspectorTab(p, "Motion");
            await inspector.getByLabel(/Animate/).check();
        }
        if (type === "agent_directory")
            await inspector.getByLabel(/Page size/).fill("3");
        if (type === "popup")
            await inspector.getByLabel(/Frequency hours/).fill("2");
        if (type === "tabs")
            await inspector
                .getByLabel(/^Initial tab id/)
                .selectOption({ index: 2 });
        if (type === "comparison_table") {
            await inspectorTab(p, "Content");
            await inspector
                .getByRole("button", { name: "Move up", exact: true })
                .nth(1)
                .click();
            await inspector.getByLabel("Alternative · en").fill("Five miles");
        }
        if (type === "app_download") {
            await inspectorTab(p, "Content");
            await inspector.getByLabel(/^Platform label/).fill("Offline guide");
        }
        if (type === "legal") {
            await inspectorTab(p, "Content");
            await inspector
                .locator(".rich-body textarea")
                .first()
                .fill("Always use marked paths.");
        }
        if (type === "announcement")
            await inspector.getByLabel(/Persistence hours/).fill("3");
        if (type === "countdown")
            await inspector.getByLabel(/Show days/).uncheck();
        if (type === "support_panel" || type === "social_strip") {
            await inspectorTab(p, "Content");
            await inspector
                .getByLabel(/^Heading/)
                .first()
                .fill(type === "support_panel" ? "Ask a guide" : "Route news");
        }
        await saved(p);
        const item = (await draft(p)).find((n) => n.type_key === type);
        assert.equal(item.variant, layouts.at(-1));
        console.log(
            type,
            "Studio selected",
            layouts.join(", "),
            "and read back",
            item.variant,
        );
    }
    if (manual) {
        const [rank, results, stats, directory, popup] = await draft(p);
        assert.equal(rank.content.max_rows, 4);
        assert.equal(results.content.show_amount, true);
        assert.equal(stats.content.animate, true);
        assert.equal(directory.content.page_size, 3);
        assert.equal(popup.content.frequency_hours, 2);
        const [places, form, bar] = (await draft(p)).slice(5);
        assert.equal(places.content.locations[0].address.en, "New trail road");
        assert.equal(form.content.submit_label.en, "Send feedback");
        assert.equal(bar.content.offset_px, 12);
    } else {
        const [images, video, notice, clock, help, social] = await draft(p);
        assert.equal(images.content.desktop_columns, 4);
        assert.equal(images.content.lightbox, true);
        assert.deepEqual(images.content.items[0].image.alt, {
            am: "እይታ",
            en: "North ridge",
        });
        assert.ok(
            video.content.loop &&
                video.content.captions.am &&
                video.content.captions.en,
        );
        assert.equal(notice.content.dismissible, true);
        assert.equal(notice.content.persistence_hours, 3);
        assert.equal(clock.content.show_days, false);
        assert.equal(help.content.heading.en, "Ask a guide");
        assert.equal(social.content.heading.en, "Route news");
        const [tabs, table, download, legal] = (await draft(p)).slice(6);
        assert.equal(tabs.content.initial_tab_id, tabs.content.tabs[1].id);
        assert.equal(table.content.columns[0].id, "alt");
        assert.deepEqual(table.content.rows[0].cells, [
            { en: "Five miles", am: "አራት ማይል" },
            { en: "Example cell" },
        ]);
        assert.equal(download.content.show_qr, true);
        assert.equal(
            legal.content.body.en.children[0].children[0].text,
            "Always use marked paths.",
        );
    }
    await p.reload();
    await button(p, "Open").click();
    for (const [type, layouts] of Object.entries(choices))
        await p.locator(".canvas ." + type + "." + layouts.at(-1)).waitFor();
    await button(p, "Preview").click();
    const preview = await p
        .getByRole("link", { name: /Open private snapshot/ })
        .getAttribute("href");
    const copy = p;
    await copy.goto(new URL(preview, origin).href);
    for (const [type, layouts] of Object.entries(choices))
        await copy.locator(".cms ." + type + "." + layouts.at(-1)).waitFor();
    if (manual) {
        assert.match(
            await copy.locator(".location_directory").innerText(),
            /Map unavailable/,
        );
        assert.equal(
            await copy.locator("address").innerText(),
            "New trail road",
        );
        assert.ok(
            await copy
                .getByRole("button", { name: "Send feedback" })
                .isDisabled(),
        );
        assert.equal(await copy.locator(".sticky_actions a").count(), 1);
        assert.equal(await copy.locator(".leaderboard .tile").count(), 4);
        const payload = await copy.locator("#data").textContent();
        assert.ok(payload.includes("Walker 1") && !payload.includes("W***1"));
        assert.match(
            await copy.locator(".results_feed").innerText(),
            /1.00 ETB/,
        );
        assert.equal(await copy.locator(".agent_directory .tile").count(), 3);
        await copy.goto(origin + "/p/" + id);
        await copy.locator(".leaderboard.table .tile").first().waitFor();
        assert.equal(await copy.locator(".leaderboard .tile").count(), 7);
        console.log(
            "PASS manual data and popup settings persisted, private preview matched chosen layouts and live retained previous settings.",
        );
    } else {
        assert.equal(
            await copy
                .locator(".image_gallery .thumbnail img")
                .getAttribute("alt"),
            "North ridge",
        );
        assert.ok(
            await copy.locator("video").evaluate((el) => el.paused && el.loop),
        );
        assert.match(
            await copy.locator(".comparison_table").innerText(),
            /Alternative · Five miles/,
        );
        assert.match(
            await copy.locator(".legal").innerText(),
            /Always use marked paths/,
        );
        assert.equal(await copy.locator(".app_download canvas").count(), 1);
        await copy.goto(origin + "/p/" + id);
        await copy.locator(".image_gallery.grid").waitFor();
        assert.equal(
            await copy.locator(".image_gallery img").getAttribute("alt"),
            "View",
        );
        assert.equal(await copy.locator(".announcement button").count(), 0);
        console.log(
            "PASS draft reload and private snapshot matched all ten chosen layouts. Localized image text and caption edits kept the other language. Live page retained previous settings.",
        );
    }
} finally {
    await browser.close();
}
