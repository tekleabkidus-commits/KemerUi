import { useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowDown,
    ArrowUp,
    Copy,
    Eye,
    EyeOff,
    FolderInput,
    GripVertical,
    Layers,
    Plus,
    Settings2,
    Share2,
    SlidersHorizontal,
    Trash2,
    X,
} from "lucide-react";
import { useChoices, useReferences } from "../choices";
import { Records } from "../fields";
import { copy as freshCopy, modules, node, type Data } from "../model";
import { ModulePicker } from "../module-picker";
import {
    EditableCanvas,
    fieldTab,
    writeInline,
    type InlineField,
    type InspectorTab,
} from "../studio-editor";
import { kinds, useStudio } from "./context";
import { DraftBar } from "./draft-bar";
import { QuickSection } from "./quick-menu";
import { useQuery } from "./hooks";
import { cardsOf, PageSettings, SectionSettings, useLocate } from "./inspector";
import { ItemMenu, visual } from "./item-menu";
import { PromoSection, WinnersSection } from "./promo";
import { FeatureSection } from "./promo-features";
import { PublishButton, standing, usePublish } from "./publish";
import { Share } from "./share";
import { SizeHandles } from "./size-menu";
import { asPage, snapshot } from "./thumb";
import {
    change,
    describe,
    duplicate,
    fillLinks,
    groupsFor,
    insert,
    move,
    moveInto,
    outline,
    remove,
    replace,
    type Row,
} from "./tree";
import {
    Button,
    Dialog,
    Empty,
    IconButton,
    Loading,
    Menu,
    MenuItem,
    Problem,
    Search,
    Tabs,
} from "./ui";
import { useDraft } from "./use-draft";
import { DeviceSwitch, Viewer } from "./viewer";

/** Open any saved item for editing. */
export function Editor({ kind, id }: { kind: string; id: string }) {
    const { base, settings, workspace, go } = useStudio();
    const draft = useQuery(base + kind + "/" + id + "/draft");
    if (draft.error)
        return (
            <Empty title={"This " + kinds[kind].one + " could not be opened"}>
                <Problem>{draft.error}</Problem>
                <Button onClick={() => go(kinds[kind].home)}>Back to {kinds[kind].many}</Button>
            </Empty>
        );
    if (!draft.data || !settings || !workspace.id) return <Loading />;
    return visual(kind) ? (
        <VisualEditor key={id} initial={draft.data} />
    ) : (
        <RecordEditor key={id} initial={draft.data} />
    );
}

/** Records a draft refers to, together with the lists its fields choose from. */
function useContextOf(document: Data, wants: Record<string, boolean>) {
    const studio = useStudio();
    const { base, settings } = studio;
    const refs = useReferences(base, document, settings!);
    const pick = (kind: string, name: string) => ({
        list: useChoices(wants[kind] ? base + kind + "?picker=1" : "", name),
        kind,
    });
    const pages = pick("pages", "pages");
    const footers = pick("footers", "footers");
    const datasets = pick("datasets", "tables");
    const forms = pick("form-definitions", "forms");
    const files = useChoices(base + "media?picker=1", "files");
    const merge = (rows: Data[], more: Data[]) => [
        ...rows,
        ...more.filter((item) => !rows.some((row) => row.id === item.id)),
    ];
    return {
        ...refs,
        base,
        settings: settings!,
        zone: studio.zone,
        open: studio.open,
        promo: (place = "promo") => studio.go(place),
        brand: studio.brand!.id,
        lang: "en",
        pages: merge(pages.list.items, refs.pages),
        pagesSearch: pages.list.controls,
        footers: merge(footers.list.items, refs.footers),
        footersSearch: footers.list.controls,
        datasets: merge(datasets.list.items, refs.datasets),
        datasetsSearch: datasets.list.controls,
        forms: merge(forms.list.items, refs.forms),
        formsSearch: forms.list.controls,
        media: merge(files.items, refs.media),
        files,
    };
}

