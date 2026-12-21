import { createRoot } from "react-dom/client";
import { Page } from "./render";
import "./public.css";
const snapshot = JSON.parse(document.getElementById("data")!.textContent!);
const root = document.getElementById("root")!,
    app = createRoot(root);
const p = new URL(location.href).searchParams,
    origin = p.get("parent"),
    instance_id = p.get("instance_id");
const lang =
    p.get("locale") ||
    snapshot.document.default_locale ||
    snapshot.settings.default_locale;
document.documentElement.lang = lang;
app.render(<Page snapshot={snapshot} lang={lang} />);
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
            !d.channel_id
        )
            return;
        if (
            d.type === "host.init" &&
            !channel_id &&
            d.sequence === 1 &&
            Array.isArray(d.payload?.capabilities) &&
            d.payload.capabilities.includes("resize")
        ) {
            channel_id = d.channel_id;
            last = d.sequence;
            observer.observe(root);
            resize();
        } else if (d.type === "host.destroy" && d.channel_id === channel_id) {
            observer.disconnect();
            cancelAnimationFrame(raf);
            window.removeEventListener("message", receive);
            app.unmount();
        }
    }
    window.addEventListener("message", receive);
    send("frame.ready", {
        renderer_version: "kemer-1",
        release_id: snapshot.release,
        capabilities: ["resize"],
    });
}
