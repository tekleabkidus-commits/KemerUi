import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { Check } from "lucide-react";
import { accountUrl } from "../account-context";
import { api, type Data } from "../model";
import { mayLeave, useQuery } from "./hooks";
import { Button, Dialog } from "./ui";

/** Every kind of saved item: what people call it and where it lives. */
export const kinds: Record<string, { one: string; many: string; home: string }> = {
    pages: { one: "page", many: "Pages", home: "pages" },
    modules: { one: "section", many: "Sections", home: "library/sections" },
    templates: { one: "template", many: "Templates", home: "library/templates" },
    footers: { one: "footer", many: "Footers", home: "library/footers" },
    datasets: { one: "table", many: "Tables", home: "data/tables" },
    "form-definitions": { one: "form", many: "Forms", home: "data/forms" },
    settings: { one: "brand look", many: "Look", home: "settings/look" },
    destinations: { one: "links", many: "Links", home: "settings/links" },
    media: { one: "file", many: "Images", home: "images" },
};
export const itemPath = (item: Data) =>
    ["settings", "destinations", "media"].includes(item.kind)
        ? kinds[item.kind].home
        : kinds[item.kind].home + "/" + item.id;

export function abilities(brand?: Data) {
    const role = brand?.role;
    const manage = role === "Owner" || role === "Administrator";
    return {
        owner: role === "Owner",
        manage,
        edit: manage || role === "Editor" || !!brand?.also_editor,
        publish: manage || role === "Publisher",
        integrate: role === "Owner" || (role === "Administrator" && !!brand?.integration_access),
        inbox: !!brand?.inbox,
        audit: !!brand && role !== "Viewer",
    };
}

/** Places a role cannot open. A link to one shows a plain explanation. */
export function allowed(path: string, brand?: Data) {
    const can = abilities(brand);
    if (path.startsWith("settings/team")) return can.manage;
    if (path.startsWith("settings/history/activity")) return can.audit;
    if (path.startsWith("data/messages")) return can.inbox;
    return true;
}

export function parse(pathname: string): { brand?: string; path: string } {
    const [, , group, brand, ...rest] = pathname.split("/").map(decodeURIComponent);
    if (group !== "brands" || !brand) return { path: "pages" };
    const path = rest.filter(Boolean).join("/");
    return {
        brand,
        path: [
            "pages",
            "library",
            "promo",
            "personal",
            "features",
            "images",
            "data",
            "settings",
        ].includes(rest[0])
            ? path
            : "pages",
    };
}

interface Question {
    title: string;
    text?: ReactNode;
    action: string;
    /** Another way to say yes. */
    other?: string;
    danger?: boolean;
    /** Ask for a line of text as well. */
    input?: { label: string; value?: string; multiline?: boolean; required?: boolean };
}

export interface Studio {
    session: Data;
    brand?: Data;
    can: ReturnType<typeof abilities>;
    base: string;
    path: string;
    /** Open a place in this brand, or in another one. Returns false while an editor holds on. */
    go: (path: string, options?: { brand?: Data; replace?: boolean }) => boolean;
    open: (item: Data) => void;
    workspace: Data;
    zone: string;
    settings: Data | null;
    actions: Data[];
    refresh: () => void;
    refreshSession: () => Promise<void>;
    say: (message: string) => void;
    /** Resolves to false, or to the typed text (empty when nothing was asked for). */
    ask: (question: Question) => Promise<false | { text: string; other?: boolean }>;
}

const Context = createContext<Studio | null>(null);
export const useStudio = () => useContext(Context)!;

