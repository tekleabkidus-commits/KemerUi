import { useEffect, useMemo, useRef, useState } from "react";
import { modules, node, type Data } from "./model";
import { Page } from "./render";
import { BannerMode, designChoice, ModuleBackground, withModuleBackground } from "./studio-editor";
import { applyBanner, bannerOption, bannerOptions } from "./banner-options";
import { fastGames } from "./bundled-icons";
import { designGroup, designGroups, moduleAnimations, sampleSnapshot } from "./starter-content";
import { moduleChoiceGroups, moduleDisplayName, moduleSearchTerms, updatedModuleNumber } from "./module-labels";

export function matchingBanners(type: string, filter = "") {
    const query = filter.trim().toLowerCase();
    return bannerOptions(type).filter(({ code, name, description }) =>
        [code, name, description].join(" ").toLowerCase().includes(query),
    );
}

// A design selection starts with its reference motion. Further edits only
// update the requested control, including an explicit "No animation".
export function previewSettings(type: string, variant: string, design = "standard", animation = "none") {
    const option = bannerOption(type, design);
    return option
        ? { variant: option.variant, design, animation: option.motion, banner: true }
        : { variant, design, animation, banner: false };
}
type PreviewSettings = ReturnType<typeof previewSettings>;

export function previewModule(type: string, settings: PreviewSettings) {
    const { variant, design, animation, banner } = settings;
    const draft = node(type, variant, design, animation);
    return banner ? applyBanner(draft, design, animation, true) : draft;
}

export function DesignControls({ group, value, set, fixedDesign = false }: {
    group: Data;
    value: PreviewSettings;
    set: (next: PreviewSettings) => void;
    fixedDesign?: boolean;
}) {
    const type = group.type_key;
    const options = bannerOptions(type);
    function choose(design: string) {
        const variant = design === "standard" ? value.variant : group.variant;
        set(previewSettings(type, variant, design, value.animation));
    }
    return <>
        {!fixedDesign && group.designs.length > 0 && <label>Design<select value={value.design} onChange={(e) => choose(e.target.value)}>
            <option value="standard">Existing standard design</option>
            {group.designs.map((option: Data) => <option key={option.key} value={option.key}>{designChoice(type, option)}</option>)}
        </select></label>}
        <label>Animation<select value={value.animation} onChange={(e) => set({ ...value, animation: e.target.value })}>
            <option value="none">No animation</option>
            {group.animations.map((option: Data) => <option key={option.key} value={option.key}>{designChoice(type, option, true)}</option>)}
        </select></label>
        {!!options.length && <BannerMode enabled={value.banner} set={(enabled) => {
            if (enabled) choose(value.design === "standard" ? options[0].design : value.design);
            else set({ ...value, banner: false });
        }} />}
    </>;
}

function Thumbnail({ family, lang, onPreview, filter }: Data) {
    const options = bannerOptions(family.type_key);
    const matches = matchingBanners(family.type_key, filter);
    const match = matches.length === 1 ? matches[0] : undefined;
    const root = useRef<HTMLDivElement>(null);
    const [visible, show] = useState(false);
    const sample = useMemo(() => {
        const draft = node(family.type_key);
        return sampleSnapshot(match ? applyBanner(draft, match.design, undefined, true) : draft, Date.now());
    }, [family.type_key, match?.design]);
    useEffect(() => {
        if (!root.current) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                show(true);
                observer.disconnect();
            }
        }, { rootMargin: "120px" });
        observer.observe(root.current);
        return () => observer.disconnect();
    }, []);
    return <div className="module-choice" data-module-family={family.type_key} data-updated-number={updatedModuleNumber(family)} ref={root}>
        <div className="module-thumbnail" aria-hidden="true" inert>
            {visible ? <div className="module-thumbnail-page">
                <Page snapshot={sample} lang={lang} select={() => {}} />
            </div> : <img src={family.type_key === "icon_navigation"
                ? fastGames[0].still || fastGames[0].src
                : "/design-presets/stadium.webp"} alt="" loading="lazy" />}
        </div>
        <button type="button" onClick={() => onPreview(match?.design)} aria-label={"Preview " + family.name}>
            <strong>{family.name}</strong>
            <small>{family.id} · {family.variants.length} layouts{options.length
                ? " · " + (match ? match.code + " " + match.name + " · " + match.description : options[0].code + "–" + options.at(-1)!.code)
                : designGroup(family.type_key)?.designs.length ? " · New designs" : " · 5 motions"}</small>
        </button>
    </div>;
}

