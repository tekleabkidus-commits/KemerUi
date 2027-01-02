// A button, card, picture or slide without a link stays as it is, and is no
// link: a press does nothing. Every link that there is opens in the same tab.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Page } from "../resources/js/render.tsx";
import { UNLINKED, modules, node } from "../resources/js/model.ts";
import { defaultGames } from "../resources/js/bundled-icons.ts";
import { bannerOptions, applyBanner } from "../resources/js/banner-options.ts";
import { notice } from "../resources/js/promo/view.ts";
import { isFront, isNothing } from "../resources/js/site-links.ts";

const website = "https://site.example";
const live = (draft) =>
    renderToStaticMarkup(
        React.createElement(Page, {
            lang: "en",
            snapshot: { document: { nodes: [draft] }, websites: [website] },
            place: { website, target: "_top" },
        }),
    );
const fields = /^(action|action_id|action_ref|how_action|download_action|show_all_action|directions_action)$/;
/** The section with this address on each of its buttons, or with none chosen. */
function pointed(draft, url, target = "new_tab") {
    const made = structuredClone(draft);
    const walk = (value) => {
        if (!value || typeof value !== "object") return;
        for (const [key, child] of Object.entries(value))
            if (fields.test(key)) value[key] = url === undefined ? UNLINKED : "x";
            else walk(child);
    };
    walk(made.content);
    made.actions = url === undefined ? [] : [{ id: "x", type: "open_url", target, label: { en: "Go" }, payload: { url } }];
    return made;
}
const words = (html) => html.replace(/<[^>]*>/g, "|").replace(/\|+/g, "|");
const drafts = modules.flatMap((module) => [
    ...module.variants.map((variant) => node(module.type_key, variant.key || variant)),
    ...bannerOptions(module.type_key).slice(0, 3).map(({ design }) => applyBanner(node(module.type_key), design)),
]);

test("without a link every section looks the same, and nothing in it is a link", () => {
    let buttons = 0;
    for (const draft of drafts) {
        const full = live(pointed(draft, "https://other.example/page"));
        buttons += full.split("<a ").length - 1;
        for (const url of [undefined, "", "#", "/#"]) {
            const html = live(pointed(draft, url));
            const at = `${draft.type_key} ${draft.variant} ${url}`;
            assert.doesNotMatch(html, /<a [^>]*href=/, at);
            // A section that takes the words from its link has none before one is chosen.
            if (url !== undefined) assert.equal(words(html), words(full), at);
        }
    }
    assert.ok(buttons > 100, String(buttons));
});

test("every link opens in the tab of the website, whatever was saved with it", () => {
    for (const draft of drafts)
        for (const url of ["/en/promotions", "https://other.example/page"])
            for (const target of ["new_tab", "embed"]) {
                const html = live(pointed(draft, url, target));
                for (const [link] of html.matchAll(/<a [^>]*href=[^>]*>/g))
                    assert.match(link, /target="_top"/, `${draft.type_key} ${draft.variant} ${url}`);
            }
});

test("a game that was saved with the front page opens its own page", () => {
    for (const type of ["icon_navigation", "game_showcase"])
        for (const url of [website, website + "/", website + "/en", "/", "/en/"]) {
            const html = live(pointed(node(type), url));
            for (const { link } of defaultGames) assert.ok(html.includes(`href="${website + link}"`), type + url + link);
        }
    // A picture of its own instead of our drawing: the name says which game it is.
    const own = pointed(node("icon_navigation"), website);
    for (const item of own.content.items) item.icon = { source: "asset", key: "information" };
    for (const { link } of defaultGames) assert.ok(live(own).includes(`href="${website + link}"`), link);
    own.content.items[2].label = { en: "Something else" };
    assert.ok(!live(own).includes(defaultGames[2].link));
    // Any other address stays what somebody typed.
    const html = live(pointed(node("game_showcase"), "/en/promotions"));
    assert.ok(!html.includes(website + defaultGames[2].link));
    for (const url of ["https://site.example.evil/", "https://other.example", "/en/sport", "/en?a=1", "", undefined])
        assert.equal(isFront(url, [website]), false, String(url));
    for (const url of ["", "#", "/#", " ", "https://", undefined, null]) assert.equal(isNothing(url), true, String(url));
    for (const url of ["/", "/en#withdraw", website]) assert.equal(isNothing(url), false, url);
});

test("the button of an announcement without a link stays, and is no button to press", () => {
    const html = notice({ image: null, design: null, note: [], background: "light", button: { text: "Join us", url: "" } }, 0);
    assert.match(html, /<span>Join us<\/span>/);
    assert.doesNotMatch(html, /<a|<button/);
});
