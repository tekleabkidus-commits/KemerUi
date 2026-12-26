import { useEffect, type ReactNode } from "react";
import {
    ArrowLeft,
    Check,
    CircleAlert,
    CloudOff,
    LoaderCircle,
    Redo2,
    Save,
    Undo2,
} from "lucide-react";
import { api, copy, type Data } from "../model";
import { ago } from "../zone";
import { kinds, useStudio } from "./context";
import { explain } from "./tree";
import { Button, Dialog, IconButton, Problem } from "./ui";
import type { Draft } from "./use-draft";

const words: Record<string, string> = {
    saved: "Saved",
    dirty: "Saving soon…",
    saving: "Saving…",
    offline: "No internet. Your changes are kept here.",
    error: "Not saved",
    conflict: "Changed by someone else",
};

/** The top line of every editor: name, saving, undo, and the actions on the right. */
export function DraftBar({
    draft,
    back,
    locate,
    children,
}: {
    draft: Draft;
    back?: () => void;
    locate?: (message: string) => void;
    children?: ReactNode;
}) {
    const { base, open, say } = useStudio();
    const { item, phase, editable } = draft;
    const fixed = ["settings", "destinations"].includes(item.kind);
    const manual = editable && !draft.autosave && phase === "dirty";
    useEffect(() => {
        const keys = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey)) return;
            const key = event.key.toLowerCase();
            if (key === "s") {
                event.preventDefault();
                void draft.flush();
            }
            // Fields and text on the page have their own undo while typing.
            const typing = (event.target as HTMLElement).closest(
                "input:not([type=checkbox]),textarea,[contenteditable]",
            );
            if ((key === "z" || key === "y") && !typing) {
                event.preventDefault();
                event.shiftKey || key === "y" ? draft.redo() : draft.undo();
            }
        };
        window.addEventListener("keydown", keys);
        return () => window.removeEventListener("keydown", keys);
    });
    const Glyph = {
        saved: Check,
        dirty: null,
        saving: LoaderCircle,
        offline: CloudOff,
        error: CircleAlert,
        conflict: CircleAlert,
    }[phase];
    const theirs = draft.conflict;
    return (
        <>
            <header className="k-bar">
                {back && (
                    <IconButton
                        icon={ArrowLeft}
                        label={"Back to " + kinds[item.kind].many}
                        onClick={back}
                    />
                )}
                {fixed ? (
                    <h1>{item.kind === "settings" ? "Look" : "Links"}</h1>
                ) : (
                    <input
                        className="k-name"
                        aria-label={"Name of this " + kinds[item.kind].one}
                        value={item.name}
                        maxLength={180}
                        readOnly={!editable}
                        onChange={(event) => draft.edit({ ...item, name: event.target.value })}
                    />
                )}
                {editable && (
                    <span className={"k-saving " + phase} role="status">
                        {Glyph && (
                            <Glyph
                                size={14}
                                className={phase === "saving" ? "k-spin" : undefined}
                            />
                        )}
                        {manual ? "Not saved yet" : words[phase]}
                    </span>
                )}
                {manual && (
                    <Button icon={Save} onClick={() => draft.flush()}>
                        Save
                    </Button>
                )}
                <div className="k-bar-actions">
                    {editable && (
                        <div className="k-pair">
                            <IconButton
                                icon={Undo2}
                                label="Undo"
                                disabled={!draft.canUndo}
                                onClick={draft.undo}
                            />
                            <IconButton
                                icon={Redo2}
                                label="Redo"
                                disabled={!draft.canRedo}
                                onClick={draft.redo}
                            />
                        </div>
                    )}
                    {children}
                </div>
            </header>
            {phase === "error" && (
                <div className="k-strip bad" role="alert">
                    <span>{explain(draft.error, item.document)}</span>
                    {locate && /^\//.test(draft.error) && (
                        <Button onClick={() => locate(draft.error)}>Take me there</Button>
                    )}
                    <Button onClick={() => draft.save()}>Try again</Button>
                </div>
            )}
            {draft.recovery && phase === "saved" && (
                <div className="k-strip" role="status">
                    <span>This tab still has changes that were not saved last time.</span>
                    <Button kind="primary" onClick={draft.bringBack}>
                        Bring them back
                    </Button>
                    <Button onClick={draft.forget}>Forget them</Button>
                </div>
            )}
            {phase === "conflict" && (
                <Dialog
                    title="Someone else changed this too"
                    text={
                        theirs
                            ? "They saved it " +
                              ago(theirs.updated_at) +
                              ". Choose which version to keep."
                            : "Check your connection, then try again."
                    }
                    close={() => {}}
                    foot={
                        theirs ? (
                            <>
                                <Button onClick={() => draft.adopt(theirs)}>
                                    Use their version
                                </Button>
                                {!fixed && (
                                    <Button
                                        onClick={async () => {
                                            const made = await api(base + item.kind, "POST", {
                                                name: item.name + " (my version)",
                                                document: copy(item.document),
                                            });
                                            draft.adopt(theirs);
                                            say("Your version is saved as a copy.");
                                            open(made);
                                        }}
                                    >
                                        Save mine as a copy
                                    </Button>
                                )}
                                <Button kind="primary" onClick={draft.overwrite}>
                                    Keep my version
                                </Button>
                            </>
                        ) : (
                            <Button kind="primary" onClick={() => draft.save()}>
                                Try again
                            </Button>
                        )
                    }
                >
                    {theirs && (
                        <details>
                            <summary>Compare the two versions</summary>
                            <div className="k-compare">
                                <div>
                                    <h3>Mine</h3>
                                    <pre>{JSON.stringify(item.document, null, 2)}</pre>
                                </div>
                                <div>
                                    <h3>Theirs</h3>
                                    <pre>{JSON.stringify(theirs.document, null, 2)}</pre>
                                </div>
                            </div>
                        </details>
                    )}
                </Dialog>
            )}
            {draft.leaving && (
                <Dialog
                    title="Your last changes are not saved"
                    close={draft.stay}
                    foot={
                        <>
                            <Button kind="danger" onClick={() => draft.leave(false)}>
                                Leave without saving
                            </Button>
                            <Button onClick={() => draft.leave(true)}>Keep them in this tab</Button>
                            <Button
                                kind="primary"
                                onClick={async () => {
                                    if (await draft.save()) draft.leave(false);
                                }}
                            >
                                Save and leave
                            </Button>
                        </>
                    }
                >
                    <Problem>{explain(draft.error, item.document)}</Problem>
                </Dialog>
            )}
        </>
    );
}
