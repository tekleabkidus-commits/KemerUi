import { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { api, uid, type Data } from "../model";
import { showDate } from "../zone";
import { kinds, useStudio } from "./context";
import { useAction, useQuery } from "./hooks";
import { Button, Card, Pill, Problem } from "./ui";

const bare = (origin: string) => origin.replace("https://", "");

/** A website that is not in the list has asked for a page or a code: most likely the new domain. */
export function WebsiteWarnings() {
    const { workspace, base, can, zone, refresh, say } = useStudio();
    const { busy, error, run } = useAction();
    const origins: string[] = workspace.origins || [];
    const items: Data[] = can.integrate ? workspace.unlisted || [] : [];
    if (!items.length) return null;
    const act = (item: Data, allow: boolean) =>
        run(async () => {
            await (allow
                ? api(base + "origins", "PUT", { origins: [...new Set([...origins, item.origin])] })
                : api(base + "origins/ignored", "POST", { origin: item.origin }));
            refresh();
            say(allow ? bare(item.origin) + " is allowed" : "No more warnings about " + bare(item.origin));
        });
    return (
        <section className="k-warnings" aria-label="Website warnings">
            {items.map((item) => (
                <article key={item.origin} className="k-plain-warning">
                    <Globe size={26} aria-hidden="true" />
                    <div>
                        <h2>{bare(item.origin)} is not allowed yet</h2>
                        <p>
                            This website has your code on it, but players see nothing there. Allow it
                            only if it is yours. Last opened {showDate(item.last, zone)}.
                        </p>
                    </div>
                    <div className="k-inline">
                        <Button
                            kind="go"
                            disabled={busy}
                            aria-label={"Allow " + bare(item.origin)}
                            onClick={() => void act(item, true)}
                        >
                            Allow
                        </Button>
                        <Button
                            kind="ghost"
                            disabled={busy}
                            aria-label={bare(item.origin) + " is not mine"}
                            onClick={() => void act(item, false)}
                        >
                            Not mine
                        </Button>
                    </div>
                </article>
            ))}
            <Problem>{error}</Problem>
        </section>
    );
}

/** Links that hold the whole address of an own website keep opening that domain after a move. */
export function FullLinks() {
    const { workspace, base, can, ask, zone, refresh } = useStudio();
    const origins: string[] = workspace.origins || [];
    const list = useQuery(can.manage && origins.length ? base + "full-links" : null);
    const { busy, error, run } = useAction();
    const [off, setOff] = useState<string[]>([]);
    const [done, setDone] = useState<{ count: number; waiting: string[] } | null>(null);
    // Another website in the list can make more links short.
    useEffect(() => list.reload(), [origins.join(" "), list.reload]);
    const items: Data[] = list.data?.items || [];
    if (!items.length && !done && !list.error) return null;
    const chosen = items.filter((item) => !off.includes(item.id));
    const size = (some: Data[]) => some.reduce((sum, item) => sum + item.links.length, 0);
    const count = size(chosen);
    const links = (number: number) => number + (number === 1 ? " link" : " links");

    const shorten = async () => {
        const live = chosen.filter((item) => item.live && item.clean).map((item) => item.name);
        const draft = chosen.filter((item) => !item.clean || !item.live).map((item) => item.name);
        const yes = await ask({
            title: "Make " + links(count) + " short?",
            text: (
                <>
                    {live.length > 0 && "Live at once: " + live.join(", ") + ". "}
                    {draft.length > 0 && "In the draft only: " + draft.join(", ") + "."}
                </>
            ),
            action: "Make them short",
        });
        if (!yes) return;
        setDone(null);
        const waiting: string[] = [];
        await run(async () => {
            try {
                const { changed } = await api(base + "full-links", "POST", {
                    items: chosen.map((item) => item.id),
                });
                for (const item of changed as Data[]) {
                    if (!item.live) continue;
                    // Somebody's other changes are not ours to publish.
                    if (!item.clean) {
                        waiting.push(item.name);
                        continue;
                    }
                    try {
                        await api(
                            base + item.kind + "/" + item.id + "/publish",
                            "POST",
                            {
                                version: item.version,
                                timezone: zone,
                                unlinked: true,
                                reason: "Full links to the own website made short",
                            },
                            undefined,
                            uid(),
                        );
                    } catch {
                        waiting.push(item.name);
                    }
                }
                setDone({ count, waiting });
            } finally {
                list.reload();
                refresh();
            }
        });
    };
    return (
        <Card
            title="Links that stay on one domain"
            text={
                items.length
                    ? "These hold a whole address of your own website, so they don't follow you to a new domain. Made short, they open the same page on the website that the player is on."
                    : undefined
            }
        >
            {done && (
                <p className="k-note" role="status">
                    {links(done.count)} made short.{" "}
                    {done.waiting.length > 0 &&
                        "Open and publish these yourself, because they are not live with it yet: " +
                            done.waiting.join(", ") +
                            "."}
                </p>
            )}
            {items.length > 0 && (
                <>
                    <ul className="k-full-links">
                        {items.map((item) => (
                            <li key={item.id}>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={!off.includes(item.id)}
                                        disabled={busy}
                                        onChange={(event) =>
                                            setOff(
                                                event.target.checked
                                                    ? off.filter((id) => id !== item.id)
                                                    : [...off, item.id],
                                            )
                                        }
                                    />
                                    <strong>{item.name}</strong>
                                    <small>{kinds[item.kind]?.one || "settings"}</small>
                                    {item.live && <Pill tone="live">Live</Pill>}
                                </label>
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Link</th>
                                            <th>Now</th>
                                            <th>Becomes</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {item.links.map((link: Data, index: number) => (
                                            <tr key={index}>
                                                <td>{link.label}</td>
                                                <td>{bare(link.url)}</td>
                                                <td>{link.short}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </li>
                        ))}
                    </ul>
                    <Button
                        kind="primary"
                        busy={busy}
                        disabled={!count}
                        onClick={() => void shorten()}
                    >
                        {"Make " + links(count) + " short"}
                    </Button>
                </>
            )}
            <Problem>{error || list.error}</Problem>
        </Card>
    );
}
