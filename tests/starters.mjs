import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { modules, node } from "../resources/js/model.ts";
import { defaultGames } from "../resources/js/bundled-icons.ts";
import { isShort } from "../resources/js/site-links.ts";
import {
    designGroups,
    designGroup,
    moduleAnimations,
    promotionItem,
    promotionPresets,
    sampleSnapshot,
} from "../resources/js/starter-content.ts";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const draftSchema = read("contracts/page_draft.schema.json");
const strictSchema = read("contracts/module.schema.json");
const icons = read("contracts/bundled_icons.json");
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const validatesDraft = ajv.compile({
    ...draftSchema,
    $ref: "#/$defs/ModuleNode",
});
const validatesPublishedModule = ajv.compile(strictSchema);

function assertDraft(value, context) {
    assert.ok(
        validatesDraft(value),
        `${context}: ${ajv.errorsText(validatesDraft.errors, { separator: "\n" })}`,
    );
}

function walk(value, visit, path = "node") {
    if (Array.isArray(value)) {
        value.forEach((child, index) => walk(child, visit, `${path}[${index}]`));
    } else if (value && typeof value === "object") {
        visit(value, path);
        Object.entries(value).forEach(([key, child]) => walk(child, visit, `${path}.${key}`));
    }
}

const records = modules.flatMap((module) =>
    module.variants.map(({ key }) => ({
        module,
        variant: key,
        draft: node(module.type_key, key),
    })),
);

test("every registered layout creates a populated, schema-valid draft", () => {
    assert.equal(modules.length, 28);
    assert.equal(records.length, 88);
    for (const { module, variant, draft } of records) {
        assertDraft(draft, `${module.id} ${variant}`);
        assert.equal(draft.variant, variant);
        assert.equal(draft.type_key, module.type_key);
        assert.equal(draft.content.sample_artwork, "stadium");
        assert.ok(Object.keys(draft.content).length > 1, module.id);
    }
});

const gameSections = ["icon_navigation", "game_showcase"];
const ownLinks = ["slim_bar", "tickets"];

test("every game of a new section opens its own page, whatever the domain is", () => {
    assert.equal(defaultGames.length, 15);
    assert.equal(new Set(defaultGames.map((game) => game.link)).size, 15);
    for (const game of defaultGames) assert.ok(isShort(game.link), game.name);
    const sections = records.filter(
        ({ module, variant }) => gameSections.includes(module.type_key) && !ownLinks.includes(variant),
    );
    assert.equal(sections.length, 6);
    for (const { draft, variant } of sections) {
        const { items } = draft.content;
        assert.equal(draft.actions.length, 15, variant);
        assert.deepEqual(
            items.map((item) => {
                const { type, label, payload } = draft.actions.find(({ id }) => id === item.action);
                return [(item.label || item.title).en, label.en, type, payload.url];
            }),
            defaultGames.map(({ name, link }) => [name, name, "open_url", link]),
            variant,
        );
        assertDraft(draft, variant);
        assert.ok(items.every((item) => Object.hasOwn(icons, item.icon?.key || item.game_picture)));
    }
});

// The other ready-made buttons whose page is known, in the order they stand.
const ready = {
    promotion_collection: [
        "/en/promotions", "/en/promotions", "/en/sport", "/en/sport", "/en/sport/bet-history",
        "/en/sport/bet-history", "/en/sport", "/en/promotions", "/en/sport/bet-history", "/en/sport",
        "/en/sport", "/en/sport", "/en/sport", "/en/sport/bet-history",
    ],
    payment_actions: ["/en/pages/3864/1", "/en/pages/3864/1#withdraw"],
    support_panel: ["https://t.me/Kemerbetsupportnew"],
    sticky_actions: ["https://t.me/Kemerbetsupportnew"],
};

