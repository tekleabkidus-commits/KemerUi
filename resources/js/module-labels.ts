import catalogue from "../../contracts/module_catalogue.json";

type ModuleIdentity = { id?: string; type_key?: string; name?: string };

/** Editorial names only. Stored type keys, module IDs and layouts never change. */
export const updatedModuleLabels = [
    { id: "M03", type_key: "icon_navigation", number: 1, name: "1. Animated icon navigation", aliases: "category navigation icons circular logo animated strip" },
    { id: "M07", type_key: "payment_actions", number: 2, name: "2. Payment banners", aliases: "deposit withdrawal payments compact strip" },
    { id: "M14", type_key: "countdown", number: 3, name: "3. Countdown banners", aliases: "countdowns campaign timer inline" },
    { id: "M16", type_key: "social_strip", number: 4, name: "4. Social banners", aliases: "telegram social single strip" },
    { id: "M28", type_key: "sticky_actions", number: 5, name: "5. Floating & sticky banners", aliases: "sticky action bar floating buttons" },
    { id: "M04", type_key: "promotion_collection", number: 6, name: "6. Promotion cards carousel", aliases: "promotions bonuses cashback cards carousel" },
    { id: "M15", type_key: "support_panel", number: 7, name: "7. Support & contact panels", aliases: "contact us support channels help panel" },
] as const;

function original(value: string | ModuleIdentity): ModuleIdentity | undefined {
    if (typeof value !== "string") return value;
    return catalogue.modules.find((family) => family.type_key === value || family.id === value);
}

function updated(value: string | ModuleIdentity) {
    const family = original(value);
    return updatedModuleLabels.find((entry) =>
        entry.type_key === family?.type_key || entry.id === family?.id,
    );
}

const plainLabel = (value: string) =>
    value.replace(/[_-]/g, " ").replace(/^./, (letter) => letter.toUpperCase());

export function moduleDisplayName(value: string | ModuleIdentity): string {
    const family = original(value);
    return updated(value)?.name || family?.name || plainLabel(
        typeof value === "string" ? value : value.type_key || value.id || "Module",
    );
}

export function updatedModuleNumber(value: string | ModuleIdentity): number | undefined {
    return updated(value)?.number;
}

/** Keep the original terminology searchable alongside the new numbered names. */
export function moduleSearchTerms(value: string | ModuleIdentity): string {
    const family = original(value);
    const source = catalogue.modules.find((entry) =>
        entry.type_key === family?.type_key || entry.id === family?.id,
    );
    return [moduleDisplayName(value), family?.id, family?.type_key,
        source?.name, updated(value)?.aliases].filter(Boolean).join(" ");
}

/** Fresh presentation records: never sort or rename the canonical catalogue. */
export function moduleChoices<T extends ModuleIdentity>(families: readonly T[]): T[] {
    return families.map((family, index) => ({
        family: { ...family, name: moduleDisplayName(family) },
        order: updatedModuleNumber(family) ?? 1000 + index,
    })).sort((a, b) => a.order - b.order).map(({ family }) => family);
}

export function moduleChoiceGroups<T extends ModuleIdentity>(families: readonly T[]) {
    const choices = moduleChoices(families);
    return [
        {
            key: "updated",
            label: "Updated modules · 1–7",
            description: "The seven edited module families, with their design and animation choices.",
            modules: choices.filter((family) => updatedModuleNumber(family) !== undefined),
        },
        {
            key: "other",
            label: "Other modules",
            description: "The remaining original module families.",
            modules: choices.filter((family) => updatedModuleNumber(family) === undefined),
        },
    ].filter((group) => group.modules.length > 0);
}

export const editorialModules = moduleChoices(catalogue.modules);
