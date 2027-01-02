/**
 * Which feature a visit explains. Each time a page opens it is the next one of
 * the list, and nobody sees one again before all the others. It stays while
 * the page is open. The browser of the visitor remembers it, so the server
 * gives everybody the same answer and has nothing to count.
 */
import { ours } from "./together";

type Named = { id: string };
type Marked = Window & { kemerFeature?: string };

/**
 * The next one, and what to remember: the ones of this round, the latest last.
 * Somebody new starts anywhere, so that the first ones are not seen more often.
 */
export function following<T extends Named>(
    list: T[],
    seen: string[],
    random = Math.random(),
): [T | undefined, string[]] {
    const last = list.findIndex((one) => one.id === seen.at(-1));
    const from = last < 0 ? Math.floor(random * list.length) : last + 1;
    const order = [...list.slice(from), ...list.slice(0, from)];
    const fresh = order.find((one) => !seen.includes(one.id));
    const one = fresh || order[0];
    return [one, one ? [...(fresh ? seen : []), one.id].slice(-60) : []];
}

/** The feature of this visit. Both widgets of a page agree on it, whichever asks first. */
export function featureOfVisit<T extends Named>(list: T[], base: string): T | undefined {
    const mark = (one: Named) => base + " " + one.id;
    const here = [window, ...ours()].map((frame) => (frame as Marked).kemerFeature);
    let one = list.find((feature) => here.includes(mark(feature)));
    if (!one) {
        const key = "kemerFeatures " + base;
        let seen: string[] = [];
        try {
            const kept = JSON.parse(localStorage.getItem(key) || "[]");
            if (Array.isArray(kept)) seen = kept.filter((id) => typeof id === "string");
        } catch {}
        // A browser that keeps nothing for us gets any of them.
        [one, seen] = following(list, seen);
        try {
            localStorage.setItem(key, JSON.stringify(seen));
        } catch {}
    }
    if (one) (window as Marked).kemerFeature = mark(one);
    return one;
}
