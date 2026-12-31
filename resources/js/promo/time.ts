/**
 * Times of the promo codes. Everything is GMT+3, the time of Ethiopia, which
 * has no summer time. The Ethiopian clock and calendar are beside it.
 */
export const HOUR = 36e5;
export const DAY = 24 * HOUR;
const OFFSET = 3 * HOUR;

const two = (n: number) => String(n).padStart(2, "0");
const local = (t: number) => new Date(t + OFFSET);
/** The start of the day that holds this moment. */
export const midnight = (t: number) => Math.floor((t + OFFSET) / DAY) * DAY - OFFSET;
/** "2027-01-07" of a moment, and back. */
export const isoDay = (t: number) => local(t).toISOString().slice(0, 10);
export const fromIsoDay = (day: string) => Date.parse(day + "T00:00:00Z") - OFFSET;

export const clock = (t: number) => local(t).toISOString().slice(11, 16);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export const day = (t: number) => {
    const d = local(t);
    return `${weekdays[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
};

const ethiopianMonths = "መስከረም ጥቅምት ኅዳር ታኅሣሥ ጥር የካቲት መጋቢት ሚያዝያ ግንቦት ሰኔ ሐምሌ ነሐሴ ጳጉሜን".split(" ");
export function ethiopian(t: number): { month: number; day: number; year: number } {
    // Days since the start of the Ethiopian calendar, in cycles of four years.
    const days = Math.floor((t + OFFSET) / DAY) + 2440588 - 1723856;
    const rest = days % 1461;
    const n = (rest % 365) + 365 * Math.floor(rest / 1460);
    return {
        month: Math.floor(n / 30) + 1,
        day: (n % 30) + 1,
        year: 4 * Math.floor(days / 1461) + Math.floor(rest / 365) - Math.floor(rest / 1460),
    };
}
export const ethiopianDay = (t: number) => {
    const e = ethiopian(t);
    return ethiopianMonths[e.month - 1] + " " + e.day;
};
/** The Ethiopian clock counts from sunrise: 7:00 is one o'clock in the morning. */
export function ethiopianClock(t: number): string {
    const d = local(t),
        h = d.getUTCHours();
    const part = h < 6 ? "ከሌሊቱ" : h < 12 ? "ከጠዋቱ" : h < 18 ? "ከቀኑ" : "ከምሽቱ";
    return `${part} ${(h + 6) % 12 || 12}:${two(d.getUTCMinutes())}`;
}

/** "10:00 to 11:00", with the day when it ends on another one. */
export function range(start: number, end: number): string {
    const same = midnight(start) === midnight(end - 1);
    const last = end === midnight(end) ? "24:00" : clock(end);
    return `${clock(start)} to ${same ? last : day(end) + " " + clock(end)}`;
}
export const ethiopianRange = (start: number, end: number) =>
    `${ethiopianClock(start)} እስከ ${end - start >= DAY ? ethiopianDay(end) + " " : ""}${ethiopianClock(end)}`;

/** What the widget says about the start of the next code: today, tomorrow or the date. */
export function soon(t: number, now: number): string {
    const days = Math.round((midnight(t) - midnight(now)) / DAY);
    return `${days === 0 ? "ዛሬ" : days === 1 ? "ነገ" : ethiopianDay(t)} ${ethiopianClock(t)}`;
}

/** Days, hours, minutes and seconds that are left. */
export function left(until: number, now: number): [number, string, string, string] {
    const s = Math.max(0, Math.ceil((until - now) / 1000));
    return [
        Math.floor(s / 86400),
        two(Math.floor(s / 3600) % 24),
        two(Math.floor(s / 60) % 60),
        two(s % 60),
    ];
}

/** The angles of the hour and minute hands on an Ethiopian clock. */
export function hands(now: number): [number, number] {
    const d = local(now),
        m = d.getUTCMinutes();
    return [(((d.getUTCHours() + 6) % 12) + m / 60) * 30, m * 6];
}
