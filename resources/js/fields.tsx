import { boxAnimations, colorCard, colorDesigns, people, peopleFor, personPicture } from "./promo-cards";
import { ownLook } from "./design-options";
import { RichBody } from "./rich-body";
import { bundledIcon, fastGames, glyphKeys, menuIcons, ticketIcons } from "./bundled-icons";
import { LinkField } from "./links";
import { MediaField } from "./media";
import { BannerMode, designChoice } from "./studio-editor";
import { fromLocal, toLocal } from "./zone";
import { bannerOptions } from "./banner-options";
import { UNLINKED, label, defaults, uid, type Data } from "./model";
import { useState } from "react";
import {
    designGroup,
    promotionPresets,
    readyLine,
    readyLanguage,
    promotionItem,
} from "./starter-content";
export function Select({
    value,
    items,
    onChange,
    title,
    path,
    emptyLabel = "Choose…",
}: Data) {
    return (
        <label>
            {title}
            <select
                data-field={path}
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value)}
            >
                {emptyLabel != null && <option value="">{emptyLabel}</option>}
                {value && !items.some((i: any) => (i.id ?? i) === value) && (
                    <option disabled value={value}>
                        Unavailable · {value}
                    </option>
                )}
                {items.map((i: any) => (
                    <option key={i.id ?? i} value={i.id ?? i}>
                        {i.name ?? label(String(i))}
                    </option>
                ))}
            </select>
        </label>
    );
}
export function Json({ value, set, title = "Structured fields" }: Data) {
    const [err, error] = useState("");
    return (
        <details>
            <summary>{title}</summary>
            <textarea
                aria-label={title}
                rows={14}
                key={JSON.stringify(value)}
                defaultValue={JSON.stringify(value, null, 2)}
                onBlur={(e) => {
                    try {
                        const result = JSON.parse(e.target.value);
                        if (JSON.stringify(value) !== JSON.stringify(result))
                            set(result);
                        error("");
                    } catch {
                        error("Correct the JSON before leaving.");
                    }
                }}
            />
            <small>{err}</small>
        </details>
    );
}
const navigationResetLabels: Record<string, string> = {
    autoplay: "auto slide",
    slide_mode: "way of sliding",
    interval_ms: "slide interval",
    image_treatment: "image shape",
};
const navigationIcons = [
    ...glyphKeys,
    ...menuIcons.map(({ key, name }) => ({ id: key, name: "Quick menu · " + name })),
    ...ticketIcons.map(({ key, name }) => ({ id: key, name: "Quick access · " + name })),
    ...fastGames.map(({ key, name }, i) => ({
        id: key,
        name: `Fast Games · ${i + 1}. ${name}`,
    })),
];

function SlideInterval({ field, value, change, flow }: Data) {
    // Keep partial input local so typing "2.5" never saves a 2-second delay.
    const [editing, edit] = useState<string | null>(null);
    const min = field.limits.min / 1000;
    const max = field.limits.max / 1000;
    return (
        <>
            <label>
                {flow ? "Seconds for one card to pass" : "Slide interval (seconds)"}
                <input
                    type="number"
                    inputMode="decimal"
                    min={min}
                    max={max}
                    step={0.001}
                    value={editing ?? (value ?? field.default) / 1000}
                    onChange={(event) => {
                        const input = event.target;
                        edit(input.value);
                        if (input.value && input.validity.valid)
                            change(Math.round(input.valueAsNumber * 1000));
                    }}
                    onBlur={() => edit(null)}
                />
            </label>
            <small>
                {flow
                    ? `Choose ${min} to ${max} seconds. Less is faster.`
                    : `Choose ${min} to ${max} seconds between slides.`}
            </small>
        </>
    );
}

/** Another bonus brings its own words, but never over words that somebody wrote. */
function withBonus(item: Data, id: string): Data {
    const { artwork_preset: before, ...next } = item;
    const from = promotionPresets.find((p) => p.id === before);
    const to = promotionPresets.find((p) => p.id === id);
    if (!to) return next;
    next.artwork_preset = id;
    if (!from) return next;
    const old: Data = promotionItem(from), fresh: Data = promotionItem(to);
    const line = readyLanguage(item);
    if (line) next.summary = { en: readyLine(id, line) };
    for (const key of ["title", "badge", "highlight_value", "highlight_unit", "highlight_prefix"]) {
        if ((item[key]?.en ?? "") !== (old[key]?.en ?? "")) continue;
        if (fresh[key]) next[key] = fresh[key];
        else delete next[key];
    }
    return next;
}

/** The color designs have a person and a moving box. The other designs do not show these. */
const cardFields = ["person_preset", "box_animation", "box_word"];
const cardDesign = (node: Data, item: Data) =>
    item.design_preset ?? node?.content?.design_preset ?? "standard";

