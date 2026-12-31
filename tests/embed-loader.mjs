// The script on another website, with real servers: a browser that kept an old
// copy of the loader, and the phone view of the browser. Needs only the build.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const read = (file) => JSON.parse(fs.readFileSync(file));
const manifest = read("public/build/manifest.json");
const entry = manifest["resources/js/public.tsx"];
const output = process.env.KEMER_UI_OUTPUT;
if (output) fs.mkdirSync(output, { recursive: true });
const executablePath = process.env.CHROMIUM || "/usr/bin/chromium";
const current = fs.readFileSync("public/embed/v1/loader.js", "utf8");
// What browsers kept: no version, and a frame with only a percentage width.
const kept = current
    .replace(', "loader-" + version', "")
    .replace("width:100vw;max-width:100%", "width:100%");
assert.equal(kept.length < current.length, true);
// A version that introduces itself, from before the current one.
const earlier = current
    .replace(/const version = \d+/, "const version = 1")
    .replace("width:100vw;max-width:100%", "width:100%");
let loader = kept;
let refreshing = false;
let html = "";
let requests = [];
let site;
const listen = (handler) =>
    new Promise((resolve) => {
        const server = http.createServer(handler);
        server.listen(0, "127.0.0.1", () => resolve(server));
    });
const nodes = ["M04_promotion_collection", "M09_faq"].map((name) => {
    const node = read(`contracts/examples/modules/${name}.json`);
    return { ...node, style: { ...node.style, background_color: "transparent" } };
});
const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const cmsServer = await listen((request, response) => {
    const url = new URL(request.url, "http://cms");
    requests.push(url.pathname);
    // The hosting sends its files like this: no lifetime, and a date long ago,
    // from which a browser concludes that the file stays the same for years.
    const file = (body, type) =>
        response
            .writeHead(200, {
                "Content-Type": type,
                "Last-Modified": "Tue, 01 Jan 1980 00:00:01 GMT",
                ETag: `W/"${body.length}"`,
            })
            .end(body);
    if (url.pathname === "/embed/v1/loader.js") return file(loader, "text/javascript");
    if (url.pathname === "/bare")
        return response
            .writeHead(200, { "Content-Type": "text/html" })
            .end('<!doctype html><meta name="viewport" content="width=device-width"><p>Bare</p>');
    if (url.pathname === "/embed/v1/refresh" && refreshing)
        return response
            .writeHead(204, { "Clear-Site-Data": '"cache"', "Cache-Control": "no-store" })
            .end();
    if (url.pathname.startsWith("/build/assets/"))
        return file(
            fs.readFileSync("public" + path.posix.normalize(url.pathname)),
            types[path.extname(url.pathname)] || "application/octet-stream",
        );
    if (url.pathname === "/embed/pages/page") {
        const snapshot = {
            public_id: "page",
            release: "release_1",
            origins: [site],
            settings: { theme: { colors: { background: "#f7f9fe", text: "#17243c" } } },
            document: { default_locale: "en", locales: ["en"], nodes, settings: {} },
        };
        return response
            .writeHead(200, { "Content-Type": "text/html", "Cache-Control": "private, no-store" })
            .end(
                '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
                    [entry, ...entry.imports.map((i) => manifest[i])]
                        .flatMap((v) => v.css || [])
                        .map((name) => `<link rel="stylesheet" href="/build/${name}">`)
                        .join("") +
                    `</head><body style="margin:0"><div id="root"></div><script type="application/json" id="data">${JSON.stringify(snapshot).replaceAll("<", "\\u003c")}</script><script type="module" src="/build/${entry.file}"></script></body></html>`,
            );
    }
    response.writeHead(404).end();
});
const siteServer = await listen((_, response) =>
    response.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-store" }).end(html),
);
// Two names of this computer are two websites for a browser.
const cms = "http://127.0.0.1:" + cmsServer.address().port;
site = "http://localhost:" + siteServer.address().port;
const website = (css = "") =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f1f1f1;color:#111;font:16px system-ui}${css}</style></head><body><div class="top">KEMER</div><div class="wrap"><div class="container"><script async src="${cms}/embed/v1/loader.js?page=page"></script></div></div></body></html>`;