const blocks: [string, string, string][] = [
    ["group", "Group", "Holds sections together"],
    ["columns", "Columns", "Side by side"],
    ["row", "Row", "One line of sections"],
    ["section", "Band", "A strip with its own background"],
    ["spacer", "Space", "Empty room"],
    ["divider", "Line", "A thin line"],
];

function AddSection({
    container,
    add,
    close,
}: {
    container?: string;
    add: (section: Data) => void;
    close: () => void;
}) {
    const { base } = useStudio();
    const [tab, setTab] = useState<
        "sections" | "designs" | "shared" | "menu" | "access" | "promo" | "features" | "winners" | "blocks"
    >("sections");
    const [term, setTerm] = useState("");
    const mine = useChoices(tab === "shared" ? base + "modules?picker=1" : "", "shared sections");
    return (
        <Dialog
            title={container ? "Add to " + container : "Add a section"}
            size="full"
            close={close}
        >
            <div className="k-toolbar">
                <Tabs
                    label="What to add"
                    active={tab}
                    set={setTab}
                    items={[
                        ["sections", "Sections"],
                        ["designs", "Ready designs"],
                        ["shared", "Shared sections"],
                        ["menu", "Quick menu"],
                        ["access", "Quick access"],
                        ["promo", "Promo code"],
                        ["features", "Features"],
                        ["winners", "Winners"],
                        ["blocks", "Layout"],
                    ]}
                />
                {["sections", "designs"].includes(tab) && (
                    <Search
                        value={term}
                        set={setTerm}
                        label="Search by name, code or motion"
                        autoFocus
                    />
                )}
            </div>
            {tab === "sections" || tab === "designs" ? (
                <ModulePicker filter={term} view={tab} onAdd={add} />
            ) : tab === "menu" || tab === "access" ? (
                <QuickSection key={tab} kind={tab} add={add} />
            ) : tab === "promo" ? (
                <PromoSection add={() => add({ id: crypto.randomUUID(), kind: "promo_widget" })} />
            ) : tab === "features" ? (
                <FeatureSection
                    add={() => add({ id: crypto.randomUUID(), kind: "feature_widget" })}
                />
            ) : tab === "winners" ? (
                <WinnersSection
                    add={() => add({ id: crypto.randomUUID(), kind: "winners_widget" })}
                />
            ) : tab === "blocks" ? (
                <div className="k-tiles">
                    {blocks.map(([type, name, note]) => (
                        <button key={type} type="button" onClick={() => add(node(type))}>
                            <strong>{name}</strong>
                            <small>{note}</small>
                        </button>
                    ))}
                </div>
            ) : (
                <>
                    <p>A shared section is edited once and changes on every page that uses it.</p>
                    {mine.controls}
                    {mine.items.map((item) => (
                        <div className="k-row" key={item.id}>
                            <span>
                                <strong>{item.name}</strong>
                                <small>{describe(item.document).name}</small>
                            </span>
                            <Button
                                kind="primary"
                                onClick={() =>
                                    add({
                                        id: crypto.randomUUID(),
                                        kind: "shared_module",
                                        mode: "follow",
                                        shared_module_id: item.id,
                                    })
                                }
                            >
                                Use it
                            </Button>
                            <Button onClick={() => add(freshCopy(item.document))}>
                                Copy without link
                            </Button>
                        </div>
                    ))}
                </>
            )}
        </Dialog>
    );
}

