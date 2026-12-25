import registry from "../../contracts/design_options.json";
import catalogue from "../../contracts/module_catalogue.json";
import type { Data } from "./model";

/** Stable collections: aliases reuse an approved presentation without a new ID. */
export const designGroups: Data[] = registry.groups;
export const designFamilies: Data[] = designGroups.flatMap((group) => [
    group,
    ...(group.compatible_modules || []).map((compatible: Data) => ({
        ...group,
        ...compatible,
        source_type_key: group.type_key,
    })),
]);
export const moduleAnimations: Data[] = registry.module_animations;
export function designGroup(type: string): Data | undefined {
    const existing = designFamilies.find((group) => group.type_key === type);
    if (existing) return existing;
    const family = catalogue.modules.find((item) => item.type_key === type);
    return family ? {
        number: 1,
        module_id: family.id,
        type_key: family.type_key,
        label: family.name,
        variant: family.default_variant,
        collection: null,
        designs: [],
        animations: moduleAnimations,
        motion_only: true,
    } : undefined;
}
export function moduleMotion(type: string, content: Data): string | undefined {
    const group = designGroup(type);
    return group?.motion_only && moduleAnimations.some((choice) => choice.key === content.animation_style)
        ? content.animation_style : undefined;
}
