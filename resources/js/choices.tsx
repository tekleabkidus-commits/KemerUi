import { useState, useEffect } from "react";
import { api, type Data } from "./model";

function useRefresh() {
    const [epoch, update] = useState(0);
    useEffect(() => {
        const refresh = () => update((v) => v + 1);
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, []);
    return epoch;
}

export function useChoices(path: string, title: string, generation = 0) {
    const epoch = useRefresh();
    const [search, find] = useState(""),
        [page, turn] = useState(1);
    const [result, set] = useState<Data>({}),
        [error, fail] = useState("");
    const url =
        path +
        (path.includes("?") ? "&" : "?") +
        new URLSearchParams({ page: String(page), search });
    useEffect(() => {
        if (!path) return;
        let active = true;
        fail("");
        const timer = setTimeout(
            () =>
                api(url).then(
                    (data) => {
                        if (active) set({ ...data, url });
                    },
                    (reason) => {
                        if (active) fail(String(reason));
                    },
                ),
            search ? 200 : 0,
        );
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [url, generation, epoch]);
    const current = result.url === url && !error;
    const controls = (
        <div className="choice-window">
            <label>
                Search {title}
                <input
                    type="search"
                    maxLength={200}
                    value={search}
                    onChange={(e) => {
                        find(e.target.value);
                        turn(1);
                    }}
                />
            </label>
            {error ? (
                <span role="alert">{error}</span>
            ) : !current ? (
                <small role="status">Loading {title}…</small>
            ) : (
                <>
                    <small role="status">
                        {result.total} {title} · {result.page} / {result.pages}
                    </small>
                    {result.pages > 1 && (
                        <>
                            <button
                                type="button"
                                disabled={result.page === 1}
                                onClick={() => turn(result.page - 1)}
                            >
                                Previous {title}
                            </button>
                            <button
                                type="button"
                                disabled={result.page === result.pages}
                                onClick={() => turn(result.page + 1)}
                            >
                                Next {title}
                            </button>
                        </>
                    )}
                </>
            )}
        </div>
    );
    return {
        items: (current ? result.items : []) as Data[],
        controls,
        find: (term: string) => {
            turn(1);
            find(term);
        },
    };
}

export function Choices({ path, title, children, generation }: Data) {
    const { items, controls } = useChoices(path, title, generation);
    return (
        <>
            {controls}
            {children(items)}
        </>
    );
}

// Fetch referenced records only. Follow the selected graph (including the
// footer and module dependencies), never the contents of a search window.
const kinds: Record<string, string> = {
    shared_module_id: "modules",
    footer_id: "footers",
    default_footer_id: "footers",
    asset_id: "media",
    dataset_id: "datasets",
    form_definition_id: "form-definitions",
    page_public_id: "pages",
};
export function useReferences(base: string, document: Data, settings: Data) {
    const key = base + "#" + useRefresh();
    const [snapshot, store] = useState<Data>({});
    const cache = snapshot.key === key ? snapshot : {};
    const [error, fail] = useState("");
    const wanted = new Map<string, Set<string>>();
    function add(kind: string, id: unknown) {
        if (
            typeof id !== "string" ||
            !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
        )
            return;
        if (!wanted.has(kind)) wanted.set(kind, new Set());
        const ids = wanted.get(kind)!;
        if (ids.has(id)) return;
        ids.add(id);
        if (kind !== "pages") visit(cache[kind]?.[id]?.document);
    }
    function visit(node: unknown) {
        if (!node || typeof node !== "object") return;
        for (const [key, value] of Object.entries(node)) {
            if (Object.hasOwn(kinds, key)) add(kinds[key], value);
            else if (key === "captions")
                Object.values(value || {}).forEach((v) => add("media", v));
            else visit(value);
        }
    }
    visit(document);
    // Keep the optional reusable logo available when its image is outside
    // the current media search window. The same scoped picker authorizes it.
    visit(settings?.theme?.logo);
    if (document.footer?.mode === "brand_default")
        add("footers", settings.default_footer_id);
    const missing = JSON.stringify(
        [...wanted]
            .map(([kind, ids]) => [
                kind,
                [...ids].filter((id) => !Object.hasOwn(cache[kind] || {}, id)),
            ])
            .filter(([, ids]) => ids.length),
    );
    useEffect(() => {
        let active = true;
        fail("");
        async function hydrate() {
            const next: Data = {};
            for (const [kind, ids] of JSON.parse(missing)) {
                next[kind] = {};
                while (ids.length && active) {
                    const params = new URLSearchParams({
                        page: "1",
                        picker: "1",
                    });
                    for (const id of ids.splice(0, 25)) {
                        params.append("ids[]", id);
                        next[kind][id] = null;
                    }
                    const result = await api(base + kind + "?" + params);
                    for (const item of result.items) next[kind][item.id] = item;
                }
            }
            if (active)
                store((previous) => {
                    const updated: Data =
                        previous.key === key ? { ...previous } : { key };
                    for (const kind in next)
                        updated[kind] = { ...updated[kind], ...next[kind] };
                    return updated;
                });
        }
        if (missing !== "[]")
            hydrate().catch((e) => {
                if (active) fail(String(e));
            });
        return () => {
            active = false;
        };
    }, [base, key, missing]);
    const rows = (kind: string) =>
        [...(wanted.get(kind) || [])]
            .map((id) => cache[kind]?.[id])
            .filter(Boolean);
    return {
        modules: rows("modules"),
        media: rows("media"),
        pages: rows("pages"),
        forms: rows("form-definitions"),
        footers: rows("footers"),
        datasets: rows("datasets"),
        error:
            error ||
            ([...wanted].some(([kind, ids]) =>
                [...ids].some((id) => cache[kind]?.[id] === null),
            )
                ? "A selected reference is unavailable. Review the selection before saving. Refocus to refresh."
                : ""),
    };
}
