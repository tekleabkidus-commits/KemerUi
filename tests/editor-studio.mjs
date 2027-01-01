import test from "node:test";
import assert from "node:assert/strict";
import { node, modules, defaults } from "../resources/js/model.ts";
import { Fields, Select, Style } from "../resources/js/fields.tsx";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bannerOptions } from "../resources/js/banner-options.ts";
import { designGroup } from "../resources/js/design-options.ts";
import {
    DesignControls,
    matchingBanners,
    previewModule,
    previewSettings,
} from "../resources/js/module-picker.tsx";
import { textRoles } from "../resources/js/typography.ts";
import { ModuleTypography, withModuleTypography } from "../resources/js/typography-controls.tsx";
import {
    editableFields,
    writeInline,
    tabFields,
    inspectorTabs,
    inspectorScope,
    withBannerSelection,
    navigationLayout,
    ModuleBackground,
    withModuleBackground,
} from "../resources/js/studio-editor.tsx";

test("Studio inline edits change only the selected locale and preserve the module identity", () => {
    const original = node("hero");
    const before = structuredClone(original);
    const field = editableFields(original, "en").find(
        (f) => f.path.join(".") === "content.headline.en",
    );
    assert.ok(field);
    const changed = writeInline(original, field, "A headline edited on the canvas");
    assert.equal(changed.content.headline.en, "A headline edited on the canvas");
    assert.equal(changed.id, original.id);
    assert.equal(changed.variant, original.variant);
    assert.deepEqual(original, before);
});

test("Studio individual-card inline edits do not change sibling cards or card design and motion", () => {
    const original = node("promotion_collection");
    original.content.items[0].design_preset = "ticket";
    original.content.items[0].animation_style = "shine";
    const field = editableFields(original, "en").find(
        (f) => f.cardId === original.content.items[0].id && f.path.at(-2) === "title",
    );
    assert.ok(field);
    const changed = writeInline(original, field, "A new title");
    assert.equal(changed.content.items[0].title.en, "A new title");
    assert.equal(changed.content.items[0].design_preset, "ticket");
    assert.equal(changed.content.items[0].animation_style, "shine");
    assert.deepEqual(changed.content.items.slice(1), original.content.items.slice(1));
});

test("Studio rich inline edits retain rich formatting, links and surrounding paragraphs", () => {
    const original = node("rich_text");
    original.content.body.en = {
        type: "doc",
        children: [
            {
                type: "paragraph",
                children: [
                    { type: "text", text: "Bold phrase", marks: ["strong"] },
                    {
                        type: "link",
                        action_id: "support",
                        children: [{ type: "text", text: "Contact us" }],
                    },
                ],
            },
            {
                type: "paragraph",
                children: [{ type: "text", text: "Retained second paragraph" }],
            },
        ],
    };
    const field = editableFields(original, "en").find((f) => f.value === "Bold phrase");
    const changed = writeInline(original, field, "Updated bold phrase");
    assert.deepEqual(changed.content.body.en.children[0].children[0], {
        type: "text",
        text: "Updated bold phrase",
        marks: ["strong"],
    });
    assert.deepEqual(
        changed.content.body.en.children[0].children[1],
        original.content.body.en.children[0].children[1],
    );
    assert.deepEqual(changed.content.body.en.children[1], original.content.body.en.children[1]);
});

test("Studio respects field length limits and does not convert text into HTML", () => {
    const original = node("hero");
    const field = { ...editableFields(original, "en")[0], maxLength: 6 };
    const changed = writeInline(original, field, "<img>🦁more");
    assert.equal(changed.content.headline.en, "<img>🦁");
});

test("Every catalogue field that has an effect remains reachable through the Studio inspector tabs", () => {
    function flatten(fields, prefix = "") {
        return fields.flatMap((field) =>
            field.type === "array" && field.item_fields
                ? flatten(field.item_fields, prefix + field.key + "[].")
                : [prefix + field.key],
        );
    }
    for (const family of modules) {
        // The space decides how many cards stand beside each other.
        const all = flatten(family.fields)
            .filter((key) => !["desktop_columns", "mobile_columns"].includes(key))
            .sort();
        const tabs = inspectorTabs
            .flatMap(([key]) => flatten(tabFields(family.fields, key)))
            .sort();
        assert.deepEqual(tabs, all, family.type_key);
    }
});

