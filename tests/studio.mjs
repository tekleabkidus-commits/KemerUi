import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Fields, Records, Select } from "../resources/js/fields.tsx";
import { linkKey, linkTarget } from "../resources/js/links.tsx";
import { UNLINKED, blank, modules, node } from "../resources/js/model.ts";
import { ModulePicker } from "../resources/js/module-picker.tsx";
import { csvCell } from "../resources/js/studio/data.tsx";
import { starterDocument, starters } from "../resources/js/studio/items.tsx";
import {
    duplicate,
    explain,
    fillLinks,
    groupsFor,
    move,
    moveInto,
    outline,
    remove,
} from "../resources/js/studio/tree.ts";
import { fromLocal, showDate, toLocal } from "../resources/js/zone.ts";

const ids = (nodes) => nodes.map((n) => n.id);

test("every starting point makes a page of fresh sections with its own title", () => {
    for (const { id, sections } of starters) {
        const page = starterDocument("pages", "Summer", id);
        assert.equal(page.settings.title.en, "Summer");
        assert.deepEqual(page.locales, ["en"]);
        assert.deepEqual(
            page.nodes.map((n) => n.type_key),
            sections,
        );
        const again = starterDocument("pages", "Summer", id);
        assert.ok(ids(page.nodes).every((key) => !ids(again.nodes).includes(key)));
    }
});

test("moving, copying and removing sections never changes the others", () => {
    const [a, b, c] = ["hero", "faq", "legal"].map((type) => node(type));
    const group = { ...node("group"), children: [node("countdown")] };
    const nodes = [a, b, group, c];
    const before = structuredClone(nodes);
    const row = (list, id) => outline(list).find(({ n }) => n.id === id);

    assert.deepEqual(ids(move(nodes, row(nodes, c.id), 0)), ids([c, a, b, group]));
    assert.deepEqual(ids(remove(nodes, row(nodes, b.id))), ids([a, group, c]));
    const copied = duplicate(nodes, row(nodes, a.id));
    assert.equal(copied.nodes.length, 5);
    assert.equal(copied.nodes[1].id, copied.id);
    assert.notEqual(copied.id, a.id);
    assert.deepEqual(copied.nodes[1].content.headline, a.content.headline);

    assert.deepEqual(
        groupsFor(outline(nodes), row(nodes, a.id)).map(({ n }) => n.id),
        [group.id],
    );
    const inside = moveInto(nodes, row(nodes, a.id), group.id);
    assert.deepEqual(ids(inside), ids([b, group, c]));
    assert.deepEqual(ids(inside[1].children), ids([group.children[0], a]));
    assert.deepEqual(nodes, before);
});

test("one link can fill every button that has none, and leaves chosen links alone", () => {
    const page = starterDocument("pages", "Links", "home");
    const promotions = page.nodes.find((n) => n.type_key === "promotion_collection");
    // Ready-made cards know their page, so two of them lose it here.
    promotions.content.items[0].action = "mine";
    promotions.content.items[1].action = UNLINKED;
    const link = {
        id: "link-1",
        type: "open_url",
        target: "new_tab",
        label: { en: "Open" },
        payload: { url: "https://example.com" },
    };
    const own = fillLinks(page, link, false);
    assert.ok(!JSON.stringify(own).includes(UNLINKED));
    for (const n of own.nodes)
        assert.equal(
            (n.actions || []).some(({ id }) => id === "link-1"),
            JSON.stringify(n.content).includes('"link-1"'),
        );
    assert.equal(
        own.nodes.find((n) => n.type_key === "promotion_collection").content.items[0].action,
        "mine",
    );
    const shared = fillLinks(page, { id: "deposit" }, true);
    assert.ok(JSON.stringify(shared).includes('"deposit"'));
    // Ready-made buttons came with their own links. Nothing else got one.
    assert.deepEqual(shared.nodes.map((n) => n.actions), page.nodes.map((n) => n.actions));
    assert.deepEqual(own.nodes[0], page.nodes[0]);
});

