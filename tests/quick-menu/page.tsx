// The quick menu in all its forms, for tests/quick-menu-browser.mjs.
import { createRoot } from "react-dom/client";
import { Page } from "../../resources/js/render";
import "../../resources/js/public.css";
import "../../resources/js/size.css";
import { node, type Data } from "../../resources/js/model";
import { quickMenu } from "../../resources/js/quick-menu";

const change = (menu: Data, edit: (menu: Data) => void) => (edit(menu), menu);
const games = node("icon_navigation", "rail");
const cases: Record<string, Data> = {
    english: quickMenu(),
    amharic: quickMenu("am"),
    still: quickMenu("en", false),
    badge: change(quickMenu(), (n) => (n.content.items[1].badge = { en: "New" })),
    deposit: change(quickMenu(), (n) => {
        n.content.items.forEach((item: Data, i: number) => (item.highlight = i === 3));
        n.style = { ...n.style, accent_color: "#ffe05c" };
    }),
    color: change(
        quickMenu(),
        (n) => (n.style = { ...n.style, background_color: "#1b2b4a", accent_color: "#ffe05c" }),
    ),
    long: change(
        quickMenu(),
        (n) => (n.content.items[3].label = { en: "Deposit with an agent near you" }),
    ),
    games: change(quickMenu(), (n) => {
        n.content.items = games.content.items;
        n.actions = games.actions;
    }),
};
createRoot(document.getElementById("root")!).render(
    Object.entries(cases).map(([name, document]) => (
        <div key={name} data-case={name}>
            <Page
                snapshot={{ document }}
                lang="en"
                embedded
                place={{ website: location.origin, target: "_top" }}
            />
        </div>
    )),
);