test("Adding an item from a filtered inspector tab retains identity and defaults from its complete schema", () => {
    for (const family of modules) {
        for (const [tab] of inspectorTabs) {
            for (const field of tabFields(family.fields, tab)) {
                if (!field.studio_item_fields) continue;
                const original = family.fields.find((value) => value.key === field.key);
                assert.deepEqual(field.studio_item_fields, original.item_fields);
                const seeded = defaults(field.studio_item_fields);
                if (original.item_fields.some((value) => value.key === "id"))
                    assert.match(seeded.id, /^[a-f0-9-]{36}$/);
                for (const child of original.item_fields)
                    if (child.default != null && !["id", "key"].includes(child.key))
                        assert.deepEqual(
                            seeded[child.key],
                            child.default,
                            family.type_key + "/" + tab + "/" + field.key + "/" + child.key,
                        );
            }
        }
    }
});

test("Editing or clearing one text keeps the texts beside it", () => {
    const source = {
        title: { en: "Original search title" },
        description: { en: "Retained English description" },
    };
    const before = structuredClone(source);
    let result;
    const fields = Fields({
        fields: [
            {
                key: "title",
                label: "SEO title",
                type: "localized_string",
                limits: { max_chars: 120 },
            },
        ],
        v: source,
        prefix: "metadata.",
        ctx: { lang: "en", media: [], actions: [] },
        set: (value) => {
            result = value;
        },
    });
    function findInput(element) {
        if (Array.isArray(element)) return element.map(findInput).find(Boolean);
        if (!element || typeof element !== "object") return null;
        if (element.type === "textarea") return element;
        return findInput(element.props?.children);
    }
    const input = findInput(fields);
    assert.ok(input);
    assert.equal(input.props.maxLength, 120);
    assert.equal(
        result,
        undefined,
        "Displaying optional settings must not create or modify stored metadata",
    );
    input.props.onChange({ target: { value: "New search title" } });
    assert.equal(result.title.en, "New search title");
    assert.deepEqual(result.description, source.description);
    input.props.onChange({ target: { value: "" } });
    assert.ok(!result.title?.en);
    assert.deepEqual(result.description, source.description);
    assert.deepEqual(source, before);
});

test("Brand logo reuse is explicit, checks ready image media and copies the reference independently", () => {
    const logo = {
        kind: "image",
        asset_id: "c4111111-1111-4111-8111-111111111111",
        decorative: false,
        alt: { en: "Brand logo" },
        focal_point: { x: 0.4, y: 0.6 },
    };
    const source = { headline: { en: "Retained headline" } };
    let changed;
    function findButton(element) {
        if (Array.isArray(element)) return element.map(findButton).find(Boolean);
        if (!element || typeof element !== "object") return undefined;
        if (element.type === "button" && element.props.children === "Use brand logo")
            return element;
        return findButton(element.props?.children);
    }
    function control(state = "ready", key = "image", brandLogoField = false) {
        return findButton(
            Fields({
                fields: [{ key, label: "Image", type: "media_ref" }],
                v: source,
                ctx: {
                    lang: "en",
                    studio: true,
                    brandLogoField,
                    settings: { theme: { logo } },
                    media: [{ id: logo.asset_id, state, mime: "image/webp" }],
                    actions: [],
                },
                set: (value) => {
                    changed = value;
                },
            }),
        );
    }
    const button = control();
    assert.ok(button);
    assert.equal(changed, undefined);
    button.props.onClick();
    assert.deepEqual(changed.image, logo);
    assert.notEqual(changed.image, logo);
    assert.notEqual(changed.image.alt, logo.alt);
    assert.deepEqual(changed.headline, source.headline);
    changed.image.alt.en = "Independent copy";
    assert.equal(logo.alt.en, "Brand logo");
    assert.equal(source.image, undefined);
    assert.equal(control("processing"), undefined);
    assert.equal(control("ready", "video_asset"), undefined);
    assert.equal(control("ready", "logo", true), undefined);
});

