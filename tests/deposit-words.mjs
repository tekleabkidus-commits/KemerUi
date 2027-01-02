// The card of every design when the website wants a deposit first: both lines and
// both buttons can be read whole, in the widget and in the pop-up, from a narrow
// phone to a wide window.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as playwright from "playwright";
import { ownPopup, ownWidget, premium } from "../resources/js/promo/premium.ts";
import { popup, widget } from "../resources/js/promo/view.ts";

const folder = "resources/js/promo/";
const css = ["fonts.css", "../backdrop.css", "promo.css"]
    .map((name) => fs.readFileSync(folder + name, "utf8"))
    .join("")
    .replace(/@import [^;]+;/g, "")
    .replace(/url\("\.\/(fonts\/[^"]+)"\)/g, (_, file) => `url(data:font/woff2;base64,${fs.readFileSync(folder + file, "base64")})`);
const defaults = JSON.parse(fs.readFileSync("contracts/promo_defaults.json", "utf8"));
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const ends_at = "2027-01-01T14:20:00Z";
const rule = defaults.rules[0].text;
const cards = (big, go) => {
    const show = { now: Date.parse("2027-01-01T09:00:00Z"), show_end: true, result: "deposit", deposit: { amount: 250, go } };
    return [
        ...defaults.designs.map((design) => [design.id, (big ? popup : widget)({ kind: "live", id: "1", code: "KEMER500", amount: 5000, rule, ends_at, design }, show)]),
        ...premium.map((one) => [one.id, (big ? ownPopup : ownWidget)({ kind: "own", id: "1", player: "10482913", code: "KEMER500", amount: 5000, design: one.id, words: one.words, message: null, rule, ends_at }, show)]),
    ];
};
/** What can't be read, for each card. */
const problems = () =>
    [...document.querySelectorAll("section.card")].flatMap((card) => {
        const box = card.querySelector(".res.deposit");
        if (!box) return [card.id + ": no message"];
        const wrong = [];
        const place = (one) => one.getBoundingClientRect();
        const outer = place(card.firstElementChild.firstElementChild);
        const words = document.createRange();
        words.selectNodeContents(box.querySelector("span"));
        const lines = place(words),
            own = place(box);
        if (lines.top < own.top - 0.5 || lines.bottom > own.bottom + 0.5 || lines.left < own.left || lines.right > own.right) wrong.push(`words ${lines.height.toFixed(1)} high in a box of ${own.height.toFixed(1)}`);
        if (!card.dataset.big && own.bottom > outer.bottom) wrong.push("below the card");
        if (parseFloat(getComputedStyle(box).fontSize) < 12 || parseFloat(getComputedStyle(box.querySelector("small")).fontSize) < 11) wrong.push("too small");
        for (const one of card.querySelectorAll("[data-redeem],[data-deposit]")) {
            const button = place(one);
            if (button.top < own.bottom || button.height < 44 || one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 1 || button.right > outer.right) wrong.push("button " + one.textContent);
            if (!card.dataset.big && button.bottom > outer.bottom) wrong.push("button below the card");
        }
        const rule = card.querySelector(".rule,.grl");
        if (rule && place(rule).top < own.bottom) wrong.push("over the rule");
        if (card.scrollWidth > card.clientWidth) wrong.push("wider than the place");
        return wrong.map((one) => `${card.id}: ${one}`);
    });
for (const engine of (process.env.ENGINES || "chromium").split(",")) {
    const browser = await playwright[engine].launch(engine === "chromium" && process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    const page = await browser.newPage();
    const found = [];
    for (const [big, widths] of [
        [false, [296, 320, 345, 346, 360, 390, 430, 600, 699, 700, 768, 899, 900, 1049, 1050, 1248]],
        [true, [300, 320, 360, 390, 430]],
    ])
        for (const width of widths)
            for (const go of [true, false]) {
                await page.setViewportSize({ width: Math.max(width, 320), height: 700 });
                await page.setContent(`<style>${css}*{box-sizing:border-box}body{margin:0}section.card{width:${width}px;margin-bottom:12px}</style>${cards(big, go).map(([id, html]) => `<section class="card" id="${id}"${big ? " data-big=1" : ""}>${big ? `<div>${html}</div>` : html}</section>`).join("")}`);
                await page.evaluate(() => document.fonts.ready);
                found.push(...(await page.evaluate(problems)).map((one) => `${engine}, ${big ? "pop-up" : "widget"} ${width}${go ? "" : ", no way to deposit"}: ${one}`));
                if (output && go && [320, 390, 700, 1248].includes(width)) await page.screenshot({ path: `${output}/deposit-words-${engine}-${big ? "popup" : "widget"}-${width}.png`, fullPage: true });
            }
    await browser.close();
    { const sums = {}; for (const one of found) { const [a, , c] = one.split(': '); const k = a + ' | ' + c.replace(/[\d.]+ high.*/, 'high'); (sums[k] ||= []).push(one.split(': ')[1] + (/high/.test(c) ? c.replace(/[^\d. ]+/g, '') : '')); } for (const [k, v] of Object.entries(sums)) console.log('SUM ' + k + ' = ' + v.length + ' ' + v.slice(0, 6).join(',')); }
    assert.deepEqual(found.slice(0, 60), [], found.length + " cards can't be read");
}
console.log("Passed: the words for a deposit first fit in every design.");
