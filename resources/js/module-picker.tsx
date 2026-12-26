import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { applyBanner, bannerOption, bannerOptions } from "./banner-options";
import { fastGames } from "./bundled-icons";
import { modules, node, type Data } from "./model";
import {
    moduleChoiceGroups,
    moduleDisplayName,
    moduleSearchTerms,
    updatedModuleNumber,
} from "./module-labels";
import { Page } from "./render";
import { designGroup, designGroups, sampleSnapshot } from "./starter-content";
import { BannerMode, designChoice, ModuleBackground, withModuleBackground } from "./studio-editor";

export function matchingBanners(type: string, filter = "") {
    const query = filter.trim().toLowerCase();
    return bannerOptions(type).filter(({ code, name, description }) =>
        [code, name, description].join(" ").toLowerCase().includes(query),
    );
}

// A design selection starts with its reference motion. Further edits only
// update the requested control, including an explicit "No animation".
export function previewSettings(
    type: string,
    variant: string,
    design = "standard",
    animation = "none",
) {
    const option = bannerOption(type, design);
    return option
        ? { variant: option.variant, design, animation: option.motion, banner: true }
        : { variant, design, animation, banner: false };
}
type Settings = ReturnType<typeof previewSettings>;

export function previewModule(type: string, settings: Settings) {
    const { variant, design, animation, banner } = settings;
    const draft = node(type, variant, design, animation);
    return banner ? applyBanner(draft, design, animation, true) : draft;
}

