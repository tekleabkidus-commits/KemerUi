import { accountUrl } from "./account-context";
import { useEffect, useRef, useState } from "react";
import { Page } from "./render";
import { label, modules, type Data } from "./model";
import { applyBanner, bannerOption, bannerOptions } from "./banner-options";

export type InspectorTab = "content" | "design" | "motion" | "image" | "more";
export const inspectorTabs: [InspectorTab, string][] = [
    ["content", "Content"],
    ["design", "Design"],
    ["motion", "Motion"],
    ["image", "Image"],
    ["more", "More"],
];
const motionKeys =
    /^(animation_style|autoplay|interval_ms|transition|transition_ms|duration_ms|pause_on_hover|pause_on_focus|animate|speed|show_dots)$/;
const imageKeys =
    /^(sample_artwork|artwork_preset|image_ratio|overlay_opacity)$/;
export function fieldTab(field: Data): InspectorTab {
    if (["design_preset", "image_treatment", "banner_mode"].includes(field.key))
        return "design";
    if (motionKeys.test(field.key)) return "motion";
    if (
        imageKeys.test(field.key) ||
        ["media_ref", "icon_ref", "locale_asset_map"].includes(field.type)
    )
        return "image";
    if (
        [
            "localized_string",
            "localized_string_array",
            "rich_text_doc",
            "action_ref",
        ].includes(field.type)
    )
        return "content";
    return "more";
}

// Remember the selected item for Content and Image while editing a whole
// navigation row or combined banner in Design and Motion.
export function inspectorScope(
    family: Data,
    tab: InspectorTab,
    collection: string,
    card?: Data,
    banner = false,
) {
    const moduleOnly =
        (family.type_key === "icon_navigation" || banner) &&
        (tab === "design" || tab === "motion");
    const fields = family.fields.filter((field: Data) => {
        if (field.key === "banner_mode") return true;
        if (!banner && field.key.startsWith("banner_")) return false;
        return moduleOnly
            ? field.key !== collection
            : !card || field.key === collection;
    });
    // Put the combined option and module controls ahead of legacy item overrides.
    if (bannerOptions(family.type_key).length && ["design", "motion"].includes(tab))
        fields.sort((a: Data, b: Data) => Number(a.key === collection) - Number(b.key === collection));
    return {
        moduleOnly,
        chosenCard: moduleOnly ? undefined : card,
        activeFields: tabFields(fields, tab),
    };
}

/** Changing layout or starting auto slide is one undoable module update. */
export function navigationLayout(
    variant: string,
    content: Data,
    control: "layout" | "motion" = "layout",
) {
    if (control === "motion" && content.autoplay) variant = "rail";
    return {
        variant,
        content: variant !== "rail" && content.autoplay
            ? { ...content, autoplay: false }
            : content,
    };
}

export function BannerMode({
    enabled,
    set,
}: {
    enabled: boolean;
    set: (enabled: boolean) => void;
}) {
    return (
        <label className="studio-banner-mode" data-field="banner_mode">
            <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => set(event.target.checked)}
            />
            Combined banner
        </label>
    );
}

/** Only an explicit design choice or mode change may convert a saved module. */
export function withBannerSelection(n: Data, content: Data) {
    const next = { ...n, content };
    const options = bannerOptions(n.type_key);
    if (!options.length) return next;
    const chosen = bannerOption(n.type_key, content.design_preset);
    if (content.banner_mode && !n.content.banner_mode)
        return applyBanner(next, chosen?.design ?? options[0].design);
    if (content.design_preset !== n.content.design_preset) {
        if (chosen) return applyBanner(next, chosen.design);
        if (content.banner_mode)
            return { ...n, content: { ...content, banner_mode: false } };
    }
    return next;
}

export function designChoice(type: string, option: Data, motion = false) {
    const banner = motion
        ? bannerOptions(type).find((b) => b.motion === option.key)
        : bannerOption(type, option.key);
    if (banner)
        return motion
            ? banner.code + " · " + banner.description
            : banner.code + " · " + banner.name;
    return option.label + (option.preview ? " · " + option.preview : "");
}

/** A background belongs to the module even when the inspector is on one card. */
export function withModuleBackground(module: Data, color?: string) {
    const style = { ...module.style };
    if (color) style.background_color = color;
    else delete style.background_color;
    return { ...module, style };
}

