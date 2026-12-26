import { useState } from "react";
import { Download } from "lucide-react";
import { accountUrl } from "../account-context";
import { api, label, type Data } from "../model";
import { ago, showDate } from "../zone";
import { kinds, useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import {
    Button,
    Card,
    Dialog,
    Loading,
    Pager,
    Pill,
    Problem,
    Search,
    Tabs,
} from "./ui";

const states: Record<string, [string, string]> = {
    published: ["Published", "live"],
    scheduled: ["Planned", "wait"],
    queued: ["Waiting", "wait"],
    running: ["Working", "wait"],
    cancelled: ["Cancelled", "off"],
    failed: ["Failed", "bad"],
    conflicted: ["Not published", "bad"],
};

export function HistoryPlace() {
    const { path, go, can } = useStudio();
    const tab = path.endsWith("/activity") ? "activity" : "published";
    return (
        <>
            {can.audit && (
                <Tabs
                    label="History"
                    active={tab}
                    set={(key) =>
                        go(key === "activity" ? "settings/history/activity" : "settings/history")
                    }
                    items={[
                        ["published", "Publishing"],
                        ["activity", "Activity"],
                    ]}
                />
            )}
            {tab === "activity" ? (
                <Activity />
            ) : (
                <>
                    <Jobs />
                    <Releases />
                </>
            )}
        </>
    );
}

function Jobs() {
    const { base, zone, can, open, say } = useStudio();
    const window = useWindow();
    const list = useQuery(
        base +
            "operations?" +
            new URLSearchParams({ page: String(window.page), search: window.search }),
        15000,
    );
    const { busy, error, run } = useAction();
    const jobs = list.data?.jobs;
    return (
        <Card title="Publishing" text="What was published, what is planned, and what failed.">
            <Problem>{error || list.error}</Problem>
            {(window.search || jobs?.pages > 1) && (
                <Search value={window.search} set={window.find} label="Search by reason or state" />
            )}
            {!jobs && !list.error && <Loading />}
            {jobs?.items.map((job: Data) => {
                const [name, tone] = states[job.status] || [label(job.status), ""];
                return (
                    <div className="k-row" key={job.id}>
                        <span>
                            <strong>{job.target?.name || "Whole brand"}</strong>
                            <small>
                                {job.due
                                    ? "Planned for " + showDate(job.due, zone)
                                    : ago(job.created_at, zone)}
                                {job.reason ? " · " + job.reason : ""}
                            </small>
                        </span>
                        <Pill tone={tone}>{name}</Pill>
                        {job.target?.id && kinds[job.target.kind] && (
                            <Button onClick={() => open(job.target)}>Open</Button>
                        )}
                        {can.publish && ["queued", "scheduled"].includes(job.status) && (
                            <Button
                                disabled={busy}
                                onClick={() =>
                                    run(async () => {
                                        await api(base + "jobs/" + job.id + "/cancel", "POST");
                                        say("Cancelled.");
                                        list.reload();
                                    })
                                }
                            >
                                Cancel
                            </Button>
                        )}
                    </div>
                );
            })}
            {jobs && !jobs.items.length && <p>Nothing was published yet.</p>}
            <Pager data={jobs} turn={window.turn} />
        </Card>
    );
}

function Releases() {
    const { base, zone, can, ask, say, refresh } = useStudio();
    const [page, turn] = useState(1);
    const list = useQuery(base + "releases?entries=&page=" + page);
    const { busy, error, run } = useAction();
    const data = list.data;
    if (data && !data.releases.length) return null;
    return (
        <Card
            title="Whole brand at an earlier time"
            text="Every publishing keeps a complete copy of the brand. Put all of it back at once if something went wrong. To put back one page, use Published versions in its menu."
        >
            <Problem>{error || list.error}</Problem>
            {!data && !list.error && <Loading />}
            {data?.releases.map((row: Data) => (
                <div className="k-row" key={row.id}>
                    <span>
                        <strong>{showDate(row.created_at, zone)}</strong>
                        <small>{ago(row.created_at, zone)}</small>
                    </span>
                    {row.id === data.live ? (
                        <Pill tone="live">Visitors see this</Pill>
                    ) : (
                        can.publish && (
                            <Button
                                disabled={busy}
                                onClick={async () => {
                                    const yes = await ask({
                                        title: "Put the whole brand back?",
                                        text: `Visitors see every page as it was on ${showDate(row.created_at, zone)}. Your drafts stay as they are.`,
                                        action: "Put it back",
                                        danger: true,
                                    });
                                    if (yes)
                                        await run(async () => {
                                            await api(base + "releases/back", "POST", {
                                                release_id: row.id,
                                                base_release_id: data.live,
                                            });
                                            say("The earlier version is live.");
                                            list.reload();
                                            refresh();
                                        });
                                }}
                            >
                                Put it back
                            </Button>
                        )
                    )}
                </div>
            ))}
            <Pager data={data?.release_window} turn={turn} />
        </Card>
    );
}

function Activity() {
    const { base, zone, can } = useStudio();
    const window = useWindow();
    const list = useQuery(base + "audit-events?" + window.query);
    const [opened, open] = useState<Data | null>(null);
    return (
        <Card
            title="Activity"
            text="Who did what, and when."
            action={
                can.manage && (
                    <a
                        className="k-btn"
                        href={accountUrl("/api/v1/studio/" + base + "audit-events/export")}
                        download
                    >
                        <Download size={16} />
                        <span>Save a copy</span>
                    </a>
                )
            }
        >
            <div className="k-toolbar">
                <Search value={window.search} set={window.find} label="Search activity" />
                <select
                    aria-label="Order"
                    value={window.sort}
                    onChange={(event) => window.order(event.target.value)}
                >
                    <option value="recent">Newest first</option>
                    <option value="oldest">Oldest first</option>
                </select>
            </div>
            <Problem>{list.error}</Problem>
            {!list.data && !list.error && <Loading />}
            {list.data?.items.map((row: Data) => (
                <button className="k-row" key={row.id} onClick={() => open(row)}>
                    <span>
                        <strong>{label(row.event || "Activity").replace(/\./g, " ")}</strong>
                        <small>{showDate(row.created_at, zone)}</small>
                    </span>
                </button>
            ))}
            {list.data && !list.data.items.length && <p>Nothing here.</p>}
            <Pager data={list.data} turn={window.turn} />
            {opened && (
                <Dialog title="Activity record" close={() => open(null)}>
                    <dl className="k-facts wide">
                        {Object.entries(opened)
                            .filter(([key]) => key !== "brand")
                            .map(([key, value]) => (
                                <div key={key}>
                                    <dt>{label(key)}</dt>
                                    <dd>
                                        {key === "created_at"
                                            ? showDate(value, zone)
                                            : String(value ?? "—")}
                                    </dd>
                                </div>
                            ))}
                    </dl>
                </Dialog>
            )}
        </Card>
    );
}

/** Items that were put away. Bringing one back never makes it live by itself. */
export function Trash() {
    const { base, zone, can, open, say } = useStudio();
    const window = useWindow();
    const [kind, setKind] = useState("all");
    const list = useQuery(
        base +
            "archive?" +
            new URLSearchParams({ kind, page: String(window.page), search: window.search }),
    );
    const { busy, error, run } = useAction();
    return (
        <Card title="Trash" text="Bring something back at any time. It returns as a draft.">
            <div className="k-toolbar">
                <select
                    aria-label="Show"
                    value={kind}
                    onChange={(event) => {
                        setKind(event.target.value);
                        window.turn(1);
                    }}
                >
                    <option value="all">Everything</option>
                    {Object.entries(kinds)
                        .filter(([key]) => !["settings", "destinations"].includes(key))
                        .map(([key, { many }]) => (
                            <option key={key} value={key}>
                                {many}
                            </option>
                        ))}
                </select>
                <Search value={window.search} set={window.find} label="Search the trash" />
            </div>
            <Problem>{error || list.error}</Problem>
            {!list.data && !list.error && <Loading />}
            {list.data?.items.map((row: Data) => (
                <div className="k-row" key={row.id}>
                    <span>
                        <strong>{row.name}</strong>
                        <small>
                            {kinds[row.kind]?.one || row.kind} · {ago(row.archived_at, zone)}
                        </small>
                    </span>
                    {can.edit && (
                        <Button
                            disabled={busy}
                            onClick={() =>
                                run(async () => {
                                    const back = await api(
                                        base + "archive/" + row.kind + "/" + row.id + "/restore",
                                        "POST",
                                        { reviewed: true },
                                        row.etag,
                                    );
                                    say(`“${row.name}” is back.`);
                                    row.kind === "media" ? list.reload() : open(back);
                                })
                            }
                        >
                            Bring back
                        </Button>
                    )}
                </div>
            ))}
            {list.data && !list.data.items.length && <p>The trash is empty.</p>}
            <Pager data={list.data} turn={window.turn} />
        </Card>
    );
}
