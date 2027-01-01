import { createRoot } from "react-dom/client";
import { loaderVersion, unnumbered } from "./loader-version";
import { Page, seeThrough } from "./render";
import { here } from "./site-links";
import "./public.css";
import "./size.css";
const snapshot = JSON.parse(document.getElementById("data")!.textContent!);
const root = document.getElementById("root")!,
    app = createRoot(root);
const p = new URL(location.href).searchParams,
    origin = p.get("parent"),
    instance_id = p.get("instance_id");
const lang = "en";
const embedded = location.pathname.startsWith("/embed/");
document.documentElement.toggleAttribute(
    "data-embedded",
    embedded && parent !== window,
);
let rendered = snapshot;
// Whether the website behind a transparent page is dark or light. Opened on
// its own, the browser shows white.
let tone: string | undefined = parent === window ? "light" : undefined;
const place = here(snapshot.websites);
const draw = () =>
    app.render(
        <Page
            snapshot={rendered}
            lang={lang}
            embedded={embedded}
            tone={tone}
            place={place}
        />,
    );
draw();
/**
 * The website runs a copy of the loader that its browser kept. Have the browser
 * drop it, so that the next visit gets the current file. Once a day is enough
 * where a website serves a copy of its own.
 */
async function refreshLoader() {
    try {
        const key = "loader-refreshed",
            today = new Date().toDateString();
        if (localStorage.getItem(key) === today) return;
        localStorage.setItem(key, today);
    } catch {
        /* Without storage it may happen at every visit until the copy is gone. */
    }
    const path = "/embed/v1/";
    // Chrome keeps the copy of the website apart from this frame, and only
    // this answer reaches it. Other browsers replace it with the new download.
    await fetch(path + "refresh", { credentials: "same-origin", cache: "no-store" });
    const kind = snapshot.document.kind === "module" ? "section" : "page";
    for (const query of ["", "?" + kind + "=" + snapshot.public_id])
        await fetch(path + "loader.js" + query, { cache: "reload" });
}
let cleanup = () => {};
let timer = 0;
const abort = new AbortController();
function dispose() {
    clearInterval(timer);
    abort.abort();
    cleanup();
    app.unmount();
}
// Refresh only published manual leaderboards. A structural or policy change
// needs a navigation. Never mix rows from different releases in one view.
function rankingDelay(node: any): number {
    if (node.type_key === "leaderboard" && node.data_source?.mode === "manual")
        return Math.max(30, node.data_source.refresh_seconds ?? 60);
    return Math.max(
        0,
        ...(node.nodes ?? node.children ?? []).map(rankingDelay),
    );
}
const delay = Math.max(
    rankingDelay(snapshot.document),
    snapshot.footer ? rankingDelay(snapshot.footer) : 0,
);
let nextRefresh = Date.now() + delay * 1000;
let checking = false;
async function refreshRankings(release: string) {
    if (!delay || rendered.release === release || Date.now() < nextRefresh)
        return;
    nextRefresh = Date.now() + delay * 1000;
    const response = await fetch(location.href, {
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: abort.signal,
    });
    if (!response.ok) return;
    const page = new DOMParser().parseFromString(
        await response.text(),
        "text/html",
    );
    const next = JSON.parse(page.getElementById("data")!.textContent!);
    if (abort.signal.aborted || next.release !== release) return;
    for (const key of [
        "document",
        "footer",
        "settings",
        "actions",
        "forms",
        "media",
        "renderer_version",
        "public_id",
        "placement_id",
        "origins",
    ])
        if (JSON.stringify(next[key]) !== JSON.stringify(rendered[key])) return;
    for (const [id, data] of Object.entries<any>(rendered.datasets)) {
        if (
            data.kind === "leaderboard" &&
            next.datasets[id]?.kind === "leaderboard"
        )
            continue;
        if (JSON.stringify(next.datasets[id]) !== JSON.stringify(data)) return;
    }
    rendered = next;
    draw();
}
if (snapshot.public_id) {
    const url = new URL(
        "/public/v1/status/" + snapshot.public_id,
        location.origin,
    );
    if (snapshot.placement_id)
        url.searchParams.set("placement_id", snapshot.placement_id);
    timer = window.setInterval(async () => {
        if (checking) return;
        checking = true;
        try {
            const result = await fetch(url, {
                credentials: "omit",
                cache: "no-store",
                signal: abort.signal,
            });
            if (!result.ok) return;
            const body = await result.json();
            if (
                body.public_id === snapshot.public_id &&
                body.state === "active"
            )
                await refreshRankings(body.release_id);
            if (
                body.public_id === snapshot.public_id &&
                ["disabled", "archived", "unavailable"].includes(body.state)
            ) {
                dispose();
                root.setAttribute("role", "status");
                root.textContent =
                    "Content unavailable";
            }
        } catch {
            /* Retry transient delivery failures on the next poll. */
        } finally {
            checking = false;
        }
    }, 30000);
}
if (
    parent !== window &&
    origin &&
    snapshot.origins?.includes(origin) &&
    instance_id
) {
    let channel_id: string | null = null,
        seq = 0,
        last = 0,
        raf = 0;
    function send(type: string, payload: object) {
        parent.postMessage(
            {
                protocol: "modular-cms",
                version: 1,
                instance_id,
                channel_id,
                sequence: seq++,
                type,
                payload,
            },
            origin!,
        );
    }
    function resize() {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() =>
            send("frame.resize", {
                height: Math.min(
                    20000,
                    Math.max(
                        32,
                        Math.ceil(root.getBoundingClientRect().height),
                    ),
                ),
            }),
        );
    }
    const observer = new ResizeObserver(resize);
    function receive(e: MessageEvent) {
        const d = e.data;
        if (
            e.origin !== origin ||
            e.source !== parent ||
            d?.protocol !== "modular-cms" ||
            d.version !== 1 ||
            d.instance_id !== instance_id ||
            !Number.isSafeInteger(d.sequence) ||
            d.sequence <= last ||
            typeof d.channel_id !== "string" ||
            d.channel_id.length > 128 ||
            !d.channel_id
        )
            return;
        if (
            d.type === "host.init" &&
            !channel_id &&
            d.sequence === 1 &&
            Array.isArray(d.payload?.capabilities) &&
            d.payload.capabilities.includes("resize") &&
            d.payload.locale === lang &&
            d.payload.placement_id ===
                (snapshot.placement_id || snapshot.public_id)
        ) {
            channel_id = d.channel_id;
            last = d.sequence;
            if (unnumbered(d.payload.capabilities))
                void refreshLoader().catch(() => {});
            // One consented impression per verified frame handshake. No
            // cross-site identifiers, host storage or visitor properties.
            if (
                snapshot.events_enabled &&
                snapshot.placement_id &&
                p.get("consent_state") === "granted"
            ) {
                void fetch("/public/v1/events", {
                    method: "POST",
                    credentials: "omit",
                    signal: abort.signal,
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        event_id: crypto.randomUUID(),
                        placement_id: snapshot.placement_id,
                        release_id: snapshot.release,
                        event_type: snapshot.document.type_key
                            ? "module_view"
                            : "page_view",
                        occurred_at: new Date().toISOString(),
                        consent_state: "granted",
                    }),
                }).catch(() => {});
            }
            observer.observe(root);
            resize();
        } else if (
            d.type === "host.visibility" &&
            d.channel_id === channel_id &&
            ["hidden", "visible"].includes(d.payload?.visibility)
        ) {
            last = d.sequence;
            root.toggleAttribute(
                "data-paused",
                d.payload.visibility === "hidden",
            );
            if (d.payload.visibility === "hidden")
                root.querySelectorAll("video").forEach((v) => v.pause());
        } else if (
            d.type === "host.tone" &&
            d.channel_id === channel_id &&
            ["dark", "light"].includes(d.payload?.tone)
        ) {
            last = d.sequence;
            tone = d.payload.tone;
            draw();
        } else if (
            d.type === "host.destroy" &&
            d.channel_id === channel_id &&
            d.payload &&
            !Object.keys(d.payload).length
        ) {
            dispose();
        }
    }
    cleanup = () => {
        observer.disconnect();
        cancelAnimationFrame(raf);
        window.removeEventListener("message", receive);
    };
    window.addEventListener("message", receive);
    send("frame.ready", {
        renderer_version: "kemer-1",
        release_id: snapshot.release,
        capabilities: [
            "resize",
            "loader-" + loaderVersion,
            ...(seeThrough(snapshot.document, embedded) ? ["host-tone"] : []),
        ],
    });
}
