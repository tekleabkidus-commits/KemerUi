import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
    Bell,
    ChevronsUpDown,
    CircleHelp,
    Database,
    FileText,
    Gift,
    Lightbulb,
    Image,
    LayoutTemplate,
    LogOut,
    Plus,
    Search as SearchIcon,
    Settings2,
    Ticket,
    UserRound,
    Users,
} from "lucide-react";
import { accountSlot, addAccount, navigateAccount, savedAccounts } from "../account-context";
import { api, modules, type Data } from "../model";
import { matchingBanners } from "../module-picker";
import { moduleSearchTerms } from "../module-labels";
import { showDate } from "../zone";
import { Mark, signOut } from "./auth";
import { kinds, useStudio, itemPath } from "./context";
import { useQuery, useSettled } from "./hooks";
import {
    Button,
    Dialog,
    IconButton,
    Loading,
    Menu,
    MenuItem,
    Pill,
    Problem,
    type Icon,
} from "./ui";

export const places: { key: string; name: string; icon: Icon; about: string }[] = [
    { key: "pages", name: "Pages", icon: FileText, about: "Build, publish and share" },
    {
        key: "library",
        name: "Library",
        icon: LayoutTemplate,
        about: "Sections, templates, footers",
    },
    { key: "promo", name: "Promo codes", icon: Ticket, about: "Codes that change by themselves" },
    {
        key: "personal",
        name: "Personal codes",
        icon: Gift,
        about: "A code for one chosen player, from Excel",
    },
    {
        key: "features",
        name: "Features",
        icon: Lightbulb,
        about: "Another feature of your website explained at each visit",
    },
    { key: "images", name: "Images", icon: Image, about: "Pictures, icons and video" },
    { key: "data", name: "Data", icon: Database, about: "Tables, forms and messages" },
    { key: "settings", name: "Settings", icon: Settings2, about: "Look, links, websites, team" },
];

/** Direct ways into the deeper screens, for the search window. */
const shortcuts: [string, string, string][] = [
    ["library/sections", "Shared sections", "Library"],
    ["library/templates", "Templates", "Library"],
    ["library/footers", "Footers", "Library"],
    ["library/designs", "Designs and motion", "Library"],
    ["promo/results", "Results of each promo code", "Promo codes"],
    ["promo/designs", "Promo designs", "Promo codes"],
    ["promo/notices", "Announcement pop-ups: warnings, news, greetings", "Promo codes"],
    ["promo/holidays", "Holidays and holiday warnings", "Promo codes"],
    ["promo/embed", "Promo widget and pop-up codes", "Promo codes"],
    ["personal/designs", "Personal code designs", "Personal codes"],
    ["personal/player", "What one player sees", "Personal codes"],
    ["data/tables", "Tables", "Data"],
    ["data/forms", "Forms", "Data"],
    ["data/messages", "Messages", "Data"],
    ["settings/look", "Brand look: colors, fonts, logo", "Settings"],
    ["settings/links", "Links and buttons", "Settings"],
    ["settings/websites", "Allowed websites and embeds", "Settings"],
    ["settings/team", "Team and invitations", "Settings"],
    ["settings/history", "Published versions", "Settings"],
    ["settings/history/activity", "Activity", "Settings"],
    ["settings/trash", "Trash", "Settings"],
    ["settings/connections", "Connections and system", "Settings"],
    ["settings/brands", "Brands and workspace", "Settings"],
    ["settings/account", "My account", "Settings"],
];

function BrandMenu({ newBrand }: { newBrand: () => void }) {
    const { session, brand, go } = useStudio();
    if (!brand) return null;
    return (
        <Menu
            label="Switch brand"
            className="k-brand"
            trigger={
                <>
                    <b aria-hidden="true">{brand.name.slice(0, 1).toUpperCase()}</b>
                    <span>
                        <strong>{brand.name}</strong>
                        <small>{brand.role}</small>
                    </span>
                    <ChevronsUpDown size={15} />
                </>
            }
        >
            {session.brands.map((item: Data) => (
                <MenuItem
                    key={item.id}
                    note={item.role}
                    aria-current={item.id === brand.id || undefined}
                    onClick={() => go("pages", { brand: item })}
                >
                    {item.name}
                </MenuItem>
            ))}
            {session.workspaces.length > 0 && (
                <MenuItem icon={Plus} onClick={newBrand}>
                    New brand
                </MenuItem>
            )}
        </Menu>
    );
}

