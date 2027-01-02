import m01 from "../../contracts/examples/modules/M01_hero.json";
import m02 from "../../contracts/examples/modules/M02_banner_slider.json";
import m03 from "../../contracts/examples/modules/M03_icon_navigation.json";
import m04 from "../../contracts/examples/modules/M04_promotion_collection.json";
import m05 from "../../contracts/examples/modules/M05_tournament_showcase.json";
import m06 from "../../contracts/examples/modules/M06_game_showcase.json";
import m07 from "../../contracts/examples/modules/M07_payment_actions.json";
import m08 from "../../contracts/examples/modules/M08_step_guide.json";
import m09 from "../../contracts/examples/modules/M09_faq.json";
import m10 from "../../contracts/examples/modules/M10_rich_text.json";
import m11 from "../../contracts/examples/modules/M11_image_gallery.json";
import m12 from "../../contracts/examples/modules/M12_video.json";
import m13 from "../../contracts/examples/modules/M13_announcement.json";
import m14 from "../../contracts/examples/modules/M14_countdown.json";
import m15 from "../../contracts/examples/modules/M15_support_panel.json";
import m16 from "../../contracts/examples/modules/M16_social_strip.json";
import m17 from "../../contracts/examples/modules/M17_tabs.json";
import m18 from "../../contracts/examples/modules/M18_comparison_table.json";
import m19 from "../../contracts/examples/modules/M19_app_download.json";
import m20 from "../../contracts/examples/modules/M20_legal.json";
import m21 from "../../contracts/examples/modules/M21_leaderboard.json";
import m22 from "../../contracts/examples/modules/M22_results_feed.json";
import m23 from "../../contracts/examples/modules/M23_statistics.json";
import m24 from "../../contracts/examples/modules/M24_agent_directory.json";
import m25 from "../../contracts/examples/modules/M25_location_directory.json";
import m26 from "../../contracts/examples/modules/M26_form.json";
import m27 from "../../contracts/examples/modules/M27_popup.json";
import m28 from "../../contracts/examples/modules/M28_sticky_actions.json";
import presetData from "../../contracts/promotion_presets.json";
import lineData from "../../contracts/promotion_lines.json";
import { defaultGames, menuIcons, ticketIcons } from "./bundled-icons";
import catalogue from "../../contracts/module_catalogue.json";
import { designGroup as lean } from "./design-options";
export { designGroups, designFamilies, moduleAnimations } from "./design-options";
import { UNLINKED, type Data } from "./model";

/** The designs of a kind of section, or its animations when it has no designs. */
export function designGroup(type: string): Data | undefined {
    const group = lean(type);
    if (!group.motion_only) return group;
    const family = catalogue.modules.find((item) => item.type_key === type);
    return family && {
        number: 1,
        module_id: family.id,
        label: family.name,
        variant: family.default_variant,
        collection: null,
        ...group,
    };
}

const examples: Data[] = [m01,m02,m03,m04,m05,m06,m07,m08,m09,m10,m11,m12,m13,m14,m15,m16,m17,m18,m19,m20,m21,m22,m23,m24,m25,m26,m27,m28];

export const promotionPresets: Data[] = presetData.presets;
const localized = (en: string) => ({ en });
const paragraph = (text: string) => ({
    type: "doc",
    children: [{ type: "paragraph", children: [{ type: "text", text }] }],
});
const rich = (en: string) => ({ en: paragraph(en) });

/** Editorial starter copy only. Destinations are deliberately unconfigured. */
export function promotionItem(preset: Data) {
    return {
        id: crypto.randomUUID(),
        title: localized(preset.title),
        ...(preset.support
            ? { summary: { en: preset.support } }
            : {}),
        badge: localized(preset.value),
        artwork_preset: preset.id,
        highlight_value: localized(preset.value),
        highlight_unit: localized(preset.unit),
        ...(preset.prefix ? { highlight_prefix: localized(preset.prefix) } : {}),
        action: UNLINKED,
    };
}

