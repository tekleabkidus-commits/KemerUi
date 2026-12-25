import catalog from "../../contracts/module_catalogue.json";
import { seedNode, designGroup } from "./starter-content";
export type Data = Record<string, any>;
export const modules: Data[] = catalog.modules;
export const uid = () => crypto.randomUUID();
const plainLabel = (s: string) =>
    s.replace(/[_-]/g, " ").replace(/^./, (x) => x.toUpperCase());
/** Editorial family names use the requested original-module collection prefix. */
export function moduleName(value: string | Data): string {
    const family = typeof value === "string"
        ? modules.find((m) => m.type_key === value || m.id === value)
        : value;
    if (!family) return plainLabel(String(value));
    return "1. " + String(family.name || family.type_key).replace(/^1[.·]\s*/, "");
}
export const label = (s: string) =>
    modules.some((m) => m.type_key === s) ? moduleName(s) : plainLabel(s);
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
export function blank(kind: string, name: string, type: string, locale = "en") {
    if (kind === "modules") return node(type);
    if (kind === "datasets") return { kind: type, records: [] };
    if (kind === "form-definitions")
        return {
            schema_version: "1.0",
            fields: [],
            retention_days: 30,
            success_message: { en: "Thank you" },
            privacy_action_id: "privacy",
            consent: {
                mode: "required_checkbox",
                label: { en: "I agree to the privacy policy" },
            },
        };
    return {
        schema_version: "1.0",
        default_locale: locale,
        locales: [locale],
        settings: {
            title: { [locale]: name },
            locale_fallback: { enabled: false, fallback_locale: locale },
        },
        footer: { mode: kind === "pages" ? "brand_default" : "none" },
        nodes:
            type === "home"
                ? [
                      "icon_navigation",
                      "social_strip",
                      "hero",
                      "payment_actions",
                      "step_guide",
                      "promotion_collection",
                      "game_showcase",
                  ].map((k) => {
                      const v = node(k);
                      if (k === "promotion_collection")
                          v.variant = "cards_carousel";
                      return v;
                  })
                : [],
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
    const r = await fetch(
        "/api/v1/" +
            (path.startsWith("brands") ||
            (path === "session" && method === "GET")
                ? "studio/"
                : "") +
            path,
        {
            method,
            headers: {
                Accept: "application/json",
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
            { status: r.status },
        );
    return data;
}