test("A newly selected image without a fit value renders safely and keeps media and fit controls distinct", () => {
    const logo = {
        asset_id: "c4111111-1111-4111-8111-111111111111",
        kind: "image",
        decorative: false,
        alt: { en: "Studio test logo" },
    };
    let changed;
    const fields = Fields({
        fields: [{ key: "logo", label: "Brand logo", type: "media_ref" }],
        v: { logo, corner_radius_px: 16 },
        ctx: {
            lang: "en",
            studio: true,
            brandLogoField: true,
            settings: { theme: {} },
            media: [
                {
                    id: logo.asset_id,
                    state: "ready",
                    mime: "image/webp",
                    name: "Studio logo.webp",
                    bytes: 100,
                    metadata: { alt: logo.alt },
                    variants: [{ file: "logo.webp", width: 100, height: 100 }],
                },
            ],
            actions: [],
            files: { controls: null },
        },
        set: (value) => {
            changed = value;
        },
    });
    const html = renderToStaticMarkup(fields);
    assert.match(html, /Brand logo fit/);
    assert.match(html, /Reset Logo/);
    assert.equal(changed, undefined);
    function findFit(element) {
        if (Array.isArray(element)) return element.map(findFit).find(Boolean);
        if (!element || typeof element !== "object") return undefined;
        if (element.type === Select && element.props.title === "Brand logo fit") return element;
        return findFit(element.props?.children);
    }
    const fit = findFit(fields);
    assert.equal(fit.props.value, "");
    fit.props.onChange("contain");
    assert.deepEqual(changed.logo, { ...logo, fit: "contain" });
    assert.equal(changed.corner_radius_px, 16);
    fit.props.onChange("");
    assert.deepEqual(changed.logo, logo);
    assert.equal(Object.hasOwn(changed.logo, "fit"), false);
});

test("Navigation settings stay module-wide while a card is selected", () => {
    const family = modules.find((m) => m.type_key === "icon_navigation");
    const draft = node(family.type_key, "grid", "soft_pulse", "swing");
    const card = draft.content.items[0];
    Object.assign(card, {
        design_preset: "flip_cards",
        animation_style: "pulse",
        image_treatment: "full_image",
    });
    const before = structuredClone(draft);
    const ctx = { node: draft, selectedCard: card.id, lang: "en", studio: true };
    for (const [tab, names] of [
        ["design", ["design_preset", "image_treatment", "box_space_px", "box_width_percent"]],
        ["motion", ["animation_style", "autoplay", "slide_mode", "interval_ms"]],
    ]) {
        const scope = inspectorScope(family, tab, "items", card);
        assert.equal(scope.moduleOnly, true);
        assert.equal(scope.chosenCard, undefined);
        assert.deepEqual(
            scope.activeFields.map((f) => f.key),
            names,
        );
        const controls = Fields({ fields: scope.activeFields, v: draft.content, ctx });
        const html = renderToStaticMarkup(controls);
        assert.doesNotMatch(html, /Use module default|items\.0\.|this card/);
        if (tab === "design") {
            assert.match(html, /Image shape/);
            assert.match(html, /value="soft_pulse" selected/);
            assert.match(html, /value="circle" selected/);
            // The sliders start at the size the box has now.
            assert.match(html, /Box height: 20 px/);
            assert.match(html, /Box width: 100%/);
            assert.doesNotMatch(html, /Reset box/);
        } else {
            assert.match(html, /Auto slide/);
            assert.match(html, /switches the whole section to the Rail layout/);
            assert.match(html, /Slide interval \(seconds\)/);
            assert.match(html, /min="1" max="20"/);
            assert.match(html, /value="swing" selected/);
        }
    }
    const image = inspectorScope(family, "image", "items", card);
    assert.equal(image.chosenCard, card);
    assert.deepEqual(
        image.activeFields[0].item_fields.map((f) => f.key),
        ["icon"],
    );
    const content = inspectorScope(family, "content", "items", card);
    assert.equal(content.chosenCard, card);
    assert.ok(content.activeFields[0].item_fields.some((f) => f.key === "label"));
    const promotion = modules.find((m) => m.type_key === "promotion_collection");
    assert.equal(inspectorScope(promotion, "design", "items", card).moduleOnly, false);
    assert.deepEqual(draft, before);
});

