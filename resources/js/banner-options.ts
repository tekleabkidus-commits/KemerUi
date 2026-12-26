import { designGroup } from "./design-options";
import type { Data } from "./model";

export interface BannerOption {
    code: string;
    name: string;
    description: string;
    design: string;
    motion: string;
    variant: string;
    theme: string;
}

// A reference code pairs a design and its original motion. Keep the association
// by key so reordering a dropdown never changes a published banner.
const collection: Record<string, BannerOption[]> = {};
function register(type: string, entries: [string, string, string, string, string][]) {
    const variant = designGroup(type)!.variant;
    collection[type] = entries.map(([code, design, motion, name, description]) =>
        ({ code, design, motion, name, description, variant, theme: motion }));
}

register("payment_actions", [
    ["P1", "wallet_levitation", "lift", "Wallet levitation", "Gentle lift"],
    ["P2", "card_fan", "fan", "Card fan", "Layered rotation"],
    ["P3", "traveling_outline", "comet", "Traveling outline", "Border light"],
    ["P4", "soft_spotlight", "spotlight", "Soft spotlight", "Ambient sweep"],
    ["P5", "layered_depth", "depth", "Layered depth", "Slow parallax"],
]);
register("countdown", [
    ["C1", "split_flap", "flap", "Split-flap clock", "Fold on change"],
    ["C2", "rolling_digits", "roll", "Rolling digits", "Slide on change"],
    ["C3", "orbit_marker", "orbit", "Orbit marker", "Rotating accent"],
    ["C4", "time_ribbon", "ribbon", "Time ribbon", "Traveling light"],
    ["C5", "prism_glow", "prism", "Prism glow", "Ambient color"],
]);
register("social_strip", [
    ["S1", "paper_plane", "drift", "Paper-plane drift", "Lift & glide"],
    ["S2", "signal_ripple", "ripple", "Signal ripple", "Soft broadcast"],
    ["S3", "community_orbit", "orbit", "Community orbit", "Slow orbital motion"],
    ["S4", "message_lift", "messages", "Message lift", "Gentle message reveal"],
    ["S5", "aurora_glide", "aurora", "Aurora glide", "Flowing ambient color"],
]);
register("sticky_actions", [
    ["F1", "levitating_dock", "levitate", "Levitating dock", "Gentle lift"],
    ["F2", "soft_landing", "landing", "Soft landing", "Rise & settle"],
    ["F3", "comet_outline", "comet", "Comet outline", "Traveling border"],
    ["F4", "blooming_companion", "bloom", "Blooming companion", "Orbit & reveal"],
    ["F5", "aurora_halo", "aurora", "Aurora halo", "Breathing light"],
]);

export function bannerOptions(type: string): BannerOption[] {
    return Object.hasOwn(collection, type) ? collection[type] : [];
}

export function bannerOption(type: string, design: string) {
    return bannerOptions(type).find((option) => option.design === design);
}

export function activeBanner(n: Data) {
    if (!n.content?.banner_mode) return undefined;
    const option = bannerOption(n.type_key, n.content.design_preset);
    return option?.variant === n.variant ? option : undefined;
}

export function applyBanner(n: Data, design: string, animation?: string, sample = false): Data {
    const option = bannerOption(n.type_key, design);
    if (!option) return n;
    const content: Data = {
        ...n.content,
        banner_mode: true,
        design_preset: option.design,
        animation_style: animation ?? option.motion,
    };
    // Only new starters use the supplied copy. Switching a live design keeps
    // translations, selected media, destinations, dates and publication rules.
    if (sample) seedBanner(n.type_key, content);
    return { ...n, variant: option.variant, content };
}

function seedBanner(type: string, c: Data) {
    const copy = (en: string, am: string) => ({ en, am });
    // Strip starter glyphs so the banner uses its own original line artwork.
    const withoutGlyph = ({ icon, ...item }: Data) => item;
    switch (type) {
        case "payment_actions":
            c.banner_kicker = copy("ACCOUNT ACTIONS", "የሂሳብ አገልግሎቶች");
            c.heading = copy("Your balance. Your choice.", "ሂሳብዎ። ምርጫዎ።");
            c.supporting_text = copy("Manage deposits and withdrawals.", "ገንዘብ ማስገባትና ማውጣት ይችላሉ።");
            c.actions_list = c.actions_list.map(withoutGlyph);
            break;
        case "countdown":
            c.banner_kicker = copy("NEXT CAMPAIGN", "ቀጣዩ ዘመቻ");
            c.banner_description = copy("A preview of the next launch.", "የሚቀጥለውን መርሃ ግብር ይመልከቱ።");
            c.show_days = false;
            c.ends_at = new Date(Date.now() + (12 * 3600 + 43 * 60 + 47) * 1000).toISOString();
            break;
        case "social_strip":
            c.banner_kicker = copy("Kemer community", "የከመር ቤተሰብ");
            c.heading = copy("Stay close to the community", "ከቤተሰባችን ጋር ይቆዩ");
            c.channels = c.channels.map((x: Data) => ({
                ...withoutGlyph(x), label: copy("Join Telegram", "ቴሌግራም ይቀላቀሉ"),
            }));
            break;
        case "sticky_actions":
            c.banner_kicker = copy("Quick access", "ፈጣን መዳረሻ");
            c.banner_helper = copy("Always within reach", "ሁሌም በአቅራቢያዎ");
            c.items = c.items.map((x: Data, i: number) => i === 0
                ? { ...withoutGlyph(x), label: copy("Deposit", "ገንዘብ ያስገቡ") }
                : withoutGlyph(x));
            break;
    }
}
