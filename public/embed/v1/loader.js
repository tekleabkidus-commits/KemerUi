(() => {
    // One line shows one page: <script async src=".../loader.js?page=PAGE_ID"></script>
    // The page appears where the script stands, or at the end of the body when
    // the script is in the head. Existing data-modular-cms elements still work.
    const script = document.currentScript;
    const source = new URL(script.src);
    const origin = source.origin;
    const key = Symbol.for("modular-cms:" + origin);
    const page = source.searchParams.get("page");
    if (page) {
        const place = () => {
            const holder = document.createElement("div");
            holder.dataset.modularCms = "";
            holder.dataset.pageId = page;
            if (script.dataset.title) holder.dataset.title = script.dataset.title;
            if (script.isConnected && document.body?.contains(script))
                script.after(holder);
            else document.body.append(holder);
        };
        if (document.body) place();
        else document.addEventListener("DOMContentLoaded", place, { once: true });
    }
    if (window[key]) return;
    const mounts = new Map();
    const stopped = new WeakSet();
    const active = new Map();
    function mount(el) {
        const d = el.dataset,
            id = d.pageId || d.moduleId;
        if (stopped.has(el) || !id || !/^[-a-z0-9_]+$/i.test(id)) return;
        const frame = document.createElement("iframe"),
            instance_id =
                /^[a-z0-9_-]{1,80}$/i.test(d.instanceId || "") &&
                !active.has(d.instanceId)
                    ? d.instanceId
                    : crypto.randomUUID(),
            channel_id = crypto.randomUUID();
        const url = new URL(
            "/embed/" + (d.pageId ? "pages" : "modules") + "/" + id,
            origin,
        );
        url.search = new URLSearchParams({
            instance_id,
            parent: location.origin,
        });
        if (d.placementId) url.searchParams.set("placement_id", d.placementId);
        if (d.consentState === "granted" && d.placementId)
            url.searchParams.set("consent_state", "granted");
        frame.title = d.title || "Embedded content";
        frame.src = url.href;
        frame.style.cssText = "width:100%;border:0;height:400px;vertical-align:top";
        const initial = Number(d.initialHeight);
        if (Number.isInteger(initial) && initial >= 32 && initial <= 20000)
            frame.style.height = initial + "px";
        const fallback = el.querySelector("a");
        let outgoing = 0;
        const failure = document.createElement("p");
        failure.setAttribute("role", "status");
        let timeout = setTimeout(() => {
            // Visitors see a short line. The reason is for the site's developer.
            failure.textContent = "Embedded content unavailable.";
            frame.hidden = true;
            el.append(failure);
            console.warn(
                "Kemer: page " + id + " did not load. Check that it is published and that " +
                    location.origin + " is listed under Share, Allowed websites.",
            );
        }, 10000);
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
                Array.isArray(m.payload?.capabilities) &&
                m.payload.capabilities.includes("resize") &&
                typeof m.payload.release_id === "string" &&
                typeof m.payload.renderer_version === "string"
            ) {
                last = 0;
                send("host.init", ++outgoing, {
                    placement_id: d.placementId || id,
                    locale: "en",
                    capabilities: ["resize"],
                });
            } else if (
                last >= 0 &&
                m.channel_id === channel_id &&
                m.type === "frame.resize"
            ) {
                const h = m.payload?.height;
                if (!m.payload || Object.keys(m.payload).length !== 1) return;
                if (!Number.isInteger(h) || h < 32 || h > 20000) return;
                last = m.sequence;
                cancelAnimationFrame(raf);
                raf = requestAnimationFrame(() => {
                    clearTimeout(timeout);
                    failure.remove();
                    frame.hidden = false;
                    if (frame.style.height !== h + "px")
                        frame.style.height = h + "px";
                    if (fallback) fallback.hidden = true;
                });
            }
        }
        function visibility() {
            if (last >= 0)
                send("host.visibility", ++outgoing, {
                    visibility: document.hidden ? "hidden" : "visible",
                });
        }
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("message", receive);
        el.append(frame);
        active.set(instance_id, el);
        mounts.set(el, {
            frame,
            signature:
                el.getAttribute("data-modular-cms") +
                JSON.stringify(el.dataset),
            destroy() {
                window.removeEventListener("message", receive);
                cancelAnimationFrame(raf);
                clearTimeout(timeout);
                failure.remove();
                document.removeEventListener("visibilitychange", visibility);
                send("host.destroy", ++outgoing, {});
                frame.remove();
                if (fallback) fallback.hidden = false;
                active.delete(instance_id);
                mounts.delete(el);
            },
        });
    }
    function scan() {
        for (const [el, m] of mounts)
            if (
                !el.isConnected ||
                m.frame.parentNode !== el ||
                m.signature !==
                    el.getAttribute("data-modular-cms") +
                        JSON.stringify(el.dataset)
            )
                m.destroy();
        document.querySelectorAll("[data-modular-cms]").forEach((el) => {
            if (!mounts.has(el)) mount(el);
        });
    }
    const observer = new MutationObserver(scan);
    observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: [
            "data-modular-cms",
            "data-page-id",
            "data-module-id",
            "data-placement-id",
            "data-instance-id",
            "data-consent-state",
            "data-initial-height",
        ],
    });
    window[key] = {
        remount(el) {
            stopped.delete(el);
            scan();
        },
        destroy(instance) {
            if (instance !== undefined) {
                const el = active.get(instance);
                if (el) {
                    stopped.add(el);
                    mounts.get(el).destroy();
                }
                return;
            }
            observer.disconnect();
            for (const m of mounts.values()) m.destroy();
            delete window[key];
        },
    };
    scan();
})();