function AccountMenu({ help }: { help: () => void }) {
    const { session, go } = useStudio();
    const user = session.user;
    const others = savedAccounts().filter((item) => item.slot !== accountSlot());
    return (
        <Menu
            label="Account"
            className="k-account"
            trigger={
                <>
                    <b aria-hidden="true">{(user.name || user.email).slice(0, 1).toUpperCase()}</b>
                    <span>
                        <strong>{user.name || user.email}</strong>
                        <small>{user.email}</small>
                    </span>
                </>
            }
        >
            <MenuItem icon={UserRound} onClick={() => go("settings/account")}>
                My account
            </MenuItem>
            <MenuItem icon={CircleHelp} onClick={help}>
                Help and shortcuts
            </MenuItem>
            {others.map((item) => (
                <MenuItem
                    key={item.slot}
                    icon={Users}
                    note={item.email}
                    aria-label={"Switch to " + (item.email || item.name)}
                    onClick={() => navigateAccount(item.slot)}
                >
                    {item.name || item.email}
                </MenuItem>
            ))}
            <MenuItem icon={Plus} onClick={() => addAccount()}>
                Add another account
            </MenuItem>
            <MenuItem icon={LogOut} onClick={signOut}>
                Sign out
            </MenuItem>
        </Menu>
    );
}

function Attention({ data, close }: { data: Data | null; close: () => void }) {
    const { session, go, zone, brand, open } = useStudio();
    const wants = session.user.preferences?.notifications || {};
    const visit = (path: string) => {
        close();
        go(path);
    };
    const jobs: Data[] = data?.jobs.items || [];
    const drafts = useQuery(
        brand && wants.review !== false ? "brands/" + brand.id + "/pages?page=1&sort=recent" : null,
    );
    const waiting = (drafts.data?.items || []).filter(
        (item: Data) => String(item.version) !== String(item.published_version),
    );
    return (
        <Dialog title="Updates" size="side" close={close}>
            {!data && <Loading />}
            {data?.promo_ended > 0 && (
                <button className="k-row" onClick={() => visit("promo/schedule")}>
                    <span>
                        <strong>Promo codes that ended themselves</strong>
                        <small>Your website refused them for player after player.</small>
                    </span>
                    <Pill tone="bad">{data?.promo_ended}</Pill>
                </button>
            )}
            {wants.failure !== false && data?.failed_media.length > 0 && (
                <button className="k-row" onClick={() => visit("images")}>
                    <span>
                        <strong>Files that did not finish</strong>
                        <small>Open Images to try again.</small>
                    </span>
                    <Pill tone="bad">{data?.failed_media.length}</Pill>
                </button>
            )}
            {wants.inbox !== false && data?.inbox_new > 0 && (
                <button className="k-row" onClick={() => visit("data/messages")}>
                    <span>
                        <strong>New messages</strong>
                        <small>Sent with your forms.</small>
                    </span>
                    <Pill tone="live">{data?.inbox_new}</Pill>
                </button>
            )}
            {waiting.length > 0 && (
                <>
                    <h3>Pages with changes that are not live</h3>
                    {waiting.slice(0, 6).map((item: Data) => (
                        <button
                            className="k-row"
                            key={item.id}
                            onClick={() => {
                                close();
                                open(item);
                            }}
                        >
                            <span>
                                <strong>{item.name}</strong>
                                <small>{showDate(item.updated_at, zone)}</small>
                            </span>
                        </button>
                    ))}
                </>
            )}
            {wants.publication !== false && jobs.length > 0 && (
                <>
                    <h3>Publishing</h3>
                    {jobs.slice(0, 8).map((job) => (
                        <div className="k-row" key={job.id}>
                            <span>
                                <strong>{job.target?.name || "Whole brand"}</strong>
                                <small>{showDate(job.due || job.created_at, zone)}</small>
                            </span>
                            <Pill
                                tone={
                                    { published: "live", failed: "bad", conflicted: "bad" }[
                                        job.status as string
                                    ]
                                }
                            >
                                {job.status}
                            </Pill>
                        </div>
                    ))}
                    <Button onClick={() => visit("settings/history")}>See all history</Button>
                </>
            )}
            {data &&
                !jobs.length &&
                !waiting.length &&
                !data.failed_media.length &&
                !data.promo_ended && <p>Nothing needs your attention.</p>}
        </Dialog>
    );
}

