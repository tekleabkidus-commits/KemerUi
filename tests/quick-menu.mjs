import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { Page } from "../resources/js/render.tsx";
import { node } from "../resources/js/model.ts";
import { menuIcons } from "../resources/js/bundled-icons.ts";
import { menuWords, quickMenu } from "../resources/js/quick-menu.ts";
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
        }),
    );

test("the quick menu starts complete in both languages, with and without animation", () => {
    for (const language of Object.keys(menuWords))
        for (const moving of [true, false]) {
            const menu = quickMenu(language, moving);
            assert.ok(draft(menu), ajv.errorsText(draft.errors));
            assert.ok(published(menu), ajv.errorsText(published.errors));
            assert.deepEqual(
                menu.content.items.map((item) => item.label.en),
                menuWords[language].words,
            );
            assert.deepEqual(
                menu.content.items.map((item) => item.highlight),
                [true, false, false, false],
            );
            const html = render(menu);
            assert.equal(html.includes("data-menu-motion"), moving);
            assert.ok(!html.includes("data-custom-design"));
            assert.ok(!html.includes("★"));
        }
    assert.equal(describe(quickMenu()).name, "Quick menu");
});

test("its links are short, so they follow the domain of the player", () => {
    const menu = quickMenu();
    assert.ok(menu.actions.every((link) => isShort(link.payload.url)));
    for (const website of ["https://one.example", "https://two.example"])
        assert.deepEqual(
            [...render(menu, [website]).matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
            ["/en/sport", "/en/sport/live", "/en/lobby/fastgames", "/en/pages/3864/1"].map(
                (url) => website + url,
            ),
        );
});

test("the drawings are small files of our own, and designs of other layouts don't reach the bar", () => {
    assert.equal(menuIcons.length, 4);
    for (const { src, plain } of menuIcons) {
        assert.ok(plain);
        const svg = fs.readFileSync("public" + src, "utf8");
        assert.ok(svg.length < 3500, src + " " + svg.length);
        assert.doesNotMatch(svg, /<script|href|url\(/);
    }
    const games = node("icon_navigation", "slim_bar", "flip_cards", "flip");
    games.content.autoplay = true;
    assert.ok(!render(games).includes("kd-navigation"));
});
