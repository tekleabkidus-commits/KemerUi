/**
 * The promo widget and the widget of the features on one page of a website. On
 * a day without a code the promo widget explains a feature itself, and the
 * other one hides so long. Each of them is a frame of ours, also when they
 * stand in different places of the website, so they tell each other, and no
 * website and no server has to know about it.
 */

/** Our own frames in this tab, whoever holds them. */
function ours(): Window[] {
    const found: Window[] = [];
    let seen = 0;
    const walk = (frame: Window, depth: number) => {
        for (let i = 0; i < frame.length && seen < 300; i++) {
            const one = frame[i];
            seen++;
            try {
                // The browser refuses this for a frame of anybody else.
                if (one !== window && one.location.origin === location.origin) found.push(one);
            } catch {}
            if (depth < 5) walk(one, depth + 1);
        }
    };
    walk(window.top || window, 0);
    return found;
}
const send = (to: Window, message: object) => to.postMessage(message, location.origin);
/** What another frame of ours says about the widgets of this brand. */
function hear(base: string, heard: (data: any, source: Window) => void) {
    addEventListener("message", ({ origin, data, source }) => {
        if (origin === location.origin && data?.base === base && source)
            heard(data, source as Window);
    });
}

/** For the promo widget: tells whether it explains a feature now, when that changes and when it is asked. */
export function fills(base: string): (on: boolean) => void {
    let now: boolean | undefined;
    const message = () => ({ kemer: "promo-fills", base, on: now });
    hear(base, (data, source) => {
        if (data.kemer === "promo-fills?" && now !== undefined) send(source, message());
    });
    return (on) => {
        if (on === now) return;
        now = on;
        for (const one of ours()) send(one, message());
    };
}

/**
 * For the widget of the features: calls `show` with false while a promo widget
 * in this tab explains a feature. `likely`: the server says that it does now,
 * if there is one. Then this widget waits a moment for its answer.
 */
export function unlessFilled(base: string, likely: boolean, show: (on: boolean) => void) {
    const promos = new Map<Window, boolean>();
    const since = Date.now();
    let waits = likely;
    let last: boolean | undefined;
    const check = () => {
        for (const one of promos.keys()) if (one.closed) promos.delete(one);
        if (waits) {
            // A promo widget is there, and still loads on a slow phone.
            const near = ours().some((one) => one.location.pathname === base + "/widget");
            waits = !promos.size && Date.now() - since < (near ? 10000 : 1500);
        }
        const on = !waits && ![...promos.values()].includes(true);
        if (on !== last) show((last = on));
    };
    hear(base, (data, source) => {
        if (data.kemer !== "promo-fills") return;
        promos.set(source, data.on === true);
        check();
    });
    for (const one of ours()) send(one, { kemer: "promo-fills?", base });
    check();
    // A website that draws a page again takes the promo widget away without a word.
    setInterval(check, 500);
}
