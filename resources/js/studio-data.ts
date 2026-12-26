import { useEffect, useState } from "react";
import { api, uid, type Data } from "./model";
import { accountHeaders, accountUrl } from "./account-context";

export async function management(
    path: string,
    method = "GET",
    body?: unknown,
    etag?: string,
) {
    const response = await fetch(accountUrl("/api/v1/" + path), {
        method,
        headers: {
            Accept: "application/json",
            ...accountHeaders(),
            "Content-Type": "application/json",
            "X-CSRF-TOKEN":
                document.querySelector<HTMLMetaElement>("meta[name=csrf-token]")
                    ?.content || "",
            "Idempotency-Key": uid(),
            ...(etag ? { "If-Match": etag } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
        throw Object.assign(
            new Error(
                data?.message ||
                    (response.status === 419
                        ? "Session expired. Reload to sign in."
                        : "Request failed (" + response.status + ")"),
            ),
            { status: response.status },
        );
    return data;
}

export function useStudioQuery(
    path: string | null,
    generation = 0,
    managementApi = false,
) {
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let active = true;
        setData(null);
        setError("");
        setLoading(true);
        if (!path) {
            setLoading(false);
            return;
        }
        (managementApi ? management(path) : api(path))
            .then(
                (value) => {
                    if (active) setData(value);
                },
                (reason) => {
                    if (active) setError(reason.message || String(reason));
                },
            )
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [path, generation, managementApi]);
    return { data, error, loading, setData };
}

export function useStudioMutation() {
    const [busy, setBusy] = useState(false),
        [message, setMessage] = useState(""),
        [error, setError] = useState("");
    async function run(action: () => Promise<unknown>, success = "Saved") {
        if (busy) return false;
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await action();
            setMessage(success);
            return true;
        } catch (e) {
            setError((e as Error).message);
            return false;
        } finally {
            setBusy(false);
        }
    }
    return { busy, message, error, run, setError, setMessage };
}

export function useDirtyGuard(dirty: boolean) {
    useEffect(() => {
        if (!dirty) return;
        const unload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
        };
        const navigate = (event: Event) => {
            if (!window.confirm("You have unsaved changes. Leave this screen?"))
                event.preventDefault();
        };
        window.addEventListener("beforeunload", unload);
        window.addEventListener("studio:before-navigate", navigate);
        return () => {
            window.removeEventListener("beforeunload", unload);
            window.removeEventListener("studio:before-navigate", navigate);
        };
    }, [dirty]);
}

export function useStudioSearch(value: string) {
    const [term, setTerm] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setTerm(value), 200);
        return () => clearTimeout(timer);
    }, [value]);
    return term;
}

export function studioDate(value?: string, timezone = "Africa/Addis_Ababa") {
    if (!value) return "—";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return value;
    try {
        return new Intl.DateTimeFormat("en", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: timezone,
        }).format(date);
    } catch {
        return date.toISOString();
    }
}

export function localizedFields(
    value: unknown,
    path: string[] = [],
    result: { path: string[]; value: Data }[] = [],
) {
    if (!value || typeof value !== "object") return result;
    const record = value as Data;
    const keys = Object.keys(record);
    if (
        keys.length &&
        keys.every((key) => ["en", "am"].includes(key)) &&
        keys.some((key) => typeof record[key] === "string")
    ) {
        result.push({ path, value: record });
        return result;
    }
    for (const [key, child] of Object.entries(record))
        localizedFields(child, [...path, key], result);
    return result;
}

export function setLocalizedField(
    document: Data,
    path: string[],
    locale: string,
    value: string,
) {
    const result = structuredClone(document);
    let target = result;
    for (const part of path) target = target[part];
    target[locale] = value;
    return result;
}

export function csvCell(value: unknown) {
    let text = String(value ?? "");
    if (/^[\t\r\n]/.test(text) || /^\s*[=+@\-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}
