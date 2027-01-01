import { useState } from "react";
import { BarChart3 } from "lucide-react";
import type { Data } from "../model";
import { day, range } from "../promo/time";
import { money } from "../promo/view";
import { useStudio } from "./context";
import { useQuery } from "./hooks";
import type { Promo } from "./promo";
import { Card, Empty, Loading, Problem, Tabs } from "./ui";

const views = [
    ["codes", "Each code"],
    ["designs", "By design"],
    ["amounts", "By amount"],
] as const;
type By = (typeof views)[number][0];

interface Line {
    id: string;
    name: string;
    note: string;
    seen: number;
    pressed: number;
    won: number;
    deposit: number;
    failed: number;
}
const steps = [
    ["seen", "Saw it"],
    ["pressed", "Pressed Redeem"],
    ["won", "Got the bonus"],
    ["deposit", "Told to deposit"],
    ["failed", "Didn’t work"],
] as const;
const share = (part: number, all: number) =>
    all ? ` (${Math.min(100, Math.round((part / all) * 100))}%)` : "";

/** The same lines together, by what they have in common. */
function together(codes: Data[], key: (one: Data) => string, name: (one: Data) => string): Line[] {
    const lines = new Map<string, Line & { count: number }>();
    for (const one of codes) {
        const line = lines.get(key(one)) || {
            ...{ id: key(one), name: name(one), note: "", count: 0 },
            ...{ seen: 0, pressed: 0, won: 0, deposit: 0, failed: 0 },
        };
        for (const [step] of steps) line[step] += one[step];
        line.note = `${++line.count} code${line.count > 1 ? "s" : ""}`;
        lines.set(line.id, line);
    }
    return [...lines.values()].sort((a, b) => b.won - a.won || b.pressed - a.pressed);
}

/** What became of each code. The server keeps numbers only, and no player. */
export function Results({ promo }: { promo: Promo }) {
    const { base } = useStudio();
    const query = useQuery(base + "promo/results", 60000);
    const [by, setBy] = useState<By>("codes");
    if (!query.data) return query.error ? <Problem>{query.error}</Problem> : <Loading />;
    const codes: Data[] = query.data.codes;
    const personal = query.data.personal;
    const nameOf = (id: string) =>
        promo.doc.designs.find((one: Data) => one.id === id)?.name || "Deleted design";
    const amount = (one: Data) => (one.amount ? money(one.amount) + " birr" : "No amount");
    const lines: Line[] =
        by === "designs"
            ? together(
                  codes,
                  (one) => one.design,
                  (one) => nameOf(one.design),
              )
            : by === "amounts"
              ? together(codes, (one) => String(one.amount || 0), amount)
              : codes.map((one) => {
                    const [from, to] = [Date.parse(one.starts_at), Date.parse(one.ends_at)];
                    return {
                        ...(one as Line),
                        name: one.code,
                        note: `${amount(one)} · ${nameOf(one.design)} · ${day(from)}, ${range(from, to)}`,
                    };
                });
    if (personal.codes > 0 && by === "codes")
        lines.unshift({
            ...personal,
            id: "personal",
            name: "Personal codes",
            note: `${personal.codes} code${personal.codes > 1 ? "s" : ""}, each for one player`,
        });
    return (
        <>
            <div className="k-lead">
                <p>What became of each code that has started, for the last 90 days.</p>
                <Tabs label="Results" items={[...views]} active={by} set={setBy} />
            </div>
            {!lines.length ? (
                <Empty icon={BarChart3} title="No results yet">
                    They show here as soon as a code has started.
                </Empty>
            ) : (
                <table className="k-players k-results">
                    <thead>
                        <tr>
                            <th>
                                {by === "codes" ? "Code" : by === "designs" ? "Design" : "Amount"}
                            </th>
                            {steps.map(([step, name]) => (
                                <th key={step}>{name}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {lines.map((line) => (
                            <tr key={line.id}>
                                <td>
                                    <strong>{line.name}</strong>
                                    <small>{line.note}</small>
                                </td>
                                <td data-label="Saw it">{line.seen.toLocaleString("en")}</td>
                                <td data-label="Pressed Redeem">
                                    {line.pressed.toLocaleString("en") +
                                        share(line.pressed, line.seen)}
                                </td>
                                <td data-label="Got the bonus">
                                    {line.won.toLocaleString("en") + share(line.won, line.seen)}
                                </td>
                                <td data-label="Told to deposit">
                                    {line.deposit.toLocaleString("en")}
                                </td>
                                <td data-label="Didn’t work">{line.failed.toLocaleString("en")}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <div className="k-promo-cards">
                <Card title="How it is counted">
                    <ul className="k-promo-points">
                        <li>
                            <strong>Saw it:</strong> the code was on the screen, in the widget or
                            the pop-up. One phone or computer counts once for each code.
                        </li>
                        <li>
                            <strong>Pressed Redeem:</strong> also once for each phone or computer.
                        </li>
                        <li>
                            <strong>Got the bonus:</strong> your site said that it worked, for a
                            player who is logged in. A code that is typed in your site’s own form
                            counts too.
                        </li>
                        <li>
                            <strong>Told to deposit:</strong> your site asked for a deposit first,
                            and the player hasn’t taken the bonus yet. The code is fine, and it
                            stays for them.
                        </li>
                        <li>
                            <strong>Didn’t work:</strong> your site refused the code. It has the
                            same answer for a code that is wrong, over or already taken.
                        </li>
                    </ul>
                </Card>
                <Card title="What isn’t counted">
                    <ul className="k-promo-points">
                        <li>
                            <strong>No script, no result:</strong> a redeem in an app, or on a page
                            without the Redeem script, isn’t seen here.
                        </li>
                        <li>
                            <strong>Two devices:</strong> a player with a phone and a computer
                            counts as two who saw it.
                        </li>
                        <li>
                            <strong>Not for payments:</strong> a browser sends these numbers, so use
                            your betting site’s own report for money.
                        </li>
                        <li>
                            <strong>No names:</strong> only numbers are kept for who saw and who
                            pressed.
                        </li>
                    </ul>
                </Card>
            </div>
        </>
    );
}
