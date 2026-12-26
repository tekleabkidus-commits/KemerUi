import { useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { api, label, type Data } from "../model";
import { useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import { Button, Card, Dialog, Loading, Pager, Pill, Problem, Search, Toggle } from "./ui";

/** Outside data providers and the state of the system. */
export function Connections() {
    const { can } = useStudio();
    return (
        <>
            {can.integrate && <Connectors />}
            <System />
        </>
    );
}

function Connectors() {
    const { base, say } = useStudio();
    const window = useWindow();
    const list = useQuery(base + "integrations/connectors?" + window.query);
    const [dialog, show] = useState<"new" | Data | null>(null);
    const { busy, error, run } = useAction();
    const items: Data[] = list.data?.items || [];
    const path = (item: Data) => "/" + base + "connectors/" + item.id;
    return (
        <Card
            title="Live data providers"
            text="Optional. Fill rankings and results from another system. Tables you edit by hand need none of this."
            action={
                <Button icon={Plus} onClick={() => show("new")}>
                    New provider
                </Button>
            }
        >
            <Problem>{error || list.error}</Problem>
            {(window.search || list.data?.pages > 1) && (
                <Search value={window.search} set={window.find} label="Search providers" />
            )}
            {!list.data && !list.error && <Loading />}
            {items.map((item) => {
                const off = item.status === "disabled";
                return (
                    <div className="k-row" key={item.id}>
                        <span>
                            <strong>{item.name}</strong>
                            <small>
                                {item.adapter} · every {item.refresh_seconds} seconds ·{" "}
                                {(item.allowed_module_types || []).map(label).join(", ")}
                            </small>
                        </span>
                        <Pill tone={off ? "off" : ""}>{off ? "Off" : label(item.status)}</Pill>
                        <Button onClick={() => show(item)}>Change</Button>
                        <Button
                            disabled={busy}
                            onClick={() =>
                                run(async () => {
                                    await api(path(item), "PATCH", { enabled: off }, item.etag);
                                    list.reload();
                                })
                            }
                        >
                            {off ? "Turn on" : "Turn off"}
                        </Button>
                        {!off && (
                            <Button
                                disabled={busy}
                                onClick={() =>
                                    run(async () => {
                                        await api(path(item) + "/refresh", "POST", {}, item.etag);
                                        say("A refresh is asked for.");
                                        list.reload();
                                    })
                                }
                            >
                                Refresh now
                            </Button>
                        )}
                    </div>
                );
            })}
            {list.data && !items.length && (
                <p>{window.search ? "Nothing matches." : "No providers."}</p>
            )}
            <Pager data={list.data} turn={window.turn} />
            {dialog && (
                <Connector
                    item={dialog === "new" ? undefined : (dialog as Data)}
                    close={() => show(null)}
                    saved={() => {
                        show(null);
                        say("The provider is saved.");
                        list.reload();
                    }}
                />
            )}
        </Card>
    );
}

function Connector({
    item,
    close,
    saved,
}: {
    item?: Data;
    close: () => void;
    saved: () => void;
}) {
    const { base } = useStudio();
    const { busy, error, run } = useAction();
    return (
        <Dialog
            title={item ? "Change provider" : "New provider"}
            close={close}
            foot={
                <Button type="submit" form="k-connector" kind="primary" busy={busy}>
                    Save provider
                </Button>
            }
        >
            <form
                id="k-connector"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const secret = String(form.get("secret")).trim();
                    void run(async () => {
                        await api(
                            "/" + base + "connectors" + (item ? "/" + item.id : ""),
                            item ? "PATCH" : "POST",
                            {
                                name: form.get("name"),
                                adapter: form.get("adapter"),
                                approved_endpoint: form.get("endpoint"),
                                ...(secret ? { secret_reference: secret } : {}),
                                refresh_seconds: Number(form.get("refresh")),
                                max_stale_seconds: Number(form.get("stale")),
                                allowed_module_types: form.getAll("module"),
                                enabled: form.has("enabled"),
                            },
                            item?.etag,
                        );
                        saved();
                    });
                }}
            >
                <label>
                    Name
                    <input name="name" required maxLength={120} defaultValue={item?.name} />
                </label>
                <label>
                    Adapter key
                    <input name="adapter" required maxLength={80} defaultValue={item?.adapter} />
                </label>
                <label>
                    Address of the provider
                    <input
                        type="url"
                        name="endpoint"
                        required
                        placeholder="https://provider.example/feed"
                        defaultValue={item?.approved_endpoint}
                    />
                </label>
                <label>
                    Name of the secret on the server
                    <input
                        name="secret"
                        pattern="[A-Z][A-Z0-9_]{2,79}"
                        placeholder="PROVIDER_API_KEY"
                        defaultValue={item?.secret_reference || ""}
                    />
                    <small>Type only the name. Never type a password or key here.</small>
                </label>
                <label>
                    Refresh every (seconds)
                    <input
                        type="number"
                        name="refresh"
                        required
                        min={30}
                        defaultValue={item?.refresh_seconds ?? 300}
                    />
                </label>
                <label>
                    Too old after (seconds)
                    <input
                        type="number"
                        name="stale"
                        required
                        min={0}
                        defaultValue={item?.max_stale_seconds ?? 900}
                    />
                </label>
                <fieldset>
                    <legend>Can fill</legend>
                    {["leaderboard", "results_feed", "statistics", "agent_directory"].map(
                        (type) => (
                            <label key={type}>
                                <input
                                    type="checkbox"
                                    name="module"
                                    value={type}
                                    defaultChecked={item?.allowed_module_types?.includes(type)}
                                />
                                {label(type)}
                            </label>
                        ),
                    )}
                </fieldset>
                <Toggle
                    name="enabled"
                    defaultChecked={item ? (item.enabled ?? item.status !== "disabled") : false}
                >
                    Turned on
                </Toggle>
                <Problem>{error}</Problem>
            </form>
        </Dialog>
    );
}

