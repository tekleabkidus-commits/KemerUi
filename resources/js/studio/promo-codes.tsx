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
import { clash, nextFree, nextHour, plan, problemOf, type Slot } from "../promo/schedule";
import type { View } from "../promo/view";
import { useStudio } from "./context";
import { useAction } from "./hooks";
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
}: {
    row?: Data;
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
        const start = row ? Date.parse(row.starts_at) : nextFree(codes, nextHour(ServerTime.now()));
        return {
            code: row?.code || "",
            list: "",
            each: 1,
            amount: row ? String(row.amount || "") : "100",
            rule: row ? row.rule || (row.own_rule ? "own" : "") : doc.rules[0]?.id || "",
            own: row?.own_rule || "",
            design: row?.design || doc.designs[0].id,
            start,
            end: row ? Date.parse(row.ends_at) : start + HOUR,
        };
    });
    const [blocked, block] = useState<Slot | null>(null);
    const change = (next: Partial<typeof form>) => {
        set((old) => ({ ...old, ...next }));
        setError("");
        block(null);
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
    const save = () =>
        run(async () => {
            const wrong = problemOf(slots, ServerTime.now());
            if (wrong) throw Error(wrong);
            const other = clash(slots, codes, row?.id);
            if (other) {
                block(other);
                throw Error(
                    `${other.code} already shows ${day(other.start)}, ${range(other.start, other.end)}. Two codes can't show at the same time.`,
                );
            }
            const look = {
                amount,
                design: form.design,
                rule: form.rule === "own" ? null : form.rule || null,
                own_rule: form.rule === "own" ? form.own.trim() || null : null,
            };
            const times = slots.map((slot) => ({
                code: slot.code,
                starts_at: new Date(slot.start).toISOString(),
                ends_at: new Date(slot.end).toISOString(),
            }));
            const answer = row
                ? await api(
                      base + "promo/codes/" + row.id,
                      "PUT",
                      { ...look, ...times[0] },
                      row.etag,
                  )
                : await api(base + "promo/codes", "POST", { ...look, codes: times });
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
    return (
        <Dialog
            title={row ? "Edit code" : "Add codes"}
            size="full"
            close={close}
            foot={
                <>
                    <Button onClick={close}>Cancel</Button>
                    <Button kind="go" busy={busy} type="submit" form="k-promo-code">
                        {row ? "Save changes" : many === "many" ? "Add all" : "Add code"}
                    </Button>
                </>
            }
        >
            <div className="k-promo-edit">
                <form
                    id="k-promo-code"
                    className="k-form"
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        void save();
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
                        <div className="k-arts">
                            {doc.designs.map((item: Data) => (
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
                            </p>
                        ) : (
                            <p>The end has to be after the start.</p>
                        )}
                    </div>
                    <Problem>{error}</Problem>
                    {error && blocked && (
                        <Button
                            onClick={() => {
                                const size = Math.max(STEP, form.end - form.start);
                                const start = nextFree(
                                    codes.filter((item) => item.id !== row?.id),
                                    blocked.end,
                                    many === "many" ? slots.length * form.each * HOUR : size,
                                );
                                change({ start, end: start + size });
                            }}
                        >
                            Use the next free time instead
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
