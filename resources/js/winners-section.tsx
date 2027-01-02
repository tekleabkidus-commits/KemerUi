import { useEffect, useRef } from "react";

/**
 * The frame of the winners. It is closed until it says how high it is, and it
 * closes again when the website has no list. In the editor it shows an example.
 * A page that stands on a website as a plain frame has a fixed height, so the
 * page tells the website's script how much room this section takes.
 */
export function WinnersFrame({ id, src, fixed }: { id: string; src: string; fixed: boolean }) {
    const frame = useRef<HTMLIFrameElement>(null);
    useEffect(() => {
        const section = frame.current!.closest("section")!;
        /** The height that the website knows. */
        let told = 0;
        let moving: Animation | undefined;
        section.toggleAttribute("data-away", true);
        const tell = (px: number, top: number, still: boolean) => {
            if (px === told) return;
            told = px;
            if (parent !== window && !fixed)
                parent.postMessage({ kemer: "winners-room", id, px: Math.round(px), top, still }, "*");
        };
        const listen = ({ source, origin, data }: MessageEvent) => {
            if (source !== frame.current?.contentWindow || origin !== location.origin) return;
            if (data?.kemer !== "winners-room" || !(data.px >= 0 && data.px <= 400)) return;
            moving?.cancel();
            const now = section.getBoundingClientRect();
            section.toggleAttribute("data-away", false);
            if (data.px) frame.current!.style.height = data.px + "px";
            const full = data.px ? section.getBoundingClientRect().height : 0;
            const end = () => {
                section.toggleAttribute("data-away", !data.px);
                tell(full, now.top, data.still);
            };
            // First the room, and then the widget that grows into it.
            if (full > told) tell(full, now.top, data.still);
            if (data.still || fixed) return end();
            const closed = { height: "0px", minHeight: "0px", paddingBlock: "0px", opacity: 0 };
            const at = (px: number) => (px ? { height: px + "px", opacity: 1 } : closed);
            section.style.overflow = "hidden";
            moving = section.animate([at(now.height), at(full)], { duration: 350, easing: "ease" });
            moving.onfinish = end;
            void moving.finished
                .catch(() => {})
                .then(() => section.style.removeProperty("overflow"));
        };
        addEventListener("message", listen);
        return () => {
            removeEventListener("message", listen);
            moving?.cancel();
        };
    }, [id, src, fixed]);
    return (
        <iframe
            ref={frame}
            title="Daily and monthly winners"
            src={src + (fixed ? "#example" : "")}
            style={fixed ? { pointerEvents: "none" } : undefined}
        />
    );
}