test("a problem names the section and the field in plain words", () => {
    const page = starterDocument("pages", "Problems", "home");
    assert.equal(
        explain("/nodes/1/content/image · The required properties (image) are missing", page),
        "Hero banner: image is empty.",
    );
    assert.equal(
        explain("/nodes/2/content/items/3/title/en · Minimum string length is 1, found 0", page),
        "6. Promotion cards carousel, item 4: title is empty.".replace(/^\d+\. /, ""),
    );
    assert.equal(
        explain("/nodes/0/content/dataset_id · The required properties (dataset_id) are missing", {
            nodes: [node("leaderboard")],
        }),
        "Leaderboard: table is empty.",
    );
    assert.equal(
        explain("/nodes · Array should have at least 1 items, 0 found"),
        "Add a section to the page first.",
    );
    assert.equal(
        explain("/records/1/public_alias · Minimum string length is 1, found 0", { records: [] }),
        "Row 2: name is empty.",
    );
    assert.equal(explain("End must follow start."), "End must follow start.");
});

test("links get readable, unused keys and say where they go", () => {
    assert.equal(linkKey("Deposit now!", []), "deposit-now");
    assert.equal(linkKey("Deposit now", ["deposit-now", "deposit-now-2"]), "deposit-now-3");
    assert.equal(linkKey("★", []), "link");
    assert.equal(
        linkTarget({ type: "open_url", payload: { url: "https://example.com/a" } }),
        "example.com/a",
    );
    assert.equal(
        linkTarget({ type: "open_page", payload: { page_public_id: "p" } }, [
            { id: "p", name: "Offers" },
        ]),
        "Offers",
    );
});

test("spreadsheet cells keep their text and cannot run as formulas", () => {
    assert.equal(csvCell('Hello, "Studio"\nnext line'), '"Hello, ""Studio""\nnext line"');
    for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", "  =1+1", "\t=1+1", "\r=1+1", "\n=1+1"])
        assert.equal(csvCell(value), "\"'" + value + '"');
    assert.equal(csvCell(null), '""');
    assert.equal(csvCell("Receipt 123"), '"Receipt 123"');
});

test("dates are shown and typed in the workspace time zone", () => {
    const value = "2026-12-25T21:30:00Z";
    assert.match(showDate(value), /Dec 26, 2026/);
    assert.match(showDate(value, "UTC"), /Dec 25, 2026/);
    assert.equal(showDate("invalid-date"), "invalid-date");
    assert.equal(showDate(null), "—");
    assert.equal(toLocal(value, "Africa/Addis_Ababa"), "2026-12-26T00:30");
    assert.equal(fromLocal("2026-12-26T00:30", "Africa/Addis_Ababa"), "2026-12-25T21:30:00.000Z");
    // Both sides of a clock change.
    for (const time of ["2026-03-29T00:30", "2026-03-29T03:30", "2026-10-25T04:00"])
        assert.equal(toLocal(fromLocal(time, "Europe/Berlin"), "Europe/Berlin"), time);
});

test("a new row or question is complete from the start", () => {
    const add = (value) => {
        let next;
        const walk = (element) => {
            if (Array.isArray(element)) return element.map(walk);
            if (!element || typeof element !== "object") return;
            if (element.type === Fields) return walk(Fields(element.props));
            if (element.type === "button" && /^\+ Add/.test(String(element.props.children)))
                element.props.onClick();
            walk(element.props?.children);
        };
        walk(Records({ v: value, ctx: { actions: [] }, set: (changed) => (next ??= changed) }));
        return next;
    };
    const ranking = add(add({ kind: "leaderboard", records: [] }));
    assert.deepEqual(
        ranking.records.map(({ rank, public_alias, score }) => [rank, public_alias, score]),
        [
            [1, "Player 1", "0"],
            [2, "Player 2", "0"],
        ],
    );
    assert.ok(ranking.records.every((row) => row.id && Date.parse(row.observed_at)));
    assert.equal(add({ kind: "agents", records: [] }).records[0].contact_action_id, UNLINKED);
    assert.deepEqual(add(blank("form-definitions")).fields[0], {
        key: "question_1",
        label: { en: "Question 1" },
        input_type: "text",
        required: false,
        options: [],
    });
});

