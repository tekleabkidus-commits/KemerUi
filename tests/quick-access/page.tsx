// The quick access in all its forms, for tests/quick-access-browser.mjs.
import { createRoot } from "react-dom/client";
import { Page } from "../../resources/js/render";
import "../../resources/js/public.css";
import "../../resources/js/size.css";
import { UNLINKED, node, type Data } from "../../resources/js/model";
import { quickAccess } from "../../resources/js/quick-access";

const change = (access: Data, edit: (access: Data) => void) => (edit(access), access);
const cases: Record<string, Data> = {
    amharic: quickAccess("am"),
    english: quickAccess(),
    still: quickAccess("en", false),
    badge: change(quickAccess(), (n) => (n.content.items[2].badge = { en: "New" })),
    color: change(
        quickAccess(),
        (n) => (n.style = { ...n.style, background_color: "#7a1030", accent_color: "#ffe05c" }),
    ),
    long: change(quickAccess(), (n) => {
        n.content.items[1].label = { en: "Withdraw with an agent near you" };
        n.content.items[1].how_label = { en: "Watch the video" };
    }),
    two: change(quickAccess("am"), (n) => n.content.items.pop()),
    // Nobody has chosen a link, or it was left empty.
    nolink: change(quickAccess(), (n) => {
        n.content.items[0].action = UNLINKED;
        n.actions.forEach((link: Data, i: number) => (link.payload = { url: i % 2 ? "#" : "" }));
    }),
    cards: change(node("promotion_collection", "cards_grid"), (n) => {
        n.content.items = n.content.items.slice(0, 2).map((card: Data) => ({ ...card, action: UNLINKED }));
        n.actions = [];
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
