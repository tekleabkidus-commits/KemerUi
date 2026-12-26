import { useState } from "react";
import { ExternalLink, Globe, Plus, X } from "lucide-react";
import { api, type Data } from "../model";
import { useStudio } from "./context";
import { useAction } from "./hooks";
import { Button, CodeBox, CopyButton, Dialog, Problem } from "./ui";

/** The one line that shows a page on another website. */
export const script = (item: Data) =>
    item.kind === "modules"
        ? `<div data-modular-cms data-module-id="${item.id}"></div>\n<script async src="${location.origin}/embed/v1/loader.js"></script>`
        : `<script async src="${location.origin}/embed/v1/loader.js?page=${item.id}"></script>`;
export const link = (item: Data) =>
    location.origin + (item.kind === "modules" ? "/embed/modules/" : "/p/") + item.id;
const frame = (item: Data) =>
    `<iframe src="${location.origin}/embed/${item.kind}/${item.id}" title="${item.name.replace(/[&"<>]/g, "")}" width="100%" height="800" style="border:0"></iframe>`;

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

/** Everything needed to put a page on a website, with the script first. */
export function SharePanel({ item, live }: { item: Data; live: boolean }) {
    const { workspace } = useStudio();
    const none = workspace.origins && !workspace.origins.length;
    const page = item.kind === "pages";
    return (
        <div className="k-share">
            {!live && (
                <p className="k-note">
                    This {page ? "page" : "section"} is not live yet. You can copy the script now.
                    It starts working when you publish.
                </p>
            )}
            <section>
                <h3>{page ? "Script for this page" : "Script for this section"}</h3>
                <p>
                    Paste it into the website where the {page ? "page" : "section"} should appear.
                </p>
                <CodeBox
                    value={script(item)}
                    label="Page script"
                    copy="Copy script"
                    kind={none ? "" : "primary"}
                />
            </section>
            <section className={none ? "k-attention" : undefined}>
                <h3>Allowed websites</h3>
                <p>
                    {none
                        ? "Add the website that will show your pages. Until then the script shows nothing."
                        : "Only these websites can show your pages. They work for every page of this brand."}
                </p>
                <Websites />
            </section>
            <details>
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
                <h3>Plain frame</h3>
                <p>For websites that do not accept scripts. The height does not adjust itself.</p>
                <CodeBox value={frame(item)} label="Frame code" copy="Copy frame" />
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
