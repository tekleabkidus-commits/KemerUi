import { useEffect, useRef, useState } from "react";
import { FileVideo, ImagePlus, RotateCcw, Trash2, Upload } from "lucide-react";
import { useChoices } from "../choices";
import { isPicture, picture, size } from "../media";
import { api, type Data } from "../model";
import { useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import {
    Button,
    Dialog,
    Empty,
    Head,
    Loading,
    Pager,
    Pill,
    Problem,
    Search,
} from "./ui";

const bytes = (value: number) =>
    value > 1048576 ? (value / 1048576).toFixed(1) + " MB" : Math.ceil(value / 1024) + " KB";

export function Images() {
    const { base, can } = useStudio();
    const window = useWindow();
    const [waiting, wait] = useState(false);
    const list = useQuery(base + "media?" + window.query, waiting ? 2000 : 0);
    const [chosen, choose] = useState<Data | null>(null);
    const [over, setOver] = useState(false);
    const [problems, setProblems] = useState<string[]>([]);
    const [sending, send] = useState(0);
    const input = useRef<HTMLInputElement>(null);
    const items: Data[] = list.data?.items || [];
    const working = items.some((asset) => asset.state === "processing");
    useEffect(() => wait(working), [working]);
    async function add(files: File[]) {
        setProblems([]);
        for (const [i, file] of files.entries()) {
            send(files.length - i);
            const data = new FormData();
            data.append("file", file);
            try {
                await api(base + "media/uploads", "POST", data);
            } catch (reason) {
                setProblems((old) => [...old, file.name + ": " + (reason as Error).message]);
            }
        }
        send(0);
        list.reload();
    }
    return (
        <div
            className={"k-drop" + (over ? " over" : "")}
            onDragOver={(event) => {
                if (!can.edit || !event.dataTransfer.types.includes("Files")) return;
                event.preventDefault();
                setOver(true);
            }}
            onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(false);
            }}
            onDrop={(event) => {
                if (!can.edit) return;
                event.preventDefault();
                setOver(false);
                void add([...event.dataTransfer.files]);
            }}
        >
            <Head title="Images" text="Pictures, icons and videos for your pages. Drop files here.">
                {can.edit && (
                    <>
                        <input
                            ref={input}
                            type="file"
                            hidden
                            multiple
                            aria-label="Upload files"
                            accept=".png,.jpg,.jpeg,.webp,.avif,.svg,.mp4,.vtt"
                            onChange={(event) => {
                                void add([...(event.target.files || [])]);
                                event.target.value = "";
                            }}
                        />
                        <Button
                            kind="primary"
                            icon={Upload}
                            busy={sending > 0}
                            onClick={() => input.current?.click()}
                        >
                            {sending ? "Uploading " + sending + "…" : "Upload"}
                        </Button>
                    </>
                )}
            </Head>
            {problems.length > 0 && (
                <Problem>
                    {problems.map((text) => (
                        <p key={text}>{text}</p>
                    ))}
                </Problem>
            )}
            {(window.search || items.length > 0) && (
                <div className="k-toolbar">
                    <Search
                        value={window.search}
                        set={window.find}
                        label="Search by name, folder or tag"
                    />
                    <select
                        aria-label="Order"
                        value={window.sort}
                        onChange={(event) => window.order(event.target.value)}
                    >
                        <option value="recent">Newest</option>
                        <option value="name">Name</option>
                    </select>
                </div>
            )}
            <Problem>{list.error}</Problem>
            {!list.data && !list.error && <Loading />}
            {list.data && !items.length && (
                <Empty
                    icon={ImagePlus}
                    title={window.search ? "Nothing found" : "No images yet"}
                >
                    {window.search
                        ? "Try another word."
                        : "Upload PNG, JPG, WebP, AVIF or SVG pictures, MP4 videos and VTT subtitles."}
                </Empty>
            )}
            <div className="k-media-grid">
                {items.map((asset) => (
                    <button type="button" key={asset.id} onClick={() => choose(asset)}>
                        {asset.state !== "ready" ? (
                            <span className="k-media-blank">
                                <Pill tone={asset.state === "failed" ? "bad" : "wait"}>
                                    {asset.state === "failed" ? "Did not finish" : "Preparing…"}
                                </Pill>
                            </span>
                        ) : isPicture(asset) ? (
                            <img alt="" loading="lazy" src={picture(asset)} />
                        ) : (
                            <span className="k-media-blank">
                                <FileVideo size={28} />
                            </span>
                        )}
                        <strong>{asset.name}</strong>
                        <small>
                            {[size(asset), bytes(asset.bytes)].filter(Boolean).join(" · ")}
                        </small>
                    </button>
                ))}
            </div>
            <Pager data={list.data} turn={window.turn} />
            {chosen && (
                <Details
                    asset={items.find((asset) => asset.id === chosen.id) || chosen}
                    changed={list.reload}
                    close={() => choose(null)}
                />
            )}
        </div>
    );
}

