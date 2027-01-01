import { useEffect, useMemo, useState } from "react";
import { useChoices, useReferences } from "../choices";
import { Fields, Json, Select } from "../fields";
import { LinkList } from "../links";
import { node, type Data } from "../model";
import { Page } from "../render";
import { useStudio } from "./context";
import { DraftBar } from "./draft-bar";
import { useQuery } from "./hooks";
import { useLocate } from "./inspector";
import { History } from "./item-menu";
import { PublishButton, usePublish } from "./publish";
import { snapshot } from "./thumb";
import { Button, Loading, Problem, Tabs } from "./ui";
import { useDraft, type Draft } from "./use-draft";
import { wordGroups } from "../words";

/** Load the one draft of the brand look or of its links. */
export function BrandDraft({ kind }: { kind: "settings" | "destinations" }) {
    const { base, workspace } = useStudio();
    const draft = useQuery(base + (kind === "settings" ? "settings/draft" : "destinations"));
    if (draft.error) return <Problem>{draft.error}</Problem>;
    if (!draft.data || !workspace.id) return <Loading />;
    return <Opened initial={draft.data} />;
}

function Opened({ initial }: { initial: Data }) {
    const { refresh } = useStudio();
    const draft = useDraft(initial);
    const wanted = useLocate(draft.item);
    const [tab, setTab] = useState<Tab>("colors");
    const [again, repeat] = useState(0);
    const [history, show] = useState(false);
    const look = initial.kind === "settings";
    const flow = usePublish(draft.item, draft.flush, {
        changed: refresh,
        locate: (message) => {
            const parts = message.split(/[\s·]/)[0].replace(/^\//, "").split(/[./]/);
            if (parts[0] === "default_footer_id") setTab("footer");
            else if (parts[0] === "words") setTab("words");
            else if (parts[1] === "logo") setTab("logo");
            else if (parts[1] === "colors") setTab("colors");
            else setTab("text");
            wanted.current = parts;
            repeat(again + 1);
        },
    });
    // Other screens read the look and the links, so tell them after each save.
    useEffect(() => {
        if (draft.phase === "saved" && draft.version > initial.version) refresh();
    }, [draft.version]);
    return (
        <div className="k-inspector k-brand-draft">
            <DraftBar draft={draft}>
                <Button onClick={() => show(true)}>Versions</Button>
                <PublishButton version={draft.version} flow={flow} />
            </DraftBar>
            {look ? <Look draft={draft} tab={tab} setTab={setTab} /> : <Links draft={draft} />}
            {history && (
                <History
                    item={draft.item}
                    save={draft.flush}
                    restored={(next) => {
                        if (next) draft.adopt(next);
                        refresh();
                    }}
                    close={() => show(false)}
                />
            )}
        </div>
    );
}

const tabs = [
    ["colors", "Colors"],
    ["text", "Text and size"],
    ["logo", "Logo"],
    ["footer", "Footer"],
    ["words", "Small words"],
    ["advanced", "Advanced"],
] as const;
type Tab = (typeof tabs)[number][0];

function Look({ draft, tab, setTab }: { draft: Draft; tab: Tab; setTab: (tab: Tab) => void }) {
    const { base, zone } = useStudio();
    const d = draft.item.document;
    const theme = d.theme;
    const footers = useChoices(tab === "footer" ? base + "footers?picker=1" : "", "footers");
    const files = useChoices(tab === "logo" ? base + "media?picker=1" : "", "files");
    const refs = useReferences(base, { footer: { mode: "brand_default" } }, d);
    const merge = (rows: Data[], more: Data[]) => [
        ...rows,
        ...more.filter((item) => !rows.some((row) => row.id === item.id)),
    ];
    const ctx: Data = {
        base,
        zone,
        lang: "en",
        settings: d,
        media: merge(files.items, refs.media),
        files,
        actions: [],
        brandLogoField: true,
    };
    const setTheme = (next: Data) => draft.setDocument({ ...d, theme: next });
    return (
        <div className="k-look">
            <div>
                <Tabs label="Brand look" items={[...tabs]} active={tab} set={setTab} />
                <fieldset className="k-form" disabled={!draft.editable}>
                    {tab === "colors" && (
                        <div className="k-colors">
                            <Fields
                                fields={Object.keys(theme.colors).map((key) => ({
                                    key,
                                    type: "color",
                                    required: true,
                                }))}
                                v={theme.colors}
                                prefix="theme.colors."
                                ctx={ctx}
                                set={(colors: Data) => setTheme({ ...theme, colors })}
                            />
                        </div>
                    )}
                    {tab === "text" && <Typography theme={theme} set={setTheme} />}
                    {tab === "logo" && (
                        <>
                            <p>Use it in any image field with “Use brand logo”.</p>
                            <Fields
                                fields={[{ key: "logo", label: "Brand logo", type: "media_ref" }]}
                                v={theme}
                                prefix="theme."
                                ctx={ctx}
                                set={setTheme}
                            />
                        </>
                    )}
                    {tab === "footer" && (
                        <>
                            {footers.controls}
                            <Select
                                title="Standard footer"
                                path="default_footer_id"
                                emptyLabel="No standard footer"
                                items={merge(footers.items, refs.footers)}
                                value={d.default_footer_id || ""}
                                onChange={(id: string) =>
                                    draft.setDocument({ ...d, default_footer_id: id || null })
                                }
                            />
                            <p>Every page can use this footer, choose another, or have none.</p>
                        </>
                    )}
                    {tab === "words" && <SmallWords settings={d} set={draft.setDocument} />}
                    {tab === "advanced" && (
                        <Json
                            value={d}
                            set={draft.setDocument}
                            title="All fields of the brand look"
                        />
                    )}
                </fieldset>
            </div>
            <Sample settings={d} refs={refs} />
        </div>
    );
}

/** The fixed words around section content, such as “Days” or “Ends”. */
function SmallWords({ settings, set }: { settings: Data; set: (settings: Data) => void }) {
    const words: Data = settings.words || {};
    const change = (key: string, value: string) => {
        const next = { ...words, [key]: value };
        if (!value) delete next[key];
        const { words: _, ...rest } = settings;
        set(Object.keys(next).length ? { ...rest, words: next } : rest);
    };
    return (
        <>
            <p>
                Sections add these short words around your own text. Write your own version, in any
                language, or leave a field empty to keep the standard word.
            </p>
            {wordGroups.map((group) => (
                <fieldset className="k-words" key={group.title}>
                    <legend>{group.title}</legend>
                    {group.words.map((key) => (
                        <label key={key} data-path={"words." + key}>
                            {key}
                            <input
                                value={words[key] || ""}
                                placeholder={key}
                                maxLength={80}
                                dir="auto"
                                onChange={(e) => change(key, e.target.value)}
                            />
                        </label>
                    ))}
                </fieldset>
            ))}
        </>
    );
}

function Typography({ theme, set }: { theme: Data; set: (theme: Data) => void }) {
    const saved = (theme.font_family || []).join(", ");
    const [fonts, setFonts] = useState(saved);
    const [error, setError] = useState("");
    useEffect(() => setFonts(saved), [saved]);
    return (
        <>
            <label>
                Fonts, best one first
                <input
                    data-field="theme.font_family"
                    maxLength={648}
                    aria-invalid={!!error}
                    value={fonts}
                    onChange={(event) => {
                        setFonts(event.target.value);
                        setError("");
                    }}
                    onBlur={() => {
                        const list = fonts
                            .split(",")
                            .map((value: string) => value.trim())
                            .filter(Boolean);
                        const fine =
                            list.length > 0 &&
                            list.length <= 8 &&
                            list.every((value: string) =>
                                /^[A-Za-z][A-Za-z0-9 -]{0,79}$/.test(value),
                            );
                        if (!fine)
                            return setError(
                                "Type one to eight font names with commas between them. Use letters, numbers, spaces and hyphens.",
                            );
                        if (list.join(", ") !== saved) set({ ...theme, font_family: list });
                    }}
                />
            </label>
            <Problem>{error}</Problem>
            <label>
                Widest page, in pixels
                <input
                    type="number"
                    data-field="theme.max_content_width_px"
                    required
                    min={320}
                    max={1920}
                    value={theme.max_content_width_px ?? ""}
                    onChange={(event) =>
                        set({
                            ...theme,
                            max_content_width_px:
                                event.target.value === "" ? undefined : Number(event.target.value),
                        })
                    }
                />
            </label>
            <label>
                Corners
                <select
                    data-field="theme.corner_radius_px"
                    value={theme.corner_radius_px ?? ""}
                    onChange={(event) => {
                        const next = { ...theme };
                        if (event.target.value === "") delete next.corner_radius_px;
                        else next.corner_radius_px = Number(event.target.value);
                        set(next);
                    }}
                >
                    <option value="">As designed</option>
                    <option value="0">Square</option>
                    <option value="8">A little round</option>
                    <option value="16">Round</option>
                    <option value="24">Very round</option>
                </select>
            </label>
        </>
    );
}

/** A small page that shows the colors, fonts and footer while they change. */
function Sample({ settings, refs }: { settings: Data; refs: Data }) {
    const nodes = useMemo(() => {
        const hero = node("hero", "image_right");
        Object.assign(hero.content, {
            badge: { en: "Preview" },
            headline: { en: "This is your brand" },
            body: { en: "Colors, fonts and corners change here as you edit." },
            buttons: [
                {
                    id: "look",
                    action: "look",
                    label: { en: "A button" },
                    treatment: "primary",
                },
            ],
        });
        hero.actions = [
            { id: "look", type: "open_url", payload: { url: "https://example.invalid/" } },
        ];
        return [hero, node("faq")];
    }, []);
    const document = { nodes, footer: { mode: "brand_default" } };
    return (
        <section
            className="k-look-sample"
            aria-label="Preview of the brand look"
            onClickCapture={(event) => {
                if ((event.target as HTMLElement).closest("a")) event.preventDefault();
            }}
            onSubmitCapture={(event) => event.preventDefault()}
        >
            <Page lang="en" select={() => {}} snapshot={snapshot(document, refs, settings, [])} />
        </section>
    );
}

function Links({ draft }: { draft: Draft }) {
    const { base, zone } = useStudio();
    const d = draft.item.document;
    const uses = useQuery(base + "destinations/consumers");
    const pages = useChoices(base + "pages?picker=1", "pages");
    const files = useChoices(base + "media?picker=1", "files");
    const names = (rows: Record<string, Data[]> = {}) =>
        Object.fromEntries(Object.entries(rows).map(([key, list]) => [key, [...list]]));
    const inventory: Record<string, Data[]> = names(uses.data?.uses);
    // Pages can keep an older version of a section. They keep its links too.
    for (const [key, list] of Object.entries<Data[]>(uses.data?.retained || {}))
        if (d.actions.some((link: Data) => link.id === key))
            inventory[key] = [...(inventory[key] || []), ...list];
    return (
        <fieldset className="k-form" disabled={!draft.editable}>
            <p>
                Shared links, such as “Deposit” or “Telegram”. Change one here and it changes
                everywhere after you publish.
            </p>
            <Problem>{uses.error}</Problem>
            <LinkList
                actions={d.actions}
                set={(actions) => draft.setDocument({ ...d, actions })}
                uses={uses.data ? inventory : undefined}
                ctx={{
                    base,
                    zone,
                    pages: pages.items,
                    pagesSearch: pages.controls,
                    media: files.items,
                    files,
                }}
            />
        </fieldset>
    );
}
