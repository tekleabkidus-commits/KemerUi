import registry from "../../contracts/bundled_icons.json.js";
const icons = registry;
// Only files in the shipped registry may be rendered. Drafts store a key.
export function bundledIcon(key) {
    return Object.hasOwn(icons, key) ? icons[key] : undefined;
}
export const glyphKeys = Object.keys(icons).filter((key) => typeof icons[key] === "string");
// Registry order is the supplied Fast Games display order. Two games can
// share artwork and still have independent labels, links and card options.
export const fastGames = Object.entries(icons).flatMap(([key, icon]) => key.startsWith("game_") && typeof icon !== "string" ? [{ key, ...icon }] : []);
