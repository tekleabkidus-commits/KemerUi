import { useEffect, useState, type ReactNode } from "react";
import { ExternalLink, Monitor, Smartphone, Tablet } from "lucide-react";
import { accountUrl } from "../account-context";
import { api, type Data } from "../model";
import { useStudio } from "./context";
import { Dialog, Loading, Problem, type Icon } from "./ui";

export const devices: { key: string; name: string; width: number; icon: Icon }[] = [
    { key: "desktop", name: "Desktop", width: 0, icon: Monitor },
    { key: "tablet", name: "Tablet", width: 820, icon: Tablet },
    { key: "phone", name: "Phone", width: 390, icon: Smartphone },
];

export function DeviceSwitch({
    width,
    set,
    label = "Screen size",
}: {
    width: number;
    set: (width: number) => void;
    label?: string;
}) {
    return (
        <div className="k-devices" role="group" aria-label={label}>
            {devices.map((device) => (
                <button
                    key={device.key}
                    type="button"
                    title={device.name}
                    aria-label={device.name}
                    aria-pressed={width === device.width}
                    onClick={() => set(device.width)}
                >
                    <device.icon size={17} />
                </button>
            ))}
        </div>
    );
}

/**
 * The eye button: the finished page exactly as visitors would see it, made from
 * the saved draft. The private address works for this person for 30 minutes.
 */
export function Viewer({
    item,
    save,
    rejoin,
    note,
    foot,
    close,
}: {
    item: Data;
    /** Save open edits first. Returns the saved item, or null when saving failed. */
    save?: () => Promise<Data | null>;
    rejoin?: boolean;
    note?: ReactNode;
    foot?: (grant: Data) => ReactNode;
    close: () => void;
}) {
    const { base } = useStudio();
    const [grant, setGrant] = useState<Data | null>(null);
    const [error, setError] = useState("");
    const [width, setWidth] = useState(matchMedia("(max-width: 700px)").matches ? 390 : 0);
    useEffect(() => {
        let active = true;
        (async () => {
            if (save && !(await save())) throw Error("Your last changes could not be saved yet.");
            return api(
                base + item.kind + "/" + item.id + "/previews",
                "POST",
                rejoin ? { rejoin: true } : undefined,
            );
        })().then(
            (next) => active && setGrant(next),
            (reason) => active && setError(reason.message),
        );
        return () => {
            active = false;
        };
    }, []);
    const url = grant && accountUrl(grant.url);
    return (
        <Dialog
            title={item.name}
            text={note || "This is how the finished page looks."}
            size="full"
            close={close}
            foot={grant && foot?.(grant)}
        >
            <div className="k-viewer">
                <div className="k-viewer-bar">
                    <DeviceSwitch width={width} set={setWidth} />
                    {url && (
                        <a className="k-btn" href={url} target="_blank" rel="noopener">
                            <ExternalLink size={16} />
                            <span>Open in a new tab</span>
                        </a>
                    )}
                </div>
                <Problem>{error}</Problem>
                {!grant && !error && <Loading what="Preparing the page…" />}
                {url && (
                    <div className="k-viewer-stage">
                        <iframe
                            title={"Finished page: " + item.name}
                            src={url}
                            style={{ width: width || "100%" }}
                            data-device={width ? "small" : undefined}
                        />
                    </div>
                )}
            </div>
        </Dialog>
    );
}