export function ModuleBackground({
    color,
    set,
}: {
    color?: string;
    set: (color?: string) => void;
}) {
    const [lastSolid, remember] = useState("#142a3e");
    const solid = typeof color === "string" && color.startsWith("#");
    const change = (value?: string) => {
        if (solid) remember(color.slice(0, 7));
        set(value || undefined);
    };
    return (
        <div className="studio-module-background" data-field="style.background_color">
            <label>
                Background
                <select
                    value={solid ? "solid" : color || ""}
                    onChange={(e) =>
                        change(e.target.value === "solid" ? lastSolid : e.target.value)
                    }
                >
                    <option value="">Theme default</option>
                    <option value="transparent">Transparent</option>
                    <option value="solid">Solid color</option>
                </select>
            </label>
            {solid && (
                <label>
                    Background color
                    <input
                        type="color"
                        value={color.slice(0, 7)}
                        onChange={(e) => change(e.target.value)}
                    />
                </label>
            )}
            {color && (
                <button type="button" className="reset" onClick={() => change()}>
                    Reset background
                </button>
            )}
        </div>
    );
}

/** A field appears in exactly one tab; arrays retain their original field paths. */
export function tabFields(fields: Data[], tab: InspectorTab): Data[] {
    return fields.flatMap((field) => {
        if (field.type === "array" && field.item_fields) {
            const item_fields = tabFields(field.item_fields, tab);
            return item_fields.length
                ? [
                      {
                          ...field,
                          item_fields,
                          studio_item_fields: field.item_fields,
                      },
                  ]
                : [];
        }
        return fieldTab(field) === tab ? [field] : [];
    });
}

export interface InlineField {
    path: (string | number)[];
    value: string;
    title: string;
    cardId?: string;
    maxLength?: number;
    rich?: boolean;
}
export function editableFields(node: Data, lang: string): InlineField[] {
    const found: InlineField[] = [];
    const family = modules.find((m) => m.type_key === node.type_key);
    function rich(
        value: Data,
        path: (string | number)[],
        title: string,
        cardId?: string,
    ) {
        if (
            value?.type === "text" &&
            typeof value.text === "string" &&
            value.text
        )
            found.push({
                path: [...path, "text"],
                value: value.text,
                title,
                cardId,
                rich: true,
            });
        (value?.children || []).forEach((child: Data, index: number) =>
            rich(child, [...path, "children", index], title, cardId),
        );
    }
    function walk(
        fields: Data[],
        value: Data,
        path: (string | number)[],
        cardId?: string,
    ) {
        for (const field of fields) {
            const item = value?.[field.key],
                next = [...path, field.key];
            if (
                field.type === "localized_string" &&
                typeof item?.[lang] === "string" &&
                item[lang]
            )
                found.push({
                    path: [...next, lang],
                    value: item[lang],
                    title: field.label || label(field.key),
                    cardId,
                    maxLength: field.limits?.max_chars,
                });
            else if (field.type === "rich_text_doc")
                rich(
                    item?.[lang],
                    [...next, lang],
                    field.label || label(field.key),
                    cardId,
                );
            else if (
                field.type === "array" &&
                field.item_fields &&
                Array.isArray(item)
            )
                item.forEach((row, index) =>
                    walk(
                        field.item_fields,
                        row,
                        [...next, index],
                        row.id || cardId,
                    ),
                );
            else if (
                field.type === "localized_string_array" &&
                Array.isArray(item)
            )
                item.forEach((row, index) => {
                    if (typeof row?.[lang] === "string" && row[lang])
                        found.push({
                            path: [...next, index, lang],
                            value: row[lang],
                            title: field.label || label(field.key),
                            cardId,
                        });
                });
        }
    }
    if (family) walk(family.fields, node.content, ["content"]);
    return found;
}

/** Immutable path edits preserve other locales, rich marks, links and item identity. */
export function writeInline(
    node: Data,
    field: InlineField,
    value: string,
): Data {
    const trimmed = field.maxLength
        ? Array.from(value).slice(0, field.maxLength).join("")
        : value;
    function replace(source: any, at: number): any {
        if (at === field.path.length) return trimmed;
        const key = field.path[at];
        if (key === "__proto__" || key === "constructor" || key === "prototype")
            throw Error("Invalid content field");
        const next = Array.isArray(source) ? [...source] : { ...source };
        next[key as any] = replace(source?.[key], at + 1);
        return next;
    }
    return replace(node, 0);
}

