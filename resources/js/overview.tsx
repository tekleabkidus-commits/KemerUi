import { useEffect, useState } from "react";
import {
    ArrowRight,
    CheckCircle2,
    CircleDashed,
    Files,
    Layers,
    Plus,
    RefreshCw,
} from "lucide-react";
import { api, label, type Data } from "./model";

function Ready({ done }: { done: boolean }) {
    return done ? (
        <CheckCircle2 aria-label="Ready" />
    ) : (
        <CircleDashed className="todo" aria-label="Still to do" />
    );
}
export function Overview({ base, admin, go, brand, edit, create, open }: Data) {
    const [overview, setOverview] = useState<Data>();
    const [recent, setRecent] = useState<Data[]>([]);
    const [recentPending, setRecentPending] = useState(true);
    const [recentError, setRecentError] = useState("");
    const [opening, setOpening] = useState("");
    const [error, setError] = useState("");
    const [run, refresh] = useState(0);
    const [cursor, after] = useState("");
    const [pending, loading] = useState(true);
    useEffect(() => {
        let current = true;
        setRecent([]);
        setRecentPending(true);
        setRecentError("");
        api(base + "pages?page=1&sort=recent&picker=1")
            .then(
                (result) => {
                    if (current) setRecent(result.items.slice(0, 6));
                },
                (e) => {
                    if (current) setRecentError(e.message);
                },
            )
            .finally(() => {
                if (current) setRecentPending(false);
            });
        return () => {
            current = false;
        };
    }, [base, run]);
    useEffect(() => {
        let current = true;
        loading(true);
        setError("");
        api(
            base +
                "overview" +
                (cursor ? "?after=" + encodeURIComponent(cursor) : ""),
        )
            .then(
                (result) => {
                    if (!current) return;
                    setOverview((old) =>
                        cursor && old && old.release === result.release
                            ? {
                                  ...result,
                                  items: [...old.items, ...result.items],
                              }
                            : result,
                    );
                    if (cursor && overview?.release !== result.release) {
                        after("");
                        setOverview(undefined);
                    }
                },
                (e) => {
                    if (current) setError(e.message);
                },
            )
            .finally(() => {
                if (current) loading(false);
            });
        return () => {
            current = false;
        };
    }, [base, run, cursor]);
    const d = overview;
    const openDraft = async (item: Data) => {
        setOpening(item.id);
        try {
            if (open) await open(item);
            else go(item.kind, undefined, item.name);
        } finally {
            setOpening("");
        }
    };
    const recheck = () => {
        after("");
        setOverview(undefined);
        refresh(run + 1);
    };
    return (
        <section
            className="brand-overview studio-dashboard"
            aria-busy={pending}
        >
            <div className="studio-page-heading">
                <div>
                    <h1>Overview</h1>
                    <p>Continue a draft, or check what the brand still needs.</p>
                </div>
                <div className="studio-overview-actions">
                    <button
                        disabled={recentPending || !!opening}
                        onClick={() =>
                            recent[0] ? openDraft(recent[0]) : go("pages")
                        }
                    >
                        <ArrowRight />
                        {opening
                            ? "Opening editor…"
                            : recent.length
                              ? "Continue editing"
                              : "View pages"}
                    </button>
                    {edit && (
                        <button className="primary" onClick={create}>
                            <Plus />
                            Create a page
                        </button>
                    )}
                </div>
            </div>
            {error && (
                <p role="alert">
                    {error} <button onClick={recheck}>Try again</button>
                </p>
            )}
            {d && (
                <>
                    <div className="studio-dashboard-columns">
                        <section className="studio-dashboard-panel">
                            <div className="studio-section-heading">
                                <h2>Pick up where you left off</h2>
                                <button onClick={() => go("pages")}>
                                    All pages <ArrowRight />
                                </button>
                            </div>
                            {recentPending && (
                                <p role="status">Loading recent pages…</p>
                            )}
                            {recentError && (
                                <p role="alert">
                                    Recent pages could not load. {recentError}
                                </p>
                            )}
                            {recent.map((item: Data) => (
                                <div
                                    className="studio-dashboard-task"
                                    key={item.id}
                                >
                                    <span className="studio-task-icon">
                                        <Files />
                                    </span>
                                    <div>
                                        <strong>{item.name}</strong>
                                        <small>
                                            {label(item.kind)} · Draft v
                                            {item.version} ·{" "}
                                            {(item.document?.locales || [])
                                                .map((lang: string) =>
                                                    lang.toUpperCase(),
                                                )
                                                .join(" / ")}
                                        </small>
                                    </div>
                                    <button
                                        disabled={!!opening}
                                        onClick={() => openDraft(item)}
                                    >
                                        {opening === item.id
                                            ? "Opening…"
                                            : "Open"}
                                    </button>
                                </div>
                            ))}
                            {!recentPending &&
                                !recentError &&
                                !recent.length && (
                                    <div className="studio-dashboard-empty">
                                        <Layers />
                                        <p>
                                            Create a page or reusable module to
                                            start your workspace.
                                        </p>
                                    </div>
                                )}
                        </section>
                        <section className="studio-dashboard-panel">
                            <div className="studio-section-heading">
                                <h2>Brand readiness</h2>
                                <button
                                    disabled={pending}
                                    onClick={recheck}
                                    aria-label="Check brand setup again"
                                >
                                    <RefreshCw />
                                </button>
                            </div>
                            <div className="studio-readiness-row">
                                <Ready done={!!d.release} />
                                <div>
                                    <strong>
                                        {d.release
                                            ? "A release is live"
                                            : "Your first release is ahead"}
                                    </strong>
                                    <small>
                                        {d.release
                                            ? "Publication history is available for review and restoration."
                                            : "Review your pages and shared dependencies before publishing."}
                                    </small>
                                </div>
                                <button onClick={() => go("releases")}>
                                    Review
                                </button>
                            </div>
                            <div className="studio-readiness-row">
                                <Ready done={d.settings_current} />
                                <div>
                                    <strong>Brand appearance</strong>
                                    <small>
                                        {d.settings_current
                                            ? "Current settings are published"
                                            : "Unpublished settings need review"}
                                    </small>
                                </div>
                                <button onClick={() => go("settings")}>
                                    Open
                                </button>
                            </div>
                            <div className="studio-readiness-row">
                                <Ready done={d.destinations > 0 && d.destinations_current} />
                                <div>
                                    <strong>Destinations</strong>
                                    <small>
                                        {d.destinations} configured ·{" "}
                                        {d.destinations_current
                                            ? "Published"
                                            : "Review required"}
                                    </small>
                                </div>
                                <button onClick={() => go("destinations")}>
                                    Open
                                </button>
                            </div>
                            <div className="studio-readiness-row">
                                <Ready done={!!d.default_footer?.published} />
                                <div>
                                    <strong>Default footer</strong>
                                    <small>
                                        {d.default_footer?.published
                                            ? d.default_footer.name
                                            : d.default_footer
                                              ? "Publish the selected footer"
                                              : "Choose a standard footer"}
                                    </small>
                                </div>
                                <button onClick={() => go("footers")}>
                                    Open
                                </button>
                            </div>
                            <div className="studio-readiness-row">
                                <Ready done={d.hosts.length > 0} />
                                <div>
                                    <strong>Embeds & domains</strong>
                                    <small>
                                        {d.hosts.length
                                            ? d.hosts.join(", ")
                                            : "No external host origins approved"}
                                    </small>
                                </div>
                                <button onClick={() => go("embeds")}>
                                    Open
                                </button>
                            </div>
                        </section>
                    </div>
                    <details className="studio-fold">
                        <summary>
                            Draft validation & translation checks ·{" "}
                            {d.items.length} reviewed
                        </summary>
                        <p>
                            Checks use the current published dependencies.
                            Review destinations, language quality and allowed
                            domains before release.
                        </p>
                        {d.items.map((item: Data) => (
                            <div key={item.id} className="draft-check">
                                <div className="studio-section-heading">
                                    <div>
                                        <h3>{item.name}</h3>
                                        <small>
                                            {label(item.kind)} · Draft v
                                            {item.version}
                                        </small>
                                    </div>
                                    <button
                                        disabled={!!opening}
                                        onClick={() => openDraft(item)}
                                    >
                                        {opening === item.id
                                            ? "Opening…"
                                            : "Open editor"}
                                    </button>
                                </div>
                                {item.issues.length > 0 ? (
                                    <ul className="setup-issues">
                                        {item.issues.map((issue: string) => (
                                            <li key={issue}>{issue}</li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p>No draft validation errors found.</p>
                                )}
                                {item.warnings.length > 0 && (
                                    <details>
                                        <summary>
                                            Translation fallbacks (
                                            {item.warnings.length})
                                        </summary>
                                        <ul>
                                            {item.warnings.map((w: string) => (
                                                <li key={w}>{w}</li>
                                            ))}
                                        </ul>
                                    </details>
                                )}
                            </div>
                        ))}
                        {d.next && (
                            <button
                                disabled={pending}
                                onClick={() => after(d.next)}
                            >
                                Check more drafts
                            </button>
                        )}
                    </details>
                </>
            )}
            {pending && <p role="status">Checking the workspace…</p>}
        </section>
    );
}
