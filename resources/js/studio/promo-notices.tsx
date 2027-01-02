import { useEffect, useRef, useState } from "react";
import {
    ArrowLeft,
    Bold,
    Heading,
    Italic,
    Link2,
    Megaphone,
    Pencil,
    Plus,
    RemoveFormatting,
    Trash2,
    Underline,
} from "lucide-react";
import { useChoices } from "../choices";
import { MediaField } from "../media";
import type { Data } from "../model";
import { hasWords, noteHtml, type Note, type Notice, type Run } from "../promo/view";
import { day, fromIsoDay, isoDay } from "../promo/time";
import { addressProblem, fullAddress, isShort, tidy } from "../site-links";
import { AddressField } from "./address";
import { useStudio } from "./context";
import { NumberField } from "./number-field";
import type { Promo } from "./promo";
import { TestButton, TestNote } from "./promo-tests";
import { DesignOptions } from "./promo-designs";
import { lookOf, NoticePreview, ServerTime } from "./promo-view";
import { Button, Empty, IconButton, Pill, Tabs, Toggle } from "./ui";

/** A short link, such as /en/promotions, or a full link that starts with https://. */
export const goodLink = (url: string) =>
    isShort(url) || /^https:\/\/[^\s/"'<>\\]+\.[^\s"'<>\\]+$/.test(url);

/* ---------- the note ---------- */

const looks = ["b", "i", "u", "a"] as const;
/** What is in the box now, as plain data. Anything but words, their look and links is left out. */
export function readNote(box: HTMLElement): Note {
    const note: Note = [];
    let current: Note[number] | null = null;
    const next = (big: boolean) => {
        current = { ...(big && { big }), runs: [] };
        note.push(current);
        return current;
    };
    const walk = (parent: Node, look: Partial<Run>, big: boolean) => {
        for (const node of parent.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                const t = node.textContent!.replace(/[\u00a0\n]/g, " ");
                if (!t || (!t.trim() && !current)) continue;
                const { runs } = current || next(big);
                const last = runs.at(-1);
                if (last && looks.every((key) => last[key] === look[key])) last.t += t;
                else runs.push({ t, ...look });
            } else if (node instanceof HTMLElement) {
                const tag = node.tagName;
                if (tag === "BR") {
                    if (!current) next(big);
                    current = null;
                    continue;
                }
                const link = tag === "A" ? node.getAttribute("href") || "" : "";
                const inside: Partial<Run> = {
                    ...look,
                    ...(/^(B|STRONG)$/.test(tag) && { b: true }),
                    ...(/^(I|EM)$/.test(tag) && { i: true }),
                    ...(tag === "U" && { u: true }),
                    ...(goodLink(link) && { a: link }),
                };
                if (!/^(P|DIV|H[1-6]|LI|BLOCKQUOTE)$/.test(tag)) {
                    if (!/^(SCRIPT|STYLE)$/.test(tag)) walk(node, inside, big);
                    continue;
                }
                const large = big || tag[0] === "H";
                current = null;
                const before = note.length;
                walk(node, inside, large);
                if (note.length === before) next(large);
                current = null;
            }
        }
    };
    walk(box, {}, false);
    return note.slice(0, 20);
}

const tools = [
    ["bold", Bold, "Bold"],
    ["italic", Italic, "Italic"],
    ["underline", Underline, "Underline"],
    ["big", Heading, "Big line"],
    ["link", Link2, "Add a link"],
    ["clear", RemoveFormatting, "Remove the formatting"],
] as const;

