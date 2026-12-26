import { activeBanner, applyBanner, bannerOptions } from "../resources/js/banner-options.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Page } from "../resources/js/render.tsx";
import {
    hasPresentation,
    presentation,
} from "../resources/js/design-renderer.tsx";
import { node, modules, label, moduleName } from "../resources/js/model.ts";
import { textRoles, textStyles } from "../resources/js/typography.ts";
import { fastGames } from "../resources/js/bundled-icons.ts";
import {
    fillMissingSampleImages,
    populate,
} from "../resources/js/gallery-content.ts";
import {
    designGroups,
    designFamilies,
    designGroup,
    moduleAnimations,
    promotionPresets,
    sampleSnapshot,
} from "../resources/js/starter-content.ts";

const render = (draft, props = {}) =>
    renderToStaticMarkup(
        React.createElement(Page, {
            lang: "en",
            select: () => {},
            snapshot: { document: { nodes: [draft] } },
            ...props,
        }),
    );

test("M03 keeps the supplied Fast Games order and artwork in every card design and layout", () => {
    const names = [
        "Zeppelin", "Minesweeper", "Chicken Road", "Aviator", "Ninja Crash",
        "Aviatrix", "JetX", "Hi Lo", "Crash", "Crasher", "Rocketon", "PlinkoX",
        "Maestro", "JetX3", "Cash Show", "Fish Road", "Turbo Mines", "Penalty",
        "Keno Express", "Jungle Wheel",
    ];
    assert.deepEqual(fastGames.map((game) => game.name), names);
    assert.equal(new Set(fastGames.map((game) => game.src)).size, 19);
    assert.equal(fastGames[8].src, fastGames[9].src);
    assert.deepEqual(fastGames.filter((g) => g.still).map((g) => g.name), ["Zeppelin", "Aviator"]);
    for (const { src, still } of fastGames) {
        for (const file of [src, still].filter(Boolean)) {
            assert.match(file, /^\/design-presets\/fast-games\/[a-z0-9-]+\.(webp|gif)$/);
            assert.ok(fs.statSync("public" + file).size > 0);
        }
    }
    const group = designGroup("icon_navigation");
    for (const variant of ["rail", "grid", "pill"]) {
        for (const design of ["standard", ...group.designs.map((d) => d.key)]) {
            const draft = node("icon_navigation", variant, design);
            for (const lang of ["en", "am"]) {
                const html = render(draft, { lang });
                assert.deepEqual(draft.content.items.map((item) => item.label[lang]), names);
                const sources = Array.from(html.matchAll(/<img[^>]+src="([^"]+)"/g), (m) => m[1]);
                // Custom flip-capable cards have a second copy on the reverse face.
                const expected = fastGames.flatMap(({ src }) =>
                    design === "standard" ? [src] : [src, src],
                );
                assert.deepEqual(sources, expected, [variant, design, lang].join("/"));
                assert.match(html, /prefers-reduced-motion: reduce/);
            }
        }
    }
});

test("M03 always applies module design, motion and image shape to every existing card", () => {
    for (const variant of ["rail", "grid", "pill"]) {
        const draft = node("icon_navigation", variant, "flip_cards", "swing");
        draft.content.image_treatment = "full_image";
        const first = draft.content.items[0];
        Object.assign(first, {design_preset: "soft_pulse", animation_style: "none", image_treatment: "circle"});
        const original = structuredClone(draft);
        const html = render(draft, { select: undefined });
        assert.equal((html.match(/data-design="flip_cards" data-motion="swing"/g) || []).length, 20);
        assert.equal((html.match(/kd-treatment-full_image/g) || []).length, 20);
        assert.deepEqual(draft, original);
        assert.equal(hasPresentation("icon_navigation", {items: [first]}), false);
        assert.doesNotMatch(html, /kd-controls|data-kd-play/);
    }
});

