/**
 * The Excel list of personal codes. The browser reads the file and checks it,
 * so that every mistake shows before anything is saved. The server checks the
 * rows again.
 */
import { premium } from "./premium";

export const columns = [
    "Player ID",
    "Promo code",
    "Amount",
    "Design",
    "Start",
    "End",
    "Message",
    "Rule",
];
export type Cell = string | number | undefined;
export interface Row {
    /** The number of the row in the file. */
    n: number;
    player: string;
    code: string;
    amount: number;
    design: string;
    /** Moments, or 0 for an empty cell. */
    start: number;
    end: number;
    message: string;
    rule: string;
    /** A row with a mistake is not saved. */
    mistakes: string[];
    /** Good to know, and no mistake. */
    notes: string[];
}
export const MOST = 5000;

const MINUTE = 60000;
const OFFSET = 180 * MINUTE;
/** A date cell of Excel, or a date that somebody typed as text. In GMT+3. */
function moment(value: Cell, column: string, mistakes: string[]): number {
    if (value === "" || value === undefined) return 0;
    // Excel counts days since the end of 1899.
    if (typeof value === "number" || /^\d{5}(\.\d+)?$/.test(value))
        return Math.round((Number(value) - 25569) * 1440) * MINUTE - OFFSET;
    let found = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/.exec(value);
    let parts = found && [found[1], found[2], found[3], found[4], found[5]];
    if (!parts) {
        found = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[ T]+(\d{1,2}):(\d{2}))?/.exec(value);
        parts = found && [found[3], found[2], found[1], found[4], found[5]];
    }
    const [year, month, day, hour, minute] = (parts || []).map((part) => Number(part || 0));
    if (!parts || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
        mistakes.push(`${column} is not a date I can read. Write it like 2027-01-15 10:00`);
        return 0;
    }
    return Date.UTC(year, month - 1, day, hour, minute) - OFFSET;
}

/** The rows of a sheet as players and codes, with the mistakes of each one. */
export function check(grid: Cell[][], now: number): Row[] {
    const low = (value: Cell) =>
        String(value ?? "")
            .trim()
            .toLowerCase();
    const text = (value: Cell) =>
        typeof value === "number"
            ? Number.isInteger(value)
                ? value.toFixed(0)
                : String(value)
            : String(value ?? "").trim();
    const top = grid
        .slice(0, 10)
        .findIndex((row) => row && [...row].some((cell) => low(cell) === "player id"));
    if (top < 0)
        throw Error(
            "The file has no Player ID column. Start from the sample file and keep its first row.",
        );
    const places = columns.map((name) =>
        [...grid[top]].findIndex((cell) => low(cell) === low(name)),
    );
    const missing = columns.slice(0, 3).filter((_, i) => places[i] < 0);
    if (missing.length)
        throw Error(
            `The file has no ${missing.join(" or ")} column. Start from the sample file and keep its first row.`,
        );
    const rows: Row[] = [];
    const players: Record<string, number> = {};
    const codes: Record<string, number> = {};
    for (let i = top + 1; i < grid.length; i++) {
        const cells = places.map((at) => (at < 0 ? "" : (grid[i]?.[at] ?? "")));
        if (cells.every((cell) => text(cell) === "")) continue;
        const mistakes: string[] = [];
        const notes: string[] = [];
        const player = text(cells[0]);
        const code = text(cells[1]);
        const amount =
            typeof cells[2] === "number"
                ? cells[2]
                : Number(String(cells[2]).replace(/[,\s]|ብር/g, ""));
        if (!player) mistakes.push("Player ID is empty");
        else if (typeof cells[0] === "number" && cells[0] >= 1e15)
            mistakes.push("Excel shortened this ID. Set the column to Text");
        else if (!/^[A-Za-z0-9_-]{3,32}$/.test(player))
            mistakes.push("Player ID has a sign or a space in it");
        if (!code) mistakes.push("Promo code is empty");
        else if (/\s/.test(code)) mistakes.push("Promo code has a space in it");
        else if (code.length > 24) mistakes.push("Promo code is longer than 24");
        if (!(amount > 0) || !Number.isInteger(amount) || amount > 9999999)
            mistakes.push("Amount must be a whole number, like 500");
        const wanted = low(cells[3]);
        const design = wanted
            ? premium.find((one) => one.excel.toLowerCase() === wanted)
            : premium[1];
        if (!design)
            mistakes.push(
                `Design “${text(cells[3]).slice(0, 20)}” is unknown. Use VIP, Normal or Loyal`,
            );
        const [start, end] = [cells[4], cells[5]].map((cell, j) =>
            moment(typeof cell === "string" ? cell.trim() : cell, columns[4 + j], mistakes),
        );
        if (end && start && end <= start) mistakes.push("End is before Start");
        else if (end && end <= now) mistakes.push("End has already passed");
        else if (Math.max(start, end) > now + 1090 * 864e5)
            mistakes.push("The date is more than three years away");
        if (player) {
            if (players[player])
                notes.push(
                    `Another code for the player in row ${players[player]}. Both show as slides`,
                );
            else players[player] = i + 1;
        }
        if (code) {
            const key = code.toLowerCase();
            if (codes[key])
                mistakes.push(`Same code as row ${codes[key]}. Every code must be different`);
            else codes[key] = i + 1;
        }
        rows.push({
            n: i + 1,
            player,
            code,
            amount: amount > 0 ? amount : 0,
            design: (design || premium[1]).id,
            start,
            end,
            message: text(cells[6]).slice(0, 60),
            rule: text(cells[7]).slice(0, 90),
            mistakes,
            notes,
        });
    }
    if (!rows.length) throw Error("The file has no players in it yet.");
    if (rows.length > MOST)
        throw Error(`One file can have up to ${MOST} players. Split it into two files.`);
    return rows;
}

