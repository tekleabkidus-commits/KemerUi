import { useState } from "react";
import { Download, Inbox, Mail } from "lucide-react";
import { api, type Data } from "../model";
import { ago, showDate } from "../zone";
import { useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import { Items } from "./items";
import { Button, Dialog, Empty, Head, Loading, Pager, Pill, Problem, Search, Tabs } from "./ui";

export function DataPlace() {
    const { path, go, can } = useStudio();
    const at = path.split("/")[1] || "tables";
    return (
        <>
            <Head title="Data" text="Rankings and results you show, and messages you receive." />
            <Tabs
                label="Data"
                active={at}
                set={(key) => go("data/" + key)}
                items={[
                    ["tables", "Tables"],
                    ["forms", "Forms"],
                    ...(can.inbox ? [["messages", "Messages"] as const] : []),
                ]}
            />
            {at === "messages" ? (
                <Messages />
            ) : (
                <Items
                    key={at}
                    kind={at === "forms" ? "form-definitions" : "datasets"}
                    heading={false}
                />
            )}
        </>
    );
}

const states: Record<string, string> = { new: "New", reviewed: "In progress", closed: "Done" };

/** A cell a spreadsheet cannot mistake for a formula. */
export function csvCell(value: unknown) {
    let text = String(value ?? "");
    if (/^[\t\r\n]/.test(text) || /^\s*[=+@\-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

const answer = (value: unknown) =>
    typeof value === "boolean"
        ? value
            ? "Yes"
            : "No"
        : value && typeof value === "object"
          ? JSON.stringify(value)
          : String(value ?? "—");

function Messages() {
    const { base, zone } = useStudio();
    const window = useWindow();
    const [status, setStatus] = useState("all");
    const list = useQuery(
        base + "submissions?" + window.query + (status === "all" ? "" : "&status=" + status),
        30000,
    );
    const forms = useQuery(base + "form-definitions?page=1&sort=name");
    const [opened, open] = useState<Data | null>(null);
    const nameOf = (id: string) =>
        forms.data?.items.find((form: Data) => form.id === id)?.name || "Form";
    const items: Data[] = list.data?.items || [];
    function download() {
        const keys = [...new Set(items.flatMap((item) => Object.keys(item.body.fields || {})))];
        const rows = [
            ["Form", "Received", "Status", ...keys, "Receipt"],
            ...items.map((item) => [
                nameOf(item.form),
                showDate(item.created_at, zone),
                states[item.status],
                ...keys.map((key) =>
                    key in (item.body.fields || {}) ? answer(item.body.fields[key]) : "",
                ),
                item.id,
            ]),
        ];
        const text = "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "messages-page-" + window.page + ".csv";
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return (
        <>
            <div className="k-toolbar">
                <select
                    aria-label="Show"
                    value={status}
                    onChange={(event) => {
                        setStatus(event.target.value);
                        window.turn(1);
                    }}
                >
                    <option value="all">All messages</option>
                    {Object.entries(states).map(([key, name]) => (
                        <option key={key} value={key}>
                            {name}
                        </option>
                    ))}
                </select>
                <Search
                    value={window.search}
                    set={window.find}
                    label="Find by receipt number"
                />
                <Button icon={Download} disabled={!items.length} onClick={download}>
                    Save as spreadsheet
                </Button>
            </div>
            <Problem>{list.error}</Problem>
            {!list.data && !list.error && <Loading />}
            {list.data && !items.length && (
                <Empty icon={Inbox} title="No messages here">
                    Messages arrive when visitors send one of your published forms.
                </Empty>
            )}
            <div className="k-list">
                {items.map((item) => (
                    <button
                        type="button"
                        className="k-row"
                        key={item.id}
                        aria-label={"Read message from " + nameOf(item.form)}
                        onClick={() => open(item)}
                    >
                        <Mail size={16} />
                        <span>
                            <strong>
                                {Object.values(item.body.fields || {})
                                    .filter((value) => typeof value === "string" && value)
                                    .slice(0, 2)
                                    .join(" · ") || nameOf(item.form)}
                            </strong>
                            <small>
                                {nameOf(item.form)} · {ago(item.created_at, zone)}
                            </small>
                        </span>
                        <Pill tone={{ new: "live", reviewed: "wait" }[item.status as string]}>
                            {states[item.status] || "New"}
                        </Pill>
                    </button>
                ))}
            </div>
            <Pager data={list.data} turn={window.turn} />
            {opened && (
                <Message
                    item={opened}
                    changed={(next) => {
                        open(next);
                        list.reload();
                    }}
                    close={() => open(null)}
                />
            )}
        </>
    );
}

function Message({
    item,
    changed,
    close,
}: {
    item: Data;
    changed: (item: Data) => void;
    close: () => void;
}) {
    const { base, zone } = useStudio();
    const form = useQuery(base + "form-definitions/" + item.form + "/draft");
    const { busy, error, run } = useAction();
    const fields: Data[] = form.data?.document.fields || [];
    return (
        <Dialog
            title={form.data?.name || "Message"}
            text={showDate(item.created_at, zone)}
            size="side"
            close={close}
            foot={Object.entries(states)
                .filter(([key]) => key !== item.status)
                .map(([key, name]) => (
                    <Button
                        key={key}
                        busy={busy}
                        kind={key === "closed" ? "primary" : ""}
                        onClick={() =>
                            run(async () => {
                                const next = await api(
                                    base + "submissions/" + item.id,
                                    "PATCH",
                                    { status: key },
                                    item.etag,
                                );
                                changed({ ...item, ...next });
                            })
                        }
                    >
                        {"Mark as " + name.toLowerCase()}
                    </Button>
                ))}
        >
            <Problem>{error}</Problem>
            <dl className="k-facts wide">
                {Object.entries(item.body.fields || {}).map(([key, value]) => (
                    <div key={key}>
                        <dt>{fields.find((field) => field.key === key)?.label?.en || key}</dt>
                        <dd dir="auto">{answer(value)}</dd>
                    </div>
                ))}
            </dl>
            <dl className="k-facts">
                <div>
                    <dt>Status</dt>
                    <dd>{states[item.status]}</dd>
                </div>
                <div>
                    <dt>Consent</dt>
                    <dd>{item.body.consent ? "Given" : "Not asked or not recorded"}</dd>
                </div>
                <div>
                    <dt>Deleted by itself on</dt>
                    <dd>{showDate(item.expires, zone)}</dd>
                </div>
                <div>
                    <dt>Receipt</dt>
                    <dd>{item.id}</dd>
                </div>
            </dl>
        </Dialog>
    );
}
