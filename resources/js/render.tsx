import { activeBanner } from "./banner-options";
import { CountdownBanner, FloatingBanner, PaymentBanner, SocialBanner } from "./banner-collection";
import { BackdropLayer } from "./backdrop-layer";
import { textStyles } from "./typography";
import { useRailDrag } from "./rail-drag";
import { accountUrl } from "./account-context";
import { fullAddress, isFront, isNothing, isShort, type Place } from "./site-links";
import { VideoPlayer } from "./video-player";
import {
    ActionDesign,
    CountdownDesign,
    DesignRail,
    NavigationDesign,
    PromotionDesign,
    ModuleMotionSection,
    hasPresentation,
    presentation,
} from "./design-renderer";
import { bundledIcon, type IconImage } from "./bundled-icons";
import { moduleMotion, ownLook } from "./design-options";
import { Contact } from "./form";
import { word } from "./words";
import {
    Fragment,
    createElement,
    useState,
    useId,
    useRef,
    useEffect,
    type CSSProperties,
    type ReactNode,
} from "react";
import type { Data } from "./model";
import { UNLINKED } from "./unlinked";
import { FeatureFrame } from "./feature-section";
import { WinnersFrame } from "./winners-section";
import { navigationSize, shapeOf, sizeAttributes, sizesOf } from "./size";
const shown = (x: Data, now: number) =>
    (!x.starts_at || Date.parse(x.starts_at) <= now) &&
    (!x.ends_at || Date.parse(x.ends_at) > now);
