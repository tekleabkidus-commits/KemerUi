import registry from "../../contracts/design_options.json.js";
import catalogue from "../../contracts/module_catalogue.json.js";
/** Stable collections: aliases reuse an approved presentation without a new ID. */
export const designGroups = registry.groups;
export const designFamilies = designGroups.flatMap((group) => [
    group,
    ...(group.compatible_modules || []).map((compatible) => ({
        ...group,
        ...compatible,
        source_type_key: group.type_key,
    })),
]);
export const moduleAnimations = registry.module_animations;
export function designGroup(type) {
    const existing = designFamilies.find((group) => group.type_key === type);
    if (existing)
        return existing;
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
export function moduleMotion(type, content) {
    const group = designGroup(type);
    return group?.motion_only && moduleAnimations.some((choice) => choice.key === content.animation_style)
        ? content.animation_style : undefined;
}
