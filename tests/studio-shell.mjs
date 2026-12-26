import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
    StudioShell,
    StudioModuleLibrary,
    StudioDesignLibrary,
} from "../resources/js/studio-shell.tsx";
import { StudioCreate } from "../resources/js/studio-create.tsx";
import { Fields, Select } from "../resources/js/fields.tsx";
import { modules, node } from "../resources/js/model.ts";
const brand = { id: "brand-test", name: "Kemer", role: "Owner", inbox: true };
const session = {
    user: {
        name: "Sample owner",
        email: "owner@example.test",
        preferences: {},
    },
    brands: [brand],
    workspaces: [{ id: "workspace" }],
};
const shell = (b = brand, kind = "pages") =>
    renderToStaticMarkup(
        createElement(StudioShell, {
            brand: b,
            session: { ...session, brands: [b] },
            kind,
            go() {},
            create() {},
            newBrand() {},
            logout() {},
            children: createElement("h1", null, "Pages"),
        }),
    );
test("Studio navigation exposes the approved workspace areas and keeps account actions distinct", () => {
    const html = shell();
    for (const title of [
        "Overview",
        "Pages",
        "Module library",
        "Templates",
        "Media library",
        "Shared modules",
        "Standard footers",
        "Translations",
        "Forms",
        "Inbox",
        "Datasets",
        "Publishing",
        "Embeds &amp; domains",
        "Destinations",
        "Operations",
        "Brands",
        "Brand appearance",
        "Team &amp; access",
        "Activity log",
        "Archive",
        "Workspace settings",
        "Help &amp; shortcuts",
    ])
        assert.ok(html.includes(title), title);
    assert.ok(!html.includes("Full-site map"));
    // Only the occasional administration group starts closed.
    assert.equal(html.split('hidden=""').length - 1, 1);
    assert.match(html, /aria-expanded="false" aria-controls="studio-nav-settings"/);
    assert.ok(html.indexOf("Publishing") < html.indexOf('id="studio-nav-settings"'));
    assert.ok(html.includes('aria-label="Sign out"'));
    assert.ok(html.includes('aria-label="Search pages, modules and settings"'));
});
test("The open administration screen is never hidden in a closed group", () => {
    const html = shell(brand, "operations");
    assert.match(html, /aria-expanded="true" aria-controls="studio-nav-settings"/);
    assert.equal(html.split('hidden=""').length - 1, 0);
});
test("Viewer does not get staff, inbox or mutation quick actions", () => {
    const html = shell({ ...brand, role: "Viewer", inbox: false });
    assert.ok(!html.includes("Team &amp; access"));
    assert.ok(!html.includes("Activity log"));
    assert.ok(!html.includes(">Inbox<"));
    assert.ok(!html.includes(">Create<"));
    assert.ok(!html.includes("Create a page"));
    assert.ok(html.includes("Module library"));
});
test("Module library is a populated visual chooser with all original families", () => {
    const html = renderToStaticMarkup(
        createElement(StudioModuleLibrary, { edit: false, onAdd() {} }),
    );
    assert.equal((html.match(/class="module-choice"/g) || []).length, 28);
    assert.ok(html.includes("86 layouts"));
    assert.ok(!html.includes("Add this module"));
    assert.ok(html.includes("1. Hero"));
});
test("Design collection overview preserves all approved presets and six groups", () => {
    const html = renderToStaticMarkup(
        createElement(StudioDesignLibrary, { edit: false, onAdd() {} }),
    );
    assert.equal((html.match(/class="studio-design-group"/g) || []).length, 6);
    assert.equal((html.match(/class="studio-design-tile"/g) || []).length, 30);
    for (const name of ["3. Stacked Depth", "4. Panorama Rail", "5. Pocket Tiles"])
        assert.ok(html.includes(`<strong>${name}</strong>`), name);
    assert.ok(html.includes("<small>D10</small>"));
    assert.equal((html.match(/class="studio-game-art"/g) || []).length, 5);
    assert.equal((html.match(/src="\/design-presets\/fast-games\//g) || []).length, 20);
});
test("Studio can find Fast Games and pick any of the 20 icons on an existing navigation card", () => {
    for (const filter of ["Fast Games", "Aviator", "Jungle Wheel"]) {
        const html = renderToStaticMarkup(
            createElement(StudioModuleLibrary, { edit: false, filter }),
        );
        assert.match(html, /aria-label="Preview 1\. Animated icon navigation"/);
        assert.match(html, /data-module-family="icon_navigation"/);
    }
    const draft = node("icon_navigation", "pill", "gentle_swing");
    const fields = Fields({
        fields: [{ key: "icon", type: "icon_ref" }],
        v: draft.content.items[3],
        ctx: { lang: "en", node: draft, studio: true, media: [], actions: [], files: { controls: null } },
        set: () => assert.fail("Rendering must not update the card"),
    });
    const html = renderToStaticMarkup(fields);
    assert.equal((html.match(/<option value="game_/g) || []).length, 20);
    assert.match(html, /value="game_aviator" selected="">Fast Games · 4. Aviator/);
    assert.match(html, /aviator-still.webp/);
    assert.match(html, /<option value="heart"/);
});
test("promotion design controls expose Pocket Tiles for module defaults and individual cards without changing their motion", () => {
    const draft = node("promotion_collection", "cards_carousel", "depth", "cascade");
    const family = modules.find((family) => family.type_key === draft.type_key);
    const designFields = (fields) => fields.filter((field) =>
        ["design_preset", "animation_style"].includes(field.key),
    );
    const findSelect = (element, title) => {
        if (Array.isArray(element))
            return element.map((child) => findSelect(child, title)).find(Boolean);
        if (!element || typeof element !== "object") return undefined;
        if (element.type === Select && element.props.title === title) return element;
        return findSelect(element.props?.children, title);
    };
    const renderFields = (fields, value, prefix, set) => Fields({
        fields: designFields(fields),
        v: value,
        prefix,
        set,
        ctx: { lang: "am", node: draft, studio: true },
    });
    const original = structuredClone(draft);
    let updatedModule;
    const moduleControls = renderFields(family.fields, draft.content, "", (value) => {
        updatedModule = value;
    });
    const moduleDesign = findSelect(moduleControls, "Design");
    assert.ok(moduleDesign.props.items.some((choice) =>
        choice.id === "pocket" && choice.name === "5. Pocket Tiles · D10",
    ));
    moduleDesign.props.onChange("pocket");
    assert.equal(updatedModule.design_preset, "pocket");
    assert.equal(updatedModule.animation_style, "cascade");
    assert.deepEqual(updatedModule.items, original.content.items);
    assert.equal(updatedModule.items.length, 13);
    assert.equal(new Set(updatedModule.items.map((item) => item.artwork_preset)).size, 13);

    let updatedCard;
    const cardFields = family.fields.find((field) => field.key === "items").item_fields;
    const cardControls = renderFields(cardFields, draft.content.items[0], "items.0.", (value) => {
        updatedCard = value;
    });
    const cardDesign = findSelect(cardControls, "Design");
    const cardMotion = findSelect(cardControls, "Animation");
    assert.equal(cardDesign.props.emptyLabel, "Use module default");
    assert.equal(cardMotion.props.emptyLabel, "Use module default");
    assert.ok(cardDesign.props.items.some((choice) => choice.id === "pocket"));
    assert.deepEqual(cardMotion.props.items.map((choice) => choice.id),
        ["none", "slide", "float", "cascade", "tilt", "shine"]);
    cardDesign.props.onChange("pocket");
    assert.equal(updatedCard.design_preset, "pocket");
    assert.equal(updatedCard.animation_style, undefined);
    assert.deepEqual({ ...updatedCard, design_preset: undefined },
        { ...original.content.items[0], design_preset: undefined });

    const chosenCard = { ...updatedCard, animation_style: "shine" };
    const chosenControls = renderFields(cardFields, chosenCard, "items.0.", (value) => {
        updatedCard = value;
    });
    const chosenHtml = renderToStaticMarkup(chosenControls);
    assert.ok(chosenHtml.includes('<option value="pocket" selected="">5. Pocket Tiles · D10</option>'));
    assert.ok(chosenHtml.includes('<option value="shine" selected="">5. Light Sweep</option>'));
    findSelect(chosenControls, "Design").props.onChange("");
    assert.equal(updatedCard.design_preset, undefined);
    assert.equal(updatedCard.animation_style, "shine");
    assert.deepEqual(draft, original, "Changing a control must not mutate its input or sibling cards");
});
test("Create wizard starts with actual enabled brand languages", () => {
    const html = renderToStaticMarkup(
        createElement(StudioCreate, {
            kind: "pages",
            base: "brands/test/",
            settings: { locales: ["am"], default_locale: "am" },
            create() {},
        }),
    );
    assert.ok(html.includes('value="am" selected=""'));
    assert.ok(!html.includes('value="en"'));
    assert.ok(html.includes('aria-label="Creation steps"'));
    assert.ok(html.includes('required=""'));
});
