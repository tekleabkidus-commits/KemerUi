import { useCallback, useRef, useState } from "react";
import { CalendarClock, ChevronDown, PowerOff, Rocket } from "lucide-react";
import { linkName } from "../links";
import { api, uid, type Data } from "../model";
import { fromLocal, showDate, toLocal } from "../zone";
import { useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { SharePanel } from "./share";
import { explain } from "./tree";
import { Button, Dialog, Menu, MenuItem, Pill, Problem } from "./ui";
import { Viewer } from "./viewer";

/** One word for where an item stands, the same everywhere in the Studio. */
export function standing(state: {
    version: number;
    live?: number | string | null;
    disabled?: boolean;
    schedule?: Data | null;
    zone?: string;
}): { tone: string; text: string; live: boolean } {
    if (state.disabled) return { tone: "off", text: "Offline", live: false };
    if (state.schedule)
        return {
            tone: "wait",
            text: "Goes live " + showDate(state.schedule.due, state.zone),
            live: state.live != null,
        };
    if (state.live == null) return { tone: "", text: "Not published", live: false };
    if (Number(state.live) === state.version) return { tone: "live", text: "Live", live: true };
    return { tone: "wait", text: "Live, with unpublished changes", live: true };
}

/** The standing of a row from a list. */
export const rowStanding = (row: Data, zone?: string) =>
    standing({
        version: row.version,
        live: row.published_version,
        disabled: row.disabled,
        schedule: typeof row.schedule === "string" ? JSON.parse(row.schedule) : row.schedule,
        zone,
    });

type Step =
    | { kind: "live"; result: Data }
    | { kind: "problem"; problem: Data; message: string }
    | { kind: "links"; extra: Data; message: string }
    | { kind: "review"; extra: Data }
    | { kind: "schedule" };

/**
 * Publish in one press. A question appears only when the answer changes what
 * visitors see: an offline page, an older version put back, or an urgent notice.
 */
export function usePublish(
    item: Data,
    save: () => Promise<Data | null>,
    options: {
        locate?: (message: string) => void;
        /** Give every button without a link this one. */
        fill?: (link: Data, shared: boolean) => void;
        changed?: () => void;
    } = {},
) {
    const { base, ask, zone, say, refresh, open } = useStudio();
    const { busy, error, run, setError } = useAction();
    const [step, setStep] = useState<Step | null>(null);
    const path = base + item.kind + "/" + item.id;
    const state = useQuery(path + "/publish");
    const attempt = useRef<{ body: string; key: string }>({ body: "", key: "" });

    const send = useCallback(
        async (extra: Data = {}): Promise<void> => {
            const saved = await save();
            if (!saved) throw Error("Your last changes are not saved yet, so nothing was published.");
            const body = { version: saved.version, timezone: zone, ...extra };
            // Repeating the same request after a lost answer must not publish twice.
            const text = JSON.stringify(body);
            if (attempt.current.body !== text) attempt.current = { body: text, key: uid() };
            try {
                const result = await api(
                    path + "/publish",
                    "POST",
                    body,
                    undefined,
                    attempt.current.key,
                );
                attempt.current = { body: "", key: "" };
                state.reload();
                refresh();
                options.changed?.();
                if (result.status === "scheduled") {
                    setStep(null);
                    say("It goes live " + showDate(result.scheduled_at, zone) + ".");
                } else setStep({ kind: "live", result });
            } catch (reason) {
                const { needs, problem, message, status } = reason as Data;
                if (status) attempt.current = { body: "", key: "" };
                if (needs === "reason") {
                    const answer = await ask({
                        title: "Add a short reason",
                        text: message,
                        action: "Publish",
                        input: { label: "Reason, seen only by your team", multiline: true },
                    });
                    if (answer) return send({ ...extra, reason: answer.text });
                } else if (needs === "restore") {
                    const answer = await ask({
                        title: "Put this page back online?",
                        text: message,
                        action: "Publish",
                    });
                    if (answer) return send({ ...extra, restore: true });
                } else if (needs === "links") setStep({ kind: "links", extra, message });
                else if (needs === "review") setStep({ kind: "review", extra });
                else if (problem) setStep({ kind: "problem", problem, message });
                else throw reason;
            }
        },
        [save, path, zone, ask, say, refresh],
    );
    const publish = (extra?: Data) => run(() => send(extra));

    const own = step?.kind === "problem" && step.problem.id === item.id;
    const dialogs = (
        <>
            {error && !step && (
                <Dialog title="Not published" close={() => setError("")}>
                    <Problem>{error}</Problem>
                    <p>Visitors still see the same page as before.</p>
                </Dialog>
            )}
            {step?.kind === "problem" && (
                <Dialog
                    title="One thing to fix first"
                    text={own ? undefined : step.problem.label}
                    close={() => setStep(null)}
                    foot={
                        (!own || options.locate) && (
                            <Button
                                kind="primary"
                                onClick={() => {
                                    setStep(null);
                                    if (own) options.locate?.(step.problem.message);
                                    else open(step.problem);
                                }}
                            >
                                {own ? "Take me there" : "Open it"}
                            </Button>
                        )
                    }
                >
                    <Problem>
                        {explain(step.problem.message, own ? item.document : undefined)}
                    </Problem>
                </Dialog>
            )}
            {step?.kind === "links" && (
                <Unlinked
                    message={step.message}
                    busy={busy}
                    error={error}
                    fill={options.fill}
                    publish={() => publish({ ...step.extra, unlinked: true })}
                    close={() => setStep(null)}
                />
            )}
            {step?.kind === "review" && (
                <Viewer
                    item={item}
                    rejoin
                    note="This page shows an older version now. Look at the new one, then publish it."
                    close={() => setStep(null)}
                    foot={(grant) => (
                        <Button
                            kind="go"
                            icon={Rocket}
                            busy={busy}
                            onClick={() =>
                                publish({ ...step.extra, preview_grant: grant.grant_id })
                            }
                        >
                            Publish this version
                        </Button>
                    )}
                />
            )}
            {step?.kind === "schedule" && (
                <Dialog
                    title="Publish later"
                    text={"Times are in " + zone.replace("_", " ") + "."}
                    close={() => setStep(null)}
                    foot={
                        <Button type="submit" form="k-schedule" kind="go" busy={busy}>
                            Schedule
                        </Button>
                    }
                >
                    <form
                        id="k-schedule"
                        className="k-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const at = String(new FormData(event.currentTarget).get("at"));
                            void publish({ scheduled_at: fromLocal(at, zone) });
                        }}
                    >
                        <label>
                            Date and time
                            <input
                                type="datetime-local"
                                name="at"
                                required
                                min={toLocal(new Date().toISOString(), zone)}
                            />
                        </label>
                        <Problem>{error}</Problem>
                    </form>
                </Dialog>
            )}
            {step?.kind === "live" && (
                <Dialog
                    title={item.kind === "pages" ? "Your page is live" : "Published"}
                    text={
                        step.result.published.length > 0
                            ? "Published together with it: " +
                              step.result.published.map((part: Data) => part.label).join(", ") +
                              "."
                            : undefined
                    }
                    size={item.kind === "pages" ? "wide" : ""}
                    close={() => setStep(null)}
                >
                    {step.result.newer.length > 0 && (
                        <div className="k-note">
                            <p>
                                {step.result.newer.map((part: Data) => part.label).join(", ")}{" "}
                                {step.result.newer.length > 1 ? "have" : "has"} newer changes. The
                                page still uses the published version.
                            </p>
                            <Button
                                busy={busy}
                                onClick={() =>
                                    publish({
                                        include: step.result.newer.map((part: Data) => part.id),
                                    })
                                }
                            >
                                Publish those changes too
                            </Button>
                        </div>
                    )}
                    <Problem>{error}</Problem>
                    {item.kind === "pages" ? (
                        <SharePanel item={item} live />
                    ) : (
                        state.data?.affected.length > 0 && (
                            <p>Now showing on {state.data?.affected.join(", ")}.</p>
                        )
                    )}
                </Dialog>
            )}
        </>
    );
    return { state, busy, publish, schedule: () => setStep({ kind: "schedule" }), dialogs };
}