test("a ready-made button opens the page that it speaks of", () => {
    for (const { module, variant, draft } of records) {
        const links = ready[module.type_key];
        if (!links) continue;
        const { items, actions_list, channels } = draft.content;
        const found = (items || actions_list || channels)
            .map(({ action }) => draft.actions.find(({ id }) => id === action)?.payload.url)
            .filter(Boolean);
        assert.deepEqual(found, links, module.type_key + " " + variant);
        assert.equal(draft.actions.length, links.length);
        assertDraft(draft, variant);
    }
});

test("persisted samples contain no fabricated media, provider or destination records", () => {
    const referenceKeys = [
        "asset_id",
        "dataset_id",
        "form_definition_id",
        "connector_id",
        "map_provider_id",
        "url",
        "uri",
        "href",
    ];
    const actionKeys = ["action", "download_action", "privacy_action", "action_ref", "action_id"];
    for (const { module, variant, draft } of records) {
        // These open their own pages, see the tests before this one.
        if (gameSections.includes(module.type_key) || ready[module.type_key]) continue;
        walk(draft, (object, path) => {
            const context = `${module.id} ${variant} ${path}`;
            for (const key of referenceKeys) {
                assert.ok(
                    object[key] === undefined || object[key] === null,
                    `${context}.${key} must be configured by the editor`,
                );
            }
            for (const key of actionKeys) {
                if (object[key] !== undefined) {
                    assert.equal(object[key], "choose_destination", `${context}.${key}`);
                }
            }
            if (object.actions !== undefined) {
                assert.deepEqual(object.actions, [], `${context}.actions`);
            }
            if (object.source === "bundled") {
                assert.ok(Object.hasOwn(icons, object.key), `${context}: unknown icon`);
            }
        });
    }
    for (const image of ["stadium", "first-promotions", "expanded-promotions"]) {
        assert.ok(fs.statSync(`public/design-presets/${image}.webp`).size > 0);
    }
});

test("sample images do not satisfy required publication media or provider fields", () => {
    for (const type of [
        "hero",
        "banner_slider",
        "game_showcase",
        "image_gallery",
        "video",
        "leaderboard",
        "results_feed",
        "agent_directory",
        "location_directory",
        "form",
    ]) {
        const draft = node(type, type === "location_directory" ? "map_list" : undefined);
        assertDraft(draft, type);
        assert.equal(validatesPublishedModule(draft), false, type);
    }
});

test("all fourteen bonus samples are preserved", () => {
    const draft = node("promotion_collection", "cards_carousel");
    const items = draft.content.items;
    const ids = [
        "cashback",
        "daily-gifts",
        "two-goals",
        "big-odds-classic",
        "auto-cashout",
        "partial-cashout",
        "accumulator",
        "one-game-loss",
        "live-cashout",
        "big-odds-stadium",
        "single-boost",
        "bet-builder",
        "builder-boost",
        "edit-your-bet",
    ];
    assert.deepEqual(
        items.map((item) => item.artwork_preset),
        ids,
    );
    assert.equal(items.filter((item) => item.title.en === "Big Odds").length, 2);
    assert.equal(items[0].highlight_value.en, "10%");
    assert.equal(items[1].highlight_value.en, "2M");
    assert.equal(items[1].summary.en, "60 Million Birr in gifts every month.");
    assert.equal(items[6].highlight_value.en, "1000%");
    assert.equal(items[11].highlight_prefix.en, "UP TO");
    assert.equal(items[11].highlight_value.en, "1000");
    assertDraft(draft, "all promotion samples");
});

