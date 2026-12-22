import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { chromium } from "playwright";
if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Local test only");
const queue = () =>
    console.log(
        "Runtime and Redis sample",
        execFileSync("php", ["tests/load-status.php"], {
            encoding: "utf8",
        }).trim(),
    );
queue();
const { linked: pageId, mix } = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "hero", "load"]),
)[1];
const servers = [];
function start() {
    const proc = spawn(
        "php",
        ["-S", "127.0.0.1:0", "../tests/load-router.php"],
        { cwd: "public" },
    );
    servers.push(proc);
    return new Promise((resolve, reject) => {
        proc.once("exit", () => reject(Error("Server stopped")));
        proc.stderr.on("data", (line) => {
            const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
            if (url) resolve(url);
        });
    });
}
const stats = (values) => {
    const ordered = values.toSorted((a, b) => a - b);
    return [0.5, 0.75, 0.95, 1].map(
        (q) => +ordered[Math.ceil(ordered.length * q) - 1].toFixed(3),
    );
};
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
    const pool = await Promise.all(Array.from({ length: 4 }, start));
    console.log(
        "OPS-006 local cloud Debian amd64 (provider region unavailable), loopback, 4 PHP CLI servers, PostgreSQL, local private disk, no CDN. Published alternating M01 image_left and M01 + M09 FAQ + M10 guide pages, 720x1080 deterministic textured mobile source. Percentiles p50/p75/p95/max.",
    );
    const path = "/p/" + pageId;
    const read = async (i) => {
        const t = performance.now();
        const mixed = i % 2 === 1;
        const r = await fetch(
            pool[i % pool.length] + (mixed ? "/p/" + mix : path),
        );
        const html = await r.text();
        assert.equal(r.status, 200);
        assert.ok(html.includes("Updated") && html.includes("image_left"));
        assert.equal(html.includes("Example question"), mixed);
        return [performance.now() - t, Buffer.byteLength(html)];
    };
    const cold = await Promise.all(pool.map((_, i) => read(i)));
    console.log(
        "First HTTP access per process (OS and DB caches uncontrolled) ms",
        stats(cold.map((x) => x[0])),
        "HTML bytes",
        cold.slice(0, 2).map((x) => x[1]),
    );
    for (const concurrency of [1, 4, 12]) {
        let counter = 0;
        const times = [];
        const start = performance.now();
        await Promise.all(
            Array.from({ length: concurrency }, async () => {
                while (counter < 120) {
                    const i = counter++;
                    const [ms, bytes] = await read(i);
                    assert.equal(bytes, cold[i % 2][1]);
                    times.push(ms);
                }
            }),
        );
        console.log(
            "Warm requests, 0 errors",
            times.length,
            "concurrent",
            concurrency,
            "ms",
            stats(times),
            "requests/s",
            ((times.length * 1000) / (performance.now() - start)).toFixed(1),
        );
    }
    console.log(
        "Chromium",
        browser.version(),
        "390x844 CSS px DPR 2, 2x CPU slowdown, 80 ms latency 10/2 Mbps, fresh context and disabled HTTP cache per navigation. LCP sampled after image decode + fonts + 600 ms.",
    );
    for (const lang of ["en", "am"]) {
        const results = [];
        for (let i = 0; i < 7; i++) {
            const p = await browser.newPage({
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 2,
                isMobile: true,
                hasTouch: true,
            });
            const c = await p.context().newCDPSession(p);
            await c.send("Network.enable");
            await c.send("Network.setCacheDisabled", { cacheDisabled: true });
            await c.send("Emulation.setCPUThrottlingRate", { rate: 2 });
            await c.send("Network.emulateNetworkConditions", {
                offline: false,
                latency: 80,
                downloadThroughput: 1250000,
                uploadThroughput: 250000,
            });
            await p.addInitScript(() => {
                window.lcp = 0;
                window.shift = 0;
                new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) window.lcp = e.startTime;
                }).observe({
                    type: "largest-contentful-paint",
                    buffered: true,
                });
                new PerformanceObserver((list) => {
                    for (const e of list.getEntries())
                        if (!e.hadRecentInput) window.shift += e.value;
                }).observe({ type: "layout-shift", buffered: true });
            });
            await p.goto(pool[i % 4] + path + "?locale=" + lang);
            await p
                .locator(".hero img")
                .first()
                .evaluate((el) => el.decode());
            assert.equal(await p.locator(".cms").getAttribute("lang"), lang);
            assert.ok(
                (await p.locator(".hero").innerText()).includes(
                    lang === "am" ? "የመረጃ" : "Updated",
                ),
            );
            await p.evaluate(() => document.fonts.ready);
            await p.waitForTimeout(600);
            const result = await p.evaluate(() => [
                window.lcp,
                window.shift,
                performance
                    .getEntriesByType("resource")
                    .filter((r) => r.name.includes("/media/"))
                    .reduce((sum, r) => sum + r.encodedBodySize, 0),
            ]);
            assert.ok(result[0] > 0 && result[2] > 10000);
            results.push(result);
            await p.close();
        }
        console.log(
            lang,
            "n=7 LCP ms",
            stats(results.map((x) => x[0])),
            "layout shift sum",
            stats(results.map((x) => x[1])),
            "media bytes",
            stats(results.map((x) => x[2])),
        );
    }
    console.log(
        "Mixed page, same network and CPU. Fresh then reused browser context with HTTP cache enabled, no object service or CDN. OS, DB, disk page cache uncontrolled. Readiness includes fonts and hero decode. Synthetic iframe only.",
    );
    for (const lang of ["en", "am"]) {
        for (const host of [false, true]) {
            const p = await browser.newPage({
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 2,
                isMobile: true,
                hasTouch: true,
            });
            const c = await p.context().newCDPSession(p);
            await c.send("Network.enable");
            await c.send("Emulation.setCPUThrottlingRate", { rate: 2 });
            await c.send("Network.emulateNetworkConditions", {
                offline: false,
                latency: 80,
                downloadThroughput: 1250000,
                uploadThroughput: 250000,
            });
            const errors = [];
            p.on("response", (r) => {
                if (r.status() >= 400) errors.push(r.status());
            });
            p.on("pageerror", (e) => errors.push(e.message));
            for (const state of ["fresh", "reused"]) {
                const t = performance.now();
                await p.goto(
                    pool[0] +
                        (host
                            ? "/lab/" + mix + "/" + lang
                            : "/p/" + mix + "?locale=" + lang),
                );
                const frame = host ? p.frames()[1] : p.mainFrame();
                await frame
                    .locator(".hero img")
                    .first()
                    .evaluate((el) => el.decode());
                await frame.evaluate(() => document.fonts.ready);
                const ms = performance.now() - t;
                assert.equal(
                    await frame.locator(".cms").getAttribute("lang"),
                    lang,
                );
                const content = await frame.locator(".cms").innerText();
                for (const text of lang === "am"
                    ? ["የመረጃ", "ጥያቄ", "መመሪያ"]
                    : [
                          "Updated",
                          "Example question",
                          "Synthetic documentation fixture",
                      ])
                    assert.ok(content.includes(text), text);
                const [delay, bytes] = await frame.evaluate(() => [
                    performance.timeOrigin - top.performance.timeOrigin,
                    performance
                        .getEntriesByType("resource")
                        .filter((r) => r.name.includes("/media/"))
                        .reduce((n, r) => n + r.transferSize, 0),
                ]);
                assert.deepEqual(errors, []);
                console.log(
                    lang,
                    host ? "lab iframe" : "standalone",
                    state,
                    "ready ms",
                    Math.round(ms),
                    "host to frame start ms",
                    Math.round(delay),
                    "media transfer bytes",
                    bytes,
                    "errors",
                    errors.length,
                );
            }
            await p.close();
        }
    }
    queue();
    const manifest = JSON.parse(readFileSync("public/build/manifest.json"));
    const imports = new Set();
    function add(key) {
        const chunk = manifest[key];
        if (!imports.has(chunk.file)) {
            imports.add(chunk.file);
            (chunk.imports || []).forEach(add);
        }
    }
    add("resources/js/public.tsx");
    assert.ok(!imports.has(manifest["resources/js/admin.tsx"].file));
    const size = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
    console.log(
        "gzip -9 loader bytes",
        size("public/embed/v1/loader.js"),
        "public JS bytes",
        [...imports].reduce((a, f) => a + size("public/build/" + f), 0),
    );
} finally {
    for (const s of servers) s.kill();
    await browser.close();
}
