import { useEffect, useRef } from "react";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { bannerOptions } from "../banner-options";
import { Fields, Json, Select, Style } from "../fields";
import { LinkList } from "../links";
import { label, modules, type Data } from "../model";
import { ownLook } from "../design-options";
import { designGroup } from "../starter-content";
import {
    inspectorScope,
    inspectorTabs,
    ModuleBackdrop,
    ModuleBackground,
    navigationLayout,
    withBannerSelection,
    withModuleBackdrop,
    withModuleBackground,
    type InspectorTab,
} from "../studio-editor";
import { ModuleTypography } from "../typography-controls";
import { SizeMenu } from "./size-menu";
import { Button, Tabs } from "./ui";
import { describe, type Row } from "./tree";

/** The list of cards, slides or questions inside a section, when it has one. */
export function cardsOf(n: Data | undefined): { key?: string; cards: Data[]; limits: Data } {
    const family = modules.find((item) => item.type_key === n?.type_key);
    const field = family?.fields.find(
        (item: Data) =>
            item.type === "array" && item.item_fields?.some((child: Data) => child.key === "id"),
    );
    const key = designGroup(n?.type_key)?.collection || field?.key;
    const list = n?.content?.[key];
    return {
        key,
        cards: Array.isArray(list) ? list : [],
        limits: family?.fields.find((item: Data) => item.key === key)?.limits || {},
    };
}

const cardTitle = (card: Data, index: number) =>
    ["title", "label", "headline", "question", "name"]
        .map((key) => card[key]?.en)
        .find((value) => typeof value === "string" && value.trim()) || "Item " + (index + 1);

/** Change the layout of a section without leaving settings that contradict it. */
function withVariant(n: Data, variant: string): Data {
    if (!variant) return n;
    if (n.type_key === "icon_navigation") return { ...n, ...navigationLayout(variant, n.content) };
    const content = { ...n.content };
    if (content.banner_mode && variant !== designGroup(n.type_key)?.variant)
        content.banner_mode = false;
    if (variant === "single_open")
        content.initially_open_ids = (content.initially_open_ids || []).slice(0, 1);
    if (variant === "qr") content.show_qr = true;
    if (variant === "dismissible") content.dismissible = true;
    return { ...n, variant, content };
}

/** Apply edited fields, keeping layout, design and motion in step. */
function withContent(n: Data, content: Data, tab: InspectorTab): Data {
    if (n.type_key === "icon_navigation" && tab === "motion")
        return { ...n, ...navigationLayout(n.variant, content, "motion") };
    if (bannerOptions(n.type_key).length) return withBannerSelection(n, content);
    const design = designGroup(n.type_key);
    const redesigned =
        n.type_key !== "icon_navigation" &&
        design &&
        content.design_preset &&
        content.design_preset !== "standard" &&
        content.design_preset !== n.content.design_preset;
    return { ...n, content, ...(redesigned ? { variant: design.variant } : {}) };
}

function Showing({ n, set, ctx }: { n: Data; set: (next: Data) => void; ctx: Data }) {
    const all = ["mobile", "tablet", "desktop"];
    const list: string[] = n.visibility?.devices ?? all;
    const names: Data = { mobile: "Phone", tablet: "Tablet", desktop: "Desktop" };
    const put = (visibility: Data) => set({ ...n, visibility });
    return (
        <details>
            <summary>When and where it shows</summary>
            <fieldset>
                <legend>Show on</legend>
                {all.map((device) => (
                    <label key={device}>
                        <input
                            type="checkbox"
                            checked={list.includes(device)}
                            disabled={list.length === 1 && list.includes(device)}
                            onChange={(event) =>
                                put({
                                    ...n.visibility,
                                    devices: event.target.checked
                                        ? [...list, device]
                                        : list.filter((item) => item !== device),
                                })
                            }
                        />
                        {names[device]}
                    </label>
                ))}
            </fieldset>
            <Dates v={n.visibility || {}} set={put} ctx={ctx} />
        </details>
    );
}

export function Dates({ v, set, ctx }: { v: Data; set: (next: Data) => void; ctx: Data }) {
    return (
        <Fields
            fields={[
                { key: "enabled", label: "Visible", type: "boolean", default: true },
                { key: "starts_at", label: "Show from", type: "timestamp" },
                { key: "ends_at", label: "Show until", type: "timestamp" },
                {
                    key: "expiry_behavior",
                    label: "After the end",
                    type: "enum",
                    limits: { values: ["hide", "message"] },
                },
            ]}
            v={v}
            set={set}
            ctx={ctx}
        />
    );
}

