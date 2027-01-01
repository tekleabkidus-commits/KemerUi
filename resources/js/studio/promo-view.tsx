import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, type Data } from "../model";
import { picture } from "../media";
import "../promo/fonts.css";
import sheet from "../promo/promo.css?inline";
import features from "../promo/feature.css?inline";
import { play } from "../promo/feature";
import { picture as artwork } from "../promo/art";
import { setFixed } from "../promo/fixed";
import { DAY, HOUR, midnight } from "../promo/time";
import {
    message,
    notice as noticeHtml,
    popup,
    tick,
    widget,
    type Look,
    type Message,
    type Notice,
    type Show,
    type View,
} from "../promo/view";
import { useStudio } from "./context";
import { Tabs } from "./ui";

let style: CSSStyleSheet | undefined;
const styles = () => {
    if (!style) {
        style = new CSSStyleSheet();
        style.replaceSync(sheet + features);
    }
    return style;
};

/** The time of the server, which decides what is live. */
export const ServerTime = { ahead: 0, now: () => Date.now() + ServerTime.ahead };

/** What players see, drawn at its real width and made smaller to fit the Studio. */
export function Drawing({
    html,
    width,
    height,
    label,
}: {
    html: string;
    width: number;
    height?: number;
    label?: string;
}) {
    const outer = useRef<HTMLDivElement>(null);
    const inner = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const root = inner.current!.shadowRoot || inner.current!.attachShadow({ mode: "open" });
        root.adoptedStyleSheets = [styles()];
        root.innerHTML = html;
        const timer = setInterval(() => tick(root, ServerTime.now()), 1000);
        const stop = play(root);
        return () => {
            clearInterval(timer);
            stop();
        };
    }, [html]);
    useLayoutEffect(() => {
        const fit = () => {
            if (!outer.current || !inner.current) return;
            const scale = Math.min(1, outer.current.clientWidth / width) || 1;
            inner.current.style.transform = scale < 1 ? `scale(${scale})` : "";
            outer.current.style.height = inner.current.offsetHeight * scale + "px";
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(outer.current!);
        observer.observe(inner.current!);
        return () => observer.disconnect();
    }, [width, height]);
    return (
        <div ref={outer} className="k-drawing" role="img" aria-label={label || "Preview"}>
            <div ref={inner} inert style={{ width, height }} />
        </div>
    );
}

/** The files that promo designs use, wherever they are in the image library. */
export function useImages(ids: (string | null | undefined)[]): Data[] {
    const { base } = useStudio();
    const wanted = [...new Set(ids.filter(Boolean))].sort().join(",");
    const [images, set] = useState<Data[]>([]);
    useEffect(() => {
        if (!wanted) return;
        let active = true;
        const query = wanted
            .split(",")
            .map((id) => "ids[]=" + id)
            .join("&");
        api(base + "media?page=1&" + query).then(
            (list) => active && set(list.items),
            () => {},
        );
        return () => {
            active = false;
        };
    }, [base, wanted]);
    return images;
}

/** A saved design as the drawing needs it: with an address in place of an image ID. */
export function lookOf(design: Data, images: Data[]): Look {
    const file = design.image && images.find((item) => item.id === design.image);
    return { ...(design as unknown as Look), image: file ? picture(file, true) : null };
}

export const Art = ({ look }: { look: Pick<Look, "art" | "image"> }) => {
    const html = useMemo(() => artwork(look, ServerTime.now()), [look.art, look.image]);
    return <span className="k-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
};

export const PHONE_WIDTH = 366;
type Live = Extract<View, { kind: "live" }>;

export function show(doc: Data, more: Partial<Show> = {}): Show {
    setFixed(doc.words);
    return {
        now: ServerTime.now(),
        show_end: doc.settings.show_end,
        copy: doc.redeem.mode === "copy",
        ...more,
    };
}

export function WidgetPreview({
    view,
    state,
    width = PHONE_WIDTH,
}: {
    view: View;
    state: Show;
    width?: number;
}) {
    return (
        <Drawing
            html={widget(view, state)}
            width={width}
            label={width > 700 ? "Widget on a computer" : "Widget on a phone"}
        />
    );
}
export const PopupPreview = ({ view, state }: { view: Live; state: Show }) => (
    <Drawing html={popup(view, state)} width={400} height={680} label="Pop-up" />
);
/** An announcement is as tall as what is in it. */
export const NoticePreview = ({ notice }: { notice: Notice }) => (
    <div className="k-low">
        <Drawing html={noticeHtml(notice, ServerTime.now())} width={400} label="Announcement" />
    </div>
);
export const MessagePreview = ({ view }: { view: Message }) => (
    <Drawing html={message(view, ServerTime.now())} width={400} height={680} label="Wish pop-up" />
);

export const states = [
    ["live", "Live code"],
    ["soon", "Coming soon"],
    ["empty", "Nothing planned"],
    ["holiday", "Message only"],
] as const;
export type StateName = (typeof states)[number][0];

/** A fixed example of each state, for looking at a design. */
export function example(kind: StateName, design: Look, doc: Data, rule?: string | null): View {
    const now = ServerTime.now();
    if (kind === "live")
        return {
            kind,
            id: "example",
            code: "DEMO4821",
            amount: 100,
            rule: rule === undefined ? (doc.rules[0]?.text ?? null) : rule,
            ends_at: new Date(Math.floor(now / HOUR) * HOUR + HOUR).toISOString(),
            design,
        };
    if (kind === "soon")
        return {
            kind,
            title: doc.messages.soon,
            starts_at: new Date(midnight(now) + 2 * DAY + 9 * HOUR).toISOString(),
            amount: doc.settings.show_amount_before ? 100 : null,
            design,
        };
    if (kind === "holiday")
        return {
            kind,
            title: design.wish_title || "መልካም በዓል!",
            line: design.wish_line ?? "ለእርስዎና ለቤተሰብዎ መልካም በዓል።",
            starts_at: null,
            design,
        };
    return { kind, title: doc.messages.empty, line: doc.messages.empty_line, design };
}

/** The widget at both widths and the pop-up beside it. */
export function DesignPreview({
    look,
    doc,
    rule,
    children,
}: {
    look: Look;
    doc: Data;
    rule?: string;
    children?: React.ReactNode;
}) {
    const [kind, setKind] = useState<StateName>("live");
    const view = example(kind, look, doc, rule);
    const state = show(doc);
    return (
        <div className="k-promo-stage">
            {rule === undefined && (
                <Tabs label="State" items={[...states]} active={kind} set={setKind} />
            )}
            {children}
            <div>
                <h3>Widget on a computer</h3>
                <WidgetPreview view={view} state={state} width={1080} />
            </div>
            <div className="k-promo-two">
                <div>
                    <h3>Widget on a phone</h3>
                    <WidgetPreview view={view} state={state} />
                </div>
                <div>
                    <h3>Pop-up</h3>
                    {view.kind === "live" ? (
                        <PopupPreview view={view} state={state} />
                    ) : view.kind === "holiday" ? (
                        <MessagePreview view={{ ...view, kind: "message" }} />
                    ) : (
                        <p>The pop-up shows only while a code is live.</p>
                    )}
                </div>
            </div>
        </div>
    );
}
