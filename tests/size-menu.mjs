// The Size menu on every kind of section, in every layout and design: each
// control it offers changes something, lands on the chosen size, can be saved,
// and lets nothing stand out of the page. Needs only the packages.
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import * as browsers from "playwright";
import { createServer } from "vite";

const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const schema = JSON.parse(fs.readFileSync("contracts/page_draft.schema.json"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const valid = ajv.compile({ ...schema, $ref: "#/$defs/ModuleNode" });

const server = await createServer({
    configFile: false,
    publicDir: "public",
    logLevel: "error",
    server: { port: 0, hmr: false },
});
await server.listen();
const address = server.resolvedUrls.local[0] + "tests/size/index.html";
const problems = [];
const offered = {};
const near = (a, b, by = 1.5) => Math.abs(a - b) <= by;

/** What each control promises, beside moving something. */
function promise(key, value, after, normal, nav) {
    const room = key === "box_width" && after.room;
    if (key === "box_width")
        return near(after.boxWidth, Math.max(Math.min(room, 240), (room * value) / 100), 3) || `box is ${after.boxWidth} of ${room}`;
    if (nav) {
        if (key === "picture_width") return near(after.stage[0], value) || `picture is ${after.stage}`;
        if (key === "picture_height") return near(after.stage[1], value) || `picture is ${after.stage}`;
        if (key === "gap") return near(after.gap, value) || `gap is ${after.gap}`;
        if (key === "name") return near(after.name, value) || `name is ${after.name}`;
        // Between its lowest and highest, the box is as high as the number says.
        if (key === "box_height")
            return near(after.navHeight - value, normal.navHeight - nav.box_height.now, 3) || `box is ${after.navHeight} high`;
        return true;
    }
    if (key === "gap") return near(after.gap, value) || `gap is ${after.gap}`;
    if (key === "card_width") return near(after.card, value, 2) || `card is ${after.card}`;
    if (key === "picture_height") return near(after.picture, value) || `picture is ${after.picture}`;
    if (key === "box_space") return near(after.space, value) || `space is ${after.space}`;
    if (key === "box_side") return near(after.side, value) || `side is ${after.side}`;
    return true;
}

async function run(engine, width) {
    const browser = await browsers[engine].launch();
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const at = engine + " " + width;
    page.on("pageerror", (error) => problems.push(`${at}: ${error.message}`));
    await page.route("**/media/**", (route) =>
        // A film stays on its first picture: it never arrives and never fails.
        route.request().resourceType() === "media"
            ? undefined
            : route.fulfill({ path: "public/design-presets/stadium.webp" }),
    );
    await page.goto(address);
    await page.waitForFunction(() => window.kemer, null, { timeout: 60000 });
    const cases = await page.evaluate(() => kemer.cases);
    for (const [i, { name, type }] of cases.entries()) {
        const found = await page.evaluate((i) => kemer.check(i), i);
        const say = (text) => problems.push(`${at} ${name}: ${text}`);
        if (found.lost) {
            say("not on the page");
            continue;
        }
        const nav = found.parts.picture_width && found.parts;
        const list = (offered[type] ??= new Set());
        for (const key of Object.keys(found.parts)) list.add(key);
        for (const { key, value, moved, style, ...after } of found.tries) {
            const label = `${key} ${value}`;
            const part = found.parts[key];
            if (!moved && (!part || Math.abs(value - part.now) > 1)) say(label + " moves nothing");
            const kept = promise(key, value, after, found.normal, nav);
            if (kept !== true) say(`${label}: ${kept}`);
            if (after.wide > 0 && found.normal.wide <= 0) say(`${label}: page too wide by ${after.wide}`);
            if (after.out.length && !found.normal.out.length) say(`${label}: stands out: ${after.out}`);
            if (after.loose) say(`${label}: ${after.loose} pictures do not fill their place`);
            if (!valid({ ...found.node, style })) say(`${label}: refused, ${ajv.errorsText(valid.errors)}`);
        }
    }
    console.log(at, cases.length, "sections");
    await browser.close();
}
try {
    const engines = (process.env.SIZE_ENGINES || "chromium,webkit").split(",");
    await Promise.all(engines.flatMap((engine) => [1280, 360].map((width) => run(engine, width))));
} finally {
    await server.close();
}
for (const [type, keys] of Object.entries(offered)) console.log(type + ": " + [...keys].join(", "));
console.log(problems.length + " problems\n" + problems.join("\n"));
assert.ok(!problems.length, problems.slice(0, 20).join("\n"));
