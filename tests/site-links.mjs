// Short links such as /en/promotions: what counts as one, and the website it opens on.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import Ajv from "ajv/dist/2020.js";
import formats from "ajv-formats";
import {
    addressProblem,
    fullAddress,
    here,
    isShort,
    shortened,
    tidy,
} from "../resources/js/site-links.ts";

const good = ["/", "/en/promotions", "/en/casino?game=1&x={code}#top", "/en/%E1%8D%95", "/.//evil.example"];
const bad = [
    "//evil.example",
    "/\\evil.example",
    "\\/evil.example",
    "/\t/evil.example",
    "/en\n",
    "/\u0000/evil.example",
    "/en x",
    '/a"b',
    "/a<b",
    "en/promotions",
    "javascript:alert(1)",
    "",
    null,
    undefined,
    7,
];
const site = "https://kemer.example";

test("a short link never leaves the website", () => {
    for (const url of good) {
        assert.equal(isShort(url), true, url);
        assert.equal(new URL(fullAddress(url, site)).origin, site, url);
        assert.equal(fullAddress(url, null), null);
        assert.equal(addressProblem(url), "");
    }
    for (const url of bad) {
        assert.equal(isShort(url), false, String(url));
        assert.equal(fullAddress(url, site), null, String(url));
        if (url && typeof url === "string") assert.notEqual(addressProblem(url), "");
    }
    // Every other character that a browser could read in its own way.
    for (let code = 0; code < 0x3000; code++) {
        const url = "/" + String.fromCharCode(code) + "/evil.example";
        if (isShort(url)) assert.equal(new URL(site + url).origin, site, "character " + code);
        if (isShort(url)) assert.equal(new URL(url, site).origin, site, "character " + code);
    }
    assert.equal(fullAddress("https://t.me/support", site), "https://t.me/support");
});

test("the contracts accept the same links", () => {
    const schema = (name, part) => {
        const ajv = formats(new Ajv({ strict: false }));
        return ajv.compile({
            ...JSON.parse(fs.readFileSync(`contracts/${name}.schema.json`)),
            $ref: "#/$defs/" + part,
        });
    };
    const action = schema("module", "Action");
    const link = (url) =>
        action({ id: "a", type: "open_url", label: { en: "A" }, payload: { url }, target: "new_tab" });
    for (const url of [...good, "https://t.me/support"]) assert.equal(link(url), true, url);
    for (const url of bad) assert.equal(link(url), false, String(url));
});

test("a pasted address is tidied, and a wrong one says what to type", () => {
    assert.equal(tidy("  /en/promotions "), "/en/promotions");
    assert.equal(tidy("/en/ፕሮሞ"), "/en/%E1%8D%95%E1%88%AE%E1%88%9E");
    assert.equal(tidy("https://a.example/it's"), "https://a.example/it%27s");
    assert.equal(tidy("/\\evil.example"), "/\\evil.example");
    assert.match(addressProblem("//evil.example"), /one slash/);
    assert.match(addressProblem("kemer.example/en"), /Start with a slash/);
    assert.match(addressProblem("http://kemer.example"), /https/);
    assert.equal(addressProblem("https://kemer.example/en"), "");
});

const at = ({ around, search = "", referrer = "", top }) => {
    globalThis.window = { location: { search, ...(around && { ancestorOrigins: around }) } };
    window.top = top === undefined ? window : top;
    globalThis.document = { referrer };
};
const first = "https://first.example",
    second = "https://second.example",
    kemer = "https://cms.example",
    stranger = "https://evil.example";

test("the website of the player comes first, and the main one is the backup", () => {
    const sites = [first, second];
    const website = (where) => (at(where), here(sites).website);
    assert.equal(website({ around: [second] }), second);
    // The widget in a page in a website: the tab itself counts.
    assert.equal(website({ around: [kemer, second] }), second);
    assert.equal(website({ around: [first, second] }), second);
    assert.equal(website({ search: "?parent=" + encodeURIComponent(second) }), second);
    assert.equal(website({ referrer: second + "/en/page" }), second);
    // Nothing is known, or a stranger says so.
    assert.equal(website({}), first);
    assert.equal(website({ around: ["null"] }), first);
    assert.equal(website({ around: [stranger], search: "?parent=" + stranger, referrer: stranger + "/x" }), first);
    assert.equal(website({ referrer: first + ".evil.example/" }), first);
    at({});
    assert.equal(here([]).website, null);
    assert.equal(here(undefined).website, null);
});

test("a pasted address of an own website loses its domain, and nothing else", () => {
    const sites = [first, second];
    for (const [text, short] of [
        [second + "/en/promotions", "/en/promotions"],
        ["first.example/en/play/jetx?a=1#top", "/en/play/jetx?a=1#top"],
        ["HTTP://First.Example/en", "/en"],
        [" " + first + " ", "/"],
        [first + "?a=1", "/?a=1"],
        [first + "/en/ሀ b", "/en/%E1%88%80%20b"],
        [first + ".evil.example/en", null],
        [first + "ly/en", null],
        [first + ":8443/en", null],
        [first + "//evil.example", null],
        ["https://www.first.example/en", null],
        ["https://t.me/first.example/en", null],
        ["/en/promotions", null],
        ["", null],
    ])
        assert.equal(shortened(text, sites), short, text);
    assert.equal(shortened(first + "/en", []), null);
});

test("links stay in the tab, but never take the Studio away", () => {
    at({ around: [second] });
    assert.equal(here([first]).target, "_top");
    at({ top: { location: { pathname: "/admin/brands/1/pages" } } });
    assert.equal(here([first]).target, "_blank");
    at({ top: { location: { pathname: "/p/1" } } });
    assert.equal(here([first]).target, "_top");
    at({
        top: {
            get location() {
                throw new Error("another website");
            },
        },
    });
    assert.equal(here([first]).target, "_top");
});
