import { Choices } from "./choices";
import { Gallery } from "./gallery";
import { ArchivedBrands, BrandArchive } from "./brand-lifecycle";
import { Overview } from "./overview";
import { NewBrand } from "./new-brand";
import { MediaMetadata } from "./media";
import { PageCopy } from "./page-copy";
import { Access } from "./access";
import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
    Layers,
    Files,
    Shapes,
    PanelsTopLeft,
    Image,
    PanelBottom,
    Palette,
    Link,
    History,
    Users,
    Shield,
    Inbox,
    Database,
    ClipboardList,
    LogOut,
    Plus,
    Search,
    ChevronRight,
} from "lucide-react";
import { api, label, blank, copy, modules, type Data } from "./model";
import { Editor } from "./editor";
import { Select } from "./fields";
import "./public.css";
import "./studio.css";
const icons: Data = {
    overview: Layers,
    gallery: Shapes,
    pages: Files,
    modules: Shapes,
    templates: PanelsTopLeft,
    media: Image,
    footers: PanelBottom,
    settings: Palette,
    destinations: Link,
    datasets: Database,
    "form-definitions": ClipboardList,
    submissions: Inbox,
    releases: History,
    members: Users,
    "audit-events": Shield,
};
const names: Data = {
    overview: "Brand setup",
    gallery: "Module gallery",
    settings: "Brand theme",
    footers: "Standard footers",
    members: "Staff & domains",
    submissions: "Inbox",
    releases: "Publish history",
    modules: "Shared modules",
};
const title = (key: string) => names[key] || label(key);
function Logo() {
    return (
        <div className="logo">
            <Layers />
            Kemer <span>Studio</span>
        </div>
    );
}
function Login() {
    const token = location.pathname.split("/admin/reset/")[1];
    const [recover, toggle] = useState(!!token),
        [msg, say] = useState("");
    async function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        try {
            const result = await api(recover ? "recovery" : "session", "POST", {
                ...fields,
                token,
            });
            if (!recover)
                location.href = location.pathname.startsWith("/admin/brands/")
                    ? location.pathname
                    : "/admin";
            else if (token) location.href = "/admin/login";
            else say(result.message);
        } catch (error) {
            say(String(error));
        }
    }
    return (
        <main className="login">
            <form onSubmit={submit}>
                <Logo />
                <h1>
                    {recover
                        ? token
                            ? "Set password"
                            : "Recover access"
                        : "Staff sign in"}
                </h1>
                <p>
                    {recover
                        ? "Use your staff email address."
                        : "Manage your pages, media and releases."}
                </p>
                <label>
                    Email address
                    <input
                        required
                        type="email"
                        name="email"
                        autoComplete="email"
                        defaultValue={
                            new URLSearchParams(location.search).get("email") ||
                            ""
                        }
                    />
                </label>
                {(!recover || token) && (
                    <label>
                        Password
                        <input
                            required
                            name="password"
                            type="password"
                            autoComplete={
                                token ? "new-password" : "current-password"
                            }
                        />
                    </label>
                )}
                {token && (
                    <label>
                        Confirm password
                        <input
                            required
                            type="password"
                            name="password_confirmation"
                        />
                    </label>
                )}
                <p role="alert">{msg}</p>
                <button className="primary">
                    {recover
                        ? token
                            ? "Save password"
                            : "Send recovery link"
                        : "Sign in"}
                    <ChevronRight />
                </button>
                <button
                    type="button"
                    className="link"
                    onClick={() => {
                        if (token) location.href = "/";
                        else toggle(!recover);
                        say("");
                    }}
                >
                    {recover ? "Back to sign in" : "Forgot your password?"}
                </button>
            </form>
        </main>
    );
}
const logout = () =>
    api("session", "DELETE")
        .then(() => (location.href = "/"))
        .catch(alert);