test("every standalone module can show the host through its background without clearing a page", () => {
    const settings = { theme: { colors: { background: "#082638" } } };
    const output = (document) =>
        render(document, { select: undefined, snapshot: { document, settings } });
    const root = (html) => html.slice(0, html.indexOf(">"));
    let count = 0;
    for (const family of modules) {
        const draft = JSON.parse(fs.readFileSync(
            `contracts/examples/modules/${family.id}_${family.type_key}.json`, "utf8",
        ));
        if (family.id === "M14") draft.content.ends_at = "2099-01-01T00:00:00Z";
        for (const { key } of family.variants) {
            draft.variant = key;
            const name = family.id + "/" + key;
            draft.style = {};
            assert.match(root(output(draft)), /background-color:#082638/, name);
            draft.style.background_color = "transparent";
            const live = output(draft);
            assert.match(root(live), /background-color:transparent/, name);
            assert.doesNotMatch(root(live), /data-standalone/, name);
            assert.match(live, /data-module-background="transparent"/, name);
            assert.match(root(output({ nodes: [draft] })), /background-color:#082638/, name);
            count++;
        }
    }
    assert.equal(count, 86);
});

test("explicit navigation text color overrides automatic contrast", () => {
    const draft = node("icon_navigation", "rail", "flip_cards");
    draft.style = { background_color: "transparent" };
    const settings = {theme: { colors: {background: "#ff0000"} }};
    const output = (document) => render(draft, {select: undefined, snapshot: {document, settings}});
    assert.match(output(draft), /<div style="[^"]*background-color:transparent" class="cms"/);
    assert.match(output({nodes: [draft]}), /background-color:#ff0000/);
    assert.match(output(draft), /data-module-background="transparent"/);
    draft.style = { background_color: "#eeeeee" };
    assert.match(output(draft), /color:#000000;background-color:#eeeeee/);
    draft.style.text_color = "#101935";
    assert.match(output(draft), /color:#101935;background-color:#eeeeee/);
});

test("M03 resolves only registered artwork and retains uploaded icons and glyphs", () => {
    const draft = node("icon_navigation", "rail", "flip_cards");
    const [game, glyph, uploaded, invalid] = draft.content.items;
    glyph.icon = { source: "bundled", key: "heart" };
    uploaded.icon = {
        source: "asset", media: { kind: "icon", asset_id: "custom", decorative: true },
    };
    invalid.icon = { source: "bundled", key: "https://untrusted.example/icon.png" };
    draft.content.items = [glyph, game, uploaded, invalid];
    const snapshot = {
        document: draft,
        media: { custom: [{ width: 128, height: 128, file: "custom.webp" }] },
    };
    const html = render(draft, { snapshot });
    assert.match(html, /♥/);
    assert.match(html, /\/fast-games\/zeppelin.webp/);
    assert.match(html, /\/media\/custom\/custom.webp/);
    assert.doesNotMatch(html, /untrusted|chicken-road|aviator\.gif|stadium\.webp/);
});

test("all twelve previously unillustrated standard gallery layouts show the supplied landscape in both languages", () => {
    const selected = ["M04", "M08", "M19", "M27"];
    let layouts = 0;
    for (const family of modules.filter((family) =>
        selected.includes(family.id),
    )) {
        const original = JSON.parse(
            fs.readFileSync(
                `contracts/examples/modules/${family.id}_${family.type_key}.json`,
                "utf8",
            ),
        );
        const before = structuredClone(original);
        for (const variant of family.variants) {
            const sample = structuredClone(original);
            sample.variant = variant.key;
            const datasets = populate(
                sample,
                Date.parse("2026-12-25T12:00:00Z"),
            );
            const illustrated =
                family.id === "M04"
                    ? sample.content.items
                    : family.id === "M08"
                      ? sample.content.steps
                      : [sample.content];
            for (const item of illustrated) {
                assert.equal(item.image.kind, "image");
                assert.equal(Object.hasOwn(item.image, "asset_id"), false);
            }
            for (const lang of ["en", "am"]) {
                const html = render(sample, {
                    lang,
                    snapshot: {
                        document: sample,
                        datasets,
                        sampleArtwork: true,
                    },
                });
                assert.equal(
                    (
                        html.match(
                            /<img\b[^>]*src="\/sample-landscape\.svg"/g,
                        ) || []
                    ).length,
                    illustrated.length,
                    `${family.id}/${variant.key}/${lang}`,
                );
                assert.ok(
                    html.includes(`alt="${illustrated[0].image.alt[lang]}"`),
                );
                assert.ok(!html.includes("Choose ready media"));
            }
            layouts++;
        }
        assert.deepEqual(
            original,
            before,
            "Only the gallery clone is populated",
        );
    }
    assert.equal(layouts, 12);
});

test("gallery gap filling preserves exact existing image references, icons and mapped promotion artwork", () => {
    for (const type of [
        "promotion_collection",
        "step_guide",
        "app_download",
        "popup",
    ]) {
        const image = {
            asset_id: "existing-ready-image",
            kind: "image",
            decorative: false,
            alt: { en: "Retained English alt", am: "የተጠበቀ አማርኛ" },
            fit: "contain",
            focal_point: { x: 0.2, y: 0.7 },
        };
        const icon = { source: "bundled", key: "information" };
        const existing = { image, icon };
        const missing = { image: null };
        const mapped = { artwork_preset: "cashback", icon };
        const content =
            type === "promotion_collection"
                ? { items: [existing, missing, mapped] }
                : type === "step_guide"
                  ? { steps: [existing, missing, mapped] }
                  : existing;
        const sample = { type_key: type, content };
        const imageBefore = structuredClone(image);
        fillMissingSampleImages(sample);
        assert.equal(existing.image, image);
        assert.deepEqual(existing.image, imageBefore);
        assert.equal(existing.icon, icon);
        if (content !== existing) {
            assert.equal(missing.image.kind, "image");
            assert.equal(Object.hasOwn(missing.image, "asset_id"), false);
            assert.equal(mapped.image, undefined);
            assert.equal(mapped.artwork_preset, "cashback");
            assert.equal(mapped.icon, icon);
        }
    }
});

test("all 86 picker and new-draft sample mappings stay unchanged by gallery gap filling", () => {
    let layouts = 0;
    for (const family of modules) {
        for (const variant of family.variants) {
            const draft = node(family.type_key, variant.key);
            const before = structuredClone(draft);
            fillMissingSampleImages(draft);
            assert.deepEqual(draft, before, `${family.id}/${variant.key}`);
            layouts++;
        }
    }
    assert.equal(layouts, 86);
});

test("a reusable brand logo never inserts a header or changes unplaced legacy module output", () => {
    const originalNow = Date.now;
    Date.now = () => 1798240000000;
    try {
        for (const family of modules) {
            const sample = JSON.parse(
                fs.readFileSync(
                    `contracts/examples/modules/${family.id}_${family.type_key}.json`,
                    "utf8",
                ),
            );
            for (const variant of family.variants) {
                sample.variant = variant.key;
                for (const lang of ["en", "am"]) {
                    const snapshot = {
                        document: { nodes: [sample] },
                        settings: {
                            theme: {
                                font_family: ["Arial"],
                                max_content_width_px: 1200,
                            },
                        },
                    };
                    const before = render(sample, { lang, snapshot });
                    const branded = structuredClone(snapshot);
                    branded.settings.theme.logo = {
                        asset_id: "brand-logo",
                        kind: "image",
                        decorative: false,
                        alt: { en: "Brand logo", am: "የብራንድ አርማ" },
                    };
                    branded.media = {
                        "brand-logo": [
                            {
                                file: 1,
                                width: 160,
                                height: 80,
                                type: "image/png",
                            },
                        ],
                    };
                    assert.equal(
                        render(sample, { lang, snapshot: branded }),
                        before,
                        `${family.id}/${variant.key}/${lang}`,
                    );
                }
            }
        }
    } finally {
        Date.now = originalNow;
    }
});

test("opt-in brand corners affect only default page and ordinary module surfaces with explicit overrides winning", () => {
    const draft = JSON.parse(
        fs.readFileSync(
            "contracts/examples/modules/M10_rich_text.json",
            "utf8",
        ),
    );
    const snapshot = {
        document: { nodes: [draft], settings: {} },
        settings: { theme: {} },
    };
    const outer = (html) => html.match(/<div[^>]*class="cms"[^>]*>/)[0];
    const section = (html) => html.match(/<section\b[^>]*>/)[0];
    assert.ok(!outer(render(draft, { snapshot })).includes("border-radius"));
    assert.ok(!section(render(draft, { snapshot })).includes("border-radius"));
    for (const radius of [0, 8, 16, 24]) {
        snapshot.settings.theme.corner_radius_px = radius;
        const html = render(draft, { snapshot });
        assert.ok(
            outer(html).includes(
                `border-radius:${radius}${radius ? "px" : ""}`,
            ),
        );
        assert.ok(
            section(html).includes(
                `border-radius:${radius}${radius ? "px" : ""}`,
            ),
        );
    }
    snapshot.document.settings.theme_overrides = { radius: "medium" };
    let html = render(draft, { snapshot });
    assert.ok(outer(html).includes("border-radius:10px"));
    assert.ok(section(html).includes("border-radius:10px"));
    draft.style.radius = "none";
    html = render(draft, { snapshot });
    assert.ok(section(html).includes("border-radius:0"));
    draft.responsive.mobile = { radius: "large" };
    assert.ok(
        section(render(draft, { snapshot })).includes("border-radius:20px"),
    );
    delete snapshot.settings.theme.corner_radius_px;
    delete draft.style.radius;
    delete draft.responsive.mobile;
    assert.ok(
        outer(render(draft, { snapshot })).includes("border-radius:10px"),
    );
    assert.ok(
        !section(render(draft, { snapshot })).includes("border-radius"),
        "legacy page overrides must not suddenly restyle all modules",
    );

    for (const selected of [
        node("promotion_collection", "cards_carousel", "neon", "float"),
        node("popup"),
        node("sticky_actions"),
    ]) {
        const plain = {
            document: { nodes: [selected] },
            settings: { theme: {} },
        };
        const radius = structuredClone(plain);
        radius.settings.theme.corner_radius_px = 24;
        const moduleMarkup = (markup) =>
            markup.slice(
                markup.indexOf("<section"),
                markup.lastIndexOf("</section>") + 10,
            );
        assert.equal(
            moduleMarkup(render(selected, { snapshot: radius })),
            moduleMarkup(render(selected, { snapshot: plain })),
            selected.type_key,
        );
    }
});

test("the brand image is displayed only after an explicit ordinary media-field placement", () => {
    const draft = node("hero", "image_left");
    const logo = {
        asset_id: "brand-logo",
        kind: "image",
        decorative: false,
        fit: "contain",
        alt: { en: "Brand logo", am: "የብራንድ አርማ" },
    };
    const snapshot = {
        document: { nodes: [draft] },
        settings: { theme: { logo } },
        media: {
            "brand-logo": [
                { file: 1, width: 160, height: 80, type: "image/png" },
            ],
        },
    };
    assert.ok(!render(draft, { snapshot }).includes("/media/brand-logo/1"));
    draft.content.image = structuredClone(logo);
    for (const lang of ["en", "am"]) {
        const html = render(draft, { lang, snapshot });
        assert.ok(html.includes("/media/brand-logo/1"));
        assert.ok(html.includes(`alt="${logo.alt[lang]}"`));
        assert.ok(html.includes("object-fit:contain"));
    }
});

for (const group of designFamilies) {
    test(
        group.module_id +
            " independently renders every approved design/motion combination",
        () => {
            for (const design of group.designs) {
                for (const motion of group.animations) {
                    const draft = node(
                        group.type_key,
                        group.variant,
                        design.key,
                        motion.key,
                    );
                    const html = render(draft);
                    assert.ok(
                        html.includes(`data-design="${design.key}"`),
                        `${design.key}/${motion.key}`,
                    );
                    assert.ok(
                        html.includes(`data-motion="${motion.key}"`),
                        `${design.key}/${motion.key}`,
                    );
                    assert.ok(html.includes('data-custom-design="true"'));
                    assert.ok(!html.includes("NaN"));
                }
            }
        },
    );
}

test("per-card design and animation overrides inherit independently and accept explicit none", () => {
    const draft = node(
        "promotion_collection",
        "cards_carousel",
        "neon",
        "float",
    );
    draft.content.items = draft.content.items.slice(0, 4);
    draft.content.items[0].design_preset = "ticket";
    draft.content.items[1].animation_style = "none";
    draft.content.items[2].design_preset = null;
    draft.content.items[2].animation_style = "shine";
    draft.content.items[3].design_preset = "standard";
    draft.content.items[3].animation_style = null;
    const markup = render(draft);
    const options = [
        ...markup.matchAll(/data-design="([^"]+)" data-motion="([^"]+)"/g),
    ].map((m) => m.slice(1));
    assert.deepEqual(options, [
        ["ticket", "float"],
        ["neon", "none"],
        ["neon", "shine"],
        ["standard", "float"],
    ]);
    assert.deepEqual(
        presentation("promotion_collection", draft.content, {
            design_preset: "not-a-preset",
            animation_style: "not-a-motion",
        }),
        {
            design: "standard",
            motion: "none",
            treatment: "circle",
        },
    );
});

test("absent presentation fields preserve ordinary registered rendering", () => {
    for (const group of designFamilies) {
        const file = `contracts/examples/modules/${group.module_id}_${group.type_key}.json`;
        const draft = JSON.parse(fs.readFileSync(file, "utf8"));
        draft.variant = group.variant;
        delete draft.content.design_preset;
        delete draft.content.animation_style;
        if (group.collection)
            for (const item of draft.content[group.collection] || []) {
                delete item.design_preset;
                delete item.animation_style;
                delete item.artwork_preset;
            }
        assert.equal(hasPresentation(group.type_key, draft.content), false);
        assert.ok(!render(draft).includes("data-custom-design"));
    }
});

test("each requested promotion remains visible and has its bundled artwork in both languages", () => {
    for (const design of ["neon", "ticket", "depth", "panorama", "pocket"]) {
        const draft = node(
            "promotion_collection",
            "cards_carousel",
            design,
            "shine",
        );
        draft.content.autoplay = false;
        for (const lang of ["en", "am"]) {
            const html = render(draft, { lang });
            assert.equal((html.match(/data-promotion=/g) || []).length, 13);
            assert.equal(
                (html.match(/class="kd-promo-atlas"/g) || []).length,
                13,
            );
            for (const preset of promotionPresets)
                assert.ok(html.includes(preset.title));
            assert.ok(html.includes("first-promotions.webp"));
            assert.ok(html.includes("expanded-promotions.webp"));
            if (lang === "am") {
                assert.ok(html.includes("ስንት ብር"));
                assert.ok(html.includes("ከመደቦ"));
            }
        }
    }
});

test("Pocket Tiles presents all thirteen original cards once with each independent motion and numbered captions", () => {
    const motions = designGroup("promotion_collection").animations;
    assert.equal(motions.length, 5);
    for (const { key } of motions) {
        const draft = node("promotion_collection", "cards_carousel", "pocket", key);
        for (const lang of ["en", "am"]) {
            const html = render(draft, { lang });
            assert.equal((html.match(/data-design="pocket"/g) || []).length, 13);
            assert.equal((html.match(new RegExp(`data-motion="${key}"`, "g")) || []).length, 13);
            assert.equal((html.match(/data-promotion=/g) || []).length, 13);
            assert.equal((html.match(/class="kd-promo-index"/g) || []).length, 13);
            assert.equal((html.match(/class="kd-promo-kicker"/g) || []).length, 13);
            for (let i = 0; i < promotionPresets.length; i++) {
                assert.ok(html.includes(`${String(i + 1).padStart(2, "0")} / 13`));
                assert.ok(html.includes(promotionPresets[i].kicker));
            }
            assert.ok(!html.includes("aria-hidden=\"true\" inert"));
        }
    }
});

test("Pocket Tiles numbering follows visible promotions and per-card design overrides remain independent", () => {
    const draft = node("promotion_collection", "cards_carousel", "pocket", "shine");
    draft.content.items = draft.content.items.slice(0, 4);
    draft.content.items[0].design_preset = "depth";
    draft.content.items[0].animation_style = "cascade";
    draft.content.items[1].ends_at = "2001-01-01T00:00:00Z";
    draft.content.items[2].design_preset = "panorama";
    draft.content.items[2].animation_style = "tilt";
    const html = render(draft);
    const options = [...html.matchAll(/data-design="([^"]+)" data-motion="([^"]+)"/g)]
        .map((match) => match.slice(1));
    assert.deepEqual(options, [["depth", "cascade"], ["panorama", "tilt"], ["pocket", "shine"]]);
    assert.equal((html.match(/class="kd-promo-index"/g) || []).length, 1);
    assert.ok(html.includes("03 / 03"));
    assert.ok(!html.includes("04 / 04"));
    assert.ok(!html.includes("2 Million Birr Daily Gifts"));
});

test("Pocket Tiles uses editor-selected images and existing focal and fit settings ahead of sample artwork", () => {
    const draft = node("promotion_collection", "cards_carousel", "pocket", "shine");
    draft.content.items = [draft.content.items[0]];
    draft.content.items[0].image = {
        asset_id: "pocket-upload",
        alt: { en: "Custom campaign", am: "የእኔ ዘመቻ" },
        focal_point: { x: 0.25, y: 0.75 },
        fit: "contain",
        ratio: "4:3",
    };
    for (const lang of ["en", "am"]) {
        const html = render(draft, {
            lang,
            snapshot: {
                document: { nodes: [draft] },
                media: { "pocket-upload": [{ file: "campaign.webp", width: 800, height: 600 }] },
            },
        });
        assert.ok(html.includes("/media/pocket-upload/campaign.webp"));
        assert.ok(html.includes(`alt="${draft.content.items[0].image.alt[lang]}"`));
        assert.ok(html.includes("object-fit:contain"));
        assert.ok(html.includes("object-position:25% 75%"));
        assert.ok(!html.includes('class="kd-promo-atlas"'));
        assert.ok(html.includes("01 / 01"));
    }
});

test("bundled sample artwork fills visual starters without replacing uploaded media", () => {
    for (const type of [
        "hero",
        "banner_slider",
        "image_gallery",
        "game_showcase",
        "video",
        "app_download",
        "popup",
    ]) {
        const draft = node(type);
        assert.ok(render(draft).includes("/design-presets/stadium.webp"), type);
    }
    const draft = node(
        "promotion_collection",
        "cards_carousel",
        "ticket",
        "none",
    );
    draft.content.items = [draft.content.items[0]];
    draft.content.items[0].image = {
        asset_id: "uploaded",
        alt: { en: "Uploaded artwork" },
        focal_point: { x: 0.2, y: 0.7 },
        fit: "contain",
        ratio: "16:9",
    };
    const markup = render(draft, {
        snapshot: {
            document: { nodes: [draft] },
            media: {
                uploaded: [{ file: "image.webp", width: 800, height: 450 }],
            },
        },
    });
    assert.ok(markup.includes("/media/uploaded/image.webp"));
    assert.ok(markup.includes('alt="Uploaded artwork"'));
    assert.ok(markup.includes("object-fit:contain"));
    assert.ok(markup.includes("object-position:20% 70%"));
    assert.ok(!markup.includes('class="kd-promo-atlas"'));
});

test("editor samples retain labels without creating destinations and colors remain available", () => {
    const draft = node("payment_actions", "compact_strip", "card_fan", "depth");
    draft.style = {
        background_color: "#204030",
        text_color: "#fffccc",
        accent_color: "#66aa77",
    };
    const markup = render(draft);
    assert.ok(markup.includes("Deposit"));
    assert.ok(markup.includes("Choose a destination"));
    assert.ok(!markup.includes("href="));
    assert.ok(markup.includes("--kd-bg:#204030"));
    assert.ok(markup.includes("--kd-ink:#fffccc"));
    assert.ok(markup.includes("--kd-accent:#66aa77"));
});

test("auto rails keep one original actionable card set without inert duplicates", () => {
    const draft = node(
        "promotion_collection",
        "cards_carousel",
        "neon",
        "slide",
    );
    draft.content.autoplay = true;
    const html = render(draft);
    assert.equal((html.match(/role="listitem"/g) || []).length, 13);
    assert.equal((html.match(/data-promotion=/g) || []).length, 13);
    assert.ok(!html.includes("kd-duplicate"));
    assert.ok(!html.includes("inert"));
    assert.ok(html.includes("Pause"));
    const live = render(draft, {select: undefined});
    assert.doesNotMatch(live, /kd-controls|data-kd-play|Pause|13 cards/);
    assert.equal((live.match(/data-promotion=/g) || []).length, 13);
});

test("countdown motion has real current and prior digit layers and a stable deadline", () => {
    const draft = node("countdown", "inline", "split_flap", "roll");
    const markup = render(draft);
    assert.ok(markup.includes("kd-digit-current"));
    assert.ok(markup.includes("kd-digit-old"));
    assert.ok(markup.includes(`dateTime="${draft.content.ends_at}"`));
    assert.ok(markup.includes('aria-live="off"'));
});

test("numbered family display names keep one prefix and stable catalogue identifiers", () => {
    assert.equal(modules.length, 28);
    assert.equal(
        modules.reduce((sum, m) => sum + m.variants.length, 0),
        86,
    );
    const edited = { M03: 1, M07: 2, M14: 3, M16: 4, M28: 5, M04: 6, M15: 7 };
    for (const family of modules) {
        assert.ok(family.name.startsWith(String(edited[family.id] || 1) + ". "));
        assert.doesNotMatch(family.name, /^\d+\. \d+\. /);
        assert.equal(moduleName(family), family.name);
        assert.equal(moduleName(family.id), family.name);
        assert.equal(moduleName(family.type_key), family.name);
        assert.equal(label(family.type_key), family.name);
    }
    assert.equal(label("publication-history"), "Publication history");
    assert.equal(moduleName("section"), "Section");
});

test("contact banners reuse approved social designs without losing service hours or response notes", () => {
    const contact = designFamilies.find((g) => g.type_key === "support_panel");
    const social = designGroups.find((g) => g.type_key === "social_strip");
    assert.equal(contact.source_type_key, "social_strip");
    assert.equal(contact.collection, "channels");
    assert.equal(contact.variant, "large_card");
    assert.deepEqual(contact.designs, social.designs);
    assert.deepEqual(contact.animations, social.animations);
    for (const lang of ["en", "am"]) {
        const draft = node(
            "support_panel",
            "large_card",
            "message_lift",
            "messages",
        );
        draft.content.channels[0].hours = {
            en: "Monday–Friday 09:00–17:00",
            am: "ከሰኞ እስከ አርብ",
        };
        draft.content.response_note = {
            en: "Response times vary by channel.",
            am: "የመልስ ጊዜዎች ይለያያሉ።",
        };
        draft.content.channels[1].design_preset = "signal_ripple";
        draft.content.channels[1].animation_style = "none";
        const html = render(draft, { lang });
        assert.ok(html.includes('data-design-family="support_panel"'));
        assert.ok(html.includes('class="kd-frame kd-action kd-social_strip"'));
        assert.ok(
            html.includes('data-design="message_lift" data-motion="messages"'),
        );
        assert.ok(
            html.includes('data-design="signal_ripple" data-motion="none"'),
        );
        assert.ok(html.includes(draft.content.channels[0].hours[lang]));
        assert.ok(html.includes(draft.content.response_note[lang]));
    }
});

test("all original families expose five opt-in motions while standard output stays unchanged", () => {
    const generic = modules.filter(
        (family) => designGroup(family.type_key)?.motion_only,
    );
    assert.equal(generic.length, 21);
    assert.deepEqual(
        moduleAnimations.map((motion) => motion.key),
        ["slide", "float", "cascade", "tilt", "shine"],
    );
    for (const family of generic) {
        const group = designGroup(family.type_key);
        assert.equal(group.designs.length, 0);
        const base = node(family.type_key);
        for (const lang of ["en", "am"]) {
            const unconfigured = render(base, { lang });
            assert.ok(!unconfigured.includes("data-module-motion"), family.id);
            const none = structuredClone(base);
            none.content.animation_style = "none";
            assert.equal(
                render(none, { lang }),
                unconfigured,
                family.id + " explicit none",
            );
            for (const animation of moduleAnimations) {
                const draft = structuredClone(base);
                draft.content.animation_style = animation.key;
                assert.equal(
                    hasPresentation(family.type_key, draft.content),
                    false,
                );
                const html = render(draft, { lang });
                assert.ok(
                    html.includes('data-module-motion="' + animation.key + '"'),
                    family.id + " " + animation.key,
                );
                assert.ok(
                    !html.includes('data-custom-design="true"'),
                    family.id,
                );
                assert.equal(
                    (html.match(/<section/g) || []).length,
                    (unconfigured.match(/<section/g) || []).length,
                );
                const restored = html
                    .replace(/ data-module-motion="[^"]+"/g, "")
                    .replace(/ data-module-motion-paused="[^"]+"/g, "");
                assert.equal(
                    restored,
                    unconfigured,
                    family.id + " motion preserves DOM " + animation.key,
                );
            }
        }
    }
});

test("Every layout exposes its own text roles and applies validated type settings without rewriting its data", () => {
    const catalogue = JSON.parse(fs.readFileSync("contracts/module_catalogue.json", "utf8"));
    const names = new Set(catalogue.common_settings.style.typography.roles);
    const used = new Set();
    const overrides = {
        font_family: "monospace", font_size: 19, font_style: "italic",
        font_weight: 700, text_color: "#234578",
    };
    let count = 0;
    for (const family of modules) {
        for (const { key } of family.variants) {
            const draft = node(family.type_key, key);
            const keys = textRoles(draft).map((x) => x.key);
            assert.ok(keys.length);
            for (const role of keys) used.add(role);
            draft.style = {typography: Object.fromEntries(keys.map((role) => [role, overrides]))};
            const before = structuredClone(draft);
            const html = render(draft, {snapshot: sampleSnapshot(draft, Date.now())});
            assert.match(html, /data-text-role="/, family.id + "/" + key);
            assert.match(html, /font-family:monospace;font-size:1.1875rem;font-weight:700;font-style:italic;color:#234578/);
            assert.deepEqual(draft, before);
            count++;
        }
    }
    assert.equal(count, 86);
    assert.deepEqual(used, names);
});

test("Role changes apply to every card of a single module and cannot inject arbitrary styles", () => {
    const draft = node("icon_navigation", "rail", "flip_cards");
    const sibling = structuredClone(draft);
    sibling.id = "unchanged";
    for (const item of draft.content.items) item.badge = {en: "New", am: "አዲስ"};
    draft.style = { typography: {
        label: {font_weight: 800, text_color: "#234578"},
        badge: {font_style: "italic", text_color: "#763309"},
        button: {font_size: 32},
    }};
    for (const lang of ["en", "am"]) {
        const html = render(draft, {lang, snapshot: {document: {nodes: [draft, sibling]}}});
        assert.equal((html.match(/data-text-role="label" style="font-weight:800;color:#234578"/g) || []).length, 20);
        assert.equal((html.match(/data-text-role="badge" style="font-style:italic;color:#763309"/g) || []).length, 20);
        assert.doesNotMatch(html, /data-text-role="button"/);
        assert.doesNotMatch(html.split('id="unchanged"')[1], /data-text-role/);
    }
    draft.style.typography = {label: {font_family: "a;display:none", font_size: 999, font_style: "bad", text_color: "url(bad)"}};
    assert.deepEqual(textStyles(draft), {});
});

test("The 20 reference banners match their original motions and all 100 independent pairings", () => {
    for (const [type, prefix, selector] of [
        ["payment_actions", "P", "pa-strip"],
        ["countdown", "C", "co-strip"],
        ["social_strip", "S", "so-strip"],
        ["sticky_actions", "F", "st-scene"],
    ]) {
        const group = designGroup(type);
        const options = bannerOptions(type);
        assert.deepEqual(options.map(x => x.code), [1,2,3,4,5].map(x => prefix + x));
        assert.deepEqual(options.map(x => x.design), group.designs.map(x => x.key));
        assert.deepEqual(options.map(x => x.motion), group.animations.map(x => x.key));
        for (const option of options) {
            const legacy = node(type, group.variant, option.design, option.motion);
            const before = structuredClone(legacy);
            assert.doesNotMatch(render(legacy), /kb-banner/);
            const first = applyBanner(legacy, option.design, undefined, true);
            assert.equal(first.content.animation_style, option.motion);
            assert.deepEqual(before, legacy);
            assert.equal(first.variant, group.variant);
            assert.equal(activeBanner(first)?.code, option.code);
            for (const motion of [...options.map(x => x.motion), "none"]) {
                const current = applyBanner(first, option.design, motion);
                const roles = textRoles(current).map(x => x.key);
                current.style = { background_color: "transparent", typography: Object.fromEntries(
                    roles.map(key => [key, {font_weight: 700, text_color: "#214365", font_style: "italic"}]),
                ) };
                for (const lang of ["en", "am"]) {
                    const html = render(current, {lang});
                    assert.equal((html.match(/kd-frame kb-banner/g) || []).length, 1);
                    assert.match(html, new RegExp('class="' + selector + " "));
                    assert.ok(html.includes('data-design="' + option.design + '"'));
                    assert.ok(html.includes('data-motion="' + motion + '"'));
                    assert.ok(html.includes(first.content.banner_kicker[lang]));
                    assert.match(html, /data-module-background="transparent"/);
                    for (const key of roles.filter(k => !["button", "message"].includes(k)))
                        assert.ok(html.includes('data-text-role="' + key + '"'), option.code + " " + key);
                    assert.doesNotMatch(html, /st-host-|st-site-|kd-action-|kd-controls|Select item/);
                }
            }
        }
    }
    assert.deepEqual(bannerOptions("support_panel"), []);
    assert.deepEqual(bannerOptions("icon_navigation"), []);
});

test("Combined layouts respect real actions, legacy overrides, media, guides and sticky visibility", () => {
    for (const [type, field] of [
        ["social_strip", "channels"], ["payment_actions", "actions_list"], ["sticky_actions", "items"],
    ]) {
        const existing = node(type);
        existing.actions = [0,1,2].map(i => ({id: "link" + i, type: "open_url", target: "new_tab",
            label: {en: "Go " + i}, payload: {url: "https://example.org/destination-" + i}}));
        existing.content[field] = existing.actions.map(({id}, i) => ({
            ...existing.content[field][0], id: "item-" + i, action: id,
            label: {en: "Title " + i}, animation_style: "none",
            ...(type === "payment_actions" && i === 0 ? {guide_module_id: "step1"} : {}),
            ...(type === "social_strip" ? {benefit: {en: "Benefit " + i}} : {}),
        }));
        const original = structuredClone(existing);
        const draft = applyBanner(existing, bannerOptions(type)[2].design);
        assert.deepEqual(existing, original);
        assert.deepEqual(draft.content[field], original.content[field]);
        const html = render(draft, {select: undefined});
        for (const i of [0, 1, 2]) {
            assert.ok(html.includes("https://example.org/destination-" + i));
            assert.ok(html.includes("Title " + i));
            if (type === "social_strip") assert.ok(html.includes("Benefit " + i));
        }
        assert.equal((html.match(/kb-custom-icon/g) || []).length, 3);
        assert.doesNotMatch(html, /data-motion="none"|Choose a destination/);
        if (type === "payment_actions") assert.match(html, /Guide for Title 0/);
        if (type === "sticky_actions") {
            draft.content.scope = "host";
            assert.doesNotMatch(render(draft, {select: undefined}), /st-dock/);
        }
        draft.content.banner_mode = false;
        assert.doesNotMatch(render(draft), /kb-banner/);
    }
});

test("Countdown banners use real campaign timing, day counts, message and hide rules", () => {
    const draft = applyBanner(node("countdown"), "split_flap");
    draft.content.ends_at = new Date(Date.now() + 240 * 3600 * 1000).toISOString();
    assert.match(render(draft), /data-unit="days"[^>]*><span class="co-current">10/);
    draft.content.show_days = false;
    assert.match(render(draft), /data-unit="hours"[^>]*><span class="co-current">240/);
    draft.content.ends_at = new Date(Date.now() - 10000).toISOString();
    const end = render(draft);
    assert.ok(end.includes(draft.content.ended_text.en));
    assert.doesNotMatch(end, /co-clock/);
    draft.content.expiry_action = "hide";
    assert.doesNotMatch(render(draft), /kb-banner|co-clock/);
});
