/**
 * Short links: the part of an address after the domain, such as /en/promotions.
 * They open on the website that the player is on, so a new domain needs no new
 * link. App\SiteLink checks the same pattern on the server.
 */
// One slash, and then only plain characters of an address. Two slashes, a
// backslash or a control character could lead a browser to another website.
const short = /^\/(?!\/)[!#-&(-;=?-\[\]-~]*$/;
export const isShort = (url: unknown): url is string => typeof url === "string" && short.test(url);

/** Where short links open. */
export interface Place {
    /** The website of the player, or the main one when that is not known. */
    website: string | null;
    /** The tab of the website itself, and not only our frame in it. */
    target: "_top" | "_blank";
    /** For the address of a frame inside this one, in browsers that don't tell it where it is. */
    hint: string;
}

/** The Studio shows pages in a frame, and a link must not take the Studio away. */
function inStudio(): boolean {
    try {
        return window.top !== window && window.top!.location.pathname.startsWith("/admin");
    } catch {
        // Another website is around this frame.
        return false;
    }
}

/**
 * Only the allowed websites of the brand count, whatever a page says. The first
 * one is the main website: it serves when the browser doesn't say where it is.
 */
export function here(websites: string[] = []): Place {
    const around: Iterable<string> = window.location.ancestorOrigins ?? [];
    let from = "";
    try {
        from = new URL(document.referrer).origin;
    } catch {
        // The website doesn't send its address.
    }
    const found = [
        // From the tab itself inwards: links open in the tab.
        ...[...around].reverse(),
        // The loader names its website, and so does a frame around this one.
        new URLSearchParams(window.location.search).get("parent"),
        window.location.hash.slice(1),
        from,
    ].find((origin) => origin && websites.includes(origin));
    return {
        website: found || websites[0] || null,
        target: inStudio() ? "_blank" : "_top",
        hint: found && !("ancestorOrigins" in window.location) ? "#" + found : "",
    };
}

/** The full address of a link, or null when it has none that is safe to open. */
export const fullAddress = (url: unknown, website: string | null | undefined): string | null =>
    isShort(url)
        ? website
            ? website + url
            : null
        : typeof url === "string" && url.startsWith("https://")
          ? url
          : null;

/* ---------- for the fields of the Studio ---------- */

/** An address as it was typed or pasted. Letters that an address can't hold are encoded, as a browser does. */
export const tidy = (text: string): string => {
    const url = text.trim();
    return /^(\/|https:)/.test(url)
        ? url.replace(/[^\x00-\x7f]+|['"<> ]/g, (part) =>
              part === "'" ? "%27" : encodeURIComponent(part),
          )
        : url;
};

/** What is wrong with an address, in words that say what to type. */
export function addressProblem(url: string): string {
    if (!url || isShort(url) || /^https:\/\/[^\s/\\]+\.[^\s\\]+$/.test(url)) return "";
    if (/^[/\\]/.test(url)) return "Start with one slash, like /en/promotions.";
    if (/^http:\/\//i.test(url)) return "This link must start with https://, not http://.";
    return "Start with a slash for your own website, like /en/promotions, or paste a full link that starts with https://.";
}
