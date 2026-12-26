import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Link2, Unlink } from "lucide-react";
import { LinkDialog, linkName } from "./links";
import { UNLINKED, type Data } from "./model";

const kinds = [
    ["paragraph", "Text"],
    ["heading-2", "Large heading"],
    ["heading-3", "Heading"],
    ["heading-4", "Small heading"],
    ["bullet_list", "Bullet list"],
    ["ordered_list", "Numbered list"],
    ["callout-neutral", "Note"],
    ["callout-information", "Note, information"],
    ["callout-success", "Note, good news"],
    ["callout-warning", "Note, warning"],
] as const;

export const kindOf = (block: Data): string =>
    block.type + (block.level ? "-" + block.level : block.tone ? "-" + block.tone : "");

/** Give blocks another kind and keep their words, bold, italic and links. */
export function convert(blocks: Data[], kind: string): Data[] {
    const lines = blocks.flatMap((block): Data[][] =>
        block.type.endsWith("_list")
            ? block.children.flatMap((item: Data) => item.children.map((p: Data) => p.children))
            : block.type === "callout"
              ? block.children.map((p: Data) => p.children)
              : [block.children],
    );
    const paragraphs = lines.map((children) => ({ type: "paragraph", children }));
    const [type, detail] = kind.split("-");
    if (type === "heading")
        return lines.map((children) => ({
            type,
            level: Number(detail),
            children: children.length ? children : [{ type: "text", text: "" }],
        }));
    if (type.endsWith("_list"))
        return [{ type, children: paragraphs.map((p) => ({ type: "list_item", children: [p] })) }];
    if (type === "callout") return [{ type, tone: detail, children: paragraphs }];
    return paragraphs;
}

const tags: Record<string, string> = {
    paragraph: "p",
    bullet_list: "ul",
    ordered_list: "ol",
    list_item: "li",
    callout: "blockquote",
};

/** The document as elements a browser can edit. */
function draw(node: Data): Node {
    if (node.type === "text") {
        let leaf: Node = document.createTextNode(node.text);
        for (const mark of node.marks || []) {
            const around = document.createElement(mark === "strong" ? "b" : "i");
            around.append(leaf);
            leaf = around;
        }
        return leaf;
    }
    const el = document.createElement(
        node.type === "link" ? "a" : node.type === "heading" ? "h" + node.level : tags[node.type],
    );
    if (node.type === "link") el.setAttribute("href", "#" + node.action_id);
    if (node.tone) el.dataset.tone = node.tone;
    el.append(...(node.children || []).map(draw));
    if (!el.textContent && /^(P|H\d)$/.test(el.tagName)) el.append(document.createElement("br"));
    return el;
}

/** The words in an element as lines of marked text and links. */
function lines(el: Node): Data[][] {
    const all: Data[][] = [[]];
    const walk = (node: Node, marks: string[], link: string) => {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent || "";
            if (!text) return;
            const line = all.at(-1)!;
            const leaf: Data = { type: "text", text, ...(marks.length ? { marks } : {}) };
            let into = line;
            if (link) {
                if (line.at(-1)?.action_id !== link)
                    line.push({ type: "link", action_id: link, children: [] });
                into = line.at(-1)!.children;
            }
            const last = into.at(-1);
            if (last?.type === "text" && String(last.marks || "") === String(marks))
                last.text += text;
            else into.push(leaf);
            return;
        }
        if (!(node instanceof HTMLElement)) return;
        if (node.tagName === "BR") {
            if (node.nextSibling || node.parentNode !== el) all.push([]);
            return;
        }
        if (/^(P|DIV|LI|H\d)$/.test(node.tagName) && all.at(-1)!.length) all.push([]);
        const mark = { B: "strong", STRONG: "strong", I: "emphasis", EM: "emphasis" }[node.tagName];
        const inside = mark && !marks.includes(mark) ? [...marks, mark].sort().reverse() : marks;
        const target = node.tagName === "A" ? node.getAttribute("href")?.slice(1) || "" : link;
        node.childNodes.forEach((child) => walk(child, inside, target));
    };
    el.childNodes.forEach((child) => walk(child, [], ""));
    if (all.length > 1 && !all.at(-1)!.length) all.pop();
    return all;
}

