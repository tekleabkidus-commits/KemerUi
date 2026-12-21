(() => {
    const origin = new URL(document.currentScript.src).origin;
    const key = Symbol.for("modular-cms:" + origin);
    if (window[key]) return;
    const mounts = new Map();
    function mount(el) {
        const d = el.dataset,
            id = d.pageId || d.moduleId;
        if (!id || !/^[-a-z0-9_]+$/i.test(id)) return;
        const frame = document.createElement("iframe"),
            instance_id = d.instanceId || crypto.randomUUID(),
            channel_id = crypto.randomUUID();
        const url = new URL(
            "/embed/" + (d.pageId ? "pages" : "modules") + "/" + id,
            origin,
        );
        const locale = d.locale === "am" ? "am" : "en";
        url.search = new URLSearchParams({
            locale,
            instance_id,
            parent: location.origin,
        });
        frame.title = d.title || "Embedded content";
        frame.src = url.href;
        frame.style.cssText = "display:block;width:100%;border:0;height:400px";
        const fallback = el.querySelector("a");
        let last = -1,
            raf = 0;
        function send(type, sequence, payload) {
            frame.contentWindow?.postMessage(
                {
                    protocol: "modular-cms",
                    version: 1,
                    instance_id,
                    channel_id,
                    type,
                    sequence,
                    payload,
                },
                origin,
            );
        }
        function receive(e) {
            const m = e.data;
            if (
                e.source !== frame.contentWindow ||
                e.origin !== origin ||
                m?.protocol !== "modular-cms" ||
                m.version !== 1 ||
                m.instance_id !== instance_id ||
                !Number.isSafeInteger(m.sequence) ||
                m.sequence <= last
            )
                return;
            if (
                m.type === "frame.ready" &&
                m.sequence === 0 &&
                m.channel_id === null &&
                m.payload?.capabilities?.includes("resize")
            ) {
                last = 0;
                send("host.init", 1, {
                    placement_id: d.placementId || id,
                    locale,
                    capabilities: ["resize"],
                });
            } else if (
                last >= 0 &&
                m.channel_id === channel_id &&
                m.type === "frame.resize"
            ) {
                const h = m.payload?.height;
                if (!Number.isInteger(h) || h < 32 || h > 20000) return;
                last = m.sequence;
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(() => {
                    frame.style.height = h + "px";
                    if (fallback) fallback.hidden = true;
                });
            }
        }
        window.addEventListener("message", receive);
        el.append(frame);
        mounts.set(el, {
            frame,
            destroy() {
                window.removeEventListener("message", receive);
                cancelAnimationFrame(raf);
                send("host.destroy", 2, {});
                frame.remove();
                if (fallback) fallback.hidden = false;
                mounts.delete(el);
            },
        });
    }
    function scan() {
        for (const [el, m] of mounts)
            if (!el.isConnected || m.frame.parentNode !== el) m.destroy();
        document.querySelectorAll("[data-modular-cms]").forEach((el) => {
            if (!mounts.has(el)) mount(el);
        });
    }
    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
    });
    window[key] = {
        destroy() {
            observer.disconnect();
            for (const m of mounts.values()) m.destroy();
            delete window[key];
        },
    };
    scan();
})();
