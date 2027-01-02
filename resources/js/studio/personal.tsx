import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, Trash2 } from "lucide-react";
import { api, type Data } from "../model";
import { deck } from "../promo/deck";
import { check, read, type Row } from "../promo/excel";
import sampleFile from "../promo/personal-codes-sample.xlsx?url&no-inline";
import { ownPopup, ownWidget, premium, sample, tints, type Own } from "../promo/premium";
import { backdrops } from "../backdrop";
import { suggestion } from "../promo/moving";
import { clock, day, HOUR, isoDay } from "../promo/time";
import { money, popup, widget, type Result, type View } from "../promo/view";
import { useStudio } from "./context";
import { useAction, useQuery, useSettled } from "./hooks";
import { endings, ownOf, PlayerStage, Screen, statuses } from "./personal-stage";
import { example, lookOf, ServerTime, show, useImages } from "./promo-view";
import { StopAll, Stopped } from "./promo-safety";
import {
    Button,
    Card,
    Empty,
    Head,
    IconButton,
    Loading,
    Pill,
    Problem,
    Search,
    Tabs,
    Toggle,
} from "./ui";

const tabs = [
    ["excel", "Excel upload"],
    ["designs", "Designs"],
    ["player", "What the player sees"],
] as const;
type Tab = (typeof tabs)[number][0];

const moment = (time: number) =>
    `${day(time)} ${isoDay(time).slice(0, 4) === isoDay(ServerTime.now()).slice(0, 4) ? "" : isoDay(time).slice(0, 4) + " "}${clock(time)}`;
const days = (count: number) => `${count} day${count === 1 ? "" : "s"}`;
const excelName = (design: string) => premium.find((one) => one.id === design)?.excel || "";

/** How a code goes away, for the places that promise it. */
export const Known = () => (
    <Card title="How we know that a code is redeemed">
        <ul className="k-promo-points">
            <li>
                <strong>With our button:</strong> the script reads what your site answers.
            </li>
            <li>
                <strong>On your site’s own promo page:</strong> the same script sees the code that
                the player types and the answer, so our button isn’t needed.
            </li>
            <li>
                <strong>On another phone or computer:</strong> Kemer UI saves the code with the
                player ID, so it is gone there too.
            </li>
            <li>
                <strong>What we can’t see:</strong> a redeem in a place without our script, like an
                app, or before the script was added. The player sees that code again, and it goes
                away when its time ends.
            </li>
            <li>
                <strong>Not accepted:</strong> your site says “The promo code does not exist” for a
                used code and a wrong code alike. The pop-up stops for that player, and the widget
                keeps the code until it ends.
            </li>
            <li>
                <strong>Check the list:</strong> a personal code that reads Not accepted was used
                without our script, or it is written differently on your betting site.
            </li>
        </ul>
    </Card>
);

