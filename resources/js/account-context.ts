export type SavedAccount = {
    slot: string;
    id: string;
    name: string;
    email: string;
};

const rosterKey = "kemer:accounts:v1";
const slotPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The URL binds this document to one HttpOnly session cookie. Never read the
// active account from shared storage: another tab must not change this actor.
const context = (() => {
    if (typeof window === "undefined") return { slot: "", origin: "" };
    const url = new URL(window.location.href);
    const selected = url.searchParams.get("_account") || "";
    return {
        slot:
            /^\/(?:admin(?:\/|$)|preview\/)/.test(url.pathname) ||
            url.pathname === "/"
                ? selected === "default"
                    ? ""
                    : selected.toLowerCase()
                : "",
        origin: url.origin,
    };
})();

export const accountSlot = () => context.slot;

/** Only same-origin staff routes carry the non-secret cookie selector. */
export function contextualUrl(
    url: string,
    slot: string,
    origin: string,
): string {
    if (
        !slot ||
        !origin ||
        (!url.startsWith("/") && !/^https?:\/\//i.test(url))
    )
        return url;
    try {
        const target = new URL(url, origin);
        if (
            target.origin !== origin ||
            (!/^\/(?:admin(?:\/|$)|api\/v1(?:\/|$)|media\/|preview\/)/.test(
                target.pathname,
            ) &&
                target.pathname !== "/")
        )
            return url;
        target.searchParams.set("_account", slot);
        return /^https?:\/\//i.test(url) || url.startsWith("//")
            ? target.href
            : target.pathname + target.search + target.hash;
    } catch {
        return url;
    }
}

export const accountUrl = (url: string) =>
    contextualUrl(url, context.slot, context.origin);
export const accountHeaders = (): Record<string, string> =>
    context.slot ? { "X-Studio-Account": context.slot } : {};

export function savedAccounts(): SavedAccount[] {
    try {
        const saved = JSON.parse(localStorage.getItem(rosterKey) || "[]");
        if (!Array.isArray(saved)) return [];
        const seen = new Set<string>();
        return saved
            .filter((item): item is SavedAccount => {
                if (
                    !item ||
                    typeof item.slot !== "string" ||
                    (item.slot !== "" && !slotPattern.test(item.slot)) ||
                    typeof item.id !== "string" ||
                    typeof item.name !== "string" ||
                    typeof item.email !== "string" ||
                    seen.has(item.slot)
                )
                    return false;
                seen.add(item.slot);
                return true;
            })
            .map(({ slot, id, name, email }) => ({
                slot,
                id: id.slice(0, 80),
                name: name.slice(0, 120),
                email: email.slice(0, 254),
            }));
    } catch {
        return [];
    }
}

export function rememberAccount(user: {
    id: string | number;
    name?: string;
    email?: string;
}) {
    if (context.slot && !slotPattern.test(context.slot)) return;
    const entry: SavedAccount = {
        slot: context.slot,
        id: String(user.id),
        name: String(user.name || ""),
        email: String(user.email || ""),
    };
    try {
        localStorage.setItem(
            rosterKey,
            JSON.stringify([
                entry,
                ...savedAccounts().filter((item) => item.slot !== context.slot),
            ]),
        );
        window.dispatchEvent(new Event("studio:accounts"));
    } catch {
        // Storage is only a convenience list; cookies establish authentication.
    }
}

export function forgetAccount() {
    try {
        localStorage.setItem(
            rosterKey,
            JSON.stringify(
                savedAccounts().filter((item) => item.slot !== context.slot),
            ),
        );
        window.dispatchEvent(new Event("studio:accounts"));
    } catch {}
}

export function navigateAccount(slot: string, add = false) {
    if (slot && !slotPattern.test(slot)) return;
    if (
        !window.dispatchEvent(
            new CustomEvent("studio:before-navigate", {
                cancelable: true,
                detail: { retry: () => navigateAccount(slot, add) },
            }),
        )
    )
        return;
    window.location.assign(
        contextualUrl(add ? "/admin/login" : "/admin", slot, context.origin),
    );
}

export const addAccount = () => navigateAccount(crypto.randomUUID(), true);
