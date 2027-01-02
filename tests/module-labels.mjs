import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
    editorialModules,
    moduleChoices,
    moduleChoiceGroups,
    moduleDisplayName,
    moduleSearchTerms,
    updatedModuleLabels,
    updatedModuleNumber,
} from "../resources/js/module-labels.ts";
import { ModulePicker } from "../resources/js/module-picker.tsx";
import { label, modules, node } from "../resources/js/model.ts";

const catalogue = JSON.parse(fs.readFileSync("contracts/module_catalogue.json", "utf8"));
const expected = [
    ["M03", "icon_navigation", "1. Animated icon navigation"],
    ["M07", "payment_actions", "2. Payment banners"],
    ["M14", "countdown", "3. Countdown banners"],
    ["M16", "social_strip", "4. Social banners"],
    ["M28", "sticky_actions", "5. Floating & sticky banners"],
    ["M04", "promotion_collection", "6. Promotion cards carousel"],
    ["M15", "support_panel", "7. Support & contact panels"],
];

test("seven edited families have unique numbers and stable module identities", () => {
    assert.deepEqual(
        updatedModuleLabels.map(({ id, type_key, name }) => [id, type_key, name]),
        expected,
    );
    assert.deepEqual(
        updatedModuleLabels.map(({ number }) => number),
        [1, 2, 3, 4, 5, 6, 7],
    );
    for (const [id, type, name] of expected) {
        assert.ok(catalogue.modules.some((family) => family.id === id && family.type_key === type));
        assert.equal(moduleDisplayName(id), name);
        assert.equal(moduleDisplayName(type), name);
        assert.equal(moduleDisplayName({ id }), name);
        assert.equal(moduleDisplayName({ type_key: type }), name);
        assert.equal(updatedModuleNumber(type), Number(name[0]));
    }
    assert.equal(moduleDisplayName("M01"), "Hero banner");
    assert.equal(moduleDisplayName("divider"), "Divider");
    assert.equal(updatedModuleNumber("hero"), undefined);
});

test("editorial ordering puts the seven edited families first without modifying contracts or variants", () => {
    const before = structuredClone(catalogue.modules);
    const choices = moduleChoices(catalogue.modules);
    assert.equal(choices.length, 28);
    assert.deepEqual(
        choices.slice(0, 7).map((family) => [family.id, family.type_key, family.name]),
        expected,
    );
    const others = before.filter((family) => !expected.some(([id]) => family.id === id));
    assert.deepEqual(
        choices.slice(7),
        others.map((family) => ({ ...family, name: family.name.replace(/^\d+\. /, "") })),
    );
    assert.deepEqual(choices, editorialModules);
    assert.deepEqual(catalogue.modules, before);
    for (const choice of choices) {
        const source = before.find((family) => family.id === choice.id);
        assert.deepEqual({ ...choice, name: source.name }, source);
    }
    assert.equal(choices.flatMap((family) => family.variants).length, 87);
});

test("new module names preserve old names and useful search terms", () => {
    for (const [id, type, name] of expected) {
        const source = catalogue.modules.find((family) => family.id === id);
        const terms = moduleSearchTerms(type);
        assert.ok(terms.includes(source.name));
        assert.ok(terms.includes(name));
        assert.ok(terms.includes(id));
        assert.ok(terms.includes(type));
    }
    assert.match(moduleSearchTerms("payment_actions"), /deposit withdrawal/i);
    assert.match(moduleSearchTerms("support_panel"), /contact us/i);
    assert.match(moduleSearchTerms("sticky_actions"), /floating/i);
    assert.match(moduleSearchTerms("promotion_collection"), /bonuses cashback/i);
});

test("the shared editor model uses the same seven names and order without changing saved node identities", () => {
    assert.deepEqual(
        modules.slice(0, 7).map((family) => [family.id, family.type_key, family.name]),
        expected,
    );
    for (const [id, type, name] of expected) {
        assert.equal(label(type), name);
        assert.equal(node(type).type_key, type);
    }
    assert.equal(label("hero"), "Hero banner");
    assert.equal(label("divider"), "Divider");
});

test("module groups retain all families while filtered groups contain no empty headings", () => {
    const groups = moduleChoiceGroups(catalogue.modules);
    assert.deepEqual(
        groups.map((group) => [group.key, group.modules.length]),
        [
            ["updated", 7],
            ["other", 21],
        ],
    );
    assert.deepEqual(
        groups[0].modules.map((family) => family.id),
        expected.map(([id]) => id),
    );
    assert.equal(
        new Set(groups.flatMap((group) => group.modules.map((family) => family.id))).size,
        28,
    );
    assert.deepEqual(moduleChoiceGroups([]), []);
    assert.deepEqual(
        moduleChoiceGroups(catalogue.modules.filter((family) => family.id === "M01")).map(
            (group) => group.key,
        ),
        ["other"],
    );
});

test("the shared visual picker displays the numbered updated group first and preserves other modules", () => {
    const html = renderToStaticMarkup(createElement(ModulePicker, { onAdd() {}, readOnly: true }));
    assert.equal((html.match(/class="module-choice"/g) || []).length, 28);
    assert.equal((html.match(/class="module-library"/g) || []).length, 2);
    assert.ok(
        html.indexOf('data-module-group="updated"') < html.indexOf('data-module-group="other"'),
    );
    assert.deepEqual(
        Array.from(html.matchAll(/data-module-family="([^"]+)"/g), ([, type]) => type).slice(0, 7),
        expected.map(([, type]) => type),
    );
    assert.deepEqual(
        Array.from(html.matchAll(/data-updated-number="([^"]+)"/g), ([, number]) => Number(number)),
        [1, 2, 3, 4, 5, 6, 7],
    );
    assert.ok(html.includes('aria-label="Preview 1. Animated icon navigation"'));
    assert.ok(html.includes('aria-label="Preview 7. Support &amp; contact panels"'));
    assert.ok(html.includes('aria-label="Preview Hero banner"'));
    assert.ok(!html.includes("1. 2."));
});

test("picker search finds renamed modules by original or new wording", () => {
    for (const [query, type] of [
        ["deposit and withdrawal", "payment_actions"],
        ["6. Promotion cards", "promotion_collection"],
        ["Contact us", "support_panel"],
        ["D10", "promotion_collection"],
    ]) {
        const html = renderToStaticMarkup(
            createElement(ModulePicker, { filter: query, onAdd() {} }),
        );
        assert.ok(html.includes(`data-module-family="${type}"`), query);
        assert.equal((html.match(/class="module-choice"/g) || []).length, 1, query);
        assert.ok(!html.includes('data-module-group="other"'));
    }
});
