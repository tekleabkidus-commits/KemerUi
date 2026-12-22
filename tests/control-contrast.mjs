import assert from "node:assert/strict";

// Only for opaque controls without gradients. Composite imagery is covered separately.
export async function controlContrast(locator) {
    const ratio = await locator.evaluate((element) => {
        const light = (color) => {
            if (!color.startsWith("rgb("))
                throw Error("Expected opaque control");
            const [r, g, b] = color
                .match(/\d+/g)
                .map((n) =>
                    n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4,
                );
            return r * 0.2126 + g * 0.7152 + b * 0.0722;
        };
        const css = getComputedStyle(element);
        if (css.opacity !== "1" || css.backgroundImage !== "none")
            throw Error("Unexpected compositing");
        const a = light(css.color);
        const b = light(css.backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    assert.ok(ratio >= 4.5, locator + " contrast " + ratio);
    return ratio.toFixed(2);
}
