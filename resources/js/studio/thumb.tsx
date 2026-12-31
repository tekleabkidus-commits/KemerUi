import { useEffect, useMemo, useRef, useState } from "react";
import { useReferences } from "../choices";
import type { Data } from "../model";
import { Page } from "../render";
import { useStudio } from "./context";

/** What the page renderer needs to draw a draft, from the records it refers to. */
export function snapshot(document: Data, refs: Data, settings: Data, actions: Data[]): Data {
    const by = (rows: Data[], value: (row: Data) => unknown) =>
        Object.fromEntries((rows || []).map((row) => [row.id, value(row)]));
    const footerId =
        document.footer?.mode === "selected"
            ? document.footer.footer_id
            : document.footer?.mode === "brand_default"
              ? settings.default_footer_id
              : null;
    return {
        document,
        settings,
        actions,
        media: by(refs.media, (row) => row.variants),
        datasets: by(refs.datasets, (row) => row.document),
        forms: by(refs.forms, (row) => row),
        shared: by(refs.modules, (row) => row.document),
        footer: footerId && refs.footers.find((row: Data) => row.id === footerId)?.document,
    };
}

/** Pages, templates and footers are documents of sections. A shared section is one section. */
export const asPage = (item: Data): Data =>
    item.kind === "modules"
        ? { nodes: [item.document], footer: { mode: "none" } }
        : { footer: { mode: "none" }, ...item.document };

function Picture({ item, settings }: { item: Data; settings: Data }) {
    const { base, brand, actions } = useStudio();
    const page = useMemo(() => asPage(item), [item]);
    const refs = useReferences(base, page, settings);
    const picture = { ...snapshot(page, refs, settings, actions), brand: brand!.id };
    return <Page snapshot={picture} lang="en" select={() => {}} />;
}

/** A small, still picture of a draft. It is drawn only when it scrolls into view. */
export function Thumb({ item }: { item: Data }) {
    const { settings } = useStudio();
    const root = useRef<HTMLDivElement>(null);
    const [seen, see] = useState(false);
    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                see(true);
                observer.disconnect();
            },
            { rootMargin: "200px" },
        );
        observer.observe(root.current!);
        return () => observer.disconnect();
    }, []);
    const empty = item.kind !== "modules" && !item.document.nodes?.length;
    return (
        <div className="k-thumb" aria-hidden="true" inert ref={root}>
            {seen && settings && !empty && (
                <div>
                    <Picture item={item} settings={settings} />
                </div>
            )}
            {empty && <span>Empty</span>}
        </div>
    );
}
