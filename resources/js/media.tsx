import { useState, useEffect, useRef } from "react";
import { api, type Data } from "./model";

export function MediaChoices({ ctx, title, video, value, onChange }: Data) {
    const [search, filter] = useState(""),
        [feedback, set] = useState(""),
        [busy, pending] = useState(false);
    const active = useRef(true);
    useEffect(() => {
        active.current = true;
        return () => {
            active.current = false;
        };
    }, []);
    const list = ctx.media.filter(
        (m: Data) =>
            m.state === "ready" &&
            (video ? m.mime === "video/mp4" : m.mime.startsWith("image/")) &&
            (m.id === value ||
                [m.name, m.metadata.folder, ...(m.metadata.tags || [])]
                    .join(" ")
                    .toLowerCase()
                    .includes(search.toLowerCase())),
    );
    const item = list.find((m: Data) => m.id === value);
    async function upload(file: File) {
        pending(true);
        try {
            const data = new FormData();
            data.append("file", file);
            set("Transferring file…");
            const { id } = await api(ctx.base + "media/uploads", "POST", data);
            set("Processing media…");
            for (let i = 0; i < 45 && active.current; i++) {
                await new Promise((r) => setTimeout(r, 1500));
                if (!active.current) return;
                const assets = await api(ctx.base + "media");
                const result = assets.find((x: Data) => x.id === id);
                if (result?.state === "ready") {
                    ctx.setMedia(assets);
                    filter("");
                    set("Ready. Select " + result.name + " from the list.");
                    return;
                }
                if (result?.state === "failed")
                    throw Error(
                        "Failed to " + result.failed_step + ". Retry in Media.",
                    );
            }
            set("Check processing status in Media.");
        } catch (e) {
            set(String(e));
        } finally {
            pending(false);
        }
    }
    return (
        <>
            <label>
                {title}
                <select
                    value={value || ""}
                    onChange={(e) => onChange(e.target.value || undefined)}
                >
                    <option value="">Choose…</option>
                    {list.map((x: Data) => (
                        <option key={x.id} value={x.id}>
                            {x.name} · {x.width ?? x.variants.at(-1)?.width} ×{" "}
                            {x.height ?? x.variants.at(-1)?.height} ·{" "}
                            {Math.ceil(x.bytes / 1024)} KiB · {x.usage_count}{" "}
                            drafts
                        </option>
                    ))}
                </select>
            </label>
            <details>
                <summary>Find or upload {video ? "video" : "image"}</summary>
                <label>
                    Search files, folders and tags
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => filter(e.target.value)}
                    />
                </label>
                {item && !video && (
                    <img
                        alt={item.name}
                        width={96}
                        src={"/media/" + item.id + "/" + item.variants[0].file}
                    />
                )}
                <label>
                    Upload file
                    <input
                        type="file"
                        disabled={busy}
                        accept={
                            video
                                ? "video/mp4"
                                : ".png,.jpg,.jpeg,.avif,.webp,.svg"
                        }
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) upload(f);
                            e.target.value = "";
                        }}
                    />
                </label>
                <p role="status">{feedback}</p>
            </details>
        </>
    );
}

export function MediaMetadata({ asset, path, save }: Data) {
    const m = asset.metadata;
    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const tags = [
                    ...new Set(
                        String(form.get("tags"))
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                    ),
                ];
                const body: Data = {
                    rights: form.get("rights"),
                    folder: form.get("folder"),
                    tags,
                };
                if (asset.mime.startsWith("image/")) {
                    const alt = Object.fromEntries(
                        ["en", "am"]
                            .map((k) => [k, form.get(k)])
                            .filter(([, v]) => v),
                    );
                    if (Object.keys(alt).length) body.alt = alt;
                    body.focal_point = {
                        x: Number(form.get("x")),
                        y: Number(form.get("y")),
                    };
                    if (form.has("linked")) {
                        if (
                            !confirm(
                                "Apply alt text and focal position to all linked drafts? Published revisions stay unchanged.",
                            )
                        )
                            return;
                        body.replacement_scope = "linked_uses";
                    }
                }
                save(() =>
                    api(path, "PATCH", body, '"v' + asset.version + '"'),
                );
            }}
        >
            <h2>{asset.name}</h2>
            <p>
                {asset.mime} · {asset.bytes} bytes · {asset.usage_count} drafts
            </p>
            <label>
                Folder
                <input name="folder" maxLength={120} defaultValue={m.folder} />
            </label>
            <label>
                Tags separated by commas
                <input name="tags" defaultValue={m.tags?.join(", ")} />
            </label>
            <label>
                Rights and attribution
                <textarea
                    name="rights"
                    maxLength={1000}
                    defaultValue={m.rights}
                />
            </label>
            {asset.mime.startsWith("image/") && (
                <>
                    {["en", "am"].map((lang) => (
                        <label key={lang}>
                            Alt text · {lang}
                            <input
                                name={lang}
                                maxLength={250}
                                defaultValue={m.alt?.[lang]}
                            />
                        </label>
                    ))}
                    {["x", "y"].map((axis) => (
                        <label key={axis}>
                            Focal {axis}
                            <input
                                type="number"
                                min={0}
                                max={1}
                                step={0.01}
                                required
                                name={axis}
                                defaultValue={m.focal_point?.[axis] ?? 0.5}
                            />
                        </label>
                    ))}
                    <label>
                        <input type="checkbox" name="linked" />
                        Also update linked drafts
                    </label>
                </>
            )}
            <button className="primary">Save details</button>
        </form>
    );
}