/** Only the editor attaches inline affordances. The public renderer stays unchanged. */
export function EditableCanvas({
    snapshot,
    nodes,
    lang,
    selected,
    editable,
    inspect,
    commit,
}: Data) {
    const root = useRef<HTMLDivElement>(null);
    const bindings = useRef(
        new Map<
            HTMLElement,
            {
                nodeId: string;
                field: InlineField;
                previous: Record<string, string | null>;
            }
        >(),
    );
    const latest = useRef({ inspect, commit });
    latest.current = { inspect, commit };
    useEffect(() => {
        const host = root.current;
        if (!host) return;
        let frame = 0;
        const clean = () => {
            bindings.current.forEach((binding, el) => {
                for (const [name, value] of Object.entries(binding.previous)) {
                    if (value === null) el.removeAttribute(name);
                    else el.setAttribute(name, value);
                }
                el.removeAttribute("data-studio-inline");
            });
            bindings.current.clear();
        };
        const flatten = (items: Data[]): Data[] =>
            items.flatMap((n) => [n, ...flatten(n.children || [])]);
        function bind() {
            frame = 0;
            if (
                host!.contains(document.activeElement) &&
                (document.activeElement as HTMLElement)?.isContentEditable
            )
                return;
            clean();
            if (!editable) return;
            for (const node of flatten(nodes)) {
                const section = host!.querySelector<HTMLElement>(
                    'section[id="' + CSS.escape(node.id) + '"]',
                );
                if (!section) continue;
                const fields = editableFields(node, lang);
                const bound = new Set<string>();
                // Smallest text elements first: never flatten rich text or an icon-bearing button.
                const elements = [
                    ...section.querySelectorAll<HTMLElement>(
                        "h1,h2,h3,h4,h5,h6,p,small,strong,em,span,a,button,label,figcaption,td,th,address",
                    ),
                ].reverse();
                for (const el of elements) {
                    if (
                        el.closest("section[data-band]") !== section ||
                        el.closest("svg,canvas,video,.kd-ornaments") ||
                        el.querySelector(
                            "input,button,a,img,svg,[data-studio-inline]",
                        )
                    )
                        continue;
                    if (
                        el.children.length &&
                        ![...el.children].every(
                            (child) => child.tagName === "BR",
                        )
                    )
                        continue;
                    const value = (el.textContent || "").trim();
                    if (!value) continue;
                    const card = el.closest<HTMLElement>(
                        "[data-promotion],[data-card-id],[data-item]",
                    );
                    const cardId =
                        card?.dataset.promotion ||
                        card?.dataset.cardId ||
                        card?.dataset.item;
                    let matches = fields.filter(
                        (field) =>
                            field.value.trim() === value &&
                            (!cardId ||
                                !field.cardId ||
                                field.cardId === cardId),
                    );
                    if (matches.length > 1) {
                        const key = el.closest(".kd-promo-tag")
                            ? "badge"
                            : el.closest(".kd-promo-badge")
                              ? el.tagName === "STRONG"
                                  ? "highlight_value"
                                  : el === el.parentElement?.firstElementChild
                                    ? "highlight_prefix"
                                    : "highlight_unit"
                              : el.closest("h1,h2,h3,h4,h5,h6")
                                ? "title"
                                : "";
                        if (key)
                            matches = matches.filter((field) =>
                                field.path.includes(key),
                            );
                    }
                    // An ambiguous string remains editable in the inspector, never on a guessed path.
                    if (matches.length !== 1) continue;
                    const field = matches[0],
                        key = JSON.stringify(field.path);
                    if (bound.has(key)) continue;
                    bound.add(key);
                    const previous = Object.fromEntries(
                        ["contenteditable", "aria-label", "tabindex"].map(
                            (name) => [name, el.getAttribute(name)],
                        ),
                    );
                    el.setAttribute("contenteditable", "plaintext-only");
                    el.setAttribute("data-studio-inline", key);
                    el.setAttribute("tabindex", "0");
                    el.setAttribute(
                        "aria-label",
                        "Edit " + field.title + " · " + lang,
                    );
                    bindings.current.set(el, {
                        nodeId: node.id,
                        field,
                        previous,
                    });
                }
            }
        }
        bind();
        const observer = new MutationObserver(() => {
            if (!frame) frame = requestAnimationFrame(bind);
        });
        observer.observe(host, { childList: true, subtree: true });
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            clean();
        };
    }, [nodes, lang, editable]);
    return (
        <div
            ref={root}
            className="studio-rendered-page"
            onSubmitCapture={(event) => event.preventDefault()}
            onClickCapture={(event) => {
                const el = event.target as HTMLElement;
                if (el.closest("a")) event.preventDefault();
                if (!editable) return;
                const section = el.closest<HTMLElement>("section[data-band]"),
                    card = el.closest<HTMLElement>(
                        "[data-promotion],[data-card-id],[data-item]",
                    );
                if (section)
                    latest.current.inspect(
                        section.id,
                        card?.dataset.promotion ||
                            card?.dataset.cardId ||
                            card?.dataset.item ||
                            "",
                        el.closest("img,[role=img],.kd-promo-art")
                            ? "image"
                            : undefined,
                    );
                if (el.closest("[data-studio-inline]")) event.stopPropagation();
            }}
            onFocusCapture={(event) => {
                const binding = bindings.current.get(
                    event.target as HTMLElement,
                );
                if (binding)
                    latest.current.inspect(
                        binding.nodeId,
                        binding.field.cardId || "",
                        "content",
                    );
            }}
            onBlurCapture={(event) => {
                const el = event.target as HTMLElement,
                    binding = bindings.current.get(el);
                if (!binding || !editable) return;
                const value = (el.textContent || "").replace(/\u00a0/g, " ");
                if (value !== binding.field.value)
                    latest.current.commit(binding.nodeId, binding.field, value);
            }}
            onPasteCapture={(event) => {
                if (!(event.target as HTMLElement).isContentEditable) return;
                event.preventDefault();
                const selection = window.getSelection();
                if (!selection?.rangeCount) return;
                const range = selection.getRangeAt(0);
                range.deleteContents();
                const text = document.createTextNode(
                    event.clipboardData.getData("text/plain"),
                );
                range.insertNode(text);
                range.setStartAfter(text);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
            }}
            onKeyDownCapture={(event) => {
                const el = event.target as HTMLElement,
                    binding = bindings.current.get(el);
                if (!binding) return;
                if (event.ctrlKey || event.metaKey) return;
                event.stopPropagation();
                if (event.key === "Escape") {
                    event.preventDefault();
                    el.textContent = binding.field.value;
                    el.blur();
                }
                if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    el.blur();
                }
            }}
        >
            <Page
                snapshot={snapshot}
                lang={lang}
                selected={selected}
                select={(id: string) => latest.current.inspect(id)}
            />
        </div>
    );
}

