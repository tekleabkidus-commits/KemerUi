/** The codes that go on the website once. Later changes never touch them. */
import popupCode from "./popup-code.js?raw";
import redeemCode from "./redeem-code.js?raw";
import { frameTag } from "../studio/frame-code";
import { PHONE, WIDE } from "./height";

const filled = (code: string, address: string) =>
    code.trim().replaceAll("__KEMER__", JSON.stringify(address));

export const promoAddress = (brand: string) => `${location.origin}/embed/promo/${brand}`;

const height = `max(min(${PHONE}px,(768px - 100vw)*99999),min(${WIDE}px,(100vw - 767.9px)*99999))`;
export const widgetCode = (address: string) =>
    frameTag(address + "/widget", "Promo code", PHONE, height, ' allow="clipboard-write"');
/**
 * The widget of the features. Its few words of script take the frame away while
 * the promo widget on the page explains a feature itself. Without them, where a
 * website allows no script, its place is empty so long.
 */
export const featureCode = (address: string) =>
    frameTag(address + "/feature", "Feature of the day", PHONE, height) +
    `\n<script>addEventListener("message",function(e){var d=e.data;if(d&&d.kemer==="feature-shows"&&e.origin===${JSON.stringify(new URL(address).origin)})document.querySelectorAll('iframe[src="${address}/feature"]').forEach(function(f){if(f.contentWindow===e.source)f.style.display=d.on?"block":"none"})})</script>`;

/** The winners. The Website script opens this frame when there is a list, so without it nothing shows. */
export const winnersCode = (address: string) =>
    frameTag(address + "/winners", "Daily and monthly winners", 0, "0");

/**
 * For the website's own pop-up, as it was pasted before the code for every page
 * could open the promo by itself. It still works there, also beside that code.
 */
export const popupEmbed = (address: string) =>
    `<div id="kemerPromo"></div>\n<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;

/** For the place of the website where a script runs on every page: Redeem and the pop-up. */
export const siteEmbed = (address: string) =>
    `<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;
