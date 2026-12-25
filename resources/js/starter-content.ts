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
import options from "../../contracts/design_options.json";
import type { Data } from "./model";

const examples: Data[] = [m01,m02,m03,m04,m05,m06,m07,m08,m09,m10,m11,m12,m13,m14,m15,m16,m17,m18,m19,m20,m21,m22,m23,m24,m25,m26,m27,m28];

export const designGroups: Data[] = options.groups;
export const promotionPresets: Data[] = presetData.presets;
export const designGroup = (type: string) =>
    designGroups.find((group) => group.type_key === type);
const localized = (en: string, am: string) => ({ en, am });
const paragraph = (text: string) => ({
    type: "doc",
    children: [{ type: "paragraph", children: [{ type: "text", text }] }],
});
const rich = (en: string, am: string) => ({ en: paragraph(en), am: paragraph(am) });

/** Editorial starter copy only. Destinations are deliberately unconfigured. */
export function promotionItem(preset: Data) {
    return {
        id: crypto.randomUUID(),
        title: localized(preset.title, preset.title),
        ...(preset.support || preset.am
            ? { summary: {
                ...(preset.support ? { en: preset.support } : {}),
                am: preset.am || preset.support,
            } }
            : {}),
        badge: localized(preset.value, preset.value),
        artwork_preset: preset.id,
        highlight_value: localized(preset.value, preset.value),
        highlight_unit: localized(preset.unit, preset.unit),
        ...(preset.prefix ? { highlight_prefix: localized(preset.prefix, preset.prefix) } : {}),
        action: "choose_destination",
    };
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
            if (["action", "download_action", "privacy_action", "action_ref", "action_id"].includes(key)) result[key] = "choose_destination";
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
        icon: { source: "bundled", key: icon }, action: "choose_destination" });
    const sampleBody = rich("Make this space your own. Replace this sample with your campaign details.",
        "ይህን ናሙና በእርስዎ የዘመቻ መረጃ ይቀይሩ።");
    switch (n.type_key) {
        case "hero":
            c.headline = localized("Your next game. Your way.", "ቀጣዩ ጨዋታዎ። በእርስዎ ምርጫ።");
            c.body = localized("Find your favourites. Discover what’s on. Make matchday yours.", "የሚወዷቸውን ጨዋታዎች ያግኙ። የዛሬን ጨዋታዎች ይመልከቱ።");
            c.badge = localized("MATCHDAY EDITION", "የጨዋታ ቀን");
            break;
        case "banner_slider":
            c.slides = [
                ["Make room for something exciting.", "አስደሳች ጊዜ ይጠብቅዎታል።"],
                ["Meet your next favourite.", "ቀጣዩን ምርጫዎን ያግኙ።"],
                ["Make it a matchday ritual.", "የጨዋታ ቀንዎን ልዩ ያድርጉ።"],
            ].map(([en, am]) => ({ id: crypto.randomUUID(), headline: localized(en, am),
                body: localized("Explore the latest highlights.", "አዳዲስ መረጃዎችን ያግኙ።"), buttons: [] }));
            break;
        case "icon_navigation":
            c.items = ["JetX", "Slots", "Live Casino", "Tournament", "Sport Race", "Virtuals", "Esports", "Fast Games", "TV Games", "Keno", "Poker", "Sport Bonus", "Club", "Telegram", "Support", "Results", "My Bets"]
                .map((label, i) => ({ ...item(localized(label, label), ["star", "gift", "heart", "shield", "home", "information", "phone", "mail"][i % 8]), highlight: i === 0 }));
            break;
        case "promotion_collection":
            c.heading = localized("Promotions", "ማስታወቂያዎች");
            c.items = promotionPresets.map(promotionItem);
            break;
        case "tournament_showcase":
            c.title = localized("The stage is yours.", "መድረኩ የእርስዎ ነው።");
            c.description = localized("A tournament spotlight with room for your event details.", "የውድድሩን መረጃ በአንድ ቦታ ይመልከቱ።");
            c.prizes = ["First place", "Second place", "Third place"].map((en, i) => ({ id: crypto.randomUUID(),
                label: localized(en, ["አንደኛ ደረጃ", "ሁለተኛ ደረጃ", "ሦስተኛ ደረጃ"][i]), amount: "0.00", currency: "ETB" }));
            c.terms = localized("Sample prize layout. Add the approved prize amounts and terms.", "የሽልማት ናሙና። የተፈቀደውን መጠን እና ደንብ ያስገቡ።");
            break;
        case "game_showcase":
            c.heading = localized("Explore the games", "ጨዋታዎችን ይመልከቱ");
            c.items = ["Featured game", "New arrival", "Matchday favourite", "Spotlight"].map((en) => ({ id: crypto.randomUUID(), title: localized(en, en), action: "choose_destination" }));
            break;
        case "payment_actions":
            c.heading = localized("Your balance. Your control.", "ሂሳብዎን በቀላሉ ያስተዳድሩ።");
            c.supporting_text = localized("Choose an account action to continue.", "ለመቀጠል አንድ አገልግሎት ይምረጡ።");
            c.actions_list = [
                { ...item(localized("Deposit", "ገንዘብ ያስገቡ"), "arrow"), emphasis: "primary" },
                { ...item(localized("Withdraw", "ገንዘብ ያውጡ"), "shield"), emphasis: "secondary" },
            ];
            break;
        case "step_guide":
            c.title = localized("How it works", "እንዴት ይሰራል");
            c.steps = ["Choose an option", "Follow the instructions", "Review the result"].map((en) => ({ id: crypto.randomUUID(), title: localized(en, en), body: sampleBody }));
            break;
        case "faq":
            c.heading = localized("Frequently asked questions", "ተደጋጋሚ ጥያቄዎች");
            c.items = ["How do I get started?", "Where can I get support?"].map((en) => ({ id: crypto.randomUUID(), question: localized(en, en), answer: sampleBody }));
            break;
        case "rich_text":
            c.heading = localized("A message for your players", "ለተጫዋቾችዎ መልዕክት"); c.body = sampleBody; break;
        case "image_gallery":
            c.heading = localized("Campaign gallery", "የዘመቻ ምስሎች");
            c.items = ["Matchday", "Highlights", "Community"].map((en) => ({ id: crypto.randomUUID(), caption: localized(en, en) })); break;
        case "video":
            c.title = localized("Watch the guide", "መመሪያውን ይመልከቱ");
            c.description = localized("Attach your video to this illustrated player layout.", "ቪዲዮዎን በዚህ ያክሉ።"); break;
        case "announcement":
            c.messages = ["A fresh look. The same team.", "Your latest announcement belongs here."].map((en) => ({ id: crypto.randomUUID(), text: localized(en, en) }));
            c.dismissible = n.variant === "dismissible"; break;
        case "countdown":
            c.title = localized("Something good is coming.", "አዲስ ነገር እየመጣ ነው።");
            c.ends_at = new Date(now + 3 * 86400000).toISOString();
            c.ended_text = localized("This campaign has ended.", "ይህ ዘመቻ ተጠናቋል።"); break;
        case "support_panel":
            c.heading = localized("A real person. A little help.", "እርዳታ ይፈልጋሉ? ከእኛ ጋር ይነጋገሩ።");
            c.description = localized("Choose a channel to contact the team.", "ቡድኑን ለማነጋገር አንድ መንገድ ይምረጡ።");
            c.channels = [item(localized("Telegram support", "የቴሌግራም ድጋፍ"), "mail"), item(localized("Phone support", "የስልክ ድጋፍ"), "phone")]; break;
        case "social_strip":
            c.heading = localized("Closer to the community.", "ወደ ቤተሰባችን ይቀላቀሉ።");
            c.channels = [{ ...item(localized("Telegram", "ቴሌግራም"), "mail"), service: "telegram",
                benefit: localized("News, updates and conversations.", "ዜና፣ አዳዲስ መረጃዎች እና ውይይቶች።") }]; break;
        case "tabs":
            c.tabs.forEach((tab: Data, i: number) => { tab.label = localized(i ? "Details" : "Overview", i ? "ዝርዝሮች" : "አጠቃላይ"); });
            n.children.forEach((child: Data) => { child.content.body = sampleBody; child.content.sample_artwork = "stadium"; }); break;
        case "comparison_table":
            c.title = localized("Compare the options", "አማራጮቹን ያወዳድሩ");
            c.columns[0].label = localized("Details", "ዝርዝሮች");
            c.rows = ["Option one", "Option two"].map((en) => ({ id: crypto.randomUUID(), label: localized(en, en), cells: [localized("Your details here", "ዝርዝሩን እዚህ ያስገቡ")] })); break;
        case "app_download":
            c.title = localized("Your favourites. In your pocket.", "የሚወዷቸው ጨዋታዎች። በስልክዎ።");
            c.description = localized("Give your players a simple path to your Android app.", "የአንድሮይድ መተግበሪያዎን በቀላሉ ያስተዋውቁ።"); c.platform_label = localized("Android app", "የአንድሮይድ መተግበሪያ"); c.show_qr = n.variant === "qr"; break;
        case "legal":
            c.title = localized("Useful information", "ጠቃሚ መረጃ"); c.body = rich("Add your approved notices and policies here.", "የተፈቀደውን ማስታወቂያ እና ደንብ እዚህ ያስገቡ።"); break;
        case "leaderboard":
            c.title = localized("Leaderboard", "ደረጃዎች"); c.score_label = localized("Points", "ነጥቦች"); break;
        case "results_feed": c.title = localized("Latest results", "የቅርብ ጊዜ ውጤቶች"); break;
        case "statistics":
            c.metrics = [{ key: "sample_metric", label: localized("Sample metric", "የናሙና መለኪያ"), manual_value: "0", source_label: localized("Replace this sample", "ይህን ናሙና ይቀይሩ"), observed_at: new Date(now).toISOString() }]; break;
        case "agent_directory": c.title = localized("Find an agent", "ወኪል ያግኙ"); break;
        case "location_directory":
            c.title = localized("Our locations", "የአገልግሎት ቦታዎች");
            c.locations = [{ id: crypto.randomUUID(), name: localized("Location name", "የቦታው ስም"), address: localized("Add your address", "አድራሻዎን ያስገቡ") }]; break;
        case "form":
            c.title = localized("Get in touch", "ያነጋግሩን"); c.fields[0].label = localized("Your message", "መልዕክትዎ");
            c.submit_label = localized("Send message", "መልዕክት ይላኩ"); c.success_message = localized("Thank you", "እናመሰግናለን"); break;
        case "popup":
            c.title = localized("A new way to welcome you.", "እንኳን በደህና መጡ።"); c.body = sampleBody; break;
        case "sticky_actions":
            c.items = [item(localized("Get started", "ይጀምሩ"), "arrow"), item(localized("Support", "እርዳታ"), "phone")];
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
              ? [{ id: "sample_result", event_label: localized("Illustrative result", "የውጤት ናሙና"), event_at: observed_at, observed_at, public_alias: "Sample", amount: "0.00", currency: "ETB" }]
              : [{ id: "sample_agent", display_name: localized("Sample agent", "የወኪል ናሙና"), region: localized("Your region", "ክልልዎ"), payment_method_keys: [], availability: "unknown", observed_at }] };
    }
    return { document: doc, datasets, revision: "picker-sample" };
}