/** Uses the same authorized, paginated media choices as the existing field. */
export function StudioMediaPicker({ ctx, video, value, onChange }: Data) {
    const [opened, show] = useState(false);
    const dialog = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const assets = ctx.media.filter(
        (asset: Data) =>
            asset.state === "ready" &&
            (video
                ? asset.mime === "video/mp4"
                : asset.mime.startsWith("image/")),
    );
    useEffect(() => {
        if (opened && !dialog.current?.open) dialog.current?.showModal();
    }, [opened]);
    function close() {
        dialog.current?.close();
        show(false);
        opener.current?.focus();
    }
    return (
        <>
            <button
                type="button"
                className="studio-media-browse"
                onClick={() => {
                    opener.current = document.activeElement as HTMLElement;
                    show(true);
                }}
            >
                Browse media library
            </button>
            <dialog
                ref={dialog}
                className="studio-media-dialog"
                aria-labelledby="studio-media-title"
                onCancel={(event) => {
                    event.preventDefault();
                    close();
                }}
                onClose={() => show(false)}
            >
                {opened && (
                    <>
                        <header>
                            <div>
                                <small>YOUR MEDIA</small>
                                <h2 id="studio-media-title">
                                    Choose {video ? "a video" : "an image"}
                                </h2>
                            </div>
                            <button type="button" onClick={close}>
                                Close
                            </button>
                        </header>
                        {ctx.files.controls}
                        <div className="studio-media-grid">
                            {assets.map((asset: Data) => (
                                <button
                                    type="button"
                                    key={asset.id}
                                    aria-label={"Use " + asset.name}
                                    aria-pressed={asset.id === value}
                                    onClick={() => {
                                        onChange(asset.id);
                                        close();
                                    }}
                                >
                                    {video ? (
                                        <div className="studio-video-thumb">
                                            Video
                                        </div>
                                    ) : (
                                        <img
                                            alt=""
                                            src={accountUrl(
                                                "/media/" +
                                                    asset.id +
                                                    "/" +
                                                    asset.variants[0]?.file,
                                            )}
                                            loading="lazy"
                                        />
                                    )}
                                    <strong>{asset.name}</strong>
                                    <small>
                                        {asset.width ||
                                            asset.variants[0]?.width}{" "}
                                        ×{" "}
                                        {asset.height ||
                                            asset.variants[0]?.height}
                                    </small>
                                </button>
                            ))}
                        </div>
                        {!assets.length && (
                            <p>
                                No ready {video ? "videos" : "images"} match
                                this view. Search the library, or upload a file
                                from the image field.
                            </p>
                        )}
                        <footer>
                            <p>
                                Choosing media changes this field only. Alt text
                                and focal position remain editable.
                            </p>
                        </footer>
                    </>
                )}
            </dialog>
        </>
    );
}
