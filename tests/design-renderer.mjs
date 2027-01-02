import { activeBanner, applyBanner, bannerOptions } from "../resources/js/banner-options.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Page } from "../resources/js/render.tsx";
import { hasPresentation, presentation } from "../resources/js/design-renderer.tsx";
import { node, modules, label } from "../resources/js/model.ts";
import { textRoles, textStyles } from "../resources/js/typography.ts";
import { defaultGames, fastGames } from "../resources/js/bundled-icons.ts";
import { boxAnimations, colorCard, colorDesigns, people, peopleFor, personPicture } from "../resources/js/promo-cards.ts";
import { boxes, scene, sheet } from "../resources/js/promo-scenes.ts";
import { kept } from "../resources/js/size.ts";
import {
    designGroups,
    designFamilies,
    designGroup,
    moduleAnimations,
    promotionPresets,
    sampleSnapshot,
    promotionItem,
    readyLanguage,
    readyLine,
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

test("the sizes a page knows are the limits of the catalogue", () => {
    const { percent, px } = JSON.parse(fs.readFileSync("contracts/module_catalogue.json")).common_settings.style.size;
    const limits = Object.entries({ ...percent, ...px }).map(([key, v]) => [key, [v.minimum, v.maximum]]);
    assert.deepEqual(kept, Object.fromEntries(limits));
});
test("M03 starts with the fifteen chosen games, in order, in every card design and layout", () => {
    const names = [
        "Sport",
        "Live Sport",
        "Aviator",
        "Fast Keno",
        "JetX",
        "Chicken Road",
        "Zeppelin",
        "Maestro",
        "777 Coins",
        "Bingo Star",
        "Multi Hot 5",
        "Egyptian Legends",
        "Habesha Fortune 5",
        "3 Roaring Bells",
        "Fruity Wilds",
    ];
    assert.deepEqual(defaultGames.map((game) => game.name), names);
    // The other games stay in the list, for the pages that use them.
    assert.deepEqual(fastGames.slice(15).map((game) => game.name), [
        "Minesweeper",
        "Ninja Crash",
        "Aviatrix",
        "Hi Lo",
        "Crash",
        "Crasher",
        "Rocketon",
        "PlinkoX",
        "JetX3",
        "Cash Show",
        "Fish Road",
        "Turbo Mines",
        "Penalty",
        "Keno Express",
        "Jungle Wheel",
        "Multi Hot 5 Deluxe",
        "Crash Chicken",
        "Fortune Coins 2",
    ]);
    assert.equal(new Set(fastGames.map((game) => game.src)).size, 32);
    assert.deepEqual(
        fastGames.filter((g) => g.still).map((g) => g.name),
        ["Aviator", "JetX", "Zeppelin", "Bingo Star", "Multi Hot 5 Deluxe", "Crash Chicken", "Fortune Coins 2"],
    );
    for (const { src, still, round, round_still } of fastGames) {
        for (const file of [src, still, round, round_still].filter(Boolean)) {
            assert.match(file, /^\/design-presets\/fast-games\/[a-z0-9-]+\.(webp|gif|jpg)$/);
            assert.ok(fs.statSync("public" + file).size > 0);
        }
        // A picture that moves has a still for both shapes.
        if (round) assert.equal(!!round_still, !!still, src);
    }
    for (const { round, src } of defaultGames)
        assert.ok(fs.statSync("public" + (round || src)).size < 75_000 || src.endsWith(".gif"), src);
    const group = designGroup("icon_navigation");
    for (const variant of ["rail", "grid", "pill"]) {
        for (const design of ["standard", ...group.designs.map((d) => d.key)]) {
            const draft = node("icon_navigation", variant, design);
            for (const lang of ["en"]) {
                const html = render(draft, { lang });
                assert.deepEqual(
                    draft.content.items.map((item) => item.label[lang]),
                    names,
                );
                const sources = Array.from(html.matchAll(/<img[^>]+src="([^"]+)"/g), (m) => m[1]);
                // Custom flip-capable cards have a second copy on the reverse face.
                // In a circle the whole name has to fit, so some games have a round picture.
                const expected = defaultGames.flatMap(({ src, round }) =>
                    design === "standard" ? [src] : [round || src, round || src],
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
        Object.assign(first, {
            design_preset: "soft_pulse",
            animation_style: "none",
            image_treatment: "circle",
        });
        const original = structuredClone(draft);
        const html = render(draft, { select: undefined });
        assert.equal(
            (html.match(/data-design="flip_cards" data-motion="swing"/g) || []).length,
            15,
        );
        assert.equal((html.match(/kd-treatment-full_image/g) || []).length, 15);
        assert.deepEqual(draft, original);
        assert.equal(hasPresentation("icon_navigation", { items: [first] }), false);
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
        const draft = JSON.parse(
            fs.readFileSync(
                `contracts/examples/modules/${family.id}_${family.type_key}.json`,
                "utf8",
            ),
        );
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
    assert.equal(count, 88);
});

test("explicit navigation text color overrides automatic contrast", () => {
    const draft = node("icon_navigation", "rail", "flip_cards");
    draft.style = { background_color: "transparent" };
    const settings = { theme: { colors: { background: "#ff0000" } } };
    const output = (document) =>
        render(draft, { select: undefined, snapshot: { document, settings } });
    assert.match(output(draft), /<div style="[^"]*background-color:transparent" class="cms"/);
    assert.match(output({ nodes: [draft] }), /background-color:#ff0000/);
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
        source: "asset",
        media: { kind: "icon", asset_id: "custom", decorative: true },
    };
    invalid.icon = { source: "bundled", key: "https://untrusted.example/icon.png" };
    draft.content.items = [glyph, game, uploaded, invalid];
    const snapshot = {
        document: draft,
        media: { custom: [{ width: 128, height: 128, file: "custom.webp" }] },
    };
    const html = render(draft, { snapshot });
    assert.match(html, /♥/);
    assert.match(html, /\/fast-games\/sport-ball.jpg/);
    assert.match(html, /\/media\/custom\/custom.webp/);
    assert.doesNotMatch(html, /untrusted|live-sport|aviator\.gif|keno|stadium\.webp/);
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
                for (const lang of ["en"]) {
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
                        alt: { en: "Brand logo" },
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
        fs.readFileSync("contracts/examples/modules/M10_rich_text.json", "utf8"),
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
        assert.ok(outer(html).includes(`border-radius:${radius}${radius ? "px" : ""}`));
        assert.ok(section(html).includes(`border-radius:${radius}${radius ? "px" : ""}`));
    }
    snapshot.document.settings.theme_overrides = { radius: "medium" };
    let html = render(draft, { snapshot });
    assert.ok(outer(html).includes("border-radius:10px"));
    assert.ok(section(html).includes("border-radius:10px"));
    draft.style.radius = "none";
    html = render(draft, { snapshot });
    assert.ok(section(html).includes("border-radius:0"));
    draft.responsive.mobile = { radius: "large" };
    assert.ok(section(render(draft, { snapshot })).includes("border-radius:20px"));
    delete snapshot.settings.theme.corner_radius_px;
    delete draft.style.radius;
    delete draft.responsive.mobile;
    assert.ok(outer(render(draft, { snapshot })).includes("border-radius:10px"));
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
            markup.slice(markup.indexOf("<section"), markup.lastIndexOf("</section>") + 10);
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
        alt: { en: "Brand logo" },
    };
    const snapshot = {
        document: { nodes: [draft] },
        settings: { theme: { logo } },
        media: {
            "brand-logo": [{ file: 1, width: 160, height: 80, type: "image/png" }],
        },
    };
    assert.ok(!render(draft, { snapshot }).includes("/media/brand-logo/1"));
    draft.content.image = structuredClone(logo);
    for (const lang of ["en"]) {
        const html = render(draft, { lang, snapshot });
        assert.ok(html.includes("/media/brand-logo/1"));
        assert.ok(html.includes(`alt="${logo.alt[lang]}"`));
        assert.ok(html.includes("object-fit:contain"));
    }
});

for (const group of designFamilies) {
    test(
        group.module_id + " independently renders every approved design/motion combination",
        () => {
            for (const design of group.designs) {
                for (const motion of group.animations) {
                    const draft = node(group.type_key, group.variant, design.key, motion.key);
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
    const draft = node("promotion_collection", "cards_carousel", "neon", "float");
    draft.content.items = draft.content.items.slice(0, 4);
    draft.content.items[0].design_preset = "ticket";
    draft.content.items[1].animation_style = "none";
    draft.content.items[2].design_preset = null;
    draft.content.items[2].animation_style = "shine";
    draft.content.items[3].design_preset = "standard";
    draft.content.items[3].animation_style = null;
    const markup = render(draft);
    const options = [...markup.matchAll(/data-design="([^"]+)" data-motion="([^"]+)"/g)].map((m) =>
        m.slice(1),
    );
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

test("each requested promotion remains visible and has its bundled artwork", () => {
    for (const design of ["neon", "ticket", "depth", "panorama", "pocket", "cutout"]) {
        const draft = node("promotion_collection", "cards_carousel", design, "shine");
        draft.content.autoplay = false;
        const people = design === "cutout" ? 3 : 0;
        for (const lang of ["en"]) {
            const html = render(draft, { lang });
            assert.equal((html.match(/data-promotion=/g) || []).length, 14);
            assert.equal((html.match(/class="kd-promo-atlas"/g) || []).length, 14 - people);
            assert.equal((html.match(/kd-promo-figure/g) || []).length, people);
            for (const preset of promotionPresets) assert.ok(html.includes(preset.title));
            assert.ok(html.includes("first-promotions.webp"));
            assert.ok(html.includes("expanded-promotions.webp"));
        }
    }
});

test("Paper Cut-out raises the three people above the card and keeps every other card whole", () => {
    const draft = node("promotion_collection", "cards_carousel", "cutout", "float");
    const html = render(draft);
    const people = promotionPresets.filter((preset) => preset.cutout);
    assert.deepEqual(people.map((p) => p.id), ["cashback", "two-goals", "live-cashout"]);
    for (const { id, artLabel } of people) {
        assert.ok(html.includes(`src="/design-presets/cutouts/${id}.webp" alt="${artLabel}"`));
        assert.ok(html.includes(`/design-presets/cutouts/${id}-backdrop.webp`));
        for (const file of [id, id + "-backdrop"])
            assert.ok(fs.statSync(`public/design-presets/cutouts/${file}.webp`).size < 70000);
    }
    // The small label is left out only where it repeats the large one on a person.
    draft.content.items = draft.content.items.slice(0, 2);
    for (const item of draft.content.items) item.badge = { en: promotionPresets.find((p) => p.id === item.artwork_preset).value };
    assert.equal((render(draft).match(/class="kd-promo-tag"/g) || []).length, 1);
    draft.content.items[0].badge = { en: "New" };
    assert.equal((render(draft).match(/class="kd-promo-tag"/g) || []).length, 2);
    // A picture of one's own stays inside the card.
    draft.content.items[0].image = { asset_id: "own", alt: { en: "Own" } };
    const own = render(draft, { snapshot: { document: { nodes: [draft] }, media: { own: [{ file: "own.webp", width: 800, height: 800 }] } } });
    assert.ok(own.includes("/media/own/own.webp"));
    assert.ok(!own.includes("kd-promo-figure"));
    // The other designs keep the pictures they had.
    draft.content.design_preset = "neon";
    assert.ok(!render(draft).includes("cutouts/"));
});

test("Pocket Tiles presents all fourteen original cards once with each independent motion and numbered captions", () => {
    const motions = designGroup("promotion_collection").animations;
    assert.equal(motions.length, 5);
    for (const { key } of motions) {
        const draft = node("promotion_collection", "cards_carousel", "pocket", key);
        for (const lang of ["en"]) {
            const html = render(draft, { lang });
            assert.equal((html.match(/data-design="pocket"/g) || []).length, 14);
            assert.equal((html.match(new RegExp(`data-motion="${key}"`, "g")) || []).length, 14);
            assert.equal((html.match(/data-promotion=/g) || []).length, 14);
            assert.equal((html.match(/class="kd-promo-index"/g) || []).length, 14);
            assert.equal((html.match(/class="kd-promo-kicker"/g) || []).length, 14);
            for (let i = 0; i < promotionPresets.length; i++) {
                assert.ok(html.includes(`${String(i + 1).padStart(2, "0")} / 14`));
                assert.ok(html.includes(promotionPresets[i].kicker));
            }
            assert.ok(!html.includes('aria-hidden="true" inert'));
        }
    }
});

test("every promotion card has one very short description, ready or written", () => {
    const shown = (item, design = "blocks") => {
        const draft = node("promotion_collection", "cards_grid", design, "none");
        draft.content.items = [item];
        return render(draft).match(/<div class="kd-promo-copy">.*?<\/article>/s)[0];
    };
    for (const preset of promotionPresets) {
        const am = readyLine(preset.id, "am");
        assert.match(am, /[\u1200-\u137f].*።$/, preset.id);
        for (const line of [preset.support, am]) assert.ok(line.length > 10 && line.length <= 56, line);
        // A card saved before the lines came, in every design.
        const { summary, ...bare } = promotionItem(preset);
        assert.equal(summary.en, preset.support);
        assert.ok(shown(bare).includes(`>${preset.support}</p>`), preset.id);
        assert.ok(shown(bare, "pocket").includes(`>${preset.support}</p>`), preset.id);
        // Another bonus or another amount than ours: the line would not be true.
        assert.ok(!shown({ ...bare, title: { en: "Our raffle" } }).includes("<p"));
        assert.ok(!shown({ ...bare, highlight_value: { en: "7%" } }).includes("<p"));
        assert.match(shown({ ...bare, summary: { en: "My words" } }), /<p>My words<\/p>|<p [^>]*>My words<\/p>/);
        assert.ok(shown({ ...bare, summary: { en: am } }).includes('lang="am"'));
        assert.equal(readyLanguage(bare), "en");
        assert.equal(readyLanguage({ ...bare, summary: { en: am } }), "am");
        assert.equal(readyLanguage({ ...bare, summary: { en: "My words" } }), undefined);
    }
    assert.equal(readyLanguage({ artwork_preset: "cashback", summary: { en: "Cashback 10%" } }), "en");
});

test("the color designs show a person of this bonus on a drawn wall, and every card can choose its own", () => {
    for (const design of colorDesigns) {
        const draft = node("promotion_collection", "cards_carousel", design, "float");
        draft.content.autoplay = false;
        const html = render(draft);
        assert.equal((html.match(/data-promotion=/g) || []).length, promotionPresets.length);
        assert.equal((html.match(/kd-promo-person/g) || []).length, promotionPresets.length);
        assert.equal((html.match(/kd-box /g) || []).length, promotionPresets.length);
        // No sheet of pictures, and no picture at all before a card comes near.
        assert.doesNotMatch(html, /promotions\.webp|cutouts\/|design-presets\/people/);
        for (const preset of promotionPresets) {
            const card = colorCard(promotionItem(preset), design);
            assert.ok(peopleFor(preset.id).includes(card.person.group), preset.id);
            assert.ok(html.includes(card.person.alt), preset.id);
            assert.ok(card.box === "none" ? preset.id.startsWith("big-odds") : boxes.includes(card.box), preset.id);
        }
        const ids = [...html.matchAll(/<radialGradient id="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(new Set(ids).size, ids.length);
        // A card can leave out the person and choose another box and word.
        const look = { ...draft.content.items[0], person_preset: "none", box_animation: "score", box_word: { en: "<b>" } };
        draft.content.items = [look];
        const own = render(draft);
        assert.ok(!own.includes("kd-promo-person"));
        assert.ok(own.includes('data-box="score"'));
        // A picture of one's own takes the place of the wall and the person.
        draft.content.items = [{ ...promotionItem(promotionPresets[0]), image: { asset_id: "own", alt: { en: "Own" } } }];
        const image = render(draft, { snapshot: { document: { nodes: [draft] }, media: { own: [{ file: "own.webp", width: 800, height: 800 }] } } });
        assert.ok(image.includes("/media/own/own.webp"));
        assert.ok(!image.includes("kd-promo-person"));
    }
});

test("every moving box is drawn with the words of its card, and every person is a small picture", () => {
    assert.deepEqual([...boxes].sort(), boxAnimations.map((b) => b.key).sort());
    for (const kind of boxes) {
        const html = scene({ kind, value: "1000%", unit: '"><img src=x>', word: "<script>", id: "a", W: 120, H: 96 });
        assert.ok(html.length > 300, kind);
        assert.doesNotMatch(html, /<script>|<img/);
        assert.doesNotMatch(html, /undefined|NaN/);
        for (const [, name] of html.matchAll(/animation:\s*([\w-]+)/g)) assert.ok(html.includes(`@keyframes ${name}{`), name);
        for (const [, name] of html.matchAll(/--k:([\w-]+)/g)) assert.ok(sheet.includes(`@keyframes ${name}{`), name);
    }
    assert.ok(scene({ kind: "climb", value: "500%", unit: "", word: "", id: "a", W: 0, H: 0 }).includes("<b>300%</b><b>500%</b>"));
    let all = 0;
    const light = [0, 0];
    for (const { id, width, height } of people) {
        const { size } = fs.statSync(`public${personPicture(id)}`.split("?")[0]);
        assert.ok(size < 28000, `${id} ${size}`);
        assert.ok(width > 250 && height > 500);
        all += size;
        // What nearly every phone gets instead.
        for (const small of [false, true]) light[+small] += fs.statSync(`public${personPicture(id, "avif", small)}`.split("?")[0]).size;
    }
    assert.ok(all / people.length < 19500);
    assert.ok(light[0] / people.length < 11000 && light[1] / people.length < 11000, `${light}`);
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
    const options = [...html.matchAll(/data-design="([^"]+)" data-motion="([^"]+)"/g)].map(
        (match) => match.slice(1),
    );
    assert.deepEqual(options, [
        ["depth", "cascade"],
        ["panorama", "tilt"],
        ["pocket", "shine"],
    ]);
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
        alt: { en: "Custom campaign" },
        focal_point: { x: 0.25, y: 0.75 },
        fit: "contain",
        ratio: "4:3",
    };
    for (const lang of ["en"]) {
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
        "video",
        "app_download",
        "popup",
    ]) {
        const draft = node(type);
        assert.ok(render(draft).includes("/design-presets/stadium.webp"), type);
    }
    const draft = node("promotion_collection", "cards_carousel", "ticket", "none");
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

test("the games showcase has the same fifteen games, and an uploaded picture comes first", () => {
    for (const variant of ["art_grid", "horizontal_rail", "provider_logos"]) {
        const draft = node("game_showcase", variant);
        const html = render(draft);
        assert.deepEqual(draft.content.items.map((item) => item.title.en), defaultGames.map((game) => game.name));
        assert.deepEqual(
            Array.from(html.matchAll(/<img[^>]+src="([^"]+)"/g), (m) => m[1]),
            defaultGames.map((game) => game.src),
            variant,
        );
        assert.match(html, /prefers-reduced-motion: reduce/);
    }
    const draft = node("game_showcase");
    const [game, uploaded, unknown] = draft.content.items;
    uploaded.image = { asset_id: "uploaded", kind: "image", decorative: true };
    unknown.game_picture = "game_not_in_the_list";
    draft.content.items = [game, uploaded, unknown];
    const html = render(draft, {
        snapshot: {
            document: { nodes: [draft] },
            media: { uploaded: [{ file: "image.webp", width: 800, height: 450 }] },
        },
    });
    assert.match(html, /sport-ball-wide\.webp/);
    assert.match(html, /\/media\/uploaded\/image\.webp/);
    assert.doesNotMatch(html, /live-sport|not_in_the_list/);
});

test("editor samples retain labels without creating destinations and colors remain available", () => {
    const draft = node("payment_actions", "compact_strip", "card_fan", "depth");
    draft.actions = [];
    for (const button of draft.content.actions_list) button.action = "choose_destination";
    draft.style = {
        background_color: "#204030",
        text_color: "#fffccc",
        accent_color: "#66aa77",
    };
    const markup = render(draft);
    assert.ok(markup.includes("Deposit"));
    assert.match(markup, /<a [^>]*aria-disabled="true"/);
    assert.ok(!markup.includes("href="));
    assert.ok(markup.includes("--kd-bg:#204030"));
    assert.ok(markup.includes("--kd-ink:#fffccc"));
    assert.ok(markup.includes("--kd-accent:#66aa77"));
});

test("auto rails keep one original actionable card set without inert duplicates", () => {
    const draft = node("promotion_collection", "cards_carousel", "neon", "slide");
    draft.content.autoplay = true;
    const html = render(draft);
    assert.equal((html.match(/role="listitem"/g) || []).length, 14);
    assert.equal((html.match(/data-promotion=/g) || []).length, 14);
    assert.ok(!html.includes("kd-duplicate"));
    assert.ok(!html.includes("inert"));
    assert.ok(html.includes("Pause"));
    const live = render(draft, { select: undefined });
    assert.doesNotMatch(live, /kd-controls|data-kd-play|Pause|14 cards/);
    assert.equal((live.match(/data-promotion=/g) || []).length, 14);
});

test("countdown motion has real current and prior digit layers and a stable deadline", () => {
    const draft = node("countdown", "inline", "split_flap", "roll");
    const markup = render(draft);
    assert.ok(markup.includes("kd-digit-current"));
    assert.ok(markup.includes("kd-digit-old"));
    assert.ok(markup.includes(`dateTime="${draft.content.ends_at}"`));
    assert.ok(markup.includes('aria-live="off"'));
});

test("only the seven most used families are numbered", () => {
    assert.equal(modules.length, 28);
    assert.equal(
        modules.reduce((sum, m) => sum + m.variants.length, 0),
        88,
    );
    const edited = { M03: 1, M07: 2, M14: 3, M16: 4, M28: 5, M04: 6, M15: 7 };
    for (const family of modules) {
        assert.equal(/^(\d+)\. \D/.exec(family.name)?.[1], edited[family.id]?.toString());
        assert.equal(label(family.type_key), family.name);
    }
    assert.equal(label("publication-history"), "Publication history");
    assert.equal(label("section"), "Section");
});

test("contact banners reuse approved social designs without losing service hours or response notes", () => {
    const contact = designFamilies.find((g) => g.type_key === "support_panel");
    const social = designGroups.find((g) => g.type_key === "social_strip");
    assert.equal(contact.source_type_key, "social_strip");
    assert.equal(contact.collection, "channels");
    assert.equal(contact.variant, "large_card");
    assert.deepEqual(contact.designs, social.designs);
    assert.deepEqual(contact.animations, social.animations);
    for (const lang of ["en"]) {
        const draft = node("support_panel", "large_card", "message_lift", "messages");
        draft.content.channels[0].hours = {
            en: "Monday–Friday 09:00–17:00",
        };
        draft.content.response_note = {
            en: "Response times vary by channel.",
        };
        draft.content.channels[1].design_preset = "signal_ripple";
        draft.content.channels[1].animation_style = "none";
        const html = render(draft, { lang });
        assert.ok(html.includes('data-design-family="support_panel"'));
        assert.ok(html.includes('class="kd-frame kd-action kd-social_strip"'));
        assert.ok(html.includes('data-design="message_lift" data-motion="messages"'));
        assert.ok(html.includes('data-design="signal_ripple" data-motion="none"'));
        assert.ok(html.includes(draft.content.channels[0].hours[lang]));
        assert.ok(html.includes(draft.content.response_note[lang]));
    }
});

test("all original families expose five opt-in motions while standard output stays unchanged", () => {
    const generic = modules.filter((family) => designGroup(family.type_key)?.motion_only);
    assert.equal(generic.length, 21);
    assert.deepEqual(
        moduleAnimations.map((motion) => motion.key),
        ["slide", "float", "cascade", "tilt", "shine"],
    );
    for (const family of generic) {
        const group = designGroup(family.type_key);
        assert.equal(group.designs.length, 0);
        const base = node(family.type_key);
        for (const lang of ["en"]) {
            const unconfigured = render(base, { lang });
            assert.ok(!unconfigured.includes("data-module-motion"), family.id);
            const none = structuredClone(base);
            none.content.animation_style = "none";
            assert.equal(render(none, { lang }), unconfigured, family.id + " explicit none");
            for (const animation of moduleAnimations) {
                const draft = structuredClone(base);
                draft.content.animation_style = animation.key;
                assert.equal(hasPresentation(family.type_key, draft.content), false);
                const html = render(draft, { lang });
                assert.ok(
                    html.includes('data-module-motion="' + animation.key + '"'),
                    family.id + " " + animation.key,
                );
                assert.ok(!html.includes('data-custom-design="true"'), family.id);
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
        font_family: "monospace",
        font_size: 19,
        font_style: "italic",
        font_weight: 700,
        text_color: "#234578",
    };
    let count = 0;
    for (const family of modules) {
        for (const { key } of family.variants) {
            const draft = node(family.type_key, key);
            const keys = textRoles(draft).map((x) => x.key);
            assert.ok(keys.length);
            for (const role of keys) used.add(role);
            draft.style = { typography: Object.fromEntries(keys.map((role) => [role, overrides])) };
            const before = structuredClone(draft);
            const html = render(draft, { snapshot: sampleSnapshot(draft, Date.now()) });
            assert.match(html, /data-text-role="/, family.id + "/" + key);
            assert.match(
                html,
                /font-family:monospace;font-size:1.1875rem;font-weight:700;font-style:italic;color:#234578/,
            );
            assert.deepEqual(draft, before);
            count++;
        }
    }
    assert.equal(count, 88);
    assert.deepEqual(used, names);
});

test("Role changes apply to every card of a single module and cannot inject arbitrary styles", () => {
    const draft = node("icon_navigation", "rail", "flip_cards");
    const sibling = structuredClone(draft);
    sibling.id = "unchanged";
    for (const item of draft.content.items) item.badge = { en: "New" };
    draft.style = {
        typography: {
            label: { font_weight: 800, text_color: "#234578" },
            badge: { font_style: "italic", text_color: "#763309" },
            button: { font_size: 32 },
        },
    };
    for (const lang of ["en"]) {
        const html = render(draft, { lang, snapshot: { document: { nodes: [draft, sibling] } } });
        assert.equal(
            (html.match(/data-text-role="label" style="font-weight:800;color:#234578(;font-size:\d+px)?"/g) || [])
                .length,
            15,
        );
        assert.equal(
            (html.match(/data-text-role="badge" style="font-style:italic;color:#763309"/g) || [])
                .length,
            15,
        );
        assert.doesNotMatch(html, /data-text-role="button"/);
        assert.doesNotMatch(html.split('id="unchanged"')[1], /data-text-role/);
    }
    draft.style.typography = {
        label: {
            font_family: "a;display:none",
            font_size: 999,
            font_style: "bad",
            text_color: "url(bad)",
        },
    };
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
        assert.deepEqual(
            options.map((x) => x.code),
            [1, 2, 3, 4, 5].map((x) => prefix + x),
        );
        assert.deepEqual(
            options.map((x) => x.design),
            group.designs.map((x) => x.key),
        );
        assert.deepEqual(
            options.map((x) => x.motion),
            group.animations.map((x) => x.key),
        );
        for (const option of options) {
            const legacy = node(type, group.variant, option.design, option.motion);
            const before = structuredClone(legacy);
            assert.doesNotMatch(render(legacy), /kb-banner/);
            const first = applyBanner(legacy, option.design, undefined, true);
            assert.equal(first.content.animation_style, option.motion);
            assert.deepEqual(before, legacy);
            assert.equal(first.variant, group.variant);
            assert.equal(activeBanner(first)?.code, option.code);
            for (const motion of [...options.map((x) => x.motion), "none"]) {
                const current = applyBanner(first, option.design, motion);
                const roles = textRoles(current).map((x) => x.key);
                current.style = {
                    background_color: "transparent",
                    typography: Object.fromEntries(
                        roles.map((key) => [
                            key,
                            { font_weight: 700, text_color: "#214365", font_style: "italic" },
                        ]),
                    ),
                };
                for (const lang of ["en"]) {
                    const html = render(current, { lang });
                    assert.equal((html.match(/kd-frame kb-banner/g) || []).length, 1);
                    assert.match(html, new RegExp('class="' + selector + " "));
                    assert.ok(html.includes('data-design="' + option.design + '"'));
                    assert.ok(html.includes('data-motion="' + motion + '"'));
                    assert.ok(html.includes(first.content.banner_kicker[lang]));
                    assert.match(html, /data-module-background="transparent"/);
                    for (const key of roles.filter((k) => !["button", "message"].includes(k)))
                        assert.ok(
                            html.includes('data-text-role="' + key + '"'),
                            option.code + " " + key,
                        );
                    assert.doesNotMatch(
                        html,
                        /st-host-|st-site-|kd-action-|kd-controls|Select item/,
                    );
                }
            }
        }
    }
    assert.deepEqual(bannerOptions("support_panel"), []);
    assert.deepEqual(bannerOptions("icon_navigation"), []);
});

test("Combined layouts respect real actions, legacy overrides, media, guides and sticky visibility", () => {
    for (const [type, field] of [
        ["social_strip", "channels"],
        ["payment_actions", "actions_list"],
        ["sticky_actions", "items"],
    ]) {
        const existing = node(type);
        existing.actions = [0, 1, 2].map((i) => ({
            id: "link" + i,
            type: "open_url",
            target: "new_tab",
            label: { en: "Go " + i },
            payload: { url: "https://example.org/destination-" + i },
        }));
        existing.content[field] = existing.actions.map(({ id }, i) => ({
            ...existing.content[field][0],
            id: "item-" + i,
            action: id,
            label: { en: "Title " + i },
            animation_style: "none",
            ...(type === "payment_actions" && i === 0 ? { guide_module_id: "step1" } : {}),
            ...(type === "social_strip" ? { benefit: { en: "Benefit " + i } } : {}),
        }));
        const original = structuredClone(existing);
        const draft = applyBanner(existing, bannerOptions(type)[2].design);
        assert.deepEqual(existing, original);
        assert.deepEqual(draft.content[field], original.content[field]);
        const html = render(draft, { select: undefined });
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
            assert.doesNotMatch(render(draft, { select: undefined }), /st-dock/);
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

test("a ready-made banner takes the colors and the picture chosen for its section", () => {
    for (const [type, design, own] of [
        ["payment_actions", "wallet_levitation", "pa-wallet"],
        ["countdown", "split_flap", "co-emblem"],
        ["social_strip", "paper_plane", "so-plane-disc"],
        ["sticky_actions", "levitating_dock", "st-kmark"],
    ]) {
        const draft = applyBanner(node(type), design, undefined, true);
        assert.doesNotMatch(render(draft), /data-own|kb-accent-ink/, type);
        const part = (html) => html.slice(html.indexOf(own), html.indexOf(own) + 700);
        assert.doesNotMatch(part(render(draft)), /★/);
        draft.style = { ...draft.style, accent_color: "#ffd54a" };
        draft.content.banner_icon = { source: "bundled", key: "star" };
        let html = render(draft);
        assert.match(html, /data-own="accent"/);
        assert.match(html, /--kb-accent-ink:#000000/);
        assert.match(part(html), /kb-custom-icon.*★/);
        draft.style = { background_color: "transparent" };
        assert.doesNotMatch(render(draft), /data-own/);
        // Without a text color of its own, dark ink is chosen for a light background.
        draft.style = { background_color: "#ffffff" };
        html = render(draft);
        assert.match(html, /data-own="background text"/);
        assert.match(html, /--kd-ink:#000000/);
        draft.style = { text_color: "#112233" };
        assert.match(render(draft), /data-own="text"/);
    }
});
