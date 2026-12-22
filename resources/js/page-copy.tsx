import { useChoices } from "./choices";
import { useEffect, useState } from "react";
import { api, type Data } from "./model";

function Replacement({ resource, id, target }: Data) {
    const [selected, select] = useState<Data>();
    const { items, controls } = useChoices(
        "brands/" +
            target +
            "/" +
            resource.kind +
            "?" +
            new URLSearchParams(resource.filter),
        "matching " + resource.kind,
    );
    return (
        <fieldset>
            <legend>
                Replace {resource.kind} · {resource.name}
            </legend>
            {controls}
            <label>
                Replacement for {resource.name}
                <select
                    name={id}
                    required
                    value={selected?.id ?? ""}
                    onChange={(e) =>
                        select(items.find((x) => x.id === e.target.value))
                    }
                >
                    <option value="">Choose a replacement</option>
                    {selected && !items.some((x) => x.id === selected.id) && (
                        <option value={selected.id}>{selected.name}</option>
                    )}
                    {items.map((x) => (
                        <option key={x.id} value={x.id}>
                            {x.name}
                        </option>
                    ))}
                </select>
            </label>
        </fieldset>
    );
}

export function PageCopy({ source, brands, done }: Data) {
    const [target, choose] = useState(source.brand);
    const [detach, unlink] = useState(false);
    const [preview, review] = useState<Data | null>(null);
    const [error, report] = useState("");
    const [saving, save] = useState(false);
    const [attempt, reload] = useState(0);
    const cross = target !== source.brand;
    const path = "brands/" + target + "/pages/";
    const input = {
        windowed: true,
        source_brand: source.brand,
        source_id: source.id,
        detach: cross || detach,
    };
    useEffect(() => {
        let active = true;
        report("");
        review(null);
        api(path + "copy-review", "POST", input)
            .then((data) => {
                if (active) review({ ...data, key: crypto.randomUUID() });
            })
            .catch((e) => {
                if (active) report(String(e));
            });
        return () => {
            active = false;
        };
    }, [target, detach, attempt, source.id]);
    return (
        <form
            onSubmit={async (e) => {
                e.preventDefault();
                if (!preview || saving) return;
                const data = new FormData(e.currentTarget);
                save(true);
                try {
                    await api(
                        path + "copies",
                        "POST",
                        {
                            ...input,
                            name: data.get("name"),
                            review_token: preview.review_token,
                            retain: data.getAll("retain"),
                            resources: Object.fromEntries(
                                Object.keys(preview.resources).map((id) => [
                                    id,
                                    data.get(id),
                                ]),
                            ),
                        },
                        preview.etag,
                        preview.key,
                    );
                    done(target);
                } catch (e) {
                    report(String(e));
                    save(false);
                }
            }}
        >
            <h2>Copy page as draft</h2>
            <label>
                Name
                <input
                    name="name"
                    required
                    maxLength={120}
                    defaultValue={source.name + " copy"}
                />
            </label>
            <label>
                Destination brand
                <select
                    value={target}
                    disabled={saving}
                    onChange={(e) => choose(e.target.value)}
                >
                    {brands
                        .filter(
                            (b: Data) =>
                                ["Owner", "Administrator", "Editor"].includes(
                                    b.role,
                                ) || b.also_editor,
                        )
                        .map((b: Data) => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                </select>
            </label>
            {cross ? (
                <p>
                    The new draft uses the destination brand’s theme and default
                    footer. Shared modules become independent copies.
                </p>
            ) : (
                <label>
                    Shared modules
                    <select
                        value={detach ? "copy" : "link"}
                        disabled={saving}
                        onChange={(e) => unlink(e.target.value === "copy")}
                    >
                        <option value="link">Keep links and pins</option>
                        <option value="copy">Make independent copies</option>
                    </select>
                </label>
            )}
            {(cross || detach) && (
                <small>
                    Copies use the published module, its pinned version or the
                    draft if unpublished.
                </small>
            )}
            {error && (
                <p role="alert">
                    {error}{" "}
                    <button type="button" onClick={() => reload(attempt + 1)}>
                        Refresh review
                    </button>
                </p>
            )}
            {!preview && !error && <p role="status">Reviewing references…</p>}
            {preview && (
                <div key={preview.key}>
                    {Object.keys(preview.urls).length > 0 && (
                        <fieldset>
                            <legend>Review source links</legend>
                            <p>
                                Check each link to keep it. Resolve any missing
                                destinations before publishing.
                            </p>
                            {Object.entries(preview.urls).map(([key, url]) => (
                                <label
                                    key={key}
                                    style={{ overflowWrap: "anywhere" }}
                                >
                                    <input
                                        type="checkbox"
                                        name="retain"
                                        value={key}
                                    />
                                    Keep {String(url)}
                                </label>
                            ))}
                        </fieldset>
                    )}
                    {Object.entries(preview.resources).map(([id, resource]) => (
                        <Replacement
                            key={id}
                            target={target}
                            id={id}
                            resource={resource}
                        />
                    ))}
                </div>
            )}
            <button className="primary" disabled={!preview || saving}>
                {saving ? "Copying…" : "Create draft"}
            </button>
        </form>
    );
}
