import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { api, type Data } from "../model";
import {
    clock,
    day,
    ethiopianClock,
    ethiopianDay,
    ethiopianRange,
    fromIsoDay,
    HOUR,
    isoDay,
    midnight,
    range,
} from "../promo/time";
import {
    clash,
    nextFree,
    nextHour,
    nextRoom,
    over,
    plan,
    problemOf,
    type Slot,
} from "../promo/schedule";
import type { View } from "../promo/view";
import { useStudio } from "./context";
import { useAction } from "./hooks";
import { chosen, DesignFilter, everything } from "./promo-designs";
import { Art, lookOf, PopupPreview, ServerTime, show, WidgetPreview } from "./promo-view";
import { Button, Dialog, Problem, Tabs } from "./ui";

const STEP = HOUR / 2;
const lengths: [number, string][] = [
    [1, "1 hour"],
    [2, "2 hours"],
    [3, "3 hours"],
    [6, "6 hours"],
    [12, "12 hours"],
    [24, "1 day"],
];

/** A day and a time in GMT+3, with the Ethiopian clock beside every time. */
function When({
    label,
    value,
    set,
}: {
    label: string;
    value: number;
    set: (value: number) => void;
}) {
    const start = midnight(value);
    const times = Array.from({ length: 48 }, (_, i) => i * STEP);
    // A time that was set in another way stays as it is.
    if (!times.includes(value - start)) times.push(value - start);
    return (
        <div className="k-promo-when">
            <label>
                {label}
                <input
                    type="date"
                    value={isoDay(value)}
                    onChange={(event) =>
                        event.target.value && set(fromIsoDay(event.target.value) + value - start)
                    }
                />
            </label>
            <label>
                {label === "Ends" ? "End time, GMT+3" : "Start time, GMT+3"}
                <select
                    value={value - start}
                    onChange={(event) => set(start + Number(event.target.value))}
                >
                    {times.map((time) => (
                        <option key={time} value={time}>
                            {clock(start + time)} · {ethiopianClock(start + time)}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}

/** Add one code or a whole row of them, or change one. */
export function CodeDialog({
    row,
    doc,
    codes,
    images,
    close,
    saved,
    holiday,
    testers,
}: {
    /** The player IDs that see a test. */
    testers: string[];
    row?: Data;
    /** Start from the days and the design of this holiday. */
    holiday?: Data;
    doc: Data;
    codes: Data[];
    images: Data[];
    close: () => void;
    saved: (answer: Data, text: string) => void;
}) {
    const { base } = useStudio();
    const { busy, error, run, setError } = useAction();
    const [many, setMany] = useState<"one" | "many">("one");
    const [form, set] = useState(() => {
        const start = row
            ? Date.parse(row.starts_at)
            : holiday
              ? Math.max(fromIsoDay(holiday.from), nextHour(ServerTime.now()))
              : nextFree(codes, nextHour(ServerTime.now()));
        return {
            code: row?.code || "",
            list: "",
            each: 1,
            amount: row ? String(row.amount || "") : "100",
            places: String(row ? row.places || "" : doc.settings.places),
            rule: row ? row.rule || (row.own_rule ? "own" : "") : doc.rules[0]?.id || "",
            own: row?.own_rule || "",
            design: row?.design || holiday?.design || doc.designs[0].id,
            start,
            end: row
                ? Date.parse(row.ends_at)
                : holiday
                  ? fromIsoDay(holiday.to) + 24 * HOUR
                  : start + HOUR,
        };
    });
    const [blocked, block] = useState<Slot | null>(null);
    /** A new code is for all players or only a test. The person says which before it is saved. */
    const [asked, ask] = useState(false);
    const [at, look] = useState(everything);
    /** The ID of the first test player, when none is saved yet. */
    const [tester, setTester] = useState<string | null>(null);
    const change = (next: Partial<typeof form>) => {
        set((old) => ({ ...old, ...next }));
        setError("");
        block(null);
        ask(false);
    };
    const slots: Slot[] =
        many === "many"
            ? plan(form.list, form.start, form.each)
            : [{ code: form.code.trim(), start: form.start, end: form.end }];
    const amount = Number(form.amount) || null;
    const rule =
        form.rule === "own"
            ? form.own.trim() || null
            : (doc.rules.find((item: Data) => item.id === form.rule)?.text ?? null);
    const design = doc.designs.find((item: Data) => item.id === form.design) || doc.designs[0];
    const length = Math.max(STEP, (slots[0]?.end || 0) - (slots[0]?.start || 0));
    const view: Extract<View, { kind: "live" }> = {
        kind: "live",
        id: "new",
        code: slots[0]?.code || "DEMO500",
        amount,
        rule,
        ends_at: new Date(Math.ceil(ServerTime.now() / 1000) * 1000 + length).toISOString(),
        design: lookOf(design, images),
    };
    /** A test is off for everybody, and shows to the test players at once. */
    const save = (test = false) =>
        run(async () => {
            const wrong = problemOf(slots, ServerTime.now());
            if (wrong) throw Error(wrong);
            const other = clash(slots, codes, row?.id);
            if (other) {
                block(other);
                throw Error(
                    slots.some((slot) => slot.code.toLowerCase() === other.code.toLowerCase())
                        ? `${other.code} already shows ${day(other.start)}, ${range(other.start, other.end)}. A code can't show beside itself.`
                        : `Two codes already show at that time, and that is the most. The first one, ${other.code}, ends ${day(other.end)} at ${clock(other.end)}.`,
                );
            }
            if (test && !testers.length) {
                if (!tester?.trim()) {
                    setTester("");
                    throw Error("Type your own player ID, so that only you see the test.");
                }
                await api(base + "promo/testers", "PUT", { players: [tester.trim()] });
            }
            const look = {
                amount,
                places: Number(form.places) || null,
                design: form.design,
                rule: form.rule === "own" ? null : form.rule || null,
                own_rule: form.rule === "own" ? form.own.trim() || null : null,
            };
            const times = slots.map((slot) => ({
                code: slot.code,
                starts_at: new Date(slot.start).toISOString(),
                ends_at: new Date(slot.end).toISOString(),
            }));
            let answer = row
                ? await api(
                      base + "promo/codes/" + row.id,
                      "PUT",
                      { ...look, ...times[0] },
                      row.etag,
                  )
                : await api(base + "promo/codes", "POST", {
                      ...look,
                      codes: times,
                      ...(test && { enabled: false }),
                  });
            if (test) {
                const made = answer.codes.find(
                    (one: Data) =>
                        one.code === times[0].code &&
                        !one.enabled &&
                        Date.parse(one.starts_at) === slots[0].start,
                );
                answer = await api(base + "promo/tests/" + made.id, "POST");
                return saved(answer, made.code + " is a test now. Only your test players see it");
            }
            const first = slots[0];
            saved(
                answer,
                row
                    ? "Changes saved"
                    : slots.length > 1
                      ? slots.length + " codes added"
                      : first.start <= ServerTime.now()
                        ? first.code + " is showing now"
                        : `${first.code} shows ${day(first.start)} at ${clock(first.start)}`,
            );
        });
    const last = slots.at(-1);
    const room = blocked ? nextRoom(codes, slots, row?.id) : 0;
    const beside = clash(slots, codes, row?.id)
        ? []
        : over(codes, form.start, form.end, row?.id).map((item) => item.code || "another code");
    return (
        <Dialog
            title={row ? "Edit code" : holiday ? "Add a code for " + holiday.name : "Add codes"}
            size="full"
            close={close}
            foot={
                asked ? (
                    <>
                        <p className="k-promo-all" role="alert">
                            <strong>
                                All players will see {many === "many" ? "these codes" : "this code"}
                                .
                            </strong>{" "}
                            Is it active on your betting website?
                        </p>
                        <Button onClick={() => ask(false)}>Back</Button>
                        {many === "one" && (
                            <Button
                                icon={FlaskConical}
                                disabled={busy}
                                onClick={() => void save(true)}
                            >
                                Only test players
                            </Button>
                        )}
                        <Button kind="go" busy={busy} onClick={() => void save()}>
                            Show to all players
                        </Button>
                    </>
                ) : (
                    <>
                        <Button onClick={close}>Cancel</Button>
                        {!row && many === "one" && (
                            <Button
                                icon={FlaskConical}
                                disabled={busy}
                                onClick={() => void save(true)}
                            >
                                Add as a test
                            </Button>
                        )}
                        <Button kind="go" busy={busy} type="submit" form="k-promo-code">
                            {row ? "Save changes" : many === "many" ? "Add all" : "Add code"}
                        </Button>
                    </>
                )
            }
        >
            <div className="k-promo-edit">
                <form
                    id="k-promo-code"
                    className="k-form"
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        // What is wrong shows first, without a question.
                        if (row || problemOf(slots, ServerTime.now()) || clash(slots, codes))
                            void save();
                        else ask(true);
                    }}
                >
                    {!row && (
                        <Tabs
                            label="How many"
                            items={[
                                ["one", "One code"],
                                ["many", "Several in a row"],
                            ]}
                            active={many}
                            set={(value) => {
                                setMany(value);
                                change({});
                            }}
                        />
                    )}
                    {many === "many" ? (
                        <label>
                            Codes, one on each line
                            <textarea
                                rows={6}
                                spellCheck={false}
                                autoCapitalize="characters"
                                placeholder={"DEMO101\nDEMO102\nDEMO103"}
                                value={form.list}
                                onChange={(event) => change({ list: event.target.value })}
                            />
                        </label>
                    ) : (
                        <label>
                            Promo code
                            <input
                                maxLength={24}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                placeholder="DEMO500"
                                autoFocus
                                value={form.code}
                                onChange={(event) => change({ code: event.target.value })}
                            />
                        </label>
                    )}
                    <label>
                        Amount in birr
                        <input
                            inputMode="numeric"
                            maxLength={7}
                            autoComplete="off"
                            value={form.amount}
                            onChange={(event) =>
                                change({ amount: event.target.value.replace(/\D/g, "") })
                            }
                        />
                        <small>Shown big on both. Leave it empty to show no money.</small>
                    </label>
                    <label>
                        For how many players
                        <input
                            inputMode="numeric"
                            maxLength={7}
                            autoComplete="off"
                            value={form.places}
                            onChange={(event) =>
                                change({ places: event.target.value.replace(/\D/g, "") })
                            }
                        />
                        <small>
                            The widget says it when the code is used up. Leave it empty to show no
                            number.
                        </small>
                    </label>
                    <label>
                        Rule for players
                        <select
                            value={form.rule}
                            onChange={(event) => change({ rule: event.target.value })}
                        >
                            <option value="">No rule</option>
                            {doc.rules.map((item: Data) => (
                                <option key={item.id} value={item.id}>
                                    {item.text}
                                </option>
                            ))}
                            <option value="own">Write one for this code only</option>
                        </select>
                    </label>
                    {form.rule === "own" && (
                        <label>
                            Rule for this code only
                            <textarea
                                lang="am"
                                rows={2}
                                maxLength={90}
                                value={form.own}
                                onChange={(event) => change({ own: event.target.value })}
                            />
                        </label>
                    )}
                    <div>
                        <span className="k-label">Design: {design.name}</span>
                        <DesignFilter designs={doc.designs} at={at} set={look} />
                        <div className="k-arts">
                            {chosen(doc.designs, at).map((item: Data) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    className="k-art-choice"
                                    title={item.name}
                                    aria-label={item.name}
                                    aria-pressed={item.id === form.design}
                                    onClick={() => change({ design: item.id })}
                                >
                                    <Art look={lookOf(item, images)} />
                                </button>
                            ))}
                        </div>
                    </div>
                    <When
                        label={many === "many" ? "First one starts" : "Starts"}
                        value={form.start}
                        set={(start) =>
                            change({ start, end: start + Math.max(STEP, form.end - form.start) })
                        }
                    />
                    {many === "many" ? (
                        <label>
                            Each one shows for
                            <select
                                value={form.each}
                                onChange={(event) => change({ each: Number(event.target.value) })}
                            >
                                {lengths.map(([hours, name]) => (
                                    <option key={hours} value={hours}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : (
                        <>
                            <When label="Ends" value={form.end} set={(end) => change({ end })} />
                            <div className="k-inline" role="group" aria-label="Length">
                                {lengths.map(([hours, name]) => (
                                    <Button
                                        key={hours}
                                        className="k-small"
                                        aria-pressed={form.end - form.start === hours * HOUR}
                                        onClick={() => change({ end: form.start + hours * HOUR })}
                                    >
                                        {name}
                                    </Button>
                                ))}
                            </div>
                        </>
                    )}
                    <div className="k-note">
                        {many === "many" ? (
                            slots.length ? (
                                <ul>
                                    {slots.slice(0, 6).map((slot, i) => (
                                        <li key={i}>
                                            <strong>{slot.code}</strong> {day(slot.start)},{" "}
                                            {range(slot.start, slot.end)}
                                        </li>
                                    ))}
                                    {slots.length > 6 && (
                                        <li>
                                            and {slots.length - 6} more, until {day(last!.end)}{" "}
                                            {clock(last!.end)}
                                        </li>
                                    )}
                                </ul>
                            ) : (
                                <p>Paste your codes and each one gets its own time.</p>
                            )
                        ) : form.end > form.start ? (
                            <p>
                                Shows {day(form.start)}, {range(form.start, form.end)}
                                <br />
                                <span lang="am">
                                    {ethiopianDay(form.start)}፣{" "}
                                    {ethiopianRange(form.start, form.end)}
                                </span>
                                {beside.length > 0 && (
                                    <>
                                        <br />
                                        Together with {beside.join(" and ")}, as slides.
                                    </>
                                )}
                            </p>
                        ) : (
                            <p>The end has to be after the start.</p>
                        )}
                    </div>
                    {tester !== null && (
                        <label>
                            Your player ID
                            <input
                                autoComplete="off"
                                spellCheck={false}
                                maxLength={32}
                                value={tester}
                                onChange={(event) => {
                                    setTester(event.target.value);
                                    setError("");
                                }}
                            />
                            <small>
                                As it stands on the betting website when you are logged in. It is
                                saved under Settings, Test players.
                            </small>
                        </label>
                    )}
                    <Problem>{error}</Problem>
                    {error && blocked && (
                        <Button
                            onClick={() => {
                                const size = Math.max(STEP, form.end - form.start);
                                change({ start: room, end: room + size });
                            }}
                        >
                            Start at {day(room)} {clock(room)} instead
                        </Button>
                    )}
                </form>
                <div className="k-promo-stage">
                    <div className="k-promo-two">
                        <div>
                            <h3>Widget</h3>
                            <WidgetPreview view={view} state={show(doc)} />
                        </div>
                        <div>
                            <h3>Pop-up</h3>
                            <PopupPreview view={view} state={show(doc)} />
                        </div>
                    </div>
                </div>
            </div>
        </Dialog>
    );
}
