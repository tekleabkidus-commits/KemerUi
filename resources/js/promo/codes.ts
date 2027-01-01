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
/** The widget of the features, which stands on a page by itself. */
export const featureCode = (address: string) =>
    frameTag(address + "/feature", "Feature of the day", PHONE, height);

/**
 * For the website's own pop-up, as it was pasted before the code for every page
 * could open the promo by itself. It still works there, also beside that code.
 */
export const popupEmbed = (address: string) =>
    `<div id="kemerPromo"></div>\n<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;

/** For the place of the website where a script runs on every page: Redeem and the pop-up. */
export const siteEmbed = (address: string) =>
    `<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;
