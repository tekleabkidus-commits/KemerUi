import type { Data } from "../model";

/** Pages change their arrangement around these widths of the window. */
const steps = [0, 480, 768, 1200, Infinity];
/** Window widths at which a published page or section is measured. */
export const widths = [
    320, 360, 390, 430, 479, 480, 560, 640, 767, 768, 900, 1024, 1199, 1200, 1366, 1600, 1920,
];
/** The space that a website may keep at the sides of the frame. */
export const sides = 48;

/** The height of the content, in pixels, for windows of one width. */
export type Sample = { width: number; height: number };

/** The lowest straight line that hides nothing at any measured width. */
function line(samples: Sample[]): string {
    const highest = Math.max(...samples.map((item) => item.height));
    const lowest = Math.min(...samples.map((item) => item.height));
    if (highest - lowest <= Math.max(8, highest * 0.05)) return highest + "px";
    const first = samples[0],
        last = samples.at(-1)!;
    const slope = (last.height - first.height) / (last.width - first.width);
    const start = Math.max(...samples.map((item) => item.height - slope * item.width));
    const vw = Math.round(slope * 10000) / 100;
    // A little more for the rounding of the slope on the widest screens.
    return `(${Math.ceil(start + 1)}px ${vw < 0 ? "-" : "+"} ${Math.abs(vw)}vw)`;
}

/**
 * A plain frame cannot grow with its content. Give it one height when that is
 * enough, and otherwise a formula of the window width with a part for phones,
 * large phones, tablets and larger windows. Browsers use the attribute where a
 * website editor removes the formula.
 */
export function frameHeight(measured: Sample[]): { height: number; formula?: string } {
    const samples = measured.map((item) => ({ ...item, height: Math.ceil(item.height) + 2 }));
    const all = samples.map((item) => item.height);
    const height = Math.max(...all);
    if (height - Math.min(...all) <= 8) return { height };
    const parts = steps.slice(0, -1).flatMap((from, i) => {
        const to = steps[i + 1];
        const inside = samples.filter((item) => item.width >= from && item.width < to);
        if (!inside.length) return [];
        // Each part counts only between its own two widths.
        return [
            "min(" +
                [
                    line(inside),
                    from && `(100vw - ${from - 0.1}px)*99999`,
                    to < Infinity && `(${to}px - 100vw)*99999`,
                ]
                    .filter(Boolean)
                    .join(",") +
                ")",
        ];
    });
    return { height, formula: `max(${parts.join(",")})` };
}

/** A plain frame that fills the space on a website and shows the website through it. */
export function frameTag(
    address: string,
    title: string,
    height: number,
    formula?: string,
    more = "",
): string {
    return (
        `<iframe src="${address}" title="${title.replace(/[&"<>]/g, "")}" width="100%" height="${height}"${more}` +
        // A percentage alone means 300 pixels in a block that takes the width of
        // its content, as many website builders have on phones. A frame that
        // declares light stays transparent on a dark website.
        ` style="display:block;width:100vw;max-width:100%;border:0;color-scheme:light${formula ? ";height:" + formula : ""}"></iframe>`
    );
}

export function frameCode(address: string, item: Data, measured: Sample[]): string {
    const { height, formula } = frameHeight(measured);
    return frameTag(address, item.name, height, formula);
}

/** Measure the published page or section where nobody sees it, at every width. */
export async function measure(address: string, place: HTMLElement): Promise<Sample[]> {
    const frame = document.createElement("iframe");
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    // In view for the browser, so that pictures load, but not for people.
    frame.style.cssText =
        "position:fixed;inset:0 auto auto 0;width:1440px;max-width:none;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1";
    // The winners leave their room out of the height: the website's script adds it while they show.
    frame.name = "kemer-measure";
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.src = address;
    place.append(frame);
    try {
        const until = Date.now() + 15000;
        const page = () => frame.contentDocument?.querySelector<HTMLElement>(".cms");
        while (!page()?.getBoundingClientRect().height) {
            if (Date.now() > until || !frame.isConnected)
                throw Error("The published version could not be measured. Try again.");
            await wait(100);
        }
        const pictures = Date.now() + 4000;
        while (
            Date.now() < pictures &&
            [...frame.contentDocument!.images].some((image) => !image.complete)
        )
            await wait(100);
        const height = async (width: number) => {
            frame.style.width = width + "px";
            await wait(120);
            return page()!.getBoundingClientRect().height;
        };
        const samples: Sample[] = [];
        for (const width of widths)
            samples.push({
                width,
                height: Math.max(await height(width), await height(width - sides)),
            });
        return samples;
    } finally {
        frame.remove();
    }
}
