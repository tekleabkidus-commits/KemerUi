import { useState } from "react";
import { FlaskConical, TriangleAlert } from "lucide-react";
import { api, type Data } from "../model";
import { clock } from "../promo/time";
import { useStudio } from "./context";
import { useAction } from "./hooks";
import type { Promo } from "./promo";
import { ServerTime } from "./promo-view";
import { Button, Card, Dialog, Problem } from "./ui";

type Tests = Pick<Promo, "tests" | "testers" | "took">;
/** The IDs in a text: one on each line, or with commas. */
export const idsOf = (text: string) => text.split(/[\s,;]+/).filter(Boolean);
/** Does this code or announcement show to the test players now? */
export const testing = (tests: Data, item: string) =>
    !!tests[item] && Date.parse(tests[item].until) > ServerTime.now();

const IdField = ({ value, set }: { value: string; set: (value: string) => void }) => (
    <label>
        Player IDs of your testers
        <textarea
            rows={3}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            placeholder="One on each line"
            value={value}
            onChange={(event) => set(event.target.value)}
        />
        <small>
            Your own ID on the betting website, as it stands beside your name there. You can add
            more accounts. Only people who may publish see them.
        </small>
    </label>
);

/** Try one code or one announcement on the real website, before everybody sees it. */
export function TestButton({
    item,
    name,
    promo,
    everybody,
}: {
    item: string;
    name: string;
    promo: Tests;
    /** A code that is on. All players see it `now`, or at its time. */
    everybody?: "now" | "later";
}) {
    const studio = useStudio();
    const { base } = studio;
    const { busy, error, run } = useAction();
    const [asking, ask] = useState(false);
    const [ids, setIds] = useState("");
    const on = !everybody && testing(promo.tests, item);
    const start = () =>
        run(async () => {
            if (asking) await api(base + "promo/testers", "PUT", { players: idsOf(ids) });
            promo.took(
                await api(base + "promo/tests/" + item, "POST"),
                name + " is a test now. Only your test players see it",
            );
            ask(false);
        });
    /** A code that is on goes off for everybody first. */
    const press = async () => {
        if (
            everybody &&
            !(await studio.ask({
                title: `Show ${name} only to test players?`,
                text:
                    everybody === "now"
                        ? "All players see it now. It goes off for them at once, and only your test players see it for an hour."
                        : "It is planned for all players. It goes off for them, and only your test players see it for an hour. Switch it on again after the test.",
                action: "Only test players",
            }))
        )
            return;
        if (promo.testers.length) await start();
        else ask(true);
    };
    const stop = () =>
        run(async () =>
            promo.took(
                await api(base + "promo/tests/" + item, "DELETE"),
                "The test of " + name + " is over",
            ),
        );
    return (
        <>
            <Button
                icon={FlaskConical}
                busy={busy && !asking}
                aria-label={(on ? "Stop the test of " : "Test ") + name}
                onClick={() => void (on ? stop() : press())}
            >
                {on ? "Stop test" : "Test"}
            </Button>
            {!asking && <Problem>{error}</Problem>}
            {asking && (
                <Dialog
                    title={"Test " + name}
                    close={() => ask(false)}
                    foot={
                        <>
                            <Button onClick={() => ask(false)}>Cancel</Button>
                            <Button
                                kind="go"
                                busy={busy}
                                disabled={!idsOf(ids).length}
                                onClick={() => void start()}
                            >
                                Start the test
                            </Button>
                        </>
                    }
                >
                    <div className="k-form">
                        <p>
                            It shows for an hour, on the real website, only to these players when
                            they are logged in. Nobody else sees it.
                        </p>
                        <IdField value={ids} set={setIds} />
                        <Problem>{error}</Problem>
                    </div>
                </Dialog>
            )}
        </>
    );
}

/** How a test is going. Nothing shows when there is none. */
export function TestNote({
    item,
    promo,
    code,
    everybody,
}: {
    item: string;
    promo: Tests;
    code?: boolean;
    /** It is on, so a line about test players only would be wrong. */
    everybody?: boolean;
}) {
    const test = promo.tests[item];
    if (!test) return null;
    if (everybody)
        return testing(promo.tests, item) ? (
            <small className="k-test">
                All players see this {code ? "code" : "announcement"}, not only your test players.
            </small>
        ) : null;
    const at = test.answered_at && clock(Date.parse(test.answered_at));
    if (testing(promo.tests, item))
        return (
            <small className="k-test">
                Test: only{" "}
                {promo.testers.length === 1 ? "your test player sees" : "your test players see"} it,
                until {clock(Date.parse(test.until))}.
                {test.result === "fail" && ` The website refused the code at ${at}.`}
                {test.result === "deposit" &&
                    ` The website knows the code, and asked for a deposit first at ${at}.`}
                {code && !test.result && " Redeem uses the real code."}
            </small>
        );
    if (test.result === "ok")
        return (
            <small className="k-test ok">
                The test worked at {at}. Switch it on when everybody may see it.
            </small>
        );
    return null;
}

export function Testers({ promo }: { promo: Tests }) {
    const { base } = useStudio();
    const { busy, error, run } = useAction();
    const kept = promo.testers.join("\n");
    const [ids, setIds] = useState(kept);
    return (
        <Card
            title="Test players"
            text="A test shows a code or an announcement on the real website to these players only. You never have to test."
        >
            <div className="k-form">
                <IdField value={ids} set={setIds} />
                <Problem>{error}</Problem>
                <div className="k-inline">
                    <Button
                        busy={busy}
                        disabled={idsOf(ids).join("\n") === kept}
                        onClick={() =>
                            void run(async () =>
                                promo.took(
                                    await api(base + "promo/testers", "PUT", {
                                        players: idsOf(ids),
                                    }),
                                    "Test players saved",
                                ),
                            )
                        }
                    >
                        Save test players
                    </Button>
                </div>
            </div>
        </Card>
    );
}

/** The website refuses a live code for one player after the other. Only a person stops it. */
export function Failing({
    codes,
    stop,
    busy,
}: {
    codes: Data[];
    stop: (row: Data) => void;
    busy: boolean;
}) {
    const rows = codes.filter((row) => row.failing && row.enabled);
    if (!rows.length) return null;
    return (
        <section className="k-failing" aria-label="Codes that fail">
            {rows.map((row) => (
                <article key={row.id}>
                    <TriangleAlert size={22} />
                    <div>
                        <h2>
                            The last {row.failing.players} players who tried{" "}
                            {row.code || "this code"} did not get the bonus
                        </h2>
                        <p>
                            {row.failing.worked
                                ? `It last worked at ${clock(Date.parse(row.failing.worked))}. `
                                : "It has not worked for anybody yet. "}
                            Your betting site gives the same answer for a code that is wrong, over
                            or used up, so compare it with the code there.
                        </p>
                    </div>
                    <Button kind="danger" disabled={busy} onClick={() => stop(row)}>
                        Stop {row.code || "it"}
                    </Button>
                </article>
            ))}
        </section>
    );
}
