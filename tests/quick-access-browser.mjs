// The quick access on phones and computers: whole words, sharp drawings, a torn
// end that is large enough to press, and movement only when it was chosen.
// Needs only the packages. ENGINES names the browsers, such as chromium,webkit.
import assert from "node:assert/strict";
import fs from "node:fs";
import * as playwright from "playwright";
import { createServer } from "vite";

const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const server = await createServer({
    configFile: false,
    publicDir: "public",
    logLevel: "error",
    server: { port: 0, hmr: false },
});
await server.listen();
const origin = server.resolvedUrls.local[0].replace(/\/$/, "");
const engines = (process.env.ENGINES || "chromium").split(",");

function measure(root) {
    const box = (el) => {
        const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
        return { left, top, right, bottom, width, height };
    };
    const words = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        return { ...box(range), lines };
    };
    return [...root.querySelectorAll(".tile")].map((tile) => {
        const go = tile.querySelector(".go"), how = tile.querySelector(".how");
        const image = go.querySelector("img");
        return {
            ...box(tile),
            color: getComputedStyle(go).color,
            background: getComputedStyle(go).backgroundColor,
            go: { ...box(go), href: go.getAttribute("href"), target: go.target },
            how: how && {
                ...box(how),
                href: how.getAttribute("href"),
                target: how.target,
                says: how.textContent,
                words: words(how.querySelector("span").firstChild),
                play: getComputedStyle(how.querySelector("svg")).backgroundColor,
            },
            name: words(go.querySelector(".words > span")),
            line: words(go.querySelector(".line")),
            icon: box(go.querySelector(".symbol")),
            drawn: image.complete && image.naturalWidth > 0,
            file: image.currentSrc.split("/").at(-1),
        };
    });
}

try {
    for (const engine of engines) {
        const browser = await playwright[engine].launch();
        for (const width of [320, 360, 390, 768, 1024, 1280])
            for (const reducedMotion of ["no-preference", "reduce"]) {
                const page = await browser.newPage({
                    viewport: { width, height: 900 },
                    deviceScaleFactor: 2,
                    reducedMotion,
                });
                const errors = [];
                page.on("pageerror", (error) => errors.push(error.message));
                await page.goto(origin + "/tests/quick-access/index.html");
                await page.locator("[data-case=two] .collection").waitFor();
                // Pictures below the screen load when they come near.
                for (const one of await page.locator("[data-case]").all())
                    await one.scrollIntoViewIfNeeded();
                await page.waitForFunction(() =>
                    [...document.images].every((i) => i.complete && i.naturalWidth),
                );
                await page.evaluate(() => document.fonts.ready.then(() => scrollTo(0, 0)));
                const at = `${engine} ${width} ${reducedMotion} `;
                const look = (name) => page.locator(`[data-case=${name}]`).evaluate(measure);
                if (output && reducedMotion === "no-preference")
                    await page.screenshot({
                        path: `${output}/quick-access-${engine}-${width}.png`,
                        fullPage: true,
                    });
                assert.equal(
                    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
                    0,
                    at,
                );
                for (const name of ["amharic", "english", "still", "badge", "color", "long", "two"]) {
                    const tickets = await look(name);
                    const here = at + name + " ";
                    assert.equal(tickets.length, name === "two" ? 2 : 3, here);
                    // Below each other on a phone, and all in one row on a computer.
                    const rows = new Set(tickets.map(({ top }) => Math.round(top))).size;
                    if (width < 600) assert.equal(rows, tickets.length, here);
                    if (width >= 1000) assert.equal(rows, 1, here);
                    for (const one of tickets) {
                        const inside = (part, holder, what) =>
                            assert.ok(
                                part.left >= holder.left && part.right <= holder.right + 1 &&
                                    part.top >= holder.top && part.bottom <= holder.bottom + 1,
                                here + what + JSON.stringify([part, holder]),
                            );
                        inside(one.name, one.go, "name");
                        inside(one.line, one.go, "line");
                        inside(one.icon, one.go, "icon");
                        if (name !== "long") assert.equal(one.name.lines, 1, here + "name");
                        assert.ok(one.drawn, here + "has no drawing");
                        assert.ok(one.icon.right <= one.name.left, here + "the drawing is on the name");
                        assert.ok(one.go.height >= 64, here + one.go.height);
                        if (!one.how) continue;
                        inside(one.how.words, one.how, "how");
                        assert.ok(one.how.width >= 78 && one.how.height >= 90, here + "how");
                        assert.ok(Math.abs(one.go.right - one.how.left) < 1, here + "torn apart");
                        assert.ok(Math.abs(one.go.height - one.how.height) < 1, here + "heights");
                        if (name !== "long") assert.equal(one.how.words.lines, 1, here + "how");
                    }
                }
                const english = await look("english");
                assert.deepEqual(
                    english.map(({ go }) => [go.href, go.target]),
                    [
                        [origin + "/en/pages/3864/1", "_top"],
                        [origin + "/en/pages/3864/1#withdraw", "_top"],
                        ["https://t.me/Kemerbetsupportnew", "_blank"],
                    ],
                );
                assert.deepEqual(
                    english.map(({ how }) => how && [how.says, how.target]),
                    [["How to: Deposit", "_blank"], ["How to: Withdraw", "_blank"], null],
                );
                const colors = ["rgb(255, 224, 92)", "rgb(27, 43, 74)", "rgb(0, 132, 61)"];
                assert.deepEqual(english.map(({ background }) => background), colors, at);
                assert.equal(english[0].how.play, "rgb(0, 132, 61)");
                // A color behind the tickets leaves them as they are. The accent color is that of the video sign.
                const color = await look("color");
                assert.deepEqual(color.map(({ background }) => background), colors, at);
                assert.equal(color[0].color, "rgb(27, 43, 74)");
                assert.equal(color[0].how.play, "rgb(255, 224, 92)");
                // Who asked for less motion, or chose none, gets the drawings that stand still.
                const still = ["deposit.svg", "withdraw.svg", "support.svg"];
                assert.deepEqual((await look("still")).map(({ file }) => file), still, at);
                assert.deepEqual(
                    english.map(({ file }) => file),
                    reducedMotion === "reduce" ? still : ["deposit-moving.svg", "withdraw-moving.svg", "support.svg"],
                    at,
                );
                // A press reaches the part that it is on.
                const spot = await page.locator("[data-case=english]").evaluate((root) =>
                    [...root.querySelectorAll(".tile:first-child a")].map((a) => {
                        a.scrollIntoView({ block: "center" });
                        const { left, top, width, height } = a.getBoundingClientRect();
                        return document.elementFromPoint(left + width / 2, top + height / 2)?.closest("a") === a;
                    }),
                );
                assert.deepEqual(spot, [true, true], at);
                assert.deepEqual(errors, []);
                await page.close();
            }
        await browser.close();
        console.log(engine, "quick access PASS");
    }
} finally {
    await server.close();
}
