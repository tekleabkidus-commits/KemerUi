/**
 * How often a pop-up opens for one player: so many times, and as often again
 * after some hours. Every code and every announcement is counted by itself, so
 * a new one opens for everybody again. Another account on the same phone has
 * its own count. This browser keeps the counts, and nobody else gets them.
 */
export interface Opens {
    /** Without a number it opens at every visit. */
    times?: number;
    /** The count starts again so many hours after its first opening. Null: never. */
    hours?: number | null;
}
/** What was opened for whom: how often, and when the first time was. */
type Counts = Record<string, [number, number]>;
const KEY = "kemerPromoOpens";
const LAST = "kemerPromoLast";
const MOST = 80;
const DAY = 86400000;

const read = (): Counts => {
    try {
        const kept = JSON.parse(localStorage.getItem(KEY) || "{}");
        return kept && typeof kept === "object" ? kept : {};
    } catch {
        return {};
    }
};
/**
 * Whose count it is. Somebody who isn't signed in is most likely the one who
 * was here last, and what opened before the first login counts for that player.
 */
function account(who: string | null): string {
    try {
        const last = localStorage.getItem(LAST) || "";
        if (!who || who === last) return last;
        localStorage.setItem(LAST, who);
        if (!last) {
            const all = Object.entries(read()).map(([key, one]) => [
                key.startsWith(" ") ? who + key : key,
                one,
            ]);
            localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all)));
        }
    } catch {}
    return who || "";
}
const name = (who: string | null, what: string) => account(who) + " " + what;
const running = (one: Counts[string] | undefined, hours: Opens["hours"], now: number) =>
    !!one && now >= one[1] && (hours == null || now - one[1] < hours * 3600000);

/** May it open for this player now? */
export function may(who: string | null, what: string, opens: Opens, now: number): boolean {
    if (!opens.times) return true;
    const key = name(who, what);
    const one = read()[key];
    return !running(one, opens.hours, now) || one[0] < opens.times;
}

/** It is open in front of this player. */
export function opened(who: string | null, what: string, opens: Opens, now: number): void {
    if (!opens.times) return;
    const key = name(who, what);
    const all = read();
    const one = all[key];
    all[key] = running(one, opens.hours, now) ? [one[0] + 1, one[1]] : [1, now];
    const fresh = Object.entries(all)
        .filter(([, [, first]]) => now - first < 60 * DAY)
        .sort(([, a], [, b]) => b[1] - a[1])
        .slice(0, MOST);
    try {
        localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(fresh)));
    } catch {}
}