function Finder({
    close,
    create,
    help,
}: {
    close: () => void;
    create: () => void;
    help: () => void;
}) {
    const { base, brand, go, can, open } = useStudio();
    const [term, setTerm] = useState("");
    const [found, setFound] = useState<Data[]>([]);
    const [error, setError] = useState("");
    const settled = useSettled(term.trim(), 200);
    useEffect(() => {
        let active = true;
        setFound([]);
        setError("");
        if (!brand || settled.length < 2) return;
        Promise.all(
            ["pages", "modules", "templates"].map((kind) =>
                api(base + kind + "?" + new URLSearchParams({ page: "1", search: settled })),
            ),
        ).then(
            (lists) => active && setFound(lists.flatMap((list) => list.items.slice(0, 8))),
            () => active && setError("Your content could not be searched. Places still work."),
        );
        return () => {
            active = false;
        };
    }, [settled, base, brand]);
    const word = term.trim().toLowerCase();
    const results = useMemo(() => {
        const screens = [
            ...(can.edit
                ? [{ key: "new", name: "New page", hint: "Create", icon: Plus, act: create }]
                : []),
            ...places.map((place) => ({
                key: place.key,
                name: place.name,
                hint: place.about,
                icon: place.icon,
                act: () => go(place.key),
            })),
            ...shortcuts
                .filter(
                    ([key]) =>
                        (key !== "data/messages" || can.inbox) &&
                        (key !== "settings/team" || can.manage) &&
                        (key !== "settings/history/activity" || can.audit),
                )
                .map(([key, name, hint]) => ({
                    key,
                    name,
                    hint,
                    icon: places.find((place) => key.startsWith(place.key))!.icon,
                    act: () => go(key),
                })),
            { key: "help", name: "Help and shortcuts", hint: "Learn", icon: CircleHelp, act: help },
        ].filter((item) => (item.name + " " + item.hint).toLowerCase().includes(word));
        const designs = word
            ? modules
                  .filter(
                      (family) =>
                          matchingBanners(family.type_key, word).length > 0 ||
                          moduleSearchTerms(family).toLowerCase().includes(word),
                  )
                  .slice(0, 6)
                  .map((family) => ({
                      key: "design-" + family.type_key,
                      name: family.name,
                      hint: "Section design",
                      icon: LayoutTemplate as Icon,
                      act: () => go("library/designs"),
                  }))
            : [];
        const content = found.map((item) => ({
            key: item.id,
            name: item.name,
            hint: kinds[item.kind].one,
            icon: FileText as Icon,
            act: () => open(item),
        }));
        return [...content, ...screens, ...designs];
    }, [word, found, can, go, open, create, help]);
    const [at, move] = useState(0);
    useEffect(() => move(0), [word, found]);
    const choose = (item: (typeof results)[number]) => {
        close();
        item.act();
    };
    return (
        <Dialog title="Search" close={close} size="wide">
            <input
                className="k-finder"
                type="search"
                autoFocus
                aria-label="Search pages, sections and settings"
                placeholder="Find a page, a section or a setting"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                onKeyDown={(event) => {
                    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
                    if (step && results.length) {
                        event.preventDefault();
                        move((at + step + results.length) % results.length);
                    }
                    if (event.key === "Enter" && results[at]) choose(results[at]);
                }}
            />
            <Problem>{error}</Problem>
            <div className="k-finder-list">
                {results.map((item, index) => (
                    <button
                        key={item.key}
                        className={index === at ? "active" : undefined}
                        onClick={() => choose(item)}
                    >
                        <item.icon size={16} />
                        <strong>{item.name}</strong>
                        <small>{item.hint}</small>
                    </button>
                ))}
                {!results.length && <p>Nothing matches “{term}”.</p>}
            </div>
        </Dialog>
    );
}