const inner = (page) => page.frames().find((frame) => frame.url().startsWith(cms));
const shown = async (page) => {
    await page.frameLocator("iframe").locator(".cms > section").first().waitFor();
    await page.waitForFunction(() => document.querySelector("iframe").style.height !== "400px");
    await page.waitForTimeout(300);
};
try {
    // A browser that knows the website keeps the old loader, also after it was
    // closed. Every visit here starts the browser again with what it kept.
    html = website();
    const visit = async (folder) => {
        requests = [];
        const context = await chromium.launchPersistentContext(folder, {
            executablePath,
            args: ["--site-per-process"],
        });
        try {
            const visitor = await context.newPage();
            await visitor.addInitScript(() => {
                try {
                    localStorage.removeItem("loader-refreshed");
                } catch {}
            });
            await visitor.goto(site);
            await shown(visitor);
            await visitor.waitForTimeout(1000);
            return {
                loaded: requests.filter((path) => path === "/embed/v1/loader.js").length,
                refreshed: requests.includes("/embed/v1/refresh"),
                width: await visitor.evaluate(() => document.querySelector("iframe").style.width),
            };
        } finally {
            await context.close();
        }
    };
    const results = {};
    for (const [name, copy] of Object.entries({ kept, earlier })) {
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), "visitor-"));
        loader = copy;
        // The very first start of a browser resets its cache at the next one.
        refreshing = false;
        for (let i = 0; i < 3; i++) await visit(folder);
        refreshing = true;
        loader = current;
        const visits = [];
        for (let i = 0; i < 3; i++) visits.push(await visit(folder));
        results[name] = visits;
    }
    console.log("::notice::visits " + JSON.stringify(results));
    // The next loaders replace themselves: the frame names the latest version.
    assert.equal(results.earlier[0].width, "100%", "the browser kept the copy");
    assert.equal(results.earlier[1].width, "100vw", "the next visit has the current loader");
    assert.equal(results.earlier[2].loaded, 0, "and keeps it");

    // The phone view of the browser: opened as on a computer, switched to a
    // phone, and loaded again there. On a screen as sharp as the phone's.
    const phones = async (scale, sizes, blocks) => {
        const browser = await chromium.launch({
            executablePath,
            args: ["--site-per-process", "--force-device-scale-factor=" + scale],
        });
        const found = {};
        try {
            const context = await browser.newContext({ viewport: null });
            const page = await context.newPage();
            const session = await context.newCDPSession(page);
            const measure = async () => ({
                window: await page.evaluate(() => document.documentElement.clientWidth),
                frame: await page.evaluate(
                    () => document.querySelector("iframe").getBoundingClientRect().width,
                ),
                inside: await inner(page).evaluate(() => innerWidth),
                sideways: await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth >
                        document.documentElement.clientWidth,
                ),
            });
            const ready = (block) =>
                block === "bare" ? page.waitForTimeout(500) : shown(page);
            for (const [block, content] of Object.entries(blocks))
                for (const width of sizes) {
                    html = content;
                    await session.send("Emulation.clearDeviceMetricsOverride");
                    await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
                    await page.goto(site);
                    await ready(block);
                    await session.send("Emulation.setDeviceMetricsOverride", {
                        width,
                        height: 900,
                        deviceScaleFactor: 3,
                        mobile: true,
                    });
                    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
                    await page.waitForTimeout(500);
                    const switched = await measure();
                    await page.reload();
                    await ready(block);
                    found[block + " " + width] = { switched, reloaded: await measure() };
                    if (width === 440 && output)
                        await page.screenshot({
                            path: `${output}/phone-view-${scale}x-${block}.png`,
                        });
                }
        } finally {
            await browser.close();
        }
        return found;
    };
    const blocks = {
        plain: website(),
        column: website(".wrap{display:flex;flex-direction:column;align-items:flex-start}"),
        centered: website(".wrap{display:flex;justify-content:center}"),
        inline: website(".container{display:inline-block}"),
        fit: website(".container{width:fit-content}"),
    };
    // Not ours to repair: with a phone of another sharpness than the computer's
    // screen, Chrome draws every frame of another website too small or too large.
    // The bare page has none of our code and shows the same.
    const bare = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><iframe src="${cms}/bare" style="width:100%;border:0"></iframe>`;
    console.log(
        "::notice::other sharpness " +
            JSON.stringify(await phones(2, [375, 440], { bare, plain: blocks.plain })),
    );
    loader = kept;
    console.log(
        "::notice::percentage only " + JSON.stringify(await phones(3, [440], blocks)),
    );
    loader = current;
    const found = await phones(3, [320, 360, 390, 430, 440, 450], blocks);
    console.log("::notice::phone " + JSON.stringify(found));
    for (const [name, views] of Object.entries(found))
        for (const [view, sizes] of Object.entries(views)) {
            const label = name + " " + view + " " + JSON.stringify(sizes);
            assert.equal(sizes.frame, sizes.window, label);
            assert.equal(sizes.inside, sizes.window, label);
            assert.equal(sizes.sideways, false, label);
            assert.equal(sizes.window, Number(name.split(" ")[1]), label);
        }
    console.log("An older loader is replaced, and the script fills a phone PASS");
} finally {
    cmsServer.closeAllConnections();
    siteServer.closeAllConnections();
    cmsServer.close();
    siteServer.close();
}
