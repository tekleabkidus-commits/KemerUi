import { activeBanner } from "./banner-options";
import type { CSSProperties } from "react";
import type { Data } from "./model";

// The keys are stable across locales, designs and responsive layouts. Labels
// describe the text in the selected module rather than the HTML tag used.
const roles: Record<string, Record<string, string>> = {
    hero: {
        heading: "Headline",
        body: "Description",
        badge: "Badge",
        button: "Button labels",
    },
    banner_slider: {
        heading: "Slide headlines",
        body: "Slide descriptions",
        button: "Button labels",
    },
    icon_navigation: { label: "Icon labels", badge: "Badges" },
    promotion_collection: {
        heading: "Module heading",
        title: "Card titles",
        body: "Descriptions",
        badge: "Badges",
        prefix: "Offer prefixes",
        value: "Offer values",
        unit: "Offer units",
        subtitle: "Card kickers",
        date: "Expiry dates",
        index: "Card numbers",
        button: "Show all button",
    },
    tournament_showcase: {
        heading: "Title",
        body: "Description",
        label: "Prize labels",
        amount: "Prize amounts",
        unit: "Currencies",
        note: "Terms",
        button: "Button label",
    },
    game_showcase: {
        heading: "Module heading",
        title: "Game titles",
        provider: "Provider names",
        badge: "Badges",
    },
    payment_actions: {
        heading: "Module heading",
        label: "Action labels",
        note: "Supporting text",
        button: "Guide buttons",
    },
    step_guide: {
        heading: "Module heading",
        body: "Introduction",
        title: "Step titles",
        note: "Step instructions",
        button: "Button labels",
        link: "Links",
    },
    faq: {
        heading: "Module heading",
        group: "Group titles",
        question: "Questions",
        answer: "Answers",
        link: "Links",
    },
    rich_text: {
        heading: "Module heading",
        subtitle: "Section headings",
        body: "Body text",
        badge: "Notice label",
        link: "Links",
    },
    image_gallery: {
        heading: "Module heading",
        caption: "Image captions",
        button: "Close button",
    },
    video: {
        heading: "Video title",
        body: "Description",
        status: "Status message",
    },
    announcement: {
        message: "Announcement text",
        badge: "Notice label",
        button: "Dismiss button",
    },
    countdown: {
        heading: "Title",
        value: "Countdown numbers",
        unit: "Time units",
        date: "Deadline",
        message: "End message",
        button: "Button label",
    },
    support_panel: {
        heading: "Module heading",
        body: "Description",
        label: "Channel names",
        hours: "Hours",
        note: "Response note",
        meta: "Channel hints",
    },
    social_strip: {
        heading: "Module heading",
        label: "Channel names",
        body: "Benefits",
        meta: "Channel hints",
    },
    tabs: {
        heading: "Module heading",
        label: "Tab labels",
        message: "Empty tab message",
    },
    comparison_table: {
        heading: "Title",
        group: "Column headings",
        label: "Row labels",
        value: "Cell values",
        note: "Footnote",
    },
    app_download: {
        heading: "Title",
        body: "Description",
        button: "Download label",
        meta: "Version",
        note: "Instructions",
        link: "Links",
    },
    legal: {
        heading: "Title",
        badge: "Age notice",
        body: "Body text",
        subtitle: "Section headings",
        date: "Effective date",
        link: "Links",
    },
    leaderboard: {
        heading: "Title",
        rank: "Ranks",
        name: "Player names",
        label: "Score labels",
        value: "Scores",
        meta: "Ranking period",
        date: "Last updated",
        message: "Empty message",
    },
    results_feed: {
        heading: "Title",
        title: "Event names",
        name: "Player names",
        amount: "Amounts",
        unit: "Currencies",
        date: "Event time",
        meta: "Last updated",
        message: "Empty message",
    },
    statistics: {
        label: "Metric labels",
        value: "Values",
        unit: "Units",
        meta: "Sources",
        date: "Last updated",
        message: "Empty message",
    },
    agent_directory: {
        heading: "Title",
        name: "Agent names",
        address: "Regions",
        body: "Payment methods",
        status: "Availability",
        label: "Search label",
        input: "Search text",
        button: "Button labels",
        meta: "Result count",
        date: "Last updated",
        message: "Empty message",
    },
    location_directory: {
        heading: "Title",
        name: "Location names",
        address: "Addresses",
        hours: "Hours",
        label: "Search label",
        input: "Search text",
        button: "Button labels",
        message: "Status messages",
    },
    form: {
        heading: "Title",
        label: "Field labels",
        input: "Input text",
        note: "Consent",
        link: "Privacy link",
        button: "Submit button",
        message: "Confirmation and errors",
    },
    popup: {
        heading: "Title",
        body: "Body text",
        link: "Links",
        button: "Button labels",
        label: "Open and close controls",
    },
    sticky_actions: { label: "Action labels" },
};

export function textRoles(n: Data): { key: string; label: string }[] {
    const base = roles[n.type_key] || {};
    const option = activeBanner(n);
    let current = base;
    if (option) {
        switch (n.type_key) {
            case "payment_actions":
                current = { badge: "Eyebrow", ...base };
                break;
            case "countdown":
                current = {
                    badge: "Eyebrow", heading: base.heading, body: "Description",
                    value: base.value, unit: base.unit, message: base.message, button: base.button,
                };
                break;
            case "social_strip":
                current = { badge: "Eyebrow", heading: base.heading, body: base.body, label: base.label };
                break;
            case "sticky_actions":
                current = { badge: "Brand mark", heading: "Quick access", ...base };
                if (option.theme === "bloom" || n.content.animation_style === "bloom")
                    current.note = "Helper text";
                break;
        }
    }
    return Object.entries(current).map(([key, label]) => ({
        key,
        label,
    }));
}

const families: Record<string, string> = {
    "system-ui": "system-ui",
    serif: "serif",
    "sans-serif": "sans-serif",
    monospace: "monospace",
};

export type TextStyles = Record<
    string,
    { "data-text-role": string; style: CSSProperties }
>;

// Resolve once per module. No CSS selectors reach sibling or nested modules,
// and unconfigured roles keep the preset's native typography.
export function textStyles(n: Data, every = false): TextStyles {
    const selected = n.style?.typography || {};
    const result: TextStyles = {};
    for (const { key } of textRoles(n)) {
        const v = selected[key];
        // All words of the section get another size: every text has to be found.
        if (every) result[key] = { "data-text-role": key, style: {} };
        if (!v) continue;
        const style: CSSProperties = {};
        if (Object.hasOwn(families, v.font_family))
            style.fontFamily = families[v.font_family];
        if (
            Number.isInteger(v.font_size) &&
            v.font_size >= 10 &&
            v.font_size <= 96
        )
            style.fontSize = v.font_size / 16 + "rem";
        if ([400, 500, 600, 700, 800].includes(v.font_weight))
            style.fontWeight = v.font_weight;
        if (v.font_style === "italic" || v.font_style === "normal")
            style.fontStyle = v.font_style;
        if (/^(#[a-f0-9]{6}([a-f0-9]{2})?|transparent)$/i.test(v.text_color))
            style.color = v.text_color;
        if (Object.keys(style).length)
            result[key] = { "data-text-role": key, style };
    }
    return result;
}
