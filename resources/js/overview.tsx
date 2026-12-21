import { useEffect, useState } from "react";
import { api, label, type Data } from "./model";

export function Overview({ base, admin, go }: Data) {
    const [overview, setOverview] = useState<Data>();
    const [error, setError] = useState("");
    const [run, refresh] = useState(0);
    const [cursor, after] = useState("");
    const [pending, loading] = useState(true);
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
    return (
        <section className="brand-overview" aria-busy={pending}>
            <div className="heading">
                <h1>Brand setup</h1>
                <button
                    disabled={pending}
                    onClick={() => {
                        after("");
                        setOverview(undefined);
                        refresh(run + 1);
                    }}
                >
                    Check again
                </button>
            </div>
            {error && <p role="alert">{error}</p>}
            {d && (
                <>
                    <p>
                        {d.release
                            ? "Live release " + d.release
                            : "No live release"}
                    </p>
                    <div className="setup-grid">
                        <div>
                            <h2>Languages</h2>
                            <p>
                                {d.locales.join(", ")} · Default{" "}
                                {d.default_locale}
                            </p>
                            <p>
                                {d.settings_current
                                    ? "Brand settings published"
                                    : "Brand settings have unpublished changes"}
                            </p>
                            <button onClick={() => go("settings")}>
                                Review theme
                            </button>
                        </div>
                        <div>
                            <h2>Embed domains</h2>
                            {d.hosts.length ? (
                                <ul>
                                    {d.hosts.map((host: string) => (
                                        <li key={host}>{host}</li>
                                    ))}
                                </ul>
                            ) : (
                                <p>
                                    No external hosts allowed. Add an origin
                                    before embedding on another site.
                                </p>
                            )}
                            {admin ? (
                                <button onClick={() => go("members")}>
                                    Manage domains
                                </button>
                            ) : (
                                <p>
                                    Ask an administrator to review the host
                                    policy.
                                </p>
                            )}
                        </div>
                        <div>
                            <h2>Destinations</h2>
                            <p>
                                {d.destinations
                                    ? d.destinations + " configured"
                                    : "No brand destinations configured"}
                            </p>
                            <p>
                                {d.destinations_current
                                    ? "Published"
                                    : "Review required before use"}
                            </p>
                            <button onClick={() => go("destinations")}>
                                Review links
                            </button>
                        </div>
                        <div>
                            <h2>Default footer</h2>
                            <p>
                                {d.default_footer?.published
                                    ? d.default_footer.name
                                    : d.default_footer
                                      ? "Publish the selected footer."
                                      : "No default selected. Pages using the brand footer need one."}
                            </p>
                            <button onClick={() => go("footers")}>
                                Review footers
                            </button>
                        </div>
                    </div>
                    <h2>Draft checks</h2>
                    <p>
                        Checks use current published dependencies. Review link
                        targets, translation quality, provider agreements and
                        allowed domains separately. Run the release review
                        before publishing.
                    </p>
                    {!d.pages && (
                        <button onClick={() => go("pages")}>
                            Start your first page
                        </button>
                    )}
                    {d.items.map((item: Data) => (
                        <div key={item.id} className="draft-check">
                            <h3>{item.name}</h3>
                            <small>
                                {label(item.kind)} · Draft v{item.version} ·{" "}
                                {item.live_version
                                    ? (item.pinned ? "Pinned" : "Published") +
                                      " v" +
                                      item.live_version
                                    : "Unpublished"}
                            </small>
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
                            <button
                                onClick={() =>
                                    go(item.kind, undefined, item.name)
                                }
                            >
                                Find in {item.kind}
                            </button>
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
                </>
            )}
            {pending && <p role="status">Checking drafts…</p>}
        </section>
    );
}