/** What the elements say now, as a document. */
function readBlocks(root: HTMLElement): Data[] {
    return [...root.childNodes].flatMap((node): Data[] => {
        const el = node instanceof HTMLElement ? node : null;
        const tag = el?.tagName || "";
        if (tag === "UL" || tag === "OL") {
            const items = [...el!.children].flatMap(lines);
            return items.length
                ? [
                      {
                          type: tag === "UL" ? "bullet_list" : "ordered_list",
                          children: items.map((children) => ({
                              type: "list_item",
                              children: [{ type: "paragraph", children }],
                          })),
                      },
                  ]
                : [];
        }
        const holder = el || Object.assign(document.createElement("p"), {});
        if (!el) holder.append(node.cloneNode());
        const plain = lines(holder).map((children) => ({ type: "paragraph", children }));
        if (tag === "BLOCKQUOTE") return convert(plain, "callout-" + (el!.dataset.tone || "neutral"));
        return /^H\d$/.test(tag)
            ? convert(plain, "heading-" + Math.min(4, Math.max(2, Number(tag[1]))))
            : plain;
    });
}

const letters = (node: Data): number =>
    node.type === "text"
        ? [...node.text].length
        : (node.children || []).reduce((sum: number, child: Data) => sum + letters(child), 0);

const empty: Data = { type: "doc", children: [{ type: "paragraph", children: [] }] };

