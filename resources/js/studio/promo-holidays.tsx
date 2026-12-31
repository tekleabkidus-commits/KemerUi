import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, type Data } from "../model";
import { dated } from "../promo/art";
import { DAY, day, fromIsoDay, isoDay, midnight } from "../promo/time";
import { useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import type { Promo } from "./promo";
import { DesignOptions } from "./promo-designs";
import {
    Art,
    lookOf,
    MessagePreview,
    ServerTime,
    show,
    useImages,
    WidgetPreview,
} from "./promo-view";
import { Button, Card, Problem, Toggle } from "./ui";

/** Whole days from today until this day. */
const until = (date: string) => Math.round((fromIsoDay(date) - midnight(ServerTime.now())) / DAY);
const inDays = (count: number) =>
    count <= 0 ? "today" : count === 1 ? "tomorrow" : `in ${count} days`;
const wordOf = (count: number) =>
    count <= 0 ? "Today" : count === 1 ? "Tomorrow" : `${count} days`;

/**
 * Holidays that are near and have no code and no banner yet, on top of the
 * Studio. A press fills in the editor. Players see nothing of it until
 * somebody saves.
 */
export function HolidayWarnings() {
    const { base, can, go, say } = useStudio();
    const query = useQuery(can.publish ? base + "promo/holidays" : null, 300000);
    const { busy, error, run } = useAction();
    // A code or a banner has just been saved.
    useEffect(() => {
        window.addEventListener("studio:promo-saved", query.reload);
        return () => window.removeEventListener("studio:promo-saved", query.reload);
    }, [query.reload]);
    const items: Data[] = query.data?.items || [];
    const images = useImages(items.map((item) => item.look?.image));
    if (!items.length) return null;
    const dismiss = (item: Data) =>
        run(async () => {
            query.setData(await api(base + "promo/holidays/" + item.id, "DELETE"));
            say("No more warnings for " + item.name + " this time");
        });
    return (
        <section className="k-warnings" aria-label="Holiday warnings">
            {items.map((item) => (
                <article key={item.id}>
                    <Art look={lookOf(item.look, images)} />
                    <div>
                        <h2>
                            {item.name} is {inDays(item.days)}
                        </h2>
                        <p>
                            {day(fromIsoDay(item.from))}
                            {item.moon && ", if the moon is seen in time"}.{" "}
                            {item.wish
                                ? "The widget has a wish for it. No promo code or banner is planned yet."
                                : "No promo code or banner is planned for it yet."}
                        </p>
                    </div>
                    <div className="k-inline">
                        <Button kind="go" onClick={() => go("promo/schedule/" + item.id)}>
                            Create promo code
                        </Button>
                        <Button onClick={() => go("promo/notices/" + item.id)}>
                            Create banner
                        </Button>
                        <Button kind="ghost" disabled={busy} onClick={() => void dismiss(item)}>
                            Not this time
                        </Button>
                    </div>
                </article>
            ))}
            <Problem>{error}</Problem>
        </section>
    );
}

/** Every holiday with its next date, its wish, and how early the Studio says that it is near. */
export function Holidays({ promo }: { promo: Promo }) {
    const { doc, set, images, codes, edit } = promo;
    const { go } = useStudio();
    const { settings } = doc;
    const [opened, open] = useState("");
    const holidays: Data[] = [...doc.holidays].sort((a, b) => a.from.localeCompare(b.from));
    const today = isoDay(ServerTime.now());
    const design = (id: string): Data =>
        doc.designs.find((one: Data) => one.id === id) || doc.designs[0];
    const change = (id: string, next: Data) =>
        set((old) => ({
            ...old,
            holidays: old.holidays.map((one: Data) => (one.id === id ? { ...one, ...next } : one)),
        }));
    /** Another design brings its own words, unless somebody has changed them. */
    const dress = (one: Data, id: string) => {
        const [was, next] = [design(one.design), design(id)];
        const same = !was.wish_title || one.title === was.wish_title;
        change(one.id, {
            design: id,
            ...(same && next.wish_title && { title: next.wish_title, line: next.wish_line || "" }),
        });
    };
    const planned = (one: Data) => {
        const [from, to] = [fromIsoDay(one.from), fromIsoDay(one.to) + DAY];
        if (
            codes.some(
                (row) =>
                    row.enabled && Date.parse(row.starts_at) < to && Date.parse(row.ends_at) > from,
            )
        )
            return "Promo code planned";
        if (
            doc.notices.some(
                (item: Data) =>
                    item.enabled &&
                    item.from &&
                    item.from <= one.to &&
                    (item.to || "9999") >= one.from,
            )
        )
            return "Banner planned";
        return one.popup ? "Pop-up planned" : one.wish === false ? "" : "Wish in the widget";
    };
    const field = (one: Data, key: string, label: string, max: number, lang = "am") => (
        <label>
            {label}
            <input
                lang={lang}
                maxLength={max}
                value={one[key]}
                onChange={(event) => change(one.id, { [key]: event.target.value })}
            />
        </label>
    );
    const date = (one: Data, key: "from" | "to", label: string) => (
        <label>
            {label}
            <input
                type="date"
                value={one[key]}
                onChange={(event) => {
                    const value = event.target.value;
                    if (!value) return;
                    const from = key === "from" ? value : one.from > value ? value : one.from;
                    const to = key === "to" ? value : one.to < value ? value : one.to;
                    change(one.id, { from, to });
                }}
            />
        </label>
    );
    const chosen = holidays.find((one) => one.id === opened) || holidays[0];
    const now = ServerTime.now();
    return (
        <div className="k-promo-edit k-holidays">
            <div className="k-form">
                <Card
                    title="Holiday warnings"
                    text="The warning opens on top of Kemer UI. Nothing reaches players until you save it."
                >
                    <label>
                        Warn me
                        <select
                            value={settings.warn_days}
                            onChange={(event) =>
                                set((old) => ({
                                    ...old,
                                    settings: {
                                        ...old.settings,
                                        warn_days: Number(event.target.value),
                                    },
                                }))
                            }
                        >
                            {[...new Set([3, 5, 7, 10, 14, settings.warn_days])]
                                .filter(Boolean)
                                .sort((a, b) => a - b)
                                .map((count) => (
                                    <option key={count} value={count}>
                                        {count} days before
                                    </option>
                                ))}
                            <option value={0}>Never</option>
                        </select>
                    </label>
                </Card>
                <ul className="k-holiday-list">
                    {holidays.map((one) => {
                        const left = until(one.from);
                        const past = one.to < today;
                        return (
                            <li key={one.id}>
                                <Art look={lookOf(design(one.design), images)} />
                                <div>
                                    <strong>{one.name}</strong>
                                    <small>
                                        {day(fromIsoDay(one.from))} {one.from.slice(0, 4)}
                                        {promo.moon.includes(one.key) &&
                                            ", expected, the moon decides"}
                                    </small>
                                    <small>
                                        {past
                                            ? "Passed. Choose the date of the next year."
                                            : [wordOf(left), planned(one)]
                                                  .filter(Boolean)
                                                  .join(". ")}
                                    </small>
                                </div>
                                {edit && !past && (
                                    <div className="k-inline">
                                        <Button
                                            className="k-small"
                                            aria-label={"Promo code for " + one.name}
                                            onClick={() => go("promo/schedule/" + one.id)}
                                        >
                                            Promo code
                                        </Button>
                                        <Button
                                            className="k-small"
                                            aria-label={"Banner for " + one.name}
                                            onClick={() => go("promo/notices/" + one.id)}
                                        >
                                            Banner
                                        </Button>
                                    </div>
                                )}
                                <details
                                    open={one.id === opened}
                                    onToggle={(event) =>
                                        event.currentTarget.open
                                            ? open(one.id)
                                            : opened === one.id && open("")
                                    }
                                >
                                    <summary>Date and wish of {one.name}</summary>
                                    {field(one, "name", "Holiday, only you see it", 30, "en")}
                                    <div className="k-promo-when">
                                        {date(one, "from", "First day")}
                                        {date(one, "to", "Last day")}
                                    </div>
                                    <Toggle
                                        checked={one.wish !== false}
                                        onChange={(event) =>
                                            change(one.id, { wish: event.target.checked })
                                        }
                                        note="On these days, while no code is live."
                                    >
                                        The widget shows this wish
                                    </Toggle>
                                    <Toggle
                                        checked={!!one.popup}
                                        onChange={(event) =>
                                            change(one.id, { popup: event.target.checked })
                                        }
                                        note="Once for each player, in the same design."
                                    >
                                        It also opens as a pop-up
                                    </Toggle>
                                    {field(one, "title", "Wish", 30)}
                                    {one.title.includes("{year}") && (
                                        <small>{"{year}"} turns into the year that begins.</small>
                                    )}
                                    {field(one, "line", "Line below", 60)}
                                    <label>
                                        Design
                                        <select
                                            value={one.design}
                                            onChange={(event) => dress(one, event.target.value)}
                                        >
                                            <DesignOptions designs={doc.designs} />
                                        </select>
                                    </label>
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
                            </li>
                        );
                    })}
                </ul>
                <Button
                    icon={Plus}
                    onClick={() => {
                        const tomorrow = isoDay(ServerTime.now() + DAY);
                        const made = {
                            id: crypto.randomUUID().slice(0, 13),
                            name: "New holiday",
                            title: "መልካም በዓል!",
                            line: "ለእርስዎና ለቤተሰብዎ መልካም በዓል።",
                            from: tomorrow,
                            to: tomorrow,
                            design: doc.designs[0].id,
                            wish: true,
                            popup: false,
                        };
                        set((old) => ({ ...old, holidays: [...old.holidays, made] }));
                        open(made.id);
                    }}
                >
                    Add a holiday or a match
                </Button>
            </div>
            {chosen && (
                <div className="k-promo-stage">
                    <div>
                        <h3>{chosen.name}, widget on a computer</h3>
                        <WidgetPreview
                            view={{
                                kind: "holiday",
                                title: chosen.title,
                                line: chosen.line,
                                starts_at: null,
                                design: lookOf(design(chosen.design), images),
                            }}
                            state={show(doc)}
                            width={1080}
                        />
                    </div>
                    <div className="k-promo-two">
                        <div>
                            <h3>Widget on a phone</h3>
                            <WidgetPreview
                                view={{
                                    kind: "holiday",
                                    title: chosen.title,
                                    line: chosen.line,
                                    starts_at: null,
                                    design: lookOf(design(chosen.design), images),
                                }}
                                state={show(doc)}
                            />
                        </div>
                        <div>
                            <h3>Pop-up{chosen.popup ? "" : ", off"}</h3>
                            <MessagePreview
                                view={{
                                    kind: "message",
                                    title: chosen.title,
                                    line: chosen.line,
                                    design: lookOf(design(chosen.design), images),
                                }}
                            />
                        </div>
                    </div>
                    <p>
                        Players read “{dated(chosen.title, now)}” from{" "}
                        {day(fromIsoDay(chosen.from))} until the end of {day(fromIsoDay(chosen.to))}
                        , in Ethiopian time.
                    </p>
                </div>
            )}
        </div>
    );
}
