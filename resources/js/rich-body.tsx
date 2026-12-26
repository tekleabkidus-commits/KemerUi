import { useState } from "react";
import { label, type Data } from "./model";

const text = (): Data => ({ type: "text", text: "" });
const paragraph = (): Data => ({ type: "paragraph", children: [text()] });
function block(type: string): Data {
    if (type === "heading") return { type, level: 2, children: [text()] };
    if (type === "callout")
        return { type, tone: "information", children: [paragraph()] };
    if (type === "list_item") return { type, children: [paragraph()] };
    if (type === "ordered_list" || type === "bullet_list")
        return { type, children: [block("list_item")] };
    if (type === "text") return text();
    return paragraph();
}
function count(node: Data): number {
    return node.type === "text"
        ? Array.from(node.text || "").length
        : (node.children || []).reduce(
              (sum: number, child: Data) => sum + count(child),
              0,
          );
}

// Edit one node at a time. Replacing the document from a flattened string
// would destroy links, marks, lists and the outline on the first keystroke.
export function RichBody({ field, value, change, lang, actions }: Data) {
    const [notice, announce] = useState("");
    const doc = value?.[lang] || { type: "doc", children: [paragraph()] };
    const length = count(doc);
    const ids = Array.from(
        new Set<string>(actions.map((a: Data) => a.id).filter(Boolean)),
    );
    function group(node: Data, save: (node: Data) => void, path: string) {
        const rows: Data[] = node.children || [];
        const inline = ["heading", "paragraph"].includes(node.type);
        const types =
            node.type === "doc"
                ? [
                      "paragraph",
                      "heading",
                      "bullet_list",
                      "ordered_list",
                      "callout",
                  ]
                : inline || node.type === "link"
                  ? ["text"]
                  : node.type.endsWith("_list")
                    ? ["list_item"]
                    : ["paragraph"];
        const limit =
            node.type === "doc"
                ? 200
                : inline || node.type === "link"
                  ? 100
                  : node.type.endsWith("_list")
                    ? 50
                    : 20;
        const write = (children: Data[]) => save({ ...node, children });
        return (
            <>
                {rows.map((item, i) => {
                    const key = path + "." + (i + 1);
                    const pointer =
                        field +
                        "." +
                        lang +
                        key
                            .split(".")
                            .slice(1)
                            .map((n) => ".children." + (Number(n) - 1))
                            .join("");
                    const edit = (next: Data) =>
                        write(rows.map((o, j) => (i === j ? next : o)));
                    const shift = (by: number) => {
                        const next = [...rows];
                        next.splice(i, 1);
                        next.splice(i + by, 0, item);
                        write(next);
                    };
                    return (
                        <fieldset
                            data-field={pointer}
                            key={i}
                            className="k-rich-field"
                        >
                            <legend>
                                {label(item.type)} {key}
                            </legend>
                            {item.type === "heading" && (
                                <label>
                                    Heading depth
                                    <select
                                        data-field={pointer + ".level"}
                                        value={item.level}
                                        onChange={(e) =>
                                            edit({
                                                ...item,
                                                level: Number(e.target.value),
                                            })
                                        }
                                    >
                                        {[2, 3, 4].map((n) => (
                                            <option key={n}>{n}</option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {item.type === "callout" && (
                                <label>
                                    Callout tone
                                    <select
                                        data-field={pointer + ".tone"}
                                        value={item.tone}
                                        onChange={(e) =>
                                            edit({
                                                ...item,
                                                tone: e.target.value,
                                            })
                                        }
                                    >
                                        {[
                                            "neutral",
                                            "information",
                                            "warning",
                                            "success",
                                        ].map((t) => (
                                            <option key={t}>{t}</option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {item.type === "link" && (
                                <label>
                                    Link destination
                                    <select
                                        data-field={pointer + ".action_id"}
                                        value={item.action_id}
                                        onChange={(e) =>
                                            edit({
                                                ...item,
                                                action_id: e.target.value,
                                            })
                                        }
                                    >
                                        {!ids.includes(item.action_id) && (
                                            <option
                                                data-field={
                                                    pointer + ".action_id"
                                                }
                                                value={item.action_id}
                                            >
                                                Missing destination
                                            </option>
                                        )}
                                        {ids.map((id) => (
                                            <option key={id}>{id}</option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {item.type === "text" ? (
                                <>
                                    <label>
                                        Text {key} · {lang}
                                        <textarea
                                            data-field={pointer + ".text"}
                                            lang={lang}
                                            rows={3}
                                            value={item.text}
                                            onPaste={(e) => {
                                                const data = e.clipboardData;
                                                if (
                                                    data.getData("text/html") ||
                                                    /<\/?[a-z][^>]*>/i.test(
                                                        data.getData(
                                                            "text/plain",
                                                        ),
                                                    )
                                                ) {
                                                    e.preventDefault();
                                                    announce(
                                                        "Formatted paste rejected. Paste plain text without markup.",
                                                    );
                                                }
                                            }}
                                            onChange={(e) => {
                                                announce("");
                                                edit({
                                                    ...item,
                                                    text: e.target.value,
                                                });
                                            }}
                                        />
                                    </label>
                                    <div className="k-inline">
                                        {["strong", "emphasis"].map((mark) => {
                                            const marks: string[] =
                                                item.marks || [];
                                            const checked =
                                                marks.includes(mark);
                                            return (
                                                <button
                                                    key={mark}
                                                    type="button"
                                                    aria-pressed={checked}
                                                    onClick={() =>
                                                        edit({
                                                            ...item,
                                                            marks: checked
                                                                ? marks.filter(
                                                                      (x) =>
                                                                          x !==
                                                                          mark,
                                                                  )
                                                                : [
                                                                      ...marks,
                                                                      mark,
                                                                  ],
                                                        })
                                                    }
                                                >
                                                    {mark === "strong"
                                                        ? "Bold"
                                                        : "Italic"}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </>
                            ) : (
                                group(item, edit, key)
                            )}
                            {rows.length > 1 && (
                                <div className="k-inline">
                                    <button
                                        type="button"
                                        disabled={!i}
                                        onClick={() => shift(-1)}
                                    >
                                        Move earlier
                                    </button>
                                    <button
                                        type="button"
                                        disabled={i === rows.length - 1}
                                        onClick={() => shift(1)}
                                    >
                                        Move later
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            write(
                                                rows.filter((_, j) => i !== j),
                                            )
                                        }
                                    >
                                        Remove {label(item.type).toLowerCase()}
                                    </button>
                                </div>
                            )}
                        </fieldset>
                    );
                })}
                {rows.length < limit && (
                    <div className="k-inline">
                        {types.map((type) => (
                            <button
                                type="button"
                                key={type}
                                onClick={() => write([...rows, block(type)])}
                            >
                                Add {label(type).toLowerCase()}
                            </button>
                        ))}
                        {inline && (
                            <button
                                type="button"
                                disabled={!ids.length}
                                onClick={() =>
                                    write([
                                        ...rows,
                                        {
                                            type: "link",
                                            action_id: ids[0],
                                            children: [text()],
                                        },
                                    ])
                                }
                            >
                                Add link
                            </button>
                        )}
                    </div>
                )}
            </>
        );
    }
    return (
        <fieldset className="k-rich">
            <legend>Body · {lang}</legend>
            <small>
                Use plain text. Links use the destinations available to this
                module. Headings follow the module heading.
            </small>
            <p role="status">{notice}</p>
            {group(doc, (next) => change({ ...value, [lang]: next }), lang)}
            <p role={length > 20000 ? "alert" : undefined}>
                {length} / 20,000 characters
            </p>
            {value?.[lang] && (
                <button
                    type="button"
                    onClick={() => {
                        const next = { ...value };
                        delete next[lang];
                        change(Object.keys(next).length ? next : undefined);
                    }}
                >
                    Clear this language
                </button>
            )}
        </fieldset>
    );
}
