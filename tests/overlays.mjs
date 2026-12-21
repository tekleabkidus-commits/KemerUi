import assert from "node:assert/strict";

// Uses the built renderer and request interception from behaviors.mjs. No live host.
export async function overlays({ page, render, module, loc, origin, pass }) {
    const now = () => page.evaluate(() => Date.now());
    const step = (ms) => page.clock.runFor(ms);
    const viewport = (width, height = 800) =>
        page.setViewportSize({ width, height });
    await viewport(1280);
    for (const variant of ["modal", "bottom_sheet", "side_drawer"]) {
        const n = module(27, variant);
        n.actions = module(28).actions;
        n.content.buttons = [
            {
                id: "details",
                action: n.actions[0].id,
                label: { en: "Details", am: "ዝርዝር" },
                treatment: "primary",
            },
        ];
        n.content.title.am = "ማስታወቂያ";
        n.content.body.am = structuredClone(n.content.body.en);
        n.content.body.am.children[0].children[0].text = "መረጃ";
        for (const locale of ["en", "am"]) {
            await render([n], {}, locale);
            await page.setContent(
                '<button id="outside">Outside</button><iframe style="width:320px;height:410px" src="' +
                    origin +
                    "/test?locale=" +
                    locale +
                    '"></iframe>',
            );
            const frame = page.frameLocator("iframe");
            const trigger = frame.locator(".popup > button");
            await trigger.press("Enter");
            const dialog = frame.getByRole("dialog");
            await dialog.waitFor();
            const visible = await dialog.evaluate((el) => {
                const box = el.getBoundingClientRect();
                return (
                    box.left >= 0 &&
                    box.top >= 0 &&
                    box.right <= innerWidth + 1 &&
                    box.bottom <= innerHeight + 1 &&
                    el.matches(":modal")
                );
            });
            assert.equal(visible, true);
            assert.equal(await loc("dialog").count(), 0);
            assert.ok(await loc("#outside").isEnabled());
            await page.keyboard.press("Shift+Tab");
            assert.ok(
                await dialog
                    .locator("a")
                    .evaluate((el) => document.activeElement === el),
            );
            await page.keyboard.press("Tab");
            assert.ok(
                await dialog
                    .locator("button")
                    .evaluate((el) => document.activeElement === el),
            );
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            assert.ok(
                await trigger.evaluate((el) => document.activeElement === el),
            );
        }
        n.content.trigger = "delay";
        n.content.delay_seconds = 5;
        n.visibility.ends_at = new Date((await now()) + 4500).toISOString();
        await render([n]);
        await step(5600);
        assert.equal(await loc(".popup dialog").count(), 0);
        delete n.visibility.ends_at;
        n.content.scope = "host";
        await render([n]);
        await step(5600);
        assert.equal(await loc("dialog").count(), 0);
        n.content.scope = "embed";
        const revision = "delay-" + variant;
        await render([n], { revision });
        await step(5100);
        await loc("dialog[open]").waitFor();
        await page.keyboard.press("Escape");
        await render([n], { revision });
        await step(5100);
        assert.equal(await loc("dialog[open]").count(), 0);
        n.content.trigger = "scroll";
        n.content.scroll_percent = 50;
        await render([n], { revision: "scroll-" + variant });
        await page.evaluate(() => {
            Object.defineProperty(window, "localStorage", {
                get() {
                    throw Error("Storage disabled");
                },
            });
            document.body.style.height = "3000px";
            window.scrollTo(0, 300);
            window.dispatchEvent(new Event("scroll"));
        });
        assert.equal(await loc("dialog[open]").count(), 0);
        const triggerScroll = () =>
            page.evaluate(() => {
                window.scrollTo(0, 1800);
                window.dispatchEvent(new Event("scroll"));
            });
        await triggerScroll();
        await loc("dialog[open]").waitFor();
        await page.keyboard.press("Escape");
        await triggerScroll();
        assert.equal(await loc("dialog[open]").count(), 0);
    }
    pass("27-02", "27-03");
    console.log(
        "Popup modal, sheet and drawer: 320px iframe en/am confinement, focus wrap, Escape, delay, frequency, scroll threshold and page-only cap with blocked storage. Host scope unavailable, expired campaign suppressed.",
    );
    const linkList = module(15, "compact");
    linkList.content.channels = Array.from({ length: 6 }, (_, i) => ({
        ...linkList.content.channels[0],
        id: "help_" + i,
        label: { en: "Guide " + i },
    }));
    const before = Array.from({ length: 5 }, (_, i) => ({
        ...linkList,
        id: "part_" + i,
    }));
    const session = await page.context().newCDPSession(page);
    for (const variant of ["top", "bottom", "floating"]) {
        const n = module(28, variant);
        n.content.mobile_only = false;
        n.content.offset_px = 12;
        n.content.items = Array.from({ length: 5 }, (_, i) => ({
            ...n.content.items[0],
            id: "link_" + i,
            label: { en: "Contact " + i },
        }));
        const all = variant === "top" ? [n, ...before] : [...before, n];
        await render(all);
        const bar = loc(".sticky_actions");
        for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
            await viewport(width);
            await step(100);
            for (const index of [0, 6, 15, 22, 29]) {
                await loc(".support_panel a").nth(index).focus();
                await step(60);
                const visible = await bar.evaluate((el) => {
                    const r = el.getBoundingClientRect(),
                        a = document.activeElement.getBoundingClientRect();
                    return (
                        a.top >= -1 &&
                        a.bottom <= innerHeight + 1 &&
                        (a.bottom <= r.top + 1 ||
                            a.top >= r.bottom - 1 ||
                            a.right <= r.left ||
                            a.left >= r.right)
                    );
                });
                assert.ok(visible, [variant, width, index].join(" "));
            }
        }
        for (const [width, height, top, bottom] of [
            [390, 844, 25, 34],
            [844, 390, 0, 21],
            [390, 844, 25, 34],
        ]) {
            await session.send("Emulation.setSafeAreaInsetsOverride", {
                insets: { top, bottom, left: 0, right: 0 },
            });
            await viewport(width, height);
            await step(120);
            const padding = await bar.evaluate((el) => [
                parseFloat(getComputedStyle(el).paddingTop),
                parseFloat(getComputedStyle(el).paddingBottom),
            ]);
            if (variant === "top") assert.equal(padding[0], 12 + top);
            assert.equal(padding[1], 12 + bottom);
        }
        await session.send("Emulation.setSafeAreaInsetsOverride", {
            insets: { top: 0, bottom: 0, left: 0, right: 0 },
        });
        n.visibility.ends_at = new Date((await now()) + 2000).toISOString();
        await render(all);
        await step(2200);
        assert.equal(await bar.count(), 0);
    }
    await session.detach();
    pass("28-01", "28-02");
    console.log(
        "Local sticky top, bottom and floating bars: five controls, keyboard focus at seven widths, simulated Chromium safe-area changes in portrait and landscape, expiry. Physical devices and host remount remain open.",
    );
}
