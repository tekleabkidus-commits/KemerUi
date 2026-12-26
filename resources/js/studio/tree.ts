import { copy, label, type Data } from "../model";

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
            : label(n.type_key || n.kind).replace(/^\d+\. /, "");
    const c = n.content || {};
    const first = (c.items || c.slides || c.actions || [])[0] || {};
    const hint = [c.headline, c.heading, c.title, c.message, c.label, first.title, first.headline]
        .map((value) => text(value?.en))
        .find(Boolean);
    return { name, hint: hint || "" };
}
