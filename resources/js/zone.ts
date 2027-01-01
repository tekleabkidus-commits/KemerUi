// Dates are stored in UTC. People type and read them in the workspace time zone.
const parts = (date: Date, zone: string) =>
    Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", {
            timeZone: zone,
            hourCycle: "h23",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        })
            .formatToParts(date)
            .map((part) => [part.type, part.value]),
    );

/** ISO time to the value of a datetime-local input. */
export function toLocal(iso: string | undefined, zone: string): string {
    const date = new Date(iso || "");
    if (!Number.isFinite(date.getTime())) return "";
    const p = parts(date, zone);
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The value of a datetime-local input to an ISO time. */
export function fromLocal(value: string, zone: string): string | undefined {
    const wall = Date.parse(value + "Z");
    if (!Number.isFinite(wall)) return undefined;
    // The offset can differ on each side of a clock change, so settle it twice.
    let time = wall;
    for (let pass = 0; pass < 2; pass++)
        time = wall - (Date.parse(toLocal(new Date(time).toISOString(), zone) + "Z") - time);
    return new Date(time).toISOString();
}

export function showDate(value: string | undefined | null, zone = "Africa/Addis_Ababa"): string {
    if (!value) return "—";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return value;
    try {
        return new Intl.DateTimeFormat("en", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
        }).format(date);
    } catch {
        return date.toISOString();
    }
}

/** "5 minutes ago" for recent times, a date for older ones. */
export function ago(value: string | undefined, zone?: string): string {
    const seconds = (Date.now() - new Date(value || "").getTime()) / 1000;
    if (!Number.isFinite(seconds)) return "—";
    const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    if (seconds < 60) return "just now";
    if (seconds < 3600) return format.format(-Math.floor(seconds / 60), "minute");
    if (seconds < 86400) return format.format(-Math.floor(seconds / 3600), "hour");
    if (seconds < 604800) return format.format(-Math.floor(seconds / 86400), "day");
    return showDate(value, zone);
}
