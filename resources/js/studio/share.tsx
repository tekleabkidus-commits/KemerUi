import { useEffect, useRef, useState } from "react";
import { ExternalLink, Globe, Plus, X } from "lucide-react";
import { api, type Data } from "../model";
import { useStudio } from "./context";
import { frameCode, measure } from "./frame-code";
import { useAction } from "./hooks";
import { Button, CodeBox, CopyButton, Dialog, Loading, Problem } from "./ui";

/**
 * The one line that shows a page or a shared section on another website. The
 * script makes its own place: website editors often drop an empty element.
 */
export const script = (item: Data) =>
    `<script async src="${location.origin}/embed/v1/loader.js?${item.kind === "modules" ? "section" : "page"}=${item.id}"></script>`;
export const link = (item: Data) =>
    location.origin + (item.kind === "modules" ? "/embed/modules/" : "/p/") + item.id;
/** For websites whose editor shows an element but never runs a script beside it. */
const loader = () => `<script async src="${location.origin}/embed/v1/loader.js"></script>`;
const element = (item: Data) => `<div data-modular-cms data-module-id="${item.id}"></div>`;
const embedded = (item: Data) => `${location.origin}/embed/${item.kind}/${item.id}`;

/** "example.com/page" and "HTTPS://Example.com" both mean https://example.com. */
export function website(value: string): string {
    const text = value.trim();
    // Your own computer, to try a script before it goes on the real website.
    const local = /^(http:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(text);
    const url = new URL(
        /^[a-z]+:\/\//i.test(text) ? text : (local ? "http://" : "https://") + text,
    );
    if (local) return url.origin;
    if (url.protocol !== "https:") throw Error("Use a website that starts with https://");
    if (!url.hostname.includes(".")) throw Error("Type a website address, like example.com");
    return url.origin;
}

/** Websites that may show pages of this brand. Everywhere else the page stays hidden. */
export function Websites() {
    const { workspace, base, can, refresh } = useStudio();
    const { busy, error, run, setError } = useAction();
    const [value, setValue] = useState("");
    const origins: string[] = workspace.origins || [];
    const save = (next: string[]) =>
        run(async () => {
            await api(base + "origins", "PUT", { origins: next });
            // Keep an address that was typed meanwhile.
            setValue((now) => (now === value ? "" : now));
            refresh();
        });
    return (
        <div className="k-websites">
            {origins.length > 0 && (
                <ul>
                    {origins.map((origin) => (
                        <li key={origin}>
                            <Globe size={15} />
                            <span>{origin.replace("https://", "")}</span>
                            {origin === origins[0] ? (
                                <small>Main website</small>
                            ) : (
                                can.integrate && (
                                    <button
                                        type="button"
                                        className="k-link"
                                        disabled={busy}
                                        aria-label={"Make " + origin + " the main website"}
                                        onClick={() =>
                                            save([origin, ...origins.filter((item) => item !== origin)])
                                        }
                                    >
                                        Make main
                                    </button>
                                )
                            )}
                            {can.integrate && (
                                <button
                                    type="button"
                                    aria-label={"Remove " + origin}
                                    title="Remove"
                                    disabled={busy}
                                    onClick={() => save(origins.filter((item) => item !== origin))}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {origins.length > 0 && (
                <p>
                    Short links, like /en/promotions, open on the website that the player is on.
                    They open on the main website only when the browser doesn't say which one that
                    is.
                </p>
            )}
            {can.integrate ? (
                <form
                    className="k-inline"
                    onSubmit={(event) => {
                        event.preventDefault();
                        try {
                            void save([...new Set([...origins, website(value)])]);
                        } catch (reason) {
                            setError(
                                reason instanceof TypeError
                                    ? "Type a website address, like example.com"
                                    : (reason as Error).message,
                            );
                        }
                    }}
                >
                    <input
                        aria-label="Website address"
                        placeholder="example.com"
                        inputMode="url"
                        autoCapitalize="none"
                        required
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                    />
                    <Button type="submit" icon={Plus} busy={busy}>
                        Allow website
                    </Button>
                </form>
            ) : (
                !origins.length && <p>Ask the owner of this workspace to allow your website.</p>
            )}
            <Problem>{error}</Problem>
        </div>
    );
}

/** A frame that needs no script, with the height that the published version really has. */
function FrameCode({ item, label, primary }: { item: Data; label: string; primary?: boolean }) {
    const place = useRef<HTMLDivElement>(null);
    const [code, setCode] = useState("");
    const [error, setError] = useState("");
    const [turn, setTurn] = useState(0);
    useEffect(() => {
        let active = true;
        setError("");
        measure(embedded(item), place.current!).then(
            (samples) => active && setCode(frameCode(embedded(item), item, samples)),
            (reason) => active && setError(reason.message),
        );
        return () => {
            active = false;
        };
    }, [item.id, turn]);
    return (
        <div ref={place}>
            {code ? (
                <CodeBox
                    value={code}
                    label={label}
                    copy="Copy code"
                    kind={primary ? "primary" : ""}
                />
            ) : (
                !error && <Loading what="Measuring the height…" />
            )}
            <Problem>{error}</Problem>
            {error && <Button onClick={() => setTurn(turn + 1)}>Try again</Button>}
        </div>
    );
}

/** Everything needed to put a page on a website, with the script first. */
export function SharePanel({ item, live }: { item: Data; live: boolean }) {
    const { workspace } = useStudio();
    const none = workspace.origins && !workspace.origins.length;
    const page = item.kind === "pages";
    const [other, setOther] = useState(false);
    return (
        <div className="k-share">
            {!live && (
                <p className="k-note">
                    {page
                        ? "This page is not live yet. You can copy the script now. It starts working when you publish."
                        : "This section is not live yet. Publish it first. Its code needs the height of the published section."}
                </p>
            )}
            {page ? (
                <section>
                    <h3>Script for this page</h3>
                    <p>Paste it into the website where the page should appear.</p>
                    <CodeBox
                        value={script(item)}
                        label="Page script"
                        copy="Copy script"
                        kind={none ? "" : "primary"}
                    />
                </section>
            ) : (
                live && (
                    <section>
                        <h3>Code for this section</h3>
                        <p>
                            Paste it into the website where the section should appear. Later changes
                            show by themselves. Copy the code again only when the section becomes
                            taller.
                        </p>
                        <FrameCode item={item} label="Section code" primary={!none} />
                    </section>
                )
            )}
            <section className={none ? "k-attention" : undefined}>
                <h3>Allowed websites</h3>
                <p>
                    {none
                        ? "Add the website that will show your pages. Until then the script shows nothing."
                        : "Only these websites can show your pages. They work for every page of this brand."}
                </p>
                <Websites />
            </section>
            <details onToggle={(event) => setOther(event.currentTarget.open)}>
                <summary>Other ways to share</summary>
                <h3>Direct link</h3>
                <div className="k-inline">
                    <input readOnly aria-label="Direct link" value={link(item)} />
                    <CopyButton value={link(item)}>Copy link</CopyButton>
                    {live && (
                        <a className="k-btn" href={link(item)} target="_blank" rel="noopener">
                            <ExternalLink size={16} />
                            <span>Open</span>
                        </a>
                    )}
                </div>
                {page ? (
                    <>
                        <h3>Plain frame</h3>
                        <p>
                            {live
                                ? "For website builders that do not run scripts. Its height is that of the published page, so copy it again when the page becomes taller."
                                : "For website builders that do not run scripts. Publish the page first. The code needs its height."}
                        </p>
                        {live && other && <FrameCode item={item} label="Frame code" />}
                    </>
                ) : (
                    <>
                        <h3>Script</h3>
                        <p>
                            For websites that run scripts where you paste them. The height adjusts
                            itself, and text turns light or dark with the website.
                        </p>
                        <CodeBox
                            value={script(item)}
                            label="Section script"
                            copy="Copy script"
                        />
                        <h3>One script for the whole website</h3>
                        <p>
                            The same, for website builders that do not run scripts inside a block.
                            Add this once in the website's settings for custom scripts, at the end
                            of the page.
                        </p>
                        <CodeBox
                            value={loader()}
                            label="Script for the whole website"
                            copy="Copy website script"
                        />
                        <p>Then paste this line into the block where the section should appear.</p>
                        <CodeBox
                            value={element(item)}
                            label="Line for this section"
                            copy="Copy section line"
                        />
                    </>
                )}
            </details>
        </div>
    );
}

export function Share({ item, live, close }: { item: Data; live: boolean; close: () => void }) {
    return (
        <Dialog title={"Share " + item.name} close={close} size="wide">
            <SharePanel item={item} live={live} />
        </Dialog>
    );
}
