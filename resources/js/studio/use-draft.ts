import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Data } from "../model";
import { useStudio } from "./context";

type Phase = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

/** Text being typed on the page or in a field is committed when it loses focus. */
function commitTyping() {
    const active = document.activeElement as HTMLElement | null;
    if (active?.isContentEditable || active?.matches("textarea,input")) active.blur();
}

/**
 * One editable draft: saving, undo, lost connections and edits by someone else.
 * Nothing here knows what the document contains.
 */
export function useDraft(initial: Data) {
    const { base, can, workspace, session } = useStudio();
    const { kind, id } = initial;
    const editable = ["settings", "destinations"].includes(kind) ? can.manage : can.edit;
    const autosave = workspace.preferences?.autosave !== false;
    const path = base + kind + "/" + id;

    const [item, show] = useState<Data>(initial);
    const [phase, setPhase] = useState<Phase>("saved");
    const [error, setError] = useState("");
    const [conflict, setConflict] = useState<Data | null>(null);
    const [leaving, setLeaving] = useState<{ retry?: () => void } | null>(null);

    const latest = useRef(initial);
    const clean = useRef(initial);
    const server = useRef<Data>({ etag: initial.etag, version: initial.version });
    const running = useRef<Promise<boolean> | null>(null);
    const past = useRef<Data[]>([]);
    const future = useRef<Data[]>([]);
    const typing = useRef<{ field: Element | null; at: number }>({ field: null, at: 0 });

    // A tab keeps a private copy of edits it could not save.
    const slot = ["kemer:draft", session.user.id, base + kind + "/" + id].join(":");
    const [recovery, setRecovery] = useState<Data | null>(() => {
        try {
            const kept = editable && JSON.parse(sessionStorage.getItem(slot) || "null");
            return kept?.item?.id === id && kept.item.kind === kind ? kept : null;
        } catch {
            return null;
        }
    });
    const forget = useCallback(() => {
        setRecovery(null);
        try {
            sessionStorage.removeItem(slot);
        } catch {
            // Private windows can refuse storage.
        }
    }, [slot]);
    const keep = useCallback(() => {
        try {
            sessionStorage.setItem(
                slot,
                JSON.stringify({ item: latest.current, etag: server.current.etag }),
            );
            return true;
        } catch {
            return false;
        }
    }, [slot]);

    const update = useCallback((next: Data) => {
        latest.current = next;
        show(next);
        setPhase((old) => (old === "conflict" || old === "saving" ? old : "dirty"));
    }, []);
    const edit = useCallback(
        (next: Data) => {
            if (!editable) return;
            // Letters typed in one go are undone in one go, and so is one pull of a handle.
            const field =
                document.querySelector("[data-pulling]") ||
                (document.activeElement?.matches(
                    "input:not([type=checkbox]),textarea,[contenteditable=true]",
                )
                    ? document.activeElement
                    : null);
            const now = Date.now();
            const same = field && field === typing.current.field && now - typing.current.at < 900;
            typing.current = { field, at: now };
            if (!same) {
                past.current.push(latest.current);
                if (past.current.length > 100) past.current.shift();
            }
            future.current = [];
            update(next);
        },
        [editable, update],
    );
    const step = useCallback(
        (from: React.RefObject<Data[]>, to: React.RefObject<Data[]>) => {
            const next = from.current.pop();
            if (!next || !editable) return;
            to.current.push(latest.current);
            typing.current = { field: null, at: 0 };
            update(next);
        },
        [editable, update],
    );

    const save = useCallback(async (): Promise<boolean> => {
        if (running.current) await running.current;
        if (latest.current === clean.current) return true;
        if (!navigator.onLine) {
            setPhase("offline");
            keep();
            return false;
        }
        const work = (async () => {
            while (latest.current !== clean.current) {
                const sent = latest.current;
                setPhase("saving");
                try {
                    const result = await api(
                        path + "/draft",
                        "PUT",
                        { name: sent.name, slug: sent.slug, document: sent.document },
                        server.current.etag,
                    );
                    server.current = { etag: result.etag, version: result.version };
                    clean.current = sent;
                } catch (reason) {
                    keep();
                    setError((reason as Error).message);
                    if ((reason as Data).status === 412) {
                        setConflict(await api(path + "/draft").catch(() => null));
                        setPhase("conflict");
                    } else setPhase(navigator.onLine ? "error" : "offline");
                    return false;
                }
            }
            setError("");
            setPhase("saved");
            forget();
            return true;
        })();
        running.current = work;
        try {
            return await work;
        } finally {
            running.current = null;
        }
    }, [path, keep, forget]);

    /** Save everything now. Returns the saved item, or null when saving failed. */
    const flush = useCallback(async (): Promise<Data | null> => {
        commitTyping();
        return (await save()) ? { ...latest.current, ...server.current } : null;
    }, [save]);

    useEffect(() => {
        if (phase !== "dirty" || !autosave) return;
        const timer = setTimeout(save, 1200);
        return () => clearTimeout(timer);
    }, [item, phase, autosave, save]);
    useEffect(() => {
        const online = () => void save();
        window.addEventListener("online", online);
        return () => window.removeEventListener("online", online);
    }, [save]);
    useEffect(() => {
        const unload = (event: BeforeUnloadEvent) => {
            if (latest.current !== clean.current) event.preventDefault();
        };
        const leave = (event: Event) => {
            commitTyping();
            if (latest.current === clean.current) return;
            event.preventDefault();
            const retry = (event as CustomEvent).detail?.retry;
            if (!autosave) return setLeaving({ retry });
            void save().then((ok) => (ok ? retry?.() : setLeaving({ retry })));
        };
        window.addEventListener("beforeunload", unload);
        window.addEventListener("studio:before-navigate", leave);
        return () => {
            window.removeEventListener("beforeunload", unload);
            window.removeEventListener("studio:before-navigate", leave);
        };
    }, [save, autosave]);

    /** Continue from a version that is already on the server. */
    const adopt = useCallback(
        (next: Data) => {
            past.current = [];
            future.current = [];
            server.current = { etag: next.etag, version: next.version };
            clean.current = latest.current = next;
            show(next);
            setConflict(null);
            setError("");
            setPhase("saved");
            forget();
        },
        [forget],
    );

    return {
        item,
        kind,
        id,
        path,
        editable,
        autosave,
        phase,
        /** The saved version, or -1 while there are edits that are not saved. */
        version: phase === "saved" ? (server.current.version as number) : -1,
        error,
        edit,
        setDocument: (document: Data) => edit({ ...latest.current, document }),
        undo: () => step(past, future),
        redo: () => step(future, past),
        canUndo: past.current.length > 0,
        canRedo: future.current.length > 0,
        save,
        flush,
        adopt,
        conflict,
        /** Save these edits over the version someone else saved. */
        overwrite: () => {
            if (conflict) server.current = { etag: conflict.etag, version: conflict.version };
            setConflict(null);
            return save();
        },
        recovery,
        forget,
        bringBack: () => {
            if (!recovery) return;
            server.current.etag = recovery.etag;
            setRecovery(null);
            edit(recovery.item);
        },
        leaving,
        stay: () => setLeaving(null),
        /** Leave now. The edits stay in this tab when it can store them. */
        leave: (keepCopy: boolean) => {
            if (keepCopy) keep();
            else forget();
            clean.current = latest.current;
            const retry = leaving?.retry;
            setLeaving(null);
            retry?.();
        },
    };
}
export type Draft = ReturnType<typeof useDraft>;