/** A code for one chosen player, beside the promo for everyone. */
export function PersonalPlace() {
    const { path, go, base, can, say } = useStudio();
    const [, at, player] = path.split("/");
    const tab: Tab = tabs.some(([key]) => key === at) ? (at as Tab) : "excel";
    const [find, setFind] = useState("");
    const q = useSettled(find);
    const query = useQuery(base + "promo/personal?q=" + encodeURIComponent(q), 60000);
    const promo = useQuery(base + "promo", 60000);
    const { busy, error, run } = useAction();
    const list = query.data;
    const doc = promo.data?.document;
    const images = useImages(doc ? doc.designs.map((design: Data) => design.image) : []);
    useEffect(() => {
        if (list?.now) ServerTime.ahead = Date.parse(list.now) - Date.now();
    }, [list]);
    if (!list || !promo.data)
        return (
            <>
                <Head title="Personal codes" />
                <Problem>{query.error || promo.error}</Problem>
                {!query.error && !promo.error && <Loading />}
            </>
        );
    const put = (change: Data, text: string) =>
        run(async () => {
            const { enabled, days, words } = { ...list, ...change } as Data;
            query.setData(
                await api(base + "promo/personal", "PUT", { enabled, days, words }, list.etag),
            );
            say(text);
        });
    const on = list.enabled;
    const took = (answer: Data, text?: string) => {
        promo.setData(answer);
        if (text) say(text);
    };
    return (
        <div className="k-promo">
            <Head
                title="Personal codes"
                text="A code for one chosen player, beside the promo for everyone."
            >
                <div className="k-form k-promo-head">
                    {can.publish && <StopAll stopped={promo.data.stopped_at} took={took} />}
                    <Toggle
                        checked={on}
                        disabled={!can.publish || busy}
                        onChange={() =>
                            void put(
                                { enabled: !on },
                                on
                                    ? "Personal codes are off. Everyone sees only the normal promo"
                                    : "Personal codes are on",
                            )
                        }
                    >
                        Personal codes are {on ? "on" : "off"}
                    </Toggle>
                </div>
            </Head>
            <Stopped stopped={promo.data.stopped_at} took={took} edit={can.publish} />
            {!can.publish && (
                <p className="k-note">
                    You can look at this place. Only people who may publish see the players and
                    their codes, and can upload a list.
                </p>
            )}
            <Tabs
                label="Personal codes"
                items={[...tabs]}
                active={tab}
                set={(key) => go("personal/" + key)}
            />
            <Problem>{error || query.error || promo.error}</Problem>
            {tab === "excel" && (
                <Excel
                    list={list}
                    took={query.setData}
                    put={put}
                    busy={busy}
                    find={find}
                    setFind={setFind}
                    see={(id) => go("personal/player/" + id)}
                />
            )}
            {tab === "designs" && (
                <Designs list={list} doc={doc} images={images} put={put} busy={busy} />
            )}
            {tab === "player" && (
                <PlayerStage
                    key={player}
                    list={list}
                    promo={promo.data}
                    images={images}
                    first={player || ""}
                />
            )}
        </div>
    );
}

/* ---------- the Excel list ---------- */

