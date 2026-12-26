import { useEffect, useMemo, useRef, useState } from "react";
import { modules, node, type Data } from "./model";
import { Page } from "./render";
import { ModuleBackground, withModuleBackground } from "./studio-editor";
import { fastGames } from "./bundled-icons";
import { designGroup, designGroups, moduleAnimations, sampleSnapshot } from "./starter-content";
import { moduleChoiceGroups, moduleDisplayName, moduleSearchTerms, updatedModuleNumber } from "./module-labels";

function Thumbnail({ family, lang, onPreview }: Data) {
    const root = useRef<HTMLDivElement>(null);
    const [visible, show] = useState(false);
    const sample = useMemo(() => sampleSnapshot(node(family.type_key), Date.now()), [family.type_key]);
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
        <button type="button" onClick={onPreview} aria-label={"Preview " + family.name}>
            <strong>{family.name}</strong>
            <small>{family.id} · {family.variants.length} layouts{designGroup(family.type_key)?.designs.length ? " · New designs" : " · 5 motions"}</small>
        </button>
    </div>;
}

export function ModulePicker({ filter, lang, onAdd, readOnly = false }: Data) {
    const [family, choose] = useState<Data | null>(null);
    const [variant, changeVariant] = useState("");
    const [design, changeDesign] = useState("standard");
    const [animation, changeAnimation] = useState("none");
    const [background, setBackground] = useState<string>();
    const [width, changeWidth] = useState(390);
    const [openedAt, opened] = useState(Date.now);
    const dialog = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const group = family && designGroup(family.type_key);
    const draft = useMemo(() => family
        ? node(family.type_key, variant, group ? design : undefined, group ? animation : undefined)
        : null, [family, variant, design, animation]);
    const selected = useMemo(() => draft
        ? sampleSnapshot(withModuleBackground(draft, background), openedAt)
        : null, [draft, background, openedAt]);
    function close() { dialog.current?.close(); choose(null); opener.current?.focus(); }
    function preview(m: Data) {
        opener.current = document.activeElement as HTMLElement;
        setBackground(undefined);
        choose(m); changeVariant(m.default_variant); changeDesign("standard"); changeAnimation("none"); opened(Date.now());
    }
    useEffect(() => { if (family && !dialog.current?.open) dialog.current?.showModal(); }, [family]);
    const found = modules.filter((m) => {
        const options = designGroup(m.type_key);
        return [moduleSearchTerms(m), options?.label || "",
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
            <div className="module-library">{section.modules.map((m) => <Thumbnail key={m.id} family={m} lang={lang} onPreview={() => preview(m)} />)}</div>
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
                    <label>Layout<select value={variant} onChange={(e) => changeVariant(e.target.value)}>
                        {family.variants.map((v: Data, i: number) => <option key={v.key} value={v.key}>{i + 1}. {v.label}</option>)}
                    </select></label>
                    {group && <>
                        {group.designs.length > 0 && <label>Design<select value={design} onChange={(e) => { changeDesign(e.target.value); if (e.target.value !== "standard") changeVariant(group.variant); }}>
                            <option value="standard">Existing standard design</option>
                            {group.designs.map((d: Data) => <option key={d.key} value={d.key}>{d.label}{d.preview ? " · " + d.preview : ""}</option>)}
                        </select></label>}
                        <label>Animation<select value={animation} onChange={(e) => changeAnimation(e.target.value)}>
                            <option value="none">No animation</option>
                            {group.animations.map((a: Data) => <option key={a.key} value={a.key}>{a.label}</option>)}
                        </select></label>
                    </>}
                    <label>Preview size<select value={width} onChange={(e) => changeWidth(+e.target.value)}>
                        <option value={390}>Phone · 390px</option><option value={768}>Tablet · 768px</option><option value={1120}>Desktop · 1120px</option>
                    </select></label>
                    <ModuleBackground color={background} set={setBackground} />
                </div>
                <div className="module-picker-preview" tabIndex={0} aria-label="Scrollable module sample">
                    <div style={{ width }} onSubmitCapture={(e) => e.preventDefault()}
                        onClickCapture={(e) => { if ((e.target as Element).closest("a")) e.preventDefault(); }}>
                        <Page key={family.id + variant + design + animation} snapshot={selected} lang={lang} select={() => {}} />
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
            <p>{group.designs.map((design: Data) => design.label + (design.preview ? " (" + design.preview + ")" : "")).join(" · ")}</p>
            <small>Animations: {group.animations.map((animation: Data) => animation.label).join(" · ")}</small>
        </div>)}
    </details>;
}
