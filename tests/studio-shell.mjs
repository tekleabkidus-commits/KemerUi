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
const shell = (b = brand) =>
    renderToStaticMarkup(
        createElement(StudioShell, {
            brand: b,
            session: { ...session, brands: [b] },
            kind: "pages",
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
        "Design &amp; motion",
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
        "Full-site map",
        "Help &amp; shortcuts",
    ])
        assert.ok(html.includes(title), title);
    assert.ok(html.includes('aria-label="Sign out"'));
    assert.ok(html.includes('aria-label="Search pages, modules and settings"'));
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
    assert.equal((html.match(/class="studio-design-tile"/g) || []).length, 29);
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