function Excel({
    list,
    took,
    put,
    busy,
    find,
    setFind,
    see,
}: {
    list: Data;
    took: (answer: Data) => void;
    put: (change: Data, text: string) => Promise<boolean>;
    busy: boolean;
    find: string;
    setFind: (value: string) => void;
    see: (player: string) => void;
}) {
    const { base, can, say, ask } = useStudio();
    const action = useAction();
    const input = useRef<HTMLInputElement>(null);
    const result = useRef<HTMLDivElement>(null);
    const [file, setFile] = useState<{ name: string; rows: Row[] } | null>(null);
    const [hot, setHot] = useState(false);
    const [keep, setKeep] = useState(String(list.days));
    useEffect(() => setKeep(String(list.days)), [list.days]);
    const look = (chosen?: File) =>
        chosen &&
        void action.run(async () => {
            setFile(null);
            const rows = check(
                await read(chosen).catch((reason) => {
                    throw reason instanceof Error && reason.name === "Error"
                        ? reason
                        : Error(
                              "This file could not be read. Save it again in Excel as .xlsx and try once more.",
                          );
                }),
                ServerTime.now(),
            );
            setFile({ name: chosen.name.slice(0, 80), rows });
            requestAnimationFrame(() => result.current?.scrollIntoView({ block: "nearest" }));
        });
    const good = file?.rows.filter((row) => !row.mistakes.length) || [];
    const bad = (file?.rows.length || 0) - good.length;
    const iso = (time: number) => (time ? new Date(time).toISOString() : null);
    const save = () =>
        action.run(async () => {
            took(
                await api(base + "promo/personal/codes", "POST", {
                    file: file!.name,
                    rows: good.map(
                        ({ player, code, amount, design, start, end, message, rule }) => ({
                            player,
                            code,
                            amount,
                            design,
                            starts_at: iso(start),
                            ends_at: iso(end),
                            message: message || null,
                            rule: rule || null,
                        }),
                    ),
                }),
            );
            setFile(null);
            setFind("");
            say(good.length + (good.length === 1 ? " code saved" : " codes saved"));
        });
    const one = async (row: Data, method: "DELETE" | "POST") => {
        if (
            method === "DELETE" &&
            !(await ask({
                title: "Remove " + row.code + "?",
                text: `Player ${row.player} no longer sees it. On your betting site the code stays as it is.`,
                action: "Remove code",
                danger: true,
            }))
        )
            return;
        await action.run(async () => {
            took(await api(base + "promo/personal/codes/" + row.id, method));
            say(method === "DELETE" ? row.code + " is removed" : row.code + " shows again");
        });
    };
    const { counts } = list;
    const total = Object.values(counts as Record<string, number>).reduce((a, b) => a + b, 0);
    const wanted = Math.max(1, Math.min(60, Math.round(Number(keep)) || 7));
    return (
        <>
            <div className="k-steps">
                <Card
                    title="1. Download the sample"
                    text="It has the right columns, five sample players and a second sheet that explains each column."
                >
                    <a className="k-btn" href={sampleFile} download="Personal codes sample.xlsx">
                        <Download size={16} />
                        <span>Download sample Excel</span>
                    </a>
                </Card>
                <Card
                    title="2. Fill in your players"
                    text="Player ID, code and amount are needed. Design, start, end, message and rule can stay empty."
                >
                    <p>First make each code on your betting site, for one use only.</p>
                </Card>
                <Card title="3. Upload it">
                    <div
                        className="k-drop"
                        data-hot={hot || undefined}
                        onDragOver={(event) => {
                            event.preventDefault();
                            setHot(true);
                        }}
                        onDragLeave={() => setHot(false)}
                        onDrop={(event) => {
                            event.preventDefault();
                            setHot(false);
                            if (can.publish) look(event.dataTransfer.files[0]);
                        }}
                    >
                        <input
                            ref={input}
                            type="file"
                            hidden
                            aria-label="Excel file"
                            accept=".xlsx"
                            onChange={(event) => {
                                look(event.target.files?.[0]);
                                event.target.value = "";
                            }}
                        />
                        <Button
                            kind="go"
                            icon={FileSpreadsheet}
                            disabled={!can.publish}
                            busy={action.busy && !file}
                            onClick={() => input.current!.click()}
                        >
                            Choose Excel file
                        </Button>
                        <small>Or drop it here. It is checked before anything is saved.</small>
                    </div>
                </Card>
            </div>
            <div ref={result}>
                <Problem>{action.error}</Problem>
                {file && (
                    <Card title="Check before saving" text={file.name}>
                        <p>
                            {bad ? (
                                <>
                                    <strong>
                                        {good.length} of {file.rows.length} rows are ready.
                                    </strong>{" "}
                                    {bad} {bad > 1 ? "have" : "has"} a mistake, marked in red.
                                </>
                            ) : (
                                <strong>All {good.length} rows are ready.</strong>
                            )}{" "}
                            Nothing is saved yet.
                        </p>
                        <table className="k-players">
                            <thead>
                                <tr>
                                    <th>Row</th>
                                    <th>Player ID</th>
                                    <th>Promo code</th>
                                    <th>Amount</th>
                                    <th>Design</th>
                                    <th>Start and end</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...file.rows]
                                    .sort((a, b) => +!!b.mistakes.length - +!!a.mistakes.length)
                                    .slice(0, 60)
                                    .map((row) => (
                                        <tr
                                            key={row.n}
                                            data-bad={row.mistakes.length ? true : undefined}
                                        >
                                            <td data-label="Row">{row.n}</td>
                                            <td data-label="Player ID">
                                                <strong>{row.player || "Empty"}</strong>
                                                {row.mistakes.map((text) => (
                                                    <span className="bad" key={text}>
                                                        {text}
                                                    </span>
                                                ))}
                                                {row.notes.map((text) => (
                                                    <span key={text}>{text}</span>
                                                ))}
                                            </td>
                                            <td data-label="Promo code">
                                                <strong>{row.code}</strong>
                                            </td>
                                            <td data-label="Amount" lang="am">
                                                {row.amount ? money(row.amount) + " ብር" : ""}
                                            </td>
                                            <td data-label="Design">
                                                {row.mistakes.some((text) =>
                                                    text.startsWith("Design"),
                                                )
                                                    ? "Unknown"
                                                    : excelName(row.design)}
                                            </td>
                                            <td data-label="Start and end">
                                                {row.start ? moment(row.start) : "At once"},{" "}
                                                {row.end
                                                    ? "until " + moment(row.end)
                                                    : "for " + days(list.days)}
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                        {file.rows.length > 60 && (
                            <p>
                                And {file.rows.length - 60} more rows
                                {bad > 60 ? "." : " without a problem to show here."}
                            </p>
                        )}
                        <div className="k-inline">
                            <Button
                                kind="go"
                                disabled={!good.length}
                                busy={action.busy}
                                onClick={() => void save()}
                            >
                                {bad
                                    ? `Save the ${good.length} good rows`
                                    : `Save ${good.length} codes`}
                            </Button>
                            <Button onClick={() => input.current!.click()}>
                                Choose a fixed file
                            </Button>
                            <Button onClick={() => setFile(null)}>Cancel</Button>
                        </div>
                    </Card>
                )}
            </div>
            <div className="k-promo-cards">
                <Card title="If nobody redeems a code">
                    <form
                        className="k-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            setKeep(String(wanted));
                            void put({ days: wanted }, `The next upload lasts ${days(wanted)}`);
                        }}
                    >
                        <label>
                            It disappears after this many days
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={60}
                                disabled={!can.publish}
                                value={keep}
                                onChange={(event) => setKeep(event.target.value)}
                            />
                        </label>
                        {wanted !== list.days && (
                            <Button kind="go" type="submit" busy={busy}>
                                Save {days(wanted)}
                            </Button>
                        )}
                        <p>
                            The days count from the upload, or from Start if you fill it in. An End
                            date in the Excel file is used instead of the days. A change here is for
                            the next upload.
                        </p>
                        <p>
                            Set the same end on the code in your betting site too. Here only the
                            pop-up and the widget disappear.
                        </p>
                    </form>
                </Card>
                <Card title="When you upload a new file">
                    <ul className="k-promo-points">
                        <li>
                            <strong>Old codes:</strong> they stay until they are redeemed or their
                            days end.
                        </li>
                        <li>
                            <strong>Same player again:</strong> the player gets both codes, as
                            slides.
                        </li>
                        <li>
                            <strong>Same code again:</strong> it is updated, not added twice.
                        </li>
                    </ul>
                </Card>
            </div>
            <div className="k-lead k-players-head">
                <h2>Your list</h2>
                {can.publish && <Search value={find} set={setFind} label="Find a player or code" />}
            </div>
            <p>
                {total} codes for {list.players} players: {counts.wait || 0} waiting,{" "}
                {counts.ok || 0} redeemed, {counts.deposit || 0} told to deposit first,{" "}
                {(counts.fail || 0) + (counts.used || 0)} not accepted, {counts.end || 0} ended,{" "}
                {counts.soon || 0} not started. {list.seen} players saw their code, and{" "}
                {list.pressed} pressed Redeem.
                {list.file && ` Last file: ${list.file}, ${moment(Date.parse(list.uploaded_at))}.`}
            </p>
            {can.publish && !list.rows.length && (
                <Empty icon={FileSpreadsheet} title={find ? "Nothing found" : "No players yet"}>
                    {find
                        ? "No player or code matches."
                        : "Upload an Excel file, and the codes show here."}
                </Empty>
            )}
            {list.rows.length > 0 && (
                <table className="k-players">
                    <thead>
                        <tr>
                            <th>Player ID</th>
                            <th>Promo code</th>
                            <th>Amount</th>
                            <th>Design</th>
                            <th>Ends</th>
                            <th>Now</th>
                            <th aria-label="What you can do" />
                        </tr>
                    </thead>
                    <tbody>
                        {list.rows.map((row: Data) => (
                            <tr key={row.id}>
                                <td data-label="Player ID">
                                    <strong>{row.player}</strong>
                                </td>
                                <td data-label="Promo code">
                                    <strong>{row.code}</strong>
                                </td>
                                <td data-label="Amount" lang="am">
                                    {money(row.amount)} ብር
                                </td>
                                <td data-label="Design">{excelName(row.design)}</td>
                                <td data-label="Ends">{moment(Date.parse(row.ends_at))}</td>
                                <td data-label="Now">
                                    <Pill tone={statuses[row.status][1]}>
                                        {statuses[row.status][0]}
                                    </Pill>
                                </td>
                                <td>
                                    <Button kind="ghost" onClick={() => see(row.player)}>
                                        See it as this player
                                    </Button>
                                    {["ok", "fail", "used"].includes(row.status) && (
                                        <IconButton
                                            icon={RotateCcw}
                                            label={"Show " + row.code + " again"}
                                            disabled={action.busy}
                                            onClick={() => void one(row, "POST")}
                                        />
                                    )}
                                    <IconButton
                                        icon={Trash2}
                                        label={"Remove " + row.code}
                                        disabled={action.busy}
                                        onClick={() => void one(row, "DELETE")}
                                    />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {list.found > list.rows.length && (
                <p>
                    Showing {list.rows.length} of {list.found}. Search to find the others.
                </p>
            )}
            <div className="k-promo-cards">
                <Card title="How it stays safe">
                    <ul className="k-promo-points">
                        <li>
                            <strong>One code, one time:</strong> whoever redeems it first gets it.
                            Set one use for each code on your betting site, because the site decides
                            that.
                        </li>
                        <li>
                            <strong>Own bonus only:</strong> the server answers for one player ID
                            and never sends the list.
                        </li>
                        <li>
                            <strong>Guessing:</strong> one phone can’t ask about many IDs.
                            {list.stopped > 0 &&
                                ` Today ${list.stopped} such request${list.stopped > 1 ? "s were" : " was"} stopped.`}
                        </li>
                        <li>
                            <strong>The widget:</strong> it can’t read the player ID by itself. The
                            pop-up code has to be on the same page and tell it.
                        </li>
                    </ul>
                </Card>
                <Known />
            </div>
        </>
    );
}

/* ---------- the three designs ---------- */

const states = [
    ["wait", "Bonus waiting"],
    ["ok", "Redeemed"],
    ["fail", "Not accepted"],
    ["deposit", "Needs a deposit"],
    ["expired", "Ended"],
    ["two", "Two codes"],
] as const;
type State = (typeof states)[number][0];
const fields = [
    ["chip", "Small line on top", 24, ""],
    ["title", "Title", 30, ""],
    ["line", "Line below", 60, "A Message in the Excel file replaces it for that player."],
    ["button", "Button", 34, "{amount} turns into the player’s money."],
] as const;

function Designs({
    list,
    doc,
    images,
    put,
    busy,
}: {
    list: Data;
    doc: Data;
    images: Data[];
    put: (change: Data, text: string) => Promise<boolean>;
    busy: boolean;
}) {
    const { can } = useStudio();
    const [design, setDesign] = useState("vip");
    const [state, setState] = useState<State>("wait");
    const [words, setWords] = useState<Data>(list.words);
    const [pressed, press] = useState<Result | undefined>();
    const [closed, close] = useState(false);
    const timer = useRef(0);
    useEffect(() => () => clearTimeout(timer.current), []);
    useEffect(() => setWords(list.words), [list.etag]);
    const again = () => {
        clearTimeout(timer.current);
        press(undefined);
        close(false);
    };
    const kind = premium.find((one) => one.id === design)!;
    const row = list.rows.find((one: Data) => one.design === design) || {
        player: "10000001",
        code: "DEMO4821",
        amount: 500,
    };
    // One moment for all drawings, so that they do not jump with every letter.
    const [ends] = useState(() => Math.floor(ServerTime.now() / HOUR) * HOUR + 29 * HOUR);
    const own: Own = ownOf(
        { ...row, id: "own", design, ends_at: new Date(ends).toISOString() },
        words,
    );
    const live = example("live", lookOf(doc.designs[0], images), doc) as Extract<
        View,
        { kind: "live" }
    >;
    const result = pressed || (state === "wait" || state === "two" ? undefined : state);
    const looks = {
        ...show(doc),
        copy: false,
        ...(result && { result, deposit: { amount: 500, go: true } }),
    };
    const two = state === "two";
    const slides = (where: "p" | "w") =>
        deck(where, [
            (where === "p" ? ownPopup : ownWidget)(own, looks, two || state === "ok"),
            ...(two
                ? [(where === "p" ? popup : widget)(live, { ...looks, result: undefined })]
                : []),
        ]);
    const act = (name: string, slide: number) => {
        if (name === "close") return close(true);
        if (name !== "redeem" || slide) return;
        press("load");
        timer.current = window.setTimeout(() => press("ok"), 1300);
    };
    const box = (land: boolean) =>
        `<div class="gpop${land ? " land" : ""}"><button type="button" class="x" data-act="close" aria-label="Close pop-up">×</button><div class="pane${land ? " land" : ""}">${slides("p")}</div></div>`;
    const edit = (key: string, value: string) =>
        setWords((old) => ({ ...old, [design]: { ...old[design], [key]: value } }));
    const plain = () =>
        setWords((old) => {
            const { chip, title, line, button } = old[design];
            return { ...old, [design]: { chip, title, line, button } };
        });
    const dirty = JSON.stringify(words) !== JSON.stringify(list.words);
    const [first, second] = endings[state];
    return (
        <>
            <div className="k-premium" role="group" aria-label="Personal design">
                {premium.map((one) => (
                    <button
                        key={one.id}
                        type="button"
                        aria-pressed={one.id === design}
                        onClick={() => {
                            setDesign(one.id);
                            again();
                        }}
                    >
                        <span
                            aria-hidden="true"
                            dangerouslySetInnerHTML={{ __html: sample(one.id) }}
                        />
                        <strong>{one.name}</strong>
                        <small>{one.about}</small>
                    </button>
                ))}
            </div>
            <Tabs
                label="State"
                items={[...states]}
                active={state}
                set={(next) => {
                    setState(next);
                    again();
                }}
            />
            <div className="k-promo-stage k-premium-stage">
                <div>
                    <h3>Pop-up on a phone</h3>
                    {closed ? (
                        <div className="k-gone">
                            <strong>Closed</strong>
                            <p>
                                Players close it with X, a tap outside it, or Esc. It opens again at
                                the next visit.
                            </p>
                            <Button kind="go" onClick={() => close(false)}>
                                Show it again
                            </Button>
                        </div>
                    ) : (
                        <Screen html={box(false)} width={400} label="Pop-up on a phone" act={act} />
                    )}
                </div>
                <div>
                    {!closed && (
                        <div>
                            <h3>Pop-up on a computer</h3>
                            <Screen
                                html={box(true)}
                                width={920}
                                label="Pop-up on a computer"
                                act={act}
                            />
                        </div>
                    )}
                    <div>
                        <h3>Widget on a computer</h3>
                        <Screen
                            html={slides("w")}
                            width={1080}
                            label="Widget on a computer"
                            act={act}
                        />
                    </div>
                    <div>
                        <h3>Widget on a phone</h3>
                        <div className="k-phone">
                            <Screen
                                html={slides("w")}
                                width={366}
                                label="Widget on a phone"
                                act={act}
                            />
                        </div>
                    </div>
                    <div>
                        <strong>{first}</strong>
                        <p>{second}</p>
                    </div>
                </div>
            </div>
            <Card title={"Change " + kind.name}>
                <fieldset disabled={!can.publish} className="k-plain-fields k-form">
                    {fields.map(([key, label, max, note]) => (
                        <label key={key}>
                            {label}
                            <input
                                lang="am"
                                maxLength={max}
                                value={words[design][key]}
                                onChange={(event) => edit(key, event.target.value)}
                            />
                            {note && <small>{note}</small>}
                        </label>
                    ))}
                    <label>
                        Moving background
                        <select
                            value={words[design].backdrop || suggestion(design)}
                            onChange={(event) => edit("backdrop", event.target.value)}
                        >
                            {backdrops.map(([key, name]) => (
                                <option key={key} value={key}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div>
                        <span className="k-label">Colors</span>
                        <div className="k-colors">
                            {tints.map(([key, name, , ready]) => (
                                <label key={key}>
                                    {name}
                                    <input
                                        type="color"
                                        aria-label={name + " color"}
                                        value={words[design][key] || ready[design]}
                                        onChange={(event) => edit(key, event.target.value)}
                                    />
                                </label>
                            ))}
                        </div>
                        {(words[design].backdrop || tints.some(([key]) => words[design][key])) && (
                            <Button onClick={plain}>Back to the ready colors and movement</Button>
                        )}
                    </div>
                    {dirty && (
                        <div className="k-inline">
                            <Button
                                kind="go"
                                busy={busy}
                                onClick={() => void put({ words }, "Saved. Players see it now")}
                            >
                                Save the changes
                            </Button>
                            <Button onClick={() => setWords(list.words)}>Undo changes</Button>
                        </div>
                    )}
                </fieldset>
            </Card>
        </>
    );
}
