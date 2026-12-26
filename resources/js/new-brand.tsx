import { accountUrl } from "./account-context";
import { useEffect, useState } from "react";
import { api, label, uid, type Data } from "./model";

export function NewBrand({ session }: Data) {
    const [workspace, setWorkspace] = useState(session.workspaces[0]?.id || "");
    const [source, setSource] = useState("");
    const [review, setReview] = useState<Data | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [retain, setRetain] = useState(false);
    const [requestId, setRequestId] = useState(uid);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    function resetReview() {
        setReview(null);
        setSelected([]);
        setRetain(false);
        setError("");
        setRequestId(uid());
    }
    useEffect(() => {
        if (!source) return;
        let active = true;
        api("brands/clone-review", "POST", { workspace, clone: source }).then(
            (result) => {
                if (active) setReview(result);
            },
            (e) => {
                if (active) setError(e.message);
            },
        );
        return () => {
            active = false;
        };
    }, [workspace, source, requestId]);
    const items: Record<string, Data> = review?.items || {};
    const ordered = Object.keys(items).sort(
        (a, b) =>
            items[a].kind.localeCompare(items[b].kind) ||
            items[a].name.localeCompare(items[b].name),
    );
    const available = ordered.filter((id) => !items[id].excluded);
    const links = [
        ...new Set<string>(selected.flatMap((id) => items[id]?.links || [])),
    ];
    function choose(ids: string[]) {
        setRetain(false);
        setSelected(ids);
    }
    function toggle(id: string, checked: boolean) {
        const next = new Set(selected);
        const queue = [id];
        while (queue.length) {
            const item = queue.pop()!;
            if (checked && !next.has(item)) {
                next.add(item);
                queue.push(...items[item].requires);
            } else if (!checked && next.delete(item)) {
                queue.push(
                    ...[...next].filter((key) =>
                        items[key].requires.includes(item),
                    ),
                );
            }
        }
        choose([...next]);
    }
    return (
        <form
            onSubmit={async (e) => {
                e.preventDefault();
                if (saving || (source && !review)) return;
                setSaving(true);
                setError("");
                try {
                    const name = new FormData(e.currentTarget).get("name");
                    const copy = source
                        ? {
                              clone: source,
                              review_token: review!.token,
                              include: selected,
                              retain_links: retain,
                          }
                        : {};
                    const b = await api(
                        "brands",
                        "POST",
                        { name, workspace, ...copy },
                        undefined,
                        requestId,
                    );
                    location.href = accountUrl(
                        "/admin/brands/" + b.id + "/pages",
                    );
                } catch (e) {
                    setError((e as Error).message);
                    setSaving(false);
                }
            }}
        >
            <h2>New brand</h2>
            <fieldset className="brand-review" disabled={saving}>
                <label>
                    Workspace
                    <select
                        name="workspace"
                        value={workspace}
                        onChange={(e) => {
                            setWorkspace(e.target.value);
                            setSource("");
                            resetReview();
                        }}
                    >
                        {session.workspaces.map((w: Data) => (
                            <option key={w.id} value={w.id}>
                                {w.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Brand name
                    <input name="name" maxLength={80} required />
                </label>
                <label>
                    Starting point
                    <select
                        name="clone"
                        value={source}
                        onChange={(e) => {
                            setSource(e.target.value);
                            resetReview();
                        }}
                    >
                        <option value="">Blank brand</option>
                        {session.brands
                            .filter(
                                (b: Data) =>
                                    b.role === "Owner" &&
                                    b.workspace === workspace,
                            )
                            .map((b: Data) => (
                                <option key={b.id} value={b.id}>
                                    Copy from {b.name}
                                </option>
                            ))}
                    </select>
                </label>
                {source && !review && !error && (
                    <p role="status">Loading source drafts…</p>
                )}
                {review && (
                    <>
                        <h3>Review independent drafts</h3>
                        <p>
                            The new brand starts with this theme and languages (
                            {review.locales.join(", ")}). It has no staff
                            assignments, domains, integrations, schedules,
                            submissions or publications.
                        </p>
                        <details>
                            <summary>Theme settings</summary>
                            {Object.entries<string>(review.theme.colors).map(
                                ([token, color]) => (
                                    <div key={token}>
                                        <span
                                            className="swatch"
                                            style={{ backgroundColor: color }}
                                        />
                                        {label(token)} {color}
                                    </div>
                                ),
                            )}
                            <p>
                                {review.theme.font_family.join(", ")} ·{" "}
                                {review.theme.max_content_width_px} px
                            </p>
                        </details>
                        <p>
                            Selecting a draft adds its dependencies. Removing a
                            dependency also removes drafts that need it. Pinned
                            modules will follow the new module. Drafts with
                            unavailable media, forms or data connections cannot
                            be copied.
                        </p>
                        {available.length > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    choose(
                                        selected.length === available.length
                                            ? []
                                            : available,
                                    )
                                }
                            >
                                {selected.length === available.length
                                    ? "Clear selection"
                                    : "Select all available"}
                            </button>
                        )}
                        <p role="status">
                            {selected.length} of {available.length} available
                            items selected
                        </p>
                        <div className="copy-list">
                            {ordered.map((id) => {
                                const item = items[id];
                                return (
                                    <label key={id}>
                                        <input
                                            type="checkbox"
                                            disabled={item.excluded}
                                            checked={selected.includes(id)}
                                            onChange={(e) =>
                                                toggle(id, e.target.checked)
                                            }
                                        />
                                        <span>
                                            {item.name} · {label(item.kind)} · v
                                            {item.version}
                                            {item.bytes != null && (
                                                <small>
                                                    {Math.ceil(
                                                        item.bytes / 1024,
                                                    )}{" "}
                                                    KB
                                                </small>
                                            )}
                                            {id ===
                                                review.default_footer_id && (
                                                <small>
                                                    Brand default footer
                                                </small>
                                            )}
                                            {item.excluded && (
                                                <small>Unavailable</small>
                                            )}
                                            {item.requires.length > 0 && (
                                                <small>
                                                    Requires{" "}
                                                    {item.requires
                                                        .map(
                                                            (ref: string) =>
                                                                items[ref]
                                                                    ?.name ||
                                                                "unavailable resource",
                                                        )
                                                        .join(", ")}
                                                </small>
                                            )}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                        {links.length > 0 && (
                            <>
                                <h3>External links</h3>
                                <ul>
                                    {links.map((link) => (
                                        <li key={link}>{link}</li>
                                    ))}
                                </ul>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={retain}
                                        onChange={(e) =>
                                            setRetain(e.target.checked)
                                        }
                                    />
                                    Keep these reviewed links
                                </label>
                            </>
                        )}
                        <p>
                            Destinations start empty. Check links, domains,
                            translations and provider access before publishing.
                        </p>
                    </>
                )}
                {source && (
                    <button type="button" onClick={resetReview}>
                        Refresh review
                    </button>
                )}
                {error && <p role="alert">{error}</p>}
                <button className="primary" disabled={!!source && !review}>
                    {saving ? "Creating…" : "Create brand"}
                </button>
            </fieldset>
        </form>
    );
}