/** Longer text, edited the way it looks: headings, lists, notes, bold, italic and links. */
export function RichBody({ title, field, value, change, lang, actions, ctx, limit = 20000 }: Data) {
    const box = useRef<HTMLDivElement>(null);
    const shown = useRef("");
    const range = useRef<Range | null>(null);
    const [at, setAt] = useState({ kind: "paragraph", bold: false, italic: false, link: "" });
    const [creating, create] = useState<Range | null>(null);
    const doc: Data = value?.[lang] || empty;
    const size = letters(doc);

    // Draw only what was changed elsewhere, so the caret stays while typing.
    useEffect(() => {
        const next = JSON.stringify(doc.children);
        if (next === shown.current) return;
        shown.current = next;
        box.current!.replaceChildren(...doc.children.map(draw));
    }, [doc]);

    /** Keep the place of the caret, because a menu or window takes the focus away. */
    const remember = () => {
        const selection = getSelection();
        if (!selection?.rangeCount || !box.current?.contains(selection.anchorNode)) return null;
        range.current = selection.getRangeAt(0).cloneRange();
        return selection.anchorNode!;
    };
    const blockAt = (node: Node | null) => {
        while (node && node.parentNode !== box.current) node = node.parentNode;
        return node ? [...box.current!.childNodes].indexOf(node as ChildNode) : -1;
    };
    useEffect(() => {
        const look = () => {
            const near = remember();
            if (!near) return;
            const el = near instanceof Element ? near : near.parentElement;
            const block = box.current!.childNodes[blockAt(near)] as HTMLElement | undefined;
            const tag = block?.tagName || "P";
            setAt({
                kind:
                    tag === "UL"
                        ? "bullet_list"
                        : tag === "OL"
                          ? "ordered_list"
                          : tag === "BLOCKQUOTE"
                            ? "callout-" + (block!.dataset.tone || "neutral")
                            : /^H\d$/.test(tag)
                              ? "heading-" + tag[1]
                              : "paragraph",
                bold: document.queryCommandState("bold"),
                italic: document.queryCommandState("italic"),
                link: el?.closest("a")?.getAttribute("href")?.slice(1) || "",
            });
        };
        document.addEventListener("selectionchange", look);
        return () => document.removeEventListener("selectionchange", look);
    }, []);

    const write = (children: Data[]) => {
        const blocks = children.length ? children : empty.children;
        shown.current = JSON.stringify(blocks);
        const next = { ...value, [lang]: { type: "doc", children: blocks } };
        if (!letters({ children: blocks })) delete next[lang];
        change(Object.keys(next).length ? next : undefined);
    };
    const typed = () => write(readBlocks(box.current!));
    /** Return to the selected words, or to those selected before a window opened. */
    const back = (words?: Range | null) => {
        if (words) range.current = words;
        else remember();
        box.current!.focus();
        if (!range.current) return;
        const selection = getSelection()!;
        selection.removeAllRanges();
        selection.addRange(range.current);
    };
    const command = (name: string) => {
        back();
        document.execCommand("styleWithCSS", false, "false");
        // The browser reports the change, and onInput stores it.
        document.execCommand(name);
    };
    function link(id: string, words?: Range | null) {
        back(words);
        const selection = getSelection()!;
        // With only a caret, the whole link or word under it is meant.
        const near = selection.anchorNode;
        const old = (near instanceof Element ? near : near?.parentElement)?.closest("a");
        if (old && box.current!.contains(old)) selection.selectAllChildren(old);
        else if (selection.isCollapsed) {
            selection.modify("move", "backward", "word");
            selection.modify("extend", "forward", "word");
        }
        document.execCommand(id ? "createLink" : "unlink", false, id && "#" + id);
    }
    function turnInto(kind: string) {
        remember();
        const blocks = readBlocks(box.current!);
        const all = box.current!.childNodes.length;
        // An empty box or loose text can hold fewer elements than blocks.
        const same = all === blocks.length;
        const first = same ? Math.max(0, blockAt(range.current?.startContainer || null)) : 0;
        const last = same
            ? Math.max(first, blockAt(range.current?.endContainer || null))
            : blocks.length - 1;
        const made = convert(
            blocks.length ? blocks.slice(first, last + 1) : empty.children,
            kind,
        );
        const next = [...blocks.slice(0, first), ...made, ...blocks.slice(last + 1)];
        box.current!.replaceChildren(...next.map(draw));
        write(next);
        box.current!.focus();
        const selection = getSelection()!;
        selection.selectAllChildren(box.current!.childNodes[first + made.length - 1]);
        selection.collapseToEnd();
    }
    const known: Data[] = actions;
    return (
        <div className="k-rich" data-field={field}>
            <span>{title}</span>
            <div className="k-rich-tools" role="toolbar" aria-label={"Style of " + title}>
                <select
                    aria-label="Kind of text"
                    value={at.kind}
                    onChange={(event) => turnInto(event.target.value)}
                >
                    {kinds.map(([key, name]) => (
                        <option key={key} value={key}>
                            {name}
                        </option>
                    ))}
                </select>
                {(
                    [
                        ["bold", "Bold", Bold, at.bold],
                        ["italic", "Italic", Italic, at.italic],
                    ] as const
                ).map(([name, words, Glyph, on]) => (
                    <button
                        key={name}
                        type="button"
                        className="k-icon"
                        aria-label={words}
                        title={words}
                        aria-pressed={on}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => command(name)}
                    >
                        <Glyph size={16} />
                    </button>
                ))}
                <label className="k-rich-link">
                    <Link2 size={16} />
                    <select
                        aria-label="Link of the selected words"
                        value={at.link}
                        onChange={(event) =>
                            event.target.value === "+"
                                ? (remember(), create(range.current || document.createRange()))
                                : link(event.target.value)
                        }
                    >
                        <option value="">{at.link ? "Remove link" : "Add a link"}</option>
                        {at.link && !known.some((item) => item.id === at.link) && (
                            <option value={at.link}>
                                {at.link === UNLINKED ? "Choose a link" : "Missing link: " + at.link}
                            </option>
                        )}
                        {known.map((item) => (
                            <option key={item.id} value={item.id}>
                                {linkName(item)}
                            </option>
                        ))}
                        {ctx?.putAction && <option value="+">New link…</option>}
                    </select>
                </label>
                {at.link && (
                    <button
                        type="button"
                        className="k-icon"
                        aria-label="Remove link"
                        title="Remove link"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => link("")}
                    >
                        <Unlink size={16} />
                    </button>
                )}
            </div>
            <div
                ref={box}
                className="k-rich-field"
                role="textbox"
                aria-multiline="true"
                aria-label={title}
                contentEditable={ctx?.edit !== false}
                suppressContentEditableWarning
                spellCheck
                onInput={typed}
                onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
                onClick={(event) => {
                    if ((event.target as Element).closest("a")) event.preventDefault();
                }}
                onDrop={(event) => event.preventDefault()}
                onPaste={(event) => {
                    // Only the words are pasted, so foreign styles never reach a page.
                    event.preventDefault();
                    document.execCommand(
                        "insertText",
                        false,
                        event.clipboardData.getData("text/plain").replace(/\r/g, ""),
                    );
                }}
            />
            {size > limit * 0.8 && (
                <small role={size > limit ? "alert" : undefined}>
                    {size.toLocaleString("en")} of {limit.toLocaleString("en")} letters
                </small>
            )}
            {creating && (
                <LinkDialog
                    used={known.map((item) => item.id)}
                    ctx={ctx}
                    close={() => create(null)}
                    save={(made) => {
                        create(null);
                        requestAnimationFrame(() => {
                            ctx.putAction(made);
                            link(made.id, creating);
                        });
                    }}
                />
            )}
        </div>
    );
}
