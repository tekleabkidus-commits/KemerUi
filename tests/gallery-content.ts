import type { Data } from "../resources/js/model";

const copy = (en: string) => ({ en });
const paragraph = (text: string) => ({
    type: "doc",
    children: [{ type: "paragraph", children: [{ type: "text", text }] }],
});
const body = (en: string) => ({
    en: paragraph(en),
});
const meeting = copy("Trail meeting point");
const directions = body(
    "Meet at the park entrance ten minutes before your walk.",
);
const supplies = body(
    "Bring water and comfortable walking shoes.",
);

// Standard-gallery examples are private clones. Fill only their unillustrated
// optional image slots; the existing sampleArtwork preview flag resolves these
// references to the bundled catalogue landscape without creating media records.
export function fillMissingSampleImages(n: Data) {
    const c = n.content;
    if (!c || c.sample_artwork) return;
    const fill = (item: Data) => {
        if (item.image != null || item.artwork_preset) return;
        item.image = {
            kind: "image",
            decorative: false,
            alt: copy("Illustrative landscape sample"),
        };
    };
    switch (n.type_key) {
        case "promotion_collection":
            c.items?.forEach(fill);
            break;
        case "step_guide":
            c.steps?.forEach(fill);
            break;
        case "app_download":
        case "popup":
            fill(c);
            break;
    }
}

