import { useState } from "react";
import { modules, node, type Data } from "./model";
import { populate } from "./gallery-content";
import { Page } from "./render";
import { designGroup, sampleSnapshot } from "./starter-content";
import { CustomizationList, DesignControls, matchingBanners, previewModule, previewSettings } from "./module-picker";
import { ModuleBackground } from "./studio-editor";
import register from "../../validation/VARIANTS.csv?raw";

const samples = import.meta.glob<Data>(
    "../../contracts/examples/modules/*.json",
    { eager: true, import: "default" },
);
const qualified = new Set(
    register
        .split(/\r?\n/)
        .slice(1)
        .flatMap((row) => {
            const [family, , variant, , status] = row.split(",", 5);
            return status === "PASS" ? [family + "/" + variant] : [];
        }),
);

function sample(m: Data, variant: string) {
    const source =
        samples[
            "../../contracts/examples/modules/" +
                m.id +
                "_" +
                m.type_key +
                ".json"
        ];
    const n = structuredClone(source);
    n.variant = variant;
    function translate(value: any) {
        if (!value || typeof value !== "object") return;
        if (typeof value.en === "string") value.am ??= "የናሙና ጽሑፍ";
        if (value.en?.type === "doc")
            value.am ??= {
                type: "doc",
                children: [
                    {
                        type: "paragraph",
                        children: [
                            { type: "text", text: "ይህ ለማሳያ የተዘጋጀ ጽሑፍ ነው።" },
                        ],
                    },
                ],
            };
        Object.values(value).forEach(translate);
    }
    translate(n);
    if (m.id === "M01")
        n.content.headline = {
            en: "Explore the highlands",
            am: "ደጋማ ቦታዎችን ያስሱ",
        };
    if (m.id === "M02")
        n.content.slides = ["Morning trails", "Sunset walks"].map((en, i) => ({
            ...n.content.slides[0],
            id: "slide_" + i,
            headline: { en, am: i ? "የምሽት ጉዞ" : "የጠዋት ጉዞ" },
        }));
    if (m.id === "M04")
        n.content.items = ["Weekend walks", "Family day", "Trail guides"].map(
            (en, i) => ({
                ...n.content.items[0],
                id: "card_" + i,
                title: { en, am: ["የሳምንቱ መጨረሻ", "የቤተሰብ ቀን", "መመሪያዎች"][i] },
            }),
        );
    if (m.id === "M05") {
        n.content.title = {
            en: "Highland trail challenge",
            am: "የደጋ መንገድ ውድድር",
        };
        n.content.terms = {
            en: "One entry per participant.",
            am: "ለእያንዳንዱ ተወዳዳሪ አንድ ጊዜ ብቻ።",
        };
        n.content.image = { kind: "image", decorative: true };
        n.content.prizes = ["500.00", "300.00", "200.00"].map((amount, i) => ({
            id: "tier_" + i,
            label: {
                en: ["First place", "Second place", "Third place"][i],
                am: ["አንደኛ ደረጃ", "ሁለተኛ ደረጃ", "ሦስተኛ ደረጃ"][i],
            },
            amount,
            currency: "ETB",
        }));
        n.actions[0].label = { en: "View event details", am: "ዝርዝሩን ይመልከቱ" };
    }
    if (m.id === "M06") {
        n.content.heading = { en: "Explore the collection", am: "ስብስቡን ያስሱ" };
        n.content.items = Array.from({ length: 8 }, (_, i) => ({
            ...n.content.items[0],
            id: "trail_" + i,
            title: {
                en: "Highland trail " + (i + 1),
                am: "የደጋ መንገድ " + (i + 1),
            },
            provider: { en: "Trail studio", am: "የመንገድ ስቱዲዮ" },
        }));
    }
    if (m.id === "M03") {
        const action = n.content.items[0].action;
        const { items, mobile_columns, desktop_columns } = node(m.type_key, variant).content;
        n.content = {
            ...n.content,
            mobile_columns,
            desktop_columns,
            items: items.map((item: Data) => ({ ...item, action })),
        };
    }
    return n;
}

function bannerMatches(search: string) {
    return modules.flatMap((m) => matchingBanners(m.type_key, search).map((option) => ({ m, option })));
}

