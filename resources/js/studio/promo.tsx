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
import calendar from "../../../contracts/holidays.json";
import { popupEmbed, promoAddress, siteEmbed, widgetCode, winnersCode } from "../promo/codes";
import { backdrops } from "../backdrop";
import { arts, dated } from "../promo/art";
import { fixed, fixedNames } from "../promo/fixed";
import { suggestion } from "../promo/moving";
import { money, resultNames, shapes, type Result, type View } from "../promo/view";
import { AddressField } from "./address";
import { useStudio } from "./context";
import { NumberField } from "./number-field";
import { useAction, useQuery } from "./hooks";
import { Known } from "./personal";
import { CodeDialog } from "./promo-codes";
import { chosen, DesignFilter, DesignOptions, everything, groups } from "./promo-designs";
import { FeaturePlaces, Features } from "./promo-features";
import { Holidays } from "./promo-holidays";
import { Results } from "./promo-results";
import { Failing, TestButton, Testers, testing, TestNote } from "./promo-tests";
import { askAll, EndedItself, StopAll, Stopped, Waiting } from "./promo-safety";
import { blank, Notices } from "./promo-notices";
import {
    Art,
    DesignPreview,
    example,
    lookOf,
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
    ["results", "Results"],
    ["rules", "Rules"],
    ["designs", "Designs"],
    ["holidays", "Holidays"],
    ["notices", "Announcements"],
    ["messages", "Waiting messages"],
    ["settings", "Settings"],
    ["embed", "Embed codes"],
] as const;
type Tab = (typeof tabs)[number][0];

