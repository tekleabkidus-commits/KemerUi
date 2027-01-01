import { useState } from "react";
import {
    Copy,
    Ellipsis,
    History as HistoryIcon,
    LayoutTemplate,
    Power,
    PowerOff,
    Share2,
    Trash2,
} from "lucide-react";
import { api, copy, type Data } from "../model";
import { showDate } from "../zone";
import { kinds, useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { PageCopy } from "./page-copy";
import { Share } from "./share";
import { Thumb } from "./thumb";
import { Button, Dialog, Loading, Menu, MenuItem, Pager, Pill, Problem } from "./ui";

export const visual = (kind: string) => ["pages", "modules", "templates", "footers"].includes(kind);

/** Earlier published versions, with one button to use one again. */
export function History({
    item,
    save,
    restored,
    close,
}: {
    item: Data;
    save?: () => Promise<Data | null>;
    restored: (draft: Data | null) => void;
    close: () => void;
}) {
    const { base, zone, can, ask, say } = useStudio();
    const [page, turn] = useState(1);
    const path = base + item.kind + "/" + item.id;
    const list = useQuery(path + "/revisions?page=" + page);
    const state = useQuery(path + "/publish");
    const { busy, error, run } = useAction();
    const pages = item.kind === "pages";
    const may = ["settings", "destinations"].includes(item.kind) ? can.manage : can.edit;
    /** Put it in the draft, or show a page's version to visitors at once. */
    async function restore(row: Data, live: boolean) {
        const date = showDate(row.at, zone);
        const yes = await ask(
            live
                ? {
                      title: "Show this version again?",
                      text: `Visitors see the version from ${date} at once. Your draft stays as it is.`,
                      action: "Show this version",
                  }
                : {
                      title: "Use this version in your draft?",
                      text: `The draft of “${item.name}” is replaced by the version from ${date}. Visitors see it after you publish.`,
                      action: "Use this version",
                  },
        );
        if (!yes) return;
        await run(async () => {
            if (live) {
                await api(path + "/back", "POST", { release_id: row.release });
                say("Visitors now see the version from " + date + ".");
                restored(null);
            } else {
                const now = save ? await save() : item;
                if (!now) throw Error("Your last changes could not be saved. Try again.");
                // The token belongs to one exact draft, so read it again after saving.
                const fresh = await api(path + "/revisions?page=" + page);
                const same = fresh.items.find((next: Data) => next.release === row.release);
                const draft = await api(
                    path + "/restore-draft",
                    "POST",
                    {
                        release: row.release,
                        review_token: same.review_token,
                        replace_draft: true,
                    },
                    now.etag,
                );
                say("The earlier version is back in your draft.");
                restored(draft);
            }
            close();
        });
    }
    return (
        <Dialog
            title="Published versions"
            text={item.name}
            size="wide"
            close={close}
            foot={<Pager data={list.data} turn={turn} />}
        >
            <Problem>{error || list.error}</Problem>
            {list.loading && !list.data && <Loading />}
            <div className={visual(item.kind) ? "k-versions" : ""}>
                {list.data?.items.map((row: Data) => {
                    const live = state.data && row.entry.version === state.data.live_version;
                    return (
                        <article key={row.release}>
                            {visual(item.kind) && (
                                <Thumb item={{ kind: item.kind, document: row.entry.document }} />
                            )}
                            <div className="k-row">
                                <span>
                                    <strong>{showDate(row.at, zone)}</strong>
                                    <small>Version {row.entry.version}</small>
                                </span>
                                {live && <Pill tone="live">Live</Pill>}
                                {may && (
                                    <Button disabled={busy} onClick={() => restore(row, false)}>
                                        Use in draft
                                    </Button>
                                )}
                                {pages && can.publish && !live && (
                                    <Button disabled={busy} onClick={() => restore(row, true)}>
                                        Show this version
                                    </Button>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>
            {list.data && !list.data.items.length && (
                <p>Versions appear here each time you publish.</p>
            )}
        </Dialog>
    );
}

/**
 * Everything that can be done with an item besides editing and publishing it.
 * Lists and the editor use the same menu.
 */
export function ItemMenu({
    item,
    standing,
    save,
    changed,
    removed,
}: {
    item: Data;
    standing: { live: boolean; text: string };
    /** In the editor: save open edits first. */
    save?: () => Promise<Data | null>;
    changed: (draft?: Data | null) => void;
    removed?: () => void;
}) {
    const { base, can, ask, say, go, open, session } = useStudio();
    const [dialog, show] = useState<"" | "share" | "copy" | "history">("");
    const { error, run, setError } = useAction();
    const { kind, id } = item;
    const { one } = kinds[kind];
    const page = kind === "pages";
    const path = base + kind + "/" + id;
    const current = async () => {
        const saved = save ? await save() : item;
        if (!saved) throw Error("Your last changes could not be saved. Try again.");
        return saved;
    };
    async function duplicate() {
        const answer = await ask({
            title: "Duplicate this " + one,
            action: "Duplicate",
            input: { label: "Name", value: item.name + " copy" },
        });
        if (!answer) return;
        await run(async () => {
            const source = await current();
            const made = await api(base + kind, "POST", {
                name: answer.text,
                document: copy(source.document),
            });
            changed();
            open(made);
        });
    }
    async function remove() {
        const answer = await ask({
            title: `Move “${item.name}” to the trash?`,
            text: standing.live
                ? "Visitors stop seeing it at once. You can bring it back from Settings, Trash."
                : "You can bring it back from Settings, Trash.",
            action: "Move to trash",
            danger: true,
        });
        if (!answer) return;
        await run(async () => {
            const { etag } = await current();
            await api(path + "/remove", "POST", undefined, etag);
            say(`“${item.name}” is in the trash.`);
            removed ? removed() : changed();
        });
    }
    const offline = item.disabled || standing.text === "Offline";
    return (
        <>
            <Menu label={"More for " + item.name} trigger={<Ellipsis size={18} />}>
                {["pages", "modules"].includes(kind) && (
                    <MenuItem icon={Share2} onClick={() => show("share")}>
                        Share
                    </MenuItem>
                )}
                {can.edit && (
                    <MenuItem icon={Copy} onClick={page ? () => show("copy") : duplicate}>
                        Duplicate
                    </MenuItem>
                )}
                <MenuItem icon={HistoryIcon} onClick={() => show("history")}>
                    Published versions
                </MenuItem>
                {page && can.edit && (
                    <MenuItem
                        icon={LayoutTemplate}
                        onClick={() =>
                            run(async () => {
                                const source = await current();
                                const made = await api(base + "templates", "POST", {
                                    name: source.name + " template",
                                    document: copy(source.document),
                                });
                                say("Saved as a template.");
                                open(made);
                            })
                        }
                    >
                        Save as template
                    </MenuItem>
                )}
                {page && can.publish && standing.live && !offline && (
                    <MenuItem
                        icon={PowerOff}
                        onClick={async () => {
                            const yes = await ask({
                                title: "Take this page offline?",
                                text: "Visitors stop seeing it at once. The script stays the same, and you can put the page back at any time.",
                                action: "Take offline",
                                danger: true,
                            });
                            if (yes)
                                await run(async () => {
                                    const { etag } = await current();
                                    const next = await api(
                                        path + "/offline",
                                        "POST",
                                        undefined,
                                        etag,
                                    );
                                    say("The page is offline.");
                                    changed(next);
                                });
                        }}
                    >
                        Take offline
                    </MenuItem>
                )}
                {page && can.publish && offline && (
                    <MenuItem
                        icon={Power}
                        onClick={() =>
                            run(async () => {
                                const { etag } = await current();
                                const next = await api(path + "/online", "POST", undefined, etag);
                                say("Visitors see the page again.");
                                changed(next);
                            })
                        }
                    >
                        Put back online
                    </MenuItem>
                )}
                {can.edit && (can.publish || !standing.live) && (
                    <MenuItem icon={Trash2} danger onClick={remove}>
                        Move to trash
                    </MenuItem>
                )}
            </Menu>
            {error && (
                <Dialog title="This did not work" close={() => setError("")}>
                    <Problem>{error}</Problem>
                </Dialog>
            )}
            {dialog === "share" && (
                <Share item={item} live={standing.live} close={() => show("")} />
            )}
            {dialog === "history" && (
                <History item={item} save={save} restored={changed} close={() => show("")} />
            )}
            {dialog === "copy" && (
                <Dialog title="Duplicate this page" close={() => show("")}>
                    <PageCopy
                        source={item}
                        brands={session.brands}
                        done={(made, brand) => {
                            show("");
                            say("The copy is ready.");
                            go("pages/" + made.id, {
                                brand: session.brands.find((next: Data) => next.id === brand),
                            });
                        }}
                    />
                </Dialog>
            )}
        </>
    );
}
