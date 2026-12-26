import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { accountUrl } from "../account-context";
import { api, label, uid, type Data } from "../model";
import { ago } from "../zone";
import { kinds, useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { PasswordForm } from "./team";
import { Button, Card, Dialog, Loading, Pill, Problem, Toggle } from "./ui";

export const zones = (now?: string) => [
    ...new Set([
        ...(now ? [now] : []),
        "Africa/Addis_Ababa",
        ...(typeof Intl.supportedValuesOf === "function"
            ? Intl.supportedValuesOf("timeZone")
            : ["UTC", "Europe/London"]),
    ]),
];

export function BrandsPlace({ create }: { create: () => void }) {
    const { session, brand, go, can } = useStudio();
    const [chosen, choose] = useState<Data | null>(null);
    return (
        <>
            <Card
                title="Brands"
                text="Each brand has its own pages, look, team and websites."
                action={
                    session.workspaces.length > 0 && (
                        <Button kind="primary" icon={Plus} onClick={create}>
                            New brand
                        </Button>
                    )
                }
            >
                {session.brands.map((item: Data) => (
                    <div className="k-row" key={item.id}>
                        <span>
                            <strong>{item.name}</strong>
                            <small>{item.role}</small>
                        </span>
                        {item.live && <Pill tone="live">Live</Pill>}
                        {item.id === brand?.id ? (
                            <Pill>Open now</Pill>
                        ) : (
                            <Button onClick={() => go("pages", { brand: item })}>Open</Button>
                        )}
                        {["Owner", "Administrator"].includes(item.role) && (
                            <Button onClick={() => choose(item)}>Change</Button>
                        )}
                    </div>
                ))}
            </Card>
            {session.archived?.length > 0 && <ArchivedBrands brands={session.archived} />}
            {can.owner && <Workspace />}
            {chosen && <Details brand={chosen} close={() => choose(null)} />}
        </>
    );
}

function Details({ brand, close }: { brand: Data; close: () => void }) {
    const { refreshSession, say } = useStudio();
    const { busy, error, run } = useAction();
    return (
        <Dialog
            title={brand.name}
            close={close}
            foot={
                <Button type="submit" form="k-brand" kind="primary" busy={busy}>
                    Save
                </Button>
            }
        >
            <form
                id="k-brand"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void run(async () => {
                        await api(
                            "/brands/" + brand.id,
                            "PATCH",
                            { name: form.get("name"), slug: form.get("slug") },
                            '"v' + brand.version + '"',
                        );
                        await refreshSession();
                        say("The brand is saved.");
                        close();
                    });
                }}
            >
                <label>
                    Name
                    <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={80}
                        defaultValue={brand.name}
                    />
                </label>
                <label>
                    Short name for the API
                    <input
                        name="slug"
                        required
                        pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                        title="Small letters, numbers and hyphens"
                        maxLength={80}
                        defaultValue={brand.slug || ""}
                    />
                </label>
                <Problem>{error}</Problem>
            </form>
            {brand.role === "Owner" && <Archive brand={brand} />}
        </Dialog>
    );
}

/** Close a brand. Nothing is erased, but visitors stop seeing all of it. */
function Archive({ brand }: { brand: Data }) {
    const [open, show] = useState(false);
    const plan = useQuery(open ? "brands/" + brand.id + "/archive-review" : null);
    const p = plan.data;
    const line = (name: string, items: string[]) =>
        items.length > 0 && (
            <li>
                {name}: {items.join(", ")}
            </li>
        );
    return (
        <details onToggle={(event) => show(event.currentTarget.open)}>
            <summary>Close this brand</summary>
            <p>
                Every page, download and script of {brand.name} stops working, and its team loses
                access. Drafts, images and history are kept, and you can open the brand again.
            </p>
            <Problem>{plan.error}</Problem>
            {open && !p && !plan.error && <Loading />}
            {p && (
                <>
                    <ul>
                        {line(
                            "Goes offline",
                            p.resources.map((item: Data) => item.name),
                        )}
                        {line(
                            "Places on websites",
                            p.placements.map((item: Data) => item.origin + " " + item.key),
                        )}
                        {line(
                            "Planned publishing that is cancelled",
                            p.jobs.map((item: Data) => item.name),
                        )}
                    </ul>
                    <PasswordForm
                        action="Close the brand"
                        danger
                        send={async (password) => {
                            try {
                                await api("brands/" + brand.id + "/archive", "POST", {
                                    review_token: p.review_token,
                                    password,
                                    withdrawal: "unavailable",
                                    cancel_pending: true,
                                });
                            } catch (error) {
                                if ((error as Data).status === 409) plan.reload();
                                throw error;
                            }
                            location.replace(accountUrl("/admin"));
                        }}
                    />
                </>
            )}
        </details>
    );
}

