import { editorialModules, moduleDisplayName } from "./module-labels";
import { seedNode, designGroup } from "./starter-content";
import { accountHeaders, accountUrl } from "./account-context";
import { UNLINKED } from "./unlinked";
export type Data = Record<string, any>;
export const modules: Data[] = editorialModules;
export { UNLINKED };
export const uid = (): string => crypto.randomUUID();
const names: Record<string, string> = {
    dataset_id: "Table",
    form_definition_id: "Form",
    video_asset: "Video",
    public_alias: "Name",
    line: "Line under the name",
    how_label: "Words on the video button",
    how_action: "Link of the video",
    rank: "Place",
    score: "Points",
    observed_at: "Correct on",
    textarea: "Long text",
    select: "Choose one from a list",
    checkbox: "Tick box",
};
const plainLabel = (s: string) =>
    names[s] || s.replace(/[_-]/g, " ").replace(/^./, (x) => x.toUpperCase());
export const label = (s: string) =>
    modules.some((m) => m.type_key === s) ? moduleDisplayName(s) : plainLabel(s);
export function defaults(fields: Data[]) {
    const v: Data = {};
    for (const f of fields) {
        if (f.key === "id" || f.key === "key") v[f.key] = uid();
        else if (f.default != null) v[f.key] = structuredClone(f.default);
    }
    return v;
}
export function node(key: string, variant?: string, design?: string, animation?: string): Data {
    const m = modules.find((i) => i.type_key === key);
    if (!m)
        return {
            id: uid(),
            kind: key,
            layout: {},
            ...(["divider", "spacer"].includes(key) ? {} : { children: [] }),
        };
    const result = seedNode({
        id: uid(),
        kind: "module",
        schema_version: "1.0",
        renderer_version: "kemer-1",
        type_key: key,
        variant: variant || m.default_variant,
        content: defaults(m.fields),
        ...([
            "leaderboard",
            "results_feed",
            "statistics",
            "agent_directory",
        ].includes(key)
            ? { data_source: { mode: "manual" } }
            : {}),
        ...(key === "tabs" ? { children: [] } : {}),
    });
    if (design && designGroup(key)?.designs.length) result.content.design_preset = design;
    if (animation) result.content.animation_style = animation;
    return result;
}
export function copy(doc: Data) {
    const map = new Map<string, string>();
    function collect(o: any) {
        if (!o || typeof o !== "object") return;
        if (o.id && o.kind) map.set(o.id, uid());
        Object.values(o).forEach(collect);
    }
    collect(doc);
    return JSON.parse(JSON.stringify(doc, (_, v) => map.get(v) ?? v));
}
/** The first draft of anything the Studio can create. */
export function blank(kind: string, name = "", type = ""): Data {
    if (kind === "modules") return node(type);
    if (kind === "datasets") return { kind: type, records: [] };
    if (kind === "form-definitions")
        return {
            schema_version: "1.0",
            fields: [],
            retention_days: 30,
            success_message: { en: "Thank you" },
            privacy_action_id: UNLINKED,
            consent: {
                mode: "required_checkbox",
                label: { en: "I agree to the privacy policy" },
            },
        };
    return {
        schema_version: "1.0",
        default_locale: "en",
        locales: ["en"],
        settings: {
            title: { en: name },
            locale_fallback: { enabled: false, fallback_locale: "en" },
        },
        footer: { mode: kind === "pages" ? "brand_default" : "none" },
        nodes: [],
    };
}
export async function api(
    path: string,
    method = "GET",
    body?: any,
    etag?: string,
    key = uid(),
): Promise<any> {
    const file = body instanceof FormData;
    // A leading slash asks the management API, everything else the Studio API.
    const studio = path.startsWith("brands") || (path === "session" && method === "GET");
    const r = await fetch(
        accountUrl("/api/v1/" + (studio ? "studio/" : "") + path.replace(/^\//, "")),
        {
            method,
            headers: {
                Accept: "application/json",
                ...accountHeaders(),
                "X-CSRF-TOKEN": document.querySelector<HTMLMetaElement>(
                    "meta[name=csrf-token]",
                )!.content,
                "Idempotency-Key": key,
                ...(!file ? { "Content-Type": "application/json" } : {}),
                ...(etag ? { "If-Match": etag } : {}),
            },
            body: file ? body : JSON.stringify(body),
        },
    );
    const data = await r.json().catch(() => null);
    if (!r.ok)
        throw Object.assign(
            Error(
                r.status === 419
                    ? "Session expired. Reload to sign in."
                    : data?.message || "Request failed (" + r.status + ")",
            ),
            { status: r.status, needs: data?.needs, problem: data?.problem },
        );
    return data;
}

