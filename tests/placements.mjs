import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright";
if (process.env.KEMER_TEST_LOCAL !== "yes") throw Error("Local test only");
const { placements, id, origin } = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "slider", "placements"]),
);
const cms = "https://cms.example";
const server = spawn(
    "php",
    [
        "-S",
        "127.0.0.1:0",
        "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
    ],
    {
        cwd: "public",
        env: { ...process.env, ASSET_URL: cms, CMS_EVENTS_ENABLED: "true" },
    },
);
const local = await new Promise((resolve, reject) => {
    server.once("exit", () => reject(Error("Server exited")));
    server.stderr.on("data", (line) => {
        const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (url) resolve(url);
    });
});
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
async function exercise() {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(9000);
    const events = [];
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
        if (r.url() === cms + "/public/v1/events")
            events.push({ ...r.request().postDataJSON(), status: r.status() });
    });
    if (process.argv.includes("sticky")) {
        const bars = JSON.parse(
            execFileSync("php", [
                "tests/seed-families.php",
                "sticky",
                "lifecycle",
            ]),
        );
        await p.route("**/*", async (route) => {
            const u = new URL(route.request().url());
            if (u.origin === origin)
                return route.fulfill({
                    contentType: "text/html",
                    body: `<body><main></main><script src="${cms}/embed/v1/loader.js"></script><script src="${cms}/embed/v1/loader.js"></script>`,
                });
            if (u.origin !== cms) return route.abort();
            await route.fulfill({
                response: await route.fetch({
                    url: local + u.pathname + u.search,
                }),
            });
        });
        await p.addInitScript(() => {
            if (window !== top) return;
            window.counts = {};
            for (const [target, type] of [
                [window, "message"],
                [document, "visibilitychange"],
            ]) {
                const listeners = new Set();
                for (const method of [
                    "addEventListener",
                    "removeEventListener",
                ]) {
                    const original = target[method];
                    target[method] = function (name, fn, ...args) {
                        if (name === type) {
                            if (method === "addEventListener")
                                listeners.add(fn);
                            else listeners.delete(fn);
                            window.counts[type] = listeners.size;
                        }
                        return original.call(this, name, fn, ...args);
                    };
                }
            }
        });
        await p.goto(origin);
        const check = async (count) => {
            await p.waitForFunction(
                (n) =>
                    document.querySelectorAll("iframe").length === n &&
                    counts.message === n &&
                    counts.visibilitychange === n,
                count,
            );
        };
        for (const { id, placement, variant } of bars)
            for (const lang of ["en", "am"]) {
                await p.evaluate(
                    ({ id, placement, lang }) => {
                        history.pushState({}, "", "/view/" + id);
                        const el = document.createElement("div");
                        Object.assign(el.dataset, {
                            modularCms: "",
                            moduleId: id,
                            placementId: placement,
                            locale: lang,
                            instanceId: "sticky",
                        });
                        el.style.width = "320px";
                        document.querySelector("main").append(el);
                    },
                    { id, placement, lang },
                );
                for (let pass = 0; pass < 2; pass++) {
                    await check(1);
                    const bar = p
                        .frameLocator("iframe")
                        .locator(".sticky_actions." + variant);
                    await bar.waitFor();
                    assert.equal(await bar.count(), 1);
                    assert.equal(await bar.locator("a").count(), 5);
                    assert.ok(
                        (await bar.innerText()).includes(
                            lang === "am" ? "ማረፊያ" : "Stop",
                        ),
                    );
                    await p
                        .locator("main div")
                        .evaluate((el) => (el.style.width = "430px"));
                    await bar.locator("a").first().focus();
                    if (!pass) {
                        await p.evaluate(
                            (cms) =>
                                window[
                                    Symbol.for("modular-cms:" + cms)
                                ].destroy("sticky"),
                            cms,
                        );
                        await check(0);
                        await p.evaluate(
                            (cms) =>
                                window[
                                    Symbol.for("modular-cms:" + cms)
                                ].remount(document.querySelector("main div")),
                            cms,
                        );
                    }
                }
                await p.locator("main").evaluate((el) => el.replaceChildren());
                await check(0);
                console.log(
                    "Synthetic loader",
                    variant,
                    lang,
                    "one bar, five links, one host message/visibility listener pair, zero after explicit destroy and route removal, remount succeeded.",
                );
            }
        assert.deepEqual(errors, []);
        return;
    }
    // Synthetic host and exact HTTPS origins, with all CMS traffic routed
    // to the actual loopback application. No external network.
    await p.route("**/*", async (route) => {
        const u = new URL(route.request().url());
        if (u.origin === origin)
            return route.fulfill({
                contentType: "text/html",
                body:
                    '<body style="margin:30px"><script>window.messages=[];addEventListener("message",e=>messages.push(e.data))</script>' +
                    placements
                        .map(
                            (pid, i) =>
                                `<div id="m${i}" style="width:${i ? 430 : 320}px" data-modular-cms data-instance-id="duplicate" data-module-id="${id}" data-placement-id="${pid}" data-consent-state="granted"><a href="#">Fallback</a></div>`,
                        )
                        .join("") +
                    `<script src="${cms}/embed/v1/loader.js"></script><script src="${cms}/embed/v1/loader.js"></script>`,
            });
        if (u.origin !== cms) return route.abort();
        const response = await route.fetch({
            url: local + u.pathname + u.search,
        });
        await route.fulfill({ response });
    });
    const now = Date.now();
    await p.clock.install({ time: now - 1000 });
    await p.clock.pauseAt(now);
    await p.goto(origin);
    const a = p.frameLocator("#m0 iframe"),
        b = p.frameLocator("#m1 iframe");
    const title = (f) => f.getByRole("heading", { level: 3 });
    const next = (f) => f.getByRole("button", { name: "Next", exact: true });
    const heights = () =>
        p.locator("iframe").evaluateAll((fs) => fs.map((f) => f.offsetHeight));
    const settle = async () => {
        for (let i = 0; i < 10; i++) {
            await p.clock.runFor(50);
            await p.waitForTimeout(70);
        }
    };
    await title(a).waitFor();
    await title(b).waitFor();
    await next(a).focus();
    await settle();
    const initial = await heights();
    assert.equal(initial.length, 2);
    assert.ok(initial.every((h) => h !== 400));
    const ids = await p
        .locator("iframe")
        .evaluateAll((fs) =>
            fs.map((f) => new URL(f.src).searchParams.get("instance_id")),
        );
    assert.equal(new Set(ids).size, 2);
    const resizes = await p.evaluate(() =>
        messages.filter((m) => m.type === "frame.resize"),
    );
    const last = ids.map((id) => resizes.findLast((m) => m.instance_id === id));
    assert.notEqual(last[0].channel_id, last[1].channel_id);
    assert.deepEqual(
        last.map((m) => m.payload.height),
        initial,
    );
    await a
        .locator("body")
        .evaluate(
            (_, { m, origin }) =>
                parent.postMessage(
                    { ...m, sequence: 9999, payload: { height: 9999 } },
                    origin,
                ),
            { m: last[1], origin },
        );
    await p.evaluate(
        () => (document.getElementById("m0").style.width = "700px"),
    );
    await settle();
    const changed = await heights();
    assert.notEqual(changed[0], initial[0]);
    assert.equal(changed[1], initial[1]);
    await p.clock.runFor(5100);
    assert.equal(await title(a).innerText(), "Slide 1");
    assert.equal(await title(b).innerText(), "Slide 2");
    assert.ok(await next(a).evaluate((n) => n === document.activeElement));
    await next(b).press("Enter");
    assert.equal(await title(b).innerText(), "Slide 3");
    assert.equal(await title(a).innerText(), "Slide 1");
    assert.deepEqual(
        events.map((e) => e.placement_id).sort(),
        [...placements].sort(),
    );
    const act = (method, instance) =>
        p.evaluate(
            ({ cms, method, instance }) => {
                window[Symbol.for("modular-cms:" + cms)][method](
                    method === "remount"
                        ? document.querySelector("#m0")
                        : instance,
                );
            },
            { cms, method, instance },
        );
    await act("destroy", ids[0]);
    await settle();
    assert.equal(await p.locator("iframe").count(), 1);
    assert.ok(await next(b).evaluate((n) => n === document.activeElement));
    await act("remount");
    await title(a).waitFor();
    await settle();
    assert.equal(await title(a).innerText(), "Slide 1");
    assert.equal(await title(b).innerText(), "Slide 3");
    assert.equal(events.length, 3);
    assert.equal(events[2].placement_id, placements[0]);
    assert.equal(new Set(events.map((e) => e.event_id)).size, 3);
    assert.ok(
        events.every((e) => e.status === 204 && e.event_type === "module_view"),
    );
    const channel = await p.evaluate(
        () =>
            messages.findLast(
                (m) =>
                    m.type === "frame.resize" && m.instance_id === "duplicate",
            ).channel_id,
    );
    assert.notEqual(channel, last[0].channel_id);
    await p.evaluate(
        () => (document.querySelector("#m0").dataset.consentState = "denied"),
    );
    await title(a).waitFor();
    await settle();
    assert.equal(events.length, 3);
    await p.evaluate(() => document.querySelector("#m0").remove());
    await p.clock.runFor(11000);
    assert.equal(await title(b).innerText(), "Slide 3");
    assert.equal(await p.locator("iframe").count(), 1);
    await act("destroy");
    assert.equal(await p.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
        "T-EMB-03 PASS",
        browser.version(),
        "two placements, unique IDs/channels, independent resize",
        initial,
        changed,
        "sibling source rejected, autoplay, focus, three consented receipts, denial, cleanup and remount",
    );
}
try {
    await exercise();
} finally {
    server.kill();
    await browser.close();
}