function PinnedVersions({ entry }: Data) {
    return (
        <div className="pinned-versions">
            <strong>Page revision {entry.revision}</strong>
            <p>
                Restoring this page freezes its published content and the
                resources below. Other pages keep their current versions.
            </p>
            {!entry.bindings && (
                <p>
                    This historical release lacks a full theme and destination
                    inventory. Review the retained artifact before restoring.
                </p>
            )}
            <ul>
                {entry.bindings?.map((v: Data) => (
                    <li key={v.revision}>
                        {label(v.kind)} · {v.name} · v{v.version} · {v.revision}
                    </li>
                ))}
                {!entry.bindings &&
                    Object.entries<string>(entry.deps || {}).map(
                        ([id, revision]) => (
                            <li key={id}>
                                {id} · {revision}
                            </li>
                        ),
                    )}
                {entry.media_ids?.map((id: string) => (
                    <li key={id}>Media · {id}</li>
                ))}
            </ul>
        </div>
    );
}
function Pager({
    info,
    onPage,
    operations = false,
}: {
    info: Data;
    onPage: (value: number) => void;
    operations?: boolean;
}) {
    const { page, pages } = info;
    if (pages <= 1) return null;
    const label = operations ? "operations" : "page";
    return (
        <>
            <button disabled={page === 1} onClick={() => onPage(page - 1)}>
                Previous {label}
            </button>
            <span aria-live="polite">
                {operations ? "Operations page" : "Page"} {page} of {pages}
            </span>
            <button disabled={page === pages} onClick={() => onPage(page + 1)}>
                Next {label}
            </button>
        </>
    );
}
function Studio({ session: initialSession }: Data) {
    const [session, setSession] = useState(initialSession);
    const parts = location.pathname.split("/");
    const [brand, choose] = useState<Data>(
        session.brands.find((b: Data) => b.id === parts[3]) ||
            session.brands[0],
    );
    const [kind, tab] = useState(icons[parts[4]] ? parts[4] : "pages"),
        [list, rows] = useState<Data[]>([]),
        [history, log] = useState<Data>({}),
        [context, prepare] = useState<Data>({}),
        [editor, open] = useState<Data | null>(null),
        [dialog, show] = useState<Data | null>(null),
        [msg, say] = useState(""),
        [q, query] = useState(""),
        [page, turn] = useState(1),
        [sort, order] = useState("recent"),
        [language, filterLanguage] = useState(""),
        [jobPage, turnJobs] = useState(1),
        [jobSearch, findJobs] = useState(""),
        [jobSort, sortJobs] = useState("recent"),
        [windowInfo, windowChanged] = useState<Data | null>(null),
        [generation, refresh] = useState(0);
    const base = "brands/" + brand?.id + "/",
        admin = ["Administrator", "Owner"].includes(brand?.role),
        publish = admin || brand?.role === "Publisher",
        edit = admin || brand?.role === "Editor" || brand?.also_editor;
    const records = ["audit-events", "submissions", "releases"].includes(kind);
    const paged =
        records ||
        kind === "members" ||
        [
            "media",
            "pages",
            "templates",
            "modules",
            "footers",
            "datasets",
            "form-definitions",
        ].includes(kind);
    const listQuery = paged
        ? "?" +
          new URLSearchParams({
              page: String(page),
              search: q,
              sort,
              ...(records || kind === "members" ? {} : { language }),
              ...(kind === "releases"
                  ? {
                        "jobs[page]": String(jobPage),
                        "jobs[search]": jobSearch,
                        "jobs[sort]": jobSort,
                    }
                  : {}),
          })
        : "";
    const canEdit = ["settings", "destinations"].includes(kind) ? admin : edit;
    const reload = () => refresh((i) => i + 1);
    const go = (k: string, b = brand, search = "") => {
        tab(k);
        choose(b);
        query(search);
        order("recent");
        filterLanguage("");
        turnJobs(1);
        findJobs("");
        sortJobs("recent");
        turn(1);
        windowChanged(null);
        rows([]);
        if (b.id !== brand?.id) {
            prepare({});
            log({});
        }
        open(null);
        show(null);
        say("");
        window.history.replaceState(
            null,
            "",
            "/admin/brands/" + b.id + "/" + k,
        );
    };
    const attempt = async (fn: () => Promise<any>) => {
        try {
            await fn();
            show(null);
            reload();
        } catch (e) {
            alert(String(e));
        }
    };
    useEffect(() => {
        if (!brand || editor || kind === "overview" || kind === "gallery")
            return;
        let live = true,
            loading = false;
        async function load() {
            if (kind === "members") {
                // Avoid fetching drafts, media and release history on every staff refresh.
                const [members, ownership] = await Promise.all(
                    ["members", "ownership"].map((key) =>
                        api(base + key + (key === "members" ? listQuery : "")),
                    ),
                );
                if (!live) return;
                windowChanged(members);
                rows(members.items);
                prepare({ ownership });
                say("");
                return;
            }
            if (kind === "releases") {
                const result = await api(
                    base + "releases" + listQuery + "&entries=",
                );
                if (!live) return;
                log(result);
                windowChanged(result.release_window);
                rows(result.releases);
                say("");
                return;
            }
            const keys = ["settings/draft", "destinations"];
            const data: Data = Object.fromEntries(
                await Promise.all(
                    [
                        ...new Set([
                            ...keys,
                            ...(["settings", "destinations"].includes(kind)
                                ? []
                                : [kind]),
                        ]),
                    ].map(async (k) => [
                        k,
                        await api(base + k + (k === kind ? listQuery : "")),
                    ]),
                ),
            );
            if (kind === "destinations") {
                data.inventory = await api(
                    base + "destinations/consumers",
                ).catch(() => null);
            }
            if (!live) return;
            const window = paged ? data[kind] : null;
            if (window) data[kind] = window.items;

            const result =
                kind === "settings"
                    ? [data["settings/draft"]]
                    : kind === "destinations"
                      ? [data.destinations]
                      : data[kind];
            const params = new URLSearchParams({ page: "1" });
            for (const row of result)
                if (row.id) params.append("entries[]", row.id);
            const h =
                result.length && !records && kind !== "media"
                    ? await api(base + "releases?" + params)
                    : {};
            if (!live) return;
            if (window)
                windowChanged({
                    page: window.page,
                    pages: window.pages,
                    total: window.total,
                });
            log(h);
            rows(result);
            prepare({
                ...data,
                settings: data["settings/draft"].document,
                actions: data.destinations.document.actions,
                live: h.live,
            });
            say("");
        }
        async function refreshList() {
            if (loading) return;
            loading = true;
            try {
                await load();
            } catch (e) {
                if (live) say(String(e));
            } finally {
                loading = false;
            }
        }
        const start = setTimeout(
            refreshList,
            paged && (q || jobSearch) ? 200 : 0,
        );
        const timer = setInterval(() => {
            if (!document.hidden) void refreshList();
        }, 6000);
        return () => {
            live = false;
            clearTimeout(start);
            clearInterval(timer);
        };
    }, [base, kind, generation, editor, listQuery]);
    const ctx = {
        ...context,
        preferences: session.user.preferences,
        actor: session.user.id,
        base,
        edit: canEdit,
        publish,
    };
    async function review(
        item: Data,
        action = "publications",
        release_id?: string,
        restore?: Data,
    ) {
        const path = base + item.kind + "/" + item.id;
        try {
            const review = await api(path + "/impact");
            if (review.requested_version !== item.version)
                throw Error("Draft changed. Reload before reviewing.");
            if (editor) open(item);
            show({ item, path, action, release_id, review, restore });
        } catch (e) {
            alert(e);
        }
    }
    const [revoked, deny] = useState(false);
    useEffect(() => {
        if (!brand) return;
        let active = true,
            waiting = false;
        const refreshRoles = async () => {
            if (document.hidden || waiting || !navigator.onLine) return;
            waiting = true;
            try {
                const next = await api("session");
                if (!active) return;
                const replacement = next.brands.find(
                    (x: Data) => x.id === brand.id,
                );
                if (!replacement || next.user.id !== session.user.id) {
                    deny(true);
                    return;
                }
                const permissions = (b: Data) =>
                    [b.role, b.also_editor, b.integration_access, b.inbox].join(
                        "/",
                    );
                if (permissions(replacement) !== permissions(brand)) {
                    setSession(next);
                    show(null);
                    if (
                        [
                            "members",
                            "submissions",
                            "audit-events",
                            "settings",
                            "destinations",
                        ].includes(kind)
                    ) {
                        go("pages", replacement);
                    } else {
                        choose(replacement);
                        reload();
                    }
                }
            } catch (e) {
                if (active && [401, 403, 419].includes((e as Data).status))
                    deny(true);
            } finally {
                waiting = false;
            }
        };
        const timer = window.setInterval(refreshRoles, 10000);
        document.addEventListener("visibilitychange", refreshRoles);
        window.addEventListener("focus", refreshRoles);
        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener("focus", refreshRoles);
            document.removeEventListener("visibilitychange", refreshRoles);
        };
    }, [brand, kind, session.user.id]);
    if (revoked)
        return (
            <main className="studio">
                <p role="alert">
                    Your access has changed.{" "}
                    <a href="/admin">Check access and sign in again</a>
                </p>
            </main>
        );

    if (editor && !dialog)
        return (
            <Editor
                initial={editor}
                ctx={ctx}
                release={review}
                close={() => {
                    open(null);
                    reload();
                }}
            />
        );
    const create = (type: string, name: string, doc: Data) =>
        attempt(async () => {
            const item = await api(base + type, "POST", {
                name,
                document: doc,
            });
            go(type);
            open(item);
        });
    const normal = [
        "pages",
        "modules",
        "templates",
        "footers",
        "datasets",
        "form-definitions",
    ].includes(kind);
    const filtered = paged
        ? list
        : list.filter((x) =>
              JSON.stringify([
                  x.name,
                  x.email,
                  x.slug,
                  x.event,
                  x.id,
                  x.metadata?.folder,
                  x.metadata?.tags,
              ])
                  .toLowerCase()
                  .includes(q.toLowerCase()),
          );
    const Icon = icons[kind];
    const origin = location.origin;
    return (
        <div className="studio">
            <nav>
                <Logo />
                {brand && (
                    <select
                        aria-label="Brand"
                        value={brand.id}
                        onChange={(e) =>
                            go(
                                "pages",
                                session.brands.find(
                                    (b: Data) => b.id === e.target.value,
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
                )}
                {!!session.workspaces.length && (
                    <button
                        className="link"
                        onClick={() => show({ brand: true })}
                    >
                        <Plus />
                        New brand
                    </button>
                )}
                {brand && (
                    <div className="navitems">
                        {Object.keys(icons)
                            .filter(
                                (k) =>
                                    !(
                                        (k === "members" && !admin) ||
                                        (k === "audit-events" &&
                                            brand.role === "Viewer")
                                    ) && !(k === "submissions" && !brand.inbox),
                            )
                            .map((k) => {
                                const I = icons[k];
                                return (
                                    <button
                                        key={k}
                                        className={kind === k ? "active" : ""}
                                        onClick={() => go(k)}
                                    >
                                        <I />
                                        {title(k)}
                                    </button>
                                );
                            })}
                    </div>
                )}
                <button onClick={logout}>
                    <LogOut />
                    Sign out
                </button>
            </nav>
            <main>
                <header>
                    <small>
                        {brand?.name || "Workspace"} / {brand?.role}
                    </small>
                    <a href="/admin/profile">{session.user.email}</a>
                </header>
                {session.archived?.length > 0 &&
                    (!brand || kind === "overview") && (
                        <ArchivedBrands brands={session.archived} />
                    )}
                {!brand ? (
                    <div className="empty">
                        {session.workspaces.length ? (
                            <NewBrand session={session} />
                        ) : (
                            "No assigned brands. Contact your workspace owner."
                        )}
                    </div>
                ) : kind === "gallery" ? (
                    <Gallery key={brand.id} />
                ) : kind === "overview" ? (
                    <>
                        <Overview
                            key={brand.id}
                            base={base}
                            admin={admin}
                            go={go}
                        />
                        {brand.role === "Owner" && (
                            <BrandArchive key={brand.id} base={base} />
                        )}
                    </>
                ) : (
                    <>
                        <div className="heading">
                            <h1>{title(kind)}</h1>
                            {kind === "audit-events" && admin && (
                                <a
                                    download
                                    href={
                                        "/api/v1/studio/" +
                                        base +
                                        "audit-events/export"
                                    }
                                >
                                    Export latest 100 events
                                </a>
                            )}
                            {normal && canEdit && (
                                <button
                                    className="primary"
                                    onClick={() => show({ new: true })}
                                >
                                    <Plus />
                                    Create{" "}
                                    {kind === "form-definitions"
                                        ? "form"
                                        : kind.slice(0, -1)}
                                </button>
                            )}
                        </div>
                        {msg && <p role="alert">{msg}</p>}
                        {kind === "media" && edit && (
                            <label>
                                Upload image, icon, MP4 or WebVTT
                                <input
                                    type="file"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            const data = new FormData();
                                            data.append("file", file);
                                            attempt(() =>
                                                api(
                                                    base + "media/uploads",
                                                    "POST",
                                                    data,
                                                ),
                                            );
                                        }
                                    }}
                                />
                            </label>
                        )}
                        {kind === "members" && (
                            <>
                                {context.ownership?.recipient && (
                                    <section>
                                        <p>
                                            Pending workspace transfer ·{" "}
                                            {context.ownership.workspace} ·
                                            expires{" "}
                                            {new Date(
                                                context.ownership.expires,
                                            ).toLocaleString()}
                                        </p>
                                        {brand.role === "Owner" ? (
                                            <button
                                                onClick={() =>
                                                    attempt(() =>
                                                        api(
                                                            base + "ownership",
                                                            "DELETE",
                                                        ),
                                                    )
                                                }
                                            >
                                                Cancel transfer
                                            </button>
                                        ) : (
                                            <form
                                                onSubmit={(e) => {
                                                    e.preventDefault();
                                                    const password =
                                                        new FormData(
                                                            e.currentTarget,
                                                        ).get("password");
                                                    e.currentTarget.reset();
                                                    attempt(async () => {
                                                        await api(
                                                            base + "ownership",
                                                            "POST",
                                                            { password },
                                                        );
                                                        location.reload();
                                                    });
                                                }}
                                            >
                                                <label>
                                                    Confirm your password to
                                                    take ownership of all
                                                    workspace brands
                                                    <input
                                                        type="password"
                                                        autoComplete="current-password"
                                                        name="password"
                                                        required
                                                    />
                                                </label>
                                                <button>
                                                    Accept ownership
                                                </button>
                                            </form>
                                        )}
                                    </section>
                                )}
                                <form
                                    className="bar"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const v = new FormData(e.currentTarget);
                                        attempt(() =>
                                            api(base + "invitations", "POST", {
                                                ...Object.fromEntries(v),
                                                brand_ids: [brand.id],
                                                inbox: v.has("inbox"),
                                            }),
                                        );
                                    }}
                                >
                                    <input
                                        type="email"
                                        name="email"
                                        aria-label="Staff email"
                                        placeholder="Staff email"
                                        required
                                    />
                                    <select name="role" aria-label="Role">
                                        {[
                                            "Viewer",
                                            "Editor",
                                            "Publisher",
                                            ...(brand.role === "Owner"
                                                ? ["Administrator"]
                                                : []),
                                        ].map((v) => (
                                            <option key={v}>{v}</option>
                                        ))}
                                    </select>
                                    {brand.role === "Owner" && (
                                        <label>
                                            <input
                                                type="checkbox"
                                                name="inbox"
                                            />
                                            Read inbox
                                        </label>
                                    )}
                                    <button>Invite</button>
                                </form>
                                <Choices
                                    key={base}
                                    path={base + "invitations"}
                                    title="invitations"
                                    generation={generation}
                                >
                                    {(items: Data[]) =>
                                        items.map((i: Data) => (
                                            <div key={i.id} className="bar">
                                                <span>
                                                    {i.email} · {i.role}
                                                    {i.inbox
                                                        ? " + inbox"
                                                        : ""}{" "}
                                                    · {i.status}
                                                    {i.status === "pending" &&
                                                        " until " +
                                                            new Date(
                                                                i.expires_at,
                                                            ).toLocaleString()}
                                                </span>
                                                {i.may_manage &&
                                                    [
                                                        "pending",
                                                        "expired",
                                                    ].includes(i.status) && (
                                                        <button
                                                            onClick={() => {
                                                                if (
                                                                    confirm(
                                                                        "Send a new 48-hour invitation to " +
                                                                            i.email +
                                                                            "? The previous link will stop working.",
                                                                    )
                                                                )
                                                                    attempt(
                                                                        () =>
                                                                            api(
                                                                                base +
                                                                                    "invitations/" +
                                                                                    i.id +
                                                                                    "/renew",
                                                                                "POST",
                                                                            ),
                                                                    );
                                                            }}
                                                        >
                                                            Renew invitation
                                                        </button>
                                                    )}
                                                {i.may_manage &&
                                                    i.status === "pending" && (
                                                        <button
                                                            onClick={() =>
                                                                attempt(() =>
                                                                    api(
                                                                        base +
                                                                            "invitations/" +
                                                                            i.id,
                                                                        "DELETE",
                                                                    ),
                                                                )
                                                            }
                                                        >
                                                            Revoke invitation
                                                        </button>
                                                    )}
                                            </div>
                                        ))
                                    }
                                </Choices>
                                {(brand.role === "Owner" ||
                                    brand.integration_access) && (
                                    <form
                                        key={brand.id}
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const origins = String(
                                                new FormData(
                                                    e.currentTarget,
                                                ).get("hosts"),
                                            )
                                                .trim()
                                                .split(/\s+/)
                                                .filter(Boolean);
                                            attempt(async () => {
                                                await api(
                                                    base + "origins",
                                                    "PUT",
                                                    {
                                                        origins,
                                                    },
                                                );
                                                brand.origins =
                                                    JSON.stringify(origins);
                                                alert(
                                                    "Allowed frame origins saved",
                                                );
                                            });
                                        }}
                                    >
                                        <label>
                                            Approved HTTPS frame origins, one
                                            per line
                                            <textarea
                                                name="hosts"
                                                defaultValue={JSON.parse(
                                                    brand.origins,
                                                ).join("\n")}
                                            />
                                        </label>
                                        <button>Save origins</button>
                                    </form>
                                )}
                            </>
                        )}
                        {kind === "releases" && (
                            <>
                                <h2>Operations</h2>
                                {history.pulses && (
                                    <p role="status">
                                        At last refresh ·{" "}
                                        {["scheduler", "worker"]
                                            .map((name) => {
                                                const age =
                                                    history.pulses[
                                                        name + "_age_s"
                                                    ];
                                                return (
                                                    name +
                                                    " " +
                                                    (age == null
                                                        ? "unconfirmed"
                                                        : age > 150 || age < 0
                                                          ? "stale"
                                                          : age + "s ago")
                                                );
                                            })
                                            .join(" · ")}
                                    </p>
                                )}
                                <div className="bar">
                                    <label>
                                        Find operations
                                        <input
                                            type="search"
                                            placeholder="Status, reason or ID"
                                            maxLength={200}
                                            value={jobSearch}
                                            onChange={(e) => {
                                                findJobs(e.target.value);
                                                turnJobs(1);
                                            }}
                                        />
                                    </label>
                                    <label>
                                        Operation order
                                        <select
                                            value={jobSort}
                                            onChange={(e) => {
                                                sortJobs(e.target.value);
                                                turnJobs(1);
                                            }}
                                        >
                                            <option value="recent">
                                                Newest first
                                            </option>
                                            <option value="oldest">
                                                Oldest first
                                            </option>
                                        </select>
                                    </label>
                                    {history.job_window && (
                                        <>
                                            <small role="status">
                                                {history.job_window.total}{" "}
                                                operations
                                            </small>
                                            <Pager
                                                info={history.job_window}
                                                onPage={turnJobs}
                                                operations
                                            />
                                        </>
                                    )}
                                </div>
                                {history.job_window &&
                                    history.jobs?.map((j: Data) => (
                                        <article key={j.id}>
                                            <span className="tag">
                                                {j.status}
                                            </span>
                                            {j.reason}{" "}
                                            {j.release && (
                                                <p>
                                                    Release {j.release} · Cache{" "}
                                                    {j.cache_marker} · Purge{" "}
                                                    {j.purge}
                                                </p>
                                            )}
                                            {j.due &&
                                                new Date(j.due).toLocaleString(
                                                    "en",
                                                    {
                                                        timeZone:
                                                            "Africa/Addis_Ababa",
                                                    },
                                                )}{" "}
                                            {j.id}
                                            {publish &&
                                                j.status === "scheduled" && (
                                                    <button
                                                        onClick={() =>
                                                            attempt(() =>
                                                                api(
                                                                    base +
                                                                        "jobs/" +
                                                                        j.id +
                                                                        "/cancel",
                                                                    "POST",
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        Cancel schedule
                                                    </button>
                                                )}
                                        </article>
                                    ))}
                                <h2>Brand releases</h2>
                            </>
                        )}
                        <div className="bar">
                            <Search />
                            <input
                                aria-label="Search"
                                placeholder={
                                    kind === "releases"
                                        ? "Release, target or actor"
                                        : kind === "members"
                                          ? "Name, email, role or ID"
                                          : records
                                            ? kind === "submissions"
                                                ? "Submission or form ID"
                                                : "Event, target, actor or ID"
                                            : "Search by name or ID"
                                }
                                value={q}
                                maxLength={200}
                                onChange={(e) => {
                                    query(e.target.value);
                                    if (paged) {
                                        turn(1);
                                        rows([]);
                                        windowChanged(null);
                                    }
                                }}
                            />
                            {paged && (
                                <>
                                    <label>
                                        Sort by
                                        <select
                                            value={sort}
                                            onChange={(e) => {
                                                order(e.target.value);
                                                turn(1);
                                                rows([]);
                                                windowChanged(null);
                                            }}
                                        >
                                            <option value="recent">
                                                {kind === "members"
                                                    ? "Newest accounts"
                                                    : records
                                                      ? "Newest first"
                                                      : "Recently updated"}
                                            </option>
                                            {records ? (
                                                <option value="oldest">
                                                    Oldest first
                                                </option>
                                            ) : (
                                                <option value="name">
                                                    Name
                                                </option>
                                            )}
                                        </select>
                                    </label>
                                    {!records && kind !== "members" && (
                                        <label>
                                            Filter by language
                                            <select
                                                value={language}
                                                onChange={(e) => {
                                                    filterLanguage(
                                                        e.target.value,
                                                    );
                                                    turn(1);
                                                    rows([]);
                                                    windowChanged(null);
                                                }}
                                            >
                                                <option value="">
                                                    All languages
                                                </option>
                                                <option value="en">
                                                    English
                                                </option>
                                                <option value="am">አማርኛ</option>
                                            </select>
                                        </label>
                                    )}
                                </>
                            )}
                            <small role="status">
                                {paged
                                    ? windowInfo
                                        ? windowInfo.total === 1
                                            ? "1 result"
                                            : windowInfo.total + " results"
                                        : "Loading…"
                                    : filtered.length + " results"}
                            </small>
                            {paged && windowInfo && (
                                <Pager info={windowInfo} onPage={turn} />
                            )}
                        </div>
                        {(!paged || windowInfo) && !filtered.length && !msg && (
                            <div className="empty">
                                <Icon />
                                <h2>
                                    {q
                                        ? "No matches"
                                        : "No " +
                                          title(kind).toLowerCase() +
                                          " yet"}
                                </h2>
                                {normal && edit
                                    ? "Create your first draft to get started."
                                    : ""}
                            </div>
                        )}
                        {filtered.map((x, i) => {
                            const live = history.entries?.[x.id],
                                path = base + kind + "/" + x.id;
                            if (kind === "media")
                                return (
                                    <article key={x.id}>
                                        {x.state === "ready" &&
                                            x.mime.startsWith("image/") && (
                                                <img
                                                    width={86}
                                                    src={
                                                        "/media/" +
                                                        x.id +
                                                        "/" +
                                                        x.variants[0].file
                                                    }
                                                />
                                            )}
                                        <strong>{x.name}</strong>
                                        {x.state}{" "}
                                        {x.state === "failed" && x.failed_step}{" "}
                                        · {Math.ceil(x.bytes / 1024)} KiB ·{" "}
                                        {x.usage_count} drafts ·{" "}
                                        {x.metadata.folder}{" "}
                                        {x.metadata.tags?.join(", ")}
                                        {edit && x.state === "ready" && (
                                            <button
                                                onClick={() =>
                                                    show({ metadata: x, path })
                                                }
                                            >
                                                Edit details
                                            </button>
                                        )}
                                        {x.variants
                                            .map((v: Data) => v.width)
                                            .join(" / ")}{" "}
                                        <button
                                            onClick={() =>
                                                api(path + "/usage")
                                                    .then((usage) =>
                                                        show({
                                                            usage,
                                                            asset: x,
                                                            path,
                                                        }),
                                                    )
                                                    .catch(alert)
                                            }
                                        >
                                            Used on
                                        </button>
                                        {edit && (
                                            <button
                                                onClick={() =>
                                                    attempt(() =>
                                                        api(
                                                            path +
                                                                (x.state ===
                                                                "failed"
                                                                    ? "/retry"
                                                                    : "/archive"),
                                                            "POST",
                                                        ),
                                                    )
                                                }
                                            >
                                                {x.state === "failed"
                                                    ? "Retry"
                                                    : "Archive"}
                                            </button>
                                        )}
                                    </article>
                                );
                            if (kind === "members")
                                return (
                                    <article key={x.staff}>
                                        {x.email} · {x.role}
                                        {x.also_editor ? " + Editor" : ""}
                                        {brand.role === "Owner" &&
                                            x.role === "Administrator" &&
                                            !x.suspended && (
                                                <details>
                                                    <summary>
                                                        Transfer workspace
                                                        ownership
                                                    </summary>
                                                    <p>
                                                        All brands in this
                                                        workspace will transfer
                                                        if this administrator
                                                        accepts within 24 hours.
                                                        Your access will end.
                                                        This replaces any prior
                                                        offer.
                                                    </p>
                                                    <form
                                                        onSubmit={(e) => {
                                                            e.preventDefault();
                                                            const password =
                                                                new FormData(
                                                                    e.currentTarget,
                                                                ).get(
                                                                    "password",
                                                                );
                                                            e.currentTarget.reset();
                                                            attempt(() =>
                                                                api(
                                                                    base +
                                                                        "ownership",
                                                                    "PUT",
                                                                    {
                                                                        recipient:
                                                                            x.staff,
                                                                        password,
                                                                    },
                                                                ),
                                                            );
                                                        }}
                                                    >
                                                        <label>
                                                            Confirm owner
                                                            password
                                                            <input
                                                                type="password"
                                                                autoComplete="current-password"
                                                                name="password"
                                                                required
                                                            />
                                                        </label>
                                                        <button>
                                                            Offer ownership
                                                        </button>
                                                    </form>
                                                </details>
                                            )}{" "}
                                        {x.suspended ? " · Suspended" : ""}
                                        {x.staff !== session.user.id &&
                                            (brand.role === "Owner" ||
                                                (!x.inbox &&
                                                    x.role !==
                                                        "Administrator")) && (
                                                <>
                                                    <form
                                                        className="bar"
                                                        onSubmit={(e) => {
                                                            e.preventDefault();
                                                            const f =
                                                                new FormData(
                                                                    e.currentTarget,
                                                                );
                                                            attempt(() =>
                                                                api(
                                                                    base +
                                                                        "members/" +
                                                                        x.staff,
                                                                    "PATCH",
                                                                    {
                                                                        role: f.get(
                                                                            "role",
                                                                        ),
                                                                        also_editor:
                                                                            f.has(
                                                                                "also_editor",
                                                                            ),
                                                                        integration_access:
                                                                            f.has(
                                                                                "integration_access",
                                                                            ),
                                                                        inbox: f.has(
                                                                            "inbox",
                                                                        ),
                                                                        status: f.has(
                                                                            "suspended",
                                                                        )
                                                                            ? "suspended"
                                                                            : "active",
                                                                    },
                                                                    '"v' +
                                                                        x.version +
                                                                        '"',
                                                                ),
                                                            );
                                                        }}
                                                    >
                                                        <select
                                                            aria-label={
                                                                "Role for " +
                                                                x.email
                                                            }
                                                            name="role"
                                                            defaultValue={
                                                                x.role
                                                            }
                                                        >
                                                            {[
                                                                "Viewer",
                                                                "Editor",
                                                                "Publisher",
                                                                ...(brand.role ===
                                                                "Owner"
                                                                    ? [
                                                                          "Administrator",
                                                                      ]
                                                                    : []),
                                                            ].map((v) => (
                                                                <option key={v}>
                                                                    {v}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        {brand.role ===
                                                            "Owner" && (
                                                            <label>
                                                                <input
                                                                    type="checkbox"
                                                                    name="inbox"
                                                                    defaultChecked={
                                                                        x.inbox
                                                                    }
                                                                />
                                                                Read inbox
                                                            </label>
                                                        )}
                                                        <label>
                                                            <input
                                                                type="checkbox"
                                                                name="suspended"
                                                                defaultChecked={
                                                                    x.suspended
                                                                }
                                                            />
                                                            Suspend
                                                        </label>
                                                        <label>
                                                            <input
                                                                type="checkbox"
                                                                name="also_editor"
                                                                defaultChecked={
                                                                    x.also_editor
                                                                }
                                                            />{" "}
                                                            Publisher may also
                                                            edit
                                                        </label>
                                                        {brand.role ===
                                                            "Owner" && (
                                                            <label>
                                                                <input
                                                                    type="checkbox"
                                                                    name="integration_access"
                                                                    defaultChecked={
                                                                        x.integration_access
                                                                    }
                                                                />{" "}
                                                                Administrator
                                                                may manage
                                                                integrations
                                                            </label>
                                                        )}
                                                        <button>
                                                            Update access
                                                        </button>
                                                    </form>
                                                    <button
                                                        onClick={() =>
                                                            confirm(
                                                                "Revoke access for " +
                                                                    x.email +
                                                                    "?",
                                                            ) &&
                                                            attempt(() =>
                                                                api(
                                                                    base +
                                                                        "members/" +
                                                                        x.staff,
                                                                    "DELETE",
                                                                ),
                                                            )
                                                        }
                                                    >
                                                        Revoke
                                                    </button>
                                                </>
                                            )}
                                    </article>
                                );
                            if (kind === "releases")
                                return (
                                    <article key={x.id}>
                                        <strong>{x.created_at}</strong>
                                        {x.id === history.live ? "Live" : x.id}
                                        {publish && (
                                            <button
                                                onClick={() =>
                                                    confirm(
                                                        "Restore this entire brand release?",
                                                    ) &&
                                                    attempt(() =>
                                                        api(
                                                            base +
                                                                "releases/rollbacks",
                                                            "POST",
                                                            {
                                                                release_id:
                                                                    x.id,
                                                                base_release_id:
                                                                    history.live,
                                                            },
                                                        ),
                                                    )
                                                }
                                            >
                                                Restore brand
                                            </button>
                                        )}
                                    </article>
                                );
                            if (["audit-events", "submissions"].includes(kind))
                                return (
                                    <article key={i}>
                                        <pre>{JSON.stringify(x, null, 2)}</pre>
                                    </article>
                                );
                            return (
                                <article key={x.id}>
                                    <Icon />
                                    <strong>
                                        {x.name}
                                        <small>
                                            {x.slug ||
                                                x.document.locales?.join(
                                                    " · ",
                                                )}{" "}
                                            · Draft v{x.version}
                                        </small>
                                    </strong>
                                    <span
                                        className={
                                            "tag " + (live ? "live" : "")
                                        }
                                    >
                                        {kind === "pages" && x.disabled
                                            ? "Delivery disabled"
                                            : live
                                              ? (live.pinned
                                                    ? "Pinned"
                                                    : live.version === x.version
                                                      ? "Published"
                                                      : "Draft changes") +
                                                " · v" +
                                                live.version
                                              : "Draft"}
                                    </span>
                                    {live?.pinned && (
                                        <details>
                                            <summary>Pinned revisions</summary>
                                            <PinnedVersions entry={live} />
                                        </details>
                                    )}
                                    {live &&
                                        !x.disabled &&
                                        ["modules", "pages"].includes(kind) && (
                                            <button
                                                onClick={() =>
                                                    show({ embed: x })
                                                }
                                            >
                                                Embed
                                            </button>
                                        )}
                                    {(live ||
                                        (canEdit && kind !== "pages")) && (
                                        <button
                                            onClick={() =>
                                                show({
                                                    versions: true,
                                                    current: x,
                                                    path,
                                                })
                                            }
                                        >
                                            Versions
                                        </button>
                                    )}
                                    {normal && edit && (
                                        <button
                                            onClick={() => show({ copy: x })}
                                        >
                                            Duplicate
                                        </button>
                                    )}
                                    {kind === "pages" && edit && (
                                        <button
                                            onClick={() =>
                                                create(
                                                    "templates",
                                                    x.name + " template",
                                                    copy(x.document),
                                                )
                                            }
                                        >
                                            Save template
                                        </button>
                                    )}
                                    {kind === "templates" && edit && live && (
                                        <button
                                            onClick={() =>
                                                attempt(async () => {
                                                    const item = await api(
                                                        base + "pages",
                                                        "POST",
                                                        {
                                                            title:
                                                                x.name +
                                                                " copy",
                                                            template_id: x.id,
                                                            template_version_id:
                                                                live.revision,
                                                        },
                                                    );
                                                    go("pages");
                                                    open(item);
                                                })
                                            }
                                        >
                                            Apply version {live.version}
                                        </button>
                                    )}
                                    {publish &&
                                        live &&
                                        normal &&
                                        kind !== "pages" && (
                                            <button
                                                onClick={() =>
                                                    review(x, "archive")
                                                }
                                            >
                                                Withdraw
                                            </button>
                                        )}
                                    {publish && live && kind === "pages" && (
                                        <>
                                            <button
                                                onClick={() =>
                                                    show({
                                                        rollback: x,
                                                        path,
                                                        liveRevision:
                                                            live.revision,
                                                    })
                                                }
                                            >
                                                Rollback
                                            </button>
                                            <button
                                                onClick={() =>
                                                    review(x, "archive")
                                                }
                                            >
                                                Withdraw
                                            </button>
                                        </>
                                    )}
                                    <button onClick={() => open(x)}>
                                        Open <ChevronRight />
                                    </button>
                                </article>
                            );
                        })}
                    </>
                )}
            </main>
            {dialog && (
                <dialog
                    ref={(el) => {
                        if (!el) return;
                        const heading = el.querySelector("h2");
                        if (heading) {
                            heading.id = "studio-dialog-title";
                            el.setAttribute("aria-labelledby", heading.id);
                        } else {
                            el.removeAttribute("aria-labelledby");
                            el.setAttribute("aria-label", title(kind));
                        }
                        if (!el.open) el.showModal();
                    }}
                    onCancel={() => show(null)}
                >
                    <button className="close" onClick={() => show(null)}>
                        Close
                    </button>
                    {dialog.review && (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const v = new FormData(e.currentTarget),
                                    date = v.get("due");
                                const { requested_version, impact_token } =
                                    dialog.review;
                                attempt(async () => {
                                    await api(
                                        dialog.path + "/" + dialog.action,
                                        "POST",
                                        {
                                            requested_version,
                                            impact_token,
                                            reason:
                                                v.get("reason") || undefined,
                                            release_id: dialog.release_id,
                                            restore_delivery:
                                                v.has("restore_delivery"),
                                            rejoin: v.has("rejoin"),
                                            preview_grant:
                                                dialog.preview?.grant_id,
                                            scheduled_at: date
                                                ? new Date(
                                                      date + "+03:00",
                                                  ).toISOString()
                                                : null,
                                        },
                                    );
                                    go("releases");
                                });
                            }}
                        >
                            <h2>
                                {dialog.item.name} · v
                                {dialog.restore?.version ??
                                    dialog.review.requested_version}
                            </h2>
                            <p>
                                {brand.name} · {dialog.action}
                            </p>
                            {dialog.restore && (
                                <PinnedVersions entry={dialog.restore} />
                            )}
                            <p>Affected resources</p>
                            <ul>
                                {dialog.review.affected.map(
                                    (a: string, i: number) => (
                                        <li key={i}>{a}</li>
                                    ),
                                )}
                            </ul>
                            <details>
                                <summary>Current live document</summary>
                                <pre>
                                    {JSON.stringify(
                                        dialog.review.previous,
                                        null,
                                        2,
                                    )}
                                </pre>
                            </details>
                            <details>
                                <summary>
                                    {dialog.restore
                                        ? "Page to restore"
                                        : "Draft"}
                                </summary>
                                <pre>
                                    {JSON.stringify(
                                        dialog.restore?.document ??
                                            dialog.item.document,
                                        null,
                                        2,
                                    )}
                                </pre>
                            </details>
                            {dialog.review.requires_reason &&
                                dialog.action === "publications" && (
                                    <label>
                                        Explain the urgent notice or device
                                        restriction on legal content (internal)
                                        <textarea
                                            name="reason"
                                            required
                                            maxLength={500}
                                        />
                                    </label>
                                )}
                            {dialog.review.disabled &&
                                dialog.action === "publications" && (
                                    <label>
                                        <input
                                            name="restore_delivery"
                                            type="checkbox"
                                            required
                                        />
                                        Restore delivery at this page’s existing
                                        public and embed addresses when this
                                        version publishes. Disabled placements
                                        stay disabled.
                                    </label>
                                )}
                            {dialog.review.pinned &&
                                dialog.action === "publications" && (
                                    <fieldset>
                                        <legend>Resume shared updates</legend>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                api(
                                                    dialog.path + "/previews",
                                                    "POST",
                                                    { rejoin: true },
                                                )
                                                    .then((preview) =>
                                                        show(
                                                            (
                                                                current: Data | null,
                                                            ) =>
                                                                current ===
                                                                dialog
                                                                    ? {
                                                                          ...dialog,
                                                                          preview,
                                                                      }
                                                                    : current,
                                                        ),
                                                    )
                                                    .catch(alert)
                                            }
                                        >
                                            Prepare private review
                                        </button>
                                        {dialog.preview && (
                                            <>
                                                <p>
                                                    Draft v
                                                    {
                                                        dialog.preview.review
                                                            .version
                                                    }{" "}
                                                    · Release{" "}
                                                    {dialog.preview.review.base}
                                                </p>
                                                <ul>
                                                    {dialog.preview.review.bindings.map(
                                                        (item: Data) => (
                                                            <li
                                                                key={
                                                                    item.revision
                                                                }
                                                            >
                                                                {item.kind} ·{" "}
                                                                {item.name} ·{" "}
                                                                {item.revision}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                                <a
                                                    href={dialog.preview.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                >
                                                    Open private preview
                                                </a>
                                            </>
                                        )}
                                        <label>
                                            <input
                                                key={dialog.preview?.grant_id}
                                                type="checkbox"
                                                name="rejoin"
                                                required
                                            />
                                            I reviewed the preview and want to
                                            rejoin current shared dependencies
                                        </label>
                                    </fieldset>
                                )}
                            {dialog.action === "publications" && (
                                <label>
                                    Schedule in Addis Ababa or leave empty to
                                    publish now
                                    <input type="datetime-local" name="due" />
                                </label>
                            )}
                            <button className="primary">
                                Confirm{" "}
                                {dialog.action === "publications"
                                    ? "publication"
                                    : dialog.action === "archive"
                                      ? "withdrawal"
                                      : "rollback"}
                            </button>
                        </form>
                    )}
                    {dialog.versions && (
                        <>
                            <h2>Publication history</h2>

                            {kind !== "pages" && canEdit && (
                                <>
                                    <p>
                                        Restoration replaces only the private
                                        content of {dialog.current.name}. Name,
                                        public ID, delivery settings and already
                                        scheduled releases stay unchanged.
                                        Review pending jobs separately before
                                        publishing.
                                    </p>
                                    <details>
                                        <summary>
                                            Current draft v
                                            {dialog.current.version}
                                        </summary>
                                        <pre>
                                            {JSON.stringify(
                                                dialog.current.document,
                                                null,
                                                2,
                                            )}
                                        </pre>
                                    </details>
                                </>
                            )}
                            <Choices
                                path={dialog.path + "/revisions"}
                                title="versions"
                            >
                                {(items: Data[]) =>
                                    items.map((v: Data) => (
                                        <details key={v.release}>
                                            <summary>
                                                {v.at} · Draft v
                                                {v.entry.version}
                                            </summary>
                                            <pre>
                                                {JSON.stringify(
                                                    v.entry.document,
                                                    null,
                                                    2,
                                                )}
                                            </pre>
                                            {kind !== "pages" && canEdit && (
                                                <button
                                                    onClick={() => {
                                                        if (
                                                            !confirm(
                                                                "Replace private draft v" +
                                                                    dialog
                                                                        .current
                                                                        .version +
                                                                    " with the selected content from v" +
                                                                    v.entry
                                                                        .version +
                                                                    "?",
                                                            )
                                                        )
                                                            return;
                                                        attempt(async () => {
                                                            const restored =
                                                                await api(
                                                                    dialog.path +
                                                                        "/restore-draft",
                                                                    "POST",
                                                                    {
                                                                        release:
                                                                            v.release,
                                                                        review_token:
                                                                            v.review_token,
                                                                        replace_draft: true,
                                                                    },
                                                                    dialog
                                                                        .current
                                                                        .etag,
                                                                );
                                                            open(restored);
                                                        });
                                                    }}
                                                >
                                                    Restore as private draft
                                                </button>
                                            )}
                                        </details>
                                    ))
                                }
                            </Choices>
                        </>
                    )}
                    {dialog.usage && (
                        <>
                            <h2>{dialog.asset.name}</h2>
                            <h3>Direct draft uses</h3>
                            {Object.values(dialog.usage.drafts).map(
                                (d: any, i) => (
                                    <p key={i}>
                                        {d.kind} · {d.name} v{d.version}
                                    </p>
                                ),
                            )}
                            <h3>Indirect draft uses</h3>
                            <p>
                                Shared modules, pins and footers. Replacement
                                edits only the direct references above.
                            </p>
                            {Object.values(dialog.usage.indirect).map(
                                (d: any, i) => (
                                    <p key={i}>
                                        {d.kind} · {d.name} v{d.version}
                                    </p>
                                ),
                            )}
                            <h3>Published uses</h3>
                            <p>{dialog.usage.live.join(", ") || "None"}</p>
                            {edit && (
                                <Choices
                                    path={base + "media"}
                                    title="replacements"
                                >
                                    {(items: Data[]) => (
                                        <Select
                                            title="Replace linked drafts with"
                                            items={items.filter(
                                                (m: Data) =>
                                                    m.id !== dialog.asset.id &&
                                                    m.mime ===
                                                        dialog.asset.mime &&
                                                    m.state === "ready",
                                            )}
                                            onChange={(replacement: string) => {
                                                if (
                                                    replacement &&
                                                    confirm(
                                                        "Update direct draft uses? Live releases will keep their existing files.",
                                                    )
                                                )
                                                    attempt(() =>
                                                        api(
                                                            dialog.path +
                                                                "/usage",
                                                            "POST",
                                                            {
                                                                replacement,
                                                                token: dialog
                                                                    .usage
                                                                    .token,
                                                            },
                                                        ),
                                                    );
                                            }}
                                        />
                                    )}
                                </Choices>
                            )}
                        </>
                    )}
                    {dialog.metadata && (
                        <MediaMetadata
                            asset={dialog.metadata}
                            path={dialog.path}
                            save={attempt}
                        />
                    )}
                    {dialog.brand && <NewBrand session={session} />}
                    {dialog.copy && kind === "pages" && (
                        <PageCopy
                            source={dialog.copy}
                            brands={session.brands}
                            done={(target: string) =>
                                go(
                                    "pages",
                                    session.brands.find(
                                        (b: Data) => b.id === target,
                                    ),
                                )
                            }
                        />
                    )}
                    {(dialog.new || (dialog.copy && kind !== "pages")) && (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const f = new FormData(e.currentTarget),
                                    name = String(f.get("name"));
                                create(
                                    kind,
                                    name,
                                    dialog.copy
                                        ? copy(dialog.copy.document)
                                        : blank(
                                              kind,
                                              name,
                                              String(f.get("type")),
                                              context.settings?.default_locale,
                                          ),
                                );
                            }}
                        >
                            <h2>
                                {dialog.copy
                                    ? "Independent copy"
                                    : "Create draft"}
                            </h2>
                            <label>
                                Name
                                <input
                                    name="name"
                                    required
                                    defaultValue={
                                        dialog.copy
                                            ? dialog.copy.name + " copy"
                                            : ""
                                    }
                                />
                            </label>
                            {kind === "pages" && !dialog.copy && (
                                <label>
                                    Starting layout
                                    <select name="type">
                                        <option value="">Blank</option>
                                        <option value="home">
                                            Reference homepage · unpublished
                                            layout
                                        </option>
                                    </select>
                                </label>
                            )}
                            {kind === "modules" && !dialog.copy && (
                                <label>
                                    Family
                                    <select name="type">
                                        {modules.map((m) => (
                                            <option
                                                key={m.id}
                                                value={m.type_key}
                                            >
                                                {m.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {kind === "datasets" && !dialog.copy && (
                                <label>
                                    Record type
                                    <select name="type">
                                        <option>leaderboard</option>
                                        <option>results</option>
                                        <option>agents</option>
                                    </select>
                                </label>
                            )}
                            <button className="primary">Create draft</button>
                        </form>
                    )}
                    {dialog.embed && (
                        <Embed
                            item={dialog.embed}
                            origin={origin}
                            settings={context.settings}
                        />
                    )}
                    {dialog.rollback && (
                        <>
                            <h2>Pin a previous page</h2>
                            <p>
                                Choose a release containing this page. Future
                                shared updates will skip the page until you
                                rejoin.
                            </p>
                            <Choices
                                path={dialog.path + "/revisions"}
                                title="versions"
                            >
                                {(items: Data[]) =>
                                    items
                                        .filter(
                                            (v) =>
                                                v.entry.revision !==
                                                dialog.liveRevision,
                                        )
                                        .map((h: Data) => (
                                            <button
                                                key={h.entry.revision}
                                                onClick={() =>
                                                    review(
                                                        dialog.rollback,
                                                        "rollbacks",
                                                        h.release,
                                                        h.entry,
                                                    )
                                                }
                                            >
                                                v{h.entry.version} ·{" "}
                                                {new Date(
                                                    h.at,
                                                ).toLocaleString()}{" "}
                                                · {h.entry.revision}
                                            </button>
                                        ))
                                }
                            </Choices>
                        </>
                    )}
                </dialog>
            )}
        </div>
    );
}
function Embed({ item, origin, settings }: Data) {
    const [lang, set] = useState(
            item.document.default_locale ?? settings.default_locale,
        ),
        page = item.kind === "pages";
    const url =
        origin + "/embed/" + item.kind + "/" + item.id + "?locale=" + lang;
    const direct = page ? origin + "/p/" + item.id + "?locale=" + lang : url;
    const code =
        "<div data-modular-cms data-" +
        (page ? "page" : "module") +
        '-id="' +
        item.id +
        '" data-locale="' +
        lang +
        '"><a href="' +
        direct +
        '">Open ' +
        (page ? "page" : "module") +
        '</a></div>\n<script defer src="' +
        origin +
        '/embed/v1/loader.js"></script>';
    return (
        <>
            <h2>Embed {item.name}</h2>
            <Select
                title="Language"
                value={lang}
                items={["en", "am"]}
                onChange={set}
            />
            <a href={direct} target="_blank" rel="noopener">
                Open published content
            </a>
            <label>
                Automatic height
                <textarea
                    aria-label="Automatic height"
                    readOnly
                    rows={6}
                    value={code}
                />
            </label>
            <label>
                Plain iframe
                <textarea
                    readOnly
                    value={
                        '<iframe title="Content" width="100%" height="600" src="' +
                        url +
                        '"></iframe>'
                    }
                />
            </label>
            <p>
                Allow the host origin under Staff & domains. Install the script
                once.
            </p>
        </>
    );
}
const root = createRoot(document.getElementById("root")!);
async function start() {
    if (location.pathname.startsWith("/admin/reset/"))
        return root.render(<Login />);
    if (location.pathname === "/admin/invite")
        return root.render(<Access mode="invite" />);
    const status = await api("mfa");
    if (status.required && !status.verified)
        return root.render(
            <Access mode={status.enrolled ? "challenge" : "setup"} />,
        );
    if (
        !status.paused &&
        location.pathname === "/admin/enroll" &&
        !status.enrolled
    )
        return root.render(<Access mode="setup" />);
    if (
        !status.paused &&
        location.pathname === "/admin/replace-authenticator" &&
        status.enrolled
    )
        return root.render(<Access mode="replace" />);
    if (location.pathname === "/admin/profile")
        return root.render(<Access mode="profile" />);
    const session = await api("session");
    const requested = location.pathname.match(
        /^\/admin\/brands\/([^/]+)(?:\/([^/]+))?/,
    );
    if (requested) {
        const selected = session.brands.find(
            (b: Data) => b.id === requested[1],
        );
        const section = requested[2];
        const unavailable =
            !selected ||
            (section === "members" &&
                !["Owner", "Administrator"].includes(selected.role)) ||
            (section === "audit-events" && selected.role === "Viewer") ||
            (section === "submissions" && !selected.inbox);
        if (unavailable)
            return root.render(
                <main className="login">
                    <div role="alert">
                        <h1>Brand or section unavailable</h1>
                        <p>
                            Check the link or ask your workspace owner for
                            access.
                        </p>
                        <a href="/admin">Return to studio</a>
                    </div>
                </main>,
            );
    }
    if (session.user.preferences.reduce_motion)
        document.documentElement.classList.add("reduce-motion");
    root.render(<Studio session={session} />);
}
start().catch(() => root.render(<Login />));