export function ArchivedBrands({ brands }: { brands: Data[] }) {
    const [chosen, choose] = useState<Data | null>(null);
    return (
        <Card title="Closed brands">
            {brands.map((brand) => (
                <div className="k-row" key={brand.id}>
                    <span>
                        <strong>{brand.name}</strong>
                        <small>
                            {brand.workspace_name} · closed {ago(brand.archived_at)}
                        </small>
                    </span>
                    <Button onClick={() => choose(brand)}>Open again</Button>
                </div>
            ))}
            {chosen && (
                <Dialog
                    title={"Open " + chosen.name + " again"}
                    text="Its drafts come back. Publish the pages, invite the team and allow the websites again."
                    close={() => choose(null)}
                >
                    <PasswordForm
                        action="Open the brand"
                        send={async (password) => {
                            await api("brands/" + chosen.id + "/restore", "POST", {
                                version: chosen.version,
                                password,
                            });
                            location.replace(accountUrl("/admin/brands/" + chosen.id + "/pages"));
                        }}
                    />
                </Dialog>
            )}
        </Card>
    );
}

function Workspace() {
    const { base, workspace, refresh, say } = useStudio();
    const { busy, error, run } = useAction();
    if (!workspace.id) return <Loading />;
    const preferences = workspace.preferences || {};
    return (
        <Card title="Workspace" text="For all brands you own here.">
            <form
                key={workspace.version}
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void run(async () => {
                        await api(
                            base + "workspace",
                            "PUT",
                            {
                                name: form.get("name"),
                                preferences: {
                                    timezone: form.get("timezone"),
                                    autosave: form.has("autosave"),
                                },
                            },
                            workspace.etag,
                        );
                        refresh();
                        say("The workspace is saved.");
                    });
                }}
            >
                <label>
                    Name
                    <input name="name" required maxLength={120} defaultValue={workspace.name} />
                </label>
                <label>
                    Time zone for dates and planned publishing
                    <select name="timezone" defaultValue={preferences.timezone}>
                        {zones(preferences.timezone).map((zone) => (
                            <option key={zone} value={zone}>
                                {zone.replace(/_/g, " ")}
                            </option>
                        ))}
                    </select>
                </label>
                <Toggle
                    name="autosave"
                    defaultChecked={preferences.autosave !== false}
                    note="Off shows a Save button in the editor."
                >
                    Save by itself while editing
                </Toggle>
                <Problem>{error}</Problem>
                <Button type="submit" kind="primary" busy={busy}>
                    Save workspace
                </Button>
            </form>
        </Card>
    );
}