function System() {
    const { base, workspace, can, say } = useStudio();
    const state = useQuery(base + "operations?page=1", 20000);
    const { busy, error, run } = useAction();
    const d = workspace.delivery;
    const s = state.data;
    const pulse = (age: number | null | undefined) =>
        age == null ? "No sign yet" : age > 150 || age < 0 ? "Stopped answering" : "Working";
    const facts: [string, string][] = s
        ? [
              ["Waiting to publish", String((s.counts.queued || 0) + (s.counts.scheduled || 0))],
              ["Files that did not finish", String(s.failed_media.length)],
              ["Cache messages waiting", String(s.pending_markers + s.pending_purges)],
              ...(s.pulses
                  ? ([
                        ["Background worker", pulse(s.pulses.worker_age_s)],
                        ["Scheduler", pulse(s.pulses.scheduler_age_s)],
                    ] as [string, string][])
                  : []),
              ...(d
                  ? ([
                        [
                            "Email",
                            ["log", "array"].includes(d.mail_driver)
                                ? "Not connected"
                                : (d.mail_from_name || "") + " " + (d.mail_from_address || ""),
                        ],
                        ["File storage", d.storage_driver || "—"],
                        ["Queue and cache", d.queue_driver + ", " + d.cache_driver],
                        ["Cache clearing", d.purge_configured ? "Connected" : "Not connected"],
                        ["Provider addresses allowed", String(d.provider_count)],
                        ["Forms", d.forms_enabled ? "On" : "Off"],
                        ["Visit counting", d.events_enabled ? "On" : "Off"],
                    ] as [string, string][])
                  : []),
          ]
        : [];
    return (
        <Card title="System" text="How the server is set up. Change these on the server.">
            <Problem>{error || state.error}</Problem>
            {!s && !state.error && <Loading />}
            <dl className="k-facts">
                {facts.map(([name, value]) => (
                    <div key={name}>
                        <dt>{name}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            {s?.failed_media.map((item: Data) => (
                <div className="k-row" key={item.id}>
                    <span>
                        <strong>{item.name}</strong>
                        <small>{item.failed_step || "Did not finish"}</small>
                    </span>
                    {can.edit && (
                        <Button
                            disabled={busy}
                            onClick={() =>
                                run(async () => {
                                    await api(base + "media/" + item.id + "/retry", "POST");
                                    say("Trying again.");
                                    state.reload();
                                })
                            }
                        >
                            Try again
                        </Button>
                    )}
                </div>
            ))}
            <a
                className="k-btn"
                href="https://github.com/tekleabkidus-commits/KemerUi/blob/main/docs/RECOVERY.md"
                target="_blank"
                rel="noopener"
            >
                <ExternalLink size={16} />
                <span>Backup and recovery guide</span>
            </a>
        </Card>
    );
}
