import { useState, type FormEvent } from "react";
import { api, label, type Data } from "./model";
import { accountUrl } from "./account-context";

export function BrandArchive({ base }: { base: string }) {
    const [plan, review] = useState<Data>();
    const [error, report] = useState("");
    const [busy, working] = useState(false);
    async function inspect() {
        working(true);
        report("");
        try {
            review(await api(base + "archive-review"));
        } catch (e: any) {
            report(e.message);
        } finally {
            working(false);
        }
    }
    async function archive(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (busy || !plan) return;
        const fields = new FormData(e.currentTarget);
        e.currentTarget.reset();
        working(true);
        report("");
        try {
            await api(base + "archive", "POST", {
                review_token: plan.review_token,
                password: fields.get("password"),
                withdrawal: fields.get("withdrawal"),
                cancel_pending: fields.has("cancel_pending"),
            });
            location.replace(accountUrl("/admin"));
        } catch (err: any) {
            if (err.status === 409) review(undefined);
            report(err.message);
            working(false);
        }
    }
    return (
        <section className="brand-lifecycle">
            <h2>Archive brand</h2>
            {error && <p role="alert">{error}</p>}
            {!plan ? (
                <button disabled={busy} onClick={inspect}>
                    Review withdrawal
                </button>
            ) : (
                <form onSubmit={archive}>
                    <h3>Withdraw {plan.name}</h3>
                    <p>Published resources ({plan.resources.length})</p>
                    <ul>
                        {plan.resources.map((item: Data) => (
                            <li key={item.id}>
                                {item.name} · {label(item.kind)} · {item.id}
                            </li>
                        ))}
                    </ul>
                    <p>Active placements ({plan.placements.length})</p>
                    <ul>
                        {plan.placements.map((p: Data) => (
                            <li key={p.id}>
                                {p.origin} · {p.key}
                            </li>
                        ))}
                    </ul>
                    <p>Pending jobs ({plan.jobs.length})</p>
                    <ul>
                        {plan.jobs.map((j: Data) => (
                            <li key={j.id}>
                                {j.name} · {label(j.action)} ·{" "}
                                {j.due
                                    ? new Date(j.due).toLocaleString()
                                    : "Queued"}{" "}
                                · {j.id}
                            </li>
                        ))}
                    </ul>
                    <p>
                        Drafts, media, history and audit records stay in
                        storage. Staff access, invitations, previews, domains
                        and integrations will be deactivated. Previously cached
                        files may persist outside the CMS.
                    </p>
                    <label>
                        <input
                            required
                            name="withdrawal"
                            type="checkbox"
                            value="unavailable"
                        />{" "}
                        Make all public links, downloads and embeds unavailable
                    </label>
                    <label>
                        <input required name="cancel_pending" type="checkbox" />{" "}
                        Cancel all pending and scheduled publications
                    </label>
                    <label>
                        Owner password
                        <input
                            type="password"
                            name="password"
                            required
                            autoComplete="current-password"
                        />
                    </label>
                    <div className="bar">
                        <button disabled={busy}>Withdraw and archive</button>
                        <button
                            disabled={busy}
                            type="button"
                            onClick={() => {
                                report("");
                                review(undefined);
                            }}
                        >
                            Keep brand active
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}

export function ArchivedBrands({ brands }: { brands: Data[] }) {
    const [error, report] = useState("");
    const [busy, working] = useState(false);
    async function restore(e: FormEvent<HTMLFormElement>, brand: Data) {
        e.preventDefault();
        if (busy) return;
        const password = new FormData(e.currentTarget).get("password");
        e.currentTarget.reset();
        report("");
        working(true);
        const path = "brands/" + brand.id + "/";
        try {
            await api(path + "restore", "POST", {
                version: brand.version,
                password,
            });
            location.replace(accountUrl("/admin/" + path + "overview"));
        } catch (err: any) {
            report(err.message);
            working(false);
        }
    }
    return (
        <details className="brand-lifecycle">
            <summary>Archived brands ({brands.length})</summary>
            <p>
                Restoration opens the drafts for owner review. Public delivery,
                staff, hosts and integrations remain inactive.
            </p>
            {error && <p role="alert">{error}</p>}
            {brands.map((brand) => (
                <form key={brand.id} onSubmit={(e) => restore(e, brand)}>
                    <h3>
                        {brand.workspace_name} / {brand.name}
                    </h3>
                    <p>
                        Archived {new Date(brand.archived_at).toLocaleString()}
                    </p>
                    <label>
                        Owner password
                        <input
                            required
                            type="password"
                            name="password"
                            autoComplete="current-password"
                        />
                    </label>
                    <button disabled={busy}>Restore drafts</button>
                </form>
            ))}
        </details>
    );
}
