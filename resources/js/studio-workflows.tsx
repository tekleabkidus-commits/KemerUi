import { accountUrl } from "./account-context";
import { useEffect, useState, type FormEvent } from "react";
import {
    ArrowRight,
    Bell,
    Clock,
    FileText,
    Globe2,
    Layers,
    Link2,
    LockKeyhole,
    Plus,
    RefreshCw,
    Settings2,
    ShieldCheck,
    Trash2,
    Users,
} from "lucide-react";
import { api, label, modules, type Data } from "./model";
import { Choices } from "./choices";
import { NewBrand } from "./new-brand";
import { BrandArchive, ArchivedBrands } from "./brand-lifecycle";
import {
    csvCell,
    localizedFields,
    management,
    setLocalizedField,
    studioDate,
    useDirtyGuard,
    useStudioMutation,
    useStudioQuery,
    useStudioSearch,
} from "./studio-data";
import {
    CopyValue,
    Drawer,
    Empty,
    Jump,
    Loading,
    Notice,
    Panel,
    WorkflowHeading,
    WorkflowPager,
    WorkflowTabs,
} from "./studio-workflow-ui";
import "./studio-workflows.css";

export const workflowKinds = [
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
const canEdit = (brand?: Data) =>
    !!brand &&
    (["Owner", "Administrator", "Editor"].includes(brand.role) ||
        brand.also_editor);
const canManage = (brand?: Data) =>
    !!brand && ["Owner", "Administrator"].includes(brand.role);
const canIntegrate = (brand: Data) =>
    brand.role === "Owner" ||
    (brand.role === "Administrator" && brand.integration_access);
const canPublish = (brand: Data) =>
    ["Owner", "Administrator", "Publisher"].includes(brand.role);
const kindNames: Data = {
    pages: "Pages",
    modules: "Shared modules",
    footers: "Standard footers",
    templates: "Templates",
    settings: "Brand appearance",
    destinations: "Destinations",
    "form-definitions": "Forms",
    datasets: "Datasets",
    media: "Media",
};

function TranslationFields({ item: initial, base, brand, close, open }: Data) {
    const [item, setItem] = useState<Data>(initial),
        [dirty, setDirty] = useState(false),
        [query, setQuery] = useState("");
    const mutation = useStudioMutation();
    useDirtyGuard(dirty);
    const fields = localizedFields(item.document).filter(
        (field) =>
            !query ||
            field.path.join(".").toLowerCase().includes(query.toLowerCase()) ||
            Object.values(field.value).some((value) =>
                String(value).toLowerCase().includes(query.toLowerCase()),
            ),
    );
    const editable = ["settings", "destinations"].includes(item.kind)
        ? canManage(brand)
        : canEdit(brand);
    async function save(event: FormEvent) {
        event.preventDefault();
        await mutation.run(async () => {
            const saved = await api(
                base + item.kind + "/" + item.id + "/draft",
                "PUT",
                { name: item.name, slug: item.slug, document: item.document },
                item.etag,
            );
            setItem(saved);
            setDirty(false);
        }, "Translations saved to the draft. Review and publish when ready.");
    }
    return (
        <Drawer
            title={item.name}
            subtitle="English and Amharic, side by side"
            close={() => {
                if (
                    !dirty ||
                    window.confirm("Discard unsaved translation changes?")
                )
                    close();
            }}
        >
            <Notice {...mutation} />
            <form onSubmit={save}>
                <div className="sw-actions">
                    <span className="tag">
                        Draft v{item.version}
                        {dirty ? " · Unsaved" : ""}
                    </span>
                    <button
                        type="button"
                        disabled={dirty}
                        onClick={() => open(item)}
                    >
                        Open visual editor
                        <ArrowRight size={14} />
                    </button>
                </div>
                <label>
                    Find a field
                    <input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Headline, label or text…"
                    />
                </label>
                <div className="sw-translation-labels">
                    <span>English</span>
                    <span>አማርኛ</span>
                </div>
                {fields.length ? (
                    fields.map((field) => (
                        <fieldset
                            className="sw-translation-field"
                            key={field.path.join(".")}
                        >
                            <legend>{field.path.join(" / ")}</legend>
                            <div className="sw-grid two">
                                {["en", "am"].map((locale) => (
                                    <label key={locale}>
                                        {locale === "en" ? "English" : "አማርኛ"}
                                        <textarea
                                            lang={locale}
                                            disabled={!editable}
                                            rows={3}
                                            value={field.value[locale] || ""}
                                            placeholder={
                                                locale === "en"
                                                    ? "English content"
                                                    : "የአማርኛ ይዘት"
                                            }
                                            onChange={(event) => {
                                                setItem({
                                                    ...item,
                                                    document: setLocalizedField(
                                                        item.document,
                                                        field.path,
                                                        locale,
                                                        event.target.value,
                                                    ),
                                                });
                                                setDirty(true);
                                            }}
                                        />
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    ))
                ) : (
                    <Empty
                        title="No matching text fields"
                        text="Try another search or open this resource in the visual editor."
                    />
                )}
                <div className="sw-form-actions">
                    <button
                        type="button"
                        onClick={() => {
                            if (
                                !dirty ||
                                window.confirm(
                                    "Discard unsaved translation changes?",
                                )
                            )
                                close();
                        }}
                    >
                        Close
                    </button>
                    {editable && (
                        <button
                            className="primary"
                            disabled={mutation.busy || !dirty}
                        >
                            Save translations
                        </button>
                    )}
                </div>
            </form>
        </Drawer>
    );
}

function Translations(props: Data) {
    const { base, brand, open } = props;
    const [kind, setKind] = useState("pages"),
        [selected, select] = useState<Data | null>(null),
        [message, say] = useState("");
    const review = useStudioQuery(base + "overview?limit=30");
    async function inspect(row: Data) {
        try {
            select(await api(base + row.kind + "/" + row.id + "/draft"));
            say("");
        } catch (error) {
            say((error as Error).message);
        }
    }
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="CONTENT / LANGUAGES"
                title="Every word, in the right language."
                text="Review translation gaps and edit English and Amharic together."
            />
            <Notice error={message} />
            <Loading {...review} />
            {review.data && (
                <div className="sw-stats">
                    <Panel title="Brand languages">
                        <strong>
                            {review.data.locales.join(" · ").toUpperCase()}
                        </strong>
                        <p>
                            Default:{" "}
                            {review.data.default_locale === "am"
                                ? "አማርኛ"
                                : "English"}
                        </p>
                    </Panel>
                    <Panel title="Review this window">
                        <strong>
                            {
                                review.data.items.filter(
                                    (item: Data) =>
                                        item.issues.length ||
                                        item.warnings.length,
                                ).length
                            }
                        </strong>
                        <p>
                            Resources need a translation or dependency review.
                        </p>
                    </Panel>
                </div>
            )}
            <WorkflowTabs
                items={
                    Object.entries(kindNames)
                        .filter(([key]) => key !== "media")
                        .map(([key, name]) => [key, String(name)]) as [
                        string,
                        string,
                    ][]
                }
                active={kind}
                set={setKind}
            />
            {["settings", "destinations"].includes(kind) ? (
                <Panel title={kindNames[kind]}>
                    <p>
                        Edit the brand’s localized labels and shared settings.
                    </p>
                    <button
                        onClick={async () => {
                            try {
                                select(
                                    await api(
                                        base +
                                            (kind === "settings"
                                                ? "settings/draft"
                                                : "destinations"),
                                    ),
                                );
                            } catch (error) {
                                say((error as Error).message);
                            }
                        }}
                    >
                        Review translations
                    </button>
                </Panel>
            ) : (
                <Choices
                    key={kind}
                    path={base + kind}
                    title={kindNames[kind].toLowerCase()}
                >
                    {(items: Data[]) =>
                        items.length ? (
                            <div className="sw-resource-list">
                                {items.map((item) => {
                                    const fields = localizedFields(
                                            item.document,
                                        ),
                                        languages: string[] = item.document
                                            .locales ||
                                            review.data?.locales || [
                                                "en",
                                                "am",
                                            ],
                                        missing = fields.filter((field) =>
                                            languages.some(
                                                (locale) =>
                                                    !String(
                                                        field.value[locale] ||
                                                            "",
                                                    ).trim(),
                                            ),
                                        ).length;
                                    return (
                                        <article
                                            key={item.id}
                                            className="sw-resource-row"
                                        >
                                            <span className="sw-resource-symbol">
                                                <Globe2 />
                                            </span>
                                            <div>
                                                <h3>{item.name}</h3>
                                                <p>
                                                    {fields.length} text fields
                                                    ·{" "}
                                                    {missing
                                                        ? missing +
                                                          " need review"
                                                        : "No empty enabled-language fields"}
                                                </p>
                                            </div>
                                            <span className="tag">
                                                {item.archived
                                                    ? "Archived"
                                                    : "Draft v" + item.version}
                                            </span>
                                            <button
                                                onClick={() => inspect(item)}
                                            >
                                                Edit translations
                                                <ArrowRight size={14} />
                                            </button>
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <Empty
                                title="No resources in this view"
                                text="Create content first, then return to review its languages."
                            />
                        )
                    }
                </Choices>
            )}
            {selected && (
                <TranslationFields
                    {...props}
                    item={selected}
                    close={() => select(null)}
                    open={open}
                />
            )}
        </div>
    );
}

function Archive(props: Data) {
    const { base, brand, go, open } = props;
    const [kind, setKind] = useState("all"),
        [page, setPage] = useState(1),
        [query, setQuery] = useState(""),
        [generation, refresh] = useState(0),
        [selected, select] = useState<Data | null>(null);
    const search = useStudioSearch(query),
        result = useStudioQuery(
            base +
                "archive?" +
                new URLSearchParams({ kind, page: String(page), search }),
            generation,
        ),
        mutation = useStudioMutation();
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="WORKSPACE / PRIVATE CONTENT"
                title="A place for things you may need again."
                text="Review archived resources and restore their editable state without changing the live release."
            />
            <div className="sw-toolbar">
                <label>
                    Resource type
                    <select
                        value={kind}
                        onChange={(event) => {
                            setKind(event.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="all">All resources</option>
                        {Object.entries(kindNames).map(([key, name]) => (
                            <option key={key} value={key}>
                                {String(name)}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Search archive
                    <input
                        type="search"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setPage(1);
                        }}
                    />
                </label>
            </div>
            <Loading {...result} />
            <Notice {...mutation} />
            {result.data && (
                <>
                    <div className="sw-resource-list">
                        {result.data.items.map((item: Data) => (
                            <article className="sw-resource-row" key={item.id}>
                                <span className="sw-resource-symbol">
                                    <Trash2 />
                                </span>
                                <div>
                                    <h3>{item.name}</h3>
                                    <p>
                                        {kindNames[item.kind]} ·{" "}
                                        {item.kind === "media"
                                            ? "Created"
                                            : "Last modified"}{" "}
                                        {studioDate(item.archived_at)}
                                    </p>
                                </div>
                                <span className="tag">v{item.version}</span>
                                <button
                                    disabled={
                                        ["settings", "destinations"].includes(
                                            item.kind,
                                        )
                                            ? !canManage(brand)
                                            : !canEdit(brand)
                                    }
                                    onClick={() => select(item)}
                                >
                                    Review restore
                                </button>
                            </article>
                        ))}
                    </div>
                    {!result.data.items.length && (
                        <Empty
                            title="Your archive is clear"
                            text="Archived pages, reusable content and media appear here."
                        />
                    )}
                    <WorkflowPager data={result.data} set={setPage} />
                </>
            )}
            <Panel title="Need an earlier published version?">
                <p>
                    Open the resource’s publication history to review an exact
                    saved revision and its dependencies.
                </p>
                <Jump {...{ go }} kind="releases">
                    Open publishing history
                </Jump>
            </Panel>
            {selected && (
                <Drawer
                    title={"Restore " + selected.name}
                    close={() => select(null)}
                    subtitle="Private restoration"
                >
                    <Notice {...mutation} />
                    <p>
                        {selected.kind === "media"
                            ? "The original file must be available. The media processor will rebuild and verify its renditions."
                            : "The saved draft content will return to the editing workspace. A separate reviewed publication is required to change visitor content."}
                    </p>
                    <dl className="sw-details">
                        <dt>Resource</dt>
                        <dd>{kindNames[selected.kind]}</dd>
                        <dt>Version</dt>
                        <dd>{selected.version}</dd>
                        <dt>Public delivery</dt>
                        <dd>Unchanged by this action</dd>
                    </dl>
                    <form
                        onSubmit={async (event) => {
                            event.preventDefault();
                            const ok = await mutation.run(async () => {
                                const item = await api(
                                    base +
                                        "archive/" +
                                        selected.kind +
                                        "/" +
                                        selected.id +
                                        "/restore",
                                    "POST",
                                    { reviewed: true },
                                    selected.etag,
                                );
                                select(null);
                                refresh((value) => value + 1);
                                if (selected.kind !== "media") await open(item);
                            }, "Private resource restored.");
                            if (ok && selected.kind === "media") go("media");
                        }}
                    >
                        <label className="sw-check">
                            <input type="checkbox" required />I reviewed this
                            resource and its private restoration.
                        </label>
                        <div className="sw-form-actions">
                            <button type="button" onClick={() => select(null)}>
                                Cancel
                            </button>
                            <button
                                className="primary"
                                disabled={mutation.busy}
                            >
                                Restore private resource
                            </button>
                        </div>
                    </form>
                </Drawer>
            )}
        </div>
    );
}

function Account({ session }: Data) {
    const [generation, refresh] = useState(0),
        [tab, setTab] = useState("profile"),
        result = useStudioQuery("profile", generation),
        mutation = useStudioMutation();
    const user = result.data;
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="YOUR WORKSPACE"
                title="Make Studio feel like yours."
                text="Manage your profile, editing preferences and account security."
            />
            <WorkflowTabs
                active={tab}
                set={setTab}
                items={[
                    ["profile", "Profile & preferences"],
                    ["security", "Security"],
                    ["sessions", "Signed-in devices"],
                    ["notifications", "Notifications"],
                ]}
            />
            <Loading {...result} />
            <Notice {...mutation} />
            {user && tab === "profile" && (
                <Panel title="Your profile">
                    <form
                        key={generation}
                        onSubmit={async (event) => {
                            event.preventDefault();
                            const values = Object.fromEntries(
                                new FormData(event.currentTarget),
                            );
                            await mutation.run(async () => {
                                const data = await api("profile", "PATCH", {
                                    name: values.name,
                                    language: values.language,
                                    timezone: values.timezone,
                                    reduce_motion: !!values.reduce_motion,
                                    compact: !!values.compact,
                                });
                                result.setData(data);
                                document.body.classList.toggle(
                                    "studio-compact",
                                    !!data.preferences.compact,
                                );
                                document.body.classList.toggle(
                                    "studio-reduced-motion",
                                    !!data.preferences.reduce_motion,
                                );
                                window.dispatchEvent(
                                    new CustomEvent("studio:preferences", {
                                        detail: data.preferences,
                                    }),
                                );
                            }, "Profile and editing preferences saved.");
                        }}
                    >
                        <div className="sw-grid two">
                            <label>
                                Display name
                                <input
                                    required
                                    name="name"
                                    maxLength={120}
                                    defaultValue={user.name}
                                />
                            </label>
                            <label>
                                Email
                                <input
                                    readOnly
                                    value={session.user.email || ""}
                                />
                            </label>
                            <label>
                                Editing language
                                <select
                                    name="language"
                                    defaultValue={
                                        user.preferences.language || "en"
                                    }
                                >
                                    <option value="en">English</option>
                                    <option value="am">አማርኛ</option>
                                </select>
                            </label>
                            <label>
                                Time zone
                                <input
                                    required
                                    name="timezone"
                                    defaultValue={
                                        user.preferences.timezone ||
                                        "Africa/Addis_Ababa"
                                    }
                                    list="studio-timezones"
                                />
                                <datalist id="studio-timezones">
                                    <option value="Africa/Addis_Ababa" />
                                    <option value="UTC" />
                                    <option value="Europe/London" />
                                </datalist>
                            </label>
                        </div>
                        <label className="sw-check">
                            <input
                                type="checkbox"
                                name="reduce_motion"
                                defaultChecked={user.preferences.reduce_motion}
                            />
                            Reduce motion while editing
                        </label>
                        <label className="sw-check">
                            <input
                                type="checkbox"
                                name="compact"
                                defaultChecked={user.preferences.compact}
                            />
                            Use compact navigation and lists
                        </label>
                        <div className="sw-form-actions">
                            <button
                                disabled={mutation.busy}
                                className="primary"
                            >
                                Save preferences
                            </button>
                        </div>
                    </form>
                </Panel>
            )}
            {user && tab === "security" && (
                <div className="sw-grid two">
                    <Panel title="Authenticator">
                        <ShieldCheck className="sw-large-icon" />
                        <h3>
                            {user.paused
                                ? "Authenticator paused"
                                : user.enrolled
                                  ? "Authenticator enabled"
                                  : "Set up an authenticator"}
                        </h3>
                        <p>
                            {user.paused
                                ? "Sign in with your email and password. No authenticator code is requested."
                                : user.enrolled
                                  ? user.remaining +
                                    " recovery codes remaining."
                                  : "Use your authenticator to verify sign-ins."}
                        </p>
                        {!user.paused && (
                            <a
                                className="sw-link-button"
                                href={accountUrl(
                                    user.enrolled
                                        ? "/admin/replace-authenticator"
                                        : "/admin/enroll",
                                )}
                            >
                                {user.enrolled
                                    ? "Replace authenticator"
                                    : "Set up authenticator"}
                                <ArrowRight size={14} />
                            </a>
                        )}
                    </Panel>
                    <Panel title="Account recovery">
                        <LockKeyhole className="sw-large-icon" />
                        <h3>Keep a way back in.</h3>
                        <p>
                            {user.paused
                                ? "Use a password recovery link if you cannot sign in. Existing authenticator settings are retained while checks are paused."
                                : "Recovery codes are displayed once during enrollment. Replacing the authenticator creates a new set and signs out other devices."}
                        </p>
                        <a
                            className="sw-link-button"
                            href={accountUrl("/admin/login?recover=1")}
                        >
                            Request a password recovery link
                        </a>
                    </Panel>
                </div>
            )}
            {user && tab === "sessions" && (
                <Panel title="Signed-in devices">
                    <div className="sw-resource-list">
                        {user.sessions.map((device: Data) => (
                            <article
                                className="sw-resource-row"
                                key={device.id}
                            >
                                <span className="sw-resource-symbol">
                                    <ShieldCheck />
                                </span>
                                <div>
                                    <h3>
                                        {device.current
                                            ? "This device"
                                            : "Another signed-in device"}
                                    </h3>
                                    <p>
                                        Last active{" "}
                                        {studioDate(
                                            device.last_activity,
                                            user.preferences.timezone,
                                        )}
                                    </p>
                                </div>
                                {device.current ? (
                                    <span className="tag live">
                                        Current session
                                    </span>
                                ) : (
                                    <button
                                        disabled={mutation.busy}
                                        onClick={() =>
                                            mutation.run(async () => {
                                                await api(
                                                    "sessions/" + device.id,
                                                    "DELETE",
                                                );
                                                refresh((v) => v + 1);
                                            }, "The other session was ended.")
                                        }
                                    >
                                        End session
                                    </button>
                                )}
                            </article>
                        ))}
                    </div>
                </Panel>
            )}
            {user && tab === "notifications" && (
                <NotificationPreferences
                    user={user}
                    changed={() => refresh((value) => value + 1)}
                />
            )}
        </div>
    );
}

function NotificationPreferences({ user, changed }: Data) {
    const mutation = useStudioMutation();
    return (
        <Panel title="Choose what needs your attention">
            <Notice {...mutation} />
            <form
                onSubmit={async (event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget),
                        notifications = Object.fromEntries(
                            ["publication", "review", "failure", "inbox"].map(
                                (key) => [key, form.has(key)],
                            ),
                        );
                    await mutation.run(async () => {
                        await api("profile", "PATCH", {
                            name: user.name,
                            language: user.preferences.language || "en",
                            timezone:
                                user.preferences.timezone ||
                                "Africa/Addis_Ababa",
                            reduce_motion: !!user.preferences.reduce_motion,
                            notifications,
                        });
                        changed();
                    }, "Notification preferences saved.");
                }}
            >
                {[
                    [
                        "publication",
                        "Publication updates",
                        "Completed and scheduled releases.",
                    ],
                    [
                        "review",
                        "Draft review reminders",
                        "Open drafts and content requiring review.",
                    ],
                    [
                        "failure",
                        "Operational issues",
                        "Failed processing and delivery retries.",
                    ],
                    [
                        "inbox",
                        "Form messages",
                        "Submissions in brands where you have inbox access.",
                    ],
                ].map(([key, title, description]) => (
                    <label className="sw-preference" key={key}>
                        <span>
                            <strong>{title}</strong>
                            <small>{description}</small>
                        </span>
                        <input
                            type="checkbox"
                            name={key}
                            defaultChecked={
                                user.preferences.notifications?.[key] !== false
                            }
                        />
                    </label>
                ))}
                <p className="sw-note">
                    These preferences control the Studio attention panel. Email
                    delivery uses the deployment’s configured transport.
                </p>
                <div className="sw-form-actions">
                    <button className="primary" disabled={mutation.busy}>
                        Save preferences
                    </button>
                </div>
            </form>
        </Panel>
    );
}

function Workspace(props: Data) {
    const { base, brand, go } = props;
    const [tab, setTab] = useState("general"),
        [generation, refresh] = useState(0),
        result = useStudioQuery(base + "workspace", generation),
        profile = useStudioQuery(
            tab === "notifications" ? "profile" : null,
            generation,
        ),
        mutation = useStudioMutation();
    const value = result.data,
        delivery = value?.delivery;
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="WORKSPACE"
                title="Settings, without the clutter."
                text="One focused section at a time. Brand appearance and publishing stay separate."
            />
            <WorkflowTabs
                active={tab}
                set={setTab}
                items={[
                    ["general", "Workspace"],
                    ["email", "Email & delivery"],
                    ["storage", "Storage & CDN"],
                    ["integrations", "Integrations"],
                    ["notifications", "Notifications"],
                ]}
            />
            <Loading {...result} />
            <Notice {...mutation} />
            {value && tab === "general" && (
                <>
                    <Panel title="Workspace preferences">
                        <form
                            key={value.version}
                            onSubmit={async (event) => {
                                event.preventDefault();
                                const input = new FormData(event.currentTarget);
                                await mutation.run(async () => {
                                    const saved = await api(
                                        base + "workspace",
                                        "PUT",
                                        {
                                            name: input.get("name"),
                                            preferences: {
                                                default_language:
                                                    input.get(
                                                        "default_language",
                                                    ),
                                                timezone: input.get("timezone"),
                                                start_page:
                                                    input.get("start_page"),
                                                autosave: input.has("autosave"),
                                            },
                                        },
                                        value.etag,
                                    );
                                    result.setData(saved);
                                    window.dispatchEvent(
                                        new CustomEvent("studio:workspace", {
                                            detail: saved,
                                        }),
                                    );
                                }, "Workspace preferences saved.");
                            }}
                        >
                            <fieldset
                                disabled={!value.can_manage || mutation.busy}
                            >
                                <div className="sw-grid two">
                                    <label>
                                        Workspace name
                                        <input
                                            required
                                            name="name"
                                            maxLength={120}
                                            defaultValue={value.name}
                                        />
                                    </label>
                                    <label>
                                        Default editing language
                                        <select
                                            name="default_language"
                                            defaultValue={
                                                value.preferences
                                                    .default_language
                                            }
                                        >
                                            <option value="en">English</option>
                                            <option value="am">አማርኛ</option>
                                        </select>
                                    </label>
                                    <label>
                                        Time zone
                                        <input
                                            required
                                            name="timezone"
                                            defaultValue={
                                                value.preferences.timezone
                                            }
                                        />
                                    </label>
                                    <label>
                                        Start page
                                        <select
                                            name="start_page"
                                            defaultValue={
                                                value.preferences.start_page
                                            }
                                        >
                                            <option value="overview">
                                                Overview
                                            </option>
                                            <option value="pages">Pages</option>
                                            <option value="gallery">
                                                Module library
                                            </option>
                                        </select>
                                    </label>
                                </div>
                                <label className="sw-check">
                                    <input
                                        type="checkbox"
                                        name="autosave"
                                        defaultChecked={
                                            value.preferences.autosave
                                        }
                                    />
                                    Autosave editor drafts
                                </label>
                                <p className="sw-note">
                                    Editors can always use Save draft. Changing
                                    the workspace language does not remove or
                                    translate existing page content.
                                </p>
                                <div className="sw-form-actions">
                                    <button className="primary">
                                        Save workspace
                                    </button>
                                </div>
                            </fieldset>
                            {!value.can_manage && (
                                <p>
                                    Workspace preferences are managed by the
                                    owner.
                                </p>
                            )}
                        </form>
                    </Panel>
                    <Panel title="Brand identity">
                        <p>
                            Colors, logo, typography, spacing and the default
                            footer belong to each brand.
                        </p>
                        <Jump go={go} kind="settings">
                            Open brand appearance
                        </Jump>
                    </Panel>
                </>
            )}
            {tab === "email" && (
                <Panel title="Email & delivery">
                    {delivery ? (
                        <>
                            <dl className="sw-details">
                                <dt>Configured transport</dt>
                                <dd>{delivery.mail_driver}</dd>
                                <dt>Sender name</dt>
                                <dd>
                                    {delivery.mail_from_name ||
                                        "Not configured"}
                                </dd>
                                <dt>Sender address</dt>
                                <dd>
                                    {delivery.mail_from_address ||
                                        "Not configured"}
                                </dd>
                            </dl>
                            <p>
                                Invitations and account recovery use this
                                deployment configuration. Transport credentials
                                remain in Laravel Cloud environment settings.
                            </p>
                            <div className="sw-notice">
                                {["log", "array"].includes(delivery.mail_driver)
                                    ? "The configured transport records messages locally; it does not send email."
                                    : "A transport is configured. Check the provider delivery logs to confirm receipt."}
                            </div>
                            <Jump go={go} kind="members">
                                Open invitations
                            </Jump>
                        </>
                    ) : (
                        <p>
                            Ask an owner or administrator to review delivery
                            configuration.
                        </p>
                    )}
                </Panel>
            )}
            {tab === "storage" && (
                <div className="sw-grid two">
                    <Panel title="Media storage">
                        {delivery ? (
                            <>
                                <dl className="sw-details">
                                    <dt>Storage driver</dt>
                                    <dd>{delivery.storage_driver}</dd>
                                    <dt>Queue connection</dt>
                                    <dd>{delivery.queue_driver}</dd>
                                    <dt>Cache store</dt>
                                    <dd>{delivery.cache_driver}</dd>
                                </dl>
                                <p>
                                    Private originals and retained publication
                                    artifacts use the configured storage disk.
                                </p>
                            </>
                        ) : (
                            <p>
                                Storage configuration is visible to owners and
                                administrators.
                            </p>
                        )}
                        <Jump go={go} kind="media">
                            Open media library
                        </Jump>
                    </Panel>
                    <Panel title="CDN & recovery">
                        <p>
                            {delivery?.purge_configured
                                ? "A purge endpoint is configured. Check delivery receipts for actual acknowledgements."
                                : "No external purge endpoint is configured."}
                        </p>
                        <Jump go={go} kind="operations">
                            Inspect delivery & recovery
                        </Jump>
                        <p className="sw-note">
                            Bucket, credentials and CDN transport changes are
                            managed in the deployment environment.
                        </p>
                    </Panel>
                </div>
            )}
            {tab === "integrations" && (
                <>
                    <div className="sw-grid two">
                        {[
                            [
                                "datasets",
                                "Data sources",
                                "Manage normalized datasets and their published versions.",
                            ],
                            [
                                "embeds",
                                "Hosts & embeds",
                                "Approve origins and configure real placements.",
                            ],
                            [
                                "operations",
                                "Operational observations",
                                "Inspect processing, dispatch and purge receipts.",
                            ],
                            [
                                "destinations",
                                "Action destinations",
                                "Review destinations and their consumers.",
                            ],
                        ].map(([kind, name, text]) => (
                            <Panel key={kind} title={name}>
                                <p>{text}</p>
                                <Jump go={go} kind={kind}>
                                    Open {name.toLowerCase()}
                                </Jump>
                            </Panel>
                        ))}
                    </div>
                    <Connectors {...props} />
                </>
            )}
            {tab === "notifications" && (
                <>
                    <Loading {...profile} />
                    {profile.data && (
                        <NotificationPreferences
                            user={profile.data}
                            changed={() => refresh((v) => v + 1)}
                        />
                    )}
                </>
            )}
        </div>
    );
}

function Brands({ base, brand, session, go }: Data) {
    const [dialog, setDialog] = useState<Data | null>(null),
        mutation = useStudioMutation();
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="WORKSPACE / BRANDS"
                title="One workspace. Every brand."
                text="Keep content, people and publishing scoped to the right brand."
            >
                {session.workspaces.length > 0 && (
                    <button
                        className="primary"
                        onClick={() => setDialog({ create: true })}
                    >
                        <Plus size={15} />
                        Create brand
                    </button>
                )}
            </WorkflowHeading>
            <Notice {...mutation} />
            <div className="sw-grid three">
                {session.brands.map((item: Data) => (
                    <Panel key={item.id}>
                        <div className="sw-brand-monogram">
                            {item.name.slice(0, 1).toUpperCase()}
                        </div>
                        <h2>{item.name}</h2>
                        <p>
                            {item.role} ·{" "}
                            {item.id === brand?.id
                                ? "Current brand"
                                : "Available workspace"}
                        </p>
                        <span className={"tag " + (item.live ? "live" : "")}>
                            {item.live
                                ? "Has a published release"
                                : "Draft workspace"}
                        </span>
                        <div className="sw-actions">
                            <button onClick={() => go("overview", item)}>
                                Open brand
                                <ArrowRight size={14} />
                            </button>
                            {canManage(item) && (
                                <button
                                    onClick={() => setDialog({ brand: item })}
                                >
                                    Details
                                </button>
                            )}
                        </div>
                    </Panel>
                ))}
            </div>
            {session.archived?.length > 0 && (
                <Panel title="Archived brands">
                    <ArchivedBrands brands={session.archived} />
                </Panel>
            )}
            {dialog && (
                <Drawer
                    title={dialog.create ? "Create a brand" : dialog.brand.name}
                    close={() => setDialog(null)}
                >
                    {dialog.create ? (
                        <NewBrand session={session} />
                    ) : (
                        <>
                            <Notice {...mutation} />
                            <form
                                onSubmit={async (event) => {
                                    event.preventDefault();
                                    const values = new FormData(
                                        event.currentTarget,
                                    );
                                    await mutation.run(async () => {
                                        await management(
                                            "brands/" + dialog.brand.id,
                                            "PATCH",
                                            {
                                                name: values.get("name"),
                                                slug: values.get("slug"),
                                            },
                                            '"v' + dialog.brand.version + '"',
                                        );
                                        location.assign(
                                            accountUrl(
                                                "/admin/brands/" +
                                                    dialog.brand.id +
                                                    "/brands",
                                            ),
                                        );
                                    }, "Brand details saved.");
                                }}
                            >
                                <label>
                                    Brand name
                                    <input
                                        required
                                        name="name"
                                        maxLength={80}
                                        minLength={2}
                                        defaultValue={dialog.brand.name}
                                    />
                                </label>
                                <label>
                                    Brand slug
                                    <input
                                        required
                                        name="slug"
                                        pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                                        maxLength={80}
                                        defaultValue={dialog.brand.slug || ""}
                                    />
                                </label>
                                <button
                                    className="primary"
                                    disabled={mutation.busy}
                                >
                                    Save brand details
                                </button>
                            </form>
                            <div className="sw-actions">
                                <button
                                    onClick={() => go("settings", dialog.brand)}
                                >
                                    Open brand appearance
                                </button>
                            </div>
                            {dialog.brand.role === "Owner" && (
                                <BrandArchive
                                    base={"brands/" + dialog.brand.id + "/"}
                                />
                            )}
                        </>
                    )}
                </Drawer>
            )}
        </div>
    );
}

function Operations({ base, brand, go, open }: Data) {
    const [tab, setTab] = useState("overview"),
        [page, setPage] = useState(1),
        [search, setSearch] = useState(""),
        [generation, refresh] = useState(0),
        [selected, select] = useState<Data | null>(null);
    const term = useStudioSearch(search),
        result = useStudioQuery(
            base +
                "operations?" +
                new URLSearchParams({ page: String(page), search: term }),
            generation,
        ),
        mutation = useStudioMutation();
    useEffect(() => {
        const timer = setInterval(() => {
            if (!document.hidden) refresh((value) => value + 1);
        }, 15000);
        return () => clearInterval(timer);
    }, []);
    const data = result.data;
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="DELIVERY / OPERATIONS"
                title="Know what needs attention."
                text="Observe current processing and delivery state, with reviewed recovery actions."
            >
                <button onClick={() => refresh((v) => v + 1)}>
                    <RefreshCw size={15} />
                    Refresh
                </button>
            </WorkflowHeading>
            <WorkflowTabs
                active={tab}
                set={setTab}
                items={[
                    ["overview", "Overview"],
                    ["queue", "Processing queue"],
                    ["recovery", "Backup & recovery"],
                    ["connections", "Connections"],
                ]}
            />
            <Loading {...result} />
            <Notice {...mutation} />
            {data && tab === "overview" && (
                <>
                    <div className="sw-stats four">
                        {[
                            [
                                "Queued",
                                Number(data.counts.queued || 0) +
                                    Number(data.counts.scheduled || 0),
                            ],
                            ["Failed media", data.failed_media.length],
                            ["Pending cache receipts", data.pending_markers],
                            ["Pending purge receipts", data.pending_purges],
                        ].map(([title, value]) => (
                            <Panel key={String(title)} title={String(title)}>
                                <strong>{value}</strong>
                            </Panel>
                        ))}
                    </div>
                    <div className="sw-grid two">
                        <Panel title="Current publication">
                            <p>
                                {data.live_release
                                    ? "The active release is retained and can be reviewed from publication history."
                                    : "This brand does not yet have an active published release."}
                            </p>
                            {data.live_release && (
                                <code className="sw-wrap">
                                    {data.live_release}
                                </code>
                            )}
                            <div className="sw-actions">
                                <Jump go={go} kind="releases">
                                    Publication history
                                </Jump>
                            </div>
                        </Panel>
                        <Panel title="Worker & scheduler observations">
                            {data.pulses ? (
                                <dl className="sw-details">
                                    <dt>Worker heartbeat age</dt>
                                    <dd>
                                        {data.pulses.worker_age_s == null
                                            ? "No heartbeat recorded"
                                            : data.pulses.worker_age_s +
                                              " seconds"}
                                    </dd>
                                    <dt>Scheduler heartbeat age</dt>
                                    <dd>
                                        {data.pulses.scheduler_age_s == null
                                            ? "No heartbeat recorded"
                                            : data.pulses.scheduler_age_s +
                                              " seconds"}
                                    </dd>
                                </dl>
                            ) : (
                                <p>
                                    Worker and scheduler supervision is managed
                                    by the deployment. Review queue progress and
                                    Laravel Cloud observations together.
                                </p>
                            )}
                            <button onClick={() => setTab("queue")}>
                                Inspect jobs
                                <ArrowRight size={14} />
                            </button>
                        </Panel>
                    </div>
                    {data.failed_media.length > 0 && (
                        <Panel title="Media requiring attention">
                            {data.failed_media.map((item: Data) => (
                                <div className="sw-resource-row" key={item.id}>
                                    <div>
                                        <h3>{item.name}</h3>
                                        <p>
                                            {item.failed_step ||
                                                "Processing failed"}
                                        </p>
                                    </div>
                                    <button
                                        disabled={
                                            !canEdit(brand) || mutation.busy
                                        }
                                        onClick={() =>
                                            mutation.run(async () => {
                                                await api(
                                                    base +
                                                        "media/" +
                                                        item.id +
                                                        "/retry",
                                                    "POST",
                                                );
                                                refresh((v) => v + 1);
                                            }, "Media retry queued.")
                                        }
                                    >
                                        Retry processing
                                    </button>
                                </div>
                            ))}
                        </Panel>
                    )}
                </>
            )}
            {data && tab === "queue" && (
                <>
                    <label>
                        Search jobs
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                        />
                    </label>
                    <div className="sw-resource-list">
                        {data.jobs.items.map((job: Data) => (
                            <article className="sw-resource-row" key={job.id}>
                                <span className="sw-resource-symbol">
                                    <Clock />
                                </span>
                                <div>
                                    <h3>
                                        {job.target?.name || "Publication job"}
                                    </h3>
                                    <p>
                                        {job.due
                                            ? "Scheduled " + studioDate(job.due)
                                            : studioDate(job.created_at)}
                                    </p>
                                    <small>{job.reason || job.id}</small>
                                </div>
                                <span
                                    className={
                                        "tag " +
                                        (job.status === "published"
                                            ? "live"
                                            : "")
                                    }
                                >
                                    {label(job.status)}
                                </span>
                                <button onClick={() => select(job)}>
                                    Inspect
                                </button>
                            </article>
                        ))}
                    </div>
                    {!data.jobs.items.length && (
                        <Empty
                            title="No jobs in this view"
                            text="Publication requests and scheduled releases appear here."
                        />
                    )}
                    <WorkflowPager data={data.jobs} set={setPage} />
                </>
            )}
            {tab === "recovery" && (
                <div className="sw-grid two">
                    <Panel title="Restore a private resource">
                        <p>
                            Restore archived content to the editing workspace,
                            or select a retained revision from publication
                            history. Neither action should be confused with a
                            whole-installation restore.
                        </p>
                        <div className="sw-actions">
                            <Jump go={go} kind="archive">
                                Open archive
                            </Jump>
                            <Jump go={go} kind="releases">
                                Review saved revisions
                            </Jump>
                        </div>
                    </Panel>
                    <Panel title="Managed backup & recovery">
                        <ol className="sw-steps">
                            <li>
                                Keep the application key, database backup and
                                private objects together.
                            </li>
                            <li>
                                Restore to an isolated environment and verify
                                provenance.
                            </li>
                            <li>
                                Review private files and retained publications
                                before changing delivery.
                            </li>
                        </ol>
                        <a
                            className="sw-link-button"
                            href="https://github.com/tekleabkidus-commits/KemerUi/blob/main/docs/RECOVERY.md"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Open the recovery runbook
                            <ArrowRight size={14} />
                        </a>
                        <p className="sw-note">
                            This interface does not run a database restore or
                            restart workers.
                        </p>
                    </Panel>
                </div>
            )}
            {tab === "connections" && (
                <div className="sw-grid two">
                    <Panel title="Hosts & placements">
                        <p>
                            Review exact origins, embedded targets and host
                            capabilities.
                        </p>
                        <Jump go={go} kind="embeds">
                            Open embed management
                        </Jump>
                    </Panel>
                    <Panel title="Deployment services">
                        <p>
                            See the configured mail, storage, queue and cache
                            services without exposing credentials.
                        </p>
                        <Jump go={go} kind="workspace">
                            Open workspace settings
                        </Jump>
                    </Panel>
                </div>
            )}
            {selected && (
                <Drawer
                    title="Publication job"
                    subtitle={selected.id}
                    close={() => select(null)}
                >
                    <Notice {...mutation} />
                    <dl className="sw-details">
                        <dt>Resource</dt>
                        <dd>{selected.target?.name || "Publication"}</dd>
                        <dt>Status</dt>
                        <dd>{label(selected.status)}</dd>
                        <dt>Requested</dt>
                        <dd>{studioDate(selected.created_at)}</dd>
                        <dt>Scheduled time</dt>
                        <dd>{studioDate(selected.due)}</dd>
                        <dt>Reason</dt>
                        <dd>{selected.reason || "No issue recorded"}</dd>
                    </dl>
                    <div className="sw-actions">
                        {selected.target?.id && (
                            <button
                                onClick={async () => {
                                    try {
                                        const item = await api(
                                            base +
                                                selected.target.kind +
                                                "/" +
                                                selected.target.id +
                                                "/draft",
                                        );
                                        select(null);
                                        await open(item);
                                    } catch (error) {
                                        mutation.setError(
                                            (error as Error).message,
                                        );
                                    }
                                }}
                            >
                                Open current draft
                            </button>
                        )}
                        {canPublish(brand) &&
                            ["queued", "scheduled"].includes(
                                selected.status,
                            ) && (
                                <button
                                    disabled={mutation.busy}
                                    onClick={() =>
                                        mutation.run(async () => {
                                            await api(
                                                base +
                                                    "jobs/" +
                                                    selected.id +
                                                    "/cancel",
                                                "POST",
                                            );
                                            select(null);
                                            refresh((v) => v + 1);
                                        }, "Pending publication cancelled.")
                                    }
                                >
                                    Cancel pending job
                                </button>
                            )}
                    </div>
                    <p className="sw-note">
                        If a publication failed or conflicted, review its
                        current draft and dependencies before requesting another
                        release.
                    </p>
                </Drawer>
            )}
        </div>
    );
}

function Connectors({ base, brand }: Data) {
    const allowed = canIntegrate(brand);
    const [generation, refresh] = useState(0),
        [dialog, setDialog] = useState<Data | null>(null),
        [page, setPage] = useState(1),
        [search, setSearch] = useState(""),
        [dirty, setDirty] = useState(false);
    const term = useStudioSearch(search);
    const query = useStudioQuery(
            allowed
                ? base +
                      "integrations/connectors?" +
                      new URLSearchParams({ page: String(page), search: term })
                : null,
            generation,
        ),
        mutation = useStudioMutation();
    const data = query.data?.items || [];
    useDirtyGuard(dirty);
    function closeForm() {
        if (dirty && !confirm("Discard unsaved connector changes?")) return;
        setDialog(null);
        setDirty(false);
    }
    function editConnector(item: Data | null) {
        mutation.setError("");
        mutation.setMessage("");
        setDirty(false);
        setDialog(item || {});
    }
    return (
        <Panel
            title="Data-provider connections"
            actions={
                allowed && (
                    <button onClick={() => editConnector(null)}>
                        <Plus size={14} />
                        Add connector
                    </button>
                )
            }
        >
            <Loading {...query} />
            <Notice {...mutation} />
            {!allowed ? (
                <p>
                    Provider connections require owner access or an
                    administrator’s integration grant.
                </p>
            ) : (
                <>
                    <p>
                        Configure approved endpoints and environment secret
                        references. Live refresh depends on an approved
                        server-side adapter.
                    </p>
                    <label>
                        Find a connector
                        <input
                            type="search"
                            maxLength={200}
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setPage(1);
                            }}
                        />
                    </label>
                    {data.length
                        ? data.map((item: Data) => (
                              <div className="sw-resource-row" key={item.id}>
                                  <div>
                                      <h3>{item.name}</h3>
                                      <p>{item.adapter}</p>
                                      <small>
                                          {item.refresh_seconds}s refresh ·{" "}
                                          {(item.allowed_module_types || [])
                                              .map(label)
                                              .join(" · ")}
                                      </small>
                                  </div>
                                  <span className="tag">
                                      {label(item.status)}
                                  </span>
                                  <button
                                      disabled={mutation.busy}
                                      onClick={() => editConnector(item)}
                                  >
                                      Edit
                                  </button>
                                  <button
                                      disabled={mutation.busy}
                                      onClick={() =>
                                          mutation.run(
                                              async () => {
                                                  await management(
                                                      base +
                                                          "connectors/" +
                                                          item.id,
                                                      "PATCH",
                                                      {
                                                          enabled:
                                                              item.status ===
                                                              "disabled",
                                                      },
                                                      item.etag,
                                                  );
                                                  refresh((v) => v + 1);
                                              },
                                              item.status === "disabled"
                                                  ? "Connector enabled for verification."
                                                  : "Connector disabled.",
                                          )
                                      }
                                  >
                                      {item.status === "disabled"
                                          ? "Enable"
                                          : "Disable"}
                                  </button>
                                  <button
                                      disabled={
                                          mutation.busy ||
                                          item.status === "disabled"
                                      }
                                      onClick={() =>
                                          mutation.run(async () => {
                                              await management(
                                                  base +
                                                      "connectors/" +
                                                      item.id +
                                                      "/refresh",
                                                  "POST",
                                                  {},
                                                  item.etag,
                                              );
                                              refresh((v) => v + 1);
                                          }, "Refresh requested.")
                                      }
                                  >
                                      Refresh
                                  </button>
                              </div>
                          ))
                        : !query.loading &&
                          !query.error && (
                              <Empty
                                  title={
                                      term
                                          ? "No matching connectors"
                                          : "No provider connections yet"
                                  }
                                  text={
                                      term
                                          ? "Try another name or connector ID."
                                          : "Manual datasets remain available. Add a provider only after its endpoint and adapter are approved."
                                  }
                              />
                          )}
                    <WorkflowPager data={query.data} set={setPage} />
                </>
            )}
            {dialog && (
                <Drawer
                    title={
                        dialog.id
                            ? "Edit data connector"
                            : "Add a data connector"
                    }
                    close={closeForm}
                >
                    <Notice {...mutation} />
                    <form
                        key={dialog.id || "new"}
                        onChange={() => setDirty(true)}
                        onSubmit={async (event) => {
                            event.preventDefault();
                            const form = new FormData(event.currentTarget);
                            await mutation.run(async () => {
                                const secret = String(
                                    form.get("secret") || "",
                                ).trim();
                                const payload = {
                                    name: form.get("name"),
                                    adapter: form.get("adapter"),
                                    approved_endpoint: form.get("endpoint"),
                                    ...(secret
                                        ? { secret_reference: secret }
                                        : {}),
                                    refresh_seconds: Number(
                                        form.get("refresh"),
                                    ),
                                    max_stale_seconds: Number(
                                        form.get("stale"),
                                    ),
                                    allowed_module_types: form.getAll("module"),
                                    enabled: form.has("enabled"),
                                };
                                await management(
                                    base +
                                        "connectors" +
                                        (dialog.id ? "/" + dialog.id : ""),
                                    dialog.id ? "PATCH" : "POST",
                                    payload,
                                    dialog.etag,
                                );
                                setDirty(false);
                                setDialog(null);
                                refresh((v) => v + 1);
                            }, "Connector configuration saved.");
                        }}
                    >
                        <fieldset disabled={mutation.busy}>
                            <label>
                                Name
                                <input
                                    required
                                    name="name"
                                    maxLength={120}
                                    defaultValue={dialog.name}
                                />
                            </label>
                            <label>
                                Approved adapter key
                                <input
                                    required
                                    name="adapter"
                                    maxLength={80}
                                    defaultValue={dialog.adapter}
                                />
                            </label>
                            <label>
                                Approved HTTPS endpoint
                                <input
                                    type="url"
                                    required
                                    name="endpoint"
                                    defaultValue={dialog.approved_endpoint}
                                    placeholder="https://provider.example/feed"
                                />
                            </label>
                            <label>
                                Environment secret reference
                                <input
                                    name="secret"
                                    pattern="[A-Z][A-Z0-9_]{2,79}"
                                    defaultValue={dialog.secret_reference || ""}
                                    placeholder="PROVIDER_API_KEY"
                                />
                                <small>
                                    Enter a reference name, never a secret
                                    value.
                                    {dialog.secret_reference
                                        ? " Leaving this blank retains the saved reference."
                                        : ""}
                                </small>
                            </label>
                            <div className="sw-grid two">
                                <label>
                                    Refresh interval (seconds)
                                    <input
                                        type="number"
                                        required
                                        min={30}
                                        name="refresh"
                                        defaultValue={
                                            dialog.refresh_seconds ?? 300
                                        }
                                    />
                                </label>
                                <label>
                                    Maximum stale age (seconds)
                                    <input
                                        type="number"
                                        required
                                        min={0}
                                        name="stale"
                                        defaultValue={
                                            dialog.max_stale_seconds ?? 900
                                        }
                                    />
                                </label>
                            </div>
                            <fieldset>
                                <legend>Allowed module types</legend>
                                {[
                                    "leaderboard",
                                    "results_feed",
                                    "statistics",
                                    "agent_directory",
                                ].map((type) => (
                                    <label className="sw-check" key={type}>
                                        <input
                                            type="checkbox"
                                            name="module"
                                            value={type}
                                            defaultChecked={(
                                                dialog.allowed_module_types ||
                                                []
                                            ).includes(type)}
                                        />
                                        {label(type)}
                                    </label>
                                ))}
                            </fieldset>
                            <label className="sw-check">
                                <input
                                    type="checkbox"
                                    name="enabled"
                                    defaultChecked={
                                        dialog.enabled ??
                                        (dialog.id
                                            ? dialog.status !== "disabled"
                                            : false)
                                    }
                                />
                                Enable after configuration
                            </label>
                            <div className="sw-form-actions">
                                <button type="button" onClick={closeForm}>
                                    Cancel
                                </button>
                                <button className="primary">
                                    Save connector
                                </button>
                            </div>
                        </fieldset>
                    </form>
                </Drawer>
            )}
        </Panel>
    );
}

function Embeds({ base, brand, ctx = {}, go, open }: Data) {
    const [tab, setTab] = useState("links"),
        [targetKind, setTargetKind] = useState("pages"),
        [target, setTarget] = useState<Data | null>(null),
        [locale, setLocale] = useState(ctx.settings?.default_locale || ""),
        [height, setHeight] = useState(400),
        [fullScreen, setFullScreen] = useState(false),
        [placement, setPlacement] = useState<Data | null>(null),
        [generation, refresh] = useState(0),
        [previewPage, setPreviewPage] = useState(1),
        [placementPage, setPlacementPage] = useState(1),
        [placementSearch, setPlacementSearch] = useState(""),
        [dialog, setDialog] = useState<Data | null>(null);
    const allowed = canIntegrate(brand),
        term = useStudioSearch(placementSearch);
    const workspace = useStudioQuery(base + "workspace", generation),
        settings = useStudioQuery(
            ctx.settings ? null : base + "settings/draft",
            generation,
        );
    const placements = useStudioQuery(
            allowed
                ? base +
                      "integrations/placements?" +
                      new URLSearchParams({
                          page: String(placementPage),
                          search: term,
                      })
                : null,
            generation,
        ),
        previews = useStudioQuery(
            base + "previews?page=" + previewPage,
            generation,
        ),
        mutation = useStudioMutation();
    const brandSettings = ctx.settings || settings.data?.document;
    const brandLanguages: string[] = Array.isArray(brandSettings?.locales)
        ? brandSettings.locales.filter((value: string) =>
              ["en", "am"].includes(value),
          )
        : [];
    const pageLanguages: string[] | null =
        target?.kind === "pages" && Array.isArray(target.document?.locales)
            ? target.document.locales
            : null;
    const languages = pageLanguages
        ? pageLanguages.filter((value) => brandLanguages.includes(value))
        : brandLanguages;
    const languageKey = languages.join(","),
        selectedLocale = languages.includes(locale)
            ? locale
            : languages[0] || "";
    useEffect(() => {
        if (selectedLocale && locale !== selectedLocale)
            setLocale(selectedLocale);
    }, [languageKey, selectedLocale, locale]);
    const placementItems: Data[] = placements.data?.items || [];
    const availablePlacements = [
        ...(placement &&
        !placementItems.some((item) => item.id === placement.id)
            ? [placement]
            : []),
        ...placementItems,
    ].filter(
        (item) =>
            item.target_public_id === target?.id && item.state !== "disabled",
    );
    const direct =
        target && selectedLocale
            ? location.origin +
              (targetKind === "pages" ? "/p/" : "/embed/modules/") +
              target.id +
              "?locale=" +
              selectedLocale
            : "";
    const embedUrl =
        target && selectedLocale
            ? location.origin +
              "/embed/" +
              targetKind +
              "/" +
              target.id +
              "?locale=" +
              selectedLocale +
              (placement ? "&placement_id=" + placement.id : "")
            : "";
    const loader =
        target && selectedLocale
            ? "<div data-modular-cms data-" +
              (targetKind === "pages" ? "page" : "module") +
              '-id="' +
              target.id +
              '" data-locale="' +
              selectedLocale +
              '" data-initial-height="' +
              height +
              '"' +
              (placement ? ' data-placement-id="' + placement.id + '"' : "") +
              '><a href="' +
              direct +
              '">Open content</a></div>\n<script defer src="' +
              location.origin +
              '/embed/v1/loader.js"></script>'
            : "";
    const iframe =
        target && selectedLocale
            ? '<iframe title="Embedded content" src="' +
              embedUrl +
              '" width="100%" height="' +
              height +
              '" style="border:0"' +
              (fullScreen ? ' allow="fullscreen" allowfullscreen' : "") +
              "></iframe>"
            : "";
    function choosePlacement(id: string) {
        const item = availablePlacements.find((item) => item.id === id) || null;
        setPlacement(item);
        if (item) setHeight(item.initial_height ?? 400);
    }
    async function createPreview() {
        if (!target || !selectedLocale) return;
        await mutation.run(async () => {
            const current = await api(
                base + target.kind + "/" + target.id + "/draft",
            );
            if (
                current.kind === "pages" &&
                !current.document.locales.includes(selectedLocale)
            ) {
                setTarget(current);
                throw new Error(
                    "This page’s languages changed. Choose an enabled language before creating the preview.",
                );
            }
            const grant =
                target.kind === "pages"
                    ? await management(
                          base + "pages/" + target.id + "/previews",
                          "POST",
                          {
                              draft_version: current.version,
                              locale: selectedLocale,
                              expires_in_minutes: 30,
                          },
                          current.etag,
                      )
                    : await api(
                          base + "modules/" + target.id + "/previews",
                          "POST",
                      );
            setDialog({
                grant: {
                    ...grant,
                    preview_url: accountUrl(
                        grant.preview_url || location.origin + grant.url,
                    ),
                },
            });
            refresh((v) => v + 1);
        }, "Private preview created. It requires staff access and expires in 30 minutes.");
    }
    const placementSearchControl = (
        <label>
            Find placements
            <input
                type="search"
                maxLength={200}
                value={placementSearch}
                onChange={(event) => {
                    setPlacementSearch(event.target.value);
                    setPlacementPage(1);
                }}
            />
        </label>
    );
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="DELIVERY / LINKS & EMBEDS"
                title="One page. Wherever you need it."
                text="Prepare standalone links, iframe placements and private review access."
            />
            <WorkflowTabs
                active={tab}
                set={setTab}
                items={[
                    ["links", "Links & embed code"],
                    ["placements", "Placements"],
                    ["origins", "Approved hosts"],
                    ["previews", "Private previews"],
                ]}
            />
            <Notice {...mutation} />
            {tab === "links" && (
                <>
                    <Loading {...settings} />
                    <div className="sw-toolbar">
                        <label>
                            Content type
                            <select
                                value={targetKind}
                                onChange={(event) => {
                                    setTargetKind(event.target.value);
                                    setTarget(null);
                                    setPlacement(null);
                                }}
                            >
                                <option value="pages">Page</option>
                                <option value="modules">Shared module</option>
                            </select>
                        </label>
                        <label>
                            Language
                            <select
                                disabled={!languages.length}
                                value={selectedLocale}
                                onChange={(event) =>
                                    setLocale(event.target.value)
                                }
                            >
                                {!languages.length && (
                                    <option value="">
                                        No enabled language
                                    </option>
                                )}
                                {languages.map((value) => (
                                    <option key={value} value={value}>
                                        {value === "en" ? "English" : "አማርኛ"}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Initial height
                            <input
                                type="number"
                                min={32}
                                max={20000}
                                value={height}
                                onChange={(event) =>
                                    setHeight(
                                        Math.min(
                                            20000,
                                            Math.max(
                                                32,
                                                Number(event.target.value) ||
                                                    400,
                                            ),
                                        ),
                                    )
                                }
                            />
                        </label>
                    </div>
                    <Choices
                        key={targetKind}
                        path={base + targetKind + "?picker=1"}
                        title={
                            targetKind === "pages" ? "pages" : "shared modules"
                        }
                    >
                        {(items: Data[]) => (
                            <div className="sw-target-picker">
                                {target &&
                                    !items.some(
                                        (item) => item.id === target.id,
                                    ) && (
                                        <button
                                            className="active"
                                            aria-pressed="true"
                                        >
                                            {target.name}
                                        </button>
                                    )}
                                {items.map((item) => (
                                    <button
                                        key={item.id}
                                        aria-pressed={item.id === target?.id}
                                        className={
                                            item.id === target?.id
                                                ? "active"
                                                : ""
                                        }
                                        onClick={() => {
                                            setTarget(item);
                                            setPlacement(null);
                                        }}
                                    >
                                        {item.name}
                                    </button>
                                ))}
                            </div>
                        )}
                    </Choices>
                    {target && selectedLocale ? (
                        <>
                            <div className="sw-grid two">
                                <Panel title="Standalone page">
                                    <p>{target.name}</p>
                                    <CopyValue
                                        value={direct}
                                        label="Copy standalone link"
                                    />
                                    <div className="sw-actions">
                                        <a
                                            href={direct}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="sw-link-button"
                                        >
                                            Open published content
                                            <ArrowRight size={14} />
                                        </a>
                                        <button onClick={() => open(target)}>
                                            Open editor
                                        </button>
                                    </div>
                                    <p className="sw-note">
                                        A public link becomes available after
                                        the content is published. A draft
                                        preview is separate.
                                    </p>
                                </Panel>
                                <Panel title="Automatic resizing">
                                    <CopyValue
                                        value={loader}
                                        label="Copy loader code"
                                        multiline
                                    />
                                    <p className="sw-note">
                                        Install the loader once on an approved
                                        host.
                                    </p>
                                </Panel>
                            </div>
                            <Panel title="Plain iframe">
                                <label className="sw-check">
                                    <input
                                        type="checkbox"
                                        checked={fullScreen}
                                        onChange={(event) =>
                                            setFullScreen(event.target.checked)
                                        }
                                    />
                                    Allow fullscreen content
                                </label>
                                <CopyValue
                                    value={iframe}
                                    label="Copy iframe code"
                                    multiline
                                />
                                {allowed && (
                                    <>
                                        {placementSearchControl}
                                        <Loading {...placements} />
                                        <label>
                                            Placement
                                            <select
                                                value={placement?.id || ""}
                                                onChange={(event) =>
                                                    choosePlacement(
                                                        event.target.value,
                                                    )
                                                }
                                            >
                                                <option value="">
                                                    No selected placement
                                                </option>
                                                {availablePlacements.map(
                                                    (item) => (
                                                        <option
                                                            key={item.id}
                                                            value={item.id}
                                                        >
                                                            {item.name} ·{" "}
                                                            {item.exact_origin}
                                                            {placement?.id ===
                                                                item.id &&
                                                            !placementItems.some(
                                                                (row) =>
                                                                    row.id ===
                                                                    item.id,
                                                            )
                                                                ? " · selected"
                                                                : ""}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </label>
                                        <WorkflowPager
                                            data={placements.data}
                                            set={setPlacementPage}
                                        />
                                        {!placements.loading &&
                                            !placements.error &&
                                            !availablePlacements.length && (
                                                <p className="sw-note">
                                                    No active placements for
                                                    this content in this page of
                                                    results. Search or browse
                                                    another page.
                                                </p>
                                            )}
                                    </>
                                )}
                                <div className="sw-actions">
                                    <button
                                        disabled={
                                            mutation.busy || !selectedLocale
                                        }
                                        onClick={createPreview}
                                    >
                                        Create private draft preview
                                    </button>
                                </div>
                            </Panel>
                        </>
                    ) : target ? (
                        <Empty
                            title="Choose an enabled language"
                            text="This page and brand need a shared enabled language before links can be generated."
                        />
                    ) : (
                        <Empty
                            title="Choose content to embed"
                            text="Select a page or shared module above to prepare its links and embed code."
                        />
                    )}
                </>
            )}
            {tab === "origins" && (
                <Panel title="Approved host origins">
                    <Loading {...workspace} />
                    {workspace.data && (
                        <form
                            key={generation}
                            onSubmit={async (event) => {
                                event.preventDefault();
                                const form = new FormData(event.currentTarget);
                                await mutation.run(async () => {
                                    const origins = [
                                        ...new Set(
                                            String(form.get("origins") || "")
                                                .split(/\r?\n/)
                                                .map((value) => value.trim())
                                                .filter(Boolean),
                                        ),
                                    ];
                                    await api(base + "origins", "PUT", {
                                        origins,
                                    });
                                    refresh((v) => v + 1);
                                }, "Approved origins saved.");
                            }}
                        >
                            <label>
                                Exact HTTPS origins
                                <textarea
                                    name="origins"
                                    rows={7}
                                    disabled={!allowed}
                                    defaultValue={(
                                        workspace.data.origins || []
                                    ).join("\n")}
                                    placeholder="https://your-host.example"
                                />
                            </label>
                            <p className="sw-note">
                                One exact origin per line, without paths or
                                credentials. Origin approval and placement
                                capabilities are managed separately.
                            </p>
                            {allowed ? (
                                <button
                                    className="primary"
                                    disabled={mutation.busy}
                                >
                                    Save approved origins
                                </button>
                            ) : (
                                <p>
                                    Origin changes require an integration grant.
                                </p>
                            )}
                        </form>
                    )}
                </Panel>
            )}
            {tab === "placements" && (
                <Panel
                    title="Host placements"
                    actions={
                        allowed && (
                            <button
                                onClick={() => setDialog({ placement: true })}
                            >
                                <Plus size={14} />
                                Create placement
                            </button>
                        )
                    }
                >
                    {!allowed ? (
                        <p>
                            Placement management requires an integration grant.
                            You can still prepare standard page links.
                        </p>
                    ) : (
                        <>
                            {placementSearchControl}
                            <Loading {...placements} />
                            {placementItems.length ? (
                                <div className="sw-resource-list">
                                    {placementItems.map((item) => (
                                        <article
                                            className="sw-resource-row"
                                            key={item.id}
                                        >
                                            <span className="sw-resource-symbol">
                                                <Link2 />
                                            </span>
                                            <div>
                                                <h3>{item.name}</h3>
                                                <p>{item.exact_origin}</p>
                                                <small>
                                                    {item.capabilities.join(
                                                        " · ",
                                                    )}{" "}
                                                    ·{" "}
                                                    {item.initial_height ?? 400}
                                                    px
                                                </small>
                                            </div>
                                            <span className="tag">
                                                {label(item.state)}
                                            </span>
                                            <button
                                                disabled={
                                                    mutation.busy ||
                                                    item.state === "disabled"
                                                }
                                                onClick={() =>
                                                    mutation.run(async () => {
                                                        await management(
                                                            base +
                                                                "placements/" +
                                                                item.id +
                                                                "/disable",
                                                            "POST",
                                                            {
                                                                fallback:
                                                                    "unavailable",
                                                            },
                                                            item.etag,
                                                        );
                                                        if (
                                                            placement?.id ===
                                                            item.id
                                                        )
                                                            setPlacement(null);
                                                        refresh((v) => v + 1);
                                                    }, "Placement disabled.")
                                                }
                                            >
                                                Disable
                                            </button>
                                            <button
                                                onClick={() =>
                                                    setDialog({
                                                        placement: true,
                                                        item,
                                                    })
                                                }
                                            >
                                                Edit
                                            </button>
                                        </article>
                                    ))}
                                </div>
                            ) : (
                                !placements.loading &&
                                !placements.error && (
                                    <Empty
                                        title={
                                            term
                                                ? "No matching placements"
                                                : "No placements yet"
                                        }
                                        text={
                                            term
                                                ? "Try another placement name or ID."
                                                : "Approve a host origin, then create a placement for a page or shared module."
                                        }
                                    />
                                )
                            )}
                            <WorkflowPager
                                data={placements.data}
                                set={setPlacementPage}
                            />
                        </>
                    )}
                </Panel>
            )}
            {tab === "previews" && (
                <Panel title="Your active private previews">
                    <Loading {...previews} />
                    <p>
                        Preview links belong to your account, require staff
                        access and expire automatically.
                    </p>
                    {previews.data?.items.map((grant: Data) => (
                        <div className="sw-preview-grant" key={grant.id}>
                            <div>
                                <strong>Private review</strong>
                                <p>Expires {studioDate(grant.expires)}</p>
                                <a
                                    href={accountUrl(grant.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    Open preview
                                    <ArrowRight size={13} />
                                </a>
                            </div>
                            <button
                                disabled={mutation.busy}
                                onClick={() =>
                                    mutation.run(async () => {
                                        await api(
                                            base + "previews/" + grant.id,
                                            "DELETE",
                                        );
                                        refresh((v) => v + 1);
                                    }, "Preview revoked.")
                                }
                            >
                                Revoke
                            </button>
                        </div>
                    ))}
                    {!previews.loading && !previews.data?.items.length && (
                        <Empty
                            title="No active preview links"
                            text="Choose content in Links & embed code to create a private preview."
                        />
                    )}
                    <WorkflowPager data={previews.data} set={setPreviewPage} />
                </Panel>
            )}
            {dialog?.grant && (
                <Drawer
                    title="Private preview ready"
                    close={() => setDialog(null)}
                >
                    <p>Review the saved draft while it remains private.</p>
                    <CopyValue
                        value={dialog.grant.preview_url}
                        label="Copy private preview link"
                    />
                    <a
                        className="sw-link-button"
                        href={accountUrl(dialog.grant.preview_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open preview
                        <ArrowRight size={14} />
                    </a>
                </Drawer>
            )}
            {dialog?.placement && (
                <PlacementForm
                    key={dialog.item?.id || "new"}
                    base={base}
                    item={dialog.item}
                    origins={workspace.data?.origins || []}
                    close={() => setDialog(null)}
                    saved={(saved: Data) => {
                        if (placement?.id === saved.id) {
                            setPlacement(
                                saved.target_public_id === target?.id
                                    ? saved
                                    : null,
                            );
                            setHeight(saved.initial_height ?? 400);
                        }
                        setDialog(null);
                        refresh((v) => v + 1);
                    }}
                />
            )}
        </div>
    );
}

function PlacementForm({ base, item, origins, close, saved }: Data) {
    const [kind, setKind] = useState(
            item?.target_kind === "module" ? "modules" : "pages",
        ),
        [target, setTarget] = useState(item?.target_public_id || ""),
        [origin, setOrigin] = useState(item?.exact_origin || ""),
        [dirty, setDirty] = useState(false);
    const mutation = useStudioMutation();
    useDirtyGuard(dirty);
    function dismiss() {
        if (!dirty || confirm("Discard unsaved placement changes?")) close();
    }
    return (
        <Drawer
            title={item ? "Edit placement" : "Create placement"}
            close={dismiss}
        >
            <Notice {...mutation} />
            <form
                onChange={() => setDirty(true)}
                onSubmit={async (event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    await mutation.run(async () => {
                        if (!target)
                            throw new Error("Choose a page or module.");
                        if (!origins.includes(origin))
                            throw new Error("Choose an approved host origin.");
                        const adapter = String(
                            form.get("adapter") || "",
                        ).trim();
                        const payload = {
                            name: form.get("name"),
                            placement_key: form.get("key"),
                            exact_origin: origin,
                            target_kind: kind === "pages" ? "page" : "module",
                            target_public_id: target,
                            capabilities: form.getAll("capability"),
                            initial_height: Number(form.get("height")),
                            ...(adapter ? { adapter_key: adapter } : {}),
                        };
                        const response = await management(
                            base + "placements" + (item ? "/" + item.id : ""),
                            item ? "PATCH" : "POST",
                            payload,
                            item?.etag,
                        );
                        setDirty(false);
                        saved({
                            ...item,
                            ...payload,
                            ...response,
                            initial_height: payload.initial_height,
                        });
                    }, "Placement saved.");
                }}
            >
                <fieldset disabled={mutation.busy}>
                    <div className="sw-grid two">
                        <label>
                            Name
                            <input
                                required
                                maxLength={120}
                                name="name"
                                defaultValue={item?.name}
                            />
                        </label>
                        <label>
                            Placement key
                            <input
                                required
                                maxLength={80}
                                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                                name="key"
                                defaultValue={item?.placement_key}
                                placeholder="homepage-promotions"
                            />
                        </label>
                    </div>
                    <label>
                        Approved host
                        <select
                            required
                            name="origin"
                            value={origin}
                            onChange={(event) => setOrigin(event.target.value)}
                        >
                            <option value="">Choose an approved origin</option>
                            {origin && !origins.includes(origin) && (
                                <option value={origin}>
                                    {origin} · no longer approved
                                </option>
                            )}
                            {origins.map((value: string) => (
                                <option key={value}>{value}</option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Content type
                        <select
                            value={kind}
                            onChange={(event) => {
                                setKind(event.target.value);
                                setTarget("");
                            }}
                        >
                            <option value="pages">Page</option>
                            <option value="modules">Shared module</option>
                        </select>
                    </label>
                    <Choices
                        key={kind}
                        path={base + kind + "?picker=1"}
                        title="placement targets"
                    >
                        {(items: Data[]) => (
                            <label>
                                Target
                                <select
                                    required
                                    value={target}
                                    onChange={(event) =>
                                        setTarget(event.target.value)
                                    }
                                >
                                    <option value="">Choose content</option>
                                    {target &&
                                        !items.some(
                                            (row) => row.id === target,
                                        ) && (
                                            <option value={target}>
                                                Current selected target ·{" "}
                                                {target}
                                            </option>
                                        )}
                                    {items.map((row) => (
                                        <option key={row.id} value={row.id}>
                                            {row.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                    </Choices>
                    <label>
                        Initial height
                        <input
                            required
                            type="number"
                            name="height"
                            min={32}
                            max={20000}
                            defaultValue={item?.initial_height ?? 400}
                        />
                    </label>
                    <fieldset>
                        <legend>Allowed host capabilities</legend>
                        {[
                            ["resize", "Automatic resizing"],
                            ["open_url", "Open approved URLs"],
                            ["navigate_to_route", "Navigate within the host"],
                            [
                                "open_supported_login_dialog",
                                "Host login dialog",
                            ],
                            [
                                "open_supported_deposit_dialog",
                                "Host deposit dialog",
                            ],
                            ["whole_host_overlay", "Whole-host overlay"],
                            ["viewport_sticky", "Host viewport sticky actions"],
                        ].map(([key, name]) => (
                            <label className="sw-check" key={key}>
                                <input
                                    type="checkbox"
                                    name="capability"
                                    value={key}
                                    defaultChecked={
                                        item
                                            ? (
                                                  item.capabilities || []
                                              ).includes(key)
                                            : ["resize", "open_url"].includes(
                                                  key,
                                              )
                                    }
                                />
                                {name}
                            </label>
                        ))}
                    </fieldset>
                    <label>
                        Approved host adapter key
                        <input
                            name="adapter"
                            maxLength={80}
                            defaultValue={item?.adapter_key || ""}
                        />
                        {item?.adapter_key && (
                            <small>
                                Leaving this blank retains the saved adapter
                                key.
                            </small>
                        )}
                    </label>
                    <p className="sw-note">
                        Native host capabilities remain unverified until the
                        matching host adapter and contract are approved.
                    </p>
                    <div className="sw-form-actions">
                        <button type="button" onClick={dismiss}>
                            Cancel
                        </button>
                        <button
                            className="primary"
                            disabled={!origins.includes(origin)}
                        >
                            Save placement
                        </button>
                    </div>
                </fieldset>
            </form>
        </Drawer>
    );
}

export function StudioInbox({ base, brand, go }: Data) {
    const [page, setPage] = useState(1),
        [query, setQuery] = useState(""),
        [status, setStatus] = useState("all"),
        [generation, refresh] = useState(0),
        [selected, select] = useState<Data | null>(null);
    const search = useStudioSearch(query),
        result = useStudioQuery(
            brand.inbox
                ? base +
                      "submissions?" +
                      new URLSearchParams({
                          page: String(page),
                          search,
                          ...(status === "all" ? {} : { status }),
                      })
                : null,
            generation,
        ),
        mutation = useStudioMutation();
    const definition = useStudioQuery(
        selected ? base + "form-definitions/" + selected.form + "/draft" : null,
    );
    const names: Data = { new: "New", reviewed: "Open", closed: "Resolved" };
    function exportPage() {
        const rows = [
            ["Receipt", "Form", "Received", "Expires", "Status", "Fields"],
            ...(result.data?.items || []).map((item: Data) => [
                item.id,
                item.form,
                item.created_at,
                item.expires,
                item.status,
                JSON.stringify(item.body.fields || item.body),
            ]),
        ];
        const url = URL.createObjectURL(
            new Blob(
                [
                    "\ufeff" +
                        rows
                            .map((row) => row.map(csvCell).join(","))
                            .join("\r\n"),
                ],
                { type: "text/csv;charset=utf-8" },
            ),
        );
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "KemerUi_Inbox_Page_" + page + ".csv";
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow="CONTENT / SUBMISSIONS"
                title="Messages, with their context."
                text="Read submissions with their form, language, consent and retention details."
            >
                {brand.inbox && (
                    <button
                        disabled={!result.data?.items.length}
                        onClick={exportPage}
                    >
                        Export this page
                    </button>
                )}
                <Jump go={go} kind="form-definitions">
                    Manage forms
                </Jump>
            </WorkflowHeading>
            {!brand?.inbox ? (
                <Empty
                    title="Inbox access is restricted"
                    text="Ask your workspace owner for an inbox grant for this brand."
                />
            ) : (
                <>
                    <WorkflowTabs
                        items={[
                            ["all", "All messages"],
                            ["new", "New"],
                            ["reviewed", "Open"],
                            ["closed", "Resolved"],
                        ]}
                        active={status}
                        set={(value) => {
                            setStatus(value);
                            setPage(1);
                        }}
                    />
                    <label>
                        Find a receipt or form
                        <input
                            type="search"
                            maxLength={200}
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value);
                                setPage(1);
                            }}
                        />
                    </label>
                    <Loading {...result} />
                    <Notice {...mutation} />
                    <div className="sw-resource-list">
                        {result.data?.items.map((item: Data) => (
                            <article className="sw-resource-row" key={item.id}>
                                <span className="sw-resource-symbol">
                                    <FileText />
                                </span>
                                <div>
                                    <h3>Form submission</h3>
                                    <p>
                                        {studioDate(item.created_at)} ·{" "}
                                        {String(
                                            item.body.locale || "",
                                        ).toUpperCase()}
                                    </p>
                                    <small>{item.id}</small>
                                </div>
                                <span
                                    className={
                                        "tag " +
                                        (item.status === "new" ? "live" : "")
                                    }
                                >
                                    {names[item.status] || "New"}
                                </span>
                                <button onClick={() => select(item)}>
                                    Read message
                                    <ArrowRight size={14} />
                                </button>
                            </article>
                        ))}
                    </div>
                    {!result.loading && !result.data?.items.length && (
                        <Empty
                            title="No messages in this view"
                            text="Active retained submissions appear here after visitors send a published form."
                        />
                    )}
                    <WorkflowPager data={result.data} set={setPage} />
                </>
            )}
            {selected && (
                <Drawer
                    title={definition.data?.name || "Form submission"}
                    subtitle={selected.id}
                    close={() => select(null)}
                >
                    <Notice {...mutation} />
                    <dl className="sw-details">
                        <dt>Received</dt>
                        <dd>{studioDate(selected.created_at)}</dd>
                        <dt>Retained until</dt>
                        <dd>{studioDate(selected.expires)}</dd>
                        <dt>Language</dt>
                        <dd>
                            {String(
                                selected.body.locale || "Not recorded",
                            ).toUpperCase()}
                        </dd>
                        <dt>Consent</dt>
                        <dd>
                            {selected.body.consent
                                ? "Confirmed"
                                : "Not recorded or not required"}
                        </dd>
                        <dt>Status</dt>
                        <dd>{names[selected.status]}</dd>
                    </dl>
                    <div className="sw-submitted-fields">
                        {Object.entries(
                            selected.body.fields || selected.body,
                        ).map(([key, value]) => {
                            const field = definition.data?.document.fields.find(
                                    (field: Data) => field.key === key,
                                ),
                                name =
                                    field?.label?.[selected.body.locale] ||
                                    field?.label?.en ||
                                    key;
                            return (
                                <section key={key}>
                                    <h3>{name}</h3>
                                    <p dir="auto">
                                        {typeof value === "boolean"
                                            ? value
                                                ? "Yes"
                                                : "No"
                                            : typeof value === "object"
                                              ? JSON.stringify(value)
                                              : String(value ?? "—")}
                                    </p>
                                </section>
                            );
                        })}
                    </div>
                    <div className="sw-actions">
                        {Object.entries(names)
                            .filter(([key]) => key !== selected.status)
                            .map(([key, value]) => (
                                <button
                                    key={key}
                                    disabled={mutation.busy}
                                    className={
                                        key === "closed" ? "primary" : ""
                                    }
                                    onClick={() =>
                                        mutation.run(
                                            async () => {
                                                const updated = await api(
                                                    base +
                                                        "submissions/" +
                                                        selected.id,
                                                    "PATCH",
                                                    { status: key },
                                                    selected.etag,
                                                );
                                                select({
                                                    ...selected,
                                                    ...updated,
                                                });
                                                refresh((v) => v + 1);
                                            },
                                            "Submission marked " +
                                                String(value).toLowerCase() +
                                                ".",
                                        )
                                    }
                                >
                                    Mark {String(value).toLowerCase()}
                                </button>
                            ))}
                    </div>
                </Drawer>
            )}
        </div>
    );
}

export function StudioNotifications({ base, brand, go }: Data) {
    const [opened, setOpened] = useState(false),
        profile = useStudioQuery(opened ? "profile" : null),
        operations = useStudioQuery(
            opened && brand ? base + "operations?page=1" : null,
        ),
        overview = useStudioQuery(
            opened && brand ? base + "overview?limit=12" : null,
        );
    const prefs = profile.data?.preferences?.notifications || {},
        jobs = operations.data?.jobs.items || [];
    const navigate = (kind: string) => {
        setOpened(false);
        go(kind);
    };
    return (
        <>
            <button
                className="studio-icon-button"
                aria-label="Notifications"
                onClick={() => setOpened(true)}
            >
                <Bell />
            </button>
            {opened && (
                <Drawer
                    title="What needs your attention"
                    subtitle={brand?.name}
                    close={() => setOpened(false)}
                >
                    <Loading
                        loading={
                            profile.loading ||
                            operations.loading ||
                            overview.loading
                        }
                        error={
                            profile.error || operations.error || overview.error
                        }
                    />
                    {prefs.failure !== false && operations.data && (
                        <Panel title="Operations">
                            <p>
                                {operations.data.failed_media.length} media
                                items require attention.{" "}
                                {operations.data.pending_markers} cache receipts
                                and {operations.data.pending_purges} purge
                                receipts are pending.
                            </p>
                            <Jump go={navigate} kind="operations">
                                Review operations
                            </Jump>
                        </Panel>
                    )}
                    {prefs.publication !== false && jobs.length > 0 && (
                        <Panel title="Recent publication activity">
                            {jobs.slice(0, 5).map((job: Data) => (
                                <div className="sw-attention-row" key={job.id}>
                                    <strong>
                                        {job.target?.name || "Publication"}
                                    </strong>
                                    <span className="tag">
                                        {label(job.status)}
                                    </span>
                                </div>
                            ))}
                            <Jump go={navigate} kind="releases">
                                Open publishing
                            </Jump>
                        </Panel>
                    )}
                    {prefs.review !== false && overview.data && (
                        <Panel title="Continue your drafts">
                            <p>
                                {
                                    overview.data.items.filter(
                                        (item: Data) =>
                                            item.version !== item.live_version,
                                    ).length
                                }{" "}
                                drafts in the recent review window have
                                unpublished changes.
                            </p>
                            <Jump go={navigate} kind="pages">
                                Open pages
                            </Jump>
                        </Panel>
                    )}
                    {prefs.inbox !== false && brand?.inbox && (
                        <Panel title="Inbox">
                            <p>
                                {operations.data?.inbox_new ?? "—"} new retained
                                messages.
                            </p>
                            <Jump go={navigate} kind="submissions">
                                Read messages
                            </Jump>
                        </Panel>
                    )}
                    <button onClick={() => navigate("account")}>
                        Notification preferences
                        <Settings2 size={14} />
                    </button>
                </Drawer>
            )}
        </>
    );
}

const siteMap: [string, string, string][] = [
    [
        "overview",
        "Overview",
        "Continue editing, create a page and review brand readiness.",
    ],
    [
        "pages",
        "Pages",
        "Create, duplicate, edit, review, schedule and publish pages.",
    ],
    [
        "gallery",
        "Module library",
        "Explore all 28 numbered families and 86 visual layouts.",
    ],
    [
        "templates",
        "Templates",
        "Publish reusable starter versions and create independent pages.",
    ],
    [
        "designs",
        "Design & motion",
        "Compare numbered designs and available animation choices.",
    ],
    [
        "media",
        "Media library",
        "Upload, organize, replace and review image usage.",
    ],
    [
        "modules",
        "Shared modules",
        "Edit reusable content and inspect linked consumers.",
    ],
    [
        "footers",
        "Standard footers",
        "Edit footer content and review page dependencies.",
    ],
    [
        "translations",
        "Translations",
        "Edit English and Amharic text side by side.",
    ],
    [
        "form-definitions",
        "Forms",
        "Configure fields, labels, privacy and success messages.",
    ],
    ["submissions", "Inbox", "Read, triage and export retained submissions."],
    [
        "datasets",
        "Datasets",
        "Manage manual records and their published snapshots.",
    ],
    [
        "releases",
        "Publishing",
        "Review release history, operations and exact revisions.",
    ],
    [
        "embeds",
        "Embeds & domains",
        "Prepare embed code, placements and private previews.",
    ],
    [
        "destinations",
        "Destinations",
        "Manage approved actions and their direct and pinned consumers.",
    ],
    [
        "operations",
        "Operations",
        "Inspect jobs, processing failures and recovery paths.",
    ],
    ["brands", "Brands", "Create, clone, manage, archive and restore brands."],
    [
        "settings",
        "Brand appearance",
        "Edit theme, languages and standard-footer settings.",
    ],
    [
        "members",
        "Team & access",
        "Manage invitations, roles, grants, origins and ownership.",
    ],
    [
        "audit-events",
        "Activity log",
        "Inspect the recorded changes available to your role.",
    ],
    [
        "archive",
        "Archive",
        "Restore archived resources to private editing state.",
    ],
    [
        "workspace",
        "Workspace settings",
        "Set workspace preferences and inspect deployment connections.",
    ],
    [
        "account",
        "My account",
        "Manage profile, preferences, sessions and security.",
    ],
    [
        "help",
        "Help & shortcuts",
        "Learn the direct editing and publication workflow.",
    ],
];

function Help({ go, brand, map = false }: Data) {
    const allowed = (kind: string) =>
        !(kind === "members" && !canManage(brand)) &&
        !(kind === "submissions" && !brand?.inbox) &&
        !(kind === "audit-events" && brand?.role === "Viewer");
    return (
        <div className="studio-workflows">
            <WorkflowHeading
                eyebrow={map ? "WORKSPACE / FULL-SITE MAP" : "STUDIO / HELP"}
                title={
                    map
                        ? "Everything, in its place."
                        : "A faster way to make a page."
                }
                text={
                    map
                        ? "Open every available workflow from one place. Access follows your role in the selected brand."
                        : "Start from a visual sample, edit on the page and publish after review."
                }
            />
            {!map && (
                <>
                    <div className="sw-grid two">
                        <Panel title="From idea to published page">
                            <ol className="sw-steps">
                                <li>
                                    Create a page from a starter or a published
                                    template.
                                </li>
                                <li>
                                    Click text on the canvas to edit it in
                                    place.
                                </li>
                                <li>
                                    Select a module or individual card, then
                                    choose its design and motion.
                                </li>
                                <li>
                                    Review images, languages, destinations and
                                    the footer.
                                </li>
                                <li>
                                    Preview the saved draft and request a
                                    reviewed publication.
                                </li>
                            </ol>
                            <Jump go={go} kind="pages">
                                Open pages
                            </Jump>
                        </Panel>
                        <Panel title="Keyboard shortcuts">
                            <dl className="sw-details">
                                <dt>
                                    <kbd>Ctrl / ⌘ K</kbd>
                                </dt>
                                <dd>Search screens and actions</dd>
                                <dt>
                                    <kbd>N</kbd>
                                </dt>
                                <dd>Create a page</dd>
                                <dt>
                                    <kbd>?</kbd>
                                </dt>
                                <dd>Open help</dd>
                                <dt>
                                    <kbd>Ctrl / ⌘ S</kbd>
                                </dt>
                                <dd>Save the editor draft</dd>
                                <dt>
                                    <kbd>Ctrl / ⌘ Z</kbd>
                                </dt>
                                <dd>Undo in the editor</dd>
                                <dt>
                                    <kbd>Esc</kbd>
                                </dt>
                                <dd>Close an open dialog</dd>
                            </dl>
                        </Panel>
                    </div>
                    <Panel title="Keep each change scoped">
                        <p>
                            Use the selected-card controls to change one card.
                            Module controls apply to its whole section.
                            Published templates create independent pages;
                            following shared modules remain linked.
                        </p>
                        <div className="sw-actions">
                            <Jump go={go} kind="modules">
                                Shared modules
                            </Jump>
                            <Jump go={go} kind="templates">
                                Templates
                            </Jump>
                            <Jump go={go} kind="footers">
                                Standard footers
                            </Jump>
                        </div>
                    </Panel>
                </>
            )}
            <div className="sw-grid three">
                {siteMap
                    .filter(([kind]) => allowed(kind))
                    .map(([kind, title, text], index) => (
                        <Panel key={kind}>
                            <span className="sw-map-number">
                                {String(index + 1).padStart(2, "0")}
                            </span>
                            <h2>{title}</h2>
                            <p>{text}</p>
                            <Jump go={go} kind={kind}>
                                Open {title.toLowerCase()}
                            </Jump>
                        </Panel>
                    ))}
            </div>
            <Panel title="Inside the editor">
                <div className="sw-grid three">
                    <div>
                        <h3>Page settings</h3>
                        <p>
                            Title, slug, enabled languages, SEO, visibility,
                            fallback and footer choice.
                        </p>
                    </div>
                    <div>
                        <h3>Visual editing</h3>
                        <p>
                            Layers, inline text, media, responsive sizing,
                            duplicate, move, design and animation.
                        </p>
                    </div>
                    <div>
                        <h3>Review & recovery</h3>
                        <p>
                            Autosave, manual save, conflict comparison, tab
                            recovery and publication review.
                        </p>
                    </div>
                </div>
            </Panel>
        </div>
    );
}

export function StudioWorkflows(props: Data) {
    switch (props.kind) {
        case "translations":
            return <Translations {...props} />;
        case "embeds":
            return <Embeds {...props} />;
        case "operations":
            return <Operations {...props} />;
        case "brands":
            return <Brands {...props} />;
        case "archive":
            return <Archive {...props} />;
        case "workspace":
            return <Workspace {...props} />;
        case "account":
            return <Account {...props} />;
        case "coverage":
            return <Help {...props} map />;
        case "help":
            return <Help {...props} />;
        default:
            return null;
    }
}