export function StudioProvider({
    session: first,
    children,
}: {
    session: Data;
    children: ReactNode;
}) {
    const [session, setSession] = useState(first);
    const [place, setPlace] = useState(() => parse(location.pathname));
    const [revoked, revoke] = useState(false);
    const [note, say] = useState<{ text: string } | null>(null);
    const [question, setQuestion] = useState<
        (Question & { answer: (value: false | { text: string; other?: boolean }) => void }) | null
    >(null);
    const brand: Data | undefined =
        session.brands.find((item: Data) => item.id === place.brand) || session.brands[0];
    const base = "brands/" + brand?.id + "/";
    const can = abilities(brand);
    const shown = useRef(location.pathname + location.search);

    const go = useCallback<Studio["go"]>(
        (path, options = {}) => {
            const target = options.brand || brand;
            if (!mayLeave(() => go(path, options))) return false;
            const url = accountUrl(
                target?.id ? "/admin/brands/" + target.id + "/" + path : "/admin",
            );
            if (url !== location.pathname + location.search)
                history[options.replace ? "replaceState" : "pushState"](null, "", url);
            shown.current = url;
            setPlace(parse(location.pathname));
            document.querySelector(".k-main")?.scrollTo(0, 0);
            return true;
        },
        [brand],
    );
    const goNow = useRef(go);
    goNow.current = go;
    useEffect(() => {
        const travel = () => {
            const { brand: id, path } = parse(location.pathname);
            const url = location.pathname + location.search;
            if (mayLeave(() => goNow.current(path, { brand: { id } }))) {
                shown.current = url;
                setPlace({ brand: id, path });
            } else history.pushState(null, "", shown.current);
        };
        window.addEventListener("popstate", travel);
        return () => window.removeEventListener("popstate", travel);
    }, []);

    const workspace = useQuery(brand ? base + "workspace" : null);
    const look = useQuery(brand ? base + "settings/draft" : null);
    const links = useQuery(brand ? base + "destinations" : null);
    const refresh = useCallback(() => {
        workspace.reload();
        look.reload();
        links.reload();
    }, [workspace.reload, look.reload, links.reload]);
    const refreshSession = useCallback(async () => setSession(await api("session")), []);

    // Staff access can change at any time, so check it while the Studio is open.
    useEffect(() => {
        if (!brand) return;
        let active = true;
        let waiting = false;
        const rights = (item: Data) =>
            [item.role, item.also_editor, item.integration_access, item.inbox].join("/");
        const check = async () => {
            if (document.hidden || waiting || !navigator.onLine) return;
            waiting = true;
            try {
                const next = await api("session");
                if (!active) return;
                const same = next.brands.find((item: Data) => item.id === brand.id);
                if (!same || next.user.id !== session.user.id) return revoke(true);
                if (rights(same) !== rights(brand)) {
                    setSession(next);
                    if (!allowed(place.path, same)) goNow.current("pages");
                }
            } catch (error) {
                if (active && [401, 403, 419].includes((error as Data).status)) revoke(true);
            } finally {
                waiting = false;
            }
        };
        const timer = setInterval(check, 10000);
        document.addEventListener("visibilitychange", check);
        window.addEventListener("focus", check);
        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener("focus", check);
            document.removeEventListener("visibilitychange", check);
        };
    }, [brand, place.path, session.user.id]);

    const preferences = session.user.preferences || {};
    useEffect(() => {
        document.documentElement.classList.toggle("reduce-motion", !!preferences.reduce_motion);
        document.documentElement.classList.toggle("k-compact", !!preferences.compact);
    }, [preferences.reduce_motion, preferences.compact]);

    const tell = useCallback((text: string) => say({ text }), []);
    useEffect(() => {
        if (!note) return;
        const timer = setTimeout(() => say(null), 4500);
        return () => clearTimeout(timer);
    }, [note]);

    const studio = useMemo<Studio>(
        () => ({
            session,
            brand,
            can,
            base,
            path: place.path,
            go,
            open: (item) => void go(itemPath(item)),
            workspace: workspace.data || {},
            zone:
                workspace.data?.preferences?.timezone ||
                preferences.timezone ||
                "Africa/Addis_Ababa",
            settings: look.data?.document || null,
            actions: links.data?.document?.actions || [],
            refresh,
            refreshSession,
            say: tell,
            ask: (next) => new Promise((answer) => setQuestion({ ...next, answer })),
        }),
        [session, brand, base, place.path, go, workspace.data, look.data, links.data],
    );

    if (revoked)
        return (
            <main className="k-plain">
                <div role="alert">
                    <h1>Access changed</h1>
                    <p>Your access to this brand has changed.</p>
                    <a className="k-btn primary" href={accountUrl("/admin")}>
                        Check access and sign in again
                    </a>
                </div>
            </main>
        );
    const answer = (value: false | { text: string; other?: boolean }) => {
        question?.answer(value);
        setQuestion(null);
    };
    return (
        <Context.Provider value={studio}>
            {children}
            {question && (
                <Dialog
                    title={question.title}
                    text={question.text}
                    close={() => answer(false)}
                    foot={
                        <>
                            <Button onClick={() => answer(false)}>Cancel</Button>
                            {question.other && (
                                <Button onClick={() => answer({ text: "", other: true })}>
                                    {question.other}
                                </Button>
                            )}
                            <Button
                                kind={question.danger ? "danger" : "primary"}
                                type="submit"
                                form="k-question"
                                autoFocus={!question.input}
                            >
                                {question.action}
                            </Button>
                        </>
                    }
                >
                    <form
                        id="k-question"
                        className="k-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const text = new FormData(event.currentTarget).get("text");
                            answer({ text: String(text ?? "").trim() });
                        }}
                    >
                        {question.input && (
                            <label>
                                {question.input.label}
                                {question.input.multiline ? (
                                    <textarea
                                        name="text"
                                        rows={3}
                                        maxLength={500}
                                        required={question.input.required !== false}
                                        defaultValue={question.input.value}
                                        autoFocus
                                    />
                                ) : (
                                    <input
                                        name="text"
                                        maxLength={180}
                                        required={question.input.required !== false}
                                        defaultValue={question.input.value}
                                        autoFocus
                                    />
                                )}
                            </label>
                        )}
                    </form>
                </Dialog>
            )}
            <div className="k-toast" role="status" aria-live="polite">
                {note && (
                    <p key={note.text}>
                        <Check size={16} /> {note.text}
                    </p>
                )}
            </div>
        </Context.Provider>
    );
}
