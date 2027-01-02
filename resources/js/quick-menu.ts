import { node, type Data } from "./model";

/**
 * The quick menu: four buttons that take players straight to the sports page,
 * the matches being played, the games and the deposit page. It is the layout
 * "Slim bar" of the icon navigation, with short links that stay on the domain
 * of the player. A text has one language, so the words come in one of two.
 */
export const menuWords: Record<string, { name: string; words: string[] }> = {
    en: { name: "English", words: ["Sport", "Live sport", "Games", "Deposit"] },
    am: { name: "አማርኛ", words: ["ስፖርት", "ቀጥታ ስፖርት", "ጨዋታዎች", "ዲፖዚት"] },
};
/** Seen on KemerBet on 2 January 2027, without signing in. */
const places = [
    ["go-sport", "/en/sport"],
    ["go-live", "/en/sport/live"],
    ["go-games", "/en/lobby/fastgames"],
    ["go-deposit", "/en/pages/3864/1"],
];

/** With animation the icons move one after the other. */
export function quickMenu(language = "en", moving = true): Data {
    const menu = node("icon_navigation", "slim_bar", undefined, moving ? "float" : "none");
    const { words } = menuWords[language];
    menu.content.items.forEach((item: Data, i: number) => {
        item.label = { en: words[i] };
        item.action = places[i][0];
    });
    menu.actions = places.map(([id, url], i) => ({
        id,
        type: "open_url",
        target: "new_tab",
        label: { en: menuWords.en.words[i] },
        payload: { url },
    }));
    return menu;
}