export function ModulePicker({ filter, lang, onAdd, readOnly = false }: Data) {
    const [family, choose] = useState<Data | null>(null);
    const [settings, change] = useState(() => previewSettings("", ""));
    const { variant, design, animation, banner } = settings;
    const [background, setBackground] = useState<string>();
    const [width, changeWidth] = useState(390);
    const [openedAt, opened] = useState(Date.now);
    const dialog = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const group = family && designGroup(family.type_key);
    const draft = useMemo(() => family
        ? previewModule(family.type_key, settings)
        : null, [family, settings]);
    const selected = useMemo(() => draft
        ? sampleSnapshot(withModuleBackground(draft, background), openedAt)
        : null, [draft, background, openedAt]);
    function close() { dialog.current?.close(); choose(null); opener.current?.focus(); }
    function preview(m: Data, design?: string) {
        opener.current = document.activeElement as HTMLElement;
        setBackground(undefined);
        choose(m); change(previewSettings(m.type_key, m.default_variant, design)); opened(Date.now());
    }
    useEffect(() => { if (family && !dialog.current?.open) dialog.current?.showModal(); }, [family]);
    const found = modules.filter((m) => {
        const options = designGroup(m.type_key);
        return matchingBanners(m.type_key, filter).length > 0 || [moduleSearchTerms(m), options?.label || "",
            ...(m.type_key === "icon_navigation" ? ["Fast Games", ...fastGames.map((game) => game.name)] : []),
            ...m.variants.map((variant: Data) => variant.label),
            ...(options?.designs || []).map((option: Data) => option.label + " " + (option.preview || "")),
            ...(options?.animations || []).map((option: Data) => option.label)]
            .join(" ").toLowerCase().includes(String(filter || "").toLowerCase());
    });
    return <>
        <p className="picker-intro">Preview a module with sample content, then choose its layout.</p>
        {moduleChoiceGroups(found).map((section) => <section className="module-family-group" data-module-group={section.key} key={section.key} aria-label={section.label}>
            <header><h3>{section.label}</h3><p>{section.description}</p></header>
            <div className="module-library">{section.modules.map((m) => <Thumbnail key={m.id} family={m} lang={lang} filter={filter} onPreview={(design?: string) => preview(m, design)} />)}</div>
        </section>)}
        {!found.length && <p>No modules match this search.</p>}
        <dialog ref={dialog} className="module-picker-dialog" aria-labelledby="module-picker-title"
            onCancel={(event) => { event.preventDefault(); close(); }}>
            {family && draft && selected && <>
                <header className="module-picker-heading">
                    <div><small>{family.id} · Module preview</small><h2 id="module-picker-title">{family.name}</h2></div>
                    <button type="button" onClick={close}>Close</button>
                </header>
                <div className="module-picker-options">
                    <label>Layout<select value={variant} onChange={(e) => change({ ...settings, variant: e.target.value, banner: false })}>
                        {family.variants.map((v: Data, i: number) => <option key={v.key} value={v.key}>{i + 1}. {v.label}</option>)}
                    </select></label>
                    {group && <DesignControls group={group} value={settings} set={change} />}
                    <label>Preview size<select value={width} onChange={(e) => changeWidth(+e.target.value)}>
                        <option value={390}>Phone · 390px</option><option value={768}>Tablet · 768px</option><option value={1120}>Desktop · 1120px</option>
                    </select></label>
                    <ModuleBackground color={background} set={setBackground} />
                </div>
                <div className="module-picker-preview" tabIndex={0} aria-label="Scrollable module sample">
                    <div style={{ width }} onSubmitCapture={(e) => e.preventDefault()}
                        onClickCapture={(e) => { if ((e.target as Element).closest("a")) e.preventDefault(); }}>
                        <Page key={family.id + variant + design + animation + banner} snapshot={selected} lang={lang} select={() => {}} />
                    </div>
                </div>
                <footer className="module-picker-footer">
                    <p>Sample artwork and copy are editable. Configure your destinations, media and data before publishing.</p>
                    {!readOnly && <button type="button" className="primary" onClick={() => {
                        onAdd(withModuleBackground(draft, background)); close();
                    }}>Add this module</button>}
                </footer>
            </>}
        </dialog>
    </>;
}

export function CustomizationList() {
    return <details className="customization-list"><summary>New designs and animation options</summary>
        <div><strong>Motion for every original module</strong>
            <p>The other 21 original module families keep their layout and offer {moduleAnimations.map((motion: Data) => motion.label).join(" · ")}. No animation remains the default.</p>
        </div>
        {designGroups.map((group) => <div key={group.type_key}>
            <strong>{moduleDisplayName(group.type_key)}</strong>
            {group.compatible_modules?.map((compatible: Data) => <p key={compatible.type_key}>Also available on {moduleDisplayName(compatible.type_key)} · {compatible.module_id}</p>)}
            <p>{group.designs.map((design: Data) => designChoice(group.type_key, design)).join(" · ")}</p>
            <small>Animations: {group.animations.map((animation: Data) => designChoice(group.type_key, animation, true)).join(" · ")}</small>
        </div>)}
    </details>;
}
