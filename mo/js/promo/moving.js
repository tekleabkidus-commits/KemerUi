/** Which moving background each design starts with. A design can choose another one. */
import { backdrop } from "../backdrop.js";
const suggested = {
    // holidays
    newyear: "fireworks",
    genna: "stars",
    xmas: "snow",
    timket: "water",
    fasika: "candles",
    adey: "flowers",
    meskel: "sparks",
    fitr: "lanterns",
    arafa: "lanterns",
    mawlid: "lanterns",
    love: "hearts",
    women: "petals",
    // football
    match: "lights",
    ucl: "lights",
    "ucl-tonight": "lights",
    "ucl-week": "lights",
    "ucl-knockout": "lights",
    "ucl-final": "confetti",
    // other codes
    ticket: "coins",
    clock: "coins",
    cash: "money",
    coffee: "steam",
    // personal codes
    vip: "shine",
    gift: "shine",
    gem: "shine",
};
export const suggestion = (art) => suggested[art] ||
    (art.endsWith("-happy") ? "confetti" : art.endsWith("-sad") ? "rain" : "coins");
/** The moving background of a design, behind its words. */
export const moving = (art, chosen, big = false) => backdrop(chosen || suggestion(art), big);