const lines: Data = lineData;
/** The ready short description of a bonus. */
export const readyLine = (id: string, lang: "en" | "am" = "en"): string =>
    lang === "am" ? lines.am[id] || "" : promotionPresets.find((p) => p.id === id)?.support || "";
/** True for no description and for one of ours: nobody wrote it for this card. */
export function readyLanguage(item: Data): "en" | "am" | undefined {
    const text = item.summary?.en, id = item.artwork_preset;
    if (!text || text === readyLine(id) || text === lines.before[id]) return "en";
    return text === readyLine(id, "am") ? "am" : undefined;
}

/** The pages behind the ready-made cards, all seen on the website. */
const places = {
    sport: "/en/sport",
    history: "/en/sport/bet-history",
    promotions: "/en/promotions",
    deposit: "/en/pages/3864/1",
    withdraw: "/en/pages/3864/1#withdraw",
    support: "https://t.me/Kemerbetsupportnew",
};
/** Where a bonus is used: a cash out on a bet that was placed, a boost at the matches. */
const bonusPlace = (id: string) =>
    /cashout|edit-your-bet/.test(id) ? places.history
        : /two-goals|boost|builder|odds|accumulator/.test(id) ? places.sport
        : places.promotions;
/** The items with a link of their own each, for those that have a place. */
function linked(items: Data[], place: (item: Data, i: number) => string | undefined) {
    const actions: Data[] = [];
    const made = items.map((item, i) => {
        const url = place(item, i);
        if (!url) return item;
        const action = { id: crypto.randomUUID(), type: "open_url", label: item.title || item.label,
            payload: { url }, target: "new_tab" };
        actions.push(action);
        return { ...item, action: action.id };
    });
    return { items: made, actions };
}

/** The cards of a new games section, and the link that opens each game. */
function games(card: (game: (typeof defaultGames)[number]) => Data) {
    return linked(
        defaultGames.map((game) => ({ id: crypto.randomUUID(), ...card(game), action: UNLINKED })),
        (_, i) => defaultGames[i].link,
    );
}