function style(v: Data = {}): CSSProperties {
    const p = v.padding;
    const result: Data = {
        color: v.text_color,
        backgroundColor: v.background_color,

        fontSize: v.font_size ? v.font_size / 16 + "rem" : undefined,
        fontWeight: v.font_weight,
        lineHeight: v.line_height,
        maxWidth: v.max_width,
        minHeight: v.min_height,
        gap: v.gap,
        padding:
            typeof p === "object" && p
                ? [p.top, p.right, p.bottom, p.left].join("px ") + "px"
                : p,
        borderRadius: (
            { none: 0, small: 4, medium: 10, large: 20, pill: 50 } as Data
        )[v.radius],
        fontFamily:
            v.font_family,
        boxShadow: (
            {
                none: "none",
                subtle: "0 2px 8px #13204212",
                raised: "0 6px 22px #13204224",
            } as Data
        )[v.shadow],
        border: v.border_color ? "1px solid " + v.border_color : undefined,
        textAlign: v.alignment === "stretch" ? undefined : v.alignment,
        "--primary": v.accent_color,
        "--kd-bg": v.background_color,
        "--kd-ink": v.text_color,
        "--kd-accent": v.accent_color,
        "--space":
            v.density === "compact"
                ? "8px"
                : v.density === "spacious"
                  ? "26px"
                  : undefined,
        "--gap": v.gap != null ? v.gap + "px" : undefined,
    };
    return Object.fromEntries(
        Object.entries(result).filter(([, x]) => x != null),
    ) as CSSProperties;
}
// Only choose black or white when the actual background is known.
// A transparent module inherits the page's text color.
function contrastingInk(color: string) {
    if (!/^#[0-9a-f]{6}(ff)?$/i.test(color)) return undefined;
    const [red, green, blue] = [1, 3, 5].map((index) => {
        const channel = parseInt(color.slice(index, index + 2), 16) / 255;
        return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return red * 0.2126 + green * 0.7152 + blue * 0.0722 > 0.179
        ? "#000000"
        : "#ffffff";
}

function scrollRail(track: HTMLElement | null, direction: number) {
    if (!track) return;
    track.scrollBy({
        left: direction * Math.max(1, track.clientWidth * 0.8),
        behavior: "instant",
    });
}

/** One slide at a time, or as many cards of this width as fit beside each other. */
function Carousel({ items, render, c, t, card, gap = 14, showControls = false }: Data) {
    const region = useRef<HTMLDivElement>(null);
    const [fitting, fit] = useState(1);
    useEffect(() => {
        const el = region.current;
        if (!card || !el) return;
        const measure = () =>
            fit(Math.max(1, Math.floor((el.clientWidth + gap) / (card + gap))));
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        measure();
        return () => observer.disconnect();
    }, [card, gap, items.length > 1]);
    const together = Math.min(fitting, items.length);
    const rolling = items.length > together;
    const [id, set] = useState(items[0]?.id || ""),
        [pause, stop] = useState(false),
        [hover, hovering] = useState(false),
        start = useRef<{ x: number; y: number } | null>(null);
    const i = Math.max(
        0,
        items.findIndex((x: Data) => x.id === id),
    );
    function go(delta: number) {
        if (rolling)
            set(items[(i + delta + items.length) % items.length].id);
    }
    const drag = useRailDrag(!showControls, go);
    const [reduced, motion] = useState(false);
    const [background, backgrounded] = useState(false);
    useEffect(() => {
        const preference = matchMedia("(prefers-reduced-motion: reduce)");
        const update = () => motion(preference.matches);
        const visible = () =>
            backgrounded(
                document.hidden ||
                    document
                        .getElementById("root")
                        ?.hasAttribute("data-paused") === true,
            );
        const observer = new MutationObserver(visible);
        const root = document.getElementById("root");
        if (root)
            observer.observe(root, {
                attributes: true,
                attributeFilter: ["data-paused"],
            });
        update();
        visible();
        preference.addEventListener("change", update);
        document.addEventListener("visibilitychange", visible);
        return () => {
            preference.removeEventListener("change", update);
            document.removeEventListener("visibilitychange", visible);
            observer.disconnect();
        };
    }, []);
    useEffect(() => {
        if (
            c.autoplay &&
            !background &&
            !hover &&
            !reduced &&
            rolling &&
            !pause &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            let timer = setTimeout(() => go(1), c.interval_ms);
            return () => clearTimeout(timer);
        }
    }, [
        id,
        pause,
        c.autoplay,
        c.interval_ms,
        items.length,
        rolling,
        background,
        hover,
        reduced,
    ]);
    if (!items.length) return null;
    if (c.ticker && reduced) return <>{items.map(render)}</>;
    if (items.length === 1) return <>{render(items[0], 0)}</>;
    return (
        <div
            {...drag}
            ref={region}
            role="region"
            className="cms-carousel"
            tabIndex={showControls ? undefined : 0}
            aria-keyshortcuts={
                c.autoplay && !reduced
                    ? "ArrowLeft ArrowRight Space"
                    : "ArrowLeft ArrowRight"
            }
            data-playback-state={
                c.autoplay && !reduced ? (pause ? "paused" : "playing") : undefined
            }
            aria-label={
                c.ticker
                    ? t("Notices")
                    : t("Slideshow")
            }
            aria-roledescription={c.ticker ? undefined : "carousel"}
            onTouchStart={(e) => {
                const touch = e.touches[0];
                start.current =
                    e.touches.length === 1
                        ? { x: touch.clientX, y: touch.clientY }
                        : null;
            }}
            onTouchCancel={() => {
                start.current = null;
            }}
            onTouchEnd={(e) => {
                const initial = start.current;
                start.current = null;
                if (!initial || e.touches.length) return;
                const touch = e.changedTouches[0];
                const dx = initial.x - touch.clientX;
                const dy = initial.y - touch.clientY;
                if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy))
                    go(Math.sign(dx));
            }}
            onKeyDown={(e) => {
                if (
                    (e.target !== e.currentTarget &&
                        (!(e.target instanceof HTMLButtonElement) ||
                            e.target.classList.contains("thumbnail"))) ||
                    e.altKey ||
                    e.ctrlKey ||
                    e.metaKey
                )
                    return;
                if (e.target === e.currentTarget && e.key === " " && c.autoplay && !reduced) {
                    e.preventDefault();
                    if (!e.repeat) stop((value) => !value);
                }
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    e.preventDefault();
                    go(e.key === "ArrowRight" ? 1 : -1);
                }
            }}
            onMouseEnter={() => hovering(true)}
            onMouseLeave={() => hovering(false)}
            onFocus={(e) => {
                // Focus must not invert the action of the playback button.
                if (!e.target.hasAttribute("data-playback")) stop(true);
            }}
        >
            <div
                key={rolling ? items[i].id : "all"}
                role="group"
                aria-label={
                    t("Slide") +
                    " " +
                    (i + 1) +
                    " / " +
                    items.length
                }
                className={[c.transition, together > 1 && "cms-slides"]
                    .filter(Boolean)
                    .join(" ")}
                style={
                    {
                        animationDuration: c.transition_ms + "ms",
                        ...(together > 1 ? { "--count": together } : {}),
                    } as CSSProperties
                }
            >
                {together > 1
                    ? Array.from({ length: together }, (_, k) => {
                          const at = rolling ? (i + k) % items.length : k;
                          return (
                              <div key={items[at].id}>{render(items[at], at)}</div>
                          );
                      })
                    : render(items[i], i)}
            </div>
            {showControls && rolling && (
                <div className="row">
                    <button
                        aria-label={t("Previous")}
                        onClick={() => go(-1)}
                    >
                        ‹
                    </button>
                    {c.show_dots ? (
                        items.map((x: Data, j: number) => (
                            <button
                                aria-label={
                                    t("Slide") +
                                    " " +
                                    (j + 1) +
                                    " / " +
                                    items.length
                                }
                                aria-current={i === j}
                                key={x.id}
                                onClick={() => set(x.id)}
                            >
                                {j + 1}
                            </button>
                        ))
                    ) : (
                        <span>
                            {i + 1} / {items.length}
                        </span>
                    )}
                    <button aria-label={t("Next")} onClick={() => go(1)}>
                        ›
                    </button>
                    {c.autoplay && !reduced && items.length > 1 && (
                        <button data-playback onClick={() => stop(!pause)}>
                            {pause ? t("Play") : t("Pause")}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
const ownStyle = (d: Data): Data =>
    (d.kind === "module" ? d.style : d.settings?.theme_overrides) || {};
/**
 * On another website a page or a single section fills the space it gets and
 * lets the website show, unless it keeps the frame of its brand. A background
 * that someone chose for a page stays.
 */
const blends = (d: Data, embedded?: boolean) => !!embedded && !ownStyle(d).brand_frame;
export function seeThrough(d: Data, embedded?: boolean) {
    const chosen = ownStyle(d).background_color || d.settings?.background_color;
    if (d.kind === "module") return !!chosen || blends(d, embedded);
    return chosen ? chosen === "transparent" : blends(d, embedded);
}
export function Page({ snapshot, lang, selected, select, embedded, tone, place }: Data) {
    const root = useRef<HTMLDivElement>(null),
        [width, size] = useState(390),
        [now, time] = useState(Date.now);
    useEffect(() => {
        const r = new ResizeObserver(([entry]) =>
            size(entry.contentRect.width),
        );
        r.observe(root.current!);
        let timer = setInterval(() => time(Date.now()), 1000);
        return () => {
            r.disconnect();
            clearInterval(timer);
        };
    }, []);
    const { settings = {}, document: d } = snapshot,
        theme = settings.theme || {},
        p = theme.colors || {};
    const locale =
        d.locales?.includes(lang) || !d.locales ? lang : d.default_locale;
    // Brand corners are an explicit new default, not a restyling of legacy
    // pages. Existing page/module overrides keep their established precedence.
    const surfaceRadius = [0, 8, 16, 24].includes(theme.corner_radius_px)
        ? (style(d.settings?.theme_overrides).borderRadius ??
          theme.corner_radius_px)
        : undefined;
    const css = {
        "--surface": p.surface,
        "--primary": p.primary,
        "--on": p.on_primary,
        "--line": p.border,
        "--alt": p.surface_alt,
        backgroundColor: d.settings?.background_color || p.background,
        color: p.text,
        fontFamily: theme.font_family?.join(","),
        maxWidth:
            d.settings?.max_width ||
            (blends(d, embedded) ? "none" : theme.max_content_width_px),
        ...(surfaceRadius !== undefined ? { borderRadius: surfaceRadius } : {}),
        ...style(d.settings?.theme_overrides),
    };
    // Only a section paints its selected background, and a website shows through.
    const standalone = d.kind === "module";
    if (seeThrough(d, embedded)) {
        css.backgroundColor = "transparent";
        // Text then lies on the website itself. The script tells whether that
        // is dark or light. A plain frame cannot know, and the website may
        // switch, so its text gets a middle tone that is readable on both.
        const themeInk = p.text || "#17243c";
        const lightInk = contrastingInk(themeInk) === "#000000";
        const chosen = d.settings?.theme_overrides?.text_color;
        if (embedded && !chosen && (!tone || lightInk !== (tone === "dark")))
            Object.assign(css, {
                color: !tone ? "#74809a" : tone === "dark" ? "#ffffff" : "#17243c",
                "--module-surface-ink": themeInk,
            });
    }
    const ctx = {
        root,
        studio: !!select,
        snapshot,
        // Where short links open. The Studio only draws them.
        place: (place || {
            website: snapshot.websites?.[0] || null,
            target: "_blank",
        }) as Place,
        lang: locale,
        selected,
        select,
        now,
        width,
        band: width < 768 ? "mobile" : width < 1024 ? "tablet" : "desktop",
        fallback: d.settings?.locale_fallback?.enabled
            ? d.default_locale
            : null,
        surfaceRadius,
    };
    useEffect(() => {
        const host = root.current!;
        if (select) return;
        let pending = 0;
        const keepVisible = () => {
            cancelAnimationFrame(pending);
            pending = requestAnimationFrame(() => {
                const focus = document.activeElement;
                if (
                    !focus ||
                    !host.contains(focus) ||
                    focus.closest(".sticky_actions,dialog")
                )
                    return;
                for (const bar of host.querySelectorAll(".sticky_actions")) {
                    const rect = bar.getBoundingClientRect(),
                        target = focus.getBoundingClientRect();
                    if (
                        !rect.height ||
                        target.bottom <= rect.top ||
                        target.top >= rect.bottom ||
                        target.right <= rect.left ||
                        target.left >= rect.right
                    )
                        continue;
                    window.scrollBy({
                        top: bar.classList.contains("top")
                            ? target.top - rect.bottom - 8
                            : target.bottom - rect.top + 8,
                        behavior: "instant",
                    });
                }
            });
        };
        host.addEventListener("focusin", keepVisible);
        window.addEventListener("resize", keepVisible);
        return () => {
            cancelAnimationFrame(pending);
            host.removeEventListener("focusin", keepVisible);
            window.removeEventListener("resize", keepVisible);
        };
    }, [select]);
    const render = (n: Data) => <Block key={n.id} n={n} ctx={ctx} />;
    return (
        <div
            ref={root}
            style={css}
            className="cms"
            data-live={!select || undefined}
            data-standalone={select && standalone ? "true" : undefined}
            lang={locale}
        >
            {(d.nodes || [d]).map(render)}
            {snapshot.footer && (
                <footer>{snapshot.footer.nodes.map(render)}</footer>
            )}
        </div>
    );
}
function Faq({ items, variant, initial, l, rich, level, fonts }: Data) {
    const [open, toggle] = useState<string[]>(initial);
    const prefix = useId();
    return items.map((item: Data, i: number) => {
        const id = prefix + "-" + item.id;
        const expanded = open.includes(item.id);
        const group = variant === "grouped" && l(item.group);
        return (
            <Fragment key={item.id}>
                {group &&
                    group !== l(items[i - 1]?.group) &&
                    createElement("h" + Math.min(level + 1, 6), fonts.group, group)}
                <button
                    type="button"
                    className="question"
                    {...fonts.question}
                    aria-controls={id}
                    aria-expanded={expanded}
                    onClick={() => {
                        toggle((current) =>
                            current.includes(item.id)
                                ? current.filter((v) => v !== item.id)
                                : variant === "single_open"
                                  ? [item.id]
                                  : [...current, item.id],
                        );
                    }}
                >
                    {l(item.question)}
                    <span aria-hidden="true">{expanded ? "−" : "+"}</span>
                </button>
                <div id={id} hidden={!expanded}>
                    {rich(l(item.answer))}
                </div>
            </Fragment>
        );
    });
}

// Inspect only this renderer instance. Conditional content, hidden tabs and
// expiry messages can all remove an otherwise valid publication target.
function LocalTarget({ root, action, treatment, unavailable, children, typography }: Data) {
    const [ready, setReady] = useState(false);
    const id = action.payload.node_id;
    const modal = action.type === "open_dialog";
    function resolve() {
        const nodes = root.current?.querySelectorAll(
            "section[data-band]#" + CSS.escape(id),
        );
        if (nodes?.length !== 1 || !nodes[0].getClientRects().length)
            return null;
        return modal
            ? nodes[0].querySelector(":scope.popup > dialog")
            : nodes[0];
    }
    useEffect(() => {
        const update = () => setReady(!!resolve());
        const observer = new MutationObserver(update);
        observer.observe(root.current, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["hidden", "id", "class", "data-band"],
        });
        update();
        return () => observer.disconnect();
    }, [root, id, modal]);
    return (
        <button
            type="button"
            className={treatment}
            {...typography}
            disabled={!ready}
            aria-haspopup={modal ? "dialog" : undefined}
            onClick={() => {
                const node = resolve();
                if (!node) return setReady(false);
                if (modal) {
                    if (!node.open) node.showModal();
                } else {
                    node.focus({ preventScroll: true });
                    node.scrollIntoView({ block: "start" });
                }
            }}
        >
            {children}
            {!ready && " · " + unavailable}
        </button>
    );
}

function GalleryFrame({
    children,
    message,
}: {
    children: ReactNode;
    message: string;
}) {
    const [failed, mark] = useState(false);
    return (
        <span
            className="gallery-frame"
            data-failed={failed}
            onErrorCapture={() => mark(true)}
            onLoadCapture={() => mark(false)}
        >
            {children}
            {failed && <span role="status">{message}</span>}
        </span>
    );
}

function Block({ n, ctx }: Data) {
    const { snapshot: s, lang, now, select, selected, band, fallback } = ctx;
    const [active, set] = useState(""),
        [dismiss, hide] = useState({ key: "", until: 0 });
    const [limit, more] = useState(n.content?.page_size || 1000);
    const dialog = useRef<HTMLDialogElement>(null);
    const rail = useRef<HTMLDivElement>(null);
    const v = n.variant,
        c = n.content || {},
        r = n.responsive?.[band] || {},
        vis = n.visibility || {},
        key = n.type_key || n.kind;
    const horizontal = v === "rail" || v === "horizontal_rail" || r.stacking === "horizontal";
    const drag = useRailDrag(horizontal && !ctx.studio);
    const background = n.kind === "module" && n.style?.background_color;
    const ink = background && !n.style.text_color
        ? contrastingInk(background)
        : undefined;
    const chosen = sizesOf(n, band);
    const fonts = textStyles(n, chosen.text != null && chosen.text !== 100);
    // Split adjacent values only when styled, keeping default markup and
    // the icon, currency or neighbouring label independent.
    const text = (role: string, value: ReactNode) =>
        fonts[role] && value != null && value !== ""
            ? <span {...fonts[role]}>{value}</span>
            : value;
    // A slim bar and tickets have one look: designs and motions of the other layouts don't count in them.
    const slim = ownLook(n);
    const custom = !slim && hasPresentation(key, c);
    const combined = activeBanner(n);
    // A ready-made banner has its own colors until the section chooses one.
    const own = combined
        ? [
              background && background !== "transparent" && "background",
              (n.style?.text_color || (background && background !== "transparent")) && "text",
              n.style?.accent_color && "accent",
          ]
              .filter(Boolean)
              .join(" ") || undefined
        : undefined;
    const motion = moduleMotion(key, c);
    const ModuleSection = motion ? ModuleMotionSection : "section";
    const t = (en: string) => word(s.settings, en);
    const l = (o: any) =>
        typeof o === "string" ? o : (o?.[lang] ?? o?.[fallback] ?? "");
    const find = (id: string) => {
        const a = [...(n.actions || []), ...(s.actions || [])].find(
            (a) => a.id === id,
        );
        return a?.type === "brand_destination"
            ? s.actions?.find((d: Data) => d.id === a.payload.destination_key)
            : a;
    };
    const link = (
        id: string,
        title?: ReactNode,
        treatment = "primary",
        role: string | null = "button",
        // The picture of a game knows the page of that game.
        game?: string,
    ) => {
        const typography = role ? fonts[role] : undefined;
        const a = find(id);
        if (a?.target === "host" || a?.type === "host_action")
            return (
                <span role="status">
                    {t("Host action unavailable")}
                </span>
            );
        let url = a?.payload?.url;
        // Cards that were saved with the front page, before games had links of their own.
        const own = game && isFront(url, s.websites) ? bundledIcon(game) : undefined;
        if (typeof own === "object" && own.link) url = own.link;
        const short = isShort(url);
        let href = isNothing(url) ? null : fullAddress(url, ctx.place.website);
        if (a?.type === "telegram" && a.payload.username)
            href =
                "https://t.me/" +
                a.payload.username +
                (a.payload.start
                    ? "?start=" + encodeURIComponent(a.payload.start)
                    : "");
        if (a?.type === "open_page")
            href =
                (a.target === "embed" ? "/embed/pages/" : "/p/") +
                a.payload.page_public_id +
                "?locale=" +
                (a.payload.locale || lang);
        if (a?.type === "scroll_to" || a?.type === "open_dialog")
            return (
                <LocalTarget
                    root={ctx.root}
                    action={a}
                    treatment={treatment}
                    typography={typography}
                    unavailable={t("Unavailable")}
                >
                    {title || l(a.label)}
                </LocalTarget>
            );
        if (a?.type === "download") {
            const { asset_id, variant_id } = a.payload;
            const variant = s.media?.[asset_id]?.find(
                (v: Data) => asset_id + "_" + v.file === variant_id,
            );
            href = variant ? "/media/" + asset_id + "/" + variant.file : null;
        }
        if (!href) {
            // No link chosen yet, an empty one, or no website for it: it looks
            // finished, but it is no link and a press does nothing.
            const empty = ["open_url", "telegram"].includes(a?.type);
            if (id === UNLINKED || short || empty || (select && id))
                return title || (empty && l(a.label)) ? (
                    <a className={treatment} aria-disabled="true" {...typography}>
                        {title || l(a.label)}
                    </a>
                ) : null;
            if (
                id &&
                [
                    "support_panel",
                    "social_strip",
                    "payment_actions",
                    "app_download",
                    "legal",
                ].includes(key)
            )
                return (
                    <span role="status">
                        {title} · {t("Unavailable")}
                    </span>
                );
            return null;
        }
        return (
            <a
                className={treatment}
                {...typography}
                href={accountUrl(href)}
                download={
                    a.type === "download"
                        ? a.payload.filename || true
                        : undefined
                }
                // Every link stays in the tab, whatever was saved with it. Only a
                // page of ours can open inside our frame.
                target={a.type === "open_page" && a.target === "embed" ? "_self" : ctx.place.target}
                rel="noopener noreferrer"
                onClick={(e) => {
                    if (select) e.preventDefault();
                }}
            >
                {title || l(a.label)}
            </a>
        );
    };
    const outer =
        ["rich_text", "app_download", "legal"].includes(key) &&
        l(c.heading || c.title)
            ? n.accessibility?.heading_level || 2
            : 1;
    let previousHeading = outer;
    const prose = key === "faq" ? fonts.answer
        : ["step_guide", "app_download"].includes(key) ? fonts.note
        : fonts.body;
    function rich(o: any): ReactNode {
        if (!o) return null;
        const body = o.children?.map((i: any, j: number) => (
            <Fragment key={j}>{rich(i)}</Fragment>
        ));
        switch (o.type) {
            case "text":
                return (o.marks || []).reduce(
                    (val: ReactNode, mark: string) =>
                        mark === "strong" ? (
                            <strong>{val}</strong>
                        ) : (
                            <em>{val}</em>
                        ),
                    o.text,
                );
            case "paragraph":
                return <p {...prose}>{body}</p>;
            case "heading": {
                if (outer === 6)
                    return (
                        <p>
                            <strong {...(fonts.subtitle || prose)}>{body}</strong>
                        </p>
                    );
                const requested = [2, 3, 4].includes(o.level) ? o.level : 3;
                previousHeading = [
                    "rich_text",
                    "app_download",
                    "legal",
                ].includes(key)
                    ? Math.min(
                          previousHeading + 1,
                          Math.max(outer + 1, requested),
                      )
                    : requested;
                return createElement("h" + previousHeading, fonts.subtitle || prose, body);
            }
            case "bullet_list":
            case "unordered_list":
                return <ul>{body}</ul>;
            case "ordered_list":
                return <ol>{body}</ol>;
            case "list_item":
                return <li {...prose}>{body}</li>;
            case "callout":
                return (
                    <aside className={"callout " + o.tone}>
                        {toneLabel(o.tone)}
                        {body}
                    </aside>
                );
            case "strong":
                return <strong>{body}</strong>;
            case "emphasis":
                return <em>{body}</em>;
            case "link":
                return link(o.action_id || o.action || o.action_ref, body, "inline-link", "link");
            default:
                return body;
        }
    }
    function toneLabel(tone: string) {
        const name = (
            {
                warning: t("Warning"),
                success: t("Success"),
                urgent: t("Urgent"),
                information: t("Information"),
            } as Data
        )[tone];
        return name ? <strong className="tone-label" {...fonts.badge}>{name}</strong> : null;
    }
    function src(o: Data) {
        const list = s.media?.[o?.asset_id];
        return list?.length
            ? accountUrl("/media/" + o.asset_id + "/" + list.at(-1).file)
            : undefined;
    }
    // A picture as wide as its section gets lower when everything gets smaller.
    // The pictures of cards follow their cards.
    const lower = ["hero", "banner_slider", "tournament_showcase", "app_download", "popup"].includes(key)
        ? (chosen.all ?? 100) / 100
        : 1;
    const shape = (ratio: string | undefined, file: Data) => {
        if (lower === 1) return ratio;
        const [wide, high] = /^[\d.]+\/[\d.]+$/.test(ratio || "") ? ratio!.split("/") : [file.width, file.height];
        return wide + "/" + Math.round(high * lower * 1000) / 1000;
    };
    function image(o: Data, mobile?: Data) {
        if (mobile && band === "mobile") o = mobile;
        if (!o)
            return c.sample_artwork === "stadium" ? (
                <img
                    loading="lazy"
                    src="/design-presets/stadium.webp"
                    width={960}
                    height={540}
                    alt=""
                    style={{ aspectRatio: shape("16/9", {}), objectFit: "cover" }}
                />
            ) : null;
        const sample = select && s.sampleArtwork;
        const variants = sample
                ? [{ width: 960, height: 540 }]
                : s.media?.[o.asset_id],
            f = r.crop_position || o.focal_point || { x: 0.5, y: 0.5 },
            ratio =
                key === "image_gallery" && v === "masonry"
                    ? "original"
                    : r.image_ratio || o.ratio;
        if (!variants?.length)
            return select ? <small>Choose ready media</small> : null;
        return (
            <img
                loading="lazy"
                onError={
                    key === "promotion_collection"
                        ? (e) => {
                              e.currentTarget.hidden = true;
                          }
                        : undefined
                }
                onLoad={
                    key === "promotion_collection"
                        ? (e) => {
                              e.currentTarget.hidden = false;
                          }
                        : undefined
                }
                src={sample ? "/sample-landscape.svg" : src(o)}
                width={variants[0].width}
                height={variants[0].height}
                srcSet={
                    sample
                        ? undefined
                        : variants
                              .map(
                                  (a: Data) =>
                                      accountUrl(
                                          "/media/" + o.asset_id + "/" + a.file,
                                      ) +
                                      " " +
                                      a.width +
                                      "w",
                              )
                              .join(",")
                }
                sizes={ctx.width + "px"}
                alt={o.decorative ? "" : l(o.alt)}
                style={{
                    aspectRatio: shape(
                        key === "image_gallery" &&
                            (!ratio || ratio === "original")
                            ? variants[0].width + "/" + variants[0].height
                            : ratio === "original"
                              ? "auto"
                              : ratio?.replace(":", "/"),
                        variants[0],
                    ),
                    objectFit: o.fit || "cover",
                    objectPosition: f.x * 100 + "% " + f.y * 100 + "%",
                }}
            />
        );
    }
    /** A picture of a game that comes with the Studio. */
    const gamePicture = (
        { src, still, round, round_still }: IconImage,
        circle: boolean,
        attributes: Data,
        className = "game-icon",
    ) => {
        const calm = circle && round ? round_still : still;
        return (
            <picture className={className}>
                {calm && <source media="(prefers-reduced-motion: reduce)" srcSet={calm} />}
                <img loading="lazy" src={(circle && round) || src} alt="" {...attributes} />
            </picture>
        );
    };
    const circles =
        key === "icon_navigation" && custom && presentation(key, c).treatment === "circle";
    const icon = (a: Data) => {
        if (!a?.icon) return null;
        const preset = bundledIcon(a.icon.key);
        return (
            <span className="symbol" style={{ fontSize: n.style?.icon_size }}>
                {a.icon.media ? (
                    image(a.icon.media)
                ) : typeof preset === "object" ? (
                    gamePicture(
                        preset.moving && slim && presentation(key, c).motion !== "none"
                            ? { ...preset, src: preset.moving, still: preset.src }
                            : preset,
                        circles,
                        {},
                        preset.plain ? "plain-icon " + a.icon.key : undefined,
                    )
                ) : (
                    preset
                )}
            </span>
        );
    };
    /** A large part that leads to the place, and a torn end that opens the video of how it is done. */
    const ticket = (x: Data) => {
        const how = l(x.how_label) && x.how_action && link(
            x.how_action,
            <>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5.2v13.6a1 1 0 0 0 1.5.9l11-6.8a1 1 0 0 0 0-1.8l-11-6.8a1 1 0 0 0-1.5.9Z" fill="currentColor" />
                </svg>
                <span>
                    {l(x.how_label)}
                    <span className="unseen">{": " + l(x.label)}</span>
                </span>
            </>,
            "how",
        );
        return (
            <>
                {link(
                    x.action,
                    <>
                        <span aria-hidden="true">{icon(x)}</span>
                        <span className="words">
                            <span {...fonts.label}>{l(x.label)}</span>
                            {l(x.line) && <span className="line">{l(x.line)}</span>}
                        </span>
                        {l(x.badge) && <small {...fonts.badge}>{l(x.badge)}</small>}
                        {!how && (
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M5 12h13M12 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        )}
                    </>,
                    "go",
                )}
                {how}
            </>
        );
    };
    const buttons = (a: Data[] = []) =>
        !!a.length && (
            <div className="row">
                {a.map((x) => (
                    <span key={x.id}>
                        {link(x.action, l(x.label), x.treatment, key === "legal" ? "link" : "button")}
                    </span>
                ))}
            </div>
        );
    const heading = (a: any, className?: string) =>
        l(a)
            ? createElement(
                  "h" + (n.accessibility?.heading_level || 2),
                  { ...fonts.heading, className },
                  l(a),
              )
            : null;
    const collection = (
        a: Data[],
        render: (x: Data, i: number) => ReactNode,
    ) =>
        ["carousel", "cards_carousel"].includes(v) ? (
            <Carousel
                showControls={ctx.studio}
                items={a}
                render={render}
                c={c}
                t={t}
                card={v === "cards_carousel" ? chosen.card_width || r.item_width || 280 : undefined}
                gap={chosen.gap}
            />
        ) : (
            <div
                {...drag}
                className="collection"
                style={{ "--count": a.length } as CSSProperties}
                tabIndex={horizontal && !ctx.studio ? 0 : undefined}
                onKeyDown={(e) => {
                    if (!horizontal || e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;
                    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                        e.preventDefault();
                        scrollRail(e.currentTarget, e.key === "ArrowRight" ? 1 : -1);
                    }
                }}
                ref={v === "horizontal_rail" ? rail : undefined}
                role={key === "leaderboard" ? "list" : undefined}
                onFocus={(e) => {
                    if (v === "rail" || v === "horizontal_rail")
                        e.target.closest(".tile")?.scrollIntoView({
                            inline: "center",
                            block: "nearest",
                            behavior: "instant",
                        });
                }}
            >
                {a.map((x, i) => (
                    <div
                        key={x.id || x.key || i}
                        className="tile"
                        role={key === "leaderboard" ? "listitem" : undefined}
                        tabIndex={
                            key === "leaderboard" && !select
                                ? i === 0
                                    ? 0
                                    : -1
                                : undefined
                        }
                        onKeyDown={
                            key === "leaderboard" && !select
                                ? (e) => {
                                      const row = e.currentTarget;
                                      const sibling =
                                          e.key === "ArrowDown"
                                              ? row.nextElementSibling
                                              : e.key === "ArrowUp"
                                                ? row.previousElementSibling
                                                : null;
                                      if (sibling instanceof HTMLElement) {
                                          e.preventDefault();
                                          sibling.focus();
                                      }
                                  }
                                : undefined
                        }
                        data-item={x.id || x.key}
                    >
                        {render(x, i)}
                    </div>
                ))}
            </div>
        );
    const items = (c.items || []).filter((x: Data) => shown(x, now));
    const nav =
        key === "icon_navigation" && custom
            ? navigationSize(
                  n,
                  band,
                  items.map((x: Data) => l(x.label)),
                  items.map((x: Data) => shapeOf(x, s.media)),
              )
            : undefined;
    const sizing = n.kind === "module" ? sizeAttributes(n, band, nav) : { data: {}, style: {} };
    const galleryImage = (item?: Data) =>
        item &&
        (item.image || c.sample_artwork === "stadium") && (
            <GalleryFrame
                key={item.image?.asset_id || item.id}
                message={t("Image unavailable")}
            >
                {image(item.image)}
            </GalleryFrame>
        );
    const children = (ids?: string[]) =>
        (n.children || [])
            .filter((a: Data) => !ids || ids.includes(a.id))
            .map((a: Data) => <Block key={a.id} n={a} ctx={ctx} />);
    const slides =
        key === "banner_slider"
            ? (c.slides || []).filter((x: Data) => shown(x, now))
            : [];
    const banner = (x: Data) => (
        <div className="banner">
            {v !== "text_only" &&
                v !== "image_right" &&
                image(x.image, x.mobile_image)}
            <div
                style={
                    v === "image_overlay"
                        ? {
                              background:
                                  "rgba(0,0,0," + x.overlay_opacity + ")",
                          }
                        : {}
                }
            >
                <div
                    className={
                        v === "image_only" ? "banner-description" : undefined
                    }
                >
                    {l(x.badge) && <small {...fonts.badge}>{l(x.badge)}</small>}
                    {heading(x.headline)}
                    {l(x.body) && <p {...fonts.body}>{l(x.body)}</p>}
                </div>
                {buttons(x.buttons)}
            </div>
            {v === "image_right" && image(x.image, x.mobile_image)}
        </div>
    );
    const storageKey = [s.revision, n.id].join(".");
    if (key === "announcement" && !select) {
        if (!c.messages?.length) return null;
        if (c.dismissible) {
            if (dismiss.key === storageKey && dismiss.until > now) return null;
            try {
                if (Number(localStorage.getItem(storageKey)) > now) return null;
            } catch {
                /* Page-only dismissal when storage is unavailable. */
            }
        }
    }
    if (
        key === "countdown" &&
        !select &&
        (!c.ends_at ||
            Date.parse(c.starts_at) > now ||
            (c.expiry_action === "hide" && Date.parse(c.ends_at) <= now))
    )
        return null;
    // Sections side by side. The number of cards in a section follows from the
    // space, so the column counts that older sections still hold have no effect.
    const columns =
        r.stacking === "vertical" ? 1 : r.columns || n.layout?.columns || 3;
    if (
        ([
            "icon_navigation",
            "promotion_collection",
            "game_showcase",
            "image_gallery",
        ].includes(key) &&
            !items.length &&
            !select) ||
        (key === "tournament_showcase" && !shown(c, now)) ||
        (key === "faq" &&
            !c.items?.some(
                (x: Data) => l(x.question) && l(x.answer)?.children?.length,
            )) ||
        (key === "step_guide" && !c.steps?.length) ||
        (key === "banner_slider" && !slides.length && !select) ||
        vis.enabled === false ||
        (vis.starts_at && Date.parse(vis.starts_at) > now) ||
        r.visible === false ||
        (vis.devices && !vis.devices.includes(band)) ||
        (vis.locales && !vis.locales.includes(lang))
    )
        return null;
    if (vis.ends_at && Date.parse(vis.ends_at) <= now)
        return vis.expiry_behavior === "message" ? (
            <section id={n.id}>
                {t("This content has ended.")}
            </section>
        ) : null;
    function content(): ReactNode {
        switch (key) {
            case "shared_module": {
                const mod = s.shared?.[n.id] || s.shared?.[n.shared_module_id];
                return mod ? (
                    <Block n={mod} ctx={{ ...ctx, select: undefined }} />
                ) : select ? (
                    "Publish the shared module first"
                ) : null;
            }
            case "promo_widget": {
                // Published pages carry the brand in the node, drafts have it beside them.
                const brand = n.brand || s.brand;
                return brand ? (
                    <iframe
                        title="Promo code"
                        src={"/embed/promo/" + brand + "/widget"}
                        allow="clipboard-write"
                        style={select ? { pointerEvents: "none" } : undefined}
                    />
                ) : null;
            }
            case "feature_widget": {
                const brand = n.brand || s.brand;
                return brand ? (
                    <FeatureFrame
                        src={"/embed/promo/" + brand + "/feature"}
                        fixed={!!select}
                    />
                ) : null;
            }
            case "winners_widget": {
                const brand = n.brand || s.brand;
                return brand ? (
                    <WinnersFrame
                        id={n.id}
                        src={"/embed/promo/" + brand + "/winners"}
                        fixed={!!select}
                    />
                ) : null;
            }
            case "spacer":
                return (
                    <div
                        style={{
                            height:
                                band === "mobile"
                                    ? (n.layout?.mobile_height ??
                                      n.layout?.height)
                                    : n.layout?.height,
                        }}
                    />
                );
            case "divider":
                return <hr />;
            case "section":
            case "group":
            case "columns":
            case "row":
                return <div className="structure">{children()}</div>;
            case "hero":
                return banner(c);
            case "banner_slider":
                if (!slides.length)
                    return (
                        <p role="status">
                            {t(
                                "No active slides. Add a slide or review campaign dates.",
                            )}
                        </p>
                    );
                return <Carousel showControls={ctx.studio} items={slides} c={c} render={banner} t={t} />;
            case "icon_navigation":
                if (!items.length)
                    return <p role="status">Add a navigation item.</p>;
                if (custom)
                    return (
                        <nav
                            aria-label={
                                l(n.accessibility?.label) ||
                                t("Product navigation")
                            }
                        >
                            <DesignRail
                                showControls={ctx.studio}
                                family={key}
                                items={items}
                                content={c}
                                label={
                                    l(n.accessibility?.label) ||
                                    t("Product navigation")
                                }
                                t={t}
                                enabled={v === "rail"}
                                render={(x: Data) => (
                                    <NavigationDesign
                                        fonts={fonts}
                                        content={c}
                                        item={x}
                                        art={icon(x)}
                                        title={l(x.label)}
                                        badge={l(x.badge)}
                                        letters={nav?.exact ? nav.small[l(x.label)] : undefined}
                                        whole={
                                            nav &&
                                            Math.abs((shapeOf(x, s.media) || 0) * nav.width / nav.height - 1) < 0.1
                                        }
                                        highlighted={x.highlight && v !== "rail"}
                                        featuredLabel={t(
                                            "Featured",
                                        )}
                                        action={(body: ReactNode) =>
                                            link(
                                                x.action,
                                                body,
                                                x.highlight
                                                    ? "primary"
                                                    : "soft",
                                                undefined,
                                                x.icon?.key,
                                            )
                                        }
                                    />
                                )}
                            />
                        </nav>
                    );
                return (
                    <nav
                        aria-label={
                            l(n.accessibility?.label) ||
                            t("Product navigation")
                        }
                    >
                        {collection(items, (x) =>
                            v === "tickets" ? ticket(x) : link(
                                x.action,
                                <>
                                    <span aria-hidden="true">{icon(x)}</span>
                                    <span {...fonts.label}>{l(x.label)}</span>
                                    {l(x.badge) && <small {...fonts.badge}>{l(x.badge)}</small>}
                                    {x.highlight && !slim && (
                                        <strong
                                            aria-label={t(
                                                "Featured",
                                            )}
                                        >
                                            ★
                                        </strong>
                                    )}
                                </>,
                                x.highlight ? "primary" : "soft",
                                undefined,
                                x.icon?.key,
                            ),
                        )}
                    </nav>
                );
            case "promotion_collection":
                if (!items.length)
                    return (
                        <p role="status">
                            No active promotions. Review item dates.
                        </p>
                    );
                if (custom)
                    return (
                        <>
                            {heading(c.heading)}
                            <DesignRail
                                showControls={ctx.studio}
                                family={key}
                                items={items}
                                content={c}
                                label={
                                    l(c.heading) || t("Promotions")
                                }
                                t={t}
                                enabled={v === "cards_carousel"}
                                render={(x: Data, index: number) => (
                                    <PromotionDesign
                                        fonts={fonts}
                                        content={c}
                                        item={x}
                                        position={index + 1}
                                        total={items.length}
                                        image={x.image ? image(x.image) : null}
                                        title={l(x.title)}
                                        summary={l(x.summary)}
                                        badge={l(x.badge)}
                                        action={link(
                                            x.action,
                                            l(x.title),
                                            "kd-promotion-link",
                                            "title",
                                        )}
                                        l={l}
                                        expiry={
                                            x.ends_at && (
                                                <p className="kd-promotion-expiry" {...fonts.date}>
                                                    {t("Ends")}{" "}
                                                    <time dateTime={x.ends_at}>
                                                        {new Date(
                                                            x.ends_at,
                                                        ).toLocaleString(
                                                            "en-GB",
                                                            {
                                                                dateStyle:
                                                                    "medium",
                                                                timeStyle:
                                                                    "short",
                                                                timeZone: "UTC",
                                                            },
                                                        )}{" "}
                                                        UTC
                                                    </time>
                                                </p>
                                            )
                                        }
                                    />
                                )}
                            />
                            {link(c.show_all_action)}
                        </>
                    );
                return (
                    <>
                        {heading(c.heading)}
                        {collection(items, (x) => (
                            <article
                                className="promotion"
                                data-promotion={x.id}
                            >
                                {image(x.image)}
                                <div>
                                    {l(x.badge) && <small {...fonts.badge}>{l(x.badge)}</small>}
                                    {l(x.summary) && <p {...fonts.body}>{l(x.summary)}</p>}
                                    {x.ends_at && (
                                        <p {...fonts.date}>
                                            {t("Ends")}{" "}
                                            <time dateTime={x.ends_at}>
                                                {new Date(
                                                    x.ends_at,
                                                ).toLocaleString(
                                                    "en-GB",
                                                    {
                                                        dateStyle: "medium",
                                                        timeStyle: "short",
                                                        timeZone: "UTC",
                                                    },
                                                )}{" "}
                                                UTC
                                            </time>
                                        </p>
                                    )}
                                    {link(x.action, l(x.title), "soft", "title")}
                                </div>
                            </article>
                        ))}
                        {link(c.show_all_action)}
                    </>
                );
            case "game_showcase": {
                // An uploaded picture comes before the bundled one.
                const showcased = (x: Data) => {
                    const game = !x.image && x.game_picture && bundledIcon(x.game_picture);
                    return typeof game === "object"
                        ? gamePicture(
                              game,
                              false,
                              {
                                  width: 480,
                                  height: 308,
                                  style: {
                                      aspectRatio: r.image_ratio && r.image_ratio !== "original"
                                          ? r.image_ratio.replace(":", "/")
                                          : "480/308",
                                      objectFit: "cover",
                                  },
                              },
                              "game-art",
                          )
                        : image(x.image);
                };
                return (
                    <>
                        {heading(c.heading)}
                        {ctx.studio && v === "horizontal_rail" &&
                            items.length > 1 &&
                            items.some((item: Data) => find(item.action)) && (
                                <div className="row rail-controls">
                                    <button
                                        type="button"
                                        onClick={() => scrollRail(rail.current, -1)}
                                    >
                                        {t("Previous")}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => scrollRail(rail.current, 1)}
                                    >
                                        {t("Next")}
                                    </button>
                                </div>
                            )}
                        {collection(items, (x) => (
                            <>
                                {showcased(x)}
                                {l(x.badge) && <small {...fonts.badge}>{l(x.badge)}</small>}
                                {l(x.provider) &&
                                    l(x.provider) !== l(x.title) && (
                                        <span {...fonts.provider}>{l(x.provider)}</span>
                                    )}
                                {link(x.action, l(x.title), "soft", "title", x.game_picture) || (
                                    <span {...fonts.title}>
                                        {l(x.title)} ·{" "}
                                        {t("Unavailable")}
                                    </span>
                                )}
                            </>
                        ))}
                    </>
                );
            }
            case "tournament_showcase":
                return (
                    <>
                        <div className="prize-summary">
                            {image(c.image)}
                            <div>
                                {heading(c.title)}
                                {l(c.description) && <p {...fonts.body}>{l(c.description)}</p>}
                            </div>
                        </div>
                        {collection(c.prizes || [], (x) => (
                            <>
                                <span {...fonts.label}>{l(x.label)}</span>{" "}
                                <strong>
                                    {text("amount", x.amount)} {text("unit", x.currency)}
                                </strong>
                            </>
                        ))}
                        {l(c.terms) && (
                            <p className="prize-terms" {...fonts.note}>
                                <b>{t("Terms")}</b> {l(c.terms)}
                            </p>
                        )}
                        {link(c.action)}
                    </>
                );
            case "payment_actions": {
                const guideButton = (x: Data) => x.guide_module_id && (
                    <button
                        type="button"
                        {...fonts.button}
                        aria-haspopup="dialog"
                        aria-label={
                            t("Guide for ") + l(x.label)
                        }
                        onClick={() => {
                            const el =
                                ctx.root.current?.querySelector(
                                    "section.step_guide#" +
                                        CSS.escape(
                                            x.guide_module_id,
                                        ),
                                );
                            if (!el?.getClientRects().length) {
                                set("unavailable");
                                return;
                            }
                            set(x.guide_module_id);
                            dialog.current?.showModal();
                        }}
                    >
                        {t("Guide")}
                    </button>
                );
                return (
                    <>
                        {combined ? (
                            <PaymentBanner option={combined} content={c} fonts={fonts}
                                l={l} heading={heading(c.heading)} link={link}
                                icon={icon} guide={guideButton} />
                        ) : (
                            <>
                                {heading(c.heading)}
                                {collection(c.actions_list || [], (x) => {
                                    const guide = guideButton(x);
                                    return custom ? (
                                        <ActionDesign
                                            fonts={fonts}
                                            family={key}
                                            content={c}
                                            item={x}
                                            art={icon(x)}
                                            label={l(x.label)}
                                            action={link(
                                                x.action,
                                                l(x.label),
                                                x.emphasis,
                                                "label",
                                            )}
                                        >
                                            {guide}
                                        </ActionDesign>
                                    ) : (
                                        <>
                                            {link(
                                                x.action,
                                                <>
                                                    {x.icon && (
                                                        <span aria-hidden="true">
                                                            {icon(x)}
                                                        </span>
                                                    )}
                                                    <span {...fonts.label}>{l(x.label)}</span>
                                                </>,
                                                x.emphasis,
                                                null,
                                            )}
                                            {guide}
                                        </>
                                    );
                                })}
                                {l(c.supporting_text) && <p {...fonts.note}>{l(c.supporting_text)}</p>}
                            </>
                        )}
                        {active === "unavailable" && (
                            <p role="status">
                                {t("Guide unavailable")}
                            </p>
                        )}
                        <dialog
                            ref={dialog}
                            onKeyDown={(e) => {
                                // Close is the only focusable control inside this modal.
                                if (e.key === "Tab") {
                                    e.preventDefault();
                                    e.currentTarget
                                        .querySelector("button")
                                        ?.focus();
                                }
                            }}
                            aria-label={t("Guide")}
                            onClose={() => set("")}
                        >
                            <button {...fonts.button} onClick={() => dialog.current?.close()}>
                                {t("Close")}
                            </button>
                            {active &&
                                (() => {
                                    const findGuide = (
                                        nodes: Data[],
                                    ): Data | undefined => {
                                        for (const a of nodes) {
                                            if (
                                                a.id === active &&
                                                a.type_key === "step_guide"
                                            )
                                                return a;
                                            const child = findGuide(
                                                a.children || [],
                                            );
                                            if (child) return child;
                                        }
                                    };
                                    const guide = findGuide(
                                        s.document.nodes || [],
                                    );
                                    return (
                                        guide && (
                                            <Block
                                                ctx={ctx}
                                                n={{
                                                    ...guide,
                                                    id: n.id + "-guide",
                                                }}
                                            />
                                        )
                                    );
                                })()}
                        </dialog>
                    </>
                );
            }
            case "step_guide":
                return (
                    <>
                        {heading(c.title)}
                        {text("body", l(c.intro))}
                        <ol>
                            {c.steps?.map((x: Data) => (
                                <li key={x.id} data-item={x.id}>
                                    <h3 {...fonts.title}>{l(x.title)}</h3>
                                    {image(x.image)}
                                    {rich(l(x.body))}
                                    {link(x.action)}
                                </li>
                            ))}
                        </ol>
                        {buttons(c.buttons)}
                    </>
                );
            case "faq": {
                const questions = items.filter(
                    (x: Data) => l(x.question) && l(x.answer)?.children?.length,
                );
                return questions.length ? (
                    <>
                        {heading(c.heading)}
                        <Faq
                            fonts={fonts}
                            key={JSON.stringify([v, c.initially_open_ids])}
                            items={questions}
                            variant={v}
                            initial={c.initially_open_ids || []}
                            l={l}
                            rich={rich}
                            level={
                                c.heading
                                    ? n.accessibility?.heading_level || 2
                                    : 1
                            }
                        />
                    </>
                ) : null;
            }
            case "rich_text":
                return (
                    <>
                        {(c.icon || l(c.heading) || c.tone !== "neutral") && (
                            <header>
                                {c.icon && (
                                    <span aria-hidden="true">{icon(c)}</span>
                                )}
                                {toneLabel(c.tone)}
                                {heading(c.heading)}
                            </header>
                        )}
                        <div className="prose">{rich(l(c.body))}</div>
                    </>
                );
            case "image_gallery": {
                const enlarged = items.find((x: Data) => x.id === active);
                return (
                    <>
                        {heading(c.heading)}
                        {collection(items, (x, i) => (
                            <>
                                {c.lightbox ? (
                                    <button
                                        type="button"
                                        className="thumbnail"
                                        aria-haspopup="dialog"
                                        aria-label={
                                            (!x.image?.decorative &&
                                                l(x.image?.alt)) ||
                                            l(x.caption) ||
                                            t("Enlarge image ") +
                                                (i + 1)
                                        }
                                        onClick={() => {
                                            set(x.id);
                                            dialog.current?.showModal();
                                        }}
                                    >
                                        {galleryImage(x)}
                                    </button>
                                ) : (
                                    galleryImage(x)
                                )}
                                {l(x.caption) && <p {...fonts.caption}>{l(x.caption)}</p>}
                            </>
                        ))}
                        <dialog
                            ref={dialog}
                            onKeyDown={(e) => {
                                // Close is the only focusable control inside this modal.
                                if (e.key === "Tab") {
                                    e.preventDefault();
                                    e.currentTarget
                                        .querySelector("button")
                                        ?.focus();
                                }
                            }}
                            aria-label={
                                (!enlarged?.image?.decorative &&
                                    l(enlarged?.image?.alt)) ||
                                l(enlarged?.caption) ||
                                t("Enlarged image")
                            }
                            onClose={() => set("")}
                        >
                            <button
                                type="button"
                                {...fonts.button}
                                onClick={() => dialog.current?.close()}
                            >
                                × {t("Close")}
                            </button>
                            {galleryImage(enlarged)}
                            {l(enlarged?.caption) && (
                                <p {...fonts.caption}>{l(enlarged?.caption)}</p>
                            )}
                        </dialog>
                    </>
                );
            }
            case "video": {
                const sample = select && s.sampleArtwork;
                const clip =
                    c.source_kind === "uploaded" &&
                    (sample ? "/sample-colours.mp4" : src(c.video_asset));
                return (
                    <>
                        <div>
                            {heading(c.title)}
                            {l(c.description) && <p {...fonts.body}>{l(c.description)}</p>}
                        </div>
                        {clip ? (
                            <VideoPlayer
                                key={clip + lang}
                                src={clip}
                                poster={
                                    sample
                                        ? "/sample-landscape.svg"
                                        : src(c.poster)
                                }
                                title={l(c.title)}
                                dimensions={
                                    sample
                                        ? { width: 480, height: 270 }
                                        : s.media?.[c.video_asset.asset_id]?.[0]
                                }
                                captions={sample ? undefined : c.captions}
                                lang={lang}
                                loop={c.loop}
                            />
                        ) : (
                            <div>
                                {image(c.poster)}
                                <p role="status" {...fonts.status}>
                                    {t("Video unavailable")}
                                </p>
                            </div>
                        )}
                    </>
                );
            }
            case "announcement": {
                const message = (x: Data) => (
                    <p key={x.id} {...fonts.message}>
                        {x.action ? link(x.action, l(x.text), "primary", "message") : l(x.text)}
                    </p>
                );
                return (
                    <>
                        {toneLabel(c.tone)}
                        {v === "ticker" && !select ? (
                            <Carousel
                                items={c.messages || []}
                                render={message}
                                t={t}
                                c={{
                                    ticker: true,
                                    autoplay: true,
                                    interval_ms: 6000,
                                }}
                            />
                        ) : (
                            c.messages?.map(message)
                        )}
                        {c.dismissible && (
                            <button
                                type="button"
                                {...fonts.button}
                                disabled={!!select}
                                onClick={() => {
                                    const until =
                                        Date.now() +
                                        c.persistence_hours * 3600000;
                                    hide({ key: storageKey, until });
                                    try {
                                        localStorage.setItem(
                                            storageKey,
                                            String(until),
                                        );
                                    } catch {
                                        /* Keep in memory. */
                                    }
                                }}
                            >
                                {t("Dismiss")}
                            </button>
                        )}
                    </>
                );
            }
            case "countdown": {
                if (!c.ends_at || Date.parse(c.starts_at) > now) return null;
                let left = Math.ceil((Date.parse(c.ends_at) - now) / 1000);
                if (left <= 0 && c.expiry_action === "hide") return null;
                if (left <= 0 && !combined) return text("message", l(c.ended_text));
                let parts = [
                    Math.floor(left / 3600),
                    Math.floor(left / 60) % 60,
                    left % 60,
                ];
                if (c.show_days) {
                    parts[0] %= 24;
                    parts.unshift(Math.floor(left / 86400));
                }
                const units = [
                    t("Days"),
                    t("Hours"),
                    t("Minutes"),
                    t("Seconds"),
                ].slice(-parts.length);
                let deadline = c.ends_at;
                try {
                    deadline =
                        new Date(c.ends_at).toLocaleString(lang, {
                            timeZone: c.timezone,
                        }) +
                        " · " +
                        c.timezone;
                } catch {
                    /* Show the original UTC instant for legacy data. */
                }
                const summary = parts
                    .slice(0, -1)
                    .map((n, i) => n + " " + units[i])
                    .join(", ");
                if (combined)
                    return (
                        <CountdownBanner option={combined} content={c} fonts={fonts} icon={icon}
                            l={l} heading={heading(c.title)}
                            parts={parts} deadline={deadline} ended={left <= 0}
                            units={["DAYS", "HOURS", "MIN", "SEC"].map(t).slice(-parts.length)}
                            summary={left < 60 ? t("Under one minute") : summary}
                            button={link(c.action, undefined, "primary co-action")}
                        />
                    );
                if (custom)
                    return (
                        <CountdownDesign
                            fonts={fonts}
                            content={c}
                            heading={heading(c.title)}
                            action={link(c.action)}
                            parts={parts}
                            units={units}
                            deadline={deadline}
                            summary={
                                left < 60
                                    ? t("Under one minute")
                                    : summary
                            }
                        />
                    );
                return (
                    <>
                        {heading(c.title)}
                        <time
                            aria-live="off"
                            dateTime={c.ends_at}
                            title={deadline}
                            aria-label={
                                left < 60
                                    ? t("Under one minute")
                                    : summary
                            }
                        >
                            {parts.map((x, i) => (
                                <span key={units[i]} aria-hidden="true">
                                    {text("value", String(x).padStart(2, "0"))}{" "}
                                    <small {...fonts.unit}>{units[i]}</small>
                                </span>
                            ))}
                        </time>
                        <small className="deadline" {...fonts.date}>{deadline}</small>
                        {link(c.action)}
                    </>
                );
            }
            case "support_panel":
            case "social_strip":
                if (combined)
                    return (
                        <SocialBanner option={combined} content={c} fonts={fonts}
                            l={l} heading={heading(c.heading, "so-heading")} link={link} icon={icon} />
                    );
                if (custom)
                    return (
                        <>
                            {heading(c.heading)}
                            {text("body", l(c.description))}
                            {collection(c.channels || [], (x) => (
                                <ActionDesign
                                    fonts={fonts}
                                    family={key}
                                    content={c}
                                    item={x}
                                    art={icon(x)}
                                    label={l(x.label)}
                                    body={l(
                                        key === "support_panel"
                                            ? x.hours
                                            : x.benefit,
                                    )}
                                    action={link(x.action, l(x.label), "primary", "label")}
                                >
                                    {find(x.action)?.type === "telegram" && (
                                        <small {...fonts.meta}>
                                            {t("Opens Telegram")}
                                        </small>
                                    )}
                                </ActionDesign>
                            ))}
                            {c.response_note && <p {...fonts.note}>{l(c.response_note)}</p>}
                        </>
                    );
                return (
                    <>
                        {heading(c.heading)}
                        {text("body", l(c.description))}
                        {collection(c.channels || [], (x) => (
                            <>
                                {link(
                                    x.action,
                                    <>
                                        {x.icon && (
                                            <span aria-hidden="true">
                                                {icon(x)}
                                            </span>
                                        )}{" "}
                                        {text("label", l(x.label))}
                                    </>,
                                )}
                                {find(x.action)?.type === "telegram" && (
                                    <small {...fonts.meta}>
                                        {t("Opens Telegram")}
                                    </small>
                                )}
                                {(l(x.hours) || l(x.benefit)) && (
                                    <p {...(key === "support_panel" ? fonts.hours : fonts.body)}>{l(x.hours) || l(x.benefit)}</p>
                                )}
                            </>
                        ))}
                        {c.response_note && <p {...fonts.note}>{l(c.response_note)}</p>}
                    </>
                );
            case "tabs": {
                const tab =
                    c.tabs?.find((item: Data) => item.id === active)?.id ||
                    c.tabs?.find((item: Data) => item.id === c.initial_tab_id)
                        ?.id ||
                    c.tabs?.[0]?.id;
                const vertical = v === "vertical" && band !== "mobile";
                return (
                    <>
                        {heading(c.heading)}
                        <div
                            role="tablist"
                            aria-label={l(c.heading) || t("Sections")}
                            aria-orientation={
                                vertical ? "vertical" : "horizontal"
                            }
                            className="row"
                        >
                            {c.tabs?.map((x: Data, i: number) => (
                                <button
                                    role="tab"
                                    {...fonts.label}
                                    key={x.id}
                                    id={n.id + "-" + i}
                                    aria-controls={n.id + "-panel-" + i}
                                    aria-selected={tab === x.id}
                                    tabIndex={tab === x.id ? 0 : -1}
                                    onClick={() => set(x.id)}
                                    onKeyDown={(e) => {
                                        const keys = vertical
                                            ? ["ArrowDown", "ArrowUp"]
                                            : ["ArrowRight", "ArrowLeft"];
                                        if (
                                            ![...keys, "Home", "End"].includes(
                                                e.key,
                                            )
                                        )
                                            return;
                                        e.preventDefault();
                                        const count = c.tabs.length,
                                            j =
                                                e.key === "Home"
                                                    ? 0
                                                    : e.key === "End"
                                                      ? count - 1
                                                      : (i +
                                                            ([
                                                                "ArrowRight",
                                                                "ArrowDown",
                                                            ].includes(e.key)
                                                                ? 1
                                                                : -1) +
                                                            count) %
                                                        count;
                                        const buttons =
                                            e.currentTarget.parentElement!.querySelectorAll(
                                                "button",
                                            );
                                        buttons.forEach(
                                            (button, position) =>
                                                (button.tabIndex =
                                                    position === j ? 0 : -1),
                                        );
                                        buttons[j]?.focus();
                                        if (c.activation !== "manual")
                                            set(c.tabs[j].id);
                                    }}
                                >
                                    {l(x.label)}
                                </button>
                            ))}
                        </div>
                        {c.tabs?.map((x: Data, i: number) => (
                            <div
                                key={x.id}
                                role="tabpanel"
                                hidden={tab !== x.id}
                                id={n.id + "-panel-" + i}
                                aria-labelledby={n.id + "-" + i}
                            >
                                {children(x.child_ids)}
                                <p className="empty-panel" {...fonts.message}>
                                    {t(
                                        "Nothing available in this section.",
                                    )}
                                </p>
                            </div>
                        ))}
                    </>
                );
            }
            case "comparison_table":
                return (
                    <>
                        {heading(c.title)}
                        {v === "cards" || band === "mobile" ? (
                            collection(c.rows || [], (x) => (
                                <>
                                    <strong {...fonts.label}>{l(x.label)}</strong>
                                    {x.cells?.map((cell: any, i: number) => (
                                        <p
                                            key={i}
                                            className={
                                                c.columns?.[i]?.highlight
                                                    ? "highlight"
                                                    : undefined
                                            }
                                        >
                                            {text("group", l(c.columns?.[i]?.label))} ·{" "}
                                            {text("value", l(cell))}
                                        </p>
                                    ))}
                                </>
                            ))
                        ) : (
                            <div
                                style={{ overflow: "auto" }}
                                tabIndex={0}
                                role="region"
                                aria-label={
                                    l(c.title) || t("Comparison")
                                }
                            >
                                <table
                                    style={{
                                        minWidth:
                                            ((c.columns?.length || 0) + 1) *
                                                10 +
                                            "rem",
                                    }}
                                >
                                    <caption {...fonts.heading}>
                                        {l(c.title) || t("Comparison")}
                                    </caption>
                                    <thead>
                                        <tr>
                                            <td />
                                            {c.columns?.map((a: Data) => (
                                                <th
                                                    className={
                                                        a.highlight
                                                            ? "highlight"
                                                            : ""
                                                    }
                                                    key={a.id}
                                                    scope="col" {...fonts.group}
                                                >
                                                    {l(a.label)}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {c.rows?.map((a: Data) => (
                                            <tr key={a.id}>
                                                <th scope="row" {...fonts.label}>
                                                    {l(a.label)}
                                                </th>
                                                {a.cells?.map(
                                                    (cell: Data, i: number) => (
                                                        <td
                                                            {...fonts.value}
                                                            className={
                                                                c.columns?.[i]
                                                                    ?.highlight
                                                                    ? "highlight"
                                                                    : ""
                                                            }
                                                            key={i}
                                                        >
                                                            {l(cell)}
                                                        </td>
                                                    ),
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {l(c.footnote) && <p {...fonts.note}>{l(c.footnote)}</p>}
                    </>
                );
            case "app_download": {
                const download = find(c.download_action);
                const url =
                    download?.type === "open_url" && download.target !== "host"
                        ? fullAddress(download.payload?.url, ctx.place.website)
                        : null;
                return (
                    <>
                        {image(c.image)}
                        <div>
                            {heading(c.title)}
                            {l(c.description) && <p {...fonts.body}>{l(c.description)}</p>}
                            {link(c.download_action, l(c.platform_label))}
                            {l(c.version_label) && <p {...fonts.meta}>{l(c.version_label)}</p>}
                            {c.show_qr && url && <Qr url={url} />}
                            {rich(l(c.instructions))}
                        </div>
                    </>
                );
            }
            case "legal":
                return (
                    <>
                        {heading(c.title)}
                        {l(c.age_notice) && (
                            <p>
                                <strong {...fonts.badge}>{l(c.age_notice)}</strong>
                            </p>
                        )}
                        <div className="prose">{rich(l(c.body))}</div>
                        {l(c.effective_date_label) && (
                            <p {...fonts.date}>{l(c.effective_date_label)}</p>
                        )}
                        {buttons(c.links)}
                    </>
                );
            case "leaderboard":
            case "results_feed":
            case "statistics":
            case "agent_directory":
            case "location_directory": {
                const records: Data[] = [
                    ...(s.datasets?.[c.dataset_id]?.records ||
                        c.locations ||
                        c.metrics ||
                        []),
                ];
                if (key === "leaderboard")
                    records.sort(
                        (a, b) =>
                            a.rank - b.rank ||
                            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
                    );
                const search = c.search_enabled || !!c.filters?.length;
                const staleAt = (row: Data) => {
                    const observed = Date.parse(row.observed_at);
                    return (
                        !Number.isFinite(observed) ||
                        observed > now ||
                        now - observed >=
                            (n.data_source?.max_stale_seconds ?? 300) * 1000
                    );
                };
                const available = (row: Data) =>
                    staleAt(row)
                        ? t("unknown")
                        : row.availability || t("unknown");
                const criteria: Data = {
                    name: (x: Data) => l(x.display_name),
                    region: (x: Data) => l(x.region),
                    payment_method: (x: Data) =>
                        c.show_payment_methods
                            ? x.payment_method_keys?.join(" ")
                            : "",
                    availability: (x: Data) =>
                        c.show_availability ? available(x) : "",
                };
                const filtered = records.filter((x) => {
                    if (!search || !active.trim()) return true;
                    const values =
                        key === "agent_directory"
                            ? c.filters.map((field: string) =>
                                  Object.hasOwn(criteria, field)
                                      ? criteria[field](x)
                                      : "",
                              )
                            : [l(x.name), l(x.region), l(x.address)];
                    return values
                        .join(" ")
                        .toLocaleLowerCase(lang)
                        .includes(active.trim().toLocaleLowerCase(lang));
                });
                const rows = filtered.slice(
                    0,
                    c.max_rows || c.max_items || limit,
                );
                return (
                    <>
                        {heading(c.title)}
                        {key === "location_directory" && v === "map_list" && (
                            <p role="status" {...fonts.message}>
                                {t(
                                    "Map unavailable. Addresses and directions are listed below.",
                                )}
                            </p>
                        )}
                        {key === "leaderboard" &&
                            (c.period_starts_at || c.period_ends_at) && (
                                <p {...fonts.meta}>
                                    {c.period_starts_at} – {c.period_ends_at}
                                </p>
                            )}
                        {search && (
                            <label>
                                {text("label", t("Search"))}
                                <input
                                    {...fonts.input}
                                    value={active}
                                    onChange={(e) => {
                                        set(e.target.value);
                                        more(c.page_size || 1000);
                                    }}
                                />
                                <button
                                    {...fonts.button}
                                    onClick={() => {
                                        set("");
                                        more(c.page_size || 1000);
                                    }}
                                >
                                    {t("Reset")}
                                </button>
                            </label>
                        )}
                        {key === "agent_directory" && (
                            <p className="result-count" {...fonts.meta}>
                                {t("Showing")} {rows.length} /{" "}
                                {filtered.length}
                            </p>
                        )}
                        {!rows.length ? (
                            <p {...fonts.message}>
                                {key === "leaderboard"
                                    ? t("No published rankings")
                                    : t("No records available")}
                            </p>
                        ) : (
                            collection(rows, (x) => {
                                const stale = staleAt(x);
                                return (
                                    <>
                                        {key === "leaderboard" && (
                                            <>
                                                <strong>
                                                    {text("rank", x.rank + ".")} {text("name", x.public_alias)}
                                                </strong>
                                                {c.show_score && (
                                                    <p>
                                                        {text("label", l(c.score_label))}{" "}
                                                        {text("value", x.score)}
                                                    </p>
                                                )}
                                            </>
                                        )}
                                        {key === "results_feed" && (
                                            <>
                                                <strong {...fonts.title}>
                                                    {l(x.event_label)}
                                                </strong>
                                                <p {...fonts.name}>
                                                    {c.identity_display ===
                                                    "masked_identifier"
                                                        ? x.masked_identifier
                                                        : x.public_alias}
                                                </p>
                                                {c.show_amount && (
                                                    <p>
                                                        {text("amount", x.amount)} {text("unit", x.currency)}
                                                    </p>
                                                )}
                                                {c.show_event_time && (
                                                    <time {...fonts.date} dateTime={x.event_at}>
                                                        {x.event_at}
                                                    </time>
                                                )}
                                            </>
                                        )}
                                        {key === "statistics" && (
                                            <>
                                                {text("label", l(x.label))}
                                                <h3
                                                    className={
                                                        c.animate
                                                            ? "metric-enter"
                                                            : undefined
                                                    }
                                                >
                                                    {text(
                                                        "value",
                                                        x.manual_value ?? t("Unknown"),
                                                    )}{" "}
                                                    {text("unit", l(x.unit))}
                                                </h3>
                                                {text("meta", l(x.source_label))}
                                            </>
                                        )}
                                        {key === "agent_directory" && (
                                            <>
                                                <strong {...fonts.name}>
                                                    {l(x.display_name)}
                                                </strong>
                                                <p {...fonts.address}>{l(x.region)}</p>
                                                {c.show_payment_methods &&
                                                    text("body", x.payment_method_keys.join(", "))}
                                                {c.show_availability && (
                                                    <p {...fonts.status}>{available(x)}</p>
                                                )}
                                                {link(
                                                    x.contact_action_id,
                                                    t("Contact ") +
                                                        l(x.display_name),
                                                )}
                                            </>
                                        )}
                                        {key === "location_directory" && (
                                            <>
                                                <strong {...fonts.name}>{l(x.name)}</strong>
                                                <address {...fonts.address}>
                                                    {l(x.address)}
                                                </address>
                                                <p {...fonts.hours}>{l(x.hours)}</p>
                                                {x.directions_action &&
                                                    link(
                                                        x.directions_action,
                                                        t(
                                                            "Directions to ",
                                                        ) + l(x.name),
                                                    )}
                                            </>
                                        )}
                                        {x.observed_at &&
                                            (c.show_updated !== false ||
                                                stale) && (
                                                <small {...(key === "results_feed" ? fonts.meta : fonts.date)}>
                                                    {stale
                                                        ? t("Stale")
                                                        : ""}{" "}
                                                    {x.observed_at}
                                                </small>
                                            )}
                                    </>
                                );
                            })
                        )}
                        {c.page_size && filtered.length > limit && (
                            <button {...fonts.button} onClick={() => more(limit + c.page_size)}>
                                {t("More")}
                            </button>
                        )}
                    </>
                );
            }
            case "form":
                return (
                    <>
                        {heading(c.title)}
                        <Contact
                            fonts={fonts}
                            binding={s.forms?.[c.form_definition_id]}
                            c={c}
                            t={t}
                            l={l}
                            privacy={link(c.privacy_action, undefined, "primary", "link")}
                            preview={!s.public_id}
                        />
                    </>
                );
            case "popup":
                if (c.scope === "host" && !select) return null;
                return (
                    <Popup
                        fonts={fonts}
                        config={c}
                        variant={v}
                        preview={!!select}
                        storageKey={storageKey}
                        endsAt={vis.ends_at}
                        trigger={l(c.title)}
                        close={t("Close")}
                    >
                        {heading(c.title)}
                        {image(c.image)}
                        {rich(l(c.body))}
                        {buttons(c.buttons)}
                    </Popup>
                );
            case "sticky_actions":
                return (c.scope === "host" && !select) ||
                    (c.mobile_only && band !== "mobile") ? null : combined ? (
                    <FloatingBanner option={combined} content={c} fonts={fonts}
                        l={l} heading={null} link={link} icon={icon} />
                ) : (
                    <div className="row">
                        {c.items?.map((x: Data) => (
                            <span key={x.id}>
                                {custom ? (
                                    <ActionDesign
                                        fonts={fonts}
                                        family={key}
                                        content={c}
                                        item={x}
                                        art={icon(x)}
                                        label={l(x.label)}
                                        action={link(x.action, l(x.label), "primary", "label")}
                                    />
                                ) : (
                                    link(
                                        x.action,
                                        <>
                                            {x.icon && (
                                                <span aria-hidden="true">
                                                    {icon(x)}
                                                </span>
                                            )}
                                            {text("label", l(x.label))}
                                        </>,
                                    )
                                )}
                            </span>
                        ))}
                    </div>
                );
            // additional families
        }
    }
    return (
        <ModuleSection
            {...(motion ? { motion } : {})}
            id={n.id}
            tabIndex={-1}
            aria-label={l(n.accessibility?.label) || undefined}
            aria-description={l(n.accessibility?.description) || undefined}
            data-band={band}
            data-stacking={r.stacking}
            data-custom-design={custom ? "true" : undefined}
            data-own={own}
            data-menu-motion={slim && presentation(key, c).motion !== "none" ? "" : undefined}
            {...sizing.data}
            data-module-background={
                !background
                    ? undefined
                    : background === "transparent"
                      ? "transparent"
                      : "solid"
            }
            className={[key, v, c.tone, n.id === selected ? "chosen" : ""].join(
                " ",
            )}
            style={
                {
                    ...(ctx.surfaceRadius !== undefined &&
                    n.kind === "module" &&
                    !custom &&
                    !["popup", "sticky_actions"].includes(key)
                        ? { borderRadius: ctx.surfaceRadius }
                        : {}),
                    ...style(n.layout),
                    ...(ink
                        ? {
                              "--kd-ink": ink,
                              // Buttons, fields and ordinary cards still paint
                              // the theme's own surfaces inside this module.
                              "--module-surface-ink":
                                  s.document.settings?.theme_overrides?.text_color ||
                                  s.settings?.theme?.colors?.text ||
                                  "#17243c",
                              color: ink,
                          }
                        : {}),
                    ...style({ ...n.style, ...r }),
                    ...(own?.includes("accent")
                        ? { "--kb-accent-ink": contrastingInk(n.style.accent_color) }
                        : {}),
                    ...(slim && n.style?.accent_color
                        ? { "--bar-on": contrastingInk(n.style.accent_color) }
                        : {}),
                    "--item-width": r.item_width
                        ? r.item_width + "px"
                        : undefined,
                    "--offset": (c.offset_px || 0) + "px",
                    ...sizing.style,
                    "--columns": columns,
                } as CSSProperties
            }
            onClick={(e) => {
                if (select) {
                    e.stopPropagation();
                    select(n.id);
                }
            }}
        >
            {content()}
            {n.kind === "module" && n.style?.backdrop && n.style.backdrop !== "none" && (
                <BackdropLayer name={n.style.backdrop} />
            )}
        </ModuleSection>
    );
}
function Qr({ url }: Data) {
    const canvas = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        // Few pages show a code, so only they fetch what draws it.
        if (url)
            void import("qrcode").then(
                ({ default: code }) =>
                    canvas.current && code.toCanvas(canvas.current, url, { width: 162 }),
            );
    }, [url]);
    return url ? (
        <canvas ref={canvas} aria-label="QR" style={{ maxWidth: "100%" }} />
    ) : null;
}
function Popup({
    fonts,
    config: c,
    variant,
    preview,
    storageKey,
    endsAt,
    trigger,
    children,
    close,
}: Data) {
    const dialog = useRef<HTMLDialogElement>(null),
        button = useRef<HTMLButtonElement>(null),
        opened = useRef(false);
    useEffect(() => {
        if (preview || c.trigger === "manual") return;
        function launch() {
            if (opened.current || !dialog.current) return;
            try {
                if (Number(localStorage.getItem(storageKey)) > Date.now())
                    return;
            } catch {}
            dialog.current.showModal();
            opened.current = true;
            try {
                localStorage.setItem(
                    storageKey,
                    String(Date.now() + c.frequency_hours * 3600000),
                );
            } catch {}
        }
        function scroll() {
            const max =
                document.documentElement.scrollHeight - window.innerHeight;
            if (max > 0 && window.scrollY / max >= c.scroll_percent / 100)
                launch();
        }
        const timer =
            c.trigger === "delay"
                ? setTimeout(launch, 1000 * c.delay_seconds)
                : undefined;
        if (c.trigger === "scroll") window.addEventListener("scroll", scroll);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("scroll", scroll);
        };
    }, [
        preview,
        storageKey,
        endsAt,
        c.trigger,
        c.delay_seconds,
        c.frequency_hours,
        c.scroll_percent,
    ]);
    return (
        <>
            {(preview || c.trigger === "manual") && (
                <button
                    ref={button}
                    {...fonts.label}
                    onClick={() => dialog.current?.showModal()}
                >
                    {trigger}
                </button>
            )}
            <dialog
                aria-label={trigger}
                className={variant}
                ref={dialog}
                onKeyDown={(e) => {
                    if (e.key !== "Tab") return;
                    const controls =
                        e.currentTarget.querySelectorAll<HTMLElement>(
                            "button:enabled,a[href]",
                        );
                    const first = controls[0],
                        last = controls[controls.length - 1];
                    if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }}
                onClose={() => {
                    // Native dialogs restore the initiating button, including
                    // an external destination. Use the manual trigger only as a fallback.
                    if (document.activeElement === document.body)
                        button.current?.focus();
                }}
            >
                <button {...fonts.label} onClick={() => dialog.current?.close()}>
                    × {close}
                </button>
                {children}
            </dialog>
        </>
    );
}
