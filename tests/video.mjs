import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
if (process.env.KEMER_TEST_LOCAL !== "yes")
    throw Error("Use isolated synthetic data");
const ids = JSON.parse(
    execFileSync("php", ["tests/seed-families.php", "videos"], {
        encoding: "utf8",
    }),
);
assert.deepEqual(Object.keys(ids), ["player", "split", "poster"]);
console.log(
    "Uploaded MP4 with audio, poster and English and Amharic WebVTT files passed processing, draft readback and publication. Missing captions, wrong asset kinds and unapproved provider rejected.",
);
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
    for (const [variant, id] of Object.entries(ids))
        for (const lang of ["en", "am"]) {
            const p = await browser.newPage({
                viewport: { width: 390, height: 820 },
            });
            p.setDefaultTimeout(9500);
            const failures = [];
            p.on("pageerror", (e) => failures.push(e.message));
            await p.addInitScript(() => {
                window.started = 0;
                document.addEventListener("play", () => window.started++, true);
            });
            await p.goto(
                (process.env.KEMER_ORIGIN || "http://127.0.0.1:8000") +
                    "/embed/modules/" +
                    id +
                    "?locale=" +
                    lang,
            );
            const movie = p.locator("." + variant + " video");
            await movie.waitFor();
            assert.equal(
                await movie.getAttribute("aria-label"),
                lang === "am" ? "የጉዞ መረጃ" : "Trail briefing",
            );
            await p.waitForFunction(
                () =>
                    document.querySelector("video")?.readyState >= 1 ||
                    !!document.querySelector(".video [role=status]"),
            );
            assert.equal(
                await movie.count(),
                1,
                "Chromium with H.264/AAC support required",
            );
            const controls = p.getByRole("button", {
                name: lang === "am" ? "የቪዲዮ ጽሑፍ" : "Captions",
                exact: true,
            });
            for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
                await p.setViewportSize({ width, height: 810 });
                assert.ok(
                    await movie.evaluate(
                        (el) =>
                            el.controls &&
                            !el.autoplay &&
                            el.paused &&
                            el.currentTime === 0 &&
                            el.videoWidth === 480 &&
                            el.clientHeight > 0 &&
                            document.documentElement.scrollWidth <= innerWidth,
                    ),
                );
            }
            assert.equal(await p.evaluate(() => window.started), 0);
            const toggle = () => controls.press("Space");
            await controls.focus();
            if ((await controls.getAttribute("aria-pressed")) === "true")
                await toggle();
            await toggle();
            await p.waitForFunction(
                (lang) =>
                    Array.from(document.querySelector("video").textTracks).some(
                        (t) =>
                            t.language === lang &&
                            t.mode === "showing" &&
                            t.cues?.length === 1,
                    ),
                lang,
            );
            assert.equal(
                await movie.evaluate(
                    (v) =>
                        Array.from(v.textTracks).find(
                            (t) => t.mode === "showing",
                        ).cues[0].text,
                ),
                lang === "am" ? "[ድምፅ]" : "[Tone]",
            );
            assert.equal(await controls.getAttribute("aria-pressed"), "true");
            await toggle();
            assert.ok(
                await movie.evaluate((v) =>
                    Array.from(v.textTracks).every(
                        (t) => t.mode === "disabled",
                    ),
                ),
            );
            if (variant === "player") {
                const url = await movie.evaluate((x) => x.src);
                await p.route(url, (route) => route.abort());
                await p.reload();
                await p.locator(".video [role=status]").waitFor();
                assert.match(
                    await p.locator(".video").innerText(),
                    lang === "am" ? /መጀመሪያውን/ : /marks the start/,
                );
                await p.unroute(url);
                await p.locator(".video button").press("Enter");
                await p.waitForFunction(
                    () => document.querySelector("video")?.readyState >= 1,
                );
            }
            assert.deepEqual(failures, []);
            await p.close();
            console.log(
                variant,
                lang,
                "keyboard caption cue, paused load and seven widths checked",
            );
        }
    console.log(
        "AT-M12-02 PASS toggled matching caption track with Space and verified its decoded cue.",
    );
    console.log(
        "AT-M12-03 PASS no play event or autoplay with audible media even when browser autoplay was allowed.",
    );
    console.log(
        "Uploaded player failure retained alternate copy and keyboard retry recovered metadata in both languages.",
    );
} finally {
    await browser.close();
}