/** Start a brand empty, or with chosen drafts of a brand you own. */
export function NewBrand({ session }: { session: Data }) {
    const [workspace, setWorkspace] = useState(session.workspaces[0]?.id || "");
    const [source, setSource] = useState("");
    const [review, setReview] = useState<Data | null>(null);
    const [selected, select] = useState<string[]>([]);
    const [retain, setRetain] = useState(false);
    // One key for one attempt, so a repeated request cannot create two brands.
    const [attempt, setAttempt] = useState(uid);
    const { busy, error, run, setError } = useAction();
    const reset = () => {
        setReview(null);
        select([]);
        setRetain(false);
        setError("");
        setAttempt(uid());
    };
    useEffect(() => {
        if (!source) return;
        let active = true;
        api("brands/clone-review", "POST", { workspace, clone: source }).then(
            (result) => active && setReview(result),
            (reason) => active && setError(reason.message),
        );
        return () => {
            active = false;
        };
    }, [workspace, source, attempt]);
    const items: Record<string, Data> = review?.items || {};
    const ids = Object.keys(items).sort(
        (a, b) =>
            items[a].kind.localeCompare(items[b].kind) ||
            items[a].name.localeCompare(items[b].name),
    );
    const available = ids.filter((id) => !items[id].excluded);
    const links = [...new Set<string>(selected.flatMap((id) => items[id]?.links || []))];
    // An item brings what it needs. Without a needed item, it cannot come either.
    function toggle(id: string, on: boolean) {
        const next = new Set(selected);
        const queue = [id];
        while (queue.length) {
            const item = queue.pop()!;
            if (on && !next.has(item)) {
                next.add(item);
                queue.push(...items[item].requires);
            } else if (!on && next.delete(item))
                queue.push(...[...next].filter((key) => items[key].requires.includes(item)));
        }
        setRetain(false);
        select([...next]);
    }
    return (
        <form
            className="k-form"
            onSubmit={(event) => {
                event.preventDefault();
                if (source && !review) return;
                const name = new FormData(event.currentTarget).get("name");
                void run(async () => {
                    const made = await api(
                        "brands",
                        "POST",
                        {
                            name,
                            workspace,
                            ...(source
                                ? {
                                      clone: source,
                                      review_token: review!.token,
                                      include: selected,
                                      retain_links: retain,
                                  }
                                : {}),
                        },
                        undefined,
                        attempt,
                    );
                    location.href = accountUrl("/admin/brands/" + made.id + "/pages");
                });
            }}
        >
            <label>
                Name
                <input name="name" required maxLength={80} autoFocus />
            </label>
            {session.workspaces.length > 1 && (
                <label>
                    Workspace
                    <select
                        value={workspace}
                        onChange={(event) => {
                            setWorkspace(event.target.value);
                            setSource("");
                            reset();
                        }}
                    >
                        {session.workspaces.map((item: Data) => (
                            <option key={item.id} value={item.id}>
                                {item.name}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            {session.brands.length > 0 && (
                <label>
                    Start with
                    <select
                        value={source}
                        onChange={(event) => {
                            setSource(event.target.value);
                            reset();
                        }}
                    >
                        <option value="">An empty brand</option>
                        {session.brands
                            .filter(
                                (item: Data) =>
                                    item.role === "Owner" && item.workspace === workspace,
                            )
                            .map((item: Data) => (
                                <option key={item.id} value={item.id}>
                                    A copy from {item.name}
                                </option>
                            ))}
                    </select>
                </label>
            )}
            {source && !review && !error && <Loading />}
            {review && (
                <>
                    <p>
                        The new brand gets the same look. Choose what else to copy. Its team,
                        websites and links start empty.
                    </p>
                    <p className="k-swatches" aria-hidden="true">
                        {Object.entries<string>(review.theme.colors).map(([key, color]) => (
                            <i key={key} title={label(key)} style={{ background: color }} />
                        ))}
                    </p>
                    {available.length > 0 && (
                        <Button
                            onClick={() => {
                                setRetain(false);
                                select(selected.length === available.length ? [] : available);
                            }}
                        >
                            {selected.length === available.length ? "Choose none" : "Choose all"}
                        </Button>
                    )}
                    <div className="k-choose">
                        {ids.map((id) => {
                            const item = items[id];
                            return (
                                <label key={id}>
                                    <input
                                        type="checkbox"
                                        disabled={item.excluded}
                                        checked={selected.includes(id)}
                                        onChange={(event) => toggle(id, event.target.checked)}
                                    />
                                    <span>
                                        {item.name}
                                        <small>
                                            {kinds[item.kind]?.one || item.kind}
                                            {item.excluded && " · cannot be copied"}
                                            {id === review.default_footer_id &&
                                                " · standard footer"}
                                            {item.requires.length > 0 &&
                                                " · needs " +
                                                    item.requires
                                                        .map(
                                                            (ref: string) =>
                                                                items[ref]?.name ||
                                                                "a missing item",
                                                        )
                                                        .join(", ")}
                                        </small>
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                    {links.length > 0 && (
                        <>
                            <p>These items open other websites: {links.join(", ")}</p>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={retain}
                                    onChange={(event) => setRetain(event.target.checked)}
                                />
                                Keep these links
                            </label>
                        </>
                    )}
                </>
            )}
            <Problem>{error}</Problem>
            {source && error && <Button onClick={reset}>Check again</Button>}
            <Button type="submit" kind="primary" busy={busy} disabled={!!source && !review}>
                Create brand
            </Button>
        </form>
    );
}