/** One file: how it looks, its description, where it is used, and replacing it. */
function Details({
    asset,
    changed,
    close,
}: {
    asset: Data;
    changed: () => void;
    close: () => void;
}) {
    const { base, can, ask, say, open } = useStudio();
    const path = base + "media/" + asset.id;
    const usage = useQuery(path + "/usage");
    const { busy, error, run } = useAction();
    const [replacing, replace] = useState(false);
    const image = isPicture(asset);
    const m = asset.metadata || {};
    const [focus, setFocus] = useState(m.focal_point || { x: 0.5, y: 0.5 });
    const drafts: [string, Data][] = Object.entries(usage.data?.drafts || {});
    const used = drafts.length > 0 || usage.data?.live.length > 0;
    return (
        <Dialog
            title={asset.name}
            text={[size(asset), bytes(asset.bytes)].filter(Boolean).join(" · ")}
            size="wide"
            close={close}
            foot={
                can.edit && (
                    <>
                        {asset.state === "failed" && (
                            <Button
                                icon={RotateCcw}
                                busy={busy}
                                onClick={() =>
                                    run(async () => {
                                        await api(path + "/retry", "POST");
                                        changed();
                                        close();
                                    })
                                }
                            >
                                Try again
                            </Button>
                        )}
                        <Button
                            kind="danger"
                            icon={Trash2}
                            disabled={busy || !usage.data || used}
                            title={used ? "Remove it from your pages first" : undefined}
                            onClick={async () => {
                                const yes = await ask({
                                    title: "Move this file to the trash?",
                                    text: "You can bring it back from Settings, Trash.",
                                    action: "Move to trash",
                                    danger: true,
                                });
                                if (yes)
                                    await run(async () => {
                                        await api(path + "/archive", "POST");
                                        say("The file is in the trash.");
                                        changed();
                                        close();
                                    });
                            }}
                        >
                            Move to trash
                        </Button>
                        {asset.state === "ready" && (
                            <Button type="submit" form="k-media" kind="primary" busy={busy}>
                                Save
                            </Button>
                        )}
                    </>
                )
            }
        >
            <div className="k-media-details">
                <div>
                    {asset.state === "failed" && (
                        <Problem>This file did not finish. Try again, or upload it again.</Problem>
                    )}
                    {asset.state === "ready" && image && (
                        <button
                            type="button"
                            className="k-focus"
                            disabled={!can.edit}
                            aria-label="Set the most important point of the picture"
                            onClick={(event) => {
                                if (!event.detail) return;
                                const box = event.currentTarget.getBoundingClientRect();
                                const part = (value: number) =>
                                    Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
                                setFocus({
                                    x: part((event.clientX - box.left) / box.width),
                                    y: part((event.clientY - box.top) / box.height),
                                });
                            }}
                        >
                            <img alt={m.alt?.en || ""} src={picture(asset, true)} />
                            <i style={{ left: focus.x * 100 + "%", top: focus.y * 100 + "%" }} />
                        </button>
                    )}
                    {asset.state === "ready" && asset.mime === "video/mp4" && (
                        <video controls src={picture(asset)} />
                    )}
                    {image && can.edit && (
                        <small>
                            Press the most important point. It stays visible when the picture is
                            cropped.
                        </small>
                    )}
                    <h3>Used in</h3>
                    {!usage.data && !usage.error && <Loading />}
                    <Problem>{usage.error}</Problem>
                    {drafts.map(([id, row]) => (
                        <button
                            type="button"
                            className="k-row"
                            key={id}
                            onClick={() => {
                                close();
                                open({ id, kind: row.kind });
                            }}
                        >
                            <span>
                                <strong>{row.name}</strong>
                            </span>
                        </button>
                    ))}
                    {usage.data && !used && <p>Not used yet.</p>}
                    {usage.data?.live.length > 0 && (
                        <p>Live on {usage.data?.live.join(", ")}.</p>
                    )}
                    {can.edit && drafts.length > 0 && asset.state === "ready" && (
                        <Button onClick={() => replace(true)}>Replace everywhere</Button>
                    )}
                </div>
                {asset.state === "ready" && (
                    <form
                        id="k-media"
                        key={asset.version}
                        className="k-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const form = new FormData(event.currentTarget);
                            const text = (name: string) => String(form.get(name) ?? "").trim();
                            const body: Data = {
                                rights: text("rights"),
                                folder: text("folder"),
                                tags: [
                                    ...new Set(
                                        text("tags")
                                            .split(",")
                                            .map((tag) => tag.trim())
                                            .filter(Boolean),
                                    ),
                                ],
                            };
                            if (image) {
                                if (text("alt")) body.alt = { en: text("alt") };
                                body.focal_point = focus;
                                if (form.has("linked")) body.replacement_scope = "linked_uses";
                            }
                            void run(async () => {
                                await api(path, "PATCH", body, '"v' + asset.version + '"');
                                say("Saved.");
                                changed();
                                close();
                            });
                        }}
                    >
                        <fieldset disabled={!can.edit}>
                            {image && (
                                <>
                                    <label>
                                        Description for people who cannot see it
                                        <input
                                            name="alt"
                                            maxLength={250}
                                            defaultValue={m.alt?.en}
                                        />
                                    </label>
                                    {drafts.length > 0 && (
                                        <label>
                                            <input type="checkbox" name="linked" />
                                            Also change the description and point on pages that
                                            already use it
                                        </label>
                                    )}
                                </>
                            )}
                            <label>
                                Folder
                                <input name="folder" maxLength={120} defaultValue={m.folder} />
                            </label>
                            <label>
                                Tags, with commas between
                                <input name="tags" defaultValue={m.tags?.join(", ")} />
                            </label>
                            <label>
                                Owner or licence
                                <textarea
                                    name="rights"
                                    rows={2}
                                    maxLength={1000}
                                    defaultValue={m.rights}
                                />
                            </label>
                        </fieldset>
                        <Problem>{error}</Problem>
                    </form>
                )}
            </div>
            {replacing && (
                <Replace
                    asset={asset}
                    token={usage.data!.token}
                    count={drafts.length}
                    close={() => replace(false)}
                    done={() => {
                        say("Replaced in your drafts. Publish them to show the new file.");
                        usage.reload();
                        changed();
                        replace(false);
                    }}
                />
            )}
        </Dialog>
    );
}