/** Write a note the way players see it. */
function NoteField({ value, change }: { value: Note; change: (note: Note) => void }) {
    const { say } = useStudio();
    const box = useRef<HTMLDivElement>(null);
    const mark = useRef<Range | null>(null);
    const shown = useRef("");
    const [link, setLink] = useState<string | null>(null);
    useEffect(() => {
        const now = JSON.stringify(value);
        if (now === shown.current) return;
        shown.current = now;
        // Its own data, with every letter escaped.
        box.current!.innerHTML = noteHtml(value);
    }, [value]);
    useEffect(() => {
        const keep = () => {
            const selection = getSelection();
            if (selection?.rangeCount && box.current?.contains(selection.anchorNode))
                mark.current = selection.getRangeAt(0).cloneRange();
        };
        document.addEventListener("selectionchange", keep);
        return () => document.removeEventListener("selectionchange", keep);
    }, []);
    const read = () => {
        const note = readNote(box.current!);
        shown.current = JSON.stringify(note);
        change(note);
    };
    const act = (...commands: [string, string?][]) => {
        box.current!.focus();
        const selection = getSelection()!;
        if (mark.current) {
            selection.removeAllRanges();
            selection.addRange(mark.current);
        }
        document.execCommand("styleWithCSS", false, "false");
        for (const [command, detail] of commands) document.execCommand(command, false, detail);
        read();
    };
    const press = (tool: (typeof tools)[number][0]) => {
        if (tool === "link") {
            if (!mark.current || mark.current.collapsed)
                return say("Mark the words for the link first");
            return setLink("");
        }
        if (tool === "big") {
            const at = mark.current?.startContainer;
            const el = at instanceof HTMLElement ? at : at?.parentElement;
            return act(["formatBlock", el?.closest("h3") ? "<p>" : "<h3>"]);
        }
        if (tool === "clear") return act(["removeFormat"], ["unlink"], ["formatBlock", "<p>"]);
        act([tool]);
    };
    const put = () => {
        const url = tidy(link!);
        if (!goodLink(url))
            return say(addressProblem(url) || "Type /en/promotions, or paste a full link");
        setLink(null);
        act(["createLink", url]);
    };
    return (
        <div>
            <span className="k-label" id="k-note-label">
                Note
            </span>
            <div className="k-note-box">
                <div role="toolbar" aria-label="Formatting">
                    {tools.map(([tool, icon, label]) => (
                        <IconButton
                            key={tool}
                            icon={icon}
                            label={label}
                            // The marked words stay marked.
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => press(tool)}
                        />
                    ))}
                </div>
                {link !== null && (
                    <div>
                        <input
                            autoFocus
                            inputMode="url"
                            aria-label="Link for the marked words"
                            placeholder="/en/promotions or https://"
                            autoCapitalize="none"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={500}
                            value={link}
                            onChange={(event) => setLink(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    put();
                                } else if (event.key === "Escape") setLink(null);
                            }}
                        />
                        <Button kind="go" onClick={put}>
                            Add
                        </Button>
                        <Button onClick={() => setLink(null)}>Cancel</Button>
                    </div>
                )}
                <div
                    ref={box}
                    className="k-note-text"
                    contentEditable
                    suppressContentEditableWarning
                    role="textbox"
                    aria-multiline="true"
                    aria-labelledby="k-note-label"
                    lang="am"
                    onInput={read}
                    onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
                    onPaste={(event) => {
                        event.preventDefault();
                        const text = event.clipboardData.getData("text/plain").slice(0, 2000);
                        document.execCommand("insertText", false, text);
                    }}
                    onDrop={(event) => event.preventDefault()}
                />
            </div>
            <small>Mark some words, then press Bold or Link.</small>
        </div>
    );
}

/* ---------- the announcements ---------- */

const full = (one: Data) => !!one.image || !!one.picture || hasWords(one.note);
const ready = (one: Data) =>
    full(one) && (!one.has_button || (goodLink(one.url) && !!one.button.trim()));
const why = (one: Data) =>
    one.has_button && !goodLink(one.url)
        ? "Paste the button’s link first, or turn the button off."
        : one.has_button && !one.button.trim()
          ? "Write the words on the button first, or turn the button off."
          : full(one)
            ? ""
            : "Add a picture or write a note first.";
export const shows = (one: Data, doc: Data, images: Data[]): Notice => {
    const design = doc.designs.find((item: Data) => item.id === one.picture);
    return {
        kind: "notice",
        image: lookOf(one, images).image,
        design: design ? lookOf(design, images) : null,
        note: one.note,
        background: one.background,
        button: one.has_button ? { text: one.button, url: goodLink(one.url) ? one.url : "" } : null,
    };
};
/** An announcement that nobody has written yet. */
export const blank = (name: string) => ({
    id: crypto.randomUUID().slice(0, 13),
    name,
    enabled: false,
    image: null as string | null,
    picture: null as string | null,
    note: [] as Note,
    background: "light",
    has_button: false,
    button: "",
    url: "",
    popup: "every_visit",
    from: null as string | null,
    to: null as string | null,
});
/** On, but only from a later day, or until a day that has passed. */
const when = (one: Data) => {
    const today = isoDay(ServerTime.now());
    return !one.enabled
        ? "Off"
        : one.from && one.from > today
          ? "From " + day(fromIsoDay(one.from))
          : one.to && one.to < today
            ? "Ended"
            : "On now";
};

