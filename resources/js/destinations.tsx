import { Fields, Select } from "./fields";
import { api, type Data } from "./model";
import { useState } from "react";

function Check({ action, base }: Data) {
    const [result, show] = useState<Data>();
    const [busy, wait] = useState(false);
    async function check() {
        wait(true);
        try {
            const { state, detail } = await api(
                base + "destinations/check",
                "POST",
                action,
            );
            show({ action, message: state + " · " + detail });
        } catch (error) {
            show({ action, message: String(error) });
        } finally {
            wait(false);
        }
    }
    return (
        <>
            <button type="button" disabled={busy} onClick={check}>
                Check destination
            </button>
            <p role="status">
                {busy
                    ? "Checking…"
                    : result &&
                        JSON.stringify(result.action) === JSON.stringify(action)
                      ? result.message
                      : "Local check only. No navigation, downloads or requests to the destination."}
            </p>
        </>
    );
}

const types = [
    { id: "open_url", name: "HTTPS link" },
    { id: "open_page", name: "Brand page" },
    { id: "telegram", name: "Telegram" },
    { id: "scroll_to", name: "Scroll to section" },
    { id: "open_dialog", name: "Open dialog" },
    { id: "download", name: "Download media" },
];

export function Destinations({ actions, set, ctx, inline }: Data) {
    return (
        <>
            {!inline && (
                <>
                    <p>
                        Save named actions here, then review the destination
                        release before publishing it.
                    </p>
                    <details>
                        <summary>Where destinations are used</summary>
                        <p>
                            Draft references include followed modules, datasets,
                            registry aliases and footers. Current release
                            actions are listed, including pinned pages. Refresh
                            the list after editing a consumer.
                        </p>
                        {ctx.inventory ? (
                            Object.entries<Data[]>(ctx.inventory.uses).map(
                                ([key, rows]) => (
                                    <div key={key}>
                                        <strong>
                                            {key}{" "}
                                            {actions.some(
                                                (a: Data) => a.id === key,
                                            )
                                                ? ""
                                                : "· missing from draft"}
                                        </strong>
                                        <ul>
                                            {rows.map((row) => (
                                                <li key={row.state + row.id}>
                                                    {row.state}
                                                    {row.indirect
                                                        ? " (indirect)"
                                                        : ""}{" "}
                                                    · {row.kind} · {row.name} ·{" "}
                                                    {row.id}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ),
                            )
                        ) : (
                            <p role="alert">Consumer list unavailable.</p>
                        )}
                        {ctx.inventory &&
                            !Object.keys(ctx.inventory.uses).length && (
                                <p>No current destination references found.</p>
                            )}
                        {Object.entries<Data[]>(
                            ctx.inventory?.retained || {},
                        ).map(([key, rows]) => (
                            <div key={"pin-" + key}>
                                <strong>
                                    {key} · retained with pinned modules
                                </strong>
                                <p>
                                    These references keep their published
                                    destination when the registry changes.
                                </p>
                                <ul>
                                    {rows.map((row) => (
                                        <li
                                            key={
                                                row.state +
                                                row.id +
                                                row.revision
                                            }
                                        >
                                            {row.state} · {row.kind} ·{" "}
                                            {row.name} · {row.id} · module{" "}
                                            {row.module} · revision{" "}
                                            {row.revision}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </details>
                </>
            )}{" "}
            {actions.map((a: Data, i: number) => {
                const replace = (next: Data) =>
                    set(
                        actions.map((o: Data, j: number) =>
                            j === i ? next : o,
                        ),
                    );
                const payload = a.payload || {};
                const update = (key: string, value: string) =>
                    replace({
                        ...a,
                        payload: { ...payload, [key]: value || undefined },
                    });
                const text = (key: string, title: string) => (
                    <label>
                        {title}
                        <input
                            data-field={"actions." + i + ".payload." + key}
                            value={payload[key] ?? ""}
                            onChange={(e) => update(key, e.target.value)}
                        />
                    </label>
                );
                const local = ["open_dialog", "scroll_to"].includes(a.type);
                const asset = ctx.media.find(
                    (m: Data) => m.id === payload.asset_id,
                );
                return (
                    <fieldset key={i} data-field={"actions." + i}>
                        <legend>
                            Destination {i + 1} ·{" "}
                            {ctx.inventory
                                ? (Object.hasOwn(ctx.inventory.uses, a.id)
                                      ? ctx.inventory.uses[a.id].length
                                      : 0) + " references"
                                : "Usage unknown"}
                        </legend>
                        <Fields
                            fields={[
                                {
                                    key: "idKey",
                                    type: "string",
                                    required: true,
                                },
                                {
                                    key: "label",
                                    type: "localized_string",
                                    required: true,
                                },
                            ]}
                            prefix={"actions." + i + "."}
                            v={{ idKey: a.id, label: a.label }}
                            ctx={ctx}
                            set={(v: Data) =>
                                replace({ ...a, id: v.idKey, label: v.label })
                            }
                        />
                        <Select
                            path={"actions." + i + ".type"}
                            title="Destination type"
                            items={types}
                            value={a.type}
                            onChange={(type: string) => {
                                if (!type || type === a.type) return;
                                replace({
                                    id: a.id,
                                    label: a.label,
                                    type,
                                    target: [
                                        "scroll_to",
                                        "open_dialog",
                                    ].includes(type)
                                        ? "embed"
                                        : "new_tab",
                                    payload: {},
                                });
                            }}
                        />
                        {!types.some((t) => t.id === a.type) && (
                            <p>
                                Existing {a.type} action. Review structured
                                fields before replacing it. Native host actions
                                require an approved adapter.
                            </p>
                        )}
                        {a.type === "open_url" && text("url", "Url * (HTTPS)")}
                        {a.type === "telegram" && (
                            <>
                                {text(
                                    "username",
                                    "Telegram username without @",
                                )}
                                {text("start", "Optional start parameter")}
                            </>
                        )}
                        {a.type === "open_page" && (
                            <>
                                {ctx.pagesSearch}
                                <Select
                                    path={
                                        "actions." +
                                        i +
                                        ".payload.page_public_id"
                                    }
                                    title="Brand page"
                                    items={ctx.pages.filter(
                                        (p: Data) => !p.archived && !p.disabled,
                                    )}
                                    value={payload.page_public_id}
                                    onChange={(id: string) =>
                                        update("page_public_id", id)
                                    }
                                />
                                <Select
                                    path={"actions." + i + ".payload.locale"}
                                    title="Page language (blank follows reader)"
                                    items={["en", "am"]}
                                    value={payload.locale}
                                    onChange={(lang: string) =>
                                        update("locale", lang)
                                    }
                                />
                            </>
                        )}
                        {local &&
                            text(
                                "node_id",
                                a.type === "open_dialog"
                                    ? "Dialog node ID"
                                    : "Section node ID",
                            )}
                        {a.type === "download" && (
                            <>
                                {ctx.files.controls}
                                <Select
                                    path={"actions." + i + ".payload.asset_id"}
                                    title="Ready media"
                                    items={ctx.media.filter(
                                        (m: Data) => m.state === "ready",
                                    )}
                                    value={payload.asset_id}
                                    onChange={(id: string) =>
                                        replace({
                                            ...a,
                                            payload: { asset_id: id },
                                        })
                                    }
                                />
                                <Select
                                    path={
                                        "actions." + i + ".payload.variant_id"
                                    }
                                    title="Download variant"
                                    items={(asset?.variants || []).map(
                                        (v: Data) => ({
                                            id: asset.id + "_" + v.file,
                                            name: [
                                                v.width && v.height
                                                    ? v.width + " × " + v.height
                                                    : "File",
                                                v.file,
                                            ].join(" · "),
                                        }),
                                    )}
                                    value={payload.variant_id}
                                    onChange={(id: string) =>
                                        update("variant_id", id)
                                    }
                                />
                                {text("filename", "Optional filename")}
                            </>
                        )}
                        {!local && types.some((t) => t.id === a.type) && (
                            <Select
                                path={"actions." + i + ".target"}
                                title="Open in"
                                items={[
                                    { id: "new_tab", name: "New tab" },
                                    { id: "embed", name: "Current frame" },
                                    ...(a.target === "host"
                                        ? [
                                              {
                                                  id: "host",
                                                  name: "Existing host target",
                                              },
                                          ]
                                        : []),
                                ]}
                                value={a.target}
                                onChange={(target: string) =>
                                    replace({
                                        ...a,
                                        target: target || "new_tab",
                                    })
                                }
                            />
                        )}
                        <Check action={a} base={ctx.base} />
                        <button
                            type="button"
                            onClick={() =>
                                set(
                                    actions.filter(
                                        (_: Data, j: number) => i !== j,
                                    ),
                                )
                            }
                        >
                            Remove
                        </button>
                    </fieldset>
                );
            })}
            <button
                type="button"
                disabled={actions.length >= (inline ? 50 : 100)}
                onClick={() =>
                    set([
                        ...actions,
                        {
                            id: "",
                            type: "open_url",
                            target: "new_tab",
                            label: {},
                            payload: { url: "" },
                        },
                    ])
                }
            >
                Add destination
            </button>
        </>
    );
}
