import type { Data } from "./model";

const copy = (en: string, am: string) => ({ en, am });
const paragraph = (text: string) => ({
    type: "doc",
    children: [{ type: "paragraph", children: [{ type: "text", text }] }],
});
const body = (en: string, am: string) => ({
    en: paragraph(en),
    am: paragraph(am),
});
const meeting = copy("Trail meeting point", "የጉዞ መነሻ ቦታ");
const directions = body(
    "Meet at the park entrance ten minutes before your walk.",
    "ጉዞው ከመጀመሩ ከአስር ደቂቃ በፊት በፓርኩ መግቢያ ይገኙ።",
);
const supplies = body(
    "Bring water and comfortable walking shoes.",
    "ውሃ እና ምቹ የእግር ጉዞ ጫማ ይዘው ይምጡ።",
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
            alt: copy("Illustrative landscape sample", "የመልክዓ ምድር ናሙና ምስል"),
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
        n.actions[0].label = copy("View details", "ዝርዝሩን ይመልከቱ");
    switch (n.type_key) {
        case "payment_actions": {
            c.heading = copy("Account options", "የመለያ አማራጮች");
            c.supporting_text = copy(
                "Choose an option to continue in the account service.",
                "ለመቀጠል አንዱን አማራጭ ይምረጡ።",
            );
            const labels = [
                copy("Deposit", "ገንዘብ ያስገቡ"),
                copy("Withdraw", "ገንዘብ ያውጡ"),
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
            c.title = copy("Plan your walk", "ጉዞዎን ያቅዱ");
            c.steps = [
                { ...c.steps[0], title: meeting, body: directions },
                {
                    ...c.steps[0],
                    id: "gear",
                    title: copy("What to bring", "ምን ይዘው ይምጡ"),
                    body: supplies,
                },
            ];
            break;
        case "faq":
            c.items = [
                {
                    ...c.items[0],
                    question: copy("Where do we meet?", "የት እንገናኛለን?"),
                    answer: directions,
                },
                {
                    ...c.items[0],
                    id: "gear",
                    question: copy("What should I bring?", "ምን ይዤ ልምጣ?"),
                    answer: supplies,
                },
            ];
            break;
        case "rich_text":
            c.heading = meeting;
            c.icon = { source: "bundled", key: "information" };
            c.tone = "information";
            for (const lang of ["en", "am"] as const) {
                const note = lang === "am" ? "ምን ይዘው ይምጡ" : "What to bring";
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
            c.heading = copy("Along the trail", "በመንገዱ ላይ");
            c.items = [
                copy("Sunrise", "የፀሐይ መውጫ"),
                copy("The valley", "ሸለቆው"),
                copy("The ridge", "ተራራው"),
            ].map((caption, i) => ({
                ...c.items[0],
                id: "view_" + i,
                caption,
                image: { ...c.items[0].image, decorative: false, alt: caption },
            }));
            break;
        case "video":
            c.title = copy("A walk through the valley", "በሸለቆው የእግር ጉዞ");
            c.description = copy(
                "Silent colour test clip",
                "ድምፅ የሌለው የቀለም ሙከራ",
            );
            c.poster.alt = copy(
                "Hills beneath the sun",
                "በፀሐይ ብርሃን የተሸፈኑ ተራሮች",
            );
            break;
        case "announcement":
            c.messages[0].text = copy(
                "The north trail is closed for repairs.",
                "የሰሜን መንገድ ለጥገና ተዘግቷል።",
            );
            c.messages.push({
                id: "south",
                text: copy(
                    "The south trail remains open.",
                    "የደቡብ መንገድ ክፍት ነው።",
                ),
            });
            c.dismissible = n.variant === "dismissible";
            break;
        case "countdown":
            c.title = copy("Weekend walk begins in", "የሳምንቱ መጨረሻ ጉዞ ለመጀመር");
            c.ends_at = new Date(start + 172800000).toISOString();
            c.ended_text = copy("Walk started", "ጉዞው ተጀምሯል");
            break;
        case "support_panel":
            c.heading = copy("Trip support", "የጉዞ ድጋፍ");
            c.channels[0].hours = copy(
                "Weekdays · 09:00–16:00",
                "ከሰኞ እስከ ዓርብ · 09:00–16:00",
            );
            c.channels[0].label = copy("Contact a guide", "መመሪያ ሰጪውን ያነጋግሩ");
            break;
        case "social_strip":
            c.channels[0].label = copy(
                "Trail updates on Telegram",
                "የጉዞ ዜና በቴሌግራም",
            );
            break;
        case "tabs":
            c.tabs[0].label = copy("Meeting point", "መነሻ ቦታ");
            c.tabs[1].label = copy("Equipment", "መሳሪያዎች");
            n.children[0].content.body = directions;
            n.children[1].content.body = supplies;
            break;
        case "comparison_table":
            c.columns[0].highlight = true;
            c.columns[0].label = copy("Distance", "ርቀት");
            c.rows = [
                copy("Lake loop", "የሐይቅ ዙሪያ"),
                copy("Ridge path", "የተራራ መንገድ"),
            ].map((label, i) => ({
                id: "route_" + i,
                label,
                cells: [copy(i ? "8 km" : "3 km", i ? "8 ኪ.ሜ" : "3 ኪ.ሜ")],
            }));
            break;
        case "app_download":
            c.show_qr = n.variant === "qr";
            c.version_label = copy("Sample version 2", "የናሙና ስሪት 2");
            c.title = copy("Take the map offline", "ካርታውን ያውርዱ");
            c.platform_label = copy("Android map app", "የአንድሮይድ ካርታ መተግበሪያ");
            break;
        case "legal":
            c.body = body(
                "Stay on marked trails and follow park rules.",
                "ምልክት በተደረገባቸው መንገዶች ይሂዱ፣ የፓርኩንም ደንቦች ያክብሩ።",
            );
            break;
        case "leaderboard":
            c.title = copy("Trail challenge", "የመንገድ ውድድር");
            c.score_label = copy("Points", "ነጥቦች");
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
            c.title = copy("Walk results", "የጉዞ ውጤቶች");
            datasets[c.dataset_id] = {
                records: [
                    {
                        id: "finish",
                        event_label: copy("5 km finish", "የ5 ኪ.ሜ መድረሻ"),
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
                label: copy("Marked trails", "ምልክት ያላቸው መንገዶች"),
                manual_value: "18",
                source_label: copy("Sample park survey", "የፓርክ ጥናት ናሙና"),
                observed_at,
            });
            break;
        case "agent_directory":
            c.title = copy("Information desks", "የመረጃ ማዕከላት");
            datasets[c.dataset_id] = {
                records: [
                    {
                        id: "desk",
                        display_name: copy("East gate", "የምሥራቅ በር"),
                        region: copy("North park", "ሰሜን ፓርክ"),
                        payment_method_keys: [],
                        availability: "unknown",
                        observed_at,
                    },
                ],
            };
            break;
        case "location_directory":
            c.title = copy("Visitor centres", "የጎብኚዎች ማዕከላት");
            c.locations[0].name = copy("Park office", "የፓርኩ ቢሮ");
            c.locations[0].address = copy(
                "Near the east entrance",
                "ከምሥራቅ መግቢያው አጠገብ",
            );
            break;
        case "form":
            c.title = copy("Ask a guide", "መመሪያ ሰጪውን ይጠይቁ");
            c.fields[0].label = copy("Your question", "ጥያቄዎ");
            c.submit_label = copy("Send question", "ጥያቄ ይላኩ");
            c.success_message = copy("Question received", "ጥያቄዎ ደርሷል");
            break;
        case "popup":
            c.title = copy("Before you set out", "ጉዞ ከመጀመርዎ በፊት");
            c.body = supplies;
            break;
        case "sticky_actions":
            c.items[0].label = copy("View routes", "መንገዶችን ይመልከቱ");
            break;
    }
    fillMissingSampleImages(n);
    return datasets;
}