test("Auto slide switches to Rail and turning it off retains the interval and cards", () => {
    const draft = node("icon_navigation", "pill", "gentle_swing", "swing");
    const initial = { ...draft.content, interval_ms: 3750, autoplay: true };
    const running = navigationLayout(draft.variant, initial, "motion");
    assert.equal(running.variant, "rail");
    assert.equal(running.content.autoplay, true);
    assert.equal(running.content.items, draft.content.items);
    for (const variant of ["grid", "pill"]) {
        const next = navigationLayout(variant, running.content);
        assert.equal(next.variant, variant);
        assert.deepEqual(next.content, { ...initial, autoplay: false });
        assert.equal(navigationLayout("rail", next.content).content.autoplay, false);
    }
    assert.equal(initial.autoplay, true);
});

test("All 20 banner references are searchable and start with the same pairing in previews and the editor", () => {
    const codes = [];
    for (const { type_key, default_variant } of modules) {
        for (const option of bannerOptions(type_key)) {
            const { code, design, name, motion, description, variant } = option;
            codes.push(code);
            for (const term of [code.toLowerCase(), name, description])
                assert.ok(matchingBanners(type_key, term).includes(option), term);
            const settings = previewSettings(type_key, default_variant, design);
            const controls = renderToStaticMarkup(
                createElement(DesignControls, {
                    group: designGroup(type_key),
                    value: settings,
                }),
            );
            assert.ok(controls.includes(code + " · " + name));
            assert.ok(controls.includes(code + " · " + description.replaceAll("&", "&amp;")));
            assert.match(controls, /Combined banner/);
            const starter = previewModule(type_key, settings);
            assert.ok(starter.content.banner_kicker.en);
            const draft = node(type_key);
            delete draft.content.banner_mode;
            const existing = withBannerSelection(draft, {
                ...draft.content,
                design_preset: design,
            });
            for (const n of [starter, existing]) {
                assert.equal(n.variant, variant);
                assert.equal(n.content.banner_mode, true);
                assert.equal(n.content.design_preset, design);
                assert.equal(n.content.animation_style, motion);
            }
            assert.equal(existing.content.banner_kicker, undefined);
            const still = previewModule(type_key, { ...settings, animation: "none" });
            assert.equal(still.content.animation_style, "none");
        }
    }
    assert.deepEqual(
        codes,
        ["P", "C", "S", "F"].flatMap((prefix) => [1, 2, 3, 4, 5].map((number) => prefix + number)),
    );
    assert.equal(previewSettings("support_panel", "large_card", "paper_plane").banner, false);
});