export function Notices({
    promo,
    flip,
    busy,
    opened,
    open,
}: {
    promo: Promo;
    /** Switch one on or off at once. */
    flip: (one: Data) => void;
    busy: boolean;
    /** The ID of the announcement that is being edited. */
    opened: string;
    open: (id: string) => void;
}) {
    const { doc, set, images, saved } = promo;
    const { base, workspace } = useStudio();
    const files = useChoices(base + "media?picker=1", "files");
    const [fresh, addFresh] = useState<Data[]>([]);
    const known = [...images, ...files.items, ...fresh];
    const list: Data[] = doc.notices;
    const one = list.find((item) => item.id === opened);
    const add = () => {
        const made = blank("Announcement " + (list.length + 1));
        set((old) => ({ ...old, notices: [...old.notices, made] }));
        open(made.id);
    };
    if (!one)
        return (
            <>
                <div className="k-lead">
                    <p>
                        A pop-up for anything you want to tell players: a warning, news or a
                        greeting. Switch it on and off whenever you like. When a code is live too,
                        both are slides of one pop-up, and the announcement comes first.
                    </p>
                    <Button kind="go" icon={Plus} onClick={add}>
                        New announcement
                    </Button>
                </div>
                {!list.length && (
                    <Empty icon={Megaphone} title="No announcements">
                        Press New announcement to write one.
                    </Empty>
                )}
                <div className="k-cards-grid">
                    {list.map((item) => {
                        const stored = saved.notices.find((old: Data) => old.id === item.id);
                        return (
                            <article className="k-item" key={item.id}>
                                <div className="k-promo-one">
                                    <NoticePreview notice={shows(item, doc, known)} />
                                </div>
                                <div className="k-item-text">
                                    <h2>{item.name}</h2>
                                    <Pill tone={when(stored || item) === "On now" ? "live" : ""}>
                                        {when(stored || item)}
                                    </Pill>
                                </div>
                                <div className="k-form">
                                    <Toggle
                                        aria-label={"Show " + item.name}
                                        checked={!!stored?.enabled}
                                        disabled={
                                            busy || !stored || (!stored.enabled && !ready(stored))
                                        }
                                        onChange={() => flip(stored)}
                                        note={
                                            stored
                                                ? (!stored.enabled && why(stored)) || undefined
                                                : "Save it first."
                                        }
                                    >
                                        Players see it
                                    </Toggle>
                                    <TestNote
                                        item={item.id}
                                        promo={promo}
                                        everybody={stored?.enabled}
                                    />
                                </div>
                                <div className="k-item-actions">
                                    <Button
                                        kind="primary"
                                        icon={Pencil}
                                        aria-label={"Edit " + item.name}
                                        onClick={() => open(item.id)}
                                    >
                                        Edit
                                    </Button>
                                    {stored && ready(stored) && (
                                        <TestButton item={item.id} name={item.name} promo={promo} />
                                    )}
                                    <IconButton
                                        icon={Trash2}
                                        label={"Delete " + item.name}
                                        onClick={() =>
                                            set((old) => ({
                                                ...old,
                                                notices: old.notices.filter(
                                                    (other: Data) => other.id !== item.id,
                                                ),
                                            }))
                                        }
                                    />
                                </div>
                            </article>
                        );
                    })}
                </div>
            </>
        );
    /** An announcement that is not finished cannot stay on. */
    const change = (next: Data) =>
        set((old) => ({
            ...old,
            notices: old.notices.map((item: Data) => {
                if (item.id !== one.id) return item;
                const made = { ...item, ...next };
                return { ...made, enabled: made.enabled && ready(made) };
            }),
        }));
    const stored = saved.notices.find((old: Data) => old.id === one.id);
    const check = fullAddress(one.url, workspace.origins?.[0]);
    const date = (key: "from" | "to", label: string) => (
        <label>
            {label}
            <input
                type="date"
                value={one[key] || ""}
                onChange={(event) => change({ [key]: event.target.value || null })}
            />
        </label>
    );
    return (
        <>
            <div className="k-lead">
                <Button icon={ArrowLeft} onClick={() => open("")}>
                    All announcements
                </Button>
            </div>
            <div className="k-promo-edit">
                <div className="k-form">
                    <Toggle
                        checked={one.enabled}
                        disabled={!one.enabled && !ready(one)}
                        onChange={(event) => change({ enabled: event.target.checked })}
                        note={
                            why(one) ||
                            (one.enabled === !!stored?.enabled
                                ? one.enabled
                                    ? "Players see it in the pop-up, before the codes."
                                    : "Switch it on when it looks right."
                                : "It changes for players when you press Save.")
                        }
                    >
                        This announcement is {one.enabled ? "on" : "off"}
                    </Toggle>
                    <label>
                        Name, only you see it
                        <input
                            maxLength={40}
                            value={one.name}
                            onChange={(event) => change({ name: event.target.value })}
                        />
                    </label>
                    <MediaField
                        ctx={{ base, files, media: known }}
                        title="Picture"
                        value={one.image || undefined}
                        onChange={(file) => {
                            if (file) addFresh((old) => [...old, file]);
                            change({ image: file?.id || null, ...(file && { picture: null }) });
                        }}
                    />
                    <small>
                        1080 × 732 pixels fits a phone and a computer. The whole picture shows, in
                        any shape. JPG, PNG or WebP, up to 10 MB.
                    </small>
                    <label>
                        Or a picture from your designs
                        <select
                            value={one.picture || ""}
                            onChange={(event) =>
                                change({
                                    picture: event.target.value || null,
                                    ...(event.target.value && { image: null }),
                                })
                            }
                        >
                            <option value="">None</option>
                            <DesignOptions designs={doc.designs} />
                        </select>
                    </label>
                    <NoteField key={one.id} value={one.note} change={(note) => change({ note })} />
                    <Toggle
                        checked={one.has_button}
                        onChange={(event) => change({ has_button: event.target.checked })}
                        note={
                            one.has_button ? "Players see the button." : "The pop-up has no button."
                        }
                    >
                        Button
                    </Toggle>
                    {one.has_button && (
                        <>
                            <label>
                                Words on the button
                                <input
                                    lang="am"
                                    maxLength={40}
                                    value={one.button}
                                    onChange={(event) => change({ button: event.target.value })}
                                />
                            </label>
                            <AddressField
                                title="Link"
                                maxLength={500}
                                note="For a page of your own website, type only what comes after the domain, like /en/promotions. For Telegram or any other page, paste the full link."
                                value={one.url}
                                onChange={(url) => change({ url })}
                            />
                            {goodLink(one.url) && check && (
                                <a
                                    className="k-btn"
                                    href={check}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <span>Open the link to check</span>
                                </a>
                            )}
                        </>
                    )}
                    <div>
                        <span className="k-label">Background</span>
                        <Tabs
                            label="Background"
                            items={[
                                ["light", "White"],
                                ["dark", "Dark"],
                            ]}
                            active={one.background}
                            set={(background) => change({ background })}
                        />
                    </div>
                    <label>
                        It opens
                        <select
                            value={one.popup}
                            onChange={(event) => change({ popup: event.target.value })}
                        >
                            <option value="every_visit">Every time the website opens</option>
                            <option value="once">Once for each player</option>
                            <option value="times">A number of times, then a pause</option>
                        </select>
                    </label>
                    {one.popup === "times" && (
                        <div className="k-promo-when">
                            <NumberField
                                label="Times for each visitor"
                                value={one.times || 2}
                                most={20}
                                set={(times) => change({ times })}
                            />
                            <NumberField
                                label="Hours until it opens as often again"
                                value={one.hours || 12}
                                most={168}
                                set={(hours) => change({ hours })}
                            />
                        </div>
                    )}
                    <div className="k-promo-when">
                        {date("from", "From, if you like")}
                        {date("to", "Until, if you like")}
                    </div>
                </div>
                <div className="k-promo-stage">
                    <div className="k-promo-one">
                        <h3>Announcement pop-up</h3>
                        <NoticePreview notice={shows(one, doc, known)} />
                    </div>
                </div>
            </div>
        </>
    );
}
