import registry from "../../contracts/design_options.json";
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
/** What a visitor's page needs to know. The editor asks starter-content, which
 * also knows the names: the catalogue is too heavy for a phone. */
export function designGroup(type: string): Data {
    return designFamilies.find((group) => group.type_key === type) || {
        type_key: type,
        designs: [],
        animations: moduleAnimations,
        motion_only: true,
    };
}
/** Layouts of the icon navigation with one look of their own, and motion only on or off. */
export const ownLook = (n: Data | undefined): boolean =>
    n?.type_key === "icon_navigation" && ["slim_bar", "tickets"].includes(n.variant);
export function moduleMotion(type: string, content: Data): string | undefined {
    const group = designGroup(type);
    return group.motion_only && moduleAnimations.some((choice) => choice.key === content.animation_style)
        ? content.animation_style : undefined;
}
