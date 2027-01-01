// The rules of the schedule, for the window that adds codes. The server checks them again.
import type { Data } from "../model";
import { DAY, fromIsoDay, HOUR, isoDay } from "./time";

export interface Slot {
    code: string;
    start: number;
    end: number;
}

/** The codes that a person typed, each with its own time. */
export function plan(text: string, start: number, hours: number): Slot[] {
    return text
        .split(/[\n,]+/)
        .map((code) => code.trim())
        .filter(Boolean)
        .map((code, i) => ({
            code,
            start: start + i * hours * HOUR,
            end: start + (i + 1) * hours * HOUR,
        }));
}

/** The codes that show at some moment of this time. */
export const over = (codes: Data[], start: number, end: number, except?: string) =>
    codes.filter(
        (row) =>
            row.id !== except && Date.parse(row.starts_at) < end && start < Date.parse(row.ends_at),
    );

/**
 * What is in the way of one of these. Two codes can show at the same moment,
 * so a third one has to wait for the first of the two to end. And one code
 * never shows beside itself.
 */
export function clash(slots: Slot[], codes: Data[], except?: string): Slot | undefined {
    const slot = (row: Data): Slot => ({
        code: row.code || "Another code",
        start: Date.parse(row.starts_at),
        end: Date.parse(row.ends_at),
    });
    for (const one of slots) {
        const others = over(codes, one.start, one.end, except).map(slot);
        const twin = others.find((other) => other.code.toLowerCase() === one.code.toLowerCase());
        if (twin) return twin;
        for (const at of [one.start, ...others.map((other) => other.start)]) {
            if (at < one.start) continue;
            const both = others.filter((other) => other.start <= at && at < other.end);
            if (both.length > 1) return both.sort((a, b) => a.end - b.end)[0];
        }
    }
}

/** The first time from `start` on that is free for this long, for a code by itself. */
export function nextFree(codes: Data[], start: number, length = HOUR): number {
    for (let row; (row = over(codes, start, start + length)[0]);) start = Date.parse(row.ends_at);
    return start;
}
/** The first time from `start` on that has room for this code, beside one other at most. */
export function nextRoom(codes: Data[], slots: Slot[], except?: string): number {
    const [{ start }] = slots;
    let move = 0;
    const moved = () =>
        slots.map((slot) => ({ ...slot, start: slot.start + move, end: slot.end + move }));
    for (let turn = 0, blocked; turn < 5000 && (blocked = clash(moved(), codes, except)); turn++) {
        const late = moved().find((slot) => slot.start < blocked!.end && blocked!.start < slot.end);
        move += Math.max(60000, blocked.end - (late || moved()[0]).start);
    }
    return start + move;
}
export const nextHour = (now: number) => Math.ceil(now / HOUR) * HOUR;

export function problemOf(slots: Slot[], now: number): string {
    if (!slots.length || !slots[0].code) return "Type a promo code first.";
    if (slots.some((slot) => /\s/.test(slot.code))) return "A promo code can't have a space in it.";
    if (slots.some((slot) => slot.code.length > 24))
        return "A promo code can have up to 24 characters.";
    if (slots.some((slot) => slot.end <= slot.start)) return "The end has to be after the start.";
    if (slots[0].end <= now) return "That time has already passed. Pick a later one.";
    return "";
}

/* ---------- the feature of the day ---------- */

/** The features that are on, in their order from the one of the day `from`. */
function turns({ first, list }: Data): Data[] {
    const at = Math.max(
        0,
        list.findIndex((one: Data) => one.id === first),
    );
    return [...list.slice(at), ...list.slice(0, at)].filter((one: Data) => one.enabled);
}
/** The feature of this day. The server finds it in the same way. */
export function featureOf(features: Data, now: number): Data | undefined {
    const on = turns(features);
    const days = Math.round((fromIsoDay(isoDay(now)) - fromIsoDay(features.from)) / DAY);
    return on[((days % on.length) + on.length) % on.length];
}
/** The next day on which each feature shows, by its ID. */
export function featureDays(features: Data, now: number): Record<string, number> {
    const today = fromIsoDay(isoDay(now));
    const days: Record<string, number> = {};
    for (let i = turns(features).length - 1; i >= 0; i--)
        days[featureOf(features, today + i * DAY)!.id] = today + i * DAY;
    return days;
}
/**
 * The features after a change of their list. The one of today stays while it is
 * on, and the others follow in their new order. When it is gone, the one after
 * it takes its place.
 */
export function featuresWith(features: Data, list: Data[], now: number): Data {
    const today = featureOf(features, now);
    const at = features.list.findIndex((one: Data) => one === today);
    const rest = today ? [...features.list.slice(at), ...features.list.slice(0, at)] : [];
    const on = (one: Data) => list.some((other) => other.id === one.id && other.enabled);
    const first = rest.find(on) || list.find((one) => one.enabled);
    return {
        ...features,
        list,
        first: (first || features).id || features.first,
        from: isoDay(now),
    };
}
