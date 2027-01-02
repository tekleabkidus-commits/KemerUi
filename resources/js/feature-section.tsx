import { useEffect, useRef } from "react";

/**
 * The frame of the widget of the features. It says when it has nothing to show,
 * because the promo widget on the page explains a feature itself. Then its
 * section leaves no gap, and it comes back in the same way. In the editor it
 * always stays.
 */
export function FeatureFrame({ src, fixed }: { src: string; fixed: boolean }) {
    const frame = useRef<HTMLIFrameElement>(null);
    useEffect(() => {
        if (fixed) return;
        const section = frame.current!.closest("section")!;
        const calm = matchMedia("(prefers-reduced-motion: reduce)");
        let before: boolean | undefined;
        let moving: Animation | undefined;
        const listen = ({ source, origin, data }: MessageEvent) => {
            if (source !== frame.current?.contentWindow || origin !== location.origin) return;
            if (data?.kemer !== "feature-shows" || data.on === before) return;
            const first = before === undefined;
            before = data.on;
            moving?.cancel();
            section.toggleAttribute("data-away", false);
            const full = section.getBoundingClientRect().height;
            const end = () => section.toggleAttribute("data-away", !data.on);
            // Nobody has seen it yet, or wants no movement.
            if (first || calm.matches) return end();
            const closed = { height: "0px", minHeight: "0px", paddingBlock: "0px", opacity: 0 };
            const open = { height: full + "px", opacity: 1 };
            section.style.overflow = "hidden";
            moving = section.animate(data.on ? [closed, open] : [open, closed], {
                duration: 350,
                easing: "ease",
            });
            moving.onfinish = end;
            void moving.finished
                .catch(() => {})
                .then(() => section.style.removeProperty("overflow"));
        };
        addEventListener("message", listen);
        return () => {
            removeEventListener("message", listen);
            moving?.cancel();
            section.toggleAttribute("data-away", false);
        };
    }, [src, fixed]);
    return (
        <iframe
            ref={frame}
            title="Feature of the day"
            src={src}
            style={fixed ? { pointerEvents: "none" } : undefined}
        />
    );
}