// Only mutates a cloned example. Synthetic records use the same public
// projection as a published page, without access to brand data or services.
export function populate(n: Data, start: number) {
    const c = n.content;
    const observed_at = new Date(start).toISOString();
    const datasets: Data = {};
    if (n.actions?.length)
        n.actions[0].label = copy("View details");
    switch (n.type_key) {
        case "payment_actions": {
            c.heading = copy("Account options");
            c.supporting_text = copy(
                "Choose an option to continue in the account service.",
            );
            const labels = [
                copy("Deposit"),
                copy("Withdraw"),
            ];
            n.actions = labels.map((label, i) => ({
                ...n.actions[0],
                id: "option_" + i,
                label,
                payload: {
                    url: "https://demo.example/" + (i ? "withdraw" : "deposit"),
                },
            }));
            c.actions_list = n.actions.map((a: Data, i: number) => ({
                id: "link_" + i,
                icon: { source: "bundled", key: i ? "shield" : "arrow" },
                label: a.label,
                action: a.id,
                emphasis: i ? "secondary" : "primary",
            }));
            break;
        }
        case "step_guide":
            c.title = copy("Plan your walk");
            c.steps = [
                { ...c.steps[0], title: meeting, body: directions },
                {
                    ...c.steps[0],
                    id: "gear",
                    title: copy("What to bring"),
                    body: supplies,
                },
            ];
            break;
        case "faq":
            c.items = [
                {
                    ...c.items[0],
                    question: copy("Where do we meet?"),
                    answer: directions,
                },
                {
                    ...c.items[0],
                    id: "gear",
                    question: copy("What should I bring?"),
                    answer: supplies,
                },
            ];
            break;
        case "rich_text":
            c.heading = meeting;
            c.icon = { source: "bundled", key: "information" };
            c.tone = "information";
            for (const lang of ["en"] as const) {
                const note = "What to bring";
                c.body[lang] = {
                    type: "doc",
                    children: [
                        ...directions[lang].children,
                        {
                            type: "heading",
                            level: 3,
                            children: [{ type: "text", text: note }],
                        },
                        {
                            type: "callout",
                            tone: "information",
                            children: supplies[lang].children,
                        },
                    ],
                };
            }
            break;
        case "popup":
            c.title = meeting;
            c.body = directions;
            break;
        case "image_gallery":
            c.lightbox = true;
            c.heading = copy("Along the trail");
            c.items = [
                copy("Sunrise"),
                copy("The valley"),
                copy("The ridge"),
            ].map((caption, i) => ({
                ...c.items[0],
                id: "view_" + i,
                caption,
                image: { ...c.items[0].image, decorative: false, alt: caption },
            }));
            break;
        case "video":
            c.title = copy("A walk through the valley");
            c.description = copy(
                "Silent colour test clip",
            );
            c.poster.alt = copy(
                "Hills beneath the sun",
            );
            break;
        case "announcement":
            c.messages[0].text = copy(
                "The north trail is closed for repairs.",
            );
            c.messages.push({
                id: "south",
                text: copy(
                    "The south trail remains open.",
                ),
            });
            c.dismissible = n.variant === "dismissible";
            break;
        case "countdown":
            c.title = copy("Weekend walk begins in");
            c.ends_at = new Date(start + 172800000).toISOString();
            c.ended_text = copy("Walk started");
            break;
        case "support_panel":
            c.heading = copy("Trip support");
            c.channels[0].hours = copy(
                "Weekdays · 09:00–16:00",
            );
            c.channels[0].label = copy("Contact a guide");
            break;
        case "social_strip":
            c.channels[0].label = copy(
                "Trail updates on Telegram",
            );
            break;
        case "tabs":
            c.tabs[0].label = copy("Meeting point");
            c.tabs[1].label = copy("Equipment");
            n.children[0].content.body = directions;
            n.children[1].content.body = supplies;
            break;
        case "comparison_table":
            c.columns[0].highlight = true;
            c.columns[0].label = copy("Distance");
            c.rows = [
                copy("Lake loop"),
                copy("Ridge path"),
            ].map((label, i) => ({
                id: "route_" + i,
                label,
                cells: [copy(i ? "8 km" : "3 km")],
            }));
            break;
        case "app_download":
            c.show_qr = n.variant === "qr";
            c.version_label = copy("Sample version 2");
            c.title = copy("Take the map offline");
            c.platform_label = copy("Android map app");
            break;
        case "legal":
            c.body = body(
                "Stay on marked trails and follow park rules.",
            );
            break;
        case "leaderboard":
            c.title = copy("Trail challenge");
            c.score_label = copy("Points");
            datasets[c.dataset_id] = {
                records: ["Acacia", "Juniper", "Olive"].map(
                    (public_alias, i) => ({
                        id: "rank_" + i,
                        public_alias,
                        observed_at,
                        score: String(38 - i * 3),
                        rank: i + 1,
                    }),
                ),
            };
            break;
        case "results_feed":
            c.title = copy("Walk results");
            datasets[c.dataset_id] = {
                records: [
                    {
                        id: "finish",
                        event_label: copy("5 km finish"),
                        event_at: observed_at,
                        observed_at,
                        public_alias: "Acacia",
                        masked_identifier: "A•••",
                        amount: "100.00",
                        currency: "ETB",
                    },
                ],
            };
            break;
        case "statistics":
            Object.assign(c.metrics[0], {
                label: copy("Marked trails"),
                manual_value: "18",
                source_label: copy("Sample park survey"),
                observed_at,
            });
            break;
        case "agent_directory":
            c.title = copy("Information desks");
            datasets[c.dataset_id] = {
                records: [
                    {
                        id: "desk",
                        display_name: copy("East gate"),
                        region: copy("North park"),
                        payment_method_keys: [],
                        availability: "unknown",
                        observed_at,
                    },
                ],
            };
            break;
        case "location_directory":
            c.title = copy("Visitor centres");
            c.locations[0].name = copy("Park office");
            c.locations[0].address = copy(
                "Near the east entrance",
            );
            break;
        case "form":
            c.title = copy("Ask a guide");
            c.fields[0].label = copy("Your question");
            c.submit_label = copy("Send question");
            c.success_message = copy("Question received");
            break;
        case "popup":
            c.title = copy("Before you set out");
            c.body = supplies;
            break;
        case "sticky_actions":
            c.items[0].label = copy("View routes");
            break;
    }
    fillMissingSampleImages(n);
    return datasets;
}