/** The cells of the first sheet of an .xlsx file: a zip with XML inside. */
export async function read(file: File): Promise<Cell[][]> {
    if (!/\.xlsx$/i.test(file.name))
        throw Error(
            "Please choose an Excel file that ends in .xlsx. In Excel, use Save as to make one.",
        );
    if (file.size > 8e6)
        throw Error("This file is over 8 MB. Remove pictures and extra sheets, then try again.");
    const broken = "This is not a working Excel file. If it has a password, remove it first.";
    const bytes = new Uint8Array(await file.arrayBuffer());
    const view = new DataView(bytes.buffer);
    let end = bytes.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw Error(broken);
    const names = new TextDecoder();
    const entries = new Map<string, { packed: number; size: number; full: number; at: number }>();
    let at = view.getUint32(end + 16, true);
    for (let i = 0, count = view.getUint16(end + 10, true); i < count; i++) {
        const length = view.getUint16(at + 28, true);
        entries.set(names.decode(bytes.subarray(at + 46, at + 46 + length)), {
            packed: view.getUint16(at + 10, true),
            size: view.getUint32(at + 20, true),
            full: view.getUint32(at + 24, true),
            at: view.getUint32(at + 42, true),
        });
        at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    const part = async (name: string): Promise<Document | null> => {
        const entry = entries.get(name);
        if (!entry) return null;
        if (entry.full > 6e7) throw Error("This file is too big to read here.");
        const from =
            entry.at +
            30 +
            view.getUint16(entry.at + 26, true) +
            view.getUint16(entry.at + 28, true);
        const raw = bytes.subarray(from, from + entry.size);
        const open = entry.packed
            ? await new Response(
                  new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
              ).arrayBuffer()
            : raw;
        return new DOMParser().parseFromString(names.decode(open), "text/xml");
    };
    const all = (node: Document | Element, name: string) => [
        ...node.getElementsByTagNameNS("*", name),
    ];
    const book = await part("xl/workbook.xml");
    const links = await part("xl/_rels/workbook.xml.rels");
    const first = book && all(book, "sheet")[0];
    if (!first || !links) throw Error(broken);
    const id = [...first.attributes].find((one) => one.localName === "id" && one.name !== "id");
    const target =
        all(links, "Relationship")
            .find((one) => one.getAttribute("Id") === id?.value)
            ?.getAttribute("Target") || "worksheets/sheet1.xml";
    const sheet = await part(target[0] === "/" ? target.slice(1) : "xl/" + target);
    if (!sheet) throw Error("The first sheet could not be read.");
    const words = (node: Element) =>
        all(node, "t")
            .filter((one) => (one.parentNode as Element).localName !== "rPh")
            .map((one) => one.textContent)
            .join("");
    const shared = await part("xl/sharedStrings.xml");
    const strings = shared ? all(shared, "si").map(words) : [];
    const grid: Cell[][] = [];
    for (const cell of all(sheet, "c")) {
        const place = /^([A-Z]+)(\d+)$/.exec(cell.getAttribute("r") || "");
        if (!place) continue;
        const column = [...place[1]].reduce((sum, c) => sum * 26 + c.charCodeAt(0) - 64, 0) - 1;
        if (column > 40 || Number(place[2]) > 100000) continue;
        const type = cell.getAttribute("t");
        const value = all(cell, "v")[0]?.textContent;
        const found: Cell =
            type === "s"
                ? strings[Number(value)]
                : type === "inlineStr"
                  ? words(cell)
                  : value === undefined || value === null || value === ""
                    ? ""
                    : type === "str" || type === "e" || type === "d"
                      ? value
                      : Number(value);
        if (found !== "" && found !== undefined)
            (grid[Number(place[2]) - 1] ??= [])[column] = found;
    }
    return grid;
}