function Outline({
    rows,
    ctx,
    selected,
    select,
    act,
    add,
    single,
}: {
    rows: Row[];
    ctx: Data;
    selected: string;
    select: (id: string) => void;
    act: Actions;
    add: (inside?: string) => void;
    single: boolean;
}) {
    const [over, setOver] = useState("");
    return (
        <div className="k-outline">
            {rows.map((row) => {
                const { n } = row;
                const { name, hint } = describe(n);
                const shared =
                    n.kind === "shared_module" &&
                    ctx.modules.find((item: Data) => item.id === n.shared_module_id)?.name;
                const hidden = n.visibility?.enabled === false;
                const movable = ctx.edit && !(single && !row.parent);
                return (
                    <div
                        key={n.id}
                        className={[
                            "k-outline-row",
                            n.id === selected ? "active" : "",
                            hidden ? "off" : "",
                            over === n.id ? "over" : "",
                        ].join(" ")}
                        style={{ paddingLeft: 8 + row.depth * 14 }}
                        draggable={movable}
                        onDragStart={(event) => event.dataTransfer.setData("text/plain", n.id)}
                        onDragOver={(event) => {
                            event.preventDefault();
                            setOver(n.id);
                        }}
                        onDragLeave={() => setOver("")}
                        onDrop={(event) => {
                            event.preventDefault();
                            setOver("");
                            const from = rows.find(
                                (item) => item.n.id === event.dataTransfer.getData("text/plain"),
                            );
                            if (from && from.parent === row.parent && from !== row)
                                act.move(from, row.i);
                        }}
                    >
                        {movable && <GripVertical size={14} className="k-grip" />}
                        <button
                            type="button"
                            aria-current={n.id === selected || undefined}
                            onClick={() => select(n.id)}
                        >
                            <strong>{shared || name}</strong>
                            {hint && <small>{hint}</small>}
                        </button>
                        {hidden && <EyeOff size={14} />}
                        {ctx.edit && (
                            <SectionMenu row={row} rows={rows} act={act} movable={movable} />
                        )}
                        {ctx.edit && n.children && (
                            <IconButton
                                icon={Plus}
                                label={"Add inside " + name}
                                onClick={() => add(n.id)}
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
}

interface Actions {
    move: (row: Row, to: number) => void;
    duplicate: (row: Row) => void;
    remove: (row: Row) => void;
    toggle: (row: Row) => void;
    into: (row: Row, parent: string) => void;
}

function SectionMenu({
    row,
    rows,
    act,
    movable,
}: {
    row: Row;
    rows: Row[];
    act: Actions;
    movable: boolean;
}) {
    const { n } = row;
    const hidden = n.visibility?.enabled === false;
    const groups = rows.filter((item) => item.n.kind === "group");
    if (!movable && n.kind !== "module") return null;
    return (
        <Menu label={"More for " + describe(n).name} trigger="⋯" className="k-section-menu">
            {movable && (
                <>
                    <MenuItem
                        icon={ArrowUp}
                        disabled={row.i === 0}
                        onClick={() => act.move(row, row.i - 1)}
                    >
                        Move up
                    </MenuItem>
                    <MenuItem
                        icon={ArrowDown}
                        disabled={row.i === row.siblings.length - 1}
                        onClick={() => act.move(row, row.i + 1)}
                    >
                        Move down
                    </MenuItem>
                    <MenuItem icon={Copy} onClick={() => act.duplicate(row)}>
                        Duplicate
                    </MenuItem>
                </>
            )}
            {n.kind === "module" && (
                <MenuItem icon={hidden ? Eye : EyeOff} onClick={() => act.toggle(row)}>
                    {hidden ? "Show" : "Hide"}
                </MenuItem>
            )}
            {movable && (
                <>
                    {row.parent &&
                        rows.find((item) => item.n.id === row.parent)?.n.type_key !== "tabs" && (
                            <MenuItem icon={FolderInput} onClick={() => act.into(row, "")}>
                                Move out of the group
                            </MenuItem>
                        )}
                    {groupsFor(rows, row).map((group) => (
                        <MenuItem
                            key={group.n.id}
                            icon={FolderInput}
                            onClick={() => act.into(row, group.n.id)}
                        >
                            Move into group {groups.indexOf(group) + 1}
                        </MenuItem>
                    ))}
                    <MenuItem icon={Trash2} danger onClick={() => act.remove(row)}>
                        Remove
                    </MenuItem>
                </>
            )}
        </Menu>
    );
}

/** The small bar that follows the selected section on the page. */
function Floating({ row, act, add }: { row: Row; act: Actions; add: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const [box, place] = useState<{ top: number; bottom: number } | null>(null);
    useEffect(() => {
        const frame = ref.current?.closest<HTMLElement>(".k-frame");
        if (!frame) return;
        const measure = () => {
            const section = frame.querySelector<HTMLElement>(
                'section[id="' + CSS.escape(row.n.id) + '"]',
            );
            if (!section?.getClientRects().length) return place(null);
            const outer = frame.getBoundingClientRect();
            const inner = section.getBoundingClientRect();
            place({ top: inner.top - outer.top, bottom: inner.bottom - outer.top });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(frame);
        const section = frame.querySelector('section[id="' + CSS.escape(row.n.id) + '"]');
        if (section) observer.observe(section);
        return () => observer.disconnect();
    });
    return (
        <div ref={ref} className="k-floating" hidden={!box}>
            {box && (
                <>
                    <div
                        style={{ top: Math.max(box.top, 0) }}
                        role="toolbar"
                        aria-label="Selected section"
                    >
                        <IconButton
                            icon={ArrowUp}
                            label="Move up"
                            disabled={row.i === 0}
                            onClick={() => act.move(row, row.i - 1)}
                        />
                        <IconButton
                            icon={ArrowDown}
                            label="Move down"
                            disabled={row.i === row.siblings.length - 1}
                            onClick={() => act.move(row, row.i + 1)}
                        />
                        <IconButton
                            icon={Copy}
                            label="Duplicate"
                            onClick={() => act.duplicate(row)}
                        />
                        <IconButton icon={Trash2} label="Remove" onClick={() => act.remove(row)} />
                    </div>
                    <button
                        type="button"
                        style={{ top: box.bottom }}
                        onClick={add}
                        aria-label="Add a section below"
                        title="Add a section below"
                    >
                        <Plus size={16} />
                    </button>
                </>
            )}
        </div>
    );
}

function VisualEditor({ initial }: { initial: Data }) {
    const { go, actions, settings, workspace } = useStudio();
    const draft = useDraft(initial);
    const { item, kind } = draft;
    const d = item.document;
    const single = kind === "modules";
    const nodes: Data[] = useMemo(() => (single ? [d] : d.nodes || []), [single, d]);
    const rows = useMemo(() => outline(nodes), [nodes]);
    const [selected, choose] = useState(single ? initial.document.id : "");
    const [card, chooseCard] = useState("");
    const [tab, setTab] = useState<InspectorTab>("content");
    const [width, setWidth] = useState(0);
    const [panel, showPanel] = useState<"" | "outline" | "settings">("");
    const [dialog, show] = useState<"" | "view" | "share">("");
    const [adding, setAdding] = useState<{ inside?: string; after?: string } | null>(null);
    const row = rows.find((item) => item.n.id === selected) || (single ? rows[0] : undefined);
    const n = row?.n;

    const context = useContextOf(d, {
        pages: true,
        footers: !single,
        datasets: ["leaderboard", "results_feed", "agent_directory"].includes(n?.type_key),
        "form-definitions": n?.type_key === "form",
    });
    const ctx: Data = {
        ...context,
        edit: draft.editable,
        all: rows,
        actions: [...actions, ...(n?.actions || [])],
    };

    const setNodes = (next: Data[]) =>
        draft.setDocument(single ? next[0] : { ...draft.item.document, nodes: next });
    const select = (id: string, cardId = "", at?: InspectorTab) => {
        choose(id);
        chooseCard(cardId);
        if (at) setTab(at);
    };
    /** The card that is being edited comes into view on the page as well. */
    const pickCard = (cardId: string) => {
        chooseCard(cardId);
        const section = row?.n.id;
        if (!cardId || !section) return;
        requestAnimationFrame(() => {
            const at = CSS.escape(cardId);
            document
                .querySelector(
                    `.k-canvas section[id="${CSS.escape(section)}"] :is([data-promotion="${at}"], [data-card-id="${at}"])`,
                )
                ?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
        });
    };
    const show_ = (id: string) => {
        select(id);
        showPanel("");
        requestAnimationFrame(() =>
            document
                .querySelector('.k-canvas section[id="' + CSS.escape(id) + '"]')
                ?.scrollIntoView({ block: "center", behavior: "smooth" }),
        );
    };
    // On a phone the sizes lie over the lower half of the screen, so the section
    // moves to the top, where every change shows.
    useEffect(() => {
        if (panel !== "settings" || tab !== "size" || !selected) return;
        if (!matchMedia("(max-width: 860px)").matches) return;
        const frame = requestAnimationFrame(() => {
            const section = document.querySelector(
                '.k-canvas section[id="' + CSS.escape(selected) + '"]',
            );
            const open = section?.querySelector(":scope > dialog[open]");
            (open || section)?.scrollIntoView({ block: "start" });
        });
        return () => cancelAnimationFrame(frame);
    }, [panel, tab, selected]);
    const act: Actions = {
        move: (at, to) => setNodes(move(nodes, at, to)),
        duplicate: (at) => {
            const next = duplicate(nodes, at);
            setNodes(next.nodes);
            show_(next.id);
        },
        remove: (at) => {
            setNodes(remove(nodes, at));
            select("");
        },
        toggle: (at) =>
            setNodes(
                replace(nodes, at, {
                    ...at.n,
                    visibility: { ...at.n.visibility, enabled: at.n.visibility?.enabled === false },
                }),
            ),
        into: (at, parent) => setNodes(moveInto(nodes, at, parent)),
    };
    const add = (section: Data) => {
        const after = rows.find((item) => item.n.id === adding?.after);
        if (adding?.inside) setNodes(change(nodes, adding.inside, (list) => [...list, section]));
        else if (after) setNodes(insert(nodes, after.parent, after.i + 1, section));
        else setNodes([...nodes, section]);
        setAdding(null);
        show_(section.id);
        setTab("content");
    };

    const wanted = useLocate([selected, card, tab, panel]);
    /** A check answers with a path such as /nodes/2/content/items/0/image. */
    const locate = (message: string) => {
        const parts = message.split(/[\s·]/)[0].replace(/^\//, "").split(/[./]/);
        let value: Data = d;
        let id = single ? d.id : "";
        while (["nodes", "children"].includes(parts[0]) && parts.length > 1) {
            value = value?.[parts.shift()!]?.[parts.shift()!];
            if (value?.kind && value.id) id = value.id;
        }
        if (parts.at(-1) === "en") parts.pop();
        const target = rows.find((item) => item.n.id === id)?.n;
        const family = modules.find((item) => item.type_key === target?.type_key);
        let at: InspectorTab =
            parts[0] === "style" ? (parts[1] === "size" ? "size" : "design") : "more";
        let cardId = "";
        if (parts[0] === "content" && family) {
            const { key, cards } = cardsOf(target);
            if (parts[1] === key && cards[Number(parts[2])]) cardId = cards[Number(parts[2])].id;
            let fields: Data[] = family.fields;
            for (let i = 1; i < parts.length; i++) {
                const field = fields.find((item) => item.key === parts[i]);
                if (!field) continue;
                if (field.type === "array" && field.item_fields) {
                    fields = field.item_fields;
                    i++;
                } else {
                    at = fieldTab(field);
                    break;
                }
            }
        }
        if (["content", "settings", "accessibility", "visibility", "layout"].includes(parts[0]))
            parts.shift();
        wanted.current = parts;
        select(id, cardId, at);
        showPanel("settings");
        // The same field again: nothing else changes, so ask for one more pass.
        if (id === selected && at === tab)
            chooseCard((old) => (old === cardId ? cardId + " " : cardId));
    };

    const flow = usePublish(item, draft.flush, {
        locate,
        fill: (link, shared) => draft.setDocument(fillLinks(draft.item.document, link, shared)),
    });
    const state = flow.state.data;
    const now = state
        ? standing({
              version: draft.version,
              live: state.live_version,
              disabled: state.disabled,
              schedule: state.schedule,
          })
        : { live: false, text: "" };
    const picture = useMemo(
        () => ({
            ...snapshot(asPage(item), ctx, settings!, actions),
            brand: ctx.brand,
            websites: workspace.origins,
        }),
        [
            item,
            context.modules,
            context.media,
            context.footers,
            context.datasets,
            context.forms,
            settings,
            actions,
            workspace.origins,
        ],
    );
    const back = () => go(kinds[kind].home);
    const container = adding?.inside && rows.find((item) => item.n.id === adding.inside)?.n;

    return (
        <div className="k-editor" data-panel={panel || undefined} data-tab={tab}>
            <DraftBar draft={draft} back={back} locate={locate}>
                <DeviceSwitch width={width} set={setWidth} />
                <Button icon={Eye} onClick={() => show("view")} title="See the finished page">
                    View
                </Button>
                {["pages", "modules"].includes(kind) && (
                    <Button icon={Share2} onClick={() => show("share")} title="Script and link">
                        Share
                    </Button>
                )}
                <ItemMenu
                    item={{ ...item, disabled: !!state?.disabled }}
                    standing={now}
                    save={draft.flush}
                    changed={(next) => {
                        if (next) draft.adopt(next);
                        flow.state.reload();
                    }}
                    removed={back}
                />
                <PublishButton version={draft.version} flow={flow} />
            </DraftBar>
            {context.error && <div className="k-strip bad">{context.error}</div>}
            <div className="k-workspace">
                <aside className="k-left" aria-label="Sections">
                    <header>
                        <h2>{single ? "Section" : "Sections"}</h2>
                        <IconButton
                            icon={X}
                            label="Close sections"
                            className="k-only-small"
                            onClick={() => showPanel("")}
                        />
                    </header>
                    {ctx.edit && !single && (
                        <Button kind="primary" icon={Plus} onClick={() => setAdding({})}>
                            Add section
                        </Button>
                    )}
                    <Outline
                        rows={rows}
                        ctx={ctx}
                        selected={selected}
                        select={show_}
                        act={act}
                        single={single}
                        add={(inside) => setAdding({ inside })}
                    />
                    {!single && (
                        <button
                            type="button"
                            className="k-page-settings"
                            aria-current={!n || undefined}
                            onClick={() => {
                                select("");
                                showPanel("settings");
                            }}
                        >
                            <Settings2 size={16} />
                            {kind === "pages" ? "Page settings" : "Settings"}
                        </button>
                    )}
                </aside>
                <div
                    className="k-canvas"
                    onClick={(event) => {
                        // A click beside the page shows the settings of the page.
                        if (event.target === event.currentTarget && !single) select("");
                    }}
                >
                    <div className="k-frame" style={{ width: width || "100%" }}>
                        {nodes.length ? (
                            <EditableCanvas
                                snapshot={picture}
                                nodes={nodes}
                                lang="en"
                                selected={selected}
                                editable={ctx.edit}
                                inspect={(id: string, cardId?: string, at?: InspectorTab) => {
                                    const known = rows.some((item) => item.n.id === id);
                                    // A click inside a shared section selects the section itself.
                                    if (known)
                                        select(id, cardId ?? (id === selected ? card : ""), at);
                                }}
                                commit={(id: string, field: InlineField, value: string) => {
                                    const target = rows.find((item) => item.n.id === id);
                                    if (target && ctx.edit)
                                        setNodes(
                                            replace(
                                                nodes,
                                                target,
                                                writeInline(target.n, field, value),
                                            ),
                                        );
                                }}
                            />
                        ) : (
                            <Empty icon={Layers} title="Start with a section">
                                <p>
                                    Choose one with sample pictures and words, then make it yours.
                                </p>
                                {ctx.edit && (
                                    <Button
                                        kind="primary"
                                        icon={Plus}
                                        onClick={() => setAdding({})}
                                    >
                                        Add section
                                    </Button>
                                )}
                            </Empty>
                        )}
                        {row && ctx.edit && tab === "size" && row.n.kind === "module" && (
                            <SizeHandles
                                key={row.n.id}
                                n={row.n}
                                ctx={ctx}
                                set={(next) => setNodes(replace(nodes, row, next))}
                            />
                        )}
                        {row && ctx.edit && !single && tab !== "size" && (
                            <Floating
                                row={row}
                                act={act}
                                add={() => setAdding({ after: row.n.id })}
                            />
                        )}
                    </div>
                </div>
                <aside className="k-inspector" aria-label="Settings">
                    <IconButton
                        icon={X}
                        label="Close settings"
                        className="k-only-small"
                        onClick={() => showPanel("")}
                    />
                    {row ? (
                        <SectionSettings
                            key={row.n.id}
                            row={row}
                            ctx={ctx}
                            tab={tab}
                            setTab={setTab}
                            card={card.trim()}
                            chooseCard={pickCard}
                            alone={kind === "modules"}
                            set={(next) => setNodes(replace(nodes, row, next))}
                        />
                    ) : (
                        <PageSettings item={item} ctx={ctx} edit={draft.edit} />
                    )}
                </aside>
            </div>
            <nav className="k-editor-tabs" aria-label="Editor panels">
                <button
                    aria-pressed={panel === "outline"}
                    onClick={() => showPanel(panel === "outline" ? "" : "outline")}
                >
                    <Layers size={18} /> Sections
                </button>
                {ctx.edit && !single && (
                    <button onClick={() => setAdding({})}>
                        <Plus size={18} /> Add
                    </button>
                )}
                <button
                    aria-pressed={panel === "settings"}
                    onClick={() => showPanel(panel === "settings" ? "" : "settings")}
                >
                    <SlidersHorizontal size={18} /> {n ? "This section" : "Settings"}
                </button>
            </nav>
            {adding && (
                <AddSection
                    container={container ? describe(container).name : undefined}
                    add={add}
                    close={() => setAdding(null)}
                />
            )}
            {dialog === "view" && (
                <Viewer
                    item={item}
                    save={draft.editable ? draft.flush : undefined}
                    close={() => show("")}
                />
            )}
            {dialog === "share" && <Share item={item} live={now.live} close={() => show("")} />}
        </div>
    );
}

/** Tables and forms: a plain list of records with the same bar above it. */
function RecordEditor({ initial }: { initial: Data }) {
    const { go, actions } = useStudio();
    const draft = useDraft(initial);
    const { item, kind } = draft;
    const context = useContextOf(item.document, {});
    const wanted = useLocate(item);
    const [, again] = useState(0);
    const locate = (message: string) => {
        const parts = message.split(/[\s·]/)[0].replace(/^\//, "").split(/[./]/);
        if (parts.at(-1) === "en") parts.pop();
        wanted.current = parts;
        again((value) => value + 1);
    };
    const flow = usePublish(item, draft.flush, { locate });
    const state = flow.state.data;
    const now = state
        ? standing({
              version: draft.version,
              live: state.live_version,
              schedule: state.schedule,
          })
        : { live: false, text: "" };
    const back = () => go(kinds[kind].home);
    return (
        <div className="k-editor k-inspector">
            <DraftBar draft={draft} back={back} locate={locate}>
                <ItemMenu
                    item={item}
                    standing={now}
                    save={draft.flush}
                    changed={(next) => {
                        if (next) draft.adopt(next);
                        flow.state.reload();
                    }}
                    removed={back}
                />
                <PublishButton version={draft.version} flow={flow} />
            </DraftBar>
            <fieldset className="k-form k-record" disabled={!draft.editable}>
                <p>
                    {kind === "datasets"
                        ? "Add a row for each entry. Sections that use this table show it after you publish."
                        : "Add the questions visitors answer. Messages arrive in Data, Messages."}
                </p>
                <Records
                    v={item.document}
                    set={draft.setDocument}
                    ctx={{ ...context, actions, edit: draft.editable, all: [] }}
                />
            </fieldset>
        </div>
    );
}