export function Gallery() {
    const [family, choose] = useState(modules[0]);
    const [settings, change] = useState(() => previewSettings(family.type_key, family.default_variant));
    const { variant, design: preset, animation, banner } = settings;
    const [search, filter] = useState("");
    const matches = bannerMatches(search);
    const [width, resize] = useState(390);
    const [lang, language] = useState("en");
    const [style, design] = useState<Data>({});
    const [start] = useState(Date.now);
    const group = designGroup(family.type_key);
    const usesDesignSample = !!group && (preset !== "standard" || animation !== "none");
    const designSample = usesDesignSample ? sampleSnapshot(previewModule(family.type_key, settings), start) : null;
    const n = designSample?.document || sample(family, variant);
    const datasets = designSample?.datasets || populate(n, start);
    n.style = { ...n.style, ...style };
    return (
        <div style={{ minWidth: 0 }}>
            <h1>Module gallery</h1>
            <p>
                Sample content only. Changes stay in this preview. Illustrative
                artwork only. Live integrations and publication are unavailable
                here.
            </p>
            <CustomizationList />
            <label className="gallery-banner-search">
                Find a banner
                <input
                    type="search"
                    placeholder="Search by code, design or motion"
                    list="gallery-banner-options"
                    value={search}
                    onChange={(event) => {
                        const value = event.target.value;
                        filter(value);
                        const results = bannerMatches(value);
                        if (results.length !== 1) return;
                        const { m, option } = results[0];
                        if (m.id !== family.id) design({});
                        choose(m);
                        change(previewSettings(m.type_key, option.variant, option.design));
                    }}
                />
                <datalist id="gallery-banner-options">
                    {matches.map(({ option }) => (
                        <option key={option.code} value={option.code}>{option.name} · {option.description}</option>
                    ))}
                </datalist>
                {!matches.length && <small role="status">No matching banners</small>}
            </label>
            <div className="bar gallery-controls">
                <label>
                    Module family
                    <select
                        value={family.id}
                        onChange={(e) => {
                            const m = modules.find(
                                (x) => x.id === e.target.value,
                            )!;
                            choose(m);
                            filter("");
                            change(previewSettings(m.type_key, m.default_variant));
                            design({});
                        }}
                    >
                        {modules.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.id} · {m.name}
                            </option>
                        ))}
                    </select>
                </label>
                {group && <DesignControls group={group} value={settings} set={(next) => {
                    if (next.design !== preset || !next.banner) filter("");
                    change(next);
                }} />}
                <label>
                    Layout variant
                    <select
                        value={variant}
                        onChange={(e) => {
                            filter("");
                            change({ ...settings, variant: e.target.value, banner: false });
                        }}
                    >
                        {family.variants.map((v: Data) => (
                            <option key={v.key} value={v.key}>
                                {v.label}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Preview width
                    <select
                        value={width}
                        onChange={(e) => resize(+e.target.value)}
                    >
                        {[320, 360, 390, 430, 768, 1024, 1440].map((w) => (
                            <option key={w} value={w}>
                                {w < 768
                                    ? "Mobile"
                                    : w < 1024
                                      ? "Tablet"
                                      : "Desktop"}{" "}
                                · {w}px
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Preview language
                    <select
                        value={lang}
                        onChange={(e) => language(e.target.value)}
                    >
                        <option value="en">English</option>
                        <option value="am">አማርኛ</option>
                    </select>
                </label>
            </div>
            <p role="status">
                {family.id} · {variant} ·{" "}
                {qualified.has(family.id + "/" + variant)
                    ? "Locally qualified"
                    : "Smoke coverage only"}{" "}
                · Device, assistive technology, host and production checks
                pending
            </p>
            <div className="bar">
                <ModuleBackground
                    key={family.id}
                    color={n.style.background_color}
                    set={(background_color) => design({ ...style, background_color })}
                />
                <label>
                    Text color
                    <input
                        type="color"
                        value={n.style.text_color || "#17243c"}
                        onChange={(e) =>
                            design({ ...style, text_color: e.target.value })
                        }
                    />
                </label>
                <label>
                    Padding {n.style.padding ?? 18}px
                    <input
                        type="range"
                        min="0"
                        max="64"
                        value={n.style.padding ?? 18}
                        onChange={(e) =>
                            design({ ...style, padding: +e.target.value })
                        }
                    />
                </label>
                <button onClick={() => design({})}>Reset style</button>
            </div>
            <div
                style={{
                    overflow: "auto",
                    background: "#e8edf5",
                    paddingBlock: 16,
                    contain: "paint",
                }}
                tabIndex={0}
                aria-label="Scrollable sample preview"
            >
                <div
                    style={{ width, margin: "auto", background: "white" }}
                    onSubmitCapture={(e) => e.preventDefault()}
                    onClickCapture={(e) => {
                        if ((e.target as Element).closest("a"))
                            e.preventDefault();
                    }}
                >
                    <Page
                        key={family.id + variant + lang + preset + animation + banner}
                        snapshot={{
                            document: n,
                            datasets,
                            revision: "sample",
                            ...(!usesDesignSample ? { sampleArtwork: true } : {}),
                        }}
                        lang={lang}
                        select={() => {}}
                    />
                </div>
            </div>
        </div>
    );
}

