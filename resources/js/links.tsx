import { useState } from "react";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { api, label, UNLINKED, type Data } from "./model";
import { isShort } from "./site-links";
import { AddressField } from "./studio/address";
import { Button, Dialog, Pill, Problem } from "./studio/ui";

const types = [
    { id: "open_url", name: "A website address" },
    { id: "open_page", name: "Another page of this brand" },
    { id: "telegram", name: "Telegram" },
    { id: "scroll_to", name: "A section on the same page" },
    { id: "open_dialog", name: "A pop-up on the same page" },
    { id: "download", name: "A file to download" },
];
const local = ["scroll_to", "open_dialog"];

export const linkName = (link: Data) => link.label?.en || link.id;

/** One line that says where a link goes. */
export function linkTarget(link: Data, pages: Data[] = []): string {
    const p = link.payload || {};
    switch (link.type) {
        case "open_url":
            return (p.url || "").replace(/^https:\/\//, "") || "No address yet";
        case "open_page":
            return pages.find((page) => page.id === p.page_public_id)?.name || "A page";
        case "telegram":
            return p.username ? "@" + p.username : "Telegram";
        case "brand_destination":
            return "Shared link “" + p.destination_key + "”";
        default:
            return types.find((type) => type.id === link.type)?.name || label(link.type);
    }
}

const blankLink = (id: string): Data => ({
    id,
    type: "open_url",
    target: "new_tab",
    label: {},
    payload: { url: "" },
});

/** A readable, unused key made from the name: "Deposit now" becomes deposit-now. */
export function linkKey(name: string, used: string[]): string {
    const base =
        name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 60) || "link";
    let key = base;
    for (let i = 2; used.includes(key); i++) key = base + "-" + i;
    return key;
}

