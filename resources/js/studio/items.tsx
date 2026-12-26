import { useState } from "react";
import {
    CalendarHeart,
    Eye,
    FilePlus2,
    FileText,
    House,
    MessageCircle,
    Plus,
    Square,
    Trophy,
} from "lucide-react";
import { useChoices } from "../choices";
import { api, blank, label, modules, node, type Data } from "../model";
import { ago } from "../zone";
import { kinds, useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import { ItemMenu, visual } from "./item-menu";
import { rowStanding } from "./publish";
import { script } from "./share";
import { Thumb } from "./thumb";
import { describe } from "./tree";
import {
    Button,
    CopyButton,
    Dialog,
    Empty,
    Head,
    Loading,
    Pager,
    Pill,
    Problem,
    Search,
    type Icon,
} from "./ui";
import { Viewer } from "./viewer";

/** Ready starting points. Each one is a short list of sections with sample content. */
export const starters: {
    id: string;
    name: string;
    note: string;
    icon: Icon;
    sections: string[];
}[] = [
    {
        id: "promotion",
        name: "Promotions",
        note: "Big banner, offers, countdown, questions",
        icon: CalendarHeart,
        sections: ["hero", "promotion_collection", "countdown", "faq"],
    },
    {
        id: "home",
        name: "Homepage",
        note: "Icon menu, banner, offers, payments",
        icon: House,
        sections: ["icon_navigation", "hero", "promotion_collection", "payment_actions", "faq"],
    },
    {
        id: "event",
        name: "Tournament",
        note: "Banner, prizes, countdown, rules",
        icon: Trophy,
        sections: ["hero", "tournament_showcase", "countdown", "legal"],
    },
    {
        id: "support",
        name: "Help and contact",
        note: "Contact, steps, questions",
        icon: MessageCircle,
        sections: ["hero", "support_panel", "step_guide", "faq"],
    },
    {
        id: "blank",
        name: "Empty page",
        note: "Add your own sections",
        icon: Square,
        sections: [],
    },
];

const tables = [
    { id: "leaderboard", name: "Ranking", note: "Players, points and places" },
    { id: "results", name: "Results", note: "Winning numbers and match results" },
    { id: "agents", name: "Agents", note: "Shops and agents with their contacts" },
];

export function starterDocument(kind: string, name: string, choice: string): Data {
    const document = blank(kind, name, choice);
    if (kind === "footers") document.nodes = ["legal", "social_strip"].map((type) => node(type));
    else if (["pages", "templates"].includes(kind))
        document.nodes = (starters.find(({ id }) => id === choice)?.sections || []).map((type) =>
            node(type),
        );
    return document;
}

const first: Record<string, string> = {
    pages: "promotion",
    templates: "blank",
    datasets: "leaderboard",
};

/** Name it, pick a starting point, and the editor opens. One step for everything. */
export function NewItem({ kind, close }: { kind: string; close: () => void }) {
    const { base, open } = useStudio();
    const { one } = kinds[kind];
    const [choice, choose] = useState<string | Data>(first[kind] || modules[0].type_key);
    const { busy, error, run } = useAction();
    const mine = useChoices(kind === "pages" ? base + "templates?picker=1" : "", "templates");
    const ready = mine.items.filter((item) => item.published_revision);
    const options: { id: string; name: string; note: string; icon?: Icon }[] =
        kind === "datasets" ? tables : ["pages", "templates"].includes(kind) ? starters : [];
    return (
        <Dialog
            title={"New " + one}
            size={options.length > 3 ? "wide" : ""}
            close={close}
            foot={
                <Button type="submit" form="k-new" kind="primary" busy={busy}>
                    {"Create " + one}
                </Button>
            }
        >
            <form
                id="k-new"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const name = String(new FormData(event.currentTarget).get("name")).trim();
                    if (!name) return;
                    void run(async () => {
                        const made = await api(
                            base + kind,
                            "POST",
                            typeof choice === "string"
                                ? { name, document: starterDocument(kind, name, choice) }
                                : {
                                      title: name,
                                      template_id: choice.id,
                                      template_version_id: choice.published_revision,
                                  },
                        );
                        close();
                        open(made);
                    });
                }}
            >
                <label>
                    Name
                    <input
                        name="name"
                        required
                        maxLength={120}
                        autoFocus
                        placeholder={kind === "pages" ? "Summer promotions" : undefined}
                    />
                </label>
                {options.length > 0 && (
                    <fieldset className="k-starters">
                        <legend>{kind === "datasets" ? "What is in it?" : "Start with"}</legend>
                        {options.map((option) => (
                            <label key={option.id}>
                                <input
                                    type="radio"
                                    name="starter"
                                    checked={choice === option.id}
                                    onChange={() => choose(option.id)}
                                />
                                {option.icon && <option.icon size={20} />}
                                <strong>{option.name}</strong>
                                <small>{option.note}</small>
                            </label>
                        ))}
                    </fieldset>
                )}
                {ready.length > 0 && (
                    <fieldset className="k-starters">
                        <legend>Your templates</legend>
                        {ready.map((item) => (
                            <label key={item.id}>
                                <input
                                    type="radio"
                                    name="starter"
                                    checked={(choice as Data).id === item.id}
                                    onChange={() => choose(item)}
                                />
                                <strong>{item.name}</strong>
                                <small>Published template</small>
                            </label>
                        ))}
                    </fieldset>
                )}
                {kind === "modules" && (
                    <label>
                        Kind of section
                        <select
                            value={String(choice)}
                            onChange={(event) => choose(event.target.value)}
                        >
                            {modules.map((family) => (
                                <option key={family.type_key} value={family.type_key}>
                                    {family.name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <Problem>{error}</Problem>
            </form>
        </Dialog>
    );
}

const about: Record<string, string> = {
    pages: "Make a page, publish it, and paste its script into your website.",
    modules: "Edit a shared section once and it changes on every page that uses it.",
    templates: "Your own starting points. Publish a template to use it for new pages.",
    footers: "The bottom of your pages. One footer can be the standard for the brand.",
    datasets: "Rankings, results and agents. Sections show the rows you publish here.",
    "form-definitions": "Questions for visitors. Their answers arrive in Messages.",
};

function noteOf(item: Data): string {
    const d = item.document;
    if (item.kind === "modules") return describe(d).name;
    if (item.kind === "datasets")
        return (
            (tables.find(({ id }) => id === d.kind)?.name || label(d.kind)) +
            ", " +
            d.records.length +
            (d.records.length === 1 ? " row" : " rows")
        );
    if (item.kind === "form-definitions")
        return d.fields.length + (d.fields.length === 1 ? " question" : " questions");
    return d.nodes.length + (d.nodes.length === 1 ? " section" : " sections");
}

/** The list of one kind of item. Pages, Library and Data all use it. */
export function Items({ kind, heading = true }: { kind: string; heading?: boolean }) {
    const { base, can, open, zone, settings, ask, refresh } = useStudio();
    const { one, many } = kinds[kind];
    const window = useWindow();
    const list = useQuery(base + kind + "?" + window.query);
    const [dialog, show] = useState<"new" | Data | null>(null);
    const { error, run } = useAction();
    const data = list.data;
    const create = can.edit && (
        <Button kind="primary" icon={Plus} onClick={() => show("new")}>
            {"New " + one}
        </Button>
    );
    const cards = visual(kind);
    // The empty place shows the same words and button in its middle.
    const empty = !!data && !data.total && !window.search;
    return (
        <>
            {heading ? (
                <Head title={many} text={empty ? undefined : about[kind]}>
                    {!empty && create}
                </Head>
            ) : (
                <div className="k-lead">
                    <p>{!empty && about[kind]}</p>
                    {!empty && create}
                </div>
            )}
            {(window.search || (data && data.total > 0)) && (
                <div className="k-toolbar">
                    <Search
                        value={window.search}
                        set={window.find}
                        label={"Search " + many.toLowerCase()}
                    />
                    <select
                        aria-label="Order"
                        value={window.sort}
                        onChange={(event) => window.order(event.target.value)}
                    >
                        <option value="recent">Last changed</option>
                        <option value="name">Name</option>
                    </select>
                </div>
            )}
            <Problem>{error || list.error}</Problem>
            {!data && !list.error && <Loading />}
            {data && !data.total && (
                <Empty
                    icon={window.search ? FileText : FilePlus2}
                    title={window.search ? "Nothing found" : "No " + many.toLowerCase() + " yet"}
                >
                    <p>{window.search ? "Try another word." : about[kind]}</p>
                    {!window.search && create}
                </Empty>
            )}
            <div className={cards ? "k-cards-grid" : "k-list"} aria-busy={list.loading}>
                {data?.items.map((item: Data) => {
                    const now = rowStanding(item, zone);
                    const standard = kind === "footers" && settings?.default_footer_id === item.id;
                    return (
                        <article className="k-item" key={item.id} data-item={item.id}>
                            {cards && <Thumb item={item} />}
                            <div className="k-item-text">
                                <h2>
                                    <button type="button" onClick={() => open(item)}>
                                        {item.name}
                                    </button>
                                </h2>
                                <small>
                                    {noteOf(item)} · {ago(item.updated_at, zone)}
                                </small>
                                <Pill tone={now.tone}>{now.text}</Pill>
                                {standard && <Pill>Standard footer</Pill>}
                            </div>
                            <div className="k-item-actions">
                                {cards && (
                                    <Button icon={Eye} onClick={() => show(item)}>
                                        View
                                    </Button>
                                )}
                                {kind === "pages" && now.live && (
                                    <CopyButton value={script(item)} done="Script copied">
                                        Copy script
                                    </CopyButton>
                                )}
                                {kind === "footers" && can.manage && !standard && (
                                    <Button
                                        onClick={async () => {
                                            const yes = await ask({
                                                title: "Make this the standard footer?",
                                                text: "Pages with the standard footer show it after you publish the brand look.",
                                                action: "Make standard",
                                            });
                                            if (yes)
                                                await run(async () => {
                                                    const look = await api(base + "settings/draft");
                                                    await api(
                                                        base + "settings/draft",
                                                        "PUT",
                                                        {
                                                            name: look.name,
                                                            document: {
                                                                ...look.document,
                                                                default_footer_id: item.id,
                                                            },
                                                        },
                                                        look.etag,
                                                    );
                                                    refresh();
                                                });
                                        }}
                                    >
                                        Make standard
                                    </Button>
                                )}
                                <ItemMenu
                                    item={item}
                                    standing={now}
                                    changed={() => list.reload()}
                                />
                            </div>
                        </article>
                    );
                })}
            </div>
            <Pager data={data} turn={window.turn} />
            {dialog === "new" && <NewItem kind={kind} close={() => show(null)} />}
            {dialog && dialog !== "new" && (
                <Viewer item={dialog as Data} close={() => show(null)} />
            )}
        </>
    );
}
