import { accountUrl } from "./account-context";
import { useReferences, useChoices, Choices } from "./choices";
import { Destinations } from "./destinations";
import { TranslationReview } from "./translation-review";
import { useState, useEffect, useRef, useMemo } from "react";
import { api, label, copy, node, modules, type Data } from "./model";
import { Records, Fields, Json, Select, Style } from "./fields";
import { Page } from "./render";
import { ModulePicker, CustomizationList } from "./module-picker";
import { designGroup } from "./starter-content";
import { bannerOptions } from "./banner-options";
import { ModuleTypography } from "./typography-controls";
import {
    EditableCanvas,
    fieldTab,
    inspectorScope,
    navigationLayout,
    ModuleBackground,
    withBannerSelection,
    withModuleBackground,
    inspectorTabs,
    writeInline,
    type InlineField,
    type InspectorTab,
} from "./studio-editor";
import "./studio-editor.css";
import {
    ChevronUp,
    ChevronDown,
    Trash2,
    Copy,
    Undo2,
    Redo2,
    Monitor,
    Tablet,
    Smartphone,
    Maximize2,
    MousePointer2,
    SlidersHorizontal,
    Layers3,
    Plus,
    Eye,
    EyeOff,
    Check,
    X,
    Save,
    ChevronLeft,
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
function BrandTypography({ theme, set }: Data) {
    const [fonts, setFonts] = useState((theme.font_family || []).join(", "));
    const [error, setError] = useState("");
    useEffect(() => {
        setFonts((theme.font_family || []).join(", "));
        setError("");
    }, [theme.font_family]);
    function applyFonts(input: HTMLTextAreaElement) {
        const values = input.value
            .split(/[,\r\n]/)
            .map((value) => value.trim())
            .filter(Boolean);
        if (
            values.length < 1 ||
            values.length > 8 ||
            values.some(
                (value) =>
                    value.length > 80 ||
                    !/^[A-Za-z][A-Za-z0-9 -]*$/.test(value),
            )
        ) {
            const message =
                "Font changes were not applied. Enter one to eight font names, using letters, numbers, spaces or hyphens; each name must start with a letter and contain at most 80 characters.";
            setError(message);
            input.setCustomValidity(message);
            return;
        }
        input.setCustomValidity("");
        setError("");
        if (JSON.stringify(values) !== JSON.stringify(theme.font_family))
            set({ ...theme, font_family: values });
    }
    return (
        <fieldset>
            <legend>Typography & page width</legend>
            <label>
                Font family stack
                <textarea
                    aria-label="Font family stack"
                    aria-describedby="studio-font-family-help"
                    aria-invalid={!!error}
                    data-field="theme.font_family"
                    rows={3}
                    maxLength={648}
                    value={fonts}
                    onChange={(event) => {
                        setFonts(event.target.value);
                        setError("");
                        event.currentTarget.setCustomValidity("");
                    }}
                    onBlur={(event) => applyFonts(event.currentTarget)}
                    onKeyDown={(event) => {
                        if (
                            (event.ctrlKey || event.metaKey) &&
                            event.key.toLowerCase() === "s"
                        )
                            event.currentTarget.blur();
                    }}
                />
            </label>
            <p id="studio-font-family-help" className="studio-setting-hint">
                Enter font names in fallback order, separated by commas or new
                lines. Use installed or bundled fonts; this field does not
                upload fonts.
            </p>
            {error && <p role="alert">{error}</p>}
            <label>
                Maximum content width (px)
                <input
                    aria-label="Maximum content width (px)"
                    data-field="theme.max_content_width_px"
                    type="number"
                    required
                    min={320}
                    max={1920}
                    step={1}
                    value={theme.max_content_width_px ?? ""}
                    onChange={(event) =>
                        set({
                            ...theme,
                            max_content_width_px:
                                event.target.value === ""
                                    ? undefined
                                    : Number(event.target.value),
                        })
                    }
                />
            </label>
            <p className="studio-setting-hint">
                320–1920 pixels. Individual pages can retain their own width
                override.
            </p>
            <label>
                Corner radius
                <select
                    aria-label="Corner radius"
                    data-field="theme.corner_radius_px"
                    value={theme.corner_radius_px ?? ""}
                    onChange={(event) => {
                        const next = { ...theme };
                        if (event.target.value === "")
                            delete next.corner_radius_px;
                        else next.corner_radius_px = Number(event.target.value);
                        set(next);
                    }}
                >
                    <option value="">Use existing defaults</option>
                    <option value="0">Square · 0 px</option>
                    <option value="8">8 px</option>
                    <option value="16">16 px</option>
                    <option value="24">24 px</option>
                </select>
            </label>
            <p className="studio-setting-hint">
                Set the default for ordinary module surfaces. A module's own
                corner setting takes precedence.
            </p>
        </fieldset>
    );
}

const brandTabs = [
    ["colors", "Colors"],
    ["typography", "Typography"],
    ["logo", "Logo"],
    ["languages", "Languages"],
    ["footer", "Footer"],
    ["advanced", "Advanced"],
] as const;

function BrandThemePreview({ settings, snapshot, lang, footer }: Data) {
    const samples = useMemo(() => {
        const hero = node("hero", "image_right");
        hero.content.headline = {
            en: "Your brand. Every detail.",
            am: "የእርስዎ ምርት። በሁሉም ዝርዝር።",
        };
        hero.content.badge = { en: "LIVE THEME PREVIEW", am: "የገጽታ ቅድመ እይታ" };
        hero.content.body = {
            en: "Colors and typography come together across your pages.",
            am: "ቀለሞችና የፊደል አቀራረብ በገጾችዎ ሁሉ ይታያሉ።",
        };
        hero.content.buttons = [
            {
                id: "theme-preview-button",
                action: "theme-preview",
                label: { en: "Explore the sample", am: "ናሙናውን ይመልከቱ" },
                treatment: "primary",
            },
        ];
        hero.actions = [
            {
                id: "theme-preview",
                type: "open_url",
                payload: { url: "https://example.invalid/studio-preview" },
            },
        ];
        const copy = node("rich_text", "plain");
        copy.content.heading = {
            en: "One identity. Every page.",
            am: "አንድ ማንነት። በሁሉም ገጽ።",
        };
        copy.content.body = {
            en: {
                type: "doc",
                children: [
                    {
                        type: "paragraph",
                        children: [
                            {
                                type: "text",
                                text: "A sample paragraph helps you compare text, background, width and your font fallback stack.",
                            },
                        ],
                    },
                ],
            },
            am: {
                type: "doc",
                children: [
                    {
                        type: "paragraph",
                        children: [
                            {
                                type: "text",
                                text: "ይህ ናሙና ጽሑፍ ቀለም፣ ስፋትና የፊደል አቀራረብን ለማየት ይረዳል።",
                            },
                        ],
                    },
                ],
            },
        };
        return [hero, copy];
    }, []);
    const colors = settings.theme.colors;
    const logo = settings.theme.logo;
    const logoVariant = logo && snapshot.media?.[logo.asset_id]?.at(-1);
    return (
        <section
            className="studio-brand-preview"
            aria-label="Live brand preview"
        >
            <header>
                <div>
                    <small>YOUR BRAND, IN CONTEXT</small>
                    <h3>Live theme preview</h3>
                </div>
                <span className="studio-brand-preview-live">
                    <span />
                    Draft
                </span>
            </header>
            <div className="studio-brand-preview-browser">
                {logoVariant ? (
                    <img
                        className="studio-brand-preview-logo"
                        src={accountUrl(
                            "/media/" + logo.asset_id + "/" + logoVariant.file,
                        )}
                        alt={
                            logo.decorative
                                ? ""
                                : logo.alt?.[lang] || "Brand logo preview"
                        }
                    />
                ) : (
                    <span aria-hidden="true">● ● ●</span>
                )}
                <small>Your website</small>
                <span>{lang.toUpperCase()}</span>
            </div>
            <div
                className="studio-brand-preview-stage"
                onClickCapture={(event) => {
                    if ((event.target as HTMLElement).closest("a"))
                        event.preventDefault();
                }}
                onSubmitCapture={(event) => event.preventDefault()}
            >
                <Page
                    lang={lang}
                    select={() => {}}
                    snapshot={{
                        ...snapshot,
                        settings,
                        document: {
                            locales: settings.locales,
                            default_locale: settings.default_locale,
                            nodes: samples,
                            footer: {
                                mode: settings.default_footer_id
                                    ? "brand_default"
                                    : "none",
                            },
                        },
                        footer,
                    }}
                />
            </div>
            <div className="studio-brand-preview-specs">
                <div>
                    <small>FONT STACK</small>
                    <strong>
                        {settings.theme.font_family?.join(", ") ||
                            "Not configured"}
                    </strong>
                </div>
                <div>
                    <small>CONTENT WIDTH</small>
                    <strong>
                        {settings.theme.max_content_width_px || "—"} px maximum
                    </strong>
                </div>
            </div>
            <div className="studio-brand-preview-swatches">
                {[
                    ["background", "Background"],
                    ["surface", "Surface"],
                    ["primary", "Primary"],
                    ["text", "Text"],
                ].map(([key, name]) => (
                    <div key={key}>
                        <span style={{ backgroundColor: colors[key] }} />
                        <small>{name}</small>
                        <code>{colors[key]}</code>
                    </div>
                ))}
            </div>
            <p className="studio-setting-hint">
                Preview your draft settings here. Your published pages change
                after review and publication.
            </p>
        </section>
    );
}

const isPageEditor = (document: Data, single: boolean) =>
    Array.isArray(document.nodes) || single;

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
        [width, size] = useState(0),
        [filter, search] = useState(""),
        [selected, select] = useState(initial.document.nodes?.[0]?.id || ""),
        [selectedCard, chooseCard] = useState(""),
        [inspectorTab, setInspectorTab] = useState<InspectorTab>("content"),
        [brandTab, setBrandTab] = useState("colors"),
        [leftTab, setLeftTab] = useState("layers"),
        [mobilePanel, setMobilePanel] = useState(""),
        [canvasMode, setCanvasMode] = useState("edit"),
        [status, state] = useState("Saved"),
        [retry, again] = useState(0);
    const saved = useRef(initial),
        current = useRef(item),
        busy = useRef(false),
        manualSave = useRef(false),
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
        if (saved.current === item || status === "Saved") {
            manualSave.current = false;
            return;
        }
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
        if (
            ctx.workspace?.preferences?.autosave === false &&
            !manualSave.current
        )
            return () => window.removeEventListener("beforeunload", before);
        const t = setTimeout(
            async () => {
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
                        const latest = await api(path + "/draft").catch(
                            () => null,
                        );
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
            },
            manualSave.current ? 0 : 2000,
        );
        manualSave.current = false;
        return () => {
            clearTimeout(t);
            window.removeEventListener("beforeunload", before);
        };
    }, [
        item,
        retry,
        status === "Saved",
        ctx.edit,
        ctx.workspace?.preferences?.autosave,
    ]);
    const requestSave = () => {
        const active = document.activeElement as HTMLElement;
        if (active?.isContentEditable) active.blur();
        manualSave.current = true;
        if (status.startsWith("Error")) state("Pending");
        again((value) => value + 1);
    };
    useEffect(() => {
        const handler = (event: KeyboardEvent) => {
            const control = event.ctrlKey || event.metaKey;
            const typing = (event.target as HTMLElement)?.closest(
                "input,textarea,select,[contenteditable]",
            );
            if (control && event.key.toLowerCase() === "s") {
                event.preventDefault();
                requestSave();
            }
            if (
                control &&
                event.key.toLowerCase() === "z" &&
                !typing &&
                ctx.edit
            ) {
                event.preventDefault();
                const source = event.shiftKey ? redo.current : undo.current;
                const destination = event.shiftKey
                    ? undo.current
                    : redo.current;
                if (source.length) {
                    destination.push(current.current);
                    update(source.pop()!);
                }
            }
            if (event.key === "Escape" && !typing) setMobilePanel("");
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [ctx.edit, status]);
    useEffect(() => {
        const beforeNavigate = (event: Event) => {
            const active = document.activeElement as HTMLElement;
            if (active?.isContentEditable) active.blur();
            const value = current.current;
            const dirty =
                value.document !== saved.current.document ||
                value.name !== saved.current.name ||
                value.slug !== saved.current.slug;
            if (
                (dirty || busy.current || status.startsWith("Error")) &&
                !confirm(
                    "Leave this editor? Unsaved changes will be discarded. Choose Cancel to save or keep a tab recovery copy first.",
                )
            )
                event.preventDefault();
        };
        window.addEventListener("studio:before-navigate", beforeNavigate);
        return () =>
            window.removeEventListener(
                "studio:before-navigate",
                beforeNavigate,
            );
    }, [status]);
    const nodes: Data[] = useMemo(
        () => (single ? [d] : d.nodes || []),
        [single, d],
    );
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
    const inspect = (id: string, cardId?: string, tab?: InspectorTab) => {
        if (id !== selected) chooseCard(cardId || "");
        else if (cardId !== undefined) chooseCard(cardId);
        select(id);
        if (tab) setInspectorTab(tab);
    };
    const selectLayer = (id: string) => {
        inspect(id, "");
        setMobilePanel("");
    };
    const cardCollection =
        design?.collection ||
        m?.fields?.find(
            (field: Data) =>
                field.type === "array" &&
                field.item_fields?.some((item: Data) => item.key === "id"),
        )?.key;
    const cards: Data[] = Array.isArray(n?.content?.[cardCollection])
        ? n.content[cardCollection]
        : [];
    const navigation = n?.type_key === "icon_navigation";
    const banner = n?.content?.banner_mode === true;
    const { moduleOnly, chosenCard, activeFields } = m
        ? inspectorScope(
              m,
              inspectorTab,
              cardCollection,
              cards.find((card: Data) => card.id === selectedCard),
              banner,
          )
        : { moduleOnly: false, chosenCard: undefined, activeFields: [] };
    const cardTitle = (card: Data, index: number) =>
        card.title?.[lang] ||
        card.label?.[lang] ||
        card.headline?.[lang] ||
        card.question?.[lang] ||
        card.name?.[lang] ||
        `Item ${index + 1}`;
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
    const changeVariant = (variant: string) => {
        if (!variant) return;
        if (navigation) {
            replace({ ...n, ...navigationLayout(variant, n.content) });
            return;
        }
        const content = { ...n.content };
        if (banner && variant !== design?.variant) content.banner_mode = false;
        if (variant === "single_open")
            content.initially_open_ids = (
                content.initially_open_ids || []
            ).slice(0, 1);
        if (variant === "qr") content.show_qr = true;
        if (variant === "dismissible") content.dismissible = true;
        replace({ ...n, variant, content });
    };
    const navigationMotion = navigation && inspectorTab === "motion";
    // Legacy Grid/Pill drafts may carry an inactive autoplay flag. Show the
    // effective value so only switching on Auto slide changes the layout.
    const inspectorContent = navigationMotion
        ? navigationLayout(n.variant, n.content).content
        : n?.content;
    const changeContent = (content: Data) => {
        if (navigationMotion) {
            replace({
                ...n,
                ...navigationLayout(n.variant, content, "motion"),
            });
            return;
        }
        if (bannerOptions(n.type_key).length) {
            replace(withBannerSelection(n, content));
            return;
        }
        const changeLayout =
            !navigation &&
            design &&
            content.design_preset &&
            content.design_preset !== "standard" &&
            content.design_preset !== n.content.design_preset;
        replace({
            ...n,
            content,
            ...(changeLayout ? { variant: design.variant } : {}),
        });
    };
    const add = (v: Data) => {
        modify(n?.children ? n.id : "", (a) => [...a, v]);
        inspect(v.id, "", "content");
        setLeftTab("layers");
        setMobilePanel("");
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
        chooseCard("");
        setInspectorTab("more");
        if (kind === "settings") {
            if (parts[0] === "theme" && parts[1] === "colors")
                setBrandTab("colors");
            else if (
                parts[0] === "theme" &&
                [
                    "font_family",
                    "max_content_width_px",
                    "corner_radius_px",
                ].includes(parts[1])
            )
                setBrandTab("typography");
            else if (parts[0] === "theme" && parts[1] === "logo")
                setBrandTab("logo");
            else if (["locales", "default_locale"].includes(parts[0]))
                setBrandTab("languages");
            else if (parts[0] === "default_footer_id") setBrandTab("footer");
            else setBrandTab("advanced");
        }
        setMobilePanel("inspector");
        const locatedNode = all.find((row) => row.n.id === nodeId)?.n;
        const locatedFields = modules.find(
            (family) => family.type_key === locatedNode?.type_key,
        )?.fields;
        if (
            locatedFields &&
            parts[0] === "style" &&
            ["background_color", "typography"].includes(parts[1])
        )
            setInspectorTab("design");
        if (parts[0] === "content" && locatedFields) {
            let fields = locatedFields;
            for (let at = 1; at < parts.length; at++) {
                const field = fields.find(
                    (candidate: Data) => candidate.key === parts[at],
                );
                if (!field) continue;
                if (field.type === "array" && field.item_fields) {
                    fields = field.item_fields;
                    at++;
                } else {
                    setInspectorTab(fieldTab(field));
                    break;
                }
            }
        }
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
        studio: isPageEditor(d, single),
        selectedCard,
        chooseCard,
        inspectorTab,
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
        <div
            className={
                "editor studio-visual-editor" +
                (canvasMode === "preview" ? " canvas-preview-mode" : "")
            }
            data-mobile-panel={mobilePanel}
        >
            <header className="studio-editor-header">
                {selectedRefs.error && (
                    <span role="alert">{selectedRefs.error}</span>
                )}
                <button
                    aria-label={"Back to " + label(kind)}
                    onClick={() => {
                        const active = document.activeElement as HTMLElement;
                        if (active?.isContentEditable) active.blur();
                        close();
                    }}
                >
                    <ChevronLeft /> <span>{label(kind)}</span>
                </button>
                <strong className="studio-editor-name">
                    <span>Editing / {label(kind)}</span>
                    {item.name}
                </strong>
                <small
                    role="status"
                    className={
                        "studio-save-state " +
                        (status.startsWith("Error") ? "error" : "")
                    }
                >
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
                                    close(true);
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
                        <button disabled={offline} onClick={requestSave}>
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
                                            close(true);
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
                                    close(true);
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
                {ctx.edit && (
                    <button
                        className="studio-save-button"
                        disabled={
                            offline ||
                            status === "Saved" ||
                            status === "Saving…"
                        }
                        onClick={requestSave}
                        title="Save · Ctrl or Command S"
                    >
                        <Save />
                        <span>Save</span>
                    </button>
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
                        <a
                            target="_blank"
                            rel="noopener"
                            href={accountUrl(grant.url)}
                        >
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
            {isPage && (
                <div className="studio-editor-toolbar">
                    <div className="studio-mobile-tools">
                        <button
                            onClick={() =>
                                setMobilePanel(
                                    mobilePanel === "layers" ? "" : "layers",
                                )
                            }
                            aria-label="Page outline"
                        >
                            <Layers3 />
                        </button>
                        <button
                            onClick={() => {
                                setLeftTab("library");
                                setMobilePanel("layers");
                            }}
                            aria-label="Add a module"
                        >
                            <Plus />
                        </button>
                        <button
                            onClick={() =>
                                setMobilePanel(
                                    mobilePanel === "inspector"
                                        ? ""
                                        : "inspector",
                                )
                            }
                            aria-label="Selected item settings"
                        >
                            <SlidersHorizontal />
                        </button>
                    </div>
                    <span className="studio-canvas-path">
                        {item.name}{" "}
                        <span>/ {lang === "am" ? "አማርኛ" : "English"}</span>
                    </span>
                    <div
                        className="studio-device-switch"
                        aria-label="Canvas size"
                    >
                        {[
                            [0, "Fit", Maximize2],
                            [1440, "Desktop", Monitor],
                            [768, "Tablet", Tablet],
                            [390, "Mobile", Smartphone],
                        ].map(([value, text, Icon]: any) => (
                            <button
                                key={value}
                                aria-label={text + " preview"}
                                aria-pressed={width === value}
                                className={width === value ? "active" : ""}
                                onClick={() => size(value)}
                            >
                                <Icon />
                                <span>{text}</span>
                            </button>
                        ))}
                    </div>
                    <select
                        aria-label="Width"
                        value={width}
                        onChange={(event) => size(+event.target.value)}
                    >
                        <option value={0}>Fit canvas</option>
                        {[320, 360, 390, 430, 768, 1024, 1440].map((w) => (
                            <option key={w} value={w}>
                                {w} px
                            </option>
                        ))}
                    </select>
                    <button
                        className="studio-interaction-toggle"
                        aria-label={
                            canvasMode === "edit"
                                ? "Try interactions"
                                : "Edit page"
                        }
                        aria-pressed={canvasMode === "preview"}
                        onClick={() =>
                            setCanvasMode(
                                canvasMode === "edit" ? "preview" : "edit",
                            )
                        }
                    >
                        {canvasMode === "edit" ? <Eye /> : <MousePointer2 />}
                        <span>
                            {canvasMode === "edit"
                                ? "Try interactions"
                                : "Edit page"}
                        </span>
                    </button>
                </div>
            )}
            <div
                className={
                    isPage
                        ? "workspace"
                        : kind === "settings"
                          ? "settings studio-brand-settings"
                          : "settings"
                }
            >
                {isPage && (
                    <>
                        <aside className="studio-outline">
                            <div className="studio-panel-heading">
                                <div>
                                    <small>YOUR WORKSPACE</small>
                                    <h3>
                                        {single ? "Module" : "Page sections"}
                                    </h3>
                                </div>
                                <button
                                    className="studio-panel-close"
                                    aria-label="Close page sections"
                                    onClick={() => setMobilePanel("")}
                                >
                                    <X />
                                </button>
                            </div>
                            <div className="studio-left-tabs">
                                <button
                                    className={
                                        leftTab === "layers" ? "active" : ""
                                    }
                                    onClick={() => setLeftTab("layers")}
                                >
                                    <Layers3 /> Layers
                                </button>
                                {ctx.edit && (!single || n?.children) && (
                                    <button
                                        className={
                                            leftTab === "library"
                                                ? "active"
                                                : ""
                                        }
                                        onClick={() => setLeftTab("library")}
                                    >
                                        <Plus /> Add modules
                                    </button>
                                )}
                            </div>
                            <div
                                hidden={leftTab !== "layers"}
                                className="studio-layer-list"
                            >
                                {!single && (
                                    <button
                                        className="studio-page-settings"
                                        onClick={() => {
                                            selectLayer("");
                                            setInspectorTab("content");
                                            setMobilePanel("inspector");
                                        }}
                                    >
                                        <SlidersHorizontal /> Page settings
                                    </button>
                                )}
                                {all.map((t) => (
                                    <div
                                        key={t.n.id}
                                        style={{ paddingLeft: t.depth * 10 }}
                                        className={
                                            "line " +
                                            (n === t.n ? "active" : "")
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
                                        <button
                                            onClick={() => selectLayer(t.n.id)}
                                        >
                                            {label(t.n.type_key || t.n.kind)}
                                        </button>
                                        {ctx.edit && !single && (
                                            <>
                                                <button
                                                    title="Move up"
                                                    disabled={!t.i}
                                                    onClick={() =>
                                                        move(t, t.i - 1)
                                                    }
                                                >
                                                    <ChevronUp />
                                                </button>
                                                <button
                                                    title="Move down"
                                                    disabled={
                                                        t.i === t.a.length - 1
                                                    }
                                                    onClick={() =>
                                                        move(t, t.i + 1)
                                                    }
                                                >
                                                    <ChevronDown />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div
                                hidden={leftTab !== "library"}
                                className="studio-add-library"
                            >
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
                                            onChange={(e) =>
                                                search(e.target.value)
                                            }
                                        />
                                        <CustomizationList />
                                        <ModulePicker
                                            filter={filter}
                                            lang={lang}
                                            onAdd={add}
                                        />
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
                                                            add(
                                                                node(
                                                                    t.type_key,
                                                                ),
                                                            )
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
                            </div>
                            <div className="studio-edit-tip">
                                <MousePointer2 />
                                <strong>Click text to edit</strong>
                                <p>
                                    {banner || navigation
                                        ? "Choose a card to edit its content and image. Design and motion apply to all cards."
                                        : "Select a card to change its design or animation."}{" "}
                                    {ctx.workspace?.preferences?.autosave ===
                                    false
                                        ? "Use Save or Ctrl / ⌘ S to save your draft."
                                        : "Your page saves automatically."}
                                </p>
                            </div>
                        </aside>
                        <div className="canvas">
                            <div className="studio-canvas-caption">
                                <span>
                                    {width ? width + " px" : "Fit to workspace"}{" "}
                                    · Draft preview
                                </span>
                                <span>
                                    {d.settings?.locale_fallback?.enabled
                                        ? "Fallback on"
                                        : "No fallback"}
                                </span>
                            </div>
                            <div
                                className="studio-page-frame"
                                data-shared-module-preview={single || undefined}
                                style={{
                                    width: width || "100%",
                                    maxWidth: width ? "none" : "100%",
                                    margin: "14px auto",
                                }}
                            >
                                {nodes.length ? (
                                    <EditableCanvas
                                        snapshot={preview}
                                        nodes={nodes}
                                        lang={lang}
                                        selected={selected}
                                        editable={
                                            ctx.edit && canvasMode === "edit"
                                        }
                                        inspect={inspect}
                                        commit={(
                                            id: string,
                                            field: InlineField,
                                            value: string,
                                        ) => {
                                            const row = all.find(
                                                (entry) => entry.n.id === id,
                                            );
                                            if (row && ctx.edit)
                                                modify(row.parent, (list) =>
                                                    list.map((entry) =>
                                                        entry.id === id
                                                            ? writeInline(
                                                                  entry,
                                                                  field,
                                                                  value,
                                                              )
                                                            : entry,
                                                    ),
                                                );
                                        }}
                                    />
                                ) : (
                                    <div className="studio-empty-canvas">
                                        <span>
                                            <Plus />
                                        </span>
                                        <h2>Start with a visual sample.</h2>
                                        <p>
                                            Add a module and make it yours,
                                            right here on the page.
                                        </p>
                                        <button
                                            className="primary"
                                            onClick={() => {
                                                setLeftTab("library");
                                                setMobilePanel("layers");
                                            }}
                                        >
                                            Explore modules
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                )}
                <aside className="inspector">
                    <div className="studio-panel-heading">
                        <div>
                            <small>
                                {chosenCard
                                    ? inspectorTab === "design"
                                        ? "CARD & MODULE SETTINGS"
                                        : "THIS CARD ONLY"
                                    : n
                                      ? "MODULE SETTINGS"
                                      : kind === "settings"
                                        ? "BRAND SETTINGS"
                                        : "DOCUMENT SETTINGS"}
                            </small>
                            <h3>
                                {chosenCard
                                    ? cardTitle(
                                          chosenCard,
                                          cards.indexOf(chosenCard),
                                      )
                                    : kind === "settings"
                                      ? "Brand appearance"
                                      : label(n?.type_key || n?.kind || kind)}
                            </h3>
                        </div>
                        <button
                            className="studio-panel-close"
                            aria-label="Close selected item settings"
                            onClick={() => setMobilePanel("")}
                        >
                            <X />
                        </button>
                    </div>
                    {isPage && (
                        <div
                            className="studio-inspector-tabs"
                            role="tablist"
                            aria-label="Selected item settings"
                            onKeyDown={(event) => {
                                if (
                                    ![
                                        "ArrowLeft",
                                        "ArrowRight",
                                        "Home",
                                        "End",
                                    ].includes(event.key)
                                )
                                    return;
                                event.preventDefault();
                                const position = inspectorTabs.findIndex(
                                    ([key]) => key === inspectorTab,
                                );
                                const index =
                                    event.key === "Home"
                                        ? 0
                                        : event.key === "End"
                                          ? inspectorTabs.length - 1
                                          : (position +
                                                (event.key === "ArrowRight"
                                                    ? 1
                                                    : -1) +
                                                inspectorTabs.length) %
                                            inspectorTabs.length;
                                setInspectorTab(inspectorTabs[index][0]);
                                document
                                    .getElementById(
                                        "studio-tab-" + inspectorTabs[index][0],
                                    )
                                    ?.focus();
                            }}
                        >
                            {inspectorTabs.map(([key, title]) => (
                                <button
                                    id={"studio-tab-" + key}
                                    key={key}
                                    role="tab"
                                    aria-selected={inspectorTab === key}
                                    aria-controls="studio-inspector-body"
                                    tabIndex={inspectorTab === key ? 0 : -1}
                                    className={
                                        inspectorTab === key ? "active" : ""
                                    }
                                    onClick={() => setInspectorTab(key)}
                                >
                                    {title}
                                </button>
                            ))}
                        </div>
                    )}
                    {kind === "settings" && (
                        <div
                            className="studio-brand-tabs"
                            role="tablist"
                            aria-label="Brand appearance sections"
                            onKeyDown={(event) => {
                                if (
                                    ![
                                        "ArrowLeft",
                                        "ArrowRight",
                                        "Home",
                                        "End",
                                    ].includes(event.key)
                                )
                                    return;
                                event.preventDefault();
                                const position = brandTabs.findIndex(
                                    ([key]) => key === brandTab,
                                );
                                const at =
                                    event.key === "Home"
                                        ? 0
                                        : event.key === "End"
                                          ? brandTabs.length - 1
                                          : (position +
                                                (event.key === "ArrowRight"
                                                    ? 1
                                                    : -1) +
                                                brandTabs.length) %
                                            brandTabs.length;
                                setBrandTab(brandTabs[at][0]);
                                document
                                    .getElementById(
                                        "studio-brand-tab-" + brandTabs[at][0],
                                    )
                                    ?.focus();
                            }}
                        >
                            {brandTabs.map(([key, title]) => (
                                <button
                                    key={key}
                                    id={"studio-brand-tab-" + key}
                                    role="tab"
                                    aria-selected={brandTab === key}
                                    aria-controls="studio-inspector-body"
                                    tabIndex={brandTab === key ? 0 : -1}
                                    onClick={() => setBrandTab(key)}
                                >
                                    {title}
                                </button>
                            ))}
                        </div>
                    )}
                    {cards.length > 0 && !moduleOnly && (
                        <label className="studio-card-selector">
                            Editing
                            <select
                                aria-label="Editing"
                                value={selectedCard}
                                onChange={(event) =>
                                    chooseCard(event.target.value)
                                }
                            >
                                <option value="">
                                    Entire module · {cards.length} items
                                </option>
                                {cards.map((card, index) => (
                                    <option
                                        key={card.id || index}
                                        value={card.id}
                                    >
                                        {index + 1}. {cardTitle(card, index)}
                                    </option>
                                ))}
                            </select>
                            {chosenCard && (
                                <button
                                    className="link"
                                    onClick={() => chooseCard("")}
                                >
                                    Back to module settings
                                </button>
                            )}
                        </label>
                    )}
                    <fieldset
                        id="studio-inspector-body"
                        role={
                            isPage || kind === "settings"
                                ? "tabpanel"
                                : undefined
                        }
                        aria-labelledby={
                            isPage
                                ? "studio-tab-" + inspectorTab
                                : kind === "settings"
                                  ? "studio-brand-tab-" + brandTab
                                  : undefined
                        }
                        disabled={!ctx.edit}
                        className="studio-inspector-body"
                    >
                        <div hidden={isPage && inspectorTab !== "more"}>
                            <TranslationReview document={d} locate={locate} />
                        </div>
                        {n && !chosenCard && (!single || target?.parent) && (
                            <div className="studio-selection-actions">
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
                                {n.kind === "module" && (
                                    <button
                                        title={
                                            n.visibility?.enabled === false
                                                ? "Show module"
                                                : "Hide module"
                                        }
                                        onClick={() =>
                                            replace({
                                                ...n,
                                                visibility: {
                                                    ...n.visibility,
                                                    enabled:
                                                        n.visibility
                                                            ?.enabled === false,
                                                },
                                            })
                                        }
                                    >
                                        {n.visibility?.enabled === false ? (
                                            <Eye />
                                        ) : (
                                            <EyeOff />
                                        )}
                                    </button>
                                )}
                            </div>
                        )}
                        {n && chosenCard && (
                            <div className="studio-selection-actions">
                                <button
                                    title="Duplicate card"
                                    disabled={
                                        cards.length >=
                                        (m?.fields.find(
                                            (field: Data) =>
                                                field.key === cardCollection,
                                        )?.limits?.max_items || 100)
                                    }
                                    onClick={() => {
                                        const duplicate = {
                                            ...structuredClone(chosenCard),
                                            id: crypto.randomUUID(),
                                        };
                                        replace({
                                            ...n,
                                            content: {
                                                ...n.content,
                                                [cardCollection]: [
                                                    ...cards,
                                                    duplicate,
                                                ],
                                            },
                                        });
                                        chooseCard(duplicate.id);
                                    }}
                                >
                                    <Copy /> Duplicate card
                                </button>
                                <button
                                    title="Remove card"
                                    disabled={
                                        cards.length <=
                                        (m?.fields.find(
                                            (field: Data) =>
                                                field.key === cardCollection,
                                        )?.limits?.min_items || 0)
                                    }
                                    onClick={() => {
                                        replace({
                                            ...n,
                                            content: {
                                                ...n.content,
                                                [cardCollection]: cards.filter(
                                                    (card) =>
                                                        card.id !==
                                                        chosenCard.id,
                                                ),
                                            },
                                        });
                                        chooseCard("");
                                    }}
                                >
                                    <Trash2 /> Remove card
                                </button>
                            </div>
                        )}
                        {(!n || (single && !chosenCard)) && (
                            <div
                                hidden={
                                    isPage
                                        ? inspectorTab !== "content"
                                        : kind === "settings" &&
                                          brandTab !== "advanced"
                                }
                            >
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
                            </div>
                        )}
                        {n ? (
                            <>
                                {m && (
                                    <>
                                        <div hidden={inspectorTab !== "design"}>
                                            {chosenCard && (
                                                <small>
                                                    Background and typography apply to the entire module.
                                                </small>
                                            )}
                                            <ModuleBackground
                                                key={n.id}
                                                color={n.style?.background_color}
                                                set={(color) =>
                                                    replace(withModuleBackground(n, color))
                                                }
                                            />
                                            <ModuleTypography
                                                key={"typography-" + n.id}
                                                module={n}
                                                set={replace}
                                            />
                                        </div>
                                        <div
                                            hidden={
                                                inspectorTab !== "design" ||
                                                !!chosenCard
                                            }
                                        >
                                            <Select
                                                title="Variant"
                                                value={n.variant}
                                                items={m.variants.map(
                                                    (v: Data) => ({
                                                        id: v.key,
                                                        name: v.label,
                                                    }),
                                                )}
                                                onChange={changeVariant}
                                            />
                                            {navigation && n.content.autoplay && (
                                                <small>
                                                    Switching to Grid or Pill turns off auto slide.
                                                </small>
                                            )}
                                        </div>
                                        {design && (
                                            <p className="studio-setting-hint">
                                                {navigation
                                                    ? "Design, image shape and motion apply to all cards. Edit each card’s text, image and destination separately."
                                                    : banner
                                                      ? "Design and motion apply to the whole banner. Each design starts with its matching animation. Change it in Motion."
                                                      : chosenCard
                                                        ? "This card inherits the module’s settings until you choose an override."
                                                        : design.label +
                                                          " · Choose design and motion independently."}
                                            </p>
                                        )}
                                        <Fields
                                            fields={activeFields}
                                            v={inspectorContent}
                                            set={changeContent}
                                            ctx={fx}
                                        />
                                        {!activeFields.length &&
                                            inspectorTab !== "design" &&
                                            inspectorTab !== "more" && (
                                                <p className="studio-setting-hint">
                                                    This module has no{" "}
                                                    {inspectorTab} controls.
                                                    Choose another tab to
                                                    continue.
                                                </p>
                                            )}
                                        <div
                                            hidden={
                                                inspectorTab !== "more" ||
                                                !!chosenCard
                                            }
                                        >
                                            {n.kind === "module" && (
                                                <details>
                                                    <summary>
                                                        Module actions
                                                    </summary>
                                                    <Destinations
                                                        inline
                                                        actions={
                                                            n.actions ?? []
                                                        }
                                                        ctx={fx}
                                                        set={(
                                                            actions: Data[],
                                                        ) =>
                                                            replace({
                                                                ...n,
                                                                actions,
                                                            })
                                                        }
                                                    />
                                                </details>
                                            )}
                                        </div>
                                        <div
                                            hidden={
                                                inspectorTab !== "design" ||
                                                !!chosenCard
                                            }
                                        >
                                            <Style
                                                v={n}
                                                set={replace}
                                                ctx={{ ...fx, node: true }}
                                            />
                                        </div>
                                        <div
                                            hidden={
                                                inspectorTab !== "more" ||
                                                !!chosenCard
                                            }
                                        >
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
                                                    set={(
                                                        accessibility: Data,
                                                    ) =>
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
                                                        set={(
                                                            data_source: Data,
                                                        ) =>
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
                                                        {choices.map(
                                                            (value) => {
                                                                const list =
                                                                    n
                                                                        .visibility?.[
                                                                        key
                                                                    ] ??
                                                                    choices;
                                                                return (
                                                                    <label
                                                                        key={
                                                                            value
                                                                        }
                                                                    >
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
                                                                        {label(
                                                                            value,
                                                                        )}
                                                                    </label>
                                                                );
                                                            },
                                                        )}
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
                                        </div>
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
                                    <div hidden={inspectorTab !== "design"}>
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
                                    </div>
                                )}
                                <div
                                    hidden={
                                        inspectorTab !== "more" || !!chosenCard
                                    }
                                >
                                    <Json
                                        value={n}
                                        set={replace}
                                        title="Advanced module fields"
                                    />
                                </div>
                            </>
                        ) : (
                            <>
                                <div
                                    hidden={
                                        isPage &&
                                        !["content", "design", "more"].includes(
                                            inspectorTab,
                                        )
                                    }
                                >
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
                                            {["pages", "templates"].includes(
                                                kind,
                                            ) && (
                                                <>
                                                    <fieldset>
                                                        <legend>
                                                            SEO & sharing
                                                        </legend>
                                                        <Fields
                                                            fields={[
                                                                {
                                                                    key: "title",
                                                                    label: "SEO title",
                                                                    type: "localized_string",
                                                                    limits: {
                                                                        max_chars: 120,
                                                                    },
                                                                },
                                                                {
                                                                    key: "description",
                                                                    label: "SEO description",
                                                                    type: "localized_string",
                                                                    limits: {
                                                                        max_chars: 320,
                                                                    },
                                                                },
                                                            ]}
                                                            v={
                                                                d.settings
                                                                    .metadata ||
                                                                {}
                                                            }
                                                            prefix="metadata."
                                                            ctx={fx}
                                                            set={(
                                                                metadata: Data,
                                                            ) =>
                                                                save({
                                                                    ...d,
                                                                    settings: {
                                                                        ...d.settings,
                                                                        metadata,
                                                                    },
                                                                })
                                                            }
                                                        />
                                                        <label>
                                                            <input
                                                                type="checkbox"
                                                                aria-label="Allow search indexing"
                                                                data-field="delivery.robots_index"
                                                                checked={
                                                                    d.settings
                                                                        .delivery
                                                                        ?.robots_index ??
                                                                    false
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    save({
                                                                        ...d,
                                                                        settings:
                                                                            {
                                                                                ...d.settings,
                                                                                delivery:
                                                                                    {
                                                                                        ...d
                                                                                            .settings
                                                                                            .delivery,
                                                                                        robots_index:
                                                                                            event
                                                                                                .target
                                                                                                .checked,
                                                                                    },
                                                                            },
                                                                    })
                                                                }
                                                            />
                                                            Allow search
                                                            indexing
                                                        </label>
                                                    </fieldset>
                                                    <fieldset>
                                                        <legend>
                                                            Page delivery
                                                        </legend>
                                                        <label>
                                                            <input
                                                                type="checkbox"
                                                                aria-label="Enable standalone page"
                                                                data-field="delivery.standalone"
                                                                checked={
                                                                    d.settings
                                                                        .delivery
                                                                        ?.standalone ??
                                                                    true
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    save({
                                                                        ...d,
                                                                        settings:
                                                                            {
                                                                                ...d.settings,
                                                                                delivery:
                                                                                    {
                                                                                        ...d
                                                                                            .settings
                                                                                            .delivery,
                                                                                        standalone:
                                                                                            event
                                                                                                .target
                                                                                                .checked,
                                                                                    },
                                                                            },
                                                                    })
                                                                }
                                                            />
                                                            Enable standalone
                                                            page
                                                        </label>
                                                        <label>
                                                            <input
                                                                type="checkbox"
                                                                aria-label="Enable embedded page"
                                                                data-field="delivery.embed"
                                                                checked={
                                                                    d.settings
                                                                        .delivery
                                                                        ?.embed ??
                                                                    true
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    save({
                                                                        ...d,
                                                                        settings:
                                                                            {
                                                                                ...d.settings,
                                                                                delivery:
                                                                                    {
                                                                                        ...d
                                                                                            .settings
                                                                                            .delivery,
                                                                                        embed: event
                                                                                            .target
                                                                                            .checked,
                                                                                    },
                                                                            },
                                                                    })
                                                                }
                                                            />
                                                            Enable embedded page
                                                        </label>
                                                        <p className="studio-setting-hint">
                                                            These delivery and
                                                            metadata choices
                                                            take effect after
                                                            publication.
                                                        </p>
                                                    </fieldset>
                                                </>
                                            )}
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
                                                        !!d.settings
                                                            .locale_fallback
                                                            ?.enabled
                                                    }
                                                    onChange={(e) =>
                                                        save({
                                                            ...d,
                                                            settings: {
                                                                ...d.settings,
                                                                locale_fallback:
                                                                    {
                                                                        enabled:
                                                                            e
                                                                                .target
                                                                                .checked,
                                                                        fallback_locale:
                                                                            d.default_locale,
                                                                    },
                                                            },
                                                        })
                                                    }
                                                />
                                                Allow fallback to default
                                                language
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
                                                        onChange={(
                                                            mode: string,
                                                        ) =>
                                                            mode &&
                                                            save({
                                                                ...d,
                                                                footer: {
                                                                    mode,
                                                                },
                                                            })
                                                        }
                                                    />
                                                    {d.footer.mode ===
                                                        "selected" && (
                                                        <>
                                                            {footers.controls}
                                                            <Select
                                                                title="Selected footer"
                                                                items={
                                                                    ctx.footers
                                                                }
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
                                            <section
                                                hidden={brandTab !== "colors"}
                                                className="studio-brand-control-group"
                                            >
                                                <h4>Your color palette</h4>
                                                <p className="studio-setting-hint">
                                                    A focused set of colors,
                                                    reused across your pages.
                                                </p>
                                                <div className="studio-brand-colors">
                                                    <Fields
                                                        fields={Object.keys(
                                                            d.theme.colors,
                                                        ).map((key) => ({
                                                            key,
                                                            type: "color",
                                                            required: true,
                                                        }))}
                                                        v={d.theme.colors}
                                                        prefix="theme.colors."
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
                                                </div>
                                            </section>
                                            <section
                                                hidden={
                                                    brandTab !== "typography"
                                                }
                                                className="studio-brand-control-group"
                                            >
                                                <h4>Type & content width</h4>
                                                <p className="studio-setting-hint">
                                                    Choose the font fallback
                                                    order and the standard page
                                                    width.
                                                </p>
                                                <BrandTypography
                                                    theme={d.theme}
                                                    set={(theme: Data) =>
                                                        save({ ...d, theme })
                                                    }
                                                />
                                            </section>
                                            <section
                                                hidden={brandTab !== "logo"}
                                                className="studio-brand-control-group"
                                            >
                                                <h4>Your brand logo</h4>
                                                <p className="studio-setting-hint">
                                                    Choose a reusable image.
                                                    Apply it explicitly from an
                                                    individual module's image
                                                    settings.
                                                </p>
                                                <Fields
                                                    fields={[
                                                        {
                                                            key: "logo",
                                                            label: "Brand logo",
                                                            type: "media_ref",
                                                        },
                                                    ]}
                                                    v={d.theme}
                                                    prefix="theme."
                                                    ctx={{
                                                        ...fx,
                                                        studio: true,
                                                        brandLogoField: true,
                                                    }}
                                                    set={(theme: Data) =>
                                                        save({ ...d, theme })
                                                    }
                                                />
                                            </section>
                                            <section
                                                hidden={
                                                    brandTab !== "languages"
                                                }
                                                className="studio-brand-control-group"
                                            >
                                                <h4>Content languages</h4>
                                                <p className="studio-setting-hint">
                                                    Enable the languages
                                                    available to pages and
                                                    shared content.
                                                </p>
                                                <Languages
                                                    document={d}
                                                    save={save}
                                                />
                                                <Select
                                                    title="Default locale"
                                                    value={d.default_locale}
                                                    items={d.locales}
                                                    onChange={(
                                                        default_locale: string,
                                                    ) =>
                                                        default_locale &&
                                                        save({
                                                            ...d,
                                                            default_locale,
                                                        })
                                                    }
                                                />
                                            </section>
                                            <section
                                                hidden={brandTab !== "footer"}
                                                className="studio-brand-control-group"
                                            >
                                                <h4>The standard footer</h4>
                                                <p className="studio-setting-hint">
                                                    Pages can use this standard,
                                                    choose their own footer or
                                                    omit it.
                                                </p>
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
                                            </section>
                                            <section
                                                hidden={brandTab !== "advanced"}
                                                className="studio-brand-control-group"
                                            >
                                                <h4>Advanced brand settings</h4>
                                                <p className="studio-setting-hint">
                                                    Use the complete structured
                                                    document for supported
                                                    settings that need a
                                                    detailed review.
                                                </p>
                                            </section>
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
                                </div>
                                <div
                                    hidden={
                                        isPage
                                            ? inspectorTab !== "more"
                                            : kind === "settings" &&
                                              brandTab !== "advanced"
                                    }
                                >
                                    <Json value={d} set={save} />
                                </div>
                                {isPage &&
                                    ["motion", "image"].includes(
                                        inspectorTab,
                                    ) && (
                                        <p className="studio-setting-hint">
                                            Select a module on the page to edit
                                            its {inspectorTab} settings.
                                        </p>
                                    )}
                            </>
                        )}
                    </fieldset>
                </aside>
                {kind === "settings" && (
                    <BrandThemePreview
                        settings={d}
                        lang={lang}
                        snapshot={preview}
                        footer={
                            ctx.footers.find(
                                (entry: Data) =>
                                    entry.id === d.default_footer_id,
                            )?.document
                        }
                    />
                )}
            </div>
        </div>
    );
}
