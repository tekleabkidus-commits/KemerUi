import { Hourglass, OctagonX, Play, TriangleAlert } from "lucide-react";
import { api, type Data } from "../model";
import { clock, day, midnight } from "../promo/time";
import { money } from "../promo/view";
import { useStudio } from "./context";
import { useAction } from "./hooks";
import { ServerTime } from "./promo-view";
import { Button, Problem } from "./ui";

type Took = (answer: Data, text?: string) => void;
/** A time of today without its day. */
const when = (at: string) => {
    const time = Date.parse(at);
    return (
        (midnight(time) === midnight(ServerTime.now()) ? "" : day(time) + ", ") +
        clock(time).toString()
    );
};

/** One button for an emergency: every code and announcement goes off the websites at once. */
export function StopAll({ stopped, took }: { stopped: string | null; took: Took }) {
    const { base, ask } = useStudio();
    const { busy, error, run } = useAction();
    if (stopped) return null;
    const stop = async () => {
        const answer = await ask({
            title: "Stop everything?",
            text: "Every promo code, personal code, test and announcement goes off your website at once. The widget stays, with its waiting message or the time of your next code. Nothing is deleted, and you can start again with one press.",
            action: "Stop everything",
            danger: true,
        });
        if (answer)
            await run(async () =>
                took(await api(base + "promo/stop", "POST"), "Everything is stopped"),
            );
    };
    return (
        <>
            <Button kind="danger" icon={OctagonX} busy={busy} onClick={() => void stop()}>
                Stop everything
            </Button>
            <Problem>{error}</Problem>
        </>
    );
}

/** Stands on every tab while everything is stopped. */
export function Stopped({
    stopped,
    took,
    edit,
}: {
    stopped: string | null;
    took: Took;
    edit: boolean;
}) {
    const { base } = useStudio();
    const { busy, error, run } = useAction();
    if (!stopped) return null;
    return (
        <section className="k-failing" aria-label="Everything is stopped">
            <article>
                <OctagonX size={22} />
                <div>
                    <h2>Everything is stopped since {when(stopped)}</h2>
                    <p>
                        Players see no promo code, no personal code and no announcement. Everything
                        you had is still here, and comes back as it was.
                    </p>
                    <Problem>{error}</Problem>
                </div>
                {edit && (
                    <Button
                        kind="go"
                        icon={Play}
                        busy={busy}
                        onClick={() =>
                            void run(async () =>
                                took(
                                    await api(base + "promo/stop", "DELETE"),
                                    "Everything is as it was before you stopped it",
                                ),
                            )
                        }
                    >
                        Start again
                    </Button>
                )}
            </article>
        </section>
    );
}

/** What a person should know before all players see this code. */
export const proof = (row: Data) =>
    row.worked_at
        ? `It worked for a player at ${when(row.worked_at)}.`
        : "It hasn't worked for anybody yet, not in a test either.";
const later = (stopped: string | null) =>
    stopped ? " Everything is stopped now, so it shows after you press Start again." : "";
/** The question before all players see one code. */
export const askAll = (row: Data, stopped: string | null, test = false) => {
    const start = Date.parse(row.starts_at);
    return {
        title: `Show ${row.code} to all players?`,
        text: `All players will see this code ${start <= ServerTime.now() ? "at once" : "from " + day(start) + ", " + clock(start)}.${test ? " The test ends." : ""} ${proof(row)} Is it active on your betting website?${later(stopped)}`,
        action: "Show to all players",
    };
};

/** New codes that no player sees until a person says so. */
export function Waiting({
    codes,
    stopped,
    took,
}: {
    codes: Data[];
    stopped: string | null;
    took: Took;
}) {
    const { base, ask } = useStudio();
    const { busy, error, run } = useAction();
    const rows = codes.filter((row) => row.waits && Date.parse(row.ends_at) > ServerTime.now());
    if (!rows.length) return null;
    const show = (some: Data[], text: string) =>
        run(async () =>
            took(
                await api(base + "promo/codes/show", "POST", { ids: some.map((row) => row.id) }),
                text,
            ),
        );
    const one = async (row: Data) => {
        if (await ask(askAll(row, stopped))) await show([row], row.code + " is on");
    };
    const all = async () => {
        const unproved = rows.filter((row) => !row.worked_at).length;
        const answer = await ask({
            title: `Show all ${rows.length} codes to all players?`,
            text: `All players will see each one at its own time. ${unproved ? `${unproved === rows.length ? "None" : rows.length - unproved} of them ${rows.length - unproved === 1 ? "has" : "have"} worked in a test. ` : "Each one has worked in a test. "}Are they all active on your betting website?${later(stopped)}`,
            action: "Show all to all players",
        });
        if (answer) await show(rows, rows.length + " codes are on");
    };
    return (
        <section className="k-failing k-waiting" aria-label="Codes that wait for you">
            {rows.slice(0, 5).map((row) => {
                const start = Date.parse(row.starts_at);
                return (
                    <article key={row.id}>
                        <Hourglass size={22} />
                        <div>
                            <h2>{row.code} waits for you</h2>
                            <p>
                                {start <= ServerTime.now()
                                    ? `Its time began at ${when(row.starts_at)}, and players do not see it yet. `
                                    : `It is planned for ${day(start)}, ${clock(start)}. Players will not see it until you say so. `}
                                {proof(row)}
                            </p>
                        </div>
                        <Button kind="go" disabled={busy} onClick={() => void one(row)}>
                            Show to all players
                        </Button>
                    </article>
                );
            })}
            {rows.length > 1 && (
                <div className="k-inline">
                    {rows.length > 5 && <span>And {rows.length - 5} more.</span>}
                    <Button disabled={busy} onClick={() => void all()}>
                        Show all {rows.length} to all players
                    </Button>
                </div>
            )}
            <Problem>{error}</Problem>
        </section>
    );
}

/** Codes that ended by themselves in the last day, because the website refused them for so many players in a row. */
export function EndedItself({
    codes,
    busy,
    again,
}: {
    codes: Data[];
    busy: boolean;
    again: (row: Data) => void;
}) {
    const now = ServerTime.now();
    const rows = codes.filter(
        (row) =>
            row.refused &&
            !row.enabled &&
            row.finished_at &&
            Date.parse(row.finished_at) > now - 86400000,
    );
    if (!rows.length) return null;
    return (
        <section className="k-failing" aria-label="Codes that ended themselves">
            {rows.map((row) => (
                <article key={row.id}>
                    <TriangleAlert size={22} />
                    <div>
                        <h2>
                            {row.code || "A code"} ended itself at {when(row.finished_at)}
                        </h2>
                        <p>
                            Your website refused it for {money(row.refused)} different players in a
                            row. {proof(row)} Check on your betting website that it is active and
                            spelled the same.
                        </p>
                    </div>
                    {Date.parse(row.ends_at) > now && (
                        <Button disabled={busy} onClick={() => again(row)}>
                            Show again
                        </Button>
                    )}
                </article>
            ))}
        </section>
    );
}
