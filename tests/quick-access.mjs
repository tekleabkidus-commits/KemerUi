import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { Page } from "../resources/js/render.tsx";
import { node } from "../resources/js/model.ts";
import { ticketIcons } from "../resources/js/bundled-icons.ts";
import { accessWords, quickAccess } from "../resources/js/quick-access.ts";
import { isShort } from "../resources/js/site-links.ts";
import { describe } from "../resources/js/studio/tree.ts";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const draft = ajv.compile({
    ...read("contracts/page_draft.schema.json"),
    $ref: "#/$defs/ModuleNode",
});
const published = ajv.compile(read("contracts/module.schema.json"));
const render = (document, websites) =>
    renderToStaticMarkup(
        React.createElement(Page, {
            lang: "en",
            snapshot: { document: { nodes: [document] }, websites },
            place: { website: websites?.[0] || null, target: "_top" },
        }),
    );

const links = (html) =>
    [...html.matchAll(/<a class="(\w+)"[^>]*? href="([^"]+)"[^>]*? target="([^"]+)"/g)].map((m) => m.slice(1));

test("the quick access starts complete in both languages, with and without animation", () => {
    for (const language of Object.keys(accessWords))
        for (const moving of [true, false]) {
            const access = quickAccess(language, moving);
            assert.ok(draft(access), ajv.errorsText(draft.errors));
            assert.ok(published(access), ajv.errorsText(published.errors));
            const { how, words } = accessWords[language];
            assert.deepEqual(
                access.content.items.map((item) => [item.label.en, item.line.en]),
                words,
            );
            const html = render(access);
            assert.equal(html.includes("data-menu-motion"), moving);
            assert.equal(html.includes("-moving.svg"), moving);
            assert.equal(html.split(how).length, 3);
            assert.ok(!html.includes("data-custom-design"));
        }
    assert.equal(describe(quickAccess()).name, "Quick access");
});

test("its own places follow the domain of the player, and every link opens in the same tab", () => {
    const access = quickAccess();
    assert.deepEqual(
        access.actions.map((link) => isShort(link.payload.url)),
        [true, false, true, false, false],
    );
    for (const website of ["https://one.example", "https://two.example"]) {
        const found = links(render(access, [website]));
        assert.deepEqual(
            found.map(([part]) => part),
            ["go", "how", "go", "how", "go"],
        );
        assert.deepEqual(
            found.map(([, url]) => url).filter((url) => url.startsWith(website)),
            [website + "/en/pages/3864/1", website + "/en/pages/3864/1#withdraw"],
        );
        for (const [, url, target] of found) assert.equal(target, "_top", url);
        assert.match(found[1][1], /^https:\/\/player\.mediadelivery\.net\/play\//);
        assert.notEqual(found[1][1], found[3][1]);
    }
});

test("the torn end shows only with its words and a link, and says what it explains", () => {
    const access = quickAccess();
    assert.match(render(access), /How to<span class="unseen">: Deposit<\/span>/);
    delete access.content.items[0].how_label;
    delete access.content.items[1].how_action;
    assert.ok(!render(access).includes('class="how"'));
    // Other layouts have no ends, also when a section was made of tickets before.
    const rail = { ...quickAccess(), variant: "rail" };
    assert.ok(!render(rail).includes("How to"));
});

test("the drawings are small files of our own", () => {
    assert.equal(ticketIcons.length, 3);
    for (const { src, moving, plain } of ticketIcons) {
        assert.ok(plain);
        for (const file of [src, moving].filter(Boolean)) {
            const svg = fs.readFileSync("public" + file, "utf8");
            assert.ok(svg.length < 2000, file + " " + svg.length);
            assert.doesNotMatch(svg, /<script|<style|href|url\(/);
            assert.equal(svg.includes("<animateTransform"), file === moving);
        }
    }
});
