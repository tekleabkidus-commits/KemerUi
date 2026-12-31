// The rules of the schedule, for the window that adds codes. The server checks them again.
import type { Data } from "../model";
import { HOUR } from "./time";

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

/** The code that is in the way of one of these, and the first code it blocks. */
export function clash(slots: Slot[], codes: Data[], except?: string): Slot | undefined {
    for (const slot of slots)
        for (const row of codes) {
            const start = Date.parse(row.starts_at),
                end = Date.parse(row.ends_at);
            if (row.id !== except && start < slot.end && slot.start < end)
                return { code: row.code || "Another code", start, end };
        }
}

/** The first time from `start` on that is free for this long. */
export function nextFree(codes: Data[], start: number, length = HOUR): number {
    for (let blocked; (blocked = clash([{ code: "", start, end: start + length }], codes));)
        start = blocked.end;
    return start;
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
