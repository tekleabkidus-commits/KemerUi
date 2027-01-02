import { node, type Data } from "./model";

/**
 * The quick access: a ticket each for Deposit, Withdraw and Support. The large
 * part leads to the place, and the torn end of the first two opens a video of
 * how it is done. It is the layout "Tickets" of the icon navigation. A text has
 * one language, so the words come in one of two.
 */
export const accessWords: Record<string, { name: string; how: string; words: [string, string][] }> = {
    en: {
        name: "English",
        how: "How to",
        words: [
            ["Deposit", "Add money with an agent"],
            ["Withdraw", "Take your money out"],
            ["Support", "Chat with us on Telegram"],
        ],
    },
    am: {
        name: "አማርኛ",
        how: "እንዴት?",
        words: [
            ["ዲፖዚት", "በኤጀንት ገንዘብ ያስገቡ"],
            ["ማውጣት", "ገንዘብዎን ያውጡ"],
            ["ድጋፍ", "በቴሌግራም ያናግሩን"],
        ],
    },
};
/** Seen on KemerBet on 2 January 2027, without signing in. The videos are on
 * another website, so they have full addresses and open in a new tab. */
const videos = "https://player.mediadelivery.net/play/736250/";
const places = [
    { key: "deposit", url: "/en/pages/3864/1", video: videos + "79ba47a1-42d0-4e0a-a9c3-a6f8a30d4698" },
    { key: "withdraw", url: "/en/pages/3864/1#withdraw", video: videos + "fb73866a-af9e-466f-91db-dc2e00789350" },
    { key: "support", url: "https://t.me/Kemerbetsupportnew" },
];
const link = (id: string, name: string, url: string): Data => ({
    id,
    type: "open_url",
    target: "new_tab",
    label: { en: name },
    payload: { url },
});

/** With animation a note goes into the wallet, and then another one comes out. */
export function quickAccess(language = "en", moving = true): Data {
    const access = node("icon_navigation", "tickets", undefined, moving ? "float" : "none");
    const { how, words } = accessWords[language];
    access.actions = [];
    access.content.items.forEach((item: Data, i: number) => {
        const { key, url, video } = places[i];
        const name = accessWords.en.words[i][0];
        item.label = { en: words[i][0] };
        item.line = { en: words[i][1] };
        item.action = "go-" + key;
        access.actions.push(link(item.action, name, url));
        if (!video) return;
        item.how_label = { en: how };
        item.how_action = "video-" + key;
        access.actions.push(link(item.how_action, name + " video", video));
    });
    return access;
}