test("Combined banners preserve legacy item overrides and only share design and motion", () => {
    for (const family of modules.filter((m) => bannerOptions(m.type_key).length)) {
        const { collection } = designGroup(family.type_key);
        const [first, second] = bannerOptions(family.type_key);
        const draft = node(family.type_key, first.variant, first.design, "none");
        delete draft.content.banner_mode;
        draft.style = {
            background_color: "transparent",
            typography: { heading: { font_size: 20 } },
        };
        const card = draft.content[collection]?.[0];
        if (card) Object.assign(card, { design_preset: second.design, animation_style: "none" });
        const before = structuredClone(draft);
        const fields = (tab, combined, selected) =>
            inspectorScope(family, tab, collection, selected, combined);
        assert.doesNotMatch(JSON.stringify(fields("content", false).activeFields), /banner_/);
        assert.deepEqual(withBannerSelection(draft, { ...draft.content }), before);
        const combined = withBannerSelection(draft, { ...draft.content, banner_mode: true });
        assert.equal(combined.content.animation_style, first.motion);
        assert.equal(combined.style, draft.style);
        for (const tab of ["design", "motion"]) {
            const scope = fields(tab, true, card);
            assert.equal(scope.moduleOnly, true);
            assert.equal(scope.chosenCard, undefined);
            assert.equal(
                scope.activeFields.some((f) => f.key === collection),
                false,
            );
        }
        assert.ok(fields("content", true).activeFields.some((f) => f.key === "banner_kicker"));
        if (card) {
            for (const tab of ["image", "content"])
                assert.equal(fields(tab, true, card).chosenCard, card);
            assert.equal(fields("design", false, card).chosenCard, card);
        }
        const custom = withBannerSelection(combined, {
            ...combined.content,
            animation_style: second.motion,
        });
        assert.equal(custom.content.animation_style, second.motion);
        const legacy = withBannerSelection(custom, { ...custom.content, banner_mode: false });
        assert.equal(legacy.content.banner_mode, false);
        assert.deepEqual(legacy.content[collection], before.content[collection]);
        assert.deepEqual(draft, before);
    }
});

test("The module background picker separates the theme, transparent and solid states", () => {
    const render = (color) =>
        renderToStaticMarkup(
            createElement(ModuleBackground, {
                color,
                set: () => assert.fail("render changed the background"),
            }),
        );
    assert.match(render(), /selected="">Theme default/);
    assert.match(render("transparent"), /value="transparent" selected/);
    assert.doesNotMatch(render("transparent"), /type="color"/);
    assert.match(render("#123abc"), /type="color" value="#123abc"/);
    assert.match(render("#123abc"), /Reset background/);
});

test("The Studio does not ask how many cards stand beside each other", () => {
    for (const family of modules)
        for (const [tab] of inspectorTabs)
            assert.doesNotMatch(
                JSON.stringify(tabFields(family.fields, tab).map((field) => field.key)),
                /desktop_columns|mobile_columns/,
                family.type_key,
            );
    const markup = renderToStaticMarkup(
        createElement(Style, { v: node("game_showcase"), ctx: { node: true } }),
    );
    assert.doesNotMatch(markup, /data-field="columns"/);
    // New sections still carry the counts that the contract requires.
    assert.ok(node("game_showcase").content.desktop_columns);
});

test("All module layouts can change and reset a background without editing their cards or sibling styles", () => {
    let layouts = 0;
    for (const family of modules) {
        for (const { key } of family.variants) {
            const draft = node(family.type_key, key);
            draft.style = { ...draft.style, text_color: "#123456", padding: 16 };
            const before = structuredClone(draft);
            const transparent = withModuleBackground(draft, "transparent");
            const solid = withModuleBackground(transparent, "#9080ff");
            assert.equal(transparent.style.background_color, "transparent");
            assert.equal(solid.style.background_color, "#9080ff");
            assert.equal(solid.content, draft.content);
            assert.deepEqual(withModuleBackground(solid), before);
            assert.deepEqual(draft, before, family.type_key + "/" + key);
            layouts++;
        }
    }
    assert.equal(modules.length, 28);
    assert.equal(layouts, 86);
});

test("Appearance & spacing retains the page color picker without duplicating the module background control", () => {
    function appearance(v) {
        return renderToStaticMarkup(
            createElement(Style, { v, ctx: { node: v.kind === "module" } }),
        );
    }
    for (const family of modules) {
        const markup = appearance(node(family.type_key));
        assert.doesNotMatch(markup, /data-field="background_color"/);
        assert.match(markup, /data-field="text_color"/);
    }
    const page = appearance({ style: { background_color: "#8199ff" } });
    assert.match(page, /data-field="background_color"/);
    assert.match(page, /value="#8199ff"/);
});