/** Pages and sections fill the space on another website, which shows behind them. */
function BrandFrame({ style, set }: { style?: Data; set: (next: Data) => void }) {
    return (
        <label data-field="brand_frame">
            <input
                type="checkbox"
                checked={style?.brand_frame ?? false}
                onChange={(event) => {
                    const { brand_frame: _, ...rest } = style || {};
                    set(event.target.checked ? { ...rest, brand_frame: true } : rest);
                }}
            />
            <span>
                Keep the brand's width and background on websites
                <small>
                    Off: it fills the space on the website, and the website shows behind it.
                </small>
            </span>
        </label>
    );
}

/** Settings of the selected section, or of one card inside it. */
export function SectionSettings({
    row,
    ctx,
    tab,
    setTab,
    card,
    chooseCard,
    alone,
    set,
}: {
    row: Row;
    ctx: Data;
    tab: InspectorTab;
    setTab: (tab: InspectorTab) => void;
    card: string;
    chooseCard: (id: string) => void;
    /** A shared section, which can also stand on a website without a page. */
    alone?: boolean;
    set: (next: Data) => void;
}) {
    const { n } = row;
    const family = modules.find((item) => item.type_key === n.type_key);
    const design = designGroup(n.type_key);
    const { key, cards, limits } = cardsOf(n);
    const banner = n.content?.banner_mode === true;
    const navigation = n.type_key === "icon_navigation";
    const scope = (at: InspectorTab) => {
        if (!family) return { moduleOnly: false, chosenCard: undefined, activeFields: [] };
        const found = inspectorScope(
            family,
            at,
            key!,
            cards.find((item) => item.id === card),
            banner,
        );
        // Settings of one card appear when that card is chosen, not as a second list of cards.
        if (cards.length > 1 && !found.chosenCard && ["design", "motion", "more"].includes(at))
            found.activeFields = found.activeFields.filter((field: Data) => field.key !== key);
        // A slim bar and tickets have one look, and their icons move or stand still.
        if (ownLook(n))
            found.activeFields = found.activeFields.filter((field: Data) =>
                at === "motion"
                    ? field.key === "animation_style"
                    : !["design_preset", "image_treatment"].includes(field.key),
            );
        return found;
    };
    // Only offer tabs that have something in them for this section.
    const tabs = inspectorTabs.filter(
        ([at]) =>
            ["design", "more"].includes(at) ||
            (at === "size" ? n.kind === "module" : scope(at).activeFields.length > 0),
    );
    const open = tabs.some(([at]) => at === tab) ? tab : tabs[0][0];
    const { moduleOnly, chosenCard, activeFields } = scope(open);

    // A new link belongs to the section and to the field that uses it: one change.
    const added = useRef<Data | null>(null);
    const latest = useRef(n);
    latest.current = n;
    const changeContent = (content: Data) => {
        const next = withContent(latest.current, content, open);
        const link = added.current;
        added.current = null;
        if (!link) return set(next);
        const links: Data[] = next.actions || [];
        set({
            ...next,
            actions: links.some((item) => item.id === link.id)
                ? links.map((item) => (item.id === link.id ? link : item))
                : [...links, link],
        });
    };
    const fx: Data = {
        ...ctx,
        node: n,
        selectedCard: card,
        chooseCard,
        inspectorTab: open,
        putAction: (link: Data) => {
            added.current = link;
        },
    };
    const content =
        navigation && open === "motion"
            ? navigationLayout(n.variant, n.content).content
            : n.content;
    const shared = ctx.modules.find((item: Data) => item.id === n.shared_module_id);

    if (n.kind === "feature_widget")
        return (
            <>
                <header className="k-inspector-head">
                    <h2>{describe(n).name}</h2>
                </header>
                <div className="k-form k-inspector-body">
                    <p>
                        Here you only choose where it sits. The features and their order are edited
                        in Features, and every page that has it follows. It shows while the promo
                        widget has a code, a countdown or a holiday wish, and hides while that one
                        explains the feature itself.
                    </p>
                    <Button onClick={() => ctx.promo("features")}>Open Features</Button>
                </div>
            </>
        );
    if (n.kind === "winners_widget")
        return (
            <>
                <header className="k-inspector-head">
                    <h2>{describe(n).name}</h2>
                </header>
                <div className="k-form k-inspector-body">
                    <p>
                        Here you only choose where it sits, and you see an example. On your website
                        it shows the daily and the monthly winners of your Fast Games, which the
                        Website script reads there. Without a list it takes no room.
                    </p>
                    <Button onClick={() => ctx.promo("promo/embed")}>Open Embed codes</Button>
                </div>
            </>
        );
    if (n.kind === "promo_widget")
        return (
            <>
                <header className="k-inspector-head">
                    <h2>{describe(n).name}</h2>
                </header>
                <div className="k-form k-inspector-body">
                    <p>
                        Here you only choose where it sits. Its codes, words and colors are edited
                        in Promo codes, and every page that has it follows.
                    </p>
                    <Button onClick={() => ctx.promo()}>Open Promo codes</Button>
                </div>
            </>
        );
    return (
        <>
            <header className="k-inspector-head">
                {chosenCard && (
                    <button type="button" className="k-link" onClick={() => chooseCard("")}>
                        <ArrowLeft size={14} /> {describe(n).name}
                    </button>
                )}
                <h2>
                    {chosenCard
                        ? cardTitle(chosenCard, cards.indexOf(chosenCard))
                        : describe(n).name}
                </h2>
            </header>
            <Tabs label="Section settings" items={tabs} active={open} set={setTab} />
            <fieldset disabled={!ctx.edit} className="k-form k-inspector-body">
                {open === "size" && <SizeMenu key={"size-" + n.id} n={n} ctx={ctx} set={set} />}
                {cards.length > 1 && !moduleOnly && open !== "size" && (
                    <label className="k-cards">
                        Editing
                        <select value={card} onChange={(event) => chooseCard(event.target.value)}>
                            <option value="">Whole section ({cards.length} items)</option>
                            {cards.map((item, index) => (
                                <option key={item.id || index} value={item.id}>
                                    {index + 1}. {cardTitle(item, index)}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {chosenCard && open === "content" && (
                    <div className="k-inline">
                        <Button
                            icon={Copy}
                            disabled={cards.length >= (limits.max_items || 100)}
                            onClick={() => {
                                const made = {
                                    ...structuredClone(chosenCard),
                                    id: crypto.randomUUID(),
                                };
                                const at = cards.indexOf(chosenCard) + 1;
                                changeContent({
                                    ...n.content,
                                    [key!]: [...cards.slice(0, at), made, ...cards.slice(at)],
                                });
                                chooseCard(made.id);
                            }}
                        >
                            Duplicate card
                        </Button>
                        <Button
                            icon={Trash2}
                            disabled={cards.length <= (limits.min_items || 0)}
                            onClick={() => {
                                changeContent({
                                    ...n.content,
                                    [key!]: cards.filter((item) => item.id !== chosenCard.id),
                                });
                                chooseCard("");
                            }}
                        >
                            Remove card
                        </Button>
                    </div>
                )}
                {family && open !== "size" && (
                    <>
                        {open === "design" && !chosenCard && (
                            <Select
                                title="Layout"
                                value={n.variant}
                                emptyLabel={null}
                                items={family.variants.map((item: Data) => ({
                                    id: item.key,
                                    name: item.label,
                                }))}
                                onChange={(variant: string) => set(withVariant(n, variant))}
                            />
                        )}
                        {open === "design" && navigation && n.content.autoplay && (
                            <small>Grid and Pill layouts turn off auto slide.</small>
                        )}
                        <Fields
                            fields={activeFields}
                            v={content}
                            set={changeContent}
                            ctx={fx}
                            prefix=""
                        />
                        {open === "motion" && !chosenCard && (
                            <ModuleBackdrop
                                name={n.style?.backdrop}
                                set={(name) => set(withModuleBackdrop(n, name))}
                            />
                        )}
                        {open === "design" && (
                            <>
                                {chosenCard && (
                                    <small>
                                        Background and text styles apply to the whole section.
                                    </small>
                                )}
                                <ModuleBackground
                                    key={n.id}
                                    color={n.style?.background_color}
                                    set={(color) => set(withModuleBackground(n, color))}
                                />
                                {alone && !chosenCard && (
                                    <BrandFrame
                                        style={n.style}
                                        set={(style) => set({ ...n, style })}
                                    />
                                )}
                                <ModuleTypography key={"type-" + n.id} module={n} set={set} />
                                {!chosenCard && (
                                    <Style v={n} set={set} ctx={{ ...fx, node: true }} />
                                )}
                            </>
                        )}
                        {open === "more" && !chosenCard && (
                            <>
                                {n.kind === "module" && (
                                    <details>
                                        <summary>Links in this section</summary>
                                        <LinkList
                                            actions={n.actions ?? []}
                                            ctx={fx}
                                            set={(actions) => set({ ...n, actions })}
                                        />
                                    </details>
                                )}
                                <Showing n={n} set={set} ctx={fx} />
                                {n.data_source && (
                                    <details>
                                        <summary>When the data is old</summary>
                                        <Fields
                                            fields={[
                                                {
                                                    key: "max_stale_seconds",
                                                    label: "Old after (seconds)",
                                                    type: "integer",
                                                },
                                                {
                                                    key: "failure_mode",
                                                    label: "Then",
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
                                            set={(data_source: Data) => set({ ...n, data_source })}
                                            ctx={fx}
                                        />
                                    </details>
                                )}
                                <details>
                                    <summary>Accessibility</summary>
                                    <Fields
                                        fields={[
                                            { key: "label", type: "localized_string" },
                                            { key: "description", type: "localized_string" },
                                            { key: "heading_level", type: "integer" },
                                        ]}
                                        v={n.accessibility || {}}
                                        set={(accessibility: Data) => set({ ...n, accessibility })}
                                        ctx={fx}
                                    />
                                </details>
                            </>
                        )}
                    </>
                )}
                {n.kind === "shared_module" && open === "design" && (
                    <>
                        <p>
                            This is the shared section “{shared?.name || "…"}”. A change to it shows
                            on every page that uses it.
                        </p>
                        <Button
                            onClick={() => ctx.open({ kind: "modules", id: n.shared_module_id })}
                        >
                            Open the shared section
                        </Button>
                        <Select
                            title="Updates"
                            emptyLabel={null}
                            items={[
                                { id: "follow", name: "Follow the shared section" },
                                ...(shared?.published_revision || n.mode === "pinned"
                                    ? [{ id: "pinned", name: "Keep the version of today" }]
                                    : []),
                            ]}
                            value={n.mode}
                            onChange={(mode: string) =>
                                set({
                                    ...n,
                                    mode,
                                    revision_id:
                                        mode === "pinned" ? shared?.published_revision : undefined,
                                })
                            }
                        />
                    </>
                )}
                {n.layout && open === "design" && (
                    <Fields
                        fields={["height", "gap", "columns", "padding"].map((name) => ({
                            key: name,
                            type: "integer",
                        }))}
                        v={n.layout}
                        set={(layout: Data) => set({ ...n, layout })}
                        ctx={fx}
                    />
                )}
                {open === "more" && !chosenCard && (
                    <Json value={n} set={set} title={"All fields of this " + label(n.kind)} />
                )}
            </fieldset>
        </>
    );
}

/** Settings of the page itself: name, sharing, footer and look. */
export function PageSettings({
    item,
    ctx,
    edit,
}: {
    item: Data;
    ctx: Data;
    edit: (next: Data) => void;
}) {
    const d = item.document;
    const { kind } = item;
    const set = (document: Data) => edit({ ...item, document });
    const settings = (next: Data) => set({ ...d, settings: { ...d.settings, ...next } });
    const delivery = d.settings.delivery || {};
    const page = kind === "pages" || kind === "templates";
    const choice = (key: string, title: string, note: string, fallback: boolean) => (
        <label data-field={"delivery." + key}>
            <input
                type="checkbox"
                checked={delivery[key] ?? fallback}
                onChange={(event) =>
                    settings({ delivery: { ...delivery, [key]: event.target.checked } })
                }
            />
            <span>
                {title}
                <small>{note}</small>
            </span>
        </label>
    );
    return (
        <>
            <header className="k-inspector-head">
                <h2>
                    {kind === "pages" ? "Page settings" : label(kind.slice(0, -1)) + " settings"}
                </h2>
                <p>Click a section on the page to change it.</p>
            </header>
            <fieldset disabled={!ctx.edit} className="k-form k-inspector-body">
                <Fields
                    fields={[
                        { key: "title", label: "Title", type: "localized_string" },
                        { key: "max_width", label: "Widest size in pixels", type: "integer" },
                    ]}
                    v={d.settings}
                    set={(next: Data) => set({ ...d, settings: next })}
                    ctx={ctx}
                />
                {page && (
                    <BrandFrame
                        style={d.settings.theme_overrides}
                        set={(theme_overrides) => settings({ theme_overrides })}
                    />
                )}
                {d.footer && kind !== "footers" && (
                    <>
                        <Select
                            title="Footer"
                            path="footer.mode"
                            emptyLabel={null}
                            value={d.footer.mode}
                            items={[
                                { id: "brand_default", name: "Standard footer of the brand" },
                                { id: "selected", name: "Another footer" },
                                { id: "none", name: "No footer" },
                            ]}
                            onChange={(mode: string) => set({ ...d, footer: { mode } })}
                        />
                        {d.footer.mode === "selected" && (
                            <>
                                {ctx.footersSearch}
                                <Select
                                    title="Which footer"
                                    path="footer.footer_id"
                                    items={ctx.footers}
                                    value={d.footer.footer_id}
                                    onChange={(footer_id: string) =>
                                        set({ ...d, footer: { mode: "selected", footer_id } })
                                    }
                                />
                            </>
                        )}
                    </>
                )}
                {page && (
                    <>
                        <details>
                            <summary>Search engines and sharing</summary>
                            <Fields
                                fields={[
                                    {
                                        key: "title",
                                        label: "Title in search results",
                                        type: "localized_string",
                                        limits: { max_chars: 120 },
                                    },
                                    {
                                        key: "description",
                                        label: "Short description",
                                        type: "localized_string",
                                        limits: { max_chars: 320 },
                                    },
                                ]}
                                v={d.settings.metadata || {}}
                                prefix="metadata."
                                ctx={ctx}
                                set={(metadata: Data) => settings({ metadata })}
                            />
                            {choice(
                                "robots_index",
                                "Show in search engines",
                                "Off keeps the page out of Google.",
                                false,
                            )}
                        </details>
                        <details>
                            <summary>Where the page works</summary>
                            {choice(
                                "embed",
                                "On websites, with the script",
                                "The one-line script and the plain frame.",
                                true,
                            )}
                            {choice(
                                "standalone",
                                "At its own link",
                                "The direct link of the page.",
                                true,
                            )}
                        </details>
                        <details>
                            <summary>Show only between dates</summary>
                            <Dates
                                v={d.settings.visibility || {}}
                                set={(visibility) => settings({ visibility })}
                                ctx={ctx}
                            />
                        </details>
                    </>
                )}
                <Style
                    v={{ style: d.settings.theme_overrides }}
                    ctx={ctx}
                    set={(next: Data) => settings({ theme_overrides: next.style })}
                />
                <details>
                    <summary>Advanced</summary>
                    {kind === "pages" && (
                        <label data-field="slug">
                            Short name for the API
                            <input
                                value={item.slug || ""}
                                onChange={(event) => edit({ ...item, slug: event.target.value })}
                            />
                        </label>
                    )}
                    <Json value={d} set={set} title="All fields of the page" />
                </details>
            </fieldset>
        </>
    );
}

/** Move to the field that a check complained about. */
export function useLocate(ready: unknown) {
    const wanted = useRef<string[] | null>(null);
    useEffect(() => {
        const path = wanted.current;
        if (!path) return;
        const frame = requestAnimationFrame(() => {
            const panel = document.querySelector(".k-inspector");
            if (!panel) return;
            wanted.current = null;
            const rest = [...path];
            let field: HTMLElement | null = null;
            while (rest.length && !field) {
                field = panel.querySelector(`[data-field="${CSS.escape(rest.join("."))}"]`);
                rest.pop();
            }
            const input = field?.matches("input,textarea,select")
                ? field
                : field?.querySelector<HTMLElement>(
                      "[contenteditable],input,textarea,select,button",
                  ) || panel.querySelector<HTMLElement>("input,textarea,select");
            for (let p = input?.parentElement; p; p = p.parentElement)
                if (p instanceof HTMLDetailsElement) p.open = true;
            input?.focus();
            input?.scrollIntoView({ block: "center" });
        });
        return () => cancelAnimationFrame(frame);
    }, [ready]);
    return wanted;
}
