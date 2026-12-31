import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Copy, Pencil, Plus, Ticket, Trash2 } from "lucide-react";
import { useChoices } from "../choices";
import { MediaField } from "../media";
import { api, type Data } from "../model";
import {
    clock,
    DAY,
    day,
    ethiopianClock,
    ethiopianDay,
    ethiopianRange,
    fromIsoDay,
    isoDay,
    midnight,
    range,
} from "../promo/time";
import defaults from "../../../contracts/promo_defaults.json";
import { popupEmbed, promoAddress, redeemEmbed, widgetCode } from "../promo/codes";
import { money, resultNames, shapes, type Notice, type Result, type View } from "../promo/view";
import { useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { CodeDialog } from "./promo-codes";
import {
    Art,
    DesignPreview,
    example,
    lookOf,
    NoticePreview,
    PopupPreview,
    ServerTime,
    show,
    useImages,
    WidgetPreview,
} from "./promo-view";
import { Websites } from "./share";
import { explain } from "./tree";
import {
    Button,
    Card,
    CodeBox,
    Empty,
    Head,
    IconButton,
    Loading,
    Pill,
    Problem,
    Tabs,
    Toggle,
} from "./ui";

const tabs = [
    ["schedule", "Schedule"],
    ["rules", "Rules"],
    ["designs", "Designs"],
    ["messages", "Waiting messages"],
    ["notice", "Notice"],
    ["settings", "Settings"],
    ["embed", "Embed codes"],
] as const;
type Tab = (typeof tabs)[number][0];

/** What every tab works with. A change to `doc` is seen by players after `save`. */
interface Promo {
    doc: Data;
    set: (change: (doc: Data) => Data) => void;
    codes: Data[];
    images: Data[];
    edit: boolean;
    took: (answer: Data, text?: string) => void;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const id = () => crypto.randomUUID().slice(0, 13);

/** One code and one design, for the pop-up and the widget together. */
export function PromoPlace() {
    const { path, go, base, can, say, ask } = useStudio();
    const at = path.split("/")[1];
    const tab: Tab = tabs.some(([key]) => key === at) ? (at as Tab) : "schedule";
    const query = useQuery(base + "promo", 60000);
    const saved = query.data;
    // Unsaved changes, with the version that they started from.
    const [draft, setDraft] = useState<{ doc: Data; etag: string } | null>(null);
    const doc: Data | null = draft?.doc || saved?.document || null;
    const dirty = !!draft && !same(draft.doc, saved?.document);
    const { busy, error, run, setError } = useAction();
    const images = useImages(
        doc ? [...doc.designs.map((design: Data) => design.image), doc.notice.image] : [],
    );

    // The server says what time it is, once with every answer.
    useEffect(() => {
        if (saved?.now) ServerTime.ahead = Date.parse(saved.now) - Date.now();
    }, [saved]);
    const took = useCallback(
        (answer: Data, text?: string) => {
            query.setData(answer);
            if (text) say(text);
        },
        [query.setData, say],
    );
    const put = (document: Data, etag: string, text: string) =>
        run(async () => {
            const answers = document.redeem.answers.filter((one: Data) => one.text.trim());
            const answer = await api(
                base + "promo",
                "PUT",
                { document: { ...document, redeem: { ...document.redeem, answers } } },
                etag,
            ).catch((reason: Error) => {
                throw Error(explain(reason.message));
            });
            took(answer, text);
            setDraft((old) => old && { ...old, etag: old.etag === etag ? answer.etag : old.etag });
        });
    const save = async () => {
        if (await put(draft!.doc, draft!.etag, "Saved. Players see it now")) setDraft(null);
    };
    /** A switch acts at once. It does not take unfinished changes with it. */
    const flip = async (change: (doc: Data) => Data, text: string) => {
        if (await put(change(saved!.document), saved!.etag, text))
            setDraft((old) => old && { ...old, doc: change(old.doc) });
    };

    const leaving = useRef({ dirty, ask });
    leaving.current = { dirty, ask };
    useEffect(() => {
        const leave = (event: Event) => {
            if (!leaving.current.dirty) return;
            event.preventDefault();
            const { retry } = (event as CustomEvent).detail || {};
            void leaving.current
                .ask({
                    title: "Leave without saving?",
                    text: "Your changes to Promo codes are not saved yet.",
                    action: "Leave without saving",
                    danger: true,
                })
                .then((answer) => {
                    if (!answer) return;
                    setDraft(null);
                    leaving.current.dirty = false;
                    retry?.();
                });
        };
        const unload = (event: BeforeUnloadEvent) => {
            if (leaving.current.dirty) event.preventDefault();
        };
        window.addEventListener("studio:before-navigate", leave);
        window.addEventListener("beforeunload", unload);
        return () => {
            window.removeEventListener("studio:before-navigate", leave);
            window.removeEventListener("beforeunload", unload);
        };
    }, []);

    if (!doc || !saved)
        return (
            <>
                <Head title="Promo codes" />
                <Problem>{query.error}</Problem>
                {!query.error && <Loading />}
            </>
        );
    const on = saved.document.enabled;
    const promo: Promo = {
        doc,
        set: (change) => {
            setError("");
            setDraft((old) => ({
                doc: change(old?.doc || saved.document),
                etag: old?.etag || saved.etag,
            }));
        },
        codes: saved.codes,
        images,
        edit: can.publish,
        took,
    };
    return (
        <div className="k-promo">
            <Head
                title="Promo codes"
                text="One code and one design, for the pop-up and the widget together. Changes act at once."
            >
                <div className="k-form">
                    <Toggle
                        checked={on}
                        disabled={!can.publish || busy}
                        onChange={() =>
                            void flip(
                                (old) => ({ ...old, enabled: !on }),
                                on
                                    ? "Promos are off. The pop-up is gone and the widget waits"
                                    : "Promos are on",
                            )
                        }
                    >
                        Promos are {on ? "on" : "off"}
                    </Toggle>
                </div>
            </Head>
            {!can.publish && (
                <p className="k-note">
                    You can look at Promo codes. Only people who may publish can change them, and
                    see a code before it starts.
                </p>
            )}
            <Tabs
                label="Promo codes"
                items={[...tabs]}
                active={tab}
                set={(key) => go("promo/" + key)}
            />
            <Problem>{error || query.error}</Problem>
            {tab === "schedule" && <Schedule promo={promo} />}
            <fieldset disabled={!can.publish} className="k-plain-fields">
                {tab === "rules" && <Rules promo={promo} />}
                {tab === "designs" && <Designs promo={promo} />}
                {tab === "messages" && <Messages promo={promo} />}
                {tab === "notice" && (
                    <NoticeTab
                        promo={promo}
                        on={saved.document.notice.enabled}
                        ready={!dirty && !!saved.document.notice.account}
                        flip={() =>
                            void flip(
                                (old) => ({
                                    ...old,
                                    notice: { ...old.notice, enabled: !old.notice.enabled },
                                }),
                                saved.document.notice.enabled
                                    ? "The notice is off"
                                    : "The notice is on. Players see it now",
                            )
                        }
                        busy={busy}
                    />
                )}
                {tab === "settings" && <SettingsTab promo={promo} />}
            </fieldset>
            {tab === "embed" && <Embed />}
            {dirty && (
                <div className="k-promo-save" role="group" aria-label="Unsaved changes">
                    <span>Not saved yet</span>
                    <Button onClick={() => setDraft(null)}>Undo changes</Button>
                    <Button kind="go" busy={busy} onClick={() => void save()}>
                        Save
                    </Button>
                </div>
            )}
        </div>
    );
}

/* ---------- Schedule ---------- */

function Schedule({ promo }: { promo: Promo }) {
    const { doc, codes, images, edit, took } = promo;
    const { base, ask } = useStudio();
    const { busy, error, run } = useAction();
    const [dialog, open] = useState<{ row?: Data } | null>(null);
    const [old, setOld] = useState(false);
    const [now, setNow] = useState(ServerTime.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(ServerTime.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    const rows = codes.map((row) => ({
        ...row,
        start: Date.parse(row.starts_at),
        end: Date.parse(row.ends_at),
    })) as Data[];
    const active = doc.enabled ? rows.filter((row) => row.enabled) : [];
    const live = active.find((row) => row.start <= now && now < row.end);
    const next = active.find((row) => row.start > now);
    const wish = doc.holidays.find(
        (holiday: Data) => holiday.from <= isoDay(now) && isoDay(now) <= holiday.to,
    );
    const nameOf = (row: Data) =>
        doc.designs.find((design: Data) => design.id === row.design)?.name || "a removed design";
    const codeOf = (row: Data) => row.code || "Hidden until it starts";
    const birr = (row: Data) => (row.amount ? money(row.amount) + " ብር, " : "");
    const shown = rows.filter((row) => row.end > now || old);
    const ended = rows.length - rows.filter((row) => row.end > now).length;

    const flip = (row: Data) =>
        run(async () =>
            took(
                await api(
                    base + "promo/codes/" + row.id,
                    "PUT",
                    {
                        code: row.code,
                        starts_at: row.starts_at,
                        ends_at: row.ends_at,
                        amount: row.amount,
                        design: row.design,
                        rule: row.rule,
                        own_rule: row.own_rule,
                        enabled: !row.enabled,
                    },
                    row.etag,
                ),
                row.enabled ? row.code + " is off" : row.code + " is on",
            ),
        );
    const remove = async (row: Data) => {
        const answer = await ask({
            title: "Delete " + row.code + "?",
            text:
                row === live
                    ? "Players see it now. It disappears from the pop-up and the widget at once."
                    : "Its time becomes free again.",
            action: "Delete code",
            danger: true,
        });
        if (answer)
            await run(async () =>
                took(
                    await api(base + "promo/codes/" + row.id, "DELETE", undefined, row.etag),
                    row.code + " is deleted",
                ),
            );
    };
    let last = 0;
    let before = 0;
    return (
        <>
            <div className="k-promo-now">
                <section className="on">
                    <h2>Players see now</h2>
                    <strong>
                        {live ? codeOf(live) : wish ? "Holiday wish" : "Waiting message"}
                    </strong>
                    <p>
                        {live
                            ? `${birr(live)}until ${midnight(live.end - 1) === midnight(now) ? "" : day(live.end) + " "}${clock(live.end)}, in ${nameOf(live)}`
                            : "Widget only, no pop-up"}
                    </p>
                </section>
                <section>
                    <h2>Next</h2>
                    <strong>{next ? codeOf(next) : "None"}</strong>
                    <p>
                        {next ? (
                            <>
                                {birr(next)}
                                {day(next.start)} at {clock(next.start)},{" "}
                                <span lang="am">{ethiopianClock(next.start)}</span>
                            </>
                        ) : doc.enabled ? (
                            "Add a code to fill the schedule"
                        ) : (
                            "Turn promos on to continue"
                        )}
                    </p>
                </section>
                <section>
                    <h2>Time now, GMT+3</h2>
                    <strong>{clock(now)}</strong>
                    <p>
                        {day(now)}
                        <br />
                        <span lang="am">
                            {ethiopianDay(now)}፣ {ethiopianClock(now)}
                        </span>
                    </p>
                </section>
            </div>
            <div className="k-lead">
                <h2>Schedule</h2>
                {edit && (
                    <Button kind="go" icon={Plus} onClick={() => open({})}>
                        Add codes
                    </Button>
                )}
            </div>
            <Problem>{error}</Problem>
            {!shown.length && (
                <Empty icon={Ticket} title="No codes yet">
                    {edit ? "Press Add codes to plan your first one." : "Nothing is planned."}
                </Empty>
            )}
            <div className="k-promo-list">
                {shown.map((row) => {
                    const over = row.end <= now;
                    const state = over
                        ? "Ended"
                        : !row.enabled
                          ? "Off"
                          : row.start <= now
                            ? doc.enabled
                                ? "Live now"
                                : "Paused"
                            : row === next
                              ? "Next"
                              : "Scheduled";
                    const date = midnight(row.start);
                    const heading = date !== last;
                    const gap = before && row.start > before && row.start > now ? before : 0;
                    last = date;
                    before = row.end;
                    const design = doc.designs.find((one: Data) => one.id === row.design);
                    const rule =
                        row.own_rule || doc.rules.find((one: Data) => one.id === row.rule)?.text;
                    return (
                        <div key={row.id}>
                            {gap > 0 && doc.enabled && (
                                <p className="k-promo-gap">
                                    No code from {day(gap)} {clock(gap)} to {day(row.start)}{" "}
                                    {clock(row.start)}. The widget counts down.
                                </p>
                            )}
                            {heading && (
                                <h3>
                                    {date === midnight(now) && "Today, "}
                                    {day(date)} · <span lang="am">{ethiopianDay(date)}</span>
                                </h3>
                            )}
                            <article
                                className={over || !row.enabled ? "off" : undefined}
                                data-code={row.code}
                            >
                                {design ? <Art look={lookOf(design, images)} /> : <i />}
                                <div>
                                    <p>
                                        <strong>{codeOf(row)}</strong>
                                        {row.amount && <b lang="am">{money(row.amount)} ብር</b>}
                                        <Pill
                                            tone={
                                                state === "Live now"
                                                    ? "live"
                                                    : state === "Next"
                                                      ? "wait"
                                                      : ""
                                            }
                                        >
                                            {state}
                                        </Pill>
                                    </p>
                                    <small>
                                        {range(row.start, row.end)} GMT+3 · {nameOf(row)}
                                    </small>
                                    <small lang="am">{ethiopianRange(row.start, row.end)}</small>
                                    {rule && <small lang="am">{rule}</small>}
                                </div>
                                {edit && (
                                    <div className="k-form k-promo-acts">
                                        {!over && (
                                            <>
                                                <Toggle
                                                    aria-label={"Show " + row.code}
                                                    checked={row.enabled}
                                                    disabled={busy}
                                                    onChange={() => void flip(row)}
                                                >
                                                    {""}
                                                </Toggle>
                                                <IconButton
                                                    icon={Pencil}
                                                    label={"Edit " + row.code}
                                                    onClick={() => open({ row })}
                                                />
                                            </>
                                        )}
                                        <IconButton
                                            icon={Trash2}
                                            label={"Delete " + row.code}
                                            disabled={busy}
                                            onClick={() => void remove(row)}
                                        />
                                    </div>
                                )}
                            </article>
                        </div>
                    );
                })}
            </div>
            {ended > 0 && (
                <Button kind="ghost" onClick={() => setOld(!old)}>
                    {old ? "Hide ended codes" : `Show ended codes of the last 7 days (${ended})`}
                </Button>
            )}
            {dialog && (
                <CodeDialog
                    row={dialog.row}
                    doc={doc}
                    codes={codes}
                    images={images}
                    close={() => open(null)}
                    saved={(answer, text) => {
                        open(null);
                        took(answer, text);
                    }}
                />
            )}
        </>
    );
}

/* ---------- Rules ---------- */

/** How many codes that have not ended use this rule or design. */
const uses = (codes: Data[], field: "rule" | "design", key: string) =>
    codes.filter((row) => row[field] === key && Date.parse(row.ends_at) > ServerTime.now()).length;
const usedBy = (count: number) =>
    count ? `Used by ${count} code${count > 1 ? "s" : ""}` : "Not used now";

function Rules({ promo }: { promo: Promo }) {
    const { doc, set, codes, images } = promo;
    const { say } = useStudio();
    const [at, look] = useState("");
    const chosen = doc.rules.find((rule: Data) => rule.id === at) || doc.rules[0];
    const change = (rules: Data[]) => set((old) => ({ ...old, rules }));
    return (
        <div className="k-promo-edit">
            <div className="k-form">
                <p>
                    Save the rules you use often, then pick one when you add a code. Changing a rule
                    here changes it for every code that uses it.
                </p>
                <p className="k-note">
                    Players only read the rule here. Set the same rule on the promo code in your
                    betting website too, because the website decides who gets the money.
                </p>
                {doc.rules.map((rule: Data, i: number) => (
                    <Card key={rule.id}>
                        <label>
                            Rule {i + 1}
                            <textarea
                                lang="am"
                                rows={2}
                                maxLength={90}
                                value={rule.text}
                                onFocus={() => look(rule.id)}
                                onChange={(event) =>
                                    change(
                                        doc.rules.map((one: Data) =>
                                            one.id === rule.id
                                                ? { ...one, text: event.target.value }
                                                : one,
                                        ),
                                    )
                                }
                            />
                        </label>
                        <div className="k-lead">
                            <small>{usedBy(uses(codes, "rule", rule.id))}</small>
                            <Button
                                icon={Trash2}
                                kind="ghost"
                                onClick={() =>
                                    uses(codes, "rule", rule.id)
                                        ? say("A code still uses this rule. Change that code first")
                                        : change(doc.rules.filter((one: Data) => one !== rule))
                                }
                            >
                                Remove
                            </Button>
                        </div>
                    </Card>
                ))}
                <Button
                    icon={Plus}
                    onClick={() => {
                        const rule = { id: id(), text: "አዲስ ደንብ" };
                        change([...doc.rules, rule]);
                        look(rule.id);
                    }}
                >
                    Add a rule
                </Button>
            </div>
            <DesignPreview
                look={lookOf(doc.designs[0], images)}
                doc={doc}
                rule={chosen?.text || ""}
            />
        </div>
    );
}

/* ---------- Designs ---------- */

function Designs({ promo }: { promo: Promo }) {
    const { doc, set, codes, images, edit } = promo;
    const { say } = useStudio();
    const [opened, open] = useState("");
    const design = doc.designs.find((one: Data) => one.id === opened);
    // An open design keeps unfinished changes, so it is not an address of its own.
    if (design) return <DesignEditor promo={promo} design={design} back={() => open("")} />;
    /** A copy can be changed without touching the design it comes from. */
    const duplicate = (one: Data) => {
        const name = (one.name + " copy").slice(0, 30);
        const made = { ...structuredClone(one), id: id(), about: "Your own copy.", name };
        set((old) => ({ ...old, designs: [...old.designs, made] }));
        open(made.id);
    };
    const own = (one: Data) => one.id !== one.from;
    const remove = (one: Data) => {
        const used =
            uses(codes, "design", one.id) ||
            doc.messages.design === one.id ||
            doc.holidays.some((holiday: Data) => holiday.design === one.id);
        if (used) return say("A code or a message still uses this design. Change that first");
        set((old) => ({
            ...old,
            designs: old.designs.filter((item: Data) => item.id !== one.id),
        }));
    };
    return (
        <>
            <p>
                You choose a design when you add a code. Editing a design changes its pop-up and its
                widget at once. Duplicate one to make more of your own.
            </p>
            <div className="k-cards-grid">
                {doc.designs.map((one: Data) => {
                    const look = lookOf(one, images);
                    const view = example("live", look, doc) as Extract<View, { kind: "live" }>;
                    return (
                        <article className="k-item" key={one.id}>
                            <div className="k-promo-pair">
                                <PopupPreview view={view} state={show(doc)} />
                                <WidgetPreview view={view} state={show(doc)} />
                            </div>
                            <div className="k-item-text">
                                <h2>{one.name}</h2>
                                <small>{one.about}</small>
                            </div>
                            <div className="k-item-actions">
                                <Button
                                    kind="primary"
                                    icon={Pencil}
                                    aria-label={(edit ? "Edit " : "Look at ") + one.name}
                                    onClick={() => open(one.id)}
                                >
                                    Edit
                                </Button>
                                <Button
                                    icon={Copy}
                                    aria-label={"Duplicate " + one.name}
                                    onClick={() => duplicate(one)}
                                >
                                    Duplicate
                                </Button>
                                {own(one) && (
                                    <IconButton
                                        icon={Trash2}
                                        label={"Delete " + one.name}
                                        onClick={() => remove(one)}
                                    />
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>
        </>
    );
}

const shapeNames: Record<string, string> = {
    ticket: "Ticket with notches",
    genna: "Tibeb border",
    adey: "Petal edge",
    match: "Slanted, scoreboard",
    clock: "Round edge",
    timket: "Gold fringe",
    fasika: "Arched window",
    meskel: "Flame edge",
    coffee: "Round window",
    cash: "Banknote",
};
const colorNames: [string, string][] = [
    ["background", "Background"],
    ["title", "Title"],
    ["text", "Text"],
    ["code_box", "Code box"],
    ["code", "Code"],
    ["button", "Button"],
    ["button_text", "Button text"],
];
const luminance = (hex: string) =>
    [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
};
const pairs: [string, string, string][] = [
    ["title", "background", "title"],
    ["text", "background", "text"],
    ["code", "code_box", "code"],
    ["button_text", "button", "button text"],
];

function DesignEditor({ promo, design, back }: { promo: Promo; design: Data; back: () => void }) {
    const { doc, set, images } = promo;
    const { base } = useStudio();
    const files = useChoices(base + "media?picker=1", "files");
    const [fresh, addFresh] = useState<Data[]>([]);
    const known = [...images, ...files.items, ...fresh];
    const change = (next: Data) =>
        set((old) => ({
            ...old,
            designs: old.designs.map((one: Data) =>
                one.id === design.id ? { ...one, ...next } : one,
            ),
        }));
    const text = (key: string, label: string, max: number, note?: string, lang = "am") => (
        <label>
            {label}
            <input
                lang={lang}
                maxLength={max}
                value={design[key]}
                onChange={(event) => change({ [key]: event.target.value })}
            />
            {note && <small>{note}</small>}
        </label>
    );
    const low = pairs
        .filter(([a, b]) => contrast(design.colors[a], design.colors[b]) < 4.5)
        .map(([, , name]) => name);
    const start = defaults.designs.find((one) => one.id === design.from);
    return (
        <>
            <div className="k-lead">
                <button type="button" className="k-link" onClick={back}>
                    <ArrowLeft size={14} /> Back to designs
                </button>
                <Button
                    onClick={() =>
                        start &&
                        change({
                            ...structuredClone(start),
                            id: design.id,
                            name: design.name,
                            about: design.about,
                        })
                    }
                >
                    Reset to the ready design
                </Button>
            </div>
            <div className="k-promo-edit">
                <div className="k-form">
                    {text("name", "Name, only you see it", 30, undefined, "en")}
                    {text("title", "Title", 30)}
                    {text("line", "Line below", 60)}
                    {text(
                        "button",
                        "Button",
                        40,
                        "{amount} turns into the money of each code, like 100.",
                    )}
                    <div>
                        <span className="k-label">Picture</span>
                        <div className="k-arts">
                            {shapes.map((art) => (
                                <button
                                    key={art}
                                    type="button"
                                    className="k-art-choice"
                                    aria-label={art + " picture"}
                                    aria-pressed={!design.image && design.art === art}
                                    onClick={() => change({ art, image: null })}
                                >
                                    <Art look={{ art, image: null }} />
                                </button>
                            ))}
                        </div>
                    </div>
                    <MediaField
                        ctx={{ base, files, media: known }}
                        title="Your own picture"
                        value={design.image || undefined}
                        onChange={(file) => {
                            if (file) addFresh((old) => [...old, file]);
                            change({ image: file?.id || null });
                        }}
                    />
                    <label>
                        Shape of the widget
                        <select
                            value={design.shape}
                            onChange={(event) => change({ shape: event.target.value })}
                        >
                            {shapes.map((shape) => (
                                <option key={shape} value={shape}>
                                    {shapeNames[shape]}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div>
                        <span className="k-label">Colors</span>
                        <div className="k-colors">
                            {colorNames.map(([key, name]) => (
                                <label key={key}>
                                    {name}
                                    <input
                                        type="color"
                                        aria-label={name + " color"}
                                        value={design.colors[key]}
                                        onChange={(event) =>
                                            change({
                                                colors: {
                                                    ...design.colors,
                                                    [key]: event.target.value.toLowerCase(),
                                                },
                                            })
                                        }
                                    />
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
                <DesignPreview look={lookOf(design, known)} doc={doc}>
                    {low.length > 0 && (
                        <p className="k-note">
                            Hard to read: {low.join(", ")}. Pick a lighter or darker color.
                        </p>
                    )}
                </DesignPreview>
            </div>
        </>
    );
}

/* ---------- Waiting messages ---------- */

function DesignSelect({
    doc,
    value,
    set,
}: {
    doc: Data;
    value: string;
    set: (value: string) => void;
}) {
    return (
        <label>
            Design
            <select value={value} onChange={(event) => set(event.target.value)}>
                {doc.designs.map((design: Data) => (
                    <option key={design.id} value={design.id}>
                        {design.name}
                    </option>
                ))}
            </select>
        </label>
    );
}

function Messages({ promo }: { promo: Promo }) {
    const { doc, set, images } = promo;
    const { messages, holidays } = doc;
    const [opened, open] = useState("");
    const change = (next: Data) =>
        set((old) => ({ ...old, messages: { ...old.messages, ...next } }));
    const setHoliday = (key: string, next: Data) =>
        set((old) => ({
            ...old,
            holidays: old.holidays.map((one: Data) => (one.id === key ? { ...one, ...next } : one)),
        }));
    const look = (key: string) =>
        lookOf(doc.designs.find((one: Data) => one.id === key) || doc.designs[0], images);
    const next = promo.codes.find(
        (row) => row.enabled && Date.parse(row.starts_at) > ServerTime.now(),
    );
    const soon = example("soon", look(next?.design || "match"), doc) as Extract<
        View,
        { kind: "soon" }
    >;
    const today = isoDay(ServerTime.now());
    const wish = holidays.find((one: Data) => one.id === opened);
    const field = (one: Data, key: string, label: string, max: number, lang = "am") => (
        <label>
            {label}
            <input
                lang={lang}
                maxLength={max}
                value={one[key]}
                onChange={(event) => setHoliday(one.id, { [key]: event.target.value })}
            />
        </label>
    );
    const input = (key: string, label: string, max: number) => (
        <label>
            {label}
            <input
                lang="am"
                maxLength={max}
                value={messages[key]}
                onChange={(event) => change({ [key]: event.target.value })}
            />
        </label>
    );
    return (
        <div className="k-promo-edit">
            <div className="k-form">
                <Card
                    title="A code is coming"
                    text="The day, time and countdown appear by themselves, in the design of the next code."
                >
                    {input("soon", "Title while a code is coming", 34)}
                </Card>
                <Card title="Nothing is planned">
                    {input("empty", "Title while nothing is planned", 34)}
                    {input("empty_line", "Line below", 60)}
                    <DesignSelect
                        doc={doc}
                        value={messages.design}
                        set={(design) => change({ design })}
                    />
                </Card>
                <Card
                    title="Holiday wishes"
                    text="On these days the widget wishes players a happy holiday when no code is live."
                >
                    {holidays.map((one: Data) => (
                        <details
                            key={one.id}
                            open={one.id === opened}
                            onToggle={(event) => event.currentTarget.open && open(one.id)}
                        >
                            <summary>
                                {one.name}{" "}
                                <small>
                                    {one.to < today
                                        ? "Passed. Choose the date of the next year."
                                        : `${day(fromIsoDay(one.from))} ${one.from.slice(0, 4)}`}
                                </small>
                            </summary>
                            {field(one, "name", "Holiday, only you see it", 30, "en")}
                            {field(one, "title", "Wish", 30)}
                            {field(one, "line", "Line below", 60)}
                            <div className="k-promo-when">
                                <label>
                                    First day
                                    <input
                                        type="date"
                                        value={one.from}
                                        onChange={(event) => {
                                            const from = event.target.value;
                                            if (from)
                                                setHoliday(one.id, {
                                                    from,
                                                    to: one.to < from ? from : one.to,
                                                });
                                        }}
                                    />
                                </label>
                                <label>
                                    Last day
                                    <input
                                        type="date"
                                        value={one.to}
                                        onChange={(event) => {
                                            const to = event.target.value;
                                            if (to)
                                                setHoliday(one.id, {
                                                    to,
                                                    from: one.from > to ? to : one.from,
                                                });
                                        }}
                                    />
                                </label>
                            </div>
                            <DesignSelect
                                doc={doc}
                                value={one.design}
                                set={(design) => setHoliday(one.id, { design })}
                            />
                            <Button
                                icon={Trash2}
                                kind="ghost"
                                onClick={() =>
                                    set((old) => ({
                                        ...old,
                                        holidays: old.holidays.filter(
                                            (item: Data) => item.id !== one.id,
                                        ),
                                    }))
                                }
                            >
                                Remove holiday
                            </Button>
                        </details>
                    ))}
                    <Button
                        icon={Plus}
                        onClick={() => {
                            const date = isoDay(ServerTime.now() + DAY);
                            const made = {
                                id: id(),
                                name: "New holiday",
                                title: "መልካም በዓል!",
                                line: "ለእርስዎና ለቤተሰብዎ መልካም በዓል።",
                                from: date,
                                to: date,
                                design: doc.designs[0].id,
                            };
                            set((old) => ({ ...old, holidays: [...old.holidays, made] }));
                            open(made.id);
                        }}
                    >
                        Add a holiday
                    </Button>
                </Card>
            </div>
            <div className="k-promo-stage">
                <div>
                    <h3>A code is coming</h3>
                    <WidgetPreview
                        view={next ? { ...soon, starts_at: next.starts_at } : soon}
                        state={show(doc)}
                        width={1000}
                    />
                </div>
                <div>
                    <h3>Nothing is planned</h3>
                    <WidgetPreview
                        view={example("empty", look(messages.design), doc)}
                        state={show(doc)}
                        width={1000}
                    />
                </div>
                {(wish ? [wish] : holidays.slice(0, 3)).map((one: Data) => (
                    <div key={one.id}>
                        <h3>{one.name}</h3>
                        <WidgetPreview
                            view={{
                                kind: "holiday",
                                title: one.title,
                                line: one.line,
                                starts_at: null,
                                design: look(one.design),
                            }}
                            state={show(doc)}
                            width={1000}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ---------- Notice ---------- */

/** "@name", "t.me/name" and "https://t.me/name" all mean name. */
export const telegram = (value: string) =>
    value
        .trim()
        .replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, "")
        .replace(/^@/, "")
        .replace(/[/?].*$/, "")
        .slice(0, 32);

function NoticeTab({
    promo,
    on,
    ready,
    flip,
    busy,
}: {
    promo: Promo;
    on: boolean;
    ready: boolean;
    flip: () => void;
    busy: boolean;
}) {
    const { doc, set, images } = promo;
    const { base } = useStudio();
    const files = useChoices(base + "media?picker=1", "files");
    const [fresh, addFresh] = useState<Data[]>([]);
    const known = [...images, ...files.items, ...fresh];
    const { notice } = doc;
    const change = (next: Data) => set((old) => ({ ...old, notice: { ...old.notice, ...next } }));
    const bad = notice.account && !/^[A-Za-z][A-Za-z0-9_]{3,30}[A-Za-z0-9]$/.test(notice.account);
    const view = {
        ...notice,
        kind: "notice",
        image: lookOf(notice, known).image,
    } as Notice;
    const input = (key: string, label: string, max: number) => (
        <label>
            {label}
            <input
                lang="am"
                maxLength={max}
                value={notice[key]}
                onChange={(event) => change({ [key]: event.target.value })}
            />
        </label>
    );
    return (
        <div className="k-promo-edit">
            <div className="k-form">
                <Toggle
                    checked={on}
                    disabled={busy || (!on && !ready)}
                    onChange={flip}
                    note={
                        on
                            ? "Players see it in the pop-up, before a promo. A promo opens after their next tap."
                            : ready
                              ? "Switch it on when the text is right."
                              : "Type the new Telegram account and save first."
                    }
                >
                    The notice is {on ? "on" : "off"}
                </Toggle>
                <label>
                    New Telegram account
                    <input
                        autoCapitalize="none"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="@account"
                        aria-invalid={bad ? true : undefined}
                        value={notice.account && "@" + notice.account}
                        onChange={(event) => change({ account: telegram(event.target.value) })}
                    />
                    <small>
                        {bad
                            ? "A Telegram name has 5 to 32 letters, numbers or _."
                            : "Players are sent to this account, so check it twice."}
                    </small>
                </label>
                {notice.account && !bad && (
                    <a
                        className="k-btn"
                        href={"https://t.me/" + notice.account}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <span>Open it in Telegram to check</span>
                    </a>
                )}
                {input("title", "Title", 60)}
                <label>
                    Text
                    <textarea
                        lang="am"
                        rows={6}
                        maxLength={400}
                        value={notice.text}
                        onChange={(event) => change({ text: event.target.value })}
                    />
                </label>
                {input("footer", "Words above the account", 60)}
                {input("button", "Button", 40)}
                <MediaField
                    ctx={{ base, files, media: known }}
                    title="Your own picture"
                    value={notice.image || undefined}
                    onChange={(file) => {
                        if (file) addFresh((old) => [...old, file]);
                        change({ image: file?.id || null });
                    }}
                />
                <label>
                    The notice opens
                    <select
                        value={notice.popup}
                        onChange={(event) => change({ popup: event.target.value })}
                    >
                        <option value="every_visit">Every time the website opens</option>
                        <option value="once">Once for each player</option>
                    </select>
                </label>
            </div>
            <div className="k-promo-stage">
                <div className="k-promo-one">
                    <h3>Notice pop-up</h3>
                    <NoticePreview notice={view} />
                </div>
            </div>
        </div>
    );
}

/* ---------- Settings ---------- */

function SettingsTab({ promo }: { promo: Promo }) {
    const { doc, set, images } = promo;
    const { settings, redeem } = doc;
    const [result, setResult] = useState<Result>("ok");
    const change = (next: Data) =>
        set((old) => ({ ...old, settings: { ...old.settings, ...next } }));
    const turn = (next: Data) => set((old) => ({ ...old, redeem: { ...old.redeem, ...next } }));
    const answers = (list: Data[]) => turn({ answers: list });
    const text = (key: string, label: string, note?: string) => (
        <label>
            {label}
            <input
                spellCheck={false}
                autoCapitalize="none"
                value={redeem[key]}
                onChange={(event) => turn({ [key]: event.target.value })}
            />
            {note && <small>{note}</small>}
        </label>
    );
    const view = example("live", lookOf(doc.designs[0], images), doc);
    return (
        <div className="k-promo-cards">
            <Card title="When a player presses Redeem">
                <div className="k-form">
                    {[
                        [
                            "site",
                            "Redeem with one tap",
                            "The website's own form opens with the code filled in and sent. It needs the Redeem script from Embed codes. Without it, the code is copied and the page below opens.",
                        ],
                        [
                            "copy",
                            "Copy, then open the redemption page",
                            "The player pastes the code there.",
                        ],
                    ].map(([mode, name, note]) => (
                        <label key={mode}>
                            <input
                                type="radio"
                                name="redeem"
                                checked={redeem.mode === mode}
                                onChange={() => turn({ mode })}
                            />
                            <span>
                                {name}
                                <small>{note}</small>
                            </span>
                        </label>
                    ))}
                    {text(
                        "url",
                        "Redemption page",
                        "It starts with https://. Where a website reads the code from its address, write {code} in that place.",
                    )}
                    <label>
                        The page opens
                        <select
                            value={redeem.open}
                            onChange={(event) => turn({ open: event.target.value })}
                        >
                            <option value="same">In the same tab</option>
                            <option value="new">In a new tab</option>
                        </select>
                    </label>
                    <details>
                        <summary>The website's own form</summary>
                        <p>
                            These names belong to the betting website. Change them only when its
                            provider changes the form.
                        </p>
                        {text("route", "Address of the form on the website")}
                        {text("box", "Code box")}
                        {text("button", "Button that sends the code")}
                        {text("message", "Message of the website")}
                    </details>
                    <details>
                        <summary>The website's answers</summary>
                        <p>
                            Players see a result only when the website says exactly this. Any other
                            answer says: see the result in the website's window.
                        </p>
                        {redeem.answers.map((answer: Data, i: number) => (
                            <div className="k-promo-answer" key={i}>
                                <input
                                    aria-label={"Words of the website " + (i + 1)}
                                    maxLength={200}
                                    value={answer.text}
                                    onChange={(event) =>
                                        answers(
                                            redeem.answers.map((one: Data, at: number) =>
                                                at === i
                                                    ? { ...one, text: event.target.value }
                                                    : one,
                                            ),
                                        )
                                    }
                                />
                                <select
                                    aria-label={"Meaning " + (i + 1)}
                                    value={answer.result}
                                    onChange={(event) =>
                                        answers(
                                            redeem.answers.map((one: Data, at: number) =>
                                                at === i
                                                    ? { ...one, result: event.target.value }
                                                    : one,
                                            ),
                                        )
                                    }
                                >
                                    {resultNames.slice(0, 4).map(([key, name]) => (
                                        <option key={key} value={key}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                                <IconButton
                                    icon={Trash2}
                                    label={"Remove answer " + (i + 1)}
                                    onClick={() =>
                                        answers(
                                            redeem.answers.filter(
                                                (_: Data, at: number) => at !== i,
                                            ),
                                        )
                                    }
                                />
                            </div>
                        ))}
                        <Button
                            icon={Plus}
                            onClick={() => answers([...redeem.answers, { text: "", result: "ok" }])}
                        >
                            Add an answer
                        </Button>
                    </details>
                </div>
            </Card>
            <Card title="Pop-up and countdown">
                <div className="k-form">
                    <label>
                        The pop-up opens
                        <select
                            value={settings.popup}
                            onChange={(event) => change({ popup: event.target.value })}
                        >
                            <option value="new_code">Once for each new code</option>
                            <option value="every_visit">Every time the website opens</option>
                        </select>
                    </label>
                    <Toggle
                        checked={settings.show_amount_before}
                        onChange={(event) => change({ show_amount_before: event.target.checked })}
                        note="While the widget counts down"
                    >
                        Show the money before a code starts
                    </Toggle>
                    <Toggle
                        checked={settings.show_end}
                        onChange={(event) => change({ show_end: event.target.checked })}
                        note="A countdown on both"
                    >
                        Show when the code ends
                    </Toggle>
                    <p>All times are GMT+3, with Ethiopian time beside them.</p>
                </div>
            </Card>
            <Card title="What players see after Redeem" text="Samples of every result.">
                <div className="k-form">
                    <label>
                        Result
                        <select
                            value={result}
                            onChange={(event) => setResult(event.target.value as Result)}
                        >
                            {resultNames.map(([key, name]) => (
                                <option key={key} value={key}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <div className="k-promo-stage">
                    <div className="k-promo-one">
                        <WidgetPreview view={view} state={show(doc, { result })} />
                    </div>
                </div>
            </Card>
        </div>
    );
}

/* ---------- Embed codes ---------- */

function Embed() {
    const { brand, workspace } = useStudio();
    const address = promoAddress(brand!.id);
    const none = workspace.origins && !workspace.origins.length;
    const codes = useMemo(
        () => [
            {
                title: "Widget",
                text: "Paste it into an HTML block, where the widget should stay. It fills the full width and needs no script.",
                value: widgetCode(address),
            },
            {
                title: "Pop-up",
                text: "Paste it inside your website's own pop-up, in place of the old code. Keep that pop-up on always.",
                value: popupEmbed(address),
            },
            {
                title: "Redeem script",
                text: "Paste it where your website runs a script on every page. It fills in the website's own form after a player presses Redeem, and does nothing else.",
                value: redeemEmbed(address),
            },
        ],
        [address],
    );
    return (
        <>
            <p>Paste each one once. After that, codes and designs change by themselves.</p>
            <div className="k-promo-cards">
                {codes.map((code) => (
                    <Card key={code.title} title={code.title} text={code.text}>
                        <CodeBox
                            value={code.value}
                            label={code.title + " code"}
                            copy="Copy code"
                            kind={none ? "" : "primary"}
                        />
                    </Card>
                ))}
                <Card
                    title="Allowed websites"
                    text={
                        none
                            ? "Add your website first. Until then the codes show nothing."
                            : "The codes work on these websites only. Add every address that players use, also the one with www."
                    }
                >
                    <Websites />
                </Card>
                <Card title="When the pop-up opens and closes">
                    <ul className="k-promo-points">
                        <li>
                            <strong>First:</strong> your website's own pop-up is hidden and closed
                            at once, so nobody sees it empty.
                        </li>
                        <li>
                            <strong>Then:</strong> if a code is live, the promo opens after the
                            player's first tap or scroll. The tap still does what the player wanted.
                        </li>
                        <li>
                            <strong>Search engines:</strong> they do not tap or scroll, so they read
                            the normal page. The rule is the same for every visitor.
                        </li>
                        <li>
                            <strong>No code, or no answer:</strong> nothing opens.
                        </li>
                        <li>
                            <strong>Closing:</strong> X, a tap anywhere outside it, or Esc.
                        </li>
                    </ul>
                </Card>
            </div>
        </>
    );
}

/** The widget as players see it now, for the window that adds a section to a page. */
export function PromoSection({ add }: { add: () => void }) {
    const { brand } = useStudio();
    return (
        <>
            <p>
                The widget as players see it now. Its codes, words and colors are edited in Promo
                codes, and every page that has it follows.
            </p>
            <iframe
                className="k-promo-frame"
                title="Promo code widget"
                src={`/embed/promo/${brand!.id}/widget`}
            />
            <Button kind="primary" onClick={add}>
                Use it
            </Button>
        </>
    );
}
