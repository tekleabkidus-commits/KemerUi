import {
    lazy,
    Suspense,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import {
    ArrowRight,
    Archive,
    Boxes,
    ChevronDown,
    ChevronRight,
    ClipboardList,
    Component,
    Database,
    Files,
    Globe,
    HelpCircle,
    History,
    Image,
    Inbox,
    Languages,
    Layers,
    LayoutDashboard,
    LayoutTemplate,
    Link,
    LogOut,
    Menu,
    Palette,
    PanelBottom,
    Plus,
    Search,
    Settings,
    Shield,
    Sparkles,
    Users,
    Workflow,
    X,
    type LucideIcon,
} from "lucide-react";
import { api, modules, type Data } from "./model";
import { moduleDisplayName, moduleSearchTerms } from "./module-labels";
import { bannerOption, type BannerOption } from "./banner-options";
import { DesignControls, matchingBanners, ModulePicker, previewModule, previewSettings } from "./module-picker";
import { designChoice, ModuleBackground, withModuleBackground } from "./studio-editor";
const Gallery = lazy(() =>
    import("./gallery").then((module) => ({ default: module.Gallery })),
);
import { designGroups, designGroup, sampleSnapshot } from "./starter-content";
import { fastGames } from "./bundled-icons";
import { Page } from "./render";
import { AccountSwitcher } from "./account-switcher";

/** Everyday work stays visible. Occasional administration sits in one closed group. */
export const studioSections = [
    {
        title: "Work",
        items: [
            ["overview", "Overview", LayoutDashboard],
            ["pages", "Pages", Files],
            ["media", "Media library", Image],
            ["submissions", "Inbox", Inbox],
            ["releases", "Publishing", History],
        ],
    },
    {
        title: "Build",
        items: [
            ["gallery", "Module library", Boxes],
            ["modules", "Shared modules", Component],
            ["templates", "Templates", LayoutTemplate],
            ["footers", "Standard footers", PanelBottom],
            ["form-definitions", "Forms", ClipboardList],
            ["datasets", "Datasets", Database],
            ["translations", "Translations", Languages],
        ],
    },
    {
        title: "Settings",
        folded: true,
        items: [
            ["settings", "Brand appearance", Palette],
            ["destinations", "Destinations", Link],
            ["embeds", "Embeds & domains", Globe],
            ["members", "Team & access", Users],
            ["brands", "Brands", Layers],
            ["workspace", "Workspace settings", Settings],
            ["operations", "Operations", Workflow],
            ["audit-events", "Activity log", Shield],
            ["archive", "Archive", Archive],
        ],
    },
] as {
    title: string;
    folded?: boolean;
    items: [string, string, LucideIcon][];
}[];

export const studioTitles: Record<string, string> = {
    ...Object.fromEntries(
        studioSections.flatMap((g) =>
            g.items.map(([key, name]) => [key, name]),
        ),
    ),
    designs: "Design & motion",
    help: "Help & shortcuts",
    coverage: "Help & shortcuts",
    account: "My account",
};
export const studioWorkflowKinds = [
    "translations",
    "embeds",
    "operations",
    "brands",
    "archive",
    "workspace",
    "help",
    "coverage",
    "account",
];

export function StudioWordmark() {
    return (
        <div className="studio-wordmark">
            <span className="studio-mark" aria-hidden="true">
                k<span>•</span>
            </span>
            <span>
                Kemer <strong>Studio</strong>
            </span>
        </div>
    );
}

export function StudioShell({
    brand,
    session,
    kind,
    go: navigate,
    create,
    newBrand,
    logout,
    children,
    dialogs,
    notifications,
    openResource,
    compact = false,
}: {
    brand?: Data;
    session: Data;
    kind: string;
    go: (kind: string, brand?: Data, query?: string) => void | boolean;
    create: (kind: string) => void;
    newBrand: () => void;
    logout: () => void;
    children: ReactNode;
    dialogs?: ReactNode;
    notifications?: ReactNode;
    openResource?: (record: Data) => void;
    compact?: boolean;
}) {
    const [menu, setMenu] = useState(false),
        [command, setCommand] = useState(false),
        [term, setTerm] = useState(""),
        [quick, setQuick] = useState(false),
        [matches, setMatches] = useState<Data[]>([]),
        [finding, setFinding] = useState(false),
        [searchError, setSearchError] = useState(""),
        [unfolded, unfold] = useState(false);
    // Design & motion is a tab of the module library.
    const place = kind === "designs" ? "gallery" : kind;
    const palette = useRef<HTMLDialogElement>(null);
    const commandButton = useRef<HTMLButtonElement>(null);
    const menuButton = useRef<HTMLButtonElement>(null);
    const navigation = useRef<HTMLElement>(null);
    function closeMenu() {
        setMenu(false);
        menuButton.current?.focus();
    }
    function go(target: string, targetBrand = brand, query?: string) {
        const changed = navigate(target, targetBrand, query);
        if (changed !== false) {
            if (menu) closeMenu();
            setQuick(false);
        }
        return changed;
    }
    useEffect(() => {
        if (!menu || !window.matchMedia("(max-width: 800px)").matches) return;
        navigation.current
            ?.querySelector<HTMLElement>("[aria-current=page],button")
            ?.focus();
        function drawerKeys(event: KeyboardEvent) {
            if (!window.matchMedia("(max-width: 800px)").matches) return;
            if ((event.target as HTMLElement).closest("dialog[open]")) return;
            if (event.key === "Escape") {
                event.preventDefault();
                closeMenu();
            }
            if (event.key === "Tab") {
                const items = Array.from(
                    navigation.current?.querySelectorAll<HTMLElement>(
                        "button:not(:disabled),select:not(:disabled),a[href]",
                    ) || [],
                ).filter((item) => item.getClientRects().length > 0);
                const first = items[0],
                    last = items.at(-1);
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        }
        window.addEventListener("keydown", drawerKeys);
        return () => window.removeEventListener("keydown", drawerKeys);
    }, [menu]);
    const isAdmin = ["Owner", "Administrator"].includes(brand?.role);
    const editable = isAdmin || brand?.role === "Editor" || brand?.also_editor;
    const available = (key: string) =>
        !(
            (key === "members" && !isAdmin) ||
            (key === "audit-events" && brand?.role === "Viewer") ||
            (key === "submissions" && !brand?.inbox)
        );
    const commands = useMemo(
        () => [
            ...studioSections.flatMap((group) =>
                group.items
                    .filter(([key]) => available(key))
                    .map(([key, name, Icon]) => ({
                        key,
                        name,
                        Icon,
                        hint: group.title,
                        action: () => go(key),
                    })),
            ),
            {
                key: "designs",
                name: "Design & motion",
                Icon: Sparkles,
                hint: "Build",
                action: () => go("designs"),
            },
            {
                key: "help",
                name: "Help & shortcuts",
                Icon: HelpCircle,
                hint: "Learn the workspace",
                action: () => go("help"),
            },
            {
                key: "account",
                name: "My account",
                Icon: Users,
                hint: "Profile, security and preferences",
                action: () => go("account"),
            },
            ...(editable
                ? [
                      {
                          key: "new-page",
                          name: "Create a page",
                          Icon: Plus,
                          hint: "New draft",
                          action: () => create("pages"),
                      },
                  ]
                : []),
        ],
        [brand, session, go, create],
    );
    const results = [
        ...commands.filter((v) =>
            (v.name + " " + v.hint).toLowerCase().includes(term.toLowerCase()),
        ),
        ...(term.trim()
            ? modules
                  .filter((m) =>
                      matchingBanners(m.type_key, term).length > 0 ||
                      moduleSearchTerms(m)
                          .toLowerCase()
                          .includes(term.toLowerCase()),
                  )
                  .map((m) => ({
                      key: "family-" + m.type_key,
                      name: m.name,
                      Icon: Boxes,
                      hint: "Module family · " + m.variants.length + " layouts",
                      action: () => go("gallery", brand,
                          matchingBanners(m.type_key, term).length ? term.trim() : m.name),
                  }))
            : []),
        ...matches.map((record) => ({
            key: record.kind + "-" + record.id,
            name: record.name,
            Icon: Files,
            hint:
                (studioTitles[record.kind] || record.kind) +
                " · Draft v" +
                record.version,
            action: () =>
                openResource
                    ? openResource(record)
                    : go(record.kind, brand, record.name),
        })),
    ];
    useEffect(() => {
        let active = true;
        setMatches([]);
        setSearchError("");
        setFinding(false);
        if (!command || !brand || term.trim().length < 2) return;
        setFinding(true);
        const timer = setTimeout(() => {
            Promise.all(
                ["pages", "modules", "templates"].map((type) =>
                    api(
                        "brands/" +
                            brand.id +
                            "/" +
                            type +
                            "?page=1&search=" +
                            encodeURIComponent(term.trim().slice(0, 200)),
                    ).then((result) => (result.items || []).slice(0, 10)),
                ),
            )
                .then(
                    (results) => {
                        if (active) setMatches(results.flat());
                    },
                    (error) => {
                        if (active)
                            setSearchError(
                                "Content search could not load. Screen shortcuts are still available.",
                            );
                    },
                )
                .finally(() => {
                    if (active) setFinding(false);
                });
        }, 200);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [command, term, brand?.id]);
    function closePalette() {
        setCommand(false);
        setTerm("");
        palette.current?.close();
        commandButton.current?.focus();
    }
    useEffect(() => {
        if (command && !palette.current?.open) {
            palette.current?.showModal();
            palette.current?.querySelector<HTMLInputElement>("input")?.focus();
        }
    }, [command]);
    useEffect(() => {
        function keys(event: KeyboardEvent) {
            if (event.defaultPrevented) return;
            const target = event.target as HTMLElement;
            if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === "k"
            ) {
                event.preventDefault();
                setMenu(false);
                setCommand(true);
                return;
            }
            if (
                target.closest(
                    "input,select,textarea,[contenteditable=true],dialog[open]",
                )
            )
                return;
            if (event.key === "/") {
                event.preventDefault();
                setMenu(false);
                setCommand(true);
            }
            if (event.key === "?") {
                event.preventDefault();
                go("help");
            }
            if (
                event.key.toLowerCase() === "n" &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey &&
                editable
            ) {
                event.preventDefault();
                create("pages");
            }
            if (event.key === "Escape") {
                setMenu(false);
                setQuick(false);
            }
        }
        window.addEventListener("keydown", keys);
        return () => window.removeEventListener("keydown", keys);
    }, [go, create, editable]);
    // The Settings group sits last, so opening it must bring its items into view.
    useEffect(() => {
        const group = navigation.current?.querySelector(
            "#studio-nav-settings:not([hidden])",
        );
        const target =
            group?.querySelector("[aria-current=page]") ||
            (unfolded ? group?.lastElementChild : null);
        target?.scrollIntoView({ block: "nearest" });
    }, [unfolded, place]);
    useEffect(() => {
        if (menu) menuButton.current?.focus();
        setMenu(false);
        setQuick(false);
    }, [kind, brand?.id]);
    return (
        <div
            className={
                "studio studio-shell " +
                (compact ? "studio-editor-shell " : "") +
                (menu ? "studio-menu-open" : "")
            }
        >
            {menu && (
                <button
                    className="studio-nav-scrim"
                    aria-label="Close navigation"
                    tabIndex={-1}
                    onClick={closeMenu}
                />
            )}
            <nav
                ref={navigation}
                id="studio-navigation"
                className="studio-sidebar"
                aria-label="Studio sections"
            >
                <div className="studio-sidebar-head">
                    <StudioWordmark />
                    <button
                        className="studio-mobile-menu studio-icon-button"
                        aria-label="Close navigation"
                        onClick={closeMenu}
                    >
                        <X />
                    </button>
                </div>
                {brand && (
                    <label className="studio-workspace-picker">
                        <span
                            className="studio-brand-avatar"
                            aria-hidden="true"
                        >
                            {brand.name.slice(0, 1)}
                        </span>
                        <span>
                            <span className="visually-hidden">Brand</span>
                            <select
                                aria-label="Brand"
                                value={brand.id}
                                onChange={(event) =>
                                    go(
                                        "overview",
                                        session.brands.find(
                                            (b: Data) =>
                                                b.id === event.target.value,
                                        ),
                                    )
                                }
                            >
                                {session.brands.map((b: Data) => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                            <small>{brand.role} workspace</small>
                        </span>
                    </label>
                )}
                <div className="studio-nav-scroll">
                    {brand &&
                        studioSections.map((group) => {
                            const items = group.items.filter(([key]) =>
                                available(key),
                            );
                            const id =
                                "studio-nav-" + group.title.toLowerCase();
                            const open =
                                !group.folded ||
                                unfolded ||
                                items.some(([key]) => key === place);
                            return (
                                <div
                                    className="studio-nav-group"
                                    key={group.title}
                                >
                                    {group.folded ? (
                                        <button
                                            className="studio-nav-heading"
                                            aria-expanded={open}
                                            aria-controls={id}
                                            onClick={() => unfold(!unfolded)}
                                        >
                                            {group.title}
                                            <ChevronDown />
                                        </button>
                                    ) : (
                                        <span className="studio-nav-heading">
                                            {group.title}
                                        </span>
                                    )}
                                    <div id={id} hidden={!open}>
                                        {items.map(([key, name, Icon]) => (
                                            <button
                                                key={key}
                                                className={
                                                    "studio-nav-link " +
                                                    (place === key
                                                        ? "active"
                                                        : "")
                                                }
                                                aria-current={
                                                    place === key
                                                        ? "page"
                                                        : undefined
                                                }
                                                onClick={() => go(key)}
                                            >
                                                <Icon />
                                                <span>{name}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    {!brand && !!session.workspaces.length && (
                        <button onClick={newBrand}>
                            <Plus /> Create your first brand
                        </button>
                    )}
                </div>
                <div className="studio-sidebar-bottom">
                    <button
                        className="studio-nav-link"
                        onClick={() => go("help")}
                    >
                        <HelpCircle />
                        Help & shortcuts
                    </button>
                    <div className="studio-profile">
                        <button onClick={() => go("account")}>
                            <span
                                className="studio-account-avatar"
                                aria-hidden="true"
                            >
                                {(
                                    session.user.name ||
                                    session.user.email ||
                                    "S"
                                )
                                    .slice(0, 1)
                                    .toUpperCase()}
                            </span>
                            <span>
                                <strong>
                                    {session.user.name || "My account"}
                                </strong>
                                <small>{session.user.email}</small>
                            </span>
                        </button>
                        <button
                            className="studio-icon-button"
                            onClick={logout}
                            aria-label="Sign out"
                        >
                            <LogOut />
                        </button>
                    </div>
                    <AccountSwitcher current={session.user} logout={logout} />
                </div>
            </nav>
            <main className="studio-main">
                <header className="studio-global-bar">
                    <button
                        className="studio-mobile-menu studio-icon-button"
                        ref={menuButton}
                        aria-label="Open navigation"
                        aria-expanded={menu}
                        aria-controls="studio-navigation"
                        onClick={() => (menu ? closeMenu() : setMenu(true))}
                    >
                        <Menu />
                    </button>
                    <div className="studio-breadcrumb">
                        <span>{brand?.name || "Workspace"}</span>
                        <ChevronRight />
                        <strong>
                            {studioTitles[kind] || kind}
                        </strong>
                    </div>
                    <button
                        className="studio-global-search"
                        ref={commandButton}
                        onClick={() => setCommand(true)}
                        aria-label="Search pages, modules and settings"
                    >
                        <Search />
                        <span>Search anything</span>
                        <kbd>⌘ K</kbd>
                    </button>
                    <div className="studio-global-actions">
                        {notifications}
                        {editable && (
                            <div className="studio-quick-wrap">
                                <button
                                    className="primary"
                                    aria-expanded={quick}
                                    onClick={() => setQuick(!quick)}
                                >
                                    <Plus />
                                    Create
                                </button>
                                {quick && (
                                    <div
                                        className="studio-quick-menu"
                                        role="menu"
                                    >
                                        {[
                                            ["pages", "Page"],
                                            ["modules", "Shared module"],
                                            ["templates", "Template"],
                                            ["footers", "Footer"],
                                            ["form-definitions", "Form"],
                                            ["datasets", "Dataset"],
                                        ].map(([key, name]) => (
                                            <button
                                                key={key}
                                                role="menuitem"
                                                onClick={() => {
                                                    setQuick(false);
                                                    create(key);
                                                }}
                                            >
                                                <Plus />
                                                {name}
                                            </button>
                                        ))}
                                        <button
                                            role="menuitem"
                                            onClick={() => go("media")}
                                        >
                                            <Image />
                                            Upload media
                                        </button>
                                        {!!session.workspaces.length && (
                                            <button
                                                role="menuitem"
                                                onClick={newBrand}
                                            >
                                                <Boxes />
                                                New brand
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </header>
                <div className={"studio-main-content studio-route-" + kind}>
                    {children}
                </div>
            </main>
            {dialogs}
            <dialog
                className="studio-command-dialog"
                ref={palette}
                aria-label="Search Studio"
                onCancel={(event) => {
                    event.preventDefault();
                    closePalette();
                }}
            >
                <div className="studio-command-input">
                    <Search />
                    <input
                        type="search"
                        value={term}
                        aria-label="Search screens and actions"
                        maxLength={200}
                        placeholder="Where would you like to go?"
                        onChange={(event) => setTerm(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && results[0]) {
                                event.preventDefault();
                                const action = results[0].action;
                                closePalette();
                                action();
                            }
                        }}
                    />
                    <button
                        className="studio-icon-button"
                        aria-label="Close search"
                        onClick={closePalette}
                    >
                        <X />
                    </button>
                </div>
                <div className="studio-command-results">
                    {results.map(({ key, name, Icon, hint, action }) => (
                        <button
                            key={key}
                            onClick={() => {
                                closePalette();
                                action();
                            }}
                        >
                            <Icon />
                            <span>
                                <strong>{name}</strong>
                                <small>{hint}</small>
                            </span>
                            <ArrowRight />
                        </button>
                    ))}
                    {finding && (
                        <p role="status">Searching this brand’s content…</p>
                    )}
                    {searchError && <p role="status">{searchError}</p>}
                    {!results.length && !finding && (
                        <p>
                            No screens match “{term}”. Try pages, media, forms
                            or publishing.
                        </p>
                    )}
                </div>
                <footer>
                    Search screens and shortcuts <kbd>Enter</kbd> open first
                    result <kbd>Esc</kbd> close
                </footer>
            </dialog>
        </div>
    );
}

/** The module library and the design collections are tabs of one screen. */
function LibraryTabs({ active, set, go }: Data) {
    return (
        <div className="studio-section-tabs">
            {[
                ["visual", "Visual library"],
                ["detail", "Detailed preview"],
                ["designs", "Design & motion"],
            ].map(([key, name]) => (
                <button
                    key={key}
                    className={active === key ? "active" : ""}
                    aria-pressed={active === key}
                    onClick={() =>
                        key === "designs"
                            ? go?.("designs")
                            : set
                              ? set(key)
                              : go?.("gallery")
                    }
                >
                    {name}
                </button>
            ))}
        </div>
    );
}

export function StudioModuleLibrary({
    go,
    edit,
    onAdd,
    lang = "en",
    filter = "",
}: Data) {
    const [query, setQuery] = useState(filter),
        [tab, setTab] = useState("visual");
    useEffect(() => {
        setQuery(filter);
        setTab("visual");
    }, [filter]);
    return (
        <section className="studio-library-page">
            <div className="studio-page-heading">
                <div>
                    <h1>Module library</h1>
                    <p>
                        Explore {modules.length} module families with populated
                        examples. Choose a layout, then make it yours.
                    </p>
                </div>
                <span className="studio-count-pill">
                    {modules.reduce((sum, m) => sum + m.variants.length, 0)}{" "}
                    layouts
                </span>
            </div>
            <LibraryTabs active={tab} set={setTab} go={go} />
            {tab === "visual" ? (
                <>
                    <label className="studio-filter-input">
                        <Search />
                        <span className="visually-hidden">Find a module</span>
                        <input
                            type="search"
                            placeholder="Find a module, code, layout or animation…"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                        />
                    </label>
                    {edit && (
                        <p className="studio-help-copy">
                            Add a module here to create reusable shared content.
                            Inside a page, use Add modules to insert it
                            directly.
                        </p>
                    )}
                    <ModulePicker
                        filter={query}
                        lang={lang}
                        onAdd={onAdd}
                        readOnly={!edit}
                    />
                </>
            ) : (
                <Suspense
                    fallback={<p role="status">Loading detailed previews…</p>}
                >
                    <Gallery />
                </Suspense>
            )}
        </section>
    );
}

function BannerTile({ type, option, lang, open }: {
    type: string;
    option: BannerOption;
    lang: string;
    open: () => void;
}) {
    const sample = useMemo(() => {
        const settings = previewSettings(type, option.variant, option.design);
        return sampleSnapshot(previewModule(type, settings), Date.now());
    }, [type, option]);
    return (
        <div className="studio-design-tile" data-banner-code={option.code}>
            <div className="studio-design-art" aria-hidden="true" inert>
                <div className="studio-banner-art">
                    <Page snapshot={sample} lang={lang} select={() => {}} />
                </div>
                <span>{option.code}</span>
            </div>
            <strong>{option.name}</strong>
            <small>{option.description}</small>
            <button className="studio-design-open" type="button" onClick={open}
                aria-label={"Explore " + option.code + " " + option.name + " · " + option.description}>
                Explore <ArrowRight />
            </button>
        </div>
    );
}

export function StudioDesignLibrary({ go, edit, onAdd, lang = "en" }: Data) {
    const [selected, choose] = useState<Data | null>(null),
        [targetType, target] = useState(""),
        [settings, change] = useState(() => previewSettings("", "")),
        [query, filter] = useState(""),
        [background, setBackground] = useState<string>(),
        [width, resize] = useState(390),
        [language, translate] = useState(lang);
    const dialog = useRef<HTMLDialogElement>(null);
    const targetGroup =
        selected && designGroup(targetType || selected.group.type_key);
    const draft = useMemo(
        () =>
            selected && targetGroup
                ? previewModule(targetGroup.type_key, settings)
                : null,
        [selected, settings, targetGroup],
    );
    const sample = useMemo(
        () => draft
            ? sampleSnapshot(withModuleBackground(draft, background), Date.now())
            : null,
        [draft, background],
    );
    useEffect(() => {
        if (selected && !dialog.current?.open) dialog.current?.showModal();
    }, [selected]);
    function close() {
        dialog.current?.close();
        choose(null);
    }
    function open(group: Data, design: Data) {
        change(previewSettings(group.type_key, group.variant, design.key));
        setBackground(undefined);
        target(group.type_key);
        choose({ group, design });
    }
    const term = query.trim().toLowerCase();
    const visible = designGroups.map((group) => {
        const matches = matchingBanners(group.type_key, term);
        const designs = group.designs.filter((design: Data) =>
            !term || matches.some((b) => b.design === design.key) ||
            [moduleSearchTerms(group.type_key), design.label, design.preview].join(" ").toLowerCase().includes(term),
        );
        return { group, designs };
    }).filter(({ designs }) => designs.length);
    return (
        <section>
            <div className="studio-page-heading">
                <div>
                    <h1>Design & motion</h1>
                    <p>
                        Find a banner by code, from P1–P5, C1–C5, S1–S5 or F1–F5.
                        Each starts with its matching animation. You can change it or turn it off.
                    </p>
                </div>
                <span className="studio-count-pill">
                    {designGroups.reduce(
                        (sum, group) => sum + group.designs.length,
                        0,
                    )}{" "}
                    designs
                </span>
            </div>
            <LibraryTabs active="designs" go={go} />
            <label className="studio-filter-input">
                <Search />
                <span className="visually-hidden">Find a design</span>
                <input type="search" placeholder="Search by code, design or motion"
                    value={query} onChange={(e) => filter(e.target.value)} />
            </label>
            {!visible.length && <p role="status">No matching designs</p>}
            {visible.map(({ group, designs }) => (
                <section className="studio-design-group" key={group.type_key}>
                    <div className="studio-section-heading">
                        <h2>{moduleDisplayName(group.type_key)}</h2>
                        <small>
                            {group.designs.length} designs ·{" "}
                            {group.animations.length} animations
                        </small>
                    </div>
                    <div className="studio-design-grid">
                        {designs.map((design: Data) => {
                            const banner = bannerOption(group.type_key, design.key);
                            if (banner) return <BannerTile key={design.key} option={banner}
                                type={group.type_key} lang={lang} open={() => open(group, design)} />;
                            const index = group.designs.indexOf(design);
                            return (
                            <button
                                className="studio-design-tile"
                                key={design.key}
                                onClick={() => open(group, design)}
                            >
                                <div
                                    className="studio-design-art"
                                    data-family={group.type_key}
                                >
                                    {group.type_key === "icon_navigation" ? (
                                        <div className="studio-game-art">
                                            {fastGames.slice(index * 4, index * 4 + 4).map((game) => (
                                                <img
                                                    key={game.key}
                                                    src={game.still || game.src}
                                                    alt=""
                                                    loading="lazy"
                                                />
                                            ))}
                                        </div>
                                    ) : (
                                        <img
                                            src={group.type_key === "promotion_collection"
                                                ? "/design-presets/expanded-promotions.webp"
                                                : "/design-presets/stadium.webp"}
                                            alt=""
                                            loading="lazy"
                                        />
                                    )}
                                    <span>{design.label.split(".")[0]}</span>
                                </div>
                                <strong>{design.label}</strong>
                                <small>
                                    {design.preview ||
                                        "Preview design and animation"}
                                </small>
                                <span className="studio-design-open">
                                    Explore <ArrowRight />
                                </span>
                            </button>
                            );
                        })}
                    </div>
                </section>
            ))}
            <dialog
                className="studio-design-preview-dialog"
                ref={dialog}
                aria-labelledby="studio-design-preview-title"
                onCancel={(event) => {
                    event.preventDefault();
                    close();
                }}
            >
                {selected && targetGroup && draft && sample && (
                    <>
                        <header>
                            <div>
                                <small>{moduleDisplayName(targetGroup.type_key)}</small>
                                <h2 id="studio-design-preview-title">
                                    {designChoice(targetGroup.type_key, selected.design)}
                                </h2>
                            </div>
                            <button onClick={close}>Close</button>
                        </header>
                        <div className="studio-preview-controls">
                            {selected.group.compatible_modules?.length > 0 && (
                                <label>
                                    Module type
                                    <select
                                        value={targetType}
                                        onChange={(event) => {
                                            const group = designGroup(event.target.value)!;
                                            target(group.type_key);
                                            change(previewSettings(group.type_key, group.variant,
                                                selected.design.key, settings.animation));
                                        }}
                                    >
                                        {[
                                            selected.group,
                                            ...selected.group
                                                .compatible_modules,
                                        ].map((g: Data) => (
                                            <option
                                                key={g.type_key}
                                                value={g.type_key}
                                            >
                                                {modules.find(
                                                    (m) =>
                                                        m.type_key ===
                                                        g.type_key,
                                                )?.name || g.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            <DesignControls group={targetGroup} value={settings} set={change} fixedDesign />
                            <label>
                                Preview width
                                <select
                                    value={width}
                                    onChange={(event) =>
                                        resize(+event.target.value)
                                    }
                                >
                                    {[320, 390, 768, 1120].map((w) => (
                                        <option key={w} value={w}>
                                            {w}px
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Language
                                <select
                                    value={language}
                                    onChange={(event) =>
                                        translate(event.target.value)
                                    }
                                >
                                    <option value="en">English</option>
                                    <option value="am">አማርኛ</option>
                                </select>
                            </label>
                            <ModuleBackground color={background} set={setBackground} />
                        </div>
                        <div
                            className="studio-live-preview"
                            onSubmitCapture={(event) => event.preventDefault()}
                            onClickCapture={(event) => {
                                if ((event.target as Element).closest("a"))
                                    event.preventDefault();
                            }}
                        >
                            <div style={{ width }}>
                                <Page
                                    key={targetType + settings.design + settings.animation + settings.banner}
                                    snapshot={sample}
                                    lang={language}
                                    select={() => {}}
                                />
                            </div>
                        </div>
                        <footer>
                            <p>
                                Sample content. Your saved pages and visitor
                                designs are unchanged by this preview.
                            </p>
                            {edit && (
                                <button
                                    className="primary"
                                    onClick={() => {
                                        close();
                                        onAdd(withModuleBackground(draft, background));
                                    }}
                                >
                                    <Plus />
                                    Create shared module
                                </button>
                            )}
                        </footer>
                    </>
                )}
            </dialog>
        </section>
    );
}
