import { useEffect, useState } from "react";
import { api, type Data } from "./model";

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
                    {Object.keys(preview.resources).map((id) => {
                        const resource = preview.resources[id];
                        return (
                            <label key={id}>
                                Replace {resource.kind} · {resource.name}
                                <select name={id} required defaultValue="">
                                    <option value="">
                                        {resource.choices.length
                                            ? "Choose a replacement"
                                            : "Create a matching resource in this brand first"}
                                    </option>
                                    {resource.choices.map((x: Data) => (
                                        <option value={x.id} key={x.id}>
                                            {x.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        );
                    })}
                </div>
            )}
            <button className="primary" disabled={!preview || saving}>
                {saving ? "Copying…" : "Create draft"}
            </button>
        </form>
    );
}