test("new samples have independent identifiers and preserve tab references", () => {
    const ids = new Set();
    for (const module of modules) {
        for (let count = 0; count < 2; count++) {
            const draft = node(module.type_key);
            walk(draft, (object, path) => {
                if (typeof object.id !== "string") return;
                assert.ok(!ids.has(object.id), `${module.id} ${path}: reused identifier`);
                ids.add(object.id);
            });
            if (module.type_key === "tabs") {
                const tabIds = draft.content.tabs.map((tab) => tab.id);
                const childIds = draft.children.map((child) => child.id);
                assert.ok(tabIds.includes(draft.content.initial_tab_id));
                assert.deepEqual(
                    draft.content.tabs.flatMap((tab) => tab.child_ids).sort(),
                    childIds.sort(),
                );
            }
        }
    }
    const first = node("promotion_collection");
    const second = node("promotion_collection");
    first.content.items[0].title.en = "An editor's custom title";
    assert.equal(second.content.items[0].title.en, "10% Cashback");
    assert.equal(node("promotion_collection").content.items[0].title.en, "10% Cashback");
    const savedIds = first.content.items.map((item) => item.id);
    first.content.items.push(...promotionPresets.map(promotionItem));
    assert.deepEqual(
        first.content.items.slice(0, 14).map((item) => item.id),
        savedIds,
    );
    assert.equal(new Set(first.content.items.map((item) => item.id)).size, 28);
    assertDraft(first, "append all samples without replacing existing cards");
});

test("all numbered designs allow independent animations and inheritable card settings", () => {
    assert.equal(designGroups.flatMap((group) => group.designs).length, 34);
    for (const group of designGroups) {
        assert.equal(group.animations.length, 5);
        const inherited = node(group.type_key, group.variant);
        assert.equal(inherited.content.design_preset, "standard");
        assert.equal(inherited.content.animation_style, "none");
        if (group.collection) {
            for (const item of inherited.content[group.collection]) {
                assert.ok(item.design_preset == null);
                assert.ok(item.animation_style == null);
            }
        }
        for (const design of group.designs) {
            for (const animation of group.animations) {
                const draft = node(group.type_key, group.variant, design.key, animation.key);
                assert.equal(draft.content.design_preset, design.key);
                assert.equal(draft.content.animation_style, animation.key);
                if (group.collection) {
                    const item = draft.content[group.collection][0];
                    assert.ok(item.design_preset == null);
                    assert.ok(item.animation_style == null);
                    item.design_preset = group.designs.at(-1).key;
                    item.animation_style = "none";
                    assertDraft(draft, `${group.module_id} explicit card override`);
                    item.design_preset = null;
                    item.animation_style = null;
                    assert.equal(draft.content.design_preset, design.key);
                    assert.equal(draft.content.animation_style, animation.key);
                }
                assertDraft(draft, `${group.module_id} ${design.key} ${animation.key}`);
            }
        }
    }
    assert.deepEqual(
        designGroups
            .find((group) => group.module_id === "M04")
            .designs.map((design) => design.preview),
        ["D04", "D06", "D08", "D09", "D10", undefined, undefined, undefined, undefined],
    );
});

test("picker-only provider illustrations never mutate saved starter content", () => {
    for (const type of ["leaderboard", "results_feed", "agent_directory"]) {
        const draft = node(type);
        const before = structuredClone(draft);
        const snapshot = sampleSnapshot(draft, Date.parse("2026-12-25T12:00:00Z"));
        assert.deepEqual(draft, before);
        assert.equal(draft.content.dataset_id, undefined);
        assert.equal(snapshot.document.content.dataset_id, "picker_sample");
        assert.ok(snapshot.datasets.picker_sample.records.length > 0);
        assertDraft(draft, type);
    }
});

test("generic motion choices validate for every remaining family without introducing design changes", () => {
    for (const family of modules.filter((m) => designGroup(m.type_key)?.motion_only)) {
        for (const motion of moduleAnimations) {
            const draft = node(family.type_key, family.default_variant, "standard", motion.key);
            assertDraft(draft, family.id + "/" + motion.key);
            assert.equal(draft.content.design_preset, undefined);
            assert.equal(draft.content.animation_style, motion.key);
        }
        const invalid = node(family.type_key);
        invalid.content.animation_style = "injected-animation";
        assert.equal(validatesDraft(invalid), false, family.id);
    }
});
