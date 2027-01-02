// The quick menu on phones and computers: equal buttons on one line, whole
// words, sharp drawings, short links, and movement only when it was chosen.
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
        const { left, top, right, width, height } = el.getBoundingClientRect();
        return { left, top, right, width, height };
    };
    const bar = root.querySelector(".collection");
    return {
        bar: box(bar),
        scrolls: bar.scrollWidth - bar.clientWidth,
        links: [...bar.querySelectorAll("a")].map((a) => {
            const label = a.querySelector("span:nth-child(2)");
            const words = document.createRange();
            words.selectNodeContents(label);
            const image = a.querySelector("img");
            return {
                ...box(a),
                href: a.getAttribute("href"),
                target: a.target,
                text: label.textContent,
                lines: new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size,
                words: box(words),
                icon: box(a.querySelector(".symbol")),
                drawn: !image || (image.complete && image.naturalWidth > 0),
                color: getComputedStyle(a).color,
                background: getComputedStyle(a).backgroundColor,
            };
        }),
        moving: root
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running" && a.constructor.name === "CSSAnimation")
            .length,
    };
}

try {
    for (const engine of engines) {
        const browser = await playwright[engine].launch();
        for (const width of [320, 360, 390, 768, 1280])
            for (const reducedMotion of ["no-preference", "reduce"]) {
                const page = await browser.newPage({
                    viewport: { width, height: 900 },
                    deviceScaleFactor: 2,
                    reducedMotion,
                });
                const errors = [];
                page.on("pageerror", (error) => errors.push(error.message));
                await page.goto(origin + "/tests/quick-menu/index.html");
                await page.locator("[data-case=games] .collection").waitFor();
                // Pictures below the screen load when they come near.
                for (const one of await page.locator("[data-case]").all())
                    await one.scrollIntoViewIfNeeded();
                await page.waitForFunction(() =>
                    [...document.images].slice(0, 28).every((i) => i.complete && i.naturalWidth),
                );
                await page.evaluate(() => document.fonts.ready.then(() => scrollTo(0, 0)));
                const at = `${engine} ${width} ${reducedMotion} `;
                const look = (name) => page.locator(`[data-case=${name}]`).evaluate(measure);
                if (output && reducedMotion === "no-preference")
                    await page.screenshot({
                        path: `${output}/quick-menu-${engine}-${width}.png`,
                        fullPage: true,
                    });
                if (output && reducedMotion === "no-preference" && width === 390)
                    for (const [i, time] of [0, 300, 700, 3200, 3700, 4800, 5100].entries()) {
                        await page.evaluate(
                            (time) =>
                                document
                                    .getAnimations()
                                    .forEach((a) => (a.pause(), (a.currentTime = time))),
                            time,
                        );
                        await page
                            .locator("[data-case=english]")
                            .screenshot({ path: `${output}/quick-menu-${engine}-move-${i}.png` });
                    }
                await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
                assert.equal(
                    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
                    0,
                    at,
                );
                for (const name of ["english", "amharic", "still", "badge", "deposit", "color"]) {
                    const { bar, links, scrolls } = await look(name);
                    const here = at + name + " ";
                    assert.equal(links.length, 4, here);
                    assert.ok(scrolls <= 0, here + "has to be swiped");
                    const wide = links.map((link) => link.width);
                    assert.ok(Math.max(...wide) - Math.min(...wide) < 1, here + wide);
                    for (const link of links) {
                        assert.equal(link.lines, 1, here + link.text + " is on two lines");
                        assert.ok(
                            link.words.left >= link.left && link.words.right <= link.right,
                            here + link.text,
                        );
                        assert.ok(link.height >= 64 && link.top === links[0].top, here + link.text);
                        assert.ok(link.drawn, here + link.text + " has no drawing");
                        assert.ok(
                            Math.abs(link.icon.width - (width < 660 ? 34 : 42)) < 1,
                            here + link.icon.width,
                        );
                    }
                    assert.ok(bar.height < 84, here + bar.height);
                }
                const english = await look("english");
                assert.deepEqual(
                    english.links.map(({ text, href, target }) => [text, href, target]),
                    [
                        ["Sport", origin + "/en/sport", "_top"],
                        ["Live sport", origin + "/en/sport/live", "_top"],
                        ["Games", origin + "/en/lobby/fastgames", "_top"],
                        ["Deposit", origin + "/en/pages/3864/1", "_top"],
                    ],
                );
                // The first button stands out, in the chosen accent color with letters that can be read.
                assert.deepEqual(
                    english.links.map((link) => link.background),
                    ["rgb(0, 132, 61)", ...Array(3).fill("rgba(0, 0, 0, 0)")],
                );
                const last = (await look("deposit")).links[3];
                assert.deepEqual(
                    [last.background, last.color],
                    ["rgb(255, 224, 92)", "rgb(0, 0, 0)"],
                );
                assert.equal((await look("color")).links[1].color, "rgb(255, 255, 255)");
                // Long words stay inside their button, and many buttons can be swiped.
                for (const link of (await look("long")).links)
                    assert.ok(
                        link.words.left >= link.left - 1 && link.words.right <= link.right + 1,
                        at + link.text,
                    );
                if (width < 700) assert.ok((await look("games")).scrolls > 0, at + "games");
                // Four drawings and the ring of the live matches. A calm phone keeps only the ring.
                assert.equal((await look("still")).moving, 0, at);
                assert.equal(english.moving, reducedMotion === "reduce" ? 1 : 5, at);
                assert.deepEqual(errors, []);
                await page.close();
            }
        await browser.close();
        console.log(engine, "quick menu PASS");
    }
} finally {
    await server.close();
}