function Help({ close }: { close: () => void }) {
    return (
        <Dialog title="How the Studio works" close={close} size="wide">
            <ol className="k-steps">
                <li>
                    <strong>Create</strong>
                    <p>In Pages, press New page and choose a starting point.</p>
                </li>
                <li>
                    <strong>Edit</strong>
                    <p>
                        Click any text to change it. Click a section to change its images, design
                        and motion on the right. Your work saves by itself.
                    </p>
                </li>
                <li>
                    <strong>View</strong>
                    <p>Press the eye to see the finished page on a phone, tablet or desktop.</p>
                </li>
                <li>
                    <strong>Publish</strong>
                    <p>One press puts it live. New sections, forms and images go with it.</p>
                </li>
                <li>
                    <strong>Paste one line</strong>
                    <p>
                        Every page has its own script. Copy it from Share and paste it into the
                        website where the page should appear.
                    </p>
                </li>
            </ol>
            <h3>Shortcuts</h3>
            <dl className="k-keys">
                {[
                    ["Ctrl or ⌘ K", "Search everything"],
                    ["N", "New page"],
                    ["?", "This help"],
                    ["Ctrl or ⌘ S", "Save now"],
                    ["Ctrl or ⌘ Z", "Undo. Add Shift to redo."],
                    ["Esc", "Close"],
                ].map(([key, text]) => (
                    <div key={key}>
                        <dt>
                            <kbd>{key}</kbd>
                        </dt>
                        <dd>{text}</dd>
                    </div>
                ))}
            </dl>
        </Dialog>
    );
}

export function Shell({
    create,
    newBrand,
    bare = false,
    children,
}: {
    create: () => void;
    newBrand: () => void;
    /** The editor uses the whole window. */
    bare?: boolean;
    children: ReactNode;
}) {
    const { path, go, base, brand, can } = useStudio();
    const [window_, show] = useState<"" | "find" | "help" | "updates">("");
    const news = useQuery(brand ? base + "operations?page=1" : null, 60000);
    const current = path.split("/")[0];
    useEffect(() => {
        const keys = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;
            const command = event.ctrlKey || event.metaKey;
            if (command && event.key.toLowerCase() === "k") {
                event.preventDefault();
                show("find");
            }
            if (
                command ||
                event.altKey ||
                (event.target as HTMLElement).closest(
                    "input,select,textarea,[contenteditable],dialog[open]",
                )
            )
                return;
            const action =
                { "/": () => show("find"), "?": () => show("help") }[event.key] ||
                (event.key.toLowerCase() === "n" && can.edit && !bare ? create : null);
            if (!action) return;
            event.preventDefault();
            action();
        };
        window.addEventListener("keydown", keys);
        return () => window.removeEventListener("keydown", keys);
    }, [create, can.edit, bare]);
    const trouble =
        news.data?.promo_ended > 0 ||
        news.data?.failed_media.length > 0 ||
        news.data?.inbox_new > 0;
    return (
        <div className={"k-shell" + (bare ? " bare" : "")}>
            {!bare && (
                <nav className="k-side" aria-label="Studio">
                    <Mark />
                    <BrandMenu newBrand={newBrand} />
                    <button className="k-side-find" onClick={() => show("find")}>
                        <SearchIcon size={16} />
                        <span>Search</span>
                        <kbd>⌘K</kbd>
                    </button>
                    <div className="k-side-places">
                        {places.map((place) => (
                            <button
                                key={place.key}
                                aria-current={current === place.key ? "page" : undefined}
                                onClick={() => go(place.key)}
                            >
                                <place.icon size={18} />
                                <span>
                                    {place.name.replace(/ codes$/, "")}
                                    {/ codes$/.test(place.name) && <i> codes</i>}
                                </span>
                                {place.key === "data" && news.data?.inbox_new > 0 && (
                                    <em aria-label={news.data?.inbox_new + " new messages"}>
                                        {news.data?.inbox_new}
                                    </em>
                                )}
                            </button>
                        ))}
                    </div>
                    <div className="k-side-foot">
                        <AccountMenu help={() => show("help")} />
                        <IconButton
                            icon={Bell}
                            label="Updates"
                            className={trouble ? "dot" : undefined}
                            onClick={() => {
                                news.reload();
                                show("updates");
                            }}
                        />
                    </div>
                </nav>
            )}
            <main className="k-main">{children}</main>
            {window_ === "find" && (
                <Finder close={() => show("")} create={create} help={() => show("help")} />
            )}
            {window_ === "help" && <Help close={() => show("")} />}
            {window_ === "updates" && <Attention data={news.data} close={() => show("")} />}
        </div>
    );
}
