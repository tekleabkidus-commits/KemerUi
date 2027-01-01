/**
 * The widget of the features on a website. It is a widget of its own: it asks
 * for no code and no player, and it shows whether a promo is live or not. The
 * page already holds the features of the next days, so it never asks again.
 */
import "./fonts.css";
import "./frame.css";
import "./feature.css";
import { here } from "../site-links";
import { feature, play, type Feature } from "./feature";
import { fit } from "./fit";
import { setFixed, type Fixed } from "./fixed";
import { DAY } from "./time";

const { now, changes_at, features, words, websites } = JSON.parse(
    document.getElementById("data")!.textContent!,
) as {
    now: string;
    /** The next midnight in Ethiopia. */
    changes_at: string;
    /** Today, and the days after it. */
    features: Feature[];
    words?: Partial<Record<Fixed, string>> | null;
    /** The allowed websites of the brand. Short links open on the one that the player is on. */
    websites: string[];
};
const place = here(websites);
const root = document.getElementById("promo")!;
setFixed(words);

// From the clock of the server, whatever the clock of the player says.
const midnight = Date.now() + Date.parse(changes_at) - Date.parse(now);
let shown: Feature | undefined;
let stop = () => {};
function draw() {
    const day = Math.max(0, Math.floor((Date.now() - midnight) / DAY) + 1);
    const today = features[Math.min(day, features.length - 1)];
    if (!today || today === shown) return;
    shown = today;
    stop();
    root.innerHTML = feature(today, place);
    stop = play(root, () => document.hidden || root.hasAttribute("data-rest"));
}
draw();
setInterval(draw, 60000);

// Nothing moves while the widget is out of view.
root.toggleAttribute("data-rest", true);
new IntersectionObserver((all) =>
    root.toggleAttribute("data-rest", !all.at(-1)!.isIntersecting),
).observe(root);

fit(root);
addEventListener("resize", () => fit(root));