/** What every tab works with. A change to `doc` is seen by players after `save`. */
export interface Promo {
    doc: Data;
    /** The settings that players see now. */
    saved: Data;
    set: (change: (doc: Data) => Data) => void;
    codes: Data[];
    images: Data[];
    edit: boolean;
    took: (answer: Data, text?: string) => void;
    /** Holidays whose day the moon decides. */
    moon: string[];
    /** Player IDs that see a test, and the tests of the last day by code or announcement. */
    testers: string[];
    tests: Data;
    /** Since when everything is off the websites. */
    stopped: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const id = () => crypto.randomUUID().slice(0, 13);

/**
 * One code and one design, for the pop-up and the widget together. The place
 * Features edits another part of the same settings, in the same way.
 */
export function PromoPlace({ features }: { features?: boolean }) {
    const { path, go, base, can, say, ask } = useStudio();
    const [, at, wanted] = path.split("/");
    const tab: Tab = tabs.some(([key]) => key === at) ? (at as Tab) : "schedule";
    const query = useQuery(base + "promo", 60000);
    const saved = query.data;
    // Unsaved changes, with the version that they started from.
    const [draft, setDraft] = useState<{ doc: Data; etag: string } | null>(null);
    const doc: Data | null = draft?.doc || saved?.document || null;
    const dirty = !!draft && !same(draft.doc, saved?.document);
    const { busy, error, run, setError } = useAction();
    const images = useImages(
        doc ? [...doc.designs, ...doc.notices].map((one: Data) => one.image) : [],
    );

    // The server says what time it is, once with every answer.
    useEffect(() => {
        if (saved?.now) ServerTime.ahead = Date.parse(saved.now) - Date.now();
    }, [saved]);
    const took = useCallback(
        (answer: Data, text?: string) => {
            query.setData(answer);
            window.dispatchEvent(new Event("studio:promo-saved"));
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
                    text: `Your changes to ${features ? "Features" : "Promo codes"} are not saved yet.`,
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

    // The holiday that somebody wants a code or a banner for. Its design, its
    // dates and its words are filled in, and players see nothing until it is saved.
    const holiday = can.publish && doc?.holidays.find((one: Data) => one.id === wanted);
    const [notice, openNotice] = useState("");
    useEffect(() => {
        if (!holiday || tab !== "notices") return;
        const design = doc!.designs.find((one: Data) => one.id === holiday.design);
        const made = {
            ...blank((holiday.name + " banner").slice(0, 40)),
            picture: design && !design.image ? holiday.design : null,
            image: design?.image || null,
            note: [
                {
                    big: true as const,
                    runs: [{ t: dated(holiday.title, fromIsoDay(holiday.from)) }],
                },
                ...(holiday.line ? [{ runs: [{ t: holiday.line }] }] : []),
            ],
            from: holiday.from,
            to: holiday.to,
            enabled: true,
        };
        setDraft({
            doc: {
                ...doc!,
                notices: [...doc!.notices, made],
                holidays: doc!.holidays.map((one: Data) =>
                    one === holiday ? { ...one, wish: true } : one,
                ),
            },
            etag: draft?.etag || saved!.etag,
        });
        openNotice(made.id);
        say(holiday.name + " is filled in. Change the words or the picture if you like");
        history.replaceState(null, "", location.pathname.replace(/\/[^/]+$/, "") + location.search);
    }, [holiday && tab === "notices" && wanted]);

    if (!doc || !saved)
        return (
            <>
                <Head title={features ? "Features" : "Promo codes"} />
                <Problem>{query.error}</Problem>
                {!query.error && <Loading />}
            </>
        );
    const on = saved.document.enabled;
    const promo: Promo = {
        doc,
        saved: saved.document,
        moon: calendar.moon,
        set: (change) => {
            setError("");
            setDraft((old) => ({
                doc: change(old?.doc || saved.document),
                etag: old?.etag || saved.etag,
            }));
        },
        codes: saved.codes,
        testers: saved.testers,
        tests: saved.tests,
        stopped: saved.stopped_at,
        images,
        edit: can.publish,
        took,
    };
    const unsaved = dirty && (
        <div className="k-promo-save" role="group" aria-label="Unsaved changes">
            <span>Not saved yet</span>
            <Button onClick={() => setDraft(null)}>Undo changes</Button>
            <Button kind="go" busy={busy} onClick={() => void save()}>
                Save
            </Button>
        </div>
    );
    if (features)
        return (
            <div className="k-promo">
                <Head
                    title="Features"
                    text="Your website explained, feature by feature. Each time a player opens the page, another one shows."
                />
                {!can.publish && (
                    <p className="k-note">
                        You can look at the features. Only people who may publish can change them.
                    </p>
                )}
                <Problem>{error || query.error}</Problem>
                <fieldset disabled={!can.publish} className="k-plain-fields">
                    <Features promo={promo} />
                </fieldset>
                <FeaturePlaces />
                {unsaved}
            </div>
        );
    return (
        <div className="k-promo">
            <Head
                title="Promo codes"
                text="Up to two codes at a time, each with its own design, for the pop-up and the widget together."
            >
                <div className="k-form k-promo-head">
                    {can.publish && <StopAll stopped={saved.stopped_at} took={took} />}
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
            <Stopped stopped={saved.stopped_at} took={took} edit={can.publish} />
            {can.publish && (
                <EndedItself
                    codes={saved.codes}
                    busy={busy}
                    again={async (row) => {
                        if (await ask(askAll(row, saved.stopped_at)))
                            await run(async () =>
                                took(await switched(base, row), row.code + " is on"),
                            );
                    }}
                />
            )}
            {can.publish && (
                <Failing
                    codes={saved.codes}
                    busy={busy}
                    stop={(row) =>
                        void run(async () =>
                            took(await switched(base, row), row.code + " is off. Nobody sees it"),
                        )
                    }
                />
            )}
            <Tabs
                label="Promo codes"
                items={[...tabs]}
                active={tab}
                set={(key) => go("promo/" + key)}
            />
            <Problem>{error || query.error}</Problem>
            {tab === "schedule" && (
                <Schedule
                    key={wanted}
                    promo={promo}
                    holiday={holiday || undefined}
                    done={() => wanted && go("promo/schedule", { replace: true })}
                />
            )}
            {tab === "results" && <Results promo={promo} />}
            <fieldset disabled={!can.publish} className="k-plain-fields">
                {tab === "rules" && <Rules promo={promo} />}
                {tab === "designs" && <Designs promo={promo} />}
                {tab === "messages" && <Messages promo={promo} />}
                {tab === "holidays" && <Holidays promo={promo} />}
                {tab === "notices" && (
                    <Notices
                        promo={promo}
                        opened={notice}
                        open={openNotice}
                        busy={busy}
                        flip={(one) =>
                            void flip(
                                (old) => ({
                                    ...old,
                                    notices: old.notices.map((item: Data) =>
                                        item.id === one.id
                                            ? { ...item, enabled: !one.enabled }
                                            : item,
                                    ),
                                }),
                                one.name + (one.enabled ? " is off" : " is on. Players see it now"),
                            )
                        }
                    />
                )}
                {tab === "settings" && <SettingsTab promo={promo} />}
            </fieldset>
            {tab === "embed" && <Embed />}
            {unsaved}
        </div>
    );
}

const change = (base: string, row: Data, next: { enabled: boolean; used_up?: boolean }) =>
    api(
        base + "promo/codes/" + row.id,
        "PUT",
        {
            code: row.code,
            starts_at: row.starts_at,
            ends_at: row.ends_at,
            amount: row.amount,
            places: row.places,
            design: row.design,
            rule: row.rule,
            own_rule: row.own_rule,
            ...next,
        },
        row.etag,
    );
/** The same code, on or off. */
const switched = (base: string, row: Data, used_up = false) =>
    change(base, row, { enabled: !row.enabled, used_up });

const stays: [number, string][] = [
    [24, "For 24 hours"],
    [12, "For 12 hours"],
    [6, "For 6 hours"],
    [3, "For 3 hours"],
    [0, "Not at all"],
];
const Hours = ({ value, set }: { value: number; set: (hours: number) => void }) => (
    <select value={value} onChange={(event) => set(Number(event.target.value))}>
        {stays.map(([hours, name]) => (
            <option key={hours} value={hours}>
                {name}
            </option>
        ))}
    </select>
);

/* ---------- Schedule ---------- */

function Schedule({
    promo,
    holiday,
    done,
}: {
    promo: Promo;
    /** Open the window for a code on these days. */
    holiday?: Data;
    done: () => void;
}) {
    const { doc, codes, images, edit, took } = promo;
    const { base, ask } = useStudio();
    const { busy, error, run } = useAction();
    const [dialog, open] = useState<{ row?: Data; holiday?: Data } | null>(
        holiday ? { holiday } : null,
    );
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
    const live = (promo.stopped ? [] : active)
        .filter((row) => row.start <= now && now < row.end)
        .sort((a, b) => a.end - b.end);
    const next = active.find((row) => row.start > now);
    const wish = doc.holidays.find(
        (day: Data) => day.wish !== false && day.from <= isoDay(now) && isoDay(now) <= day.to,
    );
    const feature =
        !wish &&
        !next &&
        doc.features.enabled &&
        doc.features.list.some((one: Data) => one.enabled);
    const nameOf = (row: Data) =>
        doc.designs.find((design: Data) => design.id === row.design)?.name || "a removed design";
    const codeOf = (row: Data) => row.code || "Hidden until it starts";
    const birr = (row: Data) => (row.amount ? money(row.amount) + " ብር, " : "");
    const shown = rows.filter((row) => row.end > now || old);
    const ended = rows.length - rows.filter((row) => row.end > now).length;

    const flip = async (row: Data) => {
        let all = false;
        if (live.includes(row)) {
            const answer = await ask({
                title: `Hide ${row.code} from the site?`,
                text: (
                    <>
                        Yes: it disappears everywhere at once. For a test or a mistake.
                        <br />
                        No: the pop-up stops, and the widget shows the code as finished
                        {row.places
                            ? `, with ${money(row.places)} players when it worked for at least one`
                            : ""}
                        .
                    </>
                ),
                action: "No, show it as finished",
                other: "Yes, hide it",
            });
            if (!answer) return;
            all = !answer.other;
        } else if (!row.enabled) {
            const answer = await ask(
                askAll(row, promo.stopped, !promo.stopped && testing(promo.tests, row.id)),
            );
            if (!answer) return;
        }
        await run(async () =>
            took(
                await switched(base, row, all),
                row.enabled ? row.code + " is off" : row.code + " is on",
            ),
        );
    };
    const remove = async (row: Data) => {
        const answer = await ask({
            title: "Delete " + row.code + "?",
            text: live.includes(row)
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
                    {live.map((row) => (
                        <div key={row.id}>
                            <strong>{codeOf(row)}</strong>
                            <p>
                                {birr(row)}until{" "}
                                {midnight(row.end - 1) === midnight(now) ? "" : day(row.end) + " "}
                                {clock(row.end)}, in {nameOf(row)}
                            </p>
                        </div>
                    ))}
                    {live.length > 1 && <p>Both show as slides, one beside the other.</p>}
                    {!live.length && (
                        <>
                            <strong>
                                {wish
                                    ? "Holiday wish"
                                    : feature
                                      ? "Features, another one at each visit"
                                      : "Waiting message"}
                            </strong>
                            <p>Widget only, no pop-up</p>
                        </>
                    )}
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
            {edit && <Waiting codes={codes} stopped={promo.stopped} took={took} />}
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
                    const state =
                        testing(promo.tests, row.id) && !row.enabled && !promo.stopped
                            ? "Test"
                            : over
                              ? "Ended"
                              : !row.enabled
                                ? row.finished_at
                                    ? "Finished"
                                    : row.waits
                                      ? "Not shown yet"
                                      : "Off"
                                : row.start <= now
                                  ? doc.enabled && !promo.stopped
                                      ? "Live now"
                                      : "Paused"
                                  : row === next
                                    ? "Next"
                                    : "Scheduled";
                    const date = midnight(row.start);
                    const heading = date !== last;
                    const gap = before && row.start > before && row.start > now ? before : 0;
                    last = date;
                    before = Math.max(before, row.end);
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
                                                    : state === "Next" || state === "Test"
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
                                    {row.refused && !row.enabled && (
                                        <small>
                                            Ended by itself: your website refused it for{" "}
                                            {money(row.refused)} different players in a row. Check
                                            the code there before you turn it on again.
                                        </small>
                                    )}
                                    {edit && !promo.stopped && (
                                        <TestNote
                                            item={row.id}
                                            promo={promo}
                                            code
                                            everybody={row.enabled}
                                        />
                                    )}
                                </div>
                                {edit && (
                                    <div className="k-form k-promo-acts">
                                        {!over && (
                                            <>
                                                <TestButton
                                                    item={row.id}
                                                    name={row.code}
                                                    promo={promo}
                                                    everybody={
                                                        !row.enabled
                                                            ? undefined
                                                            : live.includes(row)
                                                              ? "now"
                                                              : "later"
                                                    }
                                                />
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
                    holiday={dialog.holiday}
                    testers={promo.testers}
                    stopped={promo.stopped}
                    codes={codes}
                    images={images}
                    close={() => {
                        open(null);
                        done();
                    }}
                    saved={(answer, text) => {
                        open(null);
                        took(answer, text);
                        done();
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
    const { say, go } = useStudio();
    const [opened, open] = useState("");
    const [at, show_] = useState(everything);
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
            doc.holidays.some((holiday: Data) => holiday.design === one.id) ||
            doc.notices.some((notice: Data) => notice.picture === one.id);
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
            <div className="k-lead">
                <DesignFilter designs={doc.designs} at={at} set={show_} />
                <Button onClick={() => go("personal/designs")}>Personal designs</Button>
            </div>
            <div className="k-cards-grid">
                {chosen(doc.designs, at).map((one: Data) => {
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
    ucl: "Night stadium",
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
                value={design[key] || ""}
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
                    {text(
                        "wish_title",
                        "Title without a bonus",
                        30,
                        "For a wish or a message in this design.",
                    )}
                    {text("wish_line", "Line without a bonus", 60)}
                    <label>
                        Category
                        <select
                            value={design.group || "other"}
                            onChange={(event) => change({ group: event.target.value })}
                        >
                            {groups.map(([key, name]) => (
                                <option key={key} value={key}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div>
                        <span className="k-label">Picture</span>
                        <div className="k-arts">
                            {arts.map((art) => (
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
                    <label>
                        Moving background
                        <select
                            value={design.backdrop || suggestion(design.art)}
                            onChange={(event) => change({ backdrop: event.target.value })}
                        >
                            {backdrops.map(([key, name]) => (
                                <option key={key} value={key}>
                                    {name}
                                </option>
                            ))}
                        </select>
                        <small>It moves behind the words, in the widget and in the pop-up.</small>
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
                <DesignOptions designs={doc.designs} />
            </select>
        </label>
    );
}

function Messages({ promo }: { promo: Promo }) {
    const { doc, set, images } = promo;
    const { messages } = doc;
    const change = (next: Data) =>
        set((old) => ({ ...old, messages: { ...old.messages, ...next } }));
    const look = (key: string) =>
        lookOf(doc.designs.find((one: Data) => one.id === key) || doc.designs[0], images);
    const next = promo.codes.find(
        (row) => row.enabled && Date.parse(row.starts_at) > ServerTime.now(),
    );
    const soon = example("soon", look(next?.design || "match"), doc) as Extract<
        View,
        { kind: "soon" }
    >;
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
        <>
            <div className="k-promo-edit">
                <div className="k-form">
                    <Card
                        title="A code is coming"
                        text="The day, time and countdown appear by themselves, in the design of the next code."
                    >
                        {input("soon", "Title while a code is coming", 34)}
                    </Card>
                    <Card
                        title="Nothing is planned"
                        text={
                            doc.features.enabled
                                ? "The widget then shows a feature of your website. Players see this message only when that is switched off in Features."
                                : "Players see it until a code, a date or a holiday comes."
                        }
                    >
                        {input("empty", "Title while nothing is planned", 34)}
                        {input("empty_line", "Line below", 60)}
                        <DesignSelect
                            doc={doc}
                            value={messages.design}
                            set={(design) => change({ design })}
                        />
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
                </div>
            </div>
        </>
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
    const say = (key: string, value: string) =>
        set((old) => {
            const { words: _, ...rest } = old;
            const words = Object.fromEntries(
                Object.entries({ ...old.words, [key]: value }).filter(([, line]) => line),
            );
            return Object.keys(words).length ? { ...rest, words } : rest;
        });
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
                    <AddressField
                        title="Redemption page"
                        maxLength={500}
                        value={redeem.url}
                        onChange={(url) => turn({ url })}
                    />
                    <small>
                        Where a website reads the code from its address, write {"{code}"} in that
                        place.
                    </small>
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
                        <Toggle
                            checked={redeem.dialog}
                            onChange={(event) => turn({ dialog: event.target.checked })}
                            note="The website opens a window over its form after a code that works. It needs a player who is signed in."
                        >
                            The website's own window means it worked
                        </Toggle>
                        <p>
                            Otherwise players see a result only when the website says exactly this.
                            Write {"{amount}"} where a sum of money stands. Any other answer says:
                            see the result in the website's window.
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
                                    {resultNames.slice(0, 5).map(([key, name]) => (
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
                            <option value="times">A number of times, then a pause</option>
                            <option value="new_code">Once for each new code</option>
                            <option value="every_visit">Every time the website opens</option>
                            <option value="never">Never, only the widget shows codes</option>
                        </select>
                    </label>
                    {settings.popup === "times" && (
                        <div className="k-promo-when">
                            <NumberField
                                label="Times for each player"
                                value={settings.popup_times}
                                most={20}
                                set={(popup_times) => change({ popup_times })}
                            />
                            <NumberField
                                label="Hours until it opens as often again"
                                value={settings.popup_hours}
                                most={168}
                                set={(popup_hours) => change({ popup_hours })}
                            />
                        </div>
                    )}
                    <p>
                        {settings.popup === "never"
                            ? "An announcement still opens when you turn it on."
                            : "Each player account counts by itself, and every new code starts again. A code that a player has redeemed never opens the pop-up."}
                    </p>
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
            <Card title="When a code is over">
                <div className="k-form">
                    <label>
                        The widget still shows a finished code
                        <Hours
                            value={settings.finished_hours}
                            set={(finished_hours) => change({ finished_hours })}
                        />
                    </label>
                    <label>
                        A player still sees a code that they redeemed
                        <Hours
                            value={settings.redeemed_hours}
                            set={(redeemed_hours) => change({ redeemed_hours })}
                        />
                    </label>
                    <NumberField
                        label="A new code is for this many players"
                        value={settings.places}
                        most={9999999}
                        set={(places) => change({ places })}
                    />
                    <p>
                        You can change it for each code. The widget says it only when the code is
                        used up.
                    </p>
                    <NumberField
                        label="End a code after this many different players are refused in a row"
                        value={settings.finish_after}
                        least={0}
                        most={100000}
                        set={(finish_after) => change({ finish_after })}
                    />
                    <p>
                        0 never ends one. It counts presses on your own button, for codes for
                        everyone. One player who gets the bonus starts the count again.
                    </p>
                </div>
            </Card>
            <Card
                title="Small lines on every card"
                text="They stand around the words of each design. Leave a field empty to keep the standard line."
            >
                <div className="k-form">
                    {fixedNames.map(([name, lines]) => (
                        <fieldset className="k-words" key={name}>
                            <legend>{name}</legend>
                            {lines.map(([key, label]) => (
                                <label key={key}>
                                    {label}
                                    <input
                                        lang="am"
                                        maxLength={80}
                                        placeholder={fixed[key]}
                                        value={doc.words?.[key] || ""}
                                        onChange={(event) => say(key, event.target.value)}
                                    />
                                </label>
                            ))}
                        </fieldset>
                    ))}
                </div>
            </Card>
            {promo.edit && <Testers key={promo.testers.join()} promo={promo} />}
            <Known />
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
                        <WidgetPreview
                            view={view}
                            state={show(doc, { result, deposit: { amount: 500, go: true } })}
                        />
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
                title: "Winners",
                text: "Paste it into an HTML block, where the daily and monthly winners of your Fast Games should stay. It needs the Website script below, which reads the list. While there is no list, it takes no room.",
                value: winnersCode(address),
            },
            {
                title: "Website script",
                text: "Paste it where your website runs a script on every page, in place of the old Redeem script. It opens the pop-up when something is live, and does nothing when nothing is. It also makes Redeem work, removes a code that a player has redeemed, tells the frames the ID of the player who is signed in, for Personal codes, and reads the list of your winners for the Winners widget. Then switch off the pop-up of your website builder that held the old pop-up code.",
                value: siteEmbed(address),
            },
            {
                title: "Pop-up",
                text: "You need this one only when your website can't run a script on every page. Paste it inside your website's own pop-up, and keep that pop-up on always. It closes that pop-up at every visit, and opens the promo when something is live.",
                value: popupEmbed(address),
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
                            <strong>Then:</strong> if there is something to show, the pop-up opens
                            after the player's first tap or scroll. The tap still does what the
                            player wanted.
                        </li>
                        <li>
                            <strong>More than one thing:</strong> announcements come first, then
                            personal codes, then the codes for everyone. They are slides in one
                            pop-up, and the player moves them.
                        </li>
                        <li>
                            <strong>Search engines:</strong> they do not tap or scroll, so they read
                            the normal page. The rule is the same for every visitor.
                        </li>
                        <li>
                            <strong>Nothing to show, or no answer:</strong> nothing opens.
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

/** An example of the winners, for the window that adds a section to a page. */
export function WinnersSection({ add }: { add: () => void }) {
    const { brand } = useStudio();
    return (
        <>
            <p>
                An example. On your website it shows the daily and the monthly winners of your Fast
                Games. It needs the Website script from Promo codes, Embed codes. While there is no
                list, it takes no room.
            </p>
            <iframe
                className="k-promo-frame k-winners-frame"
                title="Widget of the winners"
                src={`/embed/promo/${brand!.id}/winners#example`}
            />
            <Button kind="primary" onClick={add}>
                Use it
            </Button>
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
