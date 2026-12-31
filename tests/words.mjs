import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyBanner } from "../resources/js/banner-options.ts";
import { node } from "../resources/js/model.ts";
import { Page } from "../resources/js/render.tsx";
import { word, wordKeys } from "../resources/js/words.ts";

const render = (draft, words) =>
    renderToStaticMarkup(
        React.createElement(Page, {
            lang: "en",
            select: () => {},
            snapshot: { document: { nodes: [draft] }, settings: { words } },
        }),
    );

test("the contract lists exactly the words that the editor offers", () => {
    const schema = JSON.parse(fs.readFileSync("contracts/brand_settings.schema.json", "utf8"));
    const words = schema.$defs.BrandSettingsInput.properties.words;
    assert.deepEqual(Object.keys(words.properties), wordKeys);
    assert.equal(words.additionalProperties, false);
    assert.equal(new Set(wordKeys).size, wordKeys.length);
});

test("every offered word is used by the renderer", () => {
    const source = ["render", "form"]
        .map((name) => fs.readFileSync("resources/js/" + name + ".tsx", "utf8"))
        .join("\n");
    for (const key of wordKeys) assert.ok(source.includes('"' + key + '"'), key);
});

test("a brand's own words replace the standard ones, and an empty one doesn't", () => {
    assert.equal(word({ words: { Days: "ቀን" } }, "Days"), "ቀን");
    assert.equal(word({ words: { Days: "  " } }, "Days"), "Days");
    assert.equal(word({}, "Days"), "Days");
    assert.equal(word(undefined, "Days"), "Days");
    const countdown = node("countdown");
    countdown.content.ends_at = new Date(Date.now() + 90 * 3600 * 1000).toISOString();
    assert.match(render(countdown), /Hours/);
    const own = render(countdown, { Hours: "ሰዓት", Minutes: "ደቂቃ" });
    assert.match(own, /ሰዓት/);
    assert.match(own, /ደቂቃ/);
    assert.doesNotMatch(own, /Hours|Minutes/);
    assert.match(own, /Seconds/);
    const banner = applyBanner(countdown, "split_flap");
    assert.match(render(banner, { HOURS: "ሰዓት" }), /ሰዓት/);
    assert.doesNotMatch(render(banner, { HOURS: "ሰዓት" }), />HOURS</);
});
