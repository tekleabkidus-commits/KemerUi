import { useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { accountUrl } from "../account-context";
import { useChoices } from "../choices";
import { api, type Data } from "../model";
import { showDate } from "../zone";
import { useStudio } from "./context";
import { useAction, useQuery, useWindow } from "./hooks";
import { FullLinks } from "./moving";
import { Websites } from "./share";
import { Button, Card, CopyButton, Dialog, Loading, Pager, Pill, Problem, Search } from "./ui";

export function WebsitesPlace() {
    const { can } = useStudio();
    return (
        <>
            <Card
                title="Allowed websites"
                text="Only these websites can show your pages. Add a website once and every page works on it."
            >
                <Websites />
            </Card>
            <FullLinks />
            {can.integrate && <Placements />}
            <Previews />
        </>
    );
}

const abilities = [
    ["resize", "Adjust the height by itself"],
    ["open_url", "Open links"],
    ["navigate_to_route", "Move to another page of the website"],
    ["open_supported_login_dialog", "Open the website's login window"],
    ["open_supported_deposit_dialog", "Open the website's deposit window"],
    ["whole_host_overlay", "Cover the whole website with a pop-up"],
    ["viewport_sticky", "Keep a bar at the edge of the screen"],
] as const;

const code = (item: Data) =>
    `<div data-modular-cms data-${item.target_kind}-id="${item.target_public_id}" data-placement-id="${item.id}" data-initial-height="${item.initial_height ?? 400}"></div>\n<script async src="${location.origin}/embed/v1/loader.js"></script>`;

/** Named spots on a website, for websites built with a technical connection. */
function Placements() {
    const { base, ask, say } = useStudio();
    const window = useWindow();
    const list = useQuery(base + "integrations/placements?" + window.query);
    const [dialog, show] = useState<"new" | Data | null>(null);
    const { busy, error, run } = useAction();
    const items: Data[] = list.data?.items || [];
    return (
        <Card
            title="Named places"
            text="Optional. A place has its own code, height and permissions on one website. Most pages only need their script."
            action={
                <Button icon={Plus} onClick={() => show("new")}>
                    New place
                </Button>
            }
        >
            <Problem>{error || list.error}</Problem>
            {(window.search || list.data?.pages > 1) && (
                <Search value={window.search} set={window.find} label="Search places" />
            )}
            {!list.data && !list.error && <Loading />}
            {items.map((item) => (
                <div className="k-row" key={item.id}>
                    <span>
                        <strong>{item.name}</strong>
                        <small>{item.exact_origin.replace("https://", "")}</small>
                    </span>
                    <Pill tone={item.state === "disabled" ? "off" : "live"}>
                        {item.state === "disabled" ? "Off" : "On"}
                    </Pill>
                    {item.state !== "disabled" && (
                        <CopyButton value={code(item)}>Copy code</CopyButton>
                    )}
                    <Button onClick={() => show(item)}>Change</Button>
                    {item.state !== "disabled" && (
                        <Button
                            disabled={busy}
                            onClick={async () => {
                                const yes = await ask({
                                    title: "Turn this place off?",
                                    text: "Its code stops showing content on the website at once.",
                                    action: "Turn off",
                                    danger: true,
                                });
                                if (yes)
                                    await run(async () => {
                                        await api(
                                            "/" + base + "placements/" + item.id + "/disable",
                                            "POST",
                                            { fallback: "unavailable" },
                                            item.etag,
                                        );
                                        say("The place is off.");
                                        list.reload();
                                    });
                            }}
                        >
                            Turn off
                        </Button>
                    )}
                </div>
            ))}
            {list.data && !items.length && (
                <p>{window.search ? "Nothing matches." : "No named places."}</p>
            )}
            <Pager data={list.data} turn={window.turn} />
            {dialog && (
                <Placement
                    item={dialog === "new" ? undefined : (dialog as Data)}
                    close={() => show(null)}
                    saved={() => {
                        show(null);
                        say("The place is saved.");
                        list.reload();
                    }}
                />
            )}
        </Card>
    );
}

function Placement({ item, close, saved }: { item?: Data; close: () => void; saved: () => void }) {
    const { base, workspace } = useStudio();
    const origins: string[] = workspace.origins || [];
    const [kind, setKind] = useState(item?.target_kind === "module" ? "modules" : "pages");
    const [target, setTarget] = useState(item?.target_public_id || "");
    const targets = useChoices(base + kind + "?picker=1", kind === "pages" ? "pages" : "sections");
    const { busy, error, run } = useAction();
    return (
        <Dialog
            title={item ? "Change place" : "New place"}
            close={close}
            foot={
                <Button
                    type="submit"
                    form="k-placement"
                    kind="primary"
                    busy={busy}
                    disabled={!origins.length}
                >
                    Save place
                </Button>
            }
        >
            <form
                id="k-placement"
                className="k-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const adapter = String(form.get("adapter")).trim();
                    void run(async () => {
                        await api(
                            "/" + base + "placements" + (item ? "/" + item.id : ""),
                            item ? "PATCH" : "POST",
                            {
                                name: form.get("name"),
                                placement_key: form.get("key"),
                                exact_origin: form.get("origin"),
                                target_kind: kind === "pages" ? "page" : "module",
                                target_public_id: target,
                                capabilities: form.getAll("capability"),
                                initial_height: Number(form.get("height")),
                                ...(adapter ? { adapter_key: adapter } : {}),
                            },
                            item?.etag,
                        );
                        saved();
                    });
                }}
            >
                {!origins.length && <Problem>Allow a website first.</Problem>}
                <label>
                    Name
                    <input name="name" required maxLength={120} defaultValue={item?.name} />
                </label>
                <label>
                    Short key
                    <input
                        name="key"
                        required
                        maxLength={80}
                        pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                        placeholder="home-promotions"
                        title="Small letters, numbers and hyphens"
                        defaultValue={item?.placement_key}
                    />
                </label>
                <label>
                    Website
                    <select name="origin" required defaultValue={item?.exact_origin || ""}>
                        <option value="">Choose a website</option>
                        {origins.map((origin) => (
                            <option key={origin} value={origin}>
                                {origin.replace("https://", "")}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Shows
                    <select
                        value={kind}
                        onChange={(event) => {
                            setKind(event.target.value);
                            setTarget("");
                        }}
                    >
                        <option value="pages">A page</option>
                        <option value="modules">A shared section</option>
                    </select>
                </label>
                {targets.controls}
                <label>
                    {kind === "pages" ? "Page" : "Section"}
                    <select
                        required
                        value={target}
                        onChange={(event) => setTarget(event.target.value)}
                    >
                        <option value="">Choose…</option>
                        {target && !targets.items.some((row) => row.id === target) && (
                            <option value={target}>The one chosen now</option>
                        )}
                        {targets.items.map((row) => (
                            <option key={row.id} value={row.id}>
                                {row.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Height while loading, in pixels
                    <input
                        type="number"
                        name="height"
                        required
                        min={32}
                        max={20000}
                        defaultValue={item?.initial_height ?? 400}
                    />
                </label>
                <fieldset>
                    <legend>What it may do on the website</legend>
                    {abilities.map(([key, name]) => (
                        <label key={key}>
                            <input
                                type="checkbox"
                                name="capability"
                                value={key}
                                defaultChecked={(
                                    item?.capabilities || ["resize", "open_url"]
                                ).includes(key)}
                            />
                            {name}
                        </label>
                    ))}
                </fieldset>
                <label>
                    Website adapter key (optional)
                    <input name="adapter" maxLength={80} defaultValue={item?.adapter_key} />
                    <small>
                        Moving, login, deposit and covering the website work only with an adapter
                        that the website's developer installed.
                    </small>
                </label>
                <Problem>{error}</Problem>
            </form>
        </Dialog>
    );
}

/** Private addresses made by the View button. They end by themselves. */
function Previews() {
    const { base, zone } = useStudio();
    const [page, turn] = useState(1);
    const list = useQuery(base + "previews?page=" + page);
    const { busy, error, run } = useAction();
    if (!list.data?.total) return null;
    return (
        <Card
            title="Private previews"
            text="Made by the View button, for you only. They end by themselves after 30 minutes."
        >
            <Problem>{error}</Problem>
            {list.data.items.map((grant: Data) => (
                <div className="k-row" key={grant.id}>
                    <span>
                        <strong>Works until {showDate(grant.expires, zone)}</strong>
                    </span>
                    <a
                        className="k-btn"
                        href={accountUrl(grant.url)}
                        target="_blank"
                        rel="noopener"
                    >
                        <ExternalLink size={16} />
                        <span>Open</span>
                    </a>
                    <Button
                        disabled={busy}
                        onClick={() =>
                            run(async () => {
                                await api(base + "previews/" + grant.id, "DELETE");
                                list.reload();
                            })
                        }
                    >
                        End now
                    </Button>
                </div>
            ))}
            <Pager data={list.data} turn={turn} />
        </Card>
    );
}
