import { useReferences, useChoices, Choices } from "./choices";
import { Destinations } from "./destinations";
import { TranslationReview } from "./translation-review";
import { useState, useEffect, useRef } from "react";
import { api, label, copy, node, modules, type Data } from "./model";
import { Records, Fields, Json, Select, Style } from "./fields";
import { Page } from "./render";
import { ModulePicker, CustomizationList } from "./module-picker";
import { designGroup } from "./starter-content";
import {
    ChevronUp,
    ChevronDown,
    Trash2,
    Copy,
    Undo2,
    Redo2,
} from "lucide-react";
function Languages({ document: d, brand, save }: Data) {
    const supported: string[] = brand?.locales || ["en", "am"];
    return (
        <fieldset>
            <legend>Enabled languages</legend>
            {["en", "am"].map((code) => {
                const enabled = d.locales.includes(code);
                const unavailable = !supported.includes(code);
                return (
                    <label key={code}>
                        <input
                            type="checkbox"
                            checked={enabled}
                            disabled={
                                enabled ? d.locales.length === 1 : unavailable
                            }
                            onChange={() => {
                                const locales = enabled
                                    ? d.locales.filter(
                                          (l: string) => l !== code,
                                      )
                                    : [...d.locales, code];
                                const next = locales.includes(d.default_locale)
                                    ? d.default_locale
                                    : locales[0];
                                save({
                                    ...d,
                                    locales,
                                    default_locale: next,
                                    ...(brand
                                        ? {
                                              settings: {
                                                  ...d.settings,
                                                  locale_fallback: {
                                                      enabled:
                                                          d.settings
                                                              .locale_fallback
                                                              ?.enabled ??
                                                          false,
                                                      fallback_locale: next,
                                                  },
                                              },
                                          }
                                        : {}),
                                });
                            }}
                        />
                        {code === "en" ? "Enable English" : "Enable Amharic"}
                        {unavailable && (
                            <small>Unavailable in brand settings</small>
                        )}
                    </label>
                );
            })}
        </fieldset>
    );
}
export function Editor({ initial, ctx, close, release }: Data) {
    const [offline, setOffline] = useState(!navigator.onLine);
    useEffect(() => {
        function sync() {
            setOffline(!navigator.onLine);
        }
        window.addEventListener("offline", sync);
        window.addEventListener("online", sync);
        return () => {
            window.removeEventListener("offline", sync);
            window.removeEventListener("online", sync);
        };
    }, []);
    const [conflict, compare] = useState<Data | null>(null);
    const [grant, review] = useState<Data | null>(null);
    const recoveryKey =
        "kemer:draft:" +
        ctx.actor +
        ":" +
        ctx.base +
        initial.kind +
        "/" +
        initial.id;
    const [recovery, recover] = useState<Data | null>(() => {
        if (!ctx.edit) return null;
        try {
            const value = JSON.parse(
                sessionStorage.getItem(recoveryKey) ?? "null",
            );
            if (
                (value?.actor ?? ctx.actor) === ctx.actor &&
                (value?.base ?? ctx.base) === ctx.base &&
                value?.item?.id === initial.id &&
                value.item.kind === initial.kind &&
                value.item.brand === initial.brand
            )
                return value;
        } catch {
            /* Storage can be unavailable in private browsing. */
        }
        return null;
    });
    function forget() {
        try {
            sessionStorage.removeItem(recoveryKey);
        } catch {}
        recover(null);
    }
    const [item, change] = useState<Data>(initial),
        [chosen, language] = useState<string>(
            ctx.preferences.language ||
                initial.document.default_locale ||
                ctx.settings.default_locale,
        ),
        [width, size] = useState(innerWidth < 768 ? 320 : 768),
        [filter, search] = useState(""),
        [selected, select] = useState(""),
        [status, state] = useState("Saved"),
        [retry, again] = useState(0);
    const saved = useRef(initial),
        current = useRef(item),
        busy = useRef(false),
        undo = useRef<Data[]>([]),
        redo = useRef<Data[]>([]);
    const { kind, id, document: d } = item,
        single = kind === "modules";
    const enabled = (kind === "settings" ? d : ctx.settings).locales;
    const lang = enabled.includes(chosen) ? chosen : enabled[0];
    const path = ctx.base + kind + "/" + id;
    const update = (n: Data) => {
        if (!ctx.edit) return;
        current.current = n;
        change(n);
        state("Pending");
    };
    const edit = (n: Data) => {
        undo.current.push(item);
        if (undo.current.length > 80) undo.current.shift();
        redo.current = [];
        update(n);
    };
    const save = (document: Data) => edit({ ...item, document });
    useEffect(() => {
        if (saved.current === item || status === "Saved") return;
        if (!ctx.edit) {
            state("Error: Editing access changed. Automatic saving stopped.");
            return;
        }
        const before = (e: BeforeUnloadEvent) => {
            if (saved.current.version === item.version && status === "Saved")
                return;
            e.preventDefault();
        };
        window.addEventListener("beforeunload", before);
        if (status.startsWith("Error"))
            return () => window.removeEventListener("beforeunload", before);
        const t = setTimeout(async () => {
            if (busy.current) return;
            if (!navigator.onLine) {
                state(
                    "Error: Waiting for connection. Your edits are still here.",
                );
                return;
            }
            busy.current = true;
            state("Saving…");
            try {
                const result = await api(
                    path + "/draft",
                    "PUT",
                    { name: item.name, slug: item.slug, document: d },
                    saved.current.etag,
                );
                saved.current = {
                    ...item,
                    etag: result.etag,
                    version: result.version,
                };
                if (current.current === item) {
                    forget();
                    state("Saved");
                } else {
                    state("Pending");
                    again((i) => i + 1);
                }
            } catch (e) {
                if ((e as Data)?.status === 412) {
                    const latest = await api(path + "/draft").catch(() => null);
                    if (latest) compare(latest);
                }
                state(
                    navigator.onLine
                        ? "Error: " +
                              (e instanceof Error ? e.message : String(e))
                        : "Error: Waiting for connection. Your edits are still here.",
                );
            } finally {
                busy.current = false;
            }
        }, 2000);
        return () => {
            clearTimeout(t);
            window.removeEventListener("beforeunload", before);
        };
    }, [item, retry, status === "Saved", ctx.edit]);
    const nodes: Data[] = single ? [d] : d.nodes || [];
    const all: Data[] = [];
    function flatten(a: Data[], parent = "", depth = 0) {
        a.forEach((n, i) => {
            all.push({ n, parent, depth, i, a });
            flatten(n.children || [], n.id, depth + 1);
        });
    }
    flatten(nodes);
    const target =
        all.find((t) => t.n.id === selected) ?? (single ? all[0] : null);
    const n = target?.n,
        m = modules.find((t) => t.type_key === n?.type_key);
    const design = designGroup(n?.type_key);
    const presentationFields = ["design_preset", "animation_style", "sample_artwork", "image_treatment", "autoplay", "interval_ms"];
    const patch = (
        a: Data[],
        key: string,
        f: (list: Data[]) => Data[],
    ): Data[] =>
        !key
            ? f(a)
            : a.map((v) =>
                  v.children
                      ? {
                            ...v,
                            children:
                                v.id === key
                                    ? f(v.children)
                                    : patch(v.children, key, f),
                        }
                      : v,
              );
    const modify = (key: string, f: (list: Data[]) => Data[]) =>
        save(
            single
                ? patch(nodes, key, f)[0]
                : { ...d, nodes: patch(nodes, key, f) },
        );
    const replace = (next: Data) =>
        modify(target!.parent, (a) => a.map((v) => (v === n ? next : v)));
    const add = (v: Data) => {
        modify(n?.children ? n.id : "", (a) => [...a, v]);
        select(v.id);
    };
    const move = (t: Data, i: number) =>
        modify(t.parent, (a) => {
            let b = [...a];
            b.splice(t.i, 1);
            b.splice(i, 0, t.n);
            return b;
        });
    // Move in one undoable edit. Tab child ownership is maintained by
    // the tab editor, never implicitly changed by a group move.
    const parentNode = (id: string) => all.find((t) => t.n.id === id)?.n;
    const height = (node: Data): number =>
        1 + Math.max(0, ...(node.children || []).map(height));
    const insideSelection = (node: Data): boolean =>
        node === n || (node.children || []).some(insideSelection);
    const destinations =
        n && !single && parentNode(target!.parent)?.type_key !== "tabs"
            ? all.filter(
                  (t) =>
                      t.n.kind === "group" &&
                      t.n.id !== target!.parent &&
                      !insideSelection(t.n) &&
                      t.depth + 1 + height(n) <= 3 &&
                      parentNode(t.parent)?.type_key !== "tabs",
              )
            : [];
    const relocate = (destination: string) => {
        const rest = patch(nodes, target!.parent, (a) =>
            a.filter((v) => v !== n),
        );
        save({ ...d, nodes: patch(rest, destination, (a) => [...a, n]) });
    };
    const selectedRefs = useReferences(ctx.base, d, ctx.settings);
    const footers = useChoices(
        d.footer || kind === "settings" ? ctx.base + "footers?picker=1" : "",
        "footers",
    );
    const pages = useChoices(
        kind === "destinations" ||
            n?.actions?.some((a: Data) => a.type === "open_page")
            ? ctx.base + "pages?picker=1"
            : "",
        "brand pages",
    );
    const datasets = useChoices(
        ["leaderboard", "results_feed", "agent_directory"].includes(n?.type_key)
            ? ctx.base + "datasets?picker=1"
            : "",
        "datasets",
    );
    const forms = useChoices(
        n?.type_key === "form" ? ctx.base + "form-definitions?picker=1" : "",
        "forms",
    );
    const files = useChoices(ctx.base + "media?picker=1", "files");
    const merge = (rows: Data[], refs: Data[]) => [
        ...rows,
        ...refs.filter((x) => !rows.some((r) => r.id === x.id)),
    ];
    ctx = {
        ...ctx,
        ...selectedRefs,
        pages: merge(pages.items, selectedRefs.pages),
        footers: merge(footers.items, selectedRefs.footers),
        datasets: merge(datasets.items, selectedRefs.datasets),
        forms: merge(forms.items, selectedRefs.forms),
        files,
        pagesSearch: pages.controls,
        datasetsSearch: datasets.controls,
        formsSearch: forms.controls,
    };
    const media = merge(files.items, selectedRefs.media);
    const published = ctx.modules.find(
        (v: Data) => v.id === n?.shared_module_id,
    )?.published_revision;
    // Opis reports JSON pointers. Translation review uses dotted paths.
    function locate(message: string) {
        const [raw, hint = ""] = message.split(" · ");
        const parts = raw.replace(/^\//, "").split(/[./]/);
        let value = d;
        let nodeId = single ? d.id : "";
        const locale =
            parts.find((part) => part === "en" || part === "am") ||
            hint.match(/^(?:missing )?(am|en)\b/)?.[1];
        if (locale && enabled.includes(locale)) language(locale);
        if (locale === parts.at(-1)) parts.pop();
        while (["nodes", "children"].includes(parts[0]) && parts.length >= 2) {
            value = value?.[parts.shift()!]?.[parts.shift()!];
            if (value?.kind && value.id) nodeId = value.id;
        }
        select(nodeId);
        if (
            [
                "content",
                "settings",
                "accessibility",
                "data_source",
                "visibility",
                "layout",
            ].includes(parts[0])
        )
            parts.shift();
        if (parts[0] === "actions" && parts[2] === "id") parts[2] = "idKey";

        requestAnimationFrame(() => {
            const panel = document.querySelector(".inspector");
            if (!panel) return;
            let field: HTMLElement | null = null;
            while (parts.length && !field) {
                field = panel.querySelector<HTMLElement>(
                    '[data-field="' + CSS.escape(parts.join(".")) + '"]',
                );
                parts.pop();
            }
            const input = field?.matches("input,textarea,select")
                ? field
                : (field?.querySelector<HTMLElement>(
                      "input,textarea,select,button",
                  ) ??
                  panel.querySelector<HTMLElement>("textarea[aria-label]"));
            if (!input) return;
            for (let p = input.parentElement; p; p = p.parentElement)
                if (p instanceof HTMLDetailsElement) p.open = true;
            input.focus();
            input.scrollIntoView({ block: "center" });
        });
    }
    const fx = {
        ...ctx,
        media,

        lang,
        node: n,
        all,
        actions: [...ctx.actions, ...(n?.actions || [])],
    };
    const isPage = Array.isArray(d.nodes) || single;
    const page = single ? { nodes, footer: { mode: "none" } } : d;
    const footer = ctx.footers.find(
        (f: Data) =>
            f.id ===
            (d.footer?.mode === "selected"
                ? d.footer.footer_id
                : ctx.settings.default_footer_id),
    );
    const preview = {
        document: page,
        settings: ctx.settings,
        actions: ctx.actions,
        media: Object.fromEntries(media.map((v: Data) => [v.id, v.variants])),
        datasets: Object.fromEntries(
            ctx.datasets.map((v: Data) => [v.id, v.document]),
        ),
        forms: Object.fromEntries(ctx.forms.map((v: Data) => [v.id, v])),
        footer: !single && d.footer?.mode !== "none" && footer?.document,
        shared: Object.fromEntries(
            ctx.modules.map((v: Data) => [v.id, v.document]),
        ),
    };
    return (
        <div className="editor">
            <header>
                {selectedRefs.error && (
                    <span role="alert">{selectedRefs.error}</span>
                )}
                <button
                    onClick={() => {
                        if (
                            status === "Saved" ||
                            confirm("Leave and discard unsaved changes?")
                        )
                            close();
                    }}
                >
                    ‹ {label(kind)}
                </button>
                <strong>{item.name}</strong>
                <small role="status">
                    Draft · {offline ? "Offline · " : ""}
                    {status}
                </small>
                {ctx.edit && recovery && status === "Saved" && (
                    <>
                        <button
                            onClick={() => {
                                saved.current = {
                                    ...initial,
                                    etag: recovery.etag,
                                };
                                compare(initial);
                                current.current = recovery.item;
                                change(recovery.item);
                                language(recovery.lang);
                                select(recovery.selected);
                                state(
                                    "Error: Recovered local edits. Compare with server before retrying or saving a copy.",
                                );
                            }}
                        >
                            Recover local edits
                        </button>
                        <button onClick={forget}>Discard tab copy</button>
                    </>
                )}
                {ctx.edit && status.startsWith("Error") && (
                    <>
                        {status.startsWith("Error: /") && (
                            <>
                                <small>
                                    Correct the indicated value, then wait for
                                    Saved.
                                </small>
                                <button onClick={() => locate(status.slice(7))}>
                                    Go to invalid field
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => {
                                try {
                                    sessionStorage.setItem(
                                        recoveryKey,
                                        JSON.stringify({
                                            actor: ctx.actor,
                                            base: ctx.base,
                                            item,
                                            selected,
                                            lang,
                                            etag: saved.current.etag,
                                        }),
                                    );
                                    close();
                                } catch {
                                    alert(
                                        "Tab storage unavailable. Copy your edits before leaving.",
                                    );
                                }
                            }}
                        >
                            Keep in this tab and close
                        </button>
                        {conflict && (
                            <details>
                                <summary>
                                    Compare with server draft v
                                    {conflict.version}
                                </summary>
                                <h3>Local edits</h3>
                                <pre>{JSON.stringify(d, null, 2)}</pre>
                                <h3>Server draft</h3>
                                <pre>
                                    {JSON.stringify(conflict.document, null, 2)}
                                </pre>
                                <button
                                    onClick={() => {
                                        if (
                                            !confirm(
                                                "Replace local edits with this server version?",
                                            )
                                        )
                                            return;
                                        undo.current = [];
                                        redo.current = [];
                                        saved.current = current.current =
                                            conflict;
                                        change(conflict);
                                        state("Saved");
                                        forget();
                                        compare(null);
                                        select("");
                                        review(null);
                                    }}
                                >
                                    Use server version
                                </button>
                            </details>
                        )}
                        <button
                            disabled={offline}
                            onClick={() => {
                                state("Pending");
                                again((i) => i + 1);
                            }}
                        >
                            Retry
                        </button>
                        <button
                            onClick={() => {
                                navigator.clipboard
                                    .writeText(JSON.stringify(item))
                                    .then(() => alert("Local draft copied"));
                            }}
                        >
                            Copy local draft
                        </button>
                        {!["settings", "destinations"].includes(kind) && (
                            <button
                                onClick={() =>
                                    api(ctx.base + kind, "POST", {
                                        name: item.name + " copy",
                                        document: copy(d),
                                    })
                                        .then(() => {
                                            forget();
                                            close();
                                        })
                                        .catch(alert)
                                }
                            >
                                Save independent copy
                            </button>
                        )}
                        <button
                            onClick={() => {
                                if (confirm("Discard local edits and reload?"))
                                    close();
                            }}
                        >
                            Reload list
                        </button>
                    </>
                )}
                <button
                    title="Undo"
                    disabled={!undo.current.length}
                    onClick={() => {
                        redo.current.push(item);
                        update(undo.current.pop()!);
                    }}
                >
                    <Undo2 />
                </button>
                <button
                    title="Redo"
                    disabled={!redo.current.length}
                    onClick={() => {
                        undo.current.push(item);
                        update(redo.current.pop()!);
                    }}
                >
                    <Redo2 />
                </button>
                <select
                    aria-label="Locale"
                    value={lang}
                    onChange={(e) => language(e.target.value)}
                >
                    {enabled.includes("en") && (
                        <option value="en">English</option>
                    )}
                    {enabled.includes("am") && <option value="am">አማርኛ</option>}
                </select>
                {isPage && (
                    <>
                        <select
                            aria-label="Width"
                            value={width}
                            onChange={(e) => size(+e.target.value)}
                        >
                            {[320, 360, 390, 430, 768, 1024, 1440].map((w) => (
                                <option value={w} key={w}>
                                    {w} px
                                </option>
                            ))}
                        </select>
                        <button
                            disabled={offline || status !== "Saved"}
                            onClick={() =>
                                api(path + "/previews", "POST")
                                    .then(review)
                                    .catch(alert)
                            }
                        >
                            Preview
                        </button>
                    </>
                )}
                {ctx.publish && (
                    <button
                        className="primary"
                        disabled={offline || status !== "Saved"}
                        onClick={() => release(saved.current)}
                    >
                        Review release
                    </button>
                )}
                {grant && (
                    <>
                        <a target="_blank" rel="noopener" href={grant.url}>
                            Open private snapshot · 30 min
                        </a>
                        <button
                            onClick={() =>
                                api(
                                    ctx.base + "previews/" + grant.grant_id,
                                    "DELETE",
                                )
                                    .then(() => review(null))
                                    .catch(alert)
                            }
                        >
                            Revoke
                        </button>
                    </>
                )}
            </header>
            <div className={isPage ? "workspace" : "settings"}>
                {isPage && (
                    <>
                        <aside>
                            <h3>{single ? "Module" : "Outline"}</h3>
                            {!single && (
                                <button onClick={() => select("")}>
                                    Page settings
                                </button>
                            )}
                            {all.map((t) => (
                                <div
                                    key={t.n.id}
                                    style={{ paddingLeft: t.depth * 10 }}
                                    className={
                                        "line " + (n === t.n ? "active" : "")
                                    }
                                    draggable={ctx.edit && !single}
                                    onDragStart={(e) =>
                                        e.dataTransfer.setData(
                                            "text/plain",
                                            t.n.id,
                                        )
                                    }
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        const src = all.find(
                                            (q) =>
                                                q.n.id ===
                                                e.dataTransfer.getData(
                                                    "text/plain",
                                                ),
                                        );
                                        if (src && src.parent === t.parent)
                                            move(src, t.i);
                                    }}
                                >
                                    <button onClick={() => select(t.n.id)}>
                                        {label(t.n.type_key || t.n.kind)}
                                    </button>
                                    {ctx.edit && !single && (
                                        <>
                                            <button
                                                title="Move up"
                                                disabled={!t.i}
                                                onClick={() => move(t, t.i - 1)}
                                            >
                                                <ChevronUp />
                                            </button>
                                            <button
                                                title="Move down"
                                                disabled={
                                                    t.i === t.a.length - 1
                                                }
                                                onClick={() => move(t, t.i + 1)}
                                            >
                                                <ChevronDown />
                                            </button>
                                        </>
                                    )}
                                </div>
                            ))}
                            {(!single || n?.children) && ctx.edit && (
                                <>
                                    <h3>
                                        Add{" "}
                                        {n?.children
                                            ? "inside selection"
                                            : "to page"}
                                    </h3>
                                    <input
                                        placeholder="Find a module"
                                        value={filter}
                                        onChange={(e) => search(e.target.value)}
                                    />
                                    <CustomizationList />
                                    <ModulePicker filter={filter} lang={lang} onAdd={add} />
                                    <div className="library structural-library">
                                        {[
                                            ...[
                                                "section",
                                                "row",
                                                "columns",
                                                "group",
                                                "spacer",
                                                "divider",
                                            ].map((type_key) => ({
                                                type_key,
                                                name: label(type_key),
                                            })),
                                        ]
                                            .filter((t) =>
                                                t.name
                                                    .toLowerCase()
                                                    .includes(
                                                        filter.toLowerCase(),
                                                    ),
                                            )
                                            .map((t) => (
                                                <button
                                                    key={t.type_key}
                                                    onClick={() =>
                                                        add(node(t.type_key))
                                                    }
                                                >
                                                    + {t.name}
                                                </button>
                                            ))}
                                    </div>
                                    <Choices
                                        path={ctx.base + "modules?picker=1"}
                                        title="shared modules"
                                    >
                                        {(items: Data[]) =>
                                            items.map((v: Data) => (
                                                <div key={v.id}>
                                                    <p>{v.name}</p>
                                                    <button
                                                        onClick={() =>
                                                            add(
                                                                copy(
                                                                    v.document,
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        Copy
                                                    </button>
                                                    <button
                                                        onClick={() =>
                                                            add({
                                                                id: crypto.randomUUID(),
                                                                kind: "shared_module",
                                                                mode: "follow",
                                                                shared_module_id:
                                                                    v.id,
                                                            })
                                                        }
                                                    >
                                                        Follow
                                                    </button>
                                                </div>
                                            ))
                                        }
                                    </Choices>
                                </>
                            )}
                        </aside>
                        <div className="canvas">
                            <small>
                                {width}px · Draft preview ·{" "}
                                {d.settings?.locale_fallback?.enabled
                                    ? "Fallback on"
                                    : "No fallback"}
                            </small>
                            <div style={{ width, margin: "14px auto" }}>
                                {nodes.length ? (
                                    <Page
                                        snapshot={preview}
                                        lang={lang}
                                        selected={selected}
                                        select={select}
                                    />
                                ) : (
                                    <p className="empty">
                                        Add a module from the library to start.
                                    </p>
                                )}
                            </div>
                        </div>
                    </>
                )}
                <aside className="inspector">
                    <fieldset disabled={!ctx.edit}>
                        <h3>{label(n?.type_key || n?.kind || kind)}</h3>
                        <TranslationReview document={d} locate={locate} />
                        {n && (!single || target?.parent) && (
                            <>
                                {target?.parent &&
                                    !single &&
                                    parentNode(target.parent)?.type_key !==
                                        "tabs" && (
                                        <button onClick={() => relocate("")}>
                                            Move to top level
                                        </button>
                                    )}
                                {destinations.map((t) => (
                                    <button
                                        key={t.n.id}
                                        onClick={() => relocate(t.n.id)}
                                    >
                                        Move to group{" "}
                                        {all
                                            .filter(
                                                (row) => row.n.kind === "group",
                                            )
                                            .indexOf(t) + 1}
                                    </button>
                                ))}
                                <button
                                    title="Duplicate"
                                    onClick={() => {
                                        const dup = copy(n);
                                        modify(target!.parent, (a) => [
                                            ...a,
                                            dup,
                                        ]);
                                        select(dup.id);
                                    }}
                                >
                                    <Copy />
                                </button>
                                <button
                                    title="Remove"
                                    onClick={() => {
                                        modify(target!.parent, (a) =>
                                            a.filter((v) => v !== n),
                                        );
                                        select("");
                                    }}
                                >
                                    <Trash2 />
                                </button>
                            </>
                        )}
                        {(!n || single) && (
                            <>
                                <label>
                                    Name
                                    <input
                                        value={item.name}
                                        onChange={(e) =>
                                            edit({
                                                ...item,
                                                name: e.target.value,
                                            })
                                        }
                                    />
                                </label>
                                {kind === "pages" && (
                                    <label>
                                        Slug
                                        <input
                                            value={item.slug || ""}
                                            onChange={(e) =>
                                                edit({
                                                    ...item,
                                                    slug: e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                )}
                            </>
                        )}
                        {n ? (
                            <>
                                {m && (
                                    <>
                                        <Select
                                            title="Variant"
                                            value={n.variant}
                                            items={m.variants.map(
                                                (v: Data) => ({
                                                    id: v.key,
                                                    name: v.label,
                                                }),
                                            )}
                                            onChange={(variant: string) =>
                                                variant &&
                                                replace({
                                                    ...n,
                                                    variant,
                                                    content: {
                                                        ...n.content,
                                                        ...(variant ===
                                                        "single_open"
                                                            ? {
                                                                  initially_open_ids:
                                                                      (
                                                                          n
                                                                              .content
                                                                              .initially_open_ids ||
                                                                          []
                                                                      ).slice(
                                                                          0,
                                                                          1,
                                                                      ),
                                                              }
                                                            : {}),
                                                        ...(variant === "qr"
                                                            ? { show_qr: true }
                                                            : {}),
                                                        ...(variant ===
                                                        "dismissible"
                                                            ? {
                                                                  dismissible: true,
                                                              }
                                                            : {}),
                                                    },
                                                })
                                            }
                                        />
                                        {design && <fieldset className="module-design-settings">
                                            <legend>{design.label} · Design settings</legend>
                                            <Fields fields={m.fields.filter((field: Data) => presentationFields.includes(field.key))}
                                                v={n.content} ctx={fx} set={(content: Data) => replace({
                                                    ...n, content,
                                                    ...(content.design_preset && content.design_preset !== "standard" && content.design_preset !== n.content.design_preset
                                                        ? { variant: design.variant } : {}),
                                                })} />
                                        </fieldset>}
                                        <Fields
                                            fields={m.fields.filter((field: Data) => !design || !presentationFields.includes(field.key))}
                                            v={n.content}
                                            set={(content: Data) =>
                                                replace({ ...n, content })
                                            }
                                            ctx={fx}
                                        />
                                        {n.kind === "module" && (
                                            <details>
                                                <summary>
                                                    Module actions
                                                </summary>
                                                <Destinations
                                                    inline
                                                    actions={n.actions ?? []}
                                                    ctx={fx}
                                                    set={(actions: Data[]) =>
                                                        replace({
                                                            ...n,
                                                            actions,
                                                        })
                                                    }
                                                />
                                            </details>
                                        )}
                                        <Style
                                            v={n}
                                            set={replace}
                                            ctx={{ ...fx, node: true }}
                                        />
                                        <details>
                                            <summary>Accessibility</summary>
                                            <Fields
                                                fields={[
                                                    {
                                                        key: "label",
                                                        type: "localized_string",
                                                    },
                                                    {
                                                        key: "description",
                                                        type: "localized_string",
                                                    },
                                                    {
                                                        key: "heading_level",
                                                        type: "integer",
                                                    },
                                                ]}
                                                v={n.accessibility || {}}
                                                set={(accessibility: Data) =>
                                                    replace({
                                                        ...n,
                                                        accessibility,
                                                    })
                                                }
                                                ctx={fx}
                                            />
                                        </details>
                                        {n.data_source && (
                                            <details>
                                                <summary>
                                                    Data freshness
                                                </summary>
                                                <Fields
                                                    fields={[
                                                        {
                                                            key: "max_stale_seconds",
                                                            type: "integer",
                                                        },
                                                        {
                                                            key: "failure_mode",
                                                            type: "enum",
                                                            limits: {
                                                                values: [
                                                                    "hide",
                                                                    "message",
                                                                    "stale_labelled",
                                                                ],
                                                            },
                                                        },
                                                    ]}
                                                    v={n.data_source}
                                                    set={(data_source: Data) =>
                                                        replace({
                                                            ...n,
                                                            data_source,
                                                        })
                                                    }
                                                    ctx={fx}
                                                />
                                            </details>
                                        )}
                                        <details>
                                            <summary>Visibility</summary>
                                            {Object.entries({
                                                locales: ["en", "am"],
                                                devices: [
                                                    "mobile",
                                                    "tablet",
                                                    "desktop",
                                                ],
                                            }).map(([key, choices]) => (
                                                <fieldset key={key}>
                                                    <legend>
                                                        {label(key)}
                                                    </legend>
                                                    {choices.map((value) => {
                                                        const list =
                                                            n.visibility?.[
                                                                key
                                                            ] ?? choices;
                                                        return (
                                                            <label key={value}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={list.includes(
                                                                        value,
                                                                    )}
                                                                    disabled={
                                                                        list.includes(
                                                                            value,
                                                                        ) &&
                                                                        list.length ===
                                                                            1
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        replace(
                                                                            {
                                                                                ...n,
                                                                                visibility:
                                                                                    {
                                                                                        ...n.visibility,
                                                                                        [key]: e
                                                                                            .target
                                                                                            .checked
                                                                                            ? [
                                                                                                  ...list,
                                                                                                  value,
                                                                                              ]
                                                                                            : list.filter(
                                                                                                  (
                                                                                                      x: string,
                                                                                                  ) =>
                                                                                                      x !==
                                                                                                      value,
                                                                                              ),
                                                                                    },
                                                                            },
                                                                        )
                                                                    }
                                                                />
                                                                {label(value)}
                                                            </label>
                                                        );
                                                    })}
                                                </fieldset>
                                            ))}
                                            <Fields
                                                fields={[
                                                    {
                                                        key: "enabled",
                                                        type: "boolean",
                                                        default: true,
                                                    },
                                                    {
                                                        key: "expiry_behavior",
                                                        type: "enum",
                                                        limits: {
                                                            values: [
                                                                "hide",
                                                                "message",
                                                            ],
                                                        },
                                                    },
                                                    {
                                                        key: "starts_at",
                                                        type: "timestamp",
                                                    },
                                                    {
                                                        key: "ends_at",
                                                        type: "timestamp",
                                                    },
                                                ]}
                                                v={n.visibility || {}}
                                                set={(visibility: Data) =>
                                                    replace({
                                                        ...n,
                                                        visibility,
                                                    })
                                                }
                                                ctx={fx}
                                            />
                                        </details>
                                    </>
                                )}
                                {n.kind === "shared_module" && (
                                    <>
                                        <Select
                                            title="Binding"
                                            items={
                                                published || n.mode === "pinned"
                                                    ? ["follow", "pinned"]
                                                    : ["follow"]
                                            }
                                            value={n.mode}
                                            onChange={(mode: string) =>
                                                replace({
                                                    ...n,
                                                    mode,
                                                    revision_id:
                                                        mode === "pinned"
                                                            ? published
                                                            : undefined,
                                                })
                                            }
                                        />
                                        <small>
                                            {n.mode === "pinned"
                                                ? "Pinned to " +
                                                  n.revision_id +
                                                  ". "
                                                : published
                                                  ? "Pin freezes the published revision. "
                                                  : "Publish the module before pinning. "}
                                            Canvas shows draft content. Check
                                            private preview for published
                                            dependencies.
                                        </small>
                                    </>
                                )}
                                {n.layout && (
                                    <Fields
                                        fields={[
                                            "height",
                                            "gap",
                                            "columns",
                                            "padding",
                                        ].map((key) => ({
                                            key,
                                            type: "integer",
                                        }))}
                                        v={n.layout}
                                        set={(layout: Data) =>
                                            replace({ ...n, layout })
                                        }
                                        ctx={fx}
                                    />
                                )}
                                <Json
                                    value={n}
                                    set={replace}
                                    title="Advanced module fields"
                                />
                            </>
                        ) : (
                            <>
                                {(kind === "datasets" ||
                                    kind === "form-definitions") && (
                                    <Records v={d} set={save} ctx={fx} />
                                )}
                                {d.settings && (
                                    <>
                                        <Fields
                                            fields={[
                                                {
                                                    key: "title",
                                                    type: "localized_string",
                                                },
                                                {
                                                    key: "max_width",
                                                    type: "integer",
                                                },
                                            ]}
                                            v={d.settings}
                                            set={(settings: Data) =>
                                                save({ ...d, settings })
                                            }
                                            ctx={fx}
                                        />
                                        <Languages
                                            document={d}
                                            save={save}
                                            brand={ctx.settings}
                                        />
                                        <Select
                                            title="Default page language"
                                            items={d.locales}
                                            value={d.default_locale}
                                            onChange={(code: string) =>
                                                code &&
                                                save({
                                                    ...d,
                                                    default_locale: code,
                                                    settings: {
                                                        ...d.settings,
                                                        locale_fallback: {
                                                            enabled:
                                                                d.settings
                                                                    .locale_fallback
                                                                    ?.enabled ??
                                                                false,
                                                            fallback_locale:
                                                                code,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={
                                                    !!d.settings.locale_fallback
                                                        ?.enabled
                                                }
                                                onChange={(e) =>
                                                    save({
                                                        ...d,
                                                        settings: {
                                                            ...d.settings,
                                                            locale_fallback: {
                                                                enabled:
                                                                    e.target
                                                                        .checked,
                                                                fallback_locale:
                                                                    d.default_locale,
                                                            },
                                                        },
                                                    })
                                                }
                                            />
                                            Allow fallback to default language
                                        </label>
                                        <Style
                                            v={{
                                                style: d.settings
                                                    .theme_overrides,
                                            }}
                                            ctx={fx}
                                            set={(v: Data) =>
                                                save({
                                                    ...d,
                                                    settings: {
                                                        ...d.settings,
                                                        theme_overrides:
                                                            v.style,
                                                    },
                                                })
                                            }
                                        />
                                        {kind !== "footers" && (
                                            <>
                                                <Select
                                                    title="Footer"
                                                    value={d.footer.mode}
                                                    items={[
                                                        "brand_default",
                                                        "selected",
                                                        "none",
                                                    ]}
                                                    onChange={(mode: string) =>
                                                        mode &&
                                                        save({
                                                            ...d,
                                                            footer: { mode },
                                                        })
                                                    }
                                                />
                                                {d.footer.mode ===
                                                    "selected" && (
                                                    <>
                                                        {footers.controls}
                                                        <Select
                                                            title="Selected footer"
                                                            items={ctx.footers}
                                                            value={
                                                                d.footer
                                                                    .footer_id
                                                            }
                                                            onChange={(
                                                                footer_id: string,
                                                            ) =>
                                                                save({
                                                                    ...d,
                                                                    footer: {
                                                                        mode: "selected",
                                                                        footer_id,
                                                                    },
                                                                })
                                                            }
                                                        />
                                                    </>
                                                )}
                                            </>
                                        )}
                                    </>
                                )}
                                {kind === "settings" && (
                                    <>
                                        <Languages document={d} save={save} />
                                        <Select
                                            title="Default locale"
                                            value={d.default_locale}
                                            items={d.locales}
                                            onChange={(
                                                default_locale: string,
                                            ) =>
                                                default_locale &&
                                                save({ ...d, default_locale })
                                            }
                                        />
                                        <Page
                                            lang={lang}
                                            snapshot={{
                                                settings: d,
                                                document: {
                                                    nodes: [
                                                        {
                                                            ...node("hero"),
                                                            content: {
                                                                headline: {
                                                                    en: "Theme preview",
                                                                    am: "የገጽ ቅድመ እይታ",
                                                                },
                                                                buttons: [],
                                                            },
                                                        },
                                                    ],
                                                },
                                            }}
                                        />
                                        {footers.controls}
                                        <Select
                                            title="Brand default footer"
                                            value={d.default_footer_id}
                                            items={ctx.footers}
                                            onChange={(id: string) =>
                                                save({
                                                    ...d,
                                                    default_footer_id:
                                                        id || null,
                                                })
                                            }
                                        />
                                        <Fields
                                            fields={Object.keys(
                                                d.theme.colors,
                                            ).map((key) => ({
                                                key,
                                                type: "color",
                                                required: true,
                                            }))}
                                            v={d.theme.colors}
                                            ctx={fx}
                                            set={(colors: Data) =>
                                                save({
                                                    ...d,
                                                    theme: {
                                                        ...d.theme,
                                                        colors,
                                                    },
                                                })
                                            }
                                        />
                                    </>
                                )}
                                {kind === "destinations" && (
                                    <Destinations
                                        actions={d.actions}
                                        ctx={fx}
                                        set={(actions: Data[]) =>
                                            save({ actions })
                                        }
                                    />
                                )}
                                <Json value={d} set={save} />
                            </>
                        )}
                    </fieldset>
                </aside>
            </div>
        </div>
    );
}

