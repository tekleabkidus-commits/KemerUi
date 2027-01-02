import { copy, label, UNLINKED, type Data } from "../model";

/** One section in the outline, with the list it belongs to. */
export interface Row {
    n: Data;
    parent: string;
    depth: number;
    i: number;
    siblings: Data[];
}

export function outline(nodes: Data[], parent = "", depth = 0): Row[] {
    return nodes.flatMap((n, i) => [
        { n, parent, depth, i, siblings: nodes },
        ...outline(n.children || [], n.id, depth + 1),
    ]);
}

/** Change the list of children of one container. An empty parent is the page itself. */
export function change(nodes: Data[], parent: string, f: (list: Data[]) => Data[]): Data[] {
    if (!parent) return f(nodes);
    return nodes.map((n) =>
        !n.children
            ? n
            : n.id === parent
              ? { ...n, children: f(n.children) }
              : { ...n, children: change(n.children, parent, f) },
    );
}

export const replace = (nodes: Data[], row: Row, next: Data) =>
    change(nodes, row.parent, (list) => list.map((n) => (n.id === row.n.id ? next : n)));

export const remove = (nodes: Data[], row: Row) =>
    change(nodes, row.parent, (list) => list.filter((n) => n.id !== row.n.id));

export const insert = (nodes: Data[], parent: string, at: number, n: Data) =>
    change(nodes, parent, (list) => [...list.slice(0, at), n, ...list.slice(at)]);

export function move(nodes: Data[], row: Row, to: number): Data[] {
    return change(nodes, row.parent, (list) => {
        const rest = list.filter((n) => n.id !== row.n.id);
        rest.splice(to, 0, row.n);
        return rest;
    });
}

export function duplicate(nodes: Data[], row: Row): { nodes: Data[]; id: string } {
    const n = copy(row.n);
    return { nodes: insert(nodes, row.parent, row.i + 1, n), id: n.id };
}

const height = (n: Data): number => 1 + Math.max(0, ...(n.children || []).map(height));

/**
 * Groups this section can move into. Sections inside tabs belong to their tab,
 * and the renderer allows three levels.
 */
export function groupsFor(rows: Row[], row: Row): Row[] {
    const type = (id: string) => rows.find(({ n }) => n.id === id)?.n.type_key;
    if (type(row.parent) === "tabs") return [];
    const own = new Set(outline([row.n]).map(({ n }) => n.id));
    return rows.filter(
        (target) =>
            target.n.kind === "group" &&
            target.n.id !== row.parent &&
            !own.has(target.n.id) &&
            target.depth + 1 + height(row.n) <= 3 &&
            type(target.parent) !== "tabs",
    );
}

export const moveInto = (nodes: Data[], row: Row, parent: string) =>
    change(remove(nodes, row), parent, (list) => [...list, row.n]);

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** "Hero banner" and the first words people see in it. */
export function describe(n: Data): { name: string; hint: string } {
    const name =
        n.kind === "shared_module"
            ? "Shared section"
            : n.kind === "promo_widget"
              ? "Promo code"
              : n.kind === "feature_widget"
                ? "Features"
              : n.kind === "winners_widget"
                ? "Winners"
              : n.type_key === "icon_navigation" && n.variant === "slim_bar"
                ? "Quick menu"
              : n.type_key === "icon_navigation" && n.variant === "tickets"
                ? "Quick access"
              : label(n.type_key || n.kind).replace(/^\d+\. /, "");
    const c = n.content || {};
    const first = (c.items || c.slides || c.actions || [])[0] || {};
    const hint = [c.headline, c.heading, c.title, c.message, c.label, first.title, first.headline]
        .map((value) => text(value?.en))
        .find(Boolean);
    return { name, hint: hint || "" };
}

const linkField = (field: string) =>
    field !== "expiry_action" &&
    /(^action$|^action_id$|_action$|_action_id$|^action_ref$)/.test(field);

/**
 * Give every button that has no link yet the same one. A shared link is only
 * named; a new one is stored in each section that uses it.
 */
export function fillLinks(value: any, link: Data, shared: boolean): any {
    if (Array.isArray(value)) return value.map((item) => fillLinks(item, link, shared));
    if (!value || typeof value !== "object") return value;
    let used = false;
    const next = Object.fromEntries(
        Object.entries(value).map(([key, item]) => {
            if (item === UNLINKED && linkField(key)) return [key, link.id];
            return [key, fillLinks(item, link, shared)];
        }),
    );
    if (value.kind === "module" && !shared)
        used =
            JSON.stringify({ ...next, children: 0 }) !== JSON.stringify({ ...value, children: 0 });
    return used ? { ...next, actions: [...(value.actions || []), link] } : next;
}

/** A sentence for a message about one field: which section, which field, what to do. */
export function explain(message: string, document?: Data): string {
    const [, pointer, text] = message.match(/^(\/\S+)\s*·?\s*([\s\S]*)$/) || [];
    if (!pointer) return message;
    if (pointer === "/nodes") return "Add a section to the page first.";
    const parts = pointer.slice(1).split("/");
    let at: any = document;
    let section = "";
    while (["nodes", "children"].includes(parts[0]) && parts.length > 1) {
        at = at?.[parts.shift()!]?.[Number(parts.shift())];
        if (at?.kind) section = describe(at).name;
    }
    if (at?.type_key && !section) section = describe(at).name;
    const item = parts.map(Number).find((part) => !Number.isNaN(part));
    const field = label(
        parts.filter((part) => Number.isNaN(Number(part)) && part !== "en").at(-1) || "",
    );
    const count = text.match(/at least (\d+)/)?.[1];
    const most = text.match(/(?:at most|Maximum string length is) (\d+)/)?.[1];
    const problem = count
        ? "needs at least " + count
        : most
          ? "can have at most " + most
          : /required|Minimum string|type: string|null/.test(text)
            ? "is empty"
            : "is not right yet";
    const one = { records: "row", fields: "question" }[parts[0]] || "item";
    const place = [section, item === undefined ? "" : one + " " + (item + 1)]
        .filter(Boolean)
        .join(", ")
        .replace(/^./, (letter) => letter.toUpperCase());
    return (
        (place ? place + ": " : "") + (place ? field.toLowerCase() : field) + " " + problem + "."
    );
}
