import type { Data } from "./model";

/**
 * The small fixed words sections add around the text you write. A brand can
 * replace any of them in Settings › Look › Small words. An empty one keeps the
 * standard word. The keys are also listed in the BrandSettingsInput contract.
 */
export const wordGroups: { title: string; words: string[] }[] = [
    { title: "Countdown", words: ["Days", "Hours", "Minutes", "Seconds", "Under one minute"] },
    { title: "Countdown on ready-made banners", words: ["DAYS", "HOURS", "MIN", "SEC"] },
    { title: "Promotions", words: ["Ends", "Terms", "Featured", "Unavailable"] },
    { title: "Buttons", words: ["Previous", "Next", "Play", "Pause", "More", "Close", "Dismiss", "Guide"] },
    { title: "Lists and results", words: ["Search", "Reset", "Showing", "Stale", "Unknown", "No records available", "No published rankings"] },
    { title: "Messages", words: ["This content has ended.", "Nothing available in this section.", "Opens Telegram"] },
    { title: "Contact form", words: ["Sending…", "Review your answers", "Review this answer.", "This form is unavailable."] },
];

export const wordKeys = wordGroups.flatMap((group) => group.words);

export const word = (settings: Data | null | undefined, english: string): string => {
    const own = settings?.words?.[english];
    return typeof own === "string" && own.trim() ? own : english;
};
