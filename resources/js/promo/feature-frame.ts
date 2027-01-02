/**
 * The widget of the features on a website. It is a widget of its own, and it
 * asks for no code and no player. It hides only while a promo widget on the
 * same page explains a feature itself. The page holds all the features, and
 * this visit shows one of them: the next visit brings another one.
 */
import "./fonts.css";
import "./frame.css";
import "./feature.css";
import { here } from "../site-links";
import { feature, play, type Feature } from "./feature";
import { fit } from "./fit";
import { setFixed, type Fixed } from "./fixed";
import { unlessFilled } from "./together";
import { featureOfVisit } from "./visit";

const { features, words, websites, base, filled } = JSON.parse(
    document.getElementById("data")!.textContent!,
) as {
    /** All that are on, in their order. */
    features: (Feature & { id: string })[];
    words?: Partial<Record<Fixed, string>> | null;
    /** The allowed websites of the brand. Short links open on the one that the player is on. */
    websites: string[];
    /** The start of the addresses of this brand. */
    base: string;
    /** A promo widget explains a feature now, if there is one. */
    filled: boolean;
};
const place = here(websites);
const root = document.getElementById("promo")!;
setFixed(words);

/** Draws it the first time that it may show. A feature that nobody saw has not had its turn. */
function draw() {
    const one = !root.firstChild && featureOfVisit(features, base);
    if (!one) return;
    root.innerHTML = feature(one, place);
    play(root, () => document.hidden || root.hasAttribute("data-rest"));
    fit(root);
}

// Nothing moves while the widget is out of view.
root.toggleAttribute("data-rest", true);
new IntersectionObserver((all) =>
    root.toggleAttribute("data-rest", !all.at(-1)!.isIntersecting),
).observe(root);

addEventListener("resize", () => fit(root));

// In the Studio it always shows, so that a person can see and place it.
if (place.target !== "_top") draw();
else
    unlessFilled(base, filled, (on) => {
        root.hidden = !on;
        if (on) draw();
        // The page around it gives its room back, without a gap.
        if (parent !== window) parent.postMessage({ kemer: "feature-shows", on }, "*");
    });
