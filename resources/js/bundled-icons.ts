import registry from "../../contracts/bundled_icons.json";

/** `round` is the same picture with its whole name inside a circle. The stills are
 * for visitors who asked for less motion. `link` opens the game on the website.
 * `plain` is a drawing without a ground of its own, and not a picture of a game. */
export type IconImage = { name: string; link?: string; src: string; still?: string; round?: string; round_still?: string; plain?: boolean };
const icons: Record<string, string | IconImage> = registry;

// Only files in the shipped registry may be rendered. Drafts store a key.
export function bundledIcon(key: string) {
    return Object.hasOwn(icons, key) ? icons[key] : undefined;
}

export const glyphKeys = Object.keys(icons).filter(
    (key) => typeof icons[key] === "string",
);

/** The drawings of the quick menu. */
export const menuIcons = Object.entries(icons).flatMap(([key, icon]) =>
    key.startsWith("menu_") && typeof icon !== "string" ? [{ key, ...icon }] : [],
);

// Registry order is the supplied Fast Games display order. Two games can
// share artwork and still have independent labels, links and card options.
export const fastGames = Object.entries(icons).flatMap(([key, icon]) =>
    key.startsWith("game_") && typeof icon !== "string" ? [{ key, ...icon }] : [],
);

/** What every new games section starts with. They stand first in the registry. */
export const defaultGames = fastGames.slice(0, 15);
