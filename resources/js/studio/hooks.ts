import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Data } from "../model";

/** Load data and keep showing the last answer while a newer one is on its way. */
export function useQuery(path: string | null, every = 0) {
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(!!path);
    const [turn, setTurn] = useState(0);
    const shown = useRef<string | null>(null);
    const topic = path?.split("?")[0] ?? null;
    useEffect(() => {
        if (shown.current !== topic) setData(null);
        shown.current = topic;
        setError("");
        if (!path) return setLoading(false);
        let active = true;
        setLoading(true);
        api(path)
            .then(
                (value) => active && setData(value),
                (reason) => active && setError(reason.message || String(reason)),
            )
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [path, turn]);
    const reload = useCallback(() => setTurn((value) => value + 1), []);
    useEffect(() => {
        if (!every || !path) return;
        const timer = setInterval(() => !document.hidden && reload(), every);
        return () => clearInterval(timer);
    }, [every, path, reload]);
    return { data, error, loading, reload, setData };
}

/** Run one request at a time and keep its error next to the button that caused it. */
export function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const running = useRef(false);
    async function run(action: () => Promise<unknown>): Promise<boolean> {
        if (running.current) return false;
        running.current = true;
        setBusy(true);
        setError("");
        try {
            await action();
            return true;
        } catch (reason) {
            setError((reason as Error).message || String(reason));
            return false;
        } finally {
            running.current = false;
            setBusy(false);
        }
    }
    return { busy, error, run, setError };
}

export function useSettled<T>(value: T, wait = 250): T {
    const [settled, settle] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => settle(value), wait);
        return () => clearTimeout(timer);
    }, [value, wait]);
    return settled;
}

/** Search text, page and order of one list. A new search always starts at page one. */
export function useWindow(sort = "recent") {
    const [state, setState] = useState({ search: "", sort, page: 1 });
    const search = useSettled(state.search);
    return {
        ...state,
        query: new URLSearchParams({
            page: String(state.page),
            search,
            sort: state.sort,
        }).toString(),
        find: (value: string) => setState((old) => ({ ...old, search: value, page: 1 })),
        order: (value: string) => setState((old) => ({ ...old, sort: value, page: 1 })),
        turn: (page: number) => setState((old) => ({ ...old, page })),
    };
}

/**
 * Ask every open editor before leaving. An editor that still has work to save
 * cancels the event, saves, and then calls retry.
 */
export function mayLeave(retry?: () => void): boolean {
    return window.dispatchEvent(
        new CustomEvent("studio:before-navigate", { cancelable: true, detail: { retry } }),
    );
}
