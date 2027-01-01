(() => {
    // One line shows one page: <script async src=".../loader.js?page=PAGE_ID"></script>
    // or one shared section, with ?section=SECTION_ID. It appears where the script
    // stands, or at the end of the body when the script is in the head. Without
    // either, the script fills the data-modular-cms elements of the website, also
    // those that appear later. Once for a whole website is enough.
    // Raise this with every change, here and in resources/js/loader-version.ts.
    // Browsers keep a copy of this file, for years unless told otherwise. The page
    // in the frame is always new and names the latest version: see renew().
    const version = 3;
    const script = document.currentScript;
    const source = new URL(script.src);
    const origin = source.origin;
    const key = Symbol.for("modular-cms:" + origin);
    const page = source.searchParams.get("page"),
        section = source.searchParams.get("section");
    if (page || section) {
        const place = () => {
            const holder = document.createElement("div");
            holder.dataset.modularCms = "";
            if (page) holder.dataset.pageId = page;
            else holder.dataset.moduleId = section;
            if (script.dataset.title) holder.dataset.title = script.dataset.title;
            if (script.isConnected && document.body?.contains(script))
                script.after(holder);
            else document.body.append(holder);
        };
        if (document.body) place();
        else document.addEventListener("DOMContentLoaded", place, { once: true });
    }
    if (window[key]) return;
    const probe = document.createElement("canvas").getContext("2d", {
        willReadFrequently: true,
    });
    function bright(color) {
        let rgb = color.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);
        if (rgb) rgb = [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4]];
        else if (probe) {
            // Newer color spaces: let the browser convert them.
            probe.clearRect(0, 0, 1, 1);
            probe.fillStyle = color;
            probe.fillRect(0, 0, 1, 1);
            rgb = [...probe.getImageData(0, 0, 1, 1).data];
            rgb[3] /= 255;
        } else return null;
        if (rgb[3] < 0.5) return null;
        const [r, g, b] = rgb.map((v) =>
            v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179;
    }
    // Is the website dark or light where the frame stands? Without a plain
    // background color, such as behind a picture, its own text color tells.
    function hostTone(el) {
        for (let p = el; p; p = p.parentElement) {
            const css = getComputedStyle(p);
            if (css.backgroundImage !== "none") break;
            const light = bright(css.backgroundColor);
            if (light !== null) return light ? "light" : "dark";
        }
        return bright(getComputedStyle(el).color) ? "dark" : "light";
    }
    // An older copy downloads the file again, for the next visit. It has to happen
    // here, as browsers keep the copy per website, out of reach of the frame.
    let renewed = false;
    function renew(capabilities) {
        const latest = Math.max(
            0,
            ...capabilities.map((c) => Number(/^loader-(\d+)$/.exec(c)?.[1] || 0)),
        );
        if (renewed || latest <= version) return;
        renewed = true;
        const copies = new Set([source.href]);
        for (const other of document.scripts)
            if (other.src.split("?")[0] === origin + source.pathname)
                copies.add(other.src);
        for (const url of copies)
            fetch(url, {
                cache: "reload",
                mode: "no-cors",
                credentials: "include",
            }).catch(() => {});
    }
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
        // A frame whose color scheme differs from its document is painted opaque.
        // A percentage alone means 300 pixels in a block that takes the width of
        // its content, as many websites have on phones.
        frame.style.cssText =
            "width:100vw;max-width:100%;border:0;height:400px;vertical-align:top;color-scheme:light";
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
                "Kemer: " + (d.pageId ? "page " : "section ") + id +
                    " did not load. Check that it is published and that " +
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
        // Only for a page without a background: is the website behind it dark?
        let clear = false,
            tone = "",
            soon = 0,
            settled = 0;
        function adapt() {
            soon = 0;
            if (last < 0 || !el.isConnected) return;
            const now = hostTone(el);
            if (now === tone) return;
            tone = now;
            send("host.tone", ++outgoing, { tone });
        }
        function schedule() {
            if (clear && !soon) soon = setTimeout(adapt, 200);
        }
        // A dark mode switch changes a class or style above the frame, and
        // often fades: look at once and again when it has settled.
        const looks = new MutationObserver(() => {
            schedule();
            clearTimeout(settled);
            settled = setTimeout(schedule, 800);
        });
        function follow() {
            clear = true;
            for (let p = el; p; p = p.parentElement)
                looks.observe(p, { attributes: true });
            adapt();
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
                    capabilities: ["resize", "loader-" + version],
                });
                if (m.payload.capabilities.includes("host-tone")) follow();
                renew(m.payload.capabilities);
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
            schedule,
            signature:
                el.getAttribute("data-modular-cms") +
                JSON.stringify(el.dataset),
            destroy() {
                window.removeEventListener("message", receive);
                cancelAnimationFrame(raf);
                clearTimeout(timeout);
                clearTimeout(soon);
                clearTimeout(settled);
                looks.disconnect();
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
            else m.schedule();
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
