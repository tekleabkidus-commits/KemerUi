import type { Data } from "../model";
import { Tabs } from "./ui";

/** The categories of the designs. A new design needs no change here, only a `group`. */
export const groups = [
    ["football", "Football"],
    ["holiday", "Holidays"],
    ["other", "Other"],
] as const;
export const kinds = [
    ["all", "All holidays"],
    ["ethiopian", "Ethiopian"],
    ["muslim", "Muslim"],
    ["world", "International"],
] as const;
const moods = [
    ["happy", "Happy, they won"],
    ["sad", "Sad, they lost"],
] as const;

/** What a person chose to look at. */
export interface Chosen {
    group: string;
    kind: string;
    mood: string;
}
export const everything: Chosen = { group: "all", kind: "all", mood: "happy" };

const own = (design: Data) => design.id !== design.from;
const isIn = (design: Data, group: string) =>
    group === "all" || (group === "own" ? own(design) : (design.group || "other") === group);
export const chosen = (designs: Data[], at: Chosen): Data[] =>
    designs.filter(
        (one) =>
            isIn(one, at.group) &&
            (at.group !== "football" || !one.mood || one.mood === at.mood) &&
            (at.group !== "holiday" || at.kind === "all" || one.kind === at.kind),
    );

/** Show one category of designs: football, holidays and the others. */
export function DesignFilter({
    designs,
    at,
    set,
}: {
    designs: Data[];
    at: Chosen;
    set: (at: Chosen) => void;
}) {
    const tabs = [["all", "All"], ...groups, ["own", "Your own"]]
        .map(([key, name]) => [key, name, designs.filter((one) => isIn(one, key)).length] as const)
        .filter(([key, , count]) => key === "all" || count);
    return (
        <div className="k-filter">
            <Tabs
                label="Category"
                items={tabs}
                active={at.group}
                set={(group) => set({ ...at, group })}
            />
            {at.group === "football" && (
                <Tabs
                    label="Mood"
                    items={[...moods]}
                    active={at.mood}
                    set={(mood) => set({ ...at, mood })}
                />
            )}
            {at.group === "holiday" && (
                <Tabs
                    label="Kind of holiday"
                    items={[...kinds]}
                    active={at.kind}
                    set={(kind) => set({ ...at, kind })}
                />
            )}
        </div>
    );
}

/** Choose a design from a list, with its category above it. */
export function DesignOptions({ designs }: { designs: Data[] }) {
    return groups.map(([key, name]) => {
        const list = designs.filter((one) => isIn(one, key));
        return (
            !!list.length && (
                <optgroup key={key} label={name}>
                    {list.map((design) => (
                        <option key={design.id} value={design.id}>
                            {design.name}
                        </option>
                    ))}
                </optgroup>
            )
        );
    });
}
