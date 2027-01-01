/** The codes that go on the website once. Later changes never touch them. */
import popupCode from "./popup-code.js?raw";
import redeemCode from "./redeem-code.js?raw";
import { frameTag } from "../studio/frame-code";

const filled = (code: string, address: string) =>
    code.trim().replaceAll("__KEMER__", JSON.stringify(address));

export const promoAddress = (brand: string) => `${location.origin}/embed/promo/${brand}`;

/** The widget keeps one height in every design and state: one for phones, one for wider windows. */
export const PHONE = 292;
export const WIDE = 224;
export const widgetCode = (address: string) =>
    frameTag(
        address + "/widget",
        "Promo code",
        PHONE,
        `max(min(${PHONE}px,(768px - 100vw)*99999),min(${WIDE}px,(100vw - 767.9px)*99999))`,
        ' allow="clipboard-write"',
    );

/**
 * For the website's own pop-up, as it was pasted before the code for every page
 * could open the promo by itself. It still works there, also beside that code.
 */
export const popupEmbed = (address: string) =>
    `<div id="kemerPromo"></div>\n<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;

/** For the place of the website where a script runs on every page: Redeem and the pop-up. */
export const siteEmbed = (address: string) =>
    `<script>\n${filled(redeemCode, address)}\n${filled(popupCode, address)}\n</script>`;