/** Buttons without a link: choose one for all of them now, or publish and do it later. */
function Unlinked({
    message,
    busy,
    error,
    fill,
    publish,
    close,
}: {
    message: string;
    busy: boolean;
    error: string;
    fill?: (link: Data, shared: boolean) => void;
    publish: () => void;
    close: () => void;
}) {
    const { actions } = useStudio();
    const [choice, choose] = useState("");
    const [url, setUrl] = useState("");
    const shared = actions.find((link) => link.id === choice);
    return (
        <Dialog
            title={message}
            text="Until you choose a link, visitors see these buttons but cannot press them."
            close={close}
            foot={
                <>
                    <Button busy={busy} onClick={publish}>
                        Publish without links
                    </Button>
                    {fill && (
                        <Button type="submit" form="k-links-form" kind="go" busy={busy}>
                            Use this link and publish
                        </Button>
                    )}
                </>
            }
        >
            {fill && (
                <form
                    id="k-links-form"
                    className="k-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        fill(
                            shared || {
                                id: "link-" + uid().slice(0, 8),
                                type: "open_url",
                                target: "new_tab",
                                label: { en: "Open" },
                                payload: { url: url.trim() },
                            },
                            !!shared,
                        );
                        publish();
                    }}
                >
                    {actions.length > 0 && (
                        <label>
                            One link for all of them
                            <select value={choice} onChange={(event) => choose(event.target.value)}>
                                <option value="">A new address</option>
                                {actions.map((link) => (
                                    <option key={link.id} value={link.id}>
                                        {linkName(link)}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {!shared && (
                        <label>
                            {actions.length > 0 ? "Address" : "One address for all of them"}
                            <input
                                type="url"
                                required
                                pattern="https://.+"
                                title="An address that starts with https://"
                                placeholder="https://example.com"
                                value={url}
                                onChange={(event) => setUrl(event.target.value)}
                            />
                        </label>
                    )}
                </form>
            )}
            <Problem>{error}</Problem>
        </Dialog>
    );
}

export function PublishButton({
    version,
    flow,
}: {
    /** The saved version, or -1 while there are edits that are not saved. */
    version: number;
    flow: ReturnType<typeof usePublish>;
}) {
    const { can, zone, base, say } = useStudio();
    const stop = useAction();
    const state = flow.state.data;
    const now =
        state &&
        standing({
            version,
            live: state.live_version,
            disabled: state.disabled,
            schedule: state.schedule,
            zone,
        });
    return (
        <>
            {now && <Pill tone={now.tone}>{now.text}</Pill>}
            {can.publish && (
                <div className="k-split">
                    <Button
                        kind="go"
                        icon={Rocket}
                        busy={flow.busy}
                        onClick={() => flow.publish()}
                    >
                        Publish
                    </Button>
                    <Menu label="More ways to publish" trigger={<ChevronDown size={16} />}>
                        <MenuItem icon={CalendarClock} onClick={flow.schedule}>
                            Publish later
                        </MenuItem>
                        {state?.schedule && (
                            <MenuItem
                                icon={PowerOff}
                                note={showDate(state.schedule.due, zone)}
                                onClick={() =>
                                    stop.run(async () => {
                                        await api(
                                            base + "jobs/" + state.schedule.id + "/cancel",
                                            "POST",
                                        );
                                        flow.state.reload();
                                        say("The planned publishing is cancelled.");
                                    })
                                }
                            >
                                Cancel the plan
                            </MenuItem>
                        )}
                    </Menu>
                </div>
            )}
            {flow.dialogs}
        </>
    );
}