/** Each new module receives independent content and fresh nested identifiers. */
export function seedNode(base: Data, now = Date.now()): Data {
    const source = examples.find((example) => example.type_key === base.type_key);
    if (!source) return base;
    const draft = structuredClone(source);
    const removeReferences = (value: any): any => {
        if (Array.isArray(value)) return value.map(removeReferences).filter((v) => v !== undefined);
        if (!value || typeof value !== "object") return value;
        if ("asset_id" in value) return undefined;
        const result: Data = {};
        for (const [key, child] of Object.entries(value)) {
            if (["actions", "dataset_id", "form_definition_id", "connector_id", "map_provider_id", "captions"].includes(key)) continue;
            if (["action", "download_action", "privacy_action", "action_ref", "action_id"].includes(key)) result[key] = UNLINKED;
            else {
                const cleaned = removeReferences(child);
                if (cleaned !== undefined) result[key] = cleaned;
            }
        }
        if (result.kind === "module") result.renderer_version = "kemer-1";
        return result;
    };
    const safe = removeReferences(draft);
    const n: Data = { ...base, ...safe, id: base.id, renderer_version: "kemer-1",
        variant: base.variant,
        content: { ...base.content, ...safe.content, sample_artwork: "stadium" },
        actions: [],
    };
    const c = n.content;
    const item = (label: any, icon = "information") => ({ id: crypto.randomUUID(), label,
        icon: { source: "bundled", key: icon }, action: UNLINKED });
    const sampleBody = rich("Make this space your own. Replace this sample with your campaign details.");
    switch (n.type_key) {
        case "hero":
            c.headline = localized("Your next game. Your way.");
            c.body = localized("Find your favourites. Discover what’s on. Make matchday yours.");
            c.badge = localized("MATCHDAY EDITION");
            break;
        case "banner_slider":
            c.slides = [
                "Make room for something exciting.",
                "Meet your next favourite.",
                "Make it a matchday ritual.",
            ].map((en) => ({ id: crypto.randomUUID(), headline: localized(en),
                body: localized("Explore the latest highlights."), buttons: [] }));
            break;
        case "icon_navigation":
            if (n.variant === "tickets") {
                c.items = ticketIcons.map(({ name, key }) => ({
                    ...item(localized(name), key),
                    highlight: false,
                    // Nobody needs a video to ask for help.
                    ...(key === "ticket_support"
                        ? {}
                        : { how_label: localized("How to"), how_action: UNLINKED }),
                }));
                break;
            }
            if (n.variant === "slim_bar") {
                // The first button of a slim bar stands out.
                c.items = menuIcons.map(({ name, key }, i) => ({ ...item(localized(name), key), highlight: !i }));
                break;
            }
            ({ items: c.items, actions: n.actions } = games(({ name, key }) => ({
                label: localized(name),
                icon: { source: "bundled", key },
                highlight: false,
            })));
            break;
        case "promotion_collection":
            c.heading = localized("Promotions");
            ({ items: c.items, actions: n.actions } = linked(
                promotionPresets.map(promotionItem),
                (card) => bonusPlace(card.artwork_preset),
            ));
            break;
        case "tournament_showcase":
            c.title = localized("The stage is yours.");
            c.description = localized("A tournament spotlight with room for your event details.");
            c.prizes = ["First place", "Second place", "Third place"].map((en, i) => ({ id: crypto.randomUUID(),
                label: localized(en), amount: "0.00", currency: "ETB" }));
            c.terms = localized("Sample prize layout. Add the approved prize amounts and terms.");
            break;
        case "game_showcase":
            c.heading = localized("Explore the games");
            ({ items: c.items, actions: n.actions } = games(({ name, key }) => ({
                title: localized(name),
                game_picture: key,
            })));
            break;
        case "payment_actions":
            c.heading = localized("Your balance. Your control.");
            c.supporting_text = localized("Choose an account action to continue.");
            ({ items: c.actions_list, actions: n.actions } = linked([
                { ...item(localized("Deposit"), "arrow"), emphasis: "primary" },
                { ...item(localized("Withdraw"), "shield"), emphasis: "secondary" },
            ], (_, i) => (i ? places.withdraw : places.deposit)));
            break;
        case "step_guide":
            c.title = localized("How it works");
            c.steps = ["Choose an option", "Follow the instructions", "Review the result"].map((en) => ({ id: crypto.randomUUID(), title: localized(en), body: sampleBody }));
            break;
        case "faq":
            c.heading = localized("Frequently asked questions");
            c.items = ["How do I get started?", "Where can I get support?"].map((en) => ({ id: crypto.randomUUID(), question: localized(en), answer: sampleBody }));
            break;
        case "rich_text":
            c.heading = localized("A message for your players"); c.body = sampleBody; break;
        case "image_gallery":
            c.heading = localized("Campaign gallery");
            c.items = ["Matchday", "Highlights", "Community"].map((en) => ({ id: crypto.randomUUID(), caption: localized(en) })); break;
        case "video":
            c.title = localized("Watch the guide");
            c.description = localized("Attach your video to this illustrated player layout."); break;
        case "announcement":
            c.messages = ["A fresh look. The same team.", "Your latest announcement belongs here."].map((en) => ({ id: crypto.randomUUID(), text: localized(en) }));
            c.dismissible = n.variant === "dismissible"; break;
        case "countdown":
            c.title = localized("Something good is coming.");
            c.ends_at = new Date(now + 3 * 86400000).toISOString();
            c.ended_text = localized("This campaign has ended."); break;
        case "support_panel":
            c.heading = localized("A real person. A little help.");
            c.description = localized("Choose a channel to contact the team.");
            ({ items: c.channels, actions: n.actions } = linked(
                [item(localized("Telegram support"), "mail"), item(localized("Phone support"), "phone")],
                (_, i) => (i ? undefined : places.support),
            )); break;
        case "social_strip":
            c.heading = localized("Closer to the community.");
            c.channels = [{ ...item(localized("Telegram"), "mail"), service: "telegram",
                benefit: localized("News, updates and conversations.") }]; break;
        case "tabs":
            c.tabs.forEach((tab: Data, i: number) => { tab.label = localized(i ? "Details" : "Overview"); });
            n.children.forEach((child: Data) => { child.content.body = sampleBody; child.content.sample_artwork = "stadium"; }); break;
        case "comparison_table":
            c.title = localized("Compare the options");
            c.columns[0].label = localized("Details");
            c.rows = ["Option one", "Option two"].map((en) => ({ id: crypto.randomUUID(), label: localized(en), cells: [localized("Your details here")] })); break;
        case "app_download":
            c.title = localized("Your favourites. In your pocket.");
            c.description = localized("Give your players a simple path to your Android app."); c.platform_label = localized("Android app"); c.show_qr = n.variant === "qr"; break;
        case "legal":
            c.title = localized("Useful information"); c.body = rich("Add your approved notices and policies here."); break;
        case "leaderboard":
            c.title = localized("Leaderboard"); c.score_label = localized("Points"); break;
        case "results_feed": c.title = localized("Latest results"); break;
        case "statistics":
            c.metrics = [{ key: "sample_metric", label: localized("Sample metric"), manual_value: "0", source_label: localized("Replace this sample"), observed_at: new Date(now).toISOString() }]; break;
        case "agent_directory": c.title = localized("Find an agent"); break;
        case "location_directory":
            c.title = localized("Our locations");
            c.locations = [{ id: crypto.randomUUID(), name: localized("Location name"), address: localized("Add your address") }]; break;
        case "form":
            c.title = localized("Get in touch"); c.fields[0].label = localized("Your message");
            c.submit_label = localized("Send message"); c.success_message = localized("Thank you"); break;
        case "popup":
            c.title = localized("A new way to welcome you."); c.body = sampleBody; break;
        case "sticky_actions":
            ({ items: c.items, actions: n.actions } = linked(
                [item(localized("Get started"), "arrow"), item(localized("Support"), "phone")],
                (_, i) => (i ? places.support : undefined),
            ));
            c.mobile_only = false; break;
    }
    const map = new Map<string, string>();
    const collect = (o: any) => { if (!o || typeof o !== "object") return; if (o.id) map.set(o.id, crypto.randomUUID()); Object.values(o).forEach(collect); };
    collect(n);
    const result = JSON.parse(JSON.stringify(n, (_, value) => map.get(value) ?? value));
    result.id = base.id;
    return result;
}

/** Samples displayed only in the picker never create external references. */
export function sampleSnapshot(n: Data, now: number) {
    const doc = structuredClone(n);
    const c = doc.content;
    const datasets: Data = {};
    if (["leaderboard", "results_feed", "agent_directory"].includes(doc.type_key)) {
        c.dataset_id = "picker_sample";
        const observed_at = new Date(now).toISOString();
        datasets.picker_sample = { records: doc.type_key === "leaderboard"
            ? ["Sample one", "Sample two", "Sample three"].map((public_alias, i) => ({ id: "sample_" + i, rank: i + 1, score: String(30 - i * 5), public_alias, observed_at }))
            : doc.type_key === "results_feed"
              ? [{ id: "sample_result", event_label: localized("Illustrative result"), event_at: observed_at, observed_at, public_alias: "Sample", amount: "0.00", currency: "ETB" }]
              : [{ id: "sample_agent", display_name: localized("Sample agent"), region: localized("Your region"), payment_method_keys: [], availability: "unknown", observed_at }] };
    }
    return { document: doc, datasets, revision: "picker-sample" };
}