function Replace({
    asset,
    token,
    count,
    done,
    close,
}: {
    asset: Data;
    token: string;
    count: number;
    done: () => void;
    close: () => void;
}) {
    const { base } = useStudio();
    const group = asset.mime.split("/")[0];
    const files = useChoices(base + "media?picker=1&mime_group=" + group, "files");
    const { busy, error, run } = useAction();
    return (
        <Dialog
            title="Replace everywhere"
            text={`Choose the new file. ${count} ${count === 1 ? "draft changes" : "drafts change"}. Live pages stay the same until you publish.`}
            size="wide"
            close={close}
        >
            {files.controls}
            <Problem>{error}</Problem>
            <div className="k-media-grid">
                {files.items
                    .filter((item) => item.id !== asset.id && item.mime === asset.mime)
                    .map((item) => (
                        <button
                            type="button"
                            key={item.id}
                            disabled={busy}
                            onClick={() =>
                                run(async () => {
                                    await api(base + "media/" + asset.id + "/usage", "POST", {
                                        token,
                                        replacement: item.id,
                                    });
                                    done();
                                })
                            }
                        >
                            {isPicture(item) ? (
                                <img alt="" loading="lazy" src={picture(item)} />
                            ) : (
                                <span className="k-media-blank">
                                    <FileVideo size={28} />
                                </span>
                            )}
                            <strong>{item.name}</strong>
                            <small>{size(item)}</small>
                        </button>
                    ))}
            </div>
            <p>Only files of the same type are listed.</p>
        </Dialog>
    );
}
