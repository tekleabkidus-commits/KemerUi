import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import assert from "node:assert/strict";
import { createInterface } from "node:readline";

const current = process.cwd(),
    prior = process.argv[2];
if (
    process.env.KEMER_TEST_LOCAL !== "yes" ||
    process.env.DB_DATABASE !== "kemer_drill" ||
    !process.env.KEMER_DRILL ||
    prior !== process.env.KEMER_DRILL + "/prior" ||
    process.env.LARAVEL_STORAGE_PATH !== prior + "/storage" ||
    Number(process.env.DB_PORT) === 5432
)
    throw Error("Run only through renderer-drill.sh");
const seed = (cwd) =>
    JSON.parse(
        execFileSync("php", ["tests/seed-families.php", "rollback"], {
            cwd,
            input: randomUUID(),
            encoding: "utf8",
        }),
    );
const entry = (cwd) =>
    JSON.parse(readFileSync(cwd + "/public/build/manifest.json"))[
        "resources/js/public.tsx"
    ].file;
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
let port = 0;
const check = async (cwd, fixtures, phase) => {
    const server = spawn(
        "php",
        [
            "-S",
            "127.0.0.1:" + port,
            "../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php",
        ],
        { cwd: cwd + "/public", stdio: ["ignore", "ignore", "pipe"] },
    );
    const lines = createInterface({ input: server.stderr });
    try {
        const [line] = await once(lines, "line");
        const match = line.match(/127\.0\.0\.1:(\d+)\)/);
        assert.ok(match, line);
        port = Number(match[1]);
        const page = await browser.newPage({
            viewport: { width: 390, height: 844 },
        });
        // Cold boot and config parsing can dominate the single-threaded
        // local server. This drill asserts compatibility, not latency.
        page.setDefaultNavigationTimeout(30000);
        page.setDefaultTimeout(8500);
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        for (const f of fixtures) {
            for (const path of ["/p/", "/embed/pages/"]) {
                const response = await page.goto(
                    "http://127.0.0.1:" + port + path + f.two,
                );
                assert.equal(response.status(), 200);
                await page
                    .getByRole("link", { name: "Available offer" })
                    .waitFor();
                const data = JSON.parse(
                    await page.locator("#data").textContent(),
                );
                assert.equal(data.public_id, f.two);
                assert.equal(data.revision, f.other);
                assert.equal(data.renderer_version, "kemer-1");
                f.live ??= data.release;
                assert.equal(data.release, f.live);
                const copy = await page.locator(".cms").innerText();
                assert.match(copy, /Revised question/);
                assert.match(copy, /New terms/);
                assert.doesNotMatch(copy, /Confidential edit|Retired offer/);
                assert.ok(
                    await page
                        .locator("script[type=module]")
                        .evaluateAll(
                            (xs, suffix) =>
                                xs.some((x) => x.src.endsWith(suffix)),
                            entry(cwd),
                        ),
                );
                await page
                    .locator(".faq summary, .faq button")
                    .first()
                    .press("Enter");
            }
        }
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
            phase,
            entry(cwd),
            fixtures.length,
            "retained releases, standalone and embed, stable public IDs and revisions, shared update and footer, no unrelated draft",
        );
    } finally {
        if (server.exitCode === null) {
            const stopped = once(server, "exit");
            server.kill();
            await stopped;
        }
        lines.close();
    }
};
try {
    const before = seed(prior);
    await check(prior, [before], "Baseline");
    execFileSync("php", ["artisan", "migrate", "--no-interaction", "--quiet"], {
        cwd: current,
    });
    const after = seed(current);
    await check(current, [before, after], "Upgrade");
    await check(
        prior,
        [before, after],
        "Application rollback with expanded schema",
    );
    await check(current, [before, after], "Return to candidate");
    console.log(
        "T-OPS-03 PASS isolated PHP and renderer switch on the same origin with PostgreSQL and retained private storage.",
    );
} finally {
    await browser.close();
}