/** The people made for this bonus come first. Any other person can be chosen as well. */
function PersonField({ title, path, value, chosen, artwork, change }: Data) {
    const groups = peopleFor(artwork);
    const first = people.filter((p) => groups.includes(p.group));
    const others = people.filter((p) => !groups.includes(p.group));
    const tiles = (list: Data[]) => (
        <div className="k-people">
            {list.map((p) => (
                <button
                    key={p.id}
                    type="button"
                    title={p.name}
                    aria-label={p.name}
                    aria-pressed={chosen === p.id}
                    data-person={p.id}
                    onClick={() => change(p.id)}
                >
                    <picture>
                        <source type="image/avif" srcSet={personPicture(p.id, "avif", true)} />
                        <img
                            src={personPicture(p.id)}
                            alt=""
                            width={p.width}
                            height={p.height}
                            loading="lazy"
                        />
                    </picture>
                </button>
            ))}
        </div>
    );
    return (
        <fieldset data-field={path}>
            <legend>{title}</legend>
            {tiles(first)}
            <details>
                <summary>All other people · {others.length}</summary>
                {tiles(others)}
            </details>
            <div className="k-inline">
                <button type="button" disabled={value === undefined} onClick={() => change(undefined)}>
                    Use the design’s own
                </button>
                <button type="button" aria-pressed={value === "none"} onClick={() => change("none")}>
                    No person
                </button>
            </div>
            <small>An uploaded image takes the place of the person and the drawn background.</small>
        </fieldset>
    );
}