function LinkForm({ link, set, ctx }: { link: Data; set: (next: Data) => void; ctx: Data }) {
    const [result, show] = useState<{ link: Data; text: string } | null>(null);
    const [busy, wait] = useState(false);
    const p = link.payload || {};
    const put = (key: string, value?: string) => {
        const payload = { ...p, [key]: value };
        if (!value) delete payload[key];
        set({ ...link, payload });
    };
    const field = (key: string, title: string, extra: Data = {}) => (
        <label data-field={"payload." + key}>
            {title}
            <input
                value={p[key] ?? ""}
                onChange={(event) => put(key, event.target.value.trim())}
                {...extra}
            />
        </label>
    );
    const sections: Data[] = (ctx.all || []).filter(
        ({ n }: Data) => link.type === "scroll_to" || n.type_key === "popup",
    );
    const asset = ctx.media?.find((item: Data) => item.id === p.asset_id);
    const known = types.some((type) => type.id === link.type);
    return (
        <>
            <label data-field="label">
                Name
                <input
                    value={link.label?.en ?? ""}
                    maxLength={120}
                    required
                    placeholder="Deposit now"
                    onChange={(event) =>
                        set({
                            ...link,
                            label: event.target.value ? { en: event.target.value } : {},
                        })
                    }
                />
            </label>
            <label data-field="type">
                Opens
                <select
                    value={link.type}
                    onChange={(event) =>
                        set({
                            id: link.id,
                            label: link.label,
                            type: event.target.value,
                            target: local.includes(event.target.value) ? "embed" : "new_tab",
                            payload: {},
                        })
                    }
                >
                    {!known && <option value={link.type}>{label(link.type)}</option>}
                    {types.map((type) => (
                        <option key={type.id} value={type.id}>
                            {type.name}
                        </option>
                    ))}
                </select>
            </label>
            {link.type === "open_url" && (
                <AddressField
                    title="Address"
                    field="payload.url"
                    value={p.url ?? ""}
                    onChange={(url) => put("url", url)}
                />
            )}
            {link.type === "telegram" && (
                <>
                    {field("username", "Telegram name, without @")}
                    {field("start", "Start value for a bot (optional)")}
                </>
            )}
            {link.type === "open_page" && (
                <>
                    {ctx.pagesSearch}
                    <label data-field="payload.page_public_id">
                        Page
                        <select
                            value={p.page_public_id || ""}
                            onChange={(event) => put("page_public_id", event.target.value)}
                        >
                            <option value="">Choose a page</option>
                            {ctx.pages
                                .filter((page: Data) => !page.archived && !page.disabled)
                                .map((page: Data) => (
                                    <option key={page.id} value={page.id}>
                                        {page.name}
                                    </option>
                                ))}
                        </select>
                    </label>
                </>
            )}
            {local.includes(link.type) &&
                (sections.length ? (
                    <label data-field="payload.node_id">
                        {link.type === "scroll_to" ? "Section" : "Pop-up"}
                        <select
                            value={p.node_id || ""}
                            onChange={(event) => put("node_id", event.target.value)}
                        >
                            <option value="">Choose…</option>
                            {sections.map(({ n }: Data, i: number) => (
                                <option key={n.id} value={n.id}>
                                    {i + 1}. {label(n.type_key || n.kind)}
                                </option>
                            ))}
                        </select>
                    </label>
                ) : (
                    field("node_id", link.type === "scroll_to" ? "Section ID" : "Pop-up ID")
                ))}
            {link.type === "download" && (
                <>
                    {ctx.files?.controls}
                    <label data-field="payload.asset_id">
                        File
                        <select
                            value={p.asset_id || ""}
                            onChange={(event) =>
                                set({
                                    ...link,
                                    payload: event.target.value
                                        ? { asset_id: event.target.value }
                                        : {},
                                })
                            }
                        >
                            <option value="">Choose a file</option>
                            {(ctx.media || [])
                                .filter((item: Data) => item.state === "ready")
                                .map((item: Data) => (
                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                    </option>
                                ))}
                        </select>
                    </label>
                    {asset && (
                        <label data-field="payload.variant_id">
                            Size
                            <select
                                value={p.variant_id || ""}
                                onChange={(event) => put("variant_id", event.target.value)}
                            >
                                <option value="">Choose a size</option>
                                {asset.variants.map((item: Data) => (
                                    <option key={item.file} value={asset.id + "_" + item.file}>
                                        {item.width ? item.width + " × " + item.height : "File"}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {field("filename", "File name for the visitor (optional)")}
                </>
            )}
            {/* A short link always stays in the tab of the website. */}
            {known && !local.includes(link.type) && !isShort(p.url) && (
                <label data-field="target">
                    Open in
                    <select
                        value={link.target || "new_tab"}
                        onChange={(event) => set({ ...link, target: event.target.value })}
                    >
                        <option value="new_tab">A new tab</option>
                        <option value="embed">The same place</option>
                        {link.target === "host" && <option value="host">The host website</option>}
                    </select>
                </label>
            )}
            <div className="k-inline">
                <Button
                    busy={busy}
                    onClick={async () => {
                        wait(true);
                        try {
                            const answer = await api(
                                ctx.base + "destinations/check",
                                "POST",
                                // A new link gets its key and its name only when it is saved.
                                {
                                    ...link,
                                    id: link.id || "new",
                                    label: link.label?.en ? link.label : { en: "New" },
                                },
                            );
                            show({ link, text: answer.detail });
                        } catch (error) {
                            show({ link, text: (error as Error).message });
                        } finally {
                            wait(false);
                        }
                    }}
                >
                    Check link
                </Button>
                {result?.link === link && <span role="status">{result.text}</span>}
            </div>
        </>
    );
}

/** Edit one link in a window. Nothing changes until it is saved. */
export function LinkDialog({
    link: initial,
    used,
    ctx,
    save,
    remove,
    close,
}: {
    link?: Data;
    used: string[];
    ctx: Data;
    save: (link: Data) => void;
    remove?: () => void;
    close: () => void;
}) {
    const [link, set] = useState<Data>(() => structuredClone(initial) || blankLink(""));
    return (
        <Dialog
            title={initial ? "Edit link" : "New link"}
            close={close}
            foot={
                <>
                    {remove && (
                        <Button kind="danger" icon={Trash2} onClick={remove}>
                            Remove
                        </Button>
                    )}
                    <Button type="submit" form="k-link-form" kind="primary">
                        {initial ? "Save link" : "Add link"}
                    </Button>
                </>
            }
        >
            <form
                id="k-link-form"
                className="k-form"
                onSubmit={(event) => {
                    // React sends this event through the page editor behind the window.
                    event.preventDefault();
                    event.stopPropagation();
                    save(link.id ? link : { ...link, id: linkKey(linkName(link), used) });
                }}
            >
                <LinkForm link={link} set={set} ctx={ctx} />
            </form>
        </Dialog>
    );
}

/** The link of a button or picture: choose an existing one or make one here. */
export function LinkField({
    title,
    value,
    actions,
    ctx,
    onChange,
}: {
    title: string;
    value?: string;
    actions: Data[];
    ctx: Data;
    onChange: (id?: string) => void;
}) {
    const [dialog, show] = useState<"" | "new" | "edit">("");
    const own: Data[] = ctx.node?.actions || [];
    const mine = own.find((link) => link.id === value);
    const shared = actions.filter((link) => !own.some((item) => item.id === link.id));
    return (
        <div className="k-link-field">
            <label>
                {title}
                <select
                    value={value === UNLINKED ? "" : value || ""}
                    onChange={(event) => onChange(event.target.value || undefined)}
                >
                    <option value="">{value === UNLINKED ? "Choose a link" : "No link"}</option>
                    {value &&
                        value !== UNLINKED && !actions.some((link) => link.id === value) && (
                        <option value={value}>Missing link: {value}</option>
                    )}
                    {own.length > 0 && (
                        <optgroup label="In this section">
                            {own.map((link) => (
                                <option key={link.id} value={link.id}>
                                    {linkName(link)}
                                </option>
                            ))}
                        </optgroup>
                    )}
                    {shared.length > 0 && (
                        <optgroup label="Shared links">
                            {shared.map((link) => (
                                <option key={link.id} value={link.id}>
                                    {linkName(link)}
                                </option>
                            ))}
                        </optgroup>
                    )}
                </select>
            </label>
            {ctx.putAction && (
                <div className="k-inline">
                    {mine && (
                        <Button icon={Pencil} onClick={() => show("edit")}>
                            Edit
                        </Button>
                    )}
                    <Button icon={Plus} onClick={() => show("new")}>
                        New link
                    </Button>
                </div>
            )}
            {dialog && (
                <LinkDialog
                    link={dialog === "edit" ? mine : undefined}
                    used={actions.map((link) => link.id)}
                    ctx={ctx}
                    close={() => show("")}
                    save={(link) => {
                        show("");
                        // The section stores the link and the field in one step.
                        ctx.putAction(link);
                        onChange(link.id);
                    }}
                />
            )}
        </div>
    );
}

/** All links of a section or of the brand. */
export function LinkList({
    actions,
    set,
    ctx,
    uses,
}: {
    actions: Data[];
    set: (actions: Data[]) => void;
    ctx: Data;
    /** Where each link is used, when that is known. */
    uses?: Record<string, Data[]>;
}) {
    const [dialog, show] = useState<{ at?: number } | null>(null);
    const limit = uses ? 100 : 50;
    const missing = uses
        ? Object.keys(uses).filter((key) => key !== UNLINKED && !actions.some((link) => link.id === key))
        : [];
    return (
        <div className="k-links">
            {missing.length > 0 && (
                <Problem>
                    Pages use {missing.length > 1 ? "links" : "a link"} that{" "}
                    {missing.length > 1 ? "do" : "does"} not exist here: {missing.join(", ")}. Add{" "}
                    {missing.length > 1 ? "them" : "it"} with the same key, or choose another link
                    on the page.
                </Problem>
            )}
            {actions.map((link, i) => (
                <div className="k-row" key={link.id || i} data-field={"actions." + i}>
                    <Link2 size={16} />
                    <span>
                        <strong>{linkName(link)}</strong>
                        <small>{linkTarget(link, ctx.pages)}</small>
                    </span>
                    {uses && (
                        <Pill>
                            {uses[link.id]?.length
                                ? "Used on " +
                                  [...new Set(uses[link.id].map((row) => row.name))].join(", ")
                                : "Not used"}
                        </Pill>
                    )}
                    <Button icon={Pencil} onClick={() => show({ at: i })}>
                        Edit
                    </Button>
                </div>
            ))}
            {!actions.length && <p>No links yet.</p>}
            <div className="k-inline">
                <Button icon={Plus} disabled={actions.length >= limit} onClick={() => show({})}>
                    New link
                </Button>
                {missing.map((key) => (
                    <Button key={key} onClick={() => set([...actions, { ...blankLink(key), label: { en: label(key) } }])}>
                        Add “{key}”
                    </Button>
                ))}
            </div>
            {dialog && (
                <LinkDialog
                    link={dialog.at === undefined ? undefined : actions[dialog.at]}
                    used={actions.map((link) => link.id)}
                    ctx={ctx}
                    close={() => show(null)}
                    remove={
                        dialog.at === undefined
                            ? undefined
                            : () => {
                                  show(null);
                                  set(actions.filter((_, i) => i !== dialog.at));
                              }
                    }
                    save={(link) => {
                        show(null);
                        set(
                            dialog.at === undefined
                                ? [...actions, link]
                                : actions.map((old, i) => (i === dialog.at ? link : old)),
                        );
                    }}
                />
            )}
        </div>
    );
}
