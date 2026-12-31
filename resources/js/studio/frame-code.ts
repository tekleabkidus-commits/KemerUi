import type { Data } from "../model";

/** Below this width of the window a section shows its phone layout. */
const phone = 768;
/** Window widths at which a published section is measured. */
export const widths = [360, 390, 430, 500, 600, 680, 767, 768, 900, 1024, 1200, 1440, 1920];
/** The space that a website may keep at the sides of the frame. */
export const sides = 48;

/** The height of a section, in pixels, for windows of one width. */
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
 * enough, and otherwise a formula of the window width: one part for phones and
 * one for larger windows. Browsers use the attribute where a website editor
 * removes the formula.
 */
export function frameHeight(measured: Sample[]): { height: number; formula?: string } {
    const samples = measured.map((item) => ({ ...item, height: Math.ceil(item.height) + 2 }));
    const all = samples.map((item) => item.height);
    const height = Math.max(...all);
    if (height - Math.min(...all) <= 8) return { height };
    const small = line(samples.filter((item) => item.width < phone)),
        large = line(samples.filter((item) => item.width >= phone));
    return {
        height,
        formula: `max(min(${small},(${phone}px - 100vw)*99999),min(${large},(100vw - ${phone - 0.1}px)*99999))`,
    };
}

export function frameCode(address: string, item: Data, measured: Sample[]): string {
    const { height, formula } = frameHeight(measured);
    return (
        `<iframe src="${address}" title="${item.name.replace(/[&"<>]/g, "")}" width="100%" height="${height}"` +
        // A frame that declares light stays transparent on a dark website.
        ` style="display:block;border:0;color-scheme:light${formula ? ";height:" + formula : ""}"></iframe>`
    );
}

/** Measure the published section where nobody sees it, at every width. */
export async function measure(address: string, place: HTMLElement): Promise<Sample[]> {
    const frame = document.createElement("iframe");
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    // In view for the browser, so that pictures load, but not for people.
    frame.style.cssText =
        "position:fixed;inset:0 auto auto 0;width:1440px;max-width:none;height:900px;border:0;opacity:0;pointer-events:none;z-index:-1";
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.src = address;
    place.append(frame);
    try {
        const until = Date.now() + 15000;
        const page = () => frame.contentDocument?.querySelector<HTMLElement>(".cms");
        while (!page()?.getBoundingClientRect().height) {
            if (Date.now() > until || !frame.isConnected)
                throw Error("The published section could not be measured. Try again.");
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
