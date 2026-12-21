import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const fixture = (name) =>
    JSON.parse(readFileSync("contracts/examples/" + name + ".json", "utf8"));
const origin = "http://127.0.0.1:8000";
export async function delivery(page, pageSnippet) {
    const call = (path, method = "GET", data, headers = {}) =>
        page.evaluate(
            async ({ path, method, data, headers }) => {
                const r = await fetch(path, {
                    method,
                    headers: {
                        "X-CSRF-TOKEN": document.querySelector(
                            "meta[name=csrf-token]",
                        ).content,
                        Accept: "application/json",
                        "Content-Type": "application/json",
                        ...headers,
                    },
                    body: data ? JSON.stringify(data) : undefined,
                });
                if (!r.ok)
                    throw Error(
                        path + " " + r.status + " " + (await r.json()).message,
                    );
                return r.json();
            },
            { path, method, data, headers },
        );
    const brand = (await call("/api/v1/brands")).data[0].id;
    const base = "/api/v1/studio/brands/" + brand + "/";
    const publish = async (doc, lostReply = false) => {
        const path = base + doc.kind + "/" + doc.id;
        const review = await call(path + "/impact");
        const target = path + "/publications",
            headers = { "Idempotency-Key": randomUUID() };
        let receipt;
        if (lostReply) {
            await page.route(
                "**" + target,
                async (route) => {
                    const response = await route.fetch();
                    receipt = (await response.json()).job_id;
                    await route.abort("connectionreset");
                },
                { times: 1 },
            );
            await assert.rejects(
                call(target, "POST", review, headers),
                /Failed to fetch/,
            );
            assert.ok(receipt);
        }
        const { job_id } = await call(target, "POST", review, headers);
        if (lostReply) assert.equal(job_id, receipt);
        for (let i = 0; i < 45; i++) {
            const job = await call(base + "jobs/" + job_id);
            if (job.status === "published") {
                if (lostReply) {
                    const history = await call(base + "releases");
                    assert.equal(history.live, job.release);
                    assert.equal(
                        history.releases.filter((r) => r.target === doc.id)
                            .length,
                        1,
                    );
                    console.log(
                        "PUB-A06 PASS dropped reply, request replay and status recovery returned the single committed release",
                    );
                }
                return;
            }
            assert.equal(job.status, "queued", job.reason);
            await page.waitForTimeout(300);
        }
        throw Error("Worker timed out");
    };
    const create = (kind, name, document) =>
        call(
            base + kind,
            "POST",
            { name, document },
            { "Idempotency-Key": randomUUID() },
        );
    const footer = fixture("standard_footer_publish_input");
    const footers = [];
    for (const text of ["Default policy", "Special policy"]) {
        footer.nodes[0].content.heading.en = text;
        const f = await create("footers", text, footer);
        await publish(f);
        footers.push(f.id);
    }
    const settings = await call(base + "settings/draft");
    settings.document.default_footer_id = footers[0];
    const update = async (doc) =>
        call(
            base + doc.kind + "/" + doc.id + "/draft",
            "PUT",
            { document: doc.document },
            { "If-Match": doc.etag },
        );
    await publish(await update(settings));
    const doc = fixture("page_shared_bindings");
    const tabs = fixture("modules/M17_tabs");
    tabs.children[1].content.body.en.children[0].children[0].text =
        "Longer translated policy. ".repeat(32);
    doc.nodes = [tabs];
    doc.footer = { mode: "brand_default" };
    let p = await create("pages", "Test footer choice", doc);
    const framePage = await page.context().newPage();
    for (const [index, choice] of [
        { mode: "brand_default" },
        { mode: "selected", footer_id: footers[1] },
        { mode: "none" },
    ].entries()) {
        p.document.footer = choice;
        if (index) p = await update(p);
        await publish(p, index === 0);
        await framePage.goto(origin + "/p/" + p.id);
        await framePage.getByRole("tab").first().waitFor();
        const el = framePage.locator("footer");
        assert.equal(await el.count(), index === 2 ? 0 : 1);
        if (index !== 2) {
            assert.ok(
                (await el.innerText()).includes(
                    ["Default policy", "Special policy"][index],
                ),
            );
            assert.ok(
                !(await el.innerText()).includes(
                    ["Special policy", "Default policy"][index],
                ),
            );
        }
    }
    console.log(
        "T-FOOT-01 PASS one default footer, one selected footer, zero when disabled on the same published page",
    );
    const faq = fixture("modules/M09_faq");
    const item = faq.content.items[0];
    item.question.am = "ጥያቄ";
    item.answer.am = structuredClone(item.answer.en);
    const module = await create("modules", "Test accordion", faq);
    await publish(module);
    const click = (name) =>
        page.getByRole("button", { name, exact: true }).first().click();
    await click("Close");
    await click("Shared modules");
    await page.getByText("Test accordion", { exact: false }).first().waitFor();
    await click("Embed");
    const snippet = await page.getByLabel("Automatic height").inputValue();
    assert.ok(snippet.includes(module.id));
    const tabsSnippet = pageSnippet.replaceAll(
        /(data-page-id="|\/p\/)[\da-f-]{36}/g,
        "$1" + p.id,
    );
    let requests = 0;
    framePage.on("request", (r) => {
        if (r.isNavigationRequest() && r.url().includes("/embed/")) requests++;
    });
    await framePage.route("**/mixed-host", (route) =>
        route.fulfill({
            contentType: "text/html",
            body:
                "<main>Host</main><div style='width:360px'>" +
                tabsSnippet +
                snippet +
                snippet +
                "</div><footer>Host policy</footer>",
        }),
    );
    await framePage.addInitScript(() => {
        window.metrics = [];
        window.addEventListener("message", (e) => {
            if (e.origin === location.origin && e.data?.type === "frame.resize")
                window.metrics.push(e.data.instance_id);
        });
    });
    await framePage.goto(origin + "/mixed-host");
    const settled = () =>
        framePage.waitForFunction(() => {
            const frames = [...document.querySelectorAll("iframe")];
            return (
                frames.length === 3 &&
                frames.every((f) => {
                    const root = f.contentDocument?.querySelector("#root");
                    return (
                        root?.firstChild &&
                        f.offsetHeight ===
                            Math.max(
                                32,
                                Math.ceil(root.getBoundingClientRect().height),
                            ) &&
                        f.offsetWidth === f.parentElement.offsetWidth
                    );
                })
            );
        });
    await settled();
    assert.equal(requests, 3);
    assert.equal(
        new Set(await framePage.evaluate(() => window.metrics)).size,
        3,
    );
    assert.equal(await framePage.locator("footer").innerText(), "Host policy");
    const frame = (i) => framePage.frameLocator("iframe").nth(i);
    const heights = () =>
        framePage
            .locator("iframe")
            .evaluateAll((fs) => fs.map((f) => f.offsetHeight));
    for (const i of [1, 2])
        assert.equal(await frame(i).locator("footer").count(), 0);
    console.log(
        "T-EMB-01 T-FOOT-03 PASS three mounts, three requests, three independent IDs and measured heights, host footer intact",
    );
    const before = await heights();
    await frame(1).locator(".question").first().press("Enter");
    await settled();
    const open = await heights();
    assert.ok(open[1] > before[1] && open[2] === before[2]);
    assert.equal(
        await frame(2).locator(".question[aria-expanded=true]").count(),
        0,
    );
    await frame(0).getByRole("tab").first().press("ArrowRight");
    await frame(0).getByRole("tab").nth(1).press("Enter");
    await frame(0)
        .getByText(/Longer translated/)
        .first()
        .waitFor();
    await settled();
    assert.ok((await heights())[0] > before[0]);
    console.log(
        "AT-M09-01 AT-M17-03 PASS keyboard FAQ and tab activation changed the isolated frame heights",
    );
    await framePage
        .locator("[data-module-id]")
        .last()
        .evaluate((el) => (el.dataset.locale = "am"));
    await frame(2).getByText("ጥያቄ").waitFor();
    await settled();
    await frame(2)
        .locator("#root")
        .evaluate(async (root) => {
            await document.fonts.ready;
            const img = new Image();
            root.append(img);
            img.src =
                "data:image/svg+xml," +
                encodeURIComponent(
                    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="122"></svg>',
                );
            await img.decode();
        });
    await settled();
    assert.ok((await heights())[2] > before[2]);
    const count = await framePage.evaluate(() => window.metrics.length);
    assert.ok(count < 50);
    await framePage.waitForTimeout(650);
    assert.equal(await framePage.evaluate(() => window.metrics.length), count);
    console.log(
        "T-EMB-05 PASS accordion, tabs, locale, font readiness and delayed image resize settled after",
        count,
        "messages",
    );
    await framePage.close();
}