test("the ready designs show all presets in their groups", () => {
    const html = renderToStaticMarkup(
        createElement(ModulePicker, { view: "designs", readOnly: true }),
    );
    assert.equal((html.match(/data-design="/g) || []).length >= 30, true);
    for (const name of ["Stacked Depth", "Panorama Rail", "Pocket Tiles"])
        assert.ok(html.includes(name), name);
});

test("Studio can find Fast Games and pick any of the 33 icons on an existing navigation card", () => {
    for (const filter of ["Fast Games", "Aviator", "Jungle Wheel", "Bingo Star"]) {
        const html = renderToStaticMarkup(createElement(ModulePicker, { readOnly: true, filter }));
        assert.match(html, /aria-label="Preview 1\. Animated icon navigation"/);
        assert.match(html, /data-module-family="icon_navigation"/);
    }
    const draft = node("icon_navigation", "pill", "gentle_swing");
    const fields = Fields({
        fields: [{ key: "icon", type: "icon_ref" }],
        v: draft.content.items[2],
        ctx: { lang: "en", node: draft, media: [], actions: [], files: { controls: null } },
        set: () => assert.fail("Rendering must not update the card"),
    });
    const html = renderToStaticMarkup(fields);
    assert.equal((html.match(/<option value="game_/g) || []).length, 33);
    assert.match(html, /value="game_aviator" selected="">Fast Games · 3. Aviator/);
    assert.match(html, /aviator-name-still.webp/);
    assert.match(html, /value="game_live_sport">Fast Games · 2. Live Sport/);
    assert.match(html, /<option value="heart"/);
});
test("promotion design controls expose Pocket Tiles for module defaults and individual cards without changing their motion", () => {
    const draft = node("promotion_collection", "cards_carousel", "depth", "cascade");
    const family = modules.find((family) => family.type_key === draft.type_key);
    const designFields = (fields) =>
        fields.filter((field) => ["design_preset", "animation_style"].includes(field.key));
    const findSelect = (element, title) => {
        if (Array.isArray(element))
            return element.map((child) => findSelect(child, title)).find(Boolean);
        if (!element || typeof element !== "object") return undefined;
        if (element.type === Select && element.props.title === title) return element;
        return findSelect(element.props?.children, title);
    };
    const renderFields = (fields, value, prefix, set) =>
        Fields({
            fields: designFields(fields),
            v: value,
            prefix,
            set,
            ctx: { lang: "en", node: draft },
        });
    const original = structuredClone(draft);
    let updatedModule;
    const moduleControls = renderFields(family.fields, draft.content, "", (value) => {
        updatedModule = value;
    });
    const moduleDesign = findSelect(moduleControls, "Design");
    assert.ok(
        moduleDesign.props.items.some(
            (choice) => choice.id === "pocket" && choice.name === "5. Pocket Tiles · D10",
        ),
    );
    moduleDesign.props.onChange("pocket");
    assert.equal(updatedModule.design_preset, "pocket");
    assert.equal(updatedModule.animation_style, "cascade");
    assert.deepEqual(updatedModule.items, original.content.items);
    assert.equal(updatedModule.items.length, 14);
    assert.equal(new Set(updatedModule.items.map((item) => item.artwork_preset)).size, 14);

    let updatedCard;
    const cardFields = family.fields.find((field) => field.key === "items").item_fields;
    const cardControls = renderFields(cardFields, draft.content.items[0], "items.0.", (value) => {
        updatedCard = value;
    });
    const cardDesign = findSelect(cardControls, "Design");
    const cardMotion = findSelect(cardControls, "Animation");
    assert.equal(cardDesign.props.emptyLabel, "Same as the section");
    assert.equal(cardMotion.props.emptyLabel, "Same as the section");
    assert.ok(cardDesign.props.items.some((choice) => choice.id === "pocket"));
    assert.deepEqual(
        cardMotion.props.items.map((choice) => choice.id),
        ["none", "slide", "float", "cascade", "tilt", "shine"],
    );
    cardDesign.props.onChange("pocket");
    assert.equal(updatedCard.design_preset, "pocket");
    assert.equal(updatedCard.animation_style, undefined);
    assert.deepEqual(
        { ...updatedCard, design_preset: undefined },
        { ...original.content.items[0], design_preset: undefined },
    );

    const chosenCard = { ...updatedCard, animation_style: "shine" };
    const chosenControls = renderFields(cardFields, chosenCard, "items.0.", (value) => {
        updatedCard = value;
    });
    const chosenHtml = renderToStaticMarkup(chosenControls);
    assert.ok(
        chosenHtml.includes('<option value="pocket" selected="">5. Pocket Tiles · D10</option>'),
    );
    assert.ok(chosenHtml.includes('<option value="shine" selected="">5. Light Sweep</option>'));
    findSelect(chosenControls, "Design").props.onChange("");
    assert.equal(updatedCard.design_preset, undefined);
    assert.equal(updatedCard.animation_style, "shine");
    assert.deepEqual(
        draft,
        original,
        "Changing a control must not mutate its input or sibling cards",
    );
});
