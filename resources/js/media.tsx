import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { accountUrl } from "./account-context";
import { api, type Data } from "./model";
import { Button, Dialog, Empty, Problem } from "./studio/ui";

export const picture = (asset: Data, large = false) =>
    accountUrl(
        "/media/" + asset.id + "/" + asset.variants[large ? asset.variants.length - 1 : 0]?.file,
    );
export const isPicture = (asset: Data) => !!asset.mime?.startsWith("image/");
export const size = (asset: Data) => {
    const largest = asset.variants?.at(-1) || {};
    const width = asset.width ?? largest.width;
    const height = asset.height ?? largest.height;
    return width && height ? width + " × " + height : "";
};

/** Upload one file and wait until it is ready to use. */
export async function upload(
    base: string,
    file: File,
    active: () => boolean = () => true,
): Promise<Data | null> {
    const data = new FormData();
    data.append("file", file);
    const { id } = await api(base + "media/uploads", "POST", data);
    for (let i = 0; i < 90 && active(); i++) {
        await new Promise((done) => setTimeout(done, i < 5 ? 400 : 1500));
        const { items } = await api(base + "media?page=1&ids[]=" + id);
        const asset = items.find((item: Data) => item.id === id);
        if (asset?.state === "ready") return asset;
        if (asset?.state === "failed")
            throw Error("“" + file.name + "” could not be processed. Try again in Images.");
    }
    return null;
}

/** Choose a file from the library or upload a new one, in one window. */
function MediaDialog({
    ctx,
    video,
    value,
    choose,
    close,
}: {
    ctx: Data;
    video?: boolean;
    value?: string;
    choose: (asset: Data) => void;
    close: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const input = useRef<HTMLInputElement>(null);
    const open = useRef(true);
    useEffect(() => {
        open.current = true;
        return () => {
            open.current = false;
        };
    }, []);
    const files = ctx.files.items.filter(
        (asset: Data) =>
            asset.state === "ready" && (video ? asset.mime === "video/mp4" : isPicture(asset)),
    );
    const add = async (file?: File) => {
        if (!file) return;
        setBusy(true);
        setError("");
        try {
            const asset = await upload(ctx.base, file, () => open.current);
            if (asset && open.current) choose(asset);
            else if (open.current) setError("The file is still being prepared. Find it in Images.");
        } catch (reason) {
            setError((reason as Error).message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Dialog
            title={video ? "Choose a video" : "Choose an image"}
            size="wide"
            close={close}
        >
            <div
                className="k-media-dialog"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                    event.preventDefault();
                    void add(event.dataTransfer.files[0]);
                }}
            >
                <div className="k-toolbar">
                    {ctx.files.controls}
                    <input
                        ref={input}
                        type="file"
                        hidden
                        aria-label="Upload file"
                        accept={video ? "video/mp4" : ".png,.jpg,.jpeg,.avif,.webp,.svg"}
                        onChange={(event) => {
                            void add(event.target.files?.[0]);
                            event.target.value = "";
                        }}
                    />
                    <Button
                        kind="primary"
                        icon={Upload}
                        busy={busy}
                        onClick={() => input.current?.click()}
                    >
                        {busy ? "Uploading…" : "Upload"}
                    </Button>
                </div>
                <Problem>{error}</Problem>
                <div className="k-media-grid">
                    {files.map((asset: Data) => (
                        <button
                            type="button"
                            key={asset.id}
                            aria-label={"Use " + asset.name}
                            aria-pressed={asset.id === value}
                            onClick={() => choose(asset)}
                        >
                            {video ? (
                                <video src={picture(asset)} muted preload="metadata" />
                            ) : (
                                <img alt="" src={picture(asset)} loading="lazy" />
                            )}
                            <strong>{asset.name}</strong>
                            <small>{size(asset)}</small>
                        </button>
                    ))}
                </div>
                {!files.length && !busy && (
                    <Empty icon={ImagePlus} title={video ? "No videos here" : "No images here"}>
                        Upload one, or drop it on this window.
                    </Empty>
                )}
            </div>
        </Dialog>
    );
}

/** An image or video field: what is chosen now, and one button to change it. */
export function MediaField({
    ctx,
    title,
    video,
    value,
    onChange,
}: {
    ctx: Data;
    title: string;
    video?: boolean;
    value?: string;
    onChange: (asset?: Data) => void;
}) {
    const [open, show] = useState(false);
    const asset = value && ctx.media.find((item: Data) => item.id === value);
    return (
        <div className="k-media-field">
            <span className="k-label">{title}</span>
            <div>
                {asset && !video && <img alt={asset.name} src={picture(asset)} />}
                {value && (
                    <span>
                        <strong>{asset ? asset.name : "This file is not available"}</strong>
                        <small>{asset && size(asset)}</small>
                    </span>
                )}
                <Button icon={ImagePlus} onClick={() => show(true)}>
                    {value ? "Change" : video ? "Choose video" : "Choose image"}
                </Button>
                {value && (
                    <button
                        type="button"
                        className="k-icon"
                        title={"Remove " + title}
                        aria-label={"Remove " + title}
                        onClick={() => onChange(undefined)}
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>
            {open && (
                <MediaDialog
                    ctx={ctx}
                    video={video}
                    value={value}
                    close={() => show(false)}
                    choose={(next) => {
                        show(false);
                        onChange(next);
                    }}
                />
            )}
        </div>
    );
}