function typographyPanel(module) {
    return renderToStaticMarkup(
        createElement(ModuleTypography, {
            module,
            set: () => assert.fail("Opening typography must not write styles"),
        }),
    );
}

test("Every module layout offers its text types without creating default overrides", () => {
    for (const family of modules) {
        for (const variant of family.variants) {
            const draft = node(family.type_key, variant.key);
            const before = structuredClone(draft);
            const panel = typographyPanel(draft);
            assert.match(panel, /Typography by text type/);
            const roles = textRoles(draft);
            assert.ok(roles.length, family.type_key);
            for (const { key, label } of roles) {
                assert.ok(panel.includes('value="' + key + '"'), key);
                assert.ok(panel.includes(label), label);
            }
            assert.doesNotMatch(panel, / · Custom/);
            assert.deepEqual(draft, before);
        }
    }
});

test("The typography inspector marks overrides and keeps its toggles in sync with weight and style", () => {
    const draft = node("icon_navigation");
    const customized = withModuleTypography(draft, "label", {
        font_family: "monospace",
        font_size: 22,
        font_weight: 800,
        font_style: "italic",
        text_color: "#12ab56",
    });
    const panel = typographyPanel(customized);
    assert.match(panel, /Icon labels · Custom/);
    assert.doesNotMatch(panel, /Badges · Custom/);
    assert.match(panel, /value="monospace" selected/);
    assert.match(panel, /min="10" max="96" step="1"[^>]+value="22"/);
    assert.match(panel, /value="800" selected/);
    assert.match(panel, /value="italic" selected/);
    assert.match(panel, /type="color"[^>]+value="#12ab56"/);
    for (const name of ["Bold", "Italic"])
        assert.match(panel, new RegExp('aria-label="' + name + '"[^>]+aria-pressed="true"'));
    assert.deepEqual(withModuleTypography(customized, "label"), draft);
});

test("Typography changes affect a single role in the module and omit inherited properties on reset", () => {
    const draft = node("promotion_collection");
    draft.style = {
        background_color: "transparent",
        text_color: "#aa22aa",
        font_weight: 400,
    };
    const before = structuredClone(draft);
    const headings = withModuleTypography(draft, "heading", { font_size: 30 });
    const titles = withModuleTypography(headings, "title", {
        font_family: "serif",
        font_size: 20,
        text_color: "#fe2134",
    });
    const changed = withModuleTypography(titles, "title", {
        font_family: "",
        text_color: undefined,
    });
    assert.deepEqual(changed.style.typography, {
        heading: { font_size: 30 },
        title: { font_size: 20 },
    });
    assert.equal(changed.content, draft.content);
    assert.equal(titles.style.typography.title.font_family, "serif");
    const cleared = withModuleTypography(changed, "title", { font_size: undefined });
    assert.deepEqual(cleared, headings);
    assert.deepEqual(withModuleTypography(cleared, "heading"), before);
    assert.deepEqual(draft, before);
});

test("Studio icon and caption fields stay usable when only part of their value is set", () => {
    const icon = { key: "icon", type: "icon_ref" };
    const asset = { id: "a", name: "logo.webp", mime: "image/webp", state: "ready", variants: [{ file: 320 }] };
    const draw = (field, value, type) =>
        renderToStaticMarkup(
            createElement(Fields, {
                fields: [field],
                v: { [field.key]: value },
                set() {},
                ctx: { node: node(type), lang: "en", media: [asset], files: { items: [asset] }, settings: {}, actions: [] },
            }),
        );
    for (const type of ["icon_navigation", "payment_actions", "sticky_actions"]) {
        const html = draw(icon, { source: "asset", media: { asset_id: "a", kind: "icon", decorative: true } }, type);
        assert.match(html, /logo\.webp/);
        assert.doesNotMatch(html, /Unavailable/);
    }
    assert.doesNotMatch(draw({ key: "captions", type: "locale_asset_map" }, {}, "video"), /Unavailable/);
});
