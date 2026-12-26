import { useState } from "react";
import { modules, node, type Data } from "./model";
import { populate } from "./gallery-content";
import { Page } from "./render";
import { designGroup, sampleSnapshot } from "./starter-content";
import { CustomizationList } from "./module-picker";
import { NavigationBackground } from "./studio-editor";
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

export function Gallery() {
    const [family, choose] = useState(modules[0]);
    const [variant, change] = useState(family.default_variant);
    const [width, resize] = useState(390);
    const [lang, language] = useState("en");
    const [style, design] = useState<Data>({});
    const [preset, changePreset] = useState("standard");
    const [animation, animate] = useState("none");
    const [start] = useState(Date.now);
    const group = designGroup(family.type_key);
    const usesDesignSample = !!group && (preset !== "standard" || animation !== "none");
    const designSample = usesDesignSample ? sampleSnapshot(node(family.type_key, variant, preset, animation), start) : null;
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
                            change(m.default_variant);
                            design({});
                            changePreset("standard");
                            animate("none");
                        }}
                    >
                        {modules.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.id} · {m.name}
                            </option>
                        ))}
                    </select>
                </label>
                {group && <>
                    {group.designs.length > 0 && <label>Design<select value={preset} onChange={(e) => {
                        changePreset(e.target.value);
                        if (e.target.value !== "standard") change(group.variant);
                    }}>
                        <option value="standard">Existing standard design</option>
                        {group.designs.map((option: Data) => <option key={option.key} value={option.key}>{option.label}{option.preview ? " · " + option.preview : ""}</option>)}
                    </select></label>}
                    <label>Animation<select value={animation} onChange={(e) => animate(e.target.value)}>
                        <option value="none">No animation</option>
                        {group.animations.map((option: Data) => <option key={option.key} value={option.key}>{option.label}</option>)}
                    </select></label>
                </>}
                <label>
                    Layout variant
                    <select
                        value={variant}
                        onChange={(e) => change(e.target.value)}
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
                {family.type_key === "icon_navigation" ? (
                    <NavigationBackground style={style} set={design} />
                ) : (
                    <label>
                        Background
                        <input
                            type="color"
                            value={n.style.background_color || "#ffffff"}
                            onChange={(e) =>
                                design({
                                    ...style,
                                    background_color: e.target.value,
                                })
                            }
                        />
                    </label>
                )}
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
                        key={family.id + variant + lang + preset + animation}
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