export function DesignControls({
    group,
    value,
    set,
}: {
    group: Data;
    value: Settings;
    set: (next: Settings) => void;
}) {
    const type = group.type_key;
    const options = bannerOptions(type);
    const choose = (design: string) =>
        set(
            previewSettings(
                type,
                design === "standard" ? value.variant : group.variant,
                design,
                value.animation,
            ),
        );
    return (
        <>
            {group.designs.length > 0 && (
                <label>
                    Design
                    <select value={value.design} onChange={(event) => choose(event.target.value)}>
                        <option value="standard">Standard</option>
                        {group.designs.map((option: Data) => (
                            <option key={option.key} value={option.key}>
                                {designChoice(type, option)}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <label>
                Animation
                <select
                    value={value.animation}
                    onChange={(event) => set({ ...value, animation: event.target.value })}
                >
                    <option value="none">No animation</option>
                    {group.animations.map((option: Data) => (
                        <option key={option.key} value={option.key}>
                            {designChoice(type, option, true)}
                        </option>
                    ))}
                </select>
            </label>
            {!!options.length && (
                <BannerMode
                    enabled={value.banner}
                    set={(enabled) => {
                        if (enabled)
                            choose(
                                value.design === "standard" ? options[0].design : value.design,
                            );
                        else set({ ...value, banner: false });
                    }}
                />
            )}
        </>
    );
}

/** A populated, still picture of one section or design. It draws when it comes into view. */
function Tile({
    family,
    design,
    title,
    note,
    open,
}: {
    family: Data;
    design?: string;
    title: string;
    note: string;
    open: () => void;
}) {
    const root = useRef<HTMLDivElement>(null);
    const [seen, see] = useState(false);
    const sample = useMemo(
        () =>
            seen
                ? sampleSnapshot(
                      previewModule(
                          family.type_key,
                          previewSettings(family.type_key, family.default_variant, design),
                      ),
                      Date.now(),
                  )
                : null,
        [seen, family, design],
    );
    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                see(true);
                observer.disconnect();
            },
            { rootMargin: "120px" },
        );
        observer.observe(root.current!);
        return () => observer.disconnect();
    }, []);
    return (
        <div
            className="module-choice"
            data-module-family={family.type_key}
            data-updated-number={updatedModuleNumber(family)}
            data-design={design}
            ref={root}
        >
            <div className="k-thumb" aria-hidden="true" inert>
                {sample && (
                    <div>
                        <Page snapshot={sample} lang="en" select={() => {}} />
                    </div>
                )}
            </div>
            <button type="button" onClick={open} aria-label={"Preview " + title}>
                <strong>{title}</strong>
                <small>{note}</small>
            </button>
        </div>
    );
}

/** Try the layout, design, motion and background of one section before adding it. */
function Preview({
    family,
    design,
    back,
    add,
}: {
    family: Data;
    design?: string;
    back: () => void;
    add?: (section: Data) => void;
}) {
    const group = designGroup(family.type_key);
    const [settings, change] = useState(() =>
        previewSettings(family.type_key, family.default_variant, design),
    );
    const [background, setBackground] = useState<string>();
    const [width, resize] = useState(390);
    const [now] = useState(Date.now);
    const draft = useMemo(
        () => withModuleBackground(previewModule(family.type_key, settings), background),
        [family, settings, background],
    );
    const sample = useMemo(() => sampleSnapshot(draft, now), [draft, now]);
    const { variant } = settings;
    return (
        <div className="module-preview" role="region" aria-label={family.name + " preview"}>
            <header>
                <button type="button" className="k-btn" onClick={back}>
                    <ArrowLeft size={16} />
                    <span>All sections</span>
                </button>
                <h3>{family.name}</h3>
                {add && (
                    <button type="button" className="k-btn go" onClick={() => add(draft)}>
                        <Plus size={16} />
                        <span>Add this section</span>
                    </button>
                )}
            </header>
            <div className="module-preview-options k-form">
                <label>
                    Layout
                    <select
                        value={variant}
                        onChange={(event) =>
                            change({ ...settings, variant: event.target.value, banner: false })
                        }
                    >
                        {family.variants.map((option: Data) => (
                            <option key={option.key} value={option.key}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </label>
                {group && <DesignControls group={group} value={settings} set={change} />}
                <ModuleBackground color={background} set={setBackground} />
                <label>
                    Screen
                    <select value={width} onChange={(event) => resize(+event.target.value)}>
                        <option value={390}>Phone</option>
                        <option value={768}>Tablet</option>
                        <option value={1120}>Desktop</option>
                    </select>
                </label>
            </div>
            <div className="module-preview-stage" tabIndex={0} aria-label="Sample">
                <div
                    style={{ width }}
                    onSubmitCapture={(event) => event.preventDefault()}
                    onClickCapture={(event) => {
                        if ((event.target as Element).closest("a")) event.preventDefault();
                    }}
                >
                    <Page
                        key={variant + settings.design + settings.animation + settings.banner}
                        snapshot={sample}
                        lang="en"
                        select={() => {}}
                    />
                </div>
            </div>
            <p>Sample pictures and words. Change all of it after adding the section.</p>
        </div>
    );
}

const matches = (family: Data, word: string) => {
    const group = designGroup(family.type_key);
    return (
        matchingBanners(family.type_key, word).length > 0 ||
        [
            moduleSearchTerms(family),
            group?.label || "",
            ...(family.type_key === "icon_navigation"
                ? ["Fast Games", ...fastGames.map((game) => game.name)]
                : []),
            ...family.variants.map((variant: Data) => variant.label),
            ...(group?.designs || []).map((item: Data) => item.label + " " + (item.preview || "")),
            ...(group?.animations || []).map((item: Data) => item.label),
        ]
            .join(" ")
            .toLowerCase()
            .includes(word)
    );
};

/** Every section family, or every ready-made design, with one preview for both. */
export function ModulePicker({
    filter = "",
    onAdd,
    readOnly = false,
    view = "sections",
}: {
    filter?: string;
    onAdd?: (section: Data) => void;
    readOnly?: boolean;
    view?: "sections" | "designs";
}) {
    const [chosen, choose] = useState<{ family: Data; design?: string } | null>(null);
    const word = filter.trim().toLowerCase();
    useEffect(() => choose(null), [word, view]);
    if (chosen)
        return (
            <Preview
                {...chosen}
                back={() => choose(null)}
                add={readOnly ? undefined : onAdd}
            />
        );
    const groups =
        view === "sections"
            ? moduleChoiceGroups(modules.filter((family) => matches(family, word))).map(
                  (group) => ({
                      ...group,
                      tiles: group.modules.map((family) => {
                          const found = word ? matchingBanners(family.type_key, word) : [];
                          const design = found.length === 1 ? found[0] : undefined;
                          return {
                              family,
                              design: design?.design,
                              title: family.name!,
                              note: design
                                  ? design.code + " · " + design.name
                                  : (family as Data).variants.length + " layouts",
                          };
                      }),
                  }),
              )
            : designGroups
                  .map((group) => ({
                      key: group.type_key,
                      label: moduleDisplayName(group.type_key),
                      tiles: group.designs
                          .filter(
                              (design: Data) =>
                                  !word ||
                                  matchingBanners(group.type_key, word).some(
                                      (item) => item.design === design.key,
                                  ) ||
                                  [
                                      moduleSearchTerms(group.type_key),
                                      design.label,
                                      design.preview,
                                  ]
                                      .join(" ")
                                      .toLowerCase()
                                      .includes(word),
                          )
                          .map((design: Data) => {
                              const banner = bannerOption(group.type_key, design.key);
                              return {
                                  family: modules.find(
                                      (family) => family.type_key === group.type_key,
                                  )!,
                                  design: design.key as string,
                                  title: banner ? banner.code + " " + banner.name : design.label,
                                  note: banner?.description || design.preview || "Ready design",
                              };
                          }),
                  }))
                  .filter((group) => group.tiles.length);
    return (
        <>
            {groups.map((group) => (
                <section
                    className="module-family-group"
                    data-module-group={group.key}
                    key={group.key}
                    aria-label={group.label}
                >
                    <h3>{group.label}</h3>
                    <div className="module-library">
                        {group.tiles.map((tile: Omit<Parameters<typeof Tile>[0], "open">) => (
                            <Tile
                                key={tile.family.type_key + tile.design}
                                {...tile}
                                open={() => choose(tile)}
                            />
                        ))}
                    </div>
                </section>
            ))}
            {!groups.length && <p role="status">Nothing matches this search.</p>}
        </>
    );
}