function PromotionPresetTools({ items, change, max = 30 }: Data) {
    const [selected, choose] = useState(promotionPresets[0].id);
    return (
        <div className="k-group">
            <Select
                title="Add a promotion sample"
                value={selected}
                onChange={choose}
                items={promotionPresets.map((p, i) => ({
                    id: p.id,
                    name: `${i + 1}. ${p.title}`,
                }))}
            />
            <div className="k-inline">
                <button
                    type="button"
                    disabled={!selected || items.length >= max}
                    onClick={() => {
                        const p = promotionPresets.find(
                            (p) => p.id === selected,
                        );
                        if (p) change([...items, promotionItem(p)]);
                    }}
                >
                    Add sample card
                </button>
                <button
                    type="button"
                    disabled={items.length + promotionPresets.length > max}
                    onClick={() =>
                        change([
                            ...items,
                            ...promotionPresets.map(promotionItem),
                        ])
                    }
                >
                    Add all {promotionPresets.length} samples
                </button>
            </div>
            {items.some((item: Data) => item.artwork_preset) && (
                <>
                    <span>Short descriptions on all cards</span>
                    <div className="k-inline">
                        {(["en", "am"] as const).map((lang) => (
                            <button
                                key={lang}
                                type="button"
                                onClick={() =>
                                    change(
                                        items.map((item: Data) =>
                                            item.artwork_preset && readyLanguage(item)
                                                ? { ...item, summary: { en: readyLine(item.artwork_preset, lang) } }
                                                : item,
                                        ),
                                    )
                                }
                            >
                                {lang === "en" ? "English" : "Amharic"}
                            </button>
                        ))}
                    </div>
                    <small>A description that you wrote yourself stays.</small>
                </>
            )}
            <small>
                New sample cards get this section’s design and animation.
                Existing cards stay unchanged.
            </small>
        </div>
    );
}
export function Fields({ fields, v, set, ctx, prefix = "" }: Data) {
    const { lang, media, actions } = ctx;
    const navigation = ctx.node?.type_key === "icon_navigation";
    return fields.map((f: Data) => {
        const k = f.key,
            path = prefix + k,
            t = f.type,
            x = v[k],
            title = (f.label || label(k)) + (f.required ? " *" : "");
        const change = (y: any) => {
            const n = { ...v };
            if (
                k === "items" &&
                ctx.node?.type_key === "faq" &&
                Array.isArray(y)
            )
                n.initially_open_ids = (v.initially_open_ids || []).filter(
                    (id: string) => y.some((q: Data) => q.id === id),
                );
            if (
                ctx.node?.type_key === "comparison_table" &&
                k === "columns" &&
                Array.isArray(y)
            ) {
                // Column identity, rather than the old position, determines
                // which translated value belongs under each heading.
                const positions = new Map<string, number>(
                    (x || []).map((col: Data, i: number) => [col.id, i]),
                );
                n.rows = (v.rows || []).map((row: Data) => ({
                    ...row,
                    cells: y.map((col: Data) => {
                        const i = positions.get(col.id);
                        return i === undefined ? {} : row.cells?.[i] || {};
                    }),
                }));
            }
            if (
                k === "tabs" &&
                Array.isArray(y) &&
                !y.some((tab) => tab.id === n.initial_tab_id)
            )
                n.initial_tab_id = y[0]?.id;
            if (k === "source_kind" && y !== x) {
                if (y === "uploaded") delete n.provider_video_id;
                else delete n.video_asset;
            }
            if (y === undefined) delete n[k];
            else n[k] = y;
            set(n);
        };
        // An undefined value means the whole field. Pass "" for a part that is not set.
        const pick = (items: any[], value: any = x, onChange = change) => (
            <Select
                {...{ items, value, title }}
                onChange={(s: string) => onChange(s || undefined)}
            />
        );
        let control;
        if (k === "id") return null;
        if (f.when && !f.when(v)) return null;
        // Only a ticket has a line and a torn end, and no ticket stands out.
        if (navigation && (ctx.node.variant === "tickets"
            ? k === "highlight"
            : ["line", "how_label", "how_action"].includes(k))) return null;
        const onCard = prefix && ctx.node?.type_key === "promotion_collection";
        const design = onCard && cardDesign(ctx.node, v);
        if (onCard && cardFields.includes(k) && !colorDesigns.includes(design)) return null;
        // Only some boxes show a word of their own.
        if (onCard && k === "box_word" && !colorCard(v, design).word) return null;
        if (
            (navigation || ctx.node?.content?.banner_mode) &&
            prefix &&
            ["design_preset", "animation_style", "image_treatment"].includes(k)
        ) return null;
        if (k === "provider_video_id" && v.source_kind !== "approved_provider")
            return null;
        if (k === "video_asset" && v.source_kind === "approved_provider")
            return (
                <p role="status">
                    Draft only. No video provider is approved. Choose an
                    uploaded video to publish.
                </p>
            );

        if (t === "array" || t === "localized_string_array") {
            const a = x || [];
            const one =
                f.one || (k === "actions_list" ? "button" : label(k).toLowerCase().replace(/s$/, ""));
            control = (
                <details open>
                    <summary>
                        {title} · {a.length}
                    </summary>
                    {k === "items" &&
                        !ctx.selectedCard &&
                        ctx.node?.type_key === "promotion_collection" && (
                            <PromotionPresetTools
                                items={a}
                                change={change}
                                max={f.limits?.max_items || 30}
                            />
                        )}
                    {a.map((item: Data, i: number) => {
                        const update = (y: Data) =>
                            change(
                                a.map((it: Data, j: number) =>
                                    j === i ? y : it,
                                ),
                            );
                        return (
                            <details
                                key={item.id ?? i}
                                className="k-entry"
                                open={
                                    ctx.selectedCard === item.id ||
                                    a.length === 1
                                }
                                hidden={
                                    !!(
                                        ctx.selectedCard &&
                                        a.some(
                                            (entry: Data) =>
                                                entry.id === ctx.selectedCard,
                                        ) &&
                                        item.id !== ctx.selectedCard
                                    )
                                }
                            >
                                <summary>
                                    {i + 1}.{" "}
                                    {item.title?.[lang] ||
                                        item.label?.[lang] ||
                                        item.headline?.[lang] ||
                                        item.question?.[lang] ||
                                        item.display_name?.[lang] ||
                                        item.public_alias ||
                                        one.replace(/^./, (x: string) => x.toUpperCase())}
                                </summary>
                                <fieldset>
                                    <legend>
                                        {one} {i + 1}
                                    </legend>
                                    {f.item_fields ? (
                                        <Fields
                                            fields={f.item_fields}
                                            v={item}
                                            set={update}
                                            prefix={path + "." + i + "."}
                                            ctx={ctx}
                                        />
                                    ) : (
                                        <input
                                            data-field={path + "." + i}
                                            aria-label={
                                                k === "cells"
                                                    ? (ctx.node.content
                                                          .columns?.[i]
                                                          ?.label?.[lang] ||
                                                          title) +
                                                      " · " +
                                                      lang
                                                    : title
                                            }
                                            value={item[lang] ?? ""}
                                            onChange={(e) =>
                                                update({
                                                    ...item,
                                                    [lang]: e.target.value,
                                                })
                                            }
                                        />
                                    )}
                                    {k !== "cells" && (
                                        <div className="k-inline">
                                            <button
                                                disabled={!i}
                                                onClick={() => {
                                                    let b = [...a];
                                                    b.splice(i, 1);
                                                    b.splice(i - 1, 0, item);
                                                    change(b);
                                                }}
                                            >
                                                Move up
                                            </button>
                                            <button
                                                onClick={() =>
                                                    change(
                                                        a.filter(
                                                            (
                                                                _: any,
                                                                j: number,
                                                            ) => i !== j,
                                                        ),
                                                    )
                                                }
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    )}
                                </fieldset>
                            </details>
                        );
                    })}
                    {k !== "cells" && (
                        <button
                            disabled={a.length >= f.limits?.max_items}
                            onClick={() =>
                                change([
                                    ...a,
                                    {
                                        ...defaults(
                                            f.studio_item_fields ||
                                                f.item_fields ||
                                                [],
                                        ),
                                        ...f.start?.(a.length + 1, a),
                                        ...(k === "rows" &&
                                        ctx.node?.type_key ===
                                            "comparison_table"
                                            ? {
                                                  cells: (v.columns || []).map(
                                                      () => ({}),
                                                  ),
                                              }
                                            : {}),
                                    },
                                ])
                            }
                        >
                            {"+ Add " + one}
                        </button>
                    )}
                </details>
            );
        } else if (t === "rich_text_doc") {
            control = (
                <RichBody
                    title={title}
                    field={path}
                    value={x}
                    change={change}
                    lang={lang}
                    actions={actions}
                    ctx={ctx}
                    limit={f.limits?.max_text_chars}
                />
            );
        } else if (t === "localized_string") {
            control = (
                <label>
                    {k === "box_word"
                        ? `Word in the animation (${colorCard(v, design || "").word} when empty)`
                        : title}
                    <textarea
                        maxLength={f.limits?.max_chars}
                        placeholder={k === "summary" && v.artwork_preset ? readyLine(v.artwork_preset) : undefined}
                        value={x?.[lang] ?? ""}
                        onChange={(e) => {
                            const next = { ...x };
                            if (e.target.value) next[lang] = e.target.value;
                            else delete next[lang];
                            change(Object.keys(next).length ? next : undefined);
                        }}
                    />
                </label>
            );
        } else if (t === "media_ref" || t === "icon_ref") {
            const icon = t === "icon_ref",
                ref = icon ? x?.media : x;
            const preset = icon && navigation && !ref && x?.key
                ? bundledIcon(x.key)
                : undefined;
            const apply = (m: any) =>
                change(icon ? { source: "asset", media: m } : m);
            const brandLogo = ctx.settings?.theme?.logo;
            const canUseBrandLogo =
                !ctx.brandLogoField &&
                !icon &&
                k !== "video_asset" &&
                brandLogo?.kind === "image" &&
                media.some(
                    (asset: Data) =>
                        asset.id === brandLogo.asset_id &&
                        asset.state === "ready" &&
                        asset.mime.startsWith("image/"),
                );
            control = (
                <fieldset>
                    {icon &&
                        pick(navigation ? navigationIcons : glyphKeys, x?.key ?? "", (key: string) =>
                            change(
                                key ? { source: "bundled", key } : undefined,
                            ),
                        )}
                    {typeof preset === "object" && (
                        <img
                            src={preset.still || preset.src}
                            width={96}
                            height={64}
                            style={{ objectFit: "contain", maxWidth: "100%" }}
                            loading="lazy"
                            alt={preset.name}
                        />
                    )}
                    <MediaField
                        ctx={ctx}
                        title={title}
                        video={k === "video_asset"}
                        value={ref?.asset_id}
                        onChange={(asset?: Data) => {
                            if (!asset) return change(undefined);
                            const video = k === "video_asset";
                            const { alt, focal_point } = asset.metadata || {};
                            apply({
                                asset_id: asset.id,
                                kind: icon ? "icon" : video ? "video" : "image",
                                ...(!video && {
                                    decorative:
                                        ctx.node?.type_key !== "image_gallery" && !alt,
                                    alt,
                                    focal_point,
                                }),
                            });
                        }}
                    />
                    {canUseBrandLogo && (
                        <button
                            type="button"
                            onClick={() => apply(structuredClone(brandLogo))}
                        >
                            Use brand logo
                        </button>
                    )}
                    {ref && ref.kind !== "video" && (
                        <>
                            <label>
                                Alt text
                                <input
                                    data-field={path + ".alt"}
                                    value={ref.alt?.[lang] ?? ""}
                                    onChange={(e) => {
                                        const alt = { ...ref.alt };
                                        if (e.target.value)
                                            alt[lang] = e.target.value;
                                        else delete alt[lang];
                                        apply({
                                            ...ref,
                                            decorative: false,
                                            alt: Object.keys(alt).length
                                                ? alt
                                                : undefined,
                                        });
                                    }}
                                />
                            </label>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={!!ref.decorative}
                                    onChange={(e) =>
                                        apply({
                                            ...ref,
                                            decorative: e.target.checked,
                                        })
                                    }
                                />
                                Decorative image (ignore alt text)
                            </label>
                            <Select
                                title={(f.label || label(k)) + " fit"}
                                items={["cover", "contain"]}
                                value={ref.fit ?? ""}
                                onChange={(fit: string) => {
                                    const next = { ...ref };
                                    if (fit) next.fit = fit;
                                    else delete next.fit;
                                    apply(next);
                                }}
                            />
                            <label>
                                Crop ratio
                                <select
                                    value={ref.ratio ?? "auto"}
                                    onChange={(e) =>
                                        apply({ ...ref, ratio: e.target.value })
                                    }
                                >
                                    {[
                                        "auto",
                                        "original",
                                        "1:1",
                                        "16:9",
                                        "21:9",
                                        "3:2",
                                        "4:5",
                                        "9:16",
                                    ].map((r) => (
                                        <option key={r}>{r}</option>
                                    ))}
                                </select>
                            </label>
                            {["x", "y"].map((axis) => (
                                <label key={axis}>
                                    Focal {axis}
                                    <input
                                        type="range"
                                        min="0"
                                        max="1"
                                        step=".01"
                                        value={ref.focal_point?.[axis] ?? 0.5}
                                        onChange={(e) =>
                                            apply({
                                                ...ref,
                                                focal_point: {
                                                    x: 0.5,
                                                    y: 0.5,
                                                    ...ref.focal_point,
                                                    [axis]: +e.target.value,
                                                },
                                            })
                                        }
                                    />
                                </label>
                            ))}
                        </>
                    )}
                </fieldset>
            );
        } else if (t === "action_ref" || k === "privacy_action_id")
            control = (
                <LinkField title={title} value={x} actions={actions} ctx={ctx} onChange={change} />
            );
        else if (t === "dataset_ref")
            control = pick(
                ctx.datasets.filter(
                    (d: Data) =>
                        d.document.kind ===
                        (
                            {
                                leaderboard: "leaderboard",
                                results_feed: "results",
                                agent_directory: "agents",
                            } as Data
                        )[ctx.node.type_key],
                ),
            );
        else if (k === "initial_tab_id")
            control = pick(
                (ctx.node.content.tabs || []).map((v: Data, i: number) => ({
                    id: v.id,
                    name: v.label?.[lang] || "Tab " + (i + 1),
                })),
            );
        else if (k === "initially_open_ids" || k === "child_ids") {
            const choices =
                k === "child_ids" ? ctx.node.children : ctx.node.content.items;
            control = (
                <fieldset>
                    <legend>{title}</legend>
                    {choices?.map((child: Data, i: number) => (
                        <label key={child.id}>
                            <input
                                type="checkbox"
                                checked={!!x?.includes(child.id)}
                                disabled={
                                    k === "initially_open_ids" &&
                                    !x?.includes(child.id) &&
                                    x?.length >= 10
                                }
                                onChange={(e) =>
                                    change(
                                        e.target.checked
                                            ? k === "initially_open_ids" &&
                                              ctx.node.variant === "single_open"
                                                ? [child.id]
                                                : [...(x || []), child.id]
                                            : x.filter(
                                                  (a: string) => a !== child.id,
                                              ),
                                    )
                                }
                            />
                            {i + 1} ·{" "}
                            {child.question?.[lang] ||
                                child.type_key ||
                                child.kind}
                        </label>
                    ))}
                </fieldset>
            );
        } else if (t === "node_ref")
            control = pick(
                ctx.all
                    .filter(
                        ({ n }: Data) =>
                            k !== "guide_module_id" ||
                            n.type_key === "step_guide",
                    )
                    .map(({ n }: Data, i: number) => ({
                        id: n.id,
                        name: i + 1 + " " + label(n.type_key || n.kind),
                    })),
            );
        else if (k === "form_definition_id")
            control = pick(ctx.forms, x, (id: string) => {
                const d = ctx.forms.find((a: Data) => a.id === id)?.document;
                if (d)
                    set({
                        ...v,
                        form_definition_id: id,
                        privacy_action: d.privacy_action_id,
                        success_message: d.success_message,
                        fields: d.fields.map((a: Data) => ({
                            key: a.key,
                            label: a.label,
                            input_type: a.input_type,
                            required: a.required,
                            options: a.options.map((o: Data) => o.label),
                        })),
                    });
            });
        else if (navigation && k === "autoplay") {
            control = (
                <>
                    <label>
                        <input
                            type="checkbox"
                            aria-describedby={"slide-help-" + ctx.node.id}
                            checked={ctx.node.variant === "rail" && !!x}
                            onChange={(event) => change(event.target.checked)}
                        />
                        Auto slide
                    </label>
                    <small id={"slide-help-" + ctx.node.id}>
                        {ctx.node.variant === "rail"
                            ? "Slides automatically when more cards are available. Pauses during interaction."
                            : "Turning this on switches the whole section to the Rail layout."}
                    </small>
                </>
            );
        } else if (navigation && k === "interval_ms") {
            control = (
                <SlideInterval
                    key={ctx.node.id}
                    field={f}
                    value={x}
                    change={change}
                    flow={v.slide_mode === "flow"}
                />
            );
        } else if (navigation && k === "slide_mode") {
            control = (
                <Select
                    title="How it slides"
                    path={path}
                    value={x ?? "step"}
                    emptyLabel={null}
                    items={[
                        { id: "step", name: "One card at a time" },
                        { id: "flow", name: "Steady flow, like water" },
                    ]}
                    onChange={change}
                />
            );
        } else if (navigation && k === "image_treatment") {
            control = (
                <label>
                    Image shape
                    <select
                        value={x ?? f.default}
                        onChange={(event) => change(event.target.value)}
                    >
                        <option value="circle">Circle</option>
                        <option value="full_image">Full image</option>
                    </select>
                </label>
            );
        } else if (k === "banner_mode") {
            control = (
                <>
                    <BannerMode enabled={!!x} set={change} />
                    {!x && (
                        <small>
                            Enabling this uses the {label(designGroup(ctx.node.type_key)!.variant)} layout
                            and pairs the design with its animation.
                        </small>
                    )}
                </>
            );
        } else if (k === "animation_style" && ownLook(ctx.node)) {
            // Every drawing has a movement of its own, so here it is only on or off.
            control = (
                <Select
                    title="Animation"
                    path={path}
                    value={x && x !== "none" ? "float" : "none"}
                    emptyLabel={null}
                    items={[
                        { id: "float", name: "With animation" },
                        { id: "none", name: "No animation" },
                    ]}
                    onChange={change}
                />
            );
        } else if (k === "design_preset" || k === "animation_style") {
            const group = designGroup(ctx.node?.type_key);
            const inherited = !!prefix;
            const motion = k === "animation_style";
            const supportsBanners = bannerOptions(ctx.node?.type_key).length > 0;
            const banner = !inherited && supportsBanners;
            const choices = group?.[motion ? "animations" : "designs"] || [];
            control = (
                <>
                    <Select
                        title={inherited && supportsBanners
                            ? motion ? "Item animation" : "Item design"
                            : motion ? "Animation" : "Design"}
                        path={path}
                        value={x ?? (banner ? (motion ? "none" : "standard") : "")}
                        emptyLabel={
                            banner
                                ? null
                                : inherited
                                ? "Same as the section"
                                : motion
                                  ? "No animation"
                                  : "Standard"
                        }
                        items={[
                            {
                                id: motion ? "none" : "standard",
                                name: motion
                                    ? "No animation"
                                    : "Standard",
                            },
                            ...choices.map((option: Data) => ({
                                id: option.key,
                                name: designChoice(inherited ? "" : ctx.node?.type_key, option, motion),
                            })),
                        ]}
                        onChange={(value: string) => change(value || undefined)}
                    />
                    {inherited && (
                        <small>
                            {motion ? "Animation" : "Design"} applies only to
                            this card when selected.
                        </small>
                    )}
                </>
            );
        } else if (k === "artwork_preset") {
            control = (
                <>
                    <Select
                        title="Sample artwork"
                        path={path}
                        value={x}
                        emptyLabel="No promotion illustration"
                        items={promotionPresets.map((p, i) => ({
                            id: p.id,
                            name: `${i + 1}. ${p.title}`,
                        }))}
                        onChange={(value: string) => set(withBonus(v, value))}
                    />
                    <small>
                        Your uploaded image takes precedence over sample
                        artwork.
                    </small>
                </>
            );
        } else if (k === "game_picture") {
            control = (
                <>
                    <Select
                        title="Game picture"
                        path={path}
                        value={x}
                        emptyLabel="No game picture"
                        items={fastGames.map(({ key, name }, i) => ({
                            id: key,
                            name: `${i + 1}. ${name}`,
                        }))}
                        onChange={(value: string) => change(value || undefined)}
                    />
                    <small>An uploaded image takes the place of this picture.</small>
                </>
            );
        } else if (onCard && k === "person_preset") {
            control = (
                <PersonField
                    title="Person"
                    path={path}
                    value={x}
                    chosen={colorCard(v, design).person?.id}
                    artwork={v.artwork_preset}
                    change={change}
                />
            );
        } else if (onCard && k === "box_animation") {
            const own = colorCard({ ...v, box_animation: undefined }, design).box;
            control = (
                <>
                    <Select
                        title="Animation in the box"
                        path={path}
                        value={x}
                        emptyLabel={`Same as the bonus (${boxAnimations.find((b) => b.key === own)?.label || "words only"})`}
                        items={[
                            ...boxAnimations.map((b) => ({ id: b.key, name: b.label })),
                            { id: "none", name: "No animation, words only" },
                        ]}
                        onChange={(value: string) => change(value || undefined)}
                    />
                    <small>
                        It plays in the small box, then the words of the card appear. The numbers
                        in it are samples.
                    </small>
                </>
            );
        } else if (k === "sample_artwork") {
            control = (
                <Select
                    title="Included sample image"
                    path={path}
                    value={x}
                    emptyLabel="No starter illustration"
                    items={[{ id: "stadium", name: "Stadium illustration" }]}
                    onChange={(value: string) => change(value || undefined)}
                />
            );
        } else if (t === "enum") control = pick(f.limits.values);
        else if (t === "boolean")
            control = (
                <label>
                    <input
                        type="checkbox"
                        disabled={
                            f.limits?.const !== undefined &&
                            x === f.limits.const
                        }
                        checked={x ?? f.default ?? false}
                        onChange={(e) => change(e.target.checked)}
                    />
                    {title}
                </label>
            );
        else if (t === "locale_asset_map")
            control = pick(
                media.filter(
                    (m: Data) =>
                        m.state === "ready" &&
                        m.variants?.[0]?.type === "text/vtt",
                ),
                x?.[lang] ?? "",
                (id?: string) => {
                    const captions = { ...x };
                    if (id) captions[lang] = id;
                    else delete captions[lang];
                    change(Object.keys(captions).length ? captions : undefined);
                },
            );
        else if (t.endsWith("_array"))
            control = (
                <label>
                    {title} (IDs, comma separated)
                    <input
                        value={x?.join(",") || ""}
                        onChange={(e) =>
                            change(
                                e.target.value ? e.target.value.split(",") : [],
                            )
                        }
                    />
                </label>
            );
        else {
            const num = ["number", "integer"].includes(t),
                date = t === "timestamp";
            control = (
                <label>
                    {title}
                    {date && ctx.zone ? " (" + ctx.zone.replace("_", " ") + " time)" : ""}
                    <input
                        type={
                            date
                                ? "datetime-local"
                                : num
                                  ? "number"
                                  : t === "color"
                                    ? "color"
                                    : "text"
                        }
                        step="any"
                        value={
                            date
                              ? toLocal(x, ctx.zone || "Africa/Addis_Ababa")
                                : (x ?? (t === "color" ? "#ffffff" : ""))
                        }
                        onChange={(e) => {
                            const s = e.target.value;
                            change(
                                !s
                                    ? undefined
                                    : date
                                      ? fromLocal(s, ctx.zone || "Africa/Addis_Ababa")
                                      : num
                                        ? +s
                                        : s,
                            );
                        }}
                    />
                </label>
            );
        }
        return (
            <div key={k} data-field={path}>
                {t === "dataset_ref" && ctx.datasetsSearch}
                {k === "form_definition_id" && ctx.formsSearch}
                {t === "locale_asset_map" && ctx.files.controls}
                {control}
                {k === "banner_helper" && (
                    <small>Shown with the F4 design or its Orbit &amp; reveal animation.</small>
                )}
                {!f.required && x != null && k !== "banner_mode" && (
                    <button className="k-link" onClick={() => change(undefined)}>
                        Reset {navigation ? navigationResetLabels[k] ?? label(k) : label(k)}
                    </button>
                )}
            </div>
        );
    });
}
const enumField = (key: string, values: any[]) => ({
    key,
    type: "enum",
    limits: { values },
});
const gap = [0, 4, 8, 12, 16, 24, 32, 48, 64];
export function Style({ v, set, ctx }: Data) {
    const [band, select] = useState("style");
    const responsive = band !== "style";
    const section = v.kind === "module";
    const values = (responsive ? v.responsive?.[band] : v.style) || {};
    // The Size menu sets these for a section. One that was filled in here
    // before stays here, so that it can still be taken away.
    const sized = (field: Data) =>
        !section ||
        values[field.key] != null ||
        !["item_width", "icon_size", "max_width", "min_height", "gap", "padding"].includes(field.key);
    const fields = responsive
        ? [
              // The cards of a section arrange themselves.
              ...(v.kind === "module" ? [] : [{ key: "columns", type: "integer" }]),
              { key: "item_width", type: "integer" },
              { key: "visible", type: "boolean", default: true },
              enumField("stacking", ["auto", "horizontal", "vertical"]),
              enumField("alignment", ["start", "center", "end", "stretch"]),
              enumField("image_ratio", [
                  "21:9",
                  "3:2",
                  "1:1",
                  "16:9",
                  "4:5",
                  "9:16",
                  "original",
                  "auto",
              ]),
          ]
        : [
              ...[
                  ...(v.kind === "module" ? [] : ["background_color"]),
                  "text_color",
                  "accent_color",
                  "border_color",
              ].map((key) => ({ key, type: "color" })),
              enumField("shadow", ["none", "subtle", "raised"]),
              enumField("font_family", [
                  "system-ui",
                  "serif",
                  "sans-serif",
              ]),
              { key: "icon_size", type: "integer" },
              { key: "line_height", type: "number" },
              enumField("font_size", [12, 14, 16, 20, 24, 30, 38, 48]),
              enumField("font_weight", [400, 500, 600, 700, 800]),
              enumField("radius", ["none", "small", "medium", "large", "pill"]),
              enumField("density", ["compact", "regular", "spacious"]),
              { key: "max_width", type: "integer" },
              { key: "min_height", type: "integer" },
          ];
    return (
        <details>
            <summary>{section ? "Appearance" : "Appearance & spacing"}</summary>
            {ctx.node && (
                <select
                    aria-label="Breakpoint"
                    value={band}
                    onChange={(e) => select(e.target.value)}
                >
                    {["style", "mobile", "tablet", "desktop"].map((b) => (
                        <option key={b}>{b}</option>
                    ))}
                </select>
            )}
            <small>Empty values inherit from the page and brand.</small>
            {responsive && (
                <fieldset>
                    <legend>Image crop focus</legend>
                    {["x", "y"].map((axis) => (
                        <label key={axis}>
                            {axis === "x" ? "Horizontal" : "Vertical"}
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.01}
                                value={
                                    v.responsive?.[band]?.crop_position?.[
                                        axis
                                    ] ?? 0.5
                                }
                                onChange={(e) =>
                                    set({
                                        ...v,
                                        responsive: {
                                            ...v.responsive,
                                            [band]: {
                                                ...v.responsive?.[band],
                                                crop_position: {
                                                    x: 0.5,
                                                    y: 0.5,
                                                    ...v.responsive?.[band]
                                                        ?.crop_position,
                                                    [axis]: +e.target.value,
                                                },
                                            },
                                        },
                                    })
                                }
                            />
                        </label>
                    ))}
                    <button
                        type="button"
                        onClick={() =>
                            set({
                                ...v,
                                responsive: {
                                    ...v.responsive,
                                    [band]: {
                                        ...v.responsive?.[band],
                                        crop_position: undefined,
                                    },
                                },
                            })
                        }
                    >
                        Reset crop focus
                    </button>
                </fieldset>
            )}
            <Fields
                fields={[
                    ...fields,
                    enumField("gap", gap),
                    enumField("padding", gap),
                ].filter(sized)}
                v={values}
                set={(next: Data) => {
                    for (let k of [
                        "gap",
                        "padding",
                        "font_size",
                        "font_weight",
                    ])
                        if (next[k] != null) next[k] = +next[k];
                    set(
                        responsive
                            ? {
                                  ...v,
                                  responsive: { ...v.responsive, [band]: next },
                              }
                            : { ...v, style: next },
                    );
                }}
                ctx={ctx}
            />
        </details>
    );
}
/** The rows of a table, or the questions of a form. New ones start complete. */
export function Records({ v, set, ctx }: Data) {
    const f = (key: string, label: string, type = "string", extra: Data = {}) => ({
        key,
        label,
        type,
        required: true,
        ...extra,
    });
    const text = (key: string, label: string) => f(key, label, "localized_string");
    const choice = (key: string, label: string, values: string[]) => ({
        ...enumField(key, values),
        label,
        required: true,
    });
    const now = () => new Date().toISOString();
    const rows: Data = {
        leaderboard: {
            item_fields: [
                f("rank", "Place", "integer"),
                f("public_alias", "Name visitors see"),
                f("score", "Points", "decimal_string"),
            ],
            start: (n: number, all: Data[]) => ({
                rank: Math.max(0, ...all.map((row) => row.rank || 0)) + 1,
                public_alias: "Player " + n,
                score: "0",
            }),
        },
        results: {
            item_fields: [
                f("public_alias", "Name visitors see"),
                text("event_label", "Game or draw"),
                f("event_at", "When it happened", "timestamp"),
                { key: "amount", label: "Amount", type: "decimal_string" },
                { key: "currency", label: "Currency, like ETB", type: "currency_code" },
            ],
            start: (n: number) => ({
                public_alias: "Winner " + n,
                event_label: { en: "Game " + n },
                event_at: now(),
            }),
        },
        agents: {
            item_fields: [
                text("display_name", "Name"),
                text("region", "Area"),
                f("payment_method_keys", "Ways to pay", "string_array"),
                f("contact_action_id", "Contact link", "action_ref"),
                choice("availability", "Open now", ["available", "unavailable", "unknown"]),
            ],
            start: (n: number) => ({
                display_name: { en: "Agent " + n },
                region: { en: "Area" },
                payment_method_keys: [],
                contact_action_id: UNLINKED,
                availability: "available",
            }),
        },
    };
    const kind = rows[v.kind];
    const fields = kind
        ? [
              f("records", "Rows", "array", {
                  one: "row",
                  item_fields: [...kind.item_fields, f("observed_at", "Correct on", "timestamp")],
                  start: (n: number, all: Data[]) => ({
                      id: uid(),
                      ...kind.start(n, all),
                      observed_at: now(),
                  }),
              }),
          ]
        : [
              f("fields", "Questions", "array", {
                  one: "question",
                  item_fields: [
                      text("label", "Question"),
                      choice("input_type", "Answer", [
                          "text",
                          "email",
                          "textarea",
                          "select",
                          "checkbox",
                      ]),
                      f("required", "Must be answered", "boolean", {
                          required: false,
                          default: false,
                      }),
                      {
                          key: "max_length",
                          label: "Longest answer, in letters",
                          type: "integer",
                          when: (field: Data) =>
                              ["text", "textarea", "email"].includes(field.input_type),
                      },
                      f("options", "Choices", "array", {
                          one: "choice",
                          when: (field: Data) => field.input_type === "select",
                          default: [],
                          item_fields: [text("label", "Choice"), f("key", "Short key")],
                          start: (n: number) => ({
                              key: "choice_" + n,
                              label: { en: "Choice " + n },
                          }),
                      }),
                      f("key", "Short key"),
                  ],
                  start: (n: number, all: Data[]) => {
                      while (all.some((field) => field.key === "question_" + n)) n++;
                      return {
                          key: "question_" + n,
                          label: { en: "Question " + n },
                          input_type: "text",
                      };
                  },
              }),
              text("success_message", "Message after sending"),
              f("privacy_action_id", "Privacy policy link", "action_ref"),
              f("retention_days", "Delete messages after, in days", "integer"),
          ];
    return (
        <>
            <Fields {...{ v, set, ctx, fields }} />
            {v.consent && (
                <Fields
                    fields={[text("label", "Consent text")]}
                    v={v.consent}
                    ctx={ctx}
                    set={(consent: Data) => set({ ...v, consent })}
                />
            )}
        </>
    );
}
